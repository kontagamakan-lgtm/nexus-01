import { useCallback, useEffect, useState } from 'react';
import { Activity, Bell, FileClock, Gauge, ListTree, Play, RefreshCw, ShieldCheck } from 'lucide-react';
import { useToast } from '../toast-context';
import { api, errorMessage } from '../../lib/ipc';
import { formatDate, formatDuration } from '../../lib/constants';
import type {
  AuditEvent,
  MetricRecord,
  MetricsPayload,
  NotificationItem,
  TraceDetail,
  TraceSummary,
} from '../../lib/types';

interface ReplayResult {
  runId: string;
  task: string;
  status: string;
  events: { type: string; [key: string]: unknown }[];
  replayed: { tool: string; ok: boolean; observation?: unknown; error?: string }[];
  skipped: { tool: string; reason: string }[];
}

function summaryOf(text: unknown, max = 200): string {
  return String(text ?? '').replace(/\s+/g, ' ').slice(0, max);
}

export default function TracesPanel() {
  const { push } = useToast();
  const [list, setList] = useState<TraceSummary[]>([]);
  const [selected, setSelected] = useState<TraceDetail | null>(null);
  const [replay, setReplay] = useState<ReplayResult | null>(null);
  const [audit, setAudit] = useState<AuditEvent[]>([]);
  const [verify, setVerify] = useState<{ audit: { ok: boolean; entries: number; problem: string }; chain: { ok: boolean; entries: number; problem: string } } | null>(null);
  const [metrics, setMetrics] = useState<MetricsPayload | null>(null);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [loadError, setLoadError] = useState(false);
  const [busy, setBusy] = useState('');

  const refresh = useCallback(async () => {
    try {
      const [nextList, nextAudit, nextMetrics, nextNotifications] = await Promise.all([
        api.traces.list(),
        api.traces.audit(),
        api.traces.metrics(),
        api.notifications.list(),
      ]);
      setList(nextList);
      setAudit(nextAudit);
      setMetrics(nextMetrics);
      setNotifications(nextNotifications);
      setLoaded(true);
      setLoadError(false);
    } catch (err) {
      setLoadError(true);
      push(errorMessage(err), 'error');
    }
  }, [push]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void refresh();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [refresh]);

  const openTrace = async (runId: string) => {
    setBusy(`get-${runId}`);
    setReplay(null);
    try {
      setSelected(await api.traces.get(runId));
    } catch (err) {
      push(errorMessage(err), 'error');
    } finally {
      setBusy('');
    }
  };

  const runReplay = async (runId: string, execute: boolean) => {
    setBusy(`replay-${runId}`);
    try {
      const result = await api.traces.replay(runId, execute);
      setReplay(result);
      push(
        execute
          ? `Rejeu : ${result.replayed.length} lecture(s) rejouée(s), ${result.skipped.length} action(s) ignorée(s).`
          : `Timeline reconstruite : ${result.events.length} événement(s).`,
        'success',
      );
    } catch (err) {
      push(errorMessage(err), 'error');
    } finally {
      setBusy('');
    }
  };

  const checkIntegrity = async () => {
    setBusy('verify');
    try {
      const result = await api.traces.verify();
      setVerify(result);
      push(
        result.audit.ok && result.chain.ok ? 'Audit et chaîne des traces intègres.' : 'Anomalie détectée dans les journaux.',
        result.audit.ok && result.chain.ok ? 'success' : 'error',
      );
    } catch (err) {
      push(errorMessage(err), 'error');
    } finally {
      setBusy('');
    }
  };

  const recentMetrics: MetricRecord[] = metrics?.records || [];

  return (
    <div className="space-y-6">
      <section className="rounded-2xl border border-line bg-panel p-5">
        <div className="mb-1 flex flex-wrap items-center justify-between gap-2">
          <h2 className="flex items-center gap-2 text-sm font-semibold">
            <FileClock className="h-4 w-4 text-neon" aria-hidden="true" /> Traces, audit et rejeu
          </h2>
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={() => void refresh()} className="inline-flex items-center gap-1.5 rounded-lg border border-line px-2.5 py-1.5 text-xs text-ink-dim transition hover:text-ink">
              <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" /> Actualiser
            </button>
            <button type="button" onClick={() => void checkIntegrity()} disabled={busy === 'verify'} className="inline-flex items-center gap-1.5 rounded-lg border border-neon-lime/40 px-2.5 py-1.5 text-xs font-semibold text-neon-lime transition hover:bg-neon-lime/10 disabled:opacity-40">
              {busy === 'verify' ? <RefreshCw className="h-3.5 w-3.5 animate-spin" aria-hidden="true" /> : <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />}
              Vérifier audit et chaîne
            </button>
          </div>
        </div>
        <p className="mb-3 text-sm text-ink-dim">
          Chaque exécution laisse une trace JSONL sans secrets. Le rejeu ne relance que les outils
          de lecture autorisés et rejouables, jamais les écritures ni le shell. L’audit est une
          chaîne scellée par empreintes SHA-256.
        </p>
        {verify && (
          <p className={`mb-3 rounded-lg border px-3 py-2 font-mono text-xs ${verify.audit.ok && verify.chain.ok ? 'border-neon-lime/30 bg-neon-lime/5 text-neon-lime' : 'border-rose-500/30 bg-rose-500/10 text-rose-200'}`}>
            Audit : {verify.audit.ok ? 'intègre' : 'modifié'} ({verify.audit.entries} entrées) · Chaîne des traces : {verify.chain.ok ? 'intègre' : 'modifiée'} ({verify.chain.entries} scellés)
            {verify.audit.problem ? ` · ${verify.audit.problem}` : ''}
            {verify.chain.problem ? ` · ${verify.chain.problem}` : ''}
          </p>
        )}
        {!loaded ? (
          <p className="text-sm text-ink-dim">{loadError ? 'Traces indisponibles.' : 'Chargement des traces…'}</p>
        ) : list.length === 0 ? (
          <p className="text-sm text-ink-dim">Aucune trace enregistrée.</p>
        ) : (
          <ul className="max-h-72 space-y-2 overflow-auto">
            {list.map((trace) => (
              <li key={trace.id} className="flex flex-wrap items-start justify-between gap-2 rounded-xl border border-line bg-panel-2 p-3">
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold">{trace.task.slice(0, 120) || '(sans texte)'}</p>
                  <p className="font-mono text-[11px] text-ink-dim">
                    {formatDate(trace.startedAt)} · {trace.kind} · {trace.status} · {trace.toolCalls} outil(s) · {trace.model || 'modèle ?'}
                  </p>
                  {trace.result && <p className="mt-1 text-xs text-ink-dim">{summaryOf(trace.result, 180)}</p>}
                </div>
                <div className="flex flex-wrap gap-2">
                  <button type="button" onClick={() => void openTrace(trace.id)} disabled={busy === `get-${trace.id}`} className="rounded-lg border border-line px-2.5 py-1.5 text-xs text-ink transition hover:bg-panel disabled:opacity-40">
                    Voir
                  </button>
                  <button type="button" onClick={() => void runReplay(trace.id, false)} disabled={busy === `replay-${trace.id}`} className="inline-flex items-center gap-1 rounded-lg border border-line px-2.5 py-1.5 text-xs text-ink transition hover:bg-panel disabled:opacity-40">
                    <ListTree className="h-3.5 w-3.5" aria-hidden="true" /> Timeline
                  </button>
                  <button type="button" onClick={() => void runReplay(trace.id, true)} disabled={busy === `replay-${trace.id}`} className="inline-flex items-center gap-1 rounded-lg border border-neon/40 px-2.5 py-1.5 text-xs text-neon transition hover:bg-neon/10 disabled:opacity-40">
                    <Play className="h-3.5 w-3.5" aria-hidden="true" /> Rejouer lectures
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      {selected && (
        <section className="rounded-2xl border border-line bg-panel p-5">
          <h2 className="mb-2 text-sm font-semibold">Trace {selected.id}</h2>
          <p className="mb-2 text-xs text-ink-dim">{selected.task}</p>
          {selected.timings && (
            <div className="mb-2 flex flex-wrap gap-1.5" aria-label="Chronométrage multi-phases">
              {([
                ['requête', selected.timings.phases.request_ms],
                ['transport', selected.timings.phases.transport_ms],
                ['premier jeton', selected.timings.phases.first_token_ms],
                ['outil', selected.timings.phases.tool_ms],
                ['réponse outil', selected.timings.phases.tool_response_ms],
                ['retour utilisateur', selected.timings.phases.user_return_ms],
                ['total', selected.timings.phases.total_ms],
              ] as const).map(([label, value]) => (
                <span key={label} className="rounded-lg border border-line bg-panel-2 px-2 py-1 font-mono text-[11px] text-ink-dim">
                  {label} <span className="text-ink">{Math.round(Number(value) || 0)} ms</span>
                </span>
              ))}
            </div>
          )}
          <pre className="max-h-80 overflow-auto whitespace-pre-wrap break-words rounded-xl bg-panel-2 p-3 font-mono text-[11px] text-ink">
            {selected.events
              .map((event) => {
                const detail =
                  event.type === 'assistant_message' || event.type === 'final' || event.type === 'error'
                    ? summaryOf(event.content ?? event.message, 500)
                    : event.type === 'tool_call'
                      ? `${String(event.tool || '')} ${JSON.stringify(event.arguments || {})}`
                      : event.type === 'tool_result'
                        ? `${String(event.tool || '')} ${event.ok ? 'OK' : 'échec'} ${summaryOf(event.summary, 240)}`
                        : JSON.stringify(event).slice(0, 300);
                return `#${event.seq} ${event.ts} [${event.type}] ${detail}`;
              })
              .join('\n')}
          </pre>
          {selected.result && <p className="mt-2 whitespace-pre-wrap text-sm text-ink">{selected.result}</p>}
        </section>
      )}

      {replay && (
        <section className="rounded-2xl border border-neon/30 bg-panel p-5">
          <h2 className="mb-2 text-sm font-semibold text-neon">Rejeu de {replay.runId}</h2>
          <p className="mb-2 font-mono text-xs text-ink-dim">
            {replay.events.length} événement(s) · {replay.replayed.length} lecture(s) rejouée(s) · {replay.skipped.length} action(s) ignorée(s)
          </p>
          {replay.replayed.map((row, index) => (
            <p key={`r-${index}`} className="mb-1 font-mono text-xs text-ink">
              {row.ok ? 'OK' : 'ÉCHEC'} {row.tool} : {summaryOf(row.ok ? JSON.stringify(row.observation) : row.error, 240)}
            </p>
          ))}
          {replay.skipped.map((row, index) => (
            <p key={`s-${index}`} className="mb-1 font-mono text-xs text-ink-dim">
              Ignoré {row.tool} : {row.reason}
            </p>
          ))}
        </section>
      )}

      {metrics && (
        <section className="rounded-2xl border border-line bg-panel p-5">
          <h2 className="mb-2 flex items-center gap-2 text-sm font-semibold">
            <Gauge className="h-4 w-4 text-neon" aria-hidden="true" /> Métriques par tâche
          </h2>
          <div className="mb-3 grid gap-2 sm:grid-cols-4">
            <div className="rounded-xl border border-line bg-panel-2 p-3">
              <p className="text-[11px] text-ink-dim">Exécutions</p>
              <p className="font-mono text-lg font-semibold text-ink">{metrics.summary.total}</p>
            </div>
            <div className="rounded-xl border border-line bg-panel-2 p-3">
              <p className="text-[11px] text-ink-dim">Taux d’échec</p>
              <p className="font-mono text-lg font-semibold text-ink">{Math.round(metrics.summary.failureRate * 100)} %</p>
            </div>
            <div className="rounded-xl border border-line bg-panel-2 p-3">
              <p className="text-[11px] text-ink-dim">Durée moyenne</p>
              <p className="font-mono text-lg font-semibold text-ink">{formatDuration(metrics.summary.avg_duration_ms)}</p>
            </div>
            <div className="rounded-xl border border-line bg-panel-2 p-3">
              <p className="text-[11px] text-ink-dim">Outils appelés</p>
              <p className="font-mono text-lg font-semibold text-ink">{metrics.summary.tool_calls}</p>
            </div>
          </div>
          {metrics.anomalies.length > 0 && (
            <ul className="mb-3 space-y-1">
              {metrics.anomalies.map((alert, index) => (
                <li key={index} className="rounded-lg border border-amber-400/30 bg-amber-400/10 px-3 py-2 text-xs text-amber-100">
                  {alert.message}
                </li>
              ))}
            </ul>
          )}
          {recentMetrics.length === 0 ? (
            <p className="text-sm text-ink-dim">Aucune métrique enregistrée.</p>
          ) : (
            <ul className="max-h-56 space-y-1 overflow-auto font-mono text-[11px]">
              {recentMetrics.map((row) => (
                <li key={row.id} className="rounded-lg bg-panel-2 px-2.5 py-1.5 text-ink-dim">
                  <span className="text-ink">{row.kind}</span> · {row.status} · {formatDate(row.created_at)} · {formatDuration(row.duration_ms)} · {row.tokens} jeton(s) · {row.calls} appel(s) · {row.tool_calls} outil(s) · repli {row.context_folds} · {row.model || 'modèle ?'}
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      <section className="rounded-2xl border border-line bg-panel p-5">
        <h2 className="mb-2 flex items-center gap-2 text-sm font-semibold">
          <Activity className="h-4 w-4 text-neon" aria-hidden="true" /> Audit récent
        </h2>
        {!loaded ? (
          <p className="text-sm text-ink-dim">{loadError ? 'Audit indisponible.' : 'Chargement de l’audit…'}</p>
        ) : audit.length === 0 ? (
          <p className="text-sm text-ink-dim">Aucun événement d’audit.</p>
        ) : (
          <ul className="max-h-56 space-y-1 overflow-auto font-mono text-[11px] text-ink-dim">
            {audit.slice(0, 60).map((event, index) => (
              <li key={`${event.ts}-${index}`}>
                {formatDate(event.ts)} · <span className="text-ink">{event.type}</span>
                {event.tool ? ` · ${event.tool}` : ''}
                {event.reason ? ` · ${event.reason}` : ''}
                {event.prompt ? ` · ${summaryOf(event.prompt, 100)}` : ''}
                {event.arguments ? ` · ${summaryOf(JSON.stringify(event.arguments), 120)}` : ''}
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="rounded-2xl border border-line bg-panel p-5">
        <h2 className="mb-2 flex items-center gap-2 text-sm font-semibold">
          <Bell className="h-4 w-4 text-neon" aria-hidden="true" /> Notifications
        </h2>
        {!loaded ? (
          <p className="text-sm text-ink-dim">{loadError ? 'Notifications indisponibles.' : 'Chargement des notifications…'}</p>
        ) : notifications.length === 0 ? (
          <p className="text-sm text-ink-dim">Aucune notification.</p>
        ) : (
          <ul className="max-h-48 space-y-1 overflow-auto text-xs">
            {notifications.map((item) => (
              <li key={item.id} className="rounded-lg bg-panel-2 px-2.5 py-1.5">
                <span className="font-mono text-[10px] text-ink-dim">{formatDate(item.createdAt)}</span> · <span className="font-semibold text-ink">{item.title}</span> · <span className="text-ink-dim">{summaryOf(item.body, 180)}</span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
