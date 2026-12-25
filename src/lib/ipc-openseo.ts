import type { OpenseoCatalog, OpenseoImportResult } from './types-openseo';

type Envelope<T> = { ok: true; data: T } | { ok: false; error: { code: string; message: string } };

export interface OpenseoBridge {
  openseoPack: {
    list: () => Promise<Envelope<OpenseoCatalog>>;
    importItems: (items?: string[], allowRepin?: boolean) => Promise<Envelope<OpenseoImportResult>>;
  };
}

export function createOpenseoApi(
  bridge: () => OpenseoBridge,
  unwrap: <T>(pending: Promise<Envelope<T>>) => Promise<T>,
) {
  return {
    openseoPack: {
      list: () => unwrap(bridge().openseoPack.list()),
      importItems: (items?: string[], allowRepin?: boolean) => unwrap(bridge().openseoPack.importItems(items, allowRepin)),
    },
  };
}
