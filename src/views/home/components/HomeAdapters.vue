<script setup lang="ts">
  import { adapters } from '../content';
</script>

<template>
  <section class="home-panel home-adapters">
    <h2>页面接入方式</h2>
    <div class="adapter-grid adapter-heading" aria-hidden="true">
      <span>页面类型</span>
      <span>适用场景</span>
      <span>加载方式</span>
      <span>生命周期</span>
      <span>通信方式</span>
    </div>
    <article v-for="adapter in adapters" :key="adapter.name" class="adapter-grid">
      <h3><i :class="adapter.icon" aria-hidden="true" />{{ adapter.name }}</h3>
      <p>{{ adapter.description }}</p>
      <div><span>加载方式</span>{{ adapter.load }}</div>
      <div><span>生命周期</span>{{ adapter.lifecycle }}</div>
      <div><span>通信方式</span>{{ adapter.communication }}</div>
    </article>
  </section>
</template>

<style src="../HomeAdapters.css"></style>
