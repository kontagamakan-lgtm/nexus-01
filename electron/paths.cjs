const fs = require('node:fs');
const net = require('node:net');
const path = require('node:path');
const { ValidationError } = require('./errors.cjs');

const RESERVED = /^(con|prn|aux|nul|com[1-9]|lpt[1-9])(\..*)?$/i;

function normalizeRoot(input) {
  const raw = String(input || '').trim();
  if (!raw) return '';
  const resolved = path.resolve(raw);
  if (path.parse(resolved).root === resolved) return '';
  return resolved;
}

function requiredRoot(settings) {
  const root = normalizeRoot(settings?.allowedRoot);
  if (!root) {
    throw new ValidationError(
      'Choisissez d’abord un dossier de travail autorisé dans l’onglet Agent.',
    );
  }
  try {
    const stat = fs.statSync(root);
    if (!stat.isDirectory()) throw new ValidationError('Le dossier autorisé n’est pas un dossier.');
  } catch (err) {
    if (err instanceof ValidationError) throw err;
    throw new ValidationError('Le dossier autorisé est introuvable. Choisissez-le dans l’onglet Agent.');
  }
  return root;
}

function relativeInside(root, target) {
  const rel = path.relative(root, target);
  return rel === '' || (!rel.startsWith('..') && !path.isAbsolute(rel));
}

function realOrNearest(target) {
  let cursor = path.resolve(target);
  const tail = [];
  while (true) {
    try {
      const real = fs.realpathSync.native ? fs.realpathSync.native(cursor) : fs.realpathSync(cursor);
      return { base: real, tail: tail.reverse() };
    } catch (err) {
      if (err?.code !== 'ENOENT' && err?.code !== 'ENOTDIR') throw err;
      const parent = path.dirname(cursor);
      if (parent === cursor) return { base: cursor, tail: tail.reverse() };
      tail.push(path.basename(cursor));
      cursor = parent;
    }
  }
}

function checkSegments(input) {
  const parts = String(input || '').split(/[\\/]+/).filter(Boolean);
  for (const part of parts) {
    if (part === '..') throw new ValidationError('Les chemins avec « .. » sont refusés.');
    if (part.includes(':')) throw new ValidationError('Les flux NTFS ne sont pas autorisés.');
    if (RESERVED.test(part)) throw new ValidationError('Nom de fichier réservé par Windows.');
  }
}

function resolveInside(root, input = '.', options = {}) {
  const raw = typeof input === 'string' ? input.trim() : '';
  const requested = raw || '.';
  const rootResolved = path.resolve(root);
  const rootReal = realOrNearest(rootResolved).base;
  const lexical = path.isAbsolute(requested) ? path.resolve(requested) : path.resolve(rootResolved, requested);
  const lexicalInRoot = relativeInside(rootResolved, lexical);
  if (!lexicalInRoot && !relativeInside(rootReal, lexical)) {
    throw new ValidationError('Ce chemin sort du dossier autorisé.');
  }
  const relative = path.relative(lexicalInRoot ? rootResolved : rootReal, lexical);
  checkSegments(relative);
  if (path.parse(lexical).root === lexical) {
    throw new ValidationError('La racine du disque n’est pas autorisée.');
  }
  const { base, tail } = realOrNearest(lexical);
  const realTarget = tail.length ? path.join(base, ...tail) : base;
  if (!relativeInside(rootReal, realTarget)) {
    throw new ValidationError('Ce lien sort du dossier autorisé.');
  }
  if (options.mustExist) {
    try {
      fs.lstatSync(realTarget);
    } catch {
      throw new ValidationError('Fichier ou dossier introuvable.');
    }
  }
  // Garde le préfixe fourni (chemin court Windows RUNNER~1, lien ou lecteur)
  // pour que path.relative(root, résultat) reste correct chez les appelants.
  return relative ? path.resolve(rootResolved, relative) : rootResolved;
}

function resolveDir(settings, input = '.', options = {}) {
  const root = requiredRoot(settings);
  return resolveInside(root, input, options);
}

function formatBytes(bytes) {
  const value = Math.max(0, Number(bytes) || 0);
  if (value < 1024) return `${Math.round(value)} o`;
  const units = ['Ko', 'Mo', 'Go', 'To'];
  let size = value / 1024;
  let index = 0;
  while (size >= 1024 && index < units.length - 1) {
    size /= 1024;
    index += 1;
  }
  return `${size.toLocaleString('fr-FR', { maximumFractionDigits: 1 })} ${units[index]}`;
}

