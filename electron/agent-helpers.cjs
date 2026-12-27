/** Petites fonctions internes de l'agent : résolution de modèle, contrôle d'exécution et masquage. */
const { ValidationError } = require('./errors.cjs');
const { redactText } = require('./security.cjs');
const modelPresets = require('./model-presets.cjs');
const modelCapabilities = require('./model-capabilities.cjs');

function isAutoAlias(value) {
  const text = String(value || '').trim().toLowerCase();
  return text === 'auto' || text.endsWith('/auto');
}

function testedScore(model) {
  try {
    const tested = modelCapabilities.describe(model).freefall;
    return tested && tested.tested ? Number(tested.successRate) || 0 : -1;
  } catch {
    return -1;
  }
}

function pickAutomaticModel(models, settings) {
  const filled = models.filter((model) => String(model.api_model || '').trim());
  const usable = filled.filter((model) => !isAutoAlias(model.api_model));
  const candidates = usable.length > 0 ? usable : filled;
  const provider = String(modelPresets.providerFor(settings || {}) || '').trim().toLowerCase();
  const scoped = provider
    ? candidates.filter((model) => String(model.provider || '').trim().toLowerCase() === provider)
    : [];
  const pool = scoped.length > 0 ? scoped : candidates;
  const best = pool
    .map((model, index) => ({ model, index, score: testedScore(model) }))
    .filter((row) => row.score >= 0)
    .sort((a, b) => b.score - a.score || a.index - b.index)[0];
  return best ? best.model : pool[0] || null;
}

function resolveModel(input, settings, store) {
  if (input.modelId && store) {
    const model = store.listModels().find((row) => row.id === input.modelId && row.status === 'active');
    if (!model) throw new ValidationError('Modèle actif introuvable.');
    return { apiModel: model.api_model, label: model.name, provider: model.provider || '' };
  }
  if (input.model) return { apiModel: String(input.model).slice(0, 120), label: String(input.model).slice(0, 120), provider: String(input.provider || '').slice(0, 60) };
  if (store) {
    const active = store.listModels().filter((model) => model.status === 'active');
    const chosen = pickAutomaticModel(active, settings);
    if (chosen) return { apiModel: chosen.api_model, label: chosen.name, provider: chosen.provider || '' };
  }
  if (settings.agentModel) return { apiModel: settings.agentModel, label: settings.agentModel, provider: '' };
  return { apiModel: '', label: '', provider: '' };
}

function resolveModelWithReason(input = {}, settings = {}, store = null) {
  const resolved = resolveModel(input, settings, store);
  if (input.modelId && store) {
    const model = store.listModels().find((row) => row.id === input.modelId && row.status === 'active');
    return {
      ...resolved,
      automatic: false,
      reason: `Modèle choisi manuellement : ${model?.name || resolved.label}${model?.provider ? ` (${model.provider})` : ''}.`,
    };
  }
  if (input.model) {
    return {
      ...resolved,
      automatic: false,
      reason: `Modèle imposé par la connexion, le profil ou les réglages : ${resolved.apiModel}.`,
    };
  }
  if (store) {
    const active = store.listModels().filter((model) => model.status === 'active');
    const chosen = pickAutomaticModel(active, settings);
    if (chosen) {
      const score = testedScore(chosen);
      const provider = String(modelPresets.providerFor(settings || {}) || '').trim();
      const providerMatch = provider && String(chosen.provider || '').trim().toLowerCase() === provider.toLowerCase();
      let reason = `Sélection automatique : premier modèle actif disponible (${chosen.name || chosen.api_model}).`;
      if (score >= 0) {
        reason = `Sélection automatique : ${chosen.name || chosen.api_model} a le meilleur score de fiabilité testé (${score} % de succès).`;
      } else if (providerMatch) {
        reason = `Sélection automatique : premier modèle actif du fournisseur ${provider} (${chosen.name || chosen.api_model}).`;
      }
      return { ...resolved, automatic: true, reason };
    }
  }
  if (settings.agentModel) {
    return {
      ...resolved,
      automatic: true,
      reason: `Modèle par défaut des réglages : ${settings.agentModel}.`,
    };
  }
  return { ...resolved, automatic: false, reason: 'Aucun modèle actif sélectionnable.' };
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

async function waitIfPaused(ctl, state, emit, persist) {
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

module.exports = { resolveModel, resolveModelWithReason, pickAutomaticModel, makeController, waitIfPaused, maskSecrets, collectSecrets };
