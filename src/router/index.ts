import { menuLoadError } from './load-state';
import { createRouter, createWebHashHistory, type RouteRecordRaw } from 'vue-router';
import { setupRouteGuards } from './guards';
import {
  generateDynamicRoutes,
  getStaticRoutes,
  addRouteWithChildren,
  clearDynamicRoutesCache,
} from './routes';
import { UnauthorizedError } from './routes/menu-service';
import { usePageHostPilotStore } from '@/runtime/page-host/pilot-store';

// 初始静态路由（用于首次渲染）
const initialRoutes: RouteRecordRaw[] = [
  {
    path: '/login',
    name: 'login',
    component: () => import('../views/login/index.vue'),
    meta: { hidden: true },
  },
  {
    path: '/',
    component: () => import('../layouts/base-layout/index.vue'),
    redirect: '/home',
    meta: { hidden: true },
    children: [
      {
        path: 'home',
        name: 'home',
        component: () => import('../views/home.vue'),
        meta: { title: '首页', icon: 'fa-home' },
      },
    ],
  },
  ...getStaticRoutes(),
];

// 创建路由实例
const router = createRouter({
  history: createWebHashHistory(import.meta.env.BASE_URL),
  routes: initialRoutes,
});

// 动态路由状态
let dynamicRoutesLoaded = false;
let routesLoadPromise: Promise<void> | null = null;
let originalAuthRoutes: RouteRecordRaw[] = []; // 保存原始路由树
let targetNavigation: string | null = null; // 目标导航路径（用于刷新时保存原路径）
let dynamicRouteNames: string[] = []; // 记录动态添加的路由名，用于重置时清理
let runtimeRoutes: RouteRecordRaw[] = [];
let menuRevision = 0;
let routeGeneration = 0;

// 递归收集所有路由的 name
function collectRouteNames(routes: RouteRecordRaw[]): string[] {
  return routes.flatMap(r => [
    ...(r.name ? [r.name as string] : []),
    ...(r.children ? collectRouteNames(r.children) : []),
  ]);
}

// 获取动态路由加载状态
function isDynamicRoutesReady() {
  return dynamicRoutesLoaded;
}

// 设置目标导航路径（供 guards 使用）
function setTargetNavigation(path: string) {
  if (!dynamicRoutesLoaded && !targetNavigation) {
    // 过滤掉 404 和通配符路径
    if (path !== '/404' && !path.startsWith('/:pathMatch')) {
      targetNavigation = path;
    }
  }
}

// 等待动态路由加载
function waitForRoutesReady(): Promise<void> {
  if (dynamicRoutesLoaded) {
    return Promise.resolve();
  }
  if (!routesLoadPromise) {
    initRoutes();
  }
  return routesLoadPromise || Promise.resolve();
}

