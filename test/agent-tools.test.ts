/* eslint-disable @typescript-eslint/no-explicit-any */
import { afterEach, describe, expect, it } from 'vitest';
import fs from 'node:fs';
import http from 'node:http';
import https from 'node:https';
import os from 'node:os';
import tls from 'node:tls';
import path from 'node:path';
import { createRequire } from 'node:module';
import {
  createRealCrypto,
  startLocalProvider,
  type LocalProvider,
} from './helpers/backend-fixtures';

const require = createRequire(import.meta.url);
const createToolbox = require('../electron/tools.cjs').createToolbox as any;
const requestsModule = require('../electron/requests.cjs') as any;
const vault = require('../electron/vault.cjs') as any;
const webTools = require('../electron/web-tools.cjs') as any;
const capabilities = require('../electron/capabilities.cjs') as any;
const approvalModule = require('../electron/approval.cjs') as any;
const createFsTools = require('../electron/fs-tools.cjs').createFsTools as any;
const memory = require('../electron/memory.cjs') as any;
const createAgent = require('../electron/agent.cjs').createAgent as any;
const toolSignature = require('../electron/agent.cjs').toolSignature as any;
const traces = require('../electron/traces.cjs') as any;
const audit = require('../electron/audit.cjs') as any;
const artifacts = require('../electron/artifacts.cjs') as any;
const tempDirs: string[] = [];
const providers: LocalProvider[] = [];

async function localProvider(options: Parameters<typeof startLocalProvider>[0] = {}) {
  const provider = await startLocalProvider(options);
  providers.push(provider);
  return provider;
}

async function waitFor(check: () => boolean, timeoutMs = 5000): Promise<void> {
  const started = Date.now();
  while (!check()) {
    if (Date.now() - started > timeoutMs) throw new Error('Condition non atteinte à temps.');
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
}

function tempDir(prefix = 'nexus-test-'): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
  tempDirs.push(dir);
  return dir;
}

async function initArtifacts(dir: string) {
  const bridge = createRealCrypto();
  const state = await artifacts.init({
    dir,
    encrypt: bridge.encrypt,
    decrypt: bridge.decrypt,
  });
  expect(state).toMatchObject({ ok: true, mode: 'sealed' });
}

function baseSettings(root: string, extra: Record<string, unknown> = {}) {
  return {
    allowedRoot: root,
    webEnabled: true,
    browserEnabled: false,
    shellEnabled: false,
    obsidianEnabled: false,
    autonomyMode: false,
    agentModel: 'alpha-local',
    apiKey: 'cle-locale',
    priceInputPerM: 0,
    priceOutputPerM: 0,
    timeoutMs: 5000,
    agentMaxSteps: 8,
    contextBudgetTokens: 4000,
    ...extra,
  };
}

function autoApproval() {
  return approvalModule.createApproval({ autoApprove: () => true });
}

afterEach(async () => {
  artifacts.reset();
  for (const provider of providers.splice(0)) {
    await provider.close();
  }
  for (const dir of tempDirs.splice(0)) {
    try {
      fs.rmSync(dir, { recursive: true, force: true });
    } catch {
      // Dossier temporaire déjà supprimé.
    }
  }
});

