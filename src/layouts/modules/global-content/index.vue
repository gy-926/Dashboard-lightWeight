<script setup lang="ts">
  import { computed, h, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue';
  import { useRoute } from 'vue-router';
  import { useWorkspaceActivity } from '@/store/modules/workspace-activity';
  import { useMenuStore } from '@/layouts/modules/global-menu/store';
  import { useTeleportManager } from '@/store/modules/teleport-manager';
  import { isDynamicPageRoute, shouldBypassRouteKeepAlive } from '@/router/page-route';
  import { toPageHostRoute } from '@/runtime/page-host/route';
  import { usePageHostPilotStore } from '@/runtime/page-host/pilot-store';

  const props = withDefaults(
    defineProps<{
      showTabs?: boolean;
      keepAlive?: boolean;
    }>(),
    {
      showTabs: true,
      keepAlive: true,
    }
  );

  const menuStore = useMenuStore();
  const teleportManager = useTeleportManager();
  const route = useRoute();
  const pageHostPilot = usePageHostPilotStore();
  useWorkspaceActivity();
  const pageHostAnchor = ref<HTMLElement | null>(null);
  let pageHostResizeObserver: ResizeObserver | null = null;

  function updatePageHostBounds() {
    const anchor = pageHostAnchor.value;
    if (!anchor) return;
    const rect = anchor.getBoundingClientRect();
    pageHostPilot.setBounds({
      top: rect.top,
      left: rect.left,
      width: rect.width,
      height: rect.height,
    });
  }

  onMounted(async () => {
    await nextTick();
    updatePageHostBounds();
    if (pageHostAnchor.value && typeof ResizeObserver !== 'undefined') {
      pageHostResizeObserver = new ResizeObserver(updatePageHostBounds);
      pageHostResizeObserver.observe(pageHostAnchor.value);
    }
    window.addEventListener('resize', updatePageHostBounds, { passive: true });
    window.addEventListener('scroll', updatePageHostBounds, true);
  });

  onBeforeUnmount(() => {
    pageHostResizeObserver?.disconnect();
    pageHostResizeObserver = null;
    window.removeEventListener('resize', updatePageHostBounds);
    window.removeEventListener('scroll', updatePageHostBounds, true);
    pageHostPilot.clearBounds();
  });

  const currentViewRecord = computed(() => {
    const passthroughRecord = route.matched.find(record => record.meta?.passthrough === true);
    return passthroughRecord ?? route.matched[route.matched.length - 1];
  });

  const currentViewName = computed(() => {
    return String(currentViewRecord.value?.name || route.name || '');
  });

  const currentViewKey = computed(() => {
    if (route.name === 'umd-showcase' || route.name === 'runtime-lab' || route.name === 'umd-menu-config') {
      return route.path;
    }
    if (currentViewRecord.value?.meta?.passthrough) {
      return String(currentViewRecord.value.name || currentViewRecord.value.path || route.fullPath);
    }
    return route.fullPath;
  });

  // 监听路由变化，非动态页面路由时隐藏旧链路的动态组件
  watch(
    () => [route.path, route.name, route.meta?.type],
    () => {
      if (!isDynamicPageRoute(route)) {
        teleportManager.hideAllPages();
      }
    },
    { immediate: true }
  );

  const bypassRouteKeepAlive = computed(() => shouldBypassRouteKeepAlive(route));

  // 是否应该使用 keep-alive（动态路由不使用）
  const shouldKeepAlive = computed(() => {
    return props.keepAlive && !bypassRouteKeepAlive.value;
  });
  const isPilotReserved = computed(() => pageHostPilot.isReservedPath(route.path));
  function retryHostedPage() {
    const pageRoute = toPageHostRoute(route);
    if (pageHostPilot.prepareRoute(pageRoute, true)) void pageHostPilot.resolveRoute(pageRoute);
  }
  const isPilotResolving = computed(() => pageHostPilot.resolvingPath === route.path);

  // 缓存的组件列表（使用路由名称作为缓存 key）
  const cachedViews = computed(() => {
    // KeepAlive include 匹配的是组件的 name 属性
    // 我们将使用包装组件，将其 name 设置为路由的 name
    const views = menuStore.tabsList
      .map(tab => tab.key) // tab.key 通常存储路由的 name
      .filter((key): key is string => !!key);

    return views;
  });

  const showTabs = computed(() => props.showTabs && menuStore.theme.showTabs);

  // 判断是否需要全宽布局（带内边距的页面）
  const isFullWidthLayout = computed(() => {
    return [
      'home',
      'umd-management',
      'umd-showcase',
      'runtime-monitor',
      'umd-menu-config',
      'feature-list',
      'user-list',
      'organization',
      'menu-config',
    ].includes(String(route.name));
  });

  // 缓存包装组件定义，避免重复创建导致组件重置
  const wrapperMap = new Map<string, any>();

  // 监听 cachedViews 变化，清理不再使用的 wrapper 缓存
  watch(cachedViews, views => {
    const viewSet = new Set(views);
    for (const key of wrapperMap.keys()) {
      if (!viewSet.has(key)) {
        wrapperMap.delete(key);
      }
    }
  });

  // 包装组件函数：动态设置组件名称以匹配路由名称，从而使 keep-alive 生效
  const wrapComponent = (component: any, routeName: string) => {
    if (!component) return component;

    // 如果组件已经有了正确的名称，直接返回
    if (component.type && component.type.name === routeName) {
      return component;
    }

    // 检查缓存
    if (wrapperMap.has(routeName)) {
      return wrapperMap.get(routeName);
    }

    // 创建一个包装组件
    const wrapper = {
      name: routeName, // 关键：设置组件名称与 cachedViews 中的名称一致
      render() {
        return h(component);
      },
    };

    wrapperMap.set(routeName, wrapper);
    return wrapper;
  };
</script>

<template>
  <main class="flex-1 flex flex-col min-h-0">
    <!-- 标签页 -->
    <div
      v-if="showTabs"
      class="flex shrink-0 items-center border-b border-[var(--hub-border)] px-2 md:px-3"
      style="height: var(--hub-tab-height, 42px)"
    >
      <GlobalTab class="flex-1 min-w-0" />
    </div>

    <!-- 内容区域 -->
    <div class="workspace-scroll relative min-h-0 flex-1 overflow-y-auto p-0">
      <!-- 稳定的挂载点让保活演示中的 iframe 在工作台切换标签时留在文档中。 -->
      <div id="workspace-stage"></div>
      <div
        ref="pageHostAnchor"
        :class="[
          {
            'empty-anchor': route.name === 'runtime-lab',
            'workspace-page': isFullWidthLayout,
            'flex h-full flex-col': route.name === 'menu-config' || route.name === 'organization',
          },
          'min-h-full relative',
        ]"
      >
        <div v-if="pageHostPilot.loadError?.path === route.path" role="alert" class="p-6 text-center text-sm text-gray-600 dark:text-gray-300">
          <p>{{ pageHostPilot.loadError.message }}</p>
          <button type="button" class="mt-4 rounded bg-primary px-4 py-2 text-white" @click="retryHostedPage">重新加载页面</button>
        </div>
        <div
          v-else-if="isPilotResolving"
          class="absolute inset-0 flex items-center justify-center text-sm text-gray-500"
        >
          页面加载中...
        </div>
        <!-- 仅切出当前页面，保留 KeepAlive 本身及其他标签的缓存。 -->
        <template v-if="shouldKeepAlive">
          <router-view v-slot="{ Component }">
            <transition
              enter-active-class="tab-enter-active"
              enter-from-class="tab-enter-from"
              enter-to-class="tab-enter-to"
              leave-active-class="tab-leave-active"
              leave-from-class="tab-leave-from"
              leave-to-class="tab-leave-to"
            >
              <keep-alive :include="cachedViews">
                <component
                  v-if="!isPilotReserved"
                  :is="wrapComponent(Component, currentViewName)"
                  :key="currentViewKey"
                />
              </keep-alive>
            </transition>
          </router-view>
        </template>

        <template v-else-if="!isPilotReserved">
          <router-view v-slot="{ Component }">
            <transition
              enter-active-class="tab-enter-active"
              enter-from-class="tab-enter-from"
              enter-to-class="tab-enter-to"
              leave-active-class="tab-leave-active"
              leave-from-class="tab-leave-from"
              leave-to-class="tab-leave-to"
            >
              <component
                :is="Component"
                :key="currentViewKey"
              />
            </transition>
          </router-view>
        </template>
      </div>

      <!-- ExtJS/Iframe 挂载点 -->
      <div
        id="extjs-root"
        style="
          width: 100%;
          height: 100%;
          position: absolute;
          top: 0;
          left: 0;
          pointer-events: none;
          z-index: 100;
        "
      ></div>
    </div>
  </main>
