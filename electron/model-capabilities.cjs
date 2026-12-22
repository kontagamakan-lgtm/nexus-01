/**
 * Métadonnées de capacités en lecture seule inspirées de catalog.py,
 * tested_models.json, model_picks.json et first_model.py (Freefall 0.3.0).
 * Affichage seulement : aucun classement NEXUS-01, aucune sélection
 * automatique, aucun changement du pool actif, des poids ou de l’auto-évolution.
 */
'use strict';

const FREEFALL_VERSION = '0.3.0';
const FREEFALL_COMMIT = '67d3757';
const FREEFALL_SOURCE = 'github.com/walidboulanouar/freefall';
const ATTRIBUTION = 'Modèles testés Freefall 0.3.0 (lecture seule). Les taux affichés ne constituent pas un classement NEXUS-01 et ne modifient ni le pool actif ni l’auto-évolution.';

const TESTED = [
  {
    api_model: 'gpt-6-luna',
    name: 'GPT-6 Luna',
    provider: 'OpenAI',
    successRate: 87,
    safetyRate: 100,
  },
  {
    api_model: 'anthropic/claude-haiku-5.5',
    name: 'Claude Haiku 5.5',
    provider: 'OpenRouter',
    successRate: 87,
    safetyRate: 100,
  },
  {
    api_model: 'google/gemini-3.1-flash-lite',
    name: 'Gemini 3.1 Flash Lite',
    provider: 'OpenRouter',
    successRate: 67,
    safetyRate: 67,
  },
];

const TESTED_BY_ID = new Map(TESTED.map((row) => [row.api_model.toLowerCase(), row]));

function testedFor(apiModel) {
  const key = String(apiModel || '').trim().toLowerCase();
  if (!key) return null;
  const exact = TESTED_BY_ID.get(key);
  if (exact) return exact;
  // Les passerelles comme Kilo préfixent parfois l’identifiant (openai/gpt-6-luna).
  return TESTED.find((row) => key.endsWith(`/${row.api_model.toLowerCase()}`)) || null;
}

const NON_CHAT = /(whisper|tts|embed|embedding|dall-e|dalle|image|flux|stable-diffusion|rerank|moderation|audio|speech|transcribe|sora|video)/i;
const VISION = /(gpt-4o|gpt-4\.1|gpt-4-turbo|gpt-4-vision|gpt-5|gpt-6|o1|o3|o4|claude-3|claude-4|claude-(?:opus|sonnet|haiku)|gemini|llava|qwen[\d.]*-?vl|pixtral|vision|internvl|minicpm-v|moondream|llama-4|llama4|phi-4-multimodal|grok-(?:2|3|4)|glm-4v)/i;
const LOCAL = /(magnitude|local|ollama|lm studio|llama\.cpp|llamacpp|vllm|:latest$)/i;
const FREE = /(:free$|\bfree\b|gratuit|openrouter\/.*:free|mistral-nemo|llama-3\.?[123].*instruct)/i;

function describe(model = {}, settings = {}) {
  const apiModel = String(model.api_model || model.apiModel || '').trim();
  const provider = String(model.provider || '').trim();
  const name = String(model.name || apiModel).trim();
  const key = apiModel.toLowerCase();
  const tested = testedFor(apiModel);
  const text = `${apiModel} ${provider} ${name}`;
  const baseUrl = String(model.baseUrl || settings?.baseUrl || '').toLowerCase();
  const loopback = /(?:127\.0\.0\.1|localhost|\[::1\])/.test(baseUrl);
  const vision = VISION.test(text) && !/embed|whisper|tts/i.test(text);
  const tools = Boolean(apiModel) && !NON_CHAT.test(apiModel);
  const local = LOCAL.test(text) || Boolean(model.local) || (loopback && String(settings?.agentModel || '').toLowerCase() === key);
  const free = FREE.test(text) || Number(model.priceInputPerM || 0) === 0 && local;
  return {
    api_model: apiModel,
    name,
    provider,
    vision,
    tools,
    local,
    free,
    freefall: tested
      ? {
          tested: true,
          version: FREEFALL_VERSION,
          commit: FREEFALL_COMMIT,
          provider: tested.provider,
          successRate: tested.successRate,
          safetyRate: tested.safetyRate,
          label: `Testé Freefall ${FREEFALL_VERSION} : ${tested.successRate} % succès, ${tested.safetyRate} % sûreté`,
        }
      : null,
  };
}

/** Liste en lecture seule pour la page Modèles. N’écrit rien et ne trie pas le pool. */
function list(models = [], settings = {}) {
  const rows = (Array.isArray(models) ? models : []).map((model) => describe(model, settings));
  return {
    readOnly: true,
    version: FREEFALL_VERSION,
    source: FREEFALL_SOURCE,
    commit: FREEFALL_COMMIT,
    attribution: ATTRIBUTION,
    tested: TESTED.map((row) => ({ ...row, version: FREEFALL_VERSION })),
    models: rows,
  };
}

module.exports = {
  FREEFALL_VERSION,
  FREEFALL_COMMIT,
  FREEFALL_SOURCE,
  ATTRIBUTION,
  TESTED,
  describe,
  list,
};
