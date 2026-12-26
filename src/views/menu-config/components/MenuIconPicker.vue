<script setup lang="ts">
import { computed, ref } from 'vue';
import AdminSearch from '@/components/admin/AdminSearch.vue';
import MenuModal from './MenuModal.vue';
import { menuIcon } from '../model';

const props = defineProps<{ value: string; folder?: boolean; label?: string; disabled?: boolean }>();
const emit = defineEmits<{ change: [value: string] }>();
const icons = [
  ['house', '首页'], ['folder', '目录'], ['folder-open', '文件夹'], ['file-lines', '文档'],
  ['sitemap', '组织'], ['users', '用户'], ['user-gear', '账号'], ['building', '部门'],
  ['gear', '设置'], ['sliders', '配置'], ['key', '权限'], ['shield-halved', '安全'],
  ['list', '列表'], ['table', '表格'], ['chart-line', '趋势'], ['chart-pie', '统计'],
  ['gauge-high', '仪表盘'], ['cubes', '模块'], ['cube', '组件'], ['layer-group', '图层'],
  ['database', '数据'], ['hard-drive', '存储'], ['server', '服务器'], ['code', '代码'],
  ['flask', '实验'], ['microscope', '检测'], ['clipboard-check', '审核'], ['file-contract', '报告'],
  ['calendar-days', '日历'], ['clock', '时间'], ['bell', '通知'], ['envelope', '邮件'],
  ['comments', '消息'], ['tags', '标签'], ['star', '收藏'], ['link', '链接'],
  ['cart-shopping', '购物'], ['box', '商品'], ['truck', '物流'], ['warehouse', '仓库'],
].map(([key, name]) => ({ value: 'fa-' + key, name }));
const open = ref(false);
const keyword = ref('');
const draft = ref('');
const matches = computed(() => icons.filter(item =>
  (item.name + item.value).includes(keyword.value.trim().toLowerCase())));
function show() {
  keyword.value = '';
  draft.value = props.value;
  open.value = true;
}
function apply() {
  open.value = false;
  if (draft.value.trim() !== props.value) emit('change', draft.value.trim());
}
</script>

<template>
  <button type="button" :class="label ? 'admin-icon' : 'admin-control mc-icon-choice'"
    :disabled="disabled" :aria-label="label || '选择菜单图标'" :title="value || '选择图标'" @click="show">
    <i :class="['fas', menuIcon(value, folder)]" aria-hidden="true" />
    <template v-if="!label">
      <span>{{ value || '默认图标' }}</span><i class="fas fa-angle-down" aria-hidden="true" />
    </template>
  </button>
  <MenuModal v-if="open" title="选择图标" class="mc-icon-modal" @close="open = false">
    <AdminSearch v-model="keyword" placeholder="搜索图标名称或类名" />
    <div class="mc-icon-list">
      <button v-for="item in matches" :key="item.value" :aria-pressed="draft === item.value"
        :title="item.value" @click="draft = item.value">
        <i :class="['fas', item.value]" aria-hidden="true" />{{ item.name }}
      </button>
      <p v-if="!matches.length" class="mc-hint">未找到图标，可在下方输入自定义图标类名。</p>
    </div>
    <label class="field-group">图标类名或路径
      <input v-model="draft" class="admin-control" placeholder="例如 fa-folder" @keydown.enter.prevent="apply" />
    </label>
    <template #footer>
      <button class="admin-link" @click="draft = ''">恢复默认</button>
      <button class="admin-btn" @click="open = false">取消</button>
      <button class="admin-btn primary" @click="apply">使用图标</button>
    </template>
  </MenuModal>
</template>
