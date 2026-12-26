import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { checkDependencies, externalNames, moduleKeyFor } from '@/views/umd-management/packageChecks';
import type { AnalyzedLibrary } from '@/views/umd-management/types';

function library(manifest: Record<string, unknown>): AnalyzedLibrary {
  return { name: 'Registry', manifest, vueVersion: '3.5.17', components: [] };
}

describe('UMD package checks', () => {
  it('reads external names from the built-in UMD wrapper without executing it', () => {
    const demo = readFileSync('public/umd-showcase/kivii-runtime-showcase.umd.js', 'utf8');
    expect(externalNames(demo)).toEqual(['vue']);
  });

  it('handles named AMD dependencies and their CommonJS equivalents once', () => {
    const wrapper = `define("pkg", ["exports","module","require","vue","@scope/pkg"], factory);
      factory(require('vue'),require("@scope/pkg"))`;
    expect(externalNames(wrapper)).toEqual(['vue', '@scope/pkg']);
  });

  it('checks Vue version and reports missing dependencies without loading remote scripts', () => {
    const info = library({
      dependencies: [{ name: 'Vue', version: '^3.3.0' }, 'ui-lib'],
      peerDependencies: { charts: '~2.0.0' },
    });
    expect(checkDependencies(info, ['vue', 'ui-lib'])).toEqual([
      { name: 'Vue', version: '3.5.17', range: '^3.3.0', blocking: false, issue: '已加载' },
      { name: 'ui-lib', range: '', blocking: true, issue: '缺少依赖' },
      { name: 'charts', range: '~2.0.0', blocking: true, issue: '缺少依赖' },
    ]);
    const checks = (vue: string) => checkDependencies(library({ peerDependencies: { vue } }), [])[0];
    expect(checks('^2.7.0')?.blocking).toBe(true);
    expect(checks('>=3.5.18')?.blocking).toBe(true);
    expect(checks('~3.5.0')?.blocking).toBe(false);
    expect(checks('3.x || 4.x')?.issue).toBe('请核对版本范围');
  });

  it('keeps stable package identity even with a localized display name', () => {
    expect(moduleKeyFor(library({ libName: '@org/report', zhName: '报表' }))).toBe('org-report');
    expect(moduleKeyFor(library({ name: 'A'.repeat(130) }))).toHaveLength(120);
    expect(moduleKeyFor(library({}))).toBe('Registry');
  });
});
