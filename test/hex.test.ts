/* eslint-disable @typescript-eslint/no-explicit-any */
import { afterEach, describe, expect, it, vi } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const hexModule = require('../electron/hex.cjs') as any;
const policy = require('../electron/mcp-policy.cjs') as any;
const mcpModule = require('../electron/mcp.cjs') as any;
const validate = require('../electron/validate.cjs') as any;
const evolution = require('../electron/evolution.cjs') as any;
const defaults = require('../electron/store-defaults.cjs') as any;

const tempDirs: string[] = [];

function tempDir(prefix = 'nexus-hex-'): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
  tempDirs.push(dir);
  return dir;
}

function setup(overrides: Record<string, any> = {}) {
  const dataDir = overrideDataDir(overrides);
  const root = overrides.root || tempDir('nexus-hex-root-');
  const events: any[] = [];
  const run = vi.fn(overrides.run || (async () => ({ code: 0, stdout: '', stderr: '' })));
  const audit = { logEvent: vi.fn((_dir: string, type: string, payload: any) => events.push({ type, payload })) };
  const docIndex = { build: vi.fn(() => ({ root, files: 1, chunks: 2, skipped: 0, updatedAt: '2026-12-19T10:00:00.000Z' })) };
  const memory = { rememberKnowledge: vi.fn(async () => ({ written: true, path: 'C:/cerveau/note.md' })) };
  const ocr = overrides.ocr || {
    status: () => ({ available: true, command: 'tesseract', languages: ['fra'], hint: '' }),
    image: vi.fn(async (file: string) => ({ path: file, text: `OCR ${path.basename(file)}`, chars: 10, truncated: false })),
  };
  const settings: any = {
    allowedRoot: root,
    obsidianEnabled: true,
    obsidianVault: 'C:/cerveau',
    hexGlossary: overrides.hexGlossary ?? 'NEXUS-01 | nexus zéro un, nexus zero 1\nMarc Dupont\nmarc dupont',
  };
  const hex = hexModule.createHex({
    dataDir,
    getSettings: () => settings,
    binary: overrides.binary === undefined ? 'hex' : overrides.binary,
    run,
    audit,
    docIndex,
    memory,
    ocr,
    appVersion: '1.1.0',
    platform: 'win32',
  });
  return { hex, root, dataDir, run, audit, docIndex, memory, ocr, settings, events };
}

function overrideDataDir(overrides: Record<string, any>) {
  return overrides.dataDir || tempDir('nexus-hex-data-');
}

afterEach(() => {
  for (const dir of tempDirs.splice(0)) {
    try {
      fs.rmSync(dir, { recursive: true, force: true });
    } catch {
      // Dossier temporaire déjà supprimé.
    }
  }
});

describe('Politique MCP Hex lecture seule', () => {
  it('applique une liste blanche stricte de cinq outils, même avec allowedTools', () => {
    const hexServer = { name: 'hex', command: 'hex', args: ['mcp'], enabled: true, allowedTools: ['*'] };
    expect(policy.isHexServer(hexServer)).toBe(true);
    expect(policy.isHexServer({ name: 'perso', command: 'C:/Program Files/Hex/hex.com', args: ['mcp'] })).toBe(true);
    expect(policy.isHexServer({ name: 'autre', command: 'node', args: ['serveur.js'] })).toBe(false);
    const allowed = ['list_meetings', 'search_transcripts', 'get_transcript', 'get_meeting_notes', 'get_chapters'];
    for (const tool of allowed) expect(policy.isToolAllowed(hexServer, tool)).toBe(true);
    for (const tool of ['search_transcripts_extra', 'get_settings', 'delete_meeting', 'start_meeting', 'stop_recording', 'list_meetings_x', '*', '']) {
      expect(policy.isToolAllowed(hexServer, tool)).toBe(false);
    }
    const snow = { name: 'snow-shot', command: 'snow-shot-mcp.exe', args: [] };
    expect(policy.isToolAllowed(snow, 'snow_shot_mcp_status')).toBe(true);
    expect(policy.isToolAllowed(snow, 'snow_shot_app_action')).toBe(false);
  });

  it('refuse un outil Hex hors liste blanche dans le client MCP avec une erreur claire', async () => {
    const client = mcpModule.createMcp({ env: { ...process.env } });
    const settings = {
      mcpServers: JSON.stringify([{ name: 'hex', command: 'hex', args: ['mcp'], enabled: true, allowedTools: ['*'] }]),
    };
    await expect(client.callTool(settings, { server: 'hex', tool: 'delete_meeting', arguments: {} }))
      .rejects.toThrow(/liste blanche lecture seule autorise seulement/);
    client.close();
  });
});

