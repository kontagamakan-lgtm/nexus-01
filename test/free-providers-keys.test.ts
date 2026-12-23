/* eslint-disable @typescript-eslint/no-explicit-any */
import { afterEach, describe, expect, it } from 'vitest';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { createRealCrypto } from './helpers/backend-fixtures';

const require = createRequire(import.meta.url);
const freeProviders = require('../electron/free-providers.cjs') as any;
const keyPool = require('../electron/key-pool.cjs') as any;
const modelPresets = require('../electron/model-presets.cjs') as any;
const requestsModule = require('../electron/requests.cjs') as any;
const ai = require('../electron/ai.cjs') as any;
const validate = require('../electron/validate.cjs') as any;
const artifacts = require('../electron/artifacts.cjs') as any;
const store = require('../electron/store.cjs') as any;

const tempDirs: string[] = [];
const servers: http.Server[] = [];

function tempDir(prefix = 'nexus-free-'): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
  tempDirs.push(dir);
  return dir;
}

async function initArtifacts(dir: string) {
  const bridge = createRealCrypto();
  const state = await artifacts.init({ dir, encrypt: bridge.encrypt, decrypt: bridge.decrypt });
  expect(state).toMatchObject({ ok: true, mode: 'sealed' });
}

async function initStore(dir: string) {
  const bridge = createRealCrypto();
  await store.init({ dir, encrypt: bridge.encrypt, decrypt: bridge.decrypt });
}

function startServer(handler: (req: http.IncomingMessage, body: any, res: http.ServerResponse) => void) {
  return new Promise<{ baseUrl: string; authorizations: string[] }>((resolve) => {
    const authorizations: string[] = [];
    const server = http.createServer((req, res) => {
      let raw = '';
      req.setEncoding('utf8');
      req.on('data', (chunk) => {
        raw += chunk;
      });
      req.on('end', () => {
        if (req.headers.authorization) authorizations.push(String(req.headers.authorization));
        let body: any = {};
        try {
          body = JSON.parse(raw || '{}');
        } catch {
          body = {};
        }
        handler(req, body, res);
      });
    });
    servers.push(server);
    server.listen(0, '127.0.0.1', () => {
      const address = server.address();
      const port = typeof address === 'object' && address ? address.port : 0;
      resolve({ baseUrl: `http://127.0.0.1:${port}/v1`, authorizations });
    });
  });
}

afterEach(() => {
  artifacts.reset();
  for (const server of servers.splice(0)) {
    try {
      server.close();
    } catch {
      // déjà fermé
    }
  }
  for (const dir of tempDirs.splice(0)) {
    try {
      fs.rmSync(dir, { recursive: true, force: true });
    } catch {
      // déjà supprimé
    }
  }
});

