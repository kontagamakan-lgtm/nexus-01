/**
 * Constantes et fonctions pures de la mémoire apprenante locale.
 * Aucun accès disque, aucun réseau : ce module est utilisé par memory-bank.cjs.
 */
const { ValidationError } = require('./errors.cjs');
const { redactText } = require('./security.cjs');
const { plain, wordsOf } = require('./memory-recall.cjs');

const DEFAULT_BANK = 'principal';
const MAX_MEMORIES = 400;
const MAX_OBSERVATIONS = 120;
const MAX_MODELS = 24;
const MAX_EVIDENCE = 8;
const MAX_CONTENT = 2000;
const MAX_CONTEXT = 500;
const MAX_MODEL_QUESTION = 300;
const EVIDENCE_QUOTE = 240;
const DEFAULT_DISPOSITION = { skepticism: 0.5, literalism: 0.5, empathy: 0.5 };
const DISPOSITION_KEYS = ['skepticism', 'literalism', 'empathy'];
const DEFAULT_MODELS = [
  {
    id: 'project-rules',
    name: 'Règles du projet',
    question: 'Quelles règles et préférences durables guider le travail ?',
  },
  {
    id: 'success-patterns',
    name: 'Ce qui marche',
    question: 'Quelles tâches, expériences et modèles réussissent le mieux ?',
  },
  {
    id: 'evolution',
    name: 'Auto-évolution',
    question: 'Où en est l’auto-évolution et qu’a-t-elle appris ?',
  },
];
const META_KEYS = [
  'kind', 'outcome', 'topic', 'model', 'provider', 'status', 'category',
  'scope', 'steps', 'toolErrors', 'stopReason', 'actionType', 'conversationId',
];
const SUCCESS_OUTCOMES = new Set(['success', 'applied', 'done', 'completed']);
const FAILURE_OUTCOMES = new Set(['error', 'failed', 'rollback', 'rolled_back', 'stopped', 'cancelled', 'rejected']);
const MONTHS = /(?:20\d{2}|janvier|février|fevrier|mars|avril|mai|juin|juillet|août|aout|septembre|octobre|novembre|décembre|decembre)/i;

function nowIso(now = Date.now()) {
  return new Date(now).toISOString();
}
function round(value, digits = 2) {
  const factor = 10 ** digits;
  return Math.round(Number(value) * factor) / factor;
}
function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

function cleanBankId(value) {
  if (value === undefined || value === null || value === '') return DEFAULT_BANK;
  const id = String(value).trim().toLowerCase();
  if (!/^[a-z0-9][a-z0-9-]{0,31}$/.test(id)) {
    throw new ValidationError('Identifiant de banque de mémoire invalide.');
  }
  return id;
}

function cleanTrait(value, fallback) {
  const number = Number(value);
  if (!Number.isFinite(number)) return fallback;
  return round(clamp(number, 0, 1), 2);
}

function cleanDisposition(source = {}, previous = DEFAULT_DISPOSITION) {
  const row = source && typeof source === 'object' ? source : {};
  return {
    skepticism: cleanTrait(row.skepticism, previous.skepticism ?? DEFAULT_DISPOSITION.skepticism),
    literalism: cleanTrait(row.literalism, previous.literalism ?? DEFAULT_DISPOSITION.literalism),
    empathy: cleanTrait(row.empathy, previous.empathy ?? DEFAULT_DISPOSITION.empathy),
  };
}

function cleanSourceId(value) {
  return String(value || '').trim().slice(0, 140);
}

function cleanMetadata(source) {
  const row = source && typeof source === 'object' && !Array.isArray(source) ? source : {};
  const result = {};
  for (const key of META_KEYS) {
    const value = row[key];
    if (value === undefined || value === null) continue;
    if (typeof value === 'number' && Number.isFinite(value)) result[key] = value;
    else if (typeof value === 'boolean') result[key] = value;
    else {
      const text = redactText(String(value)).trim().replace(/\s+/g, ' ').slice(0, 160);
      if (text) result[key] = text;
    }
  }
  return result;
}

function keywordsOf(text) {
  const words = wordsOf(text);
  if (words.length > 0) return words.slice(0, 12);
  return [...new Set(plain(text).split(/[^a-z0-9]+/).filter((word) => word.length >= 3))].slice(0, 12);
}

