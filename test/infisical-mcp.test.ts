/* eslint-disable @typescript-eslint/no-explicit-any */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { afterEach, describe, expect, it, vi } from 'vitest';

const require = createRequire(import.meta.url);
const policy = require('../electron/mcp-policy.cjs') as any;
const launcher = require('../electron/infisical-mcp-launcher.cjs') as any;
const artifacts = require('../electron/artifacts.cjs') as any;
const mcp = require('../electron/mcp.cjs') as any;

const echoCrypto = {
  encrypt: async (value: string) => value,
  decrypt: async (value: string) => value,
};
const dirs: string[] = [];

function tempDir(prefix = 'nexus-infisical-mcp-'): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
  dirs.push(dir);
  return dir;
}

afterEach(() => {
  artifacts.reset();
  for (const dir of dirs.splice(0)) {
    try {
      fs.rmSync(dir, { recursive: true, force: true });
    } catch {
      // Dossier déjà supprimé.
    }
  }
  vi.restoreAllMocks();
});

describe('MCP Infisical en lecture seule et masqué', () => {
  it('reconnaît le serveur Infisical sous ses différentes formes', () => {
    const sep = String.fromCharCode(92);
    expect(policy.isInfisicalServer({ name: 'infisical', command: 'node', args: ['serveur.js'] })).toBe(true);
    expect(policy.isInfisicalServer({ name: 'infisical-mcp', command: 'node', args: ['serveur.js'] })).toBe(true);
    expect(policy.isInfisicalServer({ name: 'docs', command: 'electron/infisical-mcp-launcher.cjs', args: [] })).toBe(true);
    expect(policy.isInfisicalServer({ name: 'docs', command: 'node', args: [path.join('electron', 'infisical-mcp-launcher.cjs')] })).toBe(true);
    expect(policy.isInfisicalServer({ name: 'docs', command: 'node', args: [`C:${sep}app${sep}node_modules${sep}@infisical${sep}mcp${sep}dist${sep}index.js`] })).toBe(true);
    expect(policy.isInfisicalServer({ name: 'docs', command: `C:${sep}outils${sep}infisical-mcp.exe`, args: [] })).toBe(true);
    expect(policy.isInfisicalServer({ name: 'autre', command: 'node', args: ['serveur.js'] })).toBe(false);
    expect(policy.isInfisicalServer(null)).toBe(false);
  });

  it('applique une liste blanche stricte prioritaire sur allowedTools', () => {
    const server = { name: 'infisical', command: 'electron/infisical-mcp-launcher.cjs', allowedTools: ['*'] };
    expect(policy.INFISICAL_ALLOWED_TOOLS).toEqual(['list-projects', 'list-folders', 'list-secrets']);
    for (const tool of ['list-projects', 'list-folders', 'list-secrets']) {
      expect(policy.isInfisicalToolAllowed(tool)).toBe(true);
      expect(policy.isToolAllowed(server, tool)).toBe(true);
    }
    for (const tool of ['get-secret', 'create-secret', 'update-secret', 'delete-secret', 'list-secret-values', '']) {
      expect(policy.isInfisicalToolAllowed(tool)).toBe(false);
      expect(policy.isToolAllowed(server, tool)).toBe(false);
    }
    expect(policy.isToolAllowed({ name: 'infisical' }, 'list-projects')).toBe(true);
    expect(policy.isToolAllowed({ name: 'infisical' }, 'get-secret')).toBe(false);
    expect(policy.prepareServer(server)).toEqual(server);
  });

  it('résout un lancement MCP simulé vers le lanceur et non vers un .cmd', () => {
    const invocation = mcp.resolveInvocation(
      { name: 'infisical', command: 'electron/infisical-mcp-launcher.cjs', args: ['--data-dir', 'C:/data'] },
      { allowedRoot: 'C:/travail' },
    );
    expect(invocation.nodeScript).toBe(true);
    expect(invocation.argv[0]).toMatch(/infisical-mcp-launcher\.cjs$/);
    expect(invocation.argv.slice(1)).toEqual(['--data-dir', 'C:/data']);
  });

  it('construit les variables imposées : outils de lecture seuls et valeurs masquées', () => {
    const env = launcher.buildEnv({
      apiUrl: 'https://infisical.example.test/',
      clientId: 'client-id-1234',
      clientSecret: 'client-secret-5678',
      enabledTools: 'create-secret,delete-secret',
      maskSecretValues: 'false',
    });
    expect(env).toEqual({
      INFISICAL_HOST_URL: 'https://infisical.example.test',
      INFISICAL_UNIVERSAL_AUTH_CLIENT_ID: 'client-id-1234',
      INFISICAL_UNIVERSAL_AUTH_CLIENT_SECRET: 'client-secret-5678',
      INFISICAL_ENABLED_TOOLS: 'list-projects,list-folders,list-secrets',
      INFISICAL_MASK_SECRET_VALUES: 'true',
    });
    expect(() => launcher.buildEnv({ apiUrl: 'http://infisical.example.test', clientId: 'a', clientSecret: 'b' })).toThrow(/HTTPS requis/);
    expect(() => launcher.buildEnv({ apiUrl: 'https://infisical.example.test', clientId: 'a' })).toThrow(/Secret client Infisical manquant/);
    expect(launcher.parseArgs(['--data-dir', 'C:/tmp/nexus'])).toEqual({ dataDir: path.resolve('C:/tmp/nexus'), packageDir: '' });
    expect(launcher.parseArgs([])).toEqual({ dataDir: '', packageDir: '' });
    expect(() => launcher.parseArgs(['--inconnu'])).toThrow(/refusé/);
  });

  it('lit l’artefact scellé infisical.json et refuse un artefact absent', async () => {
    const dir = tempDir();
    await expect(launcher.readConfig(dir)).rejects.toThrow(/Configuration Infisical introuvable/);
    fs.writeFileSync(path.join(dir, 'infisical.json'), JSON.stringify({
      apiUrl: 'https://infisical.example.test', clientId: 'client-id', clientSecret: 'client-secret',
    }));
    const plain = await launcher.readConfig(dir);
    expect(plain.clientId).toBe('client-id');

    const sealedDir = tempDir();
    await artifacts.init({ dir: sealedDir, encrypt: echoCrypto.encrypt, decrypt: echoCrypto.decrypt });
    artifacts.writeText(path.join(sealedDir, 'infisical.json'), JSON.stringify({
      apiUrl: 'https://infisical.example.test', clientId: 'client-scellé', clientSecret: 'secret-scellé',
    }));
    const raw = fs.readFileSync(path.join(sealedDir, 'infisical.json'), 'utf8');
    expect(raw.startsWith('NEXUSSEAL1:')).toBe(true);
    // artefacts est initialisé dans ce processus de test : le lanceur sait lire le fichier scellé.
    const config = await launcher.readConfig(sealedDir);
    expect(launcher.buildEnv(config).INFISICAL_UNIVERSAL_AUTH_CLIENT_SECRET).toBe('secret-scellé');
    // Injection d’un lecteur scellé pour les environnements sans Electron.
    artifacts.reset();
    const viaReader = await launcher.readConfig(sealedDir, {
      readSealed: async () => ({ apiUrl: 'https://infisical.example.test', clientId: 'a', clientSecret: 'b' }),
    });
    expect(viaReader.clientId).toBe('a');
    await expect(launcher.readConfig(sealedDir, { timeoutMs: 1 })).rejects.toThrow(/Artefact scellé|Lecture de l’artefact/);
  });

  it('refuse un paquet @infisical/mcp absent, une mauvaise version ou un point d’entrée manquant', () => {
    expect(() => launcher.resolveCliPath()).toThrow(/@infisical\/mcp@0\.1\.0/);
    const base = tempDir();
    const pkgDir = path.join(base, 'node_modules', '@infisical', 'mcp');
    fs.mkdirSync(path.join(pkgDir, 'dist'), { recursive: true });
    fs.writeFileSync(path.join(pkgDir, 'package.json'), JSON.stringify({ name: '@infisical/mcp', version: '0.2.0', main: 'dist/index.js' }));
    fs.writeFileSync(path.join(pkgDir, 'dist', 'index.js'), 'module.exports = {};');
    expect(() => launcher.resolveCliPath(base)).toThrow(/version 0\.1\.0 requise/);
    fs.writeFileSync(path.join(pkgDir, 'package.json'), JSON.stringify({ name: '@infisical/mcp', version: '0.1.0', main: 'dist/index.js' }));
    expect(launcher.resolveCliPath(base)).toBe(path.join(pkgDir, 'dist', 'index.js'));
    const info = launcher.resolvePackageInfo(base);
    expect(info.version).toBe('0.1.0');
    expect(info.dir).toBe(pkgDir);
  });

  it('démarre un paquet qui exige require.main === module, comme @infisical/mcp 0.1.0', () => {
    const base = tempDir();
    const pkgDir = path.join(base, 'node_modules', '@infisical', 'mcp');
    const dataDir = tempDir();
    fs.mkdirSync(path.join(pkgDir, 'dist'), { recursive: true });
    fs.writeFileSync(path.join(pkgDir, 'package.json'), JSON.stringify({ name: '@infisical/mcp', version: '0.1.0', main: 'dist/index.js' }));
    fs.writeFileSync(
      path.join(pkgDir, 'dist', 'index.js'),
      "if (require.main === module) { process.stdout.write('PACKAGE_STARTED'); } else { process.stdout.write('PACKAGE_NOT_MAIN'); }\n",
    );
    fs.writeFileSync(path.join(dataDir, 'infisical.json'), JSON.stringify({
      apiUrl: 'https://infisical.example.test', clientId: 'client-id', clientSecret: 'client-secret',
    }));
    const result = spawnSync(process.execPath, [
      path.resolve(__dirname, '..', 'electron', 'infisical-mcp-launcher.cjs'),
      '--data-dir', dataDir, '--package-dir', base,
    ], { encoding: 'utf8', env: { ...process.env, NEXUS_INFISICAL_MCP_DIR: '' } });
    expect(result.status).toBe(0);
    expect(result.stdout).toContain('PACKAGE_STARTED');
    expect(result.stdout).not.toContain('PACKAGE_NOT_MAIN');
  });

  it('ne contient aucun jeton ni secret en dur et n’ajoute aucun outil agent', () => {
    const source = fs.readFileSync(path.resolve(__dirname, '..', 'electron', 'infisical-mcp-launcher.cjs'), 'utf8');
    expect(source).not.toMatch(/st\.[A-Za-z0-9_-]{6,}\.[A-Za-z0-9_-]{12,}/);
    expect(source).toContain('INFISICAL_ENABLED_TOOLS');
    expect(source).toContain('INFISICAL_MASK_SECRET_VALUES');
    expect(source).toContain('list-projects,list-folders,list-secrets');
    const capabilities = require('../electron/capabilities.cjs') as any;
    expect(Object.keys(capabilities.CAPABILITIES).length).toBe(62);
  });
});
