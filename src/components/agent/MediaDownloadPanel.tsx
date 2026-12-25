import { useCallback, useEffect, useState } from 'react';
import { Download, FileText, ListVideo, LoaderCircle, RefreshCw, TriangleAlert } from 'lucide-react';
import { useToast } from '../toast-context';
import { api, errorMessage } from '../../lib/ipc';
import type {
  YtdlpDownloadResult,
  YtdlpInspectResult,
  YtdlpPlaylistPreview,
  YtdlpStatus,
} from '../../lib/types';

type MediaKind = 'metadata' | 'video' | 'audio' | 'subtitles';

const inputClass =
  'w-full rounded-xl border border-line bg-panel-2 px-3 py-2 text-sm focus:border-neon/60 disabled:opacity-50';
const secondaryButton =
  'inline-flex items-center justify-center gap-1.5 rounded-lg border border-line px-3 py-2 text-xs font-semibold text-ink transition hover:bg-panel-2 disabled:cursor-not-allowed disabled:opacity-40';
const primaryButton =
  'inline-flex items-center justify-center gap-1.5 rounded-lg border border-neon/50 bg-neon/10 px-4 py-2 text-sm font-semibold text-neon transition hover:bg-neon/20 disabled:cursor-not-allowed disabled:opacity-40';

function formatBytes(bytes: number): string {
  const value = Math.max(0, Number(bytes) || 0);
  if (value < 1024) return `${Math.round(value)} o`;
  const units = ['Ko', 'Mo', 'Go'];
  let size = value / 1024;
  let index = 0;
  while (size >= 1024 && index < units.length - 1) {
    size /= 1024;
    index += 1;
  }
  return `${size.toLocaleString('fr-FR', { maximumFractionDigits: 1 })} ${units[index]}`;
}

function formatDuration(seconds: number): string {
  const total = Math.max(0, Math.round(Number(seconds) || 0));
  if (!total) return 'inconnue';
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  return h > 0 ? `${h} h ${String(m).padStart(2, '0')} min` : `${m} min ${String(s).padStart(2, '0')} s`;
}

/**
 * Carte « Télécharger un média » : action manuelle uniquement, dans l’onglet
 * existant Documents et OCR. Aucune URL ni option n’est envoyée au modèle.
 */
