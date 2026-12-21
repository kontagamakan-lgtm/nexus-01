/* eslint-disable @typescript-eslint/no-explicit-any */
import { afterEach, describe, expect, it } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { createMcp } = require('../electron/mcp.cjs') as any;
const policy = require('../electron/mcp-policy.cjs') as any;
const media = require('../electron/mcp-media.cjs') as any;
const snowShotModule = require('../electron/snow-shot.cjs') as any;
const validate = require('../electron/validate.cjs') as any;
const extensionAudit = require('../electron/extension-audit.cjs') as any;

const fakeMcpPath = path.resolve(__dirname, '..', 'scripts', 'fake-mcp-server.cjs');
const PNG_BYTES = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
  'base64',
);

const clients: any[] = [];
const tempDirs: string[] = [];

function tempDir(prefix = 'nexus-snow-shot-'): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
  tempDirs.push(dir);
  return dir;
}

function makeClient(timeoutMs?: number): any {
  const client = createMcp({ env: { ...process.env }, ...(timeoutMs ? { timeoutMs } : {}) });
  clients.push(client);
  return client;
}

function snowSettings(root: string, extra: Record<string, any> = {}): any {
  return {
    allowedRoot: root,
    mcpServers: JSON.stringify([
      { name: 'snow-shot', command: fakeMcpPath, args: ['--snow-shot'], enabled: true, ...extra },
    ]),
  };
}

afterEach(() => {
  for (const client of clients.splice(0)) client.close();
  for (const dir of tempDirs.splice(0)) {
    try {
      fs.rmSync(dir, { recursive: true, force: true });
    } catch {
      // Dossier déjà supprimé.
    }
  }
});

describe('politique MCP Snow Shot', () => {
  it('détecte Snow Shot, applique la liste blanche et bloque les outils sensibles', () => {
    const snow = { name: 'snow-shot', command: 'node' };
    const byBinary = { name: 'capture', command: 'C:\\Program Files\\Snow Shot\\bin\\snow-shot-mcp.exe' };
    expect(policy.isSnowShotServer(snow)).toBe(true);
    expect(policy.isSnowShotServer(byBinary)).toBe(true);
    expect(policy.isSnowShotServer({ name: 'fake', command: 'node' })).toBe(false);

    for (const allowed of ['snow_shot_mcp_status', 'snow_shot_screenshot_direct_capture', 'snow_shot_document_open', 'snow_shot_document_recognize', 'snow_shot_artifact_read', 'snow_shot_pinned_list', 'snow_shot_job_get']) {
      expect(policy.isToolAllowed(snow, allowed)).toBe(true);
    }
    for (const blocked of [
      'snow_shot_app_action', 'snow_shot_settings_get', 'snow_shot_credentials_get', 'snow_shot_updates_check',
      'snow_shot_configuration_import', 'snow_shot_configuration_export', 'snow_shot_history_delete',
      'snow_shot_storage_cleanup', 'snow_shot_translation_start', 'snow_shot_screenshot_translate',
      'snow_shot_screenshot_auto_filter',
    ]) {
      expect(policy.isSnowShotBlocked(blocked)).toBe(true);
      expect(policy.isToolAllowed(snow, blocked)).toBe(false);
      expect(policy.isToolAllowed({ ...snow, allowedTools: ['*'] }, blocked)).toBe(false);
    }
    expect(policy.isToolAllowed(snow, 'snow_shot_recording_start')).toBe(false);
    expect(policy.isToolAllowed({ ...snow, allowedTools: ['snow_shot_recording_*'] }, 'snow_shot_recording_start')).toBe(true);
    expect(policy.isToolAllowed({ ...snow, allowedTools: ['snow_shot_mcp_*'] }, 'snow_shot_screenshot_save')).toBe(false);
    expect(policy.isToolAllowed({ name: 'autre', command: 'node' }, 'n_importe_quoi')).toBe(true);
    expect(policy.isToolAllowed({ name: 'autre', command: 'node', allowedTools: ['echo'] }, 'fail')).toBe(false);
  });

  it('force les chemins dans le dossier autorisé et refuse automatic_path', () => {
    const root = tempDir();
    const snow = { name: 'snow-shot', command: 'node' };
    expect(policy.prepareArgs(snow, { path: 'Captures/a.png' }, { allowedRoot: root }).path).toBe(path.join(root, 'Captures', 'a.png'));
    expect(
      policy.prepareArgs(snow, { options: { path: 'notes/b.md', automatic_path: false }, target: 'current_monitor' }, { allowedRoot: root }).options.path,
    ).toBe(path.join(root, 'notes', 'b.md'));
    expect(() => policy.prepareArgs(snow, { path: '../evade.png' }, { allowedRoot: root })).toThrow(/dossier autorisé/);
    expect(() => policy.prepareArgs(snow, { path: path.join(tempDir(), 'evade.png') }, { allowedRoot: root })).toThrow(/dossier autorisé/);
    expect(() => policy.prepareArgs(snow, { path: 'Captures/a.png', automatic_path: true }, { allowedRoot: root })).toThrow(/automatique/);
    expect(() => policy.prepareArgs(snow, { options: { automaticPath: true } }, { allowedRoot: root })).toThrow(/automatique/);
    const args = { path: '../libre.txt' };
    expect(policy.prepareArgs({ name: 'autre', command: 'node' }, args, { allowedRoot: root })).toBe(args);
  });
});

