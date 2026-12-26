<script setup lang="ts">
import { useMenuConfigContext } from '../context';
import MenuModal from './MenuModal.vue';
const { dialog, resolveDialog } = useMenuConfigContext();
</script>

<template>
  <MenuModal v-if="dialog" :title="dialog.title" class="mc-confirm" @close="resolveDialog(false)">
    <p role="alert">{{ dialog.message }}</p>
    <template #footer>
      <button v-if="dialog.confirmLabel" class="admin-btn" autofocus @click="resolveDialog(false)">取消</button>
      <button class="admin-btn" :class="dialog.confirmLabel ? 'danger' : 'primary'" @click="resolveDialog(true)">
        {{ dialog.confirmLabel || '确定' }}
      </button>
    </template>
  </MenuModal>
</template>
