/**
 * Test reel du mode expert avec le fournisseur configure dans l'application.
 * Usage : npx electron scripts/live-expert-check.cjs
 * Tous les modeles actifs repondent ; un juge choisit la reponse la plus pertinente.
 * La cle API n'est jamais affichee. Le store reel n'est pas modifie.
 */
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { app, safeStorage } = require('electron');

const store = require('../electron/store.cjs');
const core = require('../electron/core.cjs');

const CODE_PROMPT =
  "Écris un module JavaScript complet pour grouper un tableau par clé (fonction groupBy), " +
  'avec deux cas limites et un test. Donne uniquement le code, sans explication.';
const ANALYSIS_PROMPT =
  "Analyse en 5 points maximum les risques d'une migration vers un fournisseur d'IA unique. " +
  'Sois direct, sans introduction ni conclusion.';
const MAX_PER_TASK = 6;

function finish(result, code) {
  process.stdout.write(`LIVE_EXPERT ${JSON.stringify(result)}\n`, () => process.exit(code));
}

function findDataDir() {
  let root = '';
  try {
    root = app.getPath('appData');
  } catch {
    return '';
  }
  let entries = [];
  try {
    entries = fs.readdirSync(root, { withFileTypes: true });
  } catch {
    return '';
  }
  const found = [];
  for (const entry of entries) {
    if (!entry.isDirectory() || !/nexus/i.test(entry.name)) continue;
    const dir = path.join(root, entry.name);
    const file = path.join(dir, 'nexus-01-data.json');
    try {
      if (!fs.statSync(file).isFile()) continue;
      found.push({ dir, mtime: fs.statSync(file).mtimeMs });
    } catch {
      /* pas de donnees ici */
    }
  }
  found.sort((a, b) => b.mtime - a.mtime);
  return found[0]?.dir ?? '';
}

