<script setup lang="ts">
import { computed, ref } from 'vue';
import { useMenuConfigContext } from '../context';
import { menuIcon } from '../model';
import MenuModal from './MenuModal.vue';

defineEmits<{ close: [] }>();
const { selectedNode, form, functions, trail } = useMenuConfigContext();
const expanded = ref(true);
const folder = computed(() => form.value.type === '目录');
const children = computed(() => [
  ...(selectedNode.value?.children || []).map(item => ({
    key: item.id, name: item.label, icon: menuIcon(item.raw?.icon, item.type === 'folder'),
    order: item.raw?.sort_order || 0, folder: item.type === 'folder',
  })),
  ...functions.value.map(item => ({
    key: item.Kvid, name: item.DisplayName, icon: menuIcon(item.Icon), order: item.SortId, folder: false,
  })),
].sort((a, b) => a.order - b.order));
</script>

<template>
  <MenuModal title="菜单预览" class="mc-preview" @close="$emit('close')">
    <p class="mc-hint">按当前草稿预览名称、图标和顺序。实际可见范围由账号权限决定。</p>
    <div class="mc-preview-box">
      <div v-if="trail.length" class="mc-hint">{{ trail.join(' / ') }}</div>
      <button v-if="folder" class="mc-preview-row" :aria-expanded="expanded" @click="expanded = !expanded">
        <i :class="['fas', menuIcon(form.iconPath, true)]" aria-hidden="true" />
        <span>{{ form.displayName || '未命名目录' }}</span>
        <i :class="['fas', expanded ? 'fa-angle-down' : 'fa-angle-right']" aria-hidden="true" />
      </button>
      <div v-else class="mc-preview-row active">
        <i :class="['fas', menuIcon(form.iconPath)]" aria-hidden="true" />
        <span>{{ form.displayName || '未命名页面' }}</span>
      </div>
      <template v-if="folder && expanded">
        <div v-for="item in children" :key="item.key" class="mc-preview-row child">
          <i :class="['fas', item.icon]" aria-hidden="true" />
          <span>{{ item.name || '未命名页面' }}</span>
          <i v-if="item.folder" class="fas fa-angle-right" aria-hidden="true" />
        </div>
        <p v-if="!children.length" class="mc-hint">该目录还没有子项。</p>
      </template>
    </div>
    <template #footer><button class="admin-btn" @click="$emit('close')">关闭预览</button></template>
  </MenuModal>
</template>
