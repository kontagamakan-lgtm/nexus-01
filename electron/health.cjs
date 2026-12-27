const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const backup = require('./backup.cjs');
const autoBackup = require('./auto-backup.cjs');
const browserJournal = require('./browser-journal.cjs');
const { parseAllowedDomains } = require('./browser-tools.cjs');
const { redactText } = require('./security.cjs');

const TEST_WEB_URL = 'https://example.com/';
const SENSITIVE_KEY = /(api[_-]?key|apikey|cipher|secret|password|token|authorization|cookie)/i;

function splitDomains(value) {
  return parseAllowedDomains(value);
}

function safeValue(value, depth = 0) {
  if (depth > 8) return '[borné]';
  if (typeof value === 'string') return redactText(value).slice(0, 1200);
  if (Array.isArray(value)) return value.slice(0, 80).map((item) => safeValue(item, depth + 1));
  if (value && typeof value === 'object') {
    const out = {};
    for (const [key, item] of Object.entries(value)) {
      if (SENSITIVE_KEY.test(key)) continue;
      out[key] = safeValue(item, depth + 1);
    }
    return out;
  }
  return value;
}

function createHealth(options = {}) {
  const dataDir = path.resolve(options.dataDir || process.cwd());
  const getSettings = typeof options.getSettings === 'function' ? options.getSettings : () => options.settings || {};
  const listModels = typeof options.listModels === 'function' ? options.listModels : () => [];
  const appVersion = typeof options.appVersion === 'function'
    ? options.appVersion
    : () => String(options.version || '');
  const fetchImpl = options.fetchImpl || globalThis.fetch;
  const BrowserWindow = options.BrowserWindow;

  function status() {
    const settings = getSettings();
    const models = (listModels() || [])
      .filter((row) => row && row.status === 'active')
      .map((row) => ({
        id: String(row.id || ''),
        name: String(row.name || row.api_model || ''),
        api_model: String(row.api_model || ''),
        provider: String(row.provider || ''),
      }));
    const backupStatus = autoBackup.status(dataDir, settings);
    const journal = browserJournal.list(dataDir, 1);
    return {
      version: appVersion(),
      platform: process.platform,
      arch: process.arch,
      activeModels: models,
      allowedRoot: String(settings.allowedRoot || ''),
      allowedDomains: splitDomains(settings.browserAllowedDomains),
      browserEnabled: settings.browserEnabled === true,
      webEnabled: settings.webEnabled === true,
      shellEnabled: settings.shellEnabled === true,
      autonomyMode: settings.autonomyMode === true,
      autonomyAllowDangerous: settings.autonomyAllowDangerous === true,
      autoBackup: {
        enabled: backupStatus.enabled,
        intervalHours: backupStatus.intervalHours,
        keep: backupStatus.keep,
        lastSuccessAt: backupStatus.lastSuccessAt,
        lastRunAt: backupStatus.lastRunAt,
        lastBackup: backupStatus.lastBackup,
        lastError: backupStatus.lastError,
        lastDrill: backupStatus.lastDrill,
        nextDueAt: backupStatus.nextDueAt,
      },
      lastBackupTest: backupStatus.lastDrill,
      lastBackup: backup.list(dataDir)[0] || null,
      browserJournal: { total: journal.total, lastAt: journal.entries[0]?.at || '' },
      storageSealed: require('./artifacts.cjs').isSealedMode(),
    };
  }

  async function testWrite() {
    const settings = getSettings();
    const base = String(settings.allowedRoot || '').trim() || dataDir;
    const file = path.join(base, `nexus-test-${process.pid}-${crypto.randomBytes(4).toString('hex')}.tmp`);
    try {
      fs.mkdirSync(base, { recursive: true });
      const token = `nexus-${Date.now()}`;
      fs.writeFileSync(file, token, 'utf8');
      const read = fs.readFileSync(file, 'utf8');
      fs.unlinkSync(file);
      if (read !== token) return { ok: false, label: 'Écriture', detail: 'Lecture différente après écriture.' };
      return { ok: true, label: 'Écriture', detail: `Écriture et suppression vérifiées dans ${base}.` };
    } catch (err) {
      try {
        fs.rmSync(file, { force: true });
      } catch {
        // Fichier temporaire déjà absent.
      }
      return { ok: false, label: 'Écriture', detail: String(err?.message || 'Écriture impossible.').slice(0, 240) };
    }
  }

  async function testWeb() {
    if (typeof fetchImpl !== 'function') return { ok: false, label: 'Web', detail: 'Client HTTP indisponible.' };
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 8000);
      try {
        const response = await fetchImpl(TEST_WEB_URL, { method: 'GET', signal: controller.signal });
        return {
          ok: response.status < 500,
          label: 'Web',
          detail: `Connexion HTTPS vérifiée (example.com, code ${response.status}).`,
        };
      } finally {
        clearTimeout(timer);
      }
    } catch (err) {
      return { ok: false, label: 'Web', detail: `Connexion web impossible : ${String(err?.message || 'erreur réseau').slice(0, 200)}` };
    }
  }

  async function testBrowser() {
    const settings = getSettings();
    if (!settings.browserEnabled) return { ok: false, label: 'Navigateur', detail: 'Le navigateur intégré est désactivé dans les réglages.' };
    if (typeof BrowserWindow !== 'function') return { ok: false, label: 'Navigateur', detail: 'Navigateur intégré indisponible.' };
    let win;
    try {
      win = new BrowserWindow({
        show: false,
        width: 400,
        height: 300,
        webPreferences: {
          contextIsolation: true,
          nodeIntegration: false,
          sandbox: true,
          webSecurity: true,
          partition: 'persist:nexus-browser',
        },
      });
      await win.loadURL('about:blank');
      const value = await win.webContents.executeJavaScript('1 + 1', true);
      if (Number(value) !== 2) throw new Error('Script de contrôle invalide.');
      return { ok: true, label: 'Navigateur', detail: 'Navigateur intégré créé, page blanche chargée et script vérifié.' };
    } catch (err) {
      return { ok: false, label: 'Navigateur', detail: `Navigateur en échec : ${String(err?.message || 'erreur').slice(0, 200)}` };
    } finally {
      try {
        if (win && !win.isDestroyed?.()) win.destroy();
      } catch {
        // Fenêtre déjà fermée.
      }
    }
  }

  async function runTest(kind = 'all') {
    const which = ['write', 'web', 'browser'].includes(kind) ? [kind] : ['write', 'web', 'browser'];
    const results = {};
    for (const name of which) {
      if (name === 'write') results.write = await testWrite();
      else if (name === 'web') results.web = await testWeb();
      else results.browser = await testBrowser();
    }
    return { at: new Date().toISOString(), ok: Object.values(results).every((row) => row.ok), results };
  }

  function diagnostic() {
    const settings = getSettings();
    const raw = {
      generatedAt: new Date().toISOString(),
      app: { version: appVersion(), platform: process.platform, arch: process.arch, electron: process.versions?.electron || '', node: process.versions?.node || '' },
      health: status(),
      settings: {
        baseUrl: settings.baseUrl || '',
        allowNoKey: settings.allowNoKey === true,
        hasKey: Boolean(settings.apiKey),
        providerCount: Array.isArray(settings.providers) ? settings.providers.length : 0,
        allowedRoot: settings.allowedRoot || '',
        allowedDomains: splitDomains(settings.browserAllowedDomains),
        browserEnabled: settings.browserEnabled === true,
        webEnabled: settings.webEnabled === true,
        shellEnabled: settings.shellEnabled === true,
        autonomyMode: settings.autonomyMode === true,
        autonomyAllowDangerous: settings.autonomyAllowDangerous === true,
        agentModel: settings.agentModel || '',
        agentMaxSteps: Number(settings.agentMaxSteps) || 0,
        weeklyBudgetUsd: Number(settings.weeklyBudgetUsd) || 0,
        monthlyBudgetUsd: Number(settings.monthlyBudgetUsd) || 0,
        autoBackupEnabled: settings.autoBackupEnabled !== false,
        autoBackupIntervalHours: Number(settings.autoBackupIntervalHours) || 24,
        obsidianEnabled: settings.obsidianEnabled === true,
      },
      models: (listModels() || []).map((row) => ({
        name: row.name || '',
        api_model: row.api_model || '',
        provider: row.provider || '',
        status: row.status || '',
      })),
      backups: autoBackup.status(dataDir, settings),
    };
    return safeValue(raw);
  }

  async function exportDiagnosticText() {
    return JSON.stringify(diagnostic(), null, 2);
  }

  return { status, testWrite, testWeb, testBrowser, test: runTest, diagnostic, exportDiagnosticText };
}

module.exports = { createHealth, safeValue, TEST_WEB_URL };
