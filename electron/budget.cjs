const fs = require('node:fs');
const path = require('node:path');
const { ValidationError } = require('./errors.cjs');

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
  return { version: 1, weeks: {}, months: {}, history: [] };
}

function load(dataDir) {
  try {
    const parsed = JSON.parse(fs.readFileSync(budgetFile(dataDir), 'utf8'));
    return {
      version: 1,
      weeks: parsed.weeks && typeof parsed.weeks === 'object' ? parsed.weeks : {},
      months: parsed.months && typeof parsed.months === 'object' ? parsed.months : {},
      history: Array.isArray(parsed.history) ? parsed.history : [],
    };
  } catch {
    return emptyStore();
  }
}

function save(dataDir, store) {
  const file = budgetFile(dataDir);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const tmp = `${file}.tmp-${process.pid}`;
  store.history = store.history.slice(-500);
  fs.writeFileSync(tmp, JSON.stringify(store, null, 2), 'utf8');
  fs.renameSync(tmp, file);
}

function roundUsd(value) {
  return Math.round(Number(value || 0) * 1e6) / 1e6;
}

function computeCost(settings, promptTokens, completionTokens) {
  const inputPerM = Math.max(0, Number(settings?.priceInputPerM) || 0);
  const outputPerM = Math.max(0, Number(settings?.priceOutputPerM) || 0);
  const prompt = Math.max(0, Number(promptTokens) || 0);
  const completion = Math.max(0, Number(completionTokens) || 0);
  return roundUsd((prompt / 1e6) * inputPerM + (completion / 1e6) * outputPerM);
}

function totals(store, date = new Date()) {
  const wk = weekKey(date);
  const mk = monthKey(date);
  return {
    weekKey: wk,
    monthKey: mk,
    weekUsd: roundUsd(store.weeks[wk] || 0),
    monthUsd: roundUsd(store.months[mk] || 0),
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
  return {
    ok: !error,
    error,
    ...current,
    weeklyLimitUsd,
    monthlyLimitUsd,
    weekRemainingUsd: weeklyLimitUsd > 0 ? roundUsd(Math.max(0, weeklyLimitUsd - current.weekUsd)) : null,
    monthRemainingUsd: monthlyLimitUsd > 0 ? roundUsd(Math.max(0, monthlyLimitUsd - current.monthUsd)) : null,
    percentWeek: weeklyLimitUsd > 0 ? Math.min(100, Math.round((current.weekUsd / weeklyLimitUsd) * 100)) : 0,
    percentMonth: monthlyLimitUsd > 0 ? Math.min(100, Math.round((current.monthUsd / monthlyLimitUsd) * 100)) : 0,
  };
}

function record(dataDir, settings, entry = {}) {
  const at = entry.at ? new Date(entry.at) : new Date();
  if (Number.isNaN(at.getTime())) throw new ValidationError('Date de dépense invalide.');
  const promptTokens = Math.max(0, Number(entry.promptTokens) || 0);
  const completionTokens = Math.max(0, Number(entry.completionTokens) || 0);
  const costUsd = entry.costUsd !== undefined
    ? roundUsd(Math.max(0, Number(entry.costUsd) || 0))
    : computeCost(settings, promptTokens, completionTokens);
  const store = load(dataDir);
  const wk = weekKey(at);
  const mk = monthKey(at);
  store.weeks[wk] = roundUsd((store.weeks[wk] || 0) + costUsd);
  store.months[mk] = roundUsd((store.months[mk] || 0) + costUsd);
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
  };
  store.history.push(row);
  save(dataDir, store);
  return { entry: row, usage: check(dataDir, settings, 0, at) };
}

function summary(dataDir, settings = {}) {
  const store = load(dataDir);
  const state = check(dataDir, settings);
  const recent = store.history.slice(-10).reverse();
  return { ...state, recent };
}

module.exports = { budgetFile, load, save, weekKey, monthKey, computeCost, check, record, summary };
