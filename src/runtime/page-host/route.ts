import type { RouteLocationNormalized } from 'vue-router';
import { isDynamicPageRoute } from '@/router/page-route';
import type { PageHostPilotRoute } from './pilot-store';
import type { PageIdentityQuery } from './types';

type HostRouteInput = Pick<RouteLocationNormalized, 'path' | 'name' | 'meta' | 'query'>
  & Partial<Pick<RouteLocationNormalized, 'fullPath'>>;

/** 守卫和永久宿主共用同一页面身份，容量判断与实际创建保持一致。 */
export function toPageHostRoute(route: HostRouteInput): PageHostPilotRoute {
  const query = Object.entries(route.query).reduce<PageIdentityQuery>((result, [key, value]) => {
    result[key] = Array.isArray(value)
      ? value.filter((item): item is string => typeof item === 'string')
      : value;
    return result;
  }, {});
  return {
    path: route.path,
    fullPath: route.fullPath,
    name: route.name,
    title: typeof route.meta.title === 'string' ? route.meta.title : undefined,
    kvid: (typeof route.meta.kvid === 'string' && route.meta.kvid) ||
      // 仅兼容动态入口从 URL 读 KVID，本地页面的同名筛选参数不代表要托管页面。
      (isDynamicPageRoute(route) && typeof route.query.kvid === 'string' && route.query.kvid) || undefined,
    query,
    handler: typeof route.meta.pageHandler === 'string' ? route.meta.pageHandler : undefined,
    handlerResolved: route.meta.pageHandlerResolved === true,
    scriptPath: typeof route.meta.pageScriptPath === 'string' ? route.meta.pageScriptPath : undefined,
  };
}
