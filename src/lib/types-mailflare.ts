import type { EccCatalog, EccImportResult } from './types-extra';

export interface MailflareManifestStatus {
  ok: boolean;
  problems: string[];
  checked: number;
  total: number;
}

export interface MailflareCatalog extends EccCatalog {
  id: string;
  title: string;
  version: string;
  manifestStatus: MailflareManifestStatus;
}

export interface MailflareImportResult extends EccImportResult {
  manifest: MailflareManifestStatus;
}
