/* eslint-disable @typescript-eslint/no-explicit-any */
import { afterEach, describe, expect, it } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import {
  createRealCrypto,
  startHttpServer,
  startLocalProvider,
} from './helpers/backend-fixtures';

const require = createRequire(import.meta.url);
const store = require('../electron/store.cjs') as any;
const requestsModule = require('../electron/requests.cjs') as any;
const budget = require('../electron/budget.cjs') as any;
const artifacts = require('../electron/artifacts.cjs') as any;
const validate = require('../electron/validate.cjs') as any;
const magnitudeModule = require('../electron/magnitude.cjs') as any;
const backup = require('../electron/backup.cjs') as any;

const tempDirs: string[] = [];
const closers: (() => Promise<void>)[] = [];
const LOCAL_BASE = 'http://127.0.0.1:10100/inference/v1';

function tempDir(prefix = 'nexus-mag-'): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
  tempDirs.push(dir);
  return dir;
}

async function initArtifacts(dir: string) {
  const bridge = createRealCrypto();
  const state = await artifacts.init({ dir, encrypt: bridge.encrypt, decrypt: bridge.decrypt });
  expect(state).toMatchObject({ ok: true });
}

async function startMagnitudeServer(models: string[] = ['qwen2.5-7b-instruct']) {
  const requests: { method: string; url: string; authorization: string; body: any }[] = [];
  const server = await startHttpServer((req, res) => {
    const chunks: Buffer[] = [];
    req.on('data', (chunk) => chunks.push(Buffer.from(chunk)));
    req.on('end', () => {
      const raw = Buffer.concat(chunks).toString('utf8');
      let body: any = null;
      try {
        body = raw ? JSON.parse(raw) : null;
      } catch {
        body = null;
      }
      requests.push({
        method: String(req.method || ''),
        url: String(req.url || ''),
        authorization: String(req.headers.authorization || ''),
        body,
      });
      const reply = (status: number, payload: unknown) => {
        res.writeHead(status, { 'content-type': 'application/json' });
        res.end(JSON.stringify(payload));
      };
      if (req.method === 'GET' && req.url === '/health') {
        reply(200, { status: 'ok' });
        return;
      }
      if (req.method === 'GET' && req.url === '/inference/v1/models') {
        reply(200, { data: models.map((id) => ({ id })) });
        return;
      }
      if (req.method === 'POST' && req.url === '/inference/v1/chat/completions') {
        const model = String(body?.model || '');
        if (!models.includes(model)) {
          reply(404, { error: { message: `modèle local absent : ${model}` } });
          return;
        }
        reply(200, {
          choices: [{ message: { role: 'assistant', content: `réponse locale ${model}` } }],
          usage: { total_tokens: 12 },
        });
        return;
      }
      reply(404, { error: { message: 'route inconnue' } });
    });
  });
  closers.push(server.close);
  return {
    baseUrl: `${server.origin}/inference/v1`,
    healthUrl: `${server.origin}/health`,
    requests,
    close: server.close,
  };
}

async function freePort(): Promise<number> {
  const probe = await startHttpServer((_req, res) => {
    res.writeHead(200);
    res.end('ok');
  });
  const port = Number(new URL(probe.origin).port);
  await probe.close();
  return port;
}

