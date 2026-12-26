import type { Page } from '@playwright/test';

export async function mockApi(page: Page) {
  await page.route(
    url => url.pathname.startsWith('/api/'),
    async route => {
      const path = new URL(route.request().url()).pathname;
      let result: unknown = null;
      if (path === '/api/auth/refresh' || path === '/api/auth/login')
        result = {
          accessToken: 'a'.repeat(43),
          expiresIn: 900,
          user: { id: 'admin', email: 'admin@example.com', name: 'Admin', role: 'super_admin' },
        };
      else if (path.endsWith('/me/roles'))
        result = [{ kvid: 'admin', code: 'admin', name: '管理员' }];
      else if (path.endsWith('/menus/runtime'))
        result = {
          MenuRoot: { Kvid: 'root', Title: 'Workspace' },
          MenusMain: { Results: [], Total: 0 },
        };
      else if (path.endsWith('/admin/menu-config'))
        result = {
          roots: [
            {
              kvid: 'root',
              title: '工作台',
              display_name: '工作台',
              internal_code: 'umdDashboard',
              parameters: {},
            },
          ],
          menus: [
            {
              kvid: 'page',
              parent_kvid: null,
              menu_root_kvid: 'root',
              title: '示例页面',
              display_name: '示例页面',
              type: 'Page',
              sort_order: 0,
              function_kvid: 'feature',
              parameters: {},
              is_active: true,
            },
          ],
          functions: [{ kvid: 'feature', title: '功能', handler: '/demo', is_active: true }],
        };
      else if (path.endsWith('/admin/permissions'))
        result = {
          roles: [],
          roleFunctions: [],
          userRoles: [],
          users: [],
          departments: [],
          departmentFunctions: [],
        };
      else if (path === '/api/files' && route.request().method() === 'GET') result = [];
      else if (path.endsWith('/umd-versions') || path === '/api/dashboard-functions') result = [];
      else if (route.request().method() !== 'GET') result = route.request().postDataJSON();
      await route.fulfill({ json: { status: 200, message: 'success', Results: result } });
    }
  );
}
