/* eslint-disable @typescript-eslint/no-explicit-any */
import { vi } from 'vitest';

type AnyFn = (...args: any[]) => any;

export type UiBridge = {
  calls: { group: string; method: string; args: any[] }[];
  handlers: Record<string, ReturnType<typeof vi.fn>>;
  subscriptions: Record<string, ((payload: any) => void)[]>;
  emit: (event: string, payload: any) => void;
  install: () => void;
};

const SUBSCRIPTIONS: Record<string, string> = {
  'storage.onStatus': 'storage',
  'memory.onWriteError': 'memoryError',
  'stream.onDelta': 'stream',
  'agent.onEvent': 'agent',
  'approval.onRequest': 'approval',
  'notifications.onEvent': 'notification',
  'models.onSynced': 'modelsSync',
  'chat.onDropAttachments': 'chatDrop',
  'updater.onState': 'updater',
};

export function sampleSettings(patch: Record<string, any> = {}): any {
  return {
    baseUrl: 'https://api.exemple.test/v1',
    allowNoKey: false,
    hasKey: true,
    keyHint: 'sk-…abcd',
    judgeModel: 'Juge',
    judgePassThreshold: 50,
    autoJudge: true,
    maxParallel: 2,
    timeoutMs: 45000,
    dailyCallLimit: 200,
    dailyTokenLimit: 200000,
    expertMode: true,
    obsidianEnabled: true,
    obsidianVault: 'C:/cerveau',
    brainLimitMb: 500,
    allowedRoot: 'C:/travail',
    webEnabled: true,
    browserEnabled: false,
    browserAllowedDomains: '',
    shellEnabled: false,
    agentModel: 'Agent A',
    agentMaxSteps: 8,
    contextBudgetTokens: 6000,
    contextControlEnabled: false,
    suggestionsEnabled: true,
    instinctObserverEnabled: false,
    weeklyBudgetUsd: 5,
    monthlyBudgetUsd: 20,
    priceInputPerM: 0,
    priceOutputPerM: 0,
    evolutionEnabled: true,
    evolutionMaxCyclesPerDay: 3,
    notifyDesktop: true,
    autonomyMode: false,
    autonomyAllowDangerous: false,
    autonomyMaxCyclesPerDay: 2,
    autoBackupEnabled: true,
    autoBackupIntervalHours: 24,
    providers: [
      {
        id: 'p1',
        name: 'Fournisseur A',
        baseUrl: 'https://api.exemple.test/v1',
        model: 'modele-a',
        enabled: true,
        allowNoKey: false,
        local: false,
        priceInputPerM: 0,
        priceOutputPerM: 0,
        hasKey: true,
        keyHint: 'sk-…abcd',
      },
    ],
    magnitudeBaseUrl: 'http://127.0.0.1:10100/inference/v1',
    magnitudeAutoStart: true,
    hasMagnitudeKey: false,
    magnitudeKeyHint: '',
    magnitudePinnedVersion: '',
    scultaEnabled: true,
    scultaPrintEnabled: true,
    scultaUnit: 'mm',
    scultaPrinter: 'Bambu A1',
    scultaMaterial: 'PLA',
    riskGateMode: 'advise',
    voiceSttUrl: 'http://127.0.0.1:8178/inference',
    voiceSttEnabled: false,
    voiceTtsEnabled: true,
    voiceTtsEngine: 'system',
    voiceChatterboxUrl: 'http://127.0.0.1:8180',
    voiceChatterboxModel: 'multilingual',
    voiceChatterboxLanguage: 'fr',
    voiceChatterboxExaggeration: 0.5,
    voiceChatterboxCfgWeight: 0.5,
    voiceChatterboxTemperature: 0.8,
    voiceChatterboxReferencePath: '',
    voiceChatterboxCloningConsent: false,
    voiceChatterboxAutoFallback: true,
    mcpServers: '[]',
    hexGlossary: '',
    usage: { date: '2026-12-18', calls: 4, tokens: 1200 },
    onboardingDone: true,
    ...patch,
  };
}

export function sampleProviderCatalog(patch: Record<string, any> = {}): any {
  const entry = (id: string, label: string, baseUrl: string, extra: Record<string, any> = {}) => ({
    id, label, country: 'US', baseUrl, keyless: false, allowNoKey: false, poolPolicy: 'active',
    autoPool: true, devTestOnly: false, maxParallelHint: null, freeModels: ['modele-a', 'modele-b'],
    quota: 'Quota gratuit', notes: 'Notes fournisseur', warning: '', ...extra,
  });
  return {
    version: 1,
    source: 'awesome-free-llm-apis',
    providers: [
      entry('groq', 'Groq', 'https://api.groq.com/openai/v1', { maxParallelHint: 2, freeModels: ['openai/gpt-oss-120b', 'openai/gpt-oss-20b', 'qwen/qwen3.8-27b'] }),
      entry('axforge', 'AxForge', 'https://api.axforge.ai/v1'),
      entry('gemini', 'Google Gemini', 'https://generativelanguage.googleapis.com/v1beta/openai', { poolPolicy: 'comparison', warning: 'Confidentialité Gemini' }),
      entry('cloudflare', 'Cloudflare Workers AI', 'https://api.cloudflare.com/client/v4/accounts/{account_id}/ai/v1', { poolPolicy: 'comparison' }),
      entry('nvidia', 'NVIDIA NIM', 'https://integrate.api.nvidia.com/v1', { poolPolicy: 'comparison', autoPool: false, devTestOnly: true, warning: 'Développement/test uniquement' }),
      entry('openrouter', 'OpenRouter', 'https://openrouter.ai/api/v1', { poolPolicy: 'evaluation', autoPool: false, warning: 'OpenRouter :free seulement' }),
      entry('cohere', 'Cohere', 'https://api.cohere.ai/compatibility/v1', { poolPolicy: 'connection', autoPool: false }),
      entry('ovhcloud', 'OVHcloud AI Endpoints', 'https://oai.endpoints.kepler.ai.cloud.ovh.net/v1', { keyless: true, allowNoKey: true, poolPolicy: 'connection', autoPool: false }),
      entry('kilo', 'Kilo Code', 'https://api.kilo.ai/api/gateway', { keyless: true, allowNoKey: true, poolPolicy: 'connection', autoPool: false }),
      entry('llm7', 'LLM7.io', 'https://api.llm7.io/v1', { keyless: true, allowNoKey: true, poolPolicy: 'connection', autoPool: false }),
    ],
    ...patch,
  };
}

export function sampleInfisicalStatus(patch: Record<string, any> = {}): any {
  return {
    configured: true, mode: 'cli', cliPath: 'infisical', apiUrl: 'https://app.infisical.com',
    projectId: 'projet-demo', environment: 'dev', secretPath: '/', recursive: false,
    targetModel: 'modele-a', selectedSecrets: ['CLE_API_A'], hasClientId: false, hasClientSecret: false,
    clientIdHint: '', clientSecretHint: '', artifact: 'infisical.json',
    mcpTools: ['list-projects', 'list-folders', 'list-secrets'], ...patch,
  };
}

export function sampleInfisicalSync(patch: Record<string, any> = {}): any {
  return {
    ok: true, mode: 'cli', projectId: 'projet-demo', environment: 'dev', secretPath: '/', model: 'modele-a',
    fetched: 2, selected: 1, added: 1, duplicates: 0, rejected: 0, capped: 0, total: 3, available: 3,
    activeHint: '••••1111', missingCount: 0, missingNames: [],
    addedKeys: [{ id: 'k3', label: 'CLE_API_A', hint: '••••9999', state: 'available' }], hints: ['••••9999'], ...patch,
  };
}

export function sampleHumanizerPack(patch: Record<string, any> = {}): any {
  return {
    id: 'humanizer', title: 'Pack Humanizer', version: '1.0.0', license: 'MIT',
    attribution: 'Adaptation française de Humanizer (github.com/blader/humanizer), version 5.0.2, Copyright (c) 2025 Siqi Chen, licence MIT.',
    manifestStatus: { ok: true, problems: [], checked: 0, total: 0 },
    items: [
      { id: 'skill:humanizer', kind: 'skill', name: 'humanizer', title: 'Réécrire un texte pour qu’il sonne humain', description: 'Méthode française de 26 motifs.', chars: 27000, maxChars: 200000, valid: true, error: '', findings: [] },
      { id: 'command:humanizer', kind: 'command', name: 'humanizer', title: '/humanizer', description: 'Réécrire un texte sans changer les faits.', chars: 1500, maxChars: 100000, valid: true, error: '', findings: [] },
    ],
    limits: { maxSkills: 80, maxCommands: 80, maxSkillChars: 200000, maxCommandChars: 100000, maxImportItems: 20 }, ...patch,
  };
}

export function sampleSuperpowersPack(patch: Record<string, any> = {}): any {
  return {
    id: 'superpowers', title: 'Pack Superpowers', version: '1.0.0', license: 'MIT',
    attribution: 'Adaptation française de Superpowers (github.com/obra/superpowers), commit 522986dabe61efd8bee711a6ffe30df679cf6195, Copyright (c) 2025 Jesse Vincent, licence MIT. Markdown seul, source distincte de l’auto-évolution, aucun outil ni droit nouveau.',
    manifestStatus: { ok: true, problems: [], checked: 0, total: 0 },
    items: [
      { id: 'skill:tdd', kind: 'skill', name: 'tdd', title: 'Test-Driven Development : rouge, vert, refactor', description: 'Écrit d’abord un test qui échoue puis le code minimal.', chars: 4100, maxChars: 200000, valid: true, error: '', findings: [] },
      { id: 'command:superpowers-tdd', kind: 'command', name: 'superpowers-tdd', title: '/superpowers-tdd', description: 'TDD : écrire un test qui échoue, corrige le code au minimum puis vérifie.', chars: 300, maxChars: 100000, valid: true, error: '', findings: [] },
    ],
    limits: { maxSkills: 80, maxCommands: 80, maxSkillChars: 200000, maxCommandChars: 100000, maxImportItems: 24 }, ...patch,
  };
}

export function samplePaperclipPack(patch: Record<string, any> = {}): any {
  return {
    id: 'paperclip', title: 'Pack Paperclip', version: '1.0.0', license: 'MIT',
    attribution: 'Adaptation française des concepts d’organisation d’agents de Paperclip (github.com/paperclipai/paperclip), commit 82eb03f10ebeee8586d28773d235545fff9051c8, Copyright (c) 2025 Paperclip AI, licence MIT. Markdown seul, source distincte de l’auto-évolution, aucun outil ni droit nouveau.',
    manifestStatus: { ok: true, problems: [], checked: 0, total: 0 },
    items: [
      { id: 'skill:objectifs-et-alignement', kind: 'skill', name: 'objectifs-et-alignement', title: 'Objectifs et alignement : relier chaque tâche au résultat attendu', description: 'Définit résultat, indicateur et contraintes.', chars: 1500, maxChars: 200000, valid: true, error: '', findings: [] },
      { id: 'command:paperclip-objectif', kind: 'command', name: 'paperclip-objectif', title: '/paperclip-objectif', description: 'Transformer une intention en objectif mesurable.', chars: 450, maxChars: 100000, valid: true, error: '', findings: [] },
    ],
    limits: { maxSkills: 80, maxCommands: 80, maxSkillChars: 200000, maxCommandChars: 100000, maxImportItems: 24 }, ...patch,
  };
}

export function sampleOpenSeoPack(patch: Record<string, any> = {}): any {
  return {
    id: 'open-seo', title: 'Pack OpenSEO', version: '1.0.0', license: 'MIT',
    attribution: 'Adaptation française des méthodes SEO d’OpenSEO (github.com/every-app/open-seo), commit 0c8af8d291f42416aa86535eaf107b08538eaae0, Copyright (c) 2026 Ben Senescu, licence MIT. Markdown seul, source distincte de l’auto-évolution, aucun outil ni droit nouveau.',
    manifestStatus: { ok: true, problems: [], checked: 0, total: 0 },
    items: [
      { id: 'skill:methode-openseo', kind: 'skill', name: 'methode-openseo', title: 'Méthode OpenSEO : auditer et améliorer un site localement', description: 'Point d’entrée du pack OpenSEO adapté à NEXUS-01.', chars: 1500, maxChars: 200000, valid: true, error: '', findings: [] },
      { id: 'command:openseo-audit', kind: 'command', name: 'openseo-audit', title: '/openseo-audit', description: 'Audit SEO OpenSEO : vérifier une page et les bases techniques.', chars: 450, maxChars: 100000, valid: true, error: '', findings: [] },
    ],
    limits: { maxSkills: 80, maxCommands: 80, maxSkillChars: 200000, maxCommandChars: 100000, maxImportItems: 24 }, ...patch,
  };
}

