// @vitest-environment node
/* eslint-disable @typescript-eslint/no-explicit-any */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import {
  buildViewerParts,
  dataUrlToArrayBuffer,
  describePartDefect,
  describePartMeasure,
  detectModelFormat,
  formatPartNumber,
  inspectGlb,
  MODEL_FILE_ACCEPT,
  modelFormatNote,
  prepareGlbForLocalViewer,
  supportsWebGL2,
  validateLocalFile,
} from '../src/lib/model-viewer';
import { buildEvolutionMapData } from '../src/lib/evolution-map';
import { buildExternalUriGlb, buildTexturedGlb, buildTriangleGlb, wrapGlb } from './helpers/glb';

function readGlbJson(buffer: ArrayBuffer): Record<string, any> {
  const length = new DataView(buffer).getUint32(12, true);
  return JSON.parse(
    new TextDecoder('utf-8').decode(new Uint8Array(buffer, 20, length)).replace(/\0+/g, '').trim(),
  );
}

describe('visualiseur 3D local : aides pures', () => {
  it('détecte les formats et borne les fichiers locaux', () => {
    expect(detectModelFormat('piece.GLB')).toBe('glb');
    expect(detectModelFormat('piece.stl?x=1')).toBe('stl');
    expect(detectModelFormat('piece.obj')).toBe('obj');
    expect(detectModelFormat('piece.3mf')).toBe('3mf');
    expect(detectModelFormat('piece.step')).toBeNull();
    expect(MODEL_FILE_ACCEPT).toBe('.glb,.stl,.obj,.3mf');
    expect(modelFormatNote('glb')).toContain('URI externes sont refusées');
    expect(modelFormatNote('stl')).toContain('sans couleur ni unité');
    expect(modelFormatNote('obj')).toContain('MTL non chargés');
    expect(modelFormatNote('3mf')).toContain('référence');

    expect(validateLocalFile({ name: 'piece.glb', size: 100 })).toEqual({ format: 'glb', error: '' });
    expect(validateLocalFile({ name: 'piece.exe', size: 100 }).error).toMatch(/Format non pris en charge/);
    expect(validateLocalFile({ name: 'piece.glb', size: 0 }).error).toMatch(/vide/);
    expect(validateLocalFile({ name: 'piece.glb', size: 17 * 1024 * 1024 }).error).toMatch(/16 Mo maximum/);
  });

  it('convertit un data URL borné en ArrayBuffer', () => {
    const bytes = new Uint8Array(
      dataUrlToArrayBuffer(`data:model/gltf-binary;base64,${Buffer.from([1, 2, 3]).toString('base64')}`),
    );
    expect(Array.from(bytes)).toEqual([1, 2, 3]);
    expect(() => dataUrlToArrayBuffer('data:model/gltf-binary;base64,AAAA', 2)).toThrow(/trop volumineux/);
    expect(() => dataUrlToArrayBuffer('https://exemple.test/piece.glb')).toThrow(/invalides/);
    expect(() => dataUrlToArrayBuffer('data:text/plain;base64,@@@')).toThrow(/illisible/);
  });

  it('inspecte un GLB glTF 2 et refuse les URI externes', () => {
    const info = inspectGlb(buildTriangleGlb('atelier'));
    expect(info.version).toBe(2);
    expect(info.meshCount).toBe(1);
    expect(info.nodeNames).toContain('atelier');
    expect(info.animationCount).toBe(0);
    expect(info.extensions).toEqual([]);
    expect(() => inspectGlb(buildExternalUriGlb())).toThrow(/URI externe refusée/);
    expect(() => inspectGlb(new ArrayBuffer(4))).toThrow(/invalide ou tronqué/);
    const invalidMagic = new Uint8Array(buildTriangleGlb());
    invalidMagic[0] = 0;
    expect(() => inspectGlb(invalidMagic.buffer)).toThrow(/signature glTF absente/);
    const badVersion = new Uint8Array(buildTriangleGlb());
    new DataView(badVersion.buffer).setUint32(4, 1, true);
    expect(() => inspectGlb(badVersion.buffer)).toThrow(/glTF 2 attendu/);
    const dataUri = wrapGlb({
      asset: { version: '2.0' },
      buffers: [{ byteLength: 0, uri: 'data:application/octet-stream;base64,AAAA' }],
    });
    expect(inspectGlb(dataUri).version).toBe(2);
  });

  it('convertit les textures GLB embarquées en data URL locale sans blob', () => {
    const original = buildTriangleGlb('piece');
    const untouched = prepareGlbForLocalViewer(original);
    expect(untouched.imageCount).toBe(0);
    expect(untouched.buffer).toBe(original);
    const prepared = prepareGlbForLocalViewer(buildTexturedGlb('texture'));
    expect(prepared.imageCount).toBe(1);
    expect(prepared.convertedTextures).toBe(1);
    expect(prepared.skippedTextures).toBe(0);
    const json = readGlbJson(prepared.buffer);
    expect(json.images[0].uri).toMatch(/^data:image\/png;base64,/);
    expect(json.images[0].bufferView).toBeUndefined();
    expect(json.materials[0].pbrMetallicRoughness.baseColorFactor).toEqual([0.1, 0.7, 0.9, 1]);
    expect(json.materials[0].pbrMetallicRoughness.baseColorTexture).toEqual({ index: 0 });
    expect(inspectGlb(prepared.buffer).meshCount).toBe(1);
  });

  it('ignore une texture non raster et garde la géométrie et les couleurs', () => {
    const unsafe = wrapGlb({
      asset: { version: '2.0' },
      images: [{ uri: 'data:image/svg+xml;base64,PHN2Zy8+' }],
      textures: [{ source: 0 }],
      materials: [{
        pbrMetallicRoughness: {
          baseColorFactor: [0.2, 0.4, 0.6, 1],
          baseColorTexture: { index: 0 },
        },
      }],
    });
    const prepared = prepareGlbForLocalViewer(unsafe);
    expect(prepared.skippedTextures).toBe(1);
    expect(prepared.convertedTextures).toBe(0);
    const json = readGlbJson(prepared.buffer);
    expect(json.images[0].uri).toBeUndefined();
    expect(json.materials[0].pbrMetallicRoughness.baseColorTexture).toBeUndefined();
    expect(json.materials[0].pbrMetallicRoughness.baseColorFactor).toEqual([0.2, 0.4, 0.6, 1]);
  });

  it('garde le visualiseur sans couplage auto-évolution ni écriture de fichier', () => {
    const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
    const walk = (dir: string): string[] =>
      fs.readdirSync(path.join(root, dir), { withFileTypes: true }).flatMap((entry) => {
        const rel = path.join(dir, entry.name);
        return entry.isDirectory() ? walk(rel) : /\.(ts|tsx)$/.test(entry.name) ? [rel] : [];
      });
    const files = [
      ...walk('src/components/model-viewer'),
      ...walk('src/components/evolution-map'),
      'src/components/agent/StudioViewer.tsx',
      'src/components/EvolutionMap3D.tsx',
      'src/lib/model-viewer.ts',
      'src/lib/evolution-map.ts',
    ];
    const source = files.map((file) => fs.readFileSync(path.join(root, file), 'utf8')).join('\n');
    for (const pattern of [
      /window\.nexus/,
      /from\s+['"][^'"]*\/ipc['"]/,
      /\b(?:writeFile|writeFileSync|appendFile|appendFileSync)\s*\(/,
      /\b(?:traces|metrics|audit)\./,
      /core-evolution|evolution-signals|evolution-settings|evolution-effects/,
      /\bfetch\s*\(|XMLHttpRequest|sendBeacon/,
    ]) {
      expect(pattern.test(source), String(pattern)).toBe(false);
    }
  });

  it('met en forme les mesures Sculta sans calculer volume ni étanchéité', () => {
    expect(describePartDefect({ watertight: true, non_manifold_edges: 0 })).toBe('Défaut : aucun (étanche)');
    const defect = describePartDefect({
      watertight: false,
      non_manifold_edges: 3,
      boundary_edges: 1,
      degenerate_faces: 2,
    });
    expect(defect).toContain('non étanche');
    expect(defect).toContain('3 arête(s) non-manifold');
    expect(defect).toContain('1 arête(s) de bord');
    expect(defect).toContain('2 face(s) dégénérée(s)');
    expect(describePartDefect(undefined)).toBe('Défaut : non fourni par Sculta');
    expect(describePartMeasure({ size: [10, 20, 5], volume: 1000, surface_area: 600 }, 'mm')).toBe(
      'Mesure : Taille 10 × 20 × 5 mm · Volume 1000 mm³ · Surface 600 mm²',
    );
    expect(describePartMeasure({ size: [1, 1, 1], watertight: true }, 'cm')).toBe('Mesure : Taille 1 × 1 × 1 cm');
    expect(describePartMeasure({}, 'mm')).toBe('Mesure : non fournie par Sculta');
    expect(formatPartNumber([1.5, 2])).toBe('1.5 × 2');
    const rows = buildViewerParts({
      piece: { watertight: false, size: [2, 3, 4], volume: 24, non_manifold_edges: 2 },
    }, 'cm');
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ name: 'piece', watertight: false, volume: '24 cm³', size: '2 × 3 × 4 cm' });
    expect(rows[0].defect).toContain('2 arête(s) non-manifold');
  });

  it('signale WebGL 2 indisponible hors navigateur', () => {
    expect(supportsWebGL2()).toBe(false);
  });
});

