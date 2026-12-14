/**
 * Verification locale de bout en bout : un faux fournisseur compatible OpenAI tourne sur
 * 127.0.0.1 et le noyau reel (core.cjs) fait un vrai appel HTTP, un vrai classement par juge
 * et de vraies ecritures de statistiques. Aucune cle exterieure necessaire.
 */
const http = require('node:http');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const store = require('../electron/store.cjs');
const core = require('../electron/core.cjs');

const PORT = 8787;
let lastRequest = null;
let lastBody = null;
let judgeHold = false;
let judgeSeen = false;
let limiteHits = 0;

const server = http.createServer((req, res) => {
  let body = '';
  req.on('data', (chunk) => {
    body += chunk;
  });
  req.on('end', () => {
    if (req.method === 'GET' && req.url.endsWith('/models')) {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ data: [{ id: 'alpha' }, { id: 'beta' }, { id: 'judge' }] }));
      return;
    }
    const payload = JSON.parse(body || '{}');
    const system = payload.messages?.[0]?.content ?? '';
    const isJudge = system.includes('évaluateur impartial');
    if (!isJudge) {
      lastRequest = payload.messages ?? [];
      lastBody = payload;
    }
    if (isJudge && judgeHold) {
      judgeSeen = true;
      return;
    }
    // Refus de concurrence simule : le premier appel echoue en 429.
    if (payload.model === 'limite' && payload.stream === true && limiteHits === 0) {
      limiteHits += 1;
      res.writeHead(429, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: { message: 'Too many parallel requests' } }));
      return;
    }
    if (payload.model === 'lent' && payload.stream === true) {
      res.writeHead(200, { 'Content-Type': 'text/event-stream', Connection: 'keep-alive' });
      let index = 0;
      const timer = setInterval(() => {
        if (index >= 20 || res.writableEnded) {
          clearInterval(timer);
          if (!res.writableEnded) res.end();
          return;
        }
        index += 1;
        res.write(
          `data: ${JSON.stringify({ choices: [{ delta: { content: ` mot${index}` } }] })}\n\n`,
        );
      }, 50);
      res.on('close', () => clearInterval(timer));
      return;
    }
    if (payload.model === 'casse' && payload.stream === true) {
      res.writeHead(200, { 'Content-Type': 'text/event-stream' });
      res.write(
        `data: ${JSON.stringify({ choices: [{ delta: { content: 'Debut de reponse ' } }] })}\n\n`,
      );
      res.write(
        `data: ${JSON.stringify({ choices: [{ delta: { content: 'puis coupure' } }] })}\n\n`,
      );
      setTimeout(() => res.destroy(), 40);
      return;
    }

    const content = isJudge
      ? JSON.stringify({
          scores: [
            { index: 1, score: 61 },
            { index: 2, score: 93 },
          ],
        })
      : `Reponse de ${payload.model} a temperature ${payload.temperature}`;

    if (payload.stream === true) {
      res.writeHead(200, {
        'Content-Type': 'text/event-stream',
        'Cache-Control': 'no-cache',
        Connection: 'keep-alive',
      });
      for (const word of content.split(/(\s+)/)) {
        res.write(`data: ${JSON.stringify({ choices: [{ delta: { content: word } }] })}\n\n`);
      }
      res.write('data: [DONE]\n\n');
      res.end();
      return;
    }

    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(
      JSON.stringify({ choices: [{ message: { content } }], usage: { total_tokens: 42 } }),
    );
  });
});

