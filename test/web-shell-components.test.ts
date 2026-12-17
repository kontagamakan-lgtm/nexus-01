// @vitest-environment jsdom
import { createElement } from 'react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import AgentSettings from '../src/components/AgentSettings';
import ErrorBoundary from '../src/components/ErrorBoundary';
import Layout from '../src/components/Layout';
import ToastProvider from '../src/components/Toast';
import type { SettingsView } from '../src/lib/types';
import {
  actAndFlush,
  advanceTimers,
  buttonByText,
  byText,
  checkboxByLabel,
  cleanupMounted,
  click,
  deferred,
  flush,
  mount,
  mountAsync,
  required,
  setInputValue,
  unmount,
} from './helpers/dom';
import { installFakeNexus, removeFakeNexus } from './helpers/fake-nexus';
import { budgetSummary, routeStatus, settingsView, statsPayload } from './helpers/fixtures';

type Bridge = NonNullable<Window['nexus']>;
type StatsEnvelope = Awaited<ReturnType<Bridge['stats']['get']>>;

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
  Reflect.deleteProperty(navigator, 'clipboard');
  window.history.replaceState(null, '', '/');
});

function setupLayoutBridge(initial: StatsEnvelope) {
  let response = initial;
  const get = vi.fn<Bridge['stats']['get']>(() => Promise.resolve(response));
  installFakeNexus({ stats: { get } });
  return {
    get,
    setResponse(next: StatsEnvelope) {
      response = next;
    },
  };
}

function setupSettingsBridge(options: { settings?: SettingsView; pickPath?: string } = {}) {
  const settingsGet = vi.fn<Bridge['settings']['get']>(() =>
    Promise.resolve({ ok: true, data: options.settings ?? settingsView() }),
  );
  const settingsSave = vi.fn<Bridge['settings']['save']>((patch) =>
    Promise.resolve({ ok: true, data: settingsView({ ...options.settings, ...patch } as Partial<SettingsView>) }),
  );
  const budget = vi.fn<Bridge['budget']['summary']>(() =>
    Promise.resolve({ ok: true, data: budgetSummary() }),
  );
  const routes = vi.fn<Bridge['routes']['status']>(() =>
    Promise.resolve({ ok: true, data: routeStatus() }),
  );
  const pickFolder = vi.fn<Bridge['agent']['pickFolder']>(() =>
    Promise.resolve({ ok: true, data: { canceled: false, path: options.pickPath ?? 'C:/nouveau/dossier' } }),
  );
  installFakeNexus({
    settings: { get: settingsGet, save: settingsSave },
    budget: { summary: budget },
    routes: { status: routes },
    agent: { pickFolder },
  });
  return { settingsGet, settingsSave, budget, routes, pickFolder };
}

