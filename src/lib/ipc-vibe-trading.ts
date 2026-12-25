import type { VibeTradingCatalog, VibeTradingImportResult } from './types-vibe-trading';

type Envelope<T> = { ok: true; data: T } | { ok: false; error: { code: string; message: string } };

export interface VibeTradingBridge {
  vibeTradingPack: {
    list: () => Promise<Envelope<VibeTradingCatalog>>;
    importItems: (items?: string[], allowRepin?: boolean) => Promise<Envelope<VibeTradingImportResult>>;
  };
}

export function createVibeTradingApi(
  bridge: () => VibeTradingBridge,
  unwrap: <T>(pending: Promise<Envelope<T>>) => Promise<T>,
) {
  return {
    vibeTradingPack: {
      list: () => unwrap(bridge().vibeTradingPack.list()),
      importItems: (items?: string[], allowRepin?: boolean) => unwrap(bridge().vibeTradingPack.importItems(items, allowRepin)),
    },
  };
}
