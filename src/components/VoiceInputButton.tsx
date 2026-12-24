import { useEffect, useRef, useState } from 'react';
import { LoaderCircle, Mic, Square } from 'lucide-react';
import { api, errorMessage } from '../lib/ipc';
import { blobToWav } from '../lib/audio-wav';
import { useToast } from './toast-context';

const CONSENT_KEY = 'nexus.voiceConsent';
const MAX_RECORD_MS = 60000;
const MAX_AUDIO_BYTES = 8 * 1024 * 1024;

interface VoiceInputButtonProps {
  onText: (text: string) => void;
  disabled?: boolean;
  enabled?: boolean;
}

function pickMime(): string {
  if (typeof MediaRecorder === 'undefined') return '';
  const candidates = ['audio/webm;codecs=opus', 'audio/webm', 'audio/ogg;codecs=opus', 'audio/ogg', 'audio/mp4'];
  for (const type of candidates) {
    try {
      if (typeof MediaRecorder.isTypeSupported !== 'function' || MediaRecorder.isTypeSupported(type)) return type;
    } catch {
      // Type ignoré.
    }
  }
  return '';
}

/**
 * Dictée locale optionnelle (Freefall) : le micro est capturé dans l’interface
 * et l’audio part uniquement vers le serveur whisper.cpp local sur 127.0.0.1.
 * Consentement demandé avant le premier enregistrement.
 */
