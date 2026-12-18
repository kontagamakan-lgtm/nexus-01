const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { spawn } = require('node:child_process');
const { ValidationError } = require('./errors.cjs');
const { redactText, redactValue } = require('./security.cjs');
const artifacts = require('./artifacts.cjs');
const audit = require('./audit.cjs');

const EVENTS = ['run_start', 'turn_after', 'tool_before', 'tool_after', 'run_finish'];
const MAX_HOOKS = 10;
const MAX_OUTPUT = 1000;
const MIN_TIMEOUT = 500;
const MAX_TIMEOUT = 10000;
const DEFAULT_TIMEOUT = 3000;

function fileOf(dataDir) {
  return path.join(path.resolve(dataDir), 'hooks.json');
}

function emptyStore() {
  return { version: 1, hooks: [] };
}

function load(dataDir) {
  try {
    const parsed = JSON.parse(artifacts.readText(fileOf(dataDir)));
    return { version: 1, hooks: Array.isArray(parsed.hooks) ? parsed.hooks : [] };
  } catch {
    return emptyStore();
  }
}

function save(dataDir, store) {
  artifacts.writeText(fileOf(dataDir), JSON.stringify({ version: 1, hooks: store.hooks.slice(-MAX_HOOKS) }, null, 2));
}

function cleanInput(input = {}) {
  const event = String(input.event || '');
  if (!EVENTS.includes(event)) throw new ValidationError('Événement de hook non autorisé.');
  const name = String(input.name || '').replace(/\s+/g, ' ').trim().slice(0, 80);
  if (!name) throw new ValidationError('Le nom du hook est obligatoire.');
  const command = String(input.command || '').trim();
  if (!command || command.length > 500 || /[\r\n\0]/.test(command) || !path.isAbsolute(command)) {
    throw new ValidationError('Le hook doit utiliser le chemin complet d’un exécutable.');
  }
  if (process.platform === 'win32' && /\.(cmd|bat|ps1)$/i.test(command)) {
    throw new ValidationError('Utilisez un exécutable .exe ou node avec un script, pas un fichier .cmd, .bat ou .ps1.');
  }
  try {
    if (!fs.statSync(command).isFile()) throw new Error('not-file');
  } catch {
    throw new ValidationError('Exécutable de hook introuvable.');
  }
  const args = [];
  if (input.args !== undefined) {
    if (!Array.isArray(input.args) || input.args.length > 10) throw new ValidationError('Arguments de hook invalides (10 maximum).');
    for (const item of input.args) {
      if (typeof item !== 'string' || item.length > 300 || /[\r\n\0]/.test(item)) {
        throw new ValidationError('Argument de hook invalide.');
      }
      args.push(item);
    }
  }
  const timeoutMs = Math.max(MIN_TIMEOUT, Math.min(MAX_TIMEOUT, Number(input.timeoutMs) || DEFAULT_TIMEOUT));
  // Opt-in : un hook créé reste inactif tant que l’utilisateur ne l’active pas.
  return { name, event, command, args, timeoutMs, enabled: input.enabled === true };
}

function list(dataDir) {
  return load(dataDir).hooks;
}

function create(dataDir, input = {}) {
  const store = load(dataDir);
  if (store.hooks.length >= MAX_HOOKS) throw new ValidationError(`Limite de ${MAX_HOOKS} hooks atteinte.`);
  const clean = cleanInput(input);
  const hook = {
    id: `hook-${crypto.randomBytes(4).toString('hex')}`,
    ...clean,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };
  store.hooks.push(hook);
  save(dataDir, store);
  return hook;
}

function update(dataDir, id, patch = {}) {
  const store = load(dataDir);
  const hook = store.hooks.find((row) => row.id === id);
  if (!hook) throw new ValidationError('Hook introuvable.');
  const clean = cleanInput({
    name: patch.name ?? hook.name,
    event: patch.event ?? hook.event,
    command: patch.command ?? hook.command,
    args: patch.args ?? hook.args,
    timeoutMs: patch.timeoutMs ?? hook.timeoutMs,
    enabled: patch.enabled ?? hook.enabled,
  });
  Object.assign(hook, clean, { updatedAt: new Date().toISOString() });
  save(dataDir, store);
  return hook;
}

function remove(dataDir, id) {
  const store = load(dataDir);
  const before = store.hooks.length;
  store.hooks = store.hooks.filter((row) => row.id !== id);
  if (store.hooks.length === before) throw new ValidationError('Hook introuvable.');
  save(dataDir, store);
  return { ok: true };
}

