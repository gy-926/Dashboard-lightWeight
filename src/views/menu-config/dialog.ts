import { onScopeDispose } from 'vue';
import type { MenuConfigState } from './state';

export function useMenuDialog({ dialog }: MenuConfigState) {
  function resolveDialog(value: boolean) {
    dialog.value?.resolve(value);
    dialog.value = undefined;
  }
  onScopeDispose(() => resolveDialog(false));

  function showConfirm(message: string, title = '确认', confirmLabel = '确认删除') {
    if (dialog.value) return Promise.resolve(false);
    return new Promise<boolean>(resolve => {
      dialog.value = { title, message, confirmLabel, resolve };
    });
  }

  async function showAlert(message: string, title = '提示') {
    await showConfirm(message, title, '');
  }

  return { showAlert, showConfirm, resolveDialog };
}
