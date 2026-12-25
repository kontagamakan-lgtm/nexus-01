/* eslint-disable @typescript-eslint/no-explicit-any */
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

const ROOT = path.resolve(__dirname, '..');
const ENGINE = path.join(ROOT, 'tools', 'stickman-engine', 'stickman_engine.py');
const MCP_SERVER = path.join(ROOT, 'tools', 'stickman-engine', 'mcp_server.py');
const PYTHON = process.env.NEXUS_PYTHON || (process.platform === 'win32' ? 'python' : 'python3');
const pythonReady = spawnSync(PYTHON, ['--version'], { encoding: 'utf8' }).status === 0;
const itPython = pythonReady ? it : it.skip;

let workDir = '';
let skillDir = '';

function makeFakeSkill(dir: string) {
  fs.mkdirSync(path.join(dir, 'scripts'), { recursive: true });
  fs.mkdirSync(path.join(dir, 'references'), { recursive: true });
  fs.mkdirSync(path.join(dir, 'assets', 'fonts'), { recursive: true });
  fs.mkdirSync(path.join(dir, 'node_modules', '@napi-rs', 'canvas'), { recursive: true });
  fs.mkdirSync(path.join(dir, 'node_modules', 'sharp'), { recursive: true });
  fs.writeFileSync(path.join(dir, 'SKILL.md'), '---\nname: fake-stickman\n---\n');
  fs.writeFileSync(
    path.join(dir, 'scripts', 'autopilot.mjs'),
    "console.log(JSON.stringify({ ok: true, argv: process.argv.slice(2) }));\n",
  );
  fs.writeFileSync(path.join(dir, 'references', 'style-selection.md'), [
    '# Styles',
    '| A1 | Classic Black & White | 经典黑白风 | desc |',
    '| A2 | Modern Pop | 现代潮酷风 | desc |',
    '| B1 | Minimal Line Art | 极简线稿风 | desc |',
    '| B10 | Slice of Life | 生活哲思风 | desc |',
  ].join('\n'));
  fs.writeFileSync(path.join(dir, 'references', 'thumbnail-templates.json'), JSON.stringify([
    { id: 'T01', name: 'Scale clash', fit: 'inner conflict' },
    { id: 'T20', name: 'Two moments, one empty seat', fit: 'waiting' },
  ]));
  fs.writeFileSync(path.join(dir, 'assets', 'fonts', 'README.md'), '# Polices\n');
  fs.writeFileSync(path.join(dir, 'node_modules', '@napi-rs', 'canvas', 'package.json'), '{"name":"@napi-rs/canvas","version":"0.0.0","main":"index.js"}');
  fs.writeFileSync(path.join(dir, 'node_modules', '@napi-rs', 'canvas', 'index.js'), 'module.exports = {};\n');
  fs.writeFileSync(path.join(dir, 'node_modules', 'sharp', 'package.json'), '{"name":"sharp","version":"0.0.0","main":"index.js"}');
  fs.writeFileSync(path.join(dir, 'node_modules', 'sharp', 'index.js'), 'module.exports = {};\n');
}

function runEngine(args: string[], env: Record<string, string> = {}) {
  const result = spawnSync(PYTHON, [ENGINE, ...args], {
    encoding: 'utf8',
    timeout: 60_000,
    cwd: workDir,
    env: { ...process.env, PYTHONDONTWRITEBYTECODE: '1', NEXUS_STICKMAN_SKILL_DIR: '', ...env },
  });
  let parsed: any = null;
  try {
    parsed = result.stdout ? JSON.parse(result.stdout) : null;
  } catch {
    parsed = null;
  }
  return { status: result.status, out: parsed, stdout: result.stdout || '', stderr: result.stderr || '' };
}

beforeEach(() => {
  workDir = fs.mkdtempSync(path.join(os.tmpdir(), 'nexus-stickman-engine-'));
  skillDir = path.join(workDir, 'directing-stickman-videos');
  makeFakeSkill(skillDir);
});

afterEach(() => {
  try {
    fs.rmSync(workDir, { recursive: true, force: true });
  } catch {
    // Dossier déjà supprimé.
  }
});

