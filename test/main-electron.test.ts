/* eslint-disable @typescript-eslint/no-explicit-any */
import path from 'node:path';
import { createRequire } from 'node:module';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const require = createRequire(import.meta.url);
const Module = require('node:module') as any;
const mainPath = require.resolve('../electron/main.cjs');

const cleanups: Array<() => void> = [];

function createEmitter() {
  const handlers: Record<string, Array<(...args: any[]) => any>> = {};
  function off(event: string, fn: (...args: any[]) => any) {
    handlers[event] = (handlers[event] || []).filter((item) => item !== fn);
  }
  const on = vi.fn((event: string, fn: (...args: any[]) => any) => {
    (handlers[event] ||= []).push(fn);
  });
  const once = vi.fn((event: string, fn: (...args: any[]) => any) => {
    const wrapper = (...args: any[]) => {
      off(event, wrapper);
      return fn(...args);
    };
    (handlers[event] ||= []).push(wrapper);
  });
  const emit = (event: string, ...args: any[]) =>
    (handlers[event] || []).map((fn) => fn(...args));
  return { handlers, on, once, off, emit };
}

function fakeEvent() {
  return { preventDefault: vi.fn() };
}

function makeWindow(options: any) {
  const winEmitter = createEmitter();
  const wcEmitter = createEmitter();
  let destroyed = false;
  let maximized = false;
  let minimized = false;
  const webContents = {
    on: wcEmitter.on,
    once: wcEmitter.once,
    emit: wcEmitter.emit,
    handlers: wcEmitter.handlers,
    send: vi.fn(),
    isDestroyed: vi.fn(() => false),
    executeJavaScript: vi.fn(async () => ''),
    setWindowOpenHandler: vi.fn(),
    getURL: vi.fn(() => 'file:///app/dist/index.html'),
    reload: vi.fn(),
  };
  const win: any = {
    options,
    webContents,
    on: winEmitter.on,
    once: winEmitter.once,
    emit: winEmitter.emit,
    handlers: winEmitter.handlers,
    show: vi.fn(),
    maximize: vi.fn(() => {
      maximized = true;
    }),
    isMaximized: vi.fn(() => maximized),
    isMinimized: vi.fn(() => minimized),
    setMinimized: (value: boolean) => {
      minimized = value;
    },
    isDestroyed: vi.fn(() => destroyed),
    setDestroyed: (value: boolean) => {
      destroyed = value;
    },
    getBounds: vi.fn(() => ({ x: 10, y: 20, width: 1200, height: 800 })),
    loadFile: vi.fn(),
    loadURL: vi.fn(),
    reload: vi.fn(),
    focus: vi.fn(),
    restore: vi.fn(() => {
      minimized = false;
    }),
  };
  return win;
}

function menuOf(template: any[], label: string) {
  const top = template.find((item) => item.label === label);
  if (!top) throw new Error(`Menu absent : ${label}`);
  return top.submenu as any[];
}

function itemByLabel(template: any[], menuLabel: string, itemLabel: string) {
  const item = menuOf(template, menuLabel).find((row) => row.label === itemLabel);
  if (!item) throw new Error(`Entrée absente : ${itemLabel}`);
  return item;
}

async function flushAsync(turns = 50) {
  for (let index = 0; index < turns; index += 1) await Promise.resolve();
}

