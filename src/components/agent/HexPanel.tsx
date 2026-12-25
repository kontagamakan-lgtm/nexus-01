import { useCallback, useEffect, useState } from 'react';
import {
  AudioLines,
  BookOpenText,
  ClipboardCopy,
  Download,
  FileCheck2,
  FileImage,
  History,
  List,
  LoaderCircle,
  RefreshCw,
  Save,
  ShieldCheck,
} from 'lucide-react';
import { useToast } from '../toast-context';
import { api, errorMessage } from '../../lib/ipc';
import { formatDate } from '../../lib/constants';
import HexDictationButton from '../HexDictationButton';
import type {
  HexAnnotationPreview,
  HexHistoryEntry,
  HexHistoryPreview,
  HexMeetingList,
  HexStatus,
  HexTranscribeResult,
} from '../../lib/types';

function inputClass(): string {
  return 'w-full rounded-xl border border-line bg-panel-2 px-3 py-2.5 text-sm focus:border-neon/60 disabled:opacity-50';
}

function smallButton(): string {
  return 'inline-flex items-center justify-center gap-1.5 rounded-lg border border-line px-3 py-2 text-xs font-semibold text-ink transition hover:bg-panel-2 disabled:cursor-not-allowed disabled:opacity-40';
}

function fmtDate(ms: number): string {
  const value = Number(ms);
  if (!Number.isFinite(value) || value <= 0) return 'date inconnue';
  try {
    return formatDate(new Date(value).toISOString());
  } catch {
    return 'date inconnue';
  }
}

function fmtDuration(ms: number): string {
  const total = Math.max(0, Math.floor((Number(ms) || 0) / 1000));
  const minutes = Math.floor(total / 60);
  const seconds = total % 60;
  return `${minutes} min ${String(seconds).padStart(2, '0')} s`;
}

