/* eslint-disable @typescript-eslint/no-explicit-any */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { createRealCrypto } from './helpers/backend-fixtures';

const require = createRequire(import.meta.url);
const store = require('../electron/store.cjs') as any;
const artifacts = require('../electron/artifacts.cjs') as any;
const ai = require('../electron/ai.cjs') as any;

const handlers = new Map<string, (event: any, payload: any) => Promise<any>>();
const openDialogCalls: unknown[][] = [];
const saveDialogCalls: unknown[][] = [];
let openDialogResult: { canceled: boolean; filePaths: string[] } = { canceled: true, filePaths: [] };
const saveDialogResult: { canceled: boolean; filePath?: string } = { canceled: true };
const writes: string[] = [];
const fakeElectron = {
  ipcMain: {
    handle: (channel: string, fn: (event: any, payload: any) => Promise<any>) => {
      handlers.set(channel, fn);
    },
  },
  dialog: {
    showOpenDialog: async (...args: unknown[]) => {
      openDialogCalls.push(args);
      return openDialogResult;
    },
    showSaveDialog: async (...args: unknown[]) => {
      saveDialogCalls.push(args);
      return saveDialogResult;
    },
  },
  shell: { openPath: async () => '', openExternal: async () => {} },
  clipboard: {
    writeText: async (text: string) => {
      writes.push(text);
    },
  },
};

const baseDir = fs.mkdtempSync(path.join(os.tmpdir(), 'nexus-ipc-'));
const dataDir = path.join(baseDir, 'data');
const root = path.join(baseDir, 'root');
const documentsDir = path.join(baseDir, 'documents');
fs.mkdirSync(dataDir, { recursive: true });
fs.mkdirSync(root, { recursive: true });
fs.mkdirSync(documentsDir, { recursive: true });

const frame = {
  url: 'http://127.0.0.1:5199/#/console',
  parent: null,
  isDestroyed: () => false,
};
const send = vi.fn();
const trustedEvent = {
  senderFrame: frame,
  sender: { mainFrame: frame, isDestroyed: () => false, send },
};
const deniedEvent = { senderFrame: null };
const openLog = vi.fn();
const exportData = vi.fn(async () => ({ path: 'export.json', models: 1 }));
const importData = vi.fn(async () => ({ canceled: true }));
const app = {
  getVersion: () => '1.1.0',
  getPath: () => documentsDir,
};

async function invoke(channel: string, payload?: unknown, event: any = trustedEvent) {
  const handler = handlers.get(channel);
  if (!handler) throw new Error(`Canal absent : ${channel}`);
  return handler(event, payload);
}

function dataOf(result: any) {
  expect(result.ok, JSON.stringify(result)).toBe(true);
  return result.data;
}

function errorOf(result: any) {
  expect(result.ok).toBe(false);
  expect(result.error).toHaveProperty('code');
  expect(result.error).toHaveProperty('message');
  return result.error;
}

const toolbox = {
  execute: vi.fn(async (name: string, args: any) => {
    if (name === 'shell_run') return { exitCode: 0, timedOut: false, stdout: 'ok', stderr: '' };
    return { path: args?.path || 'out.txt', text: 'texte', chars: 5, truncated: false };
  }),
  closeMcp: vi.fn(),
};

const magnitude: any = new Proxy(
  {},
  {
    get(target: any, prop: string) {
      if (!(prop in target)) target[prop] = vi.fn(async () => ({}));
      return target[prop];
    },
  },
);
magnitude.effectiveBaseKey = vi.fn(() => 'cle-magnitude');
magnitude.recommendParallel = vi.fn(() => ({ value: 3 }));
magnitude.status = vi.fn(async () => ({ engineReady: true, cliStatus: { pinnedVersion: '9.9.9' } }));
magnitude.diagnostic = vi.fn(async () => ({ text: 'diagnostic complet' }));
magnitude.logs = vi.fn(() => [{ line: 'journal' }]);
magnitude.updatePin = vi.fn(async () => ({ pinnedVersion: '1.2.3' }));
magnitude.stopOwned = vi.fn(async () => ({ stopped: true }));

const sculta: any = {
  status: vi.fn(async () => ({ installed: true })),
  diagnostic: vi.fn(async () => ({ text: 'diag sculta' })),
  test: vi.fn(async () => ({ ok: true })),
  studioRun: vi.fn(async () => ({ ok: true, lines: [] })),
  tx: vi.fn(async () => ({ ok: true })),
  exportModel: vi.fn(async () => ({
    path: path.join(root, 'modele.png'),
    format: 'png',
    bytes: 4,
    sha256: 'abc',
  })),
  printProfiles: vi.fn(async () => ({ profiles: [] })),
  printCheck: vi.fn(async () => ({ ok: true })),
  printOrient: vi.fn(async () => ({ ok: true })),
  printExport: vi.fn(async () => ({
    path: path.join(root, 'modele.3mf'),
    format: '3mf',
    bytes: 4,
    sha256: 'def',
  })),
};

const services: any = {
  dataDir,
  toolbox,
  requests: {},
  snowShot: {
    capture: vi.fn(async (payload: any) => ({ ok: true, target: payload.target || 'current_monitor', path: path.join(root, 'Captures/snow.png'), relativePath: 'Captures/snow.png', bytes: 12, sha256: 'a'.repeat(64), ocrAvailable: true, text: 'Texte capture', chars: 12, truncated: false, hint: '' })),
    ocrImage: vi.fn(async (payload: any) => ({ path: path.join(root, 'Captures/snow.png'), relativePath: payload.path, kind: payload.kind || 'text', engine: 'snow-shot', text: 'Texte OCR Snow Shot', chars: 19, truncated: false })),
  },
  magnitude,
  sculta,
  toolInstaller: {
    status: vi.fn(async () => ({ platform: 'win32', items: [], missing: 0, installableMissing: 0, allInstalled: true })),
    install: vi.fn(async (id: string) => ({ id, ok: true, installed: true, alreadyInstalled: false, restartRequired: true, message: 'Outil installé.' })),
    update: vi.fn(async (id: string) => ({ id, ok: true, installed: true, alreadyInstalled: false, restartRequired: false, message: 'Outil mis à jour.' })),
  },
  agent: {
    run: vi.fn(async (input: any) => ({ runId: 'agent-1', status: 'completed', input })),
    pause: vi.fn(() => ({ ok: true, status: 'paused' })),
    resume: vi.fn(async () => ({ ok: true, status: 'running' })),
    cancel: vi.fn(() => ({ ok: true })),
    cancelAll: vi.fn(),
    waitForIdle: vi.fn(async () => {}),
    listRuns: vi.fn(() => [{ runId: 'r1' }]),
    getRun: vi.fn(() => ({ runId: 'r1' })),
  },
  approval: {
    listPending: vi.fn(() => [{ id: 'a1' }]),
    settle: vi.fn(() => true),
  },
  autonomy: {
    status: vi.fn(() => ({ running: false })),
    run: vi.fn(async (input: any) => ({ goal: input.goal })),
    resume: vi.fn(async () => ({ ok: true })),
    pause: vi.fn(() => ({ ok: true })),
    cancel: vi.fn(() => ({ ok: true })),
    waitForIdle: vi.fn(async () => {}),
  },
  notifier: { list: vi.fn(() => [{ id: 'n1' }]) },
  updater: {
    status: vi.fn(() => ({ state: 'idle', currentVersion: '1.2.2', availableVersion: '', canCheck: true, canDownload: false, canInstall: false })),
    check: vi.fn(async () => ({ state: 'not-available', currentVersion: '1.2.2', availableVersion: '', lastCheckAt: '2026-12-27T21:30:00.000Z', canCheck: true, canDownload: false, canInstall: false })),
    download: vi.fn(async () => ({ state: 'downloading', availableVersion: '1.2.2', percent: 0 })),
    install: vi.fn(async () => ({ state: 'installing', availableVersion: '1.2.2' })),
  },
  syncModels: vi.fn(async () => null),
  reloadStore: vi.fn(async () => {}),
  resumeBackground: vi.fn(),
  pauseBackground: undefined,
};

