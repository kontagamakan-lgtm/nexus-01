import type { UnslopCatalog, UnslopImportResult } from './types-unslop';

type Envelope<T> = { ok: true; data: T } | { ok: false; error: { code: string; message: string } };

export interface UnslopBridge {
  unslopPack: {
    list: () => Promise<Envelope<UnslopCatalog>>;
    importItems: (items?: string[], allowRepin?: boolean) => Promise<Envelope<UnslopImportResult>>;
  };
}

export function createUnslopApi(
  bridge: () => UnslopBridge,
  unwrap: <T>(pending: Promise<Envelope<T>>) => Promise<T>,
) {
  return {
    unslopPack: {
      list: () => unwrap(bridge().unslopPack.list()),
      importItems: (items?: string[], allowRepin?: boolean) => unwrap(bridge().unslopPack.importItems(items, allowRepin)),
    },
  };
}
