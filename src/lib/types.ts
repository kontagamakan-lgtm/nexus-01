export type Specialty = 'code' | 'math' | 'analyse' | 'creatif' | 'general';
export type ModelStatus = 'active' | 'inactive' | 'quarantine';
export type ScoreSource = 'juge' | 'heuristique' | 'geometrique';

export interface GeometricPartMeasurement {
  name: string;
  watertight: boolean;
  dimensions: number[] | null;
  volume: number | null;
  defects: string[];
}

export interface GeometricMeasurement {
  scriptFound: boolean;
  evaluated: boolean;
  unit: string;
  watertight: boolean;
  dimensions: number[] | null;
  dimensionsByPart: { name: string; dimensions: number[] | null }[];
  parts: GeometricPartMeasurement[];
  defects: string[];
  warnings: string[];
  error: string;
  targetDimensions: number[] | null;
  dimensionError: number | null;
  score: number;
}

export interface ModelRow {
  id: string;
  name: string;
  provider: string;
  api_model: string;
  specialty: Specialty;
  status: ModelStatus;
  weight: number;
  temperature: number;
  tasks_completed: number;
  successes: number;
  avg_score: number;
  color: string;
  created_at: string;
}

export interface ModelResult {
  model_id: string;
  name: string;
  provider: string;
  color: string;
  score: number;
  latency_ms: number;
  tokens: number;
  output: string;
  error: string | null;
  judge_model: string;
  score_source: ScoreSource;
  chosen?: boolean;
  failed?: boolean;
  geometric?: GeometricMeasurement;
}

export interface TaskRow {
  id: string;
  prompt: string;
  category: string;
  status: string;
  best_model: string;
  consensus_response: string;
  scores: ModelResult[];
  duration_ms: number;
  generation: number;
  judge_model: string;
  score_source: ScoreSource;
  error_count: number;
  failures: { name: string; error: string }[];
  comparison_mode?: string;
  target_dimensions?: number[] | null;
  created_at: string;
}

export interface RunResult {
  task: TaskRow;
  results: ModelResult[];
  category: string;
  ranking_note: string;
  stopped?: boolean;
}

export interface ChatMessage {
  id: string;
  conversation_id: string;
  role: 'user' | 'agent';
  content: string;
  author: string;
  scores?: ModelResult[];
  judge_model?: string;
  score_source?: ScoreSource;
  comparison_mode?: string;
  target_dimensions?: number[] | null;
  created_at: string;
}

export interface Mutation {
  type: string;
  model?: string;
  detail: string;
  impact: number;
}

export interface GenerationRow {
  id: string;
  generation: number;
  fitness: number;
  mutations: Mutation[];
  population: number;
  created_at: string;
}

export interface EventRow {
  id: string;
  type: string;
  description: string;
  impact: number;
  generation: number;
  model?: string;
  created_at: string;
}

export interface Genome {
  mutation_rate: number;
  crossover_rate: number;
  selection: string;
  exploration: number;
  [key: string]: unknown;
}

export interface AgentState {
  name: string;
  generation: number;
  fitness: number;
  tasks_processed: number;
  genome: Genome;
  updated_at: string;
}

export interface DailyUsage {
  date: string;
  calls: number;
  tokens: number;
}

export interface ProviderView {
  id: string;
  name: string;
  baseUrl: string;
  model: string;
  enabled: boolean;
  local?: boolean;
  priceInputPerM?: number;
  priceOutputPerM?: number;
  hasKey: boolean;
  keyHint: string;
}

export interface ProviderInput {
  id?: string;
  name: string;
  baseUrl: string;
  model: string;
  enabled: boolean;
  local?: boolean;
  priceInputPerM?: number;
  priceOutputPerM?: number;
  apiKey?: string;
  clearKey?: boolean;
}

