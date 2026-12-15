const { ValidationError, AppError } = require('./errors.cjs');
const capabilities = require('./capabilities.cjs');
const { validateArgs } = require('./validate-tools.cjs');
const { safePreview, redactValue, redactText } = require('./security.cjs');
const { requiredRoot, resolveInside } = require('./paths.cjs');
const { createApproval } = require('./approval.cjs');
const audit = require('./audit.cjs');
const fsToolsFactory = require('./fs-tools.cjs');
const webToolsFactory = require('./web-tools.cjs');
const browserToolsFactory = require('./browser-tools.cjs');
const shellToolsFactory = require('./shell-tools.cjs');
const memory = require('./memory.cjs');
const vault = require('./vault.cjs');
const docIndex = require('./doc-index.cjs');
const ocr = require('./ocr.cjs');
const evolution = require('./evolution.cjs');
const proposals = require('./proposals.cjs');
const backup = require('./backup.cjs');

const OBSIDIAN_TOOLS = [
  {
    name: 'obsidian_remember',
    description: 'Enregistre une connaissance durable (ou une source) dans le cerveau Obsidian.',
    parameters: {
      type: 'object', additionalProperties: false, required: ['title', 'body'],
      properties: {
        title: { type: 'string', maxLength: 140 },
        body: { type: 'string', maxLength: 12000 },
        tags: { type: 'string', maxLength: 300 },
        source: { type: 'string', maxLength: 400 },
        folder: { type: 'string', maxLength: 200 },
        kind: { type: 'string', enum: ['knowledge', 'source'] },
        url: { type: 'string', maxLength: 500 },
      },
    },
    readOnly: false, dangerous: false, sensitive: false, network: false, replay: false, scope: 'files',
    async execute(args, ctx) {
      if (!ctx.settings?.obsidianEnabled) throw new ValidationError('Le cerveau Obsidian est désactivé dans les réglages.');
      if (args.kind === 'source') {
        const saved = await memory.rememberSource(ctx.settings, { title: args.title, url: args.url || args.source || '', content: args.body, kind: 'note' });
        if (!saved?.written) throw new ValidationError('Écriture de la source impossible (cerveau plein ou dossier indisponible).');
        return saved;
      }
      const saved = await memory.rememberKnowledge(ctx.settings, {
        title: args.title,
        body: args.body,
        tags: args.tags,
        source: args.source || 'agent',
        folder: args.folder || undefined,
      });
      if (!saved?.written) throw new ValidationError('Écriture de la connaissance impossible (cerveau plein ou dossier indisponible).');
      return saved;
    },
  },
  {
    name: 'obsidian_search',
    description: 'Cherche dans les notes du cerveau Obsidian (connaissances, sources, journal, tâches).',
    parameters: {
      type: 'object', additionalProperties: false, required: ['query'],
      properties: { query: { type: 'string', maxLength: 300 }, limit: { type: 'integer', minimum: 1, maximum: 20 } },
    },
    readOnly: true, dangerous: false, sensitive: false, network: false, replay: true, scope: 'files',
    async execute(args, ctx) {
      if (!ctx.settings?.obsidianEnabled) throw new ValidationError('Le cerveau Obsidian est désactivé dans les réglages.');
      return { query: args.query, results: await memory.searchBrain(ctx.settings, args.query, { limit: args.limit || 8 }) };
    },
  },
  {
    name: 'obsidian_status',
    description: 'Donne l’état du cerveau Obsidian (notes, taille, limite).',
    parameters: { type: 'object', additionalProperties: false, properties: {} },
    readOnly: true, dangerous: false, sensitive: false, network: false, replay: true, scope: 'files',
    async execute(_args, ctx) {
      return memory.status(ctx.settings, ctx.baseDir || undefined);
    },
  },
];

const DOC_TOOLS = [
  {
    name: 'doc_index_build',
    description: 'Construit l’index documentaire local du dossier autorisé (texte, PDF, DOCX, XLSX).',
    parameters: {
      type: 'object', additionalProperties: false,
      properties: { path: { type: 'string', maxLength: 500 } },
    },
    readOnly: false, dangerous: false, sensitive: false, network: false, replay: false, scope: 'index',
    async execute(args, ctx) {
      return docIndex.build(ctx.dataDir, ctx.settings, args.path || '.');
    },
  },
  {
    name: 'doc_index_search',
    description: 'Recherche dans l’index documentaire local.',
    parameters: {
      type: 'object', additionalProperties: false, required: ['query'],
      properties: { query: { type: 'string', maxLength: 300 }, limit: { type: 'integer', minimum: 1, maximum: 20 } },
    },
    readOnly: true, dangerous: false, sensitive: false, network: false, replay: true, scope: 'index',
    async execute(args, ctx) {
      return { query: args.query, results: await docIndex.search(ctx.dataDir, args.query, { limit: args.limit || 6 }) };
    },
  },
  {
    name: 'doc_index_stats',
    description: 'Donne les statistiques de l’index documentaire local.',
    parameters: { type: 'object', additionalProperties: false, properties: {} },
    readOnly: true, dangerous: false, sensitive: false, network: false, replay: true, scope: 'index',
    async execute(_args, ctx) {
      return docIndex.stats(ctx.dataDir);
    },
  },
];

