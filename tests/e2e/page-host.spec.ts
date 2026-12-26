import { expect, test, type Page } from '@playwright/test';

const rootKvid = 'E2E-ROOT';
const firstKvid = 'E2E-PAGE-A';
const secondKvid = 'E2E-PAGE-B';
const umdKvid = 'E2E-PAGE-UMD';
const vueKvid = 'E2E-PAGE-VUE';
const firstPath = `/${rootKvid}/${firstKvid}`;
const secondPath = `/${rootKvid}/${secondKvid}`;
const umdPath = `/${rootKvid}/${umdKvid}`;
const vuePath = `/${rootKvid}/${vueKvid}`;

async function installPageHostFixtures(page: Page, extraPages = 0) {
  await page.addInitScript(() => {
    window.uiGlobalConfig = {
      InternalCode: 'page-host-e2e',
      IsAuthenticated: true,
      UseWindowOrigin: true,
      Parameters: {},
    };
    window.b64_md5 = value => `e2e-${value}`;
  });

  await page.route(
    url => url.pathname.startsWith('/api/'),
    async route => {
      const path = new URL(route.request().url()).pathname;
      let result: unknown = null;
      if (path === '/api/auth/refresh' || path === '/api/auth/login') {
        result = {
          accessToken: 'a'.repeat(43),
          expiresIn: 900,
          user: { id: 'e2e-user', name: 'E2E', email: 'e2e@example.com', role: 'super_admin' },
        };
      } else if (path.endsWith('/me/roles')) {
        result = [{ kvid: 'admin', code: 'admin', name: '管理员' }];
      } else if (path.endsWith('/menus/runtime')) {
        result = {
          MenuRoot: { Kvid: 'E2E-MENU-ROOT', Title: 'E2E Root' },
          MenusMain: {
            Results: [
              { Kvid: rootKvid, Title: 'E2E 页面', Type: 'Folder', ParentKvid: null },
              {
                Kvid: firstKvid,
                ParentKvid: rootKvid,
                Title: '表单页面 A',
                Type: 'Page',
                FunctionKvid: 'FUNCTION-A',
                Handler: '/e2e/page-a.html',
              },
              {
                Kvid: secondKvid,
                ParentKvid: rootKvid,
                Title: '表单页面 B',
                Type: 'Page',
                FunctionKvid: 'FUNCTION-B',
                Handler: '/e2e/page-b.html',
              },
              {
                Kvid: umdKvid,
                ParentKvid: rootKvid,
                Title: 'UMD 表单页面',
                Type: 'Page',
                FunctionKvid: 'FUNCTION-UMD',
                Handler: '<E2EUmdForm />',
                Remark: '/e2e/e2e-umd.js',
              },
              {
                Kvid: vueKvid,
                ParentKvid: rootKvid,
                Title: '远程 Vue 表单',
                Type: 'Page',
                FunctionKvid: 'remote-form.vue',
                Handler: '/e2e/remote-form.vue',
              },
              ...Array.from({ length: extraPages }, (_, index) => ({
                Kvid: `E2E-LIMIT-${index}`,
                ParentKvid: rootKvid,
                Title: `容量页面 ${index + 1}`,
                Type: 'Page',
                FunctionKvid: `function-limit-${index}`,
                Handler: `/e2e/page-limit-${index}.html`,
              })),
            ],
            Total: 5 + extraPages,
          },
        };
      }
      await route.fulfill({ json: { status: 200, message: 'success', Results: result } });
    }
  );
  await page.route('**/e2e/protected.json', route =>
    route.fulfill({ status: 401, json: { message: 'expired' } })
  );

  await page.route('**/e2e/e2e-umd.js*', route =>
    route.fulfill({
      contentType: 'application/javascript',
      body: `(() => {
        const component = {
          name: 'E2EUmdForm',
          setup() {
            const draft = window.Vue.ref('');
            const mountId = Math.random().toString(36).slice(2);
            return () => window.Vue.h('div', { 'data-umd-mount-id': mountId }, [
              window.Vue.h('input', {
                id: 'umd-draft',
                value: draft.value,
                onInput: event => { draft.value = event.target.value; },
              }),
            ]);
          },
        };
        window.__KIVII_UMD_REGISTRY__ ??= { byUrl: {}, byFileName: {} };
        window.__KIVII_UMD_REGISTRY__.byFileName['e2e-umd.js'] = {
          E2EUmdForm: component,
          manifest: { fileName: 'e2e-umd.js' },
        };
      })();`,
    })
  );

  await page.route('**/e2e/remote-form.vue', route =>
    route.fulfill({
      contentType: 'text/plain',
      body: `<script setup>
import { ref } from 'vue'
const draft = ref('')
const mountId = Math.random().toString(36).slice(2)
</script>
<template>
  <div class="e2e-remote-style-marker" :data-vue-mount-id="mountId">
    <input id="vue-draft" v-model="draft" />
  </div>
</template>
<style>
.e2e-remote-style-marker { color: rgb(1, 2, 3); }
</style>`,
    })
  );

  await page.route('**/e2e/page-*.html', async route => {
    const isFirst = route.request().url().includes('page-a');
    await route.fulfill({
      contentType: 'text/html',
      headers: {
        'Cross-Origin-Embedder-Policy': 'credentialless',
        'Cross-Origin-Opener-Policy': 'same-origin',
        'Cross-Origin-Resource-Policy': 'same-origin',
      },
      body: `<!doctype html><html><body>
        <label>${isFirst ? 'A' : 'B'}<input id="draft" value=""></label>
        <script>
          window.mountId = Math.random().toString(36).slice(2);
          document.body.dataset.mountId = window.mountId;
        </script>
      </body></html>`,
    });
  });

}