describe('médias MCP locaux', () => {
  it('valide le type réel et borne le décodage base64', () => {
    const root = tempDir();
    expect(() => media.saveImage({ data: Buffer.from('pas une image').toString('base64'), mimeType: 'image/png' }, { allowedRoot: root })).toThrow(/ne correspond/);
    expect(() => media.decodeBase64('@@@', 100)).toThrow(/base64/);
    expect(() => media.decodeBase64('AAAA', 2)).toThrow(/trop volumineux/);
    expect(() => media.saveImage({ data: PNG_BYTES.toString('base64'), mimeType: 'image/png' }, { allowedRoot: '' })).toThrow(/dossier de travail/i);
  });
});

describe('client MCP : session persistante et liste blanche', () => {
  it('garde la session vivante, liste plus de 50 outils filtrés et bloque les outils sensibles', async () => {
    const root = tempDir();
    const mcp = makeClient();
    const settings = snowSettings(root);
    const listed = await mcp.listTools(settings, 'snow-shot');
    expect(listed.tools.length).toBeGreaterThan(50);
    expect(listed.tools).toHaveLength(70);
    const names = listed.tools.map((row: any) => row.name);
    expect(names).toContain('snow_shot_screenshot_direct_capture');
    expect(names).toContain('snow_shot_document_recognize');
    expect(names).toContain('snow_shot_artifact_read');
    expect(names.some((name: string) => /settings_get|credentials|updates_check|configuration_import|history_delete|storage_cleanup|translation_start|auto_filter|recording_start|app_action/.test(name))).toBe(false);

    const first = await mcp.callTool(settings, { server: 'snow-shot', tool: 'snow_shot_mcp_status', arguments: {} });
    const firstPayload = JSON.parse(first.text).result;
    expect(firstPayload.status).toBe('ready');
    expect(typeof firstPayload.pid).toBe('number');
    const second = await mcp.callTool(settings, { server: 'snow-shot', tool: 'snow_shot_mcp_status', arguments: {} });
    const secondPayload = JSON.parse(second.text).result;
    expect(secondPayload.pid).toBe(firstPayload.pid);
    expect(secondPayload.count).toBeGreaterThan(firstPayload.count);

    await expect(
      mcp.callTool(settings, { server: 'snow-shot', tool: 'snow_shot_settings_get', arguments: {} }),
    ).rejects.toThrow(/bloqué/);
    await expect(
      mcp.callTool(settings, { server: 'snow-shot', tool: 'snow_shot_recording_start', arguments: {} }),
    ).rejects.toThrow(/liste blanche/);

    const wildcard = snowSettings(root, { allowedTools: ['*'] });
    const recording = await mcp.callTool(wildcard, { server: 'snow-shot', tool: 'snow_shot_recording_start', arguments: {} });
    expect(recording.ok).toBe(true);
    await expect(
      mcp.callTool(wildcard, { server: 'snow-shot', tool: 'snow_shot_updates_check', arguments: {} }),
    ).rejects.toThrow(/bloqué/);
    await expect(
      mcp.callTool(wildcard, { server: 'snow-shot', tool: 'snow_shot_screenshot_save', arguments: { path: '../x.png' } }),
    ).rejects.toThrow(/dossier autorisé/);
  });

  it('redémarre après un crash et coupe une session au timeout', async () => {
    const root = tempDir();
    const mcp = makeClient();
    const settings = snowSettings(root);
    const before = JSON.parse((await mcp.callTool(settings, { server: 'snow-shot', tool: 'snow_shot_mcp_status', arguments: {} })).text).result;
    await expect(
      mcp.callTool(settings, { server: 'snow-shot', tool: 'snow_shot_mcp_status', arguments: { crash: true } }),
    ).rejects.toThrow(/arrêté/);
    const after = JSON.parse((await mcp.callTool(settings, { server: 'snow-shot', tool: 'snow_shot_mcp_status', arguments: {} })).text).result;
    expect(after.pid).not.toBe(before.pid);

    const slow = makeClient(250);
    const slowSettings = {
      allowedRoot: root,
      mcpServers: JSON.stringify([{ name: 'slow', command: fakeMcpPath, args: [], enabled: true }]),
    };
    const info = JSON.parse((await slow.callTool(slowSettings, { server: 'slow', tool: 'info', arguments: {} })).text);
    await expect(
      slow.callTool(slowSettings, { server: 'slow', tool: 'sleep', arguments: { ms: 1500 } }),
    ).rejects.toMatchObject({ code: 'MCP_TIMEOUT' });
    const restarted = JSON.parse((await slow.callTool(slowSettings, { server: 'slow', tool: 'info', arguments: {} })).text);
    expect(restarted.pid).not.toBe(info.pid);
  });

  it('contrôle les chemins, sauvegarde les images et réassemble les morceaux base64', async () => {
    const root = tempDir();
    const mcp = makeClient();
    const settings = snowSettings(root);
    await expect(
      mcp.callTool(settings, {
        server: 'snow-shot',
        tool: 'snow_shot_screenshot_direct_capture',
        arguments: { target: 'current_monitor', output: 'save', path: '../evade.png' },
      }),
    ).rejects.toThrow(/dossier autorisé/);
    await expect(
      mcp.callTool(settings, {
        server: 'snow-shot',
        tool: 'snow_shot_screenshot_direct_capture',
        arguments: { target: 'current_monitor', output: 'save', path: 'Captures/auto.png', automatic_path: true },
      }),
    ).rejects.toThrow(/automatique/);
    const saved = await mcp.callTool(settings, {
      server: 'snow-shot',
      tool: 'snow_shot_screenshot_direct_capture',
      arguments: { target: 'current_monitor', output: 'save', path: 'Captures/ok.png', automatic_path: false },
    });
    expect(saved.ok).toBe(true);
    expect(fs.existsSync(path.join(root, 'Captures', 'ok.png'))).toBe(true);

    const rendered = await mcp.callTool(settings, {
      server: 'snow-shot',
      tool: 'snow_shot_screenshot_direct_capture',
      arguments: { target: 'focused_window', output: 'render' },
    });
    expect(rendered.ok).toBe(true);
    expect(rendered.images).toHaveLength(1);
    const image = rendered.images[0];
    expect(image.path.startsWith(path.join(root, 'Captures'))).toBe(true);
    expect(image.bytes).toBe(PNG_BYTES.length);
    expect(image.sha256).toMatch(/^[a-f0-9]{64}$/);
    expect(fs.existsSync(image.path)).toBe(true);
    expect(fs.readFileSync(image.path).subarray(0, 8).toString('hex')).toBe('89504e470d0a1a0a');
    expect(rendered.text).toContain(image.path);
    expect(rendered.text).not.toContain('iVBOR');

    const first = await mcp.callTool(settings, {
      server: 'snow-shot',
      tool: 'snow_shot_artifact_read',
      arguments: { artifact_id: 'art-1' },
    });
    const firstChunk = JSON.parse(first.text);
    expect(firstChunk).toMatchObject({ eof: false, offset: 0, next_offset: 10 });
    expect(first.artifact.eof).toBe(false);
    expect(first.text).not.toContain('data');
    const second = await mcp.callTool(settings, {
      server: 'snow-shot',
      tool: 'snow_shot_artifact_read',
      arguments: { artifact_id: 'art-1', offset: firstChunk.next_offset },
    });
    const secondChunk = JSON.parse(second.text);
    expect(secondChunk).toMatchObject({ eof: false, next_offset: 20 });
    const third = await mcp.callTool(settings, {
      server: 'snow-shot',
      tool: 'snow_shot_artifact_read',
      arguments: { artifact_id: 'art-1', offset: secondChunk.next_offset },
    });
    const thirdChunk = JSON.parse(third.text);
    expect(thirdChunk.eof).toBe(true);
    expect(thirdChunk.path.startsWith(path.join(root, 'Captures'))).toBe(true);
    expect(thirdChunk.mimeType).toBe('text/plain');
    expect(thirdChunk.sha256).toMatch(/^[a-f0-9]{64}$/);
    expect(fs.readFileSync(thirdChunk.path, 'utf8')).toBe('bonjour artefact snow shot');
    expect(third.text).not.toContain('bonjour artefact');
    await expect(
      mcp.callTool(settings, { server: 'snow-shot', tool: 'snow_shot_artifact_read', arguments: { artifact_id: 'art-1', offset: 10 } }),
    ).rejects.toThrow(/sans premier morceau/);
  });
});

