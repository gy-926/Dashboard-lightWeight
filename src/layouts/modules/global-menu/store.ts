import { defineStore } from 'pinia';
import { computed, onScopeDispose, ref } from 'vue';
import type { RouteRecordRaw } from 'vue-router';
import type { MenuItem, ThemeConfig } from './types';
import { findMenuParents, flattenMenu, transformRouteToMenu } from './types';
import { useUmdMenuConfigStore } from '@/store/modules/umd-menu-config';
import { useTeleportManager } from '@/store/modules/teleport-manager';
import { usePageHostPilotStore } from '@/runtime/page-host/pilot-store';
import type { PageDestroyReason } from '@/runtime/page-host/types';
import { getCurrentUser, onAuthChange } from '@/api/nest-client';

const THEME_STORAGE_KEY = 'kivii-theme';

const defaultTheme: ThemeConfig = {
  layout: 'side',
  primaryColor: '#002fa7',
  darkMode: false,
  compact: false,
  siderWidth: 220,
  showTabs: true,
  showFooter: false,
  showWatermark: false,
  watermarkText: 'Dashboard',
  preserveHomeTab: true,
};

function loadThemeConfig(): ThemeConfig {
  try {
    const saved = localStorage.getItem(THEME_STORAGE_KEY);
    if (!saved) return { ...defaultTheme };
    const parsed = JSON.parse(saved);
    return {
      ...defaultTheme,
      ...(parsed && typeof parsed === 'object' ? parsed : {}),
    };
  } catch {
    return { ...defaultTheme };
  }
}

function persistTheme(theme: ThemeConfig) {
  localStorage.setItem(THEME_STORAGE_KEY, JSON.stringify(theme));
}

function applyTheme(theme: ThemeConfig) {
  const root = document.documentElement;
  root.dataset.density = theme.compact ? 'compact' : 'default';
  root.style.setProperty('--ui-primary-color', theme.primaryColor);
  root.style.setProperty('--color-primary', theme.primaryColor);
  root.style.setProperty(
    '--color-primary-hover',
    `color-mix(in srgb, ${theme.primaryColor} 84%, black)`
  );
  root.style.setProperty(
    '--color-primary-light',
    `color-mix(in srgb, ${theme.primaryColor} 18%, white)`
  );
  root.style.setProperty(
    '--color-primary-dark',
    `color-mix(in srgb, ${theme.primaryColor} 78%, black)`
  );
  root.style.setProperty(
    '--color-primary-bg',
    `color-mix(in srgb, ${theme.primaryColor} 10%, transparent)`
  );
  root.style.setProperty(
    '--color-primary-dark-mode-light',
    `color-mix(in srgb, ${theme.primaryColor} 20%, transparent)`
  );
  root.style.setProperty(
    '--color-primary-dark-mode-bg',
    `color-mix(in srgb, ${theme.primaryColor} 12%, transparent)`
  );
  root.style.setProperty(
    '--color-primary-dark-mode-hover',
    `color-mix(in srgb, ${theme.primaryColor} 26%, transparent)`
  );
  root.style.setProperty('--nprogress-color', theme.primaryColor);
  if (theme.darkMode) {
    root.classList.add('dark');
  } else {
    root.classList.remove('dark');
  }
}

function cloneTab(item: MenuItem): MenuItem {
  return {
    key: item.key,
    path: item.path,
    title: item.title,
    icon: item.icon,
    description: item.description,
    hidden: item.hidden,
    alwaysShow: item.alwaysShow,
    parentPath: item.parentPath,
    meta: item.meta ? { ...item.meta } : undefined,
    redirect: item.redirect,
    kvid: item.kvid,
    children: [],
  };
}

function findMenuByPath(menu: MenuItem[], path: string): MenuItem | null {
  for (const item of menu) {
    if (item.path === path) return item;
    if (item.children?.length) {
      const child = findMenuByPath(item.children, path);
      if (child) return child;
    }
  }
  return null;
}

function getRootMenuByPath(menu: MenuItem[], path: string): MenuItem | null {
  for (const item of menu) {
    if (item.path === path) return item;
    if (item.children?.length) {
      const child = findMenuByPath(item.children, path);
      if (child) return item;
    }
  }
  return null;
}

function getTabKvid(tab: MenuItem): string | undefined {
  const meta = tab.meta as Record<string, unknown> | undefined;
  const metaKvid = typeof meta?.kvid === 'string' ? meta.kvid : undefined;
  return tab.kvid || metaKvid;
}

