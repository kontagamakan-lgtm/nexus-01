/* eslint-disable @typescript-eslint/no-explicit-any */
import { afterEach, describe, expect, it } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const scultaModule = require('../electron/sculta.cjs') as any;
const validate = require('../electron/validate.cjs') as any;
const toolsModule = require('../electron/tools.cjs') as any;
const capabilities = require('../electron/capabilities.cjs') as any;
const approvalModule = require('../electron/approval.cjs') as any;

const fakeCli = path.resolve(__dirname, '..', 'scripts', 'fake-sculta.cjs');
const tempDirs: string[] = [];

function tempDir(prefix = 'nexus-sculta-'): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
  tempDirs.push(dir);
  return dir;
}

function createEngine(extraEnv: Record<string, string> = {}) {
  const dir = tempDir();
  const logFile = path.join(dir, 'calls.jsonl');
  const engine = scultaModule.createSculta({
    env: {
      ...process.env,
      NEXUS_SCULTA_BIN: fakeCli,
      FAKE_SCULTA_LOG: logFile,
      ...extraEnv,
    },
  });
  return { engine, logFile };
}

function readCalls(logFile: string): string[][] {
  if (!fs.existsSync(logFile)) return [];
  return fs
    .readFileSync(logFile, 'utf8')
    .split(/\r?\n/)
    .filter(Boolean)
    .map((line) => JSON.parse(line));
}

afterEach(() => {
  for (const dir of tempDirs.splice(0)) {
    try {
      fs.rmSync(dir, { recursive: true, force: true });
    } catch {
      // Dossier temporaire déjà supprimé.
    }
  }
});

