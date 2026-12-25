/* eslint-disable @typescript-eslint/no-explicit-any */
import { afterEach, describe, expect, it } from 'vitest';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { createRealCrypto } from './helpers/backend-fixtures';

const require = createRequire(import.meta.url);
const artifacts = require('../electron/artifacts.cjs') as any;

const tempDirs: string[] = [];

function tempDir(prefix = 'nexus-art-extra-'): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
  tempDirs.push(dir);
  return dir;
}

afterEach(() => {
  artifacts.reset();
  for (const dir of tempDirs.splice(0)) {
    try {
      fs.rmSync(dir, { recursive: true, force: true });
    } catch {
      // Déjà supprimé.
    }
  }
});

describe('Artefacts chiffrés : cas limites, rotation et migration', () => {
  it('gère les échecs d’initialisation, la rotation et les lectures sans préfixe', async () => {
    artifacts.reset();
    await expect(artifacts.init({})).resolves.toMatchObject({ ok: false, reason: 'no-dir' });
    const dir = tempDir();
    await expect(artifacts.init({ dir })).resolves.toMatchObject({ ok: false, reason: 'unavailable' });
    await expect(artifacts.rotate()).resolves.toEqual({ ok: false, reason: 'inactive' });
    await expect(artifacts.migrate(dir)).resolves.toEqual({ changed: 0, skipped: true });

    const bridge = createRealCrypto();
    await expect(
      artifacts.init({ dir, encrypt: async () => '', decrypt: bridge.decrypt }),
    ).resolves.toMatchObject({ ok: false, reason: 'encrypt' });
    fs.writeFileSync(path.join(dir, 'nexus-key.enc'), '{pas du json');
    await expect(
      artifacts.init({ dir, encrypt: bridge.encrypt, decrypt: bridge.decrypt }),
    ).resolves.toMatchObject({ ok: false, reason: 'decrypt' });
    fs.writeFileSync(path.join(dir, 'nexus-key.enc'), JSON.stringify({ format: 'autre', wrapped: 'x' }));
    await expect(
      artifacts.init({ dir, encrypt: bridge.encrypt, decrypt: bridge.decrypt }),
    ).resolves.toMatchObject({ ok: false, reason: 'decrypt' });
    fs.rmSync(path.join(dir, 'nexus-key.enc'), { force: true });

    await expect(
      artifacts.init({ dir, encrypt: bridge.encrypt, decrypt: bridge.decrypt }),
    ).resolves.toMatchObject({ ok: true, created: true });
    await expect(artifacts.rotate(dir)).resolves.toMatchObject({ ok: true, created: true });
    await expect(artifacts.rotate()).resolves.toMatchObject({ ok: true, created: true });
    await expect(artifacts.init({ dir, rotate: true })).resolves.toMatchObject({
      ok: false,
      reason: 'unavailable',
    });
    await expect(
      artifacts.init({ dir, rotate: true, encrypt: async () => '' }),
    ).resolves.toMatchObject({ ok: false, reason: 'encrypt' });

    const keyDir = tempDir();
    const material = crypto.randomBytes(32).toString('base64');
    fs.writeFileSync(
      path.join(keyDir, 'nexus-key.enc'),
      JSON.stringify({ format: 'nexus-key', version: 1, wrapped: 'enveloppe' }),
    );
    await expect(
      artifacts.init({
        dir: keyDir,
        encrypt: bridge.encrypt,
        decrypt: async () => ({ result: material }),
      }),
    ).resolves.toMatchObject({ ok: true, created: false, mode: 'sealed' });
    artifacts.reset();
    await expect(
      artifacts.init({
        dir: keyDir,
        encrypt: bridge.encrypt,
        decrypt: async () => ({ result: 'cle-invalide' }),
      }),
    ).resolves.toMatchObject({ ok: false, reason: 'decrypt' });
    artifacts.reset();
    await expect(
      artifacts.init({
        dir: keyDir,
        encrypt: bridge.encrypt,
        decrypt: undefined,
      }),
    ).resolves.toMatchObject({ ok: false, reason: 'decrypt' });

    const writeDir = tempDir();
    await artifacts.init({ dir: writeDir, encrypt: bridge.encrypt, decrypt: bridge.decrypt });
    expect(artifacts.openText('texte clair')).toBe('texte clair');
    expect(artifacts.isSealedText(12)).toBe(false);
    expect(artifacts.isSealedBuffer('texte')).toBe(false);
    expect(artifacts.isSealedBuffer(Buffer.from('NEXUS'))).toBe(false);
    expect(artifacts.openBuffer('texte').toString('utf8')).toBe('texte');
    const sealedBuffer = artifacts.sealBuffer('contenu');
    expect(artifacts.openBuffer(sealedBuffer).toString('utf8')).toBe('contenu');
    expect(artifacts.sealText('secret')).toMatch(/^NEXUSSEAL1:/);
    expect(() => artifacts.openText('NEXUSSEAL1:AAAA')).toThrow(/illisibles/i);

    const linesFile = path.join(writeDir, 'lignes.jsonl');
    artifacts.writeLines(linesFile, null);
    expect(artifacts.readLines(linesFile)).toEqual([]);
    artifacts.writeLines(linesFile, ['premiere', 'seconde']);
    fs.appendFileSync(linesFile, '\n\n');
    expect(artifacts.readLines(linesFile)).toEqual(['premiere', 'seconde']);
    artifacts.appendLine(path.join(writeDir, 'sous', 'journal.jsonl'), 'ligne');
    expect(artifacts.readLines(path.join(writeDir, 'sous', 'journal.jsonl'))).toEqual(['ligne']);

    const blocked = path.join(writeDir, 'bloque.txt');
    fs.mkdirSync(blocked);
    expect(() => artifacts.writeText(blocked, 'contenu')).toThrow();
    expect(fs.readdirSync(writeDir).some((name: string) => name.startsWith('bloque.txt.tmp-'))).toBe(false);
  }, 20000);

  it('migre une sauvegarde ancienne incomplète et les fichiers en clair', async () => {
    const dataDir = tempDir('nexus-data-');
    const bridge = createRealCrypto();
    await artifacts.init({ dir: dataDir, encrypt: bridge.encrypt, decrypt: bridge.decrypt });

    const backupDir = path.join(dataDir, 'backups', 'ancienne');
    const filesDir = (rel: string) => {
      const full = path.join(backupDir, ...rel.split('/'));
      fs.mkdirSync(path.dirname(full), { recursive: true });
      return full;
    };
    fs.mkdirSync(filesDir('cerveau/note.md').replace(/note\.md$/, ''), { recursive: true });
    fs.writeFileSync(filesDir('cerveau/note.md'), 'note claire');
    fs.writeFileSync(filesDir('project-memory.json'), '{"items":[]}');
    fs.writeFileSync(filesDir('agent-runs/run-1.json'), '{"id":"run-1"}');
    fs.writeFileSync(filesDir('metrics.jsonl'), '{"id":"m1"}\n');
    fs.writeFileSync(filesDir('doc-index.sqlite-wal'), 'wal');
    fs.writeFileSync(filesDir('doc-index.sqlite'), 'SQLite format 3');
    fs.writeFileSync(filesDir('transactions/tx/journal.json'), '{"steps":[]}');
    fs.writeFileSync(filesDir('transactions/tx/snapshots/1.bin'), 'snapshot');
    fs.writeFileSync(filesDir('browser-shots/shot.png'), Buffer.from('image'));
    fs.writeFileSync(filesDir('traces/run-1.jsonl'), '{"event":"start"}\n');
    fs.writeFileSync(
      filesDir('traces/run-2.jsonl'),
      `${artifacts.sealText('{"event":"deja"}')}\n{"event":"clair"}\n`,
    );
    fs.writeFileSync(
      filesDir('audit/chain.jsonl'),
      [
        'pas du json',
        'null',
        JSON.stringify({ runId: 'run-1', traceHash: 'ancien', ts: 1 }),
        JSON.stringify({ runId: 'run-2', traceHash: 'ancien', ts: 2 }),
      ].join('\n'),
    );
    fs.writeFileSync(filesDir('autre.bin'), 'libre');
    fs.writeFileSync(filesDir('manifest.json'), JSON.stringify({
      files: [
        null,
        {},
        { path: 'cerveau/note.md' },
        { path: 'manifest.json' },
        { path: 'nexus-key.enc', size: 0, sha256: 'ancien' },
        { path: 'doc-index.sqlite-wal' },
        { path: 'absent.txt' },
        { path: 'doc-index.sqlite' },
        { path: 'project-memory.json' },
        { path: 'agent-runs/run-1.json' },
        { path: 'metrics.jsonl' },
        { path: 'transfert.jsonl' },
        { path: 'transactions/tx/journal.json' },
        { path: 'transactions/tx/snapshots/1.bin' },
        { path: 'browser-shots/shot.png' },
        { path: 'autre.bin' },
      ],
    }));
    fs.writeFileSync(filesDir('transfert.jsonl'), '{"ligne":"claire"}\n');

    const badManifest = path.join(dataDir, 'backups', 'invalide');
    fs.mkdirSync(badManifest, { recursive: true });
    fs.writeFileSync(path.join(badManifest, 'manifest.json'), '{incomplet');
    const emptyManifest = path.join(dataDir, 'backups', 'vide');
    fs.mkdirSync(emptyManifest, { recursive: true });
    fs.writeFileSync(path.join(emptyManifest, 'manifest.json'), JSON.stringify({ files: [] }));
    const sameKey = path.join(dataDir, 'backups', 'meme-cle');
    fs.mkdirSync(sameKey, { recursive: true });
    fs.writeFileSync(path.join(sameKey, 'nexus-key.enc'), fs.readFileSync(path.join(dataDir, 'nexus-key.enc')));
    fs.writeFileSync(path.join(sameKey, 'manifest.json'), JSON.stringify({
      files: [{ path: 'cerveau/deja.md' }],
    }));

    const migrated = await artifacts.migrate(dataDir);
    expect(migrated.changed).toBeGreaterThan(0);
    const manifest = JSON.parse(fs.readFileSync(path.join(backupDir, 'manifest.json'), 'utf8'));
    expect(manifest.artifactsEncrypted).toBe(true);
    expect(manifest.files.some((row: any) => row.path === 'cerveau/note.md')).toBe(true);
    expect(manifest.files.some((row: any) => row.path === 'doc-index.sqlite-wal')).toBe(false);
    expect(artifacts.readText(path.join(backupDir, 'project-memory.json'))).toContain('items');
    expect(artifacts.readLines(path.join(backupDir, 'metrics.jsonl'))).toEqual(['{"id":"m1"}']);
    expect(artifacts.readText(path.join(backupDir, 'traces', 'run-1.jsonl'))).toContain('start');
    expect(artifacts.readLines(path.join(backupDir, 'traces', 'run-2.jsonl'))).toHaveLength(2);
    expect(artifacts.isSealedBuffer(fs.readFileSync(path.join(backupDir, 'doc-index.sqlite')))).toBe(true);
    expect(artifacts.isSealedBuffer(fs.readFileSync(path.join(backupDir, 'transactions', 'tx', 'snapshots', '1.bin')))).toBe(true);
    expect(artifacts.isSealedBuffer(fs.readFileSync(path.join(backupDir, 'browser-shots', 'shot.png')))).toBe(true);
    expect(artifacts.readLines(path.join(backupDir, 'audit', 'chain.jsonl'))).toHaveLength(2);
    expect(fs.existsSync(path.join(backupDir, 'nexus-key.enc'))).toBe(true);
    expect(JSON.parse(fs.readFileSync(path.join(sameKey, 'manifest.json'), 'utf8')).artifactsEncrypted).toBe(true);
    const again = await artifacts.migrate(dataDir);
    expect(again.changed).toBe(0);
  }, 20000);
});
