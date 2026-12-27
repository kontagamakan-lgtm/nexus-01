import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Activity,
  Bot,
  CircleStop,
  Coins,
  LoaderCircle,
  Pause,
  Play,
  RefreshCw,
  RotateCcw,
  Send,
  ShieldCheck,
  Sparkles,
  Square,
  Terminal,
} from 'lucide-react';
import { useToast } from '../toast-context';
import HexDictationButton from '../HexDictationButton';
import VoiceInputButton from '../VoiceInputButton';
import VoiceReadButton from '../VoiceReadButton';
import RoutinesPanel from './RoutinesPanel';
import { api, errorMessage } from '../../lib/ipc';
import { formatDate } from '../../lib/constants';
import type {
  AgentAutoCommand,
  AgentEvent,
  AgentRunResult,
  AgentRunSummary,
  AutonomyStatus,
  BudgetSummary,
  ModelRow,
  NamedConnection,
  SettingsView,
  TaskPlan,
} from '../../lib/types';

function inputClass(): string {
  return 'w-full rounded-xl border border-line bg-panel-2 px-3 py-2.5 text-sm focus:border-neon/60';
}

function autoCommandsOf(rows?: AgentAutoCommand[]): AgentAutoCommand[] {
  return Array.isArray(rows)
    ? rows.filter((row) => row && typeof row.name === 'string' && row.name.trim())
    : [];
}

function autoLabel(rows: AgentAutoCommand[]): string {
  return rows.length > 1 ? 'Commandes automatiques' : 'Commande automatique';
}

function AutoCommandBadges({ rows }: { rows?: AgentAutoCommand[] }) {
  const list = autoCommandsOf(rows);
  if (list.length === 0) return null;
  return (
    <span className="inline-flex flex-wrap items-center gap-1">
      <span className="text-ink-dim">{autoLabel(list)} :</span>
      {list.map((row) => (
        <span
          key={row.name}
          title={row.description || undefined}
          className="rounded border border-neon/30 bg-neon/10 px-1.5 py-0.5 font-mono text-neon"
        >
          /{row.name}
        </span>
      ))}
    </span>
  );
}

function eventLabel(event: AgentEvent): string {
  switch (event.type) {
    case 'status': {
      const auto = autoCommandsOf(event.autoCommands);
      const suffix = auto.length > 0
        ? ` · ${autoLabel(auto).toLowerCase()} : ${auto.map((row) => `/${row.name}`).join(', ')}`
        : '';
      return `Statut : ${event.status || 'mis à jour'}${suffix}`;
    }
    case 'assistant':
      return `Étape ${event.step ?? '?'} : ${String(event.text || '').slice(0, 240) || 'réponse en cours'}`;
    case 'tool_start':
      return `Outil ${event.tool || ''} : ${event.argumentsPreview || 'appel en cours'}`;
    case 'tool_result':
      return `${event.ok ? 'OK' : 'Échec'} ${event.tool || ''} : ${event.summary || ''}`;
    case 'context':
      return `Contexte replié (${event.folds ?? 1} fois)`;
    case 'context_edit':
      return `Contexte modifié : ${String(event.action || '')}${event.detail ? ` (${String(event.detail).slice(0, 80)})` : ''}`;
    case 'suggestions':
      return 'Suggestions prêtes.';
    case 'anti_loop':
      return `Anti-boucle : ${event.tool || 'outil'} répété, avertissement envoyé`;
    case 'autonomy':
      return `Autonomie : ${event.status || ''}${event.cycle ? ` (cycle ${event.cycle}${event.maxCycles ? `/${event.maxCycles}` : ''})` : ''}`;
    case 'checkpoint_suggested':
      return `Point de reprise conseillé : ${String(event.text || event.step || '')}`;
    case 'guard':
      return `Garde-fou : ${String(event.text || event.stopReason || event.step || '')}`;
    case 'verification':
      return `Vérification des conclusions : ${event.result?.verified ? 'étayées' : 'à revoir'} (${event.result?.score ?? 0} %)`;
    case 'injection':
      return `Injection détectée dans un contenu non fiable (${event.tool || 'outil'}) : signalée dans l’audit`;
    case 'final':
      return `Fin : ${event.status || ''}${event.stopReason ? ` (${event.stopReason})` : ''}`;
    default:
      return `${event.type}${event.text ? ` : ${String(event.text).slice(0, 160)}` : ''}`;
  }
}

