'use strict';

const path = require('node:path');
const { ValidationError } = require('./errors.cjs');
const scultaLibrary = require('./sculta-library.cjs');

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

module.exports = { SCULTA_PRINT_TOOLS, MCP_TOOLS };