describe('contrat de sécurité et outils fichiers', () => {
  it('valide les 62 outils et refuse la lecture hors dossier autorisé', async () => {
    const dataDir = tempDir('nexus-data-');
    await initArtifacts(dataDir);
    const root = tempDir('nexus-root-');
    const outside = path.join(tempDir('nexus-out-'), 'secret.txt');
    fs.writeFileSync(outside, 'secret');
    fs.writeFileSync(path.join(root, 'note.txt'), 'bonjour');
    const settings = baseSettings(root);
    const toolbox = createToolbox({ dataDir, settings, approval: autoApproval() });
    expect(capabilities.validateCapabilities(toolbox.tools)).toEqual([]);
    expect(toolbox.tools.length).toBe(62);
    expect(toolbox.tools.some((tool: any) => tool.name === 'vault_generate_password')).toBe(false);
    const read = await toolbox.execute('fs_read_text', { path: 'note.txt' });
    expect(read.text).toBe('bonjour');
    await expect(toolbox.execute('fs_read_text', { path: '../secret.txt' })).rejects.toThrow();
    await expect(toolbox.execute('fs_read_text', { path: outside })).rejects.toThrow();
    const noRoot = createToolbox({ dataDir, settings: { ...settings, allowedRoot: '' }, approval: autoApproval() });
    await expect(noRoot.execute('fs_list', {})).rejects.toThrow(/dossier de travail/i);
  });

  it('écrit, organise et annule les actions par transaction', async () => {
    const dataDir = tempDir('nexus-data-');
    await initArtifacts(dataDir);
    const root = tempDir('nexus-root-');
    fs.writeFileSync(path.join(root, 'a.txt'), 'avant');
    const settings = baseSettings(root);
    const toolbox = createToolbox({ dataDir, settings, approval: autoApproval() });
    const fsTools = createFsTools({ dataDir });
    await toolbox.execute('fs_write_text', { path: 'a.txt', content: 'après' }, { runId: 'tx-write', settings });
    await toolbox.execute('fs_write_text', { path: 'nouveau.txt', content: 'neuf' }, { runId: 'tx-write', settings });
    expect(fs.readFileSync(path.join(root, 'a.txt'), 'utf8')).toBe('après');
    expect(fs.existsSync(path.join(root, 'nouveau.txt'))).toBe(true);
    const undone = fsTools.undo('tx-write');
    expect(undone.ok).toBe(true);
    expect(fs.readFileSync(path.join(root, 'a.txt'), 'utf8')).toBe('avant');
    expect(fs.existsSync(path.join(root, 'nouveau.txt'))).toBe(false);

    await toolbox.execute('fs_write_text', { path: 'photo.png', content: 'image' }, { runId: 'tx-setup', settings });
    await toolbox.execute('fs_write_text', { path: 'code.ts', content: 'let a = 1;' }, { runId: 'tx-setup', settings });
    const preview = await toolbox.execute('fs_organize', {}, { runId: 'tx-org', settings });
    expect(preview.dryRun).toBe(true);
    expect(fs.existsSync(path.join(root, 'Images'))).toBe(false);
    const applied = await toolbox.execute('fs_organize', { dryRun: false }, { runId: 'tx-org', settings });
    expect(applied.moved).toBeGreaterThanOrEqual(2);
    expect(fs.existsSync(path.join(root, 'Images', 'photo.png'))).toBe(true);
    expect(fs.existsSync(path.join(root, 'Code', 'code.ts'))).toBe(true);
    const undoOrg = fsTools.undo('tx-org');
    expect(undoOrg.ok).toBe(true);
    expect(fs.existsSync(path.join(root, 'photo.png'))).toBe(true);
    expect(fs.existsSync(path.join(root, 'Images', 'photo.png'))).toBe(false);
  });

  it('demande confirmation et refuse une écriture non approuvée', async () => {
    const dataDir = tempDir('nexus-data-');
    await initArtifacts(dataDir);
    const root = tempDir('nexus-root-');
    const settings = baseSettings(root);
    let seen: any = null;
    const approval = approvalModule.createApproval({ autoApprove: (req: any) => { seen = req; return false; } });
    const toolbox = createToolbox({ dataDir, settings, approval });
    await expect(toolbox.execute('fs_write_text', { path: 'x.txt', content: 'non' })).rejects.toThrow(/refus/i);
    expect(seen.tool).toBe('fs_write_text');
    expect(seen.effect).toBe('write');
    expect(fs.existsSync(path.join(root, 'x.txt'))).toBe(false);
    const auditRows = audit.listEvents(dataDir, 20);
    expect(auditRows.some((row: any) => row.type === 'approval_denied' && row.tool === 'fs_write_text')).toBe(true);
  });

  it('bloque shell et navigateur quand ils sont désactivés', async () => {
    const dataDir = tempDir('nexus-data-');
    await initArtifacts(dataDir);
    const root = tempDir('nexus-root-');
    const toolbox = createToolbox({ dataDir, settings: baseSettings(root), approval: autoApproval() });
    await expect(toolbox.execute('shell_run', { command: 'echo bonjour' })).rejects.toThrow(/désactivé/i);
    await expect(toolbox.execute('browser_open', { url: 'https://example.com' })).rejects.toThrow(/désactivé/i);
  });
});

