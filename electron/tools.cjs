const fs = require('node:fs');
const path = require('node:path');
const { ValidationError, AppError } = require('./errors.cjs');
const capabilities = require('./capabilities.cjs');
const { validateArgs } = require('./validate-tools.cjs');
const { safePreview, redactValue, redactText } = require('./security.cjs');
const security = require('./security.cjs');
const riskGate = require('./risk-gate.cjs');
const actionLock = require('./action-lock.cjs');
const siteNotes = require('./site-notes.cjs');
const { requiredRoot, resolveInside } = require('./paths.cjs');
const { createApproval } = require('./approval.cjs');
const audit = require('./audit.cjs');
const hitlPolicy = require('./hitl-policy.cjs');
const scopeGuard = require('./scope-guard.cjs');
const fsToolsFactory = require('./fs-tools.cjs');
const webToolsFactory = require('./web-tools.cjs');
const browserToolsFactory = require('./browser-tools.cjs');
const shellToolsFactory = require('./shell-tools.cjs');
const memory = require('./memory.cjs');
const vault = require('./vault.cjs');
const docIndex = require('./doc-index.cjs');
const ocr = require('./ocr.cjs');
const evolution = require('./evolution.cjs');
const skills = require('./skills.cjs');
const skillSearch = require('./skill-search.cjs');
const proposals = require('./proposals.cjs');
const backup = require('./backup.cjs');
const { createSculta } = require('./sculta.cjs');
const scultaLibrary = require('./sculta-library.cjs');
const { createMcp } = require('./mcp.cjs');

function exportPreview(settings, exported) {
  if (!exported?.path || !settings?.allowedRoot) return '';
  if (exported.format !== 'png' && exported.format !== 'svg') return '';
  try {
    const root = requiredRoot(settings);
    const target = resolveInside(root, exported.path);
    const stat = fs.statSync(target);
    const limit = exported.format === 'png' ? 650 * 1024 : 250 * 1024;
    if (!stat.isFile() || stat.size <= 0 || stat.size > limit) return '';
    const mime = exported.format === 'png' ? 'image/png' : 'image/svg+xml';
    return `data:${mime};base64,${fs.readFileSync(target).toString('base64')}`;
  } catch {
    return '';
  }
}

const CONTEXT_TOOLS = [
  {
    name: 'context_manage',
    description: 'Gère le contexte de travail : épingler une note, retirer une épingle ou compacter les anciens messages (archivés).',
    parameters: {
      type: 'object', additionalProperties: false, required: ['action'],
      properties: {
        action: { type: 'string', enum: ['pin', 'unpin', 'compact'] },
        text: { type: 'string', maxLength: 400 },
        index: { type: 'integer', minimum: 0, maximum: 5 },
      },
    },
    readOnly: false, dangerous: false, sensitive: false, network: false, replay: false, scope: 'context',
    async execute(args, ctx) {
      if (!ctx.settings?.contextControlEnabled) {
        throw new ValidationError('Le pilotage du contexte est désactivé dans les réglages.');
      }
      if (typeof ctx.manageContext !== 'function') throw new ValidationError('Contexte de travail indisponible.');
      return ctx.manageContext(args);
    },
  },
];

const CATALOG_TOOLS = [
  {
    name: 'tool_describe',
    description: 'Donne la description complète et les paramètres d’un outil par son nom.',
    parameters: {
      type: 'object', additionalProperties: false, required: ['name'],
      properties: { name: { type: 'string', maxLength: 80 } },
    },
    readOnly: true, dangerous: false, sensitive: false, network: false, replay: true, scope: 'files',
    async execute(args, ctx) {
      const tool = ctx.catalog instanceof Map ? ctx.catalog.get(String(args.name || '')) : null;
      if (!tool) throw new ValidationError('Outil introuvable dans le catalogue.');
      const caps = capabilities.capabilitiesFor(tool.name);
      return {
        name: tool.name,
        description: tool.description,
        parameters: tool.parameters,
        flags: {
          readOnly: Boolean(tool.readOnly),
          dangerous: Boolean(tool.dangerous),
          sensitive: Boolean(tool.sensitive),
          scope: caps.scope,
          effect: caps.effect,
        },
      };
    },
  },
];

