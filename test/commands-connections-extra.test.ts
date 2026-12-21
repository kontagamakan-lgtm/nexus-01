/* eslint-disable @typescript-eslint/no-explicit-any */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

const require = createRequire(import.meta.url);
const artifacts = require('../electron/artifacts.cjs') as any;
const commands = require('../electron/commands.cjs') as any;
const connections = require('../electron/connections.cjs') as any;

const echoCrypto = {
  encrypt: async (value: string) => value,
  decrypt: async (value: string) => value,
};

let dataDir = '';

beforeEach(async () => {
  dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'nexus-cc-'));
  await artifacts.init({ dir: dataDir, encrypt: echoCrypto.encrypt, decrypt: echoCrypto.decrypt });
});

afterEach(() => {
  artifacts.reset();
  try {
    fs.rmSync(dataDir, { recursive: true, force: true });
  } catch {
    /* déjà supprimé */
  }
});

const cmdInput = (patch: Record<string, any> = {}) => ({
  name: 'Routine test',
  description: 'Description de la routine',
  template: 'Faire $ARGUMENTS',
  ...patch,
});

describe('commands', () => {
  it('crée, met à jour, archive, restaure, versionne et supprime des commandes', () => {
    expect(commands.slugify('Été 2026 / Test')).toBe('ete-2026-test');
    expect(commands.parseMarkdown('---\nname: "Importée"\ndescription: \'Depuis un fichier\'\n---\nTemplate importé')).toEqual({
      name: 'importee', description: 'Depuis un fichier', template: 'Template importé',
    });
    expect(() => commands.parseMarkdown('Texte libre')).toThrow(/invalide/);
    expect(() => commands.parseMarkdown('   ')).toThrow(/vide/);
    expect(commands.parseMarkdown('---\nname: simple\n---\nCorps')).toEqual({ name: 'simple', description: 'Commande importée : simple', template: 'Corps' });
    expect(commands.parseMarkdown('---\ndescription: English command\nargument-hint: "[topic]"\n---\n\n# Design Plan\n\nPlan with $ARGUMENTS.'))
      .toMatchObject({ name: 'design-plan', description: 'English command' });
    expect(commands.parseMarkdown('---\ndescription: English command\n---\nRun it', { fallbackName: 'design-review' }))
      .toMatchObject({ name: 'design-review' });
    expect(commands.parseMarkdown('---\nname: multi\ndescription: >-\n  First line\n  second line.\n---\nBody').description)
      .toBe('First line second line.');

    expect(commands.list(dataDir)).toEqual([]);
    expect(commands.list(dataDir, { includeArchived: false })).toEqual([]);
    expect(() => commands.get(dataDir, 'absente')).toThrow(/introuvable/);
    expect(() => commands.create(dataDir, cmdInput({ name: '' }))).toThrow(/invalide/);
    expect(() => commands.create(dataDir, cmdInput({ description: '' }))).toThrow(/obligatoire/);
    expect(() => commands.create(dataDir, cmdInput({ template: '' }))).toThrow(/obligatoire/);
    expect(() => commands.create(dataDir, cmdInput({ description: 'x'.repeat(commands.MAX_DESCRIPTION + 1) }))).toThrow(/dépasse/);
    expect(() => commands.create(dataDir, cmdInput({ template: 'a\u0001b' }))).toThrow(/interdits/);
    expect(() => commands.create(dataDir, cmdInput({ template: 'x'.repeat(commands.MAX_TEMPLATE + 1) }))).toThrow(/dépasse/);

    const created = commands.create(dataDir, cmdInput());
    expect(created.name).toBe('routine-test');
    expect(created.version).toBe(1);
    expect(created.source).toBe('utilisateur');
    expect(commands.list(dataDir)).toHaveLength(1);
    expect(commands.get(dataDir, '/routine-test').name).toBe('routine-test');
    expect(() => commands.create(dataDir, cmdInput())).toThrow(/déjà ce nom/);

    const updated = commands.update(dataDir, created.id, { description: 'Nouvelle description' }, { source: 'test' });
    expect(updated.version).toBe(2);
    expect(updated.source).toBe('test');
    expect(updated.description).toBe('Nouvelle description');
    expect(updated.versions).toHaveLength(1);
    expect(updated.versions[0].description).toBe('Description de la routine');

    const other = commands.create(dataDir, cmdInput({ name: 'autre-commande' }));
    expect(() => commands.update(dataDir, other.id, { name: 'routine-test' })).toThrow(/déjà ce nom/);
    expect(() => commands.update(dataDir, 'inconnue', {})).toThrow(/introuvable/);
    expect(() => commands.update(dataDir, created.id, { template: '' })).toThrow(/obligatoire/);

    const archived = commands.archive(dataDir, '/routine-test');
    expect(archived.status).toBe('archived');
    expect(archived.version).toBe(3);
    expect(commands.list(dataDir, { includeArchived: false }).map((row: any) => row.name)).toEqual(['autre-commande']);
    expect(commands.list(dataDir).map((row: any) => row.name)).toEqual(['autre-commande', 'routine-test']);
    expect(commands.archive(dataDir, 'routine-test').version).toBe(3);
    expect(() => commands.archive(dataDir, 'absente')).toThrow(/introuvable/);
    expect(() => commands.restore(dataDir, 'absente')).toThrow(/introuvable/);
    expect(commands.restore(dataDir, 'routine-test').status).toBe('active');

    const rotten = commands.get(dataDir, 'routine-test');
    expect(rotten.template).toBe('Faire $ARGUMENTS');
    expect(rotten.versions.length).toBeGreaterThanOrEqual(3);
    const restored = commands.restoreVersion(dataDir, created.id, 1);
    expect(restored.version).toBe(5);
    expect(restored.template).toBe('Faire $ARGUMENTS');
    expect(() => commands.restoreVersion(dataDir, 'absente', 1)).toThrow(/introuvable/);
    expect(() => commands.restoreVersion(dataDir, created.id, 99)).toThrow(/Version/);

    // Restauration d'une ancienne version avec un nom déjà pris par une autre commande.
    commands.update(dataDir, other.id, { name: 'temporaire' });
    commands.update(dataDir, created.id, { name: 'autre-commande' });
    const conflict = commands.get(dataDir, 'autre-commande');
    expect(conflict.version).toBeGreaterThan(1);
    commands.create(dataDir, cmdInput({ name: 'routine-test' }));
    expect(() => commands.restoreVersion(dataDir, conflict.id, 1)).toThrow(/déjà ce nom/);

    expect(commands.remove(dataDir, other.id)).toEqual({ ok: true });
    expect(() => commands.remove(dataDir, 'inconnue')).toThrow(/introuvable/);
  });

  it('importe des commandes Markdown, développe les prompts et accepte plus de 50 commandes', () => {
    const imported = commands.importMarkdown(dataDir, '---\nname: routine-test\ndescription: Première\n---\nBonjour $ARGUMENTS');
    expect(imported.name).toBe('routine-test');
    expect(imported.source).toBe('import');
    const updated = commands.importMarkdown(dataDir, '---\nname: routine-test\ndescription: Mise à jour\n---\nNouveau $ARGUMENTS');
    expect(updated.version).toBe(2);
    expect(commands.importMarkdown(dataDir, '---\nname: autre\n---\nSans arguments').name).toBe('autre');

    artifacts.writeText(commands.fileOf(dataDir), JSON.stringify({ version: 1, commands: 'invalide' }));
    expect(commands.list(dataDir)).toEqual([]);

    const fresh = commands.create(dataDir, cmdInput({ template: 'Lancer $ARGUMENTS maintenant' }));
    expect(commands.expandPrompt(dataDir, 'texte simple')).toEqual({ matched: false, prompt: 'texte simple' });
    expect(commands.expandPrompt(dataDir, '/inconnue test')).toEqual({ matched: false, prompt: '/inconnue test' });
    const expanded = commands.expandPrompt(dataDir, '/routine-test fichier.md');
    expect(expanded.matched).toBe(true);
    expect(expanded.prompt).toBe('Lancer fichier.md maintenant');
    const noArgs = commands.expandPrompt(dataDir, '/routine-test');
    expect(noArgs.prompt).toBe('Lancer  maintenant');
    const again = commands.get(dataDir, fresh.id);
    expect(again.usage.runs).toBe(2);

    commands.create(dataDir, cmdInput({ name: 'sans-var', template: 'Texte fixe' }));
    expect(commands.expandPrompt(dataDir, '/sans-var arg1 arg2').prompt).toBe('Texte fixe\n\nArguments : arg1 arg2');
    expect(commands.expandPrompt(dataDir, '/sans-var').prompt).toBe('Texte fixe');
    commands.archive(dataDir, 'sans-var');
    expect(commands.expandPrompt(dataDir, '/sans-var test').matched).toBe(false);

    const full = { version: 1, commands: Array.from({ length: 55 }, (_, index) => ({
      id: `c${index}`, name: `cmd-${index}`, description: 'd', template: 't', status: 'active', version: 1,
      versions: [], usage: { runs: 0, lastRunAt: '' }, createdAt: '2026-01-01', updatedAt: '2026-01-01',
    })) };
    artifacts.writeText(commands.fileOf(dataDir), JSON.stringify(full));
    expect(commands.create(dataDir, cmdInput({ name: 'cinquante-six' })).name).toBe('cinquante-six');
    expect(commands.list(dataDir)).toHaveLength(56);
    expect(commands.list(dataDir).some((row: any) => row.name === 'cmd-0')).toBe(true);
    const publicInput = commands.safeProposalInput({ name: '/Mon Nom', description: 'secret sk-123456789012345678901234', template: 'x'.repeat(6000) });
    expect(publicInput.name).toBe('mon-nom');
    expect(publicInput.description).toContain('MASQU');
    expect(publicInput.template).toHaveLength(6000);
  });
});

