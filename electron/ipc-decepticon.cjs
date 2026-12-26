/**
 * Canaux IPC des ajouts inspirés de Decepticon : sécurité, contrats, plans, preuves, packs.
 * Toutes les actions sont déclenchées par un clic humain. Aucun outil agent ajouté.
 */
const skillReview = require('./skill-review.cjs');
const enquetePack = require('./enquete-pack.cjs');
const aasPack = require('./aas-pack.cjs');
const designDnaPack = require('./design-dna-pack.cjs');
const designDnaScenario = require('./design-dna-scenario.cjs');
const uiUxProMaxPack = require('./ui-ux-pro-max-pack.cjs');
const playwrightMcpPack = require('./playwright-mcp-pack.cjs');
const publicApisPack = require('./public-apis-pack.cjs');
const infisicalPack = require('./infisical-pack.cjs');
const affinePack = require('./affine-pack.cjs');
const ytdlpPack = require('./ytdlp-pack.cjs');
const humanizerPack = require('./humanizer-pack.cjs');
const superpowersPack = require('./superpowers-pack.cjs');
const paperclipPack = require('./paperclip-pack.cjs');
const openseoPack = require('./openseo-pack.cjs');
const artexPack = require('./artex-pack.cjs');
const umamiPack = require('./umami-pack.cjs');
const mailflarePack = require('./mailflare-pack.cjs');
const autohedgePack = require('./autohedge-pack.cjs');
const vibeTradingPack = require('./vibe-trading-pack.cjs');
const unslopPack = require('./unslop-anything-pack.cjs');
const openLlmVtuberPack = require('./open-llm-vtuber-pack.cjs');
const ragAnythingPack = require('./rag-anything-pack.cjs');
const stickmanPack = require('./stickman-pack.cjs');
const stickmanScenario = require('./stickman-scenario.cjs');
const designPassports = require('./design-passports.cjs');
const goalsRoles = require('./goals-roles.cjs');
const hitlPolicy = require('./hitl-policy.cjs');
const scopeGuard = require('./scope-guard.cjs');
const audit = require('./audit.cjs');
const opplan = require('./opplan.cjs');
const evidence = require('./evidence.cjs');
const modelProfiles = require('./model-profiles.cjs');
const modelPresets = require('./model-presets.cjs');
const conclusionVerifier = require('./conclusion-verifier.cjs');
const skillGraph = require('./skill-graph.cjs');
const knowledgeLinks = require('./knowledge-links.cjs');
const packManifest = require('./pack-manifest.cjs');
const vaccine = require('./vaccine.cjs');

