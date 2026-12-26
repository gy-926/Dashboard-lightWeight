export const runtimeFlow = [
  {
    index: 'config',
    title: '解析功能配置',
    subtitle: '解析配置',
    detail: '从功能配置解析 UMD 地址、导出名称和目标组件，无需重新构建宿主应用。',
    code: 'source_url → globalName → component',
  },
  {
    index: 'load',
    title: '加载模块文件',
    subtitle: '加载脚本',
    detail: '按需加载远程脚本，共享主应用的 Vue 环境，并跟踪加载状态。',
    code: 'loadUMDComponent(sourceUrl)',
  },
  {
    index: 'manifest',
    title: '读取组件清单',
    subtitle: '读取清单',
    detail: '读取模块清单、组件名称和描述信息，将远程模块转化为可管理的功能记录。',
    code: 'manifest.componentsDetailed',
  },
  {
    index: 'register',
    title: '注册并管理页面',
    subtitle: '注册页面',
    detail: '动态注册组件，并接入标签页、路由、缓存、刷新和销毁等统一生命周期。',
    code: 'app.component() → route → cache',
  },
];

export const adapters = [
  {
    name: 'Vue UMD',
    icon: 'fab fa-vuejs',
    load: '运行时加载脚本',
    lifecycle: '动态注册 / 卸载',
    communication: '传入参数 / 接收事件 / 调用方法',
    description: '按需接入独立发布的业务组件库。',
  },
  {
    name: 'Vue SFC',
    icon: 'fas fa-file-code',
    load: '加载远程源码',
    lifecycle: '编译 / 缓存',
    communication: '路由参数 / 页面上下文',
    description: '加载独立开发的 Vue 单文件页面。',
  },
  {
    name: 'iframe',
    icon: 'fas fa-window-restore',
    load: '嵌入页面地址',
    lifecycle: '挂载 / 显隐',
    communication: '页面桥接 / 事件通信',
    description: '保留旧系统的界面和独立运行环境。',
  },
];

export const platformProofs = [
  {
    title: '动态菜单与路由',
    text: '按后端菜单配置生成路由。',
  },
  {
    title: '多布局适配',
    text: '侧边、顶部、混合菜单共用导航数据。',
  },
  {
    title: '标签与缓存',
    text: '切换标签保留页面，关闭时释放实例。',
  },
  {
    title: '权限链路',
    text: '按用户和角色控制功能与菜单可见性。',
  },
];

export const dashboardProfiles = [
  {
    code: 'umdDashboard',
    name: '运行管理工作台',
    description: '远程模块管理与运行状态',
    icon: 'fas fa-cubes-stacked',
    menus: ['运行总览', 'UMD 模块', '菜单配置', '系统功能'],
    widgets: ['运行状态', '模块清单', '操作记录'],
  },
  {
    code: 'operationsDashboard',
    name: '业务运营中心',
    description: '业务运营与任务协同',
    icon: 'fas fa-chart-line',
    menus: ['运营总览', '客户中心', '订单任务', '数据报表'],
    widgets: ['业务指标', '待办事项', '订单动态'],
  },
  {
    code: 'analyticsDashboard',
    name: '数据分析工作台',
    description: '分析模型与数据洞察',
    icon: 'fas fa-chart-pie',
    menus: ['指标看板', '分析模型', '数据资产', '报告中心'],
    widgets: ['指标看板', '分析结果', '数据洞察'],
  },
];
