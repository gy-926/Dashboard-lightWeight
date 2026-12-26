<script setup lang="ts">
  defineEmits<{ navigate: [path: string] }>();
</script>

<template>
  <section class="home-heading home-cta">
    <div>
      <h2>接入自己的 UMD 包</h2>
      <p>输入远程地址或选择本地文件，查看组件清单，再将所需的组件注册为系统功能。</p>
    </div>
    <button class="home-action" @click="$emit('navigate', '/umd-management')">
      进入模块管理 <i class="fas fa-arrow-right" aria-hidden="true" />
    </button>
  </section>
</template>

<style src="../HomeCallToAction.css"></style>
