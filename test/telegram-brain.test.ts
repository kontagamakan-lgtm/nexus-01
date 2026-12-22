/* eslint-disable @typescript-eslint/no-explicit-any */
import { afterEach, describe, expect, it, vi } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { createRealCrypto } from './helpers/backend-fixtures';

const require = createRequire(import.meta.url);
const artifacts = require('../electron/artifacts.cjs') as any;
const memory = require('../electron/memory.cjs') as any;
const { createTelegramBrain, matchChannelDialog, parseChannelQuery } = require('../electron/telegram-brain.cjs') as any;
const { createTelegramService, registerTelegram } = require('../electron/ipc-telegram.cjs') as any;
const { createTelegramAutoSync } = require('../electron/telegram-auto.cjs') as any;

const API_HASH = 'abcdef0123456789abcdef0123456789';
const PHONE = '+213555123456';
const SESSION_TOKEN = 'SESSION-SECRET-TOKEN-1234567890';
const tempDirs: string[] = [];

function tempDir(prefix = 'nexus-telegram-'): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
  tempDirs.push(dir);
  return dir;
}

async function initArtifacts(dataDir: string): Promise<void> {
  const bridge = createRealCrypto();
  const state = await artifacts.init({ dir: dataDir, encrypt: bridge.encrypt, decrypt: bridge.decrypt });
  expect(state.ok).toBe(true);
}

interface FakeMessage {
  id: number;
  file?: { name?: string; size?: number };
  date?: Date;
  _body?: string | Buffer;
  _raw?: unknown;
  _fail?: boolean;
}

function fakeTelegram(options: {
  invalidCode?: string;
  needPassword?: boolean;
  password?: string;
  hint?: string;
  session?: string;
  user?: any;
  signUpRequired?: boolean;
  sendCodeError?: string;
  iterError?: string;
  messages?: FakeMessage[];
} = {}) {
  const user = options.user === null ? null : options.user || { id: 7, username: 'moi', firstName: 'Moi' };
  let messages = options.messages || [];
  let iterError = options.iterError || '';
  const calls = {
    sendCode: [] as string[],
    signInCode: [] as any[],
    signInPassword: [] as string[],
    iterMessages: [] as any[],
    downloads: [] as number[],
    connects: 0,
    disconnects: 0,
  };
  const createClient = (config: any) => ({
    config,
    connect: async () => {
      calls.connects += 1;
    },
    disconnect: async () => {
      calls.disconnects += 1;
    },
    sendCode: async (phone: string) => {
      calls.sendCode.push(phone);
      if (options.sendCodeError) throw new Error(options.sendCodeError);
      return { phoneCodeHash: 'hash-test', isCodeViaApp: true, codeLength: 5 };
    },
    signInCode: async (phone: string, phoneCodeHash: string, code: string) => {
      calls.signInCode.push({ phone, phoneCodeHash, code });
      if (options.invalidCode && code === options.invalidCode) {
        const err: any = new Error('PHONE_CODE_INVALID');
        err.errorMessage = 'PHONE_CODE_INVALID';
        throw err;
      }
      if (options.signUpRequired) return { signUpRequired: true };
      if (options.needPassword) return { needPassword: true, hint: options.hint || '' };
      return { user };
    },
    signInPassword: async (password: string) => {
      calls.signInPassword.push(password);
      if (options.password && password !== options.password) {
        const err: any = new Error('PASSWORD_HASH_INVALID');
        err.errorMessage = 'PASSWORD_HASH_INVALID';
        throw err;
      }
      if (!options.password) throw new Error('PASSWORD_HASH_INVALID');
      return user;
    },
    getMe: async () => user,
    saveSession: () => (options.session !== undefined ? options.session : SESSION_TOKEN),
    iterMessages: (channel: string, opts: any) => {
      calls.iterMessages.push({ channel, ...opts });
      const selected = messages
        .filter((message) => Number(message.id) > Number(opts?.minId || 0))
        .sort((a, b) => (opts?.reverse ? a.id - b.id : b.id - a.id))
        .slice(0, Number(opts?.limit) || 200);
      return (async function* () {
        if (iterError) throw new Error(iterError);
        for (const message of selected) yield message;
      })();
    },
    downloadMedia: async (message: FakeMessage) => {
      calls.downloads.push(message.id);
      if (message._fail) throw new Error('Téléchargement en échec');
      if ((message as any)._raw !== undefined) return (message as any)._raw;
      return Buffer.isBuffer(message._body) ? message._body : Buffer.from(String(message._body || ''), 'utf8');
    },
  });
  return {
    createClient,
    calls,
    setMessages(next: FakeMessage[]) {
      messages = next;
    },
    setIterError(message: string) {
      iterError = message;
    },
  };
}

async function login(brain: any, password?: string) {
  await brain.loginStart({ apiId: 12345, apiHash: API_HASH, phone: PHONE });
  return brain.loginCode({ code: '12345', ...(password ? { password } : {}) });
}

afterEach(() => {
  artifacts.reset();
  for (const dir of tempDirs.splice(0)) {
    try {
      fs.rmSync(dir, { recursive: true, force: true });
    } catch {
      // Dossier temporaire déjà supprimé.
    }
  }
});

