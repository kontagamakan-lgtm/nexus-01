const path = require('node:path');
const { ValidationError } = require('./errors.cjs');
const artifacts = require('./artifacts.cjs');
const { isLocalEndpoint, isMagnitudeEndpoint } = require('./magnitude.cjs');

function budgetFile(dataDir) {
  return path.join(path.resolve(dataDir), 'budget.json');
}

function pad(value) {
  return String(value).padStart(2, '0');
}

function monthKey(date = new Date()) {
  const d = new Date(date);
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}`;
}

function weekKey(date = new Date()) {
  const d = new Date(Date.UTC(new Date(date).getUTCFullYear(), new Date(date).getUTCMonth(), new Date(date).getUTCDate()));
  const day = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - day);
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  const week = Math.ceil(((d - yearStart) / 86400000 + 1) / 7);
  return `${d.getUTCFullYear()}-W${pad(week)}`;
}

function emptyStore() {
  return {
    version: 1,
    weeks: {},
    months: {},
    history: [],
    local: { weeks: {}, months: {} },
  };
}

function emptyLocal() {
  return { promptTokens: 0, completionTokens: 0, tokens: 0 };
}

function isLocalRoute(route = {}) {
  if (route.local === true) return true;
  // Un serveur Magnitude distant reste auto-hébergé : aucune facture cloud, jetons séparés.
  if (route.magnitude === true || isMagnitudeEndpoint(route.baseUrl || route.url || '')) return true;
  if (route.local === false) return false;
  return isLocalEndpoint(route.baseUrl || route.url || '');
}

function load(dataDir) {
  try {
    const parsed = JSON.parse(artifacts.readText(budgetFile(dataDir)));
    return {
      version: 1,
      weeks: parsed.weeks && typeof parsed.weeks === 'object' ? parsed.weeks : {},
      months: parsed.months && typeof parsed.months === 'object' ? parsed.months : {},
      history: Array.isArray(parsed.history) ? parsed.history : [],
      local: {
        weeks: parsed.local?.weeks && typeof parsed.local.weeks === 'object' ? parsed.local.weeks : {},
        months: parsed.local?.months && typeof parsed.local.months === 'object' ? parsed.local.months : {},
      },
    };
  } catch {
    return emptyStore();
  }
}

function save(dataDir, store) {
  store.history = store.history.slice(-500);
  artifacts.writeText(budgetFile(dataDir), JSON.stringify(store, null, 2));
}

function roundUsd(value) {
  return Math.round(Number(value || 0) * 1e6) / 1e6;
}

function computeCost(settings, promptTokens, completionTokens, route = null) {
  if (route && isLocalRoute(route)) return 0;
  const inputPrice = route && Number.isFinite(Number(route.priceInputPerM)) && route.priceInputPerM !== undefined && route.priceInputPerM !== null
    ? route.priceInputPerM
    : settings?.priceInputPerM;
  const outputPrice = route && Number.isFinite(Number(route.priceOutputPerM)) && route.priceOutputPerM !== undefined && route.priceOutputPerM !== null
    ? route.priceOutputPerM
    : settings?.priceOutputPerM;
  const inputPerM = Math.max(0, Number(inputPrice) || 0);
  const outputPerM = Math.max(0, Number(outputPrice) || 0);
  const prompt = Math.max(0, Number(promptTokens) || 0);
  const completion = Math.max(0, Number(completionTokens) || 0);
  return roundUsd((prompt / 1e6) * inputPerM + (completion / 1e6) * outputPerM);
}

function tokensOf(row) {
  if (!row || typeof row !== 'object') return emptyLocal();
  const promptTokens = Math.max(0, Number(row.promptTokens) || 0);
  const completionTokens = Math.max(0, Number(row.completionTokens) || 0);
  return {
    promptTokens,
    completionTokens,
    tokens: Math.max(0, Number(row.tokens) || promptTokens + completionTokens),
  };
}

function addLocal(store, bucket, key, promptTokens, completionTokens) {
  if (!store.local || typeof store.local !== 'object') store.local = { weeks: {}, months: {} };
  if (!store.local[bucket] || typeof store.local[bucket] !== 'object') store.local[bucket] = {};
  const current = tokensOf(store.local[bucket][key]);
  store.local[bucket][key] = {
    promptTokens: current.promptTokens + promptTokens,
    completionTokens: current.completionTokens + completionTokens,
    tokens: current.tokens + promptTokens + completionTokens,
  };
}

function totals(store, date = new Date()) {
  const wk = weekKey(date);
  const mk = monthKey(date);
  const localWeek = tokensOf(store.local?.weeks?.[wk]);
  const localMonth = tokensOf(store.local?.months?.[mk]);
  return {
    weekKey: wk,
    monthKey: mk,
    weekUsd: roundUsd(store.weeks[wk] || 0),
    monthUsd: roundUsd(store.months[mk] || 0),
    localWeek,
    localMonth,
    localTokensWeek: localWeek.tokens,
    localTokensMonth: localMonth.tokens,
  };
}

function check(dataDir, settings = {}, estimateUsd = 0, date = new Date()) {
  const store = load(dataDir);
  const current = totals(store, date);
  const weeklyLimitUsd = Math.max(0, Number(settings.weeklyBudgetUsd) || 0);
  const monthlyLimitUsd = Math.max(0, Number(settings.monthlyBudgetUsd) || 0);
  const estimate = Math.max(0, Number(estimateUsd) || 0);
  let error = '';
  if (weeklyLimitUsd > 0 && current.weekUsd + estimate > weeklyLimitUsd) {
    error = `Budget hebdomadaire atteint (${current.weekUsd.toFixed(4)} $ / ${weeklyLimitUsd.toFixed(2)} $).`;
  } else if (monthlyLimitUsd > 0 && current.monthUsd + estimate > monthlyLimitUsd) {
    error = `Budget mensuel atteint (${current.monthUsd.toFixed(4)} $ / ${monthlyLimitUsd.toFixed(2)} $).`;
  }
  const percentWeek = weeklyLimitUsd > 0 ? Math.min(100, Math.round((current.weekUsd / weeklyLimitUsd) * 100)) : 0;
  const percentMonth = monthlyLimitUsd > 0 ? Math.min(100, Math.round((current.monthUsd / monthlyLimitUsd) * 100)) : 0;
  const alerts = [];
  if (weeklyLimitUsd > 0 && current.weekUsd >= weeklyLimitUsd) {
    alerts.push({ kind: 'weekly', level: 'exceeded', percent: percentWeek, message: `Budget hebdomadaire atteint (${current.weekUsd.toFixed(4)} $ / ${weeklyLimitUsd.toFixed(2)} $).` });
  } else if (weeklyLimitUsd > 0 && percentWeek >= 80) {
    alerts.push({ kind: 'weekly', level: 'warning', percent: percentWeek, message: `Alerte budget : ${percentWeek} % du plafond hebdomadaire utilisé (${current.weekUsd.toFixed(4)} $ / ${weeklyLimitUsd.toFixed(2)} $).` });
  }
  if (monthlyLimitUsd > 0 && current.monthUsd >= monthlyLimitUsd) {
    alerts.push({ kind: 'monthly', level: 'exceeded', percent: percentMonth, message: `Budget mensuel atteint (${current.monthUsd.toFixed(4)} $ / ${monthlyLimitUsd.toFixed(2)} $).` });
  } else if (monthlyLimitUsd > 0 && percentMonth >= 80) {
    alerts.push({ kind: 'monthly', level: 'warning', percent: percentMonth, message: `Alerte budget : ${percentMonth} % du plafond mensuel utilisé (${current.monthUsd.toFixed(4)} $ / ${monthlyLimitUsd.toFixed(2)} $).` });
  }
  return {
    ok: !error,
    error,
    ...current,
    weeklyLimitUsd,
    monthlyLimitUsd,
    weekRemainingUsd: weeklyLimitUsd > 0 ? roundUsd(Math.max(0, weeklyLimitUsd - current.weekUsd)) : null,
    monthRemainingUsd: monthlyLimitUsd > 0 ? roundUsd(Math.max(0, monthlyLimitUsd - current.monthUsd)) : null,
    percentWeek,
    percentMonth,
    alerts,
    nearLimit: alerts.some((row) => row.level === 'warning'),
  };
}

function record(dataDir, settings, entry = {}) {
  const at = entry.at ? new Date(entry.at) : new Date();
  if (Number.isNaN(at.getTime())) throw new ValidationError('Date de dépense invalide.');
  const promptTokens = Math.max(0, Number(entry.promptTokens) || 0);
  const completionTokens = Math.max(0, Number(entry.completionTokens) || 0);
  const local = entry.local === true || (entry.local !== false && isLocalRoute({
    baseUrl: entry.baseUrl || '',
    magnitude: entry.magnitude === true || undefined,
  }));
  const costUsd = local
    ? 0
    : entry.costUsd !== undefined
      ? roundUsd(Math.max(0, Number(entry.costUsd) || 0))
      : computeCost(settings, promptTokens, completionTokens, entry.route || { priceInputPerM: entry.priceInputPerM, priceOutputPerM: entry.priceOutputPerM });
  const store = load(dataDir);
  const wk = weekKey(at);
  const mk = monthKey(at);
  store.weeks[wk] = roundUsd((store.weeks[wk] || 0) + costUsd);
  store.months[mk] = roundUsd((store.months[mk] || 0) + costUsd);
  if (local) {
    addLocal(store, 'weeks', wk, promptTokens, completionTokens);
    addLocal(store, 'months', mk, promptTokens, completionTokens);
  }
  const row = {
    at: at.toISOString(),
    weekKey: wk,
    monthKey: mk,
    costUsd,
    promptTokens,
    completionTokens,
    providerId: String(entry.providerId || ''),
    model: String(entry.model || ''),
    runId: String(entry.runId || ''),
    kind: String(entry.kind || 'chat'),
    local,
  };
  store.history.push(row);
  save(dataDir, store);
  return { entry: row, usage: check(dataDir, settings, 0, at) };
}

function summary(dataDir, settings = {}) {
  const store = load(dataDir);
  const state = check(dataDir, settings);
  const recent = store.history.slice(-10).reverse();
  return { ...state, recent, localTokens: { week: state.localWeek, month: state.localMonth } };
}

module.exports = { budgetFile, load, save, weekKey, monthKey, computeCost, isLocalRoute, check, record, summary };
