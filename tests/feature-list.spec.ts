import { effectScope, nextTick } from 'vue';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { saveDashboardFunction, replaceFunctionAccess } from '@/api/dashboard-functions';
import { createPermissionState } from '@/composables/permission-admin/state';
import { useFunctionAccess } from '@/composables/permission-admin/function-access';
import { useFeatureEditor } from '@/composables/permission-admin/feature-editor';
import type { FunctionItem } from '@/composables/permission-admin/types';
import { emptyFilters, filterFeatures, formatParameters, indexAccess } from '@/views/feature-list/features';
import { useFeatureDraft, type FeatureAdmin } from '@/views/feature-list/useFeatureDraft';

vi.mock('@/api/dashboard-functions', () => ({
  saveDashboardFunction: vi.fn(),
  replaceFunctionAccess: vi.fn(),
}));

const report: FunctionItem = {
  kvid: 'report', title: '报告查询', handler: '<ReportList />',
  source_component: 'ReportList', source_url: '/reports.js', source_module: 'QualityCenter',
  render_type: 'umd', source_type: 'umd', is_active: true, sort_order: 8,
  icon: null, parameters: { page: 2, archived: false }, remark: null,
};
const legacy: FunctionItem = {
  ...report, kvid: 'legacy', title: '历史查询', handler: '/history', source_url: null,
  source_component: null, source_module: null, render_type: 'webview', source_type: 'manual', is_active: false,
};
const functions = [report, legacy];
const departments = [{ id: 'east', is_active: true }, { id: 'west', is_active: false }];
const assignments = { east: ['report', 'report'], west: ['legacy'] };

describe('feature filters and access summary', () => {
  it('requires both an ordinary role and an active department for a complete grant', () => {
    const access = indexAccess(functions, ['report', 'legacy'], departments, assignments);
    expect(access.get('report')).toMatchObject({ state: 'granted', departments: ['east'] });
    expect(access.get('legacy')).toMatchObject({ state: 'partial', activeDepartments: 0 });
    expect(indexAccess(functions, [], departments, assignments).get('report')?.state).toBe('partial');
    expect(indexAccess(functions, ['report'], departments, {}).get('report')?.state).toBe('partial');
    expect(indexAccess(functions, [], departments, {}).get('report')?.state).toBe('none');
    expect(indexAccess(functions, undefined, departments, {}).get('report')?.state).toBe('unknown');
  });

  it('combines case-insensitive search with every filter and resets without reloading', () => {
    const access = indexAccess(functions, ['report'], departments, assignments);
    const filters = emptyFilters();
    filters.keyword = ' QualityCENTER ';
    expect(filterFeatures(functions, filters, access)).toEqual([report]);
    for (const query of ['报告', 'ReportList', '/reports.js', 'report']) {
      filters.keyword = query;
      expect(filterFeatures(functions, filters, access)).toEqual([report]);
    }
    filters.keyword = '查询';
    filters.renderType = 'webview';
    filters.sourceType = 'manual';
    filters.enabled = 'disabled';
    filters.access = 'partial';
    expect(filterFeatures(functions, filters, access)).toEqual([legacy]);
    filters.enabled = 'enabled';
    expect(filterFeatures(functions, filters, access)).toEqual([]);
    Object.assign(filters, emptyFilters());
    expect(filterFeatures(functions, filters, access)).toEqual(functions);
  });

  it('formats object parameters without coercing nested booleans, and rejects arrays', () => {
    expect(formatParameters('{"enabled":false}')).toBe('{\n  "enabled": false\n}');
    expect(formatParameters('')).toBe('{}');
    expect(() => formatParameters('[]')).toThrow('扩展参数必须是 JSON 对象');
  });
});

describe('feature draft writes', () => {
  const scopes: ReturnType<typeof effectScope>[] = [];
  function setup() {
    const scope = effectScope();
    scopes.push(scope);
    return scope.run(() => {
      const state = createPermissionState();
      const reload = { loadFunctions: vi.fn(), loadPermissionData: vi.fn() };
      const data = {
        ...state, ...reload, ...useFunctionAccess(state),
        ...useFeatureEditor(state, reload),
      } as FeatureAdmin;
      state.roles.value = [{ code: 'user', kvid: 'ordinary', name: '普通用户', is_active: true, remark: null }];
      return { ...data, draft: useFeatureDraft(data) };
    })!;
  }

  afterEach(() => {
    for (const scope of scopes.splice(0)) scope.stop();
    vi.resetAllMocks();
  });

  it('preserves invalid JSON and unsaved values, then posts the corrected record only', async () => {
    const state = setup();
    await state.draft.begin(report);
    expect(state.draft.dirty.value).toBe(false);
    state.parametersText.value = '{"unfinished":';
    await nextTick();
    expect(state.draft.prettify()).toBe(false);
    expect(await state.draft.save()).toBe('runtime');
    expect(state.parametersError.value).toBe('扩展参数必须是合法 JSON');
    expect(state.parametersText.value).toBe('{"unfinished":');
    expect(state.draft.dirty.value).toBe(true);
    expect(saveDashboardFunction).not.toHaveBeenCalled();
    state.parametersText.value = '{"enabled":false}';
    expect(await state.draft.save()).toBe('saved');
    expect(saveDashboardFunction).toHaveBeenCalledWith({ ...report, parameters: { enabled: false } });
    expect(replaceFunctionAccess).not.toHaveBeenCalled();
    expect(state.draft.dirty.value).toBe(false);
  });

  it('sends only an atomic access update from the grant shortcut', async () => {
    const state = setup();
    await state.draft.begin(report, 'access');
    state.draft.ordinary.value = true;
    state.draft.departmentIds.value = ['east', 'east'];
    expect(await state.draft.save()).toBe('saved');
    expect(replaceFunctionAccess).toHaveBeenCalledWith('report', ['ordinary'], ['east']);
    expect(saveDashboardFunction).not.toHaveBeenCalled();
  });

  it('retries only the failed grants after creating the record', async () => {
    const state = setup();
    await state.draft.begin();
    state.form.value.title = '新功能';
    state.form.value.handler = '/test';
    state.draft.ordinary.value = true;
    state.draft.departmentIds.value = ['east'];
    vi.mocked(replaceFunctionAccess).mockRejectedValueOnce(new Error('权限服务不可用'));
    expect(await state.draft.save()).toBe('access');
    expect(state.draft.failure.value).toContain('功能已保存，但授权保存失败');
    const savedId = vi.mocked(saveDashboardFunction).mock.calls[0][0].kvid;
    expect(state.editingKvid.value).toBe(savedId);
    expect(state.isModalOpen.value).toBe(true);
    expect(state.draft.dirty.value).toBe(true);
    expect(await state.draft.save()).toBe('saved');
    expect(saveDashboardFunction).toHaveBeenCalledTimes(1);
    expect(replaceFunctionAccess).toHaveBeenLastCalledWith(savedId, ['ordinary'], ['east']);
  });

  it('does not send grants or clear a draft when the initial save fails', async () => {
    const state = setup();
    await state.draft.begin(report);
    state.form.value.title = '更新后的名称';
    state.draft.ordinary.value = true;
    vi.mocked(saveDashboardFunction).mockRejectedValueOnce(new Error('服务不可用'));
    expect(await state.draft.save()).toBe('basic');
    expect(state.form.value.title).toBe('更新后的名称');
    expect(state.draft.dirty.value).toBe(true);
    expect(replaceFunctionAccess).not.toHaveBeenCalled();
  });
});
