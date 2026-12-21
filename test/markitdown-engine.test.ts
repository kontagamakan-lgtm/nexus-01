/* eslint-disable @typescript-eslint/no-explicit-any */
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { createRealCrypto } from './helpers/backend-fixtures';

const require = createRequire(import.meta.url);
const markitdown = require('../electron/markitdown.cjs') as any;
const extract = require('../electron/extract.cjs') as any;
const docIndex = require('../electron/doc-index.cjs') as any;
const artifacts = require('../electron/artifacts.cjs') as any;
const fsToolsModule = require('../electron/fs-tools.cjs') as any;

const fakeCliPath = path.resolve(__dirname, '..', 'scripts', 'fake-markitdown-cli.cjs');
const tempDirs: string[] = [];
const savedEnv: Record<string, string | undefined> = {};

function tempDir(prefix = 'nexus-markitdown-engine-'): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
  tempDirs.push(dir);
  return dir;
}

function setEnv(key: string, value: string | undefined) {
  if (!(key in savedEnv)) savedEnv[key] = process.env[key];
  if (value === undefined) delete process.env[key];
  else process.env[key] = value;
}

async function initArtifacts(dir: string) {
  const bridge = createRealCrypto();
  await artifacts.init({ dir, encrypt: bridge.encrypt, decrypt: bridge.decrypt });
}

beforeEach(() => {
  markitdown.resetCache();
});

