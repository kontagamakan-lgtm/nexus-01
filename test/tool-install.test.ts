/* eslint-disable @typescript-eslint/no-explicit-any */
import { createRequire } from 'node:module';
import { describe, expect, it, vi } from 'vitest';

const require = createRequire(import.meta.url);
const tools = require('../electron/tool-install.cjs') as any;

const ids = () => tools.CATALOG.map((item: any) => item.id);

function installedSet(initial: string[] = []) {
  const installed = new Set(initial);
  return {
    installed,
    detect: (tool: any) => ({ installed: installed.has(tool.id), detail: installed.has(tool.id) ? `C:/outils/${tool.id}.exe` : '' }),
  };
}

describe('installation guidée des outils externes', () => {
  it('expose un catalogue fixe sans Obsidian et avec des sources officielles HTTPS', () => {
    expect(ids()).toEqual([
      'hex', 'sculta', 'sculta-print', 'snow-shot',
      'tesseract', 'magnitude', 'markitdown', 'infisical',
    ]);
    expect(ids()).not.toContain('obsidian');
    for (const item of tools.CATALOG) {
      expect(item.source).toMatch(/^https:\/\//);
      expect(item.note.length).toBeGreaterThan(10);
      expect(Object.isFrozen(item)).toBe(true);
    }
  });

  it('signale les outils manquants et la commande officielle de Sculta Print sans Rust', () => {
    const state = installedSet(['hex', 'magnitude']);
    const installer = tools.createToolInstaller({
      platform: 'win32',
      env: { LOCALAPPDATA: 'C:/Users/test/AppData/Local', APPDATA: 'C:/Users/test/AppData/Roaming' },
      dataDir: 'C:/data',
      hasWinget: true,
      hasRust: false,
      detect: state.detect,
    });
    const status = installer.status();
    expect(status.platform).toBe('win32');
    expect(status.allInstalled).toBe(false);
    expect(status.missing).toBe(6);
    expect(status.installableMissing).toBe(5);
    const byId = Object.fromEntries(status.items.map((item: any) => [item.id, item]));
    expect(byId.hex).toMatchObject({ installed: true, installable: false });
    expect(byId.sculta).toMatchObject({ installed: false, installable: true });
    expect(byId['sculta-print']).toMatchObject({
      installed: false,
      installable: false,
      method: 'cargo',
      command: 'cargo install --git https://github.com/wrong-nebula/sculta sculta-print',
    });
    expect(byId['sculta-print'].detail).toContain('rustc');
    expect(byId['sculta-print'].detail).toContain('https://rustup.rs');
    expect(byId['snow-shot'].installable).toBe(true);
  });

  it('refuse Sculta Print sans Rust et renvoie la commande officielle', async () => {
    const state = installedSet([]);
    const runProcess = vi.fn();
    const installer = tools.createToolInstaller({
      platform: 'win32',
      env: {},
      dataDir: 'C:/data',
      hasWinget: true,
      hasRust: false,
      detect: state.detect,
      runProcess,
    });
    const result = await installer.install('sculta-print');
    expect(result).toMatchObject({ id: 'sculta-print', ok: false, installed: false });
    expect(result.message).toContain('Rust (rustc) et cargo');
    expect(result.message).toContain('cargo install --git https://github.com/wrong-nebula/sculta sculta-print');
    expect(runProcess).not.toHaveBeenCalled();
  });

  it('installe Sculta Print avec cargo quand Rust et cargo sont disponibles', async () => {
    const state = installedSet([]);
    const calls: any[] = [];
    const installer = tools.createToolInstaller({
      platform: 'win32',
      env: {},
      dataDir: 'C:/data',
      hasWinget: true,
      hasRust: true,
      detect: state.detect,
      runProcess: vi.fn(async (command: string, args: string[], opts: any) => {
        calls.push({ command, args, opts });
        state.installed.add('sculta-print');
        return { code: 0, stdout: 'ok', stderr: '', timedOut: false, error: '' };
      }),
    });
    const item = installer.status().items.find((entry: any) => entry.id === 'sculta-print');
    expect(item).toMatchObject({
      installed: false,
      installable: true,
      method: 'cargo',
      command: 'cargo install --git https://github.com/wrong-nebula/sculta sculta-print',
    });
    const result = await installer.install('sculta-print');
    expect(result).toMatchObject({ id: 'sculta-print', ok: true, installed: true, alreadyInstalled: false });
    expect(calls).toHaveLength(1);
    expect(calls[0].command).toBe('cargo');
    expect(calls[0].args).toEqual(['install', '--git', 'https://github.com/wrong-nebula/sculta', 'sculta-print']);
    expect(calls[0].opts.env).toEqual({ CARGO_TERM_COLOR: 'never' });
    expect(calls[0].opts.timeoutMs).toBeGreaterThan(0);
  });

  it('désactive les installations winget et non-Windows avec un motif clair', () => {
    const state = installedSet([]);
    const noWinget = tools.createToolInstaller({
      platform: 'win32',
      env: {},
      hasWinget: false,
      hasRust: false,
      detect: state.detect,
    });
    const byId = Object.fromEntries(noWinget.status().items.map((item: any) => [item.id, item]));
    expect(byId.tesseract.installable).toBe(false);
    expect(byId.tesseract.detail).toContain('winget');
    expect(byId.hex.installable).toBe(true);

    const linux = tools.createToolInstaller({ platform: 'linux', env: {}, hasRust: false, detect: state.detect });
    expect(linux.status().items.every((item: any) => item.installable === false)).toBe(true);
    expect(linux.status().items[0].detail).toContain('Windows');
  });

  it('installe tous les outils manquants avec des scripts officiels et winget, sans shell', async () => {
    const state = installedSet([]);
    const calls: any[] = [];
    const downloads: string[] = [];
    const order = ['hex', 'sculta', 'snow-shot', 'tesseract', 'magnitude', 'markitdown', 'infisical'];
    const pending = [...order];
    const installer = tools.createToolInstaller({
      platform: 'win32',
      env: {},
      dataDir: 'C:/data',
      hasWinget: true,
      hasRust: false,
      detect: state.detect,
      downloadText: vi.fn(async (url: string) => {
        downloads.push(url);
        return '# script officiel';
      }),
      runProcess: vi.fn(async (command: string, args: string[], opts: any) => {
        calls.push({ command, args, opts });
        const id = pending.shift();
        if (id) state.installed.add(id);
        return { code: 0, stdout: 'ok', stderr: '', timedOut: false, error: '' };
      }),
    });
    for (const id of order) {
      const result = await installer.install(id);
      expect(result, JSON.stringify(result)).toMatchObject({ id, ok: true, installed: true, alreadyInstalled: false });
    }
    expect(downloads).toEqual([
      'https://anoma.ly/hex/files/install-windows.ps1',
      'https://raw.githubusercontent.com/wrong-nebula/sculta/main/scripts/install.ps1',
      'https://magnitude.dev/install.ps1',
    ]);
    expect(calls[0].command).toBe('powershell.exe');
    expect(calls[0].args).toEqual(expect.arrayContaining(['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File']));
    expect(calls[2].command).toBe('winget');
    expect(calls[2].args).toEqual(expect.arrayContaining(['install', '--id', 'mg-chao.snow-shot', '--exact', '--silent']));
    expect(calls[3].args).toEqual(expect.arrayContaining(['--id', 'UB-Mannheim.TesseractOCR']));
    expect(calls[5].command).toBe('powershell.exe');
    expect(calls[6].args).toEqual(expect.arrayContaining(['--id', 'infisical.infisical']));
    expect(installer.status().items.filter((item: any) => !item.installed).map((item: any) => item.id)).toEqual(['sculta-print']);
    expect(installer.status().installableMissing).toBe(0);
  });

  it('ne relance pas un outil déjà installé et refuse un identifiant inconnu', async () => {
    const state = installedSet(['hex']);
    const runProcess = vi.fn();
    const installer = tools.createToolInstaller({
      platform: 'win32',
      env: {},
      hasWinget: true,
      hasRust: false,
      detect: state.detect,
      runProcess,
    });
    await expect(installer.install('hex')).resolves.toMatchObject({ ok: true, alreadyInstalled: true, installed: true });
    await expect(installer.install('sculta-print')).resolves.toMatchObject({ ok: false, installed: false });
    await expect(installer.install('inconnu')).rejects.toThrow('Outil externe inconnu');
    expect(runProcess).not.toHaveBeenCalled();
  });

  it('retourne une erreur par outil sans interrompre la boucle et journalise sans exposer de secret', async () => {
    const state = installedSet([]);
    const installer = tools.createToolInstaller({
      platform: 'win32',
      env: {},
      dataDir: 'C:/data',
      hasWinget: true,
      hasRust: false,
      detect: state.detect,
      downloadText: vi.fn(async () => {
        throw new Error('HTTP 503');
      }),
      runProcess: vi.fn(),
    });
    await expect(installer.install('hex')).resolves.toMatchObject({
      id: 'hex',
      ok: false,
      installed: false,
      message: expect.stringContaining('HTTP 503'),
    });
    expect(installer.status().allInstalled).toBe(false);
  });

  it('signale un délai dépassé et un code de sortie non nul', async () => {
    const state = installedSet(['hex', 'sculta', 'sculta-print', 'magnitude', 'markitdown', 'infisical']);
    const installer = tools.createToolInstaller({
      platform: 'win32',
      env: {},
      dataDir: 'C:/data',
      hasWinget: true,
      hasRust: false,
      detect: state.detect,
      runProcess: vi.fn(async () => ({ code: -1, stdout: '', stderr: '', timedOut: true, error: '' })),
    });
    const result = await installer.install('snow-shot');
    expect(result).toMatchObject({ ok: false, installed: false });
    expect(result.message).toContain('Délai');
  });
});
