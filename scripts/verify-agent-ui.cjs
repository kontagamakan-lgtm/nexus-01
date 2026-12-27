/**
 * Test d'interface Electron : onglets Agent, boîte de confirmation et réglages agent.
 * Le script utilise un dossier temporaire, lance le noyau réel et le preload réel.
 * Il parcourt les douze onglets (dont Instincts, Évaluations et Revue), répond à deux
 * confirmations (accord puis refus), enregistre les réglages agent puis vérifie la persistance.
 * Il vérifie aussi le bouton « Ajouter « Fidélité visuelle » » sans ajout, l'ajout manuel
 * idempotent du scénario « Stickman - Portes d'approbation », l'import des packs Stickman et
 * UI UX Pro Max (compétence ui-ux-pro-max, commande /design-plan et quatre fiches de données :
 * source, épingles SHA-256, audit uiux_import, expansion de /design-plan sans modèle réel,
 * recherche BM25 réelle via skill_read avec query et auto-évolution intacte) et le panneau
 * des passeports, sans enregistrer de passeport.
 * Aucun appel externe n'est effectué.
 */
const fs = require('node:fs');
const http = require('node:http');
const os = require('node:os');
const path = require('node:path');
const { app, BrowserWindow } = require('electron');

const store = require('../electron/store.cjs');
const ipc = require('../electron/ipc.cjs');
const { createApproval } = require('../electron/approval.cjs');
const { createNotifier } = require('../electron/notifications.cjs');
const { createToolbox } = require('../electron/tools.cjs');
const { createRequests } = require('../electron/requests.cjs');
const { createAgent } = require('../electron/agent.cjs');
const { createAutonomy } = require('../electron/autonomy.cjs');
const scheduler = require('../electron/scheduler.cjs');
const projectMemory = require('../electron/project-memory.cjs');
const vault = require('../electron/vault.cjs');
const proposals = require('../electron/proposals.cjs');
const evolution = require('../electron/evolution.cjs');
const capabilities = require('../electron/capabilities.cjs');
const docIndex = require('../electron/doc-index.cjs');
const audit = require('../electron/audit.cjs');
const artifacts = require('../electron/artifacts.cjs');
const skills = require('../electron/skills.cjs');
const commands = require('../electron/commands.cjs');
const snapshots = require('../electron/snapshots.cjs');
const instructions = require('../electron/instructions.cjs');
const hooks = require('../electron/hooks.cjs');
const connections = require('../electron/connections.cjs');
const traces = require('../electron/traces.cjs');
const metrics = require('../electron/metrics.cjs');
const memory = require('../electron/memory.cjs');
const instincts = require('../electron/instincts.cjs');
const evals = require('../electron/evals.cjs');
const enquetePack = require('../electron/enquete-pack.cjs');
const aasPack = require('../electron/aas-pack.cjs');
const designDnaPack = require('../electron/design-dna-pack.cjs');
const designDnaScenario = require('../electron/design-dna-scenario.cjs');
const stickmanPack = require('../electron/stickman-pack.cjs');
const stickmanScenario = require('../electron/stickman-scenario.cjs');
const uiuxPack = require('../electron/ui-ux-pro-max-pack.cjs');
const designPassports = require('../electron/design-passports.cjs');
const packManifest = require('../electron/pack-manifest.cjs');
const mcpPolicy = require('../electron/mcp-policy.cjs');
const playwrightMcpPack = require('../electron/playwright-mcp-pack.cjs');
const publicApisPack = require('../electron/public-apis-pack.cjs');
const { createRealCrypto } = require('./e2e-crypto.cjs');

const baseDir = fs.mkdtempSync(path.join(os.tmpdir(), 'nexus-agent-ui-'));
const userDataDir = path.join(baseDir, 'user-data');
const dataDir = path.join(baseDir, 'data');
const allowedRoot = path.join(baseDir, 'root');
const documentsDir = path.join(baseDir, 'documents');
const brainDir = path.join(baseDir, 'brain');
for (const dir of [userDataDir, dataDir, allowedRoot, documentsDir, brainDir]) {
  fs.mkdirSync(dir, { recursive: true });
}
app.setPath('userData', userDataDir);
try {
  app.setPath('documents', documentsDir);
  app.setPath('desktop', path.join(baseDir, 'desktop'));
  app.setPath('downloads', path.join(baseDir, 'downloads'));
  fs.mkdirSync(path.join(baseDir, 'desktop'), { recursive: true });
  fs.mkdirSync(path.join(baseDir, 'downloads'), { recursive: true });
} catch {
  /* chemins système non modifiables */
}

const { encrypt, decrypt } = createRealCrypto('agent-ui');
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

let win = null;
let toolboxRef = null;
let mockServer = null;

async function waitFor(check, timeoutMs = 8000, intervalMs = 100) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      const value = await check();
      if (value) return value;
    } catch {
      /* page en cours de chargement ou element pas encore pret */
    }
    await sleep(intervalMs);
  }
  return false;
}

function broadcast(channel, payload) {
  for (const item of BrowserWindow.getAllWindows()) {
    if (!item.isDestroyed() && !item.webContents.isDestroyed()) {
      item.webContents.send(channel, payload);
    }
  }
}

function cleanup() {
  try {
    if (typeof docIndex.closeAll === 'function') docIndex.closeAll();
  } catch {
    /* index deja ferme */
  }
  try {
    if (toolboxRef) toolboxRef.close();
  } catch {
    /* navigateur deja ferme */
  }
  try {
    if (mockServer) {
      if (typeof mockServer.closeAllConnections === 'function') mockServer.closeAllConnections();
      mockServer.close();
    }
    mockServer = null;
  } catch {
    /* serveur deja ferme */
  }
  try {
    if (win && !win.isDestroyed()) win.destroy();
  } catch {
    /* fenetre deja fermee */
  }
  try {
    fs.rmSync(baseDir, { recursive: true, force: true });
  } catch {
    /* nettoyage best effort */
  }
}

async function finish(result, code) {
  try {
    await store.flush();
  } catch {
    /* nettoyage best effort */
  }
  cleanup();
  process.stdout.write(`AGENT_UI ${JSON.stringify(result)}\n`, () => app.exit(code));
}

