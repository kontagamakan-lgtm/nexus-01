/* eslint-disable @typescript-eslint/no-explicit-any */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const require = createRequire(import.meta.url);
const guard = require('../electron/autonomy-guard.cjs') as any;
const skillReview = require('../electron/skill-review.cjs') as any;
const skills = require('../electron/skills.cjs') as any;
const commands = require('../electron/commands.cjs') as any;
const artifacts = require('../electron/artifacts.cjs') as any;
const audit = require('../electron/audit.cjs') as any;

const echoCrypto = {
  encrypt: async (value: string) => value,
  decrypt: async (value: string) => value,
};

let dataDir = '';

beforeEach(async () => {
  dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'nexus-ecc-review-'));
  await artifacts.init({ dir: dataDir, encrypt: echoCrypto.encrypt, decrypt: echoCrypto.decrypt });
});

afterEach(() => {
  artifacts.reset();
  try {
    fs.rmSync(dataDir, { recursive: true, force: true });
  } catch {
    // Dossier déjà supprimé.
  }
  vi.restoreAllMocks();
});

function createSkill(name: string, body: string, extra: Record<string, any> = {}) {
  return skills.create(dataDir, {
    name,
    title: `Titre ${name}`,
    description: `Description ${name}`,
    body,
    ...extra,
  });
}

function createCommand(name: string, template: string, extra: Record<string, any> = {}) {
  return commands.create(dataDir, {
    name,
    description: `Description ${name}`,
    template,
    ...extra,
  });
}

function mutateUsage(kind: 'skills' | 'commands', name: string, patch: Record<string, any>) {
  const file = kind === 'skills' ? skills.fileOf(dataDir) : commands.fileOf(dataDir);
  const store = JSON.parse(artifacts.readText(file));
  const row = store[kind].find((item: any) => item.name === name);
  row.usage = { ...row.usage, ...patch };
  artifacts.writeText(file, JSON.stringify(store));
}

function seedReviewFixtures() {
  createSkill('skill-long', 'a'.repeat(skillReview.LONG_SKILL_CHARS + 1));
  const versioned = createSkill('skill-versions', 'Méthode stable avec plusieurs versions successives.');
  for (let i = 0; i < 5; i += 1) {
    skills.update(dataDir, versioned.id, {
      title: 'Titre versions',
      description: 'Description versions',
      body: `Méthode stable avec plusieurs versions successives v${i + 1}.`,
    });
  }
  createSkill('refs-mortes', 'Utiliser skill_read("inconnue") puis /fantome et /verifier.');
  createSkill('similar-a', 'Analyser les journaux système puis vérifier chaque étape avant livraison finale.');
  createSkill('similar-b', 'Analyser les journaux système puis vérifier chaque étape avant livraison rapide.');
  createSkill('skill-lue', 'Lire les fichiers avec prudence et noter chaque résultat obtenu.');
  skills.read(dataDir, 'skill-lue');
  createSkill('skill-jamais-lue-mesuree', 'Consigner les décisions dans un journal séparé et daté.');
  mutateUsage('skills', 'skill-jamais-lue-mesuree', { reads: 0, lastReadAt: new Date().toISOString() });
  const archivedSkill = createSkill('skill-archivee', 'Ancienne méthode conservée pour mémoire et archive.');
  skills.archive(dataDir, archivedSkill.id);

  createCommand('commande-longue', 'b'.repeat(skillReview.LONG_COMMAND_CHARS + 1));
  createCommand('refs-command', 'Appelle /inconnue puis /verifier et relance /refs-command.');
  createCommand('cmd-similar-a', 'Lancer les tests locaux puis lire chaque erreur avant correction finale.');
  createCommand('cmd-similar-b', 'Lancer les tests locaux puis lire chaque erreur avant correction rapide.');
  createCommand('cmd-utilisee', 'Commande utile avec $ARGUMENTS.');
  commands.expandPrompt(dataDir, '/cmd-utilisee arg');
  createCommand('cmd-jamais-lancee-mesuree', 'Commande sans exécution comptée mais avec une date.');
  mutateUsage('commands', 'cmd-jamais-lancee-mesuree', { runs: 0, lastRunAt: new Date().toISOString() });
  const archivedCommand = createCommand('cmd-archivee', 'Commande archivée gardée pour historique.');
  commands.archive(dataDir, archivedCommand.id);
}

