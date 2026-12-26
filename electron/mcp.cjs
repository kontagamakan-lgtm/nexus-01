const { spawn } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const { StringDecoder } = require('node:string_decoder');
const { AppError, ValidationError } = require('./errors.cjs');
const { log } = require('./logger.cjs');
const audit = require('./audit.cjs');
const policy = require('./mcp-policy.cjs');
const media = require('./mcp-media.cjs');

const MAX_SERVERS = 5;
const MAX_OUTPUT = 12000;
const MAX_EXPORT_OUTPUT = 40000;
const MAX_TOOLS = 300;
const MAX_ARG_CHARS = 24000;
const MAX_IMAGES = 8;
const DEFAULT_TIMEOUT_MS = 20000;
const TOOL_TIMEOUT_MS = {
  convert_to_markdown: 60000,
  browser_navigate: 60000,
  browser_navigate_back: 45000,
  browser_snapshot: 45000,
  browser_wait_for: 60000,
  browser_find: 30000,
  browser_take_screenshot: 60000,
  browser_pdf_save: 60000,
  browser_click: 45000,
  browser_hover: 30000,
  browser_drag: 45000,
  browser_drop: 30000,
  browser_select_option: 30000,
  browser_type: 45000,
  browser_press_key: 30000,
  browser_fill_form: 60000,
  browser_handle_dialog: 30000,
  browser_file_upload: 45000,
  browser_console_messages: 30000,
  browser_network_requests: 30000,
  browser_network_request: 30000,
  browser_tabs: 30000,
  browser_resize: 30000,
  browser_close: 30000,
  browser_storage_state: 45000,
  browser_set_storage_state: 45000,
  browser_start_tracing: 45000,
  browser_stop_tracing: 60000,
  browser_start_video: 45000,
  browser_stop_video: 60000,
  snow_shot_screenshot_scrolling: 60000,
  snow_shot_screenshot_scroll_once: 60000,
  snow_shot_screenshot_render: 45000,
  snow_shot_document_render: 45000,
  snow_shot_screenshot_export_recognition: 60000,
  snow_shot_document_export_recognition: 60000,
  snow_shot_recording_start: 60000,
  snow_shot_recording_stop: 60000,
  inspect_media: 60000,
  list_playlist: 60000,
  download_media: 120000,
  freefall_observe: 45000,
  freefall_run_task: 120000,
  freefall_act: 60000,
};
const MAX_RESPONSE_CHARS = 32 * 1024 * 1024;

function parseServers(settings = {}) {
  const raw = settings.mcpServers;
  if (Array.isArray(raw)) return raw;
  if (typeof raw !== 'string' || !raw.trim()) return [];
  try {
    const list = JSON.parse(raw);
    return Array.isArray(list) ? list.slice(0, MAX_SERVERS) : [];
  } catch {
    return [];
  }
}

function listServers(settings = {}) {
  return parseServers(settings).map((server) => ({
    name: String(server.name || ''),
    enabled: server.enabled !== false,
    command: String(server.command || ''),
    args: Array.isArray(server.args) ? server.args.length : 0,
  }));
}

function compactValue(value, depth = 0, seen = new WeakSet()) {
  if (value === null || value === undefined) return value;
  if (typeof value === 'string') return value.length > 2000 ? `${value.slice(0, 2000)}…` : value;
  if (typeof value === 'number' || typeof value === 'boolean') return value;
  if (depth >= 4) return '[tronqué]';
  if (Array.isArray(value)) {
    return value.slice(0, 40).map((item) => compactValue(item, depth + 1, seen));
  }
  if (typeof value === 'object') {
    if (seen.has(value)) return '[cycle]';
    seen.add(value);
    const out = {};
    for (const key of Object.keys(value).slice(0, 50)) {
      out[key] = compactValue(value[key], depth + 1, seen);
    }
    return out;
  }
  return String(value).slice(0, 100);
}

function parseJsonLoose(value) {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  if (!trimmed) return null;
  try {
    return JSON.parse(trimmed);
  } catch {
    // Recherche d'un objet JSON encadré par du texte.
  }
  const start = trimmed.indexOf('{');
  const end = trimmed.lastIndexOf('}');
  if (start >= 0 && end > start) {
    try {
      return JSON.parse(trimmed.slice(start, end + 1));
    } catch {
      return null;
    }
  }
  return null;
}

