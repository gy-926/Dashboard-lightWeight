<script setup lang="ts">
  import { nextTick, onBeforeUnmount, ref } from 'vue';

  const dialog = ref<HTMLDialogElement>();
  const question = ref({ title: '', description: '', action: '' });
  let answer: ((accepted: boolean) => void) | undefined;

  function finish(accepted: boolean) {
    dialog.value?.close();
    answer?.(accepted);
    answer = undefined;
  }

  async function ask(title: string, description: string, action: string) {
    if (answer) return false;
    question.value = { title, description, action };
    await nextTick();
    if (!dialog.value?.isConnected || dialog.value.open) return false;
    dialog.value.showModal();
    return new Promise<boolean>(resolve => { answer = resolve; });
  }
  onBeforeUnmount(() => finish(false));
  defineExpose({ ask });
</script>

<template>
  <dialog ref="dialog" class="feature-confirm" :aria-label="question.title"
    @cancel.prevent="finish(false)" @click.self="finish(false)">
    <div>
      <h2>{{ question.title }}</h2>
      <p>{{ question.description }}</p>
      <footer>
        <button class="admin-btn" autofocus @click="finish(false)">取消</button>
        <button class="admin-btn danger" @click="finish(true)">{{ question.action }}</button>
      </footer>
    </div>
  </dialog>
</template>

<style scoped>
  .feature-confirm {
    width: min(416px, calc(100% - 32px)); padding: 0; margin: auto;
    background: var(--hub-paper); color: var(--hub-ink); border: 1px solid var(--hub-border);
    border-radius: 12px; overflow-wrap: anywhere; font-size: 14px;
  }
  .feature-confirm::backdrop { background: rgb(16 24 44 / 37%); }
  .feature-confirm > div { padding: 22px; }
  h2 { font-size: 18px; font-weight: 650; }
  p { color: var(--hub-muted); margin: 10px 0 20px; line-height: 1.65; }
  footer { display: flex; gap: 10px; justify-content: flex-end; }
</style>
