export type Specialty = 'code' | 'math' | 'analyse' | 'creatif' | 'general';
export type ModelStatus = 'active' | 'inactive' | 'quarantine';
export type ScoreSource = 'juge' | 'heuristique';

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
  usage: DailyUsage;
  onboardingDone: boolean;
}

export interface MemoryStatus {
  installed: boolean;
  enabled: boolean;
  vault: string;
  notes: number;
  defaultVault: string;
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
