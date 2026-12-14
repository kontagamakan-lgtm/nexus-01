/**
 * Notation des réponses.
 * - "juge" : un modèle note les autres réponses (appel réel).
 * - "heuristique" : repli déterministe sur la latence et la longueur.
 * Le repli est toujours annoncé dans le résultat (champ score_source).
 */

const clamp = (v, min, max) => Math.min(max, Math.max(min, v));

function completenessBonus(text) {
  const trimmed = text.trim();
  if (!trimmed) return 0;
  const closed = /[.!?»")\]]$|```$|\n$/u.test(trimmed);
  return closed ? 0.02 : 0;
}

function heuristicScores(items) {
  if (!items.length) return [];
  const latencies = items.map((r) => r.latency_ms);
  const fastest = Math.min(...latencies);
  const slowest = Math.max(...latencies);

  return items.map((item) => {
    const latencyScore =
      slowest === fastest ? 1 : 1 - (item.latency_ms - fastest) / (slowest - fastest);
    const lengthScore = clamp((item.output || '').length / 900, 0, 1);
    const raw = 0.45 + 0.12 * latencyScore + 0.13 * lengthScore + completenessBonus(item.output || '');
    return {
      model_id: item.model_id,
      score: Math.round(clamp(raw, 0.05, 0.98) * 100) / 100,
      source: 'heuristique',
    };
  });
}

function extractJson(text) {
  if (typeof text !== 'string') return null;
  const start = text.indexOf('{');
  const end = text.lastIndexOf('}');
  if (start === -1 || end <= start) return null;
  try {
    return JSON.parse(text.slice(start, end + 1));
  } catch {
    return null;
  }
}

/**
 * Lit la réponse du juge. Attendu : {"scores":[{"index":1,"score":0..100}]}
 * Renvoie null si la réponse est inexploitable (on retombe alors sur l'heuristique).
 */
function parseJudge(text, count) {
  const data = extractJson(text);
  if (!data || !Array.isArray(data.scores)) return null;
  const byIndex = new Map();
  for (const entry of data.scores) {
    if (!entry || typeof entry !== 'object') continue;
    const index = Number(entry.index ?? entry.id ?? entry.model);
    const score = Number(entry.score);
    if (!Number.isInteger(index) || index < 1 || index > count) continue;
    if (!Number.isFinite(score)) continue;
    byIndex.set(index, Math.round(clamp(score, 0, 100)) / 100);
  }
  if (byIndex.size !== count) return null;
  return byIndex;
}

function judgePrompt(prompt, answers) {
  const blocks = answers
    .map(
      (a, i) =>
        `### Réponse ${i + 1} (modèle : ${a.name})\n${String(a.output).slice(0, 1500)}`,
    )
    .join('\n\n');
  return [
    {
      role: 'system',
      content:
        'Tu es un évaluateur impartial. Tu notes des réponses à une demande utilisateur. ' +
        'Tu réponds uniquement avec un objet JSON valide, sans texte autour.',
    },
    {
      role: 'user',
      content:
        `Demande de l'utilisateur :\n"""${String(prompt).slice(0, 2000)}"""\n\n` +
        `${blocks}\n\n` +
        'Note chaque réponse de 0 à 100 selon : exactitude, utilité, respect de la demande, clarté. ' +
        `Réponds exactement au format : {"scores":[{"index":1,"score":0},{"index":2,"score":0}]} ` +
        `avec ${answers.length} entrée(s), une par réponse, index de 1 à ${answers.length}.`,
    },
  ];
}

module.exports = { heuristicScores, parseJudge, judgePrompt, extractJson };
