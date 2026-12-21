/* eslint-disable @typescript-eslint/no-explicit-any */
import { createRequire } from 'node:module';
import { describe, expect, it, vi } from 'vitest';

const require = createRequire(import.meta.url);
const core = require('../electron/core.cjs') as any;

function seeded(seed: number) {
  let state = seed >>> 0;
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

function evolveStore(
  models: Record<string, unknown>[],
  agent: Record<string, unknown> = {},
  options: { getModelNull?: boolean } = {},
) {
  const rows = models.map((model, index) => ({
    id: `m${index + 1}`,
    name: `Modele ${index + 1}`,
    api_model: `api-${index + 1}`,
    provider: 'Test',
    color: '#fff',
    status: 'active',
    avg_score: 0.5,
    weight: 1,
    temperature: 0.7,
    tasks_completed: 3,
    ...model,
  }));
  const state: Record<string, any> = {
    DEFAULT_GENOME: { mutation_rate: 0.2, selection: 'tournament', exploration: 0.15, crossover_rate: 0.2 },
    agent: { generation: 0, fitness: 50, tasks_processed: 0, ...agent },
    models: rows,
    events: [] as any[],
    generations: [] as any[],
    agentPatch: {} as Record<string, unknown>,
  };
  const store: any = {
    DEFAULT_GENOME: state.DEFAULT_GENOME,
    getAgent: () => state.agent,
    listModels: () => state.models,
    getModel: (id: string) => (options.getModelNull ? null : state.models.find((row: any) => row.id === id) || null),
    updateModel: (id: string, patch: Record<string, unknown>) => {
      const row = state.models.find((item: any) => item.id === id);
      if (row) Object.assign(row, patch);
    },
    batch: (fn: () => void) => fn(),
    addEvents: (events: any[]) => state.events.push(...events),
    addGeneration: (generation: any) => state.generations.push(generation),
    updateAgent: (patch: Record<string, unknown>) => {
      Object.assign(state.agent, patch);
      Object.assign(state.agentPatch, patch);
    },
    state,
  };
  return store;
}

function runStore(
  models: Record<string, unknown>[],
  settings: Record<string, unknown> = {},
  usage: { calls?: number; tokens?: number } = {},
) {
  const activeModels = models.map((model, index) => ({
    id: `m${index + 1}`,
    name: `Modele ${index + 1}`,
    api_model: `api-${index + 1}`,
    provider: 'Test',
    color: '#fff',
    status: 'active',
    avg_score: 0.5,
    weight: 1,
    temperature: 0.7,
    tasks_completed: 0,
    ...model,
  }));
  const currentSettings: Record<string, unknown> = {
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
    ...settings,
  };
  const state: Record<string, any> = {
    models: activeModels,
    tasks: [] as any[],
    chat: [] as any[],
    usage: { calls: 0, tokens: 0, ...usage },
    agent: { generation: 2, fitness: 60, tasks_processed: 1 },
    generations: [] as any[],
    events: [] as any[],
    stats: [] as any[],
  };
  const store: any = {
    DEFAULT_GENOME: { mutation_rate: 0.2, selection: 'tournament', exploration: 0.15, crossover_rate: 0.2 },
    getSettings: () => currentSettings,
    setSettings: (patch: Record<string, unknown>) => Object.assign(currentSettings, patch),
    listModels: () => state.models,
    getModel: (id: string) => state.models.find((row: any) => row.id === id) || null,
    updateModel: (id: string, patch: Record<string, unknown>) => {
      const row = state.models.find((item: any) => item.id === id);
      if (row) Object.assign(row, patch);
    },
    getAgent: () => state.agent,
    updateAgent: (patch: Record<string, unknown>) => Object.assign(state.agent, patch),
    getUsage: () => state.usage,
    recordUsage: (patch: { calls?: number; tokens?: number }) => {
      state.usage.calls += patch.calls || 0;
      state.usage.tokens += patch.tokens || 0;
    },
    batch: (fn: () => void) => fn(),
    addTask: (task: any) => state.tasks.push(task),
    bumpModelStats: (rows: any[]) => state.stats.push(rows),
    listChat: () => state.chat,
    addChat: (rows: any[]) => state.chat.push(...rows),
    addEvents: (events: any[]) => state.events.push(...events),
    addGeneration: (generation: any) => state.generations.push(generation),
    state,
  };
  return store;
}

function candidate(id: string, output = 'Réponse complète.', extra: Record<string, unknown> = {}) {
  return {
    model_id: id,
    name: `Modele ${id}`,
    provider: 'Test',
    color: '#fff',
    output,
    latency_ms: 100,
    tokens: 10,
    error: null,
    ...extra,
  };
}

describe('core.evolve et sélection', () => {
  it('couvre les stratégies et mutations sur plusieurs cycles', () => {
    const models = [
      { avg_score: 0.85, temperature: 0.7, weight: 1.2 },
      { avg_score: 0.55, temperature: 0.8, weight: 1 },
      { avg_score: 0.35, temperature: 0.5, weight: 0.8, tasks_completed: 4 },
      { avg_score: 0.7, temperature: 0.9, weight: 1.1 },
    ];
    for (const strategy of ['tournament', 'softmax', 'elitiste']) {
      const store = evolveStore(models, {
        generation: 3,
        fitness: 55,
        genome: { mutation_rate: 0.3, selection: strategy, exploration: 0.4, crossover_rate: 0.5 },
      });
      for (let cycle = 0; cycle < 12; cycle += 1) {
        const result = core.evolve(store, { random: seeded(17 + cycle * 31) });
        expect(result.generation).toBe(4 + cycle);
        expect(Number.isFinite(result.fitness)).toBe(true);
        expect(result.events.length).toBeGreaterThan(0);
      }
      const types = store.state.events.map((event: any) => event.type);
      expect(types.some((type: string) => ['mutation', 'exploration', 'recombinaison', 'extinction', 'meta', 'selection'].includes(type))).toBe(true);
    }
  });

  it('traite trois modèles actifs sans tâche comme candidats comparables', () => {
    const store = evolveStore(
      [
        { avg_score: 0.5, tasks_completed: 0, temperature: 0.4, weight: 1 },
        { avg_score: 0.5, tasks_completed: 0, temperature: 0.5, weight: 1 },
        { avg_score: 0.5, tasks_completed: 0, temperature: 0.6, weight: 1 },
      ],
      { genome: { selection: 'elitiste', mutation_rate: 0.2, exploration: 0.5, crossover_rate: 0.2 } },
    );
    const result = core.evolve(store, { random: () => 0.01 });
    expect(result.events.length).toBeGreaterThan(0);
    expect(store.state.agentPatch.fitness).toBe(50);
    expect(store.state.models).toHaveLength(3);
    expect(store.state.models.every((row: any) => row.status === 'active')).toBe(true);
    expect(result.events.some((event: any) => event.model)).toBe(true);
  });

  it('gère un magasin vide, une quarantaine et une réintégration', () => {
    const empty = evolveStore([], {});
    const stable = core.evolve(empty, { random: () => 0.99 });
    expect(stable.events[0].type).toBe('selection');
    expect(stable.mutations).toBeUndefined();
    expect(empty.state.agentPatch.genome).toBeDefined();

    const weakStore = evolveStore(
      [
        { avg_score: 0.1, tasks_completed: 5, status: 'active' },
        { avg_score: 0.8, status: 'active' },
        { avg_score: 0.7, status: 'active' },
      ],
      { genome: { selection: 'elitiste', mutation_rate: 0.05, exploration: 0, crossover_rate: 0 } },
    );
    const weakResult = core.evolve(weakStore, { random: () => 0.99 });
    expect(weakResult.events.some((event: any) => event.type === 'extinction')).toBe(true);
    expect(weakStore.state.models[0].status).toBe('quarantine');

    const genesisStore = evolveStore(
      [
        { avg_score: 0.8, status: 'active' },
        { avg_score: 0.4, status: 'quarantine', tasks_completed: 4 },
      ],
      { genome: { selection: 'elitiste', exploration: 0, crossover_rate: 0 } },
    );
    const genesisResult = core.evolve(genesisStore, { random: () => 0.99 });
    expect(genesisResult.events.some((event: any) => event.type === 'genesis')).toBe(true);
    expect(genesisStore.state.models[1].status).toBe('active');
  });

  it('couvre la recombinaison et les parents de secours', () => {
    const store = evolveStore(
      [
        { avg_score: 0.9, temperature: 0.4, weight: 1.4 },
        { avg_score: 0.5, temperature: 0.8, weight: 0.8 },
      ],
      { genome: { selection: 'elitiste', mutation_rate: 0.01, exploration: 0, crossover_rate: 0.9 } },
      { getModelNull: true },
    );
    const result = core.evolve(store, { random: () => 0.01 });
    expect(result.events.some((event: any) => event.type === 'recombinaison')).toBe(true);
    expect(result.events.some((event: any) => event.type === 'meta')).toBe(true);
  });

  it('sélectionne les cibles selon chaque stratégie', () => {
    const active = [
      { id: 'a', avg_score: 0.9 },
      { id: 'b', avg_score: 0.4 },
      { id: 'c', avg_score: 0.7 },
    ];
    const elite = core.pickTargets(active, { selection: 'elitiste' }, () => 0.5);
    expect(elite.map((row: any) => row.id)).toEqual(['a', 'c', 'b']);
    const softmax = core.pickTargets(active, { selection: 'softmax' }, seeded(3));
    expect(softmax).toHaveLength(3);
    const tournament = core.pickTargets(active, { selection: 'tournament' }, () => 0.9);
    expect(tournament.length).toBeGreaterThan(0);
    const single = core.pickTargets([active[0]], { selection: 'tournament' }, () => 0);
    expect(single).toHaveLength(1);
  });
});

describe('core.rankResponses et selectJudge', () => {
  it('classe par juge, par heuristique et gère les pannes', async () => {
    const models = [
      { id: 'm1', name: 'M1', api_model: 'api-1' },
      { id: 'm2', name: 'M2', api_model: 'api-2' },
      { id: 'juge', name: 'Juge', api_model: 'api-juge' },
    ];
    const store = runStore(models, { autoJudge: true, judgeModel: 'juge' });
    const requests = {
      chat: vi.fn(async () => ({
        content: '{"scores":[{"index":1,"score":80},{"index":2,"score":60}]}',
        tokens: 12,
      })),
    };
    const ranked = await core.rankResponses(store, 'Question', [candidate('m1'), candidate('m2')], {
      requests,
    });
    expect(ranked.judge).toMatchObject({ name: 'Juge' });
    expect(ranked.judgeTokens).toBe(12);
    expect(ranked.scored[0].score).toBe(0.8);
    expect(requests.chat).toHaveBeenCalledWith(expect.objectContaining({ kind: 'judge' }));

    const bad = await core.rankResponses(store, 'Question', [candidate('m1'), candidate('m2')], {
      requests: { chat: async () => ({ content: 'verdict illisible' }) },
    });
    expect(bad.judge).toBeNull();
    expect(bad.scored.every((row: any) => row.score_source === 'heuristique')).toBe(true);

    const unavailable = await core.rankResponses(store, 'Question', [candidate('m1'), candidate('m2')], {
      requests: {
        chat: async () => {
          throw new Error('juge en panne');
        },
      },
    });
    expect(unavailable.judge).toBeNull();

    const cancelled = { aborted: true };
    await expect(
      core.rankResponses(store, 'Question', [candidate('m1'), candidate('m2')], {
        signal: cancelled,
        requests: {
          chat: async () => {
            throw Object.assign(new Error('stop'), { code: 'RUN_CANCELLED' });
          },
        },
      }),
    ).rejects.toMatchObject({ code: 'RUN_CANCELLED' });

    const single = await core.rankResponses(store, 'Question', [candidate('m1')], {});
    expect(single.judge).toBeNull();
    const noJudge = await core.rankResponses(
      runStore(models.slice(0, 2), { autoJudge: true }),
      'Question',
      [candidate('m1'), candidate('m2')],
      {},
    );
    expect(noJudge.judge).toBeNull();
    const heuristicOff = await core.rankResponses(
      runStore(models, { autoJudge: false }),
      'Question',
      [candidate('m1'), candidate('m2')],
      {},
    );
    expect(heuristicOff.judge).toBeNull();
  });

  it('choisit un juge hors du lot', () => {
    const models = [
      { id: 'm1', name: 'M1', api_model: 'api-1', status: 'active' },
      { id: 'm2', name: 'M2', api_model: 'api-2', status: 'active' },
      { id: 'm3', name: 'M3', api_model: 'api-3', status: 'active' },
    ];
    const candidates = [{ model_id: 'm1' }, { model_id: 'm2' }];
    expect(core.selectJudge(runStore(models, { judgeModel: 'm3' }), candidates)).toMatchObject({ id: 'm3' });
    expect(core.selectJudge(runStore(models, { judgeModel: 'm1' }), candidates)).toMatchObject({ id: 'm3' });
    expect(core.selectJudge(runStore(models, { judgeModel: 'absent' }), candidates)).toMatchObject({ id: 'm3' });
    expect(core.selectJudge(runStore(models.slice(0, 2), {}), candidates)).toBeNull();
    expect(core.selectJudge(runStore([]), candidates)).toBeNull();
  });

  it('classe par géométrie Sculta avec scripts valides, absents ou en erreur', async () => {
    const scripts = [
      candidate('m1', '```sculta\ncube 10;\n```'),
      candidate('m2', '```sculta\nsphere 5;\n```'),
      candidate('m3', 'Pas de script ici.'),
    ];
    const sculta = {
      evalScript: vi.fn(async ({ code }: { code: string }) => {
        if (code.includes('sphere')) throw new Error('maillage ouvert');
        return {
          unit: 'mm',
          ok: true,
          parts: { cube: { watertight: true, size: [10, 10, 10], volume: 1000 } },
        };
      }),
    };
    const store = runStore([], { scultaEnabled: true, scultaUnit: 'mm' });
    const ranked = await core.rankResponses(store, 'cube de 10 x 10 x 10 mm', scripts, {
      comparison3d: true,
      sculta,
    });
    expect(ranked.judge).toBeNull();
    expect(ranked.scored).toHaveLength(3);
    expect(ranked.scored.some((row: any) => row.geometric?.scriptFound === false)).toBe(true);
    expect(ranked.scored.some((row: any) => row.geometric?.error?.includes('maillage ouvert'))).toBe(true);
    expect(sculta.evalScript).toHaveBeenCalledWith(expect.objectContaining({ critique: false }));

    const auto = await core.rankResponses(store, 'objet', scripts.slice(0, 2), {
      sculta,
      targetDimensions: [20, 20, 20],
    });
    expect(auto.scored).toHaveLength(2);

    const notReady = await core.rankResponses(
      runStore([], { scultaEnabled: true }),
      'objet',
      scripts,
      { comparison3d: true, sculta: {} },
    );
    expect(notReady.judge).toBeNull();

    const inactive = await core.rankResponses(
      runStore([], { scultaEnabled: false }),
      'objet',
      scripts,
      { comparison3d: true, sculta },
    );
    expect(inactive.judge).toBeNull();

    const one = await core.rankResponses(runStore([], { scultaEnabled: true }), 'objet', scripts.slice(0, 1), {
      sculta,
    });
    expect(one.judge).toBeNull();
  });
});

describe('core.runTask et runChat étendus', () => {
  it('refuse les configurations incomplètes, budgets et comparaison 3D invalide', async () => {
    await expect(
      core.runTask(runStore([], { apiKey: '', baseUrl: '' }), { prompt: 'Bonjour' }, {}),
    ).rejects.toMatchObject({ code: 'NOT_CONFIGURED' });
    await expect(core.runTask(runStore([], {}), { prompt: 'Bonjour' }, {})).rejects.toMatchObject({
      code: 'NO_MODELS',
    });
    await expect(
      core.runTask(runStore([{ name: 'A' }], { dailyCallLimit: 1 }, { calls: 1 }), { prompt: 'Bonjour' }, {}),
    ).rejects.toMatchObject({ code: 'BUDGET' });
    await expect(
      core.runTask(
        runStore([{ name: 'A' }], { dailyTokenLimit: 10 }, { tokens: 10 }),
        { prompt: 'Bonjour' },
        {},
      ),
    ).rejects.toMatchObject({ code: 'BUDGET' });
    await expect(
      core.runTask(runStore([{ name: 'A' }]), { prompt: 'Bonjour', comparison3d: true }, {}),
    ).rejects.toMatchObject({ code: 'SCULTA_REQUIRED' });
    await expect(
      core.runTask(
        runStore([{ name: 'A' }], { scultaEnabled: true }),
        { prompt: 'Bonjour', comparison3d: true },
        {},
      ),
    ).rejects.toMatchObject({ code: 'SCULTA_REQUIRED' });
    await expect(
      core.runChat(runStore([], { apiKey: '', baseUrl: '' }), { message: 'Bonjour' }, {}),
    ).rejects.toMatchObject({ code: 'NOT_CONFIGURED' });
  });

  it('plafonne Groq à 2 modèles et utilise le 3e modèle comme juge', async () => {
    const models = [
      { id: 'g1', name: 'Groq 1', api_model: 'openai/gpt-oss-120b' },
      { id: 'g2', name: 'Groq 2', api_model: 'openai/gpt-oss-20b' },
      { id: 'g3', name: 'Groq 3', api_model: 'qwen/qwen3.8-27b' },
    ];
    const calls: Array<{ model: string; kind: string }> = [];
    const requests = {
      chat: vi.fn(async (req: any) => {
        calls.push({ model: req.model, kind: req.kind || 'agent' });
        if (req.kind === 'judge') {
          return {
            content: '{"scores":[{"index":1,"score":80},{"index":2,"score":70}]}',
            tokens: 3,
            latency_ms: 5,
          };
        }
        req.onDelta?.('ok');
        return { content: `Réponse ${req.model}`, tokens: 4, latency_ms: 5 };
      }),
    };
    // Réglage hérité à 3 : le noyau doit quand même plafonner Groq à 2.
    const store = runStore(models, {
      baseUrl: 'https://api.groq.com/openai/v1',
      apiKey: 'sk-groq',
      autoJudge: true,
      judgeModel: '',
      maxParallel: 3,
    });
    const result = await core.runTask(store, { prompt: 'Compare ces options' }, { requests });
    const answers = calls.filter((call) => call.kind !== 'judge');
    const judges = calls.filter((call) => call.kind === 'judge');
    expect(answers).toHaveLength(2);
    expect(judges).toHaveLength(1);
    const answeredModels = new Set(answers.map((call) => call.model));
    expect(answeredModels.has(judges[0].model)).toBe(false);
    const judgeModel = models.find((model) => model.api_model === judges[0].model);
    expect(result.task.judge_model).toBe(judgeModel?.name);
    expect(result.task.score_source).toBe('juge');
    expect(result.results).toHaveLength(2);
  });

  it('réussit avec juge, avec échecs partiels et sans juge externe', async () => {
    const models = [
      { id: 'm1', name: 'M1', api_model: 'api-1' },
      { id: 'm2', name: 'M2', api_model: 'api-2' },
      { id: 'juge', name: 'Juge', api_model: 'api-juge' },
    ];
    const onDelta = vi.fn();
    const requests = {
      chat: vi.fn(async (req: any) => {
        if (req.kind === 'judge') {
          return {
            content: '{"scores":[{"index":1,"score":70},{"index":2,"score":90}]}',
            tokens: 7,
            latency_ms: 5,
          };
        }
        if (req.model === 'api-2' && req.messages?.[1]?.content?.includes('partiel')) {
          throw Object.assign(new Error('panne partielle'), { partial: 'début' });
        }
        req.onDelta?.('morceau');
        return { content: `Réponse de ${req.model}.`, tokens: 4, latency_ms: 10 };
      }),
    };
    const store = runStore(models, { autoJudge: true, judgeModel: 'juge', maxParallel: 2 });
    const result = await core.runTask(
      store,
      { prompt: 'Explique', runId: 'run-juge' },
      { requests, onDelta },
    );
    expect(result.task.status).toBe('completed');
    expect(result.task.judge_model).toBe('Juge');
    expect(result.task.error_count).toBe(0);
    expect(result.results).toHaveLength(2);
    expect(onDelta).toHaveBeenCalled();

    const partial = await core.runTask(
      runStore(models.slice(0, 2), { autoJudge: false, maxParallel: 2 }),
      { prompt: 'Cas partiel' },
      { requests },
    );
    expect(partial.task.error_count).toBe(1);
    expect(partial.results.some((row: any) => row.failed && row.output === 'début')).toBe(true);

    const twoModels = runStore(models.slice(0, 2), { autoJudge: true, maxParallel: 2 });
    const noJudge = await core.runTask(
      twoModels,
      { prompt: 'Sans juge externe' },
      {
        requests: {
          chat: async () => ({ content: 'Réponse.', tokens: 2, latency_ms: 5 }),
        },
      },
    );
    expect(noJudge.task.score_source).toBe('heuristique');
    expect(noJudge.task.judge_model).toBe('');

    const allFail = runStore([{ name: 'A' }], { autoJudge: false });
    await expect(
      core.runTask(
        allFail,
        { prompt: 'Panne' },
        {
          requests: {
            chat: async () => {
              throw new Error('fournisseur absent');
            },
          },
        },
      ),
    ).rejects.toMatchObject({ code: 'ALL_FAILED' });
    await expect(
      core.runChat(
        runStore([{ name: 'A' }]),
        { message: 'Panne' },
        {
          requests: {
            chat: async () => {
              throw new Error('fournisseur absent');
            },
          },
        },
      ),
    ).rejects.toMatchObject({ code: 'ALL_FAILED' });
  });

  it('réussit une tâche et un chat en mode non expert', async () => {
    const models = [{ id: 'm1', name: 'M1', api_model: 'api-1' }];
    const requests = {
      chat: async () => ({ content: 'Texte court.', tokens: 3, latency_ms: 4 }),
    };
    const taskStore = runStore(models, { expertMode: false, scultaEnabled: true });
    const taskResult = await core.runTask(
      taskStore,
      { prompt: 'Modélise un cube' },
      { requests },
    );
    expect(taskResult.task.consensus_response).toBe('Texte court.');
    const chatStore = runStore(models, { expertMode: false });
    const chatResult = await core.runChat(
      chatStore,
      { message: 'Bonjour' },
      { requests, onDelta: vi.fn() },
    );
    expect(chatResult.agentMsg.content).toBe('Texte court.');
  });

  it('couvre la comparaison 3D complète et l’arrêt pendant les appels et le classement', async () => {
    const models = [
      { id: 'm1', name: 'M1', api_model: 'api-1' },
      { id: 'm2', name: 'M2', api_model: 'api-2' },
    ];
    const sculta = {
      evalScript: async () => ({
        unit: 'mm',
        ok: true,
        parts: { piece: { watertight: true, size: [10, 10, 10], volume: 1000 } },
      }),
    };
    const store3d = runStore(models, { scultaEnabled: true, maxParallel: 2 });
    const result3d = await core.runTask(
      store3d,
      { prompt: 'cube de 10 mm', comparison3d: true, runId: 'run-3d' },
      {
        sculta,
        requests: {
          chat: async () => ({ content: '```sculta\ncube 10;\n```', tokens: 3, latency_ms: 5 }),
        },
      },
    );
    expect(result3d.task).toMatchObject({ comparison_mode: '3d', target_dimensions: [10, 10, 10] });
    expect(result3d.ranking_note).toContain('Comparaison 3D');

    const cancelStore = runStore(models, { maxParallel: 2 });
    let started = 0;
    const hanging = {
      chat: (req: any) =>
        new Promise((_resolve, reject) => {
          started += 1;
          req.signal?.addEventListener('abort', () => {
            reject(Object.assign(new Error('annulé'), { code: 'RUN_CANCELLED', partial: 'partiel' }));
          });
        }),
    };
    const pending = core.runTask(cancelStore, { prompt: 'Annule', runId: 'cancel-calls' }, { requests: hanging });
    while (started === 0) await new Promise((resolve) => setTimeout(resolve, 5));
    expect(core.cancelRun('cancel-calls')).toEqual({ ok: true });
    const stopped = await pending;
    expect(stopped.stopped).toBe(true);
    expect(stopped.task.status).toBe('stopped');
    expect(core.cancelRun('absent')).toEqual({ ok: false });

    const rankStore = runStore(
      [...models, { id: 'juge', name: 'Juge', api_model: 'api-juge' }],
      { autoJudge: true, judgeModel: 'juge', maxParallel: 2 },
    );
    let judgeStarted = false;
    const rankRequests = {
      chat: (req: any) => {
        if (req.kind === 'judge') {
          judgeStarted = true;
          return new Promise((_resolve, reject) => {
            req.signal?.addEventListener('abort', () => {
              reject(Object.assign(new Error('classement arrêté'), { code: 'RUN_CANCELLED' }));
            });
          });
        }
        return Promise.resolve({ content: 'Réponse complète.', tokens: 4, latency_ms: 5 });
      },
    };
    const rankPending = core.runTask(
      rankStore,
      { prompt: 'Annule le classement', runId: 'cancel-rank' },
      { requests: rankRequests },
    );
    while (!judgeStarted) await new Promise((resolve) => setTimeout(resolve, 5));
    expect(core.cancelRun('cancel-rank')).toEqual({ ok: true });
    const stoppedRank = await rankPending;
    expect(stoppedRank.stopped).toBe(true);
    expect(stoppedRank.task.score_source).toBe('heuristique');

    const chatStore = runStore(
      [...models, { id: 'juge', name: 'Juge', api_model: 'api-juge' }],
      { autoJudge: true, judgeModel: 'juge', maxParallel: 2 },
    );
    let chatJudgeStarted = false;
    const chatRequests = {
      chat: (req: any) => {
        if (req.kind === 'judge') {
          chatJudgeStarted = true;
          return new Promise((_resolve, reject) => {
            req.signal?.addEventListener('abort', () => {
              reject(Object.assign(new Error('stop'), { code: 'RUN_CANCELLED' }));
            });
          });
        }
        return Promise.resolve({ content: 'Réponse complète.', tokens: 4, latency_ms: 5 });
      },
    };
    const chatPending = core.runChat(
      chatStore,
      { message: 'Annule le chat', runId: 'cancel-chat-rank' },
      { requests: chatRequests },
    );
    while (!chatJudgeStarted) await new Promise((resolve) => setTimeout(resolve, 5));
    expect(core.cancelRun('cancel-chat-rank')).toEqual({ ok: true });
    const stoppedChat = await chatPending;
    expect(stoppedChat.stopped).toBe(true);
    expect(stoppedChat.judge).toBe('');
  }, 20000);

  it('réduit le parallélisme sur refus puis remonte après trois succès', async () => {
    const models = [
      { id: 'm1', name: 'M1', api_model: 'api-1' },
      { id: 'm2', name: 'M2', api_model: 'api-2' },
    ];
    const store = runStore(models, { maxParallel: 2 });
    let firstRefusal = true;
    const makeRequests = (code: string, message: string) => ({
      chat: async (req: any) => {
        if (req.model === 'api-1' && firstRefusal) {
          firstRefusal = false;
          throw Object.assign(new Error(message), { code });
        }
        return { content: 'Réponse ok.', tokens: 2, latency_ms: 4 };
      },
    });
    const result = await core.runTask(
      store,
      { prompt: 'Essai quota', runId: 'quota-1' },
      { requests: makeRequests('PROVIDER_QUOTA', 'quota') },
    );
    expect(result.task.status).toBe('completed');
    for (let index = 0; index < 2; index += 1) {
      await core.runTask(
        store,
        { prompt: `Succès ${index}`, runId: `quota-ok-${index}` },
        {
          requests: {
            chat: async () => ({ content: 'Réponse ok.', tokens: 2, latency_ms: 4 }),
          },
        },
      );
    }
    let regexRefusal = true;
    const regexStore = runStore([{ id: 'm1', name: 'M1', api_model: 'api-1' }], { maxParallel: 1 });
    const second = await core.runTask(
      regexStore,
      { prompt: 'Concurrence', runId: 'quota-2' },
      {
        requests: {
          chat: async () => {
            if (regexRefusal) {
              regexRefusal = false;
              throw Object.assign(new Error('Trop de requêtes simultanées'), { code: 'RATE_LIMIT' });
            }
            return { content: 'Réponse ok.', tokens: 2, latency_ms: 4 };
          },
        },
      },
    );
    expect(second.task.status).toBe('completed');
  }, 20000);
});
