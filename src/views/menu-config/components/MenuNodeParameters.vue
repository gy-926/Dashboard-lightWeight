<script setup lang="ts">
import { nextTick, ref } from 'vue';
import { useMenuConfigContext } from '../context';
const { params, clearParams, saving } = useMenuConfigContext();
const list = ref<HTMLElement>();
async function add() {
  params.value.push({ name: '', value: '' });
  await nextTick();
  list.value?.querySelector<HTMLInputElement>('.mc-param-row:last-child input')?.focus();
}
</script>

<template>
  <section class="mc-section" aria-label="运行参数">
    <div class="mc-heading">
      <h2>运行参数 <small>{{ params.length }}</small></h2>
      <div class="admin-toolbar">
        <button v-if="params.length" class="admin-link danger" :disabled="saving" @click="clearParams">清空</button>
        <button class="admin-link" :disabled="saving" @click="add"><i class="fas fa-plus" aria-hidden="true" />添加参数</button>
      </div>
    </div>
    <p class="mc-hint">{{ params.length ? '参数名不可重复，值支持文本、数字、布尔值和 JSON。' : '未配置额外的运行参数。' }}</p>
    <div ref="list">
      <div v-for="(param, idx) in params" :key="idx" class="mc-param-row">
        <input v-model="param.name" placeholder="参数名" :aria-label="'参数名 ' + (idx + 1)" :disabled="saving" class="admin-control" />
        <input v-model="param.value" placeholder="参数值" :aria-label="'参数值 ' + (idx + 1)" :disabled="saving" class="admin-control" />
        <button class="admin-icon danger" :aria-label="'移除参数 ' + (param.name || idx + 1)" :disabled="saving" @click="params.splice(idx, 1)">
          <i class="fas fa-xmark" aria-hidden="true" />
        </button>
      </div>
    </div>
  </section>
</template>
