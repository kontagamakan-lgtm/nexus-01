import type {
  AgentRunResult,
  AgentRunSummary,
  AppInfo,
  AuditEvent,
  AutonomyStatus,
  BackupFile,
  BudgetSummary,
  ChatMessage,
  DocResult,
  DocStats,
  EventRow,
  EvolutionProposal,
  EvolutionStatus,
  FullBackup,
  GenerationRow,
  MemoryStatus,
  MetricRecord,
  MetricsPayload,
  ModelResult,
  ModelRow,
  NotificationItem,
  OcrStatus,
  ProjectNote,
  Proposal,
  RouteStatus,
  RunResult,
  ScheduleTask,
  SettingsView,
  StatsPayload,
  StorageStatus,
  TaskRow,
  TraceDetail,
  TraceSummary,
  VaultEntry,
  VaultStatus,
} from '../../src/lib/types';

const DATE = '2026-12-16T10:00:00.000Z';

export function settingsView(overrides: Partial<SettingsView> = {}): SettingsView {
  return {
    baseUrl: 'https://api.example.test/v1',
    hasKey: true,
    keyHint: 'sk-…1234',
    judgeModel: 'gpt-4o-mini',
    autoJudge: true,
    maxParallel: 3,
    timeoutMs: 30000,
    dailyCallLimit: 100,
    dailyTokenLimit: 200000,
    expertMode: false,
    obsidianEnabled: false,
    obsidianVault: '',
    brainLimitMb: 500,
    allowedRoot: 'C:/travail',
    webEnabled: false,
    browserEnabled: false,
    browserAllowedDomains: '',
    shellEnabled: false,
    agentModel: 'gpt-4o-mini',
    agentMaxSteps: 8,
    contextBudgetTokens: 6000,
    weeklyBudgetUsd: 5,
    monthlyBudgetUsd: 20,
    priceInputPerM: 0.5,
    priceOutputPerM: 1.5,
    evolutionEnabled: false,
    evolutionMaxCyclesPerDay: 3,
    notifyDesktop: true,
    autonomyMode: false,
    autonomyAllowDangerous: false,
    autonomyMaxCyclesPerDay: 5,
    providers: [
      {
        id: 'main',
        name: 'Principal',
        baseUrl: 'https://api.example.test/v1',
        model: 'gpt-4o-mini',
        enabled: true,
        hasKey: true,
        keyHint: 'sk-…1234',
      },
    ],
    usage: { date: '2026-12-16', calls: 2, tokens: 1200 },
    onboardingDone: true,
    ...overrides,
  };
}

export function storageStatus(overrides: Partial<StorageStatus> = {}): StorageStatus {
  return {
    locked: false,
    reason: '',
    file: 'C:/donnees/nexus-01-data.json',
    writeError: null,
    ...overrides,
  };
}

export function modelRow(overrides: Partial<ModelRow> = {}): ModelRow {
  return {
    id: 'model-1',
    name: 'Modèle principal',
    provider: 'openai',
    api_model: 'gpt-4o-mini',
    specialty: 'general',
    status: 'active',
    weight: 1,
    temperature: 0.7,
    tasks_completed: 5,
    successes: 4,
    avg_score: 88,
    color: '#22d3ee',
    created_at: DATE,
    ...overrides,
  };
}

export function statsPayload(overrides: Partial<StatsPayload> = {}): StatsPayload {
  const settings = settingsView();
  return {
    state: {
      name: 'NEXUS-01',
      generation: 3,
      fitness: 82.5,
      tasks_processed: 7,
      genome: {
        mutation_rate: 0.1,
        crossover_rate: 0.5,
        selection: 'tournament',
        exploration: 0.2,
      },
      updated_at: DATE,
    },
    models: [modelRow()],
    generations: [],
    events: [],
    taskCount: 7,
    chatCount: 2,
    usage: settings.usage,
    settings,
    storage: storageStatus(),
    ...overrides,
  };
}

