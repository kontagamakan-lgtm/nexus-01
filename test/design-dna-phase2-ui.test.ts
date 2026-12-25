// @vitest-environment jsdom
/* eslint-disable @typescript-eslint/no-explicit-any */
import { act, createElement, type ReactElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import ToastProvider from '../src/components/Toast';
import EvaluationsPanel from '../src/components/agent/EvaluationsPanel';
import ReviewPanel from '../src/components/agent/ReviewPanel';
import DesignPassportsPanel from '../src/components/agent/DesignPassportsPanel';
import { installUiBridge, type UiBridge } from './helpers/ui-bridge';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let bridge: UiBridge;
let root: Root | null = null;
let container: HTMLDivElement | null = null;

beforeEach(() => {
  bridge = installUiBridge();
  bridge.install();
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

function mount(element: ReactElement): HTMLDivElement {
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
  act(() => {
    root?.render(createElement(ToastProvider, null, element));
  });
  return container;
}

async function flush(ms = 10) {
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, ms));
  });
}

async function click(el: Element) {
  await act(async () => {
    (el as HTMLElement).click();
  });
  await flush(5);
}

function buttonByText(label: string | RegExp, scope: ParentNode = document): HTMLButtonElement {
  const found = Array.from(scope.querySelectorAll('button')).find((item) => {
    const text = (item.textContent || '').trim();
    return typeof label === 'string' ? text === label : label.test(text);
  });
  if (!found) throw new Error(`Bouton introuvable : ${String(label)}`);
  return found as HTMLButtonElement;
}

async function setField(el: HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement, value: string) {
  const proto = el instanceof HTMLTextAreaElement
    ? HTMLTextAreaElement.prototype
    : el instanceof HTMLSelectElement
      ? HTMLSelectElement.prototype
      : HTMLInputElement.prototype;
  const setter = Object.getOwnPropertyDescriptor(proto, 'value')?.set;
  await act(async () => {
    if (setter) setter.call(el, value);
    else el.value = value;
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
  });
}

function byLabel(label: string): HTMLElement {
  const found = Array.from(document.querySelectorAll('input, select, textarea')).find(
    (el) => el.getAttribute('aria-label') === label,
  );
  if (!found) throw new Error(`Champ introuvable : ${label}`);
  return found as HTMLElement;
}

function passportSample(overrides: Record<string, unknown> = {}) {
  return {
    id: 'psp-1',
    name: 'Affiche NEXUS',
    version: '1.2.0',
    owner: 'Atelier',
    maturity: 'structuré',
    canvas: '1080 × 1350, affiche',
    renderer: 'Chromium 159',
    license: 'MIT',
    source: '',
    referenceHash: '',
    model: 'Titre principal en haut.',
    decisions: ['Titre ancré à gauche'],
    limits: ['Police exacte inconnue'],
    proofs: ['Capture fournie'],
    storage: 'artifact',
    notePath: '',
    createdAt: '2026-12-20T10:00:00.000Z',
    ...overrides,
  };
}

function evalStatus(withDesign = false) {
  const scenarios = [
    { id: 's1', name: 'Scénario 1', prompt: 'Réponds en français.', minChars: 12, mustContain: '', mustNotContain: '', createdAt: '2026-12-19T10:00:00.000Z', updatedAt: '2026-12-19T10:00:00.000Z', builtin: true },
  ];
  if (withDesign) {
    scenarios.push({
      id: 'eval-sc-design', name: 'Design DNA - Fidélité visuelle', prompt: 'Sépare les statuts.',
      minChars: 160, mustContain: '', mustNotContain: '', mustContainAll: ['observé', 'mesuré', 'déduit', 'inconnu'],
      createdAt: '2026-12-20T10:00:00.000Z', updatedAt: '2026-12-20T10:00:00.000Z', builtin: false,
    } as any);
  }
  return { scenarios, reports: [], limits: { maxScenarios: 50, maxAttempts: 3, maxScenariosPerRun: 25, maxBudgetUsd: 2 } };
}

