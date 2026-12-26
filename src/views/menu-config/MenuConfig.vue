<script lang="ts">
  export const manifest = {
    name: 'MenuConfig',
    type: 'component',
    description: '菜单配置页面：支持树形菜单管理、菜单信息编辑、参数配置与功能集合维护。',
    version: '1.0.0',
    author: 'GavinYin Team',
  };
</script>

<script setup lang="ts">
import { onDeactivated, provide, ref, watch } from 'vue';
import AdminPageHeader from '@/components/admin/AdminPageHeader.vue';
import { useMenuConfig } from './useMenuConfig';
import { menuConfigKey } from './context';
import MenuTreeSidebar from './components/MenuTreeSidebar.vue';
import MenuNodeForm from './components/MenuNodeForm.vue';
import MenuTemplatePicker from './components/MenuTemplatePicker.vue';
import MenuRelatePicker from './components/MenuRelatePicker.vue';
import MenuParameterEditor from './components/MenuParameterEditor.vue';
import MenuPreview from './components/MenuPreview.vue';
import MenuDialog from './components/MenuDialog.vue';

defineOptions({ name: 'MenuConfig' });
defineExpose({ manifest });
const editor = useMenuConfig();
provide(menuConfigKey, editor);
const { saveCurrent, deleteSelected, selectedNode, saving, busy, loading, loadError, refreshTree,
  startNode, notice, syncFailed, retrySync, dirty, resetForm, form, trail } = editor;
const preview = ref(false);
const details = ref<HTMLElement>();
const activeRow = ref('');
watch(selectedNode, () => {
  activeRow.value = '';
  details.value?.scrollTo({ top: 0 });
}, { flush: 'post' });
onDeactivated(() => { preview.value = false; });

function locate(id: string) {
  activeRow.value = id;
  const row = Array.from(details.value?.querySelectorAll<HTMLElement>('[data-menu-id]') || [])
    .find(target => target.dataset.menuId === id);
  row?.scrollIntoView({ block: 'nearest' });
  row?.querySelector('button')?.focus({ preventScroll: true });
}
</script>

<template>
  <div class="menu-config admin-page">
    <AdminPageHeader title="菜单配置" description="管理工作台目录、关联功能和页面运行参数。">
      <button class="admin-btn" :disabled="!selectedNode || busy" @click="preview = true">
        <i class="fas fa-eye" aria-hidden="true" />预览菜单
      </button>
      <button class="admin-btn danger" :disabled="!selectedNode || busy" @click="deleteSelected">删除</button>
      <button class="admin-btn primary" :disabled="!selectedNode || busy" @click="saveCurrent">
        <i class="fas fa-check" aria-hidden="true" />{{ saving ? '处理中…' : '保存' }}
      </button>
    </AdminPageHeader>

    <div v-if="loadError" class="admin-notice error" role="alert">
      <span>菜单加载失败，{{ loadError }}</span>
      <button class="admin-link" @click="refreshTree">重新加载</button>
    </div>
    <div v-if="notice" class="admin-notice" :class="syncFailed ? 'error' : 'success'" :role="syncFailed ? 'alert' : 'status'">
      <span>{{ notice }}</span>
      <button v-if="syncFailed" class="admin-link" :disabled="busy" @click="retrySync">重试同步</button>
      <button class="admin-icon" aria-label="关闭提示" @click="notice = ''"><i class="fas fa-xmark" /></button>
    </div>

    <div class="mc-workspace" :aria-busy="busy">
      <MenuTreeSidebar @locate="locate" />
      <div ref="details" class="mc-details">
        <template v-if="selectedNode">
          <div class="mc-current">
            <div class="mc-breadcrumb">
              <span>{{ trail.length ? trail.join(' / ') : '根目录' }}</span>
              <i class="fas fa-angle-right" aria-hidden="true" />
              <strong>{{ form.displayName || '未命名菜单' }}</strong>
            </div>
            <div v-if="dirty" class="admin-toolbar">
              <span class="mc-unsaved">未保存</span>
              <button class="admin-link" :disabled="busy" @click="resetForm">撤销更改</button>
            </div>
          </div>
          <MenuNodeForm :active-row="activeRow" />
        </template>
        <div v-else-if="loading" class="admin-empty" role="status">正在加载菜单…</div>
        <div v-else-if="!loadError" class="admin-empty">
          <p>还没有目录，先创建一个根目录。</p>
          <button class="admin-link" @click="startNode(true)">新建根目录</button>
        </div>
      </div>
    </div>

    <MenuPreview v-if="preview" @close="preview = false" />
    <MenuTemplatePicker />
    <MenuRelatePicker />
    <MenuParameterEditor />
    <MenuDialog />
  </div>
</template>

<style src="./menu-config.css"></style>
