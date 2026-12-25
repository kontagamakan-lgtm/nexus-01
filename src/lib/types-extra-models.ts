import type { ModelRow } from './types-core';

export interface FreeProviderInfo {
  id: string;
  label: string;
  country: string;
  baseUrl: string;
  keyless: boolean;
  allowNoKey: boolean;
  poolPolicy: string;
  autoPool: boolean;
  devTestOnly: boolean;
  maxParallelHint: number | null;
  freeModels: string[];
  quota: string;
  notes: string;
  warning: string;
}

export interface ProviderCatalog {
  version: number;
  source: string;
  providers: FreeProviderInfo[];
}

export interface ModelKeyPoolKey {
  id: string;
  label: string;
  hint: string;
  enabled: boolean;
  state: 'available' | 'exhausted' | 'invalid';
  cooldownUntil: string;
  lastError: string;
  lastUsedAt: string;
  addedAt: string;
}

export interface ModelKeyPoolSummary {
  model: string;
  total: number;
  available: number;
  exhausted: number;
  invalid: number;
  disabled: number;
  activeHint: string;
  keys: ModelKeyPoolKey[];
  added?: number;
  duplicates?: number;
  rejected?: number;
  capped?: number;
  addedKeys?: ModelKeyPoolKey[];
  removed?: boolean;
}

export interface ModelTrioResult {
  provider: string;
  trio: string;
  created: ModelRow[];
  skipped: { name: string; reason: string }[];
  inactive?: number;
  activePool?: boolean;
}

export interface ModelFreeResult {
  provider: string;
  catalog: string;
  status: 'ok' | 'empty';
  total: number;
  filtered: number;
  created: ModelRow[];
  skipped: { name: string; reason: string }[];
  inactive: number;
  activePool: boolean;
  warning: string;
  error: string;
}

export interface ModelSyncResult {
  provider: string;
  source: string;
  status: 'ok' | 'empty' | 'error' | 'no_key';
  total: number;
  created: ModelRow[];
  skipped: { name: string; reason: string }[];
  filtered?: number;
  inactive?: number;
  error: string;
}

export interface ModelSyncStatus {
  at: string;
  mode: 'auto';
  status: 'ok' | 'empty' | 'error' | 'no_key';
  provider: string;
  total: number;
  added: number;
  skipped: number;
  error: string;
  addedNames: string[];
}
