/**
 * Contrat de périmètre unique, fail-closed en mode « enforce ».
 * Mode par défaut « observe » : journalise les écarts sans bloquer.
 * Les limites existantes (dossier autorisé, domaines navigateur, MCP) restent appliquées par les outils.
 */
const path = require('node:path');
const { ValidationError } = require('./errors.cjs');
const artifacts = require('./artifacts.cjs');
const audit = require('./audit.cjs');

const MODES = ['off', 'observe', 'enforce'];
const MAX_DOMAINS = 60;

function fileOf(dataDir) {
  return path.join(path.resolve(dataDir), 'scope-policy.json');
}

function emptyPolicy() {
  return { version: 1, allowedDomains: [], allowedHours: '', note: '' };
}

function load(dataDir) {
  try {
    const parsed = JSON.parse(artifacts.readText(fileOf(dataDir)));
    return {
      version: 1,
      allowedDomains: Array.isArray(parsed.allowedDomains) ? parsed.allowedDomains.filter((row) => typeof row === 'string').slice(0, MAX_DOMAINS) : [],
      allowedHours: typeof parsed.allowedHours === 'string' ? parsed.allowedHours : '',
      note: typeof parsed.note === 'string' ? parsed.note.slice(0, 200) : '',
    };
  } catch {
    return emptyPolicy();
  }
}

function cleanDomain(value) {
  const domain = String(value || '').trim().toLowerCase()
    .replace(/^https?:\/\//, '').replace(/\/.*$/, '').replace(/^\.+/, '').replace(/\.$/, '');
  if (domain === '*') return domain;
  if (!domain || domain.length > 120 || !/^[a-z0-9]([a-z0-9.-]*[a-z0-9])?$/.test(domain) || domain.includes('..')) {
    throw new ValidationError(`Domaine de périmètre invalide : ${String(value).slice(0, 60)}`);
  }
  return domain;
}

function cleanHours(value) {
  const text = String(value || '').trim();
  if (!text) return '';
  const match = text.match(/^([01]\d|2[0-3]):([0-5]\d)\s*-\s*([01]\d|2[0-3]):([0-5]\d)$/);
  if (!match) throw new ValidationError('Fenêtre horaire invalide (format HH:MM-HH:MM).');
  return `${match[1]}:${match[2]}-${match[3]}:${match[4]}`;
}

function normalizePolicy(input = {}, base = emptyPolicy()) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    throw new ValidationError('Contrat de périmètre invalide.');
  }
  const rawDomains = input.allowedDomains !== undefined
    ? (Array.isArray(input.allowedDomains) ? input.allowedDomains : String(input.allowedDomains || '').split(/[\s,;]+/))
    : base.allowedDomains;
  const domains = [];
  for (const raw of rawDomains) {
    const domain = cleanDomain(raw);
    if (!domains.includes(domain)) domains.push(domain);
    if (domains.length >= MAX_DOMAINS) break;
  }
  return {
    version: 1,
    allowedDomains: domains,
    allowedHours: input.allowedHours !== undefined ? cleanHours(input.allowedHours) : base.allowedHours,
    note: input.note !== undefined ? String(input.note || '').replace(/\s+/g, ' ').trim().slice(0, 200) : base.note,
  };
}

function save(dataDir, input = {}) {
  const next = normalizePolicy(input, load(dataDir));
  artifacts.writeText(fileOf(dataDir), JSON.stringify(next, null, 2));
  audit.logEvent(dataDir, 'scope_policy_saved', { domains: next.allowedDomains.length, hours: next.allowedHours ? 'définie' : '' });
  return next;
}

function modeOf(settings = {}) {
  const mode = String(settings.scopeGuardMode || 'observe').toLowerCase();
  return MODES.includes(mode) ? mode : 'observe';
}

function hostMatches(host, domains) {
  const cleanHost = String(host || '').toLowerCase().replace(/\.$/, '');
  if (!cleanHost) return false;
  if (domains.includes('*')) return true;
  return domains.some((domain) => cleanHost === domain || cleanHost.endsWith(`.${domain}`));
}

function hostOf(value) {
  try {
    const url = new URL(String(value));
    if (!['http:', 'https:'].includes(url.protocol)) return '';
    return url.hostname.toLowerCase();
  } catch {
    return '';
  }
}

