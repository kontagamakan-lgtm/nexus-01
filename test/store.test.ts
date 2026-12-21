import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { describe, expect, it } from 'vitest';
import { createFileBackedCrypto, createRealCrypto } from './helpers/backend-fixtures';

const require = createRequire(import.meta.url);
type DecryptReturn = string | { result: string; shouldReEncrypt?: boolean };
const realCrypto = createRealCrypto();
const store = require('../electron/store.cjs') as {
  init: (options: {
    dir: string;
    encrypt?: (value: string) => string | Promise<string>;
    decrypt?: (value: string) => DecryptReturn | Promise<DecryptReturn>;
  }) => Promise<{ status: 'ready' | 'locked'; reason?: string; file: string }>;
  storageStatus: () => {
    locked: boolean;
    reason: string;
    file: string | null;
    writeError: { message: string; at: string } | null;
  };
  setStatusListener: (
    listener: ((status: { writeError: { message: string; at: string } | null }) => void) | null,
  ) => void;
  retryWrite: () => { writeError: { message: string; at: string } | null };
  resetLocked: () => Promise<{ ok: boolean; backup: string }>;
  listBackups: () => {
    file: string;
    name: string;
    size: number;
    createdAt: string;
  }[];
  restoreBackup: (file: string) => Promise<{
    ok: boolean;
    file: string;
    encrypted: boolean;
    models: number;
    tasks: number;
  }>;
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
  wipe: (options?: { removeBackups?: boolean }) => Promise<{ ok: boolean; removed: string[]; failed: string[] }>;
  beginRestore: () => void;
  endRestore: () => void;
  getUsage: () => { date: string; calls: number; tokens: number };
  recordUsage: (usage: { calls?: number; tokens?: number }) => void;
  restore: (payload: unknown) => Promise<{ ok: boolean; models: number; tasks: number; skipped: number }>;
  getSettings: () => { apiKey: string; judgeModel: string; judgePassThreshold: number };
  exportPayload: () => Record<string, unknown>;
  writeExport: (file: string) => Promise<{ file: string; encrypted: boolean }>;
  dbFile: () => string;
  flush: () => Promise<void>;
  redactedSettings: () => {
    brainLimitMb: number;
    judgePassThreshold: number;
    obsidianEnabled: boolean;
    obsidianVault: string;
    onboardingDone: boolean;
  };
  stats: () => {
    models: unknown[];
    taskCount: number;
    settings: { brainLimitMb: number; obsidianVault: string };
    storage: { writeError: { message: string; at: string } | null };
  };
};

const encrypt = realCrypto.encrypt;
const decrypt = realCrypto.decrypt;

function freshDir(): string {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'nexus-test-'));
}

async function setup(): Promise<string> {
  const dir = freshDir();
  await store.init({ dir, encrypt, decrypt });
  return dir;
}

