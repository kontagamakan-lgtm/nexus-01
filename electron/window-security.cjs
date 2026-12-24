const HTTP_URL = /^https?:\/\/[^\s<>"']+$/i;
const MAILTO_URL = /^mailto:[^\s<>"']+$/i;

function hasControlCharacter(value) {
  for (let index = 0; index < value.length; index += 1) {
    const code = value.charCodeAt(index);
    if (code < 32 || code === 127) return true;
  }
  return false;
}

function isSafeExternalUrl(url) {
  if (typeof url !== 'string' || hasControlCharacter(url)) return false;
  return HTTP_URL.test(url) || MAILTO_URL.test(url);
}

function openExternalAllowed(url, shellImpl) {
  if (!isSafeExternalUrl(url) || !shellImpl || typeof shellImpl.openExternal !== 'function') {
    return false;
  }
  try {
    shellImpl.openExternal(url);
    return true;
  } catch {
    return false;
  }
}

function contentSecurityPolicy(options = {}) {
  const devUrl = options.devUrl || '';
  const scriptSrc = devUrl
    ? "script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval'"
    : "script-src 'self' 'wasm-unsafe-eval'";
  const connectSrc = devUrl
    ? "connect-src 'self' https: http://127.0.0.1:* ws://127.0.0.1:*"
    : "connect-src 'none'";
  return [
    "default-src 'self'",
    scriptSrc,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data:",
    "font-src 'self' data:",
    "worker-src 'self' blob:",
    connectSrc,
    "object-src 'none'",
    "base-uri 'none'",
    "form-action 'none'",
    "frame-ancestors 'none'",
  ].join('; ');
}

function microphoneAllowed(value) {
  if (typeof value === 'function') {
    try {
      return value() === true;
    } catch {
      return false;
    }
  }
  return value === true;
}

function permissionsPolicy(options = {}) {
  const microphone = microphoneAllowed(options.allowMicrophone) ? 'microphone=(self)' : 'microphone=()';
  return `camera=(), ${microphone}, geolocation=(), payment=(), usb=(), serial=(), bluetooth=()`;
}

function securityHeaders(options = {}) {
  return {
    'Content-Security-Policy': [contentSecurityPolicy(options)],
    'X-Content-Type-Options': ['nosniff'],
    'Referrer-Policy': ['no-referrer'],
    'Permissions-Policy': [permissionsPolicy(options)],
  };
}

function applyResponseSecurity(sessionImpl, options = {}) {
  if (!sessionImpl || !sessionImpl.webRequest || typeof sessionImpl.webRequest.onHeadersReceived !== 'function') {
    return false;
  }
  sessionImpl.webRequest.onHeadersReceived((details, callback) => {
    callback({
      responseHeaders: {
        ...(details && details.responseHeaders ? details.responseHeaders : {}),
        ...securityHeaders(options),
      },
    });
  });
  return true;
}

function hardenSession(sessionImpl) {
  if (!sessionImpl) return false;
  if (typeof sessionImpl.setPermissionRequestHandler === 'function') {
    sessionImpl.setPermissionRequestHandler((_webContents, _permission, callback) => callback(false));
  }
  if (typeof sessionImpl.setPermissionCheckHandler === 'function') {
    sessionImpl.setPermissionCheckHandler(() => false);
  }
  if (typeof sessionImpl.setDevicePermissionHandler === 'function') {
    sessionImpl.setDevicePermissionHandler(() => false);
  }
  if (typeof sessionImpl.setBluetoothPairingHandler === 'function') {
    sessionImpl.setBluetoothPairingHandler((_details, callback) => callback({ confirmed: false }));
  }
  if (typeof sessionImpl.setDisplayMediaRequestHandler === 'function') {
    sessionImpl.setDisplayMediaRequestHandler((_request, callback) => callback({}));
  }
  return true;
}

function blockWebview(event) {
  if (event && typeof event.preventDefault === 'function') event.preventDefault();
}

function permissionAllowed(permission, details, allowMicrophone) {
  if (!microphoneAllowed(allowMicrophone)) return false;
  if (permission === 'media' || permission === 'microphone' || permission === 'audioCapture') {
    const types = details && Array.isArray(details.mediaTypes) ? details.mediaTypes : null;
    if (types && types.some((type) => type && type !== 'audio')) return false;
    return true;
  }
  return false;
}

/** Autorise uniquement le microphone (dictée locale), après hardenSession, si le réglage l’autorise. */
function allowMicrophoneSession(sessionImpl, options = {}) {
  if (!sessionImpl || typeof sessionImpl !== 'object') return false;
  const allowMicrophone = options.allowMicrophone;
  if (typeof sessionImpl.setPermissionRequestHandler === 'function') {
    sessionImpl.setPermissionRequestHandler((_webContents, permission, callback, details) => {
      const allowed = permissionAllowed(permission, details, allowMicrophone);
      if (typeof callback === 'function') callback(allowed);
    });
  }
  if (typeof sessionImpl.setPermissionCheckHandler === 'function') {
    sessionImpl.setPermissionCheckHandler((_webContents, permission, _origin, details) => permissionAllowed(permission, details, allowMicrophone));
  }
  return true;
}

function hardenWebContents(contents) {
  if (!contents || typeof contents !== 'object') return false;
  if (typeof contents.on === 'function') contents.on('will-attach-webview', blockWebview);
  if (typeof contents.setWindowOpenHandler === 'function') {
    contents.setWindowOpenHandler(() => ({ action: 'deny' }));
  }
  return true;
}

function hardenNavigation(win, shellImpl) {
  if (!win || !win.webContents) return false;
  const contents = win.webContents;
  if (typeof contents.setWindowOpenHandler === 'function') {
    contents.setWindowOpenHandler(({ url }) => {
      openExternalAllowed(url, shellImpl);
      return { action: 'deny' };
    });
  }
  if (typeof contents.on === 'function') {
    contents.on('will-navigate', (event, url) => {
      const current = typeof contents.getURL === 'function' ? contents.getURL() : '';
      if (url !== current) {
        blockWebview(event);
        openExternalAllowed(url, shellImpl);
      }
    });
    contents.on('will-attach-webview', blockWebview);
  }
  return true;
}

module.exports = {
  isSafeExternalUrl,
  openExternalAllowed,
  contentSecurityPolicy,
  securityHeaders,
  applyResponseSecurity,
  hardenSession,
  allowMicrophoneSession,
  hardenWebContents,
  hardenNavigation,
};
