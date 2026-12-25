/* eslint-disable @typescript-eslint/no-explicit-any */
import { afterEach, describe, expect, it } from 'vitest';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { createHex } = require('../electron/hex.cjs') as any;
const { createMcp } = require('../electron/mcp.cjs') as any;
const policy = require('../electron/mcp-policy.cjs') as any;

const ALLOWED_TOOLS = [
  'list_meetings',
  'search_transcripts',
  'get_transcript',
  'get_meeting_notes',
  'get_chapters',
];
const FORBIDDEN_TOOLS = [
  'delete_meeting',
  'get_settings',
  'update_settings',
  'start_meeting',
  'stop_recording',
  'export_transcript',
  'search_transcripts_extra',
  'list_meetings_all',
  'outil_hors_liste',
];
const STATUS_LABELS: Record<string, string> = {
  ready: 'Hex prêt',
  stopped: 'Hex installé, application arrêtée',
  model_missing: 'Modèle Hex manquant',
};

const clients: any[] = [];
const tempDirs: string[] = [];

function tempDir(prefix = 'nexus-hex-real-'): string {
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

/** Cherche la vraie commande Hex, sans jamais utiliser de faux binaire. */
function locateHexBinary(): { bin: string; reason: string } {
  const raw = String(process.env.NEXUS_HEX || '').trim().replace(/^["']|["']$/g, '');
  if (raw) {
    const candidate = path.isAbsolute(raw) ? raw : path.resolve(raw);
    if (isFile(candidate)) return { bin: candidate, reason: '' };
    return { bin: '', reason: `NEXUS_HEX ne pointe pas vers un fichier Hex valide (${raw})` };
  }

  if (process.platform === 'win32' && process.env.APPDATA) {
    for (const rel of [
      ['hex', 'bin', 'hex.com'],
      ['hex', 'bin', 'hex.exe'],
    ]) {
      const known = path.join(process.env.APPDATA, ...rel);
      if (isFile(known)) return { bin: known, reason: '' };
    }
  }

  const locator = process.platform === 'win32' ? 'where' : 'which';
  try {
    const result = spawnSync(locator, ['hex'], { encoding: 'utf8', timeout: 5000, windowsHide: true });
    if (result.status === 0) {
      const found = String(result.stdout || '')
        .split(/\r?\n/)
        .map((line) => line.trim())
        .find((line) => line && isFile(line));
      if (found) return { bin: found, reason: '' };
    }
  } catch {
    // Recherche silencieuse dans PATH.
  }

  return { bin: '', reason: 'commande hex introuvable dans PATH et NEXUS_HEX non défini' };
}

const { bin: realBin, reason: locateReason } = locateHexBinary();

if (!realBin) {
  console.warn(
    `[Hex réel] Test d’intégration ignoré : ${locateReason}. ` +
      'Aucun faux binaire n’est utilisé. Installez Hex séparément, ajoutez hex au PATH ou définissez NEXUS_HEX ' +
      'avec le chemin complet de hex.exe, puis relancez npm run test:integration:hex. NEXUS-01 n’installe jamais Hex.',
  );
} else {
  console.info(`[Hex réel] Binaire détecté : ${realBin}`);
}

const describeReal = realBin ? describe : describe.skip;

function realSettings(root: string, extra: Record<string, any> = {}): any {
  return {
    allowedRoot: root,
    mcpServers: JSON.stringify([
      { name: 'hex', command: realBin, args: ['mcp'], enabled: true, ...extra },
    ]),
  };
}

function realHex(root: string): any {
  return createHex({
    dataDir: tempDir('nexus-hex-real-data-'),
    getSettings: () => ({ allowedRoot: root, mcpServers: '[]' }),
    binary: realBin,
  });
}

async function listMeetingsOrFail(hex: any): Promise<any> {
  try {
    return await hex.listMeetings();
  } catch (err: any) {
    throw new Error(
      `hex est détecté, mais la liste réelle des réunions a échoué : ${String(err?.message || err).slice(0, 400)}. ` +
        'Vérifiez que Hex est à jour et que sa CLI répond, puis relancez npm run test:integration:hex.',
    );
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

describeReal('Hex réel : intégration optionnelle', () => {
  it('vérifie le statut réel de Hex en lecture seule', async () => {
    const status = await realHex(tempDir()).status();
    expect(status.installed, 'Hex devrait être détecté par le backend réel.').toBe(true);
    expect(status.binary).toBe(realBin);
    expect(status.readOnly).toBe(true);
    expect(status.meetingControl).toBe(false);
    expect(
      status.state,
      `Statut Hex inattendu : ${String(status.message || status.state || 'sans message')}`,
    ).not.toBe('error');
    expect(['ready', 'stopped', 'model_missing']).toContain(status.state);
    expect(typeof status.version).toBe('string');
    expect(status.version.length).toBeGreaterThan(0);
    expect(status.label).toBe(STATUS_LABELS[status.state]);
    expect(status.running).toBe(status.state !== 'stopped');
    expect(status.ready).toBe(status.state === 'ready');
    if (status.state === 'ready') expect(status.model).toBeTruthy();
  }, 30_000);

  it('liste les réunions réelles avec hex meetings list --json', async () => {
    const listed = await listMeetingsOrFail(realHex(tempDir()));
    expect(Number.isFinite(listed.version)).toBe(true);
    expect(Array.isArray(listed.meetings)).toBe(true);
    expect(listed.total).toBeGreaterThanOrEqual(listed.meetings.length);
    expect(listed.skipped).toBeGreaterThanOrEqual(0);
    expect(typeof listed.truncated).toBe('boolean');
    for (const meeting of listed.meetings) {
      expect(typeof meeting.id).toBe('string');
      expect(meeting.id.length).toBeGreaterThan(0);
      expect(typeof meeting.title).toBe('string');
      expect(Number.isFinite(meeting.timestampMs)).toBe(true);
      expect(meeting.timestampMs).toBeGreaterThanOrEqual(0);
      expect(Number.isFinite(meeting.durationMs)).toBe(true);
      expect(meeting.durationMs).toBeGreaterThanOrEqual(0);
      expect(typeof meeting.application).toBe('string');
      expect(typeof meeting.status).toBe('string');
      expect(typeof meeting.inProgress).toBe('boolean');
      expect(typeof meeting.transcriptSource).toBe('string');
      expect(Array.isArray(meeting.warnings)).toBe(true);
      expect(meeting.warnings.every((warning: any) => typeof warning === 'string')).toBe(true);
    }
  }, 60_000);

  it('exporte un sous-titre SRT réel dans <dossier autorisé>/Hex/Sous-titres', async (ctx) => {
    const root = tempDir();
    const hex = realHex(root);
    const listed = await listMeetingsOrFail(hex);
    if (!listed.meetings.length) {
      ctx.skip(
        'Aucune réunion Hex disponible pour vérifier l’export SRT réel. ' +
          'Créez ou importez une réunion dans Hex, puis relancez npm run test:integration:hex.',
      );
    }

    const meeting =
      listed.meetings.find((row: any) => row.transcriptSource && !row.inProgress) ||
      listed.meetings.find((row: any) => !row.inProgress) ||
      listed.meetings[0];
    let srt: any;
    try {
      srt = await hex.exportSubtitles({ id: meeting.id, format: 'srt' });
    } catch (err: any) {
      throw new Error(
        `hex est détecté, mais l’export SRT réel de la réunion ${meeting.id} a échoué : ` +
          `${String(err?.message || err).slice(0, 400)}. Vérifiez que Hex est à jour, que la réunion choisie contient des sous-titres ` +
          'et que l’application répond, puis relancez npm run test:integration:hex.',
      );
    }

    expect(srt.ok).toBe(true);
    expect(srt.id).toBe(meeting.id);
    expect(srt.format).toBe('srt');
    expect(srt.relativePath).toMatch(/^Hex\/Sous-titres\/sous-titres-.+-[a-f0-9]{12}\.srt$/);
    expect(path.dirname(srt.path)).toBe(path.join(root, 'Hex', 'Sous-titres'));

    const stat = fs.statSync(srt.path);
    expect(stat.isFile()).toBe(true);
    const text = fs.readFileSync(srt.path, 'utf8');
    const normalized = text.replace(/\r\n/g, '\n').trim();
    expect(normalized.length).toBeGreaterThan(0);
    expect(normalized).toMatch(/-->\s*\d{2}:\d{2}:\d{2}/);
    expect(srt.chars).toBe(normalized.length);
    expect(srt.bytes).toBe(Buffer.byteLength(normalized, 'utf8'));
    expect(text.endsWith('\n')).toBe(true);
    expect(stat.size).toBe(Buffer.byteLength(text, 'utf8'));
  }, 90_000);

  it('refuse les outils MCP Hex hors liste blanche, même avec allowedTools ["*"]', async () => {
    const settings = realSettings(tempDir());
    const server = JSON.parse(settings.mcpServers)[0];
    expect(policy.isHexServer(server)).toBe(true);
    for (const tool of ALLOWED_TOOLS) expect(policy.isToolAllowed(server, tool)).toBe(true);
    for (const tool of FORBIDDEN_TOOLS) expect(policy.isToolAllowed(server, tool)).toBe(false);

    const refusal = /Outil Hex refusé : la liste blanche lecture seule autorise seulement/;
    const mcp = makeClient();
    for (const tool of FORBIDDEN_TOOLS) {
      await expect(mcp.callTool(settings, { server: 'hex', tool, arguments: {} })).rejects.toThrow(refusal);
    }

    const wildcard = realSettings(tempDir(), { allowedTools: ['*'] });
    for (const tool of ['delete_meeting', 'get_settings', 'start_meeting', 'stop_recording', 'outil_hors_liste']) {
      await expect(mcp.callTool(wildcard, { server: 'hex', tool, arguments: {} })).rejects.toThrow(refusal);
    }
  }, 30_000);
});
