import { computed, reactive, ref } from 'vue';
import { defineStore } from 'pinia';
import { PAGE_HOST_RESIDENT_LIMIT, type HostedPageType, type PageDestroyReason } from '@/runtime/page-host/types';
import type { PageHostDiagnosticEvent } from '@/runtime/page-host/diagnostics';

export class RuntimeOperationError extends Error {}

type Source = 'host' | 'lab';
type Action = 'open' | 'refresh' | 'close';
type Manager = (key: string, action: Action) => Promise<boolean>;
interface PageInfo {
  source: Source;
  type: HostedPageType;
  title: string;
  path: string;
}
export interface RuntimeInstance extends PageInfo {
  id: string;
  active: boolean;
  status: 'loading' | 'ready' | 'error';
  createdAt: number;
  activatedAt: number;
  activations: number;
  cacheHits: number;
  resolveMs?: number;
  loadMs?: number;
  error?: string;
  dirty: boolean;
}
export interface RuntimeEvent extends Omit<PageInfo, 'type'> {
  id: number;
  at: number;
  instanceId?: string;
  type?: HostedPageType;
  kind: 'create' | 'activate' | 'deactivate' | 'ready' | 'cache-hit' | 'resolve' | 'error' | 'refresh' | 'destroy';
  durationMs?: number;
  detail?: string;
}
interface Sample { at: number; host: number; lab: number }

