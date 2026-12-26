<script setup lang="ts">
import { onErrorCaptured, ref, watchPostEffect } from 'vue';
import { useRuntimeMonitor } from '@/store/modules/runtime-monitor';
import UmdComponentPage from '@/views/_builtin/umd-component/index.vue';
import type { PageIdentityQuery } from './types';
import type { PageDescriptor } from './types';
import { provideHostedPageLifecycle } from './lifecycle';

defineOptions({ inheritAttrs: false });
const props = defineProps<{
  componentName: string;
  componentTag?: string;
  routeQuery?: PageIdentityQuery;
  active: boolean;
  instanceKey: string;
  descriptor: PageDescriptor;
}>();

provideHostedPageLifecycle(props);
const page = ref<{ isRegistered: boolean; isLoading: boolean } | null>(null);
const loaded = useRuntimeMonitor().capture.observeLoad(props.instanceKey);
let renderFailed = false;
onErrorCaptured(() => {
  renderFailed = true;
  loaded('组件渲染异常');
});
watchPostEffect(() => {
  if (page.value && !page.value.isLoading && !renderFailed) {
    loaded(page.value.isRegistered ? undefined : '组件未注册');
  }
});
</script>

<template>
  <div
    v-show="active"
    class="page-host-umd-container"
    :data-page-host-instance="instanceKey"
  >
    <UmdComponentPage
      ref="page"
      v-bind="$attrs"
      :component-name="componentName"
      :component-tag="componentTag"
      :route-query="routeQuery"
      :hosted="true"
    />
  </div>
</template>

<style scoped>
.page-host-umd-container {
  position: absolute;
  inset: 0;
  pointer-events: auto;
  overflow: hidden;
}
</style>