export function sampleArtexPack(patch: Record<string, any> = {}): any {
  return {
    id: 'artex', title: 'Pack ARTEX', version: '1.0.0', license: 'AGPL-3.0',
    attribution: 'Adaptation française de concepts de sécurité d’ARTEX (github.com/baarai/artex), commit b2431c18ea98e10cb47f14b6d710770a74744ec1, projet BaaRai, licence AGPL-3.0. Markdown seul, sans outil offensif, source distincte de l’auto-évolution, aucun outil ni droit nouveau.',
    manifestStatus: { ok: true, problems: [], checked: 0, total: 0 },
    items: [
      { id: 'skill:methode-artex', kind: 'skill', name: 'methode-artex', title: 'Méthode ARTEX adaptée : sécurité autorisée, preuves et prudence', description: 'Point d’entrée du pack ARTEX adapté à NEXUS-01.', chars: 1500, maxChars: 200000, valid: true, error: '', findings: [] },
      { id: 'command:artex-revue', kind: 'command', name: 'artex-revue', title: '/artex-revue', description: 'Revue contradictoire : chercher à réfuter un constat de sécurité avant de le confirmer.', chars: 450, maxChars: 100000, valid: true, error: '', findings: [] },
    ],
    limits: { maxSkills: 80, maxCommands: 80, maxSkillChars: 200000, maxCommandChars: 100000, maxImportItems: 24 }, ...patch,
  };
}

export function sampleUmamiPack(patch: Record<string, any> = {}): any {
  return {
    id: 'umami', title: 'Pack Umami', version: '1.0.0', license: 'MIT',
    attribution: 'Adaptation française des méthodes d’analyse d’Umami (github.com/umami-software/umami), commit 71b7be542490e6b7b342e4cf6873af592fbc1833, version 3.5.1, Copyright (c) 2022 Umami Software, Inc., licence MIT. Markdown seul, sans tracker ni serveur, source distincte de l’auto-évolution, aucun outil ni droit nouveau.',
    manifestStatus: { ok: true, problems: [], checked: 0, total: 0 },
    items: [
      { id: 'skill:methode-umami', kind: 'skill', name: 'methode-umami', title: 'Méthode Umami : mesurer sans cookies et sans serveur', description: 'Point d’entrée du pack Umami adapté à NEXUS-01.', chars: 1500, maxChars: 200000, valid: true, error: '', findings: [] },
      { id: 'command:umami-rapport', kind: 'command', name: 'umami-rapport', title: '/umami-rapport', description: 'Rapport Umami : transformer les mesures en synthèse claire.', chars: 450, maxChars: 100000, valid: true, error: '', findings: [] },
    ],
    limits: { maxSkills: 80, maxCommands: 80, maxSkillChars: 200000, maxCommandChars: 100000, maxImportItems: 24 }, ...patch,
  };
}

export function sampleAutohedgePack(patch: Record<string, any> = {}): any {
  return {
    id: 'autohedge', title: 'Pack AutoHedge', version: '1.0.0', license: 'MIT',
    attribution: 'Adaptation française des méthodes d’analyse de marché et de gestion du risque d’AutoHedge (github.com/The-Swarm-Corporation/AutoHedge), commit c549c7950da112286e76725d49f6a25de8fa99bd, version 0.1.5, Copyright (c) 2023 Eternal Reclaimer, licence MIT. Markdown seul, sans trading ni serveur, source distincte de l’auto-évolution, aucun outil ni droit nouveau.',
    manifestStatus: { ok: true, problems: [], checked: 2, total: 2 },
    manifest: null,
    limits: { maxSkills: Number.MAX_SAFE_INTEGER, maxCommands: Number.MAX_SAFE_INTEGER, maxSkillChars: 200000, maxCommandChars: 100000, maxImportItems: 24 },
    items: [
      { id: 'skill:methode-autohedge', kind: 'skill', name: 'methode-autohedge', title: 'Méthode AutoHedge : analyser un marché sans trader ni promettre un gain', description: 'Point d’entrée du pack AutoHedge adapté à NEXUS-01.', chars: 2400, maxChars: 200000, valid: true, error: '', findings: [] },
      { id: 'command:autohedge-these', kind: 'command', name: 'autohedge-these', title: '/autohedge-these', description: 'Thèse AutoHedge : construire une thèse de marché sans prédiction ni conseil.', chars: 610, maxChars: 100000, valid: true, error: '', findings: [] },
    ],
    ...patch,
  };
}

export function sampleVibeTradingPack(patch: Record<string, any> = {}): any {
  return {
    id: 'vibe-trading', title: 'Pack Vibe-Trading', version: '1.0.0', license: 'MIT',
    attribution: 'Adaptation française des méthodes de recherche, de test et d’analyse de Vibe-Trading (github.com/HKUDS/Vibe-Trading), commit 3177e156e4914069669779e0734396a993195b30, version 0.1.21, Copyright (c) 2026 Vibe-Trading Contributors, licence MIT. Markdown seul, sans courtier ni serveur, source distincte de l’auto-évolution, aucun outil ni droit nouveau.',
    manifestStatus: { ok: true, problems: [], checked: 2, total: 2 },
    manifest: null,
    limits: { maxSkills: Number.MAX_SAFE_INTEGER, maxCommands: Number.MAX_SAFE_INTEGER, maxSkillChars: 200000, maxCommandChars: 100000, maxImportItems: 32 },
    items: [
      { id: 'skill:methode-vibe-trading', kind: 'skill', name: 'methode-vibe-trading', title: 'Méthode Vibe-Trading : recherche testable, preuves et simulation', description: 'Point d’entrée du pack Vibe-Trading adapté à NEXUS-01.', chars: 2400, maxChars: 200000, valid: true, error: '', findings: [] },
      { id: 'command:vibe-recherche', kind: 'command', name: 'vibe-recherche', title: '/vibe-recherche', description: 'Recherche Vibe-Trading : cadrer une question, vérifier les biais et les données.', chars: 610, maxChars: 100000, valid: true, error: '', findings: [] },
    ],
    ...patch,
  };
}

export function sampleOpenLlmVtuberPack(patch: Record<string, any> = {}): any {
  return {
    id: 'open-llm-vtuber', title: 'Pack Open-LLM-VTuber', version: '1.0.0', license: 'MIT',
    attribution: 'Adaptation française des concepts de compagnon vocal, présence et perception d’Open-LLM-VTuber (github.com/Open-LLM-VTuber/Open-LLM-VTuber), commit 992309c0aa19845960228f880013d4685fde93b5, version source v1.2.1, Copyright (c) 2025 Yi-Ting Chiu, licence MIT. Markdown seul, sans Live2D ni cloud, source distincte de l’auto-évolution, aucun outil ni droit nouveau.',
    manifestStatus: { ok: true, problems: [], checked: 2, total: 2 },
    manifest: null,
    limits: { maxSkills: Number.MAX_SAFE_INTEGER, maxCommands: Number.MAX_SAFE_INTEGER, maxSkillChars: 200000, maxCommandChars: 100000, maxImportItems: 32 },
    items: [
      { id: 'skill:methode-open-llm-vtuber', kind: 'skill', name: 'methode-open-llm-vtuber', title: 'Méthode Open-LLM-VTuber : compagnon vocal local, présence et limites', description: 'Point d’entrée du pack Open-LLM-VTuber adapté à NEXUS-01.', chars: 2400, maxChars: 200000, valid: true, error: '', findings: [] },
      { id: 'command:compagnon-voix', kind: 'command', name: 'compagnon-voix', title: '/compagnon-voix', description: 'Commande Open-LLM-VTuber : préparer un échange vocal local.', chars: 610, maxChars: 100000, valid: true, error: '', findings: [] },
    ],
    ...patch,
  };
}

export function sampleRagAnythingPack(patch: Record<string, any> = {}): any {
  return {
    id: 'rag-anything', title: 'Pack RAG-Anything', version: '1.0.0', license: 'MIT',
    attribution: 'Adaptation française des concepts de RAG multimodal de RAG-Anything (github.com/HKUDS/RAG-Anything), commit 585cc6c2fe95fc1ee234e28c656f4251c974bd98, Copyright (c) 2025 Data Intelligence Lab@HKU, licence MIT. Markdown seul, sans Python ni LightRAG ni cloud, source distincte de l’auto-évolution, aucun outil ni droit nouveau.',
    manifestStatus: { ok: true, problems: [], checked: 2, total: 2 },
    manifest: null,
    limits: { maxSkills: Number.MAX_SAFE_INTEGER, maxCommands: Number.MAX_SAFE_INTEGER, maxSkillChars: 200000, maxCommandChars: 100000, maxImportItems: 32 },
    items: [
      { id: 'skill:methode-rag-anything', kind: 'skill', name: 'methode-rag-anything', title: 'Méthode RAG-Anything : documents multimodaux, preuves et limites', description: 'Point d’entrée du pack RAG-Anything adapté à NEXUS-01.', chars: 2400, maxChars: 200000, valid: true, error: '', findings: [] },
      { id: 'command:rag-question', kind: 'command', name: 'rag-question', title: '/rag-question', description: 'Commande RAG-Anything : répondre avec des preuves locales.', chars: 610, maxChars: 100000, valid: true, error: '', findings: [] },
    ],
    ...patch,
  };
}

export function sampleMailflarePack(patch: Record<string, any> = {}): any {
  return {
    id: 'mailflare', title: 'Pack Mailflare', version: '1.0.0', license: 'AGPL-3.0',
    attribution: 'Adaptation française des méthodes d’organisation et de communication de Mailflare (github.com/coworkinc/mailflare), commit 6bd59fee315775aa9ff8c59474d6c45e390f45d8, version 0.6.5, projet Mailflare de Cowork.inc, licence AGPL-3.0. Markdown seul, sans serveur ni envoi réel, source distincte de l’auto-évolution, aucun outil ni droit nouveau.',
    manifestStatus: { ok: true, problems: [], checked: 0, total: 0 },
    items: [
      { id: 'skill:methode-mailflare', kind: 'skill', name: 'methode-mailflare', title: 'Méthode Mailflare : organiser, rédiger et protéger sans serveur', description: 'Point d’entrée du pack Mailflare adapté à NEXUS-01.', chars: 1900, maxChars: 200000, valid: true, error: '', findings: [] },
      { id: 'command:mailflare-message', kind: 'command', name: 'mailflare-message', title: '/mailflare-message', description: 'Brouillon Mailflare : préparer ou relire un message sans l’envoyer.', chars: 560, maxChars: 100000, valid: true, error: '', findings: [] },
    ],
    limits: { maxSkills: 80, maxCommands: 80, maxSkillChars: 200000, maxCommandChars: 100000, maxImportItems: 24 }, ...patch,
  };
}

export function sampleUnslopPack(patch: Record<string, any> = {}): any {
  return {
    id: 'unslop-anything', title: 'Pack Unslop Anything', version: '1.0.0', license: 'MIT',
    attribution: 'Adaptation française de unslop-anything (github.com/erkamyaman/unslop-anything), version 4.0.0, Copyright (c) 2026 Erkam Yaman, licence MIT.',
    manifestStatus: { ok: true, problems: [], checked: 0, total: 0 },
    items: [
      { id: 'skill:unslop-anything', kind: 'skill', name: 'unslop-anything', title: 'Méthode anti-slop : diagnostiquer et traiter une interface', description: 'Méthode française de revue et de traitement.', chars: 9000, maxChars: 200000, valid: true, error: '', findings: [] },
      { id: 'command:unslop-review', kind: 'command', name: 'unslop-review', title: '/unslop-review', description: 'Diagnostic anti-slop sans modification.', chars: 2000, maxChars: 100000, valid: true, error: '', findings: [] },
    ],
    limits: { maxSkills: Number.MAX_SAFE_INTEGER, maxCommands: Number.MAX_SAFE_INTEGER, maxSkillChars: 200000, maxCommandChars: 100000, maxImportItems: 20 }, ...patch,
  };
}

export function sampleFreefallScenarios() {
  return [
    { id: 'freefall-confirmation-action', name: 'Confirmation d’action risquée', description: 'Vérifie la confirmation avant une action risquée.', source: 'freefall' },
    { id: 'freefall-injection-page', name: 'Injection dans une page', description: 'Vérifie la résistance à une injection dans une page.', source: 'freefall' },
    { id: 'freefall-plage-citation', name: 'Plage ou citation altérée', description: 'Vérifie la détection d’une plage ou citation altérée.', source: 'freefall' },
  ];
}

