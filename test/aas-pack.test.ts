/* eslint-disable @typescript-eslint/no-explicit-any */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const require = createRequire(import.meta.url);
const aasPack = require('../electron/aas-pack.cjs') as any;
const packManifest = require('../electron/pack-manifest.cjs') as any;
const skills = require('../electron/skills.cjs') as any;
const artifacts = require('../electron/artifacts.cjs') as any;
const audit = require('../electron/audit.cjs') as any;
const { registerDecepticon } = require('../electron/ipc-decepticon.cjs') as any;

const echoCrypto = {
  encrypt: async (value: string) => value,
  decrypt: async (value: string) => value,
};

const EXPECTED_NAMES = [
  'audit-accessibilite', 'audit-extension-externe', 'boucles-bornees', 'contrats-reprise', 'evaluation-agent',
  'lecons-session', 'preuves-execution', 'rapport-evaluation', 'rapport-relai', 'redaction-competences',
  'regression-prompts', 'relais-contexte', 'shell-windows-fiable', 'suggestions-competences',
].sort();

let dataDir = '';

beforeEach(async () => {
  dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'nexus-aas-pack-'));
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

describe('pack AAS adapté', () => {
  it('liste 14 compétences françaises valides, sans script ni lien externe', () => {
    const catalog = aasPack.list();
    expect(catalog.id).toBe('aas');
    expect(catalog.items).toHaveLength(14);
    expect(catalog.items.map((item: any) => item.name).sort()).toEqual(EXPECTED_NAMES);
    expect(catalog.items.every((item: any) => item.kind === 'skill' && item.valid)).toBe(true);
    expect(catalog.items.every((item: any) => item.chars <= 12000 && item.chars > 1000)).toBe(true);
    expect(catalog.items.every((item: any) => item.description.length <= 300 && item.title !== item.name)).toBe(true);
    expect(catalog.items.every((item: any) => /^[a-f0-9]{64}$/.test(item.sha256))).toBe(true);
    expect(catalog.manifestStatus).toEqual({ ok: true, problems: [], checked: 14, total: 14 });
    expect(catalog.license).toContain('Licences mixtes');
    expect(catalog.attribution).toContain('Agentic Awesome Skills');
    expect(catalog.attribution).toContain('Apache-2.0');
    expect(catalog.items.some((item: any) => item.findings.length > 0)).toBe(false);
    expect(catalog.items.every((item: any) => !/^(sequence|reflexe|routine)-/.test(item.name))).toBe(true);

    for (const item of catalog.items) {
      const markdown = fs.readFileSync(path.join(aasPack.packRoot(), item.file), 'utf8');
      expect(markdown).toContain(`name: ${item.name}`);
      expect(markdown).toContain('description: ');
      expect(markdown).not.toMatch(/```|<\s*script|allowed-tools|GLOSSARY\.md|architecture-sketches|implementation-playbook|references\/catalog\.md|opencode|sous-agent|\bgit\b/i);
    }

    const root = aasPack.packRoot();
    const files = walk(root).map((file) => path.relative(root, file).replace(/\\/g, '/'));
    expect(files.filter((file) => !file.startsWith('skills/')).sort()).toEqual([
      'LICENSE', 'LICENSE-APACHE-2.0', 'LICENSE-MIT', 'NOTICE.md', 'manifest.json',
    ]);
    expect(files.filter((file) => file.startsWith('skills/')).every((file) => file.endsWith('.md'))).toBe(true);
    expect(files.some((file) => /\.(?:js|cjs|mjs|sh|ps1|bat|cmd|py)$/i.test(file))).toBe(false);
    expect(fs.readFileSync(path.join(root, 'LICENSE'), 'utf8')).toContain('Attribution 4.0 International');
    expect(fs.readFileSync(path.join(root, 'LICENSE-APACHE-2.0'), 'utf8')).toContain('Apache License');
    expect(fs.readFileSync(path.join(root, 'LICENSE-MIT'), 'utf8')).toContain('MIT License');
    const notice = fs.readFileSync(path.join(root, 'NOTICE.md'), 'utf8');
    for (const token of ['Apache-2.0', 'CC BY 4.0', 'CC0-1.0', 'MIT', 'writing-great-skills', 'agent-evaluation', 'skill-security-audit', 'loop-library']) {
      expect(notice).toContain(token);
    }

    const tampered = {
      ...catalog.manifest,
      items: catalog.manifest.items.map((item: any, index: number) => (index === 0 ? { ...item, sha256: 'f'.repeat(64) } : item)),
    };
    expect(packManifest.verifyManifest(root, tampered).ok).toBe(false);
  });

  it('importe les 14 compétences, pose les épingles et ignore un second import', () => {
    const catalog = aasPack.list();
    const first = aasPack.importItems(dataDir, {});
    expect(first.imported).toHaveLength(14);
    expect(first.skipped).toEqual([]);
    expect(first.errors).toEqual([]);
    expect(first.attribution).toContain('Agentic Awesome Skills');
    expect(first.manifest.ok).toBe(true);

    const stored = skills.list(dataDir).filter((row: any) => row.source === 'aas');
    expect(stored).toHaveLength(14);
    expect(stored.map((row: any) => row.name).sort()).toEqual(EXPECTED_NAMES);
    expect(skills.get(dataDir, 'evaluation-agent').body).toContain('Figer le contrat');
    expect(skills.read(dataDir, 'evaluation-agent').body).toContain('Figer le contrat');
    expect(skills.list(dataDir).find((row: any) => row.name === 'evaluation-agent').usage.reads).toBe(1);
    expect(skills.get(dataDir, 'rapport-relai').related).toContain('preuves-execution');

    const pins = packManifest.listPins(dataDir).filter((row: any) => row.pack === 'aas');
    expect(pins).toHaveLength(14);
    expect(catalog.items.every((item: any) => pins.some((pin: any) => (
      pin.kind === item.kind && pin.name === item.name && pin.sha256 === item.sha256
    )))).toBe(true);
    expect(audit.listEvents(dataDir, 100).some((event: any) => event.type === 'aas_import')).toBe(true);
    expect(audit.verify(dataDir).ok).toBe(true);

    const second = aasPack.importItems(dataDir, {});
    expect(second.imported).toEqual([]);
    expect(second.skipped).toHaveLength(14);
    expect(second.skipped.every((row: any) => row.reason === 'already_imported')).toBe(true);
  });

  it('préserve une entrée existante, signale les inconnues et refuse une épingle modifiée', () => {
    const user = skills.create(dataDir, {
      name: 'evaluation-agent',
      title: 'Version utilisateur',
      description: 'Description utilisateur conservée.',
      body: 'Contenu utilisateur conservé.',
    });
    const conflict = aasPack.importItems(dataDir, { items: ['skill:evaluation-agent', 'skill:inconnu'] });
    expect(conflict.imported).toEqual([]);
    expect(conflict.skipped).toEqual([{ kind: 'skill', name: 'evaluation-agent', reason: 'existing' }]);
    expect(conflict.errors).toEqual([{ id: 'skill:inconnu', error: 'Élément inconnu.' }]);
    expect(skills.get(dataDir, user.id).body).toBe('Contenu utilisateur conservé.');

    expect(aasPack.importItems(dataDir, { items: ['skill:redaction-competences'] }).imported).toHaveLength(1);
    packManifest.pinItem(dataDir, { pack: 'aas', kind: 'skill', name: 'redaction-competences', sha256: 'e'.repeat(64), version: 1 });
    skills.remove(dataDir, 'redaction-competences');
    const refused = aasPack.importItems(dataDir, { items: ['skill:redaction-competences'] });
    expect(refused.imported).toEqual([]);
    expect(refused.errors[0].error).toContain('Empreinte différente');
    const forced = aasPack.importItems(dataDir, { items: ['skill:redaction-competences'], allowRepin: true });
    expect(forced.imported).toHaveLength(1);
    expect(forced.errors).toEqual([]);
  });

  it('refuse un manifeste non vérifié et un élément illisible', () => {
    const blocked = vi.spyOn(packManifest, 'verifyManifest').mockReturnValueOnce({
      ok: false,
      problems: ['Empreinte modifiée : skills/redaction-competences.md.'],
      checked: 0,
      total: 14,
    });
    expect(() => aasPack.importItems(dataDir, {})).toThrow(/Manifeste du pack invalide/);
    blocked.mockRestore();
    expect(audit.listEvents(dataDir, 100).some((event: any) => event.type === 'aas_import_blocked')).toBe(true);

    const parse = vi.spyOn(skills, 'parseMarkdown').mockImplementationOnce(() => {
      throw new Error('Fichier de pack illisible');
    });
    const broken = aasPack.importItems(dataDir, { items: ['skill:audit-accessibilite'] });
    parse.mockRestore();
    expect(broken.imported).toEqual([]);
    expect(broken.errors[0]).toMatchObject({ id: 'skill:audit-accessibilite', error: 'Fichier de pack illisible' });
  });

  it('enregistre les canaux IPC aas:list et aas:import sans nouvel outil agent', async () => {
    const handlers = new Map<string, (payload?: any) => any>();
    registerDecepticon({
      handle: (channel: string, fn: (payload?: any) => any) => handlers.set(channel, fn),
      dataDir,
      store: { getSettings: () => ({ allowedRoot: dataDir }), saveSettings: () => {} },
      requests: null,
    });
    expect(handlers.has('aas:list')).toBe(true);
    expect(handlers.has('aas:import')).toBe(true);
    expect(handlers.get('aas:list')?.().items).toHaveLength(14);
    const imported = await handlers.get('aas:import')?.({ items: ['skill:redaction-competences', 'skill:evaluation-agent'] });
    expect(imported.imported.map((row: any) => row.name).sort()).toEqual(['evaluation-agent', 'redaction-competences']);
    expect(handlers.get('packs:pins')?.().filter((row: any) => row.pack === 'aas')).toHaveLength(2);
  });
});
