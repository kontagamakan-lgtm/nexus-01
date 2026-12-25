/* eslint-disable @typescript-eslint/no-explicit-any */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

const require = createRequire(import.meta.url);
const chatterbox = require('../electron/chatterbox.cjs') as any;

const WAV = Buffer.concat([Buffer.from('RIFF'), Buffer.alloc(4), Buffer.from('WAVE'), Buffer.alloc(36)]);

let dataDir = '';

beforeEach(() => {
  dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'nexus-chatterbox-'));
});

afterEach(() => {
  try {
    fs.rmSync(dataDir, { recursive: true, force: true });
  } catch {
    // Dossier déjà supprimé.
  }
});

function wavResponse(overrides: Record<string, any> = {}) {
  return {
    status: 200,
    ok: true,
    type: 'basic',
    headers: {
      get: (name: string) => {
        const key = name.toLowerCase();
        if (key === 'content-type') return 'audio/wav';
        if (key === 'x-chatterbox-watermark') return 'perth';
        if (key === 'x-chatterbox-device') return 'cpu';
        return '';
      },
    },
    arrayBuffer: async () => WAV.buffer.slice(WAV.byteOffset, WAV.byteOffset + WAV.byteLength),
    ...overrides,
  };
}

describe('validation locale Chatterbox', () => {
  it('valide strictement l’adresse loopback', () => {
    expect(chatterbox.normalizeTtsUrl('')).toBe(chatterbox.DEFAULT_URL);
    expect(chatterbox.normalizeTtsUrl(42)).toBe(chatterbox.DEFAULT_URL);
    expect(chatterbox.normalizeTtsUrl('http://127.0.0.1:8180/')).toBe('http://127.0.0.1:8180');
    expect(chatterbox.isLocalTtsUrl('http://127.0.0.1:8180')).toBe(true);
    expect(chatterbox.isLocalTtsUrl('http://localhost:8180')).toBe(false);
    expect(() => chatterbox.normalizeTtsUrl('x'.repeat(201))).toThrow(/trop longue/);
    expect(() => chatterbox.normalizeTtsUrl('pas une url')).toThrow(/invalide/);
    expect(() => chatterbox.normalizeTtsUrl('https://127.0.0.1:8180')).toThrow(/http/);
    expect(() => chatterbox.normalizeTtsUrl('http://user:pass@127.0.0.1:8180')).toThrow(/identifiants/);
    expect(() => chatterbox.normalizeTtsUrl('http://192.168.1.2:8180')).toThrow(/127\.0\.0\.1/);
    expect(() => chatterbox.normalizeTtsUrl('http://127.0.0.1')).toThrow(/port/);
    expect(() => chatterbox.normalizeTtsUrl('http://127.0.0.1:0')).toThrow(/Port/);
    expect(() => chatterbox.normalizeTtsUrl('http://127.0.0.1:8180/?x=1')).toThrow(/paramètres/);
    expect(() => chatterbox.normalizeTtsUrl('http://127.0.0.1:8180/#frag')).toThrow(/paramètres/);
    expect(() => chatterbox.normalizeTtsUrl('http://127.0.0.1:8180/chemin')).toThrow(/sans chemin/);
  });

  it('normalise les modèles et les langues', () => {
    expect(chatterbox.normalizeModel(undefined)).toBe('multilingual');
    expect(() => chatterbox.normalizeModel('inconnu')).toThrow(/Modèle/);
    expect(chatterbox.normalizeLanguage('fr', 'multilingual')).toBe('fr');
    expect(chatterbox.normalizeLanguage(undefined, 'multilingual')).toBe('fr');
    expect(chatterbox.normalizeLanguage('en', 'turbo')).toBe('en');
    expect(() => chatterbox.normalizeLanguage('xx', 'multilingual')).toThrow(/Langue/);
    expect(() => chatterbox.normalizeLanguage('fr', 'nano')).toThrow(/anglais/);
  });

  it('encadre la référence vocale', () => {
    expect(chatterbox.resolveReference('', { allowedRoot: dataDir, consent: true })).toBe('');
    expect(chatterbox.resolveReference('')).toBe('');
    expect(chatterbox.resolveReference(42, {})).toBe('');
    expect(() => chatterbox.resolveReference('x'.repeat(601), {})).toThrow(/invalide/);
    expect(() => chatterbox.resolveReference(path.join(dataDir, 'a\0b.wav'), {})).toThrow(/invalide/);
    const ref = path.join(dataDir, 'voix.wav');
    fs.writeFileSync(ref, Buffer.alloc(64, 2));
    expect(() => chatterbox.resolveReference(ref, { allowedRoot: dataDir, consent: false })).toThrow(/consentement/);
    expect(() => chatterbox.resolveReference(ref, { allowedRoot: '', consent: true })).toThrow(/dossier autorisé/);
    expect(() => chatterbox.resolveReference(path.join(dataDir, 'absente.wav'), { allowedRoot: dataDir, consent: true })).toThrow(/introuvable/);
    expect(() => chatterbox.resolveReference(dataDir, { allowedRoot: dataDir, consent: true })).toThrow(/hors du dossier/);
    const dossier = path.join(dataDir, 'dossier.wav');
    fs.mkdirSync(dossier);
    expect(() => chatterbox.resolveReference(dossier, { allowedRoot: dataDir, consent: true })).toThrow(/fichier audio/);
    const texte = path.join(dataDir, 'note.txt');
    fs.writeFileSync(texte, 'bonjour');
    expect(() => chatterbox.resolveReference(texte, { allowedRoot: dataDir, consent: true })).toThrow(/Format/);
    const minuscule = path.join(dataDir, 'mini.wav');
    fs.writeFileSync(minuscule, Buffer.alloc(8));
    expect(() => chatterbox.resolveReference(minuscule, { allowedRoot: dataDir, consent: true })).toThrow(/vide/);
    const gros = path.join(dataDir, 'gros.wav');
    fs.writeFileSync(gros, Buffer.alloc(10 * 1024 * 1024 + 1));
    expect(() => chatterbox.resolveReference(gros, { allowedRoot: dataDir, consent: true })).toThrow(/volumineuse/);
    expect(chatterbox.resolveReference(ref, { allowedRoot: dataDir, consent: true })).toBe(fs.realpathSync(ref));
    const outsideDir = fs.mkdtempSync(path.join(os.tmpdir(), 'nexus-chatterbox-hors-'));
    try {
      const outside = path.join(outsideDir, 'voix.wav');
      fs.writeFileSync(outside, Buffer.alloc(64, 2));
      expect(() => chatterbox.resolveReference(outside, { allowedRoot: dataDir, consent: true })).toThrow(/hors du dossier/);
    } finally {
      fs.rmSync(outsideDir, { recursive: true, force: true });
    }
  });
});