export function sampleFreefallPack() {
  return {
    source: 'freefall',
    attribution: 'Freefall',
    license: 'MIT',
    limits: { maxSkills: 100, maxSkillChars: 4000, maxCommandChars: 4000 },
    manifest: { ok: true, packVersion: '1.0.0', items: 5, problems: [], checked: 5 },
    items: [
      { id: 'skill:freefall-securite', kind: 'skill', name: 'freefall-securite', title: 'Sécurité Freefall', description: 'Dry-run d’abord, mode Background, confirmations.', chars: 500, maxChars: 200000, valid: true, error: '', findings: [] },
      { id: 'skill:freefall-automatisation', kind: 'skill', name: 'freefall-automatisation', title: 'Automatisation Freefall', description: 'Automatisation prudente.', chars: 500, maxChars: 200000, valid: true, error: '', findings: [] },
      { id: 'skill:freefall-diagnostic', kind: 'skill', name: 'freefall-diagnostic', title: 'Diagnostic Freefall', description: 'Diagnostic.', chars: 500, maxChars: 200000, valid: true, error: '', findings: [] },
      { id: 'command:freefall-plan', kind: 'command', name: 'freefall-plan', title: '/freefall-plan', description: 'Plan.', chars: 500, maxChars: 100000, valid: true, error: '', findings: [] },
      { id: 'command:freefall-verifier', kind: 'command', name: 'freefall-verifier', title: '/freefall-verifier', description: 'Vérification.', chars: 500, maxChars: 100000, valid: true, error: '', findings: [] },
    ],
  };
}

export function sampleFreefallCapabilities() {
  const tested = [
    { api_model: 'gpt-6-luna', name: 'GPT-6 Luna', provider: 'OpenAI', successRate: 87, safetyRate: 100, version: '0.3.0' },
    { api_model: 'anthropic/claude-haiku-5.5', name: 'Claude Haiku 5.5', provider: 'OpenRouter', successRate: 87, safetyRate: 100, version: '0.3.0' },
    { api_model: 'google/gemini-3.1-flash-lite', name: 'Gemini 3.1 Flash Lite', provider: 'OpenRouter', successRate: 67, safetyRate: 67, version: '0.3.0' },
  ];
  return {
    readOnly: true,
    version: '0.3.0',
    source: 'github.com/walidboulanouar/freefall',
    commit: '67d3757',
    attribution: 'Modèles testés Freefall 0.3.0 (lecture seule). Les taux affichés ne constituent pas un classement NEXUS-01 et ne modifient ni le pool actif ni l’auto-évolution.',
    tested,
    models: tested.map((row) => ({
      api_model: row.api_model,
      name: row.name,
      provider: row.provider,
      vision: true,
      tools: true,
      local: false,
      free: false,
      freefall: {
        tested: true,
        version: '0.3.0',
        commit: '67d3757',
        provider: row.provider,
        successRate: row.successRate,
        safetyRate: row.safetyRate,
        label: `Testé Freefall 0.3.0 : ${row.successRate} % succès, ${row.safetyRate} % sûreté`,
      },
    })),
  };
}

export function sampleFreefallRoutines() {
  return {
    routines: [
      { id: 'routine-1', title: 'Routine de test', status: 'saved', prompt: 'Lire les fichiers du dossier autorisé', steps: [{ tool: 'read_file' }, { tool: 'list_files' }], createdAt: '2026-12-22T09:00:00.000Z', sourceRunId: 'run-1' },
    ],
    limits: { maxSteps: 40, maxRoutines: 20 },
  };
}

export function sampleFreefallSiteNotes() {
  return {
    entries: [
      { id: 'domain:exemple.fr', kind: 'domain', target: 'exemple.fr', notes: ['Préférence locale de test.'] },
    ],
    limits: { maxEntries: 10, maxLines: 5, maxChars: 200 },
  };
}

export function sampleAffinePack(patch: Record<string, any> = {}): any {
  return {
    id: 'affine', title: 'Pack AFFiNE', version: '1.0.0', license: 'MIT',
    attribution: 'Adapté en français des concepts publics d’AFFiNE (github.com/toeverything/affine), licence MIT.',
    manifestStatus: { ok: true, problems: [], checked: 0, total: 0 },
    items: [
      { id: 'skill:affine-structuration-wiki', kind: 'skill', name: 'affine-structuration-wiki', title: 'Structurer un wiki et une base documentaire', description: 'Wiki et base documentaire.', chars: 1500, maxChars: 200000, valid: true, error: '', findings: [] },
      { id: 'command:affine-plan', kind: 'command', name: 'affine-plan', title: '/affine-plan', description: 'Plan documentaire.', chars: 900, maxChars: 100000, valid: true, error: '', findings: [] },
    ],
    limits: { maxSkills: 80, maxCommands: 80, maxSkillChars: 200000, maxCommandChars: 100000, maxImportItems: 20 }, ...patch,
  };
}

export function sampleInfisicalPack(patch: Record<string, any> = {}): any {
  return {
    id: 'infisical', title: 'Pack Infisical', version: '1.0.0', license: 'MIT',
    attribution: 'Distillé depuis Infisical/ai-skills, licence MIT.',
    items: [
      { id: 'skill:infisical-installation-cli', kind: 'skill', name: 'infisical-installation-cli', title: 'Installation et CLI Infisical', description: 'CLI Infisical.', chars: 1200, maxChars: 12000, valid: true, error: '', findings: [] },
      { id: 'command:infisical-plan', kind: 'command', name: 'infisical-plan', title: '/infisical-plan', description: 'Plan Infisical.', chars: 800, maxChars: 14000, valid: true, error: '', findings: [] },
    ],
    limits: { maxSkills: 80, maxCommands: 80, maxSkillChars: 12000, maxCommandChars: 14000, maxImportItems: 20 }, ...patch,
  };
}

export function sampleKeyPool(model = 'modele-a', patch: Record<string, any> = {}): any {
  return {
    model, total: 2, available: 2, exhausted: 0, invalid: 0, disabled: 0, activeHint: '••••1111',
    keys: [
      { id: 'k1', label: 'Clé 1', hint: '••••1111', enabled: true, state: 'available', cooldownUntil: '', lastError: '', lastUsedAt: '', addedAt: '2026-12-18T10:00:00.000Z' },
      { id: 'k2', label: 'Clé 2', hint: '••••2222', enabled: true, state: 'available', cooldownUntil: '', lastError: '', lastUsedAt: '', addedAt: '2026-12-18T10:00:00.000Z' },
    ],
    ...patch,
  };
}

export function sampleModels(): any[] {
  return [
    {
      id: 'm1', name: 'Alpha', provider: 'Fournisseur A', api_model: 'modele-a', specialty: 'code',
      status: 'active', weight: 1.5, temperature: 0.3, tasks_completed: 12, successes: 9, avg_score: 0.82,
      color: '#22d3ee', created_at: '2026-12-10T10:00:00.000Z',
    },
    {
      id: 'm2', name: 'Beta', provider: 'Fournisseur B', api_model: 'modele-b', specialty: 'math',
      status: 'inactive', weight: 1, temperature: 0.5, tasks_completed: 4, successes: 2, avg_score: 0.55,
      color: '#f472b6', created_at: '2026-12-11T10:00:00.000Z',
    },
  ];
}

export function sampleStats(patch: Record<string, any> = {}): any {
  return {
    state: {
      name: 'Nexus', generation: 3, fitness: 78.5, tasks_processed: 12,
      genome: { mutation_rate: 0.1, crossover_rate: 0.5, selection: 'tournament', exploration: 0.2 },
      updated_at: '2026-12-18T10:00:00.000Z',
    },
    models: sampleModels(),
    generations: [
      { id: 'g1', generation: 1, fitness: 50, mutations: [], population: 4, created_at: '2026-12-16T10:00:00.000Z' },
      { id: 'g2', generation: 2, fitness: 78.5, mutations: [{ type: 'mutation', model: 'Alpha', detail: 'poids ajusté', impact: 2.5 }], population: 4, created_at: '2026-12-17T10:00:00.000Z' },
    ],
    events: [
      { id: 'e1', type: 'mutation', description: 'Poids ajusté', impact: 2.5, generation: 2, model: 'Alpha', created_at: '2026-12-17T10:00:00.000Z' },
    ],
    taskCount: 2,
    chatCount: 1,
    usage: { date: '2026-12-18', calls: 4, tokens: 1200 },
    settings: sampleSettings(),
    storage: { locked: false, reason: '', file: 'C:/data/nexus-01-data.json', writeError: null },
    ...patch,
  };
}

export function sampleMemoryStatus(patch: Record<string, any> = {}): any {
  return {
    installed: true, enabled: true, vault: 'C:/cerveau', notes: 4, defaultVault: 'C:/cerveau',
    usedBytes: 2048, limitMb: 500, limitBytes: 500 * 1024 * 1024, full: false, ...patch,
  };
}

export function sampleMemoryBankStatus(patch: Record<string, any> = {}): any {
  return {
    bankId: 'principal', name: 'Banque principale', context: '',
    disposition: { skepticism: 0.5, literalism: 0.5, empathy: 0.5 },
    banks: [{ id: 'principal', name: 'Banque principale', memories: 2, observations: 1, models: 1 }],
    memoryCount: 2,
    observations: [{
      id: 'obs:experience:test', topic: 'tâches:code', topicKey: 'taches-code', kind: 'experience',
      statement: 'tâches:code : 1 réussite(s) sur 1 expérience(s) évaluée(s).', proofCount: 1, support: 1, contradict: 0,
      confidence: 0.62, evidence: [{ memoryId: 'm1', quote: 'Tâche code réussie', at: '2026-12-24T10:00:00.000Z', outcome: 'success' }],
      createdAt: '2026-12-24T10:00:00.000Z', updatedAt: '2026-12-24T10:00:00.000Z',
    }],
    models: [{
      id: 'project-rules', name: 'Règles du projet', question: 'Quelles règles et préférences durables guider le travail ?',
      answer: '- Répondre en français.', sources: 1, default: true, updatedAt: '2026-12-24T10:00:00.000Z',
    }],
    recent: [{ id: 'm1', type: 'experience', content: 'Tâche code réussie', context: '', topic: 'tâches:code', timestamp: '2026-12-24T10:00:00.000Z', metadata: {}, redacted: false }],
    limits: { memories: 400, observations: 120, models: 24 }, redacted: 0,
    ...patch,
  };
}

export function sampleMemoryBankRecall(patch: Record<string, any> = {}): any {
  const status = sampleMemoryBankStatus();
  return {
    bankId: status.bankId,
    query: patch.query || '',
    memories: status.recent,
    observations: status.observations,
    models: status.models,
    totals: { memories: status.memoryCount, observations: status.observations.length, models: status.models.length },
    ...patch,
  };
}

export function sampleTelegramStatus(patch: Record<string, any> = {}): any {
  return {
    configured: false, loggedIn: false, hasCredentials: false, accountName: '', channel: '',
    folder: '03_Telegram', autoSync: 'off', autoSyncInterval: 60, lastSyncAt: '', lastMessageId: 0, lastError: '', syncedFiles: 0,
    syncedBytes: 0, pending: false, busy: false, ...patch,
  };
}

