import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createPinia, setActivePinia } from 'pinia';
import { nextTick } from 'vue';
import type { MenuItem } from '@/layouts/modules/global-menu/types';
import type { RemoteLibraryInfo } from '@/utils/umd/types';
import { showcaseUrl } from '@/utils/umd/showcase';
import { moduleRows } from '@/views/umd-management/modules';
import { businessEntries, matchesLibrary, menuLibrary, searchLibrary } from '@/views/umd-menu-config/menu-model';
import { useUmdMenuConfigStore } from '@/store/modules/umd-menu-config';

const runtime: RemoteLibraryInfo = {
  name: 'registry', url: '/packages/panels.js', status: 'success', showInMenu: true,
  manifest: { libName: 'FancyPanels', zhName: '指标库', componentsDetailed: [
    { name: 'Panel', zhName: '概览' }, { name: 'Review', zhName: '复核' },
  ] },
  componentKeys: ['Panel', 'Review', 'manifest', 'install', 'default'],
};
const row = moduleRows([], [runtime])[0];
const automatic: MenuItem = {
  key: 'panel', title: '监控台', path: '/registered/panel',
  meta: { umdLibrary: runtime.name, umdComponent: 'Panel' },
};
const business: MenuItem = {
  key: 'server', title: '复核入口', path: '/business/inspect',
  meta: { pageScriptPath: '/packages/panels.js?__kivii_umd_v=4', pageHandler: '<Review />' },
};

describe('UMD menu model', () => {
  it('preserves the runtime preference key and resolves only visible auto routes', () => {
    const lib = menuLibrary(row, [automatic, business, { ...automatic, hidden: true, path: '/hidden' }]);
    expect(lib.key).toBe('registry');
    expect(matchesLibrary(row, 'FancyPanels')).toBe(true);
    expect(lib.components.map(item => item.route?.path)).toEqual(['/registered/panel', undefined]);
    expect(menuLibrary(row, []).components.every(item => !item.route)).toBe(true);
    expect(searchLibrary(lib, '  paNEL ').map(item => item.name)).toEqual(['Panel']);
    expect(searchLibrary(lib, '复核').map(item => item.name)).toEqual(['Review']);
    expect(searchLibrary(lib, '指标库')).toHaveLength(2);
    expect(searchLibrary(lib, 'not present')).toEqual([]);
  });

  it('keeps real showcase links separate from generated routes and excludes metadata', () => {
    const demo = moduleRows([], [{
      name: '示例', url: showcaseUrl, showInMenu: false, status: 'success',
      componentKeys: ['RuntimeOverview', 'ThemeSwitchTest', 'manifest', 'injectStyles'],
    }])[0];
    const lib = menuLibrary(demo, [{ key: 'example', title: '运行示例', path: '/umd-showcase' }]);
    expect(lib.components).toHaveLength(2);
    expect(lib.components[0].demo).toBe('/umd-showcase?demo=overview');
    expect(lib.components[1].demo).toBeUndefined();
    expect(lib.components.every(item => !item.route)).toBe(true);
    expect(lib.reason).toContain('未开启自动菜单');
    expect(menuLibrary(demo, []).components[0].demo).toBeUndefined();
  });

  it('pairs only visible UMD business handlers with matching sources, including before a first load', () => {
    const entries = businessEntries([row], [
      automatic, business,
      { ...business, hidden: true, children: [business] },
      { ...business, meta: { ...business.meta, pageHandler: '/page.vue' } },
      { ...business, path: '//outside.example.test' },
      { ...business, path: '/other', meta: { pageScriptPath: '/other/bar.js', pageHandler: '<Bar_Box />' } },
    ]);
    expect(entries).toHaveLength(2);
    expect(entries[0]).toMatchObject({ component: 'Review', module: '指标库', status: '已加载' });
    expect(entries[1]).toMatchObject({ component: 'Bar_Box', module: 'bar.js', status: '未加载' });
    expect(businessEntries([], [business])[0]).toMatchObject({ component: 'Review', status: '未加载' });
  });
});

describe('browser UMD preferences', () => {
  beforeEach(() => {
    setActivePinia(createPinia());
    vi.stubGlobal('localStorage', { getItem: vi.fn(), setItem: vi.fn() });
  });
  afterEach(() => { vi.unstubAllGlobals(); });

  it('keeps individual choices across library switches, scoped actions and reloads', async () => {
    const store = useUmdMenuConfigStore();
    const names = ['Panel', 'Review'];
    store.setComponents('registry', ['Panel'], false, names);
    store.toggleLib('registry');
    store.toggleLib('registry');
    expect(store.isComponentVisible('registry', 'Panel')).toBe(false);
    expect(store.isComponentVisible('registry', 'Review')).toBe(true);
    store.toggleLib('registry');
    store.setComponents('registry', ['Panel'], true, names);
    expect(store.isComponentVisible('registry', 'Review')).toBe(false);
    await nextTick();
    expect(localStorage.setItem).toHaveBeenCalledTimes(1);
    const [key, data] = vi.mocked(localStorage.setItem).mock.calls[0];
    expect(key).toBe('kivii-umd-menu-config');
    vi.mocked(localStorage.getItem).mockReturnValue(data);
    setActivePinia(createPinia());
    const restored = useUmdMenuConfigStore();
    expect(restored.isComponentVisible('registry', 'Panel')).toBe(true);
    expect(restored.isComponentVisible('registry', 'Review')).toBe(false);
    restored.resetLib('registry');
    expect(restored.isComponentVisible('registry', 'Review')).toBe(true);
  });

  it('reads the original format, supports unusual keys and reports unavailable storage', async () => {
    vi.mocked(localStorage.getItem).mockReturnValue('{"old":{"enabled":false,"components":{"a":false}}}');
    vi.mocked(localStorage.setItem).mockImplementationOnce(() => { throw new Error('quota'); });
    const store = useUmdMenuConfigStore();
    expect(store.isLibVisible('old')).toBe(false);
    store.toggleLib('old');
    expect(store.isComponentVisible('old', 'a')).toBe(false);
    store.setComponents('__proto__', ['constructor'], false);
    expect(store.isComponentVisible('__proto__', 'constructor')).toBe(false);
    await nextTick();
    expect(store.storageError).toBe(true);
    store.resetAll();
    await nextTick();
    expect(store.storageError).toBe(false);
    expect(store.isComponentVisible('old', 'a')).toBe(true);
    expect(store.isComponentVisible('__proto__', 'constructor')).toBe(true);
  });
});
