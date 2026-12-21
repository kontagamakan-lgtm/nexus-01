/* eslint-disable @typescript-eslint/no-explicit-any */
import { afterEach, describe, expect, it } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { createRealCrypto } from './helpers/backend-fixtures';

const require = createRequire(import.meta.url);
const scultaModule = require('../electron/sculta.cjs') as any;
const toolsModule = require('../electron/tools.cjs') as any;
const capabilities = require('../electron/capabilities.cjs') as any;
const approvalModule = require('../electron/approval.cjs') as any;
const artifacts = require('../electron/artifacts.cjs') as any;
const scultaLibrary = require('../electron/sculta-library.cjs') as any;
const memory = require('../electron/memory.cjs') as any;
const validate = require('../electron/validate.cjs') as any;
const scoring = require('../electron/scoring.cjs') as any;
const core = require('../electron/core.cjs') as any;
const storeModule = require('../electron/store.cjs') as any;

const fakeCli = path.resolve(__dirname, '..', 'scripts', 'fake-sculta.cjs');
const fakePrint = path.resolve(__dirname, '..', 'scripts', 'fake-sculta-print.cjs');
const fakeMcp = path.resolve(__dirname, '..', 'scripts', 'fake-mcp-server.cjs');
const tempDirs: string[] = [];

function tempDir(prefix = 'nexus-sculta-ext-'): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
  tempDirs.push(dir);
  return dir;
}

async function initArtifacts(dir: string) {
  const bridge = createRealCrypto();
  const state = await artifacts.init({ dir, encrypt: bridge.encrypt, decrypt: bridge.decrypt });
  expect(state).toMatchObject({ ok: true, mode: 'sealed' });
}

function createEngine() {
  const dir = tempDir();
  const engine = scultaModule.createSculta({
    env: {
      ...process.env,
      NEXUS_SCULTA_BIN: fakeCli,
      NEXUS_SCULTA_PRINT_BIN: fakePrint,
      FAKE_SCULTA_LOG: path.join(dir, 'calls.jsonl'),
      FAKE_SCULTA_PRINT_LOG: path.join(dir, 'print-calls.jsonl'),
    },
  });
  return engine;
}

function autoApproval(approved: string[] = []) {
  return approvalModule.createApproval({
    autoApprove: (request: any) => {
      approved.push(request.tool);
      return true;
    },
  });
}

afterEach(() => {
  artifacts.reset();
  for (const dir of tempDirs.splice(0)) {
    try {
      fs.rmSync(dir, { recursive: true, force: true });
    } catch {
      // Dossier temporaire déjà supprimé.
    }
  }
});

