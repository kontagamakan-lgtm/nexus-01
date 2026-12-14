const { spawn } = require('node:child_process');
const { createServer } = require('vite');
const electronPath = require('electron');

const PORT = 5199;

(async () => {
  const server = await createServer({
    server: { host: '127.0.0.1', port: PORT, strictPort: true },
  });
  await server.listen();
  const url = `http://127.0.0.1:${PORT}`;

  const child = spawn(electronPath, ['.', `--dev-url=${url}`], {
    stdio: 'inherit',
    env: { ...process.env, NODE_ENV: 'development' },
  });

  const shutdown = async (code) => {
    try {
      await server.close();
    } catch {
      /* deja ferme */
    }
    process.exit(code ?? 0);
  };

  child.on('close', (code) => shutdown(code));
  process.on('SIGINT', () => {
    child.kill();
    shutdown(0);
  });
})().catch((err) => {
  console.error(err);
  process.exit(1);
});
