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
});
