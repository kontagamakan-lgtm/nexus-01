/**
 * Test d'interface Electron : onglets Agent, boîte de confirmation et réglages agent.
 * Le script utilise un dossier temporaire, lance le noyau réel et le preload réel.
 * Il parcourt les huit onglets, répond à deux confirmations (accord puis refus),
 * enregistre les réglages agent puis vérifie la persistance sur disque.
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
    approval: {},
    settings: {},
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
      evolutionEnabled: false,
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
        if (system.includes('questions courtes')) {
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
        const button = [...document.querySelectorAll('button')].find((item) =>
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
          `document.querySelectorAll('[role="tab"]').length === 9 && (document.body.innerText.includes('Noyau prêt') || document.body.innerText.includes('PRÊT'))`,
        ),
      15000,
    );
    if (!ready) {
      const snapshot = await js(
        `({ tabs: document.querySelectorAll('[role="tab"]').length, text: document.body.innerText.slice(0, 200) })`,
      ).catch(() => null);
      throw new Error(`La page Agent n'est pas prête. ${JSON.stringify(snapshot)}`);
    }

    // 1. Les neuf onglets Agent et leur contenu.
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
        ],
      },
      {
        key: 'proposals',
        label: 'Propositions',
        markers: [
          'Propositions à approuver',
          'Auto-évolution limitée',
          'Note de test UI',
          'Aucune proposition d’auto-évolution.',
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
        toggleByLabel('Auto-évolution limitée', true),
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
    await waitFor(() => js(`document.querySelectorAll('[role="tab"]').length === 9`), 8000);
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
    await waitFor(() => js(`document.querySelectorAll('[role="tab"]').length === 9`), 8000);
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
