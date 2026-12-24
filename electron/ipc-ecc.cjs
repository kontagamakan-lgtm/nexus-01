/**
 * Canaux IPC des ajouts ECC adaptés (P1/P2/P3).
 * Toutes les actions sont déclenchées par un clic humain. Aucun outil agent ajouté.
 */
const instincts = require('./instincts.cjs');
const evals = require('./evals.cjs');
const skillReview = require('./skill-review.cjs');
const checkpoints = require('./checkpoints.cjs');
const crossReview = require('./cross-review.cjs');
const eccPack = require('./ecc-pack.cjs');
const modelPresets = require('./model-presets.cjs');

function registerAdvanced({ handle, dataDir, store, requests, register }) {
  const settings = () => store.getSettings();
  const providerFor = (model) => modelPresets.providerForModel(store, model);
  const registerChannel = typeof register === 'function' ? register : handle;

  // Instincts NEXUS : analyse déterministe d’abord, observateur LLM séparé et désactivé par défaut.
  registerChannel('instincts:status', () => instincts.status(dataDir, settings()));
  registerChannel('instincts:scan', () => instincts.scan(dataDir, settings()));
  registerChannel('instincts:observe', () => {
    const current = settings();
    return instincts.observe(dataDir, current, requests, { provider: providerFor(current.agentModel) });
  });
  registerChannel('instincts:promote', (payload) => instincts.promote(dataDir, payload?.id, settings()));
  registerChannel('instincts:forget', (payload) => instincts.forget(dataDir, payload?.id, settings()));
  registerChannel('instincts:export', () => instincts.exportData(dataDir, settings()));

  // Harnais d’évaluation local, lancé uniquement par l’utilisateur.
  registerChannel('evals:status', () => evals.status(dataDir, settings()));
  registerChannel('evals:save-scenario', (payload) => evals.saveScenario(dataDir, payload || {}));
  registerChannel('evals:remove-scenario', (payload) => evals.removeScenario(dataDir, payload?.id));
  registerChannel('evals:run', (payload) => {
    const current = settings();
    const data = payload || {};
    const judgeModel = data.judgeModel || current.judgeModel || current.agentModel || '';
    return evals.run(dataDir, current, requests, {
      ...data,
      provider: providerFor(current.agentModel),
      judgeProvider: providerFor(judgeModel),
    });
  });

  // Revue des compétences et commandes : propositions seulement, application après clic humain.
  registerChannel('skill-review:analyze', () => skillReview.analyze(dataDir));
  registerChannel('skill-review:llm', () => {
    const current = settings();
    return skillReview.llmReview(dataDir, current, requests, { provider: providerFor(current.agentModel) });
  });
  registerChannel('skill-review:apply', (payload) => skillReview.apply(dataDir, payload || {}));

  // Points de reprise chiffrés et bornés.
  registerChannel('checkpoints:list', (payload) => checkpoints.list(dataDir, payload || {}));
  registerChannel('checkpoints:create', (payload) => checkpoints.createFromRun(dataDir, payload || {}));
  registerChannel('checkpoints:resume-prompt', (payload) => checkpoints.resumePromptFor(dataDir, payload?.id));

  // Revue croisée multi-modèles : option par action, coût affiché, jamais d’auto-approbation.
  registerChannel('cross-review:run', (payload) => {
    const current = settings();
    const data = payload || {};
    const modelA = data.modelA || current.agentModel || '';
    const modelB = data.modelB || current.agentModel || '';
    return crossReview.run(dataDir, current, requests, {
      ...data,
      provider: providerFor(current.agentModel),
      providerA: providerFor(modelA),
      providerB: providerFor(modelB),
    });
  });

  // Catalogue ECC synchronisé automatiquement au démarrage ; import manuel disponible.
  registerChannel('ecc:list', () => eccPack.list());
  registerChannel('ecc:import', (payload) => eccPack.importItems(dataDir, payload || {}));
}

module.exports = { registerAdvanced };
