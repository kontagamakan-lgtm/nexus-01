import { useCallback, useEffect, useState } from 'react';
import { ListChecks, Play, RefreshCw, Save, Trash2 } from 'lucide-react';
import { api, errorMessage } from '../../lib/ipc';
import { useToast } from '../toast-context';
import type { FreefallRoutinesList } from '../../lib/types';

interface RoutinesPanelProps {
  refreshKey?: number;
  onReplay?: (run: unknown) => void;
}

/**
 * Routines Freefall : propositions issues de tâches réussies, plafonnées à
 * 40 étapes, sans secret ni valeur brute. Enregistrement et rejeu exigent une
 * validation humaine explicite. Hors application automatique de l’auto-évolution.
 */
export default function RoutinesPanel({ refreshKey = 0, onReplay }: RoutinesPanelProps) {
  const { push } = useToast();
  const [data, setData] = useState<FreefallRoutinesList | null>(null);
  const [busy, setBusy] = useState('');
  const [confirmSave, setConfirmSave] = useState('');
  const [confirmReplay, setConfirmReplay] = useState('');

  const refresh = useCallback(async () => {
    try {
      const out = await api.freefall.routinesList();
      setData(out);
    } catch {
      setData(null);
    }
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => void refresh(), 0);
    return () => window.clearTimeout(timer);
  }, [refresh, refreshKey]);

  const save = async (id: string) => {
    setBusy(`save-${id}`);
    try {
      await api.freefall.routineSave({ id, confirm: true });
      push('Routine enregistrée après votre validation.', 'success');
      setConfirmSave('');
      await refresh();
    } catch (err) {
      push(errorMessage(err), 'error');
    } finally {
      setBusy('');
    }
  };

  const replay = async (id: string) => {
    setBusy(`replay-${id}`);
    try {
      const out = await api.freefall.routineReplay({ id, confirm: true });
      const run = out.run as { status?: string; runId?: string } | undefined;
      push(`Routine rejouée${run?.status ? ` (${run.status})` : ''}. Chaque outil garde ses confirmations.`, 'success');
      setConfirmReplay('');
      onReplay?.(out.run);
      await refresh();
    } catch (err) {
      push(errorMessage(err), 'error');
    } finally {
      setBusy('');
    }
  };

  const remove = async (id: string) => {
    setBusy(`remove-${id}`);
    try {
      await api.freefall.routineRemove(id);
      push('Routine supprimée.', 'success');
      await refresh();
    } catch (err) {
      push(errorMessage(err), 'error');
    } finally {
      setBusy('');
    }
  };

  const routines = data?.routines || [];

  return (
    <section className="rounded-2xl border border-line bg-panel p-4" aria-label="Routines Freefall">
      <div className="mb-1 flex flex-wrap items-center justify-between gap-2">
        <h3 className="flex items-center gap-2 text-sm font-semibold">
          <ListChecks className="h-4 w-4 text-neon" aria-hidden="true" /> Routines Freefall ({routines.length})
        </h3>
        <button
          type="button"
          onClick={() => void refresh()}
          className="inline-flex items-center gap-1 rounded-lg border border-line px-2.5 py-1.5 text-xs text-ink-dim hover:text-ink"
        >
          <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" /> Recharger
        </button>
      </div>
      <p className="mb-3 text-xs text-ink-dim">
        {data?.limits.maxSteps || 40} étapes maximum, sans secret ni valeur brute (noms d’outils seulement).
        Validation humaine obligatoire avant enregistrement et avant rejeu. Hors auto-évolution ; chaque
        outil rejoué garde ses confirmations.
      </p>
      {routines.length === 0 ? (
        <p className="text-xs text-ink-dim">
          Aucune routine proposée. Une tâche réussie avec des outils sûrs crée une proposition à valider.
        </p>
      ) : (
        <ul className="space-y-2">
          {routines.map((routine) => (
            <li key={routine.id} className="rounded-xl border border-line bg-panel-2 p-3">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold text-ink">{routine.title}</p>
                  <p className="mt-0.5 line-clamp-2 text-xs text-ink-dim">{routine.prompt}</p>
                  <p className="mt-1 flex flex-wrap gap-1">
                    {routine.steps.map((step, index) => (
                      <span key={`${routine.id}-${index}`} className="rounded border border-line bg-panel px-1.5 py-0.5 font-mono text-[10px] text-ink-dim">
                        {index + 1}. {step.tool}
                      </span>
                    ))}
                  </p>
                </div>
                <span className={`rounded border px-1.5 py-0.5 font-mono text-[10px] ${
                  routine.status === 'saved'
                    ? 'border-neon-lime/40 text-neon-lime'
                    : 'border-amber-400/40 text-amber-300'
                }`}>
                  {routine.status === 'saved' ? 'enregistrée' : 'à valider'}
                </span>
              </div>
              <div className="mt-2 flex flex-wrap items-center gap-2">
                {routine.status === 'proposed' && (
                  confirmSave === routine.id ? (
                    <>
                      <button
                        type="button"
                        onClick={() => void save(routine.id)}
                        disabled={busy !== ''}
                        className="rounded-lg border border-neon/50 bg-neon/10 px-2.5 py-1 text-xs font-semibold text-neon hover:bg-neon/20 disabled:opacity-40"
                      >
                        Confirmer l’enregistrement
                      </button>
                      <button type="button" onClick={() => setConfirmSave('')} className="rounded-lg border border-line px-2.5 py-1 text-xs text-ink-dim hover:text-ink">
                        Annuler
                      </button>
                    </>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmSave(routine.id)}
                      disabled={busy !== ''}
                      className="inline-flex items-center gap-1 rounded-lg border border-line px-2.5 py-1 text-xs text-ink hover:bg-panel disabled:opacity-40"
                    >
                      <Save className="h-3.5 w-3.5" aria-hidden="true" /> Enregistrer
                    </button>
                  )
                )}
                {routine.status === 'saved' && (
                  confirmReplay === routine.id ? (
                    <>
                      <button
                        type="button"
                        onClick={() => void replay(routine.id)}
                        disabled={busy !== ''}
                        className="rounded-lg border border-neon/50 bg-neon/10 px-2.5 py-1 text-xs font-semibold text-neon hover:bg-neon/20 disabled:opacity-40"
                      >
                        Confirmer le rejeu
                      </button>
                      <button type="button" onClick={() => setConfirmReplay('')} className="rounded-lg border border-line px-2.5 py-1 text-xs text-ink-dim hover:text-ink">
                        Annuler
                      </button>
                    </>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmReplay(routine.id)}
                      disabled={busy !== ''}
                      className="inline-flex items-center gap-1 rounded-lg border border-line px-2.5 py-1 text-xs text-ink hover:bg-panel disabled:opacity-40"
                    >
                      <Play className="h-3.5 w-3.5" aria-hidden="true" /> Rejouer
                    </button>
                  )
                )}
                <button
                  type="button"
                  onClick={() => void remove(routine.id)}
                  disabled={busy !== ''}
                  aria-label={`Supprimer la routine ${routine.title}`}
                  className="inline-flex items-center gap-1 rounded-lg border border-line px-2.5 py-1 text-xs text-ink-dim hover:border-rose-500/40 hover:text-rose-300 disabled:opacity-40"
                >
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" /> Supprimer
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
