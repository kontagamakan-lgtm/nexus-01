const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawn } = require('node:child_process');
const { log } = require('./logger.cjs');

const INDEX = '00_CORTEX_INDEX.md';
const FOLDERS = { tasks: '40_Taches', chats: '50_Conversations' };
const INDEX_HEADER = [
  '---',
  'tags: [nexus, cortex, index]',
  '---',
  '',
  '# Cortex NEXUS-01',
  '',
  "Mémoire locale de l'agent. Chaque note est reliée ici.",
  '',
  '## Tâches',
  '',
  '## Conversations',
  '',
].join('\n');

function findObsidian() {
  const candidates = [
    process.env.LOCALAPPDATA && path.join(process.env.LOCALAPPDATA, 'Obsidian', 'Obsidian.exe'),
    process.env.PROGRAMFILES && path.join(process.env.PROGRAMFILES, 'Obsidian', 'Obsidian.exe'),
    process.env['PROGRAMFILES(X86)'] &&
      path.join(process.env['PROGRAMFILES(X86)'], 'Obsidian', 'Obsidian.exe'),
  ].filter(Boolean);
  return candidates.find((file) => fs.existsSync(file)) || '';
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

function ensureIndex(vault) {
  const file = path.join(vault, INDEX);
  if (!fs.existsSync(file)) fs.writeFileSync(file, INDEX_HEADER);
  return file;
}

function addIndexLine(vault, section, line) {
  const file = ensureIndex(vault);
  let text = fs.readFileSync(file, 'utf8');
  if (text.includes(line)) return;
  const marker = `## ${section}`;
  if (!text.includes(marker)) text = `${text.trimEnd()}\n\n${marker}\n`;
  text = text.replace(marker, `${marker}\n\n${line}`);
  fs.writeFileSync(file, text);
}

function ensureVault(input, base) {
  const vault = path.resolve(String(input || defaultVault(base)));
  if (path.parse(vault).root === vault) {
    throw new Error('Choisissez un dossier, pas la racine du disque.');
  }
  fs.mkdirSync(vault, { recursive: true });
  if (!fs.statSync(vault).isDirectory()) {
    throw new Error('Le chemin choisi n’est pas un dossier.');
  }
  for (const folder of Object.values(FOLDERS)) {
    fs.mkdirSync(path.join(vault, folder), { recursive: true });
  }
  ensureIndex(vault);
  return vault;
}

function countNotes(vault) {
  let count = 0;
  const walk = (dir) => {
    let entries = [];
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const entry of entries) {
      if (count >= 5000) return;
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) walk(full);
      else if (entry.name.toLowerCase().endsWith('.md') && entry.name !== INDEX) count += 1;
    }
  };
  walk(vault);
  return count;
}

function status(settings = {}, base) {
  const vault = path.resolve(String(settings.obsidianVault || defaultVault(base)));
  return {
    installed: Boolean(findObsidian()),
    enabled: Boolean(settings.obsidianEnabled && settings.obsidianVault),
    vault,
    notes: settings.obsidianEnabled ? countNotes(vault) : 0,
    defaultVault: defaultVault(base),
  };
}

function safeIndex(vault, section, line) {
  try {
    addIndexLine(vault, section, line);
  } catch (err) {
    log.warn('Mémoire Obsidian : index non mis à jour', { message: err?.message });
  }
}

function writeSafely(vault, folder, name, body) {
  try {
    ensureVault(vault);
    const file = path.join(vault, folder, `${name}.md`);
    if (fs.existsSync(file)) return;
    fs.writeFileSync(file, body);
  } catch (err) {
    log.warn('Mémoire Obsidian : note non écrite', { message: err?.message });
  }
}