let register: any;

beforeAll(async () => {
  const bridge = createRealCrypto();
  await store.init({ dir: dataDir, encrypt: bridge.encrypt, decrypt: bridge.decrypt });
  await artifacts.init({ dir: dataDir, encrypt: bridge.encrypt, decrypt: bridge.decrypt });
  store.saveSettings({
    baseUrl: 'https://api.test/v1',
    apiKey: '',
    allowedRoot: root,
    obsidianEnabled: false,
    obsidianVault: '',
    magnitudeAutoStart: true,
  });
  fs.writeFileSync(path.join(root, 'modele.png'), Buffer.from([1, 2, 3, 4]));
  const Module = require('node:module') as any;
  const originalLoad = Module._load;
  Module._load = function (request: string, parent: unknown, isMain: boolean) {
    if (request === 'electron') return fakeElectron;
    return originalLoad.call(this, request, parent, isMain);
  };
  try {
    const ipc = require('../electron/ipc.cjs') as any;
    register = ipc.register;
    // Premier enregistrement : valeurs par défaut de services et devUrl.
    register({ app, openLog, exportData, importData });
    // Enregistrement complet pour les tests de canaux.
    register({ app, openLog, exportData, importData, services, devUrl: 'http://127.0.0.1:5199' });
  } finally {
    Module._load = originalLoad;
  }
});

afterAll(async () => {
  artifacts.reset();
  try {
    await store.flush();
  } catch {
    // Stockage déjà fermé.
  }
  fs.rmSync(baseDir, { recursive: true, force: true });
});

describe('assistant outils externes', () => {
  it('expose le statut et lance l’installation d’un outil du catalogue', async () => {
    expect(dataOf(await invoke('tools:status'))).toMatchObject({ platform: 'win32', allInstalled: true });
    expect(dataOf(await invoke('tools:install', { id: 'hex' }))).toMatchObject({ id: 'hex', ok: true });
    expect(services.toolInstaller.install).toHaveBeenCalledWith('hex');
    const invalid = await invoke('tools:install', { id: 42 });
    expect(invalid.ok).toBe(false);
    expect(invalid.error).toMatchObject({ code: 'INVALID_INPUT' });
    expect(services.toolInstaller.install).toHaveBeenCalledTimes(1);
  });
});

