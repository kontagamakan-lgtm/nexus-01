'use strict';

const humanizerGuard = require('./humanizer-guard.cjs');
const freefallAgent = require('./freefall-agent.cjs');
const suggestions = require('./suggestions.cjs');
const conclusionVerifier = require('./conclusion-verifier.cjs');
const opplan = require('./opplan.cjs');
const hooksModule = require('./hooks.cjs');
const audit = require('./audit.cjs');
const memoryBank = require('./memory-bank.cjs');

function createAgentFinalize({ dataDir, getSettings, requests, notify, memory, trace, metric, persist }) {
  return async function finalize(state, ctl, emit, resumed) {
    try {
      const finishSettings = getSettings();
      const kind = state.kind || 'agent';
      const guard = humanizerGuard.apply(state); freefallAgent.noteFinish(dataDir, state, getSettings);
      if (guard.checked) emit('humanizer_guard', { runId: state.runId, ok: guard.ok, exact: guard.exact, repaired: guard.repaired, conclusion: guard.conclusion, quotes: guard.quotes || [], ranges: guard.ranges || [] });
      if (kind === 'agent' && state.status === 'done' && state.reply && finishSettings.suggestionsEnabled) {
        const result = await suggestions.generate(dataDir, requests, finishSettings, {
          prompt: state.prompt,
          reply: state.reply,
          runId: state.runId,
          model: state.model,
          provider: state.modelProvider || '',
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
    // Vérification déterministe facultative des conclusions, à partir des preuves d’outils.
    if (state.kind !== 'autonomy' && state.status === 'done' && state.reply && getSettings().conclusionVerifierEnabled) {
      try {
        const evidence = (Array.isArray(state.messages) ? state.messages : [])
          .filter((message) => message.role === 'user' && String(message.content || '').startsWith('[Résultat outil'))
          .slice(-8)
          .map((message) => ({ source: 'outil', excerpt: String(message.content).slice(0, 600) }));
        if (evidence.length > 0) {
          state.verification = await conclusionVerifier.verify(dataDir, getSettings(), null, { text: state.reply, evidence });
          emit('verification', { runId: state.runId, result: state.verification });
        }
      } catch {
        // La vérification ne bloque jamais la réponse.
      }
    }
    try {
      opplan.advance(dataDir, state.runId, state.status === 'error' ? 'error' : 'done');
    } catch {
      // Plan non bloquant.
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
    memoryBank.recordAgent(dataDir, state); if (state.command === 'verifier') {
      audit.logEvent(dataDir, 'verification_report', {
        runId: state.runId,
        status: state.status,
        stopReason: state.stopReason || '',
        steps: state.steps,
        toolCalls: state.toolCalls,
        toolErrors: Object.keys(state.toolErrors || {}).length,
        reportPreview: String(state.reply || '').slice(0, 600),
      });
    }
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
        recoveries: state.recoveries || 0, ...freefallAgent.metricTimings(state),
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
      plan: opplan.summary(opplan.get(dataDir, state.runId)),
      verification: state.verification || null,
      autoCommands: Array.isArray(state.autoCommands) ? state.autoCommands : [],
      modelReason: state.modelReason || '',
      modelAutomatic: state.modelAutomatic === true,
      modelLabel: state.modelLabel || '',
      dryRun: state.dryRun === true,
      lastSuccessfulStep: state.lastSuccessfulStep || null,
      humanizerGuard: state.humanizerGuard || null, routineSuggestion: state.routineSuggestion || null,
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
      plan: opplan.summary(opplan.get(dataDir, state.runId)),
      verification: state.verification || null,
      autoCommands: Array.isArray(state.autoCommands) ? state.autoCommands : [],
      modelReason: state.modelReason || '',
      modelAutomatic: state.modelAutomatic === true,
      modelLabel: state.modelLabel || '',
      dryRun: state.dryRun === true,
      lastSuccessfulStep: state.lastSuccessfulStep || null,
      humanizerGuard: state.humanizerGuard || null, routineSuggestion: state.routineSuggestion || null,
    };
  };
}

module.exports = { createAgentFinalize };
