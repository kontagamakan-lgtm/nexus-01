/**
 * Recherche BM25 en lecture seule dans le corps d’une compétence.
 * Aucun index n’est écrit : le texte lu par skills.read est découpé en lignes,
 * puis classé par BM25 (k1 = 1,5 ; b = 0,75).
 */
const { ValidationError } = require('./errors.cjs');

const DEFAULT_LIMIT = 5;
const MAX_LIMIT = 8;
const MAX_QUERY = 200;
const MAX_TERMS = 16;
const MAX_EXCERPT = 600;
const K1 = 1.5;
const B = 0.75;

const STOPWORDS = new Set([
  'a', 'an', 'and', 'are', 'as', 'at', 'au', 'aux', 'avec', 'application', 'applications', 'be', 'by', 'ce', 'ces', 'cet', 'cette',
  'dans', 'de', 'des', 'du', 'elle', 'en', 'est', 'et', 'ete', 'etre', 'eux', 'for', 'from', 'il',
  'ils', 'in', 'is', 'it', 'its', 'je', 'la', 'le', 'les', 'leur', 'leurs', 'lui', 'ma', 'mais',
  'me', 'mes', 'moi', 'mon', 'ne', 'nos', 'notre', 'nous', 'of', 'on', 'or', 'ou', 'par', 'pas',
  'pour', 'qu', 'que', 'qui', 'sa', 'se', 'ses', 'son', 'sont', 'sur', 'ta', 'te', 'tes', 'that',
  'the', 'these', 'this', 'those', 'to', 'toi', 'ton', 'tu', 'un', 'une', 'vos', 'votre', 'vous',
  'with', 'without', 'y', 'palette', 'palettes', 'police', 'polices', 'typographie', 'typographies',
]);

const NO_SINGULAR = new Set([
  'saas', 'css', 'js', 'ts', 'news', 'ios', 'macos', 'windows', 'analysis', 'basis', 'status',
  'focus', 'canvas', 'glass', 'access', 'process', 'business', 'class', 'loss', 'series', 'android',
  'react', 'nextjs', 'threejs', 'tailwind', 'shadcn',
]);

// Le catalogue du pack est en anglais ; ces équivalents couvrent les requêtes françaises courantes.
const SYNONYMS = {
  accessibilite: ['accessibility'],
  afficher: ['show'],
  animation: ['motion'],
  bancaire: ['banking', 'finance', 'financial'],
  bouton: ['button'],
  chargement: ['loading'],
  cible: ['target'],
  clavier: ['keyboard'],
  contraste: ['contrast'],
  contenu: ['content'],
  couleur: ['color'],
  developpeur: ['developer'],
  elegant: ['elegant', 'luxury'],
  elegante: ['elegant', 'luxury'],
  erreur: ['error'],
  formulaire: ['form'],
  gestion: ['management'],
  image: ['visual'],
  lisible: ['readable', 'legible'],
  lisibilite: ['readability', 'legible'],
  masquer: ['hide'],
  medical: ['medical', 'health'],
  medicale: ['medical', 'health'],
  minimaliste: ['minimalist', 'minimalism'],
  moderne: ['modern'],
  mouvement: ['motion'],
  outil: ['tool'],
  productivite: ['productivity', 'tool'],
  rassurant: ['trust', 'secure', 'calm'],
  rassurante: ['trust', 'secure', 'calm'],
  recette: ['recipe', 'food'],
  reduire: ['reduced', 'reduce'],
  sante: ['health', 'medical'],
  sombre: ['dark'],
  tache: ['task'],
  tactile: ['touch'],
  texte: ['text'],
};

const PHRASES = [
  [/\bmots?\s+de\s+passe\b/g, ' password '],
  [/\b(?:gestion|suivi)\s+des?\s+taches?\b/g, ' task management productivity tool '],
  [/\bmode\s+sombre\b/g, ' dark mode '],
  [/\btableaux?\s+de\s+bord\b/g, ' dashboard '],
];