describe.skipIf(!pythonReady)('adaptateur Python externe optionnel Stickman', () => {
  itPython('doctor signale les prérequis sans télécharger ni écrire dans le dossier du moteur', () => {
    const before = fs.readdirSync(skillDir).sort();
    const missing = runEngine(['doctor'], { NEXUS_STICKMAN_SKILL_DIR: path.join(workDir, 'absent') });
    expect(missing.status).toBe(0);
    expect(missing.out).toMatchObject({
      engine: 'stickman-engine', mode: 'local-external', installedInApp: false, downloadsPerformed: false,
      skill: { found: false },
    });
    expect(missing.out.components.python.found).toBe(true);
    expect(missing.out.notes.join(' ')).toContain('NEXUS_STICKMAN_SKILL_DIR');

    const ready = runEngine(['doctor'], { NEXUS_STICKMAN_SKILL_DIR: skillDir });
    expect(ready.status).toBe(0);
    expect(ready.out.engine).toBe('stickman-engine');
    expect(ready.out.downloadsPerformed).toBe(false);
    expect(ready.out.installedInApp).toBe(false);
    expect(ready.out.skill).toMatchObject({
      found: true,
      styles: 4,
      templates: 2,
      files: { 'SKILL.md': true, 'scripts/autopilot.mjs': true, 'references/thumbnail-templates.json': true },
    });
    expect(ready.out.nodeModules.ok).toBe(true);
    expect(ready.out.nodeModules.modules['@napi-rs/canvas'].found).toBe(true);
    expect(ready.out.nodeModules.modules.sharp.found).toBe(true);
    const names = ready.out.checks.map((row: any) => row.name);
    expect(names).toEqual(['python', 'node', 'ffmpeg', 'ffprobe', 'skill', 'autopilot', 'templates', 'node_modules']);
    expect(ready.out.checks.find((row: any) => row.name === 'skill').ok).toBe(true);
    expect(ready.out.checks.find((row: any) => row.name === 'autopilot').ok).toBe(true);
    expect(ready.out.checks.find((row: any) => row.name === 'templates').ok).toBe(true);
    expect(typeof ready.out.ok).toBe('boolean');
    expect(fs.readdirSync(skillDir).sort()).toEqual(before);
    expect(fs.existsSync(path.join(skillDir, 'node_modules', '.package-lock.json'))).toBe(false);
  });

  itPython('inventory lit les styles et les miniatures, et refuse un dossier absent ou illisible', () => {
    const listed = runEngine(['inventory'], { NEXUS_STICKMAN_SKILL_DIR: skillDir });
    expect(listed.status).toBe(0);
    expect(listed.out.ok).toBe(true);
    expect(listed.out.readOnly).toBe(true);
    expect(listed.out.counts).toEqual({ styles: 4, thumbnails: 2 });
    expect(listed.out.styles).toEqual([
      { id: 'A1', name: 'Classic Black & White' },
      { id: 'A2', name: 'Modern Pop' },
      { id: 'B1', name: 'Minimal Line Art' },
      { id: 'B10', name: 'Slice of Life' },
    ]);
    expect(listed.out.thumbnails).toEqual([
      { id: 'T01', name: 'Scale clash' },
      { id: 'T20', name: 'Two moments, one empty seat' },
    ]);

    const absent = runEngine(['inventory'], { NEXUS_STICKMAN_SKILL_DIR: path.join(workDir, 'absent') });
    expect(absent.status).toBe(2);
    expect(absent.out.ok).toBe(false);
    expect(absent.out.error).toContain('introuvable');

    const emptyDir = path.join(workDir, 'vide');
    fs.mkdirSync(emptyDir);
    const empty = runEngine(['inventory', '--skill-dir', emptyDir]);
    expect(empty.status).toBe(2);
    expect(empty.out.error).toContain('illisibles');

    const explicit = runEngine(['inventory', '--skill-dir', skillDir]);
    expect(explicit.status).toBe(0);
    expect(explicit.out.counts.styles).toBe(4);
  });

  itPython('run relaie une commande autorisée et refuse approbation, livraison et commande inconnue', () => {
    const ok = runEngine(['run', '--skill-dir', skillDir, '--', 'style-check', '--style', 'B1', '--ratio', '16:9']);
    expect(ok.status).toBe(0);
    expect(ok.out).toEqual({ ok: true, argv: ['style-check', '--style', 'B1', '--ratio', '16:9'] });

    const approve = runEngine(['run', '--skill-dir', skillDir, '--', 'approve', '/projet']);
    expect(approve.status).toBe(2);
    expect(approve.out.ok).toBe(false);
    expect(approve.out.error).toContain('acte humain');

    const deliver = runEngine(['run', '--skill-dir', skillDir, '--', 'deliver', '/projet']);
    expect(deliver.status).toBe(2);
    expect(deliver.out.error).toContain('acte humain');

    const unknown = runEngine(['run', '--skill-dir', skillDir, '--', 'explode', '/projet']);
    expect(unknown.status).toBe(2);
    expect(unknown.out.error).toContain('non autorisée');

    const absentArgs = runEngine(['run', '--skill-dir', skillDir]);
    expect(absentArgs.status).toBe(2);
    expect(absentArgs.out.error).toContain('absents');

    const missingSkill = runEngine(['run', '--skill-dir', path.join(workDir, 'absent'), '--', 'doctor']);
    expect(missingSkill.status).toBe(2);
    expect(missingSkill.out.error).toContain('introuvable');
  });

  itPython('le wrapper MCP local expose doctor et inventory en lecture seule', () => {
    const requests = [
      { jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2024-11-05' } },
      { jsonrpc: '2.0', method: 'notifications/initialized' },
      { jsonrpc: '2.0', id: 2, method: 'ping' },
      { jsonrpc: '2.0', id: 3, method: 'tools/list' },
      { jsonrpc: '2.0', id: 4, method: 'tools/call', params: { name: 'stickman_doctor', arguments: {} } },
      { jsonrpc: '2.0', id: 5, method: 'tools/call', params: { name: 'stickman_inventory', arguments: {} } },
      { jsonrpc: '2.0', id: 6, method: 'tools/call', params: { name: 'stickman_run', arguments: {} } },
      { jsonrpc: '2.0', id: 7, method: 'tools/call', params: { name: 'stickman_inventory', arguments: { skill_dir: 42 } } },
      { jsonrpc: '2.0', id: 8, method: 'tools/call', params: { name: 'stickman_doctor', arguments: { extra: true } } },
      { jsonrpc: '2.0', id: 9, method: 'inconnue' },
      'pas du json',
    ];
    const result = spawnSync(PYTHON, [MCP_SERVER], {
      input: `${requests.map((row) => (typeof row === 'string' ? row : JSON.stringify(row))).join('\n')}\n`,
      encoding: 'utf8',
      timeout: 60_000,
      cwd: workDir,
      env: { ...process.env, PYTHONDONTWRITEBYTECODE: '1', NEXUS_STICKMAN_SKILL_DIR: skillDir },
    });
    expect(result.status).toBe(0);
    const responses = result.stdout.trim().split(/\r?\n/).filter(Boolean).map((line) => JSON.parse(line));
    const byId = new Map<number, any>(responses.map((row: any) => [row.id, row]));
    expect(responses).toHaveLength(9);

    expect(byId.get(1).result).toMatchObject({
      protocolVersion: '2024-11-05',
      capabilities: { tools: {} },
      serverInfo: { name: 'nexus-stickman-engine', version: '1.0.0' },
    });
    expect(byId.get(2).result).toEqual({});
    expect(byId.get(3).result.tools.map((tool: any) => tool.name)).toEqual(['stickman_doctor', 'stickman_inventory']);
    expect(byId.get(3).result.tools.every((tool: any) => tool.inputSchema.type === 'object')).toBe(true);

    const doctor = JSON.parse(byId.get(4).result.content[0].text);
    expect(doctor.engine).toBe('stickman-engine');
    expect(doctor.skill.found).toBe(true);
    expect(doctor.downloadsPerformed).toBe(false);
    expect(byId.get(4).result.isError).toBe(false);

    const inventory = JSON.parse(byId.get(5).result.content[0].text);
    expect(inventory.counts).toEqual({ styles: 4, thumbnails: 2 });
    expect(inventory.readOnly).toBe(true);
    expect(byId.get(5).result.isError).toBe(false);

    const refusedTool = JSON.parse(byId.get(6).result.content[0].text);
    expect(refusedTool.ok).toBe(false);
    expect(refusedTool.error).toContain('Outil inconnu');
    expect(byId.get(6).result.isError).toBe(true);

    const badDir = JSON.parse(byId.get(7).result.content[0].text);
    expect(badDir.ok).toBe(false);
    expect(badDir.error).toContain('skill_dir');
    expect(byId.get(7).result.isError).toBe(true);

    const badArgs = JSON.parse(byId.get(8).result.content[0].text);
    expect(badArgs.error).toContain('aucun argument');
    expect(byId.get(8).result.isError).toBe(true);

    expect(byId.get(9).error.code).toBe(-32601);
  });
});

it('la sélection externe reste légère et fournit les preuves de licence OFL et CC0', () => {
  const selectionDir = path.join(ROOT, 'tools', 'stickman-engine', 'selection');
  const sha256 = (file: string) => createHash('sha256').update(fs.readFileSync(file)).digest('hex');
  const provenance = JSON.parse(fs.readFileSync(path.join(selectionDir, 'fonts', 'provenance.json'), 'utf8'));
  expect(provenance.license).toBe('OFL-1.1');
  expect(provenance.source.repository).toContain('doorlessai/stickman-video-director');
  expect(provenance.source.commit).toMatch(/^[0-9a-f]{40}$/);
  expect(provenance.fonts).toHaveLength(3);
  for (const font of provenance.fonts) {
    const fontPath = path.join(selectionDir, 'fonts', font.file);
    const licensePath = path.join(selectionDir, 'fonts', font.licenseFile);
    expect(fs.existsSync(fontPath)).toBe(true);
    expect(sha256(fontPath)).toBe(font.sha256);
    expect(fs.statSync(fontPath).size).toBe(font.bytes);
    expect(font.license).toBe('SIL Open Font License 1.1');
    expect(fs.existsSync(licensePath)).toBe(true);
    expect(sha256(licensePath)).toBe(font.licenseSha256);
    const licenseText = fs.readFileSync(licensePath, 'utf8');
    expect(licenseText).toContain('SIL Open Font License, Version 1.1');
    expect(licenseText).toContain('Copyright');
  }
  const catalog = JSON.parse(fs.readFileSync(path.join(selectionDir, 'sounds', 'audio-selection.json'), 'utf8'));
  expect(catalog.purpose).toBe('project_selected_audio');
  expect(catalog.assets).toHaveLength(5);
  const credits = fs.readFileSync(path.join(selectionDir, 'sounds', 'CREDITS.md'), 'utf8');
  for (const asset of catalog.assets) {
    expect(asset.license.id).toBe('CC0-1.0');
    expect(asset.license.attribution_required).toBe(false);
    const soundPath = path.join(selectionDir, 'sounds', asset.path);
    expect(fs.existsSync(soundPath)).toBe(true);
    expect(sha256(soundPath)).toBe(asset.sha256);
    expect(credits).toContain(asset.id);
    expect(credits).toContain('CC0-1.0');
    expect(asset.license.evidence_paths.length).toBeGreaterThanOrEqual(2);
    for (const rel of asset.license.evidence_paths) {
      expect(path.isAbsolute(rel)).toBe(false);
      const proof = path.join(selectionDir, 'sounds', rel);
      expect(fs.existsSync(proof)).toBe(true);
      expect(fs.statSync(proof).size).toBeGreaterThan(0);
    }
  }
  const files: string[] = [];
  let totalBytes = 0;
  const walk = (dir: string) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const abs = path.join(dir, entry.name);
      if (entry.isDirectory()) walk(abs);
      else {
        files.push(abs);
        totalBytes += fs.statSync(abs).size;
      }
    }
  };
  walk(selectionDir);
  expect(totalBytes).toBeLessThan(500_000);
  const allowed = new Set(['.ttf', '.txt', '.md', '.json', '.ogg', '.wav']);
  expect(files.every((file) => allowed.has(path.extname(file).toLowerCase()))).toBe(true);
  expect(files.some((file) => /\.(mp3|mp4|flac|png|jpe?g|webp|gif|woff2?|otf)$/i.test(file))).toBe(false);
  const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
  expect((pkg.build?.files || []).some((pattern: string) => /^tools(\/|$)/.test(pattern))).toBe(false);
});
