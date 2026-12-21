/* eslint-disable @typescript-eslint/no-explicit-any */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

const require = createRequire(import.meta.url);
const artifacts = require('../electron/artifacts.cjs') as any;
const libraryPack = require('../electron/library-pack.cjs') as any;
const docIndex = require('../electron/doc-index.cjs') as any;
const memory = require('../electron/memory.cjs') as any;
const skills = require('../electron/skills.cjs') as any;
const commands = require('../electron/commands.cjs') as any;
const modelPresets = require('../electron/model-presets.cjs') as any;

const echoCrypto = {
  encrypt: async (value: string) => value,
  decrypt: async (value: string) => value,
};

let dataDir = '';
let projectRoot = '';
let vaultDir = '';
let settings: Record<string, any> = {};

beforeEach(async () => {
  dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'nexus-library-'));
  projectRoot = path.join(dataDir, 'travail');
  vaultDir = path.join(dataDir, 'cerveau');
  fs.mkdirSync(projectRoot, { recursive: true });
  await artifacts.init({ dir: dataDir, encrypt: echoCrypto.encrypt, decrypt: echoCrypto.decrypt });
  await memory.ensureVault(vaultDir);
  settings = {
    allowedRoot: projectRoot,
    obsidianEnabled: true,
    obsidianVault: vaultDir,
    brainLimitMb: 500,
  };
});

afterEach(() => {
  docIndex.closeAll();
  artifacts.reset();
  try {
    fs.rmSync(dataDir, { recursive: true, force: true });
  } catch {
    // Dossier déjà supprimé.
  }
});

