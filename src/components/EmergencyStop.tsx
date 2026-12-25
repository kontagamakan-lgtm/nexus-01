import { useCallback, useEffect, useRef, useState } from 'react';
import { OctagonX } from 'lucide-react';
import { api, errorMessage } from '../lib/ipc';
import { useOptionalToast } from './toast-context';

const DOUBLE_ESCAPE_MS = 1500;

/**
 * Arrêt d’urgence global (Freefall) : bouton « Tout arrêter » et double Échap.
 * Annule agent, autonomie, approbations en attente, navigateur et MCP.
 * Le raccourci global Ctrl+Maj+Échap est enregistré dans le processus principal.
 */
export default function EmergencyStop() {
  const toast = useOptionalToast();
  const [busy, setBusy] = useState(false);
  const busyRef = useRef(false);
  const lastEscape = useRef(0);

  const stopAll = useCallback(async (source: 'button' | 'double-escape') => {
    if (busyRef.current) return;
    busyRef.current = true;
    setBusy(true);
    try {
      const out = await api.freefall.emergencyStop(source);
      const parts = [
        out.agentCancelled > 0 ? `${out.agentCancelled} exécution(s) annulée(s)` : 'aucune exécution active',
        out.autonomyCancelled ? 'autonomie arrêtée' : '',
        out.approvalsRejected > 0 ? `${out.approvalsRejected} approbation(s) refusée(s)` : '',
        out.browserClosed || out.mcpClosed ? 'navigateur et MCP fermés' : '',
      ].filter(Boolean);
      toast?.push(`Tout arrêté : ${parts.join(' · ')}.`, 'info');
    } catch (err) {
      toast?.push(errorMessage(err), 'error');
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  }, [toast]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || event.repeat) return;
      const now = Date.now();
      if (lastEscape.current > 0 && now - lastEscape.current <= DOUBLE_ESCAPE_MS) {
        lastEscape.current = 0;
        void stopAll('double-escape');
        return;
      }
      lastEscape.current = now;
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [stopAll]);

  return (
    <button
      type="button"
      onClick={() => void stopAll('button')}
      disabled={busy}
      title="Arrêter l’agent, l’autonomie, le navigateur et MCP (double Échap ou Ctrl+Maj+Échap)"
      className="inline-flex items-center gap-1.5 rounded-lg border border-rose-500/40 bg-rose-500/10 px-2.5 py-1.5 text-xs font-semibold text-rose-200 transition hover:bg-rose-500/20 disabled:opacity-40"
    >
      <OctagonX className="h-3.5 w-3.5" aria-hidden="true" />
      <span>{busy ? 'Arrêt…' : 'Tout arrêter'}</span>
    </button>
  );
}
