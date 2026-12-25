// @vitest-environment jsdom
/* eslint-disable @typescript-eslint/no-explicit-any */
import { act, createElement, type ReactElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import ToastProvider from '../src/components/Toast';
import InstinctsPanel from '../src/components/agent/InstinctsPanel';
import EvaluationsPanel from '../src/components/agent/EvaluationsPanel';
import ReviewPanel from '../src/components/agent/ReviewPanel';
import ContratsPanel from '../src/components/agent/ContratsPanel';
import { installUiBridge, type UiBridge } from './helpers/ui-bridge';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const fail = (message: string) => vi.fn(async () => ({ ok: false, error: { code: 'TEST', message } }));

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

function buttonByText(label: string | RegExp, scope: ParentNode = document): HTMLButtonElement {
  const found = Array.from(scope.querySelectorAll('button')).find((item) => {
    const text = (item.textContent || '').trim();
    return typeof label === 'string' ? text === label : label.test(text);
  });
  if (!found) throw new Error(`Bouton introuvable : ${String(label)}`);
  return found as HTMLButtonElement;
}

async function click(el: Element) {
  await act(async () => {
    (el as HTMLElement).click();
  });
  await flush(5);
}

async function clickButton(label: string | RegExp, scope: ParentNode = document) {
  await click(buttonByText(label, scope));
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

function byText(selector: string, text: string): HTMLElement {
  const found = Array.from(document.querySelectorAll(selector)).find((el) =>
    (el.textContent || '').includes(text),
  );
  if (!found) throw new Error(`Élément introuvable : ${selector} « ${text} »`);
  return found as HTMLElement;
}

function instinctSample(id: string, scope = 'project') {
  return {
    id,
    scope,
    trigger: 'Lister puis lire un fichier',
    action: 'fs_list → fs_read_text',
    confidence: 0.8,
    support: 2,
    source: 'trace',
    updatedAt: '2026-12-19T10:00:00.000Z',
  };
}

function evalStatus() {
  return {
    scenarios: [
      { id: 's1', name: 'Scénario 1', prompt: 'Réponds en français.', minChars: 12, mustContain: '', mustNotContain: '', createdAt: '2026-12-19T10:00:00.000Z' },
      { id: 's2', name: 'Scénario 2', prompt: 'Explique la méthode.', minChars: 20, mustContain: 'étapes', mustNotContain: '', createdAt: '2026-12-19T10:00:00.000Z' },
    ],
    reports: [{
      id: 'eval-old', at: '2026-12-18T10:00:00.000Z', proposalId: 'prop-1',
      summary: { passAtK: 1, passPowerK: 1, costUsd: 0.002, calls: 2 },
    }],
    limits: { maxScenarios: 12, maxAttempts: 3, maxScenariosPerRun: 5, maxBudgetUsd: 2 },
  };
}

describe('InstinctsPanel', () => {
  it('analyse, promeut, oublie et exporte sans trace brute', async () => {
    let status = {
      observerEnabled: true,
      scope: { fingerprint: 'abc123def456', label: 'travail' },
      project: [instinctSample('i1'), instinctSample('i2')],
      global: [instinctSample('g1', 'global')],
      limits: { maxPerScope: 40, retentionDays: 60 },
    };
    bridge.handlers['instincts.status'] = vi.fn(async () => ({ ok: true, data: status }));
    bridge.handlers['instincts.scan'] = vi.fn(async () => ({
      ok: true, data: { message: 'Analyse terminée.', added: ['a'], updated: ['b', 'c'] },
    }));
    bridge.handlers['instincts.observe'] = vi.fn(async () => ({
      ok: true, data: { message: 'Observation terminée.' },
    }));
    bridge.handlers['instincts.promote'] = vi.fn(async (id: string) => ({
      ok: true, data: { moved: id === 'i1', id },
    }));
    bridge.handlers['instincts.forget'] = vi.fn(async (id: string) => ({
      ok: true, data: { removed: id === 'i2', id },
    }));
    bridge.handlers['instincts.exportData'] = vi.fn(async () => ({
      ok: true, data: { format: 'nexus-instincts-v1', project: [instinctSample('i1')], global: [] },
    }));
    mount(createElement(InstinctsPanel));
    await flush(15);
    expect(document.body.textContent).toContain('Projet courant (2)');
    expect(document.body.textContent).toContain('Globaux (1)');
    expect(document.body.textContent).toContain('Confiance 80 %');
    expect(buttonByText('Observateur LLM').disabled).toBe(false);

    await clickButton('Analyser les traces');
    expect(document.body.textContent).toContain('Analyse terminée. 1 ajouté(s), 2 mis à jour.');

    await clickButton('Observateur LLM');
    expect(document.body.textContent).toContain('Observation terminée.');

    const projectRows = Array.from(document.querySelectorAll('li')).filter((li) => li.textContent?.includes('Promouvoir'));
    expect(projectRows).toHaveLength(2);
    await click(buttonByText('Promouvoir', projectRows[0]));
    expect(bridge.handlers['instincts.promote']).toHaveBeenCalledWith('i1');
    expect(document.body.textContent).toContain('Instinct promu en global.');
    await click(buttonByText('Promouvoir', projectRows[1]));
    expect(document.body.textContent).toContain('Instinct déjà global.');

    await click(buttonByText('Oublier', projectRows[1]));
    expect(document.body.textContent).toContain('Instinct oublié.');
    await click(buttonByText('Oublier', projectRows[0]));
    expect(document.body.textContent).toContain('Instinct introuvable.');

    await clickButton('Exporter');
    const exported = document.querySelector('textarea[aria-label="Export des instincts"]') as HTMLTextAreaElement;
    expect(exported.value).toContain('nexus-instincts-v1');
    expect(exported.value).not.toContain('run_started');
    status = { ...status };
  });

  it('affiche les états vides et les erreurs d’action', async () => {
    bridge.handlers['instincts.status'] = vi.fn(async () => ({
      ok: true,
      data: {
        observerEnabled: false,
        scope: null,
        project: [],
        global: [],
        limits: { maxPerScope: 40, retentionDays: 60 },
      },
    }));
    bridge.handlers['instincts.scan'] = fail('Analyse impossible');
    mount(createElement(InstinctsPanel));
    await flush(15);
    expect(document.body.textContent).toContain('Aucun instinct pour ce projet.');
    expect(document.body.textContent).toContain('Aucun instinct global.');
    expect(document.body.textContent).toContain('aucun dossier autorisé');
    expect(buttonByText('Observateur LLM').disabled).toBe(true);
    await clickButton('Analyser les traces');
    expect(document.body.textContent).toContain('Analyse impossible');
  });

  it('signale une erreur de chargement initiale', async () => {
    bridge.handlers['instincts.status'] = fail('Statut indisponible');
    mount(createElement(InstinctsPanel));
    await flush(15);
    expect(document.body.textContent).toContain('Statut indisponible');
  });
});

describe('EvaluationsPanel', () => {
  it('sélectionne, ajoute, supprime et lance une évaluation avec rapport', async () => {
    let status = evalStatus();
    bridge.handlers['evals.status'] = vi.fn(async () => ({ ok: true, data: status }));
    bridge.handlers['evals.saveScenario'] = vi.fn(async (input: any) => {
      status = {
        ...status,
        scenarios: [...status.scenarios, { id: 's3', ...input, createdAt: '2026-12-19T11:00:00.000Z' }],
      };
      return { ok: true, data: { id: 's3', ...input } };
    });
    bridge.handlers['evals.removeScenario'] = vi.fn(async (id: string) => {
      status = { ...status, scenarios: status.scenarios.filter((row) => row.id !== id) };
      return { ok: true, data: { removed: true, id } };
    });
    bridge.handlers['evals.run'] = vi.fn(async () => ({
      ok: true,
      data: {
        id: 'eval-1', at: '2026-12-19T12:00:00.000Z', proposalId: 'prop-1', candidateTitle: 'Candidat A',
        summary: { passAtK: 1, passPowerK: 1, costUsd: 0.0042, tokens: 100, calls: 3, durationMs: 50, avgLatencyMs: 20, judgeUsed: false },
        stopped: '',
        results: [{
          scenarioId: 's1', name: 'Scénario 1', passCount: 1, attempts: [{ ok: true }],
          passAtK: true, passPowerK: true,
        }],
      },
    }));
    mount(createElement(EvaluationsPanel));
    await flush(15);
    expect(document.body.textContent).toContain('Scénarios (2)');
    expect(document.body.textContent).toContain('Historique (1)');
    expect((byLabel('Nom du scénario') as HTMLInputElement).value).toBe('');

    await click(byText('label', 'Juge LLM optionnel'));
    const selects = document.querySelectorAll('select');
    await setField(selects[0] as HTMLSelectElement, '2');
    const budget = Array.from(document.querySelectorAll('input')).find((el) => el.type === 'number') as HTMLInputElement;
    await setField(budget, '0.5');
    await setField(byLabel('Nom du scénario') as HTMLInputElement, 'Scénario UI');
    await setField(byLabel('Invite du scénario') as HTMLTextAreaElement, 'Donne une réponse complète.');
    await setField(byLabel('Texte attendu') as HTMLInputElement, 'réponse');
    await setField(byLabel('Texte exclu') as HTMLInputElement, 'erreur');
    await setField(byLabel('Longueur minimale') as HTMLInputElement, '24');
    await clickButton('Enregistrer le scénario');
    expect(bridge.handlers['evals.saveScenario']).toHaveBeenCalledWith({
      name: 'Scénario UI',
      prompt: 'Donne une réponse complète.',
      mustContain: 'réponse',
      mustNotContain: 'erreur',
      minChars: 24,
    });
    await flush(10);
    expect(document.body.textContent).toContain('Scénarios (3)');

    await click(document.querySelector('button[aria-label="Supprimer Scénario 2"]') as HTMLElement);
    expect(bridge.handlers['evals.removeScenario']).toHaveBeenCalledWith('s2');
    await flush(10);
    expect(document.body.textContent).toContain('Scénarios (2)');

    await clickButton('Lancer l’évaluation');
    await flush(10);
    expect(bridge.handlers['evals.run']).toHaveBeenCalled();
    const runArg = bridge.handlers['evals.run'].mock.calls[0][0];
    expect(runArg.useJudge).toBe(true);
    expect(runArg.attempts).toBe(2);
    expect(runArg.maxBudgetUsd).toBe(0.5);
    expect(document.body.textContent).toContain('pass@k : 100 %');
    expect(document.body.textContent).toContain('0.0042 $');
    expect(document.body.textContent).toContain('3 appel(s)');
    expect(document.body.textContent).toContain('Candidat A');
    expect(document.body.textContent).toContain('Scénario 1 : 1/1 réussi(s)');
  });

  it('gère les erreurs de chargement, d’enregistrement et d’exécution', async () => {
    bridge.handlers['evals.status'] = vi.fn(async () => ({ ok: true, data: evalStatus() }));
    bridge.handlers['evals.run'] = fail('Budget refusé');
    mount(createElement(EvaluationsPanel));
    await flush(15);
    await setField(byLabel('Nom du scénario') as HTMLInputElement, 'Test');
    await setField(byLabel('Invite du scénario') as HTMLTextAreaElement, 'Réponds.');
    await clickButton('Lancer l’évaluation');
    expect(document.body.textContent).toContain('Budget refusé');
    bridge.handlers['evals.saveScenario'] = fail('Scénario refusé');
    await clickButton('Enregistrer le scénario');
    expect(document.body.textContent).toContain('Scénario refusé');
    bridge.handlers['evals.status'] = fail('Statut évaluations indisponible');
    bridge.handlers['evals.saveScenario'] = vi.fn(async () => ({ ok: true, data: {} }));
    await clickButton('Enregistrer le scénario');
    await flush(10);
    expect(document.body.textContent).toContain('Statut évaluations indisponible');
  });

  it('signale une erreur de chargement initiale des évaluations', async () => {
    bridge.handlers['evals.status'] = fail('Évaluations indisponibles');
    mount(createElement(EvaluationsPanel));
    await flush(15);
    expect(document.body.textContent).toContain('Évaluations indisponibles');
  });
});

describe('ReviewPanel', () => {
  function reviewReport() {
    return {
      generatedAt: '2026-12-19T10:00:00.000Z',
      summary: '2 éléments relus.',
      counts: { keep: 1, improve: 0, merge: 1, archive: 0 },
      items: [
        {
          id: 'skill-1', kind: 'skill', title: 'Planificateur', status: 'active', version: 2,
          description: 'Découpe une tâche.', chars: 120, maxChars: 12000, measured: true, usage: { count: 3 },
          findings: [{ code: 'dup', message: 'Doublon possible.' }], summary: 'fusionner',
          mergeInto: { id: 'skill-2', name: 'Planification' },
          llm: { recommendation: 'merge', reason: 'Proche de Planification.' },
        },
        {
          id: 'cmd-1', kind: 'command', title: 'Résumé', status: 'active', version: 1,
          description: 'Résume un document.', chars: 80, maxChars: 4000, measured: false, usage: { count: 0 },
          findings: [], summary: 'garder', mergeInto: null, llm: null,
        },
        {
          id: 'skill-old', kind: 'skill', title: 'Ancienne', status: 'archived', version: 1,
          description: 'Archive.', chars: 50, maxChars: 12000, measured: true, usage: { count: 0 },
          findings: [], summary: 'archiver', mergeInto: null,
        },
      ],
    };
  }

  function catalog() {
    return {
      license: 'MIT', attribution: 'ECC',
      limits: { maxSkills: 50, maxCommands: 50, maxSkillChars: 12000, maxCommandChars: 4000, maxImportItems: 20 },
      items: [
        { id: 'skill:planificateur', name: 'planificateur', title: 'Planificateur', kind: 'skill', description: 'Planifie.', chars: 220, maxChars: 12000, valid: true, error: '' },
        { id: 'command:revue', name: 'revue', title: 'Revue', kind: 'command', description: 'Relit.', chars: 120, maxChars: 4000, valid: true, error: '' },
        { id: 'skill:limite', name: 'limite', title: 'Limite', kind: 'skill', description: 'Limite atteinte.', chars: 100, maxChars: 12000, valid: true, error: '' },
        { id: 'skill:existe', name: 'existe', title: 'Existe', kind: 'skill', description: 'Déjà présent.', chars: 100, maxChars: 12000, valid: true, error: '' },
        { id: 'skill:autre', name: 'autre', title: 'Autre', kind: 'skill', description: 'Entrée existante.', chars: 100, maxChars: 12000, valid: true, error: '' },
        { id: 'skill:invalide', name: 'invalide', title: 'Invalide', kind: 'skill', description: 'Cassé.', chars: 10, maxChars: 12000, valid: false, error: 'Nom invalide' },
      ],
    };
  }

  it('analyse, applique, importe au cas par cas et lance la revue LLM', async () => {
    bridge.handlers['skillReview.analyze'] = vi.fn(async () => ({ ok: true, data: reviewReport() }));
    bridge.handlers['ecc.list'] = vi.fn(async () => ({ ok: true, data: catalog() }));
    bridge.handlers['skillReview.apply'] = vi.fn(async () => ({ ok: true, data: {} }));
    bridge.handlers['skillReview.llm'] = vi.fn(async () => ({
      ok: true,
      data: {
        ...reviewReport(),
        llm: { at: '2026-12-19T11:00:00.000Z', model: 'modele-a', costUsd: 0.0012, message: 'Revue LLM terminée.', suggestions: [] },
      },
    }));
    let importCalls = 0;
    bridge.handlers['ecc.importItems'] = vi.fn(async (ids: string[]) => {
      importCalls += 1;
      if (ids.length === 1 && ids[0] === 'skill:planificateur') {
        return importCalls === 1
          ? { ok: true, data: { imported: [{ name: 'planificateur' }], skipped: [], errors: [], attribution: 'ECC' } }
          : { ok: true, data: { imported: [], skipped: [{ name: 'planificateur', reason: 'already_imported' }], errors: [], attribution: 'ECC' } };
      }
      return {
        ok: true,
        data: {
          imported: [],
          skipped: [
            { name: 'limite', reason: 'limit' },
            { name: 'existe', reason: 'already_imported' },
            { name: 'autre', reason: 'existing' },
          ],
          errors: [{ name: 'invalide', id: 'skill:invalide', error: 'Audit refusé' }],
          attribution: 'ECC',
        },
      };
    });
    mount(createElement(ReviewPanel));
    await flush(15);
    expect(document.body.textContent).toContain('2 éléments relus.');
    expect(document.body.textContent).toContain('Doublon possible.');
    expect(document.body.textContent).toContain('Avis LLM : fusionner : Proche de Planification.');
    expect(document.body.textContent).toContain('Catalogue des packs (synchronisés automatiquement au démarrage ; import manuel disponible) · ECC (6)');
    expect(document.body.textContent).toContain('Nom invalide');

    await clickButton('Fusionner dans Planification');
    await flush(10);
    expect(bridge.handlers['skillReview.apply']).toHaveBeenCalledWith({
      action: 'merge', kind: 'skill', id: 'skill-1', targetId: 'skill-2',
    });
    await clickButton('Archiver', byText('article', 'Planificateur'));
    await flush(10);
    expect(bridge.handlers['skillReview.apply']).toHaveBeenCalledWith({
      action: 'archive', kind: 'skill', id: 'skill-1',
    });

    const planifBox = byLabel('Sélectionner Planificateur') as HTMLInputElement;
    expect((byLabel('Sélectionner Invalide') as HTMLInputElement).disabled).toBe(true);
    await click(planifBox);
    await clickButton('Importer la sélection (1)');
    await flush(10);
    expect(document.body.textContent).toContain('1 importé(s), 0 ignoré(s), 0 erreur(s).');
    expect(document.body.textContent).toContain('planificateur : importé');

    await click(buttonByText('Importer', byText('li', 'Planificateur')));
    await flush(10);
    expect(document.body.textContent).toContain('planificateur : déjà importé');
    expect(document.body.textContent).toContain('0 importé(s), 1 ignoré(s), 0 erreur(s).');

    await clickButton('Tout importer');
    await flush(10);
    expect(document.body.textContent).toContain('limite : limite atteinte');
    expect(document.body.textContent).toContain('existe : déjà importé');
    expect(document.body.textContent).toContain('autre : entrée existante conservée');
    expect(document.body.textContent).toContain('invalide : Audit refusé');

    await clickButton(/Revue LLM optionnelle/);
    await flush(10);
    expect(document.body.textContent).toContain('Revue LLM terminée.');
    expect(document.body.textContent).toContain('Modèle : modele-a.');
    expect(document.body.textContent).toContain('Coût : 0.0012 $.');
  });

  it('importe le pack Enquête par le même catalogue que le pack ECC', async () => {
    bridge.handlers['skillReview.analyze'] = vi.fn(async () => ({ ok: true, data: reviewReport() }));
    bridge.handlers['ecc.list'] = vi.fn(async () => ({ ok: true, data: { ...catalog(), items: [] } }));
    bridge.handlers['enquete.list'] = vi.fn(async () => ({
      ok: true,
      data: {
        license: 'Apache-2.0',
        attribution: 'Adapté des concepts de Decepticon',
        items: [
          { id: 'skill:cadrage-enquete', name: 'cadrage-enquete', title: 'Cadrer une enquête', kind: 'skill', description: 'Cadre une enquête.', chars: 100, maxChars: 12000, valid: true, error: '' },
          { id: 'command:rapport', name: 'rapport', title: '/rapport', kind: 'command', description: 'Rédige un rapport.', chars: 80, maxChars: 4000, valid: true, error: '' },
        ],
        limits: { maxSkills: 50, maxCommands: 50, maxSkillChars: 12000, maxCommandChars: 4000, maxImportItems: 20 },
      },
    }));
    const enqueteImport = vi.fn(async (ids: string[]) => ({
      ok: true,
      data: { imported: ids.map((id) => ({ name: id.split(':')[1] })), skipped: [], errors: [], attribution: 'Decepticon' },
    }));
    const eccImport = vi.fn(async () => ({ ok: true, data: { imported: [], skipped: [], errors: [], attribution: 'ECC' } }));
    bridge.handlers['enquete.importItems'] = enqueteImport;
    bridge.handlers['ecc.importItems'] = eccImport;
    mount(createElement(ReviewPanel));
    await flush(15);
    expect(document.body.textContent).toContain('Enquête et rapport (2)');
    expect(document.body.textContent).toContain('Licence Apache-2.0');
    expect(document.body.textContent).toContain('Decepticon');
    await click(byLabel('Sélectionner Cadrer une enquête') as HTMLInputElement);
    await clickButton('Importer la sélection (1)');
    await flush(10);
    expect(eccImport).not.toHaveBeenCalled();
    expect(enqueteImport.mock.calls[0]?.[0]).toEqual(['skill:cadrage-enquete']);
    expect(document.body.textContent).toContain('cadrage-enquete : importé');
    expect(document.body.textContent).toContain('1 importé(s), 0 ignoré(s), 0 erreur(s).');
  });

  it('importe le pack AAS par le même catalogue que les autres packs', async () => {
    bridge.handlers['skillReview.analyze'] = vi.fn(async () => ({ ok: true, data: reviewReport() }));
    bridge.handlers['ecc.list'] = vi.fn(async () => ({ ok: true, data: { ...catalog(), items: [] } }));
    bridge.handlers['enquete.list'] = vi.fn(async () => ({
      ok: true,
      data: { ...catalog(), license: 'Apache-2.0', attribution: 'Decepticon', items: [] },
    }));
    bridge.handlers['aas.list'] = vi.fn(async () => ({
      ok: true,
      data: {
        license: 'Licences mixtes (voir NOTICE)',
        attribution: 'Adapté de Agentic Awesome Skills',
        items: [
          { id: 'skill:evaluation-agent', name: 'evaluation-agent', title: 'Évaluer un agent', kind: 'skill', description: 'Évalue un agent.', chars: 100, maxChars: 12000, valid: true, error: '' },
        ],
        limits: { maxSkills: 50, maxCommands: 0, maxSkillChars: 12000, maxCommandChars: 0, maxImportItems: 20 },
      },
    }));
    const aasImport = vi.fn(async (ids: string[]) => ({
      ok: true,
      data: { imported: ids.map((id) => ({ name: id.split(':')[1] })), skipped: [], errors: [], attribution: 'AAS' },
    }));
    const eccImport = vi.fn(async () => ({ ok: true, data: { imported: [], skipped: [], errors: [], attribution: 'ECC' } }));
    const enqueteImport = vi.fn(async () => ({ ok: true, data: { imported: [], skipped: [], errors: [], attribution: 'Enquête' } }));
    bridge.handlers['aas.importItems'] = aasImport;
    bridge.handlers['ecc.importItems'] = eccImport;
    bridge.handlers['enquete.importItems'] = enqueteImport;
    mount(createElement(ReviewPanel));
    await flush(15);
    expect(document.body.textContent).toContain('AAS (1)');
    expect(document.body.textContent).toContain('Licences mixtes (voir NOTICE)');
    expect(document.body.textContent).toContain('Agentic Awesome Skills');
    await click(byLabel('Sélectionner Évaluer un agent') as HTMLInputElement);
    await clickButton('Importer la sélection (1)');
    await flush(10);
    expect(eccImport).not.toHaveBeenCalled();
    expect(enqueteImport).not.toHaveBeenCalled();
    expect(aasImport.mock.calls[0]?.[0]).toEqual(['skill:evaluation-agent']);
    expect(document.body.textContent).toContain('evaluation-agent : importé');
    expect(document.body.textContent).toContain('1 importé(s), 0 ignoré(s), 0 erreur(s).');
  });

  it('importe le pack Design DNA par le même catalogue que les autres packs', async () => {
    bridge.handlers['skillReview.analyze'] = vi.fn(async () => ({ ok: true, data: reviewReport() }));
    bridge.handlers['ecc.list'] = vi.fn(async () => ({ ok: true, data: { ...catalog(), items: [] } }));
    bridge.handlers['enquete.list'] = vi.fn(async () => ({ ok: true, data: { ...catalog(), license: 'Apache-2.0', attribution: 'Decepticon', items: [] } }));
    bridge.handlers['aas.list'] = vi.fn(async () => ({ ok: true, data: { ...catalog(), license: 'Licences mixtes (voir NOTICE)', attribution: 'AAS', items: [] } }));
    bridge.handlers['design.list'] = vi.fn(async () => ({
      ok: true,
      data: {
        license: 'MIT',
        attribution: 'Adapté de Design DNA (OzyAcc)',
        items: [
          { id: 'skill:scan-design-preuve', name: 'scan-design-preuve', title: 'Scanner un design avec preuves', kind: 'skill', description: 'Analyse une image avec preuves.', chars: 100, maxChars: 12000, valid: true, error: '' },
          { id: 'command:design-dna', name: 'design-dna', title: '/design-dna', kind: 'command', description: 'Cadre une demande Design DNA.', chars: 80, maxChars: 4000, valid: true, error: '' },
        ],
        limits: { maxSkills: 50, maxCommands: 50, maxSkillChars: 12000, maxCommandChars: 4000, maxImportItems: 20 },
      },
    }));
    const designImport = vi.fn(async (ids: string[]) => ({
      ok: true,
      data: { imported: ids.map((id) => ({ name: id.split(':')[1] })), skipped: [], errors: [], attribution: 'Design DNA' },
    }));
    const eccImport = vi.fn(async () => ({ ok: true, data: { imported: [], skipped: [], errors: [], attribution: 'ECC' } }));
    const enqueteImport = vi.fn(async () => ({ ok: true, data: { imported: [], skipped: [], errors: [], attribution: 'Enquête' } }));
    const aasImport = vi.fn(async () => ({ ok: true, data: { imported: [], skipped: [], errors: [], attribution: 'AAS' } }));
    bridge.handlers['design.importItems'] = designImport;
    bridge.handlers['ecc.importItems'] = eccImport;
    bridge.handlers['enquete.importItems'] = enqueteImport;
    bridge.handlers['aas.importItems'] = aasImport;
    mount(createElement(ReviewPanel));
    await flush(15);
    expect(document.body.textContent).toContain('Pack Design DNA (2)');
    expect(document.body.textContent).toContain('OzyAcc');
    expect(document.body.textContent).toContain('MIT');
    expect(document.body.textContent).toContain('Pack Design DNA · compétence');
    await click(byLabel('Sélectionner Scanner un design avec preuves') as HTMLInputElement);
    await clickButton('Importer la sélection (1)');
    await flush(10);
    expect(eccImport).not.toHaveBeenCalled();
    expect(enqueteImport).not.toHaveBeenCalled();
    expect(aasImport).not.toHaveBeenCalled();
    expect(designImport.mock.calls[0]?.[0]).toEqual(['skill:scan-design-preuve']);
    expect(document.body.textContent).toContain('scan-design-preuve : importé');
    expect(document.body.textContent).toContain('1 importé(s), 0 ignoré(s), 0 erreur(s).');
  });

  it('affiche les états vides et les erreurs d’import, de revue et d’application', async () => {
    bridge.handlers['skillReview.analyze'] = vi.fn(async () => ({
      ok: true,
      data: { generatedAt: '', items: [], counts: { keep: 0, improve: 0, merge: 0, archive: 0 }, summary: 'Aucune compétence ou commande active.' },
    }));
    bridge.handlers['ecc.list'] = vi.fn(async () => ({ ok: true, data: { ...catalog(), items: [] } }));
    bridge.handlers['skillReview.llm'] = fail('Revue LLM refusée');
    bridge.handlers['ecc.importItems'] = fail('Import refusé');
    mount(createElement(ReviewPanel));
    await flush(15);
    expect(document.body.textContent).toContain('Aucune compétence ou commande à relire.');
    expect(buttonByText(/Importer la sélection/).disabled).toBe(true);
    await clickButton(/Revue LLM optionnelle/);
    expect(document.body.textContent).toContain('Revue LLM refusée');
    bridge.handlers['ecc.list'] = vi.fn(async () => ({ ok: true, data: catalog() }));
    await clickButton('Analyser');
    await flush(10);
    await clickButton('Tout importer');
    expect(document.body.textContent).toContain('Import refusé');
  });

  it('signale une erreur de chargement initiale de la revue', async () => {
    bridge.handlers['skillReview.analyze'] = fail('Revue indisponible');
    mount(createElement(ReviewPanel));
    await flush(15);
    expect(document.body.textContent).toContain('Revue indisponible');
  });
});

describe('ContratsPanel', () => {
  it('affiche les preuves révoquées du registre et demande leur inclusion', async () => {
    bridge.handlers['auditHmac.status'] = vi.fn(async () => ({
      ok: true,
      data: { enabled: false, createdAt: '', verify: { ok: true, entries: 0, signed: 0, problem: '' } },
    }));
    bridge.handlers['security.injectionStatus'] = vi.fn(async () => ({
      ok: true,
      data: { injections: [], counts: { injections: 0, hitlDenied: 0, scopeDenied: 0 } },
    }));
    bridge.handlers['enquete.list'] = vi.fn(async () => ({
      ok: true,
      data: { items: [], manifestStatus: { ok: true, problems: [] }, attribution: 'Decepticon' },
    }));
    const evidenceList = vi.fn(async () => ({
      ok: true,
      data: [
        {
          id: 'ev-active', runId: 'run-1', claim: 'Fait actif vérifié', source: 'fichier',
          status: 'active', createdAt: '2026-12-19T10:00:00.000Z',
        },
        {
          id: 'ev-revoked', runId: 'run-1', claim: 'Fait retiré du registre', source: 'outil',
          status: 'revoked', createdAt: '2026-12-19T09:00:00.000Z',
        },
      ],
    }));
    bridge.handlers['evidence.list'] = evidenceList;

    mount(createElement(ContratsPanel));
    await flush(10);
    await clickButton('Ouvrir les contrats de sécurité');
    await flush(20);

    expect(evidenceList).toHaveBeenCalledWith({ limit: 20, includeRevoked: true });
    expect(document.body.textContent).toContain('Registre de preuves (1 active(s))');
    expect(document.body.textContent).toContain('Fait actif vérifié (active · fichier)');
    expect(document.body.textContent).toContain('Fait retiré du registre (revoked · outil)');
    const rows = Array.from(document.querySelectorAll('li')).filter((row) => row.textContent?.includes('Fait '));
    expect(rows).toHaveLength(2);
    expect(rows.filter((row) => row.textContent?.includes('Retirer ce fait'))).toHaveLength(1);
  });
});
