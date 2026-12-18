/**
 * Notation des réponses.
 * - "juge" : un modèle note les autres réponses (appel réel).
 * - "heuristique" : repli déterministe sur la latence et la longueur.
 * Le repli est toujours annoncé dans le résultat (champ score_source).
 */

const clamp = (v, min, max) => Math.min(max, Math.max(min, v));

function completenessBonus(text) {
  const trimmed = text.trim();
  if (!trimmed) return 0;
  const closed = /[.!?»")\]]$|```$|\n$/u.test(trimmed);
  return closed ? 0.02 : 0;
}

function heuristicScores(items) {
  if (!items.length) return [];
  const latencies = items.map((r) => r.latency_ms);
  const fastest = Math.min(...latencies);
  const slowest = Math.max(...latencies);

  return items.map((item) => {
    const latencyScore =
      slowest === fastest ? 1 : 1 - (item.latency_ms - fastest) / (slowest - fastest);
    const lengthScore = clamp((item.output || '').length / 900, 0, 1);
    const raw = 0.45 + 0.12 * latencyScore + 0.13 * lengthScore + completenessBonus(item.output || '');
    return {
      model_id: item.model_id,
      score: Math.round(clamp(raw, 0.05, 0.98) * 100) / 100,
      source: 'heuristique',
    };
  });
}

function extractJson(text) {
  if (typeof text !== 'string') return null;
  const start = text.indexOf('{');
  const end = text.lastIndexOf('}');
  if (start === -1 || end <= start) return null;
  try {
    return JSON.parse(text.slice(start, end + 1));
  } catch {
    return null;
  }
}

/**
 * Lit la réponse du juge. Attendu : {"scores":[{"index":1,"score":0..100}]}
 * Renvoie null si la réponse est inexploitable (on retombe alors sur l'heuristique).
 */
function parseJudge(text, count) {
  const data = extractJson(text);
  if (!data || !Array.isArray(data.scores)) return null;
  const byIndex = new Map();
  for (const entry of data.scores) {
    if (!entry || typeof entry !== 'object') continue;
    const index = Number(entry.index ?? entry.id ?? entry.model);
    const score = Number(entry.score);
    if (!Number.isInteger(index) || index < 1 || index > count) continue;
    if (!Number.isFinite(score)) continue;
    byIndex.set(index, Math.round(clamp(score, 0, 100)) / 100);
  }
  if (byIndex.size !== count) return null;
  return byIndex;
}

function judgePrompt(prompt, answers) {
  const blocks = answers
    .map(
      (a, i) =>
        `### Réponse ${i + 1} (modèle : ${a.name})\n${String(a.output).slice(0, 1500)}`,
    )
    .join('\n\n');
  return [
    {
      role: 'system',
      content:
        'Tu es un évaluateur impartial. Tu notes des réponses à une demande utilisateur. ' +
        'Tu réponds uniquement avec un objet JSON valide, sans texte autour.',
    },
    {
      role: 'user',
      content:
        `Demande de l'utilisateur :\n"""${String(prompt).slice(0, 2000)}"""\n\n` +
        `${blocks}\n\n` +
        'Note chaque réponse de 0 à 100 selon : exactitude, utilité, respect de la demande, clarté. ' +
        `Réponds exactement au format : {"scores":[{"index":1,"score":0},{"index":2,"score":0}]} ` +
        `avec ${answers.length} entrée(s), une par réponse, index de 1 à ${answers.length}.`,
    },
  ];
}

/**
 * Extrait le premier script Sculta-Pipe exploitable d'une réponse de modèle.
 * Priorité aux blocs balisés sculta ; sinon un bloc qui ressemble à du Sculta-Pipe.
 */
function extractScultaScript(text) {
  if (typeof text !== 'string' || !text.trim()) return '';
  const blocks = [];
  const fence = /```([^\r\n`]*)\r?\n([\s\S]*?)```/g;
  let match;
  while ((match = fence.exec(text)) !== null) {
    blocks.push({ lang: String(match[1] || '').trim().toLowerCase(), code: match[2].trim() });
  }
  const looksLikeSculta = (code) =>
    /\b(box|sphere|cylinder|cone|torus|extrude|revolve|loft|union|subtract|intersect|shell|offset|translate|rotate|scale|fillet|chamfer|part|assembly|load|import)\s*\(/i.test(code) ||
    /\b[A-Za-z_][A-Za-z0-9_]*\s*=\s*[A-Za-z_][A-Za-z0-9_]*\s*\(/.test(code);
  const tagged = blocks.find(
    (block) => ['sculta', 'sculta-pipe', 'scultapipe', 'sculta_pipe'].includes(block.lang) && block.code,
  );
  if (tagged) return tagged.code.slice(0, 20000);
  const guessed = blocks
    .filter((block) => block.code && looksLikeSculta(block.code))
    .sort((a, b) => b.code.length - a.code.length)[0];
  if (guessed) return guessed.code.slice(0, 20000);
  if (!blocks.length && looksLikeSculta(text)) {
    const lines = text
      .split(/\r?\n/)
      .filter((line) => /^\s*(?:#.*|[A-Za-z_][A-Za-z0-9_]*\s*=.*)$/.test(line));
    if (lines.length >= 1 && looksLikeSculta(lines.join('\n'))) return lines.join('\n').slice(0, 20000);
  }
  return '';
}

const UNIT_MM = { mm: 1, cm: 10, m: 1000, um: 0.001, in: 25.4, ft: 304.8 };
const SCULTA_UNITS = ['m', 'cm', 'mm', 'um', 'in', 'ft'];

function round3(value) {
  return Math.round(Number(value) * 1000) / 1000;
}

function cleanUnit(value) {
  const unit = String(value || '').trim().toLowerCase();
  return SCULTA_UNITS.includes(unit) ? unit : 'mm';
}

function parseDecimal(value) {
  const n = Number(String(value).replace(',', '.'));
  return Number.isFinite(n) && n > 0 ? n : null;
}

function convertLength(value, fromUnit, toUnit) {
  const from = UNIT_MM[String(fromUnit || '').toLowerCase()] || 1;
  const to = UNIT_MM[String(toUnit || '').toLowerCase()] || 1;
  return round3((value * from) / to);
}

/**
 * Lit des dimensions cibles simples dans la demande : « 20 x 30 x 40 mm »
 * ou « cube de 20 mm ». Les valeurs sont converties dans l'unité Sculta.
 */
function parseTargetDimensions(text, unit = 'mm') {
  const targetUnit = cleanUnit(unit);
  const source = typeof text === 'string' ? text.slice(0, 8000) : '';
  if (!source.trim()) return null;
  const triple = /(\d+(?:[.,]\d+)?)\s*(mm|cm|m|um|in|ft)?\s*(?:[x×*]|\bpar\b)\s*(\d+(?:[.,]\d+)?)\s*(mm|cm|m|um|in|ft)?\s*(?:[x×*]|\bpar\b)\s*(\d+(?:[.,]\d+)?)\s*(mm|cm|m|um|in|ft)?/i.exec(source);
  if (triple) {
    const nums = [parseDecimal(triple[1]), parseDecimal(triple[3]), parseDecimal(triple[5])];
    if (nums.every((value) => value !== null)) {
      const units = [triple[2], triple[4], triple[6]].map((value) => (value ? value.toLowerCase() : ''));
      const fallback = units.filter(Boolean).at(-1) || targetUnit;
      const converted = nums.map((value, index) => convertLength(value, units[index] || fallback, targetUnit));
      if (converted.every((value) => Number.isFinite(value) && value > 0)) return converted.map(round3);
    }
  }
  const cube = /\bcube\s+(?:de\s+)?(\d+(?:[.,]\d+)?)\s*(mm|cm|m|um|in|ft)?/i.exec(source);
  if (cube) {
    const value = parseDecimal(cube[1]);
    if (value !== null) {
      const converted = convertLength(value, cube[2] || targetUnit, targetUnit);
      if (Number.isFinite(converted) && converted > 0) return [converted, converted, converted].map(round3);
    }
  }
  return null;
}

function validDimensions(value) {
  return Array.isArray(value) && value.length === 3 && value.every((item) => Number.isFinite(Number(item)));
}

function partDimensions(part) {
  if (!part || typeof part !== 'object') return null;
  let dims = null;
  if (validDimensions(part.size)) {
    dims = part.size.map(Number);
  } else if (validDimensions(part.bbox_min) && validDimensions(part.bbox_max)) {
    dims = [0, 1, 2].map((index) => Number(part.bbox_max[index]) - Number(part.bbox_min[index]));
  }
  if (!dims || dims.some((value) => !Number.isFinite(value) || value <= 0)) return null;
  return dims.map(round3);
}

function overallDimensions(parts, rawParts) {
  if (rawParts.length > 0 && rawParts.every((part) => validDimensions(part.bbox_min) && validDimensions(part.bbox_max))) {
    const min = [0, 1, 2].map((axis) => Math.min(...rawParts.map((part) => Number(part.bbox_min[axis]))));
    const max = [0, 1, 2].map((axis) => Math.max(...rawParts.map((part) => Number(part.bbox_max[axis]))));
    const dims = [0, 1, 2].map((axis) => max[axis] - min[axis]);
    if (dims.every((value) => Number.isFinite(value) && value > 0)) return dims.map(round3);
  }
  if (parts.length === 1) return parts[0].dimensions;
  return null;
}

function normalizedTarget(targetDimensions) {
  if (!validDimensions(targetDimensions)) return null;
  const dims = targetDimensions.map(Number);
  if (dims.some((value) => !Number.isFinite(value) || value <= 0)) return null;
  return dims.map(round3);
}

/** Mesure géométrique détaillée : étanchéité, dimensions, défauts et score 0..1. */
function geometricMetrics(observation, options = {}) {
  const unit = cleanUnit(options.unit || observation?.unit || 'mm');
  const targetDimensions = normalizedTarget(options.targetDimensions);
  const rawSource = observation && observation.parts && typeof observation.parts === 'object' && !Array.isArray(observation.parts)
    ? observation.parts
    : {};
  const entries = Object.entries(rawSource);
  const warnings = Array.isArray(observation?.warnings) ? observation.warnings.map(String).slice(0, 20) : [];
  if (!observation || observation.ok === false || entries.length === 0) {
    const defects = [];
    if (observation && observation.ok === false) defects.push('Évaluation Sculta en échec.');
    defects.push('Aucune pièce mesurable dans le résultat Sculta.');
    return {
      scriptFound: true,
      evaluated: observation?.ok !== false,
      unit,
      watertight: false,
      dimensions: null,
      dimensionsByPart: [],
      parts: [],
      defects,
      warnings,
      error: String(observation?.error || ''),
      targetDimensions,
      dimensionError: targetDimensions ? 1 : null,
      score: observation?.ok === false ? 0.02 : 0.08,
    };
  }

  const parts = [];
  const defects = [];
  const rawParts = [];
  let allWatertight = true;
  let allClosed = true;
  let allClean = true;
  let allDims = true;
  for (const [name, raw] of entries) {
    const part = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
    rawParts.push(part);
    const partDefects = [];
    const watertight = part.watertight === true;
    const boundary = Math.max(0, Number(part.boundary_edges) || 0);
    const nonManifold = Math.max(0, Number(part.non_manifold_edges) || 0);
    const degenerate = Math.max(0, Number(part.degenerate_faces) || 0);
    const nanVerts = Math.max(0, Number(part.nan_verts) || 0);
    const winding = part.consistent_winding !== false;
    const dimensions = partDimensions(part);
    const volume = Number(part.volume);
    const volumeValue = Number.isFinite(volume) ? round3(volume) : null;
    if (!watertight) partDefects.push(`Pièce ${name} : maillage non étanche`);
    if (boundary > 0) partDefects.push(`Pièce ${name} : ${boundary} arête(s) de bord ouvertes`);
    if (nonManifold > 0) partDefects.push(`Pièce ${name} : ${nonManifold} arête(s) non-manifold`);
    if (!winding) partDefects.push(`Pièce ${name} : orientation des faces incohérente`);
    if (degenerate > 0) partDefects.push(`Pièce ${name} : ${degenerate} face(s) dégénérée(s)`);
    if (nanVerts > 0) partDefects.push(`Pièce ${name} : ${nanVerts} sommet(s) invalide(s)`);
    if (!dimensions) partDefects.push(`Pièce ${name} : dimensions invalides ou non mesurables`);
    if (volumeValue !== null && volumeValue <= 0) partDefects.push(`Pièce ${name} : volume nul ou négatif`);
    defects.push(...partDefects);
    parts.push({ name, watertight, dimensions, volume: volumeValue, defects: partDefects });
    if (!watertight) allWatertight = false;
    if (boundary > 0 || nonManifold > 0) allClosed = false;
    if (!winding || degenerate > 0 || nanVerts > 0) allClean = false;
    if (!dimensions) allDims = false;
  }

  const dimensions = overallDimensions(parts, rawParts);
  if (!dimensions) allDims = false;
  const dimensionsByPart = parts.map((part) => ({ name: part.name, dimensions: part.dimensions }));
  let dimensionError = null;
  if (targetDimensions) {
    if (dimensions) {
      const relative = dimensions.map((value, index) =>
        Math.abs(value - targetDimensions[index]) / Math.max(targetDimensions[index], 1e-9),
      );
      dimensionError = round3(relative.reduce((sum, value) => sum + value, 0) / 3);
    } else {
      dimensionError = 1;
    }
  }

  let score = 0.24;
  if (allWatertight) score += 0.3;
  if (allClosed) score += 0.2;
  if (allClean) score += 0.08;
  if (allDims) score += 0.1;
  if (warnings.length === 0) score += 0.04;
  if (allWatertight && allClosed) score += 0.02;
  if (targetDimensions) score -= Math.min(0.32, (dimensionError ?? 1) * 0.32);
  return {
    scriptFound: true,
    evaluated: true,
    unit,
    watertight: allWatertight,
    dimensions,
    dimensionsByPart,
    parts,
    defects,
    warnings,
    error: '',
    targetDimensions,
    dimensionError,
    score: Math.round(clamp(score, 0.02, 0.98) * 100) / 100,
  };
}

/** Mesure d'échec : aucun script, script invalide ou évaluation impossible. */
function geometricFailure(reason, options = {}) {
  const unit = cleanUnit(options.unit || 'mm');
  const targetDimensions = normalizedTarget(options.targetDimensions);
  const score = Number.isFinite(Number(options.score)) ? Number(options.score) : 0.02;
  return {
    scriptFound: options.scriptFound === true,
    evaluated: false,
    unit,
    watertight: false,
    dimensions: null,
    dimensionsByPart: [],
    parts: [],
    defects: String(reason || '').trim() ? [String(reason).trim().slice(0, 600)] : [],
    warnings: [],
    error: String(options.error || '').slice(0, 600),
    targetDimensions,
    dimensionError: targetDimensions ? 1 : null,
    score: Math.round(clamp(score, 0.02, 0.98) * 100) / 100,
  };
}

/** Note géométrique déterministe (0..1) calculée depuis les invariants Sculta. */
function geometricScore(observation, options = {}) {
  return geometricMetrics(observation, options).score;
}

module.exports = {
  heuristicScores,
  parseJudge,
  judgePrompt,
  extractJson,
  extractScultaScript,
  geometricScore,
  geometricMetrics,
  geometricFailure,
  parseTargetDimensions,
};
