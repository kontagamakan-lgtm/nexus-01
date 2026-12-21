/* eslint-disable @typescript-eslint/no-explicit-any */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const require = createRequire(import.meta.url);
const evolution = require('../electron/evolution.cjs') as any;
const artifacts = require('../electron/artifacts.cjs') as any;
const memory = require('../electron/memory.cjs') as any;
const skills = require('../electron/skills.cjs') as any;
const commands = require('../electron/commands.cjs') as any;

const echoCrypto = {
  encrypt: async (value: string) => value,
  decrypt: async (value: string) => value,
};

let dataDir = '';
let vaultDir = '';

function writePlain(file: string, content: string) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, content, 'utf8');
}

function jsonl(rows: unknown[]): string {
  return `${rows.map((row) => JSON.stringify(row)).join('\n')}\n`;
}

async function setup(dir: string) {
  fs.mkdirSync(dir, { recursive: true });
  await artifacts.init({ dir, encrypt: echoCrypto.encrypt, decrypt: echoCrypto.decrypt });
}

beforeEach(async () => {
  dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'nexus-evo-'));
  vaultDir = path.join(dataDir, 'vault');
  await setup(dataDir);
  await memory.ensureVault(vaultDir);
});

afterEach(() => {
  artifacts.reset();
  try {
    fs.rmSync(dataDir, { recursive: true, force: true });
  } catch {
    /* dossier déjà supprimé */
  }
  vi.restoreAllMocks();
});

function baseSettings(patch: Record<string, any> = {}) {
  return {
    evolutionEnabled: true,
    evolutionMaxCyclesPerDay: 3,
    agentMaxSteps: 8,
    contextBudgetTokens: 6000,
    providers: [],
    apiKey: '',
    obsidianEnabled: true,
    obsidianVault: vaultDir,
    brainLimitMb: 50,
    ...patch,
  };
}

