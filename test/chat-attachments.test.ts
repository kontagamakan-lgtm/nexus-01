/* eslint-disable @typescript-eslint/no-explicit-any */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { afterEach, describe, expect, it, vi } from 'vitest';

const require = createRequire(import.meta.url);
const core = require('../electron/core.cjs') as any;
const chatAttachments = require('../electron/chat-attachments.cjs') as any;
const { registerChatAttachment } = require('../electron/ipc-chat.cjs') as any;

let dataDir = '';

afterEach(() => {
  chatAttachments.reset();
  if (dataDir) {
    try {
      fs.rmSync(dataDir, { recursive: true, force: true });
    } catch {
      // Dossier déjà supprimé.
    }
  }
  dataDir = '';
});

function model() {
  return {
    id: 'm1',
    name: 'Alpha',
    api_model: 'api-1',
    provider: 'Test',
    color: '#fff',
    status: 'active',
    avg_score: 0.5,
    weight: 1,
    temperature: 0.4,
    tasks_completed: 0,
  };
}

function makeStore() {
  const settings: Record<string, unknown> = {
    baseUrl: 'https://api.test/v1',
    apiKey: 'cle-test',
    expertMode: true,
    autoJudge: false,
    judgeModel: '',
    maxParallel: 1,
    dailyCallLimit: 0,
    dailyTokenLimit: 0,
    timeoutMs: 5000,
    scultaEnabled: false,
    scultaUnit: 'mm',
    obsidianEnabled: false,
  };
  const state: Record<string, any> = {
    chat: [] as any[],
    usage: { calls: 0, tokens: 0 },
    models: [model()],
    agent: { generation: 1, fitness: 50, tasks_processed: 0 },
    stats: [] as any[],
  };
  return {
    state,
    getSettings: () => settings,
    listModels: () => state.models,
    getModel: (id: string) => state.models.find((row: any) => row.id === id) || null,
    getAgent: () => state.agent,
    updateAgent: (patch: Record<string, unknown>) => Object.assign(state.agent, patch),
    getUsage: () => state.usage,
    recordUsage: (patch: { calls?: number; tokens?: number }) => {
      state.usage.calls += patch.calls || 0;
      state.usage.tokens += patch.tokens || 0;
    },
    batch: (fn: () => void) => fn(),
    addChat: (rows: any[]) => state.chat.push(...rows),
    listChat: (limit = 200) => state.chat.slice(-limit),
    bumpModelStats: (rows: any[]) => state.stats.push(rows),
  };
}

