import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  Box,
  CheckCircle2,
  Clock,
  Dna,
  History,
  LoaderCircle,
  Play,
  Scale,
  Square,
  Star,
  Terminal,
  Trophy,
  TriangleAlert,
  Users,
} from 'lucide-react';
import GeometricMetrics from '../components/GeometricMetrics';
import { useToast } from '../components/toast-context';
import {
  CAT_COLORS,
  CAT_LABELS,
  formatDate,
  formatDuration,
  SCORE_SOURCE_LABELS,
  truncate,
} from '../lib/constants';
import { api, errorMessage } from '../lib/ipc';
import { newId } from '../lib/id';
import { scrollToEnd } from '../lib/scroll';
import type { LiveAnswer, ModelResult, RunResult, TaskRow } from '../lib/types';

const EXAMPLES = [
  'Écris une fonction Python qui détecte les cycles dans un graphe orienté',
  "Compare les architectures Transformer et Mamba pour l'inférence",
  'Rédige un plan de lancement pour une application de méditation',
  "Quelle stratégie d'allocation pour un portefeuille volatil ?",
  'Modélise un cube 20 × 20 × 20 mm avec un trou central',
];

function CategoryChip({ category }: { category: string }) {
  const color = CAT_COLORS[category] ?? CAT_COLORS.general;
  return (
    <span
      className="rounded-md px-2.5 py-0.5 font-mono text-xs"
      style={{
        color,
        backgroundColor: `${color}1a`,
        border: `1px solid ${color}4d`,
      }}
    >
      {CAT_LABELS[category] ?? category}
    </span>
  );
}

