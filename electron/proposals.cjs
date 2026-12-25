const path = require('node:path');
const crypto = require('node:crypto');
const { ValidationError } = require('./errors.cjs');
const { redactText, redactValue } = require('./security.cjs');
const artifacts = require('./artifacts.cjs');
const audit = require('./audit.cjs');
const extensionAudit = require('./extension-audit.cjs');

const ACTIONS = new Set(['note', 'file_write', 'shell']);

function fileOf(dataDir) {
  return path.join(path.resolve(dataDir), 'proposals.json');
}

function emptyStore() {
  return { version: 1, proposals: [] };
}

function load(dataDir) {
  try {
    const parsed = JSON.parse(artifacts.readText(fileOf(dataDir)));
    return {
      version: 1,
      proposals: Array.isArray(parsed.proposals) ? parsed.proposals : [],
    };
  } catch {
    return emptyStore();
  }
}

function save(dataDir, store) {
  store.proposals = store.proposals.slice(-200);
  artifacts.writeText(fileOf(dataDir), JSON.stringify(store, null, 2));
}

function hashProposal(proposal) {
  return extensionAudit.hashContent({
    title: String(proposal?.title || ''),
    description: String(proposal?.description || ''),
    action: proposal?.action || {},
  });
}

function cleanAction(action) {
  if (!action || typeof action !== 'object' || Array.isArray(action)) {
    throw new ValidationError('Action de proposition manquante.');
  }
  const type = String(action.type || '');
  if (!ACTIONS.has(type)) throw new ValidationError('Type de proposition non autorisé.');
  if (type === 'note') {
    const title = String(action.title || '').trim().slice(0, 140);
    const body = String(action.body || '').trim().slice(0, 12000);
    if (!title || !body) throw new ValidationError('Note de proposition incomplète.');
    return { type, title, body };
  }
  if (type === 'file_write') {
    const relPath = String(action.path || '').trim().slice(0, 500);
    const content = String(action.content ?? '').slice(0, 200000);
    if (!relPath) throw new ValidationError('Chemin de fichier manquant.');
    return { type, path: relPath, content };
  }
  const command = String(action.command || '').trim().slice(0, 4000);
  if (!command) throw new ValidationError('Commande vide.');
  return { type, command, cwd: String(action.cwd || '').slice(0, 500), timeoutSeconds: Math.max(1, Math.min(120, Number(action.timeoutSeconds) || 30)) };
}

function create(dataDir, input = {}) {
  const title = String(input.title || '').trim().slice(0, 160);
  const description = String(input.description || '').trim().slice(0, 4000);
  if (!title) throw new ValidationError('Le titre de la proposition est obligatoire.');
  const store = load(dataDir);
  const action = cleanAction(input.action);
  const safeTitle = redactText(title);
  const safeDescription = redactText(description);
  extensionAudit.auditAndRecord(dataDir, 'proposal', { title: safeTitle, description: safeDescription, action }, 'create');
  const proposal = {
    id: `prop-${Date.now().toString(36)}-${crypto.randomBytes(3).toString('hex')}`,
    title: safeTitle,
    description: safeDescription,
    action,
    status: 'pending',
    runId: String(input.runId || '').slice(0, 80),
    createdAt: new Date().toISOString(),
    decidedAt: '',
    result: '',
    error: '',
  };
  proposal.contentHash = hashProposal(proposal);
  store.proposals.push(proposal);
  save(dataDir, store);
  return proposal;
}

function list(dataDir, limit = 100) {
  return load(dataDir).proposals.slice(-limit).reverse();
}

function get(dataDir, id) {
  return load(dataDir).proposals.find((row) => row.id === id) || null;
}

function reject(dataDir, id, reason = '') {
  const store = load(dataDir);
  const proposal = store.proposals.find((row) => row.id === id);
  if (!proposal) throw new ValidationError('Proposition introuvable.');
  if (proposal.status !== 'pending') throw new ValidationError('Cette proposition a déjà été traitée.');
  proposal.status = 'rejected';
  proposal.decidedAt = new Date().toISOString();
  proposal.error = String(reason || 'Refusée par vous.').slice(0, 300);
  save(dataDir, store);
  return proposal;
}

async function approve(dataDir, id, executor) {
  const store = load(dataDir);
  const proposal = store.proposals.find((row) => row.id === id);
  if (!proposal) throw new ValidationError('Proposition introuvable.');
  if (proposal.status !== 'pending') throw new ValidationError('Cette proposition a déjà été traitée.');
  if (typeof executor !== 'function') throw new ValidationError('Exécution des propositions indisponible.');
  // L’accord est lié au hash exact du contenu. Les anciennes propositions sont migrées sans blocage.
  let migrated = false;
  const currentHash = hashProposal(proposal);
  if (proposal.contentHash) {
    if (proposal.contentHash !== currentHash) {
      audit.logEvent(dataDir, 'proposal_integrity_failed', {
        id: proposal.id,
        expected: String(proposal.contentHash).slice(0, 64),
        actual: currentHash,
      });
      throw new ValidationError('Contenu de la proposition modifié depuis sa création : approbation refusée.');
    }
  } else {
    proposal.contentHash = currentHash;
    proposal.hashMigratedAt = new Date().toISOString();
    migrated = true;
  }
  const snapshot = extensionAudit.snapshotOf('proposal', proposal);
  try {
    const outcome = await executor(proposal);
    proposal.status = 'approved';
    proposal.decidedAt = new Date().toISOString();
    proposal.result = redactText(String(outcome?.summary || outcome?.path || 'Action exécutée.')).slice(0, 1000);
    proposal.outcome = redactValue(outcome || {});
    save(dataDir, store);
    audit.logEvent(dataDir, 'proposal_approval', {
      id: proposal.id,
      contentHash: proposal.contentHash,
      migrated,
      snapshot,
      status: 'approved',
    });
    return proposal;
  } catch (err) {
    proposal.status = 'failed';
    proposal.decidedAt = new Date().toISOString();
    proposal.error = String(err?.message || 'Échec de l’action.').slice(0, 500);
    save(dataDir, store);
    audit.logEvent(dataDir, 'proposal_approval', {
      id: proposal.id,
      contentHash: proposal.contentHash,
      migrated,
      snapshot,
      status: 'failed',
    });
    throw err;
  }
}

/** Migre les anciennes propositions sans contentHash : aucune n’est bloquée. */
function migrate(dataDir) {
  const store = load(dataDir);
  let changed = 0;
  for (const proposal of store.proposals) {
    if (!proposal || typeof proposal !== 'object' || proposal.contentHash) continue;
    proposal.contentHash = hashProposal(proposal);
    proposal.hashMigratedAt = new Date().toISOString();
    changed += 1;
  }
  if (changed > 0) {
    save(dataDir, store);
    audit.logEvent(dataDir, 'proposal_migrated', { count: changed });
  }
  return { migrated: changed };
}

module.exports = { fileOf, create, list, get, reject, approve, cleanAction, ACTIONS, hashProposal, migrate };