export const useMenuStore = defineStore('global-menu', () => {
  const teleportManager = useTeleportManager();

  const allMenuItems = ref<MenuItem[]>([]);
  const currentRole = ref(getCurrentUser()?.role);
  const menuList = computed(() =>
    currentRole.value === 'super_admin'
      ? allMenuItems.value
      : allMenuItems.value.filter(item => item.key !== 'system' && item.path !== '/system')
  );
  // 所有导航入口共用同一棵可见菜单树。隐藏组件仍可由原有运行时管理。
  const umdConfig = useUmdMenuConfigStore();
  function visibleItems(items: MenuItem[]): MenuItem[] {
    const visible: MenuItem[] = [];
    for (const item of items) {
      const library = item.meta?.umdLibrary;
      const component = item.meta?.umdComponent;
      if (item.hidden || (item.meta?.requiresSuperAdmin && currentRole.value !== 'super_admin')) continue;
      if (typeof library === 'string' && (!umdConfig.isLibVisible(library) ||
        (typeof component === 'string' && !umdConfig.isComponentVisible(library, component)))) continue;
      if (item.children?.length) {
        const children = visibleItems(item.children);
        if (children.length) visible.push({ ...item, children });
      } else if (item.path && item.path !== '/blank') visible.push(item);
    }
    return visible;
  }
  const visibleMenuList = computed(() => visibleItems(menuList.value));
  const pagesByPath = computed(() => new Map(
    flattenMenu(visibleMenuList.value).filter(item => !item.children?.length).map(item => [item.path, item])
  ));

  // 仅保留本窗口、当前用户和入口的菜单路径，不保存查询参数、标题或实例状态。
  function recentKey() {
    const id = getCurrentUser()?.id;
    return id ? 'hub-recent:' + location.pathname + ':' + id : '';
  }
  function readRecent(key: string): string[] {
    if (!key) return [];
    try {
      const paths = JSON.parse(sessionStorage.getItem(key) || '[]');
      return Array.isArray(paths) ? paths.filter(path => typeof path === 'string').slice(0, 10) : [];
    } catch { return []; }
  }
  let historyKey = recentKey();
  const recentPaths = ref(readRecent(historyKey));
  const recentItems = computed(() => recentPaths.value.flatMap(path => {
    const page = pagesByPath.value.get(path);
    return page ? [page] : [];
  }));
  function recordVisit(path: string) {
    if (!historyKey || path === '/home' || !pagesByPath.value.has(path) || recentPaths.value[0] === path) return;
    recentPaths.value = [path, ...recentPaths.value.filter(previous => previous !== path)].slice(0, 10);
    try { sessionStorage.setItem(historyKey, JSON.stringify(recentPaths.value)); } catch { /* 仅在内存记录 */ }
  }
  function clearRecent() {
    recentPaths.value = [];
    if (historyKey) {
      try { sessionStorage.removeItem(historyKey); } catch { /* 浏览器禁用存储 */ }
    }
  }

  const tabsList = ref<MenuItem[]>([]);
  const pinnedPaths = ref(new Set<string>());
  const dirtyPaths = ref(new Set<string>());
  const unsubscribeAuth = onAuthChange(() => {
    const key = recentKey();
    if (key !== historyKey) {
      clearRecent();
      historyKey = key;
      recentPaths.value = readRecent(key);
      pinnedPaths.value.clear();
      dirtyPaths.value.clear();
    }
    currentRole.value = getCurrentUser()?.role;
    if (currentRole.value !== 'super_admin') {
      const removed = tabsList.value.filter(
        tab => tab.path === '/system' || tab.path.startsWith('/system/')
      );
      tabsList.value = tabsList.value.filter(tab => !removed.includes(tab));
      removed.forEach(tab => cleanupTabCache(tab));
    }
  });
  onScopeDispose(unsubscribeAuth);
  const openKeys = ref<string[]>([]);
  const selectedKey = ref('');
  const siderCollapsed = ref(false);
  const mixActiveRootKey = ref('');
  const theme = ref<ThemeConfig>(loadThemeConfig());

  applyTheme(theme.value);

  // 混合布局的顶部导航只负责切换根目录，子菜单统一由侧边栏展示。
  // 移除 children，避免 GlobalTopMenu 将根目录渲染成下拉菜单。
  const mixHeaderMenuList = computed(() =>
    visibleMenuList.value.map(item => ({ ...item, children: [] }))
  );
  const mixSiderMenuList = computed(() => {
    if (!mixActiveRootKey.value) return [];
    const root = visibleMenuList.value.find(item => item.key === mixActiveRootKey.value);
    return root?.children ?? [];
  });

  const breadcrumbs = computed(() => {
    const path = selectedKey.value;
    if (!path) return [];
    const parents = findMenuParents(menuList.value, path);
    const current = findMenuByPath(menuList.value, path);
    return current ? [...parents, current] : parents;
  });

  function setTheme(nextTheme: Partial<ThemeConfig>, persist = true) {
    theme.value = {
      ...theme.value,
      ...nextTheme,
    };
    if (nextTheme.preserveHomeTab !== undefined) sortPinned();
    if (persist) persistTheme(theme.value);
    applyTheme(theme.value);
  }

  function syncStoredTheme(event: StorageEvent) {
    if (event.key !== THEME_STORAGE_KEY || !event.newValue) return;
    try {
      const incoming = JSON.parse(event.newValue);
      if (!incoming || typeof incoming !== 'object' || Array.isArray(incoming)) return;
      const next: Partial<ThemeConfig> = {};
      for (const key of Object.keys(defaultTheme) as Array<keyof ThemeConfig>) {
        const value = incoming[key];
        if (typeof value !== typeof defaultTheme[key]) continue;
        if (key === 'layout' && !['side', 'top', 'mix'].includes(value)) continue;
        if (typeof value === 'number' && !Number.isFinite(value)) continue;
        Object.assign(next, { [key]: value });
      }
      setTheme(next, false);
    } catch {
      /* Ignore malformed configuration from another tab. */
    }
  }
  window.addEventListener('storage', syncStoredTheme);
  onScopeDispose(() => window.removeEventListener('storage', syncStoredTheme));

  function toggleDarkMode() {
    setTheme({ darkMode: !theme.value.darkMode });
  }

  function toggleSider() {
    siderCollapsed.value = !siderCollapsed.value;
  }

  function setMenuFromRoutes(routes: RouteRecordRaw[]) {
    allMenuItems.value = transformRouteToMenu(routes);
    if (!menuList.value.some(item => item.key === mixActiveRootKey.value)) {
      mixActiveRootKey.value = menuList.value[0]?.key ?? '';
    }
    // 更新标题和图标，不能替换保活标签的实例标识或移除未保存的页面。
    for (const tab of tabsList.value) {
      if (!tab.kvid) continue;
      const page = pagesByPath.value.get(tab.path);
      if (page && page.kvid === tab.kvid) {
        tab.title = page.title;
        tab.icon = page.icon;
      }
    }
    if (selectedKey.value) {
      setSelectedKey(selectedKey.value);
    }
  }

  function openKey(key: string) {
    if (!openKeys.value.includes(key)) {
      openKeys.value = [...openKeys.value, key];
    }
  }

  function closeAllKeys() {
    openKeys.value = [];
  }

  function toggleOpenKey(key: string) {
    if (openKeys.value.includes(key)) {
      openKeys.value = openKeys.value.filter(item => item !== key);
      return;
    }
    openKeys.value = [...openKeys.value, key];
  }

  function setMixActiveRoot(key: string) {
    mixActiveRootKey.value = key;
  }

  function setSelectedKey(path: string) {
    selectedKey.value = path;

    const parents = findMenuParents(menuList.value, path);
    openKeys.value = Array.from(new Set(parents.map(item => item.key)));

    const root = getRootMenuByPath(menuList.value, path);
    if (root) {
      mixActiveRootKey.value = root.key;
    }
  }

  function addTab(item: MenuItem) {
    if (!item?.path || item.path === '/blank') return;
    if (
      (item.path === '/system' || item.path.startsWith('/system/')) &&
      currentRole.value !== 'super_admin'
    )
      return;

    const existingIndex = tabsList.value.findIndex(tab => tab.path === item.path);
    if (existingIndex !== -1) {
      const existing = tabsList.value[existingIndex];
      tabsList.value.splice(existingIndex, 1, {
        ...existing,
        ...cloneTab(item),
      });
      return;
    }

    tabsList.value.push(cloneTab(item));
    if (isTabPinned(item.path)) sortPinned();
  }

  function cleanupTabCache(tab: MenuItem, reason: PageDestroyReason = 'close') {
    dirtyPaths.value.delete(tab.path);
    if (reason !== 'refresh') pinnedPaths.value.delete(tab.path);
    usePageHostPilotStore().removeByPath(tab.path, reason);
    teleportManager.removeComponentCacheByPath(tab.path, getTabKvid(tab));
  }

  function isTabPinned(path: string) {
    return path === '/home' ? theme.value.preserveHomeTab : pinnedPaths.value.has(path);
  }

  function sortPinned() {
    tabsList.value.sort((a, b) => Number(isTabPinned(b.path)) - Number(isTabPinned(a.path)));
  }

  function toggleTabPin(path: string) {
    if (!tabsList.value.some(tab => tab.path === path)) return;
    if (path === '/home') {
      setTheme({ preserveHomeTab: !theme.value.preserveHomeTab });
      return;
    }
    if (isTabPinned(path)) pinnedPaths.value.delete(path);
    else pinnedPaths.value.add(path);
    sortPinned();
  }

  function moveTab(path: string, index: number) {
    const tabs = tabsList.value;
    const from = tabs.findIndex(tab => tab.path === path);
    if (from < 0 || from === index || !tabs[index] || isTabPinned(path) !== isTabPinned(tabs[index].path)) return;
    const [tab] = tabs.splice(from, 1);
    tabs.splice(index, 0, tab);
  }

  // 页面主动上报，禁止从 DOM 输入事件猜测业务保存状态。
  function setTabDirty(path: string, dirty: boolean) {
    if (!dirty) dirtyPaths.value.delete(path);
    else if (tabsList.value.some(tab => tab.path === path)) dirtyPaths.value.add(path);
  }

  function isTabDirty(path: string) {
    return dirtyPaths.value.has(path);
  }

  async function removeTab(path: string, reason: PageDestroyReason = 'close') {
    const index = tabsList.value.findIndex(tab => tab.path === path);
    if (index < 0 || (isTabPinned(path) && reason !== 'refresh')) return;
    // 刷新事务持有此数组的引用，需要原地删除以便按原索引恢复。
    const [target] = tabsList.value.splice(index, 1);
    cleanupTabCache(target, reason);
  }

  function removeMatchingTabs(match: (tab: MenuItem, index: number) => boolean) {
    const removed = tabsList.value.filter((tab, index) => !isTabPinned(tab.path) && match(tab, index));
    const paths = new Set(removed.map(tab => tab.path));
    tabsList.value = tabsList.value.filter(tab => !paths.has(tab.path));
    removed.forEach(tab => cleanupTabCache(tab));
  }

  async function removeOtherTabs(targetPath: string) {
    if (tabsList.value.some(tab => tab.path === targetPath))
      removeMatchingTabs(tab => tab.path !== targetPath);
  }

  async function removeLeftTabs(targetPath: string) {
    const target = tabsList.value.findIndex(tab => tab.path === targetPath);
    if (target >= 0) removeMatchingTabs((_, index) => index < target);
  }

  async function removeRightTabs(targetPath: string) {
    const target = tabsList.value.findIndex(tab => tab.path === targetPath);
    if (target >= 0) removeMatchingTabs((_, index) => index > target);
  }

  async function removeAllTabs() {
    removeMatchingTabs(() => true);
  }

  // 关闭单个菜单 key（用于子菜单飞出层离开）
  function closeKey(key: string) {
    const index = openKeys.value.indexOf(key);
    if (index > -1) {
      openKeys.value.splice(index, 1);
    }
  }

  function resetState() {
    clearRecent();
    pinnedPaths.value.clear();
    dirtyPaths.value.clear();
    allMenuItems.value = [];
    tabsList.value = [];
    openKeys.value = [];
    selectedKey.value = '';
    siderCollapsed.value = false;
    mixActiveRootKey.value = '';
    usePageHostPilotStore().clear('logout');
  }

  return {
    menuList,
    visibleMenuList,
    recentItems,
    recordVisit,
    clearRecent,
    tabsList,
    isTabPinned,
    toggleTabPin,
    moveTab,
    setTabDirty,
    isTabDirty,
    openKeys,
    selectedKey,
    siderCollapsed,
    mixActiveRootKey,
    theme,
    mixHeaderMenuList,
    mixSiderMenuList,
    breadcrumbs,
    setTheme,
    toggleDarkMode,
    toggleSider,
    setMenuFromRoutes,
    openKey,
    closeAllKeys,
    toggleOpenKey,
    setMixActiveRoot,
    setSelectedKey,
    addTab,
    removeTab,
    removeOtherTabs,
    removeLeftTabs,
    removeRightTabs,
    removeAllTabs,
    closeKey,
    resetState,
  };
});
