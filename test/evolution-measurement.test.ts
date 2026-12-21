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

const APPLIED_AT = '2026-03-01T00:00:00.000Z';
const BASE_BASELINE = { count: 4, okRate: 1, avgCostUsd: 0.01, avgTokens: 100 };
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

function afterAt(minute: number): string {
  return `2026-03-02T00:00:${String(minute).padStart(2, '0')}.000Z`;
}

async function freshDir(): Promise<string> {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'nexus-evo-measure-'));
  dirs.push(dir);
  await artifacts.init({ dir, encrypt: echoCrypto.encrypt, decrypt: echoCrypto.decrypt });
  return dir;
}

function seedStore(dir: string, store: { proposals?: any[]; applied?: any[] }) {
  artifacts.writeText(
    evolution.evolutionFile(dir),
    JSON.stringify({
      createdAt: '2026-01-01T00:00:00.000Z',
      proposals: [],
      applied: [],
      cycles: { date: today(), count: 0 },
      ...store,
    }, null, 2),
  );
}

function appliedEntry(
  id: string,
  options: { baseline?: any; appliedAt?: string; measurement?: any } = {},
): any {
  return {
    id,
    title: `Évolution ${id}`,
    appliedAt: options.appliedAt || APPLIED_AT,
    baseline: options.baseline === undefined ? { ...BASE_BASELINE } : options.baseline,
    before: { rollback: { type: 'set_setting', key: 'agentMaxSteps', value: 8 } },
    action: { type: 'set_setting' },
    ...(options.measurement ? { measurement: options.measurement } : {}),
  };
}

function metric(id: string, at: string, ok = true, cost = 0.01): any {
  return { id, kind: 'agent', ok, cost_usd: cost, tokens: 100, created_at: at };
}