describe('recherche web et cerveau Obsidian', () => {
  it('recherche, lit une page et refuse les adresses privées', async () => {
    const dataDir = tempDir('nexus-data-');
    await initArtifacts(dataDir);
    const root = tempDir('nexus-root-');
    const htmlPage = '<html><head><title>Page test</title></head><body><script>alert(1)</script><p>Contenu utile sur les pommes.</p></body></html>';
    const searchHtml = '<div class="result results_links"><div class="result__body"><a class="result__a" href="https://example.com/page">Titre exemple</a><a class="result__snippet">Un extrait utile</a></div></div>';
    const fetchImpl = async (url: string) => {
      const text = String(url);
      if (text.includes('duckduckgo')) return { ok: true, status: 200, headers: { get: () => 'text/html' }, text: async () => searchHtml };
      if (text.includes('robots.txt')) return { ok: false, status: 404, headers: { get: () => 'text/plain' }, text: async () => '' };
      return { ok: true, status: 200, headers: { get: () => 'text/html; charset=utf-8' }, text: async () => htmlPage };
    };
    const lookup = async () => [{ address: '93.184.216.34', family: 4 }];
    const toolbox = createToolbox({ dataDir, settings: baseSettings(root), approval: autoApproval(), fetchImpl, lookup });
    const found = await toolbox.execute('web_search', { query: 'pommes' });
    expect(found.results.length).toBe(1);
    expect(found.results[0].url).toBe('https://example.com/page');
    const page = await toolbox.execute('web_fetch', { url: 'https://example.com/page' });
    expect(page.title).toBe('Page test');
    expect(page.text).toContain('pommes');
    expect(page.text).not.toContain('alert(1)');
    await expect(toolbox.execute('web_fetch', { url: 'https://127.0.0.1/admin' })).rejects.toThrow();
    await expect(toolbox.execute('web_fetch', { url: 'http://example.com/page' })).rejects.toThrow();
    const off = createToolbox({ dataDir, settings: baseSettings(root, { webEnabled: false }), approval: autoApproval() });
    await expect(off.execute('web_search', { query: 'test' })).rejects.toThrow(/désactivée/i);
  });

  it('recontrôle les redirections et bloque les adresses privées après résolution DNS', async () => {
    const dataDir = tempDir('nexus-data-');
    await initArtifacts(dataDir);
    const root = tempDir('nexus-root-');
    const fetched: string[] = [];
    const redirectModes: string[] = [];
    const lookup = async (hostname: string) => {
      const host = String(hostname).toLowerCase();
      if (host === 'prive.example') return [{ address: '10.0.0.8', family: 4 }];
      if (host === 'v6.example') return [{ address: 'fd12:3456::1', family: 6 }];
      if (host === 'mapped.example') return [{ address: '::ffff:127.0.0.1', family: 6 }];
      if (host === 'mixte.example') {
        return [
          { address: '93.184.216.34', family: 4 },
          { address: '::1', family: 6 },
        ];
      }
      if (host === 'interne.example') return [{ address: '192.168.1.20', family: 4 }];
      return [{ address: '93.184.216.34', family: 4 }];
    };
    const html = '<html><head><title>Page finale</title></head><body><p>Texte public.</p></body></html>';
    const headers = (values: Record<string, string>) => ({
      get: (name: string) => values[String(name).toLowerCase()] || '',
    });
    const fetchImpl = async (url: string, init: any = {}) => {
      const text = String(url);
      fetched.push(text);
      if (init.redirect) redirectModes.push(String(init.redirect));
      if (text.endsWith('/robots.txt')) {
        return { ok: false, status: 404, headers: headers({ 'content-type': 'text/plain' }), text: async () => '' };
      }
      if (text === 'https://example.com/vers-prive') {
        return {
          ok: false,
          status: 302,
          headers: headers({ location: 'https://interne.example/secret' }),
          text: async () => '',
        };
      }
      if (text === 'https://example.com/vers-local') {
        return {
          ok: false,
          status: 302,
          headers: headers({ location: 'http://127.0.0.1/admin' }),
          text: async () => '',
        };
      }
      if (text === 'https://example.com/redirection') {
        return {
          ok: false,
          status: 301,
          headers: headers({ location: '/finale' }),
          text: async () => '',
        };
      }
      if (text === 'https://example.com/finale') {
        return {
          ok: true,
          status: 200,
          headers: headers({ 'content-type': 'text/html; charset=utf-8' }),
          text: async () => html,
        };
      }
      return { ok: false, status: 404, headers: headers({ 'content-type': 'text/plain' }), text: async () => '' };
    };
    const toolbox = createToolbox({
      dataDir,
      settings: baseSettings(root),
      approval: autoApproval(),
      fetchImpl,
      lookup,
    });

    await expect(toolbox.execute('web_fetch', { url: 'https://prive.example/page' })).rejects.toThrow(/privées/i);
    await expect(toolbox.execute('web_fetch', { url: 'https://v6.example/page' })).rejects.toThrow(/privées/i);
    await expect(toolbox.execute('web_fetch', { url: 'https://mapped.example/page' })).rejects.toThrow(/privées/i);
    await expect(toolbox.execute('web_fetch', { url: 'https://mixte.example/page' })).rejects.toThrow(/privées/i);
    await expect(toolbox.execute('web_fetch', { url: 'https://[fd00::1]/page' })).rejects.toThrow(/privées/i);
    await expect(toolbox.execute('web_fetch', { url: 'https://[fe80::1]/page' })).rejects.toThrow(/privées/i);
    await expect(toolbox.execute('web_fetch', { url: 'https://example.com/vers-prive' })).rejects.toThrow(/privées/i);
    await expect(toolbox.execute('web_fetch', { url: 'https://example.com/vers-local' })).rejects.toThrow(/https/i);
    expect(fetched.some((url) => /prive\.example|v6\.example|mapped\.example|mixte\.example/.test(url))).toBe(false);
    expect(fetched.some((url) => url.includes('[fd00::1]') || url.includes('[fe80::1]'))).toBe(false);
    expect(fetched.some((url) => url.includes('interne.example') || url.includes('127.0.0.1'))).toBe(false);

    const page = await toolbox.execute('web_fetch', { url: 'https://example.com/redirection' });
    expect(page.title).toBe('Page finale');
    expect(page.text).toContain('Texte public');
    expect(fetched).toContain('https://example.com/redirection');
    expect(fetched).toContain('https://example.com/finale');
    expect(redirectModes).toContain('manual');
  });

  it('utilise l’adresse IP validée pour la connexion réelle sans nouvelle résolution DNS', async () => {
    const dataDir = tempDir('nexus-data-');
    await initArtifacts(dataDir);
    const root = tempDir('nexus-root-');
    let lookupCalls = 0;
    let hostHeader = '';
    const server = http.createServer((req, res) => {
      hostHeader = String(req.headers.host || '');
      res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
      res.end('<html><head><title>IP fixe</title></head><body><p>Contenu lié à l’IP validée.</p></body></html>');
    });
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    try {
      const address = server.address();
      if (!address || typeof address === 'string') throw new Error('Serveur local sans port.');
      const lookup = async (hostname: string) => {
        lookupCalls += 1;
        if (hostname !== 'rebind.test') throw new Error('Hôte inattendu.');
        return lookupCalls === 1
          ? [{ address: '127.0.0.1', family: 4 }]
          : [{ address: '10.255.255.1', family: 4 }];
      };
      const toolbox = createToolbox({
        dataDir,
        settings: baseSettings(root),
        approval: autoApproval(),
        lookup,
        allowLocal: true,
        respectRobots: false,
      });
      const page = await toolbox.execute('web_fetch', { url: `http://rebind.test:${address.port}/page` });
      expect(page.title).toBe('IP fixe');
      expect(page.text).toContain('Contenu lié');
      expect(lookupCalls).toBe(1);
      expect(hostHeader).toBe(`rebind.test:${address.port}`);
    } finally {
      await new Promise<void>((resolve) => {
        server.close(() => resolve());
        server.closeAllConnections();
      });
    }
  });

  it('garde le nom d’hôte pour le certificat HTTPS et l’en-tête Host tout en se connectant à l’IP validée', async () => {
    const dataDir = tempDir('nexus-data-');
    await initArtifacts(dataDir);
    const root = tempDir('nexus-root-');
    let lookupCalls = 0;
    let seenSni = '';
    let hostHeader = '';
    let remoteAddress = '';
    const key = fs.readFileSync(new URL('./fixtures/rebind.test.key', import.meta.url), 'utf8');
    const cert = fs.readFileSync(new URL('./fixtures/rebind.test.crt', import.meta.url), 'utf8');
    const ca = fs.readFileSync(new URL('./fixtures/https-test-ca.crt', import.meta.url), 'utf8');
    const secureContext = tls.createSecureContext({ key, cert });
    const server = https.createServer(
      {
        key,
        cert,
        SNICallback: (servername, callback) => {
          seenSni = String(servername || '');
          callback(null, secureContext);
        },
      },
      (req, res) => {
        hostHeader = String(req.headers.host || '');
        remoteAddress = String(req.socket.remoteAddress || '');
        res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
        res.end('<html><head><title>HTTPS épinglé</title></head><body><p>Certificat vérifié par le nom d’hôte.</p></body></html>');
      },
    );
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    try {
      const address = server.address();
      if (!address || typeof address === 'string') throw new Error('Serveur local sans port.');
      const lookup = async (hostname: string) => {
        lookupCalls += 1;
        if (hostname !== 'rebind.test') throw new Error('Hôte inattendu.');
        return lookupCalls === 1
          ? [{ address: '127.0.0.1', family: 4 }]
          : [{ address: '10.255.255.1', family: 4 }];
      };
      const fetchImpl = (url: string, init: any = {}) =>
        webTools.pinnedFetch(url, { ...init, ca });
      const toolbox = createToolbox({
        dataDir,
        settings: baseSettings(root),
        approval: autoApproval(),
        fetchImpl,
        lookup,
        allowLocal: true,
        respectRobots: false,
      });
      const page = await toolbox.execute('web_fetch', { url: `https://rebind.test:${address.port}/page` });
      expect(page.title).toBe('HTTPS épinglé');
      expect(page.text).toContain('Certificat vérifié');
      expect(lookupCalls).toBe(1);
      expect(remoteAddress).toBe('127.0.0.1');
      expect(seenSni).toBe('rebind.test');
      expect(hostHeader).toBe(`rebind.test:${address.port}`);
    } finally {
      await new Promise<void>((resolve) => {
        server.close(() => resolve());
        server.closeAllConnections();
      });
    }
  });

  it('enrichit le cerveau avec connaissances, sources, journal et recherche', async () => {
    const dataDir = tempDir('nexus-data-');
    await initArtifacts(dataDir);
    const root = tempDir('nexus-root-');
    const vaultDir = path.join(tempDir('nexus-brain-'), 'vault');
    await memory.ensureVault(vaultDir);
    const settings = baseSettings(root, { obsidianEnabled: true, obsidianVault: vaultDir, brainLimitMb: 50 });
    const toolbox = createToolbox({ dataDir, settings, approval: autoApproval() });
    const saved = await toolbox.execute('obsidian_remember', { title: 'Fait pomme', body: 'La pomme est un fruit.', tags: 'fruit,test' });
    expect(saved.written).toBe(true);
    expect(fs.existsSync(saved.path)).toBe(true);
    const source = await toolbox.execute('obsidian_remember', { title: 'Source web', body: 'Page sur les poires.', kind: 'source', url: 'https://example.com/poires' });
    expect(source.written).toBe(true);
    const journal = await memory.rememberJournal(settings, { id: 'run-test', prompt: 'Question', reply: 'Réponse', status: 'done', model: 'alpha-local', steps: [] });
    expect(journal.written).toBe(true);
    const found = await toolbox.execute('obsidian_search', { query: 'pomme' });
    expect(found.results.some((row: any) => row.relativePath.includes('02_Knowledge'))).toBe(true);
    const pears = await toolbox.execute('obsidian_search', { query: 'poires' });
    expect(pears.results.some((row: any) => row.relativePath.includes('01_Sources'))).toBe(true);
    const status = await toolbox.execute('obsidian_status', {});
    expect(status.notes).toBeGreaterThanOrEqual(3);
  });
});

