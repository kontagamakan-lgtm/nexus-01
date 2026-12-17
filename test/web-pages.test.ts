// @vitest-environment jsdom
import { createElement, type ReactElement } from 'react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import ToastProvider from '../src/components/Toast';
import Agent from '../src/pages/Agent';
import Chat from '../src/pages/Chat';
import Console from '../src/pages/Console';
import Evolution from '../src/pages/Evolution';
import Journal from '../src/pages/Journal';
import Models from '../src/pages/Models';
import Settings from '../src/pages/Settings';
import Setup from '../src/pages/Setup';
import type { StreamDelta } from '../src/lib/types';
import {
  actAndFlush,
  advanceTimers,
  buttonByText,
  checkboxByLabel,
  cleanupMounted,
  click,
  deferred,
  flush,
  mountAsync,
  pressKey,
  required,
  selectValue,
  setInputValue,
  unmount,
} from './helpers/dom';
import { installFakeNexus, removeFakeNexus } from './helpers/fake-nexus';
import {
  appInfo,
  autonomyStatus,
  backupFile,
  budgetSummary,
  chatMessage,
  eventRow,
  generationRow,
  memoryStatus,
  modelResult,
  modelRow,
  routeStatus,
  runResult,
  settingsView,
  statsPayload,
  taskRow,
} from './helpers/fixtures';

type Bridge = NonNullable<Window['nexus']>;

function ok<T>(data: T) {
  return { ok: true as const, data };
}

function fail(message: string) {
  return { ok: false as const, error: { code: 'TEST', message } };
}

function wrap(element: ReactElement) {
  return createElement(
    MemoryRouter,
    { initialEntries: ['/'] },
    createElement(ToastProvider, null, element),
  );
}

function dialog(): HTMLElement {
  return required<HTMLElement>('[role="dialog"]');
}

beforeEach(() => {
  vi.useFakeTimers();
  Object.defineProperty(Element.prototype, 'scrollIntoView', {
    configurable: true,
    writable: true,
    value: vi.fn(),
  });
});

afterEach(() => {
  cleanupMounted();
  vi.clearAllTimers();
  vi.useRealTimers();
  vi.restoreAllMocks();
  removeFakeNexus();
  document.body.innerHTML = '';
  Reflect.deleteProperty(Element.prototype, 'scrollIntoView');
  window.sessionStorage.clear();
  window.history.replaceState(null, '', '/');
});

function setupAgentBridge() {
  const settingsGet = vi.fn<Bridge['settings']['get']>(() => Promise.resolve(ok(settingsView())));
  const modelsList = vi.fn<Bridge['models']['list']>(() => Promise.resolve(ok([modelRow()])));
  const listRuns = vi.fn<Bridge['agent']['listRuns']>(() => Promise.resolve(ok([])));
  const budget = vi.fn<Bridge['budget']['summary']>(() =>
    Promise.resolve(ok(budgetSummary())),
  );
  const autonomy = vi.fn<Bridge['autonomy']['status']>(() =>
    Promise.resolve(ok(autonomyStatus())),
  );
  const onEvent = vi.fn<Bridge['agent']['onEvent']>(() => vi.fn());
  const projectList = vi.fn<Bridge['projectMemory']['list']>(() => Promise.resolve(ok([])));
  installFakeNexus({
    settings: { get: settingsGet },
    models: { list: modelsList },
    agent: { listRuns, onEvent },
    budget: { summary: budget },
    autonomy: { status: autonomy },
    projectMemory: { list: projectList },
  });
  return { settingsGet, modelsList, listRuns, projectList };
}

describe('page Agent avec le faux pont', () => {
  it('charge les réglages et les modèles puis change d’onglet', async () => {
    const bridge = setupAgentBridge();
    await mountAsync(wrap(createElement(Agent)));
    await flush();
    await advanceTimers(0);

    expect(bridge.settingsGet).toHaveBeenCalledTimes(1);
    expect(bridge.modelsList).toHaveBeenCalledTimes(1);
    expect(bridge.listRuns).toHaveBeenCalled();

    const taskTab = buttonByText('Tâche et autonomie');
    expect(taskTab.getAttribute('aria-selected')).toBe('true');

    click(buttonByText('Mémoire projet'));
    await flush();
    await advanceTimers(0);

    expect(buttonByText('Mémoire projet').getAttribute('aria-selected')).toBe('true');
    expect(taskTab.getAttribute('aria-selected')).toBe('false');
    expect(bridge.projectList).toHaveBeenCalledTimes(1);
  });

  it('affiche une notification si le chargement échoue', async () => {
    const bridge = setupAgentBridge();
    bridge.settingsGet.mockResolvedValue(fail('Réglages indisponibles.'));
    await mountAsync(wrap(createElement(Agent)));
    await flush();

    expect(document.body.textContent).toContain('Réglages indisponibles.');
  });
});

