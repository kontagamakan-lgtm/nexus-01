/* eslint-disable @typescript-eslint/no-explicit-any */
import { afterEach, describe, expect, it, vi } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { createRealCrypto } from './helpers/backend-fixtures';

const require = createRequire(import.meta.url);
const artifacts = require('../electron/artifacts.cjs') as any;
const autonomyModule = require('../electron/autonomy.cjs') as any;

const tempDirs: string[] = [];

function tempDir(prefix = 'nexus-auto-extra-'): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
  tempDirs.push(dir);
  return dir;
}

async function initDir(): Promise<string> {
  const dir = tempDir();
  const bridge = createRealCrypto();
  await artifacts.init({ dir, encrypt: bridge.encrypt, decrypt: bridge.decrypt });
  return dir;
}

afterEach(() => {
  artifacts.reset();
  for (const dir of tempDirs.splice(0)) {
    try {
      fs.rmSync(dir, { recursive: true, force: true });
    } catch {
      // Déjà supprimé.
    }
  }
});

describe('Autonomie : reprise, limites, annulation et erreurs', () => {
  it('charge, réinitialise par date et marque une exécution interrompue', async () => {
    const dir = await initDir();
    expect(autonomyModule.load(dir)).toMatchObject({ cyclesUsed: 0, current: null, history: [] });
    expect(autonomyModule.markInterrupted(dir)).toBe(false);
    expect(autonomyModule.status(dir, {})).toMatchObject({
      enabled: false,
      allowDangerous: false,
      maxPerDay: 5,
      cyclesToday: 0,
    });

    fs.writeFileSync(
      autonomyModule.fileOf(dir),
      JSON.stringify({ date: '2000-01-01', cyclesUsed: 9, current: { status: 'paused' }, history: [{ id: 'h1' }] }),
    );
    expect(autonomyModule.load(dir)).toMatchObject({ cyclesUsed: 0, date: expect.any(String) });
    expect(autonomyModule.markInterrupted(dir)).toBe(true);
    const persisted = JSON.parse(artifacts.readText(autonomyModule.fileOf(dir)));
    expect(persisted.current.status).toBe('interrupted');
    expect(autonomyModule.markInterrupted(dir)).toBe(false);
    expect(
      autonomyModule.status(dir, { autonomyMode: true, autonomyAllowDangerous: true, autonomyMaxCyclesPerDay: 0 }),
    ).toMatchObject({ enabled: true, allowDangerous: true, maxPerDay: 5, history: [{ id: 'h1' }] });

    artifacts.writeText(autonomyModule.fileOf(dir), JSON.stringify({
      date: new Date().toISOString().slice(0, 10),
      cyclesUsed: 2,
      current: null,
      history: [{ id: 1 }, { id: 2 }],
    }));
    expect(autonomyModule.status(dir, { autonomyMaxCyclesPerDay: 99 })).toMatchObject({
      maxPerDay: 99,
      cyclesToday: 2,
      history: [{ id: 2 }, { id: 1 }],
    });
    expect(autonomyModule.status(dir, { autonomyMaxCyclesPerDay: 5000 })).toMatchObject({
      maxPerDay: 1000,
      cyclesToday: 2,
    });
    fs.writeFileSync(autonomyModule.fileOf(dir), '{cassé');
    expect(autonomyModule.load(dir).cyclesUsed).toBe(0);
  });

  it('valide les objectifs et enregistre les statuts d’arrêt sans exception', async () => {
    const dir = await initDir();
    const settings: any = { autonomyMode: false, autonomyMaxCyclesPerDay: 10 };
    const notifications: any[] = [];
    const agent = {
      run: vi.fn(async () => ({ status: 'done', runId: 'r-test', reply: 'rien', tokens: 3, costUsd: 0.001 })),
    };
    const autonomy = autonomyModule.createAutonomy({
      dataDir: dir,
      agent,
      getSettings: () => settings,
      notify: (payload: any) => {
        notifications.push(payload);
        throw new Error('notification en panne');
      },
      onEvent: () => {
        throw new Error('interface absente');
      },
    });
    await expect(autonomy.run({ goal: 'x' })).rejects.toThrow(/désactivé/);
    settings.autonomyMode = true;
    await expect(autonomy.run({})).rejects.toThrow(/obligatoire/);
    await expect(autonomy.run({ goal: 'a'.repeat(4001) })).rejects.toThrow(/4000/);
    agent.run.mockImplementationOnce(async () => ({
      status: 'done', runId: 'r-sans-marqueur', reply: 'Je continue sans marqueur', tokens: 3, costUsd: 0.001,
    }));
    agent.run.mockImplementationOnce(async () => ({
      status: 'done', runId: 'r-fin', reply: 'AUTO_TERMINE', tokens: 3, costUsd: 0.001,
    }));
    const noMarker = await autonomy.run({ goal: 'Sans marqueur' });
    expect(noMarker).toMatchObject({ status: 'done', stopReason: 'objective_reached', cycles: 2 });
    expect(notifications.at(-1)).toMatchObject({ level: 'success', source: 'autonomy' });

    agent.run.mockImplementationOnce(async () => ({
      status: 'cancelled', runId: 'r-annule', reply: '', tokens: 0, costUsd: 0,
    }));
    const cancelled = await autonomy.run({ goal: 'Annulé' });
    expect(cancelled).toMatchObject({ status: 'cancelled', stopReason: 'cancelled' });
    expect(notifications.at(-1).title).toMatch(/annulée/);

    agent.run.mockImplementationOnce(async () => ({
      status: 'stopped', stopReason: 'anti_loop', runId: 'r-boucle', reply: 'AUTO_CONTINUE', tokens: 0, costUsd: 0,
    }));
    const stopped = await autonomy.run({ goal: 'Boucle' });
    expect(stopped).toMatchObject({ status: 'stopped', stopReason: 'anti_loop' });

    agent.run.mockImplementationOnce(async () => {
      throw new Error('panne du modèle');
    });
    const failed = await autonomy.run({ goal: 'Erreur' });
    expect(failed).toMatchObject({ status: 'error', error: 'panne du modèle' });
    expect(notifications.at(-1).level).toBe('warning');

    agent.run.mockImplementationOnce(async () => ({
      status: 'done', runId: 'r-max', reply: 'AUTO_CONTINUE', tokens: 1, costUsd: 0,
    }));
    const reachedMax = await autonomy.run({ goal: 'Maximum', maxCycles: 1 });
    expect(reachedMax).toMatchObject({ status: 'done', stopReason: 'max_cycles', cycles: 1 });

    expect(autonomy.pause()).toMatchObject({ ok: false });
    expect(autonomy.cancel()).toMatchObject({ ok: false });
  });

  it('relance avec une consigne de correction après deux réponses identiques', async () => {
    const dir = await initDir();
    const settings: any = { autonomyMode: true, autonomyMaxCyclesPerDay: 10, autonomyAllowDangerous: false };
    const prompts: string[] = [];
    const agent = {
      run: vi.fn(async (input: any) => {
        prompts.push(String(input.prompt || ''));
        return prompts.length < 3
          ? { status: 'done', runId: input.runId, reply: 'Même réponse', tokens: 1, costUsd: 0 }
          : { status: 'done', runId: input.runId, reply: 'AUTO_TERMINE', tokens: 1, costUsd: 0 };
      }),
    };
    const autonomy = autonomyModule.createAutonomy({ dataDir: dir, agent, settings });
    const result = await autonomy.run({ goal: 'Corriger' });
    expect(result).toMatchObject({ status: 'done', stopReason: 'objective_reached', cycles: 3 });
    expect(prompts[2]).toContain('Consigne de correction');
  });

  it('s’arrête à la limite quotidienne et gère un run actif en conflit', async () => {
    const dir = await initDir();
    let dailyLimit = 5;
    const settings: any = { autonomyMode: true, autonomyAllowDangerous: false };
    const agent = {
      run: vi.fn(async () => {
        dailyLimit = 1;
        return { status: 'done', runId: 'r-quota', reply: 'AUTO_CONTINUE', tokens: 1, costUsd: 0 };
      }),
    };
    const autonomy = autonomyModule.createAutonomy({
      dataDir: dir,
      agent,
      getSettings: () => ({ ...settings, autonomyMaxCyclesPerDay: dailyLimit }),
    });
    const result = await autonomy.run({ goal: 'Quota', maxCycles: 2 });
    expect(result).toMatchObject({ status: 'stopped', stopReason: 'daily_limit', cycles: 1 });
    await expect(autonomy.run({ goal: 'Encore' })).rejects.toThrow(/Limite de cycles/);

    const dirActive = await initDir();
    let release: (value: any) => void = () => {};
    const gate = new Promise<any>((resolve) => {
      release = resolve;
    });
    const pauseCalls: string[] = [];
    const liveAgent = {
      run: vi.fn(async (input: any) => {
        const waited = await gate;
        return { status: 'done', runId: input.runId, reply: waited.reply, tokens: 1, costUsd: 0 };
      }),
      pause: () => {
        throw new Error('pause déjà finie');
      },
      cancel: () => {
        pauseCalls.push('cancel');
        throw new Error('annulation déjà finie');
      },
    };
    const live = autonomyModule.createAutonomy({ dataDir: dirActive, agent: liveAgent, settings });
    const pending = live.run({ goal: 'Longue mission', maxCycles: 2 });
    await new Promise((resolve) => setTimeout(resolve, 20));
    await expect(live.run({ goal: 'Conflit' })).rejects.toThrow(/déjà en cours/);
    await expect(live.resume()).rejects.toThrow(/déjà en cours/);
    expect(live.pause()).toMatchObject({ ok: true, status: 'paused' });
    await expect(live.waitForIdle(10)).resolves.toEqual({ ok: false, active: 1 });
    expect(live.cancel()).toMatchObject({ ok: true, status: 'cancelled' });
    expect(pauseCalls).toContain('cancel');
    release({ reply: 'fin' });
    const liveResult = await pending;
    expect(liveResult.status).toBe('cancelled');
    await expect(live.waitForIdle(50)).resolves.toEqual({ ok: true, active: 0 });
  });

  it('reprend un état stocké et retombe sur un cycle propre si l’agent échoue', async () => {
    const dir = await initDir();
    const settings: any = { autonomyMode: true, autonomyMaxCyclesPerDay: 5, autonomyAllowDangerous: false };
    const stamp = new Date().toISOString();
    const stored = {
      id: 'auto-stocke', goal: 'Reprendre', modelId: '', maxCycles: 2, cycle: 1, cycleDone: false,
      lastRunId: 'auto-auto-stocke-c1', lastReply: '', lastStatus: '', tokens: 0, costUsd: 0,
      status: 'interrupted', stopReason: '', error: '', createdAt: stamp, updatedAt: stamp, runIds: [],
    };
    artifacts.writeText(
      autonomyModule.fileOf(dir),
      JSON.stringify({ version: 1, date: new Date().toISOString().slice(0, 10), cyclesUsed: 1, current: stored, history: [] }),
    );
    const resumedRun = vi.fn(async (input: any) => ({
      status: 'done', runId: input.runId, reply: 'AUTO_TERMINE', tokens: 4, costUsd: 0.002,
    }));
    const resumeFailure = autonomyModule.createAutonomy({
      dataDir: dir,
      settings,
      agent: {
        resume: async () => {
          throw new Error('run perdu');
        },
        run: resumedRun,
      },
    });
    const result = await resumeFailure.resume();
    expect(resumedRun).toHaveBeenCalledTimes(1);
    expect(result).toMatchObject({ status: 'done', stopReason: 'objective_reached', cycles: 1 });

    const emptyDir = await initDir();
    const empty = autonomyModule.createAutonomy({ dataDir: emptyDir, settings, agent: { run: resumedRun } });
    await expect(empty.resume()).rejects.toThrow(/Aucune exécution/);
    artifacts.writeText(
      autonomyModule.fileOf(emptyDir),
      JSON.stringify({
        version: 1, date: new Date().toISOString().slice(0, 10), cyclesUsed: 0,
        current: { ...stored, id: 'auto-fini', status: 'done' }, history: [],
      }),
    );
    await expect(empty.resume()).rejects.toThrow(/déjà terminée/);

    const disabled = autonomyModule.createAutonomy({
      dataDir: emptyDir,
      settings: { autonomyMode: false },
      agent: { run: resumedRun },
    });
    await expect(disabled.resume()).rejects.toThrow(/désactivé/);
  });
});