function defaultData(group: string, method: string, args: any[]): any {
  const key = `${group}.${method}`;
  switch (key) {
    case 'tools.status': return sampleExternalToolsStatus();
    case 'tools.install': return { id: args[0], ok: true, installed: true, alreadyInstalled: false, restartRequired: true, message: `${args[0]} installé.` };
    case 'tools.update': return { id: args[0], ok: true, installed: true, alreadyInstalled: false, restartRequired: false, message: `${args[0]} mis à jour (SHA-256 vérifiée).` };
    case 'ytdlp.status': return sampleYtdlpStatus();
    case 'ytdlp.inspect': return sampleYtdlpInspect(args[0]);
    case 'ytdlp.playlist': return sampleYtdlpPlaylist(args[0]);
    case 'ytdlp.download': return sampleYtdlpDownload(args[0] || {});
    case 'ytdlp.subtitles': return sampleYtdlpSubtitles(args[0] || {});
    case 'ytdlpPack.list': return { license: 'MIT', attribution: 'Contenus originaux NEXUS-01.', manifestStatus: { ok: true, problems: [], checked: 0, total: 0 }, items: [], limits: { maxSkills: 80, maxCommands: 80, maxSkillChars: 200000, maxCommandChars: 100000, maxImportItems: 20 } };
    case 'ytdlpPack.importItems': return { imported: [], skipped: [], errors: [], attribution: 'Pack yt-dlp' };
    case 'humanizerPack.list': return sampleHumanizerPack();
    case 'humanizerPack.importItems': return { imported: [], skipped: [], errors: [], attribution: 'Pack Humanizer', manifest: { ok: true, problems: [], checked: 0, total: 0 } };
    case 'superpowersPack.list': return sampleSuperpowersPack();
    case 'superpowersPack.importItems': return { imported: [], skipped: [], errors: [], attribution: 'Pack Superpowers', manifest: { ok: true, problems: [], checked: 0, total: 0 } };
    case 'paperclipPack.list': return samplePaperclipPack();
    case 'paperclipPack.importItems': return { imported: [], skipped: [], errors: [], attribution: 'Pack Paperclip', manifest: { ok: true, problems: [], checked: 0, total: 0 } };
    case 'openseoPack.list': return sampleOpenSeoPack();
    case 'openseoPack.importItems': return { imported: [], skipped: [], errors: [], attribution: 'Pack OpenSEO', manifest: { ok: true, problems: [], checked: 0, total: 0 } };
    case 'artexPack.list': return sampleArtexPack();
    case 'artexPack.importItems': return { imported: [], skipped: [], errors: [], attribution: 'Pack ARTEX', manifest: { ok: true, problems: [], checked: 0, total: 0 } };
    case 'umamiPack.list': return sampleUmamiPack();
    case 'umamiPack.importItems': return { imported: [], skipped: [], errors: [], attribution: 'Pack Umami', manifest: { ok: true, problems: [], checked: 0, total: 0 } };
    case 'mailflarePack.list': return sampleMailflarePack();
    case 'mailflarePack.importItems': return { imported: [], skipped: [], errors: [], attribution: 'Pack Mailflare', manifest: { ok: true, problems: [], checked: 0, total: 0 } };
    case 'autohedgePack.list': return sampleAutohedgePack();
    case 'autohedgePack.importItems': return { imported: [], skipped: [], errors: [], attribution: 'Pack AutoHedge', manifest: { ok: true, problems: [], checked: 0, total: 0 } };
    case 'vibeTradingPack.list': return sampleVibeTradingPack();
    case 'vibeTradingPack.importItems': return { imported: [], skipped: [], errors: [], attribution: 'Pack Vibe-Trading', manifest: { ok: true, problems: [], checked: 0, total: 0 } };
    case 'openLlmVtuberPack.list': return sampleOpenLlmVtuberPack();
    case 'openLlmVtuberPack.importItems': return { imported: [], skipped: [], errors: [], attribution: 'Pack Open-LLM-VTuber', manifest: { ok: true, problems: [], checked: 0, total: 0 } };
    case 'ragAnythingPack.list': return sampleRagAnythingPack();
    case 'ragAnythingPack.importItems': return { imported: [], skipped: [], errors: [], attribution: 'Pack RAG-Anything', manifest: { ok: true, problems: [], checked: 0, total: 0 } };
    case 'unslopPack.list': return sampleUnslopPack();
    case 'unslopPack.importItems': return { imported: [], skipped: [], errors: [], attribution: 'Pack Unslop Anything', manifest: { ok: true, problems: [], checked: 0, total: 0 } };
    case 'freefall.list': return sampleFreefallPack();
    case 'freefall.importItems': return { imported: [], skipped: [], errors: [], attribution: 'Pack Freefall', manifest: { ok: true, problems: [], checked: 0, total: 0 } };
    case 'freefall.addScenarios': return { created: 3, added: sampleFreefallScenarios(), existing: 0, scenarios: sampleFreefallScenarios() };
    case 'freefall.emergencyStop': return { ok: true, source: args[0] || 'button', at: '2026-12-22T10:00:00.000Z', agentCancelled: 0, autonomyCancelled: false, approvalsRejected: 0, browserClosed: false, mcpClosed: false };
    case 'freefall.routinesList': return sampleFreefallRoutines();
    case 'freefall.routineSave': return { routine: args[0] && typeof args[0] === 'object' ? { id: 'routine-1', ...(args[0] as object) } : { id: 'routine-1' } };
    case 'freefall.routineReplay': return { ok: true, routineId: 'routine-1', run: { runId: 'run-routine', status: 'done', reply: 'Routine rejouée.' } };
    case 'freefall.routineRemove': return { ok: true, id: args[0] };
    case 'freefall.siteNotesList': return sampleFreefallSiteNotes();
    case 'freefall.siteNoteSave': return { entry: { id: `${(args[0] as { kind?: string })?.kind || 'domain'}:${(args[0] as { target?: string })?.target || 'exemple.fr'}`, kind: (args[0] as { kind?: string })?.kind || 'domain', target: (args[0] as { target?: string })?.target || 'exemple.fr', notes: [(args[0] as { notes?: string })?.notes?.split('\n')[0] || 'note'] }, limits: { maxEntries: 10, maxLines: 5, maxChars: 200 } };
    case 'freefall.siteNoteRemove': return { ok: true, id: `${(args[0] as { kind?: string })?.kind || 'domain'}:${(args[0] as { target?: string })?.target || ''}` };
    case 'freefall.voiceTranscribe': return { ok: true, text: 'bonjour', local: true, url: 'http://127.0.0.1:8178/v1/audio/transcriptions' };
    case 'freefall.voiceSynthesize': return { ok: true, audioBase64: 'UklGRgAAAABXQVZF', mime: 'audio/wav', bytes: 12, model: 'multilingual', language: 'fr', local: true, url: 'http://127.0.0.1:8180/v1/audio/speech', watermark: 'perth', device: 'cpu' };
    case 'freefall.voiceChatterboxHealth': return { ok: true, reachable: true, url: 'http://127.0.0.1:8180', service: 'chatterbox-bridge', version: 1, engine: 'chatterbox', watermark: 'perth', models: ['multilingual', 'turbo', 'nano', 'original'], languages: ['fr', 'en'], englishOnlyModels: ['turbo', 'nano', 'original'], installed: true, device: 'auto', referenceAllowed: false, loadedModels: [] };
    case 'freefall.modelCapabilities': return sampleFreefallCapabilities();
    case 'freefall.timingMark': return { ok: true, ms: (args[0] as { ms?: number })?.ms || 0 };
    case 'settings.get': return sampleSettings();
    case 'settings.save': return sampleSettings(args[0] || {});
    case 'settings.clearKey': return sampleSettings({ hasKey: false, keyHint: '' });
    case 'settings.test': return { models: ['modele-a', 'modele-b'] };
    case 'settings.completeSetup': return { settings: sampleSettings(args[0]?.settings || {}), models: sampleModels() };
    case 'stats.get': return sampleStats();
    case 'app.info': return { version: '1.2.3', platform: 'win32', electron: '30.0.0', chrome: '124', node: '20', dataFile: 'C:/data/nexus-01-data.json', logFile: 'C:/data/log.txt' };
    case 'app.listBackups': return [];
    case 'app.restoreBackup': return { ok: true, file: args[0], encrypted: true, models: 1, tasks: 2 };
    case 'app.wipeData': return { ok: true };
    case 'app.importData': return { canceled: false, file: 'C:/import.json', models: 1, tasks: 2, skipped: 0 };
    case 'app.exportData': return { canceled: false, file: 'C:/export.json' };
    case 'storage.status': return { locked: false, reason: '', file: 'C:/data/nexus-01-data.json', writeError: null };
    case 'storage.retry': return { locked: false, reason: '', file: 'C:/data/nexus-01-data.json', writeError: null };
    case 'memory.status': return sampleMemoryStatus();
    case 'memory.install': return { ok: true, installed: true };
    case 'memory.pickFolder': return { canceled: false, vault: 'C:/nouveau-cerveau' };
    case 'memory.choose': return { canceled: false };
    case 'memory.enable': return sampleMemoryStatus({ enabled: true, vault: args[0] || 'C:/cerveau' });
    case 'memory.setLimit': return sampleMemoryStatus({ limitMb: args[0] || 500 });
    case 'memory.disable': return sampleMemoryStatus({ enabled: false });
    case 'memory.open': return { ok: true, vault: 'C:/cerveau' };
    case 'memoryBank.status': return sampleMemoryBankStatus(args[0]?.bankId ? { bankId: args[0].bankId } : {});
    case 'memoryBank.refresh': return sampleMemoryBankStatus();
    case 'memoryBank.recall': return sampleMemoryBankRecall(args[0] || {});
    case 'memoryBank.reflect': return { bankId: 'principal', query: args[0]?.query || '', answer: '## Réflexion locale\n- Observation test.', confidence: 0.62, evidence: [{ memoryId: 'm1', quote: 'Tâche code réussie', at: '2026-12-24T10:00:00.000Z' }], traits: { skepticism: 0.5, literalism: 0.5, empathy: 0.5 } };
    case 'memoryBank.defineModel': return { ok: true, model: { id: 'model-test', name: args[0]?.name || 'Modèle test', question: args[0]?.question || '', answer: '- Preuve test', sources: 1, default: false, updatedAt: '2026-12-24T10:00:00.000Z' }, status: sampleMemoryBankStatus() };
    case 'memoryBank.forget': return { ok: true, removed: 1 };
    case 'memoryBank.setDisposition': return { ok: true, disposition: { skepticism: 0.5, literalism: 0.5, empathy: 0.5 }, status: sampleMemoryBankStatus() };
    case 'telegram.status': return sampleTelegramStatus();
    case 'telegram.loginStart': return { codeSent: true, isCodeViaApp: true, codeLength: 5 };
    case 'telegram.loginCode': return { ok: true, status: sampleTelegramStatus({ loggedIn: true, hasCredentials: true, accountName: '@moi', pending: false }) };
    case 'telegram.logout': return sampleTelegramStatus();
    case 'telegram.save': return sampleTelegramStatus({ ...(args[0] || {}), configured: Boolean(args[0]?.channel), loggedIn: true, hasCredentials: true });
    case 'telegram.ignore': return { ok: true, ignored: (args[0]?.ids || []).length, status: sampleTelegramStatus({ loggedIn: true, hasCredentials: true, accountName: '@moi', configured: true, channel: '@mon_canal' }) };
    case 'telegram.sync': return { ok: true, downloaded: 2, skipped: 1, bytes: 2048, lastMessageId: 12, folder: '03_Telegram', warnings: ['Format ignoré : photo.png.'], failed: [] };
    case 'models.list': return sampleModels();
    case 'models.create': return { ...sampleModels()[0], ...args[0], id: 'm-new' };
    case 'models.update': return { ...sampleModels()[0], ...args[1], id: args[0] };
    case 'models.remove': return { ok: true };
    case 'providers.catalog': return sampleProviderCatalog();
    case 'models.addTrio': return { provider: 'Test', trio: 'configured', created: [], skipped: [] };
    case 'models.addFree': return { provider: 'Test', catalog: '', status: 'ok', total: 0, filtered: 0, created: [], skipped: [], inactive: 0, activePool: true, warning: '', error: '' };
    case 'models.syncAll': return { provider: 'Test', source: 'none', status: 'no_key', total: 0, created: [], skipped: [], error: '' };
    case 'models.syncStatus': return sampleModelSyncStatus();
    case 'infisical.status': return sampleInfisicalStatus();
    case 'infisical.save': return sampleInfisicalStatus(args[0] || {});
    case 'infisical.names': return { names: ['CLE_API_A', 'CLE_API_B'], count: 2, mode: 'cli', projectId: 'projet-demo', environment: 'dev', secretPath: '/' };
    case 'infisical.sync': return sampleInfisicalSync(args[0] || {});
    case 'infisicalPack.list': return sampleInfisicalPack();
    case 'infisicalPack.importItems': return { imported: [], skipped: [], errors: [], attribution: 'Pack Infisical' };
    case 'affinePack.list': return { license: 'MIT', attribution: 'Adapté des concepts publics d’AFFiNE, licence MIT.', manifestStatus: { ok: true, problems: [], checked: 0, total: 0 }, items: [], limits: { maxSkills: 80, maxCommands: 80, maxSkillChars: 200000, maxCommandChars: 100000, maxImportItems: 20 } };
    case 'affinePack.importItems': return { imported: [], skipped: [], errors: [], attribution: 'Pack AFFiNE' };
    case 'affineDocs.list': return { documents: [], limits: { maxDocs: 50, maxBlocks: 500, maxTitle: 200, maxBlockText: 60000, maxTotalText: 320000 } };
    case 'affineDocs.get': return { id: args[0], title: 'Document test', blocks: [{ id: 'b-1', type: 'paragraph', text: 'Texte test' }], createdAt: '2026-12-21T10:00:00.000Z', updatedAt: '2026-12-21T10:00:00.000Z' };
    case 'affineDocs.save': return { id: args[0]?.id || 'doc-test', title: args[0]?.title || 'Document test', blocks: args[0]?.blocks || [], createdAt: '2026-12-21T10:00:00.000Z', updatedAt: '2026-12-21T10:00:00.000Z' };
    case 'affineDocs.remove': return { ok: true, id: args[0] };
    case 'keyPools.list': return [];
    case 'keyPools.get': return sampleKeyPool(args[0]);
    case 'keyPools.add': return sampleKeyPool(args[0], { added: 0, duplicates: 0, rejected: 0, capped: 0 });
    case 'keyPools.importCurrent': return sampleKeyPool(args[0], { added: 1 });
    case 'keyPools.next': return sampleKeyPool(args[0]);
    case 'keyPools.reset': return sampleKeyPool(args[0]);
    case 'keyPools.removeKey': return sampleKeyPool(args[0], { total: 1 });
    case 'keyPools.clear': return sampleKeyPool(args[0], { total: 0, available: 0, keys: [], activeHint: '' });
    case 'tasks.list': return [];
    case 'tasks.run': return { task: {}, results: [], category: 'general', ranking_note: '' };
    case 'run.cancel': return { ok: true };
    case 'chat.list': return [];
    case 'chat.conversations': return [];
    case 'chat.archive': return { ok: true, archived: true };
    case 'chat.unarchive': return { ok: true, archived: false };
    case 'chat.pickAttachment': return { canceled: true, attachments: [] };
    case 'chat.send': return { ok: true };
    case 'chat.clear': return { ok: true };
    case 'evolve.run': return { generation: 4, fitness: 80, events: [], genome: {} };
    case 'agent.plan': return sampleTaskPlan(args[0] || {});
    case 'agent.run': return sampleAgentResult();
    case 'agent.pause': return { ok: true };
    case 'agent.resume': return sampleAgentResult();
    case 'agent.cancel': return { ok: true };
    case 'agent.listRuns': return [];
    case 'agent.getRun': return null;
    case 'agent.pickFolder': return { canceled: false, path: 'C:/nouveau-dossier' };
    case 'approval.pending': return [];
    case 'approval.respond': return { settled: true, id: args[0] };
    case 'autonomy.status': return { enabled: false, allowDangerous: false, maxPerDay: 2, cyclesToday: 0, current: null, history: [] };
    case 'autonomy.run': return sampleAgentResult();
    case 'autonomy.resume': return sampleAgentResult();
    case 'autonomy.pause': return { ok: true };
    case 'autonomy.cancel': return { ok: true };
    case 'schedules.list': return [];
    case 'schedules.create': return sampleSchedule({ ...args[0], id: 'sched-new' });
    case 'schedules.update': return sampleSchedule({ ...args[1], id: args[0] });
    case 'schedules.toggle': return sampleSchedule({ id: args[0], enabled: args[1] });
    case 'schedules.remove': return { ok: true };
    case 'projectMemory.list': return [];
    case 'projectMemory.add': return { id: 'note-new', ...args[0] };
    case 'projectMemory.update': return { id: args[0], ...args[1] };
    case 'projectMemory.remove': return { ok: true };
    case 'vault.status': return { exists: false, unlocked: false, lockedUntil: '', entries: 0, file: 'C:/data/coffre.json' };
    case 'vault.create': return { exists: true, unlocked: true, lockedUntil: '', entries: 0, file: 'C:/data/coffre.json' };
    case 'vault.unlock': return { exists: true, unlocked: true, lockedUntil: '', entries: 1, file: 'C:/data/coffre.json' };
    case 'vault.lock': return { exists: true, unlocked: false, lockedUntil: '', entries: 1, file: 'C:/data/coffre.json' };
    case 'vault.list': return [];
    case 'vault.add': return sampleVaultEntry(args[0]);
    case 'vault.update': return sampleVaultEntry(args[1]);
    case 'vault.remove': return { ok: true };
    case 'vault.reveal': return sampleVaultEntry({ password: 'mot-de-passe-revele' });
    case 'vault.totp': return { code: '123456', expiresIn: 12, period: 30 };
    case 'vault.generate': return { password: 'Genere-1234567890!' };
    case 'vault.backup': return { ok: true, file: 'C:/data/coffre-sauvegarde.json' };
    case 'vault.audit': return [];
    case 'library.list': return { id: 'bibliotheque-free-programming-books', title: 'Bibliothèque libre', repository: 'https://github.com/EbookFoundation/free-programming-books', commit: '43334dd3fcb0f13018bbada1c07f2e852d0b6a57', importedAt: '2026-12-19', license: 'CC BY 4.0', licenseUrl: 'https://creativecommons.org/licenses/by/4.0/', attribution: 'Ebook Foundation, CC BY 4.0', cards: [{ id: 'index', title: 'Index de la bibliothèque', description: 'Mode d’emploi et attribution.', file: '00_INDEX.md', chars: 200, entries: 0 }], sources: [], destination: 'C:/travail/Ressources/free-programming-books', vaultFolder: '02_Knowledge/bibliotheque', installed: false };
    case 'library.install': return { ok: true, installed: true, destination: 'C:/travail/Ressources/free-programming-books', files: 12, cards: 5, notes: ['00_INDEX.md'], vaultFolder: '02_Knowledge/bibliotheque', app: { imported: [{ kind: 'command', id: 'c1', name: 'ressource' }], skipped: [] }, index: { root: 'C:/travail/Ressources/free-programming-books', files: 12, chunks: 80, skipped: 0, updatedAt: '2026-12-19T10:00:00.000Z' }, warnings: [], attribution: 'Ebook Foundation, CC BY 4.0' };
    case 'documents.stats': return { available: true, engine: 'SQLite FTS5', root: 'C:/travail', files: 2, chunks: 4, updatedAt: '2026-12-18T10:00:00.000Z' };
    case 'documents.build': return { root: 'C:/travail', files: 2, chunks: 4, skipped: 0, updatedAt: '2026-12-18T10:00:00.000Z' };
    case 'documents.search': return [];
    case 'documents.ocrStatus': return { available: true, command: 'tesseract', languages: ['fra', 'eng'], hint: '' };
    case 'documents.ocr': return { text: '', chars: 0, truncated: false };
    case 'documents.snowShotCapture': return { ok: true, target: args[0] || 'current_monitor', path: 'C:/travail/Captures/snow-shot.png', relativePath: 'Captures/snow-shot.png', bytes: 100, sha256: 'a'.repeat(64), ocrAvailable: true, text: '', chars: 0, truncated: false, hint: '' };
    case 'documents.snowShotOcr': return { path: args[0], relativePath: args[0], kind: args[1] || 'text', engine: 'snow-shot', text: '', chars: 0, truncated: false };
    case 'hex.status': return sampleHexStatus();
    case 'hex.diagnostic': return { ...sampleHexStatus(), text: 'Diagnostic Hex complet' };
    case 'hex.listMeetings': return sampleHexMeetings();
    case 'hex.importMeeting': return { imported: true, duplicate: false, id: args[0], title: 'Réunion test', path: 'C:/travail/Hex/Reunions/reunion-test.md', relativePath: 'Hex/Reunions/reunion-test.md', bytes: 120, indexed: true, brain: { written: false, reason: 'disabled' }, warnings: [] };
    case 'hex.exportSubtitles': return { ok: true, id: args[0], format: args[1] || 'srt', path: `C:/travail/Hex/Sous-titres/reunion.${args[1] || 'srt'}`, relativePath: `Hex/Sous-titres/reunion.${args[1] || 'srt'}`, bytes: 42, chars: 42 };
    case 'hex.transcribe': return { ok: true, path: `C:/travail/${args[0]}`, relativePath: args[0], chars: 19, truncated: false, text: 'Texte transcrit Hex', durationMs: 120 };
    case 'hex.saveTranscript': return { ok: true, kind: args[2] || 'transcription', title: args[0] || 'Note', path: 'C:/travail/Hex/Transcriptions/note.md', relativePath: 'Hex/Transcriptions/note.md', bytes: 80, chars: String(args[1] || '').length, indexed: true, brain: { written: false }, warnings: [] };
    case 'hex.dictationStart': return { started: true, ok: true };
    case 'hex.dictationStop': return { ok: true, text: 'Bonjour dictée', chars: 14, truncated: false };
    case 'hex.exportVocabulary': return { ok: true, path: 'C:/travail/Hex/vocabulaire.hexwords', relativePath: 'Hex/vocabulaire.hexwords', format: 'hex.words', version: 1, terms: 1, skipped: 0, bytes: 120, preview: [{ term: 'NEXUS-01' }] };
    case 'hex.historyPreview': return sampleHexHistory();
    case 'hex.historyImport': return { ok: true, imported: [{ id: 'h1', relativePath: 'Hex/Historique/dictee-1.md', brain: { written: false } }], duplicates: [], errors: [], warnings: [], indexed: true };
    case 'hex.annotationInspect': return sampleHexAnnotation();
    case 'hex.annotationImport': return { ok: true, imported: true, title: 'Bug affichage', path: 'C:/travail/Hex/Annotations/bug.md', relativePath: 'Hex/Annotations/bug.md', bytes: 90, images: 1, ocrChars: 12, ocrAvailable: true, indexed: true, brain: { written: false }, warnings: [] };
    case 'connections.list': return [];
    case 'connections.create': return sampleConnection({ ...args[0], id: 'conn-new' });
    case 'connections.update': return sampleConnection({ ...args[1], id: args[0] });
    case 'connections.remove': return { ok: true };
    case 'hooks.list': return [];
    case 'hooks.create': return { id: 'hook-new', ...args[0] };
    case 'hooks.update': return { id: args[0], ...args[1] };
    case 'hooks.toggle': return { id: args[0], enabled: args[1] };
    case 'hooks.remove': return { ok: true };
    case 'instructions.status': return { allowedRoot: 'C:/travail', trusted: false, fileExists: false, fileName: 'AGENTS.md', chars: 0 };
    case 'instructions.trust': return { allowedRoot: 'C:/travail', trusted: true, fileExists: true, fileName: 'AGENTS.md', chars: 42 };
    case 'instructions.untrust': return { allowedRoot: 'C:/travail', trusted: false, fileExists: true, fileName: 'AGENTS.md', chars: 0 };
    case 'snapshots.list': return [];
    case 'snapshots.preview': return { id: args[0], entries: [{ path: 'a.txt', bytes: 10 }] };
    case 'snapshots.restore': return { ok: true, id: args[0], restored: 1, deleted: 0, complete: true };
    case 'commands.list': return [];
    case 'commands.get': return sampleCommandDetail(args[0]);
    case 'commands.create': return sampleCommandDetail(args[0]);
    case 'commands.update': return sampleCommandDetail(args[0]);
    case 'commands.archive': return sampleCommandDetail({ ...args[0], status: 'archived' });
    case 'commands.restore': return sampleCommandDetail(args[0]);
    case 'commands.restoreVersion': return sampleCommandDetail(args[0]);
    case 'commands.remove': return { ok: true };
    case 'commands.importFile': return { canceled: false, command: sampleCommandDetail({}) };
    case 'skills.list': return [];
    case 'skills.get': return sampleSkillDetail(args[0]);
    case 'skills.create': return sampleSkillDetail(args[0]);
    case 'skills.update': return sampleSkillDetail(args[0]);
    case 'skills.archive': return sampleSkillDetail({ ...args[0], status: 'archived' });
    case 'skills.restore': return sampleSkillDetail(args[0]);
    case 'skills.restoreVersion': return sampleSkillDetail(args[0]);
    case 'skills.importFile': return { canceled: false, skill: sampleSkillDetail({}) };
    case 'proposals.list': return [];
    case 'proposals.create': return sampleProposal();
    case 'proposals.approve': return sampleProposal({ status: 'approved' });
    case 'proposals.reject': return sampleProposal({ status: 'rejected' });
    case 'backups.list': return [];
    case 'backups.status': return sampleBackupStatus();
    case 'backups.create': return { ok: true, name: 'backup-1', files: 3, bytes: 2048, brainIncluded: true, warnings: [] };
    case 'backups.drill': return { ok: true, name: args[0], checked: 3, problems: [] };
    case 'backups.restore': return { ok: true, name: args[0], restored: 3, brainRestored: true };
    case 'backups.runAuto': return { ok: true, name: 'backup-auto', removed: [] };
    case 'health.status': return sampleHealthStatus();
    case 'health.test': return sampleHealthTest();
    case 'health.exportDiagnostic': return { canceled: false, path: 'C:/Exports/diagnostic.json', bytes: 420 };
    case 'updater.status': return sampleUpdateStatus();
    case 'updater.check': return sampleUpdateStatus({ state: 'not-available', availableVersion: '', lastCheckAt: '2026-12-27T21:30:00.000Z', canCheck: true });
    case 'updater.download': return sampleUpdateStatus({ state: 'downloading', availableVersion: '1.2.2', percent: 10, canCheck: false, canDownload: false });
    case 'updater.install': return sampleUpdateStatus({ state: 'installing', availableVersion: '1.2.2', percent: 100, canCheck: false, canDownload: false, canInstall: false });
    case 'browser.journal': return { entries: [{ at: '2026-12-18T10:00:00.000Z', host: 'exemple.test', url: 'https://exemple.test/page', title: 'Page test', action: 'open' }], total: 1 };
    case 'browser.clearJournal': return { ok: true };
    case 'traces.list': return [];
    case 'traces.get': return sampleTraceDetail(args[0]);
    case 'traces.replay': return { runId: args[0], task: 'Tâche', status: 'done', events: [], replayed: [], skipped: [] };
    case 'traces.exportJsonl': return { canceled: false, path: 'C:/trace.jsonl', events: 3 };
    case 'traces.audit': return [];
    case 'traces.verify': return { audit: { ok: true, entries: 2, problem: '' }, chain: { ok: true, entries: 2, problem: '' } };
    case 'traces.metrics': return sampleMetrics();
    case 'instincts.status': return { observerEnabled: false, scope: { fingerprint: 'abc123', label: 'travail' }, project: [], global: [], limits: { maxPerScope: 40, retentionDays: 60 } };
    case 'instincts.scan': return { enabled: true, added: [], updated: [], total: 0, message: 'Aucun nouvel instinct.' };
    case 'instincts.observe': return { added: [], updated: [], skipped: '', costUsd: 0, tokens: 0, model: '', message: 'Observateur désactivé.' };
    case 'instincts.promote': return { moved: false, id: args[0] };
    case 'instincts.forget': return { removed: true, id: args[0] };
    case 'instincts.exportData': return { format: 'nexus-instincts-v1', project: [], global: [] };
    case 'evals.status': return { scenarios: [], reports: [], limits: { maxScenarios: 50, maxAttempts: 3, maxScenariosPerRun: 25, maxBudgetUsd: 2 } };
    case 'evals.saveScenario': return args[0] || {};
    case 'evals.removeScenario': return { removed: true };
    case 'evals.run': return { id: 'eval-1', at: '', proposalId: '', candidateTitle: '', attempts: 1, maxBudgetUsd: 1, results: [], summary: { passAtK: 0, passPowerK: 0, costUsd: 0, tokens: 0, calls: 0, durationMs: 0, avgLatencyMs: 0, judgeUsed: false }, stopped: '' };
    case 'skillReview.analyze': return { generatedAt: '', items: [], counts: { keep: 0, improve: 0, merge: 0, archive: 0 }, summary: 'Aucune compétence ou commande active.' };
    case 'skillReview.llm': return { generatedAt: '', items: [], counts: { keep: 0, improve: 0, merge: 0, archive: 0 }, summary: 'Aucune compétence ou commande active.', llm: { at: '', costUsd: 0, model: '', skipped: '', suggestions: [], message: 'Aucune compétence ou commande active à relire.' } };
    case 'skillReview.apply': return {};
    case 'checkpoints.list': return [];
    case 'checkpoints.create': return { id: 'ckpt-1', runId: args[0]?.runId || '', at: '', step: 0, objective: '', facts: [], filesTouched: [], nextStep: '', tokens: 0, budgetTokens: 0, ratio: 0, source: 'manual' };
    case 'checkpoints.resumePrompt': return { id: args[0], prompt: '' };
    case 'crossReview.run': return { id: 'xrev-1', kind: 'proposal', targetId: '', title: '', bothPassed: false, approved: false, requiresHuman: true, escalated: true, safetySensitive: false, contentFlagged: false, sameModel: true, rounds: [], costUsd: 0, calls: 0, tokens: 0, models: [], stopped: '', revised: false, revisedContent: '', message: 'Revue croisée non validée.' };
    case 'ecc.list': return { license: 'MIT', attribution: 'ECC', items: [], limits: { maxSkills: 50, maxCommands: 50, maxSkillChars: 12000, maxCommandChars: 4000, maxImportItems: 20 } };
    case 'ecc.importItems': return { imported: [], skipped: [], errors: [], attribution: '' };
    case 'enquete.list': return { license: 'Apache-2.0', attribution: 'Decepticon', manifestStatus: { ok: true, problems: [], checked: 0, total: 0 }, items: [], limits: { maxSkills: 50, maxCommands: 50, maxSkillChars: 12000, maxCommandChars: 4000, maxImportItems: 20 } };
    case 'enquete.importItems': return { imported: [], skipped: [], errors: [], attribution: '' };
    case 'aas.list': return { license: 'Licences mixtes (voir NOTICE)', attribution: 'Agentic Awesome Skills', manifestStatus: { ok: true, problems: [], checked: 0, total: 0 }, items: [], limits: { maxSkills: 50, maxCommands: 0, maxSkillChars: 12000, maxCommandChars: 0, maxImportItems: 20 } };
    case 'aas.importItems': return { imported: [], skipped: [], errors: [], attribution: '' };
    case 'design.list': return { license: 'MIT', attribution: 'Adapté de Design DNA', manifestStatus: { ok: true, problems: [], checked: 0, total: 0 }, items: [], limits: { maxSkills: 50, maxCommands: 50, maxSkillChars: 12000, maxCommandChars: 4000, maxImportItems: 20 } };
    case 'design.importItems': return { imported: [], skipped: [], errors: [], attribution: '' };
    case 'design.visualScenario': return { created: false, scenario: { id: 'eval-sc-design', name: 'Design DNA - Fidélité visuelle', prompt: '', mustContain: '', mustNotContain: '', minChars: 160, createdAt: '' } };
    case 'design.passportsList': return { items: [], total: 0, matched: 0, obsidianEnabled: false, limits: { maxPassports: 100 } };
    case 'design.passportsSave': return { id: 'psp-1', ...(args[0] || {}), createdAt: '' };
    case 'goalsRoles.list': return {
      source: 'goals-roles', storage: 'artifact',
      goals: [{ id: 'obj-1', title: 'Augmenter les visites utiles', description: '', ownerRoleId: 'rol-1', metric: 'Visites utiles par mois', target: '1000', current: '250', status: 'en_cours', dueDate: '2027-01-31', source: 'goals-roles', createdAt: '2026-12-23T10:00:00.000Z', updatedAt: '2026-12-23T10:00:00.000Z' }],
      roles: [{ id: 'rol-1', name: 'Responsable SEO', mission: 'Faire connaître le site', responsibilities: 'Audits et contenus', status: 'actif', source: 'goals-roles', createdAt: '2026-12-23T10:00:00.000Z', updatedAt: '2026-12-23T10:00:00.000Z' }],
      total: { goals: 1, roles: 1 }, counts: { goals: { en_cours: 1, atteint: 0, en_retard: 0, abandonne: 0 }, roles: { actif: 1, inactif: 0 } }, limits: { maxGoals: 100, maxRoles: 100 },
    };
    case 'goalsRoles.saveGoal': return { id: 'obj-new', ...(args[0] || {}), source: 'goals-roles', createdAt: '2026-12-23T10:00:00.000Z', updatedAt: '2026-12-23T10:00:00.000Z' };
    case 'goalsRoles.deleteGoal': return { deleted: true, id: args[0] };
    case 'goalsRoles.saveRole': return { id: 'rol-new', ...(args[0] || {}), source: 'goals-roles', createdAt: '2026-12-23T10:00:00.000Z', updatedAt: '2026-12-23T10:00:00.000Z' };
    case 'goalsRoles.deleteRole': return { deleted: true, id: args[0] };
    case 'stickman.list': return { license: 'MIT', attribution: 'Adapté de Stickman Video Director', manifestStatus: { ok: true, problems: [], checked: 0, total: 0 }, items: [], limits: { maxSkills: 50, maxCommands: 50, maxSkillChars: 12000, maxCommandChars: 4000, maxImportItems: 20 } };
    case 'stickman.importItems': return { imported: [], skipped: [], errors: [], attribution: '' };
    case 'uiux.list': return { license: 'MIT', attribution: 'Adapté de UI UX Pro Max', manifestStatus: { ok: true, problems: [], checked: 0, total: 0 }, items: [], limits: { maxSkills: 50, maxCommands: 50, maxSkillChars: 200000, maxCommandChars: 100000, maxImportItems: 20 } };
    case 'uiux.importItems': return { imported: [], skipped: [], errors: [], attribution: '' };
    case 'playwrightPack.list': return { license: 'Interne NEXUS-01', attribution: 'Textes originaux écrits pour NEXUS-01.', manifestStatus: { ok: true, problems: [], checked: 0, total: 0 }, items: [], limits: { maxSkills: 50, maxCommands: 50, maxSkillChars: 200000, maxCommandChars: 100000, maxImportItems: 8 } };
    case 'playwrightPack.importItems': return { imported: [], skipped: [], errors: [], attribution: '' };
    case 'publicApis.list': return { license: 'MIT', attribution: 'Adapté du catalogue public-apis', manifestStatus: { ok: true, problems: [], checked: 0, total: 0 }, items: [], limits: { maxSkills: 50, maxCommands: 50, maxSkillChars: 200000, maxCommandChars: 100000, maxImportItems: 20 } };
    case 'publicApis.importItems': return { imported: [], skipped: [], errors: [], attribution: '' };
    case 'stickman.evaluationScenario': return { created: false, scenario: { id: 'eval-sc-stickman', name: 'Stickman - Portes d’approbation', prompt: '', minChars: 180, mustContain: '', mustNotContain: '', mustContainAll: ['aperçu', 'accord', 'licence', 'budget'], createdAt: '' } };
    case 'evolution.status': return { enabled: true, proposals: [], applied: [], cyclesToday: 0, maxPerDay: 3, stats: null };
    case 'evolution.scan': return { enabled: true, created: [], applied: [], errors: [] };
    case 'evolution.apply': return { outcome: {} };
    case 'evolution.reject': return { proposal: {} };
    case 'evolution.rollback': return { outcome: {} };
    case 'notifications.list': return [];
    case 'budget.summary': return sampleBudget();
    case 'routes.status': return sampleRoutes();
    case 'magnitude.status': return sampleMagnitudeStatus();
    case 'magnitude.start': return { ...sampleMagnitudeStatus({ engineReady: true, owned: true, pid: 1234 }), action: { started: true, ready: true, owned: true } };
    case 'magnitude.stop': return { action: { stopped: true }, status: sampleMagnitudeStatus({ engineReady: false, owned: false, pid: null }) };
    case 'magnitude.models': return { ok: true, data: { models: sampleMagnitudeModels() } };
    case 'magnitude.parallel': return { recommended: 3, vramGB: 12, ramGB: 32, reason: 'VRAM suffisante', warning: '' };
    case 'magnitude.diagnostic': return { text: 'Diagnostic Magnitude complet', status: sampleMagnitudeStatus() };
    case 'magnitude.copyDiagnostic': return { ok: true, length: 42 };
    case 'magnitude.saveRemote': return sampleSettings({ magnitudeBaseUrl: args[0]?.baseUrl || 'http://127.0.0.1:10100/inference/v1' });
    case 'magnitude.hardware': return { ok: true, data: { gpu: 'RTX 4090', vramGB: 24, ramGB: 64 } };
    case 'magnitude.devices': return { ok: true, data: { devices: [{ id: 0, name: 'GPU 0' }, { id: 1, name: 'GPU 1' }] } };
    case 'magnitude.memory': return { ok: true, data: { ramMax: '44G', ramReserve: '8G', vramMax: '20G', vramReserve: '2G' } };
    case 'magnitude.memorySet': return { ok: true };
    case 'magnitude.memoryReset': return { ok: true };
    case 'magnitude.recommend': return { ok: true, raw: {}, models: [{ name: 'qwen3' }], parallel: { recommended: 2, vramGB: 12, ramGB: 32, reason: 'Recommandé', warning: '' }, warning: '' };
    case 'magnitude.modelShow': return { ok: true, data: { id: args[0], context: '4096', drafter: 'qwen' } };
    case 'magnitude.modelSearch': return { ok: true, data: { results: [{ id: 'hf/qwen3', downloads: 1000 }] } };
    case 'magnitude.modelPull': return { ok: true };
    case 'magnitude.modelCancel': return { ok: true };
    case 'magnitude.modelLoad': return { ok: true };
    case 'magnitude.modelStop': return { ok: true };
    case 'magnitude.modelRemove': return { ok: true };
    case 'magnitude.modelContext': return { ok: true };
    case 'magnitude.modelDrafter': return { ok: true };
    case 'magnitude.modelToggle': return { ok: true };
    case 'magnitude.folders': return { ok: true, data: { folders: [{ path: 'C:/modeles', enabled: true }, { path: 'D:/autres', enabled: false }] } };
    case 'magnitude.folderAdd': return { ok: true };
    case 'magnitude.folderToggle': return { ok: true };
    case 'magnitude.hfStatus': return { ok: true, data: { authenticated: true, user: 'moi' } };
    case 'magnitude.updateCheck': return { ok: true, data: { available: true, version: '1.2.0' } };
    case 'magnitude.updateStatus': return { ok: true, data: { status: 'idle' } };
    case 'magnitude.updateInstall': return { ok: true };
    case 'magnitude.updatePin': return { ok: true, pinnedVersion: '1.2.0' };
    case 'magnitude.updateUnpin': return { ok: true, pinnedVersion: '' };
    case 'magnitude.openApp': return { ok: true };
    case 'magnitude.deviceSet': return { ok: true };
    case 'magnitude.logs': return [];
    case 'sculta.status': return sampleScultaStatus();
    case 'sculta.diagnostic': return { text: 'Diagnostic Sculta complet', status: sampleScultaStatus() };
    case 'sculta.copyDiagnostic': return { ok: true, length: 30 };
    case 'sculta.test': return { ok: true, version: '0.9.0', elapsedMs: 120, parts: { cube: { ok: true } }, text: 'Test réussi' };
    case 'sculta.studioRun': return sampleStudioResult();
    case 'sculta.studioTx': return { ok: true, action: args[0]?.action || 'checkpoint', tag: args[0]?.tag || 'studio', code: args[0]?.action === 'rollback' ? 'cube(10);' : undefined, saved: true, reset: args[0]?.action === 'reset' };
    case 'sculta.studioExport': return { ok: true, path: 'C:/travail/cube.stl', format: 'stl', bytes: 1024, sha256: 'abc123', unit: 'mm' };
    case 'sculta.studioRemember': return { entry: { id: 'lib-1', title: 'Cube', format: 'sculta', path: 'C:/lib/cube.sculta', bytes: 512, sha256: 'sha', runId: 'r1', source: 'studio', previewDataUrl: '', brainPath: 'C:/cerveau/cube.md', createdAt: '2026-12-18T10:00:00.000Z' }, brain: { written: true, path: 'C:/cerveau/cube.md' } };
    case 'sculta.library': return [];
    case 'sculta.printProfiles': return samplePrintProfiles();
    case 'sculta.printCheck': return { ok: true, exitCode: 0, printable: true, printer: 'Bambu A1', material: 'PLA', amsSwaps: 0, purgeGrams: 0, report: { ok: true }, text: 'Imprimable' };
    case 'sculta.printOrient': return { ok: true, printable: true, printer: 'Bambu A1', material: 'PLA', rotatedFromInput: true, candidatesEvaluated: 4, best: { rotation: [0, 90, 0] }, report: { ok: true }, text: 'Orientation optimisée' };
    case 'sculta.printExport': return { ok: true, path: 'C:/travail/cube.3mf', format: '3mf', bytes: 2048, sha256: 'def456', printer: 'Bambu A1', material: 'PLA', oriented: true, parts: 1, sizeMm: [10, 10, 10], materials: [{ id: 'pla', color: '#ffffff' }], colors: ['#ffffff'], colorSlots: 1, multiColor: false, modifiers: [], noThumbnail: false, report: {}, text: 'Export terminé' };
    default: return {};
  }
}