async function diagnosticSummary(page: Page) {
  return page.evaluate(() => window.__KIVII_PAGE_HOST_DIAGNOSTICS__?.summary());
}

test.beforeEach(async ({ page }) => {
  await installPageHostFixtures(page);
  await page.goto(`/entry/page-host-e2e#${firstPath}`);
  await expect(page.locator('#page-host-root iframe')).toHaveCount(1);
  await expect.poll(async () => (await diagnosticSummary(page))?.hosted).toBeGreaterThan(0);
});

test('keeps form state while switching tabs and destroys the instance on close', async ({
  page,
}) => {
  const firstFrame = page.frameLocator(`iframe[src$="/e2e/page-a.html"]`);
  await firstFrame.locator('#draft').fill('unfinished form');

  await page.goto(`/entry/page-host-e2e#${secondPath}`);
  await expect(page.locator('#page-host-root iframe')).toHaveCount(2);
  await page.goto(`/entry/page-host-e2e#${firstPath}`);

  await expect(firstFrame.locator('#draft')).toHaveValue('unfinished form');

  const destroyBefore = (await diagnosticSummary(page))?.destroy ?? 0;
  const firstTab = page.locator('.tab-item', { hasText: '表单页面 A' });
  await firstTab.locator('.tab-close-btn').click();

  await expect(page.locator(`iframe[src$="/e2e/page-a.html"]`)).toHaveCount(0);
  await expect.poll(async () => (await diagnosticSummary(page))?.destroy).toBe(destroyBefore + 1);
});

test('refresh rebuilds the active PageHost instance exactly once', async ({ page }) => {
  const frame = page.frameLocator(`iframe[src$="/e2e/page-a.html"]`);
  await frame.locator('#draft').fill('will be cleared');
  const mountIdBefore = await frame.locator('body').getAttribute('data-mount-id');
  const destroyBefore = (await diagnosticSummary(page))?.destroy ?? 0;

  await page.getByTitle('刷新当前页').click();

  await expect.poll(async () => (await diagnosticSummary(page))?.destroy).toBe(destroyBefore + 1);
  await expect(frame.locator('#draft')).toHaveValue('');
  await expect
    .poll(async () => frame.locator('body').getAttribute('data-mount-id'))
    .not.toBe(mountIdBefore);
  await expect(page.locator('#page-host-root iframe')).toHaveCount(1);
});

test('keeps a Hosted UMD component alive across tab switches and destroys it on close', async ({
  page,
}) => {
  await page.goto(`/entry/page-host-e2e#${umdPath}`);
  const umdInput = page.locator('#page-host-root #umd-draft');
  await umdInput.fill('unfinished UMD form');
  const mountIdBefore = await page.locator('[data-umd-mount-id]').getAttribute('data-umd-mount-id');

  await page.goto(`/entry/page-host-e2e#${firstPath}`);
  await page.goto(`/entry/page-host-e2e#${umdPath}`);

  await expect(umdInput).toHaveValue('unfinished UMD form');
  await expect(page.locator('[data-umd-mount-id]')).toHaveAttribute(
    'data-umd-mount-id',
    mountIdBefore!
  );

  const destroyBefore = (await diagnosticSummary(page))?.destroy ?? 0;
  const umdTab = page.locator('.tab-item', { hasText: 'UMD 表单页面' });
  await umdTab.locator('.tab-close-btn').click();

  await expect(page.locator('#page-host-root #umd-draft')).toHaveCount(0);
  await expect.poll(async () => (await diagnosticSummary(page))?.destroy).toBe(destroyBefore + 1);
});

