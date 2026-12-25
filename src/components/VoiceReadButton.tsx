import { useCallback, useEffect, useRef, useState } from 'react';
import { LoaderCircle, Square, Volume2 } from 'lucide-react';
import { api, errorMessage } from '../lib/ipc';
import { useOptionalToast } from './toast-context';

interface VoiceReadButtonProps {
  text: string;
  className?: string;
  enabled?: boolean;
  engine?: 'system' | 'chatterbox';
  fallback?: boolean;
}

function decodeAudioBase64(base64: string): ArrayBuffer {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index);
  return bytes.buffer as ArrayBuffer;
}

function VoiceReadControl({
  clean,
  className = '',
  engine = 'system',
  fallback = true,
}: {
  clean: string;
  className?: string;
  engine?: 'system' | 'chatterbox';
  fallback?: boolean;
}) {
  const toast = useOptionalToast();
  const [speaking, setSpeaking] = useState(false);
  const [busy, setBusy] = useState(false);
  const audioContextRef = useRef<AudioContext | null>(null);
  const sourceRef = useRef<AudioBufferSourceNode | null>(null);
  const cancelledRef = useRef(false);

  const stopAudio = useCallback(() => {
    const source = sourceRef.current;
    sourceRef.current = null;
    if (source) {
      try {
        source.onended = null;
        source.stop();
      } catch {
        // Source déjà arrêtée.
      }
    }
    const context = audioContextRef.current;
    audioContextRef.current = null;
    if (context) {
      try {
        void context.close();
      } catch {
        // Contexte déjà fermé.
      }
    }
  }, []);

  useEffect(() => () => {
    cancelledRef.current = true;
    stopAudio();
    if (typeof window !== 'undefined' && window.speechSynthesis) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // Synthèse déjà arrêtée.
      }
    }
  }, [stopAudio]);

  const speakSystem = (value: string): boolean => {
    if (typeof window === 'undefined' || !window.speechSynthesis) return false;
    try {
      const synth = window.speechSynthesis;
      synth.cancel();
      if (typeof SpeechSynthesisUtterance === 'undefined') return false;
      const utterance = new SpeechSynthesisUtterance(value.slice(0, 4000));
      utterance.lang = 'fr-FR';
      utterance.rate = 1;
      utterance.onend = () => setSpeaking(false);
      utterance.onerror = () => setSpeaking(false);
      setSpeaking(true);
      synth.speak(utterance);
      return true;
    } catch {
      setSpeaking(false);
      return false;
    }
  };

  const stop = () => {
    cancelledRef.current = true;
    stopAudio();
    if (typeof window !== 'undefined' && window.speechSynthesis) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // Rien à arrêter.
      }
    }
    setSpeaking(false);
    setBusy(false);
  };

  const readChatterbox = async (value: string) => {
    cancelledRef.current = false;
    setBusy(true);
    try {
      const result = await api.freefall.voiceSynthesize({ text: value.slice(0, 3000) });
      if (cancelledRef.current) return;
      if (!result?.audioBase64) throw new Error('Audio Chatterbox vide.');
      const Context = typeof window !== 'undefined' ? window.AudioContext : undefined;
      if (typeof Context !== 'function') throw new Error('Lecture audio locale indisponible dans cette interface.');
      const buffer = decodeAudioBase64(result.audioBase64);
      const context = new Context();
      audioContextRef.current = context;
      if (context.state === 'suspended' && typeof context.resume === 'function') {
        try {
          await context.resume();
        } catch {
          // Le démarrage ci-dessous signale l’échec éventuel.
        }
      }
      const decoded = await context.decodeAudioData(buffer);
      if (cancelledRef.current || audioContextRef.current !== context) {
        try {
          void context.close();
        } catch {
          // Contexte déjà fermé.
        }
        return;
      }
      const source = context.createBufferSource();
      source.buffer = decoded;
      source.connect(context.destination);
      source.onended = () => {
        if (sourceRef.current !== source) return;
        sourceRef.current = null;
        const current = audioContextRef.current;
        audioContextRef.current = null;
        if (current) {
          try {
            void current.close();
          } catch {
            // Contexte déjà fermé.
          }
        }
        setSpeaking(false);
      };
      sourceRef.current = source;
      source.start();
      setSpeaking(true);
      setBusy(false);
      toast?.push(
        `Lecture locale Chatterbox (${result.model} · watermark ${result.watermark || 'perth'}).`,
        'success',
      );
    } catch (err) {
      if (cancelledRef.current) return;
      stopAudio();
      setBusy(false);
      const useFallback = fallback
        && typeof window !== 'undefined'
        && typeof window.speechSynthesis !== 'undefined'
        && typeof SpeechSynthesisUtterance !== 'undefined';
      if (useFallback) {
        toast?.push(`Chatterbox indisponible (${errorMessage(err)}). Repli sur la synthèse Windows locale.`, 'info');
        if (!speakSystem(value)) toast?.push(errorMessage(err), 'error');
      } else {
        toast?.push(errorMessage(err), 'error');
      }
    }
  };

  const read = () => {
    if (speaking || busy) {
      stop();
      return;
    }
    if (engine === 'chatterbox') {
      void readChatterbox(clean);
      return;
    }
    stopAudio();
    cancelledRef.current = false;
    speakSystem(clean);
  };

  return (
    <button
      type="button"
      onClick={read}
      aria-pressed={speaking}
      aria-label={busy ? 'Annuler la synthèse vocale' : speaking ? 'Arrêter la lecture vocale' : 'Lire la réponse à voix haute'}
      title={engine === 'chatterbox' ? 'Lecture locale Chatterbox (127.0.0.1), sur clic' : 'Lecture vocale locale (Windows), sur clic'}
      className={`inline-flex items-center gap-1 rounded-lg border border-line px-2 py-1 text-[11px] text-ink-dim transition hover:bg-panel-2 hover:text-ink ${className}`}
    >
      {busy ? (
        <LoaderCircle className="h-3 w-3 animate-spin" aria-hidden="true" />
      ) : speaking ? (
        <Square className="h-3 w-3" aria-hidden="true" />
      ) : (
        <Volume2 className="h-3 w-3" aria-hidden="true" />
      )}
      {busy ? 'Synthèse…' : speaking ? 'Arrêter' : 'Lire'}
    </button>
  );
}

/**
 * Lecture vocale optionnelle (Freefall) : synthèse locale de Windows via
 * window.speechSynthesis, ou pont Chatterbox local sur 127.0.0.1 si activé.
 * La lecture démarre uniquement sur clic explicite « Lire ». En cas d’échec
 * Chatterbox, repli optionnel sur la synthèse Windows locale.
 */
export default function VoiceReadButton({
  text,
  className = '',
  enabled = false,
  engine = 'system',
  fallback = true,
}: VoiceReadButtonProps) {
  const supported = engine === 'chatterbox'
    || (typeof window !== 'undefined' && typeof window.speechSynthesis !== 'undefined');
  const clean = String(text || '').trim();
  if (!enabled || !supported || !clean) return null;
  return (
    <VoiceReadControl
      clean={clean}
      className={className}
      engine={engine}
      fallback={fallback}
    />
  );
}