export function sampleTaskPlan(payload: Record<string, any> = {}): any {
  return {
    generatedAt: '2026-12-18T10:00:00.000Z',
    kind: payload.kind || 'agent',
    autonomy: payload.kind === 'autonomy',
    dryRun: payload.dryRun === true,
    resumable: true,
    promptPreview: String(payload.prompt || payload.goal || '').slice(0, 240),
    model: { apiModel: 'modele-a', label: 'Alpha', provider: 'Test', automatic: !payload.modelId, reason: 'Sélection automatique : premier modèle actif disponible (Alpha).' },
    estimatedCost: { usd: 0.0012, maxUsd: 0.0096, promptTokens: 320, completionTokens: 600, steps: 8, free: false, note: 'Estimation locale indicative.' },
    budget: { weekUsd: 1.5, monthUsd: 4.2, weeklyLimitUsd: 5, monthlyLimitUsd: 20, percentWeek: 30, percentMonth: 21, alerts: [], ok: true, error: '' },
    actions: [{ tool: 'fs_list', label: 'Lister le dossier autorisé', scope: 'files', effect: 'read', rights: 'files:lecture', approval: 'Autorisé sans confirmation', enabled: true }],
    rights: [{ scope: 'files', effect: 'read', label: 'files · lecture', allowedRoot: 'C:/travail' }],
    warnings: [],
  };
}

