/**
 * Serveur MCP local strict pour yt-dlp (JSON-RPC 2.0 sur stdio).
 * Trois outils seulement : inspect_media, list_playlist, download_media.
 * Le dossier racine est imposé par mcp-policy.cjs via --root <dossier autorisé>.
 * download_media exige confirm: true et un téléchargement lourd à la fois.
 * Aucun binaire n’est embarqué ; l’adaptateur unique electron/ytdlp.cjs agit.
 */
'use strict';

const fs = require('node:fs');
const path = require('node:path');
const readline = require('node:readline');
const { ValidationError } = require('./errors.cjs');
const ytdlp = require('./ytdlp.cjs');

const SERVER_NAME = 'nexus-ytdlp-mcp';
const SERVER_VERSION = '1.0.0';
const PROTOCOL_VERSION = '2024-11-05';
const ALLOWED_TOOLS = Object.freeze(['inspect_media', 'list_playlist', 'download_media']);

const TOOL_DEFINITIONS = Object.freeze([
  Object.freeze({
    name: 'inspect_media',
    description: 'Inspecte un média public (titre, auteur, durée, formats, sous-titres, taille estimée) sans rien télécharger ni écrire.',
    inputSchema: {
      type: 'object',
      additionalProperties: false,
      required: ['url'],
      properties: { url: { type: 'string', maxLength: 2000 } },
    },
  }),
  Object.freeze({
    name: 'list_playlist',
    description: 'Affiche au plus 50 éléments d’une playlist publique, sans téléchargement complet.',
    inputSchema: {
      type: 'object',
      additionalProperties: false,
      required: ['url'],
      properties: { url: { type: 'string', maxLength: 2000 } },
    },
  }),
  Object.freeze({
    name: 'download_media',
    description: 'Télécharge une vidéo ou un audio dans <dossier autorisé>/Medias, avec qualité fixe, plafonds et confirmation obligatoire (confirm: true).',
    inputSchema: {
      type: 'object',
      additionalProperties: false,
      required: ['url', 'kind', 'confirm'],
      properties: {
        url: { type: 'string', maxLength: 2000 },
        kind: { type: 'string', enum: ['video', 'audio'] },
        quality: { type: 'string', enum: ytdlp.QUALITIES.map((item) => item.id) },
        audioFormat: { type: 'string', enum: [...ytdlp.AUDIO_FORMATS] },
        items: {
          type: 'array',
          maxItems: ytdlp.MAX_PLAYLIST_SELECT,
          items: { type: 'integer', minimum: 1, maximum: 10000 },
        },
        confirm: { type: 'boolean', const: true },
      },
    },
  }),
]);

function parseRootArg(argv) {
  const args = Array.isArray(argv) ? argv : [];
  if (args.length !== 2 || args[0] !== '--root') {
    throw new ValidationError('Serveur yt-dlp MCP : usage strict --root <dossier autorisé>.');
  }
  const raw = String(args[1] || '').trim();
  if (!raw || /[\r\n\0]/.test(raw) || !path.isAbsolute(raw)) {
    throw new ValidationError('Serveur yt-dlp MCP : dossier racine invalide.');
  }
  const root = path.resolve(raw);
  let stat;
  try {
    stat = fs.statSync(root);
  } catch {
    throw new ValidationError('Serveur yt-dlp MCP : dossier racine introuvable.');
  }
  if (!stat.isDirectory()) throw new ValidationError('Serveur yt-dlp MCP : la racine n’est pas un dossier.');
  return root;
}

function cleanArgs(toolName, raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    throw new ValidationError('Arguments MCP yt-dlp invalides : objet attendu.');
  }
  const keys = Object.keys(raw);
  if (toolName === 'inspect_media' || toolName === 'list_playlist') {
    if (keys.some((key) => key !== 'url')) throw new ValidationError('Argument MCP yt-dlp non autorisé.');
    return { url: ytdlp.validateMediaUrl(raw.url) };
  }
  if (toolName !== 'download_media') throw new ValidationError('Outil MCP yt-dlp inconnu.');
  const allowed = new Set(['url', 'kind', 'quality', 'audioFormat', 'items', 'confirm']);
  if (keys.some((key) => !allowed.has(key))) throw new ValidationError('Argument MCP yt-dlp non autorisé.');
  if (raw.confirm !== true) {
    throw new ValidationError('Confirmation humaine requise : download_media exige confirm: true.');
  }
  if (raw.kind !== 'video' && raw.kind !== 'audio') {
    throw new ValidationError('Type de média refusé : choisissez video ou audio.');
  }
  return {
    url: ytdlp.validateMediaUrl(raw.url),
    kind: raw.kind,
    quality: ytdlp.normalizeQuality(raw.quality).id,
    audioFormat: ytdlp.normalizeAudioFormat(raw.audioFormat),
    ...(raw.items === undefined ? {} : { items: ytdlp.normalizePlaylistItems(raw.items) }),
    confirm: true,
  };
}

