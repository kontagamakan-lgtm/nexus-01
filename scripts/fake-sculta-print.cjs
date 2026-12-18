/**
 * Fausse CLI sculta-print pour les tests unitaires et Electron.
 * Commandes : --version, profiles --json, check -, orient -, export - --out <path> --json.
 * Gère --orient, --modifier <piece> (répétable), --no-thumbnail et les couleurs mat(..., color=(r,g,b)).
 */
const fs = require('node:fs');
const path = require('node:path');

const args = process.argv.slice(2);
const logFile = process.env.FAKE_SCULTA_PRINT_LOG || '';
if (logFile) fs.appendFileSync(logFile, `${JSON.stringify(args)}\n`);

function flagValue(flags, name) {
  const index = flags.indexOf(name);
  return index >= 0 ? flags[index + 1] : '';
}

function flagValues(flags, name) {
  const values = [];
  for (let index = 0; index < flags.length; index += 1) {
    if (flags[index] === name && flags[index + 1]) values.push(flags[index + 1]);
  }
  return values;
}

function fail(message, code = 1) {
  process.stderr.write(`ERR: ${message}\n`);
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

function printerOf(argsList) {
  return flagValue(argsList, '--printer') || 'bambu_a1';
}

function materialOf(argsList) {
  return flagValue(argsList, '--material') || 'pla';
}

function countParts(code) {
  return Math.max(1, code.split(/\r?\n/).filter((line) => /^\s*[A-Za-z_][A-Za-z0-9_]*\s*=/.test(line)).length);
}

function materialCalls(code) {
  const rows = [];
  const seen = new Set();
  const regex = /\bmat\s*\(\s*["']([^"']+)["']\s*((?:[^()]|\([^()]*\))*)\)/g;
  let match;
  while ((match = regex.exec(code)) !== null) {
    const id = match[1];
    if (seen.has(id)) continue;
    seen.add(id);
    const colorMatch = /color\s*=\s*\(\s*([0-9]*\.?[0-9]+)\s*,\s*([0-9]*\.?[0-9]+)\s*,\s*([0-9]*\.?[0-9]+)\s*\)/i.exec(match[2] || '');
    rows.push({ id, color: colorMatch ? colorMatch.slice(1, 4).join(',') : null });
  }
  return rows;
}

async function main() {
  if (args[0] === '--version' || args[0] === '-V' || args[0] === 'version') {
    process.stdout.write('sculta-print 0.4.6\n');
    process.exit(0);
  }
  if (args[0] === 'profiles') {
    const tech = flagValue(args, '--tech');
    if (tech && !['fdm', 'sla', 'msla', 'sls'].includes(tech)) fail(`technologie inconnue : ${tech}`, 2);
    const printers = tech && tech.toLowerCase() !== 'fdm'
      ? []
      : [
          {
            id: 'bambu_a1',
            name: 'Bambu Lab A1',
            tech: 'FDM',
            kinematics: 'Bedslinger',
            build_volume_mm: [256, 256, 256],
            default_nozzle_mm: 0.4,
            multi_material_slots: 4,
            toolheads: 1,
            default_overhang_deg: 45,
            min_wall_mm: 0.8,
          },
          {
            id: 'bambu_x1c',
            name: 'Bambu Lab X1 Carbon',
            tech: 'FDM',
            kinematics: 'CoreXY',
            build_volume_mm: [256, 256, 256],
            default_nozzle_mm: 0.4,
            multi_material_slots: 16,
            toolheads: 1,
            default_overhang_deg: 45,
            min_wall_mm: 0.8,
          },
        ];
    const materials = [
      {
        id: 'pla',
        name: 'PLA',
        tech: 'FDM',
        density_g_cm3: 1.24,
        max_overhang_deg: 45,
        min_wall_mm: 0.8,
      },
      {
        id: 'petg',
        name: 'PETG',
        tech: 'FDM',
        density_g_cm3: 1.27,
        max_overhang_deg: 45,
        min_wall_mm: 0.8,
      },
    ];
    process.stdout.write(`${JSON.stringify({ printers, materials, heat_inserts: [{ id: 'm3', pilot_hole_mm: 4.2 }] })}\n`);
    process.exit(0);
  }
  if (args[0] === 'check' || args[0] === 'orient') {
    const mode = args[0];
    const code = await readInput();
    const printer = printerOf(args);
    const material = materialOf(args);
    const mats = materialCalls(code);
    const multi = mats.filter((row) => row.color).length >= 2;
    if (code.includes('FAIL_PRINT')) {
      process.stdout.write(`${JSON.stringify({
        printable: false,
        printer_id: printer,
        material_id: material,
        checks: [{ id: 'overhang', status: 'fail', message: 'Surplomb trop important.' }],
        summary: { issues: 1 },
        ams_swaps: 0,
        purge_grams: 0,
      })}\n`);
      process.exit(3);
    }
    if (code.includes('FAIL')) fail('script invalide');
    if (mode === 'orient') {
      process.stdout.write(`${JSON.stringify({
        printer_id: printer,
        material_id: material,
        rotated_from_input: true,
        candidates_evaluated: 6,
        best: { overhang_area_mm2: 12, bed_contact_area_mm2: 400, score: 0.92 },
        report: { printable: true, checks: [{ id: 'overhang', status: 'pass' }] },
        ams_swaps: multi ? 1 : 0,
        purge_grams: multi ? 0.56 : 0,
      })}\n`);
      process.exit(0);
    }
    const heatmap = flagValue(args, '--heatmap');
    if (heatmap) {
      fs.mkdirSync(path.dirname(heatmap), { recursive: true });
      fs.writeFileSync(heatmap, Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00]));
    }
    process.stdout.write(`${JSON.stringify({
      printable: true,
      printer_id: printer,
      material_id: material,
      checks: [
        { id: 'wall', status: 'pass' },
        { id: 'overhang', status: 'pass' },
        { id: 'materials', status: multi ? 'warn' : 'pass', message: multi ? 'Changements de matière détectés.' : '' },
      ],
      summary: { issues: multi ? 1 : 0, wall_mm: 1.2, unique_mats: mats.length },
      ams_swaps: multi ? 1 : 0,
      purge_grams: multi ? 0.56 : 0,
    })}\n`);
    process.exit(0);
  }
  if (args[0] === 'export') {
    const code = await readInput();
    if (code.includes('FAIL')) fail('script invalide');
    const out = flagValue(args, '--out');
    if (!out) fail('export requires --out <path>', 2);
    const ext = path.extname(out).toLowerCase().slice(1);
    if (!['3mf', 'step', 'stl', 'obj', 'glb'].includes(ext)) fail(`format d'export inconnu : ${ext}`, 2);
    const modifiers = flagValues(args, '--modifier');
    const mats = materialCalls(code);
    if (ext !== '3mf' && modifiers.length > 0) fail('--modifier exige un export .3mf', 2);
    fs.mkdirSync(path.dirname(out), { recursive: true });
    fs.writeFileSync(out, Buffer.from(`sculta-print ${ext} sortie de test\n`));
    const payload = {
      ok: true,
      out,
      format: ext,
      output_unit: 'mm',
      bytes: fs.statSync(out).size,
      printer_id: printerOf(args),
      material_id: materialOf(args),
      oriented: args.includes('--orient'),
      unit: 'mm',
      parts: countParts(code),
      bbox_min_mm: [0, 0, 0],
      bbox_max_mm: [20, 10, 5],
      size_mm: [20, 10, 5],
      materials: mats,
      modifiers,
      thumbnail: !args.includes('--no-thumbnail'),
      ams_swaps: mats.length >= 2 ? 1 : 0,
      purge_grams: mats.length >= 2 ? 0.56 : 0,
    };
    process.stdout.write(`${JSON.stringify(payload)}\n`);
    process.exit(0);
  }
  fail(`commande inconnue : ${args.join(' ')}`, 2);
}

main().catch((err) => fail(err && err.message ? err.message : String(err)));
