<script setup lang="ts">
import { nextTick, ref, watch } from 'vue';
import AdminSearch from '@/components/admin/AdminSearch.vue';
import { useMenuConfigContext } from '../context';
import type { TreeNodeData } from '../types';
import { menuIcon } from '../model';

const {
  flatTree, selectedId, selectedNode, searchQuery, toggleNode, switchNode, startNode,
  refreshTree, busy, functions, page, loading, loadError, openIds, nodeDirty,
} = useMenuConfigContext();
const emit = defineEmits<{ locate: [id: string] }>();
const list = ref<HTMLElement>();
watch([selectedId, searchQuery], ([, query]) => {
  if (query) list.value?.scrollTo({ top: 0 });
  else list.value?.querySelector('[aria-current="true"]')?.scrollIntoView({ block: 'nearest' });
}, { flush: 'post' });
async function jump(node: TreeNodeData, id?: string) {
  if (!await switchNode(node)) return;
  if (searchQuery.value) {
    let parentId = node.parentId;
    while (parentId) {
      openIds.value.add(parentId);
      parentId = flatTree.value.find(item => item.node.id === parentId)?.node.parentId;
    }
  }
  if (id) {
    const index = functions.value.findIndex(fn => fn.Kvid === id);
    if (index < 0) return;
    page.value = Math.floor(index / 10) + 1;
    await nextTick();
    emit('locate', id);
  }
}
</script>

<template>
  <aside class="mc-sidebar" aria-label="菜单树">
    <div class="mc-heading">
      <h2>菜单目录</h2>
      <button class="admin-icon" aria-label="刷新菜单" title="刷新菜单" :disabled="busy" @click="refreshTree">
        <i class="fas fa-rotate-right" aria-hidden="true" />
      </button>
    </div>
    <AdminSearch v-model="searchQuery" placeholder="搜索目录、编号或功能" />
    <div class="mc-create">
      <button class="admin-link" :disabled="busy || !!loadError" @click="startNode(true)">
        <i class="fas fa-plus" aria-hidden="true" />新建根目录
      </button>
      <button class="admin-link" :disabled="busy || selectedNode?.type !== 'folder' || !!selectedNode?.__isNew"
        title="在当前目录下新建子目录" @click="startNode(false)">
        <i class="fas fa-folder-plus" aria-hidden="true" />新建子目录
      </button>
    </div>
    <div ref="list" class="mc-tree">
      <template v-for="item in flatTree" :key="item.node.id">
        <div class="mc-tree-item" :class="{ active: selectedId === item.node.id }"
          :style="{ paddingInlineStart: Math.min(item.depth, 5) * 14 + 'px' }">
          <button v-if="item.hasChildren && !searchQuery.trim()" class="mc-toggle"
            :aria-expanded="item.open" :aria-label="(item.open ? '收起' : '展开') + item.node.label"
            @click="toggleNode(item.node.id)">
            <i :class="['fas', item.open ? 'fa-angle-down' : 'fa-angle-right']" aria-hidden="true" />
          </button>
          <button class="mc-select" :aria-current="selectedId === item.node.id" :disabled="busy"
            :title="item.node.label" @click="jump(item.node)">
            <i :class="['fas', menuIcon(item.node.raw?.icon, item.node.type === 'folder')]" aria-hidden="true" />
            <span>{{ item.node.label }}</span>
            <i v-if="selectedId === item.node.id && nodeDirty" class="fas fa-circle mc-dot" aria-label="未保存" />
          </button>
        </div>
        <button v-for="row in item.matchedPages" :key="row.kvid" class="mc-tree-page"
          :style="{ paddingInlineStart: Math.min(item.depth + 1, 5) * 14 + 12 + 'px' }" :disabled="busy"
          @click="jump(item.node, row.kvid)">
          <i class="fas fa-arrow-turn-up fa-rotate-90" aria-hidden="true" />
          <span>{{ row.display_name || row.title }}</span>
        </button>
      </template>
      <p v-if="!flatTree.length && !loading && !loadError" class="mc-hint" role="status">
        {{ searchQuery.trim() ? '未找到目录或功能，请更换关键词。' : '暂无目录' }}
      </p>
    </div>
  </aside>
</template>
