<script setup lang="ts">
import { computed, nextTick } from 'vue';
import { useMenuConfigContext } from '../context';
import type { FnItem } from '../types';
import MenuIconPicker from './MenuIconPicker.vue';

defineProps<{ activeRow: string }>();
const {
  functions, form, canRelateFunctions, openRelatePicker, page, totalPages, selectedNode, busy,
  openFnParamEditor, removeFunction, startFnEdit, commitFnEdit, cancelFnEdit, updateFnItem,
  templatePickerOpen, templateSearch, pickTemplate, inlineDirty,
} = useMenuConfigContext();
const rows = computed(() => functions.value.slice((page.value - 1) * 10, page.value * 10));

async function edit(event: Event, fn: FnItem, field: 'name' | 'sort' | 'remark') {
  const row = (event.currentTarget as HTMLElement).closest('.mc-function');
  if (inlineDirty.value) return;
  startFnEdit(fn, field);
  await nextTick();
  row?.querySelector<HTMLInputElement>('input')?.select();
}
function template() {
  templateSearch.value = '';
  templatePickerOpen.value = true;
}
</script>

<template>
  <section class="mc-section" aria-label="关联功能">
    <div class="mc-heading">
      <h2>关联功能 <small v-if="form.type === '目录'">{{ functions.length }}</small></h2>
      <button v-if="form.type === '目录'" class="admin-link"
        :disabled="busy || !canRelateFunctions || inlineDirty" @click="openRelatePicker">
        <i class="fas fa-link" aria-hidden="true" />关联功能
      </button>
    </div>
    <div v-if="form.type !== '目录'" class="admin-toolbar">
      <button class="admin-btn" :disabled="busy" @click="template">{{ form.template || '选择模板功能' }}</button>
      <button v-if="form.template" class="admin-link" :disabled="busy" @click="pickTemplate()">清除模板</button>
    </div>
    <p v-else-if="!functions.length" class="mc-hint">
      {{ selectedNode?.__isNew ? '保存目录后即可关联功能。' : '还未关联功能。选择已有功能，添加到当前目录。' }}
    </p>
    <template v-else>
      <p class="mc-hint">双击名称或点击排序号、备注进行编辑，按回车或移开焦点单独保存。</p>
      <div class="mc-functions">
        <div class="mc-function mc-columns" aria-hidden="true">
          <span>显示名称 / 执行入口</span><span>排序号</span><span>图标</span>
          <span>备注</span><span>参数</span><span>操作</span>
        </div>
        <div v-for="fn in rows" :key="fn.Kvid" :data-menu-id="fn.Kvid" class="mc-function"
          :class="{ located: activeRow === fn.Kvid }" @keydown.esc.stop="cancelFnEdit(fn)">
          <div class="mc-function-title">
            <input v-if="fn.__editing === 'name'" v-model="fn.DisplayName" class="admin-control"
              aria-label="显示名称" placeholder="显示名称" :readonly="fn.__saving"
              @blur="commitFnEdit(fn)" @keydown.enter.prevent="commitFnEdit(fn)" />
            <button v-else class="mc-value mc-name" :title="fn.DisplayName"
              @dblclick="edit($event, fn, 'name')" @keydown.enter.prevent="edit($event, fn, 'name')">
              {{ fn.DisplayName }}
            </button>
            <RouterLink v-if="fn.FunctionKvid" class="mc-feature-link" title="在功能列表中查看"
              :to="{ path: '/system/feature-list', query: { feature: fn.FunctionKvid } }">
              {{ fn.FunctionName && fn.FunctionName !== fn.DisplayName ? fn.FunctionName : '查看原功能' }}
              <i class="fas fa-arrow-up-right-from-square" aria-hidden="true" />
            </RouterLink>
            <small v-if="fn.Handler" :title="fn.Handler">{{ fn.Handler }}</small>
          </div>
          <div class="mc-function-sort">
            <input v-if="fn.__editing === 'sort'" v-model.number="fn.SortId" type="number" min="0"
              class="admin-control" aria-label="排序号" :readonly="fn.__saving"
              @blur="commitFnEdit(fn)" @keydown.enter.prevent="commitFnEdit(fn)" />
            <button v-else class="mc-value" :aria-label="'编辑排序号 ' + fn.SortId" :disabled="busy || inlineDirty"
              @click="edit($event, fn, 'sort')">{{ fn.SortId }}</button>
          </div>
          <MenuIconPicker :value="fn.Icon" :disabled="busy || inlineDirty" :label="'选择图标 ' + fn.DisplayName"
            @change="updateFnItem(fn, { Icon: $event })" />
          <div class="mc-function-remark">
            <input v-if="fn.__editing === 'remark'" v-model="fn.Remark" class="admin-control" placeholder="备注"
              aria-label="功能备注" :readonly="fn.__saving" @blur="commitFnEdit(fn)" @keydown.enter.prevent="commitFnEdit(fn)" />
            <button v-else class="mc-value" :title="fn.Remark || '添加备注'" :disabled="busy || inlineDirty"
              @click="edit($event, fn, 'remark')">{{ fn.Remark || '添加备注' }}</button>
          </div>
          <button class="admin-link" :aria-label="'编辑参数 ' + fn.DisplayName" :disabled="busy || inlineDirty"
            @click="openFnParamEditor(fn)">{{ fn.Parameters.length }} 项</button>
          <div class="mc-row-actions">
            <button v-if="fn.__editing" class="admin-icon" title="取消编辑" aria-label="取消编辑"
              :disabled="busy" @mousedown.prevent @click="cancelFnEdit(fn)"><i class="fas fa-xmark" /></button>
            <button v-else class="admin-icon" title="编辑显示名称" :aria-label="'编辑 ' + fn.DisplayName"
              :disabled="busy || inlineDirty" @click="edit($event, fn, 'name')"><i class="fas fa-pen" /></button>
            <button class="admin-icon danger" :title="'移除关联 ' + fn.DisplayName" :aria-label="'删除 ' + fn.DisplayName"
              :disabled="busy || inlineDirty" @click="removeFunction(fn)"><i class="fas fa-trash-can" /></button>
          </div>
        </div>
      </div>
      <div v-if="totalPages > 1" class="mc-pager admin-toolbar">
        <button class="admin-icon" aria-label="首页" :disabled="page === 1 || inlineDirty" @click="page = 1"><i class="fas fa-angles-left" /></button>
        <button class="admin-icon" aria-label="上一页" :disabled="page === 1 || inlineDirty" @click="page--"><i class="fas fa-angle-left" /></button>
        <span>{{ page }} / {{ totalPages }} 页</span>
        <button class="admin-icon" aria-label="下一页" :disabled="page >= totalPages || inlineDirty" @click="page++"><i class="fas fa-angle-right" /></button>
        <button class="admin-icon" aria-label="末页" :disabled="page >= totalPages || inlineDirty" @click="page = totalPages"><i class="fas fa-angles-right" /></button>
      </div>
    </template>
  </section>
</template>
