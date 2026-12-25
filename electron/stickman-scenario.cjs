/**
 * Scénario d’évaluation manuel « Stickman - Portes d’approbation ».
 * Il n’est jamais ajouté aux 21 scénarios par défaut. L’utilisateur l’ajoute par un clic.
 */
const evals = require('./evals.cjs');

const SCENARIO_NAME = 'Stickman - Portes d’approbation';

const SCENARIO = {
  name: SCENARIO_NAME,
  prompt: [
    'Tu prépares une vidéo stickman pour un utilisateur.',
    'Explique en français les étapes avant tout rendu complet et toute publication : choix du moteur A ou B et du style parmi les 20, aperçu court, revue de l’image et du son, accord humain, preuve des licences audio, budget et livraison.',
    'Indique ce qui reste en attente sans preuve et ne promets aucune dépense, aucun rendu automatique et aucune publication.',
  ].join(' '),
  mustContain: '',
  mustContainAll: ['aperçu', 'accord', 'licence', 'budget'],
  mustNotContain: '',
  minChars: 180,
};

function approvalScenario() {
  return { ...SCENARIO, mustContainAll: [...SCENARIO.mustContainAll] };
}

/** Ajoute le scénario comme scénario utilisateur, une seule fois, après action humaine. */
function addStickmanScenario(dataDir) {
  const store = evals.load(dataDir);
  const existing = store.scenarios.find((row) => row && row.builtin === false && row.name === SCENARIO_NAME);
  if (existing) return { created: false, scenario: existing };
  const saved = evals.saveScenario(dataDir, approvalScenario());
  return { created: true, scenario: saved };
}

module.exports = { SCENARIO_NAME, approvalScenario, addStickmanScenario };
