// @vitest-environment node
/* eslint-disable @typescript-eslint/no-explicit-any */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { afterEach, describe, expect, it, vi } from 'vitest';

const require = createRequire(import.meta.url);

const approvalModule = require('../electron/approval.cjs') as any;
const { startLocalTestProvider } = require('../electron/test-provider.cjs') as any;
const { createCapture } = require('../electron/capture.cjs') as any;

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('approval.cjs', () => {
  it('refuse sans interface, accepte ou refuse automatiquement et gère le gestionnaire', async () => {
    const none = approvalModule.createApproval();
    await expect(none.ask({ tool: 'shell_run' })).resolves.toMatchObject({
      approved: false,
      reason: 'Aucune interface de confirmation disponible.',
    });

    const autoTrue = approvalModule.createApproval({ autoApprove: () => true });
    await expect(autoTrue.ask({ tool: 'fs_write_text' })).resolves.toMatchObject({
      approved: true,
      reason: 'auto',
    });
    const autoFalse = approvalModule.createApproval({ autoApprove: () => false });
    await expect(autoFalse.ask({ tool: 'fs_write_text' })).resolves.toMatchObject({
      approved: false,
      reason: 'refusé',
    });
    const autoSkip = approvalModule.createApproval({ autoApprove: () => undefined });
    await expect(autoSkip.ask({ tool: 'fs_write_text' })).resolves.toMatchObject({
      approved: false,
    });

    let asked: any = null;
    const approval = approvalModule.createApproval({
      handler: async (payload: any) => {
        asked = payload;
        return undefined;
      },
    });
    const first = approval.ask({ tool: 'shell_run', runId: 'r1' });
    await Promise.resolve();
    expect(asked).toMatchObject({ tool: 'shell_run', runId: 'r1' });
    expect(asked.id).toMatch(/^appr-/);
    expect(asked.createdAt).toBeTruthy();
    const pending = approval.listPending();
    expect(pending).toHaveLength(1);
    expect(approval.settle('inconnu', true)).toBe(false);
    expect(approval.settle(pending[0].id, true, 'ok')).toBe(true);
    await expect(first).resolves.toMatchObject({ approved: true, reason: 'ok', id: pending[0].id });
    expect(approval.settle(pending[0].id, false)).toBe(false);

    approval.setHandler(async () => ({ approved: true, reason: 'via handler' }));
    await expect(approval.ask({ tool: 'shell_run' })).resolves.toMatchObject({
      approved: true,
      reason: 'via handler',
    });
    approval.setHandler(async () => false);
    await expect(approval.ask({ tool: 'shell_run' })).resolves.toMatchObject({ approved: false });
    approval.setHandler(null as any);
    await expect(approval.ask({ tool: 'shell_run' })).resolves.toMatchObject({ approved: false });

    const throwing = approvalModule.createApproval({
      handler: () => {
        throw new Error('panne synchrone');
      },
    });
    await expect(throwing.ask({ tool: 'shell_run' })).resolves.toMatchObject({
      approved: false,
      reason: 'Erreur de la boîte de confirmation.',
    });
    const rejecting = approvalModule.createApproval({
      handler: async () => {
        throw new Error('panne asynchrone');
      },
    });
    await expect(rejecting.ask({ tool: 'shell_run' })).resolves.toMatchObject({
      approved: false,
      reason: 'Erreur de la boîte de confirmation.',
    });
  });

  it('annule un run en attente et applique le délai de confirmation', async () => {
    vi.useFakeTimers();
    const approval = approvalModule.createApproval({ handler: () => new Promise(() => {}), timeoutMs: 1000 });
    const first = approval.ask({ tool: 'shell_run', runId: 'r1' });
    const other = approval.ask({ tool: 'fs_write_text', runId: 'r2' });
    await Promise.resolve();
    expect(approval.cancelRun('r1')).toBe(1);
    expect(approval.cancelRun('r1')).toBe(0);
    await expect(first).resolves.toMatchObject({
      approved: false,
      reason: 'Exécution arrêtée.',
    });
    await vi.advanceTimersByTimeAsync(1000);
    await expect(other).resolves.toMatchObject({
      approved: false,
      reason: 'Délai de confirmation dépassé.',
    });
    expect(approval.listPending()).toEqual([]);
  });
});