function eventColor(type: string): string {
  if (type === 'tool_result') return 'text-neon-lime';
  if (type === 'anti_loop' || type === 'status' || type === 'guard' || type === 'checkpoint_suggested' || type === 'injection' || type === 'verification') return 'text-amber-200';
  if (type === 'final') return 'text-neon';
  if (type === 'tool_start') return 'text-cyan-200';
  return 'text-ink-dim';
}

function PlanPreview({ plan, title }: { plan: TaskPlan; title: string }) {
  return (
    <div className="mt-3 rounded-xl border border-line bg-panel-2 p-3 text-xs" data-testid="task-plan">
      <p className="flex items-center gap-1.5 font-semibold text-ink">
        <ShieldCheck className="h-3.5 w-3.5 text-neon" aria-hidden="true" /> {title}
      </p>
      <p className="mt-1.5 text-ink-dim">
        Modèle prévu : <span className="text-ink">{plan.model.label || 'aucun'}</span>
        {plan.model.apiModel ? ` (${plan.model.apiModel})` : ''} · {plan.model.automatic ? 'choisi automatiquement' : 'choisi manuellement'} · {plan.model.reason || 'raison indisponible'}
      </p>
      <p className="mt-1 text-ink-dim">
        Coût estimé avant lancement : {plan.estimatedCost.free ? 'gratuit (route locale ou prix nul)' : `${plan.estimatedCost.usd.toFixed(4)} $ (maximum indicatif ${plan.estimatedCost.maxUsd.toFixed(4)} $)`} pour {plan.estimatedCost.steps} étape(s).
      </p>
      {plan.dryRun && <p className="mt-1 text-neon">Essai à blanc actif : aucune écriture, aucun clic et aucun appel réseau d’outil.</p>}
      {plan.actions.length > 0 && (
        <div className="mt-2">
          <p className="font-semibold text-ink-dim">Actions prévues</p>
          <ul className="mt-1 space-y-1">
            {plan.actions.map((action) => (
              <li key={action.tool} className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-panel px-2.5 py-1.5">
                <span>
                  <span className="font-mono text-neon">{action.tool}</span> · {action.label}
                </span>
                <span className="text-ink-dim">
                  {action.rights} · {action.approval}{action.enabled ? '' : ' · désactivé dans les réglages'}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
      {plan.rights.length > 0 && (
        <p className="mt-2 text-ink-dim">
          Droits utilisés : {plan.rights.map((right) => `${right.label}${right.allowedRoot ? ` (${right.allowedRoot})` : ''}`).join(' · ')}
        </p>
      )}
      {plan.warnings.length > 0 && (
        <ul className="mt-2 space-y-1 text-amber-100">
          {plan.warnings.map((warning, index) => (
            <li key={`${warning}-${index}`}>⚠ {warning}</li>
          ))}
        </ul>
      )}
    </div>
  );
}

export default function AgentTask({ models, settings }: { models: ModelRow[]; settings: SettingsView | null }) {
  const { push } = useToast();
  const [prompt, setPrompt] = useState('');
  const [modelId, setModelId] = useState('');
  const [connections, setConnections] = useState<NamedConnection[]>([]);
  const [connectionId, setConnectionId] = useState('');
  const [runs, setRuns] = useState<AgentRunSummary[]>([]);
  const [events, setEvents] = useState<AgentEvent[]>([]);
  const [liveRunId, setLiveRunId] = useState('');
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<AgentRunResult | null>(null);
  const [routinesTick, setRoutinesTick] = useState(0);
  const sentAtRef = useRef(0);
  const [autonomy, setAutonomy] = useState<AutonomyStatus | null>(null);
  const [autoGoal, setAutoGoal] = useState('');
  const [autoMax, setAutoMax] = useState('5');
  const [autoBusy, setAutoBusy] = useState(false);
  const [budget, setBudget] = useState<BudgetSummary | null>(null);
  const [dryRun, setDryRun] = useState(false);
  const [plan, setPlan] = useState<TaskPlan | null>(null);
  const [autoPlan, setAutoPlan] = useState<TaskPlan | null>(null);

  const activeModels = models.filter((model) => model.status === 'active');

  const refreshRuns = useCallback(async () => {
    try {
      setRuns(await api.agent.listRuns());
    } catch {
      /* historique facultatif */
    }
  }, []);

  const refreshBudget = useCallback(async () => {
    try {
      setBudget(await api.budget.summary());
    } catch {
      /* budget facultatif */
    }
  }, []);

  const refreshAutonomy = useCallback(async () => {
    try {
      setAutonomy(await api.autonomy.status());
    } catch {
      /* mode autonome facultatif */
    }
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void refreshRuns();
      void refreshBudget();
      void refreshAutonomy();
      api.connections.list().then((rows) => setConnections(rows.filter((row) => row.enabled))).catch(() => undefined);
    }, 0);
    const stop = api.agent.onEvent((event) => {
      setEvents((rows) => [event, ...rows].slice(0, 80));
      if (event.runId) setLiveRunId(event.runId);
      if (event.runId && sentAtRef.current > 0 && ['assistant', 'tool_start', 'final'].includes(event.type)) {
        void api.freefall.markTiming({ runId: event.runId, ms: Date.now() - sentAtRef.current }).catch(() => undefined);
        sentAtRef.current = 0;
      }
      if (event.type === 'final') {
        setRoutinesTick((value) => value + 1);
        void refreshRuns();
        void refreshBudget();
        void refreshAutonomy();
      }
      if (event.type === 'autonomy') void refreshAutonomy();
    });
    return () => {
      window.clearTimeout(timer);
      stop();
    };
  }, [refreshAutonomy, refreshBudget, refreshRuns]);

  useEffect(() => {
    let alive = true;
    const timer = window.setTimeout(() => {
      const text = prompt.trim();
      if (!text) {
        setPlan(null);
        return;
      }
      api.agent.plan({
        prompt: text,
        ...(modelId ? { modelId } : {}),
        ...(connectionId ? { profileId: connectionId } : {}),
        dryRun,
      }).then((next) => {
        if (alive) setPlan(next);
      }).catch(() => {
        if (alive) setPlan(null);
      });
    }, 150);
    return () => {
      alive = false;
      window.clearTimeout(timer);
    };
  }, [prompt, modelId, connectionId, dryRun]);

  useEffect(() => {
    let alive = true;
    const timer = window.setTimeout(() => {
      const goal = autoGoal.trim();
      if (!goal) {
        setAutoPlan(null);
        return;
      }
      api.agent.plan({
        goal,
        kind: 'autonomy',
        maxCycles: Math.max(1, Math.round(Number(autoMax) || 5)),
        ...(modelId ? { modelId } : {}),
        ...(connectionId ? { profileId: connectionId } : {}),
        dryRun,
      }).then((next) => {
        if (alive) setAutoPlan(next);
      }).catch(() => {
        if (alive) setAutoPlan(null);
      });
    }, 150);
    return () => {
      alive = false;
      window.clearTimeout(timer);
    };
  }, [autoGoal, autoMax, modelId, connectionId, dryRun]);

  const start = async () => {
    const text = prompt.trim();
    if (!text) {
      push('Écrivez une demande pour l’agent.', 'error');
      return;
    }
    setBusy(true);
    setResult(null);
    setEvents([]);
    try {
      sentAtRef.current = Date.now();
      const outcome = await api.agent.run({
        prompt: text,
        modelId: modelId || undefined,
        profileId: connectionId || undefined,
        ...(dryRun ? { dryRun: true } : {}),
      });
      setResult(outcome);
      setLiveRunId(outcome.runId);
      await refreshRuns();
      await refreshBudget();
    } catch (err) {
      push(errorMessage(err), 'error');
    } finally {
      setBusy(false);
    }
  };

  const control = async (action: 'pause' | 'resume' | 'cancel') => {
    if (!liveRunId) return;
    try {
      if (action === 'pause') {
        const out = await api.agent.pause(liveRunId);
        if (!out.ok) push('Cette exécution n’est pas active.', 'info');
        else push('Exécution mise en pause.', 'info');
      } else if (action === 'cancel') {
        await api.agent.cancel(liveRunId);
        push('Arrêt demandé.', 'info');
      } else {
        const out = await api.agent.resume(liveRunId);
        if (out && typeof out === 'object' && 'reply' in out) setResult(out as AgentRunResult);
        else push('Reprise demandée.', 'info');
      }
    } catch (err) {
      push(errorMessage(err), 'error');
    }
  };

  const resumeHistory = async (runId: string) => {
    setBusy(true);
    setEvents([]);
    setResult(null);
    try {
      const out = await api.agent.resume(runId);
      if (out && typeof out === 'object' && 'reply' in out) setResult(out as AgentRunResult);
      setLiveRunId(runId);
      await refreshRuns();
      await refreshAutonomy();
      await refreshBudget();
    } catch (err) {
      push(errorMessage(err), 'error');
    } finally {
      setBusy(false);
    }
  };

  const startAutonomy = async () => {
    const goal = autoGoal.trim();
    if (!goal) {
      push('Écrivez un objectif autonome.', 'error');
      return;
    }
    if (!autonomy?.enabled) {
      push('Activez d’abord le mode autonome dans Paramètres > Agent.', 'error');
      return;
    }
    setAutoBusy(true);
    setEvents([]);
    setResult(null);
    try {
      const out = await api.autonomy.run({
        goal,
        maxCycles: Math.max(1, Math.round(Number(autoMax) || 5)),
        modelId: modelId || undefined,
        ...(dryRun ? { dryRun: true } : {}),
      });
      setResult(out);
      await refreshAutonomy();
      await refreshRuns();
      await refreshBudget();
    } catch (err) {
      push(errorMessage(err), 'error');
    } finally {
      setAutoBusy(false);
    }
  };

  const controlAutonomy = async (action: 'pause' | 'resume' | 'cancel') => {
    try {
      if (action === 'pause') {
        await api.autonomy.pause();
        push('Mission autonome mise en pause.', 'info');
      } else if (action === 'cancel') {
        await api.autonomy.cancel();
        push('Mission autonome annulée.', 'info');
      } else {
        const out = await api.autonomy.resume();
        if (out && 'reply' in out) setResult(out);
        await refreshAutonomy();
        await refreshRuns();
        await refreshBudget();
      }
    } catch (err) {
      push(errorMessage(err), 'error');
    }
  };

  const currentAuto = autonomy?.current;

  return (
    <div className="space-y-6">
      <section className="rounded-2xl border border-line bg-panel p-5">
        <div className="mb-1 flex flex-wrap items-center justify-between gap-2">
          <h2 className="flex items-center gap-2 text-sm font-semibold">
            <Bot className="h-4 w-4 text-neon" aria-hidden="true" /> Tâche agent (ReAct, outils, confirmation)
          </h2>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => void control('pause')}
              disabled={!liveRunId}
              className="inline-flex items-center gap-1.5 rounded-lg border border-line px-2.5 py-1.5 text-xs text-ink transition hover:bg-panel-2 disabled:opacity-40"
            >
              <Pause className="h-3.5 w-3.5" aria-hidden="true" /> Pause
            </button>
            <button
              type="button"
              onClick={() => void control('resume')}
              disabled={!liveRunId}
              className="inline-flex items-center gap-1.5 rounded-lg border border-line px-2.5 py-1.5 text-xs text-ink transition hover:bg-panel-2 disabled:opacity-40"
            >
              <Play className="h-3.5 w-3.5" aria-hidden="true" /> Reprendre
            </button>
            <button
              type="button"
              onClick={() => void control('cancel')}
              disabled={!liveRunId}
              className="inline-flex items-center gap-1.5 rounded-lg border border-rose-500/30 px-2.5 py-1.5 text-xs text-rose-200 transition hover:bg-rose-500/10 disabled:opacity-40"
            >
              <CircleStop className="h-3.5 w-3.5" aria-hidden="true" /> Arrêter
            </button>
          </div>
        </div>
        <p className="mb-3 text-sm text-ink-dim">
          L’agent lit et écrit dans le dossier autorisé, cherche sur le web, lit des pages, utilise le
          cerveau, les documents, le coffre, le navigateur ou le shell selon les réglages. Chaque
          action sensible ouvre une boîte de confirmation. Les commandes actives (par exemple
          /design-dna) sont appliquées automatiquement quand la demande correspond ; vous pouvez
          aussi écrire /nom pour en imposer une.
        </p>
        {!settings?.allowedRoot && (
          <p className="mb-3 rounded-lg border border-amber-400/30 bg-amber-400/10 px-3 py-2 text-xs text-amber-100">
            Aucun dossier autorisé. Les outils fichiers échoueront. Choisissez un dossier dans Paramètres &gt; Agent.
          </p>
        )}
        <label htmlFor="agent-prompt" className="mb-1.5 block text-xs font-semibold text-ink-dim">Demande</label>
        <textarea
          id="agent-prompt"
          value={prompt}
          onChange={(event) => setPrompt(event.target.value)}
          rows={4}
          placeholder="Exemple : liste les fichiers du dossier autorisé et résume les deux plus récents."
          className={`${inputClass()} mb-2 resize-y`}
        />
        <div className="mb-3 flex flex-wrap items-center gap-2">
          <HexDictationButton
            onText={(text) => setPrompt((current) => `${current ? `${current} ` : ''}${text}`)}
          />
          <VoiceInputButton
            enabled={settings?.voiceSttEnabled === true}
            onText={(text) => setPrompt((current) => `${current ? `${current} ` : ''}${text}`)}
          />
          <span className="text-xs text-ink-dim">
            Dictée Hex : clic humain, consentement microphone, puis « Arrêter et insérer ».
          </span>
        </div>
        <label className="mb-3 flex items-start gap-2 rounded-xl border border-line bg-panel-2 p-2.5 text-xs">
          <input id="agent-dry-run" type="checkbox" checked={dryRun} onChange={(event) => setDryRun(event.target.checked)} className="mt-0.5 h-4 w-4 accent-cyan-400" />
          <span>
            Essai à blanc (simulation)
            <span className="mt-0.5 block text-ink-dim">Montre les actions prévues sans écrire, sans cliquer et sans lancer d’appel réseau d’outil.</span>
          </span>
        </label>
        <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
          <div className="min-w-0 flex-1">
            <label htmlFor="agent-model" className="mb-1.5 block text-xs font-semibold text-ink-dim">Modèle</label>
            <select id="agent-model" value={modelId} onChange={(event) => setModelId(event.target.value)} className={inputClass()}>
              <option value="">Automatique (premier modèle actif)</option>
              {activeModels.map((model) => (
                <option key={model.id} value={model.id}>
                  {model.name} · {model.api_model}
                </option>
              ))}
            </select>
          </div>
          {connections.length > 0 && (
            <div className="min-w-0 flex-1">
              <label htmlFor="agent-connection" className="mb-1.5 block text-xs font-semibold text-ink-dim">Connexion nommée</label>
              <select id="agent-connection" value={connectionId} onChange={(event) => setConnectionId(event.target.value)} className={inputClass()}>
                <option value="">Aucune (réglages actuels)</option>
                {connections.map((row) => (
                  <option key={row.id} value={row.id}>
                    {row.name}{row.model ? ` · ${row.model}` : ''}
                  </option>
                ))}
              </select>
            </div>
          )}
          <button
            type="button"
            onClick={() => void start()}
            disabled={busy}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-neon px-5 py-2.5 text-sm font-semibold text-void transition hover:brightness-110 disabled:opacity-50"
          >
            {busy ? <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" /> : <Send className="h-4 w-4" aria-hidden="true" />}
            {busy ? 'Exécution…' : 'Lancer l’agent'}
          </button>
        </div>
        {liveRunId && <p className="mt-2 font-mono text-[11px] text-ink-dim">Exécution active ou dernière exécution : {liveRunId}</p>}
        {plan && <PlanPreview plan={plan} title="Avant lancement : actions prévues et droits" />}
      </section>

      {events.length > 0 && (
        <section className="rounded-2xl border border-line bg-panel p-5">
          <h2 className="mb-2 flex items-center gap-2 text-sm font-semibold">
            <Activity className="h-4 w-4 text-neon" aria-hidden="true" /> Activité en direct
          </h2>
          <ul className="max-h-64 space-y-1.5 overflow-auto font-mono text-xs">
            {events.map((event, index) => (
              <li key={`${event.at || ''}-${index}`} className={`rounded-lg bg-panel-2 px-2.5 py-1.5 ${eventColor(event.type)}`}>
                <span className="mr-2 text-[10px] text-ink-dim">{event.at ? new Date(event.at).toLocaleTimeString('fr-FR') : ''}</span>
                {eventLabel(event)}
              </li>
            ))}
          </ul>
        </section>
      )}

      {result && (
        <section className="rounded-2xl border border-neon/30 bg-panel p-5">
          <h2 className="mb-2 text-sm font-semibold text-neon">Résultat de l’agent</h2>
          {autoCommandsOf(result.autoCommands).length > 0 && (
            <p className="mb-2 flex flex-wrap items-center gap-1.5 rounded-lg border border-neon/25 bg-neon/[0.05] px-2.5 py-1.5 text-xs">
              <Terminal className="h-3.5 w-3.5 shrink-0 text-neon" aria-hidden="true" />
              <AutoCommandBadges rows={result.autoCommands} />
            </p>
          )}
          <div className="mb-2">
            <VoiceReadButton
              text={result.reply || result.error || ''}
              enabled={settings?.voiceTtsEnabled === true}
              engine={settings?.voiceTtsEngine === 'chatterbox' ? 'chatterbox' : 'system'}
              fallback={settings?.voiceChatterboxAutoFallback !== false}
            />
          </div>
          {result.dryRun && (
            <p className="mb-2 rounded-lg border border-neon/30 bg-neon/5 px-3 py-2 text-xs text-neon">
              Essai à blanc : résultat simulé, aucune action réelle n’a été exécutée.
            </p>
          )}
          <pre className="whitespace-pre-wrap break-words rounded-xl bg-panel-2 p-3 text-sm leading-relaxed text-ink">{result.reply || result.error || '(réponse vide)'}</pre>
          {result.modelReason && (
            <p className="mt-2 text-xs text-ink-dim">
              Modèle {result.modelLabel || result.model} · {result.modelAutomatic ? 'choisi automatiquement' : 'choisi manuellement'} · {result.modelReason}
            </p>
          )}
          <p className="mt-2 font-mono text-[11px] text-ink-dim">
            Statut : {result.status} · {result.steps ?? 0} étape(s) · {result.tokens} jeton(s) · {Number(result.costUsd || 0).toFixed(4)} $ · {result.route || result.model || 'modèle automatique'}
            {result.stopReason ? ` · ${result.stopReason}` : ''}
            {result.connectionName ? ` · connexion ${result.connectionName}` : ''}
            {result.ledger?.durationMs !== undefined ? ` · ${Math.round(Number(result.ledger.durationMs) / 1000)} s` : ''}
          </p>
          {result.plan && Array.isArray(result.plan.steps) && result.plan.steps.length > 0 && (
            <div className="mt-3 rounded-xl border border-line bg-panel-2 p-3">
              <p className="text-xs font-semibold text-ink-dim">Plan de tâche (OPPLAN v{result.plan.version || 1})</p>
              <ol className="mt-1.5 space-y-1 text-xs">
                {result.plan.steps.map((step) => (
                  <li key={step.id} className="flex items-center justify-between gap-2">
                    <span>{step.title}</span>
                    <span className="text-ink-dim">{step.status}{step.evidence ? ` · ${step.evidence} preuve(s)` : ''}</span>
                  </li>
                ))}
              </ol>
            </div>
          )}
          {result.verification && (
            <p className={`mt-2 rounded-lg border px-3 py-2 text-xs ${result.verification.verified ? 'border-neon/30 bg-neon/5 text-neon' : 'border-amber-400/30 bg-amber-400/10 text-amber-100'}`}>
              Vérification des conclusions : {result.verification.message} (score {result.verification.score} %).
            </p>
          )}
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <button type="button" onClick={() => void api.checkpoints.create({ runId: result.runId, objective: prompt || undefined }).then(() => push('Point de reprise enregistré.', 'success')).catch((err: unknown) => push(errorMessage(err), 'error'))} className="rounded-lg border border-line px-2.5 py-1.5 text-xs text-ink hover:bg-panel-2">
              Enregistrer un point de reprise
            </button>
            {events.some((row) => row.type === 'checkpoint_suggested') && <span className="text-xs text-amber-200">Point de reprise conseillé vers 75–80 % du budget de contexte.</span>}
            {events.some((row) => row.type === 'guard') && <span className="text-xs text-amber-200">Garde-fou déclenché : reprise humaine nécessaire.</span>}
          </div>
          {Array.isArray(result.suggestions) && result.suggestions.length > 0 && (
            <div className="mt-3">
              <p className="mb-1.5 text-xs font-semibold text-ink-dim">
                Question suivante ?{Number(result.suggestionCostUsd || 0) > 0 ? ` (coût séparé : ${Number(result.suggestionCostUsd).toFixed(4)} $)` : ''}
              </p>
              <div className="flex flex-wrap gap-2">
                {result.suggestions.map((question) => (
                  <button
                    key={question}
                    type="button"
                    onClick={() => setPrompt(question)}
                    className="rounded-lg border border-line bg-panel-2 px-2.5 py-1.5 text-left text-xs text-ink-dim transition hover:border-neon/50 hover:text-ink"
                  >
                    {question}
                  </button>
                ))}
              </div>
            </div>
          )}
        </section>
      )}

      <RoutinesPanel
        refreshKey={routinesTick}
        onReplay={(run) => {
          if (run && typeof run === 'object' && 'reply' in run) setResult(run as AgentRunResult);
        }}
      />

      <section className="rounded-2xl border border-neon-lime/25 bg-panel p-5">
        <h2 className="mb-1 flex items-center gap-2 text-sm font-semibold">
          <Sparkles className="h-4 w-4 text-neon-lime" aria-hidden="true" /> Mode autonome complet
        </h2>
        <p className="mb-3 text-sm text-ink-dim">
          Enchaîne plusieurs cycles sur un objectif. Sans autorisation des outils dangereux, le shell
          et les suppressions sont refusés. {autonomy ? `Aujourd’hui : ${autonomy.cyclesToday}/${autonomy.maxPerDay} cycle(s).` : ''}
        </p>
        {!autonomy?.enabled && (
          <p className="mb-3 rounded-lg border border-amber-400/30 bg-amber-400/10 px-3 py-2 text-xs text-amber-100">
            Le mode autonome est désactivé. Activez-le dans Paramètres &gt; Agent, avec ou sans outils dangereux.
          </p>
        )}
        <label htmlFor="auto-goal" className="mb-1.5 block text-xs font-semibold text-ink-dim">Objectif autonome</label>
        <textarea
          id="auto-goal"
          value={autoGoal}
          onChange={(event) => setAutoGoal(event.target.value)}
          rows={3}
          placeholder="Exemple : analyses les documents du dossier, prépare un index et rédige une note de synthèse."
          className={`${inputClass()} mb-3 resize-y`}
        />
        <label className="mb-3 flex items-start gap-2 rounded-xl border border-line bg-panel-2 p-2.5 text-xs">
          <input id="auto-dry-run" type="checkbox" checked={dryRun} onChange={(event) => setDryRun(event.target.checked)} className="mt-0.5 h-4 w-4 accent-cyan-400" />
          <span>
            Essai à blanc pour l’autonomie
            <span className="mt-0.5 block text-ink-dim">Les cycles simulent les outils sans écrire ni cliquer.</span>
          </span>
        </label>
        <div className="flex flex-wrap items-end gap-2">
          <div className="w-36">
            <label htmlFor="auto-cycles" className="mb-1.5 block text-xs font-semibold text-ink-dim">Cycles max</label>
            <input id="auto-cycles" type="number" min={1} max={20} value={autoMax} onChange={(event) => setAutoMax(event.target.value)} className={`${inputClass()} font-mono`} />
          </div>
          <button
            type="button"
            onClick={() => void startAutonomy()}
            disabled={autoBusy || !autonomy?.enabled}
            className="inline-flex items-center gap-2 rounded-xl bg-neon-lime px-4 py-2.5 text-sm font-semibold text-void transition hover:brightness-110 disabled:opacity-40"
          >
            {autoBusy ? <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" /> : <Play className="h-4 w-4" aria-hidden="true" />}
            Lancer en autonome
          </button>
          <button type="button" onClick={() => void controlAutonomy('pause')} disabled={!currentAuto || currentAuto.status !== 'running'} className="inline-flex items-center gap-1.5 rounded-lg border border-line px-3 py-2 text-sm text-ink transition hover:bg-panel-2 disabled:opacity-40">
            <Pause className="h-4 w-4" aria-hidden="true" /> Pause
          </button>
          <button type="button" onClick={() => void controlAutonomy('resume')} disabled={!currentAuto || !['paused', 'interrupted'].includes(currentAuto.status)} className="inline-flex items-center gap-1.5 rounded-lg border border-line px-3 py-2 text-sm text-ink transition hover:bg-panel-2 disabled:opacity-40">
            <RotateCcw className="h-4 w-4" aria-hidden="true" /> Reprendre
          </button>
          <button type="button" onClick={() => void controlAutonomy('cancel')} disabled={!currentAuto || !['running', 'paused', 'interrupted'].includes(currentAuto.status)} className="inline-flex items-center gap-1.5 rounded-lg border border-rose-500/30 px-3 py-2 text-sm text-rose-200 transition hover:bg-rose-500/10 disabled:opacity-40">
            <Square className="h-4 w-4" aria-hidden="true" /> Annuler
          </button>
        </div>
        {autoPlan && <PlanPreview plan={autoPlan} title="Avant lancement autonome : actions prévues et droits" />}
        {currentAuto && (
          <div className="mt-3 rounded-xl border border-line bg-panel-2 p-3 text-xs">
            <p className="font-semibold text-ink">
              Mission : {currentAuto.goal.slice(0, 140)} · cycle {currentAuto.cycle}/{currentAuto.maxCycles} · statut {currentAuto.status}
            </p>
            {currentAuto.lastReply && <p className="mt-1 whitespace-pre-wrap text-ink-dim">{currentAuto.lastReply.slice(0, 400)}</p>}
          </div>
        )}
        {autonomy && autonomy.history.length > 0 && (
          <ul className="mt-3 space-y-1.5 text-xs">
            {autonomy.history.slice(0, 5).map((row) => (
              <li key={`${row.id}-${row.finishedAt}`} className="rounded-lg border border-line bg-panel-2 px-2.5 py-1.5">
                <span className="font-mono text-ink-dim">{formatDate(row.finishedAt)}</span> · {row.status} · {row.cycles} cycle(s) · {row.goal.slice(0, 90)}
              </li>
            ))}
          </ul>
        )}
      </section>

      {budget && (
        <section className="rounded-2xl border border-line bg-panel p-5">
          <h2 className="mb-2 flex items-center gap-2 text-sm font-semibold">
            <Coins className="h-4 w-4 text-neon" aria-hidden="true" /> Budget en argent
          </h2>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="rounded-xl border border-line bg-panel-2 p-3">
              <p className="text-xs text-ink-dim">Semaine {budget.weekKey}</p>
              <p className="mt-1 font-mono text-lg font-semibold text-neon">{budget.weekUsd.toFixed(4)} $</p>
              <p className="text-xs text-ink-dim">{budget.weeklyLimitUsd > 0 ? `sur ${budget.weeklyLimitUsd.toFixed(2)} $ (${budget.percentWeek} %)` : 'aucun plafond hebdomadaire'}</p>
            </div>
            <div className="rounded-xl border border-line bg-panel-2 p-3">
              <p className="text-xs text-ink-dim">Mois {budget.monthKey}</p>
              <p className="mt-1 font-mono text-lg font-semibold text-neon">{budget.monthUsd.toFixed(4)} $</p>
              <p className="text-xs text-ink-dim">{budget.monthlyLimitUsd > 0 ? `sur ${budget.monthlyLimitUsd.toFixed(2)} $ (${budget.percentMonth} %)` : 'aucun plafond mensuel'}</p>
            </div>
          </div>
        </section>
      )}

      <section className="rounded-2xl border border-line bg-panel p-5">
        <div className="mb-2 flex items-center justify-between gap-2">
          <h2 className="flex items-center gap-2 text-sm font-semibold">
            <RefreshCw className="h-4 w-4 text-neon" aria-hidden="true" /> Exécutions, reprises après interruption
          </h2>
          <button type="button" onClick={() => void refreshRuns()} className="rounded-lg border border-line px-2.5 py-1.5 text-xs text-ink-dim transition hover:text-ink">
            Actualiser
          </button>
        </div>
        {runs.length === 0 ? (
          <p className="text-sm text-ink-dim">Aucune exécution enregistrée.</p>
        ) : (
          <ul className="space-y-2">
            {runs.map((run) => (
              <li key={run.runId} className="rounded-xl border border-line bg-panel-2 p-3">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold">{run.prompt.slice(0, 120) || '(sans texte)'}</p>
                    {autoCommandsOf(run.autoCommands).length > 0 && (
                      <p className="mt-1 flex flex-wrap items-center gap-1 text-[11px]">
                        <AutoCommandBadges rows={run.autoCommands} />
                      </p>
                    )}
                    <p className="mt-0.5 font-mono text-[11px] text-ink-dim">
                      {formatDate(run.updatedAt)} · {run.statusLabel} · {run.steps} étape(s) · {run.tokens} jeton(s) · {run.model || 'modèle ?'}
                      {run.kind === 'autonomy' ? ' · autonome' : ''}
                    </p>
                    {run.reply && <p className="mt-1 whitespace-pre-wrap text-xs text-ink-dim">{run.reply.slice(0, 260)}</p>}
                    {run.error && <p className="mt-1 text-xs text-rose-200">{run.error}</p>}
                  </div>
                  {run.resumable && (
                    <button
                      type="button"
                      onClick={() => void resumeHistory(run.runId)}
                      disabled={busy}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-neon/40 px-2.5 py-1.5 text-xs font-semibold text-neon transition hover:bg-neon/10 disabled:opacity-50"
                    >
                      <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" /> Reprendre
                    </button>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
