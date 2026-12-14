import { createRequire } from 'node:module';
import { describe, expect, it } from 'vitest';

const require = createRequire(import.meta.url);
const sse = require('../electron/sse.cjs') as {
  createSseReader: (onPayload: (payload: string) => void) => {
    push: (chunk: string) => void;
    readonly finished: boolean;
  };
};

describe('createSseReader', () => {
  it('lit une ligne JSON complète', () => {
    const events: string[] = [];
    const reader = sse.createSseReader((payload) => events.push(payload));
    reader.push('data: {"a":1}\n\n');
    expect(events).toEqual(['{"a":1}']);
    expect(reader.finished).toBe(false);
  });

  it('recolle une ligne coupée par le réseau', () => {
    const events: string[] = [];
    const reader = sse.createSseReader((payload) => events.push(payload));
    reader.push('data: {"delta":');
    expect(events).toHaveLength(0);
    reader.push('"bonjour"}\n\n');
    expect(events).toEqual(['{"delta":"bonjour"}']);
  });

  it('accepte les fins de ligne CRLF', () => {
    const events: string[] = [];
    const reader = sse.createSseReader((payload) => events.push(payload));
    reader.push('data: un\r\ndata: deux\r\n');
    expect(events).toEqual(['un', 'deux']);
  });

  it('s’arrête sur [DONE] et ignore la suite', () => {
    const events: string[] = [];
    const reader = sse.createSseReader((payload) => events.push(payload));
    reader.push('data: avant\n\ndata: [DONE]\n\ndata: apres\n\n');
    expect(events).toEqual(['avant']);
    expect(reader.finished).toBe(true);
  });

  it('ignore les commentaires, les champs event et les lignes vides', () => {
    const events: string[] = [];
    const reader = sse.createSseReader((payload) => events.push(payload));
    reader.push(': ping\nevent: message\n\ndata: utile\n\n');
    expect(events).toEqual(['utile']);
  });

  it('gère un contenu vide', () => {
    const events: string[] = [];
    const reader = sse.createSseReader((payload) => events.push(payload));
    reader.push('');
    reader.push('data:\n\n');
    expect(events).toEqual([]);
  });
});
