import { computed, ref } from 'vue';
import { deleteMenu, saveMenu } from '@/api/dashboard-admin';
import type { Param, FnItem } from './types';
import type { MenuConfigState } from './state';
import { clampMinZero, paramsArrayToObject, validateParameters } from './model';
import type { useMenuDialog } from './dialog';

export function useMenuFunctionEditor(
  state: MenuConfigState,
  { showAlert, showConfirm, syncNavigation }: Pick<ReturnType<typeof useMenuDialog>, 'showAlert' | 'showConfirm'> &
    { syncNavigation(message: string): Promise<void> }
) {
  const { menuRows, functions, saving, busy, params } = state;

  async function clearParams() {
    if (await showConfirm('清空后，保存菜单将移除全部运行参数。', '清空运行参数？', '确认清空')) params.value = [];
  }

  async function removeFunction(fn: FnItem) {
    if (busy.value || !await showConfirm('从当前目录移除“' + fn.DisplayName + '”及其菜单参数。原功能会保留。', '确认移除关联？', '移除关联')) return;
    saving.value = true;
    try {
      await deleteMenu(fn.Kvid);
      menuRows.value = menuRows.value.filter(row => row.kvid !== fn.Kvid);
      functions.value = functions.value.filter(row => row.Kvid !== fn.Kvid);
      state.page.value = Math.min(state.page.value, state.totalPages.value);
      await syncNavigation('已移除“' + fn.DisplayName + '”的关联。');
    } catch (error) {
      await showAlert('删除失败：' + (error instanceof Error ? error.message : String(error)), '删除失败');
    } finally {
      saving.value = false;
    }
  }

  function startFnEdit(fn: FnItem, field: NonNullable<FnItem['__editing']>) {
    if (busy.value || fn.__editing) return;
    fn.__snapshot = {
      DisplayName: fn.DisplayName, SortId: fn.SortId, Icon: fn.Icon, Remark: fn.Remark,
    };
    fn.__editing = field;
  }
  function cancelFnEdit(fn: FnItem) {
    if (fn.__saving) return;
    if (fn.__snapshot) Object.assign(fn, fn.__snapshot);
    fn.__editing = '';
  }

  async function updateFnItem(fn: FnItem, patch: Partial<FnItem> = {}) {
    const raw = fn.__raw;
    if (!raw || busy.value) return false;
    const next = { ...fn, ...patch };
    fn.__saving = true;
    try {
      const saved = await saveMenu({
        ...raw, display_name: next.DisplayName.trim() || null, sort_order: clampMinZero(next.SortId),
        icon: next.Icon.trim() || null, remark: next.Remark.trim() || null,
        parameters: patch.Parameters ? paramsArrayToObject(patch.Parameters) : raw.parameters,
      });
      fn.__raw = saved;
      Object.assign(fn, patch);
      fn.DisplayName = saved.display_name || saved.title;
      fn.SortId = saved.sort_order;
      fn.__editing = '';
      const target = menuRows.value.find(item => item.kvid === fn.Kvid);
      if (target) Object.assign(target, saved);
      functions.value = [...functions.value].sort((a, b) => a.SortId - b.SortId);
      await syncNavigation('已保存关联功能“' + fn.DisplayName + '”。');
      return true;
    } catch (error) {
      await showAlert('保存失败：' + (error instanceof Error ? error.message : String(error)), '保存失败');
      return false;
    } finally {
      fn.__saving = false;
    }
  }

  async function commitFnEdit(fn: FnItem) {
    if (!fn.__editing || busy.value) return;
    fn.SortId = clampMinZero(fn.SortId);
    const before = fn.__snapshot;
    if (before && before.DisplayName === fn.DisplayName && before.SortId === fn.SortId &&
      before.Icon === fn.Icon && before.Remark === fn.Remark) {
      fn.__editing = '';
      return;
    }
    if (!fn.DisplayName.trim()) return showAlert('显示名称不能为空');
    await updateFnItem(fn);
  }

  const fnParamEditorTarget = ref<FnItem | null>(null);
  const fnParamDraft = ref<Param[]>([]);
  const fnParamDirty = computed(() => !!fnParamEditorTarget.value &&
    JSON.stringify(fnParamDraft.value) !== JSON.stringify(fnParamEditorTarget.value.Parameters));

  function openFnParamEditor(fn: FnItem) {
    fnParamEditorTarget.value = fn;
    fnParamDraft.value = fn.Parameters.map(param => ({ ...param }));
  }
  function closeFnParamEditor() {
    fnParamEditorTarget.value = null;
    fnParamDraft.value = [];
  }
  async function cancelFnParamEditor() {
    if (busy.value) return;
    if (!fnParamDirty.value || await showConfirm('本次编辑的功能参数将丢失。', '放弃参数修改？', '放弃更改')) closeFnParamEditor();
  }
  async function saveFnParamDraft() {
    const target = fnParamEditorTarget.value;
    if (!target) return;
    const validation = validateParameters(fnParamDraft.value);
    if (validation) return showAlert(validation);
    if (await updateFnItem(target, { Parameters: fnParamDraft.value })) closeFnParamEditor();
  }
  return {
    clearParams, removeFunction, updateFnItem, startFnEdit, cancelFnEdit, commitFnEdit,
    fnParamEditorTarget, fnParamDirty, fnParamDraft, openFnParamEditor, closeFnParamEditor,
    cancelFnParamEditor, saveFnParamDraft,
  };
}
