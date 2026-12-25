/* eslint-disable @typescript-eslint/no-explicit-any */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { afterEach, describe, expect, it } from 'vitest';
import { createRealCrypto } from './helpers/backend-fixtures';

const require = createRequire(import.meta.url);
const store = require('../electron/store.cjs') as any;
const modelPresets = require('../electron/model-presets.cjs') as any;

const crypto = createRealCrypto();
const dirs: string[] = [];
const settings = { baseUrl: 'https://freemodel.in/v1', apiKey: 'cle-test' };

async function initStore(): Promise<string> {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'nexus-model-sync-'));
  dirs.push(dir);
  await store.init({ dir, encrypt: crypto.encrypt, decrypt: crypto.decrypt });
  return dir;
}

function apiModels(result: any): string[] {
  return result.created.map((row: any) => row.api_model);
}

afterEach(() => {
  for (const dir of dirs.splice(0)) {
    try {
      fs.rmSync(dir, { recursive: true, force: true });
    } catch {
      // Dossier déjà supprimé.
    }
  }
});

describe('synchronisation automatique et modèles supprimés manuellement', () => {
  it('ne réajoute pas un modèle supprimé et ajoute les nouveaux modèles disponibles', async () => {
    await initStore();
    const alpha = store.createModel({ name: 'Alpha', provider: 'Test', api_model: 'alpha' });
    store.createModel({ name: 'Beta', provider: 'Test', api_model: 'beta' });
    expect(store.deleteModel(alpha.id).ok).toBe(true);

    const first = await modelPresets.syncAll(store, settings, {
      listModels: async () => ['alpha', 'beta', 'gamma'],
    });
    expect(apiModels(first)).toEqual(['gamma']);
    expect(first.skipped).toContainEqual({ name: 'alpha', reason: 'deleted' });
    expect(first.skipped).toContainEqual({ name: 'beta', reason: 'existing' });
    expect(store.listModels().map((row: any) => row.api_model).sort()).toEqual(['beta', 'gamma']);

    const second = await modelPresets.syncAll(store, settings, {
      listModels: async () => ['alpha', 'beta', 'gamma', 'delta'],
    });
    expect(apiModels(second)).toEqual(['delta']);
    expect(second.skipped).toContainEqual({ name: 'alpha', reason: 'deleted' });
    expect(store.listModels().map((row: any) => row.api_model).sort()).toEqual([
      'beta',
      'delta',
      'gamma',
    ]);
  });

  it('conserve la suppression après un rechargement du magasin', async () => {
    const dir = await initStore();
    const alpha = store.createModel({ name: 'Alpha', provider: 'Test', api_model: 'alpha' });
    store.deleteModel(alpha.id);
    await store.flush();
    await store.init({ dir, encrypt: crypto.encrypt, decrypt: crypto.decrypt });

    const result = await modelPresets.syncAll(store, settings, {
      listModels: async () => ['alpha', 'beta'],
    });
    expect(apiModels(result)).toEqual(['beta']);
    expect(result.skipped).toEqual([{ name: 'alpha', reason: 'deleted' }]);
  });

  it('réajoute un modèle supprimé seulement en mode manuel, puis oublie l’exclusion', async () => {
    await initStore();
    const alpha = store.createModel({ name: 'Alpha', provider: 'Test', api_model: 'alpha' });
    store.deleteModel(alpha.id);

    const manual = await modelPresets.syncAll(store, settings, {
      includeDeleted: true,
      listModels: async () => ['alpha', 'beta'],
    });
    expect(apiModels(manual)).toEqual(['alpha', 'beta']);
    expect(manual.skipped).toEqual([]);
    expect(store.isModelDeleted('alpha')).toBe(false);

    const readded = store.listModels().find((row: any) => row.api_model === 'alpha');
    store.deleteModel(readded.id);
    const auto = await modelPresets.syncAll(store, settings, {
      listModels: async () => ['alpha', 'beta'],
    });
    expect(apiModels(auto)).toEqual([]);
    expect(auto.skipped).toEqual([
      { name: 'alpha', reason: 'deleted' },
      { name: 'beta', reason: 'existing' },
    ]);
  });

  it('retire l’exclusion quand le modèle est recréé à la main', async () => {
    await initStore();
    const alpha = store.createModel({ name: 'Alpha', provider: 'Test', api_model: 'alpha' });
    store.deleteModel(alpha.id);
    expect(store.listDeletedModels()).toHaveLength(1);
    expect(store.isModelDeleted('alpha')).toBe(true);

    store.createModel({ name: 'Alpha', provider: 'Test', api_model: 'alpha' });
    expect(store.listDeletedModels()).toEqual([]);
    expect(store.isModelDeleted('alpha')).toBe(false);
  });
});
