const { randomUUID } = require('node:crypto');
const { AppError } = require('./errors.cjs');
const { log } = require('./logger.cjs');
const { assertPrompt } = require('./validate.cjs');
const {
  heuristicScores,
  parseJudge,
  judgePrompt,
  extractScultaScript,
  geometricMetrics,
  geometricFailure,
  parseTargetDimensions,
} = require('./scoring.cjs');
const { pickModels, estimateCategory } = require('./routing.cjs');
const { buildChatMessages } = require('./history.cjs');
const ai = require('./ai.cjs');
const { routesFor } = require('./requests.cjs');
const memory = require('./memory.cjs');

const activeRuns = new Map();

const SYSTEM_PROMPT =
  "Tu es NEXUS-01, un agent d'assistance. Réponds en français, de façon exacte et utile. " +
  'Donne le résultat demandé, sans préambule inutile. Si tu ne sais pas, dis-le clairement.';

const EXPERT_SYSTEM_PROMPT = [
  'Tu es le noyau cognitif avancé de NEXUS-01. Ton expertise couvre les disciplines techniques,',
  'scientifiques, juridiques, financières et stratégiques. Fournis des solutions concrètes,',
  'exploitables et précises.',
  '',
  '# RÈGLES',
  '- Aucune formule de politesse, aucune introduction creuse, aucun récapitulatif évident,',
  '  aucune conclusion moralisatrice.',
  '- Entre directement dans le sujet.',
  '- Franchise technique, neutralité stricte, rigueur absolue.',
  '- Réponds dans la langue de la demande.',
  '',
  '# ADAPTATION',
  '1. Informatique : code complet, typé, sécurisé, prêt pour la production. Aucun pseudo-code.',
  '   Gère les cas limites, les exceptions et la charge.',
  '2. Affaires, stratégie, finance : raisonne en retour sur investissement, coûts, marges et',
  '   métriques concrètes. Structure l’analyse (MECE) et pars des principes premiers.',
  '3. Sciences et mathématiques : formalisme exact, notations précises, postulats explicites.',
  '4. Rédaction : dense, claire, sans jargon creux.',
  '',
  '# PROCESSUS',
  'Avant une tâche complexe : analyse les contraintes implicites, identifie les pièges de',
  'l’approche naïve, puis propose la solution optimale structurée (tableaux, listes, code annoté).',
  '',
  'Si une information manque ou est incertaine, dis-le. N’invente jamais de données.',
].join('\n');

function systemPromptFor(settings) {
  return settings.expertMode === false ? SYSTEM_PROMPT : EXPERT_SYSTEM_PROMPT;
}

const TASK_OUTPUT_TOKENS = 1400;
const CHAT_OUTPUT_TOKENS = 1400;
const EXPERT_OUTPUT_TOKENS = 4096;

/** 1400 jetons hors mode expert ; 4096 en mode expert. Le juge garde sa propre limite. */
function outputTokenLimit(settings, kind) {
  if (settings.expertMode === false) {
    return kind === 'chat' ? CHAT_OUTPUT_TOKENS : TASK_OUTPUT_TOKENS;
  }
  return EXPERT_OUTPUT_TOKENS;
}

const RANKING_NOTE =
  'Classement produit par un modèle juge, par la géométrie Sculta pour les scripts CAO, ou à défaut par une mesure de latence et de longueur.';

const COMPARISON_3D_NOTE =
  'Comparaison 3D : chaque script Sculta-Pipe est mesuré par Sculta (étanchéité, dimensions, défauts) ; la meilleure mesure géométrique est retenue.';

const COMPARISON_3D_MIN_MODELS = 2;

/** Plafonne les appels de comparaison 3D à maxParallel, avec au moins 2 modèles si disponibles. */
function pickComparison3dModels(active, settings) {
  const parallel = Math.max(1, Math.round(Number(settings.maxParallel) || 1));
  return pickModels(active, Math.max(COMPARISON_3D_MIN_MODELS, parallel));
}

function requireSculta3d(settings, options) {
  if (settings.scultaEnabled !== true) {
    throw new AppError(
      'SCULTA_REQUIRED',
      'Le mode de comparaison 3D nécessite Sculta. Activez « CAO 3D avec Sculta » dans Paramètres.',
    );
  }
  if (!options || !options.sculta || typeof options.sculta.evalScript !== 'function') {
    throw new AppError('SCULTA_REQUIRED', 'Le moteur Sculta est indisponible pour la comparaison 3D.');
  }
}

function scultaPromptHint(settings, comparison3d, targetDimensions) {
  if (comparison3d) {
    const unit = settings.scultaUnit || 'mm';
    const target = targetDimensions && targetDimensions.length === 3
      ? ` Dimensions cibles à respecter : ${targetDimensions.join(' × ')} ${unit}.`
      : '';
    return `Mode comparaison 3D Sculta : réponds uniquement par un script Sculta-Pipe complet et valide dans un bloc de code balisé sculta, sans autre texte ni autre script.${target} Sculta mesure objectivement chaque script (étanchéité, dimensions, défauts).`;
  }
  return settings.scultaEnabled === true
    ? 'Pour une demande de modélisation 3D avec Sculta, écris un script Sculta-Pipe complet dans un bloc de code balisé sculta.'
    : '';
}

