<script setup lang="ts">
  import { computed, nextTick, onActivated, onBeforeUnmount, onDeactivated, provide, ref, watch } from 'vue';
  import { useRoute, useRouter } from 'vue-router';
  import { useMenuStore } from '@/layouts/modules/global-menu/store';
  import { useWorkspaceActivity } from '@/store/modules/workspace-activity';
  import HostedRemoteVue from '@/runtime/page-host/HostedRemoteVue.vue';
  import HostedIframe from '@/runtime/page-host/HostedIframe.vue';
  import HostedUmd from '@/runtime/page-host/HostedUmd.vue';
  import { destroyHostedPageLifecycle } from '@/runtime/page-host/lifecycle';
  import type { HostedPageType, PageDescriptor } from '@/runtime/page-host/types';
  import ActivityList from '@/components/ActivityList.vue';
  import { vLegacyDemo } from '@/views/umd-showcase/legacy-demo';

  defineOptions({ name: 'runtime-lab' });
  const menu = useMenuStore();
  const activity = useWorkspaceActivity();
  const router = useRouter();
  const route = useRoute();
  const active = ref(true);
  const dirty = ref(false);
  const selected = ref<HostedPageType>('vue');
  const descriptors = {
    vue: { title: '样品登记', format: 'Vue', url: '/runtime-lab/sample.vue', icon: 'fa-pen-to-square' },
    webview: { title: '历史报告', format: 'iframe', url: '/runtime-lab/report.html', icon: 'fa-file-lines' },
    umd: { title: '消息联调', format: 'UMD', url: 'HostInteractionDemo', icon: 'fa-tower-broadcast' },
  };
  interface Instance { id: number; key: string; descriptor: PageDescriptor }
  const pages = ref<Partial<Record<HostedPageType, Instance>>>({});
  const current = computed(() => pages.value[selected.value]);
  const instances = computed(() => Object.values(pages.value).filter((page): page is Instance => !!page));
  const count = computed(() => instances.value.length);
  let nextId = 1;
  let reportFrame: HTMLIFrameElement | undefined;

  function setDirty(value: boolean) {
    dirty.value = value;
    menu.setTabDirty('/runtime-lab', value);
  }
  provide(Symbol.for('gavinyin.lab.dirty'), setDirty);
  function sendTheme(frame = reportFrame) {
    if (!frame) return;
    reportFrame = frame;
    frame.contentWindow?.postMessage({
      type: 'gavinyin.lab.theme', dark: menu.theme.darkMode, color: menu.theme.primaryColor,
    }, location.origin);
  }
  watch(() => [menu.theme.darkMode, menu.theme.primaryColor], () => sendTheme());

  function log(item: Instance, action: string) {
    activity.record('lab', descriptors[item.descriptor.type].title + ' #' + item.id + ' ' + action);
  }
  function open(type: HostedPageType) {
    if (current.value && type !== selected.value) log(current.value, '转入后台');
    selected.value = type;
    if (pages.value[type]) {
      log(pages.value[type], '恢复显示');
      return;
    }
    const id = nextId++;
    const key = 'lab-' + type + '-' + id;
    const descriptor = { type, tabKey: key, path: '/runtime-lab', url: descriptors[type].url };
    pages.value[type] = { id, key, descriptor };
  }
  async function release(refresh: boolean) {
    const page = current.value;
    if (!page) return;
    const type = page.descriptor.type;
    if (type === 'vue') setDirty(false);
    if (type === 'webview') reportFrame = undefined;
    destroyHostedPageLifecycle(page.key, refresh ? 'refresh' : 'close');
    delete pages.value[type];
    await nextTick();
    log(page, refresh ? '已销毁 · 刷新' : '已销毁 · 关闭');
    if (refresh && active.value && selected.value === type) open(type);
  }

  // Keep the real iframe in the DOM even when Vue parks its parent in KeepAlive.
  function pageFromRoute() {
    const value = route.query.page;
    return value === 'iframe' ? 'webview' : value === 'umd' ? 'umd' : value === 'vue' ? 'vue' : undefined;
  }
  watch(() => [route.name, route.query.page], () => {
    if (route.name !== 'runtime-lab' || !active.value) return;
    const type = pageFromRoute();
    if (!count.value || (type && (type !== selected.value || !current.value))) open(type ?? 'vue');
  }, { immediate: true });
  function select(type: HostedPageType) {
    if (selected.value !== type || !current.value) open(type);
    if (route.query.page) void router.replace('/runtime-lab');
  }
  onDeactivated(() => {
    active.value = false;
    if (current.value) log(current.value, '转入后台');
  });
  onActivated(() => {
    if (active.value) return;
    active.value = true;
    open(pageFromRoute() ?? selected.value);
  });
  onBeforeUnmount(() => {
    setDirty(false);
    for (const item of instances.value) log(item, '已销毁 · 退出演示');
  });
