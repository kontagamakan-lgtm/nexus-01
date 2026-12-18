/**
 * Test de charge du stockage local.
 * Remplit un profil temporaire jusqu'aux plafonds reels, puis mesure les ecritures asynchrones.
 * Usage : node scripts/stress.cjs
 */
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const store = require('../electron/store.cjs');

const enc = (value) => Buffer.from(value, 'utf8').toString('base64');
const dec = (value) => Buffer.from(value, 'base64').toString('utf8');

// Une reponse de 900 jetons fait environ 4 Ko en francais.
const answer = 'Réponse détaillée du modèle avec du texte réel. '.repeat(90).slice(0, 4000);
const prompt = 'Explique la différence entre latence et débit dans un système distribué.';

const task = (index) => ({
  id: `task-${index}`,
  prompt,
  category: 'code',
  status: 'done',
  best_model: 'Modele 0',
  consensus_response: answer,
  scores: Array.from({ length: 4 }, (_, slot) => ({
    model_id: `m-${slot}`,
    name: `Modele ${slot}`,
    provider: 'Test',
    color: '#22d3ee',
    output: answer,
    score: 0.7,
    tokens: 900,
    duration_ms: 1200,
    error: null,
    chosen: slot === 0,
    failed: false,
  })),
  duration_ms: 4800,
  generation: 1,
  judge_model: 'Modele 0',
  score_source: 'juge',
  error_count: 0,
  failures: [],
  created_at: new Date().toISOString(),
});

const percent = (values, ratio) => {
  const sorted = [...values].sort((a, b) => a - b);
  return Math.round(sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * ratio))] * 10) / 10;
};

async function main() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'nexus-stress-'));
  await store.init({ dir, encrypt: enc, decrypt: dec });

  for (let index = 0; index < 4; index += 1) {
    store.createModel({
      name: `Modele ${index}`,
      provider: 'Test',
      api_model: `model-${index}`,
      specialty: 'general',
      temperature: 0.7,
    });
  }

  const times = [];
  const started = performance.now();
  for (let index = 0; index < 300; index += 1) {
    const before = performance.now();
    store.addTask(task(index));
    times.push(performance.now() - before);
  }
  const fillCallsMs = Math.round(performance.now() - started);
  await store.flush();
  const fillMs = Math.round(performance.now() - started);

  // Chat, evenements et generations aux plafonds.
  for (let index = 0; index < 400; index += 1) {
    store.addChat([
      {
        id: `chat-${index}`,
        role: index % 2 === 0 ? 'user' : 'assistant',
        content: answer.slice(0, 2000),
        model: index % 2 === 0 ? null : 'Modele 0',
        created_at: new Date().toISOString(),
      },
    ]);
  }
  for (let index = 0; index < 600; index += 1) {
    store.addEvents([
      {
        id: `event-${index}`,
        type: 'task',
        title: 'Tâche terminée',
        detail: prompt,
        created_at: new Date().toISOString(),
      },
    ]);
  }
  for (let index = 0; index < 300; index += 1) {
    store.addGeneration({
      id: `gen-${index}`,
      generation: index + 1,
      fitness: 50 + (index % 40),
      genome: { mutation_rate: 0.2, crossover_rate: 0.15, selection: 'tournament', exploration: 0.1 },
      created_at: new Date().toISOString(),
    });
  }
  await store.flush();

  const sizeBefore = fs.statSync(store.dbFile()).size;
  const timedSave = async () => {
    const before = performance.now();
    store.saveWindowBounds({ width: 1280, height: 860 });
    const callMs = Math.round((performance.now() - before) * 10) / 10;
    const flushStart = performance.now();
    await store.flush();
    const flushMs = Math.round((performance.now() - flushStart) * 10) / 10;
    return { callMs, flushMs };
  };
  const saveMeasurements = [await timedSave(), await timedSave(), await timedSave()];
  const saveTimes = saveMeasurements.map((row) => row.callMs);
  const fullSaveFlushMs = saveMeasurements.map((row) => row.flushMs);

  // Les plafonds doivent rester stables au-dela de 300 taches.
  for (let index = 300; index < 400; index += 1) store.addTask(task(index));
  await store.flush();
  const sizeAfter = fs.statSync(store.dbFile()).size;
  const capsHoldAfterMoreTasks = store.stats().taskCount === 300;

  const timed = (fn, runs = 5) => {
    const samples = [];
    for (let index = 0; index < runs; index += 1) {
      const before = performance.now();
      fn();
      samples.push(performance.now() - before);
    }
    return Math.round(percent(samples, 0.5) * 10) / 10;
  };

  const stats = store.stats();
  const readMs = {
    stats: timed(() => store.stats()),
    tasks20: timed(() => store.listTasks(20)),
    chat200: timed(() => store.listChat(200)),
    export: timed(() => store.exportPayload(), 3),
  };

  // Sauvegarde enorme : 100 000 lignes, comme un utilisateur qui importe tout son historique.
  const bigRows = Array.from({ length: 100000 }, (_, index) => ({
    id: `row-${index}`,
    detail: 'x'.repeat(120),
  }));
  const bigBackup = { models: [], tasks: bigRows, chat: [], events: [], generations: [], settings: {}, agent: {} };
  const inputMB = Math.round((Buffer.byteLength(JSON.stringify(bigBackup)) / 1024 / 1024) * 10) / 10;
  const restoreBefore = performance.now();
  await store.restore(bigBackup);
  const restoreMs = Math.round(performance.now() - restoreBefore);
  await store.flush();

  const summary = {
    dir,
    writeMode: 'async',
    fileMB: Math.round((sizeAfter / 1024 / 1024) * 100) / 100,
    sizeDeltaKB: Math.round((sizeAfter - sizeBefore) / 102.4) / 10,
    fillSeconds: Math.round(fillMs / 1000),
    fillCallsMs,
    writeMs: { p50: percent(times, 0.5), p95: percent(times, 0.95), max: percent(times, 1) },
    fullSaveMs: saveTimes,
    fullSaveFlushMs,
    caps: {
      tasks: stats.taskCount,
      chat: stats.chatCount,
      events: stats.events.length,
      generations: stats.generations.length,
    },
    capsHoldAfterMoreTasks,
    readMs,
    rssMB: Math.round((process.memoryUsage().rss / 1024 / 1024) * 10) / 10,
    restore100k: { inputMB, ms: restoreMs, tasksKept: store.stats().taskCount },
  };

  console.log(`STRESS ${JSON.stringify(summary)}`);
  fs.rmSync(dir, { recursive: true, force: true });
}

main().catch((err) => {
  process.stdout.write(`STRESS ${JSON.stringify({ ok: false, error: err?.message || String(err) })}\n`);
  process.exit(1);
});
