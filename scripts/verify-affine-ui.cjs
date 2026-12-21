/**
 * Vérification Electron réelle des ajouts inspirés d'AFFiNE :
 * 1. pack AFFiNE dans l'onglet Revue (catalogue, sélection, import réel) ;
 * 2. palette Ctrl+K (ouverture, focus, recherche, navigation clavier,
 *    commandes/compétences importées et document indexé) ;
 * 3. éditeur de blocs local dans Documents et OCR (saisie, ajout de bloc,
 *    enregistrement scellé, rechargement, import Markdown, exports,
 *    impression PDF, suppression).
 *
 * Le script utilise un dossier temporaire, le vrai preload, le vrai backend,
 * un chiffrement AES-256-GCM réel et aucun appel réseau.
 */
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { app, BrowserWindow } = require('electron');

const baseDir = fs.mkdtempSync(path.join(os.tmpdir(), 'nexus-affine-ui-'));
const userDataDir = path.join(baseDir, 'user-data');
const dataDir = path.join(baseDir, 'data');
const documentsDir = path.join(baseDir, 'documents');
const downloadsDir = path.join(baseDir, 'downloads');
const desktopDir = path.join(baseDir, 'desktop');
const allowedRoot = path.join(baseDir, 'root');
const brainDir = path.join(baseDir, 'brain');
for (const dir of [
  userDataDir,
  dataDir,
  documentsDir,
  downloadsDir,
  desktopDir,
  allowedRoot,
  brainDir,
]) {
  fs.mkdirSync(dir, { recursive: true });
}
fs.writeFileSync(
  path.join(allowedRoot, 'rapport-lunaire.md'),
  '# Rapport lunaire\n\nLe mot selenite sert de repère unique à la recherche documentaire.\n',
  'utf8',
);

app.setPath('userData', userDataDir);
try {
  app.setPath('documents', documentsDir);
  app.setPath('downloads', downloadsDir);
  app.setPath('desktop', desktopDir);
} catch {
  /* chemins système non modifiables */
}
app.commandLine.appendSwitch('disable-gpu');
app.commandLine.appendSwitch('disable-webgl');
app.commandLine.appendSwitch('disable-3d-apis');
app.commandLine.appendSwitch('disable-software-rasterizer');
app.commandLine.appendSwitch('no-sandbox');
app.commandLine.appendSwitch('disable-features', 'CalculateNativeWinOcclusion');

const store = require('../electron/store.cjs');
const ipc = require('../electron/ipc.cjs');
const artifacts = require('../electron/artifacts.cjs');
const affineEditor = require('../electron/affine-editor.cjs');
const docIndex = require('../electron/doc-index.cjs');
const skills = require('../electron/skills.cjs');
const commands = require('../electron/commands.cjs');
const { createApproval } = require('../electron/approval.cjs');
const { createNotifier } = require('../electron/notifications.cjs');
const { createRealCrypto } = require('./e2e-crypto.cjs');

const { encrypt, decrypt } = createRealCrypto('affine-ui');
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const downloads = [];
const consoleErrors = [];
let win = null;

function broadcast(channel, payload) {
  for (const item of BrowserWindow.getAllWindows()) {
    if (!item.isDestroyed() && !item.webContents.isDestroyed()) {
      item.webContents.send(channel, payload);
    }
  }
}

