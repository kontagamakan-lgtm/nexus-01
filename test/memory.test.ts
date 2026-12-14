import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { describe, expect, it } from 'vitest';

const require = createRequire(import.meta.url);
const memory = require('../electron/memory.cjs') as {
  ensureVault: (input?: string, base?: string) => string;
  status: (settings: Record<string, unknown>, base?: string) => {
    installed: boolean;
    enabled: boolean;
    vault: string;
    notes: number;
    defaultVault: string;
  };
  rememberTask: (settings: Record<string, unknown>, task: Record<string, unknown>) => void;
  rememberChat: (
    settings: Record<string, unknown>,
    user: Record<string, unknown>,
    agent: Record<string, unknown>,
  ) => void;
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
  it('crée le vault, les dossiers et l’index', () => {
    const dir = tempDir();
    const vault = memory.ensureVault(path.join(dir, 'OmniAgent_Brain'));
    expect(fs.existsSync(path.join(vault, '00_CORTEX_INDEX.md'))).toBe(true);
    expect(fs.existsSync(path.join(vault, '40_Taches'))).toBe(true);
    expect(fs.existsSync(path.join(vault, '50_Conversations'))).toBe(true);
  });

  it('écrit une note de tâche reliée à l’index, une seule fois', () => {
    const vault = memory.ensureVault(path.join(tempDir(), 'vault'));
    const settings = { obsidianEnabled: true, obsidianVault: vault };
    memory.rememberTask(settings, task());
    memory.rememberTask(settings, task());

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

  it('garde le texte partiel d’une tâche arrêtée', () => {
    const vault = memory.ensureVault(path.join(tempDir(), 'vault'));
    memory.rememberTask(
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

  it('écrit un échange de chat et le compte', () => {
    const vault = memory.ensureVault(path.join(tempDir(), 'vault'));
    const settings = { obsidianEnabled: true, obsidianVault: vault };
    memory.rememberChat(
      settings,
      { id: 'user01-aaaa', content: 'Bonjour', created_at: '2026-12-14T11:00:00.000Z' },
      { id: 'agent01-bbbb', author: 'NEXUS-01', content: 'Bonjour, comment aider ?' },
    );
    const index = fs.readFileSync(path.join(vault, '00_CORTEX_INDEX.md'), 'utf8');
    expect(index).toContain('## Conversations');
    expect(memory.status(settings).notes).toBe(1);
  });

  it('n’écrit rien quand la mémoire est désactivée', () => {
    const vault = memory.ensureVault(path.join(tempDir(), 'vault'));
    memory.rememberTask({ obsidianEnabled: false, obsidianVault: vault }, task());
    expect(fs.readdirSync(path.join(vault, '40_Taches'))).toHaveLength(0);
  });

  it('refuse la racine d’un disque comme vault', () => {
    expect(() => memory.ensureVault('C:\\')).toThrow(/racine/);
  });
});
