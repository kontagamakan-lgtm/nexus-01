/** Restauration d'une sauvegarde exportée NEXUS-01. */
async function restoreState(raw, deps) {
  const {
    ValidationError,
    defaults,
    settingsPatch,
    CAPS,
    DEFAULT_GENOME,
    decrypt,
    decodedSecret,
    importRows,
    importModel,
    importTask,
    importChat,
    importGeneration,
    importEvent,
    normalizeDeletedModels,
    chatConversations,
    setReEncrypt,
    setState,
    saveNow,
  } = deps;

  if (raw && typeof raw === 'object' && raw.format === 'nexus-enc') {
    if (typeof raw.payload !== 'string' || !raw.payload) {
      throw new ValidationError('Ce fichier n’est pas une sauvegarde NEXUS-01.');
    }
    let decoded;
    try {
      decoded = JSON.parse(decodedSecret(await decrypt(raw.payload)));
    } catch {
      setReEncrypt(false);
      throw new ValidationError(
        'Cette sauvegarde est chiffrée pour un autre compte Windows, ou elle est abîmée.',
      );
    }
    raw = decoded;
    setReEncrypt(false);
  }
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    throw new ValidationError('Ce fichier n’est pas une sauvegarde NEXUS-01.');
  }
  const known = ['agent', 'models', 'tasks', 'chat', 'archivedChats', 'generations', 'events', 'settings'];
  if (!known.some((key) => key in raw)) {
    throw new ValidationError('Ce fichier n’est pas une sauvegarde NEXUS-01.');
  }
  const base = defaults();
  const settings = {};
  const source = raw.settings && typeof raw.settings === 'object' ? raw.settings : {};
  for (const key of Object.keys(source)) {
    try {
      Object.assign(settings, settingsPatch({ [key]: source[key] }));
    } catch {
      // Une valeur abimee ne doit pas annuler les autres reglages valides.
    }
  }
  const seen = { ids: new Set(), names: new Set() };
  const models = importRows(raw.models, 50, false, (row) => importModel(row, seen));
  const tasks = importRows(raw.tasks, CAPS.tasks, false, importTask);
  const chat = importRows(raw.chat, CAPS.chat, true, importChat);
  const generations = importRows(raw.generations, CAPS.generations, true, importGeneration);
  const events = importRows(raw.events, CAPS.events, false, importEvent);
  const next = {
    ...base,
    agent: {
      ...base.agent,
      ...(raw.agent && typeof raw.agent === 'object' ? raw.agent : {}),
      genome: { ...DEFAULT_GENOME, ...(raw.agent?.genome || {}) },
    },
    settings: {
      ...base.settings,
      ...settings,
      apiKey: '',
      apiKeyCipher: '',
      magnitudeRemoteKey: '',
      magnitudeRemoteKeyCipher: '',
      onboardingDone: Boolean(source.onboardingDone),
      windowBounds:
        source.windowBounds && typeof source.windowBounds === 'object'
          ? source.windowBounds
          : null,
    },
    models: models.rows,
    deletedModels: normalizeDeletedModels(raw.deletedModels),
    tasks: tasks.rows,
    chat: chat.rows,
    archivedChats: chatConversations.normalizeArchived(raw.archivedChats),
    generations: generations.rows,
    events: events.rows,
    usage: { date: '', calls: 0, tokens: 0 },
  };
  next.agent.generation = Number(next.agent.generation) || 1;
  next.agent.fitness = Number(next.agent.fitness) || 50;
  next.agent.tasks_processed = Number(next.agent.tasks_processed) || 0;
  if (next.settings.judgeModel && !next.models.some((m) => m.id === next.settings.judgeModel)) {
    next.settings.judgeModel = '';
  }
  setState(next);
  await saveNow();
  const skipped = models.skipped + tasks.skipped + chat.skipped + generations.skipped + events.skipped;
  return { ok: true, models: next.models.length, tasks: next.tasks.length, skipped };
}

module.exports = { restoreState };
