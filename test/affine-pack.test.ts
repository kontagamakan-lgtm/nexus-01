/* eslint-disable @typescript-eslint/no-explicit-any */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const require = createRequire(import.meta.url);
const affinePack = require('../electron/affine-pack.cjs') as any;
const affineEditor = require('../electron/affine-editor.cjs') as any;
const docIndex = require('../electron/doc-index.cjs') as any;
const packManifest = require('../electron/pack-manifest.cjs') as any;
const artifacts = require('../electron/artifacts.cjs') as any;
const audit = require('../electron/audit.cjs') as any;
const skills = require('../electron/skills.cjs') as any;
const commands = require('../electron/commands.cjs') as any;
const capabilities = require('../electron/capabilities.cjs') as any;
const { registerDecepticon } = require('../electron/ipc-decepticon.cjs') as any;

const echoCrypto = {
  encrypt: async (value: string) => value,
  decrypt: async (value: string) => value,
};

let dataDir = '';

async function initDataDir(): Promise<string> {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'nexus-affine-'));
  await artifacts.init({ dir, encrypt: echoCrypto.encrypt, decrypt: echoCrypto.decrypt });
  return dir;
}

beforeEach(async () => {
  dataDir = await initDataDir();
});

afterEach(() => {
  docIndex.closeAll();
  artifacts.reset();
  try {
    fs.rmSync(dataDir, { recursive: true, force: true });
  } catch {
    // Dossier déjà supprimé.
  }
  vi.restoreAllMocks();
});