describe('Détection, statut et diagnostic Hex', () => {
  it('détecte Hex absent sans lancer de commande et refuse les actions CLI', async () => {
    const { hex, run } = setup({ binary: '', run: vi.fn() });
    const status = await hex.status();
    expect(status).toMatchObject({ installed: false, ready: false, state: 'absent', label: 'Hex absent', readOnly: true, meetingControl: false });
    expect(status.message).toContain('NEXUS_HEX');
    expect(run).not.toHaveBeenCalled();
    await expect(hex.listMeetings()).rejects.toMatchObject({ code: 'HEX_UNAVAILABLE' });
    await expect(hex.dictationStart()).rejects.toMatchObject({
      code: 'HEX_UNAVAILABLE',
      message: expect.stringContaining('NEXUS_HEX'),
    });
  });

  it('affiche Hex prêt, modèle manquant puis application arrêtée', async () => {
    let mode = 'ready';
    const { hex, run } = setup({
      run: async (args: string[]) => {
        if (args[0] === '--version') return { code: 0, stdout: 'hex 1.2.0\n', stderr: '' };
        if (args[0] === 'status' && args[1] === '--json') {
          if (mode === 'stopped') return { code: 3, stdout: '', stderr: 'Hex n’est pas lancé' };
          return {
            code: 0,
            stdout: JSON.stringify({
              app_version: '1.2.0',
              model: { id: 'small', name: mode === 'ready' ? 'Hex Small' : '', installed: mode === 'ready' },
              meeting: { state: 'idle', id: '', title: '', elapsed_seconds: 0 },
              permissions: { microphone: true },
            }),
            stderr: '',
          };
        }
        return { code: 1, stdout: '', stderr: 'inattendu' };
      },
    });
    const ready = await hex.status();
    expect(ready).toMatchObject({ installed: true, ready: true, state: 'ready', label: 'Hex prêt', version: 'hex 1.2.0', readOnly: true, meetingControl: false });
    expect(ready.model).toEqual({ id: 'small', name: 'Hex Small', installed: true });
    expect(readonlyStatus(ready)).toBe(true);
    const diagnostic = await hex.diagnostic();
    expect(diagnostic.text).toContain('Diagnostic Hex (lecture seule)');
    expect(diagnostic.text).toContain('Hex prêt');
    mode = 'missing';
    const missing = await hex.status();
    expect(missing).toMatchObject({ installed: true, ready: false, state: 'model_missing', label: 'Modèle Hex manquant' });
    mode = 'stopped';
    const stopped = await hex.status();
    expect(stopped).toMatchObject({ installed: true, ready: false, state: 'stopped', label: 'Hex installé, application arrêtée' });
    expect((run.mock.calls as any[][]).every((call) => call[0][0] === '--version' || call[0][0] === 'status')).toBe(true);
  });
});

function readonlyStatus(status: any) {
  return status.readOnly === true && status.meetingControl === false;
}

