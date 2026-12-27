const fs = require('node:fs');
const dns = require('node:dns');
const path = require('node:path');
const { ValidationError } = require('./errors.cjs');
const { redactText } = require('./security.cjs');
const { isPrivateHost } = require('./paths.cjs');
const artifacts = require('./artifacts.cjs');
const browserJournal = require('./browser-journal.cjs');
const { hardenSession } = require('./window-security.cjs');

function parseAllowedDomains(input) {
  const raw = Array.isArray(input) ? input : String(input || '').split(/[\s,;]+/);
  return raw
    .map((item) => String(item || '').trim().toLowerCase().replace(/^https?:\/\//, '').replace(/\/.*$/, '').replace(/^\*\./, '').replace(/\.$/, ''))
    .filter(Boolean);
}

function domainAllowed(hostname, allowed) {
  const host = String(hostname || '').toLowerCase().replace(/\.$/, '');
  if (!host) return false;
  if (allowed.includes('*')) return true;
  return allowed.some((domain) => host === domain || host.endsWith(`.${domain}`));
}

/** Verifie aussi l'adresse reelle : bloque le DNS rebinding vers le reseau local. */
async function assertPublicResolution(url, allowed) {
  const host = String(url.hostname || '').toLowerCase();
  if (allowed.includes(host)) return;
  if (isPrivateHost(host)) throw new ValidationError('Adresse locale refusée.');
  let rows = [];
  try {
    rows = await dns.promises.lookup(host, { all: true, verbatim: true });
  } catch {
    // Nom non resolu : la navigation echouera d'elle-meme.
    return;
  }
  for (const row of rows) {
    if (isPrivateHost(row.address)) {
      throw new ValidationError(`Adresse interne refusée : ${host}`);
    }
  }
}

function validateBrowserUrl(raw, settings) {
  let url;
  try {
    url = new URL(String(raw || '').trim());
  } catch {
    throw new ValidationError('Adresse de navigateur invalide.');
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') throw new ValidationError('Seules les adresses http et https sont acceptées.');
  const allowed = parseAllowedDomains(settings?.browserAllowedDomains);
  if (allowed.length === 0) throw new ValidationError('Aucun domaine autorisé. Ajoutez des domaines dans les réglages.');
  if (!allowed.includes('*') && !domainAllowed(url.hostname, allowed)) throw new ValidationError(`Domaine non autorisé : ${url.hostname}`);
  if (isPrivateHost(url.hostname) && !allowed.includes(url.hostname)) throw new ValidationError('Adresse locale refusée.');
  return url;
}

function isTransientCaptureError(err) {
  return /UnknownVizError|display surface not available/i.test(String(err?.message || err || ''));
}

/** Sur Windows, une fenetre cachee peut refuser la premiere capture avant son premier rendu. */
async function capturePageWithRetry(webContents) {
  for (let attempt = 0; ; attempt += 1) {
    try {
      return await webContents.capturePage();
    } catch (err) {
      if (!isTransientCaptureError(err) || attempt >= 2) throw err;
      await new Promise((resolve) => setTimeout(resolve, 100 * (attempt + 1)));
    }
  }
}

const READ_SCRIPT = `(() => {
  const clean = (value) => String(value || '').replace(/[\\t ]+/g, ' ').replace(/\\n{3,}/g, '\\n\\n').trim();
  const links = [];
  for (const a of Array.from(document.querySelectorAll('a[href]'))) {
    const href = a.href || '';
    if (!href || links.length >= 80) continue;
    links.push({ text: clean(a.innerText || a.getAttribute('aria-label') || '').slice(0, 140), href });
  }
  const inputs = [];
  for (const el of Array.from(document.querySelectorAll('input, textarea, select'))) {
    if (inputs.length >= 40) break;
    inputs.push({
      tag: el.tagName.toLowerCase(),
      type: el.getAttribute('type') || '',
      name: el.getAttribute('name') || '',
      id: el.id || '',
      placeholder: el.getAttribute('placeholder') || '',
    });
  }
  const text = clean(document.body ? document.body.innerText : '');
  return { title: document.title || '', url: location.href, text: text.slice(0, 12000), links, inputs };
})()`;

function createBrowserTools(options = {}) {
  const { BrowserWindow } = options;
  const getSettings = options.getSettings || (() => ({}));
  const dataDir = path.resolve(options.dataDir || process.cwd());
  const shotsDir = path.join(dataDir, 'browser-shots');
  let win = null;
  let lastBlocked = '';

  function destroyWindow() {
    if (!win) return false;
    try {
      if (!win.isDestroyed || !win.isDestroyed()) win.destroy();
    } catch {
      // Fenêtre déjà fermée.
    }
    win = null;
    return true;
  }

  function guardUrl(raw) {
    let parsed;
    try {
      parsed = new URL(raw);
    } catch {
      return false;
    }
    const allowed = parseAllowedDomains(getSettings().browserAllowedDomains);
    if (!domainAllowed(parsed.hostname, allowed)) return false;
    if (isPrivateHost(parsed.hostname) && !allowed.includes(parsed.hostname)) return false;
    return true;
  }

  function ensureWindow() {
    if (typeof BrowserWindow !== 'function') throw new ValidationError('Le navigateur intégré n’est pas disponible.');
    destroyWindow();
    const child = new BrowserWindow({
      show: false,
      width: 1024,
      height: 768,
      webPreferences: {
        partition: options.partition || 'persist:nexus-browser',
        contextIsolation: true,
        nodeIntegration: false,
        sandbox: true,
        webSecurity: true,
        webviewTag: false,
        allowRunningInsecureContent: false,
        nodeIntegrationInWorker: false,
        nodeIntegrationInSubFrames: false,
      },
    });
    if (child.webContents.session) hardenSession(child.webContents.session);
    child.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
    const block = (event, targetUrl) => {
      if (!guardUrl(targetUrl)) {
        try {
          lastBlocked = new URL(targetUrl).hostname;
        } catch {
          lastBlocked = 'adresse invalide';
        }
        browserJournal.record(dataDir, { url: targetUrl, action: 'blocked' });
        event.preventDefault();
      }
    };
    child.webContents.on('will-navigate', block);
    child.webContents.on('will-redirect', block);
    win = child;
    return child;
  }

  function settings() {
    const current = getSettings() || {};
    if (!current.browserEnabled) throw new ValidationError('Le navigateur intégré est désactivé dans les réglages.');
    return current;
  }

  function requirePage() {
    settings();
    if (!win || (typeof win.isDestroyed === 'function' && win.isDestroyed())) {
      win = null;
      throw new ValidationError('Aucune page ouverte dans le navigateur intégré.');
    }
    return win;
  }

  async function load(child, url) {
    let timer;
    const timeout = new Promise((_resolve, reject) => {
      timer = setTimeout(() => reject(new ValidationError('Délai dépassé pour cette page (20 s).')), 20000);
    });
    try {
      await Promise.race([child.loadURL(url), timeout]);
    } catch (err) {
      if (err instanceof ValidationError) throw err;
      throw new ValidationError(`Navigation impossible : ${String(err?.message || 'erreur').slice(0, 140)}`);
    } finally {
      clearTimeout(timer);
    }
  }

  async function readData(child) {
    let data;
    try {
      data = await child.webContents.executeJavaScript(READ_SCRIPT, true);
    } catch (err) {
      throw new ValidationError(`Lecture de la page impossible : ${String(err?.message || 'erreur').slice(0, 120)}`);
    }
    const url = String(data?.url || child.webContents.getURL?.() || '');
    let host = '';
    try {
      host = new URL(url).hostname;
    } catch {
      host = '';
    }
    const allowed = parseAllowedDomains(getSettings().browserAllowedDomains);
    if (host && !domainAllowed(host, allowed)) throw new ValidationError('La page a quitté les domaines autorisés.');
    const links = (Array.isArray(data?.links) ? data.links : []).map((link) => {
      let linkHost = '';
      try {
        linkHost = new URL(link.href).hostname;
      } catch {
        linkHost = '';
      }
      return { ...link, allowed: Boolean(linkHost) && domainAllowed(linkHost, allowed) };
    });
    return {
      url,
      title: redactText(String(data?.title || '').slice(0, 200)),
      text: redactText(String(data?.text || '').slice(0, 12000)),
      links: links.slice(0, 80),
      inputs: Array.isArray(data?.inputs) ? data.inputs.slice(0, 40) : [],
    };
  }

  const tools = [
    {
      name: 'browser_open',
      description: 'Ouvre une page dans le navigateur intégré caché, sur les domaines autorisés uniquement.',
      parameters: {
        type: 'object', additionalProperties: false, required: ['url'],
        properties: { url: { type: 'string', maxLength: 1000 }, maxChars: { type: 'integer', minimum: 500, maximum: 12000 } },
      },
      readOnly: false, dangerous: false, sensitive: false, network: true, replay: false, scope: 'browser',
      async execute(args) {
        const current = settings();
        const parsed = validateBrowserUrl(args.url, current);
        await assertPublicResolution(parsed, parseAllowedDomains(current.browserAllowedDomains));
        const url = parsed.toString();
        lastBlocked = '';
        const child = ensureWindow();
        await load(child, url);
        const page = await readData(child);
        browserJournal.record(dataDir, { url: page.url, title: page.title, action: 'open' });
        if (args.maxChars) page.text = page.text.slice(0, Math.max(500, Math.min(12000, Number(args.maxChars))));
        return { url: page.url, title: page.title, text: page.text.slice(0, 3000), links: page.links.slice(0, 30), inputs: page.inputs, blockedDomain: lastBlocked };
      },
    },
    {
      name: 'browser_text',
      description: 'Relit le texte de la page actuellement ouverte dans le navigateur intégré.',
      parameters: {
        type: 'object', additionalProperties: false,
        properties: { maxChars: { type: 'integer', minimum: 200, maximum: 12000 } },
      },
      readOnly: true, dangerous: false, sensitive: false, network: false, replay: false, scope: 'browser',
      async execute(args) {
        const page = await readData(requirePage());
        const limit = Math.max(200, Math.min(12000, Number(args.maxChars) || 8000));
        return { url: page.url, title: page.title, text: page.text.slice(0, limit), truncated: page.text.length > limit };
      },
    },
    {
      name: 'browser_extract_links',
      description: 'Liste les liens et champs de formulaire de la page ouverte.',
      parameters: { type: 'object', additionalProperties: false, properties: {} },
      readOnly: true, dangerous: false, sensitive: false, network: false, replay: false, scope: 'browser',
      async execute() {
        const page = await readData(requirePage());
        return { url: page.url, links: page.links, inputs: page.inputs };
      },
    },
    {
      name: 'browser_screenshot',
      description: 'Prend une capture chiffrée de la page ouverte et l’enregistre dans le dossier de données.',
      parameters: { type: 'object', additionalProperties: false, properties: {} },
      readOnly: true, dangerous: false, sensitive: false, network: false, replay: false, scope: 'browser',
      async execute() {
        const child = requirePage();
        if (typeof child.webContents.capturePage !== 'function') throw new ValidationError('Capture indisponible dans ce navigateur.');
        const image = await capturePageWithRetry(child.webContents);
        fs.mkdirSync(shotsDir, { recursive: true });
        const file = path.join(shotsDir, `capture-${Date.now()}.png`);
        artifacts.writeBuffer(file, image.toPNG());
        return { file, bytes: fs.statSync(file).size };
      },
    },
    {
      name: 'browser_click',
      description: 'Clique sur un lien autorisé de la page ouverte (index de browser_extract_links) ou sur un sélecteur CSS.',
      parameters: {
        type: 'object', additionalProperties: false,
        properties: { index: { type: 'integer', minimum: 0, maximum: 79 }, selector: { type: 'string', maxLength: 300 } },
      },
      readOnly: false, dangerous: false, sensitive: false, network: false, replay: false, scope: 'browser',
      async execute(args) {
        const child = requirePage();
        if (args.selector) {
          const selector = String(args.selector);
          try {
            await child.webContents.executeJavaScript(
              '(() => { const el = document.querySelector(' + JSON.stringify(selector) + '); if (!el) return false; el.click(); return true; })()',
              true,
            );
          } catch (err) {
            throw new ValidationError(`Clic impossible : ${String(err?.message || 'erreur').slice(0, 120)}`);
          }
          await new Promise((resolve) => setTimeout(resolve, 1200));
          const page = await readData(child);
          browserJournal.record(dataDir, { url: page.url, title: page.title, action: 'click' });
          return { url: page.url, title: page.title, text: page.text.slice(0, 2500) };
        }
        if (args.index === undefined) throw new ValidationError('Indiquez un index de lien ou un sélecteur CSS.');
        const before = await readData(child);
        const link = before.links[Number(args.index)];
        if (!link) throw new ValidationError('Lien introuvable à cet index.');
        const target = validateBrowserUrl(link.href, getSettings());
        if (!link.allowed) throw new ValidationError(`Lien hors domaines autorisés : ${target.hostname}`);
        await assertPublicResolution(target, parseAllowedDomains(getSettings().browserAllowedDomains));
        try {
          await child.webContents.executeJavaScript('window.location.assign(' + JSON.stringify(target.toString()) + ')', true);
        } catch (err) {
          throw new ValidationError(`Clic impossible : ${String(err?.message || 'erreur').slice(0, 120)}`);
        }
        await new Promise((resolve) => setTimeout(resolve, 1200));
        const page = await readData(child);
        browserJournal.record(dataDir, { url: page.url, title: page.title, action: 'click' });
        return { url: page.url, title: page.title, text: page.text.slice(0, 2500) };
      },
    },
    {
      name: 'browser_fill_form',
      description: 'Remplit un champ de formulaire de la page ouverte.',
      parameters: {
        type: 'object', additionalProperties: false, required: ['selector', 'value'],
        properties: { selector: { type: 'string', maxLength: 300 }, value: { type: 'string', maxLength: 4000 } },
      },
      readOnly: false, dangerous: false, sensitive: false, network: false, replay: false, scope: 'browser',
      async execute(args) {
        const child = requirePage();
        const script = `(() => {
          const el = document.querySelector(${JSON.stringify(String(args.selector))});
          if (!el) return false;
          const value = ${JSON.stringify(String(args.value))};
          if ('value' in el) {
            const proto = Object.getPrototypeOf(el);
            const setter = Object.getOwnPropertyDescriptor(proto, 'value')?.set;
            if (setter) setter.call(el, value); else el.value = value;
          } else { el.textContent = value; }
          el.dispatchEvent(new Event('input', { bubbles: true }));
          el.dispatchEvent(new Event('change', { bubbles: true }));
          return true;
        })()`;
        let ok = false;
        try {
          ok = await child.webContents.executeJavaScript(script, true);
        } catch (err) {
          throw new ValidationError(`Remplissage impossible : ${String(err?.message || 'erreur').slice(0, 120)}`);
        }
        if (!ok) throw new ValidationError('Champ introuvable.');
        return { filled: true, selector: args.selector };
      },
    },
    {
      name: 'browser_close',
      description: 'Ferme le navigateur intégré caché.',
      parameters: { type: 'object', additionalProperties: false, properties: {} },
      readOnly: false, dangerous: false, sensitive: false, network: false, replay: false, scope: 'browser',
      async execute() {
        const closed = destroyWindow();
        return { closed };
      },
    },
    {
      name: 'browser_status',
      description: 'Indique l’état du navigateur intégré et les domaines autorisés.',
      parameters: { type: 'object', additionalProperties: false, properties: {} },
      readOnly: true, dangerous: false, sensitive: false, network: false, replay: true, scope: 'browser',
      async execute() {
        const current = getSettings() || {};
        return {
          available: typeof BrowserWindow === 'function',
          enabled: Boolean(current.browserEnabled),
          open: Boolean(win),
          url: win?.webContents?.getURL?.() || '',
          allowedDomains: parseAllowedDomains(current.browserAllowedDomains),
          lastBlocked,
        };
      },
    },
  ];

  return {
    tools,
    close() {
      destroyWindow();
    },
    getState() {
      return { open: Boolean(win), lastBlocked };
    },
  };
}

module.exports = { createBrowserTools, parseAllowedDomains, domainAllowed, validateBrowserUrl };
