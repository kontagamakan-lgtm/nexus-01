const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { ValidationError } = require('./errors.cjs');
const { redactText } = require('./security.cjs');

const ACTIONS = new Set(['note', 'file_write', 'shell']);

function fileOf(dataDir) {
  return path.join(path.resolve(dataDir), 'proposals.json');
}

function emptyStore() {
  return { version: 1, proposals: [] };
}

function load(dataDir) {
  try {
    const parsed = JSON.parse(fs.readFileSync(fileOf(dataDir), 'utf8'));
    return {
      version: 1,
      proposals: Array.isArray(parsed.proposals) ? parsed.proposals : [],
    };
  } catch {
    return emptyStore();
  }
}

function save(dataDir, store) {
  const file = fileOf(dataDir);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const tmp = `${file}.tmp-${process.pid}`;
  store.proposals = store.proposals.slice(-200);
  fs.writeFileSync(tmp, JSON.stringify(store, null, 2), 'utf8');
  fs.renameSync(tmp, file);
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
  const proposal = {
    id: `prop-${Date.now().toString(36)}-${crypto.randomBytes(3).toString('hex')}`,
    title: redactText(title),
    description: redactText(description),
    action: cleanAction(input.action),
    status: 'pending',
    runId: String(input.runId || '').slice(0, 80),
    createdAt: new Date().toISOString(),
    decidedAt: '',
    result: '',
    error: '',
  };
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
  try {
    const outcome = await executor(proposal);
    proposal.status = 'approved';
    proposal.decidedAt = new Date().toISOString();
    proposal.result = redactText(String(outcome?.summary || outcome?.path || 'Action exécutée.')).slice(0, 1000);
    proposal.outcome = outcome || {};
    save(dataDir, store);
    return proposal;
  } catch (err) {
    proposal.status = 'failed';
    proposal.decidedAt = new Date().toISOString();
    proposal.error = String(err?.message || 'Échec de l’action.').slice(0, 500);
    save(dataDir, store);
    throw err;
  }
}

module.exports = { fileOf, create, list, get, reject, approve, cleanAction, ACTIONS };
