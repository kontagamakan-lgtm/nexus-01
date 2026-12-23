const crypto = require('node:crypto');
const { redactText } = require('./security.cjs');

const MAX_ITEMS = 3;
const CACHE_TTL_MS = 5 * 60 * 1000;
const CACHE_MAX = 60;
const cache = new Map();

function cacheKey(prompt, reply) {
  return crypto.createHash('sha256').update(`${prompt}\n---\n${reply}`).digest('hex');
}

function parseSuggestions(text) {
  const raw = String(text || '').trim();
  if (!raw) return [];
  let items = [];
  try {
    const start = raw.indexOf('[');
    const end = raw.lastIndexOf(']');
    const parsed = start !== -1 && end > start ? JSON.parse(raw.slice(start, end + 1)) : JSON.parse(raw);
    if (Array.isArray(parsed)) items = parsed;
  } catch {
    items = raw.split(/\r?\n/).map((line) => line.replace(/^\s*[-*\d.)]+\s*/, '').trim());
  }
  const clean = [];
  for (const item of items) {
    if (typeof item !== 'string') continue;
    const value = redactText(item).replace(/\s+/g, ' ').trim().slice(0, 160);
    if (!value || clean.includes(value)) continue;
    clean.push(value);
    if (clean.length >= MAX_ITEMS) break;
  }
  return clean;
}

/**
 * Propose jusqu’à trois questions suivantes. Aucun outil n’est exposé.
 * L’appel est séparé de l’exécution principale et son coût est affiché à part.
 */
async function generate(dataDir, requests, settings = {}, input = {}) {
  if (!settings.suggestionsEnabled) return { enabled: false, items: [], costUsd: 0, cached: false };
  if (!requests || typeof requests.chat !== 'function') return { enabled: true, items: [], costUsd: 0, cached: false };
  const prompt = String(input.prompt || '').slice(0, 500);
  const reply = String(input.reply || '').slice(0, 1200);
  if (!reply.trim()) return { enabled: true, items: [], costUsd: 0, cached: false };
  const key = cacheKey(prompt, reply);
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < CACHE_TTL_MS) {
    return { enabled: true, items: hit.items.slice(), costUsd: 0, cached: true };
  }
  let answer;
  try {
    answer = await requests.chat({
      settings,
      messages: [
        {
          role: 'system',
          content: 'Propose jusqu’à 3 questions courtes et utiles que l’utilisateur pourrait poser ensuite. Réponds uniquement par un tableau JSON de chaînes, sans texte autour.',
        },
        { role: 'user', content: `Demande : ${prompt}\nRéponse : ${reply}` },
      ],
      model: String(input.model || settings.agentModel || '').slice(0, 120),
      ...(input.provider ? { provider: String(input.provider).slice(0, 60) } : {}),
      temperature: 0.3,
      maxTokens: 160,
      timeoutMs: Math.min(10000, Math.max(2000, Number(settings.timeoutMs) || 8000)),
      runId: `${String(input.runId || 'run').slice(0, 60)}-suggestions`,
      kind: 'suggestion',
      signal: input.signal,
    });
  } catch {
    return { enabled: true, items: [], costUsd: 0, cached: false, error: 'Suggestion indisponible.' };
  }
  const items = parseSuggestions(answer?.content);
  const costUsd = Math.max(0, Number(answer?.costUsd) || 0);
  if (items.length > 0) {
    cache.set(key, { at: Date.now(), items });
    while (cache.size > CACHE_MAX) {
      const oldest = cache.keys().next().value;
      cache.delete(oldest);
    }
  }
  return { enabled: true, items, costUsd, tokens: Math.max(0, Number(answer?.tokens) || 0), cached: false };
}

function clearCache() {
  cache.clear();
}

module.exports = { MAX_ITEMS, generate, parseSuggestions, clearCache };