describe('Réunions Hex, sous-titres et transcription', () => {
  const showPayload = {
    version: 1,
    meeting: { id: 'm-1', title: 'Réunion équipe', timestamp_ms: 1766000000000, duration_ms: 600000, application: 'Hex', status: 'done' },
    notes: { title: 'Compte rendu', summary: 'Décision : livrer mardi.' },
    chapters: [{ number: 1, title: 'Planning', summary: '', start_ms: 60000, end_ms: 120000 }],
    entries: [
      { source: 'microphone', start_ms: 65000, end_ms: 70000, speaker: 'Alice', text: 'Décision validée.' },
      { source: 'system', start_ms: 71000, end_ms: 75000, text: 'Action pour Marc.' },
    ],
  };

  function meetingRun() {
    return async (args: string[]) => {
      if (args[0] === 'meetings' && args[1] === 'list') {
        return {
          code: 0,
          stdout: JSON.stringify({
            version: 1,
            meetings: [{ id: 'm-1', title: 'Réunion équipe', timestamp_ms: 1766000000000, duration_ms: 600000, application: 'Hex', status: 'done', in_progress: false, transcript_source: 'microphone', warnings: ['note'] }],
            skipped: 2,
            truncated: true,
          }),
          stderr: '',
        };
      }
      if (args[0] === 'meetings' && args[1] === 'show' && args.includes('--json')) {
        return { code: 0, stdout: JSON.stringify(showPayload), stderr: '' };
      }
      if (args[0] === 'meetings' && args.includes('--srt')) {
        return { code: 0, stdout: '1\n00:00:00,000 --> 00:00:01,000\nBonjour\n', stderr: '' };
      }
      if (args[0] === 'meetings' && args.includes('--vtt')) {
        return { code: 0, stdout: 'WEBVTT\n\n00:00:00.000 --> 00:00:01.000\nBonjour\n', stderr: '' };
      }
      return { code: 1, stdout: '', stderr: 'inattendu' };
    };
  }

  it('liste les réunions et importe une réunion avec dédoublonnage par identifiant', async () => {
    const { hex, root, run, docIndex, memory, events, dataDir, settings } = setup({ run: meetingRun() });
    const list = await hex.listMeetings();
    expect(run).toHaveBeenCalledWith(['meetings', 'list', '--json'], expect.any(Object));
    expect(list).toMatchObject({ total: 1, skipped: 2, truncated: true });
    expect(list.meetings[0]).toMatchObject({ id: 'm-1', title: 'Réunion équipe', application: 'Hex', transcriptSource: 'microphone', warnings: ['note'] });

    const first = await hex.importMeeting({ id: 'm-1' });
    expect(first).toMatchObject({ imported: true, duplicate: false, id: 'm-1', indexed: true });
    expect(first.relativePath).toMatch(/^Hex\/Reunions\/reunion-m-1-[a-f0-9]+\.md$/);
    const target = path.join(root, ...first.relativePath.split('/'));
    expect(fs.existsSync(target)).toBe(true);
    const content = fs.readFileSync(target, 'utf8');
    expect(content).toContain('Identifiant Hex : m-1');
    expect(content).toContain('Décision : livrer mardi.');
    expect(content).toContain('00:01:00 à 00:02:00');
    expect(content).toContain('[00:01:05 à 00:01:10] micro · Alice : Décision validée.');
    expect(content).toContain('[00:01:11 à 00:01:15] système : Action pour Marc.');
    expect(docIndex.build).toHaveBeenCalledWith(dataDir, settings, 'Hex/Reunions');
    expect(memory.rememberKnowledge).toHaveBeenCalledWith(settings, expect.objectContaining({ tags: ['hex', 'reunion'] }));

    const second = await hex.importMeeting({ id: 'm-1' });
    expect(second).toMatchObject({ imported: false, duplicate: true });
    expect(memory.rememberKnowledge).toHaveBeenCalledTimes(1);
    expect(events.filter((event) => event.type === 'hex_meeting_import').map((event) => event.payload.duplicate)).toEqual([false, true]);
    expect((run.mock.calls as any[][]).some((call) => call[0].join(' ') === 'meetings show m-1 --json')).toBe(true);
    await expect(hex.importMeeting({ id: '../secret' })).rejects.toThrow(/Identifiant de réunion Hex invalide/);
  });

  it('exporte SRT et VTT sur clic humain dans le dossier autorisé', async () => {
    const { hex, root, run, events } = setup({ run: meetingRun() });
    const srt = await hex.exportSubtitles({ id: 'm-1', format: 'srt' });
    expect(srt.relativePath).toMatch(/^Hex\/Sous-titres\/.+-[a-f0-9]+\.srt$/);
    expect(fs.readFileSync(srt.path, 'utf8')).toContain('Bonjour');
    expect(run.mock.calls[0][0]).toEqual(['meetings', 'show', 'm-1', '--srt']);
    const vtt = await hex.exportSubtitles({ id: 'm-1', format: 'vtt' });
    expect(vtt.relativePath.endsWith('.vtt')).toBe(true);
    expect(run.mock.calls[1][0]).toEqual(['meetings', 'show', 'm-1', '--vtt']);
    expect(events.some((event) => event.type === 'hex_subtitles_export' && event.payload.ok)).toBe(true);
    await expect(hex.exportSubtitles({ id: 'm-1', format: 'txt' })).rejects.toThrow(/Format de sous-titres invalide/);
    expect(root).toBeTruthy();
  });

  it('transcrit un fichier du dossier autorisé sans écrire de sortie et gère les erreurs', async () => {
    let transcribeRun: (args: string[]) => Promise<{ code: number; stdout: string; stderr: string }> = async () => ({ code: 0, stdout: JSON.stringify({ transcript: { status: 'transcript', text: 'Bonjour le monde' } }), stderr: '' });
    const ctx = setup({ run: (args: string[]) => transcribeRun(args) });
    fs.writeFileSync(path.join(ctx.root, 'ok.mp3'), 'audio');
    fs.writeFileSync(path.join(ctx.root, 'vide.wav'), 'audio');
    fs.writeFileSync(path.join(ctx.root, 'modele.mp3'), 'audio');
    fs.writeFileSync(path.join(ctx.root, 'note.txt'), 'texte');
    const ok = await ctx.hex.transcribe({ path: 'ok.mp3' });
    expect(ok).toMatchObject({ ok: true, relativePath: 'ok.mp3', text: 'Bonjour le monde', chars: 16, truncated: false });
    expect(ctx.run.mock.calls[0][0]).toEqual(['transcribe', path.join(ctx.root, 'ok.mp3'), '--json']);
    await expect(ctx.hex.transcribe({ path: 'note.txt' })).rejects.toThrow(/Format audio ou vidéo non pris en charge/);
    await expect(ctx.hex.transcribe({ path: '../ok.mp3' })).rejects.toThrow(/dossier autorisé/);

    transcribeRun = async (args: string[]) => {
      if (args[1].endsWith('vide.wav')) return { code: 4, stdout: JSON.stringify({ transcript: { status: 'no-speech' } }), stderr: '' };
      return { code: 1, stdout: JSON.stringify({ transcript: { status: 'model-unavailable' } }), stderr: '' };
    };
    await expect(ctx.hex.transcribe({ path: 'vide.wav' })).rejects.toThrow(/Aucune parole détectée/);
    await expect(ctx.hex.transcribe({ path: 'modele.mp3' })).rejects.toMatchObject({ code: 'HEX_MODEL_MISSING' });
    expect(ctx.events.some((event) => event.type === 'hex_transcribe' && event.payload.ok === false)).toBe(true);
  });

  it('enregistre une transcription ou une dictée comme note indexable', async () => {
    const { hex, root, docIndex, memory, events } = setup();
    const out = await hex.saveTranscript({ name: 'Interview client', text: 'Texte utile', kind: 'transcription' });
    expect(out.relativePath).toMatch(/^Hex\/Transcriptions\/interview-client-.+\.md$/);
    expect(fs.readFileSync(path.join(root, ...out.relativePath.split('/')), 'utf8')).toContain('Texte utile');
    expect(docIndex.build).toHaveBeenCalledWith(expect.any(String), expect.any(Object), 'Hex/Transcriptions');
    expect(memory.rememberKnowledge).toHaveBeenCalledWith(expect.any(Object), expect.objectContaining({ tags: ['hex', 'transcription'] }));
    const dictated = await hex.saveTranscript({ name: '', text: 'Note vocale', kind: 'dictee' });
    expect(dictated.relativePath).toMatch(/^Hex\/Dictees\/dictee-hex-.+\.md$/);
    expect(events.some((event) => event.type === 'hex_transcript_save' && event.payload.ok)).toBe(true);
    await expect(hex.saveTranscript({ name: 'x', text: '', kind: 'transcription' })).rejects.toThrow(/texte à enregistrer est vide/);
  });
});