describe('synthèse et diagnostic Chatterbox', () => {
  it('borne les réglages et construit la requête locale', async () => {
    let sent: any = null;
    let receivedUrl = '';
    const fetchImpl = async (url: any, init: any) => {
      receivedUrl = String(url);
      sent = JSON.parse(String(init.body));
      return wavResponse({ headers: { 'Content-Type': 'audio/wav' } });
    };
    const out = await chatterbox.synthesize({
      text: '  Bonjour  ',
      exaggeration: 9,
      cfgWeight: -2,
      temperature: 'invalide',
    }, { fetchImpl });
    expect(receivedUrl).toBe(`${chatterbox.DEFAULT_URL}/v1/audio/speech`);
    expect(sent).toMatchObject({
      input: 'Bonjour', model: 'multilingual', language: 'fr',
      exaggeration: 1, cfg_weight: 0, temperature: 0.8,
    });
    expect(out).toMatchObject({ ok: true, watermark: 'perth', device: '', local: true, mime: 'audio/wav' });

    const weirdFetch = async () => wavResponse({
      headers: { get: () => { throw new Error('en-têtes illisibles'); } },
    });
    const out2 = await chatterbox.synthesize({ text: 'Autre phrase', temperature: 9 }, {
      url: 'http://127.0.0.1:8180', fetchImpl: weirdFetch,
    });
    expect(out2).toMatchObject({ watermark: 'perth', device: '' });
  });

  it('envoie la référence vocale autorisée et lit les en-têtes simples', async () => {
    const ref = path.join(dataDir, 'voix.wav');
    fs.writeFileSync(ref, Buffer.alloc(64, 2));
    let sent: any = null;
    let receivedUrl = '';
    const fetchImpl = async (url: any, init: any) => {
      receivedUrl = String(url);
      sent = JSON.parse(String(init.body));
      return wavResponse({
        headers: { 'content-type': 'audio/wav', 'x-chatterbox-watermark': 'perth-custom', 'x-chatterbox-device': 'cuda' },
      });
    };
    const out = await chatterbox.synthesize({
      text: 'Voix clonée', url: 'http://127.0.0.1:8180', referencePath: ref, allowedRoot: dataDir, consent: true,
    }, { fetchImpl });
    expect(receivedUrl).toBe('http://127.0.0.1:8180/v1/audio/speech');
    expect(sent.reference_audio_path).toBe(fs.realpathSync(ref));
    expect(out).toMatchObject({ watermark: 'perth-custom', device: 'cuda' });
    const emptyHeaders = await chatterbox.synthesize({ text: 'Sans en-tête' }, {
      fetchImpl: async () => wavResponse({ headers: {} }),
    });
    expect(emptyHeaders).toMatchObject({ watermark: 'perth', device: '' });
    const noHeaders = await chatterbox.synthesize({ text: 'Sans en-têtes' }, {
      fetchImpl: async () => wavResponse({ headers: null }),
    });
    expect(noHeaders).toMatchObject({ watermark: 'perth', device: '' });
  });

  it('refuse les textes et les erreurs réseau ou HTTP', async () => {
    await expect(chatterbox.synthesize({ text: '' }, {})).rejects.toThrow(/Texte à lire manquant/);
    await expect(chatterbox.synthesize({ text: 42 }, {})).rejects.toThrow(/Texte à lire manquant/);
    await expect(chatterbox.synthesize({ text: 'x'.repeat(3001) }, {})).rejects.toThrow(/trop long/);
    await expect(chatterbox.synthesize({ text: 'x' }, { fetchImpl: 42 })).rejects.toThrow(/Réseau local indisponible/);
    await expect(chatterbox.synthesize({ text: 'x' }, {
      fetchImpl: async () => wavResponse({ type: 'opaqueredirect', status: 302, ok: false }),
    })).rejects.toThrow(/Redirection refusée/);
    await expect(chatterbox.synthesize({ text: 'x' }, {
      fetchImpl: async () => wavResponse({ status: 302, ok: false, type: 'basic' }),
    })).rejects.toThrow(/Redirection refusée/);
    await expect(chatterbox.synthesize({ text: 'x' }, {
      fetchImpl: async () => wavResponse({ status: 500, ok: false, text: async () => JSON.stringify({ error: { message: 'modèle absent' } }) }),
    })).rejects.toThrow(/modèle absent/);
    await expect(chatterbox.synthesize({ text: 'x' }, {
      fetchImpl: async () => wavResponse({ status: 500, ok: false, text: async () => JSON.stringify({ error: 'panne simple' }) }),
    })).rejects.toThrow(/panne simple/);
    await expect(chatterbox.synthesize({ text: 'x' }, {
      fetchImpl: async () => wavResponse({ status: 500, ok: false, text: async () => '<p>Erreur HTML</p>' }),
    })).rejects.toThrow(/Erreur HTML/);
    await expect(chatterbox.synthesize({ text: 'x' }, {
      fetchImpl: async () => wavResponse({ status: 500, ok: false, text: async () => { throw new Error('corps perdu'); } }),
    })).rejects.toThrow(/erreur \(500\)/);
    await expect(chatterbox.synthesize({ text: 'x' }, {
      fetchImpl: async () => wavResponse({ status: 500, ok: false, text: async () => '' }),
    })).rejects.toThrow(/erreur \(500\)\./);
    await expect(chatterbox.synthesize({ text: 'x' }, {
      fetchImpl: async () => wavResponse({ status: 500, ok: false, text: async () => JSON.stringify({ message: 'message direct' }) }),
    })).rejects.toThrow(/message direct/);
    await expect(chatterbox.synthesize({ text: 'x' }, {
      fetchImpl: async () => wavResponse({ status: 500, ok: false, text: undefined }),
    })).rejects.toThrow(/erreur \(500\)\./);
    await expect(chatterbox.synthesize({ text: 'x' }, {
      fetchImpl: async () => wavResponse({ headers: { get: () => 'text/plain' } }),
    })).rejects.toThrow(/WAV invalide/);
    await expect(chatterbox.synthesize({ text: 'x' }, {
      fetchImpl: async () => wavResponse({ arrayBuffer: async () => new ArrayBuffer(10) }),
    })).rejects.toThrow(/vide ou tronquée/);
    await expect(chatterbox.synthesize({ text: 'x' }, {
      fetchImpl: async () => wavResponse({ arrayBuffer: async () => new ArrayBuffer(chatterbox.MAX_AUDIO_BYTES + 1) }),
    })).rejects.toThrow(/trop volumineux/);
    await expect(chatterbox.synthesize({ text: 'x' }, {
      fetchImpl: async () => wavResponse({ arrayBuffer: async () => new Uint8Array(44).buffer }),
    })).rejects.toThrow(/WAV invalide/);
    await expect(chatterbox.synthesize({ text: 'x' }, {
      fetchImpl: async () => {
        const bad = new Uint8Array(44);
        bad.set(Buffer.from('RIFF'), 0);
        return wavResponse({ arrayBuffer: async () => bad.buffer });
      },
    })).rejects.toThrow(/WAV invalide/);
    await expect(chatterbox.synthesize({ text: 'x' }, {
      fetchImpl: async () => { throw new Error('connexion refusée'); },
    })).rejects.toThrow(/introuvable sur 127\.0\.0\.1/);
  });

  it('gère les annulations et le délai dépassé', async () => {
    const controller = new AbortController();
    controller.abort();
    const abortedFetch = async (_url: any, init: any) => {
      expect(init.signal.aborted).toBe(true);
      const err: any = new Error('aborted');
      err.name = 'AbortError';
      throw err;
    };
    await expect(chatterbox.synthesize({ text: 'x' }, {
      fetchImpl: abortedFetch, signal: controller.signal,
    })).rejects.toThrow(/Délai dépassé/);

    const live = new AbortController();
    const pendingFetch = (_url: any, init: any) => new Promise((_resolve, reject) => {
      init.signal.addEventListener('abort', () => {
        const err: any = new Error('aborted');
        err.name = 'AbortError';
        reject(err);
      });
    });
    const pending = chatterbox.synthesize({ text: 'x', timeoutMs: 1 }, {
      fetchImpl: pendingFetch, signal: live.signal,
    });
    live.abort();
    await expect(pending).rejects.toThrow(/Délai dépassé/);
  });

  it('diagnostique le pont local et ses erreurs', async () => {
    const valid = await chatterbox.checkHealth({ url: 'http://127.0.0.1:8180' }, {
      fetchImpl: async () => ({
        status: 200, ok: true, type: 'basic',
        text: async () => JSON.stringify({
          ok: true, service: 'chatterbox-bridge', version: '2', watermark: '',
          models: ['multilingual', 'turbo', 'inconnu'], languages: ['fr', 'xx'],
          loadedModels: ['turbo', 'inconnu'], englishOnlyModels: ['turbo', 'nano'],
          installed: true, device: 'cpu', referenceAllowed: true,
        }),
      }),
    });
    expect(valid).toMatchObject({
      ok: true, reachable: true, version: 2, watermark: 'perth',
      models: ['multilingual', 'turbo'], languages: ['fr'], loadedModels: ['turbo'],
      englishOnlyModels: ['turbo'], installed: true, device: 'cpu', referenceAllowed: true,
    });
    const minimal = await chatterbox.checkHealth({}, {
      fetchImpl: async () => ({
        status: 200, ok: true, type: 'basic',
        text: async () => JSON.stringify({ ok: true, service: 'chatterbox-bridge' }),
      }),
    });
    expect(minimal).toMatchObject({ ok: true, models: [], languages: [], loadedModels: [] });

    const withOptionsUrl = await chatterbox.checkHealth({}, {
      url: 'http://127.0.0.1:8180',
      fetchImpl: async () => ({
        status: 200, ok: true, type: 'basic',
        text: async () => JSON.stringify({ ok: true, service: 'chatterbox-bridge' }),
      }),
    });
    expect(withOptionsUrl).toMatchObject({ ok: true, reachable: true });
    const noFetch = await chatterbox.checkHealth({}, { fetchImpl: 42 });
    expect(noFetch).toMatchObject({ ok: false, reachable: false });
    expect(noFetch.error).toMatch(/Réseau local indisponible/);
    const redirect = await chatterbox.checkHealth({}, { fetchImpl: async () => ({ status: 302, ok: false, type: 'basic' }) });
    expect(redirect.error).toMatch(/Redirection refusée/);
    const status = await chatterbox.checkHealth({}, { fetchImpl: async () => ({ status: 503, ok: false, type: 'basic' }) });
    expect(status.error).toMatch(/erreur \(503\)/);
    const badJson = await chatterbox.checkHealth({}, { fetchImpl: async () => ({ status: 200, ok: true, type: 'basic', text: async () => 'pas du json' }) });
    expect(badJson.error).toMatch(/health invalide/);
    const wrongService = await chatterbox.checkHealth({}, { fetchImpl: async () => ({ status: 200, ok: true, type: 'basic', text: async () => JSON.stringify({ ok: true, service: 'autre' }) }) });
    expect(wrongService.error).toMatch(/Service local inconnu/);
    const timeoutFetch = async () => { const err: any = new Error('aborted'); err.name = 'AbortError'; throw err; };
    const timeout = await chatterbox.checkHealth({}, { fetchImpl: timeoutFetch });
    expect(timeout.error).toMatch(/Délai dépassé/);
    const network = await chatterbox.checkHealth({}, { fetchImpl: async () => { throw new Error('refus'); } });
    expect(network.error).toMatch(/introuvable sur 127\.0\.0\.1/);
  });
});
