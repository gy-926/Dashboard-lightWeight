import { expect, test } from '@playwright/test';
import { mockApi } from './mock-api';

test.beforeEach(async ({ page }) => mockApi(page));

test('module details scope the preview and a filtered change stays local across reloads', async ({ page }) => {
  const writes: string[] = [];
  page.on('request', request => {
    if (request.method() !== 'GET' && request.url().includes('/api/dashboard-')) writes.push(request.url());
  });
  await page.goto('/#/umd-management');
  await page.locator('.module-row').getByRole('button', { name: '详情' }).click();
  await page.locator('.module-drawer').getByRole('button', { name: 'UMD 菜单配置' }).click();
  await expect(page).toHaveURL(/#\/umd-menu-config\?library=.+/);
  const view = page.locator('.umd-menu-config');
  const overview = view.getByRole('checkbox', { name: '显示 RuntimeOverview' });
  const preview = view.getByRole('region', { name: '菜单预览' });
  await expect(overview).toBeChecked();
  await expect(preview).toContainText('未开启自动菜单');
  await view.getByRole('searchbox').fill('runtimeoverview');
  await expect(view.getByRole('checkbox')).toHaveCount(1);
  await view.getByRole('button', { name: '隐藏匹配项' }).click();
  await expect(overview).not.toBeChecked();
  await expect(preview).not.toContainText('Runtime 能力概览');
  await expect(preview).toContainText('宿主通信实验');
  await page.reload();
  await expect(overview).not.toBeChecked();
  await view.getByRole('button', { name: '重置当前库' }).click();
  await expect(overview).toBeChecked();
  await preview.locator('li').filter({ hasText: 'Runtime 能力概览' }).getByRole('link', { name: '打开示例' }).click();
  await expect(page).toHaveURL(/#\/umd-showcase\?demo=overview$/);
  expect(writes).toEqual([]);
});

test('installed menu previews receive local theme colors and solid icons inside the sandbox', async ({ page }) => {
  await page.route('**/dashboard-functions/umd-versions', route => route.fulfill({
    json: { status: 200, Results: [{
      id: 'mod', name: '报表库', module_key: 'Reports', version: '1.0.0',
      manifest: { components: ['Report'] }, is_current: true, file_available: true,
      sourceUrl: '/report.umd.js',
    }] },
  }));
  await page.route('**/report.umd.js*', route => route.fulfill({
    contentType: 'application/javascript',
    body: `window.Reports = {
      manifest: {libName: 'Reports', components: ['Report']},
      Report: { render: () => Vue.h('button', {style:'background: var(--color-primary)'}, [
        Vue.h('i', {class:'fas fa-moon'}), '切换主题'
      ]) }
    };`,
  }));
  await page.goto('/#/umd-menu-config?library=Reports');
  await page.getByRole('button', { name: '预览组件' }).click();
  const frame = page.getByRole('dialog', { name: '组件预览' }).locator('iframe');
  await expect(frame).toHaveAttribute('sandbox', 'allow-scripts');
  const button = frame.contentFrame().getByRole('button', { name: /切换主题/ });
  await expect(button).toHaveCSS('background-color', 'rgb(0, 47, 167)');
  await expect.poll(() => button.locator('i').evaluate(async el => {
    await document.fonts.ready;
    return el.clientWidth > 0 && document.fonts.check(getComputedStyle(el).font);
  })).toBe(true);
});

test('menu search locates a row, icon selection updates the preview, and the row links to the original feature', async ({ page }) => {
  await page.route('**/api/dashboard-functions', route => route.fulfill({
    json: { status: 200, Results: [
      { kvid: 'feature', title: '功能', render_type: 'webview', source_type: 'manual', handler: '/demo' },
      { kvid: 'other', title: '功能', render_type: 'webview', source_type: 'manual', handler: '/other' },
    ] },
  }));
  await page.goto('/#/system/menu-config');
  const editor = page.locator('.menu-config');
  await editor.getByRole('searchbox').fill('示例');
  await editor.getByRole('complementary', { name: '菜单树' }).getByText('示例页面').click();
  const row = editor.locator('.mc-function.located');
  await expect(row).toContainText('/demo');
  await editor.getByRole('button', { name: '选择菜单图标' }).click();
  const icons = page.getByRole('dialog', { name: '选择图标' });
  await icons.getByRole('searchbox').fill('统计');
  await icons.getByRole('button', { name: '统计' }).click();
  await icons.getByRole('button', { name: '使用图标' }).click();
  await editor.getByRole('button', { name: '预览菜单' }).click();
  const preview = page.getByRole('dialog', { name: '菜单预览' });
  await expect(preview.locator('.fa-chart-pie')).toBeVisible();
  await page.keyboard.press('Escape');
  await row.getByRole('link').click();
  await page.getByRole('button', { name: '放弃更改' }).click();
  await expect(page).toHaveURL(/#\/system\/feature-list\?feature=feature$/);
  await expect(page.locator('.feature-row')).toHaveCount(1);
  await expect(page.locator('.feature-row')).toContainText('/demo');
});

test('menu drafts survive preview, canceled switches and canceled tab closures', async ({ page }) => {
  await page.goto('/#/home');
  await page.getByRole('navigation', { name: '主菜单' }).getByRole('button', { name: 'UMD 菜单配置' }).click();
  await page.evaluate(() => { location.hash = '#/system/menu-config'; });
  const editor = page.locator('.menu-config');
  const name = editor.locator('.field-input').first();
  await expect(name).toHaveValue('工作台');
  await name.fill('工作台草稿');
  await editor.getByRole('button', { name: '预览菜单' }).click();
  const preview = page.getByRole('dialog', { name: '菜单预览' });
  await expect(preview).toContainText('工作台草稿');
  await expect(preview).toContainText('示例页面');
  await preview.getByRole('button', { name: '关闭预览' }).click();

  const prompt = page.getByRole('dialog', { name: '放弃未保存的更改？' });
  const tabs = page.locator('.tab-strip .tab-item');
  for (const trigger of ['node', 'single', 'all']) {
    if (trigger === 'node') await editor.getByRole('button', { name: '新建子目录' }).click();
    else if (trigger === 'single') await page.getByRole('button', { name: '关闭菜单配置', exact: true }).click();
    else {
      await page.getByRole('button', { name: '标签操作', exact: true }).click();
      await page.getByRole('button', { name: '关闭所有', exact: true }).click();
    }
    await prompt.getByRole('button', { name: '取消', exact: true }).click();
    await expect(name).toHaveValue('工作台草稿');
    await expect(tabs).toHaveCount(3);
    await expect(page).toHaveURL(/#\/system\/menu-config$/);
  }
  await page.getByRole('button', { name: '关闭菜单配置', exact: true }).click();
  await prompt.getByRole('button', { name: '放弃更改' }).click();
  await expect(tabs).toHaveCount(2);
  await expect(page).toHaveURL(/#\/umd-menu-config$/);
});

test('navigation sync retries without resaving and opens a page bound directly to the root', async ({ page }) => {
  let label = '原入口';
  let writes = 0;
  let offline = false;
  await page.route('**/api/dashboard-admin/menus/runtime**', async route => {
    if (offline) return route.fulfill({ status: 503, json: { message: '模拟同步失败' } });
    const menu = { Kvid: 'page', Title: label, Type: 'Page', FunctionKvid: 'feature', Handler: '/admin-demo.html' };
    await route.fulfill({ json: { status: 200, Results: {
      MenuRoot: { Kvid: 'root', Title: '工作台' }, MenusMain: { Results: [menu], Total: 1 },
    } } });
  });
  await page.route('**/api/dashboard-admin/admin/menus', async route => {
    const record = route.request().postDataJSON();
    writes++;
    label = record.display_name;
    offline = true;
    await route.fulfill({ json: { status: 200, Results: record } });
  });
  await page.route('**/admin-demo.html', route => route.fulfill({
    contentType: 'text/html', body: '<input aria-label="live" value="loaded" />',
  }));

  await page.goto('/#/system/menu-config');
  const nav = page.getByRole('navigation', { name: '主菜单' });
  const editor = page.locator('.menu-config');
  await expect(nav.getByRole('button', { name: '原入口' })).toBeVisible();
  await editor.getByText('示例页面', { exact: true }).first().dblclick();
  const input = editor.getByPlaceholder('显示名称', { exact: true });
  await input.fill('更新后的入口');
  await input.press('Enter');
  await expect(editor.getByRole('alert')).toContainText('导航同步失败');
  await expect(nav.getByRole('button', { name: '原入口' })).toBeVisible();
  offline = false;
  await editor.getByRole('button', { name: '重试同步' }).click();
  await expect(nav.getByRole('button', { name: '原入口' })).toHaveCount(0);
  await nav.getByRole('button', { name: '更新后的入口' }).click();
  await expect(page).toHaveURL(/#\/page$/);
  await expect(page.frameLocator('iframe[src*="admin-demo.html"]').getByLabel('live')).toHaveValue('loaded');
  await expect(page.locator('.tab-strip .tab-link')).toContainText(['菜单配置', '更新后的入口']);
  expect(writes).toBe(1);
});