afterEach(() => {
  for (const [key, value] of Object.entries(savedEnv)) {
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
  for (const key of Object.keys(savedEnv)) delete savedEnv[key];
  markitdown.resetCache();
  artifacts.reset();
  docIndex.closeAll();
  for (const dir of tempDirs.splice(0)) {
    try {
      fs.rmSync(dir, { recursive: true, force: true });
    } catch {
      // Dossier déjà supprimé.
    }
  }
});

describe('adaptateur MarkItDown local optionnel', () => {
  it('résout la CLI, le script Python et refuse les fichiers .cmd', () => {
    const env = { ...process.env, NEXUS_MARKITDOWN_BIN: fakeCliPath };
    const nodeEngine = markitdown.resolveEngine({ env });
    expect(nodeEngine).toMatchObject({ kind: 'cli', command: process.execPath });
    expect(nodeEngine.args[0]).toBe(fakeCliPath);

    const pythonEngine = markitdown.resolveEngine({
      env: { ...process.env, NEXUS_MARKITDOWN_PYTHON: 'C:/Python314/python.exe' },
    });
    expect(pythonEngine).toMatchObject({ kind: 'python', command: 'C:/Python314/python.exe' });
    expect(pythonEngine.args[0]).toMatch(/tools[\\/]markitdown-engine[\\/]markitdown_engine\.py$/);

    expect(markitdown.resolveEngine({ env: { ...process.env, NEXUS_MARKITDOWN_BIN: 'C:/outils/markitdown.cmd' } })).toBeNull();
    expect(markitdown.resolveEngine({ disabled: true, env })).toBeNull();
    expect(markitdown.MARKITDOWN_EXTENSIONS.has('.pptx')).toBe(true);
    expect(markitdown.MARKITDOWN_EXTENSIONS.has('.msg')).toBe(true);
    expect(markitdown.MARKITDOWN_EXTENSIONS.has('.mp3')).toBe(false);
  });

  it('convertit les formats MarkItDown avec plugins désactivés et chemin contrôlé', async () => {
    const root = tempDir();
    const outside = tempDir();
    const slides = path.join(root, 'presentation.pptx');
    const mail = path.join(root, 'message.msg');
    const ebook = path.join(root, 'livre.epub');
    const secret = path.join(outside, 'secret.pdf');
    fs.writeFileSync(slides, 'Diapositive PowerPoint');
    fs.writeFileSync(mail, 'Courriel Outlook');
    fs.writeFileSync(ebook, 'Chapitre EPUB');
    fs.writeFileSync(secret, 'Secret hors dossier');
    const env = { ...process.env, NEXUS_MARKITDOWN_BIN: fakeCliPath };

    const pptx = await markitdown.convertFile(slides, { allowedRoot: root, maxChars: 5000, env });
    expect(pptx.text).toContain('# presentation.pptx');
    expect(pptx.text).toContain('Diapositive PowerPoint');
    expect(pptx.text).toContain('plugins=false');
    expect(pptx.truncated).toBe(false);

    const msg = await markitdown.convertFile(mail, { allowedRoot: root, maxChars: 5000, env });
    expect(msg.text).toContain('Courriel Outlook');
    const epub = await markitdown.convertFile(ebook, { allowedRoot: root, maxChars: 5000, env });
    expect(epub.text).toContain('Chapitre EPUB');

    await expect(markitdown.convertFile(secret, { allowedRoot: root, env })).rejects.toThrow(/dossier autorisé/);
    const unsupported = path.join(root, 'son.mp3');
    fs.writeFileSync(unsupported, 'audio');
    await expect(markitdown.convertFile(unsupported, { allowedRoot: root, env })).rejects.toThrow(/Format non pris en charge/);
    await expect(markitdown.convertFile(slides, { allowedRoot: root, env: {} })).resolves.toBeNull();
  });

  it('borne la durée et la sortie, puis garde le repli intégré', async () => {
    const root = tempDir();
    const slides = path.join(root, 'long.pptx');
    fs.writeFileSync(slides, 'Long contenu');
    const env = { ...process.env, NEXUS_MARKITDOWN_BIN: fakeCliPath, FAKE_MARKITDOWN_SLEEP_MS: '900' };

    await expect(
      markitdown.convertFile(slides, { allowedRoot: root, env, timeoutMs: 500 }),
    ).rejects.toThrow(/trop longue/);

    const bigEnv = { ...process.env, NEXUS_MARKITDOWN_BIN: fakeCliPath, FAKE_MARKITDOWN_BIG: '1' };
    const capped = await markitdown.convertFile(slides, { allowedRoot: root, env: bigEnv, maxChars: 1000 });
    expect(capped.text.length).toBeLessThanOrEqual(1000);
    expect(capped.truncated).toBe(true);

    const failedEnv = { ...process.env, NEXUS_MARKITDOWN_BIN: fakeCliPath, FAKE_MARKITDOWN_FAIL: '1' };
    const pdf = path.join(root, 'scan.pdf');
    fs.writeFileSync(pdf, '%PDF-1.4\n1 0 obj\n<<>>\nstream\nBT (Rapport PDF secours) Tj ET\nendstream\nendobj\n%%EOF');
    const fallbackPdf = await extract.extractTextAsync(pdf, { allowedRoot: root, env: failedEnv });
    expect(fallbackPdf.text).toContain('Rapport PDF secours');

    const textFile = path.join(root, 'note.txt');
    fs.writeFileSync(textFile, 'Texte intégré');
    const fallbackTxt = await extract.extractTextAsync(textFile, { allowedRoot: root, env: failedEnv });
    expect(fallbackTxt.text).toContain('Texte intégré');
    await expect(extract.extractTextAsync(slides, { allowedRoot: root, env: failedEnv })).rejects.toThrow(/MarkItDown impossible/);
  });

  it('branche MarkItDown dans fs_convert et l’index documentaire sans changer les outils', async () => {
    const base = tempDir();
    const root = path.join(base, 'root');
    const dataDir = path.join(base, 'data');
    fs.mkdirSync(root, { recursive: true });
    await initArtifacts(dataDir);
    setEnv('NEXUS_MARKITDOWN_BIN', fakeCliPath);
    setEnv('NEXUS_MARKITDOWN_PYTHON', undefined);
    setEnv('NEXUS_MARKITDOWN_ENGINE', undefined);
    markitdown.resetCache();

    fs.writeFileSync(path.join(root, 'slides.pptx'), 'Présentation MarkItDownUnique');
    fs.writeFileSync(path.join(root, 'courriel.msg'), 'Message MarkItDownCourriel');
    fs.writeFileSync(path.join(root, 'note.txt'), 'Note locale');

    const settings = { allowedRoot: root };
    const instance = fsToolsModule.createFsTools({ dataDir });
    const tools = new Map<string, any>(instance.tools.map((tool: any) => [tool.name, tool]));
    const exec = (name: string, args: Record<string, unknown> = {}) =>
      tools.get(name).execute(args, { runId: 'run-md', settings });

    expect(tools.size).toBeGreaterThan(10);
    const converted = await exec('fs_convert', { path: 'slides.pptx' });
    expect(converted).toMatchObject({ path: 'slides.pptx', extension: '.pptx' });
    expect(converted.text).toContain('Présentation MarkItDownUnique');

    const built = await docIndex.build(dataDir, settings, '.');
    expect(built.files).toBe(3);
    expect(built.skipped).toBe(0);
    const found = await docIndex.search(dataDir, 'MarkItDownUnique', { limit: 5 });
    expect(found.some((row: any) => row.path.includes('slides.pptx'))).toBe(true);
    const mail = await docIndex.search(dataDir, 'MarkItDownCourriel', { limit: 5 });
    expect(mail.some((row: any) => row.path.includes('courriel.msg'))).toBe(true);

    await expect(exec('fs_convert', { path: '../hors.pdf' })).rejects.toThrow(/dossier|chemin/);
  });
});
