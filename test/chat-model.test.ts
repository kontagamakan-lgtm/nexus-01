/* eslint-disable @typescript-eslint/no-explicit-any */
import { createRequire } from 'node:module';
import { describe, expect, it, vi } from 'vitest';

const require = createRequire(import.meta.url);
const core = require('../electron/core.cjs') as any;

function model(id: string, name: string, apiModel: string, status = 'active') {
  return {
    id,
    name,
    api_model: apiModel,
    provider: 'Test',
    color: '#fff',
    status,
    avg_score: 0.5,
    weight: 1,
    temperature: 0.4,
    tasks_completed: 0,
  };
}

function makeStore(models: any[], settingsPatch: Record<string, unknown> = {}) {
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
    ...settingsPatch,
  };
  const state: Record<string, any> = {
    chat: [] as any[],
    usage: { calls: 0, tokens: 0 },
    models,
    agent: { generation: 1, fitness: 50, tasks_processed: 0 },
    stats: [] as any[],
  };
  return {
    state,
    getSettings: () => settings,
    listModels: () => state.models,
    getModel: (id: string) => state.models.find((row: any) => row.id === id) || null,
    updateModel: vi.fn((id: string, patch: Record<string, unknown>) => {
      const row = state.models.find((item: any) => item.id === id);
      if (row) Object.assign(row, patch);
      return row || null;
    }),
    getAgent: () => state.agent,
    updateAgent: (patch: Record<string, unknown>) => Object.assign(state.agent, patch),
    getUsage: () => state.usage,
    recordUsage: (patch: { calls?: number; tokens?: number }) => {
      state.usage.calls += patch.calls || 0;
      state.usage.tokens += patch.tokens || 0;
    },
    batch: (fn: () => void) => fn(),
    addChat: (rows: any[]) => state.chat.push(...rows),
    listChat: (limit = 200) => state.chat.slice(-limit),
    bumpModelStats: (rows: any[]) => state.stats.push(rows),
  };
}

