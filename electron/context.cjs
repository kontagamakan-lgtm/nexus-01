/**
 * Budget de contexte : compte les jetons approximatifs et replie les anciens tours.
 * Les derniers échanges restent entiers. Les plus anciens deviennent un résumé.
 */
const DEFAULT_MAX_TOKENS = 24000;
const SUMMARY_MAX_CHARS = 2000;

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
  return lines.length ? `Résumé des échanges précédents (ne pas répéter à l’identique) :\n${lines.join('\n')}` : '';
}

/**
 * Garde le message système, la tâche initiale et les tours les plus récents.
 * Replie les messages anciens dans un message système de résumé.
 */
function trimMessages(messages, maxTokens = DEFAULT_MAX_TOKENS, options = {}) {
  const input = Array.isArray(messages) ? messages.filter(Boolean) : [];
  const budget = Math.max(600, Number(maxTokens) || DEFAULT_MAX_TOKENS);
  if (input.length === 0) return [];
  if (input.reduce((sum, msg) => sum + messageTokens(msg), 0) <= budget) return input.slice();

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
    if (cost <= available) {
      kept.unshift(turn);
      available -= cost;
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
  return output;
}

module.exports = { DEFAULT_MAX_TOKENS, SUMMARY_MAX_CHARS, countTokens, messageTokens, trimMessages, summarizeOld };
