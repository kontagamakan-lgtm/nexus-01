/**
 * Analyseur SSE minimal, incrémental.
 * Le réseau peut couper une ligne JSON en deux ; ce lecteur garde le reste du tampon.
 * Chaque ligne "data:" est transmise telle quelle, sauf le marqueur [DONE].
 */
function createSseReader(onPayload) {
  let buffer = '';
  let finished = false;
  let seq = 0;

  return {
    push(chunk) {
      if (finished || !chunk) return;
      buffer += chunk;
      let newline = buffer.indexOf('\n');
      while (newline !== -1) {
        const line = buffer.slice(0, newline).replace(/\r$/, '');
        buffer = buffer.slice(newline + 1);

        if (line.startsWith('data:')) {
          const payload = line.slice(5).trim();
          if (payload === '[DONE]') {
            finished = true;
            buffer = '';
            return;
          }
          if (payload) {
            const meta = { seq };
            seq += 1;
            onPayload(payload, meta);
          }
        }
        newline = buffer.indexOf('\n');
      }
    },
    get finished() {
      return finished;
    },
  };
}

module.exports = { createSseReader };
