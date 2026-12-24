import type { UmamiCatalog, UmamiImportResult } from './types-umami';

type Envelope<T> = { ok: true; data: T } | { ok: false; error: { code: string; message: string } };

export interface UmamiBridge {
  umamiPack: {
    list: () => Promise<Envelope<UmamiCatalog>>;
    importItems: (items?: string[], allowRepin?: boolean) => Promise<Envelope<UmamiImportResult>>;
  };
}

export function createUmamiApi(
  bridge: () => UmamiBridge,
  unwrap: <T>(pending: Promise<Envelope<T>>) => Promise<T>,
) {
  return {
    umamiPack: {
      list: () => unwrap(bridge().umamiPack.list()),
      importItems: (items?: string[], allowRepin?: boolean) => unwrap(bridge().umamiPack.importItems(items, allowRepin)),
    },
  };
}