function rememberTask(settings, task) {
  if (!settings?.obsidianEnabled || !settings.obsidianVault || !task) return;
  const vault = path.resolve(settings.obsidianVault);
  const title = `${stamp(task.created_at)}-${slug(task.category, 'tache')}-${String(task.id || '').slice(0, 6)}`;
  const answers = (task.scores || [])
    .filter((row) => typeof row.output === 'string' && row.output.trim())
    .map((row) => `### ${row.name || 'Modèle'}\n\n${row.output.slice(0, 6000)}`)
    .join('\n\n');
  const retained = String(task.consensus_response || '').slice(0, 20000);
  const body = [
    '---',
    `tags: [nexus, tache, ${slug(task.category, 'general')}]`,
    `created: ${yaml(task.created_at || new Date().toISOString())}`,
    `statut: ${yaml(task.status)}`,
    `modele: ${yaml(task.best_model || '')}`,
    '---',
    '',
    `# ${String(task.prompt || 'Tâche').slice(0, 80)}`,
    '',
    '#nexus #tache',
    '',
    '## Demande',
    '',
    String(task.prompt || '').slice(0, 8000),
    '',
    '## Réponse retenue',
    '',
    retained || '_Aucune réponse complète._',
    '',
    ...(retained ? [] : ['## Réponses reçues', '', answers || '_Aucun texte._', '']),
    '## Liens',
    '',
    `- [[${INDEX.replace(/\.md$/, '')}]]`,
    '',
  ].join('\n');
  writeSafely(vault, FOLDERS.tasks, title, body);
  safeIndex(
    vault,
    'Tâches',
    `- [[${title}]] · ${new Date(task.created_at || Date.now()).toLocaleDateString('fr-FR')} · ${
      task.status === 'stopped' ? 'arrêtée' : 'terminée'
    }`,
  );
}

function rememberChat(settings, userMsg, agentMsg) {
  if (!settings?.obsidianEnabled || !settings.obsidianVault || !userMsg || !agentMsg) return;
  const vault = path.resolve(settings.obsidianVault);
  const title = `${stamp(userMsg.created_at)}-chat-${String(userMsg.id || '').slice(0, 6)}`;
  const body = [
    '---',
    'tags: [nexus, chat]',
    `created: ${yaml(userMsg.created_at || new Date().toISOString())}`,
    `modele: ${yaml(agentMsg.author || 'NEXUS-01')}`,
    '---',
    '',
    '# Échange',
    '',
    '#nexus #chat',
    '',
    '## Question',
    '',
    String(userMsg.content || '').slice(0, 8000),
    '',
    '## Réponse',
    '',
    String(agentMsg.content || '').slice(0, 20000),
    '',
    '## Liens',
    '',
    `- [[${INDEX.replace(/\.md$/, '')}]]`,
    '',
  ].join('\n');
  writeSafely(vault, FOLDERS.chats, title, body);
  safeIndex(
    vault,
    'Conversations',
    `- [[${title}]] · ${new Date(userMsg.created_at || Date.now()).toLocaleDateString('fr-FR')}`,
  );
}

function installObsidian() {
  return new Promise((resolve) => {
    let settled = false;
    const finish = (value) => {
      if (settled) return;
      settled = true;
      resolve(value);
    };
    let child;
    try {
      child = spawn(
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
      child.kill();
      finish({ ok: false, installed: Boolean(findObsidian()), error: 'Délai d’installation dépassé.' });
    }, 300000);
    child.stdout?.on('data', (chunk) => {
      output += chunk;
    });
    child.stderr?.on('data', (chunk) => {
      output += chunk;
    });
    child.on('error', (err) => {
      clearTimeout(timer);
      finish({
        ok: false,
        installed: false,
        error:
          err?.code === 'ENOENT'
            ? 'winget est introuvable sur ce Windows. Installez Obsidian depuis obsidian.md.'
            : err.message,
      });
    });
    child.on('close', (code) => {
      clearTimeout(timer);
      const installed = Boolean(findObsidian());
      finish({
        ok: code === 0 || installed,
        installed,
        code,
        output: output.slice(-400),
        error: code === 0 || installed ? '' : 'winget n’a pas pu installer Obsidian.',
      });
    });
  });
}

module.exports = {
  INDEX,
  FOLDERS,
  findObsidian,
  defaultVault,
  ensureVault,
  status,
  rememberTask,
  rememberChat,
  installObsidian,
};
