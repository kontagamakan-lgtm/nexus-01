/** Convertit un enregistrement micro en WAV PCM 16 bits mono 16 kHz, localement. */

const TARGET_RATE = 16000;

function writeAscii(view: DataView, offset: number, text: string) {
  for (let index = 0; index < text.length; index += 1) {
    view.setUint8(offset + index, text.charCodeAt(index));
  }
}

export function encodeWav(samples: Float32Array, sampleRate = TARGET_RATE): Uint8Array {
  const bytes = new Uint8Array(44 + samples.length * 2);
  const view = new DataView(bytes.buffer);
  writeAscii(view, 0, 'RIFF');
  view.setUint32(4, 36 + samples.length * 2, true);
  writeAscii(view, 8, 'WAVE');
  writeAscii(view, 12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeAscii(view, 36, 'data');
  view.setUint32(40, samples.length * 2, true);
  for (let index = 0; index < samples.length; index += 1) {
    const value = Math.max(-1, Math.min(1, Number(samples[index]) || 0));
    view.setInt16(44 + index * 2, value < 0 ? value * 0x8000 : value * 0x7fff, true);
  }
  return bytes;
}

export function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  const chunk = 0x8000;
  for (let offset = 0; offset < bytes.length; offset += chunk) {
    binary += String.fromCharCode(...bytes.subarray(offset, offset + chunk));
  }
  return btoa(binary);
}

/** Décode le WebM/Opus du micro et le rééchantillonne en WAV mono 16 kHz. */
export async function blobToWav(blob: Blob): Promise<{ audioBase64: string; mime: string }> {
  if (typeof window === 'undefined' || typeof window.AudioContext !== 'function' || typeof window.OfflineAudioContext !== 'function') {
    throw new Error('Conversion WAV indisponible.');
  }
  const raw = await blob.arrayBuffer();
  const decoder = new window.AudioContext();
  try {
    const decoded = await decoder.decodeAudioData(raw.slice(0));
    const frames = Math.max(1, Math.ceil(decoded.duration * TARGET_RATE));
    const offline = new window.OfflineAudioContext(1, frames, TARGET_RATE);
    const source = offline.createBufferSource();
    source.buffer = decoded;
    source.connect(offline.destination);
    source.start(0);
    const rendered = await offline.startRendering();
    const wav = encodeWav(rendered.getChannelData(0), TARGET_RATE);
    return { audioBase64: bytesToBase64(wav), mime: 'audio/wav' };
  } finally {
    try {
      await decoder.close();
    } catch {
      // Contexte déjà fermé.
    }
  }
}
