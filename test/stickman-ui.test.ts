// @vitest-environment jsdom
/* eslint-disable @typescript-eslint/no-explicit-any */
import { act, createElement, type ReactElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import ToastProvider from '../src/components/Toast';
import EvaluationsPanel from '../src/components/agent/EvaluationsPanel';
import ReviewPanel from '../src/components/agent/ReviewPanel';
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

function mount(element: ReactElement) {
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
  act(() => root?.render(createElement(ToastProvider, null, element)));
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

function emptyCatalog(attribution: string, license = 'MIT') {
  return {
    license,
    attribution,
    manifestStatus: { ok: true, problems: [], checked: 0, total: 0 },
    items: [],
    limits: { maxSkills: 50, maxCommands: 50, maxSkillChars: 12000, maxCommandChars: 4000, maxImportItems: 20 },
  };
}

describe('Pack Stickman dans l’onglet Revue', () => {
  it('affiche le catalogue Stickman et importe la sélection par le même chemin que les autres packs', async () => {
    bridge.handlers['skillReview.analyze'] = vi.fn(async () => ({
      ok: true,
      data: { generatedAt: '', items: [], counts: { keep: 0, improve: 0, merge: 0, archive: 0 }, summary: 'Aucune compétence ou commande active.' },
    }));
    bridge.handlers['ecc.list'] = vi.fn(async () => ({ ok: true, data: emptyCatalog('ECC') }));
    bridge.handlers['enquete.list'] = vi.fn(async () => ({ ok: true, data: emptyCatalog('Decepticon', 'Apache-2.0') }));
    bridge.handlers['aas.list'] = vi.fn(async () => ({ ok: true, data: emptyCatalog('AAS', 'Licences mixtes (voir NOTICE)') }));
    bridge.handlers['design.list'] = vi.fn(async () => ({ ok: true, data: emptyCatalog('Adapté de Design DNA (OzyAcc)') }));
    bridge.handlers['stickman.list'] = vi.fn(async () => ({
      ok: true,
      data: {
        license: 'MIT',
        attribution: 'Adapté de Stickman Video Director (doorlessai)',
        manifestStatus: { ok: true, problems: [], checked: 2, total: 2 },
        items: [
          { id: 'skill:cadrage-video-stickman', name: 'cadrage-video-stickman', title: 'Cadrer une vidéo stickman', kind: 'skill', description: 'Cadre une vidéo stickman.', chars: 100, maxChars: 12000, valid: true, error: '' },
          { id: 'command:video-stickman', name: 'video-stickman', title: '/video-stickman', kind: 'command', description: 'Porte d’entrée vidéo stickman.', chars: 80, maxChars: 4000, valid: true, error: '' },
        ],
        limits: { maxSkills: 50, maxCommands: 50, maxSkillChars: 12000, maxCommandChars: 4000, maxImportItems: 20 },
      },
    }));
    const stickmanImport = vi.fn(async (ids: string[]) => ({
      ok: true,
      data: { imported: ids.map((id) => ({ name: id.split(':')[1] })), skipped: [], errors: [], attribution: 'Stickman Video Director' },
    }));
    const designImport = vi.fn(async () => ({ ok: true, data: { imported: [], skipped: [], errors: [], attribution: 'Design DNA' } }));
    bridge.handlers['stickman.importItems'] = stickmanImport;
    bridge.handlers['design.importItems'] = designImport;

    mount(createElement(ReviewPanel));
    await flush(15);
    expect(document.body.textContent).toContain('Pack Stickman (2)');
    expect(document.body.textContent).toContain('Pack Stickman Vidéo adapté');
    expect(document.body.textContent).toContain('Pack Stickman · compétence');
    expect(document.body.textContent).toContain('/video-stickman');

    const checkbox = Array.from(document.querySelectorAll('input[type="checkbox"]')).find((el) =>
      el.getAttribute('aria-label') === 'Sélectionner Cadrer une vidéo stickman',
    ) as HTMLInputElement;
    expect(checkbox).toBeTruthy();
    await click(checkbox);
    await click(buttonByText('Importer la sélection (1)'));
    await flush(10);
    expect(stickmanImport.mock.calls[0]?.[0]).toEqual(['skill:cadrage-video-stickman']);
    expect(designImport).not.toHaveBeenCalled();
    expect(document.body.textContent).toContain('cadrage-video-stickman : importé');
    expect(document.body.textContent).toContain('1 importé(s), 0 ignoré(s), 0 erreur(s).');
  });
});

describe('Scénario Stickman dans l’onglet Évaluations', () => {
  it('ajoute « Portes d’approbation » après clic, sans ajout automatique', async () => {
    const scenario = {
      id: 'eval-sc-stickman',
      name: 'Stickman - Portes d’approbation',
      prompt: 'Explique les portes d’approbation.',
      minChars: 180,
      mustContain: '',
      mustNotContain: '',
      mustContainAll: ['aperçu', 'accord', 'licence', 'budget'],
      createdAt: '2026-12-20T10:00:00.000Z',
      updatedAt: '2026-12-20T10:00:00.000Z',
      builtin: false,
    };
    let status: any = {
      scenarios: [{
        id: 's1', name: 'Scénario 1', prompt: 'Réponds en français.', minChars: 12,
        mustContain: '', mustNotContain: '', createdAt: '2026-12-19T10:00:00.000Z',
      }],
      reports: [],
      limits: { maxScenarios: 50, maxAttempts: 3, maxScenariosPerRun: 25, maxBudgetUsd: 2 },
    };
    let created = 0;
    bridge.handlers['evals.status'] = vi.fn(async () => ({ ok: true, data: status }));
    bridge.handlers['stickman.evaluationScenario'] = vi.fn(async () => {
      created += 1;
      const isNew = created === 1;
      if (isNew) status = { ...status, scenarios: [...status.scenarios, scenario] };
      return { ok: true, data: { created: isNew, scenario } };
    });
    mount(createElement(EvaluationsPanel));
    await flush(15);
    expect(document.body.textContent).toContain('Scénario Stickman (manuel)');
    expect(document.body.textContent).not.toContain('Stickman - Portes d’approbation');
    expect(bridge.handlers['stickman.evaluationScenario']).not.toHaveBeenCalled();

    const addButton = buttonByText('Ajouter « Portes d’approbation »');
    await click(addButton);
    await flush(10);
    expect(bridge.handlers['stickman.evaluationScenario']).toHaveBeenCalledTimes(1);
    expect(document.body.textContent).toContain('Scénarios (2)');
    expect(document.body.textContent).toContain('contient aussi aperçu, accord, licence, budget');
    expect(document.body.textContent).toContain('Scénario « Portes d’approbation » ajouté.');

    await click(addButton);
    await flush(10);
    expect(bridge.handlers['stickman.evaluationScenario']).toHaveBeenCalledTimes(2);
    expect(document.body.textContent).toContain('déjà présent');
    expect(document.body.textContent).toContain('Scénarios (2)');
  });
});
