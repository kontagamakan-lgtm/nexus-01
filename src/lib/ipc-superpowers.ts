import type { SuperpowersCatalog, SuperpowersImportResult } from './types-superpowers';

type Envelope<T> = { ok: true; data: T } | { ok: false; error: { code: string; message: string } };

export interface SuperpowersBridge {
  superpowersPack: {
    list: () => Promise<Envelope<SuperpowersCatalog>>;
    importItems: (items?: string[], allowRepin?: boolean) => Promise<Envelope<SuperpowersImportResult>>;
  };
}

export function createSuperpowersApi(
  bridge: () => SuperpowersBridge,
  unwrap: <T>(pending: Promise<Envelope<T>>) => Promise<T>,
) {
  return {
    superpowersPack: {
      list: () => unwrap(bridge().superpowersPack.list()),
      importItems: (items?: string[], allowRepin?: boolean) => unwrap(bridge().superpowersPack.importItems(items, allowRepin)),
    },
  };
}
