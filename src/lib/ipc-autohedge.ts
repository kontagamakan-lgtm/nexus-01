import type { AutohedgeCatalog, AutohedgeImportResult } from './types-autohedge';

type Envelope<T> = { ok: true; data: T } | { ok: false; error: { code: string; message: string } };

export interface AutohedgeBridge {
  autohedgePack: {
    list: () => Promise<Envelope<AutohedgeCatalog>>;
    importItems: (items?: string[], allowRepin?: boolean) => Promise<Envelope<AutohedgeImportResult>>;
  };
}

export function createAutohedgeApi(
  bridge: () => AutohedgeBridge,
  unwrap: <T>(pending: Promise<Envelope<T>>) => Promise<T>,
) {
  return {
    autohedgePack: {
      list: () => unwrap(bridge().autohedgePack.list()),
      importItems: (items?: string[], allowRepin?: boolean) => unwrap(bridge().autohedgePack.importItems(items, allowRepin)),
    },
  };
}
