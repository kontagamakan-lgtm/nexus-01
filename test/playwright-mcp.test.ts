/* eslint-disable @typescript-eslint/no-explicit-any */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { createRequire } from 'node:module';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const require = createRequire(import.meta.url);
const { createMcp, resolveInvocation, TOOL_TIMEOUT_MS } = require('../electron/mcp.cjs') as any;
const policy = require('../electron/mcp-policy.cjs') as any;
const media = require('../electron/mcp-media.cjs') as any;
const validate = require('../electron/validate.cjs') as any;
const capabilities = require('../electron/capabilities.cjs') as any;
const toolsModule = require('../electron/tools.cjs') as any;
const approvalModule = require('../electron/approval.cjs') as any;
const audit = require('../electron/audit.cjs') as any;
const artifacts = require('../electron/artifacts.cjs') as any;
const evals = require('../electron/evals.cjs') as any;
const skills = require('../electron/skills.cjs') as any;
const commands = require('../electron/commands.cjs') as any;
const packManifest = require('../electron/pack-manifest.cjs') as any;
const playwrightPack = require('../electron/playwright-mcp-pack.cjs') as any;
const launcher = require('../electron/playwright-mcp-launcher.cjs') as any;
const { registerDecepticon } = require('../electron/ipc-decepticon.cjs') as any;

const fakeMcpPath = path.resolve(__dirname, '..', 'scripts', 'fake-mcp-server.cjs');
const launcherRelative = 'electron/playwright-mcp-launcher.cjs';
const PNG_BYTES = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
  'base64',
);
const observeTools = [
  'browser_navigate', 'browser_navigate_back', 'browser_snapshot', 'browser_find', 'browser_wait_for',
  'browser_take_screenshot', 'browser_console_messages', 'browser_network_requests', 'browser_network_request',
  'browser_tabs', 'browser_resize', 'browser_close',
];
const interactTools = [
  'browser_click', 'browser_hover', 'browser_drag', 'browser_drop', 'browser_select_option',
  'browser_type', 'browser_press_key', 'browser_fill_form', 'browser_handle_dialog', 'browser_file_upload',
];
const testingTools = [
  'browser_verify_element_visible', 'browser_verify_text_visible', 'browser_verify_list_visible',
  'browser_verify_value', 'browser_generate_locator',
];
const readonlyAllowed = [...observeTools, ...testingTools, 'browser_get_config'];
const echoCrypto = {
  encrypt: async (value: string) => value,
  decrypt: async (value: string) => value,
};

const clients: any[] = [];
const tempDirs: string[] = [];

function tempDir(prefix = 'nexus-playwright-'): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
  tempDirs.push(dir);
  return dir;
}

function makeClient(extraEnv: Record<string, string> = {}): any {
  const client = createMcp({ env: { ...process.env, ...extraEnv } });
  clients.push(client);
  return client;
}

function baseSettings(root: string, extra: Record<string, any> = {}): any {
  return {
    allowedRoot: root,
    browserEnabled: false,
    shellEnabled: false,
    webEnabled: false,
    ...extra,
  };
}

function playwrightServer(extra: Record<string, any> = {}): any {
  return {
    name: 'playwright',
    command: launcherRelative,
    args: [
      '--isolated', '--headless', '--no-webmcp', '--caps=testing,config',
      '--allowed-origins', 'http://127.0.0.1:*;http://localhost:*',
    ],
    enabled: true,
    allowedTools: readonlyAllowed,
    ...extra,
  };
}

function playwrightSettings(root: string, extra: Record<string, any> = {}): any {
  return {
    allowedRoot: root,
    mcpServers: JSON.stringify([playwrightServer({ command: fakeMcpPath, ...extra })]),
  };
}

beforeEach(async () => {
  // Chaque test peut initialiser ses artefacts ; les tests autonomes n’en ont pas besoin.
});

afterEach(() => {
  for (const client of clients.splice(0)) client.close();
  artifacts.reset();
  for (const dir of tempDirs.splice(0)) {
    try {
      fs.rmSync(dir, { recursive: true, force: true });
    } catch {
      // Dossier déjà supprimé.
    }
  }
  vi.restoreAllMocks();
});

