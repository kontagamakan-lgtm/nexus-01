import { createRequire } from 'node:module';
import { describe, expect, it } from 'vitest';

const require = createRequire(import.meta.url);
const routing = require('../electron/routing.cjs') as {
  pickModels: (
    models: { id: string; weight: number }[],
    limit: number,
    random?: () => number,
  ) => { id: string; weight: number }[];
  estimateCategory: (prompt: string) => string;
  isLocalModel: (model: Record<string, unknown>) => boolean;
  preferRemoteModels: <T extends Record<string, unknown>>(models: T[]) => T[];
};

const models = [
  { id: 'a', weight: 3 },
  { id: 'b', weight: 1 },
  { id: 'c', weight: 1 },
  { id: 'd', weight: 0.2 },
  { id: 'e', weight: 0.1 },
];

function mulberry32(seed: number) {
  let state = seed;
  return () => {
    state |= 0;
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

describe('pickModels', () => {
  it('renvoie tous les modèles quand la limite suffit', () => {
    expect(routing.pickModels(models.slice(0, 3), 6)).toHaveLength(3);
  });

  it('respecte la limite sans doublon', () => {
    const picked = routing.pickModels(models, 2);
    expect(picked).toHaveLength(2);
    expect(new Set(picked.map((m) => m.id)).size).toBe(2);
  });

  it('ne prive jamais un modèle de tirage', () => {
    const random = mulberry32(7);
    const seen = new Set<string>();
    for (let round = 0; round < 300; round += 1) {
      for (const model of routing.pickModels(models, 2, random)) seen.add(model.id);
    }
    expect(seen.size).toBe(models.length);
  });

  it('favorise le poids le plus fort sans exclure les autres', () => {
    const random = mulberry32(11);
    const counts: Record<string, number> = {};
    for (let round = 0; round < 4000; round += 1) {
      for (const model of routing.pickModels(models, 1, random)) {
        counts[model.id] = (counts[model.id] ?? 0) + 1;
      }
    }
    expect(counts.a).toBeGreaterThan(counts.b);
    expect(counts.d).toBeGreaterThan(0);
  });

  it('gère une liste vide', () => {
    expect(routing.pickModels([], 3)).toEqual([]);
  });
});

describe('preferRemoteModels', () => {
  const remote = { id: 'k1', name: 'Solar Mini', api_model: 'upstage/solar-mini-4-5-free', provider: 'Kilo Code' };
  const local = { id: 'l1', name: 'Qwen local', api_model: 'hf:qwen/local', provider: 'Fournisseur local' };

  it('écarte un modèle local quand un modèle distant est actif', () => {
    expect(routing.isLocalModel(local)).toBe(true);
    expect(routing.isLocalModel(remote)).toBe(false);
    expect(routing.preferRemoteModels([remote, local])).toEqual([remote]);
  });

  it('garde le modèle local quand aucun modèle distant n’est actif', () => {
    expect(routing.preferRemoteModels([local])).toEqual([local]);
    expect(routing.preferRemoteModels([])).toEqual([]);
  });
});

describe('estimateCategory', () => {
  it('reconnaît le code', () => {
    expect(routing.estimateCategory('Écris une fonction Python avec des tests')).toBe('code');
  });

  it('reconnaît les mathématiques', () => {
    expect(routing.estimateCategory('Résous cette équation et calcule la probabilité')).toBe('math');
  });

  it('reconnaît le créatif', () => {
    expect(routing.estimateCategory('Rédige un poème court')).toBe('creatif');
  });

  it('reconnaît l’analyse', () => {
    expect(routing.estimateCategory('Compare ces deux stratégies et donne ton avis')).toBe(
      'analyse',
    );
  });

  it('retombe sur général', () => {
    expect(routing.estimateCategory('Bonjour')).toBe('general');
  });
});
