const fs = require('node:fs');
const { ValidationError } = require('./errors.cjs');
const { normalizeRoot } = require('./paths.cjs');

const SPECIALTIES = ['code', 'math', 'analyse', 'creatif', 'general'];
const STATUSES = ['active', 'inactive', 'quarantine'];

const BRAIN_LIMIT = { min: 1, max: 1048576, default: 500 };

const LIMITS = {
  prompt: 8000,
  message: 8000,
  name: 80,
  provider: 60,
  apiModel: 120,
  baseUrl: 400,
  key: 400,
  maxParallel: { min: 1, max: 6 },
  temperature: { min: 0.1, max: 1.5 },
  weight: { min: 0.1, max: 3 },
  timeout: { min: 5000, max: 180000 },
  brainLimitMb: BRAIN_LIMIT,
  hexGlossary: 8000,
};

function clampNumber(value, min, max, fallback) {
  const n = typeof value === 'number' ? value : Number.parseFloat(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.round(Math.min(max, Math.max(min, n)) * 100) / 100;
}

function cleanString(value, maxLength) {
  if (typeof value !== 'string') return '';
  return value.replace(/\s+/g, ' ').trim().slice(0, maxLength);
}

function requireText(value, maxLength, label) {
  const text = cleanString(value, maxLength);
  if (!text) throw new ValidationError(`${label} est obligatoire.`);
  return text;
}

function assertPrompt(value, label = 'Le prompt') {
  const text = typeof value === 'string' ? value.trim() : '';
  if (!text) throw new ValidationError(`${label} est obligatoire.`);
  if (text.length > LIMITS.prompt) {
    throw new ValidationError(`${label} dépasse ${LIMITS.prompt} caractères.`);
  }
  return text;
}

function assertSpecialty(value) {
  return SPECIALTIES.includes(value) ? value : 'general';
}

function assertStatus(value) {
  if (value === undefined) return undefined;
  if (!STATUSES.includes(value)) throw new ValidationError('Statut inconnu.');
  return value;
}

function assertUrl(value) {
  const raw = requireText(value, LIMITS.baseUrl, "L'adresse du fournisseur");
  let url;
  try {
    url = new URL(raw);
  } catch {
    throw new ValidationError("L'adresse du fournisseur est invalide.");
  }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') {
    throw new ValidationError("L'adresse doit commencer par https:// ou http://.");
  }
  const host = url.hostname.replace(/^\[|\]$/g, '').toLowerCase();
  const local = ['localhost', '127.0.0.1', '::1'].includes(host);
  const magnitude = /\/inference\/v1$/i.test(url.pathname);
  if (url.protocol === 'http:' && !local && !magnitude) {
    throw new ValidationError('Le HTTP simple est accepté seulement pour localhost (ou une URL Magnitude /inference/v1, avec avertissement).');
  }
  return raw.replace(/\/+$/, '');
}

function assertApiKey(value) {
  if (typeof value !== 'string') throw new ValidationError('La clé API est invalide.');
  const key = value.trim();
  if (key.length === 0) return '';
  if (key.length > LIMITS.key) throw new ValidationError('La clé API est trop longue.');
  if (/\s/.test(key)) throw new ValidationError('La clé API ne doit pas contenir d’espace.');
  return key;
}

function createModelInput(input = {}) {
  return {
    name: requireText(input.name, LIMITS.name, 'Le nom du modèle'),
    provider: requireText(input.provider, LIMITS.provider, 'Le fournisseur'),
    api_model: requireText(input.api_model, LIMITS.apiModel, "L'identifiant du modèle"),
    specialty: assertSpecialty(input.specialty),
    temperature: clampNumber(
      input.temperature,
      LIMITS.temperature.min,
      LIMITS.temperature.max,
      0.7,
    ),
  };
}