describe('page Setup avec le faux pont', () => {
  it('teste la clé, choisit un dossier et termine la configuration', async () => {
    const onComplete = vi.fn();
    const statusMock = vi
      .fn<Bridge['memory']['status']>()
      .mockResolvedValueOnce(ok(memoryStatus()))
      .mockResolvedValueOnce(ok(memoryStatus({ installed: true })));
    const listBackups = vi.fn<Bridge['app']['listBackups']>(() => Promise.resolve(ok([])));
    const test = vi.fn<Bridge['settings']['test']>(() =>
      Promise.resolve(ok({ models: ['gpt-4o-mini', 'gpt-4o'] })),
    );
    const pickFolder = vi.fn<Bridge['memory']['pickFolder']>(() =>
      Promise.resolve(ok({ canceled: false, vault: 'C:/cerveau/choisi' })),
    );
    const install = vi.fn<Bridge['memory']['install']>(() =>
      Promise.resolve(ok({ ok: true, installed: true })),
    );
    const completeSetup = vi.fn<Bridge['settings']['completeSetup']>(() =>
      Promise.resolve(ok({ settings: settingsView(), models: [modelRow()] })),
    );
    installFakeNexus({
      app: { listBackups },
      memory: { status: statusMock, pickFolder, install },
      settings: { test, completeSetup },
    });
    await mountAsync(wrap(createElement(Setup, { onComplete })));
    await flush();

    expect(required<HTMLInputElement>('#setup-brain-folder').value).toBe(
      'C:/Utilisateurs/test/Documents/OmniAgent_Brain',
    );

    click(buttonByText('Groq'));
    setInputValue(required<HTMLInputElement>('#setup-base'), 'https://api.groq.com/openai/v1');
    setInputValue(required<HTMLInputElement>('#setup-key'), 'gsk-test');
    click(buttonByText('Tester'));
    await flush();

    expect(test).toHaveBeenCalledWith({ baseUrl: 'https://api.groq.com/openai/v1', apiKey: 'gsk-test' });
    expect(document.body.textContent).toContain('gpt-4o-mini');

    click(checkboxByLabel('gpt-4o-mini'));
    setInputValue(
      required<HTMLInputElement>('[aria-label="Identifiant du modèle à ajouter"]'),
      'mon-modele',
    );
    click(buttonByText('Ajouter'));
    expect(document.body.textContent).toContain('2 sélectionné(s) sur 6 maximum');

    click(buttonByText('Choisir un dossier'));
    await flush();
    expect(pickFolder).toHaveBeenCalledTimes(1);
    expect(required<HTMLInputElement>('#setup-brain-folder').value).toBe('C:/cerveau/choisi');

    click(buttonByText('1 Go'));
    expect(required<HTMLInputElement>('#setup-brain-size').value).toBe('1');
    expect(required<HTMLSelectElement>('[aria-label="Unité de taille du cerveau"]').value).toBe('Go');

    click(buttonByText('Installer Obsidian'));
    await flush();
    expect(install).toHaveBeenCalledTimes(1);
    expect(document.body.textContent).toContain('Obsidian est installé.');

    click(buttonByText("Démarrer l'agent"));
    await flush();

    expect(completeSetup).toHaveBeenCalledTimes(1);
    expect(completeSetup.mock.calls[0][0]).toMatchObject({
      settings: {
        baseUrl: 'https://api.groq.com/openai/v1',
        apiKey: 'gsk-test',
        maxParallel: 2,
        onboardingDone: true,
        obsidianEnabled: true,
        obsidianVault: 'C:/cerveau/choisi',
        brainLimitMb: 1024,
        obsidianPrompted: true,
      },
    });
    expect(completeSetup.mock.calls[0][0].models).toEqual([
      {
        name: 'gpt-4o-mini',
        provider: 'Groq',
        api_model: 'gpt-4o-mini',
        specialty: 'general',
        temperature: 0.4,
      },
      {
        name: 'mon-modele',
        provider: 'Groq',
        api_model: 'mon-modele',
        specialty: 'general',
        temperature: 0.4,
      },
    ]);
    expect(onComplete).toHaveBeenCalledTimes(1);
  });

  it('valide les champs et filtre une longue liste de modèles', async () => {
    const onComplete = vi.fn();
    const models = Array.from({ length: 9 }, (_, index) => `modele-${index}`);
    const test = vi.fn<Bridge['settings']['test']>(() => Promise.resolve(ok({ models })));
    installFakeNexus({
      app: { listBackups: vi.fn(() => Promise.resolve(ok([]))) },
      memory: { status: vi.fn(() => Promise.resolve(ok(memoryStatus()))) },
      settings: { test, completeSetup: vi.fn() },
    });
    await mountAsync(wrap(createElement(Setup, { onComplete })));
    await flush();

    click(buttonByText("Démarrer l'agent"));
    expect(document.querySelector('[role="alert"]')?.textContent).toContain('Saisissez une clé API');

    setInputValue(required<HTMLInputElement>('#setup-key'), 'sk-test');
    click(buttonByText("Démarrer l'agent"));
    expect(document.querySelector('[role="alert"]')?.textContent).toContain(
      'Sélectionnez au moins un modèle.',
    );

    click(buttonByText('Tester'));
    await flush();
    const filter = required<HTMLInputElement>('[aria-label="Filtrer les modèles"]');
    setInputValue(filter, 'modele-1');
    expect(document.body.textContent).toContain('modele-1');
    expect(document.body.textContent).not.toContain('modele-2');
    expect(onComplete).not.toHaveBeenCalled();
  });
});

