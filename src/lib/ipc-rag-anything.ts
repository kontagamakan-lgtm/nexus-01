import type { RagAnythingCatalog, RagAnythingImportResult } from './types-rag-anything';

type Envelope<T> = { ok: true; data: T } | { ok: false; error: { code: string; message: string } };

export interface RagAnythingBridge {
  ragAnythingPack: {
    list: () => Promise<Envelope<RagAnythingCatalog>>;
    importItems: (items?: string[], allowRepin?: boolean) => Promise<Envelope<RagAnythingImportResult>>;
  };
}

export function createRagAnythingApi(
  bridge: () => RagAnythingBridge,
  unwrap: <T>(pending: Promise<Envelope<T>>) => Promise<T>,
) {
  return {
    ragAnythingPack: {
      list: () => unwrap(bridge().ragAnythingPack.list()),
      importItems: (items?: string[], allowRepin?: boolean) => unwrap(bridge().ragAnythingPack.importItems(items, allowRepin)),
    },
  };
}
