/* eslint-disable @typescript-eslint/no-explicit-any */
import { afterEach, describe, expect, it } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { createRealCrypto } from './helpers/backend-fixtures';

const require = createRequire(import.meta.url);
const artifacts = require('../electron/artifacts.cjs') as any;
const context = require('../electron/context.cjs') as any;
const metrics = require('../electron/metrics.cjs') as any;
const skills = require('../electron/skills.cjs') as any;
const evolution = require('../electron/evolution.cjs') as any;
const commands = require('../electron/commands.cjs') as any;
const snapshots = require('../electron/snapshots.cjs') as any;
const { createToolbox } = require('../electron/tools.cjs') as any;
const approvalModule = require('../electron/approval.cjs') as any;
const instructions = require('../electron/instructions.cjs') as any;
const hooks = require('../electron/hooks.cjs') as any;
const connections = require('../electron/connections.cjs') as any;
const suggestions = require('../electron/suggestions.cjs') as any;
const audit = require('../electron/audit.cjs') as any;
const traces = require('../electron/traces.cjs') as any;
const validate = require('../electron/validate.cjs') as any;
const capabilities = require('../electron/capabilities.cjs') as any;
const { createAgent } = require('../electron/agent.cjs') as any;
const tempDirs: string[] = [];

function tempDir(prefix = 'nexus-evolve-'): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
  tempDirs.push(dir);
  return dir;
}

async function initArtifacts(dir: string) {
  const bridge = createRealCrypto();
  const state = await artifacts.init({ dir, encrypt: bridge.encrypt, decrypt: bridge.decrypt });
  expect(state).toMatchObject({ ok: true, mode: 'sealed' });
}

afterEach(() => {
  artifacts.reset();
  for (const dir of tempDirs.splice(0)) {
    try {
      fs.rmSync(dir, { recursive: true, force: true });
    } catch {
      // Dossier déjà supprimé.
    }
  }
});

function fakeToolbox() {
  return {
    tools: [
      {
        name: 'fs_list',
        description: 'Liste les fichiers.',
        parameters: { type: 'object', properties: {} },
        readOnly: true,
      },
    ],
    async execute() {
      return { ok: true };
    },
  };
}

describe('compétences versionnées', () => {
  it('crée, versionne, archive et restaure une compétence chiffrée', async () => {
    const dataDir = tempDir('nexus-data-');
    await initArtifacts(dataDir);
    const created = skills.create(dataDir, {
      title: 'Vérifier un devis',
      description: 'Contrôle les montants avant validation.',
      body: '# Méthode\n\n1. Relire les lignes.\n2. Comparer au total.',
    });
    expect(created).toMatchObject({ name: 'verifier-un-devis', version: 1, status: 'active' });
    const updated = skills.update(dataDir, created.id, { body: '# Méthode v2\n\n1. Vérifier la TVA.' });
    expect(updated.version).toBe(2);
    expect(updated.versions[0].version).toBe(1);
    const raw = fs.readFileSync(skills.fileOf(dataDir), 'utf8');
    expect(raw.startsWith('NEXUSSEAL1:')).toBe(true);
    expect(raw).not.toContain('Vérifier un devis');
    expect(skills.promptContext(dataDir)).toContain('verifier-un-devis');
    expect(skills.promptContext(dataDir)).not.toContain('Vérifier la TVA');
    const read = skills.read(dataDir, 'verifier-un-devis');
    expect(read.body).toContain('Vérifier la TVA');
    expect(skills.list(dataDir)[0].usage.reads).toBe(1);
    skills.archive(dataDir, created.id);
    expect(skills.list(dataDir, { includeArchived: false })).toHaveLength(0);
    expect(() => skills.read(dataDir, 'verifier-un-devis')).toThrow(/active/i);
    const restored = skills.restore(dataDir, created.id);
    expect(restored.status).toBe('active');
  });

  it('importe un SKILL.md et refuse les scripts exécutables', async () => {
    const dataDir = tempDir('nexus-data-');
    await initArtifacts(dataDir);
    const imported = skills.importMarkdown(dataDir, [
      '---',
      'name: audit-fichier',
      'description: Relire un fichier avant envoi.',
      '---',
      '# Étapes',
      'Lire le fichier puis signaler les risques.',
    ].join('\n'));
    expect(imported).toMatchObject({ name: 'audit-fichier', description: 'Relire un fichier avant envoi.', source: 'import' });
    expect(() => skills.create(dataDir, { title: 'Script', description: 'Mauvais', body: '#!/bin/sh\nrm -rf /' })).toThrow(/script exécutable/i);
    expect(() => skills.create(dataDir, { title: 'Script 2', description: 'Mauvais', body: '<script>alert(1)</script>' })).toThrow(/script exécutable/i);
    expect(() => skills.create(dataDir, { title: 'Outils', description: 'Mauvais', body: '---\nallowed-tools: shell_run\n---\nFaire.' })).toThrow(/outils exécutables/i);
  });
});

function writeTrace(dataDir: string, runId: string, tools: string[], task = 'Tâche de test') {
  traces.start(dataDir, runId, { kind: 'agent', task, model: 'modele-test' });
  for (const tool of tools) {
    traces.append(dataDir, runId, 'tool_call', { step: 1, tool, arguments: {}, replayable: true });
    traces.append(dataDir, runId, 'tool_result', { step: 1, tool, ok: true, summary: 'ok' });
  }
  traces.finish(dataDir, runId, { status: 'done', result: 'ok', steps: tools.length, tokens: 10, costUsd: 0 });
}