function parseDomains(value) {
  const list = Array.isArray(value) ? value : String(value || '').split(/[\s,;]+/);
  return new Set(
    list
      .map((item) => String(item || '').trim().toLowerCase())
      .filter(Boolean)
      .map((item) => item.replace(/^\*\./, '')),
  );
}

function hostAllowed(hostname, domains) {
  const host = String(hostname || '').toLowerCase();
  if (!host) return false;
  for (const domain of domains) {
    if (host === domain || host.endsWith(`.${domain}`)) return true;
  }
  return false;
}

function ipv4IsPrivate(octets) {
  if (
    !Array.isArray(octets) ||
    octets.length !== 4 ||
    octets.some((value) => !Number.isInteger(value) || value < 0 || value > 255)
  ) {
    return true;
  }
  const [first, second] = octets;
  if (first === 0 || first === 10 || first === 127) return true;
  if (first === 100 && second >= 64 && second <= 127) return true;
  if (first === 169 && second === 254) return true;
  if (first === 172 && second >= 16 && second <= 31) return true;
  if (first === 192 && second === 168) return true;
  if (first === 198 && (second === 18 || second === 19)) return true;
  if (first >= 224) return true;
  return false;
}

function expandIpv6(hostname) {
  let raw = String(hostname || '')
    .toLowerCase()
    .replace(/^\[|\]$/g, '')
    .split('%')[0];
  if (!raw || !raw.includes(':')) return null;
  if (raw.includes('.')) {
    const colon = raw.lastIndexOf(':');
    if (colon < 0) return null;
    const octets = raw
      .slice(colon + 1)
      .split('.')
      .map(Number);
    if (octets.length !== 4 || octets.some((value) => !Number.isInteger(value) || value < 0 || value > 255)) {
      return null;
    }
    raw = `${raw.slice(0, colon + 1)}${((octets[0] << 8) | octets[1]).toString(16)}:${((octets[2] << 8) | octets[3]).toString(16)}`;
  }
  const halves = raw.split('::');
  if (halves.length > 2) return null;
  const head = halves[0] ? halves[0].split(':') : [];
  const tail = halves.length === 2 && halves[1] ? halves[1].split(':') : [];
  const missing = 8 - head.length - tail.length;
  if (missing < 0 || (halves.length === 2 && missing < 1)) return null;
  const groups = halves.length === 2 ? [...head, ...Array(missing).fill('0'), ...tail] : head;
  if (groups.length !== 8) return null;
  const words = groups.map((group) => parseInt(group, 16));
  if (words.some((word) => !Number.isInteger(word) || word < 0 || word > 0xffff)) return null;
  return words;
}

function ipv6IsPrivate(hostname) {
  const words = expandIpv6(hostname);
  if (!words) return true;
  if (words.every((word) => word === 0)) return true;
  if (words.slice(0, 7).every((word) => word === 0) && words[7] === 1) return true;
  if ((words[0] & 0xfe00) === 0xfc00) return true;
  if ((words[0] & 0xffc0) === 0xfe80) return true;
  if ((words[0] & 0xff00) === 0xff00) return true;
  const embedded = [words[6] >> 8, words[6] & 0xff, words[7] >> 8, words[7] & 0xff];
  if (words.slice(0, 5).every((word) => word === 0) && words[5] === 0xffff) {
    return ipv4IsPrivate(embedded);
  }
  if (words.slice(0, 6).every((word) => word === 0)) return ipv4IsPrivate(embedded);
  if (words[0] === 0x0064 && words[1] === 0xff9b && words.slice(2, 6).every((word) => word === 0)) {
    return ipv4IsPrivate(embedded);
  }
  if (words[0] === 0x2002) {
    return ipv4IsPrivate([words[1] >> 8, words[1] & 0xff, words[2] >> 8, words[2] & 0xff]);
  }
  return false;
}

function isPrivateHost(hostname) {
  const host = String(hostname || '')
    .toLowerCase()
    .replace(/^\[|\]$/g, '')
    .split('%')[0]
    .replace(/\.+$/, '');
  if (!host) return true;
  if (host === 'localhost' || host.endsWith('.localhost')) return true;
  if (host.endsWith('.local') || host.endsWith('.internal')) return true;
  const family = net.isIP(host);
  if (family === 4) return ipv4IsPrivate(host.split('.').map(Number));
  if (family === 6) return ipv6IsPrivate(host);
  return false;
}

module.exports = {
  normalizeRoot,
  requiredRoot,
  resolveInside,
  resolveDir,
  relativeInside,
  formatBytes,
  parseDomains,
  hostAllowed,
  isPrivateHost,
  checkSegments,
};
