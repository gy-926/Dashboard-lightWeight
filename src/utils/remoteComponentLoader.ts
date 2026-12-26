import { normalizeBrandText } from './brand';
import { withRequestTimeout } from './request-timeout';
import type { App } from 'vue';
import * as Vue from 'vue';
import type { ComponentConfig, Config } from './umd/types';
import {
  remoteLibraries,
  umdComponentsReady,
  resolveUmdReady,
  notifyUmdRegistryChanged,
} from './umd/state';
import { loadComponent, loadUMDComponent } from './umd/loader';
import { demos } from './umd/showcase';
import { beginShowcaseTrace, isShowcaseScript, showcaseTrace } from './umd/showcase-trace';

export { showcaseTrace, formatDuration } from './umd/showcase-trace';

// 公共 re-exports（维持现有外部导入路径不变）
export type { RemoteLibraryInfo, ComponentConfig, Config } from './umd/types';
export {
  remoteLibraries,
  umdComponentsReady,
  umdLoadingCount,
  umdRegistryVersion,
} from './umd/state';
export { generateUmdRoutes } from './umd/routes';

const loadConfig = async (configPath: string): Promise<Config> => {
  return withRequestTimeout(async signal => {
    const response = await fetch(configPath, { signal });
    if (!response.ok) throw new Error(`UMD 配置加载失败（HTTP ${response.status}）`);
    return response.json() as Promise<Config>;
  }, 'UMD 配置加载超时，请检查网络后重试');
};

const expectedNames = demos.map(demo => demo.component);
const CSS_INJECTORS = [
  'injectStyles',
  '__inject_styles',
  'injectCss',
  '_injectStyles',
  'applyStyles',
  'install_styles',
];

function runCssInjectors(obj: Record<string, any>) {
  for (const key of CSS_INJECTORS) {
    if (typeof obj[key] === 'function') {
      try {
        obj[key]();
      } catch (_) {
        /* ignore */
      }
    }
  }
}

const registerComponent = async (app: App, config: ComponentConfig): Promise<void> => {
  const remoteComponent = await loadComponent(config);

  const libIndex = remoteLibraries.value.findIndex(l => l.name === config.name);
  if (libIndex !== -1 && typeof remoteComponent === 'object' && remoteComponent !== null) {
    const lib = remoteLibraries.value[libIndex];
    lib.status = 'success';
    lib.componentKeys = Object.keys(remoteComponent);
    if (remoteComponent.manifest) {
      lib.manifest = remoteComponent.manifest;
      lib.componentsDetailed ??= remoteComponent.manifest.componentsDetailed;
      lib.componentsMap ??= remoteComponent.manifest.componentsMap;
    }
    if (remoteComponent.componentsMap) lib.componentsMap = remoteComponent.componentsMap;
    if (remoteComponent.componentsDetailed)
      lib.componentsDetailed = remoteComponent.componentsDetailed;
    if (config.metadata?.zhName) {
      lib.manifest ??= {};
      lib.manifest.zhName = config.metadata.zhName;
    }
    if (config.metadata?.componentsDetailed) {
      lib.componentsDetailed = config.metadata.componentsDetailed;
    }
  }

  if (config.autoRegister && typeof remoteComponent === 'object' && remoteComponent !== null) {
    if (remoteComponent.install) {
      app.use(remoteComponent);
      notifyUmdRegistryChanged();
      return;
    }
    runCssInjectors(remoteComponent);
    for (const key in remoteComponent) {
      const item = remoteComponent[key];
      if (item && typeof item === 'object' && !Array.isArray(item)) runCssInjectors(item);
    }
    let count = 0;
    for (const key in remoteComponent) {
      const comp = remoteComponent[key];
      if (comp && (typeof comp === 'object' || typeof comp === 'function')) {
        app.component(key, comp);
        count++;
      }
    }
    if (libIndex !== -1) remoteLibraries.value[libIndex].registeredCount = count;
    if (count > 0) notifyUmdRegistryChanged();
    return;
  }

  if (remoteComponent.install) {
    app.use(remoteComponent);
  } else if (remoteComponent[config.name]) {
    app.component(config.name, remoteComponent[config.name]);
  } else {
    app.component(config.name, remoteComponent);
  }
  notifyUmdRegistryChanged();
};

// A deliberate remeasurement uses a fresh request, keeping the canonical library and
// already mounted instances. The legacy package injects an identical style on each execution.
async function requestShowcaseAgain(url: string, attempt: number) {
  const request = new URL(url, document.baseURI);
  request.searchParams.set('__showcase_run', String(attempt));
  const previousExport = (window as any).VueComponent;
  const existing = new Set(document.head.querySelectorAll('style'));
  const previousCss = new Set(Array.from(existing, style => style.textContent));
  try {
    const result = await loadUMDComponent(request.href);
    if (previousExport && result === previousExport) throw new Error('示例脚本未重新导出组件。');
    return result;
  } finally {
    for (const style of document.head.querySelectorAll('style')) {
      if (!existing.has(style) && style.textContent?.includes('.kivii-demo-lib-wrapper') &&
        previousCss.has(style.textContent)) style.remove();
    }
    for (const script of Array.from(document.scripts)) {
      if (script.src === request.href || script.src.startsWith(request.href + '&')) script.remove();
    }
  }
}

