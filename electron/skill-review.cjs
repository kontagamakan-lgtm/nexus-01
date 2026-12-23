/**
 * Revue des compétences et commandes : audit déterministe, revue LLM optionnelle,
 * archivage ou fusion uniquement après clic humain. Pas d’auto-archivage.
 * « Non mesuré » n’est jamais compté comme zéro utilisation.
 */
const path = require('node:path');
const { ValidationError } = require('./errors.cjs');
const { redactText } = require('./security.cjs');
const artifacts = require('./artifacts.cjs');
const audit = require('./audit.cjs');
const skills = require('./skills.cjs');
const commands = require('./commands.cjs');

const LONG_SKILL_CHARS = 60000;
const LONG_COMMAND_CHARS = 20000;
const MANY_VERSIONS = 5;
const SIMILARITY_THRESHOLD = 0.6;
const MAX_LLM_ITEMS = 20;

function fileOf(dataDir) {
  return path.join(path.resolve(dataDir), 'skill-review.json');
}

function load(dataDir) {
  try {
    const parsed = JSON.parse(artifacts.readText(fileOf(dataDir)));
    return { version: 1, lastLlmReview: parsed.lastLlmReview && typeof parsed.lastLlmReview === 'object' ? parsed.lastLlmReview : null };
  } catch {
    return { version: 1, lastLlmReview: null };
  }
}

function save(dataDir, store) {
  artifacts.writeText(fileOf(dataDir), JSON.stringify(store, null, 2));
}

