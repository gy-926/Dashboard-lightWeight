import { expect, test } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { mockApi } from './mock-api';

test.beforeEach(async ({page}) => mockApi(page));

test('the lab preserves real SFC, iframe and UMD instances and releases only the selected page', async ({ page }) => {
  const errors: string[] = [];
  const compiler: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('request', request => {
    if (/vendor-sfc-loader|vue3-sfc-loader/.test(request.url())) compiler.push(request.url());
  });
  await page.goto('/#/home');
  const intro = page.locator('.home-lab');
  await intro.getByRole('button', { name: 'iframe', exact: true }).click();
  await intro.getByRole('button', { name: '体验历史报告' }).click();
  const lab = page.locator('.runtime-lab');
  const tab = (name: string) => lab.locator('.lab-nav').getByRole('button', { name: new RegExp(name) });
  const frame = lab.frameLocator('iframe[title="历史报告查询"]');
  const query = frame.locator('[name=keyword]');
  await query.fill('聚酯');
  await expect(frame.locator('summary:visible')).toHaveCount(1);
  await tab('消息联调').click();
  await lab.getByRole('button', { name: /计数加一/ }).click();
  await expect(lab.locator('.history-list')).toContainText('已更新计数');
  expect(compiler).toEqual([]);
  await tab('样品登记').click();
  const field = lab.locator('[name=sampleName]');
  await field.fill('留样测试');
  await expect(page.locator('.tab-dirty')).toHaveCount(1);
  expect(compiler).toHaveLength(1);
  await page.locator('.tab-link').filter({hasText:'首页'}).click();
  await expect(lab).toBeHidden();
  await intro.getByRole('button', { name: '体验历史报告' }).click();
  await expect(query).toHaveValue('聚酯');
  await tab('样品登记').click();
  await expect(field).toHaveValue('留样测试');
  await lab.getByRole('button', { name: '刷新实例' }).click();
  await expect(field).toHaveValue('');
  await expect(page.locator('.tab-dirty')).toHaveCount(0);
  await expect(lab.locator('.history-list')).toContainText('已销毁 · 刷新');
  await lab.getByRole('button', { name: '关闭实例' }).click();
  await expect(field).toHaveCount(0);
  await lab.getByRole('button', { name: '重新打开样品登记' }).click();
  await expect(field).toBeVisible();
  await tab('历史报告').click();
  await expect(query).toHaveValue('聚酯');
  await page.locator('.tab-link').filter({hasText:'首页'}).click();
  await page.getByRole('button', { name: '关闭页面保活', exact: true }).click();
  await expect(lab).toHaveCount(0);
  expect(compiler).toHaveLength(1);
  expect(errors).toEqual([]);
});

test('home favorites, recent pages, theme preview and module links', async ({ page }) => {
  await page.goto('/#/home');
  const shortcuts = page.locator('.shortcuts');
  const favorite = shortcuts.getByRole('button', { name: '收藏页面保活' });
  await favorite.click();
  await page.reload();
  await shortcuts.getByText('我的收藏').click();
  await expect(favorite).toHaveAttribute('aria-pressed','true');
  await favorite.click();
  await expect(shortcuts.getByText(/点亮星标/)).toBeVisible();
  const list = page.locator('.runtime-components');
  await list.getByText('主题切换').click();
  const theme = page.getByRole('dialog', {name: '主题切换示例'});
  await expect(theme.locator('.kivii-demo-lib-wrapper')).toBeVisible();
  await theme.getByRole('button',{name:'关闭主题示例'}).click();
  await list.getByText('页面交互').click();
  await expect(page).toHaveURL(/umd-showcase\?demo=interaction$/);
  await page.locator('.tab-link').filter({hasText:'首页'}).click();
  await shortcuts.getByText('最近访问').click();
  await expect(shortcuts.locator('.open-shortcut')).toContainText('UMD 运行示例');
});

test('UMD events, filtered CSV export, cached examples and measured reload', async ({page}) => {
  await page.goto('/#/umd-showcase?demo=workspace');
  const view = page.locator('.showcase-page');
  const input = view.getByLabel('搜索模块');
  await input.fill('客户');
  await expect(view.locator('tbody tr')).toHaveCount(1);
  const download = page.waitForEvent('download');
  await view.getByRole('button', { name: '导出 CSV' }).click();
  const csv = readFileSync(await (await download).path(), 'utf8');
  expect(csv).toContain('客户洞察');
  expect(csv).not.toContain('历史报告');
  await view.getByRole('button', {name: '页面交互'}).click();
  await view.getByLabel('宿主消息').fill('这是宿主消息');
  await view.getByRole('button', {name: '发送给组件'}).click();
  await expect(view.locator('output')).toContainText('组件已收到宿主消息');
  await view.getByLabel('发送内容').fill('这是组件消息');
  await view.getByRole('button', {name: '发送给宿主'}).click();
  await expect(view.locator('output')).toContainText('这是组件消息');
  await view.getByRole('button', {name:'业务工作台'}).click();
  await expect(input).toHaveValue('客户');
  await view.getByRole('button', {name:'重置筛选'}).click();
  await expect(input).toHaveValue('');
  await view.getByRole('button', {name: '运行概览'}).click();
  await expect(view.locator('.measurement li.success')).toHaveCount(3);
  await view.getByText('技术详情').click();
  await view.getByRole('button', {name: '重新加载示例'}).click();
  await expect(view.locator('.measurement')).toContainText('第 2 次');
  await expect(view.locator('.measurement li.success')).toHaveCount(3);
  await expect(page.locator('.tab-item').filter({hasText:'UMD 运行示例'})).toHaveCount(1);
});

test('a failed showcase script can be retried without stale requests or duplicate stages', async ({ page }) => {
  let attempts = 0;
  await page.route('**/umd-showcase/kivii-runtime-showcase.umd.js*', route => {
    attempts++;
    return attempts === 1
      ? route.fulfill({ status: 503, body: '', contentType: 'application/javascript' })
      : route.continue();
  });
  await page.goto('/#/umd-showcase');
  const view = page.locator('.showcase-page');
  await expect(view.getByRole('alert')).toContainText('示例加载失败');
  await view.getByRole('button', { name: '重试加载' }).click();
  await expect(view.locator('.measurement li.success')).toHaveCount(3);
  await expect(view.locator('.status')).toContainText('加载成功');
  await expect(view.getByRole('alert')).toHaveCount(0);
  await expect(page.locator('script[src*="__showcase_run"]')).toHaveCount(0);
  expect(attempts).toBe(2);
});
