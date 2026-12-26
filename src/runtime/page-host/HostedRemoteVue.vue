<script setup lang="ts">
import { nextTick, onErrorCaptured, ref } from 'vue';
import { useRuntimeMonitor } from '@/store/modules/runtime-monitor';
import VueComponent from '@/views/_builtin/iframe-page/vueComponent.vue';
import { provideHostedPageLifecycle } from './lifecycle';
import type { PageDescriptor } from './types';

const props = defineProps<{
  url: string;
  active: boolean;
  instanceKey: string;
  kvid?: string;
  descriptor: PageDescriptor;
}>();

provideHostedPageLifecycle(props);
const page = ref<{ loadFailed: boolean } | null>(null);
const loaded = useRuntimeMonitor().capture.observeLoad(props.instanceKey);
let renderVersion = 0;
onErrorCaptured(() => {
  renderVersion++;
  loaded('组件渲染异常');
});

async function handleReady() {
  // 子组件此时仅完成远程编译，必须等首轮 setup / render 成功才能报告就绪。
  const version = ++renderVersion;
  await nextTick();
  if (version !== renderVersion || !page.value) return;
  loaded(page.value.loadFailed ? '页面加载失败' : undefined);
}
</script>

<template>
  <div
    v-show="active"
    class="page-host-vue-container"
    :data-page-host-instance="instanceKey"
  >
    <VueComponent
      ref="page"
      @ready="handleReady"
      :url="url"
      :page-id="instanceKey"
      :kvid="kvid"
      :hosted="true"
      :active="active"
      :teleport="false"
    />
  </div>
</template>

<style scoped>
.page-host-vue-container {
  position: absolute;
  inset: 0;
  pointer-events: auto;
  overflow: hidden;
}
</style>