const TABLE_SEPARATOR_RE = /^\|(?:\s*:?-{3,}:?\s*\|)+$/;
const NEGATIVE_COLUMN_RE = /^(?:a eviter|anti[- ]?patterns?)$/;
const META_LINE_RE = /^(?:regles de lecture|instantane du catalogue|fiches distillees|\d+\s+(?:palettes?|associations?|regles?|styles?|types?|fiches?))\b/;

function foldText(text) {
  return String(text ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/œ/gi, 'oe')
    .replace(/æ/gi, 'ae')
    .toLowerCase();
}

/** Découpe un texte en termes normalisés (minuscules, sans accents, sans mots vides). */
function tokenize(text) {
  return foldText(text)
    .split(/[^a-z0-9]+/)
    .filter((term) => term.length >= 2 && !STOPWORDS.has(term));
}

/** Ramène les pluriels simples au singulier pour aligner requêtes et fiches. */
function singular(term) {
  if (term.length < 4 || NO_SINGULAR.has(term)) return term;
  if (/(?:ss|us|is|as|os)$/.test(term)) return term;
  if (term.endsWith('s')) return term.slice(0, -1);
  return term;
}

function termsOf(text) {
  return tokenize(text).map(singular);
}

/** Termes de recherche : mots d'origine puis équivalents français/anglais du pack. */
function queryTerms(rawQuery) {
  let text = foldText(String(rawQuery ?? '').trim().slice(0, MAX_QUERY));
  for (const [pattern, replacement] of PHRASES) text = text.replace(pattern, replacement);
  const base = [...new Set(termsOf(text))].slice(0, MAX_TERMS);
  const weights = new Map();
  for (const term of base) weights.set(term, 1);
  for (const term of base) {
    for (const alias of SYNONYMS[term] || []) {
      const folded = termsOf(alias)[0];
      if (folded && !weights.has(folded)) weights.set(folded, 0.75);
    }
  }
  const terms = [...weights.keys()].slice(0, MAX_TERMS);
  return { base, terms, weights };
}

function tableCells(line) {
  return String(line || '')
    .replace(/^\|/, '')
    .replace(/\|$/, '')
    .split('|')
    .map((cell) => cell.trim());
}

