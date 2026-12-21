import { useEffect, useMemo, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowRight, BookOpen, Cpu, FileText, Search, Settings as SettingsIcon, Terminal, X } from 'lucide-react';
import { api } from '../lib/ipc';
import type { CommandSummary, DocResult, ModelRow, SkillSummary } from '../lib/types';

type PaletteItem = {
  id: string;
  title: string;
  subtitle: string;
  group: string;
  to: string;
  keywords?: string;
};

type StaticRoute = { title: string; to: string; subtitle: string };

const ROUTES: StaticRoute[] = [
  { title: 'Console', to: '/console', subtitle: 'Lancer une tâche sur plusieurs modèles' },
  { title: 'Agent', to: '/agent', subtitle: 'Outils, autonomie, documents et propositions' },
  { title: 'Chat', to: '/chat', subtitle: 'Discuter avec les modèles actifs' },
  { title: 'Modèles', to: '/modeles', subtitle: 'Poids, température, statut et statistiques' },
  { title: 'Évolution', to: '/evolution', subtitle: 'Optimisation des paramètres' },
  { title: 'Journal', to: '/journal', subtitle: 'Tâches et cycles enregistrés' },
  { title: 'Paramètres', to: '/parametres', subtitle: 'Fournisseur, clé API, juge et stockage local' },
  { title: 'Confidentialité', to: '/confidentialite', subtitle: 'Données locales, aucune télémétrie' },
  { title: 'Conditions d’utilisation', to: '/conditions', subtitle: 'Coûts, responsabilités et licences' },
];

const SETTINGS_SECTIONS: StaticRoute[] = [
  { title: 'Fournisseur et clé API', to: '/parametres', subtitle: 'Réglages · fournisseur, modèle et connexion' },
  { title: 'Juge et scoring', to: '/parametres', subtitle: 'Réglages · juge, seuil et revue automatique' },
  { title: 'Budget et limites', to: '/parametres', subtitle: 'Réglages · budget hebdomadaire, mensuel et quotas' },
  { title: 'Autonomie', to: '/parametres', subtitle: 'Réglages · cycles, approbations et mode autonome' },
  { title: 'Cerveau Obsidian', to: '/parametres', subtitle: 'Réglages · mémoire locale et dossier du cerveau' },
  { title: 'Stockage et sauvegardes', to: '/parametres', subtitle: 'Réglages · stockage local, export et restauration' },
  { title: 'Compétences et options', to: '/agent?tab=capabilities', subtitle: 'Agent · compétences, commandes, MCP et outils' },
  { title: 'Documents et OCR', to: '/agent?tab=docs', subtitle: 'Agent · index documentaire, éditeur de blocs et OCR' },
  { title: 'Revue des compétences', to: '/agent?tab=review', subtitle: 'Agent · import manuel des packs et revue' },
];

