import { useCallback, useEffect, useState } from 'react';
import { BookMarked, LoaderCircle, Plus, Trash2 } from 'lucide-react';
import { useToast } from '../toast-context';
import { api, errorMessage } from '../../lib/ipc';
import { formatDate } from '../../lib/constants';
import type { ProjectNote } from '../../lib/types';

function inputClass(): string {
  return 'w-full rounded-xl border border-line bg-panel-2 px-3 py-2.5 text-sm outline-none focus:border-neon/60';
}

const STATUS_STYLES: Record<string, string> = {
  active: 'border-neon-lime/40 text-neon-lime',
  stale: 'border-amber-400/40 text-amber-200',
  expired: 'border-rose-500/40 text-rose-200',
};

const STATUS_LABELS: Record<string, string> = {
  active: 'active',
  stale: 'source modifiée',
  expired: 'expirée',
};

export default function MemoryPanel() {
  const { push } = useToast();
  const [notes, setNotes] = useState<ProjectNote[]>([]);
  const [text, setText] = useState('');
  const [scope, setScope] = useState('général');
  const [confidence, setConfidence] = useState('0.7');
  const [sourcePath, setSourcePath] = useState('');
  const [expiresAt, setExpiresAt] = useState('');
  const [busy, setBusy] = useState(false);

  const refresh = useCallback(async () => {
    try {
      setNotes(await api.projectMemory.list());
    } catch (err) {
      push(errorMessage(err), 'error');
    }
  }, [push]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void refresh();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [refresh]);

  const add = async () => {
    if (!text.trim()) {
      push('Écrivez le fait ou la règle à retenir.', 'error');
      return;
    }
    setBusy(true);
    try {
      await api.projectMemory.add({
        text: text.trim(),
        scope: scope.trim() || 'général',
        confidence: Number(confidence),
        sourcePath: sourcePath.trim(),
        expiresAt: expiresAt ? new Date(expiresAt).toISOString() : '',
      });
      setText('');
      setSourcePath('');
      setExpiresAt('');
      await refresh();
      push('Mémoire projet mise à jour.', 'success');
    } catch (err) {
      push(errorMessage(err), 'error');
    } finally {
      setBusy(false);
    }
  };

  const remove = async (id: string) => {
    try {
      await api.projectMemory.remove(id);
      await refresh();
      push('Note retirée de la mémoire projet.', 'success');
    } catch (err) {
      push(errorMessage(err), 'error');
    }
  };

  return (
    <div className="space-y-6">
      <section className="rounded-2xl border border-line bg-panel p-5">
        <h2 className="mb-1 flex items-center gap-2 text-sm font-semibold">
          <BookMarked className="h-4 w-4 text-neon" aria-hidden="true" /> Mémoire projet avec provenance
        </h2>
        <p className="mb-3 text-sm text-ink-dim">
          Faits et règles durables validés par vous. Chaque note indique sa portée, sa confiance, sa
          source et sa date d’expiration. Une source modifiée marque la note « stale ».
        </p>
        <label htmlFor="mem-text" className="mb-1.5 block text-xs font-semibold text-ink-dim">Fait ou règle</label>
        <textarea id="mem-text" value={text} onChange={(event) => setText(event.target.value)} rows={3} placeholder="Exemple : les rapports doivent rester dans le dossier Rapports." className={`${inputClass()} mb-3 resize-y`} />
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label htmlFor="mem-scope" className="mb-1.5 block text-xs font-semibold text-ink-dim">Portée</label>
            <input id="mem-scope" value={scope} onChange={(event) => setScope(event.target.value)} className={inputClass()} />
          </div>
          <div>
            <label htmlFor="mem-confidence" className="mb-1.5 block text-xs font-semibold text-ink-dim">Confiance</label>
            <select id="mem-confidence" value={confidence} onChange={(event) => setConfidence(event.target.value)} className={inputClass()}>
              <option value="0.9">Élevée (90 %)</option>
              <option value="0.7">Moyenne (70 %)</option>
              <option value="0.4">Faible (40 %)</option>
            </select>
          </div>
          <div>
            <label htmlFor="mem-source" className="mb-1.5 block text-xs font-semibold text-ink-dim">Chemin source (facultatif)</label>
            <input id="mem-source" value={sourcePath} onChange={(event) => setSourcePath(event.target.value)} placeholder="C:\dossier\document.pdf" className={`${inputClass()} font-mono text-xs`} />
          </div>
          <div>
            <label htmlFor="mem-expire" className="mb-1.5 block text-xs font-semibold text-ink-dim">Expiration (facultatif)</label>
            <input id="mem-expire" type="datetime-local" value={expiresAt} onChange={(event) => setExpiresAt(event.target.value)} className={inputClass()} />
          </div>
        </div>
        <button
          type="button"
          onClick={() => void add()}
          disabled={busy}
          className="mt-4 inline-flex items-center gap-2 rounded-xl bg-neon px-4 py-2.5 text-sm font-semibold text-void transition hover:brightness-110 disabled:opacity-50"
        >
          {busy ? <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" /> : <Plus className="h-4 w-4" aria-hidden="true" />}
          Ajouter à la mémoire projet
        </button>
      </section>

      <section className="rounded-2xl border border-line bg-panel p-5">
        <h2 className="mb-3 text-sm font-semibold">Notes ({notes.length})</h2>
        {notes.length === 0 ? (
          <p className="text-sm text-ink-dim">Aucune note de mémoire projet.</p>
        ) : (
          <ul className="space-y-2">
            {notes.map((note) => (
              <li key={note.id} className="rounded-xl border border-line bg-panel-2 p-3">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <div className="mb-1 flex flex-wrap items-center gap-2">
                      <span className="rounded-md border border-line px-2 py-0.5 font-mono text-[10px] text-ink-dim">{note.scope}</span>
                      <span className={`rounded-md border px-2 py-0.5 font-mono text-[10px] ${STATUS_STYLES[note.status] || 'border-line text-ink-dim'}`}>
                        {STATUS_LABELS[note.status] || note.status}
                      </span>
                      <span className="font-mono text-[10px] text-ink-dim">{Math.round(note.confidence * 100)} % · {formatDate(note.updatedAt)}</span>
                    </div>
                    <p className="text-sm text-ink">{note.text}</p>
                    {note.sourcePath && <p className="mt-1 break-all font-mono text-[11px] text-ink-dim">Source : {note.sourcePath}</p>}
                    {note.expiresAt && <p className="mt-0.5 font-mono text-[11px] text-ink-dim">Expire : {formatDate(note.expiresAt)}</p>}
                  </div>
                  <button type="button" onClick={() => void remove(note.id)} className="inline-flex items-center gap-1 rounded-lg border border-rose-500/30 px-2.5 py-1.5 text-xs text-rose-200 transition hover:bg-rose-500/10">
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" /> Retirer
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
