import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { describe, expect, it, vi } from 'vitest';
import { createRealCrypto } from './helpers/backend-fixtures';

const require = createRequire(import.meta.url);

type Settings = Record<string, unknown>;

type StoreApi = {
  init: (options: {
    dir: string;
    encrypt?: (value: string) => string | Promise<string>;
    decrypt?: (value: string) => string | Promise<string>;
  }) => Promise<{ status: string }>;
  saveSettings: (patch: Settings) => unknown;
  createModel: (input: Settings) => { id: string };
  flush: () => Promise<void>;
};

type CoreApi = {
  runTask: (
    store: StoreApi,
    input: Settings,
    options: Settings,
  ) => Promise<{ task: { status: string } }>;
  runChat: (
    store: StoreApi,
    input: Settings,
    options: Settings,
  ) => Promise<{ agentMsg: { content: string } }>;
};

type MemoryApi = {
  ensureVault: (input: string) => Promise<string>;
  flush: () => Promise<void>;
};

type ArtifactsApi = {
  init: (options: {
    dir: string;
    encrypt: (value: string) => Promise<string>;
    decrypt: (value: string) => Promise<string>;
  }) => Promise<{ ok: boolean }>;
  writeText: (file: string, value: string) => void;
  writeTextAsync: (file: string, value: string) => Promise<void>;
  reset?: () => void;
};

type MemoryBankApi = {
  flush: () => Promise<void>;
  status: (dataDir: string) => {
    observations: Array<{ statement: string }>;
    recent: Array<{ content: string }>;
  };
};

type ProjectMemoryApi = {
  add: (dataDir: string, input: Settings) => { id: string };
};

type ProviderRequest = {
  method: string;
  url: string;
  authorization: string;
  body: {
    model?: string;
    stream?: boolean;
    messages?: Array<{ role: string; content: string }>;
  } | null;
};

type LocalProvider = {
  baseUrl: string;
  requests: ProviderRequest[];
  close: () => Promise<void>;
};

const store = require('../electron/store.cjs') as StoreApi;
const core = require('../electron/core.cjs') as CoreApi;
const memory = require('../electron/memory.cjs') as MemoryApi;
const artifacts = require('../electron/artifacts.cjs') as ArtifactsApi;
const memoryBank = require('../electron/memory-bank.cjs') as MemoryBankApi;
const projectMemory = require('../electron/project-memory.cjs') as ProjectMemoryApi;

// Marge pour une charge CPU locale ; le test vérifie aussi que la note n’est pas écrite avant flush.
const MAX_RESPONSE_MS = 5000;

async function startLocalProvider(): Promise<LocalProvider> {
  const requests: ProviderRequest[] = [];
  const server = http.createServer((req, res) => {
    let raw = '';
    req.setEncoding('utf8');
    req.on('data', (chunk) => {
      raw += String(chunk);
    });
    req.on('end', () => {
      let body: ProviderRequest['body'] = null;
      try {
        body = raw ? (JSON.parse(raw) as ProviderRequest['body']) : null;
      } catch {
        body = null;
      }
      requests.push({
        method: String(req.method || ''),
        url: String(req.url || ''),
        authorization: String(req.headers.authorization || ''),
        body,
      });
      if (req.method !== 'POST' || req.url !== '/v1/chat/completions') {
        res.writeHead(404, { 'content-type': 'application/json' });
        res.end(JSON.stringify({ error: { message: 'Route inconnue' } }));
        return;
      }
      res.writeHead(200, {
        'content-type': 'text/event-stream; charset=utf-8',
        'cache-control': 'no-cache',
      });
      res.write(
        `data: ${JSON.stringify({ choices: [{ delta: { content: 'Réponse ' } }] })}\n\n`,
      );
      res.write(
        `data: ${JSON.stringify({ choices: [{ delta: { content: 'rapide.' } }] })}\n\n`,
      );
      res.end('data: [DONE]\n\n');
    });
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const address = server.address();
  if (!address || typeof address === 'string') {
    await new Promise<void>((resolve) => server.close(() => resolve()));
    throw new Error('Serveur local sans port.');
  }
  return {
    baseUrl: `http://127.0.0.1:${address.port}/v1`,
    requests,
    close: () =>
      new Promise<void>((resolve) => {
        server.close(() => resolve());
        server.closeAllConnections();
      }),
  };
}

async function setup(baseUrl: string): Promise<{ dir: string; vault: string }> {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'nexus-slow-note-'));
  const vault = path.join(dir, 'vault');
  await memory.ensureVault(vault);
  const bridge = createRealCrypto();
  await store.init({
    dir: path.join(dir, 'data'),
    encrypt: bridge.encrypt,
    decrypt: bridge.decrypt,
  });
  store.saveSettings({
    baseUrl,
    apiKey: 'cle-de-test',
    maxParallel: 1,
    autoJudge: false,
    obsidianEnabled: true,
    obsidianVault: vault,
  });
  store.createModel({
    name: 'Alpha',
    provider: 'Local',
    api_model: 'alpha',
    temperature: 0.4,
  });
  return { dir, vault };
}

