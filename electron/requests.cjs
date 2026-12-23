const { AppError } = require('./errors.cjs');
const { createStreamGuard } = require('./stream-guard.cjs');
const security = require('./security.cjs');
const aiModule = require('./ai.cjs');
const budget = require('./budget.cjs');
const keyPool = require('./key-pool.cjs');
const freeProviders = require('./free-providers.cjs');
const modelPresets = require('./model-presets.cjs');
const { countTokens } = require('./context.cjs');
const {
  isMagnitudeEndpoint,
  isLocalEndpoint,
  isLoopbackUrl,
  LOCAL_API_KEY,
} = require('./magnitude.cjs');

const MAX_KEY_ATTEMPTS = 32;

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

function normalizeProvider(value) {
  return String(value || '').trim().toLowerCase();
}

function labelForBaseUrl(baseUrl) {
  try {
    return modelPresets.providerFor({ baseUrl });
  } catch {
    return '';
  }
}

function matchingProviderRow(settings, wantedProvider) {
  const wanted = normalizeProvider(wantedProvider);
  if (!wanted) return null;
  const rows = Array.isArray(settings.providers) ? settings.providers : [];
  return rows.find((row) => {
    if (!row || row.enabled === false) return false;
    const baseUrl = cleanBase(row.baseUrl);
    if (!baseUrl) return false;
    if (normalizeProvider(row.name) === wanted || normalizeProvider(row.id) === wanted) return true;
    if (normalizeProvider(labelForBaseUrl(baseUrl)) === wanted) return true;
    if ((wanted === 'local' || wanted === 'fournisseur local') && (isLocalEndpoint(baseUrl) || isLoopbackUrl(baseUrl))) return true;
    if (wanted === 'magnitude' && isMagnitudeEndpoint(baseUrl)) return true;
    return false;
  }) || null;
}

function matchingCatalogProvider(wantedProvider) {
  const wanted = normalizeProvider(wantedProvider);
  if (!wanted) return null;
  return freeProviders.PROVIDERS.find((provider) => (
    normalizeProvider(provider.id) === wanted || normalizeProvider(provider.label) === wanted
  )) || null;
}

function providerRowRoute(settings, row, model) {
  const baseUrl = cleanBase(row.baseUrl);
  if (!baseUrl || !model) return null;
  const magnitude = isMagnitudeEndpoint(baseUrl);
  const catalogFree = Boolean(freeProviders.providerForBaseUrl(baseUrl));
  const apiKey = row.apiKey || (magnitude ? settings.magnitudeRemoteKey || (!isLoopbackUrl(baseUrl) ? '' : LOCAL_API_KEY) : '');
  return {
    id: String(row.id || 'provider'),
    label: String(row.name || 'Fournisseur').slice(0, 80),
    provider: String(row.name || 'fournisseur').slice(0, 60),
    baseUrl,
    apiKey,
    model,
    primary: true,
    allowNoKey: !apiKey && row.allowNoKey === true,
    local: catalogFree ? false : row.local === true || isLocalEndpoint(baseUrl) || isLoopbackUrl(baseUrl),
    magnitude,
    priceInputPerM: catalogFree ? 0 : priceField(row, 'priceInputPerM'),
    priceOutputPerM: catalogFree ? 0 : priceField(row, 'priceOutputPerM'),
  };
}

function catalogProviderRoute(catalog, settings, model) {
  const baseUrl = cleanBase(catalog.baseUrl);
  if (!baseUrl || !model) return null;
  return {
    id: `catalog-${catalog.id}`,
    label: catalog.label,
    provider: catalog.label,
    baseUrl,
    apiKey: '',
    model,
    primary: true,
    allowNoKey: catalog.keyless === true && settings.allowNoKey === true,
    local: false,
    magnitude: false,
    priceInputPerM: 0,
    priceOutputPerM: 0,
  };
}

function localProviderRoute(settings, model) {
  const baseUrl = cleanBase(settings.magnitudeBaseUrl);
  if (!baseUrl || !model) return null;
  const magnitude = isMagnitudeEndpoint(baseUrl);
  const apiKey = magnitude
    ? settings.magnitudeRemoteKey || (isLocalEndpoint(baseUrl) ? LOCAL_API_KEY : settings.apiKey || LOCAL_API_KEY)
    : settings.apiKey || '';
  return {
    id: 'local-magnitude',
    label: 'Magnitude (local)',
    provider: 'Fournisseur local',
    baseUrl,
    apiKey,
    model,
    primary: true,
    allowNoKey: !apiKey && settings.allowNoKey === true,
    local: isLocalEndpoint(baseUrl) || isLoopbackUrl(baseUrl),
    magnitude,
    priceInputPerM: 0,
    priceOutputPerM: 0,
  };
}

