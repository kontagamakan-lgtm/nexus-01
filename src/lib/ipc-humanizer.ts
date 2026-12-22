import type { HumanizerCatalog, HumanizerImportResult } from './types-humanizer';

type Envelope<T> = { ok: true; data: T } | { ok: false; error: { code: string; message: string } };

export interface HumanizerBridge {
  humanizerPack: {
    list: () => Promise<Envelope<HumanizerCatalog>>;
    importItems: (items?: string[], allowRepin?: boolean) => Promise<Envelope<HumanizerImportResult>>;
  };
}

export function createHumanizerApi(
  bridge: () => HumanizerBridge,
  unwrap: <T>(pending: Promise<Envelope<T>>) => Promise<T>,
) {
  return {
    humanizerPack: {
      list: () => unwrap(bridge().humanizerPack.list()),
      importItems: (items?: string[], allowRepin?: boolean) => unwrap(bridge().humanizerPack.importItems(items, allowRepin)),
    },
  };
}
