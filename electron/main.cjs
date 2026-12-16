const { app, BrowserWindow, Menu, dialog, safeStorage, screen, session, shell, Notification } = require('electron');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { init: initLog, log } = require('./logger.cjs');
const { AppError } = require('./errors.cjs');
const store = require('./store.cjs');
const memory = require('./memory.cjs');
const ipc = require('./ipc.cjs');
const { createApproval } = require('./approval.cjs');
const { createNotifier } = require('./notifications.cjs');
const { createToolbox } = require('./tools.cjs');
const { createRequests } = require('./requests.cjs');
const { createAgent } = require('./agent.cjs');
const { createAutonomy } = require('./autonomy.cjs');
const scheduler = require('./scheduler.cjs');
const evolution = require('./evolution.cjs');
const artifacts = require('./artifacts.cjs');

const APP_ID = 'com.nexus01.agent';
const isSmoke = process.argv.includes('--smoke-test');
const isWipeTest = process.argv.includes('--wipe-test');
const captureArg = process.argv.find((arg) => arg.startsWith('--capture='));
const captureDir = captureArg ? path.resolve(captureArg.slice('--capture='.length)) : '';
const isCapture = Boolean(captureDir);
const devArg = process.argv.find((arg) => arg.startsWith('--dev-url='));
const devUrl = devArg ? devArg.slice('--dev-url='.length) : '';

let mainWindow = null;
let boundsTimer = null;
let smokeDir = '';
let runtime = null;
let backgroundPaused = false;
let scheduleBusy = false;
const runtimeTimers = [];

function broadcast(channel, payload) {
  for (const win of BrowserWindow.getAllWindows()) {
    if (!win.isDestroyed() && !win.webContents.isDestroyed()) {
      win.webContents.send(channel, payload);
    }
  }
}

// Les tests ne doivent pas toucher aux donnees reelles de l'utilisateur.
if (isSmoke || isCapture || isWipeTest) {
  smokeDir = path.join(os.tmpdir(), `nexus-temp-${process.pid}`);
  app.setPath('userData', smokeDir);
}

async function cryptoBridge() {
  let available = false;
  try {
    available = await safeStorage.isAsyncEncryptionAvailable();
  } catch {
    available = false;
  }
  if (!available) {
    log.warn('safeStorage indisponible : les données ne seront pas enregistrées en clair sur disque.');
    return { encrypt: null, decrypt: null };
  }
  return {
    encrypt: async (value) => (await safeStorage.encryptStringAsync(value)).toString('base64'),
    decrypt: async (value) => {
      const out = await safeStorage.decryptStringAsync(Buffer.from(value, 'base64'));
      if (typeof out === 'string') return out;
      return { result: out?.result ?? '', shouldReEncrypt: out?.shouldReEncrypt === true };
    },
  };
}

function restoreBounds() {
  const saved = store.windowBounds();
  if (!saved || typeof saved.width !== 'number' || typeof saved.height !== 'number') {
    return { width: 1320, height: 880 };
  }
  // La fenetre revient sur l'ecran ou elle etait, pas forcement l'ecran principal.
  const display = screen.getDisplayMatching({
    x: typeof saved.x === 'number' ? saved.x : 0,
    y: typeof saved.y === 'number' ? saved.y : 0,
    width: saved.width,
    height: saved.height,
  });
  const area = display.workArea;
  return {
    width: Math.min(Math.max(980, saved.width), area.width),
    height: Math.min(Math.max(700, saved.height), area.height),
    x: typeof saved.x === 'number' ? Math.min(Math.max(area.x - 20, saved.x), area.x + area.width - 200) : undefined,
    y: typeof saved.y === 'number' ? Math.min(Math.max(area.y, saved.y), area.y + area.height - 120) : undefined,
  };
}

function saveBounds(win) {
  clearTimeout(boundsTimer);
  boundsTimer = setTimeout(() => {
    if (!win || win.isDestroyed()) return;
    const maximized = win.isMaximized();
    const bounds = maximized ? store.windowBounds() : win.getBounds();
    store.saveWindowBounds({ ...(bounds || {}), maximized });
  }, 400);
}

