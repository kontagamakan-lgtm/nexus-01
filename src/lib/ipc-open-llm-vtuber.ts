import type { OpenLlmVtuberCatalog, OpenLlmVtuberImportResult } from './types-open-llm-vtuber';

type Envelope<T> = { ok: true; data: T } | { ok: false; error: { code: string; message: string } };

export interface OpenLlmVtuberBridge {
  openLlmVtuberPack: {
    list: () => Promise<Envelope<OpenLlmVtuberCatalog>>;
    importItems: (items?: string[], allowRepin?: boolean) => Promise<Envelope<OpenLlmVtuberImportResult>>;
  };
}

export function createOpenLlmVtuberApi(
  bridge: () => OpenLlmVtuberBridge,
  unwrap: <T>(pending: Promise<Envelope<T>>) => Promise<T>,
) {
  return {
    openLlmVtuberPack: {
      list: () => unwrap(bridge().openLlmVtuberPack.list()),
      importItems: (items?: string[], allowRepin?: boolean) => unwrap(bridge().openLlmVtuberPack.importItems(items, allowRepin)),
    },
  };
}