describe('Sculta externe', () => {
  it('détecte la CLI, lit la version et expose le statut', async () => {
    const { engine } = createEngine();
    const before = await engine.status({ scultaEnabled: false, scultaUnit: 'mm' });
    expect(before).toMatchObject({
      enabled: false,
      installed: true,
      version: '0.4.6',
      unit: 'mm',
      toolsReady: false,
      lastError: '',
    });
    const enabled = await engine.status({ scultaEnabled: true, scultaUnit: 'cm' });
    expect(enabled.toolsReady).toBe(true);
    expect(enabled.unit).toBe('cm');
    const report = await engine.diagnostic({ scultaEnabled: true, scultaUnit: 'mm' });
    expect(report.text).toContain('Diagnostic NEXUS-01 · Sculta (CAO 3D)');
    expect(report.text).toContain('CLI installée : oui');
  });

  it('refuse les outils quand Sculta est désactivé dans les réglages', async () => {
    const { engine } = createEngine();
    await expect(engine.evalScript({ code: 'part = box(1, 1, 1)', settings: {} })).rejects.toThrow(/désactivé/i);
    await expect(engine.test({})).resolves.toMatchObject({ ok: true, version: '0.4.6' });
  });

  it('évalue en mode strict et renvoie les invariants compacts', async () => {
    const { engine, logFile } = createEngine();
    const settings = { scultaEnabled: true, allowedRoot: tempDir(), scultaUnit: 'mm' };
    const result = await engine.evalScript({ code: 'part = box(2, 2, 2)', settings, runId: 'r1' });
    expect(result.ok).toBe(true);
    expect(result.unit).toBe('mm');
    expect(result.parts.part).toMatchObject({ watertight: true, non_manifold_edges: 0, volume: 1 });
    const call = readCalls(logFile).find((args) => args[0] === 'eval');
    expect(call).toEqual(expect.arrayContaining(['--strict', '--critique', '--json', '--unit', 'mm', '-']));
    await expect(
      engine.evalScript({ code: 'part = box(1, 1, 1)\nFAIL_STRICT', settings }),
    ).rejects.toThrow(/Maillage ouvert/);
    await expect(
      engine.evalScript({ code: 'part = FAIL', settings }),
    ).rejects.toThrow(/^script invalide$/);
  });

  it('lit la spécification et lance le lint', async () => {
    const { engine } = createEngine();
    const settings = { scultaEnabled: true, allowedRoot: tempDir(), scultaUnit: 'mm' };
    const topic = await engine.spec('deform', { settings });
    expect(topic.topic).toBe('deform');
    expect(topic.text).toContain('deform');
    const lint = await engine.lintScript({ code: 'part = box(1, 1, 1)', settings });
    expect(lint).toMatchObject({
      ok: true,
      clean: true,
      booleanApproximate: false,
      findings: [],
      contacts: [],
      warnings: [],
    });
    expect(lint.result).toMatchObject({ clean: true, findings: [], contacts: [] });
    await expect(
      engine.lintScript({ code: 'part = FAIL', settings }),
    ).rejects.toThrow(/^script invalide$/);
  });

  it('exporte uniquement dans le dossier autorisé avec la bonne extension', async () => {
    const { engine, logFile } = createEngine();
    const root = tempDir();
    const settings = { scultaEnabled: true, allowedRoot: root, scultaUnit: 'mm' };
    const exported = await engine.exportModel({
      code: 'part = box(1, 1, 1)',
      format: 'glb',
      path: 'sorties/part.glb',
      settings,
    });
    expect(exported).toMatchObject({ ok: true, path: 'sorties/part.glb', format: 'glb' });
    expect(exported.bytes).toBeGreaterThan(0);
    expect(exported.sha256).toMatch(/^[a-f0-9]{64}$/);
    expect(fs.existsSync(path.join(root, 'sorties', 'part.glb'))).toBe(true);
    const png = await engine.exportModel({
      code: 'part = box(1, 1, 1)',
      format: 'png',
      path: 'apercu.png',
      view: 'iso',
      size: 256,
      settings,
    });
    expect(png.bytes).toBeGreaterThan(0);
    const call = readCalls(logFile).filter((args) => args[0] === 'eval').at(-1) || [];
    expect(call).toEqual(expect.arrayContaining(['--render', path.join(root, 'apercu.png'), '--view', 'iso', '--size', '256', '-']));
    await expect(
      engine.exportModel({ code: 'part = box(1, 1, 1)', format: 'glb', path: '../dehors.glb', settings }),
    ).rejects.toThrow(/dossier autorisé/i);
    await expect(
      engine.exportModel({ code: 'part = box(1, 1, 1)', format: 'glb', path: 'part.stl', settings }),
    ).rejects.toThrow(/extension/i);
  });

  it('exporte avec une racine autorisée qui utilise un alias de chemin', async () => {
    const { engine } = createEngine();
    const realRoot = tempDir();
    const aliasRoot = path.join(tempDir(), 'alias');
    fs.symlinkSync(realRoot, aliasRoot, process.platform === 'win32' ? 'junction' : 'dir');
    const settings = { scultaEnabled: true, allowedRoot: aliasRoot, scultaUnit: 'mm' };
    const exported = await engine.exportModel({
      code: 'part = box(1, 1, 1)',
      format: 'glb',
      path: 'sorties/part.glb',
      settings,
    });
    expect(exported.path).toBe('sorties/part.glb');
    expect(fs.existsSync(path.join(realRoot, 'sorties', 'part.glb'))).toBe(true);

    const outside = tempDir();
    fs.symlinkSync(outside, path.join(aliasRoot, 'evasion'), process.platform === 'win32' ? 'junction' : 'dir');
    await expect(
      engine.exportModel({ code: 'part = box(1, 1, 1)', format: 'glb', path: 'evasion/hors.glb', settings }),
    ).rejects.toThrow(/lien sort du dossier autorisé/i);
  });

  it('refuse les imports hors dossier autorisé', async () => {
    const { engine } = createEngine();
    const root = tempDir();
    const settings = { scultaEnabled: true, allowedRoot: root, scultaUnit: 'mm' };
    await expect(
      engine.evalScript({ code: 'part = load("../secret.glb")', settings }),
    ).rejects.toThrow(/dossier autorisé/i);
    await expect(
      engine.evalScript({ code: 'part = load("C:/Windows/secret.glb")', settings }),
    ).rejects.toThrow(/dossier autorisé/i);
    await expect(
      engine.evalScript({ code: 'part = load("part.glb")', settings: { scultaEnabled: true, scultaUnit: 'mm' } }),
    ).rejects.toThrow(/dossier de travail autorisé/i);
  });

  it('gère checkpoint, rollback, undo et reset du script courant', async () => {
    const { engine } = createEngine();
    const settings = { scultaEnabled: true, allowedRoot: tempDir(), scultaUnit: 'mm' };
    await engine.evalScript({ code: 'part = box(1, 1, 1)', settings, runId: 'tx' });
    await engine.tx({ action: 'checkpoint', tag: 'v1', settings, runId: 'tx' });
    await engine.evalScript({ code: 'part = box(2, 2, 2)', settings, runId: 'tx' });
    const rollback = await engine.tx({ action: 'rollback', tag: 'v1', settings, runId: 'tx' });
    expect(rollback.code).toBe('part = box(1, 1, 1)');
    const undo = await engine.tx({ action: 'undo', settings, runId: 'tx' });
    expect(undo.code).toBe('part = box(2, 2, 2)');
    const reset = await engine.tx({ action: 'reset', settings, runId: 'tx' });
    expect(reset.reset).toBe(true);
    await expect(engine.tx({ action: 'undo', settings, runId: 'tx' })).rejects.toThrow(/aucun script/i);
  });

  it('valide les réglages Sculta', () => {
    expect(validate.settingsPatch({ scultaEnabled: true, scultaUnit: 'CM' })).toEqual({
      scultaEnabled: true,
      scultaUnit: 'cm',
    });
    expect(() => validate.settingsPatch({ scultaUnit: 'km' })).toThrow(/Unité Sculta invalide/);
  });

  it('classe les 62 outils et protège les exports par confirmation', async () => {
    const { engine } = createEngine();
    const root = tempDir();
    const dataDir = tempDir();
    const settings = {
      allowedRoot: root,
      scultaEnabled: true,
      scultaUnit: 'mm',
      webEnabled: false,
      browserEnabled: false,
      shellEnabled: false,
      obsidianEnabled: false,
    };
    const toolbox = toolsModule.createToolbox({
      dataDir,
      settings,
      sculta: engine,
      approval: approvalModule.createApproval({ autoApprove: () => true }),
    });
    expect(capabilities.validateCapabilities(toolbox.tools)).toEqual([]);
    expect(toolbox.tools.length).toBe(62);
    expect(capabilities.capabilitiesFor('sculta_export')).toMatchObject({ effect: 'write', scope: 'cad' });
    expect(toolsModule.requiresApproval('sculta_export', capabilities.capabilitiesFor('sculta_export'), settings, {})).toBe(true);
    expect(toolsModule.requiresApproval('sculta_eval', capabilities.capabilitiesFor('sculta_eval'), settings, {})).toBe(false);
    const evalResult = await toolbox.execute('sculta_eval', { code: 'part = box(1, 1, 1)' }, { runId: 't1', settings });
    expect(evalResult.ok).toBe(true);
    const exported = await toolbox.execute(
      'sculta_export',
      { code: 'part = box(1, 1, 1)', format: 'stl', path: 'piece.stl' },
      { runId: 't1', settings },
    );
    expect(exported.path).toBe('piece.stl');
    expect(fs.existsSync(path.join(root, 'piece.stl'))).toBe(true);
  });
});
