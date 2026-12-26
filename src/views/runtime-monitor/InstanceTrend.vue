<script setup lang="ts">
  import { computed, ref } from 'vue';
  import { useElementSize } from '@vueuse/core';
  import { clock, series, type Sample } from './monitor';

  const props = defineProps<{ history: Sample[]; now: number }>();
  const period = ref(1);
  const plot = ref<HTMLElement>();
  const { width } = useElementSize(plot);
  const pointer = ref<number>();
  const end = computed(() => Math.max(props.now, props.history.slice(-1)[0]?.at || 0));
  const start = computed(() => {
    const earliest = end.value - period.value * 60000;
    return Math.max(earliest, Math.min(props.history[0]?.at ?? earliest, end.value - 5000));
  });
  const data = computed(() => series(props.history, start.value, end.value));
  const ceiling = computed(() => Math.ceil(Math.max(2, ...data.value.map(p => p.host + p.lab)) / 2) * 2);
  const left = 23;
  const right = computed(() => Math.max(24, width.value - 7));
  const x = (at: number) => left + (at - start.value) / (end.value - start.value) * (right.value - left);
  const y = (n: number) => 82 - n / ceiling.value * 72;
  const lines = computed(() => data.value.map((point, i) =>
    (i ? 'H' + x(point.at) + 'V' : 'M' + x(point.at) + ' ') + y(point.host + point.lab)
  ).join(' '));
  const latest = computed(() => data.value.slice(-1)[0]);
  const selected = computed(() => {
    if (pointer.value === undefined) return;
    const at = start.value + (end.value - start.value) * (pointer.value - left) / (right.value - left);
    const point = data.value.filter(p => p.at <= at).slice(-1)[0];
    return point && { ...point, at };
  });

  function probe(event: PointerEvent) {
    if (!plot.value) return;
    pointer.value = Math.min(right.value, Math.max(left, event.clientX - plot.value.getBoundingClientRect().left));
  }
</script>

<template>
  <section class="trend">
    <header>
      <h2>驻留数量趋势</h2>
      <select v-model.number="period" aria-label="趋势时间范围" @change="pointer = undefined">
        <option v-for="duration in [1, 5, 15]" :key="duration" :value="duration">近 {{ duration }} 分钟</option>
      </select>
    </header>
    <div ref="plot" class="plot" @pointermove="probe" @pointerdown="probe" @pointerleave="pointer = undefined">
      <svg width="100%" height="108" role="img" :aria-label="'近 ' + period + ' 分钟驻留实例数，当前 ' + ((latest?.host ?? 0) + (latest?.lab ?? 0)) + ' 个'">
        <defs>
          <linearGradient id="count-shade" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stop-color="currentColor" stop-opacity=".17" />
            <stop offset="1" stop-color="currentColor" stop-opacity=".02" />
          </linearGradient>
        </defs>
        <g v-for="n in [0, ceiling/2, ceiling]" :key="n">
          <line :x1="left" :x2="right" :y1="y(n)" :y2="y(n)" stroke="var(--hub-border)" :stroke-dasharray="n ? '4 4' : ''" />
          <text :x="left - 9" :y="y(n)+4" text-anchor="end">{{ n }}</text>
        </g>
        <template v-if="latest">
          <path :d="lines + 'V82H' + x(data[0].at) + 'Z'" fill="url(#count-shade)" />
          <path :d="lines" stroke="currentColor" fill="none" stroke-width="2" stroke-linejoin="round" />
          <circle :cx="right" :cy="y(latest.host + latest.lab)" r="3.5" fill="currentColor" />
        </template>
        <g v-if="selected">
          <line :x1="pointer" :x2="pointer" y1="6" y2="82" stroke="currentColor" stroke-dasharray="3 3" />
          <circle :cx="pointer" :cy="y(selected.host + selected.lab)" r="4" fill="currentColor" />
        </g>
        <text :x="left" y="102">{{ clock(start) }}</text>
        <text :x="(left + right) / 2" y="102" text-anchor="middle">{{ clock((start + end) / 2) }}</text>
        <text :x="right" y="102" text-anchor="end">{{ clock(end) }}</text>
      </svg>
      <div v-if="selected" class="probe" :style="{ left: Math.max(0, Math.min(width - 164, (pointer || 0) - 82)) + 'px' }">
        {{ clock(selected.at) }} · 业务 {{ selected.host }} · 演示 {{ selected.lab }}
      </div>
      <span v-else-if="!data.some(p => p.host || p.lab)" class="no-data">打开实例后开始绘制</span>
    </div>
  </section>
</template>

<style scoped>
  .trend { min-width: 0; }
  header { display: flex; align-items: center; justify-content: space-between; }
  h2 { font-size: 14px; font-weight: 600; }
  select { cursor: pointer; color: var(--hub-muted); background: var(--hub-paper); font-size: 13px; height: 32px; }
  .plot { position: relative; color: var(--hub-accent); }
  text { font-size: 11px; fill: var(--hub-muted); }
  .probe,.no-data { position: absolute; top: 25px; font-size: 12px; color: var(--hub-muted); background: var(--hub-paper); padding: 4px 8px; pointer-events: none; white-space: nowrap; }
  .no-data { left: 50%; transform: translateX(-50%); }
  .probe { top: 12px; border: 1px solid var(--hub-border); border-radius: 6px; z-index: 1; }
</style>