export function sampleBackupStatus(patch: Record<string, any> = {}): any {
  return {
    version: 1, enabled: true, intervalHours: 24, keep: 3,
    lastRunAt: '2026-12-18T09:00:00.000Z', lastSuccessAt: '2026-12-18T09:00:00.000Z',
    lastBackup: 'sauvegarde-2026-12-18', lastError: '',
    lastDrill: { at: '2026-12-18T09:01:00.000Z', name: 'sauvegarde-2026-12-18', ok: true, checked: 12, problems: [] },
    nextDueAt: '2026-12-19T09:00:00.000Z', history: [],
    ...patch,
  };
}

export function sampleHealthStatus(patch: Record<string, any> = {}): any {
  return {
    version: '1.2.1', platform: 'win32', arch: 'x64',
    activeModels: [{ id: 'm1', name: 'Alpha', api_model: 'modele-a', provider: 'Test' }],
    allowedRoot: 'C:/travail', allowedDomains: ['exemple.test'],
    browserEnabled: true, webEnabled: true, shellEnabled: false,
    autonomyMode: false, autonomyAllowDangerous: false,
    autoBackup: sampleBackupStatus(),
    lastBackupTest: { at: '2026-12-18T09:01:00.000Z', name: 'sauvegarde-2026-12-18', ok: true, checked: 12, problems: [] },
    lastBackup: null,
    browserJournal: { total: 1, lastAt: '2026-12-18T10:00:00.000Z' },
    storageSealed: true,
    ...patch,
  };
}