describe('politique MCP Playwright : liste blanche et blocages', () => {
  it('détecte le serveur, autorise le noyau contrôlé et bloque les outils dangereux même avec *', () => {
    const server = playwrightServer({ allowedTools: undefined });
    expect(policy.isPlaywrightServer(server)).toBe(true);
    expect(policy.isPlaywrightServer({ name: 'navigateur', command: 'node', args: [launcherRelative] })).toBe(true);
    expect(policy.isPlaywrightServer({ name: 'navigateur', command: 'node', args: ['C:/app/node_modules/@playwright/mcp/cli.js'] })).toBe(true);
    expect(policy.isPlaywrightServer({ name: 'autre', command: 'node', args: ['serveur.js'] })).toBe(false);

    for (const name of observeTools) expect(policy.isToolAllowed(server, name)).toBe(true);
    for (const name of interactTools) expect(policy.isToolAllowed(server, name)).toBe(true);
    for (const name of testingTools) expect(policy.isToolAllowed(server, name)).toBe(true);
    expect(policy.isToolAllowed(server, 'browser_get_config')).toBe(true);
    expect(policy.isToolAllowed(server, 'browser_pdf_save')).toBe(true);

    for (const name of ['browser_run_code_unsafe', 'browser_evaluate']) {
      expect(policy.isToolAllowed(server, name)).toBe(false);
      expect(policy.isToolAllowed({ ...server, allowedTools: ['*'] }, name)).toBe(false);
      expect(policy.isToolAllowed({ ...server, allowedTools: [name] }, name)).toBe(false);
      expect(policy.playwrightBlockedReason(server, name)).toMatch(/bloqué/i);
    }
    expect(policy.playwrightBlockedReason(server, 'browser_run_code_unsafe')).toContain('code arbitraire');
    expect(policy.playwrightBlockedReason(server, 'browser_evaluate')).toContain('bloqué par défaut');

    for (const name of policy.PLAYWRIGHT_VISION_TOOLS) {
      expect(policy.isToolAllowed(server, name)).toBe(false);
      expect(policy.isToolAllowed({ ...server, allowedTools: ['*'] }, name)).toBe(false);
    }
    for (const name of ['browser_webmcp_list', 'browser_webmcp_call', 'webmcp_page_tool', 'webmcp_custom']) {
      expect(policy.isToolAllowed(server, name)).toBe(false);
      expect(policy.isToolAllowed({ ...server, allowedTools: ['*'] }, name)).toBe(false);
      expect(policy.playwrightBlockedReason(server, name)).toMatch(/WebMCP/i);
    }
    expect(policy.isToolAllowed(server, 'browser_emulate_media')).toBe(false);

    expect(policy.isToolAllowed({ ...server, allowedTools: ['browser_snapshot'] }, 'browser_snapshot')).toBe(true);
    expect(policy.isToolAllowed({ ...server, allowedTools: ['browser_snapshot'] }, 'browser_click')).toBe(false);
    expect(policy.isToolAllowed({ ...server, allowedTools: ['*'] }, 'browser_click')).toBe(true);
    expect(policy.isToolAllowed({ ...server, allowedTools: ['*'] }, 'browser_evaluate')).toBe(false);
    expect(policy.isToolAllowed({ ...server, allowedTools: [] }, 'browser_snapshot')).toBe(false);
  });

  it('conditionne réseau, stockage, devtools et configuration d’origines', () => {
    const networkServer = playwrightServer({
      args: ['--isolated', '--headless', '--no-webmcp', '--caps=testing,network,config', '--allowed-origins', 'http://localhost:*'],
      allowedTools: ['*'],
    });
    for (const name of policy.PLAYWRIGHT_NETWORK_TOOLS) expect(policy.isToolAllowed(networkServer, name)).toBe(true);
    expect(policy.isToolAllowed(playwrightServer(), 'browser_route')).toBe(false);
    expect(policy.playwrightBlockedReason(playwrightServer(), 'browser_route')).toContain('--caps=network');

    const storageServer = playwrightServer({
      args: ['--isolated', '--headless', '--no-webmcp', '--caps=storage', '--allowed-origins', 'http://localhost:*'],
      allowedTools: ['*'],
    });
    for (const name of policy.PLAYWRIGHT_STORAGE_TOOLS) expect(policy.isToolAllowed(storageServer, name)).toBe(true);
    expect(policy.isToolAllowed(playwrightServer(), 'browser_storage_state')).toBe(false);
    expect(policy.playwrightBlockedReason(playwrightServer(), 'browser_storage_state')).toContain('--caps=storage');
    const notIsolated = playwrightServer({
      args: ['--headless', '--no-webmcp', '--caps=storage', '--allowed-origins', 'http://localhost:*'],
    });
    expect(policy.isToolAllowed(notIsolated, 'browser_storage_state')).toBe(false);
    expect(policy.playwrightBlockedReason(notIsolated, 'browser_storage_state')).toContain('--isolated');

    const devtoolsServer = playwrightServer({ args: ['--isolated', '--headless', '--caps=devtools'], allowedTools: ['*'] });
    expect(policy.isToolAllowed(devtoolsServer, 'browser_start_tracing')).toBe(true);
    expect(policy.isToolAllowed(playwrightServer(), 'browser_start_tracing')).toBe(false);

    const root = tempDir();
    expect(() => policy.prepareServer(notIsolated, { allowedRoot: root })).toThrow(/--isolated/);
    expect(() => policy.prepareServer(
      playwrightServer({ args: ['--isolated', '--headless', '--caps=vision'] }),
      { allowedRoot: root },
    )).toThrow(/vision/);
    expect(() => policy.prepareServer(
      playwrightServer({ args: ['--isolated', '--headless', '--caps=inconnue'] }),
      { allowedRoot: root },
    )).toThrow(/Capacité Playwright/);
  });
});

