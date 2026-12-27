const fs = require('node:fs');
const path = require('node:path');
const { ValidationError } = require('./errors.cjs');
const artifacts = require('./artifacts.cjs');
const backup = require('./backup.cjs');

const FILE_NAME = 'backup-status.json';
const KEEP_LATEST = 3;
const MAX_HISTORY = 20;

function fileOf(dataDir) {
  return path.join(path.resolve(dataDir || '.'), FILE_NAME);
}

function defaults() {
  return {
    version: 1,
    enabled: true,
    intervalHours: 24,
    keep: KEEP_LATEST,
    lastRunAt: '',
    lastSuccessAt: '',
    lastBackup: '',
    lastError: '',
    lastDrill: null,
    history: [],
  };
}

function load(dataDir) {
  const base = defaults();
  try {
    const parsed = JSON.parse(artifacts.readText(fileOf(dataDir)));
    if (!parsed || typeof parsed !== 'object') return base;
    return {
      ...base,
      enabled: parsed.enabled !== false,
      intervalHours: Math.max(1, Math.min(168, Number(parsed.intervalHours) || 24)),
      keep: KEEP_LATEST,
      lastRunAt: String(parsed.lastRunAt || ''),
      lastSuccessAt: String(parsed.lastSuccessAt || ''),
      lastBackup: String(parsed.lastBackup || ''),
      lastError: String(parsed.lastError || '').slice(0, 400),
      lastDrill: parsed.lastDrill && typeof parsed.lastDrill === 'object' ? parsed.lastDrill : null,
      history: Array.isArray(parsed.history) ? parsed.history.slice(0, MAX_HISTORY) : [],
    };
  } catch {
    return base;
  }
}

function save(dataDir, status) {
  status.history = Array.isArray(status.history) ? status.history.slice(0, MAX_HISTORY) : [];
  artifacts.writeText(fileOf(dataDir), JSON.stringify(status, null, 2));
  return status;
}

function status(dataDir, settings = {}) {
  const current = load(dataDir);
  const enabled = settings.autoBackupEnabled !== undefined ? settings.autoBackupEnabled !== false : current.enabled;
  const intervalHours = settings.autoBackupIntervalHours !== undefined
    ? Math.max(1, Math.min(168, Number(settings.autoBackupIntervalHours) || 24))
    : current.intervalHours;
  const last = Date.parse(current.lastSuccessAt || current.lastRunAt || '') || 0;
  return {
    ...current,
    enabled,
    intervalHours,
    keep: KEEP_LATEST,
    nextDueAt: enabled ? new Date((last || Date.now()) + intervalHours * 3600000).toISOString() : '',
  };
}

function recordDrill(dataDir, name, result) {
  const current = load(dataDir);
  const at = new Date().toISOString();
  current.lastDrill = {
    at,
    name: String(name || ''),
    ok: Boolean(result?.ok),
    checked: Number(result?.checked) || 0,
    problems: Array.isArray(result?.problems) ? result.problems.slice(0, 10) : [],
  };
  current.lastBackup = String(name || current.lastBackup || '');
  save(dataDir, current);
  return current;
}

function prune(dataDir, keep = KEEP_LATEST) {
  const rows = backup.list(dataDir);
  const removed = [];
  for (const row of rows.slice(Math.max(1, keep))) {
    const dir = path.join(backup.backupsDir(path.resolve(dataDir)), row.name);
    try {
      if (path.dirname(path.resolve(dir)) !== path.resolve(backup.backupsDir(path.resolve(dataDir)))) continue;
      fs.rmSync(dir, { recursive: true, force: true });
      removed.push(row.name);
    } catch {
      // Une ancienne sauvegarde non supprimée ne bloque pas la rotation.
    }
  }
  return removed;
}

function createAutoBackup(options = {}) {
  const dataDir = path.resolve(options.dataDir || process.cwd());
  const getSettings = typeof options.getSettings === 'function' ? options.getSettings : () => options.settings || {};
  const notify = typeof options.notify === 'function' ? options.notify : null;
  const log = options.log || null;
  const getBrainDir = typeof options.getBrainDir === 'function' ? options.getBrainDir : () => '';
  const flush = typeof options.flush === 'function' ? options.flush : async () => {};
  const backupModule = options.backup || backup;
  let running = false;

  async function runNow(reason = 'auto') {
    if (running) return { ok: false, busy: true, error: 'Sauvegarde automatique déjà en cours.' };
    running = true;
    const at = new Date().toISOString();
    const current = load(dataDir);
    try {
      await flush();
      const created = backupModule.create(dataDir, { brainDir: getBrainDir() });
      const drill = await backupModule.drill(dataDir, created.name);
      if (!drill.ok) {
        throw new ValidationError(`Test de restauration en échec : ${(drill.problems || []).slice(0, 3).join(' ')}`);
      }
      const removed = prune(dataDir, KEEP_LATEST);
      const next = {
        ...current,
        lastRunAt: at,
        lastSuccessAt: at,
        lastBackup: created.name,
        lastError: '',
        lastDrill: {
          at,
          name: created.name,
          ok: true,
          checked: Number(drill.checked) || 0,
          problems: [],
        },
        history: [
          { at, reason, ok: true, name: created.name, files: created.files, bytes: created.bytes, removed: removed.length },
          ...current.history,
        ].slice(0, MAX_HISTORY),
      };
      save(dataDir, next);
      if (typeof options.onStatus === 'function') options.onStatus(status(dataDir, getSettings()));
      return { ok: true, name: created.name, files: created.files, bytes: created.bytes, drill, removed };
    } catch (err) {
      const message = String(err?.message || 'Erreur inconnue').slice(0, 400);
      const next = {
        ...current,
        lastRunAt: at,
        lastError: message,
        history: [{ at, reason, ok: false, error: message }, ...current.history].slice(0, MAX_HISTORY),
      };
      try {
        save(dataDir, next);
      } catch {
        // Statut non enregistré : le journal garde la trace.
      }
      if (typeof options.onStatus === 'function') {
        try {
          options.onStatus(status(dataDir, getSettings()));
        } catch {
          // Notification de statut facultative.
        }
      }
      if (notify) {
        try {
          notify({
            title: 'NEXUS-01 : sauvegarde automatique en échec',
            body: message,
            level: 'error',
            source: 'backup',
            settings: getSettings(),
          });
        } catch {
          // Notification non bloquante.
        }
      }
      if (log?.warn) log.warn('Sauvegarde automatique en échec', { message });
      return { ok: false, error: message };
    } finally {
      running = false;
    }
  }

  async function tick(now = new Date()) {
    const settings = getSettings();
    if (settings.autoBackupEnabled === false) return { ok: true, skipped: 'disabled' };
    const current = status(dataDir, settings);
    if (!current.enabled) return { ok: true, skipped: 'disabled' };
    const last = Date.parse(current.lastRunAt || '') || 0;
    const due = !last || now.getTime() - last >= current.intervalHours * 3600000;
    if (!due) return { ok: true, skipped: 'not_due', nextDueAt: current.nextDueAt };
    return runNow('auto');
  }

  return {
    status: () => status(dataDir, getSettings()),
    recordDrill: (name, result) => recordDrill(dataDir, name, result),
    runNow,
    tick,
    waitForIdle: async () => {
      const deadline = Date.now() + 10000;
      while (running && Date.now() < deadline) await new Promise((resolve) => setTimeout(resolve, 20));
      return { ok: !running };
    },
  };
}

module.exports = {
  FILE_NAME,
  KEEP_LATEST,
  fileOf,
  load,
  save,
  status,
  recordDrill,
  prune,
  createAutoBackup,
};
