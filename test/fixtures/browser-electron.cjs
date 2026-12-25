const { app, BrowserWindow } = require('electron');
const crypto = require('node:crypto');
const artifacts = require('../../electron/artifacts.cjs');
const { createApproval } = require('../../electron/approval.cjs');
const { createToolbox } = require('../../electron/tools.cjs');

app.disableHardwareAcceleration();
app.commandLine.appendSwitch('disable-gpu');
app.commandLine.appendSwitch('no-sandbox');
app.commandLine.appendSwitch('disable-features', 'CalculateNativeWinOcclusion');

function realCrypto() {
  const key = crypto.randomBytes(32);
  return {
    async encrypt(value) {
      const iv = crypto.randomBytes(12);
      const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
      const ciphertext = Buffer.concat([cipher.update(String(value), 'utf8'), cipher.final()]);
      return ['fx', iv.toString('base64'), cipher.getAuthTag().toString('base64'), ciphertext.toString('base64')].join('.');
    },
    async decrypt(value) {
      const parts = String(value).split('.');
      if (parts.length !== 4 || parts[0] !== 'fx') throw new Error('Format chiffré inconnu.');
      const decipher = crypto.createDecipheriv('aes-256-gcm', key, Buffer.from(parts[1], 'base64'));
      decipher.setAuthTag(Buffer.from(parts[2], 'base64'));
      return Buffer.concat([decipher.update(Buffer.from(parts[3], 'base64')), decipher.final()]).toString('utf8');
    },
  };
}

app.whenReady().then(async () => {
  let toolbox = null;
  try {
    const payload = JSON.parse(process.env.NEXUS_BROWSER_CASE || '{}');
    const bridge = realCrypto();
    await artifacts.init({ dir: payload.dataDir, encrypt: bridge.encrypt, decrypt: bridge.decrypt });
    const settings = payload.settings;
    toolbox = createToolbox({
      dataDir: payload.dataDir,
      settings,
      approval: createApproval({ autoApprove: () => true }),
      BrowserWindow,
    });
    const out = {};
    out.opened = await toolbox.execute('browser_open', { url: payload.url });
    out.text = await toolbox.execute('browser_text', {});
    out.links = await toolbox.execute('browser_extract_links', {});
    out.filled = await toolbox.execute('browser_fill_form', { selector: '#q', value: 'pommes' });
    out.shot = await toolbox.execute('browser_screenshot', {});
    try {
      await toolbox.execute('browser_open', { url: 'https://evil.test/' });
      out.blocked = '';
    } catch (err) {
      out.blocked = String(err && err.message ? err.message : err);
    }
    out.closed = await toolbox.execute('browser_close', {});
    out.status = await toolbox.execute('browser_status', {});
    process.stdout.write(`\nNEXUS_BROWSER_RESULT:${JSON.stringify(out)}\n`);
    toolbox.close();
    artifacts.reset();
    app.exit(0);
  } catch (err) {
    try {
      if (toolbox) toolbox.close();
    } catch {
      // Fenêtre déjà fermée.
    }
    process.stderr.write(`NEXUS_BROWSER_ERROR:${String(err && err.stack ? err.stack : err)}\n`);
    app.exit(1);
  }
});
