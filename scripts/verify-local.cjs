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
const memory = require('../electron/memory.cjs');

const requestedPort = Number(process.env.NEXUS_VERIFY_LOCAL_PORT) || 0;
let lastRequest = null;
let lastBody = null;
let lastJudgeBody = null;
const lastByModel = new Map();
const LONG_CODE = Array.from(
  { length: 300 },
  (_, index) => `const ligne_${String(index).padStart(3, '0')} = ${index}; // code complet`,
).join('\n');
let judgeHold = false;
let judgeSeen = false;
let limiteHits = 0;
let memorySeen = false;
const doubleQuotaFirst = [];
const doubleRetryStarts = [];
let doubleActive = 0;
let doubleMaxActive = 0;
let doubleSuccess = 0;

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
    if (!isJudge && system.includes('azur-42')) memorySeen = true;
    if (!isJudge) {
      lastRequest = payload.messages ?? [];
      lastBody = payload;
      lastByModel.set(payload.model, payload);
    }
    if (isJudge) {
      lastJudgeBody = payload;
      if (judgeHold) {
        judgeSeen = true;
        return;
      }
    }
    // Deux modeles refusent leur premier appel en meme temps : le parallelisme doit baisser.
    if (
      (payload.model === 'limite-a' || payload.model === 'limite-b') &&
      payload.stream === true
    ) {
      if (!doubleQuotaFirst.some((row) => row.model === payload.model)) {
        doubleQuotaFirst.push({ model: payload.model, at: Date.now() });
        res.writeHead(429, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: { message: 'Too many parallel requests' } }));
        return;
      }
      doubleActive += 1;
      doubleMaxActive = Math.max(doubleMaxActive, doubleActive);
      doubleRetryStarts.push({ model: payload.model, at: Date.now() });
      setTimeout(() => {
        doubleActive -= 1;
        if (res.writableEnded || res.destroyed) return;
        doubleSuccess += 1;
        const content = `Reponse de ${payload.model} apres 429`;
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
      }, 120);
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
    if (payload.model === 'long' && payload.stream === true) {
      res.writeHead(200, {
        'Content-Type': 'text/event-stream',
        'Cache-Control': 'no-cache',
        Connection: 'keep-alive',
      });
      for (const line of LONG_CODE.split('\n')) {
        const chunk = line + String.fromCharCode(10);
        res.write(
          `data: ${JSON.stringify({ choices: [{ delta: { content: chunk } }] })}\n\n`,
        );
      }
      res.write('data: [DONE]\n\n');
      res.end();
      return;
    }

    const content = isJudge
      ? JSON.stringify({
          scores: [
            { index: 1, score: 61 },
            { index: 2, score: 93 },
          ],
        })
      : system.includes('azur-42')
        ? 'Memoire retrouvee : azur-42.'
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
  await new Promise((resolve) => server.listen(requestedPort, '127.0.0.1', resolve));
  const address = server.address();
  const port = address && typeof address !== 'string' ? address.port : requestedPort;

  await store.init({ dir, encrypt: (v) => v, decrypt: (v) => v });
  store.saveSettings({
    baseUrl: `http://127.0.0.1:${port}/v1`,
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
  await store.flush();
  await store.init({ dir, encrypt: (value) => value, decrypt: (value) => value });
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

  // Meme arret pour le chat : la question et les reponses doivent rester.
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
  // La question et les reponses deja recues doivent rester dans l'historique.
  const chatJudgeSaved = store.listChat(2);
  const chatJudgeStopped =
    judgeSeen &&
    chatJudgeCancel &&
    chatJudgeRun.stopped === true &&
    chatJudgeRun.userMsg?.content === 'Test arret du juge en chat' &&
    chatJudgeRun.agentMsg?.score_source === 'heuristique' &&
    chatJudgeRun.agentMsg?.judge_model === '' &&
    Boolean(chatJudgeRun.agentMsg?.content.trim()) &&
    chatJudgeRun.results.filter((row) => !row.failed && row.output.trim()).length >= 2 &&
    store.listChat(500).length === chatBeforeJudgeStop + 2 &&
    chatJudgeSaved.length === 2 &&
    chatJudgeSaved[0]?.role === 'user' &&
    chatJudgeSaved[0]?.content === 'Test arret du juge en chat' &&
    chatJudgeSaved[1]?.role === 'agent' &&
    chatJudgeSaved[1]?.content === chatJudgeRun.agentMsg?.content;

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
  await store.flush();
  const benchStart = Date.now();
  for (let index = 0; index < 20; index += 1) {
    store.addTask({
      id: `bench-${index}`,
      prompt: 'mesure '.repeat(150),
      created_at: new Date().toISOString(),
    });
  }
  const writeMs = Math.round(((Date.now() - benchStart) / 20) * 10) / 10;
  await store.flush();

  // Plafond : une limite a 1 appel doit bloquer la tache suivante.
  store.saveSettings({ dailyCallLimit: 1, dailyTokenLimit: 0 });
  let budgetBlocked = false;
  try {
    await core.runTask(store, { prompt: 'Test budget', runId: 'run-budget' }, {});
  } catch (err) {
    budgetBlocked = err?.code === 'BUDGET' && /appels/.test(err?.message || '');
  }
  // Le plafond de jetons bloque aussi, meme avec la limite de sortie plus haute.
  store.saveSettings({ dailyCallLimit: 0, dailyTokenLimit: 1 });
  let budgetTokensBlocked = false;
  try {
    await core.runTask(store, { prompt: 'Test budget jetons', runId: 'run-budget-tokens' }, {});
  } catch (err) {
    budgetTokensBlocked = err?.code === 'BUDGET' && /jetons/.test(err?.message || '');
  }

  // Deux modeles prennent un 429 dans le meme lot : le parallelisme doit baisser a 1,
  // puis les deux reponses doivent arriver.
  const doubleA = store.createModel({
    name: 'Double A',
    provider: 'Local',
    api_model: 'limite-a',
    temperature: 0.5,
  });
  const doubleB = store.createModel({
    name: 'Double B',
    provider: 'Local',
    api_model: 'limite-b',
    temperature: 0.5,
  });
  for (const model of store.listModels()) {
    const keep = model.id === doubleA.id || model.id === doubleB.id;
    store.updateModel(model.id, { status: keep ? 'active' : 'inactive' });
  }
  store.saveSettings({ dailyCallLimit: 0, dailyTokenLimit: 0, autoJudge: false, maxParallel: 2 });
  const doubleRun = await core.runTask(
    store,
    { prompt: 'Test double 429', runId: 'run-429-double' },
    {},
  );
  const doubleRows = doubleRun.results;
  const doubleMaxActiveFirst = doubleMaxActive;
  const doubleSuccessFirst = doubleSuccess;
  const doubleFirstTimes = doubleQuotaFirst.map((row) => row.at);
  const doubleRetryTimes = doubleRetryStarts.map((row) => row.at);
  const double429 =
    doubleQuotaFirst.length === 2 &&
    new Set(doubleQuotaFirst.map((row) => row.model)).size === 2 &&
    doubleFirstTimes.length === 2 &&
    Math.max(...doubleFirstTimes) - Math.min(...doubleFirstTimes) < 500;
  const doubleParallelism =
    doubleRetryTimes.length === 2 &&
    Math.min(...doubleRetryTimes) > Math.max(...doubleFirstTimes) &&
    doubleMaxActiveFirst === 1;
  const doubleAnswers =
    doubleRun.task.status === 'completed' &&
    doubleRows.length === 2 &&
    doubleRows.every((row) => !row.failed && Boolean(row.output.trim())) &&
    new Set(doubleRows.map((row) => row.model_id)).size === 2;

  // Apres plusieurs taches reussies, la limite remonte : deux appels repartent ensemble.
  for (let index = 0; index < 3; index += 1) {
    const warmup = await core.runTask(
      store,
      { prompt: `Test reprise ${index}`, runId: `run-recovery-${index}` },
      {},
    );
    if (warmup.task.status !== 'completed') throw new Error('Tâche de reprise non terminée.');
  }
  doubleMaxActive = 0;
  doubleActive = 0;
  doubleSuccess = 0;
  doubleRetryStarts.length = 0;
  const recoveredRun = await core.runTask(
    store,
    { prompt: 'Test reprise du parallelisme', runId: 'run-recovery-probe' },
    {},
  );
  const parallelRecovered =
    recoveredRun.task.status === 'completed' &&
    recoveredRun.results.length === 2 &&
    recoveredRun.results.every((row) => !row.failed && Boolean(row.output.trim())) &&
    doubleMaxActive === 2 &&
    doubleSuccess === 2;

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

  // Memoire Obsidian : une note recente sert de contexte, puis la tache ecrit sa note.
  const vaultDir = path.join(dir, 'vault-memoire');
  store.saveSettings({ obsidianEnabled: true, obsidianVault: vaultDir });
  await memory.rememberTask(store.getSettings(), {
    id: 'memoire-seed-0001',
    prompt: 'Quel est le code secret ?',
    category: 'general',
    status: 'completed',
    best_model: 'Alpha',
    consensus_response: 'Le code secret est azur-42.',
    scores: [{ name: 'Alpha', output: 'Le code secret est azur-42.' }],
    created_at: '2026-12-14T08:00:00.000Z',
  });
  memorySeen = false;
  const memoryChat = await core.runChat(
    store,
    { message: 'Quel est le code secret ?', runId: 'run-memory-chat' },
    {},
  );
  const memoryLast = store.listChat(2);
  const memoryRead =
    memorySeen &&
    /azur-42/.test(memoryChat.agentMsg.content) &&
    memoryLast.length === 2 &&
    memoryLast[0]?.role === 'user' &&
    memoryLast[0]?.content === 'Quel est le code secret ?' &&
    memoryLast[1]?.content === memoryChat.agentMsg.content;

  await core.runTask(store, { prompt: 'Note mémoire de test', runId: 'run-memory' }, {});
  await memory.flush();
  const noteFiles = fs.readdirSync(path.join(vaultDir, '40_Taches'));
  const memoryIndex = fs.readFileSync(path.join(vaultDir, '00_CORTEX_INDEX.md'), 'utf8');
  const memoryOk =
    noteFiles.length === 2 &&
    noteFiles.every((file) => memoryIndex.includes(file.replace(/\.md$/, '')));

  // Mode expert : le prompt complet s'ajoute, mais chaque modele garde sa temperature.
  // Deux temperatures hors de l'ancienne plage 0,3-0,5 prouvent que le mode expert ne les borne plus.
  const allModels = store.listModels();
  const temperatureAlpha = allModels.find((model) => model.api_model === 'alpha');
  const temperatureBeta = allModels.find((model) => model.api_model === 'beta');
  for (const model of allModels) {
    store.updateModel(model.id, {
      status:
        model.api_model === 'alpha' || model.api_model === 'beta' ? 'active' : 'inactive',
    });
  }
  store.updateModel(temperatureAlpha.id, { temperature: 0.2 });
  store.updateModel(temperatureBeta.id, { temperature: 0.9 });
  store.saveSettings({ autoJudge: false, maxParallel: 2 });
  lastByModel.clear();
  await core.runTask(
    store,
    { prompt: 'Test temperatures expertes', runId: 'run-expert-temp' },
    {},
  );
  const expertA = lastByModel.get('alpha');
  const expertB = lastByModel.get('beta');
  const expertPrompt = /noyau cognitif/i.test(lastBody?.messages?.[0]?.content || '');
  const expertSampling =
    expertA?.temperature === 0.2 &&
    expertB?.temperature === 0.9 &&
    [expertA, expertB].every(
      (body) =>
        body?.top_p === 0.9 &&
        body?.presence_penalty === 0 &&
        body?.frequency_penalty === 0,
    );

  // Sortie longue : en mode expert, la limite monte a 4096 jetons et le texte arrive entier.
  store.createModel({ name: 'Long', provider: 'Local', api_model: 'long', temperature: 0.2 });
  for (const model of store.listModels()) {
    store.updateModel(model.id, {
      status: model.api_model === 'long' ? 'active' : 'inactive',
    });
  }
  store.saveSettings({ expertMode: true, autoJudge: false, maxParallel: 1 });
  lastByModel.clear();
  const longTask = await core.runTask(
    store,
    { prompt: 'Donne un long fichier de code complet', runId: 'run-long' },
    { onDelta },
  );
  const longTaskRow = longTask.results[0];
  const longTaskBody = lastByModel.get('long');
  const longTaskText = longTaskRow?.output ?? '';
  const longTaskOk =
    longTaskBody?.max_tokens === 4096 &&
    longTaskText === LONG_CODE &&
    longTaskText.length > 9000 &&
    (received.get(`run-long:${longTaskRow?.model_id}`) ?? '').trim() === LONG_CODE;

  lastByModel.clear();
  const longChat = await core.runChat(
    store,
    { message: 'Donne le meme fichier de code complet', runId: 'run-long-chat' },
    { onDelta },
  );
  const longChatRow = longChat.results[0];
  const longChatBody = lastByModel.get('long');
  const longChatText = longChat.agentMsg.content;
  const longChatOk =
    longChatBody?.max_tokens === 4096 &&
    longChatText === LONG_CODE &&
    longChatText.length > 9000 &&
    (received.get(`run-long-chat:${longChatRow?.model_id}`) ?? '').trim() === LONG_CODE;

  // Hors mode expert, la limite est de 1400 jetons pour une tache et pour le chat.
  for (const model of store.listModels()) {
    store.updateModel(model.id, {
      status: model.api_model === 'alpha' ? 'active' : 'inactive',
    });
  }
  store.saveSettings({ expertMode: false, autoJudge: false, maxParallel: 1 });
  lastByModel.clear();
  await core.runTask(store, { prompt: 'Test limite normale', runId: 'run-normal-limit' }, {});
  const normalTaskLimit = lastByModel.get('alpha')?.max_tokens;
  lastByModel.clear();
  await core.runChat(store, { message: 'Test limite normale chat', runId: 'run-normal-chat-limit' }, {});
  const normalChatLimit = lastByModel.get('alpha')?.max_tokens;
  const normalLimitOk = normalTaskLimit === 1400 && normalChatLimit === 1400;

  // Le juge garde sa limite, meme en mode expert.
  for (const model of store.listModels()) {
    const keep = ['alpha', 'beta', 'judge'].includes(model.api_model);
    store.updateModel(model.id, { status: keep ? 'active' : 'inactive' });
  }
  // Le juge configure reste hors du lot : tous les autres modeles actifs repondent.
  const configuredJudge = store.listModels().find((model) => model.api_model === 'judge');
  store.saveSettings({
    expertMode: true,
    autoJudge: true,
    judgeModel: configuredJudge.id,
    maxParallel: 2,
  });
  lastJudgeBody = null;
  lastByModel.clear();
  const judgeTask = await core.runTask(
    store,
    { prompt: 'Test juge inchange', runId: 'run-judge-limit' },
    {},
  );
  const judgeLimitOk =
    lastJudgeBody?.max_tokens === 500 &&
    lastJudgeBody?.model === 'judge' &&
    Boolean(lastByModel.get('alpha')) &&
    Boolean(lastByModel.get('beta')) &&
    judgeTask.results.filter((row) => !row.failed).length === 2;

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
    budgetTokensBlocked,
    retry429,
    double429,
    doubleParallelism,
    doubleAnswers,
    doubleFirstHits: doubleQuotaFirst.length,
    doubleRetryHits: doubleRetryTimes.length,
    doubleMaxActive: doubleMaxActiveFirst,
    doubleSuccess: doubleSuccessFirst,
    parallelRecovered,
    recoveredMaxActive: doubleMaxActive,
    recoveredSuccess: doubleSuccess,
    memoryOk,
    memoryRead,
    expertPrompt,
    expertSampling,
    longTaskOk,
    longTaskLimit: longTaskBody?.max_tokens,
    longTaskChars: longTaskText.length,
    longChatOk,
    longChatLimit: longChatBody?.max_tokens,
    normalTaskLimit,
    normalChatLimit,
    normalLimitOk,
    judgeLimitOk,
    writeMs,
  };

  const ok =
    checks.taskAnswers === 2 &&
    checks.taskSource === 'juge' &&
    Boolean(checks.taskJudge) &&
    checks.chatAnswers === 2 &&
    checks.generation === 2 &&
    checks.tasksProcessed === 3 &&
    checks.chatStored === 6 &&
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
    checks.budgetTokensBlocked &&
    checks.retry429 &&
    checks.double429 &&
    checks.doubleParallelism &&
    checks.doubleAnswers &&
    checks.parallelRecovered &&
    checks.memoryOk &&
    checks.memoryRead &&
    checks.expertPrompt &&
    checks.expertSampling &&
    checks.longTaskOk &&
    checks.longChatOk &&
    checks.normalLimitOk &&
    checks.judgeLimitOk &&
    checks.writeMs < 60;

  process.stdout.write(`E2E ${JSON.stringify({ ok, ...checks })}\n`);

  await memory.flush();
  await store.flush();
  await new Promise((resolve) => server.close(resolve));
  fs.rmSync(dir, { recursive: true, force: true });
  process.exit(ok ? 0 : 1);
}

main().catch((err) => {
  process.stdout.write(`E2E ${JSON.stringify({ ok: false, error: err.message })}\n`);
  server.close();
  process.exit(1);
});
