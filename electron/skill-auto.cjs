/**
 * Détecte une compétence active demandée par son nom et la charge avant le premier appel modèle.
 * Le résultat passe par l’outil skill_read, l’enveloppe non fiable et la limite de lecture complète.
 */
const skills = require('./skills.cjs');
const context = require('./context.cjs');
const untrusted = require('./untrusted.cjs');
const { redactText, safePreview } = require('./security.cjs');

const MAX_AUTO_SKILLS = 2;
const MAX_WINDOW = 80;
const NORMAL_OBSERVATION_CHARS = 10000;
const TRIGGER_RE = /\b(?:utilise|utiliser|applique|appliquer|charge|charger|lis|lire|suit|suivre|emploie|employer|avec|via|use|using|apply|load|read|skill|competence)\b/;

function normalize(value) {
  return String(value || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
}

function escapeRegExp(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function mentionsSkill(prompt, skill) {
  const text = normalize(prompt);
  const name = normalize(skill.name);
  if (!text || !name) return false;
  const re = new RegExp(`(^|[^a-z0-9_-])${escapeRegExp(name)}($|[^a-z0-9_-])`, 'g');
  let match;
  while ((match = re.exec(text))) {
    const start = match.index + match[1].length;
    const before = text.slice(Math.max(0, start - MAX_WINDOW), start);
    const after = text.slice(start + name.length, start + name.length + MAX_WINDOW);
    if (TRIGGER_RE.test(before) || TRIGGER_RE.test(after)) return true;
  }
  return false;
}

/** Compétences actives demandées par le prompt ou par le nom d’une commande explicite. */
function requestedSkills(dataDir, state = {}) {
  let active = [];
  try {
    active = skills.list(dataDir, { includeArchived: false });
  } catch {
    return [];
  }
  const command = normalize(state.command);
  const prompt = state.prompt || '';
  const found = [];
  for (const skill of active) {
    if (command) {
      if (normalize(skill.name) === command) found.push(skill);
      continue;
    }
    if (mentionsSkill(prompt, skill)) found.push(skill);
  }
  return found.slice(0, MAX_AUTO_SKILLS);
}

async function preloadRequested(dataDir, state, options = {}) {
  const toolbox = options.toolbox;
  if (!toolbox || typeof toolbox.execute !== 'function' || !state || !Array.isArray(state.messages)) return [];
  const wanted = requestedSkills(dataDir, state);
  if (wanted.length === 0) return [];
  const emit = typeof options.emit === 'function' ? options.emit : () => {};
  const trace = options.trace || null;
  state.callCounts = state.callCounts && typeof state.callCounts === 'object' ? state.callCounts : {};
  state.toolLog = Array.isArray(state.toolLog) ? state.toolLog : [];
  const loaded = [];
  for (const skill of wanted) {
    const args = { name: skill.name };
    const signature = `skill_read:${JSON.stringify(args)}`;
    if (state.callCounts[signature]) continue;
    const step = Math.max(1, Number(state.steps) || 0);
    const toolStarted = Date.now();
    const callContent = `<tool_call>${JSON.stringify({ name: 'skill_read', arguments: args })}</tool_call>`;
    emit('tool_start', {
      runId: state.runId,
      step,
      tool: 'skill_read',
      argumentsPreview: safePreview(args, 300),
    });
    try {
      const result = await toolbox.execute('skill_read', args, {
        runId: state.runId,
        settings: options.settings || {},
        autonomy: Boolean(state.autonomy),
        allowDangerous: Boolean(state.allowDangerous),
        baseDir: options.baseDir || '',
        manageContext: options.manageContext,
      });
      let observation = redactText(JSON.stringify(result ?? null));
      const fullSkill = context.isFullSkillRead({ name: 'skill_read', arguments: args }, true, observation.length);
      const limit = fullSkill ? context.FULL_SKILL_CHARS : NORMAL_OBSERVATION_CHARS;
      const truncated = observation.length > limit;
      if (truncated) observation = `${observation.slice(0, limit)}\n[observation tronquée]`;
      const wrapped = untrusted.inspectAndLog(dataDir, 'skill_read', observation, {
        runId: state.runId,
        tool: 'skill_read',
      });
      state.messages.push({ role: 'assistant', content: callContent });
      state.messages.push({
        role: 'user',
        content: `[Résultat outil skill_read]\n${wrapped.text}`,
        ...(fullSkill ? { pinned: true } : {}),
      });
      state.toolCalls = (Number(state.toolCalls) || 0) + 1;
      state.toolLog.push({ tool: 'skill_read', ok: true, sensitive: false, step, at: new Date().toISOString() });
      state.callCounts[signature] = 1;
      try {
        trace?.append(dataDir, state.runId, 'tool_call', {
          step,
          tool: 'skill_read',
          arguments: args,
          replayable: true,
          auto: true,
        });
        trace?.append(dataDir, state.runId, 'tool_result', {
          step,
          tool: 'skill_read',
          ok: true,
          summary: 'Compétence chargée automatiquement.',
          durationMs: Date.now() - toolStarted,
          auto: true,
        });
      } catch {
        // Trace non bloquante.
      }
      emit('tool_result', {
        runId: state.runId,
        step,
        tool: 'skill_read',
        ok: true,
        summary: safePreview(result, 400),
        truncated,
        durationMs: Date.now() - toolStarted,
      });
      loaded.push(skill.name);
    } catch (err) {
      const message = `Erreur outil skill_read : ${String(err?.message || 'échec').slice(0, 500)}`;
      state.toolErrors = state.toolErrors && typeof state.toolErrors === 'object' ? state.toolErrors : {};
      state.toolErrors.skill_read = (state.toolErrors.skill_read || 0) + 1;
      state.toolLog.push({ tool: 'skill_read', ok: false, sensitive: false, step, at: new Date().toISOString() });
      state.messages.push({ role: 'assistant', content: callContent });
      state.messages.push({ role: 'user', content: `[Résultat outil skill_read]\n${message}` });
      emit('tool_result', {
        runId: state.runId,
        step,
        tool: 'skill_read',
        ok: false,
        summary: message.slice(0, 400),
        truncated: false,
        durationMs: Date.now() - toolStarted,
      });
    }
  }
  return loaded;
}

module.exports = {
  requestedSkills,
  preloadRequested,
};