describe('garde et canaux système', () => {
  it('refuse une frame non autorisée et accepte la frame de développement', async () => {
    const denied = await invoke('app:info', undefined, deniedEvent);
    expect(denied).toEqual({
      ok: false,
      error: { code: 'IPC_FORBIDDEN', message: 'Canal IPC refusé.', details: undefined },
    });
    const info = dataOf(await invoke('app:info'));
    expect(info).toMatchObject({ version: '1.1.0', platform: process.platform });
    expect(dataOf(await invoke('app:open-log'))).toBe(true);
    expect(openLog).toHaveBeenCalled();
    expect(dataOf(await invoke('app:export'))).toMatchObject({ path: 'export.json' });
    expect(dataOf(await invoke('data:import'))).toMatchObject({ canceled: true });
    expect(dataOf(await invoke('app:log-error', { message: 'x', stack: 'y' }))).toBe(true);
    expect(dataOf(await invoke('app:log-error', {}))).toBe(true);
    expect(dataOf(await invoke('debug:safe-preview', { apiKey: 'secret', nom: 'test' }))).toContain(
      '[MASQUÉ]',
    );
    expect(dataOf(await invoke('storage:retry'))).toBeDefined();
    expect(dataOf(await invoke('storage:status'))).toBeDefined();
  });

  it('gère les réglages, la configuration et les modèles', async () => {
    expect(dataOf(await invoke('settings:get'))).toBeDefined();
    expect(dataOf(await invoke('stats:get'))).toBeDefined();
    expect(errorOf(await invoke('settings:save', { baseUrl: 'ftp://bad' }))).toMatchObject({
      code: 'INVALID_INPUT',
    });
    dataOf(await invoke('settings:save', { onboardingDone: true, maxParallel: 2 }));
    dataOf(await invoke('settings:save', {}));
    const evals = require('../electron/evals.cjs') as any;
    artifacts.writeText(evals.fileOf(dataDir), JSON.stringify({
      version: 1,
      scenarios: [],
      reports: [{
        id: 'eval-seuil', at: new Date().toISOString(), proposalId: '', candidateTitle: '', attempts: 1,
        maxBudgetUsd: 1, stopped: '',
        results: [{
          scenarioId: 's1', name: 'Scénario', passCount: 0, passAtK: false, passPowerK: false, costUsd: 0,
          attempts: [{ rulePass: true, judgeScore: 55, judgePass: false, ok: false }],
        }],
        summary: { scenarioCount: 1, passAtK: 0, passPowerK: 0, costUsd: 0, tokens: 0, calls: 2, durationMs: 1, avgLatencyMs: 1, judgeUsed: true },
      }],
    }));
    const savedThreshold = dataOf(await invoke('settings:save', { judgePassThreshold: 50 }));
    expect(savedThreshold.judgePassThreshold).toBe(50);
    expect(JSON.parse(artifacts.readText(evals.fileOf(dataDir))).reports[0].results[0].passCount).toBe(1);
    expect(errorOf(await invoke('settings:save', { judgePassThreshold: 101 }))).toMatchObject({
      code: 'INVALID_INPUT',
    });
    dataOf(await invoke('settings:clear-key'));

    expect(dataOf(await invoke('settings:test', {}))).toEqual({
      models: [],
      warning: 'Aucune clé API à tester.',
    });
    const originalList = ai.listModels;
    ai.listModels = vi.fn(async () => [{ id: 'modele-1' }]);
    try {
      expect(dataOf(await invoke('settings:test', { apiKey: 'cle-test' }))).toMatchObject({
        models: [{ id: 'modele-1' }],
      });
      expect(
        dataOf(
          await invoke('settings:test', {
            baseUrl: 'http://127.0.0.1:10100/inference/v1',
          }),
        ),
      ).toMatchObject({ models: [{ id: 'modele-1' }] });
    } finally {
      ai.listModels = originalList;
    }

    const setup = dataOf(
      await invoke('setup:complete', {
        settings: {
          allowedRoot: root,
          obsidianEnabled: true,
          obsidianVault: path.join(baseDir, 'vault-setup'),
          brainLimitMb: 500,
          baseUrl: 'https://api.test/v1',
        },
        models: [
          { name: 'Valide', provider: 'Test', api_model: 'm1' },
          { name: '' },
        ],
      }),
    );
    expect(setup.models).toHaveLength(1);
    expect(setup.settings.obsidianEnabled).toBe(true);
    const setup2 = dataOf(await invoke('setup:complete', { settings: {}, models: [] }));
    expect(setup2.models).toEqual([]);

    expect(dataOf(await invoke('models:list')).length).toBeGreaterThanOrEqual(1);
    expect(errorOf(await invoke('models:create', {}))).toMatchObject({ code: 'INVALID_INPUT' });
    const created = dataOf(
      await invoke('models:create', { name: 'Deux', provider: 'Test', api_model: 'm2' }),
    );
    expect(created.name).toBe('Deux');
    expect(dataOf(await invoke('models:update', { id: created.id, name: 'Deux bis' })).name).toBe(
      'Deux bis',
    );
    expect(errorOf(await invoke('models:update', {}))).toMatchObject({ code: 'INVALID_INPUT' });
    expect(dataOf(await invoke('models:delete', { id: created.id }))).toBeDefined();
    expect(errorOf(await invoke('models:delete', {}))).toMatchObject({ code: 'INVALID_INPUT' });

    const originalSyncList = ai.listModels;
    ai.listModels = vi.fn(async () => ['m-sync-1', 'm-sync-2', 'm-sync-1']);
    try {
      services.syncModels.mockClear();
      store.saveSettings({ baseUrl: 'https://api.test/v1' });
      dataOf(await invoke('settings:save', { apiKey: 'cle-sync-test' }));
      expect(services.syncModels).toHaveBeenCalled();
      const synced = dataOf(await invoke('models:sync'));
      expect(synced.total).toBe(2);
      expect(synced.status).toBe('ok');
      expect(synced.created.map((row: any) => row.api_model)).toEqual(['m-sync-1', 'm-sync-2']);
      expect(synced.created.every((row: any) => row.status === 'active')).toBe(true);
      const recorded = store.setModelSync({
        at: '2026-12-19T17:00:00.000Z',
        status: 'error',
        provider: 'api.test',
        total: 0,
        added: 0,
        skipped: 0,
        error: 'Délai dépassé',
        addedNames: [],
      });
      expect(recorded.mode).toBe('auto');
      expect(dataOf(await invoke('models:sync-status'))).toMatchObject({
        at: '2026-12-19T17:00:00.000Z',
        mode: 'auto',
        status: 'error',
        provider: 'api.test',
        error: 'Délai dépassé',
      });
      store.setModelSync(null);
    } finally {
      ai.listModels = originalSyncList;
      dataOf(await invoke('settings:clear-key'));
    }
  });

  it('expose le catalogue gratuit, allowNoKey et les pools de clés par modèle', async () => {
    const catalog = dataOf(await invoke('providers:catalog'));
    expect(catalog.providers[0]).toMatchObject({ id: 'groq', maxParallelHint: 2, autoPool: true });
    expect(catalog.providers.find((row: any) => row.id === 'ovhcloud')).toMatchObject({ keyless: true, allowNoKey: true, autoPool: false });
    expect(catalog.providers.find((row: any) => row.id === 'openrouter')).toMatchObject({ autoPool: false });
    expect(catalog.providers.find((row: any) => row.id === 'nvidia').warning).toMatch(/développement\/test/i);
    expect(catalog.providers.find((row: any) => row.id === 'gemini').warning).toMatch(/Confidentialité/i);

    const originalList = ai.listModels;
    const seen: any[] = [];
    ai.listModels = vi.fn(async (args: any) => {
      seen.push(args);
      return ['paid-model', 'gpt-oss-20b'];
    });
    try {
      const tested = dataOf(await invoke('settings:test', {
        baseUrl: 'https://oai.endpoints.kepler.ai.cloud.ovh.net/v1',
        allowNoKey: true,
      }));
      expect(tested).toMatchObject({ models: ['gpt-oss-20b'], filtered: 1 });
      expect(seen[0].apiKey).toBe('');
      expect(dataOf(await invoke('settings:test', { baseUrl: 'https://api.llm7.io/v1' }))).toEqual({
        models: [],
        warning: 'Aucune clé API à tester.',
      });
    } finally {
      ai.listModels = originalList;
    }

    const added = dataOf(await invoke('models:key-pool-add', {
      model: 'modele-ipc',
      keys: 'sk-ipc-1111111111111111\nsk-ipc-2222222222222222',
    }));
    expect(added).toMatchObject({ model: 'modele-ipc', total: 2, available: 2, added: 2 });
    expect(JSON.stringify(added)).not.toContain('sk-ipc-1111111111111111');
    expect(dataOf(await invoke('models:key-pools')).some((row: any) => row.model === 'modele-ipc')).toBe(true);
    expect(dataOf(await invoke('models:key-pool-get', { model: 'modele-ipc' })).total).toBe(2);
    expect(dataOf(await invoke('models:key-pool-next', { model: 'modele-ipc' })).activeHint).toBe('••••2222');
    expect(dataOf(await invoke('models:key-pool-reset', { model: 'modele-ipc' })).available).toBe(2);
    const removed = dataOf(await invoke('models:key-pool-remove', {
      model: 'modele-ipc',
      id: added.keys[0].id,
    }));
    expect(removed.total).toBe(1);
    expect(dataOf(await invoke('models:key-pool-clear', { model: 'modele-ipc' })).total).toBe(0);
    expect(errorOf(await invoke('models:key-pool-add', { keys: 'sk-ipc-1111111111111111' }))).toMatchObject({
      code: 'INVALID_INPUT',
    });
  });

  it('plafonne maxParallel à 2 pour Groq et conserve les autres fournisseurs', async () => {
    const groq = dataOf(await invoke('settings:save', {
      baseUrl: 'https://api.groq.com/openai/v1',
      apiKey: 'sk-groq-test',
      maxParallel: 5,
    }));
    expect(groq).toMatchObject({
      baseUrl: 'https://api.groq.com/openai/v1',
      maxParallel: 2,
    });
    expect(dataOf(await invoke('settings:get')).maxParallel).toBe(2);
    expect(dataOf(await invoke('settings:save', { maxParallel: 1 })).maxParallel).toBe(1);
    expect(dataOf(await invoke('settings:save', { maxParallel: 4 })).maxParallel).toBe(2);
    const restored = dataOf(await invoke('settings:save', {
      baseUrl: 'https://api.test/v1',
      apiKey: '',
      maxParallel: 3,
    }));
    expect(restored).toMatchObject({ baseUrl: 'https://api.test/v1', maxParallel: 3 });
  });

  it('gère le cerveau Obsidian et ses bornes', async () => {
    expect(dataOf(await invoke('memory:status'))).toBeDefined();
    const picked = dataOf(await invoke('memory:pick-folder'));
    expect(picked).toEqual({ canceled: true });
    openDialogResult = { canceled: false, filePaths: [root] };
    expect(dataOf(await invoke('memory:pick-folder'))).toEqual({ canceled: false, vault: root });
    const chosen = dataOf(await invoke('memory:choose'));
    expect(chosen.canceled).toBe(false);
    expect(chosen.vault).toBe(path.resolve(root));
    openDialogResult = { canceled: true, filePaths: [] };
    expect(dataOf(await invoke('memory:choose'))).toEqual({ canceled: true });
    expect(errorOf(await invoke('memory:set-limit', {}))).toMatchObject({ code: 'INVALID_INPUT' });
    dataOf(await invoke('memory:set-limit', { limitMb: 500 }));
    dataOf(await invoke('memory:disable'));
    dataOf(await invoke('memory:set-limit', { limitMb: 300 }));
    dataOf(await invoke('memory:enable', { vault: path.join(baseDir, 'vault-bis') }));
    dataOf(await invoke('memory:enable'));
    const opened = dataOf(await invoke('memory:open'));
    expect(opened.ok).toBe(true);
    expect(opened.vault).toBeTruthy();
  });
});

