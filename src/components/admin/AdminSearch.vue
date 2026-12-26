<script setup lang="ts">
import { ref } from 'vue';

const keyword = defineModel<string>({ required: true });
defineProps<{ placeholder: string; ariaLabel?: string }>();
const input = ref<HTMLInputElement>();

function clear() {
  keyword.value = '';
  input.value?.focus();
}
</script>

<template>
  <div class="admin-search admin-control">
    <i class="fa-solid fa-magnifying-glass" aria-hidden="true"></i>
    <input
      ref="input"
      v-model="keyword"
      type="search"
      :aria-label="ariaLabel || placeholder"
      :placeholder="placeholder"
      autocomplete="off"
      @keydown.esc.stop="clear"
    />
    <button v-if="keyword" type="button" class="admin-icon" aria-label="清空搜索" @click="clear">
      <i class="fa-solid fa-xmark" aria-hidden="true"></i>
    </button>
  </div>
</template>

<style scoped>
.admin-search {
  display: flex;
  align-items: center;
  gap: 10px;
  width: 100%;
  color: var(--hub-muted);
}
input {
  min-width: 0;
  flex: 1;
  background: transparent;
  color: var(--hub-ink);
  outline: none;
}
input::-webkit-search-cancel-button { display: none; }
input::placeholder { color: var(--hub-muted); }
i { font-size: 13px; }
.admin-icon { margin-right: -8px; }
</style>
