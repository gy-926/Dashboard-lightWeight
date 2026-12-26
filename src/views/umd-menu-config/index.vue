<script setup lang="ts">
  import { computed, defineAsyncComponent, onActivated, onDeactivated, ref, watch } from 'vue';
  import { useRoute, useRouter } from 'vue-router';
  import AdminPageHeader from '@/components/admin/AdminPageHeader.vue';
  import AdminSearch from '@/components/admin/AdminSearch.vue';
  import { useCurrentUser } from '@/api/nest-client';
  import { useMenuStore } from '@/layouts/modules/global-menu/store';
  import { useUmdMenuConfigStore } from '@/store/modules/umd-menu-config';
  import { remoteLibraries } from '@/utils/umd/state';
  import { moduleRows, statusLabels } from '../umd-management/modules';
  import { versionText } from '../umd-management/display';
  import { useUmdVersions } from '../umd-management/useUmdVersions';
  import { businessEntries, matchesLibrary, menuLibrary, searchLibrary, type MenuLibrary } from './menu-model';

  const UmdImportDialog = defineAsyncComponent(() => import('../umd-management/components/UmdImportDialog.vue'));
  const router = useRouter();
  const route = useRoute();
  const menu = useMenuStore();
  const config = useUmdMenuConfigStore();
  const user = useCurrentUser();
  const canManage = computed(() => user.value?.role === 'super_admin');
  const { versions, versionsLoading, versionsError, loadVersions } = useUmdVersions(canManage);

  const keyword = ref('');
  const collapsed = ref(new Set<string>());
  const previewOpen = ref(false);
  const preview = ref<{ url: string; component: string }>();
  const scope = computed(() => typeof route.query.library === 'string' ? route.query.library : '');
  const rows = computed(() => moduleRows(versions.value, remoteLibraries.value));
  const scoped = computed(() => rows.value.filter(row => !scope.value || matchesLibrary(row, scope.value)));
  const libraries = computed(() => scoped.value.map(row => menuLibrary(row, menu.visibleMenuList)));
  const serverMenus = computed(() => businessEntries(rows.value, menu.visibleMenuList)
    .filter(entry => !scope.value || (entry.row && matchesLibrary(entry.row, scope.value))));
  const matches = computed(() => libraries.value.map(library => ({
    library, items: searchLibrary(library, keyword.value),
  })).filter(group => group.items.length || !keyword.value.trim()));
  const local = computed(() => libraries.value.map(library => ({
    library, items: library.components.filter(item => config.isComponentVisible(library.key, item.name)),
  })));
  const total = computed(() => libraries.value.reduce((count, lib) => count + lib.components.length, 0));
  const visible = computed(() => local.value.reduce((count, group) => count + group.items.length, 0));
  const matchedCount = computed(() => matches.value.reduce((count, group) => count + group.items.length, 0));
  const checkedCount = computed(() => matches.value.reduce((count, group) => count +
    group.items.filter(item => config.isComponentVisible(group.library.key, item.name)).length, 0));
  const customized = computed(() => scope.value
    ? libraries.value.some(library => config.config[library.key])
    : Object.keys(config.config).length > 0);

  function resetPreferences() {
    if (!scope.value) return config.resetAll();
    for (const library of libraries.value) config.resetLib(library.key);
  }

  function toggleGroup(key: string) {
    if (!collapsed.value.delete(key)) collapsed.value.add(key);
  }

  function setVisible(library: MenuLibrary, names: string[], show: boolean) {
    config.setComponents(library.key, names, show, library.components.map(component => component.name));
  }

  function setMatches(show: boolean) {
    for (const { library, items } of matches.value) {
      setVisible(library, items.map(item => item.name), show);
    }
  }

  function openPreview(url: string, component: string) {
    preview.value = { url, component };
    previewOpen.value = true;
  }

  function closePreview() {
    previewOpen.value = false;
    preview.value = undefined;
  }

  let activated = false;
  onActivated(() => {
    if (activated && canManage.value) void loadVersions();
    activated = true;
  });
  watch(scope, () => {
    keyword.value = '';
    collapsed.value.clear();
  });
  watch(keyword, () => collapsed.value.clear());
  watch(canManage, closePreview);
  onDeactivated(closePreview);