test('body teleported UMD dialogs appear above hosted page content', async ({ page }) => {
  await page.goto(`/entry/page-host-e2e#${umdPath}`);
  await expect(page.locator('#page-host-root #umd-draft')).toBeVisible();

  const topElementId = await page.evaluate(() => {
    const overlay = document.createElement('div');
    overlay.id = 'e2e-umd-dialog';
    overlay.style.cssText = 'position: fixed; inset: 0; z-index: 50; background: rgba(0,0,0,.4)';
    document.body.appendChild(overlay);
    const input = document.querySelector('#page-host-root #umd-draft')!;
    const bounds = input.getBoundingClientRect();
    const topElement = document.elementFromPoint(
      bounds.left + bounds.width / 2,
      bounds.top + bounds.height / 2
    );
    overlay.remove();
    return topElement?.id;
  });

  expect(topElementId).toBe('e2e-umd-dialog');
});

test('close all destroys every hosted page through the public tab menu', async ({ page }) => {
  await page.goto(`/entry/page-host-e2e#${secondPath}`);
  await expect(page.locator('#page-host-root [data-page-host-instance]')).toHaveCount(2);
  await page.goto(`/entry/page-host-e2e#${umdPath}`);
  await expect(page.locator('#page-host-root [data-page-host-instance]')).toHaveCount(3);
  const destroyBefore = (await diagnosticSummary(page))?.destroy ?? 0;

  await page.locator('.tab-item', { hasText: 'UMD 表单页面' }).click({ button: 'right' });
  await page.getByText('关闭所有', { exact: true }).click();

  await expect(page.locator('#page-host-root [data-page-host-instance]')).toHaveCount(0);
  await expect.poll(async () => (await diagnosticSummary(page))?.destroy).toBe(destroyBefore + 3);
});

test('loads the SFC compiler only when a remote Vue page opens', async ({ page }) => {
  const compilerRequests: string[] = [];
  page.on('request', request => {
    if (/vendor-sfc-loader|vue3-sfc-loader/.test(new URL(request.url()).pathname)) {
      compilerRequests.push(request.url());
    }
  });

  // The initial iframe and a hosted UMD must not preload the remote SFC compiler.
  await page.reload();
  await expect(page.locator('#page-host-root iframe')).toHaveCount(1);
  await page.goto(`/entry/page-host-e2e#${umdPath}`);
  await expect(page.locator('#page-host-root #umd-draft')).toBeVisible();
  expect(compilerRequests).toEqual([]);

  await page.goto(`/entry/page-host-e2e#${vuePath}`);
  await expect(page.locator('#page-host-root #vue-draft')).toBeVisible();
  expect(compilerRequests.length).toBeGreaterThan(0);
});

test('keeps a remote Vue instance alive and removes its scoped resources on close', async ({
  page,
}) => {
  await page.goto(`/entry/page-host-e2e#${vuePath}`);
  const vueInput = page.locator('#page-host-root #vue-draft');
  await vueInput.fill('unfinished remote Vue form');
  const componentRoot = page.locator('[data-vue-mount-id]');
  const mountIdBefore = await componentRoot.getAttribute('data-vue-mount-id');
  const hasRemoteStyle = () =>
    page.evaluate(() =>
      Array.from(document.head.querySelectorAll('style')).some(style =>
        style.textContent?.includes('e2e-remote-style-marker')
      )
    );
  await expect.poll(hasRemoteStyle).toBe(true);

  await page.goto(`/entry/page-host-e2e#${firstPath}`);
  await page.goto(`/entry/page-host-e2e#${vuePath}`);

  await expect(vueInput).toHaveValue('unfinished remote Vue form');
  await expect(componentRoot).toHaveAttribute('data-vue-mount-id', mountIdBefore!);

  const destroyBefore = (await diagnosticSummary(page))?.destroy ?? 0;
  const vueTab = page.locator('.tab-item', { hasText: '远程 Vue 表单' });
  await vueTab.locator('.tab-close-btn').click();

  await expect(page.locator('#page-host-root #vue-draft')).toHaveCount(0);
  await expect.poll(async () => (await diagnosticSummary(page))?.destroy).toBe(destroyBefore + 1);
  await expect.poll(hasRemoteStyle).toBe(false);
});

