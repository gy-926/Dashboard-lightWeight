import { UmdLoadError } from '@/utils/umd/loader';
import { computed, ref } from 'vue';
import { defineStore } from 'pinia';
import { createPageInstanceKey } from './identity';
import type { PageDescriptor, PageDestroyReason, PageIdentityQuery } from './types';
import { resolveFunctionAccessPayload, type FunctionAccessPayload } from './function-access';
import { destroyHostedPageLifecycle, setHostedPageLifecycleActive } from './lifecycle';
import { pageHostDiagnostics, type PageHostDiagnosticInput } from './diagnostics';
import { useRuntimeMonitor } from '@/store/modules/runtime-monitor';
import { PAGE_HOST_RESIDENT_LIMIT } from './types';

export { PAGE_HOST_RESIDENT_LIMIT };

class PageHostCapacityError extends Error {}

export interface PageHostPilotRoute {
  path: string;
  /** 保留原始导航地址，不进入描述符、实例键或监控事件。 */
  fullPath?: string;
  name?: string | symbol | null;
  title?: string;
  kvid?: string;
  query?: PageIdentityQuery;
  /** 路由层已经从菜单数据解析出的 Handler；空字符串也是一个有效结果。 */
  handler?: string;
  /** 为 true 时禁止再回退请求旧的 Function Access 接口。 */
  handlerResolved?: boolean;
  /** UMD Handler 对应的本地脚本地址，来自功能记录 source_url。 */
  scriptPath?: string;
}

export interface HostedPilotPageRecord {
  instanceKey: string;
  descriptor: PageDescriptor;
  src: string;
  componentTag?: string;
  scriptPath?: string;
  active: boolean;
  createdAt: number;
  activatedAt: number;
}

export interface PageHostBounds {
  top: number;
  left: number;
  width: number;
  height: number;
}

export type UmdRegistrationBridge = (
  componentName: string,
  scriptPath?: string
) => Promise<boolean>;

