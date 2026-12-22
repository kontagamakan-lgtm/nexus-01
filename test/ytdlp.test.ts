/* eslint-disable @typescript-eslint/no-explicit-any */
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, existsSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it, vi } from 'vitest';

const require = createRequire(import.meta.url);
const ytdlp = require('../electron/ytdlp.cjs') as any;
const ytdlpInstall = require('../electron/ytdlp-install.cjs') as any;
const toolInstall = require('../electron/tool-install.cjs') as any;
const serviceModule = require('../electron/ipc-ytdlp.cjs') as any;
const pack = require('../electron/ytdlp-pack.cjs') as any;
const audit = require('../electron/audit.cjs') as any;
const packManifest = require('../electron/pack-manifest.cjs') as any;
const artifacts = require('../electron/artifacts.cjs') as any;

const META = {
  id: 'abc123',
  title: 'Titre: exemple? <script>',
  uploader: 'Auteur test',
  duration: 120,
  webpage_url: 'https://exemple.test/video',
  thumbnail: 'https://exemple.test/thumb.jpg',
  formats: [
    { format_id: '18', ext: 'mp4', height: 720, filesize: 10485760, vcodec: 'avc1', acodec: 'mp4a' },
    { format_id: '22', ext: 'mp4', height: 1080, filesize: 20485760, vcodec: 'avc1', acodec: 'mp4a' },
  ],
  subtitles: { fr: [{ ext: 'vtt' }] },
  automatic_captions: { en: [{ ext: 'vtt' }] },
};
const VTT = 'WEBVTT\nKind: captions\nLanguage: fr\n\n1\n00:00:01.000 --> 00:00:03.000\n<v Auteur>Bonjour &amp; bienvenue</v>\n\n2\n00:00:03.000 --> 00:00:04.000\nBonjour &amp; bienvenue\n';
const FF_OK = () => ({ available: true, ffmpeg: 'ffmpeg', ffprobe: 'ffprobe', version: 'ffmpeg version 7.1' });
const FF_KO = () => ({ available: false, ffmpeg: '', ffprobe: '', version: '', reason: 'absents' });

function fakeRunner(calls: any[], options: { meta?: any; fail?: any; overflow?: any; slow?: boolean } = {}) {
  return vi.fn(async (_command: string, args: string[]) => {
    calls.push(args);
    if (args.includes('--dump-single-json')) {
      if (options.fail) return { code: 1, stdout: '', stderr: options.fail, timedOut: false, overflow: false, error: '' };
      if (options.overflow) return { code: -1, stdout: '', stderr: '', timedOut: false, overflow: true, error: '' };
      const meta = options.meta || META;
      const stdout = args.includes('--flat-playlist')
        ? JSON.stringify({ title: 'Playlist test', uploader: 'Auteur', entries: Array.from({ length: 52 }, (_, i) => ({ id: `v${i + 1}`, title: `Vidéo ${i + 1}`, duration: 30, url: 'https://exemple.test/v/' + (i + 1) })) })
        : JSON.stringify(meta);
      return { code: 0, stdout, stderr: '', timedOut: false, overflow: false, error: '' };
    }
    if (options.slow) {
      await new Promise((resolve) => setTimeout(resolve, 40));
    }
    const pIndex = args.indexOf('-P');
    const outDir = pIndex >= 0 ? args[pIndex + 1] : '';
    if (outDir) {
      if (args.includes('--write-subs') || args.includes('--write-auto-subs')) {
        writeFileSync(join(outDir, 'video [abc123].fr.vtt'), VTT);
        if (args.includes('--write-thumbnail')) writeFileSync(join(outDir, 'video [abc123].jpg'), Buffer.alloc(512, 1));
      } else if (args.includes('-x')) {
        writeFileSync(join(outDir, 'audio [abc123].m4a'), Buffer.alloc(2048, 1));
      } else {
        writeFileSync(join(outDir, 'Mon Titre [abc123].mp4'), Buffer.alloc(4096, 1));
      }
    }
    return { code: 0, stdout: '', stderr: '', timedOut: false, overflow: false, error: '' };
  });
}

