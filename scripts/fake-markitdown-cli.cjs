/** Fausse CLI MarkItDown pour les tests locaux, sans Python ni dépendance. */
const fs = require('node:fs');
const path = require('node:path');

const file = process.argv[2];
if (!file) {
  process.stderr.write('Fichier manquant.\n');
  process.exit(2);
}
if (process.env.FAKE_MARKITDOWN_SLEEP_MS) {
  const delay = Math.max(0, Math.min(2000, Number(process.env.FAKE_MARKITDOWN_SLEEP_MS) || 0));
  Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, delay);
}
if (process.env.FAKE_MARKITDOWN_FAIL === '1') {
  process.stderr.write('échec simulé MarkItDown\n');
  process.exit(1);
}
const name = path.basename(file);
let content = '';
try {
  content = fs.readFileSync(file, 'utf8');
} catch (err) {
  process.stderr.write(`${err.message}\n`);
  process.exit(2);
}
if (process.env.FAKE_MARKITDOWN_BIG === '1') {
  process.stdout.write('A'.repeat(8 * 1024 * 1024));
  process.exit(0);
}
const ext = path.extname(file).toLowerCase();
if (ext === '.pdf') {
  process.stdout.write(`# ${name}\n\nRapport MarkItDown\n\nplugins=${process.env.MARKITDOWN_ENABLE_PLUGINS || ''}\n`);
  process.exit(0);
}
process.stdout.write(`# ${name}\n\n${content}\n\nplugins=${process.env.MARKITDOWN_ENABLE_PLUGINS || ''}\n`);
