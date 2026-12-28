import type { ExternalToolInstallResult, ExternalToolsStatus } from './types-tools';
import type { AffineDoc, AffineDocInput, AffineDocsList } from './types-affine';
import type { TelegramBridge } from './ipc-telegram';
import type { ChatBridge } from './ipc-chat';
import type { YtdlpBridge } from './ipc-ytdlp';
import type { HumanizerBridge } from './ipc-humanizer';
import type { FreefallBridge } from './ipc-freefall';
import type { UnslopBridge } from './ipc-unslop';
import type { SuperpowersBridge } from './ipc-superpowers';
import type { PaperclipBridge } from './ipc-paperclip';
import type { OpenseoBridge } from './ipc-openseo';
import type { GoalsRolesBridge } from './ipc-goals-roles';
import type { ArtexBridge } from './ipc-artex';
import type { UmamiBridge } from './ipc-umami';
import type { MailflareBridge } from './ipc-mailflare';
import type { AutohedgeBridge } from './ipc-autohedge';
import type { VibeTradingBridge } from './ipc-vibe-trading';
import type { OpenLlmVtuberBridge } from './ipc-open-llm-vtuber';
import type { RagAnythingBridge } from './ipc-rag-anything';
import type { MemoryBankBridge } from './ipc-memory-bank';
import type {
  AgentEvent,
  AgentRunResult,
  AgentRunSummary,
  AppInfo,
  AutoBackupStatus,
  BrowserJournalResult,
  HealthStatus,
  HealthTestResult,
  UpdateStatus,
  TaskPlan,
  ApprovalRequest,
  AuditEvent,
  AutonomyStatus,
  BackupFile,
  BudgetSummary,
  CommandDetail,
  CommandSummary,
  CheckpointEntry,
  CrossReviewResult,
  DesignPassport,
  DesignPassportList,
  DesignVisualScenarioResult,
  StickmanScenarioResult,
  EccCatalog,
  EccImportResult,
  InfisicalNameList,
  InfisicalSaveInput,
  InfisicalStatus,
  InfisicalSyncResult,
  EvalReport,
  EvalStatus,
  InstinctObserveResult,
  InstinctScanResult,
  InstinctStatus,
  LibraryInstallResult,
  LibraryPackInfo,
  ModelTrioResult,
  ModelFreeResult,
  ModelKeyPoolSummary,
  ProviderCatalog,
  ModelSyncResult,
  ModelSyncStatus,
  SkillReviewLlmResult,
  SkillReviewReport,
  ConnectionTest,
  DocResult,
  DocStats,
  EventRow,
  EvolutionStatus,
  ExportResult,
  FullBackup,
  HexAnnotationImportResult,
  HexAnnotationPreview,
  HexDiagnostic,
  HexDictationResult,
  HexHistoryImportResult,
  HexHistoryPreview,
  HexImportResult,
  HexMeetingList,
  HexSaveTranscriptResult,
  HexStatus,
  HexSubtitleResult,
  HexTranscribeResult,
  HexVocabularyResult,
  HookRow,
  InstructionsStatus,
  MagnitudeAction,
  MagnitudeDiagnostic,
  MagnitudeLogLine,
  MagnitudeParallel,
  MagnitudeRecommendation,
  MagnitudeMemorySetPayload,
  MagnitudeStatus,
  ScultaDiagnostic,
  ScultaExportResult,
  ScultaPrintCheckResult,
  ScultaPrintExportResult,
  ScultaPrintOrientResult,
  ScultaPrintProfiles,
  ScultaRememberResult,
  ScultaStatus,
  ScultaStudioResult,
  ScultaTestResult,
  ScultaTxResult,
  ScultaLibraryEntry,
  MemoryPickResult,
  MemoryStatus,
  MemoryWriteError,
  MetricsPayload,
  ModelRow,
  NamedConnection,
  NotificationItem,
  OcrStatus,
  ProjectNote,
  Proposal,
  RestoreBackupResult,
  RouteStatus,
  RunResult,
  ScheduleTask,
  SettingsPatch,
  SettingsView,
  SetupModelPreset,
  SkillDetail,
  SnapshotPreview,
  SnapshotSummary,
  SkillSummary,
  SnowShotCaptureResult,
  SnowShotOcrResult,
  StatsPayload,
  StorageStatus,
  StreamDelta,
  TaskRow,
  TraceDetail,
  TraceSummary,
  VaultEntry,
  VaultStatus,
} from './types';

export type Envelope<T> = { ok: true; data: T } | { ok: false; error: { code: string; message: string } };

