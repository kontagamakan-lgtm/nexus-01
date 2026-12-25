import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { describe, expect, it } from 'vitest';
import { createRealCrypto } from './helpers/backend-fixtures';

const require = createRequire(import.meta.url);

type Engine = { kind: string; command: string; args: string[]; nodeScript?: boolean };
type RealEngine = { env: NodeJS.ProcessEnv; kind: 'python' | 'cli'; version: string };
type Converted = { text: string; chars: number; truncated: boolean; engine: string };

const markitdown = require('../electron/markitdown.cjs') as {
  convertFile: (
    filePath: string,
    options?: { allowedRoot?: string; maxChars?: number; env?: NodeJS.ProcessEnv; timeoutMs?: number },
  ) => Promise<Converted | null>;
  resolveEngine: (options?: { env?: NodeJS.ProcessEnv; disabled?: boolean }) => Engine | null;
  resetCache: () => void;
};
const extract = require('../electron/extract.cjs') as {
  extractTextAsync: (
    filePath: string,
    options?: { allowedRoot?: string; maxChars?: number; env?: NodeJS.ProcessEnv; timeoutMs?: number },
  ) => Promise<{ path: string; extension: string; text: string; chars: number; truncated: boolean }>;
};
const docIndex = require('../electron/doc-index.cjs') as {
  build: (
    dataDir: string,
    settings: { allowedRoot: string },
    inputRoot?: string,
  ) => Promise<{ root: string; files: number; chunks: number; skipped: number; updatedAt: string }>;
  search: (
    dataDir: string,
    query: string,
    options?: { limit?: number },
  ) => Promise<Array<{ path: string; title: string; chunk: number; score: number; snippet: string }>>;
  closeAll: () => void;
};
const artifacts = require('../electron/artifacts.cjs') as {
  init: (options: {
    dir: string;
    encrypt: (value: string) => Promise<string>;
    decrypt: (value: string) => Promise<string>;
  }) => Promise<{ ok: boolean }>;
  reset: () => void;
};

const fixturesDir = path.resolve(__dirname, 'fixtures', 'markitdown');

function probeCli(env: NodeJS.ProcessEnv): RealEngine | null {
  markitdown.resetCache();
  const engine = markitdown.resolveEngine({ env });
  if (!engine || engine.kind !== 'cli') return null;
  const probe = spawnSync(engine.command, [...engine.args, path.join(fixturesDir, 'rapport-ventes.xls')], {
    encoding: 'utf8',
    timeout: 20000,
    windowsHide: true,
    env: { ...env, MARKITDOWN_ENABLE_PLUGINS: 'false' },
  });
  if (probe.error || probe.status !== 0) return null;
  if (!String(probe.stdout || '').includes('Formation MarkItDownXls')) return null;
  return { env, kind: 'cli', version: 'cli' };
}

/** 1. CLI explicite par NEXUS_MARKITDOWN_BIN. */
function probeCliBin(): RealEngine | null {
  if (!String(process.env.NEXUS_MARKITDOWN_BIN || '').trim()) return null;
  const env: NodeJS.ProcessEnv = { ...process.env };
  delete env.NEXUS_MARKITDOWN_PYTHON;
  delete env.NEXUS_MARKITDOWN_ENGINE;
  return probeCli(env);
}

/** 2. Adaptateur Python, seulement si NEXUS_MARKITDOWN_PYTHON ou NEXUS_MARKITDOWN_ENGINE est configuré. */
function probePython(): RealEngine | null {
  const explicit = String(process.env.NEXUS_MARKITDOWN_PYTHON || '').trim()
    || String(process.env.NEXUS_MARKITDOWN_ENGINE || '').trim();
  if (!explicit) return null;
  const env: NodeJS.ProcessEnv = { ...process.env };
  delete env.NEXUS_MARKITDOWN_BIN;
  markitdown.resetCache();
  const engine = markitdown.resolveEngine({ env });
  if (!engine || engine.kind !== 'python') return null;
  const probe = spawnSync(engine.command, [...engine.args, path.join(fixturesDir, 'rapport-ventes.xls')], {
    encoding: 'utf8',
    timeout: 20000,
    windowsHide: true,
    env: { ...env, MARKITDOWN_ENABLE_PLUGINS: 'false' },
  });
  if (probe.error || probe.status !== 0) return null;
  if (!String(probe.stdout || '').includes('Formation MarkItDownXls')) return null;
  return { env, kind: 'python', version: 'python' };
}

/** 3. CLI markitdown trouvée sur le PATH. */
function probeCliPath(): RealEngine | null {
  const env: NodeJS.ProcessEnv = { ...process.env };
  delete env.NEXUS_MARKITDOWN_BIN;
  delete env.NEXUS_MARKITDOWN_PYTHON;
  delete env.NEXUS_MARKITDOWN_ENGINE;
  return probeCli(env);
}

function detectRealMarkItDown(): RealEngine | null {
  const cliBin = probeCliBin();
  if (cliBin) return cliBin;
  const python = probePython();
  if (python) return python;
  return probeCliPath();
}

const real = detectRealMarkItDown();
const optional = real ? describe : describe.skip;

