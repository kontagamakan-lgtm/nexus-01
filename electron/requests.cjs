const { AppError } = require('./errors.cjs');
const aiModule = require('./ai.cjs');
const budget = require('./budget.cjs');
const { countTokens } = require('./context.cjs');
const {
  isMagnitudeEndpoint,
  isLocalEndpoint,
  isLoopbackUrl,
  LOCAL_API_KEY,
} = require('./magnitude.cjs');

function cleanBase(value) {
  return String(value || '').trim().replace(/\/+$/, '');
}

function maskKey(key) {
  const text = String(key || '');
  return text ? `••••${text.slice(-4)}` : '';
}

function priceField(row, key) {
  if (!row || row[key] === undefined || row[key] === null || row[key] === '') return undefined;
  const value = Number(row[key]);
  return Number.isFinite(value) && value >= 0 ? value : undefined;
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
  const primaryBase = cleanBase(settings.baseUrl);
  const primaryMagnitude = isMagnitudeEndpoint(primaryBase);
  // Route Magnitude : clé réseau dédiée, clé locale factice en loopback, ou clé explicite du fournisseur distant.
  const primaryKey = primaryMagnitude
    ? settings.magnitudeRemoteKey
      || (isLocalEndpoint(primaryBase) ? LOCAL_API_KEY : settings.apiKey || LOCAL_API_KEY)
    : settings.apiKey || '';
  if (primaryBase && primaryKey && primaryModel) {
    add({
      id: 'primary',
      label: primaryMagnitude ? 'Magnitude (principal)' : 'Principal',
      provider: primaryMagnitude ? 'Magnitude' : 'principal',
      baseUrl: primaryBase,
      apiKey: primaryKey,
      model: primaryModel,
      primary: true,
      local: isLocalEndpoint(primaryBase),
      magnitude: primaryMagnitude,
      priceInputPerM: priceField(settings, 'priceInputPerM'),
      priceOutputPerM: priceField(settings, 'priceOutputPerM'),
    });
  }
  const providers = Array.isArray(settings.providers) ? settings.providers : [];
  for (const row of providers) {
    if (!row || row.enabled === false) continue;
    const baseUrl = cleanBase(row.baseUrl);
    if (!baseUrl) continue;
    const magnitude = isMagnitudeEndpoint(baseUrl);
    const apiKey = row.apiKey
      || (magnitude ? settings.magnitudeRemoteKey || (!isLoopbackUrl(baseUrl) ? '' : LOCAL_API_KEY) : '');
    if (!apiKey) continue;
    const fallbackModel = String(row.model || primaryModel || '').trim();
    // Si Magnitude est le fournisseur principal, chaque modèle NEXUS-01 garde son ID exact
    // (Alpha, Beta, Juge). En secours depuis le cloud, le modèle configuré sur la ligne prime.
    const model = magnitude && primaryMagnitude && wantedModel ? String(wantedModel).trim() : fallbackModel;
    if (!model) continue;
    add({
      id: String(row.id || `prov-${routes.length + 1}`),
      label: String(row.name || 'Fournisseur de secours').slice(0, 80),
      provider: String(row.name || 'secours').slice(0, 60),
      baseUrl,
      apiKey,
      model,
      primary: false,
      local: row.local === true || isLocalEndpoint(baseUrl),
      magnitude,
      priceInputPerM: priceField(row, 'priceInputPerM'),
      priceOutputPerM: priceField(row, 'priceOutputPerM'),
    });
  }
  return routes;
}