describe('evolution scan et suggestions', () => {
  it('collecte les signaux, construit les propositions et respecte les cycles', async () => {
    const tracesDir = path.join(dataDir, 'traces');
    const auditDir = path.join(dataDir, 'audit');
    const backupsDir = path.join(dataDir, 'backups');
    writePlain(path.join(auditDir, 'audit.jsonl'), [
      JSON.stringify({ type: 'approval_denied' }),
      JSON.stringify({ status: 'denied' }),
      JSON.stringify({ type: 'gate_denied' }),
      JSON.stringify({ type: 'tool_error', tool: 'fs_read' }),
      JSON.stringify({ ok: false, name: 'fs_read' }),
      JSON.stringify({ ok: false }),
      'ligne-invalide',
      '',
    ].join('\n'));
    const runTrace = (extra: Record<string, any>[] = [], task = 'Analyser les journaux système') => [
      { type: 'run_started', task },
      { type: 'tool_call', tool: 'fs_list' },
      { type: 'tool_call', tool: 'fs_read_text' },
      ...extra,
    ];
    writePlain(path.join(tracesDir, 't1.jsonl'), `ligne-cassee\n${jsonl([...runTrace(), { type: 'run_finished', status: 'done', stopReason: 'max_steps' }])}`);
    writePlain(path.join(tracesDir, 't2.jsonl'), jsonl([...runTrace(), { type: 'run_finished', status: 'done', stopReason: 'maxSteps' }]));
    writePlain(path.join(tracesDir, 't3.jsonl'), jsonl([{ type: 'run_started', task: 'Tâche avec un mot de passe secret' }, { type: 'tool_call', tool: 'shell_run' }, { type: 'run_finished', status: 'done', stopReason: 'context_budget' }]));
    writePlain(path.join(tracesDir, 't4.jsonl'), jsonl([{ type: 'run_started', task: 'x' }, { type: 'tool_call', tool: 'fs_list', sensitive: true }, { type: 'run_finished', status: 'done', stopReason: 'budget' }]));
    writePlain(path.join(tracesDir, 't5.jsonl'), jsonl([{ type: 'run_started', task: 'Court' }, { type: 'tool_call', tool: 'outil_inconnu' }, { type: 'run_finished', status: 'error' }]));
    writePlain(path.join(tracesDir, 't6.json'), JSON.stringify({ status: 'failed', stopReason: 'budget' }));
    writePlain(path.join(tracesDir, 't7.json'), JSON.stringify({ status: 'done', stopReason: 'budget' }));
    writePlain(path.join(tracesDir, 't8.json'), '{invalide');
    writePlain(path.join(tracesDir, 't9.jsonl'), 'pas-de-fin\n');
    writePlain(path.join(tracesDir, 't10.jsonl'), jsonl([{ type: 'run_started', task: 'Sans fin' }]));
    writePlain(path.join(tracesDir, 't11.jsonl'), jsonl([{ type: 'run_started', task: 'Tâche avec token api_key' }, { type: 'run_finished', status: 'done' }]));
    fs.mkdirSync(backupsDir, { recursive: true });
    const old = new Date(Date.now() - 12 * 86400000);
    fs.writeFileSync(path.join(backupsDir, 'ancienne.zip'), 'x');
    fs.utimesSync(path.join(backupsDir, 'ancienne.zip'), old, old);
    fs.writeFileSync(path.join(backupsDir, 'ignore.txt'), 'x');

    const settings = baseSettings();
    const applySetting = vi.fn(async () => {});
    const result = await evolution.scan(dataDir, settings, {}, { applySetting });
    expect(result.enabled).toBe(true);
    expect(result.cyclesToday).toBe(1);
    expect(result.maxPerDay).toBe(3);
    expect(result.created.length).toBe(5);
    expect(result.applied.length).toBe(5);
    expect(result.errors).toEqual([]);
    expect(result.created.every((row: any) => row.status === 'applied')).toBe(true);
    const titles = result.created.map((row: any) => row.title);
    expect(titles).toContain('Revoir les confirmations refusées');
    expect(titles).toContain('Augmenter la limite d’étapes de l’agent');
    expect(titles).toContain('Augmenter le budget de contexte');
    expect(titles).toContain('Bilan des erreurs de l’outil fs_read');
    expect(titles).toContain('Prévoir un fournisseur de secours');
    expect(result.observations.denials).toBe(3);
    expect(result.observations.failures).toBe(3);
    expect(result.observations.runs.maxStepsStops).toBe(2);
    expect(result.observations.runs.budgetStops).toBe(4);
    expect(result.observations.oldestBackupAgeDays).toBeGreaterThanOrEqual(11);

    const signals = evolution.collectSafeSignals(dataDir);
    expect(signals.sequences).toEqual([{ tools: ['fs_list', 'fs_read_text'], count: 2 }]);
    expect(signals.tasks).toEqual([{ task: 'Analyser les journaux système', count: 2 }]);

    const second = await evolution.scan(dataDir, settings, {}, { applySetting });
    expect(second.created.length).toBe(0);
    expect(second.applied.length).toBe(0);
    expect(second.cyclesToday).toBe(2);

    const limited = await evolution.scan(dataDir, baseSettings({ evolutionMaxCyclesPerDay: 1 }));
    expect(limited.skipped).toBe('max_cycles');
    expect(limited.cyclesToday).toBe(2);

    const disabled = await evolution.scan(dataDir, baseSettings({ evolutionEnabled: false }));
    expect(disabled).toEqual({ enabled: false, created: [], observations: null });
  });

  it('marque en échec une application automatique et journalise l’audit', async () => {
    const settings = baseSettings();
    const applySetting = vi.fn(async () => {
      throw new Error('Réglage refusé');
    });
    const extra = { denials: 0, failures: 0, byTool: {}, runs: { total: 2, failed: 0, maxStepsStops: 3, budgetStops: 0 }, providers: 2, oldestBackupAgeDays: 1 };
    const scan = await evolution.scan(dataDir, settings, extra, { applySetting });
    const failed = scan.created.find((row: any) => row.kind === 'set_setting' && row.action.key === 'agentMaxSteps');
    expect(failed).toBeTruthy();
    expect(failed.status).toBe('failed');
    expect(failed.error).toContain('Réglage refusé');
    expect(scan.applied.some((row: any) => row.id === failed.id)).toBe(false);
    expect(scan.errors).toContainEqual({ id: failed.id, title: failed.title, error: 'Réglage refusé' });
    const auditLines = artifacts.readLines(path.join(dataDir, 'audit', 'audit.jsonl'));
    expect(auditLines.some((line: string) => line.includes('evolution_auto_failed'))).toBe(true);
    const second = await evolution.scan(dataDir, settings, extra, { applySetting });
    const again = second.created.find((row: any) => row.action?.key === 'agentMaxSteps');
    expect(again).toBeTruthy();
    expect(again.id).not.toBe(failed.id);
  });

  it('applique automatiquement notes, compétences, commandes et réglages en un cycle', async () => {
    const writeTrace = (name: string) => {
      const rows = [
        { type: 'run_started', task: 'Préparer le rapport hebdomadaire' },
        { type: 'tool_call', tool: 'fs_list' },
        { type: 'tool_call', tool: 'fs_read_text' },
        { type: 'run_finished', status: 'done' },
      ];
      const dir = path.join(dataDir, 'traces');
      fs.mkdirSync(dir, { recursive: true });
      fs.writeFileSync(path.join(dir, name), `${rows.map((row) => JSON.stringify(row)).join('\n')}\n`, 'utf8');
    };
    writeTrace('t1.jsonl');
    writeTrace('t2.jsonl');
    const settings = baseSettings({ agentMaxSteps: 8 });
    const applySetting = vi.fn(async (key: string, value: number) => {
      (settings as Record<string, any>)[key] = value;
    });
    const extra = { denials: 3, failures: 0, byTool: {}, runs: { total: 2, failed: 0, maxStepsStops: 2, budgetStops: 0 }, providers: 2, oldestBackupAgeDays: 1 };
    const scan = await evolution.scan(dataDir, settings, extra, { applySetting });
    const kinds = new Set(scan.created.map((row: any) => row.kind));
    expect(kinds.has('write_note')).toBe(true);
    expect(kinds.has('propose_skill')).toBe(true);
    expect(kinds.has('propose_command')).toBe(true);
    expect(kinds.has('set_setting')).toBe(true);
    expect(scan.errors).toEqual([]);
    expect(scan.created.every((row: any) => row.status === 'applied')).toBe(true);
    expect(scan.applied).toHaveLength(scan.created.length);
    expect(settings.agentMaxSteps).toBe(10);
    expect(skills.list(dataDir).some((row: any) => row.source === 'evolution')).toBe(true);
    expect(commands.list(dataDir).some((row: any) => row.source === 'evolution')).toBe(true);
    expect(fs.readdirSync(vaultDir).length).toBeGreaterThan(0);
  });

  it('gère les dossiers absents, les sauvegardes vides, les observations partielles et les dessins variés', async () => {
    const empty = evolution.collectObservations(path.join(dataDir, 'absent'), { providers: [{ id: 'p' }], apiKey: 'k' });
    expect(empty.providers).toBe(2);
    expect(empty.oldestBackupAgeDays).toBe(Infinity);
    expect(empty.runs.total).toBe(0);
    fs.mkdirSync(path.join(dataDir, 'backups'), { recursive: true });
    expect(evolution.collectObservations(dataDir, { providers: 'non' }).oldestBackupAgeDays).toBe(Infinity);
    fs.writeFileSync(path.join(dataDir, 'backups', 'fichier.zip'), 'x');
    expect(evolution.collectObservations(dataDir, {}).oldestBackupAgeDays).toBeLessThanOrEqual(0);
    const over = evolution.collectObservations(dataDir, baseSettings(), {
      denials: 9, failures: 8, byTool: { x: 3 }, runs: { total: 5, failed: 1, maxStepsStops: 3, budgetStops: 2 }, providers: 4, oldestBackupAgeDays: 2,
    });
    expect(over.denials).toBe(9);
    expect(over.oldestBackupAgeDays).toBe(2);

    const suggestions = evolution.buildSuggestions(
      baseSettings({ agentMaxSteps: 19, contextBudgetTokens: 20000 }),
      { denials: 4, failures: 4, byTool: { fs_write: 3, fs_list: 1 }, runs: { total: 3, failed: 1, maxStepsStops: 2, budgetStops: 2 }, providers: 1, oldestBackupAgeDays: 10 },
      {
        rollbacks: [{ kind: 'write_note', dedupeKey: 'r', title: 'Retour', reason: 'r', risk: 'low', action: { type: 'write_note', title: 't', body: 'b' } }],
        sequences: [
          { tools: ['fs_list', 'fs_read_text', 'fs_copy', 'fs_write', 'shell_run'], count: 3 },
          { tools: ['shell_run', 'fs_list'], count: 4 },
          { tools: ['fs_list'], count: 2 },
        ],
        tasks: [
          { task: 'Préparer le rapport hebdomadaire', count: 3 },
          { task: '/commande', count: 2 },
          { task: 'secret token', count: 2 },
          { task: 'court', count: 2 },
          { task: 'x'.repeat(181), count: 2 },
        ],
      },
    );
    expect(suggestions.length).toBe(5);
    expect(suggestions[0].dedupeKey).toBe('confirmation-note');
    expect(suggestions.some((row: any) => row.dedupeKey === 'r')).toBe(false);
    expect(suggestions.some((row: any) => row.dedupeKey === 'confirmation-note')).toBe(true);

    const onlySequence = evolution.buildSuggestions(
      baseSettings(),
      { denials: 0, failures: 0, byTool: {}, runs: { total: 0, failed: 0, maxStepsStops: 0, budgetStops: 0 }, providers: 5, oldestBackupAgeDays: Infinity },
      { sequences: [{ tools: ['fs_list', 'fs_read_text', '', 'shell_run'], count: 0 }], tasks: [{ task: 'Préparer le rapport hebdomadaire', count: 0 }] },
    );
    expect(onlySequence.some((row: any) => row.kind === 'propose_skill' && row.action.skill.name.includes('fs-list-fs-read-text'))).toBe(true);
    expect(onlySequence.some((row: any) => row.kind === 'propose_command' && row.action.command.template === 'Préparer le rapport hebdomadaire')).toBe(true);
    expect(onlySequence.some((row: any) => row.action.type === 'write_note')).toBe(false);

    const noTask = evolution.buildSuggestions(
      baseSettings(),
      { denials: 0, failures: 0, byTool: {}, runs: { total: 0, failed: 0, maxStepsStops: 0, budgetStops: 0 }, providers: 5, oldestBackupAgeDays: Infinity },
      { sequences: 'non', tasks: [{ task: '!!!', count: 2 }] },
    );
    expect(noTask.some((row: any) => row.kind === 'propose_command')).toBe(false);
  });

  it('valide les réglages, calcule les statistiques et évalue les évolutions appliquées', async () => {
    expect(evolution.validateSetting('agentMaxSteps', '12')).toBe(12);
    expect(evolution.validateSetting('apiKey', 'x')).toBe('x');
    expect(evolution.validateSetting('shellEnabled', true)).toBe(true);
    expect(evolution.validateSetting('auditHmacEnabled', true)).toBe(true);
    expect(evolution.validateSetting('hitlRules', [{ tool: 'shell_*', decision: 'deny', reason: 'Auto' }])).toHaveLength(1);
    expect(evolution.validateSetting('scopePolicy', { allowedDomains: ['exemple.fr'], allowedHours: '08:00-20:00' }).allowedDomains).toEqual(['exemple.fr']);
    expect(() => evolution.validateSetting('inconnu', 1)).toThrow();
    expect(() => evolution.validateSetting('agentMaxSteps', 1)).toThrow();
    expect(() => evolution.validateSetting('agentMaxSteps', 99)).toThrow();
    expect(() => evolution.validateSetting('agentMaxSteps', 3.5)).toThrow();
    expect(() => evolution.validateSetting('weeklyBudgetUsd', 'abc')).toThrow();
    expect(evolution.validateSetting('weeklyBudgetUsd', 2.5)).toBe(2.5);

    expect(evolution.summarizeMetricRows(null)).toEqual({ count: 0, okRate: 0, avgCostUsd: 0, avgTokens: 0 });
    expect(evolution.summarizeMetricRows([{ ok: true, cost_usd: '1.5', tokens: 100 }, { ok: false }])).toEqual({ count: 2, okRate: 0.5, avgCostUsd: 0.75, avgTokens: 50 });

    const since = '2026-01-01T00:00:00.000Z';
    writePlain(path.join(dataDir, 'metrics.jsonl'), jsonl([
      { id: 'm1', kind: 'agent', ok: true, cost_usd: 0.01, tokens: 10, created_at: '2026-02-01T00:00:00.000Z', command: 'routine' },
      { id: 'm2', kind: 'autonomy', ok: false, created_at: '2026-02-01T00:00:00.000Z' },
      { id: 'm3', kind: 'scheduled', ok: false, created_at: '2026-02-01T00:00:00.000Z' },
      { id: 'm4', kind: 'evolution', ok: false, created_at: '2026-02-01T00:00:00.000Z' },
      { id: 'm5', kind: 'suggestion', ok: false, created_at: '2026-02-01T00:00:00.000Z' },
    ]));
    const tracesDir = path.join(dataDir, 'traces');
    writePlain(path.join(tracesDir, 'r1.jsonl'), jsonl([{ type: 'run_started' }, { type: 'run_finished', kind: 'agent', status: 'done', costUsd: '0.02', tokens: '20', ts: '2026-02-02T00:00:00.000Z', command: '' }]));
    writePlain(path.join(tracesDir, 'm1.jsonl'), jsonl([{ type: 'run_finished', status: 'done' }]));
    writePlain(path.join(tracesDir, 'r2.jsonl'), jsonl([{ type: 'run_finished', kind: 'chat', status: 'done' }]));
    writePlain(path.join(tracesDir, 'r3.jsonl'), jsonl([{ type: 'run_started' }]));
    writePlain(path.join(tracesDir, 'r4.jsonl'), `mauvaise\n${jsonl([{ type: 'run_finished', status: 'stopped', ok: false, ts: '2026-02-03T00:00:00.000Z' }])}`);
    writePlain(path.join(tracesDir, 'r5.jsonl'), jsonl([{ type: 'run_finished', status: 'failed', ts: '2026-02-04T00:00:00.000Z' }]));

    const store: any = { applied: [] };
    const base = { count: 5, okRate: 1, avgCostUsd: 0.01, avgTokens: 10 };
    const addApplied = (id: string, extra: Record<string, any> = {}) => {
      const entry: any = {
        id,
        appliedAt: since,
        baseline: base,
        before: { rollback: { type: 'set_setting', key: 'agentMaxSteps', value: 8 } },
        action: { type: 'set_setting' },
        ...extra,
      };
      store.applied.push(entry);
      return entry;
    };
    addApplied('ok-setting');
    addApplied('skip-rolled', { rolledBackAt: '2026-03-01T00:00:00.000Z' });
    addApplied('skip-no-rollback', { before: {} });
    addApplied('skip-no-baseline', { baseline: null });
    addApplied('cost-rose', {
      appliedAt: '2026-02-02T12:00:00.000Z',
      baseline: { count: 5, okRate: 0, avgCostUsd: 0, avgTokens: 0 },
      action: { type: 'set_setting' },
      measurement: { rollbackProposalId: 'already' },
    });
    addApplied('skill-rollback', {
      appliedAt: '2026-02-03T12:00:00.000Z',
      baseline: { count: 5, okRate: 1, avgCostUsd: 1, avgTokens: 0 },
      before: { rollback: { type: 'propose_skill', operation: 'update', skillId: 's1' } },
      action: { type: 'propose_skill' },
    });
    addApplied('skill-archive', {
      appliedAt: '2026-02-03T12:00:00.000Z',
      baseline: { count: 5, okRate: 1, avgCostUsd: 1, avgTokens: 0 },
      before: { rollback: { type: 'propose_skill', operation: 'archive', skillId: 's1' } },
      action: { type: 'propose_skill' },
    });
    addApplied('skill-restore', {
      appliedAt: '2026-02-03T12:00:00.000Z',
      baseline: { count: 5, okRate: 1, avgCostUsd: 1, avgTokens: 0 },
      before: { rollback: { type: 'propose_skill', operation: 'restore', skillId: 's1' } },
      action: { type: 'propose_skill' },
    });
    addApplied('skill-remove', {
      appliedAt: '2026-02-03T12:00:00.000Z',
      baseline: { count: 5, okRate: 1, avgCostUsd: 1, avgTokens: 0 },
      before: { rollback: { type: 'propose_skill', operation: 'create', skillId: 's1' } },
      action: { type: 'propose_skill' },
    });
    addApplied('cmd-update', {
      appliedAt: '2026-02-03T12:00:00.000Z',
      baseline: { count: 5, okRate: 1, avgCostUsd: 1, avgTokens: 0 },
      before: { rollback: { type: 'propose_command', operation: 'update', commandId: 'c1' } },
      action: { type: 'propose_command' },
    });
    addApplied('cmd-archive', {
      appliedAt: '2026-02-03T12:00:00.000Z',
      baseline: { count: 5, okRate: 1, avgCostUsd: 1, avgTokens: 0 },
      before: { rollback: { type: 'propose_command', operation: 'archive', commandId: 'c1' } },
      action: { type: 'propose_command' },
    });
    addApplied('cmd-restore', {
      appliedAt: '2026-02-03T12:00:00.000Z',
      baseline: { count: 5, okRate: 1, avgCostUsd: 1, avgTokens: 0 },
      before: { rollback: { type: 'propose_command', operation: 'restore', commandId: 'c1' } },
      action: { type: 'propose_command' },
    });
    addApplied('cmd-remove', {
      appliedAt: '2026-02-03T12:00:00.000Z',
      baseline: { count: 5, okRate: 1, avgCostUsd: 1, avgTokens: 0 },
      before: { rollback: { type: 'propose_command', operation: 'create', commandId: 'c1' } },
      action: { type: 'propose_command' },
    });
    addApplied('note-no-rollback', {
      appliedAt: '2026-02-03T12:00:00.000Z',
      baseline: { count: 5, okRate: 1, avgCostUsd: 1, avgTokens: 0 },
      before: { rollback: { type: 'write_note', title: 'x' } },
      action: { type: 'write_note' },
    });
    // Il faut au moins 4 exécutions après l'application : on abaisse le seuil avec des lignes proches.
    const late = '2026-02-03T00:00:00.000Z';
    for (const id of ['skill-rollback', 'skill-archive', 'skill-restore', 'skill-remove', 'cmd-update', 'cmd-archive', 'cmd-restore', 'cmd-remove', 'note-no-rollback']) {
      const entry = store.applied.find((row: any) => row.id === id);
      entry.appliedAt = '2026-02-03T00:00:00.000Z';
    }
    writePlain(path.join(tracesDir, 'late1.jsonl'), jsonl([{ type: 'run_finished', status: 'done', ts: '2026-02-03T01:00:00.000Z' }]));
    writePlain(path.join(tracesDir, 'late2.jsonl'), jsonl([{ type: 'run_finished', status: 'failed', ts: '2026-02-03T01:01:00.000Z' }]));
    writePlain(path.join(tracesDir, 'late3.jsonl'), jsonl([{ type: 'run_finished', status: 'done', ts: '2026-02-03T01:02:00.000Z' }]));
    writePlain(path.join(tracesDir, 'late4.jsonl'), jsonl([{ type: 'run_finished', status: 'failed', ts: '2026-02-03T01:03:00.000Z' }]));
    fs.appendFileSync(path.join(dataDir, 'metrics.jsonl'), jsonl([{ id: 'm6', kind: 'agent', ok: true, cost_usd: 1, created_at: '2026-02-02T13:00:00.000Z' }]));
    void late;

    const alerts = evolution.evaluateApplied(dataDir, store);
    expect(alerts).toHaveLength(11);
    expect(alerts.every((row: any) =>
      row.title.startsWith('Mesure dégradée :')
      && row.reason.includes('réussite')
      && row.measurement.status === 'degraded',
    )).toBe(true);
    expect(alerts.map((row: any) => row.id).sort()).toEqual([
      'cmd-archive', 'cmd-remove', 'cmd-restore', 'cmd-update', 'cost-rose', 'note-no-rollback',
      'ok-setting', 'skill-archive', 'skill-remove', 'skill-restore', 'skill-rollback',
    ]);
    const costEntry = store.applied.find((row: any) => row.id === 'cost-rose');
    expect(costEntry.measurement.rollbackProposalId).toBe('already');
    expect(costEntry.measurement.status).toBe('degraded');
    expect(costEntry.measurement.alert).toContain('Retrait manuel conseillé');
    expect(costEntry.rolledBackAt).toBeUndefined();
    expect(store.applied.filter((row: any) => row.id !== 'skip-rolled').every((row: any) => !row.rolledBackAt)).toBe(true);
    expect(store.applied.find((row: any) => row.id === 'skip-rolled').measurement).toBeUndefined();
    expect(store.applied.find((row: any) => row.id === 'skip-no-baseline').measurement).toBeUndefined();
    expect(store.applied.find((row: any) => row.id === 'skip-no-rollback').measurement).toBeUndefined();
  });

  it('refuse les suggestions quand les budgets sont déjà au maximum et gère les signaux sans outil', () => {
    const rows = evolution.buildSuggestions(
      baseSettings({ agentMaxSteps: 20, contextBudgetTokens: 32000, weeklyBudgetUsd: 5, monthlyBudgetUsd: 10, evolutionMaxCyclesPerDay: 9, extra: 'x' }),
      { denials: 0, failures: 1, byTool: { a: 1 }, runs: { total: 1, failed: 0, maxStepsStops: 2, budgetStops: 2 }, providers: 3, oldestBackupAgeDays: 7 },
      { sequences: [{ tools: ['shell_run', 'evolution_run_skill'] }], tasks: [] },
    );
    expect(rows).toEqual([]);
    const sign = evolution.buildSuggestions(
      baseSettings({ agentMaxSteps: 20, contextBudgetTokens: 32000 }),
      { denials: 0, failures: 1, byTool: {}, runs: { total: 1, failed: 0, maxStepsStops: 0, budgetStops: 0 }, providers: 3, oldestBackupAgeDays: 7 },
      {},
    );
    expect(sign).toEqual([]);
  });
});

