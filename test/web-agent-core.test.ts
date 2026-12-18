// @vitest-environment jsdom
import { act, createElement } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import DocsPanel from '../src/components/agent/DocsPanel';
import AgentTask from '../src/components/agent/AgentTask';
import MemoryPanel from '../src/components/agent/MemoryPanel';
import SchedulePanel from '../src/components/agent/SchedulePanel';
import ToastProvider from '../src/components/Toast';
import type { AgentEvent, ScheduleTask } from '../src/lib/types';
import {
  actAndFlush,
  advanceTimers,
  buttonByText,
  checkboxByLabel,
  cleanupMounted,
  click,
  deferred,
  flush,
  mount,
  mountAsync,
  pressKey,
  required,
  selectValue,
  setInputValue,
  unmount,
} from './helpers/dom';
import { installFakeNexus, removeFakeNexus } from './helpers/fake-nexus';
import {
  agentRunResult,
  agentRunSummary,
  autonomyStatus,
  budgetSummary,
  docResult,
  docStats,
  modelRow,
  ocrStatus as ocrStatusFixture,
  projectNote,
  scheduleTask,
  settingsView,
} from './helpers/fixtures';

type Bridge = NonNullable<Window['nexus']>;

const DATE = '2026-12-16T10:00:00.000Z';

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  cleanupMounted();
  vi.clearAllTimers();
  vi.useRealTimers();
  vi.restoreAllMocks();
  removeFakeNexus();
  document.body.innerHTML = '';
  window.history.replaceState(null, '', '/');
});

function rowContaining(text: string): HTMLLIElement {
  const row = Array.from(document.querySelectorAll('li')).find((item) =>
    item.textContent?.includes(text),
  );
  if (!row) throw new Error(`Ligne introuvable : ${text}`);
  return row as HTMLLIElement;
}

function sectionContaining(text: string): HTMLElement {
  const section = Array.from(document.querySelectorAll('section')).find((item) =>
    item.textContent?.includes(text),
  );
  if (!section) throw new Error(`Section introuvable : ${text}`);
  return section;
}

function setupAgentTaskBridge() {
  let listener: ((event: AgentEvent) => void) | null = null;
  const stop = vi.fn();
  const listRuns = vi.fn<Bridge['agent']['listRuns']>(() =>
    Promise.resolve({ ok: true, data: [agentRunSummary()] }),
  );
  const run = vi.fn<Bridge['agent']['run']>(() =>
    Promise.resolve({ ok: true, data: agentRunResult() }),
  );
  const pause = vi.fn<Bridge['agent']['pause']>(() =>
    Promise.resolve({ ok: true, data: { ok: true, status: 'paused' } }),
  );
  const resume = vi.fn<Bridge['agent']['resume']>(() =>
    Promise.resolve({ ok: true, data: { ok: true, status: 'running' } }),
  );
  const cancel = vi.fn<Bridge['agent']['cancel']>(() =>
    Promise.resolve({ ok: true, data: { ok: true } }),
  );
  const onEvent = vi.fn<Bridge['agent']['onEvent']>((callback) => {
    listener = callback;
    return stop;
  });
  const status = vi.fn<Bridge['autonomy']['status']>(() =>
    Promise.resolve({ ok: true, data: autonomyStatus() }),
  );
  const autoRun = vi.fn<Bridge['autonomy']['run']>(() =>
    Promise.resolve({ ok: true, data: agentRunResult({ reply: 'Autonomie terminée' }) }),
  );
  const autoPause = vi.fn<Bridge['autonomy']['pause']>(() =>
    Promise.resolve({ ok: true, data: { ok: true, status: 'paused' } }),
  );
  const autoResume = vi.fn<Bridge['autonomy']['resume']>(() =>
    Promise.resolve({ ok: true, data: agentRunResult({ reply: 'Reprise autonome' }) }),
  );
  const autoCancel = vi.fn<Bridge['autonomy']['cancel']>(() =>
    Promise.resolve({ ok: true, data: { ok: true, status: 'cancelled' } }),
  );
  const budget = vi.fn<Bridge['budget']['summary']>(() =>
    Promise.resolve({ ok: true, data: budgetSummary() }),
  );
  installFakeNexus({
    agent: { listRuns, run, pause, resume, cancel, onEvent },
    autonomy: { status, run: autoRun, pause: autoPause, resume: autoResume, cancel: autoCancel },
    budget: { summary: budget },
  });
  return {
    listRuns,
    run,
    pause,
    resume,
    cancel,
    onEvent,
    stop,
    status,
    autoRun,
    autoPause,
    autoResume,
    autoCancel,
    budget,
    emit(event: AgentEvent) {
      if (!listener) throw new Error('Écouteur d’événements agent absent.');
      listener(event);
    },
  };
}

