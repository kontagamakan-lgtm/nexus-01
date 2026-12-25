/* eslint-disable @typescript-eslint/no-explicit-any */
import { afterEach, describe, expect, it } from 'vitest';
import { spawnSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { createMcp } = require('../electron/mcp.cjs') as any;
const policy = require('../electron/mcp-policy.cjs') as any;
const snowShotModule = require('../electron/snow-shot.cjs') as any;

const BINARY_NAME = 'snow-shot-mcp.exe';
const BRIDGE_ARGS = ['--launch-app'];
const SENSITIVE_BLOCKED = [
  'snow_shot_app_action',
  'snow_shot_settings_get',
  'snow_shot_settings_update',
  'snow_shot_models_list',
  'snow_shot_credentials_set',
  'snow_shot_updates_action',
  'snow_shot_configuration_export',
  'snow_shot_configuration_import',
  'snow_shot_history_clear',
  'snow_shot_storage_cleanup',
  'snow_shot_permissions_request',
  'snow_shot_translation_start',
  'snow_shot_screenshot_translate',
  'snow_shot_screenshot_auto_filter',
];
const REQUIRED_TOOLS = [
  'snow_shot_mcp_status',
  'snow_shot_app_status',
  'snow_shot_screenshot_direct_capture',
  'snow_shot_screenshot_save',
  'snow_shot_document_open',
  'snow_shot_document_recognize',
  'snow_shot_job_get',
  'snow_shot_artifact_read',
];

const clients: any[] = [];
const tempDirs: string[] = [];

function tempDir(prefix = 'nexus-snow-shot-real-'): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
  tempDirs.push(dir);
  return dir;
}

function makeClient(): any {
  const client = createMcp({ env: { ...process.env }, timeoutMs: 60000 });
  clients.push(client);
  return client;
}

function isFile(candidate: string): boolean {
  try {
    return fs.statSync(candidate).isFile();
  } catch {
    return false;
  }
}

function isSnowShotBinary(candidate: string): boolean {
  return path.basename(candidate).toLowerCase() === BINARY_NAME && isFile(candidate);
}

