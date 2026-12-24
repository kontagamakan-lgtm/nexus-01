import type { EccCatalog, EccImportResult } from './types-extra';

export interface VibeTradingManifestStatus {
  ok: boolean;
  problems: string[];
  checked: number;
  total: number;
}

export interface VibeTradingCatalog extends EccCatalog {
  id: string;
  title: string;
  version: string;
  manifestStatus: VibeTradingManifestStatus;
}

export interface VibeTradingImportResult extends EccImportResult {
  manifest: VibeTradingManifestStatus;
}
