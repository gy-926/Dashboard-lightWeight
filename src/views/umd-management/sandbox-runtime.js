// Runs only in a sandboxed srcdoc with an opaque origin. No host APIs or tokens.
window.addEventListener('message', async function init(event) {
  if (event.source !== parent || !event.ports[0]) return;
  window.removeEventListener('message', init);
  const port = event.ports[0];
  let request = 0;
  let app;
  let failed = false;
  const fail = error => {
    failed = true;
    port.postMessage({ type: 'error', request, message: String(error?.message || error).slice(0, 320) });
  };
  window.addEventListener('error', e => fail(e.error || e.message));
  window.addEventListener('unhandledrejection', e => fail(e.reason));

  async function loadScript(source) {
    const script = document.createElement('script');
    script.src = URL.createObjectURL(new Blob([source], { type: 'text/javascript' }));
    try {
      await new Promise((resolve, reject) => {
        script.onload = resolve;
        script.onerror = () => reject(new Error('脚本未加载，请检查文件和浏览器安全设置。'));
        document.head.append(script);
      });
    } finally {
      URL.revokeObjectURL(script.src);
      script.remove();
    }
  }

  try {
    const { primary, icons } = event.data;
    if (primary && CSS.supports('color', primary)) {
      document.documentElement.style.setProperty('--color-primary', primary);
    }
    if (icons) {
      const style = document.createElement('style');
      style.textContent = icons;
      document.head.append(style);
    }
    await loadScript(event.data.vue);
    window.vue = window.Vue;
    if (event.data.echarts) await loadScript(event.data.echarts);
    const before = new Set(Object.getOwnPropertyNames(window));
    await loadScript(event.data.code);
    if (failed) return;
    const registry = window.__KIVII_UMD_REGISTRY__;
    const registered = Object.values(registry?.byUrl ?? {})[0] || Object.values(registry?.byFileName ?? {})[0];
    const exports = Object.getOwnPropertyNames(window)
      .filter(key => !before.has(key) && !key.startsWith('__'))
      .map(name => ({ name, value: window[name] }));
    const candidate = exports.find(item => item.value?.manifest || item.value?.default?.manifest)
      || exports.find(item => item.value?.install || item.value?.componentsDetailed)
      || exports.find(item => typeof item.value === 'object' && item.value);
    const lib = registered || candidate?.value;
    if (!lib) throw new Error('未找到 UMD 导出对象。请确认文件格式及依赖。');
    const manifest = lib.manifest ?? lib.default?.manifest ?? {};
    const globalName = manifest.libName || manifest.name || candidate?.name || event.data.name;
    const descriptors = manifest.componentsDetailed ?? lib.componentsDetailed ?? manifest.components;
    const definitions = new Map();
    const register = (name, component) => {
      if (component && (typeof component === 'function' || component.render || component.setup || component.template)) {
        definitions.set(name, component);
      }
    };
    for (const value of [lib.default, lib.components, lib]) {
      if (!value) continue;
      for (const [name, component] of Object.entries(value)) {
        if (!['install', 'default', 'manifest'].includes(name)) register(name, component);
      }
    }
    register(lib.default?.name || globalName, lib.default);
    register(lib.name || globalName, lib);
    if (typeof lib.install === 'function' && !definitions.size) {
      const probe = Vue.createApp({});
      probe.use(lib);
      Object.entries(probe._context.components).forEach(([name, component]) => register(name, component));
    }
    const entries = Array.isArray(descriptors) && descriptors.length ? descriptors : [...definitions.keys()];
    const rows = new Map();
    for (const item of entries) {
      const entry = typeof item === 'string' ? { name: item } : item;
      const name = String(entry?.name || entry?.tag || '').trim();
      if (!name) continue;
      if (rows.has(name)) throw new Error('清单中多次声明了组件 ' + name + '，请检查组件名称。');
      rows.set(name, {
        name, zhName: String(entry.zhName || entry.title || entry.displayName || name),
        description: String(entry.description || manifest.componentsMap?.[name] || ''),
        icon: String(entry.icon || 'fas fa-cube'),
        available: definitions.has(name) && /^[A-Za-z][A-Za-z0-9_-]{0,99}$/.test(name)
      });
    }
    if (!rows.size) throw new Error('未发现组件。请检查 manifest 和组件导出。');
    const clean = JSON.stringify(manifest);
    if (clean.length > 1000000 || rows.size > 1000) throw new Error('组件清单过大，请拆分模块。');
    port.postMessage({
      type: 'analyzed',
      library: { name: String(globalName), vueVersion: Vue.version, echartsVersion: window.echarts?.version, manifest: JSON.parse(clean), components: [...rows.values()] }
    });
    // Translate only the built-in example's fixed labels, never an uploaded module or user input.
    if (event.data.sample) {
      const { labels, slots, styles } = event.data.sample;
      labels.set('请求宿主打开 Runtime Lab', '模拟跳转请求');
      labels.set('Emit host-message', '模拟发送消息');
      const style = document.createElement('style');
      style.textContent = styles;
      document.head.append(style);
      const target = document.getElementById('preview');
      const observer = new MutationObserver(() => {
        for (const node of target.querySelectorAll(slots)) {
          for (const child of node.childNodes) {
            if (child.nodeType !== Node.TEXT_NODE) continue;
            const key = child.nodeValue.trim();
            const localized = labels.get(key);
            if (localized) child.nodeValue = child.nodeValue.replace(key, localized);
          }
        }
      });
      observer.observe(target, { childList: true, subtree: true });
    }
    port.onmessage = async ({ data }) => {
      request = data.request;
      failed = false;
      try {
        app?.unmount();
        const target = document.getElementById('preview');
        target.replaceChildren();
        if (event.data.sample) target.dataset.demo = data.name;
        const component = definitions.get(data.name);
        if (!component) throw new Error('未找到这个组件的导出。');
        document.documentElement.classList.toggle('dark', data.dark);
        app = Vue.createApp(component, { theme: data.dark ? "dark" : "light", hostName: "GavinYin Hub" });
        for (const [name, value] of definitions) app.component(name, value);
        app.config.errorHandler = fail;
        app.mount(target);
        await Vue.nextTick();
        if (!target.childElementCount && !target.textContent.trim()) throw new Error('组件没有渲染内容，请检查运行依赖和必填参数。');
        if (!failed) port.postMessage({ type: 'rendered', request: data.request });
      } catch (error) { fail(error); }
    };
  } catch (error) { fail(error); }
});
