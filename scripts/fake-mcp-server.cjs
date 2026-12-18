/** Faux serveur MCP stdio (JSON-RPC 2.0, une ligne par message) pour les tests. */
const readline = require('node:readline');

const rl = readline.createInterface({ input: process.stdin, terminal: false });
const tools = [
  {
    name: 'echo',
    description: 'Renvoie les arguments reçus en texte.',
    inputSchema: { type: 'object', properties: { message: { type: 'string' } } },
  },
  {
    name: 'fail',
    description: 'Renvoie une erreur d’outil.',
    inputSchema: { type: 'object', properties: {} },
  },
];
let handled = 0;

function send(message) {
  process.stdout.write(`${JSON.stringify(message)}\n`);
}

rl.on('line', (line) => {
  const trimmed = line.trim();
  if (!trimmed) return;
  handled += 1;
  let message;
  try {
    message = JSON.parse(trimmed);
  } catch {
    return;
  }
  if (message.method === 'initialize') {
    send({
      jsonrpc: '2.0',
      id: message.id,
      result: {
        protocolVersion: '2024-11-05',
        capabilities: { tools: {} },
        serverInfo: { name: 'fake-mcp', version: '1.0.0' },
      },
    });
    return;
  }
  if (message.method === 'notifications/initialized') return;
  if (message.method === 'tools/list') {
    send({ jsonrpc: '2.0', id: message.id, result: { tools } });
    return;
  }
  if (message.method === 'tools/call') {
    const name = message.params?.name;
    const args = message.params?.arguments || {};
    if (name === 'echo') {
      send({
        jsonrpc: '2.0',
        id: message.id,
        result: { content: [{ type: 'text', text: `echo:${JSON.stringify(args)}` }], isError: false },
      });
      return;
    }
    if (name === 'fail') {
      send({
        jsonrpc: '2.0',
        id: message.id,
        result: { content: [{ type: 'text', text: 'échec demandé' }], isError: true },
      });
      return;
    }
    send({
      jsonrpc: '2.0',
      id: message.id,
      error: { code: -32601, message: `outil inconnu : ${String(name || '').slice(0, 40)}` },
    });
    return;
  }
  if (message.id !== undefined) {
    send({
      jsonrpc: '2.0',
      id: message.id,
      error: { code: -32601, message: `méthode inconnue : ${String(message.method || '').slice(0, 40)} (${handled})` },
    });
  }
});
