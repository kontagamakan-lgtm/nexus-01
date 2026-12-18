import { describe, expect, it } from 'vitest';
import { ApiError, errorMessage } from '../src/lib/ipc';

describe('ApiError', () => {
  it('conserve le code et le message', () => {
    const error = new ApiError('CODE', 'Message');
    expect(error).toBeInstanceOf(Error);
    expect(error.name).toBe('ApiError');
    expect(error.code).toBe('CODE');
    expect(error.message).toBe('Message');
  });
});

describe('errorMessage', () => {
  it('extrait le message des erreurs connues', () => {
    expect(errorMessage(new ApiError('CODE', 'Message API'))).toBe('Message API');
    expect(errorMessage(new Error('Message standard'))).toBe('Message standard');
    expect(errorMessage('texte')).toBe('Erreur inconnue.');
    expect(errorMessage(null)).toBe('Erreur inconnue.');
  });
});
