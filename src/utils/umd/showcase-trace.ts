import { readonly, ref } from 'vue';
import { showcaseUrl } from './showcase';

type LoadState = 'loading' | 'success' | 'error';
type StageKey = 'load' | 'inspect' | 'register';

export interface ShowcaseStage {
  key: StageKey;
  label: string;
  status: LoadState | 'pending';
  durationMs: number | null;
}

interface ShowcaseTrace {
  url: string;
  startedAt: number;
  attempt: number;
  durationMs: number | null;
  status: LoadState;
  error?: string;
  stages: ShowcaseStage[];
}

const current = ref<ShowcaseTrace | null>(null);
export const showcaseTrace = readonly(current);

export function formatDuration(ms?: number | null): string {
  if (ms == null || !Number.isFinite(ms) || ms < 0) return '—';
  if (ms < 0.1) return '< 0.1 ms';
  if (ms >= 1000) return (ms / 1000).toFixed(2) + ' s';
  return Number(ms.toFixed(1)) + ' ms';
}

// Only the bundled example is measured. Other UMD URLs can contain private query parameters.
export function isShowcaseScript(url: string) {
  try {
    const expected = new URL(showcaseUrl, document.baseURI);
    const resolved = new URL(url, document.baseURI);
    return resolved.origin === expected.origin && resolved.pathname === expected.pathname &&
      !resolved.hash && !resolved.username && !resolved.password &&
      Array.from(resolved.searchParams.keys()).every(key => key === 'v');
  } catch {
    return false;
  }
}

/** Use a monotonic clock for elapsed time. The date is only used for the local start time. */
export function beginShowcaseTrace(url: string) {
  current.value = {
    url,
    startedAt: Date.now(),
    attempt: (current.value?.attempt ?? 0) + 1,
    durationMs: null,
    status: 'loading',
    stages: [
      { key: 'load', label: '加载脚本', status: 'loading', durationMs: null },
      { key: 'inspect', label: '校验清单', status: 'pending', durationMs: null },
      { key: 'register', label: '注册组件', status: 'pending', durationMs: null },
    ],
  };
  const trace = current.value;
  const start = performance.now();
  let since = start;
  let index = 0;
  function settle(error?: string) {
    if (trace.status !== 'loading') return;
    const at = performance.now();
    const stage = trace.stages[index];
    stage.durationMs = at - since;
    stage.status = error === undefined ? 'success' : 'error';
    if (error === undefined && index + 1 < trace.stages.length) {
      since = at;
      trace.stages[++index].status = 'loading';
      return;
    }
    trace.durationMs = at - start;
    trace.error = error;
    trace.status = stage.status;
  }
  return {
    completeStage: () => settle(),
    fail: (error: unknown) => settle(error instanceof Error ? error.message : String(error)),
  };
}
