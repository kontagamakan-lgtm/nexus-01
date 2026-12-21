/**
 * Catalogue unique des fournisseurs gratuits compatibles OpenAI.
 * Sert aux presets, au filtrage de /models, aux avertissements et a allowNoKey.
 * Aucune clé n'est stockée ici.
 */

const PROVIDERS = [
  {
    id: 'groq',
    label: 'Groq',
    country: 'US',
    baseUrl: 'https://api.groq.com/openai/v1',
    keyless: false,
    poolPolicy: 'active',
    autoPool: true,
    maxParallelHint: 2,
    freeModels: ['openai/gpt-oss-120b', 'openai/gpt-oss-20b', 'qwen/qwen3.8-27b'],
    quota: '10 RPM, 100 requêtes/jour, 8 000 TPM, 200 000 jetons/jour par modèle',
    notes: '3 modèles gratuits, adaptés au trio de comparaison. maxParallel=2 : le 3e modèle sert de juge.',
    warning: '',
    test: (id) => ['openai/gpt-oss-120b', 'openai/gpt-oss-20b', 'qwen/qwen3.8-27b'].includes(id.toLowerCase()),
  },
  {
    id: 'axforge',
    label: 'AxForge',
    country: 'IE',
    baseUrl: 'https://api.axforge.ai/v1',
    keyless: false,
    poolPolicy: 'active',
    autoPool: true,
    maxParallelHint: null,
    freeModels: ['qwen3.8-27b', 'qwen3.8-flash-next', 'glm-5.3-flash', 'mimo-v2.6-flash'],
    quota: '3 M jetons / 30 jours, partagés entre les modèles',
    notes: 'Fournisseur européen (Stockholm), sans journalisation applicative revendiquée. Vérification par carte requise, rien n’est débité.',
    warning: 'Vérification par carte bancaire requise (aucun débit).',
  },
  {
    id: 'gemini',
    label: 'Google Gemini',
    country: 'US',
    baseUrl: 'https://generativelanguage.googleapis.com/v1beta/openai',
    keyless: false,
    poolPolicy: 'comparison',
    autoPool: true,
    maxParallelHint: null,
    freeModels: [
      'gemini-3.8-flash',
      'gemini-3.6-flash',
      'gemini-3.5-flash-lite',
      'gemini-3.1-flash-lite',
      'gemini-2.5-flash-lite',
      'gemma-4-31b-it',
      'gemma-4-26b-a4b-it',
    ],
    quota: 'Quotas gratuits variables selon le modèle',
    notes: 'Fournisseur de comparaison ou de secours. Les prompts du niveau gratuit peuvent être utilisés par Google pour améliorer ses produits.',
    warning: 'Confidentialité : sur le niveau gratuit, Google peut utiliser vos prompts pour améliorer ses produits. N’envoyez pas de données sensibles.',
    test: (id) => /^(?:models\/)?(?:gemini-[0-9][\w.-]*flash[\w.-]*|gemma-[\w.-]+)$/i.test(id),
  },
  {
    id: 'cloudflare',
    label: 'Cloudflare Workers AI',
    country: 'US',
    baseUrl: 'https://api.cloudflare.com/client/v4/accounts/{account_id}/ai/v1',
    keyless: false,
    poolPolicy: 'comparison',
    autoPool: true,
    maxParallelHint: null,
    freeModels: [
      '@cf/meta/llama-3.3-70b-instruct-fp8-fast',
      '@cf/meta/llama-4-scout-17b-16e-instruct',
      '@cf/openai/gpt-oss-120b',
      '@cf/google/gemma-4-26b-a4b-it',
      '@cf/zai-org/glm-4.7-flash',
      '@cf/mistralai/mistral-small-3.1-24b-instruct',
    ],
    quota: '10 000 neurones/jour (partagés)',
    notes: 'Remplacez {account_id} par l’identifiant de votre compte Cloudflare. Comparaison ou secours.',
    warning: 'Remplacez {account_id} dans l’adresse par l’identifiant de votre compte Cloudflare.',
  },
  {
    id: 'nvidia',
    label: 'NVIDIA NIM',
    country: 'US',
    baseUrl: 'https://integrate.api.nvidia.com/v1',
    keyless: false,
    poolPolicy: 'comparison',
    autoPool: false,
    devTestOnly: true,
    maxParallelHint: null,
    freeModels: ['nvidia/nemotron-3-ultra-550b-a55b'],
    quota: 'Limites par modèle, membership NVIDIA Developer Program',
    notes: 'Réservé au développement et aux tests (conditions NVIDIA Developer Program). Les modèles ajoutés restent inactifs par défaut.',
    warning: 'Restriction développement/test uniquement : n’utilisez pas NVIDIA NIM en production. Les modèles sont ajoutés inactifs.',
    test: (id) => /^(?:nvidia\/)?nemotron/i.test(id),
  },
  {
    id: 'openrouter',
    label: 'OpenRouter',
    country: 'US',
    baseUrl: 'https://openrouter.ai/api/v1',
    keyless: false,
    poolPolicy: 'evaluation',
    autoPool: false,
    maxParallelHint: null,
    freeModels: [
      'openrouter/free',
      'google/gemma-4-26b-a4b-it:free',
      'google/gemma-4-31b-it:free',
      'nvidia/nemotron-3.5-lightning:free',
      'nvidia/nemotron-3-ultra-550b-a55b:free',
      'nvidia/nemotron-3.5-super-vl:free',
      'nvidia/nemotron-3-nano-omni-30b-a3b-reasoning:free',
    ],
    quota: '20 RPM, 50 requêtes/jour',
    notes: 'Modèles :free uniquement, pour évaluations ponctuelles ou secours. jamais dans le pool actif permanent.',
    warning: 'OpenRouter :free seulement, évaluations ponctuelles ou secours (50 requêtes/jour). Les modèles sont ajoutés inactifs.',
    test: (id) => id.endsWith(':free') || id.toLowerCase() === 'openrouter/free',
  },
  {
    id: 'cohere',
    label: 'Cohere',
    country: 'CA',
    baseUrl: 'https://api.cohere.ai/compatibility/v1',
    keyless: false,
    poolPolicy: 'connection',
    autoPool: false,
    maxParallelHint: null,
    freeModels: [],
    quota: '20 RPM, 1 000 appels/mois (essai)',
    notes: 'Usage non commercial uniquement. Connexion nommée ou secours ponctuel, hors pool actif permanent.',
    warning: 'Clé d’essai non commerciale (1 000 appels/mois) : connexion nommée ou secours ponctuel, modèles ajoutés inactifs.',
    test: (id) => /^(?:command-|aya-)/i.test(id),
  },
  {
    id: 'zai',
    label: 'Z AI (Zhipu AI)',
    country: 'CN',
    baseUrl: 'https://open.bigmodel.cn/api/paas/v4',
    keyless: false,
    poolPolicy: 'connection',
    autoPool: false,
    maxParallelHint: null,
    freeModels: ['glm-4.7-flash', 'glm-4.5-flash', 'glm-4.6v-flash'],
    quota: '1 requête simultanée',
    notes: 'Connexion nommée ou secours ponctuel, hors pool actif permanent.',
    warning: '1 requête simultanée : connexion nommée ou secours ponctuel, modèles ajoutés inactifs.',
    test: (id) => /^glm-4\.(?:7|5|6v)-flash/i.test(id),
  },
  {
    id: 'runcrate',
    label: 'Runcrate',
    country: 'US',
    baseUrl: 'https://api.runcrate.ai/v1',
    keyless: false,
    poolPolicy: 'connection',
    autoPool: false,
    maxParallelHint: null,
    freeModels: [
      'deepseek-ai/DeepSeek-V4.1-Flash',
      'zai-org/GLM-5.3-Flash',
      'zai-org/GLM-5.3',
      'Qwen/Qwen3.8-Flash',
      'openai/gpt-oss-120b',
    ],
    quota: 'Allocation hebdomadaire partagée (réinitialisée le lundi)',
    notes: 'Connexion GitHub sans carte (compte de 30 jours minimum). Connexion nommée ou secours ponctuel.',
    warning: 'Allocation hebdomadaire partagée : connexion nommée ou secours ponctuel, modèles ajoutés inactifs.',
    test: (id) => [
      'deepseek-ai/deepseek-v4.1-flash',
      'zai-org/glm-5.3-flash',
      'zai-org/glm-5.3',
      'qwen/qwen3.8-flash',
      'openai/gpt-oss-120b',
    ].includes(id.toLowerCase()),
  },
  {
    id: 'aion',
    label: 'Aion Labs',
    country: 'IL',
    baseUrl: 'https://api.aionlabs.ai/v1',
    keyless: false,
    poolPolicy: 'connection',
    autoPool: false,
    maxParallelHint: null,
    freeModels: [
      'aion-labs/aion-2.0',
      'aion-labs/aion-rp-llama-3.1-8b',
      'aion-labs/aion-3.0',
      'aion-labs/aion-3.0-mini',
    ],
    quota: '15 RPM, 20 000 jetons/jour',
    notes: 'Vérification de carte requise (non débitée). Connexion nommée ou secours ponctuel.',
    warning: '20 000 jetons/jour : connexion nommée ou secours ponctuel, modèles ajoutés inactifs.',
    test: (id) => ['aion-labs/aion-2.0', 'aion-labs/aion-rp-llama-3.1-8b', 'aion-labs/aion-3.0', 'aion-labs/aion-3.0-mini'].includes(id.toLowerCase()),
  },
  {
    id: 'gonka',
    label: 'Gonka Broker',
    country: 'US',
    baseUrl: 'https://proxy.gonkabroker.com/v1',
    keyless: false,
    poolPolicy: 'connection',
    autoPool: false,
    maxParallelHint: null,
    freeModels: [
      'MiniMaxAI/MiniMax-M2.7',
      'deepseek-ai/DeepSeek-V4-Flash-0731',
      'zai-org/GLM-5.3-Flash',
    ],
    quota: '~1 M jetons/mois partagés, catalogue rotatif',
    notes: 'Vérification par téléphone requise. Connexion nommée ou secours ponctuel.',
    warning: 'Environ 1 M jetons/mois partagés : connexion nommée ou secours ponctuel, modèles ajoutés inactifs.',
    test: (id) => [
      'minimaxai/minimax-m2.7',
      'deepseek-ai/deepseek-v4-flash-0731',
      'zai-org/glm-5.3-flash',
    ].includes(id.toLowerCase()),
  },
  {
    id: 'inpherio',
    label: 'Inpherio',
    country: 'GB',
    baseUrl: 'https://inpherio.co.uk/v1',
    keyless: false,
    poolPolicy: 'connection',
    autoPool: false,
    maxParallelHint: null,
    freeModels: ['gemma4:e4b', 'qwen3.5:2b', 'qwen3.5:0.8b', 'granite3.3:2b'],
    quota: '25 appels/jour max (partagés), environ 20 000 jetons/jour',
    notes: 'Compte vérifié avec 2FA. Connexion nommée ou secours ponctuel, jamais dans le pool actif permanent.',
    warning: 'Quota faible (25 appels/jour, ~20k jetons/jour) : connexion nommée ou secours ponctuel, modèles ajoutés inactifs.',
    test: (id) => ['gemma4:e4b', 'qwen3.5:2b', 'qwen3.5:0.8b', 'granite3.3:2b'].includes(id.toLowerCase()),
  },
  {
    id: 'ovhcloud',
    label: 'OVHcloud AI Endpoints',
    country: 'FR',
    baseUrl: 'https://oai.endpoints.kepler.ai.cloud.ovh.net/v1',
    keyless: true,
    poolPolicy: 'connection',
    autoPool: false,
    maxParallelHint: null,
    freeModels: [
      'Qwen3.5-397B-A17B',
      'gpt-oss-120b',
      'gpt-oss-20b',
      'Meta-Llama-3_3-70B-Instruct',
      'Qwen3.8-27B',
      'Qwen3.6-27B',
      'Qwen3.5-9B',
      'Qwen2.5-VL-72B-Instruct',
      'Mistral-Small-3.2-24B-Instruct',
    ],
    quota: '2 RPM par IP et par modèle (palier anonyme)',
    notes: 'Palier anonyme sans clé : cochez « Autoriser sans clé » (allowNoKey). Quota faible, hors pool actif permanent.',
    warning: '2 RPM : connexion nommée ou secours ponctuel. Sans clé : activez explicitement allowNoKey, modèles ajoutés inactifs.',
    test: (id) => [
      'qwen3.5-397b-a17b',
      'gpt-oss-120b',
      'gpt-oss-20b',
      'meta-llama-3_3-70b-instruct',
      'qwen3.8-27b',
      'qwen3.6-27b',
      'qwen3.5-9b',
      'qwen2.5-vl-72b-instruct',
      'mistral-small-3.2-24b-instruct',
    ].includes(id.toLowerCase()),
  },
  {
    id: 'kilo',
    label: 'Kilo Code',
    country: 'US',
    baseUrl: 'https://api.kilo.ai/api/gateway',
    keyless: true,
    poolPolicy: 'connection',
    autoPool: false,
    maxParallelHint: null,
    freeModels: [
      'nvidia/nemotron-3-ultra-550b-a55b:free',
      'nvidia/nemotron-3-nano-omni-30b-a3b-reasoning:free',
      'openrouter/free',
      'nvidia/nemotron-3.5-lightning:free',
      'kilo-auto/free',
      'nvidia/nemotron-3.5-super-vl:free',
      'stealth/glyph-cluster',
    ],
    quota: '200 requêtes/heure',
    notes: 'Fonctionne sans clé : activez explicitement allowNoKey. Connexion nommée ou secours ponctuel, hors pool actif permanent.',
    warning: 'Sans clé : activez allowNoKey. Connexion nommée ou secours ponctuel, modèles ajoutés inactifs.',
    test: (id) => [
      'nvidia/nemotron-3-ultra-550b-a55b:free',
      'nvidia/nemotron-3-nano-omni-30b-a3b-reasoning:free',
      'openrouter/free',
      'nvidia/nemotron-3.5-lightning:free',
      'kilo-auto/free',
      'nvidia/nemotron-3.5-super-vl:free',
      'stealth/glyph-cluster',
    ].includes(id.toLowerCase()),
  },
  {
    id: 'llm7',
    label: 'LLM7.io',
    country: 'GB',
    baseUrl: 'https://api.llm7.io/v1',
    keyless: true,
    poolPolicy: 'connection',
    autoPool: false,
    maxParallelHint: null,
    freeModels: ['gpt-oss:20b'],
    quota: 'Non publié, accès sans clé non documenté',
    notes: 'Fonctionne sans clé : activez explicitement allowNoKey. Accès gratuit non documenté, peut cesser sans préavis.',
    warning: 'Sans clé : activez allowNoKey. Quota non publié : connexion nommée ou secours ponctuel, modèles ajoutés inactifs.',
    test: (id) => id.toLowerCase() === 'gpt-oss:20b',
  },
  {
    id: 'clod',
    label: 'CLōD',
    country: 'CA',
    baseUrl: 'https://api.clod.io/v1',
    keyless: false,
    poolPolicy: 'connection',
    autoPool: false,
    maxParallelHint: null,
    freeModels: ['clod/gemma-4-31b-it', 'clod/qwen3p5-9b', 'clod/trinity-mini'],
    quota: '50 requêtes/jour, 200 000 jetons/jour (partagés)',
    notes: 'Connexion nommée ou secours ponctuel, hors pool actif permanent.',
    warning: '50 requêtes/jour : connexion nommée ou secours ponctuel, modèles ajoutés inactifs.',
    test: (id) => ['clod/gemma-4-31b-it', 'clod/qwen3p5-9b', 'clod/trinity-mini'].includes(id.toLowerCase()),
  },
  {
    id: 'modelscope',
    label: 'ModelScope',
    country: 'CN',
    baseUrl: 'https://api-inference.modelscope.cn/v1',
    keyless: false,
    poolPolicy: 'connection',
    autoPool: false,
    maxParallelHint: null,
    freeModels: ['Qwen/Qwen3.5-35B-A3B', 'Qwen/Qwen3.5-27B'],
    quota: '2 000 requêtes/jour au total, 500/jour par modèle (dynamique)',
    notes: 'Liaison compte Alibaba Cloud et vérification d’identité requises. Connexion nommée ou secours ponctuel.',
    warning: 'Vérification d’identité requise : connexion nommée ou secours ponctuel, modèles ajoutés inactifs.',
    test: (id) => ['qwen/qwen3.5-35b-a3b', 'qwen/qwen3.5-27b'].includes(id.toLowerCase()),
  },
  {
    id: 'siliconflow',
    label: 'SiliconFlow',
    country: 'CN',
    baseUrl: 'https://api.siliconflow.cn/v1',
    keyless: false,
    poolPolicy: 'connection',
    autoPool: false,
    maxParallelHint: null,
    freeModels: ['tencent/Hunyuan-MT-7B'],
    quota: 'Selon le modèle gratuit',
    notes: 'Vérification d’identité requise ; la plupart des modèles du catalogue sont payants. Connexion nommée ou secours ponctuel.',
    warning: 'Vérification d’identité requise : connexion nommée ou secours ponctuel, modèles ajoutés inactifs.',
    test: (id) => id.toLowerCase() === 'tencent/hunyuan-mt-7b',
  },
  {
    id: 'vaaya',
    label: 'Vaaya',
    country: 'US',
    baseUrl: 'https://vaaya.ai/api/llm/v1',
    keyless: false,
    poolPolicy: 'connection',
    autoPool: false,
    maxParallelHint: null,
    freeModels: [
      'openai/gpt-oss-120b:free',
      'deepseek/deepseek-v4-flash:free',
      'google/gemma-4-26b-a4b-it:free',
      'openai/gpt-oss-20b:free',
    ],
    quota: '30 RPM, 200 000 jetons/jour',
    notes: 'Compte GitHub de 90 jours minimum requis. Connexion nommée ou secours ponctuel.',
    warning: 'Compte GitHub ancien requis : connexion nommée ou secours ponctuel, modèles ajoutés inactifs.',
    test: (id) => [
      'openai/gpt-oss-120b:free',
      'deepseek/deepseek-v4-flash:free',
      'google/gemma-4-26b-a4b-it:free',
      'openai/gpt-oss-20b:free',
    ].includes(id.toLowerCase()),
  },
];