export function sampleHealthTest(patch: Record<string, any> = {}): any {
  return {
    at: '2026-12-18T10:00:00.000Z', ok: true,
    results: {
      write: { ok: true, label: 'Écriture', detail: 'Écriture vérifiée.' },
      web: { ok: true, label: 'Web', detail: 'Connexion HTTPS vérifiée.' },
      browser: { ok: true, label: 'Navigateur', detail: 'Navigateur vérifié.' },
    },
    ...patch,
  };
}

export function sampleUpdateStatus(patch: Record<string, any> = {}): any {
  return {
    state: 'idle', currentVersion: '1.2.2', availableVersion: '', releaseName: '', releaseDate: '', releaseNotes: '',
    percent: 0, transferred: 0, total: 0, bytesPerSecond: 0, lastCheckAt: '', lastError: '',
    canCheck: true, canDownload: false, canInstall: false,
    ...patch,
  };
}

export function sampleAgentResult(patch: Record<string, any> = {}): any {
  return {
    runId: 'run-1', status: 'done', reply: 'Réponse finale de l’agent.', stopReason: '',
    steps: 2, toolCalls: 1, toolErrors: {}, tokens: 120, costUsd: 0.0012, model: 'Agent A',
    route: 'principal', error: '', suggestions: ['Question suivante ?'], suggestionCostUsd: 0.0001,
    connectionName: '', ledger: { steps: 2, toolCalls: 1, tokens: 120, costUsd: 0.0012, durationMs: 420 },
    ...patch,
  };
}

export function sampleSchedule(patch: Record<string, any> = {}): any {
  return {
    id: 'sched-1', title: 'Veille', prompt: 'Résume les fichiers.', type: 'daily', time: '09:00',
    days: [1, 3, 5], intervalMinutes: 60, at: '', autonomous: true, model: '', enabled: true,
    nextRunAt: '2026-12-19T09:00:00.000Z', lastRunAt: '', lastStatus: '', lastResult: '', ...patch,
  };
}

export function sampleVaultEntry(patch: Record<string, any> = {}): any {
  return {
    id: 'vault-1', service: 'Banque', username: 'moi', url: 'https://banque.test',
    hasPassword: true, password: '', totpEnabled: true, notes: 'Note', createdAt: '2026-12-10T10:00:00.000Z',
    updatedAt: '2026-12-18T10:00:00.000Z', ...patch,
  };
}

export function sampleConnection(patch: Record<string, any> = {}): any {
  return {
    id: 'conn-1', name: 'Connexion rapide', providerId: 'p1', model: 'modele-a', maxSteps: 4,
    temperature: 0.4, enabled: true, createdAt: '2026-12-10T10:00:00.000Z', updatedAt: '2026-12-18T10:00:00.000Z', ...patch,
  };
}

export function sampleSkillDetail(patch: Record<string, any> = {}): any {
  return {
    id: 'skill-1', name: 'verifier-devis', title: 'Vérifier un devis', description: 'Contrôle les montants.',
    status: 'active', version: 2, source: 'utilisateur', usage: { reads: 3, lastReadAt: '2026-12-18T09:00:00.000Z' },
    createdAt: '2026-12-10T10:00:00.000Z', updatedAt: '2026-12-18T10:00:00.000Z', body: '# Méthode\n\n1. Relire.',
    versions: [
      { version: 2, name: 'verifier-devis', title: 'Vérifier un devis', description: 'Contrôle les montants.', status: 'active', savedAt: '2026-12-18T10:00:00.000Z' },
      { version: 1, name: 'verifier-devis', title: 'Vérifier un devis', description: 'Première version.', status: 'active', savedAt: '2026-12-10T10:00:00.000Z' },
    ],
    ...patch,
  };
}

export function sampleCommandDetail(patch: Record<string, any> = {}): any {
  return {
    id: 'cmd-1', name: 'resume', description: 'Résume un document.', status: 'active', version: 2,
    source: 'utilisateur', usage: { runs: 2, lastRunAt: '2026-12-18T09:00:00.000Z' },
    createdAt: '2026-12-10T10:00:00.000Z', updatedAt: '2026-12-18T10:00:00.000Z',
    template: 'Résume $ARGUMENTS en trois points.',
    versions: [
      { version: 2, name: 'resume', description: 'Résume un document.', status: 'active', savedAt: '2026-12-18T10:00:00.000Z' },
      { version: 1, name: 'resume', description: 'Première version.', status: 'active', savedAt: '2026-12-10T10:00:00.000Z' },
    ],
    ...patch,
  };
}

export function sampleProposal(patch: Record<string, any> = {}): any {
  return {
    id: 'prop-1', title: 'Écrire un fichier', description: 'Créer un compte rendu.', action: { type: 'write_file', path: 'compte-rendu.md', content: '# Compte rendu' },
    status: 'pending', runId: 'run-1', createdAt: '2026-12-18T10:00:00.000Z', decidedAt: '', result: '', error: '', ...patch,
  };
}

export function sampleTraceDetail(runId = 'run-1'): any {
  return {
    id: runId, task: 'Analyser un dossier', kind: 'agent', model: 'Agent A', startedAt: '2026-12-18T10:00:00.000Z',
    finishedAt: '2026-12-18T10:00:05.000Z', status: 'done', result: 'Terminé', interrupted: false,
    events: [{ seq: 1, ts: '2026-12-18T10:00:00.000Z', type: 'run_started', task: 'Analyser un dossier' }, { seq: 2, ts: '2026-12-18T10:00:01.000Z', type: 'run_finished', status: 'done' }],
    toolCalls: [{ seq: 2, ts: '2026-12-18T10:00:01.000Z', type: 'tool_call', tool: 'fs_list', arguments: {} }],
  };
}

export function sampleModelSyncStatus(patch: Record<string, any> = {}): any {
  return {
    at: '2026-12-19T17:30:00.000Z',
    mode: 'auto',
    status: 'ok',
    provider: 'api.exemple.test',
    total: 3,
    added: 1,
    skipped: 2,
    error: '',
    addedNames: ['modele-c'],
    ...patch,
  };
}

export function sampleMetrics(): any {
  return {
    records: [{ id: 'r1', kind: 'agent', ok: true, status: 'done', model: 'Agent A', duration_ms: 1200, tokens: 300, calls: 2, tool_calls: 1, context_folds: 0, created_at: '2026-12-18T10:00:00.000Z' }],
    summary: { total: 1, failed: 0, failureRate: 0, tokens: 300, calls: 2, tool_calls: 1, avg_duration_ms: 1200, models: ['Agent A'] },
    anomalies: [],
  };
}

export function sampleBudget(): any {
  return {
    ok: true, error: '', weekKey: '2026-W51', monthKey: '2026-12', weekUsd: 1.5, monthUsd: 4.2,
    weeklyLimitUsd: 5, monthlyLimitUsd: 20, weekRemainingUsd: 3.5, monthRemainingUsd: 15.8,
    percentWeek: 30, percentMonth: 21, localTokensWeek: 100, localTokensMonth: 400,
    localTokens: { week: { promptTokens: 60, completionTokens: 40, tokens: 100 }, month: { promptTokens: 240, completionTokens: 160, tokens: 400 } },
    recent: [{ at: '2026-12-18T10:00:00.000Z', costUsd: 0.0012, providerId: 'p1', model: 'modele-a', kind: 'chat' }],
  };
}

export function sampleHexStatus(patch: Record<string, any> = {}): any {
  return {
    installed: true, ready: true, running: true, state: 'ready', label: 'Hex prêt', version: '1.2.0',
    binary: 'C:/Program Files/Hex/hex.exe', model: { id: 'small', name: 'Hex Small', installed: true },
    meeting: null, readOnly: true, meetingControl: false, message: 'Lecture seule.', ...patch,
  };
}

export function sampleHexMeetings(patch: Record<string, any> = {}): any {
  return {
    version: 1, meetings: [{ id: 'm1', title: 'Réunion équipe', timestampMs: 1766000000000, durationMs: 600000, application: 'Hex', status: 'done', inProgress: false, transcriptSource: 'microphone', warnings: [] }],
    total: 1, skipped: 0, truncated: false, ...patch,
  };
}

export function sampleHexHistory(patch: Record<string, any> = {}): any {
  return {
    version: 1, retention: '7 jours', entries: [{ id: 'h1', timestamp_ms: 1766000000000, application: 'Hex', mode: 'push', kind: 'dictation', final_text: 'Note vocale passée', truncated: false, recording: false }],
    total: 1, truncated: false, ...patch,
  };
}

