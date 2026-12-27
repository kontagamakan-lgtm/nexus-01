const path = require('node:path');
const crypto = require('node:crypto');
const { ValidationError } = require('./errors.cjs');
const artifacts = require('./artifacts.cjs');
const audit = require('./audit.cjs');
const autonomyGuard = require('./autonomy-guard.cjs');

function fileOf(dataDir) {
  return path.join(path.resolve(dataDir), 'autonomy.json');
}

function today() {
  return new Date().toISOString().slice(0, 10);
}

function emptyStore() {
  return { version: 1, date: today(), cyclesUsed: 0, current: null, history: [] };
}

function load(dataDir) {
  try {
    const parsed = JSON.parse(artifacts.readText(fileOf(dataDir)));
    const store = {
      version: 1,
      date: parsed.date === today() ? parsed.date : today(),
      cyclesUsed: parsed.date === today() ? Math.max(0, Number(parsed.cyclesUsed) || 0) : 0,
      current: parsed.current && typeof parsed.current === 'object' ? parsed.current : null,
      history: Array.isArray(parsed.history) ? parsed.history : [],
    };
    return store;
  } catch {
    return emptyStore();
  }
}

function save(dataDir, store) {
  store.history = store.history.slice(-30);
  artifacts.writeText(fileOf(dataDir), JSON.stringify(store, null, 2));
}

function status(dataDir, settings = {}) {
  const store = load(dataDir);
  return {
    enabled: Boolean(settings.autonomyMode),
    allowDangerous: Boolean(settings.autonomyAllowDangerous),
    maxPerDay: Math.max(1, Math.min(1000, Number(settings.autonomyMaxCyclesPerDay) || 5)),
    cyclesToday: store.cyclesUsed,
    current: store.current,
    history: store.history.slice().reverse(),
  };
}

function markInterrupted(dataDir) {
  const store = load(dataDir);
  if (store.current && ['running', 'paused'].includes(store.current.status)) {
    store.current.status = 'interrupted';
    store.current.updatedAt = new Date().toISOString();
    save(dataDir, store);
    return true;
  }
  return false;
}