describe('autonomy-guard : garde-fou déterministe', () => {
  it('normalise les clés de progrès et les signatures d’erreur', () => {
    expect(guard.progressKeyOf({ reply: '  AUTO_CONTINUE  Bonjour   AUTO_TERMINE ' })).toBe('bonjour');
    expect(guard.progressKeyOf({ status: 'stopped', stopReason: 'max_steps' })).toBe('stopped|max_steps');
    expect(guard.errorSignatureOf({ status: 'error', error: '  Panne   réseau ' })).toBe('panne réseau');
    expect(guard.errorSignatureOf({ status: 'done', stopReason: 'anti_loop' })).toBe('anti_loop');
    expect(guard.errorSignatureOf({ status: 'done', stopReason: 'max_steps' })).toBe('');
    expect(guard.errorSignatureOf(null)).toBe('');
    expect(guard.createState()).toMatchObject({ noProgress: 0, errorStreak: 0, pausedAt: '', guardReason: '' });
  });

  it('met en pause après deux cycles sans progrès puis reprend sur action humaine', () => {
    const state = guard.createState();
    const first = guard.evaluateCycle(state, { status: 'done', reply: 'Même réponse', costUsd: 0.001 });
    expect(first.pause).toBe(false);
    expect(first.noProgress).toBe(1);
    const second = guard.evaluateCycle(state, { status: 'done', reply: 'Même réponse', costUsd: 0.001 });
    expect(second.pause).toBe(true);
    expect(second.reason).toBe('no_progress');
    expect(second.message).toContain('deux cycles sans progrès');
    expect(state.pausedAt).toBeTruthy();
    expect(state.guardReason).toBe('no_progress');

    const reset = guard.resetForHumanResume(state);
    expect(reset.noProgress).toBe(0);
    expect(reset.errorStreak).toBe(0);
    expect(reset.pausedAt).toBe('');
    expect(reset.guardReason).toBe('');
    expect(reset.resumedByHumanAt).toBeTruthy();

    const other = guard.createState();
    guard.evaluateCycle(other, { status: 'done', reply: 'Réponse A' });
    const changed = guard.evaluateCycle(other, { status: 'done', reply: 'Réponse B' });
    expect(changed.pause).toBe(false);
    expect(changed.noProgress).toBe(1);
    const cancelled = guard.evaluateCycle(other, { status: 'cancelled', reply: 'Réponse B' });
    expect(cancelled.pause).toBe(false);
  });

  it('met en pause sur erreurs répétées et sur dérive de coût', () => {
    const errors = guard.createState();
    guard.evaluateCycle(errors, { status: 'error', error: 'Panne A', costUsd: 0.001 });
    const one = guard.evaluateCycle(errors, { status: 'error', error: 'Panne B', costUsd: 0.001 });
    expect(one.pause).toBe(false);
    expect(one.errorStreak).toBe(1);
    const two = guard.evaluateCycle(errors, { status: 'error', error: 'Panne B', costUsd: 0.001 });
    expect(two.pause).toBe(true);
    expect(two.reason).toBe('repeated_errors');
    expect(two.message).toContain('même erreur');
    guard.resetForHumanResume(errors);

    const antiLoop = guard.createState();
    guard.evaluateCycle(antiLoop, { status: 'done', stopReason: 'anti_loop', costUsd: 0.001 });
    const loop = guard.evaluateCycle(antiLoop, { status: 'done', stopReason: 'anti_loop', costUsd: 0.001 });
    expect(loop.pause).toBe(true);
    expect(loop.reason).toBe('repeated_errors');

    const cost = guard.createState();
    guard.evaluateCycle(cost, { status: 'done', reply: 'Cycle un', costUsd: 0.01 });
    const drift = guard.evaluateCycle(cost, { status: 'done', reply: 'Cycle deux', costUsd: 0.1 });
    expect(drift.pause).toBe(true);
    expect(drift.reason).toBe('cost_drift');
    expect(drift.message).toContain('0.1000');
    expect(drift.message).toContain('0.0100');

    const zeroSmall = guard.createState();
    guard.evaluateCycle(zeroSmall, { status: 'done', reply: 'Cycle zéro', costUsd: 0 });
    const small = guard.evaluateCycle(zeroSmall, { status: 'done', reply: 'Cycle petit', costUsd: 0.05 });
    expect(small.pause).toBe(false);

    const zeroBig = guard.createState();
    guard.evaluateCycle(zeroBig, { status: 'done', reply: 'Cycle zéro', costUsd: 0 });
    const firstExcess = guard.evaluateCycle(zeroBig, { status: 'done', reply: 'Cycle cher', costUsd: 0.06 });
    expect(firstExcess.pause).toBe(true);
    expect(firstExcess.reason).toBe('cost_drift');

    const normal = guard.createState();
    guard.evaluateCycle(normal, { status: 'done', reply: 'Un', costUsd: 0.02 });
    const stable = guard.evaluateCycle(normal, { status: 'done', reply: 'Deux', costUsd: 0.03 });
    expect(stable.pause).toBe(false);
    expect(normal.costHistory).toHaveLength(2);
  });

  it('arrête un tour d’agent après deux tours avec les mêmes outils en échec', () => {
    expect(guard.agentTurn(null)).toEqual({ stop: false, reason: '', message: '' });
    const state: any = { steps: 1, toolLog: [] };
    expect(guard.agentTurn(state).stop).toBe(false);
    expect(guard.agentTurn(state).stop).toBe(false);

    state.steps = 2;
    state.toolLog = [{ step: 2, tool: 'fs_read', ok: false }];
    expect(guard.agentTurn(state).stop).toBe(false);
    state.steps = 3;
    state.toolLog.push({ step: 3, tool: 'fs_read', ok: false });
    const stopped = guard.agentTurn(state);
    expect(stopped.stop).toBe(true);
    expect(stopped.reason).toBe('repeated_errors');
    expect(stopped.message).toContain('fs_read');

    guard.resetAgentGuard(state);
    expect(state.agentGuard).toEqual({ signature: '', count: 0, lastStep: 0 });

    state.steps = 4;
    state.toolLog.push({ step: 4, tool: 'fs_read', ok: false }, { step: 4, tool: 'fs_list', ok: false });
    expect(guard.agentTurn(state).stop).toBe(false);
    state.steps = 5;
    state.toolLog.push({ step: 5, tool: 'fs_read', ok: false }, { step: 5, tool: 'fs_list', ok: false });
    expect(guard.agentTurn(state).stop).toBe(true);

    state.steps = 6;
    state.toolLog.push({ step: 6, tool: 'fs_list', ok: true });
    expect(guard.agentTurn(state).stop).toBe(false);
    expect(state.agentGuard.count).toBe(0);

    const mixed = { steps: 1, toolLog: [{ step: 1, tool: 'fs_read', ok: false }, { step: 1, tool: 'fs_list', ok: true }] };
    expect(guard.agentTurn(mixed).stop).toBe(false);
    expect(() => guard.resetAgentGuard(null)).not.toThrow();
  });
});

