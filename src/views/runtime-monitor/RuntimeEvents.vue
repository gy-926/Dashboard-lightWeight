<script setup lang="ts">
  import { computed, ref, watch } from 'vue';
  import type { RuntimeEvent } from '@/store/modules/runtime-monitor';
  import { formatDuration } from '@/utils/umd/showcase-trace';
  import { clock, eventLabels } from './monitor';

  const props = defineProps<{ events: RuntimeEvent[] }>();
  const group = defineModel<string>({ required: true });
  defineEmits<{ clear: [] }>();
  const groups: Record<string, string[]> = {
    error: ['error'], load: ['create', 'resolve', 'ready'], switch: ['activate', 'deactivate', 'cache-hit'], end: ['refresh', 'destroy'],
  };
  const events = computed(() => props.events.filter(event => group.value === 'all' || groups[group.value]?.includes(event.kind)));
  const count = ref(15);
  const stream = ref<HTMLElement>();
  watch(group, () => { count.value = 15; stream.value?.scrollTo(0, 0); });
</script>

<template>
  <section class="timeline">
    <header>
      <h2>生命周期记录</h2>
      <select v-model="group" aria-label="事件类型">
        <option value="all">全部事件</option>
        <option value="load">创建与加载</option>
        <option value="switch">切换与缓存</option>
        <option value="end">刷新与释放</option>
        <option value="error">仅看异常</option>
      </select>
      <button aria-label="清空监控记录" title="清空监控记录" :disabled="!props.events.length" @click="$emit('clear')">
        <i class="far fa-trash-can" />
      </button>
    </header>
    <div v-if="events.length" ref="stream" class="stream">
      <ol>
        <li v-for="event in events.slice(0,count)" :key="event.id" :class="event.kind">
          <div><strong>{{ event.title }}</strong><time>{{ clock(event.at) }}</time></div>
          <p>{{ eventLabels[event.kind] }}<span v-if="event.durationMs != null"> · {{ formatDuration(event.durationMs) }}</span><span v-if="event.detail"> · {{ event.detail }}</span></p>
        </li>
      </ol>
      <button v-if="count < events.length" class="more" @click="count += 30">查看更多记录</button>
    </div>
    <p v-else class="blank">{{ props.events.length ? '暂无此类记录' : '实例创建、切换和释放时，记录会出现在这里。' }}</p>
  </section>
</template>

<style scoped>
  .timeline { min-width: 0; container-type: inline-size; }
  header, li div { display: flex; align-items: center; gap: 8px; }
  header { margin-bottom: 12px; flex-wrap: wrap; min-height: 38px; }
  h2 { flex: 1; font-size: 17px; font-weight: 620; white-space: nowrap; }
  header select, button { background: var(--hub-paper); font-size: 13px; color: var(--hub-muted); cursor: pointer; min-height: 34px; }
  header button { width: 32px; border-radius: 6px; }
  header button:enabled:hover { color: var(--hub-accent); background: var(--hub-active); }
  button:disabled { opacity: .45; cursor: default; }
  .stream { max-height: clamp(310px, 51vh, 620px); overflow: auto; overscroll-behavior: contain; }
  ol { padding: 8px 4px; }
  li { position: relative; padding: 0 0 18px 20px; }
  li::before,li:not(:last-child)::after { position: absolute; content: ''; }
  li::before { top: 7px; left: 1px; width: 8px; height: 8px; border-radius: 50%; background: var(--hub-accent); }
  li:not(:last-child)::after { left: 4px; top: 19px; height: calc(100% - 15px); border-left: 1px solid var(--hub-border); }
  li.ready::before, li.activate::before { background: var(--ok); }
  li.destroy::before, li.deactivate::before { background: var(--hub-muted); }
  li.error::before { background: var(--danger); }
  li.error p { color: var(--danger); }
  li div { justify-content: space-between; align-items: baseline; }
  strong { font-weight: 570; overflow-wrap: anywhere; }
  p,time { font-size: 13px; color: var(--hub-muted); overflow-wrap: anywhere; }
  time { font-size: 12px; }
  .more { width: 100%; color: var(--hub-accent); }
  .blank { padding: 24px 0; border-top: 1px solid var(--hub-border); }
  @container (max-width: 299px) { h2 { font-size: 15px; } header { gap: 4px; } }
</style>
