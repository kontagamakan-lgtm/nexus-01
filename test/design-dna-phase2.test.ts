/* eslint-disable @typescript-eslint/no-explicit-any */
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const require = createRequire(import.meta.url);
const evals = require('../electron/evals.cjs') as any;
const designScenario = require('../electron/design-dna-scenario.cjs') as any;
const designPassports = require('../electron/design-passports.cjs') as any;
const artifacts = require('../electron/artifacts.cjs') as any;
const memory = require('../electron/memory.cjs') as any;
const audit = require('../electron/audit.cjs') as any;
const { registerDecepticon } = require('../electron/ipc-decepticon.cjs') as any;

const echoCrypto = {
  encrypt: async (value: string) => value,
  decrypt: async (value: string) => value,
};

const ROOT = path.resolve(__dirname, '..');
const ENGINE = path.join(ROOT, 'tools', 'design-dna-engine', 'design_engine.py');
const PYTHON = process.env.NEXUS_PYTHON || (process.platform === 'win32' ? 'python' : 'python3');

let dataDir = '';
let vaultDir = '';
let workDir = '';

beforeEach(async () => {
  dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'nexus-design-p2-'));
  vaultDir = fs.mkdtempSync(path.join(os.tmpdir(), 'nexus-design-vault-'));
  workDir = fs.mkdtempSync(path.join(os.tmpdir(), 'nexus-design-engine-'));
  await artifacts.init({ dir: dataDir, encrypt: echoCrypto.encrypt, decrypt: echoCrypto.decrypt });
});

afterEach(() => {
  artifacts.reset();
  for (const dir of [dataDir, vaultDir, workDir]) {
    try {
      fs.rmSync(dir, { recursive: true, force: true });
    } catch {
      // Dossier déjà supprimé.
    }
  }
  vi.restoreAllMocks();
});

function basePassport(overrides: Record<string, unknown> = {}) {
  return {
    name: 'Affiche NEXUS',
    version: '1.2.0',
    owner: 'Atelier',
    maturity: 'structuré',
    canvas: '1080 × 1350, affiche',
    renderer: 'Chromium 159, polices locales',
    license: 'MIT',
    source: 'Brief du 20 décembre',
    referenceHash: 'a'.repeat(64),
    model: 'Titre principal en haut, fond clair, accent cyan.',
    decisions: ['Titre ancré à gauche', 'Accent cyan réservé au bouton'],
    limits: ['Police exacte inconnue', 'Pas de mesure PDF'],
    proofs: ['Capture fournie', 'Grille observée'],
    storage: 'artifact',
    ...overrides,
  };
}

describe('phase 2 Design DNA : scénario et évaluations', () => {
  it('garde les 21 scénarios par défaut et ajoute « Fidélité visuelle » une seule fois', () => {
    const before = evals.status(dataDir).scenarios;
    expect(before).toHaveLength(21);
    expect(before.every((row: any) => row.builtin === true)).toBe(true);
    expect(before.some((row: any) => row.name === designScenario.SCENARIO_NAME)).toBe(false);

    const first = designScenario.addVisualFidelityScenario(dataDir);
    expect(first.created).toBe(true);
    expect(first.scenario.name).toBe('Design DNA - Fidélité visuelle');
    expect(first.scenario.builtin).toBe(false);
    expect(first.scenario.mustContainAll).toEqual(['observé', 'mesuré', 'déduit', 'inconnu']);
    expect(first.scenario.minChars).toBe(160);

    const second = designScenario.addVisualFidelityScenario(dataDir);
    expect(second.created).toBe(false);
    expect(second.scenario.id).toBe(first.scenario.id);

    const after = evals.status(dataDir).scenarios;
    expect(after).toHaveLength(22);
    expect(after.filter((row: any) => row.builtin === true)).toHaveLength(21);
    expect(after.filter((row: any) => row.name === designScenario.SCENARIO_NAME)).toHaveLength(1);
    expect(audit.listEvents(dataDir, 100).some((event: any) => event.type === 'eval_scenario_saved')).toBe(true);
  });

  it('applique mustContainAll dans gradeRules sans affaiblir les autres règles', () => {
    const saved = evals.saveScenario(dataDir, {
      name: 'Règles design',
      prompt: 'Décris la scène avec les quatre statuts.',
      mustContainAll: ['observé', 'mesuré', 'déduit', 'inconnu'],
      mustNotContain: 'certifié',
      minChars: 20,
    });
    expect(saved.mustContainAll).toEqual(['observé', 'mesuré', 'déduit', 'inconnu']);
    expect(evals.gradeRules(saved, 'J’ai OBSERVÉ la scène, MESURÉ le cadre, DÉDUIT un alignement et laissé INCONNU le nom de la police.').pass).toBe(true);
    const missing = evals.gradeRules(saved, 'J’ai observé la scène, mesuré le cadre et déduit un alignement.');
    expect(missing.pass).toBe(false);
    expect(missing.reason).toContain('inconnu');
    const forbidden = evals.gradeRules(saved, 'Observé, mesuré, déduit, inconnu, mais certifié conforme.');
    expect(forbidden.pass).toBe(false);
    expect(forbidden.reason).toContain('certifié');

    const fromText = evals.saveScenario(dataDir, {
      name: 'Règles texte',
      prompt: 'Réponds avec les statuts.',
      mustContainAll: 'observé, mesuré, déduit, inconnu',
      minChars: 10,
    });
    expect(fromText.mustContainAll).toEqual(['observé', 'mesuré', 'déduit', 'inconnu']);
  });
});

