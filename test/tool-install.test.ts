/* eslint-disable @typescript-eslint/no-explicit-any */
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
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
      'yt-dlp', 'ffmpeg',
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
    expect(status.missing).toBe(8);
    expect(status.installableMissing).toBe(7);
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

  it('détecte Rust installé par MSI winget et prépare PATH et RUSTC pour cargo', async () => {
    const root = mkdtempSync(join(tmpdir(), 'nexus-rust-msi-'));
    try {
      const bin = join(root, 'pf', 'Rust stable MSVC 1.100', 'bin');
      mkdirSync(bin, { recursive: true });
      const cargo = join(bin, 'cargo.exe');
      const rustc = join(bin, 'rustc.exe');
      writeFileSync(cargo, '');
      writeFileSync(rustc, '');
      const state = installedSet([]);
      const calls: any[] = [];
      const installer = tools.createToolInstaller({
        platform: 'win32',
        env: { ProgramFiles: join(root, 'pf'), PATH: 'C:/Windows/System32' },
        dataDir: join(root, 'data'),
        hasWinget: true,
        detect: state.detect,
        runProcess: vi.fn(async (command: string, args: string[], opts: any) => {
          calls.push({ command, args, opts });
          state.installed.add('sculta-print');
          return { code: 0, stdout: 'ok', stderr: '', timedOut: false, error: '' };
        }),
      });
      const item = installer.status().items.find((entry: any) => entry.id === 'sculta-print');
      expect(item.installable).toBe(true);
      const result = await installer.install('sculta-print');
      expect(result).toMatchObject({ ok: true, installed: true });
      expect(calls[0].command).toBe(cargo);
      expect(calls[0].opts.env.CARGO_TERM_COLOR).toBe('never');
      expect(calls[0].opts.env.RUSTC).toBe(rustc);
      expect(calls[0].opts.env.PATH.split(';')[0]).toBe(bin);
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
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
    const order = ['hex', 'sculta', 'snow-shot', 'tesseract', 'magnitude', 'markitdown', 'infisical', 'yt-dlp', 'ffmpeg'];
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
        if (url.endsWith('SHA2-256SUMS')) return `${'a'.repeat(64)}  yt-dlp.exe\n${'b'.repeat(64)}  yt-dlp.tar.gz\n`;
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
      'https://github.com/yt-dlp/yt-dlp/releases/latest/download/SHA2-256SUMS',
    ]);
    expect(calls[0].command).toBe('powershell.exe');
    expect(calls[0].args).toEqual(expect.arrayContaining(['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File']));
    expect(calls[2].command).toBe('winget');
    expect(calls[2].args).toEqual(expect.arrayContaining(['install', '--id', 'mg-chao.snow-shot', '--exact', '--silent']));
    expect(calls[3].args).toEqual(expect.arrayContaining(['--id', 'UB-Mannheim.TesseractOCR']));
    expect(calls[5].command).toBe('powershell.exe');
    expect(calls[6].args).toEqual(expect.arrayContaining(['--id', 'infisical.infisical']));
    expect(calls[7].command).toBe('powershell.exe');
    expect(calls[8].args).toEqual(expect.arrayContaining(['--id', 'Gyan.FFmpeg']));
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

  it('détecte les outils aux emplacements officiels sans détecteur personnalisé', () => {
    const root = mkdtempSync(join(tmpdir(), 'nexus-tool-detect-'));
    try {
      const roaming = join(root, 'roaming');
      const local = join(root, 'local');
      const user = join(root, 'user');
      const add = (base: string, ...parts: string[]) => {
        const file = join(base, ...parts);
        mkdirSync(dirname(file), { recursive: true });
        writeFileSync(file, '');
        return file;
      };
      const hex = add(roaming, 'hex', 'bin', 'hex.com');
      const sculta = add(local, 'sculta', 'bin', 'sculta.exe');
      const scultaPrint = add(local, 'sculta', 'bin', 'sculta-print.exe');
      const snowShot = add(local, 'Programs', 'Snow Shot', 'snow-shot-mcp.exe');
      const tesseract = add(local, 'Programs', 'Tesseract-OCR', 'tesseract.exe');
      const magnitude = add(local, 'Programs', 'Magnitude CLI', 'magnitude.exe');
      const markitdown = add(user, 'NEXUS-01-markitdown', '.venv', 'Scripts', 'markitdown.exe');
      const infisical = add(local, 'Microsoft', 'WinGet', 'Links', 'infisical.exe');
      const ytdlp = add(user, 'NEXUS-01-ytdlp', 'yt-dlp.exe');
      const ffmpeg = add(local, 'Microsoft', 'WinGet', 'Links', 'ffmpeg.exe');
      const ffprobe = add(local, 'Microsoft', 'WinGet', 'Links', 'ffprobe.exe');
      const installer = tools.createToolInstaller({
        platform: 'win32',
        env: {
          APPDATA: roaming,
          LOCALAPPDATA: local,
          USERPROFILE: user,
          ProgramFiles: join(root, 'pf'),
          'ProgramFiles(x86)': join(root, 'pf86'),
          PATH: '',
        },
        dataDir: join(root, 'data'),
        hasWinget: false,
        hasRust: false,
      });
      const status = installer.status();
      expect(status.allInstalled).toBe(true);
      const byId = Object.fromEntries(status.items.map((item: any) => [item.id, item]));
      expect(byId.hex.detail).toBe(hex);
      expect(byId.sculta.detail).toBe(sculta);
      expect(byId['sculta-print'].detail).toBe(scultaPrint);
      expect(byId['snow-shot'].detail).toBe(snowShot);
      expect(byId.tesseract.detail).toBe(tesseract);
      expect(byId.magnitude.detail).toBe(magnitude);
      expect(byId.markitdown.detail).toBe(markitdown);
      expect(byId.infisical.detail).toBe(infisical);
      expect(byId['yt-dlp'].detail).toBe(ytdlp);
      expect(byId.ffmpeg.detail).toBe(`${ffmpeg} · ${ffprobe}`);
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });

  it('normalise les détecteurs personnalisés et refuse les chemins configurés absents', () => {
    const root = mkdtempSync(join(tmpdir(), 'nexus-tool-override-'));
    try {
      const missing = (name: string) => join(root, `${name}.exe`);
      const absent = tools.createToolInstaller({
        platform: 'win32',
        env: {
          NEXUS_HEX: missing('hex'),
          NEXUS_SCULTA_BIN: missing('sculta'),
          NEXUS_SCULTA_PRINT_BIN: missing('sculta-print'),
          NEXUS_SNOW_SHOT_BIN: missing('snow-shot'),
          NEXUS_TESSERACT: missing('tesseract'),
          NEXUS_MAGNITUDE_BIN: missing('magnitude'),
          NEXUS_MARKITDOWN_BIN: missing('markitdown'),
          NEXUS_INFISICAL_BIN: missing('infisical'),
          NEXUS_YTDLP_BIN: missing('yt-dlp'),
          NEXUS_FFMPEG_BIN: missing('ffmpeg'),
          NEXUS_FFPROBE_BIN: missing('ffprobe'),
        },
        dataDir: join(root, 'data'),
        hasWinget: false,
        hasRust: false,
      });
      const absentStatus = absent.status();
      expect(absentStatus.missing).toBe(10);
      expect(
        absentStatus.items.every((item: any) => !item.installed && /introuvable/.test(item.detail)),
      ).toBe(true);

      const mapped = tools.createToolInstaller({
        platform: 'win32',
        env: { PATH: '' },
        hasWinget: true,
        detect: {
          hex: () => true,
          sculta: () => ({ found: true, path: 'C:/outils/sculta.exe' }),
          'sculta-print': () => null,
          'snow-shot': () => false,
          tesseract: () => ({ installed: false, detail: 'non installé' }),
          magnitude: () => 'invalide',
          markitdown: () => ({ installed: true }),
          infisical: () => ({ detail: '' }),
        },
      });
      const byId = Object.fromEntries(mapped.status().items.map((item: any) => [item.id, item]));
      expect(byId.hex).toMatchObject({ installed: true, detail: 'Installé.' });
      expect(byId.sculta).toMatchObject({ installed: true, detail: 'C:/outils/sculta.exe' });
      expect(byId.tesseract).toMatchObject({ installed: false, detail: 'non installé' });
      expect(byId['sculta-print']).toMatchObject({ installed: false, installable: false });
      expect(byId['sculta-print'].detail).toContain('Rust');
      expect(byId.markitdown.installed).toBe(true);
      expect(byId.infisical.installed).toBe(false);
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });

  it('exécute un processus sans shell et gère sortie, erreur de lancement et délai', async () => {
    const ok = await tools.defaultRunProcess(
      process.execPath,
      ['-e', 'process.stdout.write("bonjour"); process.stderr.write("erreur")'],
      { timeoutMs: 5000 },
    );
    expect(ok).toMatchObject({ code: 0, timedOut: false, error: '' });
    expect(ok.stdout).toContain('bonjour');
    expect(ok.stderr).toContain('erreur');

    const missing = await tools.defaultRunProcess(
      join(tmpdir(), `nexus-absent-${process.pid}.exe`),
      [],
      { timeoutMs: 1500 },
    );
    expect(missing).toMatchObject({ code: -1, timedOut: false });
    expect(missing.error).toContain('introuvable');

    const slow = await tools.defaultRunProcess(
      process.execPath,
      ['-e', 'setTimeout(() => {}, 3000)'],
      { timeoutMs: 1000 },
    );
    expect(slow).toMatchObject({ code: -1, timedOut: true, signal: 'TIMEOUT' });
  });

  it('télécharge un script HTTPS borné et refuse les sources invalides', async () => {
    await expect(tools.defaultDownloadText('http://exemple.test/script.ps1')).rejects.toThrow('HTTPS');
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce({
        url: 'https://exemple.test/script.ps1',
        ok: true,
        headers: { get: () => null },
        text: async () => 'Write-Output ok',
      })
      .mockResolvedValueOnce({
        url: 'https://exemple.test/gros.ps1',
        ok: true,
        headers: { get: () => '9999999' },
        text: async () => '',
      })
      .mockResolvedValueOnce({
        url: 'http://exemple.test/redirige.ps1',
        ok: true,
        headers: { get: () => null },
        text: async () => '',
      })
      .mockResolvedValueOnce({
        url: 'https://exemple.test/panne.ps1',
        ok: false,
        status: 503,
        headers: { get: () => null },
        text: async () => '',
      });
    vi.stubGlobal('fetch', fetchMock);
    try {
      await expect(tools.defaultDownloadText('https://exemple.test/script.ps1')).resolves.toBe(
        'Write-Output ok',
      );
      await expect(tools.defaultDownloadText('https://exemple.test/gros.ps1')).rejects.toThrow(
        'trop volumineux',
      );
      await expect(tools.defaultDownloadText('https://exemple.test/redirige.ps1')).rejects.toThrow(
        'Redirection non HTTPS',
      );
      await expect(tools.defaultDownloadText('https://exemple.test/panne.ps1')).rejects.toThrow(
        'HTTP 503',
      );
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('interrompt un téléchargement HTTPS trop lent', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(
        (_url: string, options: any) =>
          new Promise((_resolve, reject) => {
            options.signal.addEventListener('abort', () => {
              const error = new Error('aborted');
              error.name = 'AbortError';
              reject(error);
            });
          }),
      ),
    );
    try {
      await expect(
        tools.defaultDownloadText('https://exemple.test/lent.ps1', { timeoutMs: 1000 }),
      ).rejects.toThrow('Délai de téléchargement dépassé');
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('refuse hors Windows et sans winget, gère les échecs et mutualise une installation en cours', async () => {
    const state = installedSet([]);
    const linux = tools.createToolInstaller({
      platform: 'linux',
      env: {},
      hasRust: false,
      detect: state.detect,
    });
    await expect(linux.install('hex')).resolves.toMatchObject({
      ok: false,
      message: expect.stringContaining('Windows'),
    });

    const noWinget = tools.createToolInstaller({
      platform: 'win32',
      env: {},
      hasWinget: false,
      hasRust: false,
      detect: state.detect,
    });
    await expect(noWinget.install('tesseract')).resolves.toMatchObject({
      ok: false,
      message: expect.stringContaining('winget'),
    });

    const base = {
      platform: 'win32',
      env: {},
      dataDir: 'C:/data',
      hasWinget: true,
      hasRust: false,
      detect: state.detect,
    };
    const emptyOutput = tools.createToolInstaller({
      ...base,
      runProcess: vi.fn(async () => ({ code: 2, stdout: '', stderr: '', timedOut: false, error: '' })),
    });
    await expect(emptyOutput.install('tesseract')).resolves.toMatchObject({
      ok: false,
      message: expect.stringContaining('code 2'),
    });
    const withError = tools.createToolInstaller({
      ...base,
      runProcess: vi.fn(async () => ({ code: 1, stdout: '', stderr: '', error: 'erreur test' })),
    });
    await expect(withError.install('tesseract')).resolves.toMatchObject({
      ok: false,
      message: expect.stringContaining('erreur test'),
    });
    const emptyScript = tools.createToolInstaller({
      ...base,
      downloadText: vi.fn(async () => '   '),
      runProcess: vi.fn(),
    });
    await expect(emptyScript.install('hex')).resolves.toMatchObject({
      ok: false,
      message: expect.stringContaining('vide'),
    });
    const huge = 'x'.repeat(2 * 1024 * 1024 + 1);
    const hugeScript = tools.createToolInstaller({
      ...base,
      downloadText: vi.fn(async () => huge),
      runProcess: vi.fn(),
    });
    await expect(hugeScript.install('hex')).resolves.toMatchObject({
      ok: false,
      message: expect.stringContaining('trop volumineux'),
    });

    let release = () => {};
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    const state2 = installedSet([]);
    const runProcess = vi.fn(async () => {
      await gate;
      state2.installed.add('tesseract');
      return { code: 0, stdout: 'ok', stderr: '', timedOut: false, error: '' };
    });
    const concurrent = tools.createToolInstaller({
      platform: 'win32',
      env: {},
      dataDir: 'C:/data',
      hasWinget: true,
      hasRust: false,
      detect: state2.detect,
      runProcess,
    });
    const first = concurrent.install('tesseract');
    const second = concurrent.install('tesseract');
    release();
    const [a, b] = await Promise.all([first, second]);
    expect(a).toMatchObject({ id: 'tesseract', ok: true, installed: true });
    expect(b).toMatchObject({ id: 'tesseract', ok: true, installed: true });
    expect(runProcess).toHaveBeenCalledTimes(1);
  });
});
