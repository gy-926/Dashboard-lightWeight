<script setup lang="ts">
import { computed } from 'vue';
import { useMenuConfigContext } from '../context';
import MenuIconPicker from './MenuIconPicker.vue';

const { form, selectedNode, hasChildren, saving } = useMenuConfigContext();
const root = computed(() => selectedNode.value?.__entityKind === 'root');
const originalType = computed(() => {
  const raw = selectedNode.value?.raw;
  return raw && 'type' in raw ? raw.type : undefined;
});
const locked = computed(() => root.value || (!!selectedNode.value && hasChildren(selectedNode.value)));
</script>

<template>
  <section class="mc-section" aria-label="基本信息">
    <h2>基本信息</h2>
    <fieldset :disabled="saving" class="mc-fields">
      <label class="field-group">
        <span>显示名称 <em aria-hidden="true">*</em></span>
        <input v-model="form.displayName" class="admin-control field-input" required placeholder="输入显示名称" />
      </label>
      <label class="field-group">
        <span>内部编号 <em v-if="root" aria-hidden="true">*</em></span>
        <input v-model="form.internalCode" class="admin-control field-input" :required="root" placeholder="输入内部编号" />
      </label>
      <label class="field-group">使用范围
        <select v-model="form.scope" class="admin-control">
          <option>内部人员</option><option>访客</option><option>客户</option>
        </select>
      </label>
      <div class="mc-type-order">
        <label class="field-group">类型
          <select v-model="form.type" class="admin-control" :disabled="locked"
            :title="locked ? '根目录和已有子项的目录不能转换类型' : ''">
            <option>目录</option><option>页面</option>
            <option v-if="originalType === 'Link'">链接</option>
            <option v-if="originalType === 'System'">系统</option>
          </select>
        </label>
        <label class="field-group">排序号
          <input v-model.number="form.sortOrder" class="admin-control" type="number" min="0" step="1" />
        </label>
      </div>
      <div class="field-group">
        <span>菜单图标</span>
        <MenuIconPicker :value="form.iconPath" :folder="form.type === '目录'" @change="form.iconPath = $event" />
      </div>
      <label class="field-group">备注
        <input v-model="form.notes" class="admin-control" placeholder="选填" />
      </label>
    </fieldset>
  </section>
</template>
