export interface YtdlpFfmpegStatus {
  available: boolean;
  ffmpeg: string;
  ffprobe: string;
  version: string;
}

export interface YtdlpQuality {
  id: string;
  label: string;
  maxHeight: number;
}

export interface YtdlpStatus {
  installed: boolean;
  path: string;
  version: string;
  ffmpeg: YtdlpFfmpegStatus;
  degraded: boolean;
  mode: string;
  qualities: YtdlpQuality[];
  audioFormats: string[];
  maxDurationSeconds: number;
  maxFileBytes: number;
  maxThumbnailBytes: number;
  maxPlaylistEntries: number;
  maxPlaylistSelect: number;
  outputFolder: string;
  hint: string;
  allowedRoot: string;
  destination: string;
}

export interface YtdlpFormat {
  formatId: string;
  ext: string;
  height: number;
  fps: number;
  size: number;
  vcodec: string;
  acodec: string;
  note: string;
}

export interface YtdlpSubtitleList {
  manual: string[];
  automatic: string[];
}

export interface YtdlpInspectResult {
  ok: boolean;
  url: string;
  id: string;
  title: string;
  uploader: string;
  channel: string;
  extractor: string;
  durationSeconds: number;
  isLive: boolean;
  webpageUrl: string;
  thumbnail: string;
  formats: YtdlpFormat[];
  subtitles: YtdlpSubtitleList;
  estimatedBytes: number;
  tooLong: boolean;
  maxDurationSeconds: number;
  maxFileBytes: number;
}

export interface YtdlpPlaylistEntry {
  index: number;
  id: string;
  title: string;
  uploader: string;
  durationSeconds: number;
  url: string;
}

export interface YtdlpPlaylistPreview {
  ok: boolean;
  url: string;
  title: string;
  uploader: string;
  count: number;
  truncated: boolean;
  maxSelect: number;
  entries: YtdlpPlaylistEntry[];
}

export interface YtdlpDownloadInput {
  url: string;
  kind: 'video' | 'audio';
  quality?: string;
  audioFormat?: string;
  items?: number[];
}

export interface YtdlpDownloadedFile {
  name: string;
  relativePath: string;
  path: string;
  bytes: number;
}

export interface YtdlpDownloadResult extends YtdlpDownloadedFile {
  ok: boolean;
  kind: string;
  url: string;
  title: string;
  durationSeconds: number;
  quality: string;
  audioFormat: string;
  files: YtdlpDownloadedFile[];
}

export interface YtdlpThumbnail {
  name: string;
  relativePath: string;
  path: string;
  bytes: number;
  format: string;
}

export interface YtdlpBrainResult {
  written: boolean;
  reason?: string;
  title?: string;
  path?: string;
}

export interface YtdlpSubtitleInput {
  url: string;
  lang: string;
  auto?: boolean;
  includeThumbnail?: boolean;
}

export interface YtdlpSubtitleResult {
  ok: boolean;
  url: string;
  title: string;
  uploader: string;
  durationSeconds: number;
  language: string;
  auto: boolean;
  typeLabel: string;
  relativePath: string;
  path: string;
  name: string;
  bytes: number;
  chars: number;
  truncated: boolean;
  textPreview: string;
  thumbnail: YtdlpThumbnail | null;
  thumbnailWarning: string;
  brain: YtdlpBrainResult;
}
