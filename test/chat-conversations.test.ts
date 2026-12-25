/* eslint-disable @typescript-eslint/no-explicit-any */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { describe, expect, it, vi } from 'vitest';
import { createRealCrypto } from './helpers/backend-fixtures';

const require = createRequire(import.meta.url);
const conversations = require('../electron/chat-conversations.cjs') as any;
const core = require('../electron/core.cjs') as any;
const store = require('../electron/store.cjs') as any;
const realCrypto = createRealCrypto();

function message(id: string, role: 'user' | 'agent', content: string, conversationId?: string) {
  return {
    id,
    role,
    content,
    created_at: `2026-12-24T10:0${id.slice(-1)}:00.000Z`,
    ...(conversationId ? { conversation_id: conversationId } : {}),
  };
}

function makeCoreStore() {
  const settings: Record<string, any> = {
    baseUrl: 'https://api.test/v1',
    apiKey: 'cle-test',
    expertMode: true,
    autoJudge: false,
    judgeModel: '',
    maxParallel: 2,
    dailyCallLimit: 0,
    dailyTokenLimit: 0,
    timeoutMs: 5000,
    scultaEnabled: false,
    scultaUnit: 'mm',
    obsidianEnabled: false,
  };
  const state: Record<string, any> = {
    chat: [message('u0', 'user', 'Ancien message principal')],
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
    updateModel: vi.fn(),
    getAgent: () => state.agent,
    updateAgent: (patch: Record<string, unknown>) => Object.assign(state.agent, patch),
    getUsage: () => state.usage,
    recordUsage: (patch: { calls?: number; tokens?: number }) => {
      state.usage.calls += patch.calls || 0;
      state.usage.tokens += patch.tokens || 0;
    },
    batch: (fn: () => void) => fn(),
    addChat: (rows: any[]) => state.chat.push(...rows),
    listChat: (limit = 200, conversationId?: string) =>
      conversations.listChat(state.chat, limit, conversationId),
    bumpModelStats: (rows: any[]) => state.stats.push(rows),
  };
}

describe('conversations de chat', () => {
  it('filtre, résume et efface les messages sans mélanger les conversations', () => {
    const rows = [
      message('u1', 'user', 'Question principale', 'main'),
      message('a1', 'agent', 'Réponse principale', 'main'),
      message('u2', 'user', 'Question secondaire', 'conv-2'),
      message('a2', 'agent', 'Réponse secondaire', 'conv-2'),
      message('u3', 'user', 'Ancien message sans identifiant'),
    ];

    expect(conversations.listChat(rows, 200, 'main').map((row: any) => row.id)).toEqual(['u1', 'a1', 'u3']);
    expect(conversations.listChat(rows, 200, 'conv-2').map((row: any) => row.id)).toEqual(['u2', 'a2']);
    expect(conversations.listChat(rows, 1, 'conv-2').map((row: any) => row.id)).toEqual(['a2']);
    expect(conversations.summarize(rows)).toEqual([
      expect.objectContaining({ id: 'main', title: 'Question principale', messageCount: 3, archived: false }),
      expect.objectContaining({ id: 'conv-2', title: 'Question secondaire', messageCount: 2, archived: false }),
    ]);
    expect(conversations.summarize(rows, ['conv-2', 'main'])).toEqual([
      expect.objectContaining({ id: 'main', archived: false }),
      expect.objectContaining({ id: 'conv-2', archived: true }),
    ]);
    expect(conversations.normalizeArchived(['conv-2', 'main', '../invalide', 'conv-2'])).toEqual(['conv-2']);

    const withoutSecondary = conversations.clearChat(rows, 'conv-2');
    expect(withoutSecondary.map((row: any) => row.id)).toEqual(['u1', 'a1', 'u3']);
    expect(conversations.clearChat(rows, 'main').map((row: any) => row.id)).toEqual(['u2', 'a2']);
    expect(conversations.clearChat(rows)).toEqual([]);
  });

  it('isole les conversations dans le stockage et conserve les résumés', async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'nexus-chat-'));
    await store.init({ dir, encrypt: realCrypto.encrypt, decrypt: realCrypto.decrypt });
    store.clearChat();
    store.addChat([
      message('u1', 'user', 'Sujet principal', 'main'),
      message('a1', 'agent', 'Réponse principale', 'main'),
      message('u2', 'user', 'Sujet secondaire', 'conv-stockage'),
    ]);

    expect(store.listChat(200, 'main').map((row: any) => row.id)).toEqual(['u1', 'a1']);
    expect(store.listChat(200, 'conv-stockage').map((row: any) => row.conversation_id)).toEqual([
      'conv-stockage',
    ]);
    expect(store.listChatConversations()).toEqual([
      expect.objectContaining({ id: 'conv-stockage', title: 'Sujet secondaire', archived: false }),
      expect.objectContaining({ id: 'main', title: 'Sujet principal', archived: false }),
    ]);

    store.archiveChat('conv-stockage');
    expect(store.listChatConversations()).toEqual([
      expect.objectContaining({ id: 'conv-stockage', archived: true }),
      expect.objectContaining({ id: 'main', archived: false }),
    ]);
    expect(store.listChat(200, 'conv-stockage')).toHaveLength(1);
    expect(() => store.archiveChat('main')).toThrow('Conversation principale non archivable.');
    expect(() => store.archiveChat('conv-inconnue')).toThrow('Conversation introuvable.');
    await store.flush();

    await store.init({ dir, encrypt: realCrypto.encrypt, decrypt: realCrypto.decrypt });
    expect(store.listChatConversations()).toEqual([
      expect.objectContaining({ id: 'conv-stockage', archived: true }),
      expect.objectContaining({ id: 'main', archived: false }),
    ]);

    store.unarchiveChat('conv-stockage');
    expect(store.listChatConversations()).toEqual([
      expect.objectContaining({ id: 'conv-stockage', archived: false }),
      expect.objectContaining({ id: 'main', archived: false }),
    ]);

    store.archiveChat('conv-stockage');
    store.clearChat('conv-stockage');
    expect(store.listChat(200, 'conv-stockage')).toEqual([]);
    expect(store.listChat(200, 'main')).toHaveLength(2);
    expect(store.listChatConversations().some((row: any) => row.id === 'conv-stockage')).toBe(false);
    await store.flush();
    fs.rmSync(dir, { recursive: true, force: true });
  });

  it('transmet l’identifiant de conversation au noyau et borne son historique', async () => {
    const localStore = makeCoreStore();
    const calls: any[] = [];
    const requests = {
      chat: vi.fn(async (request: any) => {
        calls.push(request);
        return { content: 'Réponse du second chat', tokens: 2, latency_ms: 10 };
      }),
    };

    const result = await core.runChat(
      localStore,
      { message: 'Bonjour second chat', conversationId: 'conv-noyau' },
      { requests },
    );

    expect(result.userMsg.conversation_id).toBe('conv-noyau');
    expect(result.agentMsg.conversation_id).toBe('conv-noyau');
    expect(localStore.state.chat.filter((row: any) => row.conversation_id === 'conv-noyau')).toHaveLength(2);
    expect(calls[0].messages.map((row: any) => row.content).join('\n')).toContain('Bonjour second chat');
    expect(calls[0].messages.map((row: any) => row.content).join('\n')).not.toContain('Ancien message principal');

    await expect(
      core.runChat(localStore, { message: 'Test', conversationId: '../invalide' }, { requests }),
    ).rejects.toMatchObject({ code: 'INVALID_INPUT' });
  });
});
