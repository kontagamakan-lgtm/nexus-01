const fs = require('node:fs');
const path = require('node:path');
const { redactText } = require('./security.cjs');

function fileOf(dataDir) {
  return path.join(path.resolve(dataDir), 'notifications.json');
}

function load(dataDir) {
  try {
    const parsed = JSON.parse(fs.readFileSync(fileOf(dataDir), 'utf8'));
    return Array.isArray(parsed?.items) ? parsed.items : [];
  } catch {
    return [];
  }
}

function save(dataDir, items) {
  const file = fileOf(dataDir);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const tmp = `${file}.tmp-${process.pid}`;
  fs.writeFileSync(tmp, JSON.stringify({ version: 1, items: items.slice(-100) }, null, 2), 'utf8');
  fs.renameSync(tmp, file);
}

function createNotifier(options = {}) {
  const dataDir = path.resolve(options.dataDir || process.cwd());
  const sendDesktop = options.sendDesktop || ((title, body) => {
    if (typeof options.Notification === 'function') {
      const notification = new options.Notification({ title, body });
      notification.show();
      return true;
    }
    return false;
  });
  const broadcast = typeof options.broadcast === 'function' ? options.broadcast : () => {};

  function notify({ title, body = '', level = 'info', source = 'agent', desktop = true, settings = {} } = {}) {
    const item = {
      id: `notif-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
      title: redactText(String(title || 'NEXUS-01').slice(0, 160)),
      body: redactText(String(body || '').slice(0, 1000)),
      level: ['info', 'success', 'warning', 'error'].includes(level) ? level : 'info',
      source: String(source || 'agent').slice(0, 60),
      createdAt: new Date().toISOString(),
      desktop: false,
    };
    if (desktop && settings.notifyDesktop !== false) {
      try {
        item.desktop = Boolean(sendDesktop(item.title, item.body));
      } catch {
        item.desktop = false;
      }
    }
    try {
      save(dataDir, [...load(dataDir), item]);
    } catch {
      // Une notification ne bloque jamais l'application.
    }
    try {
      broadcast('notify:event', item);
    } catch {
      // Interface absente.
    }
    return item;
  }

  function list(limit = 50) {
    return load(dataDir).slice(-Math.max(1, limit)).reverse();
  }

  return { notify, list };
}

module.exports = { createNotifier, load, fileOf };
