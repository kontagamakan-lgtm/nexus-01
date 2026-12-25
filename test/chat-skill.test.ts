/* eslint-disable @typescript-eslint/no-explicit-any */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createRealCrypto } from './helpers/backend-fixtures';

const require = createRequire(import.meta.url);
const core = require('../electron/core.cjs') as any;
const artifacts = require('../electron/artifacts.cjs') as any;
const skills = require('../electron/skills.cjs') as any;

let dataDir = '';

beforeEach(async () => {
  dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'nexus-chat-skill-'));
  const bridge = createRealCrypto();
  const state = await artifacts.init({
    dir: dataDir,
    encrypt: bridge.encrypt,
    decrypt: bridge.decrypt,
  });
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

function makeStore() {
  const settings: Record<string, unknown> = {
    baseUrl: 'https://api.test/v1',
    apiKey: 'cle-test',
    expertMode: true,
    autoJudge: false,
    judgeModel: '',
    maxParallel: 1,
    dailyCallLimit: 0,
    dailyTokenLimit: 0,
    timeoutMs: 5000,
    scultaEnabled: false,
    scultaUnit: 'mm',
    obsidianEnabled: false,
  };
  const state: Record<string, any> = {
    chat: [] as any[],
    usage: { calls: 0, tokens: 0 },
    models: [
      {
        id: 'm1',
        name: 'Alpha',
        api_model: 'api-1',
        provider: 'Test',
        color: '#fff',
        status: 'active',
        avg_score: 0.5,
        weight: 1,
        temperature: 0.4,
        tasks_completed: 0,
      },
    ],
    agent: { generation: 1, fitness: 50, tasks_processed: 0 },
    stats: [] as any[],
  };
  return {
    state,
    getSettings: () => settings,
    listModels: () => state.models,
    getModel: (id: string) => state.models.find((row: any) => row.id === id) || null,
    getAgent: () => state.agent,
    updateAgent: (patch: Record<string, unknown>) => Object.assign(state.agent, patch),
    getUsage: () => state.usage,
    recordUsage: (patch: { calls?: number; tokens?: number }) => {
      state.usage.calls += patch.calls || 0;
      state.usage.tokens += patch.tokens || 0;
    },
    batch: (fn: () => void) => fn(),
    addChat: (rows: any[]) => state.chat.push(...rows),
    listChat: () => state.chat,
    bumpModelStats: (rows: any[]) => state.stats.push(rows),
  };
}

describe('compétence choisie manuellement dans le chat', () => {
  it('injecte la procédure active dans le prompt système et garde la trace sur le message', async () => {
    const skill = skills.create(dataDir, {
      name: 'audit-securite',
      title: 'Audit de sécurité',
      description: 'Vérifie les entrées avant de conclure.',
      body: '1. Lister les entrées.\n2. Vérifier chaque cas limite.\n3. Conclure avec les preuves.',
    });
    const store = makeStore();
    const calls: any[] = [];
    const requests = {
      chat: async (request: any) => {
        calls.push(request);
        return { content: 'Réponse auditée.', tokens: 4, latency_ms: 3 };
      },
    };

    const result = await core.runChat(
      store,
      { message: 'Audite cette fonction', skillId: skill.id, runId: 'chat-skill-1' },
      { requests, dataDir },
    );

    expect(calls).toHaveLength(1);
    expect(calls[0].messages[0].role).toBe('system');
    const system = calls[0].messages[0].content;
    expect(system).toContain('COMPÉTENCE CHOISIE MANUELLEMENT : Audit de sécurité (audit-securite)');
    expect(system).toContain('Vérifie les entrées avant de conclure.');
    expect(system).toContain('1. Lister les entrées.');
    expect(system).toContain('ne donne aucun droit supplémentaire');
    expect(result.userMsg).toMatchObject({
      skill_name: 'audit-securite',
      skill_title: 'Audit de sécurité',
    });
    expect(store.state.chat[0]).toMatchObject({
      role: 'user',
      skill_name: 'audit-securite',
    });
    expect(store.state.chat[1].role).toBe('agent');
  });

  it('refuse une compétence archivée, absente ou sans dossier de données avant tout appel', async () => {
    const archived = skills.create(dataDir, {
      name: 'ancienne-methode',
      title: 'Ancienne méthode',
      description: 'Procédure retirée.',
      body: 'Ancienne procédure.',
    });
    skills.archive(dataDir, archived.id);
    const active = skills.create(dataDir, {
      name: 'methode-active',
      title: 'Méthode active',
      description: 'Procédure disponible.',
      body: 'Procédure active.',
    });
    const requests = { chat: vi.fn(async () => ({ content: 'ok', tokens: 1, latency_ms: 1 })) };

    await expect(
      core.runChat(
        makeStore(),
        { message: 'Bonjour', skillId: archived.id },
        { requests, dataDir },
      ),
    ).rejects.toMatchObject({ code: 'INVALID_INPUT' });
    await expect(
      core.runChat(
        makeStore(),
        { message: 'Bonjour', skillId: 'inconnue' },
        { requests, dataDir },
      ),
    ).rejects.toMatchObject({ code: 'INVALID_INPUT' });
    await expect(
      core.runChat(
        makeStore(),
        { message: 'Bonjour', skillId: active.id },
        { requests },
      ),
    ).rejects.toMatchObject({ code: 'INVALID_INPUT' });
    expect(requests.chat).not.toHaveBeenCalled();
  });

  it('laisse le chat inchangé sans compétence choisie', async () => {
    skills.create(dataDir, {
      name: 'methode-disponible',
      title: 'Méthode disponible',
      description: 'Ne doit pas être injectée automatiquement.',
      body: 'Procédure non choisie.',
    });
    const store = makeStore();
    const calls: any[] = [];
    const requests = {
      chat: async (request: any) => {
        calls.push(request);
        return { content: 'Réponse normale.', tokens: 3, latency_ms: 2 };
      },
    };

    const result = await core.runChat(store, { message: 'Bonjour' }, { requests, dataDir });

    const system = calls[0].messages[0].content;
    expect(system).not.toContain('COMPÉTENCE CHOISIE MANUELLEMENT');
    expect(system).not.toContain('Procédure non choisie.');
    expect(result.userMsg.skill_name).toBeUndefined();
    expect(store.state.chat[0].skill_name).toBeUndefined();
  });
});
