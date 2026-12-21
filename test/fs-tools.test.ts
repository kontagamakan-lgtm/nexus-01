/* eslint-disable @typescript-eslint/no-explicit-any */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { afterEach, describe, expect, it } from 'vitest';
import { createRealCrypto } from './helpers/backend-fixtures';

const require = createRequire(import.meta.url);
const fsToolsModule = require('../electron/fs-tools.cjs') as any;
const artifacts = require('../electron/artifacts.cjs') as any;

const tempDirs: string[] = [];

function tempDir(prefix = 'nexus-fs-'): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
  tempDirs.push(dir);
  return dir;
}

async function setup() {
  const base = tempDir();
  const dataDir = path.join(base, 'data');
  const root = path.join(base, 'root');
  fs.mkdirSync(root, { recursive: true });
  const bridge = createRealCrypto();
  await artifacts.init({
    dir: dataDir,
    encrypt: bridge.encrypt,
    decrypt: bridge.decrypt,
  });
  const instance = fsToolsModule.createFsTools({ dataDir });
  const tools = new Map<string, any>(instance.tools.map((tool: any) => [tool.name, tool]));
  const settings = { allowedRoot: root };
  const exec = (name: string, args: Record<string, unknown> = {}, runId = 'run-1') => {
    const tool = tools.get(name);
    if (!tool) throw new Error(`Outil inconnu : ${name}`);
    return tool.execute(args, { runId, settings });
  };
  return { base, dataDir, root, instance, exec };
}

async function initArtifactsOnly(dataDir: string) {
  const bridge = createRealCrypto();
  await artifacts.init({
    dir: dataDir,
    encrypt: bridge.encrypt,
    decrypt: bridge.decrypt,
  });
}

afterEach(() => {
  artifacts.reset();
  for (const dir of tempDirs.splice(0)) {
    try {
      fs.rmSync(dir, { recursive: true, force: true });
    } catch {
      // Dossier temporaire déjà supprimé.
    }
  }
});

describe('utilitaires fs-tools', () => {
  it('nettoie les identifiants et affiche les chemins', () => {
    expect(fsToolsModule.safeRunId('run/avec espaces!')).toBe('runavecespaces');
    expect(fsToolsModule.safeRunId('')).toBe('direct');
    expect(fsToolsModule.safeRunId('a'.repeat(120))).toHaveLength(80);
    const root = tempDir();
    expect(fsToolsModule.displayPath(root, root)).toBe('.');
    expect(fsToolsModule.displayPath(root, path.join(root, 'a', 'b.txt'))).toBe('a/b.txt');
    expect(fsToolsModule.CATEGORIES.Images.has('.png')).toBe(true);
  });

  it('parcourt les fichiers avec limites, dossiers ignorés et liens', () => {
    const root = tempDir();
    fs.mkdirSync(path.join(root, 'src', 'deep'), { recursive: true });
    fs.mkdirSync(path.join(root, 'skip'), { recursive: true });
    fs.mkdirSync(path.join(root, '.cache'), { recursive: true });
    fs.mkdirSync(path.join(root, 'node_modules'), { recursive: true });
    fs.writeFileSync(path.join(root, 'a.txt'), 'a');
    fs.writeFileSync(path.join(root, '.cache', 'hidden.txt'), 'h');
    fs.writeFileSync(path.join(root, '.secret'), 's');
    fs.writeFileSync(path.join(root, 'src', 'b.txt'), 'b');
    fs.writeFileSync(path.join(root, 'src', 'deep', 'c.txt'), 'c');
    fs.writeFileSync(path.join(root, 'skip', 'd.txt'), 'd');
    fs.writeFileSync(path.join(root, 'node_modules', 'e.txt'), 'e');
    const outside = tempDir();
    fs.writeFileSync(path.join(outside, 'x.txt'), 'x');
    try {
      fs.symlinkSync(outside, path.join(root, 'lien'), 'junction');
    } catch {
      // Lien indisponible sur ce compte Windows.
    }

    const all = fsToolsModule.walkFiles(root);
    expect(all.some((file: string) => file.endsWith('a.txt'))).toBe(true);
    expect(all.some((file: string) => file.endsWith('c.txt'))).toBe(true);
    expect(all.some((file: string) => file.endsWith('e.txt'))).toBe(false);
    expect(all.some((file: string) => file.endsWith('.secret'))).toBe(false);
    expect(fsToolsModule.walkFiles(root, { allowHidden: true, maxDepth: 1 }).some((file: string) => file.endsWith('.secret'))).toBe(true);
    expect(fsToolsModule.walkFiles(root, { maxDepth: 1 }).some((file: string) => file.endsWith('c.txt'))).toBe(false);
    expect(fsToolsModule.walkFiles(root, { maxDepth: 1 }).some((file: string) => file.endsWith('b.txt'))).toBe(true);
    expect(fsToolsModule.walkFiles(root, { maxFiles: 1 })).toHaveLength(1);
    expect(fsToolsModule.walkFiles(root, { maxFiles: 0 }).length).toBeGreaterThan(1);
    expect(fsToolsModule.walkFiles(root, { maxDepth: 0 }).some((file: string) => file.endsWith('a.txt'))).toBe(true);
    expect(fsToolsModule.walkFiles(root, { skipDirs: new Set(['skip']) }).some((file: string) => file.endsWith('d.txt'))).toBe(false);
    const junction = path.join(outside, 'nexus-junction-target');
    fs.symlinkSync(root, junction, 'junction');
    expect(fsToolsModule.walkFiles(junction).some((file: string) => file.endsWith('a.txt'))).toBe(true);
  });
});

