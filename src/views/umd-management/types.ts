import type { UmdVersionRecord } from '@/api/dashboard-functions';

export interface WizardProps {
  canManage: boolean;
  versions: UmdVersionRecord[];
  onImported: () => Promise<void>;
  sourceUrl?: string;
  componentName?: string;
}

export interface PackageComponent {
  name: string;
  zhName: string;
  description: string;
  icon: string;
  available: boolean;
}

export interface AnalyzedLibrary {
  name: string;
  manifest: Record<string, unknown>;
  components: PackageComponent[];
  vueVersion: string;
  echartsVersion?: string;
}

export type SourceKind = 'file' | 'url' | 'example' | 'installed';
