/**
 * Suivi local des objectifs et des rôles.
 * Stockage dans les artefacts chiffrés existants (goals-roles.json).
 * Source distincte de l’auto-évolution : ce module ne lit ni ne modifie evolution.json,
 * les compétences ou les commandes. Aucun nouvel outil agent, aucun onglet.
 */
'use strict';

const path = require('node:path');
const crypto = require('node:crypto');
const { ValidationError } = require('./errors.cjs');
const { redactText } = require('./security.cjs');
const artifacts = require('./artifacts.cjs');
const audit = require('./audit.cjs');

const SOURCE = 'goals-roles';
const MAX_GOALS = 100;
const MAX_ROLES = 100;
const GOAL_STATUSES = ['en_cours', 'atteint', 'en_retard', 'abandonne'];
const ROLE_STATUSES = ['actif', 'inactif'];

function fileOf(dataDir) {
  return path.join(path.resolve(dataDir), 'goals-roles.json');
}

function emptyStore() {
  return { version: 1, source: SOURCE, goals: [], roles: [] };
}

function load(dataDir) {
  try {
    const parsed = JSON.parse(artifacts.readText(fileOf(dataDir)));
    return {
      version: 1,
      source: SOURCE,
      goals: Array.isArray(parsed?.goals) ? parsed.goals : [],
      roles: Array.isArray(parsed?.roles) ? parsed.roles : [],
    };
  } catch {
    return emptyStore();
  }
}

function saveStore(dataDir, store) {
  artifacts.writeText(fileOf(dataDir), JSON.stringify({
    version: 1,
    source: SOURCE,
    goals: (Array.isArray(store.goals) ? store.goals : []).slice(-MAX_GOALS),
    roles: (Array.isArray(store.roles) ? store.roles : []).slice(-MAX_ROLES),
  }, null, 2));
}

function cleanText(value, max, label, multiline = false) {
  const raw = String(value ?? '').replace(/\r\n/g, '\n');
  const compact = multiline ? raw.trim() : raw.replace(/\s+/g, ' ').trim();
  const text = redactText(compact);
  if (text.length > max) throw new ValidationError(`${label} dépasse ${max} caractères.`);
  return text;
}

function cleanDate(value) {
  const text = cleanText(value, 10, 'L’échéance');
  if (!text) return '';
  if (!/^\d{4}-\d{2}-\d{2}$/.test(text)) throw new ValidationError('Échéance invalide (AAAA-MM-JJ attendu).');
  const date = new Date(`${text}T00:00:00.000Z`);
  if (Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== text) {
    throw new ValidationError('Échéance invalide (date inexistante).');
  }
  return text;
}

function makeId(prefix) {
  return `${prefix}-${Date.now().toString(36)}-${crypto.randomBytes(3).toString('hex')}`;
}

function findIndex(list, id) {
  return list.findIndex((row) => row.id === id);
}

function saveRole(dataDir, input = {}) {
  const store = load(dataDir);
  const id = cleanText(input.id, 80, 'L’identifiant du rôle');
  const existingIndex = id ? findIndex(store.roles, id) : -1;
  if (id && existingIndex === -1) throw new ValidationError('Rôle introuvable.');
  if (!id && store.roles.length >= MAX_ROLES) throw new ValidationError(`Limite de ${MAX_ROLES} rôles atteinte.`);
  const name = cleanText(input.name, 120, 'Le nom du rôle');
  if (!name) throw new ValidationError('Le nom du rôle est obligatoire.');
  const mission = cleanText(input.mission, 1000, 'La mission du rôle', true);
  const responsibilities = cleanText(input.responsibilities, 1500, 'Les responsabilités du rôle', true);
  const statusRaw = cleanText(input.status || 'actif', 20, 'Le statut du rôle') || 'actif';
  if (!ROLE_STATUSES.includes(statusRaw)) throw new ValidationError(`Statut de rôle invalide (${ROLE_STATUSES.join(', ')}).`);
  const now = new Date().toISOString();
  const previous = existingIndex >= 0 ? store.roles[existingIndex] : null;
  const record = {
    id: previous?.id || makeId('rol'),
    name,
    mission,
    responsibilities,
    status: statusRaw,
    source: SOURCE,
    createdAt: previous?.createdAt || now,
    updatedAt: now,
  };
  if (existingIndex >= 0) store.roles[existingIndex] = record;
  else store.roles.push(record);
  saveStore(dataDir, store);
  audit.logEvent(dataDir, existingIndex >= 0 ? 'role_updated' : 'role_created', { id: record.id, source: SOURCE });
  return record;
}

