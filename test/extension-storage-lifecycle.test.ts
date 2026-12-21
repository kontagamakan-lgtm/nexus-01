/* eslint-disable @typescript-eslint/no-explicit-any */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { afterEach, describe, expect, it } from 'vitest';
import { createRealCrypto } from './helpers/backend-fixtures';

const require = createRequire(import.meta.url);
const artifacts = require('../electron/artifacts.cjs') as any;
const backup = require('../electron/backup.cjs') as any;
const skills = require('../electron/skills.cjs') as any;
const commands = require('../electron/commands.cjs') as any;
const storage = require('../electron/extension-store.cjs') as any;
const storeWipe = require('../electron/store-wipe.cjs') as any;

const dirs: string[] = [];

function tempDir(prefix = 'nexus-storage-lifecycle-'): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
  dirs.push(dir);
  return dir;
}

function relative(dataDir: string, file: string): string {
  return path.relative(dataDir, file).replace(/\\/g, '/');
}

afterEach(() => {
  artifacts.reset();
  for (const dir of dirs.splice(0)) {
    try {
      fs.rmSync(dir, { recursive: true, force: true });
    } catch {
      // Déjà supprimé.
    }
  }
});

describe('stockage découpé : sauvegarde, restauration et effacement', () => {
  it('restaure les corps et les compteurs d’usage puis efface les dossiers et fichiers d’usage', async () => {
    const dataDir = tempDir();
    const bridge = createRealCrypto();
    await artifacts.init({ dir: dataDir, encrypt: bridge.encrypt, decrypt: bridge.decrypt });

    const originalBody = 'Corps original de la compétence découpée.';
    const originalTemplate = 'Procédure originale de la commande avec $ARGUMENTS.';
    const skill = skills.create(dataDir, {
      name: 'sauvegarde-methode',
      title: 'Sauvegarde méthode',
      description: 'Méthode pour vérifier la sauvegarde du stockage découpé.',
      body: originalBody,
    });
    const command = commands.create(dataDir, {
      name: 'sauvegarde-commande',
      description: 'Commande pour vérifier la sauvegarde du stockage découpé.',
      template: originalTemplate,
    });
    skills.read(dataDir, skill.name);
    commands.expandPrompt(dataDir, `/${command.name} premier`);

    const skillItem = storage.itemFileOf('skills', dataDir, skill.id);
    const commandItem = storage.itemFileOf('commands', dataDir, command.id);
    const skillUsageFile = path.join(dataDir, 'skills-usage.json');
    const commandUsageFile = path.join(dataDir, 'commands-usage.json');
    const skillUsageBefore = JSON.parse(artifacts.readText(skillUsageFile));
    const commandUsageBefore = JSON.parse(artifacts.readText(commandUsageFile));
    expect(skillUsageBefore.usage[skill.id].reads).toBe(1);
    expect(commandUsageBefore.usage[command.id].runs).toBe(1);

    const created = backup.create(dataDir, {});
    expect(created.ok).toBe(true);
    const manifest = JSON.parse(fs.readFileSync(path.join(created.dir, 'manifest.json'), 'utf8'));
    const manifestPaths = manifest.files.map((row: any) => row.path);
    for (const expected of [
      'skills.json',
      'commands.json',
      'skills-usage.json',
      'commands-usage.json',
      relative(dataDir, skillItem),
      relative(dataDir, commandItem),
    ]) {
      expect(manifestPaths).toContain(expected);
    }
    expect(await backup.drill(dataDir, created.name)).toMatchObject({ ok: true, problems: [] });

    const modifiedBody = 'Corps modifié après la sauvegarde, volontairement plus long que l’original.';
    const modifiedTemplate = 'Procédure modifiée après la sauvegarde, volontairement plus longue avec $ARGUMENTS.';
    skills.update(dataDir, skill.name, { body: modifiedBody });
    commands.update(dataDir, command.name, { template: modifiedTemplate });
    for (let index = 0; index < 11; index += 1) {
      skills.read(dataDir, skill.name);
      commands.expandPrompt(dataDir, `/${command.name} modifié ${index}`);
    }
    expect(skills.get(dataDir, skill.name)).toMatchObject({ body: modifiedBody, usage: { reads: 12 } });
    expect(commands.get(dataDir, command.name)).toMatchObject({ template: modifiedTemplate, usage: { runs: 12 } });

    const restored = await backup.restore(dataDir, created.name, {});
    expect(restored.ok).toBe(true);

    const restoredSkill = skills.get(dataDir, skill.name);
    const restoredCommand = commands.get(dataDir, command.name);
    expect(restoredSkill.body).toBe(originalBody);
    expect(restoredSkill.usage).toEqual(skillUsageBefore.usage[skill.id]);
    expect(restoredCommand.template).toBe(originalTemplate);
    expect(restoredCommand.usage).toEqual(commandUsageBefore.usage[command.id]);
    expect(JSON.parse(artifacts.readText(skillItem)).body).toBe(originalBody);
    expect(JSON.parse(artifacts.readText(commandItem)).template).toBe(originalTemplate);
    expect(JSON.parse(artifacts.readText(skillUsageFile))).toEqual(skillUsageBefore);
    expect(JSON.parse(artifacts.readText(commandUsageFile))).toEqual(commandUsageBefore);
    expect(JSON.parse(artifacts.readText(skills.fileOf(dataDir)))).toMatchObject({ version: 2, layout: 'split' });
    expect(JSON.parse(artifacts.readText(commands.fileOf(dataDir)))).toMatchObject({ version: 2, layout: 'split' });
    expect(skills.all(dataDir).find((row: any) => row.id === skill.id).body).toBe(originalBody);
    expect(commands.all(dataDir).find((row: any) => row.id === command.id).template).toBe(originalTemplate);

    const wiped = await storeWipe.wipe(path.join(dataDir, 'nexus-01-data.json'), {
      defaults: () => ({ models: [], tasks: [] }),
      saveNow: async () => {},
      setState: () => {},
    });
    expect(wiped.ok).toBe(true);
    expect(wiped.failed).toEqual([]);
    for (const name of [
      'skills',
      'commands',
      'skills.json',
      'commands.json',
      'skills-usage.json',
      'commands-usage.json',
    ]) {
      expect(wiped.removed).toContain(name);
      expect(fs.existsSync(path.join(dataDir, name))).toBe(false);
    }
    expect(skills.list(dataDir)).toEqual([]);
    expect(commands.list(dataDir)).toEqual([]);
    expect(fs.existsSync(skillItem)).toBe(false);
    expect(fs.existsSync(commandItem)).toBe(false);
    expect(fs.existsSync(skillUsageFile)).toBe(false);
    expect(fs.existsSync(commandUsageFile)).toBe(false);
  });
});
