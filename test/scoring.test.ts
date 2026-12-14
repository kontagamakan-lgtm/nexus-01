import { createRequire } from 'node:module';
import { describe, expect, it } from 'vitest';

const require = createRequire(import.meta.url);
const scoring = require('../electron/scoring.cjs') as {
  heuristicScores: (
    items: { model_id: string; latency_ms: number; output: string }[],
  ) => { model_id: string; score: number; source: string }[];
  parseJudge: (text: string, count: number) => Map<number, number> | null;
  judgePrompt: (
    prompt: string,
    answers: { name: string; output: string }[],
  ) => { role: string; content: string }[];
  extractJson: (text: string) => unknown;
};

const items = [
  { model_id: 'rapide', latency_ms: 200, output: 'x'.repeat(1800) },
  { model_id: 'lent', latency_ms: 3200, output: 'ok.' },
];

describe('heuristicScores', () => {
  it('renvoie un score par réponse, dans la plage annoncée', () => {
    const scores = scoring.heuristicScores(items);
    expect(scores).toHaveLength(2);
    for (const row of scores) {
      expect(row.score).toBeGreaterThanOrEqual(0.05);
      expect(row.score).toBeLessThanOrEqual(0.98);
      expect(row.source).toBe('heuristique');
    }
  });

  it('pénalise une réponse lente et courte', () => {
    const scores = scoring.heuristicScores(items);
    const rapide = scores.find((row) => row.model_id === 'rapide');
    const lent = scores.find((row) => row.model_id === 'lent');
    expect(rapide && lent && rapide.score > lent.score).toBe(true);
  });

  it('accepte une liste vide', () => {
    expect(scoring.heuristicScores([])).toEqual([]);
  });
});

describe('parseJudge', () => {
  it('lit un verdict valide entouré de texte', () => {
    const verdict = scoring.parseJudge(
      'Voici mon verdict : {"scores":[{"index":1,"score":90},{"index":2,"score":40}]} fin.',
      2,
    );
    expect(verdict?.get(1)).toBe(0.9);
    expect(verdict?.get(2)).toBe(0.4);
  });

  it('refuse un verdict incomplet', () => {
    expect(scoring.parseJudge('{"scores":[{"index":1,"score":90}]}', 2)).toBeNull();
  });

  it('refuse un index hors plage', () => {
    expect(
      scoring.parseJudge('{"scores":[{"index":0,"score":90},{"index":2,"score":40}]}', 2),
    ).toBeNull();
  });

  it('refuse un JSON absent', () => {
    expect(scoring.parseJudge('je ne sais pas', 2)).toBeNull();
  });
});

describe('judgePrompt', () => {
  it('nomme les modèles et demande le format JSON', () => {
    const messages = scoring.judgePrompt('Question ?', [
      { name: 'Alpha', output: 'A' },
      { name: 'Beta', output: 'B' },
    ]);
    expect(messages).toHaveLength(2);
    const user = messages[1].content;
    expect(user).toContain('Alpha');
    expect(user).toContain('Beta');
    expect(user).toContain('"scores"');
  });
});
