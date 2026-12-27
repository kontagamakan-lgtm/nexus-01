import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn, type ChildProcess } from 'node:child_process';
import { createRequire } from 'node:module';
import { describe, expect, it, vi } from 'vitest';

const require = createRequire(import.meta.url);

const memory = require('../electron/memory.cjs') as {
  ensureVault: (input?: string, base?: string, options?: { timeoutMs?: number }) => Promise<string>;
  prepareBrain: (
    input: string,
    base?: string,
    limitMb?: number,
    options?: { freeBytes?: number },
  ) => Promise<{
    vault: string;
    limitMb: number;
    usedBytes: number;
    freeBytes: number | null;
  }>;
  status: (
    settings: Record<string, unknown>,
    base?: string,
  ) => Promise<{
    installed: boolean;
    enabled: boolean;
    vault: string;
    notes: number;
    defaultVault: string;
    usedBytes: number;
    limitMb: number;
    limitBytes: number;
    full: boolean;
  }>;
  recall: (
    settings: Record<string, unknown>,
    query: string,
    options?: { limit?: number; maxChars?: number; timeoutMs?: number },
  ) => Promise<string>;
  rememberTask: (settings: Record<string, unknown>, task: Record<string, unknown>) => Promise<void>;
  rememberChat: (
    settings: Record<string, unknown>,
    user: Record<string, unknown>,
    agent: Record<string, unknown>,
  ) => Promise<void>;
  setWriteErrorListener: (
    listener: ((error: { scope: string; message: string; at: string }) => void) | null,
  ) => void;
  installObsidian: (options?: {
    spawn?: (command: string, args: string[], options?: Record<string, unknown>) => ChildProcess;
    findObsidian?: () => boolean;
    timeoutMs?: number;
  }) => Promise<{
    ok: boolean;
    installed: boolean;
    alreadyInstalled?: boolean;
    error: string;
    code?: number;
    output?: string;
  }>;
  shouldOfferMemory: (settings?: Record<string, unknown>) => boolean;
};

function tempDir(): string {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'nexus-memory-'));
}

const task = (overrides: Record<string, unknown> = {}) => ({
  id: 'abcdef12-3456-7890',
  prompt: 'Compare deux moteurs de recherche locale',
  category: 'analyse',
  status: 'completed',
  best_model: 'Alpha',
  consensus_response: 'La réponse retenue.',
  scores: [
    { name: 'Alpha', output: 'La réponse retenue.' },
    { name: 'Beta', output: 'Une autre réponse.' },
  ],
  created_at: '2026-12-14T10:30:00.000Z',
  ...overrides,
});

