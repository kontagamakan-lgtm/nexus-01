const path = require('node:path');
const { fileURLToPath } = require('node:url');

const DIST_INDEX = path.resolve(__dirname, '..', 'dist', 'index.html');

function samePath(left, right) {
  return process.platform === 'win32'
    ? left.toLowerCase() === right.toLowerCase()
    : left === right;
}

/** Verifie que l'appel IPC vient de la frame principale de l'interface de l'application. */
function isTrustedIpcFrame(event, options = {}) {
  const frame = event && event.senderFrame;
  if (!frame || typeof frame.url !== 'string' || !frame.url) return false;
  if (typeof frame.isDestroyed === 'function' && frame.isDestroyed()) return false;
  if (frame.parent) return false;
  const sender = event.sender;
  if (sender && sender.mainFrame && frame !== sender.mainFrame) return false;
  let url;
  try {
    url = new URL(frame.url);
  } catch {
    return false;
  }
  if (url.protocol === 'file:') {
    try {
      const clean = new URL(url.href);
      clean.hash = '';
      clean.search = '';
      const target = path.resolve(fileURLToPath(clean));
      const expected = path.resolve(options.distIndex || DIST_INDEX);
      return samePath(target, expected);
    } catch {
      return false;
    }
  }
  if (options.devUrl && (url.protocol === 'http:' || url.protocol === 'https:')) {
    try {
      return url.origin === new URL(options.devUrl).origin;
    } catch {
      return false;
    }
  }
  return false;
}

module.exports = { isTrustedIpcFrame, DIST_INDEX };