export function budgetSummary(overrides: Partial<BudgetSummary> = {}): BudgetSummary {
  return {
    ok: true,
    error: '',
    weekKey: '2026-W51',
    monthKey: '2026-12',
    weekUsd: 1.2345,
    monthUsd: 5.6789,
    weeklyLimitUsd: 10,
    monthlyLimitUsd: 50,
    weekRemainingUsd: 8.7655,
    monthRemainingUsd: 44.3211,
    percentWeek: 12.3,
    percentMonth: 11.4,
    recent: [],
    ...overrides,
  };
}

export function routeStatus(overrides: Partial<RouteStatus> = {}): RouteStatus {
  return {
    configured: true,
    count: 1,
    routes: [
      {
        id: 'main',
        label: 'Principal',
        provider: 'openai',
        baseUrl: 'https://api.example.test/v1',
        model: 'gpt-4o-mini',
        primary: true,
        hasKey: true,
        keyHint: 'sk-…1234',
      },
    ],
    ...overrides,
  };
}

export function backupFile(overrides: Partial<BackupFile> = {}): BackupFile {
  return {
    file: 'nexus-01-data.json.sauvegarde-20261216',
    name: 'sauvegarde-20261216',
    size: 2048,
    createdAt: DATE,
    ...overrides,
  };
}

export function fullBackup(overrides: Partial<FullBackup> = {}): FullBackup {
  return {
    name: 'complete-20261216',
    createdAt: DATE,
    files: 12,
    bytes: 1572864,
    brainIncluded: true,
    warnings: [],
    ...overrides,
  };
}

export function docStats(overrides: Partial<DocStats> = {}): DocStats {
  return {
    available: true,
    engine: 'sqlite-fts5',
    root: 'C:/travail',
    files: 2,
    chunks: 12,
    updatedAt: DATE,
    ...overrides,
  };
}

export function ocrStatus(overrides: Partial<OcrStatus> = {}): OcrStatus {
  return {
    available: true,
    command: 'C:/Tesseract/tesseract.exe',
    languages: ['fra', 'eng'],
    hint: '',
    ...overrides,
  };
}

export function docResult(overrides: Partial<DocResult> = {}): DocResult {
  return {
    path: 'note.txt',
    title: 'Note de travail',
    chunk: 0,
    score: 0.92,
    snippet: 'La planète Saturne est gazeuse.',
    ...overrides,
  };
}

export function projectNote(overrides: Partial<ProjectNote> = {}): ProjectNote {
  return {
    id: 'note-1',
    text: 'Les rapports restent dans le dossier Rapports.',
    scope: 'général',
    confidence: 0.7,
    sourcePath: 'C:/travail/regles.md',
    expiresAt: '',
    status: 'active',
    createdAt: DATE,
    updatedAt: DATE,
    ...overrides,
  };
}

export function scheduleTask(overrides: Partial<ScheduleTask> = {}): ScheduleTask {
  return {
    id: 'task-1',
    title: 'Veille du matin',
    prompt: 'Résume les nouveaux fichiers du dossier autorisé.',
    type: 'daily',
    time: '09:00',
    days: [1, 3, 5],
    intervalMinutes: 60,
    at: '',
    autonomous: true,
    model: 'gpt-4o-mini',
    enabled: true,
    nextRunAt: '2026-12-17T09:00:00.000Z',
    lastRunAt: '',
    lastStatus: '',
    lastResult: '',
    ...overrides,
  };
}

export function proposal(overrides: Partial<Proposal> = {}): Proposal {
  return {
    id: 'prop-1',
    title: 'Créer une note de synthèse',
    description: 'Résumé des documents du dossier.',
    action: { type: 'note', title: 'Synthèse', body: 'Contenu de la note' },
    status: 'pending',
    runId: 'run-1',
    createdAt: DATE,
    decidedAt: '',
    result: '',
    error: '',
    ...overrides,
  };
}

export function evolutionProposal(overrides: Partial<EvolutionProposal> = {}): EvolutionProposal {
  return {
    id: 'evo-1',
    kind: 'setting',
    title: 'Réduire le nombre d’étapes',
    reason: 'Les tâches terminent plus tôt.',
    risk: 'low',
    action: { type: 'set_setting', key: 'agentMaxSteps', value: 6 },
    status: 'proposed',
    createdAt: DATE,
    ...overrides,
  };
}