describe('synchronisation Telegram vers le cerveau Obsidian', () => {
  it('connecte un compte avec code et 2FA sans exposer les secrets', async () => {
    const dataDir = tempDir();
    await initArtifacts(dataDir);
    const fake = fakeTelegram({ needPassword: true, password: 'bon', hint: 'Mon indice', invalidCode: '00000' });
    const brain = createTelegramBrain({ dataDir, createClient: fake.createClient });

    expect(brain.status()).toMatchObject({
      loggedIn: false,
      hasCredentials: false,
      configured: false,
      folder: '03_Telegram',
      pending: false,
    });
    await expect(
      brain.loginStart({ apiId: 12345, apiHash: 'trop-court', phone: PHONE }),
    ).rejects.toThrow(/api_hash/i);
    await expect(
      brain.loginStart({ apiId: 12345, apiHash: API_HASH, phone: 'pas-un-numero' }),
    ).rejects.toThrow(/téléphone/i);

    const started = await brain.loginStart({ apiId: 12345, apiHash: API_HASH, phone: PHONE });
    expect(started).toEqual({ codeSent: true, isCodeViaApp: true, codeLength: 5 });
    expect(fake.calls.sendCode).toEqual([PHONE]);
    expect(brain.status().pending).toBe(true);
    await expect(brain.loginCode({ code: '00000' })).rejects.toThrow(/Code Telegram refusé/);

    const need = await brain.loginCode({ code: '12345' });
    expect(need).toEqual({ ok: false, needPassword: true, hint: 'Mon indice' });
    await expect(brain.loginCode({ code: '12345', password: 'mauvais' })).rejects.toThrow(/2FA refusé/);
    const done = await brain.loginCode({ code: '12345', password: 'bon' });
    expect(done.ok).toBe(true);
    expect(done.status).toMatchObject({ loggedIn: true, hasCredentials: true, accountName: '@moi', pending: false });

    const raw = fs.readFileSync(path.join(dataDir, 'telegram-brain.json'), 'utf8');
    expect(raw.startsWith('NEXUSSEAL1:')).toBe(true);
    expect(raw).not.toContain(SESSION_TOKEN);
    expect(raw).not.toContain(API_HASH);
    expect(raw).not.toContain('213555123456');
    const plain = artifacts.readText(path.join(dataDir, 'telegram-brain.json'));
    expect(plain).toContain(SESSION_TOKEN);

    const status = brain.status();
    expect(status).toMatchObject({ loggedIn: true, hasCredentials: true, accountName: '@moi' });
    const serialized = JSON.stringify(status);
    expect(serialized).not.toContain(SESSION_TOKEN);
    expect(serialized).not.toContain(API_HASH);
    expect(serialized).not.toContain('213555123456');
    expect(status).not.toHaveProperty('apiHash');
    expect(status).not.toHaveProperty('session');
    expect(status).not.toHaveProperty('phone');

    const reopened = createTelegramBrain({ dataDir, createClient: fake.createClient });
    expect(reopened.status().loggedIn).toBe(true);
    const out = await reopened.logout();
    expect(out).toMatchObject({ loggedIn: false, hasCredentials: false, accountName: '' });
    const afterLogout = fs.readFileSync(path.join(dataDir, 'telegram-brain.json'), 'utf8');
    expect(afterLogout).not.toContain(SESSION_TOKEN);
    expect(artifacts.readText(path.join(dataDir, 'telegram-brain.json'))).not.toContain(SESSION_TOKEN);
  });

  it('utilise l’adaptateur teleproto par défaut via un chargeur simulé', async () => {
    const dataDir = tempDir();
    const vault = tempDir('nexus-vault-');
    await initArtifacts(dataDir);
    const calls: Record<string, any> = { invoke: [] };
    class FakeSignIn {
      constructor(props: any) {
        Object.assign(this, props);
      }
    }
    class FakeGetPassword {}
    class FakeStringSession {
      constructor(public value: string) {}
    }
    class FakeClient {
      session = { save: () => 'WRAPPER-SESSION-TOKEN' };
      constructor(session: any, apiId: number, apiHash: string, opts: any) {
        calls.ctor = { session: session.value, apiId, apiHash, opts };
      }
      async connect() {
        calls.connects = (calls.connects || 0) + 1;
      }
      async disconnect() {
        calls.disconnects = (calls.disconnects || 0) + 1;
        if (calls.failDisconnect) throw new Error('déjà fermé');
      }
      async sendCode(api: any, phone: string) {
        calls.sendCode = { api, phone };
        return { phoneCodeHash: 'hash-wrap', isCodeViaApp: false, codeLength: 5 };
      }
      async invoke(request: any) {
        calls.invoke.push(request);
        if (request instanceof FakeGetPassword) return { hint: 'indice-wrap' };
        if (request instanceof FakeSignIn) {
          const err: any = new Error('SESSION_PASSWORD_NEEDED');
          err.errorMessage = 'SESSION_PASSWORD_NEEDED';
          throw err;
        }
        throw new Error('requête inattendue');
      }
      async signInWithPassword(api: any, callbacks: any) {
        calls.signInApi = api;
        calls.passwordValue = await callbacks.password();
        calls.stop = await callbacks.onError(new Error('test'));
        return null;
      }
      async getMe() {
        return { id: 42, firstName: 'Wrap', lastName: 'Compte' };
      }
      async getDialogs() {
        return [
          {
            title: 'TeleDrive',
            inputEntity: { channelId: 1234567890 },
            entity: { id: 1234567890, title: 'TeleDrive' },
          },
        ];
      }
      iterMessages(channel: string, options: any) {
        calls.iter = { channel, options };
        return (async function* () {
          yield { id: 5, file: { name: 'wrap.md', size: 3 }, _body: '# W' };
        })();
      }
      async downloadMedia(_message: any, options: any) {
        calls.downloadOptions = options;
        return Buffer.from('# W');
      }
    }
    const teleprotoModules = {
      teleproto: () => ({
        TelegramClient: FakeClient,
        Api: { auth: { SignIn: FakeSignIn }, account: { GetPassword: FakeGetPassword } },
      }),
      sessions: () => ({ StringSession: FakeStringSession }),
    };
    const brain = createTelegramBrain({ dataDir, teleprotoModules });
    const started = await brain.loginStart({ apiId: 12345, apiHash: API_HASH, phone: PHONE });
    expect(started).toEqual({ codeSent: true, isCodeViaApp: false, codeLength: 5 });
    expect(calls.ctor).toEqual({
      session: '',
      apiId: 12345,
      apiHash: API_HASH,
      opts: { connectionRetries: 2, autoReconnect: false },
    });
    expect(calls.sendCode).toEqual({ api: { apiId: 12345, apiHash: API_HASH }, phone: PHONE });

    const need = await brain.loginCode({ code: '12345' });
    expect(need).toEqual({ ok: false, needPassword: true, hint: 'indice-wrap' });
    const done = await brain.loginCode({ code: '12345', password: 'secret2fa' });
    expect(done.ok).toBe(true);
    expect(done.status).toMatchObject({ loggedIn: true, accountName: 'Wrap Compte' });
    expect(calls.passwordValue).toBe('secret2fa');
    expect(calls.stop).toBe(true);
    const sealed = fs.readFileSync(path.join(dataDir, 'telegram-brain.json'), 'utf8');
    expect(sealed).not.toContain('WRAPPER-SESSION-TOKEN');
    expect(sealed).not.toContain('secret2fa');
    expect(artifacts.readText(path.join(dataDir, 'telegram-brain.json'))).toContain('WRAPPER-SESSION-TOKEN');

    await brain.saveSettings({ channel: 'https://t.me/c/1234567890/55', folder: '03_Telegram' });
    const synced = await brain.sync({ vault, usedBytes: 0, limitBytes: 1000 });
    expect(synced.downloaded).toBe(1);
    expect(calls.iter).toEqual({
      channel: { channelId: 1234567890 },
      options: { minId: 0, limit: 200, reverse: true },
    });
    expect(calls.downloadOptions).toEqual({});
    expect(fs.readFileSync(path.join(vault, '03_Telegram', 'wrap.md'), 'utf8')).toBe('# W');
    expect(calls.connects).toBeGreaterThanOrEqual(1);

    calls.failDisconnect = true;
    const out = await brain.logout();
    expect(out.loggedIn).toBe(false);
    expect(calls.disconnects).toBeGreaterThanOrEqual(1);
  });

  it('masque les secrets dans les erreurs de connexion et refuse un code sans demande', async () => {
    const dataDir = tempDir();
    await initArtifacts(dataDir);
    const fake = fakeTelegram({ sendCodeError: `BAD ${API_HASH}` });
    const brain = createTelegramBrain({ dataDir, createClient: fake.createClient });
    await expect(brain.loginCode({ code: '12345' })).rejects.toThrow(/Demandez d’abord un code/);
    let message = '';
    try {
      await brain.loginStart({ apiId: 12345, apiHash: API_HASH, phone: PHONE });
    } catch (err: any) {
      message = err.message;
    }
    expect(message).toMatch(/Connexion Telegram impossible/);
    expect(message).not.toContain(API_HASH);
    expect(message).toContain('***');
  });

  it('enregistre seulement le canal et un sous-dossier sûr', async () => {
    const dataDir = tempDir();
    await initArtifacts(dataDir);
    const fake = fakeTelegram();
    const brain = createTelegramBrain({ dataDir, createClient: fake.createClient });

    await expect(brain.saveSettings({ channel: '@canal', folder: '../evade' })).rejects.toThrow(/refusé|invalide/i);
    await expect(brain.saveSettings({ channel: '@canal', folder: '.cache' })).rejects.toThrow(/refusé|invalide/i);
    await expect(brain.saveSettings({ channel: '@canal', folder: '/absolu' })).rejects.toThrow(/refusé|invalide/i);
    await expect(brain.saveSettings({ channel: 'canal\nligne', folder: '03_Telegram' })).rejects.toThrow(/Canal Telegram invalide/i);
    await expect(brain.saveSettings({ autoSync: 'jamais' })).rejects.toThrow(/Mode de synchronisation/);
    await expect(brain.saveSettings({ autoSyncInterval: 2 })).rejects.toThrow(/Intervalle automatique/);
    await expect(brain.saveSettings({ autoSyncInterval: 2000 })).rejects.toThrow(/Intervalle automatique/);

    const saved = await brain.saveSettings({
      channel: ' @mon_canal ',
      folder: 'Notes/Telegram',
      session: 'injection-session',
      apiHash: 'injection-hash',
    });
    expect(saved).toMatchObject({
      channel: '@mon_canal',
      folder: 'Notes/Telegram',
      autoSync: 'off',
      autoSyncInterval: 60,
      loggedIn: false,
    });
    expect(saved).not.toHaveProperty('session');
    const auto = await brain.saveSettings({ autoSync: 'interval', autoSyncInterval: 30 });
    expect(auto).toMatchObject({ autoSync: 'interval', autoSyncInterval: 30 });
    expect(await brain.saveSettings({ autoSync: 'startup' })).toMatchObject({
      autoSync: 'startup',
      autoSyncInterval: 30,
    });
    const plain = artifacts.readText(path.join(dataDir, 'telegram-brain.json'));
    expect(plain).toContain('Notes/Telegram');
    expect(plain).not.toContain('injection-session');
    expect(plain).not.toContain('injection-hash');
  });

  it('synchronise les notes Markdown, TXT et JSON de façon incrémentale et filtrée', async () => {
    const dataDir = tempDir();
    const vault = tempDir('nexus-vault-');
    await initArtifacts(dataDir);
    const fake = fakeTelegram({
      messages: [
        { id: 2, file: { name: 'note-a.md', size: 15 }, _body: '# Note A\nAlpha' },
        { id: 1, _body: 'message sans fichier' },
        { id: 3, file: { name: 'outil.exe', size: 2 }, _body: 'MZ' },
        { id: 4, file: { name: 'note-b.txt', size: 8 }, _body: 'Texte B!' },
        { id: 5, file: { name: 'data.json', size: 7 }, _body: '{"a":1}' },
        { id: 6, file: { name: 'gros.md', size: 11 * 1024 * 1024 }, _body: 'x' },
        { id: 7, file: { name: '../evade.md', size: 7 }, _body: '# Evade' },
        { id: 8, file: { name: 'photo.jpg', size: 3 }, _body: 'jpg' },
        { id: 9, file: { name: 'echec.md', size: 4 }, _body: 'fail', _fail: true },
      ],
    });
    const brain = createTelegramBrain({ dataDir, createClient: fake.createClient });
    await login(brain);
    await brain.saveSettings({ channel: '@mon_canal', folder: '03_Telegram' });

    const result = await brain.sync({ vault, usedBytes: 0, limitBytes: 10 * 1024 * 1024 });
    expect(result.downloaded).toBe(4);
    expect(result.skipped).toBe(3);
    expect(result.lastMessageId).toBe(8);
    expect(result.folder).toBe('03_Telegram');
    expect(result.bytes).toBeGreaterThan(0);
    expect(result.warnings.some((warning: string) => warning.includes('Format ignoré') && warning.includes('outil.exe'))).toBe(true);
    expect(result.warnings.some((warning: string) => warning.includes('Format ignoré') && warning.includes('photo.jpg'))).toBe(true);
    expect(result.warnings.some((warning: string) => warning.includes('trop volumineux') && warning.includes('gros.md'))).toBe(true);
    expect(result.warnings.some((warning: string) => warning.includes('Téléchargement impossible') && warning.includes('echec.md') && warning.includes('réessayé'))).toBe(true);
    expect(result.failed).toEqual([{ id: 9, name: 'echec.md' }]);
    expect(fake.calls.iterMessages[0]).toEqual({
      channel: '@mon_canal',
      minId: 0,
      limit: 200,
      reverse: true,
    });
    expect(fake.calls.downloads).toEqual([2, 4, 5, 7, 9]);

    const dir = path.join(vault, '03_Telegram');
    expect(fs.readFileSync(path.join(dir, 'note-a.md'), 'utf8')).toBe('# Note A\nAlpha');
    const txt = fs.readFileSync(path.join(dir, 'note-b.md'), 'utf8');
    expect(txt).toContain('source: telegram');
    expect(txt).toContain('fichier: "note-b.txt"');
    expect(txt).toContain('Texte B!');
    const json = fs.readFileSync(path.join(dir, 'data.md'), 'utf8');
    expect(json).toContain('````json');
    expect(json).toContain('{"a":1}');
    expect(fs.readFileSync(path.join(dir, 'evade.md'), 'utf8')).toBe('# Evade');
    expect(fs.existsSync(path.join(vault, 'evade.md'))).toBe(false);
    expect(fs.existsSync(path.join(dir, 'outil.exe'))).toBe(false);
    expect(fs.existsSync(path.join(dir, 'gros.md'))).toBe(false);
    expect(fs.existsSync(path.join(dir, 'echec.md'))).toBe(false);
    expect(fs.readdirSync(dir).some((name) => name.includes('.tmp-'))).toBe(false);

    const status = brain.status();
    expect(status.lastSyncAt).not.toBe('');
    expect(status.syncedFiles).toBe(4);
    expect(status.syncedBytes).toBe(result.bytes);
    expect(status.lastMessageId).toBe(8);
    expect(status.lastError).toBe('');

    // Le message dont le téléchargement a échoué reste à traiter :
    // la synchronisation suivante reprend juste avant lui.
    fake.setMessages([
      { id: 9, file: { name: 'echec.md', size: 4 }, _body: 'reussi' },
      { id: 10, file: { name: 'nouvelle.md', size: 5 }, _body: '# New' },
    ]);
    const second = await brain.sync({ vault, usedBytes: 0, limitBytes: 10 * 1024 * 1024 });
    expect(fake.calls.iterMessages[1]).toEqual({
      channel: '@mon_canal',
      minId: 8,
      limit: 200,
      reverse: true,
    });
    expect(second.downloaded).toBe(2);
    expect(second.skipped).toBe(0);
    expect(second.lastMessageId).toBe(10);
    expect(second.warnings).toEqual([]);
    expect(fs.readFileSync(path.join(dir, 'note-a.md'), 'utf8')).toBe('# Note A\nAlpha');
    expect(fs.readFileSync(path.join(dir, 'echec.md'), 'utf8')).toBe('reussi');
    expect(fs.readFileSync(path.join(dir, 'nouvelle.md'), 'utf8')).toBe('# New');
    expect(brain.status().lastMessageId).toBe(10);
  });

  it('respecte la limite du cerveau, exige une connexion et signale une session expirée', async () => {
    const dataDir = tempDir();
    const vault = tempDir('nexus-vault-');
    await initArtifacts(dataDir);
    const fake = fakeTelegram({
      messages: [{ id: 1, file: { name: 'note.md', size: 20 }, _body: '01234567890123456789' }],
    });
    const brain = createTelegramBrain({ dataDir, createClient: fake.createClient });

    await expect(brain.sync({ vault, limitBytes: 1000 })).rejects.toThrow(/Connectez d’abord/);
    await login(brain);
    await expect(brain.sync({ vault, limitBytes: 1000 })).rejects.toThrow(/canal Telegram/);
    await brain.saveSettings({ channel: '@mon_canal', folder: '03_Telegram' });

    await expect(brain.sync({ vault, usedBytes: 100, limitBytes: 100 })).rejects.toThrow(/plein/);
    const blocked = await brain.sync({ vault, usedBytes: 100, limitBytes: 110 });
    expect(blocked.downloaded).toBe(0);
    expect(blocked.lastMessageId).toBe(0);
    expect(blocked.warnings).toContain('Limite du cerveau atteinte : synchronisation arrêtée.');
    expect(fs.existsSync(path.join(vault, '03_Telegram', 'note.md'))).toBe(false);
    expect(brain.status().lastMessageId).toBe(0);

    const retried = await brain.sync({ vault, usedBytes: 100, limitBytes: 1000 });
    expect(retried.downloaded).toBe(1);
    expect(retried.lastMessageId).toBe(1);
    expect(fs.readFileSync(path.join(vault, '03_Telegram', 'note.md'), 'utf8')).toBe('01234567890123456789');

    fake.setIterError('AUTH_KEY_UNREGISTERED');
    await expect(brain.sync({ vault, usedBytes: 0, limitBytes: 1000 })).rejects.toThrow(/Session Telegram expirée/);
    expect(brain.status().lastError).toMatch(/Session Telegram expirée/);

    // Un échec de téléchargement seul ne doit pas avancer le curseur.
    fake.setIterError('');
    fake.setMessages([
      { id: 2, file: { name: 'seul.md', size: 5 }, _body: '# Seul', _fail: true },
    ]);
    const pending = await brain.sync({ vault, usedBytes: 0, limitBytes: 1000 });
    expect(pending.downloaded).toBe(0);
    expect(pending.skipped).toBe(0);
    expect(pending.lastMessageId).toBe(1);
    expect(brain.status().lastMessageId).toBe(1);
    expect(brain.status().lastError).toBe('');

    const blockedVault = tempDir('nexus-vault-');
    fs.writeFileSync(path.join(blockedVault, '03_Telegram'), 'fichier bloque le dossier');
    await expect(brain.sync({ vault: blockedVault, usedBytes: 0, limitBytes: 1000 })).rejects.toThrow(/Dossier Telegram refusé/);
  });

  it('couvre les cas limites de connexion et de synchronisation', async () => {
    const dataDir = tempDir();
    const vault = tempDir('nexus-vault-');
    await initArtifacts(dataDir);
    const apiHash = API_HASH;

    const noSignup = fakeTelegram({ signUpRequired: true });
    const brainA = createTelegramBrain({ dataDir, createClient: noSignup.createClient });
    await brainA.loginStart({ apiId: 12345, apiHash, phone: PHONE });
    await expect(brainA.loginCode({ code: '12345' })).rejects.toThrow(/Aucun compte Telegram/);
    await brainA.logout();

    const noUser = fakeTelegram({ user: null });
    const brainB = createTelegramBrain({ dataDir, createClient: noUser.createClient });
    await brainB.loginStart({ apiId: 12345, apiHash, phone: PHONE });
    await expect(brainB.loginCode({ code: '12345' })).rejects.toThrow(/compte introuvable/);
    await brainB.logout();

    const noSession = fakeTelegram({ session: '' });
    const brainC = createTelegramBrain({ dataDir, createClient: noSession.createClient });
    await brainC.loginStart({ apiId: 12345, apiHash, phone: PHONE });
    await expect(brainC.loginCode({ code: '12345' })).rejects.toThrow(/Session Telegram invalide/);
    await brainC.logout();

    const fake = fakeTelegram({ messages: [] });
    const brain = createTelegramBrain({ dataDir, createClient: fake.createClient });
    await login(brain);
    const defaults = await brain.saveSettings({});
    expect(defaults).toMatchObject({ channel: '', folder: '03_Telegram' });
    await expect(brain.sync({ vault, usedBytes: 0, limitBytes: 1000 })).rejects.toThrow(/canal Telegram/);
    await brain.saveSettings({ channel: '@mon_canal', folder: '03_Telegram' });

    const empty = await brain.sync({ vault, usedBytes: 0, limitBytes: 1000 });
    expect(empty).toMatchObject({ ok: true, downloaded: 0, skipped: 0, bytes: 0, warnings: [] });
    expect(brain.status().lastSyncAt).not.toBe('');

    const dir = path.join(vault, '03_Telegram');
    fs.mkdirSync(path.join(dir, 'bloque.md'), { recursive: true });
    fake.setMessages([
      { id: 1, file: { name: 'bloque.md' }, _raw: new Uint8Array(Buffer.from('# Bloque')) },
      { id: 2, file: { name: 'texte.md' }, _body: '01234567890123456789' },
    ]);
    const partial = await brain.sync({
      vault,
      usedBytes: 100,
      limitBytes: 110,
      full: true,
    });
    expect(fake.calls.iterMessages[fake.calls.iterMessages.length - 1]).toEqual({
      channel: '@mon_canal',
      minId: 0,
      limit: 200,
      reverse: true,
    });
    expect(partial.downloaded).toBe(0);
    expect(partial.warnings.some((warning: string) => warning.includes('Écriture impossible'))).toBe(true);
    expect(partial.warnings).toContain('Limite du cerveau atteinte : synchronisation arrêtée.');
    expect(partial.lastMessageId).toBe(0);
    expect(brain.status().lastMessageId).toBe(0);

    const rawString = await brain.sync({ vault, usedBytes: 0, limitBytes: 1000 });
    expect(rawString.downloaded).toBe(1);
    expect(fs.readFileSync(path.join(dir, 'texte.md'), 'utf8')).toBe('01234567890123456789');
    expect(fs.existsSync(path.join(dir, 'bloque.md', 'x'))).toBe(false);

    const noArtifactsDir = tempDir();
    fs.writeFileSync(path.join(noArtifactsDir, 'telegram-brain.json'), 'contenu illisible');
    const unreadable = createTelegramBrain({ dataDir: noArtifactsDir, createClient: fake.createClient });
    expect(unreadable.status()).toMatchObject({ loggedIn: false, lastError: 'Configuration Telegram illisible.' });
    await expect(unreadable.saveSettings({ channel: '@x' })).rejects.toThrow(/illisible|indisponible/);
  });
});