describe('catalogue des fournisseurs gratuits', () => {
  it('expose Groq en premier, les filtres gratuits et les politiques de pool', () => {
    const catalog = freeProviders.publicCatalog();
    expect(catalog.providers[0]).toMatchObject({
      id: 'groq',
      maxParallelHint: 2,
      autoPool: true,
      poolPolicy: 'active',
    });
    expect(catalog.providers[0].freeModels).toEqual([
      'openai/gpt-oss-120b',
      'openai/gpt-oss-20b',
      'qwen/qwen3.8-27b',
    ]);
    const byId = Object.fromEntries(catalog.providers.map((row: any) => [row.id, row]));
    expect(byId.axforge.notes).toMatch(/européen/i);
    expect(byId.axforge.notes).toMatch(/sans journalisation/i);
    expect(byId.axforge.warning).toMatch(/carte/i);
    expect(byId.gemini.warning).toMatch(/Confidentialité/i);
    expect(byId.nvidia).toMatchObject({ devTestOnly: true, autoPool: false });
    expect(byId.nvidia.warning).toMatch(/développement\/test/i);
    for (const id of ['openrouter', 'cohere', 'zai', 'runcrate', 'aion', 'gonka', 'inpherio']) {
      expect(byId[id].autoPool).toBe(false);
      expect(byId[id].poolPolicy === 'connection' || byId[id].poolPolicy === 'evaluation').toBe(true);
    }
    for (const id of ['ovhcloud', 'kilo', 'llm7']) {
      expect(byId[id]).toMatchObject({ keyless: true, allowNoKey: true, autoPool: false });
    }
    // Aucune fonction interne n'est exposée par l'IPC.
    expect(byId.groq.test).toBeUndefined();
    // Plafond de concurrence : Groq reste à 2, les autres fournisseurs gardent leur valeur.
    expect(freeProviders.clampParallelForBaseUrl('https://api.groq.com/openai/v1', 5)).toBe(2);
    expect(freeProviders.clampParallelForBaseUrl('https://api.groq.com/openai/v1', 1)).toBe(1);
    expect(freeProviders.clampParallelForBaseUrl('https://api.test/v1', 4)).toBe(4);
  });

  it('filtre /models selon une allowlist ou un motif gratuit', () => {
    expect(
      freeProviders.filterFreeModels('https://api.groq.com/openai/v1', [
        'openai/gpt-oss-120b',
        'openai/gpt-oss-20b',
        'qwen/qwen3.8-27b',
        'llama-3.3-70b-versatile',
      ]),
    ).toEqual(['openai/gpt-oss-120b', 'openai/gpt-oss-20b', 'qwen/qwen3.8-27b']);
    expect(
      freeProviders.filterFreeModels('https://openrouter.ai/api/v1/', [
        'openai/gpt-4o',
        'google/gemma-4-26b-a4b-it:free',
        'openrouter/free',
      ]),
    ).toEqual(['google/gemma-4-26b-a4b-it:free', 'openrouter/free']);
    expect(
      freeProviders.filterFreeModels('https://generativelanguage.googleapis.com/v1beta/openai', [
        'gemini-3.8-flash',
        'gemini-2.5-pro',
        'text-embedding-004',
        'gemma-4-31b-it',
      ]),
    ).toEqual(['gemini-3.8-flash', 'gemma-4-31b-it']);
    expect(
      freeProviders.filterFreeModels('https://api.cohere.ai/compatibility/v1', [
        'command-a-03-2025',
        'aya-expanse-32b',
        'embed-v4',
      ]),
    ).toEqual(['command-a-03-2025', 'aya-expanse-32b']);
    // Fournisseur inconnu : comportement historique inchangé.
    expect(freeProviders.filterFreeModels('https://api.test/v1', ['m1', 'm2'])).toEqual(['m1', 'm2']);
  });
});

describe('synchronisation filtrée et statuts hors pool permanent', () => {
  it('ajoute les modèles OpenRouter :free en inactif et ne garde que les gratuits', async () => {
    const dir = tempDir();
    await initStore(dir);
    const result = await modelPresets.syncAll(
      store,
      { baseUrl: 'https://openrouter.ai/api/v1', apiKey: 'sk-test' },
      {
        listModels: async () => [
          'openai/gpt-4o',
          'anthropic/claude-sonnet',
          'google/gemma-4-26b-a4b-it:free',
          'openrouter/free',
        ],
      },
    );
    expect(result.total).toBe(2);
    expect(result.filtered).toBe(2);
    expect(result.created).toHaveLength(2);
    expect(result.created.every((row: any) => row.status === 'inactive')).toBe(true);
    expect(store.listModels().map((row: any) => row.api_model).sort()).toEqual([
      'google/gemma-4-26b-a4b-it:free',
      'openrouter/free',
    ]);
  });

  it('ajoute Groq actif avec les 3 modèles gratuits et le raccourci addFree', async () => {
    const dir = tempDir();
    await initStore(dir);
    const settings = { baseUrl: 'https://api.groq.com/openai/v1', apiKey: 'sk-groq' };
    store.saveSettings({
      baseUrl: settings.baseUrl,
      apiKey: settings.apiKey,
      priceInputPerM: 12,
      priceOutputPerM: 34,
    });
    const free = await modelPresets.addFree(store, settings, {
      listModels: async () => [
        'openai/gpt-oss-120b',
        'openai/gpt-oss-20b',
        'qwen/qwen3.8-27b',
        'llama-3.3-70b-versatile',
      ],
    });
    expect(free.total).toBe(3);
    expect(free.created).toHaveLength(3);
    expect(free.inactive).toBe(0);
    expect(free.activePool).toBe(true);
    expect(free.filtered).toBe(1);
    expect(store.listModels().every((row: any) => row.status === 'active')).toBe(true);
    // Prix remis à 0 pour un fournisseur gratuit distant, sans local:true.
    const saved = store.getSettings();
    expect(saved.priceInputPerM).toBe(0);
    expect(saved.priceOutputPerM).toBe(0);
    expect(store.redactedSettings().allowNoKey).toBe(false);
    expect(requestsModule.routesFor(saved, 'openai/gpt-oss-120b')[0]).toMatchObject({
      local: false,
      priceInputPerM: 0,
      priceOutputPerM: 0,
    });
  });

  it('nVIDIA et fournisseurs de connexion restent inactifs', async () => {
    const dir = tempDir();
    await initStore(dir);
    const result = await modelPresets.syncAll(
      store,
      { baseUrl: 'https://integrate.api.nvidia.com/v1', apiKey: 'sk-nv' },
      {
        listModels: async () => [
          'nvidia/nemotron-3-ultra-550b-a55b',
          'meta/llama-3.1-70b-instruct',
        ],
      },
    );
    expect(result.total).toBe(1);
    expect(result.created[0].status).toBe('inactive');
    expect(result.filtered).toBe(1);
  });

  it('exige allowNoKey pour lister un fournisseur sans clé', async () => {
    const calls: string[] = [];
    const listModels = async ({ apiKey }: any) => {
      calls.push(apiKey);
      return [{ id: 'gpt-5' }, { id: 'gpt-oss-20b' }];
    };
    const blocked = await modelPresets.providerListing(
      { baseUrl: 'https://oai.endpoints.kepler.ai.cloud.ovh.net/v1', apiKey: '' },
      { listModels },
    );
    expect(blocked.missingKey).toBe(true);
    expect(calls).toEqual([]);
    const allowed = await modelPresets.providerListing(
      { baseUrl: 'https://oai.endpoints.kepler.ai.cloud.ovh.net/v1', apiKey: '', allowNoKey: true },
      { listModels },
    );
    expect(allowed.ids).toEqual(['gpt-oss-20b']);
    expect(calls).toEqual(['']);
  });
});

