import { useState } from 'react';
import { LoaderCircle, RefreshCw, TriangleAlert } from 'lucide-react';
import { useToast } from './toast-context';
import { api, errorMessage } from '../lib/ipc';
import type { InfisicalSyncResult, ModelKeyPoolSummary } from '../lib/types';

export default function InfisicalPoolSync({
  model,
  disabled = false,
  onSynced,
}: {
  model: string;
  disabled?: boolean;
  onSynced?: (summary: ModelKeyPoolSummary) => void;
}) {
  const { push } = useToast();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<InfisicalSyncResult | null>(null);

  const sync = async () => {
    if (!model || busy || disabled) return;
    setBusy(true);
    setError(null);
    setResult(null);
    try {
      const out = await api.infisical.sync({ model });
      setResult(out);
      try {
        const summary = await api.keyPools.get(model);
        onSynced?.(summary);
      } catch {
        // Le résumé de synchronisation reste affiché même si le pool n’a pas pu être relu.
      }
      const extras: string[] = [];
      if (out.duplicates) extras.push(`${out.duplicates} doublon(s)`);
      if (out.rejected) extras.push(`${out.rejected} refusé(s)`);
      if (out.capped) extras.push(`${out.capped} plafonné(s)`);
      if (out.missingCount) extras.push(`${out.missingCount} nom(s) introuvable(s)`);
      push(
        `${out.added || 0} clé(s) Infisical ajoutée(s) au pool de ${model}${extras.length ? ` (${extras.join(', ')})` : ''}.`,
        (out.added || 0) > 0 ? 'success' : 'info',
      );
    } catch (err) {
      const message = errorMessage(err);
      setError(message);
      push(message, 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="rounded-xl border border-line bg-panel-2/60 p-3 text-xs text-ink-dim">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span>
          Synchronisation manuelle depuis Infisical : seuls des compteurs et des indices masqués sont affichés.
        </span>
        <button
          type="button"
          onClick={() => void sync()}
          disabled={disabled || busy || !model}
          className="inline-flex items-center gap-2 rounded-lg border border-neon/40 bg-neon/5 px-3 py-2 text-xs font-semibold text-neon transition hover:bg-neon/10 disabled:opacity-40"
        >
          {busy ? <LoaderCircle className="h-3.5 w-3.5 animate-spin" aria-hidden="true" /> : <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />}
          Synchroniser depuis Infisical
        </button>
      </div>
      {error && (
        <p role="alert" className="mt-2 flex items-start gap-2 rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-rose-200">
          <TriangleAlert className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" /> {error}
        </p>
      )}
      {result && (
        <div role="status" className="mt-2 rounded-lg border border-line bg-panel p-3">
          <p>
            Infisical ({result.mode === 'api' ? 'API v4' : 'CLI'}) :{' '}
            <span className="font-mono text-ink">{result.fetched}</span> récupéré(s) ·{' '}
            <span className="font-mono text-ink">{result.selected}</span> sélectionné(s) ·{' '}
            <span className="font-mono text-neon-lime">{result.added}</span> ajouté(s) ·{' '}
            <span className="font-mono text-ink">{result.duplicates}</span> doublon(s) ·{' '}
            <span className="font-mono text-ink">{result.rejected}</span> refusé(s) ·{' '}
            <span className="font-mono text-ink">{result.capped}</span> plafonné(s)
            {result.missingCount > 0 ? ` · ${result.missingCount} nom(s) introuvable(s)` : ''}.
          </p>
          {result.hints.length > 0 && (
            <p className="mt-1 font-mono text-[11px]">Indices ajoutés (masqués) : {result.hints.join(' ')}</p>
          )}
          {result.activeHint && (
            <p className="mt-1 font-mono text-[11px]">Clé active du pool : {result.activeHint}</p>
          )}
        </div>
      )}
    </div>
  );
}
