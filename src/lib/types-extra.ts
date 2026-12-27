import type {
  ScultaBrainResult,
  ScultaLibraryEntry,
  ScultaPrintMaterialColor,
  ScultaStatus,
  ScultaStudioResult,
} from './types-core';

export interface ScultaPrintCheckResult {
  ok: boolean;
  exitCode: number;
  printable: boolean;
  printer: string;
  material: string;
  amsSwaps: number | null;
  purgeGrams: number | null;
  report: Record<string, unknown>;
  text: string;
}

export interface ScultaPrintOrientResult {
  ok: boolean;
  printable: boolean;
  printer: string;
  material: string;
  rotatedFromInput: boolean;
  candidatesEvaluated: number | null;
  best: Record<string, unknown> | null;
  report: Record<string, unknown>;
  text: string;
}

export interface ScultaPrintExportResult {
  ok: boolean;
  path: string;
  format: string;
  bytes: number;
  sha256: string;
  printer: string;
  material: string;
  oriented: boolean;
  parts: number | null;
  sizeMm: number[] | null;
  materials: ScultaPrintMaterialColor[];
  colors: string[];
  colorSlots: number;
  multiColor: boolean;
  modifiers: string[];
  noThumbnail: boolean;
  report: Record<string, unknown>;
  text: string;
  library?: ScultaLibraryEntry | null;
  brain?: ScultaBrainResult;
}

export interface ScultaRememberResult {
  entry: ScultaLibraryEntry | null;
  brain: ScultaBrainResult;
}

export interface ScultaTxResult {
  ok: boolean;
  action: string;
  tag?: string;
  code?: string;
  saved?: boolean;
  reset?: boolean;
  observation?: ScultaStudioResult;
}

export interface ScultaDiagnostic {
  text: string;
  status: ScultaStatus;
}

export interface ScultaTestResult {
  ok: boolean;
  version: string;
  elapsedMs: number | null;
  parts: Record<string, unknown>;
  text: string;
}

export interface ExportResult {
  canceled?: boolean;
  file?: string;
}

export interface BackupFile {
  file: string;
  name: string;
  size: number;
  createdAt: string;
}

export interface RestoreBackupResult {
  ok: boolean;
  file: string;
  encrypted: boolean;
  models: number;
  tasks: number;
}

export interface SkillSummary {
  id: string;
  name: string;
  title: string;
  description: string;
  status: 'active' | 'archived';
  version: number;
  source: string;
  usage: { reads: number; lastReadAt: string };
  createdAt: string;
  updatedAt: string;
}

export interface SkillDetail extends SkillSummary {
  body: string;
  versions: { version: number; name: string; title: string; description: string; status: string; savedAt: string }[];
}

