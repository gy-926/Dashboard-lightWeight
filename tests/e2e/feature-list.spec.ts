import { expect, test, type Page } from '@playwright/test';
import { mockApi } from './mock-api';

async function prepare(page: Page) {
  await mockApi(page);
  const features = [
    {
      kvid: 'report', title: '报告查询', handler: '<ReportList />', parameters: { limit: 10 },
      render_type: 'umd', source_type: 'umd', source_module: 'QualityCenter', source_component: 'ReportList',
      is_active: true, sort_order: 1,
    },
    {
      kvid: 'history', title: '历史查询', handler: '/history', parameters: {},
      render_type: 'webview', source_type: 'manual', source_module: '', source_component: '',
      is_active: false, sort_order: 2,
    },
  ];
  let grants = { roleKvids: ['ordinary'], departmentIds: ['east'] };
  const writes: { path: string; method: string; body: unknown }[] = [];
  await page.route('**/api/dashboard-admin/admin/permissions', route => route.fulfill({
    json: { Results: {
      roles: [{ kvid: 'ordinary', code: 'user', name: '普通用户', is_active: true }],
      users: [], userRoles: [],
      roleFunctions: grants.roleKvids.map(role_kvid => ({ role_kvid, function_kvid: 'report' })),
      departments: [
        { id: 'east', parent_id: null, name: '东区', is_active: true },
        { id: 'west', parent_id: null, name: '西区', is_active: true },
      ],
      departmentFunctions: grants.departmentIds.map(department_id => ({ department_id, function_kvid: 'report' })),
    } },
  }));
  await page.route('**/api/dashboard-functions**', async route => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    const method = request.method();
    if (method === 'GET') return route.fulfill({ json: { Results: features } });
    const body = request.postData() ? request.postDataJSON() : undefined;
    writes.push({ path, method, body });
    if (path.endsWith('/access')) grants = body;
    if (method === 'DELETE') {
      const index = features.findIndex(item => path.endsWith('/' + item.kvid));
      if (index >= 0) features.splice(index, 1);
    }
    if (method === 'PATCH') {
      const item = features.find(item => path.endsWith('/' + item.kvid));
      if (item) item.is_active = body.is_active;
    }
    return route.fulfill({ json: { Results: body ?? null } });
  });
  await page.goto('/#/system/feature-list');
  await expect(page.locator('.feature-row')).toHaveCount(2);
  return writes;
}

test('feature filters combine instantly and the access shortcut only writes grants', async ({ page }) => {
  const writes = await prepare(page);
  const list = page.locator('.feature-page');
  const rows = list.locator('.feature-row');
  await list.getByRole('searchbox').fill('qualitycenter');
  await expect(rows).toHaveCount(1);
  await list.getByLabel('渲染类型').selectOption('umd');
  await list.getByLabel('来源类型').selectOption('umd');
  await list.getByLabel('启用状态').selectOption('enabled');
  await list.getByLabel('授权状态').selectOption('granted');
  await expect(rows).toHaveCount(1);
  await list.getByLabel('授权状态').selectOption('none');
  await expect(rows).toHaveCount(0);
  await list.getByRole('button', { name: '重置', exact: true }).click();
  await expect(rows).toHaveCount(2);

  await rows.first().getByRole('button', { name: '设置授权' }).click();
  const drawer = page.getByRole('dialog', { name: '设置授权' });
  await expect(drawer.getByText('报告查询', { exact: true })).toBeVisible();
  await expect(drawer.locator('textarea')).toHaveCount(0);
  await expect(drawer.getByLabel('允许普通用户访问')).toBeChecked();
  await drawer.getByLabel('西区').check();
  await drawer.getByRole('button', { name: '保存授权' }).click();
  await expect(drawer).not.toBeVisible();
  await expect(rows.first()).toContainText('2 个部门');
  expect(writes).toEqual([{
    path: '/api/dashboard-functions/report/access', method: 'PUT',
    body: { roleKvids: ['ordinary'], departmentIds: ['east', 'west'] },
  }]);
});

test('feature edits guard dismissal, keep JSON and avoid page overflow on mobile', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  const writes = await prepare(page);
  const list = page.locator('.feature-page');
  expect(await list.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
  await list.locator('.feature-row').first().getByRole('button', { name: '编辑', exact: true }).click();
  const drawer = page.getByRole('dialog', { name: '编辑功能' });
  const json = drawer.locator('textarea');
  await json.fill('{"count":0}');
  await drawer.getByRole('button', { name: '格式化 JSON' }).click();
  await expect(json).toHaveValue('{\n  "count": 0\n}');
  expect(await drawer.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
  await page.keyboard.press('Escape');
  const discard = page.getByRole('dialog', { name: '放弃未保存的修改？' });
  await discard.getByRole('button', { name: '取消' }).click();
  await expect(json).toHaveValue('{\n  "count": 0\n}');
  await drawer.getByRole('button', { name: '取消' }).click();
  await discard.getByRole('button', { name: '放弃修改' }).click();
  await expect(drawer).not.toBeVisible();
  expect(writes).toEqual([]);
});

test('feature status uses PATCH and deletion needs explicit confirmation', async ({ page }) => {
  const writes = await prepare(page);
  const row = page.locator('.feature-row').filter({ hasText: '历史查询' });
  await row.getByRole('button', { name: '启用 历史查询' }).click();
  await expect(row.getByRole('button', { name: '停用 历史查询' })).toBeEnabled();
  const confirmation = page.getByRole('dialog', { name: '删除功能？' });
  await row.getByRole('button', { name: '删除' }).click();
  await confirmation.getByRole('button', { name: '取消' }).click();
  expect(writes).toEqual([{ path: '/api/dashboard-functions/history', method: 'PATCH', body: { is_active: true } }]);
  await row.getByRole('button', { name: '删除' }).click();
  await confirmation.getByRole('button', { name: '确认删除' }).click();
  await expect(row).toHaveCount(0);
  expect(writes[1]).toMatchObject({ method: 'DELETE', path: '/api/dashboard-functions/history' });
});

test('menu links select a feature by ID, show its readable name and clear on reset', async ({ page }) => {
  await prepare(page);
  await page.goto('/#/system/feature-list?feature=report');
  const list = page.locator('.feature-page');
  const rows = list.locator('.feature-row');
  await expect(rows).toHaveCount(1);
  await expect(rows).toContainText('报告查询');
  await expect(list.getByRole('searchbox')).toHaveValue('报告查询');
  await list.getByRole('button', { name: '重置', exact: true }).click();
  await expect(rows).toHaveCount(2);
  await expect(page).toHaveURL(/#\/system\/feature-list$/);
});
