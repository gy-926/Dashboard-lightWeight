<script setup lang="ts">
  import { computed, nextTick, onDeactivated, ref, watch } from 'vue';
  import { useRouter } from 'vue-router';
  import { useCurrentUser } from '@/api/nest-client';
  import { useMenuStore } from '@/layouts/modules/global-menu/store';
  import { remoteLibraries } from '@/utils/umd/state';
  import { formatDuration } from '@/utils/umd/showcase-trace';
  import { brandText, formatDate, formatSize, versionText } from './display';
  import {
    demoPath, filterModules, isShowcase, linkedMenus, moduleDependencies, moduleFileSize, moduleRows, statusLabels,
    type ModuleRow, type ModuleStatus,
  } from './modules';
  import { useUmdVersions } from './useUmdVersions';
  import UmdVersionList from './components/UmdVersionList.vue';
  import UmdImportDialog from './components/UmdImportDialog.vue';
  import UmdLibraryCard from './components/UmdLibraryCard.vue';

  const router = useRouter();
  const menu = useMenuStore();
  const user = useCurrentUser();
  const canManage = computed(() => user.value?.role === 'super_admin');
  const {
    versions, versionsLoading, versionsError, switchingVersionId,
    loadVersions, switchVersion, loadCurrent, feedback,
  } = useUmdVersions(canManage);
  const isModalOpen = ref(false);
  const previewSource = ref<string>();
  const previewComponent = ref<string>();
  const keyword = ref('');
  const status = ref<'all' | 'enabled' | ModuleStatus>('all');
  const modules = computed(() => moduleRows(versions.value, remoteLibraries.value));
  const filtered = computed(() => filterModules(modules.value, keyword.value, status.value));
  const stats = computed(() => [
    ['全部模块', modules.value.length],
    canManage.value
      ? ['服务器已启用', modules.value.filter(item => item.current).length]
      : ['组件数', modules.value.reduce((sum, item) => sum + item.components.length, 0)],
    ['浏览器已加载', modules.value.filter(item => item.status === 'loaded').length],
    ['需处理', modules.value.filter(item => ['missing', 'error'].includes(item.status)).length],
  ]);
  const statuses = computed(() => Object.entries(statusLabels).filter(([key]) =>
    canManage.value || ['loaded', 'loading', 'error'].includes(key)));
  const drawer = ref<HTMLDialogElement>();
  const selectedKey = ref('');
  const selected = computed(() => modules.value.find(item => item.key === selectedKey.value));
  const message = computed(() => feedback.value?.key === selectedKey.value ? feedback.value : undefined);
  const fileSize = computed(() => selected.value ? moduleFileSize(selected.value) : undefined);
  const dependencies = computed(() => moduleDependencies(selected.value?.manifest ?? {}));
  const menus = computed(() => selected.value ? linkedMenus(selected.value, menu.visibleMenuList) : []);
  const busy = computed(() => !!switchingVersionId.value || versionsLoading.value);
  const manifestJson = computed(() => {
    const manifest = selected.value?.manifest;
    if (!manifest || !Object.keys(manifest).length) return '';
    try { return JSON.stringify(manifest, null, 2); }
    catch { return '该清单包含无法序列化的数据。'; }
  });

  function reset() {
    keyword.value = '';
    status.value = 'all';
  }

  async function openDetails(module: ModuleRow) {
    selectedKey.value = module.key;
    await nextTick();
    if (!drawer.value) return;
    if (!drawer.value.open) drawer.value.showModal();
    drawer.value.scrollTop = 0;
  }

  function closeDetails() {
    drawer.value?.close();
    selectedKey.value = '';
  }

  function openImport(source?: string, component?: string) {
    closeDetails();
    previewSource.value = source;
    previewComponent.value = component;
    isModalOpen.value = true;
  }

  function navigate(path: string) {
    closeDetails();
    void router.push(path);
  }

  function configureMenu(module: ModuleRow) {
    const library = module.moduleKey || module.runtime?.name || module.name;
    closeDetails();
    void router.push({ name: 'umd-menu-config', query: { library } });
  }

  function preview(module: ModuleRow, component: string) {
    const path = demoPath(module, component);
    if (path) navigate(path);
    else openImport(module.url, component);
  }

  watch(canManage, () => {
    isModalOpen.value = false;
    closeDetails();
    reset();
  });
  watch(selected, row => { if (!row && selectedKey.value) closeDetails(); });
  watch(message, value => { if (value && drawer.value?.open) drawer.value.scrollTop = 0; });
  onDeactivated(closeDetails);
