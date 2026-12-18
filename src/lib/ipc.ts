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
  ChatMessage,
  CommandDetail,
  CommandSummary,
  ConnectionTest,
  DocResult,
  DocStats,
  EventRow,
  EvolutionStatus,
  ExportResult,
  FullBackup,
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
    test: (payload: { baseUrl?: string; apiKey?: string }) => Promise<Envelope<ConnectionTest>>;
    completeSetup: (payload: { settings: SettingsPatch; models: SetupModelPreset[] }) => Promise<Envelope<{ settings: SettingsView; models: ModelRow[] }>>;
  };
  models: {
    list: () => Promise<Envelope<ModelRow[]>>;
    create: (input: Partial<ModelRow>) => Promise<Envelope<ModelRow>>;
    update: (id: string, patch: Partial<ModelRow>) => Promise<Envelope<ModelRow>>;
    remove: (id: string) => Promise<Envelope<{ ok: boolean }>>;
  };
  tasks: {
    list: () => Promise<Envelope<TaskRow[]>>;
    run: (prompt: string, runId: string, options?: { comparison3d?: boolean }) => Promise<Envelope<RunResult>>;
  };
  run: { cancel: (runId: string) => Promise<Envelope<{ ok: boolean }>> };
  chat: {
    list: () => Promise<Envelope<ChatMessage[]>>;
    send: (message: string, runId: string, options?: { comparison3d?: boolean }) => Promise<Envelope<unknown>>;
    clear: () => Promise<Envelope<{ ok: boolean }>>;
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
  documents: {
    stats: () => Promise<Envelope<DocStats>>;
    build: (path: string) => Promise<Envelope<{ root: string; files: number; chunks: number; skipped: number; updatedAt: string }>>;
    search: (query: string, limit?: number) => Promise<Envelope<DocResult[]>>;
    ocrStatus: () => Promise<Envelope<OcrStatus>>;
    ocr: (path: string) => Promise<Envelope<{ text: string; chars: number; truncated: boolean }>>;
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
    scan: () => Promise<Envelope<{ enabled: boolean; created: unknown[]; skipped?: string }>>;
    apply: (id: string) => Promise<Envelope<{ outcome: Record<string, unknown> }>>;
    reject: (id: string) => Promise<Envelope<{ proposal: unknown }>>;
    rollback: (id: string) => Promise<Envelope<{ outcome: Record<string, unknown> }>>;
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
    studioRun: (payload: { code: string; view?: string; size?: number; render?: boolean }) => Promise<Envelope<ScultaStudioResult>>;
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
    test: (payload: { baseUrl?: string; apiKey?: string }) => unwrap(bridge().settings.test(payload)),
    completeSetup: (payload: { settings: SettingsPatch; models: SetupModelPreset[] }) => unwrap(bridge().settings.completeSetup(payload)),
  },
  models: {
    list: () => unwrap(bridge().models.list()),
    create: (input: Partial<ModelRow>) => unwrap(bridge().models.create(input)),
    update: (id: string, patch: Partial<ModelRow>) => unwrap(bridge().models.update(id, patch)),
    remove: (id: string) => unwrap(bridge().models.remove(id)),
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
    send: (message: string, runId: string, options?: { comparison3d?: boolean }) =>
      unwrap(bridge().chat.send(message, runId, options)),
    clear: () => unwrap(bridge().chat.clear()),
  },
  memory: {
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
  evolve: {
    run: () => unwrap(bridge().evolve.run()),
  },
  agent: {
    run: (payload: { prompt: string; modelId?: string; profileId?: string }) => unwrap(bridge().agent.run(payload)),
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
  documents: {
    stats: () => unwrap(bridge().documents.stats()),
    build: (path: string) => unwrap(bridge().documents.build(path)),
    search: (query: string, limit?: number) => unwrap(bridge().documents.search(query, limit)),
    ocrStatus: () => unwrap(bridge().documents.ocrStatus()),
    ocr: (path: string) => unwrap(bridge().documents.ocr(path)),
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
    studioRun: (payload: { code: string; view?: string; size?: number; render?: boolean }) => unwrap(bridge().sculta.studioRun(payload)),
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