describe('Dictée et vocabulaire Hex', () => {
  it('utilise seulement dictation start et stop --print, sans jeton', async () => {
    const { hex, run, events } = setup({
      run: async (args: string[]) => {
        if (args[0] === 'dictation' && args[1] === 'start') return { code: 0, stdout: '', stderr: '' };
        if (args[0] === 'dictation' && args[1] === 'stop' && args[2] === '--print') return { code: 0, stdout: 'Texte dicté\n', stderr: '' };
        return { code: 1, stdout: '', stderr: 'inattendu' };
      },
    });
    expect(await hex.dictationStart()).toMatchObject({ started: true });
    const stopped = await hex.dictationStopPrint();
    expect(stopped).toMatchObject({ ok: true, text: 'Texte dicté', chars: 11 });
    expect(run.mock.calls.map((call) => call[0])).toEqual([
      ['dictation', 'start'],
      ['dictation', 'stop', '--print'],
    ]);
    expect(events.filter((event) => event.type.startsWith('hex_dictation_'))).toHaveLength(2);
    const serialized = JSON.stringify(events);
    expect(serialized).not.toContain('token');
    expect(serialized).not.toContain('local-api.json');
  });

  it('exporte le glossaire NEXUS en .hexwords v1 relu par un humain', async () => {
    const ctx = setup({ binary: '' });
    const out = await ctx.hex.exportVocabulary();
    expect(out).toMatchObject({ ok: true, relativePath: 'Hex/vocabulaire.hexwords', format: 'hex.words', version: 1, terms: 2 });
    const file = path.join(ctx.root, 'Hex', 'vocabulaire.hexwords');
    const parsed = JSON.parse(fs.readFileSync(file, 'utf8'));
    expect(parsed).toMatchObject({
      format: 'hex.words',
      version: 1,
      madeBy: { app: 'NEXUS-01', version: '1.1.0' },
      replacements: [],
    });
    expect(parsed.vocabulary).toEqual([
      { term: 'NEXUS-01', soundsLike: ['nexus zéro un', 'nexus zero 1'] },
      { term: 'Marc Dupont' },
    ]);
    expect(ctx.events.some((event) => event.type === 'hex_vocabulary_export' && event.payload.terms === 2)).toBe(true);
    await expect(ctx.hex.exportVocabulary({ glossary: '   ' })).rejects.toThrow(/glossaire Hex est vide/);
  });

  it('accepte le glossaire dans l’auto-évolution et le borne à 8000 caractères', () => {
    expect(defaults.defaults().settings.hexGlossary).toBe('');
    expect(validate.settingsPatch({ hexGlossary: '  Terme | son  ' }).hexGlossary).toBe('Terme | son');
    expect(() => validate.settingsPatch({ hexGlossary: 'a'.repeat(8001) })).toThrow(/Glossaire Hex trop long/);
    expect(evolution.validateSetting('hexGlossary', '  Terme  ')).toBe('Terme');
    expect(() => evolution.validateSetting('hexGlossary', 'a'.repeat(8001))).toThrow(/Glossaire Hex trop long/);
  });
});

