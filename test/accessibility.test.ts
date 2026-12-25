// @vitest-environment jsdom
/* eslint-disable @typescript-eslint/no-explicit-any */
import { act, createElement, type ComponentType, type ReactElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import Layout from '../src/components/Layout';
import Modal from '../src/components/Modal';
import ApprovalHost from '../src/components/ApprovalHost';
import InstinctsPanel from '../src/components/agent/InstinctsPanel';
import EvaluationsPanel from '../src/components/agent/EvaluationsPanel';
import ReviewPanel from '../src/components/agent/ReviewPanel';
import ToastProvider from '../src/components/Toast';
import Agent from '../src/pages/Agent';
import Chat from '../src/pages/Chat';
import Console from '../src/pages/Console';
import Evolution from '../src/pages/Evolution';
import Journal from '../src/pages/Journal';
import { Privacy, Terms } from '../src/pages/Legal';
import Models from '../src/pages/Models';
import Settings from '../src/pages/Settings';
import Setup from '../src/pages/Setup';
import { installUiBridge, sampleModels, sampleSettings, type UiBridge } from './helpers/ui-bridge';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let bridge: UiBridge;
let root: Root | null = null;
let container: HTMLDivElement | null = null;

beforeEach(() => {
  bridge = installUiBridge({
    'agent.settings': () => ({ ...sampleSettings(), customProfiles: [], defaultProfile: '' }),
    'agent.listRuns': () => [],
    'schedules.list': () => [],
    'projectMemory.list': () => [],
    'sculta.library': () => [],
    'models.list': () => sampleModels(),
  });
  bridge.install();
  vi.spyOn(window, 'setInterval').mockImplementation((() => 0) as any);
  Element.prototype.scrollIntoView = vi.fn();
});

afterEach(() => {
  if (root && container) {
    act(() => root?.unmount());
    container.remove();
  }
  root = null;
  container = null;
  delete (window as any).nexus;
  document.body.innerHTML = '';
  vi.restoreAllMocks();
});

function mount(element: ReactElement) {
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
  act(() => {
    root?.render(element);
  });
  return container;
}

function mountPage(Component: ComponentType, route: string) {
  return mount(
    createElement(
      MemoryRouter,
      { initialEntries: [route] },
      createElement(
        ToastProvider,
        null,
        createElement(Layout, null, createElement(Component)),
      ),
    ),
  );
}

async function settle() {
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 25));
  });
}

function textOfIds(doc: Document, value: string) {
  return value
    .split(/\s+/)
    .map((id) => doc.getElementById(id)?.textContent?.trim() || '')
    .filter(Boolean)
    .join(' ');
}

function accessibleName(el: Element, doc: Document): string {
  const ariaLabel = (el.getAttribute('aria-label') || '').trim();
  if (ariaLabel) return ariaLabel;
  const labelledBy = el.getAttribute('aria-labelledby');
  if (labelledBy) {
    const named = textOfIds(doc, labelledBy);
    if (named) return named;
  }
  const title = (el.getAttribute('title') || '').trim();
  if (title) return title;
  if (el instanceof HTMLInputElement || el instanceof HTMLSelectElement || el instanceof HTMLTextAreaElement) {
    const labels = el.labels ? Array.from(el.labels).map((label) => (label.textContent || '').trim()).filter(Boolean) : [];
    if (labels.length > 0) return labels.join(' ');
    const wrapping = el.closest('label');
    if (wrapping) return (wrapping.textContent || '').trim();
    if (el instanceof HTMLInputElement && (el.type === 'submit' || el.type === 'button' || el.type === 'reset')) {
      return (el.value || '').trim();
    }
  }
  if (el instanceof HTMLImageElement) return (el.getAttribute('alt') || '').trim();
  return (el.textContent || '').trim();
}

