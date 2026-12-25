/**
 * Graphe de compétences léger, sans base externe.
 * Catalogue court, relations déclarées (requires, related, conflicts), doublons et cycles.
 */
const skills = require('./skills.cjs');
const commands = require('./commands.cjs');
const skillReview = require('./skill-review.cjs');

const SIMILARITY = skillReview.SIMILARITY_THRESHOLD;

function metaList(value) {
  return Array.isArray(value) ? value.filter((row) => typeof row === 'string').slice(0, 12) : [];
}

function catalog(dataDir) {
  return skills.list(dataDir, { includeArchived: false }).map((skill) => ({
    id: skill.id,
    name: skill.name,
    title: skill.title,
    description: skill.description,
    version: skill.version,
    tags: metaList(skill.tags),
    requires: metaList(skill.requires),
    related: metaList(skill.related),
    conflicts: metaList(skill.conflicts),
  }));
}

function findCycles(nodes, edges) {
  const byId = new Map(edges.filter((e) => e.type === 'requires').map((e) => [e.from, []]));
  for (const edge of edges) {
    if (edge.type !== 'requires') continue;
    if (!byId.has(edge.from)) byId.set(edge.from, []);
    byId.get(edge.from).push(edge.to);
  }
  const state = new Map();
  const cycles = [];
  const visit = (id, stack) => {
    if (state.get(id) === 1) {
      const idx = stack.indexOf(id);
      const cycle = [...stack.slice(idx), id];
      const key = cycle.join('>');
      if (!cycles.some((row) => row.key === key)) cycles.push({ key, nodes: cycle });
      return;
    }
    if (state.get(id) === 2) return;
    state.set(id, 1);
    for (const dep of byId.get(id) || []) visit(dep, [...stack, id]);
    state.set(id, 2);
  };
  for (const node of nodes) visit(node.id, []);
  return cycles;
}

function graph(dataDir) {
  const rows = skills.list(dataDir);
  const nodes = rows.map((row) => ({
    id: row.id,
    name: row.name,
    title: row.title,
    status: row.status,
    version: row.version,
    description: row.description,
    tags: metaList(row.tags),
    requires: metaList(row.requires),
    related: metaList(row.related),
    conflicts: metaList(row.conflicts),
  }));
  const byName = new Map(nodes.map((node) => [node.name.toLowerCase(), node]));
  const edges = [];
  const missing = [];
  for (const node of nodes) {
    for (const [field, type] of [['requires', 'requires'], ['related', 'related'], ['conflicts', 'conflicts']]) {
      const list = field === 'requires' ? node.requires : field === 'related' ? node.related : node.conflicts;
      for (const targetName of list) {
        const target = byName.get(String(targetName).toLowerCase());
        if (!target) {
          missing.push({ from: node.name, type, target: targetName });
          continue;
        }
        if (target.id === node.id) continue;
        edges.push({ from: node.id, to: target.id, fromName: node.name, toName: target.name, type });
      }
    }
  }
  // Doublons ou méthodes proches par contenu.
  const active = nodes.filter((node) => node.status === 'active');
  for (let i = 0; i < active.length; i += 1) {
    for (let j = i + 1; j < active.length; j += 1) {
      let a = '';
      let b = '';
      try {
        a = skills.get(dataDir, active[i].id).body || '';
        b = skills.get(dataDir, active[j].id).body || '';
      } catch {
        continue;
      }
      const score = skillReview.similarity(a, b);
      if (score >= SIMILARITY) {
        edges.push({
          from: active[i].id,
          to: active[j].id,
          fromName: active[i].name,
          toName: active[j].name,
          type: 'similar',
          score: Math.round(score * 100) / 100,
        });
      }
    }
  }
  // Références mortes (compétences et commandes).
  const activeSkills = new Set(active.map((node) => node.name));
  const activeCommands = new Set(commands.list(dataDir, { includeArchived: false }).map((row) => row.name));
  const dead = [];
  for (const node of active) {
    let body = '';
    try {
      body = skills.get(dataDir, node.id).body || '';
    } catch {
      body = '';
    }
    for (const ref of skillReview.deadReferences(body, activeSkills, activeCommands)) {
      dead.push({ from: node.name, target: ref });
    }
  }
  const cycles = findCycles(nodes.filter((node) => node.status === 'active'), edges);
  return {
    generatedAt: new Date().toISOString(),
    nodes,
    edges,
    missing,
    dead,
    cycles,
    summary: `${nodes.length} compétence(s), ${edges.length} relation(s), ${missing.length} cible(s) manquante(s), ${dead.length} référence(s) morte(s), ${cycles.length} cycle(s).`,
  };
}

function relatedFor(dataDir, ref) {
  const graphData = graph(dataDir);
  const wanted = String(ref || '').toLowerCase();
  const node = graphData.nodes.find((row) => row.id === ref || row.name.toLowerCase() === wanted);
  if (!node) return null;
  const relations = graphData.edges
    .filter((edge) => edge.from === node.id || edge.to === node.id)
    .map((edge) => ({
      ...edge,
      direction: edge.from === node.id ? 'sortant' : 'entrant',
      other: edge.from === node.id ? edge.toName : edge.fromName,
    }));
  return { node, relations };
}

module.exports = { SIMILARITY, catalog, graph, relatedFor, findCycles };
