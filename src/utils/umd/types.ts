export interface RemoteLibraryInfo {
  name: string;
  url: string;
  status: 'pending' | 'loading' | 'success' | 'error';
  /** 是否根据该库的 Manifest 自动生成导航菜单 */
  showInMenu?: boolean;
  error?: string;
  manifest?: any;
  componentsMap?: Record<string, any>;
  componentsDetailed?: any[];
  componentKeys?: string[];
  registeredCount?: number;
  /** 从调用加载器到注册完成或失败，包含脚本执行与校验。 */
  durationMs?: number;
  /** 最近一次成功完成注册的时间。 */
  loadedAt?: number;
}

export interface ComponentConfig {
  name: string;
  type: 'umd' | 'esm';
  version: string;
  path: string;
  /** UMD 组件挂载在 window 上的全局变量名，默认 VueComponent */
  globalName?: string;
  dependencies?: string[];
  /** 是否自动遍历导出对象注册所有组件 */
  autoRegister?: boolean;
  /** 是否将自动发现的组件生成为导航菜单 */
  showInMenu?: boolean;
  /** 覆盖 UMD bundle 自身 manifest 中的元数据 */
  metadata?: {
    zhName?: string;
    componentsDetailed?: Array<{
      name: string;
      zhName?: string;
      displayName?: string;
      icon?: string;
    }>;
  };
}

export interface Config {
  components: ComponentConfig[];
}
