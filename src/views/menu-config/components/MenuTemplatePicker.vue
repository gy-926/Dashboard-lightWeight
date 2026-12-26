<script setup lang="ts">
import { useMenuConfigContext } from '../context';
import { getFunctionDisplayName } from '../model';
import MenuModal from './MenuModal.vue';
import AdminSearch from '@/components/admin/AdminSearch.vue';

const { templatePickerOpen, templateSearch, filteredTemplateItems, pickTemplate, templateFunctionKvid } = useMenuConfigContext();
</script>

<template>
  <MenuModal v-if="templatePickerOpen" title="选择模板功能" @close="templatePickerOpen = false">
    <AdminSearch v-model="templateSearch" placeholder="搜索功能名称、编号或执行入口" />
    <div class="mc-options">
      <button v-for="fn in filteredTemplateItems" :key="fn.kvid" class="mc-option" @click="pickTemplate(fn)">
        <span>{{ getFunctionDisplayName(fn) }}<small>{{ fn.handler }}</small></span>
        <i v-if="templateFunctionKvid === fn.kvid" class="fas fa-check" aria-label="当前选择" />
      </button>
      <p v-if="!filteredTemplateItems.length" class="admin-empty">{{ templateSearch ? '没有匹配的功能。' : '暂无可用功能。' }}</p>
    </div>
    <template #footer><button class="admin-btn" @click="templatePickerOpen = false">取消</button></template>
  </MenuModal>
</template>
