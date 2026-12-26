<script setup lang="ts">
  import { computed, onMounted, ref } from 'vue';
  import { useEventListener } from '@vueuse/core';
  import { useRuntimeMonitor } from '@/store/modules/runtime-monitor';
  import { clock, eventLabels, pageTypes, stateText } from './monitor';

  defineEmits<{ close: [] }>();
  const monitor = useRuntimeMonitor();
  const active = computed(() => monitor.instances.find(instance => instance.active));
  const last = computed(() => monitor.events[0]);
  const panel = ref<HTMLElement>();
  const position = ref<{ left: string; top: string }>();
  let offset: { x: number; y: number } | undefined;

  function moveTo(x: number, y: number) {
    const element = panel.value;
    if (!element) return;
    const left = Math.max(8, Math.min(innerWidth - element.offsetWidth - 8, x));
    const top = Math.max(8, Math.min(innerHeight - element.offsetHeight - 8, y));
    position.value = { left: left + 'px', top: top + 'px' };
  }
  function start(e: PointerEvent) {
    if (e.button !== 0 || !panel.value) return;
    const bounds = panel.value.getBoundingClientRect();
    offset = { x: e.clientX - bounds.x, y: e.clientY - bounds.y };
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
  }
  function drag(e: PointerEvent) {
    if (offset) moveTo(e.clientX - offset.x, e.clientY - offset.y);
  }
  function clamp() {
    if (!panel.value) return;
    moveTo(panel.value.offsetLeft, panel.value.offsetTop);
  }
  onMounted(clamp);
  useEventListener(window, 'resize', clamp);
</script>

<template>
  <aside ref="panel" aria-label="悬浮监控" class="floating-monitor" :style="position">
    <header>
      <div title="拖动监控窗" @pointerdown="start" @pointermove="drag" @lostpointercapture="offset = undefined">
        <i class="fas fa-grip-vertical" aria-hidden="true" />实时监控
      </div>
      <RouterLink to="/runtime-monitor" title="查看运行时监控" aria-label="查看运行时监控" @click="$emit('close')"><i class="fas fa-expand" /></RouterLink>
      <button title="关闭悬浮监控" aria-label="关闭悬浮监控" @click="$emit('close')"><i class="fas fa-xmark" /></button>
    </header>
    <div class="body">
      <div>业务 <strong>{{ monitor.hostCount }} / {{ monitor.limit }}</strong> 演示 <strong>{{ monitor.labCount }}</strong></div>
      <p v-if="active"><i :class="pageTypes[active.type].icon" />{{ active.title }} · {{ stateText(active) }}</p>
      <p v-else>当前没有活跃的托管页面</p>
      <p v-if="last"><time>{{ clock(last.at) }}</time> {{ last.title }} · {{ eventLabels[last.kind] }}</p>
      <p v-else>等待实例事件</p>
    </div>
  </aside>
</template>

<style scoped>
  .floating-monitor {
    position: fixed; z-index: 36; right: 20px; bottom: 20px; width: min(268px, calc(100vw - 24px)); height: max-content;
    font-size: 13px; color: var(--hub-ink); font-variant-numeric: tabular-nums; background: var(--hub-paper);
    border: 1px solid var(--hub-border); border-radius: 11px; overflow: hidden; box-shadow: 0 8px 28px rgb(14 31 70 / 15%);
  }
  header,header div,.body div { display: flex; align-items: center; }
  header { background: var(--hub-frame); padding: 2px 6px 2px 14px; border-bottom: 1px solid var(--hub-border); }
  header div { font-size: 14px; font-weight: 600; flex: 1; cursor: grab; min-height: 34px; touch-action: none; user-select: none; }
  header div:active { cursor: grabbing; }
  header :is(a,button) { display: grid; place-items: center; width: 34px; height: 34px; color: var(--hub-muted); }
  header :is(a,button):hover { color: var(--hub-accent); }
  .body { padding: 10px 14px 12px; }
  .body div { gap: 8px; }
  header div i, p i { margin-right: 8px; }
  strong,p i { color: var(--hub-accent); }
  strong { font-size: 17px; font-weight: 600; margin-right: 15px; }
  p { white-space: nowrap; text-overflow: ellipsis; overflow: hidden; margin-top: 5px; }
  p:last-child { color: var(--hub-muted); font-size: 12px; }
</style>