function mountAgentTask(settings: ReturnType<typeof settingsView> | null = settingsView()) {
  return mount(
    createElement(
      ToastProvider,
      null,
      createElement(AgentTask, { models: [modelRow()], settings }),
    ),
  );
}

describe('AgentTask avec le faux pont', () => {
  it('charge l’historique, les événements, le budget et contrôle une exécution', async () => {
    const bridge = setupAgentTaskBridge();
    bridge.listRuns.mockResolvedValueOnce({
      ok: true,
      data: [
        agentRunSummary(),
        agentRunSummary({
          runId: 'run-2',
          prompt: '',
          status: 'error',
          statusLabel: 'Échec',
          kind: 'autonomy',
          resumable: false,
          reply: '',
          error: 'Erreur de test',
        }),
      ],
    });
    bridge.status.mockResolvedValueOnce({
      ok: true,
      data: autonomyStatus({
        enabled: true,
        cyclesToday: 2,
        maxPerDay: 5,
        current: {
          id: 'auto-1',
          goal: 'Préparer un index',
          status: 'running',
          cycle: 2,
          maxCycles: 5,
          lastReply: 'Travail en cours',
          lastRunId: 'run-2',
          updatedAt: DATE,
        },
        history: [
          {
            id: 'auto-old',
            goal: 'Ancienne mission',
            status: 'done',
            cycles: 3,
            lastReply: '',
            finishedAt: DATE,
          },
        ],
      }),
    });
    const view = mountAgentTask();
    await advanceTimers(1);
    await flush();

    expect(bridge.listRuns).toHaveBeenCalledTimes(1);
    expect(bridge.onEvent).toHaveBeenCalledTimes(1);
    expect(bridge.budget).toHaveBeenCalledTimes(1);
    expect(bridge.status).toHaveBeenCalledTimes(1);
    expect(document.body.textContent).toContain('Aujourd’hui : 2/5 cycle(s).');
    expect(document.body.textContent).toContain('Mission : Préparer un index · cycle 2/5 · statut running');
    expect(document.body.textContent).toContain('Travail en cours');
    expect(document.body.textContent).toContain('Ancienne mission');
    expect(document.body.textContent).toContain('Budget en argent');
    expect(document.body.textContent).toContain('1.2345 $');
    expect(document.body.textContent).toContain('sur 10.00 $ (12.3 %)');
    expect(document.body.textContent).toContain('sur 50.00 $ (11.4 %)');
    expect(document.body.textContent).toContain('Lis les fichiers du dossier');
    expect(document.body.textContent).toContain('Erreur de test');
    expect(document.body.textContent).toContain('(sans texte)');
    expect(document.body.textContent).toContain('autonome');

    const header = sectionContaining('Tâche agent (ReAct, outils, confirmation)');
    expect(buttonByText('Pause', header).disabled).toBe(true);
    expect(buttonByText('Arrêter', header).disabled).toBe(true);

    act(() => {
      bridge.emit({ type: 'status', runId: 'run-event', status: 'started', at: DATE });
      bridge.emit({ type: 'assistant', runId: 'run-event', step: 1, text: 'Réflexion', at: DATE });
      bridge.emit({
        type: 'tool_start',
        runId: 'run-event',
        tool: 'read_file',
        argumentsPreview: '{"path":"a.txt"}',
      });
      bridge.emit({
        type: 'tool_result',
        runId: 'run-event',
        tool: 'read_file',
        ok: true,
        summary: 'Contenu lu',
      });
      bridge.emit({ type: 'context', runId: 'run-event', folds: 2 });
      bridge.emit({ type: 'anti_loop', runId: 'run-event', tool: 'read_file' });
      bridge.emit({ type: 'autonomy', runId: 'run-event', status: 'running', cycle: 1, maxCycles: 3 });
      bridge.emit({ type: 'final', runId: 'run-event', status: 'done', stopReason: 'finish' });
      bridge.emit({ type: 'custom', runId: 'run-event', text: 'Détail personnalisé' });
    });
    await flush();

    expect(document.body.textContent).toContain('Activité en direct');
    expect(document.body.textContent).toContain('Statut : started');
    expect(document.body.textContent).toContain('Étape 1 : Réflexion');
    expect(document.body.textContent).toContain('Outil read_file : {"path":"a.txt"}');
    expect(document.body.textContent).toContain('OK read_file : Contenu lu');
    expect(document.body.textContent).toContain('Contexte replié (2 fois)');
    expect(document.body.textContent).toContain('Anti-boucle : read_file répété, avertissement envoyé');
    expect(document.body.textContent).toContain('Autonomie : running (cycle 1/3)');
    expect(document.body.textContent).toContain('Fin : done (finish)');
    expect(document.body.textContent).toContain('custom : Détail personnalisé');
    expect(document.body.textContent).toContain('Exécution active ou dernière exécution : run-event');
    expect(bridge.listRuns.mock.calls.length).toBeGreaterThan(1);
    expect(bridge.budget.mock.calls.length).toBeGreaterThan(1);

    click(buttonByText('Pause', header));
    await flush();
    expect(bridge.pause).toHaveBeenCalledWith('run-event');
    expect(document.body.textContent).toContain('Exécution mise en pause.');

    bridge.pause.mockResolvedValueOnce({ ok: true, data: { ok: false } });
    click(buttonByText('Pause', header));
    await flush();
    expect(document.body.textContent).toContain('Cette exécution n’est pas active.');

    click(buttonByText('Reprendre', header));
    await flush();
    expect(bridge.resume).toHaveBeenCalledWith('run-event');
    expect(document.body.textContent).toContain('Reprise demandée.');

    click(buttonByText('Arrêter', header));
    await flush();
    expect(bridge.cancel).toHaveBeenCalledWith('run-event');
    expect(document.body.textContent).toContain('Arrêt demandé.');

    click(buttonByText('Actualiser', sectionContaining('Exécutions, reprises après interruption')));
    await flush();
    expect(bridge.listRuns.mock.calls.length).toBeGreaterThan(2);

    unmount(view);
    expect(bridge.stop).toHaveBeenCalledTimes(1);
  });

  it('valide et lance une tâche agent avec son résultat puis une erreur', async () => {
    const bridge = setupAgentTaskBridge();
    const running = deferred<Awaited<ReturnType<Bridge['agent']['run']>>>();
    bridge.run.mockImplementationOnce(() => running.promise);
    await mountAgentTask(null);
    await advanceTimers(1);
    await flush();

    expect(document.body.textContent).toContain('Aucun dossier autorisé.');

    click(buttonByText('Lancer l’agent'));
    await flush();
    expect(bridge.run).not.toHaveBeenCalled();
    expect(document.body.textContent).toContain('Écrivez une demande pour l’agent.');

    setInputValue(required<HTMLTextAreaElement>('#agent-prompt'), 'Résume les fichiers');
    selectValue(required<HTMLSelectElement>('#agent-model'), 'model-1');
    const callsBefore = bridge.listRuns.mock.calls.length;
    click(buttonByText('Lancer l’agent'));
    expect(bridge.run).toHaveBeenCalledWith({ prompt: 'Résume les fichiers', modelId: 'model-1' });
    expect(buttonByText('Exécution…').disabled).toBe(true);

    await actAndFlush(() =>
      running.resolve({ ok: true, data: agentRunResult() }),
    );
    expect(document.body.textContent).toContain('Résultat de l’agent');
    expect(document.body.textContent).toContain('Mission accomplie');
    expect(document.body.textContent).toContain('Statut : done · 2 étape(s) · 500 jeton(s) · 0.0042 $ · Principal');
    expect(document.body.textContent).toContain('Exécution active ou dernière exécution : run-new');
    expect(bridge.listRuns.mock.calls.length).toBeGreaterThan(callsBefore);
    expect(buttonByText('Lancer l’agent').disabled).toBe(false);

    bridge.run.mockResolvedValueOnce({
      ok: false,
      error: { code: 'RUN', message: 'Agent indisponible.' },
    });
    click(buttonByText('Lancer l’agent'));
    await flush();
    expect(document.body.textContent).toContain('Agent indisponible.');
    expect(buttonByText('Lancer l’agent').disabled).toBe(false);
  });

  it('reprend une exécution depuis l’historique', async () => {
    const bridge = setupAgentTaskBridge();
    bridge.resume.mockResolvedValueOnce({
      ok: true,
      data: agentRunResult({ reply: 'Reprise historique' }),
    });
    await mountAgentTask();
    await advanceTimers(1);
    await flush();

    const row = rowContaining('Lis les fichiers du dossier');
    click(buttonByText('Reprendre', row));
    await flush();

    expect(bridge.resume).toHaveBeenCalledWith('run-1');
    expect(document.body.textContent).toContain('Reprise historique');
    expect(bridge.listRuns.mock.calls.length).toBeGreaterThan(1);
    expect(bridge.status.mock.calls.length).toBeGreaterThan(1);
    expect(bridge.budget.mock.calls.length).toBeGreaterThan(1);
  });

  it('lance et contrôle le mode autonome', async () => {
    const current = {
      id: 'auto-1',
      goal: 'Préparer un index',
      status: 'running',
      cycle: 1,
      maxCycles: 3,
      lastReply: '',
      lastRunId: '',
      updatedAt: DATE,
    };
    const bridge = setupAgentTaskBridge();
    bridge.status.mockResolvedValue({
      ok: true,
      data: autonomyStatus({ enabled: true, current }),
    });
    const autoRunning = deferred<Awaited<ReturnType<Bridge['autonomy']['run']>>>();
    bridge.autoRun.mockImplementationOnce(() => autoRunning.promise);
    await mountAgentTask();
    await advanceTimers(1);
    await flush();

    const autoSection = sectionContaining('Mode autonome complet');
    click(buttonByText('Lancer en autonome', autoSection));
    await flush();
    expect(bridge.autoRun).not.toHaveBeenCalled();
    expect(document.body.textContent).toContain('Écrivez un objectif autonome.');

    setInputValue(required<HTMLTextAreaElement>('#auto-goal'), 'Préparer un index');
    setInputValue(required<HTMLInputElement>('#auto-cycles'), '12');
    click(buttonByText('Lancer en autonome', autoSection));
    expect(bridge.autoRun).toHaveBeenCalledWith({
      goal: 'Préparer un index',
      maxCycles: 12,
      modelId: undefined,
    });
    await actAndFlush(() =>
      autoRunning.resolve({ ok: true, data: agentRunResult({ reply: 'Autonomie terminée' }) }),
    );
    expect(document.body.textContent).toContain('Autonomie terminée');

    setInputValue(required<HTMLTextAreaElement>('#auto-goal'), '');
    click(buttonByText('Pause', autoSection));
    await flush();
    expect(bridge.autoPause).toHaveBeenCalledTimes(1);
    expect(document.body.textContent).toContain('Mission autonome mise en pause.');

    click(buttonByText('Annuler', autoSection));
    await flush();
    expect(bridge.autoCancel).toHaveBeenCalledTimes(1);
    expect(document.body.textContent).toContain('Mission autonome annulée.');

    bridge.status.mockResolvedValueOnce({
      ok: true,
      data: autonomyStatus({ enabled: true, current: { ...current, status: 'paused' } }),
    });
    act(() => {
      bridge.emit({ type: 'autonomy', status: 'paused' });
    });
    await flush();
    click(buttonByText('Reprendre', autoSection));
    await flush();
    expect(bridge.autoResume).toHaveBeenCalledTimes(1);
    expect(document.body.textContent).toContain('Reprise autonome');
  });
});

