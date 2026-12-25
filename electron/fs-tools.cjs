const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { ValidationError } = require('./errors.cjs');
const { requiredRoot, resolveInside, formatBytes } = require('./paths.cjs');
const extract = require('./extract.cjs');
const artifacts = require('./artifacts.cjs');

const TEXT_LIMIT = 12000;
const MAX_SEARCH_FILES = 400;
const MAX_TX_SNAPSHOT = 25 * 1024 * 1024;
const SKIP_DIRS = new Set(['.git', 'node_modules', '.obsidian', '.trash', 'dist', 'release']);

const CATEGORIES = {
  Images: new Set(['.png', '.jpg', '.jpeg', '.gif', '.bmp', '.webp', '.svg', '.ico', '.tiff']),
  Documents: new Set(['.pdf', '.doc', '.docx', '.xls', '.xlsx', '.ppt', '.pptx', '.txt', '.md', '.csv', '.rtf', '.odt']),
  Archives: new Set(['.zip', '.rar', '.7z', '.tar', '.gz', '.bz2']),
  Code: new Set(['.js', '.cjs', '.mjs', '.ts', '.tsx', '.jsx', '.py', '.json', '.html', '.css', '.ps1', '.sh', '.sql', '.yml', '.yaml']),
  Audio: new Set(['.mp3', '.wav', '.flac', '.ogg', '.m4a', '.aac']),
  Videos: new Set(['.mp4', '.mkv', '.avi', '.mov', '.webm', '.wmv']),
};

function safeRunId(runId) {
  const clean = String(runId || '').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 80);
  return clean || 'direct';
}

function displayPath(root, target) {
  const rel = path.relative(root, target).replace(/\\/g, '/');
  return rel || '.';
}

function walkFiles(root, options = {}) {
  const files = [];
  const maxFiles = options.maxFiles || 2000;
  const maxDepth = options.maxDepth || 12;
  const allowHidden = Boolean(options.allowHidden);
  const walk = (dir, depth) => {
    if (files.length >= maxFiles || depth > maxDepth) return;
    let entries;
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const entry of entries) {
      if (files.length >= maxFiles) return;
      if (entry.isSymbolicLink()) continue;
      if (!allowHidden && entry.name.startsWith('.')) continue;
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        if (options.skipDirs && options.skipDirs.has(entry.name.toLowerCase())) continue;
        if (depth === 0 && SKIP_DIRS.has(entry.name.toLowerCase())) continue;
        walk(full, depth + 1);
      } else if (entry.isFile()) {
        files.push(full);
      }
    }
  };
  walk(root, 0);
  return files;
}

function copyTreeSealed(source, dest) {
  const stat = fs.lstatSync(source);
  if (stat.isSymbolicLink()) return;
  if (stat.isDirectory()) {
    fs.mkdirSync(dest, { recursive: true });
    for (const entry of fs.readdirSync(source)) {
      copyTreeSealed(path.join(source, entry), path.join(dest, entry));
    }
  } else if (stat.isFile()) {
    artifacts.writeBuffer(dest, fs.readFileSync(source));
  }
}

function restoreTreeSealed(source, dest) {
  const stat = fs.lstatSync(source);
  if (stat.isSymbolicLink()) return;
  if (stat.isDirectory()) {
    fs.mkdirSync(dest, { recursive: true });
    for (const entry of fs.readdirSync(source)) {
      restoreTreeSealed(path.join(source, entry), path.join(dest, entry));
    }
  } else if (stat.isFile()) {
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    fs.writeFileSync(dest, artifacts.readBuffer(source));
  }
}

