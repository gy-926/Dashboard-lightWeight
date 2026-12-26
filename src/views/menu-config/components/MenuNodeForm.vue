<script setup lang="ts">
import MenuNodeParameters from './MenuNodeParameters.vue';
import MenuNodeFields from './MenuNodeFields.vue';
import MenuFunctionCollection from './MenuFunctionCollection.vue';
defineProps<{ activeRow: string }>();
</script>

<template>
  <MenuNodeFields />
  <MenuFunctionCollection :active-row="activeRow" />
  <MenuNodeParameters />
</template>