function searchPath(): string {
  for (const raw of String(process.env.PATH || '').split(path.delimiter)) {
    const dir = raw.trim().replace(/^["']|["']$/g, '');
    if (!dir) continue;
    const candidate = path.join(dir, BINARY_NAME);
    if (isSnowShotBinary(candidate)) return candidate;
  }
  return '';
}

function commonInstallCandidates(): string[] {
  const candidates: string[] = [];
  const add = (...parts: Array<string | undefined>) => {
    if (parts.every(Boolean)) candidates.push(path.join(...(parts as string[])));
  };

  for (const root of [
    process.env.ProgramFiles,
    process.env['ProgramFiles(x86)'],
    process.env.LOCALAPPDATA && path.join(process.env.LOCALAPPDATA, 'Programs'),
    process.env.LOCALAPPDATA,
    process.env.APPDATA,
  ]) {
    add(root, 'Snow Shot', 'bin', BINARY_NAME);
    add(root, 'SnowShot', 'bin', BINARY_NAME);
  }
  for (const drive of ['C:', 'D:', 'E:']) {
    add(`${drive}${path.sep}`, 'Snow Shot', 'bin', BINARY_NAME);
    add(`${drive}${path.sep}`, 'SnowShot', 'bin', BINARY_NAME);
  }

  if (process.env.LOCALAPPDATA) {
    add(process.env.LOCALAPPDATA, 'Microsoft', 'WinGet', 'Links', BINARY_NAME);
    const packages = path.join(process.env.LOCALAPPDATA, 'Microsoft', 'WinGet', 'Packages');
    try {
      for (const entry of fs.readdirSync(packages, { withFileTypes: true })) {
        if (!entry.isDirectory() || !/snow[-_ ]?shot/i.test(entry.name)) continue;
        add(packages, entry.name, BINARY_NAME);
        add(packages, entry.name, 'bin', BINARY_NAME);
        add(packages, entry.name, 'Snow Shot', 'bin', BINARY_NAME);
        add(packages, entry.name, 'SnowShot', 'bin', BINARY_NAME);
      }
    } catch {
      // WinGet n'est pas installé ou aucun paquet Snow Shot n'est présent.
    }
  }

  if (process.env.USERPROFILE) {
    add(process.env.USERPROFILE, 'scoop', 'apps', 'snowshot', 'current', BINARY_NAME);
    add(process.env.USERPROFILE, 'scoop', 'apps', 'snowshot', 'current', 'bin', BINARY_NAME);
  }

  return candidates;
}

/** Cherche le vrai binaire Snow Shot, sans jamais utiliser le faux serveur des tests unitaires. */
function locateSnowShotBinary(): { bin: string; reason: string } {
  if (process.platform !== 'win32') {
    return { bin: '', reason: 'test réel Windows uniquement : snow-shot-mcp.exe est un binaire Windows' };
  }

  const raw = String(process.env.NEXUS_SNOW_SHOT_BIN || '').trim().replace(/^["']|["']$/g, '');
  if (raw) {
    const candidate = path.isAbsolute(raw) ? raw : path.resolve(raw);
    if (isSnowShotBinary(candidate)) return { bin: candidate, reason: '' };
    return {
      bin: '',
      reason: `NEXUS_SNOW_SHOT_BIN ne pointe pas vers un fichier ${BINARY_NAME} valide (${raw})`,
    };
  }

  const fromPath = searchPath();
  if (fromPath) return { bin: fromPath, reason: '' };

  for (const candidate of commonInstallCandidates()) {
    if (isSnowShotBinary(candidate)) return { bin: candidate, reason: '' };
  }

  return {
    bin: '',
    reason: `binaire ${BINARY_NAME} introuvable dans PATH, les dossiers d’installation courants et NEXUS_SNOW_SHOT_BIN non défini`,
  };
}

const located = locateSnowShotBinary();
const realBin = located.bin;

if (!realBin) {
  console.warn(
    `[Snow Shot réel] Test d’intégration ignoré : ${located.reason}. ` +
      'Aucun faux serveur MCP n’est utilisé. Installez Snow Shot, ouvrez Paramètres → Réseau et connexions → MCP, ' +
      'activez MCP, gardez Snow Shot ouvert, puis relancez npm run test:integration:snow-shot. ' +
      'Vous pouvez aussi définir NEXUS_SNOW_SHOT_BIN avec le chemin complet de snow-shot-mcp.exe.',
  );
} else {
  console.info(`[Snow Shot réel] Binaire détecté : ${realBin}`);
}

const describeReal = realBin ? describe : describe.skip;

function realSettings(root: string, extra: Record<string, any> = {}): any {
  return {
    allowedRoot: root,
    mcpServers: JSON.stringify([
      { name: 'snow-shot', command: realBin, args: BRIDGE_ARGS, enabled: true, ...extra },
    ]),
  };
}

function parseEnvelope(response: any): { envelope: any; result: any } {
  const envelope = JSON.parse(response?.text || '{}');
  const nested = envelope?.result;
  const result =
    nested && typeof nested === 'object' && !Array.isArray(nested) ? nested : envelope;
  return { envelope, result };
}

async function callStatus(mcp: any, settings: any): Promise<{ envelope: any; result: any }> {
  const response = await mcp.callTool(settings, {
    server: 'snow-shot',
    tool: 'snow_shot_mcp_status',
    arguments: {},
  });
  return parseEnvelope(response);
}

function requireSnowShotReady(status: { envelope: any; result: any }): void {
  const result = status?.result || {};
  if (status?.envelope?.ok === true && result.reachable === true && result.mcp_enabled === true) return;
  const detail =
    result?.error?.message ||
    status?.envelope?.error?.message ||
    result?.error?.code ||
    'réponse sans reachable=true';
  throw new Error(
    `snow-shot-mcp.exe est présent, mais Snow Shot n’est pas prêt : ${String(detail).slice(0, 300)}. ` +
      'Ouvrez Snow Shot, activez MCP dans Paramètres → Réseau et connexions, gardez l’application ouverte, ' +
      'puis relancez npm run test:integration:snow-shot.',
  );
}

/** Liste les processus snow-shot-mcp.exe lancés directement par ce processus de test. */
function bridgePids(): number[] {
  const script =
    `$ErrorActionPreference = 'Stop'; ` +
    `Get-CimInstance Win32_Process -Filter "Name='${BINARY_NAME}'" | ` +
    `Where-Object { $_.ParentProcessId -eq ${process.pid} } | ` +
    'Select-Object -ExpandProperty ProcessId';
  const result = spawnSync(
    'powershell.exe',
    ['-NoProfile', '-NonInteractive', '-Command', script],
    { encoding: 'utf8', windowsHide: true, timeout: 15000 },
  );
  if (result.error) {
    throw new Error(
      `Impossible de vérifier le processus ${BINARY_NAME} : ${result.error.message}`,
    );
  }
  if (result.status !== 0) {
    throw new Error(
      `Impossible de vérifier le processus ${BINARY_NAME} (PowerShell code ${result.status}) : ` +
        String(result.stderr || '').trim().slice(0, 200),
    );
  }
  return String(result.stdout || '')
    .split(/\s+/)
    .map((value) => Number(value.trim()))
    .filter((value) => Number.isInteger(value) && value > 0)
    .sort((a, b) => a - b);
}

function newBridgePids(before: number[]): number[] {
  return bridgePids().filter((pid) => !before.includes(pid));
}

function isAlive(pid: number): boolean {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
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

describeReal('Snow Shot réel : phase 1 (intégration Windows optionnelle)', () => {
  it('détecte snow-shot-mcp.exe et vérifie la liste réelle des outils filtrés', async () => {
    const root = tempDir();
    const mcp = makeClient();
    const settings = realSettings(root);

    const listed = await mcp.listTools(settings, 'snow-shot');
    expect(listed.server).toBe('snow-shot');
    expect(listed.tools.length).toBeGreaterThan(50);

    const names = listed.tools.map((tool: any) => String(tool.name));
    for (const required of REQUIRED_TOOLS) {
      expect(names).toContain(required);
    }

    const server = JSON.parse(settings.mcpServers)[0];
    for (const name of names) {
      expect(policy.isToolAllowed(server, name)).toBe(true);
    }

    for (const forbidden of [
      ...SENSITIVE_BLOCKED,
      'snow_shot_recording_start',
      'snow_shot_recording_control',
    ]) {
      expect(names).not.toContain(forbidden);
    }
    expect(
      names.filter((name: string) =>
        /^snow_shot_(settings|credentials|updates|models|permissions|translation|history|configuration|storage)_/.test(
          name,
        ),
      ),
    ).toEqual([]);
  }, 60000);

  it('garde la même session persistante entre plusieurs appels réels', async () => {
    const root = tempDir();
    const mcp = makeClient();
    const settings = realSettings(root);

    const before = bridgePids();
    await mcp.listTools(settings, 'snow-shot');
    const started = newBridgePids(before);
    expect(started).toHaveLength(1);

    const first = await callStatus(mcp, settings);
    requireSnowShotReady(first);
    expect(first.result.capabilities).toContain('snow_shot_screenshot_direct_capture');

    const second = await callStatus(mcp, settings);
    requireSnowShotReady(second);
    expect(second.result.reachable).toBe(true);
    expect(second.result.mcp_enabled).toBe(true);

    expect(newBridgePids(before)).toEqual(started);
    expect(isAlive(started[0])).toBe(true);
  }, 60000);

  it('capture directement l’écran dans <dossier autorisé>/Captures', async () => {
    const root = tempDir();
    const dataDir = tempDir('nexus-snow-shot-real-data-');
    const mcp = makeClient();
    const settings = realSettings(root);
    const status = await callStatus(mcp, settings);
    requireSnowShotReady(status);

    const snow = snowShotModule.createSnowShot({
      dataDir,
      getSettings: () => settings,
      getMcp: () => mcp,
    });
    const capture = await snow.capture({ target: 'current_monitor' });

    expect(capture.ok).toBe(true);
    expect(capture.target).toBe('current_monitor');
    expect(capture.relativePath).toMatch(/^Captures\/snow-shot-ecran-.+\.png$/);
    expect(path.dirname(capture.path)).toBe(path.join(root, 'Captures'));
    expect(capture.bytes).toBeGreaterThan(0);

    const stat = fs.statSync(capture.path);
    expect(stat.isFile()).toBe(true);
    expect(stat.size).toBe(capture.bytes);

    const bytes = fs.readFileSync(capture.path);
    expect(bytes.subarray(0, 8).toString('hex')).toBe('89504e470d0a1a0a');
    expect(crypto.createHash('sha256').update(bytes).digest('hex')).toBe(capture.sha256);
  }, 120000);

  it('refuse les outils sensibles et les chemins hors dossier autorisé', async () => {
    const workspace = tempDir();
    const root = path.join(workspace, 'travail');
    const outsideDir = path.join(workspace, 'hors');
    fs.mkdirSync(root, { recursive: true });
    fs.mkdirSync(outsideDir, { recursive: true });
    const mcp = makeClient();
    const settings = realSettings(root);

    for (const tool of SENSITIVE_BLOCKED) {
      await expect(
        mcp.callTool(settings, { server: 'snow-shot', tool, arguments: {} }),
      ).rejects.toThrow(/bloqué/);
    }
    await expect(
      mcp.callTool(settings, {
        server: 'snow-shot',
        tool: 'snow_shot_recording_start',
        arguments: {},
      }),
    ).rejects.toThrow(/liste blanche/);

    const wildcard = realSettings(root, { allowedTools: ['*'] });
    for (const tool of [
      'snow_shot_app_action',
      'snow_shot_settings_get',
      'snow_shot_updates_action',
      'snow_shot_history_clear',
    ]) {
      await expect(
        mcp.callTool(wildcard, { server: 'snow-shot', tool, arguments: {} }),
      ).rejects.toThrow(/bloqué/);
    }

    const outsideFile = path.join(outsideDir, 'evade.png');
    const parentEscape = path.join(workspace, 'evade.png');
    const autoFile = path.join(root, 'Captures', 'auto.png');
    const cases = [
      {
        args: {
          target: 'current_monitor',
          output: 'save',
          format: 'png',
          path: '../evade.png',
        },
        expected: /dossier autorisé/,
      },
      {
        args: {
          target: 'current_monitor',
          output: 'save',
          format: 'png',
          path: 'Captures/../../evade.png',
        },
        expected: /dossier autorisé/,
      },
      {
        args: {
          target: 'current_monitor',
          output: 'save',
          format: 'png',
          path: outsideFile,
        },
        expected: /dossier autorisé/,
      },
      {
        args: {
          target: 'current_monitor',
          output: 'save',
          format: 'png',
          path: autoFile,
          automatic_path: true,
        },
        expected: /automatique/,
      },
    ];
    for (const row of cases) {
      await expect(
        mcp.callTool(settings, {
          server: 'snow-shot',
          tool: 'snow_shot_screenshot_direct_capture',
          arguments: row.args,
        }),
      ).rejects.toThrow(row.expected);
    }
    await expect(
      mcp.callTool(settings, {
        server: 'snow-shot',
        tool: 'snow_shot_document_open',
        arguments: { path: outsideFile },
      }),
    ).rejects.toThrow(/dossier autorisé/);

    const snow = snowShotModule.createSnowShot({
      dataDir: tempDir('nexus-snow-shot-real-data-'),
      getSettings: () => settings,
      getMcp: () => mcp,
    });
    await expect(snow.ocrImage({ path: '../evade.png' })).rejects.toThrow(/dossier autorisé/);

    expect(fs.existsSync(outsideFile)).toBe(false);
    expect(fs.existsSync(parentEscape)).toBe(false);
    expect(fs.existsSync(autoFile)).toBe(false);
  }, 60000);
});