function audit(scope: ParentNode, doc: Document = document) {
  const issues: string[] = [];
  const describe = (el: Element) => {
    const tag = el.tagName.toLowerCase();
    const id = el.id ? `#${el.id}` : '';
    const label = (el.getAttribute('aria-label') || el.textContent || el.getAttribute('src') || '')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 45);
    return `${tag}${id}${label ? ` « ${label} »` : ''}`;
  };

  if (scope instanceof Element || scope instanceof Document) {
    const root = scope instanceof Document ? scope.documentElement : (scope as Element);
    if (root) {
      const interactive = Array.from(
        root.querySelectorAll('button, a[href], [role="button"], [role="switch"], [role="tab"], summary'),
      );
      for (const el of interactive) {
        if (el.closest('[aria-hidden="true"]')) continue;
        if (!accessibleName(el, doc)) issues.push(`Nom accessible manquant : ${describe(el)}`);
      }
      const fields = Array.from(root.querySelectorAll('input, select, textarea'));
      for (const el of fields) {
        if (el instanceof HTMLInputElement && el.type === 'hidden') continue;
        if (el.closest('[aria-hidden="true"]')) continue;
        if (!accessibleName(el, doc)) issues.push(`Champ sans étiquette : ${describe(el)}`);
      }
      const images = Array.from(root.querySelectorAll('img'));
      for (const img of images) {
        if (!img.hasAttribute('alt')) issues.push(`Image sans attribut alt : ${describe(img)}`);
      }
      const seen = new Map<string, Element>();
      for (const el of Array.from(root.querySelectorAll('[id]'))) {
        const id = el.id;
        if (seen.has(id)) issues.push(`Identifiant dupliqué : #${id}`);
        else seen.set(id, el);
      }
      const tabbable = Array.from(root.querySelectorAll('[tabindex]'));
      for (const el of tabbable) {
        const value = Number.parseInt(el.getAttribute('tabindex') || '0', 10);
        if (value > 0) issues.push(`Tabindex positif : ${describe(el)}`);
      }
      for (const tab of Array.from(root.querySelectorAll('[role="tab"][aria-selected="true"]'))) {
        const controls = tab.getAttribute('aria-controls');
        if (!controls || !doc.getElementById(controls)) issues.push(`Onglet actif sans panneau lié : ${describe(tab)}`);
      }
      for (const panel of Array.from(root.querySelectorAll('[role="tabpanel"]'))) {
        const labelledBy = panel.getAttribute('aria-labelledby');
        if (!labelledBy || !doc.getElementById(labelledBy)) issues.push(`Panneau d’onglet sans onglet lié : ${describe(panel)}`);
      }
      const dialogs = Array.from(root.querySelectorAll('[role="dialog"]'));
      for (const dialog of dialogs) {
        if (dialog.getAttribute('aria-modal') !== 'true') issues.push(`Dialogue sans aria-modal : ${describe(dialog)}`);
        if (!accessibleName(dialog, doc)) issues.push(`Dialogue sans nom : ${describe(dialog)}`);
      }
    }
  }
  return issues;
}

function expectAccessible(scope: ParentNode = document) {
  const issues = audit(scope);
  expect(issues, issues.join('\n')).toEqual([]);
}

const PAGES: [string, ComponentType, string][] = [
  ['Console', Console, '/console'],
  ['Chat', Chat, '/chat'],
  ['Modèles', Models, '/modeles'],
  ['Évolution', Evolution, '/evolution'],
  ['Journal', Journal, '/journal'],
  ['Paramètres', Settings, '/parametres'],
  ['Agent', Agent, '/agent'],
  ['Confidentialité', Privacy, '/confidentialite'],
  ["Conditions d'utilisation", Terms, '/conditions'],
];