export default function MediaDownloadPanel() {
  const { push } = useToast();
  const [status, setStatus] = useState<YtdlpStatus | null>(null);
  const [url, setUrl] = useState('');
  const [kind, setKind] = useState<MediaKind>('metadata');
  const [quality, setQuality] = useState('720p');
  const [audioFormat, setAudioFormat] = useState('m4a');
  const [subtitleChoice, setSubtitleChoice] = useState('');
  const [includeThumbnail, setIncludeThumbnail] = useState(false);
  const [inspection, setInspection] = useState<YtdlpInspectResult | null>(null);
  const [playlist, setPlaylist] = useState<YtdlpPlaylistPreview | null>(null);
  const [selectedItems, setSelectedItems] = useState<number[]>([]);
  const [busy, setBusy] = useState('');
  const [result, setResult] = useState('');
  const [playlistResult, setPlaylistResult] = useState('');

  const refresh = useCallback(async () => {
    try {
      setStatus(await api.ytdlp.status());
    } catch (err) {
      push(errorMessage(err), 'error');
    }
  }, [push]);

  useEffect(() => {
    let alive = true;
    api.ytdlp
      .status()
      .then((next) => {
        if (alive) setStatus(next);
      })
      .catch((err) => {
        if (alive) push(errorMessage(err), 'error');
      });
    return () => {
      alive = false;
    };
  }, [push]);

  const installed = Boolean(status?.installed);
  const ffmpegOk = Boolean(status?.ffmpeg.available);

  const applyInspection = (next: YtdlpInspectResult) => {
    setInspection(next);
    if (next.subtitles.manual.length > 0) setSubtitleChoice(`manual:${next.subtitles.manual[0]}`);
    else if (next.subtitles.automatic.length > 0) setSubtitleChoice(`auto:${next.subtitles.automatic[0]}`);
    else setSubtitleChoice('');
  };

  const inspect = async (): Promise<YtdlpInspectResult | null> => {
    if (!url.trim()) {
      push('Indiquez l’URL publique d’un média.', 'error');
      return null;
    }
    setBusy('inspect');
    setResult('');
    try {
      const next = await api.ytdlp.inspect(url.trim());
      applyInspection(next);
      setPlaylist(null);
      setSelectedItems([]);
      return next;
    } catch (err) {
      push(errorMessage(err), 'error');
      return null;
    } finally {
      setBusy('');
    }
  };

  const loadPlaylist = async () => {
    if (!url.trim()) {
      push('Indiquez l’URL publique d’une playlist.', 'error');
      return;
    }
    setBusy('playlist');
    setPlaylistResult('');
    try {
      const next = await api.ytdlp.playlist(url.trim());
      setPlaylist(next);
      setSelectedItems([]);
      if (next.entries.length === 0) push('Aucun élément trouvé dans cette playlist.', 'info');
    } catch (err) {
      push(errorMessage(err), 'error');
    } finally {
      setBusy('');
    }
  };

  const toggleItem = (index: number) => {
    const max = playlist?.maxSelect || status?.maxPlaylistSelect || 5;
    if (selectedItems.includes(index)) {
      setSelectedItems(selectedItems.filter((value) => value !== index));
      return;
    }
    if (selectedItems.length >= max) {
      push(`Sélection limitée à ${max} éléments.`, 'info');
      return;
    }
    setSelectedItems([...selectedItems, index]);
  };

  const runDownload = async () => {
    if (!installed) {
      push('yt-dlp est absent : installez-le dans Paramètres → Outils externes.', 'error');
      return;
    }
    if (!url.trim()) {
      push('Indiquez l’URL publique d’un média.', 'error');
      return;
    }
    setBusy('download');
    setResult('');
    try {
      const downloadKind = kind === 'audio' ? 'audio' : 'video';
      const downloaded: YtdlpDownloadResult = await api.ytdlp.download({
        url: url.trim(),
        kind: downloadKind,
        quality,
        audioFormat: downloadKind === 'audio' ? audioFormat : undefined,
      });
      setResult(`Fichier enregistré : ${downloaded.relativePath} (${formatBytes(downloaded.bytes)}).`);
      push('Téléchargement terminé dans Medias.', 'success');
      if (downloadKind === 'audio') {
        try {
          const transcript = await api.hex.transcribe(downloaded.relativePath);
          const saved = await api.hex.saveTranscript(
            downloaded.title || 'Transcription média',
            transcript.text,
            'transcription',
          );
          setResult(
            `Audio enregistré : ${downloaded.relativePath} (${formatBytes(downloaded.bytes)}). Transcription Hex enregistrée : ${saved.relativePath || saved.path} (${saved.chars} caractères).`,
          );
          push('Transcription locale Hex terminée.', 'success');
        } catch (err) {
          push(`Audio enregistré, mais transcription Hex impossible : ${errorMessage(err)}`, 'error');
        }
      }
    } catch (err) {
      push(errorMessage(err), 'error');
    } finally {
      setBusy('');
    }
  };

  const runSubtitles = async () => {
    if (!installed) {
      push('yt-dlp est absent : installez-le dans Paramètres → Outils externes.', 'error');
      return;
    }
    if (!url.trim()) {
      push('Indiquez l’URL publique d’un média.', 'error');
      return;
    }
    setBusy('subtitles');
    setResult('');
    try {
      let current = inspection && inspection.url === url.trim() ? inspection : null;
      if (!current) {
        try {
          current = await api.ytdlp.inspect(url.trim());
          applyInspection(current);
        } catch (err) {
          push(errorMessage(err), 'error');
          return;
        }
      }
      let choice = subtitleChoice;
      if (!choice) {
        if (current.subtitles.manual.length > 0) choice = `manual:${current.subtitles.manual[0]}`;
        else if (current.subtitles.automatic.length > 0) choice = `auto:${current.subtitles.automatic[0]}`;
      }
      if (!choice) {
        push('Aucun sous-titre manuel ou automatique disponible pour ce média.', 'error');
        return;
      }
      const [mode, ...rest] = choice.split(':');
      const lang = rest.join(':');
      const saved = await api.ytdlp.subtitles({
        url: url.trim(),
        lang,
        auto: mode === 'auto',
        includeThumbnail,
      });
      const brainText = saved.brain?.written
        ? 'Note source ajoutée au cerveau Obsidian.'
        : 'Cerveau Obsidian non activé : note Markdown enregistrée dans Medias.';
      const thumbText = saved.thumbnail
        ? ` Miniature : ${saved.thumbnail.relativePath}.`
        : saved.thumbnailWarning
          ? ` ${saved.thumbnailWarning}`
          : '';
      setResult(
        `Sous-titres ${saved.typeLabel} (${saved.language}) : ${saved.relativePath}. ${brainText}${thumbText}${saved.truncated ? ' Texte tronqué.' : ''}`,
      );
      push('Sous-titres convertis en Markdown.', 'success');
    } catch (err) {
      push(errorMessage(err), 'error');
    } finally {
      setBusy('');
    }
  };

  const downloadPlaylist = async () => {
    if (!installed || !playlist) return;
    if (selectedItems.length === 0) {
      push('Sélectionnez au moins un élément de la playlist.', 'error');
      return;
    }
    setBusy('playlist-download');
    setPlaylistResult('');
    try {
      const downloadKind = kind === 'audio' ? 'audio' : 'video';
      const downloaded = await api.ytdlp.download({
        url: playlist.url,
        kind: downloadKind,
        quality,
        audioFormat: downloadKind === 'audio' ? audioFormat : undefined,
        items: selectedItems,
      });
      const names = downloaded.files.map((file) => file.relativePath).join(', ');
      setPlaylistResult(`${downloaded.files.length} fichier(s) enregistré(s) dans Medias : ${names}.`);
      push('Téléchargement de la sélection terminé.', 'success');
    } catch (err) {
      push(errorMessage(err), 'error');
    } finally {
      setBusy('');
    }
  };

  const subtitleOptions = inspection
    ? [
        ...inspection.subtitles.manual.map((lang) => ({ value: `manual:${lang}`, label: `${lang} · manuel` })),
        ...inspection.subtitles.automatic.map((lang) => ({ value: `auto:${lang}`, label: `${lang} · automatique` })),
      ]
    : [];

  return (
    <section aria-labelledby="media-download-heading" className="rounded-2xl border border-line bg-panel p-5">
      <div className="mb-2 flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 id="media-download-heading" className="flex items-center gap-2 text-sm font-semibold">
            <Download className="h-4 w-4 text-neon" aria-hidden="true" /> Télécharger un média
          </h2>
          <p className="mt-1 text-sm text-ink-dim">
            Action manuelle avec yt-dlp : inspection sans téléchargement, vidéo, audio m4a/mp3 puis
            transcription locale Hex, sous-titres vers Markdown et cerveau Obsidian, playlist contrôlée.
            Les métadonnées affichées sont des données non fiables.
          </p>
        </div>
        <button type="button" className={secondaryButton} onClick={() => void refresh()} disabled={busy !== ''}>
          <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" /> Vérifier les outils
        </button>
      </div>

      {status && (
        <div className="mt-2 space-y-1 rounded-xl border border-line bg-panel-2/50 px-3 py-2 text-xs">
          <p className={installed ? 'text-neon' : 'text-amber-200'}>
            {installed
              ? `yt-dlp installé${status.version ? ` · version ${status.version}` : ''} · ${status.path}`
              : 'yt-dlp absent : installez-le dans Paramètres → Outils externes (source officielle, SHA-256 vérifiée).'}
          </p>
          <p className={ffmpegOk ? 'text-ink-dim' : 'text-amber-200'}>
            {ffmpegOk
              ? `ffmpeg et ffprobe disponibles${status.ffmpeg.version ? ` · ${status.ffmpeg.version}` : ''}`
              : 'ffmpeg/ffprobe absents : mode dégradé, téléchargement vidéo simple et sous-titres seulement.'}
          </p>
          <p className="break-all text-ink-dim">
            Destination : {status.destination || 'choisissez d’abord un dossier autorisé dans l’onglet Agent'} · qualité fixe 1080p/720p/480p/360p · durée max {Math.round(status.maxDurationSeconds / 60)} min · taille max {formatBytes(status.maxFileBytes)} · playlist max {status.maxPlaylistSelect} éléments.
          </p>
        </div>
      )}

      <div className="mt-3 flex flex-wrap items-center gap-2 rounded-xl border border-amber-400/30 bg-amber-400/10 px-3 py-2 text-xs text-amber-100">
        <TriangleAlert className="h-4 w-4 shrink-0" aria-hidden="true" />
        Téléchargez uniquement des contenus dont vous avez les droits ou pour un usage personnel autorisé. Aucun contournement de DRM ni de paywall.
      </div>

      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        <div className="sm:col-span-2">
          <label htmlFor="ytdlp-url" className="mb-1.5 block text-xs font-semibold text-ink-dim">
            URL publique du média ou de la playlist
          </label>
          <input
            id="ytdlp-url"
            value={url}
            onChange={(event) => setUrl(event.target.value)}
            placeholder="https://exemple.test/video"
            className={`${inputClass} font-mono text-xs`}
            disabled={busy !== ''}
          />
        </div>
        <div>
          <label htmlFor="ytdlp-kind" className="mb-1.5 block text-xs font-semibold text-ink-dim">
            Type d’opération
          </label>
          <select
            id="ytdlp-kind"
            value={kind}
            onChange={(event) => setKind(event.target.value as MediaKind)}
            disabled={busy !== ''}
            className={inputClass}
          >
            <option value="metadata">Métadonnées (inspection seule)</option>
            <option value="video">Vidéo</option>
            <option value="audio">Audio puis transcription Hex</option>
            <option value="subtitles">Sous-titres vers Markdown et Obsidian</option>
          </select>
        </div>
        <div>
          <label htmlFor="ytdlp-quality" className="mb-1.5 block text-xs font-semibold text-ink-dim">
            Qualité vidéo (liste fixe)
          </label>
          <select
            id="ytdlp-quality"
            value={quality}
            onChange={(event) => setQuality(event.target.value)}
            disabled={busy !== ''}
            className={inputClass}
          >
            {(status?.qualities || [
              { id: '1080p', label: '1080p (Full HD)', maxHeight: 1080 },
              { id: '720p', label: '720p (HD)', maxHeight: 720 },
              { id: '480p', label: '480p (SD)', maxHeight: 480 },
              { id: '360p', label: '360p (léger)', maxHeight: 360 },
            ]).map((item) => (
              <option key={item.id} value={item.id}>{item.label}</option>
            ))}
          </select>
        </div>
        {kind === 'audio' && (
          <div>
            <label htmlFor="ytdlp-audio-format" className="mb-1.5 block text-xs font-semibold text-ink-dim">
              Format audio (ffmpeg obligatoire)
            </label>
            <select
              id="ytdlp-audio-format"
              value={audioFormat}
              onChange={(event) => setAudioFormat(event.target.value)}
              disabled={busy !== '' || !ffmpegOk}
              className={inputClass}
            >
              <option value="m4a">m4a</option>
              <option value="mp3">mp3</option>
            </select>
            {!ffmpegOk && <p className="mt-1 text-[11px] text-amber-200">ffmpeg/ffprobe requis pour ce mode.</p>}
          </div>
        )}
        {kind === 'subtitles' && (
          <div>
            <label htmlFor="ytdlp-sub-lang" className="mb-1.5 block text-xs font-semibold text-ink-dim">
              Langue et type de sous-titres
            </label>
            <select
              id="ytdlp-sub-lang"
              value={subtitleChoice}
              onChange={(event) => setSubtitleChoice(event.target.value)}
              disabled={busy !== '' || subtitleOptions.length === 0}
              className={inputClass}
            >
              {subtitleOptions.length === 0 && <option value="">Inspectez d’abord le média</option>}
              {inspection && inspection.subtitles.manual.length > 0 && (
                <optgroup label="Sous-titres manuels">
                  {inspection.subtitles.manual.map((lang) => (
                    <option key={`m-${lang}`} value={`manual:${lang}`}>{lang}</option>
                  ))}
                </optgroup>
              )}
              {inspection && inspection.subtitles.automatic.length > 0 && (
                <optgroup label="Sous-titres automatiques">
                  {inspection.subtitles.automatic.map((lang) => (
                    <option key={`a-${lang}`} value={`auto:${lang}`}>{lang}</option>
                  ))}
                </optgroup>
              )}
            </select>
            <label className="mt-2 flex items-center gap-2 text-xs text-ink-dim">
              <input
                type="checkbox"
                checked={includeThumbnail}
                onChange={(event) => setIncludeThumbnail(event.target.checked)}
                disabled={busy !== ''}
                className="h-3.5 w-3.5 accent-cyan-400"
              />
              Joindre la miniature (optionnel, jpg/png/webp, 2 Mo max)
            </label>
          </div>
        )}
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-2">
        <button type="button" className={secondaryButton} onClick={() => void inspect()} disabled={busy !== '' || !installed}>
          {busy === 'inspect' ? <LoaderCircle className="h-3.5 w-3.5 animate-spin" aria-hidden="true" /> : <FileText className="h-3.5 w-3.5" aria-hidden="true" />}
          Inspecter (sans télécharger)
        </button>
        {kind === 'subtitles' ? (
          <button type="button" className={primaryButton} onClick={() => void runSubtitles()} disabled={busy !== '' || !installed}>
            {busy === 'subtitles' ? <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" /> : <FileText className="h-4 w-4" aria-hidden="true" />}
            Récupérer les sous-titres en Markdown
          </button>
        ) : (
          <button
            type="button"
            className={primaryButton}
            onClick={() => void (kind === 'metadata' ? inspect() : runDownload())}
            disabled={busy !== '' || !installed || (kind === 'audio' && !ffmpegOk)}
          >
            {busy === 'download' ? <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" /> : <Download className="h-4 w-4" aria-hidden="true" />}
            {kind === 'metadata' ? 'Lire les métadonnées' : kind === 'audio' ? 'Extraire l’audio et transcrire avec Hex' : 'Télécharger la vidéo'}
          </button>
        )}
        <button type="button" className={secondaryButton} onClick={() => void loadPlaylist()} disabled={busy !== '' || !installed}>
          {busy === 'playlist' ? <LoaderCircle className="h-3.5 w-3.5 animate-spin" aria-hidden="true" /> : <ListVideo className="h-3.5 w-3.5" aria-hidden="true" />}
          Afficher la playlist
        </button>
      </div>

      {result && (
        <p role="status" className="mt-3 break-all rounded-xl border border-neon/40 bg-neon/10 px-3 py-2 text-xs text-neon">
          {result}
        </p>
      )}

      {inspection && (
        <div className="mt-4 rounded-xl border border-line bg-panel-2/40 p-3 text-xs">
          <p className="font-semibold text-ink">Métadonnées inspectées (données non fiables, aucun fichier écrit)</p>
          <p className="mt-1 break-words text-ink">{inspection.title}</p>
          <p className="mt-1 text-ink-dim">
            Auteur : {inspection.uploader || inspection.channel || 'inconnu'} · Source : {inspection.extractor || 'inconnue'} · Durée : {formatDuration(inspection.durationSeconds)}
            {inspection.isLive ? ' · en direct (refusé au téléchargement)' : ''}
            {inspection.tooLong ? ' · dépasse la durée maximale' : ''}
          </p>
          <p className="mt-1 break-words text-ink-dim">
            Taille estimée : {inspection.estimatedBytes ? formatBytes(inspection.estimatedBytes) : 'inconnue'} · Formats : {inspection.formats.length} · Sous-titres manuels : {inspection.subtitles.manual.join(', ') || 'aucun'} · automatiques : {inspection.subtitles.automatic.join(', ') || 'aucun'}
          </p>
          {inspection.formats.length > 0 && (
            <p className="mt-1 break-words font-mono text-[11px] text-ink-dim">
              {inspection.formats.slice(0, 8).map((format) => `${format.formatId || '?'} ${format.ext}${format.height ? ` ${format.height}p` : ''}${format.size ? ` ${formatBytes(format.size)}` : ''}`).join(' · ')}
            </p>
          )}
        </div>
      )}

      {playlist && (
        <div className="mt-4 rounded-xl border border-line bg-panel-2/40 p-3 text-xs">
          <p className="font-semibold text-ink">
            Playlist : {playlist.title} · {playlist.count} élément(s){playlist.truncated ? ' (aperçu limité à 50)' : ''}
          </p>
          <p className="mt-1 text-ink-dim">
            Sélectionnez au plus {playlist.maxSelect} éléments, puis téléchargez uniquement cette sélection. Jamais de téléchargement complet automatique.
          </p>
          <ul className="mt-2 max-h-56 space-y-1 overflow-auto">
            {playlist.entries.map((entry) => (
              <li key={`${entry.index}-${entry.id}`}>
                <label className="flex items-start gap-2 rounded-lg px-2 py-1 hover:bg-panel">
                  <input
                    type="checkbox"
                    checked={selectedItems.includes(entry.index)}
                    onChange={() => toggleItem(entry.index)}
                    disabled={busy !== ''}
                    aria-label={`Sélectionner l’élément ${entry.index}`}
                    className="mt-0.5 h-3.5 w-3.5 accent-cyan-400"
                  />
                  <span className="min-w-0 break-words text-ink-dim">
                    <span className="font-mono">{entry.index}.</span> {entry.title}
                    {entry.durationSeconds ? ` · ${formatDuration(entry.durationSeconds)}` : ''}
                  </span>
                </label>
              </li>
            ))}
          </ul>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <button
              type="button"
              className={secondaryButton}
              onClick={() => void downloadPlaylist()}
              disabled={busy !== '' || selectedItems.length === 0 || (kind === 'audio' && !ffmpegOk)}
            >
              {busy === 'playlist-download' ? <LoaderCircle className="h-3.5 w-3.5 animate-spin" aria-hidden="true" /> : <Download className="h-3.5 w-3.5" aria-hidden="true" />}
              Télécharger la sélection ({selectedItems.length}/{playlist.maxSelect})
            </button>
            <span className="text-ink-dim">Type utilisé : {kind === 'audio' ? 'audio' : 'vidéo'} · qualité {kind === 'audio' ? audioFormat : quality}.</span>
          </div>
          {playlistResult && <p role="status" className="mt-2 break-all text-neon">{playlistResult}</p>}
        </div>
      )}
    </section>
  );
}
