import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';

export type RealCrypto = {
  key: Buffer;
  plaintexts: string[];
  encrypt: (value: string) => Promise<string>;
  decrypt: (value: string) => Promise<string>;
};

export function createRealCrypto(key = crypto.randomBytes(32), format = 'rt1'): RealCrypto {
  if (key.length !== 32) throw new Error('Clé AES-256 invalide.');
  const plaintexts: string[] = [];
  return {
    key,
    plaintexts,
    async encrypt(value: string) {
      plaintexts.push(value);
      const iv = crypto.randomBytes(12);
      const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
      const ciphertext = Buffer.concat([cipher.update(String(value), 'utf8'), cipher.final()]);
      const tag = cipher.getAuthTag();
      return `${format}.${iv.toString('base64')}.${tag.toString('base64')}.${ciphertext.toString('base64')}`;
    },
    async decrypt(value: string) {
      const parts = String(value).split('.');
      if (parts.length !== 4 || parts[0] !== format) throw new Error('Format chiffré inconnu.');
      const iv = Buffer.from(parts[1], 'base64');
      const tag = Buffer.from(parts[2], 'base64');
      const ciphertext = Buffer.from(parts[3], 'base64');
      if (iv.length !== 12 || tag.length !== 16) throw new Error('Enveloppe chiffrée invalide.');
      const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
      decipher.setAuthTag(tag);
      return Buffer.concat([decipher.update(ciphertext), decipher.final()]).toString('utf8');
    },
  };
}

export function createFileBackedCrypto(keyFile: string): RealCrypto & {
  removeKey: () => void;
  restoreKey: () => void;
} {
  const key = crypto.randomBytes(32);
  fs.mkdirSync(path.dirname(keyFile), { recursive: true });
  const writeKey = () => fs.writeFileSync(keyFile, key, { mode: 0o600 });
  writeKey();
  const inner = createRealCrypto(key);
  return {
    key,
    plaintexts: inner.plaintexts,
    async encrypt(value: string) {
      const current = fs.readFileSync(keyFile);
      if (!current.equals(key)) throw new Error('Clé de chiffrement modifiée.');
      return inner.encrypt(value);
    },
    decrypt: inner.decrypt,
    removeKey() {
      fs.rmSync(keyFile, { force: true });
    },
    restoreKey() {
      writeKey();
    },
  };
}

export type LocalProviderRequest = {
  method: string;
  url: string;
  authorization: string;
  body: {
    model?: string;
    stream?: boolean;
    messages?: Array<{ role: string; content: string }>;
    [key: string]: unknown;
  } | null;
};

export type LocalProviderReply =
  | string
  | {
      status?: number;
      content?: string;
      error?: string;
      delayMs?: number;
      hang?: boolean;
    };

export type LocalProviderHandler = (
  body: LocalProviderRequest['body'],
  index: number,
  req: http.IncomingMessage,
  res: http.ServerResponse,
) => LocalProviderReply | Promise<LocalProviderReply>;

export type LocalProvider = {
  baseUrl: string;
  requests: LocalProviderRequest[];
  close: () => Promise<void>;
};

