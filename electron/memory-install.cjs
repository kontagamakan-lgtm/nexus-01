const fs = require('node:fs');
const path = require('node:path');
const { spawn } = require('node:child_process');

const INSTALL_TIMEOUT_MS = 120000;

function findObsidian() {
  const candidates = [
    process.env.LOCALAPPDATA && path.join(process.env.LOCALAPPDATA, 'Obsidian', 'Obsidian.exe'),
    process.env.LOCALAPPDATA &&
      path.join(process.env.LOCALAPPDATA, 'Programs', 'Obsidian', 'Obsidian.exe'),
    process.env.PROGRAMFILES && path.join(process.env.PROGRAMFILES, 'Obsidian', 'Obsidian.exe'),
    process.env['PROGRAMFILES(X86)'] &&
      path.join(process.env['PROGRAMFILES(X86)'], 'Obsidian', 'Obsidian.exe'),
  ].filter(Boolean);
  return candidates.find((file) => fs.existsSync(file)) || '';
}

function installObsidian(options = {}) {
  return new Promise((resolve) => {
    let settled = false;
    const find = typeof options.findObsidian === 'function' ? options.findObsidian : findObsidian;
    const spawnCommand = typeof options.spawn === 'function' ? options.spawn : spawn;
    const timeoutMs = Math.max(100, Number(options.timeoutMs) || INSTALL_TIMEOUT_MS);
    const finish = (value) => {
      if (settled) return;
      settled = true;
      resolve(value);
    };
    // Une installation existante suffit : inutile de relancer winget.
    let existing = false;
    try {
      existing = Boolean(find());
    } catch {
      existing = false;
    }
    if (existing) {
      finish({ ok: true, installed: true, alreadyInstalled: true, code: 0, output: '', error: '' });
      return;
    }
    let child;
    try {
      child = spawnCommand(
        'winget',
        [
          'install',
          '--id',
          'Obsidian.Obsidian',
          '-e',
          '--silent',
          '--accept-package-agreements',
          '--accept-source-agreements',
          '--disable-interactivity',
        ],
        { windowsHide: true },
      );
    } catch (err) {
      finish({ ok: false, installed: false, error: err.message });
      return;
    }
    let output = '';
    const timer = setTimeout(() => {
      try {
        child.kill();
      } catch {
        // Processus deja termine.
      }
      finish({
        ok: false,
        installed: Boolean(find()),
        error:
          'Délai d’installation dépassé. Installez Obsidian depuis obsidian.md, puis créez le vault dans Paramètres.',
      });
    }, timeoutMs);
    child.stdout?.on('data', (chunk) => {
      output += chunk;
    });
    child.stderr?.on('data', (chunk) => {
      output += chunk;
    });
    child.on('error', (err) => {
      clearTimeout(timer);
      const installed = Boolean(find());
      finish({
        ok: installed,
        installed,
        error: installed
          ? ''
          : err?.code === 'ENOENT'
            ? 'winget est introuvable sur ce Windows. Installez Obsidian depuis obsidian.md.'
            : err.message,
      });
    });
    child.on('close', (code) => {
      clearTimeout(timer);
      const installed = Boolean(find());
      finish({
        ok: code === 0 || installed,
        installed,
        code,
        output: output.slice(-400),
        error:
          code === 0 || installed
            ? ''
            : 'winget n’a pas pu installer Obsidian. Installez-le depuis obsidian.md.',
      });
    });
  });
}

module.exports = { findObsidian, installObsidian };
