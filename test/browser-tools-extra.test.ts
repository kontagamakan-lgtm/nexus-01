/* eslint-disable @typescript-eslint/no-explicit-any */
import { afterEach, describe, expect, it, vi } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { createRealCrypto } from './helpers/backend-fixtures';

const require = createRequire(import.meta.url);
const { createBrowserTools, parseAllowedDomains, domainAllowed, validateBrowserUrl } = require('../electron/browser-tools.cjs') as any;
const artifacts = require('../electron/artifacts.cjs') as any;

const tempDirs: string[] = [];

function tempDir(prefix = 'nexus-browser-'): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
  tempDirs.push(dir);
  return dir;
}

function fakeSession() {
  return {
    setPermissionRequestHandler: vi.fn(),
    setPermissionCheckHandler: vi.fn(),
    setDevicePermissionHandler: vi.fn(),
    setBluetoothPairingHandler: vi.fn(),
    setDisplayMediaRequestHandler: vi.fn(),
  };
}

function makeWindowClass(state: { responder?: (code: string) => unknown; loadError?: Error } = {}) {
  return class FakeBrowserWindow {
    opts: any;
    destroyed = false;
    url = '';
    handlers: Record<string, (...args: any[]) => void> = {};
    webContents: any;
    constructor(opts: any) {
      (FakeBrowserWindow as any).lastInstance = this;
      this.opts = opts;
      let session = fakeSession();
      this.webContents = {
        get session() {
          return session;
        },
        set session(value) {
          session = value;
        },
        setWindowOpenHandler: vi.fn(() => ({ action: 'deny' })),
        on: vi.fn((event: string, fn: any) => {
          this.handlers[event] = fn;
        }),
        isDestroyed: () => this.destroyed,
        getURL: () => this.url,
        loadURL: vi.fn(async (url: string) => {
          if (state.loadError) throw state.loadError;
          this.url = url;
        }),
        executeJavaScript: vi.fn(async (code: string) => {
          if (state.responder) return state.responder(code);
          if (code.includes('document.title')) {
            return {
              url: this.url,
              title: 'Titre de page secret sk-12345678901234567890',
              text: 'Contenu utile de la page '.repeat(30) + 'sk-12345678901234567890 fin',
              links: [
                { text: 'ok', href: 'http://127.0.0.1:8080/suite' },
                { text: 'interdit', href: 'https://evil.test/x' },
                { text: 'invalide', href: '%%%' },
              ],
              inputs: [{ tag: 'input', type: 'text', name: 'q', id: 'q', placeholder: 'Chercher' }],
            };
          }
          if (code.includes("dispatchEvent(new Event('input'")) return true;
          return true;
        }),
        capturePage: vi.fn(async () => ({ toPNG: () => Buffer.from('png-data') })),
      };
    }
    async loadURL(url: string) {
      if (state.loadError) throw state.loadError;
      this.url = url;
    }
    destroy() {
      this.destroyed = true;
    }
    isDestroyed() {
      return this.destroyed;
    }
  };
}

function toolByName(instance: any, name: string) {
  const tool = instance.tools.find((row: any) => row.name === name);
  if (!tool) throw new Error(`Outil introuvable : ${name}`);
  return tool;
}

async function readyArtifacts(dataDir: string) {
  const bridge = createRealCrypto();
  await artifacts.init({ dir: dataDir, encrypt: bridge.encrypt, decrypt: bridge.decrypt });
}

afterEach(() => {
  artifacts.reset();
  for (const dir of tempDirs.splice(0)) {
    try {
      fs.rmSync(dir, { recursive: true, force: true });
    } catch {
      // Déjà supprimé.
    }
  }
});

