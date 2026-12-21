/**
 * OPPLAN : plan de tâche en DAG simple, versionné et borné.
 * Objectives, prérequis, révisions, preuves. Aucune exécution automatique.
 */
const path = require('node:path');
const crypto = require('node:crypto');
const { ValidationError } = require('./errors.cjs');
const { redactText } = require('./security.cjs');
const artifacts = require('./artifacts.cjs');
const audit = require('./audit.cjs');

const MAX_PLANS = 60;
const MAX_STEPS = 24;
const MAX_EVIDENCE = 12;
const MAX_REVISIONS = 20;
const STATUSES = ['pending', 'in_progress', 'done', 'blocked', 'skipped'];

function fileOf(dataDir) {
  return path.join(path.resolve(dataDir), 'opplan.json');
}

function load(dataDir) {
  try {
    const parsed = JSON.parse(artifacts.readText(fileOf(dataDir)));
    return { version: 1, plans: Array.isArray(parsed.plans) ? parsed.plans : [] };
  } catch {
    return { version: 1, plans: [] };
  }
}

function save(dataDir, store) {
  store.plans = store.plans.slice(-MAX_PLANS);
  artifacts.writeText(fileOf(dataDir), JSON.stringify({ version: 1, plans: store.plans }, null, 2));
}

function cleanText(value, max) {
  return redactText(String(value ?? '').replace(/\s+/g, ' ').trim()).slice(0, max);
}

function cleanRunId(value) {
  return String(value || '').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 80) || `plan-${Date.now().toString(36)}`;
}

function defaultSteps() {
  return [
    { id: 'comprendre', title: 'Comprendre la demande et les contraintes', dependsOn: [] },
    { id: 'executer', title: 'Réaliser les actions nécessaires', dependsOn: ['comprendre'] },
    { id: 'verifier', title: 'Vérifier les résultats et les preuves', dependsOn: ['executer'] },
  ];
}

function cleanSteps(input) {
  const rows = Array.isArray(input) && input.length > 0 ? input.slice(0, MAX_STEPS) : defaultSteps();
  const seen = new Set();
  const steps = [];
  for (const [index, raw] of rows.entries()) {
    const row = raw && typeof raw === 'object' ? raw : {};
    let id = String(row.id || `step-${index + 1}`).toLowerCase().replace(/[^a-z0-9_-]/g, '').slice(0, 40);
    if (!id || seen.has(id)) id = `step-${index + 1}`;
    if (seen.has(id)) throw new ValidationError('Identifiant d’étape en double.');
    seen.add(id);
    const title = cleanText(row.title || `Étape ${index + 1}`, 180);
    if (!title) throw new ValidationError('Titre d’étape obligatoire.');
    const dependsOn = (Array.isArray(row.dependsOn) ? row.dependsOn : [])
      .map((item) => String(item || '').toLowerCase().replace(/[^a-z0-9_-]/g, '').slice(0, 40))
      .filter((item) => item && item !== id);
    steps.push({ id, title, dependsOn: [...new Set(dependsOn)] });
  }
  for (const step of steps) {
    for (const dep of step.dependsOn) {
      if (!seen.has(dep)) throw new ValidationError(`Prérequis inconnu pour ${step.id} : ${dep}.`);
    }
  }
  assertAcyclic(steps);
  return steps;
}

function assertAcyclic(steps) {
  const byId = new Map(steps.map((step) => [step.id, step]));
  const state = new Map();
  const visit = (id, stack) => {
    if (state.get(id) === 1) throw new ValidationError(`Dépendance circulaire détectée : ${[...stack, id].join(' → ')}.`);
    if (state.get(id) === 2) return;
    state.set(id, 1);
    for (const dep of byId.get(id)?.dependsOn || []) visit(dep, [...stack, id]);
    state.set(id, 2);
  };
  for (const step of steps) visit(step.id, []);
}

function hydrateSteps(steps) {
  return steps.map((step) => ({
    id: step.id,
    title: step.title,
    dependsOn: step.dependsOn.slice(),
    status: STATUSES.includes(step.status) ? step.status : 'pending',
    evidence: Array.isArray(step.evidence) ? step.evidence : [],
    updatedAt: step.updatedAt || '',
  }));
}

function create(dataDir, input = {}) {
  const store = load(dataDir);
  const runId = cleanRunId(input.runId);
  const existing = store.plans.find((row) => row.runId === runId);
  if (existing) return existing;
  const objective = cleanText(input.objective || 'Objectif non précisé.', 300);
  const now = new Date().toISOString();
  const plan = {
    id: `plan-${crypto.randomBytes(4).toString('hex')}`,
    runId,
    objective,
    version: 1,
    createdAt: now,
    updatedAt: now,
    steps: hydrateSteps(cleanSteps(input.steps)),
    revisions: [],
  };
  store.plans.push(plan);
  save(dataDir, store);
  audit.logEvent(dataDir, 'opplan_created', { id: plan.id, runId, steps: plan.steps.length });
  return plan;
}

function get(dataDir, runId) {
  const key = String(runId || '').trim();
  return load(dataDir).plans.find((row) => row.runId === key || row.id === key) || null;
}

function ensure(dataDir, input = {}) {
  return get(dataDir, input.runId) || create(dataDir, input);
}

function mutate(dataDir, runId, fn) {
  const store = load(dataDir);
  const plan = store.plans.find((row) => row.runId === runId || row.id === runId);
  if (!plan) throw new ValidationError('Plan introuvable.');
  const result = fn(plan);
  plan.updatedAt = new Date().toISOString();
  save(dataDir, store);
  return result;
}

