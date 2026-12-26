import { afterEach, describe, expect, it, vi } from 'vitest';
import { createSSRApp, h, ref } from 'vue';
import { renderToString } from 'vue/server-renderer';
import { activateUmdVersion, listUmdVersions } from '@/api/dashboard-functions';
import { loadUmdOnDemand } from '@/utils/remoteComponentLoader';
import { useUmdVersions } from '@/views/umd-management/useUmdVersions';
import type { UmdVersionRecord } from '@/api/dashboard-functions';
import type { MenuItem } from '@/layouts/modules/global-menu/types';
import type { RemoteLibraryInfo } from '@/utils/umd/types';
import { showcaseUrl } from '@/utils/umd/showcase';
import { demoPath, filterModules, linkedMenus, moduleDependencies, moduleRows } from '@/views/umd-management/modules';
import { formatSize } from '@/views/umd-management/display';

function version(id: string, current = false, extra: Partial<UmdVersionRecord> = {}): UmdVersionRecord {
  return {
    id, name: '质控台', module_key: 'quality', version: id, file_id: id,
    is_current: current, file_available: true, sha256: 'a'.repeat(64),
    size: 523, original_name: 'quality.umd.js', created_by: 'u', created_at: '2026-10-01',
    sourceUrl: '/api/dashboard-assets/' + id + '/quality.umd.js',
    manifest: { componentsDetailed: [{ name: 'Report', zhName: '质量报告' }] },
    ...extra,
  };
}
const old = version('1.0');
const current = version('2.0', true);
const runtime: RemoteLibraryInfo = { url: current.sourceUrl, name: '质控台', status: 'success' };

describe('module inventory', () => {
  it('does not confuse an enabled version with an in-browser load of its predecessor', () => {
    const rows = moduleRows([old, current], [{ ...runtime, url: old.sourceUrl }]);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ status: 'pending', version: '2.0', current });
    expect(rows[0].runtime).toBeUndefined();
    expect(filterModules(rows, '', 'enabled')).toHaveLength(1);
    expect(filterModules(rows, '', 'loaded')).toHaveLength(0);
  });

  it('joins only the matching source and ignores the runtime cache token', () => {
    const rows = moduleRows([old, current], [
      { ...runtime, url: current.sourceUrl + '?__kivii_umd_v=abc' },
      { ...runtime, url: 'https://other.test' + current.sourceUrl, status: 'loading' },
    ]);
    expect(rows.map(item => item.status)).toEqual(['loaded', 'loading']);
    expect(rows[0].versions).toHaveLength(2);
  });

  it('distinguishes failures, missing files, inactive versions and available historical rollback', () => {
    expect(moduleRows([current], [{ ...runtime, status: 'error' }])[0].status).toBe('error');
    expect(moduleRows([{ ...current, file_available: false }], [runtime])[0].status).toBe('missing');
    expect(moduleRows([old], [])[0].status).toBe('inactive');
    expect(moduleRows([{ ...old, file_available: false }, current], [runtime])[0].status).toBe('loaded');
    expect(moduleRows([], [])).toEqual([]);
  });

  it('searches module identifiers, component names, labels and historical versions without mutating state', () => {
    const rows = moduleRows([current, old], [runtime]);
    for (const query of [' QUALITY ', 'repoRT', '质量报告', '1.0', 'quality.umd.js']) {
      expect(filterModules(rows, query, 'loaded')).toHaveLength(1);
    }
    expect(filterModules(rows, '质量报告', 'missing')).toHaveLength(0);
    expect(filterModules(rows, '', 'all')).toEqual(rows);
  });

  it('only links visible menu destinations with matching runtime or script metadata', () => {
    const row = moduleRows([old, current], [runtime])[0];
    const entry: MenuItem = {
      key: 'count', path: '/quality', title: '统计', meta: { pageScriptPath: current.sourceUrl },
    };
    const menu = [
      { ...entry, hidden: true, children: [entry] },
      { ...entry, path: '/none', meta: { umdComponent: 'Report' } },
      { ...entry, path: '/file', meta: { pageScriptPath: '/other/file.js' } },
      entry,
    ];
    expect(linkedMenus(row, menu)).toEqual([entry]);
    expect(linkedMenus(row, [])).toHaveLength(0);
    expect(demoPath(row, 'RuntimeOverview')).toBeUndefined();
  });

  it('links the built-in examples by trusted path, without treating unrelated exports as components', () => {
    const row = moduleRows([], [{
      ...runtime, url: showcaseUrl,
      manifest: { components: ['install', 'RuntimeOverview', 'HostInteractionDemo', 'ThemeSwitchTest', 'manifest'] },
      componentKeys: ['helper'],
    }])[0];
    expect(row.components).toHaveLength(3);
    expect(demoPath(row, 'RuntimeOverview')).toBe('/umd-showcase?demo=overview');
    expect(demoPath(row, 'ThemeSwitchTest')).toBeUndefined();
    expect(linkedMenus(row, [])).toEqual([]);
  });

  it('reports only declared dependencies and known sizes', () => {
    expect(moduleDependencies({})).toEqual([]);
    expect(moduleDependencies({ peerDependencies: { vue: '^3' }, externals: ['echarts'] })).toEqual(['vue ^3', 'echarts']);
    expect(formatSize(undefined)).toBe('未记录');
    expect(formatSize(523)).toBe('523 B');
  });
});