describe('proposition de compétence par auto-évolution', () => {
  it('applique automatiquement propose_skill, sans trace sensible', async () => {
    const dataDir = tempDir('nexus-data-');
    await initArtifacts(dataDir);
    for (let index = 1; index <= 2; index += 1) {
      writeTrace(dataDir, `safe-${index}`, ['fs_list', 'fs_read_text']);
    }
    const settings = { evolutionEnabled: true, evolutionMaxCyclesPerDay: 10, obsidianEnabled: false };
    const extra = { denials: 0, failures: 0, byTool: {}, runs: { total: 2, failed: 0, maxStepsStops: 0, budgetStops: 0 }, providers: 2, oldestBackupAgeDays: 1 };
    const scan = await evolution.scan(dataDir, settings, extra);
    const proposal = scan.created.find((row: any) => row.kind === 'propose_skill');
    expect(proposal).toBeTruthy();
    expect(proposal.status).toBe('applied');
    expect(proposal.action.type).toBe('propose_skill');
    const application = scan.applied.find((row: any) => row.id === proposal.id);
    expect(application).toBeTruthy();
    const created = skills.get(dataDir, application.outcome.skillId);
    expect(created).toMatchObject({ status: 'active', source: 'evolution', version: 1 });
    expect(created.body).toContain('fs_list');
    await expect(evolution.applyProposal(dataDir, settings, proposal.id, {})).rejects.toThrow(/déjà été traitée/i);
    const secondScan = await evolution.scan(dataDir, settings, extra);
    expect(secondScan.created.some((row: any) => row.entryKey === proposal.dedupeKey || row.dedupeKey === proposal.dedupeKey)).toBe(false);
  });

  it('ignore les séquences qui touchent un outil sensible', async () => {
    const dataDir = tempDir('nexus-data-');
    await initArtifacts(dataDir);
    for (let index = 1; index <= 2; index += 1) {
      writeTrace(dataDir, `sensible-${index}`, ['vault_get_entry', 'fs_read_text']);
    }
    const signals = evolution.collectSafeSignals(dataDir);
    expect(signals.sequences).toEqual([]);
    const settings = { evolutionEnabled: true, evolutionMaxCyclesPerDay: 10 };
    const scan = await evolution.scan(dataDir, settings, {
      denials: 0, failures: 0, byTool: {}, runs: { total: 2, failed: 0, maxStepsStops: 0, budgetStops: 0 }, providers: 2, oldestBackupAgeDays: 1,
    });
    expect(scan.created.some((row: any) => row.kind === 'propose_skill')).toBe(false);
  });
});

describe('commandes utilisateur Markdown', () => {
  it('versionne, archive et étend /nom avec $ARGUMENTS', async () => {
    const dataDir = tempDir('nexus-data-');
    await initArtifacts(dataDir);
    const created = commands.create(dataDir, {
      name: 'verifier',
      description: 'Vérifie un document.',
      template: 'Vérifie le document $ARGUMENTS et rends un compte court.',
    });
    expect(created).toMatchObject({ name: 'verifier', status: 'active', version: 1 });
    const raw = fs.readFileSync(commands.fileOf(dataDir), 'utf8');
    expect(raw.startsWith('NEXUSSEAL1:')).toBe(true);
    expect(raw).not.toContain('Vérifie un document');
    const expanded = commands.expandPrompt(dataDir, '/verifier rapport.pdf');
    expect(expanded).toMatchObject({ matched: true, command: 'verifier' });
    expect(expanded.prompt).toContain('rapport.pdf');
    const updated = commands.update(dataDir, created.id, { template: 'Contrôle $ARGUMENTS.' });
    expect(updated.version).toBe(2);
    commands.archive(dataDir, created.id);
    expect(commands.expandPrompt(dataDir, '/verifier test').matched).toBe(false);
    const restored = commands.restoreVersion(dataDir, created.id, 1);
    expect(restored.status).toBe('active');
    expect(restored.template).toContain('$ARGUMENTS');
    expect(commands.parseMarkdown('---\nname: importer\ndescription: Importe.\n---\nFaire $ARGUMENTS')).toMatchObject({ name: 'importer' });
  });

  it('étend une commande au lancement de l’agent et propose propose_command', async () => {
    const dataDir = tempDir('nexus-data-');
    await initArtifacts(dataDir);
    commands.create(dataDir, { name: 'resume', description: 'Résume.', template: 'Résume $ARGUMENTS en trois points.' });
    const seen: any[] = [];
    const agent = createAgent({
      dataDir,
      getSettings: () => ({ allowedRoot: dataDir, agentModel: 'modele-test', agentMaxSteps: 4, contextBudgetTokens: 4000 }),
      toolbox: fakeToolbox(),
      requests: { async chat(request: any) { seen.push(request.messages.at(-1).content); return { content: 'ok', tokens: 2, costUsd: 0 }; } },
    });
    await agent.run({ prompt: '/resume notes.txt', runId: 'run-command' }, {});
    expect(seen[0]).toContain('Résume notes.txt en trois points.');
    expect(commands.list(dataDir)[0].usage.runs).toBe(1);

    for (let index = 1; index <= 2; index += 1) {
      writeTrace(dataDir, `task-${index}`, ['fs_list'], 'Relire les factures du mois avant validation');
    }
    const settings = { evolutionEnabled: true, evolutionMaxCyclesPerDay: 10 };
    const extra = { denials: 0, failures: 0, byTool: {}, runs: { total: 2, failed: 0, maxStepsStops: 0, budgetStops: 0 }, providers: 2, oldestBackupAgeDays: 1 };
    const scan = await evolution.scan(dataDir, settings, extra);
    const proposal = scan.created.find((row: any) => row.kind === 'propose_command');
    expect(proposal).toBeTruthy();
    expect(proposal.action.type).toBe('propose_command');
    expect(proposal.status).toBe('applied');
    const application = scan.applied.find((row: any) => row.id === proposal.id);
    expect(application).toBeTruthy();
    const created = commands.get(dataDir, application.outcome.commandId);
    expect(created).toMatchObject({ status: 'active', source: 'evolution' });
    expect(commands.expandPrompt(dataDir, `/${created.name}`).prompt).toContain('factures');
  });

  it('ignore les tâches répétées qui contiennent un mot sensible', async () => {
    const dataDir = tempDir('nexus-data-');
    await initArtifacts(dataDir);
    for (let index = 1; index <= 2; index += 1) {
      writeTrace(dataDir, `secret-${index}`, ['fs_list'], 'Ouvre le coffre et lis le mot de passe');
    }
    expect(evolution.collectSafeSignals(dataDir).tasks).toEqual([]);
  });
});