function createFsTools(options = {}) {
  const dataDir = path.resolve(options.dataDir || process.cwd());
  const txRoot = path.join(dataDir, 'transactions');

  function txDir(runId) {
    return path.join(txRoot, safeRunId(runId));
  }

  function journalFile(runId) {
    return path.join(txDir(runId), 'journal.json');
  }

  function loadJournal(runId) {
    try {
      const parsed = JSON.parse(artifacts.readText(journalFile(runId)));
      return {
        runId: safeRunId(runId),
        createdAt: parsed.createdAt || new Date().toISOString(),
        undoneAt: parsed.undoneAt || '',
        steps: Array.isArray(parsed.steps) ? parsed.steps : [],
      };
    } catch {
      return { runId: safeRunId(runId), createdAt: new Date().toISOString(), undoneAt: '', steps: [] };
    }
  }

  function saveJournal(runId, journal) {
    artifacts.writeText(journalFile(runId), JSON.stringify(journal, null, 2));
  }

  function snapshot(runId, target) {
    const journal = loadJournal(runId);
    const step = journal.steps.length + 1;
    const snapDir = path.join(txDir(runId), 'snapshots');
    fs.mkdirSync(snapDir, { recursive: true });
    let snapshotFile = '';
    let existed = false;
    try {
      const stat = fs.statSync(target);
      if (!stat.isFile()) throw new ValidationError('La cible n’est pas un fichier.');
      existed = true;
      if (stat.size <= MAX_TX_SNAPSHOT) {
        snapshotFile = `snapshots/${step}-${Date.now()}.bin`;
        artifacts.writeBuffer(path.join(txDir(runId), snapshotFile), fs.readFileSync(target));
      }
    } catch (err) {
      if (err instanceof ValidationError) throw err;
      if (err?.code !== 'ENOENT') throw err;
    }
    return { step, existed, snapshotFile, undoable: !existed || Boolean(snapshotFile) };
  }

  function recordStep(runId, entry) {
    const journal = loadJournal(runId);
    journal.steps.push({ at: new Date().toISOString(), ...entry });
    saveJournal(runId, journal);
  }

  function undoWriteStep(runId, snap, target) {
    if (snap.existed) {
      if (snap.snapshotFile) {
        const source = path.join(txDir(runId), snap.snapshotFile);
        fs.mkdirSync(path.dirname(target), { recursive: true });
        fs.writeFileSync(target, artifacts.readBuffer(source));
        return true;
      }
      return false;
    }
    try {
      fs.unlinkSync(target);
    } catch (err) {
      if (err?.code !== 'ENOENT') throw err;
    }
    return true;
  }

  function undo(runId) {
    const journal = loadJournal(runId);
    if (journal.steps.length === 0) throw new ValidationError('Aucune action à annuler pour cette exécution.');
    if (journal.undoneAt) return { ok: true, runId: journal.runId, restored: 0, errors: [], alreadyUndone: true };
    const errors = [];
    let restored = 0;
    for (const step of [...journal.steps].reverse()) {
      try {
        if (step.type === 'write' || step.type === 'copy') {
          if (undoWriteStep(runId, step.snapshot, step.target)) restored += 1;
          else errors.push(`Instantané absent pour ${step.target}.`);
        } else if (step.type === 'mkdir') {
          try {
            fs.rmdirSync(step.target);
          } catch (err) {
            if (err?.code !== 'ENOENT' && err?.code !== 'ENOTEMPTY') throw err;
          }
          restored += 1;
        } else if (step.type === 'move') {
          fs.mkdirSync(path.dirname(step.from), { recursive: true });
          fs.renameSync(step.to, step.from);
          restored += 1;
        } else if (step.type === 'delete') {
          if (step.backup && fs.existsSync(path.join(txDir(runId), step.backup))) {
            fs.mkdirSync(path.dirname(step.target), { recursive: true });
            restoreTreeSealed(path.join(txDir(runId), step.backup), step.target);
            restored += 1;
          } else {
            errors.push(`Instantané absent pour ${step.target}.`);
          }
        }
      } catch (err) {
        errors.push(`${path.basename(step.target || step.to || '')} : ${err?.message || 'échec'}`);
      }
    }
    journal.undoneAt = new Date().toISOString();
    journal.undoErrors = errors;
    saveJournal(runId, journal);
    return { ok: errors.length === 0, runId: journal.runId, restored, errors };
  }

  function listTransactions() {
    let names = [];
    try {
      names = fs.readdirSync(txRoot, { withFileTypes: true }).filter((entry) => entry.isDirectory()).map((entry) => entry.name);
    } catch {
      return [];
    }
    return names
      .map((name) => {
        const journal = loadJournal(name);
        return {
          runId: name,
          createdAt: journal.createdAt,
          undoneAt: journal.undoneAt,
          steps: journal.steps.length,
          actions: journal.steps.map((step) => ({
            type: step.type,
            target: step.target || step.to || '',
            undone: Boolean(journal.undoneAt),
          })),
        };
      })
      .sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
  }

  const resolve = (ctx, input, opts = {}) => {
    const root = requiredRoot(ctx?.settings);
    const target = resolveInside(root, input || '.', opts);
    return { root, target };
  };

  const tools = [
    {
      name: 'fs_list',
      description: 'Liste les fichiers et dossiers d’un dossier du dossier autorisé.',
      parameters: {
        type: 'object',
        additionalProperties: false,
        properties: {
          path: { type: 'string', maxLength: 500 },
          maxItems: { type: 'integer', minimum: 1, maximum: 300 },
        },
      },
      readOnly: true,
      dangerous: false,
      sensitive: false,
      network: false,
      replay: true,
      scope: 'files',
      async execute(args, ctx) {
        const { root, target } = resolve(ctx, args.path || '.', { mustExist: true });
        const stat = fs.statSync(target);
        if (!stat.isDirectory()) throw new ValidationError('Ce chemin n’est pas un dossier.');
        const limit = Math.max(1, Math.min(300, Number(args.maxItems) || 100));
        const entries = fs
          .readdirSync(target, { withFileTypes: true })
          .slice(0, limit)
          .map((entry) => {
            let size = 0;
            let modified = '';
            try {
              const info = fs.statSync(path.join(target, entry.name));
              size = info.isFile() ? info.size : 0;
              modified = info.mtime.toISOString();
            } catch {
              // Entrée supprimée pendant la lecture.
            }
            return {
              name: entry.name,
              type: entry.isDirectory() ? 'dossier' : entry.isFile() ? 'fichier' : 'autre',
              size,
              modified,
            };
          })
          .sort((a, b) => (a.type === b.type ? a.name.localeCompare(b.name) : a.type === 'dossier' ? -1 : 1));
        return { path: displayPath(root, target), entries };
      },
    },
    {
      name: 'fs_info',
      description: 'Donne les informations d’un fichier ou dossier autorisé.',
      parameters: { type: 'object', additionalProperties: false, required: ['path'], properties: { path: { type: 'string', maxLength: 500 } } },
      readOnly: true, dangerous: false, sensitive: false, network: false, replay: true, scope: 'files',
      async execute(args, ctx) {
        const { root, target } = resolve(ctx, args.path, { mustExist: true });
        const stat = fs.statSync(target);
        return {
          path: displayPath(root, target),
          type: stat.isDirectory() ? 'dossier' : 'fichier',
          size: stat.size,
          createdAt: stat.birthtime.toISOString(),
          modifiedAt: stat.mtime.toISOString(),
        };
      },
    },
    {
      name: 'fs_read_text',
      description: 'Lit un fichier texte du dossier autorisé.',
      parameters: {
        type: 'object', additionalProperties: false, required: ['path'],
        properties: { path: { type: 'string', maxLength: 500 }, maxChars: { type: 'integer', minimum: 100, maximum: 40000 } },
      },
      readOnly: true, dangerous: false, sensitive: false, network: false, replay: true, scope: 'files',
      async execute(args, ctx) {
        const { root, target } = resolve(ctx, args.path, { mustExist: true });
        const stat = fs.statSync(target);
        if (!stat.isFile()) throw new ValidationError('Ce chemin n’est pas un fichier.');
        if (stat.size > 2 * 1024 * 1024) throw new ValidationError('Fichier trop volumineux pour une lecture texte (2 Mo maximum).');
        const buffer = fs.readFileSync(target);
        if (buffer.subarray(0, 4000).includes(0)) throw new ValidationError('Ce fichier semble binaire.');
        const maxChars = Math.max(100, Math.min(40000, Number(args.maxChars) || TEXT_LIMIT));
        const text = buffer.toString('utf8');
        return { path: displayPath(root, target), chars: Math.min(text.length, maxChars), truncated: text.length > maxChars, text: text.slice(0, maxChars) };
      },
    },
    {
      name: 'fs_write_text',
      description: 'Écrit un fichier texte dans le dossier autorisé. Action annulable.',
      parameters: {
        type: 'object', additionalProperties: false, required: ['path', 'content'],
        properties: {
          path: { type: 'string', maxLength: 500 }, content: { type: 'string', maxLength: 300000 },
          append: { type: 'boolean' },
        },
      },
      readOnly: false, dangerous: false, sensitive: false, network: false, replay: false, scope: 'files',
      async execute(args, ctx) {
        const { root, target } = resolve(ctx, args.path);
        if (fs.existsSync(target) && fs.statSync(target).isDirectory()) throw new ValidationError('La cible est un dossier.');
        fs.mkdirSync(path.dirname(target), { recursive: true });
        const snap = snapshot(ctx.runId, target);
        const content = String(args.content ?? '');
        if (args.append) fs.appendFileSync(target, content, 'utf8');
        else fs.writeFileSync(target, content, 'utf8');
        recordStep(ctx.runId, { type: 'write', target, snapshot: snap });
        return { path: displayPath(root, target), bytes: Buffer.byteLength(content, 'utf8'), undoable: snap.undoable };
      },
    },
    {
      name: 'fs_mkdir',
      description: 'Crée un dossier dans le dossier autorisé.',
      parameters: { type: 'object', additionalProperties: false, required: ['path'], properties: { path: { type: 'string', maxLength: 500 } } },
      readOnly: false, dangerous: false, sensitive: false, network: false, replay: false, scope: 'files',
      async execute(args, ctx) {
        const { root, target } = resolve(ctx, args.path);
        const existed = fs.existsSync(target);
        fs.mkdirSync(target, { recursive: true });
        if (!existed) recordStep(ctx.runId, { type: 'mkdir', target });
        return { path: displayPath(root, target), created: !existed };
      },
    },
    {
      name: 'fs_copy',
      description: 'Copie un fichier dans le dossier autorisé.',
      parameters: {
        type: 'object', additionalProperties: false, required: ['source', 'target'],
        properties: { source: { type: 'string', maxLength: 500 }, target: { type: 'string', maxLength: 500 }, overwrite: { type: 'boolean' } },
      },
      readOnly: false, dangerous: false, sensitive: false, network: false, replay: false, scope: 'files',
      async execute(args, ctx) {
        const source = resolve(ctx, args.source, { mustExist: true });
        const target = resolve(ctx, args.target);
        if (!fs.statSync(source.target).isFile()) throw new ValidationError('La copie de dossiers n’est pas prise en charge.');
        if (fs.existsSync(target.target) && !args.overwrite) throw new ValidationError('La cible existe déjà.');
        fs.mkdirSync(path.dirname(target.target), { recursive: true });
        const snap = snapshot(ctx.runId, target.target);
        fs.copyFileSync(source.target, target.target);
        recordStep(ctx.runId, { type: 'copy', target: target.target, snapshot: snap });
        return { source: displayPath(source.root, source.target), target: displayPath(target.root, target.target), undoable: snap.undoable };
      },
    },
    {
      name: 'fs_move',
      description: 'Déplace ou renomme un fichier dans le dossier autorisé.',
      parameters: {
        type: 'object', additionalProperties: false, required: ['source', 'target'],
        properties: { source: { type: 'string', maxLength: 500 }, target: { type: 'string', maxLength: 500 }, overwrite: { type: 'boolean' } },
      },
      readOnly: false, dangerous: false, sensitive: false, network: false, replay: false, scope: 'files',
      async execute(args, ctx) {
        const source = resolve(ctx, args.source, { mustExist: true });
        const target = resolve(ctx, args.target);
        if (fs.existsSync(target.target) && !args.overwrite) throw new ValidationError('La cible existe déjà.');
        fs.mkdirSync(path.dirname(target.target), { recursive: true });
        let snap = null;
        if (fs.existsSync(target.target)) snap = snapshot(ctx.runId, target.target);
        fs.renameSync(source.target, target.target);
        recordStep(ctx.runId, { type: 'move', from: source.target, to: target.target, target: target.target, snapshot: snap });
        return { source: displayPath(source.root, source.target), target: displayPath(target.root, target.target) };
      },
    },
    {
      name: 'fs_delete',
      description: 'Supprime un fichier ou dossier dans le dossier autorisé. Action annulable si petit.',
      parameters: {
        type: 'object', additionalProperties: false, required: ['path'],
        properties: { path: { type: 'string', maxLength: 500 }, recursive: { type: 'boolean' } },
      },
      readOnly: false, dangerous: true, sensitive: false, network: false, replay: false, scope: 'files',
      async execute(args, ctx) {
        const { root, target } = resolve(ctx, args.path, { mustExist: true });
        if (target === root) throw new ValidationError('Impossible de supprimer le dossier autorisé lui-même.');
        const stat = fs.statSync(target);
        if (stat.isDirectory() && !args.recursive) throw new ValidationError('Dossier non vide ou récursif non autorisé.');
        const journal = loadJournal(ctx.runId);
        const step = journal.steps.length + 1;
        let backup = '';
        try {
          const size = stat.isDirectory() ? walkFiles(target, { allowHidden: true, maxFiles: 500 }).reduce((sum, file) => sum + (fs.statSync(file).size || 0), 0) : stat.size;
          if (size <= MAX_TX_SNAPSHOT) {
            backup = `snapshots/delete-${step}-${Date.now()}`;
            fs.mkdirSync(path.join(txDir(ctx.runId), 'snapshots'), { recursive: true });
            copyTreeSealed(target, path.join(txDir(ctx.runId), backup));
          }
        } catch {
          backup = '';
        }
        fs.rmSync(target, { recursive: Boolean(args.recursive), force: false });
        recordStep(ctx.runId, { type: 'delete', target, backup, targetPath: displayPath(root, target) });
        return { path: displayPath(root, target), deleted: true, undoable: Boolean(backup) };
      },
    },
    {
      name: 'fs_search',
      description: 'Cherche un texte dans les noms et le contenu des fichiers du dossier autorisé.',
      parameters: {
        type: 'object', additionalProperties: false, required: ['query'],
        properties: { query: { type: 'string', maxLength: 200 }, path: { type: 'string', maxLength: 500 }, maxResults: { type: 'integer', minimum: 1, maximum: 60 } },
      },
      readOnly: true, dangerous: false, sensitive: false, network: false, replay: true, scope: 'files',
      async execute(args, ctx) {
        const { root, target } = resolve(ctx, args.path || '.', { mustExist: true });
        if (!fs.statSync(target).isDirectory()) throw new ValidationError('La recherche se fait dans un dossier.');
        const needle = String(args.query || '').toLowerCase();
        if (!needle) throw new ValidationError('La recherche est vide.');
        const limit = Math.max(1, Math.min(60, Number(args.maxResults) || 20));
        const files = walkFiles(target, { maxFiles: MAX_SEARCH_FILES });
        const matches = [];
        for (const file of files) {
          if (matches.length >= limit) break;
          const rel = displayPath(root, file);
          if (path.basename(file).toLowerCase().includes(needle)) {
            matches.push({ path: rel, type: 'nom' });
          }
          let stat;
          try {
            stat = fs.statSync(file);
          } catch {
            continue;
          }
          if (stat.size > 200 * 1024) continue;
          let text;
          try {
            text = fs.readFileSync(file, 'utf8');
          } catch {
            continue;
          }
          if (text.includes('\u0000')) continue;
          const lower = text.toLowerCase();
          let at = lower.indexOf(needle);
          while (at !== -1 && matches.length < limit) {
            const lineStart = text.lastIndexOf('\n', at) + 1;
            const lineEnd = text.indexOf('\n', at);
            matches.push({ path: rel, type: 'contenu', excerpt: text.slice(lineStart, lineEnd === -1 ? lineStart + 180 : Math.min(lineEnd, lineStart + 180)).trim() });
            at = lower.indexOf(needle, at + needle.length);
          }
        }
        return { query: args.query, matches: matches.slice(0, limit), scanned: files.length };
      },
    },
    {
      name: 'fs_find_duplicates',
      description: 'Trouve les fichiers identiques par empreinte SHA-256.',
      parameters: { type: 'object', additionalProperties: false, properties: { path: { type: 'string', maxLength: 500 } } },
      readOnly: true, dangerous: false, sensitive: false, network: false, replay: true, scope: 'files',
      async execute(args, ctx) {
        const { root, target } = resolve(ctx, args.path || '.', { mustExist: true });
        const files = walkFiles(target, { maxFiles: 1200 });
        const bySize = new Map();
        for (const file of files) {
          try {
            const stat = fs.statSync(file);
            if (!stat.isFile() || stat.size === 0) continue;
            const list = bySize.get(stat.size) || [];
            list.push(file);
            bySize.set(stat.size, list);
          } catch {
            // Fichier ignoré.
          }
        }
        const groups = [];
        for (const list of bySize.values()) {
          if (list.length < 2) continue;
          const byHash = new Map();
          for (const file of list) {
            try {
              const hash = crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex');
              const rows = byHash.get(hash) || [];
              rows.push(displayPath(root, file));
              byHash.set(hash, rows);
            } catch {
              // Fichier ignoré.
            }
          }
          for (const [hash, rows] of byHash.entries()) {
            if (rows.length > 1) groups.push({ hash, files: rows });
          }
        }
        return { groups: groups.slice(0, 30), totalGroups: groups.length };
      },
    },
    {
      name: 'fs_rename_bulk',
      description: 'Renomme en masse les fichiers d’un dossier en remplaçant un texte. dryRun par défaut.',
      parameters: {
        type: 'object', additionalProperties: false, required: ['folder', 'find', 'replace'],
        properties: {
          folder: { type: 'string', maxLength: 500 }, find: { type: 'string', maxLength: 120 },
          replace: { type: 'string', maxLength: 120 }, dryRun: { type: 'boolean' },
        },
      },
      readOnly: false, dangerous: false, sensitive: false, network: false, replay: false, scope: 'files',
      async execute(args, ctx) {
        const { root, target } = resolve(ctx, args.folder, { mustExist: true });
        if (!fs.statSync(target).isDirectory()) throw new ValidationError('Le renommage en masse se fait dans un dossier.');
        const find = String(args.find || '');
        if (!find) throw new ValidationError('Texte à remplacer vide.');
        const replace = String(args.replace || '');
        const entries = fs.readdirSync(target, { withFileTypes: true }).filter((entry) => entry.isFile() && entry.name.includes(find));
        const plan = entries.map((entry) => ({ from: entry.name, to: entry.name.split(find).join(replace) }));
        for (const row of plan) {
          if (!row.to || /[<>:"/\\|?*]/.test(row.to) || row.to === '.' || row.to === '..') throw new ValidationError(`Nom cible invalide : ${row.to}`);
          if (fs.existsSync(path.join(target, row.to)) && row.to !== row.from) throw new ValidationError(`La cible existe déjà : ${row.to}`);
        }
        if (args.dryRun) return { folder: displayPath(root, target), dryRun: true, plan };
        const done = [];
        try {
          for (const row of plan) {
            const from = path.join(target, row.from);
            const to = path.join(target, row.to);
            fs.renameSync(from, to);
            recordStep(ctx.runId, { type: 'move', from, to, target: to });
            done.push(row);
          }
        } catch (err) {
          for (const row of done.reverse()) {
            try {
              fs.renameSync(path.join(target, row.to), path.join(target, row.from));
            } catch {
              // Annulation partielle signalée par l'erreur.
            }
          }
          throw new ValidationError(`Renommage interrompu : ${err?.message || 'erreur'}`);
        }
        return { folder: displayPath(root, target), dryRun: false, renamed: done.length, plan: done };
      },
    },
    {
      name: 'fs_organize',
      description: 'Range les fichiers d’un dossier par type (Images, Documents, Archives, Code, Audio, Vidéos, Autres). dryRun par défaut.',
      parameters: {
        type: 'object', additionalProperties: false,
        properties: { path: { type: 'string', maxLength: 500 }, dryRun: { type: 'boolean' } },
      },
      readOnly: false, dangerous: false, sensitive: false, network: false, replay: false, scope: 'files',
      async execute(args, ctx) {
        const { root, target } = resolve(ctx, args.path || '.', { mustExist: true });
        if (!fs.statSync(target).isDirectory()) throw new ValidationError('Le rangement se fait dans un dossier.');
        const dryRun = args.dryRun !== false;
        const files = fs.readdirSync(target, { withFileTypes: true }).filter((entry) => entry.isFile());
        const plan = [];
        for (const entry of files) {
          const ext = path.extname(entry.name).toLowerCase();
          const category = Object.entries(CATEGORIES).find(([, set]) => set.has(ext))?.[0] || 'Autres';
          const dest = path.join(target, category, entry.name);
          if (fs.existsSync(dest)) continue;
          plan.push({ file: entry.name, category, to: displayPath(root, dest) });
        }
        if (dryRun) return { folder: displayPath(root, target), dryRun: true, plan };
        const moved = [];
        for (const row of plan) {
          const from = path.join(target, row.file);
          const to = path.join(target, row.category, row.file);
          fs.mkdirSync(path.dirname(to), { recursive: true });
          fs.renameSync(from, to);
          recordStep(ctx.runId, { type: 'move', from, to, target: to });
          moved.push(row);
        }
        return { folder: displayPath(root, target), dryRun: false, moved: moved.length, plan: moved };
      },
    },
    {
      name: 'fs_disk_usage',
      description: 'Calcule le nombre de fichiers et la taille d’un dossier.',
      parameters: { type: 'object', additionalProperties: false, properties: { path: { type: 'string', maxLength: 500 } } },
      readOnly: true, dangerous: false, sensitive: false, network: false, replay: true, scope: 'files',
      async execute(args, ctx) {
        const { root, target } = resolve(ctx, args.path || '.', { mustExist: true });
        const files = walkFiles(target, { maxFiles: 5000 });
        let bytes = 0;
        for (const file of files) {
          try {
            bytes += fs.statSync(file).size;
          } catch {
            // Fichier disparu.
          }
        }
        return { path: displayPath(root, target), files: files.length, bytes, human: formatBytes(bytes) };
      },
    },
    {
      name: 'fs_hash',
      description: 'Calcule l’empreinte d’un fichier.',
      parameters: {
        type: 'object', additionalProperties: false, required: ['path'],
        properties: { path: { type: 'string', maxLength: 500 }, algorithm: { type: 'string', enum: ['sha256', 'sha1', 'md5'] } },
      },
      readOnly: true, dangerous: false, sensitive: false, network: false, replay: true, scope: 'files',
      async execute(args, ctx) {
        const { root, target } = resolve(ctx, args.path, { mustExist: true });
        if (!fs.statSync(target).isFile()) throw new ValidationError('Ce chemin n’est pas un fichier.');
        const algorithm = args.algorithm || 'sha256';
        const digest = crypto.createHash(algorithm).update(fs.readFileSync(target)).digest('hex');
        return { path: displayPath(root, target), algorithm, digest };
      },
    },
    {
      name: 'fs_convert',
      description: 'Extrait le texte d’un fichier du dossier autorisé (PDF, DOCX, PPTX, XLSX, XLS, MSG, EPUB, HTML, CSV, JSON, XML, ZIP, images ; MarkItDown optionnel).',
      parameters: {
        type: 'object', additionalProperties: false, required: ['path'],
        properties: { path: { type: 'string', maxLength: 500 }, maxChars: { type: 'integer', minimum: 500, maximum: 60000 } },
      },
      readOnly: true, dangerous: false, sensitive: false, network: false, replay: true, scope: 'files',
      async execute(args, ctx) {
        const { root, target } = resolve(ctx, args.path, { mustExist: true });
        const result = await extract.extractTextAsync(target, {
          maxChars: Math.max(500, Math.min(60000, Number(args.maxChars) || 16000)),
          allowedRoot: root,
        });
        return { path: displayPath(root, target), extension: result.extension, chars: result.chars, truncated: result.truncated, text: result.text };
      },
    },
  ];

  return { tools, undo, listTransactions };
}

module.exports = { createFsTools, walkFiles, displayPath, safeRunId, CATEGORIES };
