<script setup lang="ts">
  import { platformProofs } from '../content';
</script>

<template>
  <section class="home-panel">
    <h2>工作台能力</h2>
    <dl class="home-capabilities">
      <div v-for="proof in platformProofs" :key="proof.title">
        <dt>{{ proof.title }}</dt>
        <dd>{{ proof.text }}</dd>
      </div>
    </dl>
  </section>
</template>

<style src="../HomePlatformProofs.css"></style>