/** Construit la liste ordonnée des routes : fournisseur du modèle puis secours. */
function routesFor(settings = {}, wantedModel = '', options = {}) {
  const routes = [];
  const seen = new Set();
  const hasPool = typeof options.hasPool === 'function' ? options.hasPool : null;
  const poolExists = (model) => {
    if (!hasPool || !model) return false;
    try {
      return hasPool(model) === true;
    } catch {
      return false;
    }
  };
  const add = (route) => {
    const key = `${route.baseUrl}|${route.apiKey.slice(-6)}|${route.model}`;
    if (seen.has(key)) return;
    seen.add(key);
    routes.push(route);
  };
  const primaryModel = String(wantedModel || settings.agentModel || '').trim();
  const primaryBase = cleanBase(settings.baseUrl);
  const primaryMagnitude = isMagnitudeEndpoint(primaryBase);
  const primaryFree = Boolean(freeProviders.providerForBaseUrl(primaryBase));
  const wantedProvider = String(options.provider || '').trim();
  const wantedKey = normalizeProvider(wantedProvider);
  const primaryLabel = normalizeProvider(labelForBaseUrl(primaryBase));
  const primaryIsLocal = isLocalEndpoint(primaryBase) || isLoopbackUrl(primaryBase);
  const wantedIsLocal = wantedKey === 'local' || wantedKey === 'fournisseur local';
  const primaryMatches = !wantedKey
    || primaryLabel === wantedKey
    || (primaryMagnitude && wantedKey === 'magnitude')
    || (wantedIsLocal && primaryIsLocal);
  let selectedRoute = null;
  let selectedPrimary = primaryMatches;
  let matchedProviderId = '';
  if (!primaryMatches) {
    selectedPrimary = false;
    const configured = matchingProviderRow(settings, wantedProvider);
    const catalog = configured ? null : matchingCatalogProvider(wantedProvider);
    if (configured) {
      selectedRoute = providerRowRoute(settings, configured, primaryModel);
      matchedProviderId = String(configured.id || '');
    } else if (catalog && cleanBase(catalog.baseUrl) !== primaryBase) {
      selectedRoute = catalogProviderRoute(catalog, settings, primaryModel);
    } else if (catalog) {
      selectedPrimary = true;
    } else if (wantedIsLocal) {
      selectedRoute = localProviderRoute(settings, primaryModel);
      if (!selectedRoute) selectedPrimary = true;
    } else {
      selectedPrimary = true;
    }
  }
  // Route Magnitude : clé réseau dédiée, clé locale factice en loopback, ou clé explicite du fournisseur distant.
  const primaryKey = primaryMagnitude
    ? settings.magnitudeRemoteKey
      || (isLocalEndpoint(primaryBase) ? LOCAL_API_KEY : settings.apiKey || LOCAL_API_KEY)
    : settings.apiKey || '';
  const primaryAllowNoKey = !primaryKey && settings.allowNoKey === true;
  if (selectedPrimary && primaryBase && (primaryKey || primaryAllowNoKey || poolExists(primaryModel)) && primaryModel) {
    add({
      id: 'primary',
      label: primaryMagnitude ? 'Magnitude (principal)' : 'Principal',
      provider: primaryMagnitude ? 'Magnitude' : 'principal',
      baseUrl: primaryBase,
      apiKey: primaryKey,
      model: primaryModel,
      primary: true,
      allowNoKey: primaryAllowNoKey,
      local: primaryFree ? false : isLocalEndpoint(primaryBase) || isLoopbackUrl(primaryBase),
      magnitude: primaryMagnitude,
      priceInputPerM: primaryFree ? 0 : priceField(settings, 'priceInputPerM'),
      priceOutputPerM: primaryFree ? 0 : priceField(settings, 'priceOutputPerM'),
    });
  } else if (!selectedPrimary && selectedRoute && (selectedRoute.apiKey || selectedRoute.allowNoKey || poolExists(selectedRoute.model))) {
    add(selectedRoute);
  }
  const providers = Array.isArray(settings.providers) ? settings.providers : [];
  for (const row of providers) {
    if (!row || row.enabled === false) continue;
    if (matchedProviderId && String(row.id || '') === matchedProviderId) continue;
    const baseUrl = cleanBase(row.baseUrl);
    if (!baseUrl) continue;
    const magnitude = isMagnitudeEndpoint(baseUrl);
    const catalogFree = Boolean(freeProviders.providerForBaseUrl(baseUrl));
    const apiKey = row.apiKey
      || (magnitude ? settings.magnitudeRemoteKey || (!isLoopbackUrl(baseUrl) ? '' : LOCAL_API_KEY) : '');
    const fallbackModel = String(row.model || primaryModel || '').trim();
    // Si Magnitude est le fournisseur principal, chaque modèle NEXUS-01 garde son ID exact
    // (Alpha, Beta, Juge). En secours depuis le cloud, le modèle configuré sur la ligne prime.
    const model = magnitude && primaryMagnitude && selectedPrimary && wantedModel ? String(wantedModel).trim() : fallbackModel;
    const allowNoKey = !apiKey && row.allowNoKey === true;
    if ((!apiKey && !allowNoKey && !poolExists(model)) || !model) continue;
    add({
      id: String(row.id || `prov-${routes.length + 1}`),
      label: String(row.name || 'Fournisseur de secours').slice(0, 80),
      provider: String(row.name || 'secours').slice(0, 60),
      baseUrl,
      apiKey,
      model,
      primary: false,
      allowNoKey,
      local: catalogFree ? false : row.local === true || isLocalEndpoint(baseUrl) || isLoopbackUrl(baseUrl),
      magnitude,
      priceInputPerM: catalogFree ? 0 : priceField(row, 'priceInputPerM'),
      priceOutputPerM: catalogFree ? 0 : priceField(row, 'priceOutputPerM'),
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
    allowNoKey: Boolean(route.allowNoKey),
    local: Boolean(route.local),
    magnitude: Boolean(route.magnitude),
  };
}

function routeStatus(settings = {}, options = {}) {
  const routes = routesFor(settings, settings.agentModel || 'gpt-4o-mini', options);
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
      allowNoKey: Boolean(route.allowNoKey),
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
  const hasPool = dataDir ? (model) => keyPool.hasPool(dataDir, model) : null;
  const maxKeyAttempts = Math.max(
    1,
    Math.min(500, Math.round(Number(options.maxKeyAttempts) || MAX_KEY_ATTEMPTS)),
  );

  async function chat(request = {}) {
    const settings = request.settings || {};
    security.syncSecrets(settings);
    const messages = Array.isArray(request.messages) ? request.messages : [];
    const maxTokens = Math.max(64, Math.min(8192, Number(request.maxTokens) || 1400));
    const promptTokensEstimate = messages.reduce((sum, message) => sum + countTokens(message?.content || '') + 6, 0);
    let routes = routesFor(settings, request.model || '', {
      ...(hasPool ? { hasPool } : {}),
      provider: request.provider || '',
    });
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
    for (const baseRoute of routes) {
      if (request.signal?.aborted) throw new AppError('RUN_CANCELLED', 'Requête arrêtée par vous.');
      const usePool = dataDir ? keyPool.hasPool(dataDir, baseRoute.model) : false;
      let keyTries = 0;
      while (true) {
        if (request.signal?.aborted) throw new AppError('RUN_CANCELLED', 'Requête arrêtée par vous.');
        let route = baseRoute;
        if (usePool) {
          if (keyTries >= maxKeyAttempts) {
            lastError = lastError || new AppError('PROVIDER_QUOTA', 'Toutes les clés API essayées pour ce modèle ont échoué.');
            break;
          }
          let picked = null;
          try {
            picked = keyPool.pickKey(dataDir, baseRoute.model);
          } catch {
            picked = null;
          }
          if (!picked) {
            lastError = new AppError(
              'PROVIDER_QUOTA',
              `Aucune clé API disponible pour ${baseRoute.model} (quota épuisé ou clé invalide).`,
            );
            attempts.push({
              route: baseRoute.label,
              model: baseRoute.model,
              ok: false,
              error: 'Aucune clé API disponible.',
              local: Boolean(baseRoute.local),
            });
            break;
          }
          route = {
            ...baseRoute,
            apiKey: picked.apiKey,
            keyId: picked.id,
            keyHint: picked.hint,
          };
          keyTries += 1;
        }
        security.registerSecrets(route.apiKey);
        let emitted = false;
        const guard = createStreamGuard();
        const wrappedDelta = typeof request.onDelta === 'function'
          ? (delta) => {
              const accepted = guard.push(delta);
              if (!accepted) return;
              emitted = true;
              request.onDelta(accepted);
            }
          : undefined;
        try {
          let answer;
          const common = {
            baseUrl: route.baseUrl,
            apiKey: route.apiKey || '',
            model: route.model,
            messages,
            temperature: request.temperature,
            ...(request.topP !== undefined ? { topP: request.topP } : {}),
            ...(request.presencePenalty !== undefined ? { presencePenalty: request.presencePenalty } : {}),
            ...(request.frequencyPenalty !== undefined ? { frequencyPenalty: request.frequencyPenalty } : {}),
            maxTokens,
            timeoutMs: request.timeoutMs,
            signal: request.signal,
            ...(usePool ? { noQuotaRetry: true } : {}),
          };
          if (wrappedDelta && typeof ai.chatStream === 'function') {
            answer = await ai.chatStream({ ...common, onDelta: wrappedDelta });
          } else {
            answer = await ai.chat(common);
          }
          if (usePool && route.keyId) {
            try {
              keyPool.markSuccess(dataDir, route.model, route.keyId);
            } catch {
              // L'appel a réussi : l'échec d'écriture du pool ne l'annule pas.
            }
          }
          const completionText = String(answer.content || '');
          const promptTokens = promptTokensEstimate;
          const completionTokens = Math.max(1, Math.ceil(completionText.length / 4));
          const attemptOk = {
            route: route.label,
            model: route.model,
            ok: true,
            local: Boolean(route.local),
            ...(route.keyHint ? { key: route.keyHint } : {}),
          };
          if (!dataDir) {
            attempts.push(attemptOk);
            return {
              content: answer.content,
              tokens: answer.tokens,
              promptTokens,
              completionTokens,
              costUsd: 0,
              route: publicRoute(route),
              attempts,
              latency_ms: answer.latency_ms || 0,
              transportMs: Number(answer.transportMs) || 0,
              firstTokenMs: Number(answer.firstTokenMs) || 0,
              guardDiagnostics: guard.diagnostics().length,
            };
          }
          const usage = budget.record(dataDir, settings, {
            providerId: baseRoute.id,
            model: route.model,
            promptTokens,
            completionTokens,
            runId: request.runId || '',
            kind: request.kind || 'agent',
            baseUrl: route.baseUrl,
            local: Boolean(route.local || route.magnitude),
            magnitude: Boolean(route.magnitude),
            route: baseRoute,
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
          attempts.push(attemptOk);
          return {
            content: answer.content,
            tokens: promptTokens + completionTokens,
            promptTokens,
            completionTokens,
            costUsd: usage.entry.costUsd,
            route: publicRoute(route),
            attempts,
            latency_ms: answer.latency_ms || 0,
            transportMs: Number(answer.transportMs) || 0,
            firstTokenMs: Number(answer.firstTokenMs) || 0,
            guardDiagnostics: guard.diagnostics().length,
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
            error: security.redactText(String(err?.message || 'Erreur')).slice(0, 160),
            local: Boolean(route.local),
            ...(route.keyHint ? { key: route.keyHint } : {}),
          });
          if (usePool && route.keyId && keyPool.ROTATION_CODES.has(err?.code)) {
            try {
              keyPool.markFailure(dataDir, route.model, route.keyId, err.code);
            } catch {
              // Le pool reste lisible : la requête échoue proprement plus bas si besoin.
            }
            if (emitted || err?.partial) break;
            continue;
          }
          // Un flux déjà commencé ne doit pas être rejoué sur un autre fournisseur.
          if (emitted || err?.partial) break;
          break;
        }
      }
    }
    const detail = attempts.map((attempt) => `${attempt.route} : ${attempt.error || 'échec'}`).join(' | ').slice(0, 400);
    const error = new AppError('ALL_PROVIDERS_FAILED', `Tous les fournisseurs ont échoué. ${detail}`);
    error.attempts = attempts;
    error.lastCode = lastError?.code || '';
    throw error;
  }

  return {
    chat,
    routesFor: (settings, model, routeOptions = {}) => routesFor(settings, model, {
      ...routeOptions,
      ...(hasPool ? { hasPool } : {}),
    }),
    routeStatus,
  };
}

module.exports = { createRequests, routesFor, routeStatus, maskKey };
