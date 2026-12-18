const { spawn } = require('node:child_process');
const crypto = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { AppError, ValidationError } = require('./errors.cjs');
const { log } = require('./logger.cjs');
const { requiredRoot, resolveInside } = require('./paths.cjs');

const UNITS = ['m', 'cm', 'mm', 'um', 'in', 'ft'];
const FORMATS = ['glb', 'step', 'stl', '3mf', 'obj', 'svg', 'png'];
const PRINT_FORMATS = ['3mf', 'step', 'stl', 'obj', 'glb'];
const PRINT_TECHS = ['fdm', 'sla', 'msla', 'sls'];
const VIEWS = ['quad', 'front', 'back', 'right', 'left', 'top', 'iso'];
const TOPICS = ['deform', 'curves', 'uv', 'normals', 'remesh', 'scene'];
const SCRIPT_MAX_CHARS = 20000;
const MAX_OUTPUT_CHARS = 4 * 1024 * 1024;
const MAX_LOG_LINES = 120;

function cleanUnit(value, fallback = 'mm') {
  const unit = String(value || '').trim().toLowerCase();
  return UNITS.includes(unit) ? unit : fallback;
}

function cleanFormat(value) {
  const format = String(value || '').trim().toLowerCase();
  if (!FORMATS.includes(format)) {
    throw new ValidationError('Format Sculta invalide (glb, step, stl, 3mf, obj, svg ou png).');
  }
  return format;
}

function cleanPrintId(value, label = 'Profil d’impression 3D') {
  const clean = String(value || '').trim();
  if (!clean) return '';
  if (!/^[a-zA-Z0-9_.-]{1,60}$/.test(clean)) {
    throw new ValidationError(`${label} invalide.`);
  }
  return clean;
}

function cleanPrintFormat(value) {
  const format = String(value || '').trim().toLowerCase();
  if (!PRINT_FORMATS.includes(format)) {
    throw new ValidationError('Format d’impression 3D invalide (3mf, step, stl, obj ou glb).');
  }
  return format;
}

function cleanPrintModifiers(value) {
  if (value === undefined || value === null || value === '') return [];
  if (!Array.isArray(value)) throw new ValidationError('Liste de pièces modificateurs invalide.');
  const names = [];
  for (const raw of value.slice(0, 20)) {
    const name = String(raw || '').trim();
    if (!name) continue;
    if (!/^[A-Za-z_][A-Za-z0-9_.-]{0,60}$/.test(name)) {
      throw new ValidationError('Nom de pièce modificateur invalide.');
    }
    if (!names.includes(name)) names.push(name);
  }
  return names;
}

/** Lit les appels mat("id", color=(r,g,b)) d'un script Sculta pour le 3MF multi-couleur. */
function extractPrintMaterials(code) {
  const source = String(code || '');
  const materials = [];
  const seen = new Set();
  const call = /\bmat\s*\(\s*["']([^"']+)["']\s*((?:[^()]|\([^()]*\))*)\)/g;
  let match;
  while ((match = call.exec(source)) !== null) {
    const id = match[1].trim().slice(0, 60);
    if (!id || seen.has(id)) continue;
    seen.add(id);
    const args = match[2] || '';
    const colorMatch = /color\s*=\s*\(\s*([0-9]*\.?[0-9]+)\s*,\s*([0-9]*\.?[0-9]+)\s*,\s*([0-9]*\.?[0-9]+)\s*\)/i.exec(args);
    let color = null;
    if (colorMatch) {
      const rgb = [1, 2, 3].map((index) => Math.max(0, Math.min(1, Number(colorMatch[index]))));
      if (rgb.every(Number.isFinite)) {
        color = `#${rgb.map((value) => Math.round(value * 255).toString(16).padStart(2, '0')).join('').toUpperCase()}`;
      }
    }
    materials.push({ id, color });
  }
  return materials;
}

function compactPrintReport(value, depth = 0) {
  if (value === null || value === undefined) return value;
  if (typeof value === 'string') return value.length > 1500 ? `${value.slice(0, 1500)}…` : value;
  if (typeof value === 'number' || typeof value === 'boolean') return value;
  if (depth >= 4) return '[tronqué]';
  if (Array.isArray(value)) return value.slice(0, 40).map((item) => compactPrintReport(item, depth + 1));
  if (typeof value === 'object') {
    const out = {};
    for (const key of Object.keys(value).slice(0, 60)) {
      out[key] = compactPrintReport(value[key], depth + 1);
    }
    return out;
  }
  return String(value).slice(0, 200);
}

function cleanScript(value) {
  if (typeof value !== 'string') throw new ValidationError('Le script Sculta est obligatoire.');
  const code = value.trim();
  if (!code) throw new ValidationError('Le script Sculta est vide.');
  if (code.length > SCRIPT_MAX_CHARS) {
    throw new ValidationError(`Le script Sculta dépasse ${SCRIPT_MAX_CHARS} caractères.`);
  }
  if (code.includes('\0')) throw new ValidationError('Le script Sculta contient un caractère interdit.');
  return code;
}