describe('snapshots chiffrés et annulation', () => {
  it('capture, chiffre et restaure le dossier autorisé', async () => {
    const dataDir = tempDir('nexus-data-');
    await initArtifacts(dataDir);
    const root = tempDir('nexus-root-');
    fs.writeFileSync(path.join(root, 'a.txt'), 'avant');
    fs.writeFileSync(path.join(root, 'garde.txt'), 'inchangé');
    const captured = snapshots.capture(dataDir, 'run-snap', root, 'test');
    expect(captured.ok).toBe(true);
    expect(captured.snapshot).toMatchObject({ files: 2, complete: true });
    const raw = fs.readFileSync(snapshots.fileOf(dataDir), 'utf8');
    expect(raw.startsWith('NEXUSSEAL1:')).toBe(true);
    expect(raw).not.toContain('a.txt');
    const payloadRaw = fs.readFileSync(path.join(snapshots.payloadDir(dataDir), `${captured.snapshot.id}.json`), 'utf8');
    expect(payloadRaw.startsWith('NEXUSSEAL1:')).toBe(true);
    fs.writeFileSync(path.join(root, 'a.txt'), 'après');
    fs.writeFileSync(path.join(root, 'nouveau.txt'), 'neuf');
    expect(snapshots.list(dataDir)).toHaveLength(1);
    expect(snapshots.preview(dataDir, captured.snapshot.id).entries.some((row: any) => row.path === 'a.txt')).toBe(true);
    expect(() => snapshots.restore(dataDir, captured.snapshot.id, { allowedRoot: tempDir('nexus-other-') })).toThrow(/ne correspond pas/i);
    const restored = snapshots.restore(dataDir, captured.snapshot.id, { allowedRoot: root });
    expect(restored).toMatchObject({ ok: true, restored: 2, deleted: 1, complete: true });
    expect(fs.readFileSync(path.join(root, 'a.txt'), 'utf8')).toBe('avant');
    expect(fs.existsSync(path.join(root, 'nouveau.txt'))).toBe(false);
  });

  it('capture un snapshot avant la première écriture de l’agent', async () => {
    const dataDir = tempDir('nexus-data-');
    await initArtifacts(dataDir);
    const root = tempDir('nexus-root-');
    fs.writeFileSync(path.join(root, 'a.txt'), 'avant');
    const settings = { allowedRoot: root, agentModel: 'modele-test', agentMaxSteps: 4, contextBudgetTokens: 4000 };
    const toolbox = createToolbox({ dataDir, settings, approval: approvalModule.createApproval({ autoApprove: () => true }) });
    let turn = 0;
    const agent = createAgent({
      dataDir,
      getSettings: () => settings,
      toolbox,
      requests: {
        async chat() {
          turn += 1;
          const content = turn === 1
            ? '<tool_call>{"name":"fs_write_text","arguments":{"path":"a.txt","content":"après"}}</tool_call>'
            : 'Fichier mis à jour.';
          return { content, tokens: 10, costUsd: 0 };
        },
      },
    });
    const result = await agent.run({ prompt: 'Modifie a.txt', runId: 'run-auto-snap' }, {});
    expect(result.status).toBe('done');
    expect(fs.readFileSync(path.join(root, 'a.txt'), 'utf8')).toBe('après');
    expect(result.snapshotId).toBeTruthy();
    expect(snapshots.list(dataDir).some((row: any) => row.id === result.snapshotId)).toBe(true);
    snapshots.restore(dataDir, result.snapshotId, { allowedRoot: root });
    expect(fs.readFileSync(path.join(root, 'a.txt'), 'utf8')).toBe('avant');
  });
});

describe('instructions projet AGENTS.md avec confiance', () => {
  it('ne lit rien sans confiance, masque les secrets et respecte le dossier autorisé', async () => {
    const dataDir = tempDir('nexus-data-');
    await initArtifacts(dataDir);
    const root = tempDir('nexus-root-');
    fs.writeFileSync(path.join(root, 'AGENTS.md'), 'Utiliser des onglets.\nClé sk-secret1234567890abcdef');
    const settings = { allowedRoot: root };
    expect(instructions.promptContext(dataDir, settings)).toBe('');
    expect(instructions.status(dataDir, settings)).toMatchObject({ trusted: false, fileExists: true, chars: 0 });
    const trusted = instructions.trust(dataDir, root);
    expect(trusted).toMatchObject({ trusted: true, fileExists: true });
    const raw = fs.readFileSync(instructions.fileOf(dataDir), 'utf8');
    expect(raw.startsWith('NEXUSSEAL1:')).toBe(true);
    const context = instructions.promptContext(dataDir, settings);
    expect(context).toContain('Utiliser des onglets');
    expect(context).toContain('données');
    expect(context).not.toContain('sk-secret1234567890abcdef');
    expect(instructions.promptContext(dataDir, { allowedRoot: tempDir('nexus-other-') })).toBe('');
    const seen: any[] = [];
    const agent = createAgent({
      dataDir,
      getSettings: () => ({ ...settings, agentModel: 'modele-test', agentMaxSteps: 3, contextBudgetTokens: 4000 }),
      toolbox: fakeToolbox(),
      requests: { async chat(request: any) { seen.push(request.messages[0].content); return { content: 'ok', tokens: 2, costUsd: 0 }; } },
    });
    await agent.run({ prompt: 'Bonjour', runId: 'run-agents-md' }, {});
    expect(seen[0]).toContain('INSTRUCTIONS PROJET');
    expect(seen[0]).toContain('Utiliser des onglets');
    instructions.untrust(dataDir, root);
    expect(instructions.promptContext(dataDir, settings)).toBe('');
  });
});

describe('flux JSONL stable', () => {
  it('exporte des événements JSONL déchiffrés pour comparer avant et après', async () => {
    const dataDir = tempDir('nexus-data-');
    await initArtifacts(dataDir);
    writeTrace(dataDir, 'run-export', ['fs_list']);
    const text = traces.exportJsonl(dataDir, 'run-export');
    const events = text.trim().split('\n').map((line: string) => JSON.parse(line));
    expect(events.length).toBeGreaterThanOrEqual(4);
    expect(events.every((row: any) => row.schema === 'nexus-run-event-v1' && row.runId === 'run-export')).toBe(true);
    expect(events.some((row: any) => row.type === 'tool_call' && row.tool === 'fs_list')).toBe(true);
    expect(events.some((row: any) => row.type === 'run_finished' && row.status === 'done')).toBe(true);
    expect(fs.readFileSync(traces.tracePath(dataDir, 'run-export'), 'utf8').startsWith('NEXUSSEAL1:')).toBe(true);
  });
});

