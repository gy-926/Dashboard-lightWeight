<script setup lang="ts">
  import { computed, nextTick, onBeforeUnmount, onDeactivated, ref, watch } from 'vue';
  import { onBeforeRouteLeave, onBeforeRouteUpdate } from 'vue-router';
  import { useMenuStore } from '@/layouts/modules/global-menu/store';
  import type { FunctionItem } from '@/composables/permission-admin/types';
  import { resolveFunctionPageType } from '@/runtime/page-host/function-access';
  import { sourceNames } from './features';
  import { useFeatureDraft, type FeatureAdmin, type Section } from './useFeatureDraft';
  import FeatureConfirm from './FeatureConfirm.vue';

  const props = defineProps<{ admin: FeatureAdmin }>();
  const emit = defineEmits<{ saved: [message: string] }>();
  const {
    form, editingKvid, isModalOpen, isSaving, permissionError, departmentTree,
    renderTypeLabel, parametersText, parametersError, closeModal,
  } = props.admin;
  const {
    begin, save, prettify, ordinary, departmentIds, dirty, formChanged, accessChanged,
    canGrant, failure, accessOnly,
  } = useFeatureDraft(props.admin);
  const menu = useMenuStore();
  const drawer = ref<HTMLDialogElement>();
  const discard = ref<InstanceType<typeof FeatureConfirm>>();
  const content = ref<HTMLElement>();
  const jsonInput = ref<HTMLTextAreaElement>();
  const sections = { basic: '基本信息', runtime: '运行配置', access: '访问权限' };
  const current = ref<Section>('basic');
  const search = ref('');
  const departmentRows = computed(() => {
    const query = search.value.trim().toLowerCase();
    return departmentTree.value.filter(item =>
      !query || [item.name, item.code, item.full_name].some(value => value?.toLowerCase().includes(query))
    );
  });
  const enabledDepartments = computed(() =>
    departmentTree.value.filter(item => item.is_active && departmentIds.value.includes(item.id)).length
  );
  const detectedType = computed(() => resolveFunctionPageType(form.value.handler.trim()));
  const editorTitle = computed(() => accessOnly.value ? '设置授权' : editingKvid.value ? '编辑功能' : '新增功能');
  const subtitle = computed(() => accessOnly.value ? form.value.title || form.value.handler : editingKvid.value || '');
  const onlyGrants = computed(() => !!editingKvid.value && !formChanged.value && (accessOnly.value || accessChanged.value));

  function goTo(section: Section) {
    const el = content.value?.querySelector<HTMLElement>('[data-section="' + section + '"]');
    if (!el || !content.value) return;
    content.value.scrollTop = Math.max(0, el.offsetTop - 12);
    current.value = section;
  }

  function trackScroll() {
    const el = content.value;
    if (!el) return;
    if (el.scrollTop > 0 && el.scrollTop + el.clientHeight >= el.scrollHeight - 2) {
      current.value = 'access';
      return;
    }
    for (const section of el.querySelectorAll<HTMLElement>('[data-section]')) {
      if (section.offsetTop <= el.scrollTop + 32) current.value = section.dataset.section as Section;
    }
  }

  async function open(item?: FunctionItem, section: Section = 'basic') {
    if (isSaving.value || isModalOpen.value) return;
    search.value = '';
    await begin(item, section);
    drawer.value?.showModal();
    goTo(section);
    if (section === 'access') {
      content.value?.querySelector<HTMLElement>('[data-section="access"] h3')?.focus({ preventScroll: true });
    }
  }
  defineExpose({ open });

  async function submit() {
    const message = !editingKvid.value ? '已新增功能。' : onlyGrants.value ? '已保存功能授权。' : '已保存功能。';
    const result = await save();
    if (result === 'busy') return;
    if (result === 'saved') {
      drawer.value?.close();
      emit('saved', message);
      return;
    }
    await nextTick();
    if (parametersError.value) jsonInput.value?.focus();
    else goTo(result);
  }

  function formatJson() {
    if (!prettify()) jsonInput.value?.focus();
  }

  function release() {
    drawer.value?.close();
    closeModal();
  }

  async function requestClose() {
    if (isSaving.value) return false;
    if (dirty.value && !await discard.value?.ask(
      '放弃未保存的修改？', '关闭后，本次尚未保存的功能信息或授权修改将丢失。', '放弃修改'
    )) return false;
    release();
    return true;
  }

  function warnUnload(event: BeforeUnloadEvent) {
    event.preventDefault();
    event.returnValue = true;
  }
  const tabPath = '/system/feature-list';
  watch(dirty, changed => {
    menu.setTabDirty(tabPath, changed);
    if (changed) window.addEventListener('beforeunload', warnUnload);
    else window.removeEventListener('beforeunload', warnUnload);
  });
  onBeforeRouteLeave(to => {
    if (!isModalOpen.value || to.name === 'login') return true;
    return requestClose();
  });
  onBeforeRouteUpdate((to, from) => {
    if (isModalOpen.value && to.query.feature !== from.query.feature) return requestClose();
    return true;
  });
  onDeactivated(release);
  onBeforeUnmount(() => {
    window.removeEventListener('beforeunload', warnUnload);
    menu.setTabDirty(tabPath, false);
  });
