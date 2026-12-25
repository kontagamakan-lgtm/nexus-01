/**
 * Synchronisation manuelle Telegram → cerveau Obsidian.
 * Connexion avec un compte personnel (MTProto via teleproto), lecture seule
 * d'un canal choisi, copie des notes Markdown/TXT/JSON dans un sous-dossier
 * du vault. Aucun secret n'est renvoyé à l'interface ni exposé aux modèles.
 */
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { ValidationError } = require('./errors.cjs');
const artifacts = require('./artifacts.cjs');

const CONFIG_FILE = 'telegram-brain.json';
const DEFAULT_FOLDER = '03_Telegram';
const MAX_MESSAGES = 200;
const MAX_FILE_BYTES = 10 * 1024 * 1024;
const ALLOWED_EXT = new Set(['.md', '.markdown', '.txt', '.json']);

function defaultConfig() {
  return {
    version: 1,
    apiId: 0,
    apiHash: '',
    phone: '',
    session: '',
    accountName: '',
    channel: '',
    folder: DEFAULT_FOLDER,
    autoSync: 'off',
    autoSyncInterval: 60,
    ignoredIds: [],
    lastSyncAt: '',
    lastMessageId: 0,
    lastError: '',
    syncedFiles: 0,
    syncedBytes: 0,
  };
}

function normalizeStoredConfig(raw) {
  const base = defaultConfig();
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return base;
  return {
    ...base,
    apiId: Number.isInteger(Number(raw.apiId)) && Number(raw.apiId) > 0 ? Number(raw.apiId) : 0,
    apiHash: typeof raw.apiHash === 'string' ? raw.apiHash.slice(0, 64) : '',
    phone: typeof raw.phone === 'string' ? raw.phone.slice(0, 32) : '',
    session: typeof raw.session === 'string' ? raw.session.slice(0, 20000) : '',
    accountName: typeof raw.accountName === 'string' ? raw.accountName.slice(0, 120) : '',
    channel: normalizeChannel(raw.channel || ''),
    folder: safeStoredFolder(raw.folder),
    autoSync: normalizeAutoSyncMode(raw.autoSync),
    autoSyncInterval: normalizeAutoSyncInterval(raw.autoSyncInterval),
    ignoredIds: normalizeIgnoredIds(raw.ignoredIds),
    lastSyncAt: typeof raw.lastSyncAt === 'string' ? raw.lastSyncAt.slice(0, 40) : '',
    lastMessageId: Number.isSafeInteger(Number(raw.lastMessageId)) ? Math.max(0, Number(raw.lastMessageId)) : 0,
    lastError: typeof raw.lastError === 'string' ? raw.lastError.slice(0, 240) : '',
    syncedFiles: Number.isFinite(Number(raw.syncedFiles)) ? Math.max(0, Math.floor(Number(raw.syncedFiles))) : 0,
    syncedBytes: Number.isFinite(Number(raw.syncedBytes)) ? Math.max(0, Math.floor(Number(raw.syncedBytes))) : 0,
  };
}

function normalizeIgnoredIds(value) {
  if (!Array.isArray(value)) return [];
  const ids = [];
  for (const item of value) {
    const id = Number(item);
    if (Number.isSafeInteger(id) && id > 0 && !ids.includes(id)) ids.push(id);
  }
  return ids.slice(-500);
}

function normalizeAutoSyncMode(value) {
  return value === 'startup' || value === 'interval' ? value : 'off';
}

function normalizeAutoSyncInterval(value) {
  const minutes = Number(value);
  if (!Number.isFinite(minutes)) return 60;
  return Math.min(1440, Math.max(5, Math.round(minutes)));
}

function safeStoredFolder(value) {
  try {
    return normalizeFolder(value || DEFAULT_FOLDER);
  } catch {
    return DEFAULT_FOLDER;
  }
}

function hasControlChars(value) {
  const text = String(value ?? '');
  for (let index = 0; index < text.length; index += 1) {
    const code = text.charCodeAt(index);
    if (code < 32 || code === 127) return true;
  }
  return false;
}