function resolveInvocation(server, settings = {}) {
  const effective = policy.prepareServer(server, settings);
  const command = String(effective.command || '').trim();
  if (!command || /[\r\n\0]/.test(command)) {
    throw new ValidationError('Commande de serveur MCP invalide.');
  }
  const args = Array.isArray(effective.args) ? effective.args.map((item) => String(item)) : [];
  if (args.some((item) => /[\r\n\0]/.test(item))) {
    throw new ValidationError('Argument de serveur MCP invalide.');
  }
  if (/\.(c|m)?js$/i.test(command)) {
    let scriptPath = path.resolve(command);
    if (!fs.existsSync(scriptPath) && !path.isAbsolute(command)) {
      const fromApp = path.resolve(__dirname, '..', command);
      if (fs.existsSync(fromApp)) scriptPath = fromApp;
    }
    return { command: process.execPath, argv: [scriptPath, ...args], nodeScript: true };
  }
  if (process.platform === 'win32' && /\.(cmd|bat)$/i.test(command)) {
    throw new ValidationError(
      'Serveur MCP : utilisez un exécutable .exe ou node avec un script, pas un fichier .cmd ou .bat.',
    );
  }
  return { command, argv: args };
}

function sessionFingerprint(server, settings = {}) {
  return JSON.stringify({
    command: String(server.command || '').trim(),
    args: Array.isArray(server.args) ? server.args.map((item) => String(item)) : [],
    allowedTools: Array.isArray(server.allowedTools) ? server.allowedTools : null,
    enabled: server.enabled !== false,
    allowActions: server.allowActions === true,
    allowedRoot: String(settings?.allowedRoot || ''),
  });
}

function sessionKey(server, settings = {}) {
  return `${String(server.name || '').trim().toLowerCase()}::${sessionFingerprint(server, settings)}`;
}