export const usePageHostPilotStore = defineStore('page-host-pilot', () => {
  const { capture } = useRuntimeMonitor();
  const pages = ref<Map<string, HostedPilotPageRecord>>(new Map());
  // 以实际驻留对象为键，关闭后重建的同名实例不继承旧 URL。
  const navigationPaths = new WeakMap<HostedPilotPageRecord, string>();
  const activeInstanceKey = ref<string | null>(null);
  const blockedPath = ref<string | null>(null);
  const capacityWarning = ref(false);
  const claimedPath = ref<string | null>(null);
  // 销毁与路由跳转之间继续预留路径，避免旧渲染链路重新挂载页面。
  const retiringPath = ref<string | null>(null);
  const resolvingPath = ref<string | null>(null);
  const resolvingInstanceKey = ref<string | null>(null);
  const bounds = ref<PageHostBounds>({ top: 0, left: 0, width: 0, height: 0 });
  let resolveGeneration = 0;
  let umdRegistrationBridge: UmdRegistrationBridge | null = null;
  let currentRouteResolution: { path: string; promise: Promise<boolean> } | null = null;

  const loadError = ref<{ path: string; message: string } | null>(null);

  const allPages = computed(() => Array.from(pages.value.values()));

  function createDescriptorBase(route: PageHostPilotRoute): PageDescriptor {
    return {
      tabKey: String(route.name || route.path),
      path: route.path,
      type: 'webview',
      url: '',
      kvid: route.kvid,
      query: route.query,
    };
  }

  function canHostRoute(route: PageHostPilotRoute): boolean {
    const key = createPageInstanceKey(createDescriptorBase(route));
    if (pages.value.has(key) || resolvingInstanceKey.value === key) return true;
    const pending = resolvingInstanceKey.value && !pages.value.has(resolvingInstanceKey.value) ? 1 : 0;
    return pages.value.size + pending < PAGE_HOST_RESIDENT_LIMIT;
  }

  function showCapacityWarning(): void {
    capacityWarning.value = true;
  }

  function dismissCapacityWarning(): void {
    capacityWarning.value = false;
  }

  function blockAtCapacity(route: PageHostPilotRoute): void {
    blockedPath.value = route.path;
    showCapacityWarning();
  }

  /** 在异步解析开始前同步预留实例身份，避免旧链路与 PageHost 同时渲染。 */
  function prepareRoute(route: PageHostPilotRoute, eligible: boolean): boolean {
    loadError.value = null;
    if (eligible && !canHostRoute(route)) {
      blockAtCapacity(route);
      return false;
    }
    blockedPath.value = null;
    retiringPath.value = null;
    if (!eligible) {
      resolvingPath.value = null;
      resolvingInstanceKey.value = null;
      deactivateAll();
      return true;
    }

    const instanceKey = createPageInstanceKey(createDescriptorBase(route));
    const existing = pages.value.get(instanceKey);
    if (existing) {
      resolvingPath.value = null;
      resolvingInstanceKey.value = null;
      activate(instanceKey, route);
      return true;
    }

    deactivateAll();
    resolvingPath.value = route.path;
    resolvingInstanceKey.value = instanceKey;
    return true;
  }

  function deactivateAll(): void {
    pages.value.forEach(page => {
      page.active = false;
      capture.setActive(page.instanceKey, false);
      setHostedPageLifecycleActive(page.instanceKey, false);
    });
    activeInstanceKey.value = null;
    claimedPath.value = null;
  }

  function getNavigationPath(instanceKey: string): string | undefined {
    const page = pages.value.get(instanceKey);
    return page && navigationPaths.get(page);
  }

  function activate(
    instanceKey: string,
    { path, fullPath }: Pick<PageHostPilotRoute, 'path' | 'fullPath'>,
    now = Date.now()
  ): void {
    pages.value.forEach((page, key) => {
      page.active = key === instanceKey;
      capture.setActive(key, page.active, now);
      setHostedPageLifecycleActive(key, key === instanceKey);
    });
    const page = pages.value.get(instanceKey);
    if (!page) return;
    if (fullPath) navigationPaths.set(page, fullPath);
    page.activatedAt = now;
    activeInstanceKey.value = instanceKey;
    claimedPath.value = path;
  }

  function hostResolvedPage(
    descriptor: PageDescriptor,
    src: string,
    now = Date.now(),
    details: Pick<HostedPilotPageRecord, 'componentTag' | 'scriptPath'> & Pick<PageHostPilotRoute, 'title' | 'fullPath'> = {}
  ): string {
    const instanceKey = createPageInstanceKey(descriptor);
    const existing = pages.value.get(instanceKey);
    if (!existing && pages.value.size >= PAGE_HOST_RESIDENT_LIMIT) {
      showCapacityWarning();
      throw new PageHostCapacityError('PageHost resident limit reached');
    }

    pages.value.set(instanceKey, {
      instanceKey,
      descriptor: { ...descriptor, url: src },
      src,
      componentTag: details.componentTag,
      scriptPath: details.scriptPath,
      active: true,
      createdAt: existing?.createdAt ?? now,
      activatedAt: now,
    });
    capture.create(instanceKey, {
      source: 'host', type: descriptor.type, path: descriptor.path, title: details.title || descriptor.path,
    }, now);
    activate(instanceKey, { path: descriptor.path, fullPath: details.fullPath }, now);
    return instanceKey;
  }

  function diagnosticBase(route: PageHostPilotRoute) {
    return {
      path: route.path,
      kvid: route.kvid,
    };
  }

  function setUmdRegistrationBridge(bridge: UmdRegistrationBridge): void {
    umdRegistrationBridge = bridge;
  }

  async function ensureUmdRegistered(componentName: string, scriptPath?: string): Promise<boolean> {
    if (!umdRegistrationBridge) return false;
    return umdRegistrationBridge(componentName, scriptPath);
  }

  async function resolveRouteRequest(route: PageHostPilotRoute): Promise<boolean> {
    const generation = ++resolveGeneration;
    const descriptorBase = createDescriptorBase(route);
    const requestedInstanceKey = createPageInstanceKey(descriptorBase);
    const startedAt = Date.now();
    function record(input: PageHostDiagnosticInput) {
      capture.diagnostic(requestedInstanceKey, pageHostDiagnostics.record(input), route.title);
    }
    try {
      const [{ getGlobalConfig }, { shouldPilotPageHostKvid }] = await Promise.all([
        import('@/router/routes'),
        import('./pilot-config'),
      ]);
      if (generation !== resolveGeneration) return false;
      const config = getGlobalConfig();

      if (!shouldPilotPageHostKvid(config, route.kvid)) {
        deactivateAll();
        return false;
      }

      if (!canHostRoute(route)) {
        blockAtCapacity(route);
        return false;
      }

      record({
        ...diagnosticBase(route),
        event: 'resolve-start',
        timestamp: startedAt,
      });

      const existing = pages.value.get(requestedInstanceKey);
      if (existing) {
        activate(requestedInstanceKey, route);
        record({
          ...diagnosticBase(route),
          event: 'hosted',
          pageType: existing.descriptor.type,
          durationMs: Date.now() - startedAt,
          cacheHit: true,
        });
        return true;
      }

      let accessPayload: FunctionAccessPayload;
      if (route.handlerResolved) {
        accessPayload = {
          Results: [{ Handler: route.handler || '', Remark: route.scriptPath || '' }],
        };
      } else {
        const { kivii } = await import('@kivii.com/bridge');
        const response = await kivii.request.get<any>(
          `/Restful/Kivii.Basic.Entities.Function/Access.json?MenuKvids=${route.kvid}`
        );
        accessPayload = response.data;
      }
      if (generation !== resolveGeneration) {
        record({
          ...diagnosticBase(route),
          event: 'cancelled',
          durationMs: Date.now() - startedAt,
        });
        return false;
      }

      const resolved = resolveFunctionAccessPayload(accessPayload, config, window.location.origin);
      if (!resolved) {
        record({
          ...diagnosticBase(route),
          event: 'fallback',
          durationMs: Date.now() - startedAt,
          fallbackReason: 'empty-handler',
        });
        deactivateAll();
        return false;
      }
      const src = resolved.url;
      const descriptor = { ...descriptorBase, url: src };

      if (resolved.type === 'umd') {
        const registered = await ensureUmdRegistered(src, resolved.scriptPath);
        if (generation !== resolveGeneration) {
          record({
            ...diagnosticBase(route),
            event: 'cancelled',
            pageType: resolved.type,
            durationMs: Date.now() - startedAt,
          });
          return false;
        }
        if (!registered) {
          record({
            ...diagnosticBase(route),
            event: 'fallback',
            pageType: resolved.type,
            durationMs: Date.now() - startedAt,
            fallbackReason: 'umd-not-registered',
          });
          deactivateAll();
          return false;
        }
        hostResolvedPage({ ...descriptor, type: resolved.type }, src, Date.now(), {
          title: route.title,
          fullPath: route.fullPath,
          componentTag: resolved.componentTag,
          scriptPath: resolved.scriptPath,
        });
        record({
          ...diagnosticBase(route),
          event: 'hosted',
          pageType: resolved.type,
          durationMs: Date.now() - startedAt,
          cacheHit: false,
        });
        return true;
      }

      hostResolvedPage({ ...descriptor, type: resolved.type }, src, Date.now(), {
        title: route.title,
        fullPath: route.fullPath,
      });
      record({
        ...diagnosticBase(route),
        event: 'hosted',
        pageType: resolved.type,
        durationMs: Date.now() - startedAt,
        cacheHit: false,
      });
      return true;
    } catch (error) {
      if (generation === resolveGeneration) {
        if (error instanceof PageHostCapacityError) {
          blockAtCapacity(route);
          return false;
        }
        if (error instanceof UmdLoadError) {
          capture.umdFailed(route.path, route.title, Date.now() - startedAt);
          deactivateAll();
          blockedPath.value = route.path;
          loadError.value = { path: route.path, message: error.message };
          return false;
        }
        record({
          ...diagnosticBase(route),
          event: 'fallback',
          durationMs: Date.now() - startedAt,
          fallbackReason: 'request-error',
        });
        console.warn('[PageHostPilot] 动态页面解析失败，继续使用旧页面链路:', error);
        deactivateAll();
      }
      return false;
    } finally {
      if (generation === resolveGeneration && resolvingInstanceKey.value === requestedInstanceKey) {
        resolvingPath.value = null;
        resolvingInstanceKey.value = null;
      }
    }
  }

  function resolveRoute(route: PageHostPilotRoute): Promise<boolean> {
    const resolution = resolveRouteRequest(route);
    currentRouteResolution = { path: route.path, promise: resolution };
    void resolution.finally(() => {
      if (currentRouteResolution?.promise === resolution) {
        currentRouteResolution = null;
      }
    });
    return resolution;
  }

  function waitForRouteResolution(path: string): Promise<boolean> {
    return currentRouteResolution?.path === path
      ? currentRouteResolution.promise
      : Promise.resolve(isClaimedPath(path));
  }

  function removeByPath(path: string, reason: PageDestroyReason = 'close'): void {
    if (claimedPath.value === path || resolvingPath.value === path) retiringPath.value = path;
    // 关闭其他标签不应取消当前页面的异步创建，否则会遗留无效的容量占位。
    if (resolvingPath.value === path || currentRouteResolution?.path === path) resolveGeneration++;
    const records = Array.from(pages.value.entries()).filter(
      ([, page]) => page.descriptor.path === path
    );
    const keys = records.map(([key]) => key);
    records.forEach(([key, page]) => {
      pageHostDiagnostics.record({
        event: 'destroy',
        path: page.descriptor.path,
        kvid: page.descriptor.kvid,
        pageType: page.descriptor.type,
        destroyReason: reason,
      });
      capture.destroy(key, reason);
      destroyHostedPageLifecycle(key, reason);
      pages.value.delete(key);
    });
    if (
      claimedPath.value === path ||
      (activeInstanceKey.value && keys.includes(activeInstanceKey.value))
    ) {
      activeInstanceKey.value = null;
      claimedPath.value = null;
    }
    if (resolvingPath.value === path) {
      resolvingPath.value = null;
      resolvingInstanceKey.value = null;
    }
    if (pages.value.size < PAGE_HOST_RESIDENT_LIMIT) dismissCapacityWarning();
  }

  function clear(reason: PageDestroyReason = 'logout'): void {
    blockedPath.value = null;
    dismissCapacityWarning();
    retiringPath.value = claimedPath.value || resolvingPath.value || retiringPath.value;
    resolveGeneration++;
    pages.value.forEach(page => {
      pageHostDiagnostics.record({
        event: 'destroy',
        path: page.descriptor.path,
        kvid: page.descriptor.kvid,
        pageType: page.descriptor.type,
        destroyReason: reason,
      });
      capture.destroy(page.instanceKey, reason);
      destroyHostedPageLifecycle(page.instanceKey, reason);
    });
    if (reason === 'logout') capture.reset();
    loadError.value = null;
    pages.value.clear();
    activeInstanceKey.value = null;
    claimedPath.value = null;
    resolvingPath.value = null;
    resolvingInstanceKey.value = null;
    currentRouteResolution = null;
  }

  function isClaimedPath(path: string): boolean {
    return claimedPath.value === path;
  }

  function isReservedPath(path: string): boolean {
    return (
      claimedPath.value === path || resolvingPath.value === path || retiringPath.value === path || blockedPath.value === path
    );
  }

  function setBounds(nextBounds: PageHostBounds): void {
    bounds.value = { ...nextBounds };
  }

  function clearBounds(): void {
    bounds.value = { top: 0, left: 0, width: 0, height: 0 };
  }

  return {
    pages,
    allPages,
    loadError,
    capacityWarning,
    canHostRoute,
    showCapacityWarning,
    dismissCapacityWarning,
    activeInstanceKey,
    claimedPath,
    resolvingPath,
    resolvingInstanceKey,
    bounds,
    resolveRoute,
    waitForRouteResolution,
    getNavigationPath,
    prepareRoute,
    hostResolvedPage,
    setUmdRegistrationBridge,
    ensureUmdRegistered,
    deactivateAll,
    removeByPath,
    clear,
    isClaimedPath,
    isReservedPath,
    setBounds,
    clearBounds,
  };
});
