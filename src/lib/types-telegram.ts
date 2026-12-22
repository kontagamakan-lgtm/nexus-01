export type TelegramAutoSyncMode = 'off' | 'startup' | 'interval';

export interface TelegramBrainStatus {
  configured: boolean;
  loggedIn: boolean;
  hasCredentials: boolean;
  accountName: string;
  channel: string;
  folder: string;
  autoSync: TelegramAutoSyncMode;
  autoSyncInterval: number;
  lastSyncAt: string;
  lastMessageId: number;
  lastError: string;
  syncedFiles: number;
  syncedBytes: number;
  pending: boolean;
  busy: boolean;
}

export interface TelegramLoginStartInput {
  apiId: number;
  apiHash: string;
  phone: string;
}

export interface TelegramLoginStartResult {
  codeSent: boolean;
  isCodeViaApp: boolean;
  codeLength: number;
}

export interface TelegramLoginCodeInput {
  code: string;
  password?: string;
}

export interface TelegramLoginCodeResult {
  ok: boolean;
  needPassword?: boolean;
  hint?: string;
  status?: TelegramBrainStatus;
}

export interface TelegramBrainSaveInput {
  channel?: string;
  folder?: string;
  autoSync?: TelegramAutoSyncMode;
  autoSyncInterval?: number;
}

export interface TelegramFailedFile {
  id: number;
  name: string;
}

export interface TelegramIgnoreInput {
  ids: number[];
}

export interface TelegramIgnoreResult {
  ok: boolean;
  ignored: number;
  status: TelegramBrainStatus;
}

export interface TelegramSyncResult {
  ok: boolean;
  downloaded: number;
  skipped: number;
  bytes: number;
  lastMessageId: number;
  folder: string;
  warnings: string[];
  failed: TelegramFailedFile[];
}