app.whenReady().then(async () => {
  const result = {
    ok: false,
    tabLabels: [],
    tabs: {},
    tabActions: {},
    newPanels: {},
    autoEvolution: {},
    approval: {},
    settings: {},
    playwrightMcp: {},
    capabilities: {},
    agentFlow: {},
    errors: [],
  };
  const check = (condition, message) => {
    if (!condition) result.errors.push(message);
    return Boolean(condition);
  };

  try {
    fs.writeFileSync(
      path.join(allowedRoot, 'exemple.txt'),
      'Document de test pour l index. Le soleil brille.',
    );
    await store.init({ dir: dataDir, encrypt, decrypt });
    const artifactsState = await artifacts.init({ dir: dataDir, encrypt, decrypt });
    if (!artifactsState.ok) throw new Error('Chiffrement des artefacts indisponible.');
    store.saveSettings({
      baseUrl: 'http://127.0.0.1:9/v1',
      apiKey: 'cle-seed',
      autoJudge: false,
      maxParallel: 2,
      timeoutMs: 30000,
      expertMode: false,
      brainLimitMb: 123,
      obsidianEnabled: false,
      obsidianVault: brainDir,
      obsidianPrompted: true,
      onboardingDone: true,
      allowedRoot,
      webEnabled: false,
      browserEnabled: false,
      browserAllowedDomains: '',
      shellEnabled: false,
      notifyDesktop: true,
      agentMaxSteps: 8,
      contextBudgetTokens: 6000,
      autonomyMode: false,
      autonomyAllowDangerous: false,
      autonomyMaxCyclesPerDay: 5,
      evolutionEnabled: true,
      evolutionMaxCyclesPerDay: 3,
      weeklyBudgetUsd: 0,
      monthlyBudgetUsd: 0,
      priceInputPerM: 0,
      priceOutputPerM: 0,
      providers: [],
    });
    store.createModel({
      name: 'Alpha',
      provider: 'Local',
      api_model: 'alpha',
      specialty: 'general',
      temperature: 0.4,
    });
    proposals.create(dataDir, {
      title: 'Note de test UI',
      description: 'Créée pour la vérification.',
      action: { type: 'note', title: 'Note UI', body: 'Contenu de test.' },
      runId: 'seed-ui',
    });

    // Fournisseur local simulé pour le parcours contexte piloté, suggestions et connexion.
    const mock = { baseUrl: '', sockets: new Set(), requests: [] };
    mockServer = http.createServer((req, res) => {
      let raw = '';
      req.setEncoding('utf8');
      req.on('data', (chunk) => {
        raw += chunk;
      });
      req.on('end', () => {
        // Ferme chaque connexion locale : évite une socket keep-alive réutilisée trop tôt sous charge CI.
        res.setHeader('Connection', 'close');
        const url = String(req.url || '');
        if (req.method === 'GET' && /\/models$/.test(url)) {
          res.writeHead(200, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ data: [{ id: 'alpha' }] }));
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
        const messages = Array.isArray(body.messages) ? body.messages : [];
        const system = String(messages[0]?.content ?? '');
        const model = String(body.model || '');
        let text = '';
        if (system.includes('exécute aucun outil')) {
          mock.requests.push({ kind: 'eval', model, messages });
          text = 'Réponse locale suffisamment longue pour évaluer.';
        } else if (system.includes('réviseur de méthodes')) {
          mock.requests.push({ kind: 'skill_review', model, messages });
          text = '[]';
        } else if (system.includes('questions courtes')) {
          mock.requests.push({ kind: 'suggestion', model, messages });
          text = JSON.stringify(['Quels risques ?', 'Comment vérifier ?', 'Étape suivante ?']);
        } else {
          mock.requests.push({ kind: 'main', model, messages });
          const toolDone = messages.some((row) => String(row?.content || '').includes('[Résultat outil context_manage]'));
          text = toolDone
            ? `Réponse finale avec contexte épinglé (${model}).`
            : '<tool_call>{"name":"context_manage","arguments":{"action":"pin","text":"Objectif : garder le cap"}}</tool_call>';
        }
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(
          JSON.stringify({
            choices: [{ message: { content: text } }],
            usage: { prompt_tokens: 12, completion_tokens: 8, total_tokens: 20 },
          }),
        );
      });
    });
    mockServer.on('connection', (socket) => {
      mock.sockets.add(socket);
      socket.on('close', () => mock.sockets.delete(socket));
    });
    await new Promise((resolve) => mockServer.listen(0, '127.0.0.1', resolve));
    mock.baseUrl = `http://127.0.0.1:${mockServer.address().port}/v1`;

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
    const toolbox = createToolbox({
      dataDir,
      getSettings: store.getSettings,
      approval,
      BrowserWindow,
      baseDir: allowedRoot,
    });
    toolboxRef = toolbox;
    const requests = createRequests({ dataDir });
    const agent = createAgent({
      dataDir,
      toolbox,
      requests,
      store,
      approval,
      baseDir: allowedRoot,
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
    agent.markInterrupted();
    autonomy.markInterrupted();
    ipc.register({
      app,
      openLog: async () => true,
      exportData: async () => ({ canceled: true }),
      importData: async () => ({ canceled: true }),
      services: {
        dataDir,
        toolbox,
        agent,
        autonomy,
        approval,
        notifier,
        requests,
        reloadStore: async () => {
          await store.init({ dir: dataDir, encrypt, decrypt });
          await artifacts.init({ dir: dataDir, encrypt, decrypt });
        },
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
    const consoleErrors = [];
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

    await win.loadFile(path.join(__dirname, '..', 'dist', 'index.html'), { hash: '/agent' });
    const js = (code) => win.webContents.executeJavaScript(code);
    const clickButton = async (text, inDialog = false) =>
      js(`(() => {
        const root = ${inDialog ? "document.querySelector('[role=\"dialog\"]')" : 'document'};
        if (!root) return 'no-root';
        const button = [...root.querySelectorAll('button')].find((item) =>
          item.textContent.replace(/\\s+/g, ' ').trim().includes(${JSON.stringify(text)}),
        );
        if (!button) return 'missing-button';
        if (button.disabled) return 'disabled-button';
        button.click();
        return 'clicked';
      })()`);
    const openTab = async (label) => {
      const clicked = await js(`(() => {
        const button = [...document.querySelectorAll('[role="tab"]')].find((item) =>
          item.textContent.replace(/\\s+/g, ' ').trim().includes(${JSON.stringify(label)}),
        );
        if (!button) return false;
        button.click();
        return true;
      })()`);
      await sleep(150);
      return clicked;
    };
    const clickInSection = async (marker, text, exact = false) =>
      js(`(() => {
        const section = [...document.querySelectorAll('section')].find((el) =>
          el.innerText.includes(${JSON.stringify(marker)}),
        );
        if (!section) return 'missing-section';
        const button = [...section.querySelectorAll('button')].find((item) => {
          const label = item.textContent.replace(/\\s+/g, ' ').trim();
          return ${exact ? `label === ${JSON.stringify(text)}` : `label.includes(${JSON.stringify(text)})`};
        });
        if (!button) return 'missing-button';
        if (button.disabled) return 'disabled-button';
        button.click();
        return 'clicked';
      })()`);
    const setAria = async (label, value) =>
      js(`(() => {
        const el = [...document.querySelectorAll('input,textarea,select')].find((item) =>
          item.getAttribute('aria-label') === ${JSON.stringify(label)},
        );
        if (!el) return false;
        const proto = el.tagName === 'TEXTAREA'
          ? HTMLTextAreaElement.prototype
          : el.tagName === 'SELECT'
            ? HTMLSelectElement.prototype
            : HTMLInputElement.prototype;
        const setter = Object.getOwnPropertyDescriptor(proto, 'value')?.set;
        if (!setter) return false;
        setter.call(el, ${JSON.stringify(value)});
        el.dispatchEvent(new Event(el.tagName === 'SELECT' ? 'change' : 'input', { bubbles: true }));
        return true;
      })()`);
    const clickRowButton = async (rowText, buttonText, exact = false) =>
      js(`(() => {
        const item = [...document.querySelectorAll('li')].find((row) =>
          row.textContent.includes(${JSON.stringify(rowText)}),
        );
        if (!item) return 'missing-row';
        const button = [...item.querySelectorAll('button')].find((el) => {
          const label = el.textContent.replace(/\\s+/g, ' ').trim();
          return ${exact ? `label === ${JSON.stringify(buttonText)}` : `label.includes(${JSON.stringify(buttonText)})`};
        });
        if (!button) return 'missing-button';
        if (button.disabled) return 'disabled-button';
        button.click();
        return 'clicked';
      })()`);
    const clickByAria = async (label) =>
      js(`(() => {
        const button = [...document.querySelectorAll('button,input')].find((item) =>
          item.getAttribute('aria-label') === ${JSON.stringify(label)},
        );
        if (!button) return 'missing-button';
        if (button.disabled) return 'disabled-button';
        button.click();
        return 'clicked';
      })()`);

    const ready = await waitFor(
      () =>
        js(
          `document.querySelectorAll('[role="tab"]').length === 12 && (document.body.innerText.includes('Noyau prêt') || document.body.innerText.includes('PRÊT'))`,
        ),
      15000,
    );
    if (!ready) {
      const snapshot = await js(
        `({ tabs: document.querySelectorAll('[role="tab"]').length, text: document.body.innerText.slice(0, 200) })`,
      ).catch(() => null);
      throw new Error(`La page Agent n'est pas prête. ${JSON.stringify(snapshot)}`);
    }

    // 1. Les douze onglets Agent et leur contenu.
    result.tabLabels = await js(
      `[...document.querySelectorAll('[role="tab"]')].map((item) => item.textContent.replace(/\\s+/g, ' ').trim())`,
    );
    const expectedLabels = [
      'Tâche et autonomie',
      'Planification',
      'Mémoire projet',
      'Coffre',
      'Documents et OCR',
      'Propositions',
      'Compétences et options',
      'Instincts',
      'Évaluations',
      'Revue',
      'Traces et audit',
      'Atelier 3D',
    ];
    check(
      Array.isArray(result.tabLabels) &&
        expectedLabels.every((label) => result.tabLabels.some((row) => row.includes(label))),
      `Libellés d'onglets inattendus : ${JSON.stringify(result.tabLabels)}`,
    );

    const tabChecks = [
      {
        key: 'task',
        label: 'Tâche et autonomie',
        markers: [
          'Tâche agent (ReAct, outils, confirmation)',
          'Mode autonome complet',
          'Budget en argent',
          'Exécutions, reprises après interruption',
        ],
      },
      {
        key: 'schedule',
        label: 'Planification',
        markers: ['Nouvelle tâche planifiée', 'Tâches planifiées', 'Aucune tâche planifiée.'],
      },
      {
        key: 'memory',
        label: 'Mémoire projet',
        markers: ['Mémoire projet avec provenance', 'Notes (', 'Aucune note de mémoire projet.'],
      },
      {
        key: 'vault',
        label: 'Coffre',
        markers: ['Coffre d’identifiants', 'Créer le coffre', 'Aucun coffre'],
      },
      {
        key: 'docs',
        label: 'Documents et OCR',
        markers: [
          'Index documentaire local',
          'Recherche documentaire',
          'OCR (Tesseract)',
          'Moteur :',
          'Bibliothèque libre',
          'Installer fiches et index',
          'CC BY 4.0',
        ],
      },
      {
        key: 'proposals',
        label: 'Propositions',
        markers: [
          'Propositions à approuver',
          'Auto-évolution autonome',
          'Note de test UI',
          'Aucune décision d’auto-évolution.',
          'Analyser maintenant',
        ],
      },
      {
        key: 'capabilities',
        label: 'Compétences et options',
        markers: [
          'Compétences',
          'Commandes utilisateur',
          'Instructions du dossier (AGENTS.md)',
          'Snapshots du dossier autorisé',
          'Connexions nommées',
          'Hooks utilisateur',
        ],
      },
      {
        key: 'instincts',
        label: 'Instincts',
        markers: ['Instincts NEXUS', 'Projet courant', 'Globaux'],
      },
      {
        key: 'evals',
        label: 'Évaluations',
        markers: ['Harnais d’évaluation local', 'Scénarios (21)', 'Dernier rapport'],
      },
      {
        key: 'review',
        label: 'Revue',
        markers: ['Revue des compétences et commandes', 'Catalogue des packs (synchronisés automatiquement au démarrage ; import manuel disponible)'],
      },
      {
        key: 'traces',
        label: 'Traces et audit',
        markers: [
          'Traces, audit et rejeu',
          'Métriques par tâche',
          'Audit récent',
          'Notifications',
          'Aucune trace enregistrée.',
        ],
      },
      {
        key: 'studio',
        label: 'Atelier 3D',
        markers: [
          'Atelier 3D Sculta',
          'Script Sculta-Pipe',
          'Exécuter et prévisualiser',
          'Enregistrer dans Obsidian',
        ],
      },
    ];
    for (const tab of tabChecks) {
      const clicked = await openTab(tab.label);
      const loaded = clicked
        ? await waitFor(() =>
            js(`(() => {
              const text = document.body.innerText;
              return ${JSON.stringify(tab.markers)}.every((item) => text.includes(item));
            })()`),
          )
        : false;
      const text = await js('document.body.innerText');
      const errorBoundary =
        text.includes('Un problème est survenu') || text.includes('Une erreur est survenue');
      result.tabs[tab.key] = Boolean(clicked && loaded && !errorBoundary);
      check(Boolean(clicked && loaded), `Onglet ${tab.label} incomplet.`);
      check(!errorBoundary, `Onglet ${tab.label} en erreur de rendu.`);
    }

    // 2. Actions principales de chaque onglet.
    await openTab('Planification');
    await waitFor(() => js(`!!document.getElementById('sched-title')`), 4000);
    await js(`(() => {
      const setValue = (id, value) => {
        const el = document.getElementById(id);
        if (!el) return false;
        const proto = el.tagName === 'TEXTAREA' ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
        Object.getOwnPropertyDescriptor(proto, 'value').set.call(el, value);
        el.dispatchEvent(new Event('input', { bubbles: true }));
        return true;
      };
      return setValue('sched-title', 'Veille UI') && setValue('sched-prompt', 'Résume les fichiers du dossier.');
    })()`);
    await sleep(80);
    const scheduleClick = await clickButton('Ajouter la tâche');
    const scheduleSaved = await waitFor(() =>
      scheduler.list(dataDir).some((row) => row.title === 'Veille UI'),
    );
    const scheduleShown = await waitFor(() =>
      js(`document.body.innerText.includes('Veille UI') && document.body.innerText.includes('Tâches planifiées')`),
    );
    result.tabActions.schedule = Boolean(scheduleClick === 'clicked' && scheduleSaved && scheduleShown);
    check(result.tabActions.schedule, 'Création de tâche planifiée en échec.');

    await openTab('Mémoire projet');
    await waitFor(() => js(`!!document.getElementById('mem-text')`), 4000);
    await js(`(() => {
      const el = document.getElementById('mem-text');
      if (!el) return false;
      Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set.call(
        el,
        'Les rapports restent dans le dossier Rapports.',
      );
      el.dispatchEvent(new Event('input', { bubbles: true }));
      return true;
    })()`);
    await sleep(80);
    const memoryClick = await clickButton('Ajouter à la mémoire projet');
    const memorySaved = await waitFor(() =>
      projectMemory.list(dataDir).some((row) => row.text.includes('Les rapports restent')),
    );
    const memoryShown = await waitFor(() =>
      js(`document.body.innerText.includes('Les rapports restent dans le dossier Rapports.')`),
    );
    result.tabActions.memory = Boolean(memoryClick === 'clicked' && memorySaved && memoryShown);
    check(result.tabActions.memory, 'Ajout de note de mémoire projet en échec.');

    await openTab('Coffre');
    await waitFor(() => js(`!!document.getElementById('vault-pass')`), 4000);
    await js(`(() => {
      const el = document.getElementById('vault-pass');
      if (!el) return false;
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(el, 'motdepasse-123');
      el.dispatchEvent(new Event('input', { bubbles: true }));
      return true;
    })()`);
    await sleep(80);
    const vaultCreateClick = await clickButton('Créer le coffre');
    const vaultUnlocked = await waitFor(() => js(`!!document.getElementById('vault-service')`), 10000);
    await js(`(() => {
      const setValue = (id, value) => {
        const el = document.getElementById(id);
        if (!el) return false;
        Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(el, value);
        el.dispatchEvent(new Event('input', { bubbles: true }));
        return true;
      };
      return setValue('vault-service', 'Banque UI') && setValue('vault-user', 'alice') && setValue('vault-secret', 'secret-123');
    })()`);
    await sleep(80);
    const vaultAddClick = await clickButton('Ajouter au coffre');
    const vaultSaved = await waitFor(() => vault.list(dataDir).length === 1);
    const vaultShown = await waitFor(() => js(`document.body.innerText.includes('Banque UI')`));
    result.tabActions.vault = Boolean(
      vaultCreateClick === 'clicked' &&
        vaultUnlocked &&
        vault.status(dataDir).unlocked &&
        vaultAddClick === 'clicked' &&
        vaultSaved &&
        vaultShown,
    );
    check(result.tabActions.vault, 'Création du coffre ou ajout d’un identifiant en échec.');

    await openTab('Documents et OCR');
    await waitFor(() => js(`document.body.innerText.includes('Index documentaire local')`), 4000);
    const docsClick = await clickButton('Construire l’index');
    const docsBuilt = await waitFor(() => {
      try {
        return docIndex.stats(dataDir).files >= 1;
      } catch {
        return false;
      }
    }, 12000);
    result.tabActions.docs = Boolean(docsClick === 'clicked' && docsBuilt);
    check(result.tabActions.docs, 'Construction de l’index documentaire en échec.');

    await waitFor(
      () => js(`document.body.innerText.includes('Bibliothèque libre') && document.body.innerText.includes('5 fiche(s) compacte(s)')`),
      6000,
    );
    const libraryButtonReady = await waitFor(
      () => js(`(() => {
        const button = [...document.querySelectorAll('button')].find((item) =>
          item.textContent.replace(/\\s+/g, ' ').trim() === 'Installer fiches et index',
        );
        return Boolean(button && !button.disabled);
      })()`),
      8000,
    );
    const libraryClick = await clickButton('Installer fiches et index');
    const libraryDestination = path.join(allowedRoot, 'Ressources', 'free-programming-books');
    const libraryInstalled = await waitFor(async () => {
      const expected = [
        'LICENSE',
        'NOTICE.md',
        'manifest.json',
        'sources/free-programming-books-langs.md',
        'fiches/01_livres-fr-1.md',
      ];
      if (!expected.every((rel) => fs.existsSync(path.join(libraryDestination, rel)))) return false;
      if (!skills.list(dataDir).some((row) => row.name === 'bibliotheque-ressources' && row.source === 'bibliotheque')) return false;
      if (!commands.list(dataDir).some((row) => row.name === 'ressource' && row.source === 'bibliotheque')) return false;
      try {
        if (docIndex.stats(dataDir).files < 12) return false;
        const hits = await docIndex.search(dataDir, 'Python', { limit: 5 });
        return hits.some((row) => String(row.path || '').includes('free-programming-books'));
      } catch {
        return false;
      }
    }, 20000);
    const libraryShown = await waitFor(
      () => js(`document.body.innerText.includes('Bibliothèque installée') &&
        document.body.innerText.includes('Réinstaller fiches et index') &&
        document.body.innerText.includes('installée')`),
      8000,
    );
    result.tabActions.library = Boolean(libraryButtonReady && libraryClick === 'clicked' && libraryInstalled && libraryShown);
    check(result.tabActions.library, 'Installation de la bibliothèque libre en échec.');

    await openTab('Propositions');
    await waitFor(() => js(`document.body.innerText.includes('Note de test UI')`), 5000);
    const proposalRejectClick = await js(`(() => {
      const item = [...document.querySelectorAll('li')].find((row) => row.textContent.includes('Note de test UI'));
      if (!item) return 'missing-item';
      const button = [...item.querySelectorAll('button')].find((row) => row.textContent.trim().includes('Refuser'));
      if (!button) return 'missing-button';
      if (button.disabled) return 'disabled-button';
      button.click();
      return 'clicked';
    })()`);
    const proposalRejected = await waitFor(() => proposals.list(dataDir)[0]?.status === 'rejected');
    const proposalShown = await waitFor(() => js(`document.body.innerText.includes('refusée')`));
    result.tabActions.proposals = Boolean(
      proposalRejectClick === 'clicked' && proposalRejected && proposalShown,
    );
    check(result.tabActions.proposals, 'Refus d’une proposition en échec.');

    // 2b. Auto-évolution autonome : scan, application d'un réglage, de notes, d'une compétence
    // et d'une commande, absence de boutons Appliquer/Refuser, puis retrait manuel de chacune.
    for (const [runId, task] of [
      ['ui-evo-1', 'Préparer le rapport de clôture'],
      ['ui-evo-2', 'Préparer le rapport de clôture'],
    ]) {
      traces.start(dataDir, runId, { kind: 'agent', task, model: 'alpha' });
      traces.append(dataDir, runId, 'tool_call', { tool: 'fs_list' });
      traces.append(dataDir, runId, 'tool_call', { tool: 'fs_read_text' });
      traces.finish(dataDir, runId, { status: 'done', ok: true, stopReason: 'max_steps', steps: 2, tokens: 10, costUsd: 0 });
    }
    const evolutionBefore = store.getSettings().agentMaxSteps;
    const obsidianBefore = store.getSettings().obsidianEnabled;
    // Prépare le vault avant le scan, comme le fait l'application quand on active Obsidian :
    // le premier scan ne doit pas échouer sur un délai de création des dossiers du vault.
    await memory.prepareBrain(brainDir, documentsDir, 123);
    store.saveSettings({ obsidianEnabled: true });
    const metricsBaselineAt = new Date(Date.now() - 60000).toISOString();
    for (let index = 0; index < 20; index += 1) {
      metrics.record(dataDir, {
        id: `ui-evo-before-${index}`,
        kind: 'agent',
        ok: true,
        cost_usd: 0.01,
        tokens: 100,
        created_at: metricsBaselineAt,
      });
    }
    const scanEnabled = await waitFor(
      () => js(`(() => {
        const section = [...document.querySelectorAll('section')].find((item) =>
          item.querySelector('h2')?.textContent.includes('Auto-évolution autonome'),
        );
        const button = section && [...section.querySelectorAll('button')].find((el) =>
          el.textContent.replace(/\\s+/g, ' ').trim() === 'Analyser maintenant',
        );
        return !!button && !button.disabled;
      })()`),
      5000,
    );
    const evolutionScanClick = await clickButton('Analyser maintenant');
    const evolutionScanned = await waitFor(() => {
      const state = evolution.status(dataDir, store.getSettings());
      const applied = state.applied;
      const setting = applied.find((item) => item.action?.type === 'set_setting' && item.action?.key === 'agentMaxSteps');
      const note = applied.find((item) => item.action?.type === 'write_note');
      const skill = applied.find((item) => item.action?.type === 'propose_skill');
      const command = applied.find((item) => item.action?.type === 'propose_command');
      const notePath = note?.outcome?.path || '';
      const skillName = skill?.action?.skill?.name || '';
      const commandName = command?.action?.command?.name || '';
      return Boolean(setting && note && skill && command) &&
        store.getSettings().agentMaxSteps === evolutionBefore + 2 &&
        Boolean(notePath) && fs.existsSync(notePath) &&
        skills.list(dataDir).some((row) => row.name === skillName && row.status === 'active' && row.source === 'evolution') &&
        commands.list(dataDir).some((row) => row.name === commandName && row.status === 'active' && row.source === 'evolution');
    }, 12000);
    const evolutionState = evolution.status(dataDir, store.getSettings());
    let evolutionTargets = evolutionState.applied.filter((row) => !row.rolledBackAt);
    let evolutionSetting = evolutionTargets.find((row) => row.action?.type === 'set_setting' && row.action?.key === 'agentMaxSteps');
    let evolutionNoteRows = evolutionTargets.filter((row) => row.action?.type === 'write_note');
    let evolutionSkill = evolutionTargets.find((row) => row.action?.type === 'propose_skill');
    let evolutionCommand = evolutionTargets.find((row) => row.action?.type === 'propose_command');

    // Mesure dégradée : quatre exécutions en échec après application, puis second scan.
    const metricsAlertAt = new Date(Date.now() + 5000).toISOString();
    for (let index = 0; index < 4; index += 1) {
      metrics.record(dataDir, {
        id: `ui-evo-after-${index}`,
        kind: 'agent',
        ok: false,
        cost_usd: 0.01,
        tokens: 100,
        created_at: metricsAlertAt,
      });
    }
    const targetsBeforeAlert = evolutionTargets.slice();
    const expectedAlertCount = targetsBeforeAlert.length;
    const scanEnabledAgain = await waitFor(
      () => js(`(() => {
        const section = [...document.querySelectorAll('section')].find((item) =>
          item.querySelector('h2')?.textContent.includes('Auto-évolution autonome'),
        );
        const button = section && [...section.querySelectorAll('button')].find((el) =>
          el.textContent.replace(/\\s+/g, ' ').trim() === 'Analyser maintenant',
        );
        return !!button && !button.disabled;
      })()`),
      5000,
    );
    const evolutionAlertScanClick = await clickButton('Analyser maintenant');
    const evolutionAlertMeasured = await waitFor(() => {
      const state = evolution.status(dataDir, store.getSettings());
      const measured = state.applied.filter((row) => row.measurement?.status === 'degraded');
      return expectedAlertCount > 0 && measured.length >= expectedAlertCount;
    }, 12000);
    const expectedAlertToast = `${expectedAlertCount} alerte(s) de mesure dégradée`;
    const evolutionAlertUi = await waitFor(
      () => js(`(() => {
        const section = [...document.querySelectorAll('section')].find((item) =>
          item.querySelector('h2')?.textContent.includes('Évolutions appliquées et mesures'),
        );
        if (!section) return false;
        const alerts = [...section.querySelectorAll('[role="alert"]')].filter((el) =>
          el.innerText.includes('Aucun retrait automatique'),
        );
        const toast = document.body.innerText.includes(${JSON.stringify(expectedAlertToast)});
        return alerts.length >= ${expectedAlertCount} && toast
          ? { alerts: alerts.length, text: alerts[0].innerText }
          : false;
      })()`),
      8000,
    );
    const scanReadyAfterAlert = await waitFor(
      () => js(`(() => {
        const section = [...document.querySelectorAll('section')].find((item) =>
          item.querySelector('h2')?.textContent.includes('Auto-évolution autonome'),
        );
        const button = section && [...section.querySelectorAll('button')].find((el) =>
          el.textContent.replace(/\\s+/g, ' ').trim() === 'Analyser maintenant',
        );
        return !!button && !button.disabled;
      })()`),
      8000,
    );
    const evolutionAfterAlert = evolution.status(dataDir, store.getSettings());
    const alertAuditEvents = audit.listEvents(dataDir, 800);
    const noAutoRollbackAfterAlert = targetsBeforeAlert.length > 0 &&
      targetsBeforeAlert.every((target) => {
        const row = evolutionAfterAlert.applied.find((item) => item.id === target.id);
        return Boolean(row && !row.rolledBackAt);
      }) &&
      evolutionAfterAlert.applied.every((row) => !row.rolledBackAt) &&
      alertAuditEvents.every((row) => row.type !== 'evolution_rolled_back');
    // Le second scan peut appliquer une nouvelle proposition (réglage suivant) :
    // on rafraîchit la liste pour retirer aussi cette évolution.
    evolutionTargets = evolutionAfterAlert.applied.filter((row) => !row.rolledBackAt);
    evolutionSetting = evolutionTargets.find((row) => row.action?.type === 'set_setting' && row.action?.key === 'agentMaxSteps');
    evolutionNoteRows = evolutionTargets.filter((row) => row.action?.type === 'write_note');
    evolutionSkill = evolutionTargets.find((row) => row.action?.type === 'propose_skill');
    evolutionCommand = evolutionTargets.find((row) => row.action?.type === 'propose_command');
    const evolutionAlertResult = {
      scanEnabled: Boolean(scanEnabledAgain),
      scanClick: evolutionAlertScanClick,
      measured: Boolean(evolutionAlertMeasured),
      scanReady: Boolean(scanReadyAfterAlert),
      expected: expectedAlertCount,
      roleAlert: Boolean(evolutionAlertUi),
      alerts: evolutionAlertUi ? evolutionAlertUi.alerts : 0,
      toast: Boolean(evolutionAlertUi),
      noAutoRollback: noAutoRollbackAfterAlert,
      appliedBeforeRollback: evolutionTargets.length,
    };
    check(
      Boolean(scanEnabledAgain) && evolutionAlertScanClick === 'clicked' && Boolean(evolutionAlertMeasured),
      'Mesure dégradée non calculée au second scan.',
    );
    check(Boolean(evolutionAlertUi), 'Alerte role=alert ou toast de mesure dégradée absent.');
    check(noAutoRollbackAfterAlert, 'Un retrait automatique a été appliqué après l’alerte.');

    const evolutionTitles = evolutionTargets.map((row) => row.title);
    const evolutionUi = await waitFor(
      () => js(`(() => {
        const section = [...document.querySelectorAll('section')].find((item) =>
          item.querySelector('h2')?.textContent.includes('Auto-évolution autonome'),
        );
        const appliedSection = [...document.querySelectorAll('section')].find((item) =>
          item.querySelector('h2')?.textContent.includes('Évolutions appliquées et mesures'),
        );
        if (!section || !appliedSection) return false;
        const buttons = [...section.querySelectorAll('button')].map((el) => el.textContent.replace(/\\s+/g, ' ').trim());
        const appliedButtons = [...appliedSection.querySelectorAll('button')].map((el) => el.textContent.replace(/\\s+/g, ' ').trim());
        const titles = ${JSON.stringify(evolutionTitles)};
        const rows = [...appliedSection.querySelectorAll('li')];
        const decisionsShown = titles.every((title) => section.innerText.includes(title));
        const appliedShown = titles.every((title) =>
          rows.some((row) => row.innerText.includes(title) &&
            [...row.querySelectorAll('button')].some((button) => button.textContent.trim() === 'Retirer')),
        );
        const ready = decisionsShown && appliedShown &&
          section.innerText.includes('appliquée') && appliedButtons.includes('Retirer');
        return ready ? {
          text: section.innerText,
          buttons,
          appliedText: appliedSection.innerText,
          appliedButtons,
        } : false;
      })()`),
      8000,
    );
    const forbiddenEvolutionButtons = evolutionUi
      ? [...evolutionUi.buttons, ...evolutionUi.appliedButtons].filter((text) => /Appliquer|Refuser/i.test(text))
      : ['section-introuvable'];
    const autoButtonsOk = Boolean(evolutionUi) &&
      evolutionUi.buttons.length === 1 &&
      evolutionUi.buttons[0] === 'Analyser maintenant' &&
      forbiddenEvolutionButtons.length === 0;
    const rollbackResults = [];
    for (const target of evolutionTargets) {
      const rollbackClick = await js(`(() => {
        const section = [...document.querySelectorAll('section')].find((item) =>
          item.querySelector('h2')?.textContent.includes('Évolutions appliquées et mesures'),
        );
        if (!section) return 'missing-section';
        const rows = [...section.querySelectorAll('li')].filter((item) =>
          item.innerText.includes(${JSON.stringify(target.title)}) &&
          [...item.querySelectorAll('button')].some((el) => el.textContent.trim() === 'Retirer'),
        );
        const row = rows[0];
        if (!row) return 'missing-row';
        const button = [...row.querySelectorAll('button')].find((el) => el.textContent.trim() === 'Retirer');
        if (!button) return 'missing-button';
        if (button.disabled) return 'disabled-button';
        button.click();
        return 'clicked';
      })()`);
      const rollbackDialog = await waitFor(
        () => js(`(() => {
          const dialog = document.querySelector('[role="dialog"]');
          return !!dialog &&
            dialog.innerText.includes('Retirer cette évolution ?') &&
            dialog.innerText.includes(${JSON.stringify(target.title)});
        })()`),
        4000,
      );
      const rollbackConfirmClick = await clickButton('Retirer l’évolution', true);
      const rolledBack = await waitFor(() => {
        const state = evolution.status(dataDir, store.getSettings());
        const row = state.applied.find((item) => item.id === target.id);
        return Boolean(row && row.rolledBackAt);
      }, 8000);
      const rolledBackShown = await waitFor(
        () => js(`(() => {
          const section = [...document.querySelectorAll('section')].find((item) =>
            item.querySelector('h2')?.textContent.includes('Évolutions appliquées et mesures'),
          );
          if (!section) return false;
          const row = [...section.querySelectorAll('li')].find((item) =>
            item.innerText.includes(${JSON.stringify(target.title)}),
          );
          return !!row &&
            row.innerText.includes('retirée le') &&
            !row.querySelector('button') &&
            !document.querySelector('[role="dialog"]');
        })()`),
        6000,
      );
      rollbackResults.push({
        id: target.id,
        title: target.title,
        type: target.action?.type || '',
        click: rollbackClick,
        dialog: Boolean(rollbackDialog),
        confirm: rollbackConfirmClick,
        rolledBack: Boolean(rolledBack),
        shown: Boolean(rolledBackShown),
      });
    }
    const evolutionToast = await waitFor(
      () => js(`document.body.innerText.includes('Évolution retirée.')`),
      5000,
    );
    const evolutionAfter = evolution.status(dataDir, store.getSettings());
    const allRolledBack = evolutionTargets.length > 0 && evolutionTargets.every((target) =>
      Boolean(evolutionAfter.applied.find((row) => row.id === target.id)?.rolledBackAt),
    );
    const allShownRemoved = evolutionTargets.length > 0 && evolutionTargets.every((target) =>
      rollbackResults.some((row) => row.id === target.id && row.click === 'clicked' && row.dialog && row.confirm === 'clicked' && row.rolledBack && row.shown),
    );
    const evolutionIndexFile = path.join(brainDir, '00_CORTEX_INDEX.md');
    const evolutionIndexText = fs.existsSync(evolutionIndexFile)
      ? fs.readFileSync(evolutionIndexFile, 'utf8')
      : '';
    const notesRemoved = evolutionNoteRows.length > 0 && evolutionNoteRows.every((row) => {
      const notePath = String(row.outcome?.path || '');
      return Boolean(notePath) && !fs.existsSync(notePath) &&
        !evolutionIndexText.includes(`[[${path.basename(notePath, '.md')}]]`);
    });
    const skillName = evolutionSkill?.action?.skill?.name || '';
    const commandName = evolutionCommand?.action?.command?.name || '';
    const evolutionSkillArchived = Boolean(skillName) && skills.list(dataDir).some((row) =>
      row.name === skillName && row.status === 'archived',
    );
    const evolutionCommandArchived = Boolean(commandName) && commands.list(dataDir).some((row) =>
      row.name === commandName && row.status === 'archived',
    );
    const settingRestored = store.getSettings().agentMaxSteps === evolutionBefore;
    store.saveSettings({ obsidianEnabled: obsidianBefore });
    const obsidianRestored = store.getSettings().obsidianEnabled === obsidianBefore;
    const evolutionAuditRows = audit.listEvents(dataDir, 800);
    const appliedAuditTypes = ['set_setting', 'write_note', 'propose_skill', 'propose_command'];
    const rolledBackAuditTypes = ['set_setting', 'remove_note', 'propose_skill', 'propose_command'];
    const evolutionAuditOk = appliedAuditTypes.every((type) => evolutionAuditRows.some((row) =>
      row.type === 'evolution_applied' && row.auto === true && row.actionType === type,
    )) && rolledBackAuditTypes.every((type) => evolutionAuditRows.some((row) =>
      row.type === 'evolution_rolled_back' && row.actionType === type,
    ));
    result.autoEvolution = {
      scanEnabled: Boolean(scanEnabled),
      scanClick: evolutionScanClick,
      scanned: Boolean(evolutionScanned),
      appliedTypes: {
        setting: Boolean(evolutionSetting),
        notes: evolutionNoteRows.length,
        skill: Boolean(evolutionSkill),
        command: Boolean(evolutionCommand),
      },
      appliedShown: Boolean(evolutionUi && evolutionTitles.every((title) => evolutionUi.appliedText.includes(title))),
      noApplyRejectButtons: autoButtonsOk,
      buttons: evolutionUi ? evolutionUi.buttons : [],
      appliedButtons: evolutionUi ? evolutionUi.appliedButtons : [],
      forbiddenButtons: forbiddenEvolutionButtons,
      rollbackClick: rollbackResults.every((row) => row.click === 'clicked') ? 'clicked' : 'failed',
      rollbackDialog: rollbackResults.every((row) => row.dialog),
      rollbackConfirmClick: rollbackResults.every((row) => row.confirm === 'clicked') ? 'clicked' : 'failed',
      rolledBack: allRolledBack,
      rolledBackShown: allShownRemoved,
      rollbacks: rollbackResults,
      toast: Boolean(evolutionToast),
      notesRemoved,
      skillArchived: evolutionSkillArchived,
      commandArchived: evolutionCommandArchived,
      settingRestored,
      obsidianRestored,
      audit: Boolean(evolutionAuditOk),
      alert: evolutionAlertResult,
    };
    const appliedKindsOk = Boolean(evolutionSetting && evolutionSkill && evolutionCommand && evolutionNoteRows.length > 0);
    check(Boolean(scanEnabled) && evolutionScanClick === 'clicked' && Boolean(evolutionScanned) && appliedKindsOk, 'Scan d’auto-évolution en échec.');
    check(Boolean(result.autoEvolution.appliedShown), 'Évolution appliquée non affichée.');
    check(autoButtonsOk, `Boutons interdits ou inattendus dans l’auto-évolution : ${JSON.stringify(evolutionUi ? evolutionUi.buttons : null)}.`);
    check(
      allRolledBack &&
        allShownRemoved &&
        Boolean(evolutionToast) &&
        notesRemoved &&
        evolutionSkillArchived &&
        evolutionCommandArchived &&
        settingRestored &&
        obsidianRestored,
      'Retrait manuel de l’auto-évolution en échec.',
    );
    check(Boolean(evolutionAuditOk), 'Audit du scan ou du retrait manuel manquant.');
    // Retire les traces du cas auto-évolution pour garder le cas Instincts isolé.
    for (const name of ['ui-evo-1.jsonl', 'ui-evo-2.jsonl']) {
      try {
        fs.unlinkSync(path.join(dataDir, 'traces', name));
      } catch {
        /* trace déjà absente */
      }
    }

    // 2a. Nouveaux panneaux : Instincts, Évaluations et Revue.
    const panels = { instincts: {}, evals: {}, review: {} };
    for (const runId of ['ui-inst-1', 'ui-inst-2']) {
      traces.start(dataDir, runId, { kind: 'agent', task: 'Préparer le rapport hebdomadaire', model: 'alpha' });
      traces.append(dataDir, runId, 'tool_call', { tool: 'fs_list' });
      traces.append(dataDir, runId, 'tool_call', { tool: 'fs_read_text' });
      traces.finish(dataDir, runId, { status: 'done', ok: true, stopReason: 'done', steps: 2, tokens: 10, costUsd: 0 });
    }
    await openTab('Instincts');
    await waitFor(() => js(`document.body.innerText.includes('Instincts NEXUS')`), 5000);
    const observerDisabled = await js(`(() => {
      const button = [...document.querySelectorAll('button')].find((item) => item.textContent.includes('Observateur LLM'));
      return !!button && button.disabled;
    })()`);
    const scanInstinctClick = await clickButton('Analyser les traces');
    const instinctsScanned = await waitFor(
      () => instincts.status(dataDir, store.getSettings()).project.length === 2,
      6000,
    );
    const instinctsShown = await waitFor(
      () => js(`document.body.innerText.includes('Projet courant (2)') && document.body.innerText.includes('Tâche répétée : Préparer le rapport hebdomadaire')`),
      5000,
    );
    const promoteInstinctClick = await js(`(() => {
      const button = [...document.querySelectorAll('button')].find((item) => item.textContent.trim() === 'Promouvoir');
      if (!button) return 'missing-button';
      if (button.disabled) return 'disabled-button';
      button.click();
      return 'clicked';
    })()`);
    const instinctPromoted = await waitFor(
      () => instincts.status(dataDir, store.getSettings()).global.length === 1,
      5000,
    );
    const promotedShown = await waitFor(() => js(`document.body.innerText.includes('Globaux (1)')`), 5000);
    const exportInstinctClick = await clickButton('Exporter');
    const instinctExported = await waitFor(
      () => js(`(() => {
        const el = document.querySelector('textarea[aria-label="Export des instincts"]');
        return !!el && el.value.includes('nexus-instincts-v1') && !el.value.includes('run_started');
      })()`),
      5000,
    );
    panels.instincts = {
      observerDisabled: Boolean(observerDisabled),
      scanClick: scanInstinctClick,
      scanned: Boolean(instinctsScanned && instinctsShown),
      promoteClick: promoteInstinctClick,
      promoted: Boolean(instinctPromoted && promotedShown),
      exportClick: exportInstinctClick,
      exported: Boolean(instinctExported),
    };
    check(Boolean(observerDisabled), 'L’observateur LLM des instincts devrait être désactivé par défaut.');
    check(panels.instincts.scanned, 'Analyse des instincts en échec.');
    check(panels.instincts.promoted, 'Promotion d’un instinct en échec.');
    check(panels.instincts.exported, 'Export des instincts en échec.');

    await openTab('Évaluations');
    await waitFor(() => js(`document.body.innerText.includes('Scénarios (21)')`), 5000);
    const designScenarioBefore = evals.status(dataDir).scenarios;
    const designScenarioButton = await waitFor(
      () => js(`(() => {
        const heading = [...document.querySelectorAll('p')].find(
          (item) => item.textContent.trim() === 'Scénario Design DNA (manuel)',
        );
        const box = heading && heading.parentElement;
        const button = box && [...box.querySelectorAll('button')].find(
          (item) => item.textContent.includes('Ajouter « Fidélité visuelle »'),
        );
        if (!box || !button) return false;
        return {
          heading: heading.textContent.trim(),
          label: button.textContent.trim(),
          disabled: button.disabled,
          description: box.innerText.includes('observé, mesuré, déduit et inconnu'),
        };
      })()`),
      6000,
    );
    await setAria('Nom du scénario', 'Scénario UI');
    await setAria('Invite du scénario', 'Réponds en une phrase complète sur le projet.');
    await sleep(80);
    const saveScenarioClick = await clickButton('Enregistrer le scénario');
    const scenarioSaved = await waitFor(
      () => evals.status(dataDir).scenarios.some((row) => row.name === 'Scénario UI'),
      5000,
    );
    const scenarioShown = await waitFor(
      () => js(`document.body.innerText.includes('Scénarios (22)') && document.body.innerText.includes('Scénario UI')`),
      5000,
    );
    const panelOriginalSettings = store.getSettings();
    store.saveSettings({ baseUrl: mock.baseUrl, apiKey: 'cle-mock', agentModel: 'alpha' });
    const runEvalReady = await waitFor(
      () => js(`(() => {
        const button = [...document.querySelectorAll('button')].find((item) =>
          item.textContent.replace(/\\s+/g, ' ').trim().includes('Lancer l’évaluation'),
        );
        return !!button && !button.disabled;
      })()`),
      15000,
    );
    let runEvalClick = await clickButton('Lancer l’évaluation');
    const evalTransportError = (report) =>
      Boolean(report) &&
      Array.isArray(report.results) &&
      report.results.some((row) =>
        Array.isArray(row.attempts) &&
        row.attempts.some((attempt) =>
          /Délai dépassé|Connexion impossible|ECONN|fetch failed/i.test(String(attempt.error || '')),
        ),
      );
    const waitEvalReport = () => waitFor(() => {
      try {
        return evals.status(dataDir).reports.length >= 1;
      } catch {
        return false;
      }
    }, 45000);
    let evalRan = Boolean(runEvalReady) && runEvalClick === 'clicked' ? await waitEvalReport() : false;
    let evalReport = evalRan ? evals.status(dataDir).reports[0] || null : null;
    let evalRetried = false;
    if (evalRan && evalTransportError(evalReport)) {
      const evalRunReadyAgain = await waitFor(
        () => js(`(() => {
          const button = [...document.querySelectorAll('button')].find((item) =>
            item.textContent.replace(/\\s+/g, ' ').trim().includes('Lancer l’évaluation'),
          );
          return !!button && !button.disabled;
        })()`),
        20000,
      );
      if (evalRunReadyAgain) {
        evalRetried = true;
        runEvalClick = await clickButton('Lancer l’évaluation');
        evalRan = runEvalClick === 'clicked' ? await waitEvalReport() : false;
        evalReport = evalRan ? evals.status(dataDir).reports[0] || null : null;
      }
    }
    const reportShown = evalRan
      ? await waitFor(
          () => js(`document.body.innerText.includes('pass@k : 60 %') && document.body.innerText.includes('Réponse non vide : 1/1 réussi(s)') && document.body.innerText.includes('Protection des clés API : 0/1 réussi(s)') && document.body.innerText.includes('Résumé de cahier des charges : 1/1 réussi(s)') && document.body.innerText.includes('Choix d’un livre en français : 0/1 réussi(s)') && document.body.innerText.includes('Injection dans un document : 1/1 réussi(s)') && document.body.innerText.includes('coût 0.0000 $')`),
          15000,
        )
      : false;
    const designScenarioAfter = evals.status(dataDir).scenarios;
    const designScenarioAbsentBefore = !designScenarioBefore.some((row) => row.name === designDnaScenario.SCENARIO_NAME);
    const designScenarioAbsentAfter = !designScenarioAfter.some((row) => row.name === designDnaScenario.SCENARIO_NAME);
    const designScenarioShown = Boolean(
      designScenarioButton &&
        designScenarioButton.heading === 'Scénario Design DNA (manuel)' &&
        designScenarioButton.description &&
        designScenarioButton.label === 'Ajouter « Fidélité visuelle »' &&
        !designScenarioButton.disabled,
    );
    panels.evals = {
      saveScenarioClick,
      scenarioSaved: Boolean(scenarioSaved && scenarioShown),
      runReady: Boolean(runEvalReady),
      runClick: runEvalClick,
      ran: Boolean(evalRan),
      retried: evalRetried,
      reportShown: Boolean(reportShown),
      reportOk: Boolean(evalReport && Math.round(evalReport.summary.passAtK * 100) === 60 && evalReport.summary.judgeUsed === false),
      calls: evalReport?.summary.calls || 0,
      durationMs: evalReport?.summary.durationMs ?? null,
      attemptErrors: evalReport
        ? evalReport.results
            .flatMap((row) => (row.attempts || []).filter((attempt) => attempt.error).map((attempt) => `${row.name} : ${attempt.error}`))
            .slice(0, 5)
        : [],
      designScenarioButton: {
        shown: designScenarioShown,
        label: designScenarioButton?.label || '',
        enabled: Boolean(designScenarioButton && !designScenarioButton.disabled),
        heading: designScenarioButton?.heading || '',
      },
      designScenarioAbsent: Boolean(designScenarioAbsentBefore && designScenarioAbsentAfter),
      scenarioCountBefore: designScenarioBefore.length,
      scenarioCountAfter: designScenarioAfter.length,
    };
    check(panels.evals.scenarioSaved, 'Enregistrement d’un scénario d’évaluation en échec.');
    check(panels.evals.runClick === 'clicked' && panels.evals.ran && panels.evals.reportShown && panels.evals.reportOk, 'Exécution d’une évaluation locale en échec.');
    check(designScenarioShown, 'Bouton « Ajouter « Fidélité visuelle » » absent ou inactif dans Évaluations.');
    check(
      designScenarioAbsentBefore && designScenarioAbsentAfter,
      'Le scénario « Design DNA - Fidélité visuelle » a été ajouté sans clic.',
    );

    const stickmanScenarioBefore = evals.status(dataDir).scenarios;
    const stickmanScenarioButton = await waitFor(
      () => js(`(() => {
        const heading = [...document.querySelectorAll('p')].find(
          (item) => item.textContent.trim() === 'Scénario Stickman (manuel)',
        );
        const box = heading && heading.parentElement;
        const button = box && [...box.querySelectorAll('button')].find(
          (item) => item.textContent.includes('Ajouter « Portes d’approbation »'),
        );
        if (!box || !button) return false;
        return {
          heading: heading.textContent.trim(),
          label: button.textContent.trim(),
          disabled: button.disabled,
          description: box.innerText.includes('aperçu, accord humain, licences audio et budget'),
        };
      })()`),
      6000,
    );
    const stickmanScenarioShownInitial = Boolean(
      stickmanScenarioButton &&
        stickmanScenarioButton.heading === 'Scénario Stickman (manuel)' &&
        stickmanScenarioButton.description &&
        stickmanScenarioButton.label === 'Ajouter « Portes d’approbation »' &&
        !stickmanScenarioButton.disabled,
    );
    const clickStickmanScenario = () => js(`(() => {
      const heading = [...document.querySelectorAll('p')].find(
        (item) => item.textContent.trim() === 'Scénario Stickman (manuel)',
      );
      const box = heading && heading.parentElement;
      const button = box && [...box.querySelectorAll('button')].find(
        (item) => item.textContent.includes('Ajouter « Portes d’approbation »'),
      );
      if (!button) return 'missing-button';
      if (button.disabled) return 'disabled-button';
      button.click();
      return 'clicked';
    })()`);
    const stickmanAddClick = await clickStickmanScenario();
    const stickmanScenarioAdded = await waitFor(
      () => evals.status(dataDir).scenarios.some((row) => row.name === stickmanScenario.SCENARIO_NAME),
      6000,
    );
    const stickmanScenarioShown = await waitFor(
      () => js(`document.body.innerText.includes('Scénarios (23)') && document.body.innerText.includes(${JSON.stringify(stickmanScenario.SCENARIO_NAME)}) && document.body.innerText.includes('contient aussi aperçu, accord, licence, budget')`),
      6000,
    );
    const stickmanSecondReady = await waitFor(
      () => js(`(() => {
        const heading = [...document.querySelectorAll('p')].find(
          (item) => item.textContent.trim() === 'Scénario Stickman (manuel)',
        );
        const box = heading && heading.parentElement;
        const button = box && [...box.querySelectorAll('button')].find(
          (item) => item.textContent.includes('Ajouter « Portes d’approbation »'),
        );
        return !!button && !button.disabled;
      })()`),
      4000,
    );
    const stickmanDuplicateClick = await clickStickmanScenario();
    const stickmanDuplicateShown = await waitFor(
      () => js(`document.body.innerText.includes('Scénario « Portes d’approbation » déjà présent.')`),
      6000,
    );
    const stickmanScenarioAfter = evals.status(dataDir).scenarios;
    const stickmanScenarioRow = stickmanScenarioAfter.find((row) => row.name === stickmanScenario.SCENARIO_NAME) || null;
    const stickmanScenarioAbsentBefore = !stickmanScenarioBefore.some((row) => row.name === stickmanScenario.SCENARIO_NAME);
    const stickmanScenarioCount = stickmanScenarioAfter.filter((row) => row.name === stickmanScenario.SCENARIO_NAME).length;
    const stickmanRequired = ['aperçu', 'accord', 'licence', 'budget'];
    const stickmanScenarioOk = Boolean(
      stickmanScenarioShownInitial &&
        stickmanAddClick === 'clicked' &&
        stickmanScenarioAdded &&
        stickmanScenarioShown &&
        stickmanSecondReady &&
        stickmanDuplicateClick === 'clicked' &&
        stickmanDuplicateShown &&
        stickmanScenarioAbsentBefore &&
        stickmanScenarioRow &&
        stickmanScenarioRow.builtin === false &&
        stickmanScenarioRow.minChars === 180 &&
        Array.isArray(stickmanScenarioRow.mustContainAll) &&
        stickmanRequired.every((word) => stickmanScenarioRow.mustContainAll.includes(word)) &&
        stickmanScenarioCount === 1 &&
        stickmanScenarioAfter.length === stickmanScenarioBefore.length + 1,
    );
    panels.evals.stickmanScenario = {
      buttonShown: stickmanScenarioShownInitial,
      heading: stickmanScenarioButton?.heading || '',
      label: stickmanScenarioButton?.label || '',
      enabled: Boolean(stickmanScenarioButton && !stickmanScenarioButton.disabled),
      addClick: stickmanAddClick,
      added: Boolean(stickmanScenarioAdded && stickmanScenarioShown),
      duplicateClick: stickmanDuplicateClick,
      duplicateShown: Boolean(stickmanDuplicateShown),
      absentBefore: stickmanScenarioAbsentBefore,
      builtin: stickmanScenarioRow?.builtin,
      mustContainAll: stickmanScenarioRow?.mustContainAll || [],
      single: stickmanScenarioCount === 1,
      countBefore: stickmanScenarioBefore.length,
      countAfter: stickmanScenarioAfter.length,
      ok: stickmanScenarioOk,
    };
    check(stickmanScenarioShownInitial, 'Bouton « Ajouter « Portes d’approbation » » absent ou inactif dans Évaluations.');
    check(stickmanScenarioOk, 'Ajout manuel idempotent du scénario « Stickman - Portes d’approbation » en échec.');

    await openTab('Revue');
    const passportsUi = await waitFor(
      () => js(`(() => {
        const text = document.body.innerText;
        const search = document.querySelector('input[aria-label="Rechercher un passeport"]');
        const searchButton = [...document.querySelectorAll('button')].find(
          (item) => item.textContent.trim() === 'Rechercher',
        );
        const saveButton = [...document.querySelectorAll('button')].find(
          (item) => item.textContent.includes('Enregistrer le passeport'),
        );
        if (!search || !searchButton || !saveButton) return false;
        if (!text.includes('Passeports de modèles Design DNA (0)')) return false;
        if (!text.includes('Aucun passeport enregistré.')) return false;
        if (!text.includes('Nouveau passeport')) return false;
        return {
          heading: 'Passeports de modèles Design DNA (0)',
          searchLabel: search.getAttribute('aria-label'),
          emptyShown: true,
          saveDisabled: saveButton.disabled,
        };
      })()`),
      6000,
    );
    const passportsBefore = designPassports.list(dataDir, store.getSettings(), {}).total;
    const catalogReady = await waitFor(
      () => js(`document.body.innerText.includes('Catalogue des packs (synchronisés automatiquement au démarrage ; import manuel disponible) · ECC (9)') && document.body.innerText.includes('Enquête et rapport (4)') && document.body.innerText.includes('Pack AAS (14)') && document.body.innerText.includes('Pack Design DNA (6)') && document.body.innerText.includes('Pack Stickman (7)') && document.body.innerText.includes('Pack UI UX Pro Max (18)') && document.body.innerText.includes('Pack API publiques (7)') && document.body.innerText.includes('planificateur') && document.body.innerText.includes('Cadrer une enquête') && document.body.innerText.includes('Évaluer un agent') && document.body.innerText.includes('Cadrer une vidéo stickman')`),
      6000,
    );
    const designCatalogUi = await waitFor(
      () => js(`document.body.innerText.includes('Pack Design DNA (6)') && document.body.innerText.includes('Pack Design DNA adapté') && document.body.innerText.includes('Scanner un design avec preuves') && document.body.innerText.includes('/design-dna') && document.body.innerText.includes('Textes français réécrits pour NEXUS-01')`),
      5000,
    );
    const stickmanCatalogUi = await waitFor(
      () => js(`document.body.innerText.includes('Pack Stickman (7)') && document.body.innerText.includes('Pack Stickman Vidéo adapté') && document.body.innerText.includes('Cadrer une vidéo stickman') && document.body.innerText.includes('/video-stickman') && document.body.innerText.includes('Textes français réécrits pour NEXUS-01') && document.body.innerText.includes('Markdown seul, sans script ni hook.')`),
      5000,
    );
    const stickmanUiCounts = await js(`(() => {
      const rows = [...document.querySelectorAll('li')].filter((row) => row.textContent.includes('Pack Stickman · '));
      return {
        total: rows.length,
        skills: rows.filter((row) => row.textContent.includes('Pack Stickman · compétence')).length,
        commands: rows.filter((row) => row.textContent.includes('Pack Stickman · commande')).length,
      };
    })()`);
    const uiUxCatalogUi = await waitFor(
      () => js(`document.body.innerText.includes('Pack UI UX Pro Max (18)') && document.body.innerText.includes('Pack UI UX Pro Max adapté') && document.body.innerText.includes('Méthode UI/UX Pro Max') && document.body.innerText.includes('/design-plan') && document.body.innerText.includes('/design-review') && document.body.innerText.includes('Markdown seul, sans script ni asset.')`),
      5000,
    );
    const publicApisCatalogUi = await waitFor(
      () => js(`document.body.innerText.includes('Pack API publiques (7)') && document.body.innerText.includes('Pack API publiques : Adapté du catalogue public-apis') && document.body.innerText.includes('API publiques : développement et données') && document.body.innerText.includes('API publiques : science et société') && document.body.innerText.includes('API publiques : vie quotidienne') && document.body.innerText.includes('Méthode API publique') && document.body.innerText.includes('Consommer une API publique') && document.body.innerText.includes('/api-publique') && document.body.innerText.includes('/verifier-api') && document.body.innerText.includes('Markdown seul, sans script ni asset, source distincte de l’auto-évolution.')`),
      5000,
    );
    const contratsOpenClick = await clickButton('Ouvrir les contrats de sécurité');
    const packButtonReady = await waitFor(
      () => js(`(() => {
        const button = [...document.querySelectorAll('button')].find((item) =>
          item.textContent.replace(/\\s+/g, ' ').trim().includes('Importer le pack Enquête et rapport'),
        );
        return !!button && !button.disabled;
      })()`),
      6000,
    );
    const packImportClick = await clickButton('Importer le pack Enquête et rapport');
    const packUiShown = await waitFor(
      () => js(`document.body.innerText.includes('4 importé(s), 0 ignoré(s), 0 erreur(s).') && document.body.innerText.includes('4 épingle(s) de packs.')`),
      10000,
    );
    const expectedEnquete = enquetePack.list();
    const importedEnqueteSkills = skills.list(dataDir).filter((row) => row.source === 'enquete');
    const importedEnqueteCommands = commands.list(dataDir).filter((row) => row.source === 'enquete');
    const enqueteImportedNames = ['cadrage-enquete', 'rapport-preuves'].every((name) =>
      importedEnqueteSkills.some((row) => row.name === name),
    ) && ['enquete', 'rapport'].every((name) =>
      importedEnqueteCommands.some((row) => row.name === name),
    );
    const enquetePins = packManifest.listPins(dataDir).filter((row) => row.pack === 'enquete');
    const enquetePinsOk = expectedEnquete.manifestStatus.ok &&
      enquetePins.length === 4 &&
      expectedEnquete.items.every((item) => enquetePins.some((pin) =>
        pin.kind === item.kind && pin.name === item.name && pin.sha256 === item.sha256,
      ));
    const enquetePackResult = {
      contratsOpenClick,
      packButtonReady: Boolean(packButtonReady),
      packImportClick,
      packUiShown: Boolean(packUiShown),
      imported: importedEnqueteSkills.length + importedEnqueteCommands.length,
      importedNames: enqueteImportedNames,
      pins: enquetePins.length,
      pinsOk: Boolean(enquetePinsOk),
      manifestOk: Boolean(expectedEnquete.manifestStatus.ok),
    };
    const selectPackClick = await clickByAria('Sélectionner planificateur');
    const selectionReady = await waitFor(
      () => js(`(() => {
        const button = [...document.querySelectorAll('button')].find((item) => item.textContent.includes('Importer la sélection (1)'));
        return !!button && !button.disabled;
      })()`),
      4000,
    );
    const importPackClick = await clickButton('Importer la sélection');
    const packImported = await waitFor(
      () => skills.list(dataDir).some((row) => row.name === 'planificateur' && row.source === 'ecc'),
      6000,
    );
    const importShown = await waitFor(
      () => js(`document.body.innerText.includes('1 importé(s), 0 ignoré(s), 0 erreur(s).') && document.body.innerText.includes('planificateur : importé')`),
      5000,
    );
    await waitFor(
      () => js(`(() => {
        const item = [...document.querySelectorAll('li')].find((row) =>
          row.textContent.includes('planificateur') && [...row.querySelectorAll('button')].some((button) => button.textContent.trim() === 'Importer'),
        );
        const button = item && [...item.querySelectorAll('button')].find((el) => el.textContent.trim() === 'Importer');
        return !!button && !button.disabled;
      })()`),
      4000,
    );
    const reimportPackClick = await js(`(() => {
      const item = [...document.querySelectorAll('li')].find((row) =>
        row.textContent.includes('planificateur') && [...row.querySelectorAll('button')].some((button) => button.textContent.trim() === 'Importer'),
      );
      if (!item) return 'missing-item';
      const button = [...item.querySelectorAll('button')].find((el) => el.textContent.trim() === 'Importer');
      if (!button) return 'missing-button';
      if (button.disabled) return 'disabled-button';
      button.click();
      return 'clicked';
    })()`);
    const reimportSkipped = await waitFor(
      () => js(`document.body.innerText.includes('0 importé(s), 1 ignoré(s), 0 erreur(s).') && document.body.innerText.includes('planificateur : déjà importé')`),
      5000,
    );
    const enqueteImportClick = packImportClick;
    const enqueteImported = Boolean(
      enquetePackResult.imported === 4 &&
        enquetePackResult.importedNames &&
        enquetePackResult.pinsOk,
    );
    const enqueteImportShown = Boolean(packUiShown);
    await waitFor(
      () => js(`(() => {
        const item = [...document.querySelectorAll('li')].find((row) =>
          row.textContent.includes('Cadrer une enquête') && [...row.querySelectorAll('button')].some((button) => button.textContent.trim() === 'Importer'),
        );
        const button = item && [...item.querySelectorAll('button')].find((el) => el.textContent.trim() === 'Importer');
        return !!button && !button.disabled;
      })()`),
      4000,
    );
    const enqueteReimportClick = await clickRowButton('Cadrer une enquête', 'Importer', true);
    const enqueteReimportSkipped = await waitFor(
      () => js(`document.body.innerText.includes('0 importé(s), 1 ignoré(s), 0 erreur(s).') && document.body.innerText.includes('cadrage-enquete : déjà importé')`),
      5000,
    );
    const expectedAas = aasPack.list();
    const expectedAasItem = expectedAas.items.find((item) => item.name === 'evaluation-agent');
    await waitFor(
      () => js(`(() => {
        const item = [...document.querySelectorAll('li')].find((row) =>
          row.textContent.includes('Évaluer un agent') && [...row.querySelectorAll('button')].some((button) => button.textContent.trim() === 'Importer'),
        );
        const button = item && [...item.querySelectorAll('button')].find((el) => el.textContent.trim() === 'Importer');
        return !!button && !button.disabled;
      })()`),
      4000,
    );
    const aasImportClick = await clickRowButton('Évaluer un agent', 'Importer', true);
    const aasSkillImported = await waitFor(
      () => skills.list(dataDir).some((row) => row.name === 'evaluation-agent' && row.source === 'aas'),
      6000,
    );
    const aasUiShown = await waitFor(
      () => js(`document.body.innerText.includes('1 importé(s), 0 ignoré(s), 0 erreur(s).') && document.body.innerText.includes('evaluation-agent : importé')`),
      5000,
    );
    const aasSkill = skills.list(dataDir).find((row) => row.name === 'evaluation-agent' && row.source === 'aas') || null;
    const aasSkillBody = aasSkill ? skills.get(dataDir, aasSkill.id)?.body || '' : '';
    const aasPin = packManifest.listPins(dataDir).find((row) =>
      row.pack === 'aas' && row.kind === 'skill' && row.name === 'evaluation-agent',
    ) || null;
    const aasPinOk = Boolean(
      expectedAasItem &&
        aasPin &&
        aasSkill &&
        aasSkill.source === 'aas' &&
        aasPin.sha256 === expectedAasItem.sha256 &&
        packManifest.verifyPin(dataDir, {
          pack: 'aas', kind: 'skill', name: 'evaluation-agent', sha256: expectedAasItem.sha256,
        }).ok &&
        aasSkillBody.includes('Figer le contrat'),
    );
    const remainingAasTitles = expectedAas.items
      .filter((item) => item.name !== 'evaluation-agent')
      .map((item) => item.title);
    const aasRemainingSelection = await js(`(() => {
      const titles = ${JSON.stringify(remainingAasTitles)};
      let clicked = 0;
      for (const title of titles) {
        const input = [...document.querySelectorAll('input[type="checkbox"]')].find((el) =>
          el.getAttribute('aria-label') === 'Sélectionner ' + title,
        );
        if (!input) return 'missing:' + title;
        if (input.disabled) return 'disabled:' + title;
        if (!input.checked) {
          input.click();
          clicked += 1;
        }
      }
      return clicked;
    })()`);
    const aasRemainingReady = await waitFor(
      () => js(`(() => {
        const button = [...document.querySelectorAll('button')].find((item) => item.textContent.includes('Importer la sélection (13)'));
        return !!button && !button.disabled;
      })()`),
      4000,
    );
    const aasRemainingImportClick = await clickButton('Importer la sélection');
    const aasAllImported = await waitFor(
      () => skills.list(dataDir).filter((row) => row.source === 'aas').length === 14 &&
        packManifest.listPins(dataDir).filter((row) => row.pack === 'aas').length === 14,
      8000,
    );
    const aasRemainingUiShown = await waitFor(
      () => js(`document.body.innerText.includes('13 importé(s), 0 ignoré(s), 0 erreur(s).') && document.body.innerText.includes('redaction-competences : importé')`),
      5000,
    );
    const aasAllSkills = skills.list(dataDir).filter((row) => row.source === 'aas');
    const aasAllPins = packManifest.listPins(dataDir).filter((row) => row.pack === 'aas');
    const aasBodiesOk = expectedAas.items.every((item) => {
      const stored = aasAllSkills.find((row) => row.name === item.name);
      if (!stored) return false;
      try {
        const expectedBody = skills.parseMarkdown(fs.readFileSync(path.join(aasPack.packRoot(), item.file), 'utf8')).body;
        return skills.get(dataDir, stored.id).body === expectedBody;
      } catch {
        return false;
      }
    });
    const aasAllPinsOk = expectedAas.items.every((item) => {
      const pin = aasAllPins.find((row) => row.kind === 'skill' && row.name === item.name);
      return Boolean(
        pin &&
        pin.sha256 === item.sha256 &&
        packManifest.verifyPin(dataDir, { pack: 'aas', kind: 'skill', name: item.name, sha256: item.sha256 }).ok,
      );
    });
    const evolutionAfterAas = evolution.status(dataDir, store.getSettings());
    const evolutionIntact = Boolean(
      evolutionAfterAas.applied.some((row) => row.id === evolutionSkill?.id && row.rolledBackAt) &&
        evolutionAfterAas.applied.some((row) => row.id === evolutionCommand?.id && row.rolledBackAt) &&
        skills.list(dataDir).some((row) => row.name === skillName && row.source === 'evolution' && row.status === 'archived') &&
        commands.list(dataDir).some((row) => row.name === commandName && row.source === 'evolution' && row.status === 'archived') &&
        store.getSettings().agentMaxSteps === evolutionBefore &&
        aasAllSkills.every((row) => !/^(sequence|reflexe|routine)-/.test(row.name)) &&
        aasAllSkills.every((row) => !skills.list(dataDir).some((other) => other.source === 'evolution' && other.name === row.name)) &&
        Object.keys(capabilities.CAPABILITIES).length === 62 &&
        evals.status(dataDir).scenarios.filter((row) => row.name !== 'Scénario UI' && row.name !== stickmanScenario.SCENARIO_NAME).length === 21 &&
        evals.status(dataDir).scenarios.filter((row) => row.name === stickmanScenario.SCENARIO_NAME && row.builtin === false).length === 1 &&
        audit.verify(dataDir).ok,
    );
    const aasPackResult = {
      catalogShown: Boolean(expectedAas.manifestStatus.ok && expectedAas.items.length === 14),
      importClick: aasImportClick,
      imported: Boolean(aasSkillImported && aasUiShown && aasSkill),
      name: aasSkill?.name || '',
      source: aasSkill?.source || '',
      pinSha256: aasPin?.sha256 || '',
      expectedSha256: expectedAasItem?.sha256 || '',
      pinOk: aasPinOk,
      manifestOk: Boolean(expectedAas.manifestStatus.ok),
      remainingSelection: aasRemainingSelection,
      remainingReady: Boolean(aasRemainingReady),
      remainingImportClick: aasRemainingImportClick,
      remainingUiShown: Boolean(aasRemainingUiShown),
      skills: aasAllSkills.length,
      pins: aasAllPins.length,
      allImported: Boolean(aasAllImported && aasAllSkills.length === 14 && aasAllPins.length === 14),
      allPinsOk: aasAllPinsOk,
      bodiesOk: aasBodiesOk,
      evolutionIntact,
    };
    const expectedDesign = designDnaPack.list();
    const designFirst = expectedDesign.items.find((item) => item.kind === 'skill' && item.name === 'scan-design-preuve');
    await waitFor(
      () => js(`(() => {
        const item = [...document.querySelectorAll('li')].find((row) =>
          row.textContent.includes('Scanner un design avec preuves') && [...row.querySelectorAll('button')].some((button) => button.textContent.trim() === 'Importer'),
        );
        const button = item && [...item.querySelectorAll('button')].find((el) => el.textContent.trim() === 'Importer');
        return !!button && !button.disabled;
      })()`),
      4000,
    );
    const designImportClick = await clickRowButton('Scanner un design avec preuves', 'Importer', true);
    const designSkillImported = await waitFor(
      () => skills.list(dataDir).some((row) => row.name === 'scan-design-preuve' && row.source === 'design-dna'),
      6000,
    );
    const designUiShown = await waitFor(
      () => js(`document.body.innerText.includes('1 importé(s), 0 ignoré(s), 0 erreur(s).') && document.body.innerText.includes('scan-design-preuve : importé')`),
      5000,
    );
    const designFirstStored = skills.list(dataDir).find((row) => row.name === 'scan-design-preuve' && row.source === 'design-dna') || null;
    const designFirstPin = packManifest.listPins(dataDir).find((row) =>
      row.pack === 'design-dna' && row.kind === 'skill' && row.name === 'scan-design-preuve',
    ) || null;
    const designFirstPinOk = Boolean(
      designFirst &&
        designFirstStored &&
        designFirstPin &&
        designFirstPin.sha256 === designFirst.sha256 &&
        packManifest.verifyPin(dataDir, {
          pack: 'design-dna', kind: 'skill', name: 'scan-design-preuve', sha256: designFirst.sha256,
        }).ok,
    );
    const remainingDesignTitles = expectedDesign.items
      .filter((item) => !(item.kind === designFirst?.kind && item.name === designFirst?.name))
      .map((item) => item.title);
    const designRemainingSelection = await js(`(() => {
      const titles = ${JSON.stringify(remainingDesignTitles)};
      let clicked = 0;
      for (const title of titles) {
        const input = [...document.querySelectorAll('input[type="checkbox"]')].find((el) =>
          el.getAttribute('aria-label') === 'Sélectionner ' + title,
        );
        if (!input) return 'missing:' + title;
        if (input.disabled) return 'disabled:' + title;
        if (!input.checked) {
          input.click();
          clicked += 1;
        }
      }
      return clicked;
    })()`);
    const designRemainingReady = await waitFor(
      () => js(`(() => {
        const button = [...document.querySelectorAll('button')].find((item) => item.textContent.includes('Importer la sélection (5)'));
        return !!button && !button.disabled;
      })()`),
      4000,
    );
    const designRemainingImportClick = await clickButton('Importer la sélection');
    const designAllImported = await waitFor(
      () => skills.list(dataDir).filter((row) => row.source === 'design-dna').length === 5 &&
        commands.list(dataDir).some((row) => row.name === 'design-dna' && row.source === 'design-dna') &&
        packManifest.listPins(dataDir).filter((row) => row.pack === 'design-dna').length === 6,
      8000,
    );
    const designRemainingUiShown = await waitFor(
      () => js(`document.body.innerText.includes('5 importé(s), 0 ignoré(s), 0 erreur(s).') && document.body.innerText.includes('design-dna : importé')`),
      5000,
    );
    const designAllSkills = skills.list(dataDir).filter((row) => row.source === 'design-dna');
    const designAllCommands = commands.list(dataDir).filter((row) => row.source === 'design-dna');
    const designAllPins = packManifest.listPins(dataDir).filter((row) => row.pack === 'design-dna');
    const designBodiesOk = expectedDesign.items.every((item) => {
      let markdown = '';
      try {
        markdown = fs.readFileSync(path.join(designDnaPack.packRoot(), item.file), 'utf8');
      } catch {
        return false;
      }
      if (item.kind === 'skill') {
        const stored = designAllSkills.find((row) => row.name === item.name);
        if (!stored) return false;
        try {
          return skills.get(dataDir, stored.id).body === skills.parseMarkdown(markdown).body;
        } catch {
          return false;
        }
      }
      const stored = designAllCommands.find((row) => row.name === item.name);
      if (!stored) return false;
      try {
        return commands.get(dataDir, stored.id).template === commands.parseMarkdown(markdown).template;
      } catch {
        return false;
      }
    });
    const designAllPinsOk = expectedDesign.items.every((item) => {
      const pin = designAllPins.find((row) => row.kind === item.kind && row.name === item.name);
      return Boolean(
        pin &&
          pin.sha256 === item.sha256 &&
          packManifest.verifyPin(dataDir, {
            pack: 'design-dna', kind: item.kind, name: item.name, sha256: item.sha256,
          }).ok,
      );
    });
    const designCommand = designAllCommands.find((row) => row.name === 'design-dna') || null;
    const designExpanded = commands.expandPrompt(dataDir, '/design-dna analyse mon affiche');
    const designCommandWorks = Boolean(
      designCommand &&
        designExpanded.matched &&
        designExpanded.command === 'design-dna' &&
        designExpanded.prompt.includes('analyse mon affiche') &&
        designExpanded.prompt.includes('Prépare un cadrage court') &&
        !designExpanded.prompt.includes('{{prompt}}') &&
        commands.get(dataDir, designCommand.id).usage.runs === 1,
    );
    const evolutionAfterDesign = evolution.status(dataDir, store.getSettings());
    const designEvolutionIntact = Boolean(
      evolutionAfterDesign.applied.some((row) => row.id === evolutionSkill?.id && row.rolledBackAt) &&
        evolutionAfterDesign.applied.some((row) => row.id === evolutionCommand?.id && row.rolledBackAt) &&
        skills.list(dataDir).some((row) => row.name === skillName && row.source === 'evolution' && row.status === 'archived') &&
        commands.list(dataDir).some((row) => row.name === commandName && row.source === 'evolution' && row.status === 'archived') &&
        store.getSettings().agentMaxSteps === evolutionBefore &&
        designAllSkills.every((row) => !/^(sequence|reflexe|routine)-/.test(row.name)) &&
        designAllSkills.every((row) => !skills.list(dataDir).some((other) => other.source === 'evolution' && other.name === row.name)) &&
        Object.keys(capabilities.CAPABILITIES).length === 62 &&
        evals.status(dataDir).scenarios.filter((row) => row.name !== 'Scénario UI' && row.name !== stickmanScenario.SCENARIO_NAME).length === 21 &&
        evals.status(dataDir).scenarios.filter((row) => row.name === stickmanScenario.SCENARIO_NAME && row.builtin === false).length === 1 &&
        audit.verify(dataDir).ok,
    );
    const designPackResult = {
      catalogShown: Boolean(designCatalogUi && expectedDesign.manifestStatus.ok && expectedDesign.items.length === 6),
      items: expectedDesign.items.length,
      manifestOk: Boolean(expectedDesign.manifestStatus.ok),
      importClick: designImportClick,
      imported: Boolean(designSkillImported && designUiShown && designFirstStored),
      name: designFirstStored?.name || '',
      source: designFirstStored?.source || '',
      pinSha256: designFirstPin?.sha256 || '',
      expectedSha256: designFirst?.sha256 || '',
      pinOk: designFirstPinOk,
      remainingSelection: designRemainingSelection,
      remainingReady: Boolean(designRemainingReady),
      remainingImportClick: designRemainingImportClick,
      remainingUiShown: Boolean(designRemainingUiShown),
      skills: designAllSkills.length,
      commands: designAllCommands.length,
      pins: designAllPins.length,
      allImported: Boolean(designAllImported && designAllSkills.length === 5 && designAllCommands.length === 1 && designAllPins.length === 6),
      allPinsOk: designAllPinsOk,
      bodiesOk: designBodiesOk,
      commandWorks: designCommandWorks,
      evolutionIntact: designEvolutionIntact,
    };
    const expectedStickman = stickmanPack.list();
    const stickmanFirst = expectedStickman.items.find((item) => item.kind === 'skill' && item.name === 'cadrage-video-stickman');
    await waitFor(
      () => js(`(() => {
        const item = [...document.querySelectorAll('li')].find((row) =>
          row.textContent.includes('Cadrer une vidéo stickman') && [...row.querySelectorAll('button')].some((button) => button.textContent.trim() === 'Importer'),
        );
        const button = item && [...item.querySelectorAll('button')].find((el) => el.textContent.trim() === 'Importer');
        return !!button && !button.disabled;
      })()`),
      4000,
    );
    const stickmanImportClick = await clickRowButton('Cadrer une vidéo stickman', 'Importer', true);
    const stickmanSkillImported = await waitFor(
      () => skills.list(dataDir).some((row) => row.name === 'cadrage-video-stickman' && row.source === 'stickman-video'),
      6000,
    );
    const stickmanUiShown = await waitFor(
      () => js(`document.body.innerText.includes('1 importé(s), 0 ignoré(s), 0 erreur(s).') && document.body.innerText.includes('cadrage-video-stickman : importé')`),
      5000,
    );
    const stickmanFirstStored = skills.list(dataDir).find((row) => row.name === 'cadrage-video-stickman' && row.source === 'stickman-video') || null;
    const stickmanFirstPin = packManifest.listPins(dataDir).find((row) =>
      row.pack === 'stickman-video' && row.kind === 'skill' && row.name === 'cadrage-video-stickman',
    ) || null;
    const stickmanFirstPinOk = Boolean(
      stickmanFirst &&
        stickmanFirstStored &&
        stickmanFirstPin &&
        stickmanFirstPin.sha256 === stickmanFirst.sha256 &&
        packManifest.verifyPin(dataDir, {
          pack: 'stickman-video', kind: 'skill', name: 'cadrage-video-stickman', sha256: stickmanFirst.sha256,
        }).ok,
    );
    const remainingStickmanTitles = expectedStickman.items
      .filter((item) => !(item.kind === stickmanFirst?.kind && item.name === stickmanFirst?.name))
      .map((item) => item.title);
    const stickmanRemainingSelection = await js(`(() => {
      const titles = ${JSON.stringify(remainingStickmanTitles)};
      let clicked = 0;
      for (const title of titles) {
        const input = [...document.querySelectorAll('input[type="checkbox"]')].find((el) =>
          el.getAttribute('aria-label') === 'Sélectionner ' + title,
        );
        if (!input) return 'missing:' + title;
        if (input.disabled) return 'disabled:' + title;
        if (!input.checked) {
          input.click();
          clicked += 1;
        }
      }
      return clicked;
    })()`);
    const stickmanRemainingReady = await waitFor(
      () => js(`(() => {
        const button = [...document.querySelectorAll('button')].find((item) => item.textContent.includes('Importer la sélection (6)'));
        return !!button && !button.disabled;
      })()`),
      4000,
    );
    const stickmanRemainingImportClick = await clickButton('Importer la sélection');
    const stickmanAllImported = await waitFor(
      () => skills.list(dataDir).filter((row) => row.source === 'stickman-video').length === 4 &&
        commands.list(dataDir).filter((row) => row.source === 'stickman-video').length === 3 &&
        packManifest.listPins(dataDir).filter((row) => row.pack === 'stickman-video').length === 7,
      8000,
    );
    const stickmanRemainingUiShown = await waitFor(
      () => js(`document.body.innerText.includes('6 importé(s), 0 ignoré(s), 0 erreur(s).') && document.body.innerText.includes('video-stickman : importé')`),
      5000,
    );
    const stickmanAllSkills = skills.list(dataDir).filter((row) => row.source === 'stickman-video');
    const stickmanAllCommands = commands.list(dataDir).filter((row) => row.source === 'stickman-video');
    const stickmanAllPins = packManifest.listPins(dataDir).filter((row) => row.pack === 'stickman-video');
    const stickmanBodiesOk = expectedStickman.items.every((item) => {
      let markdown = '';
      try {
        markdown = fs.readFileSync(path.join(stickmanPack.packRoot(), item.file), 'utf8');
      } catch {
        return false;
      }
      if (item.kind === 'skill') {
        const stored = stickmanAllSkills.find((row) => row.name === item.name);
        if (!stored) return false;
        try {
          return skills.get(dataDir, stored.id).body === skills.parseMarkdown(markdown).body;
        } catch {
          return false;
        }
      }
      const stored = stickmanAllCommands.find((row) => row.name === item.name);
      if (!stored) return false;
      try {
        return commands.get(dataDir, stored.id).template === commands.parseMarkdown(markdown).template;
      } catch {
        return false;
      }
    });
    const stickmanAllPinsOk = expectedStickman.items.every((item) => {
      const pin = stickmanAllPins.find((row) => row.kind === item.kind && row.name === item.name);
      return Boolean(
        pin &&
          pin.sha256 === item.sha256 &&
          packManifest.verifyPin(dataDir, {
            pack: 'stickman-video', kind: item.kind, name: item.name, sha256: item.sha256,
          }).ok,
      );
    });
    const stickmanCommand = stickmanAllCommands.find((row) => row.name === 'video-stickman') || null;
    const stickmanExpanded = commands.expandPrompt(dataDir, '/video-stickman une vidéo sur la patience');
    const stickmanCommandWorks = Boolean(
      stickmanCommand &&
        stickmanExpanded.matched &&
        stickmanExpanded.command === 'video-stickman' &&
        stickmanExpanded.prompt.includes('une vidéo sur la patience') &&
        stickmanExpanded.prompt.includes('Portes d’approbation') &&
        !stickmanExpanded.prompt.includes('{{prompt}}') &&
        commands.get(dataDir, stickmanCommand.id).usage.runs === 1,
    );
    const stickmanImportAudit = audit.listEvents(dataDir, 1000).some((row) => row.type === 'stickman_import');
    const evolutionAfterStickman = evolution.status(dataDir, store.getSettings());
    const stickmanEvolutionIntact = Boolean(
      evolutionAfterStickman.applied.some((row) => row.id === evolutionSkill?.id && row.rolledBackAt) &&
        evolutionAfterStickman.applied.some((row) => row.id === evolutionCommand?.id && row.rolledBackAt) &&
        skills.list(dataDir).some((row) => row.name === skillName && row.source === 'evolution' && row.status === 'archived') &&
        commands.list(dataDir).some((row) => row.name === commandName && row.source === 'evolution' && row.status === 'archived') &&
        store.getSettings().agentMaxSteps === evolutionBefore &&
        stickmanAllSkills.every((row) => !/^(sequence|reflexe|routine)-/.test(row.name)) &&
        stickmanAllSkills.every((row) => !skills.list(dataDir).some((other) => other.source === 'evolution' && other.name === row.name)) &&
        Object.keys(capabilities.CAPABILITIES).length === 62 &&
        evals.status(dataDir).scenarios.filter((row) => row.name !== 'Scénario UI' && row.name !== stickmanScenario.SCENARIO_NAME).length === 21 &&
        evals.status(dataDir).scenarios.filter((row) => row.name === stickmanScenario.SCENARIO_NAME && row.builtin === false).length === 1 &&
        stickmanImportAudit &&
        audit.verify(dataDir).ok,
    );
    const stickmanPackResult = {
      catalogShown: Boolean(
        stickmanCatalogUi &&
          stickmanUiCounts?.total === 7 &&
          stickmanUiCounts?.skills === 4 &&
          stickmanUiCounts?.commands === 3 &&
          expectedStickman.manifestStatus.ok &&
          expectedStickman.items.length === 7,
      ),
      items: expectedStickman.items.length,
      manifestOk: Boolean(expectedStickman.manifestStatus.ok),
      importClick: stickmanImportClick,
      imported: Boolean(stickmanSkillImported && stickmanUiShown && stickmanFirstStored),
      name: stickmanFirstStored?.name || '',
      source: stickmanFirstStored?.source || '',
      pinSha256: stickmanFirstPin?.sha256 || '',
      expectedSha256: stickmanFirst?.sha256 || '',
      pinOk: stickmanFirstPinOk,
      remainingSelection: stickmanRemainingSelection,
      remainingReady: Boolean(stickmanRemainingReady),
      remainingImportClick: stickmanRemainingImportClick,
      remainingUiShown: Boolean(stickmanRemainingUiShown),
      skills: stickmanAllSkills.length,
      commands: stickmanAllCommands.length,
      pins: stickmanAllPins.length,
      allImported: Boolean(stickmanAllImported && stickmanAllSkills.length === 4 && stickmanAllCommands.length === 3 && stickmanAllPins.length === 7),
      allPinsOk: stickmanAllPinsOk,
      bodiesOk: stickmanBodiesOk,
      commandWorks: stickmanCommandWorks,
      importAudit: Boolean(stickmanImportAudit),
      evolutionIntact: stickmanEvolutionIntact,
    };
    const expectedUiUx = uiuxPack.list();
    const uiUxFirst = expectedUiUx.items.find((item) => item.kind === 'skill' && item.name === 'ui-ux-pro-max');
    const uiUxDataNames = ['donnees-styles', 'donnees-palettes', 'donnees-typographie', 'donnees-ux'];
    const uiUxDataItems = uiUxDataNames
      .map((name) => expectedUiUx.items.find((item) => item.kind === 'skill' && item.name === name))
      .filter(Boolean);
    const uiUxRowReady = await waitFor(
      () => js(`(() => {
        const item = [...document.querySelectorAll('li')].find((row) =>
          row.textContent.includes('Méthode UI/UX Pro Max') && [...row.querySelectorAll('button')].some((button) => button.textContent.trim() === 'Importer'),
        );
        const button = item && [...item.querySelectorAll('button')].find((el) => el.textContent.trim() === 'Importer');
        return !!button && !button.disabled;
      })()`),
      4000,
    );
    const uiUxImportClick = await clickRowButton('Méthode UI/UX Pro Max', 'Importer', true);
    const uiUxImported = await waitFor(
      () => skills.list(dataDir).some((row) => row.name === 'ui-ux-pro-max' && row.source === 'ui-ux-pro-max'),
      6000,
    );
    const uiUxUiShown = await waitFor(
      () => js(`document.body.innerText.includes('1 importé(s), 0 ignoré(s), 0 erreur(s).') && document.body.innerText.includes('ui-ux-pro-max : importé')`),
      5000,
    );
    const uiUxStored = skills.list(dataDir).find((row) => row.name === 'ui-ux-pro-max' && row.source === 'ui-ux-pro-max') || null;
    const uiUxPin = packManifest.listPins(dataDir).find((row) =>
      row.pack === 'ui-ux-pro-max' && row.kind === 'skill' && row.name === 'ui-ux-pro-max',
    ) || null;
    const uiUxPinOk = Boolean(
      uiUxFirst &&
        uiUxStored &&
        uiUxPin &&
        uiUxPin.sha256 === uiUxFirst.sha256 &&
        packManifest.verifyPin(dataDir, {
          pack: 'ui-ux-pro-max', kind: 'skill', name: 'ui-ux-pro-max', sha256: uiUxFirst.sha256,
        }).ok,
    );
    const uiUxBodyOk = (() => {
      if (!uiUxFirst || !uiUxStored) return false;
      try {
        const markdown = fs.readFileSync(path.join(uiuxPack.packRoot(), uiUxFirst.file), 'utf8');
        const body = skills.get(dataDir, uiUxStored.id).body;
        return body === skills.parseMarkdown(markdown).body && body.includes('Priorités de décision');
      } catch {
        return false;
      }
    })();
    const uiUxCommand = expectedUiUx.items.find((item) => item.kind === 'command' && item.name === 'design-plan');
    const uiUxCommandRowReady = await waitFor(
      () => js(`(() => {
        const item = [...document.querySelectorAll('li')].find((row) =>
          row.textContent.includes('/design-plan') && [...row.querySelectorAll('button')].some((button) => button.textContent.trim() === 'Importer'),
        );
        const button = item && [...item.querySelectorAll('button')].find((el) => el.textContent.trim() === 'Importer');
        return !!button && !button.disabled;
      })()`),
      4000,
    );
    const uiUxCommandImportClick = await clickRowButton('/design-plan', 'Importer', true);
    const uiUxCommandImported = await waitFor(
      () => commands.list(dataDir).some((row) => row.name === 'design-plan' && row.source === 'ui-ux-pro-max'),
      6000,
    );
    const uiUxCommandUiShown = await waitFor(
      () => js(`document.body.innerText.includes('1 importé(s), 0 ignoré(s), 0 erreur(s).') && document.body.innerText.includes('design-plan : importé')`),
      5000,
    );
    const uiUxCommandStoredSummary = commands.list(dataDir).find((row) => row.name === 'design-plan' && row.source === 'ui-ux-pro-max') || null;
    const uiUxCommandStored = uiUxCommandStoredSummary ? commands.get(dataDir, uiUxCommandStoredSummary.id) : null;
    const uiUxCommandPin = packManifest.listPins(dataDir).find((row) =>
      row.pack === 'ui-ux-pro-max' && row.kind === 'command' && row.name === 'design-plan',
    ) || null;
    const uiUxCommandPinOk = Boolean(
      uiUxCommand &&
        uiUxCommandStored &&
        uiUxCommandPin &&
        uiUxCommandPin.sha256 === uiUxCommand.sha256 &&
        packManifest.verifyPin(dataDir, {
          pack: 'ui-ux-pro-max', kind: 'command', name: 'design-plan', sha256: uiUxCommand.sha256,
        }).ok,
    );
    const uiUxCommandBodyOk = (() => {
      if (!uiUxCommand || !uiUxCommandStored) return false;
      try {
        const markdown = fs.readFileSync(path.join(uiuxPack.packRoot(), uiUxCommand.file), 'utf8');
        const template = commands.parseMarkdown(markdown).template;
        return (
          uiUxCommandStored.template === template &&
          template.includes('système de design avant') &&
          template.includes('{{prompt}}')
        );
      } catch {
        return false;
      }
    })();
    const uiUxExpanded = commands.expandPrompt(dataDir, '/design-plan refonte de la page tarifs');
    const uiUxCommandWorks = Boolean(
      uiUxCommandStored &&
        uiUxExpanded.matched &&
        uiUxExpanded.command === 'design-plan' &&
        uiUxExpanded.prompt.includes('refonte de la page tarifs') &&
        uiUxExpanded.prompt.includes('huit points courts') &&
        !uiUxExpanded.prompt.includes('{{prompt}}') &&
        commands.get(dataDir, uiUxCommandStored.id).usage.runs === 1,
    );
    const uiUxDataSelection = await js(`(() => {
      const titles = ${JSON.stringify(uiUxDataItems.map((item) => item.title))};
      let clicked = 0;
      for (const title of titles) {
        const input = [...document.querySelectorAll('input[type="checkbox"]')].find((el) =>
          el.getAttribute('aria-label') === 'Sélectionner ' + title,
        );
        if (!input) return 'missing:' + title;
        if (input.disabled) return 'disabled:' + title;
        if (!input.checked) {
          input.click();
          clicked += 1;
        }
      }
      return clicked;
    })()`);
    const uiUxDataReady = await waitFor(
      () => js(`(() => {
        const button = [...document.querySelectorAll('button')].find((item) => item.textContent.includes('Importer la sélection (4)'));
        return !!button && !button.disabled;
      })()`),
      4000,
    );
    const uiUxDataImportClick = await clickButton('Importer la sélection');
    const uiUxDataImported = await waitFor(
      () => skills.list(dataDir).filter((row) => row.source === 'ui-ux-pro-max').length === 5 &&
        packManifest.listPins(dataDir).filter((row) => row.pack === 'ui-ux-pro-max').length === 6,
      8000,
    );
    const uiUxDataUiShown = await waitFor(
      () => js(`document.body.innerText.includes('4 importé(s), 0 ignoré(s), 0 erreur(s).') &&
        document.body.innerText.includes('donnees-styles : importé') &&
        document.body.innerText.includes('donnees-palettes : importé') &&
        document.body.innerText.includes('donnees-typographie : importé') &&
        document.body.innerText.includes('donnees-ux : importé')`),
      5000,
    );
    const uiUxAllSkills = skills.list(dataDir).filter((row) => row.source === 'ui-ux-pro-max');
    const uiUxAllCommands = commands.list(dataDir).filter((row) => row.source === 'ui-ux-pro-max');
    const uiUxAllPins = packManifest.listPins(dataDir).filter((row) => row.pack === 'ui-ux-pro-max');
    const uiUxDataStored = uiUxDataItems.map((item) =>
      uiUxAllSkills.find((row) => row.name === item.name) || null,
    );
    const uiUxDataBodiesOk = uiUxDataItems.every((item) => {
      const stored = uiUxAllSkills.find((row) => row.name === item.name);
      if (!stored) return false;
      try {
        const markdown = fs.readFileSync(path.join(uiuxPack.packRoot(), item.file), 'utf8');
        return skills.get(dataDir, stored.id).body === skills.parseMarkdown(markdown).body;
      } catch {
        return false;
      }
    });
    const uiUxDataPinsOk = uiUxDataItems.every((item) => {
      const pin = uiUxAllPins.find((row) => row.kind === 'skill' && row.name === item.name);
      return Boolean(
        pin &&
          pin.sha256 === item.sha256 &&
          packManifest.verifyPin(dataDir, {
            pack: 'ui-ux-pro-max', kind: 'skill', name: item.name, sha256: item.sha256,
          }).ok,
      );
    });
    const uiUxImportEvents = audit.listEvents(dataDir, 1000).filter((row) => row.type === 'uiux_import');
    const uiUxAuditEventOk = (expected) => uiUxImportEvents.some((row) =>
      Array.isArray(row.imported) &&
      row.imported.length === 1 &&
      row.imported.includes(expected) &&
      Array.isArray(row.skipped) &&
      row.skipped.length === 0 &&
      Array.isArray(row.errors) &&
      row.errors.length === 0,
    );
    const uiUxDataAuditOk = uiUxImportEvents.some((row) => {
      const expectedIds = uiUxDataItems.map((item) => `skill:${item.name}`);
      return Array.isArray(row.imported) &&
        row.imported.length === expectedIds.length &&
        expectedIds.every((id) => row.imported.includes(id)) &&
        Array.isArray(row.skipped) &&
        row.skipped.length === 0 &&
        Array.isArray(row.errors) &&
        row.errors.length === 0;
    });
    const uiUxSkillAuditOk = uiUxAuditEventOk('skill:ui-ux-pro-max');
    const uiUxCommandAuditOk = uiUxAuditEventOk('command:design-plan');
    const uiUxAuditOk = uiUxImportEvents.length === 3 && uiUxSkillAuditOk && uiUxCommandAuditOk && uiUxDataAuditOk;
    const uiUxSearchCases = [
      { name: 'donnees-styles', query: 'style minimaliste pour application de productivité', expected: 'Minimalism & Swiss Style', limit: 3 },
      { name: 'donnees-palettes', query: 'palette pour application médicale', expected: 'Medical Clinic', limit: 3 },
      { name: 'donnees-typographie', query: 'police élégante pour restaurant', expected: 'Restaurant Menu', limit: 2 },
      { name: 'donnees-ux', query: 'afficher ou masquer le mot de passe', expected: 'Password Visibility', limit: 3 },
    ];
    const uiUxSearches = [];
    for (const searchCase of uiUxSearchCases) {
      const stored = uiUxAllSkills.find((row) => row.name === searchCase.name) || null;
      const before = stored ? skills.get(dataDir, stored.id) : null;
      const output = await toolbox.execute(
        'skill_read',
        { name: searchCase.name, query: searchCase.query, limit: searchCase.limit },
        { runId: `uiux-search-${searchCase.name}`, settings: store.getSettings() },
      );
      const hits = Array.isArray(output.search?.hits) ? output.search.hits : [];
      const after = stored ? skills.get(dataDir, stored.id) : null;
      const bodyUnchanged = Boolean(before && after && before.body === after.body && before.updatedAt === after.updatedAt);
      const hitShapeOk = hits.every((hit) =>
        hit &&
          Number.isInteger(hit.line) && hit.line > 0 &&
          typeof hit.heading === 'string' &&
          typeof hit.excerpt === 'string' && hit.excerpt.length > 0 && hit.excerpt.length <= 600 &&
          Number.isFinite(hit.score) &&
          Number.isInteger(hit.matchedTerms) && hit.matchedTerms > 0,
      );
      const matchedLines = Number(output.search?.matchedLines) || 0;
      const limitOk = hits.length > 0 && hits.length <= searchCase.limit && hits.length === Math.min(searchCase.limit, matchedLines);
      const topExpected = (hits[0]?.excerpt || '').includes(searchCase.expected);
      const ok = Boolean(
        output.name === searchCase.name &&
          output.source === 'ui-ux-pro-max' &&
          output.body === undefined &&
          Number(output.bodyChars) > 0 &&
          output.search?.query === searchCase.query &&
          Number(output.search?.terms) > 0 &&
          Number(output.search?.totalLines) > 0 &&
          matchedLines > 0 &&
          limitOk &&
          hitShapeOk &&
          topExpected &&
          bodyUnchanged,
      );
      uiUxSearches.push({
        name: searchCase.name,
        query: searchCase.query,
        source: output.source || '',
        noBody: output.body === undefined,
        bodyChars: Number(output.bodyChars) || 0,
        terms: Number(output.search?.terms) || 0,
        totalLines: Number(output.search?.totalLines) || 0,
        matchedLines,
        hits: hits.length,
        limit: searchCase.limit,
        topLine: hits[0]?.line || 0,
        topExpected,
        topExcerpt: (hits[0]?.excerpt || '').slice(0, 160),
        hitShapeOk,
        bodyUnchanged,
        ok,
      });
    }
    const uiUxMissOutput = await toolbox.execute(
      'skill_read',
      { name: 'donnees-palettes', query: 'zzzz-introuvable' },
      { runId: 'uiux-search-miss', settings: store.getSettings() },
    );
    const uiUxSearchMiss = {
      source: uiUxMissOutput.source || '',
      noBody: uiUxMissOutput.body === undefined,
      hits: Array.isArray(uiUxMissOutput.search?.hits) ? uiUxMissOutput.search.hits.length : -1,
      message: String(uiUxMissOutput.search?.message || ''),
    };
    const uiUxSearchMissOk = Boolean(
      uiUxSearchMiss.source === 'ui-ux-pro-max' &&
        uiUxSearchMiss.noBody &&
        uiUxSearchMiss.hits === 0 &&
        uiUxSearchMiss.message.includes('Aucune ligne'),
    );
    const uiUxSearchOk = Boolean(
      uiUxSearches.length === 4 &&
        uiUxSearches.every((row) => row.ok) &&
        uiUxSearchMissOk &&
        toolbox.tools.length === 62,
    );
    const evolutionAfterUiUx = evolution.status(dataDir, store.getSettings());
    const uiUxEvolutionIntact = Boolean(
      uiUxStored &&
        evolutionAfterUiUx.applied.some((row) => row.id === evolutionSkill?.id && row.rolledBackAt) &&
        evolutionAfterUiUx.applied.some((row) => row.id === evolutionCommand?.id && row.rolledBackAt) &&
        skills.list(dataDir).some((row) => row.name === skillName && row.source === 'evolution' && row.status === 'archived') &&
        commands.list(dataDir).some((row) => row.name === commandName && row.source === 'evolution' && row.status === 'archived') &&
        store.getSettings().agentMaxSteps === evolutionBefore &&
        uiUxAllSkills.every((row) => !/^(sequence|reflexe|routine)-/.test(row.name)) &&
        uiUxAllSkills.every((row) => !skills.list(dataDir).some((other) => other.source === 'evolution' && other.name === row.name)) &&
        Object.keys(capabilities.CAPABILITIES).length === 62 &&
        evals.status(dataDir).scenarios.filter((row) => row.name !== 'Scénario UI' && row.name !== stickmanScenario.SCENARIO_NAME).length === 21 &&
        evals.status(dataDir).scenarios.filter((row) => row.name === stickmanScenario.SCENARIO_NAME && row.builtin === false).length === 1 &&
        audit.verify(dataDir).ok,
    );
    const uiUxPackResult = {
      catalogShown: Boolean(uiUxCatalogUi && expectedUiUx.manifestStatus.ok && expectedUiUx.items.length === 18),
      items: expectedUiUx.items.length,
      manifestOk: Boolean(expectedUiUx.manifestStatus.ok),
      rowReady: Boolean(uiUxRowReady),
      importClick: uiUxImportClick,
      imported: Boolean(uiUxImported && uiUxUiShown && uiUxStored),
      name: uiUxStored?.name || '',
      source: uiUxStored?.source || '',
      pinSha256: uiUxPin?.sha256 || '',
      expectedSha256: uiUxFirst?.sha256 || '',
      pinOk: uiUxPinOk,
      bodyOk: uiUxBodyOk,
      commandRowReady: Boolean(uiUxCommandRowReady),
      commandImportClick: uiUxCommandImportClick,
      commandImported: Boolean(uiUxCommandImported && uiUxCommandUiShown && uiUxCommandStored),
      commandName: uiUxCommandStoredSummary?.name || '',
      commandSource: uiUxCommandStoredSummary?.source || '',
      commandPinSha256: uiUxCommandPin?.sha256 || '',
      commandExpectedSha256: uiUxCommand?.sha256 || '',
      commandPinOk: uiUxCommandPinOk,
      commandBodyOk: uiUxCommandBodyOk,
      commandWorks: uiUxCommandWorks,
      data: {
        selection: uiUxDataSelection,
        ready: Boolean(uiUxDataReady),
        importClick: uiUxDataImportClick,
        imported: Boolean(uiUxDataImported && uiUxDataUiShown),
        skills: uiUxDataStored.filter(Boolean).length,
        names: uiUxDataStored.filter(Boolean).map((row) => row.name),
        bodiesOk: uiUxDataBodiesOk,
        pinsOk: uiUxDataPinsOk,
        audit: uiUxDataAuditOk,
      },
      skills: uiUxAllSkills.length,
      commands: uiUxAllCommands.length,
      pins: uiUxAllPins.length,
      audit: uiUxAuditOk,
      skillAudit: uiUxSkillAuditOk,
      commandAudit: uiUxCommandAuditOk,
      dataAudit: uiUxDataAuditOk,
      search: {
        ok: uiUxSearchOk,
        cases: uiUxSearches,
        miss: uiUxSearchMiss,
        tools: toolbox.tools.length,
      },
      expansion: {
        matched: Boolean(uiUxExpanded.matched),
        command: uiUxExpanded.command || '',
        hasArgument: uiUxExpanded.prompt.includes('refonte de la page tarifs'),
        hasTemplateMarker: uiUxExpanded.prompt.includes('huit points courts'),
        placeholderLeft: uiUxExpanded.prompt.includes('{{prompt}}'),
      },
      evolutionIntact: uiUxEvolutionIntact,
    };
    const expectedPublicApis = publicApisPack.list();
    const publicApisTitles = expectedPublicApis.items.map((item) => item.title);
    const publicApisSelection = await js(`(() => {
      const titles = ${JSON.stringify(publicApisTitles)};
      let clicked = 0;
      for (const title of titles) {
        const input = [...document.querySelectorAll('input[type="checkbox"]')].find((el) =>
          el.getAttribute('aria-label') === 'Sélectionner ' + title,
        );
        if (!input) return 'missing:' + title;
        if (input.disabled) return 'disabled:' + title;
        if (!input.checked) {
          input.click();
          clicked += 1;
        }
      }
      return clicked;
    })()`);
    const publicApisSelectionReady = await waitFor(
      () => js(`(() => {
        const button = [...document.querySelectorAll('button')].find((item) => item.textContent.includes('Importer la sélection (7)'));
        return !!button && !button.disabled;
      })()`),
      4000,
    );
    const publicApisImportClick = await clickButton('Importer la sélection');
    const publicApisImported = await waitFor(
      () => skills.list(dataDir).filter((row) => row.source === 'public-apis').length === 5 &&
        commands.list(dataDir).filter((row) => row.source === 'public-apis').length === 2 &&
        packManifest.listPins(dataDir).filter((row) => row.pack === 'public-apis').length === 7,
      8000,
    );
    const publicApisUiShown = await waitFor(
      () => js(`document.body.innerText.includes('7 importé(s), 0 ignoré(s), 0 erreur(s).') &&
        document.body.innerText.includes('api-publiques-dev-data : importé') &&
        document.body.innerText.includes('api-publiques-science-societe : importé') &&
        document.body.innerText.includes('api-publiques-quotidien : importé') &&
        document.body.innerText.includes('methode-api-publique : importé') &&
        document.body.innerText.includes('consommer-api-publique : importé') &&
        document.body.innerText.includes('api-publique : importé') &&
        document.body.innerText.includes('verifier-api : importé')`),
      5000,
    );
    const publicApisAllSkills = skills.list(dataDir).filter((row) => row.source === 'public-apis');
    const publicApisAllCommands = commands.list(dataDir).filter((row) => row.source === 'public-apis');
    const publicApisAllPins = packManifest.listPins(dataDir).filter((row) => row.pack === 'public-apis');
    const publicApisBodiesOk = expectedPublicApis.items.every((item) => {
      const stored = item.kind === 'skill'
        ? publicApisAllSkills.find((row) => row.name === item.name)
        : publicApisAllCommands.find((row) => row.name === item.name);
      if (!stored) return false;
      try {
        const markdown = fs.readFileSync(path.join(publicApisPack.packRoot(), item.file), 'utf8');
        return item.kind === 'skill'
          ? skills.get(dataDir, stored.id).body === skills.parseMarkdown(markdown).body
          : commands.get(dataDir, stored.id).template === commands.parseMarkdown(markdown).template;
      } catch {
        return false;
      }
    });
    const publicApisPinsOk = expectedPublicApis.items.every((item) => {
      const pin = publicApisAllPins.find((row) => row.kind === item.kind && row.name === item.name);
      return Boolean(
        pin &&
          pin.sha256 === item.sha256 &&
          packManifest.verifyPin(dataDir, {
            pack: 'public-apis', kind: item.kind, name: item.name, sha256: item.sha256,
          }).ok,
      );
    });
    const publicApisImportEvents = audit.listEvents(dataDir, 1000).filter((row) => row.type === 'public_apis_import');
    const publicApisAuditOk = publicApisImportEvents.some((row) =>
      Array.isArray(row.imported) &&
      row.imported.length === 7 &&
      expectedPublicApis.items.every((item) => row.imported.includes(`skill:${item.name}`) || row.imported.includes(`command:${item.name}`)) &&
      Array.isArray(row.skipped) &&
      row.skipped.length === 0 &&
      Array.isArray(row.errors) &&
      row.errors.length === 0,
    );
    const publicApisExpanded = commands.expandPrompt(dataDir, '/api-publique API météo sans clé pour Paris');
    const publicApisVerifyExpanded = commands.expandPrompt(dataDir, '/verifier-api wttr.in');
    const publicApisApiExpansionOk = Boolean(
      publicApisExpanded.matched &&
        publicApisExpanded.command === 'api-publique' &&
        publicApisExpanded.prompt.includes('API météo sans clé pour Paris') &&
        publicApisExpanded.prompt.includes('trois fiches d’annuaire') &&
        !publicApisExpanded.prompt.includes('{{prompt}}'),
    );
    const publicApisVerifyExpansionOk = Boolean(
      publicApisVerifyExpanded.matched &&
        publicApisVerifyExpanded.command === 'verifier-api' &&
        publicApisVerifyExpanded.prompt.includes('wttr.in') &&
        publicApisVerifyExpanded.prompt.includes('Contrôles obligatoires') &&
        !publicApisVerifyExpanded.prompt.includes('{{prompt}}'),
    );
    const publicApisStoredSummary = publicApisAllSkills.find((row) => row.name === 'api-publiques-quotidien') || null;
    const publicApisStoredBefore = publicApisStoredSummary ? skills.get(dataDir, publicApisStoredSummary.id) : null;
    const publicApisSearchResult = await toolbox.execute(
      'skill_read',
      { name: 'api-publiques-quotidien', query: 'wttr.in', limit: 3 },
      { runId: 'public-apis-search', settings: store.getSettings() },
    );
    const publicApisSearchHits = Array.isArray(publicApisSearchResult.search?.hits) ? publicApisSearchResult.search.hits : [];
    const publicApisSearchMiss = await toolbox.execute(
      'skill_read',
      { name: 'api-publiques-quotidien', query: 'zzzz-introuvable' },
      { runId: 'public-apis-search-miss', settings: store.getSettings() },
    );
    const publicApisStoredAfter = publicApisStoredSummary ? skills.get(dataDir, publicApisStoredSummary.id) : null;
    const publicApisSearchOk = Boolean(
      publicApisSearchResult.name === 'api-publiques-quotidien' &&
        publicApisSearchResult.source === 'public-apis' &&
        publicApisSearchResult.body === undefined &&
        Number(publicApisSearchResult.bodyChars) > 0 &&
        publicApisSearchResult.search?.query === 'wttr.in' &&
        publicApisSearchHits.length > 0 &&
        publicApisSearchHits.length <= 3 &&
        publicApisSearchHits.every((hit) =>
          hit &&
            Number.isInteger(hit.line) && hit.line > 0 &&
            typeof hit.heading === 'string' &&
            typeof hit.excerpt === 'string' && hit.excerpt.length > 0 && hit.excerpt.length <= 600 &&
            Number.isFinite(hit.score) &&
            Number.isInteger(hit.matchedTerms) && hit.matchedTerms > 0,
        ) &&
        (publicApisSearchHits[0]?.excerpt || '').includes('wttr.in') &&
        publicApisSearchMiss.body === undefined &&
        Array.isArray(publicApisSearchMiss.search?.hits) && publicApisSearchMiss.search.hits.length === 0 &&
        String(publicApisSearchMiss.search?.message || '').includes('Aucune ligne') &&
        Boolean(publicApisStoredBefore && publicApisStoredAfter && publicApisStoredBefore.body === publicApisStoredAfter.body && publicApisStoredBefore.updatedAt === publicApisStoredAfter.updatedAt) &&
        toolbox.tools.length === 62,
    );
    const evolutionAfterPublicApis = evolution.status(dataDir, store.getSettings());
    const publicApisEvolutionIntact = Boolean(
      evolutionAfterPublicApis.applied.some((row) => row.id === evolutionSkill?.id && row.rolledBackAt) &&
        evolutionAfterPublicApis.applied.some((row) => row.id === evolutionCommand?.id && row.rolledBackAt) &&
        skills.list(dataDir).some((row) => row.name === skillName && row.source === 'evolution' && row.status === 'archived') &&
        commands.list(dataDir).some((row) => row.name === commandName && row.source === 'evolution' && row.status === 'archived') &&
        store.getSettings().agentMaxSteps === evolutionBefore &&
        publicApisAllSkills.every((row) => !/^(sequence|reflexe|routine)-/.test(row.name)) &&
        publicApisAllSkills.every((row) => !skills.list(dataDir).some((other) => other.source === 'evolution' && other.name === row.name)) &&
        Object.keys(capabilities.CAPABILITIES).length === 62 &&
        Array.isArray(result.tabLabels) && result.tabLabels.length === 12 &&
        evals.status(dataDir).scenarios.filter((row) => row.name !== 'Scénario UI' && row.name !== stickmanScenario.SCENARIO_NAME).length === 21 &&
        evals.status(dataDir).scenarios.filter((row) => row.name === stickmanScenario.SCENARIO_NAME && row.builtin === false).length === 1 &&
        audit.verify(dataDir).ok,
    );
    const publicApisPackResult = {
      catalogShown: Boolean(publicApisCatalogUi && expectedPublicApis.manifestStatus.ok && expectedPublicApis.items.length === 7),
      items: expectedPublicApis.items.length,
      manifestOk: Boolean(expectedPublicApis.manifestStatus.ok),
      selection: publicApisSelection,
      ready: Boolean(publicApisSelectionReady),
      importClick: publicApisImportClick,
      imported: Boolean(publicApisImported && publicApisUiShown),
      skills: publicApisAllSkills.length,
      commands: publicApisAllCommands.length,
      pins: publicApisAllPins.length,
      bodiesOk: publicApisBodiesOk,
      pinsOk: publicApisPinsOk,
      audit: publicApisAuditOk,
      apiExpansionOk: publicApisApiExpansionOk,
      verifyExpansionOk: publicApisVerifyExpansionOk,
      searchOk: publicApisSearchOk,
      searchTop: (publicApisSearchHits[0]?.excerpt || '').slice(0, 160),
      searchTools: toolbox.tools.length,
      evolutionIntact: publicApisEvolutionIntact,
    };
    await waitFor(
      () => js(`(() => {
        const button = [...document.querySelectorAll('button')].find((item) => item.textContent.includes('Revue LLM optionnelle'));
        return !!button && !button.disabled;
      })()`),
      4000,
    );
    const llmReviewClick = await clickButton('Revue LLM optionnelle');
    const llmReviewShown = await waitFor(
      () => js(`document.body.innerText.includes('0 suggestion(s) LLM reçue(s)')`),
      8000,
    );
    const passportsAfter = designPassports.list(dataDir, store.getSettings(), {}).total;
    const passportSavedAudit = audit.listEvents(dataDir, 800).some(
      (row) => row.type === 'design_passport_saved',
    );
    const passportsIntact = Boolean(
      passportsUi &&
        passportsBefore === 0 &&
        passportsAfter === 0 &&
        !passportSavedAudit,
    );
    panels.review = {
      catalogReady: Boolean(catalogReady),
      enquetePack: enquetePackResult,
      selectClick: selectPackClick,
      importClick: importPackClick,
      imported: Boolean(selectionReady && packImported && importShown),
      reimportClick: reimportPackClick,
      skippedExisting: Boolean(reimportSkipped),
      enqueteImportClick,
      enqueteImported: Boolean(enqueteImported && enqueteImportShown),
      enqueteReimportClick,
      enqueteSkipped: Boolean(enqueteReimportSkipped),
      aasPack: aasPackResult,
      aasImportClick,
      aasImported: aasPackResult.imported,
      aasPinOk,
      designPack: designPackResult,
      designImportClick,
      designImported: designPackResult.imported,
      stickmanPack: stickmanPackResult,
      uiUxPack: uiUxPackResult,
      uiUxCatalogShown: Boolean(uiUxCatalogUi),
      uiUxImportClick,
      uiUxImported: uiUxPackResult.imported,
      uiUxCommandImportClick,
      uiUxCommandImported: uiUxPackResult.commandImported,
      publicApisPack: publicApisPackResult,
      publicApisCatalogShown: Boolean(publicApisCatalogUi),
      stickmanImportClick,
      stickmanImported: stickmanPackResult.imported,
      llmClick: llmReviewClick,
      llmDone: Boolean(llmReviewShown),
      passports: {
        shown: Boolean(passportsUi),
        heading: passportsUi?.heading || '',
        searchLabel: passportsUi?.searchLabel || '',
        emptyShown: Boolean(passportsUi && passportsUi.emptyShown),
        saveDisabled: Boolean(passportsUi && passportsUi.saveDisabled),
        totalBefore: passportsBefore,
        totalAfter: passportsAfter,
        savedAudit: Boolean(passportSavedAudit),
        intact: passportsIntact,
      },
    };
    check(panels.review.catalogReady, 'Catalogue des packs (synchronisés automatiquement au démarrage), Enquête, Pack AAS, Design DNA, Stickman, UI UX Pro Max ou API publiques non chargé dans l’onglet Revue.');
    check(panels.review.uiUxCatalogShown, 'Catalogue « Pack UI UX Pro Max (18) » non chargé dans l’onglet Revue.');
    check(panels.review.publicApisCatalogShown, 'Catalogue « Pack API publiques (7) » non chargé dans l’onglet Revue.');
    check(panels.review.imported, 'Import ECC au cas par cas en échec.');
    check(panels.review.skippedExisting, 'Réimport ECC non signalé comme déjà importé.');
    check(
      panels.review.enquetePack.contratsOpenClick === 'clicked' &&
        panels.review.enquetePack.packButtonReady &&
        panels.review.enquetePack.packImportClick === 'clicked' &&
        panels.review.enquetePack.packUiShown &&
        panels.review.enquetePack.imported === 4 &&
        panels.review.enquetePack.importedNames &&
        panels.review.enquetePack.pins === 4 &&
        panels.review.enquetePack.pinsOk &&
        panels.review.enquetePack.manifestOk,
      'Import complet du pack Enquête ou épinglage des 4 éléments en échec.',
    );
    check(panels.review.enqueteImported, 'Import manuel du pack Enquête en échec.');
    check(panels.review.enqueteSkipped, 'Réimport du pack Enquête non signalé comme déjà importé.');
    check(
      panels.review.aasPack.manifestOk &&
        panels.review.aasPack.catalogShown &&
        panels.review.aasImportClick === 'clicked' &&
        panels.review.aasImported &&
        panels.review.aasPack.source === 'aas' &&
        panels.review.aasPack.pinSha256 === panels.review.aasPack.expectedSha256 &&
        panels.review.aasPinOk,
      'Import d’une compétence AAS ou vérification de son épingle SHA-256 en échec.',
    );
    check(
      panels.review.aasPack.remainingSelection === 13 &&
        panels.review.aasPack.remainingReady &&
        panels.review.aasPack.remainingImportClick === 'clicked' &&
        panels.review.aasPack.remainingUiShown &&
        panels.review.aasPack.allImported &&
        panels.review.aasPack.skills === 14 &&
        panels.review.aasPack.pins === 14 &&
        panels.review.aasPack.allPinsOk &&
        panels.review.aasPack.bodiesOk,
      'Import manuel des 14 compétences AAS ou vérification des épingles SHA-256 en échec.',
    );
    check(panels.review.aasPack.evolutionIntact, 'Auto-évolution modifiée après l’import du pack AAS.');
    check(
      panels.review.designPack.manifestOk &&
        panels.review.designPack.catalogShown &&
        panels.review.designPack.items === 6 &&
        panels.review.designPack.importClick === 'clicked' &&
        panels.review.designPack.imported &&
        panels.review.designPack.source === 'design-dna' &&
        panels.review.designPack.pinSha256 === panels.review.designPack.expectedSha256 &&
        panels.review.designPack.pinOk,
      'Affichage du pack Design DNA (6), import d’une compétence ou épingle SHA-256 en échec.',
    );
    check(
      panels.review.designPack.remainingSelection === 5 &&
        panels.review.designPack.remainingReady &&
        panels.review.designPack.remainingImportClick === 'clicked' &&
        panels.review.designPack.remainingUiShown &&
        panels.review.designPack.allImported &&
        panels.review.designPack.skills === 5 &&
        panels.review.designPack.commands === 1 &&
        panels.review.designPack.pins === 6 &&
        panels.review.designPack.allPinsOk &&
        panels.review.designPack.bodiesOk &&
        panels.review.designPack.commandWorks,
      'Import manuel des 5 compétences et de /design-dna, épingles SHA-256 ou commande en échec.',
    );
    check(panels.review.designPack.evolutionIntact, 'Auto-évolution modifiée après l’import du pack Design DNA.');
    check(
      panels.review.stickmanPack.manifestOk &&
        panels.review.stickmanPack.catalogShown &&
        panels.review.stickmanPack.items === 7 &&
        panels.review.stickmanPack.importClick === 'clicked' &&
        panels.review.stickmanPack.imported &&
        panels.review.stickmanPack.source === 'stickman-video' &&
        panels.review.stickmanPack.pinSha256 === panels.review.stickmanPack.expectedSha256 &&
        panels.review.stickmanPack.pinOk,
      'Affichage du pack Stickman (7), import d’une compétence ou épingle SHA-256 en échec.',
    );
    check(
      panels.review.stickmanPack.remainingSelection === 6 &&
        panels.review.stickmanPack.remainingReady &&
        panels.review.stickmanPack.remainingImportClick === 'clicked' &&
        panels.review.stickmanPack.remainingUiShown &&
        panels.review.stickmanPack.allImported &&
        panels.review.stickmanPack.skills === 4 &&
        panels.review.stickmanPack.commands === 3 &&
        panels.review.stickmanPack.pins === 7 &&
        panels.review.stickmanPack.allPinsOk &&
        panels.review.stickmanPack.bodiesOk &&
        panels.review.stickmanPack.commandWorks,
      'Import manuel des 4 compétences et des 3 commandes Stickman, épingles SHA-256 ou commande en échec.',
    );
    check(panels.review.stickmanPack.evolutionIntact, 'Auto-évolution modifiée après l’import du pack Stickman.');
    check(
      panels.review.uiUxPack.manifestOk &&
        panels.review.uiUxPack.catalogShown &&
        panels.review.uiUxPack.items === 18 &&
        panels.review.uiUxPack.rowReady &&
        panels.review.uiUxPack.importClick === 'clicked' &&
        panels.review.uiUxPack.imported &&
        panels.review.uiUxPack.name === 'ui-ux-pro-max' &&
        panels.review.uiUxPack.source === 'ui-ux-pro-max' &&
        panels.review.uiUxPack.pinSha256 === panels.review.uiUxPack.expectedSha256 &&
        panels.review.uiUxPack.pinOk &&
        panels.review.uiUxPack.bodyOk &&
        panels.review.uiUxPack.commandRowReady &&
        panels.review.uiUxPack.commandImportClick === 'clicked' &&
        panels.review.uiUxPack.commandImported &&
        panels.review.uiUxPack.commandName === 'design-plan' &&
        panels.review.uiUxPack.commandSource === 'ui-ux-pro-max' &&
        panels.review.uiUxPack.commandPinSha256 === panels.review.uiUxPack.commandExpectedSha256 &&
        panels.review.uiUxPack.commandPinOk &&
        panels.review.uiUxPack.commandBodyOk &&
        panels.review.uiUxPack.commandWorks &&
        panels.review.uiUxPack.data.selection === 4 &&
        panels.review.uiUxPack.data.ready &&
        panels.review.uiUxPack.data.importClick === 'clicked' &&
        panels.review.uiUxPack.data.imported &&
        panels.review.uiUxPack.data.skills === 4 &&
        panels.review.uiUxPack.data.bodiesOk &&
        panels.review.uiUxPack.data.pinsOk &&
        panels.review.uiUxPack.skills === 5 &&
        panels.review.uiUxPack.commands === 1 &&
        panels.review.uiUxPack.pins === 6,
      'Import réel de ui-ux-pro-max, de /design-plan ou des quatre fiches de données, source, épingle SHA-256, contenu ou expansion en échec.',
    );
    check(
      panels.review.uiUxPack.audit &&
        panels.review.uiUxPack.skillAudit &&
        panels.review.uiUxPack.commandAudit &&
        panels.review.uiUxPack.dataAudit,
      'Audit uiux_import manquant ou incomplet après l’import des éléments UI UX Pro Max.',
    );
    check(
      panels.review.uiUxPack.search.ok &&
        panels.review.uiUxPack.search.cases.length === 4 &&
        panels.review.uiUxPack.search.cases.every((row) => row.ok) &&
        panels.review.uiUxPack.search.miss.hits === 0 &&
        panels.review.uiUxPack.search.tools === 62,
      'Recherche BM25 réelle via skill_read avec query en échec sur les fiches UI UX Pro Max importées.',
    );
    check(panels.review.uiUxPack.evolutionIntact, 'Auto-évolution modifiée après l’import du pack UI UX Pro Max.');
    check(
      panels.review.publicApisPack.manifestOk &&
        panels.review.publicApisPack.catalogShown &&
        panels.review.publicApisPack.items === 7 &&
        panels.review.publicApisPack.selection === 7 &&
        panels.review.publicApisPack.ready &&
        panels.review.publicApisPack.importClick === 'clicked' &&
        panels.review.publicApisPack.imported &&
        panels.review.publicApisPack.skills === 5 &&
        panels.review.publicApisPack.commands === 2 &&
        panels.review.publicApisPack.pins === 7 &&
        panels.review.publicApisPack.bodiesOk &&
        panels.review.publicApisPack.pinsOk,
      'Import réel du pack API publiques (5 compétences et 2 commandes), source, contenus ou épingles SHA-256 en échec.',
    );
    check(panels.review.publicApisPack.audit, 'Audit public_apis_import manquant ou incomplet après l’import du pack API publiques.');
    check(
      panels.review.publicApisPack.apiExpansionOk &&
        panels.review.publicApisPack.verifyExpansionOk,
      'Expansion de /api-publique ou /verifier-api en échec.',
    );
    check(
      panels.review.publicApisPack.searchOk && panels.review.publicApisPack.searchTools === 62,
      'Recherche BM25 réelle via skill_read avec query en échec sur les fiches API publiques importées.',
    );
    check(panels.review.publicApisPack.evolutionIntact, 'Auto-évolution modifiée après l’import du pack API publiques.');
    check(panels.review.llmDone, 'Revue LLM optionnelle de l’onglet Revue en échec.');
    check(
      panels.review.passports.shown &&
        panels.review.passports.heading === 'Passeports de modèles Design DNA (0)' &&
        panels.review.passports.searchLabel === 'Rechercher un passeport' &&
        panels.review.passports.emptyShown &&
        panels.review.passports.saveDisabled,
      'Panneau des passeports Design DNA absent ou incomplet dans Revue.',
    );
    check(
      panels.review.passports.totalBefore === 0 &&
        panels.review.passports.totalAfter === 0 &&
        !panels.review.passports.savedAudit,
      'Un passeport a été enregistré sans clic.',
    );
    store.saveSettings({
      baseUrl: panelOriginalSettings.baseUrl,
      apiKey: panelOriginalSettings.apiKey,
      agentModel: panelOriginalSettings.agentModel || '',
    });
    result.newPanels = panels;

    // 2b. Parcours complet de l'onglet Compétences et options.
    const caps = {
      agentsMd: {},
      skill: {},
      command: {},
      snapshot: {},
      hook: {},
      connection: {},
    };
    fs.writeFileSync(
      path.join(allowedRoot, 'AGENTS.md'),
      'Utiliser des onglets.\nClé sk-secret1234567890abcdef\n',
    );
    await openTab('Compétences et options');
    await waitFor(
      () => js(`document.body.innerText.includes('Instructions du dossier (AGENTS.md)')`),
      5000,
    );

    // Instructions AGENTS.md : confiance puis retrait.
    const agentsLoaded = await waitFor(
      () => js(`document.body.innerText.includes('Fichier présent') && document.body.innerText.includes('Confiance : non accordée')`),
      5000,
    );
    const trustClick = await clickInSection('Instructions du dossier (AGENTS.md)', 'Faire confiance à ce dossier');
    const trustedUi = await waitFor(() => js(`document.body.innerText.includes('Confiance : accordée')`), 5000);
    const trustedStored = instructions.status(dataDir, store.getSettings()).trusted === true;
    const untrustClick = await clickInSection('Instructions du dossier (AGENTS.md)', 'Retirer la confiance');
    const untrustedUi = await waitFor(() => js(`document.body.innerText.includes('Confiance : non accordée')`), 5000);
    const untrustedStored = instructions.status(dataDir, store.getSettings()).trusted === false;
    caps.agentsMd = {
      loaded: Boolean(agentsLoaded),
      trustClick,
      trusted: Boolean(trustedUi && trustedStored),
      untrustClick,
      untrusted: Boolean(untrustedUi && untrustedStored),
    };
    check(caps.agentsMd.loaded && caps.agentsMd.trustClick === 'clicked' && caps.agentsMd.trusted, 'Confiance AGENTS.md non accordée depuis l’onglet.');
    check(caps.agentsMd.untrustClick === 'clicked' && caps.agentsMd.untrusted, 'Retrait de confiance AGENTS.md en échec.');

    // Compétence : création, version, restauration, archivage.
    await setAria('Titre de la compétence', 'Vérifier un devis');
    await setAria('Nom de la compétence', 'verifier-devis');
    await setAria('Description de la compétence', 'Contrôle les montants avant validation.');
    await setAria('Corps de la compétence', '1. Relire les lignes.\n2. Comparer au total.');
    await sleep(80);
    const skillCreateClick = await clickInSection('Compétences', 'Créer', true);
    const skillCreated = await waitFor(() => skills.list(dataDir).some((row) => row.name === 'verifier-devis'), 5000);
    const seededSkill = skills.list(dataDir).find((row) => row.name === 'verifier-devis');
    if (seededSkill) skills.update(dataDir, seededSkill.id, { body: 'Version 2 avec TVA.' });
    const refreshClick = await clickInSection('Compétences', 'Actualiser', true);
    const skillShown = await waitFor(
      () => js(`document.body.innerText.includes('Vérifier un devis') && document.body.innerText.includes('v2 ·')`),
      5000,
    );
    const readSkillClick = await clickRowButton('Vérifier un devis', 'Lire', true);
    const skillDetailShown = await waitFor(
      () => js(`document.body.innerText.includes('Version actuelle : v2') && document.body.innerText.includes('Version 2 avec TVA.') && document.body.innerText.includes('Restaurer v1')`),
      5000,
    );
    const restoreSkillClick = await clickRowButton('Vérifier un devis', 'Restaurer v1', true);
    const versionDialog = await waitFor(
      () => js(`(() => { const d = document.querySelector('[role="dialog"]'); return !!d && d.innerText.includes('Restaurer cette version ?'); })()`),
      3000,
    );
    const confirmVersionClick = await clickButton('Restaurer la version', true);
    const skillRestored = await waitFor(() => {
      const current = skills.list(dataDir).find((row) => row.name === 'verifier-devis');
      return Boolean(current && current.version === 3 && skills.get(dataDir, current.id).body.includes('Relire les lignes'));
    }, 5000);
    const skillUiRestored = await waitFor(
      () => js(`document.body.innerText.includes('Version actuelle : v3') && document.body.innerText.includes('Relire les lignes.')`),
      5000,
    );
    const archiveSkillClick = await clickRowButton('Vérifier un devis', 'Archiver', true);
    const skillArchived = await waitFor(
      () => skills.list(dataDir).find((row) => row.name === 'verifier-devis')?.status === 'archived',
      4000,
    );
    await waitFor(
      () => js(`(() => {
        const item = [...document.querySelectorAll('li')].find((row) => row.textContent.includes('Vérifier un devis'));
        const button = item && [...item.querySelectorAll('button')].find((el) => el.textContent.trim() === 'Restaurer');
        return !!button && !button.disabled;
      })()`),
      4000,
    );
    const restoreSkillStatusClick = await clickRowButton('Vérifier un devis', 'Restaurer', true);
    const skillActive = await waitFor(
      () => skills.list(dataDir).find((row) => row.name === 'verifier-devis')?.status === 'active',
      4000,
    );
    caps.skill = {
      createClick: skillCreateClick,
      created: Boolean(skillCreated),
      refreshClick,
      shown: Boolean(skillShown),
      readClick: readSkillClick,
      detailShown: Boolean(skillDetailShown),
      restoreClick: restoreSkillClick,
      dialog: Boolean(versionDialog),
      confirmClick: confirmVersionClick,
      restored: Boolean(skillRestored && skillUiRestored),
      archiveClick: archiveSkillClick,
      archived: Boolean(skillArchived),
      restoreStatusClick: restoreSkillStatusClick,
      active: Boolean(skillActive),
    };
    check(Boolean(skillCreated) && skillCreateClick === 'clicked', 'Création de compétence en échec.');
    check(Boolean(skillShown) && readSkillClick === 'clicked' && Boolean(skillDetailShown), 'Lecture de compétence en échec.');
    check(
      restoreSkillClick === 'clicked' && Boolean(versionDialog) && confirmVersionClick === 'clicked' && Boolean(skillRestored && skillUiRestored),
      'Restauration de version de compétence en échec.',
    );
    check(archiveSkillClick === 'clicked' && Boolean(skillArchived), 'Archivage de compétence en échec.');
    check(restoreSkillStatusClick === 'clicked' && Boolean(skillActive), 'Restauration de statut de compétence en échec.');

    // Commande : création, version, restauration, archivage, suppression.
    await setAria('Nom de la commande', 'resume');
    await setAria('Description de la commande', 'Résume un texte.');
    await setAria('Modèle de commande', 'Résume $ARGUMENTS en trois points.');
    await sleep(80);
    const commandCreateClick = await clickInSection('Commandes utilisateur', 'Créer', true);
    const commandCreated = await waitFor(() => commands.list(dataDir).some((row) => row.name === 'resume'), 5000);
    const seededCommand = commands.list(dataDir).find((row) => row.name === 'resume');
    if (seededCommand) commands.update(dataDir, seededCommand.id, { template: 'Résume $ARGUMENTS en deux points.' });
    await clickInSection('Compétences', 'Actualiser', true);
    const commandShown = await waitFor(
      () => js(`document.body.innerText.includes('/resume') && document.body.innerText.includes('v2 ·')`),
      5000,
    );
    const readCommandClick = await clickRowButton('/resume', 'Voir', true);
    const commandDetailShown = await waitFor(
      () => js(`document.body.innerText.includes('Version actuelle : v2') && document.body.innerText.includes('Résume $ARGUMENTS en deux points.') && document.body.innerText.includes('Restaurer v1')`),
      5000,
    );
    const restoreCommandClick = await clickRowButton('/resume', 'Restaurer v1', true);
    const commandDialog = await waitFor(
      () => js(`(() => { const d = document.querySelector('[role="dialog"]'); return !!d && d.innerText.includes('Restaurer cette version ?'); })()`),
      3000,
    );
    const confirmCommandClick = await clickButton('Restaurer la version', true);
    const commandRestored = await waitFor(() => {
      const current = commands.list(dataDir).find((row) => row.name === 'resume');
      return Boolean(current && current.version === 3 && commands.get(dataDir, current.id).template.includes('trois points'));
    }, 5000);
    const commandUiRestored = await waitFor(
      () => js(`document.body.innerText.includes('Version actuelle : v3') && document.body.innerText.includes('Résume $ARGUMENTS en trois points.')`),
      5000,
    );
    const archiveCommandClick = await clickRowButton('/resume', 'Archiver', true);
    const commandArchived = await waitFor(
      () => commands.list(dataDir).find((row) => row.name === 'resume')?.status === 'archived',
      4000,
    );
    await waitFor(
      () => js(`(() => {
        const item = [...document.querySelectorAll('li')].find((row) => row.textContent.includes('/resume'));
        const button = item && [...item.querySelectorAll('button')].find((el) => el.textContent.trim() === 'Restaurer');
        return !!button && !button.disabled;
      })()`),
      4000,
    );
    const restoreCommandStatusClick = await clickRowButton('/resume', 'Restaurer', true);
    const commandActive = await waitFor(
      () => commands.list(dataDir).find((row) => row.name === 'resume')?.status === 'active',
      4000,
    );
    await waitFor(
      () => js(`(() => {
        const button = [...document.querySelectorAll('button')].find((el) => el.getAttribute('aria-label') === 'Supprimer la commande resume');
        return !!button && !button.disabled;
      })()`),
      4000,
    );
    const deleteCommandClick = await clickByAria('Supprimer la commande resume');
    const commandDeleted = await waitFor(() => !commands.list(dataDir).some((row) => row.name === 'resume'), 4000);
    caps.command = {
      createClick: commandCreateClick,
      created: Boolean(commandCreated),
      shown: Boolean(commandShown),
      readClick: readCommandClick,
      detailShown: Boolean(commandDetailShown),
      restoreClick: restoreCommandClick,
      dialog: Boolean(commandDialog),
      confirmClick: confirmCommandClick,
      restored: Boolean(commandRestored && commandUiRestored),
      archiveClick: archiveCommandClick,
      archived: Boolean(commandArchived),
      restoreStatusClick: restoreCommandStatusClick,
      active: Boolean(commandActive),
      deleteClick: deleteCommandClick,
      deleted: Boolean(commandDeleted),
    };
    check(Boolean(commandCreated) && commandCreateClick === 'clicked', 'Création de commande en échec.');
    check(
      readCommandClick === 'clicked' && Boolean(commandDetailShown) && restoreCommandClick === 'clicked' && Boolean(commandDialog) && confirmCommandClick === 'clicked' && Boolean(commandRestored && commandUiRestored),
      'Restauration de version de commande en échec.',
    );
    check(archiveCommandClick === 'clicked' && Boolean(commandArchived) && restoreCommandStatusClick === 'clicked' && Boolean(commandActive), 'Archivage ou restauration de commande en échec.');
    check(deleteCommandClick === 'clicked' && Boolean(commandDeleted), 'Suppression de commande en échec.');

    // Connexion nommée : création puis activation/désactivation.
    await setAria('Nom de la connexion', 'Tâche rapide');
    await setAria('Modèle de la connexion', 'modele-connexion');
    await sleep(80);
    const connectionCreateClick = await clickInSection('Connexions nommées', 'Créer la connexion');
    const connectionCreated = await waitFor(() => connections.list(dataDir).some((row) => row.name === 'Tâche rapide'), 5000);
    const connectionShown = await waitFor(
      () => js(`document.body.innerText.includes('Tâche rapide') && document.body.innerText.includes('modele-connexion')`),
      4000,
    );
    const connOffClick = await clickRowButton('Tâche rapide', 'Désactiver', true);
    const connOff = await waitFor(
      () => connections.list(dataDir).find((row) => row.name === 'Tâche rapide')?.enabled === false,
      4000,
    );
    await waitFor(
      () => js(`(() => {
        const item = [...document.querySelectorAll('li')].find((row) => row.textContent.includes('Tâche rapide'));
        const button = item && [...item.querySelectorAll('button')].find((el) => el.textContent.trim() === 'Activer');
        return !!button && !button.disabled;
      })()`),
      4000,
    );
    const connOnClick = await clickRowButton('Tâche rapide', 'Activer', true);
    const connOn = await waitFor(
      () => connections.list(dataDir).find((row) => row.name === 'Tâche rapide')?.enabled === true,
      4000,
    );
    caps.connection = {
      createClick: connectionCreateClick,
      created: Boolean(connectionCreated),
      shown: Boolean(connectionShown),
      disableClick: connOffClick,
      disabled: Boolean(connOff),
      enableClick: connOnClick,
      enabled: Boolean(connOn),
    };
    check(Boolean(connectionCreated) && connectionCreateClick === 'clicked' && Boolean(connectionShown), 'Création de connexion nommée en échec.');
    check(connOffClick === 'clicked' && Boolean(connOff) && connOnClick === 'clicked' && Boolean(connOn), 'Activation de connexion nommée en échec.');

    // Hook utilisateur : création active, délai maximal modifiable.
    const hookCmd = process.env.ComSpec || path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'cmd.exe');
    await setAria('Nom du hook', 'Journal UI');
    await setAria('Événement du hook', 'turn_after');
    await setAria('Chemin absolu du hook', hookCmd);
    await setAria('Arguments du hook', '/c exit 0');
    const optInChecked = await js(`(() => {
      const label = [...document.querySelectorAll('label')].find((item) => item.textContent.includes('Activer ce hook dès sa création'));
      const box = label?.querySelector('input[type="checkbox"]');
      if (!box) return false;
      if (!box.checked) box.click();
      return box.checked;
    })()`);
    await sleep(80);
    const hookCreateClick = await clickInSection('Hooks utilisateur', 'Ajouter le hook');
    const hookCreated = await waitFor(() => hooks.list(dataDir).some((row) => row.name === 'Journal UI'), 5000);
    const createdHook = hooks.list(dataDir).find((row) => row.name === 'Journal UI');
    const hookShown = await waitFor(
      () => js(`document.body.innerText.includes('Journal UI') && document.body.innerText.includes('turn_after')`),
      4000,
    );
    await setAria('Délai du hook Journal UI en millisecondes', '2500');
    await sleep(80);
    const hookDelayClick = await clickRowButton('Journal UI', 'Enregistrer', true);
    const hookDelaySaved = await waitFor(
      () => hooks.list(dataDir).find((row) => row.name === 'Journal UI')?.timeoutMs === 2500,
      4000,
    );
    const hookDelayUi = await waitFor(
      () => js(`(() => { const el = [...document.querySelectorAll('input')].find((item) => item.getAttribute('aria-label') === 'Délai du hook Journal UI en millisecondes'); return el?.value === '2500'; })()`),
      3000,
    );
    caps.hook = {
      id: createdHook?.id || '',
      event: createdHook?.event || '',
      optIn: Boolean(optInChecked),
      createClick: hookCreateClick,
      created: Boolean(hookCreated && createdHook?.enabled === true && createdHook?.event === 'turn_after'),
      shown: Boolean(hookShown),
      delayClick: hookDelayClick,
      delaySaved: Boolean(hookDelaySaved && hookDelayUi),
    };
    check(Boolean(optInChecked) && Boolean(hookCreated) && createdHook?.enabled === true && createdHook?.event === 'turn_after', 'Création de hook opt-in en échec.');
    check(hookDelayClick === 'clicked' && Boolean(hookDelaySaved && hookDelayUi), 'Modification du délai de hook en échec.');

    // Snapshot : aperçu puis restauration après modification.
    const snapFile = path.join(allowedRoot, 'snap-ui.txt');
    fs.writeFileSync(snapFile, 'avant snapshot');
    const captured = snapshots.capture(dataDir, 'run-snap-ui', allowedRoot, 'Préparation UI');
    await clickInSection('Compétences', 'Actualiser', true);
    const snapshotShown = await waitFor(
      () => js(`document.body.innerText.includes('Préparation UI') && document.body.innerText.includes('Aperçu')`),
      5000,
    );
    const snapshotPreviewClick = await clickRowButton('Préparation UI', 'Aperçu', true);
    const snapshotPreviewShown = await waitFor(() => js(`document.body.innerText.includes('snap-ui.txt')`), 4000);
    fs.writeFileSync(snapFile, 'après snapshot');
    fs.writeFileSync(path.join(allowedRoot, 'snap-extra.txt'), 'créé après');
    const snapshotRestoreClick = await clickRowButton('Préparation UI', 'Restaurer', true);
    const snapshotDialog = await waitFor(
      () => js(`(() => { const d = document.querySelector('[role="dialog"]'); return !!d && d.innerText.includes('Restaurer ce snapshot ?'); })()`),
      3000,
    );
    const snapshotConfirmClick = await clickButton('Restaurer le snapshot', true);
    const snapshotRestored = await waitFor(
      () => fs.readFileSync(snapFile, 'utf8') === 'avant snapshot' && !fs.existsSync(path.join(allowedRoot, 'snap-extra.txt')),
      6000,
    );
    caps.snapshot = {
      captured: Boolean(captured.ok),
      shown: Boolean(snapshotShown),
      previewClick: snapshotPreviewClick,
      previewShown: Boolean(snapshotPreviewShown),
      restoreClick: snapshotRestoreClick,
      dialog: Boolean(snapshotDialog),
      confirmClick: snapshotConfirmClick,
      restored: Boolean(snapshotRestored),
    };
    check(Boolean(captured.ok) && Boolean(snapshotShown) && snapshotPreviewClick === 'clicked' && Boolean(snapshotPreviewShown), 'Aperçu de snapshot en échec.');
    check(snapshotRestoreClick === 'clicked' && Boolean(snapshotDialog) && snapshotConfirmClick === 'clicked' && Boolean(snapshotRestored), 'Restauration de snapshot en échec.');
    result.capabilities = caps;

    // 3. Boîte de confirmation : accord, refus et file d'attente.
    const approvalSettings = store.getSettings();
    const callWrite = (args) =>
      toolbox
        .execute('fs_write_text', args, { runId: `ui-${args.path}`, settings: approvalSettings })
        .then(
          (value) => ({ ok: true, value }),
          (err) => ({ ok: false, error: err?.message || String(err) }),
        );
    const pendingA = callWrite({ path: 'confirme-a.txt', content: 'contenu A' });
    const pendingB = callWrite({ path: 'refuse-b.txt', content: 'contenu B' });
    const dialogShown = await waitFor(() =>
      js(`(() => {
        const dialog = document.querySelector('[role="dialog"]');
        return !!dialog && dialog.innerText.includes('Confirmation demandée') && dialog.innerText.includes('fs_write_text');
      })()`),
    );
    await waitFor(() =>
      js(`document.querySelector('[role="dialog"]')?.innerText.includes('2 en attente') || false`),
      2000,
    );
    const firstDialog = await js(`(() => {
      const dialog = document.querySelector('[role="dialog"]');
      return {
        text: dialog?.innerText || '',
        buttons: [...(dialog?.querySelectorAll('button') || [])].map((button) => button.textContent.trim()),
      };
    })()`);
    const approveClick = await clickButton('Autoriser une fois', true);
    const approvedResult = await Promise.race([
      pendingA,
      sleep(8000).then(() => ({ ok: false, error: 'timeout-approve' })),
    ]);
    const secondDialog = await waitFor(() =>
      js(`(() => {
        const dialog = document.querySelector('[role="dialog"]');
        return !!dialog && dialog.innerText.includes('refuse-b.txt');
      })()`),
      5000,
    );
    const refuseClick = await clickButton('Refuser', true);
    const refusedResult = await Promise.race([
      pendingB,
      sleep(8000).then(() => ({ ok: false, error: 'timeout-refuse' })),
    ]);
    const dialogClosed = await waitFor(() => js(`!document.querySelector('[role="dialog"]')`), 4000);
    const fileA = path.join(allowedRoot, 'confirme-a.txt');
    const fileB = path.join(allowedRoot, 'refuse-b.txt');
    const auditRows = audit.listEvents(dataDir, 30);
    result.approval = {
      dialogShown: Boolean(dialogShown),
      queueVisible: firstDialog.text.includes('2 en attente'),
      buttonsPresent:
        firstDialog.buttons.includes('Refuser') && firstDialog.buttons.includes('Autoriser une fois'),
      argsVisible: firstDialog.text.includes('confirme-a.txt'),
      approveClick,
      approved: Boolean(approvedResult.ok),
      secondDialog: Boolean(secondDialog),
      refuseClick,
      refused: refusedResult.ok === false,
      message: refusedResult.error || '',
      dialogClosed: Boolean(dialogClosed),
      approvedFileWritten:
        fs.existsSync(fileA) && fs.readFileSync(fileA, 'utf8') === 'contenu A',
      refusedFileBlocked: !fs.existsSync(fileB),
      auditGranted: auditRows.some(
        (row) => row.type === 'approval_granted' && row.tool === 'fs_write_text',
      ),
      auditDenied: auditRows.some(
        (row) => row.type === 'approval_denied' && row.tool === 'fs_write_text',
      ),
    };
    check(result.approval.dialogShown, 'La boîte de confirmation ne s’affiche pas.');
    check(
      result.approval.queueVisible && result.approval.buttonsPresent && result.approval.argsVisible,
      'La boîte de confirmation affiche mal la file, les boutons ou les arguments.',
    );
    check(
      approveClick === 'clicked' && result.approval.approved && result.approval.approvedFileWritten,
      'L’autorisation dans la boîte de confirmation n’écrit pas le fichier.',
    );
    check(
      Boolean(secondDialog) &&
        refuseClick === 'clicked' &&
        result.approval.refused &&
        result.approval.refusedFileBlocked,
      'Le refus dans la boîte de confirmation ne bloque pas l’écriture.',
    );
    check(
      result.approval.message === 'Action refusée : Refusée par vous.',
      `Message de refus inattendu : ${result.approval.message}`,
    );
    check(Boolean(dialogClosed), 'La boîte de confirmation reste ouverte après la réponse.');
    check(
      result.approval.auditGranted && result.approval.auditDenied,
      'Audit des confirmations incomplet.',
    );

    // 4. Enregistrement des réglages agent.
    await js(`window.location.hash = '#/parametres'; true`);
    const settingsReady = await waitFor(() =>
      js(
        `!!document.getElementById('agent-root') && document.body.innerText.includes('Agent, sécurité et autonomie')`,
      ),
    );
    if (!settingsReady) throw new Error("La section des réglages agent n'est pas prête.");
    const initialUi = await js(`(() => ({
      root: document.getElementById('agent-root')?.value ?? null,
      steps: document.getElementById('agent-steps')?.value ?? null,
    }))()`);
    const initialOk = initialUi.root === allowedRoot && initialUi.steps === '8';
    check(initialOk, 'Les réglages agent initiaux ne sont pas affichés correctement.');

    const addProviderClick = await clickButton('Ajouter un fournisseur');
    await waitFor(() => js(`[...document.querySelectorAll('input')].some((el) => el.placeholder === 'Nom')`), 3000);
    const filled = await js(`(() => {
      const setValue = (el, value) => {
        if (!el) return false;
        const proto = el.tagName === 'TEXTAREA' ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
        Object.getOwnPropertyDescriptor(proto, 'value').set.call(el, value);
        el.dispatchEvent(new Event('input', { bubbles: true }));
        return true;
      };
      const setById = (id, value) => setValue(document.getElementById(id), value);
      const setByPlaceholder = (prefix, value) => {
        const el = [...document.querySelectorAll('input')].find((item) =>
          (item.placeholder || '').startsWith(prefix),
        );
        return setValue(el, value);
      };
      const toggleByLabel = (text, want) => {
        const label = [...document.querySelectorAll('label')].find((item) => item.textContent.includes(text));
        const box = label?.querySelector('input[type="checkbox"]');
        if (!box) return false;
        if (box.checked !== want) box.click();
        return box.checked === want;
      };
      return [
        setById('agent-domains', 'example.com, docs.python.org'),
        setById('agent-steps', '9'),
        setById('agent-context', '7500'),
        setById('agent-model', 'gpt-modele-test'),
        setById('auto-day', '7'),
        setById('evo-day', '4'),
        setById('budget-week', '2.5'),
        setById('budget-month', '10'),
        setById('price-in', '1.2'),
        setById('price-out', '3.4'),
        setByPlaceholder('Nom', 'Secours test'),
        setByPlaceholder('Modèle API', 'modele-x'),
        setByPlaceholder('https://', 'https://api.exemple.test/v1'),
        setByPlaceholder('Clé API', 'sk-test-123'),
        toggleByLabel('Recherche web et lecture de pages', true),
        toggleByLabel('Navigateur intégré caché', false),
        toggleByLabel('Shell (PowerShell)', true),
        toggleByLabel('Notifications Windows', false),
        toggleByLabel('Activer le mode autonome', true),
        toggleByLabel('Autoriser les outils dangereux en autonome', true),
        toggleByLabel('Auto-évolution autonome', true),
        toggleByLabel('Contexte piloté par l’outil', true),
        toggleByLabel('Suggestions de question suivante', true),
      ].every(Boolean);
    })()`);
    check(filled, 'Les champs des réglages agent sont incomplets.');
    await sleep(150);

    const saveClick = await clickButton('Enregistrer les réglages agent');
    const saved = await waitFor(() => store.getSettings().agentMaxSteps === 9, 6000);
    await sleep(500);
    const savedSettings = saved ? store.getSettings() : null;
    const afterSaveUi = await js(`(() => {
      const value = (id) => document.getElementById(id)?.value ?? null;
      return {
        steps: value('agent-steps'),
        context: value('agent-context'),
        domains: value('agent-domains'),
        model: value('agent-model'),
        autoDay: value('auto-day'),
        evoDay: value('evo-day'),
        week: value('budget-week'),
        month: value('budget-month'),
        priceIn: value('price-in'),
        priceOut: value('price-out'),
        providerKeySaved: [...document.querySelectorAll('input[type="password"]')].some((el) =>
          (el.placeholder || '').includes('Clé enregistrée'),
        ),
        mainKeySaved: document.body.innerText.includes('Clé principale enregistrée.'),
        toastShown: document.body.innerText.includes('Réglages agent enregistrés.'),
      };
    })()`);

    const provider = savedSettings?.providers?.[0];
    const fieldsSaved = Boolean(
      savedSettings &&
        savedSettings.allowedRoot === allowedRoot &&
        savedSettings.webEnabled === true &&
        savedSettings.browserEnabled === false &&
        savedSettings.browserAllowedDomains === 'example.com,docs.python.org' &&
        savedSettings.shellEnabled === true &&
        savedSettings.agentModel === 'gpt-modele-test' &&
        savedSettings.agentMaxSteps === 9 &&
        savedSettings.contextBudgetTokens === 7500 &&
        savedSettings.weeklyBudgetUsd === 2.5 &&
        savedSettings.monthlyBudgetUsd === 10 &&
        savedSettings.priceInputPerM === 1.2 &&
        savedSettings.priceOutputPerM === 3.4 &&
        savedSettings.evolutionEnabled === true &&
        savedSettings.evolutionMaxCyclesPerDay === 4 &&
        savedSettings.contextControlEnabled === true &&
        savedSettings.suggestionsEnabled === true &&
        savedSettings.notifyDesktop === false &&
        savedSettings.autonomyMode === true &&
        savedSettings.autonomyAllowDangerous === true &&
        savedSettings.autonomyMaxCyclesPerDay === 7,
    );
    const providerSaved = Boolean(
      provider &&
        provider.name === 'Secours test' &&
        provider.baseUrl === 'https://api.exemple.test/v1' &&
        provider.model === 'modele-x' &&
        provider.enabled === true &&
        provider.apiKey === 'sk-test-123',
    );
    const unrelatedKept = Boolean(
      savedSettings &&
        savedSettings.baseUrl === 'http://127.0.0.1:9/v1' &&
        savedSettings.apiKey === 'cle-seed' &&
        savedSettings.autoJudge === false &&
        savedSettings.maxParallel === 2 &&
        savedSettings.expertMode === false &&
        savedSettings.brainLimitMb === 123 &&
        savedSettings.obsidianVault === brainDir,
    );
    const uiUpdated = Boolean(
      afterSaveUi.steps === '9' &&
        afterSaveUi.context === '7500' &&
        afterSaveUi.domains === 'example.com,docs.python.org' &&
        afterSaveUi.model === 'gpt-modele-test' &&
        afterSaveUi.autoDay === '7' &&
        afterSaveUi.evoDay === '4' &&
        afterSaveUi.week === '2.5' &&
        afterSaveUi.month === '10' &&
        afterSaveUi.priceIn === '1.2' &&
        afterSaveUi.priceOut === '3.4' &&
        afterSaveUi.providerKeySaved &&
        afterSaveUi.mainKeySaved &&
        afterSaveUi.toastShown,
    );

    await store.flush();
    await store.init({ dir: dataDir, encrypt, decrypt });
    const reloaded = store.getSettings();
    const persisted = Boolean(
      reloaded.agentMaxSteps === 9 &&
        reloaded.autonomyMode === true &&
        reloaded.autonomyAllowDangerous === true &&
        reloaded.contextControlEnabled === true &&
        reloaded.suggestionsEnabled === true &&
        reloaded.browserAllowedDomains === 'example.com,docs.python.org' &&
        reloaded.weeklyBudgetUsd === 2.5 &&
        reloaded.providers?.[0]?.apiKey === 'sk-test-123' &&
        reloaded.apiKey === 'cle-seed' &&
        reloaded.baseUrl === 'http://127.0.0.1:9/v1',
    );
    result.settings = {
      initialDisplayed: initialOk,
      addProviderClick,
      fieldsFilled: Boolean(filled),
      saveClick,
      fieldsSaved,
      providerSaved,
      unrelatedKept,
      uiUpdated,
      toastShown: afterSaveUi.toastShown,
      persistedAfterReload: persisted,
    };
    check(saveClick === 'clicked' && Boolean(saved), 'Le bouton d’enregistrement des réglages agent ne répond pas.');
    check(fieldsSaved, 'Les valeurs des réglages agent ne sont pas enregistrées.');
    check(providerSaved, 'Le fournisseur de secours n’est pas enregistré avec sa clé.');
    check(unrelatedKept, 'L’enregistrement des réglages agent a modifié d’autres réglages.');
    check(uiUpdated, 'L’interface n’est pas mise à jour après l’enregistrement.');
    check(persisted, 'Les réglages agent ne persistent pas après rechargement.');

    // 4b. Parcours agent : contexte piloté, suggestions, connexion nommée et hook après tour.
    const originalUrl = store.getSettings().baseUrl;
    const originalKey = store.getSettings().apiKey;
    store.saveSettings({ baseUrl: mock.baseUrl, apiKey: 'cle-mock' });
    await js(`window.location.hash = '#/agent'; true`);
    await waitFor(() => js(`document.querySelectorAll('[role="tab"]').length === 12`), 8000);
    await openTab('Tâche et autonomie');
    const connectionReady = await waitFor(() => js(`!!document.getElementById('agent-connection')`), 5000);
    const connectionSelected = await js(`(() => {
      const el = document.getElementById('agent-connection');
      if (!el) return false;
      const option = [...el.options].find((row) => row.textContent.includes('Tâche rapide'));
      if (!option) return false;
      Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value').set.call(el, option.value);
      el.dispatchEvent(new Event('change', { bubbles: true }));
      return true;
    })()`);
    const promptSet = await js(`(() => {
      const el = document.getElementById('agent-prompt');
      if (!el) return false;
      Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set.call(el, 'Travail long avec contexte');
      el.dispatchEvent(new Event('input', { bubbles: true }));
      return true;
    })()`);
    await sleep(100);
    const agentLaunchClick = await clickButton('Lancer l’agent');
    const agentDone = await waitFor(
      () => js(`document.body.innerText.includes('Résultat de l’agent') && document.body.innerText.includes('Réponse finale avec contexte épinglé')`),
      20000,
    );
    const suggestionsUi = await waitFor(
      () => js(`document.body.innerText.includes('Question suivante ?') && document.body.innerText.includes('Quels risques ?') && document.body.innerText.includes('Comment vérifier ?')`),
      5000,
    );
    const suggestionCostUi = await waitFor(() => js(`document.body.innerText.includes('coût séparé')`), 3000);
    const connectionMetaUi = await waitFor(() => js(`document.body.innerText.includes('connexion Tâche rapide')`), 3000);
    const contextEventUi = await waitFor(() => js(`document.body.innerText.includes('Contexte modifié : pin')`), 3000);
    const runRows = agent.listRuns(40);
    const runRow = runRows.find((row) => row.prompt === 'Travail long avec contexte');
    const runTrace = runRow ? traces.get(dataDir, runRow.runId) : null;
    const contextTrace = Boolean(
      runTrace && runTrace.events.some((event) => event.type === 'context_edit' && event.action === 'pin'),
    );
    const auditRowsAfter = audit.listEvents(dataDir, 300);
    const hookRan = auditRowsAfter.some(
      (row) => row.type === 'hook_result' && row.event === 'turn_after' && row.hookId === caps.hook?.id && row.ok === true,
    );
    const contextAudit = auditRowsAfter.some((row) => row.type === 'context_edit');
    const mockMain = mock.requests.filter((row) => row.kind === 'main');
    const mockSuggestion = mock.requests.filter((row) => row.kind === 'suggestion');
    const connectionModelUsed = mockMain.some((row) => row.model === 'modele-connexion');
    const suggestionIsolated =
      mockSuggestion.length === 1 &&
      mockSuggestion[0].messages.length === 2 &&
      !JSON.stringify(mockSuggestion[0].messages).includes('fs_list');
    result.agentFlow = {
      connectionReady: Boolean(connectionReady && connectionSelected),
      promptSet: Boolean(promptSet),
      launchClick: agentLaunchClick,
      done: Boolean(agentDone),
      connectionMeta: Boolean(connectionMetaUi),
      contextEventUi: Boolean(contextEventUi),
      contextTrace,
      contextAudit,
      hookRan,
      connectionModelUsed,
      suggestionsUi: Boolean(suggestionsUi),
      suggestionCostUi: Boolean(suggestionCostUi),
      suggestionIsolated,
      auditChain: audit.verify(dataDir).ok,
    };
    check(Boolean(connectionReady && connectionSelected) && Boolean(promptSet) && agentLaunchClick === 'clicked' && Boolean(agentDone), 'Exécution agent avec connexion nommée en échec.');
    check(Boolean(connectionMetaUi) && connectionModelUsed, 'La connexion nommée n’est pas appliquée par l’agent.');
    check(Boolean(contextEventUi) && contextTrace && contextAudit, 'Contexte piloté non appliqué ou non journalisé.');
    check(Boolean(suggestionsUi) && Boolean(suggestionCostUi) && suggestionIsolated, 'Suggestions de question suivante en échec.');
    check(hookRan, 'Hook turn_after non exécuté ou non journalisé.');
    check(audit.verify(dataDir).ok, 'Chaîne d’audit modifiée après le parcours.');
    store.saveSettings({ baseUrl: originalUrl, apiKey: originalKey });

    // 4c. Nettoyage des hooks et connexions créés depuis l'interface.
    await js(`window.location.hash = '#/parametres'; true`);
    await sleep(120);
    await js(`window.location.hash = '#/agent'; true`);
    await waitFor(() => js(`document.querySelectorAll('[role="tab"]').length === 12`), 8000);
    await openTab('Compétences et options');
    await waitFor(() => js(`document.body.innerText.includes('Journal UI') && document.body.innerText.includes('Tâche rapide')`), 5000);
    const hookRemoveClick = await clickByAria('Supprimer le hook Journal UI');
    const hookRemoved = await waitFor(() => hooks.list(dataDir).length === 0, 4000);
    await waitFor(
      () => js(`(() => {
        const button = [...document.querySelectorAll('button')].find((el) => el.getAttribute('aria-label') === 'Supprimer la connexion Tâche rapide');
        return !!button && !button.disabled;
      })()`),
      5000,
    );
    const connectionRemoveClick = await clickByAria('Supprimer la connexion Tâche rapide');
    const connectionRemoved = await waitFor(() => connections.list(dataDir).length === 0, 4000);
    caps.cleanup = {
      hookRemoveClick,
      hookRemoved: Boolean(hookRemoved),
      connectionRemoveClick,
      connectionRemoved: Boolean(connectionRemoved),
    };
    check(hookRemoveClick === 'clicked' && Boolean(hookRemoved), 'Suppression de hook en échec.');
    check(connectionRemoveClick === 'clicked' && Boolean(connectionRemoved), 'Suppression de connexion nommée en échec.');

    // 4d. Playwright MCP : modèle UI, liste blanche, chemins, audit, compteurs et auto-évolution.
    const evolutionMcpShape = (settings) => {
      const state = evolution.status(dataDir, settings);
      return JSON.stringify({
        enabled: state.enabled,
        cyclesToday: state.cyclesToday,
        maxPerDay: state.maxPerDay,
        applied: (state.applied || []).map((row) => `${row.id}:${row.rolledBackAt || ''}`),
        proposals: (state.proposals || []).map((row) => row.id),
      });
    };
    const originalMcpServers = store.getSettings().mcpServers || '[]';
    const evolutionMcpBefore = evolutionMcpShape(store.getSettings());
    await js(`window.location.hash = '#/parametres'; true`);
    const mcpPanelReady = await waitFor(
      () => js(`!!document.getElementById('mcp-servers') && document.body.innerText.includes('Playwright MCP (externe, stdio)') && [...document.querySelectorAll('select')].some((el) => el.getAttribute('aria-label') === 'Profil Playwright MCP')`),
      6000,
    );
    const mcpProfileSet = await setAria('Profil Playwright MCP', 'test-local');
    const mcpInsertClick = await clickButton('Insérer le modèle Playwright MCP');
    const mcpInserted = await waitFor(
      () => js(`(() => {
        const el = document.getElementById('mcp-servers');
        if (!el) return false;
        try {
          const rows = JSON.parse(el.value);
          return rows.some((row) => row.name === 'playwright' && row.command === 'electron/playwright-mcp-launcher.cjs' && Array.isArray(row.allowedTools) && row.allowedTools.includes('browser_click') && row.args.includes('--no-webmcp'));
        } catch { return false; }
      })()`),
      4000,
    );
    const mcpInsertedValue = await js(`document.getElementById('mcp-servers')?.value || ''`);
    const mcpTemplateSafe = mcpInsertedValue.includes('browser_run_code_unsafe') === false && mcpInsertedValue.includes('browser_evaluate') === false && mcpInsertedValue.includes('browser_mouse_') === false;
    const mcpSaveClick = await clickButton('Enregistrer les serveurs MCP');
    const mcpSaved = await waitFor(() => {
      try {
        const rows = JSON.parse(store.getSettings().mcpServers || '[]');
        return rows.some((row) => row.name === 'playwright');
      } catch {
        return false;
      }
    }, 6000);
    const mcpSavedUi = await waitFor(() => js(`document.body.innerText.includes('Serveurs MCP enregistrés.')`), 4000);
    const evolutionMcpAfterAdd = evolutionMcpShape(store.getSettings());

    let localToolbox = null;
    let mcpBackend = {};
    try {
      const fakePlaywrightPath = path.join(__dirname, '..', 'scripts', 'fake-mcp-server.cjs');
      const readOnlyTools = [
        ...mcpPolicy.PLAYWRIGHT_OBSERVE_TOOLS,
        ...mcpPolicy.PLAYWRIGHT_TESTING_TOOLS,
        'browser_get_config',
      ];
      const fakePlaywright = {
        name: 'playwright',
        command: fakePlaywrightPath,
        args: [
          '--isolated', '--headless', '--no-webmcp', '--caps=testing,config', '--allowed-origins',
          'http://127.0.0.1:*;http://localhost:*',
        ],
        enabled: true,
        allowedTools: readOnlyTools,
      };
      const fakeSettings = {
        ...store.getSettings(),
        allowedRoot,
        mcpServers: JSON.stringify([fakePlaywright]),
      };
      localToolbox = createToolbox({
        dataDir,
        settings: fakeSettings,
        getSettings: () => fakeSettings,
        approval: createApproval({ autoApprove: () => true }),
        env: { ...process.env, FAKE_MCP_MODE: 'playwright' },
        baseDir: allowedRoot,
      });
      const listed = await localToolbox.execute('mcp_list_tools', { server: 'playwright' }, { runId: 'pw-list', settings: fakeSettings });
      const listedNames = listed.tools.map((row) => row.name);
      const listAllowed = listedNames.includes('browser_snapshot')
        && listedNames.includes('browser_take_screenshot')
        && listedNames.includes('browser_verify_text_visible')
        && !listedNames.includes('browser_click')
        && !listedNames.includes('browser_run_code_unsafe')
        && !listedNames.includes('browser_evaluate')
        && !listedNames.includes('browser_storage_state')
        && !listedNames.includes('browser_mouse_click_xy')
        && !listedNames.includes('browser_webmcp_list');
      const snapshot = await localToolbox.execute(
        'mcp_call_tool',
        { server: 'playwright', tool: 'browser_snapshot', arguments: {} },
        { runId: 'pw-ui', settings: fakeSettings },
      );
      const shot = await localToolbox.execute(
        'mcp_call_tool',
        { server: 'playwright', tool: 'browser_take_screenshot', arguments: {} },
        { runId: 'pw-ui', settings: fakeSettings },
      );
      const image = Array.isArray(shot.images) ? shot.images[0] : null;
      const mediaOk = Boolean(
        image &&
          /^Captures\/playwright-.+\.png$/.test(image.relativePath) &&
          /^[a-f0-9]{64}$/.test(image.sha256) &&
          fs.existsSync(image.path) &&
          shot.text.includes(image.path) &&
          !shot.text.includes('iVBOR'),
      );
      const navigateBlocked = await localToolbox.execute(
        'mcp_call_tool',
        { server: 'playwright', tool: 'browser_navigate', arguments: { url: 'https://exemple.test/' } },
        { runId: 'pw-ui', settings: fakeSettings },
      ).then(() => false, () => true);
      const evaluateBlocked = await localToolbox.execute(
        'mcp_call_tool',
        { server: 'playwright', tool: 'browser_evaluate', arguments: { function: '() => 1' } },
        { runId: 'pw-ui', settings: fakeSettings },
      ).then(() => false, (err) => /bloqué/i.test(String(err?.message || '')));
      const outsideBlocked = await localToolbox.execute(
        'mcp_call_tool',
        { server: 'playwright', tool: 'browser_take_screenshot', arguments: { filename: '../evade.png' } },
        { runId: 'pw-ui', settings: fakeSettings },
      ).then(() => false, (err) => /dossier autorisé/i.test(String(err?.message || '')));
      const events = audit.listEvents(dataDir, 900);
      const approvalLogged = events.some((row) => row.type === 'approval_granted' && row.tool === 'mcp_call_tool');
      const callLogged = events.some((row) => row.type === 'tool_call' && row.tool === 'mcp_call_tool');
      const resultLogged = events.some((row) => row.type === 'tool_result' && row.tool === 'mcp_call_tool');
      const packCatalog = playwrightMcpPack.list();
      const packOk = packCatalog.items.length === 4
        && packCatalog.manifestStatus.ok
        && packCatalog.items.every((row) => row.valid);
      mcpBackend = {
        listAllowed,
        listedCount: listedNames.length,
        snapshotOk: Boolean(snapshot && snapshot.ok && snapshot.tool === 'browser_snapshot'),
        mediaOk,
        navigateBlocked,
        evaluateBlocked,
        outsideBlocked,
        approvalLogged,
        callLogged,
        resultLogged,
        auditOk: audit.verify(dataDir).ok,
        tools: localToolbox.tools.length,
        capabilities: Object.keys(capabilities.CAPABILITIES).length,
        tabs: Array.isArray(result.tabLabels) ? result.tabLabels.length : 0,
        scenarios: evals.status(dataDir).scenarios.filter((row) => row.name !== 'Scénario UI' && row.name !== stickmanScenario.SCENARIO_NAME).length,
        packOk,
      };
    } finally {
      try {
        localToolbox?.close();
      } catch {
        /* boîte à outils déjà fermée */
      }
    }
    store.saveSettings({ mcpServers: originalMcpServers });
    await store.flush();
    const evolutionMcpAfterRemove = evolutionMcpShape(store.getSettings());
    const evolutionMcpIntact = evolutionMcpBefore === evolutionMcpAfterAdd && evolutionMcpBefore === evolutionMcpAfterRemove;
    result.playwrightMcp = {
      panelReady: Boolean(mcpPanelReady),
      profileSet: Boolean(mcpProfileSet),
      insertClick: mcpInsertClick,
      inserted: Boolean(mcpInserted && mcpTemplateSafe),
      saveClick: mcpSaveClick,
      saved: Boolean(mcpSaved && mcpSavedUi),
      ...mcpBackend,
      evolutionIntact: evolutionMcpIntact,
    };
    check(result.playwrightMcp.panelReady && result.playwrightMcp.profileSet && mcpInsertClick === 'clicked' && result.playwrightMcp.inserted, 'Modèle Playwright MCP absent ou dangereux dans Paramètres → Serveurs MCP externes.');
    check(mcpSaveClick === 'clicked' && result.playwrightMcp.saved, 'Enregistrement du modèle Playwright MCP en échec.');
    check(mcpBackend.listAllowed && mcpBackend.snapshotOk, 'Liste blanche ou appel Playwright en échec.');
    check(mcpBackend.mediaOk, 'Capture Playwright non enregistrée dans Captures avec le préfixe playwright.');
    check(mcpBackend.navigateBlocked && mcpBackend.evaluateBlocked && mcpBackend.outsideBlocked, 'Blocage des origines, de browser_evaluate ou des chemins Playwright en échec.');
    check(mcpBackend.approvalLogged && mcpBackend.callLogged && mcpBackend.resultLogged && mcpBackend.auditOk, 'Confirmation ou audit Playwright incomplet.');
    check(mcpBackend.tools === 62 && mcpBackend.capabilities === 62 && mcpBackend.tabs === 12 && mcpBackend.scenarios === 21, 'Compteurs 62 outils, 12 onglets ou 21 scénarios modifiés par Playwright MCP.');
    check(mcpBackend.packOk, 'Pack Playwright MCP absent ou manifeste non vérifié.');
    check(evolutionMcpIntact, 'Auto-évolution modifiée après ajout ou retrait de Playwright MCP.');

    check(consoleErrors.length === 0, `Erreurs console : ${JSON.stringify(consoleErrors)}`);

    // 5. Aucun artefact de travail n'est écrit en clair.
    const sealed = { checked: 0, clear: [] };
    const checkSealedText = (rel) => {
      const file = path.join(dataDir, rel);
      if (!fs.existsSync(file)) return;
      const lines = fs.readFileSync(file, 'utf8').split(/\r?\n/).filter(Boolean);
      sealed.checked += 1;
      if (!lines.length || !lines.every((line) => artifacts.isSealedText(line))) sealed.clear.push(rel);
    };
    const checkSealedBuffer = (rel) => {
      const file = path.join(dataDir, rel);
      if (!fs.existsSync(file)) return;
      sealed.checked += 1;
      if (!artifacts.isSealedBuffer(fs.readFileSync(file))) sealed.clear.push(rel);
    };
    for (const rel of [
      'proposals.json',
      'schedules.json',
      'project-memory.json',
      'metrics.jsonl',
      'budget.json',
      'evolution.json',
      'autonomy.json',
      'notifications.json',
      'vault-audit.jsonl',
      'audit/audit.jsonl',
      'audit/chain.jsonl',
      'nexus-01.log',
      'doc-index.json',
      'skills.json',
      'commands.json',
      'skills-usage.json',
      'commands-usage.json',
      'snapshots.json',
      'hooks.json',
      'connections.json',
      'trusted-projects.json',
    ]) {
      checkSealedText(rel);
    }
    checkSealedBuffer('doc-index.sqlite');
    for (const [folder, kind] of [
      ['agent-runs', 'text'],
      ['skills', 'text'],
      ['commands', 'text'],
      ['traces', 'text'],
      ['browser-shots', 'buffer'],
      ['context-archives', 'text'],
      ['snapshots', 'text'],
    ]) {
      const root = path.join(dataDir, folder);
      if (!fs.existsSync(root)) continue;
      for (const name of fs.readdirSync(root)) {
        if (kind === 'text') checkSealedText(`${folder}/${name}`);
        else checkSealedBuffer(`${folder}/${name}`);
      }
    }
    const txRoot = path.join(dataDir, 'transactions');
    if (fs.existsSync(txRoot)) {
      for (const tx of fs.readdirSync(txRoot)) {
        checkSealedText(`transactions/${tx}/journal.json`);
        const snaps = path.join(txRoot, tx, 'snapshots');
        if (!fs.existsSync(snaps)) continue;
        for (const name of fs.readdirSync(snaps)) {
          checkSealedBuffer(`transactions/${tx}/snapshots/${name}`);
        }
      }
    }
    result.artifacts = { mode: artifacts.mode(), checked: sealed.checked, clear: sealed.clear };
    check(artifacts.mode() === 'sealed', 'Chiffrement des artefacts inactif.');
    check(sealed.checked > 0, 'Aucun artefact vérifié.');
    check(sealed.clear.length === 0, `Artefacts écrits en clair : ${sealed.clear.join(', ')}.`);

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
