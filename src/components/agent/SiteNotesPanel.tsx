import { useCallback, useEffect, useState } from 'react';
import { MapPin, RefreshCw, Save, Trash2 } from 'lucide-react';
import { api, errorMessage } from '../../lib/ipc';
import { useToast } from '../toast-context';
import type { FreefallSiteNotesList } from '../../lib/types';

/**
 * Notes contextuelles par domaine ou outil (Freefall) : artefact chiffré
 * site-notes.json, 10 entrées × 5 lignes × 200 caractères maximum. Injectées
 * seulement pour le domaine ou l’outil actif ; jamais lues par l’auto-évolution.
 */
export default function SiteNotesPanel() {
  const { push } = useToast();
  const [data, setData] = useState<FreefallSiteNotesList | null>(null);
  const [kind, setKind] = useState<'domain' | 'tool'>('domain');
  const [target, setTarget] = useState('');
  const [notes, setNotes] = useState('');
  const [busy, setBusy] = useState(false);

  const refresh = useCallback(async () => {
    try {
      const out = await api.freefall.siteNotesList();
      setData(out);
    } catch {
      setData(null);
    }
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => void refresh(), 0);
    return () => window.clearTimeout(timer);
  }, [refresh]);

  const save = async () => {
    setBusy(true);
    try {
      await api.freefall.siteNoteSave({ kind, target: target.trim(), notes });
      push('Note contextuelle enregistrée.', 'success');
      setTarget('');
      setNotes('');
      await refresh();
    } catch (err) {
      push(errorMessage(err), 'error');
    } finally {
      setBusy(false);
    }
  };

  const remove = async (entry: { kind: 'domain' | 'tool'; target: string }) => {
    setBusy(true);
    try {
      await api.freefall.siteNoteRemove({ kind: entry.kind, target: entry.target });
      push('Note contextuelle supprimée.', 'success');
      await refresh();
    } catch (err) {
      push(errorMessage(err), 'error');
    } finally {
      setBusy(false);
    }
  };

  const limits = data?.limits || { maxEntries: 10, maxLines: 5, maxChars: 200 };

  return (
    <section className="rounded-2xl border border-line bg-panel p-5">
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 text-sm font-semibold">
          <MapPin className="h-4 w-4 text-neon" aria-hidden="true" /> Notes contextuelles par domaine ou outil
        </h2>
        <button
          type="button"
          onClick={() => void refresh()}
          className="inline-flex items-center gap-1 rounded-lg border border-line px-2.5 py-1.5 text-xs text-ink-dim hover:text-ink"
        >
          <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" /> Recharger
        </button>
      </div>
      <p className="mb-3 text-xs text-ink-dim">
        Artefact chiffré <code className="font-mono">site-notes.json</code>. Les notes ne sont ajoutées qu’au
        domaine ou à l’outil actif, jamais à la mémoire projet ni aux règles de sécurité. Aucune lecture par
        l’auto-évolution. {data?.entries.length || 0}/{limits.maxEntries} entrées · {limits.maxLines} lignes
        de {limits.maxChars} caractères maximum.
      </p>

      <div className="grid gap-2 rounded-xl border border-line bg-panel-2 p-3 sm:grid-cols-[150px_1fr]">
        <label className="text-xs font-semibold text-ink-dim">
          Type
          <select
            aria-label="Type de cible de la note"
            value={kind}
            onChange={(event) => setKind(event.target.value === 'tool' ? 'tool' : 'domain')}
            className="mt-1 w-full rounded-lg border border-line bg-panel px-2.5 py-2 text-sm text-ink focus:border-neon/60"
          >
            <option value="domain">Domaine</option>
            <option value="tool">Outil</option>
          </select>
        </label>
        <label className="text-xs font-semibold text-ink-dim">
          {kind === 'domain' ? 'Domaine (exemple : exemple.fr)' : 'Nom d’outil (exemple : browser_navigate)'}
          <input
            aria-label="Cible de la note contextuelle"
            value={target}
            onChange={(event) => setTarget(event.target.value)}
            placeholder={kind === 'domain' ? 'exemple.fr' : 'browser_navigate'}
            className="mt-1 w-full rounded-lg border border-line bg-panel px-2.5 py-2 font-mono text-xs text-ink focus:border-neon/60"
          />
        </label>
        <label className="text-xs font-semibold text-ink-dim sm:col-span-2">
          Notes (une préférence par ligne, {limits.maxLines} lignes maximum, {limits.maxChars} caractères par ligne)
          <textarea
            aria-label="Notes contextuelles"
            rows={4}
            value={notes}
            onChange={(event) => setNotes(event.target.value)}
            placeholder="Préférer la vue compacte.&#10;Ne jamais valider automatiquement."
            className="mt-1 w-full resize-y rounded-lg border border-line bg-panel px-2.5 py-2 text-sm text-ink focus:border-neon/60"
          />
        </label>
        <div className="sm:col-span-2">
          <button
            type="button"
            onClick={() => void save()}
            disabled={busy || !target.trim() || !notes.trim()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-neon/50 bg-neon/10 px-3 py-1.5 text-xs font-semibold text-neon hover:bg-neon/20 disabled:opacity-40"
          >
            <Save className="h-3.5 w-3.5" aria-hidden="true" /> Enregistrer la note
          </button>
        </div>
      </div>

      {(data?.entries.length || 0) > 0 ? (
        <ul className="mt-3 space-y-2">
          {data?.entries.map((entry) => (
            <li key={entry.id} className="rounded-xl border border-line bg-panel-2 p-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs font-semibold text-ink">
                  <span className="mr-1.5 rounded border border-line px-1.5 py-0.5 font-mono text-[10px] text-ink-dim">
                    {entry.kind === 'domain' ? 'domaine' : 'outil'}
                  </span>
                  <span className="font-mono">{entry.target}</span>
                </p>
                <button
                  type="button"
                  onClick={() => void remove({ kind: entry.kind, target: entry.target })}
                  disabled={busy}
                  aria-label={`Supprimer la note ${entry.target}`}
                  className="inline-flex items-center gap-1 rounded-lg border border-line px-2 py-1 text-[11px] text-ink-dim hover:border-rose-500/40 hover:text-rose-300 disabled:opacity-40"
                >
                  <Trash2 className="h-3 w-3" aria-hidden="true" /> Supprimer
                </button>
              </div>
              <ul className="mt-1.5 list-disc space-y-0.5 pl-5 text-xs text-ink-dim">
                {entry.notes.map((line, index) => (
                  <li key={`${entry.id}-${index}`}>{line}</li>
                ))}
              </ul>
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-3 text-xs text-ink-dim">
          Aucune note contextuelle. Ajoutez une préférence pour un domaine ou un outil précis.
        </p>
      )}
    </section>
  );
}
