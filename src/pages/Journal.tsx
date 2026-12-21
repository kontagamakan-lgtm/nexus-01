import { useEffect, useMemo, useState } from 'react';
import type { LucideIcon } from 'lucide-react';
import {
  Activity,
  Atom,
  Box,
  Compass,
  Dna,
  Filter,
  GitMerge,
  Info,
  Skull,
  Sprout,
  Terminal,
} from 'lucide-react';
import ModelViewer3D from '../components/model-viewer/ModelViewer3D';
import { useToast } from '../components/toast-context';
import { CAT_LABELS, formatDate, MUT_COLORS, truncate } from '../lib/constants';
import { api, errorMessage } from '../lib/ipc';
import type { EventRow, ScultaLibraryEntry, TaskRow } from '../lib/types';

const EVENT_META: Record<string, { icon: LucideIcon; label: string }> = {
  generation: { icon: Activity, label: 'Génération' },
  genesis: { icon: Sprout, label: 'Genèse' },
  mutation: { icon: Dna, label: 'Mutation' },
  recombinaison: { icon: GitMerge, label: 'Recombinaison' },
  crossover: { icon: GitMerge, label: 'Croisement' },
  selection: { icon: Filter, label: 'Sélection' },
  extinction: { icon: Skull, label: 'Extinction' },
  exploration: { icon: Compass, label: 'Exploration' },
  meta: { icon: Atom, label: 'Méta-mutation' },
};

interface FeedItem {
  key: string;
  date: string;
  kind: 'evolution' | 'task' | 'cad';
  type: string;
  title: string;
  detail: string;
  generation?: number;
  previewDataUrl?: string;
}

type FilterKind = 'all' | 'evolution' | 'task' | 'cad';

const FILTERS: { value: FilterKind; label: string }[] = [
  { value: 'all', label: 'Tous' },
  { value: 'evolution', label: 'Évolution' },
  { value: 'task', label: 'Tâches' },
  { value: 'cad', label: '3D' },
];