function parseJsonOutput(text) {
  const raw = String(text || '').trim();
  if (!raw) return null;
  try {
    return JSON.parse(raw);
  } catch {
    // Le CLI peut précéder le JSON d'une ligne de progression.
  }
  for (const opener of ['{', '[']) {
    const start = raw.indexOf(opener);
    if (start < 0) continue;
    const closer = opener === '{' ? '}' : ']';
    const end = raw.lastIndexOf(closer);
    if (end <= start) continue;
    try {
      return JSON.parse(raw.slice(start, end + 1));
    } catch {
      // On essaie l'autre délimiteur.
    }
  }
  return null;
}

function compactPart(part) {
  if (!part || typeof part !== 'object' || Array.isArray(part)) return part;
  const out = {};
  for (const key of [
    'verts', 'edges', 'faces', 'tris', 'euler', 'watertight', 'non_manifold_edges',
    'non_manifold_verts', 'boundary_edges', 'consistent_winding', 'degenerate_faces', 'nan_verts',
    'components', 'genus', 'signed_volume', 'volume', 'surface_area', 'bbox_min', 'bbox_max',
    'size', 'tags',
  ]) {
    if (part[key] !== undefined) out[key] = part[key];
  }
  return out;
}

function compactObservation(data, raw = '') {
  const source = data && typeof data === 'object' && !Array.isArray(data) ? data : {};
  const parts = {};
  if (source.parts && typeof source.parts === 'object' && !Array.isArray(source.parts)) {
    for (const [name, part] of Object.entries(source.parts)) parts[name] = compactPart(part);
  }
  return {
    ok: source.ok !== false,
    elapsedMs: Number.isFinite(source.elapsed_ms) ? source.elapsed_ms : null,
    parts,
    diff: String(source.diff || '').slice(0, 4000),
    warnings: Array.isArray(source.warnings) ? source.warnings.map(String).slice(0, 20) : [],
    text: String(source.text || raw || '').trim().slice(0, 4000),
  };
}

