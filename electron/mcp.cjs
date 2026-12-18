const { spawn } = require('node:child_process');
const path = require('node:path');
const { AppError, ValidationError } = require('./errors.cjs');
const { log } = require('./logger.cjs');

const MAX_SERVERS = 5;
const MAX_OUTPUT = 12000;
const DEFAULT_TIMEOUT_MS = 20000;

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

function contentText(result) {
  if (!result || typeof result !== 'object') return '';
  const parts = [];
  if (Array.isArray(result.content)) {
    for (const item of result.content.slice(0, 20)) {
      if (!item || typeof item !== 'object') continue;
      if (typeof item.text === 'string') parts.push(item.text);
      else if (item.type) parts.push(`[${String(item.type).slice(0, 30)}]`);
    }
  } else if (typeof result.content === 'string') {
    parts.push(result.content);
  }
  if (result.structuredContent !== undefined) {
    try {
      parts.push(JSON.stringify(compactValue(result.structuredContent)));
    } catch {
      // Contenu structuré illisible : on garde le texte.
    }
  }
  return parts.join('\n').trim().slice(0, MAX_OUTPUT);
}

function resolveInvocation(server) {
  const command = String(server.command || '').trim();
  if (!command || /[\r\n\0]/.test(command)) {
    throw new ValidationError('Commande de serveur MCP invalide.');
  }
  const args = Array.isArray(server.args) ? server.args.map((item) => String(item)) : [];
  if (args.some((item) => /[\r\n\0]/.test(item))) {
    throw new ValidationError('Argument de serveur MCP invalide.');
  }
  if (/\.(c|m)?js$/i.test(command)) {
    return { command: process.execPath, argv: [path.resolve(command), ...args], nodeScript: true };
  }
  if (process.platform === 'win32' && /\.(cmd|bat)$/i.test(command)) {
    throw new ValidationError(
      'Serveur MCP : utilisez un exécutable .exe ou node avec un script, pas un fichier .cmd ou .bat.',
    );
  }
  return { command, argv: args };
}

