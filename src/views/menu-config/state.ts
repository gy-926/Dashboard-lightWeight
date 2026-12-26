import { computed, ref, watch } from 'vue';
import { clampMinZero } from './model';
import type { MenuRootRow, MenuRow, FunctionRow, TreeNodeData, Param, FnItem } from './types';

export function createMenuConfigState() {
  const menuRoots = ref<MenuRootRow[]>([]);
  const menuRows = ref<MenuRow[]>([]);
  const functionRows = ref<FunctionRow[]>([]);
  const treeData = ref<TreeNodeData[]>([]);
  const openIds = ref(new Set<string>());
  const searchQuery = ref('');
  const selectedId = ref('');
  const selectedNode = ref<TreeNodeData | null>(null);
  const loading = ref(false);
  const loadError = ref('');
  const saving = ref(false);
  const notice = ref('');
  const syncFailed = ref(false);
  const form = ref({
    displayName: '', internalCode: '', scope: '内部人员', type: '目录',
    sortOrder: 0, iconPath: '', template: '', notes: '',
  });
  watch(() => form.value.sortOrder, value => {
    const next = clampMinZero(value);
    if (next !== value) form.value.sortOrder = next;
  });
  const params = ref<Param[]>([]);
  const functions = ref<FnItem[]>([]);
  const page = ref(1);
  const totalPages = computed(() => Math.max(1, Math.ceil(functions.value.length / 10)));
  const templatePickerOpen = ref(false);
  const templateSearch = ref('');
  const templateFunctionKvid = ref('');
  const relatePickerOpen = ref(false);
  const relateSearch = ref('');
  const relateChecked = ref<string[]>([]);
  const canRelateFunctions = computed(() => !!selectedNode.value && !selectedNode.value.__isNew &&
    selectedNode.value.type === 'folder' && form.value.type === '目录');
  const functionMap = computed(() => new Map(functionRows.value.map(item => [item.kvid, item])));
  const dialog = ref<{
    title: string;
    message: string;
    confirmLabel: string;
    resolve: (v: boolean) => void;
  }>();
  const draft = computed(() => JSON.stringify([form.value, params.value, templateFunctionKvid.value]));
  const baseline = ref('');
  const markSaved = () => { baseline.value = draft.value; };
  const nodeDirty = computed(() => Boolean(selectedNode.value &&
    (selectedNode.value.__isNew || baseline.value !== draft.value)));
  const inlineDirty = computed(() => functions.value.some(item => !!item.__editing));
  const busy = computed(() => loading.value || saving.value || functions.value.some(item => item.__saving));
  return {
    menuRoots, menuRows, functionRows, treeData, openIds, searchQuery, selectedId, selectedNode,
    loading, loadError, saving, busy, notice, syncFailed, form, params, functions, page, totalPages,
    templatePickerOpen, templateSearch, templateFunctionKvid, relatePickerOpen, relateSearch,
    relateChecked, canRelateFunctions, dialog, functionMap, markSaved, nodeDirty, inlineDirty,
  };
}
export type MenuConfigState = ReturnType<typeof createMenuConfigState>;
