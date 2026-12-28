const { contextBridge, ipcRenderer, webUtils } = require('electron');

const invoke = (channel, payload) => ipcRenderer.invoke(channel, payload);
const subscribe = (channel, callback) => {
  const listener = (_event, payload) => callback(payload);
  ipcRenderer.on(channel, listener);
  return () => ipcRenderer.removeListener(channel, listener);
};
const chatDropListeners = new Set();
const chatConversation = (value) => (typeof value === 'string' && /^[a-zA-Z0-9_-]{1,64}$/.test(value.trim()) ? value.trim() : '');

function notifyChatDrop(result) {
  for (const callback of [...chatDropListeners]) {
    try {
      callback(result);
    } catch {
      // Un abonnement retire ne doit pas bloquer les autres.
    }
  }
}

function droppedPaths(dataTransfer) {
  const paths = [];
  const add = (file) => {
    if (!file) return;
    try {
      const filePath = webUtils.getPathForFile(file);
      if (filePath && !paths.includes(filePath)) paths.push(filePath);
    } catch {
      // Fichier synthétique sans chemin réel : ignoré.
    }
  };
  for (const file of Array.from(dataTransfer?.files || [])) add(file);
  if (paths.length === 0) {
    for (const item of Array.from(dataTransfer?.items || [])) {
      if (item.kind === 'file') add(item.getAsFile());
    }
  }
  return paths;
}

function hasDroppedFiles(event) {
  return Array.from(event.dataTransfer?.types || []).includes('Files');
}

globalThis.addEventListener('dragover', (event) => {
  if (hasDroppedFiles(event)) event.preventDefault();
}, true);
globalThis.addEventListener('drop', (event) => {
  if (!hasDroppedFiles(event)) return;
  event.preventDefault();
  if (!globalThis.location.hash.startsWith('#/chat')) return;
  const paths = droppedPaths(event.dataTransfer);
  if (paths.length === 0) {
    notifyChatDrop({ canceled: false, attachments: [], error: 'Aucun fichier ou dossier détecté dans le dépôt.' });
    return;
  }
  invoke('chat:drop-attachments', { paths })
    .then((result) => {
      if (result?.ok) notifyChatDrop(result.data || { canceled: true, attachments: [] });
      else notifyChatDrop({ canceled: false, attachments: [], error: result?.error?.message || 'Import du dépôt impossible.' });
    })
    .catch(() => notifyChatDrop({ canceled: false, attachments: [], error: 'Import du dépôt impossible.' }));
}, true);

