import type { EccCatalog, EccImportResult } from './types-extra';

export interface ArtexManifestStatus {
  ok: boolean;
  problems: string[];
  checked: number;
  total: number;
}

export interface ArtexCatalog extends EccCatalog {
  id: string;
  title: string;
  version: string;
  manifestStatus: ArtexManifestStatus;
}

export interface ArtexImportResult extends EccImportResult {
  manifest: ArtexManifestStatus;
}
