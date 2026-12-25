/* eslint-disable @typescript-eslint/no-explicit-any */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const require = createRequire(import.meta.url);
const skillSearch = require('../electron/skill-search.cjs') as any;
const uiuxPack = require('../electron/ui-ux-pro-max-pack.cjs') as any;
const artifacts = require('../electron/artifacts.cjs') as any;
const skills = require('../electron/skills.cjs') as any;
const capabilities = require('../electron/capabilities.cjs') as any;
const approvalModule = require('../electron/approval.cjs') as any;
const { createToolbox } = require('../electron/tools.cjs') as any;

const echoCrypto = {
  encrypt: async (value: string) => value,
  decrypt: async (value: string) => value,
};

let dataDir = '';

beforeEach(async () => {
  dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'nexus-uiux-search-'));
  await artifacts.init({ dir: dataDir, encrypt: echoCrypto.encrypt, decrypt: echoCrypto.decrypt });
});

afterEach(() => {
  artifacts.reset();
  try {
    fs.rmSync(dataDir, { recursive: true, force: true });
  } catch {
    // Dossier déjà supprimé.
  }
  vi.restoreAllMocks();
});

describe('recherche BM25 en lecture seule des compétences', () => {
  it('classe les lignes par BM25, ignore les accents, les blocs de code et les mots vides', () => {
    const body = [
      '# Guide design',
      '## Boutons',
      'Le bouton primaire respecte le contraste et le focus visible.',
      'Le bouton secondaire reste discret.',
      '## Graphiques',
      'Un graphique accessible ajoute un résumé textuel.',
      '## Accessibilité',
      'La navigation clavier et le focus sont obligatoires.',
    ].join('\n');

    expect(skillSearch.tokenize('Préférences d’accessibilité')).toEqual(['preferences', 'accessibilite']);
    const ranked = skillSearch.searchText(body, 'bouton contraste');
    expect(ranked.terms).toBe(2);
    expect(ranked.totalLines).toBe(4);
    expect(ranked.matchedLines).toBe(2);
    expect(ranked.hits).toHaveLength(2);
    expect(ranked.hits[0].excerpt).toContain('bouton primaire');
    expect(ranked.hits[0].heading).toBe('Boutons');
    expect(ranked.hits[1].excerpt).toContain('bouton secondaire');
    expect(ranked.hits[0].score).toBeGreaterThan(ranked.hits[1].score);

    const accented = skillSearch.searchText(body, 'accessibilite clavier');
    expect(accented.hits).toHaveLength(1);
    expect(accented.hits[0].heading).toBe('Accessibilité');
    expect(accented.hits[0].excerpt).toContain('navigation clavier');

    expect(skillSearch.searchText(body, 'bouton', { limit: 1 }).hits).toHaveLength(1);
    expect(skillSearch.searchText(body, 'bouton', { limit: 0 }).hits).toHaveLength(1);
    expect(skillSearch.searchText(body, 'bouton', { limit: 99 }).hits.length).toBeLessThanOrEqual(8);

    const none = skillSearch.searchText(body, 'introuvable xyz');
    expect(none.hits).toEqual([]);
    expect(none.message).toContain('Aucune ligne');
    expect(skillSearch.searchText(body, 'le la').hits).toEqual([]);

    const long = skillSearch.searchText(`# Titre\n${'mot '.repeat(400)}`, 'mot');
    expect(long.hits[0].excerpt.length).toBeLessThanOrEqual(600);
    expect(long.hits[0].excerpt.endsWith('...')).toBe(true);
    expect(skillSearch.chunksOf('```css\ncache\n```\n# Titre\nligne utile')).toEqual([
      { line: 5, heading: 'Titre', text: 'ligne utile' },
    ]);
    expect(skillSearch.chunksOf('# Titre\n\n| Style | Type |\n| --- | --- |\n| Flat Design | General |')).toEqual([
      { line: 5, heading: 'Titre', text: '| Flat Design | General |' },
    ]);
  });

  it('classe des requêtes françaises réelles sur les fiches importées', () => {
    const imported = uiuxPack.importItems(dataDir, {
      items: [
        'skill:donnees-styles',
        'skill:donnees-palettes',
        'skill:donnees-typographie',
        'skill:donnees-ux',
      ],
    });
    expect(imported.imported).toHaveLength(4);
    const search = (name: string, query: string, limit = 3) =>
      skillSearch.searchText(skills.get(dataDir, name).body, query, { limit });
    const top = (name: string, query: string) => search(name, query).hits[0]?.excerpt || '';

    expect(top('donnees-styles', 'style minimaliste pour application de productivité')).toContain('Minimalism & Swiss Style');
    expect(top('donnees-styles', 'style pour application bancaire rassurante')).toMatch(/Financial Dashboard|Trust & Authority/);
    expect(top('donnees-palettes', 'palette pour application médicale')).toContain('Medical Clinic');
    expect(top('donnees-palettes', 'couleurs pour application de gestion de tâches')).toContain('Productivity Tool');
    expect(top('donnees-typographie', 'police élégante pour restaurant')).toContain('Restaurant Menu');
    expect(top('donnees-typographie', 'police pour outil de productivité')).toContain('Friendly SaaS');
    expect(top('donnees-ux', 'afficher ou masquer le mot de passe')).toContain('Password Visibility');
    expect(top('donnees-ux', 'réduire les animations')).toContain('Reduced Motion');

    const contrast = search('donnees-ux', 'contraste texte focus clavier').hits.map((hit: any) => hit.excerpt).join('\n');
    expect(contrast).toContain('Color Contrast');
    expect(contrast).toContain('Focus Appearance');
    const touch = search('donnees-ux', 'cible tactile mobile').hits.map((hit: any) => hit.excerpt).join('\n');
    expect(touch).toContain('Touch Target Size');
    expect(touch).toContain('Touch Friendly');
    for (const hit of search('donnees-styles', 'style minimaliste pour application de productivité', 8).hits) {
      expect(hit.excerpt.startsWith('| Style |')).toBe(false);
    }
  });

  it('interroge une fiche importée via le paramètre optionnel query de skill_read sans nouvel outil', async () => {
    const imported = uiuxPack.importItems(dataDir, { items: ['skill:donnees-palettes'] });
    expect(imported.imported).toHaveLength(1);
    expect(imported.imported[0].name).toBe('donnees-palettes');
    const storedBefore = skills.get(dataDir, 'donnees-palettes');
    expect(storedBefore.source).toBe('ui-ux-pro-max');

    const settings = {
      allowedRoot: dataDir,
      webEnabled: false,
      browserEnabled: false,
      shellEnabled: false,
      obsidianEnabled: false,
      autonomyMode: false,
      contextBudgetTokens: 4000,
      agentMaxSteps: 8,
    };
    const toolbox = createToolbox({
      dataDir,
      settings,
      approval: approvalModule.createApproval({ autoApprove: () => true }),
    });
    expect(toolbox.tools).toHaveLength(62);
    expect(capabilities.validateCapabilities(toolbox.tools)).toEqual([]);
    expect(toolbox.tools.some((tool: any) => /skill.*(?:search|bm25)|(?:search|bm25).*skill/.test(tool.name))).toBe(false);
    const tool = toolbox.byName.get('skill_read');
    expect(tool.readOnly).toBe(true);
    expect(tool.replay).toBe(true);
    expect(tool.scope).toBe('files');
    expect(tool.description).toContain('BM25');
    expect(tool.parameters.properties.query).toMatchObject({ type: 'string', maxLength: 200 });
    expect(tool.parameters.properties.limit).toMatchObject({ type: 'integer', minimum: 1, maximum: 8 });

    const result = await toolbox.execute(
      'skill_read',
      { name: 'donnees-palettes', query: 'SaaS', limit: 2 },
      { runId: 'search-1', settings },
    );
    expect(result.name).toBe('donnees-palettes');
    expect(result.source).toBe('ui-ux-pro-max');
    expect(result.body).toBeUndefined();
    expect(result.bodyChars).toBeGreaterThan(40000);
    expect(result.search.query).toBe('SaaS');
    expect(result.search.totalLines).toBeGreaterThan(150);
    expect(result.search.hits.length).toBeGreaterThan(0);
    expect(result.search.hits.length).toBeLessThanOrEqual(2);
    for (const hit of result.search.hits) {
      expect(hit.line).toBeGreaterThan(0);
      expect(hit.excerpt.length).toBeLessThanOrEqual(600);
      expect(hit.heading).toContain('palettes');
      expect(hit.matchedTerms).toBeGreaterThan(0);
    }
    expect(result.search.hits[0].excerpt).toContain('SaaS');

    const miss = await toolbox.execute(
      'skill_read',
      { name: 'donnees-palettes', query: 'zzzz-introuvable' },
      { runId: 'search-2', settings },
    );
    expect(miss.body).toBeUndefined();
    expect(miss.search.hits).toEqual([]);
    expect(miss.search.message).toContain('Aucune ligne');

    const full = await toolbox.execute('skill_read', { name: 'donnees-palettes' }, { runId: 'search-3', settings });
    expect(typeof full.body).toBe('string');
    expect(full.body.length).toBeGreaterThan(40000);
    expect(full.search).toBeUndefined();
    const blank = await toolbox.execute(
      'skill_read',
      { name: 'donnees-palettes', query: '   ' },
      { runId: 'search-4', settings },
    );
    expect(typeof blank.body).toBe('string');

    await expect(toolbox.execute(
      'skill_read',
      { name: 'donnees-palettes', query: 'SaaS', limit: 9 },
      { runId: 'search-5', settings },
    )).rejects.toThrow(/limit/);
    await expect(toolbox.execute(
      'skill_read',
      { name: 'donnees-palettes', query: 'x'.repeat(201) },
      { runId: 'search-6', settings },
    )).rejects.toThrow(/query/);
    await expect(toolbox.execute(
      'skill_read',
      { name: 'donnees-palettes', query: 'SaaS', limit: 1.5 },
      { runId: 'search-7', settings },
    )).rejects.toThrow(/limit/);

    const storedAfter = skills.get(dataDir, 'donnees-palettes');
    expect(storedAfter.body).toBe(storedBefore.body);
    expect(storedAfter.updatedAt).toBe(storedBefore.updatedAt);
  });
});
