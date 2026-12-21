import { useState } from 'react';
import { LoaderCircle, Mic, Square } from 'lucide-react';
import { ConfirmDialog } from './Modal';
import { useToast } from './toast-context';
import { api, errorMessage } from '../lib/ipc';

export default function HexDictationButton({
  onText,
  disabled = false,
  className = '',
}: {
  onText: (text: string) => void;
  disabled?: boolean;
  className?: string;
}) {
  const { push } = useToast();
  const [consent, setConsent] = useState(false);
  const [active, setActive] = useState(false);
  const [busy, setBusy] = useState<'' | 'start' | 'stop'>('');

  const begin = async () => {
    if (busy) return;
    setConsent(false);
    setBusy('start');
    try {
      await api.hex.dictationStart();
      setActive(true);
      push('Dictée Hex démarrée. Cliquez sur « Arrêter et insérer » pour terminer.', 'info');
    } catch (err) {
      push(errorMessage(err), 'error');
    } finally {
      setBusy('');
    }
  };

  const stopAndInsert = async () => {
    if (busy) return;
    setBusy('stop');
    try {
      const result = await api.hex.dictationStop();
      setActive(false);
      const text = String(result?.text || '').trim();
      if (!text) {
        push('Aucun texte dicté.', 'info');
        return;
      }
      onText(text);
      push(
        `Dictée insérée (${result.chars} caractère(s)${result.truncated ? ', texte tronqué' : ''}).`,
        'success',
      );
    } catch (err) {
      push(errorMessage(err), 'error');
    } finally {
      setBusy('');
    }
  };

  const base = 'inline-flex shrink-0 items-center justify-center gap-2 rounded-xl border px-3 text-xs font-semibold transition disabled:cursor-not-allowed disabled:opacity-40';

  return (
    <>
      {active ? (
        <button
          type="button"
          onClick={() => void stopAndInsert()}
          disabled={disabled || busy !== ''}
          className={`${base} h-11 border-rose-400/50 bg-rose-400/10 text-rose-200 hover:bg-rose-400/20 ${className}`}
          aria-label="Arrêter la dictée Hex et insérer le texte"
        >
          {busy === 'stop' ? (
            <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" />
          ) : (
            <Square className="h-3.5 w-3.5" aria-hidden="true" />
          )}
          Arrêter et insérer
        </button>
      ) : (
        <button
          type="button"
          onClick={() => setConsent(true)}
          disabled={disabled || busy !== ''}
          className={`${base} h-11 border-line bg-panel-2 text-ink hover:border-neon/40 disabled:opacity-40 ${className}`}
          aria-label="Démarrer la dictée Hex"
        >
          {busy === 'start' ? (
            <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" />
          ) : (
            <Mic className="h-4 w-4 text-neon" aria-hidden="true" />
          )}
          Dictée Hex
        </button>
      )}
      <ConfirmDialog
        open={consent}
        title="Autoriser la dictée Hex ?"
        message="Hex utilise le microphone de cet ordinateur. La dictée démarre maintenant et s’arrête uniquement quand vous cliquez sur « Arrêter et insérer ». Aucun déclenchement autonome. Le texte reste local et aucun jeton n’est journalisé."
        confirmLabel="Démarrer la dictée"
        tone="primary"
        busy={busy === 'start'}
        onConfirm={() => void begin()}
        onCancel={() => {
          if (busy !== 'start') setConsent(false);
        }}
      />
    </>
  );
}
