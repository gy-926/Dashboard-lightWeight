import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { effectScope, type EffectScope } from 'vue';
import { useMenuConfig } from '@/views/menu-config/useMenuConfig';
import { menuIcon, validateParameters } from '@/views/menu-config/model';

const mocks = vi.hoisted(() => ({
  refresh: vi.fn(), save: vi.fn(), saveRoot: vi.fn(), bulk: vi.fn(),
  remove: vi.fn(), load: vi.fn(), dirty: vi.fn(), onLeave: vi.fn(),
}));
vi.mock('@/router', () => ({ refreshWorkspaceMenus: mocks.refresh }));
vi.mock('vue-router', () => ({ onBeforeRouteLeave: mocks.onLeave }));
vi.mock('@/api/dashboard-admin', () => ({
  getMenuConfig: mocks.load, saveMenu: mocks.save, saveMenuRoot: mocks.saveRoot,
  deleteMenu: mocks.remove, deleteMenuRoot: mocks.remove, createMenus: mocks.bulk,
}));
vi.mock('@/layouts/modules/global-menu/store', () => ({ useMenuStore: () => ({ setTabDirty: mocks.dirty }) }));
vi.mock('vue', async importOriginal => ({
  ...await importOriginal<typeof import('vue')>(),
  onMounted: () => {}, onBeforeUnmount: () => {}, onDeactivated: () => {},
}));

let scope: EffectScope;
let editor: ReturnType<typeof useMenuConfig>;
beforeEach(async () => {
  vi.resetAllMocks();
  mocks.load.mockResolvedValue({
    roots: [{ kvid: 'root', title: '工作台', internal_code: 'hub' }],
    menus: [
      { kvid: 'folder', type: 'Folder', title: '检测中心', menu_root_kvid: 'root', parent_kvid: null, internal_code: 'LIMS' },
      { kvid: 'page', type: 'Page', title: '历史报告', menu_root_kvid: 'root', parent_kvid: 'folder',
        function_kvid: 'reports', sort_order: 1, parameters: { limit: 10 } },
    ],
    functions: [
      { kvid: 'reports', title: '报告', source_component: 'ReportList', is_active: true },
      { kvid: 'samples', title: '样品登记', is_active: true },
      { kvid: 'off', title: '已禁用功能', is_active: false },
    ],
  });
  for (const fn of [mocks.save, mocks.saveRoot, mocks.bulk]) fn.mockImplementation(async data => data);
  scope = effectScope();
  editor = scope.run(useMenuConfig)!;
  await editor.loadTree();
});
afterEach(() => scope.stop());

describe('system menu editor', () => {
  it('locates a page through collapsed parents and preserves the draft and fold state when clearing', () => {
    editor.form.value.displayName = '目录草稿';
    editor.toggleNode('root');
    editor.searchQuery.value = 'reportlist';
    expect(editor.flatTree.value.map(row => row.node.id)).toEqual(['root', 'folder']);
    expect(editor.flatTree.value[1].matchedPages[0].kvid).toBe('page');
    editor.searchQuery.value = 'lims';
    expect(editor.flatTree.value[1].node.id).toBe('folder');
    editor.searchQuery.value = '';
    expect(editor.flatTree.value).toHaveLength(1);
    expect(editor.form.value.displayName).toBe('目录草稿');
    expect(mocks.load).toHaveBeenCalledTimes(1);
  });

  it('guards node and route changes and discards unsaved new nodes only on confirmation', async () => {
    await editor.startNode(false);
    expect(editor.dirty.value).toBe(true);
    expect(mocks.dirty).toHaveBeenLastCalledWith('/system/menu-config', true);
    const guard = mocks.onLeave.mock.calls[0][0];
    const leaving = guard({ path: '/home' });
    editor.resolveDialog(false);
    expect(await leaving).toBe(false);
    const folder = editor.treeData.value[0].children![0];
    const switching = editor.switchNode(folder);
    editor.resolveDialog(false);
    expect(await switching).toBe(false);
    expect(editor.selectedNode.value?.__isNew).toBe(true);
    const confirmed = editor.switchNode(folder);
    editor.resolveDialog(true);
    expect(await confirmed).toBe(true);
    expect(editor.selectedId.value).toBe('folder');
    expect(editor.treeData.value[0].children).toHaveLength(1);
    expect(editor.dirty.value).toBe(false);
    expect(mocks.remove).not.toHaveBeenCalled();
  });

  it('retains the directory draft after an inline save and after adding a page across searches', async () => {
    await editor.switchNode(editor.treeData.value[0].children![0]);
    editor.form.value.displayName = '目录草稿';
    const item = editor.functions.value[0];
    editor.startFnEdit(item, 'name');
    item.DisplayName = '已归档报告';
    await editor.commitFnEdit(item);
    expect(mocks.save).toHaveBeenCalledWith(expect.objectContaining({ display_name: '已归档报告', parameters: { limit: 10 } }));
    editor.openRelatePicker();
    expect(editor.filteredRelateItems.value.map(item => item.kvid)).toEqual(['samples']);
    editor.relateChecked.value = ['samples'];
    editor.relateSearch.value = 'other';
    await editor.confirmRelatePicker();
    expect(mocks.refresh).toHaveBeenCalledTimes(2);
    expect(editor.functions.value.map(fn => fn.DisplayName)).toEqual(['已归档报告', '样品登记']);
    expect(editor.form.value.displayName).toBe('目录草稿');
    expect(editor.nodeDirty.value).toBe(true);
  });

  it('distinguishes a navigation retry from a duplicate save', async () => {
    mocks.refresh.mockRejectedValueOnce(new Error('offline'));
    editor.form.value.displayName = '检测平台';
    await editor.saveCurrent();
    expect(editor.notice.value).toContain('已保存');
    expect(editor.syncFailed.value).toBe(true);
    expect(editor.dirty.value).toBe(false);
    await editor.retrySync();
    expect(mocks.refresh).toHaveBeenCalledTimes(2);
    expect(mocks.saveRoot).toHaveBeenCalledOnce();
    expect(editor.syncFailed.value).toBe(false);
  });

  it('does not delete a nonempty directory and keeps a rejected parameter draft isolated', async () => {
    await editor.switchNode(editor.treeData.value[0].children![0]);
    const removal = editor.deleteSelected();
    expect(editor.dialog.value?.title).toBe('无法删除');
    editor.resolveDialog(true);
    await removal;
    expect(mocks.remove).not.toHaveBeenCalled();
    const item = editor.functions.value[0];
    editor.openFnParamEditor(item);
    editor.fnParamDraft.value[0].value = '20';
    mocks.save.mockRejectedValueOnce(new Error('offline'));
    const saving = editor.saveFnParamDraft();
    await vi.waitFor(() => expect(editor.dialog.value?.title).toBe('保存失败'));
    editor.resolveDialog(true);
    await saving;
    expect(item.Parameters[0].value).toBe('10');
    expect(editor.fnParamDraft.value[0].value).toBe('20');
    expect(mocks.refresh).not.toHaveBeenCalled();
  });

  it('validates duplicate keys and limits icon previews to Font Awesome classes', () => {
    expect(validateParameters([{ name: 'x', value: '1' }, { name: ' x ', value: '2' }])).toContain('重复');
    expect(menuIcon('fas fa-flask')).toBe('fa-flask');
    expect(menuIcon('http://example.invalid/icon', true)).toBe('fa-folder');
  });
});
