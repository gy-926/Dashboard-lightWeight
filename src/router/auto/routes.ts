import type { RouteRecordRaw } from 'vue-router';

// 手动配置的业务路由（禁用 auto-router）；404 等常量路由由 getStaticRoutes 统一提供。
export const autoRoutes: RouteRecordRaw[] = [
  {
    path: '/',
    name: 'root',
    component: () => import('../../layouts/base-layout/index.vue'),
    redirect: '/home',
    meta: {
      hidden: true,
    },
    children: [
      {
        path: 'home',
        name: 'home',
        component: () => import('../../views/home.vue'),
        meta: {
          title: '首页',
          icon: 'fa-home',
        },
      },

      {
        path: 'umd-management',
        name: 'umd-management',
        component: () => import('../../views/umd-management/index.vue'),
        meta: {
          title: 'UMD 模块管理',
          icon: 'fa-cubes',
        },
      },
      {
        path: 'umd-showcase',
        name: 'umd-showcase',
        component: () => import('../../views/umd-showcase/index.vue'),
        meta: {
          title: 'UMD 运行示例',
          icon: 'fa-flask-vial',
        },
      },
      {
        path: 'runtime-lab',
        name: 'runtime-lab',
        component: () => import('../../views/runtime-lab/index.vue'),
        meta: { title: '页面保活', icon: 'fa-layer-group' },
      },
      {
        path: 'runtime-monitor',
        name: 'runtime-monitor',
        component: () => import('../../views/runtime-monitor/index.vue'),
        meta: { title: '运行时监控', icon: 'fa-chart-line' },
      },
      {
        path: 'umd-menu-config',
        name: 'umd-menu-config',
        component: () => import('../../views/umd-menu-config/index.vue'),
        meta: {
          title: 'UMD 菜单配置',
          icon: 'fa-sliders-h',
        },
      },
      {
        path: 'blank',
        name: 'blank',
        component: () => import('../../views/blank.vue'),
        meta: {
          title: '暂无内容',
          hidden: true,
        },
      },
      {
        path: 'system',
        name: 'system',
        component: () => import('../../layouts/passthrough-layout/index.vue'),
        redirect: '/system/feature-list',
        meta: {
          title: '系统功能',
          icon: 'fa-cog',
          passthrough: true,
          requiresSuperAdmin: true,
        },
        children: [
          {
            path: 'feature-list',
            name: 'feature-list',
            component: () => import('../../views/feature-list/index.vue'),
            meta: {
              title: '功能列表',
              icon: 'fa-list-alt',
            },
          },
          {
            path: 'user-list',
            name: 'user-list',
            component: () => import('../../views/user-list/index.vue'),
            meta: {
              title: '用户列表',
              icon: 'fa-users',
            },
          },
          {
            path: 'organization',
            name: 'organization',
            component: () => import('../../views/organization/index.vue'),
            meta: {
              title: '组织机构',
              icon: 'fa-sitemap',
            },
          },
          {
            path: 'menu-config',
            name: 'menu-config',
            component: () => import('../../views/menu-config/index.vue'),
            meta: {
              title: '菜单配置',
              icon: 'fa-sitemap',
            },
          },
          {
            path: 'file-storage',
            name: 'file-storage',
            component: () => import('../../views/file-storage/index.vue'),
            meta: {
              title: '文件存储',
              icon: 'fa-hard-drive',
            },
          },
        ],
      },
      {
        path: 'iframe-page',
        name: 'iframe-page',
        component: () => import('../../views/_builtin/iframe-page/index.vue'),
        meta: {
          title: 'Iframe 页面',
          hidden: true,
        },
        children: [
          {
            path: 'detail/:url(.*)',
            name: 'iframe-page-detail',
            component: () => import('../../views/_builtin/iframe-page/index.vue'),
            props: route => ({
              url: route.params.url as string,
              kvid: (route.query.kvid as string) || '',
              type: (route.query.type as string) || 'webview',
              routeQuery: route.query as Record<string, string>,
            }),
            meta: {
              title: 'Iframe 详情页',
              hidden: true,
              keepAlive: true,
            },
          },
        ],
      },
    ],
  },
];

export default autoRoutes;