describe('skill-review : revue des compétences et commandes', () => {
  it('calcule similarité et références mortes avec des limites', () => {
    expect(skillReview.similarity('', 'texte')).toBe(0);
    expect(skillReview.similarity('méthode utile pour vérifier', 'méthode utile pour vérifier')).toBe(1);
    const dead = skillReview.deadReferences(
      'skill_read("absente") skill_read("AUTRE") /absent /verifier /aide /propre',
      new Set(['presente']),
      new Set(['connue']),
      'propre',
    );
    expect(dead).toEqual(['absente', 'autre', '/absent']);
    const many = skillReview.deadReferences(
      'skill_read("a1") skill_read("a2") skill_read("a3") skill_read("a4") skill_read("a5") skill_read("a6")',
      new Set(),
      new Set(),
    );
    expect(many).toHaveLength(5);
    expect(skillReview.deadReferences('', new Set(), new Set())).toEqual([]);
  });

  it('analyse longueur, versions, usage, références mortes et doublons', () => {
    const empty = skillReview.analyze(dataDir);
    expect(empty.items).toEqual([]);
    expect(empty.counts).toEqual({ keep: 0, improve: 0, merge: 0, archive: 0 });
    expect(skillReview.load(dataDir).lastLlmReview).toBe(null);
    artifacts.writeText(skillReview.fileOf(dataDir), '{invalide');
    expect(skillReview.load(dataDir).lastLlmReview).toBe(null);

    seedReviewFixtures();
    const analysis = skillReview.analyze(dataDir);
    const byName = (name: string) => analysis.items.find((item: any) => item.name === name);
    expect(byName('skill-long').findings.some((row: any) => row.code === 'long')).toBe(true);
    expect(byName('commande-longue').findings.some((row: any) => row.code === 'long')).toBe(true);
    expect(byName('skill-versions').findings.some((row: any) => row.code === 'many_versions')).toBe(true);
    const deadSkill = byName('refs-mortes').findings.find((row: any) => row.code === 'dead_reference');
    expect(deadSkill.message).toContain('inconnue');
    expect(deadSkill.message).toContain('/fantome');
    const deadCommand = byName('refs-command').findings.find((row: any) => row.code === 'dead_reference');
    expect(deadCommand.message).toContain('/inconnue');
    expect(deadCommand.message).not.toContain('/refs-command');
    expect(byName('refs-mortes').recommendation).toBe('improve');
    expect(byName('skill-lue').measured).toBe(true);
    expect(byName('skill-lue').findings.some((row: any) => row.code === 'unused' || row.code === 'not_measured')).toBe(false);
    expect(byName('skill-jamais-lue-mesuree').findings.some((row: any) => row.code === 'unused')).toBe(true);
    expect(byName('cmd-jamais-lancee-mesuree').findings.some((row: any) => row.code === 'unused')).toBe(true);
    expect(byName('skill-archivee').recommendation).toBe('keep');
    expect(byName('cmd-archivee').recommendation).toBe('keep');
    expect(byName('similar-a').recommendation).toBe('keep');
    expect(byName('similar-b').recommendation).toBe('merge');
    expect(byName('similar-b').mergeInto.name).toBe('similar-a');
    expect(byName('cmd-similar-a').recommendation).toBe('keep');
    expect(byName('cmd-similar-b').recommendation).toBe('merge');
    expect(byName('cmd-similar-b').mergeInto.name).toBe('cmd-similar-a');
    expect(analysis.counts.merge).toBe(2);
    expect(analysis.counts.improve).toBeGreaterThanOrEqual(3);
    expect(analysis.counts.archive).toBeGreaterThanOrEqual(1);
    expect(analysis.summary).toContain('Aucune action automatique');
    expect(byName('similar-a').usage).toEqual({ count: 0, lastAt: '' });
    expect(skillReview.deadReferences('Utilise skill_read("presente")', new Set(['presente']), new Set())).toEqual([]);
  });

  it('ajoute une revue LLM optionnelle sans appliquer d’action', async () => {
    await expect(skillReview.llmReview(dataDir, {}, null)).rejects.toThrow(/indisponible/);
    const empty = await skillReview.llmReview(dataDir, {}, { chat: vi.fn() });
    expect(empty.llm.message).toContain('Aucune compétence');
    expect(empty.llm.suggestions).toEqual([]);

    seedReviewFixtures();
    const before = skillReview.analyze(dataDir);
    const target = before.items.find((item: any) => item.name === 'skill-lue');
    const chat = vi.fn(async (options: any) => {
      expect(options.kind).toBe('skill_review');
      expect(options.messages[0].content).toContain('aucun outil');
      return {
        content: JSON.stringify([
          { kind: 'skill', id: target.id, recommendation: 'keep', reason: 'Utile et courte.' },
          { kind: 'skill', id: target.id, recommendation: 'supprimer', reason: 'Invalide.' },
          { kind: 'skill', id: 'absent', recommendation: 'archive', reason: 'Inconnu.' },
          null,
        ]),
        route: { model: 'juge-modele' },
        costUsd: 0.01,
      };
    });
    const reviewed = await skillReview.llmReview(dataDir, {}, { chat });
    expect(reviewed.llm.suggestions).toHaveLength(1);
    expect(reviewed.llm.suggestions[0]).toMatchObject({ kind: 'skill', id: target.id, recommendation: 'keep' });
    expect(reviewed.items.find((item: any) => item.id === target.id).llm).toEqual({ recommendation: 'keep', reason: 'Utile et courte.' });
    expect(reviewed.llm.costUsd).toBe(0.01);
    expect(reviewed.llm.model).toBe('juge-modele');
    expect(skillReview.load(dataDir).lastLlmReview.suggestions).toHaveLength(1);
    expect(skills.get(dataDir, target.id).status).toBe('active');

    const invalid = await skillReview.llmReview(dataDir, {}, { chat: vi.fn(async () => ({ content: 'illisible', route: {} })) });
    expect(invalid.llm.skipped).toBe('invalid_json');
    expect(invalid.llm.message).toContain('illisible');
    expect(audit.verify(dataDir).ok).toBe(true);
  });

  it('applique uniquement archivage ou fusion après clic humain', () => {
    expect(() => skillReview.apply(dataDir, { action: 'archive', kind: 'autre', id: 'x' })).toThrow(/Type/);
    expect(() => skillReview.apply(dataDir, { action: 'archive', kind: 'skill', id: '' })).toThrow(/manquant/);
    expect(() => skillReview.apply(dataDir, { action: 'inconnue', kind: 'skill', id: 'x' })).toThrow(/inconnue/);
    expect(() => skillReview.apply(dataDir, { action: 'archive', kind: 'skill', id: 'absente' })).toThrow(/introuvable/);

    const toArchive = createSkill('a-archiver', 'Méthode à archiver proprement sans suppression.');
    const archived = skillReview.apply(dataDir, { action: 'archive', kind: 'skill', id: toArchive.id });
    expect(archived.archived.status).toBe('archived');

    const cmdArchive = createCommand('cmd-a-archiver', 'Commande à archiver proprement sans suppression.');
    expect(skillReview.apply(dataDir, { action: 'archive', kind: 'command', id: cmdArchive.id }).archived.status).toBe('archived');

    const source = createSkill('fusion-source', 'Méthode source avec des étapes précises de contrôle.');
    const target = createSkill('fusion-cible', 'Méthode cible avec un contenu utile et stable.');
    expect(() => skillReview.apply(dataDir, { action: 'merge', kind: 'skill', id: source.id })).toThrow(/Cible de fusion/);
    expect(() => skillReview.apply(dataDir, { action: 'merge', kind: 'skill', id: source.id, targetId: source.id })).toThrow(/soi-même/);
    expect(() => skillReview.apply(dataDir, { action: 'merge', kind: 'skill', id: source.id, targetId: 'absente' })).toThrow(/introuvable/);
    const merged = skillReview.apply(dataDir, { action: 'merge', kind: 'skill', id: source.id, targetId: target.id });
    expect(merged.updated.body).toContain('Méthode cible');
    expect(merged.updated.body).toContain('## Fusionné depuis fusion-source');
    expect(merged.updated.body).toContain('Méthode source');
    expect(merged.updated.source).toBe('review');
    expect(merged.archived.status).toBe('archived');
    expect(() => skillReview.apply(dataDir, { action: 'merge', kind: 'skill', id: source.id, targetId: target.id })).toThrow(/actifs/);

    const cmdSource = createCommand('cmd-fusion-source', 'Commande source avec des étapes précises de contrôle.');
    const cmdTarget = createCommand('cmd-fusion-cible', 'Commande cible avec un contenu utile et stable.');
    const mergedCommand = skillReview.apply(dataDir, { action: 'merge', kind: 'command', id: cmdSource.id, targetId: cmdTarget.id });
    expect(mergedCommand.updated.template).toContain('Fusionné depuis /cmd-fusion-source');
    expect(mergedCommand.archived.status).toBe('archived');
    expect(() => skillReview.apply(dataDir, { action: 'merge', kind: 'command', id: cmdSource.id, targetId: cmdTarget.id })).toThrow(/actifs/);

    const hugeTarget = createSkill('fusion-longue-cible', 'a'.repeat(skills.MAX_BODY - 20));
    const smallSource = createSkill('fusion-longue-source', 'Méthode source courte mais suffisamment longue.');
    expect(() => skillReview.apply(dataDir, { action: 'merge', kind: 'skill', id: smallSource.id, targetId: hugeTarget.id }))
      .toThrow(/Fusion trop longue/);
    expect(skills.get(dataDir, smallSource.id).status).toBe('active');
  });
});
