const os = require('node:os');
const path = require('node:path');
const { ValidationError } = require('./errors.cjs');
const { BRAIN_LIMIT } = require('./validate.cjs');

function normalizeLimitMb(value) {
  const number = Number(value);
  if (!Number.isFinite(number)) return BRAIN_LIMIT.default;
  return Math.min(BRAIN_LIMIT.max, Math.max(BRAIN_LIMIT.min, Math.round(number)));
}

function checkedLimitMb(value) {
  if (value === undefined || value === null || value === '') return BRAIN_LIMIT.default;
  const number = Number(value);
  const rounded = Math.round(number);
  if (!Number.isFinite(number) || rounded < BRAIN_LIMIT.min || rounded > BRAIN_LIMIT.max) {
    throw new ValidationError(
      `La taille du cerveau doit être comprise entre ${BRAIN_LIMIT.min} Mo et ${BRAIN_LIMIT.max} Mo.`,
    );
  }
  return rounded;
}

function formatBrainSize(limitMb) {
  if (limitMb >= 1024) {
    const go = limitMb / 1024;
    return `${go.toLocaleString('fr-FR', { maximumFractionDigits: 2 })} Go`;
  }
  return `${limitMb} Mo`;
}

function formatDiskBytes(bytes) {
  if (bytes >= 1024 ** 3) {
    return `${(bytes / 1024 ** 3).toLocaleString('fr-FR', { maximumFractionDigits: 1 })} Go`;
  }
  if (bytes >= 1024 ** 2) return `${Math.round(bytes / 1024 ** 2)} Mo`;
  return `${Math.max(1, Math.round(bytes / 1024))} Ko`;
}

function limit(promise, ms, message) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(message)), ms);
    promise.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (err) => {
        clearTimeout(timer);
        reject(err);
      },
    );
  });
}

function defaultVault(base) {
  const documents = base || path.join(os.homedir(), 'Documents');
  return path.join(documents, 'OmniAgent_Brain');
}

function slug(value, fallback) {
  const clean = String(value || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 36);
  return clean || fallback;
}

function stamp(value) {
  const date = value ? new Date(value) : new Date();
  const safe = Number.isNaN(date.getTime()) ? new Date() : date;
  return safe.toISOString().slice(0, 16).replace('T', '-').replace(':', '-');
}

function yaml(value) {
  return JSON.stringify(String(value ?? ''));
}

module.exports = {
  normalizeLimitMb,
  checkedLimitMb,
  formatBrainSize,
  formatDiskBytes,
  limit,
  defaultVault,
  slug,
  stamp,
  yaml,
};
