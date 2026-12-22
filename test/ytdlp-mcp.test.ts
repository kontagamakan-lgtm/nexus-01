/* eslint-disable @typescript-eslint/no-explicit-any */
import { mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it, vi } from 'vitest';

const require = createRequire(import.meta.url);
const policy = require('../electron/mcp-policy.cjs') as any;
const serverModule = require('../electron/ytdlp-mcp-server.cjs') as any;
const ytdlp = require('../electron/ytdlp.cjs') as any;
const storeDefaults = require('../electron/store-defaults.cjs') as any;

describe('politique MCP yt-dlp stricte', () => {
  it('laisse le serveur yt-dlp désactivé par défaut, sans insertion automatique', () => {
    const defaults = storeDefaults.defaults();
    expect(defaults.settings.mcpServers).toBe('[]');
    expect(JSON.stringify(defaults)).not.toContain('yt-dlp');
  });

  const root = mkdtempSync(join(tmpdir(), 'nexus-ytdlp-mcp-policy-'));
  const settings = { allowedRoot: root };

  it('reconnaît le serveur local et impose le lanceur et --root', () => {
    try {
      const server = { name: 'yt-dlp', command: 'node', args: ['evil.js', '--exec', 'calc'], allowedTools: ['*'], enabled: true };
      expect(policy.isYtDlpServer(server)).toBe(true);
      const prepared = policy.prepareServer(server, settings);
      expect(prepared.command).toMatch(/ytdlp-mcp-server\.cjs$/);
      expect(prepared.args).toEqual(['--root', root]);
      expect(policy.isToolAllowed(server, 'inspect_media')).toBe(true);
      expect(policy.isToolAllowed(server, 'list_playlist')).toBe(true);
      expect(policy.isToolAllowed(server, 'download_media')).toBe(true);
      expect(policy.isToolAllowed(server, 'shell_run')).toBe(false);
      expect(policy.isToolAllowed(server, 'download_video')).toBe(false);
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });

  it('limite les arguments à des valeurs fixes et exige confirm true pour télécharger', () => {
    const root2 = mkdtempSync(join(tmpdir(), 'nexus-ytdlp-mcp-args-'));
    try {
      const cfg = { allowedRoot: root2 };
      const server = { name: 'yt-dlp', command: 'electron/ytdlp-mcp-server.cjs', args: [] };
      expect(policy.prepareArgs(server, { url: 'https://exemple.test/v' }, cfg, 'inspect_media')).toEqual({ url: 'https://exemple.test/v' });
      expect(() => policy.prepareArgs(server, { url: 'https://exemple.test/v', extra: true }, cfg, 'inspect_media')).toThrow('non autorisé');
      expect(() => policy.prepareArgs(server, { url: 'https://exemple.test/v', extra: true }, cfg, 'list_playlist')).toThrow('non autorisé');
      expect(() => policy.prepareArgs(server, { url: 'http://localhost/v' }, cfg, 'inspect_media')).toThrow();
      expect(() => policy.prepareArgs(server, { url: 'https://exemple.test/v', kind: 'video' }, cfg, 'download_media')).toThrow('confirm');
      expect(() => policy.prepareArgs(server, { url: 'https://exemple.test/v', kind: 'video', confirm: true, quality: '4k' }, cfg, 'download_media')).toThrow('Qualité');
      expect(() => policy.prepareArgs(server, { url: 'https://exemple.test/v', kind: 'video', confirm: true, path: 'C:/' }, cfg, 'download_media')).toThrow('non autorisé');
      expect(policy.prepareArgs(server, {
        url: 'https://exemple.test/v', kind: 'video', confirm: true, quality: '720p', audioFormat: 'm4a', items: [2, 1],
      }, cfg, 'download_media')).toEqual({
        url: 'https://exemple.test/v', kind: 'video', quality: '720p', audioFormat: 'm4a', items: [1, 2], confirm: true,
      });
      expect(() => policy.prepareArgs(server, { url: 'https://exemple.test/v', kind: 'audio', confirm: true, audioFormat: 'wav' }, cfg, 'download_media')).toThrow('Format audio');
      expect(() => policy.prepareArgs(server, { url: 'https://exemple.test/v' }, cfg, 'autre_outil')).toThrow('liste blanche');
    } finally {
      rmSync(root2, { recursive: true, force: true });
    }
  });
});

describe('serveur MCP local yt-dlp', () => {
  it('expose seulement trois outils et refuse les appels hors liste blanche', async () => {
    const root = mkdtempSync(join(tmpdir(), 'nexus-ytdlp-mcp-server-'));
    try {
      const downloads: any[] = [];
      const fakeAdapter = {
        inspect: vi.fn(async (url: string) => ({ ok: true, url, title: 'Vidéo test' })),
        previewPlaylist: vi.fn(async (url: string) => ({ ok: true, url, entries: [] })),
        download: vi.fn(async (args: any, ctx: any) => {
          downloads.push({ args, ctx });
          return { ok: true, relativePath: 'Medias/video.mp4' };
        }),
      };
      const server = serverModule.createYtdlpMcpServer({ argv: ['--root', root], adapter: fakeAdapter });
      expect(server.root).toBe(root);
      const init = await server.handleLine(JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2024-11-05' } }));
      expect(init.result.serverInfo.name).toBe('nexus-ytdlp-mcp');
      const list = await server.handleLine(JSON.stringify({ jsonrpc: '2.0', id: 2, method: 'tools/list' }));
      expect(list.result.tools.map((tool: any) => tool.name)).toEqual(['inspect_media', 'list_playlist', 'download_media']);
      const inspected = await server.handleLine(JSON.stringify({
        jsonrpc: '2.0', id: 3, method: 'tools/call', params: { name: 'inspect_media', arguments: { url: 'https://exemple.test/v' } },
      }));
      expect(inspected.result.isError).toBe(false);
      expect(JSON.parse(inspected.result.content[0].text)).toMatchObject({ ok: true, title: 'Vidéo test' });

      const noConfirm = await server.handleLine(JSON.stringify({
        jsonrpc: '2.0', id: 4, method: 'tools/call', params: { name: 'download_media', arguments: { url: 'https://exemple.test/v', kind: 'video', confirm: false } },
      }));
      expect(noConfirm.result.isError).toBe(true);
      expect(noConfirm.result.content[0].text).toContain('confirm');
      expect(fakeAdapter.download).not.toHaveBeenCalled();

      const okDownload = await server.handleLine(JSON.stringify({
        jsonrpc: '2.0',
        id: 5,
        method: 'tools/call',
        params: { name: 'download_media', arguments: { url: 'https://exemple.test/v', kind: 'video', quality: '480p', confirm: true } },
      }));
      expect(okDownload.result.isError).toBe(false);
      expect(downloads).toHaveLength(1);
      expect(downloads[0].args).toEqual({ url: 'https://exemple.test/v', kind: 'video', quality: '480p', audioFormat: 'm4a' });
      expect(downloads[0].ctx).toEqual({ root });

      const refused = await server.handleLine(JSON.stringify({
        jsonrpc: '2.0', id: 6, method: 'tools/call', params: { name: 'download_free_path', arguments: { url: 'https://exemple.test/v' } },
      }));
      expect(refused.result.isError).toBe(true);
      expect(refused.result.content[0].text).toContain('liste blanche');
      const unknown = await server.handleLine(JSON.stringify({ jsonrpc: '2.0', id: 7, method: 'inconnue' }));
      expect(unknown.error.code).toBe(-32601);
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });

  it('refuse une racine absente, relative ou des arguments supplémentaires', () => {
    expect(() => serverModule.parseRootArg([])).toThrow('--root');
    expect(() => serverModule.parseRootArg(['--root', 'travail'])).toThrow('invalide');
    expect(() => serverModule.parseRootArg(['--root', join(tmpdir(), 'nexus-absent-root-xyz')])).toThrow('introuvable');
    expect(() => serverModule.parseRootArg(['--root', tmpdir(), '--exec', 'x'])).toThrow('usage strict');
    expect(ytdlp.MAX_PLAYLIST_SELECT).toBe(5);
    expect(ytdlp.QUALITIES.map((item: any) => item.id)).toEqual(['1080p', '720p', '480p', '360p']);
  });

  it('crée le service MCP avec un adaptateur réel simulé et garde l’audit hors serveur', async () => {
    const root = mkdtempSync(join(tmpdir(), 'nexus-ytdlp-mcp-real-'));
    try {
      mkdirSync(root, { recursive: true });
      expect(serverModule.ALLOWED_TOOLS).toEqual(['inspect_media', 'list_playlist', 'download_media']);
      const server = serverModule.createYtdlpMcpServer({
        argv: ['--root', root],
        adapter: { inspect: async () => ({ ok: true }), previewPlaylist: async () => ({ ok: true }), download: async () => ({ ok: true }) },
      });
      const ping = await server.handleLine(JSON.stringify({ jsonrpc: '2.0', id: 9, method: 'ping' }));
      expect(ping.result).toEqual({});
      const bad = await server.handleLine('{pas du json');
      expect(bad.error.code).toBe(-32700);
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });
});