vi.mock('@/api/dashboard-functions', () => ({ activateUmdVersion: vi.fn(), listUmdVersions: vi.fn() }));
vi.mock('@/utils/remoteComponentLoader', () => ({ loadUmdOnDemand: vi.fn() }));
vi.mock('@/router/routes', () => ({ clearDynamicRoutesCache: vi.fn() }));

describe('version activation', () => {
  async function setup() {
    let versions!: ReturnType<typeof useUmdVersions>;
    await renderToString(createSSRApp({
      setup() {
        versions = useUmdVersions(ref(true));
        return () => h('div');
      },
    }));
    vi.stubGlobal('document', { baseURI: 'https://workspace.test/' });
    vi.stubGlobal('location', { origin: 'https://workspace.test' });
    vi.mocked(listUmdVersions).mockResolvedValueOnce([{ ...old }, { ...current }]);
    await versions.loadVersions();
    return versions;
  }

  afterEach(() => { vi.unstubAllGlobals(); vi.resetAllMocks(); });

  it('keeps activation on a script failure and retries only the script', async () => {
    const state = await setup();
    const enabled = { ...old, is_current: true };
    vi.mocked(activateUmdVersion).mockResolvedValueOnce({
      sourceUrl: old.sourceUrl, version: old.version, versionId: old.id, moduleKey: old.module_key,
    });
    vi.mocked(listUmdVersions).mockResolvedValueOnce([enabled]);
    vi.mocked(loadUmdOnDemand).mockRejectedValueOnce(new Error('网络异常'));
    await state.switchVersion(state.versions.value[0]);
    expect(state.versions.value[0].is_current).toBe(true);
    expect(state.feedback.value?.text).toContain('版本已启用，但组件加载失败');
    expect(state.switchingVersionId.value).toBeNull();
    await state.loadCurrent(state.versions.value[0]);
    expect(state.feedback.value?.error).toBe(false);
    expect(activateUmdVersion).toHaveBeenCalledTimes(1);
    expect(loadUmdOnDemand).toHaveBeenCalledTimes(2);
  });

  it('keeps the previous version when activation fails and refuses external scripts', async () => {
    const state = await setup();
    vi.mocked(activateUmdVersion).mockRejectedValueOnce(new Error('无权限'));
    await state.switchVersion(state.versions.value[0]);
    expect(state.feedback.value?.text).toContain('版本启用失败');
    expect(state.versions.value[1].is_current).toBe(true);
    await state.loadCurrent({ ...current, sourceUrl: 'https://other.test/untrusted.js' });
    expect(loadUmdOnDemand).not.toHaveBeenCalled();
  });
});
