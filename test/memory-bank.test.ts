/* eslint-disable @typescript-eslint/no-explicit-any */
import { afterEach, describe, expect, it } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { createRealCrypto } from './helpers/backend-fixtures';

const require = createRequire(import.meta.url);
const artifacts = require('../electron/artifacts.cjs') as any;
const memoryBank = require('../electron/memory-bank.cjs') as any;
const projectMemory = require('../electron/project-memory.cjs') as any;
const evolution = require('../electron/evolution.cjs') as any;
const tempDirs: string[] = [];

function tempDir(prefix = 'nexus-bank-'): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
  tempDirs.push(dir);
  return dir;
}

async function setup(): Promise<string> {
  const dir = tempDir();
  const bridge = createRealCrypto();
  const result = await artifacts.init({
    dir,
    encrypt: bridge.encrypt,
    decrypt: bridge.decrypt,
  });
  if (!result?.ok) throw new Error('Initialisation des artefacts impossible pour le test.');
  return dir;
}

afterEach(() => {
  artifacts.reset?.();
  for (const dir of tempDirs.splice(0)) {
    try {
      fs.rmSync(dir, { recursive: true, force: true });
    } catch {
      // Dossier temporaire déjà supprimé.
    }
  }
});

describe('mémoire apprenante locale inspirée de Hindsight', () => {
  it('retient, déduplique et masque les secrets avant stockage', async () => {
    const dataDir = await setup();
    const first = memoryBank.retain(dataDir, {
      type: 'experience',
      content: 'Tâche code réussie avec cle sk-abcdefghijklmnopqrstuvwxyz',
      context: 'Connexion Authorization: Bearer abcdefghijklmnop',
      metadata: { kind: 'task', outcome: 'success', topic: 'tâches:code', model: 'Alpha' },
    });
    expect(first.redacted).toBe(true);
    expect(first.memory.content).not.toContain('sk-abcdefghijklmnopqrstuvwxyz');
    expect(first.memory.content).toContain('[MASQUÉ');
    expect(first.memory.context).not.toContain('abcdefghijklmnop');

    const duplicate = memoryBank.retain(dataDir, {
      type: 'experience',
      content: 'Tâche code réussie avec cle [MASQUÉ:clé API]',
      context: 'Connexion Authorization: Bearer [MASQUÉ:jeton]',
      metadata: { kind: 'task', outcome: 'success', topic: 'tâches:code', model: 'Alpha' },
    });
    expect(duplicate.unchanged).toBe(true);

    const raw = fs.readFileSync(path.join(dataDir, 'memory-bank.json'), 'utf8');
    expect(raw).toContain('NEXUSSEAL1:');
    expect(raw).not.toContain('sk-abcdefghijklmnopqrstuvwxyz');
  });

  it('consolide les observations avec preuves et compte les réussites', async () => {
    const dataDir = await setup();
    for (const [index, outcome] of ['success', 'success', 'error'].entries()) {
      memoryBank.retain(dataDir, {
        type: 'experience',
        content: `Tâche code ${index} ${outcome}`,
        topic: 'tâches:code',
        metadata: { kind: 'task', outcome, topic: 'tâches:code', model: index === 2 ? 'Beta' : 'Alpha' },
        timestamp: new Date(Date.UTC(2026, 11, 20 + index)).toISOString(),
      });
    }
    const status = memoryBank.status(dataDir);
    const observation = status.observations.find((row: any) => row.topic === 'tâches:code');
    expect(observation).toBeTruthy();
    expect(observation.kind).toBe('experience');
    expect(observation.proofCount).toBe(3);
    expect(observation.support).toBe(2);
    expect(observation.contradict).toBe(1);
    expect(observation.statement).toContain('2 réussite(s) sur 3');
    expect(observation.evidence).toHaveLength(3);
    expect(observation.evidence[0].quote).toContain('Tâche code');

    const model = status.models.find((row: any) => row.id === 'success-patterns');
    expect(model.answer).toContain('tâches:code');
    expect(model.answer).toContain('Alpha');
  });

  it('rappelle par mots-clés, graphe et récence avec fusion de rangs', async () => {
    const dataDir = await setup();
    memoryBank.retain(dataDir, {
      type: 'world',
      content: 'Les rapports doivent rester dans le dossier Rapports.',
      topic: 'projet:règles',
      metadata: { kind: 'project', outcome: 'fact', scope: 'règles' },
      timestamp: '2026-12-01T10:00:00.000Z',
    });
    memoryBank.retain(dataDir, {
      type: 'experience',
      content: 'Tâche code réussie sur le visualiseur Three.js.',
      topic: 'tâches:code',
      metadata: { kind: 'task', outcome: 'success', topic: 'tâches:code', model: 'Alpha' },
      timestamp: '2026-12-24T10:00:00.000Z',
    });
    const result = memoryBank.recall(dataDir, 'Où mettre les rapports ?');
    expect(result.memories[0].content).toContain('dossier Rapports');
    expect(result.totals.memories).toBeGreaterThanOrEqual(2);

    const dated = memoryBank.recall(dataDir, 'rapports', { since: '2026-12-20' });
    expect(dated.memories.every((row: any) => row.content.includes('visualiseur'))).toBe(true);
    expect(() => memoryBank.recall(dataDir, '   ')).toThrow(/obligatoire/i);
  });

  it('réfléchit localement avec preuves et traits de disposition', async () => {
    const dataDir = await setup();
    memoryBank.retain(dataDir, {
      type: 'experience',
      content: 'Tâche code réussie avec Alpha.',
      topic: 'tâches:code',
      metadata: { kind: 'task', outcome: 'success', topic: 'tâches:code', model: 'Alpha' },
    });
    const before = memoryBank.reflect(dataDir, 'Comment réussir les tâches de code ?');
    expect(before.answer).toContain('Ce que les preuves indiquent');
    expect(before.answer).toContain('tâches:code');
    expect(before.answer).toContain('Prudence');
    expect(before.evidence.length).toBeGreaterThan(0);

    memoryBank.setDisposition(dataDir, { skepticism: 0.9, literalism: 0.9, empathy: 0.9 });
    const after = memoryBank.reflect(dataDir, 'Comment réussir les tâches de code ?');
    expect(after.traits.skepticism).toBe(0.9);
    expect(after.answer).toContain('Je tiens compte de votre contexte');
    expect(after.answer).toContain('«');
    expect(() => memoryBank.setDisposition(dataDir, { empathy: 2 })).toThrow(/entre 0 et 1/i);
  });

  it('isole les banques et gère les modèles mentaux personnalisés', async () => {
    const dataDir = await setup();
    memoryBank.retain(dataDir, { bankId: 'projet-a', type: 'world', content: 'Fait secret de la banque A' });
    memoryBank.retain(dataDir, { bankId: 'projet-b', type: 'world', content: 'Fait de la banque B' });
    const recallA = memoryBank.recall(dataDir, 'Fait', { bankId: 'projet-a' });
    expect(recallA.memories).toHaveLength(1);
    expect(recallA.memories[0].content).toContain('banque A');
    const recallB = memoryBank.recall(dataDir, 'Fait', { bankId: 'projet-b' });
    expect(recallB.memories[0].content).toContain('banque B');

    const defined = memoryBank.defineModel(dataDir, {
      bankId: 'projet-a',
      name: 'Question test',
      question: 'Quel fait est retenu ?',
    });
    expect(defined.model.id).toMatch(/^model-/);
    expect(defined.model.answer).toContain('Fait secret');
    expect(defined.status.models.length).toBe(memoryBank.DEFAULT_MODELS.length + 1);

    const unrelated = memoryBank.defineModel(dataDir, {
      bankId: 'projet-a',
      name: 'Question sans rapport',
      question: 'Quelle est la couleur du ciel martien ?',
    });
    expect(unrelated.model.sources).toBe(0);
    expect(unrelated.model.answer).toMatch(/aucune preuve pertinente/i);
    expect(unrelated.model.answer).not.toContain('Fait secret');
    const storedUnrelated = unrelated.status.models.find((row: any) => row.id === unrelated.model.id);
    expect(storedUnrelated.answer).toMatch(/aucune preuve pertinente/i);
    expect(storedUnrelated.sources).toBe(0);
    expect(unrelated.status.models.length).toBe(memoryBank.DEFAULT_MODELS.length + 2);
    expect(() => memoryBank.defineModel(dataDir, { bankId: 'projet-a', question: 'Quel fait est retenu ?' })).toThrow(/existe déjà/i);
    expect(() => memoryBank.retain(dataDir, { bankId: 'Banque invalide !', content: 'x' })).toThrow(/invalide/i);
  });

  it('synchronise les notes projet actives comme faits monde et les retire si expirées', async () => {
    const dataDir = await setup();
    const active = projectMemory.add(dataDir, { text: 'Toujours répondre en français.', scope: 'style', confidence: 0.9 });
    const temp = projectMemory.add(dataDir, { text: 'Note temporaire.', scope: 'test', expiresAt: '2020-01-01T00:00:00.000Z' });
    const status = memoryBank.status(dataDir);
    expect(status.observations.some((row: any) => row.statement.includes('Toujours répondre en français'))).toBe(true);
    expect(status.observations.some((row: any) => row.statement.includes('Note temporaire'))).toBe(false);
    const model = status.models.find((row: any) => row.id === 'project-rules');
    expect(model.answer).toContain('Toujours répondre en français');
    expect(model.sources).toBe(1);

    projectMemory.remove(dataDir, active.id);
    projectMemory.remove(dataDir, temp.id);
    const after = memoryBank.status(dataDir);
    expect(after.memoryCount).toBe(0);
    expect(after.models.find((row: any) => row.id === 'project-rules').sources).toBe(0);
  });

  it('enrichit le contexte du prompt sans le dépasser et journalise les expériences', async () => {
    const dataDir = await setup();
    const task = {
      id: 'task-1',
      prompt: 'Génère un rapport sur le visualiseur 3D.',
      category: 'code',
      status: 'completed',
      best_model: 'Alpha',
      consensus_response: 'Rapport rédigé.',
      created_at: '2026-12-24T10:00:00.000Z',
    };
    memoryBank.recordTask(dataDir, task);
    memoryBank.recordChat(
      dataDir,
      { id: 'u1', content: 'Parle-moi des rapports.', created_at: '2026-12-24T10:01:00.000Z' },
      { id: 'a1', content: 'Les rapports sont dans le dossier Rapports.', created_at: '2026-12-24T10:01:01.000Z' },
    );
    memoryBank.recordAgent(dataDir, {
      runId: 'run-1',
      prompt: 'Vérifie le dossier.',
      reply: 'Dossier vérifié.',
      status: 'done',
      model: 'Agent A',
      steps: 2,
      startedAt: '2026-12-24T10:02:00.000Z',
    });
    await memoryBank.flush();
    const context = memoryBank.promptContext(dataDir, 'rapport visualiseur', 600);
    expect(context).toContain('Mémoire apprenante locale');
    expect(context).toContain('Modèles mentaux établis');
    expect(context.length).toBeLessThanOrEqual(600);
    const result = memoryBank.recall(dataDir, 'dossier');
    expect(result.memories.some((row: any) => row.metadata.kind === 'chat')).toBe(true);
    expect(result.memories.some((row: any) => row.metadata.kind === 'agent')).toBe(true);
  });

  it('n’injecte pas les échanges d’une ancienne conversation dans un nouveau chat', async () => {
    const dataDir = await setup();
    memoryBank.recordChat(
      dataDir,
      { id: 'u-old', content: 'Code secret ancien chat zeta', conversation_id: 'conv-ancienne', created_at: '2026-12-24T10:00:00.000Z' },
      { id: 'a-old', content: 'Réponse ancienne zeta', conversation_id: 'conv-ancienne', created_at: '2026-12-24T10:00:01.000Z' },
    );
    await memoryBank.flush();
    const fresh = memoryBank.promptContext(dataDir, 'code secret zeta', 1200, { conversationId: 'conv-nouvelle' });
    expect(fresh).not.toContain('zeta');
    const same = memoryBank.promptContext(dataDir, 'code secret zeta', 1200, { conversationId: 'conv-ancienne' });
    expect(same).toContain('zeta');
    expect(memoryBank.recall(dataDir, 'zeta').memories.some((row: any) => row.metadata.kind === 'chat')).toBe(true);
  });

  it('enregistre les décisions d’auto-évolution sans casser le cycle existant', async () => {
    const dataDir = await setup();
    memoryBank.recordEvolution(dataDir, { outcome: 'success', actionType: 'set_setting', title: 'Augmenter les étapes' });
    memoryBank.recordEvolution(dataDir, { outcome: 'rollback', actionType: 'set_setting', title: 'Retirer le réglage' });
    const status = memoryBank.status(dataDir);
    const obs = status.observations.find((row: any) => row.topic === 'auto-évolution');
    expect(obs.proofCount).toBe(2);
    expect(obs.support).toBe(1);
    expect(obs.contradict).toBe(1);
    const model = status.models.find((row: any) => row.id === 'evolution');
    expect(model.answer.toLowerCase()).toContain('auto-évolution');
    expect(evolution.status(dataDir, {}).enabled).toBe(false);
  });
});
