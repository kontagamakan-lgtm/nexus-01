/* eslint-disable @typescript-eslint/no-explicit-any */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const require = createRequire(import.meta.url);
const infisicalPack = require('../electron/infisical-pack.cjs') as any;
const packManifest = require('../electron/pack-manifest.cjs') as any;
const artifacts = require('../electron/artifacts.cjs') as any;
const audit = require('../electron/audit.cjs') as any;
const skills = require('../electron/skills.cjs') as any;
const commands = require('../electron/commands.cjs') as any;
const { registerDecepticon } = require('../electron/ipc-decepticon.cjs') as any;

const echoCrypto = {
  encrypt: async (value: string) => value,
  decrypt: async (value: string) => value,
};

let dataDir = '';

async function initDataDir(): Promise<string> {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'nexus-infisical-pack-'));
  await artifacts.init({ dir, encrypt: echoCrypto.encrypt, decrypt: echoCrypto.decrypt });
  return dir;
}

beforeEach(async () => {
  dataDir = await initDataDir();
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

describe('pack Markdown Infisical', () => {
  it('fournit 5 compétences et 2 commandes valides, sans script, avec manifeste, licence, provenance et dossier reference non importable', () => {
    const catalog = infisicalPack.list();
    expect(catalog.id).toBe('infisical');
    expect(catalog.title).toBe('Pack Infisical');
    expect(catalog.license).toBe('MIT');
    expect(catalog.version).toBe('1.0.0');
    expect(catalog.items).toHaveLength(7);
    expect(catalog.items.filter((item: any) => item.kind === 'skill').map((item: any) => item.name).sort()).toEqual([
      'infisical-agent',
      'infisical-api',
      'infisical-auto-hebergement',
      'infisical-controle-acces',
      'infisical-installation-cli',
    ]);
    expect(catalog.items.filter((item: any) => item.kind === 'command').map((item: any) => item.name).sort()).toEqual([
      'infisical-diagnostic',
      'infisical-plan',
    ]);
    expect(catalog.items.every((item: any) => item.valid && item.findings.length === 0)).toBe(true);
    expect(catalog.items.every((item: any) => /^[a-f0-9]{64}$/.test(item.sha256))).toBe(true);
    expect(catalog.manifestStatus).toEqual({ ok: true, problems: [], checked: 7, total: 7 });
    expect(catalog.attribution).toContain('Infisical/ai-skills');
    expect(catalog.attribution).toContain('MIT');
    expect(catalog.limits.maxImportItems).toBe(20);
    expect(catalog.items.filter((item: any) => item.kind === 'command').map((item: any) => item.title).sort()).toEqual([
      '/infisical-diagnostic',
      '/infisical-plan',
    ]);

    const root = infisicalPack.packRoot();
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
      'commands/infisical-diagnostic.md',
      'commands/infisical-plan.md',
      'manifest.json',
      'provenance.md',
      'reference/cli-agent.md',
      'reference/mcp-lecture-seule.md',
      'skills/infisical-agent.md',
      'skills/infisical-api.md',
      'skills/infisical-auto-hebergement.md',
      'skills/infisical-controle-acces.md',
      'skills/infisical-installation-cli.md',
    ]);
    // Aucun script exécutable, binaire ou asset dans le pack.
    expect(files.some((file: string) => /\.(?:sh|ps1|bat|cmd|exe|js|cjs|mjs|py|ts)$/i.test(file))).toBe(false);
    expect(fs.readFileSync(path.join(root, 'LICENSE'), 'utf8')).toContain('Copyright (c) 2026 Infisical Inc.');
    expect(fs.readFileSync(path.join(root, 'README.md'), 'utf8')).toContain('secrets-manager secrets export --format=json');
    expect(fs.readFileSync(path.join(root, 'README.md'), 'utf8')).toContain('exit-after-auth');
    expect(fs.readFileSync(path.join(root, 'README.md'), 'utf8')).toMatch(/ne configure(?:nt)? pas les fournisseurs de NEXUS-01/);
    expect(fs.readFileSync(path.join(root, 'reference/cli-agent.md'), 'utf8')).toContain('revoke-credentials-on-shutdown');
    expect(fs.readFileSync(path.join(root, 'reference/mcp-lecture-seule.md'), 'utf8')).toContain('INFISICAL_MASK_SECRET_VALUES=true');
  });

  it('refuse un manifeste altéré, journalise le blocage et n’importe rien', async () => {
    const catalog = infisicalPack.list();
    const tampered = {
      ...catalog.manifest,
      items: catalog.manifest.items.map((item: any, index: number) => (index === 0 ? { ...item, sha256: 'f'.repeat(64) } : item)),
    };
    expect(packManifest.verifyManifest(infisicalPack.packRoot(), tampered).ok).toBe(false);
    const spy = vi.spyOn(packManifest, 'readManifest').mockReturnValue(tampered);
    expect(() => infisicalPack.importItems(dataDir, {})).toThrow(/Manifeste du pack invalide/);
    spy.mockRestore();
    expect(skills.list(dataDir).filter((row: any) => row.source === 'infisical')).toHaveLength(0);
    expect(commands.list(dataDir).filter((row: any) => row.source === 'infisical')).toHaveLength(0);
    expect(audit.listEvents(dataDir, 200).some((event: any) => event.type === 'infisical_import_blocked')).toBe(true);
  });

  it('importe manuellement les 7 éléments avec source infisical distincte de evolution, épingles SHA-256 et audit', async () => {
    const catalog = infisicalPack.list();
    const first = infisicalPack.importItems(dataDir, {});
    expect(first.imported).toHaveLength(7);
    expect(first.skipped).toEqual([]);
    expect(first.errors).toEqual([]);
    expect(first.manifest.ok).toBe(true);

    const storedSkills = skills.list(dataDir).filter((row: any) => row.source === 'infisical');
    const storedCommands = commands.list(dataDir).filter((row: any) => row.source === 'infisical');
    expect(storedSkills.map((row: any) => row.name).sort()).toEqual([
      'infisical-agent',
      'infisical-api',
      'infisical-auto-hebergement',
      'infisical-controle-acces',
      'infisical-installation-cli',
    ]);
    expect(storedCommands.map((row: any) => row.name).sort()).toEqual(['infisical-diagnostic', 'infisical-plan']);
    expect([...storedSkills, ...storedCommands].every((row: any) => row.source !== 'evolution')).toBe(true);

    const pins = packManifest.listPins(dataDir).filter((row: any) => row.pack === 'infisical');
    expect(pins).toHaveLength(7);
    expect(catalog.items.every((item: any) => pins.some((pin: any) => (
      pin.kind === item.kind && pin.name === item.name && pin.sha256 === item.sha256
    )))).toBe(true);
    expect(audit.listEvents(dataDir, 200).some((event: any) => event.type === 'infisical_import')).toBe(true);
    expect(audit.verify(dataDir).ok).toBe(true);

    const expanded = commands.expandPrompt(dataDir, '/infisical-plan projet de production');
    expect(expanded.matched).toBe(true);
    expect(expanded.prompt).toContain('projet de production');
    expect(expanded.prompt).not.toContain('{{prompt}}');
    const diagnostic = commands.expandPrompt(dataDir, '/infisical-diagnostic jeton refusé');
    expect(diagnostic.matched).toBe(true);
    expect(diagnostic.prompt).toContain('jeton refusé');

    const second = infisicalPack.importItems(dataDir, {});
    expect(second.imported).toEqual([]);
    expect(second.skipped).toHaveLength(7);
    expect(second.skipped.every((row: any) => row.reason === 'already_imported')).toBe(true);
  });

  it('ne réécrit jamais une entrée existante d’une autre source', async () => {
    const markdown = fs.readFileSync(path.join(infisicalPack.packRoot(), 'skills/infisical-agent.md'), 'utf8');
    skills.importMarkdown(dataDir, markdown.replace('exit-after-auth', 'exit-after-auth (version locale)'), { source: 'utilisateur' });
    const result = infisicalPack.importItems(dataDir, { items: ['skill:infisical-agent'] });
    expect(result.imported).toEqual([]);
    expect(result.skipped).toEqual([{ kind: 'skill', name: 'infisical-agent', reason: 'existing' }]);
    expect(skills.list(dataDir).find((row: any) => row.name === 'infisical-agent')?.source).toBe('utilisateur');
  });

  it('enregistre les canaux infisical:list et infisical:import dans ipc-decepticon', () => {
    const handlers = new Map<string, (payload?: any) => any>();
    registerDecepticon({
      handle: (channel: string, fn: (payload?: any) => any) => handlers.set(channel, fn),
      dataDir,
      store: { getSettings: () => ({ allowedRoot: dataDir }), saveSettings: () => {} },
      requests: null,
    });
    expect(handlers.has('infisical:list')).toBe(true);
    expect(handlers.has('infisical:import')).toBe(true);
    expect(handlers.get('infisical:list')?.().items).toHaveLength(7);
    const imported = handlers.get('infisical:import')?.({ items: ['command:infisical-plan'] });
    expect(imported.imported).toHaveLength(1);
    expect(imported.imported[0].name).toBe('infisical-plan');
  });
});
