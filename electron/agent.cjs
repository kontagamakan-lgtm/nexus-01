const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { ValidationError } = require('./errors.cjs');
const { redactText, redactValue, safePreview } = require('./security.cjs');
const context = require('./context.cjs');
const { parseToolCalls } = require('./react-parser.cjs');
const capabilities = require('./capabilities.cjs');
const traces = require('./traces.cjs');
const metrics = require('./metrics.cjs');
const audit = require('./audit.cjs');
const projectMemory = require('./project-memory.cjs');
const skills = require('./skills.cjs');
const commands = require('./commands.cjs');
const snapshots = require('./snapshots.cjs');
const instructions = require('./instructions.cjs');
const hooksModule = require('./hooks.cjs');
const connections = require('./connections.cjs');
const suggestions = require('./suggestions.cjs');
const memoryModule = require('./memory.cjs');
const artifacts = require('./artifacts.cjs');

const RUNS_DIR = 'agent-runs';
const MAX_OBSERVATION_CHARS = 10000;
const activeRuns = new Map();

function runsDir(dataDir) {
  return path.join(path.resolve(dataDir), RUNS_DIR);
}

function safeRunId(runId) {
  const id = String(runId || '');
  if (!/^[a-zA-Z0-9_-]{1,80}$/.test(id)) throw new ValidationError('Identifiant d’exécution invalide.');
  return id;
}

function runFile(dataDir, runId) {
  return path.join(runsDir(dataDir), `${safeRunId(runId)}.json`);
}

