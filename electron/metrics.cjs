const path = require('node:path');
const artifacts = require('./artifacts.cjs');

const MAX_RECORDS = 500;
const MIN_RECORDS = 5;
const ALERT_WINDOW = 50;

function fileOf(dataDir) {
  return path.join(dataDir, 'metrics.jsonl');
}

function readAll(dataDir) {
  try {
    return artifacts
      .readLines(fileOf(dataDir))
      .map((line) => {
        try {
          return JSON.parse(line);
        } catch {
          return null;
        }
      })
      .filter(Boolean);
  } catch {
    return [];
  }
}

function record(dataDir, entry = {}) {
  if (!dataDir) return null;
  const row = {
    id: entry.id || `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    kind: entry.kind || 'run',
    command: entry.command || '',
    ok: entry.ok !== false,
    status: entry.status || (entry.ok === false ? 'failed' : 'completed'),
    model: entry.model || '',
    duration_ms: Math.max(0, Math.round(Number(entry.duration_ms) || 0)),
    tokens: Math.max(0, Math.round(Number(entry.tokens) || 0)),
    cost_usd: Math.max(0, Number(entry.cost_usd ?? entry.costUsd) || 0),
    calls: Math.max(0, Math.round(Number(entry.calls) || 0)),
    tool_calls: Math.max(0, Math.round(Number(entry.tool_calls) || 0)),
    tool_errors: entry.tool_errors && typeof entry.tool_errors === 'object' ? entry.tool_errors : {},
    context_folds: Math.max(0, Math.round(Number(entry.context_folds) || 0)),
    recoveries: Math.max(0, Math.round(Number(entry.recoveries) || 0)),
    request_ms: Math.max(0, Math.round(Number(entry.request_ms) || 0)),
    transport_ms: Math.max(0, Math.round(Number(entry.transport_ms) || 0)),
    first_token_ms: Math.max(0, Math.round(Number(entry.first_token_ms) || 0)),
    tool_ms: Math.max(0, Math.round(Number(entry.tool_ms) || 0)),
    tool_response_ms: Math.max(0, Math.round(Number(entry.tool_response_ms) || 0)),
    user_return_ms: Math.max(0, Math.round(Number(entry.user_return_ms) || 0)),
    created_at: entry.created_at || new Date().toISOString(),
  };
  try {
    const rows = [...readAll(dataDir), row].slice(-MAX_RECORDS);
    artifacts.writeLines(fileOf(dataDir), rows.map((item) => JSON.stringify(item)));
  } catch {
    // Les métriques ne bloquent pas l'exécution.
  }
  return row;
}

function list(dataDir, limit = 50) {
  return readAll(dataDir).slice(-Math.max(1, Number(limit) || 50)).reverse();
}

function summarize(rows) {
  const total = rows.length;
  const failed = rows.filter((row) => row.ok === false).length;
  const totals = rows.reduce(
    (acc, row) => {
      acc.tokens += row.tokens || 0;
      acc.cost += Number(row.cost_usd) || 0;
      acc.calls += row.calls || 0;
      acc.duration += row.duration_ms || 0;
      acc.toolCalls += row.tool_calls || 0;
      for (const [name, count] of Object.entries(row.tool_errors || {})) {
        const item = acc.tools[name] || { calls: 0, errors: 0 };
        item.errors += Number(count) || 0;
        acc.tools[name] = item;
      }
      return acc;
    },
    { tokens: 0, cost: 0, calls: 0, duration: 0, toolCalls: 0, tools: {} },
  );
  const timingKeys = ['request_ms', 'transport_ms', 'first_token_ms', 'tool_ms', 'tool_response_ms', 'user_return_ms'];
  const timingTotals = Object.fromEntries(timingKeys.map((key) => [key, 0]));
  for (const row of rows) {
    for (const key of timingKeys) timingTotals[key] += Number(row[key]) || 0;
  }
  const toolStats = {};
  for (const row of rows) {
    for (const name of Object.keys(row.tool_errors || {})) {
      toolStats[name] = toolStats[name] || { errors: 0, runs: 0 };
      toolStats[name].errors += Number(row.tool_errors[name]) || 0;
      toolStats[name].runs += 1;
    }
  }
  return {
    total,
    failed,
    failureRate: total > 0 ? Math.round((failed / total) * 1000) / 1000 : 0,
    tokens: totals.tokens,
    cost_usd: Math.round(totals.cost * 1e6) / 1e6,
    avg_cost_usd: total > 0 ? Math.round((totals.cost / total) * 1e6) / 1e6 : 0,
    calls: totals.calls,
    tool_calls: totals.toolCalls,
    avg_duration_ms: total > 0 ? Math.round(totals.duration / total) : 0,
    tool_errors: toolStats,
    models: [...new Set(rows.map((row) => row.model).filter(Boolean))],
    timings: Object.fromEntries(timingKeys.map((key) => [
      `avg_${key}`,
      total > 0 ? Math.round(timingTotals[key] / total) : 0,
    ])),
  };
}

function summary(dataDir, options = {}) {
  const rows = readAll(dataDir);
  const window = Math.max(1, Number(options.window) || rows.length || 1);
  return summarize(rows.slice(-window));
}

function anomalies(dataDir, options = {}) {
  const window = Math.max(1, Number(options.window) || ALERT_WINDOW);
  const rows = readAll(dataDir).slice(-window);
  if (rows.length < MIN_RECORDS) return [];
  const alerts = [];
  const stats = summarize(rows);
  if (stats.failureRate >= 0.5) {
    alerts.push({ code: 'failure_rate', level: 'alert', message: `Taux d’échec élevé : ${Math.round(stats.failureRate * 100)} % sur ${rows.length} exécutions.` });
  }
  for (const [name, info] of Object.entries(stats.tool_errors)) {
    if (info.errors >= 3) {
      alerts.push({ code: 'tool_errors', level: 'warn', tool: name, message: `L’outil ${name} a échoué ${info.errors} fois récemment.` });
    }
  }
  if (stats.avg_duration_ms > 60000) {
    alerts.push({ code: 'slow_runs', level: 'warn', message: `Durée moyenne élevée : ${Math.round(stats.avg_duration_ms / 1000)} s par exécution.` });
  }
  const folds = rows.reduce((sum, row) => sum + (row.context_folds || 0), 0);
  if (folds >= 5) {
    alerts.push({ code: 'context_folds', level: 'info', message: `Le contexte a été replié ${folds} fois sur les dernières exécutions.` });
  }
  return alerts;
}

module.exports = { record, list, summary, anomalies, summarize, readAll, ALERT_WINDOW, MIN_RECORDS };
