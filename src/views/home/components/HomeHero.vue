<script setup lang="ts">
  import { computed } from 'vue';
  import { useNow } from '@vueuse/core';
  import { useUserProfile } from '@/composables/useUserProfile';

  defineProps<{ status: string }>();
  defineEmits<{ navigate: [path: string] }>();

  const { currentUserName } = useUserProfile();
  const now = useNow({ interval: 1000 });
  const date = new Intl.DateTimeFormat('zh-CN', { month: 'long', day: 'numeric', weekday: 'long' });
  const clock = new Intl.DateTimeFormat('zh-CN', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
  const greeting = computed(() => {
    const h = now.value.getHours();
    return h < 6 ? '凌晨好' : h < 12 ? '上午好' : h < 14 ? '中午好' : h < 18 ? '下午好' : '晚上好';
  });
</script>

<template>
  <header class="home-heading home-intro">
    <div>
      <h1>{{ greeting }}，{{ currentUserName }}</h1>
      <p>
        <time>{{ date.format(now) }}　{{ clock.format(now) }}</time>
        <span class="service" :class="{ ready: status === '就绪', failed: status === '加载失败' }" role="status">组件库{{ status === '就绪' ? '运行正常' : status }}</span>
      </p>
    </div>
    <div class="home-actions">
      <button class="home-action" @click="$emit('navigate', '/umd-management')">
        <i class="fas fa-cubes" aria-hidden="true" />模块管理
      </button>
      <button class="home-action primary" @click="$emit('navigate', '/umd-showcase')">
        <i class="fas fa-play" aria-hidden="true" />运行 UMD 示例
      </button>
    </div>
  </header>
</template>

<style src="../HomeHero.css"></style>
