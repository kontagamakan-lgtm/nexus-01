/* eslint-disable @typescript-eslint/no-explicit-any */
import { createRequire } from 'node:module';
import { describe, expect, it } from 'vitest';

const require = createRequire(import.meta.url);
const scoring = require('../electron/scoring.cjs') as any;

describe('scoring étendu', () => {
  it('lit les verdicts du juge avec tous les cas limites', () => {
    expect(scoring.extractJson(42)).toBeNull();
    expect(scoring.extractJson('sans objet')).toBeNull();
    expect(scoring.extractJson('{ mauvais json }')).toBeNull();
    expect(scoring.extractJson('avant {"scores":[]} après')).toEqual({ scores: [] });
    expect(scoring.parseJudge('{"scores":[null,{"index":1,"score":50},{"index":2,"score":"abc"}]}', 2)).toBeNull();
    expect(scoring.parseJudge('{"scores":[{"id":1,"score":150},{"model":2,"score":-20}]}', 2)?.get(1)).toBe(1);
    expect(scoring.parseJudge('{"scores":[{"index":2,"score":30}]}', 2)).toBeNull();
    expect(scoring.parseJudge('{"scores":"x"}', 2)).toBeNull();
  });

  it('extrait les scripts Sculta sous toutes leurs formes', () => {
    expect(scoring.extractScultaScript('')).toBe('');
    expect(scoring.extractScultaScript(42)).toBe('');
    expect(scoring.extractScultaScript('```sculta\ncube 10;\n```')).toBe('cube 10;');
    expect(scoring.extractScultaScript('```SCULTA-PIPE\nbox(1,2,3);\n```')).toBe('box(1,2,3);');
    expect(scoring.extractScultaScript('```js\nconst x = cube(10);\n```')).toBe('const x = cube(10);');
    expect(scoring.extractScultaScript('```texte\nbonjour\n```')).toBe('');
    expect(scoring.extractScultaScript('resultat = cube(10);\nautre = 2;')).toContain('resultat = cube(10);');
    expect(scoring.extractScultaScript('texte sans script')).toBe('');
    expect(scoring.extractScultaScript('```\nsphere(5);\n```')).toBe('sphere(5);');
  });

  it('lit les dimensions cibles et les unités', () => {
    expect(scoring.parseTargetDimensions(null)).toBeNull();
    expect(scoring.parseTargetDimensions('   ')).toBeNull();
    expect(scoring.parseTargetDimensions('20 x 30 x 40 mm')).toEqual([20, 30, 40]);
    expect(scoring.parseTargetDimensions('2 x 3 x 4 cm', 'mm')).toEqual([20, 30, 40]);
    expect(scoring.parseTargetDimensions('20 par 30 par 40')).toEqual([20, 30, 40]);
    expect(scoring.parseTargetDimensions('20 x 30 x 40', 'in')).toEqual([20, 30, 40]);
    expect(scoring.parseTargetDimensions('10*20*30 cm')).toEqual([100, 200, 300]);
    expect(scoring.parseTargetDimensions('cube de 2 cm', 'mm')).toEqual([20, 20, 20]);
    expect(scoring.parseTargetDimensions('cube 25')).toEqual([25, 25, 25]);
    expect(scoring.parseTargetDimensions('cube 0')).toBeNull();
    expect(scoring.parseTargetDimensions('rien à voir')).toBeNull();
    expect(scoring.parseTargetDimensions('0 x 0 x 0')).toBeNull();
    expect(scoring.parseTargetDimensions('2 x 4 x 6', 'unite-inconnue')).toEqual([2, 4, 6]);
  });

  it('mesure la géométrie d’une pièce et ses défauts', () => {
    const perfect = scoring.geometricMetrics({
      unit: 'mm',
      parts: { cube: { watertight: true, size: [10, 10, 10], volume: 1000 } },
    });
    expect(perfect).toMatchObject({ watertight: true, dimensions: [10, 10, 10], score: 0.98 });
    expect(perfect.defects).toEqual([]);

    const flawed = scoring.geometricMetrics(
      {
        warnings: ['avertissement'],
        parts: {
          piece: {
            watertight: false,
            boundary_edges: 2,
            non_manifold_edges: 1,
            degenerate_faces: 3,
            nan_verts: 1,
            consistent_winding: false,
            volume: -1,
            bbox_min: [0, 0, 0],
            bbox_max: [10, 20, 30],
          },
          autre: { watertight: true, size: [5, -1, 5], volume: 1 },
        },
      },
      { unit: 'cm', targetDimensions: [10, 20, 30] },
    );
    expect(flawed.watertight).toBe(false);
    expect(flawed.dimensions).toBeNull();
    expect(flawed.defects.length).toBeGreaterThan(4);
    expect(flawed.dimensionError).toBeGreaterThan(0);
    expect(flawed.score).toBeLessThan(0.4);

    const empty = scoring.geometricMetrics(null, { targetDimensions: [1, 2, 3] });
    expect(empty).toMatchObject({ scriptFound: true, evaluated: true, score: 0.08, dimensionError: 1 });
    const failed = scoring.geometricMetrics({ ok: false, error: 'échec', warnings: 'pas un tableau' }, {});
    expect(failed).toMatchObject({ evaluated: false, score: 0.02, error: 'échec' });
    const notObject = scoring.geometricMetrics({ ok: true, parts: [] });
    expect(notObject.score).toBe(0.08);
    const multiBbox = scoring.geometricMetrics({
      parts: {
        a: { watertight: true, bbox_min: [1, 2, 3], bbox_max: [4, 6, 9], volume: 10 },
        b: { watertight: true, bbox_min: [2, 1, 0], bbox_max: [8, 5, 12], volume: 20 },
      },
    });
    expect(multiBbox.dimensions).toEqual([7, 5, 12]);
    const badSizes = scoring.geometricMetrics({
      parts: { a: { watertight: true, size: [1, 2], volume: 1 } },
    });
    expect(badSizes.dimensions).toBeNull();
    expect(scoring.geometricScore({ parts: { a: { watertight: true, size: [1, 1, 1] } } })).toBeGreaterThan(0.5);
  });

  it('construit une mesure d’échec géométrique', () => {
    expect(scoring.geometricFailure('', {})).toMatchObject({ defects: [], score: 0.02, scriptFound: false });
    const custom = scoring.geometricFailure('Script invalide', {
      scriptFound: true,
      score: 150,
      error: 'x'.repeat(700),
      unit: 'cm',
      targetDimensions: [1, 2, 3],
    });
    expect(custom.scriptFound).toBe(true);
    expect(custom.score).toBe(0.98);
    expect(custom.error).toHaveLength(600);
    expect(custom.dimensionError).toBe(1);
    expect(custom.unit).toBe('cm');
  });
});
