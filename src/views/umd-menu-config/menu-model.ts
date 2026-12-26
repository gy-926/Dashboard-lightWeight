import type { MenuItem } from '@/layouts/modules/global-menu/types';
import { demoPath, linkedMenus, statusLabels, type ModuleRow } from '../umd-management/modules';

const metadata = new Set([
  'default', 'install', 'manifest', 'componentsMap', 'componentsDetailed', 'version',
  '__esModule', 'VueDemoComponent', 'injectStyles', '_injectStyles', 'injectCss',
]);

export function libraryKey(row: ModuleRow) {
  // Use exactly the same runtime identity as the sidebar's umdLibrary metadata.
  return row.runtime?.name || String(row.manifest.zhName || row.manifest.libName || row.moduleKey || row.name);
}

export function matchesLibrary(row: ModuleRow, name: string) {
  return [libraryKey(row), row.moduleKey, row.name].includes(name);
}

function statusReason(row: ModuleRow): string {
  switch (row.status) {
    case 'error': return '模块加载失败，请在模块管理中检查文件和依赖。';
    case 'missing': return '当前版本的文件缺失，无法生成自动菜单。';
    case 'inactive': return '此模块没有启用中的版本。';
    case 'pending': return '当前窗口尚未加载此模块。';
    case 'loading': return '模块加载中，尚未生成自动菜单。';
    case 'loaded': return row.runtime?.showInMenu === true ? ''
      : '此库未开启自动菜单。显隐仅改变本地预览。';
  }
}

function handlerComponent(item: MenuItem) {
  const value = item.meta?.pageHandler;
  if (typeof value !== 'string') return '';
  return value.trim().match(/^<([A-Za-z][A-Za-z0-9_-]*)(?=[\s/>])[^>]*>/)?.[1] ?? '';
}

function isBusinessPage(item: MenuItem) {
  return typeof item.meta?.pageScriptPath === 'string' && !!item.meta.pageScriptPath.trim()
    && !!handlerComponent(item);
}

export function menuLibrary(row: ModuleRow, visibleMenus: MenuItem[]) {
  // Only this role's visible routes may become links. Never infer /umd/... paths.
  const links = linkedMenus(row, visibleMenus);
  const showcase = links.some(item => item.path === '/umd-showcase');
  const names = new Map(row.components.map(component => [component.name, component]));
  function add(name: string, title = name) {
    if (name && !names.has(name) && !metadata.has(name)) {
      names.set(name, { name, title, description: '' });
    }
  }
  if (!names.size || row.runtime?.showInMenu) {
    for (const name of row.runtime?.componentKeys ?? []) add(name);
  }
  const routes = new Map<string, MenuItem>();
  for (const link of links) {
    const component = link.meta?.umdComponent;
    if (typeof component === 'string' && link.meta?.umdLibrary === row.runtime?.name) {
      add(component, link.title);
      routes.set(component, link);
    }
  }
  const components = Array.from(names.values(), component => ({
    ...component,
    route: routes.get(component.name),
    demo: showcase ? demoPath(row, component.name) : undefined,
  }));
  return { row, key: libraryKey(row), components, reason: statusReason(row) };
}

export type MenuLibrary = ReturnType<typeof menuLibrary>;

export function searchLibrary(library: MenuLibrary, keyword: string) {
  const text = keyword.trim().toLowerCase();
  const { row, components, key } = library;
  if (!text) return components;
  // A component may share a prefix with its library. Prefer exact search scope
  // for bulk edits instead of accidentally selecting unrelated siblings.
  const matches = components.filter(item =>
    [item.name, item.title].some(value => value.toLowerCase().includes(text)));
  if (matches.length) return matches;
  return [key, row.moduleKey, row.name].some(value => value.toLowerCase().includes(text)) ? components : [];
}

export function businessEntries(rows: ModuleRow[], visibleMenus: MenuItem[]) {
  // General users can see server pages before opening them, without inventory access.
  const owners = new Map<MenuItem, ModuleRow>();
  for (const row of rows) {
    for (const item of linkedMenus(row, visibleMenus)) {
      if (isBusinessPage(item)) owners.set(item, row);
    }
  }
  const entries: Array<{
    item: MenuItem; row?: ModuleRow; component: string; module: string; status: string;
  }> = [];
  function visit(items: MenuItem[]) {
    for (const item of items) {
      if (item.hidden || item.meta?.hidden) continue;
      if (item.children?.length) { visit(item.children); continue; }
      if (!isBusinessPage(item) || !item.path.startsWith('/') || item.path.startsWith('//')) continue;
      const row = owners.get(item);
      const current = row && linkedMenus({ ...row, versions: [] }, [item]).length > 0;
      const script = String(item.meta?.pageScriptPath).split(/[?#]/, 1)[0];
      entries.push({
        item, row, component: handlerComponent(item),
        module: row?.name || script.split('/').pop() || '未识别模块',
        status: row ? (current ? statusLabels[row.status] : '历史版本') : '未加载',
      });
    }
  }
  visit(visibleMenus);
  return entries;
}
