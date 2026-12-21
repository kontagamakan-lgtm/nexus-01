/* eslint-disable @typescript-eslint/no-explicit-any */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { afterEach, describe, expect, it, vi } from 'vitest';

const require = createRequire(import.meta.url);
const evolution = require('../electron/evolution.cjs') as any;
const artifacts = require('../electron/artifacts.cjs') as any;

const echoCrypto = {
  encrypt: async (value: string) => value,
  decrypt: async (value: string) => value,
};
const dirs: string[] = [];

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

async function freshDir(): Promise<string> {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'nexus-evo-stats-'));
  dirs.push(dir);
  await artifacts.init({ dir, encrypt: echoCrypto.encrypt, decrypt: echoCrypto.decrypt });
  return dir;
}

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

function baseSettings(patch: Record<string, any> = {}): any {
  return {
    evolutionEnabled: true,
    evolutionMaxCyclesPerDay: 5,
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

function mulberry32(seed: number) {
  let value = seed >>> 0;
  return () => {
    value = (value + 0x6d2b79f5) | 0;
    let t = Math.imul(value ^ (value >>> 15), 1 | value);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

afterEach(() => {
  vi.useRealTimers();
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

describe('auto-évolution : qualité statistique des mesures', () => {
  it('mesure un taux faible de fausses alertes sur des variations normales de trafic', async () => {
    const dir = await freshDir();
    const simulate = (trials: number, afterCount: number, seed: number) => {
      const rng = mulberry32(seed);
      let falseAlerts = 0;
      for (let trial = 0; trial < trials; trial += 1) {
        const beforeRows = Array.from({ length: 20 }, (_, index) => ({
          id: `before-${trial}-${index}`,
          kind: 'agent',
          model: index % 2 === 0 ? 'alpha' : 'beta',
          command: index % 3 === 0 ? 'resume' : '',
          ok: rng() < 0.9,
          cost_usd: 0.01 * (0.95 + 0.1 * rng()),
          tokens: 100,
          created_at: `2026-03-01T00:00:${String(index).padStart(2, '0')}.000Z`,
        }));
        const afterRows = Array.from({ length: afterCount }, (_, index) => ({
          id: `after-${trial}-${index}`,
          kind: 'agent',
          model: index % 2 === 0 ? 'alpha' : 'beta',
          command: index % 3 === 0 ? 'resume' : '',
          ok: rng() < 0.9,
          cost_usd: 0.01 * (0.95 + 0.1 * rng()),
          tokens: 100,
          created_at: `2026-03-01T00:01:${String(index).padStart(2, '0')}.000Z`,
        }));
        writePlain(path.join(dir, 'metrics.jsonl'), jsonl([...beforeRows, ...afterRows]));
        const store: any = {
          applied: [{
            id: `sim-${trial}`,
            title: 'Simulation',
            appliedAt: '2026-03-01T00:00:30.000Z',
            baseline: evolution.summarizeMetricRows(beforeRows),
            before: { rollback: { type: 'set_setting', key: 'agentMaxSteps', value: 8 } },
            action: { type: 'set_setting', key: 'agentMaxSteps', value: 10 },
          }],
        };
        evolution.evaluateApplied(dir, store);
        if (store.applied[0].measurement.status === 'degraded') falseAlerts += 1;
      }
      return falseAlerts;
    };

    const minimumSampleFalseAlerts = simulate(80, 4, 42);
    expect(minimumSampleFalseAlerts).toBeGreaterThanOrEqual(0);
    expect(minimumSampleFalseAlerts).toBeLessThan(14);

    const steadyTrafficFalseAlerts = simulate(30, 20, 7);
    expect(steadyTrafficFalseAlerts).toBe(0);

    // Une vraie dégradation reste bien détectée.
    const degradedDir = await freshDir();
    writePlain(path.join(degradedDir, 'metrics.jsonl'), jsonl([
      ...Array.from({ length: 8 }, (_, index) => ({
        id: `b-${index}`,
        kind: 'agent',
        ok: true,
        cost_usd: 0.01,
        tokens: 100,
        created_at: `2026-03-01T00:00:${String(index).padStart(2, '0')}.000Z`,
      })),
      ...Array.from({ length: 8 }, (_, index) => ({
        id: `a-${index}`,
        kind: 'agent',
        ok: index < 2,
        cost_usd: 0.01,
        tokens: 100,
        created_at: `2026-03-01T00:01:${String(index).padStart(2, '0')}.000Z`,
      })),
    ]));
    const degradedStore: any = {
      applied: [{
        id: 'vraie-degradation',
        title: 'Vraie dégradation',
        appliedAt: '2026-03-01T00:00:30.000Z',
        baseline: { count: 8, okRate: 1, avgCostUsd: 0.01, avgTokens: 100 },
        before: { rollback: { type: 'set_setting', key: 'agentMaxSteps', value: 8 } },
        action: { type: 'set_setting', key: 'agentMaxSteps', value: 10 },
      }],
    };
    expect(evolution.evaluateApplied(degradedDir, degradedStore)).toHaveLength(1);
    expect(degradedStore.applied[0].measurement.status).toBe('degraded');
  });

  it('compare les résultats par modèle et par type de tâche en plus du global', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-03-01T00:00:00.000Z'));
    const dir = await freshDir();
    const baselineRows = [
      ...Array.from({ length: 4 }, (_, index) => ({
        id: `alpha-${index}`,
        kind: 'agent',
        model: 'alpha',
        command: '',
        ok: true,
        cost_usd: 0.01,
        tokens: 100,
        created_at: `2026-02-28T23:00:0${index}.000Z`,
      })),
      ...Array.from({ length: 4 }, (_, index) => ({
        id: `beta-${index}`,
        kind: 'agent',
        model: 'beta',
        command: 'resume',
        ok: true,
        cost_usd: 0.01,
        tokens: 100,
        created_at: `2026-02-28T23:01:0${index}.000Z`,
      })),
    ];
    writePlain(path.join(dir, 'metrics.jsonl'), jsonl(baselineRows));
    seedStore(dir, {
      proposals: [{
        id: 'p-set',
        kind: 'set_setting',
        dedupeKey: 'agentMaxSteps:10',
        title: 'Augmenter les étapes',
        reason: 'Limite atteinte.',
        risk: 'low',
        action: { type: 'set_setting', key: 'agentMaxSteps', value: 10 },
        status: 'proposed',
        createdAt: new Date().toISOString(),
      }],
    });
    let current = baseSettings();
    const applySetting = vi.fn(async (key: string, value: number) => {
      current = { ...current, [key]: value };
    });
    await evolution.applyProposal(dir, current, 'p-set', { applySetting });
    const created = evolution.load(dir);
    expect(created.applied[0].baseline).toEqual({ count: 8, okRate: 1, avgCostUsd: 0.01, avgTokens: 100 });
    expect(created.applied[0].baselineBreakdown.byModel).toEqual({
      alpha: { count: 4, okRate: 1, avgCostUsd: 0.01, avgTokens: 100 },
      beta: { count: 4, okRate: 1, avgCostUsd: 0.01, avgTokens: 100 },
    });
    expect(Object.keys(created.applied[0].baselineBreakdown.byTask)).toEqual(['/resume', 'agent']);

    const afterRows = [
      ...Array.from({ length: 4 }, (_, index) => ({
        id: `after-alpha-${index}`,
        kind: 'agent',
        model: 'alpha',
        command: '',
        ok: true,
        cost_usd: 0.01,
        tokens: 100,
        created_at: `2026-03-02T00:00:0${index}.000Z`,
      })),
      ...Array.from({ length: 4 }, (_, index) => ({
        id: `after-beta-${index}`,
        kind: 'agent',
        model: 'beta',
        command: 'resume',
        ok: index < 2,
        cost_usd: 0.01,
        tokens: 100,
        created_at: `2026-03-02T00:01:0${index}.000Z`,
      })),
    ];
    writePlain(path.join(dir, 'metrics.jsonl'), jsonl([...baselineRows, ...afterRows]));
    const store = evolution.load(dir);
    const alerts = evolution.evaluateApplied(dir, store);
    const measurement = store.applied[0].measurement;

    expect(alerts).toEqual([]);
    expect(measurement.status).toBe('ok');
    expect(measurement.after.count).toBe(8);
    expect(measurement.after.okRate).toBe(0.75);
    expect(measurement.byModel.alpha).toEqual({
      before: { count: 4, okRate: 1, avgCostUsd: 0.01, avgTokens: 100 },
      after: { count: 4, okRate: 1, avgCostUsd: 0.01, avgTokens: 100 },
      status: 'ok',
    });
    expect(measurement.byModel.beta).toEqual({
      before: { count: 4, okRate: 1, avgCostUsd: 0.01, avgTokens: 100 },
      after: { count: 4, okRate: 0.5, avgCostUsd: 0.01, avgTokens: 100 },
      status: 'degraded',
    });
    expect(measurement.byTask.agent.status).toBe('ok');
    expect(measurement.byTask.agent.after.count).toBe(4);
    expect(measurement.byTask['/resume']).toEqual({
      before: { count: 4, okRate: 1, avgCostUsd: 0.01, avgTokens: 100 },
      after: { count: 4, okRate: 0.5, avgCostUsd: 0.01, avgTokens: 100 },
      status: 'degraded',
    });
  });

  it('conserve l’historique des mesures et l’évolution des alertes dans le temps', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-03-01T00:00:00.000Z'));
    const dir = await freshDir();
    const baselineRows = Array.from({ length: 4 }, (_, index) => ({
      id: `base-${index}`,
      kind: 'agent',
      model: 'alpha',
      command: '',
      ok: true,
      cost_usd: 0.01,
      tokens: 100,
      created_at: `2026-02-28T23:00:0${index}.000Z`,
    }));
    const afterRow = (id: string, ok: boolean, second: number) => ({
      id,
      kind: 'agent',
      model: 'alpha',
      command: '',
      ok,
      cost_usd: 0.01,
      tokens: 100,
      created_at: `2026-03-01T00:01:${String(second).padStart(2, '0')}.000Z`,
    });
    const firstFailureRows = Array.from({ length: 4 }, (_, index) => afterRow(`fail-${index}`, false, index));
    writePlain(path.join(dir, 'metrics.jsonl'), jsonl(baselineRows));
    seedStore(dir, {
      proposals: [{
        id: 'p-history',
        kind: 'set_setting',
        dedupeKey: 'agentMaxSteps:10',
        title: 'Réglage suivi',
        reason: 'Limite atteinte.',
        risk: 'low',
        action: { type: 'set_setting', key: 'agentMaxSteps', value: 10 },
        status: 'proposed',
        createdAt: new Date().toISOString(),
      }],
    });
    let current = baseSettings();
    const applySetting = vi.fn(async (key: string, value: number) => {
      current = { ...current, [key]: value };
    });
    await evolution.applyProposal(dir, current, 'p-history', { applySetting });
    const extra = QUIET_EXTRA;

    writePlain(path.join(dir, 'metrics.jsonl'), jsonl([...baselineRows, ...firstFailureRows]));
    vi.setSystemTime(new Date('2026-03-02T00:00:00.000Z'));
    const alertScan = await evolution.scan(dir, current, extra, { applySetting });
    expect(alertScan.alerts).toHaveLength(1);
    expect(alertScan.alerts[0].id).toBe('p-history');
    let stored = evolution.load(dir).applied[0];
    expect(stored.measurement.status).toBe('degraded');
    expect(stored.measurement.alert).toContain('Retrait manuel conseillé');
    expect(stored.measurementHistory).toHaveLength(1);
    expect(stored.measurementHistory[0]).toMatchObject({
      status: 'degraded',
      evaluatedAt: '2026-03-02T00:00:00.000Z',
      after: { count: 4, okRate: 0 },
    });
    expect(stored.measurementHistory[0].alert).toContain('Mesure dégradée.');

    const recoveryRows = Array.from({ length: 12 }, (_, index) => afterRow(`ok-${index}`, true, index + 4));
    writePlain(path.join(dir, 'metrics.jsonl'), jsonl([...baselineRows, ...firstFailureRows, ...recoveryRows]));
    vi.setSystemTime(new Date('2026-03-03T00:00:00.000Z'));
    const recoveredScan = await evolution.scan(dir, current, extra, { applySetting });
    expect(recoveredScan.alerts).toEqual([]);
    stored = evolution.load(dir).applied[0];
    expect(stored.measurement.status).toBe('ok');
    expect(stored.measurement.alert).toBeUndefined();
    expect(stored.measurement.after.count).toBe(16);
    expect(stored.measurementHistory).toHaveLength(2);
    expect(stored.measurementHistory.map((row: any) => row.status)).toEqual(['degraded', 'ok']);
    expect(stored.measurementHistory[1]).toMatchObject({
      status: 'ok',
      evaluatedAt: '2026-03-03T00:00:00.000Z',
      after: { count: 16, okRate: 0.75 },
    });
    expect(stored.measurementHistory[1].alert).toBeUndefined();
    expect(stored.measurementHistory[0].alert).toContain('Mesure dégradée.');

    const newFailureRows = Array.from({ length: 4 }, (_, index) => afterRow(`fail-late-${index}`, false, index + 16));
    writePlain(
      path.join(dir, 'metrics.jsonl'),
      jsonl([...baselineRows, ...firstFailureRows, ...recoveryRows, ...newFailureRows]),
    );
    vi.setSystemTime(new Date('2026-03-04T00:00:00.000Z'));
    const degradedAgain = await evolution.scan(dir, current, extra, { applySetting });
    expect(degradedAgain.alerts).toHaveLength(1);
    stored = evolution.load(dir).applied[0];
    expect(stored.measurement.status).toBe('degraded');
    expect(stored.measurement.after.count).toBe(20);
    expect(stored.measurement.after.okRate).toBe(0.6);
    expect(stored.measurementHistory).toHaveLength(3);
    expect(stored.measurementHistory.map((row: any) => row.status)).toEqual(['degraded', 'ok', 'degraded']);
    expect(stored.measurementHistory.map((row: any) => row.evaluatedAt)).toEqual([
      '2026-03-02T00:00:00.000Z',
      '2026-03-03T00:00:00.000Z',
      '2026-03-04T00:00:00.000Z',
    ]);
    expect(stored.measurementHistory[1].alert).toBeUndefined();
    expect(stored.measurementHistory[2].alert).toContain('Mesure dégradée.');
    expect(stored.measurement).toMatchObject({ status: 'degraded', byModel: { alpha: { status: 'degraded' } } });
  });
});