export function evolutionStatus(overrides: Partial<EvolutionStatus> = {}): EvolutionStatus {
  return {
    enabled: true,
    proposals: [evolutionProposal()],
    applied: [],
    cyclesToday: 1,
    maxPerDay: 3,
    stats: null,
    ...overrides,
  };
}

export function traceSummary(overrides: Partial<TraceSummary> = {}): TraceSummary {
  return {
    id: 'run-1',
    task: 'Analyser les fichiers du dossier',
    kind: 'agent',
    model: 'gpt-4o-mini',
    status: 'done',
    interrupted: false,
    startedAt: DATE,
    finishedAt: DATE,
    toolCalls: 2,
    result: 'Résumé terminé',
    size: 1024,
    ...overrides,
  };
}

export function traceDetail(overrides: Partial<TraceDetail> = {}): TraceDetail {
  return {
    id: 'run-1',
    task: 'Analyser les fichiers du dossier',
    kind: 'agent',
    model: 'gpt-4o-mini',
    startedAt: DATE,
    finishedAt: DATE,
    status: 'done',
    result: 'Résumé terminé',
    events: [
      { seq: 1, ts: DATE, type: 'assistant_message', content: 'Je vais lire le fichier.' },
      { seq: 2, ts: DATE, type: 'tool_call', tool: 'read_file', arguments: { path: 'note.txt' } },
      { seq: 3, ts: DATE, type: 'tool_result', tool: 'read_file', ok: true, summary: 'Contenu lu' },
      { seq: 4, ts: DATE, type: 'error', message: 'Erreur temporaire' },
      { seq: 5, ts: DATE, type: 'status', status: 'done' },
    ],
    toolCalls: [],
    interrupted: false,
    ...overrides,
  };
}

export function metricRecord(overrides: Partial<MetricRecord> = {}): MetricRecord {
  return {
    id: 'metric-1',
    kind: 'agent',
    ok: true,
    status: 'done',
    model: 'gpt-4o-mini',
    duration_ms: 1500,
    tokens: 1200,
    calls: 3,
    tool_calls: 2,
    context_folds: 1,
    created_at: DATE,
    ...overrides,
  };
}

export function metricsPayload(overrides: Partial<MetricsPayload> = {}): MetricsPayload {
  return {
    records: [metricRecord()],
    summary: {
      total: 1,
      failed: 0,
      failureRate: 0,
      tokens: 1200,
      calls: 3,
      tool_calls: 2,
      avg_duration_ms: 1500,
      models: ['gpt-4o-mini'],
    },
    anomalies: [],
    ...overrides,
  };
}

export function auditEvent(overrides: Partial<AuditEvent> = {}): AuditEvent {
  return {
    ts: DATE,
    type: 'tool_call',
    tool: 'read_file',
    reason: 'lecture autorisée',
    ...overrides,
  };
}

export function notificationItem(overrides: Partial<NotificationItem> = {}): NotificationItem {
  return {
    id: 'notif-1',
    title: 'Tâche terminée',
    body: 'La tâche planifiée est terminée.',
    level: 'info',
    source: 'scheduler',
    createdAt: DATE,
    desktop: false,
    ...overrides,
  };
}

export function vaultStatus(overrides: Partial<VaultStatus> = {}): VaultStatus {
  return {
    exists: true,
    unlocked: false,
    lockedUntil: '',
    entries: 0,
    file: 'C:/donnees/vault.enc',
    ...overrides,
  };
}

export function vaultEntry(overrides: Partial<VaultEntry> = {}): VaultEntry {
  return {
    id: 'entry-1',
    service: 'Banque',
    username: 'client',
    url: 'https://banque.example',
    hasPassword: true,
    password: 'secret-123',
    totpEnabled: true,
    notes: 'Compte perso',
    createdAt: DATE,
    updatedAt: DATE,
    ...overrides,
  };
}

export function agentRunSummary(overrides: Partial<AgentRunSummary> = {}): AgentRunSummary {
  return {
    runId: 'run-1',
    prompt: 'Lis les fichiers du dossier',
    status: 'done',
    statusLabel: 'Terminé',
    stopReason: '',
    steps: 3,
    model: 'gpt-4o-mini',
    kind: 'agent',
    autonomy: false,
    resumable: true,
    reply: 'Voici le résumé.',
    error: '',
    tokens: 800,
    costUsd: 0.0123,
    startedAt: DATE,
    updatedAt: DATE,
    ...overrides,
  };
}