// 按需加载单个 UMD 文件并注册到 app
export const loadUmdOnDemand = async (app: App, scriptPath: string, reload = false): Promise<void> => {
  const EXCLUDED_KEYS = new Set([
    'default',
    'install',
    'manifest',
    'componentsMap',
    'componentsDetailed',
    'version',
    '__esModule',
    'VueDemoComponent',
  ]);

  const isDemo = isShowcaseScript(scriptPath);
  const fallbackName = isDemo ? 'UMD 运行示例' :
    scriptPath.split(/[?#]/, 1)[0]
      .split('/')
      .pop()
      ?.replace(/(\.umd)?(\.min)?\.js$/i, '') || 'OnDemandUmdLibrary';
  let libraryIndex = remoteLibraries.value.findIndex(item => item.url === scriptPath);

  if (libraryIndex === -1) {
    remoteLibraries.value.push({
      name: fallbackName,
      url: scriptPath,
      status: 'loading',
      // Runtime Lab / Showcase 等临时按需加载不会自动进入导航菜单。
      showInMenu: false,
    });
    libraryIndex = remoteLibraries.value.length - 1;
  } else {
    remoteLibraries.value[libraryIndex].status = 'loading';
    remoteLibraries.value[libraryIndex].error = undefined;
  }

  const record = remoteLibraries.value[libraryIndex];
  record.durationMs = undefined;
  const start = performance.now();
  const measurement = isDemo ? beginShowcaseTrace(scriptPath) : null;
  try {
    const remoteComponent = measurement && reload
      ? await requestShowcaseAgain(scriptPath, showcaseTrace.value!.attempt)
      : await loadUMDComponent(scriptPath);
    measurement?.completeStage();
    if (typeof remoteComponent !== 'object' || remoteComponent === null) {
      throw new Error(`UMD 模块没有导出可注册对象: ${scriptPath}`);
    }

    if (measurement) {
      const names: unknown = remoteComponent.manifest?.components;
      if (!Array.isArray(names) || !expectedNames.every(name => names.includes(name) && remoteComponent[name])) {
        throw new Error('示例包的组件清单不完整，请检查 UMD 文件版本。');
      }
      measurement.completeStage();
    }

    let registeredCount = 0;
    const prior = record;
    if (measurement && reload && prior.manifest?.version === remoteComponent.manifest?.version &&
      expectedNames.every(name => app.component(name))) {
      // The same module can be active in several tabs. Avoid installing its plugin twice.
      registeredCount = prior.registeredCount ?? expectedNames.length;
    } else if (remoteComponent.install) {
      app.use(remoteComponent);
      registeredCount =
        remoteComponent.componentsDetailed?.length ??
        remoteComponent.manifest?.componentsDetailed?.length ??
        remoteComponent.manifest?.components?.length ??
        0;
    } else {
      runCssInjectors(remoteComponent);

      for (const key in remoteComponent) {
        if (EXCLUDED_KEYS.has(key)) continue;
        const component = remoteComponent[key];
        if (component && (typeof component === 'object' || typeof component === 'function')) {
          if (!Object.prototype.hasOwnProperty.call(app._context.components, key)) {
            app.component(key, component);
            registeredCount++;
          }
        }
      }
    }

    if (measurement && !expectedNames.every(name => app.component(name))) {
      throw new Error('组件清单已读取，但示例未全部注册。');
    }
    const library = record;
    const name = remoteComponent.manifest?.zhName || remoteComponent.manifest?.libName || fallbackName;
    library.name = isDemo ? normalizeBrandText(name) : name;
    library.status = 'success';
    library.loadedAt = Date.now();
    library.componentKeys = Object.keys(remoteComponent);
    library.registeredCount = registeredCount;
    library.manifest = remoteComponent.manifest;
    library.componentsDetailed =
      remoteComponent.componentsDetailed ?? remoteComponent.manifest?.componentsDetailed;
    library.componentsMap = remoteComponent.componentsMap ?? remoteComponent.manifest?.componentsMap;
    notifyUmdRegistryChanged();
    measurement?.completeStage();
  } catch (error) {
    measurement?.fail(error);
    record.status = 'error';
    record.error = error instanceof Error ? error.message : String(error);
    throw error;
  } finally {
    record.durationMs = performance.now() - start;
  }
};

export const registerRemoteComponents = async (
  app: App,
  configUrl = 'empty_skip_load'
): Promise<void> => {
  if (!window.Vue) window.Vue = Vue;

  if (configUrl === 'empty_skip_load') {
    resolveUmdReady();
    return;
  }

  try {
    const config = await loadConfig(configUrl);
    if (!config.components?.length) return;

    remoteLibraries.value = config.components.map(c => ({
      name: c.name,
      url: c.path,
      status: 'pending',
      showInMenu: c.showInMenu === true,
    }));

    const CONCURRENCY = 3;
    for (let i = 0; i < config.components.length; i += CONCURRENCY) {
      const chunk = config.components.slice(i, i + CONCURRENCY);
      await Promise.allSettled(
        chunk.map(async cfg => {
          const idx = remoteLibraries.value.findIndex(l => l.name === cfg.name);
          const record = remoteLibraries.value[idx];
          const start = performance.now();
          if (record) record.status = 'loading';
          try {
            await registerComponent(app, cfg);
            if (record) {
              record.status = 'success';
              record.loadedAt = Date.now();
            }
          } catch (error) {
            if (record) {
              record.status = 'error';
              record.error = error instanceof Error ? error.message : String(error);
            }
          } finally {
            if (record) record.durationMs = performance.now() - start;
          }
        })
      );
    }
  } catch (error) {
    console.error('Failed to register remote components:', error);
  } finally {
    resolveUmdReady();
  }
};