function createSculta(options = {}) {
  const env = { ...(options.env || process.env) };
  const configuredBin = options.bin || env.NEXUS_SCULTA_BIN || 'sculta';
  const configuredPrintBin = options.printBin || env.NEXUS_SCULTA_PRINT_BIN || 'sculta-print';
  const ring = [];
  const sessions = new Map();

  function appendLog(line) {
    const text = String(line || '').replace(/\r/g, '').trim();
    if (!text) return;
    ring.push({ at: new Date().toISOString(), line: text.slice(0, 1000) });
    if (ring.length > MAX_LOG_LINES) ring.splice(0, ring.length - MAX_LOG_LINES);
  }

  function resolveCommand(binValue, args) {
    const bin = String(binValue || '').trim() || 'sculta';
    if (/[\r\n\0]/.test(bin)) throw new ValidationError('Commande Sculta invalide.');
    if (/\.(c|m)?js$/i.test(bin)) {
      return { command: process.execPath, argv: [path.resolve(bin), ...args] };
    }
    if (process.platform === 'win32' && /\.(cmd|bat)$/i.test(bin)) {
      const error = new ValidationError(
        'Sculta doit être un exécutable .exe (ou un script Node via NEXUS_SCULTA_BIN), pas un fichier .cmd.',
      );
      error.code = 'SCULTA_CLI';
      throw error;
    }
    return { command: bin, argv: args };
  }

  function runCommand(binValue, label, args, opts = {}) {
    const list = (Array.isArray(args) ? args : []).map((item) => String(item));
    if (list.some((item) => /[\r\n\0]/.test(item))) {
      return Promise.reject(new ValidationError(`Argument ${label} invalide.`));
    }
    let invocation;
    try {
      invocation = resolveCommand(binValue, list);
    } catch (err) {
      return Promise.resolve({
        ok: false, code: -1, stdout: '', stderr: err.message, error: err.message,
        missing: false, timedOut: false, argv: list,
      });
    }
    const timeout = Math.max(1000, Math.min(180000, Number(opts.timeoutMs) || 30000));
    const isPrint = label === 'sculta-print';
    return new Promise((resolve) => {
      let stdout = '';
      let stderr = '';
      let settled = false;
      let timedOut = false;
      let missing = false;
      let spawnError = '';
      let proc;
      const finish = (code, signal) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        const out = stdout.slice(0, MAX_OUTPUT_CHARS);
        const errOut = stderr.slice(0, MAX_OUTPUT_CHARS);
        const ok = !spawnError && !timedOut && code === 0;
        const fallbackCode = typeof code === 'number' ? code : 1;
        let message = '';
        if (missing) {
          message = isPrint
            ? 'La commande sculta-print est introuvable. Installez sculta-print ou définissez NEXUS_SCULTA_PRINT_BIN.'
            : 'La commande sculta est introuvable. Installez Sculta (CLI externe) ou définissez NEXUS_SCULTA_BIN.';
        } else if (timedOut) {
          message = `${label} a dépassé le délai autorisé.`;
        } else if (spawnError) {
          message = spawnError;
        } else if (!ok) {
          message = errOut.trim().split(/\r?\n/).slice(-3).join(' ').trim()
            || out.trim().split(/\r?\n/).slice(-3).join(' ').trim()
            || `Commande ${label} en échec (code ${fallbackCode}${signal ? `, signal ${signal}` : ''}).`;
        }
        if (!ok && !opts.quiet) {
          log.warn(`Commande ${isPrint ? 'Sculta Print' : 'Sculta'} en échec`, {
            args: list.slice(0, 6),
            code: missing ? 'ENOENT' : timedOut ? 'TIMEOUT' : fallbackCode,
            stderr: errOut.slice(0, 300) || message.slice(0, 300),
          });
          appendLog(`ERREUR : ${message}`);
        }
        resolve({
          ok,
          code: missing ? -1 : fallbackCode,
          stdout: out,
          stderr: errOut,
          error: message,
          missing,
          timedOut,
          argv: list,
        });
      };
      const timer = setTimeout(() => {
        timedOut = true;
        try {
          proc?.kill();
        } catch {
          // Déjà arrêté.
        }
      }, timeout);
      try {
        proc = spawn(invocation.command, invocation.argv, {
          cwd: opts.cwd,
          env: { ...env, ...(opts.env || {}) },
          shell: false,
          windowsHide: true,
          stdio: ['pipe', 'pipe', 'pipe'],
        });
      } catch (err) {
        spawnError = String(err?.message || 'Démarrage impossible.');
        missing = err?.code === 'ENOENT';
        finish(1, null);
        return;
      }
      proc.on('error', (err) => {
        missing = err?.code === 'ENOENT';
        spawnError = missing
          ? `La commande ${label} est introuvable.`
          : String(err?.message || 'Démarrage impossible.');
        finish(1, null);
      });
      proc.stdout.on('data', (chunk) => {
        if (stdout.length < MAX_OUTPUT_CHARS) stdout += chunk.toString('utf8');
      });
      proc.stderr.on('data', (chunk) => {
        if (stderr.length < MAX_OUTPUT_CHARS) stderr += chunk.toString('utf8');
      });
      proc.stdin.on('error', () => {
        // Le processus peut se terminer avant de lire toute l'entrée.
      });
      proc.on('close', (code, signal) => finish(code, signal));
      if (opts.input !== undefined && opts.input !== null) {
        try {
          proc.stdin.write(String(opts.input));
        } catch {
          // Signalé par close/error.
        }
      }
      proc.stdin.end();
    });
  }

  function runCli(args, opts = {}) {
    return runCommand(configuredBin, 'sculta', args, opts);
  }

  function runPrintCli(args, opts = {}) {
    return runCommand(configuredPrintBin, 'sculta-print', args, opts);
  }

  async function probe() {
    if (/\.(c|m)?js$/i.test(configuredBin) && !fs.existsSync(path.resolve(configuredBin))) {
      return { installed: false, version: '', error: 'Script Sculta introuvable.' };
    }
    const result = await runCli(['--version'], { quiet: true, timeoutMs: 5000 });
    if (result.ok) {
      const raw = (result.stdout || '').trim();
      const match = raw.match(/\d+\.\d+\.\d+(?:[-+][0-9A-Za-z.-]+)?/);
      return { installed: true, version: match ? match[0] : raw.slice(0, 40), error: '' };
    }
    if (result.missing) return { installed: false, version: '', error: result.error };
    const fallback = await runCli(['version'], { quiet: true, timeoutMs: 5000 });
    if (fallback.ok) {
      const raw = (fallback.stdout || '').trim();
      const match = raw.match(/\d+\.\d+\.\d+(?:[-+][0-9A-Za-z.-]+)?/);
      return { installed: true, version: match ? match[0] : raw.slice(0, 40), error: '' };
    }
    return { installed: false, version: '', error: result.error || fallback.error };
  }

  async function probePrint() {
    if (/\.(c|m)?js$/i.test(configuredPrintBin) && !fs.existsSync(path.resolve(configuredPrintBin))) {
      return { installed: false, version: '', error: 'Script sculta-print introuvable.' };
    }
    const result = await runPrintCli(['--version'], { quiet: true, timeoutMs: 5000 });
    if (result.ok) {
      const raw = (result.stdout || '').trim();
      const match = raw.match(/\d+\.\d+\.\d+(?:[-+][0-9A-Za-z.-]+)?/);
      return { installed: true, version: match ? match[0] : raw.slice(0, 40), error: '' };
    }
    if (result.missing) return { installed: false, version: '', error: result.error };
    return { installed: false, version: '', error: result.error || 'sculta-print indisponible.' };
  }

  async function installed() {
    return (await probe()).installed;
  }

  async function status(settings = {}) {
    const info = await probe();
    const printInfo = await probePrint();
    return {
      enabled: settings.scultaEnabled === true,
      installed: info.installed,
      version: info.version,
      bin: String(configuredBin || 'sculta'),
      printInstalled: printInfo.installed,
      printVersion: printInfo.version,
      printBin: String(configuredPrintBin || 'sculta-print'),
      printEnabled: settings.scultaPrintEnabled === true,
      unit: cleanUnit(settings.scultaUnit),
      printer: cleanPrintId(settings.scultaPrinter),
      material: cleanPrintId(settings.scultaMaterial),
      allowedRoot: settings.allowedRoot || '',
      toolsReady: Boolean(info.installed && settings.scultaEnabled === true),
      printToolsReady: Boolean(
        printInfo.installed && info.installed && settings.scultaEnabled === true && settings.scultaPrintEnabled === true,
      ),
      logs: ring.slice(-40),
      lastError: info.installed ? '' : info.error || '',
    };
  }

  async function diagnostic(settings = {}) {
    const current = await status(settings);
    const lines = [
      'Diagnostic NEXUS-01 · Sculta (CAO 3D)',
      `Date : ${new Date().toISOString()}`,
      `CLI installée : ${current.installed ? 'oui' : 'non'}`,
      `Version : ${current.version || '-'}`,
      `Commande : ${current.bin}`,
      `Outils agent : ${current.enabled ? 'activés' : 'désactivés'}`,
      `Unité par défaut : ${current.unit}`,
      `sculta-print installée : ${current.printInstalled ? 'oui' : 'non'}${current.printVersion ? ` (${current.printVersion})` : ''}`,
      `Module impression 3D : ${current.printEnabled ? 'activé' : 'désactivé'}`,
      `Commande impression : ${current.printBin}`,
      `Profil impression : ${current.printer || '(défaut CLI)'} / ${current.material || '(défaut CLI)'}`,
      `Dossier autorisé : ${current.allowedRoot || '(non défini)'}`,
      `Erreur : ${current.lastError || '-'}`,
      '',
      'Dernières lignes Sculta :',
      ...(ring.length ? ring.slice(-40).map((row) => `${row.at} ${row.line}`) : ['(aucune sortie capturée)']),
    ];
    return { text: lines.join('\n'), status: current };
  }

  function assertEnabled(settings = {}) {
    if (settings.scultaEnabled !== true) {
      throw new ValidationError('Sculta est désactivé. Activez « CAO 3D Sculta » dans Paramètres.');
    }
  }

  function validateScriptPaths(code, settings = {}) {
    const calls = [...code.matchAll(/\b(?:load|import)\s*\(/g)];
    if (calls.length === 0) return [];
    const root = requiredRoot(settings);
    const literals = [...code.matchAll(/\b(?:load|import)\s*\(\s*(['"])([^'"\r\n]+)\1/g)];
    if (literals.length !== calls.length) {
      throw new ValidationError('Sculta : indiquez un chemin entre guillemets dans load() ou import().');
    }
    const paths = [];
    for (const match of literals) {
      const raw = match[2].trim();
      if (
        !raw
        || path.isAbsolute(raw)
        || /^[A-Za-z]:/.test(raw)
        || raw.startsWith('/')
        || raw.includes('..')
        || raw.startsWith('-')
      ) {
        throw new ValidationError('Sculta : load() et import() ne peuvent lire que des fichiers du dossier autorisé.');
      }
      resolveInside(root, raw);
      paths.push(raw);
    }
    return paths;
  }

  function sessionFor(runId) {
    const key = String(runId || 'direct').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 80) || 'direct';
    let session = sessions.get(key);
    if (!session) {
      session = { current: '', history: [], checkpoints: new Map() };
      sessions.set(key, session);
      if (sessions.size > 50) sessions.delete(sessions.keys().next().value);
    }
    return session;
  }

  function rememberScript(runId, code) {
    const session = sessionFor(runId);
    if (session.current && session.current !== code) {
      session.history.push(session.current);
      if (session.history.length > 20) session.history.shift();
    }
    session.current = code;
  }

  function errorTextFrom(value) {
    if (!value || typeof value !== 'object' || Array.isArray(value)) return '';
    const pieces = [];
    if (typeof value.error === 'string' && value.error.trim()) pieces.push(value.error.trim());
    if (Array.isArray(value.warnings)) pieces.push(...value.warnings.map(String).filter(Boolean));
    if (typeof value.text === 'string' && value.text.trim()) pieces.push(value.text.trim());
    return pieces.join(' ');
  }

  function evaluateError(result, parsed) {
    const fromJson = [
      errorTextFrom(parsed || parseJsonOutput(result.stdout)),
      errorTextFrom(parseJsonOutput(result.stderr)),
    ].filter(Boolean).join(' ');
    return String(fromJson || result.stderr || result.stdout || result.error || 'Évaluation Sculta en échec.')
      .replace(/\s+/g, ' ').trim().slice(0, 1500);
  }

  async function evaluate({ code, settings = {}, runId = 'direct', strict = true, critique = true, timeoutMs = 30000, remember = true }) {
    const script = cleanScript(code);
    validateScriptPaths(script, settings);
    const unit = cleanUnit(settings.scultaUnit);
    const root = settings.allowedRoot ? requiredRoot(settings) : undefined;
    const args = [
      'eval',
      strict === false ? '--no-strict' : '--strict',
      '--json',
      '--unit',
      unit,
    ];
    if (critique !== false) args.push('--critique');
    args.push('-');
    const result = await runCli(args, { input: script, cwd: root, timeoutMs });
    const parsed = parseJsonOutput(result.stdout);
    if (!result.ok) {
      throw new AppError('SCULTA_EVAL', evaluateError(result, parsed));
    }
    if (parsed && parsed.ok === false) {
      throw new AppError('SCULTA_EVAL', evaluateError(result, parsed));
    }
    if (remember) rememberScript(runId, script);
    const observation = compactObservation(parsed, result.stdout);
    return {
      ok: true,
      unit,
      ...observation,
      command: ['sculta', ...args],
    };
  }

  async function evalScript(payload = {}) {
    const settings = payload.settings || {};
    assertEnabled(settings);
    return evaluate({
      code: payload.code,
      settings,
      runId: payload.runId,
      strict: payload.strict !== false,
      critique: payload.critique !== false,
      timeoutMs: payload.timeoutMs,
    });
  }

  async function spec(topic, payload = {}) {
    const settings = payload.settings || {};
    assertEnabled(settings);
    let cleanTopic = '';
    if (topic !== undefined && topic !== null && String(topic).trim() !== '') {
      cleanTopic = String(topic).trim().toLowerCase();
      if (!TOPICS.includes(cleanTopic)) throw new ValidationError('Sujet de spécification Sculta invalide.');
    }
    const args = cleanTopic ? ['spec', '--topic', cleanTopic] : ['spec'];
    const result = await runCli(args, { timeoutMs: 15000 });
    if (!result.ok) throw new AppError('SCULTA_SPEC', result.error || 'Spécification Sculta indisponible.');
    return {
      ok: true,
      topic: cleanTopic || 'core',
      text: String(result.stdout || '').trim().slice(0, 12000),
    };
  }

  async function lintScript(payload = {}) {
    const settings = payload.settings || {};
    assertEnabled(settings);
    const script = cleanScript(payload.code);
    validateScriptPaths(script, settings);
    const root = settings.allowedRoot ? requiredRoot(settings) : undefined;
    const result = await runCli(['lint', '--json', '-'], {
      input: script,
      cwd: root,
      timeoutMs: 30000,
    });
    const parsed = parseJsonOutput(result.stdout);
    if (!result.ok) {
      throw new AppError('SCULTA_LINT', evaluateError(result, parsed));
    }
    const findings = Array.isArray(parsed?.findings) ? parsed.findings : [];
    const contacts = Array.isArray(parsed?.contacts) ? parsed.contacts : [];
    const warnings = Array.isArray(parsed?.warnings) ? parsed.warnings.map(String) : [];
    return {
      ok: true,
      clean: parsed?.clean === true && findings.length === 0,
      booleanApproximate: parsed?.boolean_approximate === true,
      findings,
      contacts,
      warnings,
      result: parsed,
      text: String(result.stdout || '').trim().slice(0, 10000),
    };
  }

  async function exportModel(payload = {}) {
    const settings = payload.settings || {};
    assertEnabled(settings);
    const script = cleanScript(payload.code);
    validateScriptPaths(script, settings);
    const format = cleanFormat(payload.format);
    const rawPath = String(payload.path || '').trim();
    if (!rawPath || rawPath.length > 500 || rawPath.startsWith('-') || /[\r\n\0]/.test(rawPath)) {
      throw new ValidationError('Chemin d’export Sculta invalide.');
    }
    const root = requiredRoot(settings);
    const target = resolveInside(root, rawPath);
    const extension = path.extname(target).toLowerCase();
    const allowedExtensions = format === 'step' ? ['.step', '.stp'] : [`.${format}`];
    if (!allowedExtensions.includes(extension)) {
      throw new ValidationError(`Le fichier doit avoir l’extension ${allowedExtensions.join(' ou ')} pour le format ${format}.`);
    }
    const parentRelative = path.relative(root, path.dirname(target));
    const parent = parentRelative ? resolveInside(root, parentRelative) : root;
    fs.mkdirSync(parent, { recursive: true });
    const unit = cleanUnit(settings.scultaUnit);
    const view = VIEWS.includes(String(payload.view || '').toLowerCase())
      ? String(payload.view).toLowerCase()
      : 'quad';
    const size = Math.max(64, Math.min(2048, Math.round(Number(payload.size) || 512)));
    const scene = payload.scene !== false;
    const strict = payload.strict !== false;
    const args = [
      'eval',
      strict ? '--strict' : '--no-strict',
      '--json',
      '--unit',
      unit,
    ];
    if (scene) args.push('--scene');
    if (format === 'png') args.push('--render', target, '--view', view, '--size', String(size));
    else if (format === 'svg') args.push('--draw', target);
    else args.push('--out', target);
    args.push('-');
    const result = await runCli(args, {
      input: script,
      cwd: root,
      timeoutMs: 120000,
    });
    const parsed = parseJsonOutput(result.stdout);
    if (!result.ok) throw new AppError('SCULTA_EXPORT', evaluateError(result, parsed));
    if (parsed && parsed.ok === false) throw new AppError('SCULTA_EXPORT', evaluateError(result, parsed));
    let stat;
    try {
      stat = fs.statSync(target);
    } catch {
      throw new AppError('SCULTA_EXPORT', 'Sculta a terminé sans écrire le fichier demandé.');
    }
    if (!stat.isFile() || stat.size <= 0) {
      throw new AppError('SCULTA_EXPORT', 'Le fichier exporté par Sculta est vide.');
    }
    const sha256 = crypto.createHash('sha256').update(fs.readFileSync(target)).digest('hex');
    const relativePath = path.relative(root, target).split(path.sep).join('/');
    rememberScript(payload.runId, script);
    appendLog(`Export ${format} : ${relativePath} (${stat.size} octets)`);
    return {
      ok: true,
      path: relativePath,
      format,
      bytes: stat.size,
      sha256,
      unit,
      observation: compactObservation(parsed, result.stdout),
    };
  }

  async function tx(payload = {}) {
    const settings = payload.settings || {};
    assertEnabled(settings);
    const action = String(payload.action || '').trim().toLowerCase();
    const session = sessionFor(payload.runId);
    if (action === 'checkpoint') {
      if (!session.current) throw new ValidationError('Aucun script Sculta courant à sauvegarder.');
      const tag = String(payload.tag || 'default').trim().slice(0, 60) || 'default';
      session.checkpoints.set(tag, session.current);
      if (session.checkpoints.size > 20) {
        session.checkpoints.delete(session.checkpoints.keys().next().value);
      }
      return { ok: true, action, tag, saved: true };
    }
    if (action === 'rollback') {
      const tag = String(payload.tag || 'default').trim().slice(0, 60) || 'default';
      const code = session.checkpoints.get(tag);
      if (!code) throw new ValidationError(`Point de reprise Sculta introuvable : ${tag}.`);
      const observation = await evaluate({ code, settings, runId: payload.runId, critique: false });
      return { ok: true, action, tag, code, observation };
    }
    if (action === 'undo') {
      const code = session.history.pop();
      if (!code) throw new ValidationError('Aucun script Sculta précédent à restaurer.');
      session.current = code;
      const observation = await evaluate({ code, settings, runId: payload.runId, critique: false, remember: false });
      return { ok: true, action, code, observation };
    }
    if (action === 'reset') {
      session.current = '';
      session.history = [];
      session.checkpoints.clear();
      return { ok: true, action, reset: true };
    }
    throw new ValidationError('Action Sculta invalide (checkpoint, rollback, undo ou reset).');
  }

  async function studioRun(payload = {}) {
    const settings = payload.settings || {};
    const script = cleanScript(payload.code);
    validateScriptPaths(script, settings);
    const unit = cleanUnit(settings.scultaUnit);
    const view = VIEWS.includes(String(payload.view || '').toLowerCase())
      ? String(payload.view).toLowerCase()
      : 'quad';
    const size = Math.max(128, Math.min(1024, Math.round(Number(payload.size) || 640)));
    const root = settings.allowedRoot ? requiredRoot(settings) : undefined;
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'nexus-sculta-studio-'));
    const pngPath = path.join(tmp, 'preview.png');
    const svgPath = path.join(tmp, 'blueprint.svg');
    const render = payload.render !== false;
    const args = ['eval', '--strict', '--json', '--unit', unit, '--scene', '--critique'];
    if (render) args.push('--render', pngPath, '--view', view, '--size', String(size), '--draw', svgPath);
    args.push('-');
    try {
      const result = await runCli(args, { input: script, cwd: root, timeoutMs: 60000 });
      const parsed = parseJsonOutput(result.stdout);
      if (!result.ok) throw new AppError('SCULTA_EVAL', evaluateError(result, parsed));
      if (parsed && parsed.ok === false) throw new AppError('SCULTA_EVAL', evaluateError(result, parsed));
      rememberScript(payload.runId || 'studio', script);
      let previewDataUrl = '';
      let blueprintDataUrl = '';
      if (render) {
        try {
          const stat = fs.statSync(pngPath);
          if (stat.isFile() && stat.size > 0 && stat.size <= 2 * 1024 * 1024) {
            previewDataUrl = `data:image/png;base64,${fs.readFileSync(pngPath).toString('base64')}`;
          }
        } catch {
          // Aperçu absent : le CLI n'a pas produit d'image.
        }
        try {
          const stat = fs.statSync(svgPath);
          if (stat.isFile() && stat.size > 0 && stat.size <= 600 * 1024) {
            blueprintDataUrl = `data:image/svg+xml;base64,${fs.readFileSync(svgPath).toString('base64')}`;
          }
        } catch {
          // Plan absent.
        }
      }
      const observation = compactObservation(parsed, result.stdout);
      return { ok: true, unit, ...observation, previewDataUrl, blueprintDataUrl, command: ['sculta', ...args] };
    } finally {
      try {
        fs.rmSync(tmp, { recursive: true, force: true });
      } catch {
        // Dossier temporaire déjà supprimé.
      }
    }
  }

  function printAssert(settings = {}, printInfo = null) {
    assertEnabled(settings);
    if (settings.scultaPrintEnabled !== true) {
      throw new ValidationError(
        'Le module d’impression 3D sculta-print est désactivé. Activez-le dans Paramètres.',
      );
    }
    if (printInfo && !printInfo.installed) {
      throw new AppError('SCULTA_PRINT', printInfo.error || 'sculta-print est introuvable.');
    }
  }

  async function printProfiles(payload = {}) {
    const settings = payload.settings || {};
    assertEnabled(settings);
    const info = await probePrint();
    printAssert(settings, info);
    const args = ['profiles', '--json'];
    if (payload.tech !== undefined && payload.tech !== null && String(payload.tech).trim() !== '') {
      const tech = String(payload.tech).trim().toLowerCase();
      if (!PRINT_TECHS.includes(tech)) throw new ValidationError('Technologie d’impression invalide (fdm, sla, msla ou sls).');
      args.push('--tech', tech);
    }
    const result = await runPrintCli(args, { timeoutMs: 20000, quiet: true });
    const parsed = parseJsonOutput(result.stdout);
    if (!result.ok || !parsed) throw new AppError('SCULTA_PRINT', evaluateError(result, parsed));
    return {
      ok: true,
      version: info.version,
      printers: Array.isArray(parsed.printers) ? parsed.printers.slice(0, 100).map((row) => compactPrintReport(row)) : [],
      materials: Array.isArray(parsed.materials) ? parsed.materials.slice(0, 100).map((row) => compactPrintReport(row)) : [],
      heatInserts: Array.isArray(parsed.heat_inserts) ? parsed.heat_inserts.slice(0, 100).map((row) => compactPrintReport(row)) : [],
    };
  }

  function printCommonArgs(payload, settings) {
    const printer = cleanPrintId(payload.printer ?? settings.scultaPrinter);
    const material = cleanPrintId(payload.material ?? settings.scultaMaterial, 'Matière d’impression 3D');
    const args = [];
    if (printer) args.push('--printer', printer);
    if (material) args.push('--material', material);
    return { args, printer, material };
  }

  async function printCheck(payload = {}) {
    const settings = payload.settings || {};
    assertEnabled(settings);
    const info = await probePrint();
    printAssert(settings, info);
    const script = cleanScript(payload.code);
    validateScriptPaths(script, settings);
    const { args: common, printer, material } = printCommonArgs(payload, settings);
    const args = ['check', '-', '--json', ...common];
    const rawHeat = String(payload.heatmap || '').trim();
    if (rawHeat) {
      if (rawHeat.length > 500 || /[\r\n\0]/.test(rawHeat)) throw new ValidationError('Chemin de carte thermique invalide.');
      const root = requiredRoot(settings);
      const target = resolveInside(root, rawHeat);
      if (path.extname(target).toLowerCase() !== '.png') {
        throw new ValidationError('La carte thermique doit être un fichier .png.');
      }
      const parentRelative = path.relative(root, path.dirname(target));
      const parent = parentRelative ? resolveInside(root, parentRelative) : root;
      fs.mkdirSync(parent, { recursive: true });
      args.push('--heatmap', target);
    }
    const result = await runPrintCli(args, { input: script, timeoutMs: 60000, quiet: true });
    const parsed = parseJsonOutput(result.stdout);
    if (!parsed) throw new AppError('SCULTA_PRINT', evaluateError(result, parsed));
    if (!result.ok && result.code !== 3) throw new AppError('SCULTA_PRINT', evaluateError(result, parsed));
    const amsSwaps = Number(parsed.ams_swaps);
    const purgeGrams = Number(parsed.purge_grams);
    return {
      ok: true,
      exitCode: result.code,
      printable: parsed.printable !== false,
      printer: parsed.printer_id || printer || '',
      material: parsed.material_id || material || '',
      amsSwaps: Number.isFinite(amsSwaps) ? amsSwaps : null,
      purgeGrams: Number.isFinite(purgeGrams) ? Math.round(purgeGrams * 1000) / 1000 : null,
      report: compactPrintReport(parsed),
      text: String(result.stdout || result.stderr || '').trim().slice(0, 6000),
    };
  }

  async function printOrient(payload = {}) {
    const settings = payload.settings || {};
    assertEnabled(settings);
    const info = await probePrint();
    printAssert(settings, info);
    const script = cleanScript(payload.code);
    validateScriptPaths(script, settings);
    const { args: common, printer, material } = printCommonArgs(payload, settings);
    const args = ['orient', '-', '--json', ...common];
    const result = await runPrintCli(args, { input: script, timeoutMs: 60000, quiet: true });
    const parsed = parseJsonOutput(result.stdout);
    if (!result.ok || !parsed) throw new AppError('SCULTA_PRINT', evaluateError(result, parsed));
    const candidates = Number(parsed.candidates_evaluated);
    return {
      ok: true,
      printable: parsed.printable !== false,
      printer: parsed.printer_id || printer || '',
      material: parsed.material_id || material || '',
      rotatedFromInput: parsed.rotated_from_input === true,
      candidatesEvaluated: Number.isFinite(candidates) ? candidates : null,
      best: parsed.best && typeof parsed.best === 'object' ? compactPrintReport(parsed.best) : null,
      report: compactPrintReport(parsed),
      text: String(result.stdout || '').trim().slice(0, 6000),
    };
  }

  async function printExport(payload = {}) {
    const settings = payload.settings || {};
    assertEnabled(settings);
    const info = await probePrint();
    printAssert(settings, info);
    const script = cleanScript(payload.code);
    validateScriptPaths(script, settings);
    const format = cleanPrintFormat(payload.format);
    const modifiers = cleanPrintModifiers(payload.modifiers);
    if (modifiers.length > 0 && format !== '3mf') {
      throw new ValidationError('Les pièces modificateurs ne sont prises en charge que pour l’export .3mf.');
    }
    const noThumbnail = payload.noThumbnail === true;
    const rawPath = String(payload.path || '').trim();
    if (!rawPath || rawPath.length > 500 || rawPath.startsWith('-') || /[\r\n\0]/.test(rawPath)) {
      throw new ValidationError('Chemin d’export d’impression 3D invalide.');
    }
    const root = requiredRoot(settings);
    const target = resolveInside(root, rawPath);
    const extension = path.extname(target).toLowerCase();
    const allowedExtensions = format === 'step' ? ['.step', '.stp'] : [`.${format}`];
    if (!allowedExtensions.includes(extension)) {
      throw new ValidationError(`Le fichier doit avoir l’extension ${allowedExtensions.join(' ou ')} pour le format ${format}.`);
    }
    const parentRelative = path.relative(root, path.dirname(target));
    const parent = parentRelative ? resolveInside(root, parentRelative) : root;
    fs.mkdirSync(parent, { recursive: true });
    const { args: common, printer, material } = printCommonArgs(payload, settings);
    const args = ['export', '-', '--out', target, '--json', ...common];
    if (payload.orient === true) args.push('--orient');
    for (const name of modifiers) args.push('--modifier', name);
    if (noThumbnail) args.push('--no-thumbnail');
    const result = await runPrintCli(args, { input: script, timeoutMs: 120000 });
    const parsed = parseJsonOutput(result.stdout);
    if (!result.ok) throw new AppError('SCULTA_PRINT', evaluateError(result, parsed));
    let stat;
    try {
      stat = fs.statSync(target);
    } catch {
      throw new AppError('SCULTA_PRINT', 'sculta-print a terminé sans écrire le fichier demandé.');
    }
    if (!stat.isFile() || stat.size <= 0) throw new AppError('SCULTA_PRINT', 'Le fichier d’impression exporté est vide.');
    const sha256 = crypto.createHash('sha256').update(fs.readFileSync(target)).digest('hex');
    const relativePath = path.relative(root, target).split(path.sep).join('/');
    const scriptMaterials = extractPrintMaterials(script);
    const colors = [...new Set(scriptMaterials.map((row) => row.color).filter(Boolean))];
    const parsedParts = Number(parsed.parts);
    const sizeMm = Array.isArray(parsed.size_mm)
      ? parsed.size_mm.slice(0, 3).map((value) => Number(value)).filter((value) => Number.isFinite(value))
      : null;
    appendLog(`Export impression ${format} : ${relativePath} (${stat.size} octets)`);
    return {
      ok: true,
      path: relativePath,
      format,
      bytes: stat.size,
      sha256,
      printer: parsed.printer_id || printer || '',
      material: parsed.material_id || material || '',
      oriented: parsed.oriented === true || payload.orient === true,
      parts: Number.isFinite(parsedParts) ? parsedParts : null,
      sizeMm: sizeMm && sizeMm.length === 3 ? sizeMm : null,
      materials: scriptMaterials,
      colors,
      colorSlots: colors.length,
      multiColor: colors.length >= 2,
      modifiers,
      noThumbnail,
      report: compactPrintReport(parsed),
      text: String(result.stdout || '').trim().slice(0, 6000),
    };
  }

  async function test(settings = {}) {
    const info = await probe();
    if (!info.installed) {
      throw new AppError('SCULTA_CLI', info.error || 'Sculta est introuvable. Installez la CLI externe ou définissez NEXUS_SCULTA_BIN.');
    }
    const observation = await evaluate({
      code: 'probe = box(1, 1, 1)',
      settings: { ...settings, allowedRoot: '' },
      critique: false,
      timeoutMs: 15000,
      remember: false,
    });
    appendLog(`Test moteur réussi (version ${info.version || 'inconnue'}).`);
    return {
      ok: true,
      version: info.version,
      elapsedMs: observation.elapsedMs,
      parts: observation.parts,
      text: observation.text,
    };
  }

  return {
    UNITS,
    FORMATS,
    VIEWS,
    TOPICS,
    runCli,
    probe,
    installed,
    status,
    diagnostic,
    test,
    evalScript,
    spec,
    lintScript,
    exportModel,
    tx,
    studioRun,
    probePrint,
    printProfiles,
    printCheck,
    printOrient,
    printExport,
    logs: () => ring.slice(),
  };
}

module.exports = {
  createSculta,
  cleanUnit,
  cleanFormat,
  cleanScript,
  compactObservation,
  parseJsonOutput,
  UNITS,
  FORMATS,
  PRINT_FORMATS,
  PRINT_TECHS,
  VIEWS,
  TOPICS,
  cleanPrintId,
  cleanPrintFormat,
  cleanPrintModifiers,
  extractPrintMaterials,
};