describe('mémoire Obsidian', () => {
  it('crée le vault, les dossiers et l’index', async () => {
    const dir = tempDir();
    const vault = await memory.ensureVault(path.join(dir, 'OmniAgent_Brain'));
    expect(fs.existsSync(path.join(vault, '00_CORTEX_INDEX.md'))).toBe(true);
    expect(fs.existsSync(path.join(vault, '40_Taches'))).toBe(true);
    expect(fs.existsSync(path.join(vault, '50_Conversations'))).toBe(true);
  });

  it('prépare le cerveau, vérifie le disque et expose l’espace utilisé', async () => {
    const dir = tempDir();
    const vault = path.join(dir, 'cerveau');
    const prepared = await memory.prepareBrain(vault, dir, 500, {
      freeBytes: 2 * 1024 * 1024 * 1024,
    });
    expect(prepared.vault).toBe(vault);
    expect(prepared.limitMb).toBe(500);
    expect(prepared.usedBytes).toBeGreaterThan(0);
    expect(fs.existsSync(path.join(vault, '00_CORTEX_INDEX.md'))).toBe(true);
    expect(fs.existsSync(path.join(vault, '40_Taches'))).toBe(true);
    expect(fs.existsSync(path.join(vault, '50_Conversations'))).toBe(true);

    const status = await memory.status({
      obsidianEnabled: true,
      obsidianVault: vault,
      brainLimitMb: 500,
      obsidianPrompted: true,
    });
    expect(status.limitMb).toBe(500);
    expect(status.limitBytes).toBe(500 * 1024 * 1024);
    expect(status.usedBytes).toBe(prepared.usedBytes);
    expect(status.full).toBe(false);
  });

  it('refuse un cerveau plus grand que l’espace libre du disque', async () => {
    const dir = tempDir();
    const vault = path.join(dir, 'cerveau');
    await expect(
      memory.prepareBrain(vault, dir, 500, { freeBytes: 100 * 1024 * 1024 }),
    ).rejects.toThrow(/Espace disque insuffisant/);
    expect(fs.existsSync(vault)).toBe(false);
  });

  it('n’écrit pas de note quand le cerveau est plein, puis reprend après agrandissement', async () => {
    const vault = await memory.ensureVault(path.join(tempDir(), 'vault'));
    const settings = { obsidianEnabled: true, obsidianVault: vault, brainLimitMb: 10 };
    fs.writeFileSync(
      path.join(vault, 'remplissage.bin'),
      Buffer.alloc(10 * 1024 * 1024 - 50),
    );
    const errors: { scope: string; message: string; at: string }[] = [];
    memory.setWriteErrorListener((error) => errors.push(error));
    try {
      await memory.rememberTask(settings, task({ id: 'cerveau-plein-1' }));
      expect(fs.readdirSync(path.join(vault, '40_Taches'))).toHaveLength(0);
      expect(errors.at(-1)?.scope).toBe('brain-full');
      expect(errors.at(-1)?.message).toMatch(/limite/i);

      await memory.rememberTask({ ...settings, brainLimitMb: 20 }, task({ id: 'cerveau-plein-2' }));
      expect(fs.readdirSync(path.join(vault, '40_Taches'))).toHaveLength(1);
    } finally {
      memory.setWriteErrorListener(null);
    }
  });

  it('écrit une note de tâche reliée à l’index, une seule fois', async () => {
    const vault = await memory.ensureVault(path.join(tempDir(), 'vault'));
    const settings = { obsidianEnabled: true, obsidianVault: vault };
    await memory.rememberTask(settings, task());
    await memory.rememberTask(settings, task());

    const files = fs.readdirSync(path.join(vault, '40_Taches'));
    expect(files).toHaveLength(1);
    const note = fs.readFileSync(path.join(vault, '40_Taches', files[0]), 'utf8');
    expect(note).toContain('Compare deux moteurs de recherche locale');
    expect(note).toContain('[[00_CORTEX_INDEX]]');
    expect(note).toContain('#nexus');
    expect(note).toContain('modele: "Alpha"');

    const index = fs.readFileSync(path.join(vault, '00_CORTEX_INDEX.md'), 'utf8');
    expect(index.match(new RegExp(files[0].replace(/\.md$/, ''), 'g'))).toHaveLength(1);
  });

  it('garde le texte partiel d’une tâche arrêtée', async () => {
    const vault = await memory.ensureVault(path.join(tempDir(), 'vault'));
    await memory.rememberTask(
      { obsidianEnabled: true, obsidianVault: vault },
      task({
        consensus_response: '',
        status: 'stopped',
        best_model: '',
        scores: [{ name: 'Alpha', output: 'Début de réponse' }],
      }),
    );
    const [file] = fs.readdirSync(path.join(vault, '40_Taches'));
    const note = fs.readFileSync(path.join(vault, '40_Taches', file), 'utf8');
    expect(note).toContain('Début de réponse');
    expect(note).toContain('statut: "stopped"');
  });

  it('écrit un échange de chat et le compte', async () => {
    const vault = await memory.ensureVault(path.join(tempDir(), 'vault'));
    const settings = { obsidianEnabled: true, obsidianVault: vault };
    await memory.rememberChat(
      settings,
      { id: 'user01-aaaa', content: 'Bonjour', created_at: '2026-12-14T11:00:00.000Z' },
      { id: 'agent01-bbbb', author: 'NEXUS-01', content: 'Bonjour, comment aider ?' },
    );
    const index = fs.readFileSync(path.join(vault, '00_CORTEX_INDEX.md'), 'utf8');
    expect(index).toContain('## Conversations');
    expect((await memory.status(settings)).notes).toBe(1);
  });

  it('relit les notes pertinentes comme contexte borné', async () => {
    const vault = await memory.ensureVault(path.join(tempDir(), 'vault'));
    const settings = { obsidianEnabled: true, obsidianVault: vault };
    await memory.rememberTask(
      settings,
      task({
        id: 'memoire-1',
        prompt: 'Quel est le code secret ?',
        consensus_response: 'Le code secret est azur-42.',
        created_at: '2026-12-14T09:00:00.000Z',
      }),
    );
    await memory.rememberChat(
      settings,
      {
        id: 'chat-old',
        content: 'Parle-moi des moteurs.',
        created_at: '2026-12-13T09:00:00.000Z',
      },
      { id: 'agent-old', author: 'NEXUS-01', content: 'Un index inversé suffit.' },
    );

    const context = await memory.recall(settings, 'Quel est le code secret ?', { limit: 1 });
    expect(context).toContain('azur-42');
    expect(context).not.toContain('index inversé');

    const bounded = await memory.recall(settings, 'code secret', { maxChars: 600 });
    expect(bounded.length).toBeLessThanOrEqual(600);
    expect(bounded).toContain('azur-42');
    expect(await memory.recall(settings, 'inversé')).not.toContain('suffit');
    expect(await memory.recall({ ...settings, obsidianEnabled: false }, 'code secret')).toBe('');
  });

  it('n’écrit rien quand la mémoire est désactivée', async () => {
    const vault = await memory.ensureVault(path.join(tempDir(), 'vault'));
    await memory.rememberTask({ obsidianEnabled: false, obsidianVault: vault }, task());
    expect(fs.readdirSync(path.join(vault, '40_Taches'))).toHaveLength(0);
  });

  it('signale une note impossible à écrire', async () => {
    const vault = await memory.ensureVault(path.join(tempDir(), 'vault'));
    const errors: { scope: string; message: string; at: string }[] = [];
    memory.setWriteErrorListener((error) => errors.push(error));
    const tasksFolder = path.join(vault, '40_Taches');
    // Un vrai fichier à la place du dossier des tâches empêche l’écriture réelle de la note.
    fs.rmSync(tasksFolder, { recursive: true, force: true });
    fs.writeFileSync(tasksFolder, 'pas un dossier');
    try {
      await memory.rememberTask({ obsidianEnabled: true, obsidianVault: vault }, task());
      expect(errors).toHaveLength(1);
      expect(errors[0].scope).toBe('note');
      expect(errors[0].message).toMatch(/note/i);
      expect(errors[0].message).toMatch(/EEXIST|existe/i);
    } finally {
      fs.rmSync(tasksFolder, { recursive: true, force: true });
      memory.setWriteErrorListener(null);
      await memory.ensureVault(vault);
    }
  });

  it('refuse la racine d’un disque comme vault', async () => {
    await expect(memory.ensureVault('C:\\')).rejects.toThrow(/racine/);
  });

  it('ne bloque pas quand le dossier du vault est inaccessible', async () => {
    const dir = tempDir();
    const file = path.join(dir, 'pas-un-dossier');
    fs.writeFileSync(file, 'x');
    await expect(memory.ensureVault(file)).rejects.toThrow(/dossier/);

    const settings = { obsidianEnabled: true, obsidianVault: file };
    expect((await memory.status(settings)).notes).toBe(0);
    expect(await memory.recall(settings, 'code')).toBe('');
  });

  it('borne la lecture d’un vault lent', { timeout: 20000 }, async () => {
    const root = tempDir();
    const vault = await memory.ensureVault(path.join(root, 'vault'));
    fs.writeFileSync(path.join(vault, '40_Taches', 'note.md'), '# Note\n\nLe code secret est azur-42.');
    // Un délai contrôlé sur les lectures du vault dépasse le délai de 50 ms.
    const statRoot = root.toLowerCase();
    const originalStat = fs.promises.stat;
    const slowStat = async (target: fs.PathLike, ...rest: unknown[]): Promise<fs.Stats> => {
      if (String(target).toLowerCase().startsWith(statRoot)) {
        await new Promise<void>((resolve) => setTimeout(resolve, 200));
      }
      return (originalStat as unknown as (...args: unknown[]) => Promise<fs.Stats>)(target, ...rest);
    };
    const statSpy = vi
      .spyOn(fs.promises, 'stat')
      .mockImplementation(slowStat as unknown as typeof fs.promises.stat);
    try {
      const settings = { obsidianEnabled: true, obsidianVault: vault };
      const started = Date.now();
      expect(await memory.recall(settings, 'code', { timeoutMs: 50 })).toBe('');
      expect(Date.now() - started).toBeLessThan(1000);

      // Le disjoncteur évite une nouvelle attente pendant une minute.
      const after = Date.now();
      expect(await memory.recall(settings, 'code', { timeoutMs: 5000 })).toBe('');
      expect(Date.now() - after).toBeLessThan(500);
    } finally {
      statSpy.mockRestore();
      await memory.ensureVault(vault);
      fs.rmSync(root, { recursive: true, force: true });
    }
  });

  it('réutilise Obsidian déjà installé sans lancer winget', async () => {
    let spawned = false;
    const result = await memory.installObsidian({
      findObsidian: () => true,
      spawn: () => {
        spawned = true;
        throw new Error('winget ne doit pas être lancé');
      },
    });
    expect(spawned).toBe(false);
    expect(result.ok).toBe(true);
    expect(result.installed).toBe(true);
    expect(result.alreadyInstalled).toBe(true);
    expect(result.error).toBe('');
  });

  it('signale winget absent sans bloquer', async () => {
    const holder: { child: ChildProcess | null } = { child: null };
    const result = await memory.installObsidian({
      findObsidian: () => false,
      spawn: (_command, args, options) => {
        // Vrai processus tenté sur une commande absente : Node émet réellement ENOENT.
        holder.child = spawn('nexus-winget-absent-12345', args, options as never);
        return holder.child;
      },
    });
    expect(result.ok).toBe(false);
    expect(result.installed).toBe(false);
    expect(result.error).toMatch(/introuvable/);
    expect(holder.child?.pid).toBeUndefined();
  });

  it('signale une installation refusée et ne repropose pas', async () => {
    const result = await memory.installObsidian({
      findObsidian: () => false,
      spawn: () =>
        spawn(
          process.execPath,
          ['-e', 'process.stderr.write("refus winget"); process.exit(1);'],
          { windowsHide: true },
        ),
    });
    expect(result.ok).toBe(false);
    expect(result.code).toBe(1);
    expect(result.error).toMatch(/n’a pas pu installer/);
    expect(memory.shouldOfferMemory({ onboardingDone: true })).toBe(true);
    expect(memory.shouldOfferMemory({ onboardingDone: true, obsidianPrompted: true })).toBe(false);
  });

  it('arrête une installation sans réponse', async () => {
    const holder: { child: ChildProcess | null; exited: boolean } = { child: null, exited: false };
    const started = Date.now();
    const result = await memory.installObsidian({
      findObsidian: () => false,
      spawn: () => {
        holder.child = spawn(process.execPath, ['-e', 'setInterval(() => {}, 1000);'], {
          windowsHide: true,
        });
        holder.child.once('exit', () => {
          holder.exited = true;
        });
        return holder.child;
      },
      timeoutMs: 100,
    });
    expect(result.ok).toBe(false);
    expect(result.error).toMatch(/Délai/);
    expect(Date.now() - started).toBeLessThan(1000);
    await new Promise<void>((resolve) => {
      const deadline = setTimeout(resolve, 2000);
      const poll = setInterval(() => {
        if (holder.exited || (holder.child && holder.child.exitCode !== null)) {
          clearInterval(poll);
          clearTimeout(deadline);
          resolve();
        }
      }, 20);
    });
    expect(holder.exited || holder.child?.exitCode !== null).toBe(true);
  });
});