describe('canal Telegram privé et volumes', () => {
  it('retrouve un canal TeleDrive privé par titre, lien privé ou identifiant', () => {
    const dialogs = [
      {
        id: '-1001234567890',
        title: 'TeleDrive',
        inputEntity: { channelId: 1234567890 },
        entity: { id: 1234567890, title: 'TeleDrive' },
      },
      {
        id: '-1002222222222',
        title: 'Autre',
        inputEntity: { channelId: 2222222222 },
        entity: { id: 2222222222, title: 'Autre', username: 'mon_canal' },
      },
    ];
    expect(matchChannelDialog(dialogs, 'TeleDrive')).toBe(dialogs[0]);
    expect(matchChannelDialog(dialogs, 'teledrive')).toBe(dialogs[0]);
    expect(matchChannelDialog(dialogs, 'https://t.me/c/1234567890/77')).toBe(dialogs[0]);
    expect(matchChannelDialog(dialogs, '-1001234567890')).toBe(dialogs[0]);
    expect(matchChannelDialog(dialogs, '@mon_canal')).toBe(dialogs[1]);
    expect(matchChannelDialog(dialogs, 'https://t.me/mon_canal/12')).toBe(dialogs[1]);
    expect(matchChannelDialog(dialogs, 'inconnu')).toBeNull();
    expect(matchChannelDialog(null, 'TeleDrive')).toBeNull();
    expect(matchChannelDialog(dialogs, '')).toBeNull();
    expect(parseChannelQuery('https://t.me/+AbC_12-x').invite).toBe('AbC_12-x');
    expect(parseChannelQuery('tg://join?invite=InviteHash').invite).toBe('InviteHash');
  });

  it('lit un canal de plus de 200 messages du plus ancien au plus récent sans en sauter', async () => {
    const dataDir = tempDir();
    const vault = tempDir('nexus-vault-');
    await initArtifacts(dataDir);
    const many = Array.from({ length: 205 }, (_, index) => ({
      id: index + 1,
      file: { name: `note-${index + 1}.md`, size: 4 },
      _body: '# N',
    }));
    const fake = fakeTelegram({ messages: many });
    const brain = createTelegramBrain({ dataDir, createClient: fake.createClient });
    await login(brain);
    await brain.saveSettings({ channel: '@mon_canal', folder: '03_Telegram' });

    const first = await brain.sync({ vault, usedBytes: 0, limitBytes: 10 * 1024 * 1024 });
    expect(first.downloaded).toBe(200);
    expect(first.lastMessageId).toBe(200);
    expect(fs.existsSync(path.join(vault, '03_Telegram', 'note-1.md'))).toBe(true);
    expect(fs.existsSync(path.join(vault, '03_Telegram', 'note-205.md'))).toBe(false);
    const second = await brain.sync({ vault, usedBytes: 0, limitBytes: 10 * 1024 * 1024 });
    expect(second.downloaded).toBe(5);
    expect(second.lastMessageId).toBe(205);
    expect(fs.existsSync(path.join(vault, '03_Telegram', 'note-205.md'))).toBe(true);
  });
});