describe('page Models avec le faux pont', () => {
  function setupModelsBridge() {
    const settingsGet = vi.fn<Bridge['settings']['get']>(() =>
      Promise.resolve(ok(settingsView({ hasKey: false, keyHint: '', baseUrl: 'https://api.openai.com/v1' }))),
    );
    const list = vi.fn<Bridge['models']['list']>(() => Promise.resolve(ok([modelRow()])));
    const create = vi.fn<Bridge['models']['create']>((input) =>
      Promise.resolve(
        ok(modelRow({ ...input, id: 'model-2' } as Partial<ReturnType<typeof modelRow>>)),
      ),
    );
    const update = vi.fn<Bridge['models']['update']>((id, patch) =>
      Promise.resolve(ok(modelRow({ id, ...patch }))),
    );
    const remove = vi.fn<Bridge['models']['remove']>(() => Promise.resolve(ok({ ok: true })));
    installFakeNexus({
      settings: { get: settingsGet },
      models: { list, create, update, remove },
    });
    return { list, create, update, remove };
  }

  it('affiche l’alerte sans clé, ajoute, modifie, bascule et supprime un modèle', async () => {
    const bridge = setupModelsBridge();
    await mountAsync(wrap(createElement(Models)));
    await flush();

    expect(document.body.textContent).toContain('Sans clé API');
    expect(document.body.textContent).toContain('Modèle principal');

    click(buttonByText('Ajouter un modèle'));
    expect(dialog().textContent).toContain('Ajouter un modèle');
    click(buttonByText('Ajouter', dialog()));
    expect(dialog().textContent).toContain(
      'Le nom, le fournisseur et l’identifiant du modèle sont obligatoires.',
    );

    setInputValue(required<HTMLInputElement>('#model-name'), 'Nouveau modèle');
    setInputValue(required<HTMLInputElement>('#model-provider'), 'OpenAI');
    setInputValue(required<HTMLInputElement>('#model-api'), 'gpt-4o');
    click(buttonByText('Ajouter', dialog()));
    await flush();

    expect(bridge.create).toHaveBeenCalledWith({
      name: 'Nouveau modèle',
      provider: 'OpenAI',
      api_model: 'gpt-4o',
      specialty: 'general',
      temperature: 0.4,
    });
    expect(document.body.textContent).toContain('Modèle ajouté.');
    expect(document.querySelector('[role="dialog"]')).toBeNull();

    setInputValue(required<HTMLInputElement>('#weight-model-1'), '2');
    await advanceTimers(349);
    expect(bridge.update).not.toHaveBeenCalled();
    await advanceTimers(1);
    expect(bridge.update).toHaveBeenCalledWith('model-1', { weight: 2 });

    click(buttonByText('Désactiver'));
    await flush();
    expect(bridge.update).toHaveBeenCalledWith('model-1', { status: 'inactive' });
    expect(buttonByText('Activer')).toBeTruthy();

    click(required('[aria-label="Modifier Modèle principal"]'));
    setInputValue(required<HTMLInputElement>('#model-name'), 'Modèle renommé');
    click(buttonByText('Enregistrer', dialog()));
    await flush();
    expect(bridge.update).toHaveBeenCalledWith(
      'model-1',
      expect.objectContaining({ name: 'Modèle renommé' }),
    );

    click(required('[aria-label="Supprimer Modèle principal"]'));
    expect(dialog().textContent).toContain('Supprimer Modèle principal ?');
    click(buttonByText('Supprimer', dialog()));
    await flush();
    expect(bridge.remove).toHaveBeenCalledWith('model-1');
    expect(document.querySelector('[role="dialog"]')).toBeNull();
  });

  it('envoie un poids en attente quand la page se ferme', async () => {
    const bridge = setupModelsBridge();
    const mounted = await mountAsync(wrap(createElement(Models)));
    await flush();

    setInputValue(required<HTMLInputElement>('#weight-model-1'), '2.5');
    unmount(mounted);
    await flush();

    expect(bridge.update).toHaveBeenCalledWith('model-1', { weight: 2.5 });
  });
});