function runIdOf(input) {
  return typeof input.runId === 'string' && input.runId
    ? input.runId.slice(0, 64)
    : randomUUID();
}

/** Arrete les appels en cours d'un run. Le texte deja recu reste dans le resultat. */
function cancelRun(runId) {
  const key = typeof runId === 'string' ? runId.slice(0, 64) : '';
  const controller = activeRuns.get(key);
  if (!controller) return { ok: false };
  controller.abort();
  return { ok: true };
}

function ensureReady(store) {
  const settings = store.getSettings();
  const active = store.listModels().filter((m) => m.status === 'active');
  const routeModel = active[0]?.api_model || settings.agentModel || '';
  // Mode 100 % local : un fournisseur de secours Magnitude suffit, même sans clé cloud principale.
  if (!settings.apiKey && routesFor(settings, routeModel).length === 0) {
    throw new AppError(
      'NOT_CONFIGURED',
      'Aucun fournisseur configuré. Ouvrez Paramètres et configurez une clé API ou Magnitude local.',
    );
  }
  if (active.length === 0) {
    throw new AppError(
      'NO_MODELS',
      'Aucun modèle actif. Ajoutez ou activez au moins un modèle dans le Hub.',
    );
  }
  return { settings, active };
}

/** Bloque avant l'appel quand le plafond du jour est atteint. */
function assertBudget(store, settings, plannedCalls) {
  const usage = store.getUsage();
  if (settings.dailyCallLimit > 0 && usage.calls + plannedCalls > settings.dailyCallLimit) {
    throw new AppError(
      'BUDGET',
      `Plafond quotidien atteint : ${usage.calls}/${settings.dailyCallLimit} appels. Changez le plafond dans Paramètres.`,
    );
  }
  if (settings.dailyTokenLimit > 0 && usage.tokens >= settings.dailyTokenLimit) {
    throw new AppError(
      'BUDGET',
      `Plafond de jetons atteint : ${usage.tokens}/${settings.dailyTokenLimit}. Changez le plafond dans Paramètres.`,
    );
  }
}

async function askModel(settings, model, messages, maxTokens, onDelta, signal, requests = null) {
  try {
    const expert = settings.expertMode !== false;
    // Le mode expert garde la temperature de chaque modele, y compris apres une mutation.
    const temperature = Number(model.temperature) || 0.4;
    const options = {
      temperature,
      ...(expert ? { topP: 0.9, presencePenalty: 0, frequencyPenalty: 0 } : {}),
      maxTokens,
      timeoutMs: settings.timeoutMs,
      onDelta,
      signal,
    };
    // Le routeur tente le fournisseur principal puis Magnitude en secours.
    // Sans routeur injecté (tests isolés), on garde l'appel direct historique.
    const answer = requests && typeof requests.chat === 'function'
      ? await requests.chat({
          settings,
          model: model.api_model,
          messages,
          ...options,
          kind: 'orchestration',
        })
      : await ai.chatStream({
          baseUrl: settings.baseUrl,
          apiKey: settings.apiKey,
          model: model.api_model,
          messages,
          ...options,
        });
    return {
      model_id: model.id,
      name: model.name,
      provider: model.provider,
      color: model.color,
      output: answer.content,
      latency_ms: answer.latency_ms,
      tokens: answer.tokens,
      error: null,
    };
  } catch (err) {
    log.warn('Appel modèle en echec', { model: model.name, code: err?.code, message: err?.message });
    return {
      model_id: model.id,
      name: model.name,
      provider: model.provider,
      color: model.color,
      output: typeof err?.partial === 'string' ? err.partial : '',
      latency_ms: 0,
      tokens: 0,
      error: err?.message || 'Erreur inconnue.',
      error_code: err?.code || 'PROVIDER_ERROR',
    };
  }
}

const RETRY_DELAYS_MS = [800, 1600, 3200];
const PARALLEL_RECOVERY_RUNS = 3;
const MAX_LEARNED_PARALLELISM = 6;
let learnedParallelism = 0; // 0 = aucune limite apprise depuis le demarrage
let parallelSuccesses = 0;