export interface NexusBridge {
  tools: {
    status: () => Promise<Envelope<ExternalToolsStatus>>;
    install: (id: string) => Promise<Envelope<ExternalToolInstallResult>>;
    update: (id: string, confirm?: boolean) => Promise<Envelope<ExternalToolInstallResult>>;
  };
  app: {
    info: () => Promise<Envelope<AppInfo>>;
    openLog: () => Promise<Envelope<boolean>>;
    exportData: () => Promise<Envelope<ExportResult>>;
    wipeData: (options?: { removeBackups?: boolean }) => Promise<Envelope<{ ok: boolean }>>;
    importData: () => Promise<Envelope<{ canceled?: boolean; file?: string; models?: number; tasks?: number; skipped?: number }>>;
    listBackups: () => Promise<Envelope<BackupFile[]>>;
    restoreBackup: (file: string) => Promise<Envelope<RestoreBackupResult>>;
    logError: (message: string, stack?: string) => Promise<Envelope<boolean>>;
  };
  storage: {
    status: () => Promise<Envelope<StorageStatus>>;
    retry: () => Promise<Envelope<StorageStatus>>;
    onStatus: (callback: (status: StorageStatus) => void) => () => void;
  };
  stats: { get: () => Promise<Envelope<StatsPayload>> };
  settings: {
    get: () => Promise<Envelope<SettingsView>>;
    save: (patch: SettingsPatch) => Promise<Envelope<SettingsView>>;
    clearKey: () => Promise<Envelope<SettingsView>>;
    test: (payload: { baseUrl?: string; apiKey?: string; allowNoKey?: boolean }) => Promise<Envelope<ConnectionTest>>;
    completeSetup: (payload: { settings: SettingsPatch; models: SetupModelPreset[] }) => Promise<Envelope<{ settings: SettingsView; models: ModelRow[] }>>;
  };
  providers: {
    catalog: () => Promise<Envelope<ProviderCatalog>>;
  };
  models: {
    list: () => Promise<Envelope<ModelRow[]>>;
    create: (input: Partial<ModelRow>) => Promise<Envelope<ModelRow>>;
    update: (id: string, patch: Partial<ModelRow>) => Promise<Envelope<ModelRow>>;
    remove: (id: string) => Promise<Envelope<{ ok: boolean }>>;
    addTrio: () => Promise<Envelope<ModelTrioResult>>;
    addFree: () => Promise<Envelope<ModelFreeResult>>;
    syncAll: () => Promise<Envelope<ModelSyncResult>>;
    syncStatus: () => Promise<Envelope<ModelSyncStatus | null>>;
    onSynced: (callback: (status: ModelSyncStatus) => void) => () => void;
  };
  keyPools: {
    list: () => Promise<Envelope<ModelKeyPoolSummary[]>>;
    get: (model: string) => Promise<Envelope<ModelKeyPoolSummary>>;
    add: (model: string, keys: string | string[]) => Promise<Envelope<ModelKeyPoolSummary>>;
    importCurrent: (model: string) => Promise<Envelope<ModelKeyPoolSummary>>;
    next: (model: string) => Promise<Envelope<ModelKeyPoolSummary>>;
    reset: (model: string, id?: string) => Promise<Envelope<ModelKeyPoolSummary>>;
    removeKey: (model: string, id: string) => Promise<Envelope<ModelKeyPoolSummary>>;
    clear: (model: string) => Promise<Envelope<ModelKeyPoolSummary>>;
  };
  tasks: {
    list: () => Promise<Envelope<TaskRow[]>>;
    run: (prompt: string, runId: string, options?: { comparison3d?: boolean }) => Promise<Envelope<RunResult>>;
  };
  run: { cancel: (runId: string) => Promise<Envelope<{ ok: boolean }>> };
  chat: ChatBridge;
  memory: {
    status: () => Promise<Envelope<MemoryStatus>>;
    install: () => Promise<Envelope<{ ok: boolean; installed: boolean; error?: string }>>;
    pickFolder: () => Promise<Envelope<MemoryPickResult>>;
    choose: () => Promise<Envelope<{ canceled: boolean }>>;
    enable: (vault?: string) => Promise<Envelope<MemoryStatus>>;
    setLimit: (limitMb: number) => Promise<Envelope<MemoryStatus>>;
    disable: () => Promise<Envelope<MemoryStatus>>;
    open: () => Promise<Envelope<{ ok: boolean; vault: string }>>;
    onWriteError: (callback: (error: MemoryWriteError) => void) => () => void;
  };
  telegram: TelegramBridge; memoryBank: MemoryBankBridge;
  stream: { onDelta: (callback: (delta: StreamDelta) => void) => () => void };
  evolve: {
    run: () => Promise<Envelope<{ generation: number; fitness: number; events: EventRow[]; genome: Record<string, unknown> }>>;
  };
  agent: {
    plan: (payload: { prompt?: string; goal?: string; modelId?: string; profileId?: string; taskProfile?: string; kind?: string; autonomy?: boolean; maxCycles?: number; dryRun?: boolean }) => Promise<Envelope<TaskPlan>>;
    run: (payload: { prompt: string; modelId?: string; profileId?: string; taskProfile?: string; dryRun?: boolean }) => Promise<Envelope<AgentRunResult>>;
    pause: (runId: string) => Promise<Envelope<{ ok: boolean; status?: string }>>;
    resume: (runId: string) => Promise<Envelope<AgentRunResult | { ok: boolean; active?: boolean; status: string }>>;
    cancel: (runId: string) => Promise<Envelope<{ ok: boolean; status?: string }>>;
    listRuns: () => Promise<Envelope<AgentRunSummary[]>>;
    getRun: (runId: string) => Promise<Envelope<Record<string, unknown> | null>>;
    pickFolder: () => Promise<Envelope<{ canceled: boolean; path?: string }>>;
    onEvent: (callback: (event: AgentEvent) => void) => () => void;
  };
  approval: {
    onRequest: (callback: (request: ApprovalRequest) => void) => () => void;
    respond: (id: string, approved: boolean, reason?: string) => Promise<Envelope<{ settled: boolean; id: string }>>;
    pending: () => Promise<Envelope<ApprovalRequest[]>>;
  };
  autonomy: {
    status: () => Promise<Envelope<AutonomyStatus>>;
    run: (payload: { goal: string; maxCycles?: number; modelId?: string; dryRun?: boolean }) => Promise<Envelope<AgentRunResult>>;
    resume: () => Promise<Envelope<AgentRunResult>>;
    pause: () => Promise<Envelope<{ ok: boolean; status?: string }>>;
    cancel: () => Promise<Envelope<{ ok: boolean; status?: string }>>;
  };
  schedules: {
    list: () => Promise<Envelope<ScheduleTask[]>>;
    create: (input: Partial<ScheduleTask>) => Promise<Envelope<ScheduleTask>>;
    update: (id: string, patch: Partial<ScheduleTask>) => Promise<Envelope<ScheduleTask>>;
    remove: (id: string) => Promise<Envelope<{ ok: boolean }>>;
    toggle: (id: string, enabled: boolean) => Promise<Envelope<ScheduleTask>>;
  };
  projectMemory: {
    list: () => Promise<Envelope<ProjectNote[]>>;
    add: (input: Partial<ProjectNote>) => Promise<Envelope<ProjectNote>>;
    update: (id: string, patch: Partial<ProjectNote>) => Promise<Envelope<ProjectNote>>;
    remove: (id: string) => Promise<Envelope<{ ok: boolean }>>;
  };
  vault: {
    status: () => Promise<Envelope<VaultStatus>>;
    create: (password: string) => Promise<Envelope<VaultStatus>>;
    unlock: (password: string) => Promise<Envelope<VaultStatus>>;
    lock: () => Promise<Envelope<VaultStatus>>;
    list: () => Promise<Envelope<VaultEntry[]>>;
    add: (input: Record<string, unknown>) => Promise<Envelope<VaultEntry>>;
    update: (id: string, patch: Record<string, unknown>) => Promise<Envelope<VaultEntry>>;
    remove: (id: string) => Promise<Envelope<{ ok: boolean }>>;
    reveal: (id: string) => Promise<Envelope<VaultEntry>>;
    totp: (id: string) => Promise<Envelope<{ code: string; expiresIn: number; period: number }>>;
    generate: (length: number) => Promise<Envelope<{ password: string }>>;
    backup: () => Promise<Envelope<{ ok: boolean; file: string }>>;
    audit: () => Promise<Envelope<{ ts: string; action: string; details: Record<string, unknown> }[]>>;
  };
  library: {
    list: () => Promise<Envelope<LibraryPackInfo>>;
    install: () => Promise<Envelope<LibraryInstallResult>>;
  };
  documents: {
    stats: () => Promise<Envelope<DocStats>>;
    build: (path: string) => Promise<Envelope<{ root: string; files: number; chunks: number; skipped: number; updatedAt: string }>>;
    search: (query: string, limit?: number) => Promise<Envelope<DocResult[]>>;
    ocrStatus: () => Promise<Envelope<OcrStatus>>;
    ocr: (path: string) => Promise<Envelope<{ text: string; chars: number; truncated: boolean }>>;
    snowShotCapture: (target: 'current_monitor' | 'focused_window') => Promise<Envelope<SnowShotCaptureResult>>;
    snowShotOcr: (path: string, kind?: string) => Promise<Envelope<SnowShotOcrResult>>;
  };
  affineDocs: { list: () => Promise<Envelope<AffineDocsList>>; get: (id: string) => Promise<Envelope<AffineDoc>>; save: (input: AffineDocInput) => Promise<Envelope<AffineDoc>>; remove: (id: string) => Promise<Envelope<{ ok: boolean; id: string }>> };
  hex: {
    status: () => Promise<Envelope<HexStatus>>;
    diagnostic: () => Promise<Envelope<HexDiagnostic>>;
    listMeetings: () => Promise<Envelope<HexMeetingList>>;
    importMeeting: (id: string) => Promise<Envelope<HexImportResult>>;
    exportSubtitles: (id: string, format: 'srt' | 'vtt') => Promise<Envelope<HexSubtitleResult>>;
    transcribe: (path: string) => Promise<Envelope<HexTranscribeResult>>;
    saveTranscript: (name: string, text: string, kind: 'transcription' | 'dictee') => Promise<Envelope<HexSaveTranscriptResult>>;
    dictationStart: () => Promise<Envelope<{ started: boolean; ok: boolean }>>;
    dictationStop: () => Promise<Envelope<HexDictationResult>>;
    exportVocabulary: (glossary?: string) => Promise<Envelope<HexVocabularyResult>>;
    historyPreview: (filters: { since?: string; until?: string; app?: string; limit?: number }) => Promise<Envelope<HexHistoryPreview>>;
    historyImport: (payload: { since?: string; until?: string; app?: string; ids: string[] }) => Promise<Envelope<HexHistoryImportResult>>;
    annotationInspect: (path: string) => Promise<Envelope<HexAnnotationPreview>>;
    annotationImport: (path: string) => Promise<Envelope<HexAnnotationImportResult>>;
  };
  connections: {
    list: () => Promise<Envelope<NamedConnection[]>>;
    create: (input: { name: string; providerId?: string; model?: string; maxSteps?: number; temperature?: number; enabled?: boolean }) => Promise<Envelope<NamedConnection>>;
    update: (id: string, patch: Partial<Pick<NamedConnection, 'name' | 'providerId' | 'model' | 'maxSteps' | 'temperature' | 'enabled'>>) => Promise<Envelope<NamedConnection>>;
    remove: (id: string) => Promise<Envelope<{ ok: boolean }>>;
  };
  hooks: {
    list: () => Promise<Envelope<HookRow[]>>;
    create: (input: { name: string; event: HookRow['event']; command: string; args?: string[]; timeoutMs?: number; enabled?: boolean }) => Promise<Envelope<HookRow>>;
    update: (id: string, patch: Partial<Pick<HookRow, 'name' | 'event' | 'command' | 'args' | 'timeoutMs' | 'enabled'>>) => Promise<Envelope<HookRow>>;
    remove: (id: string) => Promise<Envelope<{ ok: boolean }>>;
    toggle: (id: string, enabled: boolean) => Promise<Envelope<HookRow>>;
  };
  instructions: {
    status: () => Promise<Envelope<InstructionsStatus>>;
    trust: (root?: string) => Promise<Envelope<InstructionsStatus>>;
    untrust: (root?: string) => Promise<Envelope<InstructionsStatus>>;
  };
  snapshots: {
    list: () => Promise<Envelope<SnapshotSummary[]>>;
    preview: (id: string) => Promise<Envelope<SnapshotPreview>>;
    restore: (id: string) => Promise<Envelope<{ ok: boolean; id: string; restored: number; deleted: number; complete: boolean }>>;
  };
  commands: {
    list: () => Promise<Envelope<CommandSummary[]>>;
    get: (id: string) => Promise<Envelope<CommandDetail>>;
    create: (input: { name: string; description: string; template: string }) => Promise<Envelope<CommandDetail>>;
    update: (id: string, patch: { name?: string; description?: string; template?: string }) => Promise<Envelope<CommandDetail>>;
    archive: (id: string) => Promise<Envelope<CommandDetail>>;
    restore: (id: string) => Promise<Envelope<CommandDetail>>;
    restoreVersion: (id: string, version: number) => Promise<Envelope<CommandDetail>>;
    remove: (id: string) => Promise<Envelope<{ ok: boolean }>>;
    importFile: () => Promise<Envelope<{ canceled: boolean; command?: CommandDetail }>>;
  };
  skills: {
    list: () => Promise<Envelope<SkillSummary[]>>;
    get: (id: string, version?: number) => Promise<Envelope<SkillDetail>>;
    create: (input: { title: string; name?: string; description: string; body: string }) => Promise<Envelope<SkillDetail>>;
    update: (id: string, patch: { title?: string; name?: string; description?: string; body?: string }) => Promise<Envelope<SkillDetail>>;
    archive: (id: string) => Promise<Envelope<SkillDetail>>;
    restore: (id: string) => Promise<Envelope<SkillDetail>>;
    restoreVersion: (id: string, version: number) => Promise<Envelope<SkillDetail>>;
    importFile: () => Promise<Envelope<{ canceled: boolean; skill?: SkillDetail }>>;
  };
  proposals: {
    list: () => Promise<Envelope<Proposal[]>>;
    create: (input: Record<string, unknown>) => Promise<Envelope<Proposal>>;
    approve: (id: string) => Promise<Envelope<Proposal>>;
    reject: (id: string, reason?: string) => Promise<Envelope<Proposal>>;
  };
  backups: {
    list: () => Promise<Envelope<FullBackup[]>>;
    status: () => Promise<Envelope<AutoBackupStatus>>;
    create: () => Promise<Envelope<{ ok: boolean; name: string; files: number; bytes: number; brainIncluded: boolean; warnings: string[] }>>;
    drill: (name: string) => Promise<Envelope<{ ok: boolean; name: string; checked: number; problems: string[] }>>;
    restore: (name: string) => Promise<Envelope<{ ok: boolean; name: string; restored: number; brainRestored: boolean }>>;
    runAuto: () => Promise<Envelope<{ ok: boolean; name?: string; error?: string; busy?: boolean; removed?: string[] }>>;
  };
  health: {
    status: () => Promise<Envelope<HealthStatus>>;
    test: (kind?: 'all' | 'write' | 'web' | 'browser') => Promise<Envelope<HealthTestResult>>;
    exportDiagnostic: () => Promise<Envelope<{ canceled: boolean; path?: string; bytes: number }>>;
  };
  updater: {
    status: () => Promise<Envelope<UpdateStatus>>;
    check: () => Promise<Envelope<UpdateStatus>>;
    download: () => Promise<Envelope<UpdateStatus>>;
    install: () => Promise<Envelope<UpdateStatus>>;
    onState: (callback: (status: UpdateStatus) => void) => () => void;
  };
  browser: {
    journal: () => Promise<Envelope<BrowserJournalResult>>;
    clearJournal: () => Promise<Envelope<{ ok: boolean }>>;
  };
  traces: {
    list: () => Promise<Envelope<TraceSummary[]>>;
    get: (runId: string) => Promise<Envelope<TraceDetail>>;
    replay: (runId: string, execute?: boolean) => Promise<Envelope<{ runId: string; task: string; status: string; events: { type: string; [key: string]: unknown }[]; replayed: { tool: string; ok: boolean; observation?: unknown; error?: string }[]; skipped: { tool: string; reason: string }[] }>>;
    exportJsonl: (runId: string) => Promise<Envelope<{ canceled: boolean; path?: string; events: number }>>;
    audit: () => Promise<Envelope<AuditEvent[]>>;
    verify: () => Promise<Envelope<{ audit: { ok: boolean; entries: number; problem: string }; chain: { ok: boolean; entries: number; problem: string } }>>;
    metrics: () => Promise<Envelope<MetricsPayload>>;
  };
  evolution: {
    status: () => Promise<Envelope<EvolutionStatus>>;
    scan: () => Promise<Envelope<{ enabled: boolean; created: unknown[]; applied?: unknown[]; alerts?: unknown[]; errors?: { id: string; title: string; error: string }[]; skipped?: string }>>;
    apply: (id: string) => Promise<Envelope<{ outcome: Record<string, unknown> }>>;
    reject: (id: string) => Promise<Envelope<{ proposal: unknown }>>;
    rollback: (id: string) => Promise<Envelope<{ outcome: Record<string, unknown> }>>;
  };
  instincts: {
    status: () => Promise<Envelope<InstinctStatus>>;
    scan: () => Promise<Envelope<InstinctScanResult>>;
    observe: () => Promise<Envelope<InstinctObserveResult>>;
    promote: (id: string) => Promise<Envelope<{ moved: boolean; id: string }>>;
    forget: (id: string) => Promise<Envelope<{ removed: boolean; id: string }>>;
    exportData: () => Promise<Envelope<Record<string, unknown>>>;
  };
  evals: {
    status: () => Promise<Envelope<EvalStatus>>;
    saveScenario: (payload: Record<string, unknown>) => Promise<Envelope<EvalStatus>>;
    removeScenario: (id: string) => Promise<Envelope<{ removed: boolean }>>;
    run: (payload: { scenarioIds?: string[]; attempts?: number; maxBudgetUsd?: number; proposalId?: string; judgeModel?: string; useJudge?: boolean }) => Promise<Envelope<EvalReport>>;
  };
  skillReview: {
    analyze: () => Promise<Envelope<SkillReviewReport>>;
    corpus: () => Promise<Envelope<Record<string, unknown>>>;
    llm: () => Promise<Envelope<SkillReviewLlmResult>>;
    apply: (payload: { action: 'archive' | 'merge'; kind: 'skill' | 'command'; id: string; targetId?: string }) => Promise<Envelope<Record<string, unknown>>>;
  };
  checkpoints: {
    list: (payload?: { runId?: string; limit?: number }) => Promise<Envelope<CheckpointEntry[]>>;
    create: (payload: { runId?: string; objective?: string; nextStep?: string; facts?: string[]; filesTouched?: string[] }) => Promise<Envelope<CheckpointEntry>>;
    resumePrompt: (id: string) => Promise<Envelope<{ id: string; prompt: string }>>;
  };
  crossReview: {
    run: (payload: { kind?: string; id?: string; title?: string; content?: string; modelA?: string; modelB?: string; rounds?: number; maxCostUsd?: number }) => Promise<Envelope<CrossReviewResult>>;
  };
  ecc: {
    list: () => Promise<Envelope<EccCatalog>>;
    importItems: (items?: string[]) => Promise<Envelope<EccImportResult>>;
  };
  enquete: {
    list: () => Promise<Envelope<EccCatalog>>;
    importItems: (items?: string[], allowRepin?: boolean) => Promise<Envelope<EccImportResult>>;
  };
  aas: {
    list: () => Promise<Envelope<EccCatalog>>;
    importItems: (items?: string[], allowRepin?: boolean) => Promise<Envelope<EccImportResult>>;
  };
  design: {
    list: () => Promise<Envelope<EccCatalog>>;
    importItems: (items?: string[], allowRepin?: boolean) => Promise<Envelope<EccImportResult>>;
    visualScenario: () => Promise<Envelope<DesignVisualScenarioResult>>;
    passportsList: (payload?: { query?: string; limit?: number }) => Promise<Envelope<DesignPassportList>>;
    passportsSave: (payload: Record<string, unknown>) => Promise<Envelope<DesignPassport>>;
  };
  stickman: {
    list: () => Promise<Envelope<EccCatalog>>;
    importItems: (items?: string[], allowRepin?: boolean) => Promise<Envelope<EccImportResult>>;
    evaluationScenario: () => Promise<Envelope<StickmanScenarioResult>>;
  };
  uiux: {
    list: () => Promise<Envelope<EccCatalog>>;
    importItems: (items?: string[], allowRepin?: boolean) => Promise<Envelope<EccImportResult>>;
  };
  playwrightPack: {
    list: () => Promise<Envelope<EccCatalog>>;
    importItems: (items?: string[], allowRepin?: boolean) => Promise<Envelope<EccImportResult>>;
  };
  publicApis: {
    list: () => Promise<Envelope<EccCatalog>>;
    importItems: (items?: string[], allowRepin?: boolean) => Promise<Envelope<EccImportResult>>;
  };
  infisicalPack: {
    list: () => Promise<Envelope<EccCatalog>>;
    importItems: (items?: string[], allowRepin?: boolean) => Promise<Envelope<EccImportResult>>;
  };
  affinePack: { list: () => Promise<Envelope<EccCatalog>>; importItems: (items?: string[], allowRepin?: boolean) => Promise<Envelope<EccImportResult>> };
  ytdlp: YtdlpBridge['ytdlp']; ytdlpPack: YtdlpBridge['ytdlpPack']; humanizerPack: HumanizerBridge['humanizerPack']; superpowersPack: SuperpowersBridge['superpowersPack']; paperclipPack: PaperclipBridge['paperclipPack']; openseoPack: OpenseoBridge['openseoPack']; goalsRoles: GoalsRolesBridge['goalsRoles']; artexPack: ArtexBridge['artexPack']; umamiPack: UmamiBridge['umamiPack']; mailflarePack: MailflareBridge['mailflarePack']; autohedgePack: AutohedgeBridge['autohedgePack']; vibeTradingPack: VibeTradingBridge['vibeTradingPack']; unslopPack: UnslopBridge['unslopPack']; freefall: FreefallBridge['freefall']; openLlmVtuberPack: OpenLlmVtuberBridge['openLlmVtuberPack']; ragAnythingPack: RagAnythingBridge['ragAnythingPack'];
  infisical: {
    status: () => Promise<Envelope<InfisicalStatus>>;
    save: (payload: InfisicalSaveInput) => Promise<Envelope<InfisicalStatus>>;
    names: (payload?: { mode?: 'cli' | 'api'; projectId?: string; environment?: string; secretPath?: string; recursive?: boolean }) => Promise<Envelope<InfisicalNameList>>;
    sync: (payload?: { model?: string; targetModel?: string; secrets?: string[]; mode?: 'cli' | 'api'; projectId?: string; environment?: string; secretPath?: string; recursive?: boolean }) => Promise<Envelope<InfisicalSyncResult>>;
  };
  packs: { pins: () => Promise<Envelope<Record<string, unknown>[]>> };
  hitl: {
    status: () => Promise<Envelope<Record<string, unknown>>>;
    save: (payload: Record<string, unknown>) => Promise<Envelope<Record<string, unknown>>>;
    remove: (id: string) => Promise<Envelope<Record<string, unknown>>>;
  };
  scope: {
    status: () => Promise<Envelope<Record<string, unknown>>>;
    save: (payload: Record<string, unknown>) => Promise<Envelope<Record<string, unknown>>>;
  };
  auditHmac: {
    status: () => Promise<Envelope<Record<string, unknown>>>;
    enable: () => Promise<Envelope<Record<string, unknown>>>;
    disable: () => Promise<Envelope<Record<string, unknown>>>;
  };
  security: { injectionStatus: () => Promise<Envelope<Record<string, unknown>>> };
  vaccine: { status: () => Promise<Envelope<Record<string, unknown>>> };
  opplan: {
    list: (payload?: { limit?: number }) => Promise<Envelope<Record<string, unknown>[]>>;
    get: (runId: string) => Promise<Envelope<Record<string, unknown> | null>>;
    step: (payload: { runId: string; stepId: string; status: string; note?: string }) => Promise<Envelope<Record<string, unknown>>>;
    evidence: (payload: { runId: string; stepId?: string; text: string; source?: string }) => Promise<Envelope<Record<string, unknown>>>;
    revise: (payload: { runId: string; reason?: string; steps?: Record<string, unknown>[] }) => Promise<Envelope<Record<string, unknown>>>;
  };
  evidence: {
    status: () => Promise<Envelope<Record<string, unknown>>>;
    list: (payload?: { runId?: string; includeRevoked?: boolean; limit?: number }) => Promise<Envelope<Record<string, unknown>[]>>;
    add: (payload: Record<string, unknown>) => Promise<Envelope<Record<string, unknown>>>;
    revoke: (id: string, reason?: string) => Promise<Envelope<Record<string, unknown>>>;
  };
  verifier: { run: (payload: Record<string, unknown>) => Promise<Envelope<Record<string, unknown>>> };
  modelProfiles: { list: () => Promise<Envelope<Record<string, unknown>>> };
  skillsGraph: {
    graph: () => Promise<Envelope<Record<string, unknown>>>;
    catalog: () => Promise<Envelope<Record<string, unknown>[]>>;
    related: (name: string) => Promise<Envelope<Record<string, unknown> | null>>;
  };
  knowledge: {
    graph: () => Promise<Envelope<Record<string, unknown>>>;
    suggestions: () => Promise<Envelope<Record<string, unknown>>>;
  };
  notifications: {
    list: () => Promise<Envelope<NotificationItem[]>>;
    onEvent: (callback: (item: NotificationItem) => void) => () => void;
  };
  budget: { summary: () => Promise<Envelope<BudgetSummary>> };
  routes: { status: () => Promise<Envelope<RouteStatus>> };
  magnitude: {
    status: (payload?: { baseUrl?: string; apiKey?: string }) => Promise<Envelope<MagnitudeStatus>>;
    start: () => Promise<Envelope<MagnitudeStatus & MagnitudeAction>>;
    stop: () => Promise<Envelope<MagnitudeAction & { status: MagnitudeStatus }>>;
    diagnostic: () => Promise<Envelope<MagnitudeDiagnostic>>;
    copyDiagnostic: () => Promise<Envelope<{ ok: boolean; length: number }>>;
    logs: () => Promise<Envelope<MagnitudeLogLine[]>>;
    saveRemote: (payload: { baseUrl: string; apiKey?: string; clearKey?: boolean; autoStart?: boolean; applyToPrimary?: boolean }) => Promise<Envelope<SettingsView>>;
    parallel: () => Promise<Envelope<MagnitudeParallel>>;
    hardware: () => Promise<Envelope<MagnitudeAction>>;
    devices: () => Promise<Envelope<MagnitudeAction>>;
    deviceSet: (selection: string | string[]) => Promise<Envelope<MagnitudeAction>>;
    memory: () => Promise<Envelope<MagnitudeAction>>;
    memorySet: (payload: MagnitudeMemorySetPayload) => Promise<Envelope<MagnitudeAction>>;
    memoryReset: () => Promise<Envelope<MagnitudeAction>>;
    models: () => Promise<Envelope<MagnitudeAction>>;
    recommend: () => Promise<Envelope<MagnitudeRecommendation>>;
    modelShow: (id: string) => Promise<Envelope<MagnitudeAction>>;
    modelSearch: (query: string) => Promise<Envelope<MagnitudeAction>>;
    modelPull: (id: string) => Promise<Envelope<MagnitudeAction>>;
    modelCancel: (id: string) => Promise<Envelope<MagnitudeAction>>;
    modelLoad: (id: string) => Promise<Envelope<MagnitudeAction>>;
    modelStop: (id: string) => Promise<Envelope<MagnitudeAction>>;
    modelRemove: (id: string) => Promise<Envelope<MagnitudeAction>>;
    modelContext: (id: string, context: string | number) => Promise<Envelope<MagnitudeAction>>;
    modelDrafter: (id: string, drafter: string) => Promise<Envelope<MagnitudeAction>>;
    modelToggle: (id: string, action: 'enable' | 'disable') => Promise<Envelope<MagnitudeAction>>;
    folders: () => Promise<Envelope<MagnitudeAction>>;
    folderAdd: (path: string) => Promise<Envelope<MagnitudeAction>>;
    folderToggle: (target: string, action: 'enable' | 'disable') => Promise<Envelope<MagnitudeAction>>;
    hfStatus: () => Promise<Envelope<MagnitudeAction>>;
    updateCheck: () => Promise<Envelope<MagnitudeAction>>;
    updateStatus: () => Promise<Envelope<MagnitudeAction>>;
    updateInstall: () => Promise<Envelope<MagnitudeAction>>;
    updatePin: (version?: string) => Promise<Envelope<MagnitudeAction & { pinnedVersion: string }>>;
    updateUnpin: () => Promise<Envelope<MagnitudeAction & { pinnedVersion: string }>>;
    openApp: () => Promise<Envelope<MagnitudeAction>>;
  };
  sculta: {
    status: () => Promise<Envelope<ScultaStatus>>;
    diagnostic: () => Promise<Envelope<ScultaDiagnostic>>;
    copyDiagnostic: () => Promise<Envelope<{ ok: boolean; length: number }>>;
    test: () => Promise<Envelope<ScultaTestResult>>;
    studioRun: (payload: { code: string; view?: string; size?: number; render?: boolean; includeModel?: boolean }) => Promise<Envelope<ScultaStudioResult>>;
    studioTx: (payload: { action: 'checkpoint' | 'rollback' | 'undo' | 'reset'; tag?: string }) => Promise<Envelope<ScultaTxResult>>;
    studioExport: (payload: { code: string; format: string; path: string; view?: string; size?: number; previewDataUrl?: string; blueprintDataUrl?: string }) => Promise<Envelope<ScultaExportResult>>;
    studioRemember: (payload: { code: string; title?: string; format?: string; path?: string; previewDataUrl?: string; blueprintDataUrl?: string }) => Promise<Envelope<ScultaRememberResult>>;
    library: (limit?: number) => Promise<Envelope<ScultaLibraryEntry[]>>;
    printProfiles: (tech?: string) => Promise<Envelope<ScultaPrintProfiles>>;
    printCheck: (payload: { code: string; printer?: string; material?: string; heatmap?: string }) => Promise<Envelope<ScultaPrintCheckResult>>;
    printOrient: (payload: { code: string; printer?: string; material?: string }) => Promise<Envelope<ScultaPrintOrientResult>>;
    printExport: (payload: { code: string; format?: string; path: string; printer?: string; material?: string; orient?: boolean; modifiers?: string[]; noThumbnail?: boolean }) => Promise<Envelope<ScultaPrintExportResult>>;
  };
}
