import { describe, expect, it } from 'vitest';
import { bytesToBase64, encodeWav } from '../src/lib/audio-wav';

describe('conversion WAV locale de la dictée', () => {
  it('encode un WAV PCM 16 bits mono 16 kHz valide', () => {
    const wav = encodeWav(new Float32Array([0, 0.5, -0.5, 1, -1]), 16000);
    const view = new DataView(wav.buffer, wav.byteOffset, wav.byteLength);
    const text = (start: number, length: number) =>
      String.fromCharCode(...wav.slice(start, start + length));
    expect(wav.byteLength).toBe(44 + 5 * 2);
    expect(text(0, 4)).toBe('RIFF');
    expect(text(8, 4)).toBe('WAVE');
    expect(text(12, 4)).toBe('fmt ');
    expect(text(36, 4)).toBe('data');
    expect(view.getUint16(20, true)).toBe(1);
    expect(view.getUint16(22, true)).toBe(1);
    expect(view.getUint32(24, true)).toBe(16000);
    expect(view.getUint32(28, true)).toBe(32000);
    expect(view.getUint16(34, true)).toBe(16);
    expect(view.getUint32(40, true)).toBe(10);
    expect(view.getInt16(44, true)).toBe(0);
    expect(view.getInt16(46, true)).toBe(16383);
    expect(view.getInt16(48, true)).toBe(-16384);
    expect(view.getInt16(50, true)).toBe(32767);
    expect(view.getInt16(52, true)).toBe(-32768);
  });

  it('convertit de grands tampons en base64 sans dépasser la pile', () => {
    const source = new Uint8Array(70000);
    source.fill(65);
    const encoded = bytesToBase64(source);
    expect(encoded.length).toBeGreaterThan(90000);
    expect(Buffer.from(encoded, 'base64')).toEqual(Buffer.from(source));
  });

  it('produit une en-tête lisible par un décodeur WAV', () => {
    const wav = encodeWav(new Float32Array(1600), 16000);
    const base64 = bytesToBase64(wav);
    const decoded = Buffer.from(base64, 'base64');
    expect(decoded.subarray(0, 4).toString('ascii')).toBe('RIFF');
    expect(decoded.subarray(8, 12).toString('ascii')).toBe('WAVE');
    expect(decoded.readUInt32LE(4)).toBe(decoded.length - 8);
    expect(decoded.readUInt32LE(24)).toBe(16000);
    expect(decoded.length).toBe(44 + 3200);
  });
});
