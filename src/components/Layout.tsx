import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import {
  Bot,
  Boxes,
  CircleAlert,
  Dna,
  KeyRound,
  MessagesSquare,
  ScrollText,
  Search,
  Settings as SettingsIcon,
  ShieldCheck,
  Terminal,
  WifiOff,
} from 'lucide-react';
import { api, errorMessage } from '../lib/ipc';
import BrandMark from './BrandMark';
import CommandPalette from './CommandPalette';
import EmergencyStop from './EmergencyStop';
import UpdateBanner from './UpdateBanner';
import type { StatsPayload } from '../lib/types';

const NAV = [
  { to: '/console', label: 'Console', icon: Terminal },
  { to: '/agent', label: 'Agent', icon: Bot },
  { to: '/chat', label: 'Chat', icon: MessagesSquare },
  { to: '/modeles', label: 'Modèles', icon: Boxes },
  { to: '/evolution', label: 'Évolution', icon: Dna },
  { to: '/journal', label: 'Journal', icon: ScrollText },
  { to: '/sante', label: 'Santé', icon: ShieldCheck },
  { to: '/parametres', label: 'Paramètres', icon: SettingsIcon },
];

const TITLES: Record<string, { title: string; sub: string }> = {
  '/console': {
    title: "Console d'orchestration",
    sub: 'Une tâche, plusieurs modèles en parallèle, une réponse retenue',
  },
  '/agent': {
    title: 'Agent',
    sub: 'Outils, autonomie, coffre, documents, planification, traces et propositions',
  },
  '/chat': {
    title: 'Chat',
    sub: 'Chaque message part vers vos modèles actifs',
  },
  '/modeles': {
    title: 'Hub des modèles',
    sub: 'Poids, température, statut et statistiques réelles',
  },
  '/evolution': {
    title: "Optimisation des paramètres",
    sub: 'La note (fitness) et les petits changements (mutations) qui améliorent les modèles',
  },
  '/journal': {
    title: 'Journal de bord',
    sub: 'Tâches et cycles enregistrés sur cet ordinateur',
  },
  '/sante': {
    title: 'Santé de NEXUS',
    sub: 'Modèles actifs, accès autorisés, sauvegardes et diagnostic sans secret',
  },
  '/parametres': {
    title: 'Paramètres',
    sub: 'Fournisseur, clé API, juge et stockage local',
  },
  '/confidentialite': {
    title: 'Confidentialité',
    sub: 'Données locales, aucune télémétrie',
  },
  '/conditions': {
    title: "Conditions d'utilisation",
    sub: 'Coûts, responsabilités et licences',
  },
};