function baseSettings(): any {
  return {
    evolutionEnabled: true,
    evolutionMaxCyclesPerDay: 5,
    agentMaxSteps: 8,
    contextBudgetTokens: 6000,
    providers: [{ id: 'p1' }, { id: 'p2' }],
    apiKey: '',
    obsidianEnabled: false,
    obsidianVault: '',
    brainLimitMb: 50,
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

describe('auto-évolution : seuils et stabilité de la mesure', () => {
  it('exige quatre exécutions après l’application avant de mesurer', async () => {
    const dir = await freshDir();
    const tracesDir = path.join(dir, 'traces');
    writePlain(path.join(dir, 'metrics.jsonl'), jsonl([
      metric('fail-1', afterAt(1), false),
      metric('fail-2', afterAt(2), false),
      metric('fail-3', afterAt(3), false),
    ]));
    const store: any = { applied: [appliedEntry('e1')] };

    expect(evolution.evaluateApplied(dir, store)).toEqual([]);
    expect(store.applied[0].measurement).toBeUndefined();

    writePlain(path.join(tracesDir, 'fail-4.jsonl'), jsonl([
      { type: 'run_started' },
      { type: 'run_finished', kind: 'agent', status: 'failed', costUsd: '0.01', tokens: '100', ts: afterAt(4) },
    ]));

    const alerts = evolution.evaluateApplied(dir, store);
    const measurement = store.applied[0].measurement;
    expect(alerts).toHaveLength(1);
    expect(measurement.status).toBe('degraded');
    expect(measurement.before).toEqual(BASE_BASELINE);
    expect(measurement.after.count).toBe(4);
    expect(measurement.after.okRate).toBe(0);
    expect(measurement.after.avgCostUsd).toBeCloseTo(0.01, 10);
    expect(measurement.after.avgTokens).toBe(100);
    expect(measurement.sources).toEqual(['metrics.jsonl', 'traces JSONL', 'commandes utilisateur']);
    expect(measurement.alert).toContain('Retrait manuel conseillé');
  });

  it('applique les seuils exacts de baisse de réussite (25 points sans alerte, 26 avec alerte)', async () => {
    const cases = [
      {
        label: 'baisse exacte de 25 points',
        baseline: { ...BASE_BASELINE, okRate: 1 },
        results: [true, true, true, false],
        status: 'ok',
        alerts: 0,
      },
      {
        label: 'baisse de 26 points',
        baseline: { ...BASE_BASELINE, okRate: 0.76 },
        results: [true, true, false, false],
        status: 'degraded',
        alerts: 1,
      },
    ];

    for (const item of cases) {
      const dir = await freshDir();
      writePlain(path.join(dir, 'metrics.jsonl'), jsonl(
        item.results.map((ok, index) => metric(`m-${index}`, afterAt(index + 1), ok, 0.01)),
      ));
      const store: any = { applied: [appliedEntry(`e-${item.status}-${item.alerts}`, { baseline: item.baseline })] };
      const alerts = evolution.evaluateApplied(dir, store);
      const measurement = store.applied[0].measurement;

      expect(measurement.status, item.label).toBe(item.status);
      expect(measurement.after.count, item.label).toBe(4);
      expect(measurement.after.okRate, item.label).toBe(item.results.filter(Boolean).length / 4);
      expect(alerts.length, item.label).toBe(item.alerts);
      if (item.status === 'degraded') {
        expect(alerts[0].reason, item.label).toContain('réussite 50 % contre 76 % avant');
        expect(measurement.alert, item.label).toContain('Mesure dégradée.');
      } else {
        expect(measurement.alert, item.label).toBeUndefined();
      }
    }
  });

  it('applique les seuils exacts de coût, y compris depuis une base nulle', async () => {
    const cases = [
      { label: 'coût au seuil exact', beforeCost: 0.01, cost: 0.016, status: 'ok' },
      { label: 'coût juste au-dessus du seuil', beforeCost: 0.01, cost: 0.0161, status: 'degraded' },
      { label: 'base nulle, seuil exact', beforeCost: 0, cost: 0.005, status: 'ok' },
      { label: 'base nulle, juste au-dessus', beforeCost: 0, cost: 0.0051, status: 'degraded' },
    ];

    for (const item of cases) {
      const dir = await freshDir();
      writePlain(path.join(dir, 'metrics.jsonl'), jsonl(
        [1, 2, 3, 4].map((index) => metric(`m-${index}`, afterAt(index), true, item.cost)),
      ));
      const store: any = {
        applied: [appliedEntry(`e-${item.status}-${item.cost}`, {
          baseline: { ...BASE_BASELINE, avgCostUsd: item.beforeCost },
        })],
      };
      const alerts = evolution.evaluateApplied(dir, store);
      const measurement = store.applied[0].measurement;

      expect(measurement.status, item.label).toBe(item.status);
      expect(measurement.after.avgCostUsd, item.label).toBeCloseTo(item.cost, 10);
      expect(alerts.length, item.label).toBe(item.status === 'degraded' ? 1 : 0);
      if (item.status === 'degraded') expect(measurement.alert, item.label).toContain('coût moyen');
    }
  });

  it('mélange métriques et traces JSONL, ignore les doublons et les catégories exclues, et compte les échecs', async () => {
    const dir = await freshDir();
    const tracesDir = path.join(dir, 'traces');
    writePlain(path.join(dir, 'metrics.jsonl'), jsonl([
      metric('run-shared', afterAt(1), true, 0.01),
      metric('metric-fail', afterAt(2), false, 0.01),
      { id: 'skip-autonomy', kind: 'autonomy', ok: false, cost_usd: 5, tokens: 1, created_at: afterAt(5) },
      { id: 'skip-scheduled', kind: 'scheduled', ok: false, cost_usd: 5, tokens: 1, created_at: afterAt(5) },
      { id: 'skip-evolution', kind: 'evolution', ok: false, cost_usd: 5, tokens: 1, created_at: afterAt(5) },
      { id: 'skip-suggestion', kind: 'suggestion', ok: false, cost_usd: 5, tokens: 1, created_at: afterAt(5) },
    ]));
    writePlain(path.join(tracesDir, 'run-shared.jsonl'), jsonl([
      { type: 'run_finished', kind: 'agent', status: 'failed', costUsd: '5', tokens: '999', ts: afterAt(1) },
    ]));
    writePlain(path.join(tracesDir, 'trace-ok.jsonl'), `ligne-cassée\n${jsonl([
      { type: 'run_started' },
      { type: 'run_finished', kind: 'agent', status: 'done', costUsd: '0.01', tokens: '100', ts: afterAt(3) },
    ])}`);
    writePlain(path.join(tracesDir, 'trace-fail.jsonl'), jsonl([
      { type: 'run_finished', status: 'failed', costUsd: '0.01', tokens: '100', ts: afterAt(4) },
    ]));
    writePlain(path.join(tracesDir, 'chat-skip.jsonl'), jsonl([
      { type: 'run_finished', kind: 'chat', status: 'failed', costUsd: '5', tokens: '100', ts: afterAt(5) },
    ]));
    writePlain(path.join(tracesDir, 'unfinished-skip.jsonl'), jsonl([
      { type: 'run_started', ts: afterAt(5) },
    ]));

    const store: any = { applied: [appliedEntry('e-mixte')] };
    const alerts = evolution.evaluateApplied(dir, store);
    const measurement = store.applied[0].measurement;

    expect(alerts).toHaveLength(1);
    expect(measurement.status).toBe('degraded');
    expect(measurement.after.count).toBe(4);
    expect(measurement.after.okRate).toBe(0.5);
    expect(measurement.after.avgCostUsd).toBeCloseTo(0.01, 10);
    expect(measurement.after.avgTokens).toBe(100);
    expect(alerts[0].reason).toContain('réussite 50 % contre 100 % avant');
    expect(alerts[0].reason).toContain('sur 4 exécution(s)');
  });

  it('ne mesure pas sans ligne de base et ignore une évolution déjà retirée', async () => {
    const dir = await freshDir();
    writePlain(path.join(dir, 'metrics.jsonl'), jsonl(
      [1, 2, 3, 4].map((index) => metric(`m-${index}`, afterAt(index), false, 0.5)),
    ));
    const store: any = {
      applied: [
        appliedEntry('sans-baseline', { baseline: null }),
        appliedEntry('baseline-vide', { baseline: { count: 0, okRate: 0, avgCostUsd: 0, avgTokens: 0 } }),
        appliedEntry('deja-retiree', { measurement: { status: 'degraded', alert: 'ancienne alerte' } }),
      ],
    };
    store.applied[2].rolledBackAt = '2026-03-02T00:00:00.000Z';

    const alerts = evolution.evaluateApplied(dir, store);
    expect(alerts).toEqual([]);
    expect(store.applied[0].measurement).toBeUndefined();
    expect(store.applied[1].measurement).toBeUndefined();
    expect(store.applied[2].measurement).toEqual({ status: 'degraded', alert: 'ancienne alerte' });
  });

  it('reste stable sur un second scan : une seule alerte, aucun doublon et aucune modification de l’évolution', async () => {
    const dir = await freshDir();
    writePlain(path.join(dir, 'metrics.jsonl'), jsonl(
      [1, 2, 3, 4].map((index) => metric(`fail-${index}`, afterAt(index), false, 0.01)),
    ));
    seedStore(dir, {
      applied: [appliedEntry('e-scan', {
        measurement: {
          status: 'degraded',
          alert: 'ancienne alerte',
          rollbackProposalId: 'ancien-retrait',
        },
      })],
    });
    const settings = baseSettings();
    const applySetting = vi.fn(async () => {});

    const first = await evolution.scan(dir, settings, QUIET_EXTRA, { applySetting });
    expect(first.created).toEqual([]);
    expect(first.applied).toEqual([]);
    expect(first.errors).toEqual([]);
    expect(first.alerts).toHaveLength(1);
    expect(first.alerts[0].id).toBe('e-scan');
    expect(applySetting).not.toHaveBeenCalled();

    const afterFirst = evolution.load(dir);
    const entryFirst = afterFirst.applied[0];
    expect(afterFirst.applied).toHaveLength(1);
    expect(entryFirst.rolledBackAt).toBeUndefined();
    expect(entryFirst.before.rollback).toEqual({ type: 'set_setting', key: 'agentMaxSteps', value: 8 });
    expect(entryFirst.measurement.status).toBe('degraded');
    expect(entryFirst.measurement.after.count).toBe(4);
    expect(entryFirst.measurement.after.okRate).toBe(0);
    expect(entryFirst.measurement.rollbackProposalId).toBe('ancien-retrait');
    const firstMeasurement = JSON.parse(JSON.stringify(entryFirst.measurement));

    const second = await evolution.scan(dir, settings, QUIET_EXTRA, { applySetting });
    expect(second.created).toEqual([]);
    expect(second.applied).toEqual([]);
    expect(second.errors).toEqual([]);
    expect(second.alerts).toHaveLength(1);
    expect(second.alerts[0].id).toBe(first.alerts[0].id);
    expect(second.alerts[0].measurement.after).toEqual(first.alerts[0].measurement.after);
    expect(applySetting).not.toHaveBeenCalled();

    const afterSecond = evolution.load(dir);
    expect(afterSecond.proposals).toEqual([]);
    expect(afterSecond.applied).toHaveLength(1);
    const entrySecond = afterSecond.applied[0];
    expect(entrySecond.rolledBackAt).toBeUndefined();
    expect(entrySecond.measurement.status).toBe(firstMeasurement.status);
    expect(entrySecond.measurement.before).toEqual(firstMeasurement.before);
    expect(entrySecond.measurement.after).toEqual(firstMeasurement.after);
    expect(entrySecond.measurement.alert).toBe(firstMeasurement.alert);
    expect(entrySecond.measurement.rollbackProposalId).toBe('ancien-retrait');
    expect(entrySecond.before).toEqual(entryFirst.before);
  });
});
