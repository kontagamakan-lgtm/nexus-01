import { afterEach, describe, expect, it, vi } from 'vitest';
import { ApiError, api, errorMessage } from '../src/lib/ipc';

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('ApiError', () => {
  it('conserve le code et le message', () => {
    const error = new ApiError('CODE', 'Message');
    expect(error).toBeInstanceOf(Error);
    expect(error.name).toBe('ApiError');
    expect(error.code).toBe('CODE');
    expect(error.message).toBe('Message');
  });
});

describe('errorMessage', () => {
  it('extrait le message des erreurs connues', () => {
    expect(errorMessage(new ApiError('CODE', 'Message API'))).toBe('Message API');
    expect(errorMessage(new Error('Message standard'))).toBe('Message standard');
    expect(errorMessage('texte')).toBe('Erreur inconnue.');
    expect(errorMessage(null)).toBe('Erreur inconnue.');
  });
});

describe('pont IPC', () => {
  it('transmet chaque appel au pont et renvoie les données', async () => {
    const unsubscribe = vi.fn();
    const callback = vi.fn();

    const cases: {
      path: string;
      args: unknown[];
      result: unknown;
      kind?: 'subscribe';
      run: () => unknown;
    }[] = [
      { path: 'app.info', args: [], result: { version: '1.1.0' }, run: () => api.app.info() },
      { path: 'app.openLog', args: [], result: true, run: () => api.app.openLog() },
      { path: 'app.exportData', args: [], result: { file: 'export.nexus' }, run: () => api.app.exportData() },
      { path: 'app.wipeData', args: [{ removeBackups: true }], result: { ok: true }, run: () => api.app.wipeData({ removeBackups: true }) },
      { path: 'app.importData', args: [], result: { file: 'data.json' }, run: () => api.app.importData() },
      { path: 'app.listBackups', args: [], result: [], run: () => api.app.listBackups() },
      { path: 'app.restoreBackup', args: ['copie.nexus'], result: { models: 1, tasks: 2 }, run: () => api.app.restoreBackup('copie.nexus') },
      { path: 'app.logError', args: ['message', 'pile'], result: true, run: () => api.app.logError('message', 'pile') },
      { path: 'storage.status', args: [], result: { locked: false }, run: () => api.storage.status() },
      { path: 'storage.retry', args: [], result: { locked: false }, run: () => api.storage.retry() },
      { path: 'storage.onStatus', args: [callback], result: unsubscribe, kind: 'subscribe', run: () => api.storage.onStatus(callback) },
      { path: 'stats.get', args: [], result: { taskCount: 0 }, run: () => api.stats.get() },
      { path: 'settings.get', args: [], result: { baseUrl: '' }, run: () => api.settings.get() },
      { path: 'settings.save', args: [{ maxParallel: 2 }], result: { maxParallel: 2 }, run: () => api.settings.save({ maxParallel: 2 }) },
      { path: 'settings.clearKey', args: [], result: { hasKey: false }, run: () => api.settings.clearKey() },
      { path: 'settings.test', args: [{ baseUrl: 'https://exemple.test/v1' }], result: { models: ['m1'] }, run: () => api.settings.test({ baseUrl: 'https://exemple.test/v1' }) },
      {
        path: 'settings.completeSetup',
        args: [
          {
            settings: { baseUrl: 'https://exemple.test/v1' },
            models: [
              { name: 'M', provider: 'openai', api_model: 'm1', specialty: 'general', temperature: 0.4 },
            ],
          },
        ],
        result: { settings: {}, models: [] },
        run: () =>
          api.settings.completeSetup({
            settings: { baseUrl: 'https://exemple.test/v1' },
            models: [
              { name: 'M', provider: 'openai', api_model: 'm1', specialty: 'general', temperature: 0.4 },
            ],
          }),
      },
      { path: 'models.list', args: [], result: [], run: () => api.models.list() },
      { path: 'models.create', args: [{ name: 'M' }], result: { id: 'm1' }, run: () => api.models.create({ name: 'M' }) },
      { path: 'models.update', args: ['m1', { name: 'M2' }], result: { id: 'm1' }, run: () => api.models.update('m1', { name: 'M2' }) },
      { path: 'models.remove', args: ['m1'], result: { ok: true }, run: () => api.models.remove('m1') },
      { path: 'tasks.list', args: [], result: [], run: () => api.tasks.list() },
      { path: 'tasks.run', args: ['demande', 'run-1'], result: { task: { id: 't1' } }, run: () => api.tasks.run('demande', 'run-1') },
      { path: 'run.cancel', args: ['run-1'], result: { ok: true }, run: () => api.run.cancel('run-1') },
      { path: 'chat.list', args: [], result: [], run: () => api.chat.list() },
      { path: 'chat.send', args: ['bonjour', 'run-1'], result: { ok: true }, run: () => api.chat.send('bonjour', 'run-1') },
      { path: 'chat.clear', args: [], result: { ok: true }, run: () => api.chat.clear() },
      { path: 'memory.status', args: [], result: { enabled: false }, run: () => api.memory.status() },
      { path: 'memory.install', args: [], result: { ok: true, installed: true }, run: () => api.memory.install() },
      { path: 'memory.pickFolder', args: [], result: { canceled: false, vault: 'C:/vault' }, run: () => api.memory.pickFolder() },
      { path: 'memory.choose', args: [], result: { canceled: false }, run: () => api.memory.choose() },
      { path: 'memory.enable', args: ['C:/vault'], result: { enabled: true }, run: () => api.memory.enable('C:/vault') },
      { path: 'memory.setLimit', args: [500], result: { limitMb: 500 }, run: () => api.memory.setLimit(500) },
      { path: 'memory.disable', args: [], result: { enabled: false }, run: () => api.memory.disable() },
      { path: 'memory.open', args: [], result: { ok: true, vault: 'C:/vault' }, run: () => api.memory.open() },
      { path: 'memory.onWriteError', args: [callback], result: unsubscribe, kind: 'subscribe', run: () => api.memory.onWriteError(callback) },
      { path: 'stream.onDelta', args: [callback], result: unsubscribe, kind: 'subscribe', run: () => api.stream.onDelta(callback) },
      { path: 'evolve.run', args: [], result: { generation: 1 }, run: () => api.evolve.run() },
      { path: 'agent.run', args: [{ prompt: 'aide' }], result: { runId: 'r1' }, run: () => api.agent.run({ prompt: 'aide' }) },
      { path: 'agent.pause', args: ['r1'], result: { ok: true }, run: () => api.agent.pause('r1') },
      { path: 'agent.resume', args: ['r1'], result: { ok: true }, run: () => api.agent.resume('r1') },
      { path: 'agent.cancel', args: ['r1'], result: { ok: true }, run: () => api.agent.cancel('r1') },
      { path: 'agent.listRuns', args: [], result: [], run: () => api.agent.listRuns() },
      { path: 'agent.getRun', args: ['r1'], result: { id: 'r1' }, run: () => api.agent.getRun('r1') },
      { path: 'agent.pickFolder', args: [], result: { canceled: false, path: 'C:/projet' }, run: () => api.agent.pickFolder() },
      { path: 'agent.onEvent', args: [callback], result: unsubscribe, kind: 'subscribe', run: () => api.agent.onEvent(callback) },
      { path: 'approval.onRequest', args: [callback], result: unsubscribe, kind: 'subscribe', run: () => api.approval.onRequest(callback) },
      { path: 'approval.respond', args: ['a1', true, ''], result: { settled: true, id: 'a1' }, run: () => api.approval.respond('a1', true, '') },
      { path: 'approval.pending', args: [], result: [], run: () => api.approval.pending() },
      { path: 'autonomy.status', args: [], result: { enabled: false }, run: () => api.autonomy.status() },
      { path: 'autonomy.run', args: [{ goal: 'objectif' }], result: { runId: 'r2' }, run: () => api.autonomy.run({ goal: 'objectif' }) },
      { path: 'autonomy.resume', args: [], result: { ok: true }, run: () => api.autonomy.resume() },
      { path: 'autonomy.pause', args: [], result: { ok: true }, run: () => api.autonomy.pause() },
      { path: 'autonomy.cancel', args: [], result: { ok: true }, run: () => api.autonomy.cancel() },
      { path: 'schedules.list', args: [], result: [], run: () => api.schedules.list() },
      { path: 'schedules.create', args: [{ title: 'T' }], result: { id: 's1' }, run: () => api.schedules.create({ title: 'T' }) },
      { path: 'schedules.update', args: ['s1', { title: 'T2' }], result: { id: 's1' }, run: () => api.schedules.update('s1', { title: 'T2' }) },
      { path: 'schedules.remove', args: ['s1'], result: { ok: true }, run: () => api.schedules.remove('s1') },
      { path: 'schedules.toggle', args: ['s1', false], result: { id: 's1' }, run: () => api.schedules.toggle('s1', false) },
      { path: 'projectMemory.list', args: [], result: [], run: () => api.projectMemory.list() },
      { path: 'projectMemory.add', args: [{ text: 'fait' }], result: { id: 'p1' }, run: () => api.projectMemory.add({ text: 'fait' }) },
      { path: 'projectMemory.update', args: ['p1', { text: 'fait 2' }], result: { id: 'p1' }, run: () => api.projectMemory.update('p1', { text: 'fait 2' }) },
      { path: 'projectMemory.remove', args: ['p1'], result: { ok: true }, run: () => api.projectMemory.remove('p1') },
      { path: 'vault.status', args: [], result: { exists: false }, run: () => api.vault.status() },
      { path: 'vault.create', args: ['motdepasse'], result: { exists: true }, run: () => api.vault.create('motdepasse') },
      { path: 'vault.unlock', args: ['motdepasse'], result: { locked: false }, run: () => api.vault.unlock('motdepasse') },
      { path: 'vault.lock', args: [], result: { locked: true }, run: () => api.vault.lock() },
      { path: 'vault.list', args: [], result: [], run: () => api.vault.list() },
      { path: 'vault.add', args: [{ service: 'site' }], result: { id: 'v1' }, run: () => api.vault.add({ service: 'site' }) },
      { path: 'vault.update', args: ['v1', { service: 'site2' }], result: { id: 'v1' }, run: () => api.vault.update('v1', { service: 'site2' }) },
      { path: 'vault.remove', args: ['v1'], result: { ok: true }, run: () => api.vault.remove('v1') },
      { path: 'vault.reveal', args: ['v1'], result: { id: 'v1', secret: 's' }, run: () => api.vault.reveal('v1') },
      { path: 'vault.totp', args: ['v1'], result: { code: '123456', expiresIn: 10, period: 30 }, run: () => api.vault.totp('v1') },
      { path: 'vault.generate', args: [24], result: { password: 'secret' }, run: () => api.vault.generate(24) },
      { path: 'vault.backup', args: [], result: { ok: true, file: 'vault.bak' }, run: () => api.vault.backup() },
      { path: 'vault.audit', args: [], result: [], run: () => api.vault.audit() },
      { path: 'documents.stats', args: [], result: { files: 0 }, run: () => api.documents.stats() },
      { path: 'documents.build', args: ['docs'], result: { root: 'docs', files: 1 }, run: () => api.documents.build('docs') },
      { path: 'documents.search', args: ['texte', 10], result: [], run: () => api.documents.search('texte', 10) },
      { path: 'documents.ocrStatus', args: [], result: { available: false }, run: () => api.documents.ocrStatus() },
      { path: 'documents.ocr', args: ['scan.png'], result: { text: 'abc', chars: 3, truncated: false }, run: () => api.documents.ocr('scan.png') },
      { path: 'proposals.list', args: [], result: [], run: () => api.proposals.list() },
      { path: 'proposals.create', args: [{ title: 'P' }], result: { id: 'pr1' }, run: () => api.proposals.create({ title: 'P' }) },
      { path: 'proposals.approve', args: ['pr1'], result: { id: 'pr1' }, run: () => api.proposals.approve('pr1') },
      { path: 'proposals.reject', args: ['pr1', 'non'], result: { id: 'pr1' }, run: () => api.proposals.reject('pr1', 'non') },
      { path: 'backups.list', args: [], result: [], run: () => api.backups.list() },
      { path: 'backups.create', args: [], result: { ok: true, name: 'b1' }, run: () => api.backups.create() },
      { path: 'backups.drill', args: ['b1'], result: { ok: true, name: 'b1' }, run: () => api.backups.drill('b1') },
      { path: 'backups.restore', args: ['b1'], result: { ok: true, name: 'b1' }, run: () => api.backups.restore('b1') },
      { path: 'traces.list', args: [], result: [], run: () => api.traces.list() },
      { path: 'traces.get', args: ['tr1'], result: { id: 'tr1' }, run: () => api.traces.get('tr1') },
      { path: 'traces.replay', args: ['tr1', true], result: { runId: 'tr1' }, run: () => api.traces.replay('tr1', true) },
      { path: 'traces.audit', args: [], result: [], run: () => api.traces.audit() },
      { path: 'traces.verify', args: [], result: { audit: { ok: true }, chain: { ok: true } }, run: () => api.traces.verify() },
      { path: 'traces.metrics', args: [], result: { summary: { total: 0 } }, run: () => api.traces.metrics() },
      { path: 'evolution.status', args: [], result: { enabled: false }, run: () => api.evolution.status() },
      { path: 'evolution.scan', args: [], result: { enabled: true, created: [] }, run: () => api.evolution.scan() },
      { path: 'evolution.apply', args: ['e1'], result: { outcome: {} }, run: () => api.evolution.apply('e1') },
      { path: 'evolution.reject', args: ['e1'], result: { proposal: {} }, run: () => api.evolution.reject('e1') },
      { path: 'notifications.list', args: [], result: [], run: () => api.notifications.list() },
      { path: 'notifications.onEvent', args: [callback], result: unsubscribe, kind: 'subscribe', run: () => api.notifications.onEvent(callback) },
      { path: 'budget.summary', args: [], result: { weekUsd: 0 }, run: () => api.budget.summary() },
      { path: 'routes.status', args: [], result: { count: 0, routes: [] }, run: () => api.routes.status() },
    ];

    const fakeWindow: { nexus: Record<string, unknown> } = { nexus: {} };
    const calls: { path: string; args: unknown[] }[] = [];

    for (const testCase of cases) {
      const parts = testCase.path.split('.');
      let parent = fakeWindow.nexus;
      for (const part of parts.slice(0, -1)) {
        if (!parent[part]) parent[part] = {};
        parent = parent[part] as Record<string, unknown>;
      }
      parent[parts[parts.length - 1]] = (...args: unknown[]) => {
        calls.push({ path: testCase.path, args });
        return testCase.kind === 'subscribe'
          ? unsubscribe
          : Promise.resolve({ ok: true, data: testCase.result });
      };
    }

    vi.stubGlobal('window', fakeWindow);

    for (const testCase of cases) {
      calls.length = 0;
      const value = await testCase.run();
      const expected = testCase.kind === 'subscribe' ? unsubscribe : testCase.result;
      expect({ path: testCase.path, value }).toEqual({ path: testCase.path, value: expected });
      expect({ path: testCase.path, calls: [...calls] }).toEqual({
        path: testCase.path,
        calls: [{ path: testCase.path, args: testCase.args }],
      });
    }
  });

  it('refuse un appel quand le pont est absent', () => {
    vi.stubGlobal('window', {});
    expect(() => api.stats.get()).toThrow("L'interface Windows n'est pas disponible.");
    try {
      api.stats.get();
    } catch (error) {
      expect(error).toBeInstanceOf(ApiError);
      expect((error as ApiError).code).toBe('NO_BRIDGE');
    }
  });

  it('signale un pont qui rejette la promesse', async () => {
    vi.stubGlobal('window', {
      nexus: { stats: { get: () => Promise.reject(new Error('panne')) } },
    });
    await expect(api.stats.get()).rejects.toMatchObject({
      name: 'ApiError',
      code: 'IPC',
      message: "Le noyau de l'application ne répond pas.",
    });
  });

  it('signale une réponse absente ou non valide', async () => {
    vi.stubGlobal('window', { nexus: { stats: { get: () => Promise.resolve(null) } } });
    await expect(api.stats.get()).rejects.toMatchObject({
      code: 'IPC',
      message: "Réponse invalide du noyau de l'application.",
    });

    vi.stubGlobal('window', { nexus: { stats: { get: () => Promise.resolve('texte') } } });
    await expect(api.stats.get()).rejects.toMatchObject({
      code: 'IPC',
      message: "Réponse invalide du noyau de l'application.",
    });
  });

  it('propage une erreur structurée du pont', async () => {
    vi.stubGlobal('window', {
      nexus: {
        stats: {
          get: () => Promise.resolve({ ok: false, error: { code: 'REFUS', message: 'Action refusée' } }),
        },
      },
    });
    await expect(api.stats.get()).rejects.toMatchObject({
      name: 'ApiError',
      code: 'REFUS',
      message: 'Action refusée',
    });
  });

  it('calcule hasBridge au chargement du module', async () => {
    vi.stubGlobal('window', undefined);
    vi.resetModules();
    const withoutBridge = await import('../src/lib/ipc');
    expect(withoutBridge.hasBridge).toBe(false);

    vi.stubGlobal('window', { nexus: {} });
    vi.resetModules();
    const withBridge = await import('../src/lib/ipc');
    expect(withBridge.hasBridge).toBe(true);
  });
});
