import type { AgentState, GenerationRow, ModelRow } from './types-core';

export interface EvolutionMapGeneration {
  generation: number;
  label: string;
  fitness: number;
  mutations: number;
}

export interface EvolutionMapModel {
  name: string;
  score: number;
  color: string;
  status: string;
}

export interface EvolutionMapData {
  generations: EvolutionMapGeneration[];
  models: EvolutionMapModel[];
  current: { generation: number; fitness: number } | null;
}

const PALETTE = ['#22d3ee', '#f472b6', '#2dd4bf', '#34d399', '#fbbf24', '#fb7185'];

function cleanFitness(value: unknown): number {
  const num = Number(value);
  if (!Number.isFinite(num)) return 0;
  return Math.max(0, Math.min(100, num));
}

function cleanScore(value: unknown): number {
  const num = Number(value);
  if (!Number.isFinite(num) || num <= 0) return 0;
  const ratio = num > 1 ? num / 100 : num;
  return Math.max(0, Math.min(1, ratio));
}

function cleanColor(value: unknown, index: number): string {
  const text = typeof value === 'string' ? value.trim() : '';
  return /^#[0-9a-fA-F]{6}$/.test(text) ? text : PALETTE[index % PALETTE.length];
}

/** Transforme uniquement une copie des statistiques pour l'affichage. Aucune écriture. */
export function buildEvolutionMapData(
  generations: GenerationRow[] | undefined,
  models: ModelRow[] | undefined,
  state: AgentState | null | undefined,
): EvolutionMapData {
  const generationRows = Array.isArray(generations) ? generations : [];
  const modelRows = Array.isArray(models) ? models : [];
  return {
    generations: generationRows.map((row) => {
      const generation = Number.isFinite(Number(row.generation)) ? Number(row.generation) : 0;
      return {
        generation,
        label: `G${generation}`,
        fitness: cleanFitness(row.fitness),
        mutations: Array.isArray(row.mutations) ? row.mutations.length : 0,
      };
    }),
    models: modelRows.map((row, index) => ({
      name: String(row.name || `modèle ${index + 1}`).slice(0, 60),
      score: cleanScore(row.avg_score),
      color: cleanColor(row.color, index),
      status: String(row.status || ''),
    })),
    current: state
      ? {
          generation: Number.isFinite(Number(state.generation)) ? Number(state.generation) : 0,
          fitness: cleanFitness(state.fitness),
        }
      : null,
  };
}