describe('carte 3D de l’évolution : données en lecture seule', () => {
  it('copie et borne les statistiques sans modifier les entrées', () => {
    const generations: any[] = [
      { id: 'g1', generation: 1, fitness: 140, mutations: [{ type: 'mutation' }, { type: 'selection' }], population: 4, created_at: '' },
      { id: 'g2', generation: 2, fitness: -5, mutations: [], population: 4, created_at: '' },
    ];
    const models: any[] = [
      { id: 'm1', name: 'Alpha', avg_score: 0.82, color: '#22d3ee', status: 'active' },
      { id: 'm2', name: 'Beta', avg_score: 55, color: 'rouge', status: 'inactive' },
    ];
    const before = JSON.stringify({ generations, models });
    const state: any = { name: 'Nexus', generation: 3, fitness: 78.5, tasks_processed: 12, genome: {}, updated_at: '' };
    const data = buildEvolutionMapData(generations, models, state);
    expect(data.generations).toEqual([
      { generation: 1, label: 'G1', fitness: 100, mutations: 2 },
      { generation: 2, label: 'G2', fitness: 0, mutations: 0 },
    ]);
    expect(data.models[0]).toMatchObject({ name: 'Alpha', score: 0.82, color: '#22d3ee', status: 'active' });
    expect(data.models[1].score).toBeCloseTo(0.55);
    expect(data.models[1].color).toMatch(/^#[0-9a-f]{6}$/i);
    expect(data.current).toEqual({ generation: 3, fitness: 78.5 });
    expect(JSON.stringify({ generations, models })).toBe(before);
    expect(buildEvolutionMapData(undefined, undefined, null)).toEqual({ generations: [], models: [], current: null });
  });
});
