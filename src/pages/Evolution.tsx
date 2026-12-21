import { useCallback, useEffect, useState } from 'react';
import {
  Atom,
  Dna,
  FlaskConical,
  LoaderCircle,
  TrendingDown,
  TrendingUp,
  TriangleAlert,
} from 'lucide-react';
import EvolutionMap3D from '../components/EvolutionMap3D';
import FitnessChart from '../components/FitnessChart';
import { useToast } from '../components/toast-context';
import {
  formatDate,
  MUT_COLORS,
  SELECTION_LABELS,
} from '../lib/constants';
import { api, errorMessage } from '../lib/ipc';
import type { EventRow, StatsPayload } from '../lib/types';

export default function Evolution() {
  const { push } = useToast();
  const [stats, setStats] = useState<StatsPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [evolving, setEvolving] = useState(false);
  const [lastEvents, setLastEvents] = useState<EventRow[]>([]);
  const [error, setError] = useState<string | null>(null);

  const loadStats = useCallback(() => api.stats.get(), []);

  useEffect(() => {
    let alive = true;
    loadStats()
      .then((next) => {
        if (!alive) return;
        setStats(next);
        setError(null);
      })
      .catch((err: unknown) => {
        if (alive) setError(errorMessage(err));
      })
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [loadStats]);

  const evolve = async () => {
    if (evolving) return;
    setEvolving(true);
    setLastEvents([]);
    try {
      const result = await api.evolve.run();
      setLastEvents(result.events);
      setStats(await api.stats.get());
      setError(null);
      window.dispatchEvent(new Event('nexus:refresh'));
      push(`Cycle ${result.generation} terminé.`, 'success');
    } catch (err) {
      const message = errorMessage(err);
      setError(message);
      push(message, 'error');
    } finally {
      setEvolving(false);
    }
  };

  if (loading) {
    return (
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4" aria-hidden="true">
        {[0, 1, 2, 3].map((index) => (
          <div key={index} className="h-28 animate-pulse rounded-2xl border border-line bg-panel" />
        ))}
      </div>
    );
  }

  const state = stats?.state;
  const gens = stats?.generations ?? [];
  const genome = state?.genome;
  const trend =
    gens.length >= 2 ? gens[gens.length - 1].fitness - gens[gens.length - 2].fitness : null;
  const scored = (stats?.models ?? []).filter((model) => model.tasks_completed > 0);

  return (
    <div className="space-y-6">
      {error && (
        <p
          role="alert"
          className="flex items-start gap-2 rounded-lg border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-200"
        >
          <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" /> {error}
        </p>
      )}

      <section className="rounded-2xl border border-line bg-panel p-5 sm:p-6">
        <div className="flex flex-wrap items-end justify-between gap-x-10 gap-y-5">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-widest text-ink-dim">
              Fitness global
            </p>
            <p className="mt-1 flex items-baseline gap-1 font-mono text-5xl font-bold tabular-nums">
              {state ? state.fitness.toFixed(1) : '-'}
              <span className="text-xl font-semibold text-ink-dim">%</span>
            </p>
            <p className="mt-2 flex items-center gap-1.5 text-xs text-ink-dim">
              {trend === null ? (
                'premier cycle'
              ) : (
                <>
                  {trend >= 0 ? (
                    <TrendingUp className="h-3.5 w-3.5 text-neon-lime" aria-hidden="true" />
                  ) : (
                    <TrendingDown className="h-3.5 w-3.5 text-rose-400" aria-hidden="true" />
                  )}
                  <span className={trend >= 0 ? 'text-neon-lime' : 'text-rose-400'}>
                    {trend >= 0 ? '+' : ''}
                    {trend.toFixed(1)} pt au dernier cycle
                  </span>
                </>
              )}
            </p>
          </div>
          <dl className="grid grid-cols-2 gap-x-8 gap-y-3 text-xs sm:grid-cols-3">
            <div>
              <dt className="text-ink-dim">Génération</dt>
              <dd className="mt-0.5 font-mono text-sm font-semibold">
                {state ? `G${state.generation}` : '-'}
              </dd>
              <dd className="text-[11px] text-ink-dim">{gens.length} cycle(s)</dd>
            </div>
            <div>
              <dt className="text-ink-dim">Mutation</dt>
              <dd className="mt-0.5 font-mono text-sm font-semibold">
                {genome ? genome.mutation_rate.toFixed(2) : '-'}
              </dd>
              <dd className="text-[11px] text-ink-dim">
                croisement {genome ? genome.crossover_rate.toFixed(2) : '-'}
              </dd>
            </div>
            <div>
              <dt className="text-ink-dim">Sélection</dt>
              <dd className="mt-0.5 font-mono text-sm font-semibold">
                {genome ? (SELECTION_LABELS[genome.selection] ?? genome.selection) : '-'}
              </dd>
              <dd className="text-[11px] text-ink-dim">
                exploration {genome ? Number(genome.exploration).toFixed(2) : '-'}
              </dd>
            </div>
          </dl>
        </div>
      </section>

      <section className="rounded-2xl border border-line bg-panel p-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="flex items-center gap-2 text-base font-semibold">
              <FlaskConical className="h-5 w-5 text-neon" aria-hidden="true" /> Cycle
              d'optimisation
            </h2>
            <p className="mt-1 max-w-xl text-sm text-ink-dim">
              Un cycle calcule la fitness pondérée, ajuste des poids et des températures (utilisées
              même en mode expert), met en quarantaine un modèle faible et fait dériver le génome.
              Chaque changement est écrit dans les données.
            </p>
            {scored.length === 0 && (
              <p className="mt-2 text-xs text-amber-200">
                Aucun modèle n'a encore de score : lancez au moins une tâche dans la Console.
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={() => void evolve()}
            disabled={evolving || scored.length === 0}
            className="inline-flex shrink-0 items-center gap-2 rounded-xl bg-neon px-5 py-3 text-sm font-semibold text-void transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {evolving ? (
              <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" />
            ) : (
              <Dna className="h-4 w-4" aria-hidden="true" />
            )}
            {evolving ? 'Cycle en cours…' : 'Déclencher un cycle'}
          </button>
        </div>
        {lastEvents.length > 0 && (
          <ul className="mt-4 space-y-2" aria-live="polite">
            {lastEvents.map((event) => (
              <li
                key={event.id}
                className="flex items-start gap-2.5 rounded-lg border border-line bg-panel/80 px-3 py-2 text-xs"
              >
                <Dna
                  className="mt-0.5 h-3.5 w-3.5 shrink-0 text-neon"
                  aria-hidden="true"
                />
                <span
                  className="mt-0.5 shrink-0 rounded bg-panel-2 px-1.5 py-0.5 font-mono text-[11px] uppercase"
                  style={{ color: MUT_COLORS[event.type] ?? '#94a3b8' }}
                >
                  {event.type}
                </span>
                <span className="min-w-0 text-ink">{event.description}</span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-5">
        <section className="min-w-0 rounded-2xl border border-line bg-panel p-5 lg:col-span-3">
          <h2 className="mb-3 text-xs font-semibold uppercase tracking-widest text-ink-dim">
            Fitness par génération
          </h2>
          <FitnessChart data={gens} />
        </section>

        <section className="min-w-0 rounded-2xl border border-line bg-panel p-5 lg:col-span-2">
          <h2 className="mb-3 flex items-center gap-2 text-xs font-semibold uppercase tracking-widest text-ink-dim">
            <Atom className="h-4 w-4 text-neon" aria-hidden="true" /> Génome actuel
          </h2>
          {genome ? (
            <pre
              tabIndex={0}
              aria-label="Génome actuel au format JSON"
              className="overflow-x-auto rounded-xl bg-panel-2 p-4 font-mono text-xs leading-relaxed text-neon"
            >
              {JSON.stringify(genome, null, 2)}
            </pre>
          ) : (
            <p className="text-sm text-ink-dim">Génome non initialisé.</p>
          )}
          <p className="mt-3 text-xs leading-relaxed text-ink-dim">
            Le taux de mutation règle l'amplitude des ajustements. La sélection choisit les modèles
            à modifier. L'exploration déplace un modèle hors du choix habituel.
          </p>
        </section>
      </div>

      <EvolutionMap3D generations={gens} models={stats?.models ?? []} state={state ?? null} />

      <section>
        <h2 className="mb-3 text-xs font-semibold uppercase tracking-widest text-ink-dim">
          Historique des générations
        </h2>
        {gens.length === 0 ? (
          <p className="rounded-2xl border border-dashed border-line bg-panel/50 px-6 py-10 text-center text-sm text-ink-dim">
            Aucun cycle pour l'instant.
          </p>
        ) : (
          <div className="grid gap-4 md:grid-cols-2">
            {[...gens]
              .reverse()
              .slice(0, 8)
              .map((generation) => (
                <article
                  key={generation.id}
                  className="rounded-2xl border border-line bg-panel p-4"
                >
                  <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                    <span className="font-mono text-sm font-bold text-neon">
                      GÉNÉRATION {generation.generation}
                    </span>
                    <span className="font-mono text-[11px] text-ink-dim">
                      {formatDate(generation.created_at)} · pop. {generation.population}
                    </span>
                  </div>
                  <div className="mb-3 flex items-center gap-3">
                    <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-panel-2">
                      <div
                        className="h-full rounded-full bg-neon"
                        style={{ width: `${Math.min(100, Math.max(0, generation.fitness))}%` }}
                      />
                    </div>
                    <span className="font-mono text-xs text-neon-lime">
                      {generation.fitness.toFixed(1)} %
                    </span>
                  </div>
                  {generation.mutations.length === 0 ? (
                    <p className="text-xs text-ink-dim">Aucun changement.</p>
                  ) : (
                    <ul className="space-y-1.5">
                      {generation.mutations.map((mutation, index) => (
                        <li
                          key={`${generation.id}-${index}`}
                          className="flex items-start gap-2 text-xs text-ink-dim"
                        >
                          <span
                            className="mt-0.5 shrink-0 rounded bg-panel-2 px-1.5 py-0.5 font-mono text-[11px] uppercase"
                            style={{ color: MUT_COLORS[mutation.type] ?? '#94a3b8' }}
                          >
                            {mutation.type}
                          </span>
                          <span className="min-w-0">{mutation.detail}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                </article>
              ))}
          </div>
        )}
      </section>
    </div>
  );
}
