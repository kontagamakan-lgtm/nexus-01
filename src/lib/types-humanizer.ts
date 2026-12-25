import type { EccCatalog, EccImportResult } from './types-extra';

export interface HumanizerManifestStatus {
  ok: boolean;
  problems: string[];
  checked: number;
  total: number;
}

export interface HumanizerCatalog extends EccCatalog {
  id: string;
  title: string;
  version: string;
  manifestStatus: HumanizerManifestStatus;
}

export interface HumanizerImportResult extends EccImportResult {
  manifest: HumanizerManifestStatus;
}
