import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { describe, expect, it } from 'vitest';

const require = createRequire(import.meta.url);
const store = require('../electron/store.cjs') as {
  init: (options: {
    dir: string;
    encrypt?: (value: string) => string;
    decrypt?: (value: string) => string;
  }) => { status: 'ready' | 'locked'; reason?: string; file: string };
  storageStatus: () => { locked: boolean; reason: string; file: string };
  resetLocked: () => { ok: boolean; backup: string };
  listBackups: () => {
    file: string;
    name: string;
    size: number;
    createdAt: string;
  }[];
  restoreBackup: (file: string) => {
    ok: boolean;
    file: string;
    encrypted: boolean;
    models: number;
    tasks: number;
  };
  createModel: (input: Record<string, unknown>) => { id: string; name: string };
  updateModel: (id: string, input: Record<string, unknown>) => { weight: number };
  deleteModel: (id: string) => { ok: boolean };
  listModels: () => {
    id: string;
    name: string;
    tasks_completed: number;
    avg_score: number;
    specialty: string;
    temperature: number;
    weight: number;
    status: string;
    color: string;
    created_at: string;
  }[];
  bumpModelStats: (updates: { model_id: string; score: number; won: boolean }[]) => void;
  addTask: (task: Record<string, unknown>) => Record<string, unknown>;
  listTasks: (limit?: number) => unknown[];
  saveSettings: (patch: Record<string, unknown>) => unknown;
  clearApiKey: () => unknown;
  wipe: () => { ok: boolean };
  getUsage: () => { date: string; calls: number; tokens: number };
  recordUsage: (usage: { calls?: number; tokens?: number }) => void;
  restore: (payload: unknown) => { ok: boolean; models: number; tasks: number; skipped: number };
  getSettings: () => { apiKey: string; judgeModel: string };
  exportPayload: () => Record<string, unknown>;
  dbFile: () => string;
  stats: () => { models: unknown[]; taskCount: number };
};

const encrypt = (value: string) => `enc:${Buffer.from(value, 'utf8').toString('base64')}`;
const decrypt = (value: string) =>
  Buffer.from(value.replace(/^enc:/, ''), 'base64').toString('utf8');

function freshDir(): string {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'nexus-test-'));
}

function setup() {
  const dir = freshDir();
  store.init({ dir, encrypt, decrypt });
  return dir;
}

