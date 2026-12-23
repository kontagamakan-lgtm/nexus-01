const LOCAL_MODEL = /(fournisseur local|\blocal\b|magnitude|ollama|lm studio|llama\.cpp|llamacpp|vllm|:latest$)/i;

/** Un modèle local ne doit pas ralentir les réponses des modèles distants. */
function isLocalModel(model = {}) {
  const text = `${model.provider || ''} ${model.api_model || ''} ${model.name || ''}`;
  return LOCAL_MODEL.test(text);
}

/** Garde les modèles distants s’il y en a au moins un, sinon tous les modèles. */
function preferRemoteModels(models) {
  const list = Array.isArray(models) ? models : [];
  const remote = list.filter((model) => !isLocalModel(model));
  return remote.length > 0 ? remote : list;
}

/** Tirage sans remise, pondéré par le poids évolutif : tous les modèles peuvent être tirés. */
function pickModels(models, limit, random = Math.random) {
  if (!Array.isArray(models) || models.length === 0) return [];
  const max = Math.max(1, Math.min(limit, models.length));
  if (models.length <= max) return [...models];

  const pool = [...models];
  const picked = [];
  while (picked.length < max && pool.length > 0) {
    const weights = pool.map((m) => Math.max(0.05, Number(m.weight) || 1));
    const total = weights.reduce((sum, w) => sum + w, 0);
    let ticket = random() * total;
    let index = 0;
    while (index < pool.length - 1 && ticket > weights[index]) {
      ticket -= weights[index];
      index += 1;
    }
    picked.push(pool.splice(index, 1)[0]);
  }
  return picked;
}

const CATEGORIES = {
  code: [
    'code', 'fonction', 'bug', 'script', 'api', 'python', 'javascript', 'typescript',
    'sql', 'algorithme', 'programme', 'debug', 'classe', 'regex', 'refactor',
    'composant', 'erreur', 'test',
  ],
  math: [
    'calcul', 'équation', 'equation', 'math', 'probabilit', 'intégrale', 'integrale',
    'matrice', 'nombre', 'résous', 'resous', 'statistiq', 'pourcentage', 'dérivée',
    'derivee', 'géométrie', 'geometrie',
  ],
  creatif: [
    'rédige', 'redige', 'écris', 'ecris', 'article', 'email', 'lettre', 'poème',
    'poeme', 'histoire', 'slogan', 'texte', 'scénario', 'scenario', 'post', 'nom',
    'pitch', 'slogan',
  ],
  analyse: [
    'analyse', 'compare', 'comparer', 'explique', 'pourquoi', 'évalue', 'evalue',
    'différence', 'difference', 'avis', 'stratégie', 'strategie', 'impact', 'risque',
    'avantages', 'inconvénients', 'inconvenients', 'plan',
  ],
};

/** Routage par mots-clés, annoncé comme tel dans l'interface. */
function estimateCategory(prompt) {
  const text = String(prompt || '').toLowerCase();
  let best = 'general';
  let bestHits = 0;
  for (const [category, words] of Object.entries(CATEGORIES)) {
    let hits = 0;
    for (const word of words) if (text.includes(word)) hits += 1;
    if (hits > bestHits) {
      best = category;
      bestHits = hits;
    }
  }
  return best;
}

module.exports = { pickModels, estimateCategory, isLocalModel, preferRemoteModels, CATEGORIES };