const SKILL_TOOLS = [
  {
    name: 'skill_list',
    description: 'Liste compacte des compétences disponibles (noms). Avec query : filtre nom, titre, description et tags ; limit borne les résultats.',
    parameters: {
      type: 'object', additionalProperties: false,
      properties: {
        includeArchived: { type: 'boolean' },
        query: { type: 'string', maxLength: 120 },
        limit: { type: 'integer', minimum: 1, maximum: 50 },
      },
    },
    readOnly: true, dangerous: false, sensitive: false, network: false, replay: true, scope: 'files',
    async execute(args, ctx) {
      const rows = skills.list(ctx.dataDir, { includeArchived: args.includeArchived === true });
      const query = String(args.query || '').trim().toLowerCase();
      if (!query) {
        return {
          count: rows.length,
          skills: rows.map((row) => ({ name: row.name })),
          hint: 'Liste compacte : lire une fiche avec skill_read(name), ou filtrer avec query et limit.',
        };
      }
      const normalize = (value) => String(value || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
      const terms = normalize(query).split(/\s+/).filter(Boolean);
      const limit = Math.min(Math.max(Number(args.limit) || 20, 1), 50);
      const matched = rows.filter((row) => {
        const hay = normalize([row.name, row.title, row.description, (row.tags || []).join(' ')].join(' '));
        return terms.every((term) => hay.includes(term));
      }).slice(0, limit);
      return {
        query,
        count: rows.length,
        matched: matched.length,
        skills: matched.map((row) => ({ name: row.name, title: row.title, description: row.description, source: row.source })),
      };
    },
  },
  {
    name: 'skill_read',
    description: 'Lit une compétence active par son nom. Avec query : recherche BM25 en lecture seule.',
    parameters: {
      type: 'object', additionalProperties: false, required: ['name'],
      properties: {
        name: { type: 'string', maxLength: 80 },
        query: { type: 'string', maxLength: 200 },
        limit: { type: 'integer', minimum: 1, maximum: 8 },
      },
    },
    readOnly: true, dangerous: false, sensitive: false, network: false, replay: true, scope: 'files',
    async execute(args, ctx) {
      if (typeof args.query === 'string' && args.query.trim()) {
        return skillSearch.searchSkill(skills, ctx.dataDir, args.name, args.query, { limit: args.limit });
      }
      return skills.read(ctx.dataDir, args.name);
    },
  },
];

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
      const results = await docIndex.search(ctx.dataDir, args.query, { limit: args.limit || 6 });
      const links = results.flatMap((row) => (row.links || []).map((link) => ({ from: row.path, ...link }))).slice(0, 20);
      const related = results.flatMap((row) => (row.related || []).map((doc) => ({ from: row.path, ...doc }))).slice(0, 20);
      return { query: args.query, results, links, related };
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
    description: 'Donne l’historique de l’auto-évolution autonome et les statistiques récentes.',
    parameters: { type: 'object', additionalProperties: false, properties: {} },
    readOnly: true, dangerous: false, sensitive: false, network: false, replay: true, scope: 'files',
    async execute(_args, ctx) {
      return evolution.status(ctx.dataDir, ctx.settings);
    },
  },
  {
    name: 'evolution_force_cycle',
    description: 'Analyse les traces et l’audit, puis applique automatiquement les évolutions sûres (notes, compétences, commandes, réglages autorisés).',
    parameters: { type: 'object', additionalProperties: false, properties: {} },
    readOnly: false, dangerous: true, sensitive: false, network: false, replay: false, scope: 'files',
    async execute(_args, ctx) {
      if (!ctx.settings?.evolutionEnabled) throw new ValidationError('L’auto-évolution est désactivée.');
      return evolution.scan(ctx.dataDir, ctx.settings);
    },
  },
  {
    name: 'evolution_run_skill',
    description: 'Lance une compétence d’auto-évolution encadrée : backup, index ou propositions automatiques.',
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

const SCULTA_TOOLS = [
  {
    name: 'sculta_eval',
    description: 'Évalue un script Sculta-Pipe (CAO 3D) avec contrôle strict et renvoie les invariants des pièces (étanchéité, volume, dimensions).',
    parameters: {
      type: 'object', additionalProperties: false, required: ['code'],
      properties: {
        code: { type: 'string', maxLength: 20000 },
        strict: { type: 'boolean' },
        critique: { type: 'boolean' },
      },
    },
    readOnly: true, dangerous: false, sensitive: false, network: false, replay: false, scope: 'cad',
    async execute(args, ctx) {
      if (!ctx.sculta) throw new ValidationError('Moteur Sculta indisponible.');
      return ctx.sculta.evalScript({
        code: args.code,
        strict: args.strict !== false,
        critique: args.critique !== false,
        settings: ctx.settings,
        runId: ctx.runId,
      });
    },
  },
  {
    name: 'sculta_inspect',
    description: 'Lit la spécification Sculta-Pipe (sujet facultatif) ou lance le contrôle qualité (lint et contacts) sur un script Sculta.',
    parameters: {
      type: 'object', additionalProperties: false,
      properties: {
        code: { type: 'string', maxLength: 20000 },
        topic: { type: 'string', enum: ['deform', 'curves', 'uv', 'normals', 'remesh', 'scene'] },
        lint: { type: 'boolean' },
      },
    },
    readOnly: true, dangerous: false, sensitive: false, network: false, replay: false, scope: 'cad',
    async execute(args, ctx) {
      if (!ctx.sculta) throw new ValidationError('Moteur Sculta indisponible.');
      if (args.topic) return ctx.sculta.spec(args.topic, { settings: ctx.settings });
      if (args.code) return ctx.sculta.lintScript({ code: args.code, settings: ctx.settings });
      throw new ValidationError('Indiquez un script Sculta ou un sujet de spécification.');
    },
  },
  {
    name: 'sculta_export',
    description: 'Exporte un script Sculta-Pipe dans le dossier autorisé (glb, step, stl, 3mf, obj, svg ou png). Une confirmation est demandée.',
    parameters: {
      type: 'object', additionalProperties: false, required: ['code', 'format', 'path'],
      properties: {
        code: { type: 'string', maxLength: 20000 },
        format: { type: 'string', enum: ['glb', 'step', 'stl', '3mf', 'obj', 'svg', 'png'] },
        path: { type: 'string', maxLength: 500 },
        view: { type: 'string', enum: ['quad', 'front', 'back', 'right', 'left', 'top', 'iso'] },
        size: { type: 'integer', minimum: 64, maximum: 2048 },
        scene: { type: 'boolean' },
        strict: { type: 'boolean' },
      },
    },
    readOnly: false, dangerous: false, sensitive: false, network: false, replay: false, scope: 'cad',
    async execute(args, ctx) {
      if (!ctx.sculta) throw new ValidationError('Moteur Sculta indisponible.');
      const exported = await ctx.sculta.exportModel({
        code: args.code,
        format: args.format,
        path: args.path,
        view: args.view,
        size: args.size,
        scene: args.scene,
        strict: args.strict,
        settings: ctx.settings,
        runId: ctx.runId,
      });
      let library = null;
      let brain = { written: false, reason: 'disabled' };
      if (ctx.dataDir) {
        const remembered = await scultaLibrary.rememberExport(ctx.dataDir, ctx.settings, {
          title: path.basename(exported.path || args.path || 'Modele'),
          script: args.code,
          format: exported.format,
          path: exported.path,
          bytes: exported.bytes,
          sha256: exported.sha256,
          runId: ctx.runId,
          source: 'agent',
          previewDataUrl: exportPreview(ctx.settings, exported),
        });
        library = remembered.entry;
        brain = remembered.brain;
      }
      return { ...exported, library, brain };
    },
  },
  {
    name: 'sculta_tx',
    description: 'Gère les points de reprise du script Sculta courant : checkpoint, rollback, undo ou reset.',
    parameters: {
      type: 'object', additionalProperties: false, required: ['action'],
      properties: {
        action: { type: 'string', enum: ['checkpoint', 'rollback', 'undo', 'reset'] },
        tag: { type: 'string', maxLength: 60 },
      },
    },
    readOnly: true, dangerous: false, sensitive: false, network: false, replay: false, scope: 'cad',
    async execute(args, ctx) {
      if (!ctx.sculta) throw new ValidationError('Moteur Sculta indisponible.');
      return ctx.sculta.tx({
        action: args.action,
        tag: args.tag,
        settings: ctx.settings,
        runId: ctx.runId,
      });
    },
  },
];

const SCULTA_PRINT_TOOLS = [
  {
    name: 'sculta_print_profiles',
    description: 'Liste les imprimantes (volume, buses, emplacements multi-matériaux), matières et inserts thermiques disponibles dans sculta-print.',
    parameters: {
      type: 'object', additionalProperties: false,
      properties: { tech: { type: 'string', enum: ['fdm', 'sla', 'msla', 'sls'] } },
    },
    readOnly: true, dangerous: false, sensitive: false, network: false, replay: false, scope: 'cad',
    async execute(args, ctx) {
      if (!ctx.sculta) throw new ValidationError('Moteur Sculta indisponible.');
      return ctx.sculta.printProfiles({ tech: args.tech, settings: ctx.settings });
    },
  },
  {
    name: 'sculta_print_check',
    description: 'Audit d’impression 3D (DFM) d’un script Sculta : surplombs, parois, volume imprimable, changements de matière AMS/MMU et purge estimée. Peut écrire une carte thermique PNG dans le dossier autorisé (confirmation demandée).',
    parameters: {
      type: 'object', additionalProperties: false, required: ['code'],
      properties: {
        code: { type: 'string', maxLength: 20000 },
        printer: { type: 'string', maxLength: 60 },
        material: { type: 'string', maxLength: 60 },
        heatmap: { type: 'string', maxLength: 500 },
      },
    },
    readOnly: false, dangerous: false, sensitive: false, network: false, replay: false, scope: 'cad',
    async execute(args, ctx) {
      if (!ctx.sculta) throw new ValidationError('Moteur Sculta indisponible.');
      return ctx.sculta.printCheck({
        code: args.code,
        printer: args.printer,
        material: args.material,
        heatmap: args.heatmap,
        settings: ctx.settings,
      });
    },
  },
  {
    name: 'sculta_print_orient',
    description: 'Cherche la meilleure orientation d’impression 3D d’un script Sculta (surplombs, contact plateau).',
    parameters: {
      type: 'object', additionalProperties: false, required: ['code'],
      properties: {
        code: { type: 'string', maxLength: 20000 },
        printer: { type: 'string', maxLength: 60 },
        material: { type: 'string', maxLength: 60 },
      },
    },
    readOnly: true, dangerous: false, sensitive: false, network: false, replay: false, scope: 'cad',
    async execute(args, ctx) {
      if (!ctx.sculta) throw new ValidationError('Moteur Sculta indisponible.');
      return ctx.sculta.printOrient({
        code: args.code,
        printer: args.printer,
        material: args.material,
        settings: ctx.settings,
      });
    },
  },
  {
    name: 'sculta_print_export',
    description: 'Exporte un script Sculta en fichier prêt pour trancheur (3mf, step, stl, obj ou glb) dans le dossier autorisé. Le 3MF est multi-couleur via les appels mat("id", color=(r,g,b)) du script ; les pièces modificateurs sont marquées pour Bambu Studio, OrcaSlicer et PrusaSlicer. Une confirmation est demandée.',
    parameters: {
      type: 'object', additionalProperties: false, required: ['code', 'format', 'path'],
      properties: {
        code: { type: 'string', maxLength: 20000 },
        format: { type: 'string', enum: ['3mf', 'step', 'stl', 'obj', 'glb'] },
        path: { type: 'string', maxLength: 500 },
        printer: { type: 'string', maxLength: 60 },
        material: { type: 'string', maxLength: 60 },
        orient: { type: 'boolean' },
        modifiers: { type: 'array', maxItems: 20, items: { type: 'string', maxLength: 60 } },
        noThumbnail: { type: 'boolean' },
      },
    },
    readOnly: false, dangerous: false, sensitive: false, network: false, replay: false, scope: 'cad',
    async execute(args, ctx) {
      if (!ctx.sculta) throw new ValidationError('Moteur Sculta indisponible.');
      const exported = await ctx.sculta.printExport({
        code: args.code,
        format: args.format,
        path: args.path,
        printer: args.printer,
        material: args.material,
        orient: args.orient === true,
        modifiers: args.modifiers,
        noThumbnail: args.noThumbnail === true,
        settings: ctx.settings,
      });
      let library = null;
      let brain = { written: false, reason: 'disabled' };
      if (ctx.dataDir) {
        const remembered = await scultaLibrary.rememberExport(ctx.dataDir, ctx.settings, {
          title: path.basename(exported.path || args.path || 'Modele'),
          script: args.code,
          format: exported.format,
          path: exported.path,
          bytes: exported.bytes,
          sha256: exported.sha256,
          runId: ctx.runId,
          source: 'print',
          previewDataUrl: '',
        });
        library = remembered.entry;
        brain = remembered.brain;
      }
      return { ...exported, library, brain };
    },
  },
];

const MCP_TOOLS = [
  {
    name: 'mcp_list_tools',
    description: 'Liste les serveurs MCP configurés, ou les outils d’un serveur MCP externe.',
    parameters: {
      type: 'object', additionalProperties: false,
      properties: { server: { type: 'string', maxLength: 40 } },
    },
    readOnly: true, dangerous: false, sensitive: false, network: true, replay: false, scope: 'mcp',
    async execute(args, ctx) {
      if (!ctx.mcp) throw new ValidationError('Client MCP indisponible.');
      return ctx.mcp.listTools(ctx.settings, args.server || '');
    },
  },
  {
    name: 'mcp_call_tool',
    description: 'Appelle un outil d’un serveur MCP externe configuré. Une confirmation est demandée.',
    parameters: {
      type: 'object', additionalProperties: false, required: ['server', 'tool'],
      properties: {
        server: { type: 'string', maxLength: 40 },
        tool: { type: 'string', maxLength: 80 },
        arguments: { type: 'object' },
      },
    },
    readOnly: false, dangerous: true, sensitive: false, network: true, replay: false, scope: 'mcp',
    async execute(args, ctx) {
      if (!ctx.mcp) throw new ValidationError('Client MCP indisponible.');
      return ctx.mcp.callTool(ctx.settings, {
        server: args.server,
        tool: args.tool,
        arguments: args.arguments || {},
      });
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
  if (caps.scope === 'cad' && caps.effect === 'write') return true;
  if (caps.scope === 'mcp' && caps.effect === 'write') return true;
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
  const sculta = options.sculta || createSculta({ dataDir });
  const mcp = options.mcp || createMcp({ env: options.env, dataDir });

  const tools = [
    ...fsTools.tools,
    ...CONTEXT_TOOLS,
    ...CATALOG_TOOLS,
    ...SKILL_TOOLS,
    ...OBSIDIAN_TOOLS,
    ...webTools.tools,
    ...browserTools.tools,
    ...shellTools.tools,
    ...DOC_TOOLS,
    ...OCR_TOOLS,
    ...VAULT_TOOLS,
    ...EVOLUTION_TOOLS,
    ...PROPOSAL_TOOLS,
    ...SCULTA_TOOLS,
    ...SCULTA_PRINT_TOOLS,
    ...MCP_TOOLS,
  ];
  capabilities.assertCapabilities(tools);
  const byName = new Map();
  for (const tool of tools) {
    if (byName.has(tool.name)) throw new Error(`Outil dupliqué : ${tool.name}`);
    byName.set(tool.name, tool);
  }

  const extra = { ocrRun: options.ocrRun, ocrCommand: options.ocrCommand };

  async function execute(name, rawArgs = {}, rawCtx = {}) {
    let tool = byName.get(String(name || ''));
    if (!tool) throw new ValidationError(`Outil inconnu : ${String(name || '').slice(0, 80)}`);
    let caps = capabilities.capabilitiesFor(tool.name);
    const settings = rawCtx.settings || getSettings() || {};
    const ctx = {
      ...rawCtx,
      dataDir,
      settings,
      runId: String(rawCtx.runId || 'direct').slice(0, 80),
      baseDir: rawCtx.baseDir || options.baseDir,
      sculta,
      mcp,
      catalog: byName,
    };
    let args = validateArgs(tool.parameters, rawArgs || {});
    const originalToolName = tool.name;

    // Politique HITL déclarative : allow, deny ou redirection vers un outil de lecture seule.
    const hitl = hitlPolicy.evaluate(dataDir, { tool: tool.name, caps });
    if (hitl.decision === 'deny') {
      audit.logEvent(dataDir, 'hitl_denied', { runId: ctx.runId, tool: tool.name, ruleId: hitl.ruleId, reason: hitl.reason });
      throw new AppError('APPROVAL_DENIED', `Action refusée par la politique HITL : ${String(hitl.reason || 'règle deny').slice(0, 160)}`);
    }
    let hitlAllowed = false;
    if (hitl.decision === 'allow') {
      hitlAllowed = true;
      audit.logEvent(dataDir, 'hitl_allowed', { runId: ctx.runId, tool: tool.name, ruleId: hitl.ruleId });
    } else if (hitl.decision === 'redirect') {
      const target = byName.get(hitl.redirectTool);
      if (!target) {
        audit.logEvent(dataDir, 'hitl_redirect_failed', { runId: ctx.runId, tool: tool.name, redirectTool: hitl.redirectTool });
        throw new AppError('APPROVAL_DENIED', `Action redirigée impossible : outil ${hitl.redirectTool} indisponible.`);
      }
      try {
        args = validateArgs(target.parameters, rawArgs || {});
      } catch {
        audit.logEvent(dataDir, 'hitl_redirect_failed', { runId: ctx.runId, tool: tool.name, redirectTool: hitl.redirectTool, reason: 'arguments' });
        throw new AppError('APPROVAL_DENIED', `Action redirigée : utilisez plutôt ${hitl.redirectTool}, avec des arguments compatibles.`);
      }
      tool = target;
      caps = capabilities.capabilitiesFor(tool.name);
      audit.logEvent(dataDir, 'hitl_redirected', { runId: ctx.runId, from: originalToolName, to: tool.name, ruleId: hitl.ruleId });
      hitlAllowed = true;
    }

    if (tool.name.startsWith('web_') && !settings.webEnabled) {
      throw new ValidationError('La recherche web est désactivée. Activez-la dans Paramètres > Agent.');
    }
    if (tool.name.startsWith('browser_') && !settings.browserEnabled) {
      throw new ValidationError('Le navigateur intégré est désactivé dans Paramètres > Agent.');
    }

    // Contrat de périmètre : observation par défaut, blocage fail-closed en mode enforce.
    const scopeCheck = scopeGuard.check(dataDir, {
      settings,
      tool: tool.name,
      caps,
      args,
      runId: ctx.runId,
    });
    if (!scopeCheck.ok) {
      throw new ValidationError(`Action hors périmètre : ${(scopeCheck.violations[0] || 'portée non autorisée').slice(0, 160)}`);
    }

    security.syncSecrets(settings);
    // Détecteur local de risque (Freefall) : observation ou blocage, sans remplacer HITL.
    const risk = riskGate.evaluate(tool.name, caps, args, dataDir, settings);
    if (risk.applied && risk.findings.length > 0) {
      audit.logEvent(dataDir, 'risk_gate_observed', {
        runId: ctx.runId,
        tool: tool.name,
        mode: risk.mode,
        level: risk.level,
        codes: risk.findings.map((row) => row.code),
      });
    }
    const riskBlocked = risk.blocked === true;
    const started = Date.now();
    const sensitive = Boolean(caps.sensitive);
    const loggedArgs = redactValue(args);
    const autonomy = Boolean(rawCtx.autonomy);
    const keepAutonomyDangerGuard = autonomy && caps.dangerous && !(settings.autonomyAllowDangerous || rawCtx.allowDangerous);
    const needs = riskBlocked || (hitlAllowed && !keepAutonomyDangerGuard ? false : requiresApproval(tool.name, caps, settings, rawCtx));
    let decision = { approved: true, reason: 'autorisé' };
    if (needs && autonomy && (caps.dangerous || riskBlocked) && !(settings.autonomyAllowDangerous || rawCtx.allowDangerous)) {
      if (riskBlocked) {
        audit.logEvent(dataDir, 'risk_gate_blocked', { runId: ctx.runId, tool: tool.name, level: risk.level, codes: risk.findings.map((row) => row.code), autonomy: true });
      }
      decision = { approved: false, reason: riskBlocked ? 'Action refusée par le détecteur de risque en mode autonome (réglage non autorisé).' : 'Action dangereuse refusée en mode autonome (réglage non autorisé).' };
      throw new AppError('APPROVAL_DENIED', decision.reason);
    } else if (needs) {
      const request = {
        runId: ctx.runId,
        tool: tool.name,
        description: tool.description,
        scope: caps.scope,
        effect: caps.effect,
        risk: caps.dangerous || riskBlocked ? 'danger' : 'modéré',
        riskGate: riskBlocked ? { level: risk.level, codes: risk.findings.map((row) => row.code) } : null,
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

    if (riskBlocked) {
      audit.logEvent(dataDir, 'risk_gate_confirmed', { runId: ctx.runId, tool: tool.name, codes: risk.findings.map((row) => row.code) });
    }
    audit.logEvent(dataDir, 'tool_call', { runId: ctx.runId, tool: tool.name, args: loggedArgs, sensitive });
    // Verrou d’action unique (Freefall) : une seule action sensible à la fois.
    let lock = null;
    if (actionLock.isSensitiveAction(tool.name, caps)) {
      lock = actionLock.acquire(tool.name, { tool: tool.name, runId: ctx.runId });
      if (!lock.ok) {
        audit.logEvent(dataDir, 'action_locked', { runId: ctx.runId, tool: tool.name, holder: lock.holder?.tool || '' });
        throw new AppError('ACTION_LOCKED', `Une autre action sensible est en cours (${String(lock.holder?.tool || 'action').slice(0, 60)}). Attendez sa fin avant de réessayer.`);
      }
    }
    try {
      const rawResult = await tool.execute(args, ctx, extra);
      let result = rawResult;
      // Notes contextuelles (Freefall) : uniquement pour le domaine ou l’outil actif.
      if (!sensitive && result && typeof result === 'object' && !Array.isArray(result)) {
        const notes = siteNotes.forContext(dataDir, {
          tool: tool.name,
          url: result.url || result.href || args.url || '',
          domain: result.domain || args.domain || '',
        });
        if (notes) result = { ...result, siteNotes: notes };
      }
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
    } finally {
      if (lock && lock.ok) lock.release();
    }
  }

  return {
    tools,
    byName,
    execute,
    approval,
    mcp,
    closeMcp() {
      mcp.close();
    },
    close() {
      browserTools.close();
      mcp.close();
    },
  };
}

module.exports = {
  createToolbox,
  requiresApproval,
  CONTEXT_TOOLS,
  CATALOG_TOOLS,
  SKILL_TOOLS,
  OBSIDIAN_TOOLS,
  DOC_TOOLS,
  OCR_TOOLS,
  VAULT_TOOLS,
  EVOLUTION_TOOLS,
  PROPOSAL_TOOLS,
  SCULTA_TOOLS,
  SCULTA_PRINT_TOOLS,
  MCP_TOOLS,
};
