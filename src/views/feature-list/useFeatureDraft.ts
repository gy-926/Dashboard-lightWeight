import { computed, nextTick, ref, watch } from 'vue';
import { saveDashboardFunction, replaceFunctionAccess } from '@/api/dashboard-functions';
import type { usePermissionAdmin } from '@/composables/usePermissionAdmin';
import type { FunctionItem } from '@/composables/permission-admin/types';
import { generateId, sameIds } from '@/composables/permission-admin/model';
import { featurePayload, formatParameters } from './features';

export type FeatureAdmin = ReturnType<typeof usePermissionAdmin>;
export type Section = 'basic' | 'runtime' | 'access';

export function useFeatureDraft(admin: FeatureAdmin) {
  const { form, editingKvid, isModalOpen, isSaving, ordinaryRole, parametersText, parametersError } = admin;
  const id = ref('');
  const ordinary = ref(false);
  const departmentIds = ref<string[]>([]);
  const initialForm = ref('');
  const initialAccess = ref({ ordinary: false, departments: [] as string[] });
  const failure = ref('');
  const accessOnly = ref(false);
  const canGrant = computed(() => !!ordinaryRole.value && !admin.permissionError.value && !admin.permissionLoading.value);
  const snapshot = () => JSON.stringify([form.value, parametersText.value]);
  const formChanged = computed(() => initialForm.value !== '' && initialForm.value !== snapshot());
  const accessChanged = computed(() =>
    ordinary.value !== initialAccess.value.ordinary ||
    !sameIds(departmentIds.value, initialAccess.value.departments)
  );
  const dirty = computed(() => isModalOpen.value && (formChanged.value || accessChanged.value));

  async function begin(item?: FunctionItem, section: Section = 'basic') {
    failure.value = '';
    accessOnly.value = section === 'access';
    initialForm.value = '';
    id.value = item?.kvid ?? generateId();
    if (item) admin.openEdit(item);
    else admin.openCreate();
    ordinary.value = !!item && admin.roleIdsForFunction(id.value).length > 0;
    departmentIds.value = item ? admin.departmentIdsForFunction(id.value) : [];
    initialAccess.value = { ordinary: ordinary.value, departments: [...departmentIds.value] };
    // The shared editor serializes parameters when the form reference changes.
    await nextTick();
    initialForm.value = snapshot();
  }

  watch(parametersText, () => { parametersError.value = ''; });
  function prettify() {
    try {
      parametersText.value = formatParameters(parametersText.value);
      parametersError.value = '';
      return true;
    } catch (error) {
      parametersError.value = (error as Error).message;
      return false;
    }
  }

  // Only changed parts are persisted. An access failure after a successful POST
  // must not create a second function or silently discard its pending grants.
  async function save(): Promise<'saved' | 'basic' | 'runtime' | 'access' | 'busy'> {
    if (isSaving.value) return 'busy';
    failure.value = '';
    const saveRecord = formChanged.value || !editingKvid.value;
    const saveAccess = accessChanged.value;
    if (saveAccess && !canGrant.value) {
      failure.value = '授权配置不可用，请稍后重试。';
      return 'access';
    }
    if (saveRecord && !form.value.title.trim()) {
      failure.value = '请填写功能名称。';
      return 'basic';
    }
    if (saveRecord && !form.value.handler.trim()) {
      failure.value = '请填写运行入口。';
      return 'runtime';
    }
    if (saveRecord && (!Number.isInteger(Number(form.value.sort_order)) || Number(form.value.sort_order) < 0)) {
      failure.value = '排序须为非负整数。';
      return 'basic';
    }
    let record: FunctionItem | undefined;
    if (saveRecord) {
      try {
        record = featurePayload(id.value, form.value, parametersText.value);
        parametersError.value = '';
      } catch (error) {
        parametersError.value = (error as Error).message;
        return 'runtime';
      }
    }

    isSaving.value = true;
    let savedRecord = false;
    try {
      if (record) {
        await saveDashboardFunction(record);
        editingKvid.value = record.kvid;
        initialForm.value = snapshot();
        savedRecord = true;
      }
      if (saveAccess) {
        const roles = ordinary.value && ordinaryRole.value ? [ordinaryRole.value.kvid] : [];
        await replaceFunctionAccess(id.value, roles, [...new Set(departmentIds.value)]);
      }
      admin.closeModal();
      void Promise.all([admin.loadFunctions(), admin.loadPermissionData()]);
      return 'saved';
    } catch (error) {
      const reason = error instanceof Error ? error.message : String(error);
      if (record && !savedRecord) {
        failure.value = '保存功能失败。' + reason;
        return 'basic';
      }
      if (savedRecord) await admin.loadFunctions();
      failure.value = (savedRecord ? '功能已保存，但授权保存失败。' : '保存授权失败。') + reason;
      return 'access';
    } finally {
      isSaving.value = false;
    }
  }

  return {
    begin, save, prettify, ordinary, departmentIds, dirty, formChanged, accessChanged,
    canGrant, failure, accessOnly,
  };
}