function setupSettingsBridge(options: { memory?: ReturnType<typeof memoryStatus> } = {}) {
  const baseSettings = settingsView();
  let currentMemory = options.memory ?? memoryStatus();
  const status = vi.fn<Bridge['memory']['status']>(() => Promise.resolve(ok(currentMemory)));
  const install = vi.fn<Bridge['memory']['install']>(() =>
    Promise.resolve(ok({ ok: true, installed: true })),
  );
  const choose = vi.fn<Bridge['memory']['choose']>(() =>
    Promise.resolve(ok({ canceled: false })),
  );
  const enable = vi.fn<Bridge['memory']['enable']>(() =>
    Promise.resolve(ok({ ...currentMemory, enabled: true })),
  );
  const setLimit = vi.fn<Bridge['memory']['setLimit']>((limitMb) => {
    currentMemory = {
      ...currentMemory,
      enabled: true,
      limitMb,
      limitBytes: limitMb * 1024 * 1024,
    };
    return Promise.resolve(ok(currentMemory));
  });
  const disable = vi.fn<Bridge['memory']['disable']>(() =>
    Promise.resolve(ok({ ...currentMemory, enabled: false })),
  );
  const open = vi.fn<Bridge['memory']['open']>(() =>
    Promise.resolve(ok({ ok: true, vault: currentMemory.vault })),
  );
  const settingsGet = vi.fn<Bridge['settings']['get']>(() => Promise.resolve(ok(baseSettings)));
  const settingsTest = vi.fn<Bridge['settings']['test']>(() =>
    Promise.resolve(ok({ models: ['gpt-4o-mini', 'gpt-4o'] })),
  );
  const settingsSave = vi.fn<Bridge['settings']['save']>((patch) =>
    Promise.resolve(ok(settingsView({ ...baseSettings, ...patch } as Partial<typeof baseSettings>))),
  );
  const clearKey = vi.fn<Bridge['settings']['clearKey']>(() =>
    Promise.resolve(ok(settingsView({ ...baseSettings, hasKey: false, keyHint: '' }))),
  );
  const modelsList = vi.fn<Bridge['models']['list']>(() => Promise.resolve(ok([modelRow()])));
  const info = vi.fn<Bridge['app']['info']>(() => Promise.resolve(ok(appInfo())));
  const listBackups = vi.fn<Bridge['app']['listBackups']>(() =>
    Promise.resolve(ok([backupFile()])),
  );
  const openLog = vi.fn<Bridge['app']['openLog']>(() => Promise.resolve(ok(true)));
  const exportData = vi.fn<Bridge['app']['exportData']>(() =>
    Promise.resolve(ok({ file: 'export.json' })),
  );
  const importData = vi.fn<Bridge['app']['importData']>(() =>
    Promise.resolve(ok({ canceled: true })),
  );
  const wipeData = vi.fn<Bridge['app']['wipeData']>(() => Promise.resolve(ok({ ok: true })));
  installFakeNexus({
    settings: { get: settingsGet, test: settingsTest, save: settingsSave, clearKey },
    models: { list: modelsList },
    app: { info, listBackups, openLog, exportData, importData, wipeData },
    memory: { status, install, choose, enable, setLimit, disable, open },
    backups: { list: vi.fn(() => Promise.resolve(ok([]))) },
    budget: { summary: vi.fn(() => Promise.resolve(ok(budgetSummary()))) },
    routes: { status: vi.fn(() => Promise.resolve(ok(routeStatus()))) },
  });
  return {
    status,
    install,
    choose,
    enable,
    setLimit,
    disable,
    open,
    settingsTest,
    settingsSave,
    clearKey,
    openLog,
    exportData,
    importData,
    wipeData,
  };
}