async function waitFor(check, timeoutMs = 15000, intervalMs = 80) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      const value = await check();
      if (value) return value;
    } catch {
      /* page en cours de chargement ou d'actualisation */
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

function cleanup() {
  try {
    docIndex.closeAll();
  } catch {
    /* index déjà fermé */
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
  process.stdout.write(`AFFINE_UI ${JSON.stringify(result, null, 2)}\n`, () => app.exit(code));
}

app.whenReady().then(async () => {
  const result = {
    ok: false,
    checks: {},
    counts: {},
    review: {},
    palette: {},
    docs: {},
    downloads,
    consoleErrors: [],
    errors: [],
  };
  const checks = result.checks;
  const check = (condition, message) => {
    if (!condition) result.errors.push(message);
    return Boolean(condition);
  };

  try {
    await store.init({ dir: dataDir, encrypt, decrypt });
    const artifactsState = await artifacts.init({ dir: dataDir, encrypt, decrypt });
    if (!artifactsState.ok) throw new Error('Chiffrement des artefacts indisponible.');
    store.saveSettings({
      baseUrl: 'http://127.0.0.1:9/v1',
      apiKey: 'cle-de-test-affine',
      autoJudge: false,
      maxParallel: 1,
      expertMode: false,
      obsidianEnabled: false,
      obsidianVault: brainDir,
      obsidianPrompted: true,
      onboardingDone: true,
      allowedRoot,
      webEnabled: false,
      browserEnabled: false,
      shellEnabled: false,
      notifyDesktop: false,
      magnitudeAutoStart: false,
      scultaEnabled: false,
      evolutionEnabled: false,
      autonomyMode: false,
      mcpServers: '[]',
      providers: [],
    });
    store.createModel({
      name: 'Alpha',
      provider: 'Local',
      api_model: 'alpha',
      specialty: 'general',
      temperature: 0.4,
    });

    const approval = createApproval();
    approval.setHandler(async (request) => {
      broadcast('approval:request', request);
      return undefined;
    });
    const notifier = createNotifier({ dataDir, broadcast, sendDesktop: () => false });
    const reloadStore = async () => {
      await store.init({ dir: dataDir, encrypt, decrypt });
      await artifacts.init({ dir: dataDir, encrypt, decrypt });
    };
    ipc.register({
      app,
      openLog: async () => true,
      exportData: async () => ({ canceled: true }),
      importData: async () => ({ canceled: true }),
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
    win.webContents.session.on('will-download', (event, item) => {
      event.preventDefault();
      downloads.push(item.getFilename());
    });

    await win.loadFile(path.join(__dirname, '..', 'dist', 'index.html'), {
      hash: '/agent?tab=review',
    });
    const js = (code) => win.webContents.executeJavaScript(code);

    const clickButton = async (label, options = {}) => {
      const scope = options.marker
        ? `[...document.querySelectorAll('section')].find((item) => item.innerText.includes(${JSON.stringify(options.marker)}))`
        : options.dialog
          ? "document.querySelector('[role=\"dialog\"]')"
          : 'document';
      const fallback = options.exact === true
        ? 'null'
        : `buttons.find((item) => clean(item).includes(${JSON.stringify(label)}))`;
      const status = await js(`(() => {
        const root = ${scope};
        if (!root) return 'no-root';
        const clean = (item) => item.textContent.replace(/\\s+/g, ' ').trim();
        const buttons = [...root.querySelectorAll('button')];
        const target = buttons.find((item) => clean(item) === ${JSON.stringify(label)}) || ${fallback};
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
      return status;
    };

    const pressOnActive = async (key) => js(`(() => {
      const target = document.activeElement || document.body;
      for (const type of ['keydown', 'keyup']) {
        target.dispatchEvent(new KeyboardEvent(type, {
          key: ${JSON.stringify(key)},
          bubbles: true,
          cancelable: true,
        }));
      }
      return target.tagName;
    })()`);

    const isPaletteOpen = () =>
      js(`Boolean(document.querySelector('[role="dialog"][aria-label="Palette de commandes"]'))`);

    const openPalette = async () => {
      await js(`window.dispatchEvent(new KeyboardEvent('keydown', {
        key: 'k', ctrlKey: true, bubbles: true, cancelable: true,
      }))`);
      await waitCheck('palette de commandes ouverte', isPaletteOpen, 4000);
      await waitCheck(
        'palette chargée',
        () =>
          js(`(() => {
            const dialog = document.querySelector('[role="dialog"][aria-label="Palette de commandes"]');
            return Boolean(dialog) && !dialog.innerText.includes('Chargement des commandes');
          })()`),
        8000,
      );
      await sleep(80);
    };

    const paletteState = () =>
      js(`(() => {
        const dialog = document.querySelector('[role="dialog"][aria-label="Palette de commandes"]');
        if (!dialog) return null;
        return {
          focused: document.activeElement?.getAttribute('aria-label') === 'Rechercher dans la palette',
          groups: [...dialog.querySelectorAll('.mb-2 > p')].map((item) => item.textContent.trim()),
          options: [...dialog.querySelectorAll('[role="option"]')].map((item) => ({
            title: item.querySelector('.font-semibold')?.textContent?.trim() || '',
            subtitle: item.querySelector('.text-ink-dim')?.textContent?.trim() || '',
            selected: item.getAttribute('aria-selected') === 'true',
            text: item.innerText.replace(/\\s+/g, ' ').trim(),
          })),
          text: dialog.innerText,
        };
      })()`);

    // 1. Pack AFFiNE dans la Revue.
    await waitCheck(
      'onglet Revue avec catalogue AFFiNE',
      () =>
        js(`(() => {
          const selected = document.querySelector('[role="tab"][aria-selected="true"]');
          return Boolean(selected && selected.textContent.includes('Revue') &&
            document.body.innerText.includes('Pack AFFiNE (7)'));
        })()`),
      15000,
    );
    const reviewBefore = await js(`(() => {
      const text = document.body.innerText;
      const rows = [...document.querySelectorAll('li')].filter((item) =>
        item.textContent.includes('Pack AFFiNE · '));
      return {
        heading: text.includes('Pack AFFiNE (7)'),
        attribution: text.includes('Pack AFFiNE : Adapté en français des concepts publics d’AFFiNE') &&
          text.includes('Licence MIT'),
        itemCount: rows.length,
        skills: rows.filter((item) => item.textContent.includes('Pack AFFiNE · compétence')).length,
        commands: rows.filter((item) => item.textContent.includes('Pack AFFiNE · commande')).length,
        importButtons: rows.filter((item) =>
          [...item.querySelectorAll('button')].some((button) => button.textContent.trim() === 'Importer')).length,
        descriptions: ['Copilote documentaire', 'Structurer un wiki et une base documentaire',
          '/affine-doc', '/affine-plan', 'Six modèles de texte'].every((needle) => text.includes(needle)),
        checkboxes: rows.map((item) =>
          item.querySelector('input[type="checkbox"]')?.getAttribute('aria-label')).filter(Boolean),
      };
    })()`);
    checks.reviewCatalog = Boolean(
      reviewBefore.heading &&
        reviewBefore.attribution &&
        reviewBefore.itemCount === 7 &&
        reviewBefore.skills === 5 &&
        reviewBefore.commands === 2 &&
        reviewBefore.importButtons === 7 &&
        reviewBefore.descriptions &&
        reviewBefore.checkboxes.length === 7,
    );
    check(
      checks.reviewCatalog,
      `Catalogue Pack AFFiNE incomplet dans Revue : ${JSON.stringify(reviewBefore)}.`,
    );

    await clickAria('Sélectionner /affine-plan');
    await waitCheck(
      'sélection commande AFFiNE',
      () => js(`document.body.innerText.includes('Importer la sélection (1)')`),
      3000,
    );
    await clickAria('Sélectionner Structurer un wiki et une base documentaire');
    await waitCheck(
      'sélection compétence et commande AFFiNE',
      () => js(`document.body.innerText.includes('Importer la sélection (2)')`),
      3000,
    );
    await clickButton('Importer la sélection (2)');
    await waitCheck(
      'import AFFiNE visible dans Revue',
      () =>
        js(`document.body.innerText.includes('2 importé(s), 0 ignoré(s), 0 erreur(s).') &&
          document.body.innerText.includes('affine-plan : importé') &&
          document.body.innerText.includes('affine-structuration-wiki : importé')`),
      10000,
    );
    const importedSkills = skills.list(dataDir).filter((row) => row.source === 'affine');
    const importedCommands = commands.list(dataDir).filter((row) => row.source === 'affine');
    checks.reviewImport = Boolean(
      importedSkills.length === 1 &&
        importedSkills[0].name === 'affine-structuration-wiki' &&
        importedCommands.length === 1 &&
        importedCommands[0].name === 'affine-plan',
    );
    check(
      checks.reviewImport,
      `Import réel du pack AFFiNE en échec : ${importedSkills.length} compétence(s), ${importedCommands.length} commande(s).`,
    );
    result.review = { before: reviewBefore, importedSkills: importedSkills.map((row) => row.name), importedCommands: importedCommands.map((row) => row.name) };

    // 2. Palette Ctrl+K : focus, résultats AFFiNE, navigation clavier.
    await openPalette();
    const initialPalette = await paletteState();
    checks.paletteOpen = Boolean(initialPalette && initialPalette.focused && initialPalette.options.length > 0);
    check(
      checks.paletteOpen,
      'La palette Ctrl+K ne s’ouvre pas avec le champ de recherche focalisé.',
    );

    await setField('input[aria-label="Rechercher dans la palette"]', 'affine');
    await waitCheck(
      'résultats AFFiNE dans la palette',
      () =>
        js(`(() => {
          const dialog = document.querySelector('[role="dialog"][aria-label="Palette de commandes"]');
          return Boolean(dialog) && dialog.innerText.includes('/affine-plan') &&
            dialog.innerText.includes('Structurer un wiki et une base documentaire');
        })()`),
      5000,
    );
    const affinePalette = await paletteState();
    const affineGroups = affinePalette.groups.join(' ').toLowerCase();
    checks.paletteAffine = Boolean(
      affinePalette.options.length === 2 &&
        affinePalette.options.some((item) => item.title === '/affine-plan') &&
        affinePalette.options.some((item) => item.title === 'Structurer un wiki et une base documentaire') &&
        affineGroups.includes('commandes') &&
        affineGroups.includes('compétences'),
    );
    check(
      checks.paletteAffine,
      `Résultats AFFiNE inattendus dans la palette : ${JSON.stringify(affinePalette.options)}.`,
    );
    await pressOnActive('Enter');
    await waitCheck(
      'navigation palette vers Compétences et options',
      () =>
        js(`!document.querySelector('[role="dialog"][aria-label="Palette de commandes"]') &&
          document.querySelector('[role="tab"][aria-selected="true"]')?.textContent.includes('Compétences et options') &&
          location.hash.includes('/agent?tab=capabilities')`),
      5000,
    );
    checks.paletteNavigateAffine = true;

    await openPalette();
    await setField('input[aria-label="Rechercher dans la palette"]', 'Documents');
    await waitCheck(
      'résultats Documents dans la palette',
      () => js(`document.querySelectorAll('[role="dialog"][aria-label="Palette de commandes"] [role="option"]').length === 2`),
      5000,
    );
    const documentsPalette = await paletteState();
    const documentsGroups = documentsPalette.groups.join(' ').toLowerCase();
    checks.paletteDocuments = Boolean(
      documentsPalette.options.length === 2 &&
        documentsPalette.options.some((item) => item.title === 'Agent') &&
        documentsPalette.options.some((item) => item.title === 'Documents et OCR') &&
        documentsGroups.includes('navigation') &&
        documentsGroups.includes('réglages'),
    );
    check(
      checks.paletteDocuments,
      `Résultats « Documents » inattendus dans la palette : ${JSON.stringify(documentsPalette.options)}.`,
    );
    await pressOnActive('ArrowDown');
    await waitCheck(
      'sélection clavier du résultat Documents et OCR',
      () =>
        js(`document.querySelector('[role="dialog"][aria-label="Palette de commandes"] [role="option"][aria-selected="true"]')?.innerText.includes('Documents et OCR')`),
      3000,
    );
    await pressOnActive('Enter');
    await waitCheck(
      'navigation palette vers Documents et OCR',
      () =>
        js(`!document.querySelector('[role="dialog"][aria-label="Palette de commandes"]') &&
          document.querySelector('[role="tab"][aria-selected="true"]')?.textContent.includes('Documents et OCR') &&
          location.hash.includes('/agent?tab=docs')`),
      5000,
    );
    checks.paletteNavigateDocs = true;
    await waitCheck(
      'éditeur de blocs local chargé',
      () => js(`Boolean(document.querySelector('#affine-doc-title'))`),
      10000,
    );

    // 3. Éditeur de blocs dans Documents et OCR.
    const editorBefore = await js(`(() => {
      const section = [...document.querySelectorAll('section')].find((item) =>
        item.innerText.includes('Éditeur de blocs local'));
      if (!section) return null;
      const buttons = [...section.querySelectorAll('button')].map((button) =>
        button.textContent.replace(/\\s+/g, ' ').trim());
      const labels = ['Nouveau', 'Enregistrer', 'Supprimer', 'Importer du Markdown',
        'Exporter Markdown', 'Exporter HTML', 'Imprimer / PDF'];
      const select = document.querySelector('#affine-add-block');
      const options = select ? [...select.options].map((option) => option.textContent.trim()) : [];
      return {
        title: document.querySelector('#affine-doc-title')?.value,
        blockCount: document.querySelectorAll('textarea[aria-label^="Texte du bloc"]').length,
        options,
        buttons: Object.fromEntries(labels.map((label) => [label, buttons.includes(label)])),
        hasParagraph: options.includes('Paragraphe'),
        hasCallout: options.includes('Encadré'),
        blockSuiteButton: document.body.innerText.includes('Ouvrir le POC BlockSuite'),
        docChips: document.querySelectorAll('[aria-label="Documents locaux"] button').length,
      };
    })()`);
    checks.editorSurface = Boolean(
      editorBefore &&
        editorBefore.title === 'Nouveau document' &&
        editorBefore.blockCount === 1 &&
        editorBefore.hasParagraph &&
        editorBefore.hasCallout &&
        editorBefore.blockSuiteButton &&
        Object.values(editorBefore.buttons).every(Boolean),
    );
    check(
      checks.editorSurface,
      `Surface de l’éditeur de blocs incomplète : ${JSON.stringify(editorBefore)}.`,
    );

    await clickButton('Construire l’index', { marker: 'Index documentaire local', exact: true });
    await waitCheck(
      'index documentaire construit',
      () => {
        try {
          return docIndex.stats(dataDir).files >= 1;
        } catch {
          return false;
        }
      },
      12000,
    );
    await waitCheck(
      'index affiché dans Documents et OCR',
      () => js(`document.body.innerText.includes('1 fichier(s)')`),
      5000,
    );
    checks.indexBuilt = true;

    await openPalette();
    await setField('input[aria-label="Rechercher dans la palette"]', 'lunaire');
    await waitCheck(
      'résultat document dans la palette',
      () =>
        js(`(() => {
          const dialog = document.querySelector('[role="dialog"][aria-label="Palette de commandes"]');
          return Boolean(dialog) && dialog.innerText.includes('rapport-lunaire.md') &&
            dialog.innerText.includes('Document · ');
        })()`),
      5000,
    );
    const docSearchPalette = await paletteState();
    checks.paletteDocumentSearch = Boolean(
      docSearchPalette.options.length >= 1 &&
        docSearchPalette.options.some((item) =>
          item.text.includes('rapport-lunaire.md') && item.text.includes('Document · ')) &&
        docSearchPalette.groups.join(' ').toLowerCase().includes('documents'),
    );
    check(
      checks.paletteDocumentSearch,
      `Recherche documentaire absente de la palette : ${JSON.stringify(docSearchPalette.options)}.`,
    );
    await pressOnActive('Enter');
    await waitCheck(
      'palette fermée après sélection du document',
      () =>
        js(`!document.querySelector('[role="dialog"][aria-label="Palette de commandes"]') &&
          location.hash.includes('/agent?tab=docs')`),
      3000,
    );
    await waitCheck(
      'éditeur toujours prêt après la palette',
      () => js(`Boolean(document.querySelector('#affine-doc-title'))`),
      5000,
    );

    await setField('#affine-doc-title', 'Carnet AFFiNE UI');
    await setField('textarea[aria-label="Texte du bloc 1"]', 'Premier paragraphe de test AFFiNE.');
    await setField('#affine-add-block', 'callout');
    await waitCheck(
      'ajout du bloc Encadré',
      () => js(`document.querySelectorAll('textarea[aria-label^="Texte du bloc"]').length === 2`),
      4000,
    );
    await setField('textarea[aria-label="Texte du bloc 2"]', 'Encadré important AFFiNE.');
    await clickButton('Enregistrer', { marker: 'Éditeur de blocs local', exact: true });
    await waitCheck(
      'statut d’enregistrement scellé',
      () =>
        js(`document.body.innerText.includes('Document « Carnet AFFiNE UI » enregistré dans l’artefact scellé.')`),
      6000,
    );
    const savedMeta = await waitFor(
      () => affineEditor.list(dataDir).documents.find((doc) => doc.title === 'Carnet AFFiNE UI' && doc.blocks === 2),
      5000,
    );
    const savedDoc = savedMeta ? affineEditor.get(dataDir, savedMeta.id) : null;
    checks.editorSave = Boolean(
      savedDoc &&
        savedDoc.blocks.length === 2 &&
        savedDoc.blocks[0].type === 'paragraph' &&
        savedDoc.blocks[0].text === 'Premier paragraphe de test AFFiNE.' &&
        savedDoc.blocks[1].type === 'callout' &&
        savedDoc.blocks[1].text === 'Encadré important AFFiNE.',
    );
    check(
      checks.editorSave,
      `Enregistrement du document local en échec : ${JSON.stringify(savedDoc?.blocks || [])}.`,
    );
    await waitCheck(
      'document listé dans Documents locaux',
      () =>
        js(`document.querySelector('[aria-label="Documents locaux"]')?.innerText.includes('Carnet AFFiNE UI (2)')`),
      4000,
    );

    await clickButton('Nouveau', { marker: 'Éditeur de blocs local', exact: true });
    await waitCheck(
      'nouveau document vide',
      () =>
        js(`document.querySelector('#affine-doc-title')?.value === 'Nouveau document' &&
          document.querySelectorAll('textarea[aria-label^="Texte du bloc"]').length === 1`),
      4000,
    );
    const chipClick = await js(`(() => {
      const root = document.querySelector('[aria-label="Documents locaux"]');
      const button = [...(root?.querySelectorAll('button') || [])].find((item) =>
        item.textContent.includes('Carnet AFFiNE UI'));
      if (!button) return 'missing';
      button.click();
      return 'clicked';
    })()`);
    if (chipClick !== 'clicked') throw new Error(`Document local : ${chipClick}`);
    await waitCheck(
      'document local rechargé depuis l’artefact scellé',
      () =>
        js(`(() => {
          const title = document.querySelector('#affine-doc-title');
          const first = document.querySelector('textarea[aria-label="Texte du bloc 1"]');
          const second = document.querySelector('textarea[aria-label="Texte du bloc 2"]');
          return title?.value === 'Carnet AFFiNE UI' &&
            first?.value === 'Premier paragraphe de test AFFiNE.' &&
            second?.value === 'Encadré important AFFiNE.';
        })()`),
      5000,
    );
    checks.editorReload = true;

    await clickButton('Nouveau', { marker: 'Éditeur de blocs local', exact: true });
    await waitCheck(
      'nouveau document avant import Markdown',
      () => js(`document.querySelector('#affine-doc-title')?.value === 'Nouveau document'`),
      4000,
    );
    await clickButton('Importer du Markdown', { marker: 'Éditeur de blocs local', exact: true });
    await waitCheck(
      'champ Markdown collé visible',
      () => js(`Boolean(document.querySelector('#affine-paste-markdown'))`),
      3000,
    );
    const markdown = [
      '# Note importée AFFiNE',
      '',
      'Paragraphe importé.',
      '',
      '- élément un',
      '- élément deux',
      '',
      '> [!NOTE] Encadré importé',
    ].join('\n');
    await setField('#affine-paste-markdown', markdown);
    await clickButton('Importer le Markdown collé', { marker: 'Éditeur de blocs local', exact: true });
    await waitCheck(
      'import Markdown visible',
      () =>
        js(`document.body.innerText.includes('4 bloc(s) importé(s) depuis le Markdown') &&
          document.querySelector('#affine-doc-title')?.value === 'Note importée AFFiNE' &&
          document.querySelectorAll('textarea[aria-label^="Texte du bloc"]').length === 4`),
      5000,
    );
    const importState = await js(`(() => ({
      title: document.querySelector('#affine-doc-title')?.value,
      values: [...document.querySelectorAll('textarea[aria-label^="Texte du bloc"]')].map((item) => item.value),
    }))()`);
    const expectedBlocks = [
      'Note importée AFFiNE',
      'Paragraphe importé.',
      'élément un\nélément deux',
      'Encadré importé',
    ];
    checks.markdownImport = Boolean(
      importState.title === 'Note importée AFFiNE' &&
        importState.values.length === 4 &&
        expectedBlocks.every((value, index) => importState.values[index] === value),
    );
    check(
      checks.markdownImport,
      `Import Markdown inattendu : ${JSON.stringify(importState)}.`,
    );

    await clickButton('Exporter Markdown', { marker: 'Éditeur de blocs local', exact: true });
    await waitCheck(
      'export Markdown signalé',
      () => js(`document.body.innerText.includes('Export Markdown téléchargé.')`),
      4000,
    );
    await clickButton('Exporter HTML', { marker: 'Éditeur de blocs local', exact: true });
    await waitCheck(
      'export HTML signalé',
      () => js(`document.body.innerText.includes('Export HTML téléchargé.')`),
      4000,
    );
    await waitFor(
      () =>
        downloads.some((name) => name.endsWith('.md')) &&
        downloads.some((name) => name.endsWith('.html')),
      4000,
    );
    checks.exports = Boolean(
      downloads.some((name) => name.endsWith('.md')) &&
        downloads.some((name) => name.endsWith('.html')),
    );
    check(
      checks.exports,
      `Téléchargements Markdown/HTML non déclenchés : ${JSON.stringify(downloads)}.`,
    );

    await js(`(() => {
      window.__affinePrintCalls = 0;
      window.print = () => { window.__affinePrintCalls += 1; };
      return 'ok';
    })()`);
    await clickButton('Imprimer / PDF', { marker: 'Éditeur de blocs local', exact: true });
    await waitCheck(
      'impression PDF sollicitée',
      () =>
        js(`window.__affinePrintCalls === 1 &&
          document.body.innerText.includes('Impression ou PDF lancé depuis le dialogue du système.')`),
      4000,
    );
    checks.print = true;

    const chipBack = await js(`(() => {
      const root = document.querySelector('[aria-label="Documents locaux"]');
      const button = [...(root?.querySelectorAll('button') || [])].find((item) =>
        item.textContent.includes('Carnet AFFiNE UI'));
      if (!button) return 'missing';
      button.click();
      return 'clicked';
    })()`);
    if (chipBack !== 'clicked') throw new Error(`Document local à supprimer : ${chipBack}`);
    await waitCheck(
      'document local prêt pour suppression',
      () => js(`document.querySelector('#affine-doc-title')?.value === 'Carnet AFFiNE UI'`),
      4000,
    );
    await clickButton('Supprimer', { marker: 'Éditeur de blocs local', exact: true });
    await waitCheck(
      'suppression du document local',
      () =>
        js(`document.body.innerText.includes('Document supprimé.') &&
          document.querySelector('#affine-doc-title')?.value === 'Nouveau document'`),
      5000,
    );
    checks.editorDelete = Boolean(
      !affineEditor.list(dataDir).documents.some((doc) => doc.title === 'Carnet AFFiNE UI') &&
        !(await js(`Boolean(document.querySelector('[aria-label="Documents locaux"]'))`)),
    );
    check(checks.editorDelete, 'Suppression du document local en échec.');

    result.palette = {
      initial: initialPalette,
      affine: affinePalette,
      documents: documentsPalette,
      documentSearch: docSearchPalette,
    };
    result.docs = { editorBefore, savedBlocks: savedDoc?.blocks?.length || 0, importState };
    result.counts = {
      packItems: reviewBefore.itemCount,
      packSkills: reviewBefore.skills,
      packCommands: reviewBefore.commands,
      importedSkills: importedSkills.length,
      importedCommands: importedCommands.length,
      savedBlocks: savedDoc?.blocks?.length || 0,
      downloads: downloads.slice(),
    };
    checks.consoleErrors = consoleErrors.length === 0;
    check(consoleErrors.length === 0, `Erreurs console : ${JSON.stringify(consoleErrors)}.`);

    result.consoleErrors = consoleErrors.slice();
    result.ok = result.errors.length === 0;
    await finish(result, result.ok ? 0 : 1);
  } catch (err) {
    result.errors.push(err?.message || String(err));
    result.consoleErrors = consoleErrors.slice();
    result.ok = false;
    await finish(result, 1);
  }
});

app.on('window-all-closed', () => {
  app.quit();
});