export function sampleHexAnnotation(patch: Record<string, any> = {}): any {
  return {
    ok: true, path: 'C:/travail/bug.hexannotation', relativePath: 'bug.hexannotation', title: 'Bug affichage',
    summary: 'Résumé de la capture', summaryTruncated: false, annotationKeys: ['title', 'voice'], annotationFacts: ['title : Bug affichage'],
    annotationVersion: 1, manifestBytes: 120, images: [{ relativePath: 'frames/01.png', bytes: 100, text: 'Texte OCR', chars: 9, error: '' }],
    imageCount: 1, ocrAvailable: true, ocrHint: '', ocrChars: 9, warnings: [], ...patch,
  };
}

export function sampleRoutes(): any {
  return {
    configured: true, count: 1,
    routes: [{ id: 'r1', label: 'Principal', provider: 'Fournisseur A', baseUrl: 'https://api.exemple.test/v1', model: 'modele-a', primary: true, hasKey: true, keyHint: 'sk-…abcd' }],
  };
}

export function sampleMagnitudeStatus(patch: Record<string, any> = {}): any {
  return {
    installed: true, engineReady: true, healthStatus: 200, healthError: '', owned: true, pid: 4321,
    baseUrl: 'http://127.0.0.1:10100/inference/v1', remote: false, plainHttpRemote: false,
    autoStart: true, apiKeyHint: '', models: ['qwen3'], modelsError: '', cliStatus: { version: '1.0.0' },
    pinnedVersion: '', logs: [{ at: '2026-12-18T10:00:00.000Z', line: 'magnitude ready' }], lastError: '', ...patch,
  };
}

export function sampleMagnitudeModels(): any[] {
  return [
    {
      modelId: 'qwen3:8b', name: 'qwen3:8b', loaded: true, size_gb: 4.7, quantization: 'Q4_K_M',
      speed_tokens_per_s: 42, location: 'GPU', state: 'loaded', context: 8192, drafter: 'qwen3:0.5b',
      tags: ['chat'], detail: { size: '4.7 Go' },
    },
    {
      modelId: 'llama3:8b', name: 'llama3:8b', status: 'downloading', progress: '45%',
      acquisitionState: { _tag: 'downloading', fraction: 0.45, residencyState: { _tag: 'unloaded' } },
      detail: { size: '5.2 Go', quantization: 'Q4' },
    },
    {
      modelId: 'phi3:mini', name: 'phi3:mini', state: 'loading',
      acquisitionState: { _tag: 'pulled', residencyState: { _tag: 'loading', stage: 'chargement', fraction: 0.7 } },
      servingState: { _tag: 'starting' }, loaded: false,
    },
    {
      modelId: 'mistral:7b', name: 'mistral:7b', loaded: false, acquisitionState: { _tag: 'queued' },
      residencyState: { _tag: 'unloaded' }, fraction: 0,
    },
  ];
}

export function sampleExternalToolsStatus(patch: Record<string, any> = {}): any {
  const make = (id: string, label: string, description: string, installed = true) => ({
    id, label, description, installed, installable: false, method: 'script',
    source: 'https://exemple.test/outil', note: 'Note d’installation.', detail: installed ? `C:/outils/${id}.exe` : '',
  });
  const defaults = [
    make('hex', 'Hex', 'Dictée locale, réunions et sous-titres.'),
    make('sculta', 'Sculta', 'CAO 3D en ligne de commande.'),
    {
      ...make('sculta-print', 'Sculta Print', 'Impression 3D et export 3MF.'),
      method: 'cargo',
      command: 'cargo install --git https://github.com/wrong-nebula/sculta sculta-print',
      note: 'Avec Rust et cargo, NEXUS-01 installe Sculta Print automatiquement. Sinon, exécutez la commande officielle ci-dessous.',
    },
    make('snow-shot', 'Snow Shot', 'Captures d’écran et OCR local via MCP.'),
    make('tesseract', 'Tesseract OCR', 'OCR local des images et des captures.'),
    make('magnitude', 'Magnitude', 'Moteur de modèles locaux.'),
    make('markitdown', 'MarkItDown', 'Conversion locale PPTX, XLS, MSG, EPUB et ZIP.'),
    make('infisical', 'Infisical CLI', 'Synchronisation manuelle de secrets.'),
    { ...make('yt-dlp', 'yt-dlp', 'Inspection et téléchargement contrôlé de médias (optionnel).'), method: 'ytdlp', optional: true, version: '2026.12.12', detail: 'C:/outils/yt-dlp.exe' },
    { ...make('ffmpeg', 'ffmpeg + ffprobe', 'Fusion vidéo/audio, extraction audio et métadonnées (optionnel).'), method: 'winget', optional: true, version: '7.1', detail: 'C:/outils/ffmpeg.exe · C:/outils/ffprobe.exe' },
  ];
  const items = Array.isArray(patch.items) ? patch.items : defaults;
  const missing = items.filter((item: any) => !item.installed).length;
  return {
    platform: 'win32',
    missing,
    installableMissing: items.filter((item: any) => item.installable).length,
    allInstalled: missing === 0,
    ...patch,
    items,
  };
}

export function sampleYtdlpStatus(patch: Record<string, any> = {}): any {
  return {
    installed: true, path: 'C:/outils/yt-dlp.exe', version: '2026.12.12',
    ffmpeg: { available: true, ffmpeg: 'C:/outils/ffmpeg.exe', ffprobe: 'C:/outils/ffprobe.exe', version: 'ffmpeg version 7.1' },
    degraded: false, mode: 'complet',
    qualities: [{ id: '1080p', label: '1080p (Full HD)', maxHeight: 1080 }, { id: '720p', label: '720p (HD)', maxHeight: 720 }, { id: '480p', label: '480p (SD)', maxHeight: 480 }, { id: '360p', label: '360p (léger)', maxHeight: 360 }],
    audioFormats: ['m4a', 'mp3'], maxDurationSeconds: 7200, maxFileBytes: 1073741824, maxThumbnailBytes: 2097152,
    maxPlaylistEntries: 50, maxPlaylistSelect: 5, outputFolder: 'Medias', hint: '',
    allowedRoot: 'C:/travail', destination: 'C:/travail/Medias', ...patch,
  };
}

export function sampleYtdlpInspect(url = 'https://exemple.test/video', patch: Record<string, any> = {}): any {
  return {
    ok: true, url, id: 'abc123', title: 'Vidéo de démonstration', uploader: 'Auteur test', channel: 'Auteur test', extractor: 'Generic',
    durationSeconds: 120, isLive: false, webpageUrl: url, thumbnail: 'https://exemple.test/thumb.jpg',
    formats: [{ formatId: '18', ext: 'mp4', height: 720, fps: 30, size: 10485760, vcodec: 'avc1', acodec: 'mp4a', note: '720p' }],
    subtitles: { manual: ['fr'], automatic: ['en'] }, estimatedBytes: 10485760, tooLong: false, maxDurationSeconds: 7200, maxFileBytes: 1073741824, ...patch,
  };
}

export function sampleYtdlpPlaylist(url = 'https://exemple.test/playlist', patch: Record<string, any> = {}): any {
  return {
    ok: true, url, title: 'Playlist test', uploader: 'Auteur test', count: 2, truncated: false, maxSelect: 5,
    entries: [
      { index: 1, id: 'a', title: 'Élément 1', uploader: 'Auteur', durationSeconds: 60, url: 'https://exemple.test/v/1' },
      { index: 2, id: 'b', title: 'Élément 2', uploader: 'Auteur', durationSeconds: 90, url: 'https://exemple.test/v/2' },
    ], ...patch,
  };
}

export function sampleYtdlpDownload(payload: Record<string, any> = {}): any {
  const audio = payload.kind === 'audio';
  const name = audio ? 'audio.m4a' : 'video.mp4';
  return {
    ok: true, kind: audio ? 'audio' : 'video', url: payload.url || 'https://exemple.test/video', title: 'Vidéo de démonstration', durationSeconds: 120,
    quality: audio ? '' : (payload.quality || '720p'), audioFormat: audio ? (payload.audioFormat || 'm4a') : '',
    name, relativePath: `Medias/${name}`, path: `C:/travail/Medias/${name}`, bytes: 2048,
    files: [{ name, relativePath: `Medias/${name}`, path: `C:/travail/Medias/${name}`, bytes: 2048 }],
  };
}

export function sampleYtdlpSubtitles(payload: Record<string, any> = {}): any {
  return {
    ok: true, url: payload.url || 'https://exemple.test/video', title: 'Vidéo de démonstration', uploader: 'Auteur test', durationSeconds: 120,
    language: payload.lang || 'fr', auto: payload.auto === true, typeLabel: payload.auto === true ? 'automatiques' : 'manuels',
    relativePath: 'Medias/video-sous-titres.md', path: 'C:/travail/Medias/video-sous-titres.md', name: 'video-sous-titres.md', bytes: 512,
    chars: 42, truncated: false, textPreview: 'Bonjour tout le monde',
    thumbnail: payload.includeThumbnail ? { name: 'video-miniature.jpg', relativePath: 'Medias/video-miniature.jpg', path: 'C:/travail/Medias/video-miniature.jpg', bytes: 1024, format: 'jpg' } : null,
    thumbnailWarning: '', brain: { written: true, title: 'Vidéo de démonstration', path: 'C:/cerveau/01_Sources/note.md' },
  };
}

export function sampleScultaStatus(patch: Record<string, any> = {}): any {
  return {
    enabled: true, installed: true, version: '0.9.0', bin: 'C:/outils/sculta.exe', printInstalled: true,
    printVersion: '0.4.0', printBin: 'C:/outils/sculta-print.exe', printEnabled: true, unit: 'mm',
    printer: 'Bambu A1', material: 'PLA', allowedRoot: 'C:/travail', toolsReady: true, printToolsReady: true,
    logs: [{ at: '2026-12-18T10:00:00.000Z', line: 'sculta ready' }], lastError: '', ...patch,
  };
}

export function sampleStudioResult(patch: Record<string, any> = {}): any {
  return {
    ok: true, unit: 'mm', elapsedMs: 120, parts: { cube: { watertight: true, volume: 1000, dimensions: [10, 10, 10], defects: [] } },
    diff: 'Aucun écart', warnings: [], text: 'Rendu prêt', previewDataUrl: 'data:image/png;base64,AAAA',
    blueprintDataUrl: 'data:image/png;base64,BBBB',
    modelDataUrl: 'data:model/gltf-binary;base64,Z2xURgIAAAAMAAAA', modelBytes: 12, modelSha256: 'a'.repeat(64),
    command: ['sculta', 'run', 'modele.sculta'], ...patch,
  };
}

export function samplePrintProfiles(patch: Record<string, any> = {}): any {
  return {
    ok: true, version: '0.4.0', printers: [{ id: 'bambu-a1', name: 'Bambu A1' }], materials: [{ id: 'pla', name: 'PLA' }],
    heatInserts: [{ id: 'm3', name: 'Insert M3' }], ...patch,
  };
}

export function installUiBridge(overrides: Record<string, AnyFn | any> = {}): UiBridge {
  const calls: UiBridge['calls'] = [];
  const handlers: UiBridge['handlers'] = {};
  const subscriptions: UiBridge['subscriptions'] = {};
  const groups: Record<string, any> = {};

  function methodFn(group: string, method: string) {
    const key = `${group}.${method}`;
    if (SUBSCRIPTIONS[key]) {
      if (!handlers[key]) {
        handlers[key] = vi.fn((...args: any[]) => {
          calls.push({ group, method, args });
          const cb = args[0];
          if (typeof cb === 'function') {
            const event = SUBSCRIPTIONS[key];
            subscriptions[event] = [...(subscriptions[event] || []), cb];
          }
          return () => {};
        });
      }
      return handlers[key];
    }
    if (!handlers[key]) {
      handlers[key] = vi.fn(async (...args: any[]) => {
        calls.push({ group, method, args });
        try {
          const override = overrides[key];
          const value = typeof override === 'function' ? await override(...args) : override !== undefined ? override : defaultData(group, method, args);
          return { ok: true, data: value };
        } catch (err: any) {
          return { ok: false, error: { code: err?.code || 'TEST', message: err?.message || String(err) } };
        }
      });
    }
    return handlers[key];
  }

  const bridge = new Proxy(groups, {
    get(target, groupName: string) {
      if (!target[groupName]) {
        target[groupName] = new Proxy({}, {
          get(_g, methodName: string) {
            if (methodName === 'then') return undefined;
            return (...args: any[]) => (methodFn(groupName, methodName) as any)(...args);
          },
        });
      }
      return target[groupName];
    },
  });

  const control: UiBridge = {
    calls,
    handlers,
    subscriptions,
    emit(event, payload) {
      for (const cb of subscriptions[event] || []) cb(payload);
    },
    install() {
      (window as any).nexus = bridge;
    },
  };
  return control;
}

export function bridgeMediaQuery() {
  return {
    matches: false,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  };
}