describe('Historique de dictée et captures .hexannotation', () => {
  const historyRows = {
    version: 1,
    retention: { days: 7 },
    truncated: false,
    entries: [
      { id: 'h1', timestamp_ms: 1766000000000, application: 'Hex', mode: 'push', kind: 'dictation', final_text: 'Note vocale passée', recording: false },
      { id: 'h2', timestamp_ms: 1766000100000, application: 'Word', mode: 'push', kind: 'dictation', final_text: 'Autre note', recording: false },
    ],
  };

  it('affiche un aperçu filtré puis importe seulement les dictées choisies', async () => {
    const { hex, root, run, docIndex, memory, events, dataDir, settings } = setup({
      run: async (args: string[]) => {
        if (args[0] === 'history' && args[1] === '--json') return { code: 0, stdout: JSON.stringify(historyRows), stderr: '' };
        return { code: 1, stdout: '', stderr: 'inattendu' };
      },
    });
    const preview = await hex.previewHistory({ since: '2026-12-12', until: '2026-12-19', app: 'Hex' });
    expect(run.mock.calls[0][0]).toEqual(['history', '--json', '--since', '2026-12-12', '--until', '2026-12-19', '--app', 'Hex', '--limit', '50']);
    expect(preview).toMatchObject({ retention: '{"days":7}', total: 2 });
    expect(preview.entries.map((entry: any) => entry.id)).toEqual(['h1', 'h2']);

    const first = await hex.importHistory({ since: '2026-12-12', until: '2026-12-19', app: 'Hex', ids: ['h1'] });
    expect(first.imported).toHaveLength(1);
    const target = path.join(root, ...first.imported[0].relativePath.split('/'));
    expect(first.imported[0].relativePath).toMatch(/^Hex\/Historique\/dictee-[a-f0-9]+\.md$/);
    expect(fs.readFileSync(target, 'utf8')).toContain('Note vocale passée');
    expect(fs.readFileSync(target, 'utf8')).not.toContain('Autre note');
    expect(docIndex.build).toHaveBeenCalledWith(dataDir, settings, 'Hex/Historique');
    expect(memory.rememberKnowledge).toHaveBeenCalledWith(settings, expect.objectContaining({ tags: ['hex', 'dictee', 'historique'] }));

    const second = await hex.importHistory({ since: '2026-12-12', until: '2026-12-19', app: 'Hex', ids: ['h1'] });
    expect(second).toMatchObject({ imported: [], indexed: false });
    expect(second.duplicates).toHaveLength(1);
    expect(events.filter((event) => event.type === 'hex_history_preview')).toHaveLength(1);
    expect(events.some((event) => event.type === 'hex_history_import' && event.payload.imported === 1)).toBe(true);
    await expect(hex.previewHistory({ since: 'hier' })).rejects.toThrow(/Date de début invalide/);
    expect((run.mock.calls as any[][]).some((call) => call[0].includes('--raw'))).toBe(false);
  });

  it('lit un dossier .hexannotation, réutilise l’OCR NEXUS et écrit un rapport après clic humain', async () => {
    const ctx = setup();
    const dir = path.join(ctx.root, 'bug-01.hexannotation');
    fs.mkdirSync(path.join(dir, 'frames'), { recursive: true });
    fs.writeFileSync(path.join(dir, 'annotation.json'), JSON.stringify({ formatVersion: 1, annotation: { title: 'Bug affichage', voice: 'clic sur le bouton', drawing: { strokes: 3 } } }));
    fs.writeFileSync(path.join(dir, 'summary.md'), '# Résumé\nLe bouton ne répond pas.\n');
    fs.writeFileSync(path.join(dir, 'frames', '01.png'), Buffer.from('fake-png'));
    const preview = await ctx.hex.inspectAnnotation({ path: 'bug-01.hexannotation' });
    expect(preview).toMatchObject({ ok: true, relativePath: 'bug-01.hexannotation', title: 'Bug affichage', annotationVersion: 1, imageCount: 1, ocrAvailable: true });
    expect(preview.summary).toContain('Le bouton ne répond pas.');
    expect(preview.annotationFacts.join(' ')).toContain('drawing : strokes');
    expect(preview.images[0]).toMatchObject({ relativePath: 'frames/01.png', text: 'OCR 01.png' });
    expect(ctx.ocr.image).toHaveBeenCalledWith(path.join(dir, 'frames', '01.png'), {});
    expect(ctx.memory.rememberKnowledge).not.toHaveBeenCalled();

    const imported = await ctx.hex.importAnnotation({ path: 'bug-01.hexannotation' });
    expect(imported.relativePath).toMatch(/^Hex\/Annotations\/annotation-bug-affichage-.+\.md$/);
    const content = fs.readFileSync(path.join(ctx.root, ...imported.relativePath.split('/')), 'utf8');
    expect(content).toContain('Le bouton ne répond pas.');
    expect(content).toContain('OCR 01.png');
    expect(ctx.memory.rememberKnowledge).toHaveBeenCalledWith(ctx.settings, expect.objectContaining({ tags: ['hex', 'annotation'] }));
    expect(ctx.events.some((event) => event.type === 'hex_annotation_import' && event.payload.ok)).toBe(true);
    await expect(ctx.hex.inspectAnnotation({ path: 'inconnu.hexannotation' })).rejects.toThrow();
  });

  it('signale un modèle .hexannotation invalide et continue sans OCR s’il est absent', async () => {
    const ctx = setup({
      ocr: {
        status: () => ({ available: false, hint: 'Tesseract indisponible' }),
        image: vi.fn(),
      },
    });
    const dir = path.join(ctx.root, 'capture.hexannotation');
    fs.mkdirSync(path.join(dir, 'frames'), { recursive: true });
    fs.writeFileSync(path.join(dir, 'summary.md'), 'Résumé seul');
    fs.writeFileSync(path.join(dir, 'frames', '01.png'), 'img');
    const preview = await ctx.hex.inspectAnnotation({ path: 'capture.hexannotation' });
    expect(preview.ocrAvailable).toBe(false);
    expect(preview.images[0].error).toContain('Tesseract indisponible');
    expect(ctx.ocr.image).not.toHaveBeenCalled();
    const bad = path.join(ctx.root, 'bad.hexannotation');
    fs.mkdirSync(bad, { recursive: true });
    fs.writeFileSync(path.join(bad, 'annotation.json'), JSON.stringify({ formatVersion: 2, annotation: {} }));
    await expect(ctx.hex.inspectAnnotation({ path: 'bad.hexannotation' })).rejects.toThrow(/Version .hexannotation non prise en charge/);
    await expect(ctx.hex.inspectAnnotation({ path: '../bad.hexannotation' })).rejects.toThrow(/dossier autorisé/);
  });
});

