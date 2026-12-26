export interface WorkspaceRow {
  id: string;
  module: string;
  type: string;
  status: string;
  version: string;
  updatedAt: string;
}

// A localized fixture passed through the public rows prop, distinct from live registration data.
export const workspaceRows: WorkspaceRow[] = [
  { id: 'mod-001', module: '运行概览', type: 'UMD', status: 'ready', version: '1.0.0', updatedAt: '2 分钟前' },
  { id: 'mod-002', module: '客户洞察', type: 'Vue SFC', status: 'ready', version: '2.4.1', updatedAt: '18 分钟前' },
  { id: 'mod-003', module: '历史报告', type: 'WebView', status: 'loading', version: '2019.8', updatedAt: '1 小时前' },
  { id: 'mod-004', module: '宿主交互', type: 'UMD', status: 'ready', version: '1.0.0', updatedAt: '今天' },
  { id: 'mod-005', module: '风险监测', type: 'Vue SFC', status: 'error', version: '0.9.3', updatedAt: '昨天' },
];

export const statusText: Record<string, string> = { ready: '就绪', loading: '加载中', error: '异常' };

function csvField(value: string) {
  // CSV is opened in spreadsheets. Keep text cells from being interpreted as formulas.
  const text = /^[\s]*[=+@-]/.test(value) ? "'" + value : value;
  return '"' + text.replace(/"/g, '""') + '"';
}

export function buildWorkspaceCsv(rows: WorkspaceRow[]) {
  const data = rows.map(row => [
    row.id, row.module, row.type, statusText[row.status] ?? row.status, row.version, row.updatedAt,
  ]);
  return '\uFEFF' + [['编号', '模块', '接入方式', '状态', '版本', '更新时间'], ...data]
    .map(row => row.map(csvField).join(','))
    .join('\r\n');
}

export function downloadRows(rows: WorkspaceRow[]) {
  const file = new Blob([buildWorkspaceCsv(rows)], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(file);
  const link = document.createElement('a');
  link.href = url;
  link.download = '工作台示例模块.csv';
  document.body.appendChild(link);
  try {
    link.click();
  } finally {
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
}