describe('allowNoKey explicite', () => {
  it('valide, stocke et masque allowNoKey sans fausse clé', async () => {
    const dir = tempDir();
    await initStore(dir);
    expect(validate.settingsPatch({ allowNoKey: true })).toEqual({ allowNoKey: true });
    expect(validate.settingsPatch({ allowNoKey: false })).toEqual({ allowNoKey: false });
    const rows = validate.providersPatch([
      { name: 'OVH', baseUrl: 'https://oai.endpoints.kepler.ai.cloud.ovh.net/v1', model: 'gpt-oss-20b', allowNoKey: true },
      { name: 'Simple', baseUrl: 'https://a.test/v1', model: 'm1' },
    ]);
    expect(rows[0].allowNoKey).toBe(true);
    expect(rows[1]).not.toHaveProperty('allowNoKey');
    store.saveSettings({
      baseUrl: 'https://oai.endpoints.kepler.ai.cloud.ovh.net/v1',
      apiKey: '',
      allowNoKey: true,
      providers: rows,
    });
    const redacted = store.redactedSettings();
    expect(redacted.allowNoKey).toBe(true);
    expect(redacted.hasKey).toBe(false);
    expect(redacted.providers[0].allowNoKey).toBe(true);
    expect(redacted.providers[0].hasKey).toBe(false);
    expect(redacted.providers[0].apiKey).toBeUndefined();
    expect(store.getSettings().apiKey).toBe('');
  });

  it('accepte les routes sans clé seulement avec allowNoKey', () => {
    const base = {
      baseUrl: 'https://oai.endpoints.kepler.ai.cloud.ovh.net/v1',
      apiKey: '',
      agentModel: 'gpt-oss-20b',
    };
    expect(requestsModule.routesFor(base)).toEqual([]);
    const routes = requestsModule.routesFor({ ...base, allowNoKey: true });
    expect(routes).toHaveLength(1);
    expect(routes[0]).toMatchObject({ apiKey: '', model: 'gpt-oss-20b', allowNoKey: true });
    const withFallback = requestsModule.routesFor({
      ...base,
      providers: [
        { name: 'Secours sans clé', baseUrl: 'https://api.llm7.io/v1', model: 'gpt-oss:20b', allowNoKey: true, enabled: true },
        { name: 'Secours refusé', baseUrl: 'https://api.kilo.ai/api/gateway', model: 'kilo-auto/free', enabled: true },
      ],
    });
    expect(withFallback).toHaveLength(1);
    expect(withFallback[0].label).toBe('Secours sans clé');
    expect(withFallback[0].apiKey).toBe('');
  });

  it('omet Authorization sans clé et classe 402 en PROVIDER_BILLING', async () => {
    const server = await startServer((req, _body, res) => {
      if (req.headers.authorization === 'Bearer sk-billing') {
        res.writeHead(402, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: { message: 'crédit épuisé' } }));
        return;
      }
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ choices: [{ message: { content: 'ok sans clé' } }], usage: { total_tokens: 3 } }));
    });
    const answer = await ai.chat({
      baseUrl: server.baseUrl,
      apiKey: '',
      model: 'gpt-oss:20b',
      messages: [{ role: 'user', content: 'bonjour' }],
      maxTokens: 64,
      timeoutMs: 3000,
    });
    expect(answer.content).toBe('ok sans clé');
    expect(server.authorizations).toEqual([]);
    await expect(
      ai.chat({
        baseUrl: server.baseUrl,
        apiKey: 'sk-billing',
        model: 'gpt-oss:20b',
        messages: [{ role: 'user', content: 'bonjour' }],
        maxTokens: 64,
        timeoutMs: 3000,
      }),
    ).rejects.toMatchObject({ code: 'PROVIDER_BILLING' });
  });
});

