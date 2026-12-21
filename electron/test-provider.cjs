const http = require('node:http');

function startLocalTestProvider() {
  const sockets = new Set();
  return new Promise((resolve) => {
    const srv = http.createServer((req, res) => {
      let raw = '';
      req.setEncoding('utf8');
      req.on('data', (chunk) => {
        raw += chunk;
      });
      req.on('end', () => {
        if (req.method === 'GET' && /\/models$/.test(String(req.url || ''))) {
          res.writeHead(200, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ data: [{ id: 'alpha' }, { id: 'beta' }, { id: 'gamma' }] }));
          return;
        }
        let body = {};
        try {
          body = JSON.parse(raw || '{}');
        } catch {
          body = {};
        }
        const messages = Array.isArray(body.messages) ? body.messages : [];
        const system = String(messages[0]?.content ?? '');
        const user = String(messages[messages.length - 1]?.content ?? '');
        let text;
        if (system.includes('évaluateur impartial')) {
          const count = Math.max(1, (user.match(/^### Réponse/gm) || []).length);
          text = JSON.stringify({
            scores: Array.from({ length: count }, (_, index) => ({
              index: index + 1,
              score: 80 - index * 5,
            })),
          });
        } else {
          text = `Réponse de ${body.model || 'modele'} : voici une synthèse claire et vérifiable.`;
        }
        if (body.stream === true) {
          res.writeHead(200, {
            'Content-Type': 'text/event-stream',
            'Cache-Control': 'no-cache',
            Connection: 'keep-alive',
          });
          for (const chunk of text.split(/(\s+)/).filter(Boolean)) {
            res.write(`data: ${JSON.stringify({ choices: [{ delta: { content: chunk } }] })}\n\n`);
          }
          res.write('data: [DONE]\n\n');
          res.end();
          return;
        }
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(
          JSON.stringify({
            choices: [{ message: { content: text } }],
            usage: { total_tokens: 12 },
          }),
        );
      });
    });
    srv.on('connection', (socket) => {
      sockets.add(socket);
      socket.on('close', () => sockets.delete(socket));
    });
    srv.listen(0, '127.0.0.1', () => {
      resolve({
        baseUrl: `http://127.0.0.1:${srv.address().port}/v1`,
        close() {
          for (const socket of sockets) {
            try {
              socket.destroy();
            } catch {
              /* socket déjà fermé */
            }
          }
          sockets.clear();
          try {
            srv.close();
          } catch {
            /* serveur déjà fermé */
          }
        },
      });
    });
  });
}

module.exports = { startLocalTestProvider };
