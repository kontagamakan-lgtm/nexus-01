/**
 * Politique HITL déclarative : règles allow / deny / redirect par outil.
 * Refus par défaut (comportement existant : demande de confirmation).
 * Les règles peuvent être gérées par l’utilisateur et par l’auto-évolution.
 */
const path = require('node:path');
const crypto = require('node:crypto');
const { ValidationError } = require('./errors.cjs');
const { redactText } = require('./security.cjs');
const artifacts = require('./artifacts.cjs');
const audit = require('./audit.cjs');
const capabilities = require('./capabilities.cjs');

const MAX_RULES = 50;
const DECISIONS = ['allow', 'deny', 'redirect'];
const TOOL_RE = /^[a-z0-9_*?]{2,60}$/;

function fileOf(dataDir) {
  return path.join(path.resolve(dataDir), 'hitl-policy.json');
}

function emptyStore() {
  return { version: 1, rules: [] };
}

function load(dataDir) {
  try {
    const parsed = JSON.parse(artifacts.readText(fileOf(dataDir)));
    return {
      version: 1,
      rules: (Array.isArray(parsed.rules) ? parsed.rules : []).filter((row) => row && typeof row === 'object' && row.id),
    };
  } catch {
    return emptyStore();
  }
}

function save(dataDir, store) {
  store.rules = store.rules.slice(-MAX_RULES);
  artifacts.writeText(fileOf(dataDir), JSON.stringify({ version: 1, rules: store.rules }, null, 2));
}

function cleanText(value, max = 200) {
  return redactText(String(value ?? '').replace(/\s+/g, ' ').trim()).slice(0, max);
}

function patternRegex(pattern) {
  const escaped = String(pattern).replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*').replace(/\?/g, '.');
  return new RegExp(`^${escaped}$`);
}

function matches(pattern, tool) {
  const value = String(pattern || '');
  if (!value) return false;
  return value === '*' || patternRegex(value).test(String(tool || ''));
}

function validateRule(input = {}, existingId = '') {
  const tool = String(input.tool || '').trim().toLowerCase();
  if (!TOOL_RE.test(tool)) throw new ValidationError('Motif d’outil invalide (lettres, chiffres, _ , * ou ?).');
  const decision = String(input.decision || '').trim().toLowerCase();
  if (!DECISIONS.includes(decision)) throw new ValidationError('Décision HITL invalide (allow, deny ou redirect).');
  const reason = cleanText(input.reason || '', 200);
  let redirectTool = '';
  if (decision === 'redirect') {
    redirectTool = String(input.redirectTool || '').trim().toLowerCase();
    if (!TOOL_RE.test(redirectTool) || redirectTool.includes('*') || redirectTool.includes('?')) {
      throw new ValidationError('Outil de redirection invalide.');
    }
    if (matches(tool, redirectTool)) throw new ValidationError('La redirection doit viser un autre outil.');
    let caps;
    try {
      caps = capabilities.capabilitiesFor(redirectTool);
    } catch {
      throw new ValidationError('Outil de redirection inconnu.');
    }
    if (caps.effect !== 'read' || caps.dangerous || caps.sensitive) {
      throw new ValidationError('La redirection doit viser un outil de lecture seule, non dangereux et non sensible.');
    }
  }
  const enabled = input.enabled !== false;
  return {
    id: existingId || `hitl-${crypto.randomBytes(4).toString('hex')}`,
    tool,
    decision,
    reason,
    redirectTool,
    enabled,
    createdAt: input.createdAt || new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };
}

function list(dataDir) {
  return load(dataDir).rules;
}

function saveRule(dataDir, input = {}) {
  const store = load(dataDir);
  const id = String(input.id || '').trim();
  const existing = id ? store.rules.find((row) => row.id === id) : null;
  if (!existing && store.rules.length >= MAX_RULES) throw new ValidationError(`Limite de ${MAX_RULES} règles HITL atteinte.`);
  const rule = validateRule(input, existing?.id || '');
  if (existing) {
    rule.createdAt = existing.createdAt;
    store.rules = store.rules.map((row) => (row.id === existing.id ? rule : row));
  } else {
    store.rules.push(rule);
  }
  save(dataDir, store);
  audit.logEvent(dataDir, 'hitl_rule_saved', { id: rule.id, tool: rule.tool, decision: rule.decision, redirectTool: rule.redirectTool });
  return rule;
}

function removeRule(dataDir, id) {
  const store = load(dataDir);
  const before = store.rules.length;
  store.rules = store.rules.filter((row) => row.id !== id);
  if (store.rules.length === before) throw new ValidationError('Règle HITL introuvable.');
  save(dataDir, store);
  audit.logEvent(dataDir, 'hitl_rule_removed', { id: String(id || '') });
  return { ok: true, id: String(id || '') };
}

/** Valide une liste complète de règles, sans écriture. */
function normalizeRules(input) {
  const rows = Array.isArray(input)
    ? input
    : input && typeof input === 'object' && Array.isArray(input.rules)
      ? input.rules
      : null;
  if (!rows) throw new ValidationError('Règles HITL invalides : liste attendue.');
  if (rows.length > MAX_RULES) throw new ValidationError(`Limite de ${MAX_RULES} règles HITL atteinte.`);
  const seen = new Set();
  return rows.map((raw) => {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
      throw new ValidationError('Règle HITL invalide.');
    }
    const wanted = String(raw.id || '').trim();
    const existingId = /^[a-zA-Z0-9_-]{1,80}$/.test(wanted) && !seen.has(wanted) ? wanted : '';
    const rule = validateRule(raw, existingId);
    seen.add(rule.id);
    if (typeof raw.createdAt === 'string' && raw.createdAt) rule.createdAt = raw.createdAt;
    return rule;
  });
}

/** Remplace toute la politique HITL (auto-évolution ou usage interne). */
function replaceRules(dataDir, input) {
  const rules = normalizeRules(input);
  save(dataDir, { version: 1, rules });
  audit.logEvent(dataDir, 'hitl_policy_replaced', { count: rules.length });
  return rules;
}

/** Renvoie la première règle active qui correspond à l’outil. */
function evaluate(dataDir, { tool = '' } = {}) {
  const store = load(dataDir);
  for (const rule of store.rules) {
    if (!rule.enabled || !matches(rule.tool, tool)) continue;
    if (rule.decision === 'redirect') {
      let target = null;
      try {
        target = capabilities.capabilitiesFor(rule.redirectTool);
      } catch {
        target = null;
      }
      if (!target || target.effect !== 'read' || target.dangerous || target.sensitive) continue;
      return {
        decision: 'redirect',
        ruleId: rule.id,
        reason: rule.reason || `Action redirigée vers ${rule.redirectTool}.`,
        redirectTool: rule.redirectTool,
      };
    }
    return {
      decision: rule.decision,
      ruleId: rule.id,
      reason: rule.reason || (rule.decision === 'deny' ? 'Refusée par la politique HITL.' : 'Autorisée par la politique HITL.'),
      redirectTool: '',
    };
  }
  return { decision: 'ask', ruleId: '', reason: '', redirectTool: '' };
}

function status(dataDir) {
  const rules = list(dataDir);
  return { enabled: true, count: rules.length, rules };
}

module.exports = {
  MAX_RULES,
  DECISIONS,
  fileOf,
  load,
  save,
  list,
  saveRule,
  validateRule,
  removeRule,
  normalizeRules,
  replaceRules,
  matches,
  evaluate,
  status,
};