test('normal logout destroys every PageHost instance and clears the session tabs', async ({
  page,
}) => {
  await page.goto(`/entry/page-host-e2e#${vuePath}`);
  await page.goto(`/entry/page-host-e2e#${umdPath}`);
  await expect(page.locator('#page-host-root [data-page-host-instance]')).toHaveCount(3);
  const destroyBefore = (await diagnosticSummary(page))?.destroy ?? 0;

  await page.evaluate(() => {
    localStorage.setItem('DYNAMIC_ROUTES_CACHE', 'stale-routes');
    localStorage.setItem('kivii-tabs', 'stale-tabs');
    localStorage.setItem('kivii-theme', JSON.stringify({ primaryColor: '#10b981', showFooter: true }));
    localStorage.setItem('kivii-umd-menu-config', '{"example":{"enabled":false,"components":{}}}');
    localStorage.setItem('other-app-data', 'keep-local');
    sessionStorage.setItem('other-app-data', 'keep-session');
  });

  await page.getByRole('button', { name: 'E2E', exact: true }).hover();
  await page.getByText('退出登录', { exact: true }).click();

  await expect(page).toHaveURL(/#\/login$/);
  await expect(page.locator('#page-host-root [data-page-host-instance]')).toHaveCount(0);
  await expect.poll(async () => (await diagnosticSummary(page))?.destroy).toBe(destroyBefore + 3);
  await expect(page.locator('.tab-item')).toHaveCount(0);
  await expect.poll(() => page.evaluate(() => window.uiGlobalConfig?.IsAuthenticated)).toBe(false);
  expect(await page.evaluate(() => ({
    routes: localStorage.getItem('DYNAMIC_ROUTES_CACHE'),
    tabs: localStorage.getItem('kivii-tabs'),
    theme: JSON.parse(localStorage.getItem('kivii-theme') || '{}'),
    umd: localStorage.getItem('kivii-umd-menu-config'),
    local: localStorage.getItem('other-app-data'),
    session: sessionStorage.getItem('other-app-data'),
    user: window.uiGlobalConfig?.CurrentUser,
  }))).toEqual({
    routes: null,
    tabs: null,
    theme: { primaryColor: '#10b981', showFooter: true },
    umd: '{"example":{"enabled":false,"components":{}}}',
    local: 'keep-local',
    session: 'keep-session',
    user: null,
  });
});

test('401 relogin clears stale persistence and rebuilds the current PageHost page', async ({
  page,
}) => {
  const firstFrame = page.frameLocator(`iframe[src$="/e2e/page-a.html"]`);
  await firstFrame.locator('#draft').fill('stale session form');
  const mountIdBefore = await firstFrame.locator('body').getAttribute('data-mount-id');
  await page.evaluate(() => {
    localStorage.setItem('DYNAMIC_ROUTES_CACHE', 'stale-routes');
    localStorage.setItem('kivii-tabs', 'stale-tabs');
  });

  await page.evaluate(() => fetch('/e2e/protected.json'));
  await expect(page.getByText('登录已过期', { exact: true })).toBeVisible();
  await page.getByPlaceholder('请输入邮箱').fill('e2e@example.com');
  await page.getByPlaceholder('请输入密码').fill('e2e-password');

  const reloaded = page.waitForEvent('framenavigated', frame => frame === page.mainFrame());
  await page.getByRole('button', { name: '重新登录' }).click();
  await reloaded;

  await expect(page).toHaveURL(new RegExp(`#${firstPath}$`));
  await expect(page.locator('#page-host-root iframe')).toHaveCount(1);
  await expect(firstFrame.locator('#draft')).toHaveValue('');
  await expect
    .poll(async () => firstFrame.locator('body').getAttribute('data-mount-id'))
    .not.toBe(mountIdBefore);
  await expect
    .poll(() =>
      page.evaluate(() => ({
        routes: localStorage.getItem('DYNAMIC_ROUTES_CACHE'),
        tabs: localStorage.getItem('kivii-tabs'),
      }))
    )
    .not.toEqual({ routes: 'stale-routes', tabs: 'stale-tabs' });
  await expect
    .poll(() =>
      page.evaluate(() => ({
        routes: localStorage.getItem('DYNAMIC_ROUTES_CACHE'),
        tabs: localStorage.getItem('kivii-tabs'),
      }))
    )
    .toEqual({ routes: null, tabs: null });
});

test('Bridge and menu tabs share navigation semantics without losing query or fragment', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  const target = `${secondPath}?filter=active#details`;
  expect(await page.evaluate(path => window.kivii!.openTab.openPath(path), target)).toBe(true);
  await expect(page.frameLocator('iframe[src$="/e2e/page-b.html"]:visible').locator('#draft')).toBeVisible();
  expect(new URL(page.url()).hash).toBe(`#${target}`);
  await expect(page.locator('.tab-item', { hasText: '表单页面 B' })).toHaveCount(1);

  expect(await page.evaluate(kvid => window.kivii!.openTab.openByKvid(kvid), firstKvid)).toBe(true);
  await expect(page.frameLocator('iframe[src$="/e2e/page-a.html"]').locator('#draft')).toBeVisible();
  expect(new URL(page.url()).hash).toBe(`#${firstPath}`);
  expect(await page.evaluate(path => window.kivii!.openTab.openPath(path, { activateExisting: false }), secondPath)).toBe(true);
  expect(new URL(page.url()).hash).toBe(`#${firstPath}`);

  // PageHost 按 query 区分实例；切回无参数路径时验证当前可见实例，标签仍按 path 去重。
  await page.locator('.tab-item', { hasText: '表单页面 B' }).click();
  await expect(page.frameLocator('iframe[src$="/e2e/page-b.html"]:visible').locator('#draft')).toBeVisible();
  await expect(page.locator('.tab-item', { hasText: '表单页面 B' })).toHaveCount(1);
  const currentUrl = page.url();
  expect(await page.evaluate(() => window.kivii!.openTab.openByKvid('missing-kvid'))).toBe(false);
  expect(page.url()).toBe(currentUrl);
  expect(errors).toEqual([]);
});

