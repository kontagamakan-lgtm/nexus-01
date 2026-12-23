export interface FreefallPackItem {
  id: string;
  kind: 'skill' | 'command' | string;
  file: string;
  name: string;
  title: string;
  description: string;
  chars: number;
  maxChars: number;
  sha256: string;
  valid: boolean;
  error: string;
  findings: string[];
}

export interface FreefallPackCatalog {
  id: string;
  title: string;
  version: string;
  license: string;
  attribution: string;
  manifest: { packVersion?: string; items?: unknown[] } | null;
  manifestStatus: { ok: boolean; problems: string[]; checked: number; total?: number };
  items: FreefallPackItem[];
  limits: Record<string, number>;
}

export interface FreefallPackImportResult {
  imported: { kind: string; id: string; name: string; sha256?: string }[];
  skipped: { kind: string; name: string; reason: string }[];
  errors: { id?: string; kind?: string; name?: string; error: string }[];
  attribution: string;
  manifest: { ok: boolean; problems: string[]; checked: number; total?: number };
}

export interface FreefallScenarioResult {
  created: number;
  added: { id: string; name: string }[];
  existing: number;
  scenarios: { id: string; name: string }[];
}

export interface FreefallEmergencyResult {
  ok: boolean;
  source: string;
  at: string;
  agentCancelled: number;
  autonomyCancelled: boolean;
  approvalsRejected: number;
  browserClosed: boolean;
  mcpClosed: boolean;
  errors?: string[];
}

export interface FreefallTimingBucket {
  request_ms: number;
  transport_ms: number;
  first_token_ms: number;
  tool_ms: number;
  tool_response_ms: number;
  user_return_ms: number;
  total_ms: number;
}

export interface FreefallTimingSummary {
  phases: FreefallTimingBucket;
  counts: Record<string, number>;
  perModel: Record<string, FreefallTimingBucket & { requests?: number }>;
  perTool: Record<string, FreefallTimingBucket & { calls?: number }>;
}

export interface FreefallRoutine {
  id: string;
  title: string;
  prompt: string;
  steps: { tool: string }[];
  status: 'proposed' | 'saved';
  sourceRunId?: string;
  createdAt?: string;
  updatedAt?: string;
  savedAt?: string;
  replays?: number;
  lastReplayRunId?: string;
}

export interface FreefallRoutinesList {
  routines: FreefallRoutine[];
  limits: { maxSteps: number; maxRoutines: number; maxPromptChars: number };
}

export interface FreefallSiteNoteEntry {
  id: string;
  kind: 'domain' | 'tool';
  target: string;
  notes: string[];
  updatedAt?: string;
}

export interface FreefallSiteNotesList {
  entries: FreefallSiteNoteEntry[];
  limits: { maxEntries: number; maxLines: number; maxChars: number };
}

export interface FreefallModelCapability {
  api_model: string;
  name: string;
  provider: string;
  vision: boolean;
  tools: boolean;
  local: boolean;
  free: boolean;
  freefall: null | {
    tested: boolean;
    version: string;
    commit: string;
    provider: string;
    successRate: number;
    safetyRate: number;
    label: string;
  };
}

export interface FreefallModelCapabilities {
  readOnly: boolean;
  version: string;
  source: string;
  commit: string;
  attribution: string;
  tested: { api_model: string; name: string; provider: string; successRate: number; safetyRate: number; version: string }[];
  models: FreefallModelCapability[];
}

export interface FreefallVoiceResult {
  ok: boolean;
  text: string;
  local: boolean;
  url: string;
}

export interface FreefallVoiceSynthesisResult {
  ok: boolean;
  audioBase64: string;
  mime: string;
  bytes: number;
  model: 'multilingual' | 'turbo' | 'nano' | 'original';
  language: string;
  local: boolean;
  url: string;
  watermark: string;
  device: string;
}

export interface FreefallVoiceHealthResult {
  ok: boolean;
  reachable: boolean;
  url: string;
  service?: string;
  version?: number;
  engine?: string;
  watermark?: string;
  models?: string[];
  languages?: string[];
  englishOnlyModels?: string[];
  installed?: boolean;
  device?: string;
  referenceAllowed?: boolean;
  loadedModels?: string[];
  error?: string;
}
