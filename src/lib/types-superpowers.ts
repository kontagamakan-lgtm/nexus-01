import type { EccCatalog, EccImportResult } from './types-extra';

export interface SuperpowersManifestStatus {
  ok: boolean;
  problems: string[];
  checked: number;
  total: number;
}

export interface SuperpowersCatalog extends EccCatalog {
  id: string;
  title: string;
  version: string;
  manifestStatus: SuperpowersManifestStatus;
}

export interface SuperpowersImportResult extends EccImportResult {
  manifest: SuperpowersManifestStatus;
}