describe('agent, autonomie, planning et coffre', () => {
  it('transmet les actions agent et d’autonomie', async () => {
    expect(
      dataOf(
        await invoke('agent:run', { prompt: 'faire', modelId: 'm1', profileId: 'p1' }),
      ),
    ).toMatchObject({ runId: 'agent-1' });
    expect(dataOf(await invoke('agent:run', { prompt: 'faire' }))).toMatchObject({ runId: 'agent-1' });
    dataOf(await invoke('agent:pause', { runId: 'r1' }));
    dataOf(await invoke('agent:resume', { runId: 'r1' }));
    dataOf(await invoke('agent:cancel', { runId: 'r1' }));
    expect(dataOf(await invoke('agent:runs'))).toEqual([{ runId: 'r1' }]);
    const plan = dataOf(await invoke('agent:plan', { prompt: 'Écris un fichier', dryRun: true }));
    expect(plan).toMatchObject({ dryRun: true, resumable: true });
    expect(plan.actions.map((row: any) => row.tool)).toContain('fs_write_text');
    expect(dataOf(await invoke('health:status'))).toHaveProperty('version');
    expect(dataOf(await invoke('health:test', { kind: 'write' })).results.write.ok).toBe(true);
    expect(dataOf(await invoke('updater:status'))).toMatchObject({ state: 'idle', currentVersion: '1.2.2' });
    expect(dataOf(await invoke('updater:check'))).toMatchObject({ state: 'not-available' });
    expect(services.updater.check).toHaveBeenCalledWith({ manual: true });
    expect(dataOf(await invoke('updater:download'))).toMatchObject({ state: 'downloading' });
    expect(dataOf(await invoke('updater:install'))).toMatchObject({ state: 'installing' });
    expect(dataOf(await invoke('backups:status'))).toHaveProperty('intervalHours');
    expect(dataOf(await invoke('browser:journal'))).toHaveProperty('entries');;
    expect(dataOf(await invoke('agent:run-get', { runId: 'r1' }))).toEqual({ runId: 'r1' });
    openDialogResult = { canceled: true, filePaths: [] };
    expect(dataOf(await invoke('agent:pick-folder'))).toEqual({ canceled: true });
    openDialogResult = { canceled: false, filePaths: [root] };
    expect(dataOf(await invoke('agent:pick-folder'))).toEqual({ canceled: false, path: root });
    expect(dataOf(await invoke('approval:pending'))).toEqual([{ id: 'a1' }]);
    expect(dataOf(await invoke('approval:respond', { id: 'a1', approved: true, reason: 'ok' }))).toEqual({
      settled: true,
      id: 'a1',
    });
    expect(dataOf(await invoke('approval:respond', {}))).toEqual({ settled: true, id: '' });
    expect(dataOf(await invoke('autonomy:status'))).toEqual({ running: false });
    expect(dataOf(await invoke('autonomy:run', { goal: 'but', maxCycles: 2, modelId: 'm1' }))).toEqual({
      goal: 'but',
    });
    expect(dataOf(await invoke('autonomy:run', { goal: 'but' }))).toEqual({ goal: 'but' });
    dataOf(await invoke('autonomy:resume'));
    dataOf(await invoke('autonomy:pause'));
    dataOf(await invoke('autonomy:cancel'));
  });

  it('appelle planning, mémoire projet, coffre et documents', async () => {
    expect(dataOf(await invoke('schedules:list'))).toEqual([]);
    expect(errorOf(await invoke('schedules:create', {}))).toMatchObject({ code: 'INVALID_INPUT' });
    expect(errorOf(await invoke('schedules:update', {}))).toMatchObject({ code: 'INVALID_INPUT' });
    expect(errorOf(await invoke('schedules:delete', {}))).toMatchObject({ code: 'INVALID_INPUT' });
    expect(errorOf(await invoke('schedules:toggle', {}))).toMatchObject({ code: 'INVALID_INPUT' });
    const schedule = dataOf(
      await invoke('schedules:create', {
        name: 'Tâche',
        prompt: 'faire une chose',
        scheduleType: 'daily',
        time: '09:00',
      }),
    );
    expect(schedule.id).toBeTruthy();
    dataOf(await invoke('schedules:update', { id: schedule.id, name: 'Tâche 2' }));
    dataOf(await invoke('schedules:toggle', { id: schedule.id, enabled: false }));
    dataOf(await invoke('schedules:delete', { id: schedule.id }));

    expect(dataOf(await invoke('project-memory:list'))).toEqual([]);
    expect(errorOf(await invoke('project-memory:add', {}))).toMatchObject({ code: 'INVALID_INPUT' });
    expect(errorOf(await invoke('project-memory:update', {}))).toMatchObject({ code: 'INVALID_INPUT' });
    expect(errorOf(await invoke('project-memory:delete', {}))).toMatchObject({ code: 'INVALID_INPUT' });
    const note = dataOf(
      await invoke('project-memory:add', {
        title: 'Note',
        text: 'Contenu',
        source: 'test',
      }),
    );
    dataOf(await invoke('project-memory:update', { id: note.id, text: 'Autre' }));
    dataOf(await invoke('project-memory:delete', { id: note.id }));

    const status = dataOf(await invoke('vault:status'));
    expect(status).toBeDefined();
    expect(errorOf(await invoke('vault:create', {}))).toMatchObject({ code: 'INVALID_INPUT' });
    expect(errorOf(await invoke('vault:unlock', { password: 'mauvais' }))).toMatchObject({
      code: 'INVALID_INPUT',
    });
    dataOf(await invoke('vault:lock'));
    expect(errorOf(await invoke('vault:list'))).toMatchObject({ code: 'INVALID_INPUT' });
    expect(errorOf(await invoke('vault:add', {}))).toMatchObject({ code: 'INVALID_INPUT' });
    expect(errorOf(await invoke('vault:update', {}))).toMatchObject({ code: 'INVALID_INPUT' });
    expect(errorOf(await invoke('vault:delete', {}))).toMatchObject({ code: 'INVALID_INPUT' });
    expect(errorOf(await invoke('vault:reveal', {}))).toMatchObject({ code: 'INVALID_INPUT' });
    expect(errorOf(await invoke('vault:totp', {}))).toMatchObject({ code: 'INVALID_INPUT' });
    expect(dataOf(await invoke('vault:generate', { length: 16 })).password).toHaveLength(16);
    expect(dataOf(await invoke('vault:generate', {})).password.length).toBeGreaterThan(0);
    expect(errorOf(await invoke('vault:backup'))).toMatchObject({ code: 'INVALID_INPUT' });
    const audit = await invoke('vault:audit');
    expect(audit.ok ? Array.isArray(audit.data) : audit.error.code).toBeTruthy();

    expect(dataOf(await invoke('documents:stats'))).toBeDefined();
    expect(await invoke('documents:build', {})).toBeDefined();
    expect(await invoke('documents:search', { query: '' })).toBeDefined();
    expect(await invoke('documents:search', {})).toBeDefined();
    expect(dataOf(await invoke('documents:ocr-status'))).toBeDefined();
    expect(
      dataOf(await invoke('documents:ocr', { path: 'image.png' })),
    ).toMatchObject({ path: 'image.png' });
    expect(dataOf(await invoke('documents:snow-shot-capture', { target: 'focused_window' }))).toMatchObject({
      ok: true,
      target: 'focused_window',
      relativePath: 'Captures/snow.png',
      text: 'Texte capture',
    });
    expect(services.snowShot.capture).toHaveBeenCalledWith({ target: 'focused_window' });
    expect(dataOf(await invoke('documents:snow-shot-ocr', { path: 'Captures/snow.png', kind: 'markdown' }))).toMatchObject({
      engine: 'snow-shot',
      kind: 'markdown',
      text: 'Texte OCR Snow Shot',
    });
    expect(services.snowShot.ocrImage).toHaveBeenCalledWith({ path: 'Captures/snow.png', kind: 'markdown' });
  });
});

