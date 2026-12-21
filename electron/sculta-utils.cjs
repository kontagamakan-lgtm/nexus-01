const { ValidationError } = require('./errors.cjs');

const UNITS = ['m', 'cm', 'mm', 'um', 'in', 'ft'];
const FORMATS = ['glb', 'step', 'stl', '3mf', 'obj', 'svg', 'png'];
const PRINT_FORMATS = ['3mf', 'step', 'stl', 'obj', 'glb'];

function cleanUnit(value, fallback = 'mm') {
  const unit = String(value || '').trim().toLowerCase();
  return UNITS.includes(unit) ? unit : fallback;
}

function cleanFormat(value) {
  const format = String(value || '').trim().toLowerCase();
  if (!FORMATS.includes(format)) {
    throw new ValidationError('Format Sculta invalide (glb, step, stl, 3mf, obj, svg ou png).');
  }
  return format;
}

function cleanPrintId(value, label = 'Profil d’impression 3D') {
  const clean = String(value || '').trim();
  if (!clean) return '';
  if (!/^[a-zA-Z0-9_.-]{1,60}$/.test(clean)) {
    throw new ValidationError(`${label} invalide.`);
  }
  return clean;
}

function cleanPrintFormat(value) {
  const format = String(value || '').trim().toLowerCase();
  if (!PRINT_FORMATS.includes(format)) {
    throw new ValidationError('Format d’impression 3D invalide (3mf, step, stl, obj ou glb).');
  }
  return format;
}

function cleanPrintModifiers(value) {
  if (value === undefined || value === null || value === '') return [];
  if (!Array.isArray(value)) throw new ValidationError('Liste de pièces modificateurs invalide.');
  const names = [];
  for (const raw of value.slice(0, 20)) {
    const name = String(raw || '').trim();
    if (!name) continue;
    if (!/^[A-Za-z_][A-Za-z0-9_.-]{0,60}$/.test(name)) {
      throw new ValidationError('Nom de pièce modificateur invalide.');
    }
    if (!names.includes(name)) names.push(name);
  }
  return names;
}

/** Lit les appels mat("id", color=(r,g,b)) d'un script Sculta pour le 3MF multi-couleur. */
function extractPrintMaterials(code) {
  const source = String(code || '');
  const materials = [];
  const seen = new Set();
  const call = /\bmat\s*\(\s*["']([^"']+)["']\s*((?:[^()]|\([^()]*\))*)\)/g;
  let match;
  while ((match = call.exec(source)) !== null) {
    const id = match[1].trim().slice(0, 60);
    if (!id || seen.has(id)) continue;
    seen.add(id);
    const args = match[2] || '';
    const colorMatch = /color\s*=\s*\(\s*([0-9]*\.?[0-9]+)\s*,\s*([0-9]*\.?[0-9]+)\s*,\s*([0-9]*\.?[0-9]+)\s*\)/i.exec(args);
    let color = null;
    if (colorMatch) {
      const rgb = [1, 2, 3].map((index) => Math.max(0, Math.min(1, Number(colorMatch[index]))));
      if (rgb.every(Number.isFinite)) {
        color = `#${rgb.map((value) => Math.round(value * 255).toString(16).padStart(2, '0')).join('').toUpperCase()}`;
      }
    }
    materials.push({ id, color });
  }
  return materials;
}

function compactPrintReport(value, depth = 0) {
  if (value === null || value === undefined) return value;
  if (typeof value === 'string') return value.length > 1500 ? `${value.slice(0, 1500)}…` : value;
  if (typeof value === 'number' || typeof value === 'boolean') return value;
  if (depth >= 4) return '[tronqué]';
  if (Array.isArray(value)) return value.slice(0, 40).map((item) => compactPrintReport(item, depth + 1));
  if (typeof value === 'object') {
    const out = {};
    for (const key of Object.keys(value).slice(0, 60)) {
      out[key] = compactPrintReport(value[key], depth + 1);
    }
    return out;
  }
  return String(value).slice(0, 200);
}

function parseJsonOutput(text) {
  const raw = String(text || '').trim();
  if (!raw) return null;
  try {
    return JSON.parse(raw);
  } catch {
    // Le CLI peut précéder le JSON d'une ligne de progression.
  }
  for (const opener of ['{', '[']) {
    const start = raw.indexOf(opener);
    if (start < 0) continue;
    const closer = opener === '{' ? '}' : ']';
    const end = raw.lastIndexOf(closer);
    if (end <= start) continue;
    try {
      return JSON.parse(raw.slice(start, end + 1));
    } catch {
      // On essaie l'autre délimiteur.
    }
  }
  return null;
}

module.exports = {
  UNITS,
  FORMATS,
  PRINT_FORMATS,
  cleanUnit,
  cleanFormat,
  cleanPrintId,
  cleanPrintFormat,
  cleanPrintModifiers,
  extractPrintMaterials,
  compactPrintReport,
  parseJsonOutput,
};