function normalize(value: string): string {
  return String(value || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

function matches(item: PaletteItem, query: string): boolean {
  const needle = normalize(query).trim();
  if (!needle) return true;
  const haystack = normalize(`${item.title} ${item.subtitle} ${item.group} ${item.keywords || ''}`);
  return needle.split(/\s+/).every((word) => haystack.includes(word));
}

export default function CommandPalette({ onClose }: { onClose: () => void }) {
  const navigate = useNavigate();
  const inputRef = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState('');
  const [commands, setCommands] = useState<CommandSummary[]>([]);
  const [skills, setSkills] = useState<SkillSummary[]>([]);
  const [models, setModels] = useState<ModelRow[]>([]);
  const [docSearch, setDocSearch] = useState<{ query: string; rows: DocResult[] }>({ query: '', rows: [] });
  const [loading, setLoading] = useState(true);
  const [active, setActive] = useState(0);

  useEffect(() => {
    let alive = true;
    Promise.all([
      api.commands.list().catch(() => [] as CommandSummary[]),
      api.skills.list().catch(() => [] as SkillSummary[]),
      api.models.list().catch(() => [] as ModelRow[]),
      api.settings.get().catch(() => null),
    ])
      .then(([nextCommands, nextSkills, nextModels]) => {
        if (!alive) return;
        setCommands((nextCommands || []).filter((row) => row.status === 'active'));
        setSkills((nextSkills || []).filter((row) => row.status === 'active'));
        setModels(nextModels || []);
      })
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      inputRef.current?.focus();
    }, 0);
    return () => window.clearTimeout(timer);
  }, []);

  const term = query.trim();
  useEffect(() => {
    if (term.length < 2) return;
    let alive = true;
    api.documents
      .search(term, 5)
      .then((rows) => {
        if (alive) setDocSearch({ query: term, rows: Array.isArray(rows) ? rows : [] });
      })
      .catch(() => {
        if (alive) setDocSearch({ query: term, rows: [] });
      });
    return () => {
      alive = false;
    };
  }, [term]);

  const docs = useMemo(
    () => (docSearch.query === term && term.length >= 2 ? docSearch.rows : []),
    [docSearch, term],
  );

  const items = useMemo<PaletteItem[]>(() => {
    const list: PaletteItem[] = [];
    for (const route of ROUTES) {
      list.push({ id: `route:${route.to}`, title: route.title, subtitle: route.subtitle, group: 'Navigation', to: route.to });
    }
    for (const section of SETTINGS_SECTIONS) {
      list.push({
        id: `setting:${section.title}`,
        title: section.title,
        subtitle: section.subtitle,
        group: 'Réglages',
        to: section.to,
        keywords: 'réglage option configuration',
      });
    }
    for (const command of commands) {
      list.push({
        id: `command:${command.id}`,
        title: `/${command.name}`,
        subtitle: command.description || 'Commande de l’agent',
        group: 'Commandes',
        to: '/agent?tab=capabilities',
        keywords: `commande ${command.source || ''}`,
      });
    }
    for (const skill of skills) {
      list.push({
        id: `skill:${skill.id}`,
        title: skill.title || skill.name,
        subtitle: skill.description || 'Compétence de l’agent',
        group: 'Compétences',
        to: '/agent?tab=capabilities',
        keywords: `compétence skill ${skill.name} ${skill.source || ''}`,
      });
    }
    for (const model of models) {
      list.push({
        id: `model:${model.id}`,
        title: model.name,
        subtitle: `${model.provider} · ${model.api_model} · ${model.status === 'active' ? 'actif' : 'inactif'}`,
        group: 'Modèles',
        to: '/modeles',
        keywords: `modèle model ${model.provider} ${model.api_model}`,
      });
    }
    for (const doc of docs) {
      list.push({
        id: `doc:${doc.path}:${doc.chunk}`,
        title: doc.title,
        subtitle: `Document · ${doc.path}`,
        group: 'Documents',
        to: '/agent?tab=docs',
        keywords: `document ${doc.snippet || ''}`,
      });
    }
    return list.filter((item) => matches(item, query));
  }, [commands, skills, models, docs, query]);

  const grouped = items.slice(0, 40).reduce<Record<string, PaletteItem[]>>((acc, item) => {
    const key = item.group;
    acc[key] = [...(acc[key] || []), item];
    return acc;
  }, {});
  const visible = Object.values(grouped).flat();
  const activeIndex = Math.min(active, Math.max(0, visible.length - 1));

  const choose = (item: PaletteItem | undefined) => {
    if (!item) return;
    onClose();
    navigate(item.to);
  };

  const onKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    if (event.key === 'Escape') {
      event.preventDefault();
      onClose();
      return;
    }
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      setActive(visible.length === 0 ? 0 : (activeIndex + 1) % visible.length);
      return;
    }
    if (event.key === 'ArrowUp') {
      event.preventDefault();
      setActive(visible.length === 0 ? 0 : (activeIndex - 1 + visible.length) % visible.length);
      return;
    }
    if (event.key === 'Enter') {
      event.preventDefault();
      choose(visible[activeIndex]);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[70] flex items-start justify-center bg-void/75 p-4 pt-[10vh] backdrop-blur-sm"
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Palette de commandes"
        onKeyDown={onKeyDown}
        className="w-full max-w-xl overflow-hidden rounded-2xl border border-line bg-panel shadow-2xl"
      >
        <div className="flex items-center gap-2 border-b border-line px-4 py-3">
          <Search className="h-4 w-4 shrink-0 text-neon" aria-hidden="true" />
          <input
            ref={inputRef}
            aria-label="Rechercher dans la palette"
            value={query}
            onChange={(event) => {
              setQuery(event.target.value);
              setActive(0);
            }}
            placeholder="Rechercher une commande, une compétence, un document…"
            className="min-w-0 flex-1 bg-transparent text-sm text-ink outline-none placeholder:text-ink-dim"
          />
          <button type="button" onClick={onClose} aria-label="Fermer la palette" className="rounded-lg border border-line p-1.5 text-ink-dim hover:text-ink">
            <X className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
        <div className="max-h-[60vh] overflow-y-auto p-2" role="listbox" aria-label="Résultats de la palette">
          {loading && <p className="px-2 py-1 text-xs text-ink-dim">Chargement des commandes et compétences…</p>}
          {!loading && visible.length === 0 && (
            <p className="px-2 py-3 text-sm text-ink-dim">Aucun résultat. Essayez un autre mot ou ouvrez la page Agent.</p>
          )}
          {Object.entries(grouped).map(([group, rows]) => (
            <div key={group} className="mb-2">
              <p className="px-2 py-1 font-mono text-[10px] uppercase tracking-wider text-ink-dim">{group}</p>
              <ul className="space-y-1">
                {rows.map((item) => {
                  const index = visible.findIndex((row) => row.id === item.id);
                  const selected = index === activeIndex;
                  const Icon = group === 'Commandes' ? Terminal : group === 'Compétences' ? BookOpen : group === 'Documents' ? FileText : group === 'Modèles' ? Cpu : group === 'Réglages' ? SettingsIcon : ArrowRight;
                  return (
                    <li key={item.id}>
                      <button
                        type="button"
                        role="option"
                        aria-selected={selected}
                        onMouseEnter={() => setActive(index)}
                        onClick={() => choose(item)}
                        className={`flex w-full items-start gap-2 rounded-lg px-2.5 py-2 text-left text-sm ${selected ? 'bg-neon/10 text-neon' : 'text-ink hover:bg-panel-2'}`}
                      >
                        <Icon className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        <span className="min-w-0 flex-1">
                          <span className="block truncate font-semibold">{item.title}</span>
                          <span className="block truncate text-xs text-ink-dim">{item.subtitle}</span>
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </div>
        <p className="border-t border-line px-4 py-2 text-[11px] text-ink-dim">
          {visible.length} résultat(s) · Ctrl+K pour ouvrir · Échap pour fermer. Lecture seule des données existantes.
        </p>
      </div>
    </div>
  );
}