describe('adaptateur yt-dlp', () => {
  it('valide les URL publiques et refuse les adresses locales, identifiants et options', () => {
    expect(ytdlp.validateMediaUrl('https://exemple.test/video?id=1#part')).toBe('https://exemple.test/video?id=1');
    for (const bad of [
      'http://localhost/video', 'http://127.0.0.1/video', 'http://192.168.1.2/v', 'http://10.0.0.1/v',
      'ftp://exemple.test/v', 'https://user:pass@exemple.test/v', 'https://exemple.test:8443/v',
      'notaurl', '', 'https://exemple.test/v\n--exec rm',
    ]) {
      expect(() => ytdlp.validateMediaUrl(bad), bad).toThrow();
    }
    expect(() => ytdlp.assertSafeArgs(['--ignore-config', '--exec', 'calc.exe'])).toThrow('interdite');
    expect(() => ytdlp.assertSafeArgs(['-U'])).toThrow('interdite');
    expect(() => ytdlp.assertSafeArgs(['--cookies', 'x'])).toThrow('interdite');
    expect(() => ytdlp.assertSafeArgs(['--exec-before-download=calc'])).toThrow('interdite');
    expect(() => ytdlp.assertSafeArgs(['--ignore-config', '--no-playlist'])).not.toThrow();
  });

  it('nettoie les noms de fichiers et le texte des sous-titres', () => {
    expect(ytdlp.sanitizeFileName('..\\Mon: Titre?<>  ')).toBe('Mon Titre');
    expect(ytdlp.sanitizeFileName('CON')).toBe('_CON');
    expect(ytdlp.sanitizeFileName('')).toBe('media');
    const parsed = ytdlp.subtitleToText(VTT + '\n00:00:05.000 --> 00:00:06.000\n<font color="#fff">Salut</font>\n');
    expect(parsed.text).toBe('Bonjour & bienvenue\nSalut');
    expect(parsed.text).not.toContain('Kind:');
    expect(parsed.text).not.toContain('Language:');
  });

  it('inspecte avec des options fixes sans télécharger et borne les métadonnées', async () => {
    const calls: any[] = [];
    const adapter = ytdlp.createYtdlp({ binary: 'C:/outils/yt-dlp.exe', runProcess: fakeRunner(calls), ffmpegStatus: FF_OK });
    const info = await adapter.inspect('https://exemple.test/video');
    expect(info).toMatchObject({ ok: true, title: 'Titre: exemple? <script>', uploader: 'Auteur test', durationSeconds: 120, isLive: false });
    expect(info.subtitles).toEqual({ manual: ['fr'], automatic: ['en'] });
    expect(info.formats.length).toBe(2);
    expect(info.estimatedBytes).toBeGreaterThan(0);
    expect(calls[0]).toEqual(expect.arrayContaining([
      '--ignore-config', '--no-plugin-dirs', '--no-progress', '--skip-download', '--no-playlist', '--dump-single-json', '--', 'https://exemple.test/video',
    ]));
    expect(calls[0].some((arg: string) => /^--(exec|cookies|plugin-dirs|config(?!.))/.test(arg))).toBe(false);
  });

  it('refuse une réponse trop volumineuse et masque les erreurs', async () => {
    const calls: any[] = [];
    const adapter = ytdlp.createYtdlp({ binary: 'C:/outils/yt-dlp.exe', runProcess: fakeRunner(calls, { overflow: true }), ffmpegStatus: FF_OK });
    await expect(adapter.inspect('https://exemple.test/video')).rejects.toThrow('trop volumineuse');
    const failing = ytdlp.createYtdlp({ binary: 'C:/outils/yt-dlp.exe', runProcess: fakeRunner([], { fail: 'ERROR: token sk-abcdefghijklmnopqrstuvwxyz123456' }), ffmpegStatus: FF_OK });
    await expect(failing.inspect('https://exemple.test/video')).rejects.toThrow('yt-dlp a échoué');
    try {
      await failing.inspect('https://exemple.test/video');
    } catch (err: any) {
      expect(err.message).not.toContain('sk-abcdefghijklmnopqrstuvwxyz');
    }
  });

  it('affiche un aperçu de playlist plat limité à 50 entrées et 5 sélections', async () => {
    const calls: any[] = [];
    const adapter = ytdlp.createYtdlp({ binary: 'C:/outils/yt-dlp.exe', runProcess: fakeRunner(calls), ffmpegStatus: FF_OK });
    const preview = await adapter.previewPlaylist('https://exemple.test/playlist');
    expect(calls[0]).toEqual(expect.arrayContaining(['--flat-playlist', '--skip-download', '--dump-single-json']));
    expect(preview.entries).toHaveLength(50);
    expect(preview.truncated).toBe(true);
    expect(preview.maxSelect).toBe(5);
    expect(() => ytdlp.normalizePlaylistItems([1, 2, 3, 4, 5, 6])).toThrow('5');
    expect(() => ytdlp.normalizePlaylistItems([0])).toThrow();
  });

  it('télécharge une vidéo dans Medias, nettoie le nom et refuse durée, live et concurrence', async () => {
    const root = mkdtempSync(join(tmpdir(), 'nexus-ytdlp-'));
    try {
      const calls: any[] = [];
      const adapter = ytdlp.createYtdlp({ binary: 'C:/outils/yt-dlp.exe', runProcess: fakeRunner(calls), ffmpegStatus: FF_OK });
      const result = await adapter.download({ url: 'https://exemple.test/video', kind: 'video', quality: '720p' }, { root });
      expect(result.ok).toBe(true);
      expect(result.relativePath).toMatch(/^Medias\/.+\.mp4$/);
      expect(result.relativePath).not.toContain(':');
      expect(result.relativePath).not.toContain('?');
      expect(existsSync(result.path)).toBe(true);
      expect(readdirSync(join(root, 'Medias')).some((name: string) => name.startsWith('.ytdlp-'))).toBe(false);
      const downloadArgs = calls[1];
      expect(downloadArgs).toEqual(expect.arrayContaining(['--no-playlist', '--max-filesize', '--match-filter', '-f', '--merge-output-format']));
      expect(downloadArgs).not.toContain('--exec');

      const long = ytdlp.createYtdlp({ binary: 'C:/outils/yt-dlp.exe', runProcess: fakeRunner([], { meta: { ...META, duration: 9000 } }), ffmpegStatus: FF_OK });
      await expect(long.download({ url: 'https://exemple.test/video', kind: 'video' }, { root })).rejects.toThrow('trop longue');
      const live = ytdlp.createYtdlp({ binary: 'C:/outils/yt-dlp.exe', runProcess: fakeRunner([], { meta: { ...META, is_live: true } }), ffmpegStatus: FF_OK });
      await expect(live.download({ url: 'https://exemple.test/video', kind: 'video' }, { root })).rejects.toThrow('direct');

      const slow = ytdlp.createYtdlp({ binary: 'C:/outils/yt-dlp.exe', runProcess: fakeRunner([], { slow: true }), ffmpegStatus: FF_OK });
      const first = slow.download({ url: 'https://exemple.test/video', kind: 'video' }, { root });
      await expect(slow.download({ url: 'https://exemple.test/video', kind: 'video' }, { root })).rejects.toThrow('déjà en cours');
      await first;
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });

  it('libère le verrou si l’inspection ou la vérification avant téléchargement échoue', async () => {
    const root = mkdtempSync(join(tmpdir(), 'nexus-ytdlp-lock-'));
    try {
      const base = fakeRunner([]);
      const sequence = [
        { fail: 'ERROR: panne inspection' },
        { meta: { ...META, duration: 9000 } },
        { meta: META },
      ];
      let inspections = 0;
      const runner = vi.fn(async (command: string, args: string[]) => {
        if (args.includes('--dump-single-json')) {
          const opts = sequence[Math.min(inspections++, sequence.length - 1)];
          return fakeRunner([], opts)(command, args);
        }
        return base(command, args);
      });
      const adapter = ytdlp.createYtdlp({ binary: 'C:/outils/yt-dlp.exe', runProcess: runner, ffmpegStatus: FF_OK });
      await expect(adapter.download({ url: 'https://exemple.test/video', kind: 'video' }, { root })).rejects.toThrow('yt-dlp a échoué');
      await expect(adapter.download({ url: 'https://exemple.test/video', kind: 'video' }, { root })).rejects.toThrow('trop longue');
      const result = await adapter.download({ url: 'https://exemple.test/video', kind: 'video' }, { root });
      expect(result).toMatchObject({ ok: true, kind: 'video' });
      expect(existsSync(result.path)).toBe(true);
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });

  it('exige ffmpeg pour l’audio, applique le format et télécharge une playlist sélectionnée', async () => {
    const root = mkdtempSync(join(tmpdir(), 'nexus-ytdlp-audio-'));
    try {
      const noFf = ytdlp.createYtdlp({ binary: 'C:/outils/yt-dlp.exe', runProcess: fakeRunner([]), ffmpegStatus: FF_KO });
      await expect(noFf.download({ url: 'https://exemple.test/video', kind: 'audio' }, { root })).rejects.toThrow('ffmpeg');
      expect(noFf.status()).toMatchObject({ degraded: true, mode: 'degrade' });

      const calls: any[] = [];
      const adapter = ytdlp.createYtdlp({ binary: 'C:/outils/yt-dlp.exe', runProcess: fakeRunner(calls), ffmpegStatus: FF_OK });
      const audio = await adapter.download({ url: 'https://exemple.test/video', kind: 'audio', audioFormat: 'mp3' }, { root });
      expect(audio.relativePath).toMatch(/^Medias\/.+\.m4a$/);
      expect(calls[1]).toEqual(expect.arrayContaining(['-x', '--audio-format', 'mp3', '--no-playlist']));

      const playlist = await adapter.download({ url: 'https://exemple.test/playlist', kind: 'video', quality: '480p', items: [2, 4] }, { root });
      expect(playlist.ok).toBe(true);
      const playlistArgs = calls[calls.length - 1];
      expect(playlistArgs).toEqual(expect.arrayContaining(['--playlist-items', '2,4']));
      expect(playlistArgs).not.toContain('--no-playlist');
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });

  it('récupère les sous-titres manuels ou automatiques, la miniature optionnelle et la note Markdown', async () => {
    const root = mkdtempSync(join(tmpdir(), 'nexus-ytdlp-subs-'));
    try {
      const calls: any[] = [];
      const notes: any[] = [];
      const adapter = ytdlp.createYtdlp({
        binary: 'C:/outils/yt-dlp.exe',
        runProcess: fakeRunner(calls),
        ffmpegStatus: FF_KO,
        onSubtitleNote: async (note: any) => { notes.push(note); return { written: true, path: 'note.md' }; },
      });
      const manual = await adapter.downloadSubtitles({ url: 'https://exemple.test/video', lang: 'fr', auto: false, includeThumbnail: true }, { root });
      expect(manual).toMatchObject({ ok: true, language: 'fr', auto: false, typeLabel: 'manuels', truncated: false });
      expect(manual.relativePath).toMatch(/^Medias\/.+\.md$/);
      expect(manual.thumbnail).toMatchObject({ relativePath: expect.stringMatching(/^Medias\/.+\.jpg$/), format: 'jpg' });
      const markdown = readFileSync(manual.path, 'utf8');
      expect(markdown).toContain('https://exemple.test/video');
      expect(markdown).toContain('Langue : fr (manuels)');
      expect(markdown).toContain('![Miniature](');
      expect(markdown).toContain('Bonjour & bienvenue');
      expect(notes[0].content).toContain('Langue : fr (manuels)');
      const subArgs = calls[1];
      expect(subArgs).toEqual(expect.arrayContaining(['--skip-download', '--write-subs', '--sub-langs', 'fr', '--write-thumbnail']));
      expect(subArgs).not.toContain('--write-auto-subs');

      const auto = await adapter.downloadSubtitles({ url: 'https://exemple.test/video', lang: 'en', auto: true }, { root });
      expect(auto).toMatchObject({ auto: true, typeLabel: 'automatiques', thumbnail: null });
      expect(calls[calls.length - 1]).toEqual(expect.arrayContaining(['--write-auto-subs', '--sub-langs', 'en']));
      await expect(adapter.downloadSubtitles({ url: 'https://exemple.test/video', lang: 'de' }, { root })).rejects.toThrow('indisponibles');
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });

  it('résout le binaire, la version et la mise à jour SHA-256 vérifiée', async () => {
    const root = mkdtempSync(join(tmpdir(), 'nexus-ytdlp-bin-'));
    try {
      const exe = join(root, 'yt-dlp.exe');
      writeFileSync(exe, '');
      expect(ytdlp.resolveYtdlpBinary({ NEXUS_YTDLP_BIN: exe }, 'win32')).toBe(exe);
      expect(ytdlp.resolveYtdlpBinary({ NEXUS_YTDLP_BIN: join(root, 'absent.exe') }, 'win32')).toBe('');
      const sums = `${'a'.repeat(64)}  yt-dlp.exe\n${'b'.repeat(64)}  yt-dlp.tar.gz\n`;
      expect(ytdlpInstall.parseYtdlpSum(sums)).toBe('a'.repeat(64));
      expect(() => ytdlpInstall.parseYtdlpSum('rien')).toThrow('introuvable');
      const script = ytdlpInstall.buildYtdlpScript('a'.repeat(64));
      expect(script).toContain("Get-FileHash -Algorithm SHA256");
      expect(script).toContain("[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12");
      expect(script).not.toContain("& ([Net.ServicePointManager]");
      expect(script).toContain("NEXUS_YTDLP_BIN");
      expect(script).toContain('https://github.com/yt-dlp/yt-dlp/releases/latest/download/yt-dlp.exe');
      expect(() => ytdlpInstall.buildYtdlpScript('bad')).toThrow('invalide');

      const state = { installed: false };
      const downloads: string[] = [];
      const installer = toolInstall.createToolInstaller({
        platform: 'win32',
        env: {},
        dataDir: root,
        hasWinget: false,
        hasRust: false,
        detect: (tool: any) => ({ installed: tool.id === 'yt-dlp' && state.installed, detail: tool.id === 'yt-dlp' ? 'C:/outils/yt-dlp.exe' : '', version: '2026.12.12' }),
        downloadText: vi.fn(async (url: string) => {
          downloads.push(url);
          if (url.endsWith('SHA2-256SUMS')) return sums;
          return '# script';
        }),
        runProcess: vi.fn(async (_command: string, _args: string[], options: any) => {
          expect(options.label).toBe('yt-dlp');
          return { code: 0, stdout: 'ok', stderr: '', timedOut: false, error: '' };
        }),
      });
      const status = installer.status();
      const item = status.items.find((row: any) => row.id === 'yt-dlp');
      expect(item).toMatchObject({ optional: true, method: 'ytdlp', version: '2026.12.12' });
      await expect(installer.install('yt-dlp')).resolves.toMatchObject({ ok: true });
      const updated = await installer.update('yt-dlp');
      expect(updated).toMatchObject({ id: 'yt-dlp', ok: true });
      expect(downloads.filter((url) => url.endsWith('SHA2-256SUMS'))).toHaveLength(2);
      await expect(installer.update('hex')).rejects.toThrow('yt-dlp');
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });
});

describe('service yt-dlp, audit et cerveau Obsidian', () => {
  it('journalise chaque opération avec tool ytdlp, ok true ou false, et écrit la note source', async () => {
    const root = mkdtempSync(join(tmpdir(), 'nexus-ytdlp-service-'));
    const vault = join(root, 'cerveau');
    const dataDir = join(root, 'data');
    mkdirSync(vault, { recursive: true });
    mkdirSync(dataDir, { recursive: true });
    const echoCrypto = { encrypt: async (value: string) => value, decrypt: async (value: string) => value };
    await artifacts.init({ dir: dataDir, encrypt: echoCrypto.encrypt, decrypt: echoCrypto.decrypt });
    try {
      const calls: any[] = [];
      const settings = { allowedRoot: root, obsidianEnabled: true, obsidianVault: vault, brainLimitMb: 500 };
      const service = serviceModule.createYtdlpService({
        dataDir,
        store: { getSettings: () => settings },
        binary: 'C:/outils/yt-dlp.exe',
        runProcess: fakeRunner(calls),
        ffmpegStatus: FF_OK,
      });
      expect(service.status()).toMatchObject({ installed: true, destination: join(root, 'Medias'), maxPlaylistSelect: 5 });
      const video = await service.download({ url: 'https://exemple.test/video', kind: 'video', quality: '720p' });
      expect(video.ok).toBe(true);
      const subs = await service.subtitles({ url: 'https://exemple.test/video', lang: 'fr', auto: false, includeThumbnail: false });
      expect(subs.brain.written).toBe(true);
      const note = readFileSync(subs.brain.path, 'utf8');
      expect(note).toContain('Titre: exemple?');
      expect(note).toContain('https://exemple.test/video');
      expect(note).toContain('Langue : fr (manuels)');
      expect(note).toContain('Bonjour & bienvenue');
      await expect(service.inspect({ url: 'http://127.0.0.1/video' })).rejects.toThrow();
      const events = audit.listEvents(dataDir, 50);
      const okDownload = events.find((row: any) => row.type === 'ytdlp_download' && row.ok === true);
      expect(okDownload).toMatchObject({ tool: 'ytdlp', action: 'video', kind: 'video' });
      const okSubs = events.find((row: any) => row.type === 'ytdlp_subtitles' && row.ok === true);
      expect(okSubs).toMatchObject({ tool: 'ytdlp', action: 'subtitles', lang: 'fr', auto: false });
      const failed = events.find((row: any) => row.type === 'ytdlp_inspect' && row.ok === false);
      expect(failed).toMatchObject({ tool: 'ytdlp', action: 'inspect', subject: 'url-invalide' });
      expect(failed.error.length).toBeGreaterThan(0);
    } finally {
      artifacts.reset();
      rmSync(root, { recursive: true, force: true });
    }
  });
});

describe('pack Markdown packs/yt-dlp', () => {
  it('liste six éléments valides avec manifeste vérifié, sans script ni binaire', () => {
    const catalog = pack.list();
    expect(catalog.id).toBe('yt-dlp');
    expect(catalog.manifestStatus.ok).toBe(true);
    expect(catalog.items).toHaveLength(6);
    expect(catalog.items.every((item: any) => item.valid)).toBe(true);
    expect(catalog.items.filter((item: any) => item.kind === 'skill')).toHaveLength(4);
    expect(catalog.items.filter((item: any) => item.kind === 'command')).toHaveLength(2);
    const root = pack.packRoot();
    const files = readdirSync(root, { recursive: true }).map(String);
    expect(files.some((name: string) => /\.(?:ps1|bat|cmd|js|cjs|mjs|py|exe|sh)$/i.test(name))).toBe(false);
    expect(packManifest.verifyManifest(root, packManifest.readManifest(root)).ok).toBe(true);
  });

  it('importe manuellement, ne réécrit pas les entrées existantes et épingle les empreintes', async () => {
    const dataDir = mkdtempSync(join(tmpdir(), 'nexus-ytdlp-pack-'));
    const echoCrypto = { encrypt: async (value: string) => value, decrypt: async (value: string) => value };
    await artifacts.init({ dir: dataDir, encrypt: echoCrypto.encrypt, decrypt: echoCrypto.decrypt });
    try {
      const result = pack.importItems(dataDir, {});
      expect(result.imported).toHaveLength(6);
      expect(result.errors).toHaveLength(0);
      const pins = packManifest.listPins(dataDir);
      expect(pins).toHaveLength(6);
      expect(pins.every((row: any) => row.pack === 'yt-dlp')).toBe(true);
      const again = pack.importItems(dataDir, {});
      expect(again.imported).toHaveLength(0);
      expect(again.skipped.every((row: any) => row.reason === 'already_imported')).toBe(true);
      const events = audit.listEvents(dataDir, 20);
      expect(events.some((row: any) => row.type === 'ytdlp_pack_import')).toBe(true);
    } finally {
      artifacts.reset();
      rmSync(dataDir, { recursive: true, force: true });
    }
  });
});
