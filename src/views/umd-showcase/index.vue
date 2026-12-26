<script setup lang="ts">
  import { computed, getCurrentInstance, ref, watch, type VNode } from 'vue';
  import { useRoute, useRouter } from 'vue-router';
  import { useMenuStore } from '@/layouts/modules/global-menu/store';
  import {
    formatDuration,
    loadUmdOnDemand,
    remoteLibraries,
    showcaseTrace,
    umdRegistryVersion,
  } from '@/utils/remoteComponentLoader';
  import { demos, showcaseUrl } from '@/utils/umd/showcase';
  import { BRAND_NAME } from '@/utils/brand';
  import RuntimeTrace from './RuntimeTrace.vue';
  import { activateRow, vLegacyDemo } from './legacy-demo';
  import { downloadRows, statusText, workspaceRows, type WorkspaceRow } from './workspace';

  defineOptions({ name: 'UmdShowcasePage' });

  type DemoKey = typeof demos[number]['key'];
  type RemoteInstance = { invoke: (method: string, ...args: string[]) => unknown };
  interface EventRecord {
    id: number;
    name: string;
    detail: string;
    time: string;
  }

  const router = useRouter();
  const route = useRoute();
  const menuStore = useMenuStore();
  const app = getCurrentInstance()!.appContext.app;
  const activeDemo = ref<DemoKey>(resolveDemo(route.query.demo));
  const currentDemo = computed(() => demos.find(item => item.key === activeDemo.value)!);
  const componentRef = ref<RemoteInstance | null>(null);
  const pendingMounts = new WeakMap<VNode, number>();
  const mountTimes = ref<Partial<Record<DemoKey, number>>>({});
  const mountDuration = computed(() => mountTimes.value[activeDemo.value]);

  // KeepAlive may call the mounted hook again when restoring an existing VNode.
  // Count only paired hooks on a fresh mount of the remote component.
  function beforeDemoMount(vnode: VNode) {
    pendingMounts.set(vnode, performance.now());
  }

  function finishDemoMount(vnode: VNode) {
    const end = performance.now();
    const start = pendingMounts.get(vnode);
    if (start == null) return;
    pendingMounts.delete(vnode);
    const demo = demos.find(item => item.key === vnode.key);
    if (demo) mountTimes.value[demo.key] = end - start;
  }

  const hostMessage = ref('你好，这条消息来自工作台。');
  const feedback = ref('');
  const eventRecords = ref<EventRecord[]>([]);
  let sequence = 0;

  function resolveDemo(query: unknown): DemoKey {
    return demos.find(item => item.key === query)?.key ?? 'overview';
  }

  // The shell can restore the tab without a query. Keep its last example in that case.
  watch(() => [route.name, route.query.demo], ([name, demo]) => {
    if (name === 'umd-showcase' && demo != null) activeDemo.value = resolveDemo(demo);
  });
  watch(activeDemo, () => { feedback.value = ''; });

  function selectDemo(key: DemoKey) {
    if (activeDemo.value === key) return;
    void router.replace({ path: route.path, query: { ...route.query, demo: key }, hash: route.hash });
  }

  const theme = computed(() => menuStore.theme.darkMode ? 'dark' : 'light');
  const showcaseLibrary = computed(() =>
    remoteLibraries.value.find(library => library.url === showcaseTrace.value?.url)
  );
  const registeredDemoNames = computed(() => {
    void umdRegistryVersion.value;
    return demos.filter(demo => app.component(demo.component)).map(demo => demo.component);
  });
  const isCurrentRegistered = computed(() => registeredDemoNames.value.includes(currentDemo.value.component));
  const loading = computed(() => showcaseTrace.value?.status === 'loading');
  const loadError = computed(() => {
    if (loading.value) return '';
    if (showcaseTrace.value?.status === 'error') return showcaseTrace.value.error || '示例加载失败';
    return isCurrentRegistered.value ? '' : '未找到组件 ' + currentDemo.value.component;
  });
  const statusLabel = computed(() => loading.value ? '加载中' : loadError.value ? '加载失败' : '加载成功');

  const componentProps = computed(() => {
    const hostName = BRAND_NAME;
    switch (activeDemo.value) {
      case 'workspace':
        return { theme: theme.value, title: '模块清单', rows: workspaceRows };
      case 'interaction':
        return { theme: theme.value, hostName, initialCount: 2 };
      default:
        return {
          theme: theme.value,
          hostName,
          version: showcaseLibrary.value?.manifest?.version,
          registeredCount: showcaseLibrary.value?.registeredCount,
        };
    }
  });

  async function reload() {
    if (loading.value) return;
    feedback.value = '';
    const url = showcaseTrace.value?.url ?? showcaseUrl;
    try {
      await loadUmdOnDemand(app, url, true);
    } catch {
      // The loading trace exposes the failed stage and diagnostic to the retry panel.
    }
  }

  function recordEvent(name: string, payload: unknown, message: string) {
    feedback.value = message;
    eventRecords.value.unshift({
      id: ++sequence,
      name,
      detail: typeof payload === 'string' ? payload : JSON.stringify(payload),
      time: new Date().toLocaleTimeString('zh-CN', { hour12: false }),
    });
    eventRecords.value.length = Math.min(eventRecords.value.length, 8);
  }

  function handleNavigate(path: string) {
    recordEvent('remote:navigate', path, '正在打开模块管理');
    void router.push(path);
  }

  function handleExport(rows: WorkspaceRow[]) {
    if (!rows.length) return;
    try {
      downloadRows(rows);
      recordEvent('remote:export', rows.map(row => row.id), '已导出 ' + rows.length + ' 条模块记录');
    } catch (error) {
      recordEvent('host:export:error', String(error), '无法下载 CSV，请检查浏览器下载设置。');
    }
  }

  function handleSelection(row: WorkspaceRow) {
    const detail = [row.module, row.type, 'v' + row.version, statusText[row.status] ?? row.status].join(' · ');
    recordEvent('remote:row-select', row, '已选择 ' + detail);
  }

  function invokeExposedMethod() {
    if (!componentRef.value) return;
    const sending = activeDemo.value === 'interaction';
    const [method, message] = {
      overview: ['resetComponent', '已重置远程组件的演示进度，保留本次加载计时'],
      interaction: ['receiveHostMessage', '组件已收到宿主消息'],
      workspace: ['resetFilters', '已重置筛选条件和选中行'],
    }[activeDemo.value];
    const args = sending ? [hostMessage.value.trim()] : [];
    if (sending && !args[0]) return;
    try {
      const result = componentRef.value.invoke(method, ...args);
      recordEvent('host:invoke:' + method, { args, result }, message);
    } catch (error) {
      recordEvent('host:invoke:error', String(error), '组件调用失败，请在运行概览中重新加载。');
    }
  }