const OCR_TOOLS = [
  {
    name: 'ocr_image',
    description: 'Extrait le texte d’une image du dossier autorisé avec Tesseract (OCR).',
    parameters: {
      type: 'object', additionalProperties: false, required: ['path'],
      properties: { path: { type: 'string', maxLength: 500 }, lang: { type: 'string', maxLength: 30 } },
    },
    readOnly: true, dangerous: false, sensitive: false, network: false, replay: true, scope: 'ocr',
    async execute(args, ctx, options) {
      const root = requiredRoot(ctx.settings);
      const target = resolveInside(root, args.path, { mustExist: true });
      const result = await ocr.image(target, {
        lang: args.lang || 'fra+eng',
        run: options.ocrRun,
        command: options.ocrCommand,
      });
      return { ...result, path: args.path };
    },
  },
  {
    name: 'ocr_status',
    description: 'Indique si Tesseract OCR est disponible.',
    parameters: { type: 'object', additionalProperties: false, properties: {} },
    readOnly: true, dangerous: false, sensitive: false, network: false, replay: true, scope: 'ocr',
    async execute(_args, _ctx, options) {
      return ocr.status({ command: options.ocrCommand });
    },
  },
];

const VAULT_TOOLS = [
  {
    name: 'vault_status',
    description: 'Indique si le coffre d’identifiants existe et s’il est déverrouillé.',
    parameters: { type: 'object', additionalProperties: false, properties: {} },
    readOnly: true, dangerous: false, sensitive: false, network: false, replay: true, scope: 'vault',
    async execute(_args, ctx) {
      return vault.status(ctx.dataDir);
    },
  },
  {
    name: 'vault_list_entries',
    description: 'Liste les identifiants du coffre sans afficher les mots de passe.',
    parameters: { type: 'object', additionalProperties: false, properties: {} },
    readOnly: true, dangerous: false, sensitive: false, network: false, replay: true, scope: 'vault',
    async execute(_args, ctx) {
      return { entries: vault.list(ctx.dataDir) };
    },
  },
  {
    name: 'vault_get_entry',
    description: 'Lit un identifiant du coffre. Le mot de passe n’est révélé que si reveal vaut true.',
    parameters: {
      type: 'object', additionalProperties: false, required: ['id'],
      properties: { id: { type: 'string', maxLength: 120 }, reveal: { type: 'boolean' } },
    },
    readOnly: true, dangerous: false, sensitive: true, network: false, replay: true, scope: 'vault',
    async execute(args, ctx) {
      return vault.getEntry(ctx.dataDir, args.id, { reveal: Boolean(args.reveal) });
    },
  },
  {
    name: 'vault_generate_password',
    description: 'Génère un mot de passe fort aléatoire.',
    parameters: {
      type: 'object', additionalProperties: false,
      properties: { length: { type: 'integer', minimum: 12, maximum: 64 }, noSymbols: { type: 'boolean' } },
    },
    readOnly: true, dangerous: false, sensitive: true, network: false, replay: true, scope: 'vault',
    async execute(args) {
      return { password: vault.generatePassword({ length: args.length || 20, noSymbols: args.noSymbols }) };
    },
  },
  {
    name: 'vault_totp',
    description: 'Calcule le code TOTP courant pour un identifiant du coffre.',
    parameters: {
      type: 'object', additionalProperties: false, required: ['id'],
      properties: { id: { type: 'string', maxLength: 120 } },
    },
    readOnly: true, dangerous: false, sensitive: true, network: false, replay: true, scope: 'vault',
    async execute(args, ctx) {
      return vault.totp(ctx.dataDir, args.id);
    },
  },
  {
    name: 'vault_add_entry',
    description: 'Ajoute un identifiant au coffre déverrouillé.',
    parameters: {
      type: 'object', additionalProperties: false, required: ['service'],
      properties: {
        service: { type: 'string', maxLength: 120 }, username: { type: 'string', maxLength: 200 },
        password: { type: 'string', maxLength: 500 }, url: { type: 'string', maxLength: 500 },
        notes: { type: 'string', maxLength: 2000 }, totpSecret: { type: 'string', maxLength: 200 },
      },
    },
    readOnly: false, dangerous: false, sensitive: true, network: false, replay: false, scope: 'vault',
    async execute(args, ctx) {
      return vault.addEntry(ctx.dataDir, args);
    },
  },
  {
    name: 'vault_delete_entry',
    description: 'Supprime un identifiant du coffre.',
    parameters: {
      type: 'object', additionalProperties: false, required: ['id'],
      properties: { id: { type: 'string', maxLength: 120 } },
    },
    readOnly: false, dangerous: true, sensitive: true, network: false, replay: false, scope: 'vault',
    async execute(args, ctx) {
      return vault.deleteEntry(ctx.dataDir, args.id);
    },
  },
];