function topicKeyOf(topic) {
  return plain(topic).replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60) || 'general';
}

function topicOf(input, metadata, keywords) {
  const explicit = metadata.topic || input.topic || '';
  const topic = String(explicit || '').trim().slice(0, 80) || keywords[0] || 'général';
  return topic;
}

function cleanMemoryInput(input = {}) {
  const rawContent = String(input.content ?? '').trim();
  if (!rawContent) throw new ValidationError('Le contenu de la mémoire est obligatoire.');
  const rawContext = String(input.context ?? '').trim();
  const content = redactText(rawContent).slice(0, MAX_CONTENT).trim();
  const context = redactText(rawContext).slice(0, MAX_CONTEXT).trim();
  if (!content) throw new ValidationError('Le contenu de la mémoire est vide après masquage des secrets.');
  const type = input.type === 'experience' ? 'experience' : 'world';
  const metadata = cleanMetadata(input.metadata);
  const keywords = keywordsOf(`${content} ${context}`);
  const topic = topicOf(input, metadata, keywords);
  const timestamp = Number.isFinite(Date.parse(input.timestamp || ''))
    ? new Date(input.timestamp).toISOString()
    : nowIso();
  return {
    type,
    content,
    context,
    metadata,
    keywords,
    topic,
    topicKey: topicKeyOf(topic),
    timestamp,
    sourceId: cleanSourceId(input.sourceId),
    redacted: content !== rawContent || context !== rawContext,
  };
}

function outcomeStats(memories) {
  let success = 0;
  let failure = 0;
  for (const memory of memories) {
    const outcome = memory.metadata?.outcome || '';
    if (SUCCESS_OUTCOMES.has(outcome)) success += 1;
    else if (FAILURE_OUTCOMES.has(outcome)) failure += 1;
  }
  return { success, failure };
}

/** Reconstruit des observations dédupliquées, avec preuves et compte de preuves. */
function consolidateBank(bank, now = Date.now()) {
  const grouped = new Map();
  for (const memory of bank.memories) {
    // Les echanges bruts restent consultables, mais ne consolident pas entre conversations.
    if (memory.metadata?.kind === 'chat') continue;
    const key = `${memory.type}:${memory.topicKey || topicKeyOf(memory.topic || 'général')}`;
    const list = grouped.get(key) || [];
    list.push(memory);
    grouped.set(key, list);
  }
  const previous = new Map((bank.observations || []).map((row) => [row.id, row]));
  const observations = [];
  const stamp = nowIso(now);
  for (const [key, rows] of grouped.entries()) {
    const sorted = rows.slice().sort((a, b) => String(b.timestamp).localeCompare(String(a.timestamp)));
    const first = sorted[0];
    const kind = first.type;
    const stats = outcomeStats(rows);
    const evaluated = stats.success + stats.failure;
    const evidence = sorted.slice(0, MAX_EVIDENCE).map((memory) => ({
      memoryId: memory.id,
      quote: String(memory.content || '').slice(0, EVIDENCE_QUOTE),
      at: memory.timestamp,
      ...(memory.metadata?.outcome ? { outcome: memory.metadata.outcome } : {}),
    }));
    let statement;
    if (kind === 'experience') {
      if (evaluated > 0) {
        statement = `${first.topic} : ${stats.success} réussite(s) sur ${evaluated} expérience(s) évaluée(s).`;
      } else {
        statement = `${first.topic} : ${rows.length} expérience(s) consignée(s). Dernier épisode : ${String(sorted[0].content || '').slice(0, 140)}`;
      }
    } else {
      statement = `${first.topic} : ${rows.length} fait(s) retenu(s). Dernier fait : ${String(sorted[0].content || '').slice(0, 180)}`;
    }
    const disposition = bank.disposition || DEFAULT_DISPOSITION;
    const ratio = evaluated > 0 ? stats.success / evaluated : kind === 'world' ? 1 : 0.5;
    let confidence = 0.35 + Math.min(0.35, rows.length * 0.05) + ratio * 0.2 + Math.min(0.1, rows.length * 0.02);
    confidence -= disposition.skepticism * 0.25;
    confidence = clamp(confidence, 0.15, 0.95);
    const old = previous.get(`obs:${key}`);
    observations.push({
      id: `obs:${key}`,
      topic: first.topic,
      topicKey: first.topicKey,
      kind,
      statement,
      proofCount: rows.length,
      support: kind === 'world' ? rows.length : stats.success,
      contradict: kind === 'world' ? 0 : stats.failure,
      confidence: round(confidence, 2),
      evidence,
      createdAt: old?.createdAt || stamp,
      updatedAt: stamp,
    });
  }
  observations.sort((a, b) => b.proofCount - a.proofCount || String(b.updatedAt).localeCompare(String(a.updatedAt)));
  bank.observations = observations.slice(0, MAX_OBSERVATIONS);
}

