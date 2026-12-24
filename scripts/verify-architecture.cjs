/**
 * Contrôle d'architecture : taille des fichiers source, frontière du pont Electron
 * et présence des modules extraits. Sort en erreur si une règle est violée.
 */
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');
const MAX_LINES = 1000;
const SOURCE_DIRS = ['electron', 'src'];
const EXTENSIONS = new Set(['.cjs', '.ts', '.tsx']);

function normalize(file) {
  return file.replace(/\\/g, '/');
}

function walk(dir) {
  const absolute = path.join(ROOT, dir);
  if (!fs.existsSync(absolute)) return [];
  const rows = [];
  for (const entry of fs.readdirSync(absolute, { withFileTypes: true })) {
    const relative = normalize(path.join(dir, entry.name));
    if (entry.isDirectory()) rows.push(...walk(relative));
    else if (EXTENSIONS.has(path.extname(entry.name))) rows.push(relative);
  }
  return rows;
}

function lineCount(file) {
  const text = fs.readFileSync(path.join(ROOT, file), 'utf8');
  if (!text) return 0;
  const lines = text.split(/\r?\n/);
  return text.endsWith('\n') ? lines.length - 1 : lines.length;
}

const problems = [];
const files = SOURCE_DIRS.flatMap(walk);
const sizes = files
  .map((file) => ({ file: file.replace(/\\/g, '/'), lines: lineCount(file) }))
  .sort((a, b) => b.lines - a.lines);

for (const row of sizes) {
  if (row.lines > MAX_LINES) {
    problems.push(`${row.file} : ${row.lines} lignes (maximum ${MAX_LINES}).`);
  }
}

