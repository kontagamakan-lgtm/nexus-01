/**
 * Lanceur local du serveur MCP Playwright.
 * Exécuté par mcp.cjs via Electron comme Node (ELECTRON_RUN_AS_NODE=1).
 * Résout uniquement le paquet @playwright/mcp installé dans node_modules.
 */
const fs = require('node:fs');
const path = require('node:path');

function resolveCliPath() {
  let packageFile = '';
  try {
    packageFile = require.resolve('@playwright/mcp/package.json', {
      paths: [path.join(__dirname, '..'), __dirname],
    });
  } catch {
    throw new Error('Serveur Playwright MCP introuvable : installez @playwright/mcp dans node_modules.');
  }
  const cli = path.join(path.dirname(packageFile), 'cli.js');
  if (!fs.existsSync(cli)) {
    throw new Error('Lanceur Playwright MCP : cli.js introuvable dans @playwright/mcp.');
  }
  return cli;
}

function main() {
  const cli = resolveCliPath();
  process.argv = [process.execPath, cli, ...process.argv.slice(2)];
  require(cli);
}

if (require.main === module) {
  try {
    main();
  } catch (err) {
    process.stderr.write(`${String(err?.message || err)}\n`);
    process.exitCode = 1;
  }
}

module.exports = { resolveCliPath };