function hostOf(baseUrl) {
  try {
    return new URL(String(baseUrl || '')).hostname.toLowerCase();
  } catch {
    return '';
  }
}

function providerForBaseUrl(baseUrl) {
  const host = hostOf(baseUrl);
  if (!host) return null;
  return PROVIDERS.find((provider) => hostOf(provider.baseUrl) === host) || null;
}

function providerById(id) {
  return PROVIDERS.find((provider) => provider.id === String(id || '').toLowerCase()) || null;
}

function isKeylessEndpoint(baseUrl) {
  const provider = providerForBaseUrl(baseUrl);
  return Boolean(provider?.keyless);
}

/** Filtre une liste /models pour ne garder que les modèles gratuits connus du fournisseur. */
function filterFreeModels(baseUrl, ids) {
  const provider = providerForBaseUrl(baseUrl);
  const list = Array.isArray(ids) ? ids : [];
  if (!provider) return list.slice();
  const allowed = new Set(provider.freeModels.map((id) => id.toLowerCase()));
  return list.filter((id) => {
    const text = String(id || '').trim();
    if (!text) return false;
    const key = text.toLowerCase();
    if (allowed.has(key)) return true;
    if (typeof provider.test === 'function') return provider.test(text);
    return false;
  });
}

function maxParallelHintForBaseUrl(baseUrl) {
  const provider = providerForBaseUrl(baseUrl);
  return provider?.maxParallelHint || null;
}

