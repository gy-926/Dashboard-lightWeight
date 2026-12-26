import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createPinia, setActivePinia } from 'pinia';
import { PAGE_HOST_RESIDENT_LIMIT, usePageHostPilotStore } from '@/runtime/page-host/pilot-store';
import { useRuntimeMonitor } from '@/store/modules/runtime-monitor';
import { UmdLoadError } from '@/utils/umd/loader';

vi.mock('@/router/routes', () => ({
  getGlobalConfig: () => ({ InternalCode: 'dashboard', UseWindowOrigin: true, Parameters: {} }),
}));

const route = {
  path: '/reports', title: '报告', name: 'report', kvid: 'report-key',
  handler: '/lookup?auth=private-url', handlerResolved: true, query: { token: 'private-query' },
};
const demo = { source: 'lab', title: '样品登记', type: 'vue', path: '/runtime-lab' } as const;

beforeEach(() => {
  setActivePinia(createPinia());
  vi.stubGlobal('window', { location: { origin: 'https://dashboard.test' } });
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('runtime monitor', () => {
  it('tracks real PageHost resolution, transitions and hits without recording local routes', async () => {
    const host = usePageHostPilotStore();
    const m = useRuntimeMonitor();
    const local = { path: '/runtime-monitor' };
    host.prepareRoute(local, false);
    await host.resolveRoute(local);
    expect(m.events).toEqual([]);
    expect(m.instances).toEqual([]);
    expect(await host.resolveRoute(route)).toBe(true);
    const item = m.instances[0];
    expect(item).toMatchObject({
      source: 'host', type: 'webview', title: '报告', path: '/reports',
      status: 'loading', active: true, activations: 1, cacheHits: 0, resolveMs: expect.any(Number),
    });
    const loaded = m.capture.observeLoad(host.allPages[0].instanceKey);
    loaded();
    loaded();
    expect(item.status).toBe('ready');
    expect(m.events.filter(e => e.kind === 'ready')).toHaveLength(1);
    host.prepareRoute(local, false);
    await host.resolveRoute(local);
    expect(item.active).toBe(false);
    host.prepareRoute(route, true);
    await host.resolveRoute(route);
    expect(item).toMatchObject({ active: true, activations: 2, cacheHits: 1 });
    expect(m.events.filter(e => e.kind === 'deactivate')).toHaveLength(1);
    expect(m.events[0].kind).toBe('cache-hit');
    expect(JSON.stringify(m.$state)).not.toMatch(/private|report-key|page:|lookup|token/);
  });

  it('keeps demos separate from business capacity and restarts history at the real count', async () => {
    const m = useRuntimeMonitor();
    const host = usePageHostPilotStore();
    m.capture.register('host', async () => false);
    expect(m.history).toMatchObject([{ host: 0, lab: 0 }]);
    m.capture.create('demo', demo);
    m.capture.setActive('demo', true);
    m.capture.update('demo', true);
    m.capture.setActive('demo', false);
    m.capture.setActive('demo', true);
    expect(m.instances[0]).toMatchObject({ dirty: true, activations: 2, cacheHits: 1 });
    await host.resolveRoute(route);
    expect(m.limit).toBe(PAGE_HOST_RESIDENT_LIMIT);
    expect(m.hostCount).toBe(1);
    expect(m.labCount).toBe(1);
    expect(host.pages.size).toBe(1);
    m.clearHistory();
    expect(m.events).toEqual([]);
    expect(m.history).toMatchObject([{ host: 1, lab: 1 }]);
    host.removeByPath(route.path, 'refresh');
    expect(m.history[1]).toMatchObject({ host: 0, lab: 1 });
    expect(m.events.map(event => event.kind)).toEqual(['destroy', 'refresh']);
    expect(m.instances[0].dirty).toBe(true);
    m.capture.destroy('demo', 'close');
    m.clearHistory();
    expect(m.history).toEqual([]);
  });

  it('ignores old callbacks and stale commands after a same-key replacement or logout', async () => {
    const m = useRuntimeMonitor();
    const manager = vi.fn(async () => true);
    const cleanup = vi.fn();
    const unregister = m.capture.register('lab', manager, cleanup);
    m.capture.create('demo', demo);
    const staleId = m.instances[0].id;
    const late = m.capture.observeLoad('demo');
    m.capture.destroy('demo', 'refresh');
    m.capture.create('demo', demo);
    late('页面加载失败');
    expect(m.instances[0].status).toBe('loading');
    expect(await m.manage(staleId, 'close')).toBe(false);
    const id = m.instances[0].id;
    const opening = m.manage(id, 'open');
    expect(await m.manage(id, 'refresh')).toBe(false);
    expect(await opening).toBe(true);
    expect(manager).toHaveBeenCalledTimes(1);
    expect(manager).toHaveBeenCalledWith('demo', 'open');
    const loaded = m.capture.observeLoad('demo');
    usePageHostPilotStore().clear('logout');
    loaded();
    expect(cleanup).toHaveBeenCalledOnce();
    expect(m.instances).toEqual([]);
    expect(m.events).toEqual([]);
    expect(m.history).toEqual([]);
    expect(await m.manage(id, 'open')).toBe(false);
    unregister();
  });

  it('reports failures without a phantom instance, credentials or raw errors', async () => {
    const host = usePageHostPilotStore();
    const m = useRuntimeMonitor();
    host.setUmdRegistrationBridge(async () => { throw new UmdLoadError('private-error'); });
    expect(await host.resolveRoute({ ...route, title: 'https://test:private-title@host', handler: '<Widget />' })).toBe(false);
    expect(m.instances).toEqual([]);
    expect(m.events[0]).toMatchObject({ kind: 'error', type: 'umd', title: '/reports', path: '/reports' });
    expect(m.events[0].instanceId).toBeUndefined();
    expect(await host.resolveRoute({ ...route, handler: '' })).toBe(false);
    expect(m.events[0].kind).toBe('error');
    expect(JSON.stringify(m.$state)).not.toContain('private');
  });

  it('does not expose URL details from a rejected navigation', async () => {
    const m = useRuntimeMonitor();
    m.capture.create('demo', demo);
    m.capture.register('lab', async () => { throw new Error('router failed: /runtime-lab?token=private'); });
    await expect(m.manage(m.instances[0].id, 'open')).rejects.toThrow('页面操作未完成');
  });

  it('uses elapsed load time and bounds session history', () => {
    const m = useRuntimeMonitor();
    vi.spyOn(Date, 'now').mockReturnValue(1080);
    m.capture.create('sample', demo, 1000);
    m.capture.observeLoad('sample')('页面加载失败');
    expect(m.instances[0].status).toBe('error');
    expect(m.instances[0].loadMs).toBeUndefined();
    expect(m.events[0]).toMatchObject({ kind: 'error', durationMs: 80 });
    for (let i = 0; i < 80; i++) {
      m.capture.destroy('sample', 'close');
      m.capture.create('sample', demo);
    }
    expect(m.events).toHaveLength(150);
    expect(m.history).toHaveLength(100);
  });
});