// 初始化路由
async function initRoutes() {
  if (dynamicRoutesLoaded) return routesLoadPromise;
  if (routesLoadPromise) return routesLoadPromise;

  routesLoadPromise = (async () => {
    const generation = ++routeGeneration;
    menuLoadError.value = '';
    try {
      // 优先使用 targetNavigation（来自 guards），否则使用当前路由
      const restorePath = targetNavigation || router.currentRoute.value.path;

      const { constantRoutes, authRoutes, runtimeRoutes: runtime, initialRedirect } = await generateDynamicRoutes();

      if (generation !== routeGeneration) return;

      // 保存原始路由树，用于构建菜单
      originalAuthRoutes = authRoutes;
      runtimeRoutes = runtime;

      // 使用递归方式添加路由，保持父子关系
      addRouteWithChildren(router, authRoutes);

      // 记录本次动态添加的路由名，用于后续重置
      dynamicRouteNames = collectRouteNames(authRoutes);

      // 添加常量路由
      constantRoutes.forEach(route => {
        router.addRoute(route);
      });

      // 404 与兜底路由属于常量路由，始终保留，不参与会话动态路由清理。
      dynamicRoutesLoaded = true;

      // 默认跳转目标：有 AutoStartup 菜单时使用它，否则回到 /home
      const defaultHome = initialRedirect || '/home';

      // 判断路径是否属于"默认首页"（需要被 AutoStartup 替换）
      const isDefaultHomePath = (p: string) => !p || p === '/' || p === '/home';

      // 如果有待恢复的导航路径，先更新菜单，再恢复导航
      // 若恢复路径本身就是 /home，则替换为 AutoStartup 目标
      if (
        restorePath &&
        restorePath !== '/' &&
        restorePath !== '/login' &&
        restorePath !== '/404'
      ) {
        const target = isDefaultHomePath(restorePath) ? defaultHome : restorePath;
        targetNavigation = null;
        updateMenuFromRoutes(generation).finally(() => {
          if (generation !== routeGeneration) return;
          router.replace(target).catch(() => {});
        });
        return;
      }

      // 如果当前在 404 页，尝试回到首页
      const currentPath = router.currentRoute.value.path;
      if (currentPath === '/404' || currentPath === '/:pathMatch(.*)*') {
        targetNavigation = null;
        updateMenuFromRoutes(generation).finally(() => {
          if (generation !== routeGeneration) return;
          router.replace(defaultHome).catch(() => {});
        });
        return;
      }

      // 正常情况（当前停在 / 或 /home）：跳转到 defaultHome，更新菜单
      targetNavigation = null;
      if (initialRedirect && isDefaultHomePath(currentPath)) {
        updateMenuFromRoutes(generation).finally(() => {
          if (generation !== routeGeneration) return;
          router.replace(initialRedirect).catch(() => {});
        });
        return;
      }
      void updateMenuFromRoutes(generation);
    } catch (error) {
      if (generation !== routeGeneration) return;
      // 401：权限不足，跳转到登录页
      if (error instanceof UnauthorizedError) {
        const currentPath = router.currentRoute.value.path;

        // 获取全局配置
        const { getGlobalConfig } = await import('@/router/routes');
        const config = getGlobalConfig();

        // 标记动态路由加载结束
        dynamicRoutesLoaded = true;

        if (config.PublicLoginUrl) {
          // 如果配置了公共登录页，则跳转至公共登录页
          const redirectUrl = encodeURIComponent(window.location.href);
          const targetUrl = config.PublicLoginUrl.includes('?')
            ? `${config.PublicLoginUrl}&redirect=${redirectUrl}`
            : `${config.PublicLoginUrl}?redirect=${redirectUrl}`;

          window.location.href = targetUrl;
        } else {
          // 否则走自带的登录页
          const redirect =
            currentPath &&
            currentPath !== '/login' &&
            currentPath !== '/'
              ? `?redirect=${encodeURIComponent(currentPath)}`
              : '';
          router.replace(`/login${redirect}`).catch(() => {});
        }
        return;
      }

      console.error('[Router] 动态路由加载失败:', error);
      menuLoadError.value = error instanceof Error ? error.message : '请检查网络后重试';
      dynamicRoutesLoaded = true; // 本次尝试已结束，错误界面允许显式重试。
    }
  })();

  return routesLoadPromise;
}

// 更新菜单
async function updateMenuFromRoutes(generation: number, propagateError = false) {
  try {
    const { useMenuStore } = await import('@/layouts/modules/global-menu/store');
    if (generation !== routeGeneration) return;
    const menuStore = useMenuStore();

    // 使用原始路由树来构建菜单，避免 Vue Router 展平 children 导致的问题
    if (originalAuthRoutes.length === 0) {
      return;
    }

    // 过滤掉特殊的路由，并处理根路径下的子路由
    const validRoutes = originalAuthRoutes.flatMap(r => {
      // 1. 如果是根布局路由（path: '/'），且有 children，尝试提取 children 作为一级菜单
      if (r.path === '/' && r.children && r.children.length > 0) {
        // 过滤出未隐藏的子路由
        return r.children
          .filter(child => !child.meta?.hidden)
          .map(child => {
            // 确保 path 是绝对路径，以便菜单正确跳转
            const childPath = child.path.startsWith('/') ? child.path : `/${child.path}`;
            return {
              ...child,
              path: childPath,
            };
          });
      }

      // 2. 正常的顶层路由过滤
      const path = r.path || '';
      if (
        path !== '/' &&
        path !== '' &&
        !path.startsWith(':') &&
        !path.includes('*') &&
        r.meta?.hidden !== true
      ) {
        return [r];
      }
      return [];
    });

    menuStore.setMenuFromRoutes(validRoutes);
  } catch (e) {
    if (propagateError) throw e;
    console.warn('[Router] 更新菜单失败:', e);
  }
}