describe('Snow Shot : capture, OCR local et validation', () => {
  it('capture dans Captures, lance Tesseract puis l’OCR Snow Shot en choix manuel', async () => {
    const root = tempDir();
    const dataDir = tempDir();
    const mcp = makeClient();
    const settings = snowSettings(root);
    const events: any[] = [];
    const ocrCalls: string[] = [];
    const auditStub = { logEvent: (_dir: string, type: string, payload: any) => events.push({ type, ...payload }) };
    const ocrStub = {
      status: () => ({ available: true, hint: '' }),
      image: async (file: string) => {
        ocrCalls.push(file);
        return { text: 'Texte Tesseract', chars: 14, truncated: false };
      },
    };
    const snow = snowShotModule.createSnowShot({
      dataDir,
      getSettings: () => settings,
      getMcp: () => mcp,
      ocr: ocrStub,
      audit: auditStub,
    });
    const capture = await snow.capture({ target: 'focused_window' });
    expect(capture.ok).toBe(true);
    expect(capture.target).toBe('focused_window');
    expect(capture.relativePath).toMatch(/^Captures\/snow-shot-fenetre-.+\.png$/);
    expect(path.dirname(capture.path)).toBe(path.join(root, 'Captures'));
    expect(fs.existsSync(capture.path)).toBe(true);
    expect(capture.sha256).toBe(require('node:crypto').createHash('sha256').update(PNG_BYTES).digest('hex'));
    expect(capture.ocrAvailable).toBe(true);
    expect(capture.text).toBe('Texte Tesseract');
    expect(ocrCalls).toEqual([capture.path]);
    expect(events.some((row) => row.type === 'snow_shot_capture' && row.ok === true && row.path === capture.relativePath)).toBe(true);

    const ocr = await snow.ocrImage({ path: capture.relativePath, kind: 'text' });
    expect(ocr).toMatchObject({ engine: 'snow-shot', kind: 'text', text: 'Texte OCR Snow Shot', chars: 19, truncated: false });
    expect(ocr.relativePath).toBe(capture.relativePath);
    expect(events.some((row) => row.type === 'snow_shot_ocr' && row.ok === true && row.kind === 'text')).toBe(true);

    await expect(snow.capture({ target: 'autre' })).rejects.toThrow(/Cible/);
    await expect(snow.ocrImage({ path: '../evade.png' })).rejects.toThrow(/dossier autorisé/);
    await expect(snow.ocrImage({ path: capture.relativePath, kind: 'inconnu' })).rejects.toThrow(/Type d’OCR/);

    const noOcr = snowShotModule.createSnowShot({
      dataDir,
      getSettings: () => settings,
      getMcp: () => mcp,
      ocr: { status: () => ({ available: false, hint: 'Tesseract absent' }), image: async () => { throw new Error('ne doit pas être appelé'); } },
      audit: auditStub,
    });
    const fallback = await noOcr.capture();
    expect(fallback.target).toBe('current_monitor');
    expect(fallback.ocrAvailable).toBe(false);
    expect(fallback.text).toBe('');
    expect(fallback.hint).toContain('Tesseract absent');
  });

  it('valide allowedTools et conserve la configuration MCP existante', () => {
    const cleaned = validate.settingsPatch({
      mcpServers: JSON.stringify([
        {
          name: 'snow-shot',
          command: 'C:/Program Files/Snow Shot/bin/snow-shot-mcp.exe',
          args: ['--launch-app'],
          allowedTools: ['snow_shot_mcp_status', 'snow_shot_screenshot_*', 'snow_shot_document_*'],
        },
      ]),
    });
    expect(JSON.parse(cleaned.mcpServers)).toEqual([
      {
        name: 'snow-shot',
        command: 'C:/Program Files/Snow Shot/bin/snow-shot-mcp.exe',
        args: ['--launch-app'],
        enabled: true,
        allowedTools: ['snow_shot_mcp_status', 'snow_shot_screenshot_*', 'snow_shot_document_*'],
      },
    ]);
    const without = validate.settingsPatch({
      mcpServers: JSON.stringify([{ name: 'simple', command: 'node', args: ['serveur.js'] }]),
    });
    expect(JSON.parse(without.mcpServers)).toEqual([{ name: 'simple', command: 'node', args: ['serveur.js'], enabled: true }]);
    expect(() => validate.settingsPatch({
      mcpServers: JSON.stringify([{ name: 'snow-shot', command: 'node', allowedTools: ['snow_*_shot'] }]),
    })).toThrow(/allowedTools/);
    expect(() => validate.settingsPatch({
      mcpServers: JSON.stringify([{ name: 'snow-shot', command: 'node', allowedTools: ['ok', 'mauvais motif'] }]),
    })).toThrow(/allowedTools/);
    expect(() => validate.settingsPatch({
      mcpServers: JSON.stringify([{ name: 'snow-shot', command: 'node', allowedTools: Array(81).fill('ok') }]),
    })).toThrow(/80 motifs/);
  });

  it('fournit un pack statique sans script exécutable', () => {
    const packRoot = path.resolve(__dirname, '..', 'packs', 'snow-shot');
    const files = ['README.md', 'NOTICE.md', 'skills/capture-ecran.md', 'commands/capture-ecran.md'];
    for (const file of files) {
      const full = path.join(packRoot, file);
      expect(fs.existsSync(full)).toBe(true);
      const text = fs.readFileSync(full, 'utf8');
      expect(text).not.toMatch(/^\s*#!/m);
      expect(text).not.toMatch(/^\s*allowed-tools\s*:/im);
      expect(text).not.toContain('```bash');
    }
    const skillText = fs.readFileSync(path.join(packRoot, 'skills', 'capture-ecran.md'), 'utf8');
    const commandText = fs.readFileSync(path.join(packRoot, 'commands', 'capture-ecran.md'), 'utf8');
    for (const [kind, text] of [['skill', skillText], ['command', commandText]] as const) {
      const audit = extensionAudit.auditExtension(kind, text);
      expect(audit.blocked).toBe(false);
      expect(audit.findings).toEqual([]);
    }
  });
});
