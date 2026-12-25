'use strict';

function createModelStore({ getState, save, ValidationError, randomUUID, PALETTE, createModelInput, updateModelInput }) {
  function deletedModelKey(apiModel) {
    return String(apiModel || '').trim().toLowerCase();
  }

  function normalizeDeletedModels(value) {
    const rows = Array.isArray(value) ? value : [];
    const seen = new Set();
    const list = [];
    for (const row of rows) {
      if (!row || typeof row !== 'object' || Array.isArray(row)) continue;
      const apiModel = typeof row.api_model === 'string' ? row.api_model.trim().slice(0, 120) : '';
      const key = deletedModelKey(apiModel);
      if (!key || seen.has(key)) continue;
      seen.add(key);
      list.push({
        api_model: apiModel,
        name: typeof row.name === 'string' ? row.name.trim().slice(0, 80) : '',
        provider: typeof row.provider === 'string' ? row.provider.trim().slice(0, 60) : '',
        deleted_at: typeof row.deleted_at === 'string' ? row.deleted_at : '',
      });
      if (list.length >= 1000) break;
    }
    return list;
  }

  function listModels() {
    return structuredClone(getState().models);
  }

  function getModel(id) {
    return getState().models.find((m) => m.id === id) || null;
  }

  function listDeletedModels() {
    const state = getState();
    return structuredClone(Array.isArray(state.deletedModels) ? state.deletedModels : []);
  }

  function isModelDeleted(apiModel) {
    const state = getState();
    const key = deletedModelKey(apiModel);
    if (!key) return false;
    return (Array.isArray(state.deletedModels) ? state.deletedModels : []).some(
      (row) => deletedModelKey(row?.api_model) === key,
    );
  }

  function createModel(input) {
    const state = getState();
    const clean = createModelInput(input);
    if (state.models.some((m) => m.name.toLowerCase() === clean.name.toLowerCase())) {
      throw new ValidationError('Un modèle porte déjà ce nom.');
    }
    const key = deletedModelKey(clean.api_model);
    if (key && Array.isArray(state.deletedModels) && state.deletedModels.length > 0) {
      state.deletedModels = state.deletedModels.filter(
        (row) => deletedModelKey(row?.api_model) !== key,
      );
    }
    const model = {
      id: randomUUID(),
      ...clean,
      status: 'active',
      weight: 1,
      tasks_completed: 0,
      successes: 0,
      avg_score: 0.5,
      color: PALETTE[state.models.length % PALETTE.length],
      created_at: new Date().toISOString(),
    };
    state.models.push(model);
    save();
    return structuredClone(model);
  }

  function updateModel(id, input) {
    const state = getState();
    const model = state.models.find((m) => m.id === id);
    if (!model) throw new ValidationError('Modèle introuvable.');
    const patch = updateModelInput(input);
    if (patch.name) {
      const clash = state.models.some(
        (m) => m.id !== id && m.name.toLowerCase() === patch.name.toLowerCase(),
      );
      if (clash) throw new ValidationError('Un modèle porte déjà ce nom.');
    }
    Object.assign(model, patch);
    const key = deletedModelKey(model.api_model);
    if (key && Array.isArray(state.deletedModels) && state.deletedModels.length > 0) {
      state.deletedModels = state.deletedModels.filter(
        (row) => deletedModelKey(row?.api_model) !== key,
      );
    }
    save();
    return structuredClone(model);
  }

  function deleteModel(id) {
    const state = getState();
    const model = state.models.find((m) => m.id === id);
    if (!model) throw new ValidationError('Modèle introuvable.');
    state.models = state.models.filter((m) => m.id !== id);
    const key = deletedModelKey(model.api_model);
    if (key) {
      const previous = Array.isArray(state.deletedModels) ? state.deletedModels : [];
      state.deletedModels = normalizeDeletedModels([
        ...previous.filter((row) => deletedModelKey(row?.api_model) !== key),
        {
          api_model: String(model.api_model || '').trim().slice(0, 120),
          name: String(model.name || '').trim().slice(0, 80),
          provider: String(model.provider || '').trim().slice(0, 60),
          deleted_at: new Date().toISOString(),
        },
      ]);
    }
    if (state.settings.judgeModel === id) state.settings.judgeModel = '';
    save();
    return { ok: true };
  }

  function bumpModelStats(updates) {
    const state = getState();
    for (const update of updates) {
      const model = state.models.find((m) => m.id === update.model_id);
      if (!model) continue;
      const previous = model.tasks_completed || 0;
      const next = previous + 1;
      const avg = (Number(model.avg_score || 0.5) * previous + update.score) / next;
      model.tasks_completed = next;
      model.avg_score = Math.round(avg * 1000) / 1000;
      if (update.won) model.successes = (model.successes || 0) + 1;
    }
    save();
  }

  return {
    deletedModelKey,
    normalizeDeletedModels,
    listModels,
    getModel,
    listDeletedModels,
    isModelDeleted,
    createModel,
    updateModel,
    deleteModel,
    bumpModelStats,
  };
}

module.exports = { createModelStore };
