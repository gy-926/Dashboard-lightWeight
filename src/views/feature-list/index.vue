<script setup lang="ts">
  import { computed, onBeforeUnmount, reactive, ref, watch } from 'vue';
  import { useRoute, useRouter } from 'vue-router';
  import { deleteDashboardFunction, updateDashboardFunction } from '@/api/dashboard-functions';
  import { usePermissionAdmin } from '@/composables/usePermissionAdmin';
  import type { FunctionItem } from '@/composables/permission-admin/types';
  import AdminPageHeader from '@/components/admin/AdminPageHeader.vue';
  import AdminSearch from '@/components/admin/AdminSearch.vue';
  import FeatureConfirm from './FeatureConfirm.vue';
  import FeatureDrawer from './FeatureDrawer.vue';
  import { accessNames, emptyFilters, filterFeatures, indexAccess, sourceNames } from './features';

  defineOptions({ name: 'FeatureListPage' });
  const admin = usePermissionAdmin('functions');
  const {
    functions, loading, error, permissionLoading, permissionError, isSaving, ordinaryRole,
    departments, roleFunctionMap, departmentFunctionMap, renderTypeLabel, refreshAll, loadFunctions,
  } = admin;
  const editor = ref<InstanceType<typeof FeatureDrawer>>();
  const confirmation = ref<InstanceType<typeof FeatureConfirm>>();
  const filters = reactive(emptyFilters());
  const route = useRoute();
  const router = useRouter();
  const linkedId = ref('');
  const linkedFeature = computed(() => functions.value.find(item => item.kvid === linkedId.value));

  // Menu configuration links by stable ID. Equal display names must not
  // broaden the result, and editing the search should release the exact match.
  watch(() => [route.name, route.query.feature] as const, ([name, feature]) => {
    if (name !== 'feature-list') return;
    const id = (Array.isArray(feature) ? feature[0] : feature)?.trim() ?? '';
    if (id || linkedId.value) Object.assign(filters, emptyFilters());
    linkedId.value = id;
  }, { immediate: true });

  function releaseLink() {
    if (!linkedId.value) return;
    linkedId.value = '';
    const query = { ...route.query };
    delete query.feature;
    void router.replace({ path: route.path, query, hash: route.hash });
  }

  const search = computed({
    get: () => linkedId.value
      ? linkedFeature.value?.title || linkedFeature.value?.handler || ''
      : filters.keyword,
    set: (value: string) => { releaseLink(); filters.keyword = value; },
  });
  const access = computed(() => indexAccess(
    functions.value,
    ordinaryRole.value && !permissionError.value && !permissionLoading.value
      ? roleFunctionMap.value[ordinaryRole.value.kvid] ?? [] : undefined,
    departments.value,
    departmentFunctionMap.value,
  ));
  const filtered = computed(() => {
    const items = linkedId.value ? (linkedFeature.value ? [linkedFeature.value] : []) : functions.value;
    return filterFeatures(items, filters, access.value);
  });
  const hasFilters = computed(() => !!linkedId.value || Object.values(filters).some(Boolean));
  const changing = ref('');
  const busy = computed(() => loading.value || permissionLoading.value || isSaving.value || !!changing.value);
  const feedback = ref<{ text: string; error: boolean }>();
  let timer: ReturnType<typeof setTimeout> | undefined;

  function notify(text: string, failed = false) {
    clearTimeout(timer);
    feedback.value = { text, error: failed };
    if (!failed) timer = setTimeout(() => { feedback.value = undefined; }, 4000);
  }

  function reset() {
    releaseLink();
    Object.assign(filters, emptyFilters());
  }

  async function change(item: FunctionItem, action: 'delete' | 'toggle') {
    if (busy.value) return;
    const name = item.title || item.handler;
    if (action === 'delete' && !await confirmation.value?.ask(
      '删除功能？',
      '将删除「' + name + '」，关联菜单可能无法继续打开此功能。此操作无法撤销。',
      '确认删除'
    )) return;
    changing.value = item.kvid;
    feedback.value = undefined;
    try {
      if (action === 'delete') {
        await deleteDashboardFunction(item.kvid);
        functions.value = functions.value.filter(record => record.kvid !== item.kvid);
        notify('已删除「' + name + '」。');
        await refreshAll();
      } else {
        const next = !item.is_active;
        await updateDashboardFunction(item.kvid, { is_active: next });
        item.is_active = next;
        notify((next ? '已启用' : '已停用') + '「' + name + '」。');
        await loadFunctions();
      }
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : String(cause);
      notify((action === 'delete' ? '删除失败。' : '更新状态失败。') + message, true);
    } finally {
      changing.value = '';
    }
  }

  onBeforeUnmount(() => clearTimeout(timer));
</script>

