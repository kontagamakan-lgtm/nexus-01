import { createRequire } from 'node:module';
import { describe, expect, it } from 'vitest';

const require = createRequire(import.meta.url);
const validate = require('../electron/validate.cjs') as {
  clampNumber: (value: unknown, min: number, max: number, fallback: number) => number;
  createModelInput: (input: Record<string, unknown>) => Record<string, unknown>;
  updateModelInput: (input: Record<string, unknown>) => Record<string, unknown>;
  assertUrl: (value: string) => string;
  assertPrompt: (value: string, label?: string) => string;
  assertSpecialty: (value: string) => string;
  settingsPatch: (input: Record<string, unknown>) => Record<string, unknown>;
};

describe('clampNumber', () => {
  it('borne les valeurs hors limites', () => {
    expect(validate.clampNumber(9, 0.1, 3, 1)).toBe(3);
    expect(validate.clampNumber(-4, 0.1, 3, 1)).toBe(0.1);
  });

  it('revient à la valeur par défaut si la valeur est illisible', () => {
    expect(validate.clampNumber('abc', 0.1, 3, 1)).toBe(1);
    expect(validate.clampNumber(undefined, 0.1, 3, 0.7)).toBe(0.7);
  });

  it('arrondit au centième', () => {
    expect(validate.clampNumber(0.123456, 0.1, 3, 1)).toBe(0.12);
  });
});

describe('createModelInput', () => {
  it('nettoie les textes et applique les valeurs par défaut', () => {
    const model = validate.createModelInput({
      name: '  GPT   test ',
      provider: ' OpenAI ',
      api_model: 'gpt-4o-mini',
    });
    expect(model.name).toBe('GPT test');
    expect(model.provider).toBe('OpenAI');
    expect(model.specialty).toBe('general');
    expect(model.temperature).toBe(0.7);
  });

  it('borne la température', () => {
    const model = validate.createModelInput({
      name: 'A',
      provider: 'B',
      api_model: 'c',
      temperature: 9,
    });
    expect(model.temperature).toBe(1.5);
  });

  it('refuse un nom vide', () => {
    expect(() =>
      validate.createModelInput({ name: '   ', provider: 'B', api_model: 'c' }),
    ).toThrow(/obligatoire/);
  });

  it('refuse un identifiant de modèle vide', () => {
    expect(() => validate.createModelInput({ name: 'A', provider: 'B' })).toThrow(/obligatoire/);
  });
});

describe('updateModelInput', () => {
  it('ignore les champs inconnus et borne le poids', () => {
    const patch = validate.updateModelInput({
      weight: 99,
      tasks_completed: 500,
      id: 'pirate',
      status: 'active',
    });
    expect(patch.weight).toBe(3);
    expect(patch).not.toHaveProperty('tasks_completed');
    expect(patch).not.toHaveProperty('id');
    expect(patch.status).toBe('active');
  });

  it('refuse un statut inconnu', () => {
    expect(() => validate.updateModelInput({ status: 'pirate' })).toThrow(/Statut/);
  });
});

describe('assertUrl', () => {
  it('accepte HTTPS et retire la barre finale', () => {
    expect(validate.assertUrl('https://api.openai.com/v1/')).toBe('https://api.openai.com/v1');
  });

  it('accepte HTTP seulement en local', () => {
    expect(validate.assertUrl('http://127.0.0.1:11434/v1')).toBe('http://127.0.0.1:11434/v1');
    expect(validate.assertUrl('http://[::1]:11434/v1/')).toBe('http://[::1]:11434/v1');
    expect(() => validate.assertUrl('http://exemple.com/v1')).toThrow(/localhost/);
    expect(() => validate.assertUrl('http://[::2]:11434/v1')).toThrow(/localhost/);
  });

  it('refuse les schémas dangereux', () => {
    expect(() => validate.assertUrl('file:///c:/secret')).toThrow(/https/);
  });
});

describe('assertPrompt', () => {
  it('refuse un texte vide', () => {
    expect(() => validate.assertPrompt('   ')).toThrow(/obligatoire/);
  });

  it('refuse un texte trop long', () => {
    expect(() => validate.assertPrompt('a'.repeat(8001))).toThrow(/dépasse/);
  });

  it('nettoie les espaces autour', () => {
    expect(validate.assertPrompt('  bonjour  ')).toBe('bonjour');
  });
});

describe('settingsPatch', () => {
  it('accepte une taille de cerveau valide', () => {
    expect(validate.settingsPatch({ brainLimitMb: 1024 }).brainLimitMb).toBe(1024);
    expect(validate.settingsPatch({ brainLimitMb: '500' }).brainLimitMb).toBe(500);
  });

  it('refuse une taille de cerveau invalide', () => {
    expect(() => validate.settingsPatch({ brainLimitMb: 0 })).toThrow(/cerveau/);
    expect(() => validate.settingsPatch({ brainLimitMb: 2000000 })).toThrow(/cerveau/);
    expect(() => validate.settingsPatch({ brainLimitMb: 'abc' })).toThrow(/cerveau/);
  });
});