export default function Journal() {
  const { push } = useToast();
  const [events, setEvents] = useState<EventRow[]>([]);
  const [tasks, setTasks] = useState<TaskRow[]>([]);
  const [cadItems, setCadItems] = useState<ScultaLibraryEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<FilterKind>('all');
  const [viewerKey, setViewerKey] = useState('');
  const [scultaUnit, setScultaUnit] = useState('mm');

  useEffect(() => {
    let alive = true;
    const load = async () => {
      try {
        const [stats, list, library] = await Promise.all([
          api.stats.get(),
          api.tasks.list(),
          api.sculta.library(40).catch(() => [] as ScultaLibraryEntry[]),
        ]);
        if (!alive) return;
        setEvents(stats.events);
        setTasks(list);
        setCadItems(library);
        setScultaUnit(stats.settings?.scultaUnit || 'mm');
      } catch (err) {
        if (alive) push(errorMessage(err), 'error');
      } finally {
        if (alive) setLoading(false);
      }
    };
    void load();
    return () => {
      alive = false;
    };
  }, [push]);

  const items = useMemo<FeedItem[]>(() => {
    const feed: FeedItem[] = [
      ...events.map((event) => ({
        key: `ev-${event.id}`,
        date: event.created_at,
        kind: 'evolution' as const,
        type: event.type,
        title: EVENT_META[event.type]?.label ?? event.type,
        detail: event.description,
        generation: event.generation,
      })),
      ...tasks.map((task) => ({
        key: `task-${task.id}`,
        date: task.created_at,
        kind: 'task' as const,
        type: 'task',
        title: task.status === 'stopped' ? 'Tâche arrêtée' : 'Tâche orchestrée',
        detail: `${truncate(task.prompt, 150)} · ${
          task.status === 'stopped' ? 'résultat partiel' : `retenue : ${task.best_model}`
        } (${CAT_LABELS[task.category] ?? task.category})`,
        generation: task.generation,
      })),
      ...cadItems.map((item) => ({
        key: `cad-${item.id}`,
        date: item.createdAt,
        kind: 'cad' as const,
        type: 'cad',
        title: 'Création 3D',
        detail: `${item.title} · ${item.format.toUpperCase()} · ${item.path || 'sans fichier'}${item.brainPath ? ' · note Obsidian' : ''}`,
        previewDataUrl: item.previewDataUrl,
      })),
    ];
    return feed.sort(
      (a, b) => new Date(b.date).getTime() - new Date(a.date).getTime(),
    );
  }, [events, tasks, cadItems]);

  const filtered = items.filter((item) => (filter === 'all' ? true : item.kind === filter));
  const viewerItem = items.find((item) => item.key === viewerKey) || null;

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div className="flex flex-wrap items-center gap-2">
        {FILTERS.map((option) => (
          <button
            key={option.value}
            type="button"
            onClick={() => setFilter(option.value)}
            aria-pressed={filter === option.value}
            className={`rounded-lg border px-4 py-1.5 text-sm transition ${
              filter === option.value
                ? 'border-neon/50 bg-neon/10 text-neon'
                : 'border-line bg-panel text-ink-dim hover:text-ink'
            }`}
          >
            {option.label}
          </button>
        ))}
        <span className="ml-auto font-mono text-xs text-ink-dim">{filtered.length} entrée(s)</span>
      </div>

      {loading ? (
        <div className="space-y-3" aria-hidden="true">
          {[0, 1, 2, 3, 4].map((index) => (
            <div key={index} className="h-20 animate-pulse rounded-2xl border border-line bg-panel" />
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-line bg-panel/50 px-6 py-16 text-center text-sm text-ink-dim">
          Aucune entrée pour ce filtre.
        </p>
      ) : (
        <ol className="relative space-y-4 border-l border-line pl-6">
          {filtered.map((item) => {
            const meta =
              item.kind === 'task'
                ? { icon: Terminal, label: 'Tâche' }
                : item.kind === 'cad'
                  ? { icon: Box, label: '3D' }
                  : (EVENT_META[item.type] ?? { icon: Info, label: item.type });
            const Icon = meta.icon;
            const color = MUT_COLORS[item.type] ?? '#94a3b8';
            return (
              <li
                key={item.key}
                className="relative rounded-2xl border border-line bg-panel p-4"
              >
                <span
                  className="absolute -left-[31px] top-5 flex h-5 w-5 items-center justify-center rounded-full border border-line bg-panel"
                  aria-hidden="true"
                >
                  <span
                    className="h-1.5 w-1.5 rounded-full"
                    style={{ backgroundColor: color }}
                  />
                </span>
                <div className="mb-1.5 flex flex-wrap items-center gap-2">
                  <span
                    className="inline-flex items-center gap-1.5 rounded-md px-2.5 py-0.5 font-mono text-[11px] uppercase"
                    style={{
                      color,
                      backgroundColor: `${color}1a`,
                      border: `1px solid ${color}4d`,
                    }}
                  >
                    <Icon className="h-3 w-3" aria-hidden="true" /> {item.title}
                  </span>
                  {item.generation !== undefined && (
                    <span className="font-mono text-[11px] text-ink-dim">
                      GÉN {item.generation}
                    </span>
                  )}
                  <span className="ml-auto font-mono text-[11px] text-ink-dim">
                    {formatDate(item.date)}
                  </span>
                </div>
                <p className="text-sm leading-relaxed text-ink">{item.detail}</p>
                {item.previewDataUrl && (
                  <img
                    src={item.previewDataUrl}
                    alt={`Aperçu de ${item.title}`}
                    className="mt-3 max-h-40 rounded-lg border border-line bg-void object-contain p-1"
                  />
                )}
                {item.kind === 'cad' && (
                  <button
                    type="button"
                    id={`journal-viewer-toggle-${item.key}`}
                    onClick={() => setViewerKey((current) => (current === item.key ? '' : item.key))}
                    aria-expanded={viewerKey === item.key}
                    aria-controls="journal-viewer"
                    className="mt-3 rounded-lg border border-line px-2.5 py-1.5 text-xs font-semibold text-neon transition hover:bg-panel-2"
                  >
                    {viewerKey === item.key ? 'Fermer le visualiseur 3D' : 'Ouvrir le visualiseur 3D'}
                  </button>
                )}
              </li>
            );
          })}
        </ol>
      )}
      {viewerItem && (
        <div className="space-y-1">
          <ModelViewer3D
            key={viewerItem.key}
            idPrefix="journal"
            source={null}
            unit={scultaUnit}
            previewDataUrl={viewerItem.previewDataUrl || ''}
            title={`Visualiseur 3D local · ${viewerItem.title}`}
          />
          <p className="text-[11px] text-ink-dim">
            La bibliothèque conserve l’aperçu PNG/SVG, pas le maillage. Ouvrez le fichier exporté
            (.glb, .stl, .obj ou .3mf) pour l’afficher en 3D.
          </p>
        </div>
      )}
    </div>
  );
}