function safePath(path: string) {
  return /^\/(?!\/)/.test(path) ? path.split(/[?#]|%3f|%23/i, 1)[0] : '/';
}

function safeTitle(title: string, path: string) {
  return !title || /:\/\/|[?#=]|\bBearer\s/i.test(title) ? path : title.slice(0, 100);
}

/** 仅在当前会话收集。含 query 的宿主键、原始错误、远程地址和管理回调不进入 Pinia 状态或事件。 */
export const useRuntimeMonitor = defineStore('runtime-monitor', () => {
  const byKey = new Map<string, RuntimeInstance>();
  const managers = new Map<Source, { manage: Manager; reset?: () => void }>();
  const instances = ref<RuntimeInstance[]>([]);
  const events = ref<RuntimeEvent[]>([]);
  const history = ref<Sample[]>([]);
  const hostCount = computed(() => instances.value.filter(item => item.source === 'host').length);
  const labCount = computed(() => instances.value.length - hostCount.value);
  let nextId = 0;
  let nextEvent = 0;
  let busy = false;

  function record(info: Omit<RuntimeEvent, 'id' | 'at'>, at = Date.now()) {
    events.value.unshift({ ...info, id: ++nextEvent, at });
    if (events.value.length > 150) events.value.pop();
  }

  function log(item: RuntimeInstance, kind: RuntimeEvent['kind'], at = Date.now(), durationMs?: number, detail?: string) {
    const { id, source, path, title, type } = item;
    record({ instanceId: id, source, path, title, type, kind, durationMs, detail }, at);
  }

  function sample(at: number) {
    history.value.push({ at, host: hostCount.value, lab: labCount.value });
    if (history.value.length > 100) history.value.shift();
  }

  function create(key: string, info: PageInfo, now = Date.now()) {
    if (byKey.has(key)) return;
    const path = safePath(info.path);
    const item = reactive<RuntimeInstance>({
      id: 'instance-' + ++nextId, source: info.source, type: info.type, path,
      title: safeTitle(info.title, path), status: 'loading', createdAt: now, activatedAt: 0,
      activations: 0, active: false, cacheHits: 0, dirty: false,
    });
    byKey.set(key, item);
    instances.value.push(item);
    sample(now);
    log(item, 'create', now);
  }

  function update(key: string, dirty: boolean, title?: string) {
    const item = byKey.get(key);
    if (!item) return;
    item.dirty = dirty;
    if (title) item.title = safeTitle(title, item.path);
  }

  function setActive(key: string, active: boolean, now = Date.now()) {
    const item = byKey.get(key);
    if (!item || item.active === active) return;
    item.active = active;
    if (active) {
      item.activatedAt = now;
      item.activations++;
    }
    log(item, active ? 'activate' : 'deactivate', now);
    if (active && item.source === 'lab' && item.activations > 1) {
      item.cacheHits++;
      log(item, 'cache-hit', now);
    }
  }

  // 订阅具体一代实例，防止刷新前的迟到回调覆盖同键的新实例。
  function observeLoad(key: string) {
    const item = byKey.get(key);
    return (error?: '页面加载失败' | '组件渲染异常' | '组件未注册') => {
      if (!item || byKey.get(key) !== item) return;
      const state = error ? 'error' : 'ready';
      if (item.status === state) return;
      const at = Date.now();
      const elapsed = Math.max(0, at - item.createdAt);
      const duration = error && item.status === 'ready' ? undefined : elapsed;
      item.status = state;
      item.error = error;
      if (!error) item.loadMs = elapsed;
      log(item, state, at, duration, error);
    };
  }

  function umdFailed(routePath: string, title: string | undefined, durationMs: number) {
    const path = safePath(routePath);
    record({ kind: 'error', source: 'host', type: 'umd', path,
      title: safeTitle(title || '', path), durationMs, detail: 'UMD 脚本加载失败' });
  }

  function diagnostic(key: string, event: PageHostDiagnosticEvent, title?: string) {
    const { timestamp, durationMs, pageType, fallbackReason } = event;
    if (event.event === 'fallback') {
      const path = safePath(event.path);
      const detail = fallbackReason === 'empty-handler' ? '页面未配置处理程序'
        : fallbackReason === 'umd-not-registered' ? '组件未注册' : '页面解析失败';
      record({ kind: 'error', source: 'host', type: pageType, path,
        title: safeTitle(title || '', path), durationMs, detail }, timestamp);
      return;
    }
    const item = byKey.get(key);
    if (!item || event.event !== 'hosted') return;
    if (event.cacheHit) item.cacheHits++;
    else item.resolveMs = durationMs;
    log(item, event.cacheHit ? 'cache-hit' : 'resolve', timestamp, durationMs);
  }

  function destroy(key: string, reason: PageDestroyReason) {
    const item = byKey.get(key);
    if (!item) return;
    const at = Date.now();
    if (reason === 'refresh') log(item, 'refresh', at);
    const reasonLabel = { close: '关闭', refresh: '刷新', logout: '退出登录', lru: '缓存淘汰', replace: '替换' };
    log(item, 'destroy', at, undefined, reasonLabel[reason]);
    byKey.delete(key);
    instances.value.splice(instances.value.indexOf(item), 1);
    sample(at);
  }

  function clearHistory() {
    events.value = [];
    history.value = [];
    if (instances.value.length) sample(Date.now());
  }

  function reset() {
    managers.forEach(manager => manager.reset?.());
    byKey.clear();
    instances.value = [];
    clearHistory();
  }

  function register(source: Source, manage: Manager, reset?: () => void) {
    const manager = { manage, reset };
    managers.set(source, manager);
    if (source === 'host' && !history.value.length) sample(Date.now());
    return () => {
      if (managers.get(source) === manager) managers.delete(source);
    };
  }

  /** 调用方须先确认刷新、关闭操作；确认后按实例 ID 重新核验目标。 */
  async function manage(id: string, action: Action): Promise<boolean> {
    if (busy) return false;
    const target = Array.from(byKey).find(([, item]) => item.id === id);
    if (!target) return false;
    const manager = managers.get(target[1].source);
    if (!manager) return false;
    busy = true;
    try {
      return await manager.manage(target[0], action);
    } catch (error) {
      // 导航等底层错误可能含完整 URL，仅透传已知的操作提示。
      if (error instanceof RuntimeOperationError) throw error;
      throw new Error('页面操作未完成，请稍后重试。');
    } finally {
      busy = false;
    }
  }

  return {
    instances, events, history, hostCount, labCount, limit: PAGE_HOST_RESIDENT_LIMIT,
    manage, clearHistory,
    capture: { create, update, setActive, observeLoad, diagnostic, umdFailed, destroy, reset, register },
  };
});