export async function startLocalProvider(options: {
  replies?: LocalProviderReply[];
  handler?: LocalProviderHandler;
  defaultReply?: string;
} = {}): Promise<LocalProvider> {
  const requests: LocalProviderRequest[] = [];
  const server = http.createServer((req, res) => {
    let raw = '';
    req.setEncoding('utf8');
    req.on('data', (chunk) => {
      raw += String(chunk);
    });
    req.on('end', async () => {
      let body: LocalProviderRequest['body'] = null;
      try {
        body = raw ? (JSON.parse(raw) as LocalProviderRequest['body']) : null;
      } catch {
        body = null;
      }
      const index = requests.length;
      requests.push({
        method: String(req.method || ''),
        url: String(req.url || ''),
        authorization: String(req.headers.authorization || ''),
        body,
      });
      if (req.method !== 'POST' || req.url !== '/v1/chat/completions') {
        res.writeHead(404, { 'content-type': 'application/json' });
        res.end(JSON.stringify({ error: { message: 'Route inconnue' } }));
        return;
      }
      let reply: LocalProviderReply;
      try {
        if (options.handler) {
          reply = await options.handler(body, index, req, res);
        } else if (options.replies && index < options.replies.length) {
          reply = options.replies[index];
        } else {
          reply = options.defaultReply ?? 'Réponse locale.';
        }
      } catch (err) {
        res.writeHead(500, { 'content-type': 'application/json' });
        res.end(JSON.stringify({ error: { message: String((err as Error)?.message || err) } }));
        return;
      }
      const normalized = typeof reply === 'string' ? { content: reply } : reply;
      if (normalized.hang) return;
      if (normalized.delayMs) {
        await new Promise((resolve) => setTimeout(resolve, normalized.delayMs));
      }
      if (res.destroyed || res.writableEnded) return;
      const status = Number(normalized.status) || 200;
      if (status >= 400) {
        res.writeHead(status, { 'content-type': 'application/json' });
        res.end(JSON.stringify({ error: { message: normalized.error || 'Erreur locale' } }));
        return;
      }
      const content = normalized.content ?? '';
      res.writeHead(status, { 'content-type': 'application/json; charset=utf-8' });
      res.end(
        JSON.stringify({
          choices: [{ message: { role: 'assistant', content } }],
          usage: { total_tokens: Math.max(1, Math.ceil(content.length / 4)) },
        }),
      );
    });
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const address = server.address();
  if (!address || typeof address === 'string') {
    await new Promise<void>((resolve) => server.close(() => resolve()));
    throw new Error('Serveur local sans port.');
  }
  return {
    baseUrl: `http://127.0.0.1:${address.port}/v1`,
    requests,
    close: () =>
      new Promise<void>((resolve) => {
        server.close(() => resolve());
        server.closeAllConnections();
      }),
  };
}

export async function startHttpServer(
  handler: http.RequestListener,
): Promise<{ origin: string; port: number; close: () => Promise<void> }> {
  const server = http.createServer(handler);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const address = server.address();
  if (!address || typeof address === 'string') {
    await new Promise<void>((resolve) => server.close(() => resolve()));
    throw new Error('Serveur local sans port.');
  }
  return {
    origin: `http://127.0.0.1:${address.port}`,
    port: address.port,
    close: () =>
      new Promise<void>((resolve) => {
        server.close(() => resolve());
        server.closeAllConnections();
      }),
  };
}

export function populateManyFiles(dir: string, count: number, extension = '.md'): void {
  fs.mkdirSync(dir, { recursive: true });
  for (let index = 0; index < count; index += 1) {
    const name = `note-${String(index).padStart(5, '0')}${extension}`;
    fs.writeFileSync(path.join(dir, name), `# Note ${index}\n\nContenu de remplissage réel ${index}.`);
  }
}

export type ProcessResult = { code: number | null; stdout: string; stderr: string };

export function spawnCapture(
  command: string,
  args: string[],
  timeoutMs = 15000,
): Promise<ProcessResult> {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, { windowsHide: true });
    let stdout = '';
    let stderr = '';
    let settled = false;
    const timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      try {
        child.kill();
      } catch {
        // Processus déjà arrêté.
      }
      reject(new Error('Délai du processus dépassé.'));
    }, timeoutMs);
    child.stdout?.on('data', (chunk) => {
      stdout += String(chunk);
    });
    child.stderr?.on('data', (chunk) => {
      stderr += String(chunk);
    });
    child.on('error', (err) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      reject(err);
    });
    child.on('close', (code) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve({ code, stdout, stderr });
    });
  });
}

/** Crée un vrai script Node dans un dossier temporaire et lance un processus réel pour l'exécuter. */
export function createNodeProcessRunner(source: string): {
  script: string;
  dir: string;
  run: (args: string[], timeoutMs?: number) => Promise<ProcessResult>;
  cleanup: () => void;
} {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'nexus-process-'));
  const script = path.join(dir, 'fixture.cjs');
  fs.writeFileSync(script, source, 'utf8');
  return {
    script,
    dir,
    run: (args, timeoutMs = 15000) => spawnCapture(process.execPath, [script, ...args], timeoutMs),
    cleanup: () => fs.rmSync(dir, { recursive: true, force: true }),
  };
}
