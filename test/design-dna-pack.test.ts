/* eslint-disable @typescript-eslint/no-explicit-any */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const require = createRequire(import.meta.url);
const designPack = require('../electron/design-dna-pack.cjs') as any;
const packManifest = require('../electron/pack-manifest.cjs') as any;
const skills = require('../electron/skills.cjs') as any;
const commands = require('../electron/commands.cjs') as any;
const artifacts = require('../electron/artifacts.cjs') as any;
const audit = require('../electron/audit.cjs') as any;
const { registerDecepticon } = require('../electron/ipc-decepticon.cjs') as any;

const echoCrypto = {
  encrypt: async (value: string) => value,
  decrypt: async (value: string) => value,
};

const EXPECTED_NAMES = [
  'adaptation-sans-derive', 'cycle-vie-modele-design', 'design-dna', 'modele-scene-design',
  'scan-design-preuve', 'verification-fidelite-visuelle',
].sort();

let dataDir = '';

beforeEach(async () => {
  dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'nexus-design-dna-pack-'));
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

describe('pack Design DNA adapté', () => {
  it('liste 5 compétences et 1 commande valides, sans script ni lien externe', () => {
    const catalog = designPack.list();
    expect(catalog.id).toBe('design-dna');
    expect(catalog.items).toHaveLength(6);
    expect(catalog.items.map((item: any) => item.name).sort()).toEqual(EXPECTED_NAMES);
    const skillItems = catalog.items.filter((item: any) => item.kind === 'skill');
    const commandItems = catalog.items.filter((item: any) => item.kind === 'command');
    expect(skillItems).toHaveLength(5);
    expect(commandItems).toHaveLength(1);
    expect(commandItems[0].title).toBe('/design-dna');
    expect(catalog.items.every((item: any) => item.valid)).toBe(true);
    expect(skillItems.every((item: any) => item.chars <= 12000 && item.chars > 1000)).toBe(true);
    expect(commandItems.every((item: any) => item.chars <= 4000 && item.chars > 100)).toBe(true);
    expect(catalog.items.every((item: any) => item.description.length <= 300 && item.title !== item.name)).toBe(true);
    expect(catalog.items.every((item: any) => /^[a-f0-9]{64}$/.test(item.sha256))).toBe(true);
    expect(catalog.manifestStatus).toEqual({ ok: true, problems: [], checked: 6, total: 6 });
    expect(catalog.license).toBe('MIT');
    expect(catalog.attribution).toContain('OzyAcc');
    expect(catalog.attribution).toContain('MIT');
    expect(catalog.items.some((item: any) => item.findings.length > 0)).toBe(false);
    expect(catalog.items.every((item: any) => !/^(sequence|reflexe|routine)-/.test(item.name))).toBe(true);

    for (const item of catalog.items) {
      const markdown = fs.readFileSync(path.join(designPack.packRoot(), item.file), 'utf8');
      expect(markdown).toContain(`name: ${item.name}`);
      expect(markdown).toContain('description: ');
      expect(markdown).not.toMatch(/```|<\s*script|allowed-tools|https?:\/\//i);
    }

    const bodies = Object.fromEntries(skillItems.map((item: any) => [
      item.name,
      fs.readFileSync(path.join(designPack.packRoot(), item.file), 'utf8').toLowerCase(),
    ]));
    for (const token of ['observé', 'mesuré', 'déduit', 'inconnu', 'non applicable']) {
      expect(bodies['scan-design-preuve']).toContain(token);
    }
    for (const token of ['canvas', 'nœuds', 'rôles de couleurs', 'polices', 'images', 'contraintes', 'verrous', 'provenance', 'passeport']) {
      expect(bodies['modele-scene-design']).toContain(token);
    }
    for (const token of ['identité des octets', 'identité des pixels', 'reconstruction éditable', 'fidélité d’adaptation', 'fidélité du message', '`pass`', '`fail`', '`unknown`', '`incomplete`']) {
      expect(bodies['verification-fidelite-visuelle']).toContain(token);
    }
    for (const token of ['verrouille', 'conflit', 'retour arrière']) {
      expect(bodies['adaptation-sans-derive']).toContain(token);
    }
    for (const token of ['.dnab', 'passeport', 'maturité', 'migration', 'chiffré', 'concept']) {
      expect(bodies['cycle-vie-modele-design']).toContain(token);
    }
    const commandMarkdown = fs.readFileSync(path.join(designPack.packRoot(), 'commands', 'design-dna.md'), 'utf8').toLowerCase();
    for (const token of ['{{prompt}}', 'image de référence', 'ressources fournies', 'mode choisi', 'limites']) {
      expect(commandMarkdown).toContain(token);
    }

    const root = designPack.packRoot();
    const files = walk(root).map((file) => path.relative(root, file).replace(/\\/g, '/'));
    expect(files.filter((file) => !file.startsWith('skills/')).sort()).toEqual([
      'LICENSE', 'NOTICE.md', 'commands/design-dna.md', 'manifest.json',
    ]);
    expect(files.filter((file) => file.startsWith('skills/')).every((file) => file.endsWith('.md'))).toBe(true);
    expect(files.some((file) => /\.(?:js|cjs|mjs|sh|ps1|bat|cmd|py)$/i.test(file))).toBe(false);
    const license = fs.readFileSync(path.join(root, 'LICENSE'), 'utf8');
    expect(license).toContain('MIT License');
    expect(license).toContain('Copyright (c) 2026 OzyAcc');
    const notice = fs.readFileSync(path.join(root, 'NOTICE.md'), 'utf8');
    for (const token of ['Design DNA', 'OzyAcc', 'MIT', '.dnab', 'Python/Playwright']) {
      expect(notice).toContain(token);
    }

    const tampered = {
      ...catalog.manifest,
      items: catalog.manifest.items.map((item: any, index: number) => (index === 0 ? { ...item, sha256: 'f'.repeat(64) } : item)),
    };
    expect(packManifest.verifyManifest(root, tampered).ok).toBe(false);
  });

  it('importe les 6 éléments, pose les épingles et ignore un second import', () => {
    const catalog = designPack.list();
    const first = designPack.importItems(dataDir, {});
    expect(first.imported).toHaveLength(6);
    expect(first.skipped).toEqual([]);
    expect(first.errors).toEqual([]);
    expect(first.attribution).toContain('OzyAcc');
    expect(first.manifest.ok).toBe(true);

    const storedSkills = skills.list(dataDir).filter((row: any) => row.source === 'design-dna');
    expect(storedSkills).toHaveLength(5);
    expect(storedSkills.map((row: any) => row.name).sort()).toEqual(EXPECTED_NAMES.filter((name) => name !== 'design-dna'));
    expect(skills.read(dataDir, 'scan-design-preuve').body).toContain('observé');
    const storedCommands = commands.list(dataDir).filter((row: any) => row.source === 'design-dna');
    expect(storedCommands).toHaveLength(1);
    expect(storedCommands[0].name).toBe('design-dna');

    const pins = packManifest.listPins(dataDir).filter((row: any) => row.pack === 'design-dna');
    expect(pins).toHaveLength(6);
    expect(catalog.items.every((item: any) => pins.some((pin: any) => (
      pin.kind === item.kind && pin.name === item.name && pin.sha256 === item.sha256
    )))).toBe(true);
    expect(audit.listEvents(dataDir, 100).some((event: any) => event.type === 'design_import')).toBe(true);
    expect(audit.verify(dataDir).ok).toBe(true);

    const second = designPack.importItems(dataDir, {});
    expect(second.imported).toEqual([]);
    expect(second.skipped).toHaveLength(6);
    expect(second.skipped.every((row: any) => row.reason === 'already_imported')).toBe(true);
  });

  it('préserve une entrée existante, signale les inconnues et refuse une épingle modifiée', () => {
    const user = skills.create(dataDir, {
      name: 'adaptation-sans-derive',
      title: 'Version utilisateur',
      description: 'Description utilisateur conservée.',
      body: 'Contenu utilisateur conservé.',
    });
    const conflict = designPack.importItems(dataDir, { items: ['skill:adaptation-sans-derive', 'skill:inconnu'] });
    expect(conflict.imported).toEqual([]);
    expect(conflict.skipped).toEqual([{ kind: 'skill', name: 'adaptation-sans-derive', reason: 'existing' }]);
    expect(conflict.errors).toEqual([{ id: 'skill:inconnu', error: 'Élément inconnu.' }]);
    expect(skills.get(dataDir, user.id).body).toBe('Contenu utilisateur conservé.');

    expect(designPack.importItems(dataDir, { items: ['skill:cycle-vie-modele-design'] }).imported).toHaveLength(1);
    packManifest.pinItem(dataDir, { pack: 'design-dna', kind: 'skill', name: 'cycle-vie-modele-design', sha256: 'e'.repeat(64), version: 1 });
    skills.remove(dataDir, 'cycle-vie-modele-design');
    const refused = designPack.importItems(dataDir, { items: ['skill:cycle-vie-modele-design'] });
    expect(refused.imported).toEqual([]);
    expect(refused.errors[0].error).toContain('Empreinte différente');
    const forced = designPack.importItems(dataDir, { items: ['skill:cycle-vie-modele-design'], allowRepin: true });
    expect(forced.imported).toHaveLength(1);
    expect(forced.errors).toEqual([]);
  });

  it('refuse un manifeste non vérifié et un élément illisible', () => {
    const blocked = vi.spyOn(packManifest, 'verifyManifest').mockReturnValueOnce({
      ok: false,
      problems: ['Empreinte modifiée : skills/scan-design-preuve.md.'],
      checked: 0,
      total: 6,
    });
    expect(() => designPack.importItems(dataDir, {})).toThrow(/Manifeste du pack invalide/);
    blocked.mockRestore();
    expect(audit.listEvents(dataDir, 100).some((event: any) => event.type === 'design_import_blocked')).toBe(true);

    const parse = vi.spyOn(skills, 'parseMarkdown').mockImplementationOnce(() => {
      throw new Error('Fichier de pack illisible');
    });
    const broken = designPack.importItems(dataDir, { items: ['skill:adaptation-sans-derive'] });
    parse.mockRestore();
    expect(broken.imported).toEqual([]);
    expect(broken.errors[0]).toMatchObject({ id: 'skill:adaptation-sans-derive', error: 'Fichier de pack illisible' });
  });

  it('enregistre les canaux IPC design:list et design:import sans nouvel outil agent', async () => {
    const handlers = new Map<string, (payload?: any) => any>();
    registerDecepticon({
      handle: (channel: string, fn: (payload?: any) => any) => handlers.set(channel, fn),
      dataDir,
      store: { getSettings: () => ({ allowedRoot: dataDir }), saveSettings: () => {} },
      requests: null,
    });
    expect(handlers.has('design:list')).toBe(true);
    expect(handlers.has('design:import')).toBe(true);
    expect(handlers.get('design:list')?.().items).toHaveLength(6);
    const imported = await handlers.get('design:import')?.({ items: ['skill:scan-design-preuve', 'command:design-dna'] });
    expect(imported.imported.map((row: any) => row.name).sort()).toEqual(['design-dna', 'scan-design-preuve']);
    expect(handlers.get('packs:pins')?.().filter((row: any) => row.pack === 'design-dna')).toHaveLength(2);
  });
});
