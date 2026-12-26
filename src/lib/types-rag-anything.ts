import type { EccCatalog, EccImportResult } from './types-extra';

export interface RagAnythingManifestStatus {
  ok: boolean;
  problems: string[];
  checked: number;
  total: number;
}

export interface RagAnythingCatalog extends EccCatalog {
  id: string;
  title: string;
  version: string;
  manifestStatus: RagAnythingManifestStatus;
}

export interface RagAnythingImportResult extends EccImportResult {
  manifest: RagAnythingManifestStatus;
}