describe('pièces jointes du chat', () => {
  it('accepte tout type de fichier, les logiciels et les dossiers, sans exposer les chemins au renderer', () => {
    dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'nexus-chat-attachments-'));
    const notes = path.join(dataDir, 'notes.txt');
    fs.writeFileSync(notes, 'Bonjour depuis un fichier texte.');
    const setup = path.join(dataDir, 'setup.exe');
    fs.writeFileSync(setup, Buffer.from([0x4d, 0x5a, 0x90, 0x00, 0x03, 0x00, 0x00, 0x00]));
    const unknown = path.join(dataDir, 'donnees.xyz');
    fs.writeFileSync(unknown, 'Format inconnu mais lisible.');
    const folder = path.join(dataDir, 'projet');
    fs.mkdirSync(path.join(folder, 'sous'), { recursive: true });
    fs.writeFileSync(path.join(folder, 'index.ts'), 'export const valeur = 42;\n');
    fs.writeFileSync(path.join(folder, 'sous', 'lire.md'), '# Notice du projet\n');

    const prepared = chatAttachments.prepareAndRegister([notes, setup, unknown, folder]);
    expect(prepared).toHaveLength(4);
    expect(prepared.every((row: any) => typeof row.id === 'string' && row.id.length > 10)).toBe(true);
    expect(prepared.every((row: any) => row.context === undefined)).toBe(true);

    const exe = prepared.find((row: any) => row.name === 'setup.exe');
    expect(exe).toMatchObject({ kind: 'software', label: expect.stringContaining('Logiciel') });
    const anyFile = prepared.find((row: any) => row.name === 'donnees.xyz');
    expect(anyFile).toMatchObject({ kind: 'file', label: expect.stringContaining('XYZ') });
    const dossier = prepared.find((row: any) => row.name === 'projet');
    expect(dossier).toMatchObject({ kind: 'folder', label: expect.stringContaining('Dossier') });

    const resolved = chatAttachments.resolve(prepared.map((row: any) => row.id));
    const byName = Object.fromEntries(resolved.map((row: any) => [row.name, row]));
    expect(byName['notes.txt'].context).toContain('Bonjour depuis un fichier texte.');
    expect(byName['donnees.xyz'].context).toContain('Format inconnu mais lisible.');
    expect(byName['setup.exe'].context).toContain('Contenu binaire non inclus.');
    expect(byName.projet.context).toContain('[dossier] sous/');
    expect(byName.projet.context).toContain('[fichier] index.ts');
    expect(byName.projet.context).toContain('export const valeur = 42;');
    expect(byName.projet.context).toContain('# Notice du projet');
  });

  it('ouvre le dialogue sans filtre et enregistre le fichier ou le dossier choisi', async () => {
    dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'nexus-chat-attachments-'));
    const file = path.join(dataDir, 'setup.exe');
    fs.writeFileSync(file, Buffer.from([0x4d, 0x5a, 0x00, 0x00]));
    const folder = path.join(dataDir, 'projet');
    fs.mkdirSync(folder);
    const handlers: Record<string, (payload: unknown) => Promise<unknown>> = {};
    const calls: Array<Record<string, unknown>> = [];
    const dialog = {
      showOpenDialog: vi.fn(async (options: Record<string, unknown>) => {
        calls.push(options);
        return { canceled: false, filePaths: [calls.length === 1 ? file : folder] };
      }),
    };
    registerChatAttachment({ handle: (channel: string, fn: (payload: unknown) => Promise<unknown>) => { handlers[channel] = fn; }, dialog });

    const pickedFile = await handlers['chat:pick-attachment']({ kind: 'file' }) as any;
    expect(calls[0].properties).toEqual(['openFile', 'multiSelections']);
    expect(calls[0].filters).toBeUndefined();
    expect(pickedFile.attachments[0]).toMatchObject({ kind: 'software', name: 'setup.exe' });

    const pickedFolder = await handlers['chat:pick-attachment']({ kind: 'folder' }) as any;
    expect(calls[1].properties).toEqual(['openDirectory', 'multiSelections']);
    expect(calls[1].filters).toBeUndefined();
    expect(pickedFolder.attachments[0]).toMatchObject({ kind: 'folder', name: 'projet' });
  });

  it('prépare les chemins déposés avec les mêmes limites que le dialogue', async () => {
    dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'nexus-chat-attachments-'));
    const notes = path.join(dataDir, 'note.txt');
    fs.writeFileSync(notes, 'CITRON-42');
    const folder = path.join(dataDir, 'dossier');
    fs.mkdirSync(path.join(folder, 'sous'), { recursive: true });
    fs.writeFileSync(path.join(folder, 'lire.md'), 'MANGUE-77');
    fs.writeFileSync(path.join(folder, 'sous', 'details.txt'), 'BANANE-88');
    const handlers: Record<string, (payload: any) => unknown> = {};
    const dialog = { showOpenDialog: vi.fn() };
    registerChatAttachment({ handle: (channel: string, fn: (payload: any) => unknown) => { handlers[channel] = fn; }, dialog });
    const drop = (payload: any) => Promise.resolve().then(() => handlers['chat:drop-attachments'](payload));

    const dropped = await drop({ paths: [notes, folder] }) as any;
    expect(dropped.canceled).toBe(false);
    expect(dropped.attachments.map((row: any) => row.kind)).toEqual(['file', 'folder']);
    expect(dropped.attachments[1].label).toContain('Dossier');
    expect(dialog.showOpenDialog).not.toHaveBeenCalled();
    expect(await drop({ paths: [] })).toEqual({ canceled: true, attachments: [] });

    const files = Array.from({ length: 11 }, (_, index) => {
      const file = path.join(dataDir, `depot-${index}.txt`);
      fs.writeFileSync(file, `contenu ${index}`);
      return file;
    });
    await expect(drop({ paths: files })).rejects.toThrow('Maximum 10 pièces jointes');
  });

  it('refuse plus de 10 pièces jointes et les identifiants inconnus', () => {
    dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'nexus-chat-attachments-'));
    const files = Array.from({ length: 11 }, (_, index) => {
      const file = path.join(dataDir, `f${index}.txt`);
      fs.writeFileSync(file, `fichier ${index}`);
      return file;
    });
    expect(() => chatAttachments.prepareAndRegister(files)).toThrow('Maximum 10 pièces jointes');
    expect(() => chatAttachments.resolve(['identifiant-absent'])).toThrow('expirée ou introuvable');
  });

  it('injecte le contenu joint dans le prompt et garde seulement les métadonnées sur le message', async () => {
    dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'nexus-chat-attachments-'));
    const file = path.join(dataDir, 'rapport.txt');
    fs.writeFileSync(file, 'Contenu confidentiel du rapport joint.');
    const attachment = chatAttachments.prepareAndRegister([file])[0];
    const resolved = chatAttachments.resolve([attachment.id])[0];
    const store = makeStore();
    const calls: any[] = [];
    const requests = {
      chat: vi.fn(async (request: any) => {
        calls.push(request);
        return { content: 'Réponse avec pièce jointe.', tokens: 3, latency_ms: 5 };
      }),
    };

    const result = await core.runChat(
      store,
      { message: '', attachments: [{ ...resolved, context: resolved.context }] },
      { requests },
    );

    expect(calls).toHaveLength(1);
    const system = calls[0].messages[0].content;
    expect(system).toContain('PIÈCES JOINTES FOURNIES PAR L’UTILISATEUR');
    expect(system).toContain('Contenu confidentiel du rapport joint.');
    expect(calls[0].messages.at(-1).content).toBe('Analyse les éléments joints.');
    expect(result.userMsg.content).toBe('Analyse les éléments joints.');
    expect(result.userMsg.attachments).toEqual([
      expect.objectContaining({ kind: 'file', name: 'rapport.txt', label: expect.stringContaining('TXT') }),
    ]);
    expect(result.userMsg.attachments[0]).not.toHaveProperty('context');
    expect(JSON.stringify(store.state.chat)).not.toContain('Contenu confidentiel du rapport joint.');
  });
});