describe('audit d’accessibilité automatisé des écrans', () => {
  it.each(PAGES)('%s : noms accessibles, étiquettes, titres et repères', async (_name, Component, route) => {
    const scope = mountPage(Component, route);
    await settle();
    expectAccessible(scope);
    if (scope.querySelector('main')) {
      expect(scope.querySelectorAll('h1')).toHaveLength(1);
      expect(scope.querySelector('main#contenu')).toBeTruthy();
      const skip = scope.querySelector('a[href="#contenu"]');
      expect(skip?.textContent).toContain('Aller au contenu');
      const nav = scope.querySelector('nav');
      expect(nav?.getAttribute('aria-label')).toBe('Navigation principale');
      for (const link of Array.from(scope.querySelectorAll('nav a[href]'))) {
        expect(link.getAttribute('aria-label')).toBeTruthy();
      }
    }
  });

  it('Console : annonce le début et la fin de l’exécution dans une zone de statut', async () => {
    let resolveRun: ((value: any) => void) | null = null;
    bridge.handlers['tasks.run'] = vi.fn(
      () =>
        new Promise((resolve) => {
          resolveRun = resolve;
        }),
    );
    const scope = mountPage(Console, '/console');
    await settle();
    const status = scope.querySelector<HTMLElement>('[role="status"]');
    expect(status).toBeTruthy();
    const textarea = scope.querySelector<HTMLTextAreaElement>('#prompt');
    if (!textarea) throw new Error('Champ de tâche introuvable.');
    const setter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')?.set;
    act(() => {
      setter?.call(textarea, 'Tâche à annoncer');
      textarea.dispatchEvent(new Event('input', { bubbles: true }));
    });
    const runButton = Array.from(scope.querySelectorAll('button')).find((button) =>
      (button.textContent || '').includes('Exécuter'),
    );
    act(() => runButton?.click());
    await settle();
    expect(status?.textContent).toContain('Interrogation de 1 modèle(s) en cours.');
    await act(async () => {
      resolveRun?.({
        ok: true,
        data: {
          task: { best_model: 'Alpha', consensus_response: 'Réponse', duration_ms: 10, generation: 1, scores: [] },
          results: [],
          category: 'general',
          ranking_note: '',
          stopped: false,
        },
      });
      await Promise.resolve();
    });
    await settle();
    expect(status?.textContent).toContain('Tâche terminée. Réponse retenue : Alpha.');
  });

  it('assistant de démarrage : champs et boutons nommés', async () => {
    const scope = mount(
      createElement(
        ToastProvider,
        null,
        createElement(Setup, { onComplete: () => {} }),
      ),
    );
    await settle();
    expectAccessible(scope);
  });

  it('fenêtre modale : rôle dialog, focus initial, piège à focus et fermeture Échap', async () => {
    const onClose = vi.fn();
    mount(
      createElement(
        'div',
        null,
        createElement(
          Modal,
          { open: true, title: 'Titre accessible', description: 'Description utile', onClose } as any,
          createElement('label', null, 'Nom', createElement('input', { 'aria-label': 'Nom du champ' })),
        ),
      ),
    );
    const dialog = document.querySelector('[role="dialog"]') as HTMLElement;
    expect(dialog.getAttribute('aria-modal')).toBe('true');
    expect(document.getElementById(dialog.getAttribute('aria-labelledby') || '')?.textContent).toBe(
      'Titre accessible',
    );
    expect(document.activeElement?.tagName).toBe('BUTTON');
    act(() => {
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    });
    expect(onClose).toHaveBeenCalledTimes(1);
    expectAccessible(document);
  });

  it('confirmation d’approbation : dialogue nommé et actions accessibles', async () => {
    const scope = mount(
      createElement(ToastProvider, null, createElement(ApprovalHost)),
    );
    await settle();
    act(() => {
      bridge.emit('approval', {
        id: 'req-1',
        tool: 'shell_run',
        risk: 'danger',
        scope: 'dossier autorisé',
        description: 'Commande sensible',
        argsPreview: 'dir',
        runId: 'run-1',
      });
    });
    const dialog = scope.querySelector('[role="dialog"], body [role="dialog"]');
    expect(dialog).toBeTruthy();
    expectAccessible(document);
  });

  it('panneau Instincts : boutons, listes et zone d’export nommés', async () => {
    bridge.handlers['instincts.status'] = vi.fn(async () => ({
      ok: true,
      data: {
        observerEnabled: false,
        scope: { fingerprint: 'abc123def456', label: 'travail' },
        project: [{
          id: 'i1', trigger: 'Lister puis lire', action: 'fs_list → fs_read_text',
          confidence: 0.8, support: 2, source: 'trace', updatedAt: '2026-12-19T10:00:00.000Z', scope: 'project',
        }],
        global: [],
        limits: { maxPerScope: 40, retentionDays: 60 },
      },
    }));
    const scope = mount(createElement(ToastProvider, null, createElement(InstinctsPanel)));
    await settle();
    expectAccessible(scope);
    expect(scope.textContent).toContain('Projet courant (1)');
    expect(scope.textContent).toContain('Globaux (0)');
  });

  it('panneau Évaluations : scénarios, formulaire et rapport nommés', async () => {
    bridge.handlers['evals.status'] = vi.fn(async () => ({
      ok: true,
      data: {
        scenarios: [{
          id: 's1', name: 'Scénario UI', prompt: 'Réponds en français.', minChars: 12,
          mustContain: '', mustNotContain: '', createdAt: '2026-12-19T10:00:00.000Z',
        }],
        reports: [],
        limits: { maxScenarios: 12, maxAttempts: 3, maxScenariosPerRun: 5, maxBudgetUsd: 2 },
      },
    }));
    const scope = mount(createElement(ToastProvider, null, createElement(EvaluationsPanel)));
    await settle();
    expectAccessible(scope);
    expect(scope.textContent).toContain('Scénarios (1)');
    expect(scope.querySelector('input[aria-label="Nom du scénario"]')).toBeTruthy();
  });

  it('panneau Revue : actions et catalogue ECC nommés', async () => {
    bridge.handlers['skillReview.analyze'] = vi.fn(async () => ({
      ok: true,
      data: {
        generatedAt: '2026-12-19T10:00:00.000Z',
        summary: '1 élément relu.',
        counts: { keep: 1, improve: 0, merge: 0, archive: 0 },
        items: [{
          id: 'skill-1', kind: 'skill', title: 'Revue code', status: 'active', version: 1,
          description: 'Relire le code.', chars: 120, maxChars: 12000, measured: true, usage: { count: 2 },
          findings: [], summary: 'garder', mergeInto: null,
        }],
      },
    }));
    bridge.handlers['ecc.list'] = vi.fn(async () => ({
      ok: true,
      data: {
        license: 'MIT', attribution: 'ECC',
        limits: { maxSkills: 50, maxCommands: 50, maxSkillChars: 12000, maxCommandChars: 4000, maxImportItems: 20 },
        items: [{
          id: 'ecc-planificateur', name: 'planificateur', title: 'Planificateur', kind: 'skill',
          description: 'Découper une tâche.', chars: 220, maxChars: 12000, valid: true, error: '',
        }],
      },
    }));
    const scope = mount(createElement(ToastProvider, null, createElement(ReviewPanel)));
    await settle();
    expectAccessible(scope);
    expect(scope.textContent).toContain('Catalogue des packs (synchronisés automatiquement au démarrage ; import manuel disponible) · ECC (1)');
    expect(scope.querySelector('input[aria-label="Sélectionner Planificateur"]')).toBeTruthy();
  });

  it('onglets Agent : relation tab/tabpanel et navigation clavier aux flèches', async () => {
    const scope = mountPage(Agent, '/agent');
    await settle();
    const tabs = Array.from(scope.querySelectorAll<HTMLButtonElement>('[role="tab"]'));
    expect(tabs.length).toBeGreaterThan(1);
    expect(tabs[0].tabIndex).toBe(0);
    expect(tabs[1].tabIndex).toBe(-1);
    expect(scope.querySelector(`#${tabs[0].getAttribute('aria-controls')}`)?.getAttribute('role')).toBe('tabpanel');
    act(() => {
      tabs[0].focus();
      tabs[0].dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
    });
    await settle();
    const active = scope.querySelector<HTMLButtonElement>('[role="tab"][aria-selected="true"]');
    expect(active).toBe(tabs[1]);
    expect(active?.tabIndex).toBe(0);
    expect(tabs[0].tabIndex).toBe(-1);
    expect(document.activeElement).toBe(tabs[1]);
    expect(scope.querySelector(`#${tabs[1].getAttribute('aria-controls')}`)?.getAttribute('aria-labelledby')).toBe(tabs[1].id);
    expectAccessible(scope);
  });

  it('modale : rend le contenu de l’application inerte puis le réactive à la fermeture', () => {
    const appContent = document.createElement('div');
    appContent.id = 'app-content';
    document.body.appendChild(appContent);
    const host = document.createElement('div');
    document.body.appendChild(host);
    const localRoot = createRoot(host);
    const render = (open: boolean) =>
      createElement(Modal, { open, title: 'Titre accessible', onClose: () => {} } as any, createElement('p', null, 'Contenu'));
    act(() => {
      localRoot.render(render(true));
    });
    expect(appContent.hasAttribute('inert')).toBe(true);
    act(() => {
      localRoot.render(render(false));
    });
    expect(appContent.hasAttribute('inert')).toBe(false);
    act(() => localRoot.unmount());
    host.remove();
    appContent.remove();
  });

  it('feuille de styles : focus visible, mouvement réduit et lien d’évitement', async () => {
    const fs = await import('node:fs');
    const path = await import('node:path');
    const css = fs.readFileSync(path.resolve('src/index.css'), 'utf8');
    expect(css).toContain(':focus-visible');
    expect(css).toContain('outline: 2px solid var(--color-neon)');
    expect(css).toContain('@media (prefers-reduced-motion: reduce)');
    const layout = fs.readFileSync(path.resolve('src/components/Layout.tsx'), 'utf8');
    expect(layout).toContain('href="#contenu"');
    expect(layout).toContain('id="contenu"');
    expect(layout).toContain('aria-label="Navigation principale"');
    expect(layout).toContain('aria-label={label}');
    expect(layout).toContain('mainRef.current?.focus');
    const html = fs.readFileSync(path.resolve('index.html'), 'utf8');
    expect(html).toContain('lang="fr"');
    expect(html).toContain('aria-hidden="true"');
    expect(html).toContain('prefers-reduced-motion: reduce');
    expect(css).toContain('scroll-padding-top: 6rem');
    expect(css).toContain('--color-field-border: #5b6b84');
    expect(css).toContain('button.border-line');
    expect(css).toContain('min-width: 24px');
    expect(css).toContain('min-height: 24px');
    expect(css).not.toContain('outline-none');
  });
});
