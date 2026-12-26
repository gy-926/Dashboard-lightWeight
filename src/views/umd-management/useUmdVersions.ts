import { getCurrentInstance, onMounted, ref, watch, type Ref } from 'vue';
import {
  activateUmdVersion,
  listUmdVersions,
  type UmdVersionRecord,
} from '@/api/dashboard-functions';
import { loadUmdOnDemand } from '@/utils/remoteComponentLoader';
import { clearDynamicRoutesCache } from '@/router/routes';
import { groupKey } from './modules';
import { versionText } from './display';

function reason(error: unknown) {
  return error instanceof Error ? error.message : String(error);
}

export function useUmdVersions(canManage: Readonly<Ref<boolean>>) {
  const versions = ref<UmdVersionRecord[]>([]);
  const versionsLoading = ref(false);
  const versionsError = ref('');
  const switchingVersionId = ref<string | null>(null);
  const feedback = ref<{ key: string; text: string; error: boolean; retry?: 'activate' | 'load'; id: string }>();
  const app = getCurrentInstance()!.appContext.app;
  const activatedUrls = new Map<string, string>();
  let loadGeneration = 0;

  async function loadVersions() {
    const generation = ++loadGeneration;
    if (!canManage.value) {
      versions.value = [];
      feedback.value = undefined;
      versionsError.value = '';
      versionsLoading.value = false;
      activatedUrls.clear();
      return;
    }
    if (!switchingVersionId.value) feedback.value = undefined;
    versionsLoading.value = true;
    versionsError.value = '';
    try {
      const result = await listUmdVersions();
      if (generation !== loadGeneration) return;
      versions.value = result.map(item => ({
        ...item, sourceUrl: item.sourceUrl || activatedUrls.get(item.id) || '',
      }));
    } catch (error) {
      if (generation === loadGeneration) versionsError.value = reason(error);
    } finally {
      if (generation === loadGeneration) versionsLoading.value = false;
    }
  }

  async function applyVersion(item: UmdVersionRecord, activate: boolean) {
    if (!canManage.value || !item.file_available || item.is_current === activate || switchingVersionId.value) return;
    switchingVersionId.value = item.id;
    const context = { key: groupKey(item), id: item.id };
    feedback.value = { ...context, error: false, text: activate ? '正在启用版本…' : '正在加载组件…' };
    let url = item.sourceUrl;
    let enabled = !activate;
    try {
      if (activate) {
        const result = await activateUmdVersion(item.id);
        enabled = true;
        url = result.sourceUrl || url;
        activatedUrls.set(item.id, url);
        for (const record of versions.value) {
          if (groupKey(record) !== context.key) continue;
          record.is_current = record.id === item.id;
          if (record.is_current) record.sourceUrl = url;
        }
        clearDynamicRoutesCache();
        feedback.value = { ...context, error: false, text: '版本已启用，正在加载组件…' };
        await loadVersions();
      }
      // Activation is explicit. Never pass an unchecked third-party address from
      // the list or a manifest into the host's script loader.
      const source = new URL(url, document.baseURI);
      if (!url || source.origin !== location.origin || source.username || source.password ||
          (!source.pathname.startsWith('/api/dashboard-assets/') &&
           !(activatedUrls.get(item.id) === url && /\.js$/i.test(source.pathname)))) {
        throw new Error('仅支持加载本站已导入的版本文件。');
      }
      const current = versions.value.find(record => record.id === item.id);
      if (!current?.is_current || !current.file_available) {
        feedback.value = { ...context, error: true, text: '该版本已不可用或当前版本已变更，请刷新后重试。' };
        return;
      }
      await loadUmdOnDemand(app, url);
      feedback.value = {
        ...context, error: false,
        text: versionText(item.version) + (activate ? ' 已启用，组件加载成功。' : ' 组件加载成功。'),
      };
    } catch (error) {
      feedback.value = {
        ...context, error: true, retry: enabled ? 'load' : 'activate',
        text: (enabled ? '版本已启用，但组件加载失败' : '版本启用失败') + '。' + reason(error),
      };
    } finally {
      switchingVersionId.value = null;
    }
  }

  onMounted(loadVersions);
  watch(canManage, loadVersions);
  return {
    versions, versionsLoading, versionsError, switchingVersionId, loadVersions, feedback,
    switchVersion: (item: UmdVersionRecord) => applyVersion(item, true),
    loadCurrent: (item: UmdVersionRecord) => applyVersion(item, false),
  };
}
