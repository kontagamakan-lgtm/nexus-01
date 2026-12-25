/* eslint-disable @typescript-eslint/no-explicit-any */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const require = createRequire(import.meta.url);
const infisical = require('../electron/infisical.cjs') as any;
const { registerInfisical } = require('../electron/ipc-infisical.cjs') as any;
const keyPool = require('../electron/key-pool.cjs') as any;
const artifacts = require('../electron/artifacts.cjs') as any;
const audit = require('../electron/audit.cjs') as any;
const security = require('../electron/security.cjs') as any;

const echoCrypto = {
  encrypt: async (value: string) => value,
  decrypt: async (value: string) => value,
};

let dataDir = '';

async function initDataDir(): Promise<string> {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'nexus-infisical-sync-'));
  await artifacts.init({ dir, encrypt: echoCrypto.encrypt, decrypt: echoCrypto.decrypt });
  return dir;
}

beforeEach(async () => {
  dataDir = await initDataDir();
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

describe('synchronisation manuelle Infisical → pools de clés', () => {
  it('scelle la configuration dans infisical.json sans exposer les identifiants dans la vue publique', () => {
    expect(infisical.status(dataDir).configured).toBe(false);
    const saved = infisical.saveConfig(dataDir, {
      mode: 'api',
      apiUrl: 'https://infisical.example.test/',
      projectId: 'projet-1',
      environment: 'prod',
      secretPath: 'app',
      recursive: true,
      clientId: 'client-id-1234',
      clientSecret: 'secret-client-5678',
      targetModel: 'modele-a',
      selectedSecrets: ['CLE_A', 'CLE_B', 'CLE_A'],
    });
    expect(saved.configured).toBe(true);
    expect(saved.mode).toBe('api');
    expect(saved.apiUrl).toBe('https://infisical.example.test');
    expect(saved.secretPath).toBe('/app');
    expect(saved.hasClientId).toBe(true);
    expect(saved.hasClientSecret).toBe(true);
    expect(saved.clientIdHint).toBe('••••1234');
    expect(saved.clientSecretHint).toBe('••••••••');
    expect(saved.selectedSecrets).toEqual(['CLE_A', 'CLE_B']);
    expect(saved.mcpTools).toEqual(['list-projects', 'list-folders', 'list-secrets']);
    const publicJson = JSON.stringify(saved);
    expect(publicJson).not.toContain('client-id-1234');
    expect(publicJson).not.toContain('secret-client-5678');

    const raw = fs.readFileSync(path.join(dataDir, 'infisical.json'), 'utf8');
    expect(raw.startsWith('NEXUSSEAL1:')).toBe(true);
    expect(raw).not.toContain('client-id-1234');
    expect(raw).not.toContain('secret-client-5678');
    const loaded = infisical.loadConfig(dataDir);
    expect(loaded.clientId).toBe('client-id-1234');
    expect(loaded.clientSecret).toBe('secret-client-5678');
    expect(loaded.recursive).toBe(true);

    // Un enregistrement sans identifiants conserve les valeurs déjà scellées.
    infisical.saveConfig(dataDir, { environment: 'dev' });
    expect(infisical.loadConfig(dataDir).clientSecret).toBe('secret-client-5678');
    expect(infisical.loadConfig(dataDir).environment).toBe('dev');
    infisical.saveConfig(dataDir, { clearClientSecret: true });
    expect(infisical.loadConfig(dataDir).clientSecret).toBe('');
    expect(infisical.loadConfig(dataDir).clientId).toBe('client-id-1234');
    expect(audit.listEvents(dataDir, 200).filter((event: any) => event.type === 'infisical_config_saved').length).toBeGreaterThanOrEqual(3);
  });

  it('refuse les configurations invalides et les URL non HTTPS hors local', () => {
    expect(() => infisical.saveConfig(dataDir, { mode: 'autre' })).toThrow(/Mode Infisical invalide/);
    expect(() => infisical.saveConfig(dataDir, { apiUrl: 'http://infisical.example.test' })).toThrow(/HTTPS requis/);
    expect(infisical.saveConfig(dataDir, { apiUrl: 'http://127.0.0.1:8080' }).apiUrl).toBe('http://127.0.0.1:8080');
    expect(() => infisical.saveConfig(dataDir, { apiUrl: 'https://user:pass@infisical.example.test' })).toThrow(/identifiants/);
    expect(() => infisical.saveConfig(dataDir, { projectId: 'projet avec espace' })).toThrow(/Projet Infisical invalide/);
    expect(() => infisical.saveConfig(dataDir, { secretPath: '/app;rm' })).toThrow(/Dossier Infisical invalide/);
    expect(() => infisical.saveConfig(dataDir, { environment: 'prod\n' })).not.toThrow();
    expect(() => infisical.saveConfig(dataDir, { environment: 'prod\nx' })).toThrow();
  });

  it('parse les variantes JSON de la CLI et de l’API', () => {
    expect(infisical.parseSecretsPayload('[{"key":"A","value":"1"},{"Key":"B","Value":"2"}]')).toEqual([
      { name: 'A', value: '1' },
      { name: 'B', value: '2' },
    ]);
    expect(infisical.parseSecretsPayload({ secrets: [{ secretKey: 'C', secretValue: '3' }] })).toEqual([
      { name: 'C', value: '3' },
    ]);
    expect(infisical.parseSecretsPayload({ D: '4' })).toEqual([{ name: 'D', value: '4' }]);
    expect(() => infisical.parseSecretsPayload('pas du json')).toThrow(/JSON Infisical illisible/);
    expect(() => infisical.parseSecretsPayload('{"x":1}')).not.toThrow();
  });

  it('mode CLI simple : liste les noms sans valeur, sélectionne, ajoute au pool ciblé et ne touche à rien d’autre', async () => {
    infisical.saveConfig(dataDir, {
      mode: 'cli',
      cliPath: 'infisical-test',
      projectId: 'projet-1',
      environment: 'prod',
      secretPath: '/app',
      recursive: false,
      targetModel: 'modele-a',
      selectedSecrets: ['CLE_A', 'CLE_B'],
    });
    const calls: any[] = [];
    const runCli = vi.fn(async (file: string, args: string[]) => {
      calls.push({ file, args });
      return {
        stdout: JSON.stringify([
          { secretKey: 'CLE_A', secretValue: 'sk-aaaa1111' },
          { secretKey: 'CLE_B', secretValue: 'sk-bbbb2222' },
          { secretKey: 'CLE_C', secretValue: 'sk-cccc3333' },
        ]),
        stderr: '',
      };
    });

    const names = await infisical.listSecretNames(dataDir, {}, { runCli });
    expect(names.names).toEqual(['CLE_A', 'CLE_B', 'CLE_C']);
    expect(names.count).toBe(3);
    expect(JSON.stringify(names)).not.toContain('sk-');
    expect(calls[0].file).toBe('infisical-test');
    expect(calls[0].args).toEqual([
      'secrets-manager', 'secrets', 'export', '--format=json',
      '--projectId=projet-1', '--env=prod', '--path=/app',
    ]);

    const before = fs.readdirSync(dataDir).sort();
    const result = await infisical.syncToPool(dataDir, { model: 'modele-a' }, { runCli });
    expect(result.mode).toBe('cli');
    expect(result.model).toBe('modele-a');
    expect(result.fetched).toBe(3);
    expect(result.selected).toBe(2);
    expect(result.added).toBe(2);
    expect(result.duplicates).toBe(0);
    expect(result.rejected).toBe(0);
    expect(result.capped).toBe(0);
    expect(result.hints).toEqual(['••••1111', '••••2222']);
    expect(result.addedKeys.map((row: any) => row.label)).toEqual(['CLE_A', 'CLE_B']);
    expect(result.total).toBe(2);
    const resultJson = JSON.stringify(result);
    for (const secret of ['sk-aaaa1111', 'sk-bbbb2222', 'sk-cccc3333']) {
      expect(resultJson).not.toContain(secret);
    }
    expect(resultJson).not.toContain('secretValue');

    const pool = keyPool.summary(dataDir, 'modele-a');
    expect(pool.total).toBe(2);
    expect(pool.keys.map((row: any) => row.label)).toEqual(['CLE_A', 'CLE_B']);
    expect(pool.keys.every((row: any) => !('apiKey' in row))).toBe(true);
    const poolRaw = fs.readFileSync(path.join(dataDir, 'model-key-pools.json'), 'utf8');
    expect(poolRaw.startsWith('NEXUSSEAL1:')).toBe(true);
    expect(poolRaw).not.toContain('sk-aaaa1111');
    expect(fs.existsSync(path.join(dataDir, 'apiKey'))).toBe(false);
    expect(fs.existsSync(path.join(dataDir, 'providers'))).toBe(false);
    expect(fs.existsSync(path.join(dataDir, 'mcpServers'))).toBe(false);
    expect(fs.existsSync(path.join(dataDir, 'vault.enc'))).toBe(false);
    const after = fs.readdirSync(dataDir).sort();
    expect(after).toEqual(expect.arrayContaining(['audit', 'infisical.json', 'model-key-pools.json']));
    expect(before.some((name) => name === 'vault.enc')).toBe(false);

    const again = await infisical.syncToPool(dataDir, { model: 'modele-a' }, { runCli });
    expect(again.added).toBe(0);
    expect(again.duplicates).toBe(2);
    expect(again.total).toBe(2);

    const explicit = await infisical.syncToPool(
      dataDir,
      { model: 'modele-b', secrets: ['CLE_C', 'ABSENT'] },
      { runCli },
    );
    expect(explicit.added).toBe(1);
    expect(explicit.missingCount).toBe(1);
    expect(explicit.missingNames).toEqual(['ABSENT']);
    expect(explicit.hints).toEqual(['••••3333']);
    expect(keyPool.summary(dataDir, 'modele-b').total).toBe(1);
    expect(audit.listEvents(dataDir, 200).some((event: any) => event.type === 'infisical_sync')).toBe(true);
    expect(JSON.stringify(audit.listEvents(dataDir, 200))).not.toContain('sk-aaaa1111');
  });

  it('mode CLI récursif : utilise secrets get --output=json --recursive, accepté par la CLI 0.46.3', async () => {
    infisical.saveConfig(dataDir, {
      mode: 'cli',
      cliPath: 'infisical-test',
      projectId: 'projet-1',
      environment: 'prod',
      secretPath: '/app',
      recursive: true,
    });
    const calls: any[] = [];
    const runCli = vi.fn(async (file: string, args: string[]) => {
      calls.push({ file, args });
      return {
        stdout: JSON.stringify([
          { secretKey: 'CLE_RACINE', secretValue: 'sk-racine1111' },
          { secretKey: 'CLE_ENFANT', secretValue: 'sk-enfant2222' },
        ]),
        stderr: '',
      };
    });
    const names = await infisical.listSecretNames(dataDir, {}, { runCli });
    expect(names.names).toEqual(['CLE_RACINE', 'CLE_ENFANT']);
    expect(calls[0].args).toEqual([
      'secrets-manager', 'secrets', 'get', '--output=json',
      '--projectId=projet-1', '--env=prod', '--path=/app', '--recursive',
    ]);
  });

  it('mode CLI : les erreurs et sorties de la CLI sont masquées', async () => {
    infisical.saveConfig(dataDir, { mode: 'cli', projectId: 'projet-1', environment: 'dev', secretPath: '/' });
    const runCli = vi.fn(async () => { throw new Error('échec avec Bearer abcdefghijklmnop et st.abc123.defghijkl'); });
    await expect(infisical.listSecretNames(dataDir, {}, { runCli })).rejects.toMatchObject({ code: 'INFISICAL_CLI' });
    try {
      await infisical.listSecretNames(dataDir, {}, { runCli });
    } catch (err: any) {
      expect(err.message).not.toContain('abcdefghijklmnop');
      expect(err.message).not.toContain('defghijkl');
      expect(err.message).toContain('[MASQUÉ');
    }
    const bad = vi.fn(async () => { throw new Error('boom st.abc123.defghijkl'); });
    await expect(infisical.listSecretNames(dataDir, {}, { runCli: bad })).rejects.toThrow(/Échec de la CLI Infisical/);
    try {
      await infisical.listSecretNames(dataDir, {}, { runCli: bad });
    } catch (err: any) {
      expect(err.message).not.toContain('defghijkl');
    }
  });

  it('mode API v4 : identité machine Universal Auth, en-tête Bearer, masquage et erreurs sans fuite', async () => {
    infisical.saveConfig(dataDir, {
      mode: 'api',
      apiUrl: 'https://infisical.example.test',
      projectId: 'projet-1',
      environment: 'prod',
      secretPath: '/app',
      clientId: 'client-id-1234',
      clientSecret: 'client-secret-5678',
      targetModel: 'modele-api',
    });
    const requests: any[] = [];
    const fetchImpl = vi.fn(async (url: string, options: any = {}) => {
      requests.push({ url, options });
      if (url.endsWith('/api/v1/auth/universal-auth/login')) {
        return { status: 200, text: async () => JSON.stringify({ accessToken: 'jeton-acces-9999' }) };
      }
      if (url.includes('/api/v4/secrets?')) {
        return {
          status: 200,
          text: async () => JSON.stringify({
            secrets: [
              { secretKey: 'CLE_API', secretValue: 'sk-api-secret-7777' },
              { secretKey: 'CLE_AUTRE', secretValue: 'sk-api-secret-8888' },
            ],
          }),
        };
      }
      throw new Error('URL inattendue');
    });
    const result = await infisical.syncToPool(
      dataDir,
      { model: 'modele-api', secrets: ['CLE_API'] },
      { fetchImpl },
    );
    expect(result.mode).toBe('api');
    expect(result.fetched).toBe(2);
    expect(result.selected).toBe(1);
    expect(result.added).toBe(1);
    expect(result.hints).toEqual(['••••7777']);
    expect(JSON.stringify(result)).not.toContain('sk-api-secret');
    expect(JSON.stringify(result)).not.toContain('jeton-acces-9999');
    expect(requests).toHaveLength(2);
    expect(requests[0].url).toBe('https://infisical.example.test/api/v1/auth/universal-auth/login');
    expect(requests[0].options.method).toBe('POST');
    expect(requests[0].options.headers['Content-Type']).toBe('application/json');
    expect(JSON.parse(requests[0].options.body)).toEqual({ clientId: 'client-id-1234', clientSecret: 'client-secret-5678' });
    expect(requests[1].url).toContain('https://infisical.example.test/api/v4/secrets?');
    expect(requests[1].url).toContain('projectId=projet-1');
    expect(requests[1].url).toContain('environment=prod');
    expect(requests[1].url).toContain('secretPath=%2Fapp');
    expect(requests[1].options.headers.Authorization).toBe('Bearer jeton-acces-9999');
    expect(JSON.stringify(audit.listEvents(dataDir, 200))).not.toContain('client-secret-5678');
    expect(JSON.stringify(audit.listEvents(dataDir, 200))).not.toContain('jeton-acces-9999');

    // Refus d’authentification : aucun corps ni jeton dans le message.
    const denyFetch = vi.fn(async () => ({
      status: 401,
      text: async () => JSON.stringify({ message: 'refusé avec jeton-acces-9999 et sk-api-secret-7777' }),
    }));
    await expect(infisical.listSecretNames(dataDir, {}, { fetchImpl: denyFetch })).rejects.toMatchObject({ code: 'INFISICAL_AUTH' });
    try {
      await infisical.listSecretNames(dataDir, {}, { fetchImpl: denyFetch });
    } catch (err: any) {
      expect(err.message).toContain('Authentification ou permission Infisical refusée.');
      expect(err.message).not.toContain('jeton-acces-9999');
      expect(err.message).not.toContain('sk-api-secret-7777');
    }

    const invalidJson = vi.fn(async () => ({ status: 200, text: async () => 'pas du json secret-zzzz' }));
    await expect(infisical.listSecretNames(dataDir, {}, { fetchImpl: invalidJson })).rejects.toMatchObject({ code: 'INFISICAL_FORMAT' });
    try {
      await infisical.listSecretNames(dataDir, {}, { fetchImpl: invalidJson });
    } catch (err: any) {
      expect(err.message).not.toContain('secret-zzzz');
    }
  });

  it('exige l’identité machine en mode API et un modèle cible pour la synchronisation', async () => {
    infisical.saveConfig(dataDir, { mode: 'api', projectId: 'projet-1', environment: 'dev', secretPath: '/' });
    await expect(infisical.listSecretNames(dataDir, {}, { fetchImpl: vi.fn() })).rejects.toThrow(/Universal Auth requis/);
    infisical.saveConfig(dataDir, { mode: 'cli', projectId: 'projet-1', environment: 'dev', secretPath: '/' });
    await expect(infisical.syncToPool(dataDir, {}, { runCli: vi.fn() })).rejects.toThrow(/Modèle cible obligatoire/);
    await expect(infisical.listSecretNames(dataDir, { projectId: '' }, { runCli: vi.fn() })).rejects.toThrow(/Projet Infisical obligatoire/);
  });

  it('construit les variables MCP imposées sans les journaliser', () => {
    const env = infisical.buildMcpEnv({
      apiUrl: 'https://infisical.example.test',
      clientId: 'client-id-1234',
      clientSecret: 'client-secret-5678',
    });
    expect(env).toEqual({
      INFISICAL_HOST_URL: 'https://infisical.example.test',
      INFISICAL_UNIVERSAL_AUTH_CLIENT_ID: 'client-id-1234',
      INFISICAL_UNIVERSAL_AUTH_CLIENT_SECRET: 'client-secret-5678',
      INFISICAL_ENABLED_TOOLS: 'list-projects,list-folders,list-secrets',
      INFISICAL_MASK_SECRET_VALUES: 'true',
    });
    expect(() => infisical.buildMcpEnv({ apiUrl: 'https://infisical.example.test', clientId: 'x' })).toThrow(/incomplète/);
    expect(security.redactValue(env).INFISICAL_UNIVERSAL_AUTH_CLIENT_SECRET).toBe(security.MASK);
  });

  it('enregistre les canaux IPC infisical:status, save, names, list-secrets et sync', async () => {
    const handlers = new Map<string, (payload?: any) => any>();
    registerInfisical({
      handle: (channel: string, fn: (payload?: any) => any) => handlers.set(channel, fn),
      dataDir,
    });
    expect([...handlers.keys()].sort()).toEqual([
      'infisical:list-secrets', 'infisical:names', 'infisical:save', 'infisical:status', 'infisical:sync',
    ]);
    expect(handlers.get('infisical:status')?.().configured).toBe(false);
    handlers.get('infisical:save')?.({ mode: 'cli', projectId: 'projet-1', environment: 'dev', secretPath: '/' });
    expect(handlers.get('infisical:status')?.().projectId).toBe('projet-1');
  });
});