describe('écriture en échec dans le cerveau', () => {
  it('ne marque pas le message comme traité et le réessaie à la prochaine synchronisation', async () => {
    const dataDir = tempDir();
    const vault = tempDir('nexus-vault-');
    await initArtifacts(dataDir);
    const fake = fakeTelegram({
      messages: [{ id: 5, file: { name: 'note.md', size: 7 }, _body: '# Ecrit' }],
    });
    const brain = createTelegramBrain({ dataDir, createClient: fake.createClient });
    await login(brain);
    await brain.saveSettings({ channel: '@mon_canal', folder: '03_Telegram' });

    const dir = path.join(vault, '03_Telegram');
    fs.mkdirSync(path.join(dir, 'note.md'), { recursive: true });
    const first = await brain.sync({ vault, usedBytes: 0, limitBytes: 10 * 1024 * 1024 });
    expect(first.downloaded).toBe(0);
    expect(first.skipped).toBe(0);
    expect(first.lastMessageId).toBe(4);
    expect(first.failed).toEqual([{ id: 5, name: 'note.md' }]);
    expect(
      first.warnings.some(
        (warning: string) =>
          warning.includes('Écriture impossible') &&
          warning.includes('note.md') &&
          warning.includes('réessayée'),
      ),
    ).toBe(true);
    expect(brain.status().lastMessageId).toBe(4);

    fs.rmSync(path.join(dir, 'note.md'), { recursive: true, force: true });
    const second = await brain.sync({ vault, usedBytes: 0, limitBytes: 10 * 1024 * 1024 });
    expect(fake.calls.iterMessages[1]).toEqual({
      channel: '@mon_canal',
      minId: 4,
      limit: 200,
      reverse: true,
    });
    expect(second.downloaded).toBe(1);
    expect(second.lastMessageId).toBe(5);
    expect(second.failed).toEqual([]);
    expect(fs.readFileSync(path.join(dir, 'note.md'), 'utf8')).toBe('# Ecrit');
    expect(brain.status().lastMessageId).toBe(5);

    // Un fichier dont l’écriture échoue toujours peut aussi être ignoré définitivement.
    fs.mkdirSync(path.join(dir, 'note2.md'), { recursive: true });
    fake.setMessages([
      { id: 6, file: { name: 'note2.md', size: 7 }, _body: '# Bloc2' },
      { id: 7, file: { name: 'suite.md', size: 6 }, _body: '# Suite' },
    ]);
    const blocked = await brain.sync({ vault, usedBytes: 0, limitBytes: 10 * 1024 * 1024 });
    expect(blocked.downloaded).toBe(1);
    expect(blocked.lastMessageId).toBe(5);
    expect(blocked.failed).toEqual([{ id: 6, name: 'note2.md' }]);
    expect(brain.status().lastMessageId).toBe(5);
    await brain.ignore({ ids: [6] });
    const afterIgnore = await brain.sync({ vault, usedBytes: 0, limitBytes: 10 * 1024 * 1024 });
    expect(afterIgnore.lastMessageId).toBe(7);
    expect(afterIgnore.warnings).toContain('Fichier ignoré définitivement : note2.md.');
    expect(fs.readFileSync(path.join(dir, 'suite.md'), 'utf8')).toBe('# Suite');
  });
});

