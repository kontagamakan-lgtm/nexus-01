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
const audit = require('../electron/audit.cjs') as any;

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

function today(): string {
  return new Date().toISOString().slice(0, 10);
}

function baseSettings(patch: Record<string, any> = {}): any {
  return {
    evolutionEnabled: true,
    evolutionMaxCyclesPerDay: 20,
    agentMaxSteps: 8,
    contextBudgetTokens: 6000,
    providers: [{ id: 'p1' }, { id: 'p2' }],
    apiKey: '',
    obsidianEnabled: true,
    obsidianVault: vaultDir,
    brainLimitMb: 50,
    ...patch,
  };
}

function proposal(id: string, action: any, title = `Évolution ${id}`): any {
  return { id, action, title, status: 'proposed', createdAt: new Date().toISOString() };
}

function seedStore(store: { proposals?: any[]; applied?: any[] }): void {
  artifacts.writeText(
    evolution.evolutionFile(dataDir),
    JSON.stringify({
      createdAt: '2026-01-01T00:00:00.000Z',
      proposals: [],
      applied: [],
      cycles: { date: today(), count: 0 },
      ...store,
    }, null, 2),
  );
}

function writeMetrics(rows: any[]): void {
  writePlain(path.join(dataDir, 'metrics.jsonl'), jsonl(rows));
}

beforeEach(async () => {
  dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'nexus-evo-rollback-'));
  vaultDir = path.join(dataDir, 'vault');
  await artifacts.init({ dir: dataDir, encrypt: echoCrypto.encrypt, decrypt: echoCrypto.decrypt });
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