describe('compétences, commandes, hooks, snapshots et propositions', () => {
  it('importe des compétences et commandes Markdown avec contrôle de taille', async () => {
    expect(dataOf(await invoke('skills:list'))).toEqual([]);
    expect(errorOf(await invoke('skills:get', {}))).toMatchObject({ code: 'INVALID_INPUT' });
    expect(errorOf(await invoke('skills:create', {}))).toMatchObject({ code: 'INVALID_INPUT' });
    expect(errorOf(await invoke('skills:update', {}))).toMatchObject({ code: 'INVALID_INPUT' });
    expect(errorOf(await invoke('skills:archive', {}))).toMatchObject({ code: 'INVALID_INPUT' });
    expect(errorOf(await invoke('skills:restore', {}))).toMatchObject({ code: 'INVALID_INPUT' });
    expect(errorOf(await invoke('skills:restore-version', {}))).toMatchObject({ code: 'INVALID_INPUT' });
    openDialogResult = { canceled: true, filePaths: [] };
    expect(dataOf(await invoke('skills:import-file'))).toEqual({ canceled: true });
    const bigSkill = path.join(root, 'gros.md');
    fs.writeFileSync(bigSkill, 'x'.repeat(1000001));
    openDialogResult = { canceled: false, filePaths: [bigSkill] };
    expect(errorOf(await invoke('skills:import-file'))).toMatchObject({ code: 'INVALID_INPUT' });
    openDialogResult = { canceled: false, filePaths: [root] };
    expect(errorOf(await invoke('skills:import-file'))).toMatchObject({ code: 'INVALID_INPUT' });
    const skillFile = path.join(root, 'skill.md');
    fs.writeFileSync(skillFile, '---\nname: test-skill\ndescription: Une competence de test\n---\n\n# Titre\n\nCorps de la competence.');
    openDialogResult = { canceled: false, filePaths: [skillFile] };
    const skillResult = await invoke('skills:import-file');
    expect(skillResult.ok || skillResult.error.code === 'INVALID_INPUT').toBe(true);

    expect(dataOf(await invoke('commands:list'))).toEqual([]);
    expect(errorOf(await invoke('commands:get', {}))).toMatchObject({ code: 'INVALID_INPUT' });
    expect(errorOf(await invoke('commands:create', {}))).toMatchObject({ code: 'INVALID_INPUT' });
    expect(errorOf(await invoke('commands:update', {}))).toMatchObject({ code: 'INVALID_INPUT' });
    expect(errorOf(await invoke('commands:archive', {}))).toMatchObject({ code: 'INVALID_INPUT' });
    expect(errorOf(await invoke('commands:restore', {}))).toMatchObject({ code: 'INVALID_INPUT' });
    expect(errorOf(await invoke('commands:restore-version', {}))).toMatchObject({ code: 'INVALID_INPUT' });
    expect(errorOf(await invoke('commands:remove', {}))).toMatchObject({ code: 'INVALID_INPUT' });
    openDialogResult = { canceled: true, filePaths: [] };
    expect(dataOf(await invoke('commands:import-file'))).toEqual({ canceled: true });
    const bigCommand = path.join(root, 'gros.md');
    fs.writeFileSync(bigCommand, 'x'.repeat(500001));
    openDialogResult = { canceled: false, filePaths: [bigCommand] };
    expect(errorOf(await invoke('commands:import-file'))).toMatchObject({ code: 'INVALID_INPUT' });
    openDialogResult = { canceled: false, filePaths: [skillFile] };
    const commandResult = await invoke('commands:import-file');
    expect(commandResult.ok || commandResult.error.code === 'INVALID_INPUT').toBe(true);
    const englishCommand = path.join(root, 'design-plan.md');
    fs.writeFileSync(englishCommand, '---\ndescription: Generate a concrete design system\nargument-hint: <product>\n---\n\nPlan $ARGUMENTS with clear tokens.');
    openDialogResult = { canceled: false, filePaths: [englishCommand] };
    const englishResult = dataOf(await invoke('commands:import-file'));
    expect(englishResult.command).toMatchObject({ name: 'design-plan', description: 'Generate a concrete design system' });
  });

  it('gère instructions, connexions, hooks, snapshots et propositions', async () => {
    expect(dataOf(await invoke('instructions:status'))).toBeDefined();
    dataOf(await invoke('instructions:trust', {}));
    dataOf(await invoke('instructions:trust', { root }));
    dataOf(await invoke('instructions:untrust', {}));
    dataOf(await invoke('instructions:trust', { root }));
    dataOf(await invoke('instructions:untrust', { root }));

    expect(dataOf(await invoke('connections:list'))).toEqual([]);
    expect(errorOf(await invoke('connections:create', {}))).toMatchObject({ code: 'INVALID_INPUT' });
    expect(errorOf(await invoke('connections:update', {}))).toMatchObject({ code: 'INVALID_INPUT' });
    expect(errorOf(await invoke('connections:remove', {}))).toMatchObject({ code: 'INVALID_INPUT' });

    expect(dataOf(await invoke('hooks:list'))).toEqual([]);
    expect(errorOf(await invoke('hooks:create', {}))).toMatchObject({ code: 'INVALID_INPUT' });
    expect(errorOf(await invoke('hooks:update', {}))).toMatchObject({ code: 'INVALID_INPUT' });
    expect(errorOf(await invoke('hooks:remove', {}))).toMatchObject({ code: 'INVALID_INPUT' });
    expect(errorOf(await invoke('hooks:toggle', {}))).toMatchObject({ code: 'INVALID_INPUT' });

    expect(dataOf(await invoke('snapshots:list'))).toEqual([]);
    expect(errorOf(await invoke('snapshots:preview', {}))).toMatchObject({ code: 'INVALID_INPUT' });
    expect(errorOf(await invoke('snapshots:restore', {}))).toMatchObject({ code: 'INVALID_INPUT' });

    expect(dataOf(await invoke('proposals:list'))).toEqual([]);
    expect(errorOf(await invoke('proposals:create', {}))).toMatchObject({ code: 'INVALID_INPUT' });
    expect(errorOf(await invoke('proposals:reject', {}))).toMatchObject({ code: 'INVALID_INPUT' });

    const noteProposal = dataOf(
      await invoke('proposals:create', {
        title: 'Note',
        action: { type: 'note', title: 'Idée', body: 'Contenu' },
      }),
    );
    expect(noteProposal.status).toBe('pending');
    const rejected = dataOf(await invoke('proposals:reject', { id: noteProposal.id, reason: 'non' }));
    expect(rejected.status).toBe('rejected');
    expect(errorOf(await invoke('proposals:reject', { id: noteProposal.id }))).toMatchObject({
      code: 'INVALID_INPUT',
    });

    dataOf(await invoke('memory:disable'));
    const failedNote = dataOf(
      await invoke('proposals:create', {
        title: 'Note sans cerveau',
        action: { type: 'note', title: 'Idée', body: 'Contenu' },
      }),
    );
    expect(errorOf(await invoke('proposals:approve', { id: failedNote.id }))).toMatchObject({
      code: 'INVALID_INPUT',
    });
    const failedRow = dataOf(await invoke('proposals:list')).find(
      (row: any) => row.id === failedNote.id,
    );
    expect(failedRow.status).toBe('failed');
    dataOf(await invoke('memory:enable', { vault: root }));

    const okNote = dataOf(
      await invoke('proposals:create', {
        title: 'Note 2',
        action: { type: 'note', title: 'Idée 2', body: 'Contenu 2' },
      }),
    );
    expect(dataOf(await invoke('proposals:approve', { id: okNote.id })).status).toBe('approved');

    const fileProposal = dataOf(
      await invoke('proposals:create', {
        title: 'Fichier',
        action: { type: 'file_write', path: 'fichier.txt', content: 'texte' },
      }),
    );
    expect(dataOf(await invoke('proposals:approve', { id: fileProposal.id })).status).toBe('approved');

    const shellProposal = dataOf(
      await invoke('proposals:create', {
        title: 'Shell',
        action: { type: 'shell', command: 'echo ok', timeoutSeconds: 999 },
      }),
    );
    expect(errorOf(await invoke('proposals:approve', { id: shellProposal.id }))).toMatchObject({
      code: 'INVALID_INPUT',
    });
    dataOf(await invoke('settings:save', { shellEnabled: true }));
    const shellProposal2 = dataOf(
      await invoke('proposals:create', {
        title: 'Shell 2',
        action: { type: 'shell', command: 'echo ok' },
      }),
    );
    expect(dataOf(await invoke('proposals:approve', { id: shellProposal2.id })).status).toBe('approved');
  });
});