function applyCsp() {
  // En developpement, React injecte un script en ligne : on l'autorise uniquement dans ce cas.
  const scriptSrc = devUrl ? "script-src 'self' 'unsafe-inline'" : "script-src 'self'";
  session.defaultSession.webRequest.onHeadersReceived((details, callback) => {
    const connectSrc = devUrl
      ? "connect-src 'self' https: http://127.0.0.1:* ws://127.0.0.1:*"
      : "connect-src 'none'";
    const csp = [
      "default-src 'self'",
      scriptSrc,
      "style-src 'self' 'unsafe-inline'",
      "img-src 'self' data:",
      "font-src 'self' data:",
      connectSrc,
      "object-src 'none'",
      "base-uri 'none'",
      "form-action 'none'",
      "frame-ancestors 'none'",
    ].join('; ');
    callback({
      responseHeaders: {
        ...details.responseHeaders,
        'Content-Security-Policy': [csp],
        'X-Content-Type-Options': ['nosniff'],
      },
    });
  });
}

function hardenSession() {
  // L'application n'a besoin d'aucune permission du navigateur.
  session.defaultSession.setPermissionRequestHandler((_webContents, _permission, callback) => {
    callback(false);
  });
  session.defaultSession.setPermissionCheckHandler(() => false);
}