describe('test-provider.cjs', () => {
  it('répond aux modèles, au chat JSON, au flux SSE et au juge', async () => {
    const provider = await startLocalTestProvider();
    try {
      const models = await fetch(`${provider.baseUrl}/models`).then((res) => res.json());
      expect(models.data.map((row: any) => row.id)).toEqual(['alpha', 'beta', 'gamma']);

      const chat = await fetch(`${provider.baseUrl}/chat/completions`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ model: 'alpha', messages: [{ role: 'user', content: 'Bonjour' }] }),
      }).then((res) => res.json());
      expect(chat.choices[0].message.content).toContain('Réponse de alpha');
      expect(chat.usage.total_tokens).toBe(12);

      const judge = await fetch(`${provider.baseUrl}/chat/completions`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model: 'alpha',
          messages: [
            { role: 'system', content: 'Tu es un évaluateur impartial.' },
            { role: 'user', content: '### Réponse 1\nA\n### Réponse 2\nB' },
          ],
        }),
      }).then((res) => res.json());
      const scores = JSON.parse(judge.choices[0].message.content).scores;
      expect(scores).toEqual([{ index: 1, score: 80 }, { index: 2, score: 75 }]);

      const stream = await fetch(`${provider.baseUrl}/chat/completions`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ model: 'alpha', messages: [{ role: 'user', content: 'Bonjour' }], stream: true }),
      });
      expect(stream.headers.get('content-type')).toContain('text/event-stream');
      const streamed = await stream.text();
      expect(streamed).toContain('data: [DONE]');
      expect(streamed).toContain('"content":"Réponse"');

      const invalid = await fetch(`${provider.baseUrl}/chat/completions`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: '{invalide',
      }).then((res) => res.json());
      expect(invalid.choices[0].message.content).toContain('Réponse de modele');
    } finally {
      provider.close();
      provider.close();
    }
  });

  it('gère un corps JSON sans messages et sans flux', async () => {
    const provider = await startLocalTestProvider();
    try {
      const response = await fetch(`${provider.baseUrl}/chat/completions`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: '{"stream":true}',
      });
      const streamed = await response.text();
      expect(streamed).toContain('"content":"Réponse"');
      expect(streamed).toContain('data: [DONE]');
    } finally {
      provider.close();
    }
  });
});

