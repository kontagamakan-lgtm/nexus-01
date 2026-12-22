/**
 * Arrêt d’urgence global inspiré de safety/killswitch.py, safety/acting.py et
 * interrupt.py (Freefall). Annule agent et autonomie, rejette les approbations
 * en attente, ferme navigateur et serveurs MCP. Ne touche ni au génome, ni aux
 * propositions, ni aux règles d’auto-évolution : il annule seulement les
 * exécutions en cours.
 */
'use strict';

const audit = require('./audit.cjs');

const SHORTCUT = 'CommandOrControl+Shift+Escape';
const DOUBLE_ESCAPE_MS = 1500;

function runEmergencyStop(input = {}) {
  const dataDir = input.dataDir || '';
  const source = String(input.source || 'button').slice(0, 40);
  const result = {
    ok: true,
    source,
    at: new Date().toISOString(),
    agentCancelled: 0,
    autonomyCancelled: false,
    approvalsRejected: 0,
    browserClosed: false,
    mcpClosed: false,
    errors: [],
  };

  try {
    if (input.agent && typeof input.agent.cancelAll === 'function') {
      const out = input.agent.cancelAll();
      result.agentCancelled = Math.max(0, Number(out?.cancelled) || 0);
    }
  } catch (err) {
    result.errors.push(`agent: ${String(err?.message || 'échec').slice(0, 120)}`);
  }

  try {
    if (input.autonomy && typeof input.autonomy.cancel === 'function') {
      const out = input.autonomy.cancel();
      result.autonomyCancelled = Boolean(out && out.ok !== false);
    }
  } catch (err) {
    result.errors.push(`autonomie: ${String(err?.message || 'échec').slice(0, 120)}`);
  }

  try {
    const approval = input.approval;
    if (approval) {
      const pending = typeof approval.listPending === 'function' ? approval.listPending() : [];
      for (const item of Array.isArray(pending) ? pending : []) {
        if (!item || !item.id) continue;
        if (typeof approval.settle === 'function') {
          approval.settle(item.id, false, 'Arrêt d’urgence.');
          result.approvalsRejected += 1;
        } else if (typeof approval.cancelRun === 'function' && item.runId) {
          approval.cancelRun(item.runId, 'Arrêt d’urgence.');
        }
      }
    }
  } catch (err) {
    result.errors.push(`approbations: ${String(err?.message || 'échec').slice(0, 120)}`);
  }

  try {
    const toolbox = input.toolbox;
    if (toolbox) {
      if (typeof toolbox.closeBrowser === 'function') {
        toolbox.closeBrowser();
        result.browserClosed = true;
      }
      if (typeof toolbox.closeMcp === 'function') {
        toolbox.closeMcp();
        result.mcpClosed = true;
      }
      if (typeof toolbox.close === 'function') {
        toolbox.close();
        result.browserClosed = true;
        result.mcpClosed = true;
      }
    }
  } catch (err) {
    result.errors.push(`outils: ${String(err?.message || 'échec').slice(0, 120)}`);
  }

  if (dataDir) {
    try {
      audit.logEvent(dataDir, 'emergency_stop', {
        source,
        agentCancelled: result.agentCancelled,
        autonomyCancelled: result.autonomyCancelled,
        approvalsRejected: result.approvalsRejected,
        browserClosed: result.browserClosed,
        mcpClosed: result.mcpClosed,
      });
    } catch {
      // L’arrêt reste effectif même si l’audit est indisponible.
    }
  }
  return result;
}

module.exports = { SHORTCUT, DOUBLE_ESCAPE_MS, runEmergencyStop };