function loadMain(options: { argv?: string[]; setup?: (fakes: any) => void } = {}) {
  const appEmitter = createEmitter();
  const windows: any[] = [];
  const logger = {
    init: vi.fn(),
    log: {
      info: vi.fn(),
      warn: vi.fn(),
      error: vi.fn(),
      path: vi.fn(() => 'C:/logs/nexus-01.log'),
    },
  };
  const store = {
    init: vi.fn(async () => ({ status: 'ready' })),
    windowBounds: vi.fn(() => null as any),
    saveWindowBounds: vi.fn(),
    setModelSync: vi.fn(() => null),
    getModelSync: vi.fn(() => null),
    setStatusListener: vi.fn(),
    getSettings: vi.fn(() => ({
      baseUrl: 'https://api.exemple.test/v1',
      providers: [],
      magnitudeAutoStart: false,
      evolutionEnabled: false,
    })),
    stats: vi.fn(() => ({
      models: [],
      taskCount: 0,
      chatCount: 0,
      state: { generation: 1 },
      settings: { onboardingDone: false },
    })),
    flush: vi.fn(async () => {}),
    writeExport: vi.fn(async (file: string) => ({ file, encrypted: true })),
    resetLocked: vi.fn(async () => ({ backup: 'C:/backup/nexus-01-data.json.corrupt' })),
    dbFile: vi.fn(() => path.join('C:/Users/test/AppData', 'nexus-01-data.json')),
    restore: vi.fn(async () => ({ ok: true, models: 0, tasks: 0, skipped: 0 })),
  };
  const memory = {
    flush: vi.fn(async () => {}),
    setWriteErrorListener: vi.fn(),
  };
  const ipc = { register: vi.fn() };
  const toolboxInstance = { execute: vi.fn(), close: vi.fn(), closeMcp: vi.fn() };
  const magnitudeInstance = {
    ensureServe: vi.fn(async () => ({ ready: true })),
    stopOwnedSync: vi.fn(),
    status: vi.fn(() => ({})),
  };
  const scultaInstance = { status: vi.fn(() => ({})) };
  const agentInstance = {
    run: vi.fn(),
    cancelAll: vi.fn(),
    waitForIdle: vi.fn(async () => {}),
    markInterrupted: vi.fn(),
  };
  const autonomyInstance = {
    run: vi.fn(),
    cancel: vi.fn(),
    markInterrupted: vi.fn(),
    waitForIdle: vi.fn(async () => {}),
    status: vi.fn(() => ({})),
  };
  const approvalInstance = {
    setHandler: vi.fn(),
    ask: vi.fn(),
    settle: vi.fn(),
    listPending: vi.fn(() => []),
  };
  const notifierInstance = { notify: vi.fn(), list: vi.fn(() => []) };
  const captureInstance = { capturePages: vi.fn(async () => {}) };
  const telegramAutoInstance = {
    start: vi.fn(),
    stop: vi.fn(),
    tick: vi.fn(async () => ({})),
    waitForIdle: vi.fn(async () => {}),
    isRunning: vi.fn(() => false),
  };
  const updaterInstance = {
    start: vi.fn(),
    status: vi.fn(() => ({ state: 'idle' })),
    check: vi.fn(async () => ({ state: 'not-available' })),
    download: vi.fn(async () => ({ state: 'downloading' })),
    install: vi.fn(async () => ({ state: 'installing' })),
    dispose: vi.fn(),
  };
  const telegramServiceInstance = {
    brain: { status: vi.fn(() => ({ loggedIn: false, channel: '', autoSync: 'off' })) },
    syncNow: vi.fn(async () => ({ downloaded: 0, skipped: 0, bytes: 0 })),
    waitForIdle: vi.fn(async () => {}),
  };
  const modules: Record<string, any> = {
    './logger.cjs': logger,
    './store.cjs': store,
    './memory.cjs': memory,
    './ipc.cjs': ipc,
    './approval.cjs': { createApproval: vi.fn(() => approvalInstance) },
    './notifications.cjs': { createNotifier: vi.fn(() => notifierInstance) },
    './tools.cjs': { createToolbox: vi.fn(() => toolboxInstance) },
    './requests.cjs': { createRequests: vi.fn(() => ({})) },
    './magnitude.cjs': {
      createMagnitude: vi.fn(() => magnitudeInstance),
      isMagnitudeEndpoint: vi.fn(() => false),
    },
    './sculta.cjs': { createSculta: vi.fn(() => scultaInstance) },
    './agent.cjs': { createAgent: vi.fn(() => agentInstance) },
    './updater.cjs': { createUpdater: vi.fn(() => updaterInstance) },
    './autonomy.cjs': { createAutonomy: vi.fn(() => autonomyInstance) },
    './ipc-telegram.cjs': { createTelegramService: vi.fn(() => telegramServiceInstance) },
    './telegram-auto.cjs': { createTelegramAutoSync: vi.fn(() => telegramAutoInstance) },
    './scheduler.cjs': { tick: vi.fn(async () => {}) },
    './evolution.cjs': { scan: vi.fn(() => ({ changed: 0 })) },
    './artifacts.cjs': {
      init: vi.fn(async () => ({ ok: true })),
      migrate: vi.fn(async () => ({ changed: 0 })),
      rotate: vi.fn(async () => ({ ok: true })),
    },
    './capture.cjs': { createCapture: vi.fn(() => captureInstance) },
    './test-provider.cjs': {
      startLocalTestProvider: vi.fn(async () => ({
        baseUrl: 'http://127.0.0.1:4010/v1',
        close: vi.fn(),
      })),
    },
  };
  modules.artifacts = modules['./artifacts.cjs'];
  modules.capture = modules['./capture.cjs'];
  modules.testProvider = modules['./test-provider.cjs'];
  const fakeFs = {
    rmSync: vi.fn(),
    existsSync: vi.fn(() => false),
    statSync: vi.fn(() => ({ size: 10 })),
    readFileSync: vi.fn(() => '{}'),
    copyFileSync: vi.fn(),
  };
  const app = {
    enableSandbox: vi.fn(),
    on: appEmitter.on,
    whenReady: vi.fn(() => Promise.resolve()),
    getPath: vi.fn((name: string) =>
      name === 'documents' ? 'C:/Users/test/Documents' : 'C:/Users/test/AppData',
    ),
    setPath: vi.fn(),
    requestSingleInstanceLock: vi.fn(() => true),
    quit: vi.fn(),
    exit: vi.fn(),
    getVersion: vi.fn(() => '1.1.0'),
    setAppUserModelId: vi.fn(),
  };
  function BrowserWindow(this: any, windowOptions: any) {
    const win = makeWindow(windowOptions);
    windows.push(win);
    return win;
  }
  (BrowserWindow as any).getAllWindows = vi.fn(() => windows);
  let builtMenu: any = null;
  const Menu = {
    buildFromTemplate: vi.fn((template: any) => {
      builtMenu = { template };
      return builtMenu;
    }),
    setApplicationMenu: vi.fn(),
  };
  const dialog = {
    showSaveDialog: vi.fn(async () => ({ canceled: false, filePath: 'C:/Exports/export.json' })),
    showOpenDialog: vi.fn(async () => ({ canceled: true, filePaths: [] })),
    showMessageBox: vi.fn(async () => ({ response: 0 })),
    showMessageBoxSync: vi.fn(() => 0),
    showErrorBox: vi.fn(),
  };
  const safeStorage = {
    isAsyncEncryptionAvailable: vi.fn(async () => true),
    encryptStringAsync: vi.fn(async (value: string) => Buffer.from(value, 'utf8')),
    decryptStringAsync: vi.fn(async (buffer: Buffer) => buffer.toString('utf8')),
  };
  const screen = {
    getDisplayMatching: vi.fn(() => ({ workArea: { x: 0, y: 0, width: 1920, height: 1080 } })),
  };
  const session = {
    defaultSession: {
      webRequest: { onHeadersReceived: vi.fn() },
      setPermissionRequestHandler: vi.fn(),
      setPermissionCheckHandler: vi.fn(),
      setDevicePermissionHandler: vi.fn(),
      setBluetoothPairingHandler: vi.fn(),
      setDisplayMediaRequestHandler: vi.fn(),
    },
  };
  const shell = { openExternal: vi.fn(), showItemInFolder: vi.fn() };
  function Notification(this: any) {
    return { show: vi.fn() };
  }
  const electron = {
    app,
    BrowserWindow,
    Menu,
    dialog,
    safeStorage,
    screen,
    session,
    shell,
    Notification,
  };
  const fakes: any = {
    electron,
    app,
    BrowserWindow,
    Menu,
    dialog,
    safeStorage,
    screen,
    session,
    shell,
    store,
    memory,
    logger,
    ipc,
    modules,
    fs: fakeFs,
    appEmitter,
    windows,
    toolboxInstance,
    magnitudeInstance,
    scultaInstance,
    agentInstance,
    autonomyInstance,
    approvalInstance,
    notifierInstance,
    captureInstance,
    telegramAutoInstance,
    telegramServiceInstance,
    updaterInstance,
  };
  Object.defineProperty(fakes, 'menuTemplate', { get: () => builtMenu?.template });
  options.setup?.(fakes);

  const watchedEvents = ['uncaughtException', 'unhandledRejection'];
  const listenersBefore: Record<string, Set<any>> = {};
  for (const event of watchedEvents) {
    listenersBefore[event] = new Set((process.listeners as any)(event));
  }
  const originalArgv = [...process.argv];
  const originalLoad = Module._load;
  delete require.cache[mainPath];
  Module._load = function (request: string, parent: any, isMain: boolean) {
    const parentFile = parent?.filename ? path.resolve(parent.filename).toLowerCase() : '';
    if (parentFile === mainPath.toLowerCase()) {
      if (request === 'electron') return electron;
      if (request === 'node:fs') return fakeFs;
      if (modules[request]) return modules[request];
    }
    return originalLoad.call(Module, request, parent, isMain);
  };
  try {
    process.argv = [process.execPath, 'electron', '.', ...(options.argv || [])];
    require(mainPath);
  } finally {
    process.argv = originalArgv;
    Module._load = originalLoad;
  }

  const processHandlers: Record<string, (...args: any[]) => any> = {};
  for (const event of watchedEvents) {
    const added = ((process.listeners as any)(event) as any[]).filter(
      (listener) => !listenersBefore[event].has(listener),
    );
    if (added.length > 0) processHandlers[event] = added[added.length - 1];
    cleanups.push(() => {
      for (const listener of added) process.removeListener(event as any, listener);
    });
  }
  cleanups.push(() => {
    delete require.cache[mainPath];
  });
  fakes.processHandlers = processHandlers;
  return fakes;
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval'] });
});

