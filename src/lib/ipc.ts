import type { ExternalToolInstallResult, ExternalToolsStatus } from './types-tools';
import type { AffineDoc, AffineDocInput, AffineDocsList } from './types-affine';
import { createTelegramApi, type TelegramBridge } from './ipc-telegram'; import { createMemoryBankApi, type MemoryBankBridge } from './ipc-memory-bank';
import { createYtdlpApi, type YtdlpBridge } from './ipc-ytdlp';
import { createHumanizerApi, type HumanizerBridge } from './ipc-humanizer'; import { createFreefallApi, type FreefallBridge } from './ipc-freefall'; import { createUnslopApi, type UnslopBridge } from './ipc-unslop'; import { createSuperpowersApi, type SuperpowersBridge } from './ipc-superpowers'; import { createPaperclipApi, type PaperclipBridge } from './ipc-paperclip'; import { createOpenseoApi, type OpenseoBridge } from './ipc-openseo'; import { createGoalsRolesApi, type GoalsRolesBridge } from './ipc-goals-roles'; import { createArtexApi, type ArtexBridge } from './ipc-artex'; import { createUmamiApi, type UmamiBridge } from './ipc-umami'; import { createMailflareApi, type MailflareBridge } from './ipc-mailflare'; import { createAutohedgeApi, type AutohedgeBridge } from './ipc-autohedge'; import { createVibeTradingApi, type VibeTradingBridge } from './ipc-vibe-trading'; import { createOpenLlmVtuberApi, type OpenLlmVtuberBridge } from './ipc-open-llm-vtuber';
import type {
  AgentEvent,
  AgentRunResult,
  AgentRunSummary,
  AppInfo,
  ApprovalRequest,
  AuditEvent,
  AutonomyStatus,
  BackupFile,
  BudgetSummary,
  ChatAttachment,
  ChatMessage,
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
  ProviderInput,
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

type Envelope<T> = { ok: true; data: T } | { ok: false; error: { code: string; message: string } };

export class ApiError extends Error {
  readonly code: string;

  constructor(code: string, message: string) {
    super(message);
    this.name = 'ApiError';
    this.code = code;
  }
}

async function unwrap<T>(pending: Promise<Envelope<T>>): Promise<T> {
  let result: Envelope<T>;
  try {
    result = await pending;
  } catch {
    throw new ApiError('IPC', "Le noyau de l'application ne répond pas.");
  }
  if (!result || typeof result !== 'object') {
    throw new ApiError('IPC', "Réponse invalide du noyau de l'application.");
  }
  if (!result.ok) {
    throw new ApiError(result.error.code, result.error.message);
  }
  return result.data;
}

interface NexusBridge {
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
  chat: {
    list: () => Promise<Envelope<ChatMessage[]>>;
    pickAttachment: (kind: 'file' | 'folder') => Promise<Envelope<{ canceled?: boolean; attachments?: ChatAttachment[] }>>;
    send: (message: string, runId: string, options?: { comparison3d?: boolean; skillId?: string; modelId?: string; attachmentIds?: string[] }) => Promise<Envelope<unknown>>;
    clear: () => Promise<Envelope<{ ok: boolean }>>;
    onDropAttachments: (callback: (result: { canceled?: boolean; attachments?: ChatAttachment[]; error?: string }) => void) => () => void;
  };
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
    run: (payload: { prompt: string; modelId?: string; profileId?: string }) => Promise<Envelope<AgentRunResult>>;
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
    run: (payload: { goal: string; maxCycles?: number; modelId?: string }) => Promise<Envelope<AgentRunResult>>;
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
    create: () => Promise<Envelope<{ ok: boolean; name: string; files: number; bytes: number; brainIncluded: boolean; warnings: string[] }>>;
    drill: (name: string) => Promise<Envelope<{ ok: boolean; name: string; checked: number; problems: string[] }>>;
    restore: (name: string) => Promise<Envelope<{ ok: boolean; name: string; restored: number; brainRestored: boolean }>>;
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
  ytdlp: YtdlpBridge['ytdlp']; ytdlpPack: YtdlpBridge['ytdlpPack']; humanizerPack: HumanizerBridge['humanizerPack']; superpowersPack: SuperpowersBridge['superpowersPack']; paperclipPack: PaperclipBridge['paperclipPack']; openseoPack: OpenseoBridge['openseoPack']; goalsRoles: GoalsRolesBridge['goalsRoles']; artexPack: ArtexBridge['artexPack']; umamiPack: UmamiBridge['umamiPack']; mailflarePack: MailflareBridge['mailflarePack']; autohedgePack: AutohedgeBridge['autohedgePack']; vibeTradingPack: VibeTradingBridge['vibeTradingPack']; unslopPack: UnslopBridge['unslopPack']; freefall: FreefallBridge['freefall']; openLlmVtuberPack: OpenLlmVtuberBridge['openLlmVtuberPack'];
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
declare global {
  interface Window {
    nexus?: NexusBridge;
  }
}
export const hasBridge = typeof window !== 'undefined' && typeof window.nexus === 'object';
function bridge(): NexusBridge {
  if (!window.nexus) {
    throw new ApiError('NO_BRIDGE', "L'interface Windows n'est pas disponible.");
  }
  return window.nexus;
}
export const api = {
  ...createYtdlpApi(bridge, unwrap), ...createHumanizerApi(bridge, unwrap), ...createSuperpowersApi(bridge, unwrap), ...createPaperclipApi(bridge, unwrap), ...createOpenseoApi(bridge, unwrap), ...createGoalsRolesApi(bridge, unwrap), ...createArtexApi(bridge, unwrap), ...createUmamiApi(bridge, unwrap), ...createMailflareApi(bridge, unwrap), ...createAutohedgeApi(bridge, unwrap), ...createVibeTradingApi(bridge, unwrap), ...createFreefallApi(bridge, unwrap), ...createUnslopApi(bridge, unwrap), ...createOpenLlmVtuberApi(bridge, unwrap),
  tools: {
    status: () => unwrap(bridge().tools.status()),
    install: (id: string) => unwrap(bridge().tools.install(id)),
    update: (id: string, confirm?: boolean) => unwrap(bridge().tools.update(id, confirm)),
  },
  app: {
    info: () => unwrap(bridge().app.info()),
    openLog: () => unwrap(bridge().app.openLog()),
    exportData: () => unwrap(bridge().app.exportData()),
    wipeData: (options?: { removeBackups?: boolean }) => unwrap(bridge().app.wipeData(options)),
    importData: () => unwrap(bridge().app.importData()),
    listBackups: () => unwrap(bridge().app.listBackups()),
    restoreBackup: (file: string) => unwrap(bridge().app.restoreBackup(file)),
    logError: (message: string, stack?: string) => unwrap(bridge().app.logError(message, stack)),
  },
  storage: {
    status: () => unwrap(bridge().storage.status()),
    retry: () => unwrap(bridge().storage.retry()),
    onStatus: (callback: (status: StorageStatus) => void) => bridge().storage.onStatus(callback),
  },
  stats: {
    get: () => unwrap(bridge().stats.get()),
  },
  settings: {
    get: () => unwrap(bridge().settings.get()),
    save: (patch: SettingsPatch) => unwrap(bridge().settings.save(patch)),
    clearKey: () => unwrap(bridge().settings.clearKey()),
    test: (payload: { baseUrl?: string; apiKey?: string; allowNoKey?: boolean }) => unwrap(bridge().settings.test(payload)),
    completeSetup: (payload: { settings: SettingsPatch; models: SetupModelPreset[] }) => unwrap(bridge().settings.completeSetup(payload)),
  },
  providers: {
    catalog: () => unwrap(bridge().providers.catalog()),
  },
  models: {
    list: () => unwrap(bridge().models.list()),
    create: (input: Partial<ModelRow>) => unwrap(bridge().models.create(input)),
    update: (id: string, patch: Partial<ModelRow>) => unwrap(bridge().models.update(id, patch)),
    remove: (id: string) => unwrap(bridge().models.remove(id)),
    addTrio: () => unwrap(bridge().models.addTrio()),
    addFree: () => unwrap(bridge().models.addFree()),
    syncAll: () => unwrap(bridge().models.syncAll()),
    syncStatus: () => unwrap(bridge().models.syncStatus()),
    onSynced: (callback: (status: ModelSyncStatus) => void) => bridge().models.onSynced(callback),
  },
  keyPools: {
    list: () => unwrap(bridge().keyPools.list()),
    get: (model: string) => unwrap(bridge().keyPools.get(model)),
    add: (model: string, keys: string | string[]) => unwrap(bridge().keyPools.add(model, keys)),
    importCurrent: (model: string) => unwrap(bridge().keyPools.importCurrent(model)),
    next: (model: string) => unwrap(bridge().keyPools.next(model)),
    reset: (model: string, id?: string) => unwrap(bridge().keyPools.reset(model, id)),
    removeKey: (model: string, id: string) => unwrap(bridge().keyPools.removeKey(model, id)),
    clear: (model: string) => unwrap(bridge().keyPools.clear(model)),
  },
  tasks: {
    list: () => unwrap(bridge().tasks.list()),
    run: (prompt: string, runId: string, options?: { comparison3d?: boolean }) =>
      unwrap(bridge().tasks.run(prompt, runId, options)),
  },
  run: {
    cancel: (runId: string) => unwrap(bridge().run.cancel(runId)),
  },
  chat: {
    list: () => unwrap(bridge().chat.list()),
    pickAttachment: (kind: 'file' | 'folder') => unwrap(bridge().chat.pickAttachment(kind)),
    send: (message: string, runId: string, options?: { comparison3d?: boolean; skillId?: string; modelId?: string; attachmentIds?: string[] }) =>
      unwrap(bridge().chat.send(message, runId, options)),
    clear: () => unwrap(bridge().chat.clear()),
    onDropAttachments: (callback: (result: { canceled?: boolean; attachments?: ChatAttachment[]; error?: string }) => void) => bridge().chat.onDropAttachments(callback),
  }, memory: {
    status: () => unwrap(bridge().memory.status()),
    install: () => unwrap(bridge().memory.install()),
    pickFolder: () => unwrap(bridge().memory.pickFolder()),
    choose: () => unwrap(bridge().memory.choose()),
    enable: (vault?: string) => unwrap(bridge().memory.enable(vault)),
    setLimit: (limitMb: number) => unwrap(bridge().memory.setLimit(limitMb)),
    disable: () => unwrap(bridge().memory.disable()),
    open: () => unwrap(bridge().memory.open()),
    onWriteError: (callback: (error: MemoryWriteError) => void) => bridge().memory.onWriteError(callback),
  },
  stream: {
    onDelta: (callback: (delta: StreamDelta) => void) => bridge().stream.onDelta(callback),
  },
  telegram: createTelegramApi(bridge, unwrap), memoryBank: createMemoryBankApi(bridge, unwrap),
  evolve: {
    run: () => unwrap(bridge().evolve.run()),
  },
  agent: {
    run: (payload: { prompt: string; modelId?: string; profileId?: string; taskProfile?: string }) => unwrap(bridge().agent.run(payload)),
    pause: (runId: string) => unwrap(bridge().agent.pause(runId)),
    resume: (runId: string) => unwrap(bridge().agent.resume(runId)),
    cancel: (runId: string) => unwrap(bridge().agent.cancel(runId)),
    listRuns: () => unwrap(bridge().agent.listRuns()),
    getRun: (runId: string) => unwrap(bridge().agent.getRun(runId)),
    pickFolder: () => unwrap(bridge().agent.pickFolder()),
    onEvent: (callback: (event: AgentEvent) => void) => bridge().agent.onEvent(callback),
  },
  approval: {
    onRequest: (callback: (request: ApprovalRequest) => void) => bridge().approval.onRequest(callback),
    respond: (id: string, approved: boolean, reason?: string) => unwrap(bridge().approval.respond(id, approved, reason)),
    pending: () => unwrap(bridge().approval.pending()),
  },
  autonomy: {
    status: () => unwrap(bridge().autonomy.status()),
    run: (payload: { goal: string; maxCycles?: number; modelId?: string }) => unwrap(bridge().autonomy.run(payload)),
    resume: () => unwrap(bridge().autonomy.resume()),
    pause: () => unwrap(bridge().autonomy.pause()),
    cancel: () => unwrap(bridge().autonomy.cancel()),
  },
  schedules: {
    list: () => unwrap(bridge().schedules.list()),
    create: (input: Partial<ScheduleTask>) => unwrap(bridge().schedules.create(input)),
    update: (id: string, patch: Partial<ScheduleTask>) => unwrap(bridge().schedules.update(id, patch)),
    remove: (id: string) => unwrap(bridge().schedules.remove(id)),
    toggle: (id: string, enabled: boolean) => unwrap(bridge().schedules.toggle(id, enabled)),
  },
  projectMemory: {
    list: () => unwrap(bridge().projectMemory.list()),
    add: (input: Partial<ProjectNote>) => unwrap(bridge().projectMemory.add(input)),
    update: (id: string, patch: Partial<ProjectNote>) => unwrap(bridge().projectMemory.update(id, patch)),
    remove: (id: string) => unwrap(bridge().projectMemory.remove(id)),
  },
  vault: {
    status: () => unwrap(bridge().vault.status()),
    create: (password: string) => unwrap(bridge().vault.create(password)),
    unlock: (password: string) => unwrap(bridge().vault.unlock(password)),
    lock: () => unwrap(bridge().vault.lock()),
    list: () => unwrap(bridge().vault.list()),
    add: (input: Record<string, unknown>) => unwrap(bridge().vault.add(input)),
    update: (id: string, patch: Record<string, unknown>) => unwrap(bridge().vault.update(id, patch)),
    remove: (id: string) => unwrap(bridge().vault.remove(id)),
    reveal: (id: string) => unwrap(bridge().vault.reveal(id)),
    totp: (id: string) => unwrap(bridge().vault.totp(id)),
    generate: (length: number) => unwrap(bridge().vault.generate(length)),
    backup: () => unwrap(bridge().vault.backup()),
    audit: () => unwrap(bridge().vault.audit()),
  },
  library: {
    list: () => unwrap(bridge().library.list()),
    install: () => unwrap(bridge().library.install()),
  },
  documents: {
    stats: () => unwrap(bridge().documents.stats()),
    build: (path: string) => unwrap(bridge().documents.build(path)),
    search: (query: string, limit?: number) => unwrap(bridge().documents.search(query, limit)),
    ocrStatus: () => unwrap(bridge().documents.ocrStatus()),
    ocr: (path: string) => unwrap(bridge().documents.ocr(path)),
    snowShotCapture: (target: 'current_monitor' | 'focused_window') => unwrap(bridge().documents.snowShotCapture(target)),
    snowShotOcr: (path: string, kind?: string) => unwrap(bridge().documents.snowShotOcr(path, kind)),
  },
  affineDocs: { list: () => unwrap(bridge().affineDocs.list()), get: (id: string) => unwrap(bridge().affineDocs.get(id)), save: (input: AffineDocInput) => unwrap(bridge().affineDocs.save(input)), remove: (id: string) => unwrap(bridge().affineDocs.remove(id)) },
  hex: {
    status: () => unwrap(bridge().hex.status()),
    diagnostic: () => unwrap(bridge().hex.diagnostic()),
    listMeetings: () => unwrap(bridge().hex.listMeetings()),
    importMeeting: (id: string) => unwrap(bridge().hex.importMeeting(id)),
    exportSubtitles: (id: string, format: 'srt' | 'vtt') => unwrap(bridge().hex.exportSubtitles(id, format)),
    transcribe: (path: string) => unwrap(bridge().hex.transcribe(path)),
    saveTranscript: (name: string, text: string, kind: 'transcription' | 'dictee') => unwrap(bridge().hex.saveTranscript(name, text, kind)),
    dictationStart: () => unwrap(bridge().hex.dictationStart()),
    dictationStop: () => unwrap(bridge().hex.dictationStop()),
    exportVocabulary: (glossary?: string) => unwrap(bridge().hex.exportVocabulary(glossary)),
    historyPreview: (filters: { since?: string; until?: string; app?: string; limit?: number }) => unwrap(bridge().hex.historyPreview(filters)),
    historyImport: (payload: { since?: string; until?: string; app?: string; ids: string[] }) => unwrap(bridge().hex.historyImport(payload)),
    annotationInspect: (path: string) => unwrap(bridge().hex.annotationInspect(path)),
    annotationImport: (path: string) => unwrap(bridge().hex.annotationImport(path)),
  },
  connections: {
    list: () => unwrap(bridge().connections.list()),
    create: (input: { name: string; providerId?: string; model?: string; maxSteps?: number; temperature?: number; enabled?: boolean }) => unwrap(bridge().connections.create(input)),
    update: (id: string, patch: Partial<Pick<NamedConnection, 'name' | 'providerId' | 'model' | 'maxSteps' | 'temperature' | 'enabled'>>) => unwrap(bridge().connections.update(id, patch)),
    remove: (id: string) => unwrap(bridge().connections.remove(id)),
  },
  hooks: {
    list: () => unwrap(bridge().hooks.list()),
    create: (input: { name: string; event: HookRow['event']; command: string; args?: string[]; timeoutMs?: number; enabled?: boolean }) => unwrap(bridge().hooks.create(input)),
    update: (id: string, patch: Partial<Pick<HookRow, 'name' | 'event' | 'command' | 'args' | 'timeoutMs' | 'enabled'>>) => unwrap(bridge().hooks.update(id, patch)),
    remove: (id: string) => unwrap(bridge().hooks.remove(id)),
    toggle: (id: string, enabled: boolean) => unwrap(bridge().hooks.toggle(id, enabled)),
  },
  instructions: {
    status: () => unwrap(bridge().instructions.status()),
    trust: (root?: string) => unwrap(bridge().instructions.trust(root)),
    untrust: (root?: string) => unwrap(bridge().instructions.untrust(root)),
  },
  snapshots: {
    list: () => unwrap(bridge().snapshots.list()),
    preview: (id: string) => unwrap(bridge().snapshots.preview(id)),
    restore: (id: string) => unwrap(bridge().snapshots.restore(id)),
  },
  commands: {
    list: () => unwrap(bridge().commands.list()),
    get: (id: string) => unwrap(bridge().commands.get(id)),
    create: (input: { name: string; description: string; template: string }) => unwrap(bridge().commands.create(input)),
    update: (id: string, patch: { name?: string; description?: string; template?: string }) => unwrap(bridge().commands.update(id, patch)),
    archive: (id: string) => unwrap(bridge().commands.archive(id)),
    restore: (id: string) => unwrap(bridge().commands.restore(id)),
    restoreVersion: (id: string, version: number) => unwrap(bridge().commands.restoreVersion(id, version)),
    remove: (id: string) => unwrap(bridge().commands.remove(id)),
    importFile: () => unwrap(bridge().commands.importFile()),
  },
  skills: {
    list: () => unwrap(bridge().skills.list()),
    get: (id: string, version?: number) => unwrap(bridge().skills.get(id, version)),
    create: (input: { title: string; name?: string; description: string; body: string }) => unwrap(bridge().skills.create(input)),
    update: (id: string, patch: { title?: string; name?: string; description?: string; body?: string }) => unwrap(bridge().skills.update(id, patch)),
    archive: (id: string) => unwrap(bridge().skills.archive(id)),
    restore: (id: string) => unwrap(bridge().skills.restore(id)),
    restoreVersion: (id: string, version: number) => unwrap(bridge().skills.restoreVersion(id, version)),
    importFile: () => unwrap(bridge().skills.importFile()),
  },
  proposals: {
    list: () => unwrap(bridge().proposals.list()),
    create: (input: Record<string, unknown>) => unwrap(bridge().proposals.create(input)),
    approve: (id: string) => unwrap(bridge().proposals.approve(id)),
    reject: (id: string, reason?: string) => unwrap(bridge().proposals.reject(id, reason)),
  },
  backups: {
    list: () => unwrap(bridge().backups.list()),
    create: () => unwrap(bridge().backups.create()),
    drill: (name: string) => unwrap(bridge().backups.drill(name)),
    restore: (name: string) => unwrap(bridge().backups.restore(name)),
  },
  traces: {
    list: () => unwrap(bridge().traces.list()),
    get: (runId: string) => unwrap(bridge().traces.get(runId)),
    replay: (runId: string, execute?: boolean) => unwrap(bridge().traces.replay(runId, execute)),
    exportJsonl: (runId: string) => unwrap(bridge().traces.exportJsonl(runId)),
    audit: () => unwrap(bridge().traces.audit()),
    verify: () => unwrap(bridge().traces.verify()),
    metrics: () => unwrap(bridge().traces.metrics()),
  },
  evolution: {
    status: () => unwrap(bridge().evolution.status()),
    scan: () => unwrap(bridge().evolution.scan()),
    apply: (id: string) => unwrap(bridge().evolution.apply(id)),
    reject: (id: string) => unwrap(bridge().evolution.reject(id)),
    rollback: (id: string) => unwrap(bridge().evolution.rollback(id)),
  },
  instincts: {
    status: () => unwrap(bridge().instincts.status()),
    scan: () => unwrap(bridge().instincts.scan()),
    observe: () => unwrap(bridge().instincts.observe()),
    promote: (id: string) => unwrap(bridge().instincts.promote(id)),
    forget: (id: string) => unwrap(bridge().instincts.forget(id)),
    exportData: () => unwrap(bridge().instincts.exportData()),
  },
  evals: {
    status: () => unwrap(bridge().evals.status()),
    saveScenario: (payload: Record<string, unknown>) => unwrap(bridge().evals.saveScenario(payload)),
    removeScenario: (id: string) => unwrap(bridge().evals.removeScenario(id)),
    run: (payload: { scenarioIds?: string[]; attempts?: number; maxBudgetUsd?: number; proposalId?: string; judgeModel?: string; useJudge?: boolean }) => unwrap(bridge().evals.run(payload)),
  },
  skillReview: {
    analyze: () => unwrap(bridge().skillReview.analyze()),
    corpus: () => unwrap(bridge().skillReview.corpus()),
    llm: () => unwrap(bridge().skillReview.llm()),
    apply: (payload: { action: 'archive' | 'merge'; kind: 'skill' | 'command'; id: string; targetId?: string }) => unwrap(bridge().skillReview.apply(payload)),
  },
  checkpoints: {
    list: (payload?: { runId?: string; limit?: number }) => unwrap(bridge().checkpoints.list(payload)),
    create: (payload: { runId?: string; objective?: string; nextStep?: string; facts?: string[]; filesTouched?: string[] }) => unwrap(bridge().checkpoints.create(payload)),
    resumePrompt: (id: string) => unwrap(bridge().checkpoints.resumePrompt(id)),
  },
  crossReview: {
    run: (payload: { kind?: string; id?: string; title?: string; content?: string; modelA?: string; modelB?: string; rounds?: number; maxCostUsd?: number }) => unwrap(bridge().crossReview.run(payload)),
  },
  ecc: {
    list: () => unwrap(bridge().ecc.list()),
    importItems: (items?: string[]) => unwrap(bridge().ecc.importItems(items)),
  },
  enquete: {
    list: () => unwrap(bridge().enquete.list()),
    importItems: (items?: string[], allowRepin?: boolean) => unwrap(bridge().enquete.importItems(items, allowRepin)),
  },
  aas: {
    list: () => unwrap(bridge().aas.list()),
    importItems: (items?: string[], allowRepin?: boolean) => unwrap(bridge().aas.importItems(items, allowRepin)),
  },
  design: {
    list: () => unwrap(bridge().design.list()),
    importItems: (items?: string[], allowRepin?: boolean) => unwrap(bridge().design.importItems(items, allowRepin)),
    visualScenario: () => unwrap(bridge().design.visualScenario()),
    passportsList: (payload?: { query?: string; limit?: number }) => unwrap(bridge().design.passportsList(payload)),
    passportsSave: (payload: Record<string, unknown>) => unwrap(bridge().design.passportsSave(payload)),
  },
  stickman: {
    list: () => unwrap(bridge().stickman.list()),
    importItems: (items?: string[], allowRepin?: boolean) => unwrap(bridge().stickman.importItems(items, allowRepin)),
    evaluationScenario: () => unwrap(bridge().stickman.evaluationScenario()),
  },
  uiux: {
    list: () => unwrap(bridge().uiux.list()),
    importItems: (items?: string[], allowRepin?: boolean) => unwrap(bridge().uiux.importItems(items, allowRepin)),
  },
  playwrightPack: {
    list: () => unwrap(bridge().playwrightPack.list()),
    importItems: (items?: string[], allowRepin?: boolean) => unwrap(bridge().playwrightPack.importItems(items, allowRepin)),
  },
  publicApis: {
    list: () => unwrap(bridge().publicApis.list()),
    importItems: (items?: string[], allowRepin?: boolean) => unwrap(bridge().publicApis.importItems(items, allowRepin)),
  },
  infisicalPack: {
    list: () => unwrap(bridge().infisicalPack.list()),
    importItems: (items?: string[], allowRepin?: boolean) => unwrap(bridge().infisicalPack.importItems(items, allowRepin)),
  },
  affinePack: { list: () => unwrap(bridge().affinePack.list()), importItems: (items?: string[], allowRepin?: boolean) => unwrap(bridge().affinePack.importItems(items, allowRepin)) },
  infisical: {
    status: () => unwrap(bridge().infisical.status()),
    save: (payload: InfisicalSaveInput) => unwrap(bridge().infisical.save(payload)),
    names: (payload?: { mode?: 'cli' | 'api'; projectId?: string; environment?: string; secretPath?: string; recursive?: boolean }) => unwrap(bridge().infisical.names(payload)),
    sync: (payload?: { model?: string; targetModel?: string; secrets?: string[]; mode?: 'cli' | 'api'; projectId?: string; environment?: string; secretPath?: string; recursive?: boolean }) => unwrap(bridge().infisical.sync(payload)),
  },
  packs: { pins: () => unwrap(bridge().packs.pins()) },
  hitl: {
    status: () => unwrap(bridge().hitl.status()),
    save: (payload: Record<string, unknown>) => unwrap(bridge().hitl.save(payload)),
    remove: (id: string) => unwrap(bridge().hitl.remove(id)),
  },
  scope: {
    status: () => unwrap(bridge().scope.status()),
    save: (payload: Record<string, unknown>) => unwrap(bridge().scope.save(payload)),
  },
  auditHmac: {
    status: () => unwrap(bridge().auditHmac.status()),
    enable: () => unwrap(bridge().auditHmac.enable()),
    disable: () => unwrap(bridge().auditHmac.disable()),
  },
  security: { injectionStatus: () => unwrap(bridge().security.injectionStatus()) },
  vaccine: { status: () => unwrap(bridge().vaccine.status()) },
  opplan: {
    list: (payload?: { limit?: number }) => unwrap(bridge().opplan.list(payload)),
    get: (runId: string) => unwrap(bridge().opplan.get(runId)),
    step: (payload: { runId: string; stepId: string; status: string; note?: string }) => unwrap(bridge().opplan.step(payload)),
    evidence: (payload: { runId: string; stepId?: string; text: string; source?: string }) => unwrap(bridge().opplan.evidence(payload)),
    revise: (payload: { runId: string; reason?: string; steps?: Record<string, unknown>[] }) => unwrap(bridge().opplan.revise(payload)),
  },
  evidence: {
    status: () => unwrap(bridge().evidence.status()),
    list: (payload?: { runId?: string; includeRevoked?: boolean; limit?: number }) => unwrap(bridge().evidence.list(payload)),
    add: (payload: Record<string, unknown>) => unwrap(bridge().evidence.add(payload)),
    revoke: (id: string, reason?: string) => unwrap(bridge().evidence.revoke(id, reason)),
  },
  verifier: { run: (payload: Record<string, unknown>) => unwrap(bridge().verifier.run(payload)) },
  modelProfiles: { list: () => unwrap(bridge().modelProfiles.list()) },
  skillsGraph: {
    graph: () => unwrap(bridge().skillsGraph.graph()),
    catalog: () => unwrap(bridge().skillsGraph.catalog()),
    related: (name: string) => unwrap(bridge().skillsGraph.related(name)),
  },
  knowledge: {
    graph: () => unwrap(bridge().knowledge.graph()),
    suggestions: () => unwrap(bridge().knowledge.suggestions()),
  },
  notifications: {
    list: () => unwrap(bridge().notifications.list()),
    onEvent: (callback: (item: NotificationItem) => void) => bridge().notifications.onEvent(callback),
  },
  budget: {
    summary: () => unwrap(bridge().budget.summary()),
  },
  routes: {
    status: () => unwrap(bridge().routes.status()),
  },
  magnitude: {
    status: (payload?: { baseUrl?: string; apiKey?: string }) => unwrap(bridge().magnitude.status(payload)),
    start: () => unwrap(bridge().magnitude.start()),
    stop: () => unwrap(bridge().magnitude.stop()),
    diagnostic: () => unwrap(bridge().magnitude.diagnostic()),
    copyDiagnostic: () => unwrap(bridge().magnitude.copyDiagnostic()),
    logs: () => unwrap(bridge().magnitude.logs()),
    saveRemote: (payload: { baseUrl: string; apiKey?: string; clearKey?: boolean; autoStart?: boolean; applyToPrimary?: boolean }) => unwrap(bridge().magnitude.saveRemote(payload)),
    parallel: () => unwrap(bridge().magnitude.parallel()),
    hardware: () => unwrap(bridge().magnitude.hardware()),
    devices: () => unwrap(bridge().magnitude.devices()),
    deviceSet: (selection: string | string[]) => unwrap(bridge().magnitude.deviceSet(selection)),
    memory: () => unwrap(bridge().magnitude.memory()),
    memorySet: (payload: MagnitudeMemorySetPayload) => unwrap(bridge().magnitude.memorySet(payload)),
    memoryReset: () => unwrap(bridge().magnitude.memoryReset()),
    models: () => unwrap(bridge().magnitude.models()),
    recommend: () => unwrap(bridge().magnitude.recommend()),
    modelShow: (id: string) => unwrap(bridge().magnitude.modelShow(id)),
    modelSearch: (query: string) => unwrap(bridge().magnitude.modelSearch(query)),
    modelPull: (id: string) => unwrap(bridge().magnitude.modelPull(id)),
    modelCancel: (id: string) => unwrap(bridge().magnitude.modelCancel(id)),
    modelLoad: (id: string) => unwrap(bridge().magnitude.modelLoad(id)),
    modelStop: (id: string) => unwrap(bridge().magnitude.modelStop(id)),
    modelRemove: (id: string) => unwrap(bridge().magnitude.modelRemove(id)),
    modelContext: (id: string, context: string | number) => unwrap(bridge().magnitude.modelContext(id, context)),
    modelDrafter: (id: string, drafter: string) => unwrap(bridge().magnitude.modelDrafter(id, drafter)),
    modelToggle: (id: string, action: 'enable' | 'disable') => unwrap(bridge().magnitude.modelToggle(id, action)),
    folders: () => unwrap(bridge().magnitude.folders()),
    folderAdd: (path: string) => unwrap(bridge().magnitude.folderAdd(path)),
    folderToggle: (target: string, action: 'enable' | 'disable') => unwrap(bridge().magnitude.folderToggle(target, action)),
    hfStatus: () => unwrap(bridge().magnitude.hfStatus()),
    updateCheck: () => unwrap(bridge().magnitude.updateCheck()),
    updateStatus: () => unwrap(bridge().magnitude.updateStatus()),
    updateInstall: () => unwrap(bridge().magnitude.updateInstall()),
    updatePin: (version?: string) => unwrap(bridge().magnitude.updatePin(version)),
    updateUnpin: () => unwrap(bridge().magnitude.updateUnpin()),
    openApp: () => unwrap(bridge().magnitude.openApp()),
  },
  sculta: {
    status: () => unwrap(bridge().sculta.status()),
    diagnostic: () => unwrap(bridge().sculta.diagnostic()),
    copyDiagnostic: () => unwrap(bridge().sculta.copyDiagnostic()),
    test: () => unwrap(bridge().sculta.test()),
    studioRun: (payload: { code: string; view?: string; size?: number; render?: boolean; includeModel?: boolean }) => unwrap(bridge().sculta.studioRun(payload)),
    studioTx: (payload: { action: 'checkpoint' | 'rollback' | 'undo' | 'reset'; tag?: string }) => unwrap(bridge().sculta.studioTx(payload)),
    studioExport: (payload: { code: string; format: string; path: string; view?: string; size?: number; previewDataUrl?: string; blueprintDataUrl?: string }) => unwrap(bridge().sculta.studioExport(payload)),
    studioRemember: (payload: { code: string; title?: string; format?: string; path?: string; previewDataUrl?: string; blueprintDataUrl?: string }) => unwrap(bridge().sculta.studioRemember(payload)),
    library: (limit?: number) => unwrap(bridge().sculta.library(limit)),
    printProfiles: (tech?: string) => unwrap(bridge().sculta.printProfiles(tech)),
    printCheck: (payload: { code: string; printer?: string; material?: string; heatmap?: string }) => unwrap(bridge().sculta.printCheck(payload)),
    printOrient: (payload: { code: string; printer?: string; material?: string }) => unwrap(bridge().sculta.printOrient(payload)),
    printExport: (payload: { code: string; format?: string; path: string; printer?: string; material?: string; orient?: boolean; modifiers?: string[]; noThumbnail?: boolean }) => unwrap(bridge().sculta.printExport(payload)),
  },
};

export function errorMessage(error: unknown): string {
  if (error instanceof ApiError) return error.message;
  if (error instanceof Error) return error.message;
  return 'Erreur inconnue.';
}

export type { ProviderInput };
