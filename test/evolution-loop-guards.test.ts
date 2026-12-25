/* eslint-disable @typescript-eslint/no-explicit-any */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { afterEach, describe, expect, it, vi } from 'vitest';

const require = createRequire(import.meta.url);
const evolution = require('../electron/evolution.cjs') as any;
const artifacts = require('../electron/artifacts.cjs') as any;
const audit = require('../electron/audit.cjs') as any;

const echoCrypto = {
  encrypt: async (value: string) => value,
  decrypt: async (value: string) => value,
};
const dirs: string[] = [];
const DAY = 86400000;
const START = '2026-04-10T10:00:00.000Z';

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
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'nexus-evo-loop-'));
  dirs.push(dir);
  await artifacts.init({ dir, encrypt: echoCrypto.encrypt, decrypt: echoCrypto.decrypt });
  return dir;
}

function seedStore(dir: string, store: { proposals?: any[]; applied?: any[] } = {}) {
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

function extraWith(patch: Record<string, any> = {}): any {
  return {
    denials: 0,
    failures: 0,
    byTool: {},
    runs: { total: 2, failed: 0, maxStepsStops: 3, budgetStops: 0 },
    providers: 2,
    oldestBackupAgeDays: 1,
    ...patch,
  };
}

function fixedNow(iso: string) {
  vi.setSystemTime(new Date(iso));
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

describe('auto-évolution : garde-fous de la boucle', () => {
  it('respecte la limite quotidienne, refuse le cycle suivant et repart au jour suivant', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    fixedNow(START);
    const dir = await freshDir();
    const settings = baseSettings({ evolutionMaxCyclesPerDay: 2 });
    const applySetting = vi.fn(async () => {});

    const first = await evolution.scan(dir, settings, extraWith(), { applySetting });
    expect(first.cyclesToday).toBe(1);
    expect(first.created).toHaveLength(1);
    expect(first.created[0].dedupeKey).toBe('agentMaxSteps:10');
    expect(first.created[0].status).toBe('applied');

    const second = await evolution.scan(dir, settings, extraWith(), { applySetting });
    expect(second.cyclesToday).toBe(2);
    expect(second.created).toEqual([]);
    expect(applySetting).toHaveBeenCalledTimes(1);

    const blocked = await evolution.scan(dir, settings, extraWith(), { applySetting });
    expect(blocked.skipped).toBe('max_cycles');
    expect(blocked.cyclesToday).toBe(2);
    expect(blocked.created).toEqual([]);
    expect(applySetting).toHaveBeenCalledTimes(1);
    expect(evolution.load(dir).cycles).toEqual({ date: '2026-04-10', count: 2 });

    fixedNow('2026-04-11T00:00:01.000Z');
    const nextDay = await evolution.scan(dir, settings, extraWith(), { applySetting });
    expect(nextDay.skipped).toBeUndefined();
    expect(nextDay.cyclesToday).toBe(1);
    expect(nextDay.created).toEqual([]);
    expect(applySetting).toHaveBeenCalledTimes(1);
    expect(evolution.load(dir).cycles).toEqual({ date: '2026-04-11', count: 1 });
  });

  it('bloque une proposition identique pendant 7 jours et la réautorise au terme exact du délai', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    fixedNow(START);
    const dir = await freshDir();
    const settings = baseSettings();
    const applySetting = vi.fn(async () => {});

    const first = await evolution.scan(dir, settings, extraWith(), { applySetting });
    expect(first.created).toHaveLength(1);
    const firstProposal = first.created[0];
    expect(firstProposal.dedupeKey).toBe('agentMaxSteps:10');
    expect(firstProposal.createdAt).toBe(START);
    expect(applySetting).toHaveBeenCalledTimes(1);

    fixedNow(new Date(Date.parse(START) + 7 * DAY - 1000).toISOString());
    const beforeDelay = await evolution.scan(dir, settings, extraWith(), { applySetting });
    expect(beforeDelay.created).toEqual([]);
    expect(beforeDelay.applied).toEqual([]);
    expect(applySetting).toHaveBeenCalledTimes(1);
    expect(evolution.load(dir).proposals).toHaveLength(1);

    fixedNow(new Date(Date.parse(START) + 7 * DAY).toISOString());
    const exactDelay = await evolution.scan(dir, settings, extraWith(), { applySetting });
    expect(exactDelay.created).toHaveLength(1);
    const secondProposal = exactDelay.created[0];
    expect(secondProposal.dedupeKey).toBe('agentMaxSteps:10');
    expect(secondProposal.id).not.toBe(firstProposal.id);
    expect(secondProposal.createdAt).toBe(new Date(Date.parse(START) + 7 * DAY).toISOString());
    expect(secondProposal.status).toBe('applied');
    expect(applySetting).toHaveBeenCalledTimes(2);
    expect(evolution.load(dir).proposals).toHaveLength(2);
  });

  it('ne bloque pas sur une proposition rejetée ou en échec, mais bloque sur une proposition active', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    fixedNow(START);
    const dir = await freshDir();
    const nowIso = new Date().toISOString();
    seedStore(dir, {
      proposals: [
        { id: 'p-proposed', dedupeKey: 'agentMaxSteps:10', status: 'proposed', title: 'Active', createdAt: nowIso },
        { id: 'p-rejected', dedupeKey: 'contextBudgetTokens:12000', status: 'rejected', title: 'Rejetée', createdAt: nowIso },
      ],
    });
    const settings = baseSettings();
    const applySetting = vi.fn(async () => {});
    const extra = extraWith({
      runs: { total: 2, failed: 0, maxStepsStops: 3, budgetStops: 3 },
    });
    const result = await evolution.scan(dir, settings, extra, { applySetting });
    expect(result.created.map((row: any) => row.dedupeKey)).toEqual(['contextBudgetTokens:12000']);
    expect(result.created[0].status).toBe('applied');

    const failedDir = await freshDir();
    seedStore(failedDir, {
      proposals: [
        { id: 'p-failed', dedupeKey: 'agentMaxSteps:10', status: 'failed', title: 'Échec', createdAt: nowIso },
      ],
    });
    const failedApply = vi.fn(async () => {});
    const afterFailure = await evolution.scan(failedDir, settings, extraWith(), { applySetting: failedApply });
    expect(afterFailure.created.map((row: any) => row.dedupeKey)).toEqual(['agentMaxSteps:10']);
    expect(afterFailure.created[0].status).toBe('applied');
    expect(failedApply).toHaveBeenCalledTimes(1);
  });

  it('ne propose ni n’applique jamais de retrait automatique, même après plusieurs scans', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    fixedNow(START);
    const dir = await freshDir();
    writePlain(path.join(dir, 'metrics.jsonl'), jsonl([1, 2, 3, 4].map((index) => ({
      id: `fail-${index}`,
      kind: 'agent',
      ok: false,
      cost_usd: 0.01,
      tokens: 100,
      created_at: `2026-04-10T09:00:0${index}.000Z`,
    }))));
    seedStore(dir, {
      applied: [{
        id: 'e-degradee',
        title: 'Évolution dégradée',
        appliedAt: '2026-04-10T08:00:00.000Z',
        baseline: { count: 4, okRate: 1, avgCostUsd: 0.01, avgTokens: 100 },
        before: { rollback: { type: 'set_setting', key: 'agentMaxSteps', value: 8 } },
        action: { type: 'set_setting', key: 'agentMaxSteps', value: 10 },
        status: 'applied',
      }],
    });
    const settings = baseSettings();
    const applySetting = vi.fn(async () => {});
    const quiet = extraWith({
      runs: { total: 0, failed: 0, maxStepsStops: 0, budgetStops: 0 },
      oldestBackupAgeDays: 1,
    });

    for (let cycle = 1; cycle <= 5; cycle += 1) {
      const result = await evolution.scan(dir, settings, quiet, { applySetting });
      expect(result.created, `cycle ${cycle}`).toEqual([]);
      expect(result.applied, `cycle ${cycle}`).toEqual([]);
      expect(result.errors, `cycle ${cycle}`).toEqual([]);
      expect(result.alerts, `cycle ${cycle}`).toHaveLength(1);
      expect(result.alerts[0].id).toBe('e-degradee');
      expect(result.alerts[0].title).toBe('Mesure dégradée : Évolution dégradée');
      const store = evolution.load(dir);
      expect(store.proposals, `cycle ${cycle}`).toEqual([]);
      expect(store.applied, `cycle ${cycle}`).toHaveLength(1);
      expect(store.applied[0].rolledBackAt, `cycle ${cycle}`).toBeUndefined();
      expect(store.applied[0].before.rollback).toEqual({ type: 'set_setting', key: 'agentMaxSteps', value: 8 });
      expect(store.applied[0].measurement.status).toBe('degraded');
    }
    expect(applySetting).not.toHaveBeenCalled();
    const events = audit.listEvents(dir, 100);
    expect(events.some((row: any) => row.type === 'evolution_rolled_back')).toBe(false);
    expect(events.length).toBe(0);
    expect(audit.verify(dir).ok).toBe(true);
  });

  it('journalise un échec partiel sans bloquer le cycle suivant', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    fixedNow(START);
    const dir = await freshDir();
    const settings = baseSettings();
    const extra = extraWith({
      runs: { total: 2, failed: 0, maxStepsStops: 3, budgetStops: 3 },
    });
    let failOnce = true;
    const applySetting = vi.fn(async (key: string, value: number) => {
      if (key === 'agentMaxSteps' && failOnce) {
        failOnce = false;
        throw new Error('Réglage temporairement refusé');
      }
      void value;
    });

    const first = await evolution.scan(dir, settings, extra, { applySetting });
    expect(first.created).toHaveLength(2);
    const failed = first.created.find((row: any) => row.dedupeKey === 'agentMaxSteps:10');
    const applied = first.created.find((row: any) => row.dedupeKey === 'contextBudgetTokens:12000');
    expect(failed.status).toBe('failed');
    expect(failed.failedAt).toBe(START);
    expect(failed.error).toContain('Réglage temporairement refusé');
    expect(applied.status).toBe('applied');
    expect(first.applied.map((row: any) => row.id)).toEqual([applied.id]);
    expect(first.errors).toEqual([{ id: failed.id, title: failed.title, error: 'Réglage temporairement refusé' }]);
    expect(first.cyclesToday).toBe(1);
    expect(applySetting).toHaveBeenCalledTimes(2);

    const failedAudit = audit.listEvents(dir, 50).filter((row: any) => row.type === 'evolution_auto_failed');
    expect(failedAudit).toHaveLength(1);
    expect(failedAudit[0]).toMatchObject({
      id: failed.id,
      actionType: 'set_setting',
      message: 'Réglage temporairement refusé',
    });
    expect(audit.verify(dir).ok).toBe(true);
    let stored = evolution.load(dir);
    expect(stored.proposals.find((row: any) => row.id === failed.id).status).toBe('failed');
    expect(stored.applied.map((row: any) => row.id)).toEqual([applied.id]);

    const second = await evolution.scan(dir, settings, extra, { applySetting });
    expect(second.errors).toEqual([]);
    expect(second.cyclesToday).toBe(2);
    expect(second.created).toHaveLength(1);
    expect(second.created[0].dedupeKey).toBe('agentMaxSteps:10');
    expect(second.created[0].id).not.toBe(failed.id);
    expect(second.created[0].status).toBe('applied');
    expect(second.applied.map((row: any) => row.id)).toEqual([second.created[0].id]);
    expect(applySetting).toHaveBeenCalledTimes(3);

    stored = evolution.load(dir);
    expect(stored.applied).toHaveLength(2);
    expect(stored.proposals.filter((row: any) => row.status === 'failed')).toHaveLength(1);
    expect(stored.proposals.filter((row: any) => row.status === 'applied')).toHaveLength(2);
    const events = audit.listEvents(dir, 100);
    expect(events.filter((row: any) => row.type === 'evolution_auto_failed')).toHaveLength(1);
    expect(events.filter((row: any) => row.type === 'evolution_applied')).toHaveLength(2);
    expect(audit.verify(dir).ok).toBe(true);
  });
});