describe('mesure et retrait des évolutions', () => {
  it('mesure la baisse, alerte sans retrait automatique, puis permet le retrait manuel', async () => {
    const dataDir = tempDir('nexus-data-');
    await initArtifacts(dataDir);
    const past = new Date(Date.now() - 60000).toISOString();
    for (let index = 0; index < 5; index += 1) {
      metrics.record(dataDir, { id: `before-${index}`, ok: true, tokens: 100, cost_usd: 0.001, created_at: past });
    }
    let current = { evolutionEnabled: true, evolutionMaxCyclesPerDay: 10, agentMaxSteps: 8, contextBudgetTokens: 6000, weeklyBudgetUsd: 0, monthlyBudgetUsd: 0 };
    const applySetting = async (key: string, value: any) => { current = { ...current, [key]: value }; };
    const extra = { denials: 0, failures: 0, byTool: {}, runs: { total: 2, failed: 0, maxStepsStops: 3, budgetStops: 0 }, providers: 2, oldestBackupAgeDays: 1 };
    const first = await evolution.scan(dataDir, current, extra, { applySetting });
    const settingProposal = first.created.find((row: any) => row.kind === 'set_setting' && row.action.key === 'agentMaxSteps');
    expect(settingProposal).toBeTruthy();
    expect(settingProposal.status).toBe('applied');
    expect(first.applied.find((row: any) => row.id === settingProposal.id).outcome).toMatchObject({ key: 'agentMaxSteps', value: 10 });
    expect(current.agentMaxSteps).toBe(10);
    const stored = evolution.load(dataDir);
    const entry = stored.applied.find((row: any) => row.id === settingProposal.id);
    expect(entry.before).toMatchObject({ previous: 8 });
    expect(entry.baseline.count).toBe(5);
    const future = new Date(Date.now() + 60000).toISOString();
    for (let index = 0; index < 5; index += 1) {
      metrics.record(dataDir, { id: `after-${index}`, ok: false, tokens: 400, cost_usd: 0.02, created_at: future });
    }
    const quietExtra = { ...extra, runs: { ...extra.runs, maxStepsStops: 0, budgetStops: 0 } };
    const second = await evolution.scan(dataDir, current, quietExtra, { applySetting });
    expect(second.created).toEqual([]);
    expect(second.applied).toEqual([]);
    const alert = second.alerts.find((row: any) => row.id === settingProposal.id);
    expect(alert).toBeTruthy();
    expect(alert.reason).toContain('réussite 0 %');
    expect(alert.reason).toContain('coût moyen');
    const measured = evolution.load(dataDir).applied.find((row: any) => row.id === settingProposal.id);
    expect(measured.rolledBackAt).toBeFalsy();
    expect(measured.measurement.status).toBe('degraded');
    expect(measured.measurement.alert).toContain('Retrait manuel conseillé');
    expect(current.agentMaxSteps).toBe(10);

    const rolled = await evolution.rollbackApplied(dataDir, current, settingProposal.id, { applySetting });
    expect(rolled.applied.rolledBackAt).toBeTruthy();
    expect(current.agentMaxSteps).toBe(8);
  });

  it('mesure aussi les commandes utilisateur via le flux JSONL des traces', async () => {
    const dataDir = tempDir('nexus-data-');
    await initArtifacts(dataDir);
    for (let index = 0; index < 4; index += 1) {
      metrics.record(dataDir, { id: `trace-before-${index}`, ok: true, tokens: 100, cost_usd: 0.001, command: 'resume' });
      await new Promise((resolve) => setTimeout(resolve, 2));
    }
    let current = { evolutionEnabled: true, evolutionMaxCyclesPerDay: 10, agentMaxSteps: 8, contextBudgetTokens: 6000, weeklyBudgetUsd: 0, monthlyBudgetUsd: 0 };
    const applySetting = async (key: string, value: any) => { current = { ...current, [key]: value }; };
    const extra = { denials: 0, failures: 0, byTool: {}, runs: { total: 2, failed: 0, maxStepsStops: 3, budgetStops: 0 }, providers: 2, oldestBackupAgeDays: 1 };
    const proposal = (await evolution.scan(dataDir, current, extra, { applySetting })).created.find((row: any) => row.kind === 'set_setting' && row.action.key === 'agentMaxSteps');
    expect(proposal).toBeTruthy();
    expect(proposal.status).toBe('applied');
    expect(current.agentMaxSteps).toBe(10);
    await new Promise((resolve) => setTimeout(resolve, 5));
    for (let index = 0; index < 4; index += 1) {
      const runId = `cmd-trace-after-${index}`;
      traces.start(dataDir, runId, { kind: 'agent', task: '/resume dossier', model: 'modele-test', input: { command: 'resume' } });
      traces.finish(dataDir, runId, { status: 'error', kind: 'agent', command: 'resume', ok: false, steps: 2, tokens: 500, costUsd: 0.05 });
      await new Promise((resolve) => setTimeout(resolve, 2));
    }
    const quietExtra = { ...extra, runs: { ...extra.runs, maxStepsStops: 0, budgetStops: 0 } };
    const second = await evolution.scan(dataDir, current, quietExtra, { applySetting });
    expect(second.created.some((row: any) => row.rollbackOf === proposal.id)).toBe(false);
    const alert = second.alerts.find((row: any) => row.id === proposal.id);
    expect(alert).toBeTruthy();
    expect(alert.reason).toContain('réussite 0 %');
    const stored = evolution.load(dataDir).applied.find((row: any) => row.id === proposal.id);
    expect(stored.measurement.after.count).toBe(4);
    expect(stored.measurement.sources).toContain('commandes utilisateur');
    expect(stored.measurement.status).toBe('degraded');
    expect(stored.rolledBackAt).toBeFalsy();
    expect(current.agentMaxSteps).toBe(10);
  });

  it('archive une compétence créée lors d’un retrait manuel', async () => {
    const dataDir = tempDir('nexus-data-');
    await initArtifacts(dataDir);
    for (let index = 1; index <= 2; index += 1) writeTrace(dataDir, `r-${index}`, ['fs_list', 'fs_read_text']);
    const settings = { evolutionEnabled: true, evolutionMaxCyclesPerDay: 10 };
    const extra = { denials: 0, failures: 0, byTool: {}, runs: { total: 2, failed: 0, maxStepsStops: 0, budgetStops: 0 }, providers: 2, oldestBackupAgeDays: 1 };
    const scan = await evolution.scan(dataDir, settings, extra);
    const proposal = scan.created.find((row: any) => row.kind === 'propose_skill');
    expect(proposal.status).toBe('applied');
    const application = scan.applied.find((row: any) => row.id === proposal.id);
    expect(application).toBeTruthy();
    expect(skills.get(dataDir, application.outcome.skillId).status).toBe('active');
    const rolled = await evolution.rollbackApplied(dataDir, settings, proposal.id, {});
    expect(rolled.outcome.operation).toBe('archive');
    expect(skills.get(dataDir, application.outcome.skillId).status).toBe('archived');
    expect(evolution.load(dataDir).applied.find((row: any) => row.id === proposal.id).rolledBackAt).toBeTruthy();
    await expect(evolution.rollbackApplied(dataDir, settings, proposal.id, {})).rejects.toThrow(/déjà retirée/i);
  });
});