const EVOLUTION_TOOLS = [
  {
    name: 'evolution_status',
    description: 'Donne les propositions d’auto-évolution et les statistiques récentes.',
    parameters: { type: 'object', additionalProperties: false, properties: {} },
    readOnly: true, dangerous: false, sensitive: false, network: false, replay: true, scope: 'files',
    async execute(_args, ctx) {
      return evolution.status(ctx.dataDir, ctx.settings);
    },
  },
  {
    name: 'evolution_force_cycle',
    description: 'Analyse les traces et l’audit pour créer des propositions d’auto-évolution limitées.',
    parameters: { type: 'object', additionalProperties: false, properties: {} },
    readOnly: false, dangerous: true, sensitive: false, network: false, replay: false, scope: 'files',
    async execute(_args, ctx) {
      if (!ctx.settings?.evolutionEnabled) throw new ValidationError('L’auto-évolution est désactivée.');
      return evolution.scan(ctx.dataDir, ctx.settings);
    },
  },
  {
    name: 'evolution_run_skill',
    description: 'Lance une compétence d’auto-évolution limitée : backup, index ou proposals.',
    parameters: {
      type: 'object', additionalProperties: false, required: ['skill'],
      properties: { skill: { type: 'string', enum: ['backup', 'index', 'proposals'] } },
    },
    readOnly: false, dangerous: true, sensitive: false, network: false, replay: false, scope: 'files',
    async execute(args, ctx) {
      if (!ctx.settings?.evolutionEnabled) throw new ValidationError('L’auto-évolution est désactivée.');
      if (args.skill === 'backup') {
        return backup.create(ctx.dataDir, { brainDir: ctx.settings.obsidianEnabled ? ctx.settings.obsidianVault : '' });
      }
      if (args.skill === 'index') return docIndex.build(ctx.dataDir, ctx.settings, '.');
      return evolution.scan(ctx.dataDir, ctx.settings);
    },
  },
];

const PROPOSAL_TOOLS = [
  {
    name: 'proposal_create',
    description: 'Crée une proposition à approuver par l’utilisateur (note, fichier ou commande shell).',
    parameters: {
      type: 'object', additionalProperties: false, required: ['title', 'action'],
      properties: {
        title: { type: 'string', maxLength: 160 },
        description: { type: 'string', maxLength: 4000 },
        action: { type: 'object' },
      },
    },
    readOnly: false, dangerous: false, sensitive: false, network: false, replay: false, scope: 'files',
    async execute(args, ctx) {
      return proposals.create(ctx.dataDir, { ...args, runId: ctx.runId });
    },
  },
  {
    name: 'proposal_list',
    description: 'Liste les propositions à approuver.',
    parameters: { type: 'object', additionalProperties: false, properties: { limit: { type: 'integer', minimum: 1, maximum: 100 } } },
    readOnly: true, dangerous: false, sensitive: false, network: false, replay: true, scope: 'files',
    async execute(args, ctx) {
      return { proposals: proposals.list(ctx.dataDir, args.limit || 50) };
    },
  },
];

function requiresApproval(name, caps, settings, ctx) {
  if (ctx.preApproved) return false;
  const autonomy = Boolean(ctx.autonomy);
  if (autonomy) {
    if (caps.dangerous) return !(settings?.autonomyAllowDangerous || ctx.allowDangerous);
    return false;
  }
  if (caps.dangerous) return true;
  if (caps.scope === 'shell' && caps.effect === 'write') return true;
  if (caps.scope === 'vault' && caps.effect === 'write') return true;
  if (name.startsWith('fs_') && caps.effect === 'write') return true;
  if (name === 'browser_click' || name === 'browser_fill_form') return true;
  if (name === 'doc_index_build') return true;
  if (name === 'evolution_force_cycle' || name === 'evolution_run_skill') return true;
  return false;
}

