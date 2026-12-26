<script setup lang="ts">
  import { computed, ref } from 'vue';
  import WorkspaceLayers from '@/components/WorkspaceLayers.vue';
  defineEmits<{ navigate: [path: string] }>();

  const pages = [
    { key: 'vue', title: 'Vue', lead: '样品登记', detail: '填一份样品单，切到历史报告查看数据，再回来继续编辑。' },
    { key: 'iframe', title: 'iframe', lead: '历史报告', detail: '在独立页面筛选报告、展开明细，切换后保留查询和展开状态。' },
    { key: 'umd', title: 'UMD', lead: '消息联调', detail: '给工作台发送一条消息，切换页面后查看计数和通信记录。' },
  ];
  const index = ref(0);
  const page = computed(() => pages[index.value]);
</script>

<template>
  <section class="home-lab home-panel">
    <div class="home-lab-copy">
      <h2>多标签页面保活</h2>
      <div class="lab-choices" role="group" aria-label="选择接入方式">
        <button v-for="(choice, i) in pages" :key="choice.key" :aria-pressed="index === i" @click="index = i">{{ choice.title }}</button>
      </div>
      <p aria-live="polite">{{ page.detail }}</p>
      <button class="home-link" @click="$emit('navigate', '/runtime-lab?page=' + page.key)">
        体验{{ page.lead }} <i class="fas fa-arrow-right" aria-hidden="true" />
      </button>
    </div>
    <WorkspaceLayers :selected="page.key" />
  </section>
</template>

<style src="../HomeArchitecture.css"></style>
