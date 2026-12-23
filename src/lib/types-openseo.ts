import type { EccCatalog, EccImportResult } from './types-extra';

export interface OpenseoManifestStatus {
  ok: boolean;
  problems: string[];
  checked: number;
  total: number;
}

export interface OpenseoCatalog extends EccCatalog {
  id: string;
  title: string;
  version: string;
  manifestStatus: OpenseoManifestStatus;
}

export interface OpenseoImportResult extends EccImportResult {
  manifest: OpenseoManifestStatus;
}