</script>

<template>
  <div class="umd-menu-config admin-page">
    <AdminPageHeader title="UMD 菜单配置" description="在此浏览器中调整自动菜单的显示范围。服务器菜单和访问权限保持不变。">
      <button class="admin-btn" :disabled="!customized" @click="resetPreferences">
        <i class="fas fa-arrow-rotate-left" aria-hidden="true" />{{ scope ? '重置当前库' : '重置全部' }}
      </button>
      <RouterLink class="admin-btn" to="/umd-management">
        模块管理<i class="fas fa-arrow-right" aria-hidden="true" />
      </RouterLink>
    </AdminPageHeader>

    <div v-if="config.storageError" class="admin-notice error" role="alert">
      无法保存本地偏好。当前更改仅在本次会话有效，请检查浏览器的存储设置。
    </div>
    <div v-if="versionsError" class="admin-notice error" role="alert">
      服务器版本读取失败。{{ versionsError }}
      <button class="admin-link" @click="loadVersions">重试</button>
    </div>
    <div v-if="scope" class="admin-notice scope">
      <span>{{ scoped[0]?.name || (versionsLoading ? '正在查找组件库…' : '未找到指定组件库') }}</span>
      <RouterLink class="admin-link" to="/umd-menu-config" replace>查看全部组件库</RouterLink>
    </div>

    <div class="split">
      <section class="catalog" aria-labelledby="library-heading">
        <div class="section-heading">
          <h2 id="library-heading">组件库 <span>{{ libraries.length }}</span></h2>
          <span v-if="!config.storageError" class="saved"><i class="fas fa-check" aria-hidden="true" />本地自动保存</span>
        </div>
        <AdminSearch v-model="keyword" placeholder="搜索组件或组件库" />
        <div class="batch admin-toolbar">
          <span role="status">{{ keyword.trim() ? '匹配 ' : '共 ' }}{{ matchedCount }} 个组件</span>
          <button class="admin-link" :disabled="checkedCount === matchedCount" @click="setMatches(true)">
            {{ keyword.trim() ? '显示匹配项' : '全部显示' }}
          </button>
          <button class="admin-link" :disabled="!checkedCount" @click="setMatches(false)">
            {{ keyword.trim() ? '隐藏匹配项' : '全部隐藏' }}
          </button>
        </div>
        <ul v-if="matches.length" class="tree" aria-label="组件库列表">
          <li v-for="{ library, items } in matches" :key="library.row.key">
            <div class="branch">
              <button class="disclosure" :aria-expanded="!collapsed.has(library.row.key)"
                @click="toggleGroup(library.row.key)">
                <i class="fas fa-angle-right" aria-hidden="true" />
                <strong>{{ library.row.name }}</strong>
              </button>
              <button v-if="config.config[library.key]" class="admin-icon" :aria-label="'重置 ' + library.row.name"
                title="重置此库" @click="config.resetLib(library.key)">
                <i class="fas fa-arrow-rotate-left" aria-hidden="true" />
              </button>
              <button class="switch" role="switch" :aria-checked="config.isLibVisible(library.key)"
                :aria-label="'显示组件库 ' + library.row.name" :disabled="!library.components.length"
                @click="config.toggleLib(library.key)"><span /></button>
            </div>
            <ul v-if="!collapsed.has(library.row.key) && items.length" class="leaves">
              <li v-for="item in items" :key="item.name">
                <label>
                  <input type="checkbox" :aria-label="'显示 ' + item.name"
                    :checked="config.isComponentVisible(library.key, item.name)"
                    @change="setVisible(library, [item.name], !config.isComponentVisible(library.key, item.name))" />
                  <span>{{ item.title }}<small v-if="item.name !== item.title">{{ item.name }}</small></span>
                </label>
              </li>
            </ul>
            <p v-else-if="!items.length" class="muted">没有可配置的组件</p>
          </li>
        </ul>
        <div v-else class="admin-empty">
          <template v-if="keyword.trim()">
            <p>没有匹配的组件。</p>
            <button class="admin-link" @click="keyword = ''">清空搜索</button>
          </template>
          <template v-else>{{ versionsLoading ? '正在读取组件库…' : '暂无可配置的组件库。' }}</template>
        </div>
      </section>

      <div class="output">
        <section aria-labelledby="preview-heading">
          <div class="section-heading">
            <h2 id="preview-heading">菜单预览</h2>
            <span role="status" class="count">本地显示 <strong>{{ visible }}</strong> / {{ total }}</span>
          </div>
          <article v-for="{ library, items } in local" :key="library.row.key" class="group">
            <div class="module-name">
              <i class="fas fa-cube" aria-hidden="true" />
              <h3>{{ library.row.name }}</h3>
              <small v-if="library.row.version">{{ versionText(library.row.version) }}</small>
              <span class="state" :class="library.row.status">{{ statusLabels[library.row.status] }}</span>
            </div>
            <p v-if="library.reason" class="reason">{{ library.reason }}</p>
            <ul v-if="items.length" class="preview-list">
              <li v-for="item in items" :key="item.name" class="entry">
                <div>
                  <strong>{{ item.route?.title || item.title }}</strong>
                  <small v-if="item.route">{{ item.route.path }}</small>
                  <small v-else-if="item.demo">示例页 {{ item.demo }}</small>
                  <small v-else>{{ library.reason ? '未生成自动路由' : '当前导航中没有此组件的入口' }}</small>
                </div>
                <RouterLink v-if="item.route || item.demo" :to="item.route?.path || item.demo!" class="admin-link">
                  {{ item.route ? '打开菜单' : '打开示例' }}<i class="fas fa-arrow-right" aria-hidden="true" />
                </RouterLink>
                <button v-else-if="library.row.url && (library.row.status === 'loaded' || library.row.status === 'pending')"
                  class="admin-link" @click="openPreview(library.row.url, item.name)">
                  预览组件<i class="fas fa-eye" aria-hidden="true" />
                </button>
              </li>
            </ul>
            <div v-else-if="library.components.length" class="empty-group">
              <span>此库的组件均已隐藏。</span>
              <button class="admin-link" @click="config.resetLib(library.key)">恢复显示</button>
            </div>
          </article>
          <p v-if="!libraries.length" class="admin-empty">{{ versionsLoading ? '正在读取菜单…' : '暂无可预览的组件。' }}</p>
        </section>

        <section class="server" aria-labelledby="server-heading">
          <div class="section-heading">
            <h2 id="server-heading">服务器菜单 <span>{{ serverMenus.length }}</span></h2>
            <RouterLink v-if="canManage && router.hasRoute('menu-config')" class="admin-link" to="/system/menu-config">
              管理菜单<i class="fas fa-arrow-right" aria-hidden="true" />
            </RouterLink>
          </div>
          <ul v-if="serverMenus.length">
            <li v-for="entry in serverMenus" :key="entry.item.path" class="entry">
              <div>
                <strong>{{ entry.item.title }}</strong>
                <small>{{ entry.module }} · {{ entry.component }} · {{ entry.status }}</small>
                <small class="route-path" :title="entry.item.path">{{ entry.item.path }}</small>
              </div>
              <RouterLink class="admin-link" :to="entry.item.path" :title="entry.item.path">
                打开菜单<i class="fas fa-arrow-right" aria-hidden="true" />
              </RouterLink>
            </li>
          </ul>
          <p v-else class="muted">当前{{ scope ? '组件库' : '账号' }}没有可见的 UMD 业务菜单。</p>
        </section>
      </div>
    </div>
    <UmdImportDialog v-if="preview" v-model="previewOpen" :source-url="preview.url"
      :component-name="preview.component" :versions="versions" :can-manage="false" :on-imported="loadVersions" />
  </div>
</template>

<style scoped src="./menu.css"></style>