describe('page Settings avec le faux pont', () => {
  it('teste la connexion, enregistre les réglages et supprime la clé', async () => {
    const bridge = setupSettingsBridge();
    await mountAsync(wrap(createElement(Settings)));
    await flush();

    expect(required<HTMLInputElement>('#settings-base').value).toBe(
      'https://api.example.test/v1',
    );
    expect(document.body.textContent).toContain('nexus-01-data.json');

    setInputValue(required<HTMLInputElement>('#settings-key'), 'sk-nouvelle-cle');
    setInputValue(required<HTMLInputElement>('#settings-parallel'), '4');
    selectValue(required<HTMLSelectElement>('#settings-timeout'), '45000');
    setInputValue(required<HTMLInputElement>('#settings-calls'), '250');
    setInputValue(required<HTMLInputElement>('#settings-tokens'), '1000000');

    click(buttonByText('Tester'));
    await flush();
    expect(bridge.settingsTest).toHaveBeenCalledWith({
      baseUrl: 'https://api.example.test/v1',
      apiKey: 'sk-nouvelle-cle',
    });
    expect(document.body.textContent).toContain('2 modèle(s) disponible(s).');

    click(buttonByText('Enregistrer les paramètres'));
    await flush();
    expect(bridge.settingsSave).toHaveBeenCalledWith({
      baseUrl: 'https://api.example.test/v1',
      autoJudge: true,
      judgeModel: 'gpt-4o-mini',
      maxParallel: 4,
      timeoutMs: 45000,
      dailyCallLimit: 250,
      dailyTokenLimit: 1000000,
      expertMode: false,
      apiKey: 'sk-nouvelle-cle',
    });
    expect(required<HTMLInputElement>('#settings-key').value).toBe('');
    expect(document.body.textContent).toContain('Paramètres enregistrés.');

    click(buttonByText('Supprimer la clé enregistrée'));
    click(buttonByText('Oui, supprimer'));
    await flush();
    expect(bridge.clearKey).toHaveBeenCalledTimes(1);
    expect(document.body.textContent).toContain('Clé API supprimée de cet ordinateur.');
  });

  it('gère les actions du cerveau et la taille allouée', async () => {
    const bridge = setupSettingsBridge();
    await mountAsync(wrap(createElement(Settings)));
    await flush();

    click(buttonByText('Choisir un dossier'));
    await flush();
    expect(bridge.choose).toHaveBeenCalledTimes(1);
    expect(document.body.textContent).toContain('Dossier du cerveau mis à jour.');

    click(buttonByText('Créer le vault'));
    await flush();
    expect(bridge.enable).toHaveBeenCalledTimes(1);
    expect(document.body.textContent).toContain('Vault créé. La mémoire Obsidian est active.');

    click(buttonByText('1 Go'));
    click(buttonByText('Enregistrer la taille'));
    await flush();
    expect(bridge.setLimit).toHaveBeenCalledWith(1024);
    expect(document.body.textContent).toContain('Espace du cerveau enregistré.');
    expect(document.body.textContent).toContain('Changer de dossier');

    click(buttonByText('Changer de dossier'));
    await flush();
    expect(bridge.choose).toHaveBeenCalledTimes(2);

    click(buttonByText('Ouvrir le dossier'));
    await flush();
    expect(bridge.open).toHaveBeenCalledTimes(1);

    click(buttonByText('Désactiver'));
    await flush();
    expect(bridge.disable).toHaveBeenCalledTimes(1);
    expect(document.body.textContent).toContain('Mémoire Obsidian désactivée.');
  });

  it('ouvre le journal, exporte, restaure et efface les données', async () => {
    const bridge = setupSettingsBridge();
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});
    await mountAsync(wrap(createElement(Settings)));
    await flush();

    click(buttonByText('Ouvrir le journal'));
    expect(bridge.openLog).toHaveBeenCalledTimes(1);

    click(buttonByText('Exporter les données'));
    await flush();
    expect(bridge.exportData).toHaveBeenCalledTimes(1);
    expect(document.body.textContent).toContain('Export enregistré : export.json');

    click(buttonByText('Restaurer une sauvegarde'));
    click(buttonByText('Restaurer', dialog()));
    await flush();
    expect(bridge.importData).toHaveBeenCalledTimes(1);
    click(buttonByText('Annuler', dialog()));

    click(buttonByText('Effacer toutes mes données'));
    click(checkboxByLabel('Supprimer aussi les copies de secours locales', dialog()));
    click(buttonByText('Tout effacer', dialog()));
    await flush();
    expect(bridge.wipeData).toHaveBeenCalledWith({ removeBackups: true });
    expect(window.location.hash).toBe('#/console');
    consoleError.mockRestore();
  });
});

