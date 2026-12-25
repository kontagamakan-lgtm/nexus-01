/* eslint-disable @typescript-eslint/no-explicit-any */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createRealCrypto } from './helpers/backend-fixtures';

const require = createRequire(import.meta.url);
const artifacts = require('../electron/artifacts.cjs') as any;
const skills = require('../electron/skills.cjs') as any;
const commands = require('../electron/commands.cjs') as any;
const audit = require('../electron/audit.cjs') as any;
const packAuto = require('../electron/pack-auto.cjs') as any;
const { createToolbox } = require('../electron/tools.cjs') as any;
const { createAgent } = require('../electron/agent.cjs') as any;

let dataDir = '';

beforeEach(async () => {
  dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'nexus-vibe-trading-agent-'));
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

describe('découverte Vibe-Trading par l’agent', () => {
  it('découvre et lit methode-vibe-trading via skill_list puis skill_read, sans import manuel ni préchargement', async () => {
    // Aucun import manuel : le dossier est vide avant la synchronisation du démarrage.
    expect(skills.list(dataDir)).toEqual([]);
    expect(commands.list(dataDir)).toEqual([]);
    const synced = packAuto.syncAll(dataDir);
    expect(synced.ok).toBe(true);
    expect(synced.imported.filter((row: any) => row.pack === 'vibe-trading')).toHaveLength(31);
    const importedSkill = skills.list(dataDir).find((row: any) => row.name === 'methode-vibe-trading');
    expect(importedSkill).toMatchObject({ name: 'methode-vibe-trading', source: 'vibe-trading' });
    expect(importedSkill?.usage?.reads ?? 0).toBe(0);

    const settings = {
      allowedRoot: dataDir,
      agentModel: 'modele-factice',
      agentMaxSteps: 6,
      contextBudgetTokens: 12000,
      timeoutMs: 5000,
      webEnabled: false,
      browserEnabled: false,
      shellEnabled: false,
      scultaEnabled: false,
      obsidianEnabled: false,
      evolutionEnabled: false,
      providers: [],
      mcpServers: '[]',
    };
    const toolbox = createToolbox({ dataDir, settings });
    const calls: any[] = [];
    const bodyMarker = 'Méthode Vibe-Trading pour NEXUS-01';
    const fakeRequests = {
      async chat(request: any) {
        calls.push(request);
        const messages = request.messages || [];
        const joined = messages.map((message: any) => String(message.content || '')).join('\n');
        if (calls.length === 1) {
          // La compétence n’est pas préchargée : ni sa fiche ni aucun résultat d’outil ne sont dans le prompt.
          const toolResults = messages.filter((message: any) =>
            message.role === 'user' && String(message.content || '').includes('[Résultat outil'),
          );
          expect(toolResults).toEqual([]);
          expect(messages.some((message: any) => message.pinned === true)).toBe(false);
          expect(joined).not.toContain(bodyMarker);
          expect(joined).not.toContain('Question avant réponse');
          expect(joined).not.toContain('Ne jamais passer, router, annuler ou modifier un ordre réel.');
          expect(messages[0].role).toBe('system');
          expect(messages[0].content).toContain('skill_list');
          expect(messages[0].content).toContain('skill_read');
          // Le catalogue des compétences chargé dans le prompt système ne contient pas cette fiche.
          expect(messages[0].content).not.toContain('- methode-vibe-trading :');
          return {
            content: '<tool_call>{"name":"skill_list","arguments":{}}</tool_call>',
            tokens: 14,
            costUsd: 0,
          };
        }
        if (calls.length === 2) {
          const listResult = messages.find((message: any) =>
            message.role === 'user' && String(message.content || '').includes('[Résultat outil skill_list]'),
          );
          expect(listResult).toBeTruthy();
          const listText = String(listResult?.content || '');
          expect(listText).toContain('methode-vibe-trading');
          // La liste seule ne doit pas avoir déjà injecté le corps de la fiche.
          expect(joined).not.toContain(bodyMarker);
          expect(joined).not.toContain('Question avant réponse');
          return {
            content: '<tool_call>{"name":"skill_read","arguments":{"name":"methode-vibe-trading"}}</tool_call>',
            tokens: 18,
            costUsd: 0,
          };
        }
        const readResult = messages.find((message: any) =>
          message.role === 'user' && String(message.content || '').includes('[Résultat outil skill_read]'),
        );
        expect(readResult).toBeTruthy();
        const readText = String(readResult?.content || '');
        expect(readText).toContain(bodyMarker);
        expect(readText).toContain('Simulation uniquement');
        expect(readText).toContain('Question avant réponse');
        expect(readText).toContain('Preuves datées');
        return {
          content: 'J’ai découvert et lu la compétence methode-vibe-trading. Limite : simulation uniquement, sans courtier réel ni conseil financier.',
          tokens: 24,
          costUsd: 0,
        };
      },
    };
    const agent = createAgent({ dataDir, toolbox, getSettings: () => settings, requests: fakeRequests });
    try {
      const result = await agent.run({
        prompt: 'Dans tes compétences disponibles, trouve la fiche Vibe-Trading sur les marchés financiers, lis-la, puis donne son nom exact et une limite.',
        runId: 'run-vibe-trading-discovery',
      }, {});
      expect(result.status).toBe('done');
      expect(result.reply).toContain('methode-vibe-trading');
      expect(result.steps).toBe(3);
      expect(result.toolCalls).toBe(2);
      expect(calls).toHaveLength(3);

      const saved = agent.getRun('run-vibe-trading-discovery');
      expect(saved.toolLog.map((row: any) => row.tool)).toEqual(['skill_list', 'skill_read']);
      const readMessage = saved.messages.find((message: any) =>
        message.role === 'user' && String(message.content || '').includes('[Résultat outil skill_read]'),
      );
      expect(readMessage).toBeTruthy();
      expect(readMessage.content).toContain(bodyMarker);
      expect(readMessage.content).toContain('Preuves datées');
      expect(readMessage.pinned).toBe(true);
      expect(skills.list(dataDir).find((row: any) => row.name === 'methode-vibe-trading')?.usage.reads).toBe(1);
      expect(audit.listEvents(dataDir, 500).some((event: any) => event.type === 'pack_auto_sync')).toBe(true);
      expect(audit.verify(dataDir).ok).toBe(true);
    } finally {
      toolbox.close();
    }
  });
});
