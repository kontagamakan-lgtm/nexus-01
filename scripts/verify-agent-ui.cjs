/**
 * Test d'interface Electron : onglets Agent, boîte de confirmation et réglages agent.
 * Le script utilise un dossier temporaire, lance le noyau réel et le preload réel.
 * Il parcourt les huit onglets, répond à deux confirmations (accord puis refus),
 * enregistre les réglages agent puis vérifie la persistance sur disque.
 * Aucun appel externe n'est effectué.
 */
const fs = require('node:fs');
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
    ]) {
      checkSealedText(rel);
    }
    checkSealedBuffer('doc-index.sqlite');
    for (const [folder, kind] of [
      ['agent-runs', 'text'],
      ['traces', 'text'],
      ['browser-shots', 'buffer'],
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
