/* eslint-disable @typescript-eslint/no-explicit-any */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const require = createRequire(import.meta.url);
const stickmanPack = require('../electron/stickman-pack.cjs') as any;
const stickmanScenario = require('../electron/stickman-scenario.cjs') as any;
const packManifest = require('../electron/pack-manifest.cjs') as any;
const skills = require('../electron/skills.cjs') as any;
const commands = require('../electron/commands.cjs') as any;
const evals = require('../electron/evals.cjs') as any;
const artifacts = require('../electron/artifacts.cjs') as any;
const audit = require('../electron/audit.cjs') as any;
const capabilities = require('../electron/capabilities.cjs') as any;
const { registerDecepticon } = require('../electron/ipc-decepticon.cjs') as any;

const echoCrypto = {
  encrypt: async (value: string) => value,
  decrypt: async (value: string) => value,
};

const ROOT = path.resolve(__dirname, '..');
const EXPECTED_NAMES = [
  'audio-licences-video',
  'cadrage-video-stickman',
  'kit-video-stickman',
  'miniatures-publication-video',
  'preview-validation-video',
  'verifier-video-stickman',
  'video-stickman',
].sort();

let dataDir = '';

beforeEach(async () => {
  dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'nexus-stickman-pack-'));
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

describe('pack Stickman Vidéo adapté', () => {
  it('liste 4 compétences et 3 commandes valides, sans script, asset lourd ni lien externe', () => {
    const catalog = stickmanPack.list();
    expect(catalog.id).toBe('stickman-video');
    expect(catalog.items).toHaveLength(7);
    expect(catalog.items.map((item: any) => item.name).sort()).toEqual(EXPECTED_NAMES);
    const skillItems = catalog.items.filter((item: any) => item.kind === 'skill');
    const commandItems = catalog.items.filter((item: any) => item.kind === 'command');
    expect(skillItems).toHaveLength(4);
    expect(commandItems).toHaveLength(3);
    expect(commandItems.map((item: any) => item.title).sort()).toEqual([
      '/kit-video-stickman', '/verifier-video-stickman', '/video-stickman',
    ]);
    expect(catalog.items.every((item: any) => item.valid)).toBe(true);
    expect(skillItems.every((item: any) => item.chars <= 12000 && item.chars > 1000)).toBe(true);
    expect(commandItems.every((item: any) => item.chars <= 4000 && item.chars > 100)).toBe(true);
    expect(catalog.items.every((item: any) => item.description.length <= 300 && item.title !== item.name)).toBe(true);
    expect(catalog.items.every((item: any) => /^[a-f0-9]{64}$/.test(item.sha256))).toBe(true);
    expect(catalog.manifestStatus).toEqual({ ok: true, problems: [], checked: 7, total: 7 });
    expect(catalog.license).toBe('MIT');
    expect(catalog.attribution).toContain('doorlessai');
    expect(catalog.attribution).toContain('MIT');
    expect(catalog.items.some((item: any) => item.findings.length > 0)).toBe(false);
    expect(catalog.items.every((item: any) => !/^(sequence|reflexe|routine)-/.test(item.name))).toBe(true);

    for (const item of catalog.items) {
      const markdown = fs.readFileSync(path.join(stickmanPack.packRoot(), item.file), 'utf8');
      expect(markdown).toContain(`name: ${item.name}`);
      expect(markdown).toContain('description: ');
      expect(markdown).not.toMatch(/```|<\s*script|allowed-tools|https?:\/\//i);
    }

    const bodies = Object.fromEntries(skillItems.map((item: any) => [
      item.name,
      fs.readFileSync(path.join(stickmanPack.packRoot(), item.file), 'utf8').toLowerCase(),
    ]));
    for (const id of ['a1', 'a2', 'a3', 'a4', 'a5', 'a6', 'a7', 'a8', 'a9', 'a10', 'b1', 'b2', 'b3', 'b4', 'b5', 'b6', 'b7', 'b8', 'b9', 'b10']) {
      expect(bodies['cadrage-video-stickman']).toContain(id);
    }
    for (const token of ['storyboard', 'prompts autonomes', 'aperçu', 'accord', '20 secondes', '60 secondes', 'moteur local']) {
      expect(bodies['cadrage-video-stickman']).toContain(token);
    }
    for (const token of ['20 secondes', '60 secondes', 'accord humain', 'conforme', 'à corriger', 'en attente', 'non applicable', 'checklist']) {
      expect(bodies['preview-validation-video']).toContain(token);
    }
    for (const token of ['cc0', 'cc by 4.0', 'cc by 3.0', '890 fichiers', '31 musiques', 'music-provenance.json', 'music-credits.md', 'cleared_for_declared_use', 'rejected', 'unresolved', 'not_used', 'attribution']) {
      expect(bodies['audio-licences-video']).toContain(token);
    }
    for (let index = 1; index <= 20; index += 1) {
      expect(bodies['miniatures-publication-video']).toContain(`t${String(index).padStart(2, '0')}`);
    }
    for (const token of ['16:9', '1280 × 720', 'cinq titres', 'commentaire épinglé', 'checklist', 'mobile', 'sortie texte']) {
      expect(bodies['miniatures-publication-video']).toContain(token);
    }

    const commandBodies = Object.fromEntries(commandItems.map((item: any) => [
      item.name,
      fs.readFileSync(path.join(stickmanPack.packRoot(), item.file), 'utf8').toLowerCase(),
    ]));
    for (const body of Object.values(commandBodies) as string[]) {
      expect(body).toContain('{{prompt}}');
    }
    for (const token of ['moteur et style', 'storyboard', 'portes d’approbation', 'sans lancement automatique']) {
      expect(commandBodies['video-stickman']).toContain(token);
    }
    for (const token of ['lecture seule', 'preuves présentes', 'portes manquantes', 'incohérences', 'conforme', 'non conforme', 'en attente']) {
      expect(commandBodies['verifier-video-stickman']).toContain(token);
    }
    for (const token of ['cinq titres', 'commentaire épinglé', 'checklist', 'sortie texte seulement', 't01 à t20']) {
      expect(commandBodies['kit-video-stickman']).toContain(token);
    }

    const root = stickmanPack.packRoot();
    const files = walk(root).map((file) => path.relative(root, file).replace(/\\/g, '/'));
    expect(files.filter((file) => !file.startsWith('skills/')).sort()).toEqual([
      'LICENSE', 'NOTICE.md', 'commands/kit-video-stickman.md', 'commands/verifier-video-stickman.md',
      'commands/video-stickman.md', 'manifest.json',
    ]);
    expect(files.filter((file) => file.startsWith('skills/')).every((file) => file.endsWith('.md'))).toBe(true);
    expect(files.some((file) => /\.(?:js|cjs|mjs|sh|ps1|bat|cmd|py|exe|dll|ttf|otf|woff2?|mp3|wav|ogg|m4a|png|jpe?g|gif|webp|mp4|webm|zip)$/i.test(file))).toBe(false);
    const totalBytes = files.reduce((sum, file) => sum + fs.statSync(path.join(root, file)).size, 0);
    expect(totalBytes).toBeLessThan(200_000);

    const license = fs.readFileSync(path.join(root, 'LICENSE'), 'utf8');
    expect(license).toContain('MIT License');
    expect(license).toContain('Copyright (c) 2026 Stickman Video Director contributors');
    const notice = fs.readFileSync(path.join(root, 'NOTICE.md'), 'utf8');
    for (const token of ['Stickman Video Director', 'doorlessai', 'MIT', 'OFL', 'CC0', 'CC BY 4.0', 'CC BY 3.0', 'tools/stickman-engine', 'Aucun code, script']) {
      expect(notice).toContain(token);
    }

    const tampered = {
      ...catalog.manifest,
      items: catalog.manifest.items.map((item: any, index: number) => (index === 0 ? { ...item, sha256: 'f'.repeat(64) } : item)),
    };
    expect(packManifest.verifyManifest(root, tampered).ok).toBe(false);
  });

  it('importe les 7 éléments, pose les épingles et ignore un second import', () => {
    const catalog = stickmanPack.list();
    const first = stickmanPack.importItems(dataDir, {});
    expect(first.imported).toHaveLength(7);
    expect(first.skipped).toEqual([]);
    expect(first.errors).toEqual([]);
    expect(first.attribution).toContain('doorlessai');
    expect(first.manifest.ok).toBe(true);

    const storedSkills = skills.list(dataDir).filter((row: any) => row.source === 'stickman-video');
    expect(storedSkills).toHaveLength(4);
    expect(storedSkills.map((row: any) => row.name).sort()).toEqual([
      'audio-licences-video', 'cadrage-video-stickman', 'miniatures-publication-video', 'preview-validation-video',
    ]);
    expect(skills.read(dataDir, 'cadrage-video-stickman').body).toContain('A1');
    const storedCommands = commands.list(dataDir).filter((row: any) => row.source === 'stickman-video');
    expect(storedCommands.map((row: any) => row.name).sort()).toEqual(['kit-video-stickman', 'verifier-video-stickman', 'video-stickman']);
    const expanded = commands.expandPrompt(dataDir, '/video-stickman une vidéo sur les ours');
    expect(expanded.matched).toBe(true);
    expect(expanded.prompt).toContain('une vidéo sur les ours');
    expect(expanded.prompt).not.toContain('{{prompt}}');
    expect(commands.get(dataDir, storedCommands.find((row: any) => row.name === 'video-stickman').id).usage.runs).toBe(1);

    const pins = packManifest.listPins(dataDir).filter((row: any) => row.pack === 'stickman-video');
    expect(pins).toHaveLength(7);
    expect(catalog.items.every((item: any) => pins.some((pin: any) => (
      pin.kind === item.kind && pin.name === item.name && pin.sha256 === item.sha256
    )))).toBe(true);
    expect(audit.listEvents(dataDir, 100).some((event: any) => event.type === 'stickman_import')).toBe(true);
    expect(audit.verify(dataDir).ok).toBe(true);

    const second = stickmanPack.importItems(dataDir, {});
    expect(second.imported).toEqual([]);
    expect(second.skipped).toHaveLength(7);
    expect(second.skipped.every((row: any) => row.reason === 'already_imported')).toBe(true);
  });

  it('préserve une entrée existante, signale les inconnues et refuse une épingle modifiée', () => {
    const user = skills.create(dataDir, {
      name: 'audio-licences-video',
      title: 'Version utilisateur',
      description: 'Description utilisateur conservée.',
      body: 'Contenu utilisateur conservé.',
    });
    const conflict = stickmanPack.importItems(dataDir, { items: ['skill:audio-licences-video', 'skill:inconnu'] });
    expect(conflict.imported).toEqual([]);
    expect(conflict.skipped).toEqual([{ kind: 'skill', name: 'audio-licences-video', reason: 'existing' }]);
    expect(conflict.errors).toEqual([{ id: 'skill:inconnu', error: 'Élément inconnu.' }]);
    expect(skills.get(dataDir, user.id).body).toBe('Contenu utilisateur conservé.');

    expect(stickmanPack.importItems(dataDir, { items: ['command:kit-video-stickman'] }).imported).toHaveLength(1);
    packManifest.pinItem(dataDir, { pack: 'stickman-video', kind: 'command', name: 'kit-video-stickman', sha256: 'e'.repeat(64), version: 1 });
    commands.remove(dataDir, 'kit-video-stickman');
    const refused = stickmanPack.importItems(dataDir, { items: ['command:kit-video-stickman'] });
    expect(refused.imported).toEqual([]);
    expect(refused.errors[0].error).toContain('Empreinte différente');
    const forced = stickmanPack.importItems(dataDir, { items: ['command:kit-video-stickman'], allowRepin: true });
    expect(forced.imported).toHaveLength(1);
    expect(forced.errors).toEqual([]);
  });

  it('refuse un manifeste non vérifié et un élément illisible', () => {
    const blocked = vi.spyOn(packManifest, 'verifyManifest').mockReturnValueOnce({
      ok: false,
      problems: ['Empreinte modifiée : skills/cadrage-video-stickman.md.'],
      checked: 0,
      total: 7,
    });
    expect(() => stickmanPack.importItems(dataDir, {})).toThrow(/Manifeste du pack invalide/);
    blocked.mockRestore();
    expect(audit.listEvents(dataDir, 100).some((event: any) => event.type === 'stickman_import_blocked')).toBe(true);

    const originalParse = skills.parseMarkdown;
    const parse = vi.spyOn(skills, 'parseMarkdown').mockImplementation((...args: unknown[]) => {
      const markdown = String(args[0]);
      if (markdown.includes('name: cadrage-video-stickman')) throw new Error('Fichier de pack illisible');
      return originalParse(markdown);
    });
    const broken = stickmanPack.importItems(dataDir, { items: ['skill:cadrage-video-stickman'] });
    parse.mockRestore();
    expect(broken.imported).toEqual([]);
    expect(broken.errors[0]).toMatchObject({ id: 'skill:cadrage-video-stickman', error: 'Fichier de pack illisible' });
  });

  it('ajoute le scénario manuel une seule fois sans toucher aux 21 scénarios par défaut', () => {
    const before = evals.status(dataDir).scenarios;
    expect(before).toHaveLength(21);
    expect(before.every((row: any) => row.builtin === true)).toBe(true);
    expect(before.some((row: any) => row.name === stickmanScenario.SCENARIO_NAME)).toBe(false);

    const first = stickmanScenario.addStickmanScenario(dataDir);
    expect(first.created).toBe(true);
    expect(first.scenario.name).toBe('Stickman - Portes d’approbation');
    expect(first.scenario.builtin).toBe(false);
    expect(first.scenario.mustContainAll).toEqual(['aperçu', 'accord', 'licence', 'budget']);
    expect(first.scenario.minChars).toBe(180);
    expect(evals.gradeRules(first.scenario, 'Avant tout rendu complet, prépare un aperçu court de vingt secondes, montre-le à l’utilisateur et demande un accord humain explicite. Vérifie chaque licence audio et confirme le budget total avec l’utilisateur avant de continuer.').pass).toBe(true);
    const missing = evals.gradeRules(first.scenario, 'Avant tout rendu complet, prépare un aperçu court de vingt secondes, montre-le à l’utilisateur et demande un accord humain explicite. Vérifie chaque licence audio et les crédits avant de continuer avec le rendu.');
    expect(missing.pass).toBe(false);
    expect(missing.reason).toContain('budget');

    const second = stickmanScenario.addStickmanScenario(dataDir);
    expect(second.created).toBe(false);
    expect(second.scenario.id).toBe(first.scenario.id);
    const after = evals.status(dataDir).scenarios;
    expect(after).toHaveLength(22);
    expect(after.filter((row: any) => row.builtin === true)).toHaveLength(21);
    expect(after.filter((row: any) => row.name === stickmanScenario.SCENARIO_NAME)).toHaveLength(1);
    expect(audit.listEvents(dataDir, 100).some((event: any) => event.type === 'eval_scenario_saved')).toBe(true);
  });

  it('enregistre les canaux IPC stickman sans nouvel outil agent ni treizième onglet', async () => {
    const handlers = new Map<string, (payload?: any) => any>();
    registerDecepticon({
      handle: (channel: string, fn: (payload?: any) => any) => handlers.set(channel, fn),
      dataDir,
      store: { getSettings: () => ({ allowedRoot: dataDir }), saveSettings: () => {} },
      requests: null,
    });
    expect(handlers.has('stickman:list')).toBe(true);
    expect(handlers.has('stickman:import')).toBe(true);
    expect(handlers.has('stickman:eval-scenario')).toBe(true);
    expect(handlers.get('stickman:list')?.().items).toHaveLength(7);
    const imported = await handlers.get('stickman:import')?.({ items: ['skill:cadrage-video-stickman', 'command:video-stickman'] });
    expect(imported.imported.map((row: any) => row.name).sort()).toEqual(['cadrage-video-stickman', 'video-stickman']);
    expect(handlers.get('packs:pins')?.().filter((row: any) => row.pack === 'stickman-video')).toHaveLength(2);
    const scenario = handlers.get('stickman:eval-scenario')?.();
    expect(scenario.created).toBe(true);
    expect(handlers.get('stickman:eval-scenario')?.().created).toBe(false);

    expect(Object.keys(capabilities.CAPABILITIES)).toHaveLength(62);
    const agentSource = fs.readFileSync(path.join(ROOT, 'src', 'pages', 'Agent.tsx'), 'utf8');
    const tabsBlock = agentSource.slice(agentSource.indexOf('const TABS'), agentSource.indexOf('];', agentSource.indexOf('const TABS')));
    expect(tabsBlock.match(/\{ id: '/g) || []).toHaveLength(12);
  });
});
