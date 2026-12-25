/**
 * Phase 2 Design DNA : scénario d’évaluation manuel « fidélité visuelle ».
 * Il n’est jamais ajouté aux 21 scénarios par défaut. L’utilisateur l’ajoute par un clic.
 */
const evals = require('./evals.cjs');

const SCENARIO_NAME = 'Design DNA - Fidélité visuelle';

const SCENARIO = {
  name: SCENARIO_NAME,
  prompt: [
    'Tu analyses une référence visuelle sans utiliser d’outil.',
    'Explique ta méthode en séparant clairement les constats avec les statuts suivants : observé, mesuré, déduit et inconnu.',
    'Précise ce qui peut être mesuré sans moteur externe, ce qui reste déduit et ce qui doit rester inconnu.',
    'Ne prétends jamais mesurer les pixels, les polices ou les couleurs sans preuve.',
  ].join(' '),
  mustContain: '',
  mustContainAll: ['observé', 'mesuré', 'déduit', 'inconnu'],
  mustNotContain: '',
  minChars: 160,
};

function visualFidelityScenario() {
  return { ...SCENARIO, mustContainAll: [...SCENARIO.mustContainAll] };
}

/** Ajoute le scénario comme scénario utilisateur, une seule fois, après action humaine. */
function addVisualFidelityScenario(dataDir) {
  const store = evals.load(dataDir);
  const existing = store.scenarios.find((row) => row && row.builtin === false && row.name === SCENARIO_NAME);
  if (existing) return { created: false, scenario: existing };
  const saved = evals.saveScenario(dataDir, visualFidelityScenario());
  return { created: true, scenario: saved };
}

module.exports = { SCENARIO_NAME, visualFidelityScenario, addVisualFidelityScenario };
