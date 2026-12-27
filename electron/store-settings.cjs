const { BRAIN_LIMIT } = require('./validate.cjs');
const freeProviders = require('./free-providers.cjs');

function brainLimitMbOf(settings) {
  const limit = Number(settings?.brainLimitMb);
  if (!Number.isFinite(limit)) return BRAIN_LIMIT.default;
  return Math.min(BRAIN_LIMIT.max, Math.max(BRAIN_LIMIT.min, Math.round(limit)));
}

function judgePassThresholdOf(settings) {
  const raw = settings?.judgePassThreshold;
  if (raw === undefined || raw === null || raw === '') return 50;
  const value = Number(raw);
  if (!Number.isFinite(value)) return 50;
  return Math.round(Math.max(0, Math.min(100, value)));
}

function clampSettingNumber(raw, min, max, fallback) {
  const value = Number(raw);
  if (!Number.isFinite(value)) return fallback;
  return Math.round(Math.min(max, Math.max(min, value)) * 10000) / 10000;
}

function redactSettings(settings, usage) {
  const key = settings.apiKey || '';
  return {
    baseUrl: settings.baseUrl,
    allowNoKey: settings.allowNoKey === true,
    hasKey: key.length > 0,
    keyHint: key ? `••••${key.slice(-4)}` : '',
    judgeModel: settings.judgeModel,
    judgePassThreshold: judgePassThresholdOf(settings),
    autoJudge: settings.autoJudge,
    maxParallel: freeProviders.maxParallelHintForBaseUrl(settings.baseUrl)
      ? freeProviders.clampParallelForBaseUrl(settings.baseUrl, settings.maxParallel, 3)
      : settings.maxParallel,
    timeoutMs: settings.timeoutMs,
    dailyCallLimit: settings.dailyCallLimit,
    dailyTokenLimit: settings.dailyTokenLimit,
    expertMode: settings.expertMode !== false,
    obsidianEnabled: Boolean(settings.obsidianEnabled),
    obsidianVault: settings.obsidianVault || '',
    brainLimitMb: brainLimitMbOf(settings),
    allowedRoot: settings.allowedRoot || '',
    webEnabled: Boolean(settings.webEnabled),
    browserEnabled: Boolean(settings.browserEnabled),
    browserAllowedDomains: settings.browserAllowedDomains || '',
    shellEnabled: Boolean(settings.shellEnabled),
    agentModel: settings.agentModel || '',
    agentMaxSteps: Math.max(2, Math.min(20, Number(settings.agentMaxSteps) || 8)),
    contextBudgetTokens: Math.max(1500, Math.min(32000, Number(settings.contextBudgetTokens) || 6000)),
    weeklyBudgetUsd: Number(settings.weeklyBudgetUsd) || 0,
    monthlyBudgetUsd: Number(settings.monthlyBudgetUsd) || 0,
    priceInputPerM: Number(settings.priceInputPerM) || 0,
    priceOutputPerM: Number(settings.priceOutputPerM) || 0,
    evolutionEnabled: Boolean(settings.evolutionEnabled),
    evolutionMaxCyclesPerDay: Math.max(1, Math.min(1000, Number(settings.evolutionMaxCyclesPerDay) || 1000)),
    vaccineLoopEnabled: settings.vaccineLoopEnabled !== false,
    scopeGuardMode: ['off', 'observe', 'enforce'].includes(settings.scopeGuardMode) ? settings.scopeGuardMode : 'observe',
    riskGateMode: ['off', 'advise', 'block'].includes(settings.riskGateMode) ? settings.riskGateMode : 'advise',
    voiceSttUrl: typeof settings.voiceSttUrl === 'string' ? settings.voiceSttUrl : 'http://127.0.0.1:8178/inference',
    voiceSttEnabled: settings.voiceSttEnabled === true,
    voiceTtsEnabled: settings.voiceTtsEnabled !== false,
    voiceTtsEngine: ['system', 'chatterbox'].includes(settings.voiceTtsEngine) ? settings.voiceTtsEngine : 'system',
    voiceChatterboxUrl: typeof settings.voiceChatterboxUrl === 'string' && settings.voiceChatterboxUrl.trim()
      ? settings.voiceChatterboxUrl.trim()
      : 'http://127.0.0.1:8180',
    voiceChatterboxModel: ['multilingual', 'turbo', 'nano', 'original'].includes(settings.voiceChatterboxModel)
      ? settings.voiceChatterboxModel
      : 'multilingual',
    voiceChatterboxLanguage: ['ar', 'zh', 'da', 'nl', 'en', 'fi', 'fr', 'de', 'el', 'he', 'hi', 'it', 'ja', 'ko', 'ms', 'no', 'pl', 'pt', 'ru', 'es', 'sw', 'sv', 'tr'].includes(settings.voiceChatterboxLanguage)
      ? settings.voiceChatterboxLanguage
      : 'fr',
    voiceChatterboxExaggeration: clampSettingNumber(settings.voiceChatterboxExaggeration, 0, 1, 0.5),
    voiceChatterboxCfgWeight: clampSettingNumber(settings.voiceChatterboxCfgWeight, 0, 1, 0.5),
    voiceChatterboxTemperature: clampSettingNumber(settings.voiceChatterboxTemperature, 0.05, 1.5, 0.8),
    voiceChatterboxReferencePath: typeof settings.voiceChatterboxReferencePath === 'string'
      ? settings.voiceChatterboxReferencePath.slice(0, 600)
      : '',
    voiceChatterboxCloningConsent: settings.voiceChatterboxCloningConsent === true,
    voiceChatterboxAutoFallback: settings.voiceChatterboxAutoFallback !== false,
    auditHmacEnabled: Boolean(settings.auditHmacEnabled),
    conclusionVerifierEnabled: Boolean(settings.conclusionVerifierEnabled),
    skillGraphEnabled: settings.skillGraphEnabled !== false,
    modelProfile: ['eco', 'max', 'test'].includes(settings.modelProfile) ? settings.modelProfile : '',
    instinctObserverEnabled: Boolean(settings.instinctObserverEnabled),
    notifyDesktop: settings.notifyDesktop !== false,
    autonomyMode: Boolean(settings.autonomyMode),
    autonomyAllowDangerous: Boolean(settings.autonomyAllowDangerous),
    autonomyMaxCyclesPerDay: Math.max(1, Math.min(1000, Number(settings.autonomyMaxCyclesPerDay) || 5)),
    autoBackupEnabled: settings.autoBackupEnabled !== false,
    autoBackupIntervalHours: Math.max(1, Math.min(168, Number(settings.autoBackupIntervalHours) || 24)),
    providers: (Array.isArray(settings.providers) ? settings.providers : []).map((provider) => {
      const providerKey = provider.apiKey || '';
      return {
        id: provider.id,
        name: provider.name,
        baseUrl: provider.baseUrl,
        model: provider.model,
        enabled: provider.enabled !== false,
        allowNoKey: provider.allowNoKey === true,
        local: provider.local === true,
        priceInputPerM: provider.priceInputPerM,
        priceOutputPerM: provider.priceOutputPerM,
        hasKey: Boolean(providerKey),
        keyHint: providerKey ? `••••${providerKey.slice(-4)}` : '',
      };
    }),
    magnitudeBaseUrl: settings.magnitudeBaseUrl || 'http://127.0.0.1:10100/inference/v1',
    magnitudeAutoStart: settings.magnitudeAutoStart !== false,
    hasMagnitudeKey: Boolean(settings.magnitudeRemoteKey),
    magnitudeKeyHint: settings.magnitudeRemoteKey
      ? `••••${settings.magnitudeRemoteKey.slice(-4)}`
      : '',
    magnitudePinnedVersion: settings.magnitudePinnedVersion || '',
    scultaEnabled: settings.scultaEnabled === true,
    scultaPrintEnabled: settings.scultaPrintEnabled === true,
    scultaUnit: ['m', 'cm', 'mm', 'um', 'in', 'ft'].includes(settings.scultaUnit)
      ? settings.scultaUnit
      : 'mm',
    scultaPrinter: typeof settings.scultaPrinter === 'string' ? settings.scultaPrinter : '',
    scultaMaterial: typeof settings.scultaMaterial === 'string' ? settings.scultaMaterial : '',
    mcpServers: typeof settings.mcpServers === 'string' ? settings.mcpServers : '[]',
    hexGlossary: typeof settings.hexGlossary === 'string' ? settings.hexGlossary : '',
    usage: { ...usage },
    onboardingDone: settings.onboardingDone,
  };
}

module.exports = { redactSettings, brainLimitMbOf, judgePassThresholdOf };
