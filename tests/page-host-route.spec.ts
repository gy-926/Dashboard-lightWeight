import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createPinia, setActivePinia } from 'pinia';
import { createMemoryHistory, createRouter } from 'vue-router';
import { toPageHostRoute } from '@/runtime/page-host/route';
import { usePageHostPilotStore } from '@/runtime/page-host/pilot-store';
import { useRuntimeMonitor } from '@/store/modules/runtime-monitor';

vi.mock('@/router/routes', () => ({
  getGlobalConfig: () => ({ InternalCode: 'dashboard', UseWindowOrigin: true, Parameters: {} }),
}));

beforeEach(() => {
  setActivePinia(createPinia());
  vi.stubGlobal('window', { location: { origin: 'https://dashboard.test' } });
});
afterEach(() => { vi.unstubAllGlobals(); });

describe('PageHost route adapter', () => {
  it.each(['runtime-monitor', 'runtime-lab', 'umd-management', 'home'])(
    'does not treat a local %s query parameter as a hosted menu', async name => {
      const route = toPageHostRoute({
        path: '/' + name, name, meta: {}, query: { kvid: 'filter' },
      });
      expect(route.kvid).toBeUndefined();
      expect(await usePageHostPilotStore().resolveRoute(route)).toBe(false);
      expect(useRuntimeMonitor().events).toEqual([]);
    }
  );

  it('retains explicit menu metadata and the legacy query contract for dynamic entries', () => {
    const base = { path: '/report', name: 'report', query: { kvid: 'legacy' } };
    expect(toPageHostRoute({ ...base, meta: { kvid: 'menu' } }).kvid).toBe('menu');
    expect(toPageHostRoute({ ...base, meta: { type: 'iframe' } }).kvid).toBe('legacy');
    expect(toPageHostRoute({ ...base, name: 'iframe-page-detail', meta: {} }).kvid).toBe('legacy');
    expect(toPageHostRoute({ ...base, path: '/bridge_report', meta: {} }).kvid).toBe('legacy');
  });

  it.each(['/report.html', '<ReportWidget />', '/report.vue'])(
    'retains the latest complete URL privately on first access and cache reuse for %s', async handler => {
      const router = createRouter({
        history: createMemoryHistory(),
        routes: [{
          path: '/report', name: 'report', component: {},
          meta: { type: 'iframe', kvid: 'report', pageHandler: handler, pageHandlerResolved: true },
        }],
      });
      const host = usePageHostPilotStore();
      host.setUmdRegistrationBridge(async () => true);
      const url = '/report?flag&flag=1&code=private%2Bvalue#section-one';
      const latest = url.replace('section-one', 'section-two');
      await host.resolveRoute(toPageHostRoute(router.resolve(url)));
      const key = host.allPages[0].instanceKey;
      expect(host.getNavigationPath(key)).toBe(url);
      host.prepareRoute({ path: '/runtime-monitor' }, false);
      const target = toPageHostRoute(router.resolve(latest));
      host.prepareRoute(target, true);
      expect(host.getNavigationPath(key)).toBe(latest);
      await host.resolveRoute(target);
      expect(host.allPages).toHaveLength(1);
      expect(host.getNavigationPath(key)).toBe(latest);
      expect(JSON.stringify(host.$state)).not.toContain('section-two');
      expect(JSON.stringify(useRuntimeMonitor().$state)).not.toMatch(/section-|private|flag/);
      host.removeByPath('/report', 'refresh');
      expect(host.getNavigationPath(key)).toBeUndefined();
      await host.resolveRoute({ ...target, fullPath: undefined });
      expect(host.getNavigationPath(key)).toBeUndefined();
    }
  );
});
