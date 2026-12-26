import type { Directive } from 'vue';
import { statusText } from './workspace';

// Gy-umd-demo 1.1.2 exposes rows, events and methods, but no locale option.
// Translate only fixed labels in that library's wrapper, never user input or event payloads.
const labels = new Map(Object.entries({
  '宿主隔离正常': '验证组件通信',
  'Vue 由宿主提供，组件样式限定在 UMD Wrapper 内': '让远程组件发送一条事件，查看宿主收到的内容。',
  'Host Interaction Playground': '双向通信',
  'REMOTE STATE': '当前计数',
  'Emit count-change': '计数加一',
  'Event payload': '发送内容',
  'Emit host-message': '发送给宿主',
  '请求宿主打开 Runtime Lab': '打开模块管理',
  'Activity stream': '组件消息',
  '● connected': '已连接',
  'Props received': '收到宿主参数',
  'Theme synchronized': '已同步主题',
  'Event emitted': '发送计数',
  'Message emitted': '发送消息',
  'Expose method invoked': '收到宿主消息',
  'Navigation requested': '请求打开模块管理',
  '一个包含筛选、状态和宿主事件的完整远程业务页面': '以下为示例数据。选中行可查看模块详情，导出仅包含筛选结果。',
  'READY': '已就绪',
  'TOTAL': '全部模块',
  'Export': '导出 CSV',
  'Module': '模块',
  'Adapter': '接入方式',
  'Status': '状态',
  'Version': '版本',
  'Updated': '更新时间',
  ...statusText,
}));

// Restrict translation to fixed UI slots. User messages and module names can
// legitimately match a label such as "Export" or "ready".
const labelSlots = [
  'section > div:first-child :is(h2, p)',
  'section .text-center > span',
  'section button, section button strong, section label',
  'section .mt-5.flex :is(strong, span)',
  'section .overflow-hidden > div:first-child > span',
  'section .overflow-auto strong',
  'thead th, tbody td:nth-child(3) > span',
].join(', ');

export { labels as demoLabels, labelSlots };

function decorate(root: HTMLElement) {
  const wrapper = root.querySelector('.kivii-demo-lib-wrapper');
  if (!wrapper) return;
  const elements = wrapper.querySelectorAll(labelSlots);
  for (const node of elements) {
    for (const child of node.childNodes) {
      if (child.nodeType !== Node.TEXT_NODE || !child.nodeValue) continue;
      const key = child.nodeValue.trim();
      const translation = labels.get(key);
      if (translation) child.nodeValue = child.nodeValue.replace(key, translation);
    }
  }
  const input = wrapper.querySelector('input');
  if (input && !input.hasAttribute('aria-label')) {
    const workspace = !!wrapper.querySelector('table');
    input.setAttribute('aria-label', workspace ? '搜索模块' : '发送内容');
    if (!workspace) {
      const send = input.nextElementSibling;
      if (send instanceof HTMLButtonElement) {
        input.addEventListener('input', () => { send.disabled = !input.value.trim(); });
        input.addEventListener('keydown', event => {
          if (event.key === 'Enter' && !event.isComposing) send.click();
        });
      }
    }
  }
  const select = wrapper.querySelector('select');
  if (select && !select.hasAttribute('aria-label')) {
    select.setAttribute('aria-label', '接入方式');
    const all = select.options[0];
    if (all?.value === 'All') all.label = '全部类型';
  }
  const exportButton = select?.nextElementSibling;
  if (exportButton instanceof HTMLButtonElement) {
    exportButton.disabled = !wrapper.querySelector('tbody tr');
  }
  for (const row of wrapper.querySelectorAll('tbody tr')) {
    row.setAttribute('tabindex', '0');
    row.setAttribute('aria-selected', String(row.classList.contains('bg-blue-50')));
  }
}

const observers = new WeakMap<HTMLElement, MutationObserver>();
export const vLegacyDemo: Directive<HTMLElement> = {
  mounted(root) {
    decorate(root);
    const observer = new MutationObserver(() => decorate(root));
    observer.observe(root, { childList: true, subtree: true, attributeFilter: ['class'] });
    observers.set(root, observer);
  },
  updated: decorate,
  unmounted(root) {
    observers.get(root)?.disconnect();
    observers.delete(root);
  },
};

export function activateRow(event: KeyboardEvent) {
  if (event.key !== 'Enter' && event.key !== ' ') return;
  if (event.target instanceof HTMLTableRowElement) {
    event.preventDefault();
    event.target.click();
  }
}
