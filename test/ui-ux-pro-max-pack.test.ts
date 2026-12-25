/* eslint-disable @typescript-eslint/no-explicit-any */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const require = createRequire(import.meta.url);
const uiuxPack = require('../electron/ui-ux-pro-max-pack.cjs') as any;
const packManifest = require('../electron/pack-manifest.cjs') as any;
const skills = require('../electron/skills.cjs') as any;
const commands = require('../electron/commands.cjs') as any;
const artifacts = require('../electron/artifacts.cjs') as any;
const audit = require('../electron/audit.cjs') as any;
const capabilities = require('../electron/capabilities.cjs') as any;
const { registerDecepticon } = require('../electron/ipc-decepticon.cjs') as any;

const echoCrypto = {
  encrypt: async (value: string) => value,
  decrypt: async (value: string) => value,
};

const ROOT = path.resolve(__dirname, '..');
const EXPECTED_SKILLS = [
  'banner-design', 'brand', 'design-system', 'donnees-composants', 'donnees-palettes',
  'donnees-produits', 'donnees-stacks-app', 'donnees-stacks-web', 'donnees-styles',
  'donnees-typographie', 'donnees-ux', 'provenance-donnees', 'routage-design', 'slides',
  'ui-styling', 'ui-ux-pro-max',
].sort();
const EXPECTED_COMMANDS = ['design-plan', 'design-review'];

let dataDir = '';

beforeEach(async () => {
  dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'nexus-uiux-pack-'));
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

function walk(dir: string): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => (
    entry.isDirectory() ? walk(path.join(dir, entry.name)) : [path.join(dir, entry.name)]
  ));
}

function readItem(item: any): string {
  return fs.readFileSync(path.join(uiuxPack.packRoot(), item.file), 'utf8');
}