/** Plafonne la concurrence selon le fournisseur (Groq : 2, le 3e modèle sert de juge). */
function clampParallelForBaseUrl(baseUrl, value, fallback = 1) {
  const hint = maxParallelHintForBaseUrl(baseUrl);
  const requested = Math.max(1, Math.round(Number(value) || fallback));
  return hint ? Math.min(requested, hint) : requested;
}

function modelStatusForProvider(baseUrl) {
  const provider = providerForBaseUrl(baseUrl);
  if (!provider) return 'active';
  return provider.autoPool ? 'active' : 'inactive';
}

function allowsActivePool(baseUrl) {
  return modelStatusForProvider(baseUrl) === 'active';
}

/** Vue publique, sans fonction ni détail interne. */
function publicProvider(provider) {
  return {
    id: provider.id,
    label: provider.label,
    country: provider.country,
    baseUrl: provider.baseUrl,
    keyless: provider.keyless,
    allowNoKey: provider.keyless,
    poolPolicy: provider.poolPolicy,
    autoPool: Boolean(provider.autoPool),
    devTestOnly: Boolean(provider.devTestOnly),
    maxParallelHint: provider.maxParallelHint || null,
    freeModels: provider.freeModels.slice(),
    quota: provider.quota,
    notes: provider.notes,
    warning: provider.warning || '',
  };
}

function publicCatalog() {
  return {
    version: 1,
    source: 'awesome-free-llm-apis',
    providers: PROVIDERS.map(publicProvider),
  };
}

module.exports = {
  PROVIDERS,
  providerForBaseUrl,
  providerById,
  isKeylessEndpoint,
  filterFreeModels,
  maxParallelHintForBaseUrl,
  clampParallelForBaseUrl,
  modelStatusForProvider,
  allowsActivePool,
  publicCatalog,
};
