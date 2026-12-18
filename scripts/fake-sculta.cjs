/**
 * Fausse CLI Sculta pour les tests unitaires et Electron.
 * Elle accepte les commandes utilisées par NEXUS-01 et écrit les fichiers demandés.
 */
const fs = require('node:fs');
const path = require('node:path');

const args = process.argv.slice(2);
const logFile = process.env.FAKE_SCULTA_LOG || '';
if (logFile) fs.appendFileSync(logFile, `${JSON.stringify(args)}\n`);

function fail(message, code = 1) {
  process.stderr.write(`error: ${message}\n`);
  process.exit(code);
}

function readInput() {
  return new Promise((resolve) => {
    let data = '';
    process.stdin.setEncoding('utf8');
    process.stdin.on('data', (chunk) => { data += chunk; });
    process.stdin.on('end', () => resolve(data));
    process.stdin.on('error', () => resolve(data));
  });
}

function flagValue(flags, name) {
  const index = flags.indexOf(name);
  return index >= 0 ? flags[index + 1] : '';
}

function writeOutput(target, format) {
  if (!target) return;
  fs.mkdirSync(path.dirname(target), { recursive: true });
  if (format === 'png') {
    fs.writeFileSync(target, Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00]));
    return;
  }
  if (format === 'svg') {
    fs.writeFileSync(target, '<svg xmlns="http://www.w3.org/2000/svg"><rect width="10" height="10"/></svg>\n');
    return;
  }
  const header = format === 'glb' ? 'glTF' : `sculta-${format}`;
  fs.writeFileSync(target, Buffer.from(`${header} sortie de test\n`));
}

function partsFrom(code) {
  const names = [];
  for (const line of String(code).split(/\r?\n/)) {
    const match = /^\s*([A-Za-z][A-Za-z0-9_]*)\s*=/.exec(line);
    if (match && !match[1].startsWith('_') && !names.includes(match[1])) names.push(match[1]);
  }
  if (names.length === 0) names.push('result');
  const parts = {};
  for (const name of names) {
    parts[name] = {
      verts: 8,
      edges: 12,
      faces: 6,
      tris: 12,
      watertight: true,
      non_manifold_edges: 0,
      boundary_edges: 0,
      consistent_winding: true,
      degenerate_faces: 0,
      nan_verts: 0,
      components: 1,
      genus: 0,
      volume: 1,
      surface_area: 6,
      bbox_min: [0, 0, 0],
      bbox_max: [1, 1, 1],
      size: [1, 1, 1],
      tags: { top: 1, bottom: 1 },
    };
  }
  return parts;
}

async function main() {
  if (args[0] === '--version' || args[0] === 'version' || args[0] === '-V') {
    process.stdout.write('sculta 0.4.6\n');
    process.exit(0);
  }
  if (args[0] === 'spec') {
    const topic = flagValue(args, '--topic');
    process.stdout.write(topic ? `Spécification Sculta pour ${topic}.\n` : 'Spécification Sculta-Pipe de test.\n');
    process.exit(0);
  }
  if (args[0] === 'lint') {
    const code = await readInput();
    if (code.includes('FAIL_STRICT')) {
      process.stdout.write(`${JSON.stringify({ ok: false, error: 'invariant violation (WT=OPEN)', warnings: ['WT=OPEN'] })}\n`);
      process.exit(3);
    }
    if (code.includes('FAIL')) {
      process.stdout.write(`${JSON.stringify({ ok: false, error: 'script invalide' })}\n`);
      process.exit(1);
    }
    process.stdout.write(`${JSON.stringify({
      boolean_approximate: false,
      clean: true,
      contacts: [],
      findings: [],
      warnings: [],
    })}\n`);
    process.exit(0);
  }
  if (args[0] === 'eval') {
    const code = await readInput();
    const unit = flagValue(args, '--unit') || 'm';
    if (code.includes('FAIL_STRICT')) {
      process.stdout.write(`${JSON.stringify({ ok: false, warnings: ['WT=OPEN'], text: 'Maillage ouvert (WT=OPEN).' })}\n`);
      process.exit(3);
    }
    if (code.includes('FAIL')) {
      process.stdout.write(`${JSON.stringify({ ok: false, error: 'script invalide' })}\n`);
      process.exit(1);
    }
    const parts = partsFrom(code);
    const out = flagValue(args, '--out');
    const render = flagValue(args, '--render');
    const draw = flagValue(args, '--draw');
    if (out) {
      const extension = path.extname(out).toLowerCase().slice(1);
      writeOutput(out, extension === 'stp' ? 'step' : extension || 'bin');
    }
    if (render) writeOutput(render, 'png');
    if (draw) writeOutput(draw, 'svg');
    const observation = {
      ok: true,
      elapsed_ms: 4.2,
      parts,
      diff: `+${Object.keys(parts).join(' ')}`,
      warnings: [],
      text: `OK [4.2ms] parts=${Object.keys(parts).length} unit=${unit}`,
    };
    process.stdout.write(`${JSON.stringify(observation)}\n`);
    process.exit(0);
  }
  fail(`commande inconnue : ${args.join(' ')}`, 2);
}

main().catch((err) => fail(err && err.message ? err.message : String(err)));
