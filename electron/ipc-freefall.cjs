/**
 * Canaux IPC des ajouts Freefall : pack Markdown, scénarios opt-in, arrêt
 * d’urgence, routines, notes contextuelles, dictée locale, métadonnées de
 * modèles en lecture seule et chronométrage. Aucun outil agent ajouté,
 * auto-évolution inchangée.
 */
'use strict';

const freefallPack = require('./freefall-pack.cjs');
const freefallScenario = require('./freefall-scenario.cjs');
const emergencyStop = require('./emergency-stop.cjs');
const routines = require('./routines.cjs');
const siteNotes = require('./site-notes.cjs');
const voice = require('./voice.cjs');
const chatterbox = require('./chatterbox.cjs');
const modelCapabilities = require('./model-capabilities.cjs');
const timing = require('./timing.cjs');
const traces = require('./traces.cjs');
const audit = require('./audit.cjs');
const { ValidationError } = require('./errors.cjs');

function installShortcut(app, callback) {
  if (!app || typeof app.whenReady !== 'function') return false;
  let electron;
  try {
    electron = require('electron');
  } catch {
    return false;
  }
  const globalShortcut = electron && electron.globalShortcut;
  if (!globalShortcut || typeof globalShortcut.register !== 'function') return false;
  const register = () => {
    try {
      const ok = globalShortcut.register(emergencyStop.SHORTCUT, () => {
        try {
          callback('shortcut');
        } catch {
          // L’arrêt d’urgence ne doit jamais lever.
        }
      });
      if (app && typeof app.on === 'function') {
        app.on('will-quit', () => {
          try {
            globalShortcut.unregister(emergencyStop.SHORTCUT);
          } catch {
            // Raccourci déjà retiré.
          }
        });
      }
      return ok;
    } catch {
      return false;
    }
  };
  try {
    if (typeof app.isReady === 'function' && !app.isReady()) {
      Promise.resolve(app.whenReady()).then(register).catch(() => {});
      return true;
    }
    return register();
  } catch {
    return false;
  }
}

