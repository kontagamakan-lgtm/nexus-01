const { createModelInput, STATUSES } = require('./validate.cjs');
const { PALETTE } = require('./store-defaults.cjs');

function importDate(value) {
  if (typeof value === 'string' && value.trim()) {
    const date = new Date(value);
    if (!Number.isNaN(date.getTime())) return value;
  }
  return new Date().toISOString();
}

function importNumber(value, min, max, fallback) {
  const number = Number(value);
  if (!Number.isFinite(number)) return fallback;
  return Math.round(Math.min(max, Math.max(min, number)) * 100) / 100;
}

function cleanScores(value) {
  if (!Array.isArray(value)) return [];
  return value
    .filter((row) => row && typeof row === 'object' && typeof row.model_id === 'string')
    .map((row) => ({
      ...row,
      name: typeof row.name === 'string' ? row.name : '',
      score: importNumber(row.score, 0, 1, 0),
    }));
}

/** Valide un modele importe avec les memes regles qu'a sa creation. */
function importModel(row, seen) {
  if (!row || typeof row !== 'object' || Array.isArray(row)) return null;
  const id = typeof row.id === 'string' ? row.id.trim() : '';
  if (!id || seen.ids.has(id)) return null;
  let clean;
  try {
    clean = createModelInput(row);
  } catch {
    return null;
  }
  if (seen.names.has(clean.name.toLowerCase())) return null;
  seen.ids.add(id);
  seen.names.add(clean.name.toLowerCase());
  return {
    ...clean,
    id,
    status: STATUSES.includes(row.status) ? row.status : 'active',
    weight: importNumber(row.weight, 0.1, 3, 1),
    tasks_completed: Math.round(importNumber(row.tasks_completed, 0, 1000000000, 0)),
    successes: Math.round(importNumber(row.successes, 0, 1000000000, 0)),
    avg_score: importNumber(row.avg_score, 0, 1, 0.5),
    color: /^#[0-9a-f]{6}$/i.test(row.color)
      ? row.color
      : PALETTE[seen.ids.size % PALETTE.length],
    created_at: importDate(row.created_at),
  };
}

function importTask(row) {
  if (!row || typeof row !== 'object' || Array.isArray(row)) return null;
  const id = typeof row.id === 'string' ? row.id.trim() : '';
  const prompt = typeof row.prompt === 'string' ? row.prompt.trim() : '';
  if (!id || !prompt) return null;
  return {
    ...row,
    id,
    prompt: prompt.slice(0, 8000),
    status: typeof row.status === 'string' && row.status ? row.status : 'completed',
    scores: cleanScores(row.scores),
    failures: Array.isArray(row.failures) ? row.failures : [],
    created_at: importDate(row.created_at),
  };
}

function importChat(row) {
  if (!row || typeof row !== 'object' || Array.isArray(row)) return null;
  const id = typeof row.id === 'string' ? row.id.trim() : '';
  const content = typeof row.content === 'string' ? row.content.trim() : '';
  if (!id || !content) return null;
  if (row.role !== 'user' && row.role !== 'agent') return null;
  return {
    ...row,
    id,
    content: content.slice(0, 8000),
    author: typeof row.author === 'string' ? row.author : row.role === 'user' ? 'Vous' : 'NEXUS-01',
    scores: cleanScores(row.scores),
    created_at: importDate(row.created_at),
  };
}

function importEvent(row) {
  if (!row || typeof row !== 'object' || Array.isArray(row)) return null;
  const id = typeof row.id === 'string' ? row.id.trim() : '';
  const description = typeof row.description === 'string' ? row.description.trim() : '';
  if (!id || !description) return null;
  return {
    ...row,
    id,
    description: description.slice(0, 500),
    type: typeof row.type === 'string' ? row.type : 'info',
    impact: importNumber(row.impact, -100000, 100000, 0),
    created_at: importDate(row.created_at),
  };
}

function importGeneration(row) {
  if (!row || typeof row !== 'object' || Array.isArray(row)) return null;
  const id = typeof row.id === 'string' ? row.id.trim() : '';
  if (!id || !Number.isFinite(Number(row.fitness))) return null;
  return {
    ...row,
    id,
    generation: Math.round(importNumber(row.generation, 1, 1000000000, 1)),
    fitness: importNumber(row.fitness, 0, 100, 0),
    population: Math.round(importNumber(row.population, 0, 100000, 0)),
    mutations: Array.isArray(row.mutations)
      ? row.mutations
          .filter((mutation) => mutation && typeof mutation === 'object')
          .map((mutation) => ({
            ...mutation,
            detail: typeof mutation.detail === 'string' ? mutation.detail : '',
            impact: importNumber(mutation.impact, -100000, 100000, 0),
          }))
      : [],
    created_at: importDate(row.created_at),
  };
}

function importRows(value, limit, fromEnd, sanitize) {
  const rows = Array.isArray(value) ? value : [];
  const kept = [];
  let skipped = 0;
  for (const row of rows) {
    const clean = sanitize(row);
    if (clean) kept.push(clean);
    else skipped += 1;
  }
  return { rows: fromEnd ? kept.slice(-limit) : kept.slice(0, limit), skipped };
}

module.exports = {
  importModel,
  importTask,
  importChat,
  importEvent,
  importGeneration,
  importRows,
};