function writeFakeCli(dir: string): { script: string; log: string } {
  const script = path.join(dir, 'fake-magnitude.cjs');
  const log = path.join(dir, 'calls.jsonl');
  fs.writeFileSync(
    script,
    `const fs = require('node:fs');
const http = require('node:http');
const args = process.argv.slice(2);
if (process.env.FAKE_MAG_LOG) fs.appendFileSync(process.env.FAKE_MAG_LOG, JSON.stringify(args) + '\\n');
const out = (value) => { process.stdout.write(JSON.stringify(value) + '\\n'); };
const fail = (message) => { process.stderr.write('error: ' + message + '\\n'); process.exit(1); };
if (args[0] === '--version') { process.stdout.write('magnitude 1.2.3\\n'); process.exit(0); }
if (args[0] === 'status') {
  if (args.length !== 1) fail("unknown option '" + args[1] + "'");
  const port = process.env.MAGNITUDE_PORT || '10100';
  process.stdout.write(['Magnitude service', '  Runtime         Ready', '  Owner           Headless', '  Version         1.2.3', '  Address         127.0.0.1:' + port, '  Active model    qwen2.5-7b-instruct', '', '  On this computer:   http://127.0.0.1:' + port, ''].join(String.fromCharCode(10)));
  process.exit(0);
}
if (args[0] === 'serve') {
  if (args.length !== 1) fail("unknown option '" + (args[1] || '') + "'");
  if (process.env.FAKE_MAG_EXIT) process.exit(Number(process.env.FAKE_MAG_EXIT));
  const port = Number(process.env.MAGNITUDE_PORT || 10100);
  const host = '127.0.0.1';
  const delay = Number(process.env.FAKE_MAG_DELAY_MS || 0);
  const server = http.createServer((req, res) => {
    const send = (status, data) => { res.writeHead(status, { 'content-type': 'application/json' }); res.end(JSON.stringify(data)); };
    if (req.url === '/health') return send(200, { status: 'ok', pid: process.pid });
    if (req.url === '/inference/v1/models') return send(200, { data: [{ id: 'qwen2.5-7b-instruct' }] });
    if (req.url === '/inference/v1/chat/completions') return send(200, { choices: [{ message: { role: 'assistant', content: 'local ok' } }] });
    return send(404, { error: 'inconnu' });
  });
  const listen = () => server.listen(port, host, () => process.stdout.write('magnitude ready on ' + host + ':' + port + '\\n'));
  if (delay > 0) setTimeout(listen, delay); else listen();
  process.on('SIGTERM', () => server.close(() => process.exit(0)));
  return;
}
if (args[0] === 'hardware') {
  if (args[1] !== '--json') fail('missing --json');
  out({ hardware: {
    platform: 'Linux', architecture: 'X64', identity: { _tag: 'Unavailable', formFactor: 'Unknown' },
    chipCores: 4, logicalCpus: 8, cpuPoolCores: 4,
    totalSystemMemoryBytes: 34359738368,
    accelerators: [{ acceleratorId: 'gpu', name: 'GPU test', executors: [{ deviceId: 'primary', backend: 'cuda', memoryDomainIds: ['cuda-0'] }] }],
    activeDeviceId: 'primary', deviceSelectionMode: 'automatic', interconnect: null,
    memoryDomains: [
      { memoryDomainId: 'system', kind: 'System', totalBytes: 34359738368, availableBytes: 17179869184 },
      { memoryDomainId: 'cuda-0', kind: 'PhysicalDevice', totalBytes: 12884901888, availableBytes: 8589934592 },
    ],
  } });
  process.exit(0);
}
if (args[0] === 'devices') {
  if (!args.includes('--json')) fail('missing --json');
  if (args[1] === 'set') {
    const tokens = args.slice(2).filter((token) => token !== '--json');
    const flag = tokens.find((token) => token.startsWith('-'));
    if (flag) fail("unknown option '" + flag + "'");
    if (tokens.length === 0) fail('Specify auto or one or more device numbers');
  }
  const custom = args[1] === 'set' && args[2] && args[2] !== 'auto';
  out({ mode: custom ? 'custom' : 'automatic', interconnect: null,
    devices: [{ index: 1, name: 'GPU test', vramBytes: 12884901888, backend: 'cuda', active: custom ? ['1', '2'].includes(args[2]) : true }] });
  process.exit(0);
}
const memoryDoc = { mode: 'custom', limits: { host: { maxBytes: 47244640256 }, vram: { reserveBytes: 2147483648 } }, pools: [
  { pool: 'System memory', kind: 'System', physicalBytes: 34359738368, effectiveBytes: 30064771072, maxBytes: 47244640256, reserveBytes: null, mode: 'custom' },
  { pool: 'GPU 1', kind: 'PhysicalDevice', physicalBytes: 12884901888, effectiveBytes: 10737418240, maxBytes: null, reserveBytes: 2147483648, mode: 'custom' },
] };
if (args[0] === 'memory') {
  if (!args.includes('--json')) fail('missing --json');
  if (args[1] === 'set') {
    const flags = args.slice(2).filter((token) => token !== '--json');
    const allowed = ['--ram-max', '--ram-reserve', '--vram-max', '--vram-reserve', '--device'];
    for (let index = 0; index < flags.length; index += 2) {
      if (!allowed.includes(flags[index])) fail("unknown option '" + flags[index] + "'");
    }
  }
  out(memoryDoc);
  process.exit(0);
}
if (args[0] === 'models') {
  if (args[1] === 'list') out([{ id: 'qwen2.5-7b-instruct', size: '4.7 Go', loaded: true }]);
  else if (args[1] === 'recommend') out({ models: ['qwen2.5-7b-instruct'] });
  else if (args[1] === 'show') out({ id: args[2], size_gb: 4.7, speed: '35 tok/s', placement: 'GPU VRAM' });
  else if (args[1] === 'search') out({ results: [{ id: args[2], downloads: 42 }] });
  else if (args[1] === 'folders') out({ folders: [{ path: 'C:/gguf', enabled: true }] });
  else if (args[1] === 'context') {
    if (args.length !== 5 || args[4] !== '--json') fail('models context attend <model-id> <auto|taille> --json');
    const raw = String(args[3]).toLowerCase();
    if (raw === 'auto') { out({ modelId: args[2], context: { _tag: 'Auto' } }); process.exit(0); }
    let digits = raw;
    let unit = 1;
    if (raw.endsWith('k')) { unit = 1024; digits = raw.slice(0, -1); }
    else if (raw.endsWith('m')) { unit = 1048576; digits = raw.slice(0, -1); }
    const amount = Number(digits);
    if (!digits || !Number.isInteger(amount) || amount <= 0) fail('Contexte invalide');
    const tokens = amount * unit;
    if (tokens < 4096) fail('Contexte invalide');
    out({ modelId: args[2], context: { _tag: 'Fixed', tokens } });
    process.exit(0);
  } else if (args[1] === 'drafter') {
    if (args.length !== 5 || args[4] !== '--json') fail('models drafter attend <model-id> <drafter> --json');
    if (args[3] === 'none') out({ modelId: args[2], drafterDownloadStarted: false });
    else out({ modelId: args[2], drafter: { name: 'Drafter test', reference: { _tag: 'Embedded' } }, drafterDownloadStarted: args[3] === 'auto' });
    process.exit(0);
  } else out({ ok: true, args });
  process.exit(0);
}
if (args[0] === 'hf') { out({ logged_in: false, user: null }); process.exit(0); }
if (args[0] === 'update') {
  if (args.includes('--json')) fail("unknown option '--json'");
  const action = args[1] || 'install';
  const rest = args.slice(2);
  if (action === 'check' || action === 'status') {
    if (rest.length > 0) fail("unknown option '" + rest[0] + "'");
    process.stdout.write('Magnitude 1.3.0 is available (120 MB).\\nUpdate: magnitude update\\n');
  } else if (action === 'install') {
    if (rest.length > 0) fail("unknown option '" + rest[0] + "'");
    process.stdout.write('The Magnitude update was installed.\\n');
  } else if (action === 'pin') {
    if (rest.length > 1) fail('too many version arguments');
    const version = rest[0] || '1.2.3';
    process.stdout.write('Pinned to Magnitude ' + version + '. Automatic updates are paused.\\nUnpin: magnitude update unpin\\n');
  } else if (action === 'unpin') {
    if (rest.length > 0) fail("unknown option '" + rest[0] + "'");
    process.stdout.write('Unpinned Magnitude. Updates will follow the release channel again.\\n');
  } else fail('Unknown update action or version: ' + action);
  process.exit(0);
}
if (args[0] === 'app') { out({ opened: true }); process.exit(0); }
process.stdout.write('ok\\n');
`,
    'utf8',
  );
  return { script, log };
}

