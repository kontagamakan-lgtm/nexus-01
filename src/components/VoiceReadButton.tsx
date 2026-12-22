import { useEffect, useState } from 'react';
import { Square, Volume2 } from 'lucide-react';

interface VoiceReadButtonProps {
  text: string;
  className?: string;
  enabled?: boolean;
}

/**
 * Lecture vocale optionnelle (Freefall) : synthèse vocale locale de Windows
 * via window.speechSynthesis, uniquement sur clic explicite « Lire ».
 */
export default function VoiceReadButton({ text, className = '', enabled = false }: VoiceReadButtonProps) {
  const [speaking, setSpeaking] = useState(false);

  useEffect(() => () => {
    // Arrête la lecture seulement si ce bouton lisait.
    if (speaking && typeof window !== 'undefined' && window.speechSynthesis) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // Synthèse déjà arrêtée.
      }
    }
  }, [speaking]);

  useEffect(() => {
    if (enabled) return;
    if (typeof window !== 'undefined' && window.speechSynthesis) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // Synthèse déjà arrêtée.
      }
    }
  }, [enabled]);

  const supported = typeof window !== 'undefined' && typeof window.speechSynthesis !== 'undefined';
  const clean = String(text || '').trim();
  if (!enabled || !supported || !clean) return null;

  const stop = () => {
    try {
      window.speechSynthesis.cancel();
    } catch {
      // Rien à arrêter.
    }
    setSpeaking(false);
  };

  const read = () => {
    if (!enabled) {
      stop();
      return;
    }
    if (speaking) {
      stop();
      return;
    }
    try {
      const synth = window.speechSynthesis;
      synth.cancel();
      if (typeof SpeechSynthesisUtterance !== 'undefined') {
        const utterance = new SpeechSynthesisUtterance(clean.slice(0, 4000));
        utterance.lang = 'fr-FR';
        utterance.rate = 1;
        utterance.onend = () => setSpeaking(false);
        utterance.onerror = () => setSpeaking(false);
        setSpeaking(true);
        synth.speak(utterance);
        return;
      }
      setSpeaking(false);
    } catch {
      setSpeaking(false);
    }
  };

  return (
    <button
      type="button"
      onClick={read}
      aria-pressed={speaking}
      aria-label={speaking ? 'Arrêter la lecture vocale' : 'Lire la réponse à voix haute'}
      title="Lecture vocale locale (Windows), sur clic"
      className={`inline-flex items-center gap-1 rounded-lg border border-line px-2 py-1 text-[11px] text-ink-dim transition hover:bg-panel-2 hover:text-ink ${className}`}
    >
      {speaking ? <Square className="h-3 w-3" aria-hidden="true" /> : <Volume2 className="h-3 w-3" aria-hidden="true" />}
      {speaking ? 'Arrêter' : 'Lire'}
    </button>
  );
}
