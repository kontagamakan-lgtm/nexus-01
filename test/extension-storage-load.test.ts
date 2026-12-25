/* eslint-disable @typescript-eslint/no-explicit-any */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createRealCrypto } from './helpers/backend-fixtures';

const require = createRequire(import.meta.url);
const artifacts = require('../electron/artifacts.cjs') as any;
const skills = require('../electron/skills.cjs') as any;
const commands = require('../electron/commands.cjs') as any;
const skillReview = require('../electron/skill-review.cjs') as any;

const dirs: string[] = [];
const SKILL_COUNT = 160;
const COMMAND_COUNT = 160;

function tempDir(prefix = 'nexus-storage-load-'): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
  dirs.push(dir);
  return dir;
}

function bodyFor(kind: string, index: number, size: number): string {
  const step = `Étape ${index} : vérifier les journaux, comparer les mesures et consigner la décision ${index}. `;
  const head = `Méthode ${kind} ${index}. Commande ${kind} ${index} avec $ARGUMENTS. `;
  return `${head}${step.repeat(Math.ceil(size / step.length))}`.slice(0, size);
}

afterEach(() => {
  vi.restoreAllMocks();
  artifacts.reset();
  for (const dir of dirs.splice(0)) {
    try {
      fs.rmSync(dir, { recursive: true, force: true });
    } catch {
      // Déjà supprimé.
    }
  }
});

