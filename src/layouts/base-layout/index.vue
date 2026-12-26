<script setup lang="ts">
import { ref, computed, onMounted, watch, provide, defineAsyncComponent } from 'vue'
import { useMediaQuery } from '@vueuse/core'
import { useRoute } from 'vue-router'
import { useMenuStore } from '@/layouts/modules/global-menu/store'
import type { MenuItem } from '@/layouts/modules/global-menu/types'

import { floatingKey } from '@/views/runtime-monitor/monitor'
import { useCurrentUser } from '@/api/nest-client'

const FloatingMonitor = defineAsyncComponent(() => import('@/views/runtime-monitor/FloatingMonitor.vue'))
const floating = ref(false)
provide(floatingKey, floating)
const currentUser = useCurrentUser()
watch(() => currentUser.value?.id, () => { floating.value = false })

const menuStore = useMenuStore()

// Narrow windows share the full menu tree without changing the saved desktop layout.
const narrow = useMediaQuery('(max-width: 959px)')
const navigation = ref<HTMLDialogElement>()
const layoutMode = computed(() => menuStore.theme.layout)

const showSider = computed(() => {
  if (narrow.value) return false
  if (layoutMode.value === 'side') return true
  if (layoutMode.value === 'mix') {
    // 混合模式下，只有当侧边栏有菜单项时才显示
    return menuStore.mixSiderMenuList.length > 0
  }
  return false
})

const themeDrawerVisible = ref(false)

function openThemeDrawer() {
  themeDrawerVisible.value = true
}

const route = useRoute()
watch([() => route.path, () => menuStore.visibleMenuList], ([path]) => {
  menuStore.recordVisit(path)
}, { immediate: true })
watch(() => route.path, (path) => {
  menuStore.setSelectedKey(path)
  const menuItem: MenuItem = {
    key: route.name as string || route.path,
    path,
    title: (route.meta?.title as string) || route.path,
    icon: route.meta?.icon as string,
    kvid:
      (typeof route.meta?.kvid === 'string' && route.meta.kvid) ||
      (typeof route.query.kvid === 'string' && route.query.kvid) ||
      undefined,
  }
  menuStore.addTab(menuItem)
}, { immediate: true })

onMounted(() => {
  if (menuStore.theme.darkMode) {
    document.documentElement.classList.add('dark')
  }
})
</script>

<template>
  <div class="hub-layout flex overflow-hidden" :class="{ compact: menuStore.theme.compact }">
    <!-- 侧边栏 -->
    <GlobalSider v-if="showSider" class="flex-shrink-0" />

    <dialog
      v-if="narrow"
      ref="navigation"
      class="hub-navigation"
      aria-label="工作台导航"
      @click.self="navigation?.close()"
    >
      <GlobalSider mobile @dismiss="navigation?.close()" />
    </dialog>

    <!-- 主内容区 -->
    <div class="flex-1 flex flex-col min-w-0">
      <!-- 头部 -->
      <GlobalHeader
        :show-sider-toggle="showSider"
        :mobile="narrow"
        @open-navigation="navigation?.showModal()"
        @open-theme-drawer="openThemeDrawer"
      />

      <!-- 内容区 -->
      <GlobalContent class="hub-content flex-1" />

      <GlobalFooter v-if="menuStore.theme.showFooter" class="flex-shrink-0" />
    </div>

    <GlobalWatermark />
    <FloatingMonitor v-if="floating" @close="floating = false" />

    <!-- 主题抽屉 -->
    <ThemeDrawer v-model="themeDrawerVisible" />
  </div>
</template>

<style scoped>
.hub-layout {
  --hub-frame: #f7f8fa;
  --hub-toolbar-height: 52px;
  --hub-menu-py: 9px;
  --hub-tab-height: 42px;
  --hub-paper: #fff;
  --hub-ink: #171923;
  --hub-muted: #595d6b;
  --hub-border: #e5e7eb;
  --hub-active: #edf1f9;
  --hub-accent: var(--primary-ink);
  height: 100vh;
  height: 100dvh;
  background: var(--hub-frame);
}
:global(.dark .hub-layout) {
  --hub-frame: #131417;
  --hub-paper: #1b1c21;
  --hub-ink: #f8f7f2;
  --hub-muted: #b7b9c4;
  --hub-border: #32343a;
  --hub-active: #2b2d36;
}
.hub-content {
  border-top: 1px solid var(--hub-border);
  background: var(--hub-paper);
  overflow: hidden;
}
@media (min-width: 960px) {
  .hub-layout.compact {
    --hub-toolbar-height: 44px;
    --hub-menu-py: 6px;
    --hub-tab-height: 35px;
  }
}
.hub-navigation {
  margin: 0;
  padding: 0;
  width: min(85vw, 300px);
  max-height: none;
  background: var(--hub-frame);
  color: var(--hub-ink);
}
.hub-navigation::backdrop { background: rgb(14 24 20 / 40%); }
@media (max-width: 959px) {
  .hub-content { margin: 0; border: 0; border-radius: 0; }
}
</style>
