/**
 * Test facultatif contre un vrai fournisseur compatible OpenAI.
 * La cle n'est jamais ecrite sur le disque ni dans le projet : elle vient de
 * NEXUS_LIVE_API_KEY. Exemple :
 *   NEXUS_LIVE_URL=https://exemple/v1 NEXUS_LIVE_API_KEY=sk-... npm run verify:live
 */
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const store = require('../electron/store.cjs');
const core = require('../electron/core.cjs');
const ai = require('../electron/ai.cjs');

const baseUrl = String(process.env.NEXUS_LIVE_URL || '').replace(/\/+$/, '');
const apiKey = String(process.env.NEXUS_LIVE_API_KEY || '');
const timeoutMs = 60000;

function finish(result, code) {
  process.stdout.write(`LIVE ${JSON.stringify(result)}\n`);
  process.exit(code);
}

async function main() {
  if (!baseUrl || !apiKey) {
    finish({ ok: false, error: 'NEXUS_LIVE_URL et NEXUS_LIVE_API_KEY sont requis.' }, 2);
    return;
  }

  const ids = await ai.listModels({ baseUrl, apiKey, timeoutMs: 20000 });
  if (ids.length === 0) {
    finish({ ok: false, error: 'Aucun modele liste par le fournisseur.' }, 1);
    return;
  }

  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'nexus-live-'));
  await store.init({ dir });
  // Deux modeles en parallele et un juge : sous la limite de 3 requetes de ce fournisseur.
  store.saveSettings({ baseUrl, apiKey, maxParallel: Math.min(2, ids.length), autoJudge: true, timeoutMs });
  for (const id of ids.slice(0, 3)) {
    store.createModel({
      name: id.slice(0, 40),
      provider: 'Live',
      api_model: id.slice(0, 120),
      temperature: 0.4,
    });
  }

  const deltas = [];
  const onDelta = (event) => deltas.push(event);

  const task = await core.runTask(
    store,
    { prompt: 'Explique en une phrase pourquoi le ciel est bleu.', runId: 'live-task' },
    { onDelta },
  );
  const successes = task.results.filter((row) => !row.failed);
  const failures = task.results
    .filter((row) => row.failed)
    .map((row) => ({ name: row.name, error: row.error, partial: row.output.slice(0, 80) }));
  const streamOk = successes.every((row) => {
    const received = deltas
      .filter((event) => event.runId === 'live-task' && event.model_id === row.model_id)
      .map((event) => event.delta)
      .join('');
    return received.trim() === row.output.trim();
  });

  await core.runChat(store, { message: 'Je m’appelle Sam. Réponds en une phrase.', runId: 'live-chat-1' }, { onDelta });
  const second = await core.runChat(
    store,
    { message: 'Quel est mon prénom ? Réponds en un mot.', runId: 'live-chat-2' },
    { onDelta },
  );

  // Arret reel en plein flux : le texte deja recu doit rester.
  let release = () => {};
  let sawDelta = false;
  const firstDelta = new Promise((resolve) => {
    release = resolve;
  });
  const stopPromise = core.runTask(
    store,
    { prompt: 'Écris un texte de 400 mots sur les océans.', runId: 'live-stop' },
    {
      onDelta: (event) => {
        onDelta(event);
        if (event.runId !== 'live-stop') return;
        sawDelta = true;
        if (event.delta.trim().length >= 3) release();
      },
    },
  );
  await Promise.race([firstDelta, new Promise((resolve) => setTimeout(resolve, 15000))]);
  await new Promise((resolve) => setTimeout(resolve, 700));
  const cancelAccepted = core.cancelRun('live-stop').ok;
  let stopped = null;
  try {
    stopped = await stopPromise;
  } catch {
    stopped = null;
  }
  const stoppedRow = stopped?.results.find((row) => row.failed);
  const cancelPartial = Boolean(
    stopped?.results.some((row) => row.failed && row.output.trim()),
  );
  // Certains modeles repondent en un seul bloc : aucune partielle n'existe alors avant la fin.
  const cancelBuffered = !sawDelta;

  const chatAnswer = second.agentMsg.content;
  const ok =
    successes.length > 0 &&
    streamOk &&
    chatAnswer.trim().length > 0 &&
    task.task.consensus_response.trim().length > 0 &&
    cancelAccepted &&
    (cancelPartial || cancelBuffered);

  fs.rmSync(dir, { recursive: true, force: true });

  finish(
    {
      ok,
      baseUrl,
      models: ids.length,
      used: task.results.map((row) => row.name),
      answers: successes.length,
      failures,
      judge: task.task.judge_model,
      source: task.task.score_source,
      deltas: deltas.filter((event) => event.runId === 'live-task').length,
      streamOk,
      latencyMs: task.task.duration_ms,
      chatAnswer: chatAnswer.slice(0, 200),
      memoryMention: /sam/i.test(chatAnswer),
      cancelAccepted,
      cancelPartial,
      cancelBuffered,
      cancelError: stoppedRow?.error ?? '',
      stopRows: (stopped?.results ?? []).map((row) => ({
        name: row.name,
        failed: Boolean(row.failed),
        chars: row.output.length,
      })),
    },
    ok ? 0 : 1,
  );
}

main().catch((err) => finish({ ok: false, error: err?.message || String(err) }, 1));