describe('Layout avec le faux pont', () => {
  it('charge les statistiques, suit actualisation, erreur et nouvelle tentative', async () => {
    const bridge = setupLayoutBridge({
      ok: true,
      data: statsPayload({
        state: {
          ...statsPayload().state,
          generation: 3,
          fitness: 82.5,
          tasks_processed: 7,
        },
        settings: settingsView({ hasKey: true }),
      }),
    });
    const view = await mountAsync(
      createElement(
        MemoryRouter,
        { initialEntries: ['/agent'] },
        createElement(Layout, null, createElement('p', null, 'contenu-test')),
      ),
    );

    expect(bridge.get).toHaveBeenCalledTimes(1);
    expect(document.title).toBe('Agent · NEXUS-01');
    expect(document.body.textContent).toContain('Outils, autonomie, coffre, documents');
    expect(document.body.textContent).toContain('contenu-test');
    expect(document.body.textContent).toContain('Noyau prêt');
    expect(document.body.textContent).toContain('7 tâche(s)');
    expect(document.body.textContent).toContain('PRÊT');
    expect(document.body.textContent).toContain('82.5 %');
    expect(document.body.textContent).not.toContain('Aucune clé API.');

    await advanceTimers(20000);
    expect(bridge.get).toHaveBeenCalledTimes(2);

    bridge.setResponse({
      ok: false,
      error: { code: 'IPC', message: 'Noyau indisponible.' },
    });
    await actAndFlush(() => {
      window.dispatchEvent(new Event('nexus:refresh'));
    });
    expect(bridge.get).toHaveBeenCalledTimes(3);
    expect(document.body.textContent).toContain('NOYAU MUET');
    expect(document.body.textContent).toContain('Noyau indisponible.');

    bridge.setResponse({
      ok: true,
      data: statsPayload({
        state: { ...statsPayload().state, tasks_processed: 9 },
        settings: settingsView({ hasKey: true }),
      }),
    });
    click(buttonByText('Réessayer'));
    await flush();
    expect(bridge.get).toHaveBeenCalledTimes(4);
    expect(document.body.textContent).toContain('9 tâche(s)');
    expect(document.body.textContent).not.toContain('NOYAU MUET');

    unmount(view);
    await advanceTimers(20000);
    expect(bridge.get).toHaveBeenCalledTimes(4);
  });

  it('affiche l’avertissement sans clé et navigue entre les routes', async () => {
    setupLayoutBridge({
      ok: true,
      data: statsPayload({ settings: settingsView({ hasKey: false }) }),
    });
    await mountAsync(
      createElement(
        MemoryRouter,
        { initialEntries: ['/route-inconnue'] },
        createElement(Layout, null, createElement('p', null, 'enfant')),
      ),
    );

    expect(document.title).toBe("Console d'orchestration · NEXUS-01");
    expect(document.body.textContent).toContain("Console d'orchestration");
    expect(document.body.textContent).toContain('À configurer');
    expect(document.body.textContent).toContain('SANS CLÉ');
    expect(document.body.textContent).toContain('Aucune clé API.');
    const settingsLink = byText<HTMLAnchorElement>('a', 'Ouvrir les paramètres');
    expect(settingsLink.getAttribute('href')).toBe('/parametres');

    click(byText<HTMLAnchorElement>('a', 'Chat'));
    await flush();
    expect(document.title).toBe('Chat · NEXUS-01');
    expect(document.body.textContent).toContain('Chaque message part vers vos modèles actifs');
  });
});

function Broken(): never {
  throw new Error('panne de rendu');
}

describe('ErrorBoundary avec actions', () => {
  it('affiche l’erreur, journalise via le pont et copie le détail', async () => {
    const logError = vi.fn<Bridge['app']['logError']>(() =>
      Promise.resolve({ ok: true, data: true }),
    );
    installFakeNexus({ app: { logError } });
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});
    const writeText = vi.fn<(value: string) => Promise<void>>(() => Promise.resolve());
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText },
    });

    mount(createElement(ErrorBoundary, null, createElement(Broken)));
    await flush();

    expect(consoleError).toHaveBeenCalled();
    expect(logError).toHaveBeenCalledWith(
      'panne de rendu',
      expect.stringContaining('panne de rendu'),
    );
    expect(document.body.textContent).toContain("L'interface a rencontré une erreur");
    expect(document.body.textContent).toContain('panne de rendu');
    expect(buttonByText('Recharger')).toBeTruthy();

    click(buttonByText('Copier le détail'));
    await flush();
    expect(writeText).toHaveBeenCalledWith(expect.stringContaining('panne de rendu'));
  });
});

