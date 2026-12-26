import { computed, onUnmounted, ref, shallowRef, watch, type Ref } from 'vue';
import { importUmdPackage } from '@/api/dashboard-functions';
import { clearDynamicRoutesCache } from '@/router/routes';
import { showcaseUrl } from '@/utils/umd/showcase';
import { remoteLibraries } from '@/utils/umd/state';
import { demoLabels, labelSlots } from '@/views/umd-showcase/legacy-demo';
import { moduleRows } from './modules';
import sampleStyles from './sandbox-example.css?raw';
import runtime from './sandbox-runtime.js?raw';
import { checkDependencies, externalNames, moduleKeyFor } from './packageChecks';
import type { AnalyzedLibrary, SourceKind, WizardProps } from './types';

const maxBytes = 50 * 1024 * 1024;
const reason = (error: unknown) => error instanceof Error ? error.message : String(error);

// Only the local bridge is part of the document. Files are sent over a private port.
const nonce = Array.from(crypto.getRandomValues(new Uint8Array(16)), n => n.toString(16).padStart(2, '0')).join('');
const sandboxDocument = `<!doctype html><html lang="zh-CN"><head>
<meta charset="UTF-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'nonce-${nonce}' blob:; style-src 'unsafe-inline'; img-src data: blob:; font-src data:; form-action 'none'; base-uri 'none'">
<meta name="referrer" content="no-referrer">
<style>
:root{--color-primary:#002fa7;--ui-primary-color:var(--color-primary);
--color-primary-hover:color-mix(in srgb,var(--color-primary) 84%,black);
--color-primary-bg:color-mix(in srgb,var(--color-primary) 10%,transparent)}
*{box-sizing:border-box}body{margin:0;color:#171923;font:14px/1.5 system-ui,sans-serif}
:where(button[class*="rounded-"]){border:0 solid;background:transparent}
button,input,select{font:inherit}button{cursor:pointer}html.dark{color-scheme:dark}html.dark body{color:#f8f7f2}
</style></head><body><div class="kivii-demo-lib-wrapper"><div id="preview"></div></div>
<script nonce="${nonce}">${runtime}</script></body></html>`;

async function download(address: string, signal: AbortSignal) {
  let url: URL;
  try {
    url = new URL(address, location.href);
    if (!/^https?:$/.test(url.protocol) || url.username || url.password || !address.trim()) throw new Error();
  } catch {
    throw new Error('请输入 HTTP 或 HTTPS 地址，链接中不能包含用户名或密码。');
  }
  const response = await fetch(url, {
    credentials: 'omit', referrerPolicy: 'no-referrer', signal, mode: 'cors',
  }).catch(() => { throw new Error('无法读取文件，请检查网络和跨域访问权限（CORS），或下载后从本地选择。'); });
  if (!response.ok) throw new Error(`下载失败（HTTP ${response.status}），请检查地址和访问权限。`);
  if (Number(response.headers.get('content-length')) > maxBytes) throw new Error('文件不能超过 50 MB。');
  const name = url.pathname.split('/').pop() || 'remote';
  return new File([await response.blob()], /\.js$/i.test(name) ? name : name + '.umd.js', { type: 'text/javascript' });
}

