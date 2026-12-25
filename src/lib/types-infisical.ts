export interface InfisicalStatus {
  configured: boolean;
  mode: 'cli' | 'api';
  cliPath: string;
  apiUrl: string;
  projectId: string;
  environment: string;
  secretPath: string;
  recursive: boolean;
  targetModel: string;
  selectedSecrets: string[];
  hasClientId: boolean;
  hasClientSecret: boolean;
  clientIdHint: string;
  clientSecretHint: string;
  artifact: string;
  mcpTools: string[];
}

export interface InfisicalSaveInput {
  mode?: 'cli' | 'api';
  cliPath?: string;
  apiUrl?: string;
  projectId?: string;
  environment?: string;
  secretPath?: string;
  recursive?: boolean;
  targetModel?: string;
  selectedSecrets?: string[];
  clientId?: string;
  clientSecret?: string;
  clearClientId?: boolean;
  clearClientSecret?: boolean;
}

export interface InfisicalNameList {
  names: string[];
  count: number;
  mode: 'cli' | 'api';
  projectId: string;
  environment: string;
  secretPath: string;
}

export interface InfisicalSyncResult {
  ok: boolean;
  mode: 'cli' | 'api';
  projectId: string;
  environment: string;
  secretPath: string;
  model: string;
  fetched: number;
  selected: number;
  added: number;
  duplicates: number;
  rejected: number;
  capped: number;
  total: number;
  available: number;
  activeHint: string;
  missingCount: number;
  missingNames: string[];
  addedKeys: { id: string; label: string; hint: string; state: string }[];
  hints: string[];
}
