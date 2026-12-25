import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { afterEach, describe, expect, it } from 'vitest';

const require = createRequire(import.meta.url);
const paths = require('../electron/paths.cjs') as {
  normalizeRoot: (input: unknown) => string;
  requiredRoot: (settings: unknown) => string;
  resolveInside: (root: string, input?: unknown, options?: { mustExist?: boolean }) => string;
  resolveDir: (settings: unknown, input?: string, options?: { mustExist?: boolean }) => string;
  relativeInside: (root: string, target: string) => boolean;
  formatBytes: (bytes: unknown) => string;
  parseDomains: (value: unknown) => Set<string>;
  hostAllowed: (hostname: unknown, domains: Iterable<string>) => boolean;
  isPrivateHost: (hostname: unknown) => boolean;
  checkSegments: (input: unknown) => void;
};
const security = require('../electron/security.cjs') as {
  MASK: string;
  isSecretKey: (key: unknown) => boolean;
  redactText: (value: unknown) => string;
  redactValue: (value: unknown, depth?: number) => unknown;
  maskSecret: (value: unknown) => string;
  safePreview: (value: unknown, maxChars?: number) => string;
};

const tempDirs: string[] = [];

function tempDir(): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'nexus-paths-'));
  tempDirs.push(dir);
  return dir;
}

afterEach(() => {
  for (const dir of tempDirs.splice(0)) {
    try {
      fs.rmSync(dir, { recursive: true, force: true });
    } catch {
      // Dossier temporaire déjà supprimé.
    }
  }
});