test('caps resident pages at 15 while preserving switching, refresh and reopening after close', async ({ page }) => {
  await installPageHostFixtures(page, 16);
  await page.reload();
  const residents = page.locator('#page-host-root [data-page-host-instance]');
  await expect(residents).toHaveCount(1);
  const firstFrame = page.frameLocator('iframe[src$="/e2e/page-a.html"]');
  await firstFrame.locator('#draft').fill('preserve at capacity');
  for (let index = 0; index < 14; index++) {
    await page.evaluate(path => { window.location.hash = `#${path}`; }, `/${rootKvid}/E2E-LIMIT-${index}`);
    await expect(residents).toHaveCount(index + 2);
  }
  const before = page.url();
  const tabCount = await page.locator('.tab-item').count();
  const blockedPath = `/${rootKvid}/E2E-LIMIT-14`;
  expect(await page.evaluate(path => window.kivii!.openTab.openPath(path), blockedPath)).toBe(false);
  await expect(page.getByRole('alert')).toHaveText(/页面驻留已达上限（15 个），请关闭未使用标签。/);
  expect(page.url()).toBe(before);
  await page.getByRole('button', { name: '关闭驻留上限提示' }).click();
  await page.evaluate(path => { window.location.hash = `#${path}`; }, blockedPath);
  await expect(page.getByRole('alert')).toBeVisible();
  await expect(page).toHaveURL(before);
  await expect(residents).toHaveCount(15);
  await expect(page.locator('.tab-item')).toHaveCount(tabCount);
  await expect(page.locator('.tab-item').filter({ has: page.getByText('容量页面 15', { exact: true }) })).toHaveCount(0);

  await page.locator('.tab-item', { hasText: '表单页面 A' }).click();
  await expect(firstFrame.locator('#draft')).toHaveValue('preserve at capacity');
  const mountBefore = await firstFrame.locator('body').getAttribute('data-mount-id');
  await page.getByRole('button', { name: '刷新当前页', exact: true }).click();
  await expect.poll(() => firstFrame.locator('body').getAttribute('data-mount-id')).not.toBe(mountBefore);
  await expect(residents).toHaveCount(15);
  await page.locator('.tab-item').filter({ has: page.getByText('容量页面 1', { exact: true }) }).locator('.tab-close-btn').click();
  await expect(residents).toHaveCount(14);
  await expect(page.getByRole('alert')).toHaveCount(0);
  expect(await page.evaluate(path => window.kivii!.openTab.openPath(path), blockedPath)).toBe(true);
  await expect(residents).toHaveCount(15);
  await expect(page.locator('.tab-item').filter({ has: page.getByText('容量页面 15', { exact: true }) })).toHaveCount(1);
});

