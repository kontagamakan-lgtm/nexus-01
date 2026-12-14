const { contextBridge, ipcRenderer } = require('electron');

const invoke = (channel, payload) => ipcRenderer.invoke(channel, payload);

contextBridge.exposeInMainWorld('nexus', {
  app: {
    info: () => invoke('app:info'),
    openLog: () => invoke('app:open-log'),
    exportData: () => invoke('app:export'),
    wipeData: () => invoke('data:wipe'),
    importData: () => invoke('data:import'),
    listBackups: () => invoke('data:backups'),
    restoreBackup: (file) => invoke('data:restore-backup', { file }),
    logError: (message, stack) => invoke('app:log-error', { message, stack }),
  },
  stats: {
    get: () => invoke('stats:get'),
  },
  settings: {
    get: () => invoke('settings:get'),
    save: (patch) => invoke('settings:save', patch),
    clearKey: () => invoke('settings:clear-key'),
    test: (payload) => invoke('settings:test', payload),
    completeSetup: (payload) => invoke('setup:complete', payload),
  },
  models: {
    list: () => invoke('models:list'),
    create: (input) => invoke('models:create', input),
    update: (id, patch) => invoke('models:update', { id, ...patch }),
    remove: (id) => invoke('models:delete', { id }),
  },
  tasks: {
    list: () => invoke('tasks:list'),
    run: (prompt, runId) => invoke('tasks:run', { prompt, runId }),
  },
  run: {
    cancel: (runId) => invoke('run:cancel', { runId }),
  },
  chat: {
    list: () => invoke('chat:list'),
    send: (message, runId) => invoke('chat:send', { message, runId }),
    clear: () => invoke('chat:clear'),
  },
  stream: {
    onDelta: (callback) => {
      const listener = (_event, payload) => callback(payload);
      ipcRenderer.on('stream:delta', listener);
      return () => {
        ipcRenderer.removeListener('stream:delta', listener);
      };
    },
  },
  memory: {
    status: () => invoke('memory:status'),
    install: () => invoke('memory:install'),
    choose: () => invoke('memory:choose'),
    enable: (vault) => invoke('memory:enable', { vault }),
    disable: () => invoke('memory:disable'),
    open: () => invoke('memory:open'),
  },
  evolve: {
    run: () => invoke('evolve:run'),
  },
});
