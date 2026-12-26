/**
 * Synchronisation automatique des packs Markdown locaux.
 * Tous les éléments valides sont importés au démarrage pour que l’agent
 * puisse les lire avec skill_list et skill_read sans choix manuel.
 * Aucune entrée existante n’est écrasée, les doublons de nom entre packs
 * reçoivent un nom distinct, et la source reste distincte de l’auto-évolution.
 */
'use strict';

const fs = require('node:fs');
const path = require('node:path');
const skills = require('./skills.cjs');
const commands = require('./commands.cjs');
const packManifest = require('./pack-manifest.cjs');
const audit = require('./audit.cjs');
const libraryPack = require('./library-pack.cjs');

const PACKS = [
  { source: 'ecc', module: require('./ecc-pack.cjs') },
  { source: 'enquete', module: require('./enquete-pack.cjs') },
  { source: 'aas', module: require('./aas-pack.cjs') },
  { source: 'design-dna', module: require('./design-dna-pack.cjs') },
  { source: 'stickman-video', module: require('./stickman-pack.cjs') },
  { source: 'ui-ux-pro-max', module: require('./ui-ux-pro-max-pack.cjs') },
  { source: 'playwright-mcp', module: require('./playwright-mcp-pack.cjs') },
  { source: 'public-apis', module: require('./public-apis-pack.cjs') },
  { source: 'infisical', module: require('./infisical-pack.cjs') },
  { source: 'affine', module: require('./affine-pack.cjs') },
  { source: 'yt-dlp', module: require('./ytdlp-pack.cjs') },
  { source: 'humanizer', module: require('./humanizer-pack.cjs') },
  { source: 'superpowers', module: require('./superpowers-pack.cjs') },
  { source: 'paperclip', module: require('./paperclip-pack.cjs') },
  { source: 'open-seo', module: require('./openseo-pack.cjs') },
  { source: 'artex', module: require('./artex-pack.cjs') },
  { source: 'umami', module: require('./umami-pack.cjs') },
  { source: 'mailflare', module: require('./mailflare-pack.cjs') },
  { source: 'autohedge', module: require('./autohedge-pack.cjs') },
  { source: 'vibe-trading', module: require('./vibe-trading-pack.cjs') },
  { source: 'unslop-anything', module: require('./unslop-anything-pack.cjs') },
  { source: 'freefall', module: require('./freefall-pack.cjs') },
  { source: 'open-llm-vtuber', module: require('./open-llm-vtuber-pack.cjs') },
  { source: 'rag-anything', module: require('./rag-anything-pack.cjs') },
];

function readPackItem(module, item) {
  const root = path.resolve(module.packRoot());
  const target = path.resolve(root, String(item.file || ''));
  if (!target.startsWith(root + path.sep)) throw new Error('Chemin de pack refusé.');
  return fs.readFileSync(target, 'utf8');
}

function renameMarkdown(markdown, alias) {
  const raw = String(markdown || '').replace(/\r\n/g, '\n');
  if (!raw.startsWith('---\n')) return raw;
  const end = raw.indexOf('\n---', 4);
  if (end === -1) return raw;
  const front = raw.slice(4, end).replace(/^name\s*:.*$/m, `name: ${alias}`);
  return `---\n${front}${raw.slice(end)}`;
}

function aliasFor(name, source, kind, taken) {
  const limit = kind === 'skill' ? skills.MAX_NAME : commands.MAX_NAME;
  const suffix = `-${source}`.replace(/[^a-z0-9-]/g, '-').slice(0, 18);
  const base = String(name).replace(/[^a-z0-9_-]/g, '-');
  const head = base.slice(0, Math.max(2, limit - suffix.length));
  let candidate = `${head}${suffix}`.replace(/-+$/, '');
  let index = 2;
  while (taken.has(candidate)) {
    const tail = `-${index}`;
    candidate = `${head.slice(0, Math.max(2, limit - suffix.length - tail.length))}${suffix}${tail}`;
    index += 1;
  }
  return candidate;
}

/**
 * Importe tous les packs locaux encore absents. Retourne le détail des imports,
 * des alias créés pour les noms déjà pris, des éléments déjà présents et des erreurs.
 */
