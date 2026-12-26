<script setup lang="ts">
  import { ref, computed, onMounted, onUnmounted, nextTick } from 'vue';
  import { useRouter, useRoute } from 'vue-router';
  import { useMenuStore } from '@/layouts/modules/global-menu/store';
  import GlobalTopMenu from '../global-menu/GlobalTopMenu.vue';
  import UserProfileModal from './UserProfileModal.vue';
  import GlobalFunctionSearch from './GlobalFunctionSearch.vue';
  import type { MenuItem } from '../global-menu/types';
  import WorkspaceBrand from '../WorkspaceBrand.vue';
  import { onClickOutside } from '@vueuse/core';
  import { logout } from '@/api/nest-client';
  import { useUserProfile } from '@/composables/useUserProfile';
  import { reloadDynamicRoutes, clearDynamicRoutesState } from '@/router';
  import { setAuthenticatedFlag } from '@/utils/auth-state';
  import { useTeleportManager } from '@/store/modules/teleport-manager';
  import {
    createPageRefreshGate,
    runPageRefreshTransaction,
  } from '@/runtime/page-host/refresh-transaction';
  import { usePageHostPilotStore } from '@/runtime/page-host/pilot-store';

  const props = defineProps<{
    showSiderToggle?: boolean;
    mobile?: boolean;
  }>();

  defineEmits<{
    (event: 'open-theme-drawer'): void;
    (event: 'open-navigation'): void;
  }>();

  const router = useRouter();
  const route = useRoute();
  const menuStore = useMenuStore();
  const teleportManager = useTeleportManager();
  const pageHostPilot = usePageHostPilotStore();

  // 全屏功能
  const supportsFullscreen = document.fullscreenEnabled;
  const isFullscreen = ref(false);
  const isRefreshing = ref(false);
  const refreshGate = createPageRefreshGate();

  function toggleFullscreen() {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen();
    } else {
      document.exitFullscreen();
    }
  }

  function onFullscreenChange() {
    isFullscreen.value = !!document.fullscreenElement;
  }

  // 刷新当前标签页
  async function refreshCurrentTab() {
    await refreshGate.run(async () => {
      isRefreshing.value = true;

      try {
        const status = await runPageRefreshTransaction({
          path: route.path,
          fullPath: route.fullPath,
          tabs: menuStore.tabsList,
          removeTab: (path, reason) => menuStore.removeTab(path, reason),
          navigate: target => router.push(target),
          afterBlank: nextTick,
        });

        if (status.endsWith('navigation-failed')) {
          console.warn(`[PageHost] 刷新未完成: ${status}`);
        }
        if (status === 'refreshed') {
          await pageHostPilot.waitForRouteResolution(route.path);
        }
      } catch (error) {
        console.error('[PageHost] 刷新事务失败，标签已恢复:', error);
      } finally {
        isRefreshing.value = false;
      }
    });
  }

  onMounted(() => {
    document.addEventListener('fullscreenchange', onFullscreenChange);
  });

  onUnmounted(() => {
    document.removeEventListener('fullscreenchange', onFullscreenChange);
  });

  // 顶部混合菜单只需切换根目录，页面标签由路由守卫统一处理。
  function handleMenuSelect(item: MenuItem) {
    if (isMixLayout.value) menuStore.setMixActiveRoot(item.key);
  }

  const account = ref<HTMLElement>();
  const userDropdownVisible = ref(false);
  onClickOutside(account, () => { userDropdownVisible.value = false; });
  function activateAccount(event: MouseEvent) {
    // The mouse opens this menu on hover. Keyboard and touch toggle it on activation.
    const hovering = event.detail && account.value?.matches(':hover') && !props.mobile
      && window.matchMedia('(hover: hover)').matches;
    userDropdownVisible.value = hovering || !userDropdownVisible.value;
  }

  const profileModalVisible = ref(false);
  function openProfileModal() {
    userDropdownVisible.value = false;
    profileModalVisible.value = true;
  }

  // 退出登录
  async function handleLogout() {
    try {
      // 先切换到登录页，确保业务页面和远程组件在会话失效前完成卸载。
      // 否则仍挂载的远程组件可能继续查询菜单并产生 401。
      await router.replace('/login');
      teleportManager.clearUserRuntime();

      await logout();

    } catch (error) {
      console.error('Logout failed:', error);
    } finally {
      // 退出登录后立即同步全局登录标记，保持现有守卫逻辑可用
      setAuthenticatedFlag(false);

      // 清除动态路由状态（不重新请求菜单接口），确保下次登录后重新加载
      clearDynamicRoutesState();

      // 清理 store 和缓存
      menuStore.resetState();
      // 只删除旧版本的会话标签缓存，保留主题、UMD 菜单偏好及同源其他应用的数据。
      localStorage.removeItem('kivii-tabs');
    }
  }

  // 是否为顶部菜单布局
  const isTopLayout = computed(() => menuStore.theme.layout === 'top');

  // 顶部菜单列表（只显示一级菜单）
  const topMenuList = computed(() => menuStore.visibleMenuList);

  // 是否为混合布局
  const isMixLayout = computed(() => menuStore.theme.layout === 'mix');

  // 混合布局下的顶部菜单
  const mixHeaderMenuList = computed(() => menuStore.mixHeaderMenuList);

  const { currentUserName, currentUserAvatar } = useUserProfile();
