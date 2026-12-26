import { normalizeBrandText } from '@/utils/brand';

export function brandText(value: unknown, fallback = '-') {
  return normalizeBrandText(typeof value === 'string' ? value : '', fallback);
}

export function formatSize(size?: number) {
  if (size == null || !Number.isFinite(Number(size)) || size < 0) return '未记录';
  if (size < 1024) return size + ' B';
  return size < 1024 * 1024
    ? `${(size / 1024).toFixed(1)} KB`
    : `${(size / 1024 / 1024).toFixed(1)} MB`;
}

export function formatDate(value?: string | number) {
  if (!value || Number.isNaN(new Date(value).getTime())) return '未记录';
  return new Date(value).toLocaleString('zh-CN', { hour12: false });
}

export function versionText(version?: string) {
  return version ? (/^v/i.test(version) ? version : 'v' + version) : '—';
}
