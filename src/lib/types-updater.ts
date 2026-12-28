export interface UpdateStatus {
  state:
    | 'idle'
    | 'disabled'
    | 'checking'
    | 'not-available'
    | 'available'
    | 'downloading'
    | 'downloaded'
    | 'installing'
    | 'error';
  currentVersion: string;
  availableVersion: string;
  releaseName: string;
  releaseDate: string;
  releaseNotes: string;
  percent: number;
  transferred: number;
  total: number;
  bytesPerSecond: number;
  lastCheckAt: string;
  lastError: string;
  canCheck: boolean;
  canDownload: boolean;
  canInstall: boolean;
}