describe('page Evolution avec le faux pont', () => {
  it('affiche la tendance et déclenche un cycle', async () => {
    const baseState = statsPayload().state;
    const initial = statsPayload({
      state: { ...baseState, fitness: 82.5 },
      models: [modelRow({ tasks_completed: 5 })],
      generations: [
        generationRow({ id: 'gen-2', generation: 2, fitness: 80 }),
        generationRow({ id: 'gen-3', generation: 3, fitness: 82.5 }),
      ],
    });
    const updated = statsPayload({
      state: { ...baseState, generation: 4, fitness: 85 },
      models: [modelRow({ tasks_completed: 5 })],
      generations: [
        ...initial.generations,
        generationRow({ id: 'gen-4', generation: 4, fitness: 85 }),
      ],
    });
    const statsGet = vi
      .fn<Bridge['stats']['get']>()
      .mockResolvedValueOnce(ok(initial))
      .mockResolvedValueOnce(ok(updated));
    const evolveRun = vi.fn<Bridge['evolve']['run']>(() =>
      Promise.resolve(
        ok({
          generation: 4,
          fitness: 85,
          events: [eventRow({ id: 'evt-4', description: 'Nouveau cycle appliqué.' })],
          genome: {},
        }),
      ),
    );
    installFakeNexus({ stats: { get: statsGet }, evolve: { run: evolveRun } });
    await mountAsync(wrap(createElement(Evolution)));
    await flush();

    expect(document.body.textContent).toContain('82.5');
    expect(document.body.textContent).toContain('+2.5 pt au dernier cycle');

    click(buttonByText('Déclencher un cycle'));
    await flush();

    expect(evolveRun).toHaveBeenCalledTimes(1);
    expect(statsGet).toHaveBeenCalledTimes(2);
    expect(document.body.textContent).toContain('Nouveau cycle appliqué.');
    expect(document.body.textContent).toContain('Cycle 4 terminé.');
    expect(document.body.textContent).toContain('85.0');
  });

  it('désactive le cycle sans modèle noté et affiche les erreurs', async () => {
    const statsGet = vi.fn<Bridge['stats']['get']>(() =>
      Promise.resolve(ok(statsPayload({ models: [modelRow({ tasks_completed: 0 })], generations: [] }))),
    );
    installFakeNexus({
      stats: { get: statsGet },
      evolve: { run: vi.fn<Bridge['evolve']['run']>() },
    });
    await mountAsync(wrap(createElement(Evolution)));
    await flush();

    const trigger = buttonByText('Déclencher un cycle');
    expect(trigger.disabled).toBe(true);
    expect(document.body.textContent).toContain("Aucun modèle n'a encore de score");
  });
});

describe('page Journal avec le faux pont', () => {
  it('charge le flux et filtre évolution et tâches', async () => {
    const statsGet = vi.fn<Bridge['stats']['get']>(() =>
      Promise.resolve(
        ok(
          statsPayload({
            events: [
              eventRow({ id: 'evt-1', description: 'Poids ajusté pour Modèle principal.' }),
              eventRow({
                id: 'evt-2',
                type: 'mutation',
                description: 'Température réduite.',
                created_at: '2026-12-15T10:00:00.000Z',
              }),
            ],
          }),
        ),
      ),
    );
    const tasksList = vi.fn<Bridge['tasks']['list']>(() =>
      Promise.resolve(
        ok([
          taskRow(),
          taskRow({
            id: 'task-2',
            prompt: 'Tâche interrompue',
            status: 'stopped',
            created_at: '2026-12-14T10:00:00.000Z',
          }),
        ]),
      ),
    );
    installFakeNexus({ stats: { get: statsGet }, tasks: { list: tasksList } });
    await mountAsync(wrap(createElement(Journal)));
    await flush();

    expect(document.body.textContent).toContain('4 entrée(s)');
    expect(document.body.textContent).toContain('Poids ajusté pour Modèle principal.');
    expect(document.body.textContent).toContain('Explique la photosynthèse');

    click(buttonByText('Évolution'));
    expect(document.body.textContent).toContain('2 entrée(s)');
    expect(document.body.textContent).toContain('Température réduite.');
    expect(document.body.textContent).not.toContain('Explique la photosynthèse');

    click(buttonByText('Tâches'));
    expect(document.body.textContent).toContain('2 entrée(s)');
    expect(document.body.textContent).toContain('Tâche arrêtée');
    expect(document.body.textContent).not.toContain('Température réduite.');

    click(buttonByText('Tous'));
    expect(document.body.textContent).toContain('4 entrée(s)');
  });

  it('signale une erreur de chargement', async () => {
    installFakeNexus({
      stats: { get: vi.fn(() => Promise.resolve(fail('Journal illisible.'))) },
      tasks: { list: vi.fn(() => Promise.resolve(ok([]))) },
    });
    await mountAsync(wrap(createElement(Journal)));
    await flush();

    expect(document.body.textContent).toContain('Journal illisible.');
  });
});

