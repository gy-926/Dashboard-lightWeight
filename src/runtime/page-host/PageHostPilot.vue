<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, watch } from 'vue';
import { useRouter } from 'vue-router';
import { useCurrentUser } from '@/api/nest-client';
import { useMenuStore } from '@/layouts/modules/global-menu/store';
import { RuntimeOperationError, useRuntimeMonitor } from '@/store/modules/runtime-monitor';
import { runPageRefreshTransaction } from './refresh-transaction';
import { usePageHostPilotStore } from './pilot-store';
import HostedIframe from './HostedIframe.vue';
import HostedRemoteVue from './HostedRemoteVue.vue';
import HostedUmd from './HostedUmd.vue';

const pilotStore = usePageHostPilotStore();
const menu = useMenuStore();
const router = useRouter();
const user = useCurrentUser();
const { capture } = useRuntimeMonitor();

watch(() => user.value?.id, (_, previous) => {
  if (previous) pilotStore.clear('logout');
}, { flush: 'sync' });

watch(() => pilotStore.allPages.map(page => {
  const path = page.descriptor.path;
  return {
    key: page.instanceKey, dirty: menu.isTabDirty(path),
    title: menu.tabsList.find(tab => tab.path === path)?.title,
  };
}), items => items.forEach(({ key, dirty, title }) => capture.update(key, dirty, title)), { immediate: true });

const unregister = capture.register('host', async (key, action) => {
  const page = pilotStore.pages.get(key);
  if (!page) return false;
  const { path, query } = page.descriptor;
  const fullPath = pilotStore.getNavigationPath(key) ?? router.resolve({ path, query }).fullPath;
  if (action === 'open') return !(await router.push(fullPath));

  // 标签和旧缓存按路径清理。禁止一次操作误删其他参数对应的页面。
  if (pilotStore.allPages.some(item => item !== page && item.descriptor.path === path)) {
    throw new RuntimeOperationError('该标签包含多个参数不同的实例，请在标签栏统一处理。');
  }
  if (action === 'close') {
    if (menu.isTabPinned(path)) throw new RuntimeOperationError('请先取消固定该标签。');
    if (page.active) return false;
    await menu.removeTab(path);
    return !pilotStore.pages.has(key);
  }
  const status = await runPageRefreshTransaction({
    path, fullPath, tabs: menu.tabsList,
    navigate: target => router.push(target),
    afterBlank: async () => {
      await nextTick();
      if (pilotStore.pages.get(key) !== page || router.currentRoute.value.path !== '/blank') {
        throw new RuntimeOperationError('页面已切换，刷新已取消。');
      }
    },
    removeTab: (target, reason) => menu.removeTab(target, reason),
  });
  return status === 'refreshed' && await pilotStore.waitForRouteResolution(path);
});
onBeforeUnmount(unregister);

const hostStyle = computed(() => ({
  top: `${pilotStore.bounds.top}px`,
  left: `${pilotStore.bounds.left}px`,
  width: `${pilotStore.bounds.width}px`,
  height: `${pilotStore.bounds.height}px`,
}));
</script>

<template>
  <div
    id="page-host-root"
    class="page-host-root"
    :style="hostStyle"
  >
    <HostedIframe
      v-for="page in pilotStore.allPages.filter(page => page.descriptor.type === 'webview')"
      :key="page.instanceKey"
      :src="page.src"
      :active="page.active"
      :instance-key="page.instanceKey"
      :descriptor="page.descriptor"
    />
    <HostedRemoteVue
      v-for="page in pilotStore.allPages.filter(page => page.descriptor.type === 'vue')"
      :key="page.instanceKey"
      :url="page.src"
      :active="page.active"
      :instance-key="page.instanceKey"
      :kvid="page.descriptor.kvid"
      :descriptor="page.descriptor"
    />
    <HostedUmd
      v-for="page in pilotStore.allPages.filter(page => page.descriptor.type === 'umd')"
      :key="page.instanceKey"
      :component-name="page.src"
      :component-tag="page.componentTag"
      :route-query="page.descriptor.query"
      :active="page.active"
      :instance-key="page.instanceKey"
      :descriptor="page.descriptor"
    />
  </div>
</template>

<style scoped>
.page-host-root {
  position: fixed;
  /* Keep hosted pages above the layout, but below UMD dialogs teleported to body (z-50). */
  z-index: 10;
  pointer-events: none;
  overflow: hidden;
}
</style>