const RENDERER_FORBIDDEN = [/from\s+['"]electron['"]/, /from\s+['"]node:/, /\brequire\s*\(/];
for (const file of files.filter((name) => name.startsWith('src/'))) {
  const text = fs.readFileSync(path.join(ROOT, file), 'utf8');
  for (const pattern of RENDERER_FORBIDDEN) {
    if (pattern.test(text)) problems.push(`${file} : accès direct interdit (${pattern}).`);
  }
  if (file !== 'src/lib/ipc.ts' && text.includes('window.nexus')) {
    problems.push(`${file} : window.nexus doit rester confiné à src/lib/ipc.ts.`);
  }
}

const bridgeUsers = [];
for (const file of files.filter((name) => name.startsWith('electron/'))) {
  const text = fs.readFileSync(path.join(ROOT, file), 'utf8');
  if (text.includes('contextBridge') || text.includes('ipcRenderer')) bridgeUsers.push(file);
}
if (bridgeUsers.join(',') !== 'electron/preload.cjs') {
  problems.push(`Pont Electron utilisé hors preload.cjs : ${bridgeUsers.join(', ') || 'aucun'}.`);
}

const requiredModules = [
  'electron/window-security.cjs',
  'electron/capture.cjs',
  'electron/test-provider.cjs',
  'electron/agent-state.cjs',
  'electron/core-helpers.cjs',
  'electron/memory-utils.cjs',
  'electron/store-codec.cjs',
  'electron/instincts.cjs',
  'electron/evals.cjs',
  'electron/extension-audit.cjs',
  'electron/extension-store.cjs',
  'electron/skill-review.cjs',
  'electron/checkpoints.cjs',
  'electron/autonomy-guard.cjs',
  'electron/cross-review.cjs',
  'electron/ecc-pack.cjs',
  'electron/context-tools.cjs',
  'electron/ipc-ecc.cjs',
  'electron/ipc-decepticon.cjs',
  'electron/untrusted.cjs',
  'electron/hitl-policy.cjs',
  'electron/scope-guard.cjs',
  'electron/pack-manifest.cjs',
  'electron/opplan.cjs',
  'electron/evidence.cjs',
  'electron/model-profiles.cjs',
  'electron/conclusion-verifier.cjs',
  'electron/skill-graph.cjs',
  'electron/knowledge-links.cjs',
  'electron/vaccine.cjs',
  'electron/enquete-pack.cjs',
  'electron/aas-pack.cjs',
  'electron/design-dna-pack.cjs',
  'electron/design-dna-scenario.cjs',
  'electron/design-passports.cjs',
  'electron/goals-roles.cjs',
  'electron/stickman-pack.cjs',
  'electron/stickman-scenario.cjs',
  'electron/ui-ux-pro-max-pack.cjs',
  'electron/public-apis-pack.cjs',
  'electron/infisical.cjs',
  'electron/ipc-infisical.cjs',
  'electron/tool-install.cjs',
  'electron/ipc-tools.cjs',
  'electron/ytdlp.cjs',
  'electron/ytdlp-install.cjs',
  'electron/ipc-ytdlp.cjs',
  'electron/ytdlp-pack.cjs',
  'electron/ytdlp-mcp-server.cjs',
  'electron/humanizer-pack.cjs',
  'electron/superpowers-pack.cjs',
  'src/lib/types-superpowers.ts',
  'src/lib/ipc-superpowers.ts',
  'packs/superpowers/README.md',
  'packs/superpowers/NOTICE.md',
  'packs/superpowers/LICENSE',
  'packs/superpowers/provenance.md',
  'packs/superpowers/manifest.json',
  'electron/paperclip-pack.cjs',
  'src/lib/types-paperclip.ts',
  'src/lib/ipc-paperclip.ts',
  'packs/paperclip/README.md',
  'packs/paperclip/NOTICE.md',
  'packs/paperclip/LICENSE',
  'packs/paperclip/provenance.md',
  'packs/paperclip/manifest.json',
  'electron/openseo-pack.cjs',
  'src/lib/types-openseo.ts',
  'src/lib/ipc-openseo.ts',
  'packs/open-seo/README.md',
  'packs/open-seo/NOTICE.md',
  'packs/open-seo/LICENSE',
  'packs/open-seo/provenance.md',
  'packs/open-seo/manifest.json',
  'electron/artex-pack.cjs',
  'src/lib/types-artex.ts',
  'src/lib/ipc-artex.ts',
  'packs/artex/README.md',
  'packs/artex/NOTICE.md',
  'packs/artex/LICENSE',
  'packs/artex/provenance.md',
  'packs/artex/manifest.json',
  'electron/umami-pack.cjs',
  'src/lib/types-umami.ts',
  'src/lib/ipc-umami.ts',
  'packs/umami/README.md',
  'packs/umami/NOTICE.md',
  'packs/umami/LICENSE',
  'packs/umami/provenance.md',
  'packs/umami/manifest.json',
  'electron/mailflare-pack.cjs',
  'src/lib/types-mailflare.ts',
  'src/lib/ipc-mailflare.ts',
  'packs/mailflare/README.md',
  'packs/mailflare/NOTICE.md',
  'packs/mailflare/LICENSE',
  'packs/mailflare/provenance.md',
  'packs/mailflare/manifest.json',
  'electron/autohedge-pack.cjs',
  'electron/pack-auto.cjs',
  'src/lib/types-autohedge.ts',
  'src/lib/ipc-autohedge.ts',
  'packs/autohedge/README.md',
  'packs/autohedge/NOTICE.md',
  'packs/autohedge/LICENSE',
  'packs/autohedge/provenance.md',
  'packs/autohedge/manifest.json',
  'electron/vibe-trading-pack.cjs',
  'src/lib/types-vibe-trading.ts',
  'src/lib/ipc-vibe-trading.ts',
  'packs/vibe-trading/README.md',
  'packs/vibe-trading/NOTICE.md',
  'packs/vibe-trading/LICENSE',
  'packs/vibe-trading/provenance.md',
  'packs/vibe-trading/manifest.json',
  'electron/unslop-anything-pack.cjs',
  'src/lib/types-unslop.ts',
  'src/lib/ipc-unslop.ts',
  'packs/unslop-anything/README.md',
  'packs/unslop-anything/NOTICE.md',
  'packs/unslop-anything/LICENSE',
  'packs/unslop-anything/provenance.md',
  'packs/unslop-anything/manifest.json',
  'packs/unslop-anything/skills/unslop-anything.md',
  'packs/unslop-anything/skills/unslop-tells.md',
  'packs/unslop-anything/skills/unslop-traitement.md',
  'packs/unslop-anything/skills/unslop-rapport.md',
  'packs/unslop-anything/skills/unslop-chart.md',
  'packs/unslop-anything/skills/unslop-web.md',
  'packs/unslop-anything/skills/unslop-ios.md',
  'packs/unslop-anything/skills/unslop-android.md',
  'packs/unslop-anything/skills/unslop-stacks.md',
  'packs/unslop-anything/skills/unslop-rtl.md',
  'packs/unslop-anything/skills/unslop-performance.md',
  'packs/unslop-anything/skills/unslop-profils.md',
  'packs/unslop-anything/skills/unslop-styles.md',
  'packs/unslop-anything/commands/unslop-review.md',
  'packs/unslop-anything/commands/unslop-treat.md',
  'packs/unslop-anything/commands/unslop-style.md',
  'packs/unslop-anything/commands/unslop-scan.md',
  'packs/unslop-anything/commands/unslop-chart.md',
  'packs/unslop-anything/commands/unslop-followup.md',
  'src/lib/types-humanizer.ts',
  'src/lib/ipc-humanizer.ts',
  'packs/humanizer/README.md',
  'packs/humanizer/NOTICE.md',
  'packs/humanizer/LICENSE',
  'packs/humanizer/provenance.md',
  'packs/humanizer/manifest.json',
  'packs/humanizer/skills/humanizer.md',
  'packs/humanizer/commands/humanizer.md',
  'src/components/ExternalToolsSetup.tsx',
  'src/components/agent/MediaDownloadPanel.tsx',
  'src/lib/types-tools.ts',
  'src/lib/types-ytdlp.ts',
  'src/lib/ipc-ytdlp.ts',
  'packs/yt-dlp/README.md',
  'packs/yt-dlp/NOTICE.md',
  'packs/yt-dlp/LICENSE',
  'packs/yt-dlp/provenance.md',
  'packs/yt-dlp/manifest.json',
  'packs/yt-dlp/skills/ytdlp-preparer-demande.md',
  'packs/yt-dlp/skills/ytdlp-verifier-droits.md',
  'packs/yt-dlp/skills/ytdlp-choisir-qualite.md',
  'packs/yt-dlp/skills/ytdlp-controler-fichiers.md',
  'packs/yt-dlp/commands/ytdlp-demande.md',
  'packs/yt-dlp/commands/ytdlp-controle.md',
  'electron/infisical-pack.cjs',
  'electron/affine-pack.cjs',
  'electron/affine-editor.cjs',
  'electron/infisical-mcp-launcher.cjs',
  'packs/affine/README.md',
  'packs/affine/NOTICE.md',
  'packs/affine/LICENSE',
  'packs/affine/provenance.md',
  'packs/affine/manifest.json',
  'packs/affine/reference/mcp-externe.md',
  'packs/affine/skills/affine-structuration-wiki.md',
  'packs/affine/skills/affine-plan-tableau-blanc.md',
  'packs/affine/skills/affine-copilote-documentaire.md',
  'packs/affine/skills/affine-journal-liens.md',
  'packs/affine/skills/affine-modeles-documents.md',
  'packs/affine/commands/affine-doc.md',
  'packs/affine/commands/affine-plan.md',
  'src/components/CommandPalette.tsx',
  'src/components/agent/AffineBlockEditorPoc.tsx',
  'src/components/agent/BlockSuiteEditorPoc.tsx',
  'src/components/agent/blocksuite-poc.css',
  'src/types/blocksuite-poc.d.ts',
  'scripts/blocksuite-poc-main.cjs',
  'scripts/verify-affine-ui.cjs',
  'scripts/verify-chat-model-ui.cjs',
  'scripts/verify-blocksuite-poc.cjs',
  'src/lib/affine-markdown.ts',
  'src/lib/types-affine.ts',
  'docs/AFFINE.md',
  'electron/skill-search.cjs',
  'packs/infisical/README.md',
  'packs/infisical/NOTICE.md',
  'packs/infisical/LICENSE',
  'packs/infisical/provenance.md',
  'packs/infisical/manifest.json',
  'packs/infisical/reference/cli-agent.md',
  'packs/infisical/reference/mcp-lecture-seule.md',
  'packs/infisical/skills/infisical-installation-cli.md',
  'packs/infisical/skills/infisical-agent.md',
  'packs/infisical/skills/infisical-api.md',
  'packs/infisical/skills/infisical-controle-acces.md',
  'packs/infisical/skills/infisical-auto-hebergement.md',
  'packs/infisical/commands/infisical-plan.md',
  'packs/infisical/commands/infisical-diagnostic.md',
  'src/components/InfisicalPanel.tsx',
  'src/components/InfisicalPoolSync.tsx',
  'src/lib/types-infisical.ts',
  'packs/public-apis/README.md',
  'packs/public-apis/NOTICE.md',
  'packs/public-apis/LICENSE',
  'packs/public-apis/provenance.md',
  'packs/public-apis/verification-2026-12-21.md',
  'packs/public-apis/manifest.json',
  'packs/public-apis/skills/api-publiques-dev-data.md',
  'packs/public-apis/skills/api-publiques-science-societe.md',
  'packs/public-apis/skills/api-publiques-quotidien.md',
  'packs/public-apis/skills/methode-api-publique.md',
  'packs/public-apis/skills/consommer-api-publique.md',
  'packs/public-apis/commands/api-publique.md',
  'packs/public-apis/commands/verifier-api.md',
  'packs/ui-ux-pro-max/LICENSE',
  'packs/ui-ux-pro-max/NOTICE.md',
  'packs/ui-ux-pro-max/manifest.json',
  'packs/ui-ux-pro-max/commands/design-plan.md',
  'packs/ui-ux-pro-max/commands/design-review.md',
  'packs/ui-ux-pro-max/skills/ui-ux-pro-max.md',
  'packs/ui-ux-pro-max/skills/brand.md',
  'packs/ui-ux-pro-max/skills/design-system.md',
  'packs/ui-ux-pro-max/skills/ui-styling.md',
  'packs/ui-ux-pro-max/skills/slides.md',
  'packs/ui-ux-pro-max/skills/banner-design.md',
  'packs/ui-ux-pro-max/skills/routage-design.md',
  'packs/ui-ux-pro-max/skills/donnees-styles.md',
  'packs/ui-ux-pro-max/skills/donnees-produits.md',
  'packs/ui-ux-pro-max/skills/donnees-palettes.md',
  'packs/ui-ux-pro-max/skills/donnees-typographie.md',
  'packs/ui-ux-pro-max/skills/donnees-ux.md',
  'packs/ui-ux-pro-max/skills/donnees-composants.md',
  'packs/ui-ux-pro-max/skills/donnees-stacks-web.md',
  'packs/ui-ux-pro-max/skills/donnees-stacks-app.md',
  'packs/ui-ux-pro-max/skills/provenance-donnees.md',
  'packs/enquete/LICENSE',
  'packs/enquete/NOTICE.md',
  'packs/enquete/manifest.json',
  'packs/aas/LICENSE',
  'packs/aas/LICENSE-APACHE-2.0',
  'packs/aas/LICENSE-MIT',
  'packs/aas/NOTICE.md',
  'packs/aas/manifest.json',
  'packs/aas/skills/redaction-competences.md',
  'packs/design-dna/LICENSE',
  'packs/design-dna/NOTICE.md',
  'packs/design-dna/manifest.json',
  'packs/design-dna/commands/design-dna.md',
  'packs/design-dna/skills/adaptation-sans-derive.md',
  'packs/design-dna/skills/cycle-vie-modele-design.md',
  'packs/design-dna/skills/modele-scene-design.md',
  'packs/design-dna/skills/scan-design-preuve.md',
  'packs/design-dna/skills/verification-fidelite-visuelle.md',
  'tools/design-dna-engine/design_engine.py',
  'tools/design-dna-engine/requirements.txt',
  'tools/design-dna-engine/README.md',
  'packs/stickman-video/LICENSE',
  'packs/stickman-video/NOTICE.md',
  'packs/stickman-video/manifest.json',
  'packs/stickman-video/commands/video-stickman.md',
  'packs/stickman-video/commands/verifier-video-stickman.md',
  'packs/stickman-video/commands/kit-video-stickman.md',
  'packs/stickman-video/skills/cadrage-video-stickman.md',
  'packs/stickman-video/skills/preview-validation-video.md',
  'packs/stickman-video/skills/audio-licences-video.md',
  'packs/stickman-video/skills/miniatures-publication-video.md',
  'tools/stickman-engine/stickman_engine.py',
  'tools/stickman-engine/mcp_server.py',
  'tools/stickman-engine/requirements.txt',
  'tools/stickman-engine/README.md',
  'src/components/agent/DesignPassportsPanel.tsx',
  'src/components/agent/GoalsRolesPanel.tsx',
  'src/lib/types-goals-roles.ts',
  'src/lib/ipc-goals-roles.ts',
  'src/components/agent/ContratsPanel.tsx',
  'electron/memory-recall.cjs',
  'electron/store-settings.cjs',
  'electron/store-export.cjs',
  'electron/sculta-utils.cjs',
  'electron/core-evolution.cjs',
  'electron/evolution-signals.cjs',
  'electron/library-pack.cjs',
  'electron/model-presets.cjs',
  'electron/mcp-policy.cjs',
  'electron/markitdown.cjs',
  'tools/markitdown-engine/markitdown_engine.py',
  'tools/markitdown-engine/requirements.txt',
  'tools/markitdown-engine/README.md',
  'electron/mcp-media.cjs',
  'electron/snow-shot.cjs',
  'electron/hex.cjs',
  'electron/hex-library.cjs',
  'electron/magnitude-validate.cjs',
  'src/components/BrainSettings.tsx',
  'src/components/MagnitudeFooter.tsx',
  'src/components/MagnitudeShared.tsx',
  'packs/ecc/LICENSE',
  'packs/ecc/NOTICE.md',
  'packs/bibliotheque/LICENSE',
  'packs/bibliotheque/NOTICE.md',
  'packs/bibliotheque/manifest.json',
  'packs/snow-shot/NOTICE.md',
  'packs/snow-shot/skills/capture-ecran.md',
  'packs/snow-shot/commands/capture-ecran.md',
  'packs/hex/README.md',
  'packs/hex/NOTICE.md',
  'packs/hex/skills/reunion-hex.md',
  'packs/hex/commands/reunion-hex.md',
  'packs/hex/commands/chercher-hex.md',
  'src/components/HexDictationButton.tsx',
  'src/components/agent/HexPanel.tsx',
  'src/components/agent/InstinctsPanel.tsx',
  'src/components/agent/EvaluationsPanel.tsx',
  'src/components/agent/ReviewPanel.tsx',
  'src/components/magnitude-utils.ts',
  'electron/telegram-brain.cjs',
  'electron/ipc-telegram.cjs',
  'electron/telegram-auto.cjs',
  'src/components/TelegramBrainSettings.tsx',
  'src/lib/types-telegram.ts',
  'src/lib/ipc-telegram.ts',
  'docs/ARCHITECTURE.md',
];
for (const file of requiredModules) {
  if (!fs.existsSync(path.join(ROOT, file))) problems.push(`Module ou document manquant : ${file}.`);
}

process.stdout.write(`Architecture : ${sizes.length} fichiers source, maximum ${sizes[0]?.lines ?? 0} lignes (limite ${MAX_LINES}).\n`);
process.stdout.write(
  sizes
    .slice(0, 8)
    .map((row) => `  ${String(row.lines).padStart(4)}  ${row.file}`)
    .join('\n') + '\n',
);
if (problems.length > 0) {
  process.stderr.write(`Échec du contrôle d'architecture :\n- ${problems.join('\n- ')}\n`);
  process.exit(1);
}
process.stdout.write("Contrôle d'architecture réussi.\n");
