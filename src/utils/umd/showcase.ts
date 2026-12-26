export const showcaseUrl = import.meta.env.BASE_URL + 'umd-showcase/kivii-runtime-showcase.umd.js?v=1.1.2';

export const demos = [
  { key: 'overview', component: 'RuntimeOverview', title: '运行概览', icon: 'fas fa-gauge-high' },
  { key: 'interaction', component: 'HostInteractionDemo', title: '页面交互', icon: 'fas fa-tower-broadcast' },
  { key: 'workspace', component: 'DataWorkspaceDemo', title: '业务工作台', icon: 'fas fa-table' },
] as const;
