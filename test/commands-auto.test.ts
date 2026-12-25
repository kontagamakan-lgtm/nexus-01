/* eslint-disable @typescript-eslint/no-explicit-any */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createRealCrypto } from './helpers/backend-fixtures';

const require = createRequire(import.meta.url);
const artifacts = require('../electron/artifacts.cjs') as any;
const commands = require('../electron/commands.cjs') as any;
const { createAgent } = require('../electron/agent.cjs') as any;

const ROOT = path.resolve(__dirname, '..');
const DESIGN_COMMAND = fs.readFileSync(path.join(ROOT, 'packs', 'design-dna', 'commands', 'design-dna.md'), 'utf8');

let dataDir = '';

beforeEach(async () => {
  dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'nexus-commands-auto-'));
  const bridge = createRealCrypto();
  const state = await artifacts.init({ dir: dataDir, encrypt: bridge.encrypt, decrypt: bridge.decrypt });
  expect(state).toMatchObject({ ok: true, mode: 'sealed' });
});

afterEach(() => {
  artifacts.reset();
  try {
    fs.rmSync(dataDir, { recursive: true, force: true });
  } catch {
    // Dossier déjà supprimé.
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
    execute: async () => ({ files: [] }),
  };
}

function agentFor(calls: any[]) {
  return createAgent({
    dataDir,
    getSettings: () => ({
      allowedRoot: dataDir,
      agentModel: 'modele-test',
      agentMaxSteps: 2,
      contextBudgetTokens: 8000,
    }),
    toolbox: fakeToolbox(),
    requests: {
      async chat(request: any) {
        calls.push(request);
        return { content: 'Réponse finale.', tokens: 3, costUsd: 0 };
      },
    },
  });
}

describe('commandes automatiques de l’agent', () => {
  it('classe les commandes actives par mots de la demande et masque les archives', () => {
    commands.importMarkdown(dataDir, DESIGN_COMMAND, { source: 'design-dna' });
    commands.create(dataDir, {
      name: 'resume',
      description: 'Résume un texte en trois points.',
      template: 'Résume $ARGUMENTS en trois points.',
    });
    const archived = commands.create(dataDir, {
      name: 'ancienne',
      description: 'Ancienne procédure archivée.',
      template: 'Ancien texte.',
    });
    commands.archive(dataDir, archived.id);

    const context = commands.promptContext(dataDir, 'Peux-tu analyser cette affiche et proposer un cadrage graphique ?', 6000);
    expect(context).toContain('COMMANDES AUTOMATIQUES');
    expect(context).toContain('utilisables sans taper /nom');
    expect(context).toContain('applique sa procédure automatiquement');
    expect(context).toContain('ne donne aucun droit');
    expect(context).toContain('### /design-dna');
    expect(context).toContain('### /resume');
    expect(context).not.toContain('/ancienne');
    expect(context).not.toContain('Ancienne procédure archivée');
    expect(context).not.toContain('{{prompt}}');
    expect(context).toContain('Prépare un cadrage court');
    expect(context).toContain('affiche, visuel, image');
    expect(context).toContain('la demande actuelle de l’utilisateur');
    expect(context.indexOf('### /design-dna')).toBeLessThan(context.indexOf('### /resume'));

    const info = commands.promptContextInfo(dataDir, 'Peux-tu analyser cette affiche et proposer un cadrage graphique ?', 6000);
    expect(info.text).toBe(context);
    expect(info.auto.map((row: any) => row.name)).toEqual(['design-dna']);
    expect(info.auto[0].description.length).toBeGreaterThan(10);
  });

  it('borne le contexte et garde toutes les commandes en liste courte si les procédures sont trop longues', () => {
    for (const index of [1, 2, 3]) {
      commands.create(dataDir, {
        name: `longue-${index}`,
        description: `Description longue commande ${index}`,
        template: `Procédure très longue ${index} `.repeat(120),
      });
    }
    const context = commands.promptContext(dataDir, '', 1400);
    expect(context.length).toBeLessThanOrEqual(1400);
    expect(context).toContain('COMMANDES AUTOMATIQUES');
    expect(context).toContain('- /longue-1 : Description longue commande 1');
    expect(context).toContain('- /longue-2 : Description longue commande 2');
    expect(context).toContain('- /longue-3 : Description longue commande 3');
    expect(context).not.toContain('Procédure :');
    expect(commands.promptContext(dataDir, '', 1).length).toBeLessThanOrEqual(600);
    expect(commands.promptContextInfo(dataDir, '', 1400).auto).toEqual([]);
  });

  it('remplace {{prompt}} et $ARGUMENTS dans les commandes explicites', () => {
    commands.importMarkdown(dataDir, DESIGN_COMMAND, { source: 'design-dna' });
    expect(commands.renderTemplate('Faire {{prompt}} puis $ARGUMENTS', 'test')).toBe('Faire test puis test');
    const expanded = commands.expandPrompt(dataDir, '/design-dna analyse cette affiche');
    expect(expanded.matched).toBe(true);
    expect(expanded.command).toBe('design-dna');
    expect(expanded.prompt).toContain('analyse cette affiche');
    expect(expanded.prompt).not.toContain('{{prompt}}');
    expect(expanded.prompt).not.toContain('$ARGUMENTS');
    expect(expanded.prompt).toContain('Prépare un cadrage court');
    expect(commands.list(dataDir).find((row: any) => row.name === 'design-dna').usage.runs).toBe(1);
    const noArgs = commands.expandPrompt(dataDir, '/design-dna');
    expect(noArgs.matched).toBe(true);
    expect(noArgs.prompt).not.toContain('{{prompt}}');
  });

  it('donne les commandes automatiques au prompt système de l’agent sans les taper', async () => {
    commands.importMarkdown(dataDir, DESIGN_COMMAND, { source: 'design-dna' });
    const calls: any[] = [];
    const events: any[] = [];
    const agent = agentFor(calls);
    const result = await agent.run({
      prompt: 'Analyse cette affiche et dis-moi ce qu’il faut vérifier avant de la refaire.',
      runId: 'run-command-auto',
    }, { onEvent: (event: any) => events.push(event) });
    expect(result.status).toBe('done');
    expect(result.autoCommands.map((row: any) => row.name)).toEqual(['design-dna']);
    expect(events.find((event) => event.type === 'status' && event.status === 'running')?.autoCommands)
      .toMatchObject([{ name: 'design-dna' }]);
    expect(agent.getRun('run-command-auto').autoCommands).toMatchObject([{ name: 'design-dna' }]);
    expect(agent.listRuns()[0].autoCommands).toMatchObject([{ name: 'design-dna' }]);
    expect(calls).toHaveLength(1);
    expect(calls[0].messages[0].role).toBe('system');
    const system = calls[0].messages[0].content;
    expect(system).toContain('COMMANDES AUTOMATIQUES');
    expect(system).toContain('applique sa procédure automatiquement');
    expect(system).toContain('### /design-dna');
    expect(system).toContain('affiche, visuel, image');
    expect(system).toContain('Prépare un cadrage court');
    expect(system).not.toContain('{{prompt}}');
    expect(system.length).toBeLessThan(14000);
    const userMessage = calls[0].messages.find((message: any) => message.role === 'user');
    expect(userMessage.content).toContain('Analyse cette affiche');
    expect(userMessage.content).not.toContain('COMMANDES AUTOMATIQUES');
    expect(userMessage.content).not.toContain('Prépare un cadrage court');
    expect(commands.list(dataDir).find((row: any) => row.name === 'design-dna').usage.runs).toBe(0);
  });

  it('conserve la commande explicite /design-dna et remplit son modèle', async () => {
    commands.importMarkdown(dataDir, DESIGN_COMMAND, { source: 'design-dna' });
    const calls: any[] = [];
    const agent = agentFor(calls);
    const result = await agent.run({ prompt: '/design-dna analyse mon affiche', runId: 'run-command-manual' }, {});
    expect(result.status).toBe('done');
    expect(result.autoCommands).toEqual([]);
    const userMessage = calls[0].messages.find((message: any) => message.role === 'user');
    expect(userMessage.content).toContain('Prépare un cadrage court');
    expect(userMessage.content).toContain('analyse mon affiche');
    expect(userMessage.content).not.toContain('{{prompt}}');
    expect(calls[0].messages[0].content).toContain('COMMANDES AUTOMATIQUES');
    expect(commands.list(dataDir).find((row: any) => row.name === 'design-dna').usage.runs).toBe(1);
  });
});