function slowVault(vault: string): { mockRestore: () => void } {
  // Ralentit les lectures de taille du vault sans dépendre de la vitesse réelle du disque.
  const root = path.resolve(vault).toLowerCase();
  const originalStat = fs.promises.stat;
  const slowStat = async (target: fs.PathLike, ...rest: unknown[]): Promise<fs.Stats> => {
    const value = String(target).toLowerCase();
    if (value !== root && value.startsWith(root)) {
      await new Promise<void>((resolve) => setTimeout(resolve, 1500));
    }
    return (originalStat as unknown as (...args: unknown[]) => Promise<fs.Stats>)(target, ...rest);
  };
  return vi.spyOn(fs.promises, 'stat').mockImplementation(slowStat as unknown as typeof fs.promises.stat);
}

async function cleanup(dir: string): Promise<void> {
  await memory.flush();
  await store.flush();
  fs.rmSync(dir, { recursive: true, force: true });
}

describe('écriture Obsidian non bloquante', () => {
  it('ne retarde pas la réponse d’une tâche quand la note est lente', { timeout: 30000 }, async () => {
    const provider = await startLocalProvider();
    const { dir, vault } = await setup(provider.baseUrl);
    const slow = slowVault(vault);
    try {
      const started = performance.now();
      const result = await core.runTask(
        store,
        { prompt: 'Test tâche avec note lente', runId: 'slow-task-note' },
        {},
      );
      const elapsed = performance.now() - started;

      expect(result.task.status).toBe('completed');
      expect(elapsed).toBeLessThan(MAX_RESPONSE_MS);
      expect(provider.requests).toHaveLength(1);
      expect(provider.requests[0]).toMatchObject({
        method: 'POST',
        url: '/v1/chat/completions',
        authorization: 'Bearer cle-de-test',
        body: { model: 'alpha', stream: true },
      });
      expect(provider.requests[0]?.body?.messages).toContainEqual({
        role: 'user',
        content: 'Test tâche avec note lente',
      });
      // La réponse est partie avant la fin de l'écriture de la note.
      expect(fs.readdirSync(path.join(vault, '40_Taches'))).toHaveLength(0);

      await memory.flush();
      expect(fs.readdirSync(path.join(vault, '40_Taches'))).toHaveLength(1);
    } finally {
      slow.mockRestore();
      try {
        await cleanup(dir);
      } finally {
        await provider.close();
      }
    }
  });

  it('ne retarde pas la réponse d’un chat quand la note est lente', { timeout: 30000 }, async () => {
    const provider = await startLocalProvider();
    const { dir, vault } = await setup(provider.baseUrl);
    const slow = slowVault(vault);
    try {
      const started = performance.now();
      const result = await core.runChat(
        store,
        { message: 'Test chat avec note lente', runId: 'slow-chat-note' },
        {},
      );
      const elapsed = performance.now() - started;

      expect(result.agentMsg.content).toBe('Réponse rapide.');
      expect(elapsed).toBeLessThan(MAX_RESPONSE_MS);
      expect(provider.requests).toHaveLength(1);
      expect(provider.requests[0]).toMatchObject({
        method: 'POST',
        url: '/v1/chat/completions',
        authorization: 'Bearer cle-de-test',
        body: { model: 'alpha', stream: true },
      });
      expect(provider.requests[0]?.body?.messages?.at(-1)).toEqual({
        role: 'user',
        content: 'Test chat avec note lente',
      });
      // La réponse est partie avant la fin de l'écriture de la note.
      expect(fs.readdirSync(path.join(vault, '50_Conversations'))).toHaveLength(0);

      await memory.flush();
      expect(fs.readdirSync(path.join(vault, '50_Conversations'))).toHaveLength(1);
    } finally {
      slow.mockRestore();
      try {
        await cleanup(dir);
      } finally {
        await provider.close();
      }
    }
  });

  it(
    'ne retarde pas la réponse quand l’écriture de la mémoire apprenante est lente',
    { timeout: 30000 },
    async () => {
      const provider = await startLocalProvider();
      const { dir } = await setup(provider.baseUrl);
      const dataDir = path.join(dir, 'data');
      const bridge = createRealCrypto();
      const initialized = await artifacts.init({
        dir: dataDir,
        encrypt: bridge.encrypt,
        decrypt: bridge.decrypt,
      });
      expect(initialized.ok).toBe(true);
      projectMemory.add(dataDir, {
        text: 'Règle projet pour la mémoire apprenante.',
        scope: 'style',
        confidence: 0.9,
      });
      const slowWriteMs = 1500;
      let writes = 0;
      const originalWrite = artifacts.writeTextAsync;
      const slow = vi.spyOn(artifacts, 'writeTextAsync').mockImplementation(async (file, value) => {
        if (path.basename(file) === 'memory-bank.json') {
          writes += 1;
          await new Promise<void>((resolve) => setTimeout(resolve, slowWriteMs));
        }
        await originalWrite(file, value);
      });
      try {
        const taskStarted = performance.now();
        const task = await core.runTask(
          store,
          { prompt: 'Test tâche avec mémoire apprenante lente', runId: 'slow-task-bank' },
          { dataDir },
        );
        const taskElapsed = performance.now() - taskStarted;
        expect(task.task.status).toBe('completed');
        expect(writes).toBe(0);
        expect(taskElapsed).toBeLessThan(slowWriteMs);
        await memoryBank.flush();
        expect(writes).toBeGreaterThan(0);

        writes = 0;
        const chatStarted = performance.now();
        const chat = await core.runChat(
          store,
          { message: 'Test chat avec mémoire apprenante lente', runId: 'slow-chat-bank' },
          { dataDir },
        );
        const chatElapsed = performance.now() - chatStarted;
        expect(chat.agentMsg.content).toBe('Réponse rapide.');
        expect(writes).toBe(0);
        expect(chatElapsed).toBeLessThan(slowWriteMs);
        await memoryBank.flush();
        expect(writes).toBeGreaterThan(0);
        const status = memoryBank.status(dataDir);
        expect(status.observations.some((row) => row.statement.includes('Règle projet pour la mémoire apprenante'))).toBe(true);
        expect(status.recent.some((row) => row.content.includes('Test tâche avec mémoire apprenante lente'))).toBe(true);
        expect(status.recent.some((row) => row.content.includes('Test chat avec mémoire apprenante lente'))).toBe(true);
      } finally {
        slow.mockRestore();
        await memoryBank.flush();
        await memory.flush();
        await store.flush();
        artifacts.reset?.();
        fs.rmSync(dir, { recursive: true, force: true });
        await provider.close();
      }
    },
  );

  it('enchaîne deux tâches sans bloquer la seconde pendant une écriture mémoire lente', { timeout: 30000 }, async () => {
    const provider = await startLocalProvider();
    const { dir } = await setup(provider.baseUrl);
    const dataDir = path.join(dir, 'data');
    const bridge = createRealCrypto();
    const initialized = await artifacts.init({
      dir: dataDir,
      encrypt: bridge.encrypt,
      decrypt: bridge.decrypt,
    });
    expect(initialized.ok).toBe(true);
    let releaseWrite!: () => void;
    const writeGate = new Promise<void>((resolve) => {
      releaseWrite = resolve;
    });
    let markStarted!: () => void;
    const writeStarted = new Promise<void>((resolve) => {
      markStarted = resolve;
    });
    let writes = 0;
    const originalWrite = artifacts.writeTextAsync;
    const slow = vi.spyOn(artifacts, 'writeTextAsync').mockImplementation(async (file, value) => {
      if (path.basename(file) === 'memory-bank.json') {
        writes += 1;
        if (writes === 1) {
          markStarted();
          await writeGate;
        }
      }
      await originalWrite(file, value);
    });
    try {
      const firstStarted = performance.now();
      const first = await core.runTask(
        store,
        { prompt: 'Première tâche enchaînée', runId: 'chain-started' },
        { dataDir },
      );
      expect(first.task.status).toBe('completed');
      expect(performance.now() - firstStarted).toBeLessThan(2000);
      await Promise.race([
        writeStarted,
        new Promise<void>((_, reject) => setTimeout(() => reject(new Error('Écriture mémoire non démarrée.')), 3000)),
      ]);

      const secondStarted = performance.now();
      const second = await core.runTask(
        store,
        { prompt: 'Seconde tâche enchaînée', runId: 'chain-second' },
        { dataDir },
      );
      expect(second.task.status).toBe('completed');
      expect(performance.now() - secondStarted).toBeLessThan(1500);
      expect(provider.requests).toHaveLength(2);
      expect(writes).toBe(1);

      releaseWrite();
      await memoryBank.flush();
      const status = memoryBank.status(dataDir);
      expect(status.recent.some((row) => row.content.includes('Première tâche enchaînée'))).toBe(true);
      expect(status.recent.some((row) => row.content.includes('Seconde tâche enchaînée'))).toBe(true);
    } finally {
      releaseWrite();
      slow.mockRestore();
      await memoryBank.flush();
      await memory.flush();
      await store.flush();
      artifacts.reset?.();
      fs.rmSync(dir, { recursive: true, force: true });
      await provider.close();
    }
  });
});