export interface NamedConnection {
  id: string;
  name: string;
  providerId: string;
  model: string;
  maxSteps: number;
  temperature: number;
  enabled: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface HookRow {
  id: string;
  name: string;
  event: 'run_start' | 'run_finish' | 'tool_before' | 'tool_after';
  command: string;
  args: string[];
  timeoutMs: number;
  enabled: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface InstructionsStatus {
  allowedRoot: string;
  trusted: boolean;
  fileExists: boolean;
  fileName: string;
  chars: number;
}

export interface SnapshotSummary {
  id: string;
  runId: string;
  root: string;
  label: string;
  createdAt: string;
  files: number;
  bytes: number;
  complete: boolean;
}

export interface SnapshotPreview extends SnapshotSummary {
  entries: { path: string; bytes: number }[];
}

export interface CommandSummary {
  id: string;
  name: string;
  description: string;
  status: 'active' | 'archived';
  version: number;
  source: string;
  usage: { runs: number; lastRunAt: string };
  createdAt: string;
  updatedAt: string;
}

export interface CommandDetail extends CommandSummary {
  template: string;
  versions: { version: number; name: string; description: string; status: string; savedAt: string }[];
}

export interface AgentAutoCommand {
  name: string;
  description: string;
}

export interface AgentEvent {
  type: string;
  runId?: string;
  autoCommands?: AgentAutoCommand[];
  step?: number;
  status?: string;
  text?: string;
  calls?: string[];
  tool?: string;
  ok?: boolean;
  summary?: string;
  argumentsPreview?: string;
  reply?: string;
  stopReason?: string;
  cycle?: number;
  maxCycles?: number;
  folds?: number;
  autonomy?: boolean;
  action?: string;
  detail?: string;
  pins?: number;
  items?: string[];
  costUsd?: number;
  cached?: boolean;
  at?: string;
  result?: { verified?: boolean; message?: string; score?: number };
  severity?: string;
  codes?: string[];
}

export interface AgentRunSummary {
  runId: string;
  prompt: string;
  status: string;
  statusLabel: string;
  stopReason: string;
  steps: number;
  model: string;
  kind: string;
  autonomy: boolean;
  resumable: boolean;
  reply: string;
  error: string;
  tokens: number;
  costUsd: number;
  autoCommands?: AgentAutoCommand[];
  startedAt: string;
  updatedAt: string;
}

export interface AgentRunResult {
  runId: string;
  status: string;
  reply: string;
  stopReason: string;
  steps: number;
  toolCalls?: number;
  toolErrors?: Record<string, number>;
  tokens: number;
  costUsd: number;
  model: string;
  route: string;
  error: string;
  suggestions?: string[];
  suggestionCostUsd?: number;
  connectionName?: string;
  autoCommands?: AgentAutoCommand[];
  ledger?: { steps?: number; toolCalls?: number; tokens?: number; costUsd?: number; durationMs?: number } | null;
  plan?: { id?: string; version?: number; steps?: { id: string; title: string; status: string; dependsOn?: string[]; evidence?: number }[]; counts?: Record<string, number> } | null;
  verification?: { verified: boolean; score: number; message: string; unsupported?: string[] } | null;
  modelReason?: string;
  modelAutomatic?: boolean;
  modelLabel?: string;
  dryRun?: boolean;
  lastSuccessfulStep?: { step: number; tool: string; ok: boolean; at: string } | null;
}

export interface TaskPlanAction {
  tool: string;
  label: string;
  scope: string;
  effect: string;
  rights: string;
  approval: string;
  enabled: boolean;
}

export interface TaskPlanRight {
  scope: string;
  effect: string;
  label: string;
  allowedRoot: string;
}

export interface TaskPlan {
  generatedAt: string;
  kind: string;
  autonomy: boolean;
  dryRun: boolean;
  resumable: boolean;
  promptPreview: string;
  model: { apiModel: string; label: string; provider: string; automatic: boolean; reason: string; error?: boolean };
  estimatedCost: { usd: number; maxUsd: number; promptTokens: number; completionTokens: number; steps: number; free: boolean; note: string };
  budget: {
    weekUsd: number; monthUsd: number; weeklyLimitUsd: number; monthlyLimitUsd: number;
    percentWeek: number; percentMonth: number;
    alerts: { kind: string; level: string; percent: number; message: string }[];
    ok: boolean; error: string;
  };
  actions: TaskPlanAction[];
  rights: TaskPlanRight[];
  warnings: string[];
}

export interface BrowserJournalEntry {
  at: string;
  host: string;
  url: string;
  title: string;
  action: string;
}

export interface BrowserJournalResult {
  entries: BrowserJournalEntry[];
  total: number;
}

export interface BackupDrillStatus {
  at: string;
  name: string;
  ok: boolean;
  checked: number;
  problems: string[];
}

export interface AutoBackupStatus {
  version?: number;
  enabled: boolean;
  intervalHours: number;
  keep: number;
  lastRunAt: string;
  lastSuccessAt: string;
  lastBackup: string;
  lastError: string;
  lastDrill: BackupDrillStatus | null;
  nextDueAt: string;
  history: { at: string; reason: string; ok: boolean; name?: string; error?: string; files?: number; bytes?: number; removed?: number }[];
}

export interface HealthTestCheck {
  ok: boolean;
  label: string;
  detail: string;
}

export interface HealthTestResult {
  at: string;
  ok: boolean;
  results: { write?: HealthTestCheck; web?: HealthTestCheck; browser?: HealthTestCheck };
}

export interface HealthStatus {
  version: string;
  platform: string;
  arch: string;
  activeModels: { id: string; name: string; api_model: string; provider: string }[];
  allowedRoot: string;
  allowedDomains: string[];
  browserEnabled: boolean;
  webEnabled: boolean;
  shellEnabled: boolean;
  autonomyMode: boolean;
  autonomyAllowDangerous: boolean;
  autoBackup: AutoBackupStatus;
  lastBackupTest: BackupDrillStatus | null;
  lastBackup: FullBackup | null;
  browserJournal: { total: number; lastAt: string };
  storageSealed: boolean;
}

export interface ApprovalRequest {
  id: string;
  runId?: string;
  tool: string;
  description: string;
  scope: string;
  effect: string;
  risk: string;
  argsPreview: string;
  createdAt?: string;
}

export interface ScheduleTask {
  id: string;
  title: string;
  prompt: string;
  type: 'once' | 'daily' | 'weekly' | 'interval';
  time: string;
  days: number[];
  intervalMinutes: number;
  at: string;
  autonomous: boolean;
  model: string;
  enabled: boolean;
  nextRunAt: string;
  lastRunAt: string;
  lastStatus: string;
  lastResult: string;
}

export interface ProjectNote {
  id: string;
  text: string;
  scope: string;
  confidence: number;
  sourcePath: string;
  expiresAt: string;
  status: string;
  createdAt: string;
  updatedAt: string;
}

export interface VaultStatus {
  exists: boolean;
  unlocked: boolean;
  lockedUntil: string;
  entries: number;
  file: string;
}

export interface VaultEntry {
  id: string;
  service: string;
  username: string;
  url: string;
  hasPassword: boolean;
  password: string;
  totpEnabled: boolean;
  notes: string;
  createdAt: string;
  updatedAt: string;
}

export interface DocStats {
  available: boolean;
  engine: string;
  root: string;
  files: number;
  chunks: number;
  links?: number;
  updatedAt: string;
}

export interface DocResult {
  path: string;
  title: string;
  chunk: number;
  score: number;
  snippet: string;
  links?: { path: string; title: string; label: string }[];
  backlinks?: { path: string; title: string; label: string }[];
  related?: { path: string; title: string; score: number }[];
}

export interface OcrStatus {
  available: boolean;
  command: string;
  languages: string[];
  hint: string;
}

export interface SnowShotCaptureResult {
  ok: boolean;
  target: 'current_monitor' | 'focused_window';
  path: string;
  relativePath: string;
  bytes: number;
  sha256: string;
  ocrAvailable: boolean;
  text: string;
  chars: number;
  truncated: boolean;
  hint: string;
}

export interface SnowShotOcrResult {
  path: string;
  relativePath: string;
  kind: string;
  engine: 'snow-shot';
  text: string;
  chars: number;
  truncated: boolean;
}

export interface ProposalAction {
  type: string;
  title?: string;
  body?: string;
  path?: string;
  content?: string;
  command?: string;
  cwd?: string;
  timeoutSeconds?: number;
}

export interface Proposal {
  id: string;
  title: string;
  description: string;
  action: ProposalAction;
  status: string;
  runId: string;
  createdAt: string;
  decidedAt: string;
  result: string;
  error: string;
}

export interface EvolutionMetricSummary {
  count: number;
  okRate: number;
  avgCostUsd: number;
  avgTokens?: number;
}

export interface EvolutionMetricGroup {
  before: EvolutionMetricSummary | null;
  after: EvolutionMetricSummary | null;
  status: string;
}

export interface EvolutionMeasurement {
  status?: string;
  evaluatedAt?: string;
  sources?: string[];
  before?: EvolutionMetricSummary | null;
  after?: EvolutionMetricSummary | null;
  byModel?: Record<string, EvolutionMetricGroup>;
  byTask?: Record<string, EvolutionMetricGroup>;
  alert?: string;
  rollbackProposalId?: string;
}

export interface EvolutionProposal {
  id: string;
  kind: string;
  title: string;
  reason: string;
  risk: string;
  action: {
    type: string;
    key?: string;
    value?: number;
    title?: string;
    body?: string;
    tags?: string[];
    operation?: string;
    skillId?: string;
    skill?: { name?: string; title?: string; description?: string; body?: string };
    command?: { name?: string; description?: string; template?: string };
  };
  outcome?: Record<string, unknown>;
  before?: Record<string, unknown>;
  status: string;
  createdAt: string;
  appliedAt?: string;
  rejectedAt?: string;
  rollbackOf?: string;
  rolledBackAt?: string;
  baseline?: EvolutionMetricSummary;
  baselineBreakdown?: {
    byModel?: Record<string, EvolutionMetricSummary>;
    byTask?: Record<string, EvolutionMetricSummary>;
  } | null;
  measurement?: EvolutionMeasurement | null;
  measurementHistory?: EvolutionMeasurement[];
}

export interface EvolutionStatus {
  enabled: boolean;
  proposals: EvolutionProposal[];
  applied: EvolutionProposal[];
  cyclesToday: number;
  maxPerDay: number;
  stats: Record<string, unknown> | null;
}

export interface FullBackup {
  name: string;
  createdAt: string;
  files: number;
  bytes: number;
  brainIncluded: boolean;
  warnings: string[];
}

export interface TraceSummary {
  id: string;
  task: string;
  kind: string;
  model: string;
  status: string;
  interrupted: boolean;
  startedAt: string;
  finishedAt: string;
  toolCalls: number;
  result: string;
  size: number;
}

export interface TraceEvent {
  seq: number;
  ts: string;
  type: string;
  [key: string]: unknown;
}

export interface TraceDetail {
  id: string;
  task: string;
  kind: string;
  model: string;
  startedAt: string;
  finishedAt: string;
  status: string;
  result: string;
  events: TraceEvent[];
  toolCalls: TraceEvent[];
  timings?: import('./types-freefall').FreefallTimingSummary;
  interrupted: boolean;
}

export interface AuditEvent {
  ts: string;
  type: string;
  tool?: string;
  runId?: string;
  reason?: string;
  [key: string]: unknown;
}

export interface MetricRecord {
  id: string;
  kind: string;
  ok: boolean;
  status: string;
  model: string;
  duration_ms: number;
  tokens: number;
  calls: number;
  tool_calls: number;
  context_folds: number;
  created_at: string;
}

export interface MetricsPayload {
  records: MetricRecord[];
  summary: {
    total: number;
    failed: number;
    failureRate: number;
    tokens: number;
    calls: number;
    tool_calls: number;
    avg_duration_ms: number;
    models: string[];
  };
  anomalies: { code: string; level: string; message: string; tool?: string }[];
}

export interface BudgetSummary {
  ok: boolean;
  error: string;
  weekKey: string;
  monthKey: string;
  weekUsd: number;
  monthUsd: number;
  weeklyLimitUsd: number;
  monthlyLimitUsd: number;
  weekRemainingUsd: number | null;
  monthRemainingUsd: number | null;
  percentWeek: number;
  percentMonth: number;
  localTokensWeek?: number;
  localTokensMonth?: number;
  localTokens?: {
    week: { promptTokens: number; completionTokens: number; tokens: number };
    month: { promptTokens: number; completionTokens: number; tokens: number };
  };
  recent: { at: string; costUsd: number; providerId: string; model: string; kind: string }[];
}

export interface RouteStatus {
  configured: boolean;
  count: number;
  routes: { id: string; label: string; provider: string; baseUrl: string; model: string; primary: boolean; allowNoKey?: boolean; hasKey: boolean; keyHint: string }[];
}

export interface AutonomyStatus {
  enabled: boolean;
  allowDangerous: boolean;
  maxPerDay: number;
  cyclesToday: number;
  current: {
    id: string; goal: string; status: string; cycle: number; maxCycles: number; lastReply: string; lastRunId: string; updatedAt: string; stopReason?: string; error?: string;
  } | null;
  history: { id: string; goal: string; status: string; cycles: number; lastReply: string; finishedAt: string }[];
}

export interface NotificationItem {
  id: string;
  title: string;
  body: string;
  level: string;
  source: string;
  createdAt: string;
  desktop: boolean;
}

export interface InstinctRow {
  id: string;
  scope: string;
  trigger: string;
  action: string;
  confidence: number;
  support: number;
  evidence: Record<string, unknown>;
  source: string;
  createdAt: string;
  updatedAt: string;
  lastSeenAt: string;
}

export interface InstinctStatus {
  observerEnabled: boolean;
  scope: { fingerprint: string; label: string } | null;
  project: InstinctRow[];
  global: InstinctRow[];
  limits: { maxPerScope: number; retentionDays: number };
}

export interface InstinctScanResult {
  enabled: boolean;
  skipped?: string;
  added: InstinctRow[];
  updated: InstinctRow[];
  total?: number;
  message: string;
}

export interface InstinctObserveResult {
  added: InstinctRow[];
  updated: InstinctRow[];
  skipped?: string;
  costUsd: number;
  tokens: number;
  model: string;
  message: string;
}

export interface EvalScenario {
  id: string;
  name: string;
  prompt: string;
  mustContain: string;
  mustContainAll?: string[];
  mustNotContain: string;
  minChars: number;
  builtin?: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface EvalAttempt {
  ok: boolean;
  reply: string;
  error?: string;
  rulePass?: boolean;
  ruleReason?: string;
  judgePass?: boolean | null;
  judgeScore?: number | null;
  latencyMs?: number;
  costUsd?: number;
  tokens?: number;
}

export interface EvalReport {
  id: string;
  at: string;
  proposalId: string;
  candidateTitle: string;
  attempts: number;
  maxBudgetUsd: number;
  results: { scenarioId: string; name: string; attempts: EvalAttempt[]; passCount: number; passAtK: boolean; passPowerK: boolean; costUsd: number }[];
  summary: {
    passAtK: number;
    passPowerK: number;
    costUsd: number;
    tokens: number;
    calls: number;
    durationMs: number;
    avgLatencyMs: number;
    judgeUsed: boolean;
  };
  stopped: string;
}

export interface EvalStatus {
  scenarios: EvalScenario[];
  reports: EvalReport[];
  limits: { maxScenarios: number; maxAttempts: number; maxScenariosPerRun: number; maxBudgetUsd: number };
}

export interface SkillReviewFinding {
  code: string;
  severity: string;
  message: string;
}

export interface SkillReviewItem {
  kind: 'skill' | 'command';
  id: string;
  name: string;
  title: string;
  description: string;
  status: string;
  version: number;
  chars: number;
  maxChars: number;
  usage: { count: number; lastAt: string };
  measured: boolean;
  findings: SkillReviewFinding[];
  recommendation: 'keep' | 'improve' | 'merge' | 'archive';
  mergeInto: { kind: string; id: string; name: string; similarity: number } | null;
  summary: string;
  llm?: { recommendation: string; reason: string };
}

export interface SkillReviewReport {
  generatedAt: string;
  items: SkillReviewItem[];
  counts: { keep: number; improve: number; merge: number; archive: number };
  summary: string;
}

export interface SkillReviewLlmResult extends SkillReviewReport {
  llm: {
    at: string;
    costUsd: number;
    model: string;
    skipped: string;
    suggestions: { kind: string; id: string; recommendation: string; reason: string }[];
    message: string;
  };
}

export interface CheckpointEntry {
  id: string;
  runId: string;
  at: string;
  step: number;
  objective: string;
  facts: string[];
  filesTouched: string[];
  nextStep: string;
  tokens: number;
  budgetTokens: number;
  ratio: number;
  source: string;
}

export interface CrossReviewResult {
  id: string;
  kind: string;
  targetId: string;
  title: string;
  bothPassed: boolean;
  approved: boolean;
  requiresHuman: boolean;
  escalated: boolean;
  safetySensitive: boolean;
  contentFlagged: boolean;
  sameModel: boolean;
  rounds: { round: number; bothPassed: boolean; revised?: boolean; reviews: { role: string; model: string; pass: boolean; score: number; issues: string[]; summary: string; error?: string; costUsd: number }[] }[];
  costUsd: number;
  calls: number;
  tokens: number;
  models: string[];
  stopped: string;
  revised: boolean;
  revisedContent: string;
  message: string;
}

export interface EccItem {
  id: string;
  kind: 'skill' | 'command';
  file: string;
  name: string;
  title: string;
  description: string;
  chars: number;
  maxChars: number;
  valid: boolean;
  error: string;
  findings: string[];
}

export interface LibraryCard {
  id: string;
  title: string;
  description: string;
  file: string;
  chars: number;
  entries?: number;
  heading?: string;
}

export interface LibraryPackInfo {
  id: string;
  title: string;
  repository: string;
  commit: string;
  importedAt: string;
  license: string;
  licenseUrl: string;
  attribution: string;
  cards: LibraryCard[];
  sources: { file: string; title: string; description: string }[];
  destination: string;
  vaultFolder: string;
  installed: boolean;
}

export interface LibraryInstallResult {
  ok: boolean;
  installed: boolean;
  destination: string;
  files: number;
  cards: number;
  notes: string[];
  vaultFolder: string;
  app: { imported: { kind: string; id: string; name: string }[]; skipped: { kind: string; name: string; reason: string }[] };
  index: { root: string; files: number; chunks: number; skipped: number; updatedAt: string } | null;
  warnings: string[];
  attribution: string;
}

export * from './types-extra-models';

export interface DesignPassport {
  id: string;
  name: string;
  version: string;
  owner: string;
  maturity: string;
  canvas: string;
  renderer: string;
  license: string;
  source: string;
  referenceHash: string;
  model: string;
  decisions: string[];
  limits: string[];
  proofs: string[];
  storage: 'artifact' | 'obsidian';
  notePath: string;
  createdAt: string;
}

export interface DesignPassportList {
  items: DesignPassport[];
  total: number;
  matched: number;
  obsidianEnabled: boolean;
  limits: { maxPassports: number };
}

export interface DesignVisualScenarioResult {
  created: boolean;
  scenario: EvalScenario;
}

export interface StickmanScenarioResult {
  created: boolean;
  scenario: EvalScenario;
}

export interface EccCatalog {
  license: string;
  attribution: string;
  items: EccItem[];
  limits: { maxSkills: number; maxCommands: number; maxSkillChars: number; maxCommandChars: number; maxImportItems: number };
}

export interface EccImportResult {
  imported: { kind: string; id: string; name: string }[];
  skipped: { kind: string; name: string; reason: string }[];
  errors: { id: string; kind?: string; name?: string; error: string }[];
  attribution: string;
}