describe('Pack statique Hex', () => {
  const packDir = path.resolve(__dirname, '..', 'packs', 'hex');

  function listFiles(dir: string): string[] {
    return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
      const full = path.join(dir, entry.name);
      return entry.isDirectory() ? listFiles(full) : [full];
    });
  }

  it('ne contient que du Markdown, sans script, sans allowed-tools et sans hook', () => {
    const files = listFiles(packDir);
    expect(files.length).toBeGreaterThanOrEqual(5);
    for (const file of files) {
      expect(path.extname(file)).toBe('.md');
      const text = fs.readFileSync(file, 'utf8');
      expect(text).not.toMatch(/^\s*allowed-tools\s*:/im);
      expect(text).not.toMatch(/^#!/m);
      expect(text).not.toMatch(/<script/i);
      expect(text).not.toMatch(/```(?:bash|sh|zsh|powershell|pwsh|cmd|bat)\b/i);
      expect(text).not.toMatch(/\b(?:hooks?|scripts?)\s*:/i);
    }
    expect(fs.existsSync(path.join(packDir, 'skills', 'reunion-hex.md'))).toBe(true);
    expect(fs.existsSync(path.join(packDir, 'commands', 'reunion-hex.md'))).toBe(true);
    expect(fs.existsSync(path.join(packDir, 'commands', 'chercher-hex.md'))).toBe(true);
    const readme = fs.readFileSync(path.join(packDir, 'README.md'), 'utf8');
    expect(readme).toContain('/reunion-hex');
    expect(readme).toContain('/chercher-hex');
  });
});
