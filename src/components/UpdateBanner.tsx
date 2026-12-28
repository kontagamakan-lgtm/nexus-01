import { useEffect, useState } from 'react';
import { CheckCircle2, Download, LoaderCircle, RefreshCw } from 'lucide-react';
import { api, errorMessage } from '../lib/ipc';
import type { UpdateStatus } from '../lib/types';

export default function UpdateBanner() {
  const [status, setStatus] = useState<UpdateStatus | null>(null);
  const [dismissed, setDismissed] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    let alive = true;
    api.updater
      .status()
      .then((next) => {
        if (alive && next) setStatus(next);
      })
      .catch(() => {
        // Statut de mise à jour non bloquant au démarrage.
      });
    const off = api.updater.onState((next) => {
      if (next) setStatus(next);
    });
    return () => {
      alive = false;
      if (typeof off === 'function') off();
    };
  }, []);

  const state = status?.state || 'idle';
  const version = status?.availableVersion || '';
  const dismissKey = `${state}:${version}`;
  const visible = ['available', 'downloading', 'downloaded'].includes(state) && dismissed !== dismissKey;
  const percent = Math.min(100, Math.max(0, Math.round(status?.percent || 0)));

  if (!visible) return null;

  const downloadNow = async () => {
    setBusy(true);
    setError('');
    try {
      const next = await api.updater.download();
      if (next) setStatus(next);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const installNow = async () => {
    setBusy(true);
    setError('');
    try {
      const next = await api.updater.install();
      if (next) setStatus(next);
    } catch (err) {
      setError(errorMessage(err));
      setBusy(false);
    }
  };

  return (
    <div
      role="status"
      className="mb-5 flex flex-wrap items-center gap-3 rounded-xl border border-neon/40 bg-neon/10 px-4 py-3 text-sm text-ink"
    >
      {state === 'available' && <Download className="h-4 w-4 shrink-0 text-neon" aria-hidden="true" />}
      {state === 'downloading' && (
        <LoaderCircle className="h-4 w-4 shrink-0 animate-spin text-neon" aria-hidden="true" />
      )}
      {state === 'downloaded' && (
        <CheckCircle2 className="h-4 w-4 shrink-0 text-neon-lime" aria-hidden="true" />
      )}
      <div className="min-w-0 flex-1">
        {state === 'available' && (
          <p>
            Mise à jour NEXUS-01 {version} disponible. Le téléchargement attend votre accord.
          </p>
        )}
        {state === 'downloading' && (
          <>
            <p>Téléchargement de NEXUS-01 {version} : {percent} %</p>
            <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-panel-2">
              <div className="h-full bg-neon transition-[width] duration-200" style={{ width: `${percent}%` }} />
            </div>
          </>
        )}
        {state === 'downloaded' && (
          <p>
            Mise à jour NEXUS-01 {version} prête. L’installation redémarre NEXUS-01.
          </p>
        )}
        {error && <p className="mt-1 text-xs text-rose-200">{error}</p>}
      </div>
      {state === 'available' && (
        <button
          type="button"
          onClick={() => void downloadNow()}
          disabled={busy}
          className="inline-flex items-center gap-2 rounded-lg bg-neon px-3 py-1.5 text-xs font-semibold text-void transition hover:brightness-110 disabled:opacity-50"
        >
          {busy ? (
            <LoaderCircle className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
          ) : (
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
          )}
          Télécharger la mise à jour
        </button>
      )}
      {state === 'downloaded' && (
        <button
          type="button"
          onClick={() => void installNow()}
          disabled={busy}
          className="inline-flex items-center gap-2 rounded-lg bg-neon px-3 py-1.5 text-xs font-semibold text-void transition hover:brightness-110 disabled:opacity-50"
        >
          {busy ? (
            <LoaderCircle className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
          ) : (
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
          )}
          Installer et redémarrer
        </button>
      )}
      {state !== 'downloading' && (
        <button
          type="button"
          onClick={() => setDismissed(dismissKey)}
          className="rounded-lg border border-line px-3 py-1.5 text-xs text-ink transition hover:bg-panel-2"
        >
          Plus tard
        </button>
      )}
    </div>
  );
}