</script>

<template>
  <dialog ref="drawer" class="feature-drawer" aria-labelledby="feature-editor-title"
    @cancel.prevent="requestClose" @click.self="requestClose">
    <form v-if="isModalOpen" :class="{ 'access-only': accessOnly }" novalidate @submit.prevent="submit">
      <header>
        <div>
          <h2 id="feature-editor-title">{{ editorTitle }}</h2>
          <p v-if="subtitle" class="identifier" :title="subtitle">{{ subtitle }}</p>
        </div>
        <button type="button" class="admin-icon" aria-label="关闭功能编辑" :disabled="isSaving" @click="requestClose">
          <i class="fas fa-xmark" aria-hidden="true" />
        </button>
      </header>
      <nav v-if="!accessOnly" aria-label="功能配置分区">
        <button v-for="(name, key) in sections" :key="key" type="button"
          :aria-current="current === key ? 'location' : undefined" @click="goTo(key)">{{ name }}</button>
      </nav>
      <div ref="content" class="editor-scroll" @scroll.passive="trackScroll">
        <fieldset :disabled="isSaving">
          <section v-if="!accessOnly" data-section="basic">
            <h3>基本信息</h3>
            <div class="fields">
              <label class="wide">
                <span>功能名称 <b>*</b></span>
                <input v-model="form.title" autofocus required placeholder="请输入功能名称" class="admin-control" />
              </label>
              <label>
                <span>图标</span>
                <span class="icon-field">
                  <i :class="form.icon || 'fas fa-puzzle-piece'" aria-hidden="true" />
                  <input v-model="form.icon" class="admin-control" placeholder="fas fa-star" />
                </span>
              </label>
              <label>
                <span>排序</span>
                <input v-model.number="form.sort_order" type="number" min="0" step="1" class="admin-control" />
              </label>
              <label class="wide">
                <span>备注</span>
                <input v-model="form.remark" placeholder="补充说明或兼容旧字段" class="admin-control" />
              </label>
              <label class="check wide">
                <input v-model="form.is_active" type="checkbox" />启用功能
              </label>
            </div>
          </section>

          <section v-if="!accessOnly" data-section="runtime">
            <h3>运行配置</h3>
            <div class="fields">
              <label>
                <span>渲染类型</span>
                <select v-model="form.render_type" class="admin-control">
                  <option v-for="(name, key) in renderTypeLabel" :key="key" :value="key">{{ name }}</option>
                </select>
              </label>
              <label>
                <span>来源类型</span>
                <select v-model="form.source_type" class="admin-control">
                  <option v-for="(name, key) in sourceNames" :key="key" :value="key">{{ name }}</option>
                </select>
              </label>
              <label class="wide">
                <span>运行入口（Handler） <b>*</b></span>
                <input v-model="form.handler" required class="admin-control code"
                  placeholder="<MyUmdComponent> / /path/to/page.vue / https://example.com" />
                <small v-if="form.handler.trim() && detectedType !== form.render_type">
                  宿主根据入口识别为 {{ renderTypeLabel[detectedType] }}，请核对渲染类型。
                </small>
              </label>
              <label>
                <span>来源模块</span>
                <input v-model="form.source_module" class="admin-control" placeholder="模块标识" />
              </label>
              <label>
                <span>组件名</span>
                <input v-model="form.source_component" class="admin-control code" placeholder="如 SmartStandardLibrary" />
              </label>
              <label class="wide">
                <span>来源地址</span>
                <input v-model="form.source_url" class="admin-control code" placeholder="UMD 类型建议填写可访问脚本地址" />
              </label>
              <div class="wide parameters">
                <div>
                  <label for="feature-parameters">扩展参数（JSON）</label>
                  <button type="button" class="admin-link" @click="formatJson">格式化 JSON</button>
                </div>
                <textarea id="feature-parameters" ref="jsonInput" v-model="parametersText" rows="5"
                  class="admin-control code" spellcheck="false" :aria-invalid="!!parametersError"
                  aria-describedby="parameter-help" />
                <p v-if="parametersError" id="parameter-help" class="invalid" role="alert">{{ parametersError }}</p>
                <small v-else id="parameter-help">使用 JSON 对象。留空将保存为空对象。</small>
              </div>
            </div>
          </section>

          <section data-section="access">
            <h3 tabindex="-1" :class="{ 'sr-only': accessOnly }">访问权限</h3>
            <p class="explanation">普通用户须同时获得功能和部门授权。启用中的子部门继承上级授权，管理员无需授权。</p>
            <p v-if="!canGrant" class="admin-notice error">
              {{ permissionError ? '权限配置读取失败，暂时无法修改授权。' : '未找到启用的普通用户角色，暂时无法修改授权。' }}
            </p>
            <template v-else>
              <label class="check">
                <input v-model="ordinary" type="checkbox" />允许普通用户访问
              </label>
              <div class="department-heading">
                <strong>授权部门</strong>
                <small>已选 {{ departmentIds.length }} 个 · 启用中 {{ enabledDepartments }} 个</small>
              </div>
              <p v-if="!departmentTree.length" class="explanation">暂无组织部门，请先到“组织机构”创建。</p>
              <template v-else>
                <input v-model="search" type="search" aria-label="查找授权部门" class="admin-control"
                  placeholder="搜索部门名称或编码" />
                <div class="departments">
                  <label v-for="department in departmentRows" :key="department.id" class="check"
                    :style="{ paddingInlineStart: Math.min(department.depth, 6) * 16 + 10 + 'px' }">
                    <input v-model="departmentIds" type="checkbox" :value="department.id" />
                    <span>{{ department.name }}<small v-if="!department.is_active">（已停用）</small></span>
                  </label>
                  <p v-if="!departmentRows.length" class="no-departments">没有匹配的部门。</p>
                </div>
              </template>
              <p class="access-summary">
                <template v-if="!form.is_active">功能已停用，授权将在功能启用后生效。</template>
                <template v-else-if="!ordinary">未勾选普通用户，即使选择了部门也无法访问。</template>
                <template v-else-if="!enabledDepartments">请至少选择一个启用中的部门，普通用户才能访问。</template>
                <template v-else>普通用户可通过 {{ enabledDepartments }} 个已启用部门及其有效下级部门获得访问权限。</template>
              </p>
            </template>
          </section>
        </fieldset>
      </div>
      <div v-if="failure" class="admin-notice error" role="alert">{{ failure }}</div>
      <footer>
        <span v-if="dirty" class="dirty">未保存</span>
        <button type="button" class="admin-btn" :disabled="isSaving" @click="requestClose">取消</button>
        <button type="submit" class="admin-btn primary" :disabled="isSaving || !dirty">
          {{ isSaving ? '保存中…' : onlyGrants ? '保存授权' : '保存' }}
        </button>
      </footer>
    </form>
  </dialog>
  <FeatureConfirm ref="discard" />
</template>

<style scoped src="./feature-drawer.css"></style>
