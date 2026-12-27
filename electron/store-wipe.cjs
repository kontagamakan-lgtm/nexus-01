const fs = require('node:fs');
const path = require('node:path');
const { log } = require('./logger.cjs');

/** Fichiers de travail supprimes par « Effacer toutes mes donnees ». */
const WIPE_TARGETS = [
  'agent-runs',
  'context-archives',
  'traces',
  'audit',
  'doc-index.sqlite',
  'doc-index.sqlite-wal',
  'doc-index.sqlite-shm',
  'doc-index.sqlite-journal',
  'doc-index.json',
  'project-memory.json',
  'memory-bank.json',
  'proposals.json',
  'skills.json',
  'commands.json',
  'skills-usage.json',
  'commands-usage.json',
  'skills',
  'commands',
  'snapshots.json',
  'snapshots',
  'trusted-projects.json',
  'hooks.json',
  'connections.json',
  'schedules.json',
  'metrics.jsonl',
  'budget.json',
  'evolution.json',
  'autonomy.json',
  'instincts.json',
  'evals.json',
  'skill-review.json',
  'model-key-pools.json',
  'infisical.json',
  'affine-docs.json',
  'telegram-brain.json',
  'context-checkpoints.jsonl',
  'notifications.json',
  'transactions',
  'vault.enc',
  'vault-audit.jsonl',
  'browser-shots',
  'browser-journal.json',
  'backup-status.json',
  'backups',
  'nexus-01.log',
  'nexus-01.log.old',
  'nexus-key.enc',
];

async function wipe(filePath, { defaults, saveNow, setState, removeBackups = false }) {
  const dir = filePath ? path.dirname(filePath) : '';
  if (dir) {
    try {
      // Le coffre est verrouille avant la suppression de son fichier.
      require('./vault.cjs').lock(dir);
    } catch {
      // Coffre deja verrouille.
    }
  }
  setState(defaults());
  let saved = true;
  try {
    await saveNow();
  } catch (err) {
    saved = false;
    log.warn('Effacement du fichier principal impossible', { message: err?.message });
  }
  const removed = [];
  const failed = [];
  if (dir) {
    const targets = [...WIPE_TARGETS];
    const backupPrefix = `${path.basename(filePath)}.sauvegarde-`;
    try {
      for (const name of fs.readdirSync(dir)) {
        if (removeBackups && name.startsWith(backupPrefix)) targets.push(name);
        else if (/^vault-backup-.*\.enc$/.test(name)) targets.push(name);
        // Restes d'ecriture interrompue : temporaires et copies de restauration.
        else if (name.includes('.tmp-') || name.includes('.restore-')) targets.push(name);
      }
    } catch {
      // Dossier illisible : rien de plus a supprimer.
    }
    for (const name of targets) {
      const target = path.join(dir, name);
      if (!fs.existsSync(target)) continue;
      try {
        fs.rmSync(target, { recursive: true, force: true });
        removed.push(name);
      } catch (err) {
        failed.push(name);
        log.warn('Suppression impossible pendant l’effacement', { name, message: err?.message });
      }
    }
  }
  // Par defaut, les copies de secours locales (nexus-01-data.json.sauvegarde-*) restent :
  // elles permettent d'annuler. L'option removeBackups les efface aussi.
  return { ok: saved && failed.length === 0, removed, failed };
}

module.exports = { wipe };
