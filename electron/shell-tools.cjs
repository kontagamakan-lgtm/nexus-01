const childProcess = require('node:child_process');
const fs = require('node:fs');
const { ValidationError } = require('./errors.cjs');
const { redactText } = require('./security.cjs');
const { resolveInside } = require('./paths.cjs');

const MAX_OUTPUT = 8000;
const MAX_TIMEOUT_MS = 120000;

function createShellTools(options = {}) {
  const spawnImpl = options.spawnImpl || childProcess.spawn;

  function settings(ctx) {
    if (!ctx?.settings?.shellEnabled) throw new ValidationError('Le shell est désactivé dans les réglages.');
    return ctx.settings;
  }

  function resolveCwd(ctx, cwd) {
    const root = String(ctx?.settings?.allowedRoot || '').trim();
    if (!root) {
      if (cwd && cwd !== '.') throw new ValidationError('Définissez un dossier autorisé avant d’utiliser un dossier de travail.');
      return process.cwd();
    }
    const target = resolveInside(root, cwd || '.', { mustExist: true });
    if (!fs.statSync(target).isDirectory()) throw new ValidationError('Le dossier de travail n’est pas un dossier.');
    return target;
  }

  function buildCommand(command, shell) {
    const isWin = process.platform === 'win32';
    const choice = shell || 'auto';
    if (isWin) {
      if (choice === 'cmd') {
        return { file: process.env.ComSpec || 'cmd.exe', args: ['/d', '/s', '/c', command], windowsVerbatimArguments: true, label: 'cmd' };
      }
      if (choice === 'bash') return { file: 'bash.exe', args: ['-lc', command], label: 'bash' };
      return { file: 'powershell.exe', args: ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-Command', command], label: 'powershell' };
    }
    if (choice === 'bash') return { file: 'bash', args: ['-lc', command], label: 'bash' };
    return { file: '/bin/sh', args: ['-lc', command], label: 'sh' };
  }

  function killTree(child) {
    try {
      if (process.platform === 'win32' && child.pid) {
        spawnImpl('taskkill.exe', ['/pid', String(child.pid), '/T', '/F'], { stdio: 'ignore', windowsHide: true });
      } else {
        child.kill('SIGKILL');
      }
    } catch {
      try {
        child.kill();
      } catch {
        // Processus déjà terminé.
      }
    }
  }

  function run({ command, cwd, timeoutMs, shell }) {
    const built = buildCommand(command, shell);
    const started = Date.now();
    return new Promise((resolve, reject) => {
      let child;
      try {
        child = spawnImpl(built.file, built.args, {
          cwd,
          windowsHide: true,
          windowsVerbatimArguments: Boolean(built.windowsVerbatimArguments),
          stdio: ['ignore', 'pipe', 'pipe'],
          env: { ...process.env, NEXUS_SHELL: '1' },
        });
      } catch (err) {
        reject(new ValidationError(`Shell indisponible : ${String(err?.message || 'erreur').slice(0, 120)}`));
        return;
      }
      let stdout = '';
      let stderr = '';
      let timedOut = false;
      let settled = false;
      const timer = setTimeout(() => {
        timedOut = true;
        killTree(child);
      }, timeoutMs);
      child.stdout?.on('data', (chunk) => {
        if (stdout.length < MAX_OUTPUT * 2) stdout += String(chunk);
      });
      child.stderr?.on('data', (chunk) => {
        if (stderr.length < MAX_OUTPUT * 2) stderr += String(chunk);
      });
      child.on('error', (err) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        reject(new ValidationError(`Shell indisponible : ${String(err?.message || 'erreur').slice(0, 120)}`));
      });
      child.on('close', (code) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        resolve({
          shell: built.label,
          exitCode: typeof code === 'number' ? code : -1,
          timedOut,
          durationMs: Date.now() - started,
          cwd,
          stdout: redactText(stdout.trim().slice(0, MAX_OUTPUT)),
          stderr: redactText(stderr.trim().slice(0, MAX_OUTPUT)),
        });
      });
    });
  }

  const tools = [
    {
      name: 'shell_status',
      description: 'Indique si le shell est activé et quel shell sera utilisé.',
      parameters: { type: 'object', additionalProperties: false, properties: {} },
      readOnly: true, dangerous: false, sensitive: false, network: false, replay: true, scope: 'shell',
      async execute(_args, ctx) {
        const isWin = process.platform === 'win32';
        return {
          enabled: Boolean(ctx?.settings?.shellEnabled),
          platform: process.platform,
          defaultShell: isWin ? 'powershell' : 'sh',
          allowedRoot: String(ctx?.settings?.allowedRoot || ''),
          cwd: String(ctx?.settings?.allowedRoot || process.cwd()),
        };
      },
    },
    {
      name: 'shell_run',
      description: 'Exécute une commande shell dans le dossier autorisé. Demande toujours une confirmation.',
      parameters: {
        type: 'object', additionalProperties: false, required: ['command'],
        properties: {
          command: { type: 'string', maxLength: 4000 },
          cwd: { type: 'string', maxLength: 500 },
          timeoutSeconds: { type: 'integer', minimum: 1, maximum: 120 },
          shell: { type: 'string', enum: ['auto', 'cmd', 'powershell', 'bash'] },
        },
      },
      readOnly: false, dangerous: true, sensitive: false, network: false, replay: false, scope: 'shell',
      async execute(args, ctx) {
        const current = settings(ctx);
        const command = String(args.command || '').trim();
        if (!command) throw new ValidationError('Commande vide.');
        if (command.length > 4000) throw new ValidationError('Commande trop longue (4000 caractères maximum).');
        const cwd = resolveCwd(ctx, args.cwd);
        const timeoutSeconds = Math.max(1, Math.min(120, Number(args.timeoutSeconds) || 30));
        const result = await run({
          command,
          cwd,
          timeoutMs: timeoutSeconds * 1000,
          shell: args.shell || 'auto',
        });
        return {
          ...result,
          allowedRoot: String(current.allowedRoot || ''),
          timeoutSeconds,
          maxTimeoutSeconds: MAX_TIMEOUT_MS / 1000,
        };
      },
    },
  ];

  return { tools };
}

module.exports = { createShellTools };