describe('fichier en échec ignoré définitivement', () => {
  it('permet d’ignorer un fichier bloqué pour que les messages suivants avancent', async () => {
    const dataDir = tempDir();
    const vault = tempDir('nexus-vault-');
    await initArtifacts(dataDir);
    const fake = fakeTelegram({
      messages: [
        { id: 1, file: { name: 'avant.md', size: 6 }, _body: '# Avant' },
        { id: 2, file: { name: 'bloque.md', size: 7 }, _body: '# Bloc', _fail: true },
        { id: 3, file: { name: 'apres.md', size: 6 }, _body: '# Apres' },
      ],
    });
    const brain = createTelegramBrain({ dataDir, createClient: fake.createClient });
    await login(brain);
    await brain.saveSettings({ channel: '@mon_canal', folder: '03_Telegram' });

    const first = await brain.sync({ vault, usedBytes: 0, limitBytes: 10 * 1024 * 1024 });
    expect(first.downloaded).toBe(2);
    expect(first.lastMessageId).toBe(1);
    expect(first.failed).toEqual([{ id: 2, name: 'bloque.md' }]);
    expect(brain.status().lastMessageId).toBe(1);

    await expect(brain.ignore({ ids: [] })).rejects.toThrow(/Aucun fichier en échec/);
    await expect(brain.ignore({ ids: ['abc'] })).rejects.toThrow(/Identifiant de message/);
    const ignored = await brain.ignore({ ids: [2, 2] });
    expect(ignored).toMatchObject({ ok: true, ignored: 1 });
    const plain = artifacts.readText(path.join(dataDir, 'telegram-brain.json'));
    expect(plain).toContain('"ignoredIds"');

    const downloadsBefore = fake.calls.downloads.filter((id: number) => id === 2).length;
    const second = await brain.sync({ vault, usedBytes: 0, limitBytes: 10 * 1024 * 1024 });
    expect(second.downloaded).toBe(1);
    expect(second.lastMessageId).toBe(3);
    expect(second.failed).toEqual([]);
    expect(second.warnings).toContain('Fichier ignoré définitivement : bloque.md.');
    expect(fake.calls.downloads.filter((id: number) => id === 2).length).toBe(downloadsBefore);
    expect(brain.status().lastMessageId).toBe(3);

    fake.setMessages([
      { id: 1, file: { name: 'avant.md', size: 6 }, _body: '# Avant' },
      { id: 2, file: { name: 'bloque.md', size: 7 }, _body: '# Bloc', _fail: true },
      { id: 3, file: { name: 'apres.md', size: 6 }, _body: '# Apres' },
      { id: 4, file: { name: 'suite.md', size: 6 }, _body: '# Suite' },
    ]);
    const third = await brain.sync({ vault, usedBytes: 0, limitBytes: 10 * 1024 * 1024 });
    expect(third.downloaded).toBe(1);
    expect(third.lastMessageId).toBe(4);
    expect(fs.readFileSync(path.join(vault, '03_Telegram', 'suite.md'), 'utf8')).toBe('# Suite');

    // Même une synchronisation complète ne retente plus le fichier ignoré.
    const full = await brain.sync({ vault, usedBytes: 0, limitBytes: 10 * 1024 * 1024, full: true });
    expect(full.downloaded).toBe(3);
    expect(full.lastMessageId).toBe(4);
    expect(full.warnings).toContain('Fichier ignoré définitivement : bloque.md.');
    expect(fake.calls.downloads.filter((id: number) => id === 2).length).toBe(downloadsBefore);
  });
});