const direct = (text) =>
  !/^(bien sûr|bien sur|voici|je vais|en tant que|avec plaisir|certainement|d'accord)/i.test(text);

function codeStyle(text) {
  const fences = (text.match(/```/g) || []).length;
  return {
    chars: text.length,
    direct: direct(text),
    complete:
      text.length > 0 &&
      /groupBy/.test(text) &&
      /(function|const|=>|class)/.test(text) &&
      fences % 2 === 0,
  };
}

function analysisStyle(text) {
  const plain = text.replace(/\*\*/g, '').replace(/^#+\s*/gm, '');
  const items = (plain.match(/(^|\n)\s*(?:\d+[.)]|[-*])\s+/g) || []).length;
  return {
    chars: text.length,
    direct: direct(text),
    structured: items >= 3,
    items,
  };
}

function paramsView(rows) {
  return rows.map((row) => ({
    model: row.model,
    temperature: row.temperature,
    top_p: row.top_p,
    presence_penalty: row.presence_penalty,
    frequency_penalty: row.frequency_penalty,
    max_tokens: row.max_tokens,
    stream: row.stream,
    expert: row.expert,
    judge: row.judge,
  }));
}

function rankingOk(task) {
  const scored = task.results.filter((row) => !row.failed);
  if (scored.length === 0) return false;
  const top = Math.max(...scored.map((row) => Number(row.score) || 0));
  const chosen = scored.filter((row) => row.chosen);
  return (
    chosen.length === 1 &&
    Number(chosen[0].score) === top &&
    task.task.best_model === chosen[0].name
  );
}

async function main() {
  await app.whenReady();
  let encrypt = null;
  let decrypt = null;
  try {
    if (await safeStorage.isAsyncEncryptionAvailable()) {
      encrypt = async (value) => (await safeStorage.encryptStringAsync(value)).toString('base64');
      decrypt = async (value) => {
        const out = await safeStorage.decryptStringAsync(Buffer.from(value, 'base64'));
        if (typeof out === 'string') return out;
        return { result: out?.result ?? '', shouldReEncrypt: out?.shouldReEncrypt === true };
      };
    }
  } catch {
    /* le store en clair reste lisible */
  }

  const realDir = findDataDir();
  if (!realDir) {
    return {
      ok: false,
      error: "Aucune donnée NEXUS-01 trouvée. Lancez l'application et vérifiez le fournisseur.",
    };
  }
  const opened = await store.init({ dir: realDir, decrypt });
  if (opened.status !== 'ready') {
    return { ok: false, error: `Données locales illisibles (${opened.reason ?? 'inconnu'}).` };
  }

  const realSettings = store.getSettings();
  const active = store.listModels().filter((model) => model.status === 'active');
  if (!realSettings.apiKey) {
    return { ok: false, error: 'Aucune clé API utilisable. Vérifiez-la dans Paramètres.' };
  }
  if (!realSettings.baseUrl) {
    return { ok: false, error: 'Aucune adresse de fournisseur. Vérifiez Paramètres.' };
  }
  if (active.length === 0) {
    return { ok: false, error: 'Aucun modèle actif. Activez un modèle dans le Hub.' };
  }

  const configuredJudge = active.find((model) => model.id === realSettings.judgeModel);
  let judgeReal = null;
  let judgeSource = 'none';
  let answerReal = active;
  if (configuredJudge && active.length > 1) {
    judgeReal = configuredJudge;
    judgeSource = 'configured';
    answerReal = active.filter((model) => model.id !== judgeReal.id);
  } else if (!configuredJudge && active.length >= 2) {
    // Sans juge configure, le modele actif le moins pondere sert de juge :
    // tous les autres modeles actifs repondent.
    const ordered = [...active].sort(
      (a, b) => (Number(a.weight) || 1) - (Number(b.weight) || 1),
    );
    judgeReal = ordered[0];
    judgeSource = 'auto-test';
    answerReal = active.filter((model) => model.id !== judgeReal.id);
  }

  const testDir = fs.mkdtempSync(path.join(os.tmpdir(), 'nexus-live-expert-'));
  const requests = [];
  const realFetch = globalThis.fetch;
  let result;

  try {
    await store.init({ dir: testDir, encrypt, decrypt });
    const tempAnswers = answerReal.map((real) => ({
      real,
      temp: store.createModel({
        name: real.name,
        provider: real.provider,
        api_model: real.api_model,
        specialty: real.specialty,
        temperature: Number(real.temperature) || 0.4,
      }),
    }));
    let tempJudge = null;
    if (judgeReal) {
      tempJudge = store.createModel({
        name: judgeReal.name,
        provider: judgeReal.provider,
        api_model: judgeReal.api_model,
        specialty: judgeReal.specialty,
        temperature: Number(judgeReal.temperature) || 0.4,
      });
    }
    const maxParallel = Math.max(1, Math.min(MAX_PER_TASK, tempAnswers.length));
    store.saveSettings({
      baseUrl: realSettings.baseUrl,
      apiKey: realSettings.apiKey,
      timeoutMs: Math.min(180000, Math.max(60000, Number(realSettings.timeoutMs) || 60000)),
      maxParallel,
      autoJudge: Boolean(tempJudge),
      judgeModel: tempJudge ? tempJudge.id : '',
      expertMode: true,
      dailyCallLimit: 0,
      dailyTokenLimit: 0,
    });

    globalThis.fetch = async (url, init = {}) => {
      if (typeof init.body === 'string' && String(url).includes('/chat/completions')) {
        try {
          const body = JSON.parse(init.body);
          const system = String(body.messages?.[0]?.content ?? '');
          const user =
            [...(body.messages ?? [])]
              .reverse()
              .find((message) => message.role === 'user')?.content ?? '';
          requests.push({
            model: body.model,
            temperature: body.temperature,
            top_p: body.top_p,
            presence_penalty: body.presence_penalty,
            frequency_penalty: body.frequency_penalty,
            max_tokens: body.max_tokens,
            stream: body.stream,
            expert: /noyau cognitif/i.test(system),
            judge: /évaluateur impartial/i.test(system),
            user: String(user),
          });
        } catch {
          /* corps inattendu : le fournisseur décidera */
        }
      }
      return realFetch(url, init);
    };

    process.stdout.write(
      `LIVE_EXPERT_START ${JSON.stringify({
        provider: new URL(realSettings.baseUrl).host,
        activeModels: active.map((model) => model.name),
        answerModels: answerReal.map((model) => model.name),
        judge: judgeReal?.name ?? null,
        judgeSource,
        maxParallel,
      })}\n`,
    );

    const codeTask = await core.runTask(
      store,
      { prompt: CODE_PROMPT, runId: 'live-expert-code' },
      {},
    );
    process.stdout.write('LIVE_EXPERT_PROGRESS code\n');
    const analysisTask = await core.runTask(
      store,
      { prompt: ANALYSIS_PROMPT, runId: 'live-expert-analysis' },
      {},
    );
    process.stdout.write('LIVE_EXPERT_PROGRESS analysis\n');

    const codeText = String(codeTask.task.consensus_response || '').trim();
    const analysisText = String(analysisTask.task.consensus_response || '').trim();
    const answerRowsFor = (prompt) =>
      requests.filter((row) => !row.judge && row.user === prompt);
    const judgeRowsFor = (prompt) =>
      requests.filter((row) => row.judge && row.user.includes(prompt.slice(0, 60)));
    const codeRows = answerRowsFor(CODE_PROMPT);
    const analysisRows = answerRowsFor(ANALYSIS_PROMPT);
    const judgeRows = requests.filter((row) => row.judge);

    const answerParamsOk = (rows) => {
      if (rows.length < tempAnswers.length) return false;
      const seen = new Set();
      for (const row of rows) {
        const entry = tempAnswers.find((item) => item.temp.api_model === row.model);
        if (!entry) return false;
        if (row.temperature !== Number(entry.temp.temperature)) return false;
        if (
          row.top_p !== 0.9 ||
          row.presence_penalty !== 0 ||
          row.frequency_penalty !== 0 ||
          row.max_tokens !== 4096 ||
          row.stream !== true ||
          row.expert !== true ||
          row.judge !== false
        ) {
          return false;
        }
        seen.add(row.model);
      }
      return tempAnswers.every((item) => seen.has(item.temp.api_model));
    };

    const codeParamsOk = answerParamsOk(codeRows);
    const analysisParamsOk = answerParamsOk(analysisRows);
    const judgeLimitOk =
      judgeRows.length === 0 ||
      judgeRows.every(
        (row) =>
          row.model === tempJudge?.api_model &&
          row.temperature === 0 &&
          row.max_tokens === 500 &&
          row.expert === false &&
          row.judge === true &&
          row.stream !== true,
      );

    const modelRows = (task, prompt, kind) => {
      const rows = answerRowsFor(prompt);
      return tempAnswers.map(({ real, temp }) => {
        const answer = task.results.find((row) => row.model_id === temp.id);
        const text = String(answer?.output || '').trim();
        const calls = rows.filter((row) => row.model === temp.api_model).length;
        const style =
          kind === 'code'
            ? { complete: codeStyle(text).complete }
            : { structured: analysisStyle(text).structured, items: analysisStyle(text).items };
        return {
          name: real.name,
          api_model: real.api_model,
          calls,
          ok: Boolean(answer) && !answer.failed && !answer.error,
          score: answer?.score ?? null,
          chosen: Boolean(answer?.chosen),
          chars: text.length,
          direct: text ? direct(text) : false,
          ...style,
          ...(answer?.error ? { error: answer.error } : {}),
        };
      });
    };

    const judgeUsed = (task, prompt) => {
      const expected =
        Boolean(tempJudge) &&
        task.results.filter((row) => !row.failed && !row.error).length >= 2;
      if (!expected) return { expected: false, used: true, calls: 0 };
      const calls = judgeRowsFor(prompt).length;
      return {
        expected: true,
        used:
          calls >= 1 &&
          task.task.score_source === 'juge' &&
          task.task.judge_model === judgeReal.name &&
          task.results[0]?.score_source === 'juge',
        calls,
      };
    };

    const codeJudge = judgeUsed(codeTask, CODE_PROMPT);
    const analysisJudge = judgeUsed(analysisTask, ANALYSIS_PROMPT);
    const judgeCalls = judgeRows.length;
    const judgeExpected = codeJudge.expected || analysisJudge.expected;
    const judgeOk =
      judgeLimitOk &&
      (!judgeExpected ||
        (codeJudge.used && analysisJudge.used && codeJudge.calls >= 1 && analysisJudge.calls >= 1));
    const codeModelsOk = codeTask.results.filter((row) => !row.failed && !row.error).length === tempAnswers.length;
    const analysisModelsOk =
      analysisTask.results.filter((row) => !row.failed && !row.error).length === tempAnswers.length;
    const codeAllCalled =
      tempAnswers.length > 0 &&
      tempAnswers.every((item) => codeRows.some((row) => row.model === item.temp.api_model));
    const analysisAllCalled =
      tempAnswers.length > 0 &&
      tempAnswers.every((item) => analysisRows.some((row) => row.model === item.temp.api_model));
    const allModelsUsed =
      tempAnswers.length <= MAX_PER_TASK &&
      codeModelsOk &&
      analysisModelsOk &&
      codeAllCalled &&
      analysisAllCalled;

    const codeReport = {
      status: codeTask.task.status,
      bestModel: codeTask.task.best_model,
      scoreSource: codeTask.task.score_source,
      judgeModel: codeTask.task.judge_model,
      ...codeStyle(codeText),
      rankingOk: rankingOk(codeTask),
      judge: codeJudge,
      models: modelRows(codeTask, CODE_PROMPT, 'code'),
      params: paramsView(codeRows),
      judgeParams: paramsView(judgeRowsFor(CODE_PROMPT)),
      head: codeText.slice(0, 300),
      tail: codeText.slice(-180),
    };
    const analysisReport = {
      status: analysisTask.task.status,
      bestModel: analysisTask.task.best_model,
      scoreSource: analysisTask.task.score_source,
      judgeModel: analysisTask.task.judge_model,
      ...analysisStyle(analysisText),
      rankingOk: rankingOk(analysisTask),
      judge: analysisJudge,
      models: modelRows(analysisTask, ANALYSIS_PROMPT, 'analysis'),
      params: paramsView(analysisRows),
      judgeParams: paramsView(judgeRowsFor(ANALYSIS_PROMPT)),
      head: analysisText.slice(0, 360),
    };

    const checks = {
      allModelsUsed,
      codeParamsOk,
      analysisParamsOk,
      judgeLimitOk,
      judgeUsed: judgeOk,
      rankingOk: codeReport.rankingOk && analysisReport.rankingOk,
      codeStyleOk: codeReport.direct && codeReport.complete,
      analysisStyleOk: analysisReport.direct && analysisReport.structured,
    };
    const ok =
      Object.values(checks).every(Boolean) &&
      codeTask.task.status === 'completed' &&
      analysisTask.task.status === 'completed';

    result = {
      ok,
      provider: new URL(realSettings.baseUrl).host,
      activeModels: active.map((model) => model.name),
      answerModels: answerReal.map((model) => model.name),
      judge: {
        name: judgeReal?.name ?? null,
        api_model: judgeReal?.api_model ?? null,
        source: judgeSource,
        calls: judgeCalls,
        expected: judgeExpected,
      },
      checks,
      code: codeReport,
      analysis: analysisReport,
      maxParallel,
      maxPerTask: MAX_PER_TASK,
    };
  } catch (err) {
    result = { ok: false, error: err?.message || String(err) };
  } finally {
    globalThis.fetch = realFetch;
    try {
      await store.flush();
    } catch {
      /* nettoyage best effort */
    }
    try {
      fs.rmSync(testDir, { recursive: true, force: true });
    } catch {
      /* nettoyage best effort */
    }
  }
  return result;
}

main()
  .then((result) => finish(result, result.ok ? 0 : 1))
  .catch((err) => finish({ ok: false, error: err?.message || String(err) }, 1));