<template>
  <div class="feature-page admin-page">
    <AdminPageHeader title="功能列表" description="管理功能入口、运行参数和普通用户的部门访问权限。">
      <button class="admin-btn" :disabled="busy" @click="refreshAll">
        <i class="fas fa-rotate-right" :class="{ 'fa-spin': loading || permissionLoading }" aria-hidden="true" />刷新
      </button>
      <button class="admin-btn primary" :disabled="busy" @click="editor?.open()">
        <i class="fas fa-plus" aria-hidden="true" />新增功能
      </button>
    </AdminPageHeader>

    <div class="admin-toolbar feature-filters">
      <AdminSearch v-model="search" class="keyword" placeholder="搜索功能、运行入口或来源模块" />
      <select v-model="filters.renderType" class="admin-control" aria-label="渲染类型">
        <option value="">全部类型</option>
        <option v-for="(label, type) in renderTypeLabel" :key="type" :value="type">{{ label }}</option>
      </select>
      <select v-model="filters.sourceType" class="admin-control" aria-label="来源类型">
        <option value="">全部来源</option>
        <option v-for="(name, type) in sourceNames" :key="type" :value="type">{{ name }}</option>
      </select>
      <select v-model="filters.enabled" class="admin-control" aria-label="启用状态">
        <option value="">全部状态</option>
        <option value="enabled">已启用</option>
        <option value="disabled">已停用</option>
      </select>
      <select v-model="filters.access" class="admin-control" aria-label="授权状态">
        <option value="">全部授权</option>
        <option v-for="(name, state) in accessNames" :key="state" :value="state">{{ name }}</option>
      </select>
      <button class="admin-link" :disabled="!hasFilters" @click="reset">重置</button>
      <span class="result-count" role="status">{{ hasFilters ? '匹配 ' + filtered.length + ' / ' : '共 ' }}{{ functions.length }} 项功能</span>
    </div>

    <div v-if="error || permissionError" role="alert" class="admin-notice error">
      <div>
        <p v-if="error">功能列表读取失败。{{ error }}</p>
        <p v-if="permissionError">授权配置读取失败。{{ permissionError }}</p>
      </div>
      <button class="admin-link" :disabled="busy" @click="refreshAll">重试</button>
    </div>
    <div v-if="feedback" class="admin-notice" :class="feedback.error ? 'error' : 'success'"
      :role="feedback.error ? 'alert' : 'status'">
      <span>{{ feedback.text }}</span>
      <button class="admin-icon" aria-label="关闭提示" @click="feedback = undefined"><i class="fas fa-xmark" /></button>
    </div>

    <div class="feature-table-wrap" :aria-busy="loading || permissionLoading">
      <table class="feature-table" aria-label="功能列表">
        <colgroup>
          <col /><col class="type-col" /><col class="source-col" /><col class="status-col" />
          <col class="access-col" /><col class="action-col" />
        </colgroup>
        <thead>
          <tr>
            <th scope="col">功能名称 / 运行入口</th>
            <th scope="col">类型</th>
            <th scope="col">来源</th>
            <th scope="col">状态</th>
            <th scope="col">普通用户授权</th>
            <th scope="col" class="align-right">操作</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="item in filtered" :key="item.kvid" class="feature-row">
            <th scope="row">
              <div class="feature-title">
                <i :class="item.icon || 'fas fa-puzzle-piece'" aria-hidden="true" />
                <div>
                  <button class="title-link" :title="item.title || item.handler" :disabled="busy"
                    @click="editor?.open(item)">{{ item.title || item.handler }}</button>
                  <small v-if="item.title" :title="item.handler">{{ item.handler }}</small>
                </div>
              </div>
            </th>
            <td class="type">{{ renderTypeLabel[item.render_type] }}</td>
            <td class="source">
              {{ sourceNames[item.source_type] }}
              <small v-if="item.source_module" :title="item.source_module">{{ item.source_module }}</small>
            </td>
            <td class="state">
              <button :class="{ enabled: item.is_active }" :disabled="busy"
                :aria-label="(item.is_active ? '停用 ' : '启用 ') + (item.title || item.handler)"
                :title="item.is_active ? '点击停用' : '点击启用'" @click="change(item, 'toggle')">
                <span class="status-dot" aria-hidden="true" />{{ item.is_active ? '已启用' : '已停用' }}
              </button>
            </td>
            <td class="access">
              <template v-if="access.get(item.kvid)?.state !== 'unknown'">
                <span>{{ accessNames[access.get(item.kvid)!.state] }}</span>
                <small>{{ access.get(item.kvid)?.departments.length }} 个部门</small>
              </template>
              <span v-else>{{ permissionLoading ? '读取中…' : '无法判断' }}</span>
            </td>
            <td class="operations">
              <button class="admin-link" :disabled="busy" @click="editor?.open(item, 'access')">设置授权</button>
              <button class="admin-link" :disabled="busy" @click="editor?.open(item)">编辑</button>
              <button class="admin-link danger" :disabled="busy" @click="change(item, 'delete')">删除</button>
            </td>
          </tr>
        </tbody>
      </table>
      <div v-if="!filtered.length" class="admin-empty">
        <template v-if="loading">正在加载功能…</template>
        <template v-else-if="error">暂时无法读取功能列表。</template>
        <template v-else-if="linkedId && !linkedFeature">未找到关联功能，请核对菜单绑定。<button class="admin-link" @click="reset">查看全部</button></template>
        <template v-else-if="hasFilters">没有匹配的功能。<button class="admin-link" @click="reset">清除筛选</button></template>
        <template v-else>暂无功能，可从 UMD 模块管理导入或手动新增。</template>
      </div>
    </div>

    <FeatureDrawer ref="editor" :admin="admin" @saved="notify" />
    <FeatureConfirm ref="confirmation" />
  </div>
</template>

<style scoped src="./feature-list.css"></style>