describe('browser-tools : domaine et validation', () => {
  it('normalise les domaines et vérifie les sous-domaines', () => {
    expect(parseAllowedDomains('https://Example.com/a, *.exemple.fr; sous.test.')).toEqual([
      'example.com',
      'exemple.fr',
      'sous.test',
    ]);
    expect(parseAllowedDomains([' https://a.test/x ', '', null])).toEqual(['a.test']);
    expect(domainAllowed('sub.example.com', ['example.com'])).toBe(true);
    expect(domainAllowed('example.com.', ['example.com'])).toBe(true);
    expect(domainAllowed('evil-example.com', ['example.com'])).toBe(false);
    expect(domainAllowed('', ['example.com'])).toBe(false);
    const url = validateBrowserUrl('https://sub.example.com/page', {
      browserAllowedDomains: 'example.com',
    });
    expect(url.hostname).toBe('sub.example.com');
    expect(() => validateBrowserUrl('ftp://example.com', { browserAllowedDomains: 'example.com' })).toThrow(/http/i);
    expect(() => validateBrowserUrl('nimporte quoi', { browserAllowedDomains: 'example.com' })).toThrow(/invalide/i);
    expect(() => validateBrowserUrl('https://example.com', { browserAllowedDomains: '' })).toThrow(/Aucun domaine/i);
    expect(() => validateBrowserUrl('http://localhost:8080', { browserAllowedDomains: 'example.com' })).toThrow(/non autorisé/i);
    expect(parseAllowedDomains('*')).toEqual(['*']);
    expect(domainAllowed('nimporte-quel-site.test', ['*'])).toBe(true);
    expect(validateBrowserUrl('https://exemple.org/page', { browserAllowedDomains: '*' }).hostname).toBe('exemple.org');
    expect(() => validateBrowserUrl('http://localhost:8080', { browserAllowedDomains: '*' })).toThrow(/locale/i);
    expect(() => validateBrowserUrl('http://127.0.0.1/', { browserAllowedDomains: '*' })).toThrow(/locale/i);
  });

  it('gère les options absentes, le navigateur désactivé et les erreurs de lecture', async () => {
    const dataDir = tempDir();
    const settings = { browserEnabled: true, browserAllowedDomains: '127.0.0.1' };
    const noWindow = createBrowserTools({ dataDir, getSettings: () => settings });
    await expect(toolByName(noWindow, 'browser_open').execute({ url: 'http://127.0.0.1:8080/' })).rejects.toThrow(/pas disponible/i);
    expect(noWindow.getState()).toEqual({ open: false, lastBlocked: '' });
    noWindow.close();

    const disabled = createBrowserTools({ BrowserWindow: makeWindowClass(), dataDir, getSettings: () => ({ browserEnabled: false }) });
    await expect(toolByName(disabled, 'browser_open').execute({ url: 'http://127.0.0.1/' })).rejects.toThrow(/désactivé/i);
    await expect(toolByName(disabled, 'browser_text').execute({})).rejects.toThrow(/désactivé/i);

    const defaultSettings = createBrowserTools({ BrowserWindow: makeWindowClass(), dataDir });
    expect((await toolByName(defaultSettings, 'browser_status').execute()).enabled).toBe(false);
    expect((await toolByName(defaultSettings, 'browser_status').execute()).available).toBe(true);

    const broken = createBrowserTools({
      BrowserWindow: makeWindowClass({ responder: () => { throw new Error('script cassé'); } }),
      dataDir,
      getSettings: () => settings,
    });
    await expect(toolByName(broken, 'browser_open').execute({ url: 'http://127.0.0.1:8080/' })).rejects.toThrow(/Lecture de la page impossible/i);
  });
});

