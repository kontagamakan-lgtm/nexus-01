import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  BRAIN_DEFAULT_MB,
  BRAIN_MAX_MB,
  BRAIN_MIN_MB,
  BRAIN_PRESETS,
  brainSizeParts,
  CAT_COLORS,
  CAT_LABELS,
  formatBrainSize,
  formatBytes,
  formatDate,
  formatDuration,
  formatFullDate,
  MUT_COLORS,
  parseBrainSize,
  percent,
  PROVIDERS,
  SCORE_SOURCE_LABELS,
  SELECTION_LABELS,
  SPECIALTIES,
  STATUS_LABELS,
  truncate,
} from '../src/lib/constants';
import { newId } from '../src/lib/id';
import { scrollToEnd } from '../src/lib/scroll';

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('constantes de l’interface', () => {
  it('expose les libellés, couleurs et préréglages', () => {
    expect(CAT_LABELS.code).toBe('Code');
    expect(CAT_COLORS.code).toBe('#fbbf24');
    expect(STATUS_LABELS.active).toBe('Actif');
    expect(MUT_COLORS.mutation).toBe('#22d3ee');
    expect(SELECTION_LABELS.tournament).toBe('Tournoi');
    expect(SCORE_SOURCE_LABELS.juge).toContain('modèle juge');
    expect(SPECIALTIES).toEqual(['code', 'math', 'analyse', 'creatif', 'general']);
    expect(PROVIDERS.some((provider) => provider.label === 'OpenAI')).toBe(true);
    expect(BRAIN_MIN_MB).toBe(1);
    expect(BRAIN_MAX_MB).toBe(1048576);
    expect(BRAIN_DEFAULT_MB).toBe(500);
    expect(BRAIN_PRESETS).toHaveLength(5);
  });
});

describe('tailles du cerveau', () => {
  it('convertit une saisie valide en Mo', () => {
    expect(parseBrainSize('500', 'Mo')).toBe(500);
    expect(parseBrainSize(' 1,5 ', 'Go')).toBe(1536);
    expect(parseBrainSize('2', 'Go')).toBe(2048);
    expect(parseBrainSize('2048', 'Mo')).toBe(2048);
  });

  it('refuse les saisies invalides ou hors limites', () => {
    expect(parseBrainSize('', 'Mo')).toBeNull();
    expect(parseBrainSize('0', 'Mo')).toBeNull();
    expect(parseBrainSize('-5', 'Mo')).toBeNull();
    expect(parseBrainSize('abc', 'Go')).toBeNull();
    expect(parseBrainSize('2000', 'Go')).toBeNull();
    expect(parseBrainSize('0,0001', 'Mo')).toBeNull();
  });

  it('découpe une limite en valeur et unité', () => {
    expect(brainSizeParts(2048)).toEqual({ value: '2', unit: 'Go' });
    expect(brainSizeParts(1024)).toEqual({ value: '1', unit: 'Go' });
    expect(brainSizeParts(1536)).toEqual({ value: '1536', unit: 'Mo' });
    expect(brainSizeParts(500)).toEqual({ value: '500', unit: 'Mo' });
  });

  it('affiche une taille lisible', () => {
    expect(formatBrainSize(0)).toBe('0 Mo');
    expect(formatBrainSize(Number.NaN)).toBe('0 Mo');
    expect(formatBrainSize(-10)).toBe('0 Mo');
    expect(formatBrainSize(500)).toBe('500 Mo');
    expect(formatBrainSize(1024)).toBe('1 Go');
    expect(formatBrainSize(1536)).toBe('1,5 Go');
  });
});

describe('formats d’affichage', () => {
  it('formate les octets', () => {
    expect(formatBytes(0)).toBe('0 o');
    expect(formatBytes(-100)).toBe('0 o');
    expect(formatBytes(Number.NaN)).toBe('0 o');
    expect(formatBytes(512)).toBe('512 o');
    expect(formatBytes(1024)).toBe('1 Ko');
    expect(formatBytes(1536)).toBe('1,5 Ko');
    expect(formatBytes(1024 * 1024)).toBe('1 Mo');
    expect(formatBytes(100 * 1024 * 1024)).toBe('100 Mo');
    expect(formatBytes(1024 ** 4)).toBe('1 To');
  });

  it('formate les dates et refuse les valeurs invalides', () => {
    expect(formatDate()).toBe('');
    expect(formatDate('pas-une-date')).toBe('');
    expect(formatFullDate()).toBe('');
    expect(formatFullDate('pas-une-date')).toBe('');
    expect(formatDate('2026-12-16T10:30:00.000Z')).not.toBe('');
    const full = formatFullDate('2026-12-16T10:30:00.000Z');
    expect(full).not.toBe('');
    expect(full).toContain('2026');
  });

  it('formate les durées', () => {
    expect(formatDuration(Number.NaN)).toBe('-');
    expect(formatDuration(-1)).toBe('-');
    expect(formatDuration(0)).toBe('0 ms');
    expect(formatDuration(999.4)).toBe('999 ms');
    expect(formatDuration(1000)).toBe('1.00 s');
    expect(formatDuration(1500)).toBe('1.50 s');
  });

  it('tronque et calcule les pourcentages', () => {
    expect(truncate('bonjour', 10)).toBe('bonjour');
    expect(truncate('bonjour', 7)).toBe('bonjour');
    expect(truncate('bonjour', 4)).toBe('bon…');
    expect(percent(0)).toBe('0 %');
    expect(percent(0.456)).toBe('46 %');
    expect(percent(1)).toBe('100 %');
  });
});

describe('identifiants et défilement', () => {
  it('utilise crypto.randomUUID quand il existe', () => {
    vi.stubGlobal('crypto', { randomUUID: () => 'uuid-fixe' });
    expect(newId()).toBe('uuid-fixe');
  });

  it('garde un repli sans crypto.randomUUID', () => {
    vi.stubGlobal('crypto', {});
    vi.spyOn(Date, 'now').mockReturnValue(1700000000000);
    vi.spyOn(Math, 'random').mockReturnValue(0.123456789);
    const id = newId();
    expect(id).toMatch(/^[a-z0-9]+-[a-z0-9]+$/);
    expect(id).toContain('-');
  });

  it('garde un repli sans crypto', () => {
    vi.stubGlobal('crypto', undefined);
    expect(newId()).toMatch(/^[a-z0-9]+-[a-z0-9]+$/);
  });

  it('défile seulement si le nœud existe', () => {
    expect(() => scrollToEnd(null)).not.toThrow();
    const node = { scrollTop: 0, scrollHeight: 480 };
    scrollToEnd(node as unknown as HTMLElement);
    expect(node.scrollTop).toBe(480);
  });
});