describe('Design DNA phase 2 : interface', () => {
  it('ajoute le scénario « Fidélité visuelle » après clic, sans toucher aux scénarios par défaut', async () => {
    let status = evalStatus();
    const designScenario = {
      id: 'eval-sc-design', name: 'Design DNA - Fidélité visuelle',
      prompt: 'Sépare observé, mesuré, déduit et inconnu.', minChars: 160,
      mustContain: '', mustNotContain: '', mustContainAll: ['observé', 'mesuré', 'déduit', 'inconnu'],
      createdAt: '2026-12-20T10:00:00.000Z',
    };
    let created = 0;
    bridge.handlers['evals.status'] = vi.fn(async () => ({ ok: true, data: status }));
    bridge.handlers['design.visualScenario'] = vi.fn(async () => {
      created += 1;
      const isNew = created === 1;
      if (isNew) status = evalStatus(true);
      return { ok: true, data: { created: isNew, scenario: designScenario } };
    });
    mount(createElement(EvaluationsPanel));
    await flush(15);
    expect(document.body.textContent).toContain('Scénarios (1)');
    expect(document.body.textContent).not.toContain('Design DNA - Fidélité visuelle');
    expect(bridge.handlers['design.visualScenario']).not.toHaveBeenCalled();

    const addButton = buttonByText('Ajouter « Fidélité visuelle »');
    await click(addButton);
    await flush(10);
    expect(bridge.handlers['design.visualScenario']).toHaveBeenCalledTimes(1);
    expect(document.body.textContent).toContain('Scénarios (2)');
    expect(document.body.textContent).toContain('contient aussi observé, mesuré, déduit, inconnu');
    expect(document.body.textContent).toContain('Scénario « Fidélité visuelle » ajouté.');

    await click(addButton);
    await flush(10);
    expect(bridge.handlers['design.visualScenario']).toHaveBeenCalledTimes(2);
    expect(document.body.textContent).toContain('déjà présent');
    expect(document.body.textContent).toContain('Scénarios (2)');
  });

  it('enregistre un passeport, affiche ses preuves et recherche par mots', async () => {
    let items = [passportSample()];
    const save = vi.fn(async (payload: any) => {
      const saved = passportSample({
        id: 'psp-2',
        ...payload,
        decisions: String(payload.decisions || '').split('\n').filter(Boolean),
        limits: String(payload.limits || '').split('\n').filter(Boolean),
        proofs: String(payload.proofs || '').split('\n').filter(Boolean),
      });
      items = [saved, ...items];
      return { ok: true, data: saved };
    });
    const list = vi.fn(async (payload?: { query?: string }) => {
      const query = String(payload?.query || '').toLowerCase();
      const matched = query
        ? items.filter((item) => `${item.name} ${item.limits.join(' ')} ${item.decisions.join(' ')}`.toLowerCase().includes(query))
        : items;
      return { ok: true, data: { items: matched, total: items.length, matched: matched.length, obsidianEnabled: true, limits: { maxPassports: 100 } } };
    });
    bridge.handlers['design.passportsList'] = list;
    bridge.handlers['design.passportsSave'] = save;

    mount(createElement(DesignPassportsPanel));
    await flush(15);
    expect(document.body.textContent).toContain('Passeports de modèles Design DNA (1)');
    expect(document.body.textContent).toContain('Affiche NEXUS');
    expect(document.body.textContent).toContain('Décisions');
    expect(document.body.textContent).toContain('Titre ancré à gauche');
    expect(document.body.textContent).toContain('Police exacte inconnue');
    expect(document.body.textContent).toContain('Capture fournie');

    await setField(byLabel('Nom du modèle Design DNA') as HTMLInputElement, 'Landing sobre');
    await setField(byLabel('Version du modèle') as HTMLInputElement, '0.9.0');
    await setField(byLabel('Propriétaire du modèle') as HTMLInputElement, 'Atelier');
    await setField(byLabel('Maturité du modèle') as HTMLSelectElement, 'brouillon');
    await setField(byLabel('Canvas du modèle') as HTMLInputElement, '1440 × 900');
    await setField(byLabel('Rendu épinglé') as HTMLInputElement, 'non vérifié');
    await setField(byLabel('Licence du modèle') as HTMLInputElement, 'CC BY 4.0');
    await setField(byLabel('Stockage du passeport') as HTMLSelectElement, 'obsidian');
    await setField(byLabel('Modèle Design DNA') as HTMLTextAreaElement, 'Une seule colonne.');
    await setField(byLabel('Décisions Design DNA') as HTMLTextAreaElement, 'Colonne unique\nBouton cyan');
    await setField(byLabel('Limites Design DNA') as HTMLTextAreaElement, 'Police inconnue');
    await setField(byLabel('Preuves Design DNA') as HTMLTextAreaElement, 'Note Obsidian');
    await click(buttonByText('Enregistrer le passeport'));
    await flush(15);
    expect(save).toHaveBeenCalledWith({
      name: 'Landing sobre', version: '0.9.0', owner: 'Atelier', maturity: 'brouillon',
      canvas: '1440 × 900', renderer: 'non vérifié', license: 'CC BY 4.0', storage: 'obsidian',
      model: 'Une seule colonne.', decisions: 'Colonne unique\nBouton cyan', limits: 'Police inconnue', proofs: 'Note Obsidian',
    });
    expect(document.body.textContent).toContain('Passeport enregistré : Landing sobre (0.9.0).');
    expect(document.body.textContent).toContain('Passeport Design DNA enregistré.');
    expect(document.body.textContent).toContain('Passeports de modèles Design DNA (2)');
    expect(document.body.textContent).toContain('Landing sobre');
    expect(document.body.textContent).toContain('Note Obsidian');
    expect((byLabel('Nom du modèle Design DNA') as HTMLInputElement).value).toBe('');

    await setField(byLabel('Rechercher un passeport') as HTMLInputElement, 'police inconnue');
    await click(buttonByText('Rechercher'));
    await flush(10);
    expect(list).toHaveBeenLastCalledWith({ query: 'police inconnue' });
    expect(document.body.textContent).toContain('Landing sobre');
    expect(document.body.textContent).not.toContain('Affiche NEXUS');
  });

  it('signale les erreurs de chargement et d’enregistrement d’un passeport', async () => {
    bridge.handlers['design.passportsList'] = vi.fn(async () => ({ ok: false, error: { code: 'TEST', message: 'Passeports indisponibles' } }));
    mount(createElement(DesignPassportsPanel));
    await flush(15);
    expect(document.body.textContent).toContain('Aucun passeport enregistré.');
    expect(document.body.textContent).toContain('Passeports indisponibles');
    expect(buttonByText('Enregistrer le passeport').disabled).toBe(true);

    bridge.handlers['design.passportsSave'] = vi.fn(async () => ({ ok: false, error: { code: 'TEST', message: 'Passeport refusé' } }));
    await setField(byLabel('Nom du modèle Design DNA') as HTMLInputElement, 'Test');
    await click(buttonByText('Enregistrer le passeport'));
    expect(document.body.textContent).toContain('Passeport refusé');
  });

  it('intègre les passeports dans Revue sans créer de treizième onglet', async () => {
    bridge.handlers['skillReview.analyze'] = vi.fn(async () => ({
      ok: true,
      data: { generatedAt: '', items: [], counts: { keep: 0, improve: 0, merge: 0, archive: 0 }, summary: 'Aucune compétence ou commande active.' },
    }));
    mount(createElement(ReviewPanel));
    await flush(15);
    expect(document.body.textContent).toContain('Passeports de modèles Design DNA (0)');
    expect(document.body.textContent).toContain('Aucun passeport enregistré.');
  });
});
