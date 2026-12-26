<script setup lang="ts">
import '@/styles/admin.css';

defineProps<{ title: string; description?: string }>();
</script>

<template>
  <header class="admin-page-header">
    <div>
      <h1>{{ title }}</h1>
      <p v-if="description">{{ description }}</p>
    </div>
    <div v-if="$slots.default" class="heading-actions">
      <slot />
    </div>
  </header>
</template>

<style scoped>
.admin-page-header,
.heading-actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 10px;
}
.admin-page-header {
  flex: none;
  gap: 14px;
  justify-content: space-between;
  margin-bottom: 20px;
}
h1 { font-size: 26px; line-height: 1.35; font-weight: 650; }
p { margin-top: 5px; color: var(--hub-muted); font-size: 14px; }
@media (max-width: 600px) {
  h1 { font-size: 23px; }
  .admin-page-header { margin-bottom: 16px; }
}
</style>
