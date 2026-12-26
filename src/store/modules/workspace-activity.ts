import { computed, ref, watch } from 'vue';
import { defineStore } from 'pinia';
import { useCurrentUser } from '@/api/nest-client';
import { remoteLibraries } from '@/utils/umd/state';
import { useMenuStore } from '@/layouts/modules/global-menu/store';

type ActivityKind = 'open' | 'switch' | 'close' | 'load' | 'error' | 'lab';
interface Activity {
  id: number;
  time: number;
  kind: ActivityKind;
  text: string;
}

/** Only display names are kept. Payloads, query strings and draft contents stay out of the log. */
export const useWorkspaceActivity = defineStore('workspace-activity', () => {
  const menu = useMenuStore();
  const user = useCurrentUser();
  const entries = ref<Activity[]>([]);
  const labEvents = computed(() => entries.value.filter(entry => entry.kind === 'lab'));
  let sequence = 0;

  function record(kind: ActivityKind, text: string) {
    if (!user.value) return;
    entries.value.unshift({ id: ++sequence, time: Date.now(), kind, text });
    if (entries.value.length > 60) entries.value.pop();
  }
  watch(() => user.value?.id, () => { entries.value = []; }, { flush: 'sync' });

  watch(() => menu.tabsList.map(({ path, title }) => ({ path, title })), (tabs, previous = []) => {
    for (const tab of previous) {
      if (!tabs.some(item => item.path === tab.path)) record('close', '关闭了' + tab.title);
    }
    for (const tab of tabs) {
      if (!previous.some(item => item.path === tab.path)) record('open', '打开了' + tab.title);
    }
  }, { immediate: true });

  watch(() => menu.selectedKey, path => {
    const active = menu.tabsList.find(item => item.path === path);
    if (active && path !== '/blank') record('switch', '切换到' + active.title);
  }, { flush: 'sync' });

  watch(() => remoteLibraries.value.map(({ name, status, url }) => ({ name, status, url })),
    (current, previous = []) => {
      for (const lib of current) {
        if (previous.some(item => item.url === lib.url && item.status === lib.status)) continue;
        if (lib.status === 'error') record('error', lib.name + ' 加载失败');
        if (lib.status === 'success') record('load', lib.name + ' 已加载');
      }
    }, { immediate: true });

  function clear(labOnly = false) {
    entries.value = labOnly ? entries.value.filter(entry => entry.kind !== 'lab') : [];
  }
  return { entries, labEvents, record, clear };
});