function publicRoute(route) {
  return {
    id: route.id,
    label: route.label,
    provider: route.provider,
    baseUrl: route.baseUrl,
    model: route.model,
    primary: route.primary,
    local: Boolean(route.local),
    magnitude: Boolean(route.magnitude),
  };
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
      local: Boolean(route.local),
      magnitude: Boolean(route.magnitude),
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
    let routes = routesFor(settings, request.model || '');
    if (routes.length === 0) {
      throw new AppError('NOT_CONFIGURED', 'Aucun fournisseur configuré. Ajoutez une clé API dans Paramètres.');
    }
    if (dataDir) {
      // Chaque route a son propre coût : une route locale est toujours gratuite.
      const estimates = routes.map((route) => ({
        route,
        estimateUsd: budget.computeCost(settings, promptTokensEstimate, maxTokens, route),
      }));
      const checks = estimates.map(({ route, estimateUsd }) => ({
        route,
        estimateUsd,
        state: budget.check(dataDir, settings, estimateUsd),
      }));
      // Une route à coût nul (locale/Magnitude) reste utilisable même si le plafond cloud est déjà atteint.
      const affordable = checks.filter((row) => row.state.ok || row.estimateUsd === 0);
      if (affordable.length === 0) {
        throw new AppError('BUDGET', checks[0]?.state.error || 'Budget atteint.');
      }
      // Si le cloud dépasse le plafond et qu'un moteur local est disponible,
      // NEXUS-01 continue en local sans bloquer la tâche.
      routes = affordable.map((row) => row.route);
    }
    const attempts = [];
    let lastError = null;
    for (const route of routes) {
      if (request.signal?.aborted) throw new AppError('RUN_CANCELLED', 'Requête arrêtée par vous.');
      let emitted = false;
      const wrappedDelta = typeof request.onDelta === 'function'
        ? (delta) => {
            emitted = true;
            request.onDelta(delta);
          }
        : undefined;
      try {
        let answer;
        const common = {
          baseUrl: route.baseUrl,
          apiKey: route.apiKey,
          model: route.model,
          messages,
          temperature: request.temperature,
          ...(request.topP !== undefined ? { topP: request.topP } : {}),
          ...(request.presencePenalty !== undefined ? { presencePenalty: request.presencePenalty } : {}),
          ...(request.frequencyPenalty !== undefined ? { frequencyPenalty: request.frequencyPenalty } : {}),
          maxTokens,
          timeoutMs: request.timeoutMs,
          signal: request.signal,
        };
        if (wrappedDelta && typeof ai.chatStream === 'function') {
          answer = await ai.chatStream({ ...common, onDelta: wrappedDelta });
        } else {
          answer = await ai.chat(common);
        }
        const completionText = String(answer.content || '');
        const promptTokens = promptTokensEstimate;
        const completionTokens = Math.max(1, Math.ceil(completionText.length / 4));
        if (!dataDir) {
          attempts.push({ route: route.label, model: route.model, ok: true, local: Boolean(route.local) });
          return {
            content: answer.content,
            tokens: answer.tokens,
            promptTokens,
            completionTokens,
            costUsd: 0,
            route: publicRoute(route),
            attempts,
            latency_ms: answer.latency_ms || 0,
          };
        }
        const usage = budget.record(dataDir, settings, {
          providerId: route.id,
          model: route.model,
          promptTokens,
          completionTokens,
          runId: request.runId || '',
          kind: request.kind || 'agent',
          baseUrl: route.baseUrl,
          local: Boolean(route.local || route.magnitude),
          magnitude: Boolean(route.magnitude),
          route,
        });
        if (onBudget) {
          try {
            onBudget({
              route: route.label,
              model: route.model,
              costUsd: usage.entry.costUsd,
              tokens: promptTokens + completionTokens,
              local: Boolean(route.local),
            });
          } catch {
            // Métrique d'usage ignorée.
          }
        }
        attempts.push({ route: route.label, model: route.model, ok: true, local: Boolean(route.local) });
        return {
          content: answer.content,
          tokens: promptTokens + completionTokens,
          promptTokens,
          completionTokens,
          costUsd: usage.entry.costUsd,
          route: publicRoute(route),
          attempts,
          latency_ms: answer.latency_ms || 0,
        };
      } catch (err) {
        if (err?.code === 'RUN_CANCELLED' || request.signal?.aborted) {
          throw new AppError('RUN_CANCELLED', 'Requête arrêtée par vous.');
        }
        lastError = err;
        attempts.push({
          route: route.label,
          model: route.model,
          ok: false,
          error: String(err?.message || 'Erreur').slice(0, 160),
          local: Boolean(route.local),
        });
        // Un flux déjà commencé ne doit pas être rejoué sur un autre fournisseur.
        if (emitted || err?.partial) break;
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
