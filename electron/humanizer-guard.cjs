/**
 * Garde-fou déterministe de /humanizer et des demandes naturelles qui chargent humanizer.
 * Extrait la conclusion, les citations directes et les plages numériques du texte source,
 * vérifie qu’ils restent mot pour mot dans la réponse finale et remet les originaux si besoin.
 * Aucun outil ni droit nouveau.
 */
'use strict';

const MAX_SOURCE = 20000;
const MARKERS = [
  'en conclusion',
  'pour conclure',
  'en résumé',
  'pour résumer',
  'en somme',
  'en définitive',
  'au final',
  'finalement',
  'en bref',
  'cela prouve',
  'cela montre',
  'cela suggère',
  'cela indique',
  'cela confirme',
  'cela démontre',
  'cela établit',
  'cela signifie',
  'cela révèle',
  'cela affirme',
  'c’est pourquoi',
  "c'est pourquoi",
  'par conséquent',
  'donc',
  'ainsi',
];
const REPLY_MARKERS = [...MARKERS, 'cela', 'ça'];
const META_SENTENCE = /^(?:humanise|réécris|reecris|réécrire|réécrivez|corrige|améliore|relis|rédige|écris|ecris|traduis|mode)\b/i;
const NUMBER = String.raw`(?:\d{1,3}(?:[ \u00A0\u202F]\d{3})+|\d+)(?:[.,]\d+)?`;
const RANGE_PATTERN = String.raw`(?<![\p{L}\p{N}])${NUMBER}(?:[ \t\u00A0\u202F]?[–—−-][ \t\u00A0\u202F]?${NUMBER})+(?![\p{L}\p{N}])`;