afterEach(() => {
  for (const cleanup of cleanups.splice(0)) cleanup();
  vi.clearAllTimers();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('processus principal Electron', () => {
  it('protège la fenêtre, la session et la navigation', async () => {
    const h = loadMain();
    await flushAsync();

    expect(h.app.enableSandbox).toHaveBeenCalledTimes(1);
    expect(h.app.setAppUserModelId).toHaveBeenCalledWith('com.nexus01.agent');
    expect(h.app.requestSingleInstanceLock).toHaveBeenCalled();
    expect(h.windows).toHaveLength(1);
    const win = h.windows[0];
    const options = win.options;
    expect(options).toMatchObject({
      width: 1320,
      height: 880,
      minWidth: 980,
      minHeight: 700,
      show: false,
      backgroundColor: '#05070d',
      title: 'NEXUS-01',
      autoHideMenuBar: false,
    });
    expect(options.webPreferences).toMatchObject({
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      webSecurity: true,
      webviewTag: false,
      allowRunningInsecureContent: false,
      nodeIntegrationInWorker: false,
      nodeIntegrationInSubFrames: false,
      safeDialogs: true,
      spellcheck: false,
      backgroundThrottling: false,
      devTools: false,
    });
    expect(path.basename(options.webPreferences.preload)).toBe('preload.cjs');
    expect(win.loadFile).toHaveBeenCalledWith(expect.stringContaining(path.join('dist', 'index.html')));
    expect(win.loadURL).not.toHaveBeenCalled();

    const globalHandlers = h.appEmitter.handlers['web-contents-created'];
    expect(globalHandlers.length).toBeGreaterThanOrEqual(2);
    const contentListeners: Record<string, any> = {};
    const fakeContents: any = {
      on: vi.fn((event: string, fn: any) => {
        contentListeners[event] = fn;
      }),
      setWindowOpenHandler: vi.fn(),
    };
    globalHandlers[0]({}, fakeContents);
    expect(fakeContents.setWindowOpenHandler).toHaveBeenCalledTimes(1);
    expect(fakeContents.setWindowOpenHandler.mock.calls[0][0]({ url: 'https://exemple.test' })).toEqual({
      action: 'deny',
    });
    const globalAttach = fakeEvent();
    contentListeners['will-attach-webview'](globalAttach);
    expect(globalAttach.preventDefault).toHaveBeenCalled();

    const startupListeners: Record<string, any> = {};
    const startupContents: any = {
      on: vi.fn((event: string, fn: any) => {
        startupListeners[event] = fn;
      }),
    };
    globalHandlers[1]({}, startupContents);
    const startupAttach = fakeEvent();
    startupListeners['will-attach-webview'](startupAttach);
    expect(startupAttach.preventDefault).toHaveBeenCalled();

    const ds = h.session.defaultSession;
    expect(ds.webRequest.onHeadersReceived).toHaveBeenCalledTimes(1);
    const headerCallback = vi.fn();
    ds.webRequest.onHeadersReceived.mock.calls[0][0](
      { responseHeaders: { 'X-Maison': ['oui'] } },
      headerCallback,
    );
    const headers = headerCallback.mock.calls[0][0].responseHeaders;
    expect(headers['X-Maison']).toEqual(['oui']);
    expect(headers['Content-Security-Policy'][0]).toContain("script-src 'self' 'wasm-unsafe-eval';");
    expect(headers['Content-Security-Policy'][0]).toContain("connect-src 'none'");
    expect(headers['X-Content-Type-Options']).toEqual(['nosniff']);
    expect(ds.setPermissionRequestHandler).toHaveBeenCalled();
    const permissionCallback = vi.fn();
    ds.setPermissionRequestHandler.mock.calls[0][0]({}, 'camera', permissionCallback);
    expect(permissionCallback).toHaveBeenCalledWith(false);
    expect(ds.setPermissionCheckHandler.mock.calls[0][0]()).toBe(false);
    expect(ds.setDevicePermissionHandler.mock.calls[0][0]()).toBe(false);

    const wc = win.webContents;
    expect(wc.setWindowOpenHandler).toHaveBeenCalledTimes(1);
    const openHandler = wc.setWindowOpenHandler.mock.calls[0][0];
    expect(openHandler({ url: 'https://exemple.test/page' })).toEqual({ action: 'deny' });
    expect(h.shell.openExternal).toHaveBeenCalledWith('https://exemple.test/page');
    expect(openHandler({ url: 'javascript:alert(1)' })).toEqual({ action: 'deny' });
    expect(h.shell.openExternal).toHaveBeenCalledTimes(1);

    const navHandler = wc.handlers['will-navigate'][0];
    const sameEvent = fakeEvent();
    navHandler(sameEvent, 'file:///app/dist/index.html');
    expect(sameEvent.preventDefault).not.toHaveBeenCalled();
    const blockedEvent = fakeEvent();
    h.shell.openExternal.mockClear();
    navHandler(blockedEvent, 'https://exemple.test');
    expect(blockedEvent.preventDefault).toHaveBeenCalled();
    expect(h.shell.openExternal).toHaveBeenCalledWith('https://exemple.test');
    const attachEvent = fakeEvent();
    wc.handlers['will-attach-webview'][0](attachEvent);
    expect(attachEvent.preventDefault).toHaveBeenCalled();

    win.emit('ready-to-show');
    expect(win.show).toHaveBeenCalledTimes(1);

    const statusListener = h.store.setStatusListener.mock.calls[0][0];
    statusListener({ locked: false });
    expect(wc.send).toHaveBeenCalledWith('storage:status', { locked: false });
    const memoryListener = h.memory.setWriteErrorListener.mock.calls[0][0];
    memoryListener('disque plein');
    expect(wc.send).toHaveBeenCalledWith('memory:write-error', 'disque plein');

    win.emit('resize');
    vi.advanceTimersByTime(400);
    expect(h.store.saveWindowBounds).toHaveBeenCalledWith({
      x: 10,
      y: 20,
      width: 1200,
      height: 800,
      maximized: false,
    });
  });

  it('adapte les protections et le menu au mode développement', async () => {
    const devUrl = 'http://127.0.0.1:5199';
    const h = loadMain({ argv: ['electron', '.', `--dev-url=${devUrl}`] });
    await flushAsync();

    const win = h.windows[0];
    expect(win.options.webPreferences.devTools).toBe(true);
    expect(win.loadURL).toHaveBeenCalledWith(devUrl);
    expect(win.loadFile).not.toHaveBeenCalled();
    const affichage = menuOf(h.menuTemplate, 'Affichage');
    expect(
      affichage.some(
        (item) => item.role === 'toggleDevTools' && item.label === 'Outils de développement',
      ),
    ).toBe(true);
    const headerCallback = vi.fn();
    h.session.defaultSession.webRequest.onHeadersReceived.mock.calls[0][0]({}, headerCallback);
    const csp = headerCallback.mock.calls[0][0].responseHeaders['Content-Security-Policy'][0];
    expect(csp).toContain("script-src 'self' 'unsafe-inline'");
    expect(csp).toContain("connect-src 'self' https: http://127.0.0.1:* ws://127.0.0.1:*");
    expect(h.ipc.register.mock.calls[0][0].devUrl).toBe(devUrl);
  });

  it('restaure et enregistre les bornes de la fenêtre, puis maximise', async () => {
    const saved = { x: -500, y: 5000, width: 500, height: 2000, maximized: true };
    const h = loadMain({
      setup: (f) => {
        f.store.windowBounds.mockReturnValue(saved);
        f.screen.getDisplayMatching.mockReturnValue({
          workArea: { x: 0, y: 0, width: 1600, height: 900 },
        });
      },
    });
    await flushAsync();

    expect(h.screen.getDisplayMatching).toHaveBeenCalledWith({
      x: -500,
      y: 5000,
      width: 500,
      height: 2000,
    });
    const win = h.windows[0];
    expect(win.options).toMatchObject({ width: 980, height: 900, x: -20, y: 780 });
    expect(win.maximize).toHaveBeenCalled();
    win.emit('resize');
    vi.advanceTimersByTime(400);
    expect(h.store.saveWindowBounds).toHaveBeenCalledWith(saved);
  });

  it('construit les menus, ouvre le journal et affiche la version', async () => {
    const h = loadMain();
    await flushAsync();

    const template = h.menuTemplate;
    expect(h.Menu.buildFromTemplate).toHaveBeenCalledWith(template);
    expect(h.Menu.setApplicationMenu).toHaveBeenCalledTimes(1);
    expect(template.map((item: any) => item.label)).toEqual(['Fichier', 'Édition', 'Affichage', 'Aide']);
    expect(menuOf(template, 'Fichier').some((item) => item.role === 'quit')).toBe(true);
    expect(menuOf(template, 'Édition').map((item) => item.role).filter(Boolean)).toEqual([
      'undo',
      'redo',
      'cut',
      'copy',
      'paste',
      'selectAll',
    ]);
    expect(menuOf(template, 'Affichage').map((item) => item.role).filter(Boolean)).toEqual([
      'reload',
      'resetZoom',
      'zoomIn',
      'zoomOut',
      'togglefullscreen',
    ]);

    itemByLabel(template, 'Aide', 'À propos de NEXUS-01').click();
    expect(h.dialog.showMessageBox).toHaveBeenCalledWith(
      expect.objectContaining({
        type: 'info',
        title: 'NEXUS-01',
        message: 'NEXUS-01 1.1.0',
        buttons: ['Fermer'],
      }),
    );
    const about = h.dialog.showMessageBox.mock.calls[0][0];
    expect(about.detail).toContain('Windows');
    expect(about.detail).toContain('Les données restent sur cet ordinateur.');

    h.fs.existsSync.mockReturnValue(true);
    itemByLabel(template, 'Fichier', 'Ouvrir le dossier du journal').click();
    expect(h.shell.showItemInFolder).toHaveBeenCalledWith('C:/logs/nexus-01.log');
    h.shell.showItemInFolder.mockClear();
    itemByLabel(template, 'Aide', 'Ouvrir le journal').click();
    expect(h.shell.showItemInFolder).toHaveBeenCalledWith('C:/logs/nexus-01.log');
    h.shell.showItemInFolder.mockClear();
    h.fs.existsSync.mockReturnValue(false);
    itemByLabel(template, 'Fichier', 'Ouvrir le dossier du journal').click();
    expect(h.shell.showItemInFolder).not.toHaveBeenCalled();
    h.fs.existsSync.mockReturnValue(true);
    h.logger.log.path.mockReturnValue(null);
    itemByLabel(template, 'Aide', 'Ouvrir le journal').click();
    expect(h.shell.showItemInFolder).not.toHaveBeenCalled();
  });

  it('exporte les données depuis le menu et gère annulation et erreurs', async () => {
    const h = loadMain();
    await flushAsync();
    const exportItem = itemByLabel(h.menuTemplate, 'Fichier', 'Exporter les données…');

    h.dialog.showSaveDialog.mockResolvedValueOnce({
      canceled: false,
      filePath: 'C:/Exports/nexus.json',
    });
    await exportItem.click();
    expect(h.dialog.showSaveDialog).toHaveBeenCalledWith({
      title: 'Exporter les données NEXUS-01',
      defaultPath: expect.stringMatching(/nexus-01-export-\d+\.json$/),
      filters: [{ name: 'JSON', extensions: ['json'] }],
    });
    expect(h.dialog.showSaveDialog.mock.calls[0][0].defaultPath).toContain('Documents');
    expect(h.store.writeExport).toHaveBeenCalledWith('C:/Exports/nexus.json');
    expect(h.logger.log.info).toHaveBeenCalledWith('Export des données', {
      file: 'C:/Exports/nexus.json',
      encrypted: true,
    });
    expect(h.dialog.showErrorBox).not.toHaveBeenCalled();

    h.store.writeExport.mockClear();
    h.dialog.showSaveDialog.mockResolvedValueOnce({ canceled: true, filePath: '' });
    await exportItem.click();
    expect(h.store.writeExport).not.toHaveBeenCalled();

    h.dialog.showSaveDialog.mockResolvedValueOnce({
      canceled: false,
      filePath: 'C:/Exports/echec.json',
    });
    h.store.writeExport.mockRejectedValueOnce(new Error('disque plein'));
    await exportItem.click();
    expect(h.logger.log.warn).toHaveBeenCalledWith('Export depuis le menu en echec', {
      message: 'disque plein',
    });
    expect(h.dialog.showErrorBox).toHaveBeenCalledWith(
      'NEXUS-01',
      'L’export a échoué.\ndisque plein',
    );

    h.dialog.showErrorBox.mockClear();
    h.dialog.showSaveDialog.mockResolvedValueOnce({
      canceled: false,
      filePath: 'C:/Exports/echec2.json',
    });
    h.store.writeExport.mockRejectedValueOnce({});
    await exportItem.click();
    expect(h.dialog.showErrorBox).toHaveBeenCalledWith(
      'NEXUS-01',
      'L’export a échoué.\nErreur inconnue.',
    );
  });

  it('gère les erreurs d’import de sauvegarde', async () => {
    const h = loadMain();
    await flushAsync();
    const registered = h.ipc.register.mock.calls[0][0];
    const importData = registered.importData;

    await expect(importData()).resolves.toEqual({ canceled: true });
    expect(h.dialog.showOpenDialog).toHaveBeenCalledWith({
      title: 'Restaurer une sauvegarde NEXUS-01',
      properties: ['openFile'],
      filters: [{ name: 'Sauvegarde JSON', extensions: ['json'] }],
    });
    h.dialog.showOpenDialog.mockResolvedValueOnce({ canceled: false, filePaths: [] });
    await expect(importData()).resolves.toEqual({ canceled: true });

    h.dialog.showOpenDialog.mockResolvedValueOnce({
      canceled: false,
      filePaths: ['C:/gros.json'],
    });
    h.fs.statSync.mockReturnValueOnce({ size: 50 * 1024 * 1024 + 1 });
    await expect(importData()).rejects.toMatchObject({
      code: 'BACKUP_TOO_LARGE',
      message: 'Fichier trop volumineux (50 Mo maximum).',
    });

    h.dialog.showOpenDialog.mockResolvedValueOnce({
      canceled: false,
      filePaths: ['C:/invalide.json'],
    });
    h.fs.statSync.mockReturnValueOnce({ size: 12 });
    h.fs.readFileSync.mockReturnValueOnce('{pas du json');
    await expect(importData()).rejects.toMatchObject({
      code: 'BACKUP_INVALID',
      message: 'Ce fichier n’est pas un JSON valide.',
    });

    const raw = { agent: { generation: 2 } };
    h.dialog.showOpenDialog.mockResolvedValueOnce({
      canceled: false,
      filePaths: ['C:/ok.json'],
    });
    h.fs.statSync.mockReturnValueOnce({ size: 100 });
    h.fs.readFileSync.mockReturnValueOnce(JSON.stringify(raw));
    h.store.restore.mockResolvedValueOnce({ ok: true, models: 2, tasks: 1, skipped: 0 });
    await expect(importData()).resolves.toEqual({
      file: 'C:/ok.json',
      ok: true,
      models: 2,
      tasks: 1,
      skipped: 0,
    });
    expect(h.store.restore).toHaveBeenCalledWith(raw);
    expect(h.logger.log.info).toHaveBeenCalledWith('Restauration des données', {
      file: 'C:/ok.json',
      ok: true,
      models: 2,
      tasks: 1,
      skipped: 0,
    });
  });

  it('transmet les fonctions de chiffrement safeStorage au stockage', async () => {
    const h = loadMain();
    await flushAsync();

    const artifactsArg = h.modules.artifacts.init.mock.calls[0][0];
    expect(artifactsArg.dir).toBe('C:/Users/test/AppData');
    expect(artifactsArg.encrypt).toBeTypeOf('function');
    expect(artifactsArg.decrypt).toBeTypeOf('function');
    expect(h.store.init).toHaveBeenCalledWith(
      expect.objectContaining({
        dir: 'C:/Users/test/AppData',
        encrypt: artifactsArg.encrypt,
        decrypt: artifactsArg.decrypt,
      }),
    );
    await expect(artifactsArg.encrypt('secret')).resolves.toBe(
      Buffer.from('secret', 'utf8').toString('base64'),
    );
    h.safeStorage.encryptStringAsync.mockResolvedValueOnce(Buffer.from('autre', 'utf8'));
    await expect(artifactsArg.encrypt('x')).resolves.toBe(
      Buffer.from('autre', 'utf8').toString('base64'),
    );
    await expect(
      artifactsArg.decrypt(Buffer.from('secret', 'utf8').toString('base64')),
    ).resolves.toBe('secret');
    h.safeStorage.decryptStringAsync.mockResolvedValueOnce({
      result: 'rechiffrer',
      shouldReEncrypt: true,
    });
    await expect(artifactsArg.decrypt('abc')).resolves.toEqual({
      result: 'rechiffrer',
      shouldReEncrypt: true,
    });
    h.safeStorage.decryptStringAsync.mockResolvedValueOnce(null);
    await expect(artifactsArg.decrypt('abc')).resolves.toEqual({
      result: '',
      shouldReEncrypt: false,
    });
  });

  it('désactive le chiffrement si safeStorage répond non ou échoue', async () => {
    const unavailable = loadMain({
      setup: (f) => {
        f.safeStorage.isAsyncEncryptionAvailable.mockResolvedValueOnce(false);
      },
    });
    await flushAsync();
    expect(unavailable.logger.log.warn).toHaveBeenCalledWith(
      'safeStorage indisponible : les données ne seront pas enregistrées en clair sur disque.',
    );
    expect(unavailable.modules.artifacts.init).toHaveBeenCalledWith({
      dir: 'C:/Users/test/AppData',
      encrypt: null,
      decrypt: null,
    });
    expect(unavailable.store.init).toHaveBeenCalledWith(
      expect.objectContaining({ encrypt: null, decrypt: null }),
    );

    const broken = loadMain({
      setup: (f) => {
        f.safeStorage.isAsyncEncryptionAvailable.mockRejectedValueOnce(new Error('panne'));
      },
    });
    await flushAsync();
    expect(broken.logger.log.warn).toHaveBeenCalledWith(
      'safeStorage indisponible : les données ne seront pas enregistrées en clair sur disque.',
    );
    expect(broken.modules.artifacts.init).toHaveBeenCalledWith({
      dir: 'C:/Users/test/AppData',
      encrypt: null,
      decrypt: null,
    });
  });

  it('quitte si la base est verrouillée et que l’utilisateur refuse', async () => {
    const h = loadMain({
      setup: (f) => {
        f.store.init.mockResolvedValueOnce({ status: 'locked', reason: 'decrypt' });
      },
    });
    await flushAsync();

    expect(h.dialog.showMessageBoxSync).toHaveBeenCalledWith(
      expect.objectContaining({
        type: 'warning',
        title: 'NEXUS-01',
        message: 'Vos données sont illisibles sur ce compte Windows',
        buttons: ['Quitter', 'Démarrer avec une base vide'],
        defaultId: 0,
        cancelId: 0,
        noLink: true,
      }),
    );
    const warning = h.dialog.showMessageBoxSync.mock.calls[0][0];
    expect(warning.detail).toContain('autre compte Windows');
    expect(warning.detail).toContain('copie du fichier est gardée');
    expect(h.app.quit).toHaveBeenCalled();
    expect(h.windows).toHaveLength(0);
    expect(h.ipc.register).not.toHaveBeenCalled();
  });

  it('crée une base vide après accord et garde le fichier précédent', async () => {
    const h = loadMain({
      setup: (f) => {
        f.store.init.mockResolvedValueOnce({ status: 'locked', reason: 'corrupt' });
        f.dialog.showMessageBoxSync.mockReturnValueOnce(1);
      },
    });
    await flushAsync();

    const warning = h.dialog.showMessageBoxSync.mock.calls[0][0];
    expect(warning.message).toBe('Votre fichier de données est illisible');
    expect(warning.detail).toContain("Le fichier de données n'a pas pu être lu.");
    expect(h.store.resetLocked).toHaveBeenCalled();
    expect(h.modules.artifacts.init).toHaveBeenCalledTimes(2);
    expect(h.modules.artifacts.init.mock.calls[1][0]).toMatchObject({
      dir: 'C:/Users/test/AppData',
      rotate: true,
    });
    expect(h.logger.log.warn).toHaveBeenCalledWith(
      'Base vide creee, ancien fichier sauvegarde.',
      { backup: 'C:/backup/nexus-01-data.json.corrupt' },
    );
    expect(h.logger.log.info).toHaveBeenCalledWith(
      'Nouvelle clé de chiffrement des artefacts créée.',
    );
    expect(h.dialog.showMessageBoxSync).toHaveBeenCalledTimes(2);
    const info = h.dialog.showMessageBoxSync.mock.calls[1][0];
    expect(info).toMatchObject({
      type: 'info',
      message: 'Base vide créée',
      buttons: ['Continuer'],
      noLink: true,
    });
    expect(info.detail).toContain('C:/backup/nexus-01-data.json.corrupt');
    expect(h.windows).toHaveLength(1);
    expect(h.app.quit).not.toHaveBeenCalled();
  });

  it('signale l’échec de copie avant la base vide et la rotation impossible', async () => {
    const failed = loadMain({
      setup: (f) => {
        f.store.init.mockResolvedValueOnce({ status: 'locked', reason: 'corrupt' });
        f.dialog.showMessageBoxSync.mockReturnValueOnce(1);
        f.store.resetLocked.mockRejectedValueOnce(new Error('copie impossible'));
      },
    });
    await flushAsync();
    expect(failed.dialog.showErrorBox).toHaveBeenCalledWith(
      'NEXUS-01',
      expect.stringContaining("Impossible de garder une copie du fichier. L'application va se fermer."),
    );
    expect(failed.dialog.showErrorBox.mock.calls[0][1]).toContain('copie impossible');
    expect(failed.app.quit).toHaveBeenCalled();
    expect(failed.windows).toHaveLength(0);

    const rotationFailed = loadMain({
      setup: (f) => {
        f.store.init.mockResolvedValueOnce({ status: 'locked', reason: 'corrupt' });
        f.dialog.showMessageBoxSync.mockReturnValueOnce(1);
        f.modules.artifacts.init
          .mockResolvedValueOnce({ ok: true })
          .mockRejectedValueOnce(new Error('rotation impossible'));
      },
    });
    await flushAsync();
    expect(rotationFailed.logger.log.warn).toHaveBeenCalledWith(
      'Nouvelle clé des artefacts impossible',
      { message: 'rotation impossible' },
    );
    expect(rotationFailed.dialog.showMessageBoxSync).toHaveBeenCalledTimes(2);
    expect(rotationFailed.windows).toHaveLength(1);
  });

  it('signale les erreurs d’initialisation et de migration des artefacts', async () => {
    const h = loadMain({
      setup: (f) => {
        f.modules.artifacts.init.mockResolvedValueOnce({ ok: false, reason: 'unavailable' });
        f.modules.artifacts.migrate.mockRejectedValueOnce(new Error('migration cassée'));
      },
    });
    await flushAsync();

    expect(h.logger.init).toHaveBeenCalledWith('C:/Users/test/AppData');
    expect(h.logger.log.warn).toHaveBeenCalledWith(
      'Chiffrement des artefacts de travail indisponible.',
      { reason: 'unavailable' },
    );
    expect(h.logger.log.warn).toHaveBeenCalledWith(
      'Migration des artefacts de travail impossible',
      { message: 'migration cassée' },
    );
    expect(h.agentInstance.markInterrupted).toHaveBeenCalled();
    expect(h.autonomyInstance.markInterrupted).toHaveBeenCalled();
    expect(h.store.setStatusListener).toHaveBeenCalled();
    expect(h.memory.setWriteErrorListener).toHaveBeenCalled();
    expect(h.approvalInstance.setHandler).toHaveBeenCalled();
    expect(h.ipc.register).toHaveBeenCalledWith(
      expect.objectContaining({ app: h.app, devUrl: '' }),
    );
    expect(h.windows).toHaveLength(1);
    expect(h.updaterInstance.start).toHaveBeenCalledTimes(1);
  });

  it('gère les erreurs du processus de rendu et de chargement', async () => {
    const h = loadMain();
    await flushAsync();
    const win = h.windows[0];
    const wc = win.webContents;

    const details = { reason: 'crashed', exitCode: 1 };
    await Promise.all(wc.emit('render-process-gone', {}, details));
    expect(h.logger.log.error).toHaveBeenCalledWith('Processus de rendu interrompu', details);
    expect(h.dialog.showMessageBox).toHaveBeenCalledWith(
      win,
      expect.objectContaining({
        type: 'error',
        title: 'NEXUS-01',
        message: "L'interface s'est arrêtée.",
        buttons: ['Recharger', 'Quitter'],
        defaultId: 0,
        cancelId: 1,
      }),
    );
    expect(win.reload).toHaveBeenCalledTimes(1);
    expect(h.app.quit).not.toHaveBeenCalled();

    win.reload.mockClear();
    h.dialog.showMessageBox.mockResolvedValueOnce({ response: 1 });
    await Promise.all(wc.emit('render-process-gone', {}, details));
    expect(h.app.quit).toHaveBeenCalledTimes(1);
    expect(win.reload).not.toHaveBeenCalled();

    h.app.quit.mockClear();
    h.dialog.showMessageBox.mockRejectedValueOnce(new Error('boîte fermée'));
    await Promise.all(wc.emit('render-process-gone', {}, details));
    expect(win.reload).not.toHaveBeenCalled();
    expect(h.app.quit).not.toHaveBeenCalled();

    const dialogCalls = h.dialog.showMessageBox.mock.calls.length;
    win.setDestroyed(true);
    await Promise.all(wc.emit('render-process-gone', {}, details));
    expect(h.dialog.showMessageBox).toHaveBeenCalledTimes(dialogCalls);

    wc.emit('did-fail-load', {}, -3, 'ERR_ABORTED');
    expect(h.logger.log.error).toHaveBeenCalledWith('Chargement de la page en echec', {
      code: -3,
      description: 'ERR_ABORTED',
    });
  });

  it('enregistre les exceptions et promesses rejetées non gérées', async () => {
    const h = loadMain();
    await flushAsync();

    const error = new Error('boum');
    h.processHandlers.uncaughtException(error);
    expect(h.logger.log.error).toHaveBeenCalledWith('Exception non gérée', {
      message: 'boum',
      stack: error.stack,
    });
    const rejection = new Error('rejet');
    h.processHandlers.unhandledRejection(rejection);
    expect(h.logger.log.error).toHaveBeenCalledWith('Promesse rejetée', { message: 'rejet' });
  });

  it('gère les instances multiples, la fermeture et la sauvegarde avant de quitter', async () => {
    const h = loadMain();
    await flushAsync();
    const win = h.windows[0];

    const secondInstance = h.appEmitter.handlers['second-instance'][0];
    win.setMinimized(true);
    secondInstance();
    expect(win.restore).toHaveBeenCalled();
    expect(win.focus).toHaveBeenCalledTimes(1);
    win.emit('closed');
    win.focus.mockClear();
    win.restore.mockClear();
    secondInstance();
    expect(win.focus).not.toHaveBeenCalled();
    expect(win.restore).not.toHaveBeenCalled();

    h.app.quit.mockClear();
    h.appEmitter.handlers['window-all-closed'][0]();
    expect(h.app.quit).toHaveBeenCalledTimes(1);

    h.app.quit.mockClear();
    const beforeQuit = h.appEmitter.handlers['before-quit'][0];
    const event = fakeEvent();
    beforeQuit(event);
    expect(event.preventDefault).toHaveBeenCalled();
    expect(h.toolboxInstance.close).toHaveBeenCalled();
    expect(h.magnitudeInstance.stopOwnedSync).toHaveBeenCalled();
    expect(h.store.flush).toHaveBeenCalled();
    expect(h.memory.flush).toHaveBeenCalled();
    await flushAsync();
    expect(h.app.quit).toHaveBeenCalledTimes(1);

    const secondEvent = fakeEvent();
    beforeQuit(secondEvent);
    expect(secondEvent.preventDefault).not.toHaveBeenCalled();
    expect(h.store.flush).toHaveBeenCalledTimes(1);
  });

  it('sauvegarde avant fermeture même si une écriture échoue', async () => {
    const h = loadMain({
      setup: (f) => {
        f.store.flush.mockRejectedValueOnce(new Error('disque plein'));
        f.memory.flush.mockRejectedValueOnce(new Error('notes bloquées'));
        f.toolboxInstance.close.mockImplementationOnce(() => {
          throw new Error('navigateur déjà fermé');
        });
        f.magnitudeInstance.stopOwnedSync.mockImplementationOnce(() => {
          throw new Error('moteur déjà arrêté');
        });
      },
    });
    await flushAsync();

    const beforeQuit = h.appEmitter.handlers['before-quit'][0];
    beforeQuit(fakeEvent());
    await flushAsync();
    expect(h.logger.log.warn).toHaveBeenCalledWith(
      'Écriture des données avant fermeture impossible',
      { message: 'disque plein' },
    );
    expect(h.logger.log.warn).toHaveBeenCalledWith(
      'Écriture des notes avant fermeture impossible',
      { message: 'notes bloquées' },
    );
    expect(h.app.quit).toHaveBeenCalled();
  });

  it('refuse un second démarrage sans verrou d’instance unique', async () => {
    const h = loadMain({
      setup: (f) => {
        f.app.requestSingleInstanceLock.mockReturnValueOnce(false);
      },
    });
    await flushAsync();

    expect(h.app.quit).toHaveBeenCalledTimes(1);
    expect(h.app.whenReady).not.toHaveBeenCalled();
    expect(h.windows).toHaveLength(0);
    expect(h.ipc.register).not.toHaveBeenCalled();
    expect(h.processHandlers.uncaughtException).toBeUndefined();
  });

  it('nettoie et quitte si la capture échoue', async () => {
    const h = loadMain({
      argv: ['electron', '.', '--capture=shots-test'],
      setup: (f) => {
        f.captureInstance.capturePages.mockRejectedValueOnce(new Error('capture cassée'));
      },
    });
    await flushAsync();

    expect(h.app.setPath).toHaveBeenCalledWith(
      'userData',
      expect.stringContaining(`nexus-temp-${process.pid}`),
    );
    expect(h.modules.capture.createCapture).toHaveBeenCalledWith(
      expect.objectContaining({
        captureDir: path.resolve('shots-test'),
        store: h.store,
        startLocalTestProvider: h.modules.testProvider.startLocalTestProvider,
        cleanupSmoke: expect.any(Function),
        exit: expect.any(Function),
      }),
    );
    const smokeDir = h.app.setPath.mock.calls.find(
      (call: any[]) => call[0] === 'userData',
    )[1];
    expect(h.fs.rmSync).toHaveBeenCalledWith(smokeDir, { recursive: true, force: true });
    expect(h.logger.log.error).toHaveBeenCalledWith('Capture des captures en échec', {
      message: 'capture cassée',
    });
    expect(h.app.exit).toHaveBeenCalledWith(1);
    expect(h.Menu.setApplicationMenu).not.toHaveBeenCalled();
  });

  it('restaure des bornes sans coordonnées et ignore une fenêtre détruite', async () => {
    const h = loadMain({
      setup: (f) => {
        f.store.windowBounds.mockReturnValue({ width: 1200, height: 800, maximized: false });
      },
    });
    await flushAsync();
    const win = h.windows[0];
    expect(h.screen.getDisplayMatching).toHaveBeenCalledWith({
      x: 0,
      y: 0,
      width: 1200,
      height: 800,
    });
    expect(win.options).toMatchObject({ width: 1200, height: 800 });
    expect(win.options.x).toBeUndefined();
    expect(win.options.y).toBeUndefined();

    win.emit('move');
    win.setDestroyed(true);
    vi.advanceTimersByTime(400);
    expect(h.store.saveWindowBounds).not.toHaveBeenCalled();
  });

  it('diffuse les événements aux fenêtres vivantes et expose les services', async () => {
    const h = loadMain({
      setup: (f) => {
        f.autonomyInstance.cancel.mockImplementationOnce(() => {
          throw new Error('autonomie déjà arrêtée');
        });
      },
    });
    await flushAsync();
    const win = h.windows[0];
    const statusListener = h.store.setStatusListener.mock.calls[0][0];
    statusListener({ locked: false });
    expect(win.webContents.send).toHaveBeenCalledWith('storage:status', { locked: false });
    win.webContents.send.mockClear();

    win.setDestroyed(true);
    statusListener({ locked: true });
    expect(win.webContents.send).not.toHaveBeenCalled();
    win.setDestroyed(false);
    win.webContents.isDestroyed.mockReturnValueOnce(true);
    statusListener({ locked: false });
    expect(win.webContents.send).not.toHaveBeenCalled();
    win.webContents.isDestroyed.mockReturnValue(false);

    const approvalHandler = h.approvalInstance.setHandler.mock.calls[0][0];
    const approvalRequest = { id: 'req-1', tool: 'fs_write_text' };
    await expect(approvalHandler(approvalRequest)).resolves.toBeUndefined();
    expect(win.webContents.send).toHaveBeenCalledWith('approval:request', approvalRequest);

    const agentConfig = h.modules['./agent.cjs'].createAgent.mock.calls[0][0];
    agentConfig.onEvent({ type: 'step' });
    expect(win.webContents.send).toHaveBeenCalledWith('agent:event', { type: 'step' });
    const autonomyConfig = h.modules['./autonomy.cjs'].createAutonomy.mock.calls[0][0];
    autonomyConfig.onEvent({ type: 'cycle' });
    expect(win.webContents.send).toHaveBeenCalledWith('agent:event', { type: 'cycle' });

    const registered = h.ipc.register.mock.calls[0][0];
    const services = registered.services;
    await services.pauseBackground();
    expect(h.autonomyInstance.cancel).toHaveBeenCalled();
    expect(h.agentInstance.cancelAll).toHaveBeenCalled();
    expect(h.autonomyInstance.waitForIdle).toHaveBeenCalled();
    expect(h.agentInstance.waitForIdle).toHaveBeenCalled();
    expect(h.telegramServiceInstance.waitForIdle).toHaveBeenCalled();
    expect(h.telegramAutoInstance.waitForIdle).toHaveBeenCalled();
    services.resumeBackground();
    await services.reloadStore();
    expect(h.store.init).toHaveBeenCalledTimes(2);
    expect(h.modules.artifacts.init).toHaveBeenCalledTimes(2);
  });

  it('gère l’export IPC, le dialogue sans fichier et une erreur de dialogue', async () => {
    const h = loadMain();
    await flushAsync();
    const registered = h.ipc.register.mock.calls[0][0];

    h.dialog.showSaveDialog.mockResolvedValueOnce({
      canceled: false,
      filePath: 'C:/Exports/ipc.json',
    });
    await expect(registered.exportData()).resolves.toEqual({ file: 'C:/Exports/ipc.json' });
    expect(h.store.writeExport).toHaveBeenCalledWith('C:/Exports/ipc.json');

    h.store.writeExport.mockClear();
    h.dialog.showSaveDialog.mockResolvedValueOnce({ canceled: false, filePath: '' });
    await expect(registered.exportData()).resolves.toEqual({ canceled: true });
    expect(h.store.writeExport).not.toHaveBeenCalled();

    const exportItem = itemByLabel(h.menuTemplate, 'Fichier', 'Exporter les données…');
    h.dialog.showSaveDialog.mockRejectedValueOnce(new Error('dialogue fermé'));
    await exportItem.click();
    expect(h.logger.log.warn).toHaveBeenCalledWith('Export depuis le menu en echec', {
      message: 'dialogue fermé',
    });
    expect(h.dialog.showErrorBox).toHaveBeenCalledWith(
      'NEXUS-01',
      'L’export a échoué.\ndialogue fermé',
    );
  });

  it('journalise la migration des artefacts et survit à un nettoyage impossible', async () => {
    const migrated = loadMain({
      setup: (f) => {
        f.modules.artifacts.migrate.mockResolvedValueOnce({ changed: 2 });
      },
    });
    await flushAsync();
    expect(migrated.logger.log.info).toHaveBeenCalledWith(
      'Anciens artefacts de travail chiffrés',
      { changed: 2 },
    );

    const broken = loadMain({
      argv: ['electron', '.', '--capture=shots-test'],
      setup: (f) => {
        f.captureInstance.capturePages.mockRejectedValueOnce(new Error('capture cassée'));
        f.fs.rmSync.mockImplementationOnce(() => {
          throw new Error('dossier verrouillé');
        });
      },
    });
    await flushAsync();
    expect(broken.logger.log.error).toHaveBeenCalledWith('Capture des captures en échec', {
      message: 'capture cassée',
    });
    expect(broken.app.exit).toHaveBeenCalledWith(1);
  });

  it('réussit le mode --smoke-test sans afficher la fenêtre ni construire le menu', async () => {
    const output = vi.spyOn(process.stdout, 'write').mockImplementation(() => true);
    const h = loadMain({ argv: ['electron', '.', '--smoke-test'] });
    await flushAsync();
    expect(h.app.setPath).toHaveBeenCalledWith(
      'userData',
      expect.stringContaining(`nexus-temp-${process.pid}`),
    );
    expect(h.Menu.buildFromTemplate).not.toHaveBeenCalled();
    expect(h.Menu.setApplicationMenu).not.toHaveBeenCalled();
    const win = h.windows[0];
    win.webContents.executeJavaScript
      .mockResolvedValueOnce('object')
      .mockResolvedValueOnce(4)
      .mockResolvedValueOnce(true);
    win.emit('ready-to-show');
    expect(win.show).not.toHaveBeenCalled();
    win.webContents.emit('did-finish-load');
    await flushAsync();

    const text = output.mock.calls.map((call: any[]) => String(call[0])).join('');
    expect(text).toContain(
      'SMOKE {"ok":true,"preload":"object","rootChildren":4,"models":0,"generation":1,"streamApi":true}',
    );
    const smokeDir = h.app.setPath.mock.calls.find(
      (call: any[]) => call[0] === 'userData',
    )[1];
    expect(h.fs.rmSync).toHaveBeenCalledWith(smokeDir, { recursive: true, force: true });
    expect(h.app.exit).toHaveBeenCalledWith(0);
  });

  it('échoue proprement en mode --smoke-test si un contrôle échoue ou si le chargement dépasse le délai', async () => {
    const output = vi.spyOn(process.stdout, 'write').mockImplementation(() => true);
    const invalid = loadMain({ argv: ['electron', '.', '--smoke-test'] });
    await flushAsync();
    const win = invalid.windows[0];
    win.webContents.executeJavaScript
      .mockResolvedValueOnce('undefined')
      .mockResolvedValueOnce(0)
      .mockResolvedValueOnce(false);
    win.webContents.emit('did-finish-load');
    await flushAsync();
    expect(output.mock.calls.map((call: any[]) => String(call[0])).join('')).toContain(
      'SMOKE {"ok":false,"preload":"undefined","rootChildren":0,"models":0,"generation":1,"streamApi":false}',
    );
    expect(invalid.app.exit).toHaveBeenCalledWith(1);

    output.mockClear();
    const timeout = loadMain({ argv: ['electron', '.', '--smoke-test'] });
    await flushAsync();
    vi.advanceTimersByTime(20000);
    await flushAsync();
    expect(output.mock.calls.map((call: any[]) => String(call[0])).join('')).toContain(
      'SMOKE {"ok":false,"error":"Délai de chargement dépassé."}',
    );
    expect(timeout.app.exit).toHaveBeenCalledWith(1);
    expect(timeout.fs.rmSync).toHaveBeenCalled();
  });

  it('échoue proprement en mode --wipe-test si le chargement dépasse le délai', async () => {
    const output = vi.spyOn(process.stdout, 'write').mockImplementation(() => true);
    const h = loadMain({ argv: ['electron', '.', '--wipe-test'] });
    await flushAsync();
    const win = h.windows[0];
    win.emit('ready-to-show');
    expect(win.show).not.toHaveBeenCalled();
    expect(h.modules.testProvider.startLocalTestProvider).not.toHaveBeenCalled();
    vi.advanceTimersByTime(20000);
    await flushAsync();

    expect(output.mock.calls.map((call: any[]) => String(call[0])).join('')).toContain(
      'WIPE {"ok":false,"error":"Délai de chargement dépassé."}',
    );
    const smokeDir = h.app.setPath.mock.calls.find(
      (call: any[]) => call[0] === 'userData',
    )[1];
    expect(h.fs.rmSync).toHaveBeenCalledWith(smokeDir, { recursive: true, force: true });
    expect(h.app.exit).toHaveBeenCalledWith(1);
  });

  it('exécute les tâches planifiées et l’auto-évolution, puis journalise leurs erreurs', async () => {
    const h = loadMain({
      setup: (f) => {
        f.store.getSettings.mockReturnValue({
          baseUrl: 'https://api.exemple.test/v1',
          providers: [],
          magnitudeAutoStart: false,
          evolutionEnabled: true,
          autonomyMode: true,
          autonomyAllowDangerous: true,
        });
        f.modules['./scheduler.cjs'].tick
          .mockImplementationOnce(async (_dir: string, _date: Date, run: any) => {
            await run({ title: 'Veille', prompt: 'Résume les fichiers.', autonomous: true, model: 'Agent A' });
          })
          .mockRejectedValueOnce(new Error('planning cassé'));
        f.modules['./evolution.cjs'].scan.mockImplementationOnce(() => {
          throw new Error('scan cassé');
        });
      },
    });
    await flushAsync();

    vi.advanceTimersByTime(6000);
    await flushAsync();
    expect(h.modules['./scheduler.cjs'].tick).toHaveBeenCalledTimes(1);
    expect(h.agentInstance.run).toHaveBeenCalledWith({
      prompt: 'Tâche planifiée : Veille\n\nRésume les fichiers.',
      model: 'Agent A',
      autonomy: true,
      allowDangerous: true,
      kind: 'scheduled',
    });

    vi.advanceTimersByTime(30000);
    await flushAsync();
    expect(h.modules['./scheduler.cjs'].tick).toHaveBeenCalledTimes(2);
    expect(h.logger.log.warn).toHaveBeenCalledWith('Tâches planifiées en échec', {
      message: 'planning cassé',
    });
    expect(h.modules['./evolution.cjs'].scan).toHaveBeenCalledTimes(1);
    expect(h.logger.log.warn).toHaveBeenCalledWith('Auto-évolution ignorée', {
      message: 'scan cassé',
    });
  });

  it('applique les effets en direct des réglages depuis le minuteur d’auto-évolution', async () => {
    const h = loadMain({
      setup: (f) => {
        let settings: Record<string, any> = {
          baseUrl: 'https://api.exemple.test/v1',
          providers: [],
          magnitudeAutoStart: true,
          evolutionEnabled: true,
        };
        f.store.getSettings.mockImplementation(() => settings);
        f.modules['./magnitude.cjs'].isMagnitudeEndpoint.mockImplementation(
          (url: string) => typeof url === 'string' && url.includes('10100'),
        );
        f.modules['./evolution.cjs'].applySetting = vi.fn(async (_dir: string, key: string, value: any) => {
          settings = { ...settings, [key]: value };
          return { key, value };
        });
        f.modules['./evolution.cjs'].scan.mockImplementation(
          async (_dir: string, _settings: any, _extra: any, deps: any) => {
            await deps.applySetting('mcpServers', '[]');
            await deps.applySetting('providers', [
              { enabled: true, baseUrl: 'http://127.0.0.1:10100/inference/v1' },
            ]);
            return { created: [], applied: [], errors: [] };
          },
        );
      },
    });
    await flushAsync();
    h.store.setModelSync.mockClear();
    h.magnitudeInstance.ensureServe.mockClear();
    h.toolboxInstance.closeMcp.mockClear();

    vi.advanceTimersByTime(15000);
    await flushAsync();

    expect(h.modules['./evolution.cjs'].scan).toHaveBeenCalledWith(
      expect.any(String),
      expect.objectContaining({ evolutionEnabled: true }),
      {},
      expect.objectContaining({ applySetting: expect.any(Function) }),
    );
    expect(h.modules['./evolution.cjs'].applySetting).toHaveBeenCalledWith(
      expect.any(String),
      'mcpServers',
      '[]',
    );
    expect(h.modules['./evolution.cjs'].applySetting).toHaveBeenCalledWith(
      expect.any(String),
      'providers',
      expect.any(Array),
    );
    expect(h.toolboxInstance.closeMcp).toHaveBeenCalledTimes(1);
    expect(h.store.setModelSync).toHaveBeenCalledWith(
      expect.objectContaining({ status: 'no_key' }),
    );
    expect(h.magnitudeInstance.ensureServe).toHaveBeenCalledTimes(1);
  });

  it('démarre Magnitude si un fournisseur l’utilise et journalise les échecs', async () => {
    const h = loadMain({
      setup: (f) => {
        f.store.getSettings.mockReturnValue({
          baseUrl: 'https://api.exemple.test/v1',
          providers: [
            { enabled: true, baseUrl: 'http://127.0.0.1:10100/inference/v1' },
            { enabled: false, baseUrl: 'http://127.0.0.1:10100/inference/v1' },
          ],
          magnitudeAutoStart: true,
          evolutionEnabled: false,
        });
        f.modules['./magnitude.cjs'].isMagnitudeEndpoint.mockImplementation(
          (url: string) => typeof url === 'string' && url.includes('10100'),
        );
        f.magnitudeInstance.ensureServe.mockResolvedValueOnce({
          ready: false,
          error: 'moteur absent',
        });
      },
    });
    await flushAsync();
    expect(h.magnitudeInstance.ensureServe).toHaveBeenCalledTimes(1);
    expect(h.logger.log.warn).toHaveBeenCalledWith(
      'Moteur Magnitude indisponible au démarrage',
      { error: 'moteur absent' },
    );

    const broken = loadMain({
      setup: (f) => {
        f.store.getSettings.mockReturnValue({
          baseUrl: 'http://127.0.0.1:10100/inference/v1',
          providers: [],
          magnitudeAutoStart: true,
          evolutionEnabled: false,
        });
        f.modules['./magnitude.cjs'].isMagnitudeEndpoint.mockReturnValue(true);
        f.magnitudeInstance.ensureServe.mockRejectedValueOnce(new Error('cycle cassé'));
      },
    });
    await flushAsync();
    expect(broken.logger.log.warn).toHaveBeenCalledWith('Cycle de vie Magnitude en échec', {
      message: 'cycle cassé',
    });
  });
});
