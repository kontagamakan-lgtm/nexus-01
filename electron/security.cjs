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

const registeredSecrets = new Set();

function addSecretValue(value) {
  const raw = typeof value === 'string' ? value.trim() : '';
  if (raw.length < 6 || raw.length > 4000) return;
  registeredSecrets.add(raw);
  try {
    const encoded = encodeURIComponent(raw);
    if (encoded !== raw && encoded.length >= 6) registeredSecrets.add(encoded);
  } catch {
    // Valeur non encodable : la forme brute reste enregistrée.
  }
}

/** Enregistre des valeurs de clés configurées pour les masquer dans tout texte. */
function registerSecrets(...values) {
  for (const value of values) {
    if (Array.isArray(value)) {
      for (const item of value) addSecretValue(item);
    } else {
      addSecretValue(value);
    }
  }
  return registeredSecrets.size;
}

/** Enregistre les clés présentes dans les réglages (principale, fournisseurs, Magnitude). */
function syncSecrets(settings = {}) {
  if (!settings || typeof settings !== 'object') return registeredSecrets.size;
  addSecretValue(settings.apiKey);
  addSecretValue(settings.magnitudeRemoteKey);
  if (Array.isArray(settings.providers)) {
    for (const row of settings.providers) {
      if (row && typeof row === 'object') addSecretValue(row.apiKey);
    }
  }
  return registeredSecrets.size;
}

function clearSecrets() {
  registeredSecrets.clear();
  return 0;
}

function redactExtra(text) {
  let out = String(text ?? '');
  // Paramètres d’URL sensibles : key/sig, jetons AWS et Google.
  out = out.replace(/([?&](?:key|sig|signature|api[_-]?key|apikey|access[_-]?token|token|password|secret|X-Amz-(?:Signature|Credential|Security-Token)|X-Goog-(?:Signature|Credential|Api-Key))=)[^&#\s"'<>]*/gi, '$1[MASQUÉ:paramètre]');
  // Signatures AWS SigV4 (en-tête Authorization ou chaîne).
  out = out.replace(/\bAWS4-HMAC-SHA256\s+[^\r\n"']{8,}/gi, 'AWS4-HMAC-SHA256 [MASQUÉ:signature]');
  // En-têtes d’autorisation autres que Bearer.
  out = out.replace(/\b(Authorization\s*[:=]\s*["']?)(Basic|Digest|AWS4-HMAC-SHA256|Token|ApiKey|SSWS|OAuth)\s+[^\s"',;]{4,}/gi, '$1[MASQUÉ:autorisation]');
  out = out.replace(/\b(Authorization\s*[:=]\s*["']?)(?!Bearer\b)(?!\[MASQUÉ)([\w.~+/=-]{12,})/gi, '$1[MASQUÉ:autorisation]');
  // Jetons vck_ et signatures hexadécimales explicites.
  out = out.replace(/\bvck_[A-Za-z0-9_-]{8,}\b/g, '[MASQUÉ:jeton]');
  out = out.replace(/\b((?:signature|x-amz-signature|x-goog-signature|sig)\s*[=:]\s*["']?)[0-9a-f]{16,}\b/gi, '$1[MASQUÉ:signature]');
  // Valeurs des clés configurées (les plus longues d’abord).
  const values = [...registeredSecrets].sort((a, b) => b.length - a.length);
  for (const secret of values) {
    if (!secret) continue;
    out = out.split(secret).join('[MASQUÉ:clé configurée]');
  }
  return out;
}

function redactText(value) {
  return redactExtra(redactBase(value));
}

function redactBase(value) {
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

module.exports = { MASK, isSecretKey, redactText, redactValue, maskSecret, safePreview, registerSecrets, syncSecrets, clearSecrets };
