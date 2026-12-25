/**
 * Contrôle Electron réel du visualiseur 3D local.
 * Ouvre le Journal avec le vrai preload et le vrai backend, charge un petit GLB local,
 * vérifie le rendu WebGL 2 réel, puis contrôle l’absence d’erreur.
 * Aucun appel externe et aucun fichier utilisateur ne sont utilisés.
 */
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { app, BrowserWindow } = require('electron');

const baseDir = fs.mkdtempSync(path.join(os.tmpdir(), 'nexus-viewer-webgl-'));
const userDataDir = path.join(baseDir, 'user-data');
const dataDir = path.join(baseDir, 'data');
const documentsDir = path.join(baseDir, 'documents');
for (const dir of [userDataDir, dataDir, documentsDir]) {
  fs.mkdirSync(dir, { recursive: true });
}
app.setPath('userData', userDataDir);
try {
  app.setPath('documents', documentsDir);
} catch {
  /* chemin système non modifiable */
}
// Garde WebGL actif, y compris le repli logiciel SwiftShader sur un runner sans carte graphique.
app.commandLine.appendSwitch('no-sandbox');
app.commandLine.appendSwitch('ignore-gpu-blocklist');
app.commandLine.appendSwitch('enable-webgl');
app.commandLine.appendSwitch('enable-unsafe-swiftshader');
app.commandLine.appendSwitch('disable-features', 'CalculateNativeWinOcclusion');

const store = require('../electron/store.cjs');
const ipc = require('../electron/ipc.cjs');
const artifacts = require('../electron/artifacts.cjs');
const scultaLibrary = require('../electron/sculta-library.cjs');
const { createRealCrypto } = require('./e2e-crypto.cjs');

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
let win = null;

function wrapGlb(json, bin) {
  const jsonRaw = Buffer.from(JSON.stringify(json), 'utf8');
  const jsonChunk = Buffer.concat([jsonRaw, Buffer.alloc((4 - (jsonRaw.length % 4)) % 4, 0x20)]);
  const binChunk = Buffer.concat([bin, Buffer.alloc((4 - (bin.length % 4)) % 4)]);
  const total = 12 + 8 + jsonChunk.length + 8 + binChunk.length;
  const header = Buffer.alloc(12);
  header.write('glTF', 0, 'ascii');
  header.writeUInt32LE(2, 4);
  header.writeUInt32LE(total, 8);
  const jsonHeader = Buffer.alloc(8);
  jsonHeader.writeUInt32LE(jsonChunk.length, 0);
  jsonHeader.writeUInt32LE(0x4e4f534a, 4);
  const binHeader = Buffer.alloc(8);
  binHeader.writeUInt32LE(binChunk.length, 0);
  binHeader.writeUInt32LE(0x004e4942, 4);
  return Buffer.concat([header, jsonHeader, jsonChunk, binHeader, binChunk]);
}

/** Petit GLB glTF 2 valide : un triangle coloré, sans ressource externe. */
function buildTriangleGlb() {
  const positions = new Float32Array([0, 0, 0, 1, 0, 0, 0, 1, 0]);
  const indices = new Uint16Array([0, 1, 2]);
  const posBuf = Buffer.from(positions.buffer);
  const idxBuf = Buffer.from(indices.buffer);
  const bin = Buffer.alloc(Math.ceil((posBuf.length + idxBuf.length) / 4) * 4);
  posBuf.copy(bin, 0);
  idxBuf.copy(bin, posBuf.length);
  return wrapGlb(
    {
      asset: { version: '2.0' },
      scene: 0,
      scenes: [{ nodes: [0] }],
      nodes: [{ mesh: 0, name: 'petit-triangle' }],
      meshes: [{
        primitives: [{ attributes: { POSITION: 0 }, indices: 1, material: 0, mode: 4 }],
      }],
      materials: [{
        pbrMetallicRoughness: { baseColorFactor: [0.1, 0.7, 0.9, 1], metallicFactor: 0.1, roughnessFactor: 0.6 },
      }],
      accessors: [
        { bufferView: 0, componentType: 5126, count: 3, type: 'VEC3', min: [0, 0, 0], max: [1, 1, 0] },
        { bufferView: 1, componentType: 5123, count: 3, type: 'SCALAR' },
      ],
      bufferViews: [
        { buffer: 0, byteOffset: 0, byteLength: posBuf.length, target: 34962 },
        { buffer: 0, byteOffset: posBuf.length, byteLength: idxBuf.length, target: 34963 },
      ],
      buffers: [{ byteLength: bin.length }],
    },
    bin,
  );
}