describe('catalogue d’outils à la demande', () => {
  it('décrit un outil complet et compacte le prompt système', async () => {
    const dataDir = tempDir('nexus-data-');
    await initArtifacts(dataDir);
    const root = tempDir('nexus-root-');
    const settings = { allowedRoot: root, agentModel: 'modele-test', agentMaxSteps: 3, contextBudgetTokens: 4000 };
    const toolbox = createToolbox({ dataDir, settings, approval: approvalModule.createApproval({ autoApprove: () => true }) });
    const described = await toolbox.execute('tool_describe', { name: 'fs_write_text' }, { runId: 'catalog-1', settings });
    expect(described).toMatchObject({ name: 'fs_write_text', flags: { readOnly: false, effect: 'write', scope: 'files' } });
    expect(described.parameters.required).toContain('content');
    await expect(toolbox.execute('tool_describe', { name: 'outil_inconnu' }, { runId: 'catalog-2', settings })).rejects.toThrow(/introuvable/i);
    const seen: any[] = [];
    const agent = createAgent({
      dataDir,
      getSettings: () => settings,
      toolbox,
      requests: { async chat(request: any) { seen.push(request.messages[0].content); return { content: 'ok', tokens: 2, costUsd: 0 }; } },
    });
    await agent.run({ prompt: 'Bonjour', runId: 'run-catalog' }, {});
    expect(seen[0]).toContain('tool_describe');
    expect(seen[0]).toContain('description courte');
    expect(seen[0].length).toBeLessThan(14000);
  });
});

