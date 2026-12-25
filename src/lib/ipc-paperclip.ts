import type { PaperclipCatalog, PaperclipImportResult } from './types-paperclip';

type Envelope<T> = { ok: true; data: T } | { ok: false; error: { code: string; message: string } };

export interface PaperclipBridge {
  paperclipPack: {
    list: () => Promise<Envelope<PaperclipCatalog>>;
    importItems: (items?: string[], allowRepin?: boolean) => Promise<Envelope<PaperclipImportResult>>;
  };
}

export function createPaperclipApi(
  bridge: () => PaperclipBridge,
  unwrap: <T>(pending: Promise<Envelope<T>>) => Promise<T>,
) {
  return {
    paperclipPack: {
      list: () => unwrap(bridge().paperclipPack.list()),
      importItems: (items?: string[], allowRepin?: boolean) => unwrap(bridge().paperclipPack.importItems(items, allowRepin)),
    },
  };
}