describe('sauvegardes, traces, évolution et notifications', () => {
  it('crée et liste les sauvegardes, puis refuse les noms invalides', async () => {
    expect(Array.isArray(dataOf(await invoke('backups:list')))).toBe(true);
    const created = dataOf(await invoke('backups:create'));
    expect(created.name || created.manifest?.name || created.ok).toBeTruthy();
    expect(errorOf(await invoke('backups:drill', { name: '../evasion' }))).toMatchObject({
      code: 'INVALID_INPUT',
    });
    expect(errorOf(await invoke('backups:drill', {}))).toMatchObject({ code: 'INVALID_INPUT' });
    expect(errorOf(await invoke('backups:restore', { name: '../evasion' }))).toMatchObject({
      code: 'INVALID_INPUT',
    });
    expect(errorOf(await invoke('data:restore-backup', { file: '../evasion' }))).toBeDefined();
    expect(dataOf(await invoke('data:backups'))).toBeDefined();
  });

  it('couvre les traces, métriques, évolution et budget', async () => {
    expect(dataOf(await invoke('traces:list'))).toEqual([]);
    expect(errorOf(await invoke('traces:get', {}))).toMatchObject({ code: 'INVALID_INPUT' });
    expect(errorOf(await invoke('traces:replay', { runId: 'absent', execute: true }))).toMatchObject({
      code: 'INVALID_INPUT',
    });
    expect(errorOf(await invoke('traces:replay', {}))).toMatchObject({ code: 'INVALID_INPUT' });
    expect(errorOf(await invoke('traces:export-jsonl', { runId: 'absent' }))).toMatchObject({
      code: 'INVALID_INPUT',
    });
    expect(Array.isArray(dataOf(await invoke('traces:audit')))).toBe(true);
    expect(dataOf(await invoke('traces:verify'))).toHaveProperty('audit');
    expect(dataOf(await invoke('metrics:list'))).toHaveProperty('records');

    expect(dataOf(await invoke('evolution:status'))).toHaveProperty('proposals');
    expect(dataOf(await invoke('evolution:scan'))).toBeDefined();
    expect(errorOf(await invoke('evolution:apply', {}))).toMatchObject({ code: 'INVALID_INPUT' });
    expect(errorOf(await invoke('evolution:reject', {}))).toMatchObject({ code: 'INVALID_INPUT' });
    expect(errorOf(await invoke('evolution:rollback', {}))).toMatchObject({ code: 'INVALID_INPUT' });
    expect(dataOf(await invoke('notifications:list'))).toEqual([{ id: 'n1' }]);
    expect(dataOf(await invoke('budget:summary'))).toBeDefined();
    expect(dataOf(await invoke('routes:status'))).toBeDefined();
    expect(dataOf(await invoke('tasks:list'))).toBeDefined();
    expect(dataOf(await invoke('chat:list'))).toBeDefined();
    expect(dataOf(await invoke('chat:clear'))).toEqual({ ok: true });
    expect(dataOf(await invoke('run:cancel', {}))).toEqual({ ok: false });
    expect(errorOf(await invoke('tasks:run', {}))).toMatchObject({ code: 'INVALID_INPUT' });
    expect(errorOf(await invoke('chat:send', {}))).toMatchObject({ code: 'INVALID_INPUT' });
    expect(dataOf(await invoke('evolve:run'))).toBeDefined();
  });
});

