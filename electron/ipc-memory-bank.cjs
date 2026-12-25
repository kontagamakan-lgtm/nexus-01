const memoryBank = require('./memory-bank.cjs');

/** Canaux IPC de la mémoire apprenante locale (sans nouvel outil agent). */
function registerMemoryBank({ handle, dataDir }) {
  handle('memory-bank:status', (payload) => memoryBank.status(dataDir, { bankId: payload?.bankId }));
  handle('memory-bank:recall', (payload) => memoryBank.recall(dataDir, payload?.query, {
    bankId: payload?.bankId,
    limit: payload?.limit,
    since: payload?.since,
    until: payload?.until,
  }));
  handle('memory-bank:reflect', (payload) => memoryBank.reflect(dataDir, payload?.query, {
    bankId: payload?.bankId,
  }));
  handle('memory-bank:refresh', (payload) => memoryBank.refreshModels(dataDir, {
    bankId: payload?.bankId,
  }));
  handle('memory-bank:define-model', (payload) => memoryBank.defineModel(dataDir, payload || {}));
  handle('memory-bank:forget', (payload) => memoryBank.forgetMemory(dataDir, payload?.id, {
    bankId: payload?.bankId,
  }));
  handle('memory-bank:set-disposition', (payload) => memoryBank.setDisposition(dataDir, payload || {}));
}

module.exports = { registerMemoryBank };