describe('capture.cjs', () => {
  function fakeWindow(overrides: Record<string, any> = {}) {
    const executeJavaScript = vi.fn(async (code: string) => {
      if (code.includes('Bienvenue dans NEXUS-01')) return 'console';
      if (code.includes("Console d'orchestration") && code.includes('setup')) return 'console';
      if (code.includes("Console d'orchestration") && code.includes('querySelector')) return true;
      if (code.includes('Nouvelle tâche')) return true;
      if (code.includes('completeSetup')) return { ok: true };
      if (code.includes('tasks.run')) return { ok: true, data: { task: { id: 't1' } } };
      if (code.includes('chat.send')) return { ok: true };
      if (code.includes('evolve.run')) return { ok: true };
      return true;
    });
    const webContents = {
      executeJavaScript,
      isLoading: vi.fn(() => false),
      once: vi.fn(),
      capturePage: vi.fn(async () => ({ toPNG: () => Buffer.from('png') })),
      ...overrides.webContents,
    };
    return {
      webContents,
      reload: vi.fn(),
      ...overrides.window,
    };
  }

  it('prépare une console déjà configurée sans fournisseur local', async () => {
    const startLocalTestProvider = vi.fn();
    const win = fakeWindow();
    const capture = createCapture({
      captureDir: os.tmpdir(),
      store: { flush: vi.fn(async () => {}) },
      startLocalTestProvider,
      cleanupSmoke: vi.fn(),
      exit: vi.fn(),
    });
    await capture.prepareCaptureData(win);
    expect(startLocalTestProvider).not.toHaveBeenCalled();
    const calls = win.webContents.executeJavaScript.mock.calls.map(([code]: [string]) => code);
    expect(calls.some((code: string) => code.includes("Console d'orchestration"))).toBe(true);
    expect(calls.some((code: string) => code.includes('Nouvelle tâche'))).toBe(true);
  });

  it('configure le fournisseur local, prépare les données et capture les pages', async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'nexus-capture-test-'));
    const close = vi.fn();
    const flush = vi.fn(async () => {});
    const cleanupSmoke = vi.fn();
    const exit = vi.fn();
    const win = fakeWindow();
    let ready = 0;
    win.webContents.executeJavaScript.mockImplementation(async (code: string) => {
      if (code.includes('Bienvenue dans NEXUS-01')) return 'setup';
      if (code.includes("Console d'orchestration") && code.includes('querySelector')) return true;
      if (code.includes('completeSetup')) return { ok: true };
      if (code.includes('Nouvelle tâche')) {
        ready += 1;
        return ready >= 1;
      }
      if (code.includes('tasks.run')) return { ok: true, data: { task: { id: 't1' } } };
      if (code.includes('chat.send')) return { ok: true };
      if (code.includes('evolve.run')) return { ok: true };
      return true;
    });
    vi.spyOn(process.stdout, 'write').mockImplementation(() => true);
    vi.useFakeTimers();
    const capture = createCapture({
      captureDir: dir,
      store: { flush },
      startLocalTestProvider: vi.fn(async () => ({ baseUrl: 'http://127.0.0.1:9999/v1', close })),
      cleanupSmoke,
      exit,
    });
    await capture.prepareCaptureData(win);
    expect(win.reload).toHaveBeenCalled();
    expect(flush).toHaveBeenCalled();
    expect(close).toHaveBeenCalled();
    const pending = capture.capturePages(win);
    await vi.runAllTimersAsync();
    await pending;
    const files = fs.readdirSync(dir).sort();
    expect(files).toEqual([
      'agent.png', 'chat.png', 'conditions.png', 'confidentialite.png', 'console.png',
      'evolution.png', 'journal.png', 'modeles.png', 'parametres.png',
    ]);
    expect(cleanupSmoke).toHaveBeenCalled();
    expect(exit).toHaveBeenCalledWith(0);
    fs.rmSync(dir, { recursive: true, force: true });
  });

  it('échoue proprement si l’écran initial ou la console restent indisponibles', async () => {
    vi.useFakeTimers();
    const capture = createCapture({
      captureDir: os.tmpdir(),
      store: { flush: vi.fn(async () => {}) },
      startLocalTestProvider: vi.fn(),
      cleanupSmoke: vi.fn(),
      exit: vi.fn(),
    });
    const blank = {
      webContents: {
        executeJavaScript: vi.fn(async () => ''),
        isLoading: () => false,
        once: vi.fn(),
        capturePage: vi.fn(),
      },
    };
    const first = capture.prepareCaptureData(blank);
    const assertion = expect(first).rejects.toThrow('Écran initial de capture introuvable.');
    await vi.runAllTimersAsync();
    await assertion;

    const neverReady = {
      webContents: {
        executeJavaScript: vi.fn(async (code: string) =>
          code.includes('Bienvenue dans NEXUS-01') ? 'console' : false),
        isLoading: () => false,
        once: vi.fn(),
        capturePage: vi.fn(),
      },
    };
    const second = capture.prepareCaptureData(neverReady);
    const assertion2 = expect(second).rejects.toThrow('Console de capture indisponible.');
    await vi.runAllTimersAsync();
    await assertion2;
  });
});
