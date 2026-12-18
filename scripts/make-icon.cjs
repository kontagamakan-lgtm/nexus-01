/**
 * Régénère build/icon.png et build/icon.ico depuis public/favicon.svg.
 * Lancer avec : npm run icon
 * Electron rend le SVG aux tailles utiles, puis le script assemble le fichier ICO.
 */
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { app, BrowserWindow } = require('electron');

const ROOT = path.resolve(__dirname, '..');
const SVG_FILE = path.join(ROOT, 'public', 'favicon.svg');
const BUILD_DIR = path.join(ROOT, 'build');
const PNG_FILE = path.join(BUILD_DIR, 'icon.png');
const ICO_FILE = path.join(BUILD_DIR, 'icon.ico');
const SIZES = [16, 24, 32, 48, 64, 128, 256];

const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'nexus-icon-'));
app.setPath('userData', tempDir);
app.disableHardwareAcceleration();

function buildIco(frames) {
  const header = Buffer.alloc(6);
  header.writeUInt16LE(0, 0);
  header.writeUInt16LE(1, 2);
  header.writeUInt16LE(frames.length, 4);

  const entries = Buffer.alloc(16 * frames.length);
  let offset = header.length + entries.length;
  frames.forEach(({ size, png }, index) => {
    const at = index * 16;
    entries.writeUInt8(size >= 256 ? 0 : size, at);
    entries.writeUInt8(size >= 256 ? 0 : size, at + 1);
    entries.writeUInt8(0, at + 2);
    entries.writeUInt8(0, at + 3);
    entries.writeUInt16LE(1, at + 4);
    entries.writeUInt16LE(32, at + 6);
    entries.writeUInt32LE(png.length, at + 8);
    entries.writeUInt32LE(offset, at + 12);
    offset += png.length;
  });

  return Buffer.concat([header, entries, ...frames.map((frame) => frame.png)]);
}

async function renderPng(win, svg, size) {
  const sized = svg.replace('<svg ', `<svg width="${size}" height="${size}" `);
  const url = `data:image/svg+xml;base64,${Buffer.from(sized).toString('base64')}`;
  const base64 = await win.webContents.executeJavaScript(
    `new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        canvas.width = ${size};
        canvas.height = ${size};
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, ${size}, ${size});
        resolve(canvas.toDataURL('image/png').split(',')[1]);
      };
      img.onerror = () => reject(new Error('favicon.svg illisible'));
      img.src = ${JSON.stringify(url)};
    })`,
  );
  return Buffer.from(base64, 'base64');
}

app
  .whenReady()
  .then(async () => {
    const svg = fs.readFileSync(SVG_FILE, 'utf8');
    const win = new BrowserWindow({
      show: false,
      width: 300,
      height: 300,
      webPreferences: { sandbox: true, contextIsolation: true, nodeIntegration: false },
    });
    await win.loadURL('about:blank');
    const frames = [];
    for (const size of SIZES) {
      frames.push({ size, png: await renderPng(win, svg, size) });
    }
    fs.mkdirSync(BUILD_DIR, { recursive: true });
    fs.writeFileSync(PNG_FILE, frames[frames.length - 1].png);
    fs.writeFileSync(ICO_FILE, buildIco(frames));
    win.destroy();
    console.log(`ICON ok : ${path.relative(ROOT, ICO_FILE)} et ${path.relative(ROOT, PNG_FILE)} depuis public/favicon.svg`);
  })
  .then(() => {
    try {
      fs.rmSync(tempDir, { recursive: true, force: true });
    } catch {
      /* dossier temporaire déjà libéré */
    }
    app.exit(0);
  })
  .catch((error) => {
    console.error('ICON échec :', error?.message || error);
    app.exit(1);
  });
