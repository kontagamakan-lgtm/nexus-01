// @vitest-environment jsdom
/* eslint-disable @typescript-eslint/no-explicit-any */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

const require = createRequire(import.meta.url);
const packAuto = require('../electron/pack-auto.cjs') as any;
const artifacts = require('../electron/artifacts.cjs') as any;
const skills = require('../electron/skills.cjs') as any;
const commands = require('../electron/commands.cjs') as any;
const audit = require('../electron/audit.cjs') as any;
const capabilities = require('../electron/capabilities.cjs') as any;

const echoCrypto = {
  encrypt: async (value: string) => value,
  decrypt: async (value: string) => value,
};

let dataDir = '';

beforeEach(async () => {
  dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'nexus-pack-auto-'));
  await artifacts.init({ dir: dataDir, encrypt: echoCrypto.encrypt, decrypt: echoCrypto.decrypt });
});

afterEach(() => {
  artifacts.reset();
  try {
    fs.rmSync(dataDir, { recursive: true, force: true });
  } catch {
    // Dossier déjà supprimé.
  }
});

describe('synchronisation automatique des packs', () => {
  it('importe les 23 packs et les 269 éléments sans choisir manuellement', () => {
    const first = packAuto.syncAll(dataDir);
    expect(first.ok).toBe(true);
    expect(first.packs).toBe(23);
    expect(first.errors).toEqual([]);
    expect(first.imported).toHaveLength(269);
    expect(skills.list(dataDir)).toHaveLength(193);
    expect(commands.list(dataDir)).toHaveLength(76);
    expect(skills.list(dataDir).some((row: any) => row.name === 'bibliotheque-ressources' && row.source === 'bibliotheque')).toBe(true);
    expect(commands.list(dataDir).some((row: any) => row.name === 'ressource' && row.source === 'bibliotheque')).toBe(true);
    expect(skills.list(dataDir).some((row: any) => row.name === 'methode-autohedge' && row.source === 'autohedge')).toBe(true);
    expect(skills.list(dataDir).some((row: any) => row.name === 'methode-mailflare' && row.source === 'mailflare')).toBe(true);
    expect(skills.list(dataDir).some((row: any) => row.name === 'methode-vibe-trading' && row.source === 'vibe-trading')).toBe(true);
    expect(commands.list(dataDir).some((row: any) => row.name === 'vibe-recherche' && row.source === 'vibe-trading')).toBe(true);
    expect(commands.list(dataDir).some((row: any) => row.name === 'autohedge-these' && row.source === 'autohedge')).toBe(true);
    expect(commands.list(dataDir).some((row: any) => row.name === 'mailflare-message' && row.source === 'mailflare')).toBe(true);
    expect(audit.listEvents(dataDir, 500).filter((event: any) => event.type === 'pack_auto_sync')).toHaveLength(1);
    expect(audit.verify(dataDir).ok).toBe(true);
  });

  it('donne un nom distinct aux doublons entre packs et garde les deux versions lisibles', () => {
    const first = packAuto.syncAll(dataDir);
    expect(first.aliases).toEqual([
      { pack: 'superpowers', kind: 'skill', from: 'redaction-competences', name: 'redaction-competences-superpowers' },
      { pack: 'autohedge', kind: 'skill', from: 'gouvernance-et-limites', name: 'gouvernance-et-limites-autohedge' },
    ]);
    const names = skills.list(dataDir).map((row: any) => row.name);
    expect(names).toContain('redaction-competences');
    expect(names).toContain('redaction-competences-superpowers');
    expect(names).toContain('gouvernance-et-limites');
    expect(names).toContain('gouvernance-et-limites-autohedge');
    const autohedge = skills.read(dataDir, 'gouvernance-et-limites-autohedge');
    expect(autohedge.source).toBe('autohedge');
    expect(autohedge.body).toContain('Le discours de trading autonome d’AutoHedge est retiré');
    const superpowers = skills.read(dataDir, 'redaction-competences-superpowers');
    expect(superpowers.source).toBe('superpowers');
    expect(superpowers.body).toContain('Rédaction de compétences');
  });

  it('ne réimporte rien au démarrage suivant et préserve les entrées existantes', async () => {
    const userSkill = skills.create(dataDir, {
      name: 'methode-autohedge',
      title: 'Version auto-évolution',
      description: 'Description conservée.',
      body: 'Texte conservé.',
    }, { source: 'evolution' });
    const first = packAuto.syncAll(dataDir);
    expect(first.ok).toBe(true);
    expect(first.imported).toHaveLength(269);
    expect(skills.get(dataDir, userSkill.id).body).toBe('Texte conservé.');
    expect(first.aliases).toContainEqual({ pack: 'autohedge', kind: 'skill', from: 'methode-autohedge', name: 'methode-autohedge-autohedge' });
    expect(skills.read(dataDir, 'methode-autohedge-autohedge').body).toContain('Méthode AutoHedge pour NEXUS-01');
    const second = packAuto.syncAll(dataDir);
    expect(second.ok).toBe(true);
    expect(second.imported).toEqual([]);
    expect(second.aliases).toEqual([]);
    expect(second.errors).toEqual([]);
    expect(second.skipped).toHaveLength(269);
    expect(skills.list(dataDir).filter((row: any) => row.name === 'methode-autohedge')).toHaveLength(1);
    expect(commands.list(dataDir)).toHaveLength(76);
    expect(audit.listEvents(dataDir, 1000).filter((event: any) => event.type === 'pack_auto_sync')).toHaveLength(1);
  });

  it('rend les compétences lisibles par les outils de l’agent et garde 62 outils', async () => {
    packAuto.syncAll(dataDir);
    const tools = require('../electron/tools.cjs') as any;
    const toolbox = tools.createToolbox({ dataDir, settings: {} });
    const listed = await toolbox.execute('skill_list', {}, { runId: 'test', settings: {} });
    expect(listed.skills).toHaveLength(193);
    const read = await toolbox.execute('skill_read', { name: 'methode-autohedge' }, { runId: 'test', settings: {} });
    expect(read.body).toContain('Méthode AutoHedge pour NEXUS-01');
    const vibe = await toolbox.execute('skill_read', { name: 'methode-vibe-trading' }, { runId: 'test', settings: {} });
    expect(vibe.body).toContain('Méthode Vibe-Trading pour NEXUS-01');
    const quant = await toolbox.execute('skill_read', { name: 'analyse-quantitative' }, { runId: 'test', settings: {} });
    expect(quant.body).toContain('RSI');
    expect(commands.promptContextInfo(dataDir, '/autohedge-these analyser', 5000).auto.map((row: any) => row.name)).toEqual(['autohedge-these']);
    expect(commands.promptContextInfo(dataDir, '/mailflare-audit verifier', 5000).auto.map((row: any) => row.name)).toEqual(['mailflare-audit']);
    expect(Object.keys(capabilities.CAPABILITIES)).toHaveLength(62);
    toolbox.close();
  });
});