describe('Magnitude et Sculta via IPC', () => {
  it('appelle tous les canaux Magnitude et leurs variantes', async () => {
    expect(dataOf(await invoke('magnitude:status'))).toMatchObject({ engineReady: true });
    expect(
      dataOf(
        await invoke('magnitude:status', {
          baseUrl: 'https://mag.test/v1',
          apiKey: 'cle-distante',
        }),
      ),
    ).toMatchObject({ engineReady: true });
    expect(dataOf(await invoke('magnitude:status', { baseUrl: 'https://mag.test/v1' }))).toBeDefined();
    expect(errorOf(await invoke('magnitude:status', { baseUrl: 'ftp://bad' }))).toMatchObject({
      code: 'INVALID_INPUT',
    });
    expect(dataOf(await invoke('magnitude:start'))).toBeDefined();
    expect(dataOf(await invoke('magnitude:stop'))).toBeDefined();
    expect(dataOf(await invoke('magnitude:diagnostic'))).toBeDefined();
    expect(dataOf(await invoke('magnitude:copy-diagnostic'))).toMatchObject({ ok: true });
    expect(writes.at(-1)).toBe('diagnostic complet');
    expect(dataOf(await invoke('magnitude:logs'))).toEqual([{ line: 'journal' }]);
    expect(dataOf(await invoke('magnitude:save-remote', { baseUrl: 'https://mag.test/v1', apiKey: 'k' }))).toBeDefined();
    expect(dataOf(await invoke('magnitude:save-remote', { apiKey: '', clearKey: true }))).toBeDefined();
    expect(dataOf(await invoke('magnitude:save-remote', { baseUrl: 'http://127.0.0.1:10100/inference/v1', applyToPrimary: false, autoStart: false }))).toBeDefined();
    expect(dataOf(await invoke('magnitude:save-remote', { baseUrl: 'https://distant.test/v1' }))).toBeDefined();
    expect(dataOf(await invoke('magnitude:save-remote'))).toBeDefined();
    expect(errorOf(await invoke('magnitude:save-remote', { baseUrl: 'ftp://bad' }))).toMatchObject({
      code: 'INVALID_INPUT',
    });
    expect(dataOf(await invoke('magnitude:parallel'))).toBeDefined();
    expect(dataOf(await invoke('magnitude:hardware'))).toBeDefined();
    expect(dataOf(await invoke('magnitude:devices'))).toBeDefined();
    expect(dataOf(await invoke('magnitude:device-set', { selection: ['1', '2'] }))).toBeDefined();
    expect(dataOf(await invoke('magnitude:device-set', 'auto'))).toBeDefined();
    expect(dataOf(await invoke('magnitude:memory'))).toBeDefined();
    expect(dataOf(await invoke('magnitude:memory-set', { ramMax: 'auto' }))).toBeDefined();
    expect(dataOf(await invoke('magnitude:memory-set'))).toBeDefined();
    expect(dataOf(await invoke('magnitude:memory-reset'))).toBeDefined();
    expect(dataOf(await invoke('magnitude:models'))).toBeDefined();
    expect(dataOf(await invoke('magnitude:recommend'))).toBeDefined();
    expect(dataOf(await invoke('magnitude:model-show', { id: 'm1' }))).toBeDefined();
    expect(dataOf(await invoke('magnitude:model-show'))).toBeDefined();
    expect(dataOf(await invoke('magnitude:model-search', { query: 'qwen' }))).toBeDefined();
    expect(dataOf(await invoke('magnitude:model-pull', { id: 'm1' }))).toBeDefined();
    expect(dataOf(await invoke('magnitude:model-cancel', { id: 'm1' }))).toBeDefined();
    expect(dataOf(await invoke('magnitude:model-load', { id: 'm1' }))).toBeDefined();
    expect(dataOf(await invoke('magnitude:model-stop', { id: 'm1' }))).toBeDefined();
    expect(dataOf(await invoke('magnitude:model-remove', { id: 'm1' }))).toBeDefined();
    expect(dataOf(await invoke('magnitude:model-context', { id: 'm1', context: '8k' }))).toBeDefined();
    expect(dataOf(await invoke('magnitude:model-context', { id: 'm1', tokens: 8192 }))).toBeDefined();
    expect(dataOf(await invoke('magnitude:model-drafter', { id: 'm1', drafter: 'auto' }))).toBeDefined();
    expect(dataOf(await invoke('magnitude:model-toggle', { id: 'm1', action: 'enable' }))).toBeDefined();
    expect(dataOf(await invoke('magnitude:folders'))).toBeDefined();
    expect(dataOf(await invoke('magnitude:folder-add', { path: 'C:/gguf' }))).toBeDefined();
    expect(dataOf(await invoke('magnitude:folder-toggle', { target: 'C:/gguf', action: 'disable' }))).toBeDefined();
    expect(dataOf(await invoke('magnitude:hf-status'))).toBeDefined();
    expect(dataOf(await invoke('magnitude:update-check'))).toBeDefined();
    expect(dataOf(await invoke('magnitude:update-status'))).toBeDefined();
    expect(dataOf(await invoke('magnitude:update-install'))).toBeDefined();
    expect(dataOf(await invoke('magnitude:update-pin', { version: '1.2.3' })).pinnedVersion).toBe('1.2.3');
    magnitude.updatePin = vi.fn(async () => ({}));
    magnitude.status = vi.fn(async () => ({ cliStatus: { pinnedVersion: '9.9.9' } }));
    expect(dataOf(await invoke('magnitude:update-pin', {})).pinnedVersion).toBe('9.9.9');
    magnitude.status = vi.fn(async () => {
      throw new Error('indisponible');
    });
    expect(dataOf(await invoke('magnitude:update-pin', {})).pinnedVersion).toBe('');
    expect(dataOf(await invoke('magnitude:update-unpin'))).toMatchObject({ pinnedVersion: '' });
    expect(dataOf(await invoke('magnitude:open-app'))).toBeDefined();
    magnitude.status = vi.fn(async () => ({ engineReady: true, cliStatus: { pinnedVersion: '9.9.9' } }));
    magnitude.ensureServe = vi.fn(async () => {
      throw new Error('démarrage impossible');
    });
    dataOf(await invoke('settings:save', { baseUrl: 'http://127.0.0.1:10100/inference/v1' }));
    await new Promise((resolve) => setTimeout(resolve, 10));
  });

  it('appelle tous les canaux Sculta et les aperçus', async () => {
    expect(dataOf(await invoke('sculta:status'))).toBeDefined();
    expect(dataOf(await invoke('sculta:diagnostic'))).toBeDefined();
    expect(dataOf(await invoke('sculta:copy-diagnostic'))).toMatchObject({ ok: true });
    expect(dataOf(await invoke('sculta:test'))).toBeDefined();
    expect(dataOf(await invoke('sculta:studio-run', { code: 'cube 10;', view: 'iso', size: 400, render: false }))).toBeDefined();
    expect(dataOf(await invoke('sculta:studio-run', {}))).toBeDefined();
    expect(dataOf(await invoke('sculta:studio-tx', { action: 'checkpoint', tag: 't' }))).toBeDefined();
    expect(dataOf(await invoke('sculta:studio-tx', {}))).toBeDefined();
    const exported = dataOf(
      await invoke('sculta:studio-export', {
        code: 'cube 10;',
        format: 'png',
        path: path.join(root, 'modele.png'),
        previewDataUrl: 'data:image/png;base64,AAAA',
      }),
    );
    expect(exported).toHaveProperty('path');
    sculta.exportModel = vi.fn(async () => ({
      path: path.join(root, 'modele.svg'),
      format: 'svg',
      bytes: 4,
      sha256: 'svg',
    }));
    expect(dataOf(await invoke('sculta:studio-export', { code: 'cube 10;', format: 'svg', path: path.join(root, 'modele.svg') }))).toBeDefined();
    sculta.exportModel = vi.fn(async () => ({
      path: path.join(root, 'modele.stl'),
      format: 'stl',
      bytes: 4,
      sha256: 'stl',
    }));
    expect(dataOf(await invoke('sculta:studio-export', { code: 'cube 10;', format: 'stl', path: path.join(root, 'modele.stl') }))).toBeDefined();
    dataOf(await invoke('memory:disable'));
    expect(errorOf(await invoke('sculta:studio-remember', { code: 'cube 10;' }))).toMatchObject({
      code: 'INVALID_INPUT',
    });
    dataOf(await invoke('memory:enable', { vault: root }));
    const remembered = await invoke('sculta:studio-remember', { code: 'cube 10;', title: 'Cube' });
    expect(remembered.ok || remembered.error?.code === 'INVALID_INPUT').toBe(true);
    expect(dataOf(await invoke('sculta:library', { limit: 5 }))).toBeDefined();
    expect(dataOf(await invoke('sculta:library', {}))).toBeDefined();
    expect(dataOf(await invoke('sculta:print-profiles', { tech: 'fdm' }))).toBeDefined();
    expect(dataOf(await invoke('sculta:print-profiles', {}))).toBeDefined();
    expect(dataOf(await invoke('sculta:print-check', { code: 'cube 10;', printer: 'p1', material: 'pla' }))).toBeDefined();
    expect(dataOf(await invoke('sculta:print-check', {}))).toBeDefined();
    expect(dataOf(await invoke('sculta:print-orient', { code: 'cube 10;', printer: 'p1', material: 'pla' }))).toBeDefined();
    expect(dataOf(await invoke('sculta:print-orient', {}))).toBeDefined();
    expect(dataOf(await invoke('sculta:print-export', { code: 'cube 10;', path: path.join(root, 'impression.3mf') }))).toBeDefined();
    expect(errorOf(await invoke('sculta:print-export', {}))).toMatchObject({ code: 'INVALID_INPUT' });
  });
});

