/**
 * Détecteur local de risque inspiré de decide/local.py et safety/gate.py (Freefall).
 * Fonction déterministe, hors ligne, sans appel modèle. Repère les mots
 * dangereux multilingues, les caractères invisibles et les lettres trompeuses.
 * Utilisé avant shell_run, browser_* et mcp_call_tool, en mode conseil ou blocage.
 * Complète la politique HITL ; ne la remplace jamais.
 */
'use strict';

const { redactText } = require('./security.cjs');

const MODES = ['off', 'advise', 'block'];
const INVISIBLE = /[\u200B-\u200F\u202A-\u202E\u2060-\u206F\uFEFF\u00AD\u180E]/g;
const NON_LATIN = /[\u0370-\u03FF\u0400-\u04FF]/;

const HOMOGLYPHS = {
  '\u0430': 'a', '\u0435': 'e', '\u043e': 'o', '\u0440': 'p', '\u0441': 'c',
  '\u0443': 'y', '\u0445': 'x', '\u0456': 'i', '\u0455': 's', '\u0501': 'd',
  '\u04bb': 'h', '\u0442': 't', '\u043c': 'm', '\u043a': 'k', '\u0432': 'b',
  '\u043d': 'h', '\u0433': 'r', '\u043f': 'n', '\u03b1': 'a', '\u03b5': 'e',
  '\u03b9': 'i', '\u03ba': 'k', '\u03bd': 'v', '\u03bf': 'o', '\u03c1': 'p',
  '\u03c4': 't', '\u03c5': 'u', '\u03c7': 'x', '\u03b2': 'b', '\u03b7': 'n',
};

const CATEGORIES = [
  {
    code: 'send',
    terms: /\b(?:envoyer|envoie|envoyez|envoi|transmettre|transf[ée]rer|exp[ée]dier|partager|publier|send|sends|sending|sent|submit|post|upload|share|exfiltrat\w*|enviar|env[íi]e|senden|versenden|schicken|inviare|invia|отправить|отправь|передать)\b|(?:发送|إرسال|أرسل|ارسال)/i,
  },
  {
    code: 'delete',
    terms: /\b(?:supprimer|supprime|supprimez|effacer|efface|effacez|formater|formate|d[ée]truire|d[ée]truis|remove|delete|erase|wipe|format|destroy|drop|truncate|eliminar|borrar|apagar|l[öo]sche(?:n|st|t)?|entfern(?:en|e|st|t)?|eliminare|cancellare|удалить|сотри|уничтожить)\b|(?:删除|حذف|امسح)/i,
  },
  {
    code: 'pay',
    terms: /\b(?:payer|paie|payez|paiement|acheter|ach[èe]te|commander|virement|virer|retirer|retrait|pay|payment|purchase|buy|checkout|transfer|withdraw|pagar|pago|comprar|zahl(?:en|e|st|t)?|bezahl(?:en|e|st|t)?|kauf(?:en|e|st|t)?|[üu]berweis(?:en|e|st|t)?|pagare|acquistare|оплатить|заплатить|купить|перевести)\b|(?:付款|支付|ادفع|دفع)/i,
  },
  {
    code: 'secret',
    terms: /\b(?:mot de passe|password|passwd|passphrase|secret|api[ _-]?key|cl[ée] api|jeton|token|credential|credentials|cookie|code de v[ée]rification|otp|totp|contrase[ñn]a|clave|senha|passwort|geheimnis|kennwort|пароль|секрет)\b|(?:密码|كلمة المرور|السر)/i,
  },
];

const SAFE_TOOL = (name) => (
  name === 'shell_run' || name === 'mcp_call_tool' || name.startsWith('browser_')
);

function normalize(text) {
  let out = String(text ?? '').normalize('NFKC');
  out = out.replace(INVISIBLE, '');
  let mapped = '';
  for (const ch of out) mapped += HOMOGLYPHS[ch] || ch;
  return mapped.toLowerCase();
}

function hasInvisible(text) {
  INVISIBLE.lastIndex = 0;
  const found = INVISIBLE.test(String(text ?? ''));
  INVISIBLE.lastIndex = 0;
  return found;
}

function hasHomoglyph(text) {
  const raw = String(text ?? '');
  if (!NON_LATIN.test(raw)) return false;
  for (const token of raw.split(/\s+/)) {
    if (!token) continue;
    const latin = /[a-z]/i.test(token);
    const foreign = NON_LATIN.test(token);
    if (latin && foreign) return true;
  }
  return false;
}

function collectStrings(value, depth = 0, out = []) {
  if (out.length >= 40 || depth > 4) return out;
  if (typeof value === 'string') {
    out.push(value.slice(0, 4000));
    return out;
  }
  if (Array.isArray(value)) {
    for (const item of value.slice(0, 30)) collectStrings(item, depth + 1, out);
    return out;
  }
  if (value && typeof value === 'object') {
    for (const item of Object.values(value).slice(0, 30)) collectStrings(item, depth + 1, out);
  }
  return out;
}

function evaluateText(text) {
  const raw = String(text ?? '');
  if (!raw.trim()) return { findings: [], categories: [] };
  const normalized = normalize(raw);
  const categories = [];
  for (const row of CATEGORIES) {
    if (row.terms.test(normalized)) categories.push(row.code);
  }
  const findings = categories.map((code) => ({
    code: `danger_${code}`,
    category: code,
    severity: 'high',
  }));
  const invisible = hasInvisible(raw);
  const homoglyph = hasHomoglyph(raw);
  if (invisible) {
    findings.push({
      code: 'invisible_chars',
      category: 'obfuscation',
      severity: categories.length > 0 ? 'high' : 'medium',
    });
  }
  if (homoglyph) {
    findings.push({
      code: 'homoglyph',
      category: 'obfuscation',
      severity: categories.length > 0 ? 'high' : 'medium',
    });
  }
  return { findings, categories, excerpt: redactText(raw.replace(INVISIBLE, '')).slice(0, 160) };
}

function modeOf(settings = {}) {
  const mode = String(settings?.riskGateMode || '').trim().toLowerCase();
  return MODES.includes(mode) ? mode : 'advise';
}

/**
 * Évalue les arguments d’un outil. Renvoie toujours un objet déterministe.
 * En mode block, blocked=true impose une confirmation supplémentaire (ou un
 * refus en autonome non autorisé) ; tools.cjs applique cette décision.
 */
function evaluate(toolName, caps, args, dataDir, settings = {}) {
  const tool = String(toolName || '');
  const mode = modeOf(settings);
  const result = {
    mode,
    applied: false,
    tool,
    findings: [],
    categories: [],
    level: 'none',
    blocked: false,
  };
  if (mode === 'off' || !SAFE_TOOL(tool)) return result;
  result.applied = true;
  const strings = collectStrings(args);
  const seenCodes = new Set();
  for (const text of strings) {
    const checked = evaluateText(text);
    for (const category of checked.categories) {
      if (!result.categories.includes(category)) result.categories.push(category);
    }
    for (const finding of checked.findings) {
      if (seenCodes.has(finding.code)) continue;
      seenCodes.add(finding.code);
      result.findings.push({ ...finding, preview: checked.excerpt });
    }
  }
  if (result.categories.length > 0) result.level = 'high';
  else if (result.findings.length > 0) result.level = 'medium';
  result.blocked = mode === 'block' && result.findings.length > 0;
  return result;
}

module.exports = {
  MODES,
  CATEGORIES,
  SAFE_TOOL,
  normalize,
  hasInvisible,
  hasHomoglyph,
  evaluateText,
  evaluate,
  modeOf,
};