/** Seuls http(s) et mailto sortent vers le systeme ; les autres schemas restent bloques. */
function openExternalAllowed(url) {
  if (typeof url !== 'string') return false;
  if (/^https?:\/\//i.test(url)) {
    shell.openExternal(url);
    return true;
  }
  if (/^mailto:[^\s<>"']+$/i.test(url)) {
    shell.openExternal(url);
    return true;
  }
  return false;
}

function hardenNavigation(win) {
  win.webContents.setWindowOpenHandler(({ url }) => {
    openExternalAllowed(url);
    return { action: 'deny' };
  });
  win.webContents.on('will-navigate', (event, url) => {
    const current = win.webContents.getURL();
    if (url !== current) {
      event.preventDefault();
      openExternalAllowed(url);
    }
  });
  win.webContents.on('render-process-gone', async (_event, details) => {
    log.error('Processus de rendu interrompu', details);
    if (win.isDestroyed()) return;
    try {
      const { response } = await dialog.showMessageBox(win, {
        type: 'error',
        title: 'NEXUS-01',
        message: "L'interface s'est arrêtée.",
        detail: 'Vos données locales sont intactes. Rechargez la fenêtre pour reprendre.',
        buttons: ['Recharger', 'Quitter'],
        defaultId: 0,
        cancelId: 1,
      });
      if (response === 0) win.reload();
      else app.quit();
    } catch {
      /* fenetre deja fermee */
    }
  });
  win.webContents.on('did-fail-load', (_event, code, description) => {
    log.error('Chargement de la page en echec', { code, description });
  });
}

function seedDemo() {
  if (store.listModels().length > 0) return;
  const now = new Date().toISOString();
  store.saveSettings({ onboardingDone: true, apiKey: 'demonstration-locale', maxParallel: 3 });
  const aria = store.createModel({
    name: 'Aria', provider: 'OpenAI', api_model: 'gpt-4o', specialty: 'general', temperature: 0.7,
  });
  const atlas = store.createModel({
    name: 'Atlas', provider: 'Mistral', api_model: 'mistral-large', specialty: 'code', temperature: 0.4,
  });
  const nova = store.createModel({
    name: 'Nova', provider: 'Google', api_model: 'gemini-pro', specialty: 'analyse', temperature: 0.8,
  });
  const result = (model, score, chosen, output) => ({
    model_id: model.id, name: model.name, provider: model.provider, color: model.color,
    score, latency_ms: 2100 + score * 1000, tokens: 520 + Math.round(score * 200), output,
    error: null, judge_model: nova.name, score_source: 'juge', chosen,
  });
  store.addTask({
    id: 'demo-task-1',
    prompt: 'Compare deux architectures pour un moteur de recherche local',
    category: 'analyse',
    status: 'completed',
    best_model: aria.name,
    consensus_response: 'Pour un moteur local, une architecture en trois couches reste le meilleur compromis.',
    scores: [
      result(aria, 0.93, true, 'Pour un moteur local, une architecture en trois couches reste le meilleur compromis.'),
      result(atlas, 0.77, false, 'Un index inversé compact suffit pour moins de 100 000 documents.'),
      { ...result(nova, 0, false, 'Début de réponse'), error: 'Connexion interrompue avec le fournisseur.', failed: true },
    ],
    duration_ms: 3120, generation: 1, judge_model: nova.name, score_source: 'juge',
    error_count: 1, failures: [{ name: nova.name, error: 'Connexion interrompue avec le fournisseur.' }],
    created_at: now,
  });
  store.addChat([
    { id: 'demo-chat-1', conversation_id: 'main', role: 'user', author: 'Vous', content: 'Comment choisis-tu la meilleure réponse ?', created_at: now },
    {
      id: 'demo-chat-2', conversation_id: 'main', role: 'agent', author: 'NEXUS-01',
      content: 'Je compare les réponses avec un modèle juge, choisi hors du lot noté. Le meilleur score est retenu, puis les poids des modèles sont ajustés.',
      scores: [result(aria, 0.88, true, 'Je compare les réponses avec un modèle juge.'), result(atlas, 0.72, false, 'Un juge externe note chaque réponse.')],
      judge_model: nova.name, score_source: 'juge', created_at: now,
    },
  ]);
  store.addGeneration({
    id: 'demo-gen-1', generation: 1, fitness: 78.4, population: 3,
    mutations: [{ type: 'mutation', model: 'Atlas', detail: 'Poids de Atlas ajusté 1.00 → 1.18', impact: 0.18 }],
    created_at: now,
  });
  store.addEvents([
    { id: 'demo-event-1', type: 'generation', description: 'Cycle terminé : fitness 78,4 %', impact: 28.4, generation: 1, model: '', created_at: now },
    { id: 'demo-event-2', type: 'mutation', description: 'Poids de Atlas ajusté 1.00 → 1.18', impact: 0.18, generation: 1, model: 'Atlas', created_at: now },
  ]);
  store.updateAgent({ tasks_processed: 3, fitness: 78.4 });
}

async function capturePages(win) {
  fs.mkdirSync(captureDir, { recursive: true });
  const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  const until = (selector, title) =>
    win.webContents.executeJavaScript(`(async () => {
      for (let index = 0; index < 80; index += 1) {
        const heading = document.querySelector('h1')?.textContent?.trim() ?? '';
        if (document.querySelector(${JSON.stringify(selector)}) && heading.includes(${JSON.stringify(title)})) {
          return true;
        }
        await new Promise((resolve) => setTimeout(resolve, 100));
      }
      return false;
    })()`);
  await new Promise((resolve) => {
    if (!win.webContents.isLoading()) return resolve();
    win.webContents.once('did-finish-load', resolve);
  });
  await wait(1200);
  await win.webContents.executeJavaScript(`(async () => {
    for (let index = 0; index < 150; index += 1) {
      const text = document.body.innerText;
      if (document.querySelector('#prompt') && text.includes('Nouvelle tâche') && text.includes('Noyau prêt')) {
        await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
        return true;
      }
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
    return false;
  })()`);
  const pages = [
    ['console', '/console', '#prompt', "Console d'orchestration"],
    ['agent', '/agent', 'button[role="tab"]', 'Agent'],
    ['chat', '/chat', '#chat-input', 'Chat'],
    ['modeles', '/modeles', 'input[type="range"]', 'Hub des modèles'],
    ['evolution', '/evolution', 'main section', 'Optimisation des paramètres'],
    ['journal', '/journal', 'main section', 'Journal de bord'],
    ['parametres', '/parametres', '#settings-base', 'Paramètres'],
    ['confidentialite', '/confidentialite', 'main section', 'Confidentialité'],
    ['conditions', '/conditions', 'main section', "Conditions d'utilisation"],
  ];
  for (const [name, route, selector, title] of pages) {
    await win.webContents.executeJavaScript(`window.location.hash = ${JSON.stringify(route)};`);
    await until(selector, title);
    await wait(400);
    const image = await win.webContents.capturePage();
    fs.writeFileSync(path.join(captureDir, `${name}.png`), image.toPNG());
  }
  process.stdout.write(`CAPTURE ${captureDir}\n`);
  cleanupSmoke();
  app.exit(0);
}

function cleanupSmoke() {
  if (!smokeDir) return;
  try {
    fs.rmSync(smokeDir, { recursive: true, force: true });
  } catch {
    /* dossier temporaire deja supprime */
  }
}

function buildMenu() {
  const template = [
    {
      label: 'Fichier',
      submenu: [
        {
          label: 'Exporter les données…',
          click: async () => {
            try {
              await exportData();
            } catch (err) {
              log.warn('Export depuis le menu en echec', { message: err?.message });
              dialog.showErrorBox(
                'NEXUS-01',
                `L’export a échoué.\n${err?.message || 'Erreur inconnue.'}`,
              );
            }
          },
        },
        {
          label: 'Ouvrir le dossier du journal',
          click: () => openLog(),
        },
        { type: 'separator' },
        { role: 'quit', label: 'Quitter' },
      ],
    },
    {
      label: 'Édition',
      submenu: [
        { role: 'undo', label: 'Annuler' },
        { role: 'redo', label: 'Rétablir' },
        { type: 'separator' },
        { role: 'cut', label: 'Couper' },
        { role: 'copy', label: 'Copier' },
        { role: 'paste', label: 'Coller' },
        { role: 'selectAll', label: 'Tout sélectionner' },
      ],
    },
    {
      label: 'Affichage',
      submenu: [
        { role: 'reload', label: 'Recharger' },
        { role: 'resetZoom', label: 'Taille normale' },
        { role: 'zoomIn', label: 'Agrandir' },
        { role: 'zoomOut', label: 'Réduire' },
        { type: 'separator' },
        { role: 'togglefullscreen', label: 'Plein écran' },
        ...(devUrl ? [{ role: 'toggleDevTools', label: 'Outils de développement' }] : []),
      ],
    },
    {
      label: 'Aide',
      submenu: [
        {
          label: 'À propos de NEXUS-01',
          click: () => {
            dialog.showMessageBox({
              type: 'info',
              title: 'NEXUS-01',
              message: `NEXUS-01 ${app.getVersion()}`,
              detail:
                'Agent IA multi-modèles pour Windows.\n' +
                'Les réponses viennent de votre fournisseur compatible OpenAI.\n' +
                'Les données restent sur cet ordinateur.',
              buttons: ['Fermer'],
            });
          },
        },
        {
          label: 'Ouvrir le journal',
          click: () => openLog(),
        },
      ],
    },
  ];
  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
}

function openLog() {
  const file = log.path();
  if (file && fs.existsSync(file)) shell.showItemInFolder(file);
}

async function exportData() {
  const target = await dialog.showSaveDialog({
    title: 'Exporter les données NEXUS-01',
    defaultPath: path.join(app.getPath('documents'), `nexus-01-export-${Date.now()}.json`),
    filters: [{ name: 'JSON', extensions: ['json'] }],
  });
  if (target.canceled || !target.filePath) return { canceled: true };
  const result = await store.writeExport(target.filePath);
  log.info('Export des données', { file: target.filePath, encrypted: result.encrypted });
  return { file: target.filePath };
}

async function importData() {
  const picked = await dialog.showOpenDialog({
    title: 'Restaurer une sauvegarde NEXUS-01',
    properties: ['openFile'],
    filters: [{ name: 'Sauvegarde JSON', extensions: ['json'] }],
  });
  if (picked.canceled || !picked.filePaths[0]) return { canceled: true };
  const file = picked.filePaths[0];
  if (fs.statSync(file).size > 50 * 1024 * 1024) {
    throw new AppError('BACKUP_TOO_LARGE', 'Fichier trop volumineux (50 Mo maximum).');
  }
  let raw;
  try {
    raw = JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch {
    throw new AppError('BACKUP_INVALID', 'Ce fichier n’est pas un JSON valide.');
  }
  const result = await store.restore(raw);
  log.info('Restauration des données', { file, ...result });
  return { file, ...result };
}

function createWindow() {
  const bounds = restoreBounds();
  const win = new BrowserWindow({
    ...bounds,
    minWidth: 980,
    minHeight: 700,
    show: false,
    backgroundColor: '#05070d',
    title: 'NEXUS-01',
    autoHideMenuBar: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      spellcheck: false,
      backgroundThrottling: false,
      devTools: Boolean(devUrl),
    },
  });

  hardenNavigation(win);
  if (store.windowBounds()?.maximized) win.maximize();
  win.once('ready-to-show', () => {
    if (!isSmoke && !isWipeTest) win.show();
  });
  win.on('resize', () => saveBounds(win));
  win.on('move', () => saveBounds(win));
  win.on('closed', () => {
    mainWindow = null;
  });

  if (devUrl) {
    win.loadURL(devUrl);
  } else {
    win.loadFile(path.join(__dirname, '..', 'dist', 'index.html'));
  }

  mainWindow = win;
  return win;
}

async function runWipeTest(win) {
  const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  const js = (code) => win.webContents.executeJavaScript(code);
  const result = { ok: false };
  try {
    await new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('Délai de chargement dépassé.')), 20000);
      win.webContents.once('did-finish-load', () => {
        clearTimeout(timer);
        resolve();
      });
    });
    // Attendre la console : en CI lente, l'interface peut finir de se monter apres le chargement.
    let booted = false;
    for (let index = 0; index < 120 && !booted; index += 1) {
      try {
        booted = await js(`document.body.innerText.includes("Console d'orchestration")`);
      } catch {
        /* interface en cours de chargement */
      }
      if (!booted) await wait(100);
    }
    // Une copie locale existe avant l'effacement : elle doit revenir depuis l'assistant.
    await store.flush();
    const backupFile = `${store.dbFile()}.sauvegarde-e2e`;
    fs.copyFileSync(store.dbFile(), backupFile);
    await js(`location.hash = '#/parametres'`);

    const hasButton = `[...document.querySelectorAll('button')].some((button) => button.textContent.includes('Effacer toutes mes données'))`;
    let found = false;
    for (let index = 0; index < 120 && !found; index += 1) {
      found = await js(hasButton);
      if (!found) await wait(100);
    }

    const opened = await js(`(() => {
      const target = [...document.querySelectorAll('button')].find((button) => button.textContent.includes('Effacer toutes mes données'));
      if (!target) return false;
      target.click();
      return true;
    })()`);

    const hasConfirm = `[...document.querySelectorAll('button')].some((button) => button.textContent.trim() === 'Tout effacer')`;
    let dialog = false;
    for (let index = 0; index < 40 && !dialog; index += 1) {
      dialog = await js(hasConfirm);
      if (!dialog) await wait(100);
    }

    let confirmed = false;
    try {
      confirmed = await js(`(() => {
        const target = [...document.querySelectorAll('button')].find((button) => button.textContent.trim() === 'Tout effacer');
        if (!target) return false;
        target.click();
        return true;
      })()`);
    } catch {
      // Le rechargement peut detruire le contexte pendant l'appel.
      confirmed = true;
    }

    let setup = false;
    for (let index = 0; index < 120 && !setup; index += 1) {
      try {
        setup = await js(`document.body.innerText.includes('Bienvenue dans NEXUS-01')`);
      } catch {
        /* contexte detruit pendant le rechargement */
      }
      if (!setup) await wait(150);
    }

    const stats = store.stats();
    result.opened = opened;
    result.confirmed = confirmed;
    result.setup = setup;
    result.models = stats.models.length;
    result.tasks = stats.taskCount;
    result.chat = stats.chatCount;
    result.hasKey = Boolean(store.getSettings().apiKey);
    result.onboarding = Boolean(stats.settings.onboardingDone);

    // La copie locale creee avant l'effacement doit revenir depuis l'ecran d'accueil.
    const hasRestoreButton = `[...document.querySelectorAll('button')].some((button) => button.textContent.includes('Restaurer la copie'))`;
    let restoreFound = false;
    for (let index = 0; index < 80 && !restoreFound; index += 1) {
      try {
        restoreFound = await js(hasRestoreButton);
      } catch {
        /* rechargement en cours */
      }
      if (!restoreFound) await wait(100);
    }
    let restoreOpened = false;
    try {
      restoreOpened = await js(`(() => {
        const target = [...document.querySelectorAll('button')].find((button) => button.textContent.includes('Restaurer la copie'));
        if (!target) return false;
        target.click();
        return true;
      })()`);
    } catch {
      restoreOpened = false;
    }
    const hasRestoreConfirm = `[...document.querySelectorAll('[role="dialog"] button')].some((button) => button.textContent.trim() === 'Restaurer')`;
    let restoreDialog = false;
    for (let index = 0; index < 40 && !restoreDialog; index += 1) {
      try {
        restoreDialog = await js(hasRestoreConfirm);
      } catch {
        /* fenetre en cours de fermeture */
      }
      if (!restoreDialog) await wait(100);
    }
    let restoreConfirmed = false;
    try {
      restoreConfirmed = await js(`(() => {
        const target = [...document.querySelectorAll('[role="dialog"] button')].find((button) => button.textContent.trim() === 'Restaurer');
        if (!target) return false;
        target.click();
        return true;
      })()`);
    } catch {
      // Le rechargement peut detruire le contexte pendant l'appel.
      restoreConfirmed = true;
    }

    let restoredUi = false;
    for (let index = 0; index < 120 && !restoredUi; index += 1) {
      try {
        restoredUi = await js(`document.body.innerText.includes("Console d'orchestration")`);
      } catch {
        /* contexte detruit pendant le rechargement */
      }
      if (!restoredUi) await wait(150);
    }
    const restoredStats = store.stats();
    result.restoredModels = restoredStats.models.length;
    result.restoredTasks = restoredStats.taskCount;
    result.restoredOnboarding = Boolean(restoredStats.settings.onboardingDone);
    result.restored = Boolean(
      restoreFound &&
        restoreOpened &&
        restoreDialog &&
        restoreConfirmed &&
        restoredUi &&
        result.restoredModels === 3 &&
        result.restoredTasks === 1 &&
        result.restoredOnboarding,
    );

    result.ok = Boolean(
      opened &&
        confirmed &&
        setup &&
        result.models === 0 &&
        result.tasks === 0 &&
        result.chat === 0 &&
        !result.hasKey &&
        !result.onboarding &&
        result.restored,
    );
    if (!found) result.error = 'Bouton d’effacement introuvable.';
    else if (!dialog) result.error = 'Dialogue de confirmation introuvable.';
    else if (!setup) result.error = 'Retour à l’assistant manquant.';
    else if (!restoreFound) result.error = 'Copie locale introuvable dans l’assistant.';
    else if (!restoreDialog) result.error = 'Confirmation de restauration introuvable.';
    else if (!restoredUi) result.error = 'Retour à la console après restauration manquant.';
    else if (!result.restored) result.error = 'Données non restaurées.';
  } catch (err) {
    result.error = err.message;
  }
  process.stdout.write(`WIPE ${JSON.stringify(result)}\n`);
  cleanupSmoke();
  app.exit(result.ok ? 0 : 1);
}