export default function Layout({ children }: { children: ReactNode }) {
  const location = useLocation();
  const mainRef = useRef<HTMLElement>(null);
  const previousPath = useRef(location.pathname);
  const [stats, setStats] = useState<StatsPayload | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [paletteOpen, setPaletteOpen] = useState(false);

  const refreshNow = useCallback(() => {
    api.stats
      .get()
      .then((next) => {
        setStats(next);
        setLoadError(null);
      })
      .catch((error: unknown) => setLoadError(errorMessage(error)));
  }, []);

  useEffect(() => {
    let alive = true;
    const load = () => {
      api.stats
        .get()
        .then((next) => {
          if (!alive) return;
          setStats(next);
          setLoadError(null);
        })
        .catch((error: unknown) => {
          if (alive) setLoadError(errorMessage(error));
        });
    };
    load();
    const timer = window.setInterval(load, 20000);
    window.addEventListener('nexus:refresh', load);
    return () => {
      alive = false;
      window.clearInterval(timer);
      window.removeEventListener('nexus:refresh', load);
    };
  }, []);

  const meta = TITLES[location.pathname] ?? TITLES['/console'];
  const state = stats?.state;

  useEffect(() => {
    document.title = `${meta.title} · NEXUS-01`;
  }, [meta.title]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        setPaletteOpen((open) => !open);
      } else if (event.key === 'Escape') {
        setPaletteOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  useEffect(() => {
    if (previousPath.current === location.pathname) return;
    previousPath.current = location.pathname;
    // Après une navigation interne, le focus quitte la barre latérale pour le contenu.
    mainRef.current?.focus({ preventScroll: false });
  }, [location.pathname]);

  const configured = stats?.settings.hasKey ?? false;

  return (
    <div className="min-h-screen">
      <a
        href="#contenu"
        onClick={(event) => {
          event.preventDefault();
          mainRef.current?.focus();
        }}
        className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-[80] focus:rounded-lg focus:bg-neon focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-void"
      >
        Aller au contenu
      </a>

      <aside className="fixed inset-y-0 left-0 z-40 flex w-16 flex-col border-r border-line bg-panel lg:w-60">
        <div className="flex items-center gap-3 px-3 py-5 lg:px-5">
          <BrandMark className="h-10 w-10 shrink-0" />
          <div className="hidden lg:block">
            <p className="text-base font-bold tracking-wide">NEXUS-01</p>
            <p className="font-mono text-[11px] uppercase tracking-widest text-ink-dim">
              agent multi-modèles
            </p>
          </div>
        </div>

        <nav className="mt-2 flex-1 space-y-1 px-2 lg:px-3" aria-label="Navigation principale">
          {NAV.map(({ to, label, icon: Icon }) => (
            <NavLink
              key={to}
              to={to}
              aria-label={label}
              title={label}
              className={({ isActive }) =>
                `flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm transition ${
                  isActive
                    ? 'bg-neon/10 text-neon'
                    : 'text-ink-dim hover:bg-panel-2 hover:text-ink'
                }`
              }
            >
              <Icon className="h-[18px] w-[18px] shrink-0" aria-hidden="true" />
              <span className="hidden lg:inline" aria-hidden="true">
                {label}
              </span>
            </NavLink>
          ))}
        </nav>

        <div className="border-t border-line p-3 lg:p-4">
          <div className="flex items-center gap-2.5">
            <span
              className={`h-2 w-2 shrink-0 rounded-full ${
                configured ? 'pulse-dot bg-neon-lime' : 'bg-amber-400'
              }`}
              aria-hidden="true"
            />
            <div className="hidden lg:block">
              <p className="text-xs font-semibold">
                {configured ? 'Noyau prêt' : 'À configurer'}
              </p>
              <p className="font-mono text-[11px] text-ink-dim">
                {state ? `${state.tasks_processed} tâche(s)` : 'initialisation…'}
              </p>
            </div>
          </div>
        </div>
      </aside>

      <div className="pl-16 lg:pl-60">
        <header className="sticky top-0 z-30 border-b border-line bg-void">
          <div className="flex items-center justify-between gap-4 px-4 py-3.5 sm:px-8">
            <div className="min-w-0">
              <h1 className="truncate text-lg font-bold sm:text-xl">{meta.title}</h1>
              <p className="hidden truncate text-xs text-ink-dim sm:block">{meta.sub}</p>
            </div>
            <div className="flex shrink-0 items-center gap-2 sm:gap-3">
              <EmergencyStop />
              <button
                type="button"
                onClick={() => setPaletteOpen(true)}
                aria-label="Rechercher (Ctrl+K)"
                title="Rechercher (Ctrl+K)"
                className="inline-flex items-center gap-1.5 rounded-lg border border-line bg-panel px-2.5 py-1.5 text-xs text-ink-dim hover:text-ink"
              >
                <Search className="h-3.5 w-3.5" aria-hidden="true" />
                <span className="hidden lg:inline">Rechercher</span>
                <kbd className="hidden rounded border border-line px-1 font-mono text-[10px] sm:inline">Ctrl+K</kbd>
              </button>
              {state && configured && (
                <>
                  <span className="hidden rounded-lg border border-line bg-panel px-3 py-1.5 font-mono text-xs text-ink-dim md:block">
                    GÉN <span className="font-semibold text-ink">{state.generation}</span>
                  </span>
                  <span className="hidden rounded-lg border border-line bg-panel px-3 py-1.5 font-mono text-xs text-ink-dim lg:block">
                    FITNESS{' '}
                    <span className="font-semibold text-neon-lime">
                      {state.fitness.toFixed(1)} %
                    </span>
                  </span>
                </>
              )}
              {loadError ? (
                <span className="inline-flex items-center gap-2 rounded-lg border border-rose-500/40 bg-rose-500/10 px-3 py-1.5 font-mono text-[11px] font-semibold text-rose-200">
                  <WifiOff className="h-3.5 w-3.5" aria-hidden="true" /> NOYAU MUET
                </span>
              ) : (
                <span
                  className={`inline-flex items-center gap-2 rounded-lg border px-3 py-1.5 font-mono text-[11px] font-semibold ${
                    configured
                      ? 'border-neon-lime/30 bg-neon-lime/10 text-neon-lime'
                      : 'border-amber-400/30 bg-amber-400/10 text-amber-300'
                  }`}
                >
                  <span
                    className={`h-1.5 w-1.5 rounded-full ${
                      configured ? 'pulse-dot bg-neon-lime' : 'bg-amber-400'
                    }`}
                    aria-hidden="true"
                  />
                  {configured ? 'PRÊT' : 'SANS CLÉ'}
                </span>
              )}
            </div>
          </div>
        </header>

        <main
          ref={mainRef}
          id="contenu"
          tabIndex={-1}
          className="mx-auto max-w-7xl px-4 py-6 sm:px-8 sm:py-8"
        >
          <UpdateBanner />
          {!configured && !loadError && (
            <div className="mb-5 flex flex-wrap items-center gap-3 rounded-xl border border-amber-400/30 bg-amber-400/10 px-4 py-3 text-sm text-amber-100">
              <KeyRound className="h-4 w-4 shrink-0" aria-hidden="true" />
              <p className="min-w-0 flex-1">
                Aucune clé API. Les modèles ne peuvent pas répondre.
              </p>
              <NavLink
                to="/parametres"
                className="rounded-lg bg-amber-300 px-3 py-1.5 text-xs font-semibold text-void"
              >
                Ouvrir les paramètres
              </NavLink>
            </div>
          )}
          {loadError && (
            <div className="mb-5 flex flex-wrap items-center gap-3 rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-100">
              <CircleAlert className="h-4 w-4 shrink-0" aria-hidden="true" />
              <p className="min-w-0 flex-1">{loadError}</p>
              <button
                type="button"
                onClick={refreshNow}
                className="rounded-lg border border-rose-300/40 px-3 py-1.5 text-xs font-semibold"
              >
                Réessayer
              </button>
            </div>
          )}
          <div key={location.pathname} className="page-enter">
            {children}
          </div>
        </main>
      </div>
      {paletteOpen && <CommandPalette onClose={() => setPaletteOpen(false)} />}
    </div>
  );
}