describe('AgentSettings avec le faux pont', () => {
  it('charge et affiche les réglages, le budget, les routes et les fournisseurs', async () => {
    const config = settingsView({
      allowedRoot: 'C:/travail',
      webEnabled: false,
      browserEnabled: true,
      browserAllowedDomains: 'example.com, docs.python.org',
      shellEnabled: true,
      agentMaxSteps: 8,
      contextBudgetTokens: 6000,
      weeklyBudgetUsd: 5,
      monthlyBudgetUsd: 20,
      priceInputPerM: 0.5,
      priceOutputPerM: 1.5,
      evolutionEnabled: true,
      notifyDesktop: true,
      autonomyMode: true,
      autonomyAllowDangerous: false,
      autonomyMaxCyclesPerDay: 5,
      evolutionMaxCyclesPerDay: 3,
      hasKey: true,
    });
    const bridge = setupSettingsBridge({ settings: config });
    bridge.budget.mockResolvedValueOnce({ ok: true, data: budgetSummary() });
    bridge.routes.mockResolvedValueOnce({
      ok: true,
      data: routeStatus({
        count: 2,
        routes: [
          {
            id: 'main',
            label: 'Principal',
            provider: 'openai',
            baseUrl: 'https://api.example.test/v1',
            model: 'gpt-4o-mini',
            primary: true,
            hasKey: true,
            keyHint: 'sk-…1234',
          },
          {
            id: 'backup',
            label: 'Secours',
            provider: 'openai',
            baseUrl: 'https://secours.example.test/v1',
            model: '',
            primary: false,
            hasKey: false,
            keyHint: '',
          },
        ],
      }),
    });

    mount(createElement(ToastProvider, null, createElement(AgentSettings)));
    expect(document.querySelector('.animate-pulse')).not.toBeNull();
    await flush();

    expect(bridge.settingsGet).toHaveBeenCalledTimes(1);
    expect(required<HTMLInputElement>('#agent-root').value).toBe('C:/travail');
    expect(required<HTMLInputElement>('#agent-domains').value).toBe(
      'example.com, docs.python.org',
    );
    expect(required<HTMLInputElement>('#agent-steps').value).toBe('8');
    expect(required<HTMLInputElement>('#agent-context').value).toBe('6000');
    expect(required<HTMLInputElement>('#agent-model').value).toBe('gpt-4o-mini');
    expect(required<HTMLInputElement>('#auto-day').value).toBe('5');
    expect(required<HTMLInputElement>('#evo-day').value).toBe('3');
    expect(required<HTMLInputElement>('#budget-week').value).toBe('5');
    expect(required<HTMLInputElement>('#budget-month').value).toBe('20');
    expect(checkboxByLabel('Recherche web').checked).toBe(false);
    expect(checkboxByLabel('Navigateur intégré caché').checked).toBe(true);
    expect(checkboxByLabel('Shell (PowerShell)').checked).toBe(true);
    expect(checkboxByLabel('Notifications Windows').checked).toBe(true);
    expect(checkboxByLabel('Activer le mode autonome').checked).toBe(true);
    expect(checkboxByLabel('Autoriser les outils dangereux en autonome').checked).toBe(false);
    expect(checkboxByLabel('Auto-évolution limitée').checked).toBe(true);
    expect(document.body.textContent).toContain('Fournisseur de secours 1');
    expect(document.body.textContent).toContain('Clé principale enregistrée.');
    expect(document.body.textContent).toContain('Semaine 2026-W51');
    expect(document.body.textContent).toContain('1.2345 $');
    expect(document.body.textContent).toContain('/ 10.00 $');
    expect(document.body.textContent).toContain('Mois 2026-12');
    expect(document.body.textContent).toContain(
      'Routes actives : 2 · Principal (gpt-4o-mini) → Secours (modèle à définir)',
    );
  });

  it('affiche une notification si le chargement échoue et ignore les indicateurs facultatifs', async () => {
    const bridge = setupSettingsBridge();
    bridge.settingsGet.mockResolvedValueOnce({
      ok: false,
      error: { code: 'SETTINGS', message: 'Réglages indisponibles.' },
    });
    mount(createElement(ToastProvider, null, createElement(AgentSettings)));
    await flush();

    expect(document.body.textContent).toContain('Réglages indisponibles.');
    expect(document.querySelector('.animate-pulse')).toBeNull();
    expect(document.body.textContent).toContain('Agent, sécurité et autonomie');

    cleanupMounted();
    installFakeNexus({
      settings: {
        get: vi.fn<Bridge['settings']['get']>(() =>
          Promise.resolve({ ok: true, data: settingsView() }),
        ),
        save: vi.fn<Bridge['settings']['save']>() as Bridge['settings']['save'],
      },
      budget: {
        summary: vi.fn<Bridge['budget']['summary']>(() =>
          Promise.resolve({ ok: false, error: { code: 'B', message: 'Budget indisponible.' } }),
        ),
      },
      routes: {
        status: vi.fn<Bridge['routes']['status']>(() =>
          Promise.resolve({ ok: false, error: { code: 'R', message: 'Routes indisponibles.' } }),
        ),
      },
      agent: {
        pickFolder: vi.fn<Bridge['agent']['pickFolder']>() as Bridge['agent']['pickFolder'],
      },
    });
    await mountAsync(createElement(ToastProvider, null, createElement(AgentSettings)));
    expect(document.querySelector('.animate-pulse')).toBeNull();
    expect(required<HTMLInputElement>('#agent-root').value).toBe('C:/travail');
    expect(document.body.textContent).not.toContain('Semaine 2026-W51');
  });

  it('choisit un dossier, ajoute et retire un fournisseur', async () => {
    const bridge = setupSettingsBridge();
    bridge.pickFolder
      .mockResolvedValueOnce({ ok: true, data: { canceled: false, path: 'C:/nouveau/dossier' } })
      .mockResolvedValueOnce({ ok: true, data: { canceled: true } })
      .mockResolvedValueOnce({ ok: false, error: { code: 'PICK', message: 'Dossier refusé.' } });
    await mountAsync(createElement(ToastProvider, null, createElement(AgentSettings)));

    click(buttonByText('Choisir'));
    await flush();
    expect(required<HTMLInputElement>('#agent-root').value).toBe('C:/nouveau/dossier');

    click(buttonByText('Choisir'));
    await flush();
    expect(required<HTMLInputElement>('#agent-root').value).toBe('C:/nouveau/dossier');

    click(buttonByText('Choisir'));
    await flush();
    expect(document.body.textContent).toContain('Dossier refusé.');

    click(buttonByText('Ajouter un fournisseur'));
    const nameInputs = Array.from(document.querySelectorAll<HTMLInputElement>('input[placeholder="Nom"]'));
    expect(nameInputs).toHaveLength(2);
    expect(nameInputs[1].value).toBe('Secours 2');

    const card = nameInputs[1].closest<HTMLDivElement>('div.rounded-xl');
    if (!card) throw new Error('Carte fournisseur introuvable.');
    setInputValue(
      required<HTMLInputElement>('input[placeholder="Modèle API (ex : gpt-4o-mini)"]', card),
      ' gpt-4o-mini ',
    );
    setInputValue(
      required<HTMLInputElement>('input[placeholder="https://…/v1"]', card),
      ' https://secours.example/v1 ',
    );
    expect(
      required<HTMLInputElement>('input[placeholder="Modèle API (ex : gpt-4o-mini)"]', card).value,
    ).toBe(' gpt-4o-mini ');
    click(buttonByText('Retirer', card));
    expect(document.querySelectorAll('input[placeholder="Nom"]')).toHaveLength(1);
  });

  it('enregistre les réglages avec les nombres normalisés et les fournisseurs', async () => {
    const config = settingsView({
      providers: [
        {
          id: 'main',
          name: 'Principal',
          baseUrl: 'https://api.example.test/v1',
          model: 'gpt-4o-mini',
          enabled: true,
          hasKey: true,
          keyHint: 'sk-…1234',
        },
        {
          id: 'backup',
          name: 'Secours',
          baseUrl: 'https://secours.example.test/v1',
          model: 'gpt-4o-mini',
          enabled: true,
          hasKey: false,
          keyHint: '',
        },
      ],
    });
    const bridge = setupSettingsBridge({ settings: config });
    const saving = deferred<Awaited<ReturnType<Bridge['settings']['save']>>>();
    bridge.settingsSave.mockImplementationOnce(() => saving.promise);
    const onRefresh = vi.fn();
    window.addEventListener('nexus:refresh', onRefresh);

    await mountAsync(createElement(ToastProvider, null, createElement(AgentSettings)));
    setInputValue(required<HTMLInputElement>('#agent-root'), 'C:/nouveau');
    setInputValue(required<HTMLInputElement>('#agent-domains'), 'example.com, docs.python.org');
    setInputValue(required<HTMLInputElement>('#agent-steps'), '12');
    setInputValue(required<HTMLInputElement>('#agent-context'), '8000');
    setInputValue(required<HTMLInputElement>('#agent-model'), 'modele-x');
    setInputValue(required<HTMLInputElement>('#auto-day'), '6');
    setInputValue(required<HTMLInputElement>('#evo-day'), '4');
    setInputValue(required<HTMLInputElement>('#budget-week'), '1.5');
    setInputValue(required<HTMLInputElement>('#budget-month'), '25.25');
    setInputValue(required<HTMLInputElement>('#price-in'), '0.75');
    setInputValue(required<HTMLInputElement>('#price-out'), '2.5');
    click(checkboxByLabel('Recherche web'));
    click(checkboxByLabel('Navigateur intégré caché'));
    click(checkboxByLabel('Shell (PowerShell)'));
    click(checkboxByLabel('Notifications Windows'));
    click(checkboxByLabel('Activer le mode autonome'));
    click(checkboxByLabel('Autoriser les outils dangereux en autonome'));
    click(checkboxByLabel('Auto-évolution limitée'));

    const nameInputs = Array.from(document.querySelectorAll<HTMLInputElement>('input[placeholder="Nom"]'));
    const mainCard = nameInputs[0].closest<HTMLDivElement>('div.rounded-xl');
    const backupCard = nameInputs[1].closest<HTMLDivElement>('div.rounded-xl');
    if (!mainCard || !backupCard) throw new Error('Cartes fournisseur introuvables.');
    click(checkboxByLabel('Effacer la clé enregistrée', mainCard));
    const backupPassword = required<HTMLInputElement>('input[type="password"]', backupCard);
    setInputValue(backupPassword, ' secours-key ');

    click(buttonByText('Enregistrer les réglages agent'));
    expect(buttonByText('Enregistrement…').disabled).toBe(true);
    expect(bridge.settingsSave).toHaveBeenCalledTimes(1);
    const payload = bridge.settingsSave.mock.calls[0][0];
    expect(payload).toEqual({
      allowedRoot: 'C:/nouveau',
      webEnabled: true,
      browserEnabled: true,
      browserAllowedDomains: 'example.com, docs.python.org',
      shellEnabled: true,
      agentModel: 'modele-x',
      agentMaxSteps: 12,
      contextBudgetTokens: 8000,
      weeklyBudgetUsd: 1.5,
      monthlyBudgetUsd: 25.25,
      priceInputPerM: 0.75,
      priceOutputPerM: 2.5,
      evolutionEnabled: true,
      evolutionMaxCyclesPerDay: 4,
      notifyDesktop: false,
      autonomyMode: true,
      autonomyAllowDangerous: true,
      autonomyMaxCyclesPerDay: 6,
      providers: [
        {
          id: 'main',
          name: 'Principal',
          baseUrl: 'https://api.example.test/v1',
          model: 'gpt-4o-mini',
          enabled: true,
          clearKey: true,
        },
        {
          id: 'backup',
          name: 'Secours',
          baseUrl: 'https://secours.example.test/v1',
          model: 'gpt-4o-mini',
          enabled: true,
          apiKey: 'secours-key',
        },
      ],
    });

    await actAndFlush(() =>
      saving.resolve({
        ok: true,
        data: settingsView({
          allowedRoot: 'C:/depuis-reponse',
          hasKey: true,
          providers: [],
        }),
      }),
    );
    expect(required<HTMLInputElement>('#agent-root').value).toBe('C:/depuis-reponse');
    expect(document.querySelectorAll('input[placeholder="Nom"]')).toHaveLength(0);
    expect(bridge.budget).toHaveBeenCalledTimes(2);
    expect(bridge.routes).toHaveBeenCalledTimes(2);
    expect(onRefresh).toHaveBeenCalledTimes(1);
    expect(document.body.textContent).toContain('Réglages agent enregistrés.');
    expect(buttonByText('Enregistrer les réglages agent').disabled).toBe(false);
    window.removeEventListener('nexus:refresh', onRefresh);
  });

  it('affiche une notification quand l’enregistrement échoue', async () => {
    const bridge = setupSettingsBridge();
    bridge.settingsSave.mockResolvedValueOnce({
      ok: false,
      error: { code: 'SAVE', message: 'Échec de l’enregistrement.' },
    });
    await mountAsync(createElement(ToastProvider, null, createElement(AgentSettings)));

    click(buttonByText('Enregistrer les réglages agent'));
    await flush();
    expect(document.body.textContent).toContain('Échec de l’enregistrement.');
    expect(buttonByText('Enregistrer les réglages agent').disabled).toBe(false);
  });
});
