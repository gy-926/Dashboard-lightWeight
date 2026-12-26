<script setup lang="ts">
  import { computed, ref, watch } from 'vue';
  import { useMenuStore } from '../global-menu/store';
  import type { MenuItem } from '../global-menu/types';
  import WorkspaceBrand from '../WorkspaceBrand.vue';

  const props = defineProps<{ mobile?: boolean }>();
  const emit = defineEmits<{ dismiss: [] }>();
  const store = useMenuStore();
  const mixed = computed(() => !props.mobile && store.theme.layout === 'mix');
  const collapsed = computed(() => !props.mobile && store.siderCollapsed);
  const folded = ref(new Set<string>());

  // 分组仅用于导航展示，保留实际路径和后台返回的子菜单层级。
  const groups = computed(() => {
    if (mixed.value) return [{ name: '', items: store.mixSiderMenuList }];
    const entries: MenuItem[] = [];
    const modules: MenuItem[] = [];
    const pages: MenuItem[] = [];
    const system: MenuItem[] = [];
    for (const item of store.visibleMenuList) {
      if (item.path === '/system') system.push(item);
      else if (['/home', '/runtime-lab', '/umd-showcase', '/runtime-monitor'].includes(item.path)) entries.push(item);
      else if (['/umd-management', '/umd-menu-config'].includes(item.path) || item.meta?.umdLibrary) modules.push(item);
      else pages.push(item);
    }
    return [
      { name: '工作台', items: entries },
      { name: '业务应用', items: pages },
      { name: '模块管理', items: modules },
      { name: '', items: system },
    ].filter(group => group.items.length);
  });

  function toggle(name: string) {
    if (folded.value.has(name)) folded.value.delete(name);
    else folded.value.add(name);
  }

  watch(() => store.selectedKey, () => {
    const root = store.breadcrumbs[0];
    const group = groups.value.find(group => group.items.some(item => item.key === root?.key));
    if (group) folded.value.delete(group.name);
  });

  function onKeydown(event: KeyboardEvent) {
    const current = event.target as HTMLElement;
    if (!['ArrowUp', 'ArrowDown', 'Home', 'End'].includes(event.key)) return;
    const entries = Array.from((event.currentTarget as HTMLElement).querySelectorAll('button'));
    const index = entries.findIndex(button => button === current);
    if (index === -1) return;
    event.preventDefault();
    const next = event.key === 'Home' ? 0 : event.key === 'End' ? entries.length - 1 :
      (index + (event.key === 'ArrowDown' ? 1 : -1) + entries.length) % entries.length;
    entries[next]?.focus();
  }
</script>

<template>
  <aside
    class="hub-sidebar flex flex-col overflow-hidden"
    :class="{ 'is-mobile': mobile, 'is-collapsed': collapsed }"
    :style="{ width: mobile ? '100%' : collapsed ? '72px' : 'clamp(200px, ' + store.theme.siderWidth + 'px, 320px)' }"
  >
    <div class="brand-row">
      <WorkspaceBrand :compact="collapsed" @click="emit('dismiss')" />
      <button v-if="mobile" class="ml-auto h-11 w-11 shrink-0" aria-label="关闭导航" @click="emit('dismiss')">
        <i class="fas fa-xmark" />
      </button>
    </div>
    <nav class="flex-1 overflow-y-auto overflow-x-hidden" aria-label="主菜单" @keydown="onKeydown">
      <div v-for="group in groups" :key="group.name" class="nav-group">
        <button
          v-if="group.name && !collapsed" class="group-toggle"
          :aria-expanded="!folded.has(group.name)" @click="toggle(group.name)"
        >
          {{ group.name }}
          <i :class="['fas', folded.has(group.name) ? 'fa-angle-right' : 'fa-angle-down']" />
        </button>
        <GlobalMenu
          v-if="collapsed || !folded.has(group.name)"
          :menu="group.items" :collapsed="collapsed" @select="mobile && emit('dismiss')"
        />
      </div>
    </nav>
    <button
      v-if="!mobile" class="collapse-toggle"
      :aria-label="collapsed ? '展开侧边栏' : '收起侧边栏'"
      @click="store.toggleSider()"
    >
      <i :class="['fas', collapsed ? 'fa-angles-right' : 'fa-angles-left']" />
      <span v-if="!collapsed">收起菜单</span>
    </button>
  </aside>
</template>

<style scoped>
  .hub-sidebar { color: var(--hub-muted); background: var(--hub-frame); border-right: 1px solid var(--hub-border); }
  .brand-row { display: flex; align-items: center; padding-inline: 20px; height: var(--hub-toolbar-height); flex-shrink: 0; }
  .is-collapsed .brand-row { justify-content: center; }
  nav { padding: 8px 12px; }
  .nav-group + .nav-group { margin-top: 14px; }
  .group-toggle, .collapse-toggle { display: flex; align-items: center; padding: 0 12px; font-size: 13px; }
  .group-toggle { width: 100%; justify-content: space-between; min-height: 32px; }
  .group-toggle i { font-size: 11px; }
  .group-toggle:hover, .collapse-toggle:hover { color: var(--hub-ink); }
  .collapse-toggle { flex: none; min-height: 36px; margin: 12px; border-radius: 6px; gap: 12px; justify-content: center; }
  .hub-sidebar :deep(nav li > button) { color: var(--hub-muted); padding-block: var(--hub-menu-py); gap: 10px; }
  .hub-sidebar :deep(nav li > button > i) { display: grid; place-items: center; }
  .hub-sidebar :deep(nav li > button:hover),
  .hub-sidebar :deep(nav li > button.bg-primary-bg), .collapse-toggle:hover { color: var(--hub-ink); background: var(--hub-active); }
  .hub-sidebar :deep(nav li > button[aria-current="page"]) { color: var(--hub-accent); font-weight: 600; }
  .is-mobile { height: 100dvh; }
  .is-mobile :deep(nav li > button), .is-mobile .group-toggle { min-height: 44px; }
</style>