describe('stockage des compétences et commandes : charge', () => {
  it('garde un gros corpus fluide sans relire ni réécrire le stockage complet', { timeout: 30000 }, async () => {
    const dataDir = tempDir();
    const bridge = createRealCrypto();
    await artifacts.init({ dir: dataDir, encrypt: bridge.encrypt, decrypt: bridge.decrypt });

    for (let index = 0; index < SKILL_COUNT; index += 1) {
      skills.create(dataDir, {
        name: `skill-charge-${index}`,
        title: `Compétence de charge ${index}`,
        description: `Méthode de contrôle numéro ${index} pour un corpus volumineux.`,
        body: bodyFor('skill', index, 12000),
        tags: ['charge', `lot-${index % 8}`],
      });
    }
    for (let index = 0; index < COMMAND_COUNT; index += 1) {
      commands.create(dataDir, {
        name: `command-charge-${index}`,
        description: `Commande de contrôle numéro ${index} pour un corpus volumineux.`,
        template: bodyFor('command', index, 10000),
      });
    }

    const indexSkills = JSON.parse(artifacts.readText(skills.fileOf(dataDir)));
    const indexCommands = JSON.parse(artifacts.readText(commands.fileOf(dataDir)));
    expect(indexSkills).toMatchObject({ version: 2, layout: 'split' });
    expect(indexCommands).toMatchObject({ version: 2, layout: 'split' });
    expect(indexSkills.skills).toHaveLength(SKILL_COUNT);
    expect(indexCommands.commands).toHaveLength(COMMAND_COUNT);
    expect(indexSkills.skills[0].body).toBeUndefined();
    expect(indexCommands.commands[0].template).toBeUndefined();
    expect(indexCommands.commands[0].terms.length).toBeGreaterThan(5);
    expect(fs.readdirSync(path.join(dataDir, 'skills'))).toHaveLength(SKILL_COUNT);
    expect(fs.readdirSync(path.join(dataDir, 'commands'))).toHaveLength(COMMAND_COUNT);
    expect(fs.statSync(skills.fileOf(dataDir)).size).toBeLessThan(200000);
    expect(fs.statSync(commands.fileOf(dataDir)).size).toBeLessThan(250000);

    const skillNames = skills.list(dataDir).map((row: any) => row.name);
    const commandNames = commands.list(dataDir).map((row: any) => row.name);
    skills.promptContext(dataDir, 1200);
    commands.promptContextInfo(dataDir, 'contrôle journaux mesures décision', 5000);

    const readSpy = vi.spyOn(artifacts, 'readText');
    const writeSpy = vi.spyOn(artifacts, 'writeText');
    const indexFiles = new Set([skills.fileOf(dataDir), commands.fileOf(dataDir)]);
    const protectedPath = (file: string) => {
      const rel = path.relative(dataDir, file).replace(/\\/g, '/');
      return rel === 'skills.json' || rel === 'commands.json' || rel.startsWith('skills/') || rel.startsWith('commands/');
    };

    const startedAt = performance.now();
    for (let index = 0; index < 60; index += 1) {
      const read = skills.read(dataDir, skillNames[index % SKILL_COUNT]);
      expect(read.body).toContain('Étape');
      const expanded = commands.expandPrompt(dataDir, `/${commandNames[index % COMMAND_COUNT]} dossier-${index}`);
      expect(expanded).toMatchObject({ matched: true, command: commandNames[index % COMMAND_COUNT] });
    }
    for (let index = 0; index < 30; index += 1) {
      expect(skills.promptContext(dataDir, 1200)).toContain('skill-charge-0');
      expect(commands.promptContextInfo(dataDir, `contrôle commande ${index}`, 5000).text).toContain('command-charge-');
    }
    const batchMs = performance.now() - startedAt;

    expect(readSpy.mock.calls.filter(([file]) => indexFiles.has(String(file)))).toHaveLength(0);
    expect(writeSpy.mock.calls.filter(([file]) => protectedPath(String(file)))).toHaveLength(0);
    expect(writeSpy.mock.calls.some(([file]) => file === path.join(dataDir, 'skills-usage.json'))).toBe(true);
    expect(writeSpy.mock.calls.some(([file]) => file === path.join(dataDir, 'commands-usage.json'))).toBe(true);
    expect(batchMs).toBeLessThan(5000);

    const skillUsage = skills.get(dataDir, skillNames[0]);
    const commandUsage = commands.get(dataDir, commandNames[0]);
    expect(skillUsage.usage.reads).toBe(1);
    expect(commandUsage.usage.runs).toBe(1);

    readSpy.mockClear();
    writeSpy.mockClear();
    const reviewStartedAt = performance.now();
    const analysis = skillReview.analyze(dataDir);
    const reviewMs = performance.now() - reviewStartedAt;

    expect(analysis.items).toHaveLength(SKILL_COUNT + COMMAND_COUNT);
    expect(analysis.items.find((item: any) => item.name === 'skill-charge-0').chars).toBe(12000);
    expect(analysis.items.find((item: any) => item.name === 'command-charge-0').chars).toBe(9999);
    const itemReads = readSpy.mock.calls.filter(([file]) => {
      const rel = path.relative(dataDir, String(file)).replace(/\\/g, '/');
      return (rel.startsWith('skills/') || rel.startsWith('commands/')) && rel.endsWith('.json');
    });
    expect(new Set(itemReads.map(([file]) => String(file))).size).toBe(itemReads.length);
    expect(itemReads.length).toBeLessThanOrEqual(SKILL_COUNT + COMMAND_COUNT);
    expect(itemReads.length).toBeGreaterThan(0);
    expect(readSpy.mock.calls.filter(([file]) => indexFiles.has(String(file)))).toHaveLength(0);
    expect(writeSpy).not.toHaveBeenCalled();
    expect(reviewMs).toBeLessThan(6000);
  });

  it('migre un ancien stockage monolithique sans perdre les corps ni l’usage', async () => {
    const dataDir = tempDir();
    const bridge = createRealCrypto();
    await artifacts.init({ dir: dataDir, encrypt: bridge.encrypt, decrypt: bridge.decrypt });
    const legacySkill = {
      id: 'skill-legacy',
      name: 'ancienne-methode',
      title: 'Ancienne méthode',
      description: 'Méthode du format précédent.',
      body: 'Corps complet de l’ancienne méthode.',
      status: 'active',
      version: 2,
      versions: [],
      source: 'utilisateur',
      usage: { reads: 4, lastReadAt: '2026-01-02T00:00:00.000Z' },
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-02T00:00:00.000Z',
    };
    artifacts.writeText(skills.fileOf(dataDir), JSON.stringify({ version: 1, skills: [legacySkill] }));
    expect(skills.list(dataDir)[0]).toMatchObject({ name: 'ancienne-methode', usage: { reads: 4 } });
    expect(skills.get(dataDir, 'ancienne-methode').body).toBe('Corps complet de l’ancienne méthode.');

    skills.create(dataDir, {
      name: 'nouvelle-methode',
      title: 'Nouvelle méthode',
      description: 'Méthode du nouveau format.',
      body: 'Corps de la nouvelle méthode.',
    });
    const migrated = JSON.parse(artifacts.readText(skills.fileOf(dataDir)));
    expect(migrated).toMatchObject({ version: 2, layout: 'split' });
    expect(migrated.skills).toHaveLength(2);
    expect(migrated.skills[0].body).toBeUndefined();
    expect(skills.get(dataDir, 'ancienne-methode').body).toBe('Corps complet de l’ancienne méthode.');
    expect(skills.list(dataDir).find((row: any) => row.name === 'ancienne-methode').usage.reads).toBe(4);
    expect(skills.read(dataDir, 'ancienne-methode').body).toContain('ancienne méthode');
    expect(skills.list(dataDir).find((row: any) => row.name === 'ancienne-methode').usage.reads).toBe(5);
  });
});