export default function HexPanel() {
  const { push } = useToast();
  const [status, setStatus] = useState<HexStatus | null>(null);
  const [statusError, setStatusError] = useState('');
  const [busy, setBusy] = useState('');
  const [meetings, setMeetings] = useState<HexMeetingList | null>(null);
  const [meetingMsg, setMeetingMsg] = useState('');
  const [audioPath, setAudioPath] = useState('');
  const [audioName, setAudioName] = useState('');
  const [transcript, setTranscript] = useState<HexTranscribeResult | null>(null);
  const [audioMsg, setAudioMsg] = useState('');
  const [noteText, setNoteText] = useState('');
  const [noteMsg, setNoteMsg] = useState('');
  const [glossary, setGlossary] = useState('');
  const [glossaryMsg, setGlossaryMsg] = useState('');
  const [historySince, setHistorySince] = useState('');
  const [historyUntil, setHistoryUntil] = useState('');
  const [historyApp, setHistoryApp] = useState('');
  const [history, setHistory] = useState<HexHistoryPreview | null>(null);
  const [historyFilters, setHistoryFilters] = useState<{ since: string; until: string; app: string }>({ since: '', until: '', app: '' });
  const [historySelected, setHistorySelected] = useState<string[]>([]);
  const [historyMsg, setHistoryMsg] = useState('');
  const [annotationPath, setAnnotationPath] = useState('');
  const [annotation, setAnnotation] = useState<HexAnnotationPreview | null>(null);
  const [annotationMsg, setAnnotationMsg] = useState('');

  const loadStatus = useCallback(async (announce = false) => {
    try {
      const next = await api.hex.status();
      setStatus(next);
      setStatusError('');
      if (announce) push(`Statut Hex actualisé : ${next.label || 'inconnu'}.`, 'info');
    } catch (err) {
      setStatus(null);
      setStatusError(errorMessage(err));
      if (announce) push(errorMessage(err), 'error');
    }
  }, [push]);

  useEffect(() => {
    let alive = true;
    const timer = window.setTimeout(() => {
      void loadStatus();
      api.settings.get()
        .then((config) => {
          if (alive) setGlossary(typeof config?.hexGlossary === 'string' ? config.hexGlossary : '');
        })
        .catch(() => {
          // Glossaire optionnel : le panneau reste utilisable.
        });
    }, 0);
    return () => {
      alive = false;
      window.clearTimeout(timer);
    };
  }, [loadStatus]);

  useEffect(() => {
    const onFocus = () => {
      if (!busy) void loadStatus();
    };
    window.addEventListener('focus', onFocus);
    return () => window.removeEventListener('focus', onFocus);
  }, [busy, loadStatus]);

  const ready = status?.ready === true;
  const notReadyHint = status?.state === 'absent'
    ? 'Hex absent : les actions CLI sont désactivées. Installez Hex depuis l’assistant de premier démarrage, ajoutez-le au PATH ou définissez NEXUS_HEX, puis rouvrez NEXUS-01.'
    : status?.state === 'model_missing'
      ? 'Modèle Hex manquant : ouvrez Hex, installez un modèle local, puis rafraîchissez le statut.'
      : !ready
        ? 'Hex n’est pas prêt : ouvrez Hex avec son modèle local, puis cliquez sur « Rafraîchir le statut Hex ».'
        : '';

  const run = async (name: string, fn: () => Promise<void>) => {
    if (busy) return;
    setBusy(name);
    try {
      await fn();
    } catch (err) {
      push(errorMessage(err), 'error');
    } finally {
      setBusy('');
    }
  };

  const copyDiagnostic = async () => {
    try {
      const out = await api.hex.diagnostic();
      setStatus(out);
      await navigator.clipboard?.writeText(out.text || '');
      push('Diagnostic Hex copié.', 'success');
    } catch (err) {
      push(errorMessage(err), 'error');
    }
  };

  const loadMeetings = () => run('meetings', async () => {
    const out = await api.hex.listMeetings();
    setMeetings(out);
    setMeetingMsg(out.meetings.length === 0 ? 'Aucune réunion Hex locale.' : `${out.meetings.length} réunion(s) listée(s).`);
  });

  const importMeeting = (id: string, title: string) => run(`import-${id}`, async () => {
    const out = await api.hex.importMeeting(id);
    const line = out.duplicate
      ? `Déjà importée : ${out.relativePath}`
      : `Réunion importée : ${out.relativePath}${out.indexed ? ' · indexée' : ''}${out.brain?.written ? ' · note Obsidian écrite' : ''}`;
    setMeetingMsg(`${title} : ${line}`);
    push(out.duplicate ? line : 'Réunion Hex importée.', out.duplicate ? 'info' : 'success');
  });

  const exportMeeting = (id: string, format: 'srt' | 'vtt') => run(`sub-${id}-${format}`, async () => {
    const out = await api.hex.exportSubtitles(id, format);
    const line = `Sous-titres ${format.toUpperCase()} exportés : ${out.relativePath} (${out.bytes} octets).`;
    setMeetingMsg(line);
    push(line, 'success');
  });

  const runTranscribe = () => run('transcribe', async () => {
    if (!audioPath.trim()) {
      push('Indiquez un fichier audio ou vidéo du dossier autorisé.', 'error');
      return;
    }
    setAudioMsg('Transcription en cours…');
    const out = await api.hex.transcribe(audioPath.trim());
    setTranscript(out);
    setAudioMsg(`Transcription terminée : ${out.chars} caractère(s)${out.truncated ? ', tronquée' : ''}.`);
    push('Transcription Hex terminée.', 'success');
  });

  const saveAudioNote = () => run('save-audio', async () => {
    if (!transcript?.text) {
      push('Lancez d’abord une transcription.', 'error');
      return;
    }
    const out = await api.hex.saveTranscript(audioName.trim() || 'Transcription audio', transcript.text, 'transcription');
    setAudioMsg(`Note enregistrée : ${out.relativePath}${out.indexed ? ' · indexée' : ''}${out.brain?.written ? ' · Obsidian' : ''}`);
    push('Transcription enregistrée comme note.', 'success');
  });

  const saveGlossary = () => run('save-glossary', async () => {
    if (glossary.length > 8000) {
      push('Glossaire Hex trop long (8000 caractères maximum).', 'error');
      return;
    }
    const next = await api.settings.save({ hexGlossary: glossary.trim() });
    setGlossary(next.hexGlossary || '');
    setGlossaryMsg('Glossaire Hex enregistré.');
    window.dispatchEvent(new Event('nexus:refresh'));
    push('Glossaire Hex enregistré.', 'success');
  });

  const exportVocabulary = () => run('export-words', async () => {
    const out = await api.hex.exportVocabulary(glossary.trim());
    const line = `${out.relativePath} : ${out.terms} terme(s), format ${out.format} v${out.version}.`;
    setGlossaryMsg(line);
    push('Vocabulaire .hexwords exporté. Relisez-le avant de l’importer dans Hex.', 'success');
  });

  const previewHistory = () => run('history-preview', async () => {
    const filters = { since: historySince.trim(), until: historyUntil.trim(), app: historyApp.trim() };
    const out = await api.hex.historyPreview({ ...filters, limit: 50 });
    setHistory(out);
    setHistoryFilters(filters);
    setHistorySelected([]);
    setHistoryMsg(out.entries.length === 0 ? 'Aucune dictée sur cet intervalle.' : `${out.entries.length} dictée(s) trouvée(s).`);
  });

  const toggleHistory = (id: string) => {
    setHistorySelected((current) => (current.includes(id) ? current.filter((row) => row !== id) : [...current, id]));
  };

  const importHistory = () => run('history-import', async () => {
    if (historySelected.length === 0) {
      push('Sélectionnez au moins une dictée.', 'error');
      return;
    }
    const out = await api.hex.historyImport({ ...historyFilters, ids: historySelected });
    const parts = [`${out.imported.length} importée(s)`];
    if (out.duplicates.length > 0) parts.push(`${out.duplicates.length} déjà présente(s)`);
    if (out.errors.length > 0) parts.push(`${out.errors.length} erreur(s)`);
    const line = `Historique Hex : ${parts.join(', ')}${out.indexed ? ' · indexé' : ''}.`;
    setHistoryMsg(line);
    setHistorySelected([]);
    push(line, out.imported.length > 0 ? 'success' : 'info');
  });

  const inspectAnnotation = () => run('annotation-inspect', async () => {
    if (!annotationPath.trim()) {
      push('Indiquez un dossier .hexannotation du dossier autorisé.', 'error');
      return;
    }
    setAnnotationMsg('Lecture du dossier et OCR des images…');
    const out = await api.hex.annotationInspect(annotationPath.trim());
    setAnnotation(out);
    setAnnotationMsg(`Aperçu : ${out.images.length} image(s), ${out.ocrChars} caractère(s) OCR.`);
  });

  const importAnnotation = () => run('annotation-import', async () => {
    if (!annotation) {
      push('Analysez d’abord le dossier .hexannotation.', 'error');
      return;
    }
    const out = await api.hex.annotationImport(annotationPath.trim());
    const line = `Rapport importé : ${out.relativePath} (${out.images} image(s), ${out.ocrChars} caractère(s) OCR)${out.indexed ? ' · indexé' : ''}.`;
    setAnnotationMsg(line);
    push('Capture Annotate importée.', 'success');
  });

  const statusTone = status?.ready
    ? 'border-neon-lime/30 bg-neon-lime/5 text-neon-lime'
    : status?.state === 'model_missing'
      ? 'border-rose-400/30 bg-rose-400/10 text-rose-200'
      : 'border-amber-400/30 bg-amber-400/10 text-amber-100';

  return (
    <section className="rounded-2xl border border-line bg-panel p-5">
      <div className="mb-2 flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 className="flex items-center gap-2 text-sm font-semibold">
            <AudioLines className="h-4 w-4 text-neon" aria-hidden="true" /> Hex (externe, lecture seule)
          </h2>
          <p className="mt-1 text-sm text-ink-dim">
            Réunions locales, transcription audio, dictée, vocabulaire .hexwords, historique de dictée et captures Annotate.
            NEXUS-01 ne met pas Hex à jour et ne démarre ni n’arrête aucun enregistrement de réunion.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={() => void loadStatus(true)} disabled={busy !== ''} className={smallButton()}>
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" /> Rafraîchir le statut Hex
          </button>
          <button type="button" onClick={() => void copyDiagnostic()} disabled={busy !== ''} className={smallButton()}>
            <ClipboardCopy className="h-3.5 w-3.5" aria-hidden="true" /> Copier le diagnostic Hex
          </button>
        </div>
      </div>

      {statusError && (
        <p role="alert" className="mb-3 rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-200">
          {statusError}
        </p>
      )}
      <div className={`mb-3 rounded-xl border p-3 text-xs ${statusTone}`}>
        {status ? (
          <>
            <p className="font-semibold">{status.label || 'Statut Hex inconnu'}</p>
            <p className="mt-1 text-ink-dim">
              Version : {status.version || 'inconnue'} · Binaire : {status.binary || 'introuvable'}
              {status.model ? ` · Modèle : ${status.model.name || status.model.id}${status.model.installed ? ' (installé)' : ' (manquant)'}` : ''}
            </p>
            <p className="mt-1 text-ink-dim">{status.message || 'Lecture seule.'}</p>
            <p className="mt-1 flex items-start gap-1.5 text-ink-dim">
              <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-neon" aria-hidden="true" />
              <span>
                Enregistrement de réunion : aucun contrôle start/stop dans NEXUS-01.
                {status.meeting && (status.meeting.state || status.meeting.title)
                  ? ` Statut Hex : ${status.meeting.state || 'en cours'}${status.meeting.title ? ` · ${status.meeting.title}` : ''}${status.meeting.elapsedSeconds ? ` · ${status.meeting.elapsedSeconds} s` : ''}.`
                  : ' Aucun enregistrement signalé.'}
              </span>
            </p>
          </>
        ) : (
          <p className="text-ink-dim">Détection de Hex en cours…</p>
        )}
        {!ready && <p className="mt-2 font-medium text-amber-100">{notReadyHint}</p>}
      </div>

      <div className="space-y-4">
        <div className="rounded-xl border border-line bg-panel-2/40 p-3">
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
            <h3 className="flex items-center gap-2 text-xs font-semibold text-ink">
              <List className="h-3.5 w-3.5 text-neon" aria-hidden="true" /> Réunions Hex (import humain)
            </h3>
            <button type="button" onClick={() => void loadMeetings()} disabled={!ready || busy !== ''} className={smallButton()}>
              {busy === 'meetings' ? <LoaderCircle className="h-3.5 w-3.5 animate-spin" aria-hidden="true" /> : <List className="h-3.5 w-3.5" aria-hidden="true" />}
              Lister les réunions Hex
            </button>
          </div>
          <p className="mb-2 text-xs text-ink-dim">
            Copie dans <code className="break-all font-mono">&lt;dossier autorisé&gt;/Hex/Reunions</code>, dédoublonnage par identifiant, taille bornée, audit et option Obsidian. Aucune synchronisation automatique.
          </p>
          {meetings && meetings.meetings.length > 0 && (
            <ul className="mb-2 space-y-2">
              {meetings.meetings.map((meeting) => (
                <li key={meeting.id} className="rounded-lg border border-line bg-panel p-2 text-xs">
                  <p className="font-semibold text-ink">{meeting.title}</p>
                  <p className="break-all font-mono text-[11px] text-ink-dim">
                    {meeting.id} · {fmtDate(meeting.timestampMs)} · {fmtDuration(meeting.durationMs)}
                    {meeting.application ? ` · ${meeting.application}` : ''}{meeting.inProgress ? ' · en cours' : ''}
                  </p>
                  {meeting.warnings.length > 0 && <p className="mt-1 text-amber-200">{meeting.warnings.join(' · ')}</p>}
                  <div className="mt-2 flex flex-wrap gap-2">
                    <button type="button" onClick={() => void importMeeting(meeting.id, meeting.title)} disabled={busy !== ''} className={smallButton()}>
                      Importer la réunion
                    </button>
                    <button type="button" onClick={() => void exportMeeting(meeting.id, 'srt')} disabled={busy !== ''} className={smallButton()}>
                      Exporter SRT
                    </button>
                    <button type="button" onClick={() => void exportMeeting(meeting.id, 'vtt')} disabled={busy !== ''} className={smallButton()}>
                      Exporter VTT
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}
          {(meetings?.truncated || (meetings?.skipped || 0) > 0) && (
            <p className="mb-2 text-xs text-amber-200">
              Liste bornée : {meetings?.skipped || 0} réunion(s) ignorée(s), affichage tronqué si nécessaire.
            </p>
          )}
          {meetingMsg && <p className="break-all text-xs text-neon">{meetingMsg}</p>}
        </div>

        <div className="rounded-xl border border-line bg-panel-2/40 p-3">
          <h3 className="mb-2 flex items-center gap-2 text-xs font-semibold text-ink">
            <FileCheck2 className="h-3.5 w-3.5 text-neon" aria-hidden="true" /> Audio et vidéo (hex transcribe)
          </h3>
          <div className="grid gap-2 sm:grid-cols-2">
            <div>
              <label htmlFor="hex-audio-path" className="mb-1 block text-xs font-semibold text-ink-dim">
                Fichier du dossier autorisé (WAV, MP3, FLAC, Ogg, WebM, MP4, M4A, MOV…)
              </label>
              <input id="hex-audio-path" value={audioPath} onChange={(event) => setAudioPath(event.target.value)} placeholder="Audio/interview.mp3" className={`${inputClass()} font-mono text-xs`} />
            </div>
            <div>
              <label htmlFor="hex-audio-name" className="mb-1 block text-xs font-semibold text-ink-dim">
                Titre de la note (optionnel)
              </label>
              <input id="hex-audio-name" value={audioName} onChange={(event) => setAudioName(event.target.value)} placeholder="Interview client" className={`${inputClass()} font-mono text-xs`} />
            </div>
          </div>
          <div className="mt-2 flex flex-wrap gap-2">
            <button type="button" onClick={() => void runTranscribe()} disabled={!ready || busy !== ''} className={smallButton()}>
              {busy === 'transcribe' ? <LoaderCircle className="h-3.5 w-3.5 animate-spin" aria-hidden="true" /> : <FileCheck2 className="h-3.5 w-3.5" aria-hidden="true" />}
              Transcrire avec Hex
            </button>
            <button type="button" onClick={() => void saveAudioNote()} disabled={!transcript?.text || busy !== ''} className={smallButton()}>
              <Save className="h-3.5 w-3.5" aria-hidden="true" /> Enregistrer la transcription en note
            </button>
          </div>
          <p className="mt-2 text-xs text-ink-dim">
            Le modèle Hex doit déjà être installé. Aucun téléchargement de modèle. Taille maximale 200 Mo, sortie bornée, texte indexable ou note.
          </p>
          {audioMsg && <p className="mt-2 break-all text-xs text-neon">{audioMsg}</p>}
          {transcript?.text && (
            <pre className="mt-2 max-h-56 overflow-auto whitespace-pre-wrap break-words rounded-lg bg-panel p-3 text-xs text-ink">{transcript.text}</pre>
          )}
        </div>

        <div className="rounded-xl border border-line bg-panel-2/40 p-3">
          <h3 className="mb-2 flex items-center gap-2 text-xs font-semibold text-ink">
            <AudioLines className="h-3.5 w-3.5 text-neon" aria-hidden="true" /> Dictée Hex et note vocale
          </h3>
          <p className="mb-2 text-xs text-ink-dim">
            Dictée sur clic humain uniquement, avec consentement microphone. Commandes CLI autorisées : démarrage et arrêt avec impression du texte. Aucun lancement automatique, aucun jeton journalisé.
          </p>
          <div className="mb-2 flex flex-wrap items-center gap-2">
            <HexDictationButton
              disabled={!ready}
              status={status}
              onText={(text) => {
                setNoteText((current) => `${current ? `${current} ` : ''}${text}`);
                setNoteMsg('Dictée insérée dans la note ci-dessous. Relisez puis enregistrez.');
              }}
            />
            <span className="text-xs text-ink-dim">{ready ? 'Le texte arrive dans la note après « Arrêter et insérer ».' : notReadyHint}</span>
          </div>
          <label htmlFor="hex-note-text" className="mb-1 block text-xs font-semibold text-ink-dim">
            Note dictée (modifiable)
          </label>
          <textarea
            id="hex-note-text"
            rows={3}
            value={noteText}
            onChange={(event) => setNoteText(event.target.value)}
            placeholder="Le texte dicté apparaît ici…"
            className={`${inputClass()} resize-y`}
          />
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => void run('save-note', async () => {
                if (!noteText.trim()) {
                  push('La note dictée est vide.', 'error');
                  return;
                }
                const out = await api.hex.saveTranscript('Note dictée Hex', noteText, 'dictee');
                setNoteMsg(`Note enregistrée : ${out.relativePath}${out.indexed ? ' · indexée' : ''}${out.brain?.written ? ' · Obsidian' : ''}`);
                push('Note dictée enregistrée.', 'success');
              })}
              disabled={!noteText.trim() || busy !== ''}
              className={smallButton()}
            >
              <Save className="h-3.5 w-3.5" aria-hidden="true" /> Enregistrer la note dictée
            </button>
            {noteMsg && <span className="break-all text-xs text-neon">{noteMsg}</span>}
          </div>
        </div>

        <div className="rounded-xl border border-line bg-panel-2/40 p-3">
          <h3 className="mb-2 flex items-center gap-2 text-xs font-semibold text-ink">
            <BookOpenText className="h-3.5 w-3.5 text-neon" aria-hidden="true" /> Vocabulaire .hexwords
          </h3>
          <label htmlFor="hex-glossary" className="mb-1 block text-xs font-semibold text-ink-dim">
            Glossaire NEXUS : un terme par ligne. Optionnel : terme | sons like séparés par des virgules
          </label>
          <textarea
            id="hex-glossary"
            rows={3}
            value={glossary}
            onChange={(event) => setGlossary(event.target.value)}
            placeholder={'NEXUS-01 | nexus zéro un\nMarc Dupont | marc du pont'}
            className={`${inputClass()} resize-y font-mono text-xs`}
          />
          <div className="mt-2 flex flex-wrap gap-2">
            <button type="button" onClick={() => void saveGlossary()} disabled={busy !== ''} className={smallButton()}>
              <Save className="h-3.5 w-3.5" aria-hidden="true" /> Enregistrer le glossaire Hex
            </button>
            <button type="button" onClick={() => void exportVocabulary()} disabled={busy !== ''} className={smallButton()}>
              {busy === 'export-words' ? <LoaderCircle className="h-3.5 w-3.5 animate-spin" aria-hidden="true" /> : <Download className="h-3.5 w-3.5" aria-hidden="true" />}
              Exporter .hexwords
            </button>
          </div>
          <p className="mt-2 text-xs text-ink-dim">
            Export manuel vers <code className="break-all font-mono">&lt;dossier autorisé&gt;/Hex/vocabulaire.hexwords</code>, relu avant import dans Hex. Un mot courant mal choisi peut remplacer du texte normal. L’export reste manuel ; l’auto-évolution peut modifier le glossaire.
          </p>
          {glossaryMsg && <p className="mt-2 break-all text-xs text-neon">{glossaryMsg}</p>}
        </div>

        <div className="rounded-xl border border-line bg-panel-2/40 p-3">
          <h3 className="mb-2 flex items-center gap-2 text-xs font-semibold text-ink">
            <History className="h-3.5 w-3.5 text-neon" aria-hidden="true" /> Historique de dictée Hex (aperçu avant import)
          </h3>
          <div className="grid gap-2 sm:grid-cols-3">
            <div>
              <label htmlFor="hex-history-since" className="mb-1 block text-xs font-semibold text-ink-dim">Depuis (AAAA-MM-JJ)</label>
              <input id="hex-history-since" value={historySince} onChange={(event) => setHistorySince(event.target.value)} placeholder="2026-12-12" className={`${inputClass()} font-mono text-xs`} />
            </div>
            <div>
              <label htmlFor="hex-history-until" className="mb-1 block text-xs font-semibold text-ink-dim">Jusqu’à (AAAA-MM-JJ)</label>
              <input id="hex-history-until" value={historyUntil} onChange={(event) => setHistoryUntil(event.target.value)} placeholder="2026-12-19" className={`${inputClass()} font-mono text-xs`} />
            </div>
            <div>
              <label htmlFor="hex-history-app" className="mb-1 block text-xs font-semibold text-ink-dim">Application (optionnel)</label>
              <input id="hex-history-app" value={historyApp} onChange={(event) => setHistoryApp(event.target.value)} placeholder="Hex" className={`${inputClass()} font-mono text-xs`} />
            </div>
          </div>
          <div className="mt-2 flex flex-wrap gap-2">
            <button type="button" onClick={() => void previewHistory()} disabled={!ready || busy !== ''} className={smallButton()}>
              {busy === 'history-preview' ? <LoaderCircle className="h-3.5 w-3.5 animate-spin" aria-hidden="true" /> : <History className="h-3.5 w-3.5" aria-hidden="true" />}
              Aperçu de l’historique Hex
            </button>
            <button type="button" onClick={() => void importHistory()} disabled={!ready || historySelected.length === 0 || busy !== ''} className={smallButton()}>
              <Download className="h-3.5 w-3.5" aria-hidden="true" /> Importer les dictées sélectionnées ({historySelected.length})
            </button>
          </div>
          <p className="mt-2 text-xs text-ink-dim">
            Texte privé, rétention Hex de 7 jours par défaut (affichée si fournie : {history?.retention || 'non mesurée'}). Import humain avec aperçu, sans surveillance continue ni synchronisation. Écrit dans <code className="font-mono">Hex/Historique</code> et le cerveau si activé.
          </p>
          {historyMsg && <p className="mt-2 text-xs text-neon">{historyMsg}</p>}
          {history && history.entries.length > 0 && (
            <ul className="mt-2 max-h-72 space-y-2 overflow-auto">
              {history.entries.map((entry: HexHistoryEntry) => (
                <li key={entry.id} className="rounded-lg border border-line bg-panel p-2 text-xs">
                  <label className="flex items-start gap-2">
                    <input
                      type="checkbox"
                      checked={historySelected.includes(entry.id)}
                      onChange={() => toggleHistory(entry.id)}
                      aria-label={`Sélectionner la dictée ${entry.id}`}
                      className="mt-0.5 h-3.5 w-3.5 accent-cyan-400"
                    />
                    <span className="min-w-0">
                      <span className="block font-semibold text-ink">{fmtDate(entry.timestamp_ms)} · {entry.application || 'application inconnue'} · {entry.kind || 'type inconnu'}</span>
                      <span className="mt-0.5 block whitespace-pre-wrap break-words text-ink-dim">{entry.final_text.slice(0, 280)}{entry.final_text.length > 280 || entry.truncated ? '…' : ''}</span>
                    </span>
                  </label>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="rounded-xl border border-line bg-panel-2/40 p-3">
          <h3 className="mb-2 flex items-center gap-2 text-xs font-semibold text-ink">
            <FileImage className="h-3.5 w-3.5 text-neon" aria-hidden="true" /> Captures Annotate .hexannotation
          </h3>
          <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
            <div className="min-w-0 flex-1">
              <label htmlFor="hex-annotation-path" className="mb-1 block text-xs font-semibold text-ink-dim">
                Dossier .hexannotation du dossier autorisé
              </label>
              <input id="hex-annotation-path" value={annotationPath} onChange={(event) => setAnnotationPath(event.target.value)} placeholder="Captures/bug-01.hexannotation" className={`${inputClass()} font-mono text-xs`} />
            </div>
            <div className="flex flex-wrap gap-2">
              <button type="button" onClick={() => void inspectAnnotation()} disabled={busy !== ''} className={smallButton()}>
                {busy === 'annotation-inspect' ? <LoaderCircle className="h-3.5 w-3.5 animate-spin" aria-hidden="true" /> : <FileImage className="h-3.5 w-3.5" aria-hidden="true" />}
                Analyser le dossier
              </button>
              <button type="button" onClick={() => void importAnnotation()} disabled={!annotation || busy !== ''} className={smallButton()}>
                <Download className="h-3.5 w-3.5" aria-hidden="true" /> Importer le rapport Annotate
              </button>
            </div>
          </div>
          <p className="mt-2 text-xs text-ink-dim">
            Lecture de summary.md, annotation.json et des images (manifeste 64 Mo maximum, 12 images maximum). OCR Tesseract NEXUS réutilisé. Import humain uniquement ; Snow Shot reste le moyen par défaut pour les captures.
          </p>
          {annotationMsg && <p className="mt-2 break-all text-xs text-neon">{annotationMsg}</p>}
          {annotation && (
            <div className="mt-2 rounded-lg border border-line bg-panel p-2 text-xs">
              <p className="font-semibold text-ink">{annotation.title}</p>
              <p className="break-all font-mono text-[11px] text-ink-dim">
                {annotation.relativePath} · version {annotation.annotationVersion || 'inconnue'} · {annotation.manifestBytes} octet(s) · {annotation.images.length}/{annotation.imageCount} image(s)
              </p>
              {annotation.summary && <p className="mt-1 whitespace-pre-wrap break-words text-ink-dim">{annotation.summary.slice(0, 400)}{annotation.summary.length > 400 || annotation.summaryTruncated ? '…' : ''}</p>}
              {annotation.annotationFacts.length > 0 && (
                <ul className="mt-1 list-disc pl-4 text-ink-dim">
                  {annotation.annotationFacts.slice(0, 8).map((fact) => <li key={fact}>{fact}</li>)}
                </ul>
              )}
              {annotation.images.length > 0 && (
                <ul className="mt-1 space-y-1 text-ink-dim">
                  {annotation.images.map((image) => (
                    <li key={image.relativePath}>
                      <span className="font-mono text-[11px]">{image.relativePath}</span> : {image.text ? `${image.chars} caractère(s) OCR · ${image.text.slice(0, 160)}${image.text.length > 160 ? '…' : ''}` : image.error || 'aucun texte OCR'}
                    </li>
                  ))}
                </ul>
              )}
              {annotation.warnings.length > 0 && <p className="mt-1 text-amber-200">{annotation.warnings.join(' · ')}</p>}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