</template>

<style scoped>
  .workspace-scroll { --workspace-gutter: 20px; }
  .workspace-page { --umd-page-gutter: 0px; width: 100%; padding: 24px var(--workspace-gutter); }
  .empty-anchor { min-height: 0; padding: 0; }
  html[data-density="compact"] .workspace-page { padding-block: 16px; }
  @media (prefers-reduced-motion: reduce) {
    .workspace-scroll .tab-enter-active, .workspace-scroll .tab-leave-active { transition: none; }
  }

  /*
 * 内容区标签切换过渡：纯 opacity 淡入淡出
 * - 不使用 translateY，避免 layout 触发和视觉抖动
 * - will-change: opacity 让浏览器提前将元素提升为合成层（GPU），切换更顺滑
 * - enter/leave 同时进行（交叉淡化），无等待延迟
 */
  .tab-enter-active {
    transition: opacity 160ms ease-out;
    will-change: opacity;
  }

  .tab-leave-active {
    transition: opacity 100ms ease-in;
    will-change: opacity;
    /* 脱离文档流，让新页面同时淡入，不占位 */
    position: absolute;
    top: 0;
    left: 0;
    width: 100%;
  }

  .tab-enter-from {
    opacity: 0;
  }

  .tab-enter-to {
    opacity: 1;
  }

  .tab-leave-from {
    opacity: 1;
  }

  .tab-leave-to {
    opacity: 0;
  }
</style>
