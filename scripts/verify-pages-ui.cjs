/**
 * Parcours Electron réels avec le vrai preload et le vrai backend.
 * Couvre l'assistant de configuration, la Console, les Modèles, les Paramètres,
 * le Chat, l'Évolution, le Journal, les routes légales, les alertes de stockage,
 * les sauvegardes et la restauration. Aucun appel externe : un fournisseur local
 * compatible OpenAI tourne sur 127.0.0.1 et le chiffrement est un vrai AES-256-GCM.
 */
const fs = require('node:fs');
const http = require('node:http');
const os = require('node:os');
const path = require('node:path');

const electron = require('electron');
const { app, BrowserWindow, dialog, shell } = electron;

const baseDir = fs.mkdtempSync(path.join(os.tmpdir(), 'nexus-pages-ui-'));
const userDataDir = path.join(baseDir, 'user-data');
const dataDir = path.join(baseDir, 'data');
const documentsDir = path.join(baseDir, 'documents');
const desktopDir = path.join(baseDir, 'desktop');
const downloadsDir = path.join(baseDir, 'downloads');
const brainDir = path.join(baseDir, 'brain');
const brainDir2 = path.join(baseDir, 'brain-2');
const exportPath = path.join(baseDir, 'export-nexus.json');
for (const dir of [
  userDataDir,
  dataDir,
  documentsDir,
  desktopDir,
  downloadsDir,
  brainDir,
  brainDir2,
]) {
  fs.mkdirSync(dir, { recursive: true });
}

app.setPath('userData', userDataDir);
try {
  app.setPath('documents', documentsDir);
  app.setPath('desktop', desktopDir);
  app.setPath('downloads', downloadsDir);
} catch {
  /* chemins système non modifiables */
}
const webglSmoke = process.env.NEXUS_VERIFY_WEBGL === '1';
if (!webglSmoke) {
  app.commandLine.appendSwitch('disable-gpu');
  app.commandLine.appendSwitch('disable-webgl');
  app.commandLine.appendSwitch('disable-3d-apis');
  app.commandLine.appendSwitch('disable-software-rasterizer');
}
app.commandLine.appendSwitch('no-sandbox');
app.commandLine.appendSwitch('disable-features', 'CalculateNativeWinOcclusion');

let chosenVault = brainDir2;
let dialogsPatched = false;
let shellPatched = false;
const shellOpened = [];
try {
  dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [chosenVault] });
  dialog.showSaveDialog = async () => ({ canceled: false, filePath: exportPath });
  dialogsPatched = true;
} catch {
  /* dialogue natif non remplaçable */
}
try {
  shell.openPath = async (target) => {
    shellOpened.push(target);
    return '';
  };
  shell.showItemInFolder = (target) => {
    shellOpened.push(target);
  };
  shellPatched = true;
} catch {
  /* shell non remplaçable */
}

const store = require('../electron/store.cjs');
const ipc = require('../electron/ipc.cjs');
const artifacts = require('../electron/artifacts.cjs');
const capabilities = require('../electron/capabilities.cjs');
const backup = require('../electron/backup.cjs');
const { createApproval } = require('../electron/approval.cjs');
const { createNotifier } = require('../electron/notifications.cjs');
const { createRealCrypto } = require('./e2e-crypto.cjs');

const { encrypt, decrypt } = createRealCrypto('pages-ui');
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function broadcast(channel, payload) {
  for (const item of BrowserWindow.getAllWindows()) {
    if (!item.isDestroyed() && !item.webContents.isDestroyed()) {
      item.webContents.send(channel, payload);
    }
  }
}

let win = null;
let server = null;
const sockets = new Set();
const heldResponses = new Set();
const authHeaders = [];
let openLogCalls = 0;
let consoleErrors = [];

const provider = {
  fail: false,
  hold: false,
  port: 0,
  baseUrl: '',
};

async function waitFor(check, timeoutMs = 15000, intervalMs = 100) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      const value = await check();
      if (value) return value;
    } catch {
      /* page en cours de chargement ou de rechargement */
    }
    await sleep(intervalMs);
  }
  return false;
}

async function waitCheck(label, check, timeoutMs = 15000) {
  const ok = await waitFor(check, timeoutMs);
  if (!ok) throw new Error(`Délai dépassé : ${label}`);
  return true;
}

function startProvider() {
  return new Promise((resolve) => {
    const srv = http.createServer((req, res) => {
      const url = String(req.url || '');
      authHeaders.push(String(req.headers.authorization || ''));
      let raw = '';
      req.setEncoding('utf8');
      req.on('data', (chunk) => {
        raw += chunk;
      });
      req.on('end', async () => {
        if (req.method === 'GET' && /\/models$/.test(url)) {
          res.writeHead(200, { 'Content-Type': 'application/json' });
          res.end(
            JSON.stringify({
              data: [
                { id: 'alpha' },
                { id: 'beta' },
                { id: 'gamma' },
                { id: 'delta' },
                { id: 'epsilon' },
                { id: 'zeta' },
              ],
            }),
          );
          return;
        }
        if (req.method !== 'POST' || !/\/chat\/completions$/.test(url)) {
          res.writeHead(404, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ error: { message: 'Route inconnue.' } }));
          return;
        }
        let body = {};
        try {
          body = JSON.parse(raw || '{}');
        } catch {
          body = {};
        }
        if (provider.fail) {
          res.writeHead(503, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ error: { message: 'Panne simulée du fournisseur.' } }));
          return;
        }
        const messages = Array.isArray(body.messages) ? body.messages : [];
        const system = String(messages[0]?.content ?? '');
        const user = String(messages[messages.length - 1]?.content ?? '');
        let text;
        if (system.includes('évaluateur impartial')) {
          const count = Math.max(1, (user.match(/^### Réponse/gm) || []).length);
          text = JSON.stringify({
            scores: Array.from({ length: count }, (_, index) => ({
              index: index + 1,
              score: 80 - index * 5,
            })),
          });
        } else {
          const model = String(body.model || 'modele');
          text = `Réponse de ${model} : contenu réel de test.`;
        }
        if (body.stream === true) {
          res.writeHead(200, {
            'Content-Type': 'text/event-stream',
            'Cache-Control': 'no-cache',
            Connection: 'keep-alive',
          });
          const chunks = text.split(/(\s+)/).filter(Boolean);
          for (let index = 0; index < chunks.length; index += 1) {
            if (res.destroyed) return;
            res.write(
              `data: ${JSON.stringify({ choices: [{ delta: { content: chunks[index] } }] })}\n\n`,
            );
            if (provider.hold) {
              heldResponses.add(res);
              res.on('close', () => heldResponses.delete(res));
              return;
            }
            await sleep(2);
          }
          res.write('data: [DONE]\n\n');
          res.end();
          return;
        }
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(
          JSON.stringify({
            choices: [{ message: { content: text } }],
            usage: { total_tokens: 12 },
          }),
        );
      });
    });
    srv.on('connection', (socket) => {
      sockets.add(socket);
      socket.on('close', () => sockets.delete(socket));
    });
    srv.listen(0, '127.0.0.1', () => resolve(srv));
  });
}

function cleanup() {
  for (const res of heldResponses) {
    try {
      res.destroy();
    } catch {
      /* connexion déjà fermée */
    }
  }
  heldResponses.clear();
  for (const socket of sockets) {
    try {
      socket.destroy();
    } catch {
      /* socket déjà fermé */
    }
  }
  sockets.clear();
  try {
    server?.close();
  } catch {
    /* serveur déjà fermé */
  }
  try {
    if (win && !win.isDestroyed()) win.destroy();
  } catch {
    /* fenêtre déjà fermée */
  }
  try {
    fs.chmodSync(store.dbFile(), 0o666);
  } catch {
    /* fichier absent ou déjà modifiable */
  }
  try {
    fs.rmSync(baseDir, { recursive: true, force: true });
  } catch {
    /* nettoyage au mieux */
  }
}