function deleteRole(dataDir, id) {
  const store = load(dataDir);
  const roleId = cleanText(id, 80, 'L’identifiant du rôle');
  if (!roleId) throw new ValidationError('Identifiant de rôle obligatoire.');
  const index = findIndex(store.roles, roleId);
  if (index === -1) throw new ValidationError('Rôle introuvable.');
  const linked = store.goals.filter((goal) => goal.ownerRoleId === roleId).length;
  if (linked > 0) throw new ValidationError(`Ce rôle est lié à ${linked} objectif(s). Réaffectez-les avant suppression.`);
  const removed = store.roles.splice(index, 1)[0];
  saveStore(dataDir, store);
  audit.logEvent(dataDir, 'role_deleted', { id: removed.id, source: SOURCE });
  return { deleted: true, id: removed.id };
}

function saveGoal(dataDir, input = {}) {
  const store = load(dataDir);
  const id = cleanText(input.id, 80, 'L’identifiant de l’objectif');
  const existingIndex = id ? findIndex(store.goals, id) : -1;
  if (id && existingIndex === -1) throw new ValidationError('Objectif introuvable.');
  if (!id && store.goals.length >= MAX_GOALS) throw new ValidationError(`Limite de ${MAX_GOALS} objectifs atteinte.`);
  const title = cleanText(input.title, 160, 'Le titre de l’objectif');
  if (!title) throw new ValidationError('Le titre de l’objectif est obligatoire.');
  const description = cleanText(input.description, 2000, 'La description de l’objectif', true);
  const ownerRoleId = cleanText(input.ownerRoleId, 80, 'Le rôle responsable');
  if (ownerRoleId && !store.roles.some((role) => role.id === ownerRoleId)) throw new ValidationError('Rôle responsable introuvable.');
  const metric = cleanText(input.metric, 160, 'L’indicateur');
  const target = cleanText(input.target, 120, 'La cible');
  const current = cleanText(input.current, 120, 'La valeur actuelle');
  const dueDate = cleanDate(input.dueDate);
  const statusRaw = cleanText(input.status || 'en_cours', 20, 'Le statut de l’objectif') || 'en_cours';
  if (!GOAL_STATUSES.includes(statusRaw)) throw new ValidationError(`Statut d’objectif invalide (${GOAL_STATUSES.join(', ')}).`);
  const now = new Date().toISOString();
  const previous = existingIndex >= 0 ? store.goals[existingIndex] : null;
  const record = {
    id: previous?.id || makeId('obj'),
    title,
    description,
    ownerRoleId,
    metric,
    target,
    current,
    status: statusRaw,
    dueDate,
    source: SOURCE,
    createdAt: previous?.createdAt || now,
    updatedAt: now,
  };
  if (existingIndex >= 0) store.goals[existingIndex] = record;
  else store.goals.push(record);
  saveStore(dataDir, store);
  audit.logEvent(dataDir, existingIndex >= 0 ? 'goal_updated' : 'goal_created', { id: record.id, source: SOURCE });
  return record;
}

function deleteGoal(dataDir, id) {
  const store = load(dataDir);
  const goalId = cleanText(id, 80, 'L’identifiant de l’objectif');
  if (!goalId) throw new ValidationError('Identifiant d’objectif obligatoire.');
  const index = findIndex(store.goals, goalId);
  if (index === -1) throw new ValidationError('Objectif introuvable.');
  const removed = store.goals.splice(index, 1)[0];
  saveStore(dataDir, store);
  audit.logEvent(dataDir, 'goal_deleted', { id: removed.id, source: SOURCE });
  return { deleted: true, id: removed.id };
}

function list(dataDir) {
  const store = load(dataDir);
  const goals = store.goals.slice();
  const roles = store.roles.slice();
  const countBy = (rows, statuses) => statuses.reduce((acc, status) => {
    acc[status] = rows.filter((row) => row.status === status).length;
    return acc;
  }, {});
  return {
    source: SOURCE,
    storage: 'artifact',
    goals,
    roles,
    total: { goals: goals.length, roles: roles.length },
    counts: {
      goals: countBy(goals, GOAL_STATUSES),
      roles: countBy(roles, ROLE_STATUSES),
    },
    limits: { maxGoals: MAX_GOALS, maxRoles: MAX_ROLES },
  };
}

module.exports = {
  SOURCE,
  GOAL_STATUSES,
  ROLE_STATUSES,
  fileOf,
  list,
  saveGoal,
  deleteGoal,
  saveRole,
  deleteRole,
};