function toolCall(name: string, args: Record<string, unknown> = {}): string {
  return `<tool_call>${JSON.stringify({ name, arguments: args })}</tool_call>`;
}

describe('agent ReAct, confirmation, pause et anti-boucle', () => {
  it('exécute un outil puis rend la réponse finale avec trace et métriques', async () => {
    const dataDir = tempDir('nexus-data-');
    await initArtifacts(dataDir);
    const root = tempDir('nexus-root-');
    fs.writeFileSync(path.join(root, 'doc.txt'), 'contenu');
    const provider = await localProvider({
      replies: [toolCall('fs_list', { path: '.' }), 'Il y a un fichier doc.txt.'],
    });
    const settings = baseSettings(root, { baseUrl: provider.baseUrl });
    const toolbox = createToolbox({ dataDir, settings, approval: autoApproval() });
    const agent = createAgent({
      dataDir,
      toolbox,
      getSettings: () => settings,
      requests: requestsModule.createRequests({ dataDir }),
    });
    const result = await agent.run({ prompt: 'Liste les fichiers', runId: 'run-react' }, {});
    expect(result.status).toBe('done');
    expect(result.reply).toContain('doc.txt');
    expect(result.steps).toBe(2);
    expect(result.toolCalls).toBe(1);
    expect(provider.requests).toHaveLength(2);
    expect(provider.requests[0]).toMatchObject({
      method: 'POST',
      url: '/v1/chat/completions',
      authorization: 'Bearer cle-locale',
      body: { model: 'alpha-local' },
    });
    const secondMessages = provider.requests[1]?.body?.messages || [];
    expect(secondMessages.at(-1)?.content).toContain('doc.txt');
    const trace = traces.get(dataDir, 'run-react');
    expect(trace.events.some((event: any) => event.type === 'tool_call' && event.tool === 'fs_list')).toBe(true);
    expect(traces.list(dataDir).some((row: any) => row.id === 'run-react')).toBe(true);
    const runs = agent.listRuns();
    expect(runs.some((row: any) => row.runId === 'run-react' && row.status === 'done')).toBe(true);
  });

  it('ignore un appel identique sans arrêter la tâche', async () => {
    const dataDir = tempDir('nexus-data-');
    await initArtifacts(dataDir);
    const root = tempDir('nexus-root-');
    const provider = await localProvider({
      replies: [
        toolCall('fs_list', { path: '.' }),
        toolCall('fs_list', { path: '.' }),
        toolCall('fs_list', { path: '.' }),
        'Tâche terminée après le doublon.',
      ],
    });
    const settings = baseSettings(root, { baseUrl: provider.baseUrl });
    const toolbox = createToolbox({ dataDir, settings, approval: autoApproval() });
    const agent = createAgent({
      dataDir,
      toolbox,
      getSettings: () => settings,
      requests: requestsModule.createRequests({ dataDir }),
    });
    const events: any[] = [];
    const result = await agent.run({ prompt: 'Boucle', runId: 'run-loop' }, { onEvent: (event: any) => events.push(event) });
    expect(result.status).toBe('done');
    expect(result.reply).toContain('Tâche terminée');
    expect(provider.requests).toHaveLength(4);
    expect(events.filter((event) => event.type === 'anti_loop').length).toBeGreaterThanOrEqual(1);
  });

  it('n’écrit pas un fichier si la confirmation est refusée', async () => {
    const dataDir = tempDir('nexus-data-');
    await initArtifacts(dataDir);
    const root = tempDir('nexus-root-');
    const provider = await localProvider({
      replies: [
        toolCall('fs_write_text', { path: 'refuse.txt', content: 'x' }),
        'Action refusée, je n’écris rien.',
      ],
    });
    const settings = baseSettings(root, { baseUrl: provider.baseUrl });
    const approval = approvalModule.createApproval({ autoApprove: () => false });
    const toolbox = createToolbox({ dataDir, settings, approval });
    const agent = createAgent({
      dataDir,
      toolbox,
      getSettings: () => settings,
      requests: requestsModule.createRequests({ dataDir }),
    });
    const result = await agent.run({ prompt: 'Écris un fichier', runId: 'run-denied' }, {});
    expect(result.status).toBe('done');
    expect(fs.existsSync(path.join(root, 'refuse.txt'))).toBe(false);
    expect(result.toolErrors.fs_write_text).toBe(1);
    expect(provider.requests).toHaveLength(2);
  });

  it('met en pause, reprend et annule une exécution', async () => {
    const dataDir = tempDir('nexus-data-');
    await initArtifacts(dataDir);
    const root = tempDir('nexus-root-');
    const provider = await localProvider({
      replies: [toolCall('fs_list', { path: '.' }), 'Terminé après reprise.'],
    });
    const settings = baseSettings(root, { baseUrl: provider.baseUrl });
    const toolbox = createToolbox({ dataDir, settings, approval: autoApproval() });
    const agent = createAgent({
      dataDir,
      toolbox,
      getSettings: () => settings,
      requests: requestsModule.createRequests({ dataDir }),
    });
    const running = agent.run({ prompt: 'Pause test', runId: 'run-pause' }, {});
    const paused = agent.pause('run-pause');
    expect(paused.ok).toBe(true);
    await new Promise((resolve) => setTimeout(resolve, 30));
    const state = agent.getState('run-pause');
    expect(state.paused).toBe(true);
    const resumed = await agent.resume('run-pause');
    expect(resumed.active).toBe(true);
    const result = await running;
    expect(result.status).toBe('done');
    expect(result.reply).toContain('reprise');
    expect(provider.requests).toHaveLength(2);

    const cancelProvider = await localProvider({
      handler: (_body, index) => (index === 0 ? toolCall('fs_list', { path: '.' }) : { hang: true }),
    });
    const cancelSettings = baseSettings(root, { baseUrl: cancelProvider.baseUrl });
    const cancelAgent = createAgent({
      dataDir,
      toolbox,
      getSettings: () => cancelSettings,
      requests: requestsModule.createRequests({ dataDir }),
    });
    const cancelRun = cancelAgent.run({ prompt: 'Annuler', runId: 'run-cancel' }, {});
    await waitFor(() => cancelProvider.requests.length >= 2);
    const out = cancelAgent.cancel('run-cancel');
    expect(out.ok).toBe(true);
    const cancelled = await cancelRun;
    expect(cancelled.status).toBe('cancelled');
    expect(cancelled.stopReason).toBe('cancelled');
    expect(cancelProvider.requests).toHaveLength(2);
  });

  it('reprend une tâche interrompue au dernier pas réussi sans rejouer les outils validés', async () => {
    const dataDir = tempDir('nexus-data-');
    await initArtifacts(dataDir);
    const root = tempDir('nexus-root-');
    fs.writeFileSync(path.join(root, 'doc.txt'), 'contenu');
    const provider = await localProvider({
      replies: [toolCall('fs_read_text', { path: 'doc.txt' }), 'Lecture terminée après reprise.'],
    });
    const settings = baseSettings(root, { baseUrl: provider.baseUrl });
    const toolbox = createToolbox({ dataDir, settings, approval: autoApproval() });
    const executed: string[] = [];
    const originalExecute = toolbox.execute;
    toolbox.execute = (name: string, ...args: any[]) => {
      executed.push(name);
      return originalExecute(name, ...args);
    };
    const agent = createAgent({
      dataDir,
      toolbox,
      getSettings: () => settings,
      requests: requestsModule.createRequests({ dataDir }),
    });
    const listSignature = toolSignature('fs_list', { path: '.' });
    const readSignature = toolSignature('fs_read_text', { path: 'doc.txt' });
    const now = new Date().toISOString();
    const stored = {
      runId: 'run-resume-tail',
      prompt: 'Liste puis lis',
      messages: [
        { role: 'user', content: 'Liste puis lis' },
        { role: 'assistant', content: `${toolCall('fs_list', { path: '.' })}\n${toolCall('fs_read_text', { path: 'doc.txt' })}` },
        { role: 'user', content: '[Résultat outil fs_list]\n["doc.txt"]' },
      ],
      steps: 1,
      model: 'alpha-local',
      modelProvider: '',
      modelLabel: 'alpha-local',
      status: 'interrupted',
      startedAt: now,
      updatedAt: now,
      tokens: 0,
      costUsd: 0,
      calls: 0,
      toolCalls: 1,
      callCounts: { [listSignature]: 1, [readSignature]: 1 },
      toolErrors: {},
      toolLog: [],
      ledger: [],
      maxStepsOverride: 0,
      kind: 'agent',
      autoCommands: [],
      resumedCount: 0,
    };
    artifacts.writeText(path.join(dataDir, 'agent-runs', 'run-resume-tail.json'), JSON.stringify(stored));
    const result = await agent.resume('run-resume-tail');
    expect(result.status).toBe('done');
    expect(result.reply).toContain('reprise');
    expect(executed).toEqual(['fs_read_text']);
    expect(provider.requests).toHaveLength(2);
    const resumeNotice = provider.requests[0]?.body?.messages?.at(-1)?.content || '';
    expect(resumeNotice).toContain('[Reprise]');
    expect(resumeNotice).toContain('fs_read_text');
    expect(resumeNotice).not.toContain('fs_list');
    const sent = JSON.stringify(provider.requests[0]?.body?.messages || []);
    expect(sent).toContain('[Résultat outil fs_list]');
  });

  it('ne transmet jamais un résultat sensible au fournisseur', async () => {
    const dataDir = tempDir('nexus-data-');
    await initArtifacts(dataDir);
    const root = tempDir('nexus-root-');
    const password = 'secret-du-coffre';
    vault.create(dataDir, 'mot-de-passe-solide-42');
    const entry = vault.addEntry(dataDir, {
      service: 'Banque',
      username: 'moi',
      password,
      totpSecret: 'GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ',
    });
    const expectedCode = vault.totp(dataDir, entry.id).code as string;
    const provider = await localProvider({
      replies: [
        toolCall('vault_get_entry', { id: entry.id, reveal: true }),
        toolCall('vault_totp', { id: entry.id }),
        'Fini.',
      ],
    });
    const settings = baseSettings(root, { baseUrl: provider.baseUrl });
    const toolbox = createToolbox({ dataDir, settings, approval: autoApproval() });
    const agent = createAgent({
      dataDir,
      toolbox,
      getSettings: () => settings,
      requests: requestsModule.createRequests({ dataDir }),
    });
    const result = await agent.run({ prompt: 'Lis le coffre', runId: 'run-secret' }, {});
    expect(result.status).toBe('done');
    expect(provider.requests).toHaveLength(3);
    const sentRequests = provider.requests.map((request) => request.body?.messages || []);
    const sent = JSON.stringify(sentRequests);
    expect(sent).not.toContain(password);
    expect(sent).not.toContain(expectedCode);
    expect(JSON.stringify(sentRequests[1])).toContain('Résultat sensible non transmis');
    expect(JSON.stringify(sentRequests[2])).toContain('Résultat sensible non transmis');
    const stored = artifacts.readText(path.join(dataDir, 'agent-runs', 'run-secret.json'));
    expect(stored).not.toContain(password);
    expect(stored).not.toContain(expectedCode);
  });

  it('détecte une altération du fichier de trace', async () => {
    const dataDir = tempDir('nexus-data-');
    await initArtifacts(dataDir);
    const root = tempDir('nexus-root-');
    const provider = await localProvider({ defaultReply: 'Fini.' });
    const settings = baseSettings(root, { baseUrl: provider.baseUrl });
    const toolbox = createToolbox({ dataDir, settings, approval: autoApproval() });
    const agent = createAgent({
      dataDir,
      toolbox,
      getSettings: () => settings,
      requests: requestsModule.createRequests({ dataDir }),
    });
    await agent.run({ prompt: 'Trace à sceller', runId: 'run-trace' }, {});
    expect(traces.verifyAudit(dataDir)).toMatchObject({ ok: true, problem: '' });
    const traceFile = traces.tracePath(dataDir, 'run-trace');
    const original = fs.readFileSync(traceFile, 'utf8');
    // Même longueur, contenu différent : seule l'empreinte peut le détecter.
    const at = 'NEXUSSEAL1:'.length + 4;
    const tampered = `${original.slice(0, at)}${original[at] === 'A' ? 'B' : 'A'}${original.slice(at + 1)}`;
    expect(tampered.length).toBe(original.length);
    expect(tampered).not.toBe(original);
    fs.writeFileSync(traceFile, tampered, 'utf8');
    const result = traces.verifyAudit(dataDir);
    expect(result.ok).toBe(false);
    expect(result.problem).toContain('run-trace');
    expect(result.problem).toContain('modifiée');
    fs.writeFileSync(traceFile, original, 'utf8');
    expect(traces.verifyAudit(dataDir).ok).toBe(true);
  });

  it('vérifie la chaîne d’audit et rejoue uniquement les lectures', async () => {
    const dataDir = tempDir('nexus-data-');
    await initArtifacts(dataDir);
    const root = tempDir('nexus-root-');
    fs.writeFileSync(path.join(root, 'a.txt'), 'abc');
    const provider = await localProvider({
      replies: [
        toolCall('fs_read_text', { path: 'a.txt' }),
        toolCall('fs_write_text', { path: 'b.txt', content: 'écrit' }),
        'Fini.',
      ],
    });
    const settings = baseSettings(root, { baseUrl: provider.baseUrl });
    const toolbox = createToolbox({ dataDir, settings, approval: autoApproval() });
    const agent = createAgent({
      dataDir,
      toolbox,
      getSettings: () => settings,
      requests: requestsModule.createRequests({ dataDir }),
    });
    await agent.run({ prompt: 'Lire puis écrire', runId: 'run-replay' }, {});
    expect(provider.requests).toHaveLength(3);
    expect(fs.readFileSync(path.join(root, 'b.txt'), 'utf8')).toBe('écrit');
    const replay = await traces.replay(dataDir, 'run-replay', { executeTool: async (name: string, args: any) => ({ name, args }) });
    expect(replay.replayed.length).toBe(1);
    expect(replay.replayed[0].tool).toBe('fs_read_text');
    expect(replay.skipped.length).toBe(1);
    expect(replay.skipped[0].tool).toBe('fs_write_text');
    expect(traces.verifyAudit(dataDir).ok).toBe(true);
    expect(audit.verify(dataDir).ok).toBe(true);
    const chainFile = traces.auditPath(dataDir);
    const original = fs.readFileSync(chainFile, 'utf8');
    fs.writeFileSync(chainFile, `${original}ligne corrompue\n`, 'utf8');
    expect(traces.verifyAudit(dataDir).ok).toBe(false);
    const auditFile = audit.auditFile(dataDir);
    fs.writeFileSync(auditFile, `${fs.readFileSync(auditFile, 'utf8')}ligne corrompue\n`, 'utf8');
    expect(audit.verify(dataDir).ok).toBe(false);
  });
});