async function runSmoke(win) {
  const checks = { preload: null, rootChildren: 0, models: 0, generation: 0 };
  try {
    await new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('Délai de chargement dépassé.')), 20000);
      win.webContents.once('did-finish-load', () => {
        clearTimeout(timer);
        resolve();
      });
    });
    checks.preload = await win.webContents.executeJavaScript('typeof window.nexus');
    checks.rootChildren = await win.webContents.executeJavaScript(
      'document.getElementById("root")?.childElementCount ?? 0',
    );
    checks.streamApi = await win.webContents.executeJavaScript(
      'typeof window.nexus?.stream?.onDelta === "function" && typeof window.nexus?.tasks?.run === "function"',
    );
    await store.flush();
    const stats = store.stats();
    checks.models = stats.models.length;
    checks.generation = stats.state.generation;
    const ok = checks.preload === 'object' && checks.rootChildren > 0 && checks.streamApi === true;
    process.stdout.write(`SMOKE ${JSON.stringify({ ok, ...checks })}\n`);
    cleanupSmoke();
    app.exit(ok ? 0 : 1);
  } catch (err) {
    process.stdout.write(`SMOKE ${JSON.stringify({ ok: false, error: err.message })}\n`);
    cleanupSmoke();
    app.exit(1);
  }
}