function setupDocsBridge() {
  const statsMock = vi.fn<Bridge['documents']['stats']>(() =>
    Promise.resolve({ ok: true, data: docStats() }),
  );
  const ocrStatusMock = vi.fn<Bridge['documents']['ocrStatus']>(() =>
    Promise.resolve({ ok: true, data: ocrStatusFixture() }),
  );
  const build = vi.fn<Bridge['documents']['build']>(() =>
    Promise.resolve({
      ok: true,
      data: { root: 'C:/travail', files: 2, chunks: 12, skipped: 1, updatedAt: DATE },
    }),
  );
  const search = vi.fn<Bridge['documents']['search']>(() =>
    Promise.resolve({ ok: true, data: [docResult()] }),
  );
  const ocr = vi.fn<Bridge['documents']['ocr']>(() =>
    Promise.resolve({ ok: true, data: { text: 'Texte OCR', chars: 9, truncated: false } }),
  );
  installFakeNexus({
    documents: { stats: statsMock, ocrStatus: ocrStatusMock, build, search, ocr },
  });
  return { statsMock, ocrStatusMock, build, search, ocr };
}

describe('DocsPanel avec le faux pont', () => {
  it('charge les statistiques et l’état OCR', async () => {
    const bridge = setupDocsBridge();
    mount(createElement(ToastProvider, null, createElement(DocsPanel)));
    await advanceTimers(1);
    await flush();

    expect(bridge.statsMock).toHaveBeenCalledTimes(1);
    expect(bridge.ocrStatusMock).toHaveBeenCalledTimes(1);
    expect(document.body.textContent).toContain('Moteur : sqlite-fts5');
    expect(document.body.textContent).toContain('2 fichier(s)');
    expect(document.body.textContent).toContain('12 fragment(s)');
    expect(document.body.textContent).toContain('mis à jour');
    expect(document.body.textContent).toContain('C:/travail');
    expect(document.body.textContent).toContain(
      'Tesseract disponible : C:/Tesseract/tesseract.exe (langues fra, eng)',
    );
  });

  it('affiche l’état sans index et sans OCR', async () => {
    const bridge = setupDocsBridge();
    bridge.statsMock.mockResolvedValueOnce({
      ok: true,
      data: docStats({ updatedAt: '', root: '', files: 0, chunks: 0 }),
    });
    bridge.ocrStatusMock.mockResolvedValueOnce({
      ok: true,
      data: ocrStatusFixture({ available: false, hint: 'Installez Tesseract pour l’OCR.' }),
    });
    mount(createElement(ToastProvider, null, createElement(DocsPanel)));
    await advanceTimers(1);
    await flush();

    expect(document.body.textContent).toContain('jamais construit');
    expect(document.body.textContent).toContain('Installez Tesseract pour l’OCR.');
    expect(buttonByText('Lire l’image').disabled).toBe(true);
  });

  it('construit l’index, cherche et lance l’OCR', async () => {
    const bridge = setupDocsBridge();
    mount(createElement(ToastProvider, null, createElement(DocsPanel)));
    await advanceTimers(1);
    await flush();

    click(buttonByText('Construire l’index'));
    await flush();
    expect(bridge.build).toHaveBeenCalledWith('.');
    expect(document.body.textContent).toContain(
      'Index construit : 2 document(s), 12 fragment(s), 1 ignoré(s).',
    );
    expect(bridge.statsMock).toHaveBeenCalledTimes(2);

    setInputValue(required<HTMLInputElement>('#docs-build-path'), ' sous/dossier ');
    click(buttonByText('Construire l’index'));
    await flush();
    expect(bridge.build).toHaveBeenLastCalledWith('sous/dossier');

    click(buttonByText('Chercher'));
    await flush();
    expect(bridge.search).not.toHaveBeenCalled();
    expect(document.body.textContent).toContain('Écrivez une recherche.');

    const searchInput = required<HTMLInputElement>('input[aria-label="Recherche documentaire"]');
    setInputValue(searchInput, ' Saturne ');
    pressKey(searchInput, 'Enter');
    await flush();
    expect(bridge.search).toHaveBeenCalledWith('Saturne', 10);
    expect(document.body.textContent).toContain('Note de travail');
    expect(document.body.textContent).toContain('note.txt · fragment 0 · score 0.92');
    expect(document.body.textContent).toContain('La planète Saturne est gazeuse.');

    bridge.search.mockResolvedValueOnce({ ok: true, data: [] });
    click(buttonByText('Chercher'));
    await flush();
    expect(document.body.textContent).toContain(
      'Aucun résultat. Construisez l’index ou essayez d’autres mots.',
    );

    click(buttonByText('Lire l’image'));
    await flush();
    expect(bridge.ocr).not.toHaveBeenCalled();
    expect(document.body.textContent).toContain(
      'Indiquez le chemin d’une image dans le dossier autorisé.',
    );

    setInputValue(required<HTMLInputElement>('#ocr-path'), ' scan.png ');
    click(buttonByText('Lire l’image'));
    await flush();
    expect(bridge.ocr).toHaveBeenCalledWith('scan.png');
    expect(document.body.textContent).toContain('Texte OCR');

    bridge.ocr.mockResolvedValueOnce({
      ok: true,
      data: { text: '', chars: 0, truncated: false },
    });
    click(buttonByText('Lire l’image'));
    await flush();
    expect(document.body.textContent).toContain('(aucun texte détecté)');
  });

  it('affiche l’erreur de chargement des statistiques', async () => {
    const bridge = setupDocsBridge();
    bridge.statsMock.mockResolvedValueOnce({
      ok: false,
      error: { code: 'STATS', message: 'Statistiques indisponibles.' },
    });
    mount(createElement(ToastProvider, null, createElement(DocsPanel)));
    await advanceTimers(1);
    await flush();
    expect(document.body.textContent).toContain('Statistiques indisponibles.');
    expect(buttonByText('Lire l’image').disabled).toBe(true);
  });

  it('affiche les erreurs d’actions documentaires', async () => {
    const bridge = setupDocsBridge();
    bridge.build.mockResolvedValueOnce({
      ok: false,
      error: { code: 'BUILD', message: 'Index impossible.' },
    });
    bridge.search.mockResolvedValueOnce({
      ok: false,
      error: { code: 'SEARCH', message: 'Recherche impossible.' },
    });
    bridge.ocr.mockResolvedValueOnce({
      ok: false,
      error: { code: 'OCR', message: 'OCR impossible.' },
    });
    mount(createElement(ToastProvider, null, createElement(DocsPanel)));
    await advanceTimers(1);
    await flush();

    click(buttonByText('Construire l’index'));
    await flush();
    setInputValue(required<HTMLInputElement>('input[aria-label="Recherche documentaire"]'), 'test');
    click(buttonByText('Chercher'));
    await flush();
    setInputValue(required<HTMLInputElement>('#ocr-path'), 'scan.png');
    click(buttonByText('Lire l’image'));
    await flush();

    expect(document.body.textContent).toContain('Index impossible.');
    expect(document.body.textContent).toContain('Recherche impossible.');
    expect(document.body.textContent).toContain('OCR impossible.');
  });
});