describe('bibliothèque libre free-programming-books', () => {
  it('expose des fiches compactes, les sources et l’attribution CC BY 4.0', () => {
    const info = libraryPack.list({});
    expect(info.license).toBe('CC BY 4.0');
    expect(info.repository).toContain('EbookFoundation/free-programming-books');
    expect(info.commit).toMatch(/^[0-9a-f]{40}$/);
    expect(info.attribution).toContain('Ebook Foundation');
    expect(info.cards).toHaveLength(5);
    expect(info.sources).toHaveLength(7);
    expect(info.cards.filter((card: any) => card.entries > 0).length).toBe(4);
    expect(info.cards.every((card: any) => card.chars <= libraryPack.MAX_FICHE_CHARS)).toBe(true);
    expect(info.destination).toBe('');
    expect(info.installed).toBe(false);
  });

  it('installe fiches, notes, compétence, commande et index documentaire', async () => {
    const result = await libraryPack.install(dataDir, settings);
    expect(result.ok).toBe(true);
    expect(result.installed).toBe(true);
    expect(result.files).toBe(15);
    expect(result.cards).toBe(5);
    expect(result.notes).toHaveLength(5);
    expect(result.index.files).toBeGreaterThanOrEqual(12);
    expect(result.index.chunks).toBeGreaterThan(10);
    expect(result.warnings).toEqual([]);
    expect(result.app.imported.map((row: any) => `${row.kind}:${row.name}`).sort()).toEqual([
      'command:ressource',
      'skill:bibliotheque-ressources',
    ]);
    expect(libraryPack.list(settings).installed).toBe(true);

    const destination = path.join(projectRoot, 'Ressources', 'free-programming-books');
    expect(fs.existsSync(path.join(destination, 'LICENSE'))).toBe(true);
    expect(fs.existsSync(path.join(destination, 'NOTICE.md'))).toBe(true);
    expect(fs.existsSync(path.join(destination, 'manifest.json'))).toBe(true);
    expect(fs.existsSync(path.join(destination, 'sources', 'free-programming-books-langs.md'))).toBe(true);
    expect(fs.existsSync(path.join(destination, 'fiches', '01_livres-fr-1.md'))).toBe(true);

    const notesDir = path.join(vaultDir, '02_Knowledge', 'bibliotheque');
    expect(fs.readdirSync(notesDir).filter((name) => name.endsWith('.md'))).toHaveLength(5);
    const livres = fs.readdirSync(notesDir).filter((name) => name.startsWith('01_livres-fr')).map((name) => fs.readFileSync(path.join(notesDir, name), 'utf8')).join('\n');
    expect(livres).toContain('Python');
    expect(skills.list(dataDir).some((row: any) => row.name === 'bibliotheque-ressources' && row.source === 'bibliotheque')).toBe(true);
    expect(commands.list(dataDir).some((row: any) => row.name === 'ressource' && row.source === 'bibliotheque')).toBe(true);
    expect(commands.expandPrompt(dataDir, '/ressource Python').prompt).toContain('Python');

    const found = await docIndex.search(dataDir, 'Python algorithmique', { limit: 5 });
    expect(found.length).toBeGreaterThan(0);
    expect(found.some((row: any) => row.path.includes('free-programming-books'))).toBe(true);
    const auditLines = artifacts.readLines(path.join(dataDir, 'audit', 'audit.jsonl'));
    expect(auditLines.some((line: string) => line.includes('library_installed'))).toBe(true);
    expect(auditLines.some((line: string) => line.includes('evolution_auto_failed'))).toBe(false);
  });

  it('garde les notes de bibliothèque disponibles malgré 60 notes plus récentes', async () => {
    await libraryPack.install(dataDir, settings);
    const notesDir = path.join(vaultDir, '02_Knowledge', 'autre');
    fs.mkdirSync(notesDir, { recursive: true });
    for (let index = 0; index < 65; index += 1) {
      fs.writeFileSync(
        path.join(notesDir, `note-${index}.md`),
        `---\ntags: [nexus]\n---\n# Note ${index}\n\nContenu sans rapport avec la recherche demandée.\n`,
        'utf8',
      );
    }
    const rows = await memory.searchBrain(settings, 'Python', { limit: 8 });
    expect(rows.some((row: any) => String(row.relativePath).startsWith('02_Knowledge/bibliotheque/'))).toBe(true);
    const recalled = await memory.recall(settings, 'bibliothèque livres Python');
    expect(recalled).toContain('Mémoire Obsidian');
  });

  it('refuse l’installation sans dossier autorisé et préserve les éléments utilisateur', async () => {
    await expect(libraryPack.install(dataDir, { ...settings, allowedRoot: '' })).rejects.toThrow(/dossier/i);
    commands.create(dataDir, {
      name: 'ressource',
      description: 'Commande personnelle.',
      template: 'Mon modèle personnel pour $ARGUMENTS.',
    });
    skills.create(dataDir, {
      name: 'bibliotheque-ressources',
      title: 'Ma méthode',
      description: 'Méthode personnelle.',
      body: '# Ma méthode\n\nContenu personnel.',
    });
    const result = await libraryPack.install(dataDir, { ...settings, obsidianEnabled: false });
    expect(result.notes).toEqual([]);
    expect(result.vaultFolder).toBe('');
    expect(result.app.imported).toEqual([]);
    expect(result.app.skipped.map((row: any) => `${row.kind}:${row.name}`).sort()).toEqual([
      'command:ressource',
      'skill:bibliotheque-ressources',
    ]);
    expect(commands.get(dataDir, 'ressource').template).toBe('Mon modèle personnel pour $ARGUMENTS.');
    expect(skills.get(dataDir, 'bibliotheque-ressources').description).toBe('Méthode personnelle.');
  });
});

