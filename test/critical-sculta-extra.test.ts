/* eslint-disable @typescript-eslint/no-explicit-any */
import { afterEach, describe, expect, it } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const scultaModule = require('../electron/sculta.cjs') as any;

const tempDirs: string[] = [];

function tempDir(): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'nexus-sculta-extra-'));
  tempDirs.push(dir);
  return dir;
}

afterEach(() => {
  for (const dir of tempDirs.splice(0)) {
    try {
      fs.rmSync(dir, { recursive: true, force: true });
    } catch {
      // Déjà supprimé.
    }
  }
});

describe('Sculta : nettoyage, extraction et validations', () => {
  it('nettoie les unités, formats, scripts, observations et matières', () => {
    expect(scultaModule.cleanUnit('')).toBe('mm');
    expect(scultaModule.cleanUnit('CM')).toBe('cm');
    expect(scultaModule.cleanUnit('pouce')).toBe('mm');
    expect(scultaModule.cleanUnit('in', 'mm')).toBe('in');
    expect(scultaModule.cleanFormat('STL')).toBe('stl');
    expect(() => scultaModule.cleanFormat('pdf')).toThrow(/Format Sculta/);

    expect(scultaModule.cleanPrintId('')).toBe('');
    expect(scultaModule.cleanPrintId('bambu-a1')).toBe('bambu-a1');
    expect(() => scultaModule.cleanPrintId('nom invalide')).toThrow(/invalide/);
    expect(() => scultaModule.cleanPrintId('bad!', 'Imprimante')).toThrow(/Imprimante/);
    expect(scultaModule.cleanPrintFormat('3MF')).toBe('3mf');
    expect(() => scultaModule.cleanPrintFormat('png')).toThrow(/impression 3D/);

    expect(scultaModule.cleanPrintModifiers(undefined)).toEqual([]);
    expect(scultaModule.cleanPrintModifiers(null)).toEqual([]);
    expect(scultaModule.cleanPrintModifiers('')).toEqual([]);
    expect(() => scultaModule.cleanPrintModifiers('texte')).toThrow(/Liste/);
    expect(scultaModule.cleanPrintModifiers([' a ', '', 'a', 'b-2', 'a'])).toEqual(['a', 'b-2']);
    expect(() => scultaModule.cleanPrintModifiers(['1interdit'])).toThrow(/modificateur/);
    expect(scultaModule.cleanPrintModifiers(Array(25).fill('piece'))).toEqual(['piece']);

    const materials = scultaModule.extractPrintMaterials(
      [
        'mat("rouge", color=(1, 0.5, 0.25))',
        'mat("rouge", color=(0, 0, 0))',
        'mat("", color=(0, 0, 0))',
        'mat("sanscouleur")',
        'mat("borne", color=(-1, 2, 0.5))',
        'mat(\'simple\', color=(0.2,0.4,0.6))',
      ].join('\n'),
    );
    expect(materials).toEqual([
      { id: 'rouge', color: '#FF8040' },
      { id: 'sanscouleur', color: null },
      { id: 'borne', color: null },
      { id: 'simple', color: '#336699' },
    ]);

    expect(scultaModule.parseJsonOutput('')).toBeNull();
    expect(scultaModule.parseJsonOutput('"texte"')).toBe('texte');
    expect(scultaModule.parseJsonOutput('progression\n{"ok":true}\nfin')).toEqual({ ok: true });
    expect(scultaModule.parseJsonOutput('progression\n[1,2]\nfin')).toEqual([1, 2]);
    expect(scultaModule.parseJsonOutput('aucun objet')).toBeNull();
    expect(scultaModule.parseJsonOutput('{invalide}')).toBeNull();
    expect(scultaModule.parseJsonOutput('}{')).toBeNull();

    expect(scultaModule.compactObservation([], '  brut  ')).toEqual({
      ok: true,
      elapsedMs: null,
      parts: {},
      diff: '',
      warnings: [],
      text: 'brut',
    });
    expect(
      scultaModule.compactObservation(
        {
          ok: false,
          elapsed_ms: 42,
          parts: { cube: { volume: 12, couleur: 'rouge' }, brut: 7 },
          diff: 'x'.repeat(5000),
          warnings: [1, 'avertissement'],
          text: '  texte  ',
        },
        '',
      ),
    ).toEqual({
      ok: false,
      elapsedMs: 42,
      parts: { cube: { volume: 12 }, brut: 7 },
      diff: 'x'.repeat(4000),
      warnings: ['1', 'avertissement'],
      text: 'texte',
    });
    expect(scultaModule.compactObservation({ parts: [], warnings: 'non' }).text).toBe('');

    expect(scultaModule.cleanScript('  box(1, 1, 1)  ')).toBe('box(1, 1, 1)');
    expect(() => scultaModule.cleanScript(42)).toThrow(/obligatoire/);
    expect(() => scultaModule.cleanScript('   ')).toThrow(/vide/);
    expect(() => scultaModule.cleanScript('a'.repeat(20001))).toThrow(/dépasse/);
    expect(() => scultaModule.cleanScript('box\0(1)')).toThrow(/interdit/);
  });

  it('refuse les entrées invalides sans lancer de CLI', async () => {
    const root = tempDir();
    const sculta = scultaModule.createSculta({ bin: 'sculta-absente-test', env: {} });
    const base = { scultaEnabled: true, allowedRoot: root, scultaPrintEnabled: true };
    const enabled = { scultaEnabled: true, allowedRoot: root };

    await expect(sculta.evalScript({ settings: {}, code: 'box(1,1,1)' })).rejects.toThrow(/désactivé/);
    await expect(sculta.evalScript({ settings: base, code: 123 })).rejects.toThrow(/obligatoire/);
    await expect(sculta.evalScript({ settings: base, code: 'load("/etc/passwd")' })).rejects.toThrow(
      /dossier autorisé/,
    );
    await expect(sculta.evalScript({ settings: base, code: 'load(foo)' })).rejects.toThrow(/chemin/);
    await expect(sculta.evalScript({ settings: base, code: 'load("a.txt")' })).rejects.toThrow();
    await expect(sculta.evalScript({ settings: base, code: 'box(1,1,1)' })).rejects.toThrow();
    await expect(sculta.lintScript({ settings: {}, code: 'box(1,1,1)' })).rejects.toThrow(/désactivé/);
    await expect(sculta.lintScript({ settings: base, code: 'box(1,1,1)' })).rejects.toThrow();
    await expect(sculta.spec('', { settings: {} })).rejects.toThrow(/désactivé/);
    await expect(sculta.spec('inconnu', { settings: enabled })).rejects.toThrow(/Sujet/);
    await expect(sculta.spec('', { settings: enabled })).rejects.toThrow();

    await expect(sculta.exportModel({ settings: {}, code: 'box(1,1,1)', format: 'stl', path: 'a.stl' })).rejects.toThrow(
      /désactivé/,
    );
    await expect(sculta.exportModel({ settings: enabled, code: 'box(1,1,1)', format: 'pdf', path: 'a.pdf' })).rejects.toThrow(
      /Format Sculta/,
    );
    await expect(sculta.exportModel({ settings: enabled, code: 'box(1,1,1)', format: 'stl', path: '' })).rejects.toThrow(
      /Chemin d’export/,
    );
    await expect(sculta.exportModel({ settings: enabled, code: 'box(1,1,1)', format: 'stl', path: '-a.stl' })).rejects.toThrow(
      /Chemin d’export/,
    );
    await expect(sculta.exportModel({ settings: enabled, code: 'box(1,1,1)', format: 'stl', path: 'a.txt' })).rejects.toThrow(
      /extension/,
    );
    await expect(sculta.exportModel({ settings: enabled, code: 'box(1,1,1)', format: 'stl', path: 'a.stl' })).rejects.toThrow();
    await expect(sculta.exportModel({ settings: enabled, code: 'box(1,1,1)', format: 'step', path: 'a.stp' })).rejects.toThrow();

    await expect(sculta.tx({ settings: {}, action: 'checkpoint' })).rejects.toThrow(/désactivé/);
    await expect(sculta.tx({ settings: enabled, action: 'inconnue' })).rejects.toThrow(/action/i);
    await expect(sculta.tx({ settings: enabled, action: 'checkpoint' })).rejects.toThrow();
    await expect(sculta.studioRun({ settings: {}, code: 'box(1,1,1)' })).rejects.toThrow();
    await expect(sculta.studioRun({ settings: {}, code: 123 })).rejects.toThrow(/obligatoire/);

    await expect(sculta.printProfiles({ settings: {} })).rejects.toThrow(/désactivé/);
    await expect(sculta.printProfiles({ settings: enabled })).rejects.toThrow(/désactivé/);
    await expect(sculta.printCheck({ settings: {}, code: 'box(1,1,1)' })).rejects.toThrow(/désactivé/);
    await expect(sculta.printOrient({ settings: {}, code: 'box(1,1,1)' })).rejects.toThrow(/désactivé/);
    await expect(sculta.printExport({ settings: {}, code: 'box(1,1,1)' })).rejects.toThrow(/désactivé/);
    await expect(sculta.printCheck({ settings: enabled, code: 'box(1,1,1)' })).rejects.toThrow(/sculta-print/);

    await expect(sculta.test({})).rejects.toThrow(/introuvable/);
    const invalidBin = scultaModule.createSculta({ bin: 'sculta\ninvalide', env: {} });
    const result = await invalidBin.runCli(['--version'], { quiet: true });
    expect(result.ok).toBe(false);
    await expect(sculta.runCli(['mauvais\nargument'])).rejects.toThrow(/Argument/);
    const missing = await sculta.runCli(['--version'], { quiet: true });
    expect(missing.ok).toBe(false);
  });
});
