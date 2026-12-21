/* eslint-disable @typescript-eslint/no-explicit-any */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createRealCrypto } from './helpers/backend-fixtures';

const require = createRequire(import.meta.url);
const evolution = require('../electron/evolution.cjs') as any;
const artifacts = require('../electron/artifacts.cjs') as any;
const audit = require('../electron/audit.cjs') as any;
const memory = require('../electron/memory.cjs') as any;
const store = require('../electron/store.cjs') as any;

const dirs: string[] = [];
const APPLIED_AT = '2026-03-01T00:00:00.000Z';

function writePlain(file: string, content: string) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, content, 'utf8');
}

function jsonl(rows: unknown[]): string {
  return `${rows.map((row) => JSON.stringify(row)).join('\n')}\n`;
}

function today(): string {
  return new Date().toISOString().slice(0, 10);
}

async function freshDir(prefix = 'nexus-evo-resilience-'): Promise<{ dir: string; crypto: ReturnType<typeof createRealCrypto> }> {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
  dirs.push(dir);
  const crypto = createRealCrypto();
  await artifacts.init({ dir, encrypt: crypto.encrypt, decrypt: crypto.decrypt });
  return { dir, crypto };
}

function baseSettings(patch: Record<string, any> = {}): any {
  return {
    evolutionEnabled: true,
    evolutionMaxCyclesPerDay: 10,
    agentMaxSteps: 8,
    contextBudgetTokens: 6000,
    weeklyBudgetUsd: 0,
    monthlyBudgetUsd: 0,
    providers: [{ id: 'p1' }, { id: 'p2' }],
    apiKey: '',
    obsidianEnabled: false,
    obsidianVault: '',
    brainLimitMb: 50,
    ...patch,
  };
}

const QUIET_EXTRA = {
  denials: 0,
  failures: 0,
  byTool: {},
  runs: { total: 0, failed: 0, maxStepsStops: 0, budgetStops: 0 },
  providers: 2,
  oldestBackupAgeDays: 1,
};

function seedStore(dir: string, storePatch: Record<string, any> = {}) {
  artifacts.writeText(
    evolution.evolutionFile(dir),
    JSON.stringify({
      createdAt: '2026-01-01T00:00:00.000Z',
      proposals: [],
      applied: [],
      cycles: { date: today(), count: 0 },
      ...storePatch,
    }, null, 2),
  );
}

function appliedSettingEntry(id = 'e-mesure'): any {
  return {
    id,
    title: `Évolution ${id}`,
    appliedAt: APPLIED_AT,
    baseline: { count: 4, okRate: 1, avgCostUsd: 0.01, avgTokens: 100 },
    before: { rollback: { type: 'set_setting', key: 'agentMaxSteps', value: 8 } },
    action: { type: 'set_setting', key: 'agentMaxSteps', value: 10 },
  };
}

afterEach(() => {
  artifacts.reset();
  for (const dir of dirs.splice(0)) {
    try {
      fs.rmSync(dir, { recursive: true, force: true });
    } catch {
      /* dossier déjà supprimé */
    }
  }
  vi.restoreAllMocks();
});

