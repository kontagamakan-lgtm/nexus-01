import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { LoaderCircle, Mic, Square } from 'lucide-react';
import { ConfirmDialog } from './Modal';
import { useToast } from './toast-context';
import { api, errorMessage } from '../lib/ipc';
import type { HexStatus } from '../lib/types';

export default function HexDictationButton({
  onText,
  disabled = false,
  className = '',
  status: externalStatus,
}: {
  onText: (text: string) => void;
  disabled?: boolean;
  className?: string;
  status?: HexStatus | null;
}) {
  const { push } = useToast();
  const hintId = useId();
  const [consent, setConsent] = useState(false);
  const [active, setActive] = useState(false);
  const [busy, setBusy] = useState<'' | 'start' | 'stop'>('');
  const [internalStatus, setInternalStatus] = useState<HexStatus | null>(null);
  const [internalChecked, setInternalChecked] = useState(false);
  const [internalError, setInternalError] = useState('');
  const aliveRef = useRef(true);
  const usesExternalStatus = externalStatus !== undefined;
  const status = usesExternalStatus ? externalStatus : internalStatus;
  const statusChecked = usesExternalStatus ? true : internalChecked;
  const ready = status?.ready === true;

  useEffect(() => {
    aliveRef.current = true;
    return () => {
      aliveRef.current = false;
    };
  }, []);

  const refreshStatus = useCallback(async () => {
    if (usesExternalStatus) return;
    try {
      const next = await api.hex.status();
      if (!aliveRef.current) return;
      setInternalStatus(next);
      setInternalError('');
    } catch (err) {
      if (!aliveRef.current) return;
      setInternalStatus(null);
      setInternalError(errorMessage(err));
    } finally {
      if (aliveRef.current) setInternalChecked(true);
    }
  }, [usesExternalStatus]);

  useEffect(() => {
    if (usesExternalStatus) return undefined;
    const timer = window.setTimeout(() => {
      void refreshStatus();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [refreshStatus, usesExternalStatus]);

  useEffect(() => {
    if (usesExternalStatus) return undefined;
    const onFocus = () => {
      if (!active) void refreshStatus();
    };
    const onRefresh = () => {
      void refreshStatus();
    };
    window.addEventListener('focus', onFocus);
    window.addEventListener('nexus:refresh', onRefresh);
    return () => {
      window.removeEventListener('focus', onFocus);
      window.removeEventListener('nexus:refresh', onRefresh);
    };
  }, [active, refreshStatus, usesExternalStatus]);

  const unavailableMessage = !statusChecked
    ? 'Vérification de la disponibilité de Hex…'
    : status?.state === 'absent'
      ? 'Hex absent : installez Hex depuis l’assistant de premier démarrage, ajoutez-le au PATH ou définissez NEXUS_HEX, puis relancez NEXUS-01.'
      : status?.state === 'model_missing'
        ? 'Modèle Hex manquant : ouvrez Hex et installez un modèle local. NEXUS-01 ne télécharge rien.'
        : status?.state === 'stopped'
          ? 'Application Hex arrêtée : ouvrez Hex avec son modèle local, puis revenez dans NEXUS-01.'
          : status?.message || internalError || 'Hex n’est pas prêt : ouvrez Hex avec son modèle local, puis revenez dans NEXUS-01.';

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
  const startDisabled = disabled || busy !== '' || !ready;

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
        <>
          <button
            type="button"
            onClick={() => {
              if (ready) setConsent(true);
            }}
            disabled={startDisabled}
            title={ready ? 'Dicter avec Hex (consentement microphone requis)' : unavailableMessage}
            aria-describedby={!ready ? hintId : undefined}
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
          {!ready && (
            <span id={hintId} className="sr-only">
              {unavailableMessage}
            </span>
          )}
        </>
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
