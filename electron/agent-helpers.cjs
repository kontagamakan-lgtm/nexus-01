/** Petites fonctions internes de l'agent : résolution de modèle, contrôle d'exécution et masquage. */
const { ValidationError } = require('./errors.cjs');
const { redactText } = require('./security.cjs');

function resolveModel(input, settings, store) {
  if (input.modelId && store) {
    const model = store.listModels().find((row) => row.id === input.modelId && row.status === 'active');
    if (!model) throw new ValidationError('Modèle actif introuvable.');
    return { apiModel: model.api_model, label: model.name, provider: model.provider || '' };
  }
  if (input.model) return { apiModel: String(input.model).slice(0, 120), label: String(input.model).slice(0, 120), provider: String(input.provider || '').slice(0, 60) };
  if (store) {
    const active = store.listModels().filter((model) => model.status === 'active');
    if (active.length > 0) return { apiModel: active[0].api_model, label: active[0].name, provider: active[0].provider || '' };
  }
  if (settings.agentModel) return { apiModel: settings.agentModel, label: settings.agentModel, provider: '' };
  return { apiModel: '', label: '', provider: '' };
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

module.exports = { resolveModel, makeController, waitIfPaused, maskSecrets, collectSecrets };
