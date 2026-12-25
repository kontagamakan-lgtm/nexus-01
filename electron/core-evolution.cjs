const { randomUUID } = require('node:crypto');

function pickTargets(actives, genome, random) {
  const strategy = genome.selection || 'tournament';
  const count = Math.max(1, Math.min(actives.length, 4));
  if (strategy === 'elitiste') {
    return [...actives].sort((a, b) => b.avg_score - a.avg_score).slice(0, count);
  }
  if (strategy === 'softmax') {
    const pool = [...actives];
    const picked = [];
    while (picked.length < count && pool.length > 0) {
      const weights = pool.map((m) => Math.exp((m.avg_score || 0.5) * 3));
      const total = weights.reduce((s, w) => s + w, 0);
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
  const pool = [...actives];
  const picked = [];
  while (picked.length < count && pool.length > 0) {
    const a = pool.splice(Math.floor(random() * pool.length), 1)[0];
    const b = pool.length ? pool.splice(Math.floor(random() * pool.length), 1)[0] : a;
    picked.push((a.avg_score || 0) >= (b.avg_score || 0) ? a : b);
    if (b !== a) pool.push(a.avg_score >= b.avg_score ? b : a);
  }
  return picked;
}

function evolve(store, options = {}) {
  const random = options.random || Math.random;
  const agent = store.getAgent();
  const genome = { ...store.DEFAULT_GENOME, ...(agent.genome || {}) };
  const models = store.listModels();
  const scoreOf = (m) => (Number(m?.tasks_completed) > 0 && Number.isFinite(Number(m?.avg_score)) ? Number(m.avg_score) : 0.5);
  const scored = models.filter((m) => (m.tasks_completed || 0) > 0);
  const actives = models.filter((m) => m.status === 'active');
  const generation = (agent.generation || 0) + 1;
  const events = [];
  const mutations = [];

  let fitness = Number(agent.fitness) || 50;
  if (actives.length > 0) {
    const weightSum = actives.reduce((s, m) => s + (m.weight || 1), 0) || 1;
    const meanScore = actives.reduce((s, m) => s + scoreOf(m) * (m.weight || 1), 0);
    fitness = (meanScore / weightSum) * 100;
  }
  fitness = Math.round(Math.min(100, Math.max(1, fitness)) * 10) / 10;

  const pushEvent = (type, description, impact, model) => {
    events.push({
      id: randomUUID(),
      type,
      description,
      impact,
      generation,
      model: model || '',
      created_at: new Date().toISOString(),
    });
    mutations.push(model ? { type, model, detail: description, impact } : { type, detail: description, impact });
  };

  const mean =
    scored.length > 0
      ? scored.reduce((s, m) => s + (m.avg_score || 0), 0) / scored.length
      : 0.5;

  const targets = actives.length > 0 ? pickTargets(actives, genome, random) : [];
  for (const model of targets) {
    const delta = (scoreOf(model) - mean) * genome.mutation_rate * (0.6 + random() * 0.8);
    if (Math.abs(delta) >= 0.02) {
      const nextWeight = Math.round(
        Math.min(3, Math.max(0.1, (model.weight || 1) + delta)) * 100,
      ) / 100;
      store.updateModel(model.id, { weight: nextWeight });
      pushEvent(
        'mutation',
        `Poids de ${model.name} ajusté ${Number(model.weight).toFixed(2)} → ${nextWeight.toFixed(2)}`,
        Math.round(delta * 100) / 100,
        model.name,
      );
    }
    if (random() < 0.25) {
      const nextTemp = Math.round(
        Math.min(1.5, Math.max(0.1, (model.temperature || 0.7) + (random() - 0.5) * 0.3)) * 100,
      ) / 100;
      if (nextTemp !== model.temperature) {
        store.updateModel(model.id, { temperature: nextTemp });
        pushEvent(
          'mutation',
          `Température de ${model.name} ajustée ${Number(model.temperature).toFixed(2)} → ${nextTemp.toFixed(2)}`,
          Math.round((nextTemp - model.temperature) * 100) / 100,
          model.name,
        );
      }
    }
  }

  if (actives.length > 0 && random() < genome.exploration) {
    const pool = models.filter(
      (m) => m.status === 'active' && !targets.some((t) => t.id === m.id),
    );
    if (pool.length > 0) {
      const explorer = pool[Math.floor(random() * pool.length)];
      const nextWeight = Math.round(
        Math.min(3, Math.max(0.1, (explorer.weight || 1) + (random() - 0.5) * 0.4)) * 100,
      ) / 100;
      store.updateModel(explorer.id, { weight: nextWeight });
      pushEvent(
        'exploration',
        `Exploration : poids de ${explorer.name} déplacé ${Number(explorer.weight).toFixed(2)} → ${nextWeight.toFixed(2)}`,
        Math.round((nextWeight - explorer.weight) * 100) / 100,
        explorer.name,
      );
    }
  }

  if (actives.length >= 2 && random() < genome.crossover_rate + 0.2) {
    const [first, second] = [...actives].sort((a, b) => (b.avg_score || 0) - (a.avg_score || 0));
    const parentA = store.getModel(first.id) || first;
    const parentB = store.getModel(second.id) || second;
    const childTemp = Math.round((((Number(first.temperature) || 0.7) + (Number(second.temperature) || 0.7)) / 2) * 100) / 100;
    const childWeight = Math.round((((Number(first.weight) || 1) + (Number(second.weight) || 1)) / 2) * 100) / 100;
    store.updateModel(second.id, { temperature: childTemp, weight: childWeight });
    pushEvent(
      'recombinaison',
      `Recombinaison ${first.name} × ${second.name} : ${second.name} prend température ${childTemp.toFixed(2)} et poids ${childWeight.toFixed(2)}`,
      Math.round(Math.abs(childTemp - parentB.temperature) * 100) / 100,
      `${parentA.name} × ${parentB.name}`,
    );
  }

  let activeCount = models.filter((m) => m.status === 'active').length;
  const weak = actives
    .filter((m) => (m.tasks_completed || 0) >= 3 && (m.avg_score || 0) < 0.45)
    .sort((a, b) => (a.avg_score || 0) - (b.avg_score || 0))[0];
  if (weak && activeCount > 2) {
    store.updateModel(weak.id, { status: 'quarantine' });
    pushEvent(
      'extinction',
      `${weak.name} placé en quarantaine (score moyen ${Number(weak.avg_score).toFixed(2)} < 0.45)`,
      -1,
      weak.name,
    );
    activeCount -= 1;
  }

  if (activeCount < 2) {
    const best = models
      .filter((m) => m.status === 'quarantine')
      .sort((a, b) => (b.avg_score || 0) - (a.avg_score || 0))[0];
    if (best) {
      store.updateModel(best.id, { status: 'active' });
      pushEvent(
        'genesis',
        `${best.name} réintégré au pool actif pour maintenir deux modèles`,
        1,
        best.name,
      );
      activeCount += 1;
    }
  }

  const nextGenome = { ...genome };
  if (random() < 0.5) {
    const before = nextGenome.mutation_rate;
    nextGenome.mutation_rate =
      Math.round(Math.min(0.5, Math.max(0.05, before + (random() - 0.5) * 0.06)) * 100) / 100;
    if (nextGenome.mutation_rate !== before) {
      pushEvent(
        'meta',
        `Méta-mutation : taux de mutation ${before.toFixed(2)} → ${nextGenome.mutation_rate.toFixed(2)}`,
        0,
      );
    }
  }
  if (random() < 0.18) {
    const strategies = ['tournament', 'softmax', 'elitiste'];
    const before = nextGenome.selection;
    const alternatives = strategies.filter((s) => s !== before);
    const next = alternatives[Math.floor(random() * alternatives.length)];
    nextGenome.selection = next;
    pushEvent('meta', `Stratégie de sélection ${before} → ${next}`, 0);
  }

  if (events.length === 0) {
    pushEvent('selection', 'Génome stable : aucune mutation significative ce cycle', 0);
  }

  store.batch(() => {
    store.addEvents(events);
    store.addGeneration({
      id: randomUUID(),
      generation,
      fitness,
      mutations,
      population: models.length,
      created_at: new Date().toISOString(),
    });
    store.updateAgent({ generation, fitness, genome: nextGenome });
  });

  return { generation, fitness, events, genome: nextGenome };
}

module.exports = { pickTargets, evolve };