describe('chemins autorisés', () => {
  it('normalise et vérifie la racine autorisée', () => {
    const root = tempDir();
    const file = path.join(root, 'fichier.txt');
    fs.writeFileSync(file, 'x');
    expect(paths.normalizeRoot('   ')).toBe('');
    expect(paths.normalizeRoot(42)).toBe(path.resolve('42'));
    expect(paths.normalizeRoot(` ${root} `)).toBe(path.resolve(root));
    expect(paths.normalizeRoot(path.parse(root).root)).toBe('');
    expect(paths.requiredRoot({ allowedRoot: root })).toBe(path.resolve(root));
    expect(() => paths.requiredRoot(null)).toThrow(/dossier de travail/i);
    expect(() => paths.requiredRoot({ allowedRoot: '' })).toThrow(/dossier de travail/i);
    expect(() => paths.requiredRoot({ allowedRoot: file })).toThrow(/pas un dossier/);
    expect(() => paths.requiredRoot({ allowedRoot: path.join(root, 'absent') })).toThrow(/introuvable/);
  });

  it('confine les chemins et refuse les évasions', () => {
    const root = tempDir();
    const outside = tempDir();
    const driveRoot = path.parse(root).root;
    fs.mkdirSync(path.join(root, 'sous'));
    fs.writeFileSync(path.join(root, 'sous', 'ok.txt'), 'ok');
    fs.writeFileSync(path.join(outside, 'secret.txt'), 'secret');
    const junction = path.join(root, 'lien');
    try {
      fs.symlinkSync(outside, junction, 'junction');
    } catch {
      // Création de lien indisponible sur ce compte Windows.
    }

    expect(paths.relativeInside(root, root)).toBe(true);
    expect(paths.relativeInside(root, path.join(root, 'a'))).toBe(true);
    expect(paths.relativeInside(root, outside)).toBe(false);
    expect(paths.resolveInside(root, '.')).toBe(path.resolve(root));
    expect(paths.resolveInside(root, '')).toBe(path.resolve(root));
    expect(paths.resolveInside(root, 42)).toBe(path.resolve(root));
    expect(paths.resolveInside(root, 'sous/ok.txt', { mustExist: true })).toBe(
      path.resolve(root, 'sous', 'ok.txt'),
    );
    expect(paths.resolveInside(root, path.join(root, 'sous', 'neuf.txt'))).toBe(
      path.resolve(root, 'sous', 'neuf.txt'),
    );
    expect(paths.resolveInside(root, path.join(root, 'sous', 'ok.txt'))).toBe(
      path.resolve(root, 'sous', 'ok.txt'),
    );
    expect(paths.resolveDir({ allowedRoot: root }, 'sous')).toBe(path.resolve(root, 'sous'));
    expect(paths.resolveDir({ allowedRoot: root })).toBe(path.resolve(root));
    expect(() => paths.resolveInside(root, '../secret.txt')).toThrow(/sort du dossier/);
    expect(paths.resolveInside(root, 'a/../b')).toBe(path.resolve(root, 'b'));
    expect(() => paths.resolveInside(root, 'dossier/a:flux')).toThrow(/NTFS/);
    expect(() => paths.resolveInside(root, 'CON')).toThrow(/réservé/);
    expect(() => paths.resolveInside(root, path.join(outside, 'secret.txt'))).toThrow(/sort du dossier/);
    expect(() => paths.resolveInside(root, 'absent.txt', { mustExist: true })).toThrow(/introuvable/);
    expect(() => paths.resolveInside(driveRoot, '.')).toThrow(/racine du disque/);
    expect(() => paths.checkSegments('..')).toThrow(/\.\./);
    expect(() => paths.checkSegments('C:flux')).toThrow(/NTFS/);
    expect(() => paths.checkSegments('NUL.txt')).toThrow(/réservé/);
    expect(() => paths.checkSegments('dossier/fichier.txt')).not.toThrow();
    if (fs.existsSync(junction)) {
      expect(() => paths.resolveInside(root, 'lien/secret.txt', { mustExist: true })).toThrow(
        /lien sort/,
      );
    }
  });

  it('formate les octets et filtre les domaines', () => {
    expect(paths.formatBytes(0)).toBe('0 o');
    expect(paths.formatBytes(-50)).toBe('0 o');
    expect(paths.formatBytes(512)).toBe('512 o');
    expect(paths.formatBytes('abc')).toBe('0 o');
    expect(paths.formatBytes(1024)).toBe('1 Ko');
    expect(paths.formatBytes(1536)).toContain('Ko');
    expect(paths.formatBytes(1024 ** 2)).toBe('1 Mo');
    expect(paths.formatBytes(1024 ** 3)).toBe('1 Go');
    expect(paths.formatBytes(1024 ** 4)).toBe('1 To');
    expect(paths.formatBytes(1024 ** 5)).toContain('To');

    const domains = paths.parseDomains('*.Exemple.test, foo.test;; https://bar.test');
    expect([...domains]).toEqual(['exemple.test', 'foo.test', 'https://bar.test']);
    expect([...paths.parseDomains([' A.test ', '', null])]).toEqual(['a.test']);
    expect([...paths.parseDomains(42)]).toEqual(['42']);
    expect(paths.hostAllowed('exemple.test', domains)).toBe(true);
    expect(paths.hostAllowed('api.exemple.test', domains)).toBe(true);
    expect(paths.hostAllowed('', domains)).toBe(false);
    expect(paths.hostAllowed(null, domains)).toBe(false);
    expect(paths.hostAllowed('exemple.test.evil', domains)).toBe(false);
  });

  it('détecte les adresses privées IPv4, IPv6 et locales', () => {
    expect(paths.isPrivateHost('')).toBe(true);
    expect(paths.isPrivateHost('localhost')).toBe(true);
    expect(paths.isPrivateHost('api.localhost')).toBe(true);
    expect(paths.isPrivateHost('machine.local')).toBe(true);
    expect(paths.isPrivateHost('service.internal')).toBe(true);
    expect(paths.isPrivateHost('8.8.8.8')).toBe(false);
    expect(paths.isPrivateHost('1.1.1.1')).toBe(false);
    expect(paths.isPrivateHost('172.32.0.1')).toBe(false);
    expect(paths.isPrivateHost('192.169.0.1')).toBe(false);
    expect(paths.isPrivateHost('0.1.2.3')).toBe(true);
    expect(paths.isPrivateHost('10.1.2.3')).toBe(true);
    expect(paths.isPrivateHost('127.0.0.1')).toBe(true);
    expect(paths.isPrivateHost('100.64.0.1')).toBe(true);
    expect(paths.isPrivateHost('100.127.255.255')).toBe(true);
    expect(paths.isPrivateHost('100.128.0.1')).toBe(false);
    expect(paths.isPrivateHost('169.254.1.1')).toBe(true);
    expect(paths.isPrivateHost('172.16.0.1')).toBe(true);
    expect(paths.isPrivateHost('172.31.255.255')).toBe(true);
    expect(paths.isPrivateHost('192.168.1.1')).toBe(true);
    expect(paths.isPrivateHost('198.18.0.1')).toBe(true);
    expect(paths.isPrivateHost('198.19.0.1')).toBe(true);
    expect(paths.isPrivateHost('198.20.0.1')).toBe(false);
    expect(paths.isPrivateHost('224.0.0.1')).toBe(true);
    expect(paths.isPrivateHost('255.255.255.255')).toBe(true);
    expect(paths.isPrivateHost('localhost.')).toBe(true);
    expect(paths.isPrivateHost('[::1]')).toBe(true);
    expect(paths.isPrivateHost('::')).toBe(true);
    expect(paths.isPrivateHost('fc00::1')).toBe(true);
    expect(paths.isPrivateHost('fe80::1')).toBe(true);
    expect(paths.isPrivateHost('ff02::1')).toBe(true);
    expect(paths.isPrivateHost('::ffff:127.0.0.1')).toBe(true);
    expect(paths.isPrivateHost('::ffff:8.8.8.8')).toBe(false);
    expect(paths.isPrivateHost('::ffff:192.168.1.1')).toBe(true);
    expect(paths.isPrivateHost('::10.0.0.1')).toBe(true);
    expect(paths.isPrivateHost('64:ff9b::10.0.0.1')).toBe(true);
    expect(paths.isPrivateHost('64:ff9b::8.8.8.8')).toBe(false);
    expect(paths.isPrivateHost('2002:0a00:0001::1')).toBe(true);
    expect(paths.isPrivateHost('2002:0808:0808::1')).toBe(false);
    expect(paths.isPrivateHost('2606:4700:4700::1111')).toBe(false);
    expect(paths.isPrivateHost('::1::2')).toBe(false);
    expect(paths.isPrivateHost('1:2:3:4:5:6:7:8:9')).toBe(false);
    expect(paths.isPrivateHost('1:2:3:4:5:6:7::8')).toBe(false);
    expect(paths.isPrivateHost('::ffff:1.2.3')).toBe(false);
    expect(paths.isPrivateHost('::ffff:999.2.3.4')).toBe(false);
    expect(paths.isPrivateHost('abcd::1')).toBe(false);
    expect(paths.isPrivateHost('::12345')).toBe(false);
    expect(paths.isPrivateHost('fe80::1%eth0')).toBe(true);
    expect(paths.isPrivateHost('FE80::1')).toBe(true);
  });
});