describe('store', () => {
  it('crée un fichier de données au premier lancement', () => {
    const dir = setup();
    expect(fs.existsSync(path.join(dir, 'nexus-01-data.json'))).toBe(true);
    expect(store.stats().models).toEqual([]);
  });

  it('ajoute un modèle valide et refuse un doublon de nom', () => {
    setup();
    const model = store.createModel({
      name: 'Alpha',
      provider: 'Test',
      api_model: 'alpha-1',
    });
    expect(store.listModels()).toHaveLength(1);
    expect(() =>
      store.createModel({ name: 'alpha', provider: 'Test', api_model: 'alpha-2' }),
    ).toThrow(/déjà/);
    expect(store.deleteModel(model.id).ok).toBe(true);
    expect(store.listModels()).toHaveLength(0);
  });

  it('calcule la moyenne des scores de façon incrémentale', () => {
    setup();
    const model = store.createModel({ name: 'Beta', provider: 'Test', api_model: 'beta' });
    store.bumpModelStats([{ model_id: model.id, score: 0.8, won: true }]);
    store.bumpModelStats([{ model_id: model.id, score: 0.4, won: false }]);
    const [row] = store.listModels();
    expect(row.tasks_completed).toBe(2);
    expect(row.avg_score).toBe(0.6);
  });

  it('borne le poids lors d’une mise à jour', () => {
    setup();
    const model = store.createModel({ name: 'Gamma', provider: 'Test', api_model: 'gamma' });
    expect(store.updateModel(model.id, { weight: 42 }).weight).toBe(3);
  });

  it('chiffre tout le fichier et ne l’écrit jamais en clair', () => {
    const dir = setup();
    store.saveSettings({ apiKey: 'sk-secret-value' });
    store.addTask({
      id: 't-secret',
      prompt: 'donnee-privee',
      created_at: new Date().toISOString(),
    });
    const raw = fs.readFileSync(path.join(dir, 'nexus-01-data.json'), 'utf8');
    expect(raw).not.toContain('sk-secret-value');
    expect(raw).not.toContain('donnee-privee');
    expect(raw).toContain('"format":"nexus-enc"');
    store.init({ dir, encrypt, decrypt });
    expect(store.getSettings().apiKey).toBe('sk-secret-value');
    expect(JSON.stringify(store.listTasks(10))).toContain('donnee-privee');
  });

  it('compte les appels du jour', () => {
    setup();
    const before = store.getUsage();
    store.recordUsage({ calls: 3, tokens: 120 });
    const after = store.getUsage();
    expect(after.calls).toBe(before.calls + 3);
    expect(after.tokens).toBe(before.tokens + 120);
    expect(after.date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });

  it('restaure une sauvegarde sans reprendre la clé API', () => {
    setup();
    store.createModel({ name: 'Echo', provider: 'Test', api_model: 'echo' });
    store.addTask({
      id: 't-backup',
      prompt: 'sauvegarde',
      created_at: new Date().toISOString(),
    });
    const payload = store.exportPayload() as Record<string, unknown>;
    (payload.settings as Record<string, unknown>).apiKey = 'sk-secret-value';
    store.wipe();
    const result = store.restore(payload);
    expect(result.ok).toBe(true);
    expect(store.listModels()).toHaveLength(1);
    expect(store.stats().taskCount).toBe(1);
    expect(store.getSettings().apiKey).toBe('');
    expect(() => store.restore(null)).toThrow(/sauvegarde/i);
  });

  it('ignore les modèles invalides et les lignes incomplètes d’une sauvegarde', () => {
    setup();
    const now = new Date().toISOString();
    const base = store.exportPayload() as Record<string, unknown>;
    const payload = {
      ...base,
      settings: { ...(base.settings as Record<string, unknown>), judgeModel: 'm-noname' },
      models: [
        {
          id: 'm-good', name: 'Solide', provider: 'Test', api_model: 'solide',
          specialty: 'code', temperature: 0.4, status: 'active', weight: 1,
          tasks_completed: 2, successes: 1, avg_score: 0.7, color: '#22d3ee', created_at: now,
        },
        { id: 'm-noname', provider: 'Test', api_model: 'sans-nom' },
        { id: 'm-dup', name: 'solide', provider: 'Test', api_model: 'dup' },
        {
          id: 'm-clamp', name: 'Bruyant', provider: 'Test', api_model: 'bruyant',
          specialty: 'inconnu', temperature: 9, weight: 99, status: 'casse', created_at: 'pas-une-date',
        },
        { id: 'm-empty' },
        { id: 'm-good', name: 'Double', provider: 'Test', api_model: 'double' },
        null,
        { id: 42, name: 'Nombre', provider: 'Test', api_model: 'nombre' },
      ],
      tasks: [
        { id: 't-good', prompt: 'ok', created_at: now, scores: [{ model_id: 'm-good', name: 'Solide', score: 0.8 }] },
        { id: 't-incomplet' },
        { id: 't-sans-scores', prompt: 'sans scores', created_at: now, scores: 'casse' },
      ],
      chat: [
        { id: 'c-good', role: 'user', content: 'bonjour', created_at: now },
        { id: 'c-incomplet', role: 'user' },
      ],
      events: [
        { id: 'e-good', description: 'ok', created_at: now },
        { id: 'e-vide' },
      ],
      generations: [
        { id: 'g-good', fitness: 70, created_at: now },
        { id: 'g-vide' },
      ],
    };

    const result = store.restore(payload);
    expect(result.ok).toBe(true);
    expect(result.models).toBe(2);
    expect(result.tasks).toBe(2);
    expect(result.skipped).toBe(10);

    const models = store.listModels();
    expect(models.map((model) => model.name)).toEqual(['Solide', 'Bruyant']);
    expect(models[0].tasks_completed).toBe(2);
    expect(models[1]).toMatchObject({
      specialty: 'general',
      temperature: 1.5,
      weight: 3,
      status: 'active',
      avg_score: 0.5,
    });
    expect(models[1].created_at).not.toBe('pas-une-date');
    expect(store.stats().taskCount).toBe(2);
    expect(store.getSettings().judgeModel).toBe('');
    expect(() => store.stats()).not.toThrow();
    expect(() => store.restore({ foo: 'bar' })).toThrow(/sauvegarde/i);
  });

  it('efface toutes les données sur demande', () => {
    const dir = setup();
    store.createModel({ name: 'Delta', provider: 'Test', api_model: 'delta' });
    store.saveSettings({ apiKey: 'sk-secret-value' });
    store.addTask({
      id: 't-wipe',
      prompt: 'donnee-privee',
      created_at: new Date().toISOString(),
    });
    expect(store.wipe().ok).toBe(true);
    expect(store.listModels()).toEqual([]);
    expect(store.stats().taskCount).toBe(0);
    expect(store.getSettings().apiKey).toBe('');
    const raw = fs.readFileSync(path.join(dir, 'nexus-01-data.json'), 'utf8');
    expect(raw).not.toContain('sk-secret-value');
    expect(raw).not.toContain('donnee-privee');
    store.init({ dir, encrypt, decrypt });
    expect(store.listModels()).toEqual([]);
  });

  it('supprime la clé API sur demande', () => {
    setup();
    store.saveSettings({ apiKey: 'sk-secret-value' });
    store.clearApiKey();
    expect(store.getSettings().apiKey).toBe('');
    expect(JSON.stringify(store.exportPayload())).not.toContain('sk-secret-value');
  });

  it('retire la clé API d’un export', () => {
    setup();
    store.saveSettings({ apiKey: 'sk-secret-value' });
    const exported = JSON.stringify(store.exportPayload());
    expect(exported).not.toContain('sk-secret-value');
  });

  it('limite la taille de l’historique des tâches', () => {
    setup();
    for (let index = 0; index < 305; index += 1) {
      store.addTask({ id: `t-${index}`, prompt: `p${index}`, created_at: new Date().toISOString() });
    }
    expect(store.listTasks(400)).toHaveLength(300);
  }, 60000);

  it('garde un fichier corrompu et attend une décision', () => {
    const dir = freshDir();
    const file = path.join(dir, 'nexus-01-data.json');
    const broken = '{ceci nest pas du json';
    fs.writeFileSync(file, broken);
    const opened = store.init({ dir, encrypt, decrypt });
    expect(opened.status).toBe('locked');
    expect(opened.reason).toBe('corrupt');
    expect(fs.readFileSync(file, 'utf8')).toBe(broken);
    expect(store.listModels()).toEqual([]);
    expect(store.storageStatus().locked).toBe(true);
    expect(() =>
      store.createModel({ name: 'Après', provider: 'Test', api_model: 'apres' }),
    ).toThrow(/verrouill/);
  });

  it('conserve le fichier chiffré quand un autre compte ne peut pas le lire', () => {
    const dir = setup();
    store.createModel({ name: 'Alpha', provider: 'Test', api_model: 'alpha' });
    const file = path.join(dir, 'nexus-01-data.json');
    const before = fs.readFileSync(file);

    // Simule un autre compte Windows : le dechiffrement echoue.
    const opened = store.init({
      dir,
      encrypt,
      decrypt: () => {
        throw new Error('DPAPI: autre compte');
      },
    });
    expect(opened.status).toBe('locked');
    expect(opened.reason).toBe('decrypt');
    expect(fs.readFileSync(file).equals(before)).toBe(true);
    expect(store.listModels()).toEqual([]);
    expect(() => store.recordUsage({ calls: 1 })).toThrow(/verrouill/);

    // L'utilisateur choisit une base vide : une copie intacte est gardée.
    const reset = store.resetLocked();
    expect(fs.existsSync(reset.backup)).toBe(true);
    expect(fs.readFileSync(reset.backup).equals(before)).toBe(true);
    expect(store.listModels()).toEqual([]);
    expect(store.storageStatus().locked).toBe(false);

    // Retour au compte d'origine : la sauvegarde se recharge sans perte.
    fs.writeFileSync(file, fs.readFileSync(reset.backup));
    const reopened = store.init({ dir, encrypt, decrypt });
    expect(reopened.status).toBe('ready');
    expect(store.listModels()).toHaveLength(1);
  });

  it('restaure la copie chiffrée depuis l’application après une base vide', () => {
    const dir = setup();
    store.saveSettings({ apiKey: 'sk-secret-value' });
    store.createModel({ name: 'Sauvee', provider: 'Test', api_model: 'sauvee' });
    store.addTask({
      id: 't-copie',
      prompt: 'donnee-conservee',
      created_at: new Date().toISOString(),
    });

    // Le compte ne peut plus lire le fichier : l'utilisateur démarre une base vide.
    const locked = store.init({
      dir,
      encrypt,
      decrypt: () => {
        throw new Error('DPAPI: autre compte');
      },
    });
    expect(locked.status).toBe('locked');
    const reset = store.resetLocked();
    expect(store.listModels()).toEqual([]);
    const backups = store.listBackups();
    expect(backups).toHaveLength(1);
    expect(backups[0].file).toBe(reset.backup);
    expect(backups[0].size).toBeGreaterThan(0);

    // Retour au compte d'origine : l'application restaure la copie elle-même.
    store.init({ dir, encrypt, decrypt });
    expect(store.restoreBackup(reset.backup)).toMatchObject({
      ok: true,
      encrypted: true,
      models: 1,
      tasks: 1,
    });
    expect(store.listModels().map((model) => model.name)).toEqual(['Sauvee']);
    expect(store.stats().taskCount).toBe(1);
    expect(store.getSettings().apiKey).toBe('sk-secret-value');

    // Le fichier principal garde la base restaurée après un redémarrage.
    store.init({ dir, encrypt, decrypt });
    expect(store.listModels()).toHaveLength(1);
    expect(store.stats().taskCount).toBe(1);
    expect(() => store.restoreBackup(path.join(dir, 'nexus-01-data.json'))).toThrow(
      /sauvegarde/i,
    );
  });
});