function updateModelInput(input = {}) {
  const patch = {};
  if (input.name !== undefined) patch.name = requireText(input.name, LIMITS.name, 'Le nom du modèle');
  if (input.provider !== undefined) {
    patch.provider = requireText(input.provider, LIMITS.provider, 'Le fournisseur');
  }
  if (input.api_model !== undefined) {
    patch.api_model = requireText(input.api_model, LIMITS.apiModel, "L'identifiant du modèle");
  }
  if (input.specialty !== undefined) patch.specialty = assertSpecialty(input.specialty);
  if (input.status !== undefined) patch.status = assertStatus(input.status);
  if (input.weight !== undefined) {
    patch.weight = clampNumber(
      input.weight,
      LIMITS.weight.min,
      LIMITS.weight.max,
      1,
    );
  }
  if (input.temperature !== undefined) {
    patch.temperature = clampNumber(
      input.temperature,
      LIMITS.temperature.min,
      LIMITS.temperature.max,
      0.7,
    );
  }
  return patch;
}

function settingsPatch(input = {}) {
  const patch = {};
  if (input.baseUrl !== undefined) patch.baseUrl = assertUrl(input.baseUrl);
  if (input.apiKey !== undefined) patch.apiKey = assertApiKey(input.apiKey);
  if (input.judgeModel !== undefined) {
    patch.judgeModel = typeof input.judgeModel === 'string' ? input.judgeModel.slice(0, 60) : '';
  }
  if (input.judgePassThreshold !== undefined) {
    const value = Number(input.judgePassThreshold);
    if (!Number.isFinite(value) || !Number.isInteger(value) || value < 0 || value > 100) {
      throw new ValidationError('Le seuil de réussite du juge doit être un entier entre 0 et 100.');
    }
    patch.judgePassThreshold = value;
  }
  if (input.autoJudge !== undefined) patch.autoJudge = Boolean(input.autoJudge);
  if (input.maxParallel !== undefined) {
    patch.maxParallel = Math.round(
      clampNumber(input.maxParallel, LIMITS.maxParallel.min, LIMITS.maxParallel.max, 3),
    );
  }
  if (input.timeoutMs !== undefined) {
    patch.timeoutMs = Math.round(
      clampNumber(input.timeoutMs, LIMITS.timeout.min, LIMITS.timeout.max, 60000),
    );
  }
  if (input.dailyCallLimit !== undefined) {
    patch.dailyCallLimit = Math.round(clampNumber(input.dailyCallLimit, 0, 10000, 300));
  }
  if (input.dailyTokenLimit !== undefined) {
    patch.dailyTokenLimit = Math.round(
      clampNumber(input.dailyTokenLimit, 0, 50000000, 2000000),
    );
  }
  if (input.expertMode !== undefined) {
    patch.expertMode = Boolean(input.expertMode);
  }
  if (input.obsidianEnabled !== undefined) {
    patch.obsidianEnabled = Boolean(input.obsidianEnabled);
  }
  if (input.obsidianVault !== undefined) {
    const value = typeof input.obsidianVault === 'string' ? input.obsidianVault.trim() : '';
    const parsed = value ? require('node:path').parse(value) : null;
    patch.obsidianVault =
      value && require('node:path').isAbsolute(value) && parsed.root !== value
        ? value.slice(0, 500)
        : '';
  }
  if (input.obsidianPrompted !== undefined) {
    patch.obsidianPrompted = Boolean(input.obsidianPrompted);
  }
  if (input.brainLimitMb !== undefined) {
    const limit = Number(input.brainLimitMb);
    const rounded = Math.round(limit);
    if (
      !Number.isFinite(limit) ||
      rounded < BRAIN_LIMIT.min ||
      rounded > BRAIN_LIMIT.max
    ) {
      throw new ValidationError(
        `La taille du cerveau doit être comprise entre ${BRAIN_LIMIT.min} Mo et ${BRAIN_LIMIT.max} Mo.`,
      );
    }
    patch.brainLimitMb = rounded;
  }
  if (input.allowedRoot !== undefined) {
    const raw = typeof input.allowedRoot === 'string' ? input.allowedRoot.trim() : '';
    if (!raw) patch.allowedRoot = '';
    else {
      const root = normalizeRoot(raw);
      if (!root) throw new ValidationError('Dossier autorisé invalide.');
      let stat;
      try {
        stat = fs.statSync(root);
      } catch {
        throw new ValidationError('Le dossier autorisé est introuvable.');
      }
      if (!stat.isDirectory()) throw new ValidationError('Le dossier autorisé n’est pas un dossier.');
      patch.allowedRoot = root.slice(0, 500);
    }
  }
  for (const key of ['allowNoKey', 'webEnabled', 'browserEnabled', 'shellEnabled', 'evolutionEnabled', 'notifyDesktop', 'autonomyMode', 'autonomyAllowDangerous', 'autoBackupEnabled', 'magnitudeAutoStart', 'scultaEnabled', 'scultaPrintEnabled', 'contextControlEnabled', 'suggestionsEnabled', 'instinctObserverEnabled', 'vaccineLoopEnabled', 'auditHmacEnabled', 'conclusionVerifierEnabled', 'skillGraphEnabled', 'voiceSttEnabled', 'voiceTtsEnabled', 'voiceChatterboxCloningConsent', 'voiceChatterboxAutoFallback']) {
    if (input[key] !== undefined) patch[key] = Boolean(input[key]);
  }
  if (input.scopeGuardMode !== undefined) {
    const mode = String(input.scopeGuardMode || '').trim().toLowerCase();
    if (!['off', 'observe', 'enforce'].includes(mode)) throw new ValidationError('Mode du contrat de périmètre invalide (off, observe ou enforce).');
    patch.scopeGuardMode = mode;
  }
  if (input.riskGateMode !== undefined) {
    const mode = String(input.riskGateMode || '').trim().toLowerCase();
    if (!['off', 'advise', 'block'].includes(mode)) throw new ValidationError('Mode du détecteur de risque invalide (off, advise ou block).');
    patch.riskGateMode = mode;
  }
  if (input.voiceSttUrl !== undefined) {
    patch.voiceSttUrl = require('./voice.cjs').normalizeSttUrl(input.voiceSttUrl);
  }
  if (input.voiceTtsEngine !== undefined) {
    const engine = String(input.voiceTtsEngine || '').trim().toLowerCase();
    if (!['system', 'chatterbox'].includes(engine)) {
      throw new ValidationError('Moteur de lecture vocale invalide (system ou chatterbox).');
    }
    patch.voiceTtsEngine = engine;
  }
  if (input.voiceChatterboxUrl !== undefined) {
    patch.voiceChatterboxUrl = require('./chatterbox.cjs').normalizeTtsUrl(input.voiceChatterboxUrl);
  }
  if (input.voiceChatterboxModel !== undefined) {
    patch.voiceChatterboxModel = require('./chatterbox.cjs').normalizeModel(input.voiceChatterboxModel);
  }
  if (input.voiceChatterboxLanguage !== undefined) {
    const model = input.voiceChatterboxModel !== undefined
      ? require('./chatterbox.cjs').normalizeModel(input.voiceChatterboxModel)
      : 'multilingual';
    patch.voiceChatterboxLanguage = require('./chatterbox.cjs').normalizeLanguage(input.voiceChatterboxLanguage, model);
  }
  if (input.voiceChatterboxReferencePath !== undefined) {
    const raw = typeof input.voiceChatterboxReferencePath === 'string' ? input.voiceChatterboxReferencePath.trim() : '';
    if (raw.length > 600) throw new ValidationError('Référence vocale trop longue (600 caractères maximum).');
    if (raw.includes('\0') || raw.includes('\r') || raw.includes('\n')) throw new ValidationError('Référence vocale invalide.');
    patch.voiceChatterboxReferencePath = raw;
  }
  if (input.modelProfile !== undefined) {
    const profile = String(input.modelProfile || '').trim().toLowerCase();
    if (!['', 'eco', 'max', 'test'].includes(profile)) throw new ValidationError('Profil de modèle invalide (eco, max ou test).');
    patch.modelProfile = profile;
  }
  if (input.scultaUnit !== undefined) {
    const unit = typeof input.scultaUnit === 'string' ? input.scultaUnit.trim().toLowerCase() : '';
    if (!['m', 'cm', 'mm', 'um', 'in', 'ft'].includes(unit)) {
      throw new ValidationError('Unité Sculta invalide (mm, cm, m, um, in ou ft).');
    }
    patch.scultaUnit = unit;
  }
  for (const key of ['scultaPrinter', 'scultaMaterial']) {
    if (input[key] === undefined) continue;
    const value = typeof input[key] === 'string' ? input[key].trim() : '';
    if (value && (!/^[a-zA-Z0-9_.-]{1,60}$/.test(value))) {
      throw new ValidationError('Profil d’impression 3D invalide (chiffres, lettres, tirets et points).');
    }
    patch[key] = value;
  }
  if (input.mcpServers !== undefined) {
    patch.mcpServers = cleanMcpServers(input.mcpServers);
  }
  if (input.hexGlossary !== undefined) {
    const raw = typeof input.hexGlossary === 'string' ? input.hexGlossary.replace(/\r\n?/g, '\n').trim() : '';
    if (raw.length > LIMITS.hexGlossary) {
      throw new ValidationError('Glossaire Hex trop long (8000 caractères maximum).');
    }
    patch.hexGlossary = raw;
  }
  if (input.magnitudeBaseUrl !== undefined) {
    const raw = typeof input.magnitudeBaseUrl === 'string' ? input.magnitudeBaseUrl.trim() : '';
    patch.magnitudeBaseUrl = raw
      ? assertUrl(raw)
      : 'http://127.0.0.1:10100/inference/v1';
  }
  if (input.magnitudeRemoteKey !== undefined) {
    patch.magnitudeRemoteKey = assertApiKey(input.magnitudeRemoteKey);
    patch.clearMagnitudeKey = Boolean(input.clearMagnitudeKey);
  }
  if (input.magnitudePinnedVersion !== undefined) {
    patch.magnitudePinnedVersion = typeof input.magnitudePinnedVersion === 'string'
      ? input.magnitudePinnedVersion.replace(/[^a-zA-Z0-9._+-]/g, '').slice(0, 60)
      : '';
  }
  if (input.browserAllowedDomains !== undefined) {
    const rawList = Array.isArray(input.browserAllowedDomains)
      ? input.browserAllowedDomains
      : String(input.browserAllowedDomains || '').split(/[\s,;]+/);
    const seen = [];
    for (const item of rawList) {
      const domain = String(item || '').trim().toLowerCase().replace(/^https?:\/\//, '').replace(/\/.*$/, '').replace(/^\*\./, '').replace(/\.$/, '');
      if (!domain) continue;
      if (domain === '*') {
        if (!seen.includes('*')) seen.push('*');
        continue;
      }
      if (!/^[a-z0-9]([a-z0-9.-]*[a-z0-9])?$/.test(domain) || domain.includes('..')) {
        throw new ValidationError(`Domaine autorisé invalide : ${domain.slice(0, 80)}`);
      }
      if (!seen.includes(domain)) seen.push(domain);
      if (seen.length >= 30) break;
    }
    patch.browserAllowedDomains = seen.join(',');
  }
  const integerRules = {
    agentMaxSteps: [2, 20, 8],
    contextBudgetTokens: [1500, 32000, 6000],
    evolutionMaxCyclesPerDay: [1, 1000, 1000],
    autonomyMaxCyclesPerDay: [1, 1000, 5],
    autoBackupIntervalHours: [1, 168, 24],
  };
  for (const [key, rule] of Object.entries(integerRules)) {
    if (input[key] === undefined) continue;
    const value = Number(input[key]);
    if (!Number.isFinite(value) || !Number.isInteger(value) || value < rule[0] || value > rule[1]) {
      throw new ValidationError(`${key} doit être un entier entre ${rule[0]} et ${rule[1]}.`);
    }
    patch[key] = value;
  }
  const numberRules = {
    weeklyBudgetUsd: [0, 100000, 0],
    monthlyBudgetUsd: [0, 100000, 0],
    priceInputPerM: [0, 1000, 0],
    priceOutputPerM: [0, 1000, 0],
    voiceChatterboxExaggeration: [0, 1, 0.5],
    voiceChatterboxCfgWeight: [0, 1, 0.5],
    voiceChatterboxTemperature: [0.05, 1.5, 0.8],
  };
  for (const [key, rule] of Object.entries(numberRules)) {
    if (input[key] === undefined) continue;
    const value = Number(input[key]);
    if (!Number.isFinite(value) || value < rule[0] || value > rule[1]) {
      throw new ValidationError(`${key} doit être un nombre entre ${rule[0]} et ${rule[1]}.`);
    }
    patch[key] = Math.round(value * 10000) / 10000;
  }
  if (input.agentModel !== undefined) {
    patch.agentModel = typeof input.agentModel === 'string' ? input.agentModel.trim().slice(0, 120) : '';
  }
  if (input.providers !== undefined) patch.providers = providersPatch(input.providers);
  return patch;
}

/** Nettoie une liste de fournisseurs de secours. Les clés restent chiffrées dans le store. */
function providersPatch(input) {
  if (!Array.isArray(input)) throw new ValidationError('Liste de fournisseurs invalide.');
  const rows = [];
  for (const [index, row] of input.slice(0, 8).entries()) {
    if (!row || typeof row !== 'object' || Array.isArray(row)) throw new ValidationError('Fournisseur invalide.');
    const name = cleanString(row.name, 80) || `Fournisseur ${index + 1}`;
    const baseUrl = row.baseUrl ? assertUrl(row.baseUrl) : '';
    const model = cleanString(row.model, 120);
    const apiKey = row.apiKey !== undefined ? assertApiKey(row.apiKey) : '';
    const id = typeof row.id === 'string' && /^[a-zA-Z0-9-]{1,60}$/.test(row.id) ? row.id : '';
    const prices = {};
    for (const key of ['priceInputPerM', 'priceOutputPerM']) {
      if (row[key] === undefined || row[key] === '' || row[key] === null) continue;
      const value = Number(row[key]);
      if (!Number.isFinite(value) || value < 0 || value > 1000) {
        throw new ValidationError(`${key} doit être un nombre entre 0 et 1000.`);
      }
      prices[key] = Math.round(value * 10000) / 10000;
    }
    rows.push({
      id,
      name,
      baseUrl,
      model,
      enabled: row.enabled !== false,
      ...(row.allowNoKey === true ? { allowNoKey: true } : {}),
      ...(row.local === true ? { local: true } : {}),
      ...prices,
      ...(apiKey ? { apiKey } : {}),
      clearKey: Boolean(row.clearKey),
    });
  }
  return rows;
}

function cleanMcpServers(value) {
  let raw = value;
  if (typeof raw === 'string') {
    const text = raw.trim();
    if (!text) return '[]';
    if (text.length > 8000) throw new ValidationError('Configuration MCP trop longue (8000 caractères maximum).');
    try {
      raw = JSON.parse(text);
    } catch {
      throw new ValidationError('Configuration MCP : JSON invalide.');
    }
  }
  if (!Array.isArray(raw)) throw new ValidationError('Configuration MCP : une liste de serveurs est attendue.');
  if (raw.length > 5) throw new ValidationError('Configuration MCP : 5 serveurs maximum.');
  const seen = new Set();
  const servers = [];
  for (const row of raw) {
    if (!row || typeof row !== 'object' || Array.isArray(row)) {
      throw new ValidationError('Configuration MCP : serveur invalide.');
    }
    for (const key of Object.keys(row)) {
      if (!['name', 'command', 'args', 'enabled', 'allowedTools', 'allowActions'].includes(key)) {
        throw new ValidationError(`Configuration MCP : champ inconnu (${String(key).slice(0, 40)}).`);
      }
    }
    const name = typeof row.name === 'string' ? row.name.trim().toLowerCase() : '';
    if (!/^[a-z0-9][a-z0-9_-]{0,39}$/.test(name)) {
      throw new ValidationError('Configuration MCP : nom de serveur invalide (lettres minuscules, chiffres, - ou _).');
    }
    if (seen.has(name)) throw new ValidationError(`Configuration MCP : serveur en double (${name}).`);
    seen.add(name);
    const command = typeof row.command === 'string' ? row.command.trim() : '';
    if (!command || command.length > 300 || /[\r\n\0]/.test(command)) {
      throw new ValidationError(`Configuration MCP : commande invalide pour ${name}.`);
    }
    if (process.platform === 'win32' && /\.(cmd|bat)$/i.test(command)) {
      throw new ValidationError('Configuration MCP : utilisez un exécutable .exe ou node avec un script, pas un fichier .cmd ou .bat.');
    }
    const args = [];
    if (row.args !== undefined) {
      if (!Array.isArray(row.args) || row.args.length > 20) {
        throw new ValidationError(`Configuration MCP : arguments invalides pour ${name} (20 maximum).`);
      }
      for (const item of row.args) {
        if (typeof item !== 'string' || item.length > 300 || /[\r\n\0]/.test(item)) {
          throw new ValidationError(`Configuration MCP : argument invalide pour ${name}.`);
        }
        args.push(item);
      }
    }
    let allowedTools;
    if (row.allowedTools !== undefined) {
      if (!Array.isArray(row.allowedTools) || row.allowedTools.length > 80) {
        throw new ValidationError(`Configuration MCP : allowedTools invalide pour ${name} (80 motifs maximum).`);
      }
      allowedTools = [];
      for (const item of row.allowedTools) {
        if (typeof item !== 'string') {
          throw new ValidationError(`Configuration MCP : motif allowedTools invalide pour ${name}.`);
        }
        const pattern = item.trim();
        if (!pattern || pattern.length > 80 || !/^[A-Za-z0-9_.*-]+$/.test(pattern) || pattern.indexOf('*') !== -1 && pattern.indexOf('*') !== pattern.length - 1) {
          throw new ValidationError(`Configuration MCP : motif allowedTools invalide pour ${name} (lettres, chiffres, _ . - et * final).`);
        }
        allowedTools.push(pattern);
      }
    }
    const base = command.replace(/\\/g, '/').split('/').pop().toLowerCase();
    const isFreefall = name === 'freefall' || /^freefall(?:\.(?:exe|com))?$/.test(base);
    if (row.allowActions !== undefined && !isFreefall) {
      throw new ValidationError('Configuration MCP : allowActions est réservé au serveur Freefall.');
    }
    servers.push({
      name,
      command,
      args,
      enabled: row.enabled !== false,
      ...(isFreefall && row.allowActions === true ? { allowActions: true } : {}),
      ...(allowedTools ? { allowedTools } : {}),
    });
  }
  return JSON.stringify(servers);
}

module.exports = {
  cleanMcpServers,
  SPECIALTIES,
  STATUSES,
  LIMITS,
  BRAIN_LIMIT,
  clampNumber,
  cleanString,
  assertPrompt,
  assertSpecialty,
  assertStatus,
  assertUrl,
  assertApiKey,
  createModelInput,
  updateModelInput,
  settingsPatch,
  providersPatch,
};
