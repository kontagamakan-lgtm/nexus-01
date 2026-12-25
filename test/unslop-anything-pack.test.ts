// @vitest-environment jsdom
/* eslint-disable @typescript-eslint/no-explicit-any */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { act, createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import ToastProvider from '../src/components/Toast';
import ReviewPanel from '../src/components/agent/ReviewPanel';
import { installUiBridge, type UiBridge } from './helpers/ui-bridge';

const require = createRequire(import.meta.url);
const unslopPack = require('../electron/unslop-anything-pack.cjs') as any;
const packManifest = require('../electron/pack-manifest.cjs') as any;
const skills = require('../electron/skills.cjs') as any;
const commands = require('../electron/commands.cjs') as any;
const evals = require('../electron/evals.cjs') as any;
const artifacts = require('../electron/artifacts.cjs') as any;
const audit = require('../electron/audit.cjs') as any;
const capabilities = require('../electron/capabilities.cjs') as any;
const { registerDecepticon } = require('../electron/ipc-decepticon.cjs') as any;

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const ROOT = path.resolve(__dirname, '..');
const echoCrypto = {
  encrypt: async (value: string) => value,
  decrypt: async (value: string) => value,
};

const SKILLS = [
  'unslop-android',
  'unslop-anything',
  'unslop-chart',
  'unslop-ios',
  'unslop-performance',
  'unslop-profils',
  'unslop-rapport',
  'unslop-rtl',
  'unslop-stacks',
  'unslop-styles',
  'unslop-tells',
  'unslop-traitement',
  'unslop-web',
];

const COMMANDS = [
  'unslop-chart',
  'unslop-followup',
  'unslop-review',
  'unslop-scan',
  'unslop-style',
  'unslop-treat',
];

let dataDir = '';
let bridge: UiBridge | null = null;
let root: Root | null = null;
let container: HTMLDivElement | null = null;

beforeEach(async () => {
  dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'nexus-unslop-pack-'));
  await artifacts.init({ dir: dataDir, encrypt: echoCrypto.encrypt, decrypt: echoCrypto.decrypt });
});

afterEach(() => {
  if (root && container) {
    act(() => root?.unmount());
    container.remove();
  }
  root = null;
  container = null;
  delete (window as any).nexus;
  document.body.innerHTML = '';
  bridge = null;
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

async function flush(ms = 20) {
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, ms));
  });
}

