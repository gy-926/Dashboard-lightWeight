<script setup lang="ts">
import { useMenuConfigContext } from '../context';
import MenuModal from './MenuModal.vue';
const { fnParamEditorTarget, fnParamDraft, cancelFnParamEditor, saveFnParamDraft, busy, showConfirm } = useMenuConfigContext();
async function clear() {
  if (await showConfirm('保存后将移除该功能的所有菜单参数。', '清空参数？', '确认清空')) fnParamDraft.value = [];
}
</script>

<template>
  <MenuModal v-if="fnParamEditorTarget" :title="fnParamEditorTarget.DisplayName + ' · 功能参数'" @close="cancelFnParamEditor">
    <div class="mc-heading">
      <button class="admin-link" :disabled="busy" @click="fnParamDraft.push({ name: '', value: '' })">
        <i class="fas fa-plus" aria-hidden="true" />添加参数
      </button>
      <button class="admin-link danger" :disabled="busy || !fnParamDraft.length" @click="clear">清空</button>
    </div>
    <div class="mc-options">
      <div v-for="(param, idx) in fnParamDraft" :key="idx" class="mc-param-row">
        <input v-model="param.name" class="admin-control" :disabled="busy" placeholder="参数名" :aria-label="'参数名 ' + (idx + 1)" />
        <input v-model="param.value" class="admin-control" :disabled="busy" placeholder="参数值" :aria-label="'参数值 ' + (idx + 1)" />
        <button class="admin-icon danger" :disabled="busy" :aria-label="'移除参数 ' + (idx + 1)" @click="fnParamDraft.splice(idx, 1)">
          <i class="fas fa-xmark" />
        </button>
      </div>
      <p v-if="!fnParamDraft.length" class="admin-empty">该功能没有额外的菜单参数。</p>
    </div>
    <template #footer>
      <button class="admin-btn" :disabled="busy" @click="cancelFnParamEditor">取消</button>
      <button class="admin-btn primary" :disabled="busy" @click="saveFnParamDraft">{{ busy ? '正在保存…' : '保存参数' }}</button>
    </template>
  </MenuModal>
</template>