/** Découpe le corps Markdown en lignes utiles, avec le titre de section courant. */
function chunksOf(body) {
  const lines = String(body ?? '').split(/\r?\n/);
  const chunks = [];
  let heading = '';
  let skipColumns = new Set();
  let fenced = false;
  for (let index = 0; index < lines.length; index += 1) {
    const trimmed = lines[index].trim();
    if (trimmed.startsWith('```')) {
      fenced = !fenced;
      continue;
    }
    if (fenced || !trimmed) continue;
    if (trimmed.startsWith('|') && TABLE_SEPARATOR_RE.test(String(lines[index + 1] ?? '').trim())) {
      skipColumns = new Set();
      tableCells(trimmed).forEach((cell, column) => {
        if (NEGATIVE_COLUMN_RE.test(foldText(cell).trim())) skipColumns.add(column);
      });
      continue;
    }
    if (TABLE_SEPARATOR_RE.test(trimmed)) continue;
    if (!trimmed.startsWith('|')) skipColumns = new Set();
    const headingMatch = trimmed.match(/^#{1,6}\s+(.+)$/);
    if (headingMatch) {
      heading = headingMatch[1].replace(/\s+#+\s*$/, '').trim().slice(0, 140);
      skipColumns = new Set();
      continue;
    }
    if (META_LINE_RE.test(foldText(trimmed))) continue;
    let indexText = trimmed;
    if (skipColumns.size > 0 && trimmed.startsWith('|')) {
      const cells = tableCells(trimmed);
      indexText = cells.filter((_, column) => !skipColumns.has(column)).join(' | ');
    }
    const chunk = { line: index + 1, heading, text: trimmed.slice(0, 1200) };
    if (indexText !== trimmed) chunk.indexText = indexText.slice(0, 1200);
    chunks.push(chunk);
  }
  return chunks;
}

function publicHit(row) {
  const excerpt = row.text.length > MAX_EXCERPT ? `${row.text.slice(0, MAX_EXCERPT - 3)}...` : row.text;
  return {
    line: row.line,
    heading: row.heading,
    excerpt,
    score: Number(row.score.toFixed(3)),
    matchedTerms: row.matched,
  };
}

/** Classe les lignes d’un texte par BM25 pour une requête donnée. */
function searchText(body, rawQuery, options = {}) {
  const query = String(rawQuery ?? '').trim().slice(0, MAX_QUERY);
  const wantedLimit = Number(options.limit);
  const limit = Number.isInteger(wantedLimit) ? Math.min(MAX_LIMIT, Math.max(1, wantedLimit)) : DEFAULT_LIMIT;
  const { base: baseTerms, terms, weights } = queryTerms(query);
  const chunks = chunksOf(body);
  if (!query || terms.length === 0 || chunks.length === 0) {
    return {
      query,
      terms: baseTerms.length,
      totalLines: chunks.length,
      matchedLines: 0,
      hits: [],
      message: 'Aucune recherche exploitable.',
    };
  }
  const docs = chunks.map((chunk) => {
    const searchable = chunk.indexText || chunk.text;
    const tokens = termsOf(`${chunk.heading} ${searchable}`);
    const textTokens = new Set(termsOf(searchable));
    const tableRow = chunk.text.startsWith('|');
    const titleTokens = tableRow ? new Set(termsOf(tableCells(chunk.text)[0] || '')) : new Set();
    const tf = new Map();
    for (const term of tokens) tf.set(term, (tf.get(term) || 0) + 1);
    return { ...chunk, tf, textTokens, titleTokens, tableRow, length: tokens.length || 1 };
  });
  const avgdl = docs.reduce((sum, doc) => sum + doc.length, 0) / docs.length;
  const idf = new Map();
  for (const term of terms) {
    const df = docs.reduce((count, doc) => count + (doc.tf.has(term) ? 1 : 0), 0);
    idf.set(term, Math.log(1 + (docs.length - df + 0.5) / (df + 0.5)));
  }
  const scored = [];
  for (const doc of docs) {
    let score = 0;
    let matched = 0;
    let titleBoost = 0;
    for (const term of terms) {
      const weight = weights.get(term) || 1;
      if (doc.titleTokens.has(term)) titleBoost += weight;
      const tf = doc.tf.get(term) || 0;
      if (tf === 0) continue;
      matched += 1;
      const normal = K1 * (1 - B + B * (doc.length / avgdl));
      score += weight * idf.get(term) * ((tf * (K1 + 1)) / (tf + normal));
    }
    score += titleBoost * 0.75;
    if (matched > 0 && (!doc.tableRow || terms.some((term) => doc.textTokens.has(term)))) {
      scored.push({ ...doc, score, matched });
    }
  }
  scored.sort((left, right) => (right.score - left.score) || (right.matched - left.matched) || (left.line - right.line));
  const hits = scored.slice(0, limit).map(publicHit);
  return {
    query,
    terms: baseTerms.length,
    totalLines: chunks.length,
    matchedLines: scored.length,
    hits,
    ...(hits.length === 0 ? { message: 'Aucune ligne ne correspond à cette recherche.' } : {}),
  };
}

/** Lit une compétence avec suivi d’usage et renvoie seulement les meilleures lignes. */
function searchSkill(skillsModule, dataDir, ref, rawQuery, options = {}) {
  const query = String(rawQuery ?? '').trim();
  if (!query) throw new ValidationError('La recherche est vide.');
  if (query.length > MAX_QUERY) throw new ValidationError(`La recherche dépasse ${MAX_QUERY} caractères.`);
  const skill = skillsModule.read(dataDir, ref);
  const { body, ...summary } = skill;
  return {
    ...summary,
    bodyChars: String(body || '').length,
    search: searchText(body, query, options),
  };
}

module.exports = {
  DEFAULT_LIMIT,
  MAX_LIMIT,
  MAX_QUERY,
  MAX_EXCERPT,
  tokenize,
  chunksOf,
  searchText,
  searchSkill,
};