function publicMemory(memory, score) {
  return {
    id: memory.id,
    type: memory.type,
    content: memory.content,
    context: memory.context || '',
    topic: memory.topic || '',
    timestamp: memory.timestamp,
    metadata: memory.metadata || {},
    redacted: Boolean(memory.redacted),
    ...(score === undefined ? {} : { score: round(score, 4) }),
  };
}

function publicObservation(observation) {
  return { ...observation };
}

function publicModel(model) {
  return {
    id: model.id,
    name: model.name,
    question: model.question,
    answer: model.answer || '',
    sources: Number(model.sources) || 0,
    default: Boolean(model.default),
    updatedAt: model.updatedAt || '',
  };
}

function tokensOf(value) {
  const text = String(value || '');
  const words = wordsOf(text);
  if (words.length > 0) return words;
  return [...new Set(plain(text).split(/[^a-z0-9]+/).filter((word) => word.length >= 3))].slice(0, 12);
}

function lexicalScore(memory, tokens) {
  if (tokens.length === 0) return 0;
  const haystack = plain(`${memory.content} ${memory.context || ''} ${(memory.keywords || []).join(' ')} ${memory.topic || ''}`);
  let hits = 0;
  for (const token of tokens) {
    if (haystack.includes(token)) hits += 1;
  }
  if (hits === 0) return 0;
  return (hits * (1 + Math.min(0.5, hits * 0.1))) / (1 + String(memory.content || '').length / 4000);
}

function graphScore(memory, tokens) {
  if (tokens.length === 0) return 0;
  const keywords = new Set(memory.keywords || []);
  let hits = 0;
  for (const token of tokens) {
    if (keywords.has(token)) hits += 1.2;
  }
  const topicTokens = tokensOf(memory.topic || '');
  const topicHits = topicTokens.filter((token) => tokens.includes(token)).length;
  return hits + topicHits * 0.8;
}

function recencyScore(memory, now) {
  const time = Date.parse(memory.timestamp || '');
  if (!Number.isFinite(time)) return 0.1;
  const ageDays = Math.max(0, (now - time) / 86400000);
  return 1 / (1 + ageDays / 30);
}

function ranked(items, scoreOf) {
  return items
    .map((item) => ({ item, score: scoreOf(item) }))
    .filter((row) => row.score > 0)
    .sort((a, b) => b.score - a.score || String(b.item.timestamp || '').localeCompare(String(a.item.timestamp || '')))
    .map((row) => row.item);
}

module.exports = {
  DEFAULT_BANK,
  MAX_MEMORIES,
  MAX_OBSERVATIONS,
  MAX_MODELS,
  MAX_EVIDENCE,
  MAX_CONTENT,
  MAX_CONTEXT,
  MAX_MODEL_QUESTION,
  EVIDENCE_QUOTE,
  DEFAULT_DISPOSITION,
  DISPOSITION_KEYS,
  DEFAULT_MODELS,
  META_KEYS,
  SUCCESS_OUTCOMES,
  FAILURE_OUTCOMES,
  MONTHS,
  nowIso,
  round,
  clamp,
  cleanBankId,
  cleanTrait,
  cleanDisposition,
  cleanSourceId,
  cleanMetadata,
  keywordsOf,
  topicKeyOf,
  topicOf,
  cleanMemoryInput,
  outcomeStats,
  consolidateBank,
  publicMemory,
  publicObservation,
  publicModel,
  tokensOf,
  lexicalScore,
  graphScore,
  recencyScore,
  ranked,
};