</script>

<template>
  <div>
    <!-- 直接打开演示链接时，宿主挂载点和本页在同一轮渲染中创建。 -->
    <Teleport defer to="#workspace-stage">
      <section v-show="active" class="runtime-lab" :class="{ 'showcase-dark': menu.theme.darkMode }">
        <header>
          <h1>页面保活</h1>
          <p>填写样品名称，切换到历史报告再回来。实例编号不变，输入的内容也会保留。</p>
        </header>
        <div class="lab-grid">
          <div class="lab-main">
            <div class="lab-nav" role="group" aria-label="切换演示页面">
              <button v-for="(demo, type) in descriptors" :key="type"
                :aria-pressed="selected === type" @click="select(type)">
                <i class="fas" :class="demo.icon" aria-hidden="true" />
                {{ demo.title }}<small>{{ demo.format }}</small>
                <span v-if="type === 'vue' && dirty" class="dirty" aria-label="未保存" />
              </button>
            </div>
            <div class="lab-bar">
              <span>{{ current ? '当前实例 #' + current.id : '实例已关闭' }}</span>
              <div>
                <button :disabled="!current" @click="release(true)"><i class="fas fa-rotate-right" />刷新实例</button>
                <button :disabled="!current" @click="release(false)"><i class="fas fa-xmark" />关闭实例</button>
              </div>
            </div>
            <div class="lab-surface">
              <template v-for="item in instances" :key="item.key">
                <HostedRemoteVue v-if="item.descriptor.type === 'vue'" :active="active && selected === 'vue'"
                  :url="item.descriptor.url" :instance-key="item.key" :descriptor="item.descriptor"
                  @vue:mounted="log(item, '已创建')" />
                <HostedIframe v-else-if="item.descriptor.type === 'webview'" title="历史报告查询" :active="active && selected === 'webview'"
                  :src="item.descriptor.url" :instance-key="item.key" :descriptor="item.descriptor"
                  @ready="sendTheme" @vue:mounted="log(item, '已创建')" />
                <div v-else v-legacy-demo class="demo-view interaction">
                  <HostedUmd :active="active && selected === 'umd'" :component-name="item.descriptor.url"
                    :instance-key="item.key" :descriptor="item.descriptor"
                    :route-query="{ theme: menu.theme.darkMode ? 'dark' : 'light', hostName: 'GavinYin Hub' }"
                    @vue:mounted="log(item, '已创建')" @navigate="router.push('/umd-management')"
                    @host-message="log(item, '已收到消息')" @count-change="log(item, '已更新计数')" />
                </div>
              </template>
              <div v-if="!current" class="lab-empty">
                <i class="fas fa-layer-group" />
                <p>这个页面的实例已释放，其他页面仍然保留。</p>
                <button @click="open(selected)">重新打开{{ descriptors[selected].title }}</button>
              </div>
            </div>
            <footer>
              <strong>已保留 {{ count }} 个实例</strong>
              <span>刷新或关闭实例会清除这个页面的临时数据。</span>
            </footer>
          </div>
          <ActivityList lab />
        </div>
      </section>
    </Teleport>
  </div>
</template>

<style scoped src="./runtime-lab.css"></style>
<style scoped src="../umd-showcase/legacy-demo.css"></style>
