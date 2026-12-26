<script setup lang="ts">
  import { computed, ref } from 'vue';
  import { useWorkspaceActivity } from '@/store/modules/workspace-activity';

  const props = defineProps<{ lab?: boolean }>();
  const activity = useWorkspaceActivity();
  const expanded = ref(false);
  const events = computed(() => props.lab ? activity.labEvents : activity.entries);
  const limit = computed(() => props.lab ? 9 : 5);
  const time = new Intl.DateTimeFormat('zh-CN', {
    hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23',
  });
  const icons = {
    open: 'fa-folder-open', switch: 'fa-right-left', close: 'fa-xmark',
    load: 'fa-cube', lab: 'fa-layer-group', error: 'fa-triangle-exclamation',
  };
</script>

<template>
  <section class="history-list" :aria-label="lab ? '生命周期日志' : '最近操作'">
    <div class="history-head">
      <h2>{{ lab ? '生命周期日志' : '最近操作' }}</h2>
      <button v-if="events.length" @click="activity.clear(lab)">清空记录</button>
    </div>
    <ol v-if="events.length" :class="{ expanded }" aria-live="polite">
      <li v-for="entry in events.slice(0, expanded ? events.length : limit)" :key="entry.id">
        <i class="fas" :class="[icons[entry.kind], entry.kind]" aria-hidden="true" />
        <span>{{ entry.text }}</span>
        <time>{{ time.format(entry.time) }}</time>
      </li>
    </ol>
    <p v-else>{{ lab ? '切换或刷新页面后，这里会显示实例的变化。' : '本次会话暂无操作记录。' }}</p>
    <button v-if="events.length > limit" class="history-more" :aria-expanded="expanded" @click="expanded = !expanded">
      {{ expanded ? '收起' : '查看全部 ' + events.length + ' 条' }}
    </button>
    <RouterLink v-if="lab" to="/runtime-monitor" class="monitor-link">
      查看运行时监控 <i class="fas fa-arrow-right" aria-hidden="true" />
    </RouterLink>
  </section>
</template>

<style scoped>
  .history-list { min-width: 0; padding: var(--home-pad, 20px); border: 1px solid var(--hub-border); border-radius: 12px; color: var(--hub-ink); }
  .history-head, li { display: flex; align-items: center; gap: 10px; }
  .history-head { justify-content: space-between; margin-bottom: 10px; }
  h2 { font-size: 17px; line-height: 1.5; font-weight: 600; }
  p, button, time { font-size: 13px; color: var(--hub-muted); }
  button { min-height: 32px; }
  button:hover, .history-more, i { color: var(--hub-accent); }
  .history-more { display: block; margin: 6px auto 0; }
  .monitor-link { display: inline-flex; align-items: center; gap: 10px; font-weight: 550; font-size: 14px; color: var(--hub-accent); min-height: 40px; margin-top: 10px; }
  .monitor-link:hover { text-decoration: underline; text-underline-offset: 4px; }
  ol.expanded { max-height: 380px; overflow-y: auto; }
  li { font-size: 14px; min-height: 44px; padding: 8px 0; line-height: 1.55; }
  i { font-size: 13px; width: 18px; flex-shrink: 0; }
  .error { color: #da522e; }
  span { overflow-wrap: anywhere; }
  time { margin-left: auto; font-variant-numeric: tabular-nums; }
  html[data-density="compact"] li { min-height: 36px; }
</style>
