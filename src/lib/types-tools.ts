export type ExternalToolMethod = 'winget' | 'script' | 'markitdown' | 'cargo' | 'manual';

export interface ExternalToolStatus {
  id: string;
  label: string;
  description: string;
  installed: boolean;
  installable: boolean;
  method: ExternalToolMethod;
  source: string;
  command?: string;
  note: string;
  detail: string;
}

export interface ExternalToolsStatus {
  platform: string;
  items: ExternalToolStatus[];
  missing: number;
  installableMissing: number;
  allInstalled: boolean;
}

export interface ExternalToolInstallResult {
  id: string;
  ok: boolean;
  installed: boolean;
  alreadyInstalled: boolean;
  restartRequired: boolean;
  message: string;
}