function createYtdlpMcpServer(options = {}) {
  const root = parseRootArg(options.argv || process.argv.slice(2));
  const adapter = options.adapter || ytdlp.createYtdlp({ env: options.env, platform: options.platform });

  async function callTool(toolName, rawArgs) {
    if (!ALLOWED_TOOLS.includes(toolName)) {
      throw new ValidationError('Outil MCP yt-dlp refusé par la liste blanche.');
    }
    const args = cleanArgs(toolName, rawArgs);
    if (toolName === 'inspect_media') return adapter.inspect(args.url);
    if (toolName === 'list_playlist') return adapter.previewPlaylist(args.url);
    const downloadArgs = Object.fromEntries(Object.entries(args).filter(([key]) => key !== 'confirm'));
    return adapter.download(downloadArgs, { root });
  }

  async function handleMessage(message) {
    if (!message || typeof message !== 'object' || Array.isArray(message)) return null;
    if (message.jsonrpc !== '2.0' || typeof message.method !== 'string') return null;
    if (message.id === undefined) return null;
    const id = message.id;
    const method = message.method;
    const params = message.params && typeof message.params === 'object' ? message.params : {};
    try {
      if (method === 'initialize') {
        return {
          jsonrpc: '2.0',
          id,
          result: {
            protocolVersion: typeof params.protocolVersion === 'string' ? params.protocolVersion.slice(0, 40) : PROTOCOL_VERSION,
            capabilities: { tools: {} },
            serverInfo: { name: SERVER_NAME, version: SERVER_VERSION },
          },
        };
      }
      if (method === 'ping') return { jsonrpc: '2.0', id, result: {} };
      if (method === 'tools/list') {
        return { jsonrpc: '2.0', id, result: { tools: TOOL_DEFINITIONS.map((tool) => ({ ...tool })) } };
      }
      if (method === 'tools/call') {
        const name = String(params.name || '').trim();
        try {
          const result = await callTool(name, params.arguments || {});
          return {
            jsonrpc: '2.0',
            id,
            result: { content: [{ type: 'text', text: JSON.stringify(result) }], isError: false },
          };
        } catch (err) {
          const messageText = ytdlp.cleanLine(err?.message || 'Erreur yt-dlp MCP', 300);
          return {
            jsonrpc: '2.0',
            id,
            result: { content: [{ type: 'text', text: JSON.stringify({ ok: false, error: messageText }) }], isError: true },
          };
        }
      }
      return { jsonrpc: '2.0', id, error: { code: -32601, message: 'Méthode MCP inconnue.' } };
    } catch (err) {
      return {
        jsonrpc: '2.0',
        id,
        error: { code: -32603, message: ytdlp.cleanLine(err?.message || 'Erreur interne', 200) },
      };
    }
  }

  async function handleLine(line) {
    const trimmed = String(line || '').trim();
    if (!trimmed) return null;
    let message;
    try {
      message = JSON.parse(trimmed);
    } catch {
      return { jsonrpc: '2.0', id: null, error: { code: -32700, message: 'JSON invalide.' } };
    }
    return handleMessage(message);
  }

  async function runStdio() {
    const rl = readline.createInterface({ input: process.stdin, crlfDelay: Infinity });
    rl.on('line', (line) => {
      void handleLine(line).then((response) => {
        if (response) process.stdout.write(`${JSON.stringify(response)}\n`);
      }).catch(() => {
        // Erreur déjà convertie en réponse JSON-RPC ; aucune trace brute.
      });
    });
  }

  return { root, handleMessage, handleLine, runStdio, callTool };
}

if (require.main === module) {
  try {
    const server = createYtdlpMcpServer();
    void server.runStdio();
  } catch (err) {
    process.stderr.write(`${ytdlp.cleanLine(err?.message || 'Serveur yt-dlp MCP indisponible.', 200)}\n`);
    process.exit(1);
  }
}

module.exports = {
  ALLOWED_TOOLS,
  SERVER_NAME,
  TOOL_DEFINITIONS,
  cleanArgs,
  createYtdlpMcpServer,
  parseRootArg,
};
