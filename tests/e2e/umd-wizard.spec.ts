import { expect, test } from '@playwright/test';
import { mockApi } from './mock-api';

test.beforeEach(async ({ page }) => mockApi(page));

test('the built-in UMD demo mounts in isolation and completes without uploading', async ({ page }) => {
  const writes: string[] = [];
  page.on('request', request => {
    if (request.method() === 'POST' && request.url().includes('dashboard-functions')) writes.push(request.url());
  });
  await page.goto('/#/umd-management');
  await page.getByRole('button', { name: '接入模块' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('button', { name: '使用内置示例' }).click();
  await expect(dialog.getByText(/4 个组件/)).toBeVisible();
  await expect(dialog.getByText(/已加载 3\./)).toBeVisible();
  await dialog.getByRole('button', { name: '下一步，预览组件' }).click();
  const frame = dialog.locator('iframe');
  await expect(frame).toHaveAttribute('sandbox', 'allow-scripts');
  const preview = frame.contentFrame();
  await expect(preview.getByText('双向通信', {exact: true})).toBeVisible();
  await preview.getByRole('button', { name: /计数加一/ }).click();
  await expect(preview.getByText('count-change → 1')).toBeVisible();
  await dialog.getByRole('button', { name: '完成演示' }).click();
  await expect(dialog.getByText('接入演示已完成')).toBeVisible();
  await expect(dialog.getByText(/未写入服务器/)).toBeVisible();
  expect(writes).toEqual([]);
  await dialog.getByRole('button', { name: '前往菜单配置' }).click();
  await expect(page).toHaveURL(/#\/(?:system\/menu-config|umd-menu-config)/);
});

const sample = `
window.__WIZARD_TEST__ = true;
window.Demo = {
  manifest: {
    libName: 'LocalPanel', version: '1.0.0', peerDependencies: { vue: '^3.0.0' },
    componentsDetailed: [{ name: 'Panel', zhName: '面板' }, { name: 'Bar' }]
  },
  Panel: { setup() {
    const n = Vue.ref(0);
    return () => Vue.h('button', { onClick: () => n.value++ }, 'Clicks ' + n.value);
  } },
  Bar: { render() { return Vue.h('p', 'Second panel') } }
};`;

test('a real file requires a unique version, selection and consent before a multipart import', async ({ page }) => {
  const uploads: Buffer[] = [];
  await page.route('**/dashboard-functions/umd-versions', route => route.fulfill({
    json: { status: 200, Results: [{
      id: 'old', name: 'LocalPanel', module_key: 'LocalPanel', version: '1.0.0',
      manifest: {}, is_current: true, file_available: true, sourceUrl: '/old.umd.js',
    }] },
  }));
  await page.route('**/dashboard-functions/import-umd', route => {
    uploads.push(route.request().postDataBuffer()!);
    return route.fulfill({ json: { status: 200, Results: { imported: 1, version: '1.0.1' } } });
  });
  await page.goto('/#/umd-management');
  await page.getByRole('button', { name: '接入模块' }).click();
  const dialog = page.getByRole('dialog');
  const chooseFile = (code: string) => dialog.locator('input[type=file]').setInputFiles({
    name: 'fixture.umd.js', mimeType: 'text/javascript', buffer: Buffer.from(code),
  });
  await chooseFile(sample);
  const next = dialog.getByRole('button', { name: '下一步，预览组件' });
  await expect(dialog.getByText(/版本 1.0.0 已存在/)).toBeVisible();
  await expect(next).toBeDisabled();
  await dialog.getByLabel('版本号').fill('1.0.1');
  await next.click();
  const preview = dialog.locator('iframe').contentFrame();
  await preview.getByRole('button', { name: 'Clicks 0' }).click();
  await expect(preview.getByRole('button', { name: 'Clicks 1' })).toBeVisible();
  await dialog.getByRole('button', { name: 'Bar' }).click();
  await expect(preview.getByText('Second panel')).toBeVisible();
  expect(await page.evaluate(() => '__WIZARD_TEST__' in window)).toBe(false);
  const submit = dialog.getByRole('button', { name: '确认接入' });
  await expect(submit).toBeDisabled();
  await dialog.getByRole('checkbox', { name: '选择 Panel' }).check();
  await expect(submit).toBeDisabled();
  expect(uploads).toHaveLength(0);
  await dialog.getByRole('checkbox', { name: /我信任/ }).check();
  await submit.click();
  await expect(dialog.getByText('模块已接入')).toBeVisible();
  expect(uploads).toHaveLength(1);
  const body = uploads[0]!.toString('utf8');
  expect(body).toContain('filename="fixture.umd.js"');
  expect(body).toContain('name="version"\r\n\r\n1.0.1');
  const selected = body.match(/name="components"\r\n\r\n(.+)\r\n/)?.[1];
  expect(JSON.parse(selected!)).toEqual([expect.objectContaining({ name: 'Panel' })]);
});

test('unavailable external dependencies block import', async ({ page }) => {
  await page.goto('/#/umd-management');
  await page.getByRole('button', { name: '接入模块' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.locator('input[type=file]').setInputFiles({
    name: 'missing.umd.js', mimeType: 'text/javascript',
    buffer: Buffer.from(sample.replace('LocalPanel', 'NewPanel').replace('vue:', 'notInstalled:')),
  });
  await expect(dialog.getByText('缺少依赖')).toBeVisible();
  await expect(dialog.getByRole('button', { name: '下一步，预览组件' })).toBeDisabled();
});

test('mobile remote import handles CORS failures and reads once without credentials', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 740 });
  const source = 'https://external.example.test/panel.js';
  let reads = 0;
  await page.route(source, async route => {
    const headers = await route.request().allHeaders();
    expect(headers.authorization).toBeUndefined();
    expect(headers.cookie).toBeUndefined();
    expect(headers.referer).toBeUndefined();
    reads++;
    if (reads === 1) return route.abort('failed');
    await route.fulfill({
      contentType: 'application/javascript', headers: { 'Access-Control-Allow-Origin': '*' },
      body: sample,
    });
  });
  await page.goto('/#/umd-management');
  await page.getByRole('button', { name: '接入模块' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('远程地址').fill(source);
  await dialog.getByRole('button', { name: '读取远程文件' }).click();
  await expect(dialog.getByRole('alert')).toContainText('CORS');
  await dialog.getByRole('button', { name: '读取远程文件' }).click();
  await dialog.getByRole('button', { name: '下一步，预览组件' }).click();
  await expect(dialog.locator('iframe').contentFrame().getByText('Clicks 0')).toBeVisible();
  expect(await dialog.evaluate(element => element.scrollWidth <= element.clientWidth)).toBe(true);
  await dialog.getByRole('button', { name: '上一步' }).click();
  await dialog.getByRole('button', { name: '下一步，预览组件' }).click();
  expect(reads).toBe(2);
});

test('module details can preview a specific installed component without enabling import', async ({ page }) => {
  await page.route('**/dashboard-functions/umd-versions', route => route.fulfill({
    json: { status: 200, Results: [{
      id: 'installed', name: 'LocalPanel', module_key: 'LocalPanel', version: '1.0.0',
      manifest: { components: ['Panel', 'Bar'] }, is_current: true, file_available: true,
      sourceUrl: '/installed.umd.js',
    }] },
  }));
  await page.route('**/installed.umd.js*', route => route.fulfill({
    contentType: 'application/javascript', body: sample,
  }));
  await page.goto('/#/umd-management');
  await page.getByRole('button', { name: 'LocalPanel' }).click();
  await page.getByRole('button', { name: '预览 Bar' }).click();
  const dialog = page.getByRole('dialog', { name: '组件预览' });
  await expect(dialog.locator('iframe').contentFrame().getByText('Second panel')).toBeVisible();
  await expect(dialog.getByRole('checkbox')).toHaveCount(0);
  await expect(dialog.getByRole('button', { name: '确认接入' })).toHaveCount(0);
  await dialog.getByRole('button', { name: '关闭', exact: true }).click();
  await page.getByRole('button', { name: '接入模块' }).click();
  await expect(page.getByText('拖放 UMD 文件到这里')).toBeVisible();
});

test('ECharts packages load a separate chart runtime inside the sandbox', async ({ page }) => {
  await page.goto('/#/umd-management');
  await page.getByRole('button', { name: '接入模块' }).click();
  const dialog = page.getByRole('dialog');
  const charts = sample.replace("vue: '^3.0.0'", "vue: '^3.0.0', echarts: '*'")
    .replace("'Second panel'", "'ECharts ' + echarts.version + ' ' + typeof echarts.init");
  await dialog.locator('input[type=file]').setInputFiles({
    name: 'charts.umd.js', mimeType: 'text/javascript', buffer: Buffer.from(charts),
  });
  await expect(dialog.locator('.dependency').filter({ hasText: 'ECharts' })).toContainText(/已加载 \d+\./);
  await dialog.getByRole('button', { name: '下一步，预览组件' }).click();
  await dialog.getByRole('button', { name: 'Bar' }).click();
  await expect(dialog.locator('iframe').contentFrame().getByText(/ECharts [\d.]+ function/)).toBeVisible();
});

test('duplicate declarations, collisions with other active modules and render failures are actionable', async ({ page }) => {
  await page.route('**/dashboard-functions/umd-versions', route => route.fulfill({
    json: { status: 200, Results: [{
      id: 'report', name: 'Report', module_key: 'Report', version: '1.0.0',
      manifest: { components: ['Panel'] }, is_current: true, file_available: true, sourceUrl: '/reports.umd.js',
    }] },
  }));
  await page.goto('/#/umd-management');
  await page.getByRole('button', { name: '接入模块' }).click();
  const dialog = page.getByRole('dialog');
  const pick = (code: string) => dialog.locator('input[type=file]').setInputFiles({
    name: 'example.umd.js', mimeType: 'text/javascript', buffer: Buffer.from(code),
  });
  await pick(sample.replace("name: 'Bar'", "name: 'Panel'"));
  await expect(dialog.getByRole('alert')).toContainText('多次声明了组件 Panel');
  await pick(sample);
  await expect(dialog.getByRole('alert')).toContainText('名称已被其他模块使用');
  await dialog.getByRole('button', { name: '上一步' }).click();
  await pick(sample.replaceAll('Panel', 'Other').replace('const n = Vue.ref(0);', "throw Error('bad render');"));
  await dialog.getByRole('button', { name: '下一步，预览组件' }).click();
  await expect(dialog.getByRole('alert')).toContainText('预览失败');
  await dialog.getByRole('checkbox', { name: '选择 Other' }).check();
  await dialog.getByRole('checkbox', { name: /我信任/ }).check();
  const submit = dialog.getByRole('button', { name: '确认接入' });
  await expect(submit).toBeDisabled();
  await dialog.getByRole('button', { name: 'Bar' }).click();
  await expect(dialog.locator('iframe').contentFrame().getByText('Second panel')).toBeVisible();
  await expect(dialog.getByRole('alert')).toContainText('所选组件预览失败');
  await expect(submit).toBeDisabled();
  await dialog.getByRole('checkbox', { name: '选择 Other' }).uncheck();
  await dialog.getByRole('checkbox', { name: '选择 Bar' }).check();
  await expect(submit).toBeEnabled();
});

test('ordinary accounts can preview a file without requesting administrator APIs', async ({ page }) => {
  const requests: string[] = [];
  page.on('request', request => {
    if (/\/dashboard-functions\/(umd-versions|import-umd)/.test(request.url())) requests.push(request.url());
  });
  await page.route('**/api/auth/refresh', route => route.fulfill({ json: {
    status: 200, Results: {
      accessToken: 'a'.repeat(43), expiresIn: 900,
      user: { id: 'visitor', email: 'visitor@example.com', name: 'Visitor', role: 'user' },
    },
  }}));
  await page.goto('/#/umd-management');
  const center = page.locator('.module-center');
  await center.getByRole('button', {name: '体验模块接入'}).click();
  await expect(center.getByRole('alert')).toHaveCount(0);
  await expect(center.getByText('服务器已启用')).toHaveCount(0);
  const dialog = page.getByRole('dialog');
  await dialog.locator('input[type=file]').setInputFiles({
    name: 'local.umd.js', mimeType: 'text/javascript', buffer: Buffer.from(sample),
  });
  await expect(dialog.getByText(/不会查询或更改服务器版本/)).toBeVisible();
  await dialog.getByRole('button', {name:'下一步，预览组件'}).click();
  await expect(dialog.locator('iframe').contentFrame().getByText('Clicks 0')).toBeVisible();
  await expect(dialog.getByRole('button', {name:'确认接入'})).toHaveCount(0);
  await dialog.getByRole('button', {name:'完成演示'}).click();
  await expect(dialog.getByText(/未写入服务器/)).toBeVisible();
  await expect(dialog.getByRole('button', {name:'前往菜单配置'})).toHaveCount(0);
  await dialog.getByRole('button', {name:'查看运行示例'}).click();
  await expect(page).toHaveURL(/#\/umd-showcase$/);
  expect(requests).toEqual([]);
});