function registerDecepticon({ handle, dataDir, store, requests }) {
  const settings = () => store.getSettings();
  const registerChannel = typeof handle === 'function' ? handle : () => {};

  registerChannel('skill-review:corpus', () => skillReview.corpusAudit(dataDir));

  // Packs Markdown « Enquête et rapport », AAS adapté et Design DNA, puis épingles de packs.
  registerChannel('enquete:list', () => enquetePack.list());
  registerChannel('enquete:import', (payload) => enquetePack.importItems(dataDir, payload || {}));
  registerChannel('aas:list', () => aasPack.list());
  registerChannel('aas:import', (payload) => aasPack.importItems(dataDir, payload || {}));
  registerChannel('design:list', () => designDnaPack.list());
  registerChannel('design:import', (payload) => designDnaPack.importItems(dataDir, payload || {}));
  registerChannel('design:visual-scenario', () => designDnaScenario.addVisualFidelityScenario(dataDir));
  registerChannel('stickman:list', () => stickmanPack.list());
  registerChannel('stickman:import', (payload) => stickmanPack.importItems(dataDir, payload || {}));
  registerChannel('uiux:list', () => uiUxProMaxPack.list());
  registerChannel('uiux:import', (payload) => uiUxProMaxPack.importItems(dataDir, payload || {}));
  registerChannel('playwright-pack:list', () => playwrightMcpPack.list());
  registerChannel('playwright-pack:import', (payload) => playwrightMcpPack.importItems(dataDir, payload || {}));
  registerChannel('public-apis:list', () => publicApisPack.list());
  registerChannel('public-apis:import', (payload) => publicApisPack.importItems(dataDir, payload || {}));
  registerChannel('infisical:list', () => infisicalPack.list());
  registerChannel('infisical:import', (payload) => infisicalPack.importItems(dataDir, payload || {}));
  registerChannel('affine:list', () => affinePack.list());
  registerChannel('affine:import', (payload) => affinePack.importItems(dataDir, payload || {}));
  registerChannel('ytdlp-pack:list', () => ytdlpPack.list());
  registerChannel('ytdlp-pack:import', (payload) => ytdlpPack.importItems(dataDir, payload || {}));
  registerChannel('humanizer:list', () => humanizerPack.list());
  registerChannel('humanizer:import', (payload) => humanizerPack.importItems(dataDir, payload || {}));
  registerChannel('superpowers:list', () => superpowersPack.list());
  registerChannel('superpowers:import', (payload) => superpowersPack.importItems(dataDir, payload || {}));
  registerChannel('paperclip:list', () => paperclipPack.list());
  registerChannel('paperclip:import', (payload) => paperclipPack.importItems(dataDir, payload || {}));
  registerChannel('openseo:list', () => openseoPack.list());
  registerChannel('openseo:import', (payload) => openseoPack.importItems(dataDir, payload || {}));
  registerChannel('artex:list', () => artexPack.list());
  registerChannel('artex:import', (payload) => artexPack.importItems(dataDir, payload || {}));
  registerChannel('umami:list', () => umamiPack.list());
  registerChannel('umami:import', (payload) => umamiPack.importItems(dataDir, payload || {}));
  registerChannel('mailflare:list', () => mailflarePack.list());
  registerChannel('mailflare:import', (payload) => mailflarePack.importItems(dataDir, payload || {}));
  registerChannel('autohedge:list', () => autohedgePack.list());
  registerChannel('autohedge:import', (payload) => autohedgePack.importItems(dataDir, payload || {}));
  registerChannel('vibe-trading:list', () => vibeTradingPack.list());
  registerChannel('vibe-trading:import', (payload) => vibeTradingPack.importItems(dataDir, payload || {}));
  registerChannel('unslop:list', () => unslopPack.list());
  registerChannel('unslop:import', (payload) => unslopPack.importItems(dataDir, payload || {}));
  registerChannel('open-llm-vtuber:list', () => openLlmVtuberPack.list());
  registerChannel('open-llm-vtuber:import', (payload) => openLlmVtuberPack.importItems(dataDir, payload || {}));
  registerChannel('rag-anything:list', () => ragAnythingPack.list());
  registerChannel('rag-anything:import', (payload) => ragAnythingPack.importItems(dataDir, payload || {}));
  registerChannel('stickman:eval-scenario', () => stickmanScenario.addStickmanScenario(dataDir));
  registerChannel('design:passports-list', (payload) => designPassports.list(dataDir, settings(), payload || {}));
  registerChannel('design:passports-save', (payload) => designPassports.save(dataDir, settings(), payload || {}));
  registerChannel('goals-roles:list', () => goalsRoles.list(dataDir));
  registerChannel('goals-roles:save-goal', (payload) => goalsRoles.saveGoal(dataDir, payload || {}));
  registerChannel('goals-roles:delete-goal', (payload) => goalsRoles.deleteGoal(dataDir, payload?.id));
  registerChannel('goals-roles:save-role', (payload) => goalsRoles.saveRole(dataDir, payload || {}));
  registerChannel('goals-roles:delete-role', (payload) => goalsRoles.deleteRole(dataDir, payload?.id));
  registerChannel('packs:pins', () => packManifest.listPins(dataDir));

  // Politique HITL déclarative, gérée par l’utilisateur uniquement.
  registerChannel('hitl:status', () => hitlPolicy.status(dataDir));
  registerChannel('hitl:save', (payload) => hitlPolicy.saveRule(dataDir, payload || {}));
  registerChannel('hitl:delete', (payload) => hitlPolicy.removeRule(dataDir, payload?.id));

  // Contrat de périmètre : observation ou blocage fail-closed.
  registerChannel('scope:status', () => scopeGuard.status(dataDir, settings()));
  registerChannel('scope:save', (payload) => scopeGuard.save(dataDir, payload || {}));

  // Audit renforcé : signature HMAC locale facultative.
  registerChannel('audit:hmac-status', () => ({ ...audit.status(dataDir), verify: audit.verify(dataDir) }));
  registerChannel('audit:hmac-enable', () => {
    const status = audit.enableHmac(dataDir);
    store.saveSettings({ auditHmacEnabled: true });
    return { ...status, verify: audit.verify(dataDir) };
  });
  registerChannel('audit:hmac-disable', () => {
    const status = audit.disableHmac(dataDir);
    store.saveSettings({ auditHmacEnabled: false });
    return { ...status, verify: audit.verify(dataDir) };
  });
  registerChannel('security:injection-status', () => {
    const events = audit.listEvents(dataDir, 300);
    const injections = events.filter((row) => row.type === 'injection_detected');
    const count = (type) => events.filter((row) => row.type === type).length;
    return {
      injections: injections.slice(0, 20),
      counts: {
        injections: injections.length,
        hitlDenied: count('hitl_denied'),
        scopeDenied: count('scope_denied'),
        scopeObserved: count('scope_observation'),
        approvalsDenied: count('approval_denied'),
      },
    };
  });

  // Boucle vaccin : propositions d’évaluation issues d’incidents, jamais appliquées seules.
  registerChannel('vaccine:status', () => ({ incidents: vaccine.collectIncidents(dataDir), proposals: vaccine.buildSuggestions(dataDir) }));

  // OPPLAN : plan de tâche en DAG.
  registerChannel('opplan:list', (payload) => opplan.list(dataDir, payload?.limit));
  registerChannel('opplan:get', (payload) => opplan.summary(opplan.get(dataDir, payload?.runId)));
  registerChannel('opplan:step', (payload) => opplan.summary(opplan.setStep(dataDir, payload?.runId, payload?.stepId, payload?.status, payload?.note || '')));
  registerChannel('opplan:evidence', (payload) => opplan.summary(opplan.addEvidence(dataDir, payload?.runId, payload || {})));
  registerChannel('opplan:revise', (payload) => opplan.summary(opplan.revise(dataDir, payload?.runId, payload || {})));

  // Registre de preuves et faits révocables.
  registerChannel('evidence:status', () => evidence.status(dataDir));
  registerChannel('evidence:list', (payload) => evidence.list(dataDir, payload || {}));
  registerChannel('evidence:add', (payload) => evidence.add(dataDir, payload || {}));
  registerChannel('evidence:revoke', (payload) => evidence.revoke(dataDir, payload?.id, payload?.reason || ''));

  // Vérificateur de conclusions : déterministe, second passage LLM sur demande explicite.
  registerChannel('verifier:run', (payload) => {
    const current = settings();
    return conclusionVerifier.verify(dataDir, current, requests, {
      ...(payload || {}),
      provider: modelPresets.providerForModel(store, current.agentModel),
    });
  });

  // Profils de modèles : eco, max, test et chaîne de repli.
  registerChannel('model-profiles:list', () => modelProfiles.list(settings()));

  // Graphe de compétences léger et audit du corpus.
  registerChannel('skills:graph', () => skillGraph.graph(dataDir));
  registerChannel('skills:catalog', () => skillGraph.catalog(dataDir));
  registerChannel('skills:related', (payload) => skillGraph.relatedFor(dataDir, payload?.name || payload?.id || ''));

  // Liens de connaissances dans le cerveau local.
  registerChannel('knowledge:graph', () => knowledgeLinks.graph(dataDir, settings()));
  registerChannel('knowledge:suggestions', () => knowledgeLinks.suggestions(dataDir, settings()));
}

module.exports = { registerDecepticon };