export function useUmdAnalysis(open: Ref<boolean>, props: WizardProps) {
  const step = ref(1);
  const source = ref<SourceKind>('file');
  const remoteUrl = ref('');
  const busy = ref(false);
  const error = ref('');
  const file = shallowRef<File>();
  const lib = shallowRef<AnalyzedLibrary>();
  const version = ref('');
  const moduleKey = ref('');
  const externals = ref<string[]>([]);
  const selected = ref<string[]>([]);
  const confirmed = ref(false);
  const active = ref('');
  const previewStatus = ref<'idle' | 'loading' | 'ready' | 'error'>('idle');
  const failedPreviews = ref(new Set<string>());
  const frameVisible = ref(false);
  const imported = ref(0);
  let generation = 0;
  let port: MessagePort | undefined;
  let controller: AbortController | undefined;
  let payload: {
    code: string; vue: string; name: string; echarts?: string; icons?: string; primary: string;
    sample?: { labels: Map<string, string>; slots: string; styles: string };
  } | undefined;
  let timer: number | undefined;
  let request = 0;
  const example = computed(() => source.value === 'example');
  const previewOnly = computed(() => example.value || !props.canManage);
  const installed = computed(() => source.value === 'installed');
  const available = computed(() => lib.value?.components.filter(item => item.available) ?? []);
  const dependencies = computed(() => lib.value ? checkDependencies(lib.value, externals.value) : []);
  const matching = computed(() => props.versions.filter(item =>
    item.module_key?.toLowerCase() === moduleKey.value.trim().toLowerCase()));
  const current = computed(() => matching.value.find(item => item.is_current));
  const collisions = computed(() => {
    if (!lib.value || example.value || installed.value) return [];
    const others = moduleRows(props.versions, remoteLibraries.value).filter(row =>
      (row.current || row.runtime?.status === 'success') && row.moduleKey.toLowerCase() !== moduleKey.value.toLowerCase());
    const taken = new Set(others.flatMap(row => row.components.map(item => item.name)));
    return available.value.filter(item => taken.has(item.name)).map(item => item.name);
  });
  const conflict = computed(() => {
    if (!lib.value || example.value || installed.value) return '';
    if (!moduleKey.value) return '清单缺少有效的模块标识，请修正 libName 后重试。';
    if (!/^[A-Za-z0-9][A-Za-z0-9._+-]{0,63}$/.test(version.value)) {
      return '请填写版本号，以字母或数字开头，最长 64 个字符。';
    }
    if (matching.value.some(item => item.version?.toLowerCase() === version.value.toLowerCase())) {
      return `版本 ${version.value} 已存在，请修改版本号或选择其他文件。`;
    }
    if (collisions.value.length) return '组件名称已被其他模块使用，请重命名后重新打包。' + collisions.value.join('、');
    const failed = selected.value.filter(name => failedPreviews.value.has(name));
    if (step.value === 3 && failed.length) return '所选组件预览失败，请重新预览或取消勾选。' + failed.join('、');
    if (dependencies.value.some(item => item.blocking)) return '请补齐缺少的依赖或修正版本后重新打包。';
    return '';
  });
  const canFinish = computed(() => !installed.value && !busy.value && !conflict.value
    && selected.value.length > 0 && selected.value.length <= 100
    && previewStatus.value === 'ready' && (previewOnly.value || confirmed.value) && step.value === 3);

  function dispose() {
    generation++;
    clearTimeout(timer);
    controller?.abort();
    controller = undefined;
    port?.close();
    port = undefined;
    payload = undefined;
    frameVisible.value = false;
    busy.value = false;
  }

  function reset() {
    dispose();
    step.value = 1;
    source.value = 'file';
    file.value = lib.value = undefined;
    version.value = moduleKey.value = active.value = error.value = '';
    selected.value = [];
    failedPreviews.value.clear();
    externals.value = [];
    confirmed.value = false;
    previewStatus.value = 'idle';
    imported.value = 0;
  }

  function fail(message: string) {
    clearTimeout(timer);
    if (lib.value) {
      previewStatus.value = 'error';
      failedPreviews.value.add(active.value);
      error.value = '预览失败，请检查组件依赖和参数。' + message;
      return;
    }
    dispose();
    const missing = externals.value.filter(item => !['vue', 'echarts'].includes(item.toLowerCase()));
    error.value = missing.length ? `缺少依赖 ${missing.join('、')}。${message}` : message;
  }

  function preview(name: string) {
    if (!port || busy.value) return;
    step.value = 3;
    active.value = name;
    error.value = '';
    previewStatus.value = 'loading';
    clearTimeout(timer);
    timer = window.setTimeout(() => fail('组件挂载超时。'), 10000);
    port.postMessage({ request: ++request, name, dark: document.documentElement.classList.contains('dark') });
  }

  function frameLoaded(event: Event) {
    const frame = event.target as HTMLIFrameElement;
    if (!payload || !frame.isConnected || !frame.contentWindow) return;
    const id = generation;
    const channel = new MessageChannel();
    port = channel.port1;
    port.onmessage = ({ data }) => {
      if (id !== generation || !open.value) return;
      if (data.type === 'analyzed' && !lib.value) {
        clearTimeout(timer);
        const info: AnalyzedLibrary = data.library;
        lib.value = info;
        moduleKey.value = moduleKeyFor(info);
        version.value = String(info.manifest.version ?? '').trim();
        active.value = (installed.value && props.componentName) || (example.value && 'HostInteractionDemo')
          || available.value[0]?.name || '';
        if (previewOnly.value && !installed.value) selected.value = available.value.map(item => item.name);
        busy.value = false;
        if (installed.value) preview(active.value);
        else step.value = 2;
      } else if (data.type === 'error' && (!lib.value || data.request === request)) {
        fail(data.message);
      } else if (data.type === 'rendered' && data.request === request) {
        clearTimeout(timer);
        if (previewStatus.value !== 'loading') return;
        failedPreviews.value.delete(active.value);
        previewStatus.value = 'ready';
      }
    };
    frame.contentWindow.postMessage(payload, '*', [channel.port2]);
    payload = undefined;
  }

  async function analyze(kind: SourceKind, input?: File) {
    if (busy.value || !open.value) return;
    reset();
    source.value = kind;
    busy.value = true;
    const id = generation;
    controller = new AbortController();
    timer = window.setTimeout(() => fail('读取超时，请检查网络或重新选择文件。'), 20000);
    try {
      const address = kind === 'example' ? showcaseUrl : kind === 'installed' ? props.sourceUrl : remoteUrl.value;
      const raw = input ?? await download(address ?? '', controller.signal);
      if (id !== generation) return;
      if (!/\.js$/i.test(raw.name)) throw new Error('请选择 .js 格式的 UMD 文件。');
      if (!raw.size || raw.size > maxBytes) throw new Error('文件不能为空，也不能超过 50 MB。');
      const [code, vue] = await Promise.all([raw.text(), import('vue/dist/vue.runtime.global.prod.js?raw')]);
      if (id !== generation) return;
      if (/^\s*</.test(code)) throw new Error('地址返回了网页，请改用 UMD 文件的直链。');
      file.value = raw;
      externals.value = externalNames(code);
      const [charts, icons] = await Promise.all([
        /\becharts\b/i.test(code) ? import('echarts/dist/echarts.min.js?raw') : undefined,
        /\b(?:fas|fa-solid)\b/.test(code) ? import('./sandbox-icons') : undefined,
      ]);
      if (id !== generation) return;
      payload = {
        code, vue: vue.default, echarts: charts?.default, name: raw.name.replace(/(\.umd)?\.js$/i, ''),
        icons: icons?.default,
        primary: getComputedStyle(document.documentElement).getPropertyValue('--color-primary').trim(),
        sample: example.value ? { labels: demoLabels, slots: labelSlots, styles: sampleStyles } : undefined,
      };
      frameVisible.value = true;
    } catch (e) {
      if (id === generation) fail(reason(e));
    }
  }

  async function finish() {
    if (!canFinish.value || !lib.value || !file.value) return;
    const components = available.value.filter(row => selected.value.includes(row.name));
    if (!components.length) return;
    const id = generation;
    busy.value = true;
    error.value = '';
    try {
      if (previewOnly.value) {
        imported.value = components.length;
      } else {
        const result = await importUmdPackage({
          file: file.value, components: components.map(({ name, zhName, icon, description }) => ({ name, zhName, icon, description })),
          manifest: { ...lib.value.manifest, version: version.value }, moduleKey: moduleKey.value,
          name: String(lib.value.manifest.zhName || lib.value.name), version: version.value,
        });
        clearDynamicRoutesCache();
        if (id !== generation) return;
        imported.value = result.imported;
        version.value = result.version;
      }
      dispose();
      step.value = 4;
      if (!previewOnly.value) {
        const finished = generation;
        try {
          await props.onImported();
        } catch {
          if (generation === finished) error.value = '接入成功，列表刷新失败，请手动刷新。';
        }
      }
    } catch (e) {
      if (id === generation) {
        busy.value = false;
        error.value = '接入失败，' + reason(e);
      }
    }
  }

  watch(open, visible => {
    reset();
    remoteUrl.value = '';
    if (visible && props.sourceUrl) void analyze('installed');
  }, { immediate: true });
  onUnmounted(dispose);

  return {
    step, example, previewOnly, installed, remoteUrl, error, busy, file, lib, moduleKey, version, selected,
    dependencies, active, available, confirmed, current, conflict, canFinish, imported, failedPreviews,
    sandboxDocument, frameVisible, frameLoaded, previewStatus, preview, analyze, reset, finish,
  };
}