function setupMemoryBridge(rows = [projectNote()]) {
  let current = rows;
  const list = vi.fn<Bridge['projectMemory']['list']>(() =>
    Promise.resolve({ ok: true, data: current }),
  );
  const add = vi.fn<Bridge['projectMemory']['add']>(() =>
    Promise.resolve({ ok: true, data: projectNote() }),
  );
  const remove = vi.fn<Bridge['projectMemory']['remove']>(() =>
    Promise.resolve({ ok: true, data: { ok: true } }),
  );
  installFakeNexus({ projectMemory: { list, add, remove } });
  return {
    list,
    add,
    remove,
    setRows(next: ReturnType<typeof projectNote>[]) {
      current = next;
    },
  };
}

describe('MemoryPanel avec le faux pont', () => {
  it('ajoute une note avec provenance et affiche la liste mise à jour', async () => {
    const bridge = setupMemoryBridge([]);
    bridge.list.mockResolvedValueOnce({ ok: true, data: [] });
    const saved = projectNote({
      text: 'Les rapports restent dans Rapports.',
      scope: 'projet',
      confidence: 0.9,
      sourcePath: 'C:/travail/regles.md',
      expiresAt: '2026-12-31T10:00:00.000Z',
    });
    bridge.setRows([saved]);
    mount(createElement(ToastProvider, null, createElement(MemoryPanel)));
    await advanceTimers(1);
    await flush();

    expect(document.body.textContent).toContain('Aucune note de mémoire projet.');
    expect(document.body.textContent).toContain('Notes (0)');

    click(buttonByText('Ajouter à la mémoire projet'));
    await flush();
    expect(bridge.add).not.toHaveBeenCalled();
    expect(document.body.textContent).toContain('Écrivez le fait ou la règle à retenir.');

    setInputValue(required<HTMLTextAreaElement>('#mem-text'), ' Les rapports restent dans Rapports. ');
    setInputValue(required<HTMLInputElement>('#mem-scope'), 'projet');
    selectValue(required<HTMLSelectElement>('#mem-confidence'), '0.9');
    setInputValue(required<HTMLInputElement>('#mem-source'), ' C:/travail/regles.md ');
    setInputValue(required<HTMLInputElement>('#mem-expire'), '2026-12-31T10:00');
    click(buttonByText('Ajouter à la mémoire projet'));
    await flush();

    expect(bridge.add).toHaveBeenCalledWith({
      text: 'Les rapports restent dans Rapports.',
      scope: 'projet',
      confidence: 0.9,
      sourcePath: 'C:/travail/regles.md',
      expiresAt: new Date('2026-12-31T10:00').toISOString(),
    });
    expect(bridge.list).toHaveBeenCalledTimes(2);
    expect(document.body.textContent).toContain('Mémoire projet mise à jour.');
    expect(document.body.textContent).toContain('Notes (1)');
    expect(document.body.textContent).toContain('70 %');
    expect(document.body.textContent).toContain('Source : C:/travail/regles.md');
    expect(document.body.textContent).toContain('Expire :');
    expect(required<HTMLTextAreaElement>('#mem-text').value).toBe('');
    expect(required<HTMLInputElement>('#mem-source').value).toBe('');
    expect(required<HTMLInputElement>('#mem-expire').value).toBe('');
  });

  it('affiche les statuts des notes, retire une note et gère les erreurs', async () => {
    const bridge = setupMemoryBridge([
      projectNote(),
      projectNote({ id: 'note-2', text: 'Note obsolète', status: 'stale' }),
      projectNote({ id: 'note-3', text: 'Note expirée', status: 'expired' }),
    ]);
    mount(createElement(ToastProvider, null, createElement(MemoryPanel)));
    await advanceTimers(1);
    await flush();

    expect(document.body.textContent).toContain('Notes (3)');
    expect(document.body.textContent).toContain('source modifiée');
    expect(document.body.textContent).toContain('expirée');

    const firstRow = rowContaining('Les rapports restent');
    click(buttonByText('Retirer', firstRow));
    await flush();
    expect(bridge.remove).toHaveBeenCalledWith('note-1');
    expect(document.body.textContent).toContain('Note retirée de la mémoire projet.');

    bridge.remove.mockResolvedValueOnce({
      ok: false,
      error: { code: 'REMOVE', message: 'Suppression impossible.' },
    });
    click(buttonByText('Retirer', rowContaining('Note obsolète')));
    await flush();
    expect(document.body.textContent).toContain('Suppression impossible.');

    bridge.add.mockResolvedValueOnce({
      ok: false,
      error: { code: 'ADD', message: 'Ajout impossible.' },
    });
    setInputValue(required<HTMLTextAreaElement>('#mem-text'), 'Nouvelle note');
    click(buttonByText('Ajouter à la mémoire projet'));
    await flush();
    expect(document.body.textContent).toContain('Ajout impossible.');

    bridge.list.mockResolvedValueOnce({
      ok: false,
      error: { code: 'LIST', message: 'Mémoire indisponible.' },
    });
    cleanupMounted();
    mount(createElement(ToastProvider, null, createElement(MemoryPanel)));
    await advanceTimers(1);
    await flush();
    expect(document.body.textContent).toContain('Mémoire indisponible.');
  });
});

