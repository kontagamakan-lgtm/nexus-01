import type { MailflareCatalog, MailflareImportResult } from './types-mailflare';

type Envelope<T> = { ok: true; data: T } | { ok: false; error: { code: string; message: string } };

export interface MailflareBridge {
  mailflarePack: {
    list: () => Promise<Envelope<MailflareCatalog>>;
    importItems: (items?: string[], allowRepin?: boolean) => Promise<Envelope<MailflareImportResult>>;
  };
}

export function createMailflareApi(
  bridge: () => MailflareBridge,
  unwrap: <T>(pending: Promise<Envelope<T>>) => Promise<T>,
) {
  return {
    mailflarePack: {
      list: () => unwrap(bridge().mailflarePack.list()),
      importItems: (items?: string[], allowRepin?: boolean) => unwrap(bridge().mailflarePack.importItems(items, allowRepin)),
    },
  };
}
