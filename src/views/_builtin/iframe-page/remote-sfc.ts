import { kivii } from '@kivii.com/bridge';
import * as Vue from 'vue';
import { useTeleportManager } from '@/store/modules/teleport-manager';

function readComponent(result: unknown, url: string): Vue.Component {
  const component =
    result && typeof result === 'object' && '__esModule' in result && result.__esModule
      ? 'default' in result && result.default
      : result;
  if (
    typeof component === 'function' ||
    (component && typeof component === 'object' &&
      ['setup', 'render', 'template', '__vccOpts'].some(key => Reflect.get(component, key)))
  ) {
    return Vue.markRaw(component as Vue.Component);
  }
  throw new Error(`组件加载失败，返回了无效的组件定义: ${url}`);
}

/** PageHost 和旧 Teleport 渲染器共享缓存。编译器只在真正需要读取远程源码时下载。 */
export async function loadRemoteSfc(url: string, key: string): Promise<Vue.Component | null> {
  const store = useTeleportManager();
  const cached = store.getVueComponent(key);
  if (cached) return cached.component ?? cached;
  const pending = store.getVueComponentLoading(key);
  if (pending) return pending;

  const generation = store.getVueComponentGeneration(key);
  const isCurrent = () => store.isVueComponentGenerationCurrent(key, generation);
  async function compile() {
    const { loadModule } = await import('vue3-sfc-loader');
    // 加载分包期间页面可能已关闭或切换了用户。
    if (!isCurrent()) return null;
    const styles: HTMLStyleElement[] = [];
    let retained = false;
    try {
      const result = await loadModule(url, {
        moduleCache: { vue: Vue },
        async getFile(source) {
          const path = /^https?:\/\//i.test(source) ? new URL(source).pathname : source;
          const response = await kivii.request.get<string>(path, { responseType: 'text' });
          return response.data;
        },
        addStyle(textContent) {
          if (!isCurrent()) return;
          const style = Object.assign(document.createElement('style'), { textContent });
          document.head.insertBefore(style, document.head.querySelector('style'));
          styles.push(style);
        },
      });
      const component = readComponent(result, url);
      retained = store.setVueComponent(key, { component, styles }, generation);
      return retained ? component : null;
    } finally {
      if (!retained) styles.forEach(style => style.remove());
    }
  }

  const task = compile();
  store.setVueComponentLoading(key, task);
  try {
    return await task;
  } finally {
    store.deleteVueComponentLoading(key, task);
  }
}