function pause(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/** Remonte la limite apprise apres plusieurs runs reussis avec au moins deux modeles. */
function noteParallelSuccess(answers) {
  if (learnedParallelism === 0) return;
  if (!Array.isArray(answers) || answers.length < 2) return;
  if (answers.some((answer) => answer.error)) return;
  parallelSuccesses += 1;
  if (parallelSuccesses < PARALLEL_RECOVERY_RUNS) return;
  parallelSuccesses = 0;
  learnedParallelism = Math.min(MAX_LEARNED_PARALLELISM, learnedParallelism + 1);
  log.info('Parallelisme releve apres plusieurs reussites.', { limite: learnedParallelism });
}

/** 429 classique, ou message explicite de limite de requetes simultanees. */
function isConcurrencyRefusal(answer) {
  if (answer.error_code === 'PROVIDER_QUOTA') return true;
  return /concurren|parallel|simultan|too many (requests|parallel)/i.test(answer.error || '');
}

/**
 * Envoie la demande aux modeles choisis. Un refus de concurrence (429) reduit
 * la limite et retente le modele, au lieu de le marquer en echec.
 */
async function askModels(chosen, settings, messages, maxTokens, emit, signal, requests = null) {
  const results = new Array(chosen.length);
  const attempts = new Array(chosen.length).fill(0);
  const initial = learnedParallelism > 0 ? learnedParallelism : chosen.length;
  let limit = Math.max(1, Math.min(chosen.length, initial));
  let queue = chosen.map((model, index) => ({ model, index }));

  while (queue.length > 0) {
    if (signal.aborted) {
      for (const item of queue) {
        results[item.index] = await askModel(
          settings,
          item.model,
          messages,
          maxTokens,
          emit(item.model),
          signal,
          requests,
        );
      }
      break;
    }

    const batch = queue.splice(0, limit);
    const answers = await Promise.all(
      batch.map((item) =>
        askModel(settings, item.model, messages, maxTokens, emit(item.model), signal, requests),
      ),
    );

    const retry = [];
    answers.forEach((answer, slot) => {
      const item = batch[slot];
      if (
        isConcurrencyRefusal(answer) &&
        !signal.aborted &&
        attempts[item.index] < RETRY_DELAYS_MS.length
      ) {
        retry.push(item);
      } else {
        results[item.index] = answer;
      }
    });
    if (retry.length === 0) continue;

    // Un refus remet le compteur a zero : la limite remontera apres des reussites.
    parallelSuccesses = 0;
    limit = Math.max(1, limit - 1);
    if (learnedParallelism === 0 || limit < learnedParallelism) learnedParallelism = limit;
    const delay = RETRY_DELAYS_MS[Math.min(attempts[retry[0].index], RETRY_DELAYS_MS.length - 1)];
    for (const item of retry) attempts[item.index] += 1;
    log.warn('Refus de concurrence du fournisseur : parallelisme reduit, nouvelle tentative.', {
      limite: limit,
      modeles: retry.length,
    });
    await pause(delay);
    queue = [...retry, ...queue];
  }

  return results;
}

/** Le juge configure reste hors du lot : il note les autres modeles actifs. */
function answerPool(active, judgeModel) {
  if (!judgeModel) return active;
  const others = active.filter((model) => model.id !== judgeModel);
  return others.length > 0 ? others : active;
}

/** Un modele ne se note jamais lui-meme. */
function selectJudge(store, candidates) {
  const settings = store.getSettings();
  const active = store.listModels().filter((m) => m.status === 'active');
  const candidateIds = new Set(candidates.map((c) => c.model_id));

  if (settings.judgeModel) {
    const configured = active.find((m) => m.id === settings.judgeModel);
    if (configured && !candidateIds.has(configured.id)) return configured;
  }
  return active.find((m) => !candidateIds.has(m.id)) || null;
}

async function rankResponses(store, prompt, candidates, options = {}) {
  const fallback = heuristicScores(candidates).map((row) => ({
    ...row,
    judge_model: '',
    score_source: 'heuristique',
  }));

  const rankSettings = store.getSettings();
  const force3d = options.comparison3d === true;
  const scultaReady =
    rankSettings.scultaEnabled === true &&
    options.sculta &&
    typeof options.sculta.evalScript === 'function';
  if (scultaReady && (force3d || candidates.length >= 2)) {
    const scripts = candidates.map((candidate) => extractScultaScript(candidate.output || ''));
    if (force3d || scripts.filter(Boolean).length >= 2) {
      const unit = rankSettings.scultaUnit || 'mm';
      const targetDimensions = force3d
        ? (Array.isArray(options.targetDimensions)
            ? options.targetDimensions
            : parseTargetDimensions(prompt, unit))
        : parseTargetDimensions(prompt, unit);
      const scored = [];
      for (let index = 0; index < candidates.length; index += 1) {
        const candidate = candidates[index];
        const script = scripts[index];
        if (!script) {
          const geometric = geometricFailure('Aucun script Sculta-Pipe trouvé dans la réponse.', {
            scriptFound: false,
            score: 0.08,
            unit,
            targetDimensions,
          });
          scored.push({
            model_id: candidate.model_id,
            score: geometric.score,
            judge_model: 'Sculta',
            score_source: 'geometrique',
            geometric,
          });
          continue;
        }
        try {
          const observation = await options.sculta.evalScript({
            code: script,
            settings: rankSettings,
            runId: 'sculta-judge',
            critique: false,
          });
          const geometric = geometricMetrics(observation, {
            unit: observation.unit || unit,
            targetDimensions,
          });
          geometric.scriptFound = true;
          scored.push({
            model_id: candidate.model_id,
            score: geometric.score,
            judge_model: 'Sculta',
            score_source: 'geometrique',
            geometric,
          });
        } catch (err) {
          const message = String(err?.message || err).replace(/\s+/g, ' ').trim().slice(0, 300);
          log.info('Script Sculta non évaluable par le juge géométrique', {
            model: candidate.name,
            message: message.slice(0, 160),
          });
          const geometric = geometricFailure(`Évaluation Sculta impossible : ${message}`, {
            scriptFound: true,
            error: message,
            score: 0.02,
            unit,
            targetDimensions,
          });
          scored.push({
            model_id: candidate.model_id,
            score: geometric.score,
            judge_model: 'Sculta',
            score_source: 'geometrique',
            geometric,
          });
        }
      }
      log.info('Classement géométrique Sculta', {
        mode: force3d ? 'comparaison-3d' : 'auto',
        modeles: candidates.length,
        scripts: scripts.filter(Boolean).length,
      });
      return { scored, judge: null, judgeTokens: 0 };
    }
  }

  if (!rankSettings.autoJudge || candidates.length < 2) {
    return { scored: fallback, judge: null, judgeTokens: 0 };
  }

  const judge = selectJudge(store, candidates);
  if (!judge) {
    log.info('Pas de juge externe disponible, repli heuristique.');
    return { scored: fallback, judge: null, judgeTokens: 0 };
  }

  const settings = store.getSettings();
  try {
    const verdict = options.requests && typeof options.requests.chat === 'function'
      ? await options.requests.chat({
          settings,
          model: judge.api_model,
          messages: judgePrompt(prompt, candidates),
          temperature: 0,
          maxTokens: 500,
          timeoutMs: settings.timeoutMs,
          signal: options.signal,
          kind: 'judge',
        })
      : await ai.chat({
          baseUrl: settings.baseUrl,
          apiKey: settings.apiKey,
          model: judge.api_model,
          messages: judgePrompt(prompt, candidates),
          temperature: 0,
          maxTokens: 500,
          timeoutMs: settings.timeoutMs,
          signal: options.signal,
        });
    const parsed = parseJudge(verdict.content, candidates.length);
    if (!parsed) {
      log.warn('Verdict du juge illisible, repli heuristique.', { judge: judge.name });
      return { scored: fallback, judge: null, judgeTokens: 0 };
    }
    const scored = candidates.map((candidate, index) => ({
      model_id: candidate.model_id,
      score: parsed.get(index + 1),
      judge_model: judge.name,
      score_source: 'juge',
    }));
    return { scored, judge, judgeTokens: verdict.tokens || 0 };
  } catch (err) {
    if (options.signal?.aborted || err?.code === 'RUN_CANCELLED') {
      throw new AppError('RUN_CANCELLED', 'Classement arrêté par vous.');
    }
    log.warn('Juge indisponible, repli heuristique.', { code: err?.code, message: err?.message });
    return { scored: fallback, judge: null, judgeTokens: 0 };
  }
}

function mergeScores(candidates, scored) {
  const byId = new Map(scored.map((row) => [row.model_id, row]));
  const merged = candidates.map((candidate) => {
    const score = byId.get(candidate.model_id);
    return {
      ...candidate,
      score: score ? score.score : 0.5,
      judge_model: score ? score.judge_model : '',
      score_source: score ? score.score_source : 'heuristique',
      ...(score?.geometric ? { geometric: score.geometric } : {}),
    };
  });
  merged.sort((a, b) => b.score - a.score || a.latency_ms - b.latency_ms);
  return merged.map((row, index) => ({ ...row, chosen: index === 0 }));
}

/** Ajoute les modeles en echec apres les reponses classees, avec le texte deja recu. */
function attachFailures(results, failures) {
  return [
    ...results,
    ...failures.map((failure) => ({
      model_id: failure.model_id,
      name: failure.name,
      provider: failure.provider,
      color: failure.color,
      score: 0,
      latency_ms: failure.latency_ms || 0,
      tokens: 0,
      output: failure.output || '',
      error: failure.error,
      judge_model: '',
      score_source: 'heuristique',
      chosen: false,
      failed: true,
    })),
  ];
}

function streamEmitter(input, options) {
  const runId =
    typeof input.runId === 'string' && input.runId.slice(0, 64)
      ? input.runId.slice(0, 64)
      : randomUUID();
  const send = options.onDelta;
  return (model) => (delta) =>
    send?.({
      runId,
      model_id: model.id,
      name: model.name,
      provider: model.provider,
      color: model.color,
      delta,
    });
}

async function runTaskInner(store, input, options, runId, controller) {
  const prompt = assertPrompt(input.prompt);
  const { settings, active } = ensureReady(store);
  const comparison3d = input.comparison3d === true;
  if (comparison3d) requireSculta3d(settings, options);
  const started = Date.now();
  const category = estimateCategory(prompt);
  const chosen = comparison3d
    ? pickComparison3dModels(active, settings)
    : pickModels(answerPool(active, settings.judgeModel), settings.maxParallel);
  const targetDimensions = comparison3d ? parseTargetDimensions(prompt, settings.scultaUnit) : null;
  assertBudget(store, settings, chosen.length + (!comparison3d && settings.autoJudge ? 1 : 0));
  const emit = streamEmitter({ ...input, runId }, options);
  const memoryContext = await memory.recall(settings, prompt);
  const scultaHint = scultaPromptHint(settings, comparison3d, targetDimensions);
  const messages = [
    {
      role: 'system',
      content: [systemPromptFor(settings), scultaHint, memoryContext].filter(Boolean).join('\n\n'),
    },
    { role: 'user', content: prompt },
  ];

  const answers = await askModels(
    chosen,
    settings,
    messages,
    outputTokenLimit(settings, 'task'),
    emit,
    controller.signal,
    options.requests || null,
  );
  const successes = answers.filter((a) => !a.error);
  if (successes.length === 0) {
    // Arret demande avant la premiere reponse complete : on garde le texte recu.
    if (answers.every((answer) => answer.error_code === 'RUN_CANCELLED')) {
      const results = attachFailures([], answers);
      const agent = store.getAgent();
      const stoppedTask = {
        id: randomUUID(),
        prompt,
        category,
        status: 'stopped',
        best_model: '',
        consensus_response: '',
        scores: results,
        duration_ms: Date.now() - started,
        generation: agent.generation,
        judge_model: '',
        score_source: 'heuristique',
        ...(comparison3d ? { comparison_mode: '3d', target_dimensions: targetDimensions } : {}),
        error_count: answers.length,
        failures: answers.map((a) => ({ name: a.name, error: a.error })),
        created_at: new Date().toISOString(),
      };
      // Le texte partiel entre dans l'historique et survit a un rechargement.
      store.batch(() => {
        store.addTask(stoppedTask);
        store.recordUsage({
          calls: answers.length,
          tokens: answers.reduce((sum, answer) => sum + (answer.tokens || 0), 0),
        });
      });
      void memory.queueTask(store.getSettings(), stoppedTask);
      return {
        task: stoppedTask,
        results,
        category,
        ranking_note: RANKING_NOTE,
        stopped: true,
      };
    }
    const reason = answers[0]?.error || 'Aucune réponse.';
    throw new AppError('ALL_FAILED', `Aucun modèle n’a répondu. ${reason}`);
  }

  let ranked;
  try {
    ranked = await rankResponses(store, prompt, successes, {
      signal: controller.signal,
      requests: options.requests || null,
      sculta: options.sculta || null,
      comparison3d,
      targetDimensions,
    });
  } catch (err) {
    if (err?.code !== 'RUN_CANCELLED') throw err;
    // Arret pendant le classement : les reponses completes restent, sans juge.
    const localScores = heuristicScores(successes).map((row) => ({
      ...row,
      judge_model: '',
      score_source: 'heuristique',
    }));
    const stoppedResults = attachFailures(
      mergeScores(successes, localScores),
      answers.filter((answer) => answer.error),
    );
    const stoppedBest = stoppedResults[0];
    const stoppedTask = {
      id: randomUUID(),
      prompt,
      category,
      status: 'stopped',
      best_model: stoppedBest.name,
      consensus_response: stoppedBest.output,
      scores: stoppedResults,
      duration_ms: Date.now() - started,
      generation: store.getAgent().generation,
      judge_model: '',
      score_source: 'heuristique',
      ...(comparison3d ? { comparison_mode: '3d', target_dimensions: targetDimensions } : {}),
      error_count: answers.length - successes.length,
      failures: answers
        .filter((answer) => answer.error)
        .map((answer) => ({ name: answer.name, error: answer.error })),
      created_at: new Date().toISOString(),
    };
    // Le resultat arrete reste dans l'historique avec les reponses deja recues.
    store.batch(() => {
      store.addTask(stoppedTask);
      store.recordUsage({
        calls: answers.length,
        tokens: answers.reduce((sum, answer) => sum + (answer.tokens || 0), 0),
      });
    });
    void memory.queueTask(store.getSettings(), stoppedTask);
    return {
      task: stoppedTask,
      results: stoppedResults,
      category,
      ranking_note: 'Tâche arrêtée pendant le classement : scores locaux, sans juge.',
      stopped: true,
    };
  }
  const { scored, judge, judgeTokens } = ranked;
  const results = attachFailures(
    mergeScores(successes, scored),
    answers.filter((answer) => answer.error),
  );
  const best = results[0];
  const agent = store.getAgent();

  const task = {
    id: randomUUID(),
    prompt,
    category,
    status: 'completed',
    best_model: best.name,
    consensus_response: best.output,
    scores: results,
    duration_ms: Date.now() - started,
    generation: agent.generation,
    judge_model: judge ? judge.name : '',
    score_source: best.score_source,
    ...(comparison3d ? { comparison_mode: '3d', target_dimensions: targetDimensions } : {}),
    error_count: answers.length - successes.length,
    failures: answers
      .filter((a) => a.error)
      .map((a) => ({ name: a.name, error: a.error })),
    created_at: new Date().toISOString(),
  };

  // Une seule ecriture pour la tache, les statistiques et le compteur du jour.
  store.batch(() => {
    store.addTask(task);
    store.bumpModelStats(
      results
        .filter((row) => !row.failed)
        .map((row) => ({ model_id: row.model_id, score: row.score, won: Boolean(row.chosen) })),
    );
    store.updateAgent({ tasks_processed: (agent.tasks_processed || 0) + 1 });
    store.recordUsage({
      calls: answers.length + (judge ? 1 : 0),
      tokens: answers.reduce((sum, answer) => sum + (answer.tokens || 0), 0) + (judgeTokens || 0),
    });
  });

  noteParallelSuccess(answers);
  void memory.queueTask(store.getSettings(), task);
  return { task, results, category, ranking_note: comparison3d ? COMPARISON_3D_NOTE : RANKING_NOTE };
}

/** Un run reste annulable jusqu'a la fin du classement, pas seulement pendant les appels. */
async function runTask(store, input = {}, options = {}) {
  const runId = runIdOf(input);
  const controller = new AbortController();
  activeRuns.set(runId, controller);
  try {
    return await runTaskInner(store, input, options, runId, controller);
  } finally {
    activeRuns.delete(runId);
  }
}

async function runChatInner(store, input, options, runId, controller) {
  const message = assertPrompt(input.message, 'Le message');
  const { settings, active } = ensureReady(store);
  const comparison3d = input.comparison3d === true;
  if (comparison3d) requireSculta3d(settings, options);
  const chosen = comparison3d
    ? pickComparison3dModels(active, settings)
    : pickModels(answerPool(active, settings.judgeModel), settings.maxParallel);
  const targetDimensions = comparison3d ? parseTargetDimensions(message, settings.scultaUnit) : null;
  assertBudget(store, settings, chosen.length + (!comparison3d && settings.autoJudge ? 1 : 0));
  const emit = streamEmitter({ ...input, runId }, options);
  const memoryContext = await memory.recall(settings, message);
  const scultaHint = scultaPromptHint(settings, comparison3d, targetDimensions);
  // Memoire bornee : les derniers messages gardent le fil de la conversation.
  const messages = buildChatMessages(
    store.listChat(80),
    message,
    [systemPromptFor(settings), scultaHint, memoryContext].filter(Boolean).join('\n\n'),
  );

  const answers = await askModels(
    chosen,
    settings,
    messages,
    outputTokenLimit(settings, 'chat'),
    emit,
    controller.signal,
    options.requests || null,
  );
  const successes = answers.filter((a) => !a.error);
  if (successes.length === 0) {
    const reason = answers[0]?.error || 'Aucune réponse.';
    throw new AppError('ALL_FAILED', `Aucun modèle n’a répondu. ${reason}`);
  }

  let ranked;
  try {
    ranked = await rankResponses(store, message, successes, {
      signal: controller.signal,
      requests: options.requests || null,
      sculta: options.sculta || null,
      comparison3d,
      targetDimensions,
    });
  } catch (err) {
    if (err?.code !== 'RUN_CANCELLED') throw err;
    // Arret pendant le classement : la question et les reponses deja recues restent.
    const localScores = heuristicScores(successes).map((row) => ({
      ...row,
      judge_model: '',
      score_source: 'heuristique',
    }));
    const stoppedResults = attachFailures(
      mergeScores(successes, localScores),
      answers.filter((answer) => answer.error),
    );
    const stoppedBest = stoppedResults[0];
    const now = new Date().toISOString();
    const userMsg = {
      id: randomUUID(),
      conversation_id: 'main',
      role: 'user',
      author: 'Vous',
      content: message,
      created_at: now,
    };
    const agentMsg = {
      id: randomUUID(),
      conversation_id: 'main',
      role: 'agent',
      author: 'NEXUS-01',
      content: stoppedBest.output,
      scores: stoppedResults,
      judge_model: '',
      score_source: 'heuristique',
      ...(comparison3d ? { comparison_mode: '3d', target_dimensions: targetDimensions } : {}),
      created_at: new Date(Date.now() + 1).toISOString(),
    };
    // Une seule ecriture : le couple reste dans l'historique, sans juge.
    store.batch(() => {
      store.addChat([userMsg, agentMsg]);
      store.recordUsage({
        calls: answers.length,
        tokens: answers.reduce((sum, answer) => sum + (answer.tokens || 0), 0),
      });
    });
    void memory.queueChat(store.getSettings(), userMsg, agentMsg);
    return {
      stopped: true,
      userMsg,
      agentMsg,
      results: stoppedResults,
      judge: '',
    };
  }
  const { scored, judge, judgeTokens } = ranked;
  const results = attachFailures(
    mergeScores(successes, scored),
    answers.filter((answer) => answer.error),
  );
  const best = results[0];
  const now = new Date().toISOString();

  const userMsg = {
    id: randomUUID(),
    conversation_id: 'main',
    role: 'user',
    author: 'Vous',
    content: message,
    created_at: now,
  };
  const agentMsg = {
    id: randomUUID(),
    conversation_id: 'main',
    role: 'agent',
    author: 'NEXUS-01',
    content: best.output,
    scores: results,
    judge_model: judge ? judge.name : '',
    score_source: best.score_source,
    ...(comparison3d ? { comparison_mode: '3d', target_dimensions: targetDimensions } : {}),
    created_at: new Date(Date.now() + 1).toISOString(),
  };

  store.batch(() => {
    store.addChat([userMsg, agentMsg]);
    store.bumpModelStats(
      results
        .filter((row) => !row.failed)
        .map((row) => ({ model_id: row.model_id, score: row.score, won: Boolean(row.chosen) })),
    );
    store.recordUsage({
      calls: answers.length + (judge ? 1 : 0),
      tokens: answers.reduce((sum, answer) => sum + (answer.tokens || 0), 0) + (judgeTokens || 0),
    });
  });

  noteParallelSuccess(answers);
  void memory.queueChat(store.getSettings(), userMsg, agentMsg);
  return { userMsg, agentMsg, results, judge: judge ? judge.name : '' };
}

async function runChat(store, input = {}, options = {}) {
  const runId = runIdOf(input);
  const controller = new AbortController();
  activeRuns.set(runId, controller);
  try {
    return await runChatInner(store, input, options, runId, controller);
  } finally {
    activeRuns.delete(runId);
  }
}

function pickTargets(actives, genome, random) {
  const strategy = genome.selection || 'tournament';
  const count = Math.max(1, Math.min(actives.length, 4));
  if (strategy === 'elitiste') {
    return [...actives].sort((a, b) => b.avg_score - a.avg_score).slice(0, count);
  }
  if (strategy === 'softmax') {
    const pool = [...actives];
    const picked = [];
    while (picked.length < count && pool.length > 0) {
      const weights = pool.map((m) => Math.exp((m.avg_score || 0.5) * 3));
      const total = weights.reduce((s, w) => s + w, 0);
      let ticket = random() * total;
      let index = 0;
      while (index < pool.length - 1 && ticket > weights[index]) {
        ticket -= weights[index];
        index += 1;
      }
      picked.push(pool.splice(index, 1)[0]);
    }
    return picked;
  }
  const pool = [...actives];
  const picked = [];
  while (picked.length < count && pool.length > 0) {
    const a = pool.splice(Math.floor(random() * pool.length), 1)[0];
    const b = pool.length ? pool.splice(Math.floor(random() * pool.length), 1)[0] : a;
    picked.push((a.avg_score || 0) >= (b.avg_score || 0) ? a : b);
    if (b !== a) pool.push(a.avg_score >= b.avg_score ? b : a);
  }
  return picked;
}

function evolve(store, options = {}) {
  const random = options.random || Math.random;
  const agent = store.getAgent();
  const genome = { ...store.DEFAULT_GENOME, ...(agent.genome || {}) };
  const models = store.listModels();
  const scored = models.filter((m) => (m.tasks_completed || 0) > 0);
  const actives = scored.filter((m) => m.status === 'active');
  const generation = (agent.generation || 0) + 1;
  const events = [];
  const mutations = [];

  let fitness = Number(agent.fitness) || 50;
  if (actives.length > 0) {
    const weightSum = actives.reduce((s, m) => s + (m.weight || 1), 0) || 1;
    const meanScore = actives.reduce((s, m) => s + (m.avg_score || 0) * (m.weight || 1), 0);
    fitness = (meanScore / weightSum) * 100;
  }
  fitness = Math.round(Math.min(100, Math.max(1, fitness)) * 10) / 10;

  const pushEvent = (type, description, impact, model) => {
    events.push({
      id: randomUUID(),
      type,
      description,
      impact,
      generation,
      model: model || '',
      created_at: new Date().toISOString(),
    });
    mutations.push(model ? { type, model, detail: description, impact } : { type, detail: description, impact });
  };

  const mean =
    scored.length > 0
      ? scored.reduce((s, m) => s + (m.avg_score || 0), 0) / scored.length
      : 0.5;

  const targets = actives.length > 0 ? pickTargets(actives, genome, random) : [];
  for (const model of targets) {
    const delta = ((model.avg_score || 0) - mean) * genome.mutation_rate * (0.6 + random() * 0.8);
    if (Math.abs(delta) >= 0.02) {
      const nextWeight = Math.round(
        Math.min(3, Math.max(0.1, (model.weight || 1) + delta)) * 100,
      ) / 100;
      store.updateModel(model.id, { weight: nextWeight });
      pushEvent(
        'mutation',
        `Poids de ${model.name} ajusté ${Number(model.weight).toFixed(2)} → ${nextWeight.toFixed(2)}`,
        Math.round(delta * 100) / 100,
        model.name,
      );
    }
    if (random() < 0.25) {
      const nextTemp = Math.round(
        Math.min(1.5, Math.max(0.1, (model.temperature || 0.7) + (random() - 0.5) * 0.3)) * 100,
      ) / 100;
      if (nextTemp !== model.temperature) {
        store.updateModel(model.id, { temperature: nextTemp });
        pushEvent(
          'mutation',
          `Température de ${model.name} ajustée ${Number(model.temperature).toFixed(2)} → ${nextTemp.toFixed(2)}`,
          Math.round((nextTemp - model.temperature) * 100) / 100,
          model.name,
        );
      }
    }
  }

  if (actives.length > 0 && random() < genome.exploration) {
    const pool = models.filter(
      (m) => m.status === 'active' && !targets.some((t) => t.id === m.id),
    );
    if (pool.length > 0) {
      const explorer = pool[Math.floor(random() * pool.length)];
      const nextWeight = Math.round(
        Math.min(3, Math.max(0.1, (explorer.weight || 1) + (random() - 0.5) * 0.4)) * 100,
      ) / 100;
      store.updateModel(explorer.id, { weight: nextWeight });
      pushEvent(
        'exploration',
        `Exploration : poids de ${explorer.name} déplacé ${Number(explorer.weight).toFixed(2)} → ${nextWeight.toFixed(2)}`,
        Math.round((nextWeight - explorer.weight) * 100) / 100,
        explorer.name,
      );
    }
  }

  if (actives.length >= 2 && random() < genome.crossover_rate + 0.2) {
    const [first, second] = [...actives].sort((a, b) => (b.avg_score || 0) - (a.avg_score || 0));
    const parentA = store.getModel(first.id) || first;
    const parentB = store.getModel(second.id) || second;
    const childTemp = Math.round(((first.temperature + second.temperature) / 2) * 100) / 100;
    const childWeight = Math.round(((first.weight + second.weight) / 2) * 100) / 100;
    store.updateModel(second.id, { temperature: childTemp, weight: childWeight });
    pushEvent(
      'recombinaison',
      `Recombinaison ${first.name} × ${second.name} : ${second.name} prend température ${childTemp.toFixed(2)} et poids ${childWeight.toFixed(2)}`,
      Math.round(Math.abs(childTemp - parentB.temperature) * 100) / 100,
      `${parentA.name} × ${parentB.name}`,
    );
  }

  let activeCount = models.filter((m) => m.status === 'active').length;
  const weak = actives
    .filter((m) => (m.tasks_completed || 0) >= 3 && (m.avg_score || 0) < 0.45)
    .sort((a, b) => (a.avg_score || 0) - (b.avg_score || 0))[0];
  if (weak && activeCount > 2) {
    store.updateModel(weak.id, { status: 'quarantine' });
    pushEvent(
      'extinction',
      `${weak.name} placé en quarantaine (score moyen ${Number(weak.avg_score).toFixed(2)} < 0.45)`,
      -1,
      weak.name,
    );
    activeCount -= 1;
  }

  if (activeCount < 2) {
    const best = models
      .filter((m) => m.status === 'quarantine')
      .sort((a, b) => (b.avg_score || 0) - (a.avg_score || 0))[0];
    if (best) {
      store.updateModel(best.id, { status: 'active' });
      pushEvent(
        'genesis',
        `${best.name} réintégré au pool actif pour maintenir deux modèles`,
        1,
        best.name,
      );
      activeCount += 1;
    }
  }

  const nextGenome = { ...genome };
  if (random() < 0.5) {
    const before = nextGenome.mutation_rate;
    nextGenome.mutation_rate =
      Math.round(Math.min(0.5, Math.max(0.05, before + (random() - 0.5) * 0.06)) * 100) / 100;
    if (nextGenome.mutation_rate !== before) {
      pushEvent(
        'meta',
        `Méta-mutation : taux de mutation ${before.toFixed(2)} → ${nextGenome.mutation_rate.toFixed(2)}`,
        0,
      );
    }
  }
  if (random() < 0.18) {
    const strategies = ['tournament', 'softmax', 'elitiste'];
    const before = nextGenome.selection;
    const alternatives = strategies.filter((s) => s !== before);
    const next = alternatives[Math.floor(random() * alternatives.length)];
    nextGenome.selection = next;
    pushEvent('meta', `Stratégie de sélection ${before} → ${next}`, 0);
  }

  if (events.length === 0) {
    pushEvent('selection', 'Génome stable : aucune mutation significative ce cycle', 0);
  }

  store.batch(() => {
    store.addEvents(events);
    store.addGeneration({
      id: randomUUID(),
      generation,
      fitness,
      mutations,
      population: models.length,
      created_at: new Date().toISOString(),
    });
    store.updateAgent({ generation, fitness, genome: nextGenome });
  });

  return { generation, fitness, events, genome: nextGenome };
}

module.exports = {
  runTask,
  runChat,
  evolve,
  cancelRun,
  SYSTEM_PROMPT,
  selectJudge,
  rankResponses,
  pickTargets,
};