</script>

<template>
  <div class="showcase-page" :class="{ 'showcase-dark': theme === 'dark' }">
    <header class="heading">
      <div>
        <h1>UMD 运行示例</h1>
        <p>查看远程组件的加载过程，试试双向通信和数据导出。</p>
      </div>
      <div class="summary" role="status">
        <span>已注册示例 <strong>{{ registeredDemoNames.length }} / {{ demos.length }}</strong></span>
        <span>版本 <strong>{{ showcaseLibrary?.manifest?.version || '—' }}</strong></span>
        <span
          v-if="!loading && !loadError && mountDuration != null"
          class="mount-duration"
          :title="currentDemo.title + '的首次挂载耗时，切回缓存时保留原值。'"
        >当前示例首次挂载 <strong>{{ formatDuration(mountDuration) }}</strong></span>
        <span class="status" :class="showcaseTrace?.status">{{ statusLabel }}</span>
      </div>
    </header>

    <div class="toolbar">
      <div class="demo-nav" role="group" aria-label="示例页面">
        <button
          v-for="demo in demos"
          :key="demo.key"
          class="demo-nav-item"
          :aria-pressed="activeDemo === demo.key"
          @click="selectDemo(demo.key)"
        >
          <i :class="demo.icon" aria-hidden="true" />{{ demo.title }}
        </button>
      </div>
      <button
        v-if="activeDemo === 'overview' && !loadError"
        class="invoke-btn"
        :disabled="loading"
        @click="reload"
      >
        <i class="fas fa-rotate-right" aria-hidden="true" />
        {{ loading ? '正在加载…' : '重新加载示例' }}
      </button>
      <form
        v-else-if="activeDemo === 'interaction' && !loadError"
        class="send-message"
        @submit.prevent="invokeExposedMethod"
      >
        <input v-model="hostMessage" aria-label="宿主消息" placeholder="输入宿主消息" maxlength="200" />
        <button class="invoke-btn" :disabled="loading || !hostMessage.trim()">
          <i class="fas fa-paper-plane" aria-hidden="true" />发送给组件
        </button>
      </form>
      <button v-else-if="!loadError" class="invoke-btn" :disabled="loading" @click="invokeExposedMethod">
        <i class="fas fa-rotate-left" aria-hidden="true" />重置筛选
      </button>
    </div>

    <section
      v-legacy-demo
      class="demo-view"
      :class="activeDemo"
      :aria-label="currentDemo.title"
      :aria-busy="loading"
      @keydown="activateRow"
    >
      <RuntimeTrace
        v-if="activeDemo === 'overview'"
        :names="registeredDemoNames"
        :can-reset="!loading && !loadError && !!componentRef"
        @reset="invokeExposedMethod"
      />
      <div v-if="loading && activeDemo !== 'overview'" class="notice" role="status">
        正在加载示例组件…
      </div>
      <div v-else-if="loadError" class="notice" role="alert">
        <h2>示例加载失败</h2>
        <p>{{ loadError }}</p>
        <button class="invoke-btn" @click="reload">重试加载</button>
      </div>
      <KeepAlive :max="demos.length">
        <component
          :is="currentDemo.component"
          v-if="!loading && !loadError && isCurrentRegistered"
          :key="currentDemo.key"
          ref="componentRef"
          v-bind="componentProps"
          @vue:before-mount="beforeDemoMount"
          @vue:mounted="finishDemoMount"
          @action="recordEvent('remote:action', $event, '宿主已收到远程组件的运行检查事件')"
          @count-change="recordEvent('remote:count-change', $event, '宿主已收到计数 ' + $event)"
          @host-message="recordEvent('remote:host-message', $event, '宿主已收到消息「' + $event.message + '」')"
          @navigate="handleNavigate"
          @row-select="handleSelection"
          @filter-change="recordEvent('remote:filter-change', $event, '')"
          @export="handleExport"
        />
      </KeepAlive>
      <output v-if="feedback" class="result">{{ feedback }}</output>
    </section>

    <details class="events">
      <summary>宿主通信记录 <span>（最近 {{ eventRecords.length }} 条）</span></summary>
      <p v-if="!eventRecords.length">试试向宿主发送事件，查看实际传递的参数。</p>
      <ol v-else>
        <li v-for="event in eventRecords" :key="event.id" class="event-row">
          <time>{{ event.time }}</time>
          <code>{{ event.name }}</code>
          <span>{{ event.detail }}</span>
        </li>
      </ol>
    </details>
  </div>