function createToolbox(options = {}) {
  const dataDir = options.dataDir;
  const getSettings = typeof options.getSettings === 'function' ? options.getSettings : () => options.settings || {};
  const approval = options.approval || createApproval({ handler: options.approvalHandler });
  const fsTools = fsToolsFactory.createFsTools({ dataDir });
  const webTools = webToolsFactory.createWebTools({
    fetchImpl: options.fetchImpl,
    respectRobots: options.respectRobots,
    allowLocal: options.allowLocal,
    lookup: options.lookup,
  });
  const browserTools = browserToolsFactory.createBrowserTools({
    BrowserWindow: options.BrowserWindow,
    getSettings,
    dataDir,
    partition: options.partition,
  });
  const shellTools = shellToolsFactory.createShellTools({ spawnImpl: options.spawnImpl });

  const tools = [
    ...fsTools.tools,
    ...OBSIDIAN_TOOLS,
    ...webTools.tools,
    ...browserTools.tools,
    ...shellTools.tools,
    ...DOC_TOOLS,
    ...OCR_TOOLS,
    ...VAULT_TOOLS,
    ...EVOLUTION_TOOLS,
    ...PROPOSAL_TOOLS,
  ];
  capabilities.assertCapabilities(tools);
  const byName = new Map();
  for (const tool of tools) {
    if (byName.has(tool.name)) throw new Error(`Outil dupliqué : ${tool.name}`);
    byName.set(tool.name, tool);
  }

  const extra = { ocrRun: options.ocrRun, ocrCommand: options.ocrCommand };

  async function execute(name, rawArgs = {}, rawCtx = {}) {
    const tool = byName.get(String(name || ''));
    if (!tool) throw new ValidationError(`Outil inconnu : ${String(name || '').slice(0, 80)}`);
    const caps = capabilities.capabilitiesFor(tool.name);
    const settings = rawCtx.settings || getSettings() || {};
    const ctx = {
      ...rawCtx,
      dataDir,
      settings,
      runId: String(rawCtx.runId || 'direct').slice(0, 80),
      baseDir: rawCtx.baseDir || options.baseDir,
    };
    const args = validateArgs(tool.parameters, rawArgs || {});

    if (tool.name.startsWith('web_') && !settings.webEnabled) {
      throw new ValidationError('La recherche web est désactivée. Activez-la dans Paramètres > Agent.');
    }
    if (tool.name.startsWith('browser_') && !settings.browserEnabled) {
      throw new ValidationError('Le navigateur intégré est désactivé dans Paramètres > Agent.');
    }

    const started = Date.now();
    const sensitive = Boolean(caps.sensitive);
    const loggedArgs = sensitive ? redactValue(args) : redactValue(args);
    const needs = requiresApproval(tool.name, caps, settings, rawCtx);
    let decision = { approved: true, reason: 'autorisé' };
    const autonomy = Boolean(rawCtx.autonomy);
    if (needs && autonomy && caps.dangerous && !(settings.autonomyAllowDangerous || rawCtx.allowDangerous)) {
      decision = { approved: false, reason: 'Action dangereuse refusée en mode autonome (réglage non autorisé).' };
    } else if (needs) {
      const request = {
        runId: ctx.runId,
        tool: tool.name,
        description: tool.description,
        scope: caps.scope,
        effect: caps.effect,
        risk: caps.dangerous ? 'danger' : 'modéré',
        argsPreview: safePreview(loggedArgs, 500),
        args: loggedArgs,
      };
      decision = await approval.ask(request);
      audit.logEvent(dataDir, decision.approved ? 'approval_granted' : 'approval_denied', {
        runId: ctx.runId,
        tool: tool.name,
        reason: decision.reason || '',
      });
      if (!decision.approved) {
        const reasonText = String(decision.reason || 'confirmation refusée').trim().replace(/[.\s]+$/, '');
        throw new AppError('APPROVAL_DENIED', `Action refusée : ${reasonText || 'confirmation refusée'}.`);
      }
    }

    audit.logEvent(dataDir, 'tool_call', { runId: ctx.runId, tool: tool.name, args: loggedArgs, sensitive });
    try {
      const result = await tool.execute(args, ctx, extra);
      const durationMs = Date.now() - started;
      audit.logEvent(dataDir, 'tool_result', {
        runId: ctx.runId,
        tool: tool.name,
        ok: true,
        durationMs,
        result: sensitive ? '[MASQUÉ]' : safePreview(result, 500),
      });
      return result;
    } catch (err) {
      audit.logEvent(dataDir, 'tool_error', {
        runId: ctx.runId,
        tool: tool.name,
        ok: false,
        durationMs: Date.now() - started,
        error: redactText(String(err?.message || 'Erreur')).slice(0, 400),
      });
      throw err;
    }
  }

  return {
    tools,
    byName,
    execute,
    approval,
    close() {
      browserTools.close();
    },
  };
}

module.exports = {
  createToolbox,
  requiresApproval,
  OBSIDIAN_TOOLS,
  DOC_TOOLS,
  OCR_TOOLS,
  VAULT_TOOLS,
  EVOLUTION_TOOLS,
  PROPOSAL_TOOLS,
};
