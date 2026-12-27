const budget = require('./budget.cjs');
const capabilities = require('./capabilities.cjs');
const { resolveModelWithReason } = require('./agent-helpers.cjs');

const TOOL_LABELS = {
  fs_list: 'Lister le dossier autorisé',
  fs_read_text: 'Lire un fichier',
  fs_search: 'Chercher dans les fichiers',
  fs_info: 'Lire les informations d’un fichier',
  fs_write_text: 'Écrire un fichier',
  fs_mkdir: 'Créer un dossier',
  fs_copy: 'Copier un fichier',
  fs_move: 'Déplacer un fichier',
  fs_delete: 'Supprimer un fichier',
  fs_organize: 'Organiser des fichiers (aperçu)',
  web_search: 'Chercher sur le web',
  web_fetch: 'Lire une page web',
  web_search_and_fetch: 'Chercher et lire le web',
  browser_open: 'Ouvrir une page dans le navigateur',
  browser_text: 'Lire le texte de la page',
  browser_extract_links: 'Lire les liens et formulaires',
  browser_click: 'Cliquer sur la page (confirmation obligatoire)',
  browser_fill_form: 'Remplir un formulaire (confirmation obligatoire)',
  browser_screenshot: 'Prendre une capture de la page',
  shell_run: 'Exécuter une commande PowerShell (confirmation)',
  sculta_status: 'Vérifier le moteur CAO Sculta',
};

function capOf(tool) {
  try {
    return capabilities.capabilitiesFor(tool);
  } catch {
    return null;
  }
}

function approvalLabel(tool, caps, settings, autonomy) {
  if (tool === 'browser_click' || tool === 'browser_fill_form') return 'Confirmation obligatoire, même en mode autonome';
  if (!caps) return 'Inconnu';
  if (autonomy) {
    if (caps.dangerous) return settings?.autonomyAllowDangerous ? 'Autorisé en mode autonome (outil dangereux autorisé)' : 'Refusé en mode autonome (outil dangereux non autorisé)';
    return 'Autorisé en mode autonome';
  }
  if (caps.dangerous) return 'Confirmation obligatoire';
  if (caps.effect === 'write' && ['files', 'shell', 'cad', 'mcp'].includes(caps.scope)) return 'Confirmation obligatoire';
  return 'Autorisé sans confirmation';
}

function estimateCost(settings, prompt, steps, route = {}) {
  const promptTokens = Math.max(50, Math.ceil((String(prompt || '').length + 1200) / 4));
  const completionTokens = Math.max(200, steps * 400);
  const usd = budget.computeCost(settings, promptTokens, completionTokens, route);
  const maxUsd = budget.computeCost(settings, promptTokens + Math.max(0, steps - 1) * 1500, completionTokens + Math.max(0, steps - 1) * 600, route);
  return {
    usd,
    maxUsd: Math.max(usd, maxUsd),
    promptTokens,
    completionTokens,
    steps,
    free: usd === 0,
    note: 'Estimation locale indicative (environ 4 caractères par jeton), hors appels d’outils.',
  };
}

