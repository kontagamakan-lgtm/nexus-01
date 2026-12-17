import { createElement, type ErrorInfo, type ReactElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import App from '../src/App';
import AgentSettings from '../src/components/AgentSettings';
import ApprovalHost from '../src/components/ApprovalHost';
import BrandMark from '../src/components/BrandMark';
import ErrorBoundary from '../src/components/ErrorBoundary';
import FitnessChart from '../src/components/FitnessChart';
import FullBackups from '../src/components/FullBackups';
import Layout from '../src/components/Layout';
import LocalBackups from '../src/components/LocalBackups';
import { ConfirmDialog } from '../src/components/Modal';
import StorageAlert from '../src/components/StorageAlert';
import ToastProvider from '../src/components/Toast';
import { useToast } from '../src/components/toast-context';
import AgentTask from '../src/components/agent/AgentTask';
import DocsPanel from '../src/components/agent/DocsPanel';
import MemoryPanel from '../src/components/agent/MemoryPanel';
import ProposalsPanel from '../src/components/agent/ProposalsPanel';
import SchedulePanel from '../src/components/agent/SchedulePanel';
import TracesPanel from '../src/components/agent/TracesPanel';
import VaultPanel from '../src/components/agent/VaultPanel';
import Agent from '../src/pages/Agent';
import Chat from '../src/pages/Chat';
import Console from '../src/pages/Console';
import Evolution from '../src/pages/Evolution';
import Journal from '../src/pages/Journal';
import { Privacy, Terms } from '../src/pages/Legal';
import Models from '../src/pages/Models';
import Settings from '../src/pages/Settings';
import Setup from '../src/pages/Setup';
import type { GenerationRow } from '../src/lib/types';

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

function renderWithProviders(element: ReactElement, route = '/console'): string {
  return renderToStaticMarkup(
    createElement(
      MemoryRouter,
      { initialEntries: [route] },
      createElement(ToastProvider, null, element),
    ),
  );
}

function generation(id: string, generationNumber: number, fitness: number): GenerationRow {
  return {
    id,
    generation: generationNumber,
    fitness,
    mutations: [],
    population: 4,
    created_at: '2026-12-16T10:00:00.000Z',
  };
}

function ToastProbe() {
  const toast = useToast();
  return createElement('span', null, typeof toast.push === 'function' ? 'toast-ok' : 'toast-ko');
}

function ToastOutsideProvider() {
  useToast();
  return null;
}

describe('BrandMark', () => {
  it('rend le signe de la marque avec sa classe', () => {
    const html = renderToStaticMarkup(createElement(BrandMark, { className: 'h-6 w-6' }));
    expect(html).toContain('<svg');
    expect(html).toContain('h-6 w-6');
    expect(html).toContain('aria-hidden="true"');
    expect(html).toContain('stroke="#22d3ee"');
    expect(renderToStaticMarkup(createElement(BrandMark))).toContain('<svg');
  });
});

describe('FitnessChart', () => {
  it('demande deux cycles au minimum', () => {
    expect(renderToStaticMarkup(createElement(FitnessChart, { data: [] }))).toContain(
      'au moins deux cycles',
    );
    expect(
      renderToStaticMarkup(createElement(FitnessChart, { data: [generation('g1', 1, 40)] })),
    ).toContain('au moins deux cycles');
  });

  it('trace la courbe et les libellés', () => {
    const html = renderToStaticMarkup(
      createElement(FitnessChart, { data: [generation('g1', 1, 40), generation('g2', 2, 82.5)] }),
    );
    expect(html).toContain('role="img"');
    expect(html).toContain(
      'Courbe de fitness sur 2 générations, dernière valeur 82.5 pour cent',
    );
    expect(html).toContain('82.5 %');
    expect(html).toContain('G1');
    expect(html).toContain('G2');
    expect(html).toContain('<polyline');
  });

  it('allège les graduations avec beaucoup de générations', () => {
    const data = Array.from({ length: 10 }, (_, index) =>
      generation(`g${index}`, index, Math.min(100, index * 11)),
    );
    const html = renderToStaticMarkup(createElement(FitnessChart, { data }));
    expect(html).toContain('Courbe de fitness sur 10 générations');
    expect(html).toContain('>G0<');
    expect(html).toContain('>G2<');
    expect(html).toContain('>G9<');
    expect(html).not.toContain('>G1<');
  });
});

describe('Toast et contexte', () => {
  it('fournit la fonction push et une zone de statut', () => {
    const html = renderWithProviders(createElement(ToastProbe));
    expect(html).toContain('toast-ok');
    expect(html).toContain('role="status"');
    expect(html).toContain('aria-live="polite"');
  });

  it('refuse useToast hors du fournisseur', () => {
    expect(() =>
      renderToStaticMarkup(createElement(ToastOutsideProvider)),
    ).toThrow('useToast doit être utilisé dans ToastProvider.');
  });
});

describe('ErrorBoundary', () => {
  it('affiche les enfants sans erreur', () => {
    const html = renderToStaticMarkup(
      createElement(ErrorBoundary, null, createElement('p', null, 'contenu normal')),
    );
    expect(html).toContain('contenu normal');
  });

  it('dérive l’état et affiche le message d’erreur', () => {
    const error = new Error('panne de rendu');
    expect(ErrorBoundary.getDerivedStateFromError(error)).toEqual({ error });
    const boundary = new ErrorBoundary({ children: null });
    boundary.state = ErrorBoundary.getDerivedStateFromError(error);
    const html = renderToStaticMarkup(boundary.render());
    expect(html).toContain('panne de rendu');
    expect(html).toContain('Recharger');
    expect(html).toContain('Copier le détail');
  });

  it('journalise l’erreur via le pont quand il existe', async () => {
    const logError = vi.fn(() => Promise.resolve({ ok: true, data: true }));
    vi.stubGlobal('window', { nexus: { app: { logError } } });
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});
    const boundary = new ErrorBoundary({ children: null });
    const error = new Error('panne');
    boundary.componentDidCatch(error, { componentStack: 'pile de composants' } as ErrorInfo);
    await Promise.resolve();
    expect(consoleError).toHaveBeenCalled();
    expect(logError).toHaveBeenCalledWith(
      'panne',
      expect.stringContaining('pile de composants'),
    );
  });

  it('ignore une erreur de journalisation sans pont', () => {
    vi.stubGlobal('window', {});
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const boundary = new ErrorBoundary({ children: null });
    expect(() =>
      boundary.componentDidCatch(new Error('panne'), { componentStack: null } as ErrorInfo),
    ).not.toThrow();
  });
});

