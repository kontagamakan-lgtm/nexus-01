import { useEffect, useRef, useState } from 'react';
import { ShieldAlert, ShieldCheck } from 'lucide-react';
import { api, errorMessage } from '../lib/ipc';
import { useDialogFocus } from '../lib/use-dialog-focus';
import { useToast } from './toast-context';
import type { ApprovalRequest } from '../lib/types';

export default function ApprovalHost() {
  const { push } = useToast();
  const [queue, setQueue] = useState<ApprovalRequest[]>([]);
  const [busy, setBusy] = useState(false);
  const panelRef = useRef<HTMLDivElement>(null);
  const refuseRef = useRef<HTMLButtonElement>(null);
  const current = queue[0];

  useEffect(() => {
    const stop = api.approval.onRequest((request) => {
      setQueue((rows) => (rows.some((row) => row.id === request.id) ? rows : [...rows, request]));
    });
    api.approval
      .pending()
      .then((rows) => {
        if (rows.length > 0) setQueue((existing) => [...existing, ...rows.filter((row) => !existing.some((item) => item.id === row.id))]);
      })
      .catch(() => {
        /* file d'attente indisponible */
      });
    return stop;
  }, []);

  useDialogFocus({
    active: Boolean(current),
    containerRef: panelRef,
    initialFocusRef: refuseRef,
    resetKey: current?.id,
    onEscape: () => {
      if (!busy) void respond(false);
    },
  });

  async function respond(approved: boolean) {
    if (!current || busy) return;
    setBusy(true);
    try {
      await api.approval.respond(current.id, approved, approved ? '' : 'Refusée par vous.');
      setQueue((rows) => rows.filter((row) => row.id !== current.id));
    } catch (err) {
      push(errorMessage(err), 'error');
    } finally {
      setBusy(false);
    }
  }

  if (!current) return null;
  const danger = current.risk === 'danger';

  return (
    <div
      className="fixed inset-0 z-[90] flex items-start justify-center overflow-y-auto overscroll-contain bg-black/75 p-4 py-10 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="approval-title"
      aria-describedby="approval-description"
    >
      <div
        ref={panelRef}
        tabIndex={-1}
        className="my-auto w-full max-w-lg rounded-2xl border border-line bg-panel p-5 shadow-2xl"
      >
        <div className="mb-2 flex items-center gap-2">
          {danger ? (
            <ShieldAlert className="h-5 w-5 text-rose-300" aria-hidden="true" />
          ) : (
            <ShieldCheck className="h-5 w-5 text-neon" aria-hidden="true" />
          )}
          <h2 id="approval-title" className="text-base font-semibold">
            Confirmation demandée
          </h2>
          {queue.length > 1 && (
            <span className="ml-auto font-mono text-[11px] text-ink-dim">{queue.length} en attente</span>
          )}
        </div>
        <p id="approval-description" className="mb-3 text-sm text-ink-dim">
          L’agent veut utiliser un outil qui modifie des données ou demande une autorisation.
        </p>
        <div className="mb-3 rounded-xl border border-line bg-panel-2 p-3">
          <div className="mb-1 flex flex-wrap items-center gap-2">
            <span className="font-mono text-sm font-semibold text-ink">{current.tool}</span>
            <span
              className={`rounded-md border px-2 py-0.5 font-mono text-[10px] font-semibold uppercase ${
                danger
                  ? 'border-rose-500/40 bg-rose-500/10 text-rose-200'
                  : 'border-amber-400/40 bg-amber-400/10 text-amber-200'
              }`}
            >
              {danger ? 'risque élevé' : 'action à confirmer'}
            </span>
            <span className="font-mono text-[10px] text-ink-dim">{current.scope}</span>
          </div>
          <p className="mb-2 text-xs text-ink-dim">{current.description}</p>
          <pre className="max-h-40 overflow-auto whitespace-pre-wrap break-words rounded-lg bg-void p-2 font-mono text-[11px] text-ink">
            {current.argsPreview || '(aucun argument)'}
          </pre>
        </div>
        {current.runId && (
          <p className="mb-3 font-mono text-[10px] text-ink-dim">Exécution : {current.runId}</p>
        )}
        <div className="flex flex-wrap justify-end gap-2">
          <button
            ref={refuseRef}
            type="button"
            onClick={() => void respond(false)}
            disabled={busy}
            className="rounded-lg border border-line px-4 py-2 text-sm text-ink transition hover:bg-panel-2 disabled:opacity-50"
          >
            Refuser
          </button>
          <button
            type="button"
            onClick={() => void respond(true)}
            disabled={busy}
            className={`rounded-lg px-4 py-2 text-sm font-semibold transition disabled:opacity-50 ${
              danger ? 'bg-rose-300 text-void hover:brightness-110' : 'bg-neon text-void hover:brightness-110'
            }`}
          >
            {busy ? 'Envoi…' : 'Autoriser une fois'}
          </button>
        </div>
      </div>
    </div>
  );
}