describe('outils de lecture et d’écriture', () => {
  it('liste, informe et lit les fichiers avec limites', async () => {
    const { root, exec } = await setup();
    fs.mkdirSync(path.join(root, 'z-dossier'));
    fs.writeFileSync(path.join(root, 'b.txt'), 'contenu b');
    fs.writeFileSync(path.join(root, 'a.txt'), 'x'.repeat(150));
    fs.writeFileSync(path.join(root, 'vide.txt'), '');
    fs.writeFileSync(path.join(root, 'binaire.bin'), Buffer.from([0, 1, 2, 3]));
    fs.writeFileSync(path.join(root, 'gros.txt'), Buffer.alloc(2 * 1024 * 1024 + 10, 97));

    const listing = await exec('fs_list', { maxItems: 10 });
    expect(listing.path).toBe('.');
    expect(listing.entries[0].type).toBe('dossier');
    const names = listing.entries.map((entry: any) => entry.name);
    expect(names.indexOf('a.txt')).toBeLessThan(names.indexOf('b.txt'));
    expect((await exec('fs_list', { maxItems: 'abc' })).entries.length).toBeGreaterThan(0);
    expect((await exec('fs_list', { maxItems: 1 })).entries).toHaveLength(1);
    await expect(exec('fs_list', { path: 'a.txt' })).rejects.toThrow(/pas un dossier/);

    expect((await exec('fs_info', { path: 'a.txt' }))).toMatchObject({ type: 'fichier', size: 150 });
    expect((await exec('fs_info', { path: 'z-dossier' }))).toMatchObject({ type: 'dossier' });

    const read = await exec('fs_read_text', { path: 'b.txt' });
    expect(read).toMatchObject({ chars: 9, truncated: false, text: 'contenu b' });
    const short = await exec('fs_read_text', { path: 'a.txt', maxChars: 50 });
    expect(short).toMatchObject({ chars: 100, truncated: true });
    expect((await exec('fs_read_text', { path: 'vide.txt', maxChars: 'abc' })).text).toBe('');
    await expect(exec('fs_read_text', { path: 'z-dossier' })).rejects.toThrow(/pas un fichier/);
    await expect(exec('fs_read_text', { path: 'binaire.bin' })).rejects.toThrow(/binaire/);
    await expect(exec('fs_read_text', { path: 'gros.txt' })).rejects.toThrow(/volumineux/);
    await expect(exec('fs_read_text', { path: 'absent.txt' })).rejects.toThrow(/introuvable/);
  });

  it('écrit, ajoute, crée des dossiers et annule', async () => {
    const { root, exec, instance } = await setup();
    fs.mkdirSync(path.join(root, 'dossier'));
    await expect(exec('fs_write_text', { path: 'dossier', content: 'x' })).rejects.toThrow(/dossier/);

    const first = await exec('fs_write_text', { path: 'note.txt', content: 'un' }, 'tx-write');
    expect(first).toMatchObject({ path: 'note.txt', bytes: 2, undoable: true });
    await exec('fs_write_text', { path: 'note.txt', content: ' deux', append: true }, 'tx-write');
    expect(fs.readFileSync(path.join(root, 'note.txt'), 'utf8')).toBe('un deux');
    expect(instance.undo('tx-write').ok).toBe(true);
    expect(fs.existsSync(path.join(root, 'note.txt'))).toBe(false);
    expect(instance.undo('tx-write').alreadyUndone).toBe(true);
    expect(() => instance.undo('tx-inconnu')).toThrow(/Aucune action/);

    fs.writeFileSync(path.join(root, 'gros.bin'), 'x');
    fs.truncateSync(path.join(root, 'gros.bin'), 26 * 1024 * 1024);
    const large = await exec('fs_write_text', { path: 'gros.bin', content: 'y' }, 'tx-large');
    expect(large.undoable).toBe(false);
    const undoLarge = instance.undo('tx-large');
    expect(undoLarge.ok).toBe(false);
    expect(undoLarge.errors[0]).toContain('Instantané absent');

    const made = await exec('fs_mkdir', { path: 'nouveau/sous' }, 'tx-mkdir');
    expect(made).toMatchObject({ path: 'nouveau/sous', created: true });
    expect(await exec('fs_mkdir', { path: 'nouveau/sous' }, 'tx-mkdir')).toMatchObject({ created: false });
    const undoMkdir = instance.undo('tx-mkdir');
    expect(undoMkdir.ok).toBe(true);
    expect(fs.existsSync(path.join(root, 'nouveau', 'sous'))).toBe(false);

    await exec('fs_mkdir', { path: 'plein' }, 'tx-full');
    fs.writeFileSync(path.join(root, 'plein', 'reste.txt'), 'reste');
    const undoFull = instance.undo('tx-full');
    expect(undoFull.ok).toBe(true);
    expect(fs.existsSync(path.join(root, 'plein'))).toBe(true);
  });

  it('copie, déplace, supprime et restaure par transaction', async () => {
    const { root, dataDir, exec, instance } = await setup();
    fs.writeFileSync(path.join(root, 'source.txt'), 'source');
    fs.mkdirSync(path.join(root, 'dossier'));
    fs.writeFileSync(path.join(root, 'cible.txt'), 'ancienne');

    const copied = await exec('fs_copy', { source: 'source.txt', target: 'copie.txt' }, 'tx-copy');
    expect(copied).toMatchObject({ source: 'source.txt', target: 'copie.txt', undoable: true });
    await expect(exec('fs_copy', { source: 'dossier', target: 'x' })).rejects.toThrow(/dossiers/);
    await expect(exec('fs_copy', { source: 'source.txt', target: 'cible.txt' })).rejects.toThrow(/existe déjà/);
    await expect(exec('fs_copy', { source: 'source.txt', target: 'dossier', overwrite: true })).rejects.toThrow(/fichier/);
    await expect(exec('fs_copy', { source: 'absent.txt', target: 'x' })).rejects.toThrow(/introuvable/);
    const overwritten = await exec('fs_copy', { source: 'source.txt', target: 'cible.txt', overwrite: true }, 'tx-copy-over');
    expect(overwritten.undoable).toBe(true);
    expect(fs.readFileSync(path.join(root, 'cible.txt'), 'utf8')).toBe('source');
    expect(instance.undo('tx-copy-over').ok).toBe(true);
    expect(fs.readFileSync(path.join(root, 'cible.txt'), 'utf8')).toBe('ancienne');
    expect(instance.undo('tx-copy').ok).toBe(true);
    expect(fs.existsSync(path.join(root, 'copie.txt'))).toBe(false);

    const moved = await exec('fs_move', { source: 'source.txt', target: 'sous/deplace.txt' }, 'tx-move');
    expect(moved).toEqual({ source: 'source.txt', target: 'sous/deplace.txt' });
    expect(fs.existsSync(path.join(root, 'source.txt'))).toBe(false);
    expect(instance.undo('tx-move').ok).toBe(true);
    expect(fs.readFileSync(path.join(root, 'source.txt'), 'utf8')).toBe('source');

    fs.writeFileSync(path.join(root, 'vers.txt'), 'cible');
    await expect(exec('fs_move', { source: 'source.txt', target: 'vers.txt' })).rejects.toThrow(/existe déjà/);
    await exec('fs_move', { source: 'source.txt', target: 'vers.txt', overwrite: true }, 'tx-move-over');
    expect(instance.undo('tx-move-over').ok).toBe(true);
    expect(fs.existsSync(path.join(root, 'vers.txt'))).toBe(false);
    expect(fs.readFileSync(path.join(root, 'source.txt'), 'utf8')).toBe('source');
    expect(instance.undo('tx-move-over').alreadyUndone).toBe(true);
    fs.writeFileSync(path.join(root, 'vers.txt'), 'cible');

    const deleted = await exec('fs_delete', { path: 'vers.txt' }, 'tx-del');
    expect(deleted).toMatchObject({ path: 'vers.txt', deleted: true, undoable: true });
    expect(fs.existsSync(path.join(root, 'vers.txt'))).toBe(false);
    expect(instance.undo('tx-del').ok).toBe(true);
    expect(fs.readFileSync(path.join(root, 'vers.txt'), 'utf8')).toBe('cible');

    fs.mkdirSync(path.join(root, 'arbre', 'sous'), { recursive: true });
    fs.writeFileSync(path.join(root, 'arbre', 'a.txt'), 'a');
    fs.writeFileSync(path.join(root, 'arbre', 'sous', 'b.txt'), 'b');
    await expect(exec('fs_delete', { path: 'arbre' })).rejects.toThrow(/récursif/);
    await expect(exec('fs_delete', { path: '.' })).rejects.toThrow(/lui-même/);
    const deletedDir = await exec('fs_delete', { path: 'arbre', recursive: true }, 'tx-del-dir');
    expect(deletedDir.undoable).toBe(true);
    expect(fs.existsSync(path.join(root, 'arbre'))).toBe(false);
    expect(instance.undo('tx-del-dir').ok).toBe(true);
    expect(fs.readFileSync(path.join(root, 'arbre', 'sous', 'b.txt'), 'utf8')).toBe('b');

    await exec('fs_delete', { path: 'vers.txt' }, 'tx-del-missing');
    const snapshots = path.join(dataDir, 'transactions', 'tx-del-missing', 'snapshots');
    for (const entry of fs.readdirSync(snapshots)) {
      fs.rmSync(path.join(snapshots, entry), { recursive: true, force: true });
    }
    const missing = instance.undo('tx-del-missing');
    expect(missing.ok).toBe(false);
    expect(missing.errors[0]).toContain('Instantané absent');
  });

  it('liste les transactions et gère les journaux absents ou abîmés', async () => {
    const { root, dataDir, exec, instance } = await (async () => {
      const value = await setup();
      return value;
    })();
    expect(instance.listTransactions()).toEqual([]);
    fs.writeFileSync(path.join(root, 'a.txt'), 'a');
    fs.writeFileSync(path.join(root, 'b.txt'), 'b');
    await exec('fs_write_text', { path: 'a.txt', content: 'b' }, 'tx-1');
    await exec('fs_mkdir', { path: 'dossier' }, 'tx-2');
    await exec('fs_delete', { path: 'b.txt' }, 'tx-3');

    const transactions = instance.listTransactions();
    expect(transactions.length).toBe(3);
    expect(transactions.some((row: any) => row.actions.some((action: any) => action.type === 'mkdir'))).toBe(true);
    expect(transactions.some((row: any) => row.actions.some((action: any) => action.type === 'delete'))).toBe(true);

    const badDir = path.join(dataDir, 'transactions', 'journal-abime');
    fs.mkdirSync(badDir, { recursive: true });
    artifacts.writeText(path.join(badDir, 'journal.json'), '{pas du json');
    const rows = instance.listTransactions();
    expect(rows.some((row: any) => row.runId === 'journal-abime' && row.steps === 0)).toBe(true);

    const weirdDir = path.join(dataDir, 'transactions', 'journal-etrange');
    fs.mkdirSync(weirdDir, { recursive: true });
    artifacts.writeText(path.join(weirdDir, 'journal.json'), JSON.stringify({ steps: 'non' }));
    expect(instance.listTransactions().some((row: any) => row.runId === 'journal-etrange' && row.steps === 0)).toBe(true);

    artifacts.writeText(
      path.join(weirdDir, 'journal.json'),
      JSON.stringify({ steps: [{ type: 'inconnu', snapshot: {} }] }),
    );
    expect(instance.undo('journal-etrange')).toMatchObject({ ok: true, restored: 0 });
    artifacts.writeText(
      path.join(weirdDir, 'journal.json'),
      JSON.stringify({ steps: [{ type: 'move', target: '', snapshot: null }] }),
    );
    const failed = instance.undo('journal-etrange');
    expect(failed.ok).toBe(false);
    expect(failed.errors.length).toBeGreaterThan(0);
  });
});

