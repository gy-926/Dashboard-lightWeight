<script setup lang="ts">
  import { computed } from 'vue';
  import { statusLabels, isShowcase, type ModuleRow } from '../modules';
  import { versionText, formatSize } from '../display';

  const props = defineProps<{ row: ModuleRow }>();
  defineEmits<{ open: [] }>();
  const source = computed(() => props.row.versions.length ? '服务器' : isShowcase(props.row) ? '内置示例' : '运行时');
</script>

<template>
  <li class="module-row">
    <div class="module-title">
      <i class="fas fa-cube" aria-hidden="true" />
      <div>
        <button class="name" @click="$emit('open')">{{ row.name }}</button>
        <small>{{ row.moduleKey || row.versions[0]?.original_name || '未声明模块标识' }}</small>
      </div>
    </div>
    <div class="source"><span>{{ source }}</span><small v-if="row.current">{{ formatSize(row.current.size) }}</small></div>
    <div class="version">
      <span>{{ versionText(row.version) }}</span>
      <small v-if="row.versions.length">{{ row.current ? '已启用' : '未启用' }} · {{ row.versions.length }} 个版本</small>
    </div>
    <span class="count">{{ row.components.length || (row.runtime?.registeredCount ?? '—') }}<span> 个组件</span></span>
    <span class="state" :class="row.status">{{ statusLabels[row.status] }}</span>
    <button class="entry" @click="$emit('open')">详情 <i class="fas fa-angle-right" aria-hidden="true" /></button>
  </li>
</template>

<style scoped>
  .module-row { padding-block: 17px; border-top: 1px solid var(--hub-border); }
  .module-row:hover { background: var(--hub-frame); }
  .module-title { display: flex; gap: 12px; align-items: center; min-width: 0; overflow-wrap: anywhere; }
  .module-title > i { color: var(--hub-accent); font-size: 17px; }
  .name { font-weight: 600; text-align: left; }
  .name:hover, .entry { color: var(--hub-accent); }
  .entry { justify-self: end; padding: 7px 0 7px 8px; }
  .entry i { margin-left: 4px; font-size: 11px; }
  small { display: block; color: var(--hub-muted); font-size: 12px; margin-top: 3px; }
  .count span { display: none; }
  @container (max-width: 790px) {
    .module-row { grid-template-columns: 1fr auto; gap: 8px 16px; }
    .source { display: none; }
    .version, .count { padding-left: 29px; font-size: 13px; color: var(--hub-muted); }
    .version small { display: inline-block; margin-left: 8px; }
    .count span { display: inline; }
    .state { grid-column: 2; grid-row: 1; }
    .entry { grid-column: 2; grid-row: 2 / span 2; }
  }
</style>