const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.focus();
    }
  });

  app.setAppUserModelId(APP_ID);

  process.on('uncaughtException', (err) => {
    log.error('Exception non gérée', { message: err?.message, stack: err?.stack });
  });
  process.on('unhandledRejection', (err) => {
    log.error('Promesse rejetée', { message: err?.message });
  });

  let quitFlushStarted = false;
  app.on('before-quit', (event) => {
    if (quitFlushStarted) return;
    quitFlushStarted = true;
    event.preventDefault();
    for (const timer of runtimeTimers) clearInterval(timer);
    try {
      runtime?.toolbox?.close();
    } catch {
      // Navigateur déjà fermé.
    }
    const pending = [
      Promise.resolve(store.flush()).catch((err) => {
        log.warn('Écriture des données avant fermeture impossible', { message: err?.message });
      }),
      Promise.resolve(memory.flush()).catch((err) => {
        log.warn('Écriture des notes avant fermeture impossible', { message: err?.message });
      }),
    ];
    Promise.all(pending).finally(() => app.quit());
  });

  app.whenReady().then(async () => {
    const startupDir = app.getPath('userData');
    const bridge = await cryptoBridge();
    const artifactsState = await artifacts.init({
      dir: startupDir,
      encrypt: bridge.encrypt,
      decrypt: bridge.decrypt,
    });
    initLog(startupDir);
    if (!artifactsState.ok) {
      log.warn('Chiffrement des artefacts de travail indisponible.', { reason: artifactsState.reason });
    }
    store.setStatusListener((status) => broadcast('storage:status', status));
    memory.setWriteErrorListener((error) => broadcast('memory:write-error', error));
    const opened = await store.init({
      dir: startupDir,
      encrypt: bridge.encrypt,
      decrypt: bridge.decrypt,
    });
    if (opened.status === 'locked') {
      const encrypted = opened.reason === 'decrypt';
      const choice = dialog.showMessageBoxSync({
        type: 'warning',
        title: 'NEXUS-01',
        message: encrypted
          ? 'Vos données sont illisibles sur ce compte Windows'
          : 'Votre fichier de données est illisible',
        detail: encrypted
          ? `Le fichier est chiffré pour un autre compte Windows. Il n'a pas été modifié.\n\nOuvrez NEXUS-01 avec le compte qui a créé ces données.\n\nSi vous démarrez une base vide, une copie du fichier est gardée dans le même dossier.`
          : `Le fichier de données n'a pas pu être lu. Il n'a pas été modifié.\n\nSi vous démarrez une base vide, une copie du fichier est gardée dans le même dossier.`,
        buttons: ['Quitter', 'Démarrer avec une base vide'],
        defaultId: 0,
        cancelId: 0,
        noLink: true,
      });
      if (choice !== 1) {
        app.quit();
        return;
      }
      let reset;
      try {
        reset = await store.resetLocked();
      } catch (err) {
        dialog.showErrorBox(
          'NEXUS-01',
          `Impossible de garder une copie du fichier. L'application va se fermer.\n${err?.message || ''}`,
        );
        app.quit();
        return;
      }
      log.warn('Base vide creee, ancien fichier sauvegarde.', { backup: reset.backup });
      try {
        const rotated = await artifacts.init({
          dir: startupDir,
          encrypt: bridge.encrypt,
          decrypt: bridge.decrypt,
          rotate: true,
        });
        if (rotated.ok) log.info('Nouvelle clé de chiffrement des artefacts créée.');
      } catch (err) {
        log.warn('Nouvelle clé des artefacts impossible', { message: err?.message });
      }
      dialog.showMessageBoxSync({
        type: 'info',
        title: 'NEXUS-01',
        message: 'Base vide créée',
        detail: `Le fichier précédent est conservé ici :\n${reset.backup}\n\nVous pouvez restaurer cette copie depuis l’assistant ou dans Paramètres.`,
        buttons: ['Continuer'],
        noLink: true,
      });
    }
    try {
      const migrated = await artifacts.migrate(startupDir);
      if (migrated.changed > 0) log.info('Anciens artefacts de travail chiffrés', migrated);
    } catch (err) {
      log.warn('Migration des artefacts de travail impossible', { message: err?.message });
    }
    applyCsp();
    hardenSession();
    app.on('web-contents-created', (_event, contents) => {
      contents.on('will-attach-webview', (event) => event.preventDefault());
    });
    const dataDir = path.dirname(store.dbFile());
    const approval = createApproval();
    approval.setHandler(async (request) => {
      broadcast('approval:request', request);
      return undefined;
    });
    const notifier = createNotifier({ dataDir, broadcast, Notification });
    const toolbox = createToolbox({
      dataDir,
      getSettings: store.getSettings,
      approval,
      BrowserWindow,
      baseDir: app.getPath('documents'),
    });
    const requests = createRequests({ dataDir });
    const agent = createAgent({
      dataDir,
      toolbox,
      requests,
      store,
      approval,
      baseDir: app.getPath('documents'),
      notify: notifier.notify,
      onEvent: (event) => broadcast('agent:event', event),
    });
    const autonomy = createAutonomy({
      dataDir,
      agent,
      getSettings: store.getSettings,
      notify: notifier.notify,
      onEvent: (event) => broadcast('agent:event', event),
    });
    runtime = { toolbox, agent, autonomy, approval, notifier, dataDir };
    // Arrete tout ce qui ecrit en fond avant une restauration complete.
    const pauseBackground = async () => {
      backgroundPaused = true;
      try {
        autonomy.cancel();
      } catch {
        // Autonomie deja arretee.
      }
      if (typeof agent.cancelAll === 'function') agent.cancelAll();
      if (typeof autonomy.waitForIdle === 'function') await autonomy.waitForIdle();
      if (typeof agent.waitForIdle === 'function') await agent.waitForIdle();
      const started = Date.now();
      while (scheduleBusy && Date.now() - started < 5000) {
        await new Promise((resolve) => setTimeout(resolve, 20));
      }
    };
    const resumeBackground = () => {
      backgroundPaused = false;
    };
    const services = {
      dataDir,
      toolbox,
      agent,
      autonomy,
      approval,
      notifier,
      pauseBackground,
      resumeBackground,
      reloadStore: async () => {
        await store.init({ dir: dataDir, encrypt: bridge.encrypt, decrypt: bridge.decrypt });
        await artifacts.init({ dir: dataDir, encrypt: bridge.encrypt, decrypt: bridge.decrypt });
      },
    };
    agent.markInterrupted();
    autonomy.markInterrupted();
    ipc.register({
      app,
      openLog,
      exportData,
      importData,
      services,
      devUrl,
    });
    if (!isSmoke && !isCapture && !isWipeTest) {
      const tickSchedules = async () => {
        if (backgroundPaused || scheduleBusy) return;
        scheduleBusy = true;
        try {
          await scheduler.tick(dataDir, new Date(), async (task) => {
            const settings = store.getSettings();
            const autonomous = Boolean(task.autonomous && settings.autonomyMode);
            return agent.run({
              prompt: `Tâche planifiée : ${task.title}\n\n${task.prompt}`,
              model: task.model || undefined,
              autonomy: autonomous,
              allowDangerous: Boolean(settings.autonomyAllowDangerous),
              kind: 'scheduled',
            });
          });
        } catch (err) {
          log.warn('Tâches planifiées en échec', { message: err?.message });
        } finally {
          scheduleBusy = false;
        }
      };
      const scheduleTimer = setInterval(() => { void tickSchedules(); }, 30000);
      runtimeTimers.push(scheduleTimer);
      runtimeTimers.push(setTimeout(() => { void tickSchedules(); }, 6000));
      const runEvolution = async () => {
        if (backgroundPaused) return;
        const settings = store.getSettings();
        if (!settings.evolutionEnabled) return;
        try {
          evolution.scan(dataDir, settings);
        } catch (err) {
          log.warn('Auto-évolution ignorée', { message: err?.message });
        }
      };
      const evolutionTimer = setInterval(() => { void runEvolution(); }, 3600000);
      runtimeTimers.push(evolutionTimer);
      runtimeTimers.push(setTimeout(() => { void runEvolution(); }, 15000));
    }
    if (!isSmoke && !isCapture) buildMenu();
    if (isCapture || isWipeTest) seedDemo();

    const win = createWindow();
    if (isCapture) {
      try {
        await capturePages(win);
      } catch (err) {
        log.error('Capture des captures en échec', { message: err?.message });
        cleanupSmoke();
        app.exit(1);
      }
    }
    if (isSmoke) await runSmoke(win);
    if (isWipeTest) await runWipeTest(win);
  });

  app.on('window-all-closed', () => {
    app.quit();
  });
}