test('menu server failure shows an error and retry restores the requested page', async ({ page }) => {
  let failing = true;
  await page.route('**/api/dashboard-admin/menus/runtime?**', route =>
    failing ? route.fulfill({ status: 503, json: { message: '菜单服务暂时不可用' } }) : route.fallback()
  );
  await page.reload();
  await expect(page.getByRole('alert')).toContainText('菜单加载失败');
  await expect(page.getByRole('alert')).toContainText('菜单服务暂时不可用');
  failing = false;
  await page.getByRole('button', { name: '重新加载菜单', exact: true }).click();
  await expect(page.getByText('菜单加载失败', { exact: true })).toHaveCount(0);
  await expect(page.locator('#page-host-root iframe')).toHaveCount(1);
  await expect(page).toHaveURL(new RegExp(`#${firstPath}$`));
});

test('stalled UMD load ends with a retry and does not fall back to a second loader', async ({ page }) => {
  await page.clock.install();
  let stalled = true;
  await page.route('**/e2e/e2e-umd.js*', route => stalled ? undefined : route.fallback());
  const requested = page.waitForRequest('**/e2e/e2e-umd.js*');
  await page.goto(`/entry/page-host-e2e#${umdPath}`);
  await requested;
  await page.clock.fastForward(15001);
  await expect(page.getByRole('alert')).toContainText('UMD 脚本加载超时');
  stalled = false;
  await page.getByRole('button', { name: '重新加载页面', exact: true }).click();
  await expect(page.locator('#page-host-root #umd-draft')).toBeVisible();
  await expect(page.getByText('页面加载中...', { exact: true })).toHaveCount(0);
});

test('menu request timeout is visible and retry can recover', async ({ page }) => {
  await page.clock.install();
  let stalled = true;
  await page.route('**/api/dashboard-admin/menus/runtime?**', route => stalled ? undefined : route.fallback());
  const requested = page.waitForRequest('**/api/dashboard-admin/menus/runtime?**');
  await page.reload();
  await requested;
  await page.clock.fastForward(15001);
  await expect(page.getByRole('alert')).toContainText('菜单加载超时');
  stalled = false;
  await page.getByRole('button', { name: '重新加载菜单', exact: true }).click();
  await expect(page.locator('#page-host-root iframe')).toHaveCount(1);
});

test('menu 401 with expired refresh session returns to login instead of an empty workspace', async ({ page }) => {
  await page.route('**/api/dashboard-admin/menus/runtime?**', route => route.fulfill({ status: 401, json: { message: 'expired' } }));
  let refreshes = 0;
  await page.route('**/api/auth/refresh', route => ++refreshes === 1 ? route.fallback() : route.fulfill({ status: 401, json: { message: 'expired' } }));
  await page.reload();
  await expect(page).toHaveURL(/#\/login/);
  await expect(page.getByPlaceholder('请输入邮箱')).toBeVisible();
  await expect(page.getByText('菜单加载失败', { exact: true })).toHaveCount(0);
});

test('runtime monitor can reopen, refresh and release a hosted page', async ({ page }) => {
  const frame = page.frameLocator('iframe[src$="/e2e/page-a.html"]');
  const monitor = page.locator('.runtime-monitor');
  const button = (name: string) => monitor.getByRole('button', {name, exact: true});
  const inspect = () => page.goto('/entry/page-host-e2e#/runtime-monitor');
  await frame.locator('#draft').fill('kept');
  await inspect();
  await expect(monitor.locator('.residents')).toContainText('业务 1 · 演示 0');
  await button('打开表单页面 A').click();
  await expect(frame.locator('#draft')).toHaveValue('kept');
  await inspect();
  await button('刷新表单页面 A').click();
  await button('确认刷新').click();
  await expect(page).toHaveURL(new RegExp(`#${firstPath}$`));
  await expect(frame.locator('#draft')).toHaveValue('');
  await inspect();
  await button('关闭表单页面 A实例').click();
  await button('确认关闭').click();
  await expect(page.locator('#page-host-root iframe')).toHaveCount(0);
  await expect(monitor.getByText('暂无驻留实例')).toBeVisible();
});