export interface SettingsView {
  baseUrl: string;
  hasKey: boolean;
  keyHint: string;
  judgeModel: string;
  autoJudge: boolean;
  maxParallel: number;
  timeoutMs: number;
  dailyCallLimit: number;
  dailyTokenLimit: number;
  expertMode: boolean;
  obsidianEnabled: boolean;
  obsidianVault: string;
  brainLimitMb: number;
  allowedRoot: string;
  webEnabled: boolean;
  browserEnabled: boolean;
  browserAllowedDomains: string;
  shellEnabled: boolean;
  agentModel: string;
  agentMaxSteps: number;
  contextBudgetTokens: number;
  contextControlEnabled: boolean;
  suggestionsEnabled: boolean;
  weeklyBudgetUsd: number;
  monthlyBudgetUsd: number;
  priceInputPerM: number;
  priceOutputPerM: number;
  evolutionEnabled: boolean;
  evolutionMaxCyclesPerDay: number;
  notifyDesktop: boolean;
  autonomyMode: boolean;
  autonomyAllowDangerous: boolean;
  autonomyMaxCyclesPerDay: number;
  providers: ProviderView[];
  magnitudeBaseUrl: string;
  magnitudeAutoStart: boolean;
  hasMagnitudeKey: boolean;
  magnitudeKeyHint: string;
  magnitudePinnedVersion: string;
  scultaEnabled: boolean;
  scultaPrintEnabled: boolean;
  scultaUnit: string;
  scultaPrinter: string;
  scultaMaterial: string;
  mcpServers: string;
  usage: DailyUsage;
  onboardingDone: boolean;
}

export interface MemoryStatus {
  installed: boolean;
  enabled: boolean;
  vault: string;
  notes: number;
  defaultVault: string;
  usedBytes: number;
  limitMb: number;
  limitBytes: number;
  full: boolean;
}

export interface MemoryPickResult {
  canceled: boolean;
  vault?: string;
}

export interface StorageStatus {
  locked: boolean;
  reason: string;
  file: string | null;
  writeError: { message: string; at: string } | null;
}

export interface MemoryWriteError {
  scope: string;
  message: string;
  at: string;
}

export interface StatsPayload {
  state: AgentState;
  models: ModelRow[];
  generations: GenerationRow[];
  events: EventRow[];
  taskCount: number;
  chatCount: number;
  usage: DailyUsage;
  settings: SettingsView;
  storage: StorageStatus;
}

export interface LiveAnswer {
  model_id: string;
  name: string;
  color: string;
  text: string;
}

export interface StreamDelta {
  runId: string;
  model_id: string;
  name: string;
  provider: string;
  color: string;
  delta: string;
}

export interface AppInfo {
  version: string;
  platform: string;
  electron: string;
  chrome: string;
  node: string;
  dataFile: string;
  logFile: string;
}

export interface SettingsPatch {
  baseUrl?: string;
  apiKey?: string;
  judgeModel?: string;
  autoJudge?: boolean;
  maxParallel?: number;
  timeoutMs?: number;
  dailyCallLimit?: number;
  dailyTokenLimit?: number;
  expertMode?: boolean;
  obsidianEnabled?: boolean;
  obsidianVault?: string;
  obsidianPrompted?: boolean;
  brainLimitMb?: number;
  allowedRoot?: string;
  webEnabled?: boolean;
  browserEnabled?: boolean;
  browserAllowedDomains?: string;
  shellEnabled?: boolean;
  agentModel?: string;
  agentMaxSteps?: number;
  contextBudgetTokens?: number;
  contextControlEnabled?: boolean;
  suggestionsEnabled?: boolean;
  weeklyBudgetUsd?: number;
  monthlyBudgetUsd?: number;
  priceInputPerM?: number;
  priceOutputPerM?: number;
  evolutionEnabled?: boolean;
  evolutionMaxCyclesPerDay?: number;
  notifyDesktop?: boolean;
  autonomyMode?: boolean;
  autonomyAllowDangerous?: boolean;
  autonomyMaxCyclesPerDay?: number;
  providers?: ProviderInput[];
  magnitudeBaseUrl?: string;
  magnitudeAutoStart?: boolean;
  magnitudeRemoteKey?: string;
  clearMagnitudeKey?: boolean;
  magnitudePinnedVersion?: string;
  scultaEnabled?: boolean;
  scultaPrintEnabled?: boolean;
  scultaUnit?: string;
  scultaPrinter?: string;
  scultaMaterial?: string;
  mcpServers?: string;
  onboardingDone?: boolean;
}

