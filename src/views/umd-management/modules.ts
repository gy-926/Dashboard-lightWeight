import type { UmdVersionRecord } from '@/api/dashboard-functions';
import type { RemoteLibraryInfo } from '@/utils/umd/types';
import type { MenuItem } from '@/layouts/modules/global-menu/types';
import { demos, showcaseUrl } from '@/utils/umd/showcase';
import { brandText } from './display';

export const statusLabels = {
  loaded: '已加载', pending: '待加载', loading: '加载中',
  error: '加载异常', missing: '文件缺失', inactive: '未启用',
};
export type ModuleStatus = keyof typeof statusLabels;
export interface ModuleComponent { name: string; title: string; description: string }
export interface ModuleRow {
  key: string;
  name: string;
  moduleKey: string;
  versions: UmdVersionRecord[];
  current?: UmdVersionRecord;
  runtime?: RemoteLibraryInfo;
  status: ModuleStatus;
  version?: string;
  url: string;
  manifest: Record<string, unknown>;
  components: ModuleComponent[];
  searchText: string;
}

export function groupKey(record: UmdVersionRecord) {
  return record.module_key ? 'module:' + record.module_key : 'record:' + record.id;
}

function sourceKey(value?: string) {
  if (!value) return '';
  try {
    const url = new URL(value, typeof document === 'undefined' ? 'https://workspace.test/' : document.baseURI);
    url.searchParams.delete('__kivii_umd_v');
    url.searchParams.delete('__kivii_umd_retry');
    url.hash = '';
    return url.href;
  } catch {
    return value;
  }
}

// Resource Timing is optional and omits byte sizes for many cross-origin files.
export function moduleFileSize(row: ModuleRow) {
  if (row.current?.size != null) return row.current.size;
  if (!row.runtime || row.status !== 'loaded' || typeof performance.getEntriesByType !== 'function') return;
  const source = sourceKey(row.url);
  const entries = performance.getEntriesByType('resource') as PerformanceResourceTiming[];
  for (let i = entries.length - 1; i >= 0; i--) {
    const entry = entries[i];
    if (entry.initiatorType === 'script' && sourceKey(entry.name) === source) {
      return entry.decodedBodySize || undefined;
    }
  }
}

export function isShowcase(row: ModuleRow) {
  return sourceKey(row.url) === sourceKey(showcaseUrl);
}

const reserved = new Set([
  'default', 'install', 'manifest', 'componentsDetailed', 'componentsMap', '__esModule',
  'version', 'VueDemoComponent', 'injectStyles', '_injectStyles', 'injectCss',
]);

function collectComponents(manifest: Record<string, unknown>, runtime?: RemoteLibraryInfo) {
  const results = new Map<string, ModuleComponent>();
  const add = (raw: unknown) => {
    const item = typeof raw === 'string' ? { name: raw } : raw as Record<string, unknown> | null;
    const name = item?.name || item?.tag;
    if (!item || typeof name !== 'string' || !name || reserved.has(name)) return;
    const existing = results.get(name);
    results.set(name, {
      name,
      title: brandText(item.zhName || item.displayName || item.title, existing?.title || name),
      description: brandText(item.description, existing?.description || ''),
    });
  };
  for (const source of [manifest.componentsDetailed, runtime?.componentsDetailed, manifest.components]) {
    if (Array.isArray(source)) source.forEach(add);
  }
  const map = runtime?.componentsMap ?? manifest.componentsMap;
  if (map && typeof map === 'object') {
    for (const [name, value] of Object.entries(map)) {
      add(typeof value === 'string' ? { name, description: value } : { ...value, name });
    }
  }
  return Array.from(results.values());
}