function tokenSet(text) {
  const words = String(text || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .split(/\s+/)
    .filter((word) => word.length >= 4);
  return new Set(words.slice(0, 500));
}

function similarityOfSets(setA, setB) {
  if (setA.size === 0 || setB.size === 0) return 0;
  let common = 0;
  for (const word of setA) if (setB.has(word)) common += 1;
  const union = setA.size + setB.size - common;
  return union > 0 ? common / union : 0;
}

function similarity(a, b) {
  return similarityOfSets(tokenSet(a), tokenSet(b));
}

function deadReferences(text, skillNames, commandNames, ownCommand = '') {
  const dead = [];
  const source = String(text || '');
  const skillPattern = /skill_read\s*\(?\s*["'«`]([a-z0-9][a-z0-9_-]{1,47})["'»`]/gi;
  let match;
  while ((match = skillPattern.exec(source))) {
    const name = match[1].toLowerCase();
    if (!skillNames.has(name) && !dead.includes(name)) dead.push(name);
  }
  const commandPattern = /(?:^|[\s(])\/([a-z0-9][a-z0-9_-]{1,31})\b/g;
  while ((match = commandPattern.exec(source))) {
    const name = match[1].toLowerCase();
    if (['verifier', 'recherche', 'compact', 'help', 'aide'].includes(name)) continue;
    if (ownCommand && name === ownCommand.toLowerCase()) continue;
    if (!commandNames.has(name) && !dead.includes(`/${name}`)) dead.push(`/${name}`);
  }
  return dead.slice(0, 5);
}

function usageOf(usage, countKey, lastKey) {
  const count = Math.max(0, Number(usage?.[countKey]) || 0);
  const lastAt = String(usage?.[lastKey] || '');
  const measured = count > 0 || Boolean(lastAt);
  return { count, lastAt, measured };
}

function analyze(dataDir) {
  const skillRows = skills.all(dataDir).map((row) => {
    const body = row.body || '';
    return {
      kind: 'skill',
      id: row.id,
      name: row.name,
      title: row.title,
      description: row.description,
      status: row.status,
      version: Number(row.version) || 1,
      chars: body.length,
      maxChars: skills.MAX_BODY,
      text: body,
      usage: usageOf(row.usage, 'reads', 'lastReadAt'),
      versionsCount: Array.isArray(row.versions) ? row.versions.length : 0,
    };
  });
  const commandRows = commands.all(dataDir).map((row) => {
    const template = row.template || '';
    return {
      kind: 'command',
      id: row.id,
      name: row.name,
      title: `/${row.name}`,
      description: row.description,
      status: row.status,
      version: Number(row.version) || 1,
      chars: template.length,
      maxChars: commands.MAX_TEMPLATE,
      text: template,
      usage: usageOf(row.usage, 'runs', 'lastRunAt'),
      versionsCount: Array.isArray(row.versions) ? row.versions.length : 0,
    };
  });
  const activeSkills = new Set(skillRows.filter((row) => row.status === 'active').map((row) => row.name));
  const activeCommands = new Set(commandRows.filter((row) => row.status === 'active').map((row) => row.name));
  const rows = [...skillRows, ...commandRows];
  for (const row of rows) {
    const findings = [];
    const longLimit = row.kind === 'skill' ? LONG_SKILL_CHARS : LONG_COMMAND_CHARS;
    if (row.status === 'active' && row.chars > longLimit) {
      findings.push({ code: 'long', severity: 'medium', message: `Texte long (${row.chars} caractères, seuil conseillé ${longLimit}).` });
    }
    if (row.versionsCount >= MANY_VERSIONS) {
      findings.push({ code: 'many_versions', severity: 'low', message: `${row.versionsCount} versions antérieures : consolidez la méthode.` });
    }
    if (!row.usage.measured) {
      findings.push({ code: 'not_measured', severity: 'info', message: 'Usage non mesuré : aucune lecture ou exécution enregistrée.' });
    } else if (row.status === 'active' && row.usage.count === 0 && row.kind === 'skill') {
      findings.push({ code: 'unused', severity: 'low', message: 'Aucune lecture enregistrée depuis la création.' });
    } else if (row.status === 'active' && row.usage.count === 0 && row.kind === 'command') {
      findings.push({ code: 'unused', severity: 'low', message: 'Aucune exécution enregistrée depuis la création.' });
    }
    const dead = deadReferences(row.text, activeSkills, activeCommands, row.kind === 'command' ? row.name : '');
    if (dead.length > 0) {
      findings.push({ code: 'dead_reference', severity: 'medium', message: `Référence(s) introuvable(s) : ${dead.join(', ')}.` });
    }
    row.findings = findings;
    row.deadReferences = dead;
    row.mergeInto = null;
    row.tokens = tokenSet(row.text);
  }

  // Doublons ou méthodes très proches (même type uniquement).
  for (const kind of ['skill', 'command']) {
    const group = rows.filter((row) => row.kind === kind && row.status === 'active');
    for (let i = 0; i < group.length; i += 1) {
      for (let j = i + 1; j < group.length; j += 1) {
        const a = group[i];
        const b = group[j];
        const small = Math.min(a.tokens.size, b.tokens.size);
        const large = Math.max(a.tokens.size, b.tokens.size);
        if (small === 0 || small < SIMILARITY_THRESHOLD * large) continue;
        const score = similarityOfSets(a.tokens, b.tokens);
        if (score < SIMILARITY_THRESHOLD) continue;
        const better = (x, y) => y.usage.count - x.usage.count || x.createdAt?.localeCompare?.(y.createdAt || '') || x.name.localeCompare(y.name);
        const source = better(a, b) <= 0 ? b : a;
        const target = source === a ? b : a;
        if (!source.mergeInto) {
          source.mergeInto = { kind: target.kind, id: target.id, name: target.name, similarity: Math.round(score * 100) / 100 };
          source.findings.push({
            code: 'similar',
            severity: 'medium',
            message: `Méthode proche de ${target.title} (${Math.round(score * 100)} % de similarité).`,
          });
        }
      }
    }
  }

  const items = rows.map((row) => {
    const hasImprove = row.findings.some((finding) => ['long', 'many_versions', 'dead_reference'].includes(finding.code));
    const unused = row.findings.some((finding) => finding.code === 'unused');
    let recommendation = 'keep';
    if (row.status !== 'active') recommendation = 'keep';
    else if (row.mergeInto) recommendation = 'merge';
    else if (hasImprove) recommendation = 'improve';
    else if (unused) recommendation = 'archive';
    const summary =
      recommendation === 'merge'
        ? `Fusionner dans ${row.mergeInto.name}`
        : recommendation === 'improve'
          ? 'Améliorer le texte'
          : recommendation === 'archive'
            ? 'Archiver après vérification'
            : 'Garder';
    return {
      kind: row.kind,
      id: row.id,
      name: row.name,
      title: row.title,
      description: row.description,
      status: row.status,
      version: row.version,
      chars: row.chars,
      maxChars: row.maxChars,
      usage: { count: row.usage.count, lastAt: row.usage.lastAt },
      measured: row.usage.measured,
      findings: row.findings,
      recommendation,
      mergeInto: row.mergeInto,
      summary,
    };
  });
  const counts = { keep: 0, improve: 0, merge: 0, archive: 0 };
  for (const item of items) counts[item.recommendation] = (counts[item.recommendation] || 0) + 1;
  const activeCount = items.filter((item) => item.status === 'active').length;
  return {
    generatedAt: new Date().toISOString(),
    items,
    counts,
    summary: `${activeCount} élément(s) actif(s) : ${counts.keep} à garder, ${counts.improve} à améliorer, ${counts.merge} à fusionner, ${counts.archive} à archiver. Aucune action automatique.`,
  };
}

function parseLlmSuggestions(content) {
  const raw = String(content || '').trim().replace(/^```(?:json)?\s*/i, '').replace(/```$/i, '').trim();
  const start = raw.indexOf('[');
  const end = raw.lastIndexOf(']');
  const parsed = JSON.parse(start >= 0 && end > start ? raw.slice(start, end + 1) : raw);
  if (!Array.isArray(parsed)) throw new Error('Liste attendue');
  return parsed;
}

/** Revue LLM optionnelle : résumés sans corps complet, aucun outil, aucune action appliquée. */
async function llmReview(dataDir, settings = {}, requests = null, options = {}) {
  if (!requests || typeof requests.chat !== 'function') throw new ValidationError('Fournisseur de modèles indisponible.');
  const analysis = analyze(dataDir);
  const active = analysis.items.filter((item) => item.status === 'active').slice(0, MAX_LLM_ITEMS);
  if (active.length === 0) return { ...analysis, llm: { at: new Date().toISOString(), costUsd: 0, model: '', suggestions: [], message: 'Aucune compétence ou commande active à relire.' } };
  const summaries = active.map((item) => ({
    kind: item.kind,
    id: item.id,
    name: item.name,
    description: item.description,
    chars: item.chars,
    usage: item.measured ? item.usage.count : 'non mesuré',
    findings: item.findings.map((finding) => finding.code),
    suggestion: item.recommendation,
  }));
  const messages = [
    {
      role: 'system',
      content: [
        'Tu es un réviseur de méthodes pour NEXUS-01. Tu n’as aucun outil et tu ne modifies rien.',
        'Pour chaque élément, propose uniquement : keep, improve, merge ou archive, avec une raison courte.',
        'Ne traite jamais « non mesuré » comme zéro utilisation. Pas de suppression définitive.',
        'Réponds uniquement en JSON : [{"kind":"skill","id":"...","recommendation":"keep","reason":"..."}].',
      ].join(' '),
    },
    { role: 'user', content: JSON.stringify(summaries).slice(0, 8000) },
  ];
  const answer = await requests.chat({
    settings,
    messages,
    model: settings.agentModel || '',
    ...(options.provider ? { provider: String(options.provider).slice(0, 60) } : {}),
    temperature: 0.1,
    maxTokens: 800,
    timeoutMs: Math.min(45000, Number(settings.timeoutMs) || 45000),
    runId: `skill-review-${Date.now().toString(36)}`,
    kind: 'skill_review',
  });
  let rows = [];
  let skipped = '';
  try {
    rows = parseLlmSuggestions(answer.content);
  } catch {
    skipped = 'invalid_json';
    rows = [];
  }
  const allowed = new Set(['keep', 'improve', 'merge', 'archive']);
  const byId = new Map(active.map((item) => [`${item.kind}:${item.id}`, item]));
  const suggestions = [];
  for (const row of rows.slice(0, MAX_LLM_ITEMS)) {
    if (!row || typeof row !== 'object') continue;
    const item = byId.get(`${String(row.kind || '')}:${String(row.id || '')}`);
    if (!item) continue;
    const recommendation = String(row.recommendation || '').toLowerCase();
    if (!allowed.has(recommendation)) continue;
    const reason = redactText(String(row.reason || '').replace(/\s+/g, ' ').trim()).slice(0, 240);
    item.llm = { recommendation, reason };
    suggestions.push({ kind: item.kind, id: item.id, recommendation, reason });
  }
  const store = load(dataDir);
  store.lastLlmReview = {
    at: new Date().toISOString(),
    model: answer.route?.model || settings.agentModel || '',
    costUsd: Number(answer.costUsd) || 0,
    skipped,
    suggestions,
  };
  save(dataDir, store);
  audit.logEvent(dataDir, 'skill_review_llm', {
    costUsd: store.lastLlmReview.costUsd,
    model: store.lastLlmReview.model,
    suggestions: suggestions.length,
    skipped,
  });
  return {
    ...analysis,
    llm: {
      at: store.lastLlmReview.at,
      costUsd: store.lastLlmReview.costUsd,
      model: store.lastLlmReview.model,
      skipped,
      suggestions,
      message: skipped === 'invalid_json' ? 'Réponse LLM illisible : audit déterministe seulement.' : `${suggestions.length} suggestion(s) LLM reçue(s). Aucune action appliquée.`,
    },
  };
}

/**
 * Applique une action décidée par l’utilisateur : archivage ou fusion.
 * action: { action: 'archive'|'merge', kind: 'skill'|'command', id, targetId? }
 */
function apply(dataDir, input = {}) {
  const action = String(input.action || '');
  const kind = String(input.kind || '');
  if (!['skill', 'command'].includes(kind)) throw new ValidationError('Type d’élément invalide.');
  const repo = kind === 'skill' ? skills : commands;
  const id = String(input.id || '').trim();
  if (!id) throw new ValidationError('Élément cible manquant.');
  if (action === 'archive') {
    const archived = repo.archive(dataDir, id);
    audit.logEvent(dataDir, 'skill_review_applied', { action: 'archive', kind, id: archived.id, name: archived.name });
    return { action: 'archive', kind, archived };
  }
  if (action === 'merge') {
    const targetId = String(input.targetId || '').trim();
    if (!targetId) throw new ValidationError('Cible de fusion manquante.');
    if (targetId === id) throw new ValidationError('Fusion vers soi-même impossible.');
    const source = repo.get(dataDir, id);
    const target = repo.get(dataDir, targetId);
    if (source.status !== 'active' || target.status !== 'active') throw new ValidationError('Seuls les éléments actifs peuvent être fusionnés.');
    const field = kind === 'skill' ? 'body' : 'template';
    const maxChars = kind === 'skill' ? skills.MAX_BODY : commands.MAX_TEMPLATE;
    const marker = kind === 'skill' ? `## Fusionné depuis ${source.name}` : `Fusionné depuis /${source.name}`;
    const mergedText = `${String(target[field] || '').trim()}\n\n${marker}\n\n${String(source[field] || '').trim()}`.trim();
    if (mergedText.length > maxChars) {
      throw new ValidationError(`Fusion trop longue (${mergedText.length} caractères, maximum ${maxChars}). Raccourcissez les textes avant de fusionner.`);
    }
    const updated = repo.update(dataDir, target.id, { [field]: mergedText }, { source: 'review' });
    const archived = repo.archive(dataDir, source.id);
    audit.logEvent(dataDir, 'skill_review_applied', {
      action: 'merge',
      kind,
      id: source.id,
      name: source.name,
      targetId: target.id,
      targetName: target.name,
    });
    return { action: 'merge', kind, updated, archived };
  }
  throw new ValidationError('Action de revue inconnue.');
}

/** Audit périodique du corpus : rapport seul, aucune suppression ni archivage. */
function corpusAudit(dataDir) {
  const analysis = analyze(dataDir);
  const active = analysis.items.filter((item) => item.status === 'active');
  const archived = analysis.items.filter((item) => item.status === 'archived');
  const longDescriptions = [];
  const manyVersions = [];
  const dead = [];
  const duplicates = [];
  const unused = [];
  for (const item of analysis.items) {
    if (String(item.description || '').length > 220) {
      longDescriptions.push({ kind: item.kind, id: item.id, name: item.name, chars: String(item.description).length });
    }
    if ((item.findings || []).some((row) => row.code === 'many_versions')) {
      manyVersions.push({ kind: item.kind, id: item.id, name: item.name, versions: Number(item.version) || 1 });
    }
    if ((item.findings || []).some((row) => row.code === 'dead_reference')) {
      dead.push({ kind: item.kind, id: item.id, name: item.name });
    }
    if (item.mergeInto) {
      duplicates.push({ kind: item.kind, id: item.id, name: item.name, target: item.mergeInto.name, similarity: item.mergeInto.similarity });
    }
    if ((item.findings || []).some((row) => row.code === 'unused')) {
      unused.push({ kind: item.kind, id: item.id, name: item.name });
    }
  }
  const proposals = [];
  for (const row of duplicates.slice(0, 10)) {
    proposals.push({ action: 'merge', kind: row.kind, id: row.id, targetName: row.target, reason: `Méthode proche de ${row.target} (${Math.round(row.similarity * 100)} %).` });
  }
  for (const row of unused.slice(0, 10)) {
    proposals.push({ action: 'archive', kind: row.kind, id: row.id, reason: 'Aucune utilisation mesurée : archiver après vérification.' });
  }
  const report = {
    generatedAt: new Date().toISOString(),
    total: analysis.items.length,
    active: active.length,
    archived: archived.length,
    findings: {
      longDescriptions: longDescriptions.slice(0, 20),
      manyVersions: manyVersions.slice(0, 20),
      deadReferences: dead.slice(0, 20),
      duplicates: duplicates.slice(0, 20),
      unused: unused.slice(0, 20),
    },
    counts: {
      longDescriptions: longDescriptions.length,
      manyVersions: manyVersions.length,
      deadReferences: dead.length,
      duplicates: duplicates.length,
      unused: unused.length,
    },
    proposals: proposals.slice(0, 15),
    message: `${active.length} actif(s), ${archived.length} archivé(s). ${proposals.length} nettoyage(s) proposé(s) : aucune action automatique.`,
  };
  audit.logEvent(dataDir, 'skill_corpus_audit', { total: report.total, active: report.active, proposals: report.proposals.length });
  return report;
}

module.exports = {
  LONG_SKILL_CHARS,
  LONG_COMMAND_CHARS,
  SIMILARITY_THRESHOLD,
  fileOf,
  analyze,
  corpusAudit,
  llmReview,
  apply,
  similarity,
  deadReferences,
  load,
};
