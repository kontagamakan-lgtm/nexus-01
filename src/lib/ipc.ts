import type { AffineDocInput } from './types-affine';
import { createTelegramApi } from './ipc-telegram';
import { createChatApi } from './ipc-chat';
import { createYtdlpApi } from './ipc-ytdlp';
import { createHumanizerApi } from './ipc-humanizer';
import { createFreefallApi } from './ipc-freefall';
import { createUnslopApi } from './ipc-unslop';
import { createSuperpowersApi } from './ipc-superpowers';
import { createPaperclipApi } from './ipc-paperclip';
import { createOpenseoApi } from './ipc-openseo';
import { createGoalsRolesApi } from './ipc-goals-roles';
import { createArtexApi } from './ipc-artex';
import { createUmamiApi } from './ipc-umami';
import { createMailflareApi } from './ipc-mailflare';
import { createAutohedgeApi } from './ipc-autohedge';
import { createVibeTradingApi } from './ipc-vibe-trading';
import { createOpenLlmVtuberApi } from './ipc-open-llm-vtuber';
import { createRagAnythingApi } from './ipc-rag-anything';
import { createMemoryBankApi } from './ipc-memory-bank';
import type {
  AgentEvent,
  ApprovalRequest,
  HookRow,
  InfisicalSaveInput,
  MagnitudeMemorySetPayload,
  MemoryWriteError,
  ModelRow,
  ModelSyncStatus,
  NamedConnection,
  NotificationItem,
  ProjectNote,
  ProviderInput,
  ScheduleTask,
  SettingsPatch,
  SetupModelPreset,
  StorageStatus,
  StreamDelta,
  UpdateStatus,
} from './types';

import type { Envelope, NexusBridge } from './nexus-bridge';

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
  ...createYtdlpApi(bridge, unwrap), ...createHumanizerApi(bridge, unwrap), ...createSuperpowersApi(bridge, unwrap), ...createPaperclipApi(bridge, unwrap), ...createOpenseoApi(bridge, unwrap), ...createGoalsRolesApi(bridge, unwrap), ...createArtexApi(bridge, unwrap), ...createUmamiApi(bridge, unwrap), ...createMailflareApi(bridge, unwrap), ...createAutohedgeApi(bridge, unwrap), ...createVibeTradingApi(bridge, unwrap), ...createFreefallApi(bridge, unwrap), ...createUnslopApi(bridge, unwrap), ...createOpenLlmVtuberApi(bridge, unwrap), ...createRagAnythingApi(bridge, unwrap),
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
  chat: createChatApi(bridge, unwrap), memory: {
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
    plan: (payload: { prompt?: string; goal?: string; modelId?: string; profileId?: string; taskProfile?: string; kind?: string; autonomy?: boolean; maxCycles?: number; dryRun?: boolean }) => unwrap(bridge().agent.plan(payload)),
    run: (payload: { prompt: string; modelId?: string; profileId?: string; taskProfile?: string; dryRun?: boolean }) => unwrap(bridge().agent.run(payload)),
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
    run: (payload: { goal: string; maxCycles?: number; modelId?: string; dryRun?: boolean }) => unwrap(bridge().autonomy.run(payload)),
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
    status: () => unwrap(bridge().backups.status()),
    create: () => unwrap(bridge().backups.create()),
    drill: (name: string) => unwrap(bridge().backups.drill(name)),
    restore: (name: string) => unwrap(bridge().backups.restore(name)),
    runAuto: () => unwrap(bridge().backups.runAuto()),
  },
  health: {
    status: () => unwrap(bridge().health.status()),
    test: (kind?: 'all' | 'write' | 'web' | 'browser') => unwrap(bridge().health.test(kind)),
    exportDiagnostic: () => unwrap(bridge().health.exportDiagnostic()),
  },
  updater: {
    status: () => unwrap(bridge().updater.status()),
    check: () => unwrap(bridge().updater.check()),
    download: () => unwrap(bridge().updater.download()),
    install: () => unwrap(bridge().updater.install()),
    onState: (callback: (status: UpdateStatus) => void) => bridge().updater.onState(callback),
  },
  browser: {
    journal: () => unwrap(bridge().browser.journal()),
    clearJournal: () => unwrap(bridge().browser.clearJournal()),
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