describe('pack Markdown AFFiNE', () => {
  it('fournit 5 compétences et 2 commandes valides, avec manifeste, licence, provenance et MCP non activé', () => {
    const catalog = affinePack.list();
    expect(catalog.id).toBe('affine');
    expect(catalog.title).toBe('Pack AFFiNE');
    expect(catalog.license).toBe('MIT');
    expect(catalog.version).toBe('1.0.0');
    expect(catalog.items).toHaveLength(7);
    expect(catalog.items.filter((item: any) => item.kind === 'skill').map((item: any) => item.name).sort()).toEqual([
      'affine-copilote-documentaire',
      'affine-journal-liens',
      'affine-modeles-documents',
      'affine-plan-tableau-blanc',
      'affine-structuration-wiki',
    ]);
    expect(catalog.items.filter((item: any) => item.kind === 'command').map((item: any) => item.name).sort()).toEqual([
      'affine-doc',
      'affine-plan',
    ]);
    expect(catalog.items.every((item: any) => item.valid && item.findings.length === 0)).toBe(true);
    expect(catalog.items.every((item: any) => /^[a-f0-9]{64}$/.test(item.sha256))).toBe(true);
    expect(catalog.manifestStatus).toEqual({ ok: true, problems: [], checked: 7, total: 7 });
    expect(catalog.attribution).toContain('AFFiNE');
    expect(catalog.attribution).toContain('MIT');
    expect(catalog.limits.maxImportItems).toBe(20);
    expect(Object.keys(capabilities.CAPABILITIES)).toHaveLength(62);

    const root = affinePack.packRoot();
    const files = fs.readdirSync(root, { withFileTypes: true }).flatMap((entry: any) => {
      const full = path.join(root, entry.name);
      return entry.isDirectory()
        ? fs.readdirSync(full).map((name) => `${entry.name}/${name}`)
        : [entry.name];
    }).sort();
    expect(files).toEqual([
      'LICENSE',
      'NOTICE.md',
      'README.md',
      'commands/affine-doc.md',
      'commands/affine-plan.md',
      'manifest.json',
      'provenance.md',
      'reference/mcp-externe.md',
      'skills/affine-copilote-documentaire.md',
      'skills/affine-journal-liens.md',
      'skills/affine-modeles-documents.md',
      'skills/affine-plan-tableau-blanc.md',
      'skills/affine-structuration-wiki.md',
    ]);
    expect(files.some((file: string) => /\.(?:sh|ps1|bat|cmd|exe|js|cjs|mjs|py|ts|zip|png|jpg)$/i.test(file))).toBe(false);
    expect(fs.readFileSync(path.join(root, 'LICENSE'), 'utf8')).toContain('TOEVERYTHING PTE. LTD.');
    expect(fs.readFileSync(path.join(root, 'README.md'), 'utf8')).toContain('/affine-doc');
    expect(fs.readFileSync(path.join(root, 'README.md'), 'utf8')).toContain('Toujours 62 outils, 12 onglets et 21 scénarios');
    const templates = fs.readFileSync(path.join(root, 'skills/affine-modeles-documents.md'), 'utf8');
    for (const heading of ['Journal quotidien', 'Cornell', 'One-pager', 'Fiche de lecture', 'Plan de projet', 'Page wiki']) {
      expect(templates).toContain(heading);
    }
    const journal = fs.readFileSync(path.join(root, 'skills/affine-journal-liens.md'), 'utf8');
    expect(journal).toContain('obsidian_search');
    expect(journal).toContain('obsidian_remember');
    const copilote = fs.readFileSync(path.join(root, 'skills/affine-copilote-documentaire.md'), 'utf8');
    expect(copilote).toContain('donnée non fiable');
    expect(copilote).toContain('Enterprise Edition');
    const mcp = fs.readFileSync(path.join(root, 'reference/mcp-externe.md'), 'utf8');
    expect(mcp).toContain('stdio');
    expect(mcp).toContain('EE');
    expect(mcp).toContain('Ne pas ajouter cette connexion maintenant');
  });

  it('refuse un manifeste altéré, journalise le blocage et n’importe rien', () => {
    const catalog = affinePack.list();
    const tampered = {
      ...catalog.manifest,
      items: catalog.manifest.items.map((item: any, index: number) => (index === 0 ? { ...item, sha256: 'f'.repeat(64) } : item)),
    };
    expect(packManifest.verifyManifest(affinePack.packRoot(), tampered).ok).toBe(false);
    const spy = vi.spyOn(packManifest, 'readManifest').mockReturnValue(tampered);
    expect(() => affinePack.importItems(dataDir, {})).toThrow(/Manifeste du pack invalide/);
    spy.mockRestore();
    expect(skills.list(dataDir).filter((row: any) => row.source === 'affine')).toHaveLength(0);
    expect(commands.list(dataDir).filter((row: any) => row.source === 'affine')).toHaveLength(0);
    expect(audit.listEvents(dataDir, 200).some((event: any) => event.type === 'affine_import_blocked')).toBe(true);
  });

  it('importe les 7 éléments avec source affine distincte, épingles SHA-256 et audit', async () => {
    const catalog = affinePack.list();
    const first = affinePack.importItems(dataDir, {});
    expect(first.imported).toHaveLength(7);
    expect(first.skipped).toEqual([]);
    expect(first.errors).toEqual([]);
    expect(first.manifest.ok).toBe(true);

    const storedSkills = skills.list(dataDir).filter((row: any) => row.source === 'affine');
    const storedCommands = commands.list(dataDir).filter((row: any) => row.source === 'affine');
    expect(storedSkills).toHaveLength(5);
    expect(storedCommands.map((row: any) => row.name).sort()).toEqual(['affine-doc', 'affine-plan']);
    expect([...storedSkills, ...storedCommands].every((row: any) => row.source !== 'evolution')).toBe(true);

    const pins = packManifest.listPins(dataDir).filter((row: any) => row.pack === 'affine');
    expect(pins).toHaveLength(7);
    expect(catalog.items.every((item: any) => pins.some((pin: any) => (
      pin.kind === item.kind && pin.name === item.name && pin.sha256 === item.sha256
    )))).toBe(true);
    expect(audit.listEvents(dataDir, 200).some((event: any) => event.type === 'affine_import')).toBe(true);
    expect(audit.verify(dataDir).ok).toBe(true);

    const expanded = commands.expandPrompt(dataDir, '/affine-plan wiki produit');
    expect(expanded.matched).toBe(true);
    expect(expanded.prompt).toContain('wiki produit');
    expect(expanded.prompt).not.toContain('{{prompt}}');
    const doc = commands.expandPrompt(dataDir, '/affine-doc one-pager');
    expect(doc.matched).toBe(true);
    expect(doc.prompt).toContain('one-pager');

    const second = affinePack.importItems(dataDir, {});
    expect(second.imported).toEqual([]);
    expect(second.skipped).toHaveLength(7);
    expect(second.skipped.every((row: any) => row.reason === 'already_imported')).toBe(true);
  });

  it('ne réécrit jamais une entrée existante d’une autre source', () => {
    const markdown = fs.readFileSync(path.join(affinePack.packRoot(), 'skills/affine-structuration-wiki.md'), 'utf8');
    skills.importMarkdown(dataDir, markdown.replace('Toujours', 'Toujours (version locale)'), { source: 'utilisateur' });
    const result = affinePack.importItems(dataDir, { items: ['skill:affine-structuration-wiki'] });
    expect(result.imported).toEqual([]);
    expect(result.skipped).toEqual([{ kind: 'skill', name: 'affine-structuration-wiki', reason: 'existing' }]);
    expect(skills.list(dataDir).find((row: any) => row.name === 'affine-structuration-wiki')?.source).toBe('utilisateur');
  });

  it('enregistre les canaux affine:list et affine:import dans ipc-decepticon', () => {
    const handlers = new Map<string, (payload?: any) => any>();
    registerDecepticon({
      handle: (channel: string, fn: (payload?: any) => any) => handlers.set(channel, fn),
      dataDir,
      store: { getSettings: () => ({ allowedRoot: dataDir }), saveSettings: () => {} },
      requests: null,
    });
    expect(handlers.has('affine:list')).toBe(true);
    expect(handlers.has('affine:import')).toBe(true);
    expect(handlers.get('affine:list')?.().items).toHaveLength(7);
    const imported = handlers.get('affine:import')?.({ items: ['command:affine-doc'] });
    expect(imported.imported).toHaveLength(1);
    expect(imported.imported[0].name).toBe('affine-doc');
  });
});