async function finish(result, code) {
  try {
    await store.flush();
  } catch {
    /* nettoyage au mieux */
  }
  cleanup();
  process.stdout.write(`PAGES_UI ${JSON.stringify(result)}\n`, () => app.exit(code));
}

app.whenReady().then(async () => {
  const result = {
    ok: false,
    counts: {},
    checks: {},
    errors: [],
  };
  const checks = result.checks;
  const check = (condition, message) => {
    if (!condition) result.errors.push(message);
    return Boolean(condition);
  };

  try {
    server = await startProvider();
    provider.port = server.address().port;
    provider.baseUrl = `http://127.0.0.1:${provider.port}/v1`;

    store.setStatusListener((status) => broadcast('storage:status', status));
    await store.init({ dir: dataDir, encrypt, decrypt });
    const artifactsState = await artifacts.init({ dir: dataDir, encrypt, decrypt });
    if (!artifactsState.ok) throw new Error('Chiffrement des artefacts indisponible.');

    const approval = createApproval();
    approval.setHandler(async (request) => {
      broadcast('approval:request', request);
      return undefined;
    });
    const notifier = createNotifier({
      dataDir,
      broadcast,
      sendDesktop: () => false,
    });
    const reloadStore = async () => {
      await store.init({ dir: dataDir, encrypt, decrypt });
      await artifacts.init({ dir: dataDir, encrypt, decrypt });
    };
    const exportData = async () => {
      const written = await store.writeExport(exportPath);
      return { file: written.file };
    };
    const importData = async () => ({ canceled: true });
    ipc.register({
      app,
      openLog: async () => {
        openLogCalls += 1;
        return true;
      },
      exportData,
      importData,
      services: {
        dataDir,
        approval,
        notifier,
        reloadStore,
        pauseBackground: async () => {},
        resumeBackground: () => {},
      },
    });

    win = new BrowserWindow({
      show: false,
      width: 1366,
      height: 920,
      backgroundColor: '#05070d',
      webPreferences: {
        preload: path.join(__dirname, '..', 'electron', 'preload.cjs'),
        contextIsolation: true,
        nodeIntegration: false,
        sandbox: true,
        spellcheck: false,
        backgroundThrottling: false,
      },
    });
    win.webContents.on('console-message', (...args) => {
      try {
        const first = args[0];
        if (first && typeof first === 'object' && 'message' in first) {
          if (first.level === 'error' || first.level === 3) {
            consoleErrors.push(String(first.message || ''));
          }
        } else {
          const [, level, message] = args;
          if (Number(level) >= 3) consoleErrors.push(String(message || ''));
        }
      } catch {
        /* message de console illisible */
      }
    });

    await win.loadFile(path.join(__dirname, '..', 'dist', 'index.html'), { hash: '/console' });
    const js = (code) => win.webContents.executeJavaScript(code);

    const clickButton = async (label, options = {}) => {
      const scope = options.inDialog
        ? "document.querySelector('[role=\"dialog\"]')"
        : options.selector
          ? `document.querySelector(${JSON.stringify(options.selector)})`
          : 'document';
      const status = await js(`(() => {
        const root = ${scope};
        if (!root) return 'no-root';
        const buttons = [...root.querySelectorAll('button')];
        const clean = (item) => item.textContent.replace(/\\s+/g, ' ').trim();
        const target = buttons.find((item) => clean(item) === ${JSON.stringify(label)})
          || buttons.find((item) => clean(item).includes(${JSON.stringify(label)}));
        if (!target) return 'missing-button';
        if (target.disabled) return 'disabled-button';
        target.click();
        return 'clicked';
      })()`);
      if (status !== 'clicked') throw new Error(`Bouton « ${label} » : ${status}`);
      return status;
    };

    const clickAria = async (label) => {
      const status = await js(`(() => {
        const target = document.querySelector('[aria-label=' + ${JSON.stringify(JSON.stringify(label))} + ']');
        if (!target) return 'missing';
        if (target.disabled) return 'disabled';
        target.click();
        return 'clicked';
      })()`);
      if (status !== 'clicked') throw new Error(`Contrôle « ${label} » : ${status}`);
      return status;
    };

    const setField = async (selector, value) => {
      const status = await js(`(() => {
        const el = document.querySelector(${JSON.stringify(selector)});
        if (!el) return 'missing';
        const proto = el.tagName === 'TEXTAREA'
          ? HTMLTextAreaElement.prototype
          : el.tagName === 'SELECT'
            ? HTMLSelectElement.prototype
            : HTMLInputElement.prototype;
        const setter = Object.getOwnPropertyDescriptor(proto, 'value').set;
        setter.call(el, ${JSON.stringify(String(value))});
        el.dispatchEvent(new Event('input', { bubbles: true }));
        el.dispatchEvent(new Event('change', { bubbles: true }));
        return 'ok';
      })()`);
      if (status !== 'ok') throw new Error(`Champ introuvable : ${selector}`);
    };

    const setCheckbox = async (labelText, desired) => {
      const status = await js(`(() => {
        const label = [...document.querySelectorAll('label')].find((item) =>
          item.textContent.replace(/\\s+/g, ' ').trim().includes(${JSON.stringify(labelText)})
          && item.querySelector('input[type="checkbox"]'));
        if (!label) return 'missing';
        const input = label.querySelector('input[type="checkbox"]');
        if (input.checked !== ${JSON.stringify(Boolean(desired))}) input.click();
        return input.checked === ${JSON.stringify(Boolean(desired))} ? 'ok' : 'unchanged';
      })()`);
      if (status !== 'ok') throw new Error(`Case à cocher « ${labelText} » : ${status}`);
    };

    const setModelCheckbox = async (id, desired) => {
      const status = await js(`(() => {
        const label = [...document.querySelectorAll('li label')].find((item) =>
          item.querySelector('input[type="checkbox"]')
          && item.textContent.replace(/\\s+/g, ' ').trim() === ${JSON.stringify(id)});
        if (!label) return 'missing';
        const input = label.querySelector('input[type="checkbox"]');
        if (input.checked !== ${JSON.stringify(Boolean(desired))}) input.click();
        return input.checked === ${JSON.stringify(Boolean(desired))} ? 'ok' : 'unchanged';
      })()`);
      if (status !== 'ok') throw new Error(`Modèle « ${id} » : ${status}`);
    };

    const nav = async (label, title) => {
      const clicked = await js(`(() => {
        const link = [...document.querySelectorAll('nav[aria-label="Navigation principale"] a')]
          .find((item) => item.textContent.replace(/\\s+/g, ' ').trim() === ${JSON.stringify(label)});
        if (!link) return false;
        link.click();
        return true;
      })()`);
      if (!clicked) throw new Error(`Navigation introuvable : ${label}`);
      await waitCheck(`page ${label}`, () =>
        js(`document.querySelector('header h1')?.textContent.includes(${JSON.stringify(title || label)})`),
      );
      await sleep(180);
    };

    const modalClick = async (label) => clickButton(label, { inDialog: true });

    const modelButton = async (name, buttonText) => {
      const status = await js(`(() => {
        const card = [...document.querySelectorAll('article')].find((item) =>
          item.textContent.includes(${JSON.stringify(name)}));
        if (!card) return 'missing-card';
        const button = [...card.querySelectorAll('button')].find((item) =>
          item.textContent.replace(/\\s+/g, ' ').trim() === ${JSON.stringify(buttonText)});
        if (!button) return 'missing-button';
        if (button.disabled) return 'disabled';
        button.click();
        return 'clicked';
      })()`);
      if (status !== 'clicked') throw new Error(`Modèle ${name} / ${buttonText} : ${status}`);
    };

    // 1. Assistant de configuration avec le vrai preload et le vrai backend.
    await waitCheck('assistant de configuration', () =>
      js(`Boolean(document.querySelector('#setup-base')) && document.body.innerText.includes('Bienvenue dans NEXUS-01')`),
    );
    checks.preload = await js(
      `typeof window.nexus === 'object'
        && typeof window.nexus?.settings?.get === 'function'
        && typeof window.nexus?.tasks?.run === 'function'
        && typeof window.require === 'undefined'
        && typeof window.process === 'undefined'`,
    );
    check(checks.preload, 'Le preload réel ou l’isolation du contexte est absent.');

    await clickButton("Démarrer l'agent");
    await waitCheck('validation clé API', () =>
      js(`document.body.innerText.includes('Saisissez une clé API')`),
    );
    check(
      await js(`document.body.innerText.includes('Saisissez une clé API')`),
      'La validation de la clé API ne s’affiche pas.',
    );

    await setField('#setup-base', provider.baseUrl);
    await setField('#setup-key', 'sk-test-reel');
    await clickButton('Tester');
    await waitCheck('test du fournisseur et liste des modèles', () =>
      js(`document.body.innerText.includes('alpha') && document.body.innerText.includes('delta')`),
    );
    check(
      authHeaders.some((value) => value === 'Bearer sk-test-reel'),
      'La clé API n’est pas transmise au fournisseur local.',
    );
    await waitCheck('tous les modèles détectés sélectionnés', () =>
      js(`document.body.innerText.includes('6 modèle(s) sélectionné(s)')`),
    );
    await setModelCheckbox('gamma', false);
    await setModelCheckbox('delta', false);
    await setModelCheckbox('epsilon', false);
    await setModelCheckbox('zeta', false);
    await waitCheck('deux modèles sélectionnés', () =>
      js(`document.body.innerText.includes('2 modèle(s) sélectionné(s)')`),
    );
    await setField('input[aria-label="Identifiant du modèle à ajouter"]', 'manuel-test');
    await clickButton('Ajouter');
    await waitCheck('ajout manuel sans limite', () =>
      js(`document.body.innerText.includes('3 modèle(s) sélectionné(s)')`),
    );
    await setModelCheckbox('manuel-test', false);
    await waitCheck('retour à deux modèles sélectionnés', () =>
      js(`document.body.innerText.includes('2 modèle(s) sélectionné(s)')`),
    );
    await setField('#setup-brain-folder', brainDir);
    await setField('#setup-brain-size', '256');
    await clickButton("Démarrer l'agent");
    await waitCheck('console après configuration', () =>
      js(`document.body.innerText.includes("Console d'orchestration") && Boolean(document.querySelector('#prompt'))`),
    );

    const savedAfterSetup = store.getSettings();
    const initialModels = store.listModels();
    checks.setup =
      savedAfterSetup.onboardingDone === true &&
      savedAfterSetup.apiKey === 'sk-test-reel' &&
      savedAfterSetup.obsidianEnabled === true &&
      savedAfterSetup.brainLimitMb === 256 &&
      path.resolve(savedAfterSetup.obsidianVault).toLowerCase() ===
        path.resolve(brainDir).toLowerCase() &&
      initialModels.length === 2 &&
      initialModels.map((model) => model.name).sort().join(',') === 'alpha,beta' &&
      fs.existsSync(brainDir);
    check(checks.setup, 'La configuration complète n’est pas enregistrée par le backend réel.');
    await store.flush();
    const rawAfterSetup = fs.readFileSync(store.dbFile(), 'utf8');
    checks.ciphertext = !rawAfterSetup.includes('sk-test-reel');
    check(checks.ciphertext, 'La clé API apparaît en clair dans le fichier de données.');

    // 2. Console : exemple, tâche réelle, arrêt pendant le flux.
    await waitCheck('console avec modèles actifs', () =>
      js(`document.body.innerText.includes('2 modèle(s) actif(s)')`),
    );
    const exampleClicked = await js(`(() => {
      const button = [...document.querySelectorAll('button')].find((item) =>
        item.textContent.includes('Écris une fonction Python'));
      if (!button) return false;
      button.click();
      return true;
    })()`);
    check(exampleClicked, 'Le bouton d’exemple de la Console est introuvable.');
    await waitCheck('exemple rempli', () =>
      js(`Boolean(document.querySelector('#prompt')?.value.includes('Python'))`),
    );

    await setField('#prompt', 'Tâche réelle : vérifier la console');
    await clickButton('Exécuter');
    await waitCheck('résultat de la tâche', () =>
      js(`document.body.innerText.includes('Réponse retenue') && document.body.innerText.includes('Réponse de')`),
    );
    const tasksAfterRun = store.listTasks();
    checks.consoleTask =
      tasksAfterRun.length === 1 &&
      tasksAfterRun[0].status === 'completed' &&
      tasksAfterRun[0].prompt === 'Tâche réelle : vérifier la console' &&
      tasksAfterRun[0].consensus_response.includes('Réponse de');
    check(checks.consoleTask, 'La tâche Console n’est pas enregistrée par le vrai noyau.');

    provider.hold = true;
    await setField('#prompt', 'Tâche à arrêter');
    await clickButton('Exécuter');
    await waitCheck('flux maintenu', async () => {
      if (heldResponses.size === 0) return false;
      return js(`Boolean([...document.querySelectorAll('button')].find((b) => b.textContent.includes('Arrêter')))`);
    });
    await clickButton('Arrêter');
    provider.hold = false;
    await waitCheck('tâche arrêtée', async () => {
      if (store.listTasks()[0]?.status !== 'stopped') return false;
      return js(`document.body.innerText.includes('Tâche arrêtée')`);
    });
    const stoppedTask = store.listTasks()[0];
    checks.consoleStop = stoppedTask?.status === 'stopped';
    check(checks.consoleStop, 'L’arrêt de la tâche Console n’est pas enregistré.');
    result.counts.tasks = store.listTasks().length;

    // 3. Modèles : ajout, validation, modification, poids, statut, suppression.
    await nav('Modèles', 'Hub des modèles');
    await waitCheck('liste des modèles', () =>
      js(`document.body.innerText.includes('2 modèle(s) enregistré(s)')`),
    );
    await clickButton('Ajouter un modèle');
    await waitCheck('modale d’ajout', () =>
      js(`document.querySelector('[role="dialog"]')?.innerText.includes('Ajouter un modèle')`),
    );
    await modalClick('Ajouter');
    await waitCheck('validation du modèle', () =>
      js(`document.querySelector('[role="dialog"]')?.innerText.includes('obligatoires')`),
    );
    check(
      await js(`document.querySelector('[role="dialog"]')?.innerText.includes('obligatoires')`),
      'La validation du formulaire de modèle ne s’affiche pas.',
    );
    await setField('#model-name', 'Gamma');
    await setField('#model-provider', '127.0.0.1');
    await setField('#model-api', 'gamma');
    await modalClick('Ajouter');
    await waitCheck('modèle Gamma créé', () =>
      js(`!document.querySelector('[role="dialog"]') && document.body.innerText.includes('Gamma')`),
    );
    const gamma = store.listModels().find((model) => model.name === 'Gamma');
    check(Boolean(gamma), 'Le modèle Gamma n’est pas créé dans le backend réel.');

    await clickAria('Modifier Gamma');
    await waitCheck('modale de modification', () =>
      js(`document.querySelector('[role="dialog"]')?.innerText.includes('Modifier le modèle')`),
    );
    await setField('#model-name', 'Gamma Plus');
    await modalClick('Enregistrer');
    await waitCheck('modèle renommé', () =>
      js(`!document.querySelector('[role="dialog"]') && document.body.innerText.includes('Gamma Plus')`),
    );
    check(
      store.listModels().some((model) => model.name === 'Gamma Plus'),
      'Le modèle renommé n’est pas persisté.',
    );

    const gammaId = store.listModels().find((model) => model.name === 'Gamma Plus')?.id;
    await setField(`#weight-${gammaId}`, '2.25');
    await waitCheck(
      'poids enregistré après temporisation',
      () => store.getModel(gammaId)?.weight === 2.25,
      3000,
    );
    check(store.getModel(gammaId)?.weight === 2.25, 'Le poids du modèle n’est pas enregistré.');

    await modelButton('Gamma Plus', 'Désactiver');
    await waitCheck('modèle désactivé', async () => {
      if (store.getModel(gammaId)?.status !== 'inactive') return false;
      return js(`(() => {
        const card = [...document.querySelectorAll('article')].find((item) =>
          item.textContent.includes('Gamma Plus'));
        return Boolean(card && [...card.querySelectorAll('button')].some((item) =>
          item.textContent.trim() === 'Activer'));
      })()`);
    });
    await modelButton('Gamma Plus', 'Activer');
    await waitCheck('modèle réactivé', async () => {
      if (store.getModel(gammaId)?.status !== 'active') return false;
      return js(`(() => {
        const card = [...document.querySelectorAll('article')].find((item) =>
          item.textContent.includes('Gamma Plus'));
        return Boolean(card && [...card.querySelectorAll('button')].some((item) =>
          item.textContent.trim() === 'Désactiver'));
      })()`);
    });
    check(store.getModel(gammaId)?.status === 'active', 'Le statut du modèle ne bascule pas.');

    await clickAria('Supprimer Gamma Plus');
    await waitCheck('confirmation de suppression', () =>
      js(`document.querySelector('[role="dialog"]')?.innerText.includes('Supprimer Gamma Plus')`),
    );
    await modalClick('Supprimer');
    await waitCheck('modèle supprimé', () =>
      js(`!document.querySelector('[role="dialog"]') && document.body.innerText.includes('2 modèle(s) enregistré(s)')`),
    );
    check(store.listModels().length === 2, 'La suppression du modèle n’est pas persistée.');

    // 3b. Trio de comparaison : sélection dynamique via /models, sans écrasement, puis nettoyage.
    const trioClick = await clickButton('Trio de comparaison');
    const trioAdded = await waitCheck('trio de comparaison ajouté', async () => {
      if (store.listModels().length !== 5) return false;
      return js(`document.body.innerText.includes('5 modèle(s) enregistré(s)') &&
        document.body.innerText.includes('gamma') &&
        document.body.innerText.includes('delta') &&
        document.body.innerText.includes('epsilon') &&
        document.body.innerText.includes('Fournisseur local')`);
    });
    const trioAgainClick = await clickButton('Trio de comparaison');
    const trioAlready = await waitCheck('trio déjà configuré', () =>
      js(`document.body.innerText.includes('Trio Fournisseur local déjà configuré.')`),
    );
    const trioModels = store.listModels().filter((model) =>
      ['gamma', 'delta', 'epsilon'].includes(model.name),
    );
    const trioKeptExisting = store.listModels().some((model) => model.name === 'alpha') &&
      store.listModels().some((model) => model.name === 'beta');
    checks.trio = Boolean(
      trioClick === 'clicked' &&
        trioAdded &&
        trioAgainClick === 'clicked' &&
        trioAlready &&
        trioModels.length === 3 &&
        trioModels.every((model) => model.status === 'active' && model.provider === 'Fournisseur local') &&
        trioKeptExisting,
    );
    check(checks.trio, 'Le trio de comparaison ne s’ajoute pas correctement.');
    for (const row of trioModels) store.deleteModel(row.id);
    await nav('Journal', 'Journal de bord');
    await nav('Modèles', 'Hub des modèles');
    await waitCheck('retour à deux modèles après trio', () =>
      js(`document.body.innerText.includes('2 modèle(s) enregistré(s)')`),
    );

    // 3c. Synchronisation complète : ajoute tous les modèles disponibles, sans doublon.
    const syncClick = await clickButton('Ajouter tous les modèles disponibles');
    const syncAdded = await waitCheck('tous les modèles disponibles ajoutés', async () => {
      if (store.listModels().length !== 6) return false;
      return js(`document.body.innerText.includes('6 modèle(s) enregistré(s)') &&
        document.body.innerText.includes('gamma') &&
        document.body.innerText.includes('delta') &&
        document.body.innerText.includes('epsilon') &&
        document.body.innerText.includes('zeta')`);
    });
    await waitCheck('bouton de synchronisation prêt', () =>
      js(`(() => {
        const button = [...document.querySelectorAll('button')].find((item) =>
          item.textContent.includes('Ajouter tous les modèles disponibles'));
        return Boolean(button && !button.disabled);
      })()`),
    );
    const syncAgainClick = await clickButton('Ajouter tous les modèles disponibles');
    const syncAlready = await waitCheck('synchronisation sans doublon', () =>
      js(`document.body.innerText.includes('Tous les modèles disponibles sont déjà configurés (6).')`),
    );
    const syncModels = store.listModels().filter((model) =>
      ['gamma', 'delta', 'epsilon', 'zeta'].includes(model.name),
    );
    checks.syncAll = Boolean(
      syncClick === 'clicked' &&
        syncAdded &&
        syncAgainClick === 'clicked' &&
        syncAlready &&
        syncModels.length === 4 &&
        syncModels.every((model) => model.status === 'active' && model.provider === 'Fournisseur local'),
    );
    check(checks.syncAll, 'L’ajout de tous les modèles disponibles ne fonctionne pas.');
    // 3d. Dernière synchronisation automatique : résultat succès puis panne fournisseur.
    store.setModelSync({
      at: '2026-12-19T17:45:00.000Z',
      status: 'ok',
      provider: 'Fournisseur local',
      total: 6,
      added: 4,
      skipped: 2,
      error: '',
      addedNames: ['gamma', 'delta', 'epsilon', 'zeta'],
    });
    await nav('Journal', 'Journal de bord');
    await nav('Modèles', 'Hub des modèles');
    const syncStatusOk = await waitCheck('dernière synchronisation réussie affichée', () =>
      js(`document.body.innerText.includes('Dernière synchronisation automatique') &&
        document.body.innerText.includes('4 nouveau(x) modèle(s) ajouté(s) (gamma, delta, epsilon, zeta) depuis Fournisseur local')`),
    );
    store.setModelSync({
      at: '2026-12-19T17:50:00.000Z',
      status: 'error',
      provider: 'Fournisseur local',
      total: 0,
      added: 0,
      skipped: 0,
      error: 'Délai dépassé',
      addedNames: [],
    });
    await nav('Journal', 'Journal de bord');
    await nav('Modèles', 'Hub des modèles');
    const syncStatusError = await waitCheck('panne de synchronisation affichée', () =>
      js(`document.body.innerText.includes('Dernière synchronisation automatique') &&
        document.body.innerText.includes('Le fournisseur Fournisseur local n’a pas répondu : Délai dépassé') &&
        Boolean(document.querySelector('[data-sync-status="error"]'))`),
    );
    checks.syncStatus = Boolean(syncStatusOk && syncStatusError);
    check(checks.syncStatus, 'La dernière synchronisation automatique ne s’affiche pas correctement.');
    for (const row of syncModels) store.deleteModel(row.id);
    await nav('Journal', 'Journal de bord');
    await nav('Modèles', 'Hub des modèles');
    await waitCheck('retour à deux modèles après synchronisation', () =>
      js(`document.body.innerText.includes('2 modèle(s) enregistré(s)')`),
    );

    await store.flush();
    const localBackupFile = `${store.dbFile()}.sauvegarde-e2e`;
    fs.copyFileSync(store.dbFile(), localBackupFile);
    checks.localBackupFile = fs.existsSync(localBackupFile);

    const alphaId = store.listModels().find((model) => model.name === 'alpha')?.id;
    await setField(`#weight-${alphaId}`, '1.4');
    await sleep(50);
    await nav('Paramètres', 'Paramètres');
    await waitCheck('poids envoyé en quittant la page', () => store.getModel(alphaId)?.weight === 1.4);
    check(store.getModel(alphaId)?.weight === 1.4, 'Le poids en attente n’est pas envoyé en quittant la page.');

    // 4. Paramètres : connexion, enregistrement, stockage, export, cerveau, sauvegardes, clé.
    await waitCheck('paramètres chargés', () =>
      js(`Boolean(document.querySelector('#settings-base')) && document.querySelector('#settings-base').value === ${JSON.stringify(provider.baseUrl)}`),
    );
    await clickButton('Tester');
    await waitCheck('test de connexion', () =>
      js(`document.body.innerText.includes('6 modèle(s) disponible(s).')`),
    );
    check(
      await js(`document.body.innerText.includes('6 modèle(s) disponible(s).')`),
      'Le test de connexion des Paramètres échoue.',
    );

    await setField('#settings-parallel', '2');
    await setField('#settings-timeout', '30000');
    await setField('#settings-calls', '100');
    await setField('#settings-tokens', '500000');
    await setCheckbox('Utiliser un modèle juge', false);
    await setCheckbox('Mode expert', false);
    await clickButton('Enregistrer les paramètres');
    await waitCheck('paramètres enregistrés', async () => {
      const saved = store.getSettings();
      if (
        !(
          saved.maxParallel === 2 &&
          saved.timeoutMs === 30000 &&
          saved.dailyCallLimit === 100 &&
          saved.dailyTokenLimit === 500000 &&
          saved.autoJudge === false &&
          saved.expertMode === false
        )
      ) {
        return false;
      }
      return js(`document.body.innerText.includes('Paramètres enregistrés.')`);
    });
    check(
      await js(`document.body.innerText.includes('Paramètres enregistrés.')`),
      'La notification d’enregistrement des paramètres est absente.',
    );
    await waitCheck('champ clé API vidé', () =>
      js(`document.querySelector('#settings-key')?.value === ''`),
    );
    check(
      (await js(`document.querySelector('#settings-key')?.value`)) === '',
      'Le champ de la clé API n’est pas vidé après enregistrement.',
    );

    // 4b. Panneau MCP : Snow Shot et Hex restent intacts après insertion de MarkItDown.
    await waitCheck('panneau MCP chargé', () =>
      js(`(() => {
        const heading = [...document.querySelectorAll('h2')].find((item) =>
          item.textContent.includes('Serveurs MCP externes'));
        const section = heading?.closest('section');
        const area = section?.querySelector('#mcp-servers');
        return Boolean(section && area && area.value.trim() === '[]');
      })()`),
    );
    const clickMcpTemplate = async (label) => {
      const status = await js(`(() => {
        const heading = [...document.querySelectorAll('h2')].find((item) =>
          item.textContent.includes('Serveurs MCP externes'));
        const section = heading?.closest('section');
        const button = [...(section?.querySelectorAll('button') || [])].find((item) =>
          item.textContent.replace(/\\s+/g, ' ').trim() === ${JSON.stringify(label)});
        if (!button) return 'missing-button';
        if (button.disabled) return 'disabled';
        button.click();
        return 'clicked';
      })()`);
      if (status !== 'clicked') throw new Error(`Bouton MCP « ${label} » : ${status}`);
      return status;
    };
    await clickMcpTemplate('Insérer le modèle Snow Shot');
    await waitCheck('modèle Snow Shot inséré dans le panneau MCP', () =>
      js(`(() => {
        const area = document.querySelector('#mcp-servers');
        if (!area) return false;
        try {
          const rows = JSON.parse(area.value);
          return Array.isArray(rows) && rows.length === 1 && rows[0].name === 'snow-shot';
        } catch {
          return false;
        }
      })()`),
    );
    await clickMcpTemplate('Insérer le modèle Hex');
    await waitCheck('modèle Hex inséré dans le panneau MCP', () =>
      js(`(() => {
        const area = document.querySelector('#mcp-servers');
        if (!area) return false;
        try {
          const rows = JSON.parse(area.value);
          return Array.isArray(rows) && rows.length === 2 &&
            rows[0].name === 'snow-shot' && rows[1].name === 'hex';
        } catch {
          return false;
        }
      })()`),
    );
    const mcpBeforeMarkItDown = await js(`(() => {
      try {
        return JSON.parse(document.querySelector('#mcp-servers').value);
      } catch {
        return null;
      }
    })()`);
    const markitdownClick = await clickMcpTemplate('Insérer le modèle MarkItDown');
    await waitCheck('modèle MarkItDown inséré dans le panneau MCP', () =>
      js(`(() => {
        const area = document.querySelector('#mcp-servers');
        if (!area) return false;
        try {
          const rows = JSON.parse(area.value);
          const row = Array.isArray(rows) && rows.length === 3 ? rows[2] : null;
          return Boolean(
            row &&
              row.name === 'markitdown' &&
              row.command === 'markitdown-mcp' &&
              Array.isArray(row.args) && row.args.length === 0 &&
              row.enabled === true &&
              Array.isArray(row.allowedTools) &&
              row.allowedTools.length === 1 &&
              row.allowedTools[0] === 'convert_to_markdown'
          );
        } catch {
          return false;
        }
      })()`),
    );
    const mcpAfterMarkItDown = await js(`(() => {
      try {
        return JSON.parse(document.querySelector('#mcp-servers').value);
      } catch {
        return null;
      }
    })()`);
    const mcpOtherTemplatesPreserved = Boolean(
      Array.isArray(mcpBeforeMarkItDown) &&
        mcpBeforeMarkItDown.length === 2 &&
        Array.isArray(mcpAfterMarkItDown) &&
        mcpAfterMarkItDown.length === 3 &&
        JSON.stringify(mcpAfterMarkItDown.slice(0, 2)) === JSON.stringify(mcpBeforeMarkItDown) &&
        mcpBeforeMarkItDown[0].name === 'snow-shot' &&
        mcpBeforeMarkItDown[1].name === 'hex',
    );
    const mcpPanelText = await js(`document.body.innerText.replace(/\\s+/g, ' ')`);
    const mcpMarkitdownRendered = Boolean(
      mcpPanelText.includes('Snow Shot (externe)') &&
        mcpPanelText.includes('Hex (externe, lecture seule)') &&
        mcpPanelText.includes('MarkItDown (externe, stdio)') &&
        mcpPanelText.includes('Liste blanche stricte appliquée même avec allowedTools') &&
        mcpPanelText.includes('convert_to_markdown seulement') &&
        mcpPanelText.includes('dossier autorisé') &&
        mcpPanelText.includes('toujours 62 outils, aucun nouvel outil') &&
        mcpPanelText.includes('Insérer le modèle MarkItDown'),
    );
    await clickButton('Enregistrer les serveurs MCP');
    await waitCheck('serveurs MCP enregistrés avec MarkItDown', () => {
      try {
        const saved = JSON.parse(store.getSettings().mcpServers);
        return Array.isArray(saved) && saved.length === 3 &&
          JSON.stringify(saved) === JSON.stringify(mcpAfterMarkItDown);
      } catch {
        return false;
      }
    });
    await waitCheck('notification MCP enregistrée', () =>
      js(`document.body.innerText.includes('Serveurs MCP enregistrés.')`),
    );
    const mcpSavedRows = JSON.parse(store.getSettings().mcpServers);
    const mcpSavedPreserved = Boolean(
      Array.isArray(mcpSavedRows) &&
        mcpSavedRows.length === 3 &&
        mcpSavedRows[2].name === 'markitdown' &&
        JSON.stringify(mcpSavedRows.slice(0, 2)) === JSON.stringify(mcpBeforeMarkItDown) &&
        JSON.stringify(mcpSavedRows) === JSON.stringify(mcpAfterMarkItDown),
    );
    const modelsAfterMcp = store.listModels();
    const modelsIntactAfterMcp =
      modelsAfterMcp.length === 2 &&
      modelsAfterMcp.map((model) => model.name).sort().join(',') === 'alpha,beta';
    const toolNamesAfterMarkItDown = Object.keys(capabilities.CAPABILITIES);
    const toolCountAfterMarkItDown = toolNamesAfterMarkItDown.length;
    const markitdownToolAbsent = !toolNamesAfterMarkItDown.some((name) =>
      name.toLowerCase().includes('markitdown'),
    );
    await nav('Agent', 'Agent');
    await waitCheck('onglets Agent chargés après insertion MarkItDown', () =>
      js(`document.querySelectorAll('[role="tab"]').length > 0`),
    );
    const tabCountAfterMarkItDown = await js(`document.querySelectorAll('[role="tab"]').length`);
    await nav('Paramètres', 'Paramètres');
    await waitCheck('paramètres rechargés après contrôle MCP', () =>
      js(`(() => {
        try {
          const rows = JSON.parse(document.querySelector('#mcp-servers')?.value || '[]');
          return Boolean(document.querySelector('#settings-calls')) &&
            Array.isArray(rows) &&
            rows.length === 3 &&
            rows.some((row) => row.name === 'markitdown');
        } catch {
          return false;
        }
      })()`),
    );
    const mcpReloaded = await js(`(() => {
      try {
        return JSON.parse(document.querySelector('#mcp-servers').value);
      } catch {
        return null;
      }
    })()`);
    const mcpReloadedWithMarkItDown = Boolean(
      Array.isArray(mcpReloaded) &&
        mcpReloaded.length === 3 &&
        JSON.stringify(mcpReloaded) === JSON.stringify(mcpAfterMarkItDown),
    );
    checks.mcpPanel = Boolean(
      markitdownClick === 'clicked' &&
        mcpOtherTemplatesPreserved &&
        mcpMarkitdownRendered &&
        mcpSavedPreserved &&
        mcpReloadedWithMarkItDown &&
        modelsIntactAfterMcp &&
        toolCountAfterMarkItDown === 62 &&
        markitdownToolAbsent &&
        tabCountAfterMarkItDown === 12,
    );
    check(
      checks.mcpPanel,
      `Panneau MCP ou contraintes invalides : autres=${mcpOtherTemplatesPreserved}, rendu=${mcpMarkitdownRendered}, enregistré=${mcpSavedPreserved}, rechargé=${mcpReloadedWithMarkItDown}, modèles=${modelsIntactAfterMcp}, outils=${toolCountAfterMarkItDown}, onglets=${tabCountAfterMarkItDown}.`,
    );

    await store.flush();
    // Échec d'écriture volontaire : le fichier est en lecture seule (EPERM attendu sous Windows).
    fs.chmodSync(store.dbFile(), 0o444);
    await setField('#settings-calls', '150');
    await clickButton('Enregistrer les paramètres');
    await waitCheck('alerte de stockage', () =>
      js(`document.body.innerText.includes('Données non enregistrées')`),
    );
    check(Boolean(store.storageStatus().writeError), 'L’échec d’écriture n’est pas signalé par le stockage.');
    fs.chmodSync(store.dbFile(), 0o666);
    await clickButton('Réessayer');
    await waitCheck('alerte de stockage retirée', async () => {
      if (store.storageStatus().writeError) return false;
      return js(`!document.body.innerText.includes('Données non enregistrées')`);
    });
    await store.flush();
    check(
      store.getSettings().dailyCallLimit === 150 && store.storageStatus().writeError === null,
      'La nouvelle tentative de stockage n’enregistre pas les données.',
    );

    await clickButton('Exporter les données');
    await waitCheck('export chiffré', async () => {
      if (!fs.existsSync(exportPath)) return false;
      return js(`document.body.innerText.includes('Export enregistré')`);
    });
    const exportRaw = fs.readFileSync(exportPath, 'utf8');
    const exportJson = JSON.parse(exportRaw);
    checks.export =
      exportJson.format === 'nexus-enc' &&
      typeof exportJson.payload === 'string' &&
      exportJson.payload.length > 0 &&
      !exportRaw.includes('sk-test-reel') &&
      !exportRaw.includes('Tâche réelle');
    check(checks.export, 'L’export n’est pas chiffré ou contient des données en clair.');

    if (dialogsPatched) {
      await clickButton('Changer de dossier');
      await waitCheck('dossier du cerveau changé', async () => {
        const current = store.getSettings();
        if (
          !(
            current.obsidianEnabled === true &&
            path.resolve(current.obsidianVault).toLowerCase() === path.resolve(brainDir2).toLowerCase() &&
            fs.existsSync(brainDir2)
          )
        ) {
          return false;
        }
        return js(`document.body.innerText.toLowerCase().includes(${JSON.stringify(brainDir2.toLowerCase())})`);
      }, 30000);
      check(fs.existsSync(brainDir2), 'Le nouveau dossier du cerveau n’est pas créé.');
    }
    await setField('#settings-brain-size', '1024');
    await clickButton('Enregistrer la taille');
    await waitCheck('taille du cerveau enregistrée', () => store.getSettings().brainLimitMb === 1024, 30000);
    await waitCheck('bouton désactiver disponible', () =>
      js(`Boolean([...document.querySelectorAll('button')].find((b) => b.textContent.includes('Désactiver') && !b.disabled))`),
    );
    await clickButton('Désactiver');
    await waitCheck('mémoire désactivée', () =>
      js(`!document.body.innerText.includes('Désactiver') || document.body.innerText.includes('Créer le vault')`),
    );
    check(store.getSettings().obsidianEnabled === false, 'La mémoire Obsidian ne se désactive pas.');
    await waitCheck('vault proposé', () =>
      js(`document.body.innerText.includes('Créer le vault')`),
    );
    await clickButton('Créer le vault');
    await waitCheck('vault réactivé', async () => {
      if (store.getSettings().obsidianEnabled !== true) return false;
      return js(`Boolean([...document.querySelectorAll('button')].find((b) => b.textContent.includes('Ouvrir le dossier')))`);
    }, 30000);
    check(store.getSettings().brainLimitMb === 1024, 'La taille du cerveau n’est pas conservée.');
    if (shellPatched) {
      await clickButton('Ouvrir le dossier');
      await waitCheck('ouverture du dossier', () => shellOpened.length > 0);
      check(shellOpened.length > 0, 'Le dossier du cerveau ne s’ouvre pas.');
    }
    await clickButton('Ouvrir le journal');
    await waitCheck('ouverture du journal', () => openLogCalls > 0);
    check(openLogCalls > 0, 'Le journal ne s’ouvre pas.');

    await waitCheck('sauvegarde locale listée', () =>
      js(`document.body.innerText.includes('Sauvegardes locales') && document.body.innerText.includes('Restaurer la copie')`),
    );
    check(
      await js(`document.body.innerText.includes('Restaurer la copie')`),
      'La copie locale réelle n’est pas listée.',
    );
    await clickButton('Restaurer la copie');
    await waitCheck('confirmation copie locale', () =>
      js(`document.querySelector('[role="dialog"]')?.innerText.includes('Restaurer cette copie ?')`),
    );
    await modalClick('Annuler');
    await waitCheck('confirmation copie fermée', () =>
      js(`!document.querySelector('[role="dialog"]')`),
    );

    await clickButton('Créer une sauvegarde complète');
    await waitCheck('sauvegarde complète créée', () =>
      js(`document.body.innerText.includes('Sauvegarde complète créée') && document.body.innerText.includes('Tester la restauration')`),
    );
    const backupsAfterCreate = backup.list(dataDir);
    const firstBackup = backupsAfterCreate[0];
    checks.fullBackup =
      backupsAfterCreate.length >= 1 &&
      Boolean(firstBackup?.name) &&
      fs.existsSync(path.join(backup.backupsDir(dataDir), firstBackup.name));
    check(checks.fullBackup, 'La sauvegarde complète n’est pas créée sur disque.');
    await clickButton('Tester la restauration');
    await waitCheck('test de restauration réussi', () =>
      js(`document.body.innerText.includes('Test réussi')`),
    );
    check(
      await js(`document.body.innerText.includes('Test réussi')`),
      'Le test de restauration de la sauvegarde complète échoue.',
    );

    await clickButton('Supprimer la clé enregistrée');
    await waitCheck('confirmation suppression clé', () =>
      js(`document.body.innerText.includes('Oui, supprimer')`),
    );
    await clickButton('Oui, supprimer');
    await waitCheck('clé supprimée', () => store.getSettings().apiKey === '');
    check(store.getSettings().apiKey === '', 'La clé API n’est pas supprimée.');
    await nav('Modèles', 'Hub des modèles');
    await waitCheck('avertissement sans clé', () =>
      js(`document.body.innerText.includes('Sans clé API')`),
    );
    check(
      await js(`document.body.innerText.includes('Sans clé API')`),
      'L’avertissement sans clé API est absent du Hub.',
    );
    await nav('Paramètres', 'Paramètres');
    await waitCheck('paramètres rechargés', () => js(`Boolean(document.querySelector('#settings-key'))`));
    await setField('#settings-key', 'sk-test-reel-2');
    await clickButton('Enregistrer les paramètres');
    await waitCheck('nouvelle clé enregistrée', () => store.getSettings().apiKey === 'sk-test-reel-2');
    check(store.getSettings().apiKey === 'sk-test-reel-2', 'La nouvelle clé API n’est pas enregistrée.');

    // 5. Chat : envoi réel, persistance, effacement, erreur et restauration de la saisie.
    await nav('Chat', 'Chat');
    await waitCheck('chat prêt', () =>
      js(`Boolean(document.querySelector('#chat-input')) && document.body.innerText.includes('Démarrez la conversation')`),
    );
    await setField('#chat-input', 'Bonjour depuis le chat réel');
    await clickAria('Envoyer le message');
    await waitCheck('réponse du chat', () =>
      js(`document.body.innerText.includes('Bonjour depuis le chat réel') && document.body.innerText.includes('Réponse de')`),
    );
    const chatAfterSend = store.listChat();
    checks.chatSend =
      chatAfterSend.length >= 2 &&
      chatAfterSend.some((message) => message.role === 'user' && message.content === 'Bonjour depuis le chat réel') &&
      chatAfterSend.some((message) => message.role === 'agent' && message.content.includes('Réponse de'));
    check(checks.chatSend, 'Le message du chat n’est pas enregistré par le vrai noyau.');
    check(
      (await js(`document.querySelector('#chat-input')?.value`)) === '',
      'Le champ du chat n’est pas vidé après envoi.',
    );

    await nav('Journal', 'Journal de bord');
    await nav('Chat', 'Chat');
    await waitCheck('historique du chat rechargé', () =>
      js(`document.body.innerText.includes('Bonjour depuis le chat réel') && document.body.innerText.includes('Réponse de')`),
    );
    check(true, 'Historique du chat rechargé.');

    await clickAria('Effacer la conversation');
    await waitCheck('confirmation effacement chat', () =>
      js(`document.querySelector('[role="dialog"]')?.innerText.includes('Effacer la conversation ?')`),
    );
    await modalClick('Effacer');
    await waitCheck('chat effacé', () =>
      js(`document.body.innerText.includes('Démarrez la conversation') && document.body.innerText.includes('Conversation effacée.')`),
    );
    check(store.listChat().length === 0, 'La conversation n’est pas effacée.');

    provider.fail = true;
    await setField('#chat-input', 'Question perdue');
    await clickAria('Envoyer le message');
    await waitCheck(
      'erreur fournisseur dans le chat',
      () =>
        js(`Boolean(document.querySelector('[role="alert"]')) && document.querySelector('[role="alert"]').textContent.includes('Fournisseur indisponible')`),
      20000,
    );
    await waitCheck('saisie restaurée après erreur', () =>
      js(`document.querySelector('#chat-input')?.value === 'Question perdue'`),
    );
    provider.fail = false;
    check(
      (await js(`document.querySelector('#chat-input')?.value`)) === 'Question perdue',
      'La saisie du chat n’est pas restaurée après une erreur.',
    );
    await setField('#chat-input', '');
    check(store.listChat().length === 0, 'Un échec du chat ne doit pas ajouter de message.');

    // 6. Évolution : cycle réel avec scores calculés par une tâche réelle.
    await nav('Évolution', 'Optimisation des paramètres');
    await waitCheck('cycle disponible', () =>
      js(`Boolean([...document.querySelectorAll('button')].find((b) => b.textContent.includes('Déclencher un cycle') && !b.disabled))`),
    );
    const beforeEvolution = {
      generation: store.stats().state.generation,
      cycles: store.listGenerations().length,
    };
    await clickButton('Déclencher un cycle');
    await waitCheck('cycle terminé', async () => {
      if (store.listGenerations().length <= beforeEvolution.cycles) return false;
      if (store.stats().state.generation <= beforeEvolution.generation) return false;
      return js(`document.body.innerText.includes('GÉNÉRATION')`);
    }, 30000);
    const latestGeneration = store.listGenerations().at(-1);
    checks.evolution =
      store.stats().state.generation > beforeEvolution.generation &&
      latestGeneration?.generation > 0 &&
      (await js(`document.body.innerText.includes('GÉNÉRATION')`));
    check(checks.evolution, 'Le cycle d’évolution n’est pas exécuté ou affiché.');
    if (webglSmoke) {
      await waitCheck('carte 3D évolution WebGL', () => js(`(() => {
        const map = document.querySelector('#evolution-map');
        const canvas = map?.querySelector('[data-evolution-map-canvas] canvas');
        return Boolean(map) && map.getAttribute('data-evolution-map') === 'ready'
          && Boolean(canvas && canvas.width > 0 && canvas.height > 0)
          && !map.querySelector('[data-evolution-map-fallback="webgl2"]')
          && Boolean(map.textContent && map.textContent.includes('Carte 3D de l’évolution'))
          && Boolean(map.textContent && map.textContent.includes('génération(s)'))
          && Boolean(document.querySelector('#evolution-map-title'));
      })()`), 30000);
      checks.evolutionMapWebgl = true;
    } else {
      await waitCheck('carte 3D évolution repli', () => js(`(() => {
        const map = document.querySelector('#evolution-map');
        return Boolean(map) && map.getAttribute('data-evolution-map') === 'fallback'
          && Boolean(map.querySelector('[data-evolution-map-fallback="webgl2"]'))
          && Boolean(map.textContent && map.textContent.includes('Carte 3D de l’évolution'))
          && document.body.innerText.toLowerCase().includes('graphique svg et le json du génome restent affichés')
          && Boolean(document.querySelector('#evolution-map-title'));
      })()`));
      checks.evolutionMapFallback = true;
    }
    result.counts.generations = store.listGenerations().length;

    // 7. Journal : flux réel, filtres et compteurs.
    await nav('Journal', 'Journal de bord');
    const journalExpected = {
      events: store.stats().events.length,
      tasks: store.listTasks().length,
    };
    await waitCheck('journal chargé', async () => {
      const count = await js(`document.querySelectorAll('ol.relative > li').length`);
      return count === journalExpected.events + journalExpected.tasks;
    });
    check(
      (await js(`document.querySelectorAll('ol.relative > li').length`)) ===
        journalExpected.events + journalExpected.tasks,
      'Le flux du journal ne correspond pas aux données réelles.',
    );
    const clickFilter = async (label) => {
      const clicked = await js(`(() => {
        const button = [...document.querySelectorAll('button[aria-pressed]')].find((item) =>
          item.textContent.replace(/\\s+/g, ' ').trim() === ${JSON.stringify(label)});
        if (!button) return false;
        button.click();
        return true;
      })()`);
      if (!clicked) throw new Error(`Filtre introuvable : ${label}`);
    };
    await clickFilter('Tâches');
    await waitCheck('filtre tâches', async () =>
      (await js(`document.querySelectorAll('ol.relative > li').length`)) === journalExpected.tasks,
    );
    check(
      await js(`document.body.textContent.includes('Tâche orchestrée') && document.body.textContent.includes('Tâche arrêtée')`),
      'Le filtre Tâches du journal n’affiche pas les tâches réelles.',
    );
    await clickFilter('Évolution');
    await waitCheck('filtre évolution', async () =>
      (await js(`document.querySelectorAll('ol.relative > li').length`)) === journalExpected.events,
    );
    check(
      await js(`document.body.innerText.includes('GÉN')`),
      'Le filtre Évolution du journal n’affiche pas les cycles réels.',
    );
    await clickFilter('Tous');
    await waitCheck('filtre tous', async () =>
      (await js(`document.querySelectorAll('ol.relative > li').length`)) ===
      journalExpected.events + journalExpected.tasks,
    );

    // 8. Routes légales et redirection des routes inconnues.
    await nav('Paramètres', 'Paramètres');
    const privacyClicked = await js(`(() => {
      const link = [...document.querySelectorAll('a')].find((item) =>
        item.textContent.includes('Confidentialité (RGPD)'));
      if (!link) return false;
      link.click();
      return true;
    })()`);
    check(privacyClicked, 'Le lien Confidentialité est introuvable.');
    await waitCheck('page confidentialité', () =>
      js(`document.title.includes('Confidentialité') && document.body.innerText.includes('Confidentialité')`),
    );
    await js(`location.hash = '#/conditions'`);
    await waitCheck('page conditions', () =>
      js(`document.title.includes("Conditions d'utilisation") && document.body.innerText.includes("Conditions d'utilisation")`),
    );
    await js(`location.hash = '#/route-inconnue'`);
    await waitCheck('redirection route inconnue', () =>
      js(`location.hash === '#/console' && document.title.includes("Console d'orchestration")`),
    );
    check(true, 'Routes légales et redirection vérifiées.');

    // 9. Restauration complète réelle : créer une copie récente, modifier, restaurer.
    await nav('Paramètres', 'Paramètres');
    await waitCheck('sauvegardes complètes visibles', () =>
      js(`document.body.innerText.includes('Créer une sauvegarde complète')`),
    );
    const backupCountBefore = backup.list(dataDir).length;
    await clickButton('Créer une sauvegarde complète');
    await waitCheck('seconde sauvegarde complète', () => backup.list(dataDir).length > backupCountBefore);
    const latestBackupName = backup.list(dataDir)[0].name;
    const cyclesBeforeRestore = store.listGenerations().length;
    const tasksBeforeRestore = store.listTasks().length;

    await nav('Modèles', 'Hub des modèles');
    await clickButton('Ajouter un modèle');
    await waitCheck('modale temporaire', () =>
      js(`Boolean(document.querySelector('#model-name'))`),
    );
    await setField('#model-name', 'Temporaire');
    await setField('#model-provider', '127.0.0.1');
    await setField('#model-api', 'temp');
    await modalClick('Ajouter');
    await waitCheck('modèle temporaire créé', () => store.listModels().length === 3);

    await nav('Paramètres', 'Paramètres');
    await waitCheck('liste des sauvegardes complètes', () =>
      js(`document.body.innerText.includes(${JSON.stringify(latestBackupName)})`),
    );
    const clickedRestore = await js(`(() => {
      const item = [...document.querySelectorAll('section li')].find((li) =>
        li.textContent.includes(${JSON.stringify(latestBackupName)}));
      if (!item) return 'missing-item';
      const button = [...item.querySelectorAll('button')].find((b) =>
        b.textContent.replace(/\\s+/g, ' ').trim() === 'Restaurer');
      if (!button) return 'missing-button';
      if (button.disabled) return 'disabled';
      button.click();
      return 'clicked';
    })()`);
    if (clickedRestore !== 'clicked') throw new Error(`Restauration complète : ${clickedRestore}`);
    await waitCheck('confirmation restauration complète', () =>
      js(`document.querySelector('[role="dialog"]')?.innerText.includes('Restaurer cette sauvegarde complète ?')`),
    );
    await js(`(() => {
      const button = [...document.querySelectorAll('[role="dialog"] button')].find((item) =>
        item.textContent.replace(/\\s+/g, ' ').trim() === 'Restaurer');
      if (!button) return false;
      button.click();
      return true;
    })()`);
    await waitCheck(
      'restauration complète terminée',
      () =>
        store.listModels().length === 2 &&
        store.getSettings().apiKey === 'sk-test-reel-2' &&
        !store.listModels().some((model) => model.name === 'Temporaire'),
      25000,
    );
    await waitCheck('notification de restauration complète', () =>
      js(`document.body.innerText.includes('Restauration terminée')`),
      5000,
    );
    const restoredModels = store.listModels();
    checks.fullRestore =
      restoredModels.length === 2 &&
      !restoredModels.some((model) => model.name === 'Temporaire') &&
      store.listGenerations().length === cyclesBeforeRestore &&
      store.listTasks().length === tasksBeforeRestore &&
      store.getSettings().apiKey === 'sk-test-reel-2';
    check(checks.fullRestore, 'La restauration complète ne remet pas les données réelles en place.');

    await store.flush();
    const finalRaw = fs.readFileSync(store.dbFile(), 'utf8');
    checks.finalCiphertext =
      !finalRaw.includes('sk-test-reel') &&
      !finalRaw.includes('Question perdue') &&
      artifacts.mode() === 'sealed';
    check(checks.finalCiphertext, 'Le fichier de données final n’est pas chiffré.');
    checks.consoleErrors = consoleErrors.length === 0;
    check(consoleErrors.length === 0, `Erreurs console : ${JSON.stringify(consoleErrors)}`);
    checks.dialogsPatched = dialogsPatched;
    checks.shellPatched = shellPatched;
    result.counts.models = store.listModels().length;
    result.counts.chat = store.listChat().length;
    result.ok = result.errors.length === 0;
    await finish(result, result.ok ? 0 : 1);
  } catch (err) {
    result.errors.push(err?.message || String(err));
    result.ok = false;
    await finish(result, 1);
  }
});

app.on('window-all-closed', () => {
  app.quit();
});
