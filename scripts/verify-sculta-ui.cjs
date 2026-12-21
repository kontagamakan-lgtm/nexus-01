/**
 * Vérification Electron du panneau « CAO 3D avec Sculta » et des outils agent.
 * Une fausse CLI Node simule Sculta : version, eval, lint, spec et exports.
 * Aucun binaire Rust, Blender ou accès réseau n'est requis.
 *
 * Captures visuelles facultatives : définir NEXUS_SCULTA_SHOTS vers un dossier.
 */
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { app, BrowserWindow, clipboard } = require('electron');

const baseDir = fs.mkdtempSync(path.join(os.tmpdir(), 'nexus-sculta-ui-'));
const userDataDir = path.join(baseDir, 'user-data');
const dataDir = path.join(baseDir, 'data');
const documentsDir = path.join(baseDir, 'documents');
const rootDir = path.join(baseDir, 'travail');
const brainDir = path.join(baseDir, 'brain');
for (const dir of [userDataDir, dataDir, documentsDir, rootDir, brainDir]) {
  fs.mkdirSync(dir, { recursive: true });
}
app.setPath('userData', userDataDir);
try {
  app.setPath('documents', documentsDir);
} catch {
  /* chemin système non modifiable */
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

const shotsDir = process.env.NEXUS_SCULTA_SHOTS
  ? path.resolve(process.env.NEXUS_SCULTA_SHOTS)
  : '';
if (shotsDir) fs.mkdirSync(shotsDir, { recursive: true });

const store = require('../electron/store.cjs');
const ipc = require('../electron/ipc.cjs');
const artifacts = require('../electron/artifacts.cjs');
const { createApproval } = require('../electron/approval.cjs');
const { createNotifier } = require('../electron/notifications.cjs');
const { createSculta } = require('../electron/sculta.cjs');
const { createToolbox } = require('../electron/tools.cjs');
const { createRealCrypto } = require('./e2e-crypto.cjs');

const fakeCli = path.join(__dirname, 'fake-sculta.cjs');
const fakePrintCli = path.join(__dirname, 'fake-sculta-print.cjs');
const fakeMcpServer = path.join(__dirname, 'fake-mcp-server.cjs');
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
let win = null;

function cleanup() {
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
  process.stdout.write(`SCULTA_UI ${JSON.stringify(result)}\n`, () => app.exit(code));
}

app.whenReady().then(async () => {
  const result = {
    ok: false,
    checks: {},
    calls: {},
    shots: [],
    errors: [],
  };
  const checks = result.checks;
  const check = (condition, message) => {
    if (!condition) result.errors.push(message);
    return Boolean(condition);
  };
  try {
    const fakeDir = path.join(baseDir, 'fake');
    fs.mkdirSync(fakeDir, { recursive: true });
    const callLog = path.join(fakeDir, 'calls.jsonl');
    const printLog = path.join(fakeDir, 'print-calls.jsonl');

    const { encrypt, decrypt } = createRealCrypto('sculta-ui');
    await store.init({ dir: dataDir, encrypt, decrypt });
    const artifactsState = await artifacts.init({ dir: dataDir, encrypt, decrypt });
    if (!artifactsState.ok) throw new Error('Chiffrement des artefacts indisponible.');
    store.saveSettings({
      baseUrl: 'https://api.openai.com/v1',
      apiKey: 'cle-de-test',
      autoJudge: false,
      maxParallel: 1,
      expertMode: false,
      obsidianEnabled: false,
      obsidianVault: brainDir,
      obsidianPrompted: true,
      onboardingDone: true,
      allowedRoot: rootDir,
      webEnabled: false,
      browserEnabled: false,
      shellEnabled: false,
      evolutionEnabled: false,
      autonomyMode: false,
      notifyDesktop: false,
      magnitudeAutoStart: false,
      scultaEnabled: false,
      scultaPrintEnabled: false,
      scultaUnit: 'mm',
      scultaPrinter: '',
      scultaMaterial: '',
      mcpServers: '[]',
    });

    const sculta = createSculta({
      dataDir,
      env: {
        ...process.env,
        NEXUS_SCULTA_BIN: fakeCli,
        NEXUS_SCULTA_PRINT_BIN: fakePrintCli,
        FAKE_SCULTA_LOG: callLog,
        FAKE_SCULTA_PRINT_LOG: printLog,
        // Le script .cjs doit être exécuté par Node, même si process.execPath est Electron.
        ELECTRON_RUN_AS_NODE: '1',
      },
    });

    const approvalRequests = [];
    const approval = createApproval({
      autoApprove: (request) => {
        approvalRequests.push(request.tool);
        return true;
      },
    });
    const notifier = createNotifier({ onEvent: () => {} });
    const toolbox = createToolbox({
      dataDir,
      getSettings: store.getSettings,
      approval,
      BrowserWindow,
      baseDir: documentsDir,
      sculta,
    });

    const comparisonCalls = [];
    const fakeRequests = {
      chat: async ({ model, messages }) => {
        const system = String(messages?.find((row) => row.role === 'system')?.content || '');
        comparisonCalls.push({ model, system });
        const content = model === 'beta'
          ? '```sculta\npiece = box(1, 1, 1)\nFAIL_STRICT\n```'
          : '```sculta\npiece = box(1, 1, 1)\n```';
        return { content, latency_ms: 5, tokens: 12 };
      },
    };

    ipc.register({
      app,
      openLog: async () => true,
      exportData: async () => ({ file: '' }),
      importData: async () => ({ canceled: true }),
      services: {
        dataDir,
        approval,
        notifier,
        sculta,
        toolbox,
        requests: fakeRequests,
        reloadStore: async () => {
          await store.init({ dir: dataDir, encrypt, decrypt });
          await artifacts.init({ dir: dataDir, encrypt, decrypt });
        },
        pauseBackground: async () => {},
        resumeBackground: () => {},
      },
    });

    win = new BrowserWindow({
      show: false,
      width: 1366,
      height: 1000,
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
          if (first.level === 'error' || first.level === 3) consoleErrors.push(String(first.message || ''));
        } else {
          const [, level, message] = args;
          if (Number(level) >= 3) consoleErrors.push(String(message || ''));
        }
      } catch {
        /* message de console illisible */
      }
    });
    await win.loadFile(path.join(__dirname, '..', 'dist', 'index.html'), { hash: '/parametres' });
    const js = (code) => win.webContents.executeJavaScript(code);

    async function waitFor(fn, timeoutMs = 15000, intervalMs = 100) {
      const deadline = Date.now() + timeoutMs;
      while (Date.now() < deadline) {
        try {
          if (await fn()) return true;
        } catch {
          /* interface en cours de chargement */
        }
        await sleep(intervalMs);
      }
      return false;
    }
    async function waitCheck(label, fn, timeoutMs = 15000) {
      const ok = await waitFor(fn, timeoutMs);
      if (!ok) throw new Error(`Délai dépassé : ${label}`);
      return true;
    }
    const panelText = () =>
      js(`(() => {
        const heading = [...document.querySelectorAll('h2')].find((el) => el.textContent.includes('CAO 3D avec Sculta'));
        return heading?.closest('section')?.innerText || '';
      })()`);
    const badgeText = () =>
      js(`(() => {
        const heading = [...document.querySelectorAll('h2')].find((el) => el.textContent.includes('CAO 3D avec Sculta'));
        const section = heading?.closest('section');
        const badge = [...(section?.querySelectorAll('[role="status"]') || [])]
          .find((el) => el.textContent.includes('CLI Sculta'));
        return badge?.textContent.replace(/\\s+/g, ' ').trim() || '';
      })()`);
    const clickPanelButton = async (label) => {
      let status = '';
      const clicked = await waitFor(async () => {
        status = await js(`(() => {
          const heading = [...document.querySelectorAll('h2')].find((el) => el.textContent.includes('CAO 3D avec Sculta'));
          const section = heading?.closest('section');
          if (!section) return 'missing-panel';
          const clean = (item) => item.textContent.replace(/\\s+/g, ' ').trim();
          const target = [...section.querySelectorAll('button')].find((item) => clean(item) === ${JSON.stringify(label)});
          if (!target) return 'missing-button';
          if (target.disabled) return 'disabled-button';
          target.click();
          return 'clicked';
        })()`);
        return status === 'clicked';
      });
      if (!clicked) throw new Error(`Bouton panneau « ${label} » : ${status}`);
    };
    const setCheckbox = async (selector, checked) => {
      const status = await js(`(() => {
        const el = document.querySelector(${JSON.stringify(selector)});
        if (!el) return 'missing';
        if (el.checked !== ${checked ? 'true' : 'false'}) el.click();
        return el.checked === ${checked ? 'true' : 'false'} ? 'ok' : 'unchanged';
      })()`);
      if (status !== 'ok') throw new Error(`Case introuvable ou inchangée : ${selector}`);
    };
    const setSelect = async (selector, value) => {
      const status = await js(`(() => {
        const el = document.querySelector(${JSON.stringify(selector)});
        if (!el) return 'missing';
        const setter = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value').set;
        setter.call(el, ${JSON.stringify(value)});
        el.dispatchEvent(new Event('change', { bubbles: true }));
        return el.value === ${JSON.stringify(value)} ? 'ok' : 'unchanged';
      })()`);
      if (status !== 'ok') throw new Error(`Liste introuvable ou inchangée : ${selector}`);
    };
    const setInput = async (selector, value) => {
      const status = await js(`(() => {
        const el = document.querySelector(${JSON.stringify(selector)});
        if (!el) return 'missing';
        const proto = el.tagName === 'TEXTAREA' ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
        const setter = Object.getOwnPropertyDescriptor(proto, 'value').set;
        setter.call(el, ${JSON.stringify(value)});
        el.dispatchEvent(new Event('input', { bubbles: true }));
        el.dispatchEvent(new Event('change', { bubbles: true }));
        return el.value === ${JSON.stringify(value)} ? 'ok' : 'unchanged';
      })()`);
      if (status !== 'ok') throw new Error(`Champ introuvable ou inchangé : ${selector}`);
    };
    const clickButtonWithText = async (text, timeoutMs = 10000) => {
      const clicked = await waitFor(async () =>
        js(`(() => {
          const target = [...document.querySelectorAll('button')].find((item) => item.textContent.replace(/\\s+/g, ' ').trim().includes(${JSON.stringify(text)}));
          if (!target || target.disabled) return false;
          target.click();
          return true;
        })()`), timeoutMs);
      if (!clicked) throw new Error(`Bouton introuvable ou désactivé : ${text}`);
    };
    const capture = async (name) => {
      if (!shotsDir) return;
      await js(`new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve(true))))`);
      win.webContents.invalidate();
      await sleep(280);
      const image = await win.webContents.capturePage();
      const file = path.join(shotsDir, name);
      fs.writeFileSync(file, image.toPNG());
      result.shots.push(file);
    };
    const readCalls = () => {
      if (!fs.existsSync(callLog)) return [];
      return fs.readFileSync(callLog, 'utf8').split(/\r?\n/).filter(Boolean).map((line) => JSON.parse(line));
    };

    await waitCheck('panneau Sculta chargé', async () => {
      const text = await panelText();
      return text.includes('CAO 3D avec Sculta') && text.includes('CLI externe');
    });
    await waitCheck('statut Sculta chargé', async () => {
      const text = await panelText();
      return text.includes('CLI') && text.includes('0.4.6') && text.includes('désactivés');
    });
    checks.badgeReady = (await badgeText()) === 'CLI Sculta prête (0.4.6)';
    check(checks.badgeReady, `Badge Sculta inattendu : ${await badgeText()}`);
    const initialText = await panelText();
    check(initialText.includes('GPL-3.0-or-later'), 'La mention de licence GPL est absente.');
    checks.printReady = initialText.includes('sculta-print prête (0.4.6)');
    check(checks.printReady, `Statut sculta-print inattendu : ${initialText.slice(0, 300)}`);
    await capture('01-sculta-panel.png');

    await waitCheck('panneau MCP chargé', async () => {
      const text = await js(`document.body.innerText`);
      return text.includes('Serveurs MCP externes') && Boolean(await js(`Boolean(document.querySelector('#mcp-servers'))`));
    });
    const mcpPanelClicked = await js(`(() => {
      const heading = [...document.querySelectorAll('h2')].find((el) => el.textContent.includes('Serveurs MCP externes'));
      const section = heading?.closest('section');
      const button = [...(section?.querySelectorAll('button') || [])].find((item) => item.textContent.includes('Enregistrer les serveurs MCP'));
      if (!button || button.disabled) return false;
      button.click();
      return true;
    })()`);
    await waitCheck('notification MCP enregistrée', () =>
      js(`document.body.innerText.includes('Serveurs MCP enregistrés.')`),
    );
    checks.mcpPanel = Boolean(mcpPanelClicked) && store.getSettings().mcpServers === '[]';
    check(checks.mcpPanel, 'Le panneau MCP n’a pas enregistré sa configuration.');

    check(initialText.includes('désactivé (option)'), 'Le module sculta-print doit être désactivé par défaut.');
    checks.printDefaultOff = initialText.includes('module d’impression 3D sculta-print (optionnel)');
    await setCheckbox('#sculta-enabled', true);
    await setCheckbox('#sculta-print-enabled', true);
    await setSelect('#sculta-unit', 'cm');
    await setInput('#sculta-printer', 'bambu_a1');
    await setInput('#sculta-material', 'pla');
    await clickPanelButton('Enregistrer les réglages Sculta');
    await waitCheck('réglages Sculta enregistrés', () => {
      const saved = store.getSettings();
      return saved.scultaEnabled === true && saved.scultaPrintEnabled === true && saved.scultaUnit === 'cm'
        && saved.scultaPrinter === 'bambu_a1' && saved.scultaMaterial === 'pla';
    });
    await waitCheck('notification Sculta enregistrée', () =>
      js(`document.body.innerText.includes('Réglages Sculta enregistrés.')`),
    );
    checks.settingsSaved = store.getSettings().scultaEnabled === true
      && store.getSettings().scultaPrintEnabled === true
      && store.getSettings().scultaUnit === 'cm'
      && store.getSettings().scultaPrinter === 'bambu_a1'
      && store.getSettings().scultaMaterial === 'pla';
    check(checks.settingsSaved, 'Les réglages Sculta ne sont pas enregistrés.');
    checks.checkboxKept = await js(`document.querySelector('#sculta-enabled')?.checked === true`);
    check(checks.checkboxKept, 'La case Sculta n’est pas restée cochée après enregistrement.');
    await waitCheck('outils Sculta prêts dans le panneau', async () => {
      const text = await panelText();
      return text.includes('cm') && text.includes('prêts');
    });
    await waitCheck('bouton profils impression actif', () => js(`(() => {
      const button = document.querySelector('#sculta-load-profiles');
      return Boolean(button) && !button.disabled;
    })()`));
    await js(`document.querySelector('#sculta-load-profiles').click()`);
    const profilesLoaded = await waitFor(async () => {
      const raw = await panelText();
      const text = raw.toLowerCase();
      return raw.includes('Bambu Lab X1 Carbon') && raw.includes('16 bobine(s)')
        && raw.includes('PETG') && text.includes('1 insert(s) thermique(s)');
    }, 8000);
    if (!profilesLoaded) {
      throw new Error(`Profils impression non chargés : ${JSON.stringify((await panelText()).slice(-700))}`);
    }
    checks.printProfilesLoaded = true;
    await js(`(() => {
      const button = document.querySelector('[aria-label="Choisir l’imprimante Bambu Lab X1 Carbon"]');
      if (!button) return false;
      button.click();
      return true;
    })()`);
    await waitCheck('choix imprimante X1 Carbon', () => js(`document.querySelector('#sculta-printer')?.value === 'bambu_x1c'`));
    await js(`(() => {
      const button = document.querySelector('[aria-label="Choisir l’imprimante Bambu Lab A1"]');
      if (!button) return false;
      button.click();
      return true;
    })()`);
    await waitCheck('retour imprimante A1', () => js(`document.querySelector('#sculta-printer')?.value === 'bambu_a1'`));
    checks.printUiProfiles = true;

    await clickPanelButton('Tester le moteur');
    await waitCheck('test moteur Sculta', () =>
      js(`document.body.innerText.includes('Moteur Sculta opérationnel (version 0.4.6')`),
    );
    checks.engineTested = true;
    const evalCall = readCalls().find((args) => args[0] === 'eval' && args.includes('--json'));
    checks.cliLaunched = Boolean(evalCall && evalCall.includes('--strict') && evalCall.includes('--unit') && evalCall.includes('cm'));
    check(checks.cliLaunched, 'La CLI Sculta factice n’a pas reçu la commande eval attendue.');
    await capture('02-sculta-test.png');

    await clickPanelButton('Copier le diagnostic');
    await waitCheck('diagnostic Sculta copié', () =>
      js(`document.body.innerText.includes('Diagnostic Sculta copié dans le presse-papiers.')`),
    );
    const copied = String((await clipboard.readText()) || '');
    checks.diagnosticCopied = copied.includes('Diagnostic NEXUS-01 · Sculta (CAO 3D)')
      && copied.includes('CLI installée : oui')
      && copied.includes('Version : 0.4.6')
      && copied.includes('Outils agent : activés')
      && copied.includes('Unité par défaut : cm');
    check(checks.diagnosticCopied, `Diagnostic Sculta copié incomplet : ${copied.slice(0, 160)}`);

    const settings = store.getSettings();
    const evalResult = await toolbox.execute(
      'sculta_eval',
      { code: 'part = box(2, 3, 4)' },
      { runId: 'ui-run', settings },
    );
    checks.toolEval = evalResult.ok === true && evalResult.parts?.part?.watertight === true;
    check(checks.toolEval, 'L’outil sculta_eval n’a pas renvoyé les invariants attendus.');

    const specResult = await toolbox.execute('sculta_inspect', { topic: 'deform' }, { runId: 'ui-run', settings });
    checks.toolSpec = String(specResult.text || '').includes('deform');
    check(checks.toolSpec, 'L’outil sculta_inspect n’a pas lu la spécification Sculta.');
    const lintResult = await toolbox.execute('sculta_inspect', { code: 'part = box(1, 1, 1)' }, { runId: 'ui-run', settings });
    checks.toolLint = lintResult.ok === true && lintResult.clean === true && lintResult.result?.clean === true;
    check(checks.toolLint, 'L’outil sculta_inspect n’a pas lancé le lint.');
    await expectReject(
      () => toolbox.execute('sculta_eval', { code: 'part = FAIL_STRICT' }, { runId: 'ui-run', settings }),
      /Maillage ouvert/,
      'Le contrôle strict Sculta n’a pas refusé le maillage ouvert.',
    );
    checks.strictRejected = true;

    await toolbox.execute('sculta_tx', { action: 'checkpoint', tag: 'v1' }, { runId: 'ui-run', settings });
    await toolbox.execute('sculta_eval', { code: 'part = box(3, 3, 3)' }, { runId: 'ui-run', settings });
    const rollback = await toolbox.execute('sculta_tx', { action: 'rollback', tag: 'v1' }, { runId: 'ui-run', settings });
    checks.toolTx = rollback.code === 'part = box(2, 3, 4)';
    check(checks.toolTx, 'Le point de reprise Sculta ne restaure pas le bon script.');

    const exported = await toolbox.execute(
      'sculta_export',
      { code: 'piece = box(10, 20, 5)', format: 'glb', path: 'exports/piece.glb' },
      { runId: 'ui-run', settings },
    );
    const exportedFile = path.join(rootDir, 'exports', 'piece.glb');
    checks.exportWritten = exported.ok === true
      && exported.path === 'exports/piece.glb'
      && exported.bytes > 0
      && /^[a-f0-9]{64}$/.test(exported.sha256 || '')
      && fs.existsSync(exportedFile);
    check(checks.exportWritten, 'L’export Sculta n’a pas écrit le fichier attendu.');
    checks.exportApproved = approvalRequests.includes('sculta_export');
    check(checks.exportApproved, 'L’export Sculta n’a pas demandé de confirmation.');
    const exportCall = readCalls().filter((args) => args[0] === 'eval').at(-1) || [];
    checks.exportCommand = exportCall.includes('--scene')
      && exportCall.includes('--out')
      && exportCall.includes(exportedFile);
    check(checks.exportCommand, 'La commande sculta export n’a pas reçu le chemin réel.');
    await expectReject(
      () => toolbox.execute(
        'sculta_export',
        { code: 'piece = box(1, 1, 1)', format: 'glb', path: '../dehors.glb' },
        { runId: 'ui-run', settings },
      ),
      /dossier autorisé/,
      'L’export Sculta hors dossier autorisé n’a pas été refusé.',
    );
    checks.exportOutsideRejected = true;
    check(Boolean(exported.library?.path), 'L’export Sculta n’a pas alimenté la bibliothèque CAO.');
    checks.exportLibrary = Boolean(exported.library?.path);

    // Bibliothèque Obsidian : enregistrement direct d’un modèle avec aperçu.
    store.saveSettings({ obsidianEnabled: true, obsidianVault: brainDir });
    const pngPreview = `data:image/png;base64,${Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]).toString('base64')}`;
    const svgPreview = `data:image/svg+xml;base64,${Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><rect width="4" height="4"/></svg>').toString('base64')}`;
    const rememberPayload = {
      code: 'boite = box(12, 8, 4)',
      title: 'Boite test',
      format: 'sculta',
      previewDataUrl: pngPreview,
      blueprintDataUrl: svgPreview,
    };
    const remembered = await js(`window.nexus.sculta.studioRemember(${JSON.stringify(rememberPayload)})`);
    const modelsDir = path.join(brainDir, '03_Modeles');
    const modelFiles = fs.existsSync(modelsDir) ? fs.readdirSync(modelsDir) : [];
    const brainIndex = fs.existsSync(path.join(brainDir, '00_CORTEX_INDEX.md'))
      ? fs.readFileSync(path.join(brainDir, '00_CORTEX_INDEX.md'), 'utf8')
      : '';
    checks.obsidianLibrary = remembered?.ok === true
      && remembered?.data?.brain?.written === true
      && modelFiles.some((file) => file.endsWith('.sculta'))
      && modelFiles.some((file) => file.endsWith('.md'))
      && modelFiles.some((file) => file.endsWith('.png'))
      && modelFiles.some((file) => file.endsWith('.svg'))
      && brainIndex.includes('## Modèles');
    check(checks.obsidianLibrary, `Bibliothèque Obsidian incomplète : ${JSON.stringify(remembered)} / ${modelFiles.join(',')}`);

    // Atelier 3D dans la page Agent.
    await js(`location.hash = '#/agent'`);
    await waitCheck('onglet Atelier 3D', async () => {
      const labels = await js(`[...document.querySelectorAll('[role="tab"]')].map((el) => el.textContent.trim())`);
      return Array.isArray(labels) && labels.some((label) => label.includes('Atelier 3D'));
    }, 20000);
    const openedStudio = await js(`(() => {
      const tab = [...document.querySelectorAll('[role="tab"]')].find((el) => el.textContent.includes('Atelier 3D'));
      if (!tab) return false;
      tab.click();
      return true;
    })()`);
    if (!openedStudio) throw new Error('Onglet Atelier 3D introuvable.');
    await waitCheck('atelier chargé', async () => {
      const text = await js(`document.body.innerText`);
      return text.includes('Atelier 3D Sculta') && Boolean(await js(`Boolean(document.querySelector('#sculta-studio-code'))`));
    });
    await setInput('#sculta-studio-code', 'atelier = box(12, 8, 4)');
    await clickButtonWithText('Exécuter et prévisualiser');
    await waitCheck('aperçu Atelier 3D', () => js(`(() => {
      const img = document.querySelector('#sculta-preview');
      const plan = document.querySelector('#sculta-blueprint');
      return Boolean(img && String(img.getAttribute('src') || '').startsWith('data:image/png;base64,'))
        && Boolean(plan && String(plan.getAttribute('src') || '').startsWith('data:image/svg+xml;base64,'))
        && document.body.innerText.includes('Étanche : oui');
    })()`));
    checks.studioPreview = true;
    if (webglSmoke) {
      const captureFrame = async () => {
        await js(`(() => { if (document.activeElement instanceof HTMLElement) document.activeElement.blur(); return true; })()`);
        win.webContents.invalidate();
        await sleep(40);
        const image = await win.webContents.capturePage();
        return image.toBitmap();
      };
      const frameDiff = (a, b) => {
        if (!a.length || a.length !== b.length) return 1;
        let changed = 0;
        for (let i = 0; i < a.length; i += 4) {
          if (a[i] !== b[i] || a[i + 1] !== b[i + 1] || a[i + 2] !== b[i + 2]) changed += 1;
        }
        return changed / (a.length / 4);
      };
      const sendMouse = (type, x, y, extra = {}) => win.webContents.sendInputEvent({ type, x, y, ...extra });
      await waitCheck('visualiseur 3D WebGL Atelier', () => js(`(() => {
        const viewer = document.querySelector('#studio-viewer');
        const canvas = viewer?.querySelector('canvas');
        return Boolean(viewer) && viewer.getAttribute('data-viewer-status') === 'ready'
          && viewer.getAttribute('data-viewer-engine') === 'webgl'
          && Boolean(canvas && canvas.width > 0 && canvas.height > 0)
          && !viewer.querySelector('[data-viewer-fallback="webgl2"]')
          && Boolean(document.querySelector('#studio-viewer-view-iso'))
          && Boolean(document.querySelector('#studio-viewer-file'))
          && Boolean(document.querySelector('[data-studio-glb="true"]'))
          && document.body.innerText.includes('Moteur actif : WebGLRenderer WebGL 2')
          && document.body.innerText.includes('Textures GLB converties en data URL locale (1)');
      })()`), 30000);
      checks.studioViewerWebgl = true;

      // Clic souris réel dans le canevas : sélection d’une pièce par Raycaster.
      await js(`document.querySelector('#studio-viewer').scrollIntoView({ block: 'center' })`);
      await sleep(300);
      const clickPoint = await js(`(() => {
        const canvas = document.querySelector('#studio-viewer canvas');
        if (!canvas) return null;
        const rect = canvas.getBoundingClientRect();
        return {
          x: Math.round(rect.left + rect.width / 2),
          y: Math.round(rect.top + rect.height / 2),
          width: Math.round(rect.width),
          height: Math.round(rect.height),
        };
      })()`);
      check(Boolean(clickPoint && clickPoint.width > 50 && clickPoint.height > 50), 'Canevas WebGL introuvable pour le clic souris.');
      sendMouse('mouseMove', clickPoint.x, clickPoint.y);
      await sleep(60);
      sendMouse('mouseDown', clickPoint.x, clickPoint.y, { button: 'left', clickCount: 1 });
      await sleep(60);
      sendMouse('mouseUp', clickPoint.x, clickPoint.y, { button: 'left', clickCount: 1 });
      await waitCheck('sélection Raycaster par clic souris réel', () => js(`(() => {
        const viewer = document.querySelector('#studio-viewer');
        const selected = viewer?.querySelector('button[aria-pressed="true"]');
        return Boolean(viewer) && viewer.getAttribute('data-viewer-status') === 'ready'
          && Boolean(selected) && selected.textContent.includes('atelier');
      })()`), 5000);
      checks.studioViewerRaycasterClick = true;

      // Glissement souris réel : OrbitControls fait tourner la caméra, la sélection reste.
      await sleep(250);
      const orbitBefore = await captureFrame();
      sendMouse('mouseMove', clickPoint.x, clickPoint.y);
      sendMouse('mouseDown', clickPoint.x, clickPoint.y, { button: 'left', clickCount: 1 });
      await sleep(40);
      for (let step = 1; step <= 8; step += 1) {
        sendMouse('mouseMove', clickPoint.x + step * 12, clickPoint.y + step * 5, { button: 'left' });
        await sleep(25);
      }
      sendMouse('mouseUp', clickPoint.x + 96, clickPoint.y + 40, { button: 'left', clickCount: 1 });
      await sleep(550);
      const orbitAfter = await captureFrame();
      const orbitDiff = frameDiff(orbitBefore, orbitAfter);
      const selectedAfterDrag = await js(`(() => {
        const selected = document.querySelector('#studio-viewer button[aria-pressed="true"]');
        return Boolean(selected && selected.textContent.includes('atelier'));
      })()`);
      checks.studioViewerOrbitDrag = orbitDiff > 0.0005 && selectedAfterDrag;
      check(
        checks.studioViewerOrbitDrag,
        `Glissement OrbitControls non vérifié (différence ${orbitDiff.toFixed(5)}, sélection ${selectedAfterDrag}).`,
      );

      const interaction = await js(`(() => {
        const clickId = (id) => {
          const el = document.getElementById(id);
          if (!el || el.disabled) return false;
          el.click();
          return true;
        };
        const rotate = [...document.querySelectorAll('#studio-viewer button')]
          .find((item) => item.getAttribute('aria-label') === 'Pivoter vers la droite (clavier)');
        if (rotate && !rotate.disabled) rotate.click();
        const zoom = [...document.querySelectorAll('#studio-viewer button')]
          .find((item) => item.getAttribute('aria-label') === 'Zoom avant (clavier)');
        if (zoom && !zoom.disabled) zoom.click();
        const part = document.querySelector('#studio-viewer button[aria-pressed]');
        if (part && !part.disabled) part.click();
        return {
          edges: clickId('studio-viewer-edges'),
          clipping: clickId('studio-viewer-clipping'),
          iso: clickId('studio-viewer-view-iso'),
          top: clickId('studio-viewer-view-top'),
          front: clickId('studio-viewer-view-front'),
          rotate: Boolean(rotate && !rotate.disabled),
          zoom: Boolean(zoom && !zoom.disabled),
          part: Boolean(part && !part.disabled),
        };
      })()`);
      await sleep(400);
      const interactionOk = await js(`(() => {
        const viewer = document.querySelector('#studio-viewer');
        const canvas = viewer?.querySelector('canvas');
        return Boolean(viewer) && viewer.getAttribute('data-viewer-status') === 'ready'
          && Boolean(canvas && canvas.width > 0)
          && Boolean(document.querySelector('#studio-viewer button[aria-pressed="true"]'));
      })()`);
      checks.studioViewerWebglInteraction = Object.values(interaction).every(Boolean) && interactionOk;
      check(checks.studioViewerWebglInteraction, 'Les contrôles WebGL du visualiseur 3D n’ont pas répondu.');
      await js(`(() => {
        const select = document.getElementById('studio-viewer-engine');
        if (!select) return false;
        const setter = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value').set;
        setter.call(select, 'webgpu');
        select.dispatchEvent(new Event('change', { bubbles: true }));
        return true;
      })()`);
      await waitCheck('moteur WebGPU ou repli WebGL 2', () => js(`(() => {
        const viewer = document.querySelector('#studio-viewer');
        const canvas = viewer?.querySelector('canvas');
        return Boolean(viewer) && viewer.getAttribute('data-viewer-status') === 'ready'
          && Boolean(canvas && canvas.width > 0)
          && ['webgl', 'webgpu'].includes(viewer.getAttribute('data-viewer-engine') || '')
          && (document.body.innerText.includes('Moteur actif : WebGPU + TSL')
            || document.body.innerText.includes('WebGPU + TSL (repli WebGL 2)'));
      })()`), 30000);
      checks.studioViewerWebgpu = true;

      // GLB réel compressé Draco + KTX2 Basis : décodeurs WASM locaux.
      await setInput('#sculta-studio-code', 'atelier = box(12, 8, 4)\nDRACO_KTX2_GLB');
      await clickButtonWithText('Exécuter et prévisualiser');
      await waitCheck('GLB Draco/KTX2 lu par le visualiseur', () => js(`(() => {
        const viewer = document.querySelector('#studio-viewer');
        const canvas = viewer?.querySelector('canvas');
        const text = document.body.innerText;
        return Boolean(viewer) && viewer.getAttribute('data-viewer-status') === 'ready'
          && ['webgl', 'webgpu'].includes(viewer.getAttribute('data-viewer-engine') || '')
          && Boolean(canvas && canvas.width > 0 && canvas.height > 0)
          && !viewer.querySelector('[data-viewer-fallback="error"]')
          && text.includes('Décodeur Draco local utilisé.')
          && text.includes('Décodeur KTX2 Basis local utilisé.')
          && !text.includes('Lecture GLB impossible')
          && !text.includes('Textures GLB ignorées');
      })()`), 30000);
      checks.studioViewerDracoKtx2 = true;

      // GLB animé : AnimationMixer met le maillage en mouvement, la pause le fige.
      await setInput('#sculta-studio-code', 'atelier = box(12, 8, 4)\nANIMATED_GLB');
      await clickButtonWithText('Exécuter et prévisualiser');
      await waitCheck('GLB animé prêt avec AnimationMixer', () => js(`(() => {
        const viewer = document.querySelector('#studio-viewer');
        const button = document.getElementById('studio-viewer-animation');
        return Boolean(viewer) && viewer.getAttribute('data-viewer-status') === 'ready'
          && viewer.getAttribute('data-viewer-animation-count') === '1'
          && viewer.getAttribute('data-viewer-animation-playing') === 'false'
          && Boolean(button && !button.disabled)
          && button.textContent.includes('Lire l’animation')
          && document.body.innerText.includes('1 animation(s) disponible(s).')
          && !viewer.querySelector('[data-viewer-fallback="error"]');
      })()`), 30000);
      await js(`document.querySelector('#studio-viewer').scrollIntoView({ block: 'center' })`);
      await sleep(300);
      const started = await js(`(() => {
        const button = document.getElementById('studio-viewer-animation');
        if (!button || button.disabled) return false;
        button.click();
        return true;
      })()`);
      check(started, 'Le bouton Lire l’animation n’a pas pu être activé.');
      await waitCheck('AnimationMixer en lecture', () => js(`(() => {
        const viewer = document.querySelector('#studio-viewer');
        const button = document.getElementById('studio-viewer-animation');
        return Boolean(viewer) && viewer.getAttribute('data-viewer-animation-playing') === 'true'
          && Boolean(button && button.textContent.includes('Mettre en pause'));
      })()`));
      await sleep(180);
      const playingA = await captureFrame();
      await sleep(280);
      const playingB = await captureFrame();
      const playingDiff = frameDiff(playingA, playingB);
      const pausedClick = await js(`(() => {
        const button = document.getElementById('studio-viewer-animation');
        if (!button || button.disabled) return false;
        button.click();
        return true;
      })()`);
      check(pausedClick, 'Le bouton Mettre en pause n’a pas pu être activé.');
      await waitCheck('AnimationMixer en pause', () => js(`(() => {
        const viewer = document.querySelector('#studio-viewer');
        const button = document.getElementById('studio-viewer-animation');
        return Boolean(viewer) && viewer.getAttribute('data-viewer-animation-playing') === 'false'
          && Boolean(button && button.textContent.includes('Lire l’animation'));
      })()`));
      await sleep(180);
      const pausedA = await captureFrame();
      await sleep(320);
      const pausedB = await captureFrame();
      const pausedDiff = frameDiff(pausedA, pausedB);
      checks.studioViewerAnimationMixer = playingDiff > 0.0002 && pausedDiff < playingDiff / 5;
      check(
        checks.studioViewerAnimationMixer,
        `AnimationMixer non vérifié (lecture ${playingDiff.toFixed(5)}, pause ${pausedDiff.toFixed(5)}).`,
      );
    } else {
      await waitCheck('repli visualiseur 3D Atelier', () => js(`(() => {
        const viewer = document.querySelector('#studio-viewer');
        const fallback = viewer?.querySelector('[data-viewer-fallback="webgl2"]');
        const img = document.querySelector('#studio-viewer-fallback-preview');
        const plan = document.querySelector('#studio-viewer-fallback-blueprint');
        return Boolean(viewer) && viewer.getAttribute('data-viewer-status') === 'fallback'
          && Boolean(fallback)
          && Boolean(img && String(img.getAttribute('src') || '').startsWith('data:image/png;base64,'))
          && Boolean(plan && String(plan.getAttribute('src') || '').startsWith('data:image/svg+xml;base64,'))
          && document.body.innerText.includes('WebGL 2 indisponible')
          && document.body.innerText.includes('three.js local')
          && Boolean(document.querySelector('[data-studio-glb="true"]'))
          && Boolean(document.querySelector('#studio-viewer-file'))
          && document.body.innerText.toLowerCase().includes('le visualiseur ne calcule ni volume ni étanchéité');
      })()`));
      checks.studioViewerFallback = true;
    }
    const modelSettings = store.getSettings();
    const glbResult = await sculta.studioRun({ code: 'piece = box(2, 2, 2)', settings: modelSettings });
    const glbBytes = glbResult.modelDataUrl
      ? Buffer.from(glbResult.modelDataUrl.split(',')[1], 'base64')
      : Buffer.alloc(0);
    const glbOut = glbResult.command[glbResult.command.indexOf('--out') + 1];
    checks.studioGlb = glbBytes.length > 20
      && glbBytes.toString('ascii', 0, 4) === 'glTF'
      && glbBytes.readUInt32LE(4) === 2
      && glbBytes.readUInt32LE(8) === glbBytes.length
      && glbResult.modelBytes === glbBytes.length
      && /^[a-f0-9]{64}$/.test(glbResult.modelSha256 || '')
      && Boolean(glbOut) && !fs.existsSync(glbOut);
    check(checks.studioGlb, 'Le GLB temporaire de sculta:studio-run est invalide ou non supprimé.');
    const noGlb = await sculta.studioRun({ code: 'piece = box(2, 2, 2)', settings: modelSettings, includeModel: false });
    checks.studioGlbOptional = noGlb.modelDataUrl === '' && noGlb.modelBytes === 0 && !noGlb.command.includes('--out');
    check(checks.studioGlbOptional, 'includeModel=false doit désactiver le GLB temporaire.');
    const invalidGlb = await sculta.studioRun({ code: 'piece = box(2, 2, 2)\nINVALID_GLB', settings: modelSettings });
    const hugeGlb = await sculta.studioRun({ code: 'piece = box(2, 2, 2)\nHUGE_GLB', settings: modelSettings });
    checks.studioGlbBounded = invalidGlb.modelDataUrl === '' && invalidGlb.modelBytes === 0
      && invalidGlb.previewDataUrl.startsWith('data:image/png;base64,')
      && hugeGlb.modelDataUrl === '' && hugeGlb.modelBytes === 0
      && hugeGlb.previewDataUrl.startsWith('data:image/png;base64,');
    check(checks.studioGlbBounded, 'Un GLB invalide ou trop gros doit être ignoré sans casser l’aperçu.');
    checks.studioOutArg = readCalls().some((args) => args[0] === 'eval'
      && args.includes('--out') && /model\.glb$/.test(String(args[args.indexOf('--out') + 1] || '')));
    check(checks.studioOutArg, 'La commande eval de l’Atelier n’a pas reçu --out model.glb.');
    await capture('03-sculta-studio.png');
    await clickButtonWithText('Point de reprise');
    await waitCheck('point de reprise atelier', () =>
      js(`document.body.innerText.includes('Point de reprise enregistré.')`),
    );
    checks.studioCheckpoint = true;
    await setSelect('#sculta-studio-format', 'png');
    await setInput('#sculta-studio-path', 'studio/piece.png');
    await clickButtonWithText('Exporter le modèle');
    const studioFile = path.join(rootDir, 'studio', 'piece.png');
    await waitCheck('export Atelier 3D', async () => fs.existsSync(studioFile));
    await waitCheck('notification export atelier', () =>
      js(`document.body.innerText.includes('Modèle exporté.')`),
    );
    checks.studioExport = fs.existsSync(studioFile) && fs.statSync(studioFile).size > 0;
    check(checks.studioExport, 'L’export de l’Atelier 3D n’a pas écrit le fichier.');

    // Impression 3D dans l’Atelier : contrôle, orientation et export 3MF multi-couleur.
    await waitCheck('section impression Atelier prête', () => js(`(() => {
      const select = document.querySelector('#sculta-print-printer');
      return Boolean(select && select.tagName === 'SELECT')
        && Boolean(document.querySelector('#sculta-print-check'))
        && Boolean(document.querySelector('#sculta-print-export'));
    })()`));
    const studioPrintCode = 'base = box(20, 20, 5) | mat("bleu", color=(0.2, 0.3, 0.8))\nlogo = box(5, 5, 1) | mat("rouge", color=(0.9, 0.2, 0.2))';
    await setInput('#sculta-studio-code', studioPrintCode);
    await setSelect('#sculta-print-printer', 'bambu_a1');
    await setSelect('#sculta-print-material', 'pla');
    await setInput('#sculta-print-path', 'studio/multi_impression.3mf');
    await setInput('#sculta-print-modifiers', 'logo');
    await js(`document.querySelector('#sculta-print-check').click()`);
    await waitCheck('imprimabilité Atelier', () =>
      js(`document.body.innerText.includes('Imprimabilité : oui') && document.body.innerText.includes('changement(s) de matière')`),
    );
    await js(`document.querySelector('#sculta-print-orient-button').click()`);
    await waitCheck('orientation Atelier', () =>
      js(`document.body.innerText.includes('Orientation automatique : rotation appliquée')`),
    );
    await js(`document.querySelector('#sculta-print-export').click()`);
    const studioPrintFile = path.join(rootDir, 'studio', 'multi_impression.3mf');
    await waitCheck('export 3MF multi-couleur Atelier', () =>
      js(`document.body.innerText.includes('studio/multi_impression.3mf') && document.body.innerText.includes('2 couleur(s) multi-couleur')`),
    );
    checks.studioPrintUi = fs.existsSync(studioPrintFile) && fs.statSync(studioPrintFile).size > 0;
    check(checks.studioPrintUi, 'L’impression 3D de l’Atelier n’a pas produit l’export multi-couleur.');
    await capture('03b-sculta-impression.png');

    // Affichage des créations 3D dans Chat et Journal.
    await js(`location.hash = '#/chat'`);
    await waitCheck('créations 3D dans le Chat', () => js(`(() => {
      const text = document.body.innerText.toLowerCase();
      const images = [...document.querySelectorAll('img[alt^="Aperçu de"]')];
      return text.includes('créations 3d récentes') && text.includes('studio/piece.png') && images.length > 0;
    })()`), 20000);
    checks.chatLibrary = true;
    const chatViewerOpened = await js(`(() => {
      const buttons = [...document.querySelectorAll('button')].filter((item) => item.textContent.includes('Ouvrir le visualiseur 3D'));
      const button = buttons.find((item) => {
        const card = item.parentElement;
        return Boolean(card && (card.textContent || '').includes('piece.png'));
      }) || buttons[0];
      if (!button || button.disabled) return false;
      button.click();
      return true;
    })()`);
    check(chatViewerOpened, 'Le bouton du visualiseur 3D du Chat n’a pas pu être activé.');
    await waitCheck('repli visualiseur 3D Chat', () => js(`(() => {
      const viewer = document.querySelector('#chat-viewer');
      const img = document.querySelector('#chat-viewer-fallback-preview');
      return Boolean(viewer) && viewer.getAttribute('data-viewer-status') === '${webglSmoke ? 'idle' : 'fallback'}'
        && Boolean(viewer.querySelector('[data-viewer-fallback="source"]'))
        && Boolean(img && String(img.getAttribute('src') || '').startsWith('data:image/png;base64,'))
        && Boolean(document.querySelector('#chat-viewer-file'))
        && document.body.innerText.includes('La bibliothèque conserve l’aperçu PNG/SVG, pas le maillage');
    })()`));
    checks.chatViewerFallback = true;
    await capture('04-sculta-chat.png');
    await js(`location.hash = '#/journal'`);
    await waitCheck('journal 3D', async () => {
      const text = await js(`document.body.innerText`);
      return text.toLowerCase().includes('création 3d') && text.includes('studio/piece.png');
    }, 20000);
    checks.journalLibrary = true;
    const journalViewerOpened = await js(`(() => {
      const buttons = [...document.querySelectorAll('button')].filter((item) => item.textContent.includes('Ouvrir le visualiseur 3D'));
      const button = buttons.find((item) => {
        const entry = item.closest('li');
        return Boolean(entry && (entry.textContent || '').includes('piece.png'));
      }) || buttons[0];
      if (!button || button.disabled) return false;
      button.click();
      return true;
    })()`);
    check(journalViewerOpened, 'Le bouton du visualiseur 3D du Journal n’a pas pu être activé.');
    await waitCheck('repli visualiseur 3D Journal', () => js(`(() => {
      const viewer = document.querySelector('#journal-viewer');
      const img = document.querySelector('#journal-viewer-fallback-preview');
      return Boolean(viewer) && viewer.getAttribute('data-viewer-status') === '${webglSmoke ? 'idle' : 'fallback'}'
        && Boolean(viewer.querySelector('[data-viewer-fallback="source"]'))
        && Boolean(img && String(img.getAttribute('src') || '').startsWith('data:image/png;base64,'))
        && Boolean(document.querySelector('#journal-viewer-file'))
        && document.body.innerText.includes('La bibliothèque conserve l’aperçu PNG/SVG, pas le maillage');
    })()`));
    checks.journalViewerFallback = true;
    await capture('05-sculta-journal.png');

    // Impression 3D via sculta-print.
    const printSettings = store.getSettings();
    const printProfiles = await toolbox.execute('sculta_print_profiles', {}, { runId: 'ui-run', settings: printSettings });
    checks.printProfiles = printProfiles.printers?.[0]?.id === 'bambu_a1'
      && printProfiles.printers?.some((row) => row.id === 'bambu_x1c' && row.multi_material_slots === 16)
      && printProfiles.materials?.[0]?.id === 'pla';
    check(checks.printProfiles, 'sculta_print_profiles n’a pas renvoyé les profils.');
    const printCheck = await toolbox.execute(
      'sculta_print_check',
      { code: 'piece = box(10, 10, 10)', heatmap: 'impression/heat.png' },
      { runId: 'ui-run', settings: printSettings },
    );
    checks.printCheck = printCheck.printable === true
      && fs.existsSync(path.join(rootDir, 'impression', 'heat.png'))
      && approvalRequests.includes('sculta_print_check');
    check(checks.printCheck, 'sculta_print_check n’a pas produit l’audit ou la carte thermique.');
    const printFail = await toolbox.execute(
      'sculta_print_check',
      { code: 'piece = box(1, 1, 1)\nFAIL_PRINT' },
      { runId: 'ui-run', settings: printSettings },
    );
    checks.printDfmFail = printFail.printable === false && printFail.exitCode === 3;
    check(checks.printDfmFail, 'sculta_print_check n’a pas signalé le défaut DFM.');
    const printOrient = await toolbox.execute(
      'sculta_print_orient',
      { code: 'piece = box(8, 8, 8)' },
      { runId: 'ui-run', settings: printSettings },
    );
    checks.printOrient = printOrient.ok === true && Boolean(printOrient.report?.best);
    check(checks.printOrient, 'sculta_print_orient n’a pas renvoyé d’orientation.');
    const printExport = await toolbox.execute(
      'sculta_print_export',
      { code: 'piece = box(8, 8, 8)', format: '3mf', path: 'impression/piece.3mf', orient: true },
      { runId: 'ui-run', settings: printSettings },
    );
    checks.printExport = printExport.ok === true
      && printExport.oriented === true
      && fs.existsSync(path.join(rootDir, 'impression', 'piece.3mf'))
      && approvalRequests.includes('sculta_print_export');
    check(checks.printExport, 'sculta_print_export n’a pas écrit le fichier 3MF.');
    const multiCode = 'base = box(20, 20, 5) | mat("bleu", color=(0.2, 0.3, 0.8))\nlogo = box(5, 5, 1) | mat("rouge", color=(0.9, 0.2, 0.2))';
    const multiCheck = await toolbox.execute('sculta_print_check', { code: multiCode }, { runId: 'ui-run', settings: printSettings });
    checks.printMultiCheck = multiCheck.printable === true && multiCheck.amsSwaps === 1 && multiCheck.purgeGrams === 0.56;
    check(checks.printMultiCheck, 'sculta_print_check n’a pas signalé les changements de matière multi-couleur.');
    const multiExport = await toolbox.execute(
      'sculta_print_export',
      {
        code: multiCode,
        format: '3mf',
        path: 'impression/multi.3mf',
        orient: true,
        modifiers: ['logo'],
        noThumbnail: true,
      },
      { runId: 'ui-run', settings: printSettings },
    );
    checks.printMultiColor = multiExport.ok === true
      && multiExport.multiColor === true
      && multiExport.colorSlots === 2
      && multiExport.colors?.includes('#334DCC') && multiExport.colors?.includes('#E63333')
      && multiExport.modifiers?.includes('logo') && multiExport.noThumbnail === true
      && fs.existsSync(path.join(rootDir, 'impression', 'multi.3mf'));
    check(checks.printMultiColor, 'sculta_print_export n’a pas produit le 3MF multi-couleur avec modificateur.');

    // Client MCP générique avec faux serveur stdio.
    store.saveSettings({
      mcpServers: JSON.stringify([{ name: 'fake', command: fakeMcpServer, args: [], enabled: true }]),
    });
    const mcpSettings = store.getSettings();
    const mcpList = await toolbox.execute('mcp_list_tools', { server: 'fake' }, { runId: 'ui-run', settings: mcpSettings });
    checks.mcpList = Array.isArray(mcpList.tools) && mcpList.tools.some((tool) => tool.name === 'echo');
    check(checks.mcpList, 'mcp_list_tools n’a pas listé les outils du serveur MCP.');
    const mcpCall = await toolbox.execute(
      'mcp_call_tool',
      { server: 'fake', tool: 'echo', arguments: { message: 'ui' } },
      { runId: 'ui-run', settings: mcpSettings },
    );
    checks.mcpCall = mcpCall.ok === true && String(mcpCall.text || '').includes('echo:');
    check(checks.mcpCall, 'mcp_call_tool n’a pas appelé l’outil echo.');
    checks.mcpApproval = approvalRequests.includes('mcp_call_tool');
    check(checks.mcpApproval, 'mcp_call_tool n’a pas demandé de confirmation.');
    const mcpFail = await toolbox.execute(
      'mcp_call_tool',
      { server: 'fake', tool: 'fail', arguments: {} },
      { runId: 'ui-run', settings: mcpSettings },
    );
    checks.mcpError = mcpFail.ok === false && mcpFail.isError === true;
    check(checks.mcpError, 'mcp_call_tool n’a pas remonté l’erreur d’outil.');

    // Mode de comparaison 3D dans Console puis Chat avec quatre modèles factices et maxParallel 2.
    store.saveSettings({ obsidianEnabled: false, maxParallel: 2 });
    store.createModel({ name: 'Alpha', provider: 'Test', api_model: 'alpha', temperature: 0.4 });
    store.createModel({ name: 'Beta', provider: 'Test', api_model: 'beta', temperature: 0.4 });
    store.createModel({ name: 'Gamma', provider: 'Test', api_model: 'gamma', temperature: 0.4 });
    store.createModel({ name: 'Delta', provider: 'Test', api_model: 'delta', temperature: 0.4 });
    const originalRandom = Math.random;
    Math.random = () => 0;
    await js(`location.hash = '#/console'`);
    await waitCheck('console prête', () => js(`(() => {
      const button = document.querySelector('button[aria-label="Comparaison 3D Sculta"]');
      return Boolean(document.querySelector('#prompt')) && Boolean(button) && !button.disabled;
    })()`), 20000);
    const consoleToggle = await js(`(() => {
      const button = document.querySelector('button[aria-label="Comparaison 3D Sculta"]');
      if (!button || button.disabled) return 'unavailable';
      button.click();
      return 'clicked';
    })()`);
    check(consoleToggle === 'clicked', `Le mode 3D de la Console n’est pas activable : ${consoleToggle}`);
    await waitCheck('mode 3D Console activé', () => js(`(() => {
      const text = document.body.innerText;
      return document.querySelector('button[aria-label="Comparaison 3D Sculta"]')?.getAttribute('aria-checked') === 'true'
        && text.includes('2 modèle(s) actif(s) interrogé(s) sur 4')
        && text.includes('au moins 2 si disponibles');
    })()`));
    await setInput('#prompt', 'Cube 1 × 1 × 1 cm');
    await clickButtonWithText('Exécuter');
    await waitCheck('comparaison 3D Console', () => js(`(() => {
      const text = document.body.innerText;
      const cards = document.querySelectorAll('[data-geometric="true"]');
      const chosen = [...document.querySelectorAll('article')].some((el) => el.textContent.includes('Alpha') && el.textContent.includes('retenue'));
      return Boolean(document.querySelector('[data-comparison3d="true"]'))
        && cards.length === 2
        && chosen
        && text.includes('Mesuré par la géométrie Sculta')
        && text.includes('Étanche : oui')
        && text.includes('Dimensions : 1 × 1 × 1 cm')
        && text.includes('Cible : 1 × 1 × 1 cm')
        && text.includes('Évaluation Sculta impossible');
    })()`), 20000);
    const consolePromptOk = comparisonCalls.length === 2
      && comparisonCalls.every((row) => row.system.includes('Mode comparaison 3D Sculta'))
      && comparisonCalls.every((row) => row.system.includes('Dimensions cibles à respecter : 1 × 1 × 1 cm'))
      && comparisonCalls.map((row) => row.model).sort().join(',') === 'alpha,beta';
    checks.comparison3dConsole = consolePromptOk;
    check(checks.comparison3dConsole, `Invites modèles 3D Console inattendues : ${JSON.stringify(comparisonCalls)}`);
    await capture('06-sculta-compare3d-console.png');

    await js(`location.hash = '#/chat'`);
    await waitCheck('chat prêt pour 3D', () => js(`(() => {
      const button = document.querySelector('button[aria-label="Comparaison 3D Sculta"]');
      return Boolean(document.querySelector('#chat-input')) && Boolean(button) && !button.disabled;
    })()`), 20000);
    const chatToggle = await js(`(() => {
      const button = document.querySelector('button[aria-label="Comparaison 3D Sculta"]');
      if (!button || button.disabled) return 'unavailable';
      button.click();
      return 'clicked';
    })()`);
    check(chatToggle === 'clicked', `Le mode 3D du Chat n’est pas activable : ${chatToggle}`);
    await waitCheck('mode 3D Chat activé', () => js(`(() => {
      const text = document.body.innerText;
      return document.querySelector('button[aria-label="Comparaison 3D Sculta"]')?.getAttribute('aria-checked') === 'true'
        && text.includes('2 modèle(s) actif(s) interrogé(s) sur 4')
        && text.includes('2 interrogé(s) / 4 actif(s)');
    })()`));
    await setInput('#chat-input', 'Cube 1 × 1 × 1 cm');
    await waitCheck('envoi Chat 3D disponible', () => js(`(() => {
      const button = document.querySelector('button[aria-label="Envoyer le message"]');
      if (!button || button.disabled) return false;
      button.click();
      return true;
    })()`), 5000);
    await waitCheck('comparaison 3D Chat', () => js(`(() => {
      const text = document.body.innerText.toLowerCase();
      const chosen = [...document.querySelectorAll('li')].some((el) => el.textContent.includes('Alpha') && el.textContent.includes('retenue'));
      return chosen
        && text.includes('comparaison 3d · 2 réponse(s), 1 retenue')
        && text.includes('2 interrogé(s) / 4 actif(s)')
        && text.includes('3d sculta')
        && text.includes('étanche : oui')
        && text.includes('dimensions : 1 × 1 × 1 cm')
        && text.includes('évaluation sculta impossible')
        && document.querySelectorAll('[data-geometric="true"]').length >= 2;
    })()`), 20000);
    checks.comparison3dChat = comparisonCalls.length === 4;
    check(checks.comparison3dChat, 'Le Chat n’a pas envoyé la demande 3D aux modèles.');
    Math.random = originalRandom;
    await capture('07-sculta-compare3d-chat.png');

    await js(`location.hash = '#/parametres'`);
    await waitCheck('retour aux paramètres', async () => {
      const text = await panelText();
      return text.includes('CAO 3D avec Sculta') && text.includes('Tester le moteur');
    }, 20000);

    store.saveSettings({ scultaEnabled: true, scultaPrintEnabled: false });
    await expectReject(
      () => toolbox.execute('sculta_print_profiles', {}, { runId: 'ui-run' }),
      /module d’impression 3D sculta-print est désactivé/,
      'Le module d’impression 3D reste actif quand il est désactivé.',
    );
    checks.printDisabledRejected = true;

    store.saveSettings({ scultaEnabled: false });
    await expectReject(
      () => toolbox.execute('sculta_eval', { code: 'part = box(1, 1, 1)' }, { runId: 'ui-run' }),
      /désactivé/,
      'Les outils Sculta restent actifs quand Sculta est désactivé.',
    );
    checks.disabledRejected = true;

    await waitCheck('panneau Sculta stabilisé', async () => {
      const text = await panelText();
      return text.includes('CAO 3D avec Sculta') && text.includes('Tester le moteur');
    });
    checks.consoleErrors = consoleErrors.length === 0;
    check(checks.consoleErrors, `Erreurs console : ${JSON.stringify(consoleErrors)}`);
    const printCalls = fs.existsSync(printLog)
      ? fs.readFileSync(printLog, 'utf8').split(/\r?\n/).filter(Boolean).map((line) => JSON.parse(line))
      : [];
    checks.printMultiArgs = printCalls.some((args) => args[0] === 'export'
      && args.includes('--modifier') && args.includes('logo') && args.includes('--no-thumbnail') && args.includes('--orient'));
    check(checks.printMultiArgs, 'La commande sculta-print export n’a pas reçu les options multi-couleur réelles.');
    result.calls = {
      evals: readCalls().filter((args) => args[0] === 'eval').length,
      lints: readCalls().filter((args) => args[0] === 'lint').length,
      specs: readCalls().filter((args) => args[0] === 'spec').length,
      prints: printCalls.length,
    };
    result.ok = result.errors.length === 0;
    await finish(result, result.ok ? 0 : 1);
  } catch (err) {
    result.errors.push(err && err.message ? err.message : String(err));
    result.ok = false;
    await finish(result, 1);
  }
});

async function expectReject(fn, pattern, message) {
  let failed = false;
  try {
    await fn();
  } catch (err) {
    const text = String(err && err.message ? err.message : err);
    if (pattern.test(text)) failed = true;
    else throw new Error(`${message} (${text})`);
  }
  if (!failed) throw new Error(message);
}
