<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue';

defineProps<{ title: string }>();
const emit = defineEmits<{ close: [] }>();
const dialog = ref<HTMLDialogElement>();
onMounted(() => dialog.value?.showModal());
onBeforeUnmount(() => dialog.value?.close());
</script>

<template>
  <dialog ref="dialog" class="mc-modal" :aria-label="title" @cancel.prevent="emit('close')" @click.self="emit('close')">
    <div class="mc-modal-inner">
      <div class="mc-heading">
        <h2>{{ title }}</h2>
        <button type="button" class="admin-icon" aria-label="关闭对话框" @click="emit('close')">
          <i class="fas fa-xmark" aria-hidden="true" />
        </button>
      </div>
      <slot />
      <footer v-if="$slots.footer" class="admin-toolbar"><slot name="footer" /></footer>
    </div>
  </dialog>
</template>