async function main() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'nexus-e2e-'));
  await new Promise((resolve) => server.listen(PORT, '127.0.0.1', resolve));

  store.init({ dir, encrypt: (v) => v, decrypt: (v) => v });
  store.saveSettings({
    baseUrl: `http://127.0.0.1:${PORT}/v1`,
    apiKey: 'cle-de-test',
    maxParallel: 2,
    autoJudge: true,
    onboardingDone: true,
  });
  store.createModel({ name: 'Alpha', provider: 'Local', api_model: 'alpha', temperature: 0.2 });
  store.createModel({ name: 'Beta', provider: 'Local', api_model: 'beta', temperature: 0.9 });
  store.createModel({ name: 'Juge', provider: 'Local', api_model: 'judge', temperature: 0.1 });

  const received = new Map();
  let deltaEvents = 0;
  const onDelta = (event) => {
    deltaEvents += 1;
    const key = `${event.runId}:${event.model_id}`;
    received.set(key, (received.get(key) ?? '') + event.delta);
  };

  const task = await core.runTask(
    store,
    { prompt: 'Compare deux options et donne ton avis', runId: 'run-task' },
    { onDelta },
  );
  const chat = await core.runChat(
    store,
    { message: 'Bonjour, es-tu pret ?', runId: 'run-chat' },
    { onDelta },
  );

  const streamMatchesTask = task.results.every(
    (row) => (received.get(`run-task:${row.model_id}`) ?? '').trim() === row.output.trim(),
  );
  const streamMatchesChat = chat.results.every(
    (row) => (received.get(`run-chat:${row.model_id}`) ?? '').trim() === row.output.trim(),
  );

  // Memoire du chat : le deuxieme message doit porter le fil (system, user, agent, user).
  lastRequest = null;
  await core.runChat(store, { message: 'Et ensuite ?', runId: 'run-chat-2' }, { onDelta });
  const historyRoles = Array.isArray(lastRequest) ? lastRequest.map((item) => item.role) : [];
  const chatMemory =
    historyRoles.length === 4 &&
    historyRoles[0] === 'system' &&
    historyRoles[1] === 'user' &&
    historyRoles[2] === 'assistant' &&
    historyRoles[3] === 'user';
  // Scenario demande : coupure en plein flux. Le texte recu doit rester dans le resultat.
  const casse = store.createModel({
    name: 'Casse',
    provider: 'Local',
    api_model: 'casse',
    temperature: 0.3,
  });
  for (const model of store.listModels()) {
    const keep = model.api_model === 'casse' || model.api_model === 'alpha';
    store.updateModel(model.id, { status: keep ? 'active' : 'inactive' });
  }
  store.saveSettings({ maxParallel: 2 });

  const failedRun = await core.runTask(
    store,
    { prompt: 'Test de coupure', runId: 'run-fail' },
    { onDelta },
  );
  const failedRow = failedRun.results.find((row) => row.failed);
  const casseAfter = store.listModels().find((model) => model.id === casse.id);

  // Scenario arret : le bouton Stop coupe le flux et garde le texte deja recu.
  store.createModel({ name: 'Lent', provider: 'Local', api_model: 'lent', temperature: 0.3 });
  for (const model of store.listModels()) {
    const keep = model.api_model === 'lent' || model.api_model === 'alpha';
    store.updateModel(model.id, { status: keep ? 'active' : 'inactive' });
  }
  store.saveSettings({ maxParallel: 2 });

  const stopPromise = core.runTask(
    store,
    { prompt: 'Test arret', runId: 'run-stop' },
    { onDelta },
  );
  await new Promise((resolve) => setTimeout(resolve, 170));
  const cancelAccepted = core.cancelRun('run-stop').ok;
  const cancelledRun = await stopPromise;
  const cancelledRow = cancelledRun.results.find((row) => row.failed);

  // Arret total : un seul modele lent, coupe avant la fin. Le texte doit rester.
  for (const model of store.listModels()) {
    store.updateModel(model.id, { status: model.api_model === 'lent' ? 'active' : 'inactive' });
  }
  const soloPromise = core.runTask(
    store,
    { prompt: 'Test arret total', runId: 'run-stop-solo' },
    { onDelta },
  );
  await new Promise((resolve) => setTimeout(resolve, 220));
  core.cancelRun('run-stop-solo');
  const soloStopped = await soloPromise;
  const soloPartial = Boolean(soloStopped.results[0]?.output.trim());
  const soloSaved = store.listTasks(1)[0];
  const soloStored =
    soloSaved?.status === 'stopped' &&
    soloSaved?.scores?.some((row) => typeof row.output === 'string' && row.output.trim());

  // Rechargement depuis le disque : la tache arretee doit toujours etre la.
  store.init({ dir, encrypt: (value) => value, decrypt: (value) => value });
  const soloReloaded = store.listTasks(1)[0];
  const soloSurvivesReload =
    soloReloaded?.status === 'stopped' &&
    soloReloaded?.scores?.some((row) => typeof row.output === 'string' && row.output.trim());

  // Arret pendant le classement : le juge doit etre coupe, pas seulement les modeles.
  for (const model of store.listModels()) {
    const keep = ['alpha', 'beta', 'judge'].includes(model.api_model);
    store.updateModel(model.id, { status: keep ? 'active' : 'inactive' });
  }
  store.saveSettings({ maxParallel: 2, autoJudge: true });
  judgeHold = true;
  judgeSeen = false;
  const tasksBeforeJudgeStop = store.listTasks(50).length;
  const judgeStopPromise = core.runTask(
    store,
    { prompt: 'Test arret du juge', runId: 'run-judge-stop' },
    { onDelta },
  );
  const judgeDeadline = Date.now() + 3000;
  while (!judgeSeen && Date.now() < judgeDeadline) {
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
  const judgeCancelAccepted = core.cancelRun('run-judge-stop').ok;
  const judgeStopAt = Date.now();
  const judgeRun = await judgeStopPromise;
  const judgeStopMs = Date.now() - judgeStopAt;
  judgeHold = false;
  const judgeStopped =
    judgeSeen &&
    judgeCancelAccepted &&
    judgeRun.stopped === true &&
    judgeRun.task.status === 'stopped' &&
    judgeRun.task.judge_model === '' &&
    judgeRun.results.every((row) => row.score_source === 'heuristique') &&
    Boolean(judgeRun.task.consensus_response) &&
    store.listTasks(50).length === tasksBeforeJudgeStop + 1 &&
    store.listTasks(1)[0]?.status === 'stopped' &&
    judgeStopMs < 2000;

  // Meme arret pour le chat : rien ne doit etre enregistre.
  const chatBeforeJudgeStop = store.listChat(500).length;
  judgeHold = true;
  judgeSeen = false;
  const chatJudgePromise = core.runChat(
    store,
    { message: 'Test arret du juge en chat', runId: 'run-chat-judge-stop' },
    { onDelta },
  );
  const chatJudgeDeadline = Date.now() + 3000;
  while (!judgeSeen && Date.now() < chatJudgeDeadline) {
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
  const chatJudgeCancel = core.cancelRun('run-chat-judge-stop').ok;
  const chatJudgeRun = await chatJudgePromise;
  judgeHold = false;
  const chatJudgeStopped =
    judgeSeen &&
    chatJudgeCancel &&
    chatJudgeRun.stopped === true &&
    store.listChat(500).length === chatBeforeJudgeStop;

  const cycle = core.evolve(store, { random: () => 0.42 });
  const stats = store.stats();

  // Mesure : cout d'une ecriture complete quand l'historique est plein.
  for (let index = 0; index < 300; index += 1) {
    store.addTask({
      id: `fill-${index}`,
      prompt: 'mesure '.repeat(150),
      created_at: new Date().toISOString(),
    });
  }
  const benchStart = Date.now();
  for (let index = 0; index < 20; index += 1) {
    store.addTask({
      id: `bench-${index}`,
      prompt: 'mesure '.repeat(150),
      created_at: new Date().toISOString(),
    });
  }
  const writeMs = Math.round(((Date.now() - benchStart) / 20) * 10) / 10;

  // Plafond : une limite a 1 appel doit bloquer la tache suivante.
  store.saveSettings({ dailyCallLimit: 1, dailyTokenLimit: 0 });
  let budgetBlocked = false;
  try {
    await core.runTask(store, { prompt: 'Test budget', runId: 'run-budget' }, {});
  } catch (err) {
    budgetBlocked = err?.code === 'BUDGET';
  }

  // Un refus 429 de concurrence doit etre retente, pas marque en echec.
  store.saveSettings({ dailyCallLimit: 0, dailyTokenLimit: 0, autoJudge: false });
  store.createModel({ name: 'Limite', provider: 'Local', api_model: 'limite', temperature: 0.5 });
  for (const model of store.listModels()) {
    const keep = ['alpha', 'limite'].includes(model.api_model);
    store.updateModel(model.id, { status: keep ? 'active' : 'inactive' });
  }
  store.saveSettings({ maxParallel: 2 });
  const limiteRun = await core.runTask(
    store,
    { prompt: 'Test concurrence fournisseur', runId: 'run-429' },
    {},
  );
  const limiteRow = limiteRun.results.find((row) => row.name === 'Limite');
  const retry429 =
    limiteHits === 1 &&
    limiteRun.results.length === 2 &&
    Boolean(limiteRow && !limiteRow.failed && limiteRow.output.length > 0);

  // Memoire Obsidian : une tache ecrit une note et met l'index a jour.
  const vaultDir = path.join(dir, 'vault-memoire');
  store.saveSettings({ obsidianEnabled: true, obsidianVault: vaultDir });
  await core.runTask(store, { prompt: 'Note mémoire de test', runId: 'run-memory' }, {});
  const noteFiles = fs.readdirSync(path.join(vaultDir, '40_Taches'));
  const memoryIndex = fs.readFileSync(path.join(vaultDir, '00_CORTEX_INDEX.md'), 'utf8');
  const memoryOk =
    noteFiles.length === 1 && memoryIndex.includes(noteFiles[0].replace(/\.md$/, ''));

  // Mode expert : prompt complet et parametres recommandes envoyes au fournisseur.
  const expertPrompt = /noyau cognitif/i.test(lastBody?.messages?.[0]?.content || '');
  const expertSampling =
    lastBody?.top_p === 0.9 &&
    lastBody?.presence_penalty === 0 &&
    lastBody?.frequency_penalty === 0 &&
    lastBody?.temperature >= 0.3 &&
    lastBody?.temperature <= 0.5;

  const checks = {
    taskAnswers: task.results.length,
    taskBest: task.task.best_model,
    taskSource: task.task.score_source,
    taskJudge: task.task.judge_model,
    chatAnswers: chat.results.length,
    chatSource: chat.agentMsg.score_source,
    generation: cycle.generation,
    tasksProcessed: stats.state.tasks_processed,
    chatStored: stats.chatCount,
    modelsScored: stats.models.filter((m) => m.tasks_completed > 0).length,
    scoresStored: stats.models.map((m) => m.avg_score),
    deltaEvents,
    streamMatchesTask,
    streamMatchesChat,
    partialKept: Boolean(failedRow && failedRow.output.trim().length > 0),
    partialKeptText: failedRow?.output ?? '',
    partialHasError: Boolean(failedRow?.error),
    scoresIncludeFailure: failedRun.task.scores.some((row) => row.failed),
    bestIsSuccess: failedRun.task.best_model === 'Alpha',
    failedNotChosen: failedRow?.chosen === false,
    failedNotScored: (casseAfter?.tasks_completed ?? 1) === 0,
    chatMemory,
    historyRoles,
    cancelAccepted,
    cancelledPartial: Boolean(cancelledRow?.output.trim()),
    cancelledError: /arrêtée/.test(cancelledRow?.error ?? ''),
    cancelledNotChosen: cancelledRow?.chosen === false,
    cancelBestIsSuccess: cancelledRun.task.best_model === 'Alpha',
    soloStop: soloStopped.stopped === true && soloPartial,
    soloStored,
    soloSurvivesReload,
    judgeStopped,
    judgeStopMs,
    chatJudgeStopped,
    usageCalls: stats.usage.calls,
    budgetBlocked,
    retry429,
    memoryOk,
    expertPrompt,
    expertSampling,
    writeMs,
  };

  const ok =
    checks.taskAnswers === 2 &&
    checks.taskSource === 'juge' &&
    Boolean(checks.taskJudge) &&
    checks.chatAnswers === 2 &&
    checks.generation === 2 &&
    checks.tasksProcessed === 3 &&
    checks.chatStored === 4 &&
    checks.modelsScored >= 2 &&
    checks.deltaEvents > 4 &&
    checks.streamMatchesTask &&
    checks.streamMatchesChat &&
    checks.partialKept &&
    checks.partialHasError &&
    checks.scoresIncludeFailure &&
    checks.bestIsSuccess &&
    checks.failedNotChosen &&
    checks.failedNotScored &&
    checks.chatMemory &&
    checks.cancelAccepted &&
    checks.cancelledPartial &&
    checks.cancelledError &&
    checks.cancelledNotChosen &&
    checks.cancelBestIsSuccess &&
    checks.soloStop &&
    checks.soloStored &&
    checks.soloSurvivesReload &&
    checks.judgeStopped &&
    checks.chatJudgeStopped &&
    checks.usageCalls > 5 &&
    checks.budgetBlocked &&
    checks.retry429 &&
    checks.memoryOk &&
    checks.expertPrompt &&
    checks.expertSampling &&
    checks.writeMs < 60;

  process.stdout.write(`E2E ${JSON.stringify({ ok, ...checks })}\n`);

  await new Promise((resolve) => server.close(resolve));
  fs.rmSync(dir, { recursive: true, force: true });
  process.exit(ok ? 0 : 1);
}

main().catch((err) => {
  process.stdout.write(`E2E ${JSON.stringify({ ok: false, error: err.message })}\n`);
  server.close();
  process.exit(1);
});