describe('rotation de clés API par modèle', () => {
  it('stocke les clés chiffrées, déduplique et accepte des milliers de clés', async () => {
    const dir = tempDir();
    await initArtifacts(dir);
    const added = keyPool.addKeys(dir, 'gpt-oss-20b', [
      'sk-key-1111111111111111',
      'sk-key-2222222222222222',
      'sk-key-1111111111111111',
      'clé avec espace',
    ].join('\n'));
    expect(added).toMatchObject({ total: 2, added: 2, duplicates: 1, rejected: 1, capped: 0 });
    const raw = fs.readFileSync(keyPool.fileOf(dir), 'utf8');
    expect(raw.startsWith('NEXUSSEAL1:')).toBe(true);
    expect(raw).not.toContain('sk-key-1111111111111111');
    expect(raw).not.toContain('sk-key-2222222222222222');
    const summary = keyPool.summary(dir, 'gpt-oss-20b');
    expect(JSON.stringify(summary)).not.toContain('sk-key-1111111111111111');
    expect(summary.keys.map((row: any) => row.hint)).toEqual(['••••1111', '••••2222']);
    expect(summary).toMatchObject({ total: 2, available: 2, exhausted: 0, invalid: 0 });

    const bulk = Array.from({ length: 1500 }, (_, index) => `sk-bulk-${String(index).padStart(6, '0')}-xxxx`).join('\n');
    const bulkAdded = keyPool.addKeys(dir, 'bulk-model', bulk);
    expect(bulkAdded.total).toBe(1500);
    expect(bulkAdded.added).toBe(1500);
    expect(keyPool.summary(dir, 'BULK-MODEL').total).toBe(1500);
  });

  it('garde la clé active, puis tourne sur 429/402 et invalide sur 401/403', async () => {
    const dir = tempDir();
    await initArtifacts(dir);
    keyPool.addKeys(dir, 'modele-a', ['sk-key-1111111111111111', 'sk-key-2222222222222222']);
    const first = keyPool.pickKey(dir, 'modele-a');
    expect(first.apiKey).toBe('sk-key-1111111111111111');
    expect(keyPool.pickKey(dir, 'modele-a').apiKey).toBe('sk-key-1111111111111111');
    const before = Date.now();
    const failed = keyPool.markFailure(dir, 'modele-a', first.id, 'PROVIDER_QUOTA');
    expect(failed.state).toBe('exhausted');
    const second = keyPool.pickKey(dir, 'modele-a');
    expect(second.apiKey).toBe('sk-key-2222222222222222');
    const billing = keyPool.markFailure(dir, 'modele-a', second.id, 'PROVIDER_BILLING');
    expect(billing.state).toBe('exhausted');
    expect(keyPool.pickKey(dir, 'modele-a')).toBeNull();
    const summary = keyPool.summary(dir, 'modele-a');
    expect(summary).toMatchObject({ total: 2, available: 0, exhausted: 2, invalid: 0 });
    const billingKey = summary.keys.find((row: any) => row.id === second.id);
    const cooldownMs = Date.parse(billingKey.cooldownUntil) - before;
    expect(cooldownMs).toBeGreaterThan(25 * 24 * 60 * 60 * 1000);

    const reset = keyPool.reset(dir, 'modele-a');
    expect(reset.available).toBe(2);
    const again = keyPool.pickKey(dir, 'modele-a');
    expect(again.apiKey).toBe('sk-key-1111111111111111');
    keyPool.markFailure(dir, 'modele-a', again.id, 'PROVIDER_AUTH');
    const afterInvalid = keyPool.summary(dir, 'modele-a');
    expect(afterInvalid).toMatchObject({ available: 1, invalid: 1 });
    expect(keyPool.pickKey(dir, 'modele-a').apiKey).toBe('sk-key-2222222222222222');

    const rotated = keyPool.next(dir, 'modele-a');
    expect(rotated.activeHint).toBe('••••1111');
    keyPool.removeKey(dir, 'modele-a', again.id);
    expect(keyPool.summary(dir, 'modele-a').total).toBe(1);
    expect(keyPool.clear(dir, 'modele-a').total).toBe(0);
    expect(keyPool.hasPool(dir, 'modele-a')).toBe(false);
  });

  it('fait tourner automatiquement la clé dans requests.chat en cas de 429', async () => {
    const dataDir = tempDir();
    await initArtifacts(dataDir);
    const seen: string[] = [];
    const server = await startServer((req, body, res) => {
      const auth = String(req.headers.authorization || '');
      seen.push(auth);
      if (auth === 'Bearer sk-key-1111111111111111') {
        res.writeHead(429, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: { message: 'rate limit' } }));
        return;
      }
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({
        choices: [{ message: { content: `réponse ${body.model}` } }],
        usage: { total_tokens: 5 },
      }));
    });
    keyPool.addKeys(dataDir, 'rotation-model', ['sk-key-1111111111111111', 'sk-key-2222222222222222']);
    const requests = requestsModule.createRequests({ dataDir });
    const answer = await requests.chat({
      settings: {
        baseUrl: server.baseUrl,
        apiKey: 'sk-principale-ignoree',
        agentModel: 'rotation-model',
        priceInputPerM: 0,
        priceOutputPerM: 0,
        timeoutMs: 3000,
      },
      model: 'rotation-model',
      messages: [{ role: 'user', content: 'salut' }],
      maxTokens: 64,
      timeoutMs: 3000,
    });
    expect(answer.content).toBe('réponse rotation-model');
    expect(seen).toEqual(['Bearer sk-key-1111111111111111', 'Bearer sk-key-2222222222222222']);
    expect(answer.attempts).toHaveLength(2);
    expect(answer.attempts[0]).toMatchObject({ ok: false, key: '••••1111' });
    expect(answer.attempts[1]).toMatchObject({ ok: true, key: '••••2222' });
    const summary = keyPool.summary(dataDir, 'rotation-model');
    expect(summary).toMatchObject({ available: 1, exhausted: 1 });
    expect(summary.keys[0].lastError).toBe('PROVIDER_QUOTA');
    expect(keyPool.pickKey(dataDir, 'rotation-model').apiKey).toBe('sk-key-2222222222222222');
    // Un succès gardé en mémoire ne masque pas l'erreur si la clé tombe ensuite en panne.
    keyPool.markFailure(dataDir, 'rotation-model', summary.keys[1].id, 'PROVIDER_QUOTA');
    const failedAfterSuccess = keyPool.summary(dataDir, 'rotation-model');
    expect(failedAfterSuccess.keys[1]).toMatchObject({
      state: 'exhausted',
      lastError: 'PROVIDER_QUOTA',
    });
    expect(failedAfterSuccess.keys[1].lastUsedAt).toBeTruthy();
    keyPool.reset(dataDir, 'rotation-model');
    expect(keyPool.pickKey(dataDir, 'rotation-model').apiKey).toBe('sk-key-1111111111111111');
    keyPool.markFailure(
      dataDir,
      'rotation-model',
      keyPool.pickKey(dataDir, 'rotation-model')?.id || '',
      'PROVIDER_QUOTA',
    );

    // Toutes les clés épuisées : la requête échoue proprement sans réessayer la même clé.
    keyPool.markFailure(dataDir, 'rotation-model', summary.keys[1].id, 'PROVIDER_QUOTA');
    const seenBefore = seen.length;
    await expect(
      requests.chat({
        settings: {
          baseUrl: server.baseUrl,
          apiKey: 'sk-principale-ignoree',
          agentModel: 'rotation-model',
          timeoutMs: 3000,
        },
        model: 'rotation-model',
        messages: [{ role: 'user', content: 'encore' }],
        maxTokens: 64,
        timeoutMs: 3000,
      }),
    ).rejects.toMatchObject({ code: 'ALL_PROVIDERS_FAILED', lastCode: 'PROVIDER_QUOTA' });
    expect(seen.length).toBe(seenBefore);
  });

  it('tourne au-delà de 8 clés dans une même requête', async () => {
    const dataDir = tempDir();
    await initArtifacts(dataDir);
    const keys = Array.from({ length: 12 }, (_, index) => `sk-rotation-${String(index + 1).padStart(4, '0')}`);
    const failing = new Set(keys.slice(0, 10));
    const seen: string[] = [];
    const server = await startServer((req, body, res) => {
      const auth = String(req.headers.authorization || '');
      seen.push(auth);
      if (failing.has(auth.replace(/^Bearer /, ''))) {
        res.writeHead(429, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: { message: 'rate limit' } }));
        return;
      }
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({
        choices: [{ message: { content: `ok ${body.model}` } }],
        usage: { total_tokens: 5 },
      }));
    });
    keyPool.addKeys(dataDir, 'many-model', keys);
    const requests = requestsModule.createRequests({ dataDir });
    const answer = await requests.chat({
      settings: {
        baseUrl: server.baseUrl,
        apiKey: 'sk-principale-ignoree',
        agentModel: 'many-model',
        timeoutMs: 3000,
      },
      model: 'many-model',
      messages: [{ role: 'user', content: 'salut' }],
      maxTokens: 64,
      timeoutMs: 3000,
    });
    expect(answer.content).toBe('ok many-model');
    expect(seen).toHaveLength(11);
    expect(answer.attempts).toHaveLength(11);
    expect(answer.attempts[10]).toMatchObject({ ok: true, key: '••••0011' });
    expect(keyPool.summary(dataDir, 'many-model')).toMatchObject({
      total: 12,
      available: 2,
      exhausted: 10,
    });
  });

  it('ne réécrit pas le fichier du pool sur un appel réussi avec des milliers de clés', async () => {
    const dataDir = tempDir();
    await initArtifacts(dataDir);
    const keys = Array.from({ length: 1500 }, (_, index) => `sk-many-${String(index + 1).padStart(5, '0')}`).join('\n');
    const added = keyPool.addKeys(dataDir, 'bulk-success', keys);
    const poolFile = keyPool.fileOf(dataDir);
    const before = fs.readFileSync(poolFile, 'utf8');
    const beforeMtime = fs.statSync(poolFile).mtimeMs;
    const server = await startServer((_req, body, res) => {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({
        choices: [{ message: { content: `ok ${body.model}` } }],
        usage: { total_tokens: 5 },
      }));
    });
    const requests = requestsModule.createRequests({ dataDir });
    const answer = await requests.chat({
      settings: {
        baseUrl: server.baseUrl,
        apiKey: 'sk-principale-ignoree',
        agentModel: 'bulk-success',
        timeoutMs: 3000,
      },
      model: 'bulk-success',
      messages: [{ role: 'user', content: 'salut' }],
      maxTokens: 64,
      timeoutMs: 3000,
    });
    expect(answer.content).toBe('ok bulk-success');
    expect(fs.readFileSync(poolFile, 'utf8')).toBe(before);
    expect(fs.statSync(poolFile).mtimeMs).toBe(beforeMtime);
    const summary = keyPool.summary(dataDir, 'bulk-success');
    expect(summary.keys[0].id).toBe(added.keys[0].id);
    expect(summary.keys[0].lastUsedAt).toBeTruthy();
    // La dernière utilisation est persistée à la prochaine écriture réelle du pool.
    keyPool.next(dataDir, 'bulk-success');
    const persisted = JSON.parse(artifacts.readText(poolFile));
    expect(persisted.pools['bulk-success'].keys[0].lastUsedAt).toBeTruthy();
  });
});

