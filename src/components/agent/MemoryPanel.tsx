import { useCallback, useEffect, useState } from 'react';
import { BookMarked, Brain, LoaderCircle, Plus, RefreshCw, Sparkles, Trash2 } from 'lucide-react';
import { useToast } from '../toast-context';
import { api, errorMessage } from '../../lib/ipc';
import { formatDate } from '../../lib/constants';
import type { MemoryBankReflection, MemoryBankStatus, ProjectNote } from '../../lib/types';

function inputClass(): string {
  return 'w-full rounded-xl border border-line bg-panel-2 px-3 py-2.5 text-sm focus:border-neon/60';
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
  const [bank, setBank] = useState<MemoryBankStatus | null>(null);
  const [bankBusy, setBankBusy] = useState('');
  const [modelName, setModelName] = useState('');
  const [modelQuestion, setModelQuestion] = useState('');
  const [reflectQuery, setReflectQuery] = useState('');
  const [reflection, setReflection] = useState<MemoryBankReflection | null>(null);

  const refresh = useCallback(async () => {
    try {
      setNotes(await api.projectMemory.list());
    } catch (err) {
      push(errorMessage(err), 'error');
    }
  }, [push]);

  const refreshBank = useCallback(async () => {
    try {
      const status = await api.memoryBank.status();
      setBank(status && Array.isArray(status.models) && Array.isArray(status.observations) ? status : null);
    } catch {
      // La mémoire apprenante ne bloque pas la mémoire projet.
      setBank(null);
    }
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void refresh();
      void refreshBank();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [refresh, refreshBank]);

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
      await refreshBank();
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
      await refreshBank();
      push('Note retirée de la mémoire projet.', 'success');
    } catch (err) {
      push(errorMessage(err), 'error');
    }
  };

  const refreshModels = async () => {
    setBankBusy('refresh');
    try {
      setBank(await api.memoryBank.refresh());
      push('Modèles mentaux actualisés.', 'success');
    } catch (err) {
      push(errorMessage(err), 'error');
    } finally {
      setBankBusy('');
    }
  };

  const defineModel = async () => {
    if (!modelQuestion.trim()) {
      push('Écrivez la question permanente à suivre.', 'error');
      return;
    }
    setBankBusy('model');
    try {
      const result = await api.memoryBank.defineModel({
        name: modelName.trim() || undefined,
        question: modelQuestion.trim(),
      });
      setBank(result.status);
      setModelName('');
      setModelQuestion('');
      push('Modèle mental ajouté.', 'success');
    } catch (err) {
      push(errorMessage(err), 'error');
    } finally {
      setBankBusy('');
    }
  };

  const reflect = async () => {
    if (!reflectQuery.trim()) {
      push('Écrivez une question pour la réflexion locale.', 'error');
      return;
    }
    setBankBusy('reflect');
    try {
      setReflection(await api.memoryBank.reflect({ query: reflectQuery.trim() }));
    } catch (err) {
      push(errorMessage(err), 'error');
    } finally {
      setBankBusy('');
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

      <section className="rounded-2xl border border-line bg-panel p-5" aria-labelledby="bank-title">
        <div className="mb-1 flex flex-wrap items-center justify-between gap-2">
          <h2 id="bank-title" className="flex items-center gap-2 text-sm font-semibold">
            <Brain className="h-4 w-4 text-neon" aria-hidden="true" /> Mémoire apprenante locale
          </h2>
          {bank && (
            <span className="font-mono text-[11px] text-ink-dim">
              {bank.memoryCount} souvenir(s) · {bank.observations.length} observation(s) · {bank.models.filter((model) => model.answer && model.sources > 0).length} modèle(s) renseigné(s)
            </span>
          )}
        </div>
        <p className="mb-4 text-sm text-ink-dim">
          Inspirée des concepts publics de Hindsight : elle retient les faits validés et les expériences
          (tâches, échanges, agent, auto-évolution), consolide des observations avec leurs preuves et
          entretient des modèles mentaux relus sans appel réseau. Les secrets sont masqués avant l’enregistrement.
        </p>
        {!bank ? (
          <p className="text-sm text-ink-dim">Mémoire apprenante indisponible pour le moment.</p>
        ) : (
          <div className="space-y-5">
            <div className="flex flex-wrap items-center gap-2 text-[11px] text-ink-dim">
              <span className="rounded-md border border-line px-2 py-0.5 font-mono">
                Banque : {bank.name}
              </span>
              <span className="rounded-md border border-line px-2 py-0.5 font-mono">
                Scepticisme {Math.round(bank.disposition.skepticism * 100)} % · Littéralisme {Math.round(bank.disposition.literalism * 100)} % · Empathie {Math.round(bank.disposition.empathy * 100)} %
              </span>
              {bank.redacted > 0 && (
                <span className="rounded-md border border-amber-400/40 px-2 py-0.5 font-mono text-amber-200">
                  {bank.redacted} souvenir(s) avec secret masqué
                </span>
              )}
              <button
                type="button"
                onClick={() => void refreshModels()}
                disabled={Boolean(bankBusy)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-line px-2.5 py-1.5 text-xs text-ink transition hover:border-neon/50 disabled:opacity-50"
              >
                {bankBusy === 'refresh' ? <LoaderCircle className="h-3.5 w-3.5 animate-spin" aria-hidden="true" /> : <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />}
                Actualiser les modèles
              </button>
            </div>

            <div>
              <h3 className="mb-2 text-xs font-semibold uppercase tracking-wider text-ink-dim">Modèles mentaux</h3>
              {bank.models.length === 0 ? (
                <p className="text-sm text-ink-dim">Aucun modèle mental.</p>
              ) : (
                <ul className="grid gap-2 lg:grid-cols-2">
                  {bank.models.map((model) => (
                    <li key={model.id} className="rounded-xl border border-line bg-panel-2 p-3">
                      <div className="mb-1 flex flex-wrap items-center gap-2">
                        <span className="text-sm font-semibold text-ink">{model.name}</span>
                        {model.default && <span className="rounded-md border border-line px-1.5 py-0.5 font-mono text-[10px] text-ink-dim">par défaut</span>}
                        <span className="font-mono text-[10px] text-ink-dim">{model.sources} source(s)</span>
                      </div>
                      <p className="text-xs text-ink-dim">{model.question}</p>
                      {model.answer ? (
                        <p className="mt-2 whitespace-pre-line text-sm text-ink">{model.answer}</p>
                      ) : (
                        <p className="mt-2 text-xs text-ink-dim">Aucune preuve suffisante pour l’instant.</p>
                      )}
                    </li>
                  ))}
                </ul>
              )}
              <div className="mt-3 grid gap-3 sm:grid-cols-[1fr_2fr_auto] sm:items-end">
                <div>
                  <label htmlFor="bank-model-name" className="mb-1.5 block text-xs font-semibold text-ink-dim">Nom (facultatif)</label>
                  <input id="bank-model-name" value={modelName} onChange={(event) => setModelName(event.target.value)} placeholder="Ex. Préférences" className={inputClass()} />
                </div>
                <div>
                  <label htmlFor="bank-model-question" className="mb-1.5 block text-xs font-semibold text-ink-dim">Question permanente</label>
                  <input id="bank-model-question" value={modelQuestion} onChange={(event) => setModelQuestion(event.target.value)} placeholder="Ex. Quelles règles suivre pour les rapports ?" className={inputClass()} />
                </div>
                <button
                  type="button"
                  onClick={() => void defineModel()}
                  disabled={Boolean(bankBusy)}
                  className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-neon/40 px-3 py-2.5 text-xs font-semibold text-neon transition hover:bg-neon/10 disabled:opacity-50"
                >
                  {bankBusy === 'model' ? <LoaderCircle className="h-3.5 w-3.5 animate-spin" aria-hidden="true" /> : <Plus className="h-3.5 w-3.5" aria-hidden="true" />}
                  Ajouter le modèle mental
                </button>
              </div>
            </div>

            <div>
              <h3 className="mb-2 text-xs font-semibold uppercase tracking-wider text-ink-dim">Observations consolidées ({bank.observations.length})</h3>
              {bank.observations.length === 0 ? (
                <p className="text-sm text-ink-dim">Aucune observation : les faits et expériences s’accumulent au fil de l’usage.</p>
              ) : (
                <ul className="space-y-2">
                  {bank.observations.slice(0, 8).map((observation) => (
                    <li key={observation.id} className="rounded-xl border border-line bg-panel-2 p-3">
                      <div className="mb-1 flex flex-wrap items-center gap-2">
                        <span className={`rounded-md border px-2 py-0.5 font-mono text-[10px] ${observation.kind === 'experience' ? 'border-cyan-400/40 text-cyan-200' : 'border-neon-lime/40 text-neon-lime'}`}>
                          {observation.kind === 'experience' ? 'expérience' : 'fait'}
                        </span>
                        <span className="font-mono text-[10px] text-ink-dim">
                          {observation.proofCount} preuve(s) · confiance {Math.round(observation.confidence * 100)} %
                        </span>
                      </div>
                      <p className="text-sm text-ink">{observation.statement}</p>
                      {observation.evidence.slice(0, 2).map((row, index) => (
                        <p key={`${observation.id}-${row.memoryId}-${index}`} className="mt-1 border-l-2 border-line pl-2 text-xs text-ink-dim">
                          « {row.quote} »
                        </p>
                      ))}
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div>
              <h3 className="mb-2 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-ink-dim">
                <Sparkles className="h-3.5 w-3.5" aria-hidden="true" /> Réflexion locale
              </h3>
              <div className="flex flex-wrap items-end gap-3">
                <div className="min-w-0 flex-1">
                  <label htmlFor="bank-reflect" className="mb-1.5 block text-xs font-semibold text-ink-dim">Question</label>
                  <input id="bank-reflect" value={reflectQuery} onChange={(event) => setReflectQuery(event.target.value)} placeholder="Ex. Que sais-je des tâches de code ?" className={inputClass()} />
                </div>
                <button
                  type="button"
                  onClick={() => void reflect()}
                  disabled={Boolean(bankBusy)}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-neon px-3.5 py-2.5 text-xs font-semibold text-void transition hover:brightness-110 disabled:opacity-50"
                >
                  {bankBusy === 'reflect' ? <LoaderCircle className="h-3.5 w-3.5 animate-spin" aria-hidden="true" /> : <Brain className="h-3.5 w-3.5" aria-hidden="true" />}
                  Réfléchir
                </button>
              </div>
              {reflection && (
                <div className="mt-3 rounded-xl border border-line bg-panel-2 p-3">
                  <p className="mb-1 font-mono text-[11px] text-ink-dim">
                    Confiance {Math.round(reflection.confidence * 100)} % · {reflection.evidence.length} preuve(s) citée(s)
                  </p>
                  <p className="whitespace-pre-line text-sm text-ink">{reflection.answer}</p>
                </div>
              )}
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