contextBridge.exposeInMainWorld('nexus', {
  tools: {
    status: () => invoke('tools:status'),
    install: (id) => invoke('tools:install', { id }),
    update: (id, confirm) => invoke('tools:update', { id, confirm: confirm === true }),
  },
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
  providers: {
    catalog: () => invoke('providers:catalog'),
  },
  models: {
    list: () => invoke('models:list'),
    create: (input) => invoke('models:create', input),
    update: (id, patch) => invoke('models:update', { id, ...patch }),
    remove: (id) => invoke('models:delete', { id }),
    addTrio: () => invoke('models:add-trio'),
    addFree: () => invoke('models:add-free', { includeDeleted: true }),
    syncAll: () => invoke('models:sync', { includeDeleted: true }),
    syncStatus: () => invoke('models:sync-status'),
    onSynced: (callback) => subscribe('models:synced', callback),
  },
  keyPools: {
    list: () => invoke('models:key-pools'),
    get: (model) => invoke('models:key-pool-get', { model }),
    add: (model, keys) => invoke('models:key-pool-add', { model, keys }),
    importCurrent: (model) => invoke('models:key-pool-import', { model }),
    next: (model) => invoke('models:key-pool-next', { model }),
    reset: (model, id) => invoke('models:key-pool-reset', { model, id }),
    removeKey: (model, id) => invoke('models:key-pool-remove', { model, id }),
    clear: (model) => invoke('models:key-pool-clear', { model }),
  },
  tasks: {
    list: () => invoke('tasks:list'),
    run: (prompt, runId, options) => invoke('tasks:run', { prompt, runId, comparison3d: options?.comparison3d === true }),
  },
  run: {
    cancel: (runId) => invoke('run:cancel', { runId }),
  },
  chat: {
    list: (options) => { const conversationId = chatConversation(options?.conversationId); return invoke('chat:list', conversationId ? { conversationId } : {}); },
    conversations: () => invoke('chat:conversations'),
    archive: (options) => { const conversationId = chatConversation(options?.conversationId); return invoke('chat:archive', conversationId ? { conversationId } : {}); },
    unarchive: (options) => { const conversationId = chatConversation(options?.conversationId); return invoke('chat:unarchive', conversationId ? { conversationId } : {}); },
    pickAttachment: (kind) => invoke('chat:pick-attachment', { kind: kind === 'folder' ? 'folder' : 'file' }),
    send: (message, runId, options) => {
      const skillId = typeof options?.skillId === 'string' ? options.skillId.trim().slice(0, 80) : '';
      const modelId = typeof options?.modelId === 'string' ? options.modelId.trim().slice(0, 80) : '';
      const conversationId = chatConversation(options?.conversationId);
      const attachmentIds = Array.isArray(options?.attachmentIds)
        ? options.attachmentIds.filter((id) => typeof id === 'string' && id).slice(0, 10)
        : [];
      return invoke('chat:send', {
        message,
        runId,
        comparison3d: options?.comparison3d === true && !modelId,
        ...(skillId ? { skillId } : {}),
        ...(modelId ? { modelId } : {}),
        ...(conversationId ? { conversationId } : {}),
        ...(attachmentIds.length ? { attachmentIds } : {}),
      });
    },
    clear: (options) => { const conversationId = chatConversation(options?.conversationId); return invoke('chat:clear', conversationId ? { conversationId } : {}); },
    onDropAttachments: (callback) => {
      if (typeof callback !== 'function') return () => {};
      chatDropListeners.add(callback);
      return () => {
        chatDropListeners.delete(callback);
      };
    },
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
  memoryBank: {
    status: (payload) => invoke('memory-bank:status', payload),
    recall: (payload) => invoke('memory-bank:recall', payload),
    reflect: (payload) => invoke('memory-bank:reflect', payload),
    refresh: (payload) => invoke('memory-bank:refresh', payload),
    defineModel: (payload) => invoke('memory-bank:define-model', payload),
    forget: (payload) => invoke('memory-bank:forget', payload),
    setDisposition: (payload) => invoke('memory-bank:set-disposition', payload),
  },
  telegram: {
    status: () => invoke('telegram:status'),
    loginStart: (payload) => invoke('telegram:login-start', payload),
    loginCode: (payload) => invoke('telegram:login-code', payload),
    logout: () => invoke('telegram:logout'),
    save: (payload) => invoke('telegram:save', payload),
    ignore: (payload) => invoke('telegram:ignore', payload),
    sync: (payload) => invoke('telegram:sync', payload),
  },
  evolve: {
    run: () => invoke('evolve:run'),
  },
  agent: {
    plan: (payload) => invoke('agent:plan', payload),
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
  library: {
    list: () => invoke('library:list'),
    install: () => invoke('library:install'),
  },
  documents: {
    stats: () => invoke('documents:stats'),
    build: (path) => invoke('documents:build', { path }),
    search: (query, limit) => invoke('documents:search', { query, limit }),
    ocrStatus: () => invoke('documents:ocr-status'),
    ocr: (path) => invoke('documents:ocr', { path }),
    snowShotCapture: (target) => invoke('documents:snow-shot-capture', { target }),
    snowShotOcr: (path, kind) => invoke('documents:snow-shot-ocr', { path, kind }),
  },
  affineDocs: {
    list: () => invoke('affine-docs:list'),
    get: (id) => invoke('affine-docs:get', { id }),
    save: (input) => invoke('affine-docs:save', input),
    remove: (id) => invoke('affine-docs:delete', { id }),
  },
  hex: {
    status: () => invoke('hex:status'),
    diagnostic: () => invoke('hex:diagnostic'),
    listMeetings: () => invoke('hex:list-meetings'),
    importMeeting: (id) => invoke('hex:import-meeting', { id }),
    exportSubtitles: (id, format) => invoke('hex:export-subtitles', { id, format }),
    transcribe: (path) => invoke('hex:transcribe', { path }),
    saveTranscript: (name, text, kind) => invoke('hex:save-transcript', { name, text, kind }),
    dictationStart: () => invoke('hex:dictation-start'),
    dictationStop: () => invoke('hex:dictation-stop'),
    exportVocabulary: (glossary) => invoke('hex:export-vocabulary', { glossary }),
    historyPreview: (filters) => invoke('hex:history-preview', filters),
    historyImport: (payload) => invoke('hex:history-import', payload),
    annotationInspect: (path) => invoke('hex:annotation-inspect', { path }),
    annotationImport: (path) => invoke('hex:annotation-import', { path }),
  },
  skills: {
    list: () => invoke('skills:list'),
    get: (id, version) => invoke('skills:get', { id, version }),
    create: (input) => invoke('skills:create', input),
    update: (id, patch) => invoke('skills:update', { id, ...patch }),
    archive: (id) => invoke('skills:archive', { id }),
    restore: (id) => invoke('skills:restore', { id }),
    restoreVersion: (id, version) => invoke('skills:restore-version', { id, version }),
    importFile: () => invoke('skills:import-file'),
  },
  commands: {
    list: () => invoke('commands:list'),
    get: (id) => invoke('commands:get', { id }),
    create: (input) => invoke('commands:create', input),
    update: (id, patch) => invoke('commands:update', { id, ...patch }),
    archive: (id) => invoke('commands:archive', { id }),
    restore: (id) => invoke('commands:restore', { id }),
    restoreVersion: (id, version) => invoke('commands:restore-version', { id, version }),
    remove: (id) => invoke('commands:remove', { id }),
    importFile: () => invoke('commands:import-file'),
  },
  instructions: {
    status: () => invoke('instructions:status'),
    trust: (root) => invoke('instructions:trust', { root }),
    untrust: (root) => invoke('instructions:untrust', { root }),
  },
  connections: {
    list: () => invoke('connections:list'),
    create: (input) => invoke('connections:create', input),
    update: (id, patch) => invoke('connections:update', { id, ...patch }),
    remove: (id) => invoke('connections:remove', { id }),
  },
  hooks: {
    list: () => invoke('hooks:list'),
    create: (input) => invoke('hooks:create', input),
    update: (id, patch) => invoke('hooks:update', { id, ...patch }),
    remove: (id) => invoke('hooks:remove', { id }),
    toggle: (id, enabled) => invoke('hooks:toggle', { id, enabled }),
  },
  snapshots: {
    list: () => invoke('snapshots:list'),
    preview: (id) => invoke('snapshots:preview', { id }),
    restore: (id) => invoke('snapshots:restore', { id }),
  },
  proposals: {
    list: () => invoke('proposals:list'),
    create: (input) => invoke('proposals:create', input),
    approve: (id) => invoke('proposals:approve', { id }),
    reject: (id) => invoke('proposals:reject', { id }),
  },
  backups: {
    list: () => invoke('backups:list'),
    status: () => invoke('backups:status'),
    create: () => invoke('backups:create'),
    drill: (name) => invoke('backups:drill', { name }),
    restore: (name) => invoke('backups:restore', { name }),
    runAuto: () => invoke('backups:run-auto'),
  },
  health: {
    status: () => invoke('health:status'),
    test: (kind) => invoke('health:test', { kind }),
    exportDiagnostic: () => invoke('health:export'),
  },
  updater: {
    status: () => invoke('updater:status'),
    check: () => invoke('updater:check'),
    download: () => invoke('updater:download'),
    install: () => invoke('updater:install'),
    onState: (callback) => subscribe('updater:state', callback),
  },
  browser: {
    journal: () => invoke('browser:journal'),
    clearJournal: () => invoke('browser:journal-clear'),
  },
  traces: {
    list: () => invoke('traces:list'),
    get: (runId) => invoke('traces:get', { runId }),
    replay: (runId, execute) => invoke('traces:replay', { runId, execute }),
    exportJsonl: (runId) => invoke('traces:export-jsonl', { runId }),
    audit: () => invoke('traces:audit'),
    verify: () => invoke('traces:verify'),
    metrics: () => invoke('metrics:list'),
  },
  evolution: {
    status: () => invoke('evolution:status'),
    scan: () => invoke('evolution:scan'),
    apply: (id) => invoke('evolution:apply', { id }),
    reject: (id) => invoke('evolution:reject', { id }),
    rollback: (id) => invoke('evolution:rollback', { id }),
  },
  instincts: {
    status: () => invoke('instincts:status'),
    scan: () => invoke('instincts:scan'),
    observe: () => invoke('instincts:observe'),
    promote: (id) => invoke('instincts:promote', { id }),
    forget: (id) => invoke('instincts:forget', { id }),
    exportData: () => invoke('instincts:export'),
  },
  evals: {
    status: () => invoke('evals:status'),
    saveScenario: (payload) => invoke('evals:save-scenario', payload),
    removeScenario: (id) => invoke('evals:remove-scenario', { id }),
    run: (payload) => invoke('evals:run', payload),
  },
  skillReview: {
    analyze: () => invoke('skill-review:analyze'),
    corpus: () => invoke('skill-review:corpus'),
    llm: () => invoke('skill-review:llm'),
    apply: (payload) => invoke('skill-review:apply', payload),
  },
  checkpoints: {
    list: (payload) => invoke('checkpoints:list', payload),
    create: (payload) => invoke('checkpoints:create', payload),
    resumePrompt: (id) => invoke('checkpoints:resume-prompt', { id }),
  },
  crossReview: {
    run: (payload) => invoke('cross-review:run', payload),
  },
  ecc: {
    list: () => invoke('ecc:list'),
    importItems: (items) => invoke('ecc:import', { items }),
  },
  enquete: {
    list: () => invoke('enquete:list'),
    importItems: (items, allowRepin) => invoke('enquete:import', { items, allowRepin: allowRepin === true }),
  },
  aas: {
    list: () => invoke('aas:list'),
    importItems: (items, allowRepin) => invoke('aas:import', { items, allowRepin: allowRepin === true }),
  },
  design: {
    list: () => invoke('design:list'),
    importItems: (items, allowRepin) => invoke('design:import', { items, allowRepin: allowRepin === true }),
    visualScenario: () => invoke('design:visual-scenario'),
    passportsList: (payload) => invoke('design:passports-list', payload),
    passportsSave: (payload) => invoke('design:passports-save', payload),
  },
  goalsRoles: {
    list: () => invoke('goals-roles:list'),
    saveGoal: (payload) => invoke('goals-roles:save-goal', payload),
    deleteGoal: (id) => invoke('goals-roles:delete-goal', { id }),
    saveRole: (payload) => invoke('goals-roles:save-role', payload),
    deleteRole: (id) => invoke('goals-roles:delete-role', { id }),
  },
  stickman: {
    list: () => invoke('stickman:list'),
    importItems: (items, allowRepin) => invoke('stickman:import', { items, allowRepin: allowRepin === true }),
    evaluationScenario: () => invoke('stickman:eval-scenario'),
  },
  uiux: {
    list: () => invoke('uiux:list'),
    importItems: (items, allowRepin) => invoke('uiux:import', { items, allowRepin: allowRepin === true }),
  },
  playwrightPack: {
    list: () => invoke('playwright-pack:list'),
    importItems: (items, allowRepin) => invoke('playwright-pack:import', { items, allowRepin: allowRepin === true }),
  },
  publicApis: {
    list: () => invoke('public-apis:list'),
    importItems: (items, allowRepin) => invoke('public-apis:import', { items, allowRepin: allowRepin === true }),
  },
  infisicalPack: {
    list: () => invoke('infisical:list'),
    importItems: (items, allowRepin) => invoke('infisical:import', { items, allowRepin: allowRepin === true }),
  },
  affinePack: {
    list: () => invoke('affine:list'),
    importItems: (items, allowRepin) => invoke('affine:import', { items, allowRepin: allowRepin === true }),
  },
  ytdlpPack: {
    list: () => invoke('ytdlp-pack:list'),
    importItems: (items, allowRepin) => invoke('ytdlp-pack:import', { items, allowRepin: allowRepin === true }),
  },
  humanizerPack: {
    list: () => invoke('humanizer:list'),
    importItems: (items, allowRepin) => invoke('humanizer:import', { items, allowRepin: allowRepin === true }),
  },
  superpowersPack: {
    list: () => invoke('superpowers:list'),
    importItems: (items, allowRepin) => invoke('superpowers:import', { items, allowRepin: allowRepin === true }),
  },
  paperclipPack: {
    list: () => invoke('paperclip:list'),
    importItems: (items, allowRepin) => invoke('paperclip:import', { items, allowRepin: allowRepin === true }),
  },
  openseoPack: {
    list: () => invoke('openseo:list'),
    importItems: (items, allowRepin) => invoke('openseo:import', { items, allowRepin: allowRepin === true }),
  },
  artexPack: {
    list: () => invoke('artex:list'),
    importItems: (items, allowRepin) => invoke('artex:import', { items, allowRepin: allowRepin === true }),
  },
  umamiPack: {
    list: () => invoke('umami:list'),
    importItems: (items, allowRepin) => invoke('umami:import', { items, allowRepin: allowRepin === true }),
  },
  mailflarePack: {
    list: () => invoke('mailflare:list'),
    importItems: (items, allowRepin) => invoke('mailflare:import', { items, allowRepin: allowRepin === true }),
  },
  autohedgePack: {
    list: () => invoke('autohedge:list'),
    importItems: (items, allowRepin) => invoke('autohedge:import', { items, allowRepin: allowRepin === true }),
  },
  vibeTradingPack: {
    list: () => invoke('vibe-trading:list'),
    importItems: (items, allowRepin) => invoke('vibe-trading:import', { items, allowRepin: allowRepin === true }),
  },
  unslopPack: {
    list: () => invoke('unslop:list'),
    importItems: (items, allowRepin) => invoke('unslop:import', { items, allowRepin: allowRepin === true }),
  },
  freefall: {
    list: () => invoke('freefall:list'),
    importItems: (items, allowRepin) => invoke('freefall:import', { items, allowRepin: allowRepin === true }),
    addScenarios: () => invoke('freefall:scenario'),
    emergencyStop: (source) => invoke('freefall:emergency-stop', { source: source || 'button' }),
    routinesList: () => invoke('freefall:routines-list'),
    routineSave: (payload) => invoke('freefall:routine-save', payload),
    routineReplay: (payload) => invoke('freefall:routine-replay', payload),
    routineRemove: (id) => invoke('freefall:routine-remove', { id }),
    siteNotesList: () => invoke('freefall:site-notes-list'),
    siteNoteSave: (payload) => invoke('freefall:site-notes-save', payload),
    siteNoteRemove: (payload) => invoke('freefall:site-notes-remove', payload),
    voiceTranscribe: (payload) => invoke('freefall:voice-transcribe', payload),
    voiceSynthesize: (payload) => invoke('freefall:voice-synthesize', payload),
    voiceChatterboxHealth: (payload) => invoke('freefall:voice-chatterbox-health', payload),
    modelCapabilities: () => invoke('freefall:model-capabilities'),
    markTiming: (payload) => invoke('freefall:timing-mark', payload),
  },
  openLlmVtuberPack: {
    list: () => invoke('open-llm-vtuber:list'),
    importItems: (items, allowRepin) => invoke('open-llm-vtuber:import', { items, allowRepin: allowRepin === true }),
  },
  ragAnythingPack: {
    list: () => invoke('rag-anything:list'),
    importItems: (items, allowRepin) => invoke('rag-anything:import', { items, allowRepin: allowRepin === true }),
  },
  ytdlp: {
    status: () => invoke('ytdlp:status'),
    inspect: (url) => invoke('ytdlp:inspect', { url }),
    playlist: (url) => invoke('ytdlp:playlist', { url }),
    download: (payload) => invoke('ytdlp:download', payload),
    subtitles: (payload) => invoke('ytdlp:subtitles', payload),
  },
  infisical: {
    status: () => invoke('infisical:status'),
    save: (payload) => invoke('infisical:save', payload),
    names: (payload) => invoke('infisical:names', payload),
    sync: (payload) => invoke('infisical:sync', payload),
  },
  packs: {
    pins: () => invoke('packs:pins'),
  },
  hitl: {
    status: () => invoke('hitl:status'),
    save: (payload) => invoke('hitl:save', payload),
    remove: (id) => invoke('hitl:delete', { id }),
  },
  scope: {
    status: () => invoke('scope:status'),
    save: (payload) => invoke('scope:save', payload),
  },
  auditHmac: {
    status: () => invoke('audit:hmac-status'),
    enable: () => invoke('audit:hmac-enable'),
    disable: () => invoke('audit:hmac-disable'),
  },
  security: {
    injectionStatus: () => invoke('security:injection-status'),
  },
  vaccine: {
    status: () => invoke('vaccine:status'),
  },
  opplan: {
    list: (payload) => invoke('opplan:list', payload),
    get: (runId) => invoke('opplan:get', { runId }),
    step: (payload) => invoke('opplan:step', payload),
    evidence: (payload) => invoke('opplan:evidence', payload),
    revise: (payload) => invoke('opplan:revise', payload),
  },
  evidence: {
    status: () => invoke('evidence:status'),
    list: (payload) => invoke('evidence:list', payload),
    add: (payload) => invoke('evidence:add', payload),
    revoke: (id, reason) => invoke('evidence:revoke', { id, reason }),
  },
  verifier: {
    run: (payload) => invoke('verifier:run', payload),
  },
  modelProfiles: {
    list: () => invoke('model-profiles:list'),
  },
  skillsGraph: {
    graph: () => invoke('skills:graph'),
    catalog: () => invoke('skills:catalog'),
    related: (name) => invoke('skills:related', { name }),
  },
  knowledge: {
    graph: () => invoke('knowledge:graph'),
    suggestions: () => invoke('knowledge:suggestions'),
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
  magnitude: {
    status: (payload) => invoke('magnitude:status', payload),
    start: () => invoke('magnitude:start'),
    stop: () => invoke('magnitude:stop'),
    diagnostic: () => invoke('magnitude:diagnostic'),
    copyDiagnostic: () => invoke('magnitude:copy-diagnostic'),
    logs: () => invoke('magnitude:logs'),
    saveRemote: (payload) => invoke('magnitude:save-remote', payload),
    parallel: () => invoke('magnitude:parallel'),
    hardware: () => invoke('magnitude:hardware'),
    devices: () => invoke('magnitude:devices'),
    deviceSet: (selection) => invoke('magnitude:device-set', { selection }),
    memory: () => invoke('magnitude:memory'),
    memorySet: (payload) => invoke('magnitude:memory-set', payload),
    memoryReset: () => invoke('magnitude:memory-reset'),
    models: () => invoke('magnitude:models'),
    recommend: () => invoke('magnitude:recommend'),
    modelShow: (id) => invoke('magnitude:model-show', { id }),
    modelSearch: (query) => invoke('magnitude:model-search', { query }),
    modelPull: (id) => invoke('magnitude:model-pull', { id }),
    modelCancel: (id) => invoke('magnitude:model-cancel', { id }),
    modelLoad: (id) => invoke('magnitude:model-load', { id }),
    modelStop: (id) => invoke('magnitude:model-stop', { id }),
    modelRemove: (id) => invoke('magnitude:model-remove', { id }),
    modelContext: (id, context) => invoke('magnitude:model-context', { id, context }),
    modelDrafter: (id, drafter) => invoke('magnitude:model-drafter', { id, drafter }),
    modelToggle: (id, action) => invoke('magnitude:model-toggle', { id, action }),
    folders: () => invoke('magnitude:folders'),
    folderAdd: (path) => invoke('magnitude:folder-add', { path }),
    folderToggle: (target, action) => invoke('magnitude:folder-toggle', { target, action }),
    hfStatus: () => invoke('magnitude:hf-status'),
    updateCheck: () => invoke('magnitude:update-check'),
    updateStatus: () => invoke('magnitude:update-status'),
    updateInstall: () => invoke('magnitude:update-install'),
    updatePin: (version) => invoke('magnitude:update-pin', { version }),
    updateUnpin: () => invoke('magnitude:update-unpin'),
    openApp: () => invoke('magnitude:open-app'),
  },
  sculta: {
    status: () => invoke('sculta:status'),
    diagnostic: () => invoke('sculta:diagnostic'),
    copyDiagnostic: () => invoke('sculta:copy-diagnostic'),
    test: () => invoke('sculta:test'),
    studioRun: (payload) => invoke('sculta:studio-run', payload),
    studioTx: (payload) => invoke('sculta:studio-tx', payload),
    studioExport: (payload) => invoke('sculta:studio-export', payload),
    studioRemember: (payload) => invoke('sculta:studio-remember', payload),
    library: (limit) => invoke('sculta:library', { limit }),
    printProfiles: (tech) => invoke('sculta:print-profiles', { tech }),
    printCheck: (payload) => invoke('sculta:print-check', payload),
    printOrient: (payload) => invoke('sculta:print-orient', payload),
    printExport: (payload) => invoke('sculta:print-export', payload),
  },
});