describe('pack Unslop Anything', () => {
  it('liste 13 compétences et 6 commandes valides, sans script ni asset, avec licence MIT', () => {
    const catalog = unslopPack.list();
    expect(catalog.id).toBe('unslop-anything');
    expect(catalog.title).toBe('Pack Unslop Anything');
    expect(catalog.version).toBe('1.0.0');
    expect(catalog.license).toBe('MIT');
    expect(catalog.attribution).toContain('Erkam Yaman');
    expect(catalog.attribution).toContain('4.0.0');
    expect(catalog.attribution).toContain('MIT');
    expect(catalog.attribution).toContain('auto-évolution');
    expect(catalog.manifestStatus).toEqual({ ok: true, problems: [], checked: 19, total: 19 });
    expect(catalog.items).toHaveLength(19);
    expect(catalog.items.every((item: any) => item.valid && item.findings.length === 0)).toBe(true);
    expect(catalog.items.every((item: any) => /^[a-f0-9]{64}$/.test(item.sha256))).toBe(true);
    expect(catalog.items.every((item: any) => item.description.length <= 300)).toBe(true);
    expect(catalog.items.filter((item: any) => item.kind === 'skill').map((item: any) => item.name).sort()).toEqual(SKILLS);
    expect(catalog.items.filter((item: any) => item.kind === 'command').map((item: any) => item.name).sort()).toEqual(COMMANDS);
    expect(catalog.limits.maxImportItems).toBe(20);

    const packRoot = unslopPack.packRoot();
    const files = walk(packRoot).map((file) => path.relative(packRoot, file).replace(/\\/g, '/')).sort();
    expect(files).toEqual([
      'LICENSE',
      'NOTICE.md',
      'README.md',
      ...SKILLS.map((name) => `skills/${name}.md`),
      ...COMMANDS.map((name) => `commands/${name}.md`),
      'manifest.json',
      'provenance.md',
    ].sort());
    expect(files.some((file) => /\.(?:ps1|bat|cmd|js|cjs|mjs|py|exe|dll|sh|svg|png|jpe?g|webp|zip)$/i.test(file))).toBe(false);

    for (const item of catalog.items) {
      const markdown = fs.readFileSync(path.join(packRoot, item.file), 'utf8');
      expect(markdown, item.file).not.toMatch(/https?:\/\/|<script|```|allowed-tools|prompt système/i);
      expect(markdown, item.file).toContain('---');
    }
    const method = fs.readFileSync(path.join(packRoot, 'skills/unslop-anything.md'), 'utf8');
    for (const token of [
      'review', 'treat', 'style', 'scan', 'chart', 'follow-up',
      'Règles qui ne plient pas', 'auto-évolution', 'Non vérifié', 'skill_read',
      'détecteur automatique du dépôt', 'pas embarqué dans ce pack', 'Aucun outil agent n’est ajouté',
      'N’invente', 'Ne déclare jamais la performance saine sans mesure réelle',
    ]) {
      expect(method, token).toContain(token);
    }
    const tells = fs.readFileSync(path.join(packRoot, 'skills/unslop-tells.md'), 'utf8');
    for (const token of ['Friction utilisateur', 'Vérité', 'Site web dans un téléphone', 'l’ancien défaut', 'le nouveau défaut', 'Textes', 'Performance']) {
      expect(tells, token).toContain(token);
    }
    const treatment = fs.readFileSync(path.join(packRoot, 'skills/unslop-traitement.md'), 'utf8');
    for (const token of ['Lourd', 'Léger', 'Sain', 'Direction', 'Le plancher', 'Dérogations', 'Auto-contrôle avant de rendre', 'Cache le logo']) {
      expect(treatment, token).toContain(token);
    }
    const report = fs.readFileSync(path.join(packRoot, 'skills/unslop-rapport.md'), 'utf8');
    for (const token of ['Critique', 'Critiques immédiats', 'Preuves', 'Total sur 24', 'Non profilée', 'phrase de verdict', 'Enregistrer la visite']) {
      expect(report, token).toContain(token);
    }
    const styles = fs.readFileSync(path.join(packRoot, 'skills/unslop-styles.md'), 'utf8');
    for (const token of ['material-you', 'ios-native', 'monochrome', 'editorial', 'La marque reste', 'Ce qu’un style ne peut pas faire']) {
      expect(styles, token).toContain(token);
    }
    const web = fs.readFileSync(path.join(packRoot, 'skills/unslop-web.md'), 'utf8');
    for (const token of ['Deux sortes de pages', 'Le plancher web', 'Le nouveau défaut du web', 'Briques natives pour le web', 'focus-visible', 'prefers-reduced-motion']) {
      expect(web, token).toContain(token);
    }
    for (const command of COMMANDS) {
      const markdown = fs.readFileSync(path.join(packRoot, 'commands', `${command}.md`), 'utf8');
      expect(markdown, command).toContain('{{prompt}}');
      expect(markdown, command).toContain('skill_read');
      expect(markdown, command).toContain('auto-évolution');
      expect(markdown, command).toContain('NEXUS-01');
    }
    const reviewCommand = fs.readFileSync(path.join(packRoot, 'commands/unslop-review.md'), 'utf8');
    expect(reviewCommand).toContain('Ne modifie');
    expect(reviewCommand).toContain('aucun fichier de code');
    const treatCommand = fs.readFileSync(path.join(packRoot, 'commands/unslop-treat.md'), 'utf8');
    expect(treatCommand).toContain('cinq lignes de direction');
    const styleCommand = fs.readFileSync(path.join(packRoot, 'commands/unslop-style.md'), 'utf8');
    expect(styleCommand).toContain('Arrête-toi là');
    const scanCommand = fs.readFileSync(path.join(packRoot, 'commands/unslop-scan.md'), 'utf8');
    expect(scanCommand).toContain('sans ligne de note');
    const chartCommand = fs.readFileSync(path.join(packRoot, 'commands/unslop-chart.md'), 'utf8');
    expect(chartCommand).toContain('accord explicite');
    const followCommand = fs.readFileSync(path.join(packRoot, 'commands/unslop-followup.md'), 'utf8');
    expect(followCommand).toContain('->');

    const license = fs.readFileSync(path.join(packRoot, 'LICENSE'), 'utf8');
    expect(license).toContain('MIT License');
    expect(license).toContain('Copyright (c) 2026 Erkam Yaman');
    const notice = fs.readFileSync(path.join(packRoot, 'NOTICE.md'), 'utf8');
    for (const token of ['erkamyaman/unslop-anything', '4.0.0', 'd1f25976876961e35de64f3be825ae4ede28a515', 'Erkam Yaman', 'MIT', 'Éléments écartés', 'detect.js', 'dom-probe.js', 'hook.js', 'record.js']) {
      expect(notice, token).toContain(token);
    }
    const provenance = fs.readFileSync(path.join(packRoot, 'provenance.md'), 'utf8');
    for (const token of ['https://github.com/erkamyaman/unslop-anything', '4.0.0', 'e69a4c5576d1b259bbf4386857779c4d5a44a12920a3967e330659f3edf7af50', 'adaptation', 'Mise à jour manuelle', 'allowRepin', 'CC BY 4.0', 'Hallmark', 'idnd']) {
      expect(provenance, token).toContain(token);
    }
    const readme = fs.readFileSync(path.join(packRoot, 'README.md'), 'utf8');
    for (const token of ['unslop_import', 'Aucune synchronisation GitHub automatique', 'Ce qui est retiré du dépôt source', '62 outils', '12 onglets', '21 scénarios', 'auto-évolution', '/unslop-review', 'unslop-followup.md']) {
      expect(readme, token).toContain(token);
    }

    const tampered = {
      ...catalog.manifest,
      items: catalog.manifest.items.map((item: any, index: number) => (index === 0 ? { ...item, sha256: 'f'.repeat(64) } : item)),
    };
    expect(packManifest.verifyManifest(packRoot, tampered).ok).toBe(false);
  });

  it('importe les 19 éléments avec source unslop-anything, épingles SHA-256 et audit', () => {
    const first = unslopPack.importItems(dataDir, {});
    expect(first.imported).toHaveLength(19);
    expect(first.skipped).toEqual([]);
    expect(first.errors).toEqual([]);
    expect(first.attribution).toContain('Erkam Yaman');
    expect(first.manifest.ok).toBe(true);

    const storedSkills = skills.list(dataDir).filter((row: any) => row.source === 'unslop-anything');
    const storedCommands = commands.list(dataDir).filter((row: any) => row.source === 'unslop-anything');
    expect(storedSkills).toHaveLength(13);
    expect(storedCommands).toHaveLength(6);
    expect([...storedSkills, ...storedCommands].every((row: any) => row.source !== 'evolution')).toBe(true);
    expect(skills.read(dataDir, 'unslop-anything').body).toContain('Règles qui ne plient pas');
    expect(skills.promptContext(dataDir, 1200)).toContain('- unslop-anything : ');

    const pins = packManifest.listPins(dataDir).filter((row: any) => row.pack === 'unslop-anything');
    expect(pins).toHaveLength(19);
    const catalog = unslopPack.list();
    expect(catalog.items.every((item: any) => pins.some((pin: any) => (
      pin.kind === item.kind && pin.name === item.name && pin.sha256 === item.sha256
    )))).toBe(true);
    expect(audit.listEvents(dataDir, 200).some((event: any) => event.type === 'unslop_import')).toBe(true);
    expect(audit.verify(dataDir).ok).toBe(true);

    const expanded = commands.expandPrompt(dataDir, '/unslop-review accueil');
    expect(expanded.matched).toBe(true);
    expect(expanded.prompt).toContain('accueil');
    expect(expanded.prompt).not.toContain('{{prompt}}');
    const treat = commands.expandPrompt(dataDir, '/unslop-treat écran de commande');
    expect(treat.matched).toBe(true);
    expect(treat.prompt).toContain('écran de commande');
    expect(commands.get(dataDir, storedCommands[0].id).usage.runs).toBeGreaterThanOrEqual(0);

    const second = unslopPack.importItems(dataDir, {});
    expect(second.imported).toEqual([]);
    expect(second.skipped).toHaveLength(19);
    expect(second.skipped.every((row: any) => row.reason === 'already_imported')).toBe(true);
  });

  it('ne déclenche pas les commandes sur des demandes sans rapport mais les charge quand on les nomme', () => {
    unslopPack.importItems(dataDir, { items: COMMANDS.map((name) => `command:${name}`) });
    for (const prompt of [
      'Écris un poème sur la mer',
      'Calcule la moyenne de 4 et 8',
      'Quelle heure est-il à Paris ?',
      'Ouvre le fichier alpha.txt',
      'Traduis cette phrase en anglais',
      'Joue de la musique douce',
      'Bonjour, comment vas-tu ?',
      'Ajoute 5 et 7',
    ]) {
      const row = commands.promptContextInfo(dataDir, prompt, 5000);
      expect(row.auto.filter((item: any) => item.name.startsWith('unslop-')), prompt).toEqual([]);
    }
    const explicit = commands.promptContextInfo(dataDir, 'utilise unslop-review pour relire cet écran', 5000);
    expect(explicit.auto.map((item: any) => item.name)).toContain('unslop-review');
    const styleInfo = commands.promptContextInfo(dataDir, 'utilise unslop-style avec monochrome', 5000);
    expect(styleInfo.auto.map((item: any) => item.name)).toContain('unslop-style');
  });

  it('préserve une entrée existante, refuse une épingle modifiée et exige allowRepin', () => {
    const existing = skills.create(dataDir, {
      name: 'unslop-anything',
      title: 'Version auto-évolution',
      description: 'Description d’auto-évolution conservée.',
      body: 'Méthode d’auto-évolution conservée.',
    }, { source: 'evolution' });
    const conflict = unslopPack.importItems(dataDir, { items: ['skill:unslop-anything', 'skill:inconnu'] });
    expect(conflict.imported).toEqual([]);
    expect(conflict.skipped).toEqual([{ kind: 'skill', name: 'unslop-anything', reason: 'existing' }]);
    expect(conflict.errors).toEqual([{ id: 'skill:inconnu', error: 'Élément inconnu.' }]);
    expect(skills.get(dataDir, existing.id).body).toBe('Méthode d’auto-évolution conservée.');
    expect(skills.get(dataDir, existing.id).source).toBe('evolution');

    expect(unslopPack.importItems(dataDir, { items: ['command:unslop-review'] }).imported).toHaveLength(1);
    packManifest.pinItem(dataDir, { pack: 'unslop-anything', kind: 'command', name: 'unslop-review', sha256: 'e'.repeat(64), version: 1 });
    commands.remove(dataDir, 'unslop-review');
    const refused = unslopPack.importItems(dataDir, { items: ['command:unslop-review'] });
    expect(refused.imported).toEqual([]);
    expect(refused.errors[0].error).toContain('Empreinte différente');
    const forced = unslopPack.importItems(dataDir, { items: ['command:unslop-review'], allowRepin: true });
    expect(forced.imported).toHaveLength(1);
    expect(forced.errors).toEqual([]);
    expect(commands.list(dataDir).find((row: any) => row.name === 'unslop-review').source).toBe('unslop-anything');
  });

  it('refuse un manifeste non vérifié et journalise le blocage', () => {
    const blocked = vi.spyOn(packManifest, 'verifyManifest').mockReturnValueOnce({
      ok: false,
      problems: ['Empreinte modifiée : skills/unslop-anything.md.'],
      checked: 0,
      total: 19,
    });
    expect(() => unslopPack.importItems(dataDir, {})).toThrow(/Manifeste du pack invalide/);
    blocked.mockRestore();
    expect(skills.list(dataDir).filter((row: any) => row.source === 'unslop-anything')).toHaveLength(0);
    expect(commands.list(dataDir).filter((row: any) => row.source === 'unslop-anything')).toHaveLength(0);
    expect(audit.listEvents(dataDir, 200).some((event: any) => event.type === 'unslop_import_blocked')).toBe(true);
  });

  it('enregistre les canaux IPC unslop et garde 62 outils, 12 onglets et 21 scénarios', async () => {
    const handlers = new Map<string, (payload?: any) => any>();
    registerDecepticon({
      handle: (channel: string, fn: (payload?: any) => any) => handlers.set(channel, fn),
      dataDir,
      store: { getSettings: () => ({ allowedRoot: dataDir }), saveSettings: () => {} },
      requests: null,
    });
    expect(handlers.has('unslop:list')).toBe(true);
    expect(handlers.has('unslop:import')).toBe(true);
    expect(handlers.get('unslop:list')?.().items).toHaveLength(19);
    const imported = await handlers.get('unslop:import')?.({ items: ['skill:unslop-anything', 'command:unslop-treat'] });
    expect(imported.imported.map((row: any) => row.kind).sort()).toEqual(['command', 'skill']);
    expect(imported.manifest.ok).toBe(true);
    expect(handlers.get('packs:pins')?.().filter((row: any) => row.pack === 'unslop-anything')).toHaveLength(2);

    expect(Object.keys(capabilities.CAPABILITIES)).toHaveLength(62);
    const agentSource = fs.readFileSync(path.join(ROOT, 'src', 'pages', 'Agent.tsx'), 'utf8');
    const tabsBlock = agentSource.slice(agentSource.indexOf('const TABS'), agentSource.indexOf('];', agentSource.indexOf('const TABS')));
    expect(tabsBlock.match(/\{ id: '/g) || []).toHaveLength(12);
    const scenarios = evals.status(dataDir).scenarios;
    expect(scenarios).toHaveLength(21);
    expect(scenarios.every((row: any) => row.builtin === true)).toBe(true);
  });

  it('affiche le pack dans Revue et importe seulement la sélection', async () => {
    bridge = installUiBridge();
    const importMock = vi.fn(async (items: string[]) => ({
      ok: true,
      data: {
        imported: items.map((id) => ({ kind: id.split(':')[0], id: `saved-${id}`, name: id.split(':')[1] })),
        skipped: [],
        errors: [],
        attribution: 'Pack Unslop Anything',
        manifest: { ok: true, problems: [], checked: 19, total: 19 },
      },
    }));
    bridge.handlers['unslopPack.importItems'] = importMock;
    bridge.install();
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
    act(() => {
      root?.render(createElement(ToastProvider, null, createElement(ReviewPanel)));
    });
    await flush(30);

    const text = document.body.textContent || '';
    expect(text).toContain('Pack Unslop Anything (2)');
    expect(text).toContain('Erkam Yaman');
    expect(text).toContain('Méthode anti-slop : diagnostiquer et traiter une interface');
    expect(text).toContain('/unslop-review');
    expect(text).toContain('sans droit supplémentaire');
    const boxes = Array.from(document.querySelectorAll('input[type="checkbox"]'));
    const skillBox = boxes.find((input) =>
      (input.getAttribute('aria-label') || '').includes('Méthode anti-slop : diagnostiquer et traiter une interface'),
    ) as HTMLInputElement | undefined;
    const commandBox = boxes.find((input) =>
      (input.getAttribute('aria-label') || '').includes('/unslop-review'),
    ) as HTMLInputElement | undefined;
    expect(skillBox).toBeTruthy();
    expect(commandBox).toBeTruthy();
    await act(async () => { skillBox?.click(); commandBox?.click(); });
    const importButton = Array.from(document.querySelectorAll('button')).find((button) =>
      (button.textContent || '').includes('Importer la sélection (2)'),
    ) as HTMLButtonElement | undefined;
    expect(importButton).toBeTruthy();
    await act(async () => { importButton?.click(); });
    await flush(30);
    expect(importMock.mock.calls[0]?.[0]).toEqual(['skill:unslop-anything', 'command:unslop-review']);
    expect(document.body.textContent).toContain('2 importé(s), 0 ignoré(s), 0 erreur(s).');
    const skillCard = skillBox?.closest('li');
    const commandCard = commandBox?.closest('li');
    expect(skillCard?.textContent).toContain('unslop-anything : importé');
    expect(commandCard?.textContent).toContain('/unslop-review : importé');
  });
});
