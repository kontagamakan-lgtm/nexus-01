const crypto = require('node:crypto');

/** Boîte de confirmation : attend une décision de l'interface ou d'un gestionnaire injecté. */
function createApproval(options = {}) {
  let handler = typeof options.handler === 'function' ? options.handler : null;
  const timeoutMs = Math.max(1000, Number(options.timeoutMs) || 300000);
  const pending = new Map();

  function setHandler(next) {
    handler = typeof next === 'function' ? next : null;
  }

  function settle(id, approved, reason = '') {
    const item = pending.get(id);
    if (!item) return false;
    pending.delete(id);
    clearTimeout(item.timer);
    item.resolve({ approved: Boolean(approved), reason: String(reason || ''), id });
    return true;
  }

  function cancelRun(runId, reason = 'Exécution arrêtée.') {
    let count = 0;
    for (const [id, item] of [...pending.entries()]) {
      if (item.payload.runId === runId) {
        clearTimeout(item.timer);
        pending.delete(id);
        item.resolve({ approved: false, reason, id });
        count += 1;
      }
    }
    return count;
  }

  async function ask(payload = {}) {
    const id = `appr-${Date.now().toString(36)}-${crypto.randomBytes(3).toString('hex')}`;
    const full = { id, ...payload, createdAt: new Date().toISOString() };
    if (typeof options.autoApprove === 'function') {
      const decision = options.autoApprove(full);
      if (decision !== undefined) return { approved: Boolean(decision), reason: decision ? 'auto' : 'refusé', id };
    }
    if (!handler) return { approved: false, reason: 'Aucune interface de confirmation disponible.', id };
    return new Promise((resolve) => {
      const timer = setTimeout(() => {
        if (!pending.has(id)) return;
        pending.delete(id);
        resolve({ approved: false, reason: 'Délai de confirmation dépassé.', id });
      }, timeoutMs);
      pending.set(id, { resolve, timer, payload: full });
      try {
        Promise.resolve(handler(full)).then((result) => {
          if (result === undefined) return;
          settle(id, Boolean(result?.approved ?? result), result?.reason || '');
        }).catch(() => settle(id, false, 'Erreur de la boîte de confirmation.'));
      } catch {
        settle(id, false, 'Erreur de la boîte de confirmation.');
      }
    });
  }

  function listPending() {
    return [...pending.values()].map((item) => item.payload);
  }

  return { setHandler, settle, cancelRun, ask, listPending };
}

module.exports = { createApproval };