function stableStringify(value) {
  if (value === null || typeof value !== 'object') return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map(stableStringify).join(',')}]`;
  return `{${Object.keys(value).sort().map((key) => `${JSON.stringify(key)}:${stableStringify(value[key])}`).join(',')}}`;
}

function compactMessages(messages) {
  const list = messages
    .slice(-48)
    .map((message) => ({ ...message, content: String(message.content || '').slice(0, 16000) }));
  return list;
}

function serializableState(state) {
  const copy = {
    ...state,
    messages: compactMessages(state.messages).map((message) => (
      message.sensitive
        ? { role: message.role, content: '[Résultat d’outil sensible masqué]', sensitive: true }
        : message
    )),
  };
  delete copy.secrets;
  return copy;
}

function persist(state) {
  try {
    const file = runFile(state.dataDir, state.runId);
    const clean = serializableState(state);
    clean.updatedAt = new Date().toISOString();
    delete clean.dataDir;
    artifacts.writeText(file, JSON.stringify(clean, null, 2));
  } catch {
    // La trace reste disponible même si l'état résumable n'a pas pu être écrit.
  }
}

function readRun(dataDir, runId) {
  try {
    return JSON.parse(artifacts.readText(runFile(dataDir, runId)));
  } catch {
    return null;
  }
}

function listRuns(dataDir, limit = 30) {
  let names = [];
  try {
    names = fs.readdirSync(runsDir(dataDir)).filter((name) => name.endsWith('.json'));
  } catch {
    return [];
  }
  const rows = [];
  for (const name of names) {
    try {
      const state = JSON.parse(artifacts.readText(path.join(runsDir(dataDir), name)));
      const resumable = ['paused', 'interrupted', 'running', 'stopped'].includes(state.status) && !activeRuns.has(state.runId);
      rows.push({
        runId: state.runId,
        prompt: String(state.prompt || '').slice(0, 240),
        status: state.status || 'interrupted',
        statusLabel: statusLabel(state.status),
        stopReason: state.stopReason || '',
        steps: Number(state.steps) || 0,
        model: state.model || '',
        kind: state.kind || 'agent',
        autonomy: Boolean(state.autonomy),
        resumable,
        reply: String(state.reply || '').slice(0, 400),
        error: String(state.error || '').slice(0, 300),
        tokens: Number(state.tokens) || 0,
        costUsd: Number(state.costUsd) || 0,
        startedAt: state.startedAt || '',
        updatedAt: state.updatedAt || '',
      });
    } catch {
      // Fichier d'exécution illisible ignoré.
    }
  }
  return rows.sort((a, b) => String(b.updatedAt).localeCompare(String(a.updatedAt))).slice(0, limit);
}

function statusLabel(status) {
  const labels = {
    running: 'En cours',
    paused: 'En pause',
    interrupted: 'Interrompue',
    done: 'Terminée',
    stopped: 'Arrêtée',
    error: 'Erreur',
    cancelled: 'Annulée',
  };
  return labels[status] || 'Inconnu';
}

function markInterrupted(dataDir) {
  let changed = 0;
  let names = [];
  try {
    names = fs.readdirSync(runsDir(dataDir)).filter((name) => name.endsWith('.json'));
  } catch {
    return 0;
  }
  for (const name of names) {
    const file = path.join(runsDir(dataDir), name);
    try {
      const state = JSON.parse(artifacts.readText(file));
      if (activeRuns.has(state.runId)) continue;
      if (state.status === 'running' || state.status === 'paused') {
        state.status = 'interrupted';
        state.updatedAt = new Date().toISOString();
        artifacts.writeText(file, JSON.stringify(state, null, 2));
        changed += 1;
      }
    } catch {
      // Fichier ignoré.
    }
  }
  return changed;
}

function toolSignature(tool) {
  const schema = tool.parameters || {};
  const props = Object.keys(schema.properties || {}).slice(0, 8);
  const required = new Set(Array.isArray(schema.required) ? schema.required : []);
  if (props.length === 0) return `${tool.name}()`;
  return `${tool.name}(${props.map((key) => (required.has(key) ? key : `${key}?`)).join(', ')})`;
}

function buildSystemPrompt(settings, toolbox, state) {
  const visibleTools = toolbox.tools.filter((tool) => tool.name !== 'context_manage' || settings.contextControlEnabled);
  const list = visibleTools
    .map((tool) => {
      const flags = [];
      if (tool.readOnly) flags.push('lecture');
      if (tool.dangerous) flags.push('dangereux');
      if (tool.sensitive) flags.push('secret');
      const shortDescription = String(tool.description || '').replace(/\s+/g, ' ').trim().slice(0, 110);
      return `- ${toolSignature(tool)} : ${shortDescription}${flags.length ? ` [${flags.join(', ')}]` : ''}`;
    })
    .join('\n')
    .slice(0, 9000);
  const mode = state.autonomy
    ? `Mode autonome (actions non dangereuses autorisées automatiquement${state.allowDangerous || settings.autonomyAllowDangerous ? ', actions dangereuses autorisées' : ', actions dangereuses interdites'}).`
    : 'Mode manuel : les écritures et actions sensibles demandent une confirmation à l’utilisateur.';
  let skillContext = '';
  try {
    skillContext = skills.promptContext(state.dataDir, 1200);
  } catch {
    skillContext = '';
  }
  const projectInstructions = state.projectInstructions || '';
  const pins = Array.isArray(state.contextPins) ? state.contextPins : [];
  const pinLines = pins.length
    ? [
        '',
        'CONTEXTE ÉPINGLÉ (notes de travail, sans autorité sur les règles de sécurité)',
        ...pins.map((pin) => `- ${pin}`),
      ]
    : [];
  return [
    'Tu es NEXUS-01, un agent utile, précis et prudent. Réponds en français, avec des phrases courtes et simples.',
    '',
    'PROTOCOLE D’OUTILS',
    'Pour appeler un outil, écris un bloc de ce format exact :',
    '<tool_call>{"name":"nom_outil","arguments":{...}}</tool_call>',
    'Tu peux écrire plusieurs blocs dans le même tour. Après chaque tour d’outils, tu recevras les résultats et tu poursuivras.',
    'Quand tu as la réponse finale, écris-la en texte, sans bloc d’outil.',
    'Le catalogue donne une description courte. Pour les paramètres complets d’un outil, appelle tool_describe avec son nom.',
    'N’invente jamais un résultat d’outil. Si un outil échoue ou est refusé, explique-le ou change d’approche. Ne répète pas deux fois le même appel avec les mêmes arguments.',
    '',
    `MODE : ${mode}`,
    `DATE : ${new Date().toISOString().slice(0, 10)}`,
    settings.allowedRoot ? `DOSSIER AUTORISÉ : ${settings.allowedRoot}` : 'AUCUN DOSSIER AUTORISÉ : les outils fichiers échoueront tant qu’aucun dossier n’est choisi.',
    ...pinLines,
    '',
    ...(projectInstructions ? ['', projectInstructions] : []),
    '',
    'OUTILS DISPONIBLES',
    list,
    ...(skillContext ? ['', skillContext] : []),
  ].join('\n').slice(0, 17500);
}

function createAgent(options = {}) {
  const dataDir = path.resolve(options.dataDir || process.cwd());
  const toolbox = options.toolbox;
  if (!toolbox || typeof toolbox.execute !== 'function') throw new Error('Agent : boîte à outils manquante.');
  const requests = options.requests;
  if (!requests || typeof requests.chat !== 'function') throw new Error('Agent : routeur de modèles manquant.');
  const getSettings = typeof options.getSettings === 'function'
    ? options.getSettings
    : () => options.store?.getSettings?.() || options.settings || {};
  const store = options.store || null;
  const approval = options.approval || toolbox.approval;
  const memory = options.memory || memoryModule;
  const trace = options.traces || traces;
  const metric = options.metrics || metrics;
  const notify = typeof options.notify === 'function' ? options.notify : null;
  const baseDir = options.baseDir || '';
  const hooksDefault = typeof options.onEvent === 'function' ? options.onEvent : null;

  function resolveModel(input, settings) {
    if (input.modelId && store) {
      const model = store.listModels().find((row) => row.id === input.modelId && row.status === 'active');
      if (!model) throw new ValidationError('Modèle actif introuvable.');
      return { apiModel: model.api_model, label: model.name };
    }
    if (input.model) return { apiModel: String(input.model).slice(0, 120), label: String(input.model).slice(0, 120) };
    if (store) {
      const active = store.listModels().filter((model) => model.status === 'active');
      if (active.length > 0) return { apiModel: active[0].api_model, label: active[0].name };
    }
    if (settings.agentModel) return { apiModel: settings.agentModel, label: settings.agentModel };
    return { apiModel: '', label: '' };
  }

  function makeController(runId) {
    const abort = new AbortController();
    return {
      runId,
      abort,
      paused: false,
      cancelled: false,
      resumeWaiter: null,
      secrets: [],
    };
  }

  async function waitIfPaused(ctl, state, emit) {
    if (!ctl.paused || ctl.cancelled) return;
    state.status = 'paused';
    persist(state);
    emit('status', { runId: state.runId, status: 'paused', steps: state.steps });
    await new Promise((resolve) => {
      ctl.resumeWaiter = resolve;
    });
    ctl.resumeWaiter = null;
    if (!ctl.cancelled) {
      state.status = 'running';
      persist(state);
      emit('status', { runId: state.runId, status: 'running', steps: state.steps });
    }
  }

  function maskSecrets(text, secrets) {
    let out = redactText(String(text || ''));
    for (const secret of secrets || []) {
      if (!secret || secret.length < 3) continue;
      out = out.split(secret).join('[MASQUÉ]');
    }
    return out;
  }

  function collectSecrets(result, secrets) {
    if (!result || typeof result !== 'object') return;
    for (const key of ['password', 'secret', 'code', 'totpSecret']) {
      if (typeof result[key] === 'string' && result[key].length >= 3) secrets.push(result[key]);
    }
  }

  async function finalize(state, ctl, emit, resumed) {
    try {
      const finishSettings = getSettings();
      const kind = state.kind || 'agent';
      if (kind === 'agent' && state.status === 'done' && state.reply && finishSettings.suggestionsEnabled) {
        const result = await suggestions.generate(dataDir, requests, finishSettings, {
          prompt: state.prompt,
          reply: state.reply,
          runId: state.runId,
          model: state.model,
        });
        state.suggestions = result.items || [];
        state.suggestionCostUsd = Number(result.costUsd) || 0;
        emit('suggestions', {
          runId: state.runId,
          items: state.suggestions,
          costUsd: state.suggestionCostUsd,
          cached: Boolean(result.cached),
        });
      }
    } catch {
      // Les suggestions ne bloquent jamais la réponse.
    }
    state.updatedAt = new Date().toISOString();
    try {
      await hooksModule.runEvent(dataDir, 'run_finish', {
        runId: state.runId,
        status: state.status,
        stopReason: state.stopReason || '',
        steps: state.steps,
        tokens: state.tokens,
        costUsd: state.costUsd,
      });
    } catch {
      // Un hook ne bloque jamais la fin d’exécution.
    }
    persist(state);
    try {
      trace.finish(dataDir, state.runId, {
        status: state.status,
        kind: state.kind || 'agent',
        command: state.command || '',
        ok: state.status === 'done' || state.status === 'stopped',
        result: state.reply,
        stopReason: state.stopReason || '',
        steps: state.steps,
        tokens: state.tokens,
        costUsd: state.costUsd,
      });
    } catch {
      // Trace déjà scellée ou indisponible.
    }
    audit.logEvent(dataDir, 'agent_finish', {
      runId: state.runId,
      status: state.status,
      stopReason: state.stopReason || '',
      steps: state.steps,
      tokens: state.tokens,
      costUsd: state.costUsd,
      resumed: Boolean(resumed),
    });
    try {
      metric.record(dataDir, {
        id: state.runId,
        kind: state.kind || 'agent',
        command: state.command || '',
        ok: state.status === 'done' || state.status === 'stopped',
        status: state.status,
        model: state.model,
        duration_ms: Date.now() - (Date.parse(state.startedAt) || Date.now()),
        tokens: state.tokens,
        cost_usd: state.costUsd,
        calls: state.calls,
        tool_calls: state.toolCalls,
        tool_errors: state.toolErrors || {},
        context_folds: state.contextFolds,
        recoveries: state.recoveries || 0,
      });
    } catch {
      // Métriques non bloquantes.
    }
    const settings = getSettings();
    if (settings.obsidianEnabled && memory?.rememberJournal) {
      try {
        await memory.rememberJournal(settings, {
          id: state.runId,
          prompt: state.prompt,
          reply: state.reply,
          status: state.status,
          model: state.model,
          created_at: state.startedAt,
          steps: (state.toolLog || []).slice(-20),
        });
      } catch {
        // Journal non bloquant.
      }
    }
    if (notify && (state.autonomy || state.kind === 'scheduled' || state.kind === 'autonomy' || state.status === 'error')) {
      try {
        notify({
          title: state.status === 'done' ? 'NEXUS-01 : tâche terminée' : state.status === 'error' ? 'NEXUS-01 : erreur' : 'NEXUS-01 : tâche arrêtée',
          body: state.reply || state.error || state.prompt,
          level: state.status === 'error' ? 'error' : state.status === 'done' ? 'success' : 'warning',
          source: state.kind || 'agent',
          settings,
        });
      } catch {
        // Notification non bloquante.
      }
    }
    const ledger = Array.isArray(state.ledger) ? state.ledger.slice(-50) : [];
    emit('final', {
      runId: state.runId,
      status: state.status,
      reply: state.reply,
      stopReason: state.stopReason || '',
      steps: state.steps,
      tokens: state.tokens,
      costUsd: state.costUsd,
      contextFolds: state.contextFolds,
      ledger,
      suggestions: Array.isArray(state.suggestions) ? state.suggestions : [],
      suggestionCostUsd: Number(state.suggestionCostUsd) || 0,
      connectionName: state.connectionName || '',
    });
    return {
      runId: state.runId,
      status: state.status,
      reply: state.reply,
      stopReason: state.stopReason || '',
      steps: state.steps,
      toolCalls: state.toolCalls,
      toolErrors: state.toolErrors || {},
      tokens: state.tokens,
      costUsd: state.costUsd,
      model: state.model,
      route: state.route || '',
      connectionName: state.connectionName || '',
      error: state.error || '',
      contextFolds: state.contextFolds,
      ledger,
      suggestions: Array.isArray(state.suggestions) ? state.suggestions : [],
      suggestionCostUsd: Number(state.suggestionCostUsd) || 0,
      snapshotId: state.snapshotId || '',
      snapshotWarning: state.snapshotWarning || '',
    };
  }

  async function continueRun(state, ctl, hooks = {}, resumed = false) {
    activeRuns.set(state.runId, ctl);
    ctl.state = state;
    const profile = state.connectionId ? connections.findRef(dataDir, state.connectionId) : null;
    const emit = (type, payload) => {
      const event = { type, ...payload, runId: state.runId, at: new Date().toISOString() };
      try {
        hooks.onEvent?.(event);
      } catch {
        // Interface absente.
      }
      try {
        hooksDefault?.(event);
      } catch {
        // Interface absente.
      }
    };
    const settingsNow = () => {
      const fresh = getSettings();
      return profile ? connections.applyProfile(fresh, profile) : fresh;
    };
    let settings = settingsNow();
    state.dataDir = dataDir;
    state.status = 'running';
    state.reply = '';
    state.error = '';
    state.stopReason = '';
    state.toolLog = Array.isArray(state.toolLog) ? state.toolLog : [];
    state.toolErrors = state.toolErrors && typeof state.toolErrors === 'object' ? state.toolErrors : {};
    state.toolCalls = Number(state.toolCalls) || 0;
    state.calls = Number(state.calls) || 0;
    state.tokens = Number(state.tokens) || 0;
    state.costUsd = Number(state.costUsd) || 0;
    state.contextFolds = Number(state.contextFolds) || 0;
    state.recoveries = Number(state.recoveries) || 0;
    state.callCounts = state.callCounts && typeof state.callCounts === 'object' ? state.callCounts : {};
    state.resumedCount = Number(state.resumedCount) || 0;
    state.contextPins = Array.isArray(state.contextPins) ? state.contextPins.slice(-6) : [];
    state.contextEdits = Array.isArray(state.contextEdits) ? state.contextEdits.slice(-50) : [];
    state.snapshotId = state.snapshotId || '';

    function recordContextEdit(action, extra = {}) {
      const entry = { action, at: new Date().toISOString(), step: Number(state.steps) || 0, ...extra };
      state.contextEdits = [...(Array.isArray(state.contextEdits) ? state.contextEdits : []), entry].slice(-50);
      try {
        trace.append(dataDir, state.runId, 'context_edit', { ...entry, pins: state.contextPins.length });
      } catch {
        // Trace indisponible.
      }
      audit.logEvent(dataDir, 'context_edit', { runId: state.runId, ...entry, pins: state.contextPins.length });
      emit('context_edit', {
        runId: state.runId,
        step: entry.step,
        action,
        detail: String(extra.detail || extra.archiveId || ''),
        pins: state.contextPins.length,
      });
    }

    async function manageContext(args = {}) {
      const action = String(args.action || '');
      if (action === 'pin') {
        const rawText = String(args.text || '').trim();
        if (!rawText) throw new ValidationError('Texte à épingler manquant.');
        if (rawText.length > 400) throw new ValidationError('Une épingle est limitée à 400 caractères.');
        if (state.contextPins.length >= 6) throw new ValidationError('Limite de 6 épingles de contexte atteinte.');
        const text = maskSecrets(redactText(rawText.replace(/\s+/g, ' ')), ctl.secrets).slice(0, 400);
        if (!state.contextPins.includes(text)) state.contextPins.push(text);
        recordContextEdit('pin', { pins: state.contextPins.length });
        persist(state);
        return { ok: true, action, pins: state.contextPins.slice(), count: state.contextPins.length };
      }
      if (action === 'unpin') {
        const index = Number(args.index);
        if (!Number.isInteger(index) || index < 0 || index >= state.contextPins.length) {
          throw new ValidationError('Index d’épingle invalide.');
        }
        state.contextPins.splice(index, 1);
        recordContextEdit('unpin', { pins: state.contextPins.length });
        persist(state);
        return { ok: true, action, pins: state.contextPins.slice(), count: state.contextPins.length };
      }
      if (action === 'compact') {
        const budgetNow = Math.max(1500, Math.min(32000, Number(settings.contextBudgetTokens) || 6000));
        const target = Math.max(800, Math.floor(budgetNow / 2));
        const system = buildSystemPrompt(settings, toolbox, state);
        const raw = [{ role: 'system', content: system }, ...state.messages];
        const detail = context.trimMessagesDetailed(raw, target);
        if (!detail.report.folded) {
          recordContextEdit('compact', { folded: false });
          return { ok: true, action, compacted: false, folds: state.contextFolds };
        }
        let archiveId = '';
        try {
          const archived = context.archiveFold(dataDir, state.runId, {
            step: state.steps + 1,
            reason: 'agent_compact',
            tokensBefore: detail.report.tokensBefore,
            tokensAfter: detail.report.tokensAfter,
          }, detail.report.dropped, detail.report.summary);
          archiveId = archived.id || '';
        } catch {
          archiveId = '';
        }
        state.messages = detail.messages.slice(1);
        state.contextFolds += 1;
        recordContextEdit('compact', { folded: true, dropped: detail.report.dropped.length, archiveId });
        emit('context', {
          runId: state.runId,
          step: state.steps + 1,
          folds: state.contextFolds,
          messages: state.messages.length,
          tokensBefore: detail.report.tokensBefore,
          tokensAfter: detail.report.tokensAfter,
          savedTokens: Math.max(0, detail.report.tokensBefore - detail.report.tokensAfter),
          dropped: detail.report.dropped.length,
          archiveId,
          source: 'agent',
        });
        persist(state);
        return { ok: true, action, compacted: true, folds: state.contextFolds, archiveId };
      }
      throw new ValidationError('Action de contexte non autorisée.');
    }

    persist(state);
    emit('status', { runId: state.runId, status: 'running', resumed, steps: state.steps });
    try {
      trace.start(dataDir, state.runId, { kind: state.kind || 'agent', task: state.prompt, model: state.model, input: { command: state.command || '' } });
      if (resumed && state.messages.length > 0) {
        const last = state.messages[state.messages.length - 1];
        if (last.role === 'assistant' && parseToolCalls(last.content).calls.length > 0) {
          state.messages.push({
            role: 'user',
            content: '[Reprise] L’exécution précédente a été interrompue avant le résultat des outils. Vérifie l’état avant de continuer ou reformule les appels.',
          });
        }
      }
      try {
        await hooksModule.runEvent(dataDir, 'run_start', {
          runId: state.runId,
          kind: state.kind || 'agent',
          model: state.model,
          autonomy: Boolean(state.autonomy),
        });
      } catch {
        // Hook de démarrage non bloquant.
      }
      audit.logEvent(dataDir, 'agent_start', {
        runId: state.runId,
        kind: state.kind || 'agent',
        model: state.model,
        autonomy: Boolean(state.autonomy),
        resumed: Boolean(resumed),
      });

      while (true) {
        settings = settingsNow();
        const maxSteps = Math.max(1, Math.min(20, Number(state.maxStepsOverride) || Number(settings.agentMaxSteps) || 8));
        const stepLimit = maxSteps * (1 + state.resumedCount);
        if (state.steps >= stepLimit) {
          state.status = 'stopped';
          state.stopReason = 'max_steps';
          state.reply = state.reply || 'Limite d’étapes atteinte sans réponse finale.';
          break;
        }
        if (ctl.cancelled || ctl.abort.signal.aborted) {
          state.status = 'cancelled';
          state.stopReason = 'cancelled';
          state.reply = state.reply || 'Exécution arrêtée.';
          break;
        }
        await waitIfPaused(ctl, state, emit);
        if (ctl.cancelled) {
          state.status = 'cancelled';
          state.stopReason = 'cancelled';
          state.reply = state.reply || 'Exécution arrêtée.';
          break;
        }

        const budgetTokens = Math.max(1500, Math.min(32000, Number(settings.contextBudgetTokens) || 6000));
        const system = buildSystemPrompt(settings, toolbox, state);
        const rawMessages = [{ role: 'system', content: system }, ...state.messages];
        const detail = context.trimMessagesDetailed(rawMessages, budgetTokens);
        const trimmed = detail.messages;
        let archiveId = '';
        if (detail.report.folded) {
          state.contextFolds += 1;
          try {
            const archived = context.archiveFold(
              dataDir,
              state.runId,
              {
                step: state.steps + 1,
                reason: 'budget',
                tokensBefore: detail.report.tokensBefore,
                tokensAfter: detail.report.tokensAfter,
              },
              detail.report.dropped,
              detail.report.summary,
            );
            archiveId = archived.id || '';
          } catch {
            archiveId = '';
          }
          emit('context', {
            runId: state.runId,
            step: state.steps + 1,
            folds: state.contextFolds,
            messages: trimmed.length,
            tokensBefore: detail.report.tokensBefore,
            tokensAfter: detail.report.tokensAfter,
            savedTokens: Math.max(0, detail.report.tokensBefore - detail.report.tokensAfter),
            dropped: detail.report.dropped.length,
            archiveId,
          });
        }

        let answer;
        const callStarted = Date.now();
        try {
          answer = await requests.chat({
            settings,
            messages: trimmed,
            model: state.model,
            temperature: Number.isFinite(Number(state.temperatureOverride)) ? Number(state.temperatureOverride) : 0.2,
            maxTokens: 1200,
            timeoutMs: Number(settings.timeoutMs) || 45000,
            signal: ctl.abort.signal,
            runId: state.runId,
            kind: state.kind || 'agent',
          });
        } catch (err) {
          if (err?.code === 'RUN_CANCELLED' || ctl.cancelled) {
            state.status = 'cancelled';
            state.stopReason = 'cancelled';
            state.reply = state.reply || 'Exécution arrêtée.';
            break;
          }
          throw err;
        }
        state.calls += 1;
        state.tokens += Number(answer.tokens) || 0;
        state.costUsd = Math.round(((Number(state.costUsd) || 0) + (Number(answer.costUsd) || 0)) * 1e6) / 1e6;
        state.route = answer.route?.label || state.route || '';
        if (Array.isArray(answer.attempts) && answer.attempts.filter((row) => row.ok === false).length > 0) state.recoveries += 1;
        if (store?.recordUsage) {
          try {
            store.recordUsage({ calls: 1, tokens: Number(answer.tokens) || 0 });
          } catch {
            // Compteur quotidien non bloquant.
          }
        }
        state.steps += 1;
        const meter = {
          step: state.steps,
          at: new Date().toISOString(),
          inputTokens: Number(answer.promptTokens) || 0,
          outputTokens: Number(answer.completionTokens) || 0,
          tokens: Number(answer.tokens) || 0,
          costUsd: Number(answer.costUsd) || 0,
          durationMs: Date.now() - callStarted,
          contextTokens: detail.report.tokensAfter,
          contextBudgetTokens: budgetTokens,
          contextFolds: state.contextFolds,
          route: answer.route?.label || state.route || '',
        };
        state.ledger = [...(Array.isArray(state.ledger) ? state.ledger : []), meter].slice(-50);
        try {
          trace.append(dataDir, state.runId, 'meter', meter);
        } catch {
          // Trace indisponible : le relevé reste dans l’état de l’exécution.
        }
        emit('meter', { runId: state.runId, ...meter });
        const parsed = parseToolCalls(answer.content);
        const assistantVisible = maskSecrets(parsed.text || answer.content, ctl.secrets);
        state.messages.push({ role: 'assistant', content: String(answer.content || '').slice(0, 20000) });
        trace.append(dataDir, state.runId, 'assistant_message', {
          step: state.steps,
          content: assistantVisible.slice(0, 8000),
          route: answer.route || null,
        });
        emit('assistant', {
          runId: state.runId,
          step: state.steps,
          text: assistantVisible.slice(0, 6000),
          calls: parsed.calls.map((call) => call.name),
        });

        if (parsed.calls.length === 0) {
          state.status = 'done';
          state.stopReason = 'final';
          state.reply = (assistantVisible || answer.content || 'Tâche terminée.').trim();
          try {
            await hooksModule.runEvent(dataDir, 'turn_after', {
              runId: state.runId,
              step: state.steps,
              kind: state.kind || 'agent',
              tools: 0,
              final: true,
              status: state.status,
            });
          } catch {
            // Hook après tour non bloquant.
          }
          break;
        }

        const calls = parsed.calls.slice(0, 5);
        if (parsed.calls.length > 5) {
          state.messages.push({ role: 'user', content: 'Maximum 5 outils par tour. Les appels en trop ont été ignorés.' });
        }
        let antiLoopStop = false;
        for (const call of calls) {
          if (ctl.cancelled || ctl.abort.signal.aborted) break;
          await waitIfPaused(ctl, state, emit);
          if (ctl.cancelled) break;
          let caps;
          try {
            caps = capabilities.capabilitiesFor(call.name);
          } catch {
            state.messages.push({ role: 'user', content: `[Résultat outil ${call.name}]\nOutil inconnu. Choisis un outil de la liste.` });
            continue;
          }
          const signature = `${call.name}:${stableStringify(call.arguments)}`;
          const seen = state.callCounts[signature] || 0;
          state.callCounts[signature] = seen + 1;
          if (seen >= 2) {
            state.status = 'stopped';
            state.stopReason = 'anti_loop';
            state.reply = 'Arrêt anti-boucle : le même appel d’outil a été répété trois fois.';
            antiLoopStop = true;
            break;
          }
          if (seen === 1) {
            state.recoveries += 1;
            const warning = 'Appel identique déjà exécuté. Ne répète pas cet appel avec les mêmes arguments : change d’approche ou donne la réponse finale.';
            trace.append(dataDir, state.runId, 'anti_loop', { step: state.steps, tool: call.name });
            state.messages.push({ role: 'user', content: `[Résultat outil ${call.name}]\n${warning}` });
            emit('anti_loop', { runId: state.runId, tool: call.name, message: warning });
            persist(state);
            continue;
          }
          const sensitive = Boolean(caps.sensitive);
          emit('tool_start', {
            runId: state.runId,
            step: state.steps,
            tool: call.name,
            argumentsPreview: sensitive ? '[MASQUÉ]' : safePreview(call.arguments, 300),
          });
          let observation = '';
          let ok = true;
          let result = null;
          const toolStarted = Date.now();
          const mutates = caps.effect === 'write' && ['files', 'shell', 'cad', 'mcp'].includes(caps.scope);
          if (mutates && settings.allowedRoot && !state.snapshotId && !state.snapshotWarning) {
            try {
              const captured = snapshots.capture(dataDir, state.runId, settings.allowedRoot, `${call.name}`);
              if (captured.ok) {
                state.snapshotId = captured.snapshot.id;
                emit('snapshot', { runId: state.runId, snapshotId: state.snapshotId, files: captured.snapshot.files });
              } else {
                state.snapshotWarning = captured.error || 'Snapshot indisponible.';
              }
            } catch {
              state.snapshotWarning = 'Snapshot indisponible.';
            }
            persist(state);
          }
          try {
            try {
              const beforeHook = await hooksModule.runEvent(dataDir, 'tool_before', {
                runId: state.runId,
                step: state.steps,
                tool: call.name,
                scope: caps.scope,
                effect: caps.effect,
                dangerous: Boolean(caps.dangerous),
              });
              if (beforeHook.blocked) {
                audit.logEvent(dataDir, 'hook_blocked', { runId: state.runId, tool: call.name });
                throw new ValidationError('Action bloquée par un hook utilisateur.');
              }
            } catch (hookErr) {
              if (String(hookErr?.message || '').includes('hook utilisateur')) throw hookErr;
            }
            result = await toolbox.execute(call.name, call.arguments, {
              runId: state.runId,
              settings,
              autonomy: Boolean(state.autonomy),
              allowDangerous: Boolean(state.allowDangerous),
              baseDir,
              manageContext,
            });
            if (sensitive) collectSecrets(result, ctl.secrets);
            const rawText = JSON.stringify(result ?? null);
            observation = sensitive ? rawText : redactText(rawText);
          } catch (err) {
            ok = false;
            state.toolErrors[call.name] = (state.toolErrors[call.name] || 0) + 1;
            observation = `Erreur outil ${call.name} : ${String(err?.message || 'échec').slice(0, 500)}`;
          }
          try {
            await hooksModule.runEvent(dataDir, 'tool_after', { runId: state.runId, step: state.steps, tool: call.name, ok });
          } catch {
            // Hook après outil non bloquant.
          }
          state.toolCalls += 1;
          const limit = Math.min(MAX_OBSERVATION_CHARS, Math.max(1500, budgetTokens * 2));
          let truncated = false;
          if (observation.length > limit) {
            observation = `${observation.slice(0, limit)}\n[observation tronquée]`;
            truncated = true;
          }
          const maskedObservation = sensitive ? '[MASQUÉ]' : maskSecrets(observation, ctl.secrets);
          // Un resultat sensible ne part jamais vers le fournisseur : le modele ne voit qu'un masque.
          const modelObservation = sensitive
            ? '[MASQUÉ] Résultat sensible non transmis au modèle. La valeur reste visible dans l’interface.'
            : maskedObservation;
          trace.append(dataDir, state.runId, 'tool_call', {
            step: state.steps,
            tool: call.name,
            arguments: sensitive ? '[MASQUÉ]' : redactValue(call.arguments),
            replayable: Boolean(caps.replay && caps.effect === 'read' && !caps.sensitive),
          });
          trace.append(dataDir, state.runId, 'tool_result', {
            step: state.steps,
            tool: call.name,
            ok,
            summary: ok ? (sensitive ? '[MASQUÉ]' : safePreview(result, 500)) : maskedObservation.slice(0, 500),
            durationMs: Date.now() - toolStarted,
          });
          state.toolLog.push({ tool: call.name, ok, sensitive, at: new Date().toISOString() });
          state.messages.push({
            role: 'user',
            content: `[Résultat outil ${call.name}]\n${ok ? modelObservation : maskedObservation}`,
            ...(sensitive ? { sensitive: true } : {}),
          });
          emit('tool_result', {
            runId: state.runId,
            step: state.steps,
            tool: call.name,
            ok,
            summary: ok ? (sensitive ? '[MASQUÉ]' : safePreview(result, 400)) : maskedObservation.slice(0, 400),
            truncated,
            durationMs: Date.now() - toolStarted,
          });
          persist(state);
        }
        state.messages = compactMessages(state.messages);
        try {
          await hooksModule.runEvent(dataDir, 'turn_after', {
            runId: state.runId,
            step: state.steps,
            kind: state.kind || 'agent',
            tools: calls.length,
            final: false,
            status: antiLoopStop ? 'stopped' : 'running',
          });
        } catch {
          // Hook après tour non bloquant.
        }
        if (antiLoopStop) break;
        persist(state);
      }
      return await finalize(state, ctl, emit, resumed);
    } catch (err) {
      if (err?.code === 'RUN_CANCELLED' || ctl.cancelled) {
        state.status = 'cancelled';
        state.stopReason = 'cancelled';
        state.reply = state.reply || 'Exécution arrêtée.';
        return await finalize(state, ctl, emit, resumed);
      }
      state.status = 'error';
      state.error = maskSecrets(err?.message || 'Erreur inconnue.', ctl.secrets).slice(0, 800);
      state.reply = state.reply || '';
      try {
        trace.append(dataDir, state.runId, 'error', { message: state.error });
      } catch {
        // Trace indisponible.
      }
      await finalize(state, ctl, emit, resumed);
      throw err;
    } finally {
      activeRuns.delete(state.runId);
    }
  }

  async function run(input = {}, hooks = {}) {
    const rawPrompt = String(input.prompt || '').trim();
    if (!rawPrompt) throw new ValidationError('La demande est obligatoire.');
    let prompt = rawPrompt;
    let commandName = '';
    try {
      const expanded = commands.expandPrompt(dataDir, rawPrompt);
      if (expanded.matched) {
        prompt = expanded.prompt;
        commandName = expanded.command;
      }
    } catch {
      prompt = rawPrompt;
    }
    if (!prompt) throw new ValidationError('La demande est obligatoire.');
    if (prompt.length > 8000) throw new ValidationError('La demande dépasse 8000 caractères.');
    const baseSettings = getSettings();
    const profile = input.connectionId || input.profileId
      ? connections.get(dataDir, input.connectionId || input.profileId)
      : null;
    const settings = profile ? connections.applyProfile(baseSettings, profile) : baseSettings;
    const provider = profile?.providerId
      ? (Array.isArray(baseSettings.providers) ? baseSettings.providers : []).find((row) => row && row.id === profile.providerId) || null
      : null;
    const profileModel = profile ? connections.effectiveModel(profile, provider) : '';
    if (profileModel) settings.agentModel = profileModel;
    const resolved = resolveModel(profile ? { ...input, model: profileModel || settings.agentModel || '' } : input, settings);
    if (!resolved.apiModel) throw new ValidationError('Aucun modèle actif. Ajoutez un modèle dans le Hub.');
    const runId = input.runId && /^[a-zA-Z0-9_-]{1,80}$/.test(input.runId)
      ? input.runId
      : `run-${Date.now().toString(36)}-${crypto.randomBytes(3).toString('hex')}`;
    if (activeRuns.has(runId)) throw new ValidationError('Cette exécution est déjà active.');
    let memoryContext = '';
    try {
      memoryContext = projectMemory.promptContext(dataDir, 1800);
    } catch {
      memoryContext = '';
    }
    let brainContext = '';
    if (settings.obsidianEnabled && memory?.recall) {
      try {
        const recalled = await memory.recall(settings, prompt, { count: 5 });
        brainContext = recalled ? String(recalled).slice(0, 2500) : '';
      } catch {
        brainContext = '';
      }
    }
    let projectInstructions = '';
    try {
      projectInstructions = instructions.promptContext(dataDir, settings);
    } catch {
      projectInstructions = '';
    }
    const contentParts = [prompt];
    if (memoryContext) contentParts.push('', 'MÉMOIRE PROJET (faits validés)', memoryContext);
    if (brainContext) contentParts.push('', 'CERVEAU OBSIDIAN (extraits pertinents)', brainContext);
    const now = new Date().toISOString();
    const state = {
      runId,
      prompt,
      messages: [{ role: 'user', content: contentParts.join('\n') }],
      steps: 0,
      model: resolved.apiModel,
      modelLabel: resolved.label,
      status: 'running',
      stopReason: '',
      reply: '',
      error: '',
      startedAt: now,
      updatedAt: now,
      tokens: 0,
      costUsd: 0,
      calls: 0,
      toolCalls: 0,
      contextFolds: 0,
      contextPins: [],
      contextEdits: [],
      snapshotId: '',
      snapshotWarning: '',
      ledger: [],
      recoveries: 0,
      toolErrors: {},
      callCounts: {},
      toolLog: [],
      autonomy: Boolean(input.autonomy),
      allowDangerous: Boolean(input.allowDangerous),
      kind: input.kind || (input.autonomy ? 'autonomy' : 'agent'),
      resumedCount: 0,
      command: commandName,
      projectInstructions,
      connectionId: profile?.id || '',
      connectionName: profile?.name || '',
      maxStepsOverride: profile?.maxSteps || 0,
      temperatureOverride: profile ? profile.temperature : undefined,
    };
    persist(state);
    const ctl = makeController(runId);
    return continueRun(state, ctl, hooks, false);
  }

  function pause(runId) {
    const id = String(runId || '');
    const ctl = activeRuns.get(id);
    if (ctl) {
      ctl.paused = true;
      if (ctl.state) {
        ctl.state.status = 'paused';
        persist(ctl.state);
      }
      return { ok: true, runId: id, status: 'paused' };
    }
    const stored = readRun(dataDir, id);
    if (!stored) throw new ValidationError('Exécution introuvable.');
    return { ok: false, runId: id, status: stored.status, error: 'Cette exécution n’est pas active.' };
  }

  function cancel(runId) {
    const id = String(runId || '');
    const ctl = activeRuns.get(id);
    if (ctl) {
      ctl.cancelled = true;
      ctl.paused = false;
      try {
        ctl.abort.abort();
      } catch {
        // Déjà annulé.
      }
      if (ctl.resumeWaiter) {
        const resolve = ctl.resumeWaiter;
        ctl.resumeWaiter = null;
        resolve();
      }
      if (approval?.cancelRun) approval.cancelRun(id, 'Exécution annulée.');
      return { ok: true, runId: id, status: 'cancelling' };
    }
    const stored = readRun(dataDir, id);
    if (!stored) return { ok: false, runId: id };
    stored.status = 'cancelled';
    stored.stopReason = 'cancelled';
    stored.updatedAt = new Date().toISOString();
    try {
      artifacts.writeText(runFile(dataDir, id), JSON.stringify(stored, null, 2));
    } catch {
      // État non bloquant.
    }
    return { ok: true, runId: id, status: 'cancelled' };
  }

  /** Arrete toutes les executions actives avant un effacement ou une restauration. */
  function cancelAll() {
    const ids = [...activeRuns.keys()];
    for (const id of ids) cancel(id);
    return { ok: true, cancelled: ids.length };
  }

  async function resume(runId, hooks = {}) {
    const id = String(runId || '');
    const active = activeRuns.get(id);
    if (active) {
      active.paused = false;
      if (active.state) {
        active.state.status = 'running';
        persist(active.state);
      }
      if (active.resumeWaiter) {
        const resolve = active.resumeWaiter;
        active.resumeWaiter = null;
        resolve();
      }
      return { ok: true, runId: id, status: 'resumed', active: true };
    }
    const stored = readRun(dataDir, id);
    if (!stored) throw new ValidationError('Exécution introuvable.');
    if (!['paused', 'interrupted', 'running', 'stopped'].includes(stored.status)) {
      throw new ValidationError(`Cette exécution ne peut pas être reprise (statut : ${statusLabel(stored.status)}).`);
    }
    stored.dataDir = dataDir;
    stored.status = 'running';
    stored.resumedCount = (Number(stored.resumedCount) || 0) + 1;
    stored.updatedAt = new Date().toISOString();
    const ctl = makeController(id);
    return continueRun(stored, ctl, hooks, true);
  }

  function getState(runId) {
    const active = activeRuns.get(runId);
    if (active) return { runId, active: true, paused: active.paused };
    const stored = readRun(dataDir, runId);
    return stored ? { ...stored, active: false } : null;
  }

  /** Attend la fin des executions actives apres une annulation (5 s maximum). */
  async function waitForIdle(timeoutMs = 5000) {
    const deadline = Date.now() + timeoutMs;
    while (activeRuns.size > 0 && Date.now() < deadline) {
      await new Promise((resolve) => setTimeout(resolve, 20));
    }
    return { ok: activeRuns.size === 0, active: activeRuns.size };
  }

  return {
    run,
    resume,
    pause,
    cancel,
    cancelAll,
    waitForIdle,
    listRuns: (limit) => listRuns(dataDir, limit),
    getRun: (runId) => readRun(dataDir, runId),
    getState,
    markInterrupted: () => markInterrupted(dataDir),
    activeCount: () => activeRuns.size,
  };
}

module.exports = {
  createAgent,
  listRuns,
  markInterrupted,
  buildSystemPrompt,
  toolSignature,
  runsDir,
  runFile,
  serializableState,
  statusLabel,
};
