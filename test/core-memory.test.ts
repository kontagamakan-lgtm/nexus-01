import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { describe, expect, it } from 'vitest';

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

type AiApi = {
  chatStream: (args: {
    onDelta?: (delta: string) => void;
  }) => Promise<{ content: string; tokens: number; latency_ms: number }>;
};

type MemoryApi = {
  ensureVault: (input: string) => Promise<string>;
  flush: () => Promise<void>;
};

const store = require('../electron/store.cjs') as StoreApi;
const core = require('../electron/core.cjs') as CoreApi;
const ai = require('../electron/ai.cjs') as AiApi;
const memory = require('../electron/memory.cjs') as MemoryApi;

const originalStream = ai.chatStream;
const originalWrite = fs.promises.writeFile;
const SLOW_WRITE_MS = 2000;

async function setup(): Promise<{ dir: string; vault: string }> {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'nexus-slow-note-'));
  const vault = path.join(dir, 'vault');
  await memory.ensureVault(vault);
  await store.init({
    dir: path.join(dir, 'data'),
    encrypt: (value) => value,
    decrypt: (value) => value,
  });
  store.saveSettings({
    baseUrl: 'http://127.0.0.1:9/v1',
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

function slowVault(vault: string): void {
  let delayed = false;
  const slowWrite = (async (...args: unknown[]) => {
    if (!delayed && String(args[0]).startsWith(vault)) {
      delayed = true;
      await new Promise((resolve) => setTimeout(resolve, SLOW_WRITE_MS));
    }
    return (originalWrite as unknown as (...inner: unknown[]) => Promise<void>).apply(
      fs.promises,
      args,
    );
  }) as unknown as typeof originalWrite;
  (fs.promises as unknown as { writeFile: typeof originalWrite }).writeFile = slowWrite;
}

async function cleanup(dir: string): Promise<void> {
  ai.chatStream = originalStream;
  await memory.flush();
  (fs.promises as unknown as { writeFile: typeof originalWrite }).writeFile = originalWrite;
  await store.flush();
  fs.rmSync(dir, { recursive: true, force: true });
}

describe('écriture Obsidian non bloquante', () => {
  it('ne retarde pas la réponse d’une tâche quand la note est lente', async () => {
    const { dir, vault } = await setup();
    ai.chatStream = async ({ onDelta }) => {
      onDelta?.('Réponse rapide.');
      return { content: 'Réponse rapide.', tokens: 12, latency_ms: 1 };
    };
    slowVault(vault);
    try {
      const started = performance.now();
      const result = await core.runTask(
        store,
        { prompt: 'Test tâche avec note lente', runId: 'slow-task-note' },
        {},
      );
      const elapsed = performance.now() - started;

      expect(result.task.status).toBe('completed');
      expect(elapsed).toBeLessThan(SLOW_WRITE_MS / 2);
      // La réponse est partie avant la fin de l'écriture de la note.
      expect(fs.readdirSync(path.join(vault, '40_Taches'))).toHaveLength(0);

      await memory.flush();
      expect(fs.readdirSync(path.join(vault, '40_Taches'))).toHaveLength(1);
    } finally {
      await cleanup(dir);
    }
  });

  it('ne retarde pas la réponse d’un chat quand la note est lente', async () => {
    const { dir, vault } = await setup();
    ai.chatStream = async ({ onDelta }) => {
      onDelta?.('Réponse rapide.');
      return { content: 'Réponse rapide.', tokens: 12, latency_ms: 1 };
    };
    slowVault(vault);
    try {
      const started = performance.now();
      const result = await core.runChat(
        store,
        { message: 'Test chat avec note lente', runId: 'slow-chat-note' },
        {},
      );
      const elapsed = performance.now() - started;

      expect(result.agentMsg.content).toBe('Réponse rapide.');
      expect(elapsed).toBeLessThan(SLOW_WRITE_MS / 2);
      // La réponse est partie avant la fin de l'écriture de la note.
      expect(fs.readdirSync(path.join(vault, '50_Conversations'))).toHaveLength(0);

      await memory.flush();
      expect(fs.readdirSync(path.join(vault, '50_Conversations'))).toHaveLength(1);
    } finally {
      await cleanup(dir);
    }
  });
});