export function moduleRows(records: UmdVersionRecord[], libraries: RemoteLibraryInfo[]): ModuleRow[] {
  const groups = new Map<string, UmdVersionRecord[]>();
  const runtimes = new Map(libraries.map(item => [sourceKey(item.url), item]));
  const knownSources = new Set<string>();
  for (const item of records) {
    const key = groupKey(item);
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key)!.push(item);
    if (item.sourceUrl) knownSources.add(sourceKey(item.sourceUrl));
  }

  function row(key: string, versions: UmdVersionRecord[], standalone?: RemoteLibraryInfo): ModuleRow {
    const current = versions.find(item => item.is_current);
    // An older version can remain registered after a switch. Never attribute its
    // runtime state to the active version, even if both manifests share a name.
    const runtime = standalone ?? (current?.sourceUrl ? runtimes.get(sourceKey(current.sourceUrl)) : undefined);
    const source = current ?? versions[0];
    const manifest = { ...(source?.manifest ?? {}), ...(runtime?.manifest ?? {}) };
    const moduleKey = String(source?.module_key || manifest.libName || manifest.name || '');
    const url = current?.sourceUrl || runtime?.url || '';
    const name = brandText(source?.name || manifest.zhName || runtime?.name || moduleKey, '未命名模块');
    const components = collectComponents(manifest, runtime);
    let status: ModuleStatus = 'pending';
    if (versions.length && !current) status = 'inactive';
    else if (current?.file_available === false) status = 'missing';
    else if (runtime?.status === 'success') status = 'loaded';
    else if (runtime?.status === 'loading' || runtime?.status === 'error') status = runtime.status;
    const version = current?.version ?? (standalone ? String(manifest.version || '') : undefined);
    const searchText = [
      name, moduleKey, version, manifest.author, manifest.description,
      ...versions.flatMap(item => [item.original_name, item.version, item.name]),
      ...components.flatMap(item => [item.name, item.title]),
      ...(runtime?.componentKeys ?? []),
    ].join(' ').toLowerCase();
    return { key, name, moduleKey, versions, current, runtime, status, version, url, manifest, components, searchText };
  }

  const rows = Array.from(groups, ([key, versions]) => row(key, versions));
  for (const [url, runtime] of runtimes) {
    if (!knownSources.has(url)) rows.push(row('runtime:' + url, [], runtime));
  }
  return rows;
}

export function filterModules(rows: ModuleRow[], keyword: string, status: ModuleStatus | 'all' | 'enabled') {
  const query = keyword.trim().toLowerCase();
  return rows.filter(row => row.searchText.includes(query) &&
    (status === 'all' || (status === 'enabled' ? Boolean(row.current) : row.status === status)));
}

export function linkedMenus(row: ModuleRow, visibleMenus: MenuItem[]) {
  const sources = new Set([row.url, ...row.versions.map(item => item.sourceUrl)].filter(Boolean).map(sourceKey));
  const links: MenuItem[] = [];
  function visit(items: MenuItem[]) {
    for (const item of items) {
      if (item.hidden || item.meta?.hidden) continue;
      if (item.children?.length) { visit(item.children); continue; }
      if (!item.path.startsWith('/') || item.path.startsWith('//')) continue;
      const script = item.meta?.pageScriptPath;
      const bySource = typeof script === 'string' && !!script && sources.has(sourceKey(script));
      const byRegistry = row.runtime && item.meta?.umdLibrary === row.runtime.name;
      const byShowcase = isShowcase(row) && item.path === '/umd-showcase';
      if (bySource || byRegistry || byShowcase) links.push(item);
    }
  }
  visit(visibleMenus);
  return links;
}

export function demoPath(row: ModuleRow, component: string) {
  if (!isShowcase(row)) return;
  const demo = demos.find(item => item.component === component);
  if (demo) return '/umd-showcase?demo=' + demo.key;
}

export function moduleDependencies(manifest: Record<string, unknown>) {
  const values = new Set<string>();
  for (const key of ['dependencies', 'peerDependencies', 'externals']) {
    const field = manifest[key];
    if (Array.isArray(field)) {
      for (const entry of field) {
        if (typeof entry === 'string') values.add(entry);
        else if (typeof entry?.name === 'string') values.add([entry.name, entry.version].filter(Boolean).join(' '));
      }
    } else if (field && typeof field === 'object') {
      for (const [name, version] of Object.entries(field)) {
        values.add(typeof version === 'string' ? name + ' ' + version : name);
      }
    } else if (typeof field === 'string' && field.trim()) values.add(field);
  }
  return [...values];
}
