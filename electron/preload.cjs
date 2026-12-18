const { contextBridge, ipcRenderer } = require('electron');

const invoke = (channel, payload) => ipcRenderer.invoke(channel, payload);
const subscribe = (channel, callback) => {
  const listener = (_event, payload) => callback(payload);
  ipcRenderer.on(channel, listener);
  return () => ipcRenderer.removeListener(channel, listener);
};

contextBridge.exposeInMainWorld('nexus', {
  app: {
    info: () => invoke('app:info'),
    openLog: () => invoke('app:open-log'),
    exportData: () => invoke('app:export'),
    wipeData: (options) => invoke('data:wipe', options),
    importData: () => invoke('data:import'),
    listBackups: () => invoke('data:backups'),
    restoreBackup: (file) => invoke('data:restore-backup', { file }),
    logError: (message, stack) => invoke('app:log-error', { message, stack }),
  },
  storage: {
    status: () => invoke('storage:status'),
    retry: () => invoke('storage:retry'),
    onStatus: (callback) => subscribe('storage:status', callback),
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
    onDelta: (callback) => subscribe('stream:delta', callback),
  },
  memory: {
    status: () => invoke('memory:status'),
    install: () => invoke('memory:install'),
    pickFolder: () => invoke('memory:pick-folder'),
    choose: () => invoke('memory:choose'),
    enable: (vault) => invoke('memory:enable', { vault }),
    setLimit: (limitMb) => invoke('memory:set-limit', { limitMb }),
    disable: () => invoke('memory:disable'),
    open: () => invoke('memory:open'),
    onWriteError: (callback) => subscribe('memory:write-error', callback),
  },
  evolve: {
    run: () => invoke('evolve:run'),
  },
  agent: {
    run: (payload) => invoke('agent:run', payload),
    pause: (runId) => invoke('agent:pause', { runId }),
    resume: (runId) => invoke('agent:resume', { runId }),
    cancel: (runId) => invoke('agent:cancel', { runId }),
    listRuns: () => invoke('agent:runs'),
    getRun: (runId) => invoke('agent:run-get', { runId }),
    pickFolder: () => invoke('agent:pick-folder'),
    onEvent: (callback) => subscribe('agent:event', callback),
  },
  approval: {
    onRequest: (callback) => subscribe('approval:request', callback),
    respond: (id, approved, reason) => invoke('approval:respond', { id, approved, reason }),
    pending: () => invoke('approval:pending'),
  },
  autonomy: {
    status: () => invoke('autonomy:status'),
    run: (payload) => invoke('autonomy:run', payload),
    resume: () => invoke('autonomy:resume'),
    pause: () => invoke('autonomy:pause'),
    cancel: () => invoke('autonomy:cancel'),
  },
  schedules: {
    list: () => invoke('schedules:list'),
    create: (input) => invoke('schedules:create', input),
    update: (id, patch) => invoke('schedules:update', { id, ...patch }),
    remove: (id) => invoke('schedules:delete', { id }),
    toggle: (id, enabled) => invoke('schedules:toggle', { id, enabled }),
  },
  projectMemory: {
    list: () => invoke('project-memory:list'),
    add: (input) => invoke('project-memory:add', input),
    update: (id, patch) => invoke('project-memory:update', { id, ...patch }),
    remove: (id) => invoke('project-memory:delete', { id }),
  },
  vault: {
    status: () => invoke('vault:status'),
    create: (password) => invoke('vault:create', { password }),
    unlock: (password) => invoke('vault:unlock', { password }),
    lock: () => invoke('vault:lock'),
    list: () => invoke('vault:list'),
    add: (input) => invoke('vault:add', input),
    update: (id, patch) => invoke('vault:update', { id, ...patch }),
    remove: (id) => invoke('vault:delete', { id }),
    reveal: (id) => invoke('vault:reveal', { id }),
    totp: (id) => invoke('vault:totp', { id }),
    generate: (length) => invoke('vault:generate', { length }),
    backup: () => invoke('vault:backup'),
    audit: () => invoke('vault:audit'),
  },
  documents: {
    stats: () => invoke('documents:stats'),
    build: (path) => invoke('documents:build', { path }),
    search: (query, limit) => invoke('documents:search', { query, limit }),
    ocrStatus: () => invoke('documents:ocr-status'),
    ocr: (path) => invoke('documents:ocr', { path }),
  },
  proposals: {
    list: () => invoke('proposals:list'),
    create: (input) => invoke('proposals:create', input),
    approve: (id) => invoke('proposals:approve', { id }),
    reject: (id) => invoke('proposals:reject', { id }),
  },
  backups: {
    list: () => invoke('backups:list'),
    create: () => invoke('backups:create'),
    drill: (name) => invoke('backups:drill', { name }),
    restore: (name) => invoke('backups:restore', { name }),
  },
  traces: {
    list: () => invoke('traces:list'),
    get: (runId) => invoke('traces:get', { runId }),
    replay: (runId, execute) => invoke('traces:replay', { runId, execute }),
    audit: () => invoke('traces:audit'),
    verify: () => invoke('traces:verify'),
    metrics: () => invoke('metrics:list'),
  },
  evolution: {
    status: () => invoke('evolution:status'),
    scan: () => invoke('evolution:scan'),
    apply: (id) => invoke('evolution:apply', { id }),
    reject: (id) => invoke('evolution:reject', { id }),
  },
  notifications: {
    list: () => invoke('notifications:list'),
    onEvent: (callback) => subscribe('notify:event', callback),
  },
  budget: {
    summary: () => invoke('budget:summary'),
  },
  routes: {
    status: () => invoke('routes:status'),
  },
});
