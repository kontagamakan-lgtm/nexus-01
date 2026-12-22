import type { EccCatalog, EccImportResult } from './types-extra';
import type {
  YtdlpDownloadInput,
  YtdlpDownloadResult,
  YtdlpInspectResult,
  YtdlpPlaylistPreview,
  YtdlpStatus,
  YtdlpSubtitleInput,
  YtdlpSubtitleResult,
} from './types-ytdlp';

type Envelope<T> = { ok: true; data: T } | { ok: false; error: { code: string; message: string } };

export interface YtdlpBridge {
  ytdlp: {
    status: () => Promise<Envelope<YtdlpStatus>>;
    inspect: (url: string) => Promise<Envelope<YtdlpInspectResult>>;
    playlist: (url: string) => Promise<Envelope<YtdlpPlaylistPreview>>;
    download: (payload: YtdlpDownloadInput) => Promise<Envelope<YtdlpDownloadResult>>;
    subtitles: (payload: YtdlpSubtitleInput) => Promise<Envelope<YtdlpSubtitleResult>>;
  };
  ytdlpPack: {
    list: () => Promise<Envelope<EccCatalog>>;
    importItems: (items?: string[], allowRepin?: boolean) => Promise<Envelope<EccImportResult>>;
  };
}

export function createYtdlpApi(
  bridge: () => YtdlpBridge,
  unwrap: <T>(pending: Promise<Envelope<T>>) => Promise<T>,
) {
  return {
    ytdlp: {
      status: () => unwrap(bridge().ytdlp.status()),
      inspect: (url: string) => unwrap(bridge().ytdlp.inspect(url)),
      playlist: (url: string) => unwrap(bridge().ytdlp.playlist(url)),
      download: (payload: YtdlpDownloadInput) => unwrap(bridge().ytdlp.download(payload)),
      subtitles: (payload: YtdlpSubtitleInput) => unwrap(bridge().ytdlp.subtitles(payload)),
    },
    ytdlpPack: {
      list: () => unwrap(bridge().ytdlpPack.list()),
      importItems: (items?: string[], allowRepin?: boolean) => unwrap(bridge().ytdlpPack.importItems(items, allowRepin)),
    },
  };
}
