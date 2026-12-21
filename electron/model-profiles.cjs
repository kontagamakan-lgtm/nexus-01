/**
 * Profils de modèles : eco, max, test, avec chaîne de repli ordonnée.
 * Réutilise les routes existantes (principal puis fournisseurs de secours).
 * Aucun appel réseau n’est fait ici.
 */
const { routesFor } = require('./requests.cjs');

const PROFILE_IDS = ['eco', 'max', 'test'];
const LABELS = {
  eco: 'Économe',
  max: 'Qualité maximale',
  test: 'Test local',
};

function priceOf(route) {
  const input = Number(route?.priceInputPerM);
  const output = Number(route?.priceOutputPerM);
  const hasInput = Number.isFinite(input) && input >= 0;
  const hasOutput = Number.isFinite(output) && output >= 0;
  if (!route?.local && !hasInput && !hasOutput) return Number.POSITIVE_INFINITY;
  return (hasInput ? input : 0) + (hasOutput ? output : 0);
}

function view(route) {
  return {
    id: route.id,
    label: route.label,
    provider: route.provider,
    model: route.model,
    local: Boolean(route.local),
    magnitude: Boolean(route.magnitude),
    priceInputPerM: route.priceInputPerM ?? null,
    priceOutputPerM: route.priceOutputPerM ?? null,
  };
}

function orderRoutes(settings = {}) {
  const routes = routesFor(settings, settings.agentModel || '');
  return routes.slice().sort((a, b) => {
    if (a.primary !== b.primary) return a.primary ? -1 : 1;
    return 0;
  });
}

function pick(routes, id) {
  if (routes.length === 0) return null;
  if (id === 'eco') {
    return routes.slice().sort((a, b) => {
      const local = Number(Boolean(b.local)) - Number(Boolean(a.local));
      if (local !== 0) return local;
      const pa = priceOf(a);
      const pb = priceOf(b);
      if (pa !== pb) return pa - pb;
      return 0;
    })[0];
  }
  if (id === 'max') {
    return routes.slice().sort((a, b) => {
      const pa = priceOf(a);
      const pb = priceOf(b);
      const aUnknown = !Number.isFinite(pa);
      const bUnknown = !Number.isFinite(pb);
      if (aUnknown !== bUnknown) return aUnknown ? 1 : -1;
      if (pa !== pb) return pb - pa;
      return 0;
    })[0];
  }
  // test : local d’abord, sinon la première route disponible.
  return routes.find((route) => route.local || route.magnitude) || routes[0];
}

function list(settings = {}) {
  const routes = orderRoutes(settings);
  const profiles = PROFILE_IDS.map((id) => {
    const chosen = pick(routes, id);
    const fallback = [];
    if (chosen) {
      for (const route of routes) {
        if (route === chosen) continue;
        if (!fallback.some((row) => row.model === route.model && row.id === route.id)) fallback.push(view(route));
      }
    }
    return {
      id,
      label: LABELS[id],
      description: id === 'eco'
        ? 'Route locale ou la moins chère en premier.'
        : id === 'max'
          ? 'Route la plus chère ou principale en premier.'
          : 'Route locale ou Magnitude pour les tests.',
      available: Boolean(chosen),
      route: chosen ? view(chosen) : null,
      model: chosen?.model || '',
      fallback,
    };
  });
  return { profiles, routeCount: routes.length, fallbackChain: routes.map(view) };
}

/** Renvoie le modèle et la chaîne ordonnée pour un profil donné. */
function resolve(settings = {}, profileId = '') {
  const id = String(profileId || '').toLowerCase();
  if (!PROFILE_IDS.includes(id)) return null;
  const rows = list(settings).profiles;
  const profile = rows.find((row) => row.id === id);
  if (!profile?.route) return null;
  return {
    profile: id,
    model: profile.model,
    route: profile.route,
    fallback: profile.fallback,
  };
}

module.exports = { PROFILE_IDS, LABELS, priceOf, list, resolve };