describe('Sculta phase 2 et 3', () => {
  it('produit un aperçu PNG et un plan SVG dans l’atelier sans fichier résiduel', async () => {
    const engine = createEngine();
    const settings = { scultaEnabled: true, allowedRoot: tempDir(), scultaUnit: 'mm' };
    const result = await engine.studioRun({ code: 'part = box(2, 2, 2)', settings });
    expect(result.previewDataUrl).toMatch(/^data:image\/png;base64,/);
    expect(result.blueprintDataUrl).toMatch(/^data:image\/svg\+xml;base64,/);
    const svg = Buffer.from(result.blueprintDataUrl.split(',')[1], 'base64').toString('utf8');
    expect(svg).toContain('<svg');
    expect(result.modelDataUrl).toMatch(/^data:model\/gltf-binary;base64,/);
    const glb = Buffer.from(result.modelDataUrl.split(',')[1], 'base64');
    expect(glb.toString('ascii', 0, 4)).toBe('glTF');
    expect(glb.readUInt32LE(4)).toBe(2);
    expect(glb.readUInt32LE(8)).toBe(glb.length);
    expect(result.modelBytes).toBe(glb.length);
    expect(result.modelSha256).toMatch(/^[a-f0-9]{64}$/);
    const outIndex = result.command.indexOf('--out');
    expect(outIndex).toBeGreaterThan(-1);
    expect(result.command[outIndex + 1]).toMatch(/model\.glb$/);
    expect(fs.existsSync(result.command[outIndex + 1])).toBe(false);
    expect(result.parts.part.watertight).toBe(true);
    const noModel = await engine.studioRun({ code: 'part = box(2, 2, 2)', settings, includeModel: false });
    expect(noModel.modelDataUrl).toBe('');
    expect(noModel.modelBytes).toBe(0);
    expect(noModel.command).not.toContain('--out');
    const invalid = await engine.studioRun({ code: 'part = box(2, 2, 2)\nINVALID_GLB', settings });
    expect(invalid.previewDataUrl).toMatch(/^data:image\/png;base64,/);
    expect(invalid.modelDataUrl).toBe('');
    expect(invalid.modelBytes).toBe(0);
    const huge = await engine.studioRun({ code: 'part = box(2, 2, 2)\nHUGE_GLB', settings });
    expect(huge.previewDataUrl).toMatch(/^data:image\/png;base64,/);
    expect(huge.modelDataUrl).toBe('');
    expect(huge.modelBytes).toBe(0);
    const studio = await engine.studioRun({
      code: 'part = load("../secret.glb")',
      settings,
    }).catch((err: Error) => err);
    expect(String(studio?.message || '')).toMatch(/dossier autorisé/i);
  });

  it('expose profils, audit DFM, orientation et export sculta-print avec confirmation', async () => {
    const engine = createEngine();
    const root = tempDir();
    const dataDir = tempDir();
    await initArtifacts(dataDir);
    const settings = {
      allowedRoot: root,
      scultaEnabled: true,
      scultaPrintEnabled: true,
      scultaUnit: 'mm',
      scultaPrinter: 'bambu_a1',
      scultaMaterial: 'pla',
      obsidianEnabled: false,
    };
    const approved: string[] = [];
    const toolbox = toolsModule.createToolbox({
      dataDir,
      settings,
      sculta: engine,
      approval: autoApproval(approved),
    });
    expect(capabilities.validateCapabilities(toolbox.tools)).toEqual([]);
    expect(toolbox.tools.length).toBe(62);

    const profiles = await toolbox.execute('sculta_print_profiles', {}, { runId: 'print', settings });
    expect(profiles.version).toBe('0.4.6');
    expect(profiles.printers[0].id).toBe('bambu_a1');
    expect(profiles.printers[0].multi_material_slots).toBe(4);
    expect(profiles.printers.find((row: any) => row.id === 'bambu_x1c')?.multi_material_slots).toBe(16);
    expect(profiles.materials[0].id).toBe('pla');
    expect(profiles.materials.some((row: any) => row.id === 'petg')).toBe(true);
    expect(profiles.heatInserts[0].id).toBe('m3');

    const checked = await toolbox.execute(
      'sculta_print_check',
      { code: 'part = box(10, 10, 10)', heatmap: 'impression/heat.png' },
      { runId: 'print', settings },
    );
    expect(checked.printable).toBe(true);
    expect(checked.printer).toBe('bambu_a1');
    expect(checked.report.summary.issues).toBe(0);
    expect(approved).toContain('sculta_print_check');
    expect(fs.existsSync(path.join(root, 'impression', 'heat.png'))).toBe(true);

    const failed = await toolbox.execute(
      'sculta_print_check',
      { code: 'part = box(1, 1, 1)\nFAIL_PRINT' },
      { runId: 'print', settings },
    );
    expect(failed.printable).toBe(false);
    expect(failed.exitCode).toBe(3);

    const multiCode = 'base = box(20, 20, 5) | mat("bleu", color=(0.2, 0.3, 0.8))\nlogo = box(5, 5, 1) | mat("rouge", color=(0.9, 0.2, 0.2))';
    expect(scultaModule.extractPrintMaterials(multiCode)).toEqual([
      { id: 'bleu', color: '#334DCC' },
      { id: 'rouge', color: '#E63333' },
    ]);
    const multiChecked = await toolbox.execute(
      'sculta_print_check',
      { code: multiCode },
      { runId: 'print', settings },
    );
    expect(multiChecked.printable).toBe(true);
    expect(multiChecked.amsSwaps).toBe(1);
    expect(multiChecked.purgeGrams).toBe(0.56);

    const oriented = await toolbox.execute(
      'sculta_print_orient',
      { code: 'part = box(8, 8, 8)', printer: 'bambu_a1', material: 'pla' },
      { runId: 'print', settings },
    );
    expect(oriented.ok).toBe(true);
    expect(oriented.report.best).toBeTruthy();

    const exported = await toolbox.execute(
      'sculta_print_export',
      { code: 'part = box(8, 8, 8)', format: '3mf', path: 'impression/piece.3mf', orient: true },
      { runId: 'print', settings },
    );
    expect(exported.ok).toBe(true);
    expect(exported.oriented).toBe(true);
    expect(fs.existsSync(path.join(root, 'impression', 'piece.3mf'))).toBe(true);
    expect(exported.sha256).toMatch(/^[a-f0-9]{64}$/);
    expect(approved).toContain('sculta_print_export');
    expect(exported.library.path).toBe('impression/piece.3mf');
    expect(exported.multiColor).toBe(false);

    const multiExported = await toolbox.execute(
      'sculta_print_export',
      {
        code: multiCode,
        format: '3mf',
        path: 'impression/multi.3mf',
        orient: true,
        modifiers: ['logo'],
        noThumbnail: true,
      },
      { runId: 'print', settings },
    );
    expect(multiExported).toMatchObject({
      ok: true,
      oriented: true,
      multiColor: true,
      colorSlots: 2,
      parts: 2,
      sizeMm: [20, 10, 5],
      modifiers: ['logo'],
      noThumbnail: true,
      materials: [
        { id: 'bleu', color: '#334DCC' },
        { id: 'rouge', color: '#E63333' },
      ],
    });
    expect(multiExported.colors).toEqual(expect.arrayContaining(['#334DCC', '#E63333']));
    expect(fs.existsSync(path.join(root, 'impression', 'multi.3mf'))).toBe(true);
    expect(multiExported.library.path).toBe('impression/multi.3mf');
    await expect(
      toolbox.execute(
        'sculta_print_export',
        { code: multiCode, format: 'stl', path: 'impression/multi.stl', modifiers: ['logo'] },
        { runId: 'print', settings },
      ),
    ).rejects.toThrow(/modificateurs.*3mf/i);
    await expect(
      toolbox.execute(
        'sculta_print_export',
        { code: multiCode, format: '3mf', path: 'impression/bad.3mf', modifiers: ['../logo'] },
        { runId: 'print', settings },
      ),
    ).rejects.toThrow(/modificateur invalide/i);

    await expect(
      toolbox.execute(
        'sculta_print_check',
        { code: 'part = box(1, 1, 1)', heatmap: '../dehors.png' },
        { runId: 'print', settings },
      ),
    ).rejects.toThrow(/dossier autorisé/i);
    await expect(
      toolbox.execute(
        'sculta_print_export',
        { code: 'part = box(1, 1, 1)', format: '3mf', path: 'piece.stl' },
        { runId: 'print', settings },
      ),
    ).rejects.toThrow(/extension/i);
  });

  it('garde le module sculta-print optionnel et désactivé par défaut', async () => {
    const engine = createEngine();
    const root = tempDir();
    const dataDir = tempDir();
    await initArtifacts(dataDir);
    const settings = {
      allowedRoot: root,
      scultaEnabled: true,
      scultaPrintEnabled: false,
      scultaUnit: 'mm',
    };
    const toolbox = toolsModule.createToolbox({
      dataDir,
      settings,
      sculta: engine,
      approval: autoApproval(),
    });
    const status = await engine.status(settings);
    expect(status.printInstalled).toBe(true);
    expect(status.printEnabled).toBe(false);
    expect(status.printToolsReady).toBe(false);
    const enabledStatus = await engine.status({ ...settings, scultaPrintEnabled: true });
    expect(enabledStatus.printEnabled).toBe(true);
    expect(enabledStatus.printToolsReady).toBe(true);
    const diagnostic = await engine.diagnostic(settings);
    expect(diagnostic.text).toContain('Module impression 3D : désactivé');

    await expect(engine.printProfiles({ settings })).rejects.toThrow(/module d’impression 3D sculta-print est désactivé/);
    await expect(
      toolbox.execute('sculta_print_profiles', {}, { runId: 'print', settings }),
    ).rejects.toThrow(/module d’impression 3D sculta-print est désactivé/);
    await expect(
      toolbox.execute('sculta_print_check', { code: 'part = box(1, 1, 1)' }, { runId: 'print', settings }),
    ).rejects.toThrow(/module d’impression 3D sculta-print est désactivé/);
    await expect(
      toolbox.execute(
        'sculta_print_export',
        { code: 'part = box(1, 1, 1)', format: '3mf', path: 'impression/off.3mf' },
        { runId: 'print', settings },
      ),
    ).rejects.toThrow(/module d’impression 3D sculta-print est désactivé/);
    expect(fs.existsSync(path.join(root, 'impression', 'off.3mf'))).toBe(false);
    expect(validate.settingsPatch({ scultaPrintEnabled: true })).toEqual({ scultaPrintEnabled: true });
    expect(validate.settingsPatch({ scultaPrintEnabled: false })).toEqual({ scultaPrintEnabled: false });
  });

  it('classe les exports et les modèles dans la bibliothèque et le cerveau Obsidian', async () => {
    const engine = createEngine();
    const root = tempDir();
    const dataDir = tempDir();
    const brainDir = tempDir();
    await initArtifacts(dataDir);
    const png = 'data:image/png;base64,' + Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]).toString('base64');
    const svg = 'data:image/svg+xml;base64,' + Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><rect width="4" height="4"/></svg>').toString('base64');
    const settings = {
      allowedRoot: root,
      scultaEnabled: true,
      scultaUnit: 'mm',
      obsidianEnabled: true,
      obsidianVault: brainDir,
      brainLimitMb: 500,
    };
    const note = await memory.rememberModel(settings, {
      title: 'Boîte de test',
      script: 'boite = box(20, 10, 5)',
      format: 'glb',
      path: 'boite.glb',
      previewDataUrl: png,
      blueprintDataUrl: svg,
    });
    expect(note.written).toBe(true);
    const modelsDir = path.join(brainDir, '03_Modeles');
    const files = fs.readdirSync(modelsDir);
    expect(files.some((file) => file.endsWith('.md'))).toBe(true);
    expect(files.some((file) => file.endsWith('.sculta'))).toBe(true);
    expect(files.some((file) => file.endsWith('.png'))).toBe(true);
    expect(files.some((file) => file.endsWith('.svg'))).toBe(true);
    const noteFile = files.find((file) => file.endsWith('.md')) || '';
    const body = fs.readFileSync(path.join(modelsDir, noteFile), 'utf8');
    expect(body).toContain('```sculta');
    expect(body).toContain('![[');
    expect(body).toContain('.png]]');
    expect(body).toContain('.svg]]');
    expect(body).toContain('.sculta]]');
    const index = fs.readFileSync(path.join(brainDir, '00_CORTEX_INDEX.md'), 'utf8');
    expect(index).toContain('## Modèles');
    expect(index).toContain('modele-boite-de-test');

    const toolbox = toolsModule.createToolbox({
      dataDir,
      settings,
      sculta: engine,
      approval: autoApproval(),
    });
    const exported = await toolbox.execute(
      'sculta_export',
      { code: 'piece = box(5, 5, 5)', format: 'png', path: 'exports/piece.png' },
      { runId: 'lib', settings },
    );
    expect(exported.brain.written).toBe(true);
    const entries = scultaLibrary.list(dataDir, 10);
    expect(entries.length).toBeGreaterThanOrEqual(1);
    expect(entries[0].brainPath).toContain('03_Modeles');
    expect(entries[0].previewDataUrl).toMatch(/^data:image\/png;base64,/);
  });

  it('note les scripts CAO par la géométrie Sculta lors de la comparaison multi-modèles', async () => {
    const engine = createEngine();
    const settings = {
      autoJudge: true,
      scultaEnabled: true,
      allowedRoot: tempDir(),
      scultaUnit: 'mm',
    };
    const store = { getSettings: () => settings, listModels: () => [] };
    const candidates = [
      {
        model_id: 'a',
        name: 'Alpha',
        output: '```sculta\npart = box(2, 2, 2)\n```',
        latency_ms: 50,
        tokens: 20,
      },
      {
        model_id: 'b',
        name: 'Beta',
        output: '```sculta\npart = box(2, 2, 2)\nFAIL_STRICT\n```',
        latency_ms: 20,
        tokens: 20,
      },
      { model_id: 'c', name: 'Gamma', output: 'Je ne sais pas.', latency_ms: 5, tokens: 5 },
    ];
    const ranked = await core.rankResponses(store, 'Crée un cube 3D', candidates, { sculta: engine });
    expect(ranked.judge).toBeNull();
    expect(ranked.scored.every((row: any) => row.score_source === 'geometrique')).toBe(true);
    const byId = new Map(ranked.scored.map((row: any) => [row.model_id, row.score]));
    expect(Number(byId.get('a'))).toBeGreaterThan(Number(byId.get('c')));
    expect(Number(byId.get('c'))).toBeGreaterThan(Number(byId.get('b')));
    expect(ranked.scored.every((row: any) => row.judge_model === 'Sculta')).toBe(true);

    expect(scoring.extractScultaScript('```sculta\npart = box(1, 1, 1)\n```')).toBe('part = box(1, 1, 1)');
    expect(
      scoring.geometricScore({
        ok: true,
        parts: {
          part: {
            watertight: true,
            non_manifold_edges: 0,
            boundary_edges: 0,
            consistent_winding: true,
            degenerate_faces: 0,
            nan_verts: 0,
            volume: 8,
            size: [2, 2, 2],
            bbox_min: [0, 0, 0],
            bbox_max: [2, 2, 2],
          },
        },
        warnings: [],
      }),
    ).toBeGreaterThan(0.9);
  });

  it('mesure étanchéité, dimensions et défauts et compare les scripts en mode 3D explicite', async () => {
    const engine = createEngine();
    expect(scoring.parseTargetDimensions('cube de 20 mm', 'mm')).toEqual([20, 20, 20]);
    expect(scoring.parseTargetDimensions('2 x 3 x 4 cm', 'mm')).toEqual([20, 30, 40]);
    expect(scoring.parseTargetDimensions('20 × 30 × 40 mm', 'cm')).toEqual([2, 3, 4]);
    expect(scoring.parseTargetDimensions('aucune dimension', 'mm')).toBeNull();

    const good = scoring.geometricMetrics(
      {
        ok: true,
        parts: {
          piece: {
            watertight: true,
            non_manifold_edges: 0,
            boundary_edges: 0,
            consistent_winding: true,
            degenerate_faces: 0,
            nan_verts: 0,
            volume: 8,
            size: [2, 2, 2],
          },
        },
        warnings: [],
      },
      { unit: 'mm', targetDimensions: [2, 2, 2] },
    );
    expect(good).toMatchObject({
      evaluated: true,
      watertight: true,
      dimensions: [2, 2, 2],
      defects: [],
      dimensionError: 0,
    });
    expect(good.score).toBeGreaterThan(0.9);
    const mismatch = scoring.geometricMetrics(
      {
        ok: true,
        parts: {
          piece: {
            watertight: true,
            non_manifold_edges: 0,
            boundary_edges: 0,
            consistent_winding: true,
            degenerate_faces: 0,
            nan_verts: 0,
            volume: 8,
            size: [2, 2, 2],
          },
        },
        warnings: [],
      },
      { unit: 'mm', targetDimensions: [10, 10, 10] },
    );
    expect(mismatch.dimensionError).toBeGreaterThan(0.5);
    expect(mismatch.score).toBeLessThan(good.score);
    const broken = scoring.geometricMetrics({
      ok: true,
      parts: {
        piece: {
          watertight: false,
          boundary_edges: 2,
          non_manifold_edges: 1,
          degenerate_faces: 1,
          size: [0, 1, 1],
        },
      },
      warnings: ['WT=OPEN'],
    });
    expect(broken.watertight).toBe(false);
    expect(broken.defects.join(' ')).toContain('non étanche');
    expect(broken.defects.join(' ')).toContain('non-manifold');
    expect(broken.dimensions).toBeNull();
    expect(broken.warnings).toEqual(['WT=OPEN']);

    const settings = {
      autoJudge: true,
      scultaEnabled: true,
      allowedRoot: tempDir(),
      scultaUnit: 'mm',
    };
    const store = { getSettings: () => settings, listModels: () => [] };
    const candidates = [
      { model_id: 'a', name: 'Alpha', output: '```sculta\npiece = box(2, 5, 2)\n```', latency_ms: 50, tokens: 20 },
      { model_id: 'b', name: 'Beta', output: '```sculta\npiece = box(2, 2, 2)\nFAIL_STRICT\n```', latency_ms: 20, tokens: 20 },
      { model_id: 'c', name: 'Gamma', output: 'Je ne sais pas.', latency_ms: 5, tokens: 5 },
    ];
    const ranked = await core.rankResponses(store, 'Cube 2 × 5 × 2 mm', candidates, {
      sculta: engine,
      comparison3d: true,
    });
    expect(ranked.judge).toBeNull();
    expect(ranked.scored).toHaveLength(3);
    expect(ranked.scored.every((row: any) => row.score_source === 'geometrique')).toBe(true);
    const byId = new Map(ranked.scored.map((row: any) => [row.model_id, row]));
    const alpha: any = byId.get('a');
    const beta: any = byId.get('b');
    const gamma: any = byId.get('c');
    expect(alpha.geometric).toMatchObject({
      scriptFound: true,
      evaluated: true,
      watertight: true,
      dimensions: [1, 1, 1],
      targetDimensions: [2, 5, 2],
      defects: [],
    });
    expect(alpha.geometric.dimensionError).toBeGreaterThan(0.5);
    expect(beta.geometric.defects.join(' ')).toMatch(/Évaluation Sculta impossible/);
    expect(gamma.geometric.scriptFound).toBe(false);
    expect(gamma.geometric.defects.join(' ')).toMatch(/Aucun script Sculta-Pipe/);
    expect(alpha.score).toBeGreaterThan(gamma.score);
    expect(gamma.score).toBeGreaterThan(beta.score);
  });

  it('force le script Sculta dans Console et Chat et enregistre les mesures 3D', async () => {
    const engine = createEngine();
    const dir = tempDir('nexus-compare3d-');
    const root = tempDir();
    const bridge = createRealCrypto();
    const store = storeModule;
    await store.init({ dir, encrypt: bridge.encrypt, decrypt: bridge.decrypt });
    store.saveSettings({
      baseUrl: 'https://api.openai.com/v1',
      apiKey: 'cle-de-test',
      scultaEnabled: true,
      scultaUnit: 'cm',
      allowedRoot: root,
      autoJudge: true,
      maxParallel: 4,
      obsidianEnabled: false,
    });
    store.createModel({ name: 'Alpha', provider: 'Test', api_model: 'alpha', temperature: 0.4 });
    store.createModel({ name: 'Beta', provider: 'Test', api_model: 'beta', temperature: 0.4 });
    const calls: { model: string; system: string }[] = [];
    const requests = {
      chat: async ({ model, messages }: any) => {
        const system = String(messages?.find((row: any) => row.role === 'system')?.content || '');
        calls.push({ model, system });
        const content = model === 'beta'
          ? '```sculta\npiece = box(1, 1, 1)\nFAIL_STRICT\n```'
          : '```sculta\npiece = box(1, 1, 1)\n```';
        return { content, latency_ms: 5, tokens: 12 };
      },
    };
    const taskResult = await core.runTask(
      store,
      { prompt: 'Cube 1 × 1 × 1 cm', runId: 'cmp3d-task', comparison3d: true },
      { requests, sculta: engine },
    );
    expect(calls).toHaveLength(2);
    expect(calls.map((row) => row.model).sort()).toEqual(['alpha', 'beta']);
    expect(calls.every((row) => row.system.includes('Mode comparaison 3D Sculta'))).toBe(true);
    expect(calls.every((row) => row.system.includes('Dimensions cibles à respecter : 1 × 1 × 1 cm'))).toBe(true);
    expect(taskResult.task).toMatchObject({
      comparison_mode: '3d',
      score_source: 'geometrique',
      best_model: 'Alpha',
      target_dimensions: [1, 1, 1],
    });
    expect(taskResult.task.consensus_response).toContain('piece = box(1, 1, 1)');
    expect(taskResult.ranking_note).toContain('Comparaison 3D');
    const alpha = taskResult.results.find((row: any) => row.name === 'Alpha');
    const beta = taskResult.results.find((row: any) => row.name === 'Beta');
    expect(alpha).toMatchObject({ chosen: true, score_source: 'geometrique' });
    expect(alpha.geometric).toMatchObject({
      watertight: true,
      dimensions: [1, 1, 1],
      unit: 'cm',
      targetDimensions: [1, 1, 1],
      defects: [],
    });
    expect(beta.chosen).toBe(false);
    expect(beta.geometric.defects.join(' ')).toContain('Évaluation Sculta impossible');

    const chatResult = await core.runChat(
      store,
      { message: 'Cube 1 × 1 × 1 cm', runId: 'cmp3d-chat', comparison3d: true },
      { requests, sculta: engine },
    );
    expect(chatResult.agentMsg).toMatchObject({
      comparison_mode: '3d',
      score_source: 'geometrique',
      target_dimensions: [1, 1, 1],
    });
    expect(chatResult.agentMsg.content).toContain('piece = box(1, 1, 1)');
    const chatAlpha = chatResult.results.find((row: any) => row.name === 'Alpha');
    expect(chatAlpha.geometric).toMatchObject({ watertight: true, dimensions: [1, 1, 1] });
    expect(calls).toHaveLength(4);
    await store.flush();
  });

  it('plafonne la comparaison 3D à maxParallel avec au moins deux modèles', async () => {
    const engine = createEngine();
    const dir = tempDir('nexus-compare3d-limit-');
    const root = tempDir();
    const bridge = createRealCrypto();
    const store = storeModule;
    await store.init({ dir, encrypt: bridge.encrypt, decrypt: bridge.decrypt });
    store.saveSettings({
      baseUrl: 'https://api.openai.com/v1',
      apiKey: 'cle-de-test',
      scultaEnabled: true,
      scultaUnit: 'mm',
      allowedRoot: root,
      autoJudge: false,
      maxParallel: 2,
      obsidianEnabled: false,
    });
    for (const name of ['Alpha', 'Beta', 'Gamma', 'Delta']) {
      store.createModel({ name, provider: 'Test', api_model: name.toLowerCase(), temperature: 0.4 });
    }
    const calls: string[] = [];
    const requests = {
      chat: async ({ model }: any) => {
        calls.push(model);
        return {
          content: '```sculta\npiece = box(1, 1, 1)\n```',
          latency_ms: 5,
          tokens: 12,
        };
      },
    };

    const taskResult = await core.runTask(
      store,
      { prompt: 'Cube 1 × 1 × 1 mm', runId: 'cmp3d-limit-task', comparison3d: true },
      { requests, sculta: engine },
    );
    expect(calls).toHaveLength(2);
    expect(new Set(calls).size).toBe(2);
    expect(taskResult.results).toHaveLength(2);
    expect(taskResult.results.every((row: any) => row.score_source === 'geometrique')).toBe(true);

    calls.length = 0;
    store.saveSettings({ maxParallel: 1 });
    const chatResult = await core.runChat(
      store,
      { message: 'Cube 1 × 1 × 1 mm', runId: 'cmp3d-limit-chat', comparison3d: true },
      { requests, sculta: engine },
    );
    expect(calls).toHaveLength(2);
    expect(new Set(calls).size).toBe(2);
    expect(chatResult.results).toHaveLength(2);
    expect(chatResult.results.every((row: any) => row.score_source === 'geometrique')).toBe(true);
    await store.flush();
  });

  it('configure et appelle un serveur MCP externe avec confirmation', async () => {
    const dataDir = tempDir();
    await initArtifacts(dataDir);
    const settings = {
      allowedRoot: tempDir(),
      scultaEnabled: false,
      mcpServers: JSON.stringify([
        { name: 'fake', command: fakeMcp, args: [], enabled: true },
        { name: 'off', command: fakeMcp, args: [], enabled: false },
      ]),
    };
    const approved: string[] = [];
    const toolbox = toolsModule.createToolbox({
      dataDir,
      settings,
      approval: autoApproval(approved),
    });
    expect(toolbox.tools.length).toBe(62);
    expect(capabilities.validateCapabilities(toolbox.tools)).toEqual([]);
    expect(toolsModule.requiresApproval('mcp_call_tool', capabilities.capabilitiesFor('mcp_call_tool'), settings, {})).toBe(true);
    expect(toolsModule.requiresApproval('mcp_list_tools', capabilities.capabilitiesFor('mcp_list_tools'), settings, {})).toBe(false);

    const servers = await toolbox.execute('mcp_list_tools', {}, { runId: 'mcp', settings });
    expect(servers.servers.map((row: any) => row.name)).toEqual(['fake', 'off']);
    const listed = await toolbox.execute('mcp_list_tools', { server: 'fake' }, { runId: 'mcp', settings });
    expect(listed.tools.map((row: any) => row.name)).toEqual(expect.arrayContaining(['echo', 'fail']));
    expect(listed.tools[0].inputSchema).toBeTruthy();

    const called = await toolbox.execute(
      'mcp_call_tool',
      { server: 'fake', tool: 'echo', arguments: { message: 'bonjour' } },
      { runId: 'mcp', settings },
    );
    expect(called.ok).toBe(true);
    expect(called.text).toContain('echo:');
    expect(called.text).toContain('bonjour');
    expect(approved).toContain('mcp_call_tool');

    const failed = await toolbox.execute(
      'mcp_call_tool',
      { server: 'fake', tool: 'fail', arguments: {} },
      { runId: 'mcp', settings },
    );
    expect(failed.ok).toBe(false);
    expect(failed.isError).toBe(true);

    await expect(
      toolbox.execute('mcp_call_tool', { server: 'off', tool: 'echo', arguments: {} }, { runId: 'mcp', settings }),
    ).rejects.toThrow(/inconnu ou désactivé/i);
    await expect(
      toolbox.execute('mcp_call_tool', { server: 'fake', tool: 'inconnu', arguments: {} }, { runId: 'mcp', settings }),
    ).rejects.toThrow(/Erreur MCP/);
  });

  it('valide les réglages d’impression et la configuration MCP', () => {
    expect(validate.settingsPatch({ scultaPrinter: 'bambu_a1', scultaMaterial: 'pla' })).toEqual({
      scultaPrinter: 'bambu_a1',
      scultaMaterial: 'pla',
    });
    expect(validate.settingsPatch({ scultaPrintEnabled: true })).toEqual({ scultaPrintEnabled: true });
    expect(() => validate.settingsPatch({ scultaPrinter: '../x' })).toThrow(/Profil d’impression/);
    const cleaned = validate.settingsPatch({
      mcpServers: JSON.stringify([{ name: 'sculta', command: 'node', args: ['serveur.js'], enabled: true }]),
    });
    expect(JSON.parse(cleaned.mcpServers)).toEqual([
      { name: 'sculta', command: 'node', args: ['serveur.js'], enabled: true },
    ]);
    expect(validate.settingsPatch({ mcpServers: '' }).mcpServers).toBe('[]');
    expect(() => validate.settingsPatch({ mcpServers: '{invalide' })).toThrow(/JSON invalide/);
    expect(() =>
      validate.settingsPatch({
        mcpServers: JSON.stringify([
          { name: 'a', command: 'node' },
          { name: 'a', command: 'node' },
        ]),
      }),
    ).toThrow(/en double/);
    expect(() =>
      validate.settingsPatch({ mcpServers: JSON.stringify([{ name: 'a', command: 'node', env: {} }]) }),
    ).toThrow(/champ inconnu/);
  });
});
