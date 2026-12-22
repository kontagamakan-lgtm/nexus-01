/**
 * Garde de flux inspiré de Freefall (brain/stream_guard.py).
 * Utilitaire pur : ignore les chunks répétés, réduit les snapshots cumulatifs,
 * remet en ordre les chunks numérotés, dédoublonne les offsets cohérents et
 * signale une reprise divergente sans dupliquer le texte affiché.
 */
'use strict';

function createStreamGuard(options = {}) {
  const maxPending = Math.max(1, Math.min(256, Number(options.maxPending) || 32));
  const onDiagnostic = typeof options.onDiagnostic === 'function' ? options.onDiagnostic : () => {};
  const diagnostics = [];
  const pending = new Map();
  let text = '';
  let lastEmitted = '';
  let attempt = null;
  let expectedSeq = 0;
  let seqMode = false;

  function diag(code, detail = {}) {
    const row = { code, at: Date.now(), ...detail };
    diagnostics.push(row);
    if (diagnostics.length > 80) diagnostics.shift();
    try {
      onDiagnostic(row);
    } catch {
      // Un diagnostic ne bloque jamais le flux.
    }
  }

  function acceptChunk(raw) {
    const chunk = String(raw ?? '');
    if (!chunk) return '';
    if (chunk === lastEmitted) {
      diag('duplicate_chunk');
      return '';
    }
    if (text && chunk.startsWith(text) && chunk.length > text.length) {
      const suffix = chunk.slice(text.length);
      text += suffix;
      lastEmitted = suffix;
      diag('cumulative_snapshot', { skipped: text.length - suffix.length });
      return suffix;
    }
    if (text && text.endsWith(chunk)) {
      diag('duplicate_suffix');
      return '';
    }
    text += chunk;
    lastEmitted = chunk;
    return chunk;
  }

  function handleOffset(chunk, offset) {
    if (offset === text.length) return acceptChunk(chunk);
    if (offset < 0) {
      diag('offset_invalid', { offset });
      return '';
    }
    if (offset < text.length) {
      const overlap = text.slice(offset);
      if (chunk === overlap || overlap.startsWith(chunk)) {
        diag('duplicate_overlap', { offset });
        return '';
      }
      if (chunk.startsWith(overlap)) {
        const suffix = chunk.slice(overlap.length);
        if (!suffix) return '';
        text += suffix;
        lastEmitted = suffix;
        diag('offset_overlap_trimmed', { offset, kept: suffix.length });
        return suffix;
      }
      diag('offset_divergent', { offset, expected: overlap.length, got: chunk.length });
      return '';
    }
    diag('offset_gap', { offset, known: text.length });
    return '';
  }

  function handleSeq(chunk, meta) {
    const seq = Number(meta.seq);
    if (!seqMode) seqMode = true;
    if (seq < expectedSeq) {
      diag('duplicate_seq', { seq, expected: expectedSeq });
      return '';
    }
    if (seq > expectedSeq) {
      if (pending.size >= maxPending) {
        const first = Math.min(...pending.keys());
        diag('seq_gap', { expected: expectedSeq, got: first });
        expectedSeq = first;
      } else {
        pending.set(seq, { chunk, meta });
        return '';
      }
    }
    let out = '';
    let current = { chunk, meta, seq };
    while (current) {
      out += applyContent(current.chunk, current.meta);
      expectedSeq = current.seq + 1;
      if (pending.has(expectedSeq)) {
        current = { ...pending.get(expectedSeq), seq: expectedSeq };
        pending.delete(expectedSeq);
      } else {
        current = null;
      }
    }
    return out;
  }

  function applyContent(chunk, meta) {
    if (meta && typeof meta === 'object' && typeof meta.offset === 'number' && Number.isFinite(meta.offset)) {
      return handleOffset(chunk, Math.round(meta.offset));
    }
    return acceptChunk(chunk);
  }

  function process(chunk, meta) {
    if (meta && typeof meta === 'object') {
      if (typeof meta.seq === 'number' && Number.isFinite(meta.seq)) {
        return handleSeq(chunk, meta);
      }
      if (typeof meta.offset === 'number' && Number.isFinite(meta.offset)) {
        return handleOffset(chunk, Math.round(meta.offset));
      }
    }
    return acceptChunk(chunk);
  }

  function push(delta, meta = {}) {
    const chunk = typeof delta === 'string' ? delta : String(delta ?? '');
    if (!chunk) return '';
    const nextAttempt = meta && meta.attempt !== undefined && meta.attempt !== null
      ? String(meta.attempt)
      : (attempt === null ? '0' : attempt);
    if (attempt === null) attempt = nextAttempt;
    if (nextAttempt !== attempt) {
      const previous = attempt;
      attempt = nextAttempt;
      pending.clear();
      expectedSeq = 0;
      seqMode = false;
      if (text && chunk.startsWith(text)) {
        const suffix = chunk.slice(text.length);
        if (suffix) {
          text += suffix;
          lastEmitted = suffix;
        }
        diag('retry_resume', { from: previous, to: attempt });
        return suffix;
      }
      if (!text || chunk === lastEmitted || text.endsWith(chunk)) {
        diag('retry_duplicate', { from: previous, to: attempt });
        return '';
      }
      diag('divergent_resume', { from: previous, to: attempt });
      // Reprise divergente : on n’ajoute rien et on ne duplique pas le texte déjà affiché.
      return '';
    }
    return process(chunk, meta);
  }

  function flush() {
    if (pending.size === 0) return '';
    const keys = [...pending.keys()].sort((a, b) => a - b);
    diag('seq_gap', { expected: expectedSeq, flushing: keys.length });
    let out = '';
    for (const key of keys) {
      const entry = pending.get(key);
      pending.delete(key);
      out += applyContent(entry.chunk, entry.meta);
      expectedSeq = key + 1;
    }
    return out;
  }

  return {
    push,
    flush,
    snapshot() {
      return text;
    },
    get length() {
      return text.length;
    },
    reset() {
      text = '';
      lastEmitted = '';
      attempt = null;
      expectedSeq = 0;
      seqMode = false;
      pending.clear();
    },
    diagnostics() {
      return diagnostics.slice();
    },
    state() {
      return {
        length: text.length,
        attempt,
        expectedSeq,
        pending: pending.size,
        diagnostics: diagnostics.length,
      };
    },
  };
}

module.exports = { createStreamGuard };