describe('evolution application, retrait et statut', () => {
  function seedStore(store: any) {
    artifacts.writeText(evolution.evolutionFile(dataDir), JSON.stringify(store));
  }

  it('applique, rejette et retire des réglages, commandes, compétences et notes', async () => {
    const appliedSpy = vi.fn(async () => {});
    const proposal = (id: string, action: any, extra: Record<string, any> = {}) => ({
      id, action, title: `Titre ${id}`, status: 'proposed', createdAt: new Date().toISOString(), ...extra,
    });
    const store = {
      proposals: [
        proposal('p-step', { type: 'set_setting', key: 'agentMaxSteps', value: 10 }),
        proposal('p-reject', { type: 'write_note', title: 't', body: 'b' }),
        proposal('p-bad-setting', { type: 'set_setting', key: 'apiKey', value: 'x' }),
        proposal('p-bad-mcp', { type: 'set_setting', key: 'mcpServers', value: '[]' }),
        proposal('p-bad-action', { type: 'inconnu' }),
        proposal('p-note-disabled', { type: 'write_note', title: 'T', body: 'B' }),
        proposal('p-note-empty', { type: 'write_note', title: '', body: '' }),
        proposal('p-note-fail', { type: 'write_note', title: 'T', body: 'B' }),
        proposal('p-note-ok', { type: 'write_note', title: 'Titre note', body: 'Corps', tags: ['evolution'] }),
        proposal('p-rollback', { type: 'set_setting', key: 'contextBudgetTokens', value: 8000 }, { rollbackOf: 'origin' }),
        proposal('p-already', { type: 'write_note', title: 'T', body: 'B' }, { status: 'applied' }),
        proposal('p-rollback-setting', { type: 'set_setting', key: 'agentMaxSteps', value: 12 }),
        proposal('p-skill-create', { type: 'propose_skill', operation: 'create', skill: { name: 'seq-test', title: 'Séquence test', description: 'Description', body: 'Corps' } }),
        proposal('p-skill-update', { type: 'propose_skill', operation: 'update', skillId: 'seq-test', skill: { name: 'seq-test', title: 'Séquence test', description: 'Description 2', body: 'Corps 2' } }),
        proposal('p-skill-archive', { type: 'propose_skill', operation: 'archive', skillId: 'seq-test' }),
        proposal('p-skill-restore', { type: 'propose_skill', operation: 'restore', skillId: 'seq-test' }),
        proposal('p-cmd-create', { type: 'propose_command', operation: 'create', command: { name: 'routine-test', description: 'Routine', template: 'Faire $ARGUMENTS' } }),
        proposal('p-cmd-update', { type: 'propose_command', operation: 'update', commandId: 'routine-test', command: { name: 'routine-test', description: 'Routine 2', template: 'Faire mieux' } }),
        proposal('p-cmd-archive', { type: 'propose_command', operation: 'archive', commandId: 'routine-test' }),
        proposal('p-cmd-restore', { type: 'propose_command', operation: 'restore', commandId: 'routine-test' }),
        proposal('p-cmd-missing', { type: 'propose_command', operation: 'update' }),
        proposal('p-skill-missing', { type: 'propose_skill', operation: 'update' }),
        proposal('p-skill-bad', { type: 'propose_skill', operation: 'inconnu' }),
        proposal('p-cmd-bad', { type: 'propose_command', operation: 'inconnu' }),
        proposal('p-skill-incomplete', { type: 'propose_skill', operation: 'create', skill: { name: 'x', title: 'X' } }),
      ],
      applied: [{ id: 'origin', title: 'Origine', appliedAt: new Date().toISOString(), action: { type: 'set_setting' }, before: null, baseline: null }],
      cycles: { date: new Date().toISOString().slice(0, 10), count: 0 },
    };
    seedStore(store);
    const settings = baseSettings({ obsidianEnabled: true, evolutionMaxCyclesPerDay: 20 });
    await expect(evolution.applyProposal(dataDir, baseSettings({ evolutionEnabled: false }), 'p-step', { applySetting: appliedSpy })).rejects.toThrow(/désactivée/);
    await expect(evolution.applyProposal(dataDir, settings, 'absent', { applySetting: appliedSpy })).rejects.toThrow(/introuvable/);
    await expect(evolution.applyProposal(dataDir, settings, 'p-already', { applySetting: appliedSpy })).rejects.toThrow(/déjà été traitée/);
    const apiKeyResult = await evolution.applyProposal(dataDir, settings, 'p-bad-setting', { applySetting: appliedSpy });
    expect(apiKeyResult.outcome).toEqual({ key: 'apiKey', value: 'x' });
    const mcpResult = await evolution.applyProposal(dataDir, settings, 'p-bad-mcp', { applySetting: appliedSpy });
    expect(mcpResult.outcome).toEqual({ key: 'mcpServers', value: '[]' });
    await expect(evolution.applyProposal(dataDir, settings, 'p-step', {})).rejects.toThrow(/indisponible/);
    await expect(evolution.applyProposal(dataDir, settings, 'p-bad-action', { applySetting: appliedSpy })).rejects.toThrow(/non autorisée/);
    await expect(evolution.applyProposal(dataDir, settings, 'p-note-empty', { applySetting: appliedSpy })).rejects.toThrow(/incomplète/);
    await expect(evolution.applyProposal(dataDir, baseSettings({ obsidianEnabled: false }), 'p-note-disabled', { applySetting: appliedSpy })).rejects.toThrow(/Obsidian/);
    const remember = vi.spyOn(memory, 'rememberKnowledge').mockResolvedValueOnce({ written: false }).mockResolvedValueOnce({ written: true, path: 'C:/cerveau/note.md' });
    await expect(evolution.applyProposal(dataDir, settings, 'p-note-fail', { applySetting: appliedSpy })).rejects.toThrow(/Écriture de la note/);
    const noteResult = await evolution.applyProposal(dataDir, settings, 'p-note-ok', { applySetting: appliedSpy });
    expect(noteResult.outcome.path).toBe('C:/cerveau/note.md');
    expect(remember).toHaveBeenCalled();
    const stepResult = await evolution.applyProposal(dataDir, settings, 'p-step', { applySetting: appliedSpy });
    expect(stepResult.outcome).toEqual({ key: 'agentMaxSteps', value: 10 });
    expect(stepResult.proposal.status).toBe('applied');
    expect(appliedSpy).toHaveBeenCalledWith('agentMaxSteps', 10);
    const rollbackResult = await evolution.applyProposal(dataDir, baseSettings({ contextBudgetTokens: undefined, evolutionMaxCyclesPerDay: 20 }), 'p-rollback', { applySetting: appliedSpy });
    expect(rollbackResult.outcome).toEqual({ key: 'contextBudgetTokens', value: 8000 });
    const skillCreate = await evolution.applyProposal(dataDir, settings, 'p-skill-create', { applySetting: appliedSpy });
    expect(skillCreate.outcome.operation).toBe('create');
    expect(skillCreate.outcome.name).toBe('seq-test');
    await expect(evolution.applyProposal(dataDir, settings, 'p-skill-incomplete', { applySetting: appliedSpy })).rejects.toThrow(/incomplète/);
    await expect(evolution.applyProposal(dataDir, settings, 'p-skill-bad', { applySetting: appliedSpy })).rejects.toThrow(/non autorisée/);
    await expect(evolution.applyProposal(dataDir, settings, 'p-skill-missing', { applySetting: appliedSpy })).rejects.toThrow(/manquante/);
    await expect(evolution.applyProposal(dataDir, settings, 'p-cmd-bad', { applySetting: appliedSpy })).rejects.toThrow(/non autorisée/);
    await expect(evolution.applyProposal(dataDir, settings, 'p-cmd-missing', { applySetting: appliedSpy })).rejects.toThrow(/manquante/);

    // Deuxième passage : les opérations existantes (mise à jour, archivage, restauration).
    const saved = evolution.load(dataDir);
    expect(saved.applied.find((row: any) => row.id === 'origin').rolledBackAt).toBeTruthy();
    for (const row of saved.proposals) {
      if (['p-cmd-create', 'p-skill-create', 'p-note-fail'].includes(row.id)) row.status = 'proposed';
    }
    saved.cycles = { date: new Date().toISOString().slice(0, 10), count: 0 };
    seedStore(saved);
    await evolution.applyProposal(dataDir, settings, 'p-cmd-create', { applySetting: appliedSpy });
    const mid = evolution.load(dataDir);
    mid.proposals.find((row: any) => row.id === 'p-cmd-create').status = 'proposed';
    seedStore(mid);
    const cmdExisting = await evolution.applyProposal(dataDir, settings, 'p-cmd-create', { applySetting: appliedSpy });
    expect(cmdExisting.outcome.operation).toBe('update');
    await evolution.applyProposal(dataDir, settings, 'p-cmd-update', { applySetting: appliedSpy });
    await evolution.applyProposal(dataDir, settings, 'p-cmd-archive', { applySetting: appliedSpy });
    await evolution.applyProposal(dataDir, settings, 'p-cmd-restore', { applySetting: appliedSpy });
    await evolution.applyProposal(dataDir, settings, 'p-skill-update', { applySetting: appliedSpy });
    await evolution.applyProposal(dataDir, settings, 'p-skill-archive', { applySetting: appliedSpy });
    await evolution.applyProposal(dataDir, settings, 'p-skill-restore', { applySetting: appliedSpy });
    const skillExisting = await evolution.applyProposal(dataDir, settings, 'p-skill-create', { applySetting: appliedSpy });
    expect(['update', 'create']).toContain(skillExisting.outcome.operation);

    const rejected = evolution.rejectProposal(dataDir, 'p-reject');
    expect(rejected.proposal.status).toBe('rejected');
    expect(() => evolution.rejectProposal(dataDir, 'absent')).toThrow(/introuvable/);
    expect(() => evolution.rejectProposal(dataDir, 'p-reject')).toThrow(/déjà été traitée/);

    const limitSettings = baseSettings({ evolutionMaxCyclesPerDay: 1 });
    const limitedStore = evolution.load(dataDir);
    limitedStore.proposals.push({ id: 'p-limit', action: { type: 'write_note' }, status: 'proposed', title: 'Limite' });
    seedStore(limitedStore);
    await expect(evolution.applyProposal(dataDir, limitSettings, 'p-limit', { applySetting: appliedSpy })).rejects.toThrow(/Limite de cycles/);

    // Retraits
    const appliedStore = evolution.load(dataDir);
    const appliedEntry = appliedStore.applied.find((row: any) => row.before?.rollback?.type === 'set_setting');
    expect(appliedEntry).toBeTruthy();
    await expect(evolution.rollbackApplied(dataDir, settings, 'absent')).rejects.toThrow(/introuvable/);
    await expect(evolution.rollbackApplied(dataDir, settings, appliedEntry.id, {})).rejects.toThrow(/indisponible/);
    const rolled = await evolution.rollbackApplied(dataDir, settings, appliedEntry.id, { applySetting: appliedSpy });
    expect(rolled.applied.rolledBackAt).toBeTruthy();
    await expect(evolution.rollbackApplied(dataDir, settings, appliedEntry.id, { applySetting: appliedSpy })).rejects.toThrow(/déjà retirée/);
    const afterRoll = evolution.load(dataDir);
    const skillApplied = afterRoll.applied.find((row: any) => row.before?.rollback?.type === 'propose_skill');
    const cmdApplied = afterRoll.applied.find((row: any) => row.before?.rollback?.type === 'propose_command');
    expect(skillApplied).toBeTruthy();
    expect(cmdApplied).toBeTruthy();
    await evolution.rollbackApplied(dataDir, settings, skillApplied.id);
    await evolution.rollbackApplied(dataDir, settings, cmdApplied.id);
    afterRoll.applied.push({ id: 'no-rollback', before: {} });
    seedStore(afterRoll);
    await expect(evolution.rollbackApplied(dataDir, settings, 'no-rollback')).rejects.toThrow(/indisponible/);
  });

  it('retire manuellement une note écrite par auto-évolution', async () => {
    const settings = baseSettings();
    const saved = await memory.rememberKnowledge(settings, {
      title: 'Auto-évolution - note à retirer',
      body: 'Contenu de la note.',
      tags: ['evolution'],
    });
    expect(saved.written).toBe(true);
    expect(fs.existsSync(saved.path)).toBe(true);
    seedStore({
      proposals: [{
        id: 'p-manual-note',
        action: {
          type: 'write_note',
          title: 'Auto-évolution - note à retirer',
          body: 'Contenu de la note.',
          tags: ['evolution'],
        },
        title: 'Écrire une note',
        status: 'proposed',
        createdAt: new Date().toISOString(),
      }],
      applied: [],
      cycles: { date: new Date().toISOString().slice(0, 10), count: 0 },
    });
    await expect(memory.removeKnowledge(settings, { path: path.join(dataDir, 'hors.md') })).rejects.toThrow(/hors du cerveau/);
    await expect(memory.removeKnowledge({}, { path: saved.path })).rejects.toThrow(/cerveau/);
    const result = await evolution.applyProposal(dataDir, settings, 'p-manual-note');
    expect(result.proposal.status).toBe('applied');
    const entry = evolution.load(dataDir).applied.find((row: any) => row.id === 'p-manual-note');
    expect(entry.before.rollback.type).toBe('remove_note');
    expect(entry.before.rollback.path).toBe(saved.path);
    expect(fs.existsSync(saved.path)).toBe(true);
    const rolled = await evolution.rollbackApplied(dataDir, settings, 'p-manual-note');
    expect(rolled.applied.rolledBackAt).toBeTruthy();
    expect(fs.existsSync(saved.path)).toBe(false);
    const index = fs.readFileSync(path.join(vaultDir, '00_CORTEX_INDEX.md'), 'utf8');
    expect(index).not.toContain(`[[${path.basename(saved.path, '.md')}]]`);
  });

  it('refuse les retraits non autorisés et gère chargement, statut et fichiers corrompus', async () => {
    const settings = baseSettings({ evolutionMaxCyclesPerDay: 99 });
    expect(evolution.load(path.join(dataDir, 'vide')).proposals).toEqual([]);
    writePlain(evolution.evolutionFile(dataDir), `NEXUSSEAL1:${Buffer.from('pas du json').toString('base64')}`);
    expect(evolution.load(dataDir).applied).toEqual([]);
    const oldStore = {
      createdAt: '2025-01-01T00:00:00.000Z',
      proposals: [{ id: 'p1', status: 'proposed', title: 'Ancienne' }],
      applied: [{ id: 'a1', title: 'Ancienne', appliedAt: '2025-01-01T00:00:00.000Z', before: { rollback: { type: 'inconnu' } } }],
      cycles: { date: '2025-01-01', count: 9 },
      extra: 1,
    };
    artifacts.writeText(evolution.evolutionFile(dataDir), JSON.stringify(oldStore));
    const st = evolution.status(dataDir, settings);
    expect(st.enabled).toBe(true);
    expect(st.cyclesToday).toBe(0);
    expect(st.maxPerDay).toBe(10);
    expect(st.proposals[0].id).toBe('p1');
    expect(st.stats).toBeTruthy();
    const off = evolution.status(dataDir, baseSettings({ evolutionEnabled: false }));
    expect(off.enabled).toBe(false);
    expect(off.stats).toBe(null);
    expect(off.maxPerDay).toBe(3);
    await expect(evolution.rollbackApplied(dataDir, settings, 'a1')).rejects.toThrow(/non autorisé/);
    expect(evolution.evolutionFile(dataDir)).toContain('evolution.json');
  });
});