</template>

<style scoped>
  .showcase-page {
    --accent: var(--color-primary, #002fa7);
    --tint: color-mix(in srgb, var(--accent) 6%, var(--hub-paper));
    --control: color-mix(in srgb, var(--hub-muted) 36%, var(--hub-paper));
    --error: #ab252e;
    --pad: 22px;
    container-type: inline-size;
    color: var(--hub-ink);
    font-size: 14px;
    font-variant-numeric: tabular-nums;
    line-height: 1.6;
    overflow-wrap: anywhere;
  }
  .showcase-dark { --accent: var(--hub-accent); --error: #ffa9a9; color-scheme: dark; }
  .heading, .summary, .toolbar, .demo-nav, .invoke-btn, .demo-nav-item {
    display: flex;
    align-items: center;
  }
  .heading, .toolbar { flex-wrap: wrap; justify-content: space-between; gap: 12px 20px; }
  .heading h1 { font-size: 26px; font-weight: 650; line-height: 1.35; }
  .heading h1 + p { margin-top: 6px; }
  .heading p, .summary, .event-row time, .notice p { color: var(--hub-muted); }
  h2 { font-size: 17px; font-weight: 600; }
  .summary { flex-wrap: wrap; gap: 4px 20px; font-size: 13px; }
  .summary strong { margin-left: 4px; color: var(--hub-ink); font-weight: 600; }
  .status::before {
    display: inline-block;
    content: "";
    width: 7px;
    height: 7px;
    margin-right: 6px;
    border-radius: 50%;
    background: currentColor;
    vertical-align: 1px;
  }
  .success, .demo-nav-item[aria-pressed="true"], .demo-nav-item:hover { color: var(--accent); }
  .error, .notice[role="alert"] h2 { color: var(--error); }
  .toolbar { margin: 18px 0 16px; }
  .demo-nav { gap: 24px; }
  .demo-nav-item {
    min-height: 44px;
    gap: 8px;
    font-weight: 500;
    color: var(--hub-muted);
    border-bottom: 2px solid transparent;
  }
  .demo-nav-item[aria-pressed="true"] { border-color: currentColor; font-weight: 600; }
  .invoke-btn {
    min-height: 36px;
    padding: 0 12px;
    gap: 6px;
    justify-content: center;
    border-radius: 8px;
    border: 1px solid var(--control);
  }
  .invoke-btn i { color: var(--accent); font-size: 12px; }
  .invoke-btn:hover:enabled { color: var(--accent); border-color: currentColor; }
  .invoke-btn:disabled { opacity: .55; cursor: not-allowed; }
  .showcase-page :deep(:is(button,input,select):focus-visible) {
    outline: 2px solid var(--accent);
    outline-offset: 2px;
  }
  .showcase-page :deep(button:active) { opacity: .8; }
  .result { display: block; padding-top: 14px; color: var(--accent); }
  .result, code, .event-row time { font-size: 13px; }
  .demo-view { padding: var(--pad); border: 1px solid var(--hub-border); border-radius: 14px; }
  .notice { display: grid; align-content: center; gap: 6px; min-height: 160px; text-align: center; }
  .events { margin-top: 12px; }
  .events summary { width: fit-content; cursor: pointer; padding-block: 10px; font-weight: 550; }
  .events summary span, .events p { font-size: 13px; color: var(--hub-muted); }
  .event-row {
    display: grid;
    grid-template-columns: 80px minmax(220px, 25%) minmax(0, 1fr);
    gap: 4px 16px;
    align-items: baseline;
    padding-block: 12px;
    border-top: 1px solid var(--hub-border);
  }
  .event-row code { color: var(--accent); }
  .send-message { display: flex; gap: 8px; }
  .send-message input {
    min-width: 0;
    width: 230px;
    padding: 6px 10px;
    border-radius: 8px;
    border: 1px solid var(--control);
    background: var(--hub-paper);
    color: var(--hub-ink);
  }
  .send-message button { flex-shrink: 0; }
  .notice .invoke-btn { justify-self: center; margin-top: 10px; }
  @container (max-width: 750px) {
    .event-row { grid-template-columns: 1fr auto; }
    .event-row time { grid-column: 2; grid-row: 1; }
    .event-row span { grid-column: 1 / -1; }
  }
  @container (max-width: 620px) {
    .heading { gap: 8px; }
    .heading h1 { font-size: 22px; }
    .summary { gap: 4px 12px; font-size: 12px; }
    .mount-duration { order: 1; flex-basis: 100%; }
    .toolbar { gap: 10px; margin-top: 10px; }
    .demo-nav { width: 100%; justify-content: space-between; gap: 8px; }
    .demo-nav-item { gap: 5px; }
    .invoke-btn { min-height: 44px; }
    .toolbar > .invoke-btn, .send-message { width: 100%; }
    .send-message input { flex: 1; }
    .demo-view { --pad: 14px; }
  }
  @container (max-width: 340px) {
    .demo-nav-item i { display: none; }
    .send-message { flex-direction: column; }
    .send-message input { width: 100%; min-height: 44px; }
  }
</style>

<style scoped src="./legacy-demo.css"></style>