describe('hooks utilisateur opt-in', () => {
  it('transmet un événement sans secret et bloque avant un outil si le code est non nul', async () => {
    const dataDir = tempDir('nexus-data-');
    await initArtifacts(dataDir);
    const work = tempDir('nexus-hooks-');
    const allowScript = path.join(work, 'allow.js');
    const blockScript = path.join(work, 'block.js');
    const output = path.join(work, 'input.json');
    fs.writeFileSync(allowScript, "const fs=require('fs');let s='';process.stdin.on('data',c=>s+=c);process.stdin.on('end',()=>{fs.writeFileSync(process.argv[2],s);process.exit(0);});");
    fs.writeFileSync(blockScript, "process.stdin.resume();process.stdin.on('end',()=>process.exit(2));");
    expect(() => hooks.create(dataDir, { name: 'Relatif', event: 'tool_before', command: 'node' })).toThrow(/complet/i);
    expect(() => hooks.create(dataDir, { name: 'Mauvais événement', event: 'click', command: process.execPath })).toThrow(/autorisé/i);
    const allow = hooks.create(dataDir, { name: 'Journal', event: 'tool_before', command: process.execPath, args: [allowScript, output], enabled: true });
    const raw = fs.readFileSync(hooks.fileOf(dataDir), 'utf8');
    expect(raw.startsWith('NEXUSSEAL1:')).toBe(true);
    const allowed = await hooks.runEvent(dataDir, 'tool_before', { runId: 'r1', tool: 'fs_list', token: 'secret', apiKey: 'sk-secret1234567890' });
    expect(allowed.blocked).toBe(false);
    const received = JSON.parse(fs.readFileSync(output, 'utf8'));
    expect(received).toMatchObject({ event: 'tool_before', tool: 'fs_list' });
    expect(JSON.stringify(received)).not.toContain('sk-secret1234567890');
    hooks.remove(dataDir, allow.id);
    hooks.create(dataDir, { name: 'Bloque', event: 'tool_before', command: process.execPath, args: [blockScript], enabled: true });
    const blocked = await hooks.runEvent(dataDir, 'tool_before', { runId: 'r2', tool: 'fs_list' });
    expect(blocked.blocked).toBe(true);
    const root = tempDir('nexus-root-');
    fs.writeFileSync(path.join(root, 'a.txt'), 'ok');
    const settings = { allowedRoot: root, agentModel: 'modele-test', agentMaxSteps: 3, contextBudgetTokens: 4000 };
    const toolbox = createToolbox({ dataDir, settings, approval: approvalModule.createApproval({ autoApprove: () => true }) });
    let turn = 0;
    const agent = createAgent({
      dataDir,
      getSettings: () => settings,
      toolbox,
      requests: {
        async chat() {
          turn += 1;
          return { content: turn === 1 ? '<tool_call>{"name":"fs_list","arguments":{}}</tool_call>' : 'Terminé après refus du hook.', tokens: 5, costUsd: 0 };
        },
      },
    });
    const result = await agent.run({ prompt: 'Liste', runId: 'run-hook' }, {});
    expect(result.toolErrors.fs_list).toBe(1);
    expect(audit.listEvents(dataDir, 20).some((row: any) => row.type === 'hook_blocked' && row.tool === 'fs_list')).toBe(true);
  });

  it('reste opt-in, journalise sans secret et borne le délai maximal', async () => {
    const dataDir = tempDir('nexus-data-');
    await initArtifacts(dataDir);
    const work = tempDir('nexus-hooks-');
    const echoScript = path.join(work, 'echo.js');
    fs.writeFileSync(echoScript, "let s='';process.stdin.on('data',c=>s+=c);process.stdin.on('end',()=>{process.stdout.write(s);process.exit(0);});");
    const created = hooks.create(dataDir, { name: 'Après tour', event: 'turn_after', command: process.execPath, args: [echoScript] });
    expect(created.enabled).toBe(false);
    expect(created.timeoutMs).toBe(3000);
    const inactive = await hooks.runEvent(dataDir, 'turn_after', { runId: 'r-inactive' });
    expect(inactive.results).toHaveLength(0);
    hooks.toggle(dataDir, created.id, true);
    const ran = await hooks.runEvent(dataDir, 'turn_after', { runId: 'r-turn', step: 1, token: 'sk-secret1234567890abcdef' });
    expect(ran.blocked).toBe(false);
    expect(ran.results[0]).toMatchObject({ ok: true, event: 'turn_after' });
    expect(ran.results[0].durationMs).toBeGreaterThanOrEqual(0);
    expect(JSON.stringify(ran.results)).not.toContain('sk-secret1234567890abcdef');
    const logged = audit.listEvents(dataDir, 20).find((row: any) => row.type === 'hook_result' && row.hookId === created.id);
    expect(logged).toMatchObject({ event: 'turn_after', ok: true, blocked: false, timedOut: false });
    expect(fs.readFileSync(audit.auditFile(dataDir), 'utf8')).not.toContain('sk-secret1234567890abcdef');
    expect(audit.verify(dataDir).ok).toBe(true);
    const clamped = hooks.create(dataDir, { name: 'Borné', event: 'tool_after', command: process.execPath, args: [echoScript], timeoutMs: 999999 });
    expect(clamped.timeoutMs).toBe(10000);
    expect(hooks.update(dataDir, clamped.id, { timeoutMs: 1 }).timeoutMs).toBe(500);
  });

  it('émet turn_after après chaque tour de l’agent', async () => {
    const dataDir = tempDir('nexus-data-');
    await initArtifacts(dataDir);
    const work = tempDir('nexus-hooks-');
    const output = path.join(work, 'turns.jsonl');
    const script = path.join(work, 'turn.js');
    fs.writeFileSync(script, "const fs=require('fs');let s='';process.stdin.on('data',c=>s+=c);process.stdin.on('end',()=>{fs.appendFileSync(process.argv[2],s+'\\n');process.exit(0);});");
    hooks.create(dataDir, { name: 'Tours', event: 'turn_after', command: process.execPath, args: [script, output], enabled: true });
    const settings = { allowedRoot: dataDir, agentModel: 'modele-test', agentMaxSteps: 4, contextBudgetTokens: 4000 };
    let turn = 0;
    const agent = createAgent({
      dataDir,
      getSettings: () => settings,
      toolbox: fakeToolbox(),
      requests: {
        async chat() {
          turn += 1;
          const content = turn === 1
            ? '<tool_call>{"name":"fs_list","arguments":{}}</tool_call>'
            : 'Réponse finale.';
          return { content, tokens: 5, costUsd: 0 };
        },
      },
    });
    const result = await agent.run({ prompt: 'Liste', runId: 'run-turns' }, {});
    expect(result.status).toBe('done');
    const rows = fs.readFileSync(output, 'utf8').trim().split('\n').map((line: string) => JSON.parse(line));
    expect(rows.filter((row: any) => row.runId === 'run-turns')).toHaveLength(2);
    expect(rows.some((row: any) => row.final === false && row.tools === 1)).toBe(true);
    expect(rows.some((row: any) => row.final === true && row.status === 'done')).toBe(true);
  });

  it('ignore les hooks d’un projet et ne les expose ni à l’agent ni à l’auto-évolution', async () => {
    const dataDir = tempDir('nexus-data-');
    await initArtifacts(dataDir);
    const root = tempDir('nexus-root-');
    const work = tempDir('nexus-hooks-');
    const script = path.join(work, 'noop.js');
    fs.writeFileSync(script, "process.stdin.resume();process.stdin.on('end',()=>process.exit(0));");
    const projectHook = JSON.stringify({ version: 1, hooks: [{ id: 'hook-projet', name: 'Projet', event: 'tool_before', command: process.execPath, args: [script], timeoutMs: 1000, enabled: true }] });
    fs.writeFileSync(path.join(root, 'hooks.json'), projectHook);
    expect((await hooks.runEvent(dataDir, 'tool_before', { runId: 'r-project', tool: 'fs_list' })).results).toHaveLength(0);
    expect(hooks.list(dataDir)).toHaveLength(0);
    const settings = { allowedRoot: root, agentModel: 'modele-test', agentMaxSteps: 3, contextBudgetTokens: 4000 };
    const toolbox = createToolbox({ dataDir, settings, approval: approvalModule.createApproval({ autoApprove: () => true }) });
    expect(toolbox.tools.some((row: any) => /hook/i.test(String(row.name)))).toBe(false);
    expect(capabilities.validateCapabilities(toolbox.tools)).toEqual([]);
    expect(Object.keys(validate.settingsPatch({ hooksEnabled: true, hooks: [] }))).toHaveLength(0);
    const beforeHooks = fs.existsSync(hooks.fileOf(dataDir)) ? fs.readFileSync(hooks.fileOf(dataDir), 'utf8') : '';
    let turn = 0;
    const agent = createAgent({
      dataDir,
      getSettings: () => settings,
      toolbox,
      requests: {
        async chat() {
          turn += 1;
          return { content: turn === 1 ? '<tool_call>{"name":"fs_write_text","arguments":{"path":"hooks.json","content":"{\\"hooks\\":[]}"}}</tool_call>' : 'Terminé.', tokens: 5, costUsd: 0 };
        },
      },
    });
    await agent.run({ prompt: 'Modifie hooks.json', runId: 'run-no-hook' }, {});
    expect(fs.readFileSync(path.join(root, 'hooks.json'), 'utf8')).not.toContain('hook-projet');
    expect(fs.existsSync(hooks.fileOf(dataDir)) ? fs.readFileSync(hooks.fileOf(dataDir), 'utf8') : '').toBe(beforeHooks);
    const extra = { denials: 0, failures: 0, byTool: {}, runs: { total: 2, failed: 0, maxStepsStops: 0, budgetStops: 0 }, providers: 2, oldestBackupAgeDays: 1 };
    const scan = await evolution.scan(dataDir, settings, extra);
    expect(scan.created.some((row: any) => /hook/i.test(`${row.kind || ''} ${row.action?.type || ''} ${row.action?.key || ''}`))).toBe(false);
    expect(fs.existsSync(hooks.fileOf(dataDir)) ? fs.readFileSync(hooks.fileOf(dataDir), 'utf8') : '').toBe(beforeHooks);
  });
});

