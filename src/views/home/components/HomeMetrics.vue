<script setup lang="ts">
  import { formatDuration, showcaseTrace } from '@/utils/remoteComponentLoader';
  defineProps<{ registered: number; total: number; loaded: number; tabs: number; failed: number }>();
</script>

<template>
  <dl class="home-metrics" aria-label="工作台概览">
    <div><dt>已注册组件</dt><dd>{{ registered }}</dd></div>
    <div><dt>已加载组件库</dt><dd>{{ loaded }} <small>/ {{ total }}</small></dd></div>
    <div><dt>打开的标签</dt><dd>{{ tabs }}</dd></div>
    <div><dt>加载异常</dt><dd :class="{ failed }">{{ failed }}</dd></div>
    <div>
      <dt>示例包加载耗时</dt>
      <dd><RouterLink to="/umd-showcase?demo=overview" title="查看各阶段耗时">{{ formatDuration(showcaseTrace?.durationMs) }} <i class="fas fa-arrow-up-right-from-square" aria-hidden="true" /></RouterLink></dd>
    </div>
  </dl>
</template>

<style src="../HomeMetrics.css"></style>