function normalizeFolder(value) {
  const raw = String(value ?? '').trim().replace(/\\/g, '/');
  if (/^\/+/.test(raw) || /^[A-Za-z]:/.test(raw)) {
    throw new ValidationError('Sous-dossier Telegram refusé : chemin relatif attendu.');
  }
  const folder = raw || DEFAULT_FOLDER;
  if (folder.length > 120) throw new ValidationError('Sous-dossier Telegram trop long.');
  const parts = folder.split('/').filter(Boolean);
  if (parts.length === 0 || parts.length > 4) throw new ValidationError('Sous-dossier Telegram invalide.');
  for (const part of parts) {
    if (
      part === '.' ||
      part === '..' ||
      part.startsWith('.') ||
      part !== part.trim() ||
      part.endsWith('.') ||
      hasControlChars(part) ||
      /[<>:"|?*]/.test(part)
    ) {
      throw new ValidationError('Sous-dossier Telegram refusé.');
    }
  }
  return parts.join('/');
}

function normalizeChannel(value) {
  const raw = String(value ?? '').trim();
  if (!raw) return '';
  if (raw.length > 200 || hasControlChars(raw)) {
    throw new ValidationError('Canal Telegram invalide.');
  }
  return raw;
}

function parseChannelQuery(query) {
  const text = String(query ?? '').trim();
  const privateMatch = text.match(/(?:https?:\/\/)?(?:www\.)?t\.me\/c\/(\d+)(?:\/\d+)?/i);
  const numericMatch = text.match(/^-100(\d+)$/);
  const atMatch = text.match(/^@([A-Za-z][A-Za-z0-9_]{2,31})$/);
  const inviteMatch =
    text.match(/(?:https?:\/\/)?(?:www\.)?t\.me\/(?:\+|joinchat\/)([A-Za-z0-9_-]+)/i) ||
    text.match(/^tg:\/\/join\?invite=([A-Za-z0-9_-]+)/i);
  const linkMatch = text.match(
    /(?:https?:\/\/)?(?:www\.)?(?:t\.me|telegram\.me)\/([A-Za-z][A-Za-z0-9_]{2,31})(?:\/\d+)?\/?$/i,
  );
  return {
    text,
    lower: text.toLowerCase(),
    channelId: privateMatch ? privateMatch[1] : numericMatch ? numericMatch[1] : '',
    username: atMatch ? atMatch[1].toLowerCase() : linkMatch ? linkMatch[1].toLowerCase() : '',
    invite: inviteMatch ? inviteMatch[1] : '',
  };
}

function matchChannelDialog(dialogs, query) {
  const parsed = parseChannelQuery(query);
  if (!parsed.text) return null;
  const list = Array.isArray(dialogs) ? dialogs : [];
  for (const dialog of list) {
    if (!dialog || typeof dialog !== 'object') continue;
    const entity = dialog.entity && typeof dialog.entity === 'object' ? dialog.entity : {};
    const username = typeof entity.username === 'string' ? entity.username.trim().toLowerCase() : '';
    const title = String(dialog.title ?? dialog.name ?? entity.title ?? '').trim().toLowerCase();
    if (parsed.username && username && username === parsed.username) return dialog;
    if (parsed.channelId) {
      const ids = [entity.id, dialog.id]
        .filter((value) => value !== undefined && value !== null)
        .map((value) => String(value));
      if (ids.some((id) => id === parsed.channelId || id === `-100${parsed.channelId}`)) return dialog;
    }
    if (!parsed.username && !parsed.channelId && title && parsed.lower === title) return dialog;
  }
  return null;
}

function normalizePhone(value) {
  const raw = String(value ?? '').trim().replace(/[\s().-]/g, '');
  if (!/^\+?\d{7,16}$/.test(raw)) throw new ValidationError('Numéro de téléphone Telegram invalide.');
  return raw;
}

function normalizeCredentials(input) {
  const apiId = Number(input?.apiId);
  if (!Number.isInteger(apiId) || apiId <= 0 || apiId > 4294967295) {
    throw new ValidationError('Identifiant API Telegram (api_id) invalide.');
  }
  const apiHash = String(input?.apiHash ?? '').trim();
  if (!/^[a-fA-F0-9]{32}$/.test(apiHash)) {
    throw new ValidationError('Clé API Telegram (api_hash) invalide : 32 caractères hexadécimaux attendus.');
  }
  return { apiId, apiHash, phone: normalizePhone(input?.phone) };
}

function cleanError(err, secrets) {
  let message = String(err?.errorMessage || err?.message || err || 'Erreur inconnue').slice(0, 220);
  for (const secret of secrets || []) {
    if (typeof secret === 'string' && secret.length >= 6) {
      message = message.split(secret).join('***');
    }
  }
  return message.replace(/[\r\n]+/g, ' ').trim() || 'Erreur inconnue';
}

function displayName(user) {
  if (!user || typeof user !== 'object') return '';
  const username = typeof user.username === 'string' ? user.username.trim() : '';
  if (username) return `@${username.slice(0, 80)}`;
  const full = [user.firstName, user.lastName].filter((part) => typeof part === 'string' && part.trim()).join(' ').trim();
  if (full) return full.slice(0, 80);
  return user.id !== undefined && user.id !== null ? String(user.id).slice(0, 40) : '';
}

function sanitizeBase(value) {
  let safe = '';
  for (const char of path.basename(String(value || '').replace(/\\/g, '/')).normalize('NFKC')) {
    const code = char.charCodeAt(0);
    safe += code < 32 || code === 127 || '<>:"/\\|?*'.includes(char) ? '_' : char;
  }
  let base = safe
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^\.+|\.+$/g, '')
    .slice(0, 80)
    .trim();
  if (!base) base = 'note';
  if (/^(con|prn|aux|nul|com[1-9]|lpt[1-9])$/i.test(base)) base = `_${base}`;
  return base;
}

