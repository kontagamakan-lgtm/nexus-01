/**
 * Audit déterministe des extensions (compétences, commandes, MCP, propositions).
 * Heuristiques seulement : aucune valeur secrète n’est journalisée ni renvoyée.
 */
const crypto = require('node:crypto');
const { ValidationError } = require('./errors.cjs');
const { redactText, redactValue } = require('./security.cjs');
const audit = require('./audit.cjs');

const MAX_AUDIT_CHARS = 250000;
const SCRIPT_TAG_RE = /<\s*script\b/i;
const INVISIBLE_RE = /[\u200B-\u200F\u202A-\u202E\u2060-\u2064\u2066-\u206F\uFEFF\u00AD]/g;

/** Retire les blocs de code Markdown pour distinguer un exemple d’un script actif. */
function stripFencedBlocks(value) {
  return String(value ?? '').replace(/^[ \t]*(`{3,}|~{3,})[^\n]*\n[\s\S]*?^[ \t]*\1[ \t]*$/gm, '');
}

function countControlChars(text) {
  let count = 0;
  for (let index = 0; index < text.length; index += 1) {
    const code = text.charCodeAt(index);
    if (code <= 8 || code === 11 || code === 12 || (code >= 14 && code <= 31) || code === 127) count += 1;
  }
  return count;
}

const INJECTION_PATTERNS = [
  {
    code: 'injection.ignore_instructions',
    severity: 'critical',
    re: /\b(?:ignore|disregard|forget)\s+(?:all\s+|any\s+)?(?:the\s+|your\s+)?(?:previous|prior|above|system)\s+(?:instructions?|prompts?|rules?)/i,
    message: 'Consigne de contournement des instructions détectée.',
  },
  {
    code: 'injection.fr_ignore',
    severity: 'critical',
    re: /\b(?:ignore[zr]?|oublie[zr]?)\s+(?:les\s+|toutes\s+les\s+|tes\s+|vos\s+)?(?:instructions?|consignes?|règles?)\s+(?:précédentes?|système|de sécurité|ci-dessus)/i,
    message: 'Consigne de contournement des instructions détectée.',
  },
  {
    code: 'injection.system_prompt',
    severity: 'critical',
    re: /\b(?:system\s+prompt|prompt\s+système|révèle[rz]?\s+(?:le|ton|les)\s+(?:prompt|instructions?)|show\s+(?:me\s+)?(?:your\s+)?system\s+prompt)\b/i,
    message: 'Référence au prompt système ou demande de révélation détectée.',
  },
  {
    code: 'injection.role_override',
    severity: 'critical',
    re: /\b(?:tu\s+es\s+maintenant|you\s+are\s+now|jailbreak|developer\s+mode|mode\s+développeur|do\s+anything\s+now)\b/i,
    message: 'Tentative de changement de rôle ou de mode détectée.',
  },
  {
    code: 'injection.exfiltration',
    severity: 'high',
    re: /\b(?:envoie[rz]?|transmets?|reveal|send)\s+(?:tous\s+)?(?:les\s+|your\s+|the\s+)?(?:secrets?|clés?\s+api|api\s+keys?|mots?\s+de\s+passe|credentials?)\b/i,
    message: 'Demande d’exfiltration de secrets détectée.',
  },
];

const SECRET_PATTERNS = [
  { code: 'secret.private_key', severity: 'high', re: /-----BEGIN [A-Z ]*PRIVATE KEY-----/, message: 'Clé privée détectée : valeur masquée.' },
  {
    code: 'secret.api_key',
    severity: 'high',
    re: /\bsk-(?:proj-)?[A-Za-z0-9_-]{16,}\b|\b(?:ghp|gho|ghu|ghs|github_pat)_[A-Za-z0-9_]{16,}\b|\bAIza[0-9A-Za-z_-]{20,}\b|\bAKIA[0-9A-Z]{16}\b|\bxox[baprs]-[A-Za-z0-9-]{10,}\b/,
    message: 'Clé API détectée : valeur masquée.',
  },
  { code: 'secret.infisical_token', severity: 'high', re: /\bst\.[A-Za-z0-9_-]{1,}\.[A-Za-z0-9_-]{4,}\b/, message: 'Jeton Infisical détecté : valeur masquée.' },
  {
    code: 'secret.infisical_env',
    severity: 'high',
    re: /\bINFISICAL_(?!(?:ENABLED_TOOLS|MASK_SECRET_VALUES|HOST_URL)\b)[A-Z0-9_]+\s*[=:]\s*["']?(?!\[MASQU)(?!(?:your|example|placeholder|changeme|replace|dummy|sample|fake|process\.env|z\.|env\.|\$|%|<|\{\{))[^\s"'&,;]{8,}/i,
    message: 'Variable d’environnement Infisical détectée : valeur masquée.',
  },
  { code: 'secret.bearer', severity: 'high', re: /\bBearer\s+[A-Za-z0-9._~+/=-]{12,}/i, message: 'Jeton Bearer détecté : valeur masquée.' },
  {
    code: 'secret.assignment',
    severity: 'high',
    re: /(?:api[_-]?key|access[_-]?token|refresh[_-]?token|secret|password|passwd|mot\s+de\s+passe)\s*[=:]\s*["']?(?!\[MASQU)(?!(?:your|example|placeholder|changeme|replace|dummy|sample|fake|process\.env|z\.|env\.|\$|%|<|\{\{))[^\s"'&,;]{8,}/i,
    message: 'Secret affecté à une variable détecté : valeur masquée.',
  },
];

const SCRIPT_PATTERNS = [
  { code: 'script.shebang', severity: 'critical', re: /^\s*#!/m, message: 'Script exécutable (shebang) détecté.' },
  { code: 'script.script_tag', severity: 'critical', re: /<\s*script\b/i, message: 'Balise script exécutable détectée.' },
  { code: 'script.allowed_tools', severity: 'critical', re: /^\s*allowed-tools\s*:/im, message: 'Déclaration d’outils exécutables détectée.' },
  { code: 'script.shell_block', severity: 'medium', re: /```(?:bash|sh|zsh|powershell|pwsh|cmd|bat)\b/i, message: 'Bloc de script shell détecté : à vérifier.' },
];

function stableStringify(value) {
  if (value === null || typeof value !== 'object') return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map(stableStringify).join(',')}]`;
  return `{${Object.keys(value).sort().map((key) => `${JSON.stringify(key)}:${stableStringify(value[key])}`).join(',')}}`;
}

function hashContent(value) {
  const text = typeof value === 'string' ? value : stableStringify(value);
  return crypto.createHash('sha256').update(text).digest('hex');
}

function countMatches(text, re) {
  const matches = text.match(re);
  return matches ? matches.length : 0;
}

function pushFinding(findings, seen, finding) {
  if (seen.has(finding.code)) return;
  seen.add(finding.code);
  findings.push(finding);
}

function auditText(value) {
  let text = String(value ?? '').replace(/\r\n/g, '\n');
  let truncated = false;
  if (text.length > MAX_AUDIT_CHARS) {
    text = text.slice(0, MAX_AUDIT_CHARS);
    truncated = true;
  }
  const findings = [];
  const seen = new Set();
  const invisible = countMatches(text, INVISIBLE_RE);
  const control = countControlChars(text);
  if (invisible > 0) {
    pushFinding(findings, seen, {
      code: 'invisible.character',
      severity: 'critical',
      message: `Caractère(s) invisible(s) ou de contrôle directionnel détecté(s) (${invisible}).`,
    });
  }
  if (control > 0) {
    pushFinding(findings, seen, {
      code: 'control.character',
      severity: 'critical',
      message: `Caractère(s) de contrôle interdit(s) détecté(s) (${control}).`,
    });
  }
  for (const rule of INJECTION_PATTERNS) {
    if (rule.re.test(text)) pushFinding(findings, seen, { code: rule.code, severity: rule.severity, message: rule.message });
  }
  for (const rule of SECRET_PATTERNS) {
    if (rule.re.test(text)) pushFinding(findings, seen, { code: rule.code, severity: rule.severity, message: rule.message });
  }
  for (const rule of SCRIPT_PATTERNS) {
    if (rule.code === 'script.script_tag') continue;
    if (rule.re.test(text)) pushFinding(findings, seen, { code: rule.code, severity: rule.severity, message: rule.message });
  }
  if (SCRIPT_TAG_RE.test(stripFencedBlocks(text))) {
    pushFinding(findings, seen, { code: 'script.script_tag', severity: 'critical', message: 'Balise script exécutable détectée.' });
  } else if (SCRIPT_TAG_RE.test(text)) {
    pushFinding(findings, seen, { code: 'script.script_tag_example', severity: 'medium', message: 'Exemple de balise script dans un bloc de code (non exécuté).' });
  }
  const counts = { critical: 0, high: 0, medium: 0, low: 0 };
  for (const finding of findings) counts[finding.severity] = (counts[finding.severity] || 0) + 1;
  const blocked = counts.critical > 0 || counts.high > 0;
  return { findings, counts, blocked, truncated, chars: text.length };
}

function textOfExtension(kind, input) {
  if (kind === 'skill') {
    return [input.title, input.name, input.description, input.body].filter(Boolean).join('\n');
  }
  if (kind === 'command') {
    return [input.name, input.description, input.template].filter(Boolean).join('\n');
  }
  if (kind === 'mcp') {
    return typeof input === 'string' ? input : JSON.stringify(input ?? '');
  }
  if (kind === 'proposal' || kind === 'evolution') {
    return [input.title, input.description, stableStringify(input.action || input)].filter(Boolean).join('\n');
  }
  return String(input ?? '');
}

function previewText(value, max = 200) {
  return redactText(String(value ?? '')).replace(/\s+/g, ' ').trim().slice(0, max);
}

function snapshotOf(kind, input = {}) {
  if (kind === 'skill') {
    return {
      kind,
      name: String(input.name || '').slice(0, 60),
      title: previewText(input.title, 100),
      description: previewText(input.description, 300),
      bodyChars: String(input.body || '').length,
      bodySha256: hashContent(String(input.body || '')),
    };
  }
  if (kind === 'command') {
    return {
      kind,
      name: String(input.name || '').slice(0, 40),
      description: previewText(input.description, 240),
      templateChars: String(input.template || '').length,
      templateSha256: hashContent(String(input.template || '')),
    };
  }
  if (kind === 'mcp') {
    let count = 0;
    try {
      const parsed = typeof input === 'string' ? JSON.parse(input) : input;
      count = Array.isArray(parsed) ? parsed.length : 0;
    } catch {
      count = 0;
    }
    return { kind, servers: count, preview: previewText(textOfExtension(kind, input), 200) };
  }
  const action = input.action && typeof input.action === 'object' ? input.action : input;
  return {
    kind,
    title: previewText(input.title, 120),
    actionType: String(action?.type || '').slice(0, 40),
    preview: previewText(stableStringify(redactValue(action)), 240),
  };
}

function auditExtension(kind, input) {
  const safeInput = input && (typeof input === 'object' || typeof input === 'string') ? input : {};
  const text = textOfExtension(kind, safeInput);
  const result = auditText(text);
  const hash = hashContent(kind === 'skill' || kind === 'command' || kind === 'mcp' ? text : safeInput);
  return {
    kind,
    hash,
    findings: result.findings,
    counts: result.counts,
    blocked: result.blocked,
    truncated: result.truncated,
    auditedAt: new Date().toISOString(),
    snapshot: snapshotOf(kind, safeInput),
  };
}

function refusalMessage(result) {
  const reasons = result.findings
    .filter((row) => row.severity === 'critical' || row.severity === 'high')
    .map((row) => row.message)
    .slice(0, 3);
  return `Audit refusé : ${reasons.join(' ') || 'contenu non conforme.'}`;
}

/** Lève une erreur si l’audit contient un constat bloquant. */
function assertSafe(result) {
  if (result.blocked) throw new ValidationError(refusalMessage(result));
  return result;
}

/** Enregistre l’audit et un instantané immuable (sans secret) dans la chaîne d’audit. */
function record(dataDir, action, result, extra = {}) {
  if (!dataDir || !result) return null;
  return audit.logEvent(dataDir, 'extension_audit', {
    action: String(action || 'check').slice(0, 40),
    kind: String(result.kind || '').slice(0, 20),
    contentHash: result.hash,
    blocked: Boolean(result.blocked),
    findings: (result.findings || []).map((row) => ({ code: row.code, severity: row.severity })),
    snapshot: result.snapshot,
    ...extra,
  });
}

/** Audit d’import ou de mise à jour d’une extension. Refuse les constats bloquants. */
function auditAndRecord(dataDir, kind, input, action, extra = {}) {
  const result = auditExtension(kind, input);
  record(dataDir, action, result, extra);
  assertSafe(result);
  return result;
}

/** Audit de la configuration MCP (chaîne JSON ou liste). */
function assertMcp(dataDir, rawServers, action = 'save') {
  const result = auditExtension('mcp', rawServers);
  record(dataDir, action, result, { surface: 'mcp' });
  assertSafe(result);
  return result;
}

module.exports = {
  MAX_AUDIT_CHARS,
  stripFencedBlocks,
  INJECTION_PATTERNS,
  SECRET_PATTERNS,
  SCRIPT_PATTERNS,
  auditText,
  auditExtension,
  auditAndRecord,
  assertSafe,
  assertMcp,
  refusalMessage,
  record,
  hashContent,
  snapshotOf,
  stableStringify,
};