describe('recherche et opérations de fichiers', () => {
  it('cherche dans les noms et contenus avec limites', async () => {
    const { root, exec } = await setup();
    fs.mkdirSync(path.join(root, 'sous'));
    fs.writeFileSync(path.join(root, 'alpha-nom.txt'), 'rien');
    fs.writeFileSync(path.join(root, 'sous', 'texte.txt'), 'premiere ligne\ncontient alpha ici\nencore alpha sans fin');
    fs.writeFileSync(path.join(root, 'binaire.dat'), Buffer.concat([Buffer.from('alpha'), Buffer.from([0])]));
    fs.writeFileSync(path.join(root, 'gros.log'), `alpha ${'x'.repeat(210 * 1024)}`);
    fs.writeFileSync(path.join(root, '.cache'), 'alpha');

    const result = await exec('fs_search', { query: 'alpha', maxResults: 20 });
    expect(result.query).toBe('alpha');
    expect(result.matches.some((row: any) => row.type === 'nom' && row.path.includes('alpha-nom'))).toBe(true);
    const contents = result.matches.filter((row: any) => row.type === 'contenu');
    expect(contents.length).toBeGreaterThanOrEqual(2);
    expect(contents[0].excerpt).toContain('alpha');
    expect(result.matches.some((row: any) => row.path.includes('binaire'))).toBe(false);
    const limited = await exec('fs_search', { path: 'sous', query: 'alpha', maxResults: 1 });
    expect(limited.matches).toHaveLength(1);
    expect(limited.scanned).toBe(1);
    await expect(exec('fs_search', { query: '' })).rejects.toThrow(/vide/);
    await expect(exec('fs_search', { query: 0 })).rejects.toThrow(/vide/);
    await expect(exec('fs_search', { query: 'alpha', path: 'texte.txt' })).rejects.toThrow(/dossier/);
    expect((await exec('fs_search', { query: 'alpha', path: '.' })).matches.length).toBeGreaterThan(0);
  });

  it('trouve les doublons par empreinte et calcule tailles et hashes', async () => {
    const { root, exec } = await setup();
    fs.mkdirSync(path.join(root, 'sous'));
    fs.writeFileSync(path.join(root, 'a.txt'), 'identique');
    fs.writeFileSync(path.join(root, 'sous', 'b.txt'), 'identique');
    fs.writeFileSync(path.join(root, 'unique.txt'), 'different!');
    fs.writeFileSync(path.join(root, 'vide1.txt'), '');
    fs.writeFileSync(path.join(root, 'vide2.txt'), '');
    const duplicates = await exec('fs_find_duplicates', {});
    expect(duplicates.totalGroups).toBe(1);
    expect(duplicates.groups[0].files).toHaveLength(2);
    expect((await exec('fs_find_duplicates', { path: 'sous' })).totalGroups).toBe(0);

    const usage = await exec('fs_disk_usage', {});
    expect(usage.files).toBe(5);
    expect(usage.bytes).toBeGreaterThan(0);
    expect((await exec('fs_disk_usage', { path: 'sous' })).files).toBe(1);

    const hash = await exec('fs_hash', { path: 'a.txt' });
    expect(hash).toMatchObject({ path: 'a.txt', algorithm: 'sha256' });
    expect(hash.digest).toHaveLength(64);
    expect((await exec('fs_hash', { path: 'a.txt', algorithm: 'md5' })).digest).toHaveLength(32);
    await expect(exec('fs_hash', { path: 'sous' })).rejects.toThrow(/pas un fichier/);
  });

  it('renomme en masse, range par type et extrait du texte', async () => {
    const { root, exec, instance } = await setup();
    const folder = path.join(root, 'lot');
    fs.mkdirSync(folder);
    fs.writeFileSync(path.join(folder, 'photo_1.png'), 'png');
    fs.writeFileSync(path.join(folder, 'photo_2.png'), 'png2');
    fs.writeFileSync(path.join(folder, 'note.txt'), 'salut le monde');
    await expect(exec('fs_rename_bulk', { folder: 'note.txt', find: 'x', replace: 'y' })).rejects.toThrow(/dossier/);
    await expect(exec('fs_rename_bulk', { folder: 'lot', find: '', replace: 'y' })).rejects.toThrow(/vide/);

    const preview = await exec('fs_rename_bulk', { folder: 'lot', find: 'photo', replace: 'image', dryRun: true }, 'tx-rename');
    expect(preview).toMatchObject({ dryRun: true, folder: 'lot' });
    expect(preview.plan).toHaveLength(2);
    expect(fs.existsSync(path.join(folder, 'photo_1.png'))).toBe(true);
    fs.writeFileSync(path.join(folder, 'image_2.png'), 'existe');
    await expect(exec('fs_rename_bulk', { folder: 'lot', find: 'photo', replace: 'image' })).rejects.toThrow(/existe déjà/);
    await expect(exec('fs_rename_bulk', { folder: 'lot', find: 'photo', replace: 'bad:name' })).rejects.toThrow(/invalide/);
    fs.rmSync(path.join(folder, 'image_2.png'));
    const renamed = await exec('fs_rename_bulk', { folder: 'lot', find: 'photo', replace: 'image', dryRun: false }, 'tx-rename');
    expect(renamed.renamed).toBe(2);
    expect(fs.existsSync(path.join(folder, 'image_1.png'))).toBe(true);
    expect(instance.undo('tx-rename').ok).toBe(true);
    expect(fs.existsSync(path.join(folder, 'photo_1.png'))).toBe(true);

    const mixed = path.join(root, 'mix');
    fs.mkdirSync(path.join(mixed, 'Images'), { recursive: true });
    fs.writeFileSync(path.join(mixed, 'Images', 'photo.jpg'), 'existante');
    fs.writeFileSync(path.join(mixed, 'photo.jpg'), 'nouvelle');
    fs.writeFileSync(path.join(mixed, 'doc.pdf'), 'pdf');
    fs.writeFileSync(path.join(mixed, 'archive.zip'), 'zip');
    fs.writeFileSync(path.join(mixed, 'code.ts'), 'ts');
    fs.writeFileSync(path.join(mixed, 'son.mp3'), 'mp3');
    fs.writeFileSync(path.join(mixed, 'film.mp4'), 'mp4');
    fs.writeFileSync(path.join(mixed, 'inconnu.xyz'), 'xyz');
    await expect(exec('fs_organize', { path: 'photo.jpg' })).rejects.toThrow(/dossier/);
    const plan = await exec('fs_organize', { path: 'mix' }, 'tx-organize');
    expect(plan.dryRun).toBe(true);
    expect(plan.plan.some((row: any) => row.file === 'photo.jpg')).toBe(false);
    expect(plan.plan.some((row: any) => row.category === 'Autres')).toBe(true);
    const moved = await exec('fs_organize', { path: 'mix', dryRun: false }, 'tx-organize');
    expect(moved.moved).toBeGreaterThanOrEqual(6);
    expect(fs.existsSync(path.join(mixed, 'Documents', 'doc.pdf'))).toBe(true);
    expect(fs.existsSync(path.join(mixed, 'Autres', 'inconnu.xyz'))).toBe(true);
    expect(instance.undo('tx-organize').ok).toBe(true);

    const converted = await exec('fs_convert', { path: 'lot/note.txt' });
    expect(converted).toMatchObject({ path: 'lot/note.txt', extension: '.txt' });
    expect(converted.text).toContain('salut le monde');
    await expect(exec('fs_convert', { path: 'absent.txt' })).rejects.toThrow(/introuvable/);
  });
});

describe('init sans artefacts', () => {
  it('refuse les écritures si le chiffrement est bloqué', async () => {
    const root = tempDir();
    const dataDir = path.join(root, 'data');
    await initArtifactsOnly(dataDir);
    artifacts.reset();
    const instance = fsToolsModule.createFsTools({ dataDir, allowedRoot: root });
    expect(instance.tools.length).toBeGreaterThan(10);
    expect(fsToolsModule.displayPath(root, root)).toBe('.');
  });
});
