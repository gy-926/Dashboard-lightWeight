<script setup lang="ts">
  import { computed } from 'vue';
  import { showcaseTrace, formatDuration } from '@/utils/remoteComponentLoader';

  defineProps<{ names: string[]; canReset: boolean }>();
  defineEmits<{ reset: [] }>();
  const statuses = { pending: '等待', loading: '进行中', success: '完成', error: '失败' };
  const measuredStages = computed(() => {
    const trace = showcaseTrace.value;
    if (!trace) return [];
    return trace.stages.map(stage => ({
      ...stage,
      icon: stage.status === 'success' ? 'fas fa-check' : stage.status === 'error' ? 'fas fa-xmark' : 'far fa-clock',
      proportion: trace.durationMs ? 100 * (stage.durationMs ?? 0) / trace.durationMs : 0,
    }));
  });
  const startedAt = computed(() => showcaseTrace.value
    ? new Date(showcaseTrace.value.startedAt).toLocaleTimeString('zh-CN', { hour12: false })
    : '');
</script>

<template>
  <div v-if="showcaseTrace" class="measurement">
    <div class="measure-header">
      <h2>本次加载</h2>
      <span v-if="showcaseTrace.status === 'loading'" role="status">正在加载示例…</span>
      <strong v-else>{{ formatDuration(showcaseTrace.durationMs) }}</strong>
    </div>
    <ol aria-label="各阶段实测耗时">
      <li v-for="stage in measuredStages" :key="stage.key" :class="stage.status">
        <span>
          <i aria-hidden="true" :class="stage.icon" />
          {{ stage.label }}
        </span>
        <small>
          <template v-if="stage.status !== 'success'">{{ statuses[stage.status] }}</template>
          <template v-if="stage.durationMs !== null"> {{ formatDuration(stage.durationMs) }}</template>
        </small>
        <div class="bar" aria-hidden="true">
          <div :style="{ width: stage.proportion + '%' }" />
        </div>
      </li>
    </ol>
    <details>
      <summary>技术详情</summary>
      <dl>
        <dt>开始时间</dt>
        <dd>{{ startedAt }}（本页第 {{ showcaseTrace.attempt }} 次）</dd>
        <dt>脚本地址</dt>
        <dd><code>{{ showcaseTrace.url }}</code></dd>
        <dt>已注册示例</dt>
        <dd><code>{{ names.join(' · ') || '—' }}</code></dd>
        <dt>脚本加载</dt>
        <dd>从请求脚本到确认组件注册，包含脚本执行和清单校验。重新加载同版本时复用已注册的组件。</dd>
        <dt>首次挂载</dt>
        <dd>单独记录各示例从 Vue 的 beforeMount 到 mounted 的耗时。切回缓存实例时保留首次测量值。</dd>
        <template v-if="canReset">
          <dt>组件操作</dt>
          <dd>
            <button class="reset" @click="$emit('reset')">调用 <code>resetComponent()</code></button>
            <span>仅重置远程组件的演示进度</span>
          </dd>
        </template>
      </dl>
    </details>
  </div>
</template>

<style scoped>
  .measure-header, .measurement li, .measurement ol { display: flex; align-items: center; }
  .measure-header { gap: 14px; }
  .measure-header h2 { font-size: 16px; font-weight: 600; }
  .measure-header strong { font-size: 22px; font-weight: 600; color: var(--accent); }
  .measurement ol { gap: 28px; margin: 18px 0 12px; }
  .measurement li { flex: 1; flex-wrap: wrap; justify-content: space-between; gap: 8px; }
  .measurement i { margin-right: 6px; color: var(--accent); font-size: 12px; }
  .measurement .error, .error i, .measurement .error small { color: var(--error); }
  .measurement small, .measurement dt { color: var(--hub-muted); font-size: 13px; }
  .measurement .pending i, .measurement .pending { color: var(--hub-muted); }
  .bar { width: 100%; height: 6px; border-radius: 6px; background: var(--hub-border); overflow: hidden; }
  .bar div { height: 100%; background: var(--accent); }
  .error .bar div { background: var(--error); }
  summary { width: fit-content; padding-block: 10px; cursor: pointer; color: var(--accent); }
  dl { display: grid; grid-template-columns: max-content minmax(0, 1fr); gap: 8px 18px; padding: 14px; background: var(--hub-frame); border-radius: 8px; font-size: 13px; }
  .reset { color: var(--accent); margin-right: 12px; text-underline-offset: 3px; }
  .reset:hover { text-decoration: underline; }
  .reset + span { display: inline-block; color: var(--hub-muted); }
  @container (max-width: 690px) {
    .reset { min-height: 40px; }
    .measurement ol { flex-direction: column; align-items: stretch; gap: 12px; }
    .measurement li { gap: 5px; }
  }
  @container (max-width: 410px) {
    dl { grid-template-columns: 1fr; gap: 2px; }
    dt:not(:first-child) { margin-top: 8px; }
  }
</style>