describe('auto-évolution : résilience et performance', () => {
  it('scanne 5 000 lignes de métriques et 5 000 lignes de traces en moins de 8 secondes', async () => {
    const { dir } = await freshDir('nexus-evo-perf-');
    const metricsRows = Array.from({ length: 5000 }, (_, index) => ({
      id: `metric-${index}`,
      kind: 'agent',
      ok: true,
      model: index % 3 === 0 ? 'alpha' : index % 3 === 1 ? 'beta' : 'gamma',
      command: index % 5 === 0 ? 'resume' : '',
      cost_usd: 0.01,
      tokens: 100,
      created_at: new Date(Date.parse('2026-03-02T00:00:00.000Z') + index * 1000).toISOString(),
    }));
    artifacts.writeLines(path.join(dir, 'metrics.jsonl'), metricsRows.map((row) => JSON.stringify(row)));

    const tracesDir = path.join(dir, 'traces');
    for (let fileIndex = 0; fileIndex < 50; fileIndex += 1) {
      const started = Date.parse('2026-03-03T00:00:00.000Z') + fileIndex * 1000;
      const events: any[] = [{ type: 'run_started', task: `Tâche lourde ${fileIndex}` }];
      for (let line = 0; line < 98; line += 1) {
        events.push({ type: 'tool_call', tool: 'fs_list', step: line });
      }
      events.push({
        type: 'run_finished',
        kind: 'agent',
        status: 'failed',
        costUsd: 0.01,
        tokens: 100,
        ts: new Date(started + 500).toISOString(),
      });
      artifacts.writeLines(path.join(tracesDir, `trace-${fileIndex}.jsonl`), events.map((event) => JSON.stringify(event)));
    }
    seedStore(dir, { applied: [appliedSettingEntry()] });

    const started = performance.now();
    const result = await evolution.scan(dir, baseSettings(), QUIET_EXTRA, { applySetting: vi.fn(async () => {}) });
    const elapsed = performance.now() - started;

    expect(result.errors).toEqual([]);
    expect(result.alerts).toEqual([]);
    expect(result.cyclesToday).toBe(1);
    expect(elapsed).toBeLessThan(8000);
    const stored = evolution.load(dir);
    const measurement = stored.applied[0].measurement;
    expect(measurement.status).toBe('ok');
    expect(measurement.after.count).toBe(5050);
    expect(measurement.after.okRate).toBeCloseTo(5000 / 5050, 6);
    expect(measurement.byModel.alpha.after.count).toBeGreaterThan(0);
    expect(stored.applied[0].measurementHistory).toHaveLength(1);
    expect(Object.keys(result.observations.byTool)).toEqual([]);
  });

  it('ignore un fichier de traces corrompu sans casser le scan ni la mesure', async () => {
    const { dir } = await freshDir();
    writePlain(path.join(dir, 'metrics.jsonl'), jsonl([1, 2, 3, 4].map((index) => ({
      id: `fail-${index}`,
      kind: 'agent',
      ok: false,
      cost_usd: 0.01,
      tokens: 100,
      created_at: `2026-03-02T00:00:0${index}.000Z`,
    }))));
    seedStore(dir, { applied: [appliedSettingEntry('e-corrompue')] });

    const tracesDir = path.join(dir, 'traces');
    writePlain(path.join(tracesDir, 'ok.jsonl'), jsonl([
      { type: 'run_started', task: 'Tâche valide' },
      { type: 'tool_call', tool: 'fs_list' },
      { type: 'run_finished', kind: 'agent', status: 'done', costUsd: '0.01', tokens: '100', ts: '2026-03-02T00:01:00.000Z' },
    ]));
    writePlain(path.join(tracesDir, 'corrompu.jsonl'), '{{{pas du json\n\u0000\u0000\u0000\n{"type":"tool_call"\n');
    fs.writeFileSync(path.join(tracesDir, 'binaire.jsonl'), Buffer.from([0xff, 0xfe, 0x00, 0x7b, 0x0a]));
    writePlain(path.join(tracesDir, 'corrompu.json'), '{invalide');
    writePlain(path.join(tracesDir, 'sans-fin.jsonl'), jsonl([{ type: 'run_started', task: 'Sans fin' }]));
    fs.mkdirSync(path.join(tracesDir, 'dossier.jsonl'));

    const result = await evolution.scan(dir, baseSettings(), QUIET_EXTRA, { applySetting: vi.fn(async () => {}) });
    expect(result.errors).toEqual([]);
    expect(result.alerts).toHaveLength(1);
    expect(result.alerts[0].id).toBe('e-corrompue');
    const stored = evolution.load(dir);
    expect(stored.applied[0].measurement.after.count).toBe(5);
    expect(stored.applied[0].measurement.status).toBe('degraded');
    expect(JSON.stringify(result)).not.toContain('pas du json');
    expect(JSON.stringify(result)).not.toContain('invalide');
    expect(audit.verify(dir).ok).toBe(true);
  });

  it('échoue proprement quand le magasin d’artefacts est verrouillé, puis reprend après restauration', async () => {
    const { dir, crypto } = await freshDir();
    seedStore(dir);
    const beforeRaw = fs.readFileSync(evolution.evolutionFile(dir), 'utf8');
    const settings = baseSettings();
    const applySetting = vi.fn(async () => {});
    const extra = {
      denials: 0,
      failures: 0,
      byTool: {},
      runs: { total: 2, failed: 0, maxStepsStops: 3, budgetStops: 0 },
      providers: 2,
      oldestBackupAgeDays: 1,
    };

    artifacts.reset();
    await expect(evolution.scan(dir, settings, extra, { applySetting })).rejects.toThrow(/Chiffrement des artefacts/);
    expect(applySetting).not.toHaveBeenCalled();
    expect(fs.readFileSync(evolution.evolutionFile(dir), 'utf8')).toBe(beforeRaw);

    await artifacts.init({ dir, encrypt: crypto.encrypt, decrypt: crypto.decrypt });
    const resumed = await evolution.scan(dir, settings, extra, { applySetting });
    expect(resumed.errors).toEqual([]);
    expect(resumed.created).toHaveLength(1);
    expect(resumed.created[0].status).toBe('applied');
    expect(resumed.applied).toHaveLength(1);
    expect(resumed.cyclesToday).toBe(1);
    expect(applySetting).toHaveBeenCalledTimes(1);
    expect(audit.verify(dir).ok).toBe(true);
  });

  it('gère un magasin de réglages verrouillé puis restauré pendant un scan, et poursuit au cycle suivant', async () => {
    const { dir, crypto } = await freshDir();
    const storeDir = path.join(dir, 'store');
    await store.init({ dir: storeDir, encrypt: crypto.encrypt, decrypt: crypto.decrypt });
    store.saveSettings({
      agentMaxSteps: 8,
      contextBudgetTokens: 6000,
      weeklyBudgetUsd: 0,
      monthlyBudgetUsd: 0,
      providers: [],
      apiKey: '',
      evolutionEnabled: true,
      evolutionMaxCyclesPerDay: 5,
      obsidianEnabled: false,
    });
    await store.flush();
    const backupRaw = fs.readFileSync(store.dbFile(), 'utf8');

    fs.writeFileSync(store.dbFile(), '{fichier corrompu', 'utf8');
    const locked = await store.init({ dir: storeDir, encrypt: crypto.encrypt, decrypt: crypto.decrypt });
    expect(locked.status).toBe('locked');
    expect(store.storageStatus().locked).toBe(true);

    const settings = baseSettings({ evolutionMaxCyclesPerDay: 5 });
    const extra = {
      denials: 0,
      failures: 0,
      byTool: {},
      runs: { total: 2, failed: 0, maxStepsStops: 3, budgetStops: 0 },
      providers: 2,
      oldestBackupAgeDays: 1,
    };
    let restoredDuringScan = false;
    const applySetting = vi.fn(async (key: string, value: number) => {
      try {
        store.saveSettings({ [key]: value });
      } catch (err) {
        if (!restoredDuringScan) {
          restoredDuringScan = true;
          fs.writeFileSync(store.dbFile(), backupRaw, 'utf8');
          const restored = await store.init({ dir: storeDir, encrypt: crypto.encrypt, decrypt: crypto.decrypt });
          expect(restored.status).toBe('ready');
        }
        throw err;
      }
    });

    const first = await evolution.scan(dir, settings, extra, { applySetting });
    expect(restoredDuringScan).toBe(true);
    expect(first.errors).toHaveLength(1);
    expect(first.errors[0].error).toContain('verrouillées');
    expect(first.created).toHaveLength(1);
    expect(first.created[0].status).toBe('failed');
    expect(first.applied).toEqual([]);
    expect(store.storageStatus().locked).toBe(false);
    expect(store.getSettings().agentMaxSteps).toBe(8);
    expect(audit.verify(dir).ok).toBe(true);
    const failedEvents = audit.listEvents(dir, 50).filter((row: any) => row.type === 'evolution_auto_failed');
    expect(failedEvents).toHaveLength(1);

    const second = await evolution.scan(dir, settings, extra, { applySetting });
    expect(second.errors).toEqual([]);
    expect(second.created).toHaveLength(1);
    expect(second.created[0].id).not.toBe(first.created[0].id);
    expect(second.created[0].status).toBe('applied');
    expect(second.applied[0].outcome).toEqual({ key: 'agentMaxSteps', value: 10 });
    await store.flush();
    expect(store.storageStatus().locked).toBe(false);
    expect(store.getSettings().agentMaxSteps).toBe(10);
    const stored = evolution.load(dir);
    expect(stored.applied).toHaveLength(1);
    expect(stored.applied[0].before.previous).toBe(8);
    expect(stored.applied[0].outcome).toEqual({ key: 'agentMaxSteps', value: 10 });
    expect(stored.cycles.count).toBe(2);
    expect(audit.verify(dir).ok).toBe(true);
  });

  it('ne laisse aucun secret dans les alertes, les raisons, les erreurs ou les journaux', async () => {
    const { dir } = await freshDir();
    const vaultDir = path.join(dir, 'vault');
    await memory.ensureVault(vaultDir);
    const settings = baseSettings({ obsidianEnabled: true, obsidianVault: vaultDir });
    const API_KEY = 'sk-test-1234567890abcdef';
    const PASSWORD = 'password=TopSecret456!';
    const BEARER = 'Bearer abcdef1234567890abcdef';

    writePlain(path.join(dir, 'metrics.jsonl'), jsonl([1, 2, 3, 4].map((index) => ({
      id: `fail-${index}`,
      kind: 'agent',
      ok: false,
      cost_usd: 0.01,
      tokens: 100,
      created_at: `2026-03-02T00:00:0${index}.000Z`,
    }))));
    seedStore(dir, { applied: [appliedSettingEntry('e-secret')] });

    for (let index = 1; index <= 2; index += 1) {
      audit.logEvent(dir, 'tool_error', { tool: API_KEY });
      writePlain(path.join(dir, 'traces', `secret-${index}.jsonl`), jsonl([
        { type: 'run_started', task: `Préparer le rapport avec ${API_KEY} et ${PASSWORD}` },
        { type: 'tool_call', tool: 'fs_list' },
        { type: 'run_finished', kind: 'agent', status: 'done', costUsd: '0.01', tokens: '100', ts: `2026-03-02T00:01:0${index}.000Z` },
      ]));
    }

    const applySetting = vi.fn(async (key: string) => {
      if (key === 'agentMaxSteps') throw new Error(`Magasin verrouillé ${API_KEY} ${PASSWORD} ${BEARER}`);
    });
    const extra = {
      runs: { total: 2, failed: 0, maxStepsStops: 3, budgetStops: 0 },
      providers: 2,
      oldestBackupAgeDays: 1,
    };
    const result = await evolution.scan(dir, settings, extra, { applySetting });
    expect(result.errors).toHaveLength(1);
    expect(result.alerts).toHaveLength(1);

    const alertMemoryStore: any = {
      applied: [{
        ...appliedSettingEntry('e-titre'),
        title: `Titre ${API_KEY} ${PASSWORD}`,
      }],
    };
    const alertsWithSecretTitle = evolution.evaluateApplied(dir, alertMemoryStore);
    expect(alertsWithSecretTitle).toHaveLength(1);
    expect(alertsWithSecretTitle[0].title).toContain('[MASQUÉ');
    const alertTitle = alertsWithSecretTitle[0].title;
    for (const secret of [API_KEY, PASSWORD, 'TopSecret456', 'abcdef1234567890abcdef']) {
      expect(alertTitle).not.toContain(secret);
    }

    const failedProposal = result.created.find((row: any) => row.status === 'failed');
    expect(failedProposal).toBeTruthy();
    expect(failedProposal.error).toContain('[MASQUÉ');
    expect(result.errors[0].error).toContain('[MASQUÉ');
    expect(result.created.some((row: any) => row.kind === 'propose_command')).toBe(false);
    expect(result.created.every((row: any) => !/Préparer le rapport avec/.test(JSON.stringify(row)))).toBe(true);

    const serializedResult = JSON.stringify(result);
    const persisted = artifacts.readText(evolution.evolutionFile(dir));
    const auditLines = artifacts.readLines(audit.auditFile(dir)).join('\n');
    for (const secret of [API_KEY, PASSWORD, BEARER, 'TopSecret456', 'abcdef1234567890abcdef']) {
      expect(serializedResult).not.toContain(secret);
      expect(persisted).not.toContain(secret);
      expect(auditLines).not.toContain(secret);
    }
    expect(auditLines).toContain('[MASQUÉ');
    expect(serializedResult).toContain('[MASQUÉ');
    expect(audit.verify(dir).ok).toBe(true);
  });
});