// 保存菜单只替换服务端和自动发现的路由。保留工作台布局、编辑器守卫、打开的标签和保活实例。
export async function refreshWorkspaceMenus(): Promise<void> {
  const generation = routeGeneration;
  const revision = ++menuRevision;
  const next = await generateDynamicRoutes();
  if (generation !== routeGeneration || revision !== menuRevision || !dynamicRoutesLoaded) return;

  // 先获取完整的可见菜单，再替换匹配器。请求失败时仍可使用原有导航。
  const replaceRuntime = (routes: RouteRecordRaw[]) => {
    for (const route of routes) router.addRoute(route);
  };
  const removeRuntime = (routes: RouteRecordRaw[]) => {
    for (const route of routes) {
      if (route.name && router.hasRoute(route.name)) router.removeRoute(route.name);
    }
  };
  removeRuntime(runtimeRoutes);
  try {
    replaceRuntime(next.runtimeRoutes);
  } catch (error) {
    removeRuntime(next.runtimeRoutes);
    replaceRuntime(runtimeRoutes);
    throw error;
  }
  runtimeRoutes = next.runtimeRoutes;
  originalAuthRoutes = next.authRoutes;
  dynamicRouteNames = collectRouteNames(originalAuthRoutes);
  await updateMenuFromRoutes(generation, true);
}

// 重置并重新加载动态路由（登录成功后调用）
export async function reloadDynamicRoutes(): Promise<void> {
  // 等待当前正在进行的路由加载完成，避免并发重置导致状态不一致
  if (routesLoadPromise) {
    await routesLoadPromise.catch(() => {});
  }
  routeGeneration++;

  // 登录账号可能与上一会话不同，先丢弃旧账号的菜单和标签。
  const { useMenuStore } = await import('@/layouts/modules/global-menu/store');
  useMenuStore().resetState();

  // 1. 清理上一会话的动态页面实例、远程 Vue 缓存和在途加载
  const { useTeleportManager } = await import('@/store/modules/teleport-manager');
  useTeleportManager().clearUserRuntime();
  usePageHostPilotStore().clear('logout');

  // 2. 清除本地缓存
  clearDynamicRoutesCache();

  // 3. 移除已动态添加的路由，还原为初始状态
  dynamicRouteNames.forEach(name => {
    if (router.hasRoute(name)) {
      router.removeRoute(name);
    }
  });
  dynamicRouteNames = [];
  runtimeRoutes = [];
  originalAuthRoutes = [];

  // 4. 重置标志，允许重新加载
  dynamicRoutesLoaded = false;
  routesLoadPromise = null;

  // 5. 重新初始化
  await initRoutes();
}

// 清除动态路由状态（仅用于退出登录，不重新请求菜单接口）
export function clearDynamicRoutesState(): void {
  menuLoadError.value = '';
  targetNavigation = null;
  routeGeneration++;
  clearDynamicRoutesCache();

  dynamicRouteNames.forEach(name => {
    if (router.hasRoute(name)) {
      router.removeRoute(name);
    }
  });
  dynamicRouteNames = [];
  runtimeRoutes = [];
  originalAuthRoutes = [];

  dynamicRoutesLoaded = false;
  routesLoadPromise = null;
}

// 设置路由守卫
setupRouteGuards(router);

export default router;

// 导出路由类型和状态函数
export type { RouteRecordRaw };
export { isDynamicRoutesReady, waitForRoutesReady, setTargetNavigation };