afterEach(async () => {
  for (const close of closers.splice(0)) {
    try {
      await close();
    } catch {
      // Déjà fermé.
    }
  }
  artifacts.reset();
  for (const dir of tempDirs.splice(0)) {
    try {
      fs.rmSync(dir, { recursive: true, force: true });
    } catch {
      // Dossier déjà supprimé.
    }
  }
});

describe('Magnitude : budget local, chiffrement et routeur', () => {
  it('facture 0 $ une route locale et sépare ses jetons des dépenses cloud', async () => {
    const dataDir = tempDir('nexus-mag-data-');
    await initArtifacts(dataDir);
    const settings = {
      priceInputPerM: 1000,
      priceOutputPerM: 2000,
      weeklyBudgetUsd: 10,
      monthlyBudgetUsd: 20,
    };
    expect(budget.computeCost(settings, 1000, 1000)).toBeCloseTo(3, 6);
    expect(budget.computeCost(settings, 1000, 1000, { baseUrl: LOCAL_BASE })).toBe(0);
    budget.record(dataDir, settings, {
      promptTokens: 900,
      completionTokens: 600,
      model: 'qwen2.5-7b-instruct',
      baseUrl: LOCAL_BASE,
      providerId: 'magnitude',
      kind: 'agent',
    });
    budget.record(dataDir, settings, {
      promptTokens: 1000,
      completionTokens: 0,
      model: 'cloud-model',
      providerId: 'primary',
      kind: 'agent',
    });
    const summary = budget.summary(dataDir, settings);
    expect(summary.weekUsd).toBeCloseTo(1, 5);
    expect(summary.monthUsd).toBeCloseTo(1, 5);
    expect(summary.localTokensWeek).toBe(1500);
    expect(summary.localTokensMonth).toBe(1500);
    expect(summary.localTokens.week).toMatchObject({ promptTokens: 900, completionTokens: 600, tokens: 1500 });
    expect(summary.recent.find((row: any) => row.model === 'qwen2.5-7b-instruct')).toMatchObject({ costUsd: 0, local: true });
  });

  it('chiffre la clé réseau distante, la masque et l’exclut de l’export', async () => {
    const dir = tempDir();
    const dataDir = tempDir();
    await initArtifacts(dataDir);
    const bridge = createRealCrypto();
    await store.init({ dir, encrypt: bridge.encrypt, decrypt: bridge.decrypt });
    const remoteUrl = 'http://192.168.1.50:10100/inference/v1';
    expect(validate.assertUrl(remoteUrl)).toBe(remoteUrl);
    expect(() => validate.assertUrl('http://exemple.com/v1')).toThrow(/HTTP simple/);
    store.saveSettings({
      baseUrl: remoteUrl,
      magnitudeBaseUrl: remoteUrl,
      magnitudeRemoteKey: 'mag-reseau-secret-1234567890',
    });
    await store.flush();
    const raw = fs.readFileSync(path.join(dir, 'nexus-01-data.json'), 'utf8');
    expect(raw).not.toContain('mag-reseau-secret-1234567890');
    expect(JSON.stringify(store.exportPayload())).not.toContain('mag-reseau-secret-1234567890');
    expect(store.getSettings().magnitudeRemoteKey).toBe('mag-reseau-secret-1234567890');
    const redacted = store.redactedSettings();
    expect(redacted.hasMagnitudeKey).toBe(true);
    expect(redacted.magnitudeKeyHint).toBe('••••7890');
    expect(redacted.magnitudeRemoteKey).toBeUndefined();

    await store.init({ dir, encrypt: bridge.encrypt, decrypt: bridge.decrypt });
    expect(store.getSettings().magnitudeRemoteKey).toBe('mag-reseau-secret-1234567890');
    const routes = requestsModule.routesFor(store.getSettings(), 'qwen2.5-7b-instruct');
    expect(routes[0]).toMatchObject({
      baseUrl: remoteUrl,
      apiKey: 'mag-reseau-secret-1234567890',
      model: 'qwen2.5-7b-instruct',
      local: false,
      magnitude: true,
    });
  });

  it('restaure une sauvegarde complète en conservant la clé API et la clé réseau Magnitude chiffrée', async () => {
    const dir = tempDir('nexus-mag-backup-');
    const bridge = createRealCrypto();
    await artifacts.init({ dir, encrypt: bridge.encrypt, decrypt: bridge.decrypt });
    await store.init({ dir, encrypt: bridge.encrypt, decrypt: bridge.decrypt });
    const remoteUrl = 'http://192.168.1.50:10100/inference/v1';
    store.saveSettings({
      apiKey: 'sk-complete-1234',
      baseUrl: remoteUrl,
      magnitudeBaseUrl: remoteUrl,
      magnitudeRemoteKey: 'mag-complete-5678',
    });
    await store.flush();
    const rawBefore = fs.readFileSync(path.join(dir, 'nexus-01-data.json'), 'utf8');
    expect(rawBefore).not.toContain('sk-complete-1234');
    expect(rawBefore).not.toContain('mag-complete-5678');
    const created = backup.create(dir, {});
    expect(created.ok).toBe(true);

    store.saveSettings({
      apiKey: 'sk-modifiee-9999',
      magnitudeRemoteKey: 'mag-modifiee-9999',
    });
    await store.flush();
    expect(store.getSettings().apiKey).toBe('sk-modifiee-9999');
    expect(store.getSettings().magnitudeRemoteKey).toBe('mag-modifiee-9999');

    const restored = await backup.restore(dir, created.name, {});
    expect(restored.ok).toBe(true);
    await store.init({ dir, encrypt: bridge.encrypt, decrypt: bridge.decrypt });
    expect(store.getSettings().apiKey).toBe('sk-complete-1234');
    expect(store.getSettings().magnitudeRemoteKey).toBe('mag-complete-5678');
    const rawAfter = fs.readFileSync(path.join(dir, 'nexus-01-data.json'), 'utf8');
    expect(rawAfter).not.toContain('sk-complete-1234');
    expect(rawAfter).not.toContain('mag-complete-5678');
    expect(store.redactedSettings().hasMagnitudeKey).toBe(true);
  });

  it('bascule sur Magnitude local et continue même quand le budget cloud est atteint', async () => {
    const dataDir = tempDir('nexus-mag-data-');
    await initArtifacts(dataDir);
    const primary = await startLocalProvider({
      replies: [
        { status: 500, error: 'cloud en panne' },
        { status: 500, error: 'cloud en panne' },
      ],
    });
    closers.push(primary.close);
    const local = await startMagnitudeServer(['qwen2.5-7b-instruct']);
    const settings = {
      baseUrl: primary.baseUrl,
      apiKey: 'sk-cloud-1234567890',
      agentModel: 'cloud-model',
      providers: [{
        name: 'Magnitude (secours local)',
        baseUrl: local.baseUrl,
        model: 'qwen2.5-7b-instruct',
        apiKey: 'magnitude-local',
        enabled: true,
      }],
      priceInputPerM: 1000,
      priceOutputPerM: 2000,
      weeklyBudgetUsd: 0,
      monthlyBudgetUsd: 0,
      timeoutMs: 5000,
    };
    const requests = requestsModule.createRequests({ dataDir });
    const answer = await requests.chat({
      settings,
      model: 'cloud-model',
      messages: [{ role: 'user', content: 'salut' }],
      maxTokens: 128,
      timeoutMs: 5000,
    });
    expect(answer.content).toBe('réponse locale qwen2.5-7b-instruct');
    expect(answer.route).toMatchObject({ label: 'Magnitude (secours local)', local: true, model: 'qwen2.5-7b-instruct' });
    expect(answer.costUsd).toBe(0);
    expect(answer.attempts).toHaveLength(2);
    expect(answer.attempts[0].ok).toBe(false);
    expect(answer.attempts[1]).toMatchObject({ ok: true, local: true });
    expect(local.requests.some((row) => row.url === '/inference/v1/chat/completions')).toBe(true);

    // Budget cloud dépassé : la route locale reste autorisée et le cloud n'est plus appelé.
    budget.record(dataDir, settings, { promptTokens: 1000000, completionTokens: 0, costUsd: 2 });
    const callsBefore = primary.requests.length;
    const fallback = await requests.chat({
      settings: { ...settings, weeklyBudgetUsd: 1 },
      model: 'cloud-model',
      messages: [{ role: 'user', content: 'encore' }],
      maxTokens: 128,
      timeoutMs: 5000,
    });
    expect(fallback.content).toContain('réponse locale');
    expect(fallback.costUsd).toBe(0);
    expect(primary.requests.length).toBe(callsBefore);
    const summary = budget.summary(dataDir, { ...settings, weeklyBudgetUsd: 1 });
    expect(summary.weekUsd).toBeCloseTo(2, 5);
    expect(summary.localTokensWeek).toBeGreaterThan(0);

    // Magnitude principal : l'ID exact du modèle demandé (Alpha, Beta, Juge) est conservé.
    const routes = requestsModule.routesFor({
      baseUrl: LOCAL_BASE,
      apiKey: 'magnitude-local',
      agentModel: 'qwen2.5-7b-instruct',
      providers: [{ name: 'Magnitude bis', baseUrl: LOCAL_BASE, model: 'modele-par-defaut', enabled: true, apiKey: 'magnitude-local' }],
    }, 'modele-juge-exact');
    expect(routes[0].model).toBe('modele-juge-exact');
  });

  it('refuse toujours le cloud seul quand le budget est dépassé', async () => {
    const dataDir = tempDir('nexus-mag-data-');
    await initArtifacts(dataDir);
    const primary = await startLocalProvider();
    closers.push(primary.close);
    const settings = {
      baseUrl: primary.baseUrl,
      apiKey: 'sk-cloud-1234567890',
      agentModel: 'cloud-model',
      providers: [],
      priceInputPerM: 1000,
      priceOutputPerM: 2000,
      weeklyBudgetUsd: 0.000001,
      timeoutMs: 5000,
    };
    const requests = requestsModule.createRequests({ dataDir });
    await expect(requests.chat({
      settings,
      model: 'cloud-model',
      messages: [{ role: 'user', content: 'bloqué' }],
      maxTokens: 128,
    })).rejects.toMatchObject({ code: 'BUDGET' });
    expect(primary.requests).toHaveLength(0);
  });
});

