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
};

export const SELECTION_LABELS: Record<string, string> = {
  tournament: 'Tournoi',
  softmax: 'Softmax',
  elitiste: 'Élitiste',
};

export const SPECIALTIES = ['code', 'math', 'analyse', 'creatif', 'general'] as const;

export const PROVIDERS = [
  { label: 'OpenAI', baseUrl: 'https://api.openai.com/v1' },
  { label: 'OpenRouter', baseUrl: 'https://openrouter.ai/api/v1' },
  { label: 'Groq', baseUrl: 'https://api.groq.com/openai/v1' },
  { label: 'Mistral AI', baseUrl: 'https://api.mistral.ai/v1' },
  { label: 'Ollama (local)', baseUrl: 'http://127.0.0.1:11434/v1' },
  { label: 'Autre service', baseUrl: '' },
];

export const SCORE_SOURCE_LABELS: Record<string, string> = {
  juge: 'Classé par un modèle juge',
  heuristique: 'Estimé par latence et longueur',
};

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