describe('browser-tools : parcours complet avec fausse fenêtre', () => {
  it('ouvre, lit, extrait, remplit, capture, clique et ferme', async () => {
    const dataDir = tempDir();
    await readyArtifacts(dataDir);
    const settings = { browserEnabled: true, browserAllowedDomains: '127.0.0.1' };
    const state: { responder?: (code: string) => unknown; loadError?: Error } = {};
    const FakeWindow = makeWindowClass(state);
    const instance = createBrowserTools({
      BrowserWindow: FakeWindow,
      dataDir,
      getSettings: () => settings,
    });
    expect((await toolByName(instance, 'browser_status').execute()).open).toBe(false);
    const opened = await toolByName(instance, 'browser_open').execute({
      url: 'http://127.0.0.1:8080/page',
      maxChars: 500,
    });
    expect(opened.title).toContain('[MASQUÉ');
    expect(opened.text.length).toBeLessThanOrEqual(500);
    expect(opened.links[0]).toMatchObject({ allowed: true });
    expect(opened.links[1]).toMatchObject({ allowed: false });
    expect(opened.links[2]).toMatchObject({ allowed: false });
    expect(opened.inputs).toHaveLength(1);
    expect(opened.text.length).toBeLessThanOrEqual(3000);
    expect(instance.getState().open).toBe(true);
    const win = (FakeWindow as any).lastInstance;
    expect(win.opts.webPreferences).toMatchObject({
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      webSecurity: true,
      webviewTag: false,
      allowRunningInsecureContent: false,
    });
    expect(win.webContents.session.setPermissionRequestHandler).toHaveBeenCalled();

    const text = await toolByName(instance, 'browser_text').execute({ maxChars: 10 });
    expect(text.text.length).toBeLessThanOrEqual(200);
    expect(text.truncated).toBe(true);
    const links = await toolByName(instance, 'browser_extract_links').execute({});
    expect(links.links).toHaveLength(3);
    expect(links.inputs).toHaveLength(1);

    const filled = await toolByName(instance, 'browser_fill_form').execute({ selector: '#q', value: 'pommes' });
    expect(filled).toEqual({ filled: true, selector: '#q' });

    win.webContents.capturePage.mockRejectedValueOnce(new Error('UnknownVizError'));
    const shot = await toolByName(instance, 'browser_screenshot').execute({});
    expect(shot.bytes).toBeGreaterThan(0);
    expect(fs.existsSync(shot.file)).toBe(true);
    expect(win.webContents.capturePage).toHaveBeenCalledTimes(2);

    const clickedSelector = await toolByName(instance, 'browser_click').execute({ selector: '#q' });
    expect(clickedSelector.url).toContain('127.0.0.1');
    const clickedLink = await toolByName(instance, 'browser_click').execute({ index: 0 });
    expect(clickedLink.title).toContain('[MASQUÉ');
    await expect(toolByName(instance, 'browser_click').execute({})).rejects.toThrow(/Indiquez un index/i);
    await expect(toolByName(instance, 'browser_click').execute({ index: 99 })).rejects.toThrow(/introuvable/i);
    state.responder = () => ({ url: 'https://evil.test/', title: 'x', text: 'x', links: [{ href: 'https://evil.test/' }] });
    await expect(toolByName(instance, 'browser_text').execute({})).rejects.toThrow(/quitté les domaines/i);
    state.responder = (code) => {
      if (code.includes('document.title')) {
        return {
          url: 'http://127.0.0.1:8080/page',
          title: 'ok',
          text: 'ok',
          links: [{ text: 'evil', href: 'https://evil.test/' }, { text: 'ok', href: 'http://127.0.0.1:8080/a' }],
        };
      }
      return true;
    };
    await expect(toolByName(instance, 'browser_click').execute({ index: 0 })).rejects.toThrow(/autorisé/i);
    state.responder = (code) => {
      if (code.includes('document.title')) {
        return { url: 'http://127.0.0.1:8080/page', title: 'ok', text: 'ok', links: [{ text: 'ok', href: 'http://127.0.0.1:8080/a' }] };
      }
      return true;
    };
    const okLink = await toolByName(instance, 'browser_click').execute({ index: 0 });
    expect(okLink.title).toBe('ok');

    state.responder = () => {
      throw new Error('script cassé');
    };
    await expect(toolByName(instance, 'browser_click').execute({ selector: '#q' })).rejects.toThrow(/Clic impossible/i);
    await expect(toolByName(instance, 'browser_fill_form').execute({ selector: '#q', value: 'x' })).rejects.toThrow(/Remplissage impossible/i);
    state.responder = () => false;
    await expect(toolByName(instance, 'browser_fill_form').execute({ selector: '#absent', value: 'x' })).rejects.toThrow(/Champ introuvable/i);
    state.responder = undefined;
    win.webContents.capturePage = undefined;
    await expect(toolByName(instance, 'browser_screenshot').execute({})).rejects.toThrow(/Capture indisponible/i);
    const closed = await toolByName(instance, 'browser_close').execute({});
    expect(closed).toEqual({ closed: true });
    expect((await toolByName(instance, 'browser_close').execute({})).closed).toBe(false);
    expect((await toolByName(instance, 'browser_status').execute()).open).toBe(false);
  });

  it('bloque les navigations, redirections et fenêtres non autorisées', async () => {
    const dataDir = tempDir();
    const settings = { browserEnabled: true, browserAllowedDomains: '127.0.0.1' };
    const FakeWindow = makeWindowClass();
    const instance = createBrowserTools({ BrowserWindow: FakeWindow, dataDir, getSettings: () => settings });
    await toolByName(instance, 'browser_open').execute({ url: 'http://127.0.0.1:8080/page' });
    const win = (FakeWindow as any).lastInstance;
    for (const eventName of ['will-navigate', 'will-redirect']) {
      const handler = win.handlers[eventName];
      expect(handler).toBeTypeOf('function');
      const blocked = { preventDefault: vi.fn() };
      handler(blocked, 'https://evil.test/x');
      expect(blocked.preventDefault).toHaveBeenCalled();
      expect(instance.getState().lastBlocked).toBe('evil.test');
      const allowed = { preventDefault: vi.fn() };
      handler(allowed, 'http://127.0.0.1:8080/next');
      expect(allowed.preventDefault).not.toHaveBeenCalled();
      const invalid = { preventDefault: vi.fn() };
      handler(invalid, '%%%');
      expect(invalid.preventDefault).toHaveBeenCalled();
      expect(instance.getState().lastBlocked).toBe('adresse invalide');
    }
    expect(win.webContents.setWindowOpenHandler.mock.calls.at(-1)?.[0]({ url: 'https://evil.test' })).toEqual({ action: 'deny' });
    win.destroy = () => {
      throw new Error('déjà détruit');
    };
    expect((await toolByName(instance, 'browser_close').execute({})).closed).toBe(true);
  });

  it('échoue immédiatement sur une erreur de capture non transitoire', async () => {
    const dataDir = tempDir();
    const settings = { browserEnabled: true, browserAllowedDomains: '127.0.0.1' };
    const FakeWindow = makeWindowClass();
    const instance = createBrowserTools({ BrowserWindow: FakeWindow, dataDir, getSettings: () => settings });
    await toolByName(instance, 'browser_open').execute({ url: 'http://127.0.0.1:8080/page' });
    const win = (FakeWindow as any).lastInstance;
    win.webContents.capturePage = vi.fn().mockRejectedValue(new Error('Capture cassée'));
    await expect(toolByName(instance, 'browser_screenshot').execute({})).rejects.toThrow(/Capture cassée/);
    expect(win.webContents.capturePage).toHaveBeenCalledTimes(1);
  });

  it('signale une navigation en échec', async () => {
    const dataDir = tempDir();
    const settings = { browserEnabled: true, browserAllowedDomains: '127.0.0.1' };
    const FakeWindow = makeWindowClass({ loadError: new Error('page absente') });
    const instance = createBrowserTools({ BrowserWindow: FakeWindow, dataDir, getSettings: () => settings });
    await expect(toolByName(instance, 'browser_open').execute({ url: 'http://127.0.0.1:8080/page' })).rejects.toThrow(/Navigation impossible/i);
  });
});
