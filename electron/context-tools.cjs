/**
 * Outils de contexte de l’agent (épingler, retirer, compacter, point de reprise).
 * Extrait de agent.cjs pour garder le noyau sous 1 000 lignes.
 */
const { ValidationError } = require('./errors.cjs');
const { redactText } = require('./security.cjs');
const context = require('./context.cjs');
const traces = require('./traces.cjs');
const audit = require('./audit.cjs');
const checkpoints = require('./checkpoints.cjs');

function createContextTools(options = {}) {
  const { dataDir, state, ctl, toolbox, getSettings, emit, persist, maskSecrets, buildSystemPrompt, trace = traces, auditModule = audit } = options;

  function recordContextEdit(action, extra = {}) {
    const entry = { action, at: new Date().toISOString(), step: Number(state.steps) || 0, ...extra };
    state.contextEdits = [...(Array.isArray(state.contextEdits) ? state.contextEdits : []), entry].slice(-50);
    try {
      trace.append(dataDir, state.runId, 'context_edit', { ...entry, pins: state.contextPins.length });
    } catch {
      // Trace indisponible.
    }
    auditModule.logEvent(dataDir, 'context_edit', { runId: state.runId, ...entry, pins: state.contextPins.length });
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
    const settings = typeof getSettings === 'function' ? getSettings() || {} : {};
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
    if (action === 'checkpoint') {
      const entry = checkpoints.create(dataDir, state, {
        step: state.steps,
        source: 'tool',
        objective: args.objective,
        nextStep: args.nextStep,
        tokens: state.tokens,
        budgetTokens: Math.max(1500, Math.min(32000, Number(settings.contextBudgetTokens) || 6000)),
      });
      recordContextEdit('checkpoint', { detail: entry.id });
      persist(state);
      return { ok: true, action, checkpointId: entry.id, objective: entry.objective, nextStep: entry.nextStep };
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

  return { recordContextEdit, manageContext };
}

module.exports = { createContextTools };
