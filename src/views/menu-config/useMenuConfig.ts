import { computed, onMounted, onBeforeUnmount, onDeactivated, watch } from 'vue';
import { onBeforeRouteLeave } from 'vue-router';
import { useMenuStore } from '@/layouts/modules/global-menu/store';
import { refreshWorkspaceMenus } from '@/router';
import { createMenuConfigState } from './state';
import { useMenuDialog } from './dialog';
import { useMenuTree } from './tree';
import { useMenuFunctionEditor } from './function-editor';
import { useMenuPickers } from './pickers';
import { useMenuNodeEditor } from './node-editor';
import type { TreeNodeData } from './types';

export function useMenuConfig() {
  const state = createMenuConfigState();
  const menu = useMenuStore();
  const dialogs = useMenuDialog(state);
  const tree = useMenuTree(state);
  async function syncNavigation(message: string) {
    try {
      await refreshWorkspaceMenus();
      state.syncFailed.value = false;
      state.notice.value = message;
    } catch {
      state.syncFailed.value = true;
      state.notice.value = '更改已保存，但工作台导航同步失败。请重试同步，无需再次保存。';
    }
  }
  async function retrySync() {
    if (state.busy.value) return;
    state.saving.value = true;
    try { await syncNavigation('工作台导航已同步。'); }
    finally { state.saving.value = false; }
  }
  const actions = { ...dialogs, ...tree, syncNavigation };
  const functions = useMenuFunctionEditor(state, actions);
  const nodes = useMenuNodeEditor(state, actions);
  const pickers = useMenuPickers(state, { ...actions, ...nodes });
  const dirty = computed(() => state.nodeDirty.value || state.inlineDirty.value ||
    functions.fnParamDirty.value || (state.relatePickerOpen.value && state.relateChecked.value.length > 0));

  async function canDiscard() {
    if (state.saving.value || state.functions.value.some(row => row.__saving)) return false;
    return !dirty.value || dialogs.showConfirm(
      '“' + (state.form.value.displayName || state.selectedNode.value?.label || '当前菜单') +
      '”还有未保存的更改。放弃后将丢失这些内容。', '放弃未保存的更改？', '放弃更改'
    );
  }
  async function switchNode(node: TreeNodeData) {
    if (state.selectedId.value === node.id) return true;
    if (!await canDiscard()) return false;
    if (state.selectedNode.value?.__isNew) tree.discardDraft();
    if (!state.syncFailed.value) state.notice.value = '';
    tree.selectNode(node);
    return true;
  }
  async function startNode(root: boolean) {
    if (state.busy.value || !await canDiscard()) return;
    if (state.selectedNode.value?.__isNew) tree.discardDraft();
    if (!state.syncFailed.value) state.notice.value = '';
    state.searchQuery.value = '';
    if (root) nodes.addRootFolder();
    else nodes.addChildFolder();
  }
  async function refreshTree() {
    if (state.busy.value || !await canDiscard()) return;
    if (!state.syncFailed.value) state.notice.value = '';
    await tree.loadTree();
  }
  async function resetForm() {
    if (await canDiscard()) tree.discardDraft();
  }

  const path = '/system/menu-config';
  watch(dirty, value => menu.setTabDirty(path, value), { flush: 'sync' });
  function beforeUnload(event: BeforeUnloadEvent) {
    if (!dirty.value) return;
    event.preventDefault();
    event.returnValue = true;
  }
  onBeforeRouteLeave(to => to.path === '/login' || canDiscard());
  // 确认离开后若被别的守卫阻止，保留当前草稿，直到实际停用才清理。
  onDeactivated(() => {
    if (dirty.value) tree.discardDraft();
    state.relatePickerOpen.value = state.templatePickerOpen.value = false;
    functions.closeFnParamEditor();
  });
  onMounted(() => {
    window.addEventListener('beforeunload', beforeUnload);
    void tree.loadTree();
  });
  onBeforeUnmount(() => {
    window.removeEventListener('beforeunload', beforeUnload);
    menu.setTabDirty(path, false);
  });
  return {
    ...state, ...tree, ...functions, ...pickers, ...nodes, ...dialogs,
    dirty, switchNode, startNode, refreshTree, resetForm, retrySync,
  };
}