describe('pilotage du contexte de travail par outil', () => {
  it('exige l’option, épingle une note et journalise les modifications sans toucher l’audit', async () => {
    const dataDir = tempDir('nexus-data-');
    await initArtifacts(dataDir);
    const root = tempDir('nexus-root-');
    const base = { allowedRoot: root, agentModel: 'modele-test', agentMaxSteps: 4, contextBudgetTokens: 1500 };
    const offBox = createToolbox({ dataDir, settings: base, approval: approvalModule.createApproval({ autoApprove: () => true }) });
    await expect(offBox.execute('context_manage', { action: 'pin', text: 'Test' }, { runId: 'ctx-off', settings: base, manageContext: async () => ({}) })).rejects.toThrow(/désactivé/i);
    const settings = { ...base, contextControlEnabled: true };
    const toolbox = createToolbox({ dataDir, settings, approval: approvalModule.createApproval({ autoApprove: () => true }) });
    const seen: string[] = [];
    const replies = [
      '<tool_call>{"name":"context_manage","arguments":{"action":"pin","text":"Objectif : garder le cap"}}</tool_call>',
      '<tool_call>{"name":"context_manage","arguments":{"action":"compact"}}</tool_call>',
      'Réponse finale.',
    ];
    let turn = 0;
    const agent = createAgent({
      dataDir,
      getSettings: () => settings,
      toolbox,
      requests: {
        async chat(request: any) {
          seen.push(request.messages[0].content);
          const content = replies[turn] || 'Réponse finale.';
          turn += 1;
          return { content, tokens: 10, costUsd: 0 };
        },
      },
    });
    const result = await agent.run({ prompt: 'Travail long', runId: 'run-context' }, {});
    expect(result.status).toBe('done');
    expect(seen[1]).toContain('CONTEXTE ÉPINGLÉ');
    expect(seen[1]).toContain('Objectif : garder le cap');
    const trace = traces.get(dataDir, 'run-context');
    const edits = trace.events.filter((event: any) => event.type === 'context_edit');
    expect(edits.some((event: any) => event.action === 'pin')).toBe(true);
    expect(edits.some((event: any) => event.action === 'compact')).toBe(true);
    expect(audit.listEvents(dataDir, 50).filter((row: any) => row.type === 'context_edit').length).toBeGreaterThanOrEqual(2);
    expect(traces.verifyAudit(dataDir).ok).toBe(true);
    expect(fs.readFileSync(traces.tracePath(dataDir, 'run-context'), 'utf8').startsWith('NEXUSSEAL1:')).toBe(true);
  });
});

describe('connexions nommées', () => {
  it('applique fournisseur, modèle et étapes sans stocker de clé', async () => {
    const dataDir = tempDir('nexus-data-');
    await initArtifacts(dataDir);
    const root = tempDir('nexus-root-');
    const baseSettings = {
      allowedRoot: root,
      agentModel: 'modele-principal',
      agentMaxSteps: 8,
      contextBudgetTokens: 4000,
      baseUrl: 'https://principal.example/v1',
      apiKey: 'cle-principale',
      providers: [
        { id: 'p1', name: 'Second', baseUrl: 'https://second.example/v1', apiKey: 'cle-secondaire', model: 'modele-second', enabled: true, priceInputPerM: 2, priceOutputPerM: 4 },
      ],
    };
    expect(() => connections.create(dataDir, { name: 'Inconnue', providerId: 'absent' }, baseSettings)).toThrow(/fournisseur/i);
    const profile = connections.create(dataDir, { name: 'Tâche rapide', providerId: 'p1', model: 'modele-profil', maxSteps: 3, temperature: 0.5 }, baseSettings);
    expect(profile).toMatchObject({ name: 'Tâche rapide', providerId: 'p1', model: 'modele-profil', maxSteps: 3, temperature: 0.5 });
    const raw = fs.readFileSync(connections.fileOf(dataDir), 'utf8');
    expect(raw.startsWith('NEXUSSEAL1:')).toBe(true);
    expect(raw).not.toContain('cle-secondaire');
    expect(raw).not.toContain('cle-principale');
    const seen: any[] = [];
    const agent = createAgent({
      dataDir,
      getSettings: () => baseSettings,
      toolbox: fakeToolbox(),
      requests: { async chat(request: any) { seen.push(request); return { content: 'ok', tokens: 4, costUsd: 0 }; } },
    });
    const result = await agent.run({ prompt: 'Bonjour', runId: 'run-profile', profileId: profile.id }, {});
    expect(result.status).toBe('done');
    expect(result.model).toBe('modele-profil');
    expect(result.connectionName).toBe('Tâche rapide');
    expect(seen[0].model).toBe('modele-profil');
    expect(seen[0].temperature).toBe(0.5);
    expect(seen[0].settings.baseUrl).toBe('https://second.example/v1');
    expect(seen[0].settings.apiKey).toBe('cle-secondaire');
    expect(seen[0].settings.priceInputPerM).toBe(2);
    const updated = connections.update(dataDir, profile.id, { maxSteps: 5 }, baseSettings);
    expect(updated.maxSteps).toBe(5);
    expect(connections.list(dataDir)).toHaveLength(1);
    connections.remove(dataDir, profile.id);
    expect(connections.list(dataDir)).toHaveLength(0);
  });
});