describe('page Chat avec le faux pont', () => {
  it('charge l’historique, envoie un message, suit le flux, arrête et efface', async () => {
    const initialMessages = [
      chatMessage({ id: 'msg-user', role: 'user', content: 'Bonjour', author: 'Vous' }),
      chatMessage({ id: 'msg-agent' }),
    ];
    let messages = initialMessages;
    const list = vi.fn<Bridge['chat']['list']>(() => Promise.resolve(ok(messages)));
    const pending = deferred<Awaited<ReturnType<Bridge['chat']['send']>>>();
    const send = vi.fn<Bridge['chat']['send']>(() => pending.promise);
    const clear = vi.fn<Bridge['chat']['clear']>(() => Promise.resolve(ok({ ok: true })));
    const cancel = vi.fn<Bridge['run']['cancel']>(() => Promise.resolve(ok({ ok: true })));
    let listener: ((delta: StreamDelta) => void) | null = null;
    const stopStream = vi.fn();
    const onDelta = vi.fn<Bridge['stream']['onDelta']>((callback) => {
      listener = callback;
      return stopStream;
    });
    const statsGet = vi.fn<Bridge['stats']['get']>(() =>
      Promise.resolve(
        ok(
          statsPayload({
            models: [modelRow(), modelRow({ id: 'model-2', name: 'Modèle secondaire' })],
            settings: settingsView({ maxParallel: 2 }),
          }),
        ),
      ),
    );
    installFakeNexus({
      chat: { list, send, clear },
      stats: { get: statsGet },
      run: { cancel },
      stream: { onDelta },
    });
    await mountAsync(wrap(createElement(Chat)));
    await flush();

    expect(document.body.textContent).toContain('Bonjour, comment puis-je aider ?');
    expect(document.body.textContent).toContain('2 actif(s)');

    click(buttonByText('1 réponse(s), 1 retenue'));
    expect(document.body.textContent).toContain('Réponse du modèle principal.');

    const input = required<HTMLTextAreaElement>('#chat-input');
    setInputValue(input, 'Ma question');
    pressKey(input, 'Enter');
    await flush();

    expect(send).toHaveBeenCalledWith('Ma question', expect.any(String));
    const runId = send.mock.calls[0][1];
    expect(required('[aria-label="Arrêter la réponse"]')).toBeTruthy();

    expect(listener).not.toBeNull();
    await actAndFlush(() =>
      listener?.({
        runId,
        model_id: 'model-1',
        name: 'Modèle principal',
        provider: 'OpenAI',
        color: '#22d3ee',
        delta: 'Texte en direct',
      }),
    );
    expect(document.body.textContent).toContain('Texte en direct');

    click(required('[aria-label="Arrêter la réponse"]'));
    await flush();
    expect(cancel).toHaveBeenCalledWith(runId);

    messages = [...initialMessages, chatMessage({ id: 'msg-new', content: 'Réponse finale' })];
    pending.resolve(ok({ stopped: true }));
    await flush();

    expect(document.body.textContent).toContain('Réponse finale');
    expect(document.body.textContent).toContain(
      'Message arrêté : les réponses sont gardées dans l’historique, sans juge.',
    );

    click(required('[aria-label="Effacer la conversation"]'));
    expect(dialog().textContent).toContain('Effacer la conversation ?');
    click(buttonByText('Effacer', dialog()));
    await flush();

    expect(clear).toHaveBeenCalledTimes(1);
    expect(document.body.textContent).toContain('Démarrez la conversation');
    expect(document.body.textContent).toContain('Conversation effacée.');
  });

  it('restaure la saisie quand l’envoi échoue', async () => {
    const list = vi.fn<Bridge['chat']['list']>(() =>
      Promise.resolve(
        ok([
          chatMessage({ id: 'msg-user', role: 'user', content: 'Bonjour', author: 'Vous' }),
          chatMessage({ id: 'msg-agent' }),
        ]),
      ),
    );
    const send = vi.fn<Bridge['chat']['send']>(() =>
      Promise.resolve(fail('Le fournisseur ne répond pas.')),
    );
    const onDelta = vi.fn<Bridge['stream']['onDelta']>(() => vi.fn());
    installFakeNexus({
      chat: { list, send, clear: vi.fn() },
      stats: { get: vi.fn(() => Promise.resolve(ok(statsPayload()))) },
      run: { cancel: vi.fn() },
      stream: { onDelta },
    });
    await mountAsync(wrap(createElement(Chat)));
    await flush();

    const input = required<HTMLTextAreaElement>('#chat-input');
    setInputValue(input, 'Question perdue');
    click(required('[aria-label="Envoyer le message"]'));
    await flush();

    expect(send).toHaveBeenCalledWith('Question perdue', expect.any(String));
    expect(document.body.textContent).toContain('Le fournisseur ne répond pas.');
    expect(required<HTMLTextAreaElement>('#chat-input').value).toBe('Question perdue');
  });
});

