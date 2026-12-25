import type { EccCatalog, EccImportResult } from './types-extra';

export interface UnslopManifestStatus {
  ok: boolean;
  problems: string[];
  checked: number;
  total: number;
}

export interface UnslopCatalog extends EccCatalog {
  id: string;
  title: string;
  version: string;
  license: string;
  attribution: string;
  manifestStatus: UnslopManifestStatus;
}

export interface UnslopImportResult extends EccImportResult {
  manifest: UnslopManifestStatus;
}