describe('dialogue de confirmation fermé', () => {
  it('ne rend rien et évalue ses options', () => {
    const noop = vi.fn();
    expect(
      renderToStaticMarkup(
        createElement(ConfirmDialog, {
          open: false,
          title: 'Titre',
          message: 'Message',
          confirmLabel: 'Valider',
          tone: 'primary',
          busy: true,
          checkbox: { label: 'Cocher', checked: true, onChange: noop },
          onConfirm: noop,
          onCancel: noop,
        }),
      ),
    ).toBe('');
    expect(
      renderToStaticMarkup(
        createElement(ConfirmDialog, {
          open: false,
          title: 'Titre',
          message: 'Message',
          onConfirm: noop,
          onCancel: noop,
        }),
      ),
    ).toBe('');
  });
});

describe('pages légales', () => {
  it('rend la politique de confidentialité', () => {
    const html = renderWithProviders(createElement(Privacy), '/confidentialite');
    expect(html).toContain('Confidentialité');
    expect(html).toContain('Vos données restent sur cet ordinateur.');
    expect(html).toContain('Vos droits (RGPD)');
  });

  it('rend les conditions d’utilisation', () => {
    const html = renderWithProviders(createElement(Terms), '/conditions');
    expect(html).toContain('Conditions');
    expect(html).toContain('kojoapp98@gmail.com');
    expect(html).toContain('Bibliothèques tierces');
  });
});

describe('App et Layout', () => {
  it('affiche le message sans pont Electron', () => {
    const html = renderToStaticMarkup(createElement(App));
    expect(html).toContain('Windows');
    expect(html).toContain('npm run dev:app');
  });

  it('rend la navigation, le titre de la route et le contenu', () => {
    const html = renderWithProviders(
      createElement(Layout, null, createElement('p', null, 'page-test')),
      '/agent',
    );
    expect(html).toContain('Navigation principale');
    expect(html).toContain('Paramètres');
    expect(html).toContain('page-test');
    expect(html).toContain('Outils, autonomie, coffre, documents');
    expect(html).toContain('À configurer');
    expect(html).toContain('Aucune clé API.');
  });

  it('retombe sur la console pour une route inconnue', () => {
    const html = renderWithProviders(createElement(Layout, null, null), '/route-inconnue');
    expect(html).toContain('orchestration');
  });
});

