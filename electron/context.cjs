/**
 * Budget de contexte : compte les jetons approximatifs et replie les anciens tours.
 * Les archives chiffrées gardent les messages retirés hors du journal d’audit.
 */
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const artifacts = require('./artifacts.cjs');
const { redactValue } = require('./security.cjs');

const DEFAULT_MAX_TOKENS = 24000;
const SUMMARY_MAX_CHARS = 2000;
const MAX_ARCHIVES = 80;
const FULL_SKILL_CHARS = 40000;
const MAX_PINNED_BUDGET_TOKENS = 12000;

function countTokens(text) {
  return Math.ceil(String(text || '').length / 4);
}

function messageTokens(message) {
  const content = typeof message?.content === 'string' ? message.content : JSON.stringify(message?.content || '');
  return countTokens(content) + 6;
}

function messageText(message) {
  return typeof message?.content === 'string' ? message.content : JSON.stringify(message?.content || '');
}

function totalTokens(messages) {
  return (Array.isArray(messages) ? messages : []).reduce((sum, message) => sum + messageTokens(message), 0);
}

/** Une lecture complète de compétence sans query peut dépasser le plafond général. */
function isFullSkillRead(call, ok, length) {
  const query = call && call.arguments ? call.arguments.query : '';
  return Boolean(ok && call && call.name === 'skill_read' && !String(query || '').trim() && Number(length) <= FULL_SKILL_CHARS);
}

/** Ajoute au budget la place nécessaire aux lectures complètes de compétences épinglées. */
function budgetWithPinned(maxTokens, messages) {
  const base = Math.max(600, Number(maxTokens) || DEFAULT_MAX_TOKENS);
  const pinned = (Array.isArray(messages) ? messages : [])
    .filter((message) => message?.pinned === true)
    .reduce((sum, message) => sum + messageTokens(message), 0);
  return base + Math.min(pinned, MAX_PINNED_BUDGET_TOKENS);
}

function safeRunId(runId) {
  const clean = String(runId || '').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 80);
  return clean || 'direct';
}

function archivesDir(dataDir) {
  return path.join(path.resolve(dataDir), 'context-archives');
}

function archiveFile(dataDir, runId) {
  return path.join(archivesDir(dataDir), `${safeRunId(runId)}.jsonl`);
}

function summarizeOld(messages) {
  const lines = [];
  let used = 0;
  for (const message of messages) {
    const role = message.role === 'assistant' ? 'AGENT' : message.role === 'tool' ? 'OUTIL' : 'UTILISATEUR';
    const text = messageText(message).replace(/\s+/g, ' ').trim();
    if (!text) continue;
    const line = `${role}: ${text.slice(0, 180)}`;
    if (used + line.length > SUMMARY_MAX_CHARS) break;
    lines.push(line);
    used += line.length + 1;
  }
  return lines.length
    ? `Résumé structuré des échanges précédents (ne pas répéter à l’identique) :\n${lines.join('\n')}`
    : '';
}

function pruneArchives(dataDir, max = MAX_ARCHIVES) {
  let names = [];
  try {
    names = fs
      .readdirSync(archivesDir(dataDir))
      .filter((name) => name.endsWith('.jsonl'))
      .map((name) => ({ name, mtime: fs.statSync(path.join(archivesDir(dataDir), name)).mtimeMs }))
      .sort((a, b) => b.mtime - a.mtime);
  } catch {
    return 0;
  }
  let removed = 0;
  for (const row of names.slice(max)) {
    try {
      fs.unlinkSync(path.join(archivesDir(dataDir), row.name));
      removed += 1;
    } catch {
      // Archive déjà supprimée.
    }
  }
  return removed;
}

/**
 * Archive les messages retirés du contexte de travail, dans un fichier chiffré.
 * Le journal d’audit et les traces ne sont jamais modifiés.
 */