function buildTaskPlan(input = {}, deps = {}) {
  const settings = deps.settings || {};
  const store = deps.store || null;
  const dataDir = deps.dataDir || process.cwd();
  const autonomy = Boolean(input.autonomy);
  const kind = input.kind || (autonomy ? 'autonomy' : 'agent');
  const prompt = String(input.prompt || input.goal || '').trim();
  const dryRun = input.dryRun === true;
  const maxSteps = Math.max(1, Math.min(20, Number(settings.agentMaxSteps) || 8));
  const maxCycles = autonomy
    ? Math.max(1, Math.min(1000, Number(input.maxCycles) || Number(settings.autonomyMaxCyclesPerDay) || 5))
    : 1;
  const budgetSteps = autonomy ? Math.min(20, maxSteps * Math.min(maxCycles, 5)) : maxSteps;
  let resolved;
  try {
    resolved = resolveModelWithReason(
      {
        modelId: input.modelId || undefined,
        model: input.model || undefined,
        provider: input.provider || undefined,
      },
      settings,
      store,
    );
  } catch (err) {
    resolved = {
      apiModel: '',
      label: '',
      provider: '',
      automatic: false,
      reason: String(err?.message || 'Modèle indisponible.').slice(0, 200),
      error: true,
    };
  }
  const modelRow = store && resolved.apiModel
    ? (store.listModels() || []).find((row) => row.status === 'active' && row.api_model === resolved.apiModel) || null
    : null;
  const route = {
    baseUrl: settings.baseUrl || '',
    ...(modelRow?.priceInputPerM !== undefined ? { priceInputPerM: modelRow.priceInputPerM } : {}),
    ...(modelRow?.priceOutputPerM !== undefined ? { priceOutputPerM: modelRow.priceOutputPerM } : {}),
  };
  const estimatedCost = estimateCost(settings, prompt, budgetSteps, route);
  const budgetState = budget.check(dataDir, settings, estimatedCost.usd);
  const warnings = [];
  if (resolved.error) warnings.push(resolved.reason);
  if (!resolved.apiModel) warnings.push('Aucun modèle actif : ajoutez un modèle dans le Hub.');
  if (!settings.allowedRoot) warnings.push('Aucun dossier autorisé : les outils fichiers échoueront.');
  if (dryRun) warnings.push('Essai à blanc : les actions seront simulées, sans écriture, clic ni appel réseau d’outil.');
  for (const alert of budgetState.alerts || []) warnings.push(alert.message);
  if (!budgetState.ok) warnings.push(budgetState.error);

  const wantsRead = /(lis|lire|liste|résume|resume|analyse|analys|cherche|trouve|fichier|dossier|document|mémoire|memoire)/i.test(prompt);
  const wantsWrite = /(écris|ecris|crée|creer|cree|modifie|enregistre|sauvegarde|remplace|corrige|génère|genere|prépare|prepare|rédige|redige|mets? à jour|maj)/i.test(prompt);
  const wantsWeb = /(web|internet|en ligne|actualit|recherche sur|cherche sur|source en ligne)/i.test(prompt);
  const wantsBrowser = /(navigateur|ouvre (un|le) site|page web|clique|formulaire|remplis|remplit|connecte-toi|site web)/i.test(prompt);
  const wantsShell = /(commande|shell|powershell|terminal|script|build|compile|lance les tests|npm|git)\b/i.test(prompt);
  const wantsCad = /(sculta|\bstl\b|\b3d\b|imprim|cao|mod[èe]le 3d)/i.test(prompt);
  const requested = [];
  const add = (tool) => {
    if (requested.includes(tool)) return;
    const caps = capOf(tool);
    if (!caps) return;
    requested.push(tool);
    return caps;
  };
  if (wantsRead || (!wantsWrite && !wantsWeb && !wantsBrowser && !wantsShell && !wantsCad)) {
    add('fs_list');
    add('fs_read_text');
    if (/(cherche|trouve|recherche)/i.test(prompt)) add('fs_search');
  }
  if (wantsWrite) {
    add('fs_list');
    add('fs_read_text');
    add('fs_write_text');
    if (/(dossier|répertoire|repertoire)/i.test(prompt)) add('fs_mkdir');
    if (/(classe|range|organise|trie)/i.test(prompt)) add('fs_organize');
  }
  if (wantsWeb) {
    add('web_fetch');
    add('web_search');
  }
  if (wantsBrowser) {
    add('browser_open');
    add('browser_extract_links');
    if (/(clique|bouton|valide|envoie|soumet)/i.test(prompt)) add('browser_click');
    if (/(formulaire|remplis|remplit|champ|saisis)/i.test(prompt)) add('browser_fill_form');
  }
  if (wantsShell) add('shell_run');
  if (wantsCad && settings.scultaEnabled) add('sculta_status');

  const actions = [];
  const rightsMap = new Map();
  for (const tool of requested) {
    const caps = capOf(tool);
    if (!caps) continue;
    const disabled = (tool.startsWith('web_') && !settings.webEnabled)
      || (tool.startsWith('browser_') && !settings.browserEnabled)
      || (tool === 'shell_run' && !settings.shellEnabled)
      || (tool === 'sculta_status' && !settings.scultaEnabled);
    const entry = {
      tool,
      label: TOOL_LABELS[tool] || tool,
      scope: caps.scope,
      effect: caps.effect,
      rights: `${caps.scope}:${caps.effect === 'write' ? 'écriture' : 'lecture'}`,
      approval: approvalLabel(tool, caps, settings, autonomy),
      enabled: !disabled,
    };
    actions.push(entry);
    if (disabled) warnings.push(`${entry.label} : fonctionnalité désactivée dans les réglages.`);
    const key = `${caps.scope}:${caps.effect}`;
    if (!rightsMap.has(key)) {
      rightsMap.set(key, {
        scope: caps.scope,
        effect: caps.effect,
        label: `${caps.scope} · ${caps.effect === 'write' ? 'écriture' : 'lecture'}`,
        allowedRoot: caps.scope === 'files' ? String(settings.allowedRoot || '') : '',
      });
    }
  }
  if (settings.browserEnabled && wantsBrowser) {
    const domains = String(settings.browserAllowedDomains || '').trim();
    if (!domains) warnings.push('Aucun domaine navigateur autorisé : ouvrez Paramètres > Agent.');
    if (domains === '*') warnings.push('Tous les sites publics sont autorisés : les clics et formulaires demandent une confirmation humaine.');
  }
  if (actions.length === 0) {
    warnings.push('Aucune action précise détectée : l’agent choisira les outils adaptés.');
  }
  return {
    generatedAt: new Date().toISOString(),
    kind,
    autonomy,
    dryRun,
    resumable: true,
    promptPreview: prompt.slice(0, 240),
    model: {
      apiModel: resolved.apiModel,
      label: resolved.label || resolved.apiModel,
      provider: resolved.provider || '',
      automatic: Boolean(resolved.automatic),
      reason: resolved.reason || '',
    },
    estimatedCost,
    budget: {
      weekUsd: budgetState.weekUsd,
      monthUsd: budgetState.monthUsd,
      weeklyLimitUsd: budgetState.weeklyLimitUsd,
      monthlyLimitUsd: budgetState.monthlyLimitUsd,
      percentWeek: budgetState.percentWeek,
      percentMonth: budgetState.percentMonth,
      alerts: budgetState.alerts || [],
      ok: budgetState.ok,
      error: budgetState.error || '',
    },
    actions,
    rights: [...rightsMap.values()],
    warnings,
  };
}

module.exports = { buildTaskPlan, estimateCost, approvalLabel };
