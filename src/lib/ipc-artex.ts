import type { ArtexCatalog, ArtexImportResult } from './types-artex';

type Envelope<T> = { ok: true; data: T } | { ok: false; error: { code: string; message: string } };

export interface ArtexBridge {
  artexPack: {
    list: () => Promise<Envelope<ArtexCatalog>>;
    importItems: (items?: string[], allowRepin?: boolean) => Promise<Envelope<ArtexImportResult>>;
  };
}

export function createArtexApi(
  bridge: () => ArtexBridge,
  unwrap: <T>(pending: Promise<Envelope<T>>) => Promise<T>,
) {
  return {
    artexPack: {
      list: () => unwrap(bridge().artexPack.list()),
      importItems: (items?: string[], allowRepin?: boolean) => unwrap(bridge().artexPack.importItems(items, allowRepin)),
    },
  };
}