describe('Magnitude : CLI, cycle de vie et diagnostic', () => {
  it('lance le service en tableau d’arguments, capture les logs et n’arrête que son processus', async () => {
    const dir = tempDir();
    const { script, log } = writeFakeCli(dir);
    const port = await freePort();
    const baseUrl = `http://127.0.0.1:${port}/inference/v1`;
    const settings = { baseUrl, apiKey: 'magnitude-local', magnitudeAutoStart: true };
    const magnitude = magnitudeModule.createMagnitude({
      bin: script,
      baseUrl,
      healthUrl: `http://127.0.0.1:${port}/health`,
      env: { ...process.env, FAKE_MAG_LOG: log },
      waitMs: 10000,
    });
    try {
      const cliStatus = await magnitude.status(settings);
      expect(cliStatus.installed).toBe(true);
      expect(cliStatus.engineReady).toBe(false);
      expect(cliStatus.cliStatus).toMatchObject({
        runtime: 'Ready',
        version: '1.2.3',
        activeModel: 'qwen2.5-7b-instruct',
        pinnedVersion: '',
      });

      const started = await magnitude.ensureServe(settings);
      expect(started).toMatchObject({ started: true, ready: true, owned: true });
      const ready = await magnitude.status(settings);
      expect(ready.engineReady).toBe(true);
      expect(ready.owned).toBe(true);
      expect(ready.models).toEqual(['qwen2.5-7b-instruct']);

      const loaded = await magnitude.modelsLoad('qwen2.5-7b-instruct');
      expect(loaded.ok).toBe(true);
      const calls = fs.readFileSync(log, 'utf8').trim().split('\n').map((line) => JSON.parse(line) as string[]);
      expect(calls).toContainEqual(['models', 'load', 'qwen2.5-7b-instruct']);
      expect(calls).toContainEqual(['serve']);
      expect(calls.filter((argv) => argv[0] === 'serve')).toHaveLength(1);
      expect(calls.filter((argv) => argv[0] === 'status').every((argv) => argv.length === 1)).toBe(true);
      expect(calls.every((argv) => Array.isArray(argv))).toBe(true);

      // Aucune injection shell : le point-virgule est refusé avant tout lancement.
      expect(() => magnitude.modelsLoad('qwen; rm -rf /')).toThrow(/invalide/i);
      const report = await magnitude.diagnostic(settings);
      expect(report.text).toContain('Moteur prêt : oui');
      expect(report.text).toContain('qwen2.5-7b-instruct');

      const stopped = await magnitude.stopOwned();
      expect(stopped.stopped).toBe(true);
      const deadline = Date.now() + 3000;
      let after = await magnitude.status(settings);
      while (after.engineReady && Date.now() < deadline) {
        await new Promise((resolve) => setTimeout(resolve, 100));
        after = await magnitude.status(settings);
      }
      expect(after.engineReady).toBe(false);
      expect(after.owned).toBe(false);
    } finally {
      await magnitude.stopOwned();
    }
  });

  it('attend un démarrage lent et abandonne vite si le processus meurt', async () => {
    expect(magnitudeModule.DEFAULT_SERVE_WAIT_MS).toBeGreaterThanOrEqual(60000);
    const dir = tempDir();
    const { script } = writeFakeCli(dir);
    const port = await freePort();
    const baseUrl = `http://127.0.0.1:${port}/inference/v1`;
    const settings = { baseUrl, apiKey: 'magnitude-local', magnitudeAutoStart: true };
    const slow = magnitudeModule.createMagnitude({
      bin: script,
      baseUrl,
      healthUrl: `http://127.0.0.1:${port}/health`,
      env: { ...process.env, FAKE_MAG_DELAY_MS: '1500' },
      waitMs: 5000,
    });
    try {
      const started = await slow.ensureServe(settings);
      expect(started).toMatchObject({ started: true, ready: true, owned: true });
    } finally {
      await slow.stopOwned();
    }

    const deadPort = await freePort();
    const deadBase = `http://127.0.0.1:${deadPort}/inference/v1`;
    const dead = magnitudeModule.createMagnitude({
      bin: script,
      baseUrl: deadBase,
      healthUrl: `http://127.0.0.1:${deadPort}/health`,
      env: { ...process.env, FAKE_MAG_EXIT: '2' },
      waitMs: 5000,
    });
    const begin = Date.now();
    const failed = await dead.ensureServe({ baseUrl: deadBase, apiKey: 'magnitude-local' });
    expect(failed).toMatchObject({ started: true, ready: false, owned: false });
    expect(failed.error).toContain('arrêté avant d’être prêt');
    expect(Date.now() - begin).toBeLessThan(3000);
  });

  it('ne démarre et n’arrête pas un serveur Magnitude déjà externe', async () => {
    const dir = tempDir();
    const { script, log } = writeFakeCli(dir);
    const external = await startMagnitudeServer(['qwen2.5-7b-instruct']);
    const settings = { baseUrl: external.baseUrl, apiKey: 'magnitude-local' };
    const magnitude = magnitudeModule.createMagnitude({
      bin: script,
      baseUrl: external.baseUrl,
      healthUrl: external.healthUrl,
      env: { ...process.env, FAKE_MAG_LOG: log },
      waitMs: 2000,
    });
    const result = await magnitude.ensureServe(settings);
    expect(result).toMatchObject({ started: false, ready: true, owned: false });
    const before = await magnitude.status(settings);
    expect(before.engineReady).toBe(true);
    expect(before.owned).toBe(false);
    const stopped = await magnitude.stopOwned();
    expect(stopped.stopped).toBe(false);
    const after = await magnitude.status(settings);
    expect(after.engineReady).toBe(true);
    const calls = fs.existsSync(log)
      ? fs.readFileSync(log, 'utf8').split('\n').filter(Boolean).map((line) => JSON.parse(line) as string[])
      : [];
    expect(calls.some((argv) => argv[0] === 'serve')).toBe(false);
  });

  it('expose les commandes matériel, modèles, dossiers, HF, mises à jour et applique le parallélisme', async () => {
    const dir = tempDir();
    const { script, log } = writeFakeCli(dir);
    const magnitude = magnitudeModule.createMagnitude({
      bin: script,
      env: { ...process.env, FAKE_MAG_LOG: log },
      baseUrl: LOCAL_BASE,
    });
    const hardware = await magnitude.hardware();
    expect(hardware.data.hardware.totalSystemMemoryBytes).toBe(34359738368);
    const devices = await magnitude.devicesList();
    expect(devices.data).toMatchObject({
      mode: 'automatic',
      interconnect: null,
      devices: [{ index: 1, name: 'GPU test', backend: 'cuda', active: true }],
    });
    const memory = await magnitude.memoryShow();
    expect(memory.data.mode).toBe('custom');
    expect(memory.data.limits.host.maxBytes).toBe(47244640256);
    expect(memory.data.pools).toHaveLength(2);
    const memorySet = await magnitude.memorySet({ ramMax: '44G', ramReserve: '8G', vramMax: '16GiB', vramReserve: '2G', device: '1' });
    expect(memorySet.data.mode).toBe('custom');
    const memoryAuto = await magnitude.memorySet({ ramMax: 'auto', vramReserve: 'auto' });
    expect(memoryAuto.data.limits.host.maxBytes).toBe(47244640256);
    const deviceAuto = await magnitude.deviceSet('auto');
    expect(deviceAuto.data.mode).toBe('automatic');
    const deviceCustom = await magnitude.deviceSet('1, 2');
    expect(deviceCustom.data.mode).toBe('custom');
    const devicesCustom = await magnitude.devicesSet(['1', '2']);
    expect(devicesCustom.data.mode).toBe('custom');
    expect(magnitudeModule.capacityFrom(hardware.data, memory.data)).toEqual({ vramGB: 12, ramGB: 32 });
    await magnitude.modelsSearch('qwen gguf');
    await magnitude.modelsPull('qwen2.5-7b-instruct');
    await magnitude.modelsCancel('qwen2.5-7b-instruct');
    await magnitude.modelsRm('qwen2.5-7b-instruct');
    const contextAuto = await magnitude.modelsContext('qwen2.5-7b-instruct', 'auto');
    expect(contextAuto.data).toEqual({ modelId: 'qwen2.5-7b-instruct', context: { _tag: 'Auto' } });
    const contextK = await magnitude.modelsContext('qwen2.5-7b-instruct', '8k');
    expect(contextK.data).toEqual({ modelId: 'qwen2.5-7b-instruct', context: { _tag: 'Fixed', tokens: 8192 } });
    const contextExact = await magnitude.modelsContext('qwen2.5-7b-instruct', 8192);
    expect(contextExact.data.context).toEqual({ _tag: 'Fixed', tokens: 8192 });
    const drafterNone = await magnitude.modelsDrafter('qwen2.5-7b-instruct', 'none');
    expect(drafterNone.data).toEqual({ modelId: 'qwen2.5-7b-instruct', drafterDownloadStarted: false });
    const drafterAuto = await magnitude.modelsDrafter('qwen2.5-7b-instruct', 'auto');
    expect(drafterAuto.data).toMatchObject({
      modelId: 'qwen2.5-7b-instruct',
      drafter: { name: 'Drafter test' },
      drafterDownloadStarted: true,
    });
    const rec = await magnitude.modelsRecommend();
    expect(rec.data.models).toEqual(['qwen2.5-7b-instruct']);
    const recommendations = await magnitude.recommendations();
    expect(recommendations.models.length).toBe(1);
    expect(recommendations.parallel.recommended).toBe(2);
    expect(recommendations.warning).toMatch(/dépassent|dépasse|mémoire/i);
    await magnitude.foldersAdd('C:/gguf');
    const folders = await magnitude.foldersList();
    expect(folders.data.folders).toHaveLength(1);
    await magnitude.foldersToggle('C:/gguf', 'disable');
    await magnitude.hfStatus();
    const updateCheck = await magnitude.updateCheck();
    expect(updateCheck.data).toMatchObject({ state: 'available', availableVersion: '1.3.0' });
    const updateStatus = await magnitude.updateStatus();
    expect(updateStatus.data).toMatchObject({ state: 'available', availableVersion: '1.3.0' });
    const updateInstall = await magnitude.updateInstall();
    expect(updateInstall.data).toMatchObject({ state: 'message', raw: 'The Magnitude update was installed.' });
    const pinned = await magnitude.updatePin();
    expect(pinned.pinnedVersion).toBe('1.2.3');
    expect(pinned.data).toMatchObject({ state: 'pinned', pinnedVersion: '1.2.3' });
    const pinnedTarget = await magnitude.updatePin('1.3.0');
    expect(pinnedTarget.pinnedVersion).toBe('1.3.0');
    const unpinned = await magnitude.updateUnpin();
    expect(unpinned.pinnedVersion).toBe('');
    expect(unpinned.data.state).toBe('unpinned');
    await magnitude.appOpen();

    const calls = fs.readFileSync(log, 'utf8').trim().split('\n').map((line) => JSON.parse(line) as string[]);
    expect(calls).toContainEqual(['models', 'search', 'qwen gguf', '--json']);
    expect(calls).toContainEqual(['models', 'pull', 'qwen2.5-7b-instruct']);
    expect(calls).toContainEqual(['models', 'folders', 'add', 'C:/gguf']);
    expect(calls).toContainEqual(['hardware', '--json']);
    expect(calls).toContainEqual(['devices', 'list', '--json']);
    expect(calls).toContainEqual(['devices', 'set', 'auto', '--json']);
    expect(calls).toContainEqual(['devices', 'set', '1', '2', '--json']);
    expect(calls).toContainEqual(['memory', 'show', '--json']);
    expect(calls).toContainEqual(['memory', 'set', '--ram-max', '44G', '--ram-reserve', '8G', '--vram-max', '16GiB', '--vram-reserve', '2G', '--device', '1', '--json']);
    expect(calls).toContainEqual(['memory', 'set', '--ram-max', 'auto', '--vram-reserve', 'auto', '--json']);
    expect(calls).toContainEqual(['models', 'context', 'qwen2.5-7b-instruct', 'auto', '--json']);
    expect(calls).toContainEqual(['models', 'context', 'qwen2.5-7b-instruct', '8k', '--json']);
    expect(calls).toContainEqual(['models', 'context', 'qwen2.5-7b-instruct', '8192', '--json']);
    expect(calls).toContainEqual(['models', 'drafter', 'qwen2.5-7b-instruct', 'none', '--json']);
    expect(calls).toContainEqual(['models', 'drafter', 'qwen2.5-7b-instruct', 'auto', '--json']);
    expect(calls).toContainEqual(['hf', 'status', '--json']);
    expect(calls).toContainEqual(['update', 'check']);
    expect(calls).toContainEqual(['update', 'status']);
    expect(calls).toContainEqual(['update']);
    expect(calls).toContainEqual(['update', 'pin']);
    expect(calls).toContainEqual(['update', 'pin', '1.3.0']);
    expect(calls).toContainEqual(['update', 'unpin']);
    expect(calls).toContainEqual(['app', 'open']);
    expect(calls.filter((argv) => argv[0] === 'update').every((argv) => !argv.includes('--json'))).toBe(true);
    expect(calls.filter((argv) => argv[0] === 'devices').every((argv) => !argv.includes('--device') && !argv.includes('--gpu-layers'))).toBe(true);
    expect(calls.filter((argv) => argv[0] === 'memory' && argv[1] === 'set').every((argv) => !argv.includes('--ram-limit-mb') && !argv.includes('--vram-limit-mb') && !argv.includes('--gpu-layers'))).toBe(true);
  });

  it('valide les arguments stricts et normalise les sorties texte status et update', async () => {
    const magnitude = magnitudeModule.createMagnitude({ bin: 'magnitude-absente-test' });
    expect(() => magnitude.memorySet({ ramLimitMb: 4096 })).toThrow(/invalide/i);
    expect(() => magnitude.memorySet({ gpuLayers: 20 })).toThrow(/invalide/i);
    expect(() => magnitude.memorySet({})).toThrow(/limite mémoire/i);
    expect(() => magnitude.memorySet({ device: '1' })).toThrow(/limite mémoire/i);
    expect(() => magnitude.memorySet({ ramMax: '44G', device: '1' })).toThrow(/--device/i);
    expect(() => magnitude.memorySet({ ramMax: '-4G' })).toThrow(/invalide/i);
    expect(() => magnitude.memorySet({ vramMax: '16G', device: '1; rm -rf /' })).toThrow(/invalide/i);
    expect(() => magnitude.devicesSet('')).toThrow();
    expect(() => magnitude.devicesSet('auto; rm')).toThrow(/invalide/i);
    expect(() => magnitude.devicesSet({ device: '0', gpuLayers: 28 })).toThrow(/invalide/i);
    expect(() => magnitude.modelsContext('qwen2.5-7b-instruct', '2048')).toThrow(/Contexte/i);
    expect(() => magnitude.modelsContext('qwen2.5-7b-instruct', '8g')).toThrow(/Contexte/i);
    expect(() => magnitude.modelsDrafter('qwen2.5-7b-instruct', '-rf')).toThrow(/invalide/i);
    await expect(magnitude.updatePin('1.3')).rejects.toThrow(/Version/i);
    await expect(magnitude.updatePin('1.3.0; rm')).rejects.toThrow(/Version/i);

    const statusPinned = magnitudeModule.parseStatusOutput([
      'Magnitude service',
      '  Runtime         Ready',
      '  Owner           Headless',
      '  Version         1.2.3 (pinned to 1.2.0)',
      '  Address         127.0.0.1:10100',
      '  Active model    qwen2.5-7b-instruct',
      '',
      '  On this computer:   http://127.0.0.1:10100',
      '',
    ].join('\n'));
    expect(statusPinned).toMatchObject({
      runtime: 'Ready',
      running: true,
      owner: 'Headless',
      version: '1.2.3',
      pinnedVersion: '1.2.0',
      address: '127.0.0.1:10100',
      activeModel: 'qwen2.5-7b-instruct',
      endpoint: 'http://127.0.0.1:10100',
    });
    expect(magnitudeModule.parseStatusOutput([
      'Magnitude service',
      '  Runtime         Ready',
      '  Version         1.2.3 (pinned)',
    ].join('\n'))).toMatchObject({ version: '1.2.3', pinnedVersion: '1.2.3' });
    expect(magnitudeModule.parseStatusOutput([
      'Magnitude service',
      '  Runtime         Stopped',
      '  Owner           None',
    ].join('\n'))).toMatchObject({ runtime: 'Stopped', running: false, pinnedVersion: '' });

    expect(magnitudeModule.parseUpdateOutput([
      'Pinned to Magnitude 0.3.20 (currently running 0.3.16).',
      'Switch: magnitude update 0.3.20',
      'Unpin: magnitude update unpin',
    ].join('\n'))).toMatchObject({ state: 'pinned', pinnedVersion: '0.3.20', runningVersion: '0.3.16' });
    expect(magnitudeModule.parseUpdateOutput([
      'Magnitude 0.3.23 is available (123 MB).',
      'Update: magnitude update',
    ].join('\n'))).toMatchObject({ state: 'available', availableVersion: '0.3.23' });
    expect(magnitudeModule.parseUpdateOutput([
      'Magnitude 0.3.23 is ready to install.',
      'Install and restart: magnitude update',
    ].join('\n'))).toMatchObject({ state: 'ready', availableVersion: '0.3.23' });
    expect(magnitudeModule.parseUpdateOutput('Magnitude is up to date.\n')).toMatchObject({ state: 'up-to-date', pinnedVersion: '' });
    expect(magnitudeModule.parseUpdateOutput('Unpinned Magnitude. Updates will follow the release channel again.\n')).toMatchObject({ state: 'unpinned' });
    expect(magnitudeModule.parseUpdateOutput([
      'Downloading Magnitude 0.3.23: 10 MB of 100 MB.',
      'Check progress: magnitude update status',
    ].join('\n'))).toMatchObject({ state: 'downloading', availableVersion: '0.3.23' });
  });
});