function createMcp(options = {}) {
  const env = { ...(options.env || process.env) };

  function activeServer(settings, name) {
    const cleanName = String(name || '').trim().toLowerCase();
    if (!cleanName) throw new ValidationError('Indiquez le nom du serveur MCP.');
    const server = parseServers(settings).find((row) => row.name === cleanName && row.enabled !== false);
    if (!server) {
      throw new ValidationError(`Serveur MCP inconnu ou désactivé : ${cleanName.slice(0, 40)}.`);
    }
    return server;
  }

  function runSession(server, action, timeoutMs = DEFAULT_TIMEOUT_MS) {
    const timeout = Math.max(1000, Math.min(60000, Number(timeoutMs) || DEFAULT_TIMEOUT_MS));
    let invocation;
    try {
      invocation = resolveInvocation(server);
    } catch (err) {
      return Promise.reject(err);
    }
    return new Promise((resolve, reject) => {
      let proc;
      let settled = false;
      let stderr = '';
      let buffer = '';
      let nextId = 1;
      const pending = new Map();
      const timer = setTimeout(() => finish(new AppError('MCP_TIMEOUT', 'Le serveur MCP a dépassé le délai autorisé.')), timeout);
      const finish = (error, value) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        try {
          proc?.kill();
        } catch {
          // Processus déjà arrêté.
        }
        if (error) reject(error);
        else resolve(value);
      };
      const send = (message) => {
        try {
          proc.stdin.write(`${JSON.stringify(message)}\n`);
        } catch {
          finish(new AppError('MCP', 'Écriture vers le serveur MCP impossible.'));
        }
      };
      const rpc = (method, params) => {
        const id = nextId++;
        return new Promise((res, rej) => {
          pending.set(id, { res, rej, method });
          send({ jsonrpc: '2.0', id, method, params });
        });
      };
      try {
        proc = spawn(invocation.command, invocation.argv, {
          env: invocation.nodeScript ? { ...env, ELECTRON_RUN_AS_NODE: '1' } : { ...env },
          shell: false,
          windowsHide: true,
          stdio: ['pipe', 'pipe', 'pipe'],
        });
      } catch (err) {
        finish(new AppError('MCP', `Démarrage du serveur MCP impossible : ${String(err?.message || err).slice(0, 200)}`));
        return;
      }
      proc.on('error', (err) => {
        const missing = err?.code === 'ENOENT';
        finish(
          new AppError(
            'MCP_UNAVAILABLE',
            missing
              ? 'La commande du serveur MCP est introuvable.'
              : `Serveur MCP indisponible : ${String(err?.message || err).slice(0, 200)}`,
          ),
        );
      });
      proc.stderr.on('data', (chunk) => {
        if (stderr.length < 4000) stderr += chunk.toString('utf8');
      });
      proc.stdin.on('error', () => {
        // Le serveur peut se terminer avant la fin de l'écriture.
      });
      proc.on('close', (code) => {
        if (settled) return;
        const detail = stderr.trim().split(/\r?\n/).slice(-2).join(' ').slice(0, 300);
        finish(
          new AppError(
            'MCP',
            `Le serveur MCP s’est arrêté (code ${typeof code === 'number' ? code : 'inconnu'})${detail ? ` : ${detail}` : '.'}`,
          ),
        );
      });
      proc.stdout.on('data', (chunk) => {
        buffer += chunk.toString('utf8');
        if (buffer.length > 500000) {
          finish(new AppError('MCP', 'Réponse du serveur MCP trop volumineuse.'));
          return;
        }
        let index;
        while ((index = buffer.indexOf('\n')) >= 0) {
          const line = buffer.slice(0, index).trim();
          buffer = buffer.slice(index + 1);
          if (!line) continue;
          let message;
          try {
            message = JSON.parse(line);
          } catch {
            continue;
          }
          if (message && typeof message === 'object' && message.id !== undefined && pending.has(message.id)) {
            const waiter = pending.get(message.id);
            pending.delete(message.id);
            if (message.error) {
              waiter.rej(
                new AppError(
                  'MCP',
                  `Erreur MCP (${String(message.error.code ?? '').slice(0, 20)}) : ${String(message.error.message || 'inconnue').slice(0, 300)}`,
                ),
              );
            } else {
              waiter.res(message.result);
            }
          }
        }
      });
      (async () => {
        try {
          const init = await rpc('initialize', {
            protocolVersion: '2024-11-05',
            capabilities: {},
            clientInfo: { name: 'NEXUS-01', version: '1.1.0' },
          });
          send({ jsonrpc: '2.0', method: 'notifications/initialized' });
          const payload = await action(rpc, init);
          finish(null, payload);
        } catch (err) {
          finish(err instanceof AppError ? err : new AppError('MCP', String(err?.message || err).slice(0, 300)));
        }
      })();
    });
  }

  async function listTools(settings = {}, serverName = '') {
    if (!serverName) return { servers: listServers(settings) };
    const server = activeServer(settings, serverName);
    return runSession(server, async (rpc) => {
      const result = await rpc('tools/list', {});
      const tools = Array.isArray(result?.tools) ? result.tools.slice(0, 50) : [];
      return {
        server: server.name,
        tools: tools.map((tool) => ({
          name: String(tool?.name || '').slice(0, 80),
          description: String(tool?.description || '').slice(0, 400),
          inputSchema: compactValue(tool?.inputSchema || {}),
        })),
      };
    });
  }

  async function callTool(settings = {}, payload = {}) {
    const server = activeServer(settings, payload.server);
    const toolName = String(payload.tool || '').trim();
    if (!/^[A-Za-z0-9_.-]{1,80}$/.test(toolName)) {
      throw new ValidationError('Nom d’outil MCP invalide.');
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
    if (encoded.length > 8000) throw new ValidationError('Arguments MCP trop volumineux (8000 caractères maximum).');
    const result = await runSession(server, async (rpc) => {
      const response = await rpc('tools/call', { name: toolName, arguments: args });
      return {
        ok: !response?.isError,
        server: server.name,
        tool: toolName,
        isError: Boolean(response?.isError),
        text: contentText(response),
      };
    });
    log.info('Appel MCP terminé', { server: server.name, tool: toolName, ok: result.ok });
    return result;
  }

  return { parseServers, listServers, listTools, callTool, close() {} };
}

module.exports = { createMcp, parseServers, listServers };