describe('masquage des secrets', () => {
  it('reconnaît les noms de clés sensibles', () => {
    expect(security.isSecretKey('')).toBe(false);
    expect(security.isSecretKey(null)).toBe(false);
    expect(security.isSecretKey('nom')).toBe(false);
    expect(security.isSecretKey('apiKey')).toBe(true);
    expect(security.isSecretKey('mon-token-perso')).toBe(true);
    expect(security.isSecretKey('X-Api-Key')).toBe(true);
  });

  it('masque les secrets dans un texte', () => {
    expect(security.redactText(42)).toBe('42');
    expect(security.redactText(null)).toBe('');
    expect(security.redactText('texte ordinaire')).toBe('texte ordinaire');
    expect(security.redactText('a'.repeat(400001)).length).toBe(400001);
    expect(security.redactText('-----BEGIN RSA PRIVATE KEY-----\nabc\n-----END RSA PRIVATE KEY-----')).toContain(
      '[MASQUÉ:clé privée]',
    );
    expect(security.redactText('https://user:motdepasse@exemple.test')).toContain(
      '[MASQUÉ:mot de passe]',
    );
    expect(security.redactText('Bearer abcdefghijklmnop')).toContain('[MASQUÉ:jeton]');
    const jwt = 'eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxMjM0NTY3ODkwIn0.signature12345';
    expect(security.redactText(jwt)).toBe('[MASQUÉ:jeton]');
    expect(security.redactText('sk-proj-abcdefghijklmnop')).toContain('[MASQUÉ:clé API]');
    expect(security.redactText('ghp_abcdefghijklmnop')).toContain('[MASQUÉ:jeton]');
    expect(security.redactText('xoxb-1234567890-abcdef')).toContain('[MASQUÉ:jeton]');
    expect(security.redactText('AIzaSyA123456789012345678901234')).toContain('[MASQUÉ:clé API]');
    expect(security.redactText('AKIAABCDEFGHIJKLMNOP')).toContain('[MASQUÉ:clé API]');
    expect(security.redactText('password=supersecret')).toBe('password=[MASQUÉ:secret]');
  });

  it('masque récursivement les structures', () => {
    expect(security.redactValue(5)).toBe(5);
    expect(security.redactValue(true)).toBe(true);
    expect(security.redactValue(null)).toBeNull();
    expect(security.redactValue(undefined)).toBeUndefined();
    expect(security.redactValue('secret sk-proj-abcdefghijklmnop')).toContain('[MASQUÉ');
    expect(security.redactValue(new Error('Bearer abcdefghijklmnop'))).toContain('[MASQUÉ');
    let deep: unknown = 'fond';
    for (let index = 0; index < 8; index += 1) deep = { niveau: deep };
    expect(JSON.stringify(security.redactValue(deep))).toContain('[tronqué]');
    const array = security.redactValue(Array.from({ length: 110 }, (_, index) => index)) as number[];
    expect(array).toHaveLength(100);
    const big: Record<string, unknown> = {};
    for (let index = 0; index < 130; index += 1) big[`k${index}`] = index;
    const masked = security.redactValue(big) as Record<string, unknown>;
    expect(masked.__tronque).toBe(true);
    expect(Object.keys(masked)).toHaveLength(121);
    expect(security.redactValue({ password: 'abc', apiKey: 'def', normal: { token: 'ghi' } })).toEqual({
      password: security.MASK,
      apiKey: security.MASK,
      normal: { token: security.MASK },
    });
  });

  it('masque une valeur courte et produit un aperçu sûr', () => {
    expect(security.maskSecret('')).toBe('');
    expect(security.maskSecret(null)).toBe('');
    expect(security.maskSecret('secret')).toBe('••••••••');
    expect(security.safePreview('bonjour   le   monde', 8)).toBe('bonjour ');
    expect(security.safePreview({ apiKey: 'sk-proj-abcdefghijklmnop', nom: 'test' })).toContain(
      security.MASK,
    );
    expect(security.safePreview(null)).toBe('null');
    expect(security.safePreview({ a: 'x   y' }).length).toBeLessThanOrEqual(300);
  });
});
