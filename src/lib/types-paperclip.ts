import type { EccCatalog, EccImportResult } from './types-extra';

export interface PaperclipManifestStatus {
  ok: boolean;
  problems: string[];
  checked: number;
  total: number;
}

export interface PaperclipCatalog extends EccCatalog {
  id: string;
  title: string;
  version: string;
  manifestStatus: PaperclipManifestStatus;
}

export interface PaperclipImportResult extends EccImportResult {
  manifest: PaperclipManifestStatus;
}
