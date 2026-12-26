<script setup lang="ts">
  import { computed } from 'vue';
  import HubMark from '@/components/HubMark.vue';
  import { getGlobalConfig } from '@/router/routes';
  import { normalizeBrandText } from '@/utils/brand';

  defineProps<{ compact?: boolean }>();
  const name = computed(() => normalizeBrandText(getGlobalConfig().DisplayName));
  const icon = computed(() => getGlobalConfig().Icon);
</script>

<template>
  <RouterLink class="workspace-brand" to="/home" :aria-label="name + ' 首页'">
    <i v-if="icon" :class="icon" aria-hidden="true" />
    <HubMark v-else class="h-7 w-7 shrink-0" />
    <span v-if="!compact" class="truncate">{{ name }}</span>
  </RouterLink>
</template>

<style scoped>
  .workspace-brand {
    display: inline-flex;
    align-items: center;
    min-width: 0;
    gap: 9px;
    font-size: 17px;
    font-weight: 650;
    color: var(--hub-ink);
  }
  .workspace-brand :is(i, svg) { color: var(--hub-accent); }
</style>