function toggle(dataDir, id, enabled) {
  return update(dataDir, id, { enabled: Boolean(enabled) });
}

function hookEnv() {
  const env = {};
  for (const key of ['PATH', 'Path', 'SystemRoot', 'SYSTEMROOT', 'TEMP', 'TMP', 'COMSPEC', 'PATHEXT']) {
    if (process.env[key] !== undefined) env[key] = process.env[key];
  }
  return env;
}

function runHook(hook, payload) {
  return new Promise((resolve) => {
    let settled = false;
    let stdout = '';
    let stderr = '';
    let child;
    const started = Date.now();
    const finish = (result) => {
      if (settled) return;
      settled = true;
      resolve({
        ...result,
        error: result.error ? redactText(result.error).slice(0, 300) : '',
        hookId: hook.id,
        hookName: hook.name,
        event: hook.event,
        durationMs: Date.now() - started,
        stdout: redactText(stdout).slice(0, MAX_OUTPUT),
        stderr: redactText(stderr).slice(0, MAX_OUTPUT),
      });
    };
    try {
      child = spawn(hook.command, hook.args || [], {
        shell: false,
        windowsHide: true,
        env: hookEnv(),
        stdio: ['pipe', 'pipe', 'pipe'],
      });
    } catch (err) {
      finish({ ok: false, blocked: false, error: String(err?.message || 'Lancement impossible.') });
      return;
    }
    const timer = setTimeout(() => {
      try {
        child.kill();
      } catch {
        // Processus déjà arrêté.
      }
      finish({ ok: false, blocked: hook.event === 'tool_before', timedOut: true, error: 'Délai du hook dépassé.' });
    }, Math.max(MIN_TIMEOUT, Math.min(MAX_TIMEOUT, Number(hook.timeoutMs) || DEFAULT_TIMEOUT)));
    child.on('error', (err) => {
      clearTimeout(timer);
      finish({ ok: false, blocked: false, error: String(err?.message || 'Erreur du hook.') });
    });
    child.stdout?.on('data', (chunk) => {
      if (stdout.length < MAX_OUTPUT) stdout += String(chunk).slice(0, MAX_OUTPUT - stdout.length);
    });
    child.stderr?.on('data', (chunk) => {
      if (stderr.length < MAX_OUTPUT) stderr += String(chunk).slice(0, MAX_OUTPUT - stderr.length);
    });
    child.on('close', (code) => {
      clearTimeout(timer);
      const ok = code === 0;
      finish({ ok, blocked: hook.event === 'tool_before' && !ok, code: Number(code) || 0 });
    });
    try {
      child.stdin?.on('error', () => {});
      child.stdin?.end(JSON.stringify(redactValue(payload || {})));
    } catch {
      // Entrée déjà fermée.
    }
  });
}

/** Exécute les hooks utilisateur actifs. Seul tool_before avec code non nul bloque l’action. */
async function runEvent(dataDir, event, payload = {}) {
  if (!EVENTS.includes(event)) return { results: [], blocked: false };
  const hooks = load(dataDir).hooks.filter((hook) => hook.enabled && hook.event === event);
  const results = [];
  if (hooks.length === 0) return { results, blocked: false };
  for (const hook of hooks.slice(0, MAX_HOOKS)) {
    const result = await runHook(hook, { event, ...payload });
    results.push(result);
    try {
      // Journalisation sans secret : sortie déjà masquée puis tronquée.
      audit.logEvent(dataDir, 'hook_result', {
        hookId: hook.id,
        hookName: hook.name,
        event,
        runId: String(payload.runId || '').slice(0, 80),
        ok: Boolean(result.ok),
        blocked: Boolean(result.blocked),
        code: Number(result.code) || 0,
        timedOut: Boolean(result.timedOut),
        durationMs: Number(result.durationMs) || 0,
        error: result.error || '',
        output: String(result.stdout || '').trim().slice(0, 200),
      });
    } catch {
      // Journal d’audit indisponible.
    }
    if (result.blocked) return { results, blocked: true };
  }
  return { results, blocked: false };
}

module.exports = {
  EVENTS,
  MAX_HOOKS,
  MIN_TIMEOUT,
  MAX_TIMEOUT,
  DEFAULT_TIMEOUT,
  fileOf,
  list,
  create,
  update,
  remove,
  toggle,
  cleanInput,
  runEvent,
};