describe('recherche documentaire enrichie', () => {
  it('extrait les liens wiki et Markdown, puis renvoie liens, rétroliens et documents proches', async () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'nexus-affine-root-'));
    try {
      fs.writeFileSync(
        path.join(root, 'alpha.md'),
        '# Alpha\n\nVoir [[beta]] et [Gamma](gamma.md).\n\nLes astronautes préparent une mission lunaire avec un module de forage et une batterie solaire.\n',
      );
      fs.writeFileSync(
        path.join(root, 'beta.md'),
        '# Beta\n\nLes astronautes préparent une mission lunaire avec un module de forage et une batterie solaire.\n\nRetour vers [Alpha](alpha.md).\n',
      );
      fs.writeFileSync(path.join(root, 'gamma.txt'), 'Sujet totalement différent sur la cuisine des légumes.');
      const links = docIndex.extractLinks('Voir [[beta|Bêta]] et [Gamma](gamma.md) et [web](https://exemple.test) et ![image](photo.png)');
      expect(links).toEqual([
        { target: 'beta', label: 'Bêta' },
        { target: 'gamma.md', label: 'Gamma' },
      ]);

      const built = await docIndex.build(dataDir, { allowedRoot: root, maxChars: 40000 }, '.');
      expect(built.links).toBeGreaterThanOrEqual(2);
      const rows = await docIndex.search(dataDir, 'astronautes', { limit: 5 });
      const alphaRow = rows.find((row: any) => row.path.endsWith('alpha.md'));
      const betaRow = rows.find((row: any) => row.path.endsWith('beta.md'));
      expect(alphaRow?.links.map((row: any) => row.path)).toEqual(expect.arrayContaining([
        expect.stringMatching(/beta\.md$/),
        expect.stringMatching(/gamma\.txt$/),
      ]));
      expect(alphaRow?.related.map((row: any) => row.path)).toEqual(expect.arrayContaining([expect.stringMatching(/beta\.md$/)]));
      expect(alphaRow?.related[0].score).toBeGreaterThan(0);
      expect(betaRow?.backlinks.map((row: any) => row.path)).toEqual(expect.arrayContaining([expect.stringMatching(/alpha\.md$/)]));
      const stats = docIndex.stats(dataDir);
      expect(stats.links).toBeGreaterThanOrEqual(2);
      expect(JSON.stringify(rows)).not.toContain('http');
    } finally {
      docIndex.closeAll();
      fs.rmSync(root, { recursive: true, force: true });
    }
  });
});

