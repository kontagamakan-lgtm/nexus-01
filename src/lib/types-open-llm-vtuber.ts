import type { EccCatalog, EccImportResult } from './types-extra';

export interface OpenLlmVtuberManifestStatus {
  ok: boolean;
  problems: string[];
  checked: number;
  total: number;
}

export interface OpenLlmVtuberCatalog extends EccCatalog {
  id: string;
  title: string;
  version: string;
  manifestStatus: OpenLlmVtuberManifestStatus;
}

export interface OpenLlmVtuberImportResult extends EccImportResult {
  manifest: OpenLlmVtuberManifestStatus;
}
