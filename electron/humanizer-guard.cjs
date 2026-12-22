/**
 * Garde-fou déterministe de /humanizer.
 * Extrait la conclusion du texte source et vérifie qu’elle reste mot pour mot
 * dans la réponse finale. Si elle manque ou change, la conclusion d’origine est
 * remise à la place de la conclusion altérée. Aucun outil ni droit nouveau.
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

function markerRegex(markers) {
  const alternatives = markers
    .slice()
    .sort((a, b) => b.length - a.length)
    .map((item) => item.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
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

function repairReply(reply, conclusion) {
  const text = String(reply || '');
  const marker = markerRegex(REPLY_MARKERS);
  let lastStart = -1;
  let match;
  while ((match = marker.exec(text))) {
    lastStart = match.index + match[1].length;
  }
  if (lastStart >= 0) {
    return `${text.slice(0, lastStart)}${conclusion}`;
  }
  const trimmed = text.trim();
  return trimmed ? `${trimmed} ${conclusion}` : conclusion;
}

function checkConclusion(source, reply) {
  const conclusion = extractConclusion(source);
  const original = String(reply ?? '');
  if (!conclusion) {
    return { checked: false, ok: true, exact: true, repaired: false, conclusion: '', reply: original };
  }
  if (original.includes(conclusion)) {
    return { checked: true, ok: true, exact: true, repaired: false, conclusion, reply: original };
  }
  const repaired = repairReply(original, conclusion);
  return {
    checked: true,
    ok: repaired.includes(conclusion),
    exact: false,
    repaired: true,
    conclusion,
    reply: repaired,
  };
}

function apply(state) {
  if (!state || state.command !== 'humanizer' || state.status !== 'done' || !state.reply) {
    return { checked: false, ok: true, exact: true, repaired: false, conclusion: '', reply: String(state?.reply || '') };
  }
  const result = checkConclusion(state.commandInput || '', state.reply);
  if (result.checked) {
    state.reply = result.reply;
    state.humanizerGuard = {
      checked: true,
      ok: result.ok,
      exact: result.exact,
      repaired: result.repaired,
      conclusion: result.conclusion,
    };
  }
  return result;
}

module.exports = {
  MAX_SOURCE,
  MARKERS,
  extractConclusion,
  checkConclusion,
  apply,
};
