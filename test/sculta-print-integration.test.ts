/* eslint-disable @typescript-eslint/no-explicit-any */
import { afterEach, describe, expect, it } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const scultaModule = require('../electron/sculta.cjs') as any;
const { readZipEntries } = require('../electron/extract.cjs') as any;

const tempDirs: string[] = [];

function tempDir(prefix = 'nexus-sculta-print-real-'): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
  tempDirs.push(dir);
  return dir;
}

function isFile(candidate: string): boolean {
  try {
    if (!fs.statSync(candidate).isFile()) return false;
    if (process.platform !== 'win32') fs.accessSync(candidate, fs.constants.X_OK);
    return true;
  } catch {
    return false;
  }
}

function searchPath(): string {
  const names = process.platform === 'win32' ? ['sculta-print.exe'] : ['sculta-print'];
  for (const raw of String(process.env.PATH || '').split(path.delimiter)) {
    const dir = raw.trim().replace(/^"|"$/g, '');
    if (!dir) continue;
    for (const name of names) {
      const candidate = path.join(dir, name);
      if (isFile(candidate)) return candidate;
    }
  }
  return '';
}

/** Cherche le vrai binaire sans jamais utiliser les faux CLI des tests unitaires. */
function locatePrintBinary(): { bin: string; reason: string } {
  const raw = String(process.env.NEXUS_SCULTA_PRINT_BIN || '').trim().replace(/^"|"$/g, '');
  if (raw) {
    const candidate = path.isAbsolute(raw) ? raw : path.resolve(raw);
    if (isFile(candidate)) return { bin: candidate, reason: '' };
    if (!raw.includes('/') && !raw.includes('\\')) {
      const found = searchPath();
      if (found) return { bin: found, reason: '' };
    }
    return { bin: '', reason: `NEXUS_SCULTA_PRINT_BIN pointe vers un binaire introuvable (${raw})` };
  }
  const found = searchPath();
  if (found) return { bin: found, reason: '' };
  if (process.platform === 'win32' && process.env.USERPROFILE) {
    const cargo = path.join(process.env.USERPROFILE, '.cargo', 'bin', 'sculta-print.exe');
    if (isFile(cargo)) return { bin: cargo, reason: '' };
  }
  if (process.platform === 'win32' && process.env.LOCALAPPDATA) {
    const fallback = path.join(process.env.LOCALAPPDATA, 'sculta', 'bin', 'sculta-print.exe');
    if (isFile(fallback)) return { bin: fallback, reason: '' };
  }
  return {
    bin: '',
    reason: 'binaire sculta-print introuvable dans PATH et NEXUS_SCULTA_PRINT_BIN non défini',
  };
}

const binary = locatePrintBinary();
const realBin = binary.bin;

if (!realBin) {
  console.warn(
    `[sculta-print réel] Test d’intégration ignoré : ${binary.reason}. ` +
    'Installez sculta-print (cargo build --release -p sculta-print) ou définissez ' +
    'NEXUS_SCULTA_PRINT_BIN vers le vrai binaire, puis relancez ' +
    'npm run test:integration:sculta-print.',
  );
}

function baseSettings(root: string) {
  return {
    allowedRoot: root,
    scultaEnabled: true,
    scultaPrintEnabled: true,
    scultaUnit: 'mm',
    scultaPrinter: 'bambu_a1',
    scultaMaterial: 'pla',
    obsidianEnabled: false,
  };
}

