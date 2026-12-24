import { useEffect, useMemo, useRef, useState } from 'react';
import { CircleAlert, LoaderCircle } from 'lucide-react';
import { supportsWebGL2 } from '../lib/model-viewer';
import { buildEvolutionMapData } from '../lib/evolution-map';
import { createEvolutionMap } from './evolution-map/engine';
import type { AgentState, GenerationRow, ModelRow } from '../lib/types';

type MapStatus = 'idle' | 'loading' | 'ready' | 'error' | 'fallback';

export default function EvolutionMap3D({
  generations,
  models,
  state,
}: {
  generations: GenerationRow[];
  models: ModelRow[];
  state: AgentState | null;
}) {
  const [webglAvailable] = useState(() => supportsWebGL2());
  const [status, setStatus] = useState<MapStatus>('loading');
  const [error, setError] = useState('');
  const hostRef = useRef<HTMLDivElement>(null);
  const data = useMemo(
    () => buildEvolutionMapData(generations, models, state),
    [generations, models, state],
  );

  useEffect(() => {
    if (!webglAvailable || data.generations.length === 0) return;
    const host = hostRef.current;
    if (!host) return;
    let dispose: (() => void) | null = null;
    let cancelled = false;
    try {
      dispose = createEvolutionMap(host, data);
      queueMicrotask(() => {
        if (cancelled) return;
        setError('');
        setStatus('ready');
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Carte 3D indisponible.';
      queueMicrotask(() => {
        if (cancelled) return;
        setError(message);
        setStatus('error');
      });
    }
    return () => {
      cancelled = true;
      if (dispose) dispose();
      host.replaceChildren();
    };
  }, [data, webglAvailable]);

  const last = data.generations[data.generations.length - 1] || null;
  const totalMutations = data.generations.reduce((sum, row) => sum + row.mutations, 0);
  const effectiveStatus: MapStatus = !webglAvailable ? 'fallback' : data.generations.length === 0 ? 'idle' : status;

  return (
    <section
      id="evolution-map"
      data-evolution-map={effectiveStatus}
      aria-labelledby="evolution-map-title"
      className="rounded-2xl border border-line bg-panel p-5 sm:p-6"
    >
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <h2 id="evolution-map-title" className="text-xs font-semibold uppercase tracking-widest text-ink-dim">
          Carte 3D de l’évolution
        </h2>
        <span className="rounded-lg border border-neon/25 bg-neon/[0.06] px-2.5 py-1 text-[11px] font-semibold text-neon">
          Lecture seule · three.js local
        </span>
      </div>
      <p className="text-xs leading-relaxed text-ink-dim">
        Une vue en relief des notes et des changements, cycle après cycle. Lecture seule : NEXUS ne
        modifie rien ici. Le graphique SVG et le JSON du génome restent affichés dans la page.
      </p>
      <ul className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-ink-dim" aria-label="Légende de la carte 3D">
        <li><span className="mr-1 inline-block h-2 w-2 rounded-full bg-cyan-400" aria-hidden="true" />Ligne cyan : la note (fitness) de chaque génération</li>
        <li><span className="mr-1 inline-block h-2 w-2 rounded-full bg-amber-400" aria-hidden="true" />Colonnes ambre : le nombre de changements (mutations)</li>
        <li><span className="mr-1 inline-block h-2 w-2 rounded-full bg-emerald-400" aria-hidden="true" />Barres colorées : les modèles et leur score moyen</li>
      </ul>

      {effectiveStatus === 'fallback' && (
        <div data-evolution-map-fallback="webgl2" role="status" className="mt-3 rounded-xl border border-amber-400/30 bg-amber-400/10 px-3 py-2 text-xs text-amber-100">
          WebGL 2 indisponible : la carte 3D est remplacée par le graphique SVG et l’historique des
          générations, qui restent complets. Aucune donnée d’évolution n’est modifiée.
        </div>
      )}

      {effectiveStatus === 'idle' && (
        <p className="mt-3 rounded-xl border border-dashed border-line bg-void/50 px-4 py-6 text-center text-xs text-ink-dim">
          Lancez au moins un cycle pour afficher la carte 3D. Chaque cycle ajoute un point et une
          colonne.
        </p>
      )}

      {effectiveStatus === 'error' && (
        <p role="alert" className="mt-3 flex items-start gap-2 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-200">
          <CircleAlert className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          {error || 'Carte 3D indisponible.'} Le graphique SVG et l’historique restent disponibles.
        </p>
      )}

      {webglAvailable && data.generations.length > 0 && (
        <div
          ref={hostRef}
          data-evolution-map-canvas="true"
          className="relative mt-3 h-72 w-full overflow-hidden rounded-xl border border-line bg-void sm:h-80"
        >
          {status === 'loading' && (
            <div role="status" className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center gap-2 bg-void/80 text-xs text-ink-dim">
              <LoaderCircle className="h-4 w-4 animate-spin text-neon" aria-hidden="true" />
              Chargement de la carte 3D…
            </div>
          )}
        </div>
      )}

      {effectiveStatus === 'ready' && (
        <p className="mt-2 text-[11px] text-ink-dim" role="status">
          {data.generations.length} génération(s) (cycle(s)) · {totalMutations} changement(s) · {data.models.length} modèle(s)
          {last ? ` · dernière note (fitness) ${last.fitness.toFixed(1)} % (${last.label})` : ''}. Lecture seule.
        </p>
      )}
    </section>
  );
}