function messageDetails(message) {
  const doc = message?.document || message?.media?.document || null;
  const attrs = Array.isArray(doc?.attributes) ? doc.attributes : [];
  const fileAttr = attrs.find((attr) => attr && typeof attr.fileName === 'string');
  const name = String(message?.file?.name || fileAttr?.fileName || '').trim();
  const size = Number(message?.file?.size ?? doc?.size ?? 0);
  return { name, size: Number.isFinite(size) && size > 0 ? size : 0 };
}

function planFile(rawName, buffer, dateValue) {
  const name = path.basename(String(rawName || '').replace(/\\/g, '/'));
  const parsed = path.parse(name);
  const ext = parsed.ext.toLowerCase();
  if (!ALLOWED_EXT.has(ext)) return null;
  const base = sanitizeBase(parsed.name);
  const date = dateValue instanceof Date ? dateValue.toISOString() : typeof dateValue === 'string' ? dateValue.slice(0, 40) : '';
  if (ext === '.md' || ext === '.markdown') {
    return { output: `${base}.md`, data: buffer };
  }
  const sourceLabel = name.replace(/[\r\n"]/g, ' ').slice(0, 120);
  if (ext === '.txt') {
    const head = `---\nsource: telegram\nfichier: ${JSON.stringify(sourceLabel)}\ndate: ${date}\n---\n\n`;
    const body = buffer.toString('utf8').replace(/\r\n/g, '\n');
    return {
      output: `${base}.md`,
      data: Buffer.from(`${head}${body}${body.endsWith('\n') ? '' : '\n'}`, 'utf8'),
    };
  }
  const text = buffer.toString('utf8');
  const head = `---\nsource: telegram\nfichier: ${JSON.stringify(sourceLabel)}\ndate: ${date}\n---\n\n# ${base}\n\n`;
  return {
    output: `${base}.md`,
    data: Buffer.from(`${head}\`\`\`\`json\n${text}\n\`\`\`\`\n`, 'utf8'),
  };
}

function prepareTarget(vault, folder) {
  const root = path.resolve(vault);
  fs.mkdirSync(root, { recursive: true });
  let current = root;
  for (const part of folder.split('/')) {
    current = path.join(current, part);
    const rel = path.relative(root, current);
    if (!rel || rel.startsWith('..') || path.isAbsolute(rel)) {
      throw new ValidationError('Dossier Telegram hors du cerveau.');
    }
    let stat = null;
    try {
      stat = fs.lstatSync(current);
    } catch {
      stat = null;
    }
    if (stat) {
      if (stat.isSymbolicLink() || !stat.isDirectory()) {
        throw new ValidationError('Dossier Telegram refusé.');
      }
    } else {
      fs.mkdirSync(current);
    }
  }
  return current;
}

function writeAtomic(dir, name, data) {
  const dest = path.join(dir, name);
  const rel = path.relative(dir, dest);
  if (!rel || rel.includes(`${path.sep}`) || rel.startsWith('..') || path.isAbsolute(rel)) {
    throw new Error('Nom de fichier refusé.');
  }
  const tmp = `${dest}.tmp-${process.pid}-${crypto.randomBytes(4).toString('hex')}`;
  try {
    fs.writeFileSync(tmp, data);
    fs.renameSync(tmp, dest);
  } catch (err) {
    try {
      fs.rmSync(tmp, { force: true });
    } catch {
      /* temporaire déjà supprimé */
    }
    throw err;
  }
  return dest;
}

function loadDefaultTeleproto() {
  try {
    return require('teleproto');
  } catch {
    throw new ValidationError('Bibliothèque Telegram absente : installez teleproto dans NEXUS.');
  }
}

function isPasswordNeeded(err) {
  return (
    err?.errorMessage === 'SESSION_PASSWORD_NEEDED' ||
    /SESSION_PASSWORD_NEEDED|PASSWORD_NEEDED/i.test(String(err?.message || ''))
  );
}

function defaultCreateClient({ session, apiId, apiHash }, modules = null) {
  const teleproto = modules?.teleproto ? modules.teleproto() : loadDefaultTeleproto();
  let sessions;
  try {
    sessions = modules?.sessions ? modules.sessions() : require('teleproto/sessions');
  } catch {
    throw new ValidationError('Module de session Telegram indisponible.');
  }
  const { TelegramClient, Api } = teleproto;
  const client = new TelegramClient(new sessions.StringSession(session || ''), apiId, apiHash, {
    connectionRetries: 2,
    autoReconnect: false,
  });
  return {
    connect: () => client.connect(),
    disconnect: async () => {
      try {
        await client.disconnect();
      } catch {
        /* connexion déjà fermée */
      }
    },
    sendCode: async (phone) => {
      const sent = await client.sendCode({ apiId, apiHash }, phone);
      return {
        phoneCodeHash: String(sent?.phoneCodeHash || ''),
        isCodeViaApp: Boolean(sent?.isCodeViaApp),
        codeLength: Number(sent?.codeLength) || 0,
      };
    },
    signInCode: async (phone, phoneCodeHash, code) => {
      try {
        const result = await client.invoke(
          new Api.auth.SignIn({ phoneNumber: phone, phoneCodeHash, phoneCode: code }),
        );
        if (result && (result.className === 'auth.authorizationSignUpRequired' || result.className === 'auth.AuthorizationSignUpRequired')) {
          return { signUpRequired: true };
        }
        return { user: result?.user || (await client.getMe()) };
      } catch (err) {
        if (isPasswordNeeded(err)) {
          let hint = '';
          try {
            const pwd = await client.invoke(new Api.account.GetPassword());
            hint = String(pwd?.hint || '');
          } catch {
            hint = '';
          }
          return { needPassword: true, hint };
        }
        throw err;
      }
    },
    signInPassword: async (password) => {
      const user = await client.signInWithPassword(
        { apiId, apiHash },
        { password: async () => password, onError: async () => true },
      );
      return user || (await client.getMe());
    },
    getMe: () => client.getMe(),
    resolveChannel: async (channel) => {
      const raw = String(channel || '').trim();
      if (!raw || raw.toLowerCase() === 'me') return raw;
      const parsedInvite = parseChannelQuery(raw);
      if (parsedInvite.invite) return `https://t.me/joinchat/${parsedInvite.invite}`;
      if (typeof client.getDialogs !== 'function') return raw;
      let dialogs = [];
      try {
        dialogs = await client.getDialogs({});
      } catch {
        return raw;
      }
      const match = matchChannelDialog(dialogs, raw);
      if (match) return match.inputEntity || match.entity || raw;
      const parsed = parsedInvite;
      if (parsed.channelId) {
        throw new Error(
          'Canal privé introuvable dans vos discussions : ouvrez-le d’abord dans Telegram avec ce compte.',
        );
      }
      return raw;
    },
    saveSession: () => client.session.save(),
    iterMessages: (channel, options) => client.iterMessages(channel, options),
    downloadMedia: (message) => client.downloadMedia(message, {}),
  };
}

async function disconnectQuietly(client) {
  if (!client || typeof client.disconnect !== 'function') return;
  try {
    await client.disconnect();
  } catch {
    /* connexion déjà fermée */
  }
}

function createTelegramBrain(options = {}) {
  const dataDir = path.resolve(String(options.dataDir || '.'));
  const createClient = typeof options.createClient === 'function' ? options.createClient : defaultCreateClient;
  const teleprotoModules = options.teleprotoModules && typeof options.teleprotoModules === 'object' ? options.teleprotoModules : null;
  const state = { pending: null, busy: false };

  const configFile = () => path.join(dataDir, CONFIG_FILE);

  function readConfig() {
    const file = configFile();
    if (!fs.existsSync(file)) return defaultConfig();
    try {
      const parsed = JSON.parse(artifacts.readText(file));
      return normalizeStoredConfig(parsed);
    } catch {
      throw new ValidationError('Configuration Telegram illisible : chiffrement des artefacts indisponible.');
    }
  }

  function writeConfig(config) {
    try {
      artifacts.writeText(configFile(), JSON.stringify(config, null, 2));
    } catch {
      throw new ValidationError('Enregistrement Telegram impossible : chiffrement des artefacts indisponible.');
    }
  }

  function publicStatus(config) {
    return {
      configured: Boolean(config.channel && config.session),
      loggedIn: Boolean(config.session),
      hasCredentials: Boolean(config.apiId && config.apiHash),
      accountName: config.accountName || '',
      channel: config.channel || '',
      folder: config.folder || DEFAULT_FOLDER,
      autoSync: normalizeAutoSyncMode(config.autoSync),
      autoSyncInterval: normalizeAutoSyncInterval(config.autoSyncInterval),
      lastSyncAt: config.lastSyncAt || '',
      lastMessageId: Number(config.lastMessageId) || 0,
      lastError: config.lastError || '',
      syncedFiles: Number(config.syncedFiles) || 0,
      syncedBytes: Number(config.syncedBytes) || 0,
      pending: Boolean(state.pending),
      busy: Boolean(state.busy),
    };
  }

  function status() {
    try {
      return publicStatus(readConfig());
    } catch {
      return { ...publicStatus(defaultConfig()), lastError: 'Configuration Telegram illisible.' };
    }
  }

  async function loginStart(payload = {}) {
    const credentials = normalizeCredentials(payload);
    await disconnectQuietly(state.pending?.client);
    state.pending = null;
    let client;
    try {
      client = createClient({ session: '', apiId: credentials.apiId, apiHash: credentials.apiHash }, teleprotoModules);
      await client.connect();
      const sent = await client.sendCode(credentials.phone);
      const phoneCodeHash = String(sent?.phoneCodeHash || '');
      if (!phoneCodeHash) throw new Error('Réponse Telegram incomplète.');
      state.pending = {
        client,
        apiId: credentials.apiId,
        apiHash: credentials.apiHash,
        phone: credentials.phone,
        phoneCodeHash,
      };
      return {
        codeSent: true,
        isCodeViaApp: Boolean(sent?.isCodeViaApp),
        codeLength: Number(sent?.codeLength) || 0,
      };
    } catch (err) {
      await disconnectQuietly(client);
      throw new ValidationError(`Connexion Telegram impossible : ${cleanError(err, [credentials.apiHash, credentials.phone])}`);
    }
  }

  async function loginCode(payload = {}) {
    const pending = state.pending;
    if (!pending) throw new ValidationError('Demandez d’abord un code Telegram.');
    const code = String(payload?.code ?? '').replace(/\s+/g, '').trim();
    if (!/^[0-9A-Za-z-]{3,12}$/.test(code)) throw new ValidationError('Code Telegram invalide.');
    const password = typeof payload?.password === 'string' ? payload.password.slice(0, 256) : '';
    let signed;
    try {
      signed = await pending.client.signInCode(pending.phone, pending.phoneCodeHash, code);
    } catch (err) {
      throw new ValidationError(`Code Telegram refusé : ${cleanError(err, [pending.apiHash, pending.phone])}`);
    }
    if (signed?.signUpRequired) throw new ValidationError('Aucun compte Telegram pour ce numéro.');
    if (signed?.needPassword) {
      if (!password) return { ok: false, needPassword: true, hint: String(signed.hint || '').slice(0, 120) };
      try {
        await pending.client.signInPassword(password);
      } catch (err) {
        throw new ValidationError(`Mot de passe 2FA refusé : ${cleanError(err, [password, pending.apiHash])}`);
      }
    }
    let user = signed?.user || null;
    if (!user) {
      try {
        user = await pending.client.getMe();
      } catch {
        user = null;
      }
    }
    if (!user) throw new ValidationError('Connexion Telegram incomplète : compte introuvable.');
    let session = '';
    try {
      session = String(pending.client.saveSession() || '');
    } catch {
      session = '';
    }
    if (!session) throw new ValidationError('Session Telegram invalide.');
    const config = readConfig();
    config.apiId = pending.apiId;
    config.apiHash = pending.apiHash;
    config.phone = pending.phone;
    config.session = session.slice(0, 20000);
    config.accountName = displayName(user);
    config.lastError = '';
    writeConfig(config);
    await disconnectQuietly(pending.client);
    state.pending = null;
    return { ok: true, status: publicStatus(config) };
  }

  async function logout() {
    await disconnectQuietly(state.pending?.client);
    state.pending = null;
    const config = readConfig();
    config.apiId = 0;
    config.apiHash = '';
    config.phone = '';
    config.session = '';
    config.accountName = '';
    config.lastError = '';
    writeConfig(config);
    return publicStatus(config);
  }

  async function saveSettings(payload = {}) {
    const config = readConfig();
    if (Object.prototype.hasOwnProperty.call(payload, 'channel')) {
      config.channel = normalizeChannel(payload.channel);
    }
    if (Object.prototype.hasOwnProperty.call(payload, 'folder')) {
      config.folder = normalizeFolder(payload.folder);
    }
    if (Object.prototype.hasOwnProperty.call(payload, 'autoSync')) {
      const mode = String(payload.autoSync ?? 'off');
      if (!['off', 'startup', 'interval'].includes(mode)) {
        throw new ValidationError('Mode de synchronisation automatique invalide.');
      }
      config.autoSync = mode;
    }
    if (Object.prototype.hasOwnProperty.call(payload, 'autoSyncInterval')) {
      const minutes = Number(payload.autoSyncInterval);
      if (!Number.isInteger(minutes) || minutes < 5 || minutes > 1440) {
        throw new ValidationError('Intervalle automatique invalide (5 à 1440 minutes).');
      }
      config.autoSyncInterval = minutes;
    }
    config.lastError = '';
    writeConfig(config);
    return publicStatus(config);
  }

  async function ignore(payload = {}) {
    const rawIds = Array.isArray(payload?.ids) ? payload.ids.slice(0, 200) : [];
    const ids = [];
    for (const value of rawIds) {
      const id = Number(value);
      if (!Number.isSafeInteger(id) || id <= 0) {
        throw new ValidationError('Identifiant de message Telegram invalide.');
      }
      if (!ids.includes(id)) ids.push(id);
    }
    if (ids.length === 0) throw new ValidationError('Aucun fichier en échec à ignorer.');
    const config = readConfig();
    const merged = [...config.ignoredIds];
    for (const id of ids) if (!merged.includes(id)) merged.push(id);
    config.ignoredIds = merged.slice(-500);
    config.lastError = '';
    writeConfig(config);
    return { ok: true, ignored: ids.length, status: publicStatus(config) };
  }

  async function sync(payload = {}) {
    if (state.busy) throw new ValidationError('Synchronisation Telegram déjà en cours.');
    const config = readConfig();
    if (!config.session || !config.apiId || !config.apiHash) {
      throw new ValidationError('Connectez d’abord votre compte Telegram.');
    }
    if (!config.channel) throw new ValidationError('Indiquez le canal Telegram à lire.');
    const vault = typeof payload.vault === 'string' ? payload.vault.trim() : '';
    if (!vault) throw new ValidationError('Dossier du cerveau Obsidian introuvable.');
    const limitBytes = Number.isFinite(Number(payload.limitBytes)) && Number(payload.limitBytes) > 0
      ? Number(payload.limitBytes)
      : Number.POSITIVE_INFINITY;
    const usedBytes = Number.isFinite(Number(payload.usedBytes)) && Number(payload.usedBytes) > 0
      ? Number(payload.usedBytes)
      : 0;
    let remaining = limitBytes - usedBytes;
    if (remaining <= 0) throw new ValidationError('Le cerveau est plein : augmentez la taille allouée.');
    const full = payload.full === true;
    const folder = normalizeFolder(config.folder || DEFAULT_FOLDER);
    const minId = full ? 0 : Number(config.lastMessageId) || 0;
    const secrets = [config.apiHash, config.session, config.phone];
    state.busy = true;
    let client;
    const warnings = [];
    let downloaded = 0;
    let skipped = 0;
    let bytes = 0;
    let maxProcessedId = minId;
    let retryId = 0;
    const ignoredIds = new Set(config.ignoredIds);
    const failed = [];
    try {
      const targetDir = prepareTarget(vault, folder);
      client = createClient({ session: config.session, apiId: config.apiId, apiHash: config.apiHash }, teleprotoModules);
      try {
        await client.connect();
      } catch (err) {
        throw new ValidationError(`Connexion Telegram impossible : ${cleanError(err, secrets)}`);
      }
      let targetChannel = config.channel;
      if (typeof client.resolveChannel === 'function') {
        try {
          targetChannel = await client.resolveChannel(config.channel);
        } catch (err) {
          throw new ValidationError(`Canal Telegram introuvable : ${cleanError(err, secrets)}`);
        }
      }
      const messages = [];
      try {
        for await (const message of client.iterMessages(targetChannel, {
          minId,
          limit: MAX_MESSAGES,
          reverse: true,
        })) {
          messages.push(message);
          if (messages.length >= MAX_MESSAGES) break;
        }
      } catch (err) {
        const message = cleanError(err, secrets);
        if (/AUTH_KEY|SESSION|UNAUTHORIZED/i.test(message)) {
          throw new ValidationError('Session Telegram expirée : reconnectez le compte Telegram.');
        }
        throw new ValidationError(`Lecture du canal Telegram impossible : ${message}`);
      }
      messages.sort((a, b) => Number(a?.id || 0) - Number(b?.id || 0));
      for (const message of messages) {
        const id = Number(message?.id) || 0;
        const details = messageDetails(message);
        const displayNameValue = details.name.slice(0, 120);
        if (id > 0 && ignoredIds.has(id)) {
          if (displayNameValue) {
            warnings.push(`Fichier ignoré définitivement : ${displayNameValue}.`);
          }
          maxProcessedId = Math.max(maxProcessedId, id);
          continue;
        }
        if (!details.name) {
          maxProcessedId = Math.max(maxProcessedId, id);
          continue;
        }
        const parsed = path.parse(path.basename(details.name.replace(/\\/g, '/')));
        if (!ALLOWED_EXT.has(parsed.ext.toLowerCase())) {
          warnings.push(`Format ignoré : ${displayNameValue} (Markdown, TXT et JSON seulement).`);
          skipped += 1;
          maxProcessedId = Math.max(maxProcessedId, id);
          continue;
        }
        if (details.size > MAX_FILE_BYTES) {
          warnings.push(`Fichier trop volumineux ignoré : ${displayNameValue}.`);
          skipped += 1;
          maxProcessedId = Math.max(maxProcessedId, id);
          continue;
        }
        let buffer;
        try {
          const raw = await client.downloadMedia(message);
          if (Buffer.isBuffer(raw)) buffer = raw;
          else if (raw instanceof Uint8Array) buffer = Buffer.from(raw);
          else if (typeof raw === 'string' && raw) buffer = Buffer.from(raw, 'utf8');
          else buffer = null;
        } catch {
          buffer = null;
        }
        if (!buffer || buffer.length === 0) {
          warnings.push(
            `Téléchargement impossible : ${displayNameValue}. Sera réessayé à la prochaine synchronisation.`,
          );
          retryId = retryId > 0 ? Math.min(retryId, id) : id;
          if (id > 0 && failed.length < 50) failed.push({ id, name: displayNameValue });
          continue;
        }
        if (buffer.length > MAX_FILE_BYTES) {
          warnings.push(`Fichier trop volumineux ignoré : ${displayNameValue}.`);
          skipped += 1;
          maxProcessedId = Math.max(maxProcessedId, id);
          continue;
        }
        const dateValue = message?.date instanceof Date ? message.date : message?.date ? new Date(message.date) : new Date();
        const plan = planFile(details.name, buffer, Number.isNaN(dateValue.getTime()) ? '' : dateValue);
        if (!plan) {
          warnings.push(`Format ignoré : ${displayNameValue}.`);
          skipped += 1;
          maxProcessedId = Math.max(maxProcessedId, id);
          continue;
        }
        if (plan.data.length > MAX_FILE_BYTES) {
          warnings.push(`Fichier trop volumineux ignoré : ${displayNameValue}.`);
          skipped += 1;
          maxProcessedId = Math.max(maxProcessedId, id);
          continue;
        }
        if (plan.data.length > remaining) {
          warnings.push('Limite du cerveau atteinte : synchronisation arrêtée.');
          break;
        }
        try {
          writeAtomic(targetDir, plan.output, plan.data);
        } catch {
          warnings.push(
            `Écriture impossible : ${displayNameValue}. Sera réessayée à la prochaine synchronisation.`,
          );
          retryId = retryId > 0 ? Math.min(retryId, id) : id;
          if (id > 0 && failed.length < 50) failed.push({ id, name: displayNameValue });
          continue;
        }
        downloaded += 1;
        bytes += plan.data.length;
        remaining -= plan.data.length;
        maxProcessedId = Math.max(maxProcessedId, id);
      }
      // Un téléchargement ou une écriture en échec garde son message pour la
      // prochaine synchronisation : le curseur reste juste avant le premier échec.
      const nextLastMessageId = retryId > 0 ? Math.max(minId, retryId - 1) : maxProcessedId;
      config.lastSyncAt = new Date().toISOString();
      config.lastMessageId = nextLastMessageId;
      config.lastError = '';
      config.syncedFiles = downloaded;
      config.syncedBytes = bytes;
      writeConfig(config);
      return {
        ok: true,
        downloaded,
        skipped,
        bytes,
        lastMessageId: nextLastMessageId,
        folder,
        warnings,
        failed,
      };
    } catch (err) {
      const failure = err instanceof ValidationError ? err : new ValidationError(`Synchronisation Telegram impossible : ${cleanError(err, secrets)}`);
      try {
        const latest = readConfig();
        latest.lastError = failure.message.slice(0, 240);
        writeConfig(latest);
      } catch {
        /* configuration déjà illisible */
      }
      throw failure;
    } finally {
      await disconnectQuietly(client);
      state.busy = false;
    }
  }

  return { status, loginStart, loginCode, logout, saveSettings, ignore, sync };
}

module.exports = {
  createTelegramBrain,
  DEFAULT_FOLDER,
  matchChannelDialog,
  parseChannelQuery,
};