</script>

<template>
  <div class="module-center" :class="{ night: menu.theme.darkMode }">
    <header class="module-heading">
      <div>
        <h1>UMD 模块管理</h1>
        <p v-if="canManage">检查模块的运行状态、预览组件，或切换服务器上启用的版本。</p>
        <p v-else>查看当前窗口的模块和组件。你可以体验接入流程，文件仅在浏览器中预览。</p>
      </div>
      <div class="actions">
        <button v-if="canManage" class="control" :disabled="busy" @click="loadVersions">
          <i class="fas fa-rotate-right" :class="{ 'fa-spin': versionsLoading }" aria-hidden="true" />刷新
        </button>
        <button class="control primary" @click="openImport()">
          <i class="fas" :class="canManage ? 'fa-plus' : 'fa-play'" aria-hidden="true" />{{ canManage ? '接入模块' : '体验模块接入' }}
        </button>
      </div>
    </header>

    <dl class="module-stats" aria-label="模块统计">
      <div v-for="[label, count] in stats" :key="label">
        <dt>{{ label }}</dt>
        <dd>{{ label === '服务器已启用' && (versionsError || versionsLoading) ? '—' : count }}</dd>
      </div>
    </dl>

    <div v-if="versionsError" class="notice bad" role="alert">
      <span>版本记录刷新失败。{{ versionsError }} {{ versions.length ? '保留上次查询结果。' : '仅显示浏览器运行记录。' }}</span>
      <button class="link" @click="loadVersions">重试</button>
    </div>
    <div v-if="feedback && !selected" class="notice" :class="{ bad: feedback.error }" role="status">
      <span>{{ feedback.text }}</span>
      <button class="link" @click="feedback = undefined">关闭</button>
    </div>

    <div class="filters">
      <label class="search">
        <i class="fas fa-magnifying-glass" aria-hidden="true" />
        <input v-model="keyword" type="search" aria-label="搜索模块" placeholder="搜索模块、组件、文件或版本" />
      </label>
      <select v-model="status" aria-label="模块状态" class="control">
        <option value="all">全部状态</option>
        <option v-if="canManage" value="enabled">服务器已启用</option>
        <option v-for="[state, label] in statuses" :key="state" :value="state">{{ label }}</option>
      </select>
      <button v-if="keyword || status !== 'all'" class="link" @click="reset">重置</button>
      <span class="result-count" role="status">{{ versionsLoading ? '正在刷新…' : '共 ' + filtered.length + ' 个模块' }}</span>
    </div>

    <div class="module-list">
      <div class="list-heading" aria-hidden="true">
        <span>模块名称</span><span>来源</span><span>版本</span><span>组件数</span><span>运行状态</span><span>操作</span>
      </div>
      <ul v-if="filtered.length" aria-label="模块清单">
        <UmdLibraryCard v-for="item in filtered" :key="item.key" :row="item" @open="openDetails(item)" />
      </ul>
      <p v-else-if="versionsLoading" class="empty">正在读取模块清单…</p>
      <p v-else-if="modules.length" class="empty">没有匹配的模块，请调整搜索或筛选条件。</p>
      <p v-else-if="!canManage" class="empty">当前窗口暂无模块。点击「体验模块接入」预览内置示例。</p>
      <p v-else class="empty">暂无模块。通过「接入模块」检查并导入 UMD 包。</p>
    </div>

    <dialog
      ref="drawer" class="module-drawer" aria-labelledby="module-detail-title"
      @click.self="closeDetails" @cancel.prevent="closeDetails"
    >
      <div v-if="selected" class="drawer-body">
        <header class="drawer-heading">
          <div>
            <h2 id="module-detail-title">{{ selected.name }}</h2>
            <p>{{ selected.moduleKey || '模块详情' }}</p>
          </div>
          <button autofocus aria-label="关闭模块详情" class="dismiss" @click="closeDetails">
            <i class="fas fa-xmark" aria-hidden="true" />
          </button>
        </header>

        <div class="detail-content">
          <div class="detail-status">
            <span class="state" :class="selected.status">{{ statusLabels[selected.status] }}</span>
            <span>{{ selected.current ? '服务器已启用 ' : '' }}{{ versionText(selected.version) }}</span>
            <button
              v-if="selected.current?.file_available && ['error', 'pending'].includes(selected.status)"
              :disabled="busy" class="link" @click="loadCurrent(selected.current)"
            >{{ selected.status === 'error' || message?.retry === 'load' ? '重试加载' : '加载组件' }}</button>
            <button v-else-if="isShowcase(selected) && selected.status === 'error'" class="link"
              @click="navigate('/umd-showcase?demo=overview')">前往运行示例重试</button>
          </div>
          <div v-if="message" class="notice" :class="{ bad: message.error }" :role="message.error ? 'alert' : 'status'">
            {{ message.text }}
          </div>
          <div v-if="versionsError" role="alert" class="notice bad">
            <span>版本记录刷新失败。{{ versionsError }}</span>
            <button class="link" :disabled="busy" @click="loadVersions">重试</button>
          </div>
          <p v-if="selected.runtime?.error && !message?.error" class="notice bad" role="alert">
            {{ selected.runtime.error }}
          </p>
          <p v-if="selected.status === 'missing'" class="notice bad">当前版本的文件缺失或大小不匹配，请恢复文件或启用其他版本。</p>

          <section>
            <h3>模块信息</h3>
            <dl class="attributes">
              <dt>来源</dt>
              <dd>{{ selected.url || (selected.versions.length ? '尚未启用版本' : '未记录') }}</dd>
              <dt>文件大小</dt><dd>{{ formatSize(fileSize) }}</dd>
              <dt>加载耗时</dt><dd>{{ formatDuration(selected.runtime?.durationMs) }}</dd>
              <dt>上次成功</dt><dd>{{ formatDate(selected.runtime?.loadedAt) }}</dd>
              <dt>作者</dt><dd>{{ brandText(selected.manifest.author, '未声明') }}</dd>
              <dt>说明</dt><dd>{{ brandText(selected.manifest.description, '未声明') }}</dd>
              <dt>依赖</dt><dd>{{ dependencies.join('、') || '清单未声明依赖' }}</dd>
            </dl>
            <details class="manifest">
              <summary>Manifest</summary>
              <pre v-if="manifestJson">{{ manifestJson }}</pre>
              <p v-else>没有可用的 Manifest。</p>
            </details>
          </section>

          <UmdVersionList
            v-if="selected.versions.length" :versions="selected.versions"
            :busy="busy" @activate="switchVersion"
          />
          <section>
            <h3>组件清单 <span>{{ selected.components.length }}</span></h3>
            <ul v-if="selected.components.length">
              <li v-for="component in selected.components" :key="component.name" class="component-item">
                <div>
                  <strong>{{ component.title }}</strong>
                  <p v-if="component.title !== component.name">{{ component.name }}</p>
                  <p v-if="component.description">{{ component.description }}</p>
                </div>
                <button
                  v-if="selected.url && selected.status !== 'missing'"
                  class="link" :aria-label="(demoPath(selected, component.name) ? '打开示例 ' : '预览 ') + component.name" @click="preview(selected, component.name)"
                >{{ demoPath(selected, component.name) ? '打开示例' : '预览' }}
                  <i class="fas fa-arrow-up-right-from-square" aria-hidden="true" />
                </button>
              </li>
            </ul>
            <template v-else-if="selected.runtime?.componentKeys?.length">
              <p>未声明组件清单，以下是导出字段。</p>
              <code>{{ selected.runtime.componentKeys.join(' · ') }}</code>
            </template>
            <p v-else>未声明可预览的组件。</p>
          </section>
          <section>
            <h3>关联菜单 <span>{{ menus.length }}</span></h3>
            <button v-for="item in menus" :key="item.path" class="menu-link link" @click="navigate(item.path)">
              {{ item.title }} <i class="fas fa-angle-right" aria-hidden="true" />
            </button>
            <p v-if="!menus.length">当前可见菜单中没有关联入口。</p>
            <button class="menu-link link" @click="configureMenu(selected)">
              UMD 菜单配置 <i class="fas fa-arrow-right" aria-hidden="true" />
            </button>
          </section>
        </div>
      </div>
    </dialog>
    <UmdImportDialog
      v-model="isModalOpen" :can-manage="canManage" :on-imported="loadVersions" :versions="versions"
      :source-url="previewSource" :component-name="previewComponent"
    />
  </div>
</template>

<style scoped src="./module-center.css"></style>
