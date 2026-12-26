import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createPinia, setActivePinia } from 'pinia';
import { generateComponentCacheKey, useTeleportManager } from '@/store/modules/teleport-manager';
import { loadRemoteSfc } from '@/views/_builtin/iframe-page/remote-sfc';

const { requestGet, loadModule, compilerImported } = vi.hoisted(() => ({
  requestGet: vi.fn(),
  loadModule: vi.fn(),
  compilerImported: vi.fn(),
}));
vi.mock('@kivii.com/bridge', () => ({ kivii: { request: { get: requestGet } } }));
vi.mock('vue3-sfc-loader', () => {
  compilerImported();
  return { loadModule };
});

const url = 'https://host.test/forms/edit.vue';
const key = generateComponentCacheKey(url, 'form');
const importsAtStartup = compilerImported.mock.calls.length;

describe('remote SFC loading', () => {
  beforeEach(() => {
    setActivePinia(createPinia());
    requestGet.mockReset();
    loadModule.mockReset();
  });
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('does not import the compiler on startup or recompile cached components', async () => {
    expect(importsAtStartup).toBe(0);
    const component = { render: vi.fn() };
    useTeleportManager().setVueComponent(key, { component });
    expect(await loadRemoteSfc(url, key)).toEqual(component);
    expect(loadModule).not.toHaveBeenCalled();
  });

  it('shares one import and one compilation across concurrent consumers', async () => {
    const component = { setup: vi.fn() };
    requestGet.mockResolvedValue({ data: '<template>Form</template>' });
    loadModule.mockImplementation(async (source, options) => {
      expect(await options.getFile(source)).toBe('<template>Form</template>');
      expect(options.moduleCache.vue.ref).toBeTypeOf('function');
      return { __esModule: true, default: component };
    });
    const results = await Promise.all([loadRemoteSfc(url, key), loadRemoteSfc(url, key)]);
    expect(results).toEqual([component, component]);
    expect(await loadRemoteSfc(url, key)).toBe(component);
    expect(loadModule).toHaveBeenCalledOnce();
    expect(requestGet).toHaveBeenCalledWith('/forms/edit.vue', { responseType: 'text' });
    expect(useTeleportManager().getVueComponentLoading(key)).toBeUndefined();
  });

  it('does not request source if the session ends during the import', async () => {
    const pending = loadRemoteSfc(url, key);
    useTeleportManager().clearUserRuntime();
    await expect(pending).resolves.toBeNull();
    expect(loadModule).not.toHaveBeenCalled();
  });

  it('removes partially injected styles on failure and allows a new attempt', async () => {
    const remove = vi.fn();
    vi.stubGlobal('document', {
      createElement: () => ({ remove }),
      head: { querySelector: () => null, insertBefore: vi.fn() },
    });
    loadModule.mockImplementationOnce((_source, options) => {
      options.addStyle('.form {}');
      return {};
    });
    const pending = [loadRemoteSfc(url, key), loadRemoteSfc(url, key)];
    for (const result of await Promise.allSettled(pending)) expect(result.status).toBe('rejected');
    expect(remove).toHaveBeenCalledOnce();
    expect(useTeleportManager().hasVueComponent(key)).toBe(false);
    const component = { render: vi.fn() };
    loadModule.mockResolvedValueOnce(component);
    await expect(loadRemoteSfc(url, key)).resolves.toBe(component);
  });
});