function archiveFold(dataDir, runId, meta = {}, dropped = [], summary = '') {
  if (!dataDir) return { ok: false, reason: 'no-dir' };
  const id = safeRunId(runId);
  const file = archiveFile(dataDir, id);
  const entry = {
    id: `fold-${crypto.randomBytes(4).toString('hex')}`,
    at: new Date().toISOString(),
    runId: id,
    step: Math.max(0, Number(meta.step) || 0),
    reason: String(meta.reason || 'budget').slice(0, 80),
    tokensBefore: Math.max(0, Number(meta.tokensBefore) || 0),
    tokensAfter: Math.max(0, Number(meta.tokensAfter) || 0),
    summary: String(summary || '').slice(0, SUMMARY_MAX_CHARS),
    dropped: (Array.isArray(dropped) ? dropped : []).map((message) => redactValue({
      role: message?.role || 'user',
      content: String(message?.content || ''),
      ...(message?.sensitive ? { sensitive: true } : {}),
    })),
  };
  artifacts.appendLine(file, JSON.stringify(entry));
  pruneArchives(dataDir);
  return { ok: true, id: entry.id, file, dropped: entry.dropped.length };
}

function readArchive(dataDir, runId) {
  const file = archiveFile(dataDir, runId);
  if (!fs.existsSync(file)) return [];
  return artifacts.readLines(file).map((line) => {
    try {
      return JSON.parse(line);
    } catch {
      return null;
    }
  }).filter(Boolean);
}

function trimMessagesDetailed(messages, maxTokens = DEFAULT_MAX_TOKENS, options = {}) {
  const input = Array.isArray(messages) ? messages.filter(Boolean) : [];
  const budget = Math.max(600, Number(maxTokens) || DEFAULT_MAX_TOKENS);
  const report = {
    folded: false,
    dropped: [],
    summary: '',
    tokensBefore: totalTokens(input),
    tokensAfter: totalTokens(input),
    droppedTokens: 0,
    keptMessages: input.length,
  };
  if (input.length === 0) return { messages: [], report };
  if (report.tokensBefore <= budget) return { messages: input.slice(), report };

  const firstSystem = input[0]?.role === 'system' ? input[0] : null;
  const rest = firstSystem ? input.slice(1) : input.slice();
  const initial = rest[0]?.role === 'user' ? rest[0] : null;
  const body = initial ? rest.slice(1) : rest;

  // Regroupe par tour utilisateur pour ne jamais couper un couple appel/résultat.
  const turns = [];
  for (const message of body) {
    if (message.role === 'user' || turns.length === 0) turns.push([message]);
    else turns[turns.length - 1].push(message);
  }

  const reserved = (firstSystem ? messageTokens(firstSystem) : 0) + (initial ? messageTokens(initial) : 0);
  let available = Math.max(200, budget - reserved - 120);
  const kept = [];
  const dropped = [];
  for (let index = turns.length - 1; index >= 0; index -= 1) {
    const turn = turns[index];
    const cost = turn.reduce((sum, msg) => sum + messageTokens(msg), 0);
    if (turn.some((message) => message?.pinned === true) || cost <= available) {
      kept.unshift(turn);
      available = Math.max(0, available - cost);
    } else {
      dropped.unshift(...turn);
    }
  }

  const output = [];
  if (firstSystem) output.push(firstSystem);
  const summary = summarizeOld(dropped);
  if (summary) {
    const trimmedSummary = summary.slice(0, Math.max(200, Math.min(SUMMARY_MAX_CHARS, Math.floor(budget * 0.18))));
    output.push({ role: 'system', content: options.summaryLabel ? `${options.summaryLabel}\n${trimmedSummary}` : trimmedSummary });
  }
  if (initial) output.push(initial);
  for (const turn of kept) output.push(...turn);
  report.folded = dropped.length > 0;
  report.dropped = dropped;
  report.summary = summary;
  report.droppedTokens = totalTokens(dropped);
  report.tokensAfter = totalTokens(output);
  report.keptMessages = output.length;
  return { messages: output, report };
}

function trimMessages(messages, maxTokens = DEFAULT_MAX_TOKENS, options = {}) {
  return trimMessagesDetailed(messages, maxTokens, options).messages;
}

module.exports = {
  DEFAULT_MAX_TOKENS,
  SUMMARY_MAX_CHARS,
  FULL_SKILL_CHARS,
  isFullSkillRead,
  budgetWithPinned,
  countTokens,
  messageTokens,
  totalTokens,
  trimMessages,
  trimMessagesDetailed,
  summarizeOld,
  archiveFold,
  readArchive,
  archiveFile,
  archivesDir,
};