describe('composants de sauvegarde et d’alerte', () => {
  it('rend la sauvegarde complète à vide', () => {
    const html = renderWithProviders(createElement(FullBackups));
    expect(html).toContain('Sauvegarde complète et test de restauration');
    expect(html).toContain('Aucune sauvegarde complète pour le moment.');
  });

  it('masque les blocs sans données au démarrage', () => {
    expect(renderToStaticMarkup(createElement(StorageAlert))).toBe('');
    expect(renderWithProviders(createElement(ApprovalHost))).not.toContain(
      'Confirmation demandée',
    );
    expect(renderWithProviders(createElement(LocalBackups))).not.toContain(
      'Sauvegardes locales',
    );
  });
});

describe('pagination Agent', () => {
  it('rend les onglets et la tâche par défaut', () => {
    const html = renderWithProviders(createElement(Agent), '/agent');
    expect(html).toContain('Tâche et autonomie');
    expect(html).toContain('Planification');
    expect(html).toContain('Coffre');
    expect(html).toContain('Traces et audit');
  });

  it('rend la tâche agent avec des modèles et réglages absents', () => {
    const html = renderWithProviders(
      createElement(AgentTask, { models: [], settings: null }),
    );
    expect(html).toContain('Agent');
    expect(html.length).toBeGreaterThan(500);
  });

  it('rend les panneaux de l’agent dans leur état initial', () => {
    const schedule = renderWithProviders(createElement(SchedulePanel));
    expect(schedule).toContain('Nouvelle tâche planifiée');
    expect(schedule).toContain('Aucune tâche planifiée.');

    const memory = renderWithProviders(createElement(MemoryPanel));
    expect(memory).toContain('Mémoire projet avec provenance');
    expect(memory).toContain('Aucune note de mémoire projet.');

    const docs = renderWithProviders(createElement(DocsPanel));
    expect(docs).toContain('Index documentaire local');
    expect(docs).toContain('Recherche documentaire');
    expect(docs).toContain('OCR (Tesseract)');

    const proposals = renderWithProviders(createElement(ProposalsPanel));
    expect(proposals).toContain('Propositions à approuver');
    expect(proposals).toContain('Aucune proposition.');
    expect(proposals).toContain('Auto-évolution limitée');

    const traces = renderWithProviders(createElement(TracesPanel));
    expect(traces).toContain('Traces, audit et rejeu');
    expect(traces).toContain('Aucune trace enregistrée.');
    expect(traces).toContain('Audit récent');
    expect(traces).toContain('Aucune notification.');

    const vault = renderWithProviders(createElement(VaultPanel));
    expect(vault).toContain('identifiants');
    expect(vault).toContain('Créer le coffre');

    const agentSettings = renderWithProviders(createElement(AgentSettings));
    expect(agentSettings).toContain('animate-pulse');
  });
});

describe('pages principales au démarrage', () => {
  it('rend la console avec sa tâche vide', () => {
    const html = renderWithProviders(createElement(Console), '/console');
    expect(html).toContain('Nouvelle tâche');
    expect(html).toContain('Exécuter');
    expect(html).toContain('Aucune tâche enregistrée.');
  });

  it('rend le chat sans conversation', () => {
    const html = renderWithProviders(createElement(Chat), '/chat');
    expect(html).toContain('Démarrez la conversation');
    expect(html).toContain('Effacer la conversation');
    expect(html).toContain('Envoyer le message');
  });

  it('rend l’assistant de démarrage', () => {
    const html = renderWithProviders(
      createElement(Setup, { onComplete: () => {} }),
      '/parametres',
    );
    expect(html).toContain('Bienvenue dans NEXUS-01');
    expect(html).toContain('Fournisseur');
    expect(html).toContain('Tester');
    expect(html).toContain('Installer Obsidian');
  });

  it('rend les états de chargement des autres pages', () => {
    const models = renderWithProviders(createElement(Models), '/modeles');
    expect(models).toContain('animate-pulse');

    const settings = renderWithProviders(createElement(Settings), '/parametres');
    expect(settings).toContain('animate-pulse');

    const evolution = renderWithProviders(createElement(Evolution), '/evolution');
    expect(evolution).toContain('animate-pulse');

    const journal = renderWithProviders(createElement(Journal), '/journal');
    expect(journal).toContain('Tous');
    expect(journal).toContain('Tâches');
    expect(journal).toContain('0 entrée(s)');
  });
});
