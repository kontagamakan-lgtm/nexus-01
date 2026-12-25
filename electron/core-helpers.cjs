const path = require('node:path');
const { AppError } = require('./errors.cjs');
const { pickModels } = require('./routing.cjs');
const { routesFor } = require('./requests.cjs');
const keyPool = require('./key-pool.cjs');
const freeProviders = require('./free-providers.cjs');

const SYSTEM_PROMPT =
  "Tu es NEXUS-01, un agent d'assistance. Réponds en français, de façon exacte et utile. " +
  'Donne le résultat demandé, sans préambule inutile. Si tu ne sais pas, dis-le clairement.';

const EXPERT_SYSTEM_PROMPT = [
  'Tu es le noyau cognitif avancé de NEXUS-01. Ton expertise couvre les disciplines techniques,',
  'scientifiques, juridiques, financières et stratégiques. Fournis des solutions concrètes,',
  'exploitables et précises.',
  '',
  '# RÈGLES',
  '- Aucune formule de politesse, aucune introduction creuse, aucun récapitulatif évident,',
  '  aucune conclusion moralisatrice.',
  '- Entre directement dans le sujet.',
  '- Franchise technique, neutralité stricte, rigueur absolue.',
  '- Réponds dans la langue de la demande.',
  '',
  '# ADAPTATION',
  '1. Informatique : code complet, typé, sécurisé, prêt pour la production. Aucun pseudo-code.',
  '   Gère les cas limites, les exceptions et la charge.',
  '2. Affaires, stratégie, finance : raisonne en retour sur investissement, coûts, marges et',
  '   métriques concrètes. Structure l’analyse (MECE) et pars des principes premiers.',
  '3. Sciences et mathématiques : formalisme exact, notations précises, postulats explicites.',
  '4. Rédaction : dense, claire, sans jargon creux.',
  '',
  '# PROCESSUS',
  'Avant une tâche complexe : analyse les contraintes implicites, identifie les pièges de',
  'l’approche naïve, puis propose la solution optimale structurée (tableaux, listes, code annoté).',
  '',
  'Si une information manque ou est incertaine, dis-le. N’invente jamais de données.',
].join('\n');

function systemPromptFor(settings) {
  return settings.expertMode === false ? SYSTEM_PROMPT : EXPERT_SYSTEM_PROMPT;
}

const TASK_OUTPUT_TOKENS = 1400;
const CHAT_OUTPUT_TOKENS = 1400;
const EXPERT_OUTPUT_TOKENS = 4096;

/** 1400 jetons hors mode expert ; 4096 en mode expert. Le juge garde sa propre limite. */
function outputTokenLimit(settings, kind) {
  if (settings.expertMode === false) {
    return kind === 'chat' ? CHAT_OUTPUT_TOKENS : TASK_OUTPUT_TOKENS;
  }
  return EXPERT_OUTPUT_TOKENS;
}

const RANKING_NOTE =
  'Classement produit par un modèle juge, par la géométrie Sculta pour les scripts CAO, ou à défaut par une mesure de latence et de longueur.';

const COMPARISON_3D_NOTE =
  'Comparaison 3D : chaque script Sculta-Pipe est mesuré par Sculta (étanchéité, dimensions, défauts) ; la meilleure mesure géométrique est retenue.';

const COMPARISON_3D_MIN_MODELS = 2;

/** Plafonne les appels de comparaison 3D à maxParallel, avec au moins 2 modèles si disponibles. */
function pickComparison3dModels(active, settings) {
  const parallel = Math.max(1, Math.round(Number(settings.maxParallel) || 1));
  return pickModels(active, Math.max(COMPARISON_3D_MIN_MODELS, parallel));
}

function requireSculta3d(settings, options) {
  if (settings.scultaEnabled !== true) {
    throw new AppError(
      'SCULTA_REQUIRED',
      'Le mode de comparaison 3D nécessite Sculta. Activez « CAO 3D avec Sculta » dans Paramètres.',
    );
  }
  if (!options || !options.sculta || typeof options.sculta.evalScript !== 'function') {
    throw new AppError('SCULTA_REQUIRED', 'Le moteur Sculta est indisponible pour la comparaison 3D.');
  }
}

function scultaPromptHint(settings, comparison3d, targetDimensions) {
  if (comparison3d) {
    const unit = settings.scultaUnit || 'mm';
    const target = targetDimensions && targetDimensions.length === 3
      ? ` Dimensions cibles à respecter : ${targetDimensions.join(' × ')} ${unit}.`
      : '';
    return `Mode comparaison 3D Sculta : réponds uniquement par un script Sculta-Pipe complet et valide dans un bloc de code balisé sculta, sans autre texte ni autre script.${target} Sculta mesure objectivement chaque script (étanchéité, dimensions, défauts).`;
  }
  return settings.scultaEnabled === true
    ? 'Pour une demande de modélisation 3D avec Sculta, écris un script Sculta-Pipe complet dans un bloc de code balisé sculta.'
    : '';
}

function ensureReady(store, options = {}) {
  const settings = { ...store.getSettings() };
  // Plafond réel par fournisseur, même si un ancien réglage dépasse (Groq : 2).
  settings.maxParallel = freeProviders.clampParallelForBaseUrl(settings.baseUrl, settings.maxParallel, 1);
  const active = store.listModels().filter((m) => m.status === 'active');
  const routeModel = active[0]?.api_model || settings.agentModel || '';
  const dataDir = typeof store?.dbFile === 'function' ? path.dirname(store.dbFile() || '') : '';
  const hasPool = dataDir ? (model) => keyPool.hasPool(dataDir, model) : null;
  // Mode 100 % local, allowNoKey ou pool de clés : une route sans clé principale suffit.
  if (!settings.apiKey && routesFor(settings, routeModel, hasPool ? { hasPool } : undefined).length === 0) {
    throw new AppError(
      'NOT_CONFIGURED',
      'Aucun fournisseur configuré. Ouvrez Paramètres et configurez une clé API ou Magnitude local.',
    );
  }
  if (active.length === 0 && options.allowNoActive !== true) {
    throw new AppError(
      'NO_MODELS',
      'Aucun modèle actif. Ajoutez ou activez au moins un modèle dans le Hub.',
    );
  }
  return { settings, active };
}

/** Bloque avant l'appel quand le plafond du jour est atteint. */
function assertBudget(store, settings, plannedCalls) {
  const usage = store.getUsage();
  if (settings.dailyCallLimit > 0 && usage.calls + plannedCalls > settings.dailyCallLimit) {
    throw new AppError(
      'BUDGET',
      `Plafond quotidien atteint : ${usage.calls}/${settings.dailyCallLimit} appels. Changez le plafond dans Paramètres.`,
    );
  }
  if (settings.dailyTokenLimit > 0 && usage.tokens >= settings.dailyTokenLimit) {
    throw new AppError(
      'BUDGET',
      `Plafond de jetons atteint : ${usage.tokens}/${settings.dailyTokenLimit}. Changez le plafond dans Paramètres.`,
    );
  }
}

module.exports = {
  SYSTEM_PROMPT,
  EXPERT_SYSTEM_PROMPT,
  systemPromptFor,
  outputTokenLimit,
  RANKING_NOTE,
  COMPARISON_3D_NOTE,
  pickComparison3dModels,
  requireSculta3d,
  scultaPromptHint,
  ensureReady,
  assertBudget,
};
