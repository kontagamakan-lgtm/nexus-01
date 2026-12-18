const { AppError } = require('./errors.cjs');
const aiModule = require('./ai.cjs');
const budget = require('./budget.cjs');
const { countTokens } = require('./context.cjs');

function cleanBase(value) {
  return String(value || '').trim().replace(/\/+$/, '');
}

function maskKey(key) {
  const text = String(key || '');
  return text ? `••••${text.slice(-4)}` : '';
}

/** Construit la liste ordonnée des routes : principal puis fournisseurs de secours. */
function routesFor(settings = {}, wantedModel = '') {
  const routes = [];
  const seen = new Set();
  const add = (route) => {
    const key = `${route.baseUrl}|${route.apiKey.slice(-6)}|${route.model}`;
    if (seen.has(key)) return;
    seen.add(key);
    routes.push(route);
  };
  const primaryModel = String(wantedModel || settings.agentModel || '').trim();
  if (cleanBase(settings.baseUrl) && settings.apiKey && primaryModel) {
    add({
      id: 'primary',
      label: 'Principal',
      provider: 'principal',
      baseUrl: cleanBase(settings.baseUrl),
      apiKey: settings.apiKey,
      model: primaryModel,
      primary: true,
    });
  }
  const providers = Array.isArray(settings.providers) ? settings.providers : [];
  for (const row of providers) {
    if (!row || row.enabled === false) continue;
    if (!cleanBase(row.baseUrl) || !row.apiKey) continue;
    const model = String(row.model || primaryModel || '').trim();
    if (!model) continue;
    add({
      id: String(row.id || `prov-${routes.length + 1}`),
      label: String(row.name || 'Fournisseur de secours').slice(0, 80),
      provider: String(row.name || 'secours').slice(0, 60),
      baseUrl: cleanBase(row.baseUrl),
      apiKey: row.apiKey,
      model,
      primary: false,
    });
  }
  return routes;
}

function routeStatus(settings = {}) {
  const routes = routesFor(settings, settings.agentModel || 'gpt-4o-mini');
  return {
    configured: routes.length > 0,
    count: routes.length,
    routes: routes.map((route) => ({
      id: route.id,
      label: route.label,
      provider: route.provider,
      baseUrl: route.baseUrl,
      model: route.model,
      primary: route.primary,
      hasKey: Boolean(route.apiKey),
      keyHint: maskKey(route.apiKey),
    })),
  };
}

function createRequests(options = {}) {
  const ai = options.ai || aiModule;
  const dataDir = options.dataDir;
  const onBudget = typeof options.onBudget === 'function' ? options.onBudget : null;

  async function chat(request = {}) {
    const settings = request.settings || {};
    const messages = Array.isArray(request.messages) ? request.messages : [];
    const maxTokens = Math.max(64, Math.min(8192, Number(request.maxTokens) || 1400));
    const promptTokensEstimate = messages.reduce((sum, message) => sum + countTokens(message?.content || '') + 6, 0);
    const estimatedCost = budget.computeCost(settings, promptTokensEstimate, maxTokens);
    if (dataDir) {
      const state = budget.check(dataDir, settings, estimatedCost);
      if (!state.ok) throw new AppError('BUDGET', state.error);
    }
    const routes = routesFor(settings, request.model || '');
    if (routes.length === 0) {
      throw new AppError('NOT_CONFIGURED', 'Aucun fournisseur configuré. Ajoutez une clé API dans Paramètres.');
    }
    const attempts = [];
    let lastError = null;
    for (const route of routes) {
      if (request.signal?.aborted) throw new AppError('RUN_CANCELLED', 'Requête arrêtée par vous.');
      try {
        const answer = await ai.chat({
          baseUrl: route.baseUrl,
          apiKey: route.apiKey,
          model: route.model,
          messages,
          temperature: request.temperature,
          maxTokens,
          timeoutMs: request.timeoutMs,
          signal: request.signal,
        });
        if (!dataDir) {
          attempts.push({ route: route.label, model: route.model, ok: true });
          return {
            content: answer.content,
            tokens: answer.tokens,
            promptTokens: promptTokensEstimate,
            completionTokens: Math.max(0, Number(answer.tokens || 0) - promptTokensEstimate),
            costUsd: 0,
            route: { id: route.id, label: route.label, provider: route.provider, model: route.model, baseUrl: route.baseUrl },
            attempts,
            latency_ms: answer.latency_ms || 0,
          };
        }
        const completionText = String(answer.content || '');
        const promptTokens = promptTokensEstimate;
        const completionTokens = Math.max(1, Math.ceil(completionText.length / 4));
        const usage = budget.record(dataDir, settings, {
          providerId: route.id,
          model: route.model,
          promptTokens,
          completionTokens,
          runId: request.runId || '',
          kind: request.kind || 'agent',
        });
        if (onBudget) {
          try {
            onBudget({ route: route.label, model: route.model, costUsd: usage.entry.costUsd, tokens: promptTokens + completionTokens });
          } catch {
            // Métrique d'usage ignorée.
          }
        }
        attempts.push({ route: route.label, model: route.model, ok: true });
        return {
          content: answer.content,
          tokens: promptTokens + completionTokens,
          promptTokens,
          completionTokens,
          costUsd: usage.entry.costUsd,
          route: { id: route.id, label: route.label, provider: route.provider, model: route.model, baseUrl: route.baseUrl },
          attempts,
          latency_ms: answer.latency_ms || 0,
        };
      } catch (err) {
        if (err?.code === 'RUN_CANCELLED' || request.signal?.aborted) {
          throw new AppError('RUN_CANCELLED', 'Requête arrêtée par vous.');
        }
        lastError = err;
        attempts.push({ route: route.label, model: route.model, ok: false, error: String(err?.message || 'Erreur').slice(0, 160) });
      }
    }
    const detail = attempts.map((attempt) => `${attempt.route} : ${attempt.error || 'échec'}`).join(' | ').slice(0, 400);
    const error = new AppError('ALL_PROVIDERS_FAILED', `Tous les fournisseurs ont échoué. ${detail}`);
    error.attempts = attempts;
    error.lastCode = lastError?.code || '';
    throw error;
  }

  return { chat, routesFor: (settings, model) => routesFor(settings, model), routeStatus };
}

module.exports = { createRequests, routesFor, routeStatus, maskKey };
