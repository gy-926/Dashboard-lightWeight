import type { AnalyzedLibrary } from './types';

export function moduleKeyFor(lib: AnalyzedLibrary) {
  return String(lib.manifest.libName || lib.manifest.name || lib.name)
    .trim().replace(/[^A-Za-z0-9._-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 120);
}

export function externalNames(code: string) {
  const names = new Set<string>();
  for (const match of code.matchAll(/\brequire\s*\(\s*['"]([^'"\s]{1,150})['"]\s*\)/g)) {
    names.add(match[1]!);
  }
  for (const match of code.matchAll(/\bdefine\s*\(\s*(?:['"][^'"]*['"]\s*,\s*)?\[([^\]]{1,2048})\]/g)) {
    for (const item of match[1]!.matchAll(/['"]([^'"\s]+)['"]/g)) {
      if (!['exports', 'module', 'require'].includes(item[1]!)) names.add(item[1]!);
    }
  }
  return Array.from(names);
}

// Only claim compatibility for the range forms that can be checked here.
function acceptsVersion(range: string, actual: string): boolean | undefined {
  if (!range || range === '*') return true;
  const match = /^(\^|~|>=|>|<=|<|=)?v?(\d+)(?:\.(\d+))?(?:\.(\d+))?$/.exec(range);
  if (!match) return;
  const expected = match.slice(2).filter(Boolean).map(Number);
  const current = actual.split('.').map(Number);
  const diff = current.map((n, i) => n - (expected[i] ?? 0)).find(n => n !== 0) ?? 0;
  switch (match[1]) {
    case '>': return diff > 0;
    case '>=': return diff >= 0;
    case '<': return diff < 0;
    case '<=': return diff <= 0;
    case '^': return current[0] === expected[0] && diff >= 0;
    case '~': return expected.slice(0, 2).every((n, i) => n === current[i]) && diff >= 0;
    default: return expected.every((n, i) => n === current[i]);
  }
}

export function checkDependencies(lib: AnalyzedLibrary, externals: string[]) {
  const deps = new Map<string, string>([['vue', '']]);
  const add = (name: unknown, version?: unknown) => {
    if (typeof name !== 'string' || !name.trim()) return;
    const key = name.trim().toLowerCase();
    deps.set(key, typeof version === 'string' ? version.trim() : deps.get(key) ?? '');
  };
  externals.forEach(name => add(name));
  for (const field of ['dependencies', 'peerDependencies', 'externals']) {
    const list = lib.manifest[field];
    if (Array.isArray(list)) {
      list.forEach(entry => typeof entry === 'string' ? add(entry) : add(entry?.name, entry?.version));
    } else if (list && typeof list === 'object') {
      for (const [name, value] of Object.entries(list)) add(name, value);
    }
  }
  return Array.from(deps, ([name, range]) => {
    const version = name === 'vue' ? lib.vueVersion : name === 'echarts' ? lib.echartsVersion : undefined;
    if (!version) return { name, range, issue: '缺少依赖', blocking: true, version };
    const compatible = acceptsVersion(range, version);
    return {
      name: name === 'vue' ? 'Vue' : 'ECharts', range, version, blocking: compatible === false,
      issue: compatible === false ? '版本不兼容' : compatible ? '已加载' : '请核对版本范围',
    };
  });
}