function syncAll(dataDir, options = {}) {
  const results = { ok: true, packs: 0, imported: [], aliases: [], skipped: [], errors: [] };
  if (!dataDir) {
    results.ok = false;
    results.errors.push({ pack: '', error: 'Dossier de données absent.' });
    return results;
  }
  const skillMap = new Map(skills.list(dataDir, { includeArchived: true }).map((row) => [row.name, row]));
  const commandMap = new Map(commands.list(dataDir, { includeArchived: true }).map((row) => [row.name, row]));
  const catalogues = [];
  const reservedSkills = new Set(skillMap.keys());
  const reservedCommands = new Set(commandMap.keys());
  for (const pack of PACKS) {
    try {
      const catalog = pack.module.list();
      if (!catalog || !Array.isArray(catalog.items)) throw new Error('Catalogue de pack illisible.');
      if (!catalog.manifestStatus || catalog.manifestStatus.ok !== true) {
        const reason = catalog.manifestStatus?.problems?.[0] || 'manifeste invalide';
        results.errors.push({ pack: pack.source, error: String(reason).slice(0, 160) });
        continue;
      }
      for (const item of catalog.items) {
        if (item.kind === 'skill') reservedSkills.add(item.name);
        if (item.kind === 'command') reservedCommands.add(item.name);
      }
      catalogues.push({ ...pack, catalog, version: catalog.version || '1.0.0' });
    } catch (err) {
      results.errors.push({ pack: pack.source, error: String(err?.message || 'Pack illisible.').slice(0, 160) });
    }
  }
  for (const pack of catalogues) {
    results.packs += 1;
    const normalIds = [];
    for (const item of pack.catalog.items) {
      const kind = item.kind === 'command' ? 'command' : 'skill';
      const rows = kind === 'skill' ? skillMap : commandMap;
      const reserved = kind === 'skill' ? reservedSkills : reservedCommands;
      const existing = rows.get(item.name);
      if (existing) {
        if (existing.source === pack.source) {
          results.skipped.push({ pack: pack.source, kind, name: item.name, reason: 'already_imported' });
        } else {
          // Deux packs utilisent le même nom : importer le second sous un nom distinct.
          if (!item.valid) {
            results.errors.push({ pack: pack.source, kind, name: item.name, error: item.error || 'Élément non conforme.' });
            continue;
          }
          const baseAlias = aliasFor(item.name, pack.source, kind, new Set());
          const previousAlias = rows.get(baseAlias);
          if (previousAlias && previousAlias.source === pack.source) {
            results.skipped.push({ pack: pack.source, kind, name: baseAlias, reason: 'already_imported' });
            continue;
          }
          const alias = rows.has(baseAlias) ? aliasFor(item.name, pack.source, kind, reserved) : baseAlias;
          reserved.add(alias);
          try {
            const markdown = renameMarkdown(readPackItem(pack.module, item), alias);
            const pinCheck = packManifest.verifyPin(dataDir, {
              pack: pack.source, kind, name: alias, sha256: item.sha256,
            });
            if (!pinCheck.ok && options.allowRepin !== true) {
              results.errors.push({ pack: pack.source, kind, name: item.name, error: 'Empreinte différente de l’épingle locale.' });
              continue;
            }
            const saved = kind === 'skill'
              ? skills.importMarkdown(dataDir, markdown, { source: pack.source })
              : commands.importMarkdown(dataDir, markdown, { source: pack.source });
            packManifest.pinItem(dataDir, {
              pack: pack.source, kind, name: saved.name, sha256: item.sha256, version: pack.version,
            });
            rows.set(saved.name, { name: saved.name, source: pack.source });
            results.imported.push({ pack: pack.source, kind, id: saved.id, name: saved.name, aliasOf: item.name });
            results.aliases.push({ pack: pack.source, kind, from: item.name, name: saved.name });
          } catch (err) {
            results.errors.push({ pack: pack.source, kind, name: item.name, error: String(err?.message || 'Alias impossible.').slice(0, 160) });
          }
        }
        continue;
      }
      if (!item.valid) {
        results.errors.push({ pack: pack.source, kind, name: item.name, error: item.error || 'Élément non conforme.' });
        continue;
      }
      normalIds.push(item.id);
    }
    if (normalIds.length === 0) continue;
    try {
      const imported = pack.module.importItems(dataDir, { items: normalIds, allowRepin: options.allowRepin === true });
      for (const row of imported.imported || []) {
        const kind = row.kind === 'command' ? 'command' : 'skill';
        (kind === 'skill' ? skillMap : commandMap).set(row.name, { name: row.name, source: pack.source });
        results.imported.push({ pack: pack.source, kind, id: row.id, name: row.name });
      }
      for (const row of imported.skipped || []) {
        results.skipped.push({ pack: pack.source, kind: row.kind, name: row.name, reason: row.reason || 'skipped' });
      }
      for (const row of imported.errors || []) {
        results.errors.push({ pack: pack.source, kind: row.kind || '', name: row.name || row.id || '', error: String(row.error || 'Import impossible.').slice(0, 160) });
      }
    } catch (err) {
      results.errors.push({ pack: pack.source, error: String(err?.message || 'Import du pack impossible.').slice(0, 160) });
    }
  }
  results.packs += 1;
  const libraryItems = [
    { kind: 'skill', name: 'bibliotheque-ressources' },
    { kind: 'command', name: 'ressource' },
  ];
  const libraryMissing = libraryItems.filter((item) => !(item.kind === 'skill' ? skillMap : commandMap).has(item.name));
  if (libraryMissing.length === 0) {
    for (const item of libraryItems) {
      const row = (item.kind === 'skill' ? skillMap : commandMap).get(item.name);
      results.skipped.push({ pack: 'bibliotheque', kind: item.kind, name: item.name, reason: row?.source === 'bibliotheque' ? 'already_imported' : 'existing' });
    }
  } else {
    try {
      const imported = libraryPack.importStarterItems(dataDir);
      for (const row of imported.imported || []) {
        const kind = row.kind === 'command' ? 'command' : 'skill';
        (kind === 'skill' ? skillMap : commandMap).set(row.name, { name: row.name, source: 'bibliotheque' });
        results.imported.push({ pack: 'bibliotheque', kind, id: row.id, name: row.name });
      }
      for (const row of imported.skipped || []) {
        results.skipped.push({ pack: 'bibliotheque', kind: row.kind, name: row.name, reason: row.reason || 'existing' });
      }
    } catch (err) {
      results.errors.push({ pack: 'bibliotheque', error: String(err?.message || 'Import de la bibliothèque impossible.').slice(0, 160) });
    }
  }
  results.ok = results.errors.length === 0;
  if (results.imported.length > 0 || results.errors.length > 0) {
    try {
      audit.logEvent(dataDir, 'pack_auto_sync', {
        packs: results.packs,
        imported: results.imported.length,
        aliases: results.aliases.length,
        errors: results.errors.length,
      });
    } catch {
      // Journal non bloquant : l’import reste valide.
    }
  }
  return results;
}

module.exports = { PACKS, syncAll, renameMarkdown, aliasFor };
