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

export type ChatAttachmentKind = 'file' | 'folder' | 'software';

export interface ChatAttachment {
  id: string;
  kind: ChatAttachmentKind;
  name: string;
  path?: string;
  size?: number;
  label?: string;
}

export interface ChatMessage {
  id: string;
  conversation_id: string;
  role: 'user' | 'agent';
  content: string;
  author: string;
  attachments?: ChatAttachment[];
  scores?: ModelResult[];
  judge_model?: string;
  score_source?: ScoreSource;
  comparison_mode?: string;
  target_dimensions?: number[] | null;
  skill_name?: string;
  skill_title?: string;
  model_id?: string;
  model_name?: string;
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
  allowNoKey?: boolean;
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
  allowNoKey?: boolean;
  local?: boolean;
  priceInputPerM?: number;
  priceOutputPerM?: number;
  apiKey?: string;
  clearKey?: boolean;
}

export interface SettingsView {
  baseUrl: string;
  allowNoKey: boolean;
  hasKey: boolean;
  keyHint: string;
  judgeModel: string;
  judgePassThreshold: number;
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
  instinctObserverEnabled: boolean;
  weeklyBudgetUsd: number;
  monthlyBudgetUsd: number;
  priceInputPerM: number;
  priceOutputPerM: number;
  evolutionEnabled: boolean;
  evolutionMaxCyclesPerDay: number;
  vaccineLoopEnabled: boolean;
  scopeGuardMode: 'off' | 'observe' | 'enforce';
  riskGateMode: 'off' | 'advise' | 'block';
  voiceSttUrl: string;
  voiceSttEnabled: boolean;
  voiceTtsEnabled: boolean;
  voiceTtsEngine: 'system' | 'chatterbox';
  voiceChatterboxUrl: string;
  voiceChatterboxModel: 'multilingual' | 'turbo' | 'nano' | 'original';
  voiceChatterboxLanguage: string;
  voiceChatterboxExaggeration: number;
  voiceChatterboxCfgWeight: number;
  voiceChatterboxTemperature: number;
  voiceChatterboxReferencePath: string;
  voiceChatterboxCloningConsent: boolean;
  voiceChatterboxAutoFallback: boolean;
  auditHmacEnabled: boolean;
  conclusionVerifierEnabled: boolean;
  skillGraphEnabled: boolean;
  modelProfile: '' | 'eco' | 'max' | 'test';
  notifyDesktop: boolean;
  autonomyMode: boolean;
  autonomyAllowDangerous: boolean;
  autonomyMaxCyclesPerDay: number;
  autoBackupEnabled: boolean;
  autoBackupIntervalHours: number;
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
  hexGlossary: string;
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
  allowNoKey?: boolean;
  judgeModel?: string;
  judgePassThreshold?: number;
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
  instinctObserverEnabled?: boolean;
  weeklyBudgetUsd?: number;
  monthlyBudgetUsd?: number;
  priceInputPerM?: number;
  priceOutputPerM?: number;
  evolutionEnabled?: boolean;
  evolutionMaxCyclesPerDay?: number;
  vaccineLoopEnabled?: boolean;
  scopeGuardMode?: 'off' | 'observe' | 'enforce';
  riskGateMode?: 'off' | 'advise' | 'block';
  voiceSttUrl?: string;
  voiceSttEnabled?: boolean;
  voiceTtsEnabled?: boolean;
  voiceTtsEngine?: 'system' | 'chatterbox';
  voiceChatterboxUrl?: string;
  voiceChatterboxModel?: 'multilingual' | 'turbo' | 'nano' | 'original';
  voiceChatterboxLanguage?: string;
  voiceChatterboxExaggeration?: number;
  voiceChatterboxCfgWeight?: number;
  voiceChatterboxTemperature?: number;
  voiceChatterboxReferencePath?: string;
  voiceChatterboxCloningConsent?: boolean;
  voiceChatterboxAutoFallback?: boolean;
  auditHmacEnabled?: boolean;
  conclusionVerifierEnabled?: boolean;
  skillGraphEnabled?: boolean;
  modelProfile?: '' | 'eco' | 'max' | 'test';
  notifyDesktop?: boolean;
  autonomyMode?: boolean;
  autonomyAllowDangerous?: boolean;
  autonomyMaxCyclesPerDay?: number;
  autoBackupEnabled?: boolean;
  autoBackupIntervalHours?: number;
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
  hexGlossary?: string;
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
  filtered?: number;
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
  modelDataUrl: string;
  modelBytes: number;
  modelSha256: string;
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

export interface HexModelInfo {
  id: string;
  name: string;
  installed: boolean;
}

export interface HexMeetingState {
  state: string;
  id: string;
  title: string;
  elapsedSeconds: number;
}

export interface HexStatus {
  installed: boolean;
  ready: boolean;
  running: boolean;
  state: string;
  label: string;
  version: string;
  binary: string;
  model: HexModelInfo | null;
  meeting: HexMeetingState | null;
  readOnly: boolean;
  meetingControl: boolean;
  message: string;
}

export interface HexDiagnostic extends HexStatus {
  text: string;
}

export interface HexMeetingSummary {
  id: string;
  title: string;
  timestampMs: number;
  durationMs: number;
  application: string;
  status: string;
  inProgress: boolean;
  transcriptSource: string;
  warnings: string[];
}

export interface HexMeetingList {
  version: number;
  meetings: HexMeetingSummary[];
  total: number;
  skipped: number;
  truncated: boolean;
}

export interface HexBrainResult {
  written: boolean;
  reason?: string;
  title?: string;
  path?: string;
  folder?: string;
}

export interface HexIndexStats {
  root: string;
  files: number;
  chunks: number;
  skipped: number;
  updatedAt: string;
}

export interface HexImportResult {
  imported: boolean;
  duplicate?: boolean;
  id?: string;
  title?: string;
  path: string;
  relativePath: string;
  bytes?: number;
  entries?: number;
  chapters?: number;
  truncated?: boolean;
  indexed: boolean;
  index?: HexIndexStats | null;
  brain?: HexBrainResult | null;
  warnings: string[];
}

export interface HexSubtitleResult {
  ok: boolean;
  id: string;
  format: string;
  path: string;
  relativePath: string;
  bytes: number;
  chars: number;
}

export interface HexTranscribeResult {
  ok: boolean;
  path: string;
  relativePath: string;
  chars: number;
  truncated: boolean;
  text: string;
  durationMs: number;
}

export interface HexSaveTranscriptResult {
  ok: boolean;
  kind: string;
  title: string;
  path: string;
  relativePath: string;
  bytes: number;
  chars: number;
  indexed: boolean;
  index?: HexIndexStats | null;
  brain?: HexBrainResult | null;
  warnings: string[];
}

export interface HexDictationResult {
  ok: boolean;
  text: string;
  chars: number;
  truncated: boolean;
}

export interface HexVocabularyResult {
  ok: boolean;
  path: string;
  relativePath: string;
  format: string;
  version: number;
  terms: number;
  skipped: number;
  bytes: number;
  preview: { term: string; soundsLike?: string[] }[];
}

export interface HexHistoryEntry {
  id: string;
  timestamp_ms: number;
  application: string;
  mode: string;
  kind: string;
  final_text: string;
  truncated: boolean;
  recording: boolean;
}

export interface HexHistoryPreview {
  version: number;
  retention: string;
  entries: HexHistoryEntry[];
  total: number;
  truncated: boolean;
}

export interface HexHistoryImportRow {
  id: string;
  title?: string;
  path?: string;
  relativePath: string;
  bytes?: number;
  truncated?: boolean;
  brain?: HexBrainResult | null;
}

export interface HexHistoryImportResult {
  ok: boolean;
  imported: HexHistoryImportRow[];
  duplicates: { id: string; relativePath: string }[];
  errors: { id: string; error: string }[];
  warnings: string[];
  indexed: boolean;
  index?: HexIndexStats | null;
}

export interface HexAnnotationImage {
  relativePath: string;
  bytes: number;
  text: string;
  chars: number;
  error: string;
}

export interface HexAnnotationPreview {
  ok: boolean;
  path: string;
  relativePath: string;
  title: string;
  summary: string;
  summaryTruncated: boolean;
  annotationKeys: string[];
  annotationFacts: string[];
  annotationVersion: number;
  manifestBytes: number;
  images: HexAnnotationImage[];
  imageCount: number;
  ocrAvailable: boolean;
  ocrHint: string;
  ocrChars: number;
  warnings: string[];
}

export interface HexAnnotationImportResult {
  ok: boolean;
  imported: boolean;
  title: string;
  path: string;
  relativePath: string;
  bytes: number;
  images: number;
  ocrChars: number;
  ocrAvailable: boolean;
  indexed: boolean;
  index?: HexIndexStats | null;
  brain?: HexBrainResult | null;
  warnings: string[];
}