function escapeRegExp(value) {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function markerRegex(markers) {
  const alternatives = markers
    .slice()
    .sort((a, b) => b.length - a.length)
    .map((item) => escapeRegExp(item))
    .join('|');
  return new RegExp(
    `(^|[.!?…](?:\\s*[»"”')]+)?\\s+|\\n+)((?:${alternatives})(?![\\p{L}\\p{N}]))`,
    'giu',
  );
}

function sentenceSpans(value) {
  const text = String(value || '').replace(/\r\n/g, '\n');
  const spans = [];
  let start = 0;
  let index = 0;
  while (index < text.length) {
    const char = text[index];
    if (char === '.' || char === '!' || char === '?' || char === '…') {
      let end = index + 1;
      while (end < text.length && /[.!?…]/.test(text[end])) end += 1;
      let close = end;
      while (close < text.length && /\s/.test(text[close])) close += 1;
      if (close > end && close < text.length && /[»"”')]/.test(text[close])) {
        end = close + 1;
        while (end < text.length && /[»"”')]/.test(text[end])) end += 1;
      } else {
        while (end < text.length && /[»"”')]/.test(text[end])) end += 1;
      }
      const next = text[end];
      if (end >= text.length || /\s/.test(next)) {
        let sentenceStart = start;
        while (sentenceStart < end && /\s/.test(text[sentenceStart])) sentenceStart += 1;
        let sentenceEnd = end;
        while (sentenceEnd > sentenceStart && /\s/.test(text[sentenceEnd - 1])) sentenceEnd -= 1;
        if (sentenceEnd > sentenceStart) {
          spans.push({
            start: sentenceStart,
            end: sentenceEnd,
            text: text.slice(sentenceStart, sentenceEnd),
          });
        }
        index = end;
        while (index < text.length && /\s/.test(text[index])) index += 1;
        start = index;
        continue;
      }
      index = Math.max(index + 1, end - 1);
      continue;
    }
    index += 1;
  }
  let sentenceStart = start;
  while (sentenceStart < text.length && /\s/.test(text[sentenceStart])) sentenceStart += 1;
  let sentenceEnd = text.length;
  while (sentenceEnd > sentenceStart && /\s/.test(text[sentenceEnd - 1])) sentenceEnd -= 1;
  if (sentenceEnd > sentenceStart) {
    spans.push({
      start: sentenceStart,
      end: sentenceEnd,
      text: text.slice(sentenceStart, sentenceEnd),
    });
  }
  return spans;
}

function extractConclusion(source) {
  const raw = String(source || '').replace(/\r\n/g, '\n').trim();
  if (!raw || raw.length > MAX_SOURCE) return '';
  const marker = markerRegex(MARKERS);
  let lastStart = -1;
  let match;
  while ((match = marker.exec(raw))) {
    lastStart = match.index + match[1].length;
  }
  if (lastStart >= 0) {
    const conclusion = raw.slice(lastStart).trim();
    if (conclusion.length >= 6) return conclusion;
  }
  const content = sentenceSpans(raw).filter((row) => !META_SENTENCE.test(row.text));
  if (content.length >= 2) {
    const last = content[content.length - 1];
    if (last.text.length >= 8) return last.text;
  }
  return '';
}

function quoteSpans(value) {
  const text = String(value || '').replace(/\r\n/g, '\n');
  const spans = [];
  let index = 0;
  while (index < text.length) {
    const char = text[index];
    let close = '';
    if (char === '«') close = '»';
    else if (char === '“') close = '”';
    else if (char === '"' && text[index - 1] !== '\\') close = '"';
    if (!close) {
      index += 1;
      continue;
    }
    const end = text.indexOf(close, index + 1);
    if (end < 0) {
      index += 1;
      continue;
    }
    if (!text.slice(index + 1, end).trim()) {
      index = end + 1;
      continue;
    }
    spans.push({ start: index, end: end + 1, text: text.slice(index, end + 1) });
    index = end + 1;
  }
  return spans;
}

function extractQuotes(source) {
  const raw = String(source || '').replace(/\r\n/g, '\n').trim();
  if (!raw || raw.length > MAX_SOURCE) return [];
  const seen = new Set();
  const quotes = [];
  for (const span of quoteSpans(raw)) {
    if (!seen.has(span.text)) {
      seen.add(span.text);
      quotes.push(span.text);
    }
  }
  return quotes;
}

function rangeSpans(value) {
  const text = String(value || '').replace(/\r\n/g, '\n');
  const regex = new RegExp(RANGE_PATTERN, 'gu');
  const spans = [];
  let match;
  while ((match = regex.exec(text))) {
    spans.push({ start: match.index, end: match.index + match[0].length, text: match[0] });
  }
  return spans;
}

function extractRanges(source) {
  const raw = String(source || '').replace(/\r\n/g, '\n').trim();
  if (!raw || raw.length > MAX_SOURCE) return [];
  const seen = new Set();
  const ranges = [];
  for (const span of rangeSpans(raw)) {
    if (!seen.has(span.text)) {
      seen.add(span.text);
      ranges.push(span.text);
    }
  }
  return ranges;
}

function wordSet(value) {
  const words = String(value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .match(/[\p{L}\p{N}]+/gu);
  return new Set(words || []);
}

function overlap(left, right) {
  const a = wordSet(left);
  const b = wordSet(right);
  let count = 0;
  for (const word of a) {
    if (b.has(word)) count += 1;
  }
  return count;
}

function flexibleRangeSpan(text, range) {
  const numbers = range.match(/\d+(?:[.,]\d+)?/g) || [];
  if (numbers.length !== 2) return null;
  const regex = new RegExp(
    `(?<![\\p{L}\\p{N}])${escapeRegExp(numbers[0])}\\s*(?:[–—−-]|à|a|contre|vers|et|ou)\\s*${escapeRegExp(numbers[1])}(?![\\p{L}\\p{N}])`,
    'u',
  );
  const match = regex.exec(text);
  return match ? { start: match.index, end: match.index + match[0].length, text: match[0] } : null;
}

function cleanSourceSentence(sentence) {
  return String(sentence || '').replace(
    /^.*?\b(?:humanizer|humanise|réécris|reecris|réécrire|réécrivez)\b[^:\n]*:\s*/i,
    '',
  ).trim();
}

function sourceSentenceFor(source, item) {
  const span = sentenceSpans(source).find((row) => row.text.includes(item));
  if (!span) return item;
  return cleanSourceSentence(span.text) || span.text;
}

function replaceMissingSentence(value, item, source) {
  const originalSentence = sourceSentenceFor(source, item);
  const spans = sentenceSpans(value);
  if (spans.length === 0) return originalSentence;
  let target = null;
  let bestScore = 0;
  for (const span of spans) {
    const score = overlap(originalSentence, span.text);
    if (score > bestScore) {
      bestScore = score;
      target = span;
    }
  }
  if (!target && spans.length === 1) target = spans[0];
  if (!target) {
    const content = sentenceSpans(source).filter((row) => !META_SENTENCE.test(row.text));
    const order = content.findIndex((row) => row.text.includes(item));
    if (order >= 0 && order < spans.length) target = spans[order];
  }
  if (!target) {
    return value.trim() ? `${value.replace(/\s+$/, '')} ${originalSentence}` : originalSentence;
  }
  return `${value.slice(0, target.start)}${originalSentence}${value.slice(target.end)}`;
}

function repairQuotes(text, quotes, source) {
  let value = text;
  let changed = false;
  for (const quote of quotes) {
    if (value.includes(quote)) continue;
    const candidates = quoteSpans(value).filter((span) => !quotes.includes(span.text));
    let target = null;
    if (candidates.length > 0) {
      let best = -1;
      for (const span of candidates) {
        const score = overlap(quote, span.text);
        if (score > best) {
          best = score;
          target = span;
        }
      }
    }
    if (target) {
      value = `${value.slice(0, target.start)}${quote}${value.slice(target.end)}`;
    } else {
      value = replaceMissingSentence(value, quote, source);
    }
    changed = true;
  }
  return { text: value, changed };
}

function repairRanges(text, ranges, source) {
  let value = text;
  let changed = false;
  const protectedTexts = new Set(ranges);
  for (const range of ranges) {
    if (value.includes(range)) continue;
    const spans = rangeSpans(value);
    let target = spans.find((span) => span.text !== range && !protectedTexts.has(span.text)) || null;
    if (!target) target = flexibleRangeSpan(value, range);
    if (target) {
      value = `${value.slice(0, target.start)}${range}${value.slice(target.end)}`;
    } else {
      value = replaceMissingSentence(value, range, source);
    }
    changed = true;
  }
  return { text: value, changed };
}

function repairReply(reply, conclusion) {
  const text = String(reply || '').replace(/\r\n/g, '\n');
  const marker = markerRegex(REPLY_MARKERS);
  let lastStart = -1;
  let match;
  while ((match = marker.exec(text))) {
    lastStart = match.index + match[1].length;
  }
  if (lastStart >= 0) {
    return `${text.slice(0, lastStart)}${conclusion}`;
  }
  const spans = sentenceSpans(text);
  if (spans.length > 0) {
    const last = spans[spans.length - 1];
    return `${text.slice(0, last.start)}${conclusion}`;
  }
  return conclusion;
}

function checkReply(source, reply) {
  const rawSource = String(source || '').replace(/\r\n/g, '\n').trim();
  const conclusion = extractConclusion(rawSource);
  const quotes = extractQuotes(rawSource);
  const ranges = extractRanges(rawSource);
  const original = String(reply ?? '');
  const checked = Boolean(conclusion || quotes.length > 0 || ranges.length > 0);
  if (!checked) {
    return { checked: false, ok: true, exact: true, repaired: false, conclusion: '', quotes: [], ranges: [], reply: original };
  }
  let working = original.replace(/\r\n/g, '\n');
  let repaired = false;
  const quoteResult = repairQuotes(working, quotes, rawSource);
  working = quoteResult.text;
  repaired = repaired || quoteResult.changed;
  const rangeResult = repairRanges(working, ranges, rawSource);
  working = rangeResult.text;
  repaired = repaired || rangeResult.changed;
  if (conclusion && !working.includes(conclusion)) {
    working = repairReply(working, conclusion);
    repaired = true;
  }
  const finalReply = repaired ? working : original;
  const ok = (!conclusion || finalReply.includes(conclusion))
    && quotes.every((quote) => finalReply.includes(quote))
    && ranges.every((range) => finalReply.includes(range));
  return {
    checked: true,
    ok,
    exact: !repaired,
    repaired,
    conclusion,
    quotes,
    ranges,
    reply: finalReply,
  };
}

const checkConclusion = checkReply;

function apply(state) {
  const command = String(state?.command || '').toLowerCase();
  const auto = Array.isArray(state?.autoCommands) ? state.autoCommands : [];
  const natural = auto.some((row) => String(row?.name || '').toLowerCase() === 'humanizer');
  if (!state || (command !== 'humanizer' && !natural) || state.status !== 'done' || !state.reply) {
    return { checked: false, ok: true, exact: true, repaired: false, conclusion: '', quotes: [], ranges: [], reply: String(state?.reply || '') };
  }
  const source = state.commandInput || state.prompt || '';
  const result = checkReply(source, state.reply);
  if (result.checked) {
    state.reply = result.reply;
    state.humanizerGuard = {
      checked: true,
      ok: result.ok,
      exact: result.exact,
      repaired: result.repaired,
      conclusion: result.conclusion,
      quotes: result.quotes,
      ranges: result.ranges,
    };
  }
  return result;
}

module.exports = {
  MAX_SOURCE,
  MARKERS,
  extractConclusion,
  extractQuotes,
  extractRanges,
  checkReply,
  checkConclusion,
  apply,
};
