import { deleteMenu, deleteMenuRoot, saveMenu, saveMenuRoot } from '@/api/dashboard-admin';
import type { MenuRow, TreeNodeData } from './types';
import type { MenuConfigState } from './state';
import { clampMinZero, scopeLabelToCode, paramsArrayToObject, getNodeRootKvid, validateParameters } from './model';
import type { useMenuTree } from './tree';
import type { useMenuDialog } from './dialog';

export function useMenuNodeEditor(
  state: MenuConfigState,
  actions: Pick<ReturnType<typeof useMenuTree>, 'selectNode' | 'refreshSelectedNode' | 'discardDraft'> &
    Pick<ReturnType<typeof useMenuDialog>, 'showAlert' | 'showConfirm'> &
    { syncNavigation(message: string): Promise<void> }
) {
  const { menuRoots, menuRows, treeData, openIds, selectedNode, saving, form, params, templateFunctionKvid } = state;
  const { selectNode, showAlert, showConfirm, syncNavigation, refreshSelectedNode } = actions;

  function hasChildren(node: TreeNodeData) {
    return !!node.children?.length || menuRows.value.some(menu =>
      node.__entityKind === 'root' ? menu.menu_root_kvid === node.id : menu.parent_kvid === node.id
    );
  }

  async function saveCurrent() {
    const node = selectedNode.value;
    if (!node || state.busy.value) return;
    if (state.inlineDirty.value) return showAlert('请先保存或取消正在编辑的关联功能。');
    const displayName = form.value.displayName.trim();
    if (!displayName) return showAlert('显示名称不能为空');
    const internalCode = form.value.internalCode.trim();
    const root = node.__entityKind === 'root';
    if (root && !internalCode) return showAlert('根目录必须填写内部编号');
    const validation = validateParameters(params.value);
    if (validation) return showAlert(validation);
    const raw = node.raw as Partial<MenuRow>;
    const folder = root || form.value.type === '目录';
    if (!folder && hasChildren(node)) return showAlert('请先移除子目录和关联功能，再将目录改为页面。');
    const type = folder ? 'Folder' : form.value.type === '链接' ? 'Link' : form.value.type === '系统' ? 'System' : 'Page';
    if (type === 'Page' && !templateFunctionKvid.value) {
      return showAlert('功能节点必须绑定模板功能');
    }
    if (!node.__isNew && !root && raw.type !== type) {
      const message = type === 'Page' ? '改为页面后，该节点将移入上级目录的关联功能列表。'
        : '更改菜单类型会替换当前节点的打开方式。';
      if (!await showConfirm(message, '确认转换菜单类型？', '确认转换')) return;
    }

    const fields = {
      kvid: node.id, display_name: displayName, scope: scopeLabelToCode(form.value.scope),
      sort_order: clampMinZero(form.value.sortOrder), icon: form.value.iconPath.trim() || null,
      remark: form.value.notes.trim() || null, parameters: paramsArrayToObject(params.value),
    };
    saving.value = true;
    try {
      let preferred = node.id;
      if (root) {
        const saved = await saveMenuRoot({ ...fields, title: displayName, internal_code: internalCode });
        menuRoots.value = [...menuRoots.value.filter(row => row.kvid !== node.id), saved];
      } else {
        const saved = await saveMenu({
          ...fields, title: raw.title || displayName, internal_code: internalCode || null,
          parent_kvid: node.__parentKvid ?? raw.parent_kvid ?? null, menu_root_kvid: getNodeRootKvid(node),
          type,
          function_kvid: folder ? null : templateFunctionKvid.value || null, is_active: raw.is_active ?? true,
        });
        menuRows.value = [...menuRows.value.filter(row => row.kvid !== node.id), saved];
        if (saved.type === 'Page') preferred = saved.parent_kvid || saved.menu_root_kvid;
      }
      refreshSelectedNode(preferred);
      await syncNavigation('已保存“' + displayName + '”，工作台导航已同步。');
    } catch (error) {
      await showAlert('保存失败：' + (error instanceof Error ? error.message : String(error)), '保存失败');
    } finally {
      saving.value = false;
    }
  }

  function generateId(): string {
    return (
      (crypto as any).randomUUID?.() ??
      Math.random().toString(36).slice(2) + Date.now().toString(36)
    );
  }

  function addRootFolder() {
    const id = generateId();
    const newNode: TreeNodeData = {
      id,
      label: '新建根目录',
      type: 'folder',
      children: [],
      raw: {
        kvid: id,
        title: '新建根目录',
        display_name: '新建根目录',
        internal_code: '',
        scope: 'Member',
        sort_order: menuRoots.value.length + 1,
        icon: null,
        remark: null,
        parameters: {},
      },
      __isNew: true,
      __entityKind: 'root',
      __rootKvid: id,
    };
    treeData.value.push(newNode);
    openIds.value = new Set([...openIds.value, newNode.id]);
    selectNode(newNode);
  }

  function addChildFolder() {
    if (!selectedNode.value || selectedNode.value.type !== 'folder') return;
    const target = selectedNode.value;
    if (!target.children) target.children = [];
    const id = generateId();
    const rootKvid = getNodeRootKvid(target);
    const parentKvid = target.__entityKind === 'root' ? null : target.id;
    const newNode: TreeNodeData = {
      id,
      label: '新建功能目录',
      type: 'folder',
      children: [],
      parentId: target.id,
      raw: {
        kvid: id,
        parent_kvid: parentKvid,
        menu_root_kvid: rootKvid,
        title: '新建功能目录',
        display_name: '新建功能目录',
        internal_code: '',
        scope: 'Member',
        type: 'Folder',
        icon: null,
        sort_order: (target.children?.length ?? 0) + 1,
        remark: null,
        function_kvid: null,
        parameters: {},
        is_active: true,
      },
      __isNew: true,
      __parentKvid: parentKvid,
      __entityKind: 'menu',
      __rootKvid: rootKvid,
    };
    target.children.push(newNode);
    openIds.value = new Set([...openIds.value, target.id]);
    selectNode(newNode);
  }

  async function deleteSelected() {
    const node = selectedNode.value;
    if (!node || state.busy.value) return;
    if (hasChildren(node)) return showAlert('请先删除子节点，再删除当前节点', '无法删除');
    if (node.__isNew) {
      if (await showConfirm('此目录尚未保存，放弃后将移除草稿。', '放弃新目录？', '放弃更改')) actions.discardDraft();
      return;
    }
    if (!await showConfirm('“' + node.label + '”将从菜单中删除，未保存的更改也会丢失。此操作无法撤销。', '确认删除')) return;
    saving.value = true;
    try {
      if (node.__entityKind === 'root') {
        await deleteMenuRoot(node.id);
        menuRoots.value = menuRoots.value.filter(row => row.kvid !== node.id);
      } else {
        await deleteMenu(node.id);
        menuRows.value = menuRows.value.filter(row => row.kvid !== node.id);
      }
      openIds.value.delete(node.id);
      refreshSelectedNode(node.parentId || '');
      await syncNavigation('已删除“' + node.label + '”。');
    } catch (error) {
      await showAlert('删除失败：' + (error instanceof Error ? error.message : String(error)), '删除失败');
    } finally {
      saving.value = false;
    }
  }
  return { saveCurrent, generateId, addRootFolder, addChildFolder, deleteSelected, hasChildren };
}