export default function VoiceInputButton({ onText, disabled = false, enabled = false }: VoiceInputButtonProps) {
  const { push } = useToast();
  const [recording, setRecording] = useState(false);
  const [busy, setBusy] = useState(false);
  const [askConsent, setAskConsent] = useState(false);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<number | null>(null);
  const enabledRef = useRef(enabled);

  const cleanup = () => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    const stream = streamRef.current;
    if (stream) {
      for (const track of stream.getTracks()) {
        try {
          track.stop();
        } catch {
          // Piste déjà arrêtée.
        }
      }
    }
    streamRef.current = null;
    recorderRef.current = null;
  };

  useEffect(() => () => cleanup(), []);

  useEffect(() => {
    enabledRef.current = enabled;
    if (enabled) return;
    try {
      if (recorderRef.current && recorderRef.current.state === 'recording') recorderRef.current.stop();
    } catch {
      // Enregistrement déjà arrêté.
    }
    cleanup();
  }, [enabled]);

  if (!enabled) return null;

  const transcribe = async (blob: Blob, mime: string) => {
    if (!enabledRef.current) return;
    if (blob.size < 16) {
      push('Enregistrement vide. Réessayez en parlant plus près du micro.', 'error');
      return;
    }
    if (blob.size > MAX_AUDIO_BYTES) {
      push('Enregistrement trop long (8 Mo maximum, 60 secondes maximum).', 'error');
      return;
    }
    setBusy(true);
    try {
      const readBase64 = async () => {
        const dataUrl = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(String(reader.result || ''));
          reader.onerror = () => reject(new Error('Lecture audio impossible.'));
          reader.readAsDataURL(blob);
        });
        const comma = dataUrl.indexOf(',');
        return (comma >= 0 ? dataUrl.slice(comma + 1) : dataUrl).replace(/\s+/g, '');
      };
      let audioBase64 = '';
      let payloadMime = mime;
      try {
        const wav = await blobToWav(blob);
        audioBase64 = wav.audioBase64;
        payloadMime = wav.mime;
      } catch {
        // Repli : le serveur whisper.cpp local peut convertir le WebM avec --convert.
        audioBase64 = await readBase64();
      }
      const out = await api.freefall.voiceTranscribe({ audioBase64, mime: payloadMime });
      if (out.text) onText(out.text);
      push('Dictée transcrite localement (whisper.cpp, 127.0.0.1).', 'success');
    } catch (err) {
      push(errorMessage(err), 'error');
    } finally {
      setBusy(false);
    }
  };

  const startRecording = async () => {
    if (!enabledRef.current) return;
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      push('Micro indisponible dans cette interface.', 'error');
      return;
    }
    const mime = pickMime();
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      const recorder = mime ? new MediaRecorder(stream, { mimeType: mime }) : new MediaRecorder(stream);
      recorderRef.current = recorder;
      chunksRef.current = [];
      recorder.ondataavailable = (event) => {
        if (event.data && event.data.size > 0) chunksRef.current.push(event.data);
      };
      recorder.onstop = () => {
        const type = recorder.mimeType || mime || 'audio/webm';
        const blob = new Blob(chunksRef.current, { type });
        chunksRef.current = [];
        setRecording(false);
        cleanup();
        void transcribe(blob, type.split(';')[0]);
      };
      recorder.onerror = () => {
        setRecording(false);
        cleanup();
        push('Enregistrement micro interrompu.', 'error');
      };
      recorder.start();
      setRecording(true);
      timerRef.current = window.setTimeout(() => {
        if (recorderRef.current && recorderRef.current.state === 'recording') {
          recorderRef.current.stop();
        }
      }, MAX_RECORD_MS);
    } catch {
      cleanup();
      push('Accès au micro refusé ou indisponible. La dictée reste désactivée.', 'error');
    }
  };

  const handleClick = () => {
    if (!enabledRef.current || busy) return;
    if (recording) {
      try {
        recorderRef.current?.stop();
      } catch {
        setRecording(false);
        cleanup();
      }
      return;
    }
    let consent = false;
    try {
      consent = window.localStorage.getItem(CONSENT_KEY) === '1';
    } catch {
      consent = false;
    }
    if (!consent) {
      setAskConsent(true);
      return;
    }
    void startRecording();
  };

  const acceptConsent = () => {
    try {
      window.localStorage.setItem(CONSENT_KEY, '1');
    } catch {
      // Consentement valable pour la session seulement.
    }
    setAskConsent(false);
    void startRecording();
  };

  return (
    <div className="relative shrink-0">
      <button
        type="button"
        onClick={handleClick}
        disabled={disabled || busy}
        aria-label={recording ? 'Arrêter la dictée' : 'Dicter une demande (micro local)'}
        title="Dicter (whisper.cpp local sur 127.0.0.1 uniquement)"
        className={`flex h-11 w-11 items-center justify-center rounded-xl border transition disabled:cursor-not-allowed disabled:opacity-40 ${
          recording
            ? 'border-rose-500/50 bg-rose-500/15 text-rose-200'
            : 'border-line bg-panel-2 text-ink-dim hover:text-ink'
        }`}
      >
        {busy ? (
          <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" />
        ) : recording ? (
          <Square className="h-4 w-4" aria-hidden="true" />
        ) : (
          <Mic className="h-4 w-4" aria-hidden="true" />
        )}
      </button>
      {askConsent && (
        <div
          role="dialog"
          aria-label="Consentement microphone"
          className="absolute bottom-14 right-0 z-40 w-72 rounded-xl border border-line bg-panel p-3 text-left text-xs shadow-xl"
        >
          <p className="font-semibold text-ink">Autoriser le microphone ?</p>
          <p className="mt-1 text-ink-dim">
            La dictée enregistre votre voix et l’envoie uniquement au serveur whisper.cpp local sur
            127.0.0.1. Aucun audio ne part vers le cloud. Vous pouvez arrêter à tout moment.
          </p>
          <div className="mt-2 flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setAskConsent(false)}
              className="rounded-lg border border-line px-2.5 py-1 text-ink-dim hover:text-ink"
            >
              Refuser
            </button>
            <button
              type="button"
              onClick={acceptConsent}
              className="rounded-lg border border-neon/50 bg-neon/10 px-2.5 py-1 font-semibold text-neon hover:bg-neon/20"
            >
              Autoriser le micro
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