describe('page Console avec le faux pont', () => {
  it('remplit un exemple, exécute, suit le flux, arrête et relit une tâche', async () => {
    const initialTask = taskRow();
    const newTask = taskRow({
      id: 'task-2',
      prompt: 'Analyse ce document',
      status: 'stopped',
      consensus_response: 'Réponse partielle conservée.',
    });
    let tasks = [initialTask];
    const tasksList = vi.fn<Bridge['tasks']['list']>(() => Promise.resolve(ok(tasks)));
    const pending = deferred<Awaited<ReturnType<Bridge['tasks']['run']>>>();
    const tasksRun = vi.fn<Bridge['tasks']['run']>(() => pending.promise);
    const cancel = vi.fn<Bridge['run']['cancel']>(() => Promise.resolve(ok({ ok: true })));
    let listener: ((delta: StreamDelta) => void) | null = null;
    const onDelta = vi.fn<Bridge['stream']['onDelta']>((callback) => {
      listener = callback;
      return vi.fn();
    });
    installFakeNexus({
      tasks: { list: tasksList, run: tasksRun },
      stats: {
        get: vi.fn(() =>
          Promise.resolve(
            ok(
              statsPayload({
                models: [modelRow(), modelRow({ id: 'model-2', name: 'Modèle secondaire' })],
                settings: settingsView({ maxParallel: 2 }),
              }),
            ),
          ),
        ),
      },
      run: { cancel },
      stream: { onDelta },
    });
    await mountAsync(wrap(createElement(Console)));
    await flush();

    expect(document.body.textContent).toContain('Explique la photosynthèse');
    const example = Array.from(document.querySelectorAll('button')).find((button) =>
      button.textContent?.startsWith('Écris une fonction Python'),
    );
    expect(example).toBeTruthy();
    if (example) click(example);
    expect(required<HTMLTextAreaElement>('#prompt').value).toContain(
      'Écris une fonction Python',
    );

    const prompt = required<HTMLTextAreaElement>('#prompt');
    setInputValue(prompt, 'Analyse ce document');
    pressKey(prompt, 'Enter', { ctrlKey: true });
    await flush();

    expect(tasksRun).toHaveBeenCalledWith('Analyse ce document', expect.any(String));
    const runId = tasksRun.mock.calls[0][1];
    expect(document.body.textContent).toContain('Interrogation de 2 modèle(s)');

    await advanceTimers(400);
    expect(document.body.textContent).toContain('0.4 s');

    expect(listener).not.toBeNull();
    await actAndFlush(() =>
      listener?.({
        runId,
        model_id: 'model-1',
        name: 'Modèle principal',
        provider: 'OpenAI',
        color: '#22d3ee',
        delta: 'Texte console en direct',
      }),
    );
    expect(document.body.textContent).toContain('Texte console en direct');

    click(buttonByText('Arrêter'));
    await flush();
    expect(cancel).toHaveBeenCalledWith(runId);

    tasks = [newTask, initialTask];
    pending.resolve(
      ok(
        runResult({
          task: newTask,
          results: [modelResult({ output: 'Réponse partielle conservée.' })],
          stopped: true,
        }),
      ),
    );
    await flush();

    expect(document.body.textContent).toContain('Tâche arrêtée');
    expect(document.body.textContent).toContain(
      'Tâche arrêtée : les scores ne sont pas enregistrés.',
    );
    expect(tasksList).toHaveBeenCalledTimes(2);

    const historyButton = Array.from(document.querySelectorAll('button')).find((button) =>
      button.textContent?.includes('Explique la photosynthèse'),
    );
    expect(historyButton).toBeTruthy();
    if (historyButton) click(historyButton);
    expect(document.body.textContent).toContain('Réponse retenue');
    expect(document.body.textContent).toContain(
      'La photosynthèse transforme la lumière en énergie.',
    );
  });

  it('affiche l’état vide et l’erreur d’exécution', async () => {
    const tasksRun = vi.fn<Bridge['tasks']['run']>(() =>
      Promise.resolve(fail('Le service est indisponible.')),
    );
    installFakeNexus({
      tasks: {
        list: vi.fn(() => Promise.resolve(ok([]))),
        run: tasksRun,
      },
      stats: { get: vi.fn(() => Promise.resolve(ok(statsPayload()))) },
      run: { cancel: vi.fn() },
      stream: { onDelta: vi.fn(() => vi.fn()) },
    });
    await mountAsync(wrap(createElement(Console)));
    await flush();

    expect(document.body.textContent).toContain('Aucune tâche enregistrée.');

    setInputValue(required<HTMLTextAreaElement>('#prompt'), 'Question sans réponse');
    click(buttonByText('Exécuter'));
    await flush();

    expect(tasksRun).toHaveBeenCalledWith('Question sans réponse', expect.any(String));
    expect(document.querySelector('[role="alert"]')?.textContent).toContain(
      'Le service est indisponible.',
    );
  });
});