function setStep(dataDir, runId, stepId, status, note = '') {
  const wanted = String(stepId || '').trim();
  if (!STATUSES.includes(status)) throw new ValidationError('Statut d’étape invalide.');
  return mutate(dataDir, cleanRunId(runId), (plan) => {
    const step = plan.steps.find((row) => row.id === wanted);
    if (!step) throw new ValidationError('Étape introuvable.');
    step.status = status;
    step.updatedAt = new Date().toISOString();
    const cleanNote = cleanText(note, 200);
    if (cleanNote) step.note = cleanNote;
    audit.logEvent(dataDir, 'opplan_step', { planId: plan.id, runId: plan.runId, stepId: wanted, status });
    return plan;
  });
}

function addEvidence(dataDir, runId, input = {}) {
  const stepId = String(input.stepId || '').trim();
  const text = cleanText(input.text || input.excerpt || '', 400);
  if (!text) throw new ValidationError('Preuve vide.');
  return mutate(dataDir, cleanRunId(runId), (plan) => {
    const step = plan.steps.find((row) => row.id === stepId) || plan.steps[0];
    if (!step) throw new ValidationError('Étape introuvable.');
    const row = {
      id: `ev-${crypto.randomBytes(3).toString('hex')}`,
      text,
      source: cleanText(input.source || '', 200),
      at: new Date().toISOString(),
    };
    step.evidence = [...(Array.isArray(step.evidence) ? step.evidence : []), row].slice(-MAX_EVIDENCE);
    audit.logEvent(dataDir, 'opplan_evidence', { planId: plan.id, stepId: step.id, evidenceId: row.id });
    return plan;
  });
}

function revise(dataDir, runId, input = {}) {
  return mutate(dataDir, cleanRunId(runId), (plan) => {
    const old = new Map(plan.steps.map((step) => [step.id, step]));
    const rawSteps = Array.isArray(input.steps) && input.steps.length > 0
      ? input.steps.map((row) => ({ ...(old.get(String(row.id || '').toLowerCase()) || {}), ...row }))
      : plan.steps;
    const clean = cleanSteps(rawSteps).map((step) => {
      const previous = old.get(step.id);
      return {
        ...step,
        status: previous?.status || 'pending',
        evidence: previous?.evidence || [],
        updatedAt: previous?.updatedAt || '',
      };
    });
    plan.steps = hydrateSteps(clean);
    plan.version += 1;
    plan.revisions = [...(plan.revisions || []), {
      version: plan.version,
      reason: cleanText(input.reason || 'Révision du plan.', 200),
      at: new Date().toISOString(),
    }].slice(-MAX_REVISIONS);
    audit.logEvent(dataDir, 'opplan_revised', { planId: plan.id, version: plan.version });
    return plan;
  });
}

/** Avance les étapes par défaut selon la phase du run. */
function advance(dataDir, runId, phase) {
  try {
    const plan = get(dataDir, runId);
    if (!plan || plan.steps.length < 3) return null;
    const ids = new Set(plan.steps.map((row) => row.id));
    if (!ids.has('comprendre') || !ids.has('executer') || !ids.has('verifier')) return plan;
    if (phase === 'start') {
      if (plan.steps.find((row) => row.id === 'comprendre').status === 'pending') {
        return setStep(dataDir, plan.runId, 'comprendre', 'in_progress');
      }
    } else if (phase === 'tool') {
      if (plan.steps.find((row) => row.id === 'comprendre').status !== 'done') setStep(dataDir, plan.runId, 'comprendre', 'done');
      if (plan.steps.find((row) => row.id === 'executer').status === 'pending') setStep(dataDir, plan.runId, 'executer', 'in_progress');
    } else if (phase === 'done' || phase === 'error') {
      setStep(dataDir, plan.runId, 'comprendre', 'done');
      setStep(dataDir, plan.runId, 'executer', 'done');
      setStep(dataDir, plan.runId, 'verifier', phase === 'done' ? 'done' : 'blocked', phase === 'error' ? 'Exécution en erreur : vérifier avant de reprendre.' : '');
    }
    return get(dataDir, plan.runId);
  } catch {
    return null;
  }
}

function summary(plan) {
  if (!plan) return null;
  const counts = { pending: 0, in_progress: 0, done: 0, blocked: 0, skipped: 0 };
  for (const step of plan.steps) counts[step.status] = (counts[step.status] || 0) + 1;
  return {
    id: plan.id,
    runId: plan.runId,
    objective: plan.objective,
    version: plan.version,
    steps: plan.steps.map((step) => ({
      id: step.id,
      title: step.title,
      dependsOn: step.dependsOn,
      status: step.status,
      evidence: step.evidence?.length || 0,
    })),
    counts,
    revisionCount: plan.revisions?.length || 0,
    updatedAt: plan.updatedAt,
  };
}

function list(dataDir, limit = 20) {
  const max = Math.max(1, Math.min(MAX_PLANS, Number(limit) || 20));
  return load(dataDir).plans.slice(-max).reverse().map(summary);
}

module.exports = {
  MAX_PLANS,
  MAX_STEPS,
  STATUSES,
  fileOf,
  load,
  create,
  ensure,
  get,
  summary,
  list,
  setStep,
  addEvidence,
  revise,
  advance,
  assertAcyclic,
};