</script>

<template>
  <header class="hub-toolbar relative z-[150] flex h-14 shrink-0 items-center gap-2 px-3">
    <button
      v-if="mobile"
      class="nav-toggle"
      aria-label="打开导航"
      aria-haspopup="dialog"
      @click="$emit('open-navigation')"
    >
      <i class="fas fa-bars" />
    </button>
    <button
      v-else-if="showSiderToggle"
      class="nav-toggle"
      :title="menuStore.siderCollapsed ? '展开菜单' : '收起菜单'"
      @click="menuStore.toggleSider()"
    >
      <i class="fas fa-bars" />
    </button>
    <WorkspaceBrand v-else class="mx-2 max-w-48" />
    <div v-if="!mobile && !isTopLayout && !isMixLayout && menuStore.breadcrumbs.length" class="hub-trail">
      <template v-for="(crumb, index) in menuStore.breadcrumbs" :key="crumb.key">
        <i v-if="index" class="fas fa-angle-right" aria-hidden="true" />
        <span class="truncate">{{ crumb.title }}</span>
      </template>
    </div>
    <div v-if="!mobile && (isTopLayout || isMixLayout)" class="h-full min-w-0 flex-1">
      <GlobalTopMenu
        :menu="isMixLayout ? mixHeaderMenuList : topMenuList"
        :layout-mode="isMixLayout ? 'mix' : 'top'"
        @select="handleMenuSelect"
      />
    </div>
    <div
      class="hub-actions ml-auto flex shrink-0 items-center gap-1"
      :class="{ 'is-mobile': mobile }"
    >
      <GlobalFunctionSearch @refresh="refreshCurrentTab" @settings="$emit('open-theme-drawer')" />
      <!-- 全屏按钮 -->
      <button
        v-if="supportsFullscreen"
        class="p-2 rounded-lg text-gray-600 dark:text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-700/50 transition-colors"
        :title="isFullscreen ? '退出全屏' : '全屏'"
        @click="toggleFullscreen"
      >
        <i :class="['fas', isFullscreen ? 'fa-compress' : 'fa-expand']" />
      </button>

      <!-- 刷新当前标签页按钮 -->
      <button
        class="p-2 rounded-lg text-gray-600 dark:text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-700/50 transition-colors"
        title="刷新当前页"
        :disabled="isRefreshing"
        :aria-busy="isRefreshing"
        @click="refreshCurrentTab"
      >
        <i :class="['fas', 'fa-redo-alt', { 'fa-spin': isRefreshing }]" />
      </button>

      <!-- 主题切换按钮 -->
      <button
        class="p-2 rounded-lg text-gray-600 dark:text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-700/50 transition-colors"
        title="切换主题"
        @click="menuStore.toggleDarkMode()"
      >
        <i :class="['fas', menuStore.theme.darkMode ? 'fa-sun' : 'fa-moon']" />
      </button>

      <!-- 用户下拉菜单 -->
      <div
        ref="account"
        class="relative"
        @pointerenter="!mobile && $event.pointerType === 'mouse' && (userDropdownVisible = true)"
        @pointerleave="!mobile && $event.pointerType === 'mouse' && (userDropdownVisible = false)"
        @keydown.esc="userDropdownVisible = false"
      >
        <button
          class="flex items-center gap-2 p-2 rounded-lg hover:bg-gray-100 dark:hover:bg-gray-700/50 transition-colors"
          :aria-expanded="userDropdownVisible"
          :aria-label="currentUserName"
          @click="activateAccount"
        >
          <div
            class="hub-avatar w-7 h-7 rounded-full flex items-center justify-center overflow-hidden"
          >
            <img
              v-if="currentUserAvatar"
              :src="currentUserAvatar"
              class="w-full h-full object-cover"
              alt="avatar"
            />
            <i
              v-else
              class="fas fa-user text-xs"
            />
          </div>
          <span v-if="!mobile" class="hidden max-w-32 truncate text-sm lg:block">{{ currentUserName }}</span>
          <i v-if="!mobile" class="fas fa-chevron-down text-xs" />
        </button>

        <Transition
          enter-active-class="transition duration-200 ease-out"
          enter-from-class="opacity-0 scale-95"
          enter-to-class="opacity-100 scale-100"
          leave-active-class="transition duration-150 ease-out"
          leave-from-class="opacity-100 scale-100"
          leave-to-class="opacity-0 scale-95"
        >
          <div
            v-if="userDropdownVisible"
            class="absolute right-0 top-full w-48 bg-white dark:bg-gray-800 rounded-lg shadow-lg border border-gray-200 dark:border-gray-700 py-1 z-[200]"
          >
            <a
              href="#"
              class="flex items-center gap-2 px-4 py-2 text-sm text-gray-600 dark:text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-700/50"
              @click.prevent="openProfileModal"
            >
              <i class="fas fa-user-circle w-4" />
              <span>个人中心</span>
            </a>
            <hr class="my-1 border-gray-200 dark:border-gray-700" />
            <a
              href="#"
              class="flex items-center gap-2 px-4 py-2 text-sm text-red-600 dark:text-red-300 hover:bg-gray-100 dark:hover:bg-gray-700/50"
              @click.prevent="handleLogout"
            >
              <i class="fas fa-sign-out-alt w-4" />
              <span>退出登录</span>
            </a>
          </div>
        </Transition>
      </div>

      <!-- 主题设置按钮 -->
      <button
        class="p-2 rounded-lg text-gray-600 dark:text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-700/50 transition-colors"
        title="主题设置"
        @click="$emit('open-theme-drawer')"
      >
        <i class="fas fa-palette" />
      </button>
    </div>
  </header>

  <!-- 个人中心弹出框 -->
  <UserProfileModal v-model:visible="profileModalVisible" />
</template>

<style scoped>
  .hub-toolbar { color: var(--hub-muted); height: var(--hub-toolbar-height); background: var(--hub-paper); }
  .hub-trail { display: flex; align-items: center; min-width: 0; gap: 10px; font-size: 14px; }
  .hub-trail i { font-size: 10px; }
  .hub-trail span:last-child { color: var(--hub-ink); font-weight: 500; }
  .hub-avatar { color: var(--hub-ink); background: var(--hub-active); }
  .hub-actions > button, .hub-actions :deep(button[aria-label="搜索功能"]), .nav-toggle {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    min-width: 36px;
    min-height: 36px;
    border-radius: 8px;
    color: var(--hub-muted);
    font-size: 15px;
  }
  .hub-actions button:hover, .nav-toggle:hover { background-color: var(--hub-active); color: var(--hub-ink); }
  .hub-actions.is-mobile { gap: 0; }
  @media (max-width: 959px) {
    .hub-toolbar { height: 48px; padding-inline: 4px; gap: 0; }
    .hub-actions :deep(button), .nav-toggle { min-width: 44px; min-height: 44px; }
  }
</style>
