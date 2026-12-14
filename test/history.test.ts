import { createRequire } from 'node:module';
import { describe, expect, it } from 'vitest';

const require = createRequire(import.meta.url);
const { buildChatMessages } = require('../electron/history.cjs') as {
  buildChatMessages: (
    stored: { role: string; content: string }[],
    message: string,
    system: string,
    options?: { maxMessages?: number; maxChars?: number },
  ) => { role: string; content: string }[];
};

const system = 'consigne';

describe('buildChatMessages', () => {
  it('garde le fil dans l’ordre', () => {
    const output = buildChatMessages(
      [
        { role: 'user', content: 'premier' },
        { role: 'agent', content: 'reponse' },
      ],
      'deuxieme',
      system,
    );
    expect(output.map((row) => row.role)).toEqual(['system', 'user', 'assistant', 'user']);
    expect(output[1].content).toBe('premier');
    expect(output[2].content).toBe('reponse');
    expect(output[3].content).toBe('deuxieme');
  });

  it('borne le nombre de messages anciens', () => {
    const stored = Array.from({ length: 6 }, (_value, index) => ({
      role: index % 2 === 0 ? 'user' : 'agent',
      content: `m${index}`,
    }));
    const output = buildChatMessages(stored, 'fin', system, { maxMessages: 2 });
    expect(output).toHaveLength(4);
    expect(output[1].content).toBe('m4');
    expect(output[2].content).toBe('m5');
  });

  it('borne le total de caractères', () => {
    const output = buildChatMessages(
      [
        { role: 'user', content: 'a'.repeat(50) },
        { role: 'agent', content: 'b'.repeat(50) },
      ],
      'fin',
      system,
      { maxChars: 60 },
    );
    expect(output).toHaveLength(3);
    expect(output[2].content).toBe('fin');
  });

  it('ignore les messages vides', () => {
    const output = buildChatMessages(
      [
        { role: 'user', content: '   ' },
        { role: 'agent', content: '' },
      ],
      'seul',
      system,
    );
    expect(output.map((row) => row.role)).toEqual(['system', 'user']);
  });
});