function createRealEngine() {
  return scultaModule.createSculta({
    env: { ...process.env, NEXUS_SCULTA_PRINT_BIN: realBin },
  });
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

const describeReal = realBin ? describe : describe.skip;

describeReal('sculta-print réel (intégration optionnelle)', () => {
  it('charge les profils réels d’imprimantes, matières et inserts', async () => {
    const engine = createRealEngine();
    const settings = baseSettings(tempDir());
    const profiles = await engine.printProfiles({ settings });
    expect(profiles.ok).toBe(true);
    expect(profiles.version).toMatch(/^\d+\.\d+\.\d+/);
    expect(profiles.printers.length).toBeGreaterThanOrEqual(18);

    const a1 = profiles.printers.find((row: any) => row.id === 'bambu_a1');
    expect(a1).toBeTruthy();
    expect(a1.build_volume_mm).toEqual([256, 256, 256]);
    expect(a1.multi_material_slots).toBe(4);
    expect(profiles.printers.find((row: any) => row.id === 'bambu_x1c')?.multi_material_slots).toBe(16);
    expect(profiles.materials.some((row: any) => String(row.id).toLowerCase() === 'pla')).toBe(true);
    expect(profiles.materials.some((row: any) => String(row.id).toLowerCase() === 'petg')).toBe(true);
    expect(profiles.heatInserts.some((row: any) => /^m3/i.test(String(row.id)))).toBe(true);
  }, 60_000);

  it('exporte un 3MF multi-couleur avec une pièce modificateur', async () => {
    const engine = createRealEngine();
    const root = tempDir();
    const settings = baseSettings(root);
    const code = [
      'units("mm")',
      'base = box(20, 20, 5) | mat("bleu", color=(0.2, 0.3, 0.8))',
      'logo = box(5, 5, 1) | mat("rouge", color=(0.9, 0.2, 0.2))',
    ].join('\n');

    const exported = await engine.printExport({
      code,
      format: '3mf',
      path: 'impression/multi.3mf',
      modifiers: ['logo'],
      settings,
    });
    expect(exported).toMatchObject({
      ok: true,
      format: '3mf',
      multiColor: true,
      colorSlots: 2,
      parts: 2,
      modifiers: ['logo'],
    });
    expect(exported.printer).toBe('bambu_a1');
    expect(String(exported.material).toLowerCase()).toBe('pla');
    expect(exported.colors).toEqual(expect.arrayContaining(['#334DCC', '#E63333']));
    expect(exported.sizeMm).toEqual([20, 20, 5]);

    const file = path.join(root, 'impression', 'multi.3mf');
    expect(fs.existsSync(file)).toBe(true);
    const entries = readZipEntries(fs.readFileSync(file)) as Map<string, Buffer>;
    for (const entry of [
      '3D/3dmodel.model',
      'Metadata/model_settings.config',
      'Metadata/Slic3r_PE_model.config',
      'Metadata/project_settings.config',
    ]) {
      expect(entries.has(entry)).toBe(true);
    }

    const model = entries.get('3D/3dmodel.model')?.toString('utf8') || '';
    expect(model).toContain('unit="millimeter"');
    expect(model).toContain('<basematerials id="1">');
    expect(model).toContain('<m:colorgroup id="2">');
    expect(model).toContain('name="bleu"');
    expect(model).toContain('name="rouge"');
    for (const color of exported.colors) {
      expect(model).toMatch(new RegExp(color, 'i'));
    }

    const modelSettings = entries.get('Metadata/model_settings.config')?.toString('utf8') || '';
    expect(modelSettings).toContain('subtype="normal_part"');
    expect(modelSettings).toContain('subtype="modifier_part"');
    const modifierPart = modelSettings.match(/<part\b[^>]*subtype="modifier_part"[^>]*>[\s\S]*?<\/part>/)?.[0] || '';
    expect(modifierPart).toContain('value="logo_slot2"');
    expect(modifierPart).toContain('key="extruder" value="2"');
    const normalPart = modelSettings.match(/<part\b[^>]*subtype="normal_part"[^>]*>[\s\S]*?<\/part>/)?.[0] || '';
    expect(normalPart).toContain('value="base_slot1"');
    expect(normalPart).toContain('key="extruder" value="1"');

    const prusa = entries.get('Metadata/Slic3r_PE_model.config')?.toString('utf8') || '';
    expect(prusa).toContain('value="ParameterModifier"');
    expect(prusa).toContain('value="ModelPart"');

    const project = JSON.parse(entries.get('Metadata/project_settings.config')?.toString('utf8') || '{}');
    expect(project.printer_id).toBe('bambu_a1');
    expect(project.filament_colour).toHaveLength(2);
    expect(project.filament_colour.map((color: string) => color.toUpperCase())).toEqual(
      expect.arrayContaining(['#334DCC', '#E63333']),
    );
  }, 120_000);
});
