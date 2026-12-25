/**
 * Verrou d’action unique inspiré de safety/acting.py (Freefall).
 * Une seule action sensible à la fois : deux actions concurrentes sur la même
 * ressource sont refusées avec ACTION_LOCKED. Ne touche ni au génome ni à
 * l’auto-évolution.
 */
'use strict';

let seq = 0;
let current = null;

function isSensitiveAction(name, caps = {}) {
  const tool = String(name || '');
  if (caps.dangerous) return true;
  if (caps.effect === 'write') return true;
  if (tool === 'shell_run' || tool === 'mcp_call_tool') return true;
  return /^browser_(?:click|fill|type|press|select|upload|drag|drop|handle_dialog|navigate|navigate_back|tabs|resize|set_storage_state|storage_state|start_|stop_)/.test(tool);
}

function acquire(name, meta = {}) {
  if (current) {
    return { ok: false, holder: { ...current, token: undefined } };
  }
  seq += 1;
  const token = seq;
  current = {
    token,
    name: String(name || 'action').slice(0, 80),
    tool: String(meta.tool || '').slice(0, 80),
    runId: String(meta.runId || '').slice(0, 80),
    at: new Date().toISOString(),
  };
  let released = false;
  return {
    ok: true,
    holder: { ...current, token: undefined },
    release() {
      if (released) return false;
      released = true;
      if (current && current.token === token) {
        current = null;
        return true;
      }
      return false;
    },
  };
}

function status() {
  return current ? { locked: true, holder: { ...current, token: undefined } } : { locked: false, holder: null };
}

function isLocked() {
  return Boolean(current);
}

/** Libère le verrou (arrêt d’urgence, effacement, tests). */
function reset() {
  current = null;
  return true;
}

module.exports = { isSensitiveAction, acquire, status, isLocked, reset };
