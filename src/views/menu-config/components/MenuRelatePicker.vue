<script setup lang="ts">
import { useMenuConfigContext } from '../context';
import { getFunctionDisplayName } from '../model';
import MenuModal from './MenuModal.vue';
import AdminSearch from '@/components/admin/AdminSearch.vue';

const { filteredRelateItems, relatePickerOpen, relateSearch, relateChecked, confirmRelatePicker, saving, selectedNode } = useMenuConfigContext();
function close() {
  if (!saving.value) relatePickerOpen.value = false;
}
</script>

<template>
  <MenuModal v-if="relatePickerOpen" title="关联功能" @close="close">
    <p class="mc-hint">确认后会将选中的功能直接保存到“{{ selectedNode?.label }}”。</p>
    <AdminSearch v-model="relateSearch" placeholder="搜索功能名称、编号或执行入口" />
    <div class="mc-options">
      <label v-for="fn in filteredRelateItems" :key="fn.kvid" class="mc-option">
        <input v-model="relateChecked" type="checkbox" :value="fn.kvid"
          :disabled="saving || (relateChecked.length >= 200 && !relateChecked.includes(fn.kvid))" />
        <span>{{ getFunctionDisplayName(fn) }}<small>{{ fn.handler }}</small></span>
      </label>
      <p v-if="!filteredRelateItems.length" class="admin-empty">
        {{ relateSearch ? '没有匹配的功能，请更换关键词。' : '暂无可关联的功能，请检查功能是否启用或已关联。' }}
      </p>
    </div>
    <template #footer>
      <span class="mc-hint">已选 {{ relateChecked.length }} 项{{ relateChecked.length === 200 ? '，已达单次上限' : '' }}</span>
      <button class="admin-btn" :disabled="saving" @click="close">取消</button>
      <button class="admin-btn primary" :disabled="saving || !relateChecked.length" @click="confirmRelatePicker">
        {{ saving ? '正在关联…' : '确认关联' }}
      </button>
    </template>
  </MenuModal>
</template>