describe('connections', () => {
  const profile = (patch: Record<string, any> = {}) => ({
    name: 'Mon profil',
    model: 'modele-a',
    maxSteps: 6,
    temperature: 0.7,
    ...patch,
  });

  it('crée, liste, cherche, met à jour, applique et supprime des connexions', () => {
    const settings = {
      baseUrl: 'https://defaut.test',
      apiKey: 'sk-defaut',
      agentModel: 'defaut',
      providers: [
        { id: 'p1', baseUrl: 'https://p1.test', apiKey: 'sk-p1', model: 'modele-p1', priceInputPerM: 1, priceOutputPerM: 2, local: true },
        { id: 'p2', baseUrl: 'https://p2.test', apiKey: '', model: 'modele-p2' },
      ],
    };
    expect(connections.list(dataDir)).toEqual([]);
    expect(() => connections.get(dataDir, 'absente')).toThrow(/introuvable/);
    expect(connections.findRef(dataDir, '')).toBe(null);
    expect(connections.effectiveModel(null, null)).toBe('');
    expect(connections.effectiveModel({ model: ' x ' })).toBe('x');

    expect(() => connections.create(dataDir, profile({ name: 'a' }), settings)).toThrow(/nom/);
    expect(() => connections.create(dataDir, profile({ providerId: 'inconnu' }), settings)).toThrow(/Fournisseur/);
    expect(() => connections.create(dataDir, profile({ model: '' }), settings)).toThrow(/modèle ou un fournisseur/);
    const created = connections.create(dataDir, profile(), settings);
    expect(created.enabled).toBe(true);
    expect(created.maxSteps).toBe(6);
    expect(created.temperature).toBe(0.7);
    expect(created.model).toBe('modele-a');
    const defaults = connections.create(dataDir, profile({ name: 'Défauts', maxSteps: 99, temperature: 9 }), settings);
    expect(defaults.maxSteps).toBe(8);
    expect(defaults.temperature).toBe(0.2);
    const providerOnly = connections.create(dataDir, profile({ name: 'Par fournisseur', model: '', providerId: 'p1', enabled: false }), settings);
    expect(providerOnly.enabled).toBe(false);
    expect(connections.effectiveModel(providerOnly, settings.providers[0])).toBe('modele-p1');
    expect(() => connections.create(dataDir, profile({ name: 'MON PROFIL' }), settings)).toThrow(/déjà ce nom/);
    expect(connections.list(dataDir).map((row: any) => row.name)).toEqual(['Défauts', 'Mon profil', 'Par fournisseur']);
    expect(connections.get(dataDir, 'mon profil').id).toBe(created.id);
    expect(connections.get(dataDir, created.id).name).toBe('Mon profil');

    expect(() => connections.update(dataDir, 'absente', {}, settings)).toThrow(/introuvable/);
    expect(() => connections.update(dataDir, created.id, { providerId: 'inconnu' }, settings)).toThrow(/Fournisseur/);
    expect(() => connections.update(dataDir, created.id, { name: 'Défauts' }, settings)).toThrow(/déjà ce nom/);
    const updated = connections.update(dataDir, created.id, { model: 'modele-b', temperature: 1.234, maxSteps: 1 }, settings);
    expect(updated.model).toBe('modele-b');
    expect(updated.temperature).toBe(1.23);
    expect(updated.maxSteps).toBe(1);
    expect(() => connections.update(dataDir, created.id, { model: '' }, { ...settings, providers: [] })).toThrow(/modèle ou un fournisseur/);
    expect(updated.updatedAt).toBeTruthy();

    expect(connections.applyProfile(settings, null)).toBe(settings);
    const applied = connections.applyProfile(settings, { providerId: 'p1', model: '' });
    expect(applied.baseUrl).toBe('https://p1.test');
    expect(applied.apiKey).toBe('sk-p1');
    expect(applied.priceInputPerM).toBe(1);
    expect(applied.priceOutputPerM).toBe(2);
    expect(applied.forceLocal).toBe(true);
    expect(applied.agentModel).toBe('modele-p1');
    const appliedLocalModel = connections.applyProfile(settings, { providerId: 'p1', model: 'perso' });
    expect(appliedLocalModel.agentModel).toBe('perso');
    const fallback = connections.applyProfile({ baseUrl: 'https://defaut.test', apiKey: 'sk', providers: [{ id: 'p3', baseUrl: 'https://p3.test', apiKey: '' }] }, { providerId: 'p3', model: '' });
    expect(fallback.apiKey).toBe('sk');
    expect(fallback.agentModel).toBeUndefined();
    expect(() => connections.applyProfile(settings, { providerId: 'absent' })).toThrow(/Fournisseur/);

    expect(() => connections.remove(dataDir, 'inconnue')).toThrow(/introuvable/);
    expect(connections.remove(dataDir, 'Défauts')).toEqual({ ok: true });
    expect(connections.remove(dataDir, created.id)).toEqual({ ok: true });
    expect(connections.list(dataDir)).toHaveLength(1);
  });

  it('lit un fichier corrompu et applique la limite de dix connexions', () => {
    artifacts.writeText(connections.fileOf(dataDir), JSON.stringify({ connections: 'invalide' }));
    expect(connections.list(dataDir)).toEqual([]);
    artifacts.writeText(connections.fileOf(dataDir), JSON.stringify({
      connections: Array.from({ length: 10 }, (_, index) => ({ id: `c${index}`, name: `Profil ${index}`, model: 'm', maxSteps: 8, temperature: 0.2, enabled: true })),
    }));
    expect(() => connections.create(dataDir, profile({ name: 'Onzième' }), {})).toThrow(/Limite/);
    expect(connections.fileOf(dataDir)).toContain('connections.json');
  });
});