describe('politique MCP Playwright : arguments, origines et chemins', () => {
  it('injecte --no-webmcp, le dossier Captures et les origines locales, puis refuse les options dangereuses', () => {
    const root = tempDir();
    const minimal = { name: 'playwright', command: launcherRelative, args: [] };
    const prepared = policy.prepareServer(minimal, { allowedRoot: root });
    expect(minimal.args).toEqual([]);
    expect(prepared.args).toContain('--no-webmcp');
    expect(prepared.args).toEqual(expect.arrayContaining(['--output-dir', path.join(root, 'Captures')]));
    expect(prepared.args).toEqual(expect.arrayContaining(['--allowed-origins', 'http://127.0.0.1:*;http://localhost:*']));

    const customOrigins = policy.prepareServer(
      playwrightServer({
        args: ['--isolated', '--headless', '--caps=testing', '--allowed-origins', 'https://staging.exemple.test;http://localhost:*'],
      }),
      { allowedRoot: root },
    );
    expect(customOrigins.args).toContain('https://staging.exemple.test;http://localhost:*');

    const insideOut = path.join(root, 'Captures', 'preuves');
    const customOut = policy.prepareServer(
      playwrightServer({ args: ['--isolated', '--headless', '--output-dir', insideOut] }),
      { allowedRoot: root },
    );
    expect(customOut.args).toContain(insideOut);
    expect(() => policy.prepareServer(
      playwrightServer({ args: ['--isolated', '--headless', '--output-dir', path.join(root, 'ailleurs')] }),
      { allowedRoot: root },
    )).toThrow(/Captures/);
    expect(() => policy.prepareServer(
      playwrightServer({ args: ['--isolated', '--headless', '--output-dir', tempDir()] }),
      { allowedRoot: root },
    )).toThrow(/dossier autorisé/);

    const forbidden = [
      ['--allow-unrestricted-file-access'],
      ['--config', 'playwright.config.json'],
      ['--extension'],
      ['--cdp-endpoint', 'http://127.0.0.1:9222'],
      ['--executable-path', 'C:/Windows/System32/cmd.exe'],
      ['--init-script', 'C:/temp/init.js'],
      ['--secrets', 'C:/temp/secrets.env'],
      ['--port', '8931'],
      ['--host', '0.0.0.0'],
      ['--vision'],
      ['--user-agent', 'test'],
      ['--no-sandbox'],
      ['positionnel'],
    ];
    for (const args of forbidden) {
      expect(() => policy.prepareServer(
        playwrightServer({ args: ['--isolated', '--headless', ...args] }),
        { allowedRoot: root },
      )).toThrow(/Playwright/);
    }

    expect(() => policy.prepareServer(
      playwrightServer({ args: ['--isolated', '--allowed-origins', '*'] }),
      { allowedRoot: root },
    )).toThrow(/Origine Playwright refusée/);
    expect(() => policy.prepareServer(
      playwrightServer({ args: ['--isolated', '--allowed-origins', 'file:///C:/'] }),
      { allowedRoot: root },
    )).toThrow(/Origine Playwright refusée/);

    const insideState = path.join(root, 'state.json');
    const statePrepared = policy.prepareServer(
      playwrightServer({ args: ['--isolated', '--headless', '--storage-state', 'state.json'] }),
      { allowedRoot: root },
    );
    expect(statePrepared.args).toContain(insideState);
    expect(() => policy.prepareServer(
      playwrightServer({ args: ['--isolated', '--headless', '--storage-state', path.join(tempDir(), 'state.json')] }),
      { allowedRoot: root },
    )).toThrow(/dossier autorisé/);
    expect(() => policy.prepareServer(
      playwrightServer({ args: ['--isolated', '--headless', '--user-data-dir', path.join(tempDir(), 'profil')] }),
      { allowedRoot: root },
    )).toThrow(/dossier autorisé/);

    const storagePrepared = policy.prepareServer(
      playwrightServer({ args: ['--isolated', '--headless', '--caps=storage'] }),
      { allowedRoot: root },
    );
    expect(storagePrepared.args).toContain('storage');
    expect(() => policy.prepareServer(
      playwrightServer({ args: ['--headless', '--caps=storage'] }),
      { allowedRoot: root },
    )).toThrow(/isolated/);
  });

  it('contrôle les URL de navigation et tous les chemins dans le dossier autorisé', () => {
    const root = tempDir();
    const outside = tempDir();
    const server = playwrightServer();
    const settings = { allowedRoot: root };

    const navigation = policy.prepareArgs(server, { url: 'http://localhost:5173/accueil' }, settings, 'browser_navigate');
    expect(navigation.url).toBe('http://localhost:5173/accueil');
    expect(policy.prepareArgs(server, { url: 'http://127.0.0.1:8787/' }, settings, 'browser_navigate').url)
      .toBe('http://127.0.0.1:8787/');
    for (const url of ['https://exemple.test/', 'file:///C:/Windows/win.ini', 'javascript:alert(1)', 'data:text/plain,ok', 'http://u:p@localhost/']) {
      expect(() => policy.prepareArgs(server, { url }, settings, 'browser_navigate')).toThrow(/Playwright|URL/);
    }
    const staging = playwrightServer({
      args: ['--isolated', '--headless', '--allowed-origins', 'https://staging.exemple.test'],
    });
    expect(policy.prepareArgs(staging, { url: 'https://staging.exemple.test/page' }, settings, 'browser_navigate').url)
      .toBe('https://staging.exemple.test/page');
    expect(() => policy.prepareArgs(staging, { url: 'https://autre.exemple.test/' }, settings, 'browser_navigate'))
      .toThrow(/origine non autorisée/);

    expect(policy.prepareArgs(server, { filename: 'ok.png' }, settings, 'browser_take_screenshot').filename)
      .toBe(path.join(root, 'Captures', 'ok.png'));
    expect(policy.prepareArgs(server, { filename: 'Captures/sous/ok.png' }, settings, 'browser_take_screenshot').filename)
      .toBe(path.join(root, 'Captures', 'sous', 'ok.png'));
    expect(policy.prepareArgs(server, {}, settings, 'browser_take_screenshot')).toEqual({});
    expect(() => policy.prepareArgs(server, { filename: '../evade.png' }, settings, 'browser_take_screenshot'))
      .toThrow(/dossier autorisé/);
    expect(() => policy.prepareArgs(server, { filename: 'notes/ok.png' }, settings, 'browser_take_screenshot'))
      .toThrow(/Captures/);
    expect(() => policy.prepareArgs(server, { filename: path.join(outside, 'ok.png') }, settings, 'browser_take_screenshot'))
      .toThrow(/dossier autorisé/);
    expect(policy.prepareArgs(server, { filename: 'preuve.pdf' }, settings, 'browser_pdf_save').filename)
      .toBe(path.join(root, 'Captures', 'preuve.pdf'));
    expect(() => policy.prepareArgs(server, { filename: 'ailleurs/preuve.pdf' }, settings, 'browser_pdf_save'))
      .toThrow(/Captures/);
    expect(() => policy.prepareArgs(server, { filename: 'preuve.pdf' }, { allowedRoot: '' }, 'browser_pdf_save'))
      .toThrow(/dossier de travail autorisé/);

    const uploadFile = path.join(root, 'piece-jointe.txt');
    const outsideFile = path.join(outside, 'secret.txt');
    const directory = path.join(root, 'sous-dossier');
    fs.writeFileSync(uploadFile, 'contenu autorisé');
    fs.writeFileSync(outsideFile, 'secret');
    fs.mkdirSync(directory);
    expect(policy.prepareArgs(server, { paths: ['piece-jointe.txt'] }, settings, 'browser_file_upload'))
      .toEqual({ paths: [uploadFile] });
    expect(() => policy.prepareArgs(server, { paths: [outsideFile] }, settings, 'browser_file_upload'))
      .toThrow(/dossier autorisé/);
    expect(() => policy.prepareArgs(server, { paths: ['sous-dossier'] }, settings, 'browser_file_upload'))
      .toThrow(/fichier/);
    expect(() => policy.prepareArgs(server, { paths: ['absent.txt'] }, settings, 'browser_file_upload'))
      .toThrow(/introuvable/);

    expect(policy.prepareArgs(server, { filename: 'snapshot.txt' }, settings, 'browser_snapshot').filename)
      .toBe(path.join(root, 'snapshot.txt'));
    expect(() => policy.prepareArgs(server, { filename: '../snapshot.txt' }, settings, 'browser_snapshot'))
      .toThrow(/dossier autorisé/);

    expect(policy.prepareArgs(server, { filename: 'session.json' }, settings, 'browser_storage_state').filename)
      .toBe(path.join(root, 'session.json'));
    expect(() => policy.prepareArgs(server, { filename: outsideFile }, settings, 'browser_storage_state'))
      .toThrow(/dossier autorisé/);
    expect(policy.prepareArgs(server, { filename: uploadFile }, settings, 'browser_set_storage_state').filename)
      .toBe(uploadFile);
    expect(() => policy.prepareArgs(server, { filename: outsideFile }, settings, 'browser_set_storage_state'))
      .toThrow(/dossier autorisé/);
  });

  it('résout le lanceur local .cjs et le cli.js de @playwright/mcp via Electron comme Node', () => {
    const root = tempDir();
    const invocation = resolveInvocation(
      { name: 'playwright', command: launcherRelative, args: ['--isolated', '--headless'] },
      { allowedRoot: root },
    );
    expect(invocation.nodeScript).toBe(true);
    expect(invocation.command).toBe(process.execPath);
    expect(path.normalize(invocation.argv[0])).toBe(path.resolve(__dirname, '..', 'electron', 'playwright-mcp-launcher.cjs'));
    expect(invocation.argv).toContain('--headless');
    expect(invocation.argv).toContain('--no-webmcp');
    expect(invocation.argv).toContain('--output-dir');
    expect(() => resolveInvocation(
      { name: 'playwright', command: 'C:/outils/playwright.cmd', args: [] },
      { allowedRoot: root },
    )).toThrow(/\.cmd|\.bat/);

    const cli = launcher.resolveCliPath();
    expect(fs.existsSync(cli)).toBe(true);
    expect(cli.replace(/\\/g, '/')).toMatch(/node_modules\/@playwright\/mcp\/cli\.js$/);
  });

  it('accepte le modèle Playwright dans cleanMcpServers sans nouveau champ', () => {
    const row = playwrightServer();
    const cleaned = validate.cleanMcpServers(JSON.stringify([row]));
    expect(JSON.parse(cleaned)).toEqual([row]);
    expect(cleaned.includes('browser_run_code_unsafe')).toBe(false);
    expect(cleaned.includes('browser_evaluate')).toBe(false);
  });
});