describe('routage par fournisseur de chaque modèle', () => {
  it('envoie un modèle Kilo vers Kilo même si le principal est Magnitude local', () => {
    const settings = {
      baseUrl: 'http://127.0.0.1:10100/inference/v1',
      magnitudeBaseUrl: 'http://127.0.0.1:10100/inference/v1',
      allowNoKey: true,
      providers: [],
    };
    const routes = requestsModule.routesFor(settings, 'kilo-auto/free', { provider: 'Kilo Code' });
    expect(routes).toHaveLength(1);
    expect(routes[0]).toMatchObject({
      baseUrl: 'https://api.kilo.ai/api/gateway',
      apiKey: '',
      allowNoKey: true,
      model: 'kilo-auto/free',
      provider: 'Kilo Code',
      local: false,
      magnitude: false,
    });
  });

  it('garde Magnitude local pour un modèle local', () => {
    const settings = {
      baseUrl: 'http://127.0.0.1:10100/inference/v1',
      magnitudeBaseUrl: 'http://127.0.0.1:10100/inference/v1',
      allowNoKey: true,
      providers: [],
    };
    const routes = requestsModule.routesFor(settings, 'hf:qwen/local', { provider: 'Fournisseur local' });
    expect(routes[0]).toMatchObject({
      baseUrl: 'http://127.0.0.1:10100/inference/v1',
      apiKey: 'magnitude-local',
      model: 'hf:qwen/local',
      local: true,
      magnitude: true,
    });
  });

  it('garde le fournisseur principal local sur un port personnalisé', () => {
    const settings = {
      baseUrl: 'http://127.0.0.1:54321/v1',
      apiKey: 'cle-locale',
      magnitudeBaseUrl: 'http://127.0.0.1:10100/inference/v1',
      providers: [],
    };
    const routes = requestsModule.routesFor(settings, 'alpha', { provider: 'Local' });
    expect(routes).toHaveLength(1);
    expect(routes[0]).toMatchObject({
      baseUrl: settings.baseUrl,
      apiKey: 'cle-locale',
      model: 'alpha',
      primary: true,
      local: true,
      magnitude: false,
    });
  });

  it('route un modèle local vers Magnitude local quand le principal est distant', () => {
    const settings = {
      baseUrl: 'https://api.groq.com/openai/v1',
      apiKey: 'sk-groq',
      magnitudeBaseUrl: 'http://127.0.0.1:10100/inference/v1',
      providers: [],
    };
    const routes = requestsModule.routesFor(settings, 'qwen-local', { provider: 'Fournisseur local' });
    expect(routes).toHaveLength(1);
    expect(routes[0]).toMatchObject({
      baseUrl: 'http://127.0.0.1:10100/inference/v1',
      apiKey: 'magnitude-local',
      model: 'qwen-local',
      local: true,
      magnitude: true,
    });
  });

  it('utilise le fournisseur configuré du modèle avant les secours', () => {
    const settings = {
      baseUrl: 'http://127.0.0.1:10100/inference/v1',
      magnitudeBaseUrl: 'http://127.0.0.1:10100/inference/v1',
      allowNoKey: true,
      providers: [
        { id: 'p-kilo', name: 'Kilo Code', baseUrl: 'https://api.kilo.ai/api/gateway', model: 'modele-secours', apiKey: 'sk-kilo', enabled: true },
        { id: 'p-other', name: 'Autre', baseUrl: 'https://autre.test/v1', model: 'autre-modele', apiKey: 'sk-autre', enabled: true },
      ],
    };
    const routes = requestsModule.routesFor(settings, 'kilo-auto/free', { provider: 'Kilo Code' });
    expect(routes[0]).toMatchObject({
      id: 'p-kilo',
      baseUrl: 'https://api.kilo.ai/api/gateway',
      apiKey: 'sk-kilo',
      model: 'kilo-auto/free',
      primary: true,
    });
    expect(routes.some((row: any) => row.baseUrl === settings.baseUrl)).toBe(false);
    expect(routes[1]).toMatchObject({ id: 'p-other', model: 'autre-modele', primary: false });
  });

  it('garde le routage principal pour un fournisseur inconnu', () => {
    const routes = requestsModule.routesFor(
      { baseUrl: 'https://api.test/v1', apiKey: 'cle-test', providers: [] },
      'modele-test',
      { provider: 'Test' },
    );
    expect(routes[0]).toMatchObject({ baseUrl: 'https://api.test/v1', model: 'modele-test', primary: true });
  });
});
