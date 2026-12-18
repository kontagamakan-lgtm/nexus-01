/* eslint-disable @typescript-eslint/no-explicit-any */
import { afterEach, describe, expect, it } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const artifacts = require('../electron/artifacts.cjs') as any;
const audit = require('../electron/audit.cjs') as any;
const traces = require('../electron/traces.cjs') as any;
const metrics = require('../electron/metrics.cjs') as any;
const projectMemory = require('../electron/project-memory.cjs') as any;
const proposals = require('../electron/proposals.cjs') as any;
const scheduler = require('../electron/scheduler.cjs') as any;
const budget = require('../electron/budget.cjs') as any;
const notifications = require('../electron/notifications.cjs') as any;
const docIndex = require('../electron/doc-index.cjs') as any;
const createFsTools = require('../electron/fs-tools.cjs').createFsTools as any;
const backup = require('../electron/backup.cjs') as any;
const logger = require('../electron/logger.cjs') as any;
const tempDirs: string[] = [];

function tempDir(prefix = 'nexus-art-'): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
  tempDirs.push(dir);
  return dir;
}

function fakeCrypto() {
  const seen: string[] = [];
  return {
    seen,
    encrypt: async (value: string) => {
      seen.push(value);
      return Buffer.from(`enveloppe:${value}`, 'utf8').toString('base64');
    },
    decrypt: async (value: string) => {
      const text = Buffer.from(value, 'base64').toString('utf8');
      if (!text.startsWith('enveloppe:')) throw new Error('clé illisible');
      return text.slice('enveloppe:'.length);
    },
  };
}

function rawFile(dir: string, name: string): string {
  return fs.readFileSync(path.join(dir, name), 'utf8');
}

function expectedIndexEngine(): 'sqlite-fts5' | 'json' {
  try {
    const sqlite = require('node:sqlite') as any;
    const db = new sqlite.DatabaseSync(':memory:');
    try {
      return typeof db.serialize === 'function' && typeof db.deserialize === 'function'
        ? 'sqlite-fts5'
        : 'json';
    } finally {
      db.close();
    }
  } catch {
    return 'json';
  }
}

afterEach(() => {
  artifacts.reset();
  docIndex.closeAll();
  for (const dir of tempDirs.splice(0)) {
    try {
      fs.rmSync(dir, { recursive: true, force: true });
    } catch {
      // Dossier temporaire déjà supprimé.
    }
  }
});

