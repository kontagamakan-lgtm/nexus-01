import { useCallback, useEffect, useState } from 'react';
import { CalendarClock, LoaderCircle, Plus, Trash2 } from 'lucide-react';
import { useToast } from '../toast-context';
import { api, errorMessage } from '../../lib/ipc';
import { formatDate } from '../../lib/constants';
import type { ScheduleTask } from '../../lib/types';

function inputClass(): string {
  return 'w-full rounded-xl border border-line bg-panel-2 px-3 py-2.5 text-sm outline-none focus:border-neon/60';
}

export default function SchedulePanel() {
  const { push } = useToast();
  const [tasks, setTasks] = useState<ScheduleTask[]>([]);
  const [title, setTitle] = useState('');
  const [prompt, setPrompt] = useState('');
  const [type, setType] = useState<ScheduleTask['type']>('daily');
  const [time, setTime] = useState('09:00');
  const [days, setDays] = useState('1,3,5');
  const [intervalMinutes, setIntervalMinutes] = useState('60');
  const [at, setAt] = useState('');
  const [autonomous, setAutonomous] = useState(true);
  const [model, setModel] = useState('');
  const [busy, setBusy] = useState(false);

  const refresh = useCallback(async () => {
    try {
      setTasks(await api.schedules.list());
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

  const create = async () => {
    if (!prompt.trim()) {
      push('Écrivez la demande de la tâche planifiée.', 'error');
      return;
    }
    setBusy(true);
    try {
      await api.schedules.create({
        title: title.trim(),
        prompt: prompt.trim(),
        type,
        time,
        days: days
          .split(/[,\s]+/)
          .map((item) => Number(item))
          .filter((day) => Number.isInteger(day) && day >= 0 && day <= 6),
        intervalMinutes: Math.max(5, Math.round(Number(intervalMinutes) || 60)),
        at: type === 'once' && at ? new Date(at).toISOString() : '',
        autonomous,
        model: model.trim(),
        enabled: true,
      });
      setTitle('');
      setPrompt('');
      setAt('');
      await refresh();
      push('Tâche planifiée ajoutée.', 'success');
    } catch (err) {
      push(errorMessage(err), 'error');
    } finally {
      setBusy(false);
    }
  };

  const toggle = async (task: ScheduleTask) => {
    try {
      await api.schedules.toggle(task.id, !task.enabled);
      await refresh();
    } catch (err) {
      push(errorMessage(err), 'error');
    }
  };

  const remove = async (task: ScheduleTask) => {
    try {
      await api.schedules.remove(task.id);
      await refresh();
      push('Tâche planifiée supprimée.', 'success');
    } catch (err) {
      push(errorMessage(err), 'error');
    }
  };

  return (
    <div className="space-y-6">
      <section className="rounded-2xl border border-line bg-panel p-5">
        <h2 className="mb-1 flex items-center gap-2 text-sm font-semibold">
          <CalendarClock className="h-4 w-4 text-neon" aria-hidden="true" /> Nouvelle tâche planifiée
        </h2>
        <p className="mb-3 text-sm text-ink-dim">
          Les tâches planifiées lancent l’agent à l’heure prévue et créent une notification. Le mode
          autonome global doit être activé pour exécuter une tâche autonome sans confirmation.
        </p>
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label htmlFor="sched-title" className="mb-1.5 block text-xs font-semibold text-ink-dim">Titre</label>
            <input id="sched-title" value={title} onChange={(event) => setTitle(event.target.value)} placeholder="Veille du matin" className={inputClass()} />
          </div>
          <div>
            <label htmlFor="sched-model" className="mb-1.5 block text-xs font-semibold text-ink-dim">Modèle API (facultatif)</label>
            <input id="sched-model" value={model} onChange={(event) => setModel(event.target.value)} placeholder="gpt-4o-mini" className={`${inputClass()} font-mono text-xs`} />
          </div>
          <div className="sm:col-span-2">
            <label htmlFor="sched-prompt" className="mb-1.5 block text-xs font-semibold text-ink-dim">Demande</label>
            <textarea id="sched-prompt" value={prompt} onChange={(event) => setPrompt(event.target.value)} rows={3} placeholder="Résume les nouveaux fichiers du dossier autorisé." className={`${inputClass()} resize-y`} />
          </div>
          <div>
            <label htmlFor="sched-type" className="mb-1.5 block text-xs font-semibold text-ink-dim">Répétition</label>
            <select id="sched-type" value={type} onChange={(event) => setType(event.target.value as ScheduleTask['type'])} className={inputClass()}>
              <option value="daily">Chaque jour</option>
              <option value="weekly">Chaque semaine</option>
              <option value="interval">Toutes les N minutes</option>
              <option value="once">Une seule fois</option>
            </select>
          </div>
          {(type === 'daily' || type === 'weekly') && (
            <div>
              <label htmlFor="sched-time" className="mb-1.5 block text-xs font-semibold text-ink-dim">Heure (HH:MM)</label>
              <input id="sched-time" type="time" value={time} onChange={(event) => setTime(event.target.value)} className={inputClass()} />
            </div>
          )}
          {type === 'weekly' && (
            <div>
              <label htmlFor="sched-days" className="mb-1.5 block text-xs font-semibold text-ink-dim">Jours (0 = dimanche, 1 = lundi …)</label>
              <input id="sched-days" value={days} onChange={(event) => setDays(event.target.value)} placeholder="1,3,5" className={`${inputClass()} font-mono`} />
            </div>
          )}
          {type === 'interval' && (
            <div>
              <label htmlFor="sched-interval" className="mb-1.5 block text-xs font-semibold text-ink-dim">Minutes (5 minimum)</label>
              <input id="sched-interval" type="number" min={5} max={10080} value={intervalMinutes} onChange={(event) => setIntervalMinutes(event.target.value)} className={`${inputClass()} font-mono`} />
            </div>
          )}
          {type === 'once' && (
            <div>
              <label htmlFor="sched-at" className="mb-1.5 block text-xs font-semibold text-ink-dim">Date et heure</label>
              <input id="sched-at" type="datetime-local" value={at} onChange={(event) => setAt(event.target.value)} className={inputClass()} />
            </div>
          )}
        </div>
        <label className="mt-3 flex items-start gap-2.5 text-sm">
          <input type="checkbox" checked={autonomous} onChange={(event) => setAutonomous(event.target.checked)} className="mt-0.5 h-4 w-4 accent-cyan-400" />
          <span>
            Exécuter en mode autonome
            <span className="mt-0.5 block text-xs text-ink-dim">Actions non dangereuses autorisées. Les actions dangereuses dépendent du réglage « Autoriser les outils dangereux en autonome ».</span>
          </span>
        </label>
        <button
          type="button"
          onClick={() => void create()}
          disabled={busy}
          className="mt-4 inline-flex items-center gap-2 rounded-xl bg-neon px-4 py-2.5 text-sm font-semibold text-void transition hover:brightness-110 disabled:opacity-50"
        >
          {busy ? <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" /> : <Plus className="h-4 w-4" aria-hidden="true" />}
          Ajouter la tâche
        </button>
      </section>

      <section className="rounded-2xl border border-line bg-panel p-5">
        <h2 className="mb-3 text-sm font-semibold">Tâches planifiées</h2>
        {tasks.length === 0 ? (
          <p className="text-sm text-ink-dim">Aucune tâche planifiée.</p>
        ) : (
          <ul className="space-y-2">
            {tasks.map((task) => (
              <li key={task.id} className="rounded-xl border border-line bg-panel-2 p-3">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold">
                      {task.title} {task.autonomous ? <span className="ml-1 rounded border border-neon/40 px-1.5 py-0.5 font-mono text-[10px] text-neon">autonome</span> : null}
                    </p>
                    <p className="mt-0.5 text-xs text-ink-dim">{task.prompt.slice(0, 180)}</p>
                    <p className="mt-1 font-mono text-[11px] text-ink-dim">
                      {task.type} {task.type === 'interval' ? `· ${task.intervalMinutes} min` : task.type === 'once' ? `· ${formatDate(task.at)}` : `· ${task.time}`}
                      {' · '}prochaine : {task.nextRunAt ? formatDate(task.nextRunAt) : 'désactivée'}
                      {task.lastRunAt ? ` · dernière : ${formatDate(task.lastRunAt)} (${task.lastStatus})` : ''}
                    </p>
                    {task.lastResult && <p className="mt-1 text-xs text-ink-dim">{task.lastResult.slice(0, 240)}</p>}
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button type="button" onClick={() => void toggle(task)} className="rounded-lg border border-line px-2.5 py-1.5 text-xs text-ink transition hover:bg-panel">
                      {task.enabled ? 'Désactiver' : 'Activer'}
                    </button>
                    <button type="button" onClick={() => void remove(task)} className="inline-flex items-center gap-1 rounded-lg border border-rose-500/30 px-2.5 py-1.5 text-xs text-rose-200 transition hover:bg-rose-500/10">
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" /> Supprimer
                    </button>
                  </div>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