function registerFreefall(input = {}) {
  const handle = typeof input.handle === 'function' ? input.handle : () => {};
  const dataDir = input.dataDir || '';
  const store = input.store || { getSettings: () => ({}), listModels: () => [] };
  const services = input.services || {};
  const settings = () => {
    try {
      return store.getSettings() || {};
    } catch {
      return {};
    }
  };
  const stopAll = (source) => emergencyStop.runEmergencyStop({
    dataDir,
    source,
    agent: services.agent,
    autonomy: services.autonomy,
    approval: services.approval,
    toolbox: services.toolbox,
  });

  // Pack Markdown Freefall : synchronisé automatiquement au démarrage, import manuel disponible, source distincte de l’auto-évolution.
  handle('freefall:list', () => freefallPack.list());
  handle('freefall:import', (payload) => freefallPack.importItems(dataDir, payload || {}));
  // Cas de sécurité Freefall : opt-in, ajoutés par clic hors des 21 scénarios par défaut.
  handle('freefall:scenario', () => freefallScenario.addFreefallScenarios(dataDir));

  // Arrêt d’urgence global : bouton, double Échap ou raccourci global.
  handle('freefall:emergency-stop', (payload) => stopAll(String(payload?.source || 'button').slice(0, 40)));
  installShortcut(input.app, () => stopAll('shortcut'));

  // Routines : validation humaine avant enregistrement et avant rejeu.
  handle('freefall:routines-list', () => routines.list(dataDir));
  handle('freefall:routine-save', (payload) => routines.saveCandidate(dataDir, payload || {}));
  handle('freefall:routine-replay', (payload) => routines.replay(dataDir, payload || {}, {
    agent: services.agent,
    settings: settings(),
  }));
  handle('freefall:routine-remove', (payload) => routines.remove(dataDir, payload || {}));

  // Notes contextuelles par domaine ou outil (artefact chiffré site-notes.json).
  handle('freefall:site-notes-list', () => siteNotes.list(dataDir));
  handle('freefall:site-notes-save', (payload) => siteNotes.upsert(dataDir, payload || {}));
  handle('freefall:site-notes-remove', (payload) => siteNotes.remove(dataDir, payload || {}));

  // Dictée locale : serveur whisper.cpp sur 127.0.0.1 uniquement.
  handle('freefall:voice-transcribe', async (payload) => {
    const current = settings();
    if (current.voiceSttEnabled !== true) {
      throw new ValidationError('La dictée locale est désactivée. Activez-la dans Paramètres > Agent.');
    }
    const url = voice.normalizeSttUrl(current.voiceSttUrl || voice.DEFAULT_URL);
    try {
      const result = await voice.transcribe({
        audioBase64: payload?.audioBase64,
        mime: payload?.mime,
        language: payload?.language,
        url,
      }, { fetchImpl: input.fetchImpl });
      audit.logEvent(dataDir, 'freefall_voice_transcribe', { ok: true, chars: result.text.length, local: true });
      return result;
    } catch (err) {
      audit.logEvent(dataDir, 'freefall_voice_transcribe', {
        ok: false,
        code: String(err?.code || 'error').slice(0, 40),
      });
      throw err;
    }
  });

  // Lecture vocale locale optionnelle : pont Chatterbox sur 127.0.0.1 uniquement.
  handle('freefall:voice-synthesize', async (payload) => {
    const current = settings();
    if (current.voiceTtsEnabled !== true) {
      throw new ValidationError('La lecture vocale est désactivée. Activez-la dans Paramètres > Agent.');
    }
    if (current.voiceTtsEngine !== 'chatterbox') {
      throw new ValidationError('Le moteur Chatterbox n’est pas sélectionné dans Paramètres > Agent.');
    }
    const url = chatterbox.normalizeTtsUrl(current.voiceChatterboxUrl || chatterbox.DEFAULT_URL);
    try {
      const result = await chatterbox.synthesize({
        text: payload?.text,
        url,
        model: current.voiceChatterboxModel,
        language: current.voiceChatterboxLanguage,
        exaggeration: current.voiceChatterboxExaggeration,
        cfgWeight: current.voiceChatterboxCfgWeight,
        temperature: current.voiceChatterboxTemperature,
        referencePath: current.voiceChatterboxReferencePath,
      }, {
        allowedRoot: current.allowedRoot || '',
        consent: current.voiceChatterboxCloningConsent === true,
        fetchImpl: input.fetchImpl,
      });
      audit.logEvent(dataDir, 'freefall_voice_synthesize', {
        ok: true,
        chars: String(payload?.text || '').trim().length,
        model: result.model,
        bytes: result.bytes,
        local: true,
        watermark: result.watermark,
      });
      return result;
    } catch (err) {
      audit.logEvent(dataDir, 'freefall_voice_synthesize', {
        ok: false,
        code: String(err?.code || 'error').slice(0, 40),
      });
      throw err;
    }
  });
  handle('freefall:voice-chatterbox-health', async (payload) => {
    const current = settings();
    const url = chatterbox.normalizeTtsUrl(payload?.url || current.voiceChatterboxUrl || chatterbox.DEFAULT_URL);
    return chatterbox.checkHealth({ url }, { fetchImpl: input.fetchImpl });
  });

  // Métadonnées de capacités en lecture seule (aucune sélection automatique).
  handle('freefall:model-capabilities', () => modelCapabilities.list(
    typeof store.listModels === 'function' ? store.listModels() : [],
    settings(),
  ));

  // Retour utilisateur mesuré côté interface et ajouté à la trace existante.
  handle('freefall:timing-mark', (payload) => {
    const runId = String(payload?.runId || '').trim();
    const value = Number(payload?.ms);
    if (!runId || !Number.isFinite(value) || value <= 0) return { ok: false, ms: 0 };
    const out = timing.markUserReturn(traces, dataDir, runId, value);
    if (out.ok) audit.logEvent(dataDir, 'timing_marked', { runId, phase: 'user_return_ms', ms: Math.round(value) });
    return out;
  });
}

module.exports = { registerFreefall, installShortcut };
