/**
 * Registre de preuves et faits révocables.
 * Chaque entrée est liée à un run et éventuellement à une étape OPPLAN.
 * Retirer une preuve ne supprime rien : le fait passe au statut « revoked ».
 */
const path = require('node:path');
const crypto = require('node:crypto');
const { ValidationError } = require('./errors.cjs');
const { redactText } = require('./security.cjs');
const artifacts = require('./artifacts.cjs');
const audit = require('./audit.cjs');
const opplan = require('./opplan.cjs');

const MAX_ITEMS = 400;

function fileOf(dataDir) {
  return path.join(path.resolve(dataDir), 'evidence.json');
}

function load(dataDir) {
  try {
    const parsed = JSON.parse(artifacts.readText(fileOf(dataDir)));
    return { version: 1, items: Array.isArray(parsed.items) ? parsed.items : [] };
  } catch {
    return { version: 1, items: [] };
  }
}

function save(dataDir, store) {
  store.items = store.items.slice(-MAX_ITEMS);
  artifacts.writeText(fileOf(dataDir), JSON.stringify({ version: 1, items: store.items }, null, 2));
}

function clean(value, max) {
  return redactText(String(value ?? '').replace(/\s+/g, ' ').trim()).slice(0, max);
}

function add(dataDir, input = {}) {
  const claim = clean(input.claim || input.text || '', 400);
  if (!claim) throw new ValidationError('La preuve ou le fait est obligatoire.');
  const runId = String(input.runId || '').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 80) || 'direct';
  const row = {
    id: `ev-${crypto.randomBytes(4).toString('hex')}`,
    runId,
    stepId: String(input.stepId || '').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 40),
    claim,
    source: clean(input.source || '', 240),
    excerpt: clean(input.excerpt || '', 500),
    status: 'active',
    createdAt: new Date().toISOString(),
    revokedAt: '',
    reason: '',
  };
  const store = load(dataDir);
  store.items.push(row);
  save(dataDir, store);
  try {
    if (row.stepId) opplan.addEvidence(dataDir, runId, { stepId: row.stepId, text: row.claim, source: row.source });
  } catch {
    // L’étape OPPLAN peut ne pas exister : la preuve reste dans le registre.
  }
  audit.logEvent(dataDir, 'evidence_added', { id: row.id, runId, stepId: row.stepId });
  return row;
}

function list(dataDir, options = {}) {
  const runId = String(options.runId || '').trim();
  const includeRevoked = options.includeRevoked === true;
  return load(dataDir).items
    .filter((row) => (!runId || row.runId === runId) && (includeRevoked || row.status === 'active'))
    .slice()
    .reverse()
    .slice(0, Math.max(1, Math.min(MAX_ITEMS, Number(options.limit) || 100)));
}

function revoke(dataDir, id, reason = '') {
  const store = load(dataDir);
  const row = store.items.find((item) => item.id === id);
  if (!row) throw new ValidationError('Preuve introuvable.');
  if (row.status === 'revoked') throw new ValidationError('Cette preuve est déjà retirée.');
  row.status = 'revoked';
  row.revokedAt = new Date().toISOString();
  row.reason = clean(reason || 'Retirée par l’utilisateur.', 200);
  save(dataDir, store);
  audit.logEvent(dataDir, 'evidence_revoked', { id: row.id, runId: row.runId, reason: row.reason });
  return row;
}

function status(dataDir) {
  const items = load(dataDir).items;
  return {
    total: items.length,
    active: items.filter((row) => row.status === 'active').length,
    revoked: items.filter((row) => row.status === 'revoked').length,
  };
}

module.exports = { MAX_ITEMS, fileOf, load, add, list, revoke, status };
