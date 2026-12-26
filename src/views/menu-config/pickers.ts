import { computed } from 'vue';
import { createMenus } from '@/api/dashboard-admin';
import type { FunctionRow } from './types';
import type { MenuConfigState } from './state';
import { getFunctionDisplayName, getNodeRootKvid } from './model';
import type { useMenuTree } from './tree';
import type { useMenuDialog } from './dialog';

export function useMenuPickers(
  state: MenuConfigState,
  { buildRelatedFunctions, showAlert, generateId, syncNavigation }:
    Pick<ReturnType<typeof useMenuTree>, 'buildRelatedFunctions'> &
    Pick<ReturnType<typeof useMenuDialog>, 'showAlert'> &
    { generateId(): string; syncNavigation(message: string): Promise<void> }
) {
  const {
    menuRows, functionRows, selectedNode, form, functions, templatePickerOpen, templateSearch,
    templateFunctionKvid, relatePickerOpen, relateSearch, relateChecked, canRelateFunctions,
  } = state;
  function pickTemplate(item?: FunctionRow) {
    templateFunctionKvid.value = item?.kvid || '';
    form.value.template = getFunctionDisplayName(item);
    templatePickerOpen.value = false;
  }
  function filter(items: FunctionRow[], search: string) {
    const q = search.trim().toLowerCase();
    return items.filter(item => [getFunctionDisplayName(item), item.handler, item.source_component, item.kvid]
      .some(field => field?.toLowerCase().includes(q)));
  }
  const active = computed(() => functionRows.value.filter(item => item.is_active));
  const available = computed(() => {
    const used = new Set(functions.value.map(item => item.FunctionKvid));
    return active.value.filter(item => !used.has(item.kvid));
  });
  const filteredTemplateItems = computed(() => filter(active.value, templateSearch.value));
  const filteredRelateItems = computed(() => filter(available.value, relateSearch.value));

  function openRelatePicker() {
    if (!canRelateFunctions.value) return;
    relateChecked.value = [];
    relateSearch.value = '';
    relatePickerOpen.value = true;
  }

  async function confirmRelatePicker() {
    const current = selectedNode.value;
    if (!current || !canRelateFunctions.value || state.busy.value) return;
    const selectedFunctions = available.value.filter(item => relateChecked.value.includes(item.kvid));
    if (!selectedFunctions.length) return;
    const rootKvid = getNodeRootKvid(current);
    const parentKvid = current.__entityKind === 'root' ? null : current.id;
    const maxSort = functions.value.reduce((max, item) => Math.max(max, item.SortId), 0);
    const payload = selectedFunctions.map((func, index) => ({
      kvid: generateId(), parent_kvid: parentKvid, menu_root_kvid: rootKvid,
      title: getFunctionDisplayName(func) || func.handler,
      display_name: getFunctionDisplayName(func) || func.handler,
      internal_code: func.source_component ?? null, scope: 'Member', type: 'Page' as const,
      icon: func.icon ?? null, sort_order: maxSort + index + 1, remark: func.remark ?? null,
      function_kvid: func.kvid, parameters: func.parameters ?? {}, is_active: true,
    }));
    state.saving.value = true;
    try {
      const saved = await createMenus(payload);
      menuRows.value.push(...(Array.isArray(saved) ? saved : payload));
      functions.value = buildRelatedFunctions(current);
      state.page.value = state.totalPages.value;
      relatePickerOpen.value = false;
      await syncNavigation('已关联 ' + selectedFunctions.length + ' 个功能。');
    } catch (error) {
      await showAlert('关联失败：' + (error instanceof Error ? error.message : String(error)), '关联失败');
    } finally {
      state.saving.value = false;
    }
  }
  return { filteredTemplateItems, pickTemplate, filteredRelateItems, openRelatePicker, confirmRelatePicker };
}