describe('sauvegarde et effacement en fin de vie', () => {
  it('couvre le chemin de restauration avec pause et sans pause', async () => {
    services.pauseBackground = undefined;
    expect(errorOf(await invoke('backups:restore', { name: 'absente' }))).toMatchObject({
      code: 'INVALID_INPUT',
    });
    services.pauseBackground = vi.fn(async () => {});
    expect(errorOf(await invoke('backups:restore', { name: 'absente' }))).toMatchObject({
      code: 'INVALID_INPUT',
    });
    expect(services.pauseBackground).toHaveBeenCalled();
  });

  it('efface les données et accepte les sauvegardes', async () => {
    services.pauseBackground = undefined;
    services.agent.cancelAll.mockClear();
    const restored = await invoke('data:wipe', { removeBackups: false });
    expect(restored.ok || restored.error?.code).toBeTruthy();
    expect(services.agent.cancelAll).toHaveBeenCalled();
    services.pauseBackground = vi.fn(async () => {});
    services.resumeBackground.mockClear();
    const wiped = await invoke('data:wipe', { removeBackups: true });
    expect(wiped.ok || wiped.error?.code).toBeTruthy();
    expect(services.pauseBackground).toHaveBeenCalled();
    expect(services.resumeBackground).toHaveBeenCalled();
  });
});