optional(`MarkItDown réel optionnel (${real?.kind})`, () => {
  it('convertit un vrai fichier XLS avec l’adaptateur et le repli partagé', async () => {
    const file = 'rapport-ventes.xls';
    expect(fs.existsSync(path.join(fixturesDir, file))).toBe(true);
    const converted = await markitdown.convertFile(file, {
      allowedRoot: fixturesDir,
      maxChars: 50000,
      timeoutMs: 30000,
      env: real?.env,
    });
    expect(converted).not.toBeNull();
    expect(converted?.engine).toBe(real?.kind);
    expect(converted?.truncated).toBe(false);
    expect(converted?.text).toContain('## Ventes');
    expect(converted?.text).toContain('| Poste | Montant |');
    expect(converted?.text).toContain('| Formation MarkItDownXls | 480 |');
    expect(converted?.text).toContain('Prévision');
    expect(converted?.text).toContain('| Total | 2050 |');

    const extracted = await extract.extractTextAsync(file, {
      allowedRoot: fixturesDir,
      maxChars: 50000,
      timeoutMs: 30000,
      env: real?.env,
    });
    expect(extracted.extension).toBe('.xls');
    expect(extracted.text).toBe(converted?.text);
  }, 30000);

  it('convertit un vrai fichier Outlook MSG avec l’adaptateur et le repli partagé', async () => {
    const file = 'courriel-outlook.msg';
    expect(fs.existsSync(path.join(fixturesDir, file))).toBe(true);
    const converted = await markitdown.convertFile(file, {
      allowedRoot: fixturesDir,
      maxChars: 50000,
      timeoutMs: 30000,
      env: real?.env,
    });
    expect(converted).not.toBeNull();
    expect(converted?.engine).toBe(real?.kind);
    expect(converted?.truncated).toBe(false);
    expect(converted?.text).toContain('# Email Message');
    expect(converted?.text).toContain('**From:** alice@example.test');
    expect(converted?.text).toContain('**To:** Bob Durand');
    expect(converted?.text).toContain('**Subject:** Rapport trimestriel MarkItDownMsg');
    expect(converted?.text).toContain('Voici le compte rendu Outlook MarkItDownMsg.');
    expect(converted?.text).toContain('Cordialement,\nAlice');

    const extracted = await extract.extractTextAsync(file, {
      allowedRoot: fixturesDir,
      maxChars: 50000,
      timeoutMs: 30000,
      env: real?.env,
    });
    expect(extracted.extension).toBe('.msg');
    expect(extracted.text).toBe(converted?.text);
  }, 30000);

  it('construit et interroge l’index documentaire avec les vrais fichiers XLS et MSG', async () => {
    const base = fs.mkdtempSync(path.join(os.tmpdir(), 'nexus-markitdown-real-index-'));
    const root = path.join(base, 'root');
    const dataDir = path.join(base, 'data');
    fs.mkdirSync(root, { recursive: true });
    fs.mkdirSync(dataDir, { recursive: true });
    const managed = ['NEXUS_MARKITDOWN_PYTHON', 'NEXUS_MARKITDOWN_BIN', 'NEXUS_MARKITDOWN_ENGINE'] as const;
    const saved = new Map<string, string | undefined>();
    for (const key of managed) saved.set(key, process.env[key]);
    try {
      for (const file of ['rapport-ventes.xls', 'courriel-outlook.msg']) {
        fs.copyFileSync(path.join(fixturesDir, file), path.join(root, file));
      }
      for (const key of managed) {
        const value = real?.env[key];
        if (value === undefined) delete process.env[key];
        else process.env[key] = value;
      }
      markitdown.resetCache();
      const bridge = createRealCrypto();
      const state = await artifacts.init({ dir: dataDir, encrypt: bridge.encrypt, decrypt: bridge.decrypt });
      expect(state.ok).toBe(true);

      const built = await docIndex.build(dataDir, { allowedRoot: root }, '.');
      expect(built.files).toBe(2);
      expect(built.skipped).toBe(0);
      expect(built.chunks).toBeGreaterThanOrEqual(2);

      const xls = await docIndex.search(dataDir, 'MarkItDownXls', { limit: 5 });
      expect(xls.length).toBeGreaterThan(0);
      expect(xls.some((row) => path.basename(row.path) === 'rapport-ventes.xls')).toBe(true);
      expect(xls.some((row) => row.snippet.includes('MarkItDownXls'))).toBe(true);

      const msg = await docIndex.search(dataDir, 'MarkItDownMsg', { limit: 5 });
      expect(msg.length).toBeGreaterThan(0);
      expect(msg.some((row) => path.basename(row.path) === 'courriel-outlook.msg')).toBe(true);
      expect(msg.some((row) => row.snippet.includes('MarkItDownMsg'))).toBe(true);
    } finally {
      docIndex.closeAll();
      artifacts.reset();
      for (const key of managed) {
        const value = saved.get(key);
        if (value === undefined) delete process.env[key];
        else process.env[key] = value;
      }
      markitdown.resetCache();
      try {
        fs.rmSync(base, { recursive: true, force: true });
      } catch {
        // Nettoyage au mieux sous Windows.
      }
    }
  }, 60000);
});