describe('trio de modèles pour l’évolution du noyau', () => {
  function createFakeStore(initial: Record<string, any>[] = []) {
    const rows = initial.map((row, index) => ({
      id: `m${index + 1}`,
      status: 'active',
      weight: 1,
      tasks_completed: 0,
      avg_score: 0.5,
      ...row,
    }));
    return {
      listModels: () => rows,
      createModel: (input: Record<string, any>) => {
        const row = { id: `m${rows.length + 1}`, status: 'active', weight: 1, tasks_completed: 0, avg_score: 0.5, ...input };
        rows.push(row);
        return row;
      },
    };
  }

  it('lit /models et ajoute trois candidats dynamiques sans écraser l’existant', async () => {
    const store = createFakeStore();
    const calls: Record<string, any>[] = [];
    const options = {
      listModels: async (config: Record<string, any>) => {
        calls.push(config);
        return ['alpha', 'beta', 'gamma', 'delta', 'epsilon'];
      },
    };
    const first = await modelPresets.addTrio(
      store,
      { baseUrl: 'https://freemodel.in/v1', apiKey: 'cle-test' },
      options,
    );
    expect(first.provider).toBe('freemodel.in');
    expect(first.trio).toBe('provider');
    expect(calls[0]).toMatchObject({ baseUrl: 'https://freemodel.in/v1', apiKey: 'cle-test' });
    expect(first.created).toHaveLength(3);
    expect(first.created.map((row: any) => row.api_model)).toEqual(['alpha', 'beta', 'gamma']);
    expect(first.created.every((row: any) => row.status === 'active' && row.provider === 'freemodel.in')).toBe(true);
    expect(first.skipped).toEqual([]);

    const second = await modelPresets.addTrio(
      store,
      { baseUrl: 'https://freemodel.in/v1', apiKey: 'cle-test' },
      options,
    );
    expect(second.trio).toBe('configured');
    expect(second.created).toHaveLength(0);
    expect(second.skipped).toHaveLength(3);
    expect(calls).toHaveLength(1);
  });

  it('ignore les modèles déjà configurés et complète avec les suivants de /models', async () => {
    const store = createFakeStore([
      { name: 'Alpha', provider: 'Test', api_model: 'alpha' },
      { name: 'Beta', provider: 'Test', api_model: 'beta' },
    ]);
    const result = await modelPresets.addTrio(
      store,
      { baseUrl: 'http://127.0.0.1:11434/v1', apiKey: 'cle-test' },
      { listModels: async () => ['alpha', 'beta', 'gamma', 'delta', 'epsilon'] },
    );
    expect(result.provider).toBe('Fournisseur local');
    expect(result.created.map((row: any) => row.api_model)).toEqual(['gamma', 'delta', 'epsilon']);
    expect(result.skipped).toEqual([]);
    expect(store.listModels()).toHaveLength(5);
    expect(store.listModels().filter((row: any) => row.name === 'Alpha' || row.name === 'Beta')).toHaveLength(2);
  });

  it('choisit parmi les modèles configurés quand ils sont déjà trois', async () => {
    const store = createFakeStore([
      { name: 'Un', provider: 'Test', api_model: 'un', status: 'inactive', weight: 1 },
      { name: 'Deux', provider: 'Test', api_model: 'deux', status: 'active', weight: 2 },
      { name: 'Trois', provider: 'Test', api_model: 'trois', status: 'active', weight: 1 },
    ]);
    let called = false;
    const options = {
      listModels: async () => {
        called = true;
        return [];
      },
    };
    const list = await modelPresets.candidates(store, { baseUrl: 'https://api.openai.com/v1' }, options);
    expect(list.map((row: any) => row.api_model)).toEqual(['deux', 'trois', 'un']);
    expect(called).toBe(false);
    const result = await modelPresets.addTrio(store, { baseUrl: 'https://api.openai.com/v1' }, options);
    expect(result.provider).toBe('OpenAI');
    expect(result.trio).toBe('configured');
    expect(result.created).toEqual([]);
    expect(result.skipped).toHaveLength(3);
    expect(result.skipped.every((row: any) => row.reason === 'existing')).toBe(true);
    expect(called).toBe(false);
  });

  it('replie sur les modèles configurés si /models échoue et refuse un trio vide', async () => {
    const configured = createFakeStore([
      { name: 'Un', provider: 'Test', api_model: 'un' },
      { name: 'Deux', provider: 'Test', api_model: 'deux' },
    ]);
    const failing = {
      listModels: async () => {
        throw new Error('Panne réseau');
      },
    };
    const list = await modelPresets.candidates(
      configured,
      { baseUrl: 'https://exemple.invalid/v1', apiKey: 'cle' },
      failing,
    );
    expect(list.map((row: any) => row.api_model)).toEqual(['deux', 'un']);
    const result = await modelPresets.addTrio(
      configured,
      { baseUrl: 'https://exemple.invalid/v1', apiKey: 'cle' },
      failing,
    );
    expect(result.trio).toBe('configured');
    expect(result.created).toEqual([]);
    expect(result.skipped).toHaveLength(2);

    const empty = createFakeStore();
    await expect(
      modelPresets.addTrio(empty, { baseUrl: 'https://exemple.invalid/v1' }, failing),
    ).rejects.toThrow(/Aucun modèle disponible/);
    expect(await modelPresets.providerModelIds({ baseUrl: 'https://exemple.invalid/v1' }, failing)).toEqual([]);
  });

  it('synchronise tous les modèles disponibles, au-delà de 200, sans doublon', async () => {
    const store = createFakeStore([{ name: 'Alpha', provider: 'Test', api_model: 'alpha' }]);
    const allIds = ['alpha', 'beta', ...Array.from({ length: 250 }, (_, index) => `modele-${index + 1}`)];
    const result = await modelPresets.syncAll(
      store,
      { baseUrl: 'https://freemodel.in/v1', apiKey: 'cle-test' },
      { listModels: async () => allIds },
    );
    expect(result.provider).toBe('freemodel.in');
    expect(result.source).toBe('provider');
    expect(result.status).toBe('ok');
    expect(result.error).toBe('');
    expect(result.total).toBe(252);
    expect(result.created).toHaveLength(251);
    expect(result.skipped).toEqual([{ name: 'alpha', reason: 'existing' }]);
    expect(store.listModels()).toHaveLength(252);
  });

  it('ajoute seulement les nouveaux modèles lors de la synchronisation suivante', async () => {
    const store = createFakeStore();
    let ids = ['alpha', 'beta'];
    const options = { listModels: async () => ids };
    const settings = { baseUrl: 'https://freemodel.in/v1', apiKey: 'k' };
    const first = await modelPresets.syncAll(store, settings, options);
    expect(first.created.map((row: any) => row.api_model)).toEqual(['alpha', 'beta']);
    ids = ['alpha', 'beta', 'gamma'];
    const second = await modelPresets.syncAll(store, settings, options);
    expect(second.created.map((row: any) => row.api_model)).toEqual(['gamma']);
    expect(second.skipped).toEqual([
      { name: 'alpha', reason: 'existing' },
      { name: 'beta', reason: 'existing' },
    ]);
    expect(store.listModels()).toHaveLength(3);
  });

  it('ne synchronise rien sans clé API et plafonne la liste à 1000 identifiants', async () => {
    const store = createFakeStore();
    const none = await modelPresets.syncAll(
      store,
      { baseUrl: 'https://freemodel.in/v1' },
      { listModels: async () => ['alpha'] },
    );
    expect(none).toMatchObject({ source: 'none', status: 'no_key', total: 0, created: [], skipped: [], error: '' });
    const ids = await modelPresets.providerModelIds(
      { baseUrl: 'https://freemodel.in/v1', apiKey: 'k' },
      { listModels: async () => Array.from({ length: 1005 }, (_, index) => `m${index}`) },
    );
    expect(ids).toHaveLength(1000);
  });

  it('signale une panne fournisseur sans exposer la clé et une liste vide', async () => {
    const store = createFakeStore();
    const key = 'cle-tres-secrete-123';
    const failed = await modelPresets.syncAll(
      store,
      { baseUrl: 'https://freemodel.in/v1', apiKey: key },
      {
        listModels: async () => {
          throw new Error(`Délai dépassé avec ${key}`);
        },
      },
    );
    expect(failed).toMatchObject({ status: 'error', source: 'error', total: 0, created: [], skipped: [] });
    expect(failed.error).toContain('[MASQUÉ]');
    expect(failed.error).not.toContain(key);
    const empty = await modelPresets.syncAll(
      store,
      { baseUrl: 'https://freemodel.in/v1', apiKey: key },
      { listModels: async () => [] },
    );
    expect(empty).toMatchObject({ status: 'empty', source: 'empty', total: 0, created: [] });
    expect(empty.error).toBe('');
  });

  it('déduit le nom du fournisseur sans liste de modèles codée en dur', () => {
    expect(modelPresets.providerFor({ baseUrl: 'https://api.openai.com/v1' })).toBe('OpenAI');
    expect(modelPresets.providerFor({ baseUrl: 'https://openrouter.ai/api/v1' })).toBe('OpenRouter');
    expect(modelPresets.providerFor({ baseUrl: 'https://api.groq.com/openai/v1' })).toBe('Groq');
    expect(modelPresets.providerFor({ baseUrl: 'https://api.mistral.ai/v1' })).toBe('Mistral AI');
    expect(modelPresets.providerFor({ baseUrl: 'http://127.0.0.1:11434/v1' })).toBe('Fournisseur local');
    expect(modelPresets.providerFor({ baseUrl: 'https://exemple.invalid/v1' })).toBe('exemple.invalid');
    expect(modelPresets.providerFor({})).toBe('Fournisseur principal');
    expect(modelPresets.trioFor({ baseUrl: 'http://127.0.0.1:11434/v1' })).toEqual({
      id: '127.0.0.1',
      provider: 'Fournisseur local',
      models: [],
    });
    expect(modelPresets.TRIOS).toBeUndefined();
    expect(modelPresets.FALLBACK).toBeUndefined();
  });
});