function setupScheduleBridge(rows: ScheduleTask[] = [scheduleTask()]) {
  const list = vi.fn<Bridge['schedules']['list']>(() => Promise.resolve({ ok: true, data: rows }));
  const create = vi.fn<Bridge['schedules']['create']>((input) =>
    Promise.resolve({ ok: true, data: scheduleTask(input) }),
  );
  const toggle = vi.fn<Bridge['schedules']['toggle']>((id, enabled) =>
    Promise.resolve({ ok: true, data: scheduleTask({ id, enabled }) }),
  );
  const remove = vi.fn<Bridge['schedules']['remove']>(() =>
    Promise.resolve({ ok: true, data: { ok: true } }),
  );
  installFakeNexus({ schedules: { list, create, toggle, remove } });
  return { list, create, toggle, remove };
}

describe('SchedulePanel avec le faux pont', () => {
  it('crée des tâches planifiées avec les différents types', async () => {
    const bridge = setupScheduleBridge();
    mount(createElement(ToastProvider, null, createElement(SchedulePanel)));
    await advanceTimers(1);
    await flush();

    expect(document.body.textContent).toContain('Veille du matin');
    expect(document.body.textContent).toContain('autonome');
    expect(document.body.textContent).toContain('daily');
    expect(document.body.textContent).toContain('prochaine :');

    click(buttonByText('Ajouter la tâche'));
    await flush();
    expect(bridge.create).not.toHaveBeenCalled();
    expect(document.body.textContent).toContain('Écrivez la demande de la tâche planifiée.');

    setInputValue(required<HTMLInputElement>('#sched-title'), ' Rapport hebdo ');
    setInputValue(required<HTMLTextAreaElement>('#sched-prompt'), ' Résume les fichiers ');
    setInputValue(required<HTMLInputElement>('#sched-model'), ' gpt-4o-mini ');
    selectValue(required<HTMLSelectElement>('#sched-type'), 'weekly');
    expect(document.querySelector('#sched-time')).not.toBeNull();
    expect(document.querySelector('#sched-days')).not.toBeNull();
    setInputValue(required<HTMLInputElement>('#sched-days'), '1, 3, 5, 9, x');
    setInputValue(required<HTMLInputElement>('#sched-time'), '08:30');
    click(checkboxByLabel('Exécuter en mode autonome'));
    click(buttonByText('Ajouter la tâche'));
    await flush();
    expect(bridge.create).toHaveBeenNthCalledWith(1, {
      title: 'Rapport hebdo',
      prompt: 'Résume les fichiers',
      type: 'weekly',
      time: '08:30',
      days: [1, 3, 5],
      intervalMinutes: 60,
      at: '',
      autonomous: false,
      model: 'gpt-4o-mini',
      enabled: true,
    });
    expect(document.body.textContent).toContain('Tâche planifiée ajoutée.');
    expect(required<HTMLInputElement>('#sched-title').value).toBe('');
    expect(required<HTMLTextAreaElement>('#sched-prompt').value).toBe('');

    selectValue(required<HTMLSelectElement>('#sched-type'), 'interval');
    expect(document.querySelector('#sched-interval')).not.toBeNull();
    expect(document.querySelector('#sched-time')).toBeNull();
    setInputValue(required<HTMLInputElement>('#sched-interval'), '2');
    setInputValue(required<HTMLTextAreaElement>('#sched-prompt'), 'Tâche intervalle');
    click(buttonByText('Ajouter la tâche'));
    await flush();
    expect(bridge.create).toHaveBeenNthCalledWith(
      2,
      expect.objectContaining({ type: 'interval', intervalMinutes: 5, at: '' }),
    );

    selectValue(required<HTMLSelectElement>('#sched-type'), 'once');
    expect(document.querySelector('#sched-at')).not.toBeNull();
    setInputValue(required<HTMLInputElement>('#sched-at'), '2026-12-31T10:00');
    setInputValue(required<HTMLTextAreaElement>('#sched-prompt'), 'Tâche unique');
    click(buttonByText('Ajouter la tâche'));
    await flush();
    expect(bridge.create).toHaveBeenNthCalledWith(
      3,
      expect.objectContaining({
        type: 'once',
        at: new Date('2026-12-31T10:00').toISOString(),
      }),
    );
    expect(bridge.list.mock.calls.length).toBeGreaterThan(1);
  });

  it('active, désactive et supprime les tâches puis affiche les erreurs', async () => {
    const bridge = setupScheduleBridge([
      scheduleTask({ lastRunAt: DATE, lastStatus: 'ok', lastResult: 'Résumé envoyé' }),
      scheduleTask({
        id: 'task-2',
        title: 'Tâche arrêtée',
        type: 'interval',
        enabled: false,
        autonomous: false,
        nextRunAt: '',
        lastRunAt: '',
        lastResult: '',
        lastStatus: '',
      }),
    ]);
    mount(createElement(ToastProvider, null, createElement(SchedulePanel)));
    await advanceTimers(1);
    await flush();

    click(buttonByText('Désactiver', rowContaining('Veille du matin')));
    await flush();
    expect(bridge.toggle).toHaveBeenCalledWith('task-1', false);

    click(buttonByText('Activer', rowContaining('Tâche arrêtée')));
    await flush();
    expect(bridge.toggle).toHaveBeenCalledWith('task-2', true);

    click(buttonByText('Supprimer', rowContaining('Veille du matin')));
    await flush();
    expect(bridge.remove).toHaveBeenCalledWith('task-1');
    expect(document.body.textContent).toContain('Tâche planifiée supprimée.');

    bridge.toggle.mockResolvedValueOnce({
      ok: false,
      error: { code: 'TOGGLE', message: 'Bascule impossible.' },
    });
    click(buttonByText('Désactiver', rowContaining('Veille du matin')));
    await flush();
    expect(document.body.textContent).toContain('Bascule impossible.');

    bridge.remove.mockResolvedValueOnce({
      ok: false,
      error: { code: 'REMOVE', message: 'Suppression impossible.' },
    });
    click(buttonByText('Supprimer', rowContaining('Veille du matin')));
    await flush();
    expect(document.body.textContent).toContain('Suppression impossible.');
  });

  it('affiche l’erreur de chargement des tâches planifiées', async () => {
    const bridge = setupScheduleBridge();
    bridge.list.mockResolvedValueOnce({
      ok: false,
      error: { code: 'LIST', message: 'Plannings indisponibles.' },
    });
    await mountAsync(createElement(ToastProvider, null, createElement(SchedulePanel)));
    await advanceTimers(1);
    await flush();
    expect(document.body.textContent).toContain('Plannings indisponibles.');
  });
});
