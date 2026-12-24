/* eslint-disable @typescript-eslint/no-explicit-any */
import { createRequire } from 'node:module';
import { describe, expect, it, vi } from 'vitest';

const require = createRequire(import.meta.url);
const security = require('../electron/window-security.cjs') as any;

function fakeEvent() {
  return { preventDefault: vi.fn() };
}

describe('window-security', () => {
  it('filtre les URL externes vers http(s) et mailto uniquement', () => {
    expect(security.isSafeExternalUrl('https://exemple.test/page')).toBe(true);
    expect(security.isSafeExternalUrl('http://localhost:8080')).toBe(true);
    expect(security.isSafeExternalUrl('mailto:test@exemple.test')).toBe(true);
    expect(security.isSafeExternalUrl('javascript:alert(1)')).toBe(false);
    expect(security.isSafeExternalUrl('file:///C:/secret.txt')).toBe(false);
    expect(security.isSafeExternalUrl('data:text/html,<script>')).toBe(false);
    expect(security.isSafeExternalUrl('mailto:test@exemple.test "x"')).toBe(false);
    expect(security.isSafeExternalUrl('https://exemple.test/a b')).toBe(false);
    expect(security.isSafeExternalUrl('https://exemple.test/\ncommande')).toBe(false);
    expect(security.isSafeExternalUrl('https://exemple.test/<script>')).toBe(false);
    expect(security.isSafeExternalUrl(null)).toBe(false);
    expect(security.isSafeExternalUrl(123)).toBe(false);

    const shell = { openExternal: vi.fn() };
    expect(security.openExternalAllowed('https://exemple.test', shell)).toBe(true);
    expect(shell.openExternal).toHaveBeenCalledWith('https://exemple.test');
    expect(security.openExternalAllowed('file:///x', shell)).toBe(false);
    expect(security.openExternalAllowed('https://exemple.test', null)).toBe(false);
    expect(security.openExternalAllowed('https://exemple.test', {})).toBe(false);
    shell.openExternal.mockImplementationOnce(() => {
      throw new Error('échec');
    });
    expect(security.openExternalAllowed('https://exemple.test', shell)).toBe(false);
  });

  it('construit une CSP stricte en production et adaptée en développement', () => {
    const prod = security.contentSecurityPolicy({});
    expect(prod).toContain("script-src 'self' 'wasm-unsafe-eval';");
    expect(prod).not.toContain("script-src 'self' 'unsafe-inline'");
    expect(prod).toContain("worker-src 'self' blob:");
    expect(prod).toContain("img-src 'self' data:");
    expect(prod).not.toContain("img-src 'self' data: blob:");
    expect(prod).toContain("connect-src 'none'");
    expect(prod).toContain("frame-ancestors 'none'");
    expect(prod).toContain("object-src 'none'");

    const dev = security.contentSecurityPolicy({ devUrl: 'http://127.0.0.1:5199' });
    expect(dev).toContain("script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval'");
    expect(dev).toContain("worker-src 'self' blob:");
    expect(dev).toContain("connect-src 'self' https: http://127.0.0.1:* ws://127.0.0.1:*");

    const headers = security.securityHeaders({});
    expect(headers['X-Content-Type-Options']).toEqual(['nosniff']);
    expect(headers['Referrer-Policy']).toEqual(['no-referrer']);
    expect(headers['Permissions-Policy'][0]).toContain('camera=()');
    expect(headers['Permissions-Policy'][0]).toContain('microphone=()');
  });

  it('ajoute les en-têtes de sécurité sans écraser les en-têtes existants', () => {
    let handler: any = null;
    const session = {
      webRequest: {
        onHeadersReceived: vi.fn((fn: any) => {
          handler = fn;
        }),
      },
    };
    expect(security.applyResponseSecurity(session, { devUrl: '' })).toBe(true);
    expect(handler).toBeTruthy();
    const callback = vi.fn();
    handler({ responseHeaders: { 'X-Maison': ['oui'] } }, callback);
    const responseHeaders = callback.mock.calls[0][0].responseHeaders;
    expect(responseHeaders['X-Maison']).toEqual(['oui']);
    expect(responseHeaders['Content-Security-Policy'][0]).toContain("default-src 'self'");
    expect(responseHeaders['X-Content-Type-Options']).toEqual(['nosniff']);

    expect(security.applyResponseSecurity(null)).toBe(false);
    expect(security.applyResponseSecurity({ webRequest: {} })).toBe(false);
  });

  it('refuse toutes les permissions et fonctionnalités optionnelles', () => {
    const session: any = {
      setPermissionRequestHandler: vi.fn(),
      setPermissionCheckHandler: vi.fn(),
      setDevicePermissionHandler: vi.fn(),
      setBluetoothPairingHandler: vi.fn(),
      setDisplayMediaRequestHandler: vi.fn(),
    };
    expect(security.hardenSession(session)).toBe(true);
    const requestCallback = vi.fn();
    session.setPermissionRequestHandler.mock.calls[0][0]({}, 'camera', requestCallback);
    expect(requestCallback).toHaveBeenCalledWith(false);
    expect(session.setPermissionCheckHandler.mock.calls[0][0]()).toBe(false);
    expect(session.setDevicePermissionHandler.mock.calls[0][0]()).toBe(false);
    const bluetoothCallback = vi.fn();
    session.setBluetoothPairingHandler.mock.calls[0][0]({}, bluetoothCallback);
    expect(bluetoothCallback).toHaveBeenCalledWith({ confirmed: false });
    const displayCallback = vi.fn();
    session.setDisplayMediaRequestHandler.mock.calls[0][0]({}, displayCallback);
    expect(displayCallback).toHaveBeenCalledWith({});
    expect(security.hardenSession({})).toBe(true);
    expect(security.hardenSession(null)).toBe(false);
  });

  it('n’accorde le microphone que si la dictée locale est activée', () => {
    let enabled = false;
    const session: any = {
      setPermissionRequestHandler: vi.fn(),
      setPermissionCheckHandler: vi.fn(),
    };
    expect(security.allowMicrophoneSession(session, { allowMicrophone: () => enabled })).toBe(true);
    const onRequest = session.setPermissionRequestHandler.mock.calls[0][0];
    const onCheck = session.setPermissionCheckHandler.mock.calls[0][0];
    const requestCallback = vi.fn();
    onRequest({}, 'media', requestCallback, { mediaTypes: ['audio'] });
    expect(requestCallback).toHaveBeenCalledWith(false);
    expect(onCheck({}, 'media', 'file://', { mediaTypes: ['audio'] })).toBe(false);

    enabled = true;
    requestCallback.mockClear();
    onRequest({}, 'media', requestCallback, { mediaTypes: ['audio'] });
    expect(requestCallback).toHaveBeenCalledWith(true);
    expect(onCheck({}, 'media', 'file://', { mediaTypes: ['audio'] })).toBe(true);
    expect(onCheck({}, 'microphone', 'file://', {})).toBe(true);

    requestCallback.mockClear();
    onRequest({}, 'media', requestCallback, { mediaTypes: ['audio', 'video'] });
    expect(requestCallback).toHaveBeenCalledWith(false);
    expect(onCheck({}, 'media', 'file://', { mediaTypes: ['video'] })).toBe(false);
    expect(onCheck({}, 'camera', 'file://', {})).toBe(false);

    const closed: any = {
      setPermissionRequestHandler: vi.fn(),
      setPermissionCheckHandler: vi.fn(),
    };
    expect(security.allowMicrophoneSession(closed)).toBe(true);
    const closedCallback = vi.fn();
    closed.setPermissionRequestHandler.mock.calls[0][0]({}, 'media', closedCallback, { mediaTypes: ['audio'] });
    expect(closedCallback).toHaveBeenCalledWith(false);
    expect(closed.setPermissionCheckHandler.mock.calls[0][0]({}, 'microphone', 'file://', {})).toBe(false);

    const broken: any = {
      setPermissionRequestHandler: vi.fn(),
      setPermissionCheckHandler: vi.fn(),
    };
    security.allowMicrophoneSession(broken, {
      allowMicrophone: () => {
        throw new Error('réglage illisible');
      },
    });
    const brokenCallback = vi.fn();
    broken.setPermissionRequestHandler.mock.calls[0][0]({}, 'media', brokenCallback, { mediaTypes: ['audio'] });
    expect(brokenCallback).toHaveBeenCalledWith(false);
    expect(broken.setPermissionCheckHandler.mock.calls[0][0]({}, 'media', 'file://', { mediaTypes: ['audio'] })).toBe(false);
  });

  it('bloque les fenêtres, navigations et webviews non autorisées', () => {
    const shell = { openExternal: vi.fn() };
    const handlers: Record<string, (...args: any[]) => void> = {};
    const contents: any = {
      getURL: () => 'file:///app/index.html',
      setWindowOpenHandler: vi.fn(),
      on: vi.fn((event: string, fn: any) => {
        handlers[event] = fn;
      }),
    };
    const win = { webContents: contents };
    expect(security.hardenNavigation(win, shell)).toBe(true);
    expect(contents.setWindowOpenHandler).toHaveBeenCalledWith(expect.any(Function));
    const openHandler = contents.setWindowOpenHandler.mock.calls[0][0];
    expect(openHandler({ url: 'https://exemple.test' })).toEqual({ action: 'deny' });
    expect(shell.openExternal).toHaveBeenCalledWith('https://exemple.test');
    expect(openHandler({ url: 'javascript:alert(1)' })).toEqual({ action: 'deny' });

    const sameEvent = fakeEvent();
    handlers['will-navigate'](sameEvent, 'file:///app/index.html');
    expect(sameEvent.preventDefault).not.toHaveBeenCalled();

    const blockedEvent = fakeEvent();
    handlers['will-navigate'](blockedEvent, 'https://exemple.test');
    expect(blockedEvent.preventDefault).toHaveBeenCalled();
    expect(shell.openExternal).toHaveBeenCalledWith('https://exemple.test');

    const webviewEvent = fakeEvent();
    handlers['will-attach-webview'](webviewEvent);
    expect(webviewEvent.preventDefault).toHaveBeenCalled();

    expect(security.hardenNavigation(null, shell)).toBe(false);
    expect(security.hardenNavigation({ webContents: {} }, shell)).toBe(true);
    const minimal = { webContents: { on: vi.fn() } };
    security.hardenNavigation(minimal, shell);
    const navCall = minimal.webContents.on.mock.calls.find((call: any[]) => call[0] === 'will-navigate');
    if (!navCall) throw new Error('Gestionnaire will-navigate absent');
    const navHandler = navCall[1];
    const navEvent = fakeEvent();
    navHandler(navEvent, 'https://exemple.test');
    expect(navEvent.preventDefault).toHaveBeenCalled();

    const globalHandlers: Record<string, (...args: any[]) => void> = {};
    const globalContents: any = {
      on: vi.fn((event: string, fn: any) => {
        globalHandlers[event] = fn;
      }),
      setWindowOpenHandler: vi.fn(() => ({ action: 'deny' })),
    };
    expect(security.hardenWebContents(globalContents)).toBe(true);
    const attachEvent = fakeEvent();
    globalHandlers['will-attach-webview'](attachEvent);
    expect(attachEvent.preventDefault).toHaveBeenCalled();
    expect(globalContents.setWindowOpenHandler.mock.calls[0][0]({ url: 'https://x.test' })).toEqual({ action: 'deny' });
    expect(security.hardenWebContents({ on: vi.fn() })).toBe(true);
    expect(security.hardenWebContents(null)).toBe(false);
  });

  it('vérifie le câblage de sécurité dans le processus principal et le navigateur', async () => {
    const fs = await import('node:fs');
    const path = await import('node:path');
    const main = fs.readFileSync(path.resolve('electron/main.cjs'), 'utf8');
    const browser = fs.readFileSync(path.resolve('electron/browser-tools.cjs'), 'utf8');
    expect(main).toContain('window-security.cjs');
    expect(main).toContain('app.enableSandbox()');
    expect(main).toContain("app.on('web-contents-created'");
    expect(main).toContain('hardenWebContents(contents)');
    expect(main).toContain('webviewTag: false');
    expect(main).toContain('allowRunningInsecureContent: false');
    expect(main).toContain('applyResponseSecurity(session.defaultSession');
    expect(main).toContain('hardenSession(session.defaultSession)');
    expect(main).toContain('allowMicrophoneSession(session.defaultSession, {');
    expect(main).toContain('voiceSttEnabled === true');
    expect(browser).toContain('hardenSession(child.webContents.session)');
  });
});
