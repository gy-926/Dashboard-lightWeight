import { expect, test } from '@playwright/test';
import { mockApi } from './mock-api';

test.beforeEach(async ({ page }) => mockApi(page));

test('keyboard search opens a page, recalls it and runs a quick action', async ({ page }) => {
  await page.goto('/#/home');
  await expect(page.getByRole('button', { name: '搜索功能', exact: true })).toBeVisible();
  const search = page.getByRole('dialog', { name: '搜索功能' });
  const input = search.getByRole('combobox');
  const selected = search.getByRole('option', { selected: true });

  await page.keyboard.press('Control+k');
  await expect(input).toBeFocused();
  await input.fill('/umd-');
  await expect(selected).toContainText('UMD 模块管理');
  await input.press('ArrowDown');
  await expect(selected).toContainText('UMD 运行示例');
  await input.press('ArrowUp');
  await expect(selected).toContainText('UMD 模块管理');
  await input.press('ArrowDown');
  await input.press('Enter');
  await expect(search).not.toBeVisible();
  await expect(page).toHaveURL(/#\/umd-showcase$/);

  await page.keyboard.press('Control+k');
  await expect(input).toHaveValue('');
  await expect(search.getByText('最近访问', { exact: true })).toBeVisible();
  await expect(selected).toContainText('UMD 运行示例');
  await input.fill('切换暗色模式');
  await expect(selected).toContainText('切换暗色模式');
  await input.press('Enter');
  await expect(search).not.toBeVisible();
  await expect(page.locator('html')).toHaveClass(/dark/);
  await expect(page).toHaveURL(/#\/umd-showcase$/);

  await page.keyboard.press('Control+k');
  await expect(input).toBeFocused();
  await input.press('Escape');
  await expect(search).not.toBeVisible();
});

test('dragging preserves the active page and pinned tabs survive closing all', async ({ page }) => {
  await page.goto('/#/home');
  const nav = page.getByRole('navigation', { name: '主菜单' });
  const tabs = page.locator('.tab-strip .tab-link');
  const demo = page.locator('.tab-item').filter({ hasText: 'UMD 运行示例' });
  const management = page.locator('.tab-item').filter({ hasText: 'UMD 模块管理' });
  const actions = page.getByRole('group', { name: '标签操作' });

  await nav.getByRole('button', { name: 'UMD 运行示例', exact: true }).click();
  await expect(demo).toBeVisible();
  await nav.getByRole('button', { name: 'UMD 模块管理', exact: true }).click();
  await expect(tabs).toHaveText(['首页', 'UMD 运行示例', 'UMD 模块管理']);

  await management.dragTo(demo, { sourcePosition: { x: 6, y: 12 } });
  await expect(tabs).toHaveText(['首页', 'UMD 模块管理', 'UMD 运行示例']);
  await expect(management.locator('.tab-link')).toHaveAttribute('aria-current', 'page');
  await expect(page).toHaveURL(/#\/umd-management$/);

  await demo.click({ button: 'right' });
  await actions.getByRole('button', { name: '固定标签' }).click();
  await expect(tabs).toHaveText(['首页', 'UMD 运行示例', 'UMD 模块管理']);
  await page.getByRole('button', { name: '标签操作', exact: true }).click();
  await actions.getByRole('button', { name: '关闭所有' }).click();
  await expect(tabs).toHaveText(['首页', 'UMD 运行示例']);
  await expect(page).toHaveURL(/#\/umd-showcase$/);

  await demo.getByRole('button', { name: '取消固定UMD 运行示例' }).click();
  await demo.getByRole('button', { name: '关闭UMD 运行示例' }).click();
  await expect(tabs).toHaveText(['首页']);
  await expect(page).toHaveURL(/#\/home$/);
});

test('compact mode previews the actual toolbar and tab height and survives reload', async ({ page }) => {
  await page.goto('/#/home');
  const toolbar = page.locator('.hub-toolbar');
  const strip = page.locator('.tab-strip');
  const settings = page.getByRole('button', { name: '主题设置', exact: true });
  const drawer = page.getByRole('dialog', { name: '主题设置' });
  const compact = drawer.getByRole('switch', { name: '紧凑模式' });
  const toolbarHeight = await toolbar.evaluate(el => el.clientHeight);
  const stripHeight = await strip.evaluate(el => el.clientHeight);

  await settings.click();
  await expect(compact).not.toBeChecked();
  await drawer.getByText('紧凑模式', { exact: true }).click();
  await expect(compact).toBeChecked();
  await expect(page.locator('html')).toHaveAttribute('data-density', 'compact');
  await expect.poll(() => toolbar.evaluate(el => el.clientHeight)).toBeLessThan(toolbarHeight);
  await expect.poll(() => strip.evaluate(el => el.clientHeight)).toBeLessThan(stripHeight);
  await expect(drawer).toBeVisible();
  await drawer.getByRole('button', { name: '确定' }).click();

  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('data-density', 'compact');
  await settings.click();
  await expect(compact).toBeChecked();
  await compact.press('Space');
  await expect(compact).not.toBeChecked();
  await expect.poll(() => toolbar.evaluate(el => el.clientHeight)).toBe(toolbarHeight);
  await expect.poll(() => strip.evaluate(el => el.clientHeight)).toBe(stripHeight);
});

test('workspace content keeps 20px side margins on wide and narrow screens', async ({ page }) => {
  for (const [name, selector] of [
    ['home', '.hub-home'],
    ['umd-showcase', '.showcase-page'],
    ['runtime-lab?page=iframe', '.lab-grid'],
    ['runtime-monitor', '.runtime-monitor'],
    ['umd-management', '.module-center'],
    ['umd-menu-config', '.umd-menu-config'],
    ['system/feature-list', '.feature-page'],
    ['system/menu-config', '.menu-config'],
    ['system/file-storage', 'main > .space-y-6:has(h1)'],
  ]) {
    await page.goto('/#/' + name);
    const content = page.locator(selector).first();
    await expect(content).toBeVisible();
    if (name === 'system/file-storage') await expect(content.getByText('还没有上传文件')).toBeVisible();
    for (const width of [1920, 390]) {
      await page.setViewportSize({ width, height: 900 });
      await expect.poll(() => content.evaluate(element => {
        const parent = element.closest('.workspace-scroll')!;
        const container = parent.getBoundingClientRect();
        const rect = element.getBoundingClientRect();
        return [
          Math.round(rect.left - container.left),
          Math.round(container.left + parent.clientWidth - rect.right),
          parent.scrollWidth - parent.clientWidth,
          element.matches('.admin-page') ? element.scrollWidth - element.clientWidth : 0,
        ];
      }), { message: name + ' at ' + width }).toEqual([20, 20, 0, 0]);
    }
  }
});
