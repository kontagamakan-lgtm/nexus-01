const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { ValidationError } = require('./errors.cjs');

const TYPES = ['once', 'daily', 'weekly', 'interval'];

function fileOf(dataDir) {
  return path.join(path.resolve(dataDir), 'schedules.json');
}

function emptyStore() {
  return { version: 1, tasks: [] };
}

function load(dataDir) {
  try {
    const parsed = JSON.parse(fs.readFileSync(fileOf(dataDir), 'utf8'));
    return { version: 1, tasks: Array.isArray(parsed.tasks) ? parsed.tasks : [] };
  } catch {
    return emptyStore();
  }
}

function save(dataDir, store) {
  const file = fileOf(dataDir);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const tmp = `${file}.tmp-${process.pid}`;
  fs.writeFileSync(tmp, JSON.stringify(store, null, 2), 'utf8');
  fs.renameSync(tmp, file);
}

function parseClock(value, fallback = '09:00') {
  const raw = String(value || fallback).trim();
  const match = raw.match(/^(\d{1,2}):(\d{2})$/);
  if (!match) return { hour: 9, minute: 0 };
  const hour = Math.max(0, Math.min(23, Number(match[1])));
  const minute = Math.max(0, Math.min(59, Number(match[2])));
  return { hour, minute };
}

function cleanDays(value) {
  const list = Array.isArray(value) ? value : String(value || '').split(/[,\s]+/);
  const days = [...new Set(list.map((item) => Number(item)).filter((day) => Number.isInteger(day) && day >= 0 && day <= 6))];
  return days.length ? days : [1];
}

function computeNextRun(task, from = new Date()) {
  const base = new Date(from);
  if (Number.isNaN(base.getTime())) return '';
  const type = task?.type || 'daily';
  if (type === 'interval') {
    const minutes = Math.max(5, Math.min(10080, Math.round(Number(task.intervalMinutes) || 60)));
    return new Date(base.getTime() + minutes * 60000).toISOString();
  }
  if (type === 'once') {
    const date = new Date(task.at || '');
    if (Number.isNaN(date.getTime())) return '';
    return date.getTime() > base.getTime() ? date.toISOString() : '';
  }
  const { hour, minute } = parseClock(task.time, '09:00');
  if (type === 'weekly') {
    const days = cleanDays(task.days);
    for (let offset = 0; offset <= 8; offset += 1) {
      const candidate = new Date(base.getFullYear(), base.getMonth(), base.getDate() + offset, hour, minute, 0, 0);
      if (candidate.getTime() > base.getTime() && days.includes(candidate.getDay())) return candidate.toISOString();
    }
    return '';
  }
  const candidate = new Date(base.getFullYear(), base.getMonth(), base.getDate(), hour, minute, 0, 0);
  if (candidate.getTime() <= base.getTime()) candidate.setDate(candidate.getDate() + 1);
  return candidate.toISOString();
}

function cleanTaskInput(input = {}, previous = null) {
  const prompt = String(input.prompt ?? previous?.prompt ?? '').trim();
  if (!prompt) throw new ValidationError('La demande de la tâche planifiée est obligatoire.');
  if (prompt.length > 8000) throw new ValidationError('La demande dépasse 8000 caractères.');
  const title = String(input.title ?? previous?.title ?? '').trim().slice(0, 120) || prompt.replace(/\s+/g, ' ').slice(0, 60);
  const type = TYPES.includes(input.type) ? input.type : previous?.type || 'daily';
  const clean = {
    title,
    prompt,
    type,
    time: String(input.time ?? previous?.time ?? '09:00').slice(0, 5),
    days: cleanDays(input.days ?? previous?.days),
    intervalMinutes: Math.max(5, Math.min(10080, Math.round(Number(input.intervalMinutes ?? previous?.intervalMinutes) || 60))),
    at: String(input.at ?? previous?.at ?? '').slice(0, 40),
    autonomous: Boolean(input.autonomous ?? previous?.autonomous ?? true),
    model: String(input.model ?? previous?.model ?? '').slice(0, 120),
    enabled: Boolean(input.enabled ?? previous?.enabled ?? true),
  };
  if ((clean.type === 'daily' || clean.type === 'weekly') && !/^\d{1,2}:\d{2}$/.test(clean.time)) {
    throw new ValidationError('Heure invalide (format HH:MM).');
  }
  if (clean.type === 'once') {
    const date = new Date(clean.at);
    if (Number.isNaN(date.getTime())) throw new ValidationError('Date de tâche unique invalide.');
    clean.at = date.toISOString();
  }
  return clean;
}

function create(dataDir, input = {}) {
  const store = load(dataDir);
  const clean = cleanTaskInput(input);
  const now = new Date().toISOString();
  const task = {
    id: `sched-${Date.now().toString(36)}-${crypto.randomBytes(3).toString('hex')}`,
    ...clean,
    nextRunAt: clean.enabled ? computeNextRun(clean, new Date()) : '',
    lastRunAt: '',
    lastStatus: '',
    lastResult: '',
    createdAt: now,
    updatedAt: now,
  };
  store.tasks.push(task);
  save(dataDir, store);
  return task;
}

function update(dataDir, id, patch = {}) {
  const store = load(dataDir);
  const index = store.tasks.findIndex((task) => task.id === id);
  if (index === -1) throw new ValidationError('Tâche planifiée introuvable.');
  const previous = store.tasks[index];
  const clean = cleanTaskInput({ ...previous, ...patch }, previous);
  const task = {
    ...previous,
    ...clean,
    nextRunAt: clean.enabled ? computeNextRun(clean, new Date()) : '',
    updatedAt: new Date().toISOString(),
  };
  store.tasks[index] = task;
  save(dataDir, store);
  return task;
}

function remove(dataDir, id) {
  const store = load(dataDir);
  const next = store.tasks.filter((task) => task.id !== id);
  if (next.length === store.tasks.length) throw new ValidationError('Tâche planifiée introuvable.');
  save(dataDir, { ...store, tasks: next });
  return { ok: true };
}

function list(dataDir) {
  return load(dataDir).tasks.slice().sort((a, b) => String(a.nextRunAt || '9999').localeCompare(String(b.nextRunAt || '9999')));
}

function toggle(dataDir, id, enabled) {
  return update(dataDir, id, { enabled: Boolean(enabled) });
}

async function tick(dataDir, now = new Date(), runTask = null) {
  const store = load(dataDir);
  const stamp = new Date(now).toISOString();
  const due = store.tasks.filter((task) => task.enabled && task.nextRunAt && Date.parse(task.nextRunAt) <= Date.parse(stamp));
  const results = [];
  for (const task of due) {
    const next = task.type === 'once' ? '' : computeNextRun(task, new Date(now));
    task.lastRunAt = stamp;
    task.lastStatus = 'running';
    task.nextRunAt = next;
    if (task.type === 'once') task.enabled = false;
    task.updatedAt = stamp;
    save(dataDir, store);
    if (typeof runTask !== 'function') {
      results.push({ task, skipped: true });
      continue;
    }
    try {
      const outcome = await runTask(task);
      task.lastStatus = 'ok';
      task.lastResult = String(outcome?.reply || outcome?.summary || 'Terminé.').slice(0, 500);
    } catch (err) {
      task.lastStatus = 'error';
      task.lastResult = String(err?.message || 'Erreur.').slice(0, 500);
    }
    task.updatedAt = new Date().toISOString();
    save(dataDir, store);
    results.push({ task, outcome: task.lastStatus });
  }
  return results;
}

module.exports = { fileOf, load, save, create, update, remove, list, toggle, tick, computeNextRun, TYPES };