describe('auto-évolution : intégrité du retrait manuel', () => {
  it('retire un réglage, une note, une compétence et une commande, restaure l’état exact et refuse un second retrait', async () => {
    const past = new Date(Date.now() - 60_000).toISOString();
    const future = new Date(Date.now() + 60_000).toISOString();
    writeMetrics([1, 2, 3, 4].map((index) => ({
      id: `before-${index}`,
      kind: 'agent',
      ok: true,
      cost_usd: 0.01,
      tokens: 100,
      created_at: past,
    })));

    let current = baseSettings();
    const changes: Array<{ key: string; from: number; to: number }> = [];
    const applySetting = vi.fn(async (key: string, value: number) => {
      changes.push({ key, from: current[key], to: value });
      current = { ...current, [key]: value };
    });

    const unrelated = await memory.rememberKnowledge(current, {
      title: 'Note utilisateur conservée',
      body: 'Contenu utilisateur à préserver.',
      tags: ['test'],
    });
    expect(unrelated.written).toBe(true);

    const skillInput = {
      name: 'sequence-retrait',
      title: 'Séquence retrait',
      description: 'Description exacte',
      body: '# Titre\n\nCorps exact.',
    };
    const commandInput = {
      name: 'routine-retrait',
      description: 'Routine exacte',
      template: 'Faire $ARGUMENTS avec soin',
    };
    seedStore({
      proposals: [
        proposal('p-setting', { type: 'set_setting', key: 'agentMaxSteps', value: 10 }),
        proposal('p-note', {
          type: 'write_note',
          title: 'Note auto à retirer',
          body: 'Contenu de la note auto.',
          tags: ['evolution'],
        }),
        proposal('p-skill', { type: 'propose_skill', operation: 'create', skill: skillInput }),
        proposal('p-command', { type: 'propose_command', operation: 'create', command: commandInput }),
      ],
    });

    const settingResult = await evolution.applyProposal(dataDir, current, 'p-setting', { applySetting });
    const noteResult = await evolution.applyProposal(dataDir, current, 'p-note');
    const skillResult = await evolution.applyProposal(dataDir, current, 'p-skill');
    const commandResult = await evolution.applyProposal(dataDir, current, 'p-command');

    expect(settingResult.outcome).toEqual({ key: 'agentMaxSteps', value: 10 });
    expect(current.agentMaxSteps).toBe(10);
    expect(changes).toEqual([{ key: 'agentMaxSteps', from: 8, to: 10 }]);

    const notePath = noteResult.outcome.path;
    expect(fs.existsSync(notePath)).toBe(true);
    const skillId = skillResult.outcome.skillId;
    const commandId = commandResult.outcome.commandId;
    const skillApplied = skills.get(dataDir, skillId);
    const commandApplied = commands.get(dataDir, commandId);
    expect(skillApplied.status).toBe('active');
    expect(commandApplied.status).toBe('active');

    fs.appendFileSync(path.join(dataDir, 'metrics.jsonl'), jsonl([1, 2, 3, 4].map((index) => ({
      id: `after-${index}`,
      kind: 'agent',
      ok: false,
      cost_usd: 0.01,
      tokens: 100,
      created_at: future,
    }))));

    const evaluated = evolution.load(dataDir);
    const alerts = evolution.evaluateApplied(dataDir, evaluated);
    expect(alerts).toHaveLength(4);
    expect(alerts.every((row: any) => row.measurement.status === 'degraded')).toBe(true);
    expect(alerts.map((row: any) => row.id).sort()).toEqual(['p-command', 'p-note', 'p-setting', 'p-skill']);
    expect(evaluated.applied.every((row: any) => !row.rolledBackAt)).toBe(true);
    artifacts.writeText(evolution.evolutionFile(dataDir), JSON.stringify(evaluated, null, 2));

    // L'alerte ne retire rien automatiquement.
    expect(current.agentMaxSteps).toBe(10);
    expect(fs.existsSync(notePath)).toBe(true);
    expect(skills.get(dataDir, skillId).status).toBe('active');
    expect(commands.get(dataDir, commandId).status).toBe('active');
    expect(audit.verify(dataDir).ok).toBe(true);
    expect(audit.listEvents(dataDir, 200).filter((row: any) => row.type === 'evolution_applied')).toHaveLength(4);

    const rolledSetting = await evolution.rollbackApplied(dataDir, current, 'p-setting', { applySetting });
    expect(rolledSetting.outcome).toEqual({ key: 'agentMaxSteps', value: 8 });
    expect(rolledSetting.applied.rolledBackAt).toBeTruthy();
    expect(current.agentMaxSteps).toBe(8);
    expect(changes).toEqual([
      { key: 'agentMaxSteps', from: 8, to: 10 },
      { key: 'agentMaxSteps', from: 10, to: 8 },
    ]);
    const persistedSetting = evolution.load(dataDir).applied.find((row: any) => row.id === 'p-setting');
    expect(persistedSetting.rolledBackAt).toBeTruthy();
    expect(persistedSetting.rollbackOutcome).toEqual({ key: 'agentMaxSteps', value: 8 });
    expect(persistedSetting.measurement.status).toBe('degraded');

    const rolledNote = await evolution.rollbackApplied(dataDir, current, 'p-note');
    expect(rolledNote.applied.rolledBackAt).toBeTruthy();
    expect(rolledNote.outcome.removed).toBe(true);
    expect(rolledNote.outcome.path).toBe(notePath);
    expect(fs.existsSync(notePath)).toBe(false);
    const indexText = fs.readFileSync(path.join(vaultDir, '00_CORTEX_INDEX.md'), 'utf8');
    expect(indexText).not.toContain(`[[${path.basename(notePath, '.md')}]]`);
    expect(indexText).toContain(`[[${path.basename(unrelated.path, '.md')}]]`);
    expect(fs.existsSync(unrelated.path)).toBe(true);

    const rolledSkill = await evolution.rollbackApplied(dataDir, current, 'p-skill');
    expect(rolledSkill.applied.rolledBackAt).toBeTruthy();
    expect(rolledSkill.outcome).toMatchObject({ skillId, operation: 'archive' });
    const skillAfterRollback = skills.get(dataDir, skillId);
    expect(skillAfterRollback.status).toBe('archived');
    expect(skillAfterRollback.name).toBe(skillApplied.name);
    expect(skillAfterRollback.title).toBe(skillApplied.title);
    expect(skillAfterRollback.description).toBe('Description exacte');
    expect(skillAfterRollback.body).toBe(skillApplied.body);

    const rolledCommand = await evolution.rollbackApplied(dataDir, current, 'p-command');
    expect(rolledCommand.applied.rolledBackAt).toBeTruthy();
    expect(rolledCommand.outcome).toMatchObject({ commandId, operation: 'archive' });
    const commandAfterRollback = commands.get(dataDir, commandId);
    expect(commandAfterRollback.status).toBe('archived');
    expect(commandAfterRollback.name).toBe(commandApplied.name);
    expect(commandAfterRollback.description).toBe('Routine exacte');
    expect(commandAfterRollback.template).toBe(commandApplied.template);

    const afterRollbacks = evolution.load(dataDir);
    expect(afterRollbacks.applied).toHaveLength(4);
    expect(afterRollbacks.applied.every((row: any) => row.rolledBackAt)).toBe(true);
    expect(evolution.evaluateApplied(dataDir, evolution.load(dataDir))).toEqual([]);

    // Un second retrait est refusé et ne modifie plus rien.
    const snapshotStore = evolution.load(dataDir);
    const snapshotIndex = fs.readFileSync(path.join(vaultDir, '00_CORTEX_INDEX.md'), 'utf8');
    const snapshotSkill = skills.get(dataDir, skillId);
    const snapshotCommand = commands.get(dataDir, commandId);
    const rolledEventsBefore = audit.listEvents(dataDir, 200).filter((row: any) => row.type === 'evolution_rolled_back').length;
    const applyAgain = vi.fn(async () => {});
    for (const id of ['p-setting', 'p-note', 'p-skill', 'p-command']) {
      await expect(evolution.rollbackApplied(dataDir, current, id, { applySetting: applyAgain })).rejects.toThrow(/déjà retirée/);
    }
    expect(applyAgain).not.toHaveBeenCalled();
    expect(evolution.load(dataDir)).toEqual(snapshotStore);
    expect(current.agentMaxSteps).toBe(8);
    expect(fs.existsSync(notePath)).toBe(false);
    expect(fs.readFileSync(path.join(vaultDir, '00_CORTEX_INDEX.md'), 'utf8')).toBe(snapshotIndex);
    expect(skills.get(dataDir, skillId)).toEqual(snapshotSkill);
    expect(commands.get(dataDir, commandId)).toEqual(snapshotCommand);
    expect(audit.listEvents(dataDir, 200).filter((row: any) => row.type === 'evolution_rolled_back')).toHaveLength(rolledEventsBefore);

    const verification = audit.verify(dataDir);
    expect(verification.ok).toBe(true);
    expect(verification.entries).toBeGreaterThan(0);
    const events = audit.listEvents(dataDir, 200);
    expect(events.some((row: any) => row.type === 'evolution_applied')).toBe(true);
    const rolledEvents = events.filter((row: any) => row.type === 'evolution_rolled_back');
    expect(rolledEvents).toHaveLength(4);
    expect(rolledEvents.map((row: any) => row.id).sort()).toEqual(['p-command', 'p-note', 'p-setting', 'p-skill']);
    expect(new Set(rolledEvents.map((row: any) => row.actionType))).toEqual(
      new Set(['set_setting', 'remove_note', 'propose_skill', 'propose_command']),
    );
  });

  it('ne laisse pas un état à moitié modifié quand le retrait échoue', async () => {
    let current = baseSettings();
    const applySetting = async (key: string, value: number) => {
      current = { ...current, [key]: value };
    };
    seedStore({
      proposals: [proposal('p-set-fail', { type: 'set_setting', key: 'agentMaxSteps', value: 10 })],
    });
    await evolution.applyProposal(dataDir, current, 'p-set-fail', { applySetting });
    expect(current.agentMaxSteps).toBe(10);

    const beforeSettingFailure = evolution.load(dataDir);
    const failingApply = vi.fn(async () => {
      throw new Error('Refus du réglage');
    });
    await expect(
      evolution.rollbackApplied(dataDir, current, 'p-set-fail', { applySetting: failingApply }),
    ).rejects.toThrow(/Refus du réglage/);
    expect(failingApply).toHaveBeenCalledWith('agentMaxSteps', 8);
    expect(current.agentMaxSteps).toBe(10);
    expect(evolution.load(dataDir)).toEqual(beforeSettingFailure);
    expect(evolution.load(dataDir).applied.find((row: any) => row.id === 'p-set-fail').rolledBackAt).toBeUndefined();
    expect(audit.listEvents(dataDir, 200).filter((row: any) => row.type === 'evolution_rolled_back')).toEqual([]);
    expect(audit.verify(dataDir).ok).toBe(true);

    // L'échec n'a pas marqué l'évolution comme retirée : un nouvel essai réussit.
    const retryApply = vi.fn(async (key: string, value: number) => {
      current = { ...current, [key]: value };
    });
    const retried = await evolution.rollbackApplied(dataDir, current, 'p-set-fail', { applySetting: retryApply });
    expect(retried.applied.rolledBackAt).toBeTruthy();
    expect(retryApply).toHaveBeenCalledWith('agentMaxSteps', 8);
    expect(current.agentMaxSteps).toBe(8);
    expect(audit.listEvents(dataDir, 200).filter((row: any) => row.type === 'evolution_rolled_back')).toHaveLength(1);

    // Échec du retrait d'une note : la note et son lien d'index restent intacts.
    const storeAfterSetting = evolution.load(dataDir);
    storeAfterSetting.proposals.push(proposal('p-note-fail', {
      type: 'write_note',
      title: 'Note à conserver malgré l’échec',
      body: 'Contenu intact.',
      tags: ['evolution'],
    }));
    artifacts.writeText(evolution.evolutionFile(dataDir), JSON.stringify(storeAfterSetting, null, 2));
    const noteResult = await evolution.applyProposal(dataDir, current, 'p-note-fail');
    const notePath = noteResult.outcome.path;
    expect(fs.existsSync(notePath)).toBe(true);
    const noteLink = `[[${path.basename(notePath, '.md')}]]`;
    expect(fs.readFileSync(path.join(vaultDir, '00_CORTEX_INDEX.md'), 'utf8')).toContain(noteLink);

    const removeSpy = vi.spyOn(memory, 'removeKnowledge').mockRejectedValueOnce(new Error('Suppression refusée'));
    const beforeNoteFailure = evolution.load(dataDir);
    const rolledBeforeNoteFailure = audit.listEvents(dataDir, 200).filter((row: any) => row.type === 'evolution_rolled_back').length;
    await expect(evolution.rollbackApplied(dataDir, current, 'p-note-fail')).rejects.toThrow(/Suppression refusée/);
    expect(fs.existsSync(notePath)).toBe(true);
    expect(fs.readFileSync(path.join(vaultDir, '00_CORTEX_INDEX.md'), 'utf8')).toContain(noteLink);
    expect(evolution.load(dataDir)).toEqual(beforeNoteFailure);
    expect(evolution.load(dataDir).applied.find((row: any) => row.id === 'p-note-fail').rolledBackAt).toBeUndefined();
    expect(audit.listEvents(dataDir, 200).filter((row: any) => row.type === 'evolution_rolled_back')).toHaveLength(rolledBeforeNoteFailure);
    expect(audit.verify(dataDir).ok).toBe(true);

    removeSpy.mockRestore();
    const noteRolled = await evolution.rollbackApplied(dataDir, current, 'p-note-fail');
    expect(noteRolled.applied.rolledBackAt).toBeTruthy();
    expect(noteRolled.outcome.removed).toBe(true);
    expect(fs.existsSync(notePath)).toBe(false);
    expect(fs.readFileSync(path.join(vaultDir, '00_CORTEX_INDEX.md'), 'utf8')).not.toContain(noteLink);
    expect(audit.listEvents(dataDir, 200).filter((row: any) => row.type === 'evolution_rolled_back')).toHaveLength(rolledBeforeNoteFailure + 1);
    expect(audit.verify(dataDir).ok).toBe(true);
  });
});