describe('synchronisation automatique Telegram', () => {
  it('suit le démarrage ou l’intervalle avec les mêmes filtres et la limite du cerveau', async () => {
    const dataDir = tempDir();
    const vault = tempDir('nexus-vault-');
    await initArtifacts(dataDir);
    const fake = fakeTelegram({
      messages: [
        { id: 1, file: { name: 'auto.md', size: 6 }, _body: '# Auto' },
        { id: 2, file: { name: 'photo.jpg', size: 3 }, _body: 'jpg' },
      ],
    });
    const brain = createTelegramBrain({ dataDir, createClient: fake.createClient });
    await login(brain);
    await brain.saveSettings({
      channel: '@mon_canal',
      folder: '03_Telegram',
      autoSync: 'startup',
    });
    let memoryState = { enabled: true, vault, usedBytes: 0, limitBytes: 10 * 1024 * 1024 };
    let storeSettings: any = { obsidianEnabled: true, obsidianVault: vault };
    const service = createTelegramService({
      brain,
      store: { getSettings: () => storeSettings },
      app: { getPath: () => tempDir('nexus-docs-') },
      memoryImpl: { status: async () => memoryState },
    });
    let clock = Date.now();
    const logs = { info: [] as any[], warn: [] as any[] };
    const log = {
      info: (...args: any[]) => logs.info.push(args),
      warn: (...args: any[]) => logs.warn.push(args),
    };
    const auto = createTelegramAutoSync({ service, now: () => clock, log });

    const first = await auto.tick();
    expect(first.downloaded).toBe(1);
    expect(first.skipped).toBe(1);
    expect(fs.readFileSync(path.join(vault, '03_Telegram', 'auto.md'), 'utf8')).toBe('# Auto');
    expect(fs.existsSync(path.join(vault, '03_Telegram', 'photo.jpg'))).toBe(false);
    expect(fake.calls.downloads).toEqual([1]);
    expect(await auto.tick()).toEqual({ skipped: 'startup-done' });

    await brain.saveSettings({ autoSync: 'interval', autoSyncInterval: 15 });
    expect(await auto.tick()).toEqual({ skipped: 'not-due' });
    fake.setMessages([{ id: 3, file: { name: 'encore.md', size: 8 }, _body: '# Encore' }]);
    clock = Date.now() + 16 * 60 * 1000;
    memoryState = { enabled: true, vault, usedBytes: 1024 - 4, limitBytes: 1024 };
    const limited = await auto.tick();
    expect(limited.downloaded).toBe(0);
    expect(limited.warnings).toContain('Limite du cerveau atteinte : synchronisation arrêtée.');
    expect(fs.existsSync(path.join(vault, '03_Telegram', 'encore.md'))).toBe(false);
    expect(brain.status().lastMessageId).toBe(2);

    memoryState = { enabled: true, vault, usedBytes: 0, limitBytes: 1024 };
    clock += 16 * 60 * 1000;
    const resumed = await auto.tick();
    expect(resumed.downloaded).toBe(1);
    expect(fs.readFileSync(path.join(vault, '03_Telegram', 'encore.md'), 'utf8')).toBe('# Encore');
    expect(brain.status().lastMessageId).toBe(3);
    expect(logs.info.length).toBeGreaterThanOrEqual(3);

    const paused = createTelegramAutoSync({ service, isPaused: () => true, now: () => clock, log });
    expect(await paused.tick()).toEqual({ skipped: 'paused' });

    storeSettings = { obsidianEnabled: false, obsidianVault: '' };
    const warnBefore = logs.warn.length;
    const failed = await createTelegramAutoSync({ service, now: () => clock, log }).tick();
    expect(failed.error).toMatch(/Activez d’abord le cerveau Obsidian/);
    expect(logs.warn.length).toBe(warnBefore + 1);

    storeSettings = { obsidianEnabled: true, obsidianVault: vault };
    memoryState = { enabled: false, vault, usedBytes: 0, limitBytes: 1024 };
    const disabledBrain = await createTelegramAutoSync({ service, now: () => clock, log }).tick();
    expect(disabledBrain.error).toMatch(/Activez d’abord le cerveau Obsidian/);

    memoryState = { enabled: true, vault, usedBytes: 0, limitBytes: 1024 };
    await brain.logout();
    expect(await auto.tick()).toEqual({ skipped: 'not-configured' });
    expect(() => createTelegramAutoSync({})).toThrow(/Service Telegram manquant/);

    const scheduled: string[] = [];
    const cleared: string[] = [];
    const timerAuto = createTelegramAutoSync({
      service,
      timers: {
        setTimeout: (fn: any) => {
          scheduled.push(`timeout:${typeof fn}`);
          return 11;
        },
        clearTimeout: (id: any) => cleared.push(`timeout:${id}`),
        setInterval: (fn: any) => {
          scheduled.push(`interval:${typeof fn}`);
          return 22;
        },
        clearInterval: (id: any) => cleared.push(`interval:${id}`),
      },
    });
    timerAuto.start();
    timerAuto.start();
    expect(scheduled).toEqual(['timeout:function', 'interval:function']);
    expect(timerAuto.isRunning()).toBe(false);
    timerAuto.stop();
    timerAuto.stop();
    expect(cleared).toEqual(['timeout:11', 'interval:22']);
  });

  it('attend la fin d’une synchronisation automatique en cours avant de continuer', async () => {
    let releaseSync: () => void = () => {};
    const gate = new Promise<void>((resolve) => {
      releaseSync = resolve;
    });
    let paused = false;
    const service = {
      brain: {
        status: () => ({
          loggedIn: true,
          channel: '@mon_canal',
          autoSync: 'interval',
          autoSyncInterval: 15,
          lastSyncAt: '',
        }),
      },
      syncNow: vi.fn(async () => {
        await gate;
        return { downloaded: 1, skipped: 0, bytes: 10 };
      }),
    };
    const auto = createTelegramAutoSync({
      service,
      isPaused: () => paused,
      log: { info: () => {}, warn: () => {} },
    });
    const running = auto.tick();
    expect(service.syncNow).toHaveBeenCalledTimes(1);
    expect(auto.isRunning()).toBe(true);
    paused = true;
    expect(await auto.tick()).toEqual({ skipped: 'paused' });
    let continued = false;
    const waiting = auto.waitForIdle().then(() => {
      continued = true;
    });
    await Promise.resolve();
    expect(continued).toBe(false);
    releaseSync();
    await waiting;
    expect(continued).toBe(true);
    expect(auto.isRunning()).toBe(false);
    await expect(running).resolves.toEqual({ downloaded: 1, skipped: 0, bytes: 10 });
    await expect(auto.waitForIdle()).resolves.toBeUndefined();
  });

  it('attend la fin d’une synchronisation manuelle en cours avant de continuer', async () => {
    let releaseSync: () => void = () => {};
    const gate = new Promise<void>((resolve) => {
      releaseSync = resolve;
    });
    let markStarted: () => void = () => {};
    const started = new Promise<void>((resolve) => {
      markStarted = resolve;
    });
    const fakeBrain = {
      status: () => ({ loggedIn: true, channel: '@mon_canal' }),
      sync: vi.fn(async () => {
        markStarted();
        await gate;
        return { downloaded: 1, skipped: 0, bytes: 10 };
      }),
    };
    const service = createTelegramService({
      brain: fakeBrain,
      store: { getSettings: () => ({ obsidianEnabled: true, obsidianVault: 'C:/vault' }) },
      app: { getPath: () => 'C:/Users/test/Documents' },
      memoryImpl: {
        status: async () => ({ enabled: true, vault: 'C:/vault', usedBytes: 0, limitBytes: 1000 }),
      },
    });
    const manual = service.syncNow({});
    await started;
    expect(fakeBrain.sync).toHaveBeenCalledTimes(1);
    let continued = false;
    const waiting = service.waitForIdle().then(() => {
      continued = true;
    });
    await Promise.resolve();
    expect(continued).toBe(false);
    releaseSync();
    await waiting;
    expect(continued).toBe(true);
    await expect(manual).resolves.toEqual({ downloaded: 1, skipped: 0, bytes: 10 });
    await expect(service.waitForIdle()).resolves.toBeUndefined();
  });
});

