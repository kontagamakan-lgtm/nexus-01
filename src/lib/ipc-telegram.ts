import type {
  TelegramBrainSaveInput,
  TelegramBrainStatus,
  TelegramLoginCodeInput,
  TelegramLoginCodeResult,
  TelegramLoginStartInput,
  TelegramIgnoreInput,
  TelegramIgnoreResult,
  TelegramLoginStartResult,
  TelegramSyncResult,
} from './types-telegram';

type Envelope<T> = { ok: true; data: T } | { ok: false; error: { code: string; message: string } };

export interface TelegramBridge {
  status: () => Promise<Envelope<TelegramBrainStatus>>;
  loginStart: (payload: TelegramLoginStartInput) => Promise<Envelope<TelegramLoginStartResult>>;
  loginCode: (payload: TelegramLoginCodeInput) => Promise<Envelope<TelegramLoginCodeResult>>;
  logout: () => Promise<Envelope<TelegramBrainStatus>>;
  save: (payload: TelegramBrainSaveInput) => Promise<Envelope<TelegramBrainStatus>>;
  ignore: (payload: TelegramIgnoreInput) => Promise<Envelope<TelegramIgnoreResult>>;
  sync: (payload?: { full?: boolean }) => Promise<Envelope<TelegramSyncResult>>;
}

export function createTelegramApi(
  getBridge: () => { telegram: TelegramBridge },
  unwrap: <T>(pending: Promise<Envelope<T>>) => Promise<T>,
) {
  return {
    status: () => unwrap(getBridge().telegram.status()),
    loginStart: (payload: TelegramLoginStartInput) => unwrap(getBridge().telegram.loginStart(payload)),
    loginCode: (payload: TelegramLoginCodeInput) => unwrap(getBridge().telegram.loginCode(payload)),
    logout: () => unwrap(getBridge().telegram.logout()),
    save: (payload: TelegramBrainSaveInput) => unwrap(getBridge().telegram.save(payload)),
    ignore: (payload: TelegramIgnoreInput) => unwrap(getBridge().telegram.ignore(payload)),
    sync: (payload?: { full?: boolean }) => unwrap(getBridge().telegram.sync(payload)),
  };
}
