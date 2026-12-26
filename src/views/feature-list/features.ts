import type { DepartmentRecord } from '@/api/dashboard-admin';
import type { FunctionForm, FunctionItem, RenderType, SourceType } from '@/composables/permission-admin/types';
import { parseJsonParameters } from '@/utils/json-parameters';

export const sourceNames: Record<SourceType, string> = {
  manual: '手工维护',
  umd: 'UMD 导入',
  system: '系统功能',
};

export const accessNames = {
  granted: '已授权',
  partial: '授权不完整',
  none: '未授权',
  unknown: '无法判断',
};

export interface FeatureFilters {
  keyword: string;
  renderType: RenderType | '';
  sourceType: SourceType | '';
  enabled: 'enabled' | 'disabled' | '';
  access: keyof typeof accessNames | '';
}

export function emptyFilters(): FeatureFilters {
  return { keyword: '', renderType: '', sourceType: '', enabled: '', access: '' };
}

export interface FeatureAccess {
  ordinary: boolean;
  departments: string[];
  activeDepartments: number;
  state: keyof typeof accessNames;
}

// Authorization is the intersection of the ordinary role and active department
// grants. Inactive bindings still need to be visible and removable in the editor.
export function indexAccess(
  items: FunctionItem[],
  ordinaryFunctions: string[] | undefined,
  departments: Pick<DepartmentRecord, 'id' | 'is_active'>[],
  assignments: Record<string, string[]>
) {
  const ordinary = new Set(ordinaryFunctions);
  const index = new Map<string, FeatureAccess>();
  for (const { kvid } of items) {
    index.set(kvid, {
      ordinary: ordinary.has(kvid), departments: [], activeDepartments: 0, state: 'unknown',
    });
  }
  for (const department of departments) {
    for (const id of new Set(assignments[department.id] ?? [])) {
      const row = index.get(id);
      if (!row) continue;
      row.departments.push(department.id);
      if (department.is_active) row.activeDepartments++;
    }
  }
  for (const row of index.values()) {
    if (!ordinaryFunctions) continue;
    if (row.ordinary && row.activeDepartments) row.state = 'granted';
    else row.state = row.ordinary || row.departments.length ? 'partial' : 'none';
  }
  return index;
}

export function filterFeatures(
  items: FunctionItem[],
  filters: FeatureFilters,
  access: Map<string, FeatureAccess>
) {
  const query = filters.keyword.trim().toLowerCase();
  return items.filter(item => {
    if (filters.renderType && item.render_type !== filters.renderType) return false;
    if (filters.sourceType && item.source_type !== filters.sourceType) return false;
    if (filters.enabled && item.is_active !== (filters.enabled === 'enabled')) return false;
    if (filters.access && access.get(item.kvid)?.state !== filters.access) return false;
    return !query || [
      item.title, item.handler, item.source_component, item.source_module, item.source_url, item.kvid, item.remark,
    ].some(text => text?.toLowerCase().includes(query));
  });
}

export function formatParameters(text: string) {
  return JSON.stringify(parseJsonParameters(text), null, 2);
}

export function featurePayload(id: string, form: FunctionForm, parameters: string): FunctionItem {
  return {
    kvid: id,
    title: form.title.trim(),
    handler: form.handler.trim(),
    render_type: form.render_type,
    source_type: form.source_type,
    source_module: form.source_module.trim() || null,
    source_component: form.source_component.trim() || null,
    source_url: form.source_url.trim() || null,
    remark: form.remark.trim() || null,
    icon: form.icon.trim() || null,
    sort_order: Number(form.sort_order) || 0,
    is_active: form.is_active,
    parameters: parseJsonParameters(parameters),
  };
}
