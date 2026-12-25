/* eslint-disable @typescript-eslint/no-explicit-any */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

const require = createRequire(import.meta.url);
const artifacts = require('../electron/artifacts.cjs') as any;
const skills = require('../electron/skills.cjs') as any;
const commands = require('../electron/commands.cjs') as any;

const echoCrypto = {
  encrypt: async (value: string) => value,
  decrypt: async (value: string) => value,
};

let dataDir = '';

beforeEach(async () => {
  dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'nexus-english-'));
  await artifacts.init({ dir: dataDir, encrypt: echoCrypto.encrypt, decrypt: echoCrypto.decrypt });
});

afterEach(() => {
  artifacts.reset();
  try {
    fs.rmSync(dataDir, { recursive: true, force: true });
  } catch {
    // Dossier déjà supprimé.
  }
});

describe('skills et commandes en anglais', () => {
  it('importe un SKILL.md anglais long avec description multi-lignes et exemple de code', () => {
    const description = 'UI/UX design intelligence for web, mobile, and desktop. '.repeat(8).trim();
    const body = [
      '# UI/UX Pro Max',
      '',
      'Use this method for interface reviews.',
      '',
      '```html',
      '<script src="https://cdn.example.test/chart.js"></script>',
      '```',
      '',
      'Detailed rules. '.repeat(1100),
    ].join('\n');
    const markdown = [
      '---',
      'name: ui-ux-pro-max',
      'description: >-',
      `  ${description}`,
      'license: MIT',
      'metadata:',
      '  author: example',
      '---',
      '',
      body,
    ].join('\n');
    expect(description.length).toBeGreaterThan(300);
    expect(body.length).toBeGreaterThan(12000);

    const imported = skills.importMarkdown(dataDir, markdown, { source: 'import' });
    expect(imported.name).toBe('ui-ux-pro-max');
    expect(imported.description).toBe(description);
    expect(imported.body).toContain('<script src="https://cdn.example.test/chart.js"></script>');
    expect(imported.body.length).toBeGreaterThan(12000);
    expect(skills.read(dataDir, 'ui-ux-pro-max').body).toContain('Detailed rules.');
  });

  it('déduit le nom d’un SKILL.md anglais depuis le dossier quand le frontmatter est absent', () => {
    const imported = skills.importMarkdown(dataDir, '# Design Review\n\nCheck layout and contrast.', { fallbackName: 'design-review' });
    expect(imported.name).toBe('design-review');
    expect(imported.title).toBe('Design Review');
  });

  it('importe et exécute une commande anglaise sans champ name avec le nom du fichier', () => {
    const template = ['# Design Review', '', 'Review $ARGUMENTS with the checklist.', 'Step. '.repeat(900)].join('\n');
    const imported = commands.importMarkdown(dataDir, [
      '---',
      'description: Run the 7-phase design review on a page',
      'argument-hint: [url-or-file]',
      '---',
      '',
      template,
    ].join('\n'), { fallbackName: 'design-review' });
    expect(imported.name).toBe('design-review');
    expect(imported.description).toBe('Run the 7-phase design review on a page');
    expect(imported.template.length).toBeGreaterThan(4000);
    expect(imported.template).toContain('$ARGUMENTS');
    const expanded = commands.expandPrompt(dataDir, '/design-review checkout page');
    expect(expanded).toMatchObject({ matched: true, command: 'design-review' });
    expect(expanded.prompt).toContain('Review checkout page with the checklist.');
    const info = commands.promptContextInfo(dataDir, 'Please run the design review on this page', 6000);
    expect(info.auto.map((row: any) => row.name)).toContain('design-review');
  });

  it('accepte plus de 50 compétences et commandes sans troncature', () => {
    for (let index = 0; index < 55; index += 1) {
      skills.create(dataDir, {
        name: `english-skill-${index}`,
        title: `English skill ${index}`,
        description: `English method number ${index}.`,
        body: `Apply method ${index} with clear evidence.`,
      });
      commands.create(dataDir, {
        name: `english-command-${index}`,
        description: `English command number ${index}.`,
        template: `Run step ${index} for $ARGUMENTS.`,
      });
    }
    expect(skills.list(dataDir)).toHaveLength(55);
    expect(commands.list(dataDir)).toHaveLength(55);
    expect(skills.list(dataDir).some((row: any) => row.name === 'english-skill-0')).toBe(true);
    expect(commands.list(dataDir).some((row: any) => row.name === 'english-command-0')).toBe(true);
    expect(JSON.parse(artifacts.readText(skills.fileOf(dataDir))).skills).toHaveLength(55);
    expect(JSON.parse(artifacts.readText(commands.fileOf(dataDir))).commands).toHaveLength(55);
  });

  it('refuse les scripts actifs et les outils exécutables, même en anglais', () => {
    expect(() => skills.create(dataDir, {
      title: 'Bad script', description: 'Bad', body: '```html\n<script>alert(1)</script>\n```\n<script>alert(2)</script>',
    })).toThrow(/script exécutable/i);
    expect(() => skills.create(dataDir, {
      title: 'Allowed tools', description: 'Bad', body: '---\nallowed-tools: shell_run\n---\nFaire.',
    })).toThrow(/outils exécutables/i);
    expect(() => skills.parseMarkdown('---\nname: bad\ndescription: Bad\nallowed-tools: shell_run\n---\n\nBody.')).toThrow(/outils exécutables/i);
    expect(() => commands.parseMarkdown('---\nname: bad\ndescription: Bad\nallowed-tools: Bash\n---\n\nBody.')).toThrow(/outils exécutables/i);
  });
});