describe('client MCP Playwright : liste blanche, médias, délais et audit', () => {
  it('filtre les outils, refuse les dangereux et enregistre les captures avec le préfixe playwright', async () => {
    const root = tempDir();
    const client = makeClient({ FAKE_MCP_MODE: 'playwright' });
    const settings = playwrightSettings(root);
    const listed = await client.listTools(settings, 'playwright');
    const names = listed.tools.map((row: any) => row.name);
    expect(listed.server).toBe('playwright');
    for (const name of readonlyAllowed) expect(names).toContain(name);
    expect(names).not.toContain('browser_click');
    expect(names).not.toContain('browser_run_code_unsafe');
    expect(names).not.toContain('browser_evaluate');
    expect(names).not.toContain('browser_storage_state');
    expect(names).not.toContain('browser_route');
    expect(names).not.toContain('browser_mouse_click_xy');
    expect(names).not.toContain('browser_webmcp_list');
    expect(names).not.toContain('browser_emulate_media');

    const navigated = await client.callTool(settings, {
      server: 'playwright',
      tool: 'browser_navigate',
      arguments: { url: 'http://localhost:5173/accueil' },
    });
    expect(navigated.ok).toBe(true);
    await expect(client.callTool(settings, {
      server: 'playwright',
      tool: 'browser_navigate',
      arguments: { url: 'https://exemple.test/' },
    })).rejects.toThrow(/origine non autorisée/);

    const shot = await client.callTool(settings, {
      server: 'playwright',
      tool: 'browser_take_screenshot',
      arguments: {},
    });
    expect(shot.ok).toBe(true);
    expect(shot.images).toHaveLength(1);
    const image = shot.images[0];
    expect(image.relativePath).toMatch(/^Captures\/playwright-.+\.png$/);
    expect(path.dirname(image.path)).toBe(path.join(root, 'Captures'));
    expect(image.bytes).toBe(PNG_BYTES.length);
    expect(image.sha256).toBe(crypto.createHash('sha256').update(PNG_BYTES).digest('hex'));
    expect(fs.existsSync(image.path)).toBe(true);
    expect(shot.text).toContain(image.path);
    expect(shot.text).not.toContain('iVBOR');
    expect(shot.text).not.toMatch(/[A-Za-z0-9+/]{80,}={0,2}/);

    await expect(client.callTool(settings, {
      server: 'playwright',
      tool: 'browser_take_screenshot',
      arguments: { filename: '../evade.png' },
    })).rejects.toThrow(/dossier autorisé/);

    for (const tool of ['browser_run_code_unsafe', 'browser_evaluate']) {
      await expect(client.callTool(settings, { server: 'playwright', tool, arguments: {} }))
        .rejects.toMatchObject({ message: expect.stringMatching(/bloqué/i) });
    }
    await expect(client.callTool(settings, { server: 'playwright', tool: 'browser_click', arguments: {} }))
      .rejects.toThrow(/liste blanche/);
    await expect(client.callTool(settings, { server: 'playwright', tool: 'browser_storage_state', arguments: {} }))
      .rejects.toThrow(/stockage|bloqué|liste blanche/i);

    const config = await client.callTool(settings, {
      server: 'playwright',
      tool: 'browser_get_config',
      arguments: {},
    });
    expect(config.ok).toBe(true);
    const configPayload = JSON.parse(config.text);
    expect(configPayload.args).toContain('--no-webmcp');
    expect(configPayload.args).toContain(path.join(root, 'Captures'));

    const wildcard = await client.callTool(
      playwrightSettings(root, {
        args: ['--isolated', '--headless', '--caps=testing,network,config', '--allowed-origins', 'http://localhost:*'],
        allowedTools: ['*'],
      }),
      { server: 'playwright', tool: 'browser_route', arguments: { url: '**/api/**' } },
    );
    expect(wildcard.ok).toBe(true);
    await expect(client.callTool(
      playwrightSettings(root, {
        args: ['--isolated', '--headless', '--caps=testing,network,config', '--allowed-origins', 'http://localhost:*'],
        allowedTools: ['*'],
      }),
      { server: 'playwright', tool: 'browser_evaluate', arguments: { function: '() => 1' } },
    )).rejects.toThrow(/bloqué par défaut/);
    await expect(client.callTool(
      playwrightSettings(root, {
        args: ['--isolated', '--headless', '--caps=testing,network,config', '--allowed-origins', 'http://localhost:*'],
        allowedTools: ['*'],
      }),
      { server: 'playwright', tool: 'browser_storage_state', arguments: {} },
    )).rejects.toThrow(/stockage/i);

    const storageSettings = playwrightSettings(root, {
      args: ['--isolated', '--headless', '--caps=storage', '--allowed-origins', 'http://localhost:*'],
      allowedTools: ['*'],
    });
    const stored = await client.callTool(storageSettings, {
      server: 'playwright',
      tool: 'browser_storage_state',
      arguments: { filename: 'session-test.json' },
    });
    expect(stored.ok).toBe(true);
    expect(JSON.parse(stored.text).arguments.filename).toBe(path.join(root, 'session-test.json'));
    await expect(client.listTools(playwrightSettings(root, {
      args: ['--headless', '--caps=storage', '--allowed-origins', 'http://localhost:*'],
    }), 'playwright')).rejects.toThrow(/isolated/);

    expect(TOOL_TIMEOUT_MS.browser_navigate).toBeGreaterThanOrEqual(45000);
    expect(TOOL_TIMEOUT_MS.browser_take_screenshot).toBeGreaterThanOrEqual(45000);
    expect(TOOL_TIMEOUT_MS.browser_pdf_save).toBeGreaterThanOrEqual(45000);
    expect(TOOL_TIMEOUT_MS.sleep).toBeUndefined();
  });

  it('préfixe générique mcp-media pour un serveur inconnu', async () => {
    const root = tempDir();
    const client = makeClient();
    const settings = {
      allowedRoot: root,
      mcpServers: JSON.stringify([{ name: 'custom', command: fakeMcpPath, args: [], enabled: true }]),
    };
    const result = await client.callTool(settings, {
      server: 'custom',
      tool: 'image',
      arguments: {},
    });
    expect(result.images).toHaveLength(1);
    expect(result.images[0].relativePath).toMatch(/^Captures\/mcp-media-.+\.png$/);
    expect(result.text).not.toContain('iVBOR');
    expect(media.saveImage({ data: PNG_BYTES.toString('base64'), mimeType: 'image/png' }, { allowedRoot: root }).relativePath)
      .toMatch(/^Captures\/mcp-media-/);
  });

  it('exige la confirmation, journalise l’audit et conserve 62 outils, 12 onglets et 21 scénarios', async () => {
    const root = tempDir();
    const dataDir = tempDir('nexus-playwright-data-');
    await artifacts.init({ dir: dataDir, encrypt: echoCrypto.encrypt, decrypt: echoCrypto.decrypt });
    const settings = baseSettings(root, {
      mcpServers: JSON.stringify([{
        name: 'playwright',
        command: fakeMcpPath,
        args: playwrightServer().args,
        enabled: true,
        allowedTools: readonlyAllowed,
      }]),
    });
    expect(toolsModule.requiresApproval('mcp_call_tool', capabilities.capabilitiesFor('mcp_call_tool'), settings, {})).toBe(true);
    expect(toolsModule.requiresApproval('mcp_list_tools', capabilities.capabilitiesFor('mcp_list_tools'), settings, {})).toBe(false);

    const toolbox = toolsModule.createToolbox({
      dataDir,
      settings,
      getSettings: () => settings,
      approval: approvalModule.createApproval({ autoApprove: () => true }),
      env: { ...process.env, FAKE_MCP_MODE: 'playwright' },
      baseDir: root,
    });
    try {
      expect(toolbox.tools).toHaveLength(62);
      const result = await toolbox.execute(
        'mcp_call_tool',
        { server: 'playwright', tool: 'browser_snapshot', arguments: {} },
        { runId: 'pw-audit', settings },
      );
      expect(result.ok).toBe(true);
      expect(result.tool).toBe('browser_snapshot');
      await expect(toolbox.execute(
        'mcp_call_tool',
        { server: 'playwright', tool: 'browser_evaluate', arguments: { function: '() => 1' } },
        { runId: 'pw-audit', settings },
      )).rejects.toThrow(/bloqué par défaut/);
    } finally {
      toolbox.close();
    }

    const events = audit.listEvents(dataDir, 300);
    expect(events.some((row: any) => row.type === 'approval_granted' && row.tool === 'mcp_call_tool')).toBe(true);
    expect(events.some((row: any) => row.type === 'tool_call' && row.tool === 'mcp_call_tool')).toBe(true);
    expect(events.some((row: any) => row.type === 'tool_result' && row.tool === 'mcp_call_tool')).toBe(true);
    expect(audit.verify(dataDir).ok).toBe(true);

    expect(Object.keys(capabilities.CAPABILITIES)).toHaveLength(62);
    const agentSource = fs.readFileSync(path.resolve(__dirname, '..', 'src', 'pages', 'Agent.tsx'), 'utf8');
    const tabsBlock = agentSource.slice(agentSource.indexOf('const TABS'), agentSource.indexOf('];', agentSource.indexOf('const TABS')));
    expect(tabsBlock.match(/\{ id: '/g) || []).toHaveLength(12);
    expect(evals.status(dataDir).scenarios).toHaveLength(21);
  });
});

describe('pack Markdown statique Playwright MCP', () => {
  it('fournit 2 compétences et 2 commandes valides, sans script, avec manifeste et épingles', async () => {
    const catalog = playwrightPack.list();
    expect(catalog.id).toBe('playwright-mcp');
    expect(catalog.title).toBe('Pack Playwright MCP');
    expect(catalog.items).toHaveLength(4);
    expect(catalog.items.filter((item: any) => item.kind === 'skill').map((item: any) => item.name).sort())
      .toEqual(['audit-ui-playwright', 'test-parcours-playwright']);
    expect(catalog.items.filter((item: any) => item.kind === 'command').map((item: any) => item.name).sort())
      .toEqual(['audit-ui-playwright', 'test-parcours-playwright']);
    expect(catalog.items.every((item: any) => item.valid && item.findings.length === 0)).toBe(true);
    expect(catalog.items.every((item: any) => /^[a-f0-9]{64}$/.test(item.sha256))).toBe(true);
    expect(catalog.manifestStatus).toEqual({ ok: true, problems: [], checked: 4, total: 4 });
    expect(catalog.attribution).toContain('Playwright MCP');
    expect(catalog.attribution).toContain('Apache-2.0');

    const root = playwrightPack.packRoot();
    const files = fs.readdirSync(root, { withFileTypes: true }).flatMap((entry: any) => {
      const full = path.join(root, entry.name);
      return entry.isDirectory()
        ? fs.readdirSync(full).map((name) => `${entry.name}/${name}`)
        : [entry.name];
    }).sort();
    expect(files).toEqual([
      'NOTICE.md', 'README.md', 'commands/audit-ui-playwright.md', 'commands/test-parcours-playwright.md',
      'manifest.json', 'skills/audit-ui-playwright.md', 'skills/test-parcours-playwright.md',
    ]);
    expect(files.some((file) => /\.(?:js|cjs|mjs|sh|ps1|bat|cmd|py|exe|dll|png|jpe?g|webp|svg|mp4|zip)$/i.test(file))).toBe(false);
    for (const item of catalog.items) {
      const markdown = fs.readFileSync(path.join(root, item.file), 'utf8');
      expect(markdown).not.toMatch(/^\s*#!/m);
      expect(markdown).not.toMatch(/^\s*allowed-tools\s*:/im);
      expect(markdown).not.toMatch(/\]\(https?:\/\//);
      expect(markdown).toContain('browser_run_code_unsafe');
      expect(markdown).toContain('browser_evaluate');
      expect(markdown).toContain('Captures');
      expect(markdown).toContain('confirmation');
    }
    const commandBodies = catalog.items.filter((item: any) => item.kind === 'command')
      .map((item: any) => fs.readFileSync(path.join(root, item.file), 'utf8'));
    for (const body of commandBodies) expect(body).toContain('{{prompt}}');

    const tampered = {
      ...catalog.manifest,
      items: catalog.manifest.items.map((item: any, index: number) => (index === 0 ? { ...item, sha256: 'f'.repeat(64) } : item)),
    };
    expect(packManifest.verifyManifest(root, tampered).ok).toBe(false);
  });

  it('importe manuellement les 4 éléments avec source distincte, épingles SHA-256 et audit', async () => {
    const dataDir = tempDir('nexus-playwright-pack-');
    await artifacts.init({ dir: dataDir, encrypt: echoCrypto.encrypt, decrypt: echoCrypto.decrypt });
    const catalog = playwrightPack.list();
    const first = playwrightPack.importItems(dataDir, {});
    expect(first.imported).toHaveLength(4);
    expect(first.skipped).toEqual([]);
    expect(first.errors).toEqual([]);
    expect(first.manifest.ok).toBe(true);

    const storedSkills = skills.list(dataDir).filter((row: any) => row.source === 'playwright-mcp');
    const storedCommands = commands.list(dataDir).filter((row: any) => row.source === 'playwright-mcp');
    expect(storedSkills.map((row: any) => row.name).sort()).toEqual(['audit-ui-playwright', 'test-parcours-playwright']);
    expect(storedCommands.map((row: any) => row.name).sort()).toEqual(['audit-ui-playwright', 'test-parcours-playwright']);
    expect(skills.list(dataDir).every((row: any) => row.source !== 'evolution')).toBe(true);

    const pins = packManifest.listPins(dataDir).filter((row: any) => row.pack === 'playwright-mcp');
    expect(pins).toHaveLength(4);
    expect(catalog.items.every((item: any) => pins.some((pin: any) => (
      pin.kind === item.kind && pin.name === item.name && pin.sha256 === item.sha256
    )))).toBe(true);
    expect(audit.listEvents(dataDir, 200).some((event: any) => event.type === 'playwright_pack_import')).toBe(true);
    expect(audit.verify(dataDir).ok).toBe(true);

    const expanded = commands.expandPrompt(dataDir, '/audit-ui-playwright http://localhost:5173');
    expect(expanded.matched).toBe(true);
    expect(expanded.prompt).toContain('http://localhost:5173');
    expect(expanded.prompt).not.toContain('{{prompt}}');

    const second = playwrightPack.importItems(dataDir, {});
    expect(second.imported).toEqual([]);
    expect(second.skipped).toHaveLength(4);
    expect(second.skipped.every((row: any) => row.reason === 'already_imported')).toBe(true);

    const handlers = new Map<string, (payload?: any) => any>();
    registerDecepticon({
      handle: (channel: string, fn: (payload?: any) => any) => handlers.set(channel, fn),
      dataDir,
      store: { getSettings: () => ({ allowedRoot: dataDir }), saveSettings: () => {} },
      requests: null,
    });
    expect(handlers.has('playwright-pack:list')).toBe(true);
    expect(handlers.has('playwright-pack:import')).toBe(true);
    expect(handlers.get('playwright-pack:list')?.().items).toHaveLength(4);
  });
});