describe('chiffrement des artefacts de travail', () => {
  it('refuse d’écrire des artefacts sans clé initialisée', () => {
    const dataDir = tempDir('nexus-data-');
    expect(artifacts.mode()).toBe('blocked');
    expect(artifacts.isLegacy).toBeUndefined();
    expect(() => artifacts.sealText('secret')).toThrow(/indisponible/i);
    expect(() => artifacts.sealBuffer(Buffer.from('secret'))).toThrow(/indisponible/i);
    expect(() => artifacts.writeText(path.join(dataDir, 'x.json'), 'secret')).toThrow(/indisponible/i);
    expect(() =>
      artifacts.writeBuffer(path.join(dataDir, 'x.bin'), Buffer.from('secret')),
    ).toThrow(/indisponible/i);
    expect(() => artifacts.writeLines(path.join(dataDir, 'x.jsonl'), [])).toThrow(/indisponible/i);
    expect(() => artifacts.appendLine(path.join(dataDir, 'x.jsonl'), 'ligne')).toThrow(/indisponible/i);
    expect(fs.existsSync(path.join(dataDir, 'x.json'))).toBe(false);
    expect(fs.existsSync(path.join(dataDir, 'x.bin'))).toBe(false);
    expect(fs.existsSync(path.join(dataDir, 'x.jsonl'))).toBe(false);
  });

  it('chiffre les fichiers de travail et garde les lectures et vérifications', { timeout: 20000 }, async () => {
    const dataDir = tempDir('nexus-data-');
    const root = tempDir('nexus-root-');
    const bridge = fakeCrypto();
    const state = await artifacts.init({ dir: dataDir, encrypt: bridge.encrypt, decrypt: bridge.decrypt });
    expect(state).toMatchObject({ ok: true, created: true, mode: 'sealed' });
    const wrappedKey = rawFile(dataDir, 'nexus-key.enc');
    expect(wrappedKey).toContain('"format":"nexus-key"');
    expect(wrappedKey).not.toContain(bridge.seen[0]);

    audit.logEvent(dataDir, 'test_event', { tool: 'fs_read_text', note: 'marqueur-audit-unique' });
    expect(audit.verify(dataDir).ok).toBe(true);
    expect(audit.listEvents(dataDir, 10).some((row: any) => row.type === 'test_event')).toBe(true);
    expect(rawFile(dataDir, 'audit/audit.jsonl')).not.toContain('marqueur-audit-unique');

    traces.start(dataDir, 'run-art', { task: 'marqueur-trace-unique', kind: 'agent', model: 'modele-test' });
    traces.append(dataDir, 'run-art', 'assistant_message', { content: 'marqueur-message-unique' });
    traces.finish(dataDir, 'run-art', { status: 'done', result: 'marqueur-resultat-unique' });
    expect(traces.verifyAudit(dataDir)).toMatchObject({ ok: true, problem: '' });
    expect(traces.get(dataDir, 'run-art').task).toBe('marqueur-trace-unique');
    expect(traces.list(dataDir).some((row: any) => row.id === 'run-art')).toBe(true);
    expect(rawFile(dataDir, 'traces/run-art.jsonl')).not.toContain('marqueur-trace-unique');
    expect(rawFile(dataDir, 'audit/chain.jsonl')).not.toContain('run-art');

    metrics.record(dataDir, { id: 'm1', model: 'marqueur-modele-unique', ok: true });
    expect(metrics.list(dataDir).length).toBe(1);
    expect(rawFile(dataDir, 'metrics.jsonl')).not.toContain('marqueur-modele-unique');

    projectMemory.add(dataDir, { text: 'marqueur-memoire-unique' });
    expect(projectMemory.list(dataDir).length).toBe(1);
    expect(rawFile(dataDir, 'project-memory.json')).not.toContain('marqueur-memoire-unique');

    proposals.create(dataDir, {
      title: 'Titre marqueur-prop-unique',
      action: { type: 'note', title: 'Note', body: 'Contenu' },
    });
    expect(proposals.list(dataDir).length).toBe(1);
    expect(rawFile(dataDir, 'proposals.json')).not.toContain('marqueur-prop-unique');

    scheduler.create(dataDir, { prompt: 'marqueur-planning-unique', type: 'interval', intervalMinutes: 60 });
    expect(scheduler.load(dataDir).tasks.length).toBe(1);
    expect(rawFile(dataDir, 'schedules.json')).not.toContain('marqueur-planning-unique');

    budget.record(dataDir, { priceInputPerM: 1 }, {
      promptTokens: 1000,
      completionTokens: 0,
      providerId: 'fournisseur-unique',
    });
    expect(budget.summary(dataDir).recent.length).toBe(1);
    expect(rawFile(dataDir, 'budget.json')).not.toContain('fournisseur-unique');

    const notifier = notifications.createNotifier({ dataDir, sendDesktop: () => false });
    notifier.notify({ title: 'marqueur-notif-unique', desktop: false });
    expect(notifier.list().some((row: any) => row.title === 'marqueur-notif-unique')).toBe(true);
    expect(rawFile(dataDir, 'notifications.json')).not.toContain('marqueur-notif-unique');

    fs.writeFileSync(path.join(root, 'note.txt'), 'La planète JupiterUnique est gazeuse.');
    const built = await docIndex.build(dataDir, { allowedRoot: root }, '.');
    expect(built.files).toBe(1);
    const found = await docIndex.search(dataDir, 'JupiterUnique', { limit: 5 });
    expect(found.length).toBe(1);
    const engine = expectedIndexEngine();
    expect(docIndex.stats(dataDir).engine).toBe(engine);
    const indexName = engine === 'sqlite-fts5' ? 'doc-index.sqlite' : 'doc-index.json';
    const otherIndexName = engine === 'sqlite-fts5' ? 'doc-index.json' : 'doc-index.sqlite';
    expect(fs.existsSync(path.join(dataDir, otherIndexName))).toBe(false);
    const indexRaw = fs.readFileSync(path.join(dataDir, indexName));
    expect(indexRaw.toString('utf8')).not.toContain('JupiterUnique');
    if (engine === 'sqlite-fts5') {
      expect(artifacts.isSealedBuffer(indexRaw)).toBe(true);
      expect(artifacts.readBuffer(path.join(dataDir, indexName)).subarray(0, 15).toString('utf8')).toBe('SQLite format 3');
    } else {
      expect(indexRaw.toString('utf8').startsWith('NEXUSSEAL1:')).toBe(true);
      expect(artifacts.readText(path.join(dataDir, indexName))).toContain('JupiterUnique');
    }

    fs.writeFileSync(path.join(root, 'a.txt'), 'contenu-original-unique');
    const fsTools = createFsTools({ dataDir });
    const writeTool = fsTools.tools.find((row: any) => row.name === 'fs_write_text');
    await writeTool.execute(
      { path: 'a.txt', content: 'contenu-nouveau-unique' },
      { settings: { allowedRoot: root }, runId: 'tx-art' },
    );
    const journal = path.join(dataDir, 'transactions', 'tx-art', 'journal.json');
    expect(fs.readFileSync(journal, 'utf8')).not.toContain('a.txt');
    const snapshotDir = path.join(dataDir, 'transactions', 'tx-art', 'snapshots');
    for (const name of fs.readdirSync(snapshotDir)) {
      expect(fs.readFileSync(path.join(snapshotDir, name), 'utf8')).not.toContain('contenu-original-unique');
    }
    expect(fsTools.undo('tx-art').ok).toBe(true);
    expect(fs.readFileSync(path.join(root, 'a.txt'), 'utf8')).toBe('contenu-original-unique');

    const created = backup.create(dataDir, {});
    expect(created.ok).toBe(true);
    expect(created.files).toBeGreaterThan(0);
    expect(fs.existsSync(path.join(created.dir, 'nexus-key.enc'))).toBe(true);
    const manifest = JSON.parse(fs.readFileSync(path.join(created.dir, 'manifest.json'), 'utf8'));
    expect(manifest.artifactsEncrypted).toBe(true);
    expect(manifest.files.some((row: any) => row.path === 'nexus-key.enc')).toBe(true);
    expect(fs.readFileSync(path.join(created.dir, 'proposals.json'), 'utf8')).not.toContain('marqueur-prop-unique');
    expect(fs.existsSync(path.join(created.dir, otherIndexName))).toBe(false);
    expect(fs.readFileSync(path.join(created.dir, indexName)).toString('utf8')).not.toContain('JupiterUnique');
    const drilled = await backup.drill(dataDir, created.name);
    expect(drilled.ok).toBe(true);
    expect(drilled.problems).toEqual([]);

    logger.init(dataDir);
    logger.log.info('marqueur-journal-unique');
    expect(rawFile(dataDir, 'nexus-01.log')).not.toContain('marqueur-journal-unique');
    expect(artifacts.readLines(path.join(dataDir, 'nexus-01.log')).some((line: string) => line.includes('marqueur-journal-unique'))).toBe(true);
  });

  it('relit la clé protégée et refuse d’écrire si elle est illisible', async () => {
    const dataDir = tempDir('nexus-data-');
    const bridge = fakeCrypto();
    await artifacts.init({ dir: dataDir, encrypt: bridge.encrypt, decrypt: bridge.decrypt });
    const sealed = artifacts.sealText('bonjour');
    expect(sealed.startsWith('NEXUSSEAL1:')).toBe(true);
    expect(artifacts.openText(sealed)).toBe('bonjour');
    artifacts.reset();
    expect(artifacts.mode()).toBe('blocked');
    expect(() => artifacts.writeText(path.join(dataDir, 'reset.json'), 'secret')).toThrow(/indisponible/i);
    expect(fs.existsSync(path.join(dataDir, 'reset.json'))).toBe(false);
    const again = await artifacts.init({ dir: dataDir, encrypt: bridge.encrypt, decrypt: bridge.decrypt });
    expect(again).toMatchObject({ ok: true, created: false, mode: 'sealed' });
    expect(artifacts.openText(sealed)).toBe('bonjour');
    artifacts.reset();
    const bad = await artifacts.init({
      dir: dataDir,
      encrypt: bridge.encrypt,
      decrypt: async () => {
        throw new Error('autre compte');
      },
    });
    expect(bad.ok).toBe(false);
    expect(bad.reason).toBe('decrypt');
    expect(artifacts.mode()).toBe('blocked');
    expect(() => artifacts.writeText(path.join(dataDir, 'x.json'), 'secret')).toThrow(/indisponible/i);
    expect(fs.existsSync(path.join(dataDir, 'x.json'))).toBe(false);
  });

  it('chiffre les anciens artefacts en clair, y compris les sauvegardes', { timeout: 20000 }, async () => {
    const dataDir = tempDir('nexus-data-');
    const root = tempDir('nexus-root-');
    fs.writeFileSync(path.join(root, 'note.txt'), 'La planète SaturneUnique est gazeuse.');
    // Fabrique des artefacts valides avec une clé temporaire, puis les remet en clair
    // comme le faisait l'ancienne version avant la migration.
    const seed = fakeCrypto();
    await artifacts.init({
      dir: tempDir('nexus-key-seed-'),
      encrypt: seed.encrypt,
      decrypt: seed.decrypt,
    });
    audit.logEvent(dataDir, 'ancien_evenement', { note: 'marqueur-ancien-audit' });
    traces.start(dataDir, 'run-old', { task: 'marqueur-ancienne-trace', kind: 'agent' });
    traces.finish(dataDir, 'run-old', { status: 'done', result: 'fini' });
    metrics.record(dataDir, { id: 'old', model: 'marqueur-ancien-modele' });
    projectMemory.add(dataDir, { text: 'marqueur-ancienne-memoire' });
    proposals.create(dataDir, {
      title: 'marqueur-ancienne-proposition',
      action: { type: 'note', title: 'Note', body: 'Contenu' },
    });
    await docIndex.build(dataDir, { allowedRoot: root }, '.');
    const engine = expectedIndexEngine();
    expect(docIndex.stats(dataDir).engine).toBe(engine);
    const indexName = engine === 'sqlite-fts5' ? 'doc-index.sqlite' : 'doc-index.json';
    const otherIndexName = engine === 'sqlite-fts5' ? 'doc-index.json' : 'doc-index.sqlite';
    expect(fs.existsSync(path.join(dataDir, otherIndexName))).toBe(false);
    docIndex.closeAll();
    const clear = {
      audit: `${artifacts.readLines(audit.auditFile(dataDir)).join('\n')}\n`,
      chain: `${artifacts.readLines(traces.auditPath(dataDir)).join('\n')}\n`,
      trace: `${artifacts.readLines(traces.tracePath(dataDir, 'run-old')).join('\n')}\n`,
      metrics: `${artifacts.readLines(path.join(dataDir, 'metrics.jsonl')).join('\n')}\n`,
      memory: artifacts.readText(path.join(dataDir, 'project-memory.json')),
      proposals: artifacts.readText(path.join(dataDir, 'proposals.json')),
      index:
        engine === 'sqlite-fts5'
          ? artifacts.readBuffer(path.join(dataDir, indexName))
          : artifacts.readText(path.join(dataDir, indexName)),
    };
    artifacts.reset();
    expect(artifacts.mode()).toBe('blocked');
    fs.writeFileSync(path.join(dataDir, 'audit', 'audit.jsonl'), clear.audit);
    fs.writeFileSync(path.join(dataDir, 'audit', 'chain.jsonl'), clear.chain);
    fs.writeFileSync(path.join(dataDir, 'traces', 'run-old.jsonl'), clear.trace);
    fs.writeFileSync(path.join(dataDir, 'metrics.jsonl'), clear.metrics);
    fs.writeFileSync(path.join(dataDir, 'project-memory.json'), clear.memory);
    fs.writeFileSync(path.join(dataDir, 'proposals.json'), clear.proposals);
    fs.writeFileSync(path.join(dataDir, indexName), clear.index);
    fs.writeFileSync(path.join(dataDir, 'nexus-01.log'), 'ancien journal marqueur-ancien-journal\n');
    fs.mkdirSync(path.join(dataDir, 'browser-shots'), { recursive: true });
    fs.writeFileSync(path.join(dataDir, 'browser-shots', 'capture-1.png'), Buffer.from('image-ancienne-marqueur'));
    fs.mkdirSync(path.join(dataDir, 'transactions', 'tx-old', 'snapshots'), { recursive: true });
    fs.writeFileSync(
      path.join(dataDir, 'transactions', 'tx-old', 'journal.json'),
      JSON.stringify({ runId: 'tx-old', steps: [{ type: 'write', target: 'a.txt' }] }),
    );
    fs.writeFileSync(path.join(dataDir, 'transactions', 'tx-old', 'snapshots', '1.bin'), 'snapshot-ancien-marqueur');
    if (engine === 'sqlite-fts5') {
      const legacyIndex = fs.readFileSync(path.join(dataDir, indexName));
      expect(legacyIndex.subarray(0, 15).toString('utf8')).toBe('SQLite format 3');
    } else {
      expect(rawFile(dataDir, indexName)).toContain('SaturneUnique');
    }
    const legacyBackup = backup.create(dataDir, {});
    expect(legacyBackup.ok).toBe(true);

    const bridge = fakeCrypto();
    await artifacts.init({ dir: dataDir, encrypt: bridge.encrypt, decrypt: bridge.decrypt });
    const migrated = await artifacts.migrate(dataDir);
    expect(migrated.changed).toBeGreaterThan(0);

    expect(rawFile(dataDir, 'audit/audit.jsonl')).not.toContain('marqueur-ancien-audit');
    expect(rawFile(dataDir, 'traces/run-old.jsonl')).not.toContain('marqueur-ancienne-trace');
    expect(rawFile(dataDir, 'metrics.jsonl')).not.toContain('marqueur-ancien-modele');
    expect(rawFile(dataDir, 'project-memory.json')).not.toContain('marqueur-ancienne-memoire');
    expect(rawFile(dataDir, 'proposals.json')).not.toContain('marqueur-ancienne-proposition');
    expect(rawFile(dataDir, 'nexus-01.log')).not.toContain('marqueur-ancien-journal');
    expect(fs.readFileSync(path.join(dataDir, 'browser-shots', 'capture-1.png'), 'utf8')).not.toContain('image-ancienne');
    expect(rawFile(dataDir, 'transactions/tx-old/journal.json')).not.toContain('a.txt');
    expect(rawFile(dataDir, 'transactions/tx-old/snapshots/1.bin')).not.toContain('snapshot-ancien');
    const sealedIndex = fs.readFileSync(path.join(dataDir, indexName));
    expect(sealedIndex.toString('utf8')).not.toContain('SaturneUnique');
    if (engine === 'sqlite-fts5') {
      expect(artifacts.isSealedBuffer(sealedIndex)).toBe(true);
    } else {
      expect(sealedIndex.toString('utf8').startsWith('NEXUSSEAL1:')).toBe(true);
      expect(artifacts.readText(path.join(dataDir, indexName))).toContain('SaturneUnique');
    }

    expect(audit.verify(dataDir).ok).toBe(true);
    expect(traces.verifyAudit(dataDir).ok).toBe(true);
    expect(traces.get(dataDir, 'run-old').task).toBe('marqueur-ancienne-trace');
    expect(projectMemory.list(dataDir).length).toBe(1);
    expect(metrics.list(dataDir).length).toBe(1);
    const found = await docIndex.search(dataDir, 'SaturneUnique', { limit: 5 });
    expect(found.length).toBe(1);
    docIndex.closeAll();

    const legacyBackupDir = path.join(dataDir, 'backups', legacyBackup.name);
    expect(rawFile(legacyBackupDir, 'proposals.json')).not.toContain('marqueur-ancienne-proposition');
    expect(rawFile(legacyBackupDir, 'audit/audit.jsonl')).not.toContain('marqueur-ancien-audit');
    expect(fs.existsSync(path.join(legacyBackupDir, 'nexus-key.enc'))).toBe(true);
    const drilled = await backup.drill(dataDir, legacyBackup.name);
    expect(drilled.ok).toBe(true);
    expect(drilled.problems).toEqual([]);
  });
});