describe('store', () => {
  it('crée un fichier de données au premier lancement', async () => {
    const dir = await setup();
    expect(fs.existsSync(path.join(dir, 'nexus-01-data.json'))).toBe(true);
    expect(store.stats().models).toEqual([]);
    expect(store.redactedSettings().brainLimitMb).toBe(500);
    expect(store.getSettings().judgePassThreshold).toBe(50);
    expect(store.redactedSettings().judgePassThreshold).toBe(50);
  });

  it('enregistre le seuil de réussite du juge et le conserve après rechargement', async () => {
    const dir = await setup();
    expect(store.redactedSettings().judgePassThreshold).toBe(50);
    store.saveSettings({ judgePassThreshold: 65 });
    expect(store.getSettings().judgePassThreshold).toBe(65);
    expect(store.redactedSettings().judgePassThreshold).toBe(65);
    await store.flush();
    await store.init({ dir, encrypt, decrypt });
    expect(store.redactedSettings().judgePassThreshold).toBe(65);
    store.saveSettings({ judgePassThreshold: 0 });
    expect(store.redactedSettings().judgePassThreshold).toBe(0);
  });

  it('enregistre le dossier et la limite d’espace du cerveau', async () => {
    const dir = await setup();
    const vault = path.join(dir, 'cerveau');
    store.saveSettings({
      obsidianEnabled: true,
      obsidianVault: vault,
      brainLimitMb: 2048,
    });
    expect(store.redactedSettings().brainLimitMb).toBe(2048);
    expect(store.redactedSettings().obsidianEnabled).toBe(true);
    expect(store.redactedSettings().obsidianVault).toBe(vault);
    expect(store.stats().settings.brainLimitMb).toBe(2048);

    await store.flush();
    await store.init({ dir, encrypt, decrypt });
    expect(store.redactedSettings().brainLimitMb).toBe(2048);
    expect(store.redactedSettings().obsidianVault).toBe(vault);
  });

  it('attend les écritures asynchrones avec flush sans laisser de fichier temporaire', async () => {
    const dir = await setup();
    store.addTask({
      id: 't-flush',
      prompt: 'ecriture differee',
      created_at: new Date().toISOString(),
    });
    await store.flush();
    expect(fs.readdirSync(dir).filter((name) => name.includes('.tmp-'))).toEqual([]);
    await store.init({ dir, encrypt, decrypt });
    expect(store.listTasks(10)).toHaveLength(1);
  });

  it('signale une écriture asynchrone en échec et permet de réessayer', async () => {
    const dir = await setup();
    const file = path.join(dir, 'nexus-01-data.json');
    const reported: ({ message: string } | null)[] = [];
    store.setStatusListener((status) => reported.push(status.writeError));
    // Un fichier réel protégé en lecture empêche le renommage atomique sous Windows.
    fs.chmodSync(file, 0o444);
    try {
      store.addTask({
        id: 't-erreur-ecriture',
        prompt: 'a garder apres erreur',
        created_at: new Date().toISOString(),
      });
      await store.flush();
      const error = store.storageStatus().writeError?.message || '';
      expect(error).toMatch(/EPERM|EACCES|permission/i);
      expect(store.stats().storage.writeError?.message).toBe(error);
      expect(reported.at(-1)?.message).toBe(error);

      fs.chmodSync(file, 0o666);
      store.retryWrite();
      await store.flush();
      expect(store.storageStatus().writeError).toBeNull();
      expect(reported.at(-1)).toBeNull();

      await store.init({ dir, encrypt, decrypt });
      const saved = store.listTasks(10);
      expect(saved).toHaveLength(1);
      expect((saved[0] as { prompt: string }).prompt).toBe('a garder apres erreur');
    } finally {
      try {
        fs.chmodSync(file, 0o666);
      } catch {
        // Fichier déjà supprimé.
      }
      await store.flush();
      store.setStatusListener(null);
    }
  });

  it('ajoute un modèle valide et refuse un doublon de nom', async () => {
    await setup();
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

  it('calcule la moyenne des scores de façon incrémentale', async () => {
    await setup();
    const model = store.createModel({ name: 'Beta', provider: 'Test', api_model: 'beta' });
    store.bumpModelStats([{ model_id: model.id, score: 0.8, won: true }]);
    store.bumpModelStats([{ model_id: model.id, score: 0.4, won: false }]);
    const [row] = store.listModels();
    expect(row.tasks_completed).toBe(2);
    expect(row.avg_score).toBe(0.6);
  });

  it('borne le poids lors d’une mise à jour', async () => {
    await setup();
    const model = store.createModel({ name: 'Gamma', provider: 'Test', api_model: 'gamma' });
    expect(store.updateModel(model.id, { weight: 42 }).weight).toBe(3);
  });

  it('chiffre tout le fichier et ne l’écrit jamais en clair', async () => {
    const dir = await setup();
    store.saveSettings({ apiKey: 'sk-secret-value' });
    store.addTask({
      id: 't-secret',
      prompt: 'donnee-privee',
      created_at: new Date().toISOString(),
    });
    await store.flush();
    const raw = fs.readFileSync(path.join(dir, 'nexus-01-data.json'), 'utf8');
    expect(raw).not.toContain('sk-secret-value');
    expect(raw).not.toContain('donnee-privee');
    expect(raw).toContain('"format":"nexus-enc"');
    await store.init({ dir, encrypt, decrypt });
    expect(store.getSettings().apiKey).toBe('sk-secret-value');
    expect(JSON.stringify(store.listTasks(10))).toContain('donnee-privee');
  });

  it('réécrit les données avec le nouveau chiffrement quand Electron le demande', async () => {
    const dir = freshDir();
    const oldCrypto = createRealCrypto(undefined, 'rtold');
    const newCrypto = createRealCrypto(undefined, 'rtnew');
    await store.init({ dir, encrypt: oldCrypto.encrypt, decrypt: oldCrypto.decrypt });
    store.saveSettings({ apiKey: 'sk-secret-value' });
    store.addTask({
      id: 't-rotation',
      prompt: 'donnee-privee',
      created_at: new Date().toISOString(),
    });
    await store.flush();

    const file = path.join(dir, 'nexus-01-data.json');
    const before = JSON.parse(fs.readFileSync(file, 'utf8')) as { payload: string };
    expect(before.payload.startsWith('rtold.')).toBe(true);

    const decryptWithRotation = async (value: string) => {
      if (value.startsWith('rtold.')) {
        return { result: await oldCrypto.decrypt(value), shouldReEncrypt: true };
      }
      if (value.startsWith('rtnew.')) {
        return { result: await newCrypto.decrypt(value), shouldReEncrypt: false };
      }
      throw new Error('chiffrement inconnu');
    };

    const opened = await store.init({
      dir,
      encrypt: newCrypto.encrypt,
      decrypt: decryptWithRotation,
    });
    expect(opened.status).toBe('ready');
    expect(store.getSettings().apiKey).toBe('sk-secret-value');
    expect((store.listTasks(1)[0] as { prompt: string }).prompt).toBe('donnee-privee');

    const raw = fs.readFileSync(file, 'utf8');
    const stored = JSON.parse(raw) as { format: string; payload: string };
    expect(stored.format).toBe('nexus-enc');
    expect(stored.payload.startsWith('rtnew.')).toBe(true);
    const inner = JSON.parse(await newCrypto.decrypt(stored.payload)) as {
      settings: { apiKey: string; apiKeyCipher: string };
    };
    expect(inner.settings.apiKey).toBe('');
    expect(inner.settings.apiKeyCipher.startsWith('rtnew.')).toBe(true);
    expect(await newCrypto.decrypt(inner.settings.apiKeyCipher)).toBe('sk-secret-value');
    expect(raw).not.toContain('sk-secret-value');
    expect(raw).not.toContain('donnee-privee');

    const reopened = await store.init({
      dir,
      encrypt: newCrypto.encrypt,
      decrypt: async (value) => {
        if (!value.startsWith('rtnew.')) throw new Error('ancien chiffrement');
        return { result: await newCrypto.decrypt(value), shouldReEncrypt: false };
      },
    });
    expect(reopened.status).toBe('ready');
    expect(store.getSettings().apiKey).toBe('sk-secret-value');
  });

  it('compte les appels du jour', async () => {
    await setup();
    const before = store.getUsage();
    store.recordUsage({ calls: 3, tokens: 120 });
    const after = store.getUsage();
    expect(after.calls).toBe(before.calls + 3);
    expect(after.tokens).toBe(before.tokens + 120);
    expect(after.date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });

  it('restaure une sauvegarde sans reprendre la clé API', async () => {
    await setup();
    store.createModel({ name: 'Echo', provider: 'Test', api_model: 'echo' });
    store.addTask({
      id: 't-backup',
      prompt: 'sauvegarde',
      created_at: new Date().toISOString(),
    });
    const payload = store.exportPayload() as Record<string, unknown>;
    (payload.settings as Record<string, unknown>).apiKey = 'sk-secret-value';
    await store.wipe();
    const result = await store.restore(payload);
    expect(result.ok).toBe(true);
    expect(store.listModels()).toHaveLength(1);
    expect(store.stats().taskCount).toBe(1);
    expect(store.getSettings().apiKey).toBe('');
    await expect(store.restore(null)).rejects.toThrow(/sauvegarde/i);
  });

  it('ignore les modèles invalides et les lignes incomplètes d’une sauvegarde', async () => {
    await setup();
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

    const result = await store.restore(payload);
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
    await expect(store.restore({ foo: 'bar' })).rejects.toThrow(/sauvegarde/i);
  });

  it('efface toutes les données sur demande', async () => {
    const dir = await setup();
    store.createModel({ name: 'Delta', provider: 'Test', api_model: 'delta' });
    store.saveSettings({ apiKey: 'sk-secret-value' });
    store.addTask({
      id: 't-wipe',
      prompt: 'donnee-privee',
      created_at: new Date().toISOString(),
    });
    expect((await store.wipe()).ok).toBe(true);
    expect(store.listModels()).toEqual([]);
    expect(store.stats().taskCount).toBe(0);
    expect(store.getSettings().apiKey).toBe('');
    const raw = fs.readFileSync(path.join(dir, 'nexus-01-data.json'), 'utf8');
    expect(raw).not.toContain('sk-secret-value');
    expect(raw).not.toContain('donnee-privee');
    await store.init({ dir, encrypt, decrypt });
    expect(store.listModels()).toEqual([]);
  });

  it('efface tous les artefacts et garde les copies de secours', async () => {
    const dir = await setup();
    store.createModel({ name: 'Echo', provider: 'Test', api_model: 'echo' });
    await store.flush();
    const dirs = ['agent-runs', 'traces', 'audit', 'backups', 'browser-shots', 'transactions'];
    const files = [
      'project-memory.json',
      'proposals.json',
      'schedules.json',
      'metrics.jsonl',
      'budget.json',
      'evolution.json',
      'autonomy.json',
      'notifications.json',
      'doc-index.sqlite',
      'doc-index.sqlite-wal',
      'doc-index.sqlite-shm',
      'doc-index.json',
      'vault.enc',
      'vault-audit.jsonl',
      'vault-backup-test.enc',
      'nexus-01.log',
      'nexus-01.log.old',
      'proposals.json.tmp-123',
      'nexus-01-data.json.tmp-123',
    ];
    for (const name of dirs) {
      fs.mkdirSync(path.join(dir, name), { recursive: true });
      fs.writeFileSync(path.join(dir, name, 'trace.txt'), 'donnee-privee');
    }
    for (const name of files) {
      fs.writeFileSync(path.join(dir, name), 'donnee-privee');
    }
    const recovery = `${store.dbFile()}.sauvegarde-test`;
    fs.copyFileSync(store.dbFile(), recovery);
    const result = await store.wipe();
    expect(result.ok).toBe(true);
    expect(result.failed).toEqual([]);
    expect(result.removed).toContain('nexus-01.log');
    for (const name of [...dirs, ...files]) {
      expect(fs.existsSync(path.join(dir, name))).toBe(false);
    }
    expect(store.listModels()).toEqual([]);
    expect(fs.existsSync(recovery)).toBe(true);
    const main = fs.readFileSync(path.join(dir, 'nexus-01-data.json'), 'utf8');
    expect(main).not.toContain('Echo');
  });

  it('efface aussi les copies de secours locales sur demande', async () => {
    const dir = await setup();
    store.createModel({ name: 'Echo', provider: 'Test', api_model: 'echo' });
    await store.flush();
    const first = `${store.dbFile()}.sauvegarde-test-1`;
    const second = `${store.dbFile()}.sauvegarde-test-2`;
    fs.copyFileSync(store.dbFile(), first);
    fs.copyFileSync(store.dbFile(), second);
    const stranger = path.join(dir, 'autre-fichier-sauvegarde-test');
    fs.writeFileSync(stranger, 'garder');
    const result = await store.wipe({ removeBackups: true });
    expect(result.ok).toBe(true);
    expect(result.failed).toEqual([]);
    expect(fs.existsSync(first)).toBe(false);
    expect(fs.existsSync(second)).toBe(false);
    expect(result.removed).toContain('nexus-01-data.json.sauvegarde-test-1');
    expect(fs.existsSync(stranger)).toBe(true);
    expect(store.listBackups()).toEqual([]);
  });

  it('ignore les écritures pendant une restauration', async () => {
    const dir = await setup();
    store.createModel({ name: 'Avant', provider: 'Test', api_model: 'avant' });
    await store.flush();
    store.beginRestore();
    store.saveSettings({ apiKey: 'sk-pendant-restauration' });
    store.addTask({
      id: 't-pendant',
      prompt: 'pendant',
      created_at: new Date().toISOString(),
    });
    await store.flush();
    store.endRestore();
    await store.flush();
    await store.init({ dir, encrypt, decrypt });
    expect(store.getSettings().apiKey).toBe('');
    expect(store.stats().taskCount).toBe(0);
    expect(store.listModels().map((model) => model.name)).toEqual(['Avant']);
  });

  it('supprime la clé API sur demande', async () => {
    await setup();
    store.saveSettings({ apiKey: 'sk-secret-value' });
    store.clearApiKey();
    expect(store.getSettings().apiKey).toBe('');
    expect(JSON.stringify(store.exportPayload())).not.toContain('sk-secret-value');
  });

  it('retire la clé API d’un export', async () => {
    await setup();
    store.saveSettings({ apiKey: 'sk-secret-value' });
    const exported = JSON.stringify(store.exportPayload());
    expect(exported).not.toContain('sk-secret-value');
  });

  it('chiffre l’export, l’écrit de façon atomique et le restaure', async () => {
    const dir = await setup();
    store.saveSettings({ apiKey: 'sk-secret-value' });
    store.createModel({ name: 'Exportee', provider: 'Test', api_model: 'exportee' });
    store.addTask({
      id: 't-export',
      prompt: 'donnee-export-privee',
      created_at: new Date().toISOString(),
    });
    await store.flush();
    const target = path.join(dir, 'export.json');
    const result = await store.writeExport(target);
    expect(result).toMatchObject({ file: target, encrypted: true });
    const raw = fs.readFileSync(target, 'utf8');
    expect(raw).toContain('"format":"nexus-enc"');
    expect(raw).not.toContain('sk-secret-value');
    expect(raw).not.toContain('donnee-export-privee');
    expect(raw).not.toContain('Exportee');
    expect(fs.readdirSync(dir).filter((name) => name.startsWith('export.json.tmp-'))).toEqual([]);

    await store.wipe();
    const restored = await store.restore(JSON.parse(raw));
    expect(restored).toMatchObject({ ok: true, models: 1, tasks: 1 });
    expect(store.listModels().map((model) => model.name)).toEqual(['Exportee']);
    expect(store.stats().taskCount).toBe(1);
    expect(store.getSettings().apiKey).toBe('');
  });

  it('garde l’ancien export et nettoie le temporaire si l’écriture échoue', async () => {
    const dir = await setup();
    const target = path.join(dir, 'export.json');
    fs.writeFileSync(target, 'ancien-export', 'utf8');
    // Le fichier réel en lecture seule fait échouer le renommage atomique sous Windows.
    fs.chmodSync(target, 0o444);
    try {
      await expect(store.writeExport(target)).rejects.toThrow(/EPERM|EACCES|permission/i);
      expect(fs.readFileSync(target, 'utf8')).toBe('ancien-export');
      expect(fs.readdirSync(dir).filter((name) => name.startsWith('export.json.tmp-'))).toEqual([]);
    } finally {
      fs.chmodSync(target, 0o666);
    }
  });

  it('refuse d’écrire le stockage et l’export en clair sans chiffrement', async () => {
    const dir = freshDir();
    const opened = await store.init({ dir });
    expect(opened.status).toBe('ready');
    store.saveSettings({ apiKey: 'sk-secret-value' });
    store.createModel({ name: 'SansChiffrement', provider: 'Test', api_model: 'clair' });
    await store.flush();
    expect(fs.existsSync(path.join(dir, 'nexus-01-data.json'))).toBe(false);
    expect(store.storageStatus().writeError?.message).toMatch(/chiffrement/i);
    expect(store.getSettings().apiKey).toBe('sk-secret-value');
    const target = path.join(dir, 'export-clair.json');
    await expect(store.writeExport(target)).rejects.toThrow(/chiffrement/i);
    expect(fs.existsSync(target)).toBe(false);
  });

  it('réécrit un ancien fichier en clair dès que le chiffrement est disponible', async () => {
    const dir = freshDir();
    const file = path.join(dir, 'nexus-01-data.json');
    fs.writeFileSync(
      file,
      JSON.stringify({
        version: 1,
        settings: { apiKey: 'sk-ancien-secret' },
        tasks: [
          {
            id: 't-ancien',
            prompt: 'ancienne-donnee-privee',
            created_at: new Date().toISOString(),
          },
        ],
        models: [],
        chat: [],
        events: [],
        generations: [],
      }),
    );
    const opened = await store.init({ dir, encrypt, decrypt });
    expect(opened.status).toBe('ready');
    const raw = fs.readFileSync(file, 'utf8');
    expect(raw).toContain('"format":"nexus-enc"');
    expect(raw).not.toContain('sk-ancien-secret');
    expect(raw).not.toContain('ancienne-donnee-privee');
    expect(store.getSettings().apiKey).toBe('sk-ancien-secret');
    expect(store.listTasks(10)).toHaveLength(1);
  });

  it('garde les données en mémoire et ne les écrit pas en clair si le chiffrement échoue', async () => {
    const dir = freshDir();
    const keyFile = path.join(freshDir(), 'cle-chiffrement.bin');
    const bridge = createFileBackedCrypto(keyFile);
    await store.init({ dir, encrypt: bridge.encrypt, decrypt: bridge.decrypt });
    store.saveSettings({ apiKey: 'sk-secret-value' });
    store.createModel({ name: 'Avant', provider: 'Test', api_model: 'avant' });
    await store.flush();
    const file = path.join(dir, 'nexus-01-data.json');
    const before = fs.readFileSync(file, 'utf8');

    bridge.removeKey();
    store.addTask({
      id: 't-echec-chiffrement',
      prompt: 'donnee-ne-doit-pas-fuiter',
      created_at: new Date().toISOString(),
    });
    await store.flush();

    const after = fs.readFileSync(file, 'utf8');
    expect(after).toBe(before);
    expect(after).not.toContain('donnee-ne-doit-pas-fuiter');
    expect(store.storageStatus().writeError?.message).toMatch(/chiffrement/i);
    expect(store.storageStatus().writeError?.message).toMatch(/clair/i);
    expect((store.listTasks(1)[0] as { prompt: string }).prompt).toBe('donnee-ne-doit-pas-fuiter');

    // La clé réelle revient sur le disque : la donnée en mémoire est enregistrée au nouvel essai.
    bridge.restoreKey();
    store.retryWrite();
    await store.flush();
    expect(store.storageStatus().writeError).toBeNull();
    const raw = fs.readFileSync(file, 'utf8');
    expect(raw).toContain('"format":"nexus-enc"');
    expect(raw).not.toContain('donnee-ne-doit-pas-fuiter');

    await store.init({ dir, encrypt: bridge.encrypt, decrypt: bridge.decrypt });
    expect(store.listModels().map((model) => model.name)).toEqual(['Avant']);
    expect(store.listTasks(10)).toHaveLength(1);
  });

  it('démarre en mémoire et signale un échec de chiffrement au premier enregistrement', async () => {
    const dir = freshDir();
    const bridge = createFileBackedCrypto(path.join(freshDir(), 'cle-absente.bin'));
    bridge.removeKey();
    const opened = await store.init({
      dir,
      encrypt: bridge.encrypt,
      decrypt: bridge.decrypt,
    });
    expect(opened.status).toBe('ready');
    expect(fs.existsSync(path.join(dir, 'nexus-01-data.json'))).toBe(false);
    expect(store.storageStatus().writeError?.message).toMatch(/chiffrement/i);
    expect(store.storageStatus().writeError?.message).toMatch(/clair/i);
  });

  it('limite la taille de l’historique des tâches', async () => {
    await setup();
    for (let index = 0; index < 305; index += 1) {
      store.addTask({ id: `t-${index}`, prompt: `p${index}`, created_at: new Date().toISOString() });
    }
    expect(store.listTasks(400)).toHaveLength(300);
  }, 60000);

  it('garde un fichier corrompu et attend une décision', async () => {
    const dir = freshDir();
    const file = path.join(dir, 'nexus-01-data.json');
    const broken = '{ceci nest pas du json';
    fs.writeFileSync(file, broken);
    const opened = await store.init({ dir, encrypt, decrypt });
    expect(opened.status).toBe('locked');
    expect(opened.reason).toBe('corrupt');
    expect(fs.readFileSync(file, 'utf8')).toBe(broken);
    expect(store.listModels()).toEqual([]);
    expect(store.storageStatus().locked).toBe(true);
    expect(() =>
      store.createModel({ name: 'Après', provider: 'Test', api_model: 'apres' }),
    ).toThrow(/verrouill/);
  });

  it('conserve le fichier chiffré quand un autre compte ne peut pas le lire', async () => {
    const dir = await setup();
    store.createModel({ name: 'Alpha', provider: 'Test', api_model: 'alpha' });
    await store.flush();
    const file = path.join(dir, 'nexus-01-data.json');
    const before = fs.readFileSync(file);

    // Une autre clé réelle : l’authentification AES-GCM échoue.
    const otherAccount = createRealCrypto();
    const opened = await store.init({
      dir,
      encrypt,
      decrypt: otherAccount.decrypt,
    });
    expect(opened.status).toBe('locked');
    expect(opened.reason).toBe('decrypt');
    expect(fs.readFileSync(file).equals(before)).toBe(true);
    expect(store.listModels()).toEqual([]);
    expect(() => store.recordUsage({ calls: 1 })).toThrow(/verrouill/);

    // L'utilisateur choisit une base vide : une copie intacte est gardée.
    const reset = await store.resetLocked();
    expect(fs.existsSync(reset.backup)).toBe(true);
    expect(fs.readFileSync(reset.backup).equals(before)).toBe(true);
    expect(store.listModels()).toEqual([]);
    expect(store.storageStatus().locked).toBe(false);

    // Retour au compte d'origine : la sauvegarde se recharge sans perte.
    fs.writeFileSync(file, fs.readFileSync(reset.backup));
    const reopened = await store.init({ dir, encrypt, decrypt });
    expect(reopened.status).toBe('ready');
    expect(store.listModels()).toHaveLength(1);
  });

  it('restaure la copie chiffrée depuis l’application après une base vide', async () => {
    const dir = await setup();
    store.saveSettings({ apiKey: 'sk-secret-value' });
    store.createModel({ name: 'Sauvee', provider: 'Test', api_model: 'sauvee' });
    store.addTask({
      id: 't-copie',
      prompt: 'donnee-conservee',
      created_at: new Date().toISOString(),
    });

    // Une autre clé réelle ne peut pas lire le fichier : l'utilisateur démarre une base vide.
    const otherAccount = createRealCrypto();
    const locked = await store.init({
      dir,
      encrypt,
      decrypt: otherAccount.decrypt,
    });
    expect(locked.status).toBe('locked');
    const reset = await store.resetLocked();
    expect(store.listModels()).toEqual([]);
    const backups = store.listBackups();
    expect(backups).toHaveLength(1);
    expect(backups[0].file).toBe(reset.backup);
    expect(backups[0].size).toBeGreaterThan(0);

    // Retour au compte d'origine : l'application restaure la copie elle-même.
    await store.init({ dir, encrypt, decrypt });
    expect(await store.restoreBackup(reset.backup)).toMatchObject({
      ok: true,
      encrypted: true,
      models: 1,
      tasks: 1,
    });
    expect(store.listModels().map((model) => model.name)).toEqual(['Sauvee']);
    expect(store.stats().taskCount).toBe(1);
    expect(store.getSettings().apiKey).toBe('sk-secret-value');

    // Le fichier principal garde la base restaurée après un redémarrage.
    await store.init({ dir, encrypt, decrypt });
    expect(store.listModels()).toHaveLength(1);
    expect(store.stats().taskCount).toBe(1);
    await expect(store.restoreBackup(path.join(dir, 'nexus-01-data.json'))).rejects.toThrow(
      /sauvegarde/i,
    );
  });
});