function createAutonomy(options = {}) {
  const dataDir = path.resolve(options.dataDir || process.cwd());
  const agent = options.agent;
  const notify = typeof options.notify === 'function' ? options.notify : null;
  const getSettings = typeof options.getSettings === 'function' ? options.getSettings : () => options.settings || {};
  const emitAll = typeof options.onEvent === 'function' ? options.onEvent : () => {};
  const active = new Map();

  function consumeCycle(settings) {
    const store = load(dataDir);
    const max = Math.max(1, Math.min(1000, Number(settings.autonomyMaxCyclesPerDay) || 5));
    if (store.cyclesUsed >= max) throw new ValidationError(`Limite de cycles autonomes atteinte aujourd’hui (${max}).`);
    store.cyclesUsed += 1;
    return store;
  }

  function emit(state, type, payload) {
    try {
      emitAll({ type, runId: state.id, autonomy: true, ...payload, at: new Date().toISOString() });
    } catch {
      // Interface absente.
    }
  }

  function toolReminder() {
    return [
      'Des outils sont branchés : la liste OUTILS DISPONIBLES est dans le message système.',
      'Appelle un outil avec un bloc <tool_call>{"name":"nom_outil","arguments":{...}}</tool_call>, par exemple fs_list ou fs_write_text.',
      'Regroupe les appels indépendants dans le même tour. Lis chaque résultat avant de conclure.',
    ];
  }

  function goalPrompt(state) {
    if (state.cycle === 1) {
      return [
        'MODE AUTONOME. Objectif :',
        state.goal,
        '',
        'Travaille par étapes avec les outils disponibles. Vérifie chaque résultat.',
        ...toolReminder(),
        'Ne t’arrête jamais sans marqueur : termines chaque cycle par AUTO_TERMINE si l’objectif est entièrement atteint, ou par AUTO_CONTINUE avec la prochaine action précise sinon.',
        'Ne mets AUTO_TERMINE que si le travail demandé est vraiment fini et vérifié.',
        'Ne prétends jamais qu’une action a réussi sans résultat d’outil.',
        ...(state.dryRun ? ['MODE ESSAI À BLANC : toutes les actions d’outil sont simulées par NEXUS-01 ; aucune écriture, aucun clic et aucun appel réseau réel. Décris le plan et les actions simulées.'] : []),
      ].join('\n');
    }
    return [
      'MODE AUTONOME. Objectif :',
      state.goal,
      '',
      `Cycle ${state.cycle} sur ${state.maxCycles}.`,
      'Résultat du cycle précédent :',
      String(state.lastReply || '').slice(0, 3000),
      '',
      ...toolReminder(),
      ...(state.guardMessage ? [`Consigne de correction : ${state.guardMessage}`] : []),
      'Poursuis l’objectif sans t’arrêter. Termines par AUTO_TERMINE seulement si tout est fini et vérifié, ou par AUTO_CONTINUE avec la prochaine action.',
    ].join('\n');
  }

  function processResult(state, result) {
    state.lastReply = String(result?.reply || '').slice(0, 4000);
    state.lastStatus = result?.status || 'done';
    state.lastRunId = result?.runId || state.lastRunId || '';
    if (state.lastRunId && !(state.runIds || []).includes(state.lastRunId)) state.runIds = [...(state.runIds || []), state.lastRunId];
    state.tokens += Number(result?.tokens) || 0;
    state.costUsd = Math.round(((Number(state.costUsd) || 0) + (Number(result?.costUsd) || 0)) * 1e6) / 1e6;
    state.cycleDone = true;
    state.updatedAt = new Date().toISOString();
    const reply = state.lastReply;
    const shouldGuard = result?.status !== 'cancelled' && !reply.includes('AUTO_TERMINE');
    if (shouldGuard) {
      if (!state.guard || typeof state.guard !== 'object') state.guard = autonomyGuard.createState();
      const verdict = autonomyGuard.evaluateCycle(state.guard, {
        cycle: state.cycle,
        status: result?.status || 'done',
        stopReason: result?.stopReason || '',
        reply,
        error: result?.error || '',
        costUsd: Number(result?.costUsd) || 0,
      });
      if (verdict.pause && verdict.reason === 'no_progress') {
        // L'objectif n'est pas déclaré fini : on relance avec une consigne de correction
        // au lieu d'arrêter l'autonomie sur une réponse identique.
        state.guardMessage = `${verdict.message} Change d’approche et fais une action différente pour faire avancer l’objectif.`;
        if (state.guard && typeof state.guard === 'object') {
          state.guard.noProgress = 0;
          state.guard.lastProgressKey = '';
          state.guard.pausedAt = '';
          state.guard.guardReason = '';
        }
        audit.logEvent(dataDir, 'autonomy_guard_retry', {
          id: state.id,
          scope: 'autonomy',
          reason: verdict.reason,
          cycle: state.cycle,
          message: state.guardMessage,
        });
      } else if (verdict.pause) {
        state.status = 'paused';
        state.stopReason = verdict.reason;
        state.guardMessage = verdict.message;
        state.guardPausedAt = new Date().toISOString();
        audit.logEvent(dataDir, 'autonomy_guard_paused', {
          id: state.id,
          scope: 'autonomy',
          reason: verdict.reason,
          cycle: state.cycle,
          costUsd: state.costUsd,
          message: verdict.message,
        });
        return;
      } else {
        state.guardMessage = '';
      }
    }
    if (result?.status === 'cancelled') {
      state.status = 'cancelled';
      state.stopReason = 'cancelled';
    } else if (result?.status === 'stopped' && result?.stopReason === 'anti_loop') {
      state.status = 'stopped';
      state.stopReason = 'anti_loop';
    } else if (reply.includes('AUTO_TERMINE')) {
      state.status = 'done';
      state.stopReason = 'objective_reached';
    } else if (state.cycle >= state.maxCycles) {
      state.status = 'done';
      state.stopReason = 'max_cycles';
    }
  }

  function finish(state, store) {
    state.updatedAt = new Date().toISOString();
    store.current = state;
    store.history.push({
      id: state.id,
      goal: state.goal,
      status: state.status,
      stopReason: state.stopReason || '',
      cycles: state.cycle,
      maxCycles: state.maxCycles,
      tokens: state.tokens,
      costUsd: state.costUsd,
      lastReply: state.lastReply,
      guardMessage: state.guardMessage || '',
      createdAt: state.createdAt,
      finishedAt: state.updatedAt,
    });
    save(dataDir, store);
    if (notify) {
      try {
        notify({
          title: `NEXUS-01 : autonomie ${state.status === 'done' ? 'terminée' : state.status === 'cancelled' ? 'annulée' : 'arrêtée'}`,
          body: state.lastReply || state.goal,
          level: state.status === 'done' ? 'success' : 'warning',
          source: 'autonomy',
          settings: getSettings(),
        });
      } catch {
        // Notification non bloquante.
      }
    }
  }

  async function continueState(state, store, hooks = {}) {
    active.set(state.id, { state });
    emit(state, 'autonomy', { status: 'running', cycle: state.cycle, maxCycles: state.maxCycles });
    try {
      while (!['done', 'cancelled', 'stopped'].includes(state.status)) {
        if (state.status === 'paused') {
          state.updatedAt = new Date().toISOString();
          store.current = state;
          save(dataDir, store);
          emit(state, 'autonomy', { status: 'paused', cycle: state.cycle, maxCycles: state.maxCycles, reply: state.lastReply });
          return { id: state.id, status: 'paused', active: false, cycles: state.cycle, tokens: state.tokens, costUsd: state.costUsd, reply: state.lastReply, stopReason: state.stopReason || '', guardMessage: state.guardMessage || '' };
        }
        if (!state.cycleDone) {
          if (state.cycle === 0) state.cycle = 1;
          const nowSettings = getSettings();
          const fresh = consumeCycle(nowSettings);
          store.cyclesUsed = fresh.cyclesUsed;
          state.cycleDone = false;
          state.updatedAt = new Date().toISOString();
          const runId = `auto-${state.id}-c${state.cycle}`.slice(0, 80);
          state.lastRunId = runId;
          store.current = state;
          save(dataDir, store);
          emit(state, 'autonomy', { status: 'cycle_start', cycle: state.cycle, maxCycles: state.maxCycles });
          let result;
          try {
            result = await agent.run({
              runId,
              prompt: goalPrompt(state),
              modelId: state.modelId || undefined,
              autonomy: true,
              allowDangerous: Boolean(getSettings().autonomyAllowDangerous),
              ...(state.dryRun === true ? { dryRun: true } : {}),
              kind: 'autonomy',
            }, hooks);
          } catch (err) {
            state.status = 'error';
            state.error = String(err?.message || 'Erreur').slice(0, 500);
            state.updatedAt = new Date().toISOString();
            if (!state.guard || typeof state.guard !== 'object') state.guard = autonomyGuard.createState();
            const verdict = autonomyGuard.evaluateCycle(state.guard, {
              cycle: state.cycle,
              status: 'error',
              stopReason: 'error',
              reply: '',
              error: state.error,
              costUsd: 0,
            });
            if (verdict.pause) {
              state.status = 'paused';
              state.stopReason = verdict.reason;
              state.guardMessage = verdict.message;
              state.guardPausedAt = new Date().toISOString();
              audit.logEvent(dataDir, 'autonomy_guard_paused', {
                id: state.id,
                scope: 'autonomy',
                reason: verdict.reason,
                cycle: state.cycle,
                costUsd: state.costUsd,
                message: verdict.message,
              });
              store.current = state;
              save(dataDir, store);
              emit(state, 'autonomy', { status: 'paused', cycle: state.cycle, maxCycles: state.maxCycles, stopReason: verdict.reason, message: verdict.message });
              return { id: state.id, status: 'paused', active: false, cycles: state.cycle, tokens: state.tokens, costUsd: state.costUsd, reply: state.lastReply, stopReason: verdict.reason, guardMessage: verdict.message };
            }
            break;
          }
          processResult(state, result);
          state.updatedAt = new Date().toISOString();
          store.current = state;
          save(dataDir, store);
          emit(state, 'autonomy', { status: state.status, cycle: state.cycle, reply: state.lastReply });
          if (['done', 'cancelled', 'stopped'].includes(state.status)) break;
          if (state.status === 'paused') continue;
        }
        if (state.cycle >= state.maxCycles) {
          state.status = 'done';
          state.stopReason = 'max_cycles';
          break;
        }
        // Préparer le cycle suivant.
        if (getSettings().autonomyMaxCyclesPerDay && load(dataDir).cyclesUsed >= Math.max(1, Math.min(1000, Number(getSettings().autonomyMaxCyclesPerDay) || 5))) {
          state.status = 'stopped';
          state.stopReason = 'daily_limit';
          break;
        }
        state.cycle += 1;
        state.cycleDone = false;
        state.lastRunId = '';
        state.updatedAt = new Date().toISOString();
      }
      if (!state.status || state.status === 'running') {
        state.status = state.status === 'stopped' ? 'stopped' : 'done';
      }
      finish(state, store);
      return {
        id: state.id,
        runId: state.lastRunId || state.id,
        status: state.status,
        stopReason: state.stopReason || '',
        steps: state.cycle,
        cycles: state.cycle,
        model: state.modelId || '',
        route: '',
        tokens: state.tokens,
        costUsd: state.costUsd,
        dryRun: state.dryRun === true,
        reply: state.lastReply,
        error: state.error || '',
      };
    } finally {
      active.delete(state.id);
    }
  }

  async function run(input = {}, hooks = {}) {
    const settings = getSettings();
    if (!settings.autonomyMode) throw new ValidationError('Le mode autonome est désactivé. Activez-le dans Paramètres > Agent.');
    if (active.size > 0) throw new ValidationError('Une exécution autonome est déjà en cours.');
    const goal = String(input.goal || input.prompt || '').trim();
    if (!goal) throw new ValidationError('L’objectif autonome est obligatoire.');
    if (goal.length > 4000) throw new ValidationError('L’objectif dépasse 4000 caractères.');
    const maxPerDay = Math.max(1, Math.min(1000, Number(settings.autonomyMaxCyclesPerDay) || 5));
    const store = load(dataDir);
    if (store.cyclesUsed >= maxPerDay) {
      throw new ValidationError(`Limite de cycles autonomes atteinte aujourd’hui (${maxPerDay}).`);
    }
    const maxCycles = Math.max(1, Math.min(maxPerDay, Number(input.maxCycles) || maxPerDay));
    const now = new Date().toISOString();
    const state = {
      id: `auto-${Date.now().toString(36)}-${crypto.randomBytes(3).toString('hex')}`,
      goal,
      modelId: String(input.modelId || ''),
      dryRun: input.dryRun === true,
      maxCycles,
      cycle: 0,
      cycleDone: false,
      lastRunId: '',
      lastReply: '',
      lastStatus: '',
      tokens: 0,
      costUsd: 0,
      status: 'running',
      stopReason: '',
      error: '',
      guard: autonomyGuard.createState(),
      guardMessage: '',
      guardPausedAt: '',
      createdAt: now,
      updatedAt: now,
      runIds: [],
    };
    store.current = state;
    save(dataDir, store);
    const nextStore = load(dataDir);
    return continueState(state, nextStore, hooks);
  }

  async function resume(hooks = {}) {
    const settings = getSettings();
    if (!settings.autonomyMode) throw new ValidationError('Le mode autonome est désactivé.');
    const store = load(dataDir);
    const entry = active.values().next().value;
    if (entry) {
      const live = entry.state;
      if (live.status !== 'paused') throw new ValidationError('Une exécution autonome est déjà en cours.');
      if (live.guard) autonomyGuard.resetForHumanResume(live.guard);
      live.guardMessage = '';
      live.stopReason = '';
      live.status = 'running';
      live.updatedAt = new Date().toISOString();
      audit.logEvent(dataDir, 'autonomy_guard_resumed', { id: live.id, by: 'human' });
      store.current = live;
      save(dataDir, store);
      if (live.lastRunId && typeof agent.resume === 'function') {
        try {
          await agent.resume(live.lastRunId, hooks);
        } catch {
          // Le run d'agent est déjà terminé : la boucle autonome poursuit seule.
        }
      }
      emit(live, 'autonomy', { status: 'running', cycle: live.cycle, maxCycles: live.maxCycles });
      return { id: live.id, status: 'resumed', active: true };
    }
    const state = store.current;
    if (!state) throw new ValidationError('Aucune exécution autonome à reprendre.');
    if (!['paused', 'interrupted', 'running'].includes(state.status)) {
      throw new ValidationError('Cette exécution autonome est déjà terminée.');
    }
    if (state.guard) autonomyGuard.resetForHumanResume(state.guard);
    state.guardMessage = '';
    state.stopReason = '';
    state.status = 'running';
    state.updatedAt = new Date().toISOString();
    audit.logEvent(dataDir, 'autonomy_guard_resumed', { id: state.id, by: 'human' });
    // Reprend l'éventuel run d'agent interrompu dans le cycle courant.
    if (!state.cycleDone && state.lastRunId) {
      try {
        const result = await agent.resume(state.lastRunId, hooks);
        processResult(state, result);
        store.current = state;
        save(dataDir, store);
        emit(state, 'autonomy', { status: state.status, cycle: state.cycle, reply: state.lastReply });
      } catch {
        // Run d'agent indisponible : le cycle sera relancé proprement.
        state.cycleDone = false;
        state.lastRunId = '';
        state.cycle = Math.max(1, state.cycle - 1);
      }
    }
    return continueState(state, store, hooks);
  }

  function pause() {
    if (active.size === 0) return { ok: false, error: 'Aucune exécution autonome active.' };
    const entry = active.values().next().value;
    const state = entry.state;
    if (!state || ['done', 'cancelled', 'stopped', 'error'].includes(state.status)) {
      return { ok: false, error: 'Aucune exécution autonome active.' };
    }
    state.status = 'paused';
    state.updatedAt = new Date().toISOString();
    const store = load(dataDir);
    store.current = state;
    save(dataDir, store);
    if (state.lastRunId && typeof agent.pause === 'function') {
      try {
        agent.pause(state.lastRunId);
      } catch {
        // Run d'agent déjà terminé.
      }
    }
    emit(state, 'autonomy', { status: 'paused', cycle: state.cycle, maxCycles: state.maxCycles });
    return { ok: true, status: 'paused', id: state.id };
  }

  function cancel() {
    const store = load(dataDir);
    const entry = active.values().next().value;
    const state = entry?.state || store.current;
    if (!state || ['done', 'cancelled', 'stopped', 'error'].includes(state.status)) {
      return { ok: false, error: 'Aucune exécution autonome à annuler.' };
    }
    state.status = 'cancelled';
    state.stopReason = 'cancelled';
    state.updatedAt = new Date().toISOString();
    store.current = state;
    save(dataDir, store);
    if (state.lastRunId && typeof agent.cancel === 'function') {
      try {
        agent.cancel(state.lastRunId);
      } catch {
        // Run déjà terminé.
      }
    }
    emit(state, 'autonomy', { status: 'cancelled', cycle: state.cycle, maxCycles: state.maxCycles });
    return { ok: true, status: 'cancelled', id: state.id };
  }

  /** Attend la fin du cycle autonome apres une annulation (5 s maximum). */
  async function waitForIdle(timeoutMs = 5000) {
    const deadline = Date.now() + timeoutMs;
    while (active.size > 0 && Date.now() < deadline) {
      await new Promise((resolve) => setTimeout(resolve, 20));
    }
    return { ok: active.size === 0, active: active.size };
  }

  return {
    run,
    resume,
    pause,
    cancel,
    waitForIdle,
    status: () => status(dataDir, getSettings()),
    markInterrupted: () => markInterrupted(dataDir),
  };
}

module.exports = { createAutonomy, status, markInterrupted, load, fileOf };