export function agentRunResult(overrides: Partial<AgentRunResult> = {}): AgentRunResult {
  return {
    runId: 'run-new',
    status: 'done',
    reply: 'Mission accomplie',
    stopReason: '',
    steps: 2,
    toolCalls: 1,
    toolErrors: {},
    tokens: 500,
    costUsd: 0.0042,
    model: 'gpt-4o-mini',
    route: 'Principal',
    error: '',
    ...overrides,
  };
}

export function autonomyStatus(overrides: Partial<AutonomyStatus> = {}): AutonomyStatus {
  return {
    enabled: true,
    allowDangerous: false,
    maxPerDay: 5,
    cyclesToday: 2,
    current: null,
    history: [],
    ...overrides,
  };
}

export function appInfo(overrides: Partial<AppInfo> = {}): AppInfo {
  return {
    version: '1.0.0',
    platform: 'win32',
    electron: '33.0.0',
    chrome: '130.0.0',
    node: '20.18.0',
    dataFile: 'C:/donnees/nexus-01-data.json',
    logFile: 'C:/donnees/nexus-01.log',
    ...overrides,
  };
}

export function memoryStatus(overrides: Partial<MemoryStatus> = {}): MemoryStatus {
  return {
    installed: false,
    enabled: false,
    vault: 'C:/cerveau',
    notes: 3,
    defaultVault: 'C:/Utilisateurs/test/Documents/OmniAgent_Brain',
    usedBytes: 2048,
    limitMb: 500,
    limitBytes: 524288000,
    full: false,
    ...overrides,
  };
}

export function modelResult(overrides: Partial<ModelResult> = {}): ModelResult {
  return {
    model_id: 'model-1',
    name: 'Modèle principal',
    provider: 'OpenAI',
    color: '#22d3ee',
    score: 0.9,
    latency_ms: 850,
    tokens: 120,
    output: 'Réponse du modèle principal.',
    error: null,
    judge_model: 'gpt-4o-mini',
    score_source: 'juge',
    chosen: true,
    failed: false,
    ...overrides,
  };
}

export function taskRow(overrides: Partial<TaskRow> = {}): TaskRow {
  return {
    id: 'task-1',
    prompt: 'Explique la photosynthèse',
    category: 'general',
    status: 'done',
    best_model: 'Modèle principal',
    consensus_response: 'La photosynthèse transforme la lumière en énergie.',
    scores: [modelResult()],
    duration_ms: 1500,
    generation: 3,
    judge_model: 'gpt-4o-mini',
    score_source: 'juge',
    error_count: 0,
    failures: [],
    created_at: DATE,
    ...overrides,
  };
}

export function runResult(overrides: Partial<RunResult> = {}): RunResult {
  return {
    task: taskRow(),
    results: [modelResult()],
    category: 'general',
    ranking_note: '',
    stopped: false,
    ...overrides,
  };
}

export function chatMessage(overrides: Partial<ChatMessage> = {}): ChatMessage {
  return {
    id: 'msg-1',
    conversation_id: 'conv-1',
    role: 'agent',
    content: 'Bonjour, comment puis-je aider ?',
    author: 'NEXUS-01',
    scores: [modelResult()],
    judge_model: 'gpt-4o-mini',
    score_source: 'juge',
    created_at: DATE,
    ...overrides,
  };
}

export function generationRow(overrides: Partial<GenerationRow> = {}): GenerationRow {
  return {
    id: 'gen-1',
    generation: 3,
    fitness: 82.5,
    mutations: [{ type: 'mutation', model: 'model-1', detail: 'Poids ajusté.', impact: 0.2 }],
    population: 4,
    created_at: DATE,
    ...overrides,
  };
}

export function eventRow(overrides: Partial<EventRow> = {}): EventRow {
  return {
    id: 'evt-1',
    type: 'mutation',
    description: 'Poids ajusté pour Modèle principal.',
    impact: 0.2,
    generation: 3,
    model: 'model-1',
    created_at: DATE,
    ...overrides,
  };
}
