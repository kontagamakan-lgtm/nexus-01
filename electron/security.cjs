const MASK = '[MASQUÉ]';

const SECRET_KEYS = new Set([
  'password', 'passwd', 'pwd', 'pass', 'motdepasse', 'secret', 'clientsecret',
  'appsecret', 'token', 'accesstoken', 'refreshtoken', 'idtoken', 'bearer',
  'authorization', 'auth', 'authheader', 'proxyauthorization', 'apikey',
  'xapikey', 'privatekey', 'cookie', 'setcookie', 'totpsecret', 'sessionid',
  'credential', 'credentials', 'newpassword', 'masterpassword',
]);

function normalizeKey(key) {
  return String(key || '').toLowerCase().replace(/[^a-z0-9]/g, '');
}

function isSecretKey(key) {
  const raw = String(key || '').trim();
  // Toute variable d’environnement Infisical est traitée comme sensible.
  if (/^infisical[_-]/i.test(raw)) return true;
  const clean = normalizeKey(key);
  if (!clean) return false;
  if (SECRET_KEYS.has(clean)) return true;
  return /(secret|password|token|apikey|privatekey|cookie)/.test(clean);
}

function redactText(value) {
  let text = typeof value === 'string' ? value : String(value ?? '');
  if (text.length > 400000) text = `${text.slice(0, 400000)}…`;
  text = text.replace(
    /-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]{0,20000}?-----END [A-Z ]*PRIVATE KEY-----/g,
    '[MASQUÉ:clé privée]',
  );
  text = text.replace(/(https?:\/\/[^:\s/@]+:)[^@\s/]+@/gi, '$1[MASQUÉ:mot de passe]@');
  // Jetons Infisical st.<id>.<secret> et variables d’environnement INFISICAL_*.
  text = text.replace(/\bst\.[A-Za-z0-9_-]{1,}\.[A-Za-z0-9_-]{4,}\b/g, '[MASQUÉ:jeton Infisical]');
  text = text.replace(/(\bINFISICAL_[A-Z0-9_]+)(["']?\s*[=:]\s*["']?)(?!\[MASQU)[^\s"',;}]+/gi, '$1$2[MASQUÉ:secret]');
  text = text.replace(/\b(Bearer\s+)[A-Za-z0-9._~+/=-]{8,}/gi, '$1[MASQUÉ:jeton]');
  text = text.replace(/\b(Bearer\s+)\[MASQUÉ:jeton Infisical\]/gi, '$1[MASQUÉ:jeton Infisical]');
  text = text.replace(/\beyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{5,}\b/g, '[MASQUÉ:jeton]');
  text = text.replace(/\bsk-(?:proj-)?[A-Za-z0-9_-]{12,}\b/g, '[MASQUÉ:clé API]');
  text = text.replace(/\b(?:ghp|gho|ghu|ghs|github_pat)_[A-Za-z0-9_]{12,}\b/g, '[MASQUÉ:jeton]');
  text = text.replace(/\b(?:xox[baprs]-)[A-Za-z0-9-]{10,}\b/g, '[MASQUÉ:jeton]');
  text = text.replace(/\bAIza[0-9A-Za-z_-]{20,}\b/g, '[MASQUÉ:clé API]');
  text = text.replace(/\bAKIA[0-9A-Z]{16}\b/g, '[MASQUÉ:clé API]');
  text = text.replace(
    /((?:api[_-]?key|access[_-]?token|refresh[_-]?token|token|secret|password|passwd|pwd)\s*[=:]\s*["']?)([^\s&"',;]{4,})/gi,
    '$1[MASQUÉ:secret]',
  );
  return text;
}

function redactValue(value, depth = 0) {
  if (depth > 6) return '[tronqué]';
  if (typeof value === 'string') return redactText(value);
  if (typeof value === 'number' || typeof value === 'boolean' || value === null || value === undefined) {
    return value;
  }
  if (Array.isArray(value)) {
    return value.slice(0, 100).map((item) => redactValue(item, depth + 1));
  }
  if (typeof value === 'object') {
    if (value instanceof Error) return redactText(value.message);
    const out = {};
    let count = 0;
    for (const [key, inner] of Object.entries(value)) {
      count += 1;
      if (count > 120) {
        out.__tronque = true;
        break;
      }
      out[key] = isSecretKey(key) ? MASK : redactValue(inner, depth + 1);
    }
    return out;
  }
  return value;
}

function maskSecret(value) {
  const text = String(value ?? '');
  if (!text) return '';
  return '••••••••';
}

function safePreview(value, maxChars = 300) {
  return redactText(typeof value === 'string' ? value : JSON.stringify(redactValue(value)))
    .replace(/\s+/g, ' ')
    .slice(0, maxChars);
}

module.exports = { MASK, isSecretKey, redactText, redactValue, maskSecret, safePreview };
