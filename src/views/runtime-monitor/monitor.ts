import type { InjectionKey, Ref } from 'vue';
import type { RuntimeEvent, RuntimeInstance } from '@/store/modules/runtime-monitor';

export const floatingKey: InjectionKey<Ref<boolean>> = Symbol('floating-runtime-monitor');

export const pageTypes = {
  vue: { name: 'Vue', icon: 'fab fa-vuejs' },
  webview: { name: 'iframe', icon: 'far fa-window-maximize' },
  umd: { name: 'UMD', icon: 'fas fa-cube' },
} as const;

export const eventLabels: Record<RuntimeEvent['kind'], string> = {
  create: '创建实例', ready: '加载就绪', activate: '激活页面', deactivate: '转入后台',
  'cache-hit': '命中缓存', resolve: '解析路由', refresh: '刷新实例', destroy: '释放实例', error: '发生异常',
};

export function clock(at: number) {
  return new Date(at).toTimeString().slice(0, 8);
}

export function elapsed(start: number, end: number) {
  const seconds = Math.max(0, Math.floor((end - start) / 1000));
  if (seconds < 60) return seconds + ' 秒';
  if (seconds < 3600) return Math.floor(seconds / 60) + ' 分 ' + seconds % 60 + ' 秒';
  return Math.floor(seconds / 3600) + ' 时 ' + Math.floor(seconds % 3600 / 60) + ' 分';
}

export function stateText(page: RuntimeInstance) {
  if (page.status === 'error') return '加载异常';
  if (page.status === 'loading') return '加载中';
  return page.active ? '运行中' : '后台驻留';
}

export interface Sample { at: number; host: number; lab: number }

// Carry forward only a count observed before the left edge. Don't invent earlier samples.
export function series(history: readonly Sample[], start: number, end: number) {
  const points: Sample[] = [];
  let preceding: Sample | undefined;
  for (const point of history) {
    if (point.at > end) break;
    if (point.at < start) preceding = point;
    else points.push(point);
  }
  if (preceding) points.unshift({ ...preceding, at: start });
  if (points.length && points[points.length - 1].at < end) {
    points.push({ ...points[points.length - 1], at: end });
  }
  return points;
}
