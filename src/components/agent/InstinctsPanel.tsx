import { useCallback, useEffect, useState } from 'react';
import { Brain, Download, RefreshCw, Sparkles, Trash2, ArrowUpCircle } from 'lucide-react';
import { useToast } from '../toast-context';
import { api, errorMessage } from '../../lib/ipc';
import { formatDate } from '../../lib/constants';
import type { InstinctRow, InstinctStatus } from '../../lib/types';

export default function InstinctsPanel() {
  const { push } = useToast();
  const [data, setData] = useState<InstinctStatus | null>(null);
  const [busy, setBusy] = useState('');
  const [message, setMessage] = useState('');
  const [exported, setExported] = useState('');

  const refresh = useCallback(async () => {
    try {
      setData(await api.instincts.status());
    } catch (err) {
      push(errorMessage(err), 'error');
    }
  }, [push]);

  useEffect(() => {
    let alive = true;
    api.instincts.status()
      .then((next) => {
        if (alive) setData(next);
      })
      .catch((err: unknown) => {
        if (alive) push(errorMessage(err), 'error');
      });
    return () => {
      alive = false;
    };
  }, [push]);

  const action = async (name: string, fn: () => Promise<string>) => {
    setBusy(name);
    try {
      const info = await fn();
      setMessage(info);
      await refresh();
    } catch (err) {
      push(errorMessage(err), 'error');
    } finally {
      setBusy('');
    }
  };

  const row = (item: InstinctRow, global: boolean) => (
    <li key={item.id} className="rounded-lg border border-line bg-panel-2 p-3 text-sm">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="font-semibold text-ink">{item.trigger}</p>
          <p className="mt-1 text-ink-dim">{item.action}</p>
          <p className="mt-1 text-xs text-ink-dim">
            Confiance {Math.round((Number(item.confidence) || 0) * 100)} % · {item.support} preuve(s) · {item.source} · {formatDate(item.updatedAt)}
          </p>
        </div>
        <div className="flex gap-2">
          {!global && (
            <button type="button" onClick={() => void action(`promote-${item.id}`, async () => (await api.instincts.promote(item.id)).moved ? 'Instinct promu en global.' : 'Instinct déjà global.')} disabled={Boolean(busy)} className="inline-flex items-center gap-1 rounded-lg border border-line px-2 py-1 text-xs text-neon hover:bg-panel">
              <ArrowUpCircle className="h-3.5 w-3.5" aria-hidden="true" /> Promouvoir
            </button>
          )}
          <button type="button" onClick={() => void action(`forget-${item.id}`, async () => (await api.instincts.forget(item.id)).removed ? 'Instinct oublié.' : 'Instinct introuvable.')} disabled={Boolean(busy)} className="inline-flex items-center gap-1 rounded-lg border border-line px-2 py-1 text-xs text-ink-dim hover:bg-panel">
            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" /> Oublier
          </button>
        </div>
      </div>
    </li>
  );

  return (
    <section className="space-y-4">
      <div className="rounded-xl border border-line bg-panel p-4">
        <div className="flex items-center gap-2 text-sm font-semibold text-ink">
          <Brain className="h-4 w-4 text-neon" aria-hidden="true" /> Instincts NEXUS
        </div>
        <p className="mt-2 text-sm text-ink-dim">
          Petits réflexes appris par projet : déclencheur, action, confiance et preuves. Analyse déterministe d’abord ; l’observateur LLM est séparé, sans outil et désactivé par défaut. Promotion projet → global manuelle. Les instincts nourrissent seulement les propositions existantes d’auto-évolution.
        </p>
        {data && (
          <p className="mt-2 text-xs text-ink-dim">
            Portée : {data.scope ? `${data.scope.label} (${data.scope.fingerprint.slice(0, 12)}…)` : 'aucun dossier autorisé'} · observateur LLM : {data.observerEnabled ? 'activé' : 'désactivé'} · max {data.limits.maxPerScope} par portée, rétention {data.limits.retentionDays} jours.
          </p>
        )}
        <div className="mt-3 flex flex-wrap gap-2">
          <button type="button" onClick={() => void action('scan', async () => { const out = await api.instincts.scan(); return `${out.message} ${out.added.length} ajouté(s), ${out.updated.length} mis à jour.`; })} disabled={Boolean(busy)} className="inline-flex items-center gap-1.5 rounded-lg border border-line px-3 py-2 text-xs text-ink hover:bg-panel-2 disabled:opacity-40">
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" /> Analyser les traces
          </button>
          <button type="button" onClick={() => void action('observe', async () => (await api.instincts.observe()).message)} disabled={Boolean(busy) || !data?.observerEnabled} className="inline-flex items-center gap-1.5 rounded-lg border border-line px-3 py-2 text-xs text-ink hover:bg-panel-2 disabled:opacity-40">
            <Sparkles className="h-3.5 w-3.5" aria-hidden="true" /> Observateur LLM
          </button>
          <button type="button" onClick={() => void action('export', async () => { const out = await api.instincts.exportData(); setExported(JSON.stringify(out, null, 2)); return 'Export prêt, sans traces brutes.'; })} disabled={Boolean(busy)} className="inline-flex items-center gap-1.5 rounded-lg border border-line px-3 py-2 text-xs text-ink hover:bg-panel-2 disabled:opacity-40">
            <Download className="h-3.5 w-3.5" aria-hidden="true" /> Exporter
          </button>
        </div>
        {message && <p className="mt-2 text-xs text-neon">{message}</p>}
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <div className="rounded-xl border border-line bg-panel p-4">
          <h3 className="text-sm font-semibold text-ink">Projet courant ({data?.project.length || 0})</h3>
          {data && data.project.length > 0 ? (
            <ul className="mt-3 space-y-2">{data.project.map((item) => row(item, false))}</ul>
          ) : (
            <p className="mt-2 text-sm text-ink-dim">Aucun instinct pour ce projet. Lancez « Analyser les traces » ou l’observateur LLM.</p>
          )}
        </div>
        <div className="rounded-xl border border-line bg-panel p-4">
          <h3 className="text-sm font-semibold text-ink">Globaux ({data?.global.length || 0})</h3>
          {data && data.global.length > 0 ? (
            <ul className="mt-3 space-y-2">{data.global.map((item) => row(item, true))}</ul>
          ) : (
            <p className="mt-2 text-sm text-ink-dim">Aucun instinct global. Promouvez un instinct de projet après vérification.</p>
          )}
        </div>
      </div>

      {exported && (
        <div className="rounded-xl border border-line bg-panel p-4">
          <h3 className="text-sm font-semibold text-ink">Export des instincts</h3>
          <textarea readOnly value={exported} aria-label="Export des instincts" className="mt-2 h-48 w-full rounded-lg border border-line bg-panel-2 p-2 font-mono text-xs text-ink" />
        </div>
      )}
    </section>
  );
}