describe('méthode de travail de l’agent', () => {
  it('confirme que les outils sont actifs et donne les règles de méthode', async () => {
    const dataDir = tempDir('nexus-data-');
    await initArtifacts(dataDir);
    const root = tempDir('nexus-root-');
    const settings = baseSettings(root);
    const toolbox = createToolbox({ dataDir, settings, approval: autoApproval() });
    const { buildSystemPrompt } = require('../electron/agent-state.cjs') as any;
    const system = buildSystemPrompt(settings, toolbox, {
      autonomy: true,
      allowDangerous: false,
      dataDir,
      prompt: 'x',
      projectInstructions: '',
      contextPins: [],
    });
    expect(system).toContain('MÉTHODE DE TRAVAIL');
    expect(system).toContain('Tous les outils listés dans OUTILS DISPONIBLES sont actifs');
    expect(system).toContain('Regroupe dans le même tour');
    expect(system).toContain('fs_list');
    expect(system.length).toBeLessThan(17500);
  });
});

describe('choix automatique du modèle', () => {
  const { resolveModel } = require('../electron/agent-helpers.cjs') as any;

  it('ignore les alias auto et préfère un modèle testé du fournisseur actif', () => {
    const store = {
      listModels: () => [
        { id: 'm-auto', name: 'auto', api_model: 'auto', provider: 'zro.moonmath.ai', status: 'active' },
        { id: 'm-zro', name: 'zro/auto', api_model: 'zro/auto', provider: 'zro.moonmath.ai', status: 'active' },
        { id: 'm-free', name: 'claude-haiku-5.5', api_model: 'claude-haiku-5.5', provider: 'freemodel.in', status: 'active' },
        { id: 'm-luna', name: 'gpt-6-luna', api_model: 'gpt-6-luna', provider: 'freemodel.in', status: 'active' },
      ],
    };
    const settings = { baseUrl: 'https://freemodel.in/v1', agentModel: '' };
    expect(resolveModel({}, settings, store)).toEqual({
      apiModel: 'gpt-6-luna',
      label: 'gpt-6-luna',
      provider: 'freemodel.in',
    });
    expect(resolveModel({ modelId: 'm-auto' }, settings, store)).toMatchObject({ apiModel: 'auto' });
  });

  it('garde le premier modèle actif sans modèle testé', () => {
    const store = {
      listModels: () => [
        { id: 'm-a', name: 'modele-a', api_model: 'modele-a', provider: 'freemodel.in', status: 'active' },
        { id: 'm-b', name: 'modele-b', api_model: 'modele-b', provider: 'freemodel.in', status: 'active' },
      ],
    };
    expect(resolveModel({}, { baseUrl: 'https://freemodel.in/v1' }, store)).toMatchObject({ apiModel: 'modele-a' });
  });
});