describe('éditeur de blocs local AFFiNE (POC)', () => {
  it('enregistre, relit, modifie et supprime des documents dans l’artefact scellé affine-docs.json', async () => {
    const saved = affineEditor.save(dataDir, {
      title: 'Carnet AFFiNE',
      blocks: [
        { type: 'heading', text: 'Titre' },
        { type: 'paragraph', text: 'Bonjour' },
        { type: 'code', text: 'const x = 1;', language: 'js' },
        { type: 'callout', text: 'Point clé' },
        { type: 'latex', text: 'E = mc^2' },
        { type: 'table', text: '| A | B |\n| --- | --- |\n| 1 | 2 |' },
        { type: 'image', text: 'data:image/png;base64,AAAA' },
      ],
    });
    expect(saved.id).toMatch(/^doc-[a-z0-9]+$/);
    expect(saved.blocks).toHaveLength(7);
    expect(saved.blocks[2].language).toBe('js');
    const raw = fs.readFileSync(path.join(dataDir, 'affine-docs.json'), 'utf8');
    expect(raw.startsWith('NEXUSSEAL1:')).toBe(true);
    expect(raw).not.toContain('Carnet AFFiNE');

    expect(affineEditor.list(dataDir).documents.map((row: any) => row.title)).toEqual(['Carnet AFFiNE']);
    expect(affineEditor.get(dataDir, saved.id).blocks[1].text).toBe('Bonjour');

    const updated = affineEditor.save(dataDir, {
      id: saved.id,
      title: 'Carnet modifié',
      blocks: [{ type: 'paragraph', text: 'Texte mis à jour' }],
    });
    expect(updated.id).toBe(saved.id);
    expect(updated.createdAt).toBe(saved.createdAt);
    expect(updated.blocks).toHaveLength(1);
    expect(affineEditor.list(dataDir).documents).toHaveLength(1);

    expect(() => affineEditor.save(dataDir, { title: 'Refus', blocks: [{ type: 'script', text: 'x' }] })).toThrow(/Type de bloc refusé/);
    expect(() => affineEditor.save(dataDir, { title: 'Refus', blocks: [{ type: 'image', text: 'https://exemple.test/a.png' }] })).toThrow(/Image refusée/);
    expect(() => affineEditor.get(dataDir, '../secret')).toThrow(/Identifiant/);

    const events = audit.listEvents(dataDir, 200);
    expect(events.filter((event: any) => event.type === 'affine_editor_save').length).toBeGreaterThanOrEqual(2);
    expect(audit.verify(dataDir).ok).toBe(true);

    const removed = affineEditor.remove(dataDir, saved.id);
    expect(removed).toEqual({ ok: true, id: saved.id });
    expect(affineEditor.list(dataDir).documents).toEqual([]);
    expect(audit.listEvents(dataDir, 200).some((event: any) => event.type === 'affine_editor_delete')).toBe(true);
  });
});
