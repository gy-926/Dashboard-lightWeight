import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp, type App } from 'vue';
import {
  formatDuration,
  loadUmdOnDemand,
  remoteLibraries,
  showcaseTrace,
} from '@/utils/remoteComponentLoader';
import { beginShowcaseTrace, isShowcaseScript } from '@/utils/umd/showcase-trace';
import { buildWorkspaceCsv, workspaceRows } from '@/views/umd-showcase/workspace';

const scriptUrl = '/umd-showcase/kivii-runtime-showcase.umd.js?v=1.1.2';

describe('UMD showcase measurements', () => {
  it('times actual stage boundaries and leaves later stages untouched on failure', () => {
    let time = 100;
    vi.spyOn(performance, 'now').mockImplementation(() => time);
    const trace = beginShowcaseTrace(scriptUrl);
    expect(showcaseTrace.value?.durationMs).toBeNull();
    time = 112;
    trace.completeStage();
    time = 113;
    trace.fail(new Error('清单无效'));
    expect(showcaseTrace.value).toMatchObject({
      status: 'error', error: '清单无效', durationMs: 13,
      stages: [
        { status: 'success', durationMs: 12 },
        { status: 'error', durationMs: 1 },
        { status: 'pending', durationMs: null },
      ],
    });
  });

  it('retains only the latest attempt and ignores stale completions', () => {
    const first = beginShowcaseTrace(scriptUrl);
    const attempt = showcaseTrace.value!.attempt;
    const second = beginShowcaseTrace(scriptUrl);
    first.fail(new Error('old attempt'));
    expect(showcaseTrace.value).toMatchObject({ attempt: attempt + 1, status: 'loading' });
    for (let n = 0; n < 3; n++) second.completeStage();
    expect(showcaseTrace.value!.status).toBe('success');
    expect(showcaseTrace.value!.error).toBeUndefined();
    const sum = showcaseTrace.value!.stages.reduce((total, stage) => total + stage.durationMs!, 0);
    expect(sum).toBeCloseTo(showcaseTrace.value!.durationMs!);
  });

  it('does not display absent or sub-resolution timings as zero', () => {
    expect(formatDuration(null)).toBe('—');
    expect(formatDuration(0)).toBe('< 0.1 ms');
    expect(formatDuration(17.53)).toBe('17.5 ms');
    expect(formatDuration(1120)).toBe('1.12 s');
  });
});

describe('showcase script registration and retry', () => {
  const scripts: Script[] = [];
  const names = ['RuntimeOverview', 'HostInteractionDemo', 'DataWorkspaceDemo'];

  class Script extends EventTarget {
    src = '';
    dataset: Record<string, string> = {};
    remove() { scripts.splice(scripts.indexOf(this), 1); }
  }

  function publish(install = vi.fn((app: App) => {
    for (const name of names) app.component(name, {});
  })) {
    const library = {
      ...Object.fromEntries(names.map(name => [name, {}])),
      manifest: { components: names, version: '1.1.2' },
      install,
    };
    Object.assign(window, { VueComponent: library });
    scripts[scripts.length - 1].dispatchEvent(new Event('load'));
    return library;
  }

  beforeEach(() => {
    scripts.length = 0;
    remoteLibraries.value = [];
    vi.stubGlobal('window', {});
    vi.stubGlobal('document', {
      baseURI: 'https://dashboard.test/', scripts,
      createElement: () => new Script(),
      head: { querySelectorAll: () => [], appendChild: (script: Script) => scripts.push(script) },
    });
  });

  afterEach(() => vi.unstubAllGlobals());

  it('only measures the bundled example, excluding unrelated URLs and sensitive queries', () => {
    expect(isShowcaseScript(scriptUrl)).toBe(true);
    expect(isShowcaseScript('https://cdn.test' + scriptUrl)).toBe(false);
    expect(isShowcaseScript(scriptUrl + '&token=private')).toBe(false);
    expect(isShowcaseScript('/other/kivii-runtime-showcase.umd.js')).toBe(false);
  });

  it('recovers from network failure and reloads without duplicate app registrations', async () => {
    const app = createApp({});
    const fail = expect(loadUmdOnDemand(app, scriptUrl)).rejects.toThrow('加载失败');
    scripts[0].dispatchEvent(new Event('error'));
    await fail;
    expect(showcaseTrace.value?.stages[0].status).toBe('error');
    const retry = loadUmdOnDemand(app, scriptUrl, true);
    const retriedUrl = scripts[0].src;
    const first = publish();
    await retry;
    expect(first.install).toHaveBeenCalledTimes(1);
    expect(showcaseTrace.value?.status).toBe('success');
    const existing = app.component('HostInteractionDemo');
    const reload = loadUmdOnDemand(app, scriptUrl, true);
    expect(scripts[0].src).not.toBe(retriedUrl);
    const next = publish();
    await reload;
    expect(next.install).not.toHaveBeenCalled();
    expect(app.component('HostInteractionDemo')).toBe(existing);
    expect(scripts).toHaveLength(0);
    expect(remoteLibraries.value).toHaveLength(1);
    expect(remoteLibraries.value[0]?.loadedAt).toBeGreaterThan(0);
    expect(remoteLibraries.value[0]?.durationMs).toBeGreaterThanOrEqual(0);
    expect(remoteLibraries.value[0]).toMatchObject({ url: scriptUrl, status: 'success', registeredCount: 3 });
  });

  it('reports an incomplete manifest at inspection without installing it', async () => {
    const app = createApp({});
    const failed = expect(loadUmdOnDemand(app, scriptUrl)).rejects.toThrow('组件清单不完整');
    const install = vi.fn();
    Object.assign(window, { VueComponent: { manifest: { components: [] }, install } });
    scripts[0].dispatchEvent(new Event('load'));
    await failed;
    expect(install).not.toHaveBeenCalled();
    expect(showcaseTrace.value?.stages.map(item => item.status)).toEqual(['success', 'error', 'pending']);
  });

  it('reports a registration failure if the plugin did not register its advertised components', async () => {
    const failed = expect(loadUmdOnDemand(createApp({}), scriptUrl)).rejects.toThrow('未全部注册');
    publish(vi.fn((_app: App) => {}));
    await failed;
    expect(showcaseTrace.value?.stages.map(item => item.status)).toEqual(['success', 'success', 'error']);
  });
});

describe('workspace export', () => {
  it('exports only supplied rows with a UTF-8 BOM and localized status', () => {
    const csv = buildWorkspaceCsv(workspaceRows.filter(row => row.type === 'UMD'));
    expect(csv.startsWith('\uFEFF"编号"')).toBe(true);
    expect(csv.split('\r\n')).toHaveLength(3);
    expect(csv).toContain('"就绪"');
    expect(csv).not.toContain('Vue SFC');
  });

  it('quotes commas and double quotes, preserving embedded line breaks and protecting formula cells', () => {
    const csv = buildWorkspaceCsv([{ ...workspaceRows[0], module: 'a,"b"\nc', id: '=3+1' }]);
    expect(csv).toContain('"a,""b""\nc"');
    expect(csv).toContain("'=3+1");
  });
});