export interface SetupModelPreset {
  name: string;
  provider: string;
  api_model: string;
  specialty: Specialty;
  temperature: number;
}

export interface ConnectionTest {
  models: string[];
  warning?: string;
}

export interface MagnitudeLogLine {
  at: string;
  line: string;
}

export interface MagnitudeStatus {
  installed: boolean;
  engineReady: boolean;
  healthStatus: number;
  healthError: string;
  owned: boolean;
  pid: number | null;
  baseUrl: string;
  remote: boolean;
  plainHttpRemote: boolean;
  autoStart: boolean;
  apiKeyHint: string;
  models: string[];
  modelsError: string;
  cliStatus: Record<string, unknown> | null;
  pinnedVersion: string;
  logs: MagnitudeLogLine[];
  lastError: string;
}

export interface MagnitudeMemorySetPayload {
  ramMax?: string;
  ramReserve?: string;
  vramMax?: string;
  vramReserve?: string;
  device?: string;
}

export interface MagnitudeAction {
  ok?: boolean;
  data?: unknown;
  output?: string;
  command?: string[];
  action?: { started?: boolean; ready?: boolean; owned?: boolean; error?: string; stopped?: boolean; reason?: string };
}

export interface MagnitudeParallel {
  recommended: number;
  vramGB: number | null;
  ramGB: number | null;
  reason: string;
  warning: string;
}

export interface MagnitudeRecommendation {
  ok: boolean;
  raw: unknown;
  models: unknown[];
  parallel: MagnitudeParallel;
  warning: string;
}

export interface MagnitudeDiagnostic {
  text: string;
  status: MagnitudeStatus;
}

export interface ScultaStatus {
  enabled: boolean;
  installed: boolean;
  version: string;
  bin: string;
  printInstalled: boolean;
  printVersion: string;
  printBin: string;
  printEnabled: boolean;
  unit: string;
  printer: string;
  material: string;
  allowedRoot: string;
  toolsReady: boolean;
  printToolsReady: boolean;
  logs: { at: string; line: string }[];
  lastError: string;
}

export interface ScultaStudioResult {
  ok: boolean;
  unit: string;
  elapsedMs: number | null;
  parts: Record<string, Record<string, unknown>>;
  diff: string;
  warnings: string[];
  text: string;
  previewDataUrl: string;
  blueprintDataUrl: string;
  command?: string[];
}

export interface ScultaBrainResult {
  written: boolean;
  reason?: string;
  title?: string;
  path?: string;
  scriptPath?: string;
  previewPath?: string;
  blueprintPath?: string;
  folder?: string;
}

export interface ScultaLibraryEntry {
  id: string;
  title: string;
  format: string;
  path: string;
  bytes: number;
  sha256: string;
  runId: string;
  source: string;
  previewDataUrl: string;
  brainPath: string;
  createdAt: string;
}

export interface ScultaExportResult {
  ok: boolean;
  path: string;
  format: string;
  bytes: number;
  sha256: string;
  unit?: string;
  library?: ScultaLibraryEntry | null;
  brain?: ScultaBrainResult;
}

export interface ScultaPrintMaterialColor {
  id: string;
  color: string | null;
}

export interface ScultaPrintProfiles {
  ok: boolean;
  version: string;
  printers: Record<string, unknown>[];
  materials: Record<string, unknown>[];
  heatInserts: Record<string, unknown>[];
}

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

export interface AgentEvent {
  type: string;
  runId?: string;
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
  ledger?: { steps?: number; toolCalls?: number; tokens?: number; costUsd?: number; durationMs?: number } | null;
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
  updatedAt: string;
}

export interface DocResult {
  path: string;
  title: string;
  chunk: number;
  score: number;
  snippet: string;
}

export interface OcrStatus {
  available: boolean;
  command: string;
  languages: string[];
  hint: string;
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
  baseline?: { count: number; okRate: number; avgCostUsd: number; avgTokens: number };
  measurement?: Record<string, unknown> | null;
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
  routes: { id: string; label: string; provider: string; baseUrl: string; model: string; primary: boolean; hasKey: boolean; keyHint: string }[];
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