describe('modèle choisi manuellement dans le chat', () => {
  it('garde la sélection automatique actuelle quand aucun modèle n’est imposé', async () => {
    const store = makeStore([model('m1', 'Alpha', 'api-1'), model('m2', 'Beta', 'api-2')], {
      maxParallel: 2,
    });
    const calls: any[] = [];
    const requests = {
      chat: vi.fn(async (request: any) => {
        calls.push(request);
        return { content: `Réponse ${request.model}`, tokens: 2, latency_ms: 10 };
      }),
    };

    const result = await core.runChat(store, { message: 'Bonjour' }, { requests });

    expect(calls.map((call) => call.model)).toEqual(['api-1', 'api-2']);
    expect(calls.every((call) => call.kind === 'orchestration')).toBe(true);
    expect(result.userMsg.model_id).toBeUndefined();
    expect(result.userMsg.model_name).toBeUndefined();
    expect(result.agentMsg.scores).toHaveLength(2);
  });

  it('envoie le message au seul modèle choisi, sans juge ni appel supplémentaire', async () => {
    const store = makeStore([model('m1', 'Alpha', 'api-1'), model('m2', 'Beta', 'api-2')], {
      autoJudge: true,
      judgeModel: 'm1',
      maxParallel: 2,
      dailyCallLimit: 1,
    });
    const calls: any[] = [];
    const requests = {
      chat: vi.fn(async (request: any) => {
        calls.push(request);
        return { content: 'Réponse de Beta', tokens: 3, latency_ms: 12 };
      }),
    };

    const result = await core.runChat(store, { message: 'Bonjour', modelId: 'm2' }, { requests });

    expect(calls).toHaveLength(1);
    expect(calls[0].model).toBe('api-2');
    expect(calls[0].kind).toBe('orchestration');
    expect(result.userMsg).toMatchObject({ model_id: 'm2', model_name: 'Beta' });
    expect(result.agentMsg.scores).toHaveLength(1);
    expect(result.agentMsg.scores[0]).toMatchObject({ model_id: 'm2', name: 'Beta', chosen: true });
    expect(result.agentMsg.judge_model).toBe('');
  });

  it('garde le mode automatique sur les seuls modèles actifs', async () => {
    const store = makeStore(
      [
        model('m1', 'Alpha', 'api-1'),
        model('m2', 'Beta', 'api-2', 'inactive'),
        model('m3', 'Gamma', 'api-3'),
      ],
      { maxParallel: 3 },
    );
    const calls: any[] = [];
    const requests = {
      chat: vi.fn(async (request: any) => {
        calls.push(request);
        return { content: 'Réponse', tokens: 2, latency_ms: 10 };
      }),
    };

    const result = await core.runChat(store, { message: 'Bonjour' }, { requests });

    expect(calls.map((call) => call.model)).toEqual(['api-1', 'api-3']);
    expect(result.agentMsg.scores.map((row: any) => row.model_id)).toEqual(['m1', 'm3']);
    expect(store.state.models.find((row: any) => row.id === 'm2').status).toBe('inactive');
    expect(store.updateModel).not.toHaveBeenCalled();
  });

  it('accepte un modèle inactif choisi pour un seul message sans l’activer', async () => {
    const store = makeStore(
      [
        model('m1', 'Alpha', 'api-1'),
        model('m2', 'Beta', 'api-2', 'inactive'),
      ],
      { autoJudge: true, judgeModel: 'm1', maxParallel: 2, dailyCallLimit: 1 },
    );
    const calls: any[] = [];
    const requests = {
      chat: vi.fn(async (request: any) => {
        calls.push(request);
        return { content: 'Réponse de Beta', tokens: 3, latency_ms: 12 };
      }),
    };

    const result = await core.runChat(
      store,
      { message: 'Bonjour', modelId: 'm2', comparison3d: true },
      { requests },
    );

    expect(calls).toHaveLength(1);
    expect(calls[0].model).toBe('api-2');
    expect(calls[0].kind).toBe('orchestration');
    expect(result.userMsg).toMatchObject({ model_id: 'm2', model_name: 'Beta' });
    expect(result.agentMsg.scores).toHaveLength(1);
    expect(result.agentMsg.scores[0]).toMatchObject({ model_id: 'm2', chosen: true });
    expect(result.agentMsg.judge_model).toBe('');
    expect(result.agentMsg.comparison_mode).toBeUndefined();
    expect(store.state.models.find((row: any) => row.id === 'm2').status).toBe('inactive');
    expect(store.updateModel).not.toHaveBeenCalled();
  });

  it('utilise un modèle inactif seul même sans modèle actif, mais refuse le mode automatique', async () => {
    const store = makeStore([model('m2', 'Beta', 'api-2', 'inactive')]);
    const requests = {
      chat: vi.fn(async () => ({ content: 'Réponse de Beta', tokens: 2, latency_ms: 5 })),
    };

    await expect(
      core.runChat(store, { message: 'Bonjour' }, { requests }),
    ).rejects.toMatchObject({ code: 'NO_MODELS' });
    expect(requests.chat).not.toHaveBeenCalled();

    const result = await core.runChat(
      store,
      { message: 'Bonjour', modelId: 'm2' },
      { requests },
    );
    expect(requests.chat).toHaveBeenCalledTimes(1);
    expect(result.userMsg).toMatchObject({ model_id: 'm2', model_name: 'Beta' });
    expect(store.state.models[0].status).toBe('inactive');
    expect(store.updateModel).not.toHaveBeenCalled();
  });

  it('refuse un modèle absent ou en quarantaine avant tout appel', async () => {
    const store = makeStore([
      model('m1', 'Alpha', 'api-1'),
      model('m2', 'Beta', 'api-2', 'quarantine'),
    ]);
    const requests = {
      chat: vi.fn(async () => ({ content: 'ok', tokens: 1, latency_ms: 1 })),
    };

    await expect(
      core.runChat(store, { message: 'Bonjour', modelId: 'm2' }, { requests }),
    ).rejects.toMatchObject({
      code: 'INVALID_INPUT',
      message: expect.stringContaining('introuvable ou en quarantaine'),
    });
    await expect(
      core.runChat(store, { message: 'Bonjour', modelId: 'inconnu' }, { requests }),
    ).rejects.toMatchObject({ code: 'INVALID_INPUT' });
    expect(requests.chat).not.toHaveBeenCalled();
  });

  it('donne priorité au modèle choisi sur la comparaison 3D', async () => {
    const store = makeStore([model('m1', 'Alpha', 'api-1'), model('m2', 'Beta', 'api-2')]);
    const calls: any[] = [];
    const requests = {
      chat: vi.fn(async (request: any) => {
        calls.push(request);
        return { content: 'Réponse', tokens: 2, latency_ms: 8 };
      }),
    };

    const result = await core.runChat(
      store,
      { message: 'Crée un cube', modelId: 'm2', comparison3d: true },
      { requests },
    );

    expect(calls).toHaveLength(1);
    expect(calls[0].model).toBe('api-2');
    expect(result.userMsg).toMatchObject({ model_id: 'm2', model_name: 'Beta' });
    expect(result.agentMsg.comparison_mode).toBeUndefined();
  });

  it('permet de choisir le modèle configuré comme juge pour un message', async () => {
    const store = makeStore([model('m1', 'Alpha', 'api-1'), model('m2', 'Beta', 'api-2')], {
      autoJudge: true,
      judgeModel: 'm2',
    });
    const calls: any[] = [];
    const requests = {
      chat: vi.fn(async (request: any) => {
        calls.push(request);
        return { content: 'Réponse du juge', tokens: 2, latency_ms: 8 };
      }),
    };

    const result = await core.runChat(store, { message: 'Bonjour', modelId: 'm2' }, { requests });

    expect(calls).toHaveLength(1);
    expect(calls[0].model).toBe('api-2');
    expect(result.agentMsg.scores[0]).toMatchObject({ model_id: 'm2', chosen: true });
  });
});
