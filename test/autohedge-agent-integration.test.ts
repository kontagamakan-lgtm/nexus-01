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
  dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'nexus-autohedge-agent-'));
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

describe('découverte AutoHedge par l’agent', () => {
  it('découvre et lit methode-autohedge avec un modèle factice, sans import manuel', async () => {
    // Aucun import manuel : le dossier est vide avant la synchronisation du démarrage.
    expect(skills.list(dataDir)).toEqual([]);
    expect(commands.list(dataDir)).toEqual([]);
    const synced = packAuto.syncAll(dataDir);
    expect(synced.ok).toBe(true);
    expect(synced.imported.filter((row: any) => row.pack === 'autohedge')).toHaveLength(20);
    expect(skills.list(dataDir).some((row: any) => row.name === 'methode-autohedge' && row.source === 'autohedge')).toBe(true);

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
    const fakeRequests = {
      async chat(request: any) {
        calls.push(request);
        if (calls.length === 1) {
          // Le nom exact n’est pas encore connu : l’agent demande d’abord la liste.
          const preloaded = (request.messages || []).filter((message: any) =>
            message.role === 'user' && String(message.content || '').includes('[Résultat outil'),
          );
          expect(preloaded).toEqual([]);
          return {
            content: '<tool_call>{"name":"skill_list","arguments":{}}</tool_call>',
            tokens: 14,
            costUsd: 0,
          };
        }
        if (calls.length === 2) {
          const listResult = (request.messages || []).find((message: any) =>
            message.role === 'user' && String(message.content || '').includes('[Résultat outil skill_list]'),
          );
          expect(listResult).toBeTruthy();
          const listText = String(listResult?.content || '');
          expect(listText).toContain('methode-autohedge');
          expect(listText).toContain('gouvernance-et-limites-autohedge');
          expect(listText).toContain('redaction-competences-superpowers');
          return {
            content: '<tool_call>{"name":"skill_read","arguments":{"name":"methode-autohedge"}}</tool_call>',
            tokens: 18,
            costUsd: 0,
          };
        }
        const readResult = (request.messages || []).find((message: any) =>
          message.role === 'user' && String(message.content || '').includes('[Résultat outil skill_read]'),
        );
        expect(readResult).toBeTruthy();
        const readText = String(readResult?.content || '');
        expect(readText).toContain('Méthode AutoHedge pour NEXUS-01');
        expect(readText).toContain('sans aucun agent de trading autonome');
        expect(readText).toContain('Simulation uniquement');
        return {
          content: 'J’ai découvert et lu la compétence methode-autohedge. Cadre : simulation uniquement, sans trading réel ni conseil financier.',
          tokens: 24,
          costUsd: 0,
        };
      },
    };
    const agent = createAgent({ dataDir, toolbox, getSettings: () => settings, requests: fakeRequests });
    try {
      const result = await agent.run({
        prompt: 'Dans tes compétences disponibles, trouve la fiche AutoHedge sur la méthode d’analyse de marché, lis-la, puis donne son nom exact et une limite.',
        runId: 'run-autohedge-discovery',
      }, {});
      expect(result.status).toBe('done');
      expect(result.reply).toContain('methode-autohedge');
      expect(result.steps).toBe(3);
      expect(result.toolCalls).toBe(2);
      expect(calls).toHaveLength(3);
      expect(calls[0].messages[0].role).toBe('system');
      expect(calls[0].messages[0].content).toContain('skill_list');
      expect(calls[0].messages[0].content).toContain('skill_read');

      const saved = agent.getRun('run-autohedge-discovery');
      expect(saved.toolLog.map((row: any) => row.tool)).toEqual(['skill_list', 'skill_read']);
      const readMessage = saved.messages.find((message: any) =>
        message.role === 'user' && String(message.content || '').includes('[Résultat outil skill_read]'),
      );
      expect(readMessage).toBeTruthy();
      expect(readMessage.content).toContain('Méthode AutoHedge pour NEXUS-01');
      expect(readMessage.content).toContain('Chaque réponse indique la source');
      expect(readMessage.pinned).toBe(true);
      expect(skills.list(dataDir).find((row: any) => row.name === 'methode-autohedge')?.usage.reads).toBe(1);
      expect(audit.listEvents(dataDir, 500).some((event: any) => event.type === 'pack_auto_sync')).toBe(true);
      expect(audit.verify(dataDir).ok).toBe(true);
    } finally {
      toolbox.close();
    }
  });
});