function createMcp(options = {}) {
  const env = { ...(options.env || process.env) };
  const defaultTimeoutMs = Math.max(50, Math.min(120000, Number(options.timeoutMs) || DEFAULT_TIMEOUT_MS));
  const sessions = new Map();
  const starting = new Map();
  const liveSessions = new Set();

  function activeServer(settings, name) {
    const cleanName = String(name || '').trim().toLowerCase();
    if (!cleanName) throw new ValidationError('Indiquez le nom du serveur MCP.');
    const server = parseServers(settings).find(
      (row) => String(row?.name || '').trim().toLowerCase() === cleanName && row.enabled !== false,
    );
    if (!server) {
      throw new ValidationError(`Serveur MCP inconnu ou désactivé : ${cleanName.slice(0, 40)}.`);
    }
    return server;
  }

  function closeSession(session) {
    if (!session || session.closed) return;
    session.closed = true;
    if (sessions.get(session.key) === session) sessions.delete(session.key);
    liveSessions.delete(session);
    const error = new AppError('MCP', 'Session MCP fermée.');
    for (const waiter of session.pending.values()) {
      clearTimeout(waiter.timer);
      waiter.reject(error);
    }
    session.pending.clear();
    session.artifacts.clear();
    try {
      session.proc?.kill();
    } catch {
      // Processus déjà arrêté.
    }
  }

  function failSession(session, error) {
    if (!session || session.closed) return;
    session.closed = true;
    if (sessions.get(session.key) === session) sessions.delete(session.key);
    liveSessions.delete(session);
    for (const waiter of session.pending.values()) {
      clearTimeout(waiter.timer);
      waiter.reject(error);
    }
    session.pending.clear();
    session.artifacts.clear();
    try {
      session.proc?.kill();
    } catch {
      // Processus déjà arrêté.
    }
  }

  function send(session, message) {
    if (session.closed) throw new AppError('MCP', 'Session MCP fermée.');
    try {
      session.proc.stdin.write(`${JSON.stringify(message)}\n`);
    } catch {
      const error = new AppError('MCP', 'Écriture vers le serveur MCP impossible.');
      failSession(session, error);
      throw error;
    }
  }

  function request(session, method, params, timeoutMs = defaultTimeoutMs) {
    const timeout = Math.max(50, Math.min(120000, Number(timeoutMs) || defaultTimeoutMs));
    return new Promise((resolve, reject) => {
      if (session.closed) {
        reject(new AppError('MCP', 'Session MCP fermée.'));
        return;
      }
      const id = session.nextId++;
      const timer = setTimeout(() => {
        if (!session.pending.has(id)) return;
        session.pending.delete(id);
        const error = new AppError('MCP_TIMEOUT', 'Le serveur MCP a dépassé le délai autorisé.');
        failSession(session, error);
        reject(error);
      }, timeout);
      session.pending.set(id, { resolve, reject, timer, method });
      try {
        send(session, { jsonrpc: '2.0', id, method, params });
      } catch (err) {
        if (session.pending.has(id)) {
          session.pending.delete(id);
          clearTimeout(timer);
          reject(err instanceof AppError ? err : new AppError('MCP', String(err?.message || err).slice(0, 300)));
        }
      }
    });
  }

  async function startSession(server, key, settings) {
    const invocation = resolveInvocation(server, settings);
    let proc;
    try {
      proc = spawn(invocation.command, invocation.argv, {
        env: invocation.nodeScript ? { ...env, ELECTRON_RUN_AS_NODE: '1' } : { ...env },
        shell: false,
        windowsHide: true,
        stdio: ['pipe', 'pipe', 'pipe'],
      });
    } catch (err) {
      throw new AppError('MCP', `Démarrage du serveur MCP impossible : ${String(err?.message || err).slice(0, 200)}`);
    }
    const session = {
      key,
      server,
      proc,
      pending: new Map(),
      artifacts: new Map(),
      closed: false,
      nextId: 1,
      buffer: '',
      stderr: '',
      decoder: new StringDecoder('utf8'),
    };
    liveSessions.add(session);
    proc.on('error', (err) => {
      const missing = err?.code === 'ENOENT';
      failSession(
        session,
        new AppError(
          'MCP_UNAVAILABLE',
          missing
            ? 'La commande du serveur MCP est introuvable.'
            : `Serveur MCP indisponible : ${String(err?.message || err).slice(0, 200)}`,
        ),
      );
    });
    proc.stderr?.on('data', (chunk) => {
      if (session.stderr.length < 4000) session.stderr += String(chunk);
    });
    proc.stdin?.on('error', () => {
      // Le serveur peut se terminer avant la fin de l'écriture.
    });
    proc.on('close', (code) => {
      if (session.closed) return;
      const detail = session.stderr.trim().split(/\r?\n/).slice(-2).join(' ').slice(0, 300);
      failSession(
        session,
        new AppError(
          'MCP',
          `Le serveur MCP s’est arrêté (code ${typeof code === 'number' ? code : 'inconnu'})${detail ? ` : ${detail}` : '.'}`,
        ),
      );
    });
    proc.stdout?.on('data', (chunk) => {
      session.buffer += session.decoder.write(chunk);
      if (session.buffer.length > MAX_RESPONSE_CHARS) {
        failSession(session, new AppError('MCP', 'Réponse du serveur MCP trop volumineuse.'));
        return;
      }
      let index;
      while ((index = session.buffer.indexOf('\n')) >= 0) {
        const line = session.buffer.slice(0, index).trim();
        session.buffer = session.buffer.slice(index + 1);
        if (!line) continue;
        let message;
        try {
          message = JSON.parse(line);
        } catch {
          continue;
        }
        if (!message || typeof message !== 'object' || message.id === undefined) continue;
        const waiter = session.pending.get(message.id);
        if (!waiter) continue;
        session.pending.delete(message.id);
        clearTimeout(waiter.timer);
        if (message.error) {
          waiter.reject(
            new AppError(
              'MCP',
              `Erreur MCP (${String(message.error.code ?? '').slice(0, 20)}) : ${String(message.error.message || 'inconnue').slice(0, 300)}`,
            ),
          );
        } else {
          waiter.resolve(message.result);
        }
      }
    });
    try {
      await request(
        session,
        'initialize',
        {
          protocolVersion: '2024-11-05',
          capabilities: {},
          clientInfo: { name: 'NEXUS-01', version: '1.2.0' },
        },
        Math.max(1000, defaultTimeoutMs),
      );
      if (session.closed) throw new AppError('MCP', 'Le serveur MCP s’est arrêté pendant l’initialisation.');
      send(session, { jsonrpc: '2.0', method: 'notifications/initialized' });
      return session;
    } catch (err) {
      failSession(session, err instanceof AppError ? err : new AppError('MCP', String(err?.message || err).slice(0, 300)));
      throw err instanceof AppError ? err : new AppError('MCP', String(err?.message || err).slice(0, 300));
    }
  }

  async function ensureSession(server, settings) {
    const key = sessionKey(server, settings);
    const existing = sessions.get(key);
    if (existing && !existing.closed) return existing;
    if (starting.has(key)) return starting.get(key);
    const promise = startSession(server, key, settings)
      .then((session) => {
        starting.delete(key);
        if (session.closed) throw new AppError('MCP', 'Session MCP fermée.');
        sessions.set(key, session);
        return session;
      })
      .catch((err) => {
        starting.delete(key);
        throw err;
      });
    starting.set(key, promise);
    return promise;
  }

  function prune(settings) {
    const active = new Set(
      parseServers(settings)
        .filter((server) => server && server.enabled !== false)
        .map((server) => sessionKey(server, settings)),
    );
    for (const [key, session] of [...sessions.entries()]) {
      if (!active.has(key)) closeSession(session);
    }
  }

  function mediaPrefix(server) {
    if (policy.isPlaywrightServer(server)) return 'playwright';
    if (policy.isSnowShotServer(server)) return 'snow-shot';
    return 'mcp-media';
  }

  function processResponse(session, response, options) {
    const { toolName, args, settings, server } = options;
    const contentItems = Array.isArray(response?.content) ? response.content : [];
    const imagePrefix = mediaPrefix(server);
    const artifactPrefix = imagePrefix === 'mcp-media' ? 'mcp-artifact' : `${imagePrefix}-artifact`;
    if (toolName === 'snow_shot_artifact_read') {
      let candidate = response?.structuredContent;
      if (!candidate || typeof candidate !== 'object') {
        for (const item of contentItems) {
          if (item?.type !== 'text' || typeof item.text !== 'string') continue;
          const parsed = parseJsonLoose(item.text);
          if (!parsed || typeof parsed !== 'object') continue;
          candidate = parsed.result && typeof parsed.result === 'object' ? parsed.result : parsed;
          if (candidate.data || candidate.chunk || candidate.base64 || candidate.content) break;
        }
      }
      if (candidate && typeof candidate === 'object') {
        const payload = candidate.result && typeof candidate.result === 'object' ? candidate.result : candidate;
        const summary = media.processArtifactChunk(session, {
          args,
          payload,
          allowedRoot: settings?.allowedRoot,
          prefix: artifactPrefix,
        });
        if (summary) {
          return {
            text: JSON.stringify(summary),
            images: [],
            artifact: summary,
            artifactHandled: true,
          };
        }
      }
    }
    const parts = [];
    const images = [];
    let hasJsonText = false;
    for (const item of contentItems.slice(0, 40)) {
      if (!item || typeof item !== 'object') continue;
      if (item.type === 'text' && typeof item.text === 'string') {
        parts.push(item.text);
        if (parseJsonLoose(item.text) !== null) hasJsonText = true;
      } else if (item.type === 'image' && typeof item.data === 'string') {
        if (images.length >= MAX_IMAGES) {
          throw new ValidationError('Trop d’images MCP dans une réponse (8 maximum).');
        }
        const saved = media.saveImage(
          { data: item.data, mimeType: item.mimeType || item.mime_type },
          { allowedRoot: settings?.allowedRoot, prefix: imagePrefix },
        );
        images.push(saved);
      } else if (item.type === 'resource' && item.resource && typeof item.resource === 'object') {
        const resource = item.resource;
        const mime = String(resource.mimeType || resource.mime_type || '');
        if (typeof resource.blob === 'string' && mime.toLowerCase().startsWith('image/')) {
          if (images.length >= MAX_IMAGES) {
            throw new ValidationError('Trop d’images MCP dans une réponse (8 maximum).');
          }
          const saved = media.saveImage(
            { data: resource.blob, mimeType: mime },
            { allowedRoot: settings?.allowedRoot, prefix: imagePrefix },
          );
          images.push(saved);
        } else if (typeof resource.text === 'string') {
          parts.push(resource.text);
        } else {
          parts.push(`[ressource ${String(resource.uri || '').slice(0, 120)}]`);
        }
      } else if (item.type === 'resource_link' && item.resource) {
        parts.push(`[ressource ${String(item.resource.uri || item.resource.name || '').slice(0, 120)}]`);
      } else if (item.type) {
        parts.push(`[${String(item.type).slice(0, 30)}]`);
      }
    }
    const structured = response?.structuredContent;
    const duplicateMarkdown = toolName === 'convert_to_markdown'
      && structured && typeof structured === 'object'
      && typeof structured.result === 'string'
      && parts.some((part) => part.trim() === structured.result.trim());
    if (structured !== undefined && !hasJsonText && !duplicateMarkdown) {
      try {
        parts.push(JSON.stringify(compactValue(structured)));
      } catch {
        // Contenu structuré illisible : on garde le texte.
      }
    }
    let text = parts.join('\n').trim();
    if (images.length) {
      const lines = images.map(
        (image) => `Image enregistrée : ${image.path} (${image.bytes} octets, sha256 ${image.sha256})`,
      );
      const rest = text.slice(0, Math.max(0, MAX_OUTPUT - lines.join('\n').length - 1));
      text = `${lines.join('\n')}${rest ? `\n${rest}` : ''}`;
    }
    void server;
    const limit = /_export_recognition$/.test(toolName) ? MAX_EXPORT_OUTPUT : MAX_OUTPUT;
    return { text: text.slice(0, limit), images, artifact: null, artifactHandled: false };
  }

  async function listTools(settings = {}, serverName = '') {
    prune(settings);
    if (!serverName) return { servers: listServers(settings) };
    const server = activeServer(settings, serverName);
    const session = await ensureSession(server, settings);
    const result = await request(session, 'tools/list', {});
    const all = Array.isArray(result?.tools) ? result.tools : [];
    const filtered = all.filter((tool) => policy.isToolAllowed(server, tool?.name)).slice(0, MAX_TOOLS);
    return {
      server: server.name,
      tools: filtered.map((tool) => ({
        name: String(tool?.name || '').slice(0, 80),
        description: String(tool?.description || '').slice(0, 400),
        inputSchema: compactValue(tool?.inputSchema || {}),
      })),
    };
  }

  async function callToolInner(settings = {}, payload = {}) {
    prune(settings);
    const server = activeServer(settings, payload.server);
    const toolName = String(payload.tool || '').trim();
    if (!/^[A-Za-z0-9_.-]{1,80}$/.test(toolName)) {
      throw new ValidationError('Nom d’outil MCP invalide.');
    }
    if (!policy.isToolAllowed(server, toolName)) {
      if (policy.isHexServer(server)) {
        throw new ValidationError(
          `Outil Hex refusé : la liste blanche lecture seule autorise seulement ${policy.HEX_ALLOWED_TOOLS.join(', ')}.`,
        );
      }
      if (policy.isMarkItDownServer(server)) {
        throw new ValidationError(
          `Outil MarkItDown refusé : la liste blanche autorise seulement ${policy.MARKITDOWN_ALLOWED_TOOLS.join(', ')}.`,
        );
      }
      if (policy.isYtDlpServer(server)) {
        throw new ValidationError(
          `Outil yt-dlp refusé : la liste blanche autorise seulement ${policy.YTDLP_MCP_ALLOWED_TOOLS.join(', ')}.`,
        );
      }
      if (policy.isFreefallServer(server)) {
        const allowed = policy.isFreefallToolAllowed(server, toolName)
          ? 'outil hors liste blanche Freefall'
          : `la liste blanche Freefall autorise ${policy.FREEFALL_SAFE_TOOLS.join(', ')}${server.allowActions === true ? ` et ${policy.FREEFALL_ACTION_TOOLS.join(', ')}` : ' (actions désactivées : allowActions absent)'}`;
        throw new ValidationError(`Outil Freefall refusé : ${allowed}.`);
      }
      if (policy.isPlaywrightServer(server)) {
        const reason = policy.playwrightBlockedReason(server, toolName);
        if (reason) throw new ValidationError(reason);
        throw new ValidationError(`Outil Playwright refusé par la liste blanche : ${toolName.slice(0, 80)}.`);
      }
      const snow = policy.isSnowShotServer(server);
      if (snow && policy.isSnowShotBlocked(toolName)) {
        throw new ValidationError(`Outil sensible Snow Shot bloqué : ${toolName.slice(0, 80)}.`);
      }
      throw new ValidationError(`Outil MCP refusé par la liste blanche : ${toolName.slice(0, 80)}.`);
    }
    const args = payload.arguments === undefined ? {} : payload.arguments;
    if (!args || typeof args !== 'object' || Array.isArray(args)) {
      throw new ValidationError('Les arguments de l’outil MCP doivent être un objet.');
    }
    let encoded;
    try {
      encoded = JSON.stringify(args);
    } catch {
      throw new ValidationError('Arguments MCP non sérialisables.');
    }
    if (encoded.length > MAX_ARG_CHARS) {
      throw new ValidationError(`Arguments MCP trop volumineux (${MAX_ARG_CHARS} caractères maximum).`);
    }
    const prepared = policy.prepareArgs(server, args, settings, toolName);
    const session = await ensureSession(server, settings);
    const response = await request(
      session,
      'tools/call',
      { name: toolName, arguments: prepared },
      TOOL_TIMEOUT_MS[toolName],
    );
    const processed = processResponse(session, response, { toolName, args: prepared, settings, server });
    const result = {
      ok: !response?.isError,
      server: server.name,
      tool: toolName,
      isError: Boolean(response?.isError),
      text: processed.text,
      images: processed.images,
      ...(processed.artifact ? { artifact: processed.artifact } : {}),
    };
    log.info('Appel MCP terminé', { server: server.name, tool: toolName, ok: result.ok, images: processed.images.length });
    return result;
  }

  async function callTool(settings = {}, payload = {}) {
    let isYtdlp = false;
    let isFreefall = false;
    let serverName = '';
    try {
      const wanted = String(payload?.server || '').trim().toLowerCase();
      serverName = wanted;
      isYtdlp = parseServers(settings).some((row) => String(row?.name || '').trim().toLowerCase() === wanted && policy.isYtDlpServer(row));
      isFreefall = parseServers(settings).some((row) => String(row?.name || '').trim().toLowerCase() === wanted && policy.isFreefallServer(row));
    } catch {
      isYtdlp = false;
      isFreefall = false;
    }
    const action = String(payload?.tool || '').slice(0, 40);
    try {
      const result = await callToolInner(settings, payload);
      if (isYtdlp && options.dataDir) {
        audit.logEvent(options.dataDir, 'ytdlp_mcp_call', { tool: 'ytdlp', action, ok: result?.ok !== false });
      }
      if (isFreefall && options.dataDir) {
        audit.logEvent(options.dataDir, 'freefall_mcp_call', { server: serverName, tool: action, ok: result?.ok !== false });
      }
      return result;
    } catch (err) {
      if (isYtdlp && options.dataDir) {
        audit.logEvent(options.dataDir, 'ytdlp_mcp_call', {
          tool: 'ytdlp',
          action,
          ok: false,
          error: String(err?.message || 'erreur yt-dlp MCP').slice(0, 240),
        });
      }
      if (isFreefall && options.dataDir) {
        audit.logEvent(options.dataDir, 'freefall_mcp_call', {
          server: serverName,
          tool: action,
          ok: false,
          error: String(err?.message || 'erreur Freefall MCP').slice(0, 240),
        });
      }
      throw err;
    }
  }

  function close() {
    for (const session of [...liveSessions]) closeSession(session);
  }

  return { parseServers, listServers, listTools, callTool, close };
}

module.exports = { createMcp, parseServers, listServers, parseJsonLoose, resolveInvocation, TOOL_TIMEOUT_MS };
