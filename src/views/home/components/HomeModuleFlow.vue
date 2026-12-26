<script setup lang="ts">
  import { computed, ref } from 'vue';
  import { runtimeFlow } from '../content';

  const activeFlowStep = ref(0);
  const currentFlow = computed(() => runtimeFlow[activeFlowStep.value]);
</script>

<template>
  <section class="home-panel module-flow">
    <div class="home-heading">
      <h2>一次远程模块如何进入工作台</h2>
      <small>第 {{ activeFlowStep + 1 }} 步，共 {{ runtimeFlow.length }} 步</small>
    </div>
    <div class="flow-steps" role="group" aria-label="模块加载流程">
      <button
        v-for="(step, index) in runtimeFlow"
        :key="step.index"
        class="flow-step"
        :aria-pressed="index === activeFlowStep"
        :aria-label="step.title"
        @click="activeFlowStep = index"
      >
        <span>{{ index + 1 }}</span>
        {{ step.subtitle }}
      </button>
    </div>
    <div class="flow-detail" aria-live="polite">
      <h3>{{ currentFlow.title }}</h3>
      <p>{{ currentFlow.detail }}</p>
      <code>{{ currentFlow.code }}</code>
    </div>
  </section>
</template>

<style src="../HomeModuleFlow.css"></style>
