<script setup lang="ts">
  import { ref, shallowRef, computed, onMounted, onUnmounted, watch } from 'vue';
  import type { Component } from 'vue';
  import { useTeleportManager, generateComponentCacheKey } from '@/store/modules/teleport-manager';
  import { loadRemoteSfc } from './remote-sfc';

  const props = defineProps<{
    url: string;
    pageId: string;
    kvid?: string;
    functionKvid?: string;
    routeQuery?: Record<string, string>;
    backendOrigin?: string;
    /** PageHost 模式下由永久宿主直接控制显隐，不依赖 TeleportManager。 */
    hosted?: boolean;
    active?: boolean;
    /** 旧链路默认 Teleport；PageHost 使用 false 在当前位置渲染。 */
    teleport?: boolean;
  }>();

  const emit = defineEmits<{
    (e: 'ready'): void;
    (e: 'cleanup'): void;
  }>();

  const {
    shouldShowPage,
    updatePageStatus,
    debouncedRequestActivation,
    getVueComponentGeneration,
    isVueComponentGenerationCurrent,
  } = useTeleportManager();

  const dynamicComponent = shallowRef<Component | null>(null);
  const componentError = ref<string | null>(null);
  const isLoading = ref(true);
  let isDisposed = false;

  // 缓存键只基于 URL 和 kvid（不要基于 pageId，因为 pageId 每次都会变）
  const cacheKey = computed(() =>
    generateComponentCacheKey(props.url, props.kvid || '', props.backendOrigin)
  );

  // 是否显示
  const shouldRender = computed(() =>
    props.hosted ? props.active !== false : shouldShowPage(props.pageId)
  );

  // 远程组件的 URL
  const componentUrl = computed(() => {
    const origin = props.backendOrigin || '';
    const url = props.url || '';
    if (/^https?:\/\//i.test(url)) {
      return url;
    }
    return `${origin}${url}`;
  });

  async function loadRemoteComponent() {
    const key = cacheKey.value;
    const generation = getVueComponentGeneration(key);
    const isCurrent = () =>
      !isDisposed && key === cacheKey.value && isVueComponentGenerationCurrent(key, generation);

    isLoading.value = true;
    componentError.value = null;
    try {
      const component = await loadRemoteSfc(componentUrl.value, key);
      if (isCurrent()) dynamicComponent.value = component;
    } catch (error) {
      if (isCurrent()) {
        const message = error instanceof Error ? error.message : String(error);
        componentError.value = `加载组件失败: ${message}`;
      }
    } finally {
      if (isCurrent()) {
        isLoading.value = false;
        if (!props.hosted) updatePageStatus(props.pageId, 'ready');
        emit('ready');
      }
    }
  }

  // 监听显示状态
  watch(
    () => shouldRender.value,
    show => {
      if (props.hosted) return;
      if (show) {
        debouncedRequestActivation(props.pageId);
        updatePageStatus(props.pageId, 'active');
      } else {
        updatePageStatus(props.pageId, 'hidden');
      }
    },
    { immediate: true }
  );

  onMounted(() => {
    if (!props.hosted) updatePageStatus(props.pageId, 'loading');
    loadRemoteComponent();
  });

  onUnmounted(() => {
    isDisposed = true;
    emit('cleanup');
    dynamicComponent.value = null;
  });

  // 暴露 reload 方法
  defineExpose({ reload: loadRemoteComponent, loadFailed: computed(() => !!componentError.value) });
</script>

<template>
  <Teleport
    to="#extjs-root"
    :disabled="teleport === false"
  >
    <div
      v-show="shouldRender"
      class="vue-component-container"
      :data-page-id="pageId"
    >
      <!-- 加载状态 -->
      <div
        v-if="isLoading"
        class="vue-loading"
      >
        <span>加载中...</span>
      </div>

      <!-- 错误状态 -->
      <div
        v-else-if="componentError"
        class="vue-error"
      >
        <p>{{ componentError }}</p>
        <p>URL: {{ componentUrl }}</p>
      </div>

      <!-- 动态组件 -->
      <component
        v-else-if="dynamicComponent"
        :is="dynamicComponent"
        class="vue-component-content"
      />

      <!-- 空状态 -->
      <div
        v-else
        class="vue-empty"
      >
        <p>组件不存在</p>
      </div>
    </div>
  </Teleport>
</template>

<style scoped>
  .vue-component-container {
    pointer-events: auto;
    position: absolute;
    top: 0;
    left: 0;
    width: 100%;
    height: 100%;
    background-color: transparent;
    overflow: auto;
  }

  .vue-component-content {
    width: 100%;
    height: 100%;
  }

  .vue-loading,
  .vue-error,
  .vue-empty {
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    width: 100%;
    height: 100%;
    color: #909399;
    font-size: 14px;
  }

  .vue-error {
    color: #f56c6c;
  }
</style>