describe('pack UI UX Pro Max adapté', () => {
  it('liste 16 compétences et 2 commandes valides, sans script, asset lourd ni lien externe', () => {
    const catalog = uiuxPack.list();
    expect(catalog.id).toBe('ui-ux-pro-max');
    expect(catalog.title).toBe('Pack UI UX Pro Max adapté');
    expect(catalog.items).toHaveLength(18);
    expect(catalog.items.length).toBeLessThanOrEqual(catalog.limits.maxImportItems);
    const skillItems = catalog.items.filter((item: any) => item.kind === 'skill');
    const commandItems = catalog.items.filter((item: any) => item.kind === 'command');
    expect(skillItems).toHaveLength(16);
    expect(skillItems.map((item: any) => item.name).sort()).toEqual(EXPECTED_SKILLS);
    expect(commandItems.map((item: any) => item.name).sort()).toEqual(EXPECTED_COMMANDS);
    expect(commandItems.map((item: any) => item.title).sort()).toEqual(['/design-plan', '/design-review']);
    expect(catalog.items.every((item: any) => item.valid)).toBe(true);
    expect(catalog.items.every((item: any) => item.findings.length === 0)).toBe(true);
    expect(skillItems.every((item: any) => item.chars > 1000 && item.chars <= 200000)).toBe(true);
    expect(commandItems.every((item: any) => item.chars > 100 && item.chars <= 4000)).toBe(true);
    expect(catalog.items.every((item: any) => item.description.length > 20 && item.description.length <= 300 && item.title !== item.name)).toBe(true);
    expect(catalog.items.every((item: any) => /^[a-f0-9]{64}$/.test(item.sha256))).toBe(true);
    expect(catalog.manifestStatus).toEqual({ ok: true, problems: [], checked: 18, total: 18 });
    expect(catalog.license).toBe('MIT');
    expect(catalog.attribution).toContain('Next Level Builder');
    expect(catalog.attribution).toContain('MIT');
    expect(catalog.limits).toMatchObject({ maxSkillChars: 200000, maxCommandChars: 100000, maxImportItems: 20 });

    for (const item of catalog.items) {
      const markdown = readItem(item);
      expect(markdown).toContain(`name: ${item.name}`);
      expect(markdown).toContain('description: ');
      expect(markdown).not.toMatch(/https?:\/\/|<\s*script|allowed-tools|^\s*#!/im);
      expect(markdown).not.toMatch(/```(?:bash|sh|zsh|powershell|pwsh|cmd|bat)\b/i);
      const fenceLanguages = [...markdown.matchAll(/^```([a-z]*)\s*$/gim)].map((match) => match[1].toLowerCase());
      for (const language of fenceLanguages) expect(['', 'css', 'json', 'markdown']).toContain(language);
    }

    const bodies = Object.fromEntries(skillItems.map((item: any) => [item.name, readItem(item).toLowerCase()]));
    for (const token of ['tokens', 'anti-patterns', '4,5:1', 'prefers-reduced-motion', 'sans script']) {
      expect(bodies['ui-ux-pro-max']).toContain(token);
    }
    for (const token of ['11 repères', 'voix', 'messaging', 'charte', 'assets', 'synchronisation']) {
      expect(bodies.brand).toContain(token);
    }
    for (const token of ['primitive', 'sémantique', 'composant', 'starter json', 'handoff']) {
      expect(bodies['design-system']).toContain(token);
    }
    for (const token of ['tailwind', 'shadcn/ui', 'thèmes', 'responsive', 'accessibilité']) {
      expect(bodies['ui-styling']).toContain(token);
    }
    expect(bodies['ui-styling']).not.toMatch(/npx\s+shadcn|shadcn_add\.py|tailwind_config_gen\.py/);
    for (const token of ['15', '25 layouts', 'pas', 'aida', 'fab', 'prefers-reduced-motion']) {
      expect(bodies.slides).toContain(token);
    }
    for (const token of ['22 styles', '1920 × 1080', 'zone sûre', '4,5:1', 'appel à l’action']) {
      expect(bodies['banner-design']).toContain(token);
    }
    expect(bodies['banner-design']).not.toMatch(/askuserquestion|gemini|muapi|atlas cloud/);
    for (const token of ['routage', 'checklists', 'aucun logo bitmap', 'générateur']) {
      expect(bodies['routage-design']).toContain(token);
    }

    for (const token of ['89 styles', '51 actifs', '29 supplémentaires', '9 dépréciés']) expect(bodies['donnees-styles']).toContain(token);
    for (const token of ['194 types de produits', '194 profils']) expect(bodies['donnees-produits']).toContain(token);
    for (const token of ['194 palettes', 'texte posé dessus']) expect(bodies['donnees-palettes']).toContain(token);
    for (const token of ['74 associations', 'aucun fichier de police']) expect(bodies['donnees-typographie']).toContain(token);
    for (const token of ['141 règles ux web', '32 règles d’interface', '44 règles de performance react']) expect(bodies['donnees-ux']).toContain(token);
    for (const token of ['34 parcours', '25 types de graphiques', '20 presets de mouvement', '105 icônes']) expect(bodies['donnees-composants']).toContain(token);
    expect(bodies['donnees-stacks-web']).toContain('règles actives');
    expect(bodies['donnees-stacks-app']).toContain('règles actives');
    for (const token of ['2026-11-26', '58 enregistrements', '1346 règles', '365 jours', 'exclus du pack']) expect(bodies['provenance-donnees']).toContain(token);

    const commandBodies = Object.fromEntries(commandItems.map((item: any) => [item.name, readItem(item).toLowerCase()]));
    for (const body of Object.values(commandBodies) as string[]) {
      expect(body).toContain('{{prompt}}');
      expect(body).not.toMatch(/python3|search\.py|frontend-design|playwright|design-audit\.mjs|askuserquestion/);
    }
    for (const token of ['système de design avant', 'tokens', 'anti-patterns', 'sans écrire de code d’interface avant la fin du plan']) {
      expect(commandBodies['design-plan']).toContain(token);
    }
    for (const token of ['sept phases', 'wcag aa', 'responsive', 'bloquant', 'vérifié', 'non vérifié']) {
      expect(commandBodies['design-review']).toContain(token);
    }

    const root = uiuxPack.packRoot();
    const files = walk(root).map((file) => path.relative(root, file).replace(/\\/g, '/'));
    expect(files.filter((file) => !file.startsWith('skills/')).sort()).toEqual([
      'LICENSE', 'NOTICE.md', 'commands/design-plan.md', 'commands/design-review.md', 'manifest.json',
    ]);
    expect(files.filter((file) => file.startsWith('skills/')).every((file) => file.endsWith('.md'))).toBe(true);
    expect(files.some((file) => /\.(?:js|cjs|mjs|sh|ps1|bat|cmd|py|exe|dll|ttf|otf|woff2?|mp3|wav|ogg|m4a|png|jpe?g|gif|webp|svg|mp4|webm|zip|csv)$/i.test(file))).toBe(false);
    const totalBytes = files.reduce((sum, file) => sum + fs.statSync(path.join(root, file)).size, 0);
    expect(totalBytes).toBeLessThan(800_000);

    const license = fs.readFileSync(path.join(root, 'LICENSE'), 'utf8');
    expect(license).toContain('MIT License');
    expect(license).toContain('Copyright (c) 2024 Next Level Builder');
    const notice = fs.readFileSync(path.join(root, 'NOTICE.md'), 'utf8');
    for (const token of ['https://github.com/nextlevelbuilder/ui-ux-pro-max-skill', '1be577ad6aba2a030a6b3e6410c3d451bef5ab86', '2.15.0', 'MIT', 'search.py', 'Gemini', 'google-fonts.csv', 'outils NEXUS existants']) {
      expect(notice).toContain(token);
    }
    expect(fs.readFileSync(path.join(root, 'skills', 'brand.md'), 'utf8')).not.toContain('http');

    const tampered = {
      ...catalog.manifest,
      items: catalog.manifest.items.map((item: any, index: number) => (index === 0 ? { ...item, sha256: 'f'.repeat(64) } : item)),
    };
    expect(packManifest.verifyManifest(root, tampered).ok).toBe(false);
  });

  it('importe les 18 éléments, pose les épingles, étend les commandes et ignore un second import', () => {
    const catalog = uiuxPack.list();
    const first = uiuxPack.importItems(dataDir, {});
    expect(first.imported).toHaveLength(18);
    expect(first.skipped).toEqual([]);
    expect(first.errors).toEqual([]);
    expect(first.attribution).toContain('Next Level Builder');
    expect(first.manifest.ok).toBe(true);

    const storedSkills = skills.list(dataDir).filter((row: any) => row.source === 'ui-ux-pro-max');
    expect(storedSkills).toHaveLength(16);
    expect(storedSkills.map((row: any) => row.name).sort()).toEqual(EXPECTED_SKILLS);
    expect(skills.read(dataDir, 'ui-ux-pro-max').body).toContain('Priorités de décision');
    expect(skills.read(dataDir, 'donnees-styles').body).toContain('89 styles');
    const storedCommands = commands.list(dataDir).filter((row: any) => row.source === 'ui-ux-pro-max');
    expect(storedCommands.map((row: any) => row.name).sort()).toEqual(EXPECTED_COMMANDS);
    const expanded = commands.expandPrompt(dataDir, '/design-plan refonte de la page tarifs');
    expect(expanded.matched).toBe(true);
    expect(expanded.prompt).toContain('refonte de la page tarifs');
    expect(expanded.prompt).not.toContain('{{prompt}}');
    const review = commands.expandPrompt(dataDir, '/design-review écran de connexion');
    expect(review.matched).toBe(true);
    expect(review.prompt).toContain('écran de connexion');

    const pins = packManifest.listPins(dataDir).filter((row: any) => row.pack === 'ui-ux-pro-max');
    expect(pins).toHaveLength(18);
    expect(catalog.items.every((item: any) => pins.some((pin: any) => (
      pin.kind === item.kind && pin.name === item.name && pin.sha256 === item.sha256
    )))).toBe(true);
    expect(audit.listEvents(dataDir, 200).some((event: any) => event.type === 'uiux_import')).toBe(true);
    expect(audit.verify(dataDir).ok).toBe(true);

    const second = uiuxPack.importItems(dataDir, {});
    expect(second.imported).toEqual([]);
    expect(second.skipped).toHaveLength(18);
    expect(second.skipped.every((row: any) => row.reason === 'already_imported')).toBe(true);
  });

  it('préserve une entrée existante, signale les inconnues et refuse une épingle modifiée', () => {
    const user = skills.create(dataDir, {
      name: 'brand',
      title: 'Charte utilisateur',
      description: 'Description utilisateur conservée.',
      body: 'Contenu utilisateur conservé.',
    });
    const conflict = uiuxPack.importItems(dataDir, { items: ['skill:brand', 'skill:inconnu'] });
    expect(conflict.imported).toEqual([]);
    expect(conflict.skipped).toEqual([{ kind: 'skill', name: 'brand', reason: 'existing' }]);
    expect(conflict.errors).toEqual([{ id: 'skill:inconnu', error: 'Élément inconnu.' }]);
    expect(skills.get(dataDir, user.id).body).toBe('Contenu utilisateur conservé.');

    expect(uiuxPack.importItems(dataDir, { items: ['command:design-review'] }).imported).toHaveLength(1);
    packManifest.pinItem(dataDir, { pack: 'ui-ux-pro-max', kind: 'command', name: 'design-review', sha256: 'e'.repeat(64), version: 1 });
    commands.remove(dataDir, 'design-review');
    const refused = uiuxPack.importItems(dataDir, { items: ['command:design-review'] });
    expect(refused.imported).toEqual([]);
    expect(refused.errors[0].error).toContain('Empreinte différente');
    const forced = uiuxPack.importItems(dataDir, { items: ['command:design-review'], allowRepin: true });
    expect(forced.imported).toHaveLength(1);
    expect(forced.errors).toEqual([]);
  });

  it('refuse un manifeste non vérifié et un élément illisible', () => {
    const blocked = vi.spyOn(packManifest, 'verifyManifest').mockReturnValueOnce({
      ok: false,
      problems: ['Empreinte modifiée : skills/ui-ux-pro-max.md.'],
      checked: 0,
      total: 18,
    });
    expect(() => uiuxPack.importItems(dataDir, {})).toThrow(/Manifeste du pack invalide/);
    blocked.mockRestore();
    expect(audit.listEvents(dataDir, 100).some((event: any) => event.type === 'uiux_import_blocked')).toBe(true);

    const originalParse = skills.parseMarkdown;
    const parse = vi.spyOn(skills, 'parseMarkdown').mockImplementation((...args: unknown[]) => {
      const markdown = String(args[0]);
      if (markdown.includes('name: ui-ux-pro-max\n')) throw new Error('Fichier de pack illisible');
      return originalParse(markdown);
    });
    const broken = uiuxPack.importItems(dataDir, { items: ['skill:ui-ux-pro-max'] });
    parse.mockRestore();
    expect(broken.imported).toEqual([]);
    expect(broken.errors[0]).toMatchObject({ id: 'skill:ui-ux-pro-max', error: 'Fichier de pack illisible' });
  });

  it('enregistre les canaux IPC uiux sans nouvel outil agent ni treizième onglet', async () => {
    const handlers = new Map<string, (payload?: any) => any>();
    registerDecepticon({
      handle: (channel: string, fn: (payload?: any) => any) => handlers.set(channel, fn),
      dataDir,
      store: { getSettings: () => ({ allowedRoot: dataDir }), saveSettings: () => {} },
      requests: null,
    });
    expect(handlers.has('uiux:list')).toBe(true);
    expect(handlers.has('uiux:import')).toBe(true);
    expect(handlers.get('uiux:list')?.().items).toHaveLength(18);
    const imported = await handlers.get('uiux:import')?.({ items: ['skill:ui-ux-pro-max', 'command:design-plan'] });
    expect(imported.imported.map((row: any) => row.name).sort()).toEqual(['design-plan', 'ui-ux-pro-max']);
    expect(imported.errors).toEqual([]);
    expect(handlers.get('packs:pins')?.().filter((row: any) => row.pack === 'ui-ux-pro-max')).toHaveLength(2);

    expect(Object.keys(capabilities.CAPABILITIES)).toHaveLength(62);
    const agentSource = fs.readFileSync(path.join(ROOT, 'src', 'pages', 'Agent.tsx'), 'utf8');
    const tabsBlock = agentSource.slice(agentSource.indexOf('const TABS'), agentSource.indexOf('];', agentSource.indexOf('const TABS')));
    expect(tabsBlock.match(/\{ id: '/g) || []).toHaveLength(12);
  });
});