export default function Console() {
  const { push } = useToast();
  const [prompt, setPrompt] = useState('');
  const [running, setRunning] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [result, setResult] = useState<RunResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [tasks, setTasks] = useState<TaskRow[]>([]);
  const [activeModels, setActiveModels] = useState(0);
  const [parallel, setParallel] = useState(4);
  const [scultaEnabled, setScultaEnabled] = useState(false);
  const [scultaUnit, setScultaUnit] = useState('mm');
  const [comparison3d, setComparison3d] = useState(false);
  const [live, setLive] = useState<LiveAnswer[]>([]);
  const [stopping, setStopping] = useState(false);
  const [announce, setAnnounce] = useState('');
  const runRef = useRef<string | null>(null);

  useEffect(() => {
    let alive = true;
    const load = async () => {
      try {
        const [list, stats] = await Promise.all([api.tasks.list(), api.stats.get()]);
        if (!alive) return;
        setTasks(list);
        setActiveModels(stats.models.filter((m) => m.status === 'active').length);
        setParallel(stats.settings.maxParallel);
        setScultaEnabled(stats.settings.scultaEnabled === true);
        setScultaUnit(stats.settings.scultaUnit || 'mm');
      } catch (err) {
        if (alive) setError(errorMessage(err));
      }
    };
    void load();
    return () => {
      alive = false;
    };
  }, []);

  useEffect(() => {
    if (!running) return;
    const started = Date.now();
    const id = window.setInterval(() => setElapsed(Date.now() - started), 200);
    return () => window.clearInterval(id);
  }, [running]);

  useEffect(() => {
    return api.stream.onDelta((delta) => {
      if (delta.runId !== runRef.current) return;
      setLive((current) => {
        const index = current.findIndex((item) => item.model_id === delta.model_id);
        if (index === -1) {
          return [
            ...current,
            {
              model_id: delta.model_id,
              name: delta.name,
              color: delta.color,
              text: delta.delta,
            },
          ];
        }
        const next = [...current];
        next[index] = { ...next[index], text: next[index].text + delta.delta };
        return next;
      });
    });
  }, []);

  const run = async () => {
    const text = prompt.trim();
    if (!text || running) return;
    const runId = newId();
    runRef.current = runId;
    setError(null);
    setElapsed(0);
    setLive([]);
    setRunning(true);
    setAnnounce(`Interrogation de ${batchSize} modèle(s) en cours.`);
    try {
      const data = await api.tasks.run(text, runId, { comparison3d: comparison3d && scultaEnabled });
      setResult(data);
      setLive([]);
      setAnnounce(
        data.stopped ? 'Tâche arrêtée.' : `Tâche terminée. Réponse retenue : ${data.task.best_model}.`,
      );
      const list = await api.tasks.list();
      setTasks(list);
      window.dispatchEvent(new Event('nexus:refresh'));
    } catch (err) {
      const message = errorMessage(err);
      setError(message);
      setAnnounce('');
      push(message, 'error');
    } finally {
      runRef.current = null;
      setRunning(false);
    }
  };

  const stop = async () => {
    const id = runRef.current;
    if (!id) return;
    setStopping(true);
    setAnnounce('Arrêt demandé.');
    try {
      await api.run.cancel(id);
    } catch (err) {
      push(errorMessage(err), 'error');
    } finally {
      setStopping(false);
    }
  };

  const selectTask = (task: TaskRow) => {
    setResult({
      task,
      results: task.scores,
      category: task.category,
      ranking_note: '',
      stopped: task.status === 'stopped',
    });
  };

  const shown = result?.results ?? [];
  const answered = shown.filter((row) => !row.failed).length;
  const comparisonLimit = Math.min(activeModels, Math.max(2, parallel));
  const batchSize = comparison3d && scultaEnabled
    ? Math.max(1, comparisonLimit)
    : Math.max(1, Math.min(activeModels, parallel));

  return (
    <div className="space-y-6">
      <p role="status" className="sr-only">
        {announce}
      </p>
      <section className="rounded-2xl border border-line bg-panel p-5 sm:p-6">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-lg font-semibold">Nouvelle tâche</h2>
          <span className="font-mono text-xs text-ink-dim">
            {activeModels} modèle(s) actif(s)
          </span>
        </div>
        <label htmlFor="prompt" className="sr-only">
          Demande à envoyer aux modèles
        </label>
        <textarea
          id="prompt"
          value={prompt}
          onChange={(event) => setPrompt(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Enter' && (event.metaKey || event.ctrlKey)) void run();
          }}
          rows={3}
          placeholder="Décrivez la tâche… (Ctrl+Entrée pour lancer)"
          className="w-full resize-none rounded-xl border border-line bg-panel-2 p-4 text-sm transition focus:border-neon/60"
        />
        <div className="mt-3 flex flex-wrap items-center gap-2 rounded-xl border border-line bg-panel-2 px-3 py-2">
          <button
            type="button"
            role="switch"
            aria-checked={comparison3d}
            aria-label="Comparaison 3D Sculta"
            disabled={!scultaEnabled || running}
            onClick={() => setComparison3d((value) => !value)}
            title={
              scultaEnabled
                ? `Jusqu’à ${comparisonLimit} modèle(s) actif(s) interrogé(s) (limite maxParallel, au moins 2 si disponibles)`
                : 'Activez « CAO 3D avec Sculta » dans Paramètres'
            }
            className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition disabled:cursor-not-allowed disabled:opacity-40 ${
              comparison3d
                ? 'border-neon/60 bg-neon/10 text-neon'
                : 'border-line bg-panel text-ink-dim hover:text-ink'
            }`}
          >
            <Box className="h-3.5 w-3.5" aria-hidden="true" /> Comparaison 3D Sculta
            <span className="ml-1 font-mono text-[10px] uppercase tracking-wider">
              {comparison3d ? `activée · ${comparisonLimit} interrogé(s)` : 'désactivée'}
            </span>
          </button>
          <p className="text-[11px] text-ink-dim" data-comparison-limit={comparisonLimit}>
            {comparisonLimit} modèle(s) actif(s) interrogé(s) sur {activeModels} (limite : maxParallel,
            au moins 2 si disponibles) ; chacun produit un script Sculta-Pipe mesuré par Sculta
            (étanchéité, dimensions, défauts).
          </p>
          {!scultaEnabled && (
            <Link to="/parametres" className="ml-auto text-[11px] font-semibold text-neon underline decoration-neon/40 underline-offset-2">
              Activer Sculta dans Paramètres
            </Link>
          )}
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-2">
          {EXAMPLES.map((example) => (
            <button
              key={example}
              type="button"
              onClick={() => setPrompt(example)}
              className="rounded-lg border border-line bg-panel-2 px-3 py-1 text-xs text-ink-dim transition hover:border-neon/40 hover:text-ink"
            >
              {truncate(example, 46)}
            </button>
          ))}
          {running ? (
            <button
              type="button"
              onClick={() => void stop()}
              disabled={stopping}
              className="ml-auto inline-flex items-center gap-2 rounded-xl border border-rose-500/40 bg-rose-500/10 px-5 py-2.5 text-sm font-semibold text-rose-200 transition hover:bg-rose-500/20 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {stopping ? (
                <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" />
              ) : (
                <Square className="h-4 w-4" aria-hidden="true" />
              )}
              {stopping ? 'Arrêt…' : 'Arrêter'}
            </button>
          ) : (
            <button
              type="button"
              onClick={() => void run()}
              disabled={!prompt.trim()}
              className="ml-auto inline-flex items-center gap-2 rounded-xl bg-neon px-5 py-2.5 text-sm font-semibold text-void transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-40"
            >
              <Play className="h-4 w-4" aria-hidden="true" />
              Exécuter
            </button>
          )}
        </div>
        {error && (
          <p
            role="alert"
            className="mt-3 flex items-start gap-2 rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-sm text-rose-200"
          >
            <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" /> {error}
          </p>
        )}
      </section>

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          {running && (
            <section className="rounded-2xl border border-line bg-panel p-5" aria-busy="true">
              <div className="flex items-center gap-3">
                <LoaderCircle className="h-5 w-5 animate-spin text-neon" aria-hidden="true" />
                <div className="min-w-0">
                  <p className="text-sm font-semibold">
                    Interrogation de {batchSize} modèle(s)
                  </p>
                  <p className="text-xs text-ink-dim">
                    {(elapsed / 1000).toFixed(1)} s · le texte arrive au fur et à mesure
                  </p>
                </div>
                <span className="ml-auto font-mono text-xs text-ink-dim">
                  <Users className="mr-1 inline h-3.5 w-3.5" aria-hidden="true" />
                  parallèle
                </span>
              </div>
              <div className="mt-4 space-y-2">
                {live.length === 0 ? (
                  <p className="text-xs text-ink-dim">En attente des premiers mots…</p>
                ) : (
                  live.map((answer) => (
                    <article
                      key={answer.model_id}
                      className="rounded-xl border border-line bg-panel-2 p-3"
                    >
                      <div className="mb-1.5 flex items-center gap-2">
                        <span
                          className="h-2 w-2 shrink-0 rounded-full"
                          style={{ backgroundColor: answer.color }}
                          aria-hidden="true"
                        />
                        <span className="text-xs font-semibold">{answer.name}</span>
                        <span className="ml-auto font-mono text-[11px] text-ink-dim">
                          en cours
                        </span>
                      </div>
                      <p ref={scrollToEnd} className="stream-text">
                        {answer.text}
                      </p>
                    </article>
                  ))
                )}
              </div>
            </section>
          )}

          {result && !running && (
            <div className="space-y-4">
              {result.stopped ? (
                <section className="rounded-2xl border border-amber-400/30 bg-amber-400/10 p-5 sm:p-6">
                  <p className="flex items-center gap-2 text-sm font-semibold text-amber-100">
                    <TriangleAlert className="h-4 w-4" aria-hidden="true" /> Tâche arrêtée
                  </p>
                  <p className="mt-1 text-xs text-amber-100/80">
                    {answered > 0
                      ? 'Les réponses reçues restent visibles. Le juge n’a pas classé ce run : les scores sont locaux.'
                      : 'Le texte déjà reçu reste visible dans chaque carte ci-dessous.'}
                  </p>
                </section>
              ) : (
              <section className="rounded-2xl border border-line bg-panel p-5 sm:p-6">
                <div className="mb-4 flex flex-wrap items-center gap-2">
                  <h3 className="text-lg font-semibold">Réponse retenue</h3>
                  {result.task.comparison_mode === '3d' && (
                    <span className="inline-flex items-center gap-1 rounded-md border border-neon/40 bg-neon/10 px-2 py-0.5 font-mono text-[11px] text-neon" data-comparison3d="true">
                      <Box className="h-3 w-3" aria-hidden="true" /> Comparaison 3D Sculta
                    </span>
                  )}
                  <CategoryChip category={result.category} />
                  {result.task.comparison_mode === '3d' && result.task.target_dimensions?.length === 3 && (
                    <span className="font-mono text-[11px] text-ink-dim">
                      Cible : {result.task.target_dimensions.join(' × ')} {scultaUnit}
                    </span>
                  )}
                  <span className="ml-auto flex flex-wrap items-center gap-3 font-mono text-xs text-ink-dim">
                    <span className="inline-flex items-center gap-1">
                      <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                      {formatDuration(result.task.duration_ms)}
                    </span>
                    <span>GÉN {result.task.generation}</span>
                  </span>
                </div>
                <div className="max-h-[26rem] overflow-y-auto whitespace-pre-wrap rounded-xl border-l-2 border-neon bg-panel-2 p-4 text-sm leading-relaxed">
                  {result.task.consensus_response}
                </div>
                <div className="mt-3 flex flex-wrap items-center gap-2 font-mono text-xs text-ink-dim">
                  <Trophy className="h-3.5 w-3.5 text-neon-lime" aria-hidden="true" />
                  <span className="text-ink">{result.task.best_model}</span>
                  <span>sur {answered} réponse(s)</span>
                  <span className="ml-auto inline-flex items-center gap-1.5 rounded-md border border-line px-2.5 py-0.5">
                    <Scale className="h-3 w-3" aria-hidden="true" />
                    {result.task.score_source === 'geometrique'
                      ? SCORE_SOURCE_LABELS.geometrique
                      : result.task.judge_model
                        ? `juge : ${result.task.judge_model}`
                        : SCORE_SOURCE_LABELS.heuristique}
                  </span>
                </div>
              </section>
              )}

              <div className="grid gap-4 sm:grid-cols-2">
                {shown.map((row: ModelResult) => {
                  const failed = Boolean(row.failed);
                  return (
                    <article
                      key={row.model_id}
                      className={`rounded-2xl border p-4 ${
                        failed
                          ? 'border-rose-500/40 bg-rose-500/[0.05]'
                          : row.chosen
                            ? 'border-neon/50 bg-neon/[0.04]'
                            : 'border-line bg-panel'
                      }`}
                    >
                      <div className="mb-2 flex flex-wrap items-center gap-2">
                        <span
                          className="h-2.5 w-2.5 rounded-full"
                          style={{ backgroundColor: row.color }}
                          aria-hidden="true"
                        />
                        <span className="text-sm font-semibold">{row.name}</span>
                        {failed ? (
                          <span className="inline-flex items-center gap-1 rounded-md bg-rose-500/15 px-2 py-0.5 font-mono text-[11px] uppercase text-rose-200">
                            <TriangleAlert className="h-3 w-3" aria-hidden="true" /> échec
                          </span>
                        ) : (
                          row.chosen && (
                            <span className="inline-flex items-center gap-1 rounded-md bg-neon-lime/15 px-2 py-0.5 font-mono text-[11px] uppercase text-neon-lime">
                              <Trophy className="h-3 w-3" aria-hidden="true" /> retenue
                            </span>
                          )
                        )}
                        <span
                          className="ml-auto font-mono text-xs"
                          style={{ color: failed ? '#fb7185' : row.color }}
                        >
                          {failed ? '-' : `${(row.score * 100).toFixed(0)} / 100`}
                        </span>
                      </div>
                      <div className="mb-2 flex items-center justify-between font-mono text-[11px] text-ink-dim">
                        <span className="truncate">{row.provider}</span>
                        {!failed && (
                          <span>
                            {formatDuration(row.latency_ms)} · {row.tokens} tok
                          </span>
                        )}
                      </div>
                      {!failed && (
                        <div className="mb-3 h-1.5 overflow-hidden rounded-full bg-panel-2">
                          <div
                            className="h-full rounded-full"
                            style={{
                              width: `${Math.round(row.score * 100)}%`,
                              background: row.color,
                            }}
                          />
                        </div>
                      )}
                      {!failed && row.geometric && (
                        <div className="mb-3">
                          <GeometricMetrics geometric={row.geometric} />
                        </div>
                      )}
                      {failed ? (
                        <div className="space-y-2">
                          {row.output && (
                            <div>
                              <p className="mb-1 font-mono text-[11px] uppercase tracking-wider text-ink-dim">
                                Texte reçu avant l'échec
                              </p>
                              <p className="max-h-56 overflow-y-auto whitespace-pre-wrap rounded-lg border border-line bg-panel-2 px-2.5 py-2 text-xs leading-relaxed text-ink-dim">
                                {row.output}
                              </p>
                            </div>
                          )}
                          <p className="whitespace-pre-wrap rounded-lg border border-rose-500/30 bg-rose-500/10 px-2.5 py-2 text-xs leading-relaxed text-rose-200">
                            {row.error}
                          </p>
                        </div>
                      ) : (
                        <details>
                          <summary className="cursor-pointer text-xs font-semibold text-ink-dim hover:text-ink">
                            Voir la réponse
                          </summary>
                          <p className="mt-2 max-h-56 overflow-y-auto whitespace-pre-wrap text-xs leading-relaxed text-ink-dim">
                            {row.output}
                          </p>
                        </details>
                      )}
                    </article>
                  );
                })}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-line bg-panel px-5 py-4">
                <p className="text-sm text-ink-dim">
                  {result.stopped
                    ? 'Tâche arrêtée : les scores ne sont pas enregistrés.'
                    : 'Les scores sont enregistrés. Un cycle peut ajuster les poids et les températures.'}
                </p>
                <Link
                  to="/evolution"
                  className="inline-flex items-center gap-2 rounded-xl bg-neon px-4 py-2.5 text-sm font-semibold text-void transition hover:brightness-110"
                >
                  <Dna className="h-4 w-4" aria-hidden="true" /> Optimiser
                </Link>
              </div>
            </div>
          )}

          {!running && !result && (
            <section className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-line bg-panel/50 px-6 py-14 text-center">
              <Terminal className="mb-4 h-10 w-10 text-neon/60" aria-hidden="true" />
              <p className="font-semibold">Prêt pour une tâche</p>
              <p className="mt-1 max-w-sm text-sm text-ink-dim">
                L'agent envoie votre demande à plusieurs modèles en parallèle, puis retient la
                meilleure réponse.
              </p>
              {activeModels === 0 && (
                <Link
                  to="/modeles"
                  className="mt-4 inline-flex items-center gap-2 rounded-lg border border-line px-3 py-2 text-sm text-ink"
                >
                  Ajouter un modèle <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Link>
              )}
            </section>
          )}
        </div>

        <aside className="h-fit rounded-2xl border border-line bg-panel p-5">
          <h3 className="mb-4 flex items-center gap-2 text-xs font-semibold uppercase tracking-widest text-ink-dim">
            <History className="h-4 w-4" aria-hidden="true" /> Tâches récentes
          </h3>
          {tasks.length === 0 ? (
            <p className="text-sm text-ink-dim">Aucune tâche enregistrée.</p>
          ) : (
            <ul className="space-y-2">
              {tasks.slice(0, 8).map((task) => (
                <li key={task.id}>
                  <button
                    type="button"
                    onClick={() => selectTask(task)}
                    className="w-full rounded-xl border border-line bg-panel-2 p-3 text-left transition hover:border-neon/40"
                  >
                    <p className="line-clamp-2 text-sm">{task.prompt}</p>
                    <div className="mt-2 flex flex-wrap items-center gap-2 font-mono text-[11px] text-ink-dim">
                      <CategoryChip category={task.category} />
                      {task.comparison_mode === '3d' && (
                        <span className="rounded bg-neon/10 px-1.5 py-0.5 text-neon">3D Sculta</span>
                      )}
                      {task.status === 'stopped' ? (
                        <span className="shrink-0 text-amber-300">Arrêtée</span>
                      ) : (
                        <span className="inline-flex min-w-0 items-center gap-1 truncate">
                          <Star className="h-3 w-3 shrink-0 text-neon-lime" aria-hidden="true" />
                          {task.best_model}
                        </span>
                      )}
                      <span className="ml-auto shrink-0">{formatDate(task.created_at)}</span>
                    </div>
                  </button>
                </li>
              ))}
            </ul>
          )}
          {tasks.length > 0 && (
            <p className="mt-3 flex items-center gap-1.5 text-[11px] text-ink-dim">
              <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
              Cliquez une tâche pour revoir le détail.
            </p>
          )}
        </aside>
      </div>
    </div>
  );
}