function sizeOf(settings) {
  const raw = String(settings.mcpServers || '[]').trim();
  if (!raw || raw === '[]') return 0;
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((row) => row && row.enabled !== false).length : 0;
  } catch {
    return 0;
  }
}

function insideHours(hours) {
  if (!hours) return true;
  const match = hours.match(/^(\d\d):(\d\d)-(\d\d):(\d\d)$/);
  if (!match) return true;
  const now = new Date();
  const minutes = now.getHours() * 60 + now.getMinutes();
  const start = Number(match[1]) * 60 + Number(match[2]);
  const end = Number(match[3]) * 60 + Number(match[4]);
  if (start === end) return true;
  if (start < end) return minutes >= start && minutes < end;
  return minutes >= start || minutes < end;
}

function evaluate(dataDir, { settings = {}, tool = '', caps = {}, args = {} } = {}) {
  const policy = load(dataDir);
  const violations = [];
  const scope = String(caps.scope || '');
  const effect = String(caps.effect || 'read');
  if (caps.network) {
    if (scope === 'web' && !settings.webEnabled) violations.push('Recherche web désactivée.');
    if (scope === 'browser' && !settings.browserEnabled) violations.push('Navigateur intégré désactivé.');
    const domains = [...policy.allowedDomains];
    if (scope === 'browser') {
      for (const item of String(settings.browserAllowedDomains || '').split(/[,\s;]+/).filter(Boolean)) {
        if (!domains.includes(item.toLowerCase())) domains.push(item.toLowerCase());
      }
    }
    const urls = [];
    if (typeof args.url === 'string') urls.push(args.url);
    if (Array.isArray(args.urls)) for (const item of args.urls.slice(0, 10)) if (typeof item === 'string') urls.push(item);
    if (domains.length > 0) {
      for (const url of urls) {
        const host = hostOf(url);
        if (!host) violations.push('URL réseau sans hôte identifiable.');
        else if (!hostMatches(host, domains)) violations.push(`Hôte hors périmètre : ${host.slice(0, 80)}.`);
      }
      if (scope === 'browser' && urls.length === 0 && tool === 'browser_open') {
        violations.push('Action navigateur sans URL dans le périmètre.');
      }
    }
  }
  if (['files', 'index', 'ocr', 'cad'].includes(scope) && effect === 'write' && !settings.allowedRoot) {
    violations.push('Aucun dossier autorisé pour une écriture.');
  }
  if (scope === 'shell') {
    if (!settings.shellEnabled) violations.push('Commandes shell désactivées.');
    if (!settings.allowedRoot) violations.push('Aucun dossier autorisé pour le shell.');
  }
  if (scope === 'mcp' && sizeOf(settings) === 0) violations.push('Aucun serveur MCP actif.');
  if (policy.allowedHours && !insideHours(policy.allowedHours)) {
    violations.push(`Hors fenêtre horaire autorisée (${policy.allowedHours}).`);
  }
  const unique = [...new Set(violations)];
  return { ok: unique.length === 0, violations: unique, mode: modeOf(settings), policy };
}

/** Vérifie et journalise. En mode enforce, une violation bloque l’appel. */
function check(dataDir, input = {}) {
  const mode = modeOf(input.settings || {});
  if (mode === 'off') return { ok: true, mode, violations: [] };
  const result = evaluate(dataDir, input);
  if (result.violations.length > 0) {
    const payload = {
      runId: String(input.runId || '').slice(0, 80),
      tool: String(input.tool || '').slice(0, 80),
      mode,
      violations: result.violations.map((row) => String(row).slice(0, 160)),
    };
    try {
      audit.logEvent(dataDir, mode === 'enforce' ? 'scope_denied' : 'scope_observation', payload);
    } catch {
      // Journalisation non bloquante.
    }
  }
  return {
    ok: mode !== 'enforce' || result.violations.length === 0,
    mode,
    violations: result.violations,
    policy: result.policy,
  };
}

function status(dataDir, settings = {}) {
  return { mode: modeOf(settings), modes: MODES, policy: load(dataDir) };
}

module.exports = {
  MODES,
  MAX_DOMAINS,
  fileOf,
  load,
  normalizePolicy,
  save,
  evaluate,
  check,
  modeOf,
  insideHours,
  status,
};