describe('phase 2 Design DNA : passeports de modèles', () => {
  it('enregistre dans l’artefact chiffré, masque les secrets, cherche par mots et borne les entrées', async () => {
    const secret = 'sk-abcdefghijklmnopqrstuvwx1234';
    const saved = await designPassports.save(dataDir, {}, basePassport({
      decisions: ['Titre ancré à gauche', `api_key=${secret}`],
    }));
    expect(saved.id).toMatch(/^psp-/);
    expect(saved.storage).toBe('artifact');
    expect(saved.notePath).toBe('');
    expect(saved.maturity).toBe('structuré');
    expect(saved.createdAt).toMatch(/^\d{4}-\d{2}-\d{2}T/);
    expect(JSON.stringify(saved)).not.toContain(secret);
    expect(designPassports.markdownOf(saved)).not.toContain(secret);
    expect(audit.listEvents(dataDir, 100).some((event: any) => event.type === 'design_passport_saved')).toBe(true);

    const rawFile = fs.readFileSync(designPassports.fileOf(dataDir), 'utf8');
    expect(rawFile).not.toContain(secret);
    expect(artifacts.readText(designPassports.fileOf(dataDir))).toContain('Affiche NEXUS');

    await designPassports.save(dataDir, {}, basePassport({
      name: 'Landing sobre',
      version: '0.9.0',
      maturity: 'brouillon',
      decisions: ['Unique colonne'],
      limits: ['Police inconnue'],
      proofs: [],
    }));
    const all = designPassports.list(dataDir, {}, {});
    expect(all.total).toBe(2);
    expect(all.matched).toBe(2);
    expect(all.limits.maxPassports).toBe(100);
    expect(all.obsidianEnabled).toBe(false);

    const byName = designPassports.list(dataDir, {}, { query: 'landing' });
    expect(byName.matched).toBe(1);
    expect(byName.items[0].name).toBe('Landing sobre');
    const byWords = designPassports.list(dataDir, {}, { query: 'UNIQUE inconnue' });
    expect(byWords.matched).toBe(1);
    expect(byWords.items[0].name).toBe('Landing sobre');
    const byProof = designPassports.list(dataDir, {}, { query: 'grille' });
    expect(byProof.matched).toBe(1);
    expect(byProof.items[0].name).toBe('Affiche NEXUS');
    expect(designPassports.list(dataDir, {}, { query: 'introuvable xyz' }).matched).toBe(0);
    expect(designPassports.get(dataDir, saved.id).name).toBe('Affiche NEXUS');
    expect(designPassports.get(dataDir, 'inconnu')).toBeNull();

    await expect(designPassports.save(dataDir, {}, basePassport({ name: '' }))).rejects.toThrow(/obligatoire/);
    await expect(designPassports.save(dataDir, {}, basePassport({ maturity: 'publié' }))).rejects.toThrow(/Maturité invalide/);
    await expect(designPassports.save(dataDir, {}, basePassport({ storage: 'base' }))).rejects.toThrow(/Stockage invalide/);
    await expect(designPassports.save(dataDir, {}, basePassport({ referenceHash: 'abc' }))).rejects.toThrow(/Empreinte de référence invalide/);
    await expect(designPassports.save(dataDir, {}, basePassport({ decisions: Array.from({ length: 9 }, (_, i) => `Décision ${i}`) }))).rejects.toThrow(/9|8 éléments/);
    await designPassports.save(dataDir, {}, basePassport({ name: 'Version propre' }));

    const full = {
      version: 1,
      items: Array.from({ length: 100 }, (_, index) => ({ id: `psp-${index}`, name: `Modèle ${index}`, createdAt: '2026-12-20T10:00:00.000Z' })),
    };
    artifacts.writeText(designPassports.fileOf(dataDir), JSON.stringify(full));
    await expect(designPassports.save(dataDir, {}, basePassport({ name: 'En trop' }))).rejects.toThrow(/Limite de 100/);
  });

  it('écrit aussi une note dans le cerveau Obsidian sur demande explicite', async () => {
    await expect(designPassports.save(dataDir, { obsidianEnabled: false, obsidianVault: vaultDir }, basePassport({ storage: 'obsidian' })))
      .rejects.toThrow(/Obsidian doit être activé/);
    expect(designPassports.list(dataDir, {}, {}).total).toBe(0);

    await memory.ensureVault(vaultDir);
    const settings = { obsidianEnabled: true, obsidianVault: vaultDir, brainLimitMb: 500 };
    const saved = await designPassports.save(dataDir, settings, basePassport({
      name: 'Affiche Obsidian',
      storage: 'obsidian',
      decisions: ['Décision notée'],
      limits: ['Limite notée'],
      proofs: ['Preuve notée'],
    }));
    expect(saved.storage).toBe('obsidian');
    expect(saved.notePath).toMatch(/^02_Knowledge\/.+\.md$/);
    const noteFile = path.join(vaultDir, saved.notePath);
    expect(fs.existsSync(noteFile)).toBe(true);
    const note = fs.readFileSync(noteFile, 'utf8');
    expect(note).toContain('Passeport design');
    expect(note).toContain('Affiche Obsidian');
    expect(note).toContain('Décision notée');
    expect(note).toContain('Limite notée');
    expect(note).toContain('Preuve notée');
    expect(note).toContain('#design-dna');
    const listed = designPassports.list(dataDir, settings, { query: 'obsidian' });
    expect(listed.total).toBe(1);
    expect(listed.obsidianEnabled).toBe(true);
    expect(listed.items[0].notePath).toBe(saved.notePath);
  });

  it('expose les canaux IPC design:visual-scenario, design:passports-list et design:passports-save', async () => {
    const handlers = new Map<string, (payload?: any) => any>();
    let currentSettings: Record<string, unknown> = { allowedRoot: dataDir };
    registerDecepticon({
      handle: (channel: string, fn: (payload?: any) => any) => handlers.set(channel, fn),
      dataDir,
      store: { getSettings: () => currentSettings, saveSettings: () => {} },
      requests: null,
    });
    for (const channel of ['design:visual-scenario', 'design:passports-list', 'design:passports-save']) {
      expect(handlers.has(channel)).toBe(true);
    }
    const first = handlers.get('design:visual-scenario')?.();
    const second = handlers.get('design:visual-scenario')?.();
    expect(first.created).toBe(true);
    expect(second.created).toBe(false);
    expect(evals.status(dataDir).scenarios).toHaveLength(22);

    const saved = await handlers.get('design:passports-save')?.(basePassport({ name: 'Via IPC' }));
    expect(saved.name).toBe('Via IPC');
    const listed = handlers.get('design:passports-list')?.({ query: 'via ipc' });
    expect(listed.total).toBe(1);
    expect(listed.items[0].id).toBe(saved.id);

    await memory.ensureVault(vaultDir);
    currentSettings = { allowedRoot: dataDir, obsidianEnabled: true, obsidianVault: vaultDir, brainLimitMb: 500 };
    const noted = await handlers.get('design:passports-save')?.(basePassport({ name: 'Via IPC Obsidian', storage: 'obsidian' }));
    expect(noted.notePath).toMatch(/^02_Knowledge\//);
    expect(handlers.get('design:passports-list')?.({}).obsidianEnabled).toBe(true);
  });
});

function runEngine(args: string[]) {
  const result = spawnSync(PYTHON, [ENGINE, ...args], {
    encoding: 'utf8',
    timeout: 120_000,
    cwd: workDir,
  });
  let parsed: any = null;
  try {
    parsed = result.stdout ? JSON.parse(result.stdout) : null;
  } catch {
    parsed = null;
  }
  return { status: result.status, out: parsed, stdout: result.stdout || '', stderr: result.stderr || '' };
}

function testModel(overrides: Record<string, unknown> = {}) {
  return {
    name: 'Affiche test',
    canvas: { width: 320, height: 180, background: '#ffffff' },
    nodes: [
      {
        id: 'titre', type: 'text', x: 20, y: 30, width: 280, height: 50,
        text: 'Bonjour', fontFamily: 'Arial', fontSize: 28, fontWeight: '700', color: '#111827', align: 'left',
      },
      { id: 'bande', type: 'rect', x: 0, y: 140, width: 320, height: 40, fill: '#0ea5e9', radius: 8 },
    ],
    ...overrides,
  };
}

const pythonReady = spawnSync(PYTHON, ['--version'], { encoding: 'utf8' }).status === 0;
let doctorReport: any = null;
if (pythonReady) {
  const doctor = spawnSync(PYTHON, [ENGINE, 'doctor'], { encoding: 'utf8', timeout: 120_000 });
  try {
    doctorReport = JSON.parse(doctor.stdout || '{}');
  } catch {
    doctorReport = null;
  }
}
const engineReady = Boolean(pythonReady && doctorReport?.ok);
const pythonIt = pythonReady ? it : it.skip;
const engineIt = engineReady ? it : it.skip;

describe.skipIf(!pythonReady)('adaptateur Python externe optionnel', () => {
  pythonIt('exporte un SVG valide, refuse les images distantes et hors dossier', () => {
    const modelPath = path.join(workDir, 'modele.json');
    fs.writeFileSync(modelPath, JSON.stringify(testModel()));
    const svgPath = path.join(workDir, 'modele.svg');
    const exported = runEngine(['export-svg', '--model', modelPath, '--out', svgPath]);
    expect(exported.status).toBe(0);
    expect(exported.out.ok).toBe(true);
    expect(exported.out.nodes).toBe(2);
    expect(exported.out.width).toBe(320);
    expect(exported.out.height).toBe(180);
    const svg = fs.readFileSync(svgPath, 'utf8');
    expect(svg).toContain('<svg');
    expect(svg).toContain('Bonjour');
    expect(svg).toContain('viewBox="0 0 320 180"');
    expect(svg).not.toContain('<script');
    expect(exported.out.sha256).toBe(crypto.createHash('sha256').update(svg, 'utf8').digest('hex'));

    const remote = testModel({
      nodes: [{ id: 'img', type: 'image', x: 0, y: 0, width: 20, height: 20, src: 'https://example.com/logo.png' }],
    });
    const remotePath = path.join(workDir, 'remote.json');
    fs.writeFileSync(remotePath, JSON.stringify(remote));
    const refused = runEngine(['export-svg', '--model', remotePath, '--out', path.join(workDir, 'remote.svg')]);
    expect(refused.status).toBe(2);
    expect(refused.out.ok).toBe(false);
    expect(refused.out.error).toContain('distantes');

    const traversal = testModel({
      nodes: [{ id: 'img', type: 'image', x: 0, y: 0, width: 20, height: 20, src: '../secret.png' }],
    });
    const traversalPath = path.join(workDir, 'traversal.json');
    fs.writeFileSync(traversalPath, JSON.stringify(traversal));
    const blocked = runEngine(['export-svg', '--model', traversalPath, '--out', path.join(workDir, 'traversal.svg')]);
    expect(blocked.status).toBe(2);
    expect(blocked.out.error).toContain('invalide');
    expect(fs.existsSync(path.join(workDir, 'traversal.svg'))).toBe(false);
  }, 60_000);

  engineIt('mesure, rend avec Chromium sans réseau ni JavaScript, compare les pixels et signale les différences', () => {
    const modelPath = path.join(workDir, 'modele.json');
    fs.writeFileSync(modelPath, JSON.stringify(testModel()));
    const firstPng = path.join(workDir, 'rendu-a.png');
    const rendered = runEngine(['render', '--model', modelPath, '--out', firstPng]);
    expect(rendered.status).toBe(0);
    expect(rendered.out.ok).toBe(true);
    expect(rendered.out).toMatchObject({
      width: 320, height: 180, renderer: 'playwright-chromium', networkBlocked: true, javaScriptEnabled: false,
    });
    const png = fs.readFileSync(firstPng);
    expect(png.subarray(0, 8)).toEqual(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));

    const measured = runEngine(['measure', '--image', firstPng]);
    expect(measured.status).toBe(0);
    expect(measured.out).toMatchObject({ ok: true, width: 320, height: 180, format: 'PNG', engine: 'Pillow' });
    expect(measured.out.dominantColors.length).toBeGreaterThan(0);
    expect(measured.out.dominantColors[0].hex).toMatch(/^#[0-9a-f]{6}$/);
    expect(measured.out.sha256).toBe(crypto.createHash('sha256').update(png).digest('hex'));

    const same = runEngine(['compare', '--a', firstPng, '--b', firstPng, '--fail-on-diff']);
    expect(same.status).toBe(0);
    expect(same.out).toMatchObject({
      ok: true, bytesIdentical: true, pixelsIdentical: true, dimensionsMatch: true,
      changedPixels: 0, changedRatio: 0, maxChannelDiff: 0, mae: 0, rmse: 0, status: 'pass',
    });
    expect(same.out.totalPixels).toBe(320 * 180);

    const secondModel = testModel({
      canvas: { width: 320, height: 180, background: '#0f172a' },
    });
    const secondModelPath = path.join(workDir, 'modele-b.json');
    fs.writeFileSync(secondModelPath, JSON.stringify(secondModel));
    const secondPng = path.join(workDir, 'rendu-b.png');
    expect(runEngine(['render', '--model', secondModelPath, '--out', secondPng]).status).toBe(0);
    const diff = runEngine(['compare', '--a', firstPng, '--b', secondPng]);
    expect(diff.status).toBe(0);
    expect(diff.out).toMatchObject({ ok: true, bytesIdentical: false, pixelsIdentical: false, dimensionsMatch: true, status: 'fail' });
    expect(diff.out.changedPixels).toBeGreaterThan(0);
    expect(diff.out.changedRatio).toBeGreaterThan(0);
    const strict = runEngine(['compare', '--a', firstPng, '--b', secondPng, '--fail-on-diff']);
    expect(strict.status).toBe(1);
    expect(strict.out.status).toBe('fail');
  }, 180_000);

  pythonIt('crée, vérifie et extrait un bundle .dnab sans écraser, et refuse archives ou chemins dangereux', () => {
    const modelPath = path.join(workDir, 'modele.json');
    fs.writeFileSync(modelPath, JSON.stringify(testModel()));
    const passportPath = path.join(workDir, 'passeport.json');
    fs.writeFileSync(passportPath, JSON.stringify({
      ...basePassport(), license: 'MIT', limits: ['Bundles non chiffrés'],
    }));
    const assetsDir = path.join(workDir, 'assets');
    fs.mkdirSync(path.join(assetsDir, 'images'), { recursive: true });
    const tinyPng = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAusB9Wl2nWQAAAAASUVORK5CYII=', 'base64');
    fs.writeFileSync(path.join(assetsDir, 'images', 'logo.png'), tinyPng);
    const bundlePath = path.join(workDir, 'modele.dnab');
    const bundled = runEngine([
      'bundle', '--model', modelPath, '--passport', passportPath, '--assets-dir', assetsDir, '--out', bundlePath,
    ]);
    expect(bundled.status).toBe(0);
    expect(bundled.out).toMatchObject({ ok: true, bytes: fs.statSync(bundlePath).size });
    expect(bundled.out.entries).toEqual(['manifest.json', 'assets/images/logo.png', 'model.json', 'passport.json']);
    expect(bundled.out.manifest).toMatchObject({ format: 'nexus-dnab', formatVersion: 1, license: 'MIT' });
    expect(bundled.out.manifest.files).toHaveLength(3);
    expect(bundled.out.manifest.files.every((row: any) => /^[a-f0-9]{64}$/.test(row.sha256))).toBe(true);
    expect(bundled.out.sha256).toBe(crypto.createHash('sha256').update(fs.readFileSync(bundlePath)).digest('hex'));

    const verified = runEngine(['verify-bundle', '--bundle', bundlePath]);
    expect(verified.status).toBe(0);
    expect(verified.out).toMatchObject({ ok: true, filesChecked: 3, problems: [] });

    const extracted = path.join(workDir, 'extrait');
    const unbundled = runEngine(['unbundle', '--bundle', bundlePath, '--out', extracted]);
    expect(unbundled.status).toBe(0);
    expect(unbundled.out.files).toEqual(['assets/images/logo.png', 'manifest.json', 'model.json', 'passport.json']);
    expect(fs.readFileSync(path.join(extracted, 'assets', 'images', 'logo.png'))).toEqual(tinyPng);
    expect(JSON.parse(fs.readFileSync(path.join(extracted, 'model.json'), 'utf8')).name).toBe('Affiche test');
    expect(fs.existsSync(path.join(extracted, 'manifest.json'))).toBe(true);
    const again = runEngine(['unbundle', '--bundle', bundlePath, '--out', extracted]);
    expect(again.status).toBe(2);
    expect(again.out.error).toContain('déjà présent');

    const badBundle = path.join(workDir, 'mauvais.dnab');
    fs.writeFileSync(badBundle, 'pas une archive zip');
    const bad = runEngine(['verify-bundle', '--bundle', badBundle]);
    expect(bad.status).toBe(2);
    expect(bad.out).toMatchObject({ ok: false });
    expect(bad.out.error).toContain('ZIP invalide');

    const helper = path.join(workDir, 'zip-slip.py');
    fs.writeFileSync(helper, [
      'import hashlib, json, sys, zipfile',
      'out = sys.argv[1]',
      'data = b"piege"',
      'manifest = {"format": "nexus-dnab", "formatVersion": 1, "files": [{"path": "../evil.txt", "bytes": len(data), "sha256": hashlib.sha256(data).hexdigest()}]}',
      'with zipfile.ZipFile(out, "w") as z:',
      '    z.writestr("manifest.json", json.dumps(manifest))',
      '    z.writestr("../evil.txt", data)',
    ].join('\n'));
    const evilBundle = path.join(workDir, 'piege.dnab');
    expect(spawnSync(PYTHON, [helper, evilBundle], { encoding: 'utf8' }).status).toBe(0);
    const evil = runEngine(['verify-bundle', '--bundle', evilBundle]);
    expect(evil.status).toBe(1);
    expect(evil.out.ok).toBe(false);
    expect(evil.out.problems.join(' ')).toContain('Chemin refusé');
    const evilExtract = runEngine(['unbundle', '--bundle', evilBundle, '--out', path.join(workDir, 'piege-extrait')]);
    expect(evilExtract.status).toBe(2);
    expect(fs.existsSync(path.join(workDir, 'evil.txt'))).toBe(false);
    expect(fs.existsSync(path.join(workDir, 'piege-extrait', '..', 'evil.txt'))).toBe(false);
  }, 60_000);
});
