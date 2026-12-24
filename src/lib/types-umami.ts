import type { EccCatalog, EccImportResult } from './types-extra';

export interface UmamiManifestStatus {
  ok: boolean;
  problems: string[];
  checked: number;
  total: number;
}

export interface UmamiCatalog extends EccCatalog {
  id: string;
  title: string;
  version: string;
  manifestStatus: UmamiManifestStatus;
}

export interface UmamiImportResult extends EccImportResult {
  manifest: UmamiManifestStatus;
}
