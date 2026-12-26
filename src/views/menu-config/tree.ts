import { computed } from 'vue';
import { getMenuConfig } from '@/api/dashboard-admin';
import type { MenuRow, TreeNodeData, FlatTreeItem, FnItem } from './types';
import type { MenuConfigState } from './state';
import {
  clampMinZero, normalizeScopeLabel, normalizeParametersToParams, getFunctionDisplayName,
  getNodeRootKvid, buildTreeData, findNodeById, removeNodeById,
} from './model';

export function useMenuTree(state: MenuConfigState) {
  const {
    menuRoots, menuRows, functionRows, treeData, openIds, searchQuery, selectedId, selectedNode,
    loading, loadError, form, params, functions, page, templateFunctionKvid, functionMap, markSaved,
  } = state;

  // 页面由右侧关联功能维护。搜索时把匹配页面显示在所属目录下面，可直接定位相应行。
  const flatTree = computed(() => {
    const q = searchQuery.value.toLowerCase().trim();
    const hits = new Map<string, MenuRow[]>();
    if (q) {
      for (const row of menuRows.value) {
        if (row.type !== 'Page') continue;
        const fn = functionMap.value.get(row.function_kvid || '');
        if (![row.display_name, row.title, row.internal_code, fn?.title, fn?.source_component]
          .some(field => field?.toLowerCase().includes(q))) continue;
        const key = row.parent_kvid || row.menu_root_kvid;
        if (!hits.has(key)) hits.set(key, []);
        hits.get(key)!.push(row);
      }
    }
    function flatten(nodes: TreeNodeData[], depth: number): FlatTreeItem[] {
      const result: FlatTreeItem[] = [];
      for (const node of nodes) {
        const children = node.children || [];
        const open = !!q || openIds.value.has(node.id);
        const nested = open ? flatten(children, depth + 1) : [];
        const matchedPages = hits.get(node.id) || [];
        const matched = node.label.toLowerCase().includes(q) || node.raw?.internal_code?.toLowerCase().includes(q);
        if (!matched && !nested.length && !matchedPages.length) continue;
        result.push({ node, depth, open, hasChildren: children.length > 0, matchedPages }, ...nested);
      }
      return result;
    }
    return flatten(treeData.value, 0);
  });

  const trail = computed(() => {
    const labels: string[] = [];
    let parentId = selectedNode.value?.parentId;
    while (parentId) {
      const parent = findNodeById(treeData.value, parentId);
      if (!parent) break;
      labels.unshift(parent.label);
      parentId = parent.parentId;
    }
    return labels;
  });

  function toggleNode(id: string) {
    if (openIds.value.has(id)) openIds.value.delete(id);
    else openIds.value.add(id);
  }

  function buildRelatedFunctions(node: TreeNodeData): FnItem[] {
    if (node.type !== 'folder') return [];
    const rootKvid = getNodeRootKvid(node);
    const parentKvid = node.__entityKind === 'root' ? null : node.id;
    return menuRows.value
      .filter(menu => menu.menu_root_kvid === rootKvid && menu.parent_kvid === parentKvid && menu.type === 'Page')
      .sort((a, b) => Number(a.sort_order ?? 0) - Number(b.sort_order ?? 0))
      .map(menu => {
        const func = functionMap.value.get(menu.function_kvid || '');
        return {
          Kvid: menu.kvid, DisplayName: menu.display_name ?? menu.title ?? getFunctionDisplayName(func),
          SortId: Number(menu.sort_order ?? 0), Icon: menu.icon ?? func?.icon ?? '',
          Parameters: normalizeParametersToParams(menu.parameters ?? func?.parameters),
          Remark: menu.remark ?? func?.remark ?? '', Handler: func?.handler ?? '',
          FunctionKvid: menu.function_kvid ?? undefined, FunctionName: getFunctionDisplayName(func),
          __raw: { ...menu },
        };
      });
  }

  function selectNode(node: TreeNodeData | null) {
    selectedId.value = node?.id ?? '';
    selectedNode.value = node;
    const raw = node?.raw;
    templateFunctionKvid.value = (raw && 'function_kvid' in raw && raw.function_kvid) || '';
    form.value = {
      displayName: raw?.display_name ?? raw?.title ?? node?.label ?? '',
      internalCode: raw?.internal_code ?? '', scope: normalizeScopeLabel(raw?.scope),
      type: raw && 'type' in raw && raw.type === 'Link' ? '链接'
        : raw && 'type' in raw && raw.type === 'System' ? '系统'
        : node?.type === 'page' ? '页面' : '目录',
      sortOrder: clampMinZero(raw?.sort_order), iconPath: raw?.icon ?? '', notes: raw?.remark ?? '',
      template: getFunctionDisplayName(functionMap.value.get(templateFunctionKvid.value)),
    };
    params.value = normalizeParametersToParams(raw?.parameters);
    functions.value = node ? buildRelatedFunctions(node) : [];
    page.value = 1;
    markSaved();
  }

  function refreshSelectedNode(preferredId = selectedId.value) {
    const initial = !treeData.value.length;
    treeData.value = buildTreeData(menuRoots.value, menuRows.value);
    if (initial) {
      for (const root of treeData.value) {
        openIds.value.add(root.id);
        root.children?.forEach(child => openIds.value.add(child.id));
      }
    }
    selectNode(findNodeById(treeData.value, preferredId) || treeData.value[0] || null);
  }

  function discardDraft() {
    const node = selectedNode.value;
    if (node?.__isNew) {
      removeNodeById(treeData.value, node.id);
      openIds.value.delete(node.id);
      selectNode(findNodeById(treeData.value, node.parentId || '') ?? treeData.value[0] ?? null);
    } else selectNode(node);
  }

  async function loadTree() {
    if (loading.value) return;
    loading.value = true;
    loadError.value = '';
    try {
      const data = await getMenuConfig();
      menuRoots.value = data.roots;
      menuRows.value = data.menus;
      functionRows.value = data.functions;
      refreshSelectedNode();
    } catch (error) {
      loadError.value = error instanceof Error ? error.message : '无法获取菜单，请稍后重试。';
    } finally {
      loading.value = false;
    }
  }
  return { flatTree, trail, toggleNode, buildRelatedFunctions, refreshSelectedNode, loadTree, selectNode, discardDraft };
}