describe('canaux IPC Telegram', () => {
  it('enregistre les canaux et refuse la synchronisation sans cerveau actif', async () => {
    const dataDir = tempDir();
    await initArtifacts(dataDir);
    const handlers: Record<string, any> = {};
    const originalStatus = memory.status;
    try {
      registerTelegram({
        handle: (channel: string, fn: any) => {
          handlers[channel] = fn;
        },
        dataDir,
        store: { getSettings: () => ({ obsidianEnabled: false }) },
        app: { getPath: () => tempDir('nexus-docs-') },
      });
      expect(Object.keys(handlers).sort()).toEqual([
        'telegram:ignore',
        'telegram:login-code',
        'telegram:login-start',
        'telegram:logout',
        'telegram:save',
        'telegram:status',
        'telegram:sync',
      ]);
      expect(handlers['telegram:status']()).toMatchObject({ loggedIn: false, folder: '03_Telegram' });
      await expect(handlers['telegram:sync']({})).rejects.toThrow(/Activez d’abord le cerveau Obsidian/);
      await expect(handlers['telegram:save']({ channel: '@canal', folder: '../evade' })).rejects.toThrow(/refusé/i);
      await expect(handlers['telegram:ignore']({ ids: [] })).rejects.toThrow(/Aucun fichier en échec/);
      expect(await handlers['telegram:ignore']({ ids: [7] })).toMatchObject({ ok: true, ignored: 1 });
      const saved = await handlers['telegram:save']({ channel: '@canal', folder: '03_Telegram' });
      expect(saved.channel).toBe('@canal');

      memory.status = async () => ({ enabled: true, vault: tempDir('nexus-vault-'), usedBytes: 0, limitBytes: 1000 });
      const second: Record<string, any> = {};
      registerTelegram({
        handle: (channel: string, fn: any) => {
          second[channel] = fn;
        },
        dataDir,
        store: { getSettings: () => ({ obsidianEnabled: true, obsidianVault: 'C:/vault' }) },
        app: { getPath: () => 'C:/Users/test/Documents' },
      });
      await expect(second['telegram:sync']({})).rejects.toThrow(/Connectez d’abord votre compte Telegram/);

      memory.status = async () => ({ enabled: false, vault: 'C:/vault', usedBytes: 0, limitBytes: 1000 });
      await expect(second['telegram:sync']({})).rejects.toThrow(/Activez d’abord le cerveau Obsidian/);
    } finally {
      memory.status = originalStatus;
    }
  });
});
