import type { EccCatalog, EccImportResult } from './types-extra';

export interface AutohedgeManifestStatus {
  ok: boolean;
  problems: string[];
  checked: number;
  total: number;
}

export interface AutohedgeCatalog extends EccCatalog {
  id: string;
  title: string;
  version: string;
  manifestStatus: AutohedgeManifestStatus;
}

export interface AutohedgeImportResult extends EccImportResult {
  manifest: AutohedgeManifestStatus;
}