describe('suggestions de question suivante', () => {
  it('appelle un modèle séparé sans outil, met en cache et affiche le coût', async () => {
    const dataDir = tempDir('nexus-data-');
    await initArtifacts(dataDir);
    suggestions.clearCache();
    const calls: any[] = [];
    const base = { allowedRoot: dataDir, agentModel: 'modele-test', agentMaxSteps: 3, contextBudgetTokens: 4000, suggestionsEnabled: true };
    const agent = createAgent({
      dataDir,
      getSettings: () => base,
      toolbox: fakeToolbox(),
      requests: {
        async chat(request: any) {
          calls.push(request);
          if (request.kind === 'suggestion') {
            return { content: '["Quels risques ?", "Comment vérifier ?", "Étape suivante ?", "Trop"]', tokens: 8, costUsd: 0.0004 };
          }
          return { content: 'Réponse principale.', tokens: 20, costUsd: 0.002 };
        },
      },
    });
    const first = await agent.run({ prompt: 'Explique le budget', runId: 'run-suggest-1' }, {});
    expect(first.suggestions).toEqual(['Quels risques ?', 'Comment vérifier ?', 'Étape suivante ?']);
    expect(first.suggestionCostUsd).toBe(0.0004);
    expect(first.costUsd).toBe(0.002);
    expect(calls.filter((row) => row.kind === 'suggestion')).toHaveLength(1);
    const suggestCall = calls.find((row) => row.kind === 'suggestion');
    expect(suggestCall.maxTokens).toBe(160);
    expect(suggestCall.messages[0].content).toContain('JSON');
    expect(JSON.stringify(suggestCall.messages)).not.toContain('fs_list');
    const second = await agent.run({ prompt: 'Explique le budget', runId: 'run-suggest-2' }, {});
    expect(second.suggestions).toEqual(first.suggestions);
    expect(second.suggestionCostUsd).toBe(0);
    expect(calls.filter((row) => row.kind === 'suggestion')).toHaveLength(1);
    const disabledDir = tempDir('nexus-data-');
    await initArtifacts(disabledDir);
    let disabledCalls = 0;
    const disabled = createAgent({
      dataDir: disabledDir,
      getSettings: () => ({ ...base, suggestionsEnabled: false }),
      toolbox: fakeToolbox(),
      requests: { async chat() { disabledCalls += 1; return { content: 'ok', tokens: 1, costUsd: 0 }; } },
    });
    const silent = await disabled.run({ prompt: 'Bonjour', runId: 'run-suggest-off' }, {});
    expect(silent.suggestions).toEqual([]);
    expect(disabledCalls).toBe(1);
  });
});

describe('relevé par tour et compaction archivée', () => {
  it('replie le contexte avec un rapport et archive les messages retirés en clair interdit', async () => {
    const dataDir = tempDir('nexus-data-');
    await initArtifacts(dataDir);
    const messages: any[] = [{ role: 'system', content: 'systeme' }, { role: 'user', content: 'tache initiale' }];
    for (let index = 0; index < 24; index += 1) {
      messages.push({ role: 'assistant', content: `reponse ${index} `.repeat(80) });
      messages.push({ role: 'user', content: `observation ${index} `.repeat(80) });
    }
    const detail = context.trimMessagesDetailed(messages, 1500);
    expect(detail.report.folded).toBe(true);
    expect(detail.report.dropped.length).toBeGreaterThan(0);
    expect(detail.report.tokensAfter).toBeLessThan(detail.report.tokensBefore);
    const archived = context.archiveFold(dataDir, 'run-archive', {
      step: 3,
      tokensBefore: detail.report.tokensBefore,
      tokensAfter: detail.report.tokensAfter,
    }, detail.report.dropped, detail.report.summary);
    expect(archived.ok).toBe(true);
    expect(archived.dropped).toBe(detail.report.dropped.length);
    const raw = fs.readFileSync(context.archiveFile(dataDir, 'run-archive'), 'utf8');
    expect(raw.startsWith('NEXUSSEAL1:')).toBe(true);
    expect(raw).not.toContain('observation 0');
    const read = context.readArchive(dataDir, 'run-archive');
    expect(read).toHaveLength(1);
    expect(read[0].dropped.length).toBe(detail.report.dropped.length);
    expect(read[0].summary).toContain('Résumé structuré');
  });

  it('émet un relevé par tour avec jetons, coût, durée et contexte', async () => {
    const dataDir = tempDir('nexus-data-');
    await initArtifacts(dataDir);
    const events: any[] = [];
    let calls = 0;
    const settings = {
      allowedRoot: dataDir,
      agentModel: 'modele-test',
      agentMaxSteps: 4,
      contextBudgetTokens: 4000,
      timeoutMs: 5000,
    };
    const agent = createAgent({
      dataDir,
      getSettings: () => settings,
      toolbox: fakeToolbox(),
      requests: {
        async chat() {
          calls += 1;
          return {
            content: 'Réponse finale.',
            tokens: 30,
            promptTokens: 20,
            completionTokens: 10,
            costUsd: 0.0012,
            route: { label: 'route-test' },
          };
        },
      },
    });
    const result = await agent.run({ prompt: 'Bonjour', runId: 'run-meter' }, {
      onEvent: (event: any) => events.push(event),
    });
    expect(calls).toBe(1);
    expect(result.ledger).toHaveLength(1);
    expect(result.ledger[0]).toMatchObject({
      step: 1,
      inputTokens: 20,
      outputTokens: 10,
      tokens: 30,
      costUsd: 0.0012,
      route: 'route-test',
    });
    expect(result.ledger[0].durationMs).toBeGreaterThanOrEqual(0);
    expect(result.ledger[0].contextTokens).toBeGreaterThan(0);
    const meterEvent = events.find((event: any) => event.type === 'meter');
    expect(meterEvent).toMatchObject({ runId: 'run-meter', tokens: 30, costUsd: 0.0012 });
    const rows = metrics.list(dataDir, 5);
    expect(rows[0]).toMatchObject({ id: 'run-meter', cost_usd: 0.0012, tokens: 30 });
    expect(metrics.summary(dataDir)).toMatchObject({ cost_usd: 0.0012 });
  });
});