function cleanup() {
  try {
    if (win && !win.isDestroyed()) win.destroy();
  } catch {
    /* fenêtre déjà fermée */
  }
  try {
    fs.chmodSync(path.join(dataDir, 'nexus.db'), 0o666);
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
  process.stdout.write(`VIEWER_WEBGL ${JSON.stringify(result)}\n`, () => app.exit(code));
}

app.whenReady().then(async () => {
  const result = { ok: false, checks: {}, render: {}, errors: [] };
  const checks = result.checks;
  const check = (condition, message) => {
    if (!condition) result.errors.push(message);
    return Boolean(condition);
  };
  const pageErrors = [];
  const consoleErrors = [];

  try {
    const { encrypt, decrypt } = createRealCrypto('viewer-webgl');
    await store.init({ dir: dataDir, encrypt, decrypt });
    const artifactsState = await artifacts.init({ dir: dataDir, encrypt, decrypt });
    if (!artifactsState.ok) throw new Error('Chiffrement des artefacts indisponible.');
    store.saveSettings({
      baseUrl: 'https://api.openai.com/v1',
      apiKey: 'cle-de-test',
      onboardingDone: true,
      obsidianEnabled: false,
      evolutionEnabled: false,
      autonomyMode: false,
      scultaEnabled: false,
      notifyDesktop: false,
      scultaUnit: 'mm',
    });

    const glb = buildTriangleGlb();
    scultaLibrary.record(dataDir, {
      title: 'Petit triangle GLB',
      format: 'glb',
      path: 'petit-triangle.glb',
    });

    ipc.register({
      app,
      openLog: async () => true,
      exportData: async () => ({ file: '' }),
      importData: async () => ({ canceled: true }),
      services: {
        dataDir,
        approval: { listPending: () => [], settle: () => true },
        notifier: { list: () => [] },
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
    win.webContents.on('render-process-gone', (_event, details) => {
      pageErrors.push(`processus de rendu arrêté : ${details?.reason || 'inconnu'}`);
    });
    win.webContents.on('did-fail-load', (_event, code, description) => {
      pageErrors.push(`chargement échoué : ${code} ${description}`);
    });

    await win.loadFile(path.join(__dirname, '..', 'dist', 'index.html'), { hash: '/journal' });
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
      if (!(await waitFor(fn, timeoutMs))) throw new Error(`Délai dépassé : ${label}`);
    }

    await waitCheck('Journal chargé', () => js(`(() => {
      const text = document.body.innerText;
      return document.querySelector('header h1')?.textContent.includes('Journal de bord')
        && text.includes('Petit triangle GLB')
        && Boolean([...document.querySelectorAll('button')].find((item) =>
          item.textContent.includes('Ouvrir le visualiseur 3D') && !item.disabled,
        ));
    })()`), 20000);

    const opened = await js(`(() => {
      const row = [...document.querySelectorAll('li')].find((item) =>
        item.textContent.includes('Petit triangle GLB'),
      );
      const button = row?.querySelector('button') || [...document.querySelectorAll('button')]
        .find((item) => item.textContent.includes('Ouvrir le visualiseur 3D'));
      if (!button || button.disabled) return false;
      button.click();
      return true;
    })()`);
    checks.viewerOpened = opened;
    check(opened, 'Le visualiseur 3D n’a pas pu être ouvert depuis le Journal.');
    await waitCheck('visualiseur prêt à charger', () => js(`Boolean(document.querySelector('#journal-viewer-file'))`));

    const loadInput = await js(`(() => {
      const input = document.querySelector('#journal-viewer-file');
      if (!input) return { ok: false };
      const binary = atob(${JSON.stringify(glb.toString('base64'))});
      const bytes = new Uint8Array(binary.length);
      for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
      const file = new File([bytes], 'petit-triangle.glb', { type: 'model/gltf-binary' });
      const transfer = new DataTransfer();
      transfer.items.add(file);
      input.files = transfer.files;
      const files = input.files.length;
      input.dispatchEvent(new Event('change', { bubbles: true }));
      return { ok: true, size: file.size, files };
    })()`);
    checks.glbLoaded = Boolean(loadInput?.ok && loadInput.files === 1 && loadInput.size === glb.length);
    check(checks.glbLoaded, `Le petit GLB n’a pas été chargé dans le visualiseur : ${JSON.stringify(loadInput)}`);

    await waitCheck('rendu WebGL 2 prêt', () => js(`(() => {
      const viewer = document.querySelector('#journal-viewer');
      const canvas = viewer?.querySelector('[data-viewer-canvas-host] canvas');
      const text = viewer?.innerText || '';
      return Boolean(viewer && canvas)
        && viewer.getAttribute('data-viewer-status') === 'ready'
        && viewer.getAttribute('data-viewer-engine') === 'webgl'
        && canvas.width > 0 && canvas.height > 0
        && !viewer.querySelector('[data-viewer-fallback="webgl2"], [data-viewer-fallback="error"]')
        && !viewer.querySelector('[role="alert"]')
        && text.includes('Moteur actif : WebGLRenderer WebGL 2')
        && text.includes('petit-triangle.glb');
    })()`), 30000);

    const context = await js(`(() => {
      const viewer = document.querySelector('#journal-viewer');
      const canvas = viewer?.querySelector('[data-viewer-canvas-host] canvas');
      const gl = canvas?.getContext('webgl2');
      return Boolean(gl && !gl.isContextLost() && gl.constructor.name === 'WebGL2RenderingContext');
    })()`);
    checks.webgl2Context = context;
    check(context, 'Le visualiseur n’utilise pas un contexte WebGL 2 actif.');

    // Laisse le moteur dessiner au moins deux images, puis vérifie le canevas réel.
    await js(`document.querySelector('#journal-viewer')?.scrollIntoView({ block: 'center' })`);
    await sleep(350);
    await js(`new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve(true))))`);
    win.webContents.invalidate();
    await sleep(300);
    const rect = await js(`(() => {
      const canvas = document.querySelector('#journal-viewer [data-viewer-canvas-host] canvas');
      if (!canvas) return null;
      const r = canvas.getBoundingClientRect();
      return { x: Math.round(r.left), y: Math.round(r.top), width: Math.round(r.width), height: Math.round(r.height) };
    })()`);
    if (!rect || rect.width <= 0 || rect.height <= 0) {
      check(false, `Canevas WebGL sans zone visible : ${JSON.stringify(rect)}`);
    } else {
      const image = await win.webContents.capturePage(rect);
      const bitmap = image.toBitmap();
      const total = Math.floor(bitmap.length / 4);
      let bright = 0;
      let colored = 0;
      for (let i = 0; i + 3 < bitmap.length; i += 4) {
        const b = bitmap[i];
        const g = bitmap[i + 1];
        const r = bitmap[i + 2];
        if (0.0722 * b + 0.7152 * g + 0.2126 * r > 28) bright += 1;
        if (Math.max(r, g, b) - Math.min(r, g, b) > 18) colored += 1;
      }
      const brightFraction = total > 0 ? bright / total : 0;
      const coloredFraction = total > 0 ? colored / total : 0;
      result.render = {
        bitmapWidth: image.getSize().width,
        bitmapHeight: image.getSize().height,
        brightPixels: bright,
        coloredPixels: colored,
        totalPixels: total,
        brightFraction: Number(brightFraction.toFixed(5)),
        coloredFraction: Number(coloredFraction.toFixed(5)),
      };
      checks.renderedFrame = total > 0 && brightFraction > 0.002 && coloredFraction > 0.001;
      check(
        checks.renderedFrame,
        `Le canevas WebGL ne montre pas le modèle dessiné (pixels clairs ${brightFraction.toFixed(5)}, colorés ${coloredFraction.toFixed(5)}).`,
      );
    }

    await sleep(450);
    checks.noErrors = consoleErrors.length === 0 && pageErrors.length === 0;
    check(checks.noErrors, `Erreurs détectées : ${JSON.stringify([...consoleErrors, ...pageErrors])}`);
    result.ok = result.errors.length === 0;
    await finish(result, result.ok ? 0 : 1);
  } catch (err) {
    result.errors.push(err && err.message ? err.message : String(err));
    result.ok = false;
    await finish(result, 1);
  }
});

app.on('window-all-closed', () => app.quit());
