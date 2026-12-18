export const CAT_LABELS: Record<string, string> = {
  code: 'Code',
  math: 'Mathématiques',
  analyse: 'Analyse',
  creatif: 'Créatif',
  general: 'Général',
};

export const CAT_COLORS: Record<string, string> = {
  code: '#fbbf24',
  math: '#60a5fa',
  analyse: '#22d3ee',
  creatif: '#f472b6',
  general: '#94a3b8',
};

export const STATUS_LABELS: Record<string, string> = {
  active: 'Actif',
  inactive: 'Inactif',
  quarantine: 'Quarantaine',
};

export const MUT_COLORS: Record<string, string> = {
  mutation: '#22d3ee',
  recombinaison: '#2dd4bf',
  crossover: '#2dd4bf',
  extinction: '#fb7185',
  genesis: '#a3e635',
  generation: '#94a3b8',
  meta: '#fbbf24',
  exploration: '#34d399',
  selection: '#60a5fa',
  task: '#34d399',
  cad: '#22d3ee',
};

export const SELECTION_LABELS: Record<string, string> = {
  tournament: 'Tournoi',
  softmax: 'Softmax',
  elitiste: 'Élitiste',
};

export const SPECIALTIES = ['code', 'math', 'analyse', 'creatif', 'general'] as const;

export const PROVIDERS: { label: string; baseUrl: string; local?: boolean; defaultKey?: string }[] = [
  { label: 'OpenAI', baseUrl: 'https://api.openai.com/v1' },
  { label: 'OpenRouter', baseUrl: 'https://openrouter.ai/api/v1' },
  { label: 'Groq', baseUrl: 'https://api.groq.com/openai/v1' },
  { label: 'Mistral AI', baseUrl: 'https://api.mistral.ai/v1' },
  {
    label: 'Magnitude (local)',
    baseUrl: 'http://127.0.0.1:10100/inference/v1',
    local: true,
    defaultKey: 'magnitude-local',
  },
  { label: 'Ollama (local)', baseUrl: 'http://127.0.0.1:11434/v1' },
  { label: 'Autre service', baseUrl: '' },
];

export const SCORE_SOURCE_LABELS: Record<string, string> = {
  juge: 'Classé par un modèle juge',
  heuristique: 'Estimé par latence et longueur',
  geometrique: 'Mesuré par la géométrie Sculta',
};

export const BRAIN_MIN_MB = 1;
export const BRAIN_MAX_MB = 1048576;
export const BRAIN_DEFAULT_MB = 500;
export type BrainUnit = 'Mo' | 'Go';
export const BRAIN_PRESETS: { mb: number; label: string; value: string; unit: BrainUnit }[] = [
  { mb: 200, label: '200 Mo', value: '200', unit: 'Mo' },
  { mb: 500, label: '500 Mo', value: '500', unit: 'Mo' },
  { mb: 1024, label: '1 Go', value: '1', unit: 'Go' },
  { mb: 2048, label: '2 Go', value: '2', unit: 'Go' },
  { mb: 5120, label: '5 Go', value: '5', unit: 'Go' },
];

export function parseBrainSize(value: string, unit: BrainUnit): number | null {
  const number = Number(String(value).trim().replace(',', '.'));
  if (!Number.isFinite(number) || number <= 0) return null;
  const mb = Math.round(number * (unit === 'Go' ? 1024 : 1));
  if (mb < BRAIN_MIN_MB || mb > BRAIN_MAX_MB) return null;
  return mb;
}

export function brainSizeParts(limitMb: number): { value: string; unit: BrainUnit } {
  if (limitMb >= 1024 && limitMb % 1024 === 0) {
    return { value: String(limitMb / 1024), unit: 'Go' };
  }
  return { value: String(limitMb), unit: 'Mo' };
}

export function formatBrainSize(limitMb: number): string {
  if (!Number.isFinite(limitMb) || limitMb <= 0) return '0 Mo';
  if (limitMb >= 1024) {
    return `${(limitMb / 1024).toLocaleString('fr-FR', { maximumFractionDigits: 2 })} Go`;
  }
  return `${Math.round(limitMb)} Mo`;
}

export function formatBytes(bytes: number): string {
  const value = Math.max(0, Number(bytes) || 0);
  if (value < 1024) return `${Math.round(value)} o`;
  const units = ['Ko', 'Mo', 'Go', 'To'];
  let size = value / 1024;
  let index = 0;
  while (size >= 1024 && index < units.length - 1) {
    size /= 1024;
    index += 1;
  }
  const digits = size >= 100 ? 0 : 1;
  return `${size.toLocaleString('fr-FR', { maximumFractionDigits: digits })} ${units[index]}`;
}

export function formatDate(iso?: string): string {
  if (!iso) return '';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleString('fr-FR', {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function formatFullDate(iso?: string): string {
  if (!iso) return '';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleString('fr-FR', {
    dateStyle: 'long',
    timeStyle: 'short',
  });
}

export function formatDuration(ms: number): string {
  if (!Number.isFinite(ms) || ms < 0) return '-';
  if (ms < 1000) return `${Math.round(ms)} ms`;
  return `${(ms / 1000).toFixed(2)} s`;
}

export function truncate(text: string, max: number): string {
  return text.length > max ? `${text.slice(0, max - 1)}…` : text;
}

export function percent(value: number): string {
  return `${Math.round(value * 100)} %`;
}
