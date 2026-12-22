/**
 * Politique MCP : liste blanche par défaut pour Snow Shot, Hex, MarkItDown et Playwright,
 * blocage absolu des outils dangereux et contrôle des chemins dans le dossier autorisé.
 */
const fs = require('node:fs');
const path = require('node:path');
const { fileURLToPath, pathToFileURL } = require('node:url');
const { ValidationError } = require('./errors.cjs');
const { requiredRoot, resolveInside } = require('./paths.cjs');
const ytdlp = require('./ytdlp.cjs');

const SNOW_SHOT_BLOCKED = [
  /^snow_shot_app_action$/,
  /^snow_shot_settings_/,
  /^snow_shot_models_/,
  /^snow_shot_credentials_/,
  /^snow_shot_updates_/,
  /^snow_shot_configuration_(?:import|export)$/,
  /^snow_shot_storage_cleanup$/,
  /^snow_shot_permissions_/,
  /^snow_shot_history_/,
  /^snow_shot_translation_/,
  /^snow_shot_screenshot_translate$/,
  /^snow_shot_screenshot_auto_filter$/,
  /^snow_shot_document_auto_filter$/,
];

// Liste blanche appliquée par défaut au serveur Snow Shot (hors enregistrement).
const SNOW_SHOT_DEFAULT_SAFE = [
  /^snow_shot_mcp_status$/,
  /^snow_shot_app_(?:status|displays)$/,
  /^snow_shot_screenshot_(?:state|begin|set_selection|set_tool|set_tool_style|set_selection_style|apply_annotations|edit_elements|undo|redo|render|save|copy|pin|finish|cancel|direct_capture|recapture|scrolling|scroll_once|recognize|operation|edit_recognition|export_recognition|draw_template)$/,
  /^snow_shot_document_(?:open|list|state|clone|apply_annotations|set_selection|set_selection_style|set_tool|set_tool_style|undo|redo|render|save|copy|pin|close|recognize|present|draw_template|edit_elements|sample_color|recapture|recognition_state|edit_recognition|export_recognition|original_content)$/,
  /^snow_shot_job_(?:get|list|cancel)$/,
  /^snow_shot_artifact_(?:list|read|release)$/,
  /^snow_shot_pinned_(?:list|get|create|replace|update|action|export|edit)$/,
  /^snow_shot_group_(?:list|update)$/,
];

// Liste blanche stricte et lecture seule du serveur MCP Hex.
const HEX_ALLOWED_TOOLS = Object.freeze([
  'list_meetings',
  'search_transcripts',
  'get_transcript',
  'get_meeting_notes',
  'get_chapters',
]);

// Liste blanche stricte du serveur MCP MarkItDown.
const MARKITDOWN_ALLOWED_TOOLS = Object.freeze(['convert_to_markdown']);

// Liste blanche stricte et lecture seule du serveur MCP Infisical.
const INFISICAL_ALLOWED_TOOLS = Object.freeze(['list-projects', 'list-folders', 'list-secrets']);
const INFISICAL_LAUNCHER = 'electron/infisical-mcp-launcher.cjs';

// Liste blanche stricte du serveur MCP local yt-dlp.
const YTDLP_MCP_ALLOWED_TOOLS = Object.freeze(['inspect_media', 'list_playlist', 'download_media']);
const YTDLP_MCP_SERVER = 'electron/ytdlp-mcp-server.cjs';

const PLAYWRIGHT_LAUNCHER = 'electron/playwright-mcp-launcher.cjs';
const PLAYWRIGHT_DEFAULT_ORIGINS = 'http://127.0.0.1:*;http://localhost:*';
const CAPTURE_FOLDER = 'Captures';

const PLAYWRIGHT_OBSERVE_TOOLS = Object.freeze([
  'browser_navigate',
  'browser_navigate_back',
  'browser_snapshot',
  'browser_find',
  'browser_wait_for',
  'browser_take_screenshot',
  'browser_console_messages',
  'browser_network_requests',
  'browser_network_request',
  'browser_tabs',
  'browser_resize',
  'browser_close',
]);
const PLAYWRIGHT_INTERACT_TOOLS = Object.freeze([
  'browser_click',
  'browser_hover',
  'browser_drag',
  'browser_drop',
  'browser_select_option',
  'browser_type',
  'browser_press_key',
  'browser_fill_form',
  'browser_handle_dialog',
  'browser_file_upload',
]);
const PLAYWRIGHT_TESTING_TOOLS = Object.freeze([
  'browser_verify_element_visible',
  'browser_verify_text_visible',
  'browser_verify_list_visible',
  'browser_verify_value',
  'browser_generate_locator',
]);
const PLAYWRIGHT_NETWORK_TOOLS = Object.freeze([
  'browser_route',
  'browser_route_list',
  'browser_unroute',
  'browser_network_state_set',
]);
const PLAYWRIGHT_STORAGE_TOOLS = Object.freeze([
  'browser_cookie_clear',
  'browser_cookie_delete',
  'browser_cookie_get',
  'browser_cookie_list',
  'browser_cookie_set',
  'browser_localstorage_clear',
  'browser_localstorage_delete',
  'browser_localstorage_get',
  'browser_localstorage_list',
  'browser_localstorage_set',
  'browser_sessionstorage_clear',
  'browser_sessionstorage_delete',
  'browser_sessionstorage_get',
  'browser_sessionstorage_list',
  'browser_sessionstorage_set',
  'browser_storage_state',
  'browser_set_storage_state',
]);
const PLAYWRIGHT_DEVTOOLS_TOOLS = Object.freeze([
  'browser_annotate',
  'browser_hide_highlight',
  'browser_highlight',
  'browser_resume',
  'browser_start_recording',
  'browser_start_tracing',
  'browser_start_video',
  'browser_stop_recording',
  'browser_stop_tracing',
  'browser_stop_video',
  'browser_video_chapter',
  'browser_video_hide_actions',
  'browser_video_show_actions',
]);
const PLAYWRIGHT_VISION_TOOLS = Object.freeze([
  'browser_mouse_click_xy',
  'browser_mouse_down',
  'browser_mouse_drag_xy',
  'browser_mouse_move_xy',
  'browser_mouse_up',
  'browser_mouse_wheel',
]);
const PLAYWRIGHT_ALLOWED_CAPS = new Set(['config', 'testing', 'network', 'storage', 'pdf', 'devtools']);
const PLAYWRIGHT_CAPTURE_TOOLS = new Set(['browser_take_screenshot', 'browser_pdf_save']);
const PLAYWRIGHT_FORBIDDEN_FLAGS = new Map([
  ['--allow-unrestricted-file-access', 'accès illimité aux fichiers refusé'],
  ['--config', 'fichier de configuration arbitraire refusé'],
  ['--extension', 'connexion à un navigateur existant refusée'],
  ['--cdp-endpoint', 'endpoint CDP refusé'],
  ['--cdp-header', 'en-têtes CDP refusés'],
  ['--endpoint', 'endpoint distant refusé'],
  ['--executable-path', 'exécutable de navigateur arbitraire refusé'],
  ['--init-page', 'script d’initialisation refusé'],
  ['--init-script', 'script d’initialisation refusé'],
  ['--secrets', 'fichier de secrets refusé'],
  ['--port', 'serveur réseau enfichable refusé (stdio uniquement)'],
  ['--host', 'serveur réseau enfichable refusé (stdio uniquement)'],
  ['--bind', 'partage du navigateur refusé'],
  ['--allowed-hosts', 'hôtes réseau refusés (stdio uniquement)'],
  ['--grant-permissions', 'permissions navigateur sensibles refusées'],
  ['--proxy-server', 'proxy arbitraire refusé'],
  ['--proxy-bypass', 'proxy arbitraire refusé'],
  ['--remote-header', 'en-têtes distants refusés'],
  ['--vision', 'outils de vision refusés par défaut'],
  ['--save-session', 'sauvegarde de session refusée'],
  ['--shared-browser-context', 'contexte navigateur partagé refusé'],
  ['--profile-dir-name', 'profil de navigateur existant refusé'],
  ['--close-tabs-on-disconnect', 'connexion à un navigateur existant refusée'],
  ['--codegen', 'génération de code refusée'],
  ['--test-id-attribute', 'option de test avancée refusée'],
  ['--snapshot-mode', 'option de snapshot avancée refusée'],
  ['--snapshot-boxes', 'option de snapshot avancée refusée'],
  ['--user-agent', 'changement d’agent utilisateur refusé'],
  ['--no-sandbox', 'désactivation du bac à sable refusée'],
]);
const PLAYWRIGHT_BOOLEAN_FLAGS = new Set([
  '--isolated',
  '--headless',
  '--no-webmcp',
  '--mobile',
  '--block-service-workers',
]);
const PLAYWRIGHT_VALUE_FLAGS = new Set([
  '--allowed-origins',
  '--blocked-origins',
  '--caps',
  '--output-dir',
  '--output-max-size',
  '--storage-state',
  '--user-data-dir',
  '--browser',
  '--viewport-size',
  '--device',
  '--image-responses',
  '--console-level',
  '--file-paths',
  '--timeout-action',
  '--timeout-navigation',
  '--timeout-settle',
  '--idle-timeout',
]);

const PATH_KEYS = new Set([
  'path',
  'file_path',
  'filepath',
  'output_path',
  'outputpath',
  'save_path',
  'savepath',
  'destination',
  'target_path',
  'targetpath',
  'output_file',
  'filename',
  'file',
  'files',
  'paths',
  'bodyfile',
  'directory',
  'folder',
]);

function isSnowShotServer(server) {
  if (!server || typeof server !== 'object') return false;
  const name = String(server.name || '').trim().toLowerCase();
  if (name === 'snow-shot' || name === 'snow_shot' || name === 'snowshot') return true;
  const command = String(server.command || '').trim().replace(/^["']|["']$/g, '');
  const base = path.win32.basename(command.replace(/\//g, '\\')).toLowerCase();
  return /^snow[-_]?shot[-_]?mcp(?:\.exe)?$/.test(base);
}

function isHexServer(server) {
  if (!server || typeof server !== 'object') return false;
  const name = String(server.name || '').trim().toLowerCase();
  if (name === 'hex') return true;
  const command = String(server.command || '').trim().replace(/^["']|["']$/g, '');
  const base = path.win32.basename(command.replace(/\//g, '\\')).toLowerCase();
  const args = Array.isArray(server.args) ? server.args.map((item) => String(item).trim()) : [];
  return /^hex(?:\.(?:exe|com))?$/.test(base) && args[0] === 'mcp';
}

function isHexToolAllowed(toolName) {
  return HEX_ALLOWED_TOOLS.includes(String(toolName || '').trim());
}

function isMarkItDownServer(server) {
  if (!server || typeof server !== 'object') return false;
  const name = String(server.name || '').trim().toLowerCase();
  if (name === 'markitdown' || name === 'markitdown-mcp' || name === 'markitdown_mcp') return true;
  const command = String(server.command || '').trim().replace(/^["']|["']$/g, '');
  const base = path.win32.basename(command.replace(/\//g, '\\')).toLowerCase();
  if (/^markitdown[-_]?mcp(?:\.exe)?$/.test(base)) return true;
  const args = Array.isArray(server.args) ? server.args.map((item) => String(item).trim()) : [];
  return args.some(
    (item) => /(?:^|[\\/])markitdown[-_]?mcp(?:\.exe)?$/i.test(item) || /^markitdown_mcp$/i.test(item),
  );
}

function isMarkItDownToolAllowed(toolName) {
  return MARKITDOWN_ALLOWED_TOOLS.includes(String(toolName || '').trim());
}

function isInfisicalServer(server) {
  if (!server || typeof server !== 'object') return false;
  const name = String(server.name || '').trim().toLowerCase();
  if (/^infisical(?:[-_]?mcp)?$/.test(name)) return true;
  const command = String(server.command || '').trim().replace(/^["']|["']$/g, '');
  const normalized = command.split(String.fromCharCode(92)).join('/').toLowerCase();
  const base = path.win32.basename(command.split(String.fromCharCode(92)).join('/')).toLowerCase();
  if (/^infisical[-_]?mcp(?:\.exe)?$/.test(base) || /^infisical-mcp-launcher\.c?js$/.test(base)) return true;
  if (normalized.includes('@infisical/mcp') || normalized.endsWith(INFISICAL_LAUNCHER)) return true;
  const args = Array.isArray(server.args) ? server.args.map((item) => String(item).trim()) : [];
  return args.some((raw) => {
    const item = raw.replace(/^["']|["']$/g, '');
    const argNormalized = item.split(String.fromCharCode(92)).join('/').toLowerCase();
    const argBase = path.win32.basename(item.split(String.fromCharCode(92)).join('/')).toLowerCase();
    return argNormalized.includes('@infisical/mcp')
      || argNormalized.endsWith(INFISICAL_LAUNCHER)
      || /^infisical-mcp-launcher\.c?js$/.test(argBase)
      || /^infisical[-_]?mcp(?:\.exe)?$/.test(argBase);
  });
}

function isInfisicalToolAllowed(toolName) {
  return INFISICAL_ALLOWED_TOOLS.includes(String(toolName || '').trim());
}

function isYtDlpServer(server) {
  if (!server || typeof server !== 'object') return false;
  const name = String(server.name || '').trim().toLowerCase();
  if (/^(?:yt-?dlp|ytdlp)(?:[-_]?mcp)?$/.test(name)) return true;
  const command = String(server.command || '').trim().replace(/^["']|["']$/g, '');
  const normalized = command.split(String.fromCharCode(92)).join('/').toLowerCase();
  const base = path.win32.basename(normalized).toLowerCase();
  if (base === 'ytdlp-mcp-server.cjs' || normalized.endsWith(YTDLP_MCP_SERVER)) return true;
  const args = Array.isArray(server.args) ? server.args.map((item) => String(item)) : [];
  return args.some((raw) => {
    const item = raw.trim().replace(/^["']|["']$/g, '').split(String.fromCharCode(92)).join('/').toLowerCase();
    return item.endsWith(YTDLP_MCP_SERVER) || path.win32.basename(item).toLowerCase() === 'ytdlp-mcp-server.cjs';
  });
}

function isYtDlpToolAllowed(toolName) {
  return YTDLP_MCP_ALLOWED_TOOLS.includes(String(toolName || '').trim());
}

function prepareYtDlpServer(server, settings = {}) {
  if (!isYtDlpServer(server)) return server;
  const root = requiredRoot(settings);
  return {
    ...server,
    command: path.join(__dirname, 'ytdlp-mcp-server.cjs'),
    args: ['--root', root],
  };
}

function prepareYtDlpArgs(toolName, rawArgs) {
  const value = rawArgs && typeof rawArgs === 'object' && !Array.isArray(rawArgs) ? rawArgs : {};
  const keys = Object.keys(value);
  const name = String(toolName || '').trim();
  if (!YTDLP_MCP_ALLOWED_TOOLS.includes(name)) {
    throw new ValidationError('Outil MCP yt-dlp refusé par la liste blanche.');
  }
  if (name === 'inspect_media' || name === 'list_playlist') {
    if (keys.some((key) => key !== 'url')) {
      throw new ValidationError('Argument MCP yt-dlp non autorisé : seule l’URL est acceptée.');
    }
    return { url: ytdlp.validateMediaUrl(value.url) };
  }
  const allowed = new Set(['url', 'kind', 'quality', 'audioFormat', 'items', 'confirm']);
  if (keys.some((key) => !allowed.has(key))) {
    throw new ValidationError('Argument MCP yt-dlp non autorisé.');
  }
  if (value.confirm !== true) {
    throw new ValidationError('Confirmation humaine requise : download_media exige confirm: true.');
  }
  if (value.kind !== 'video' && value.kind !== 'audio') {
    throw new ValidationError('Type de média refusé : choisissez video ou audio.');
  }
  return {
    url: ytdlp.validateMediaUrl(value.url),
    kind: value.kind,
    quality: ytdlp.normalizeQuality(value.quality).id,
    audioFormat: ytdlp.normalizeAudioFormat(value.audioFormat),
    ...(value.items === undefined ? {} : { items: ytdlp.normalizePlaylistItems(value.items) }),
    confirm: true,
  };
}

function isSnowShotBlocked(toolName) {
  const name = String(toolName || '');
  return SNOW_SHOT_BLOCKED.some((pattern) => pattern.test(name));
}

function playwrightArgs(server) {
  return Array.isArray(server?.args) ? server.args.map((item) => String(item)) : [];
}

function isPlaywrightServer(server) {
  if (!server || typeof server !== 'object') return false;
  const name = String(server.name || '').trim().toLowerCase();
  if (/^(?:playwright|playwright[-_]?mcp)$/.test(name)) return true;
  const command = String(server.command || '').trim().replace(/^["']|["']$/g, '');
  const normalized = command.replace(/\\/g, '/').toLowerCase();
  const base = path.win32.basename(command.replace(/\//g, '\\')).toLowerCase();
  if (/^playwright[-_]?mcp(?:\.exe)?$/.test(base) || /^playwright-mcp-launcher\.c?js$/.test(base)) return true;
  if (normalized.includes('node_modules/@playwright/mcp/cli.js') || normalized.endsWith(PLAYWRIGHT_LAUNCHER)) return true;
  return playwrightArgs(server).some((raw) => {
    const item = raw.trim().replace(/^["']|["']$/g, '');
    const normalizedArg = item.replace(/\\/g, '/').toLowerCase();
    const argBase = path.win32.basename(item.replace(/\//g, '\\')).toLowerCase();
    return normalizedArg.includes('node_modules/@playwright/mcp/cli.js')
      || normalizedArg.endsWith(PLAYWRIGHT_LAUNCHER)
      || /^playwright-mcp-launcher\.c?js$/.test(argBase)
      || /^playwright[-_]?mcp(?:\.exe)?$/.test(argBase);
  });
}

function playwrightFlagValues(server, flag) {
  const args = playwrightArgs(server);
  const values = [];
  for (let index = 0; index < args.length; index += 1) {
    const arg = args[index];
    if (arg === flag) {
      const next = args[index + 1];
      if (next !== undefined && !next.startsWith('-')) {
        values.push(next);
        index += 1;
      }
    } else if (arg.startsWith(`${flag}=`)) {
      values.push(arg.slice(flag.length + 1));
    }
  }
  return values;
}

function playwrightCaps(server) {
  const caps = new Set();
  for (const value of playwrightFlagValues(server, '--caps')) {
    for (const item of value.split(',')) {
      const cap = item.trim().toLowerCase();
      if (cap) caps.add(cap);
    }
  }
  return caps;
}

function playwrightAllowedOrigins(server) {
  const values = playwrightFlagValues(server, '--allowed-origins')
    .flatMap((value) => value.split(';'))
    .map((item) => item.trim())
    .filter(Boolean);
  return values.length ? values : PLAYWRIGHT_DEFAULT_ORIGINS.split(';');
}

function playwrightBlockedReason(server, toolName) {
  if (!isPlaywrightServer(server)) return '';
  const name = String(toolName || '').trim();
  if (!name) return 'Nom d’outil Playwright vide.';
  if (name === 'browser_run_code_unsafe') {
    return `Outil Playwright bloqué : ${name} exécute du code arbitraire dans le serveur.`;
  }
  if (name === 'browser_evaluate') {
    return 'Outil Playwright bloqué par défaut : browser_evaluate exécute du JavaScript dans la page.';
  }
  if (PLAYWRIGHT_VISION_TOOLS.includes(name) || /^browser_mouse_/.test(name)) {
    return `Outil de vision Playwright bloqué : ${name.slice(0, 80)} (coordonnées non autorisées par défaut).`;
  }
  if (/^browser_webmcp_|^webmcp_/i.test(name)) {
    return `Outil WebMCP filtré : ${name.slice(0, 80)} (désactivé par --no-webmcp et hors liste blanche).`;
  }
  const caps = playwrightCaps(server);
  if (PLAYWRIGHT_STORAGE_TOOLS.includes(name)) {
    if (!caps.has('storage')) {
      return 'Outils de stockage Playwright désactivés : activez --caps=storage uniquement en session isolée avec un compte de test.';
    }
    if (!playwrightArgs(server).includes('--isolated')) {
      return 'Outils de stockage Playwright refusés hors session isolée (--isolated requis).';
    }
  }
  if (PLAYWRIGHT_NETWORK_TOOLS.includes(name) && !caps.has('network')) {
    return 'Outils réseau Playwright désactivés : activez --caps=network dans le profil de recette.';
  }
  if (PLAYWRIGHT_DEVTOOLS_TOOLS.includes(name) && !caps.has('devtools')) {
    return 'Outils de développement Playwright désactivés : activez --caps=devtools dans un profil dédié.';
  }
  return '';
}

function isPlaywrightToolCapabilityAllowed(server, toolName) {
  const name = String(toolName || '').trim();
  if (!name) return false;
  if (name === 'browser_run_code_unsafe' || name === 'browser_evaluate') return false;
  if (PLAYWRIGHT_VISION_TOOLS.includes(name) || /^browser_mouse_/.test(name)) return false;
  if (/^browser_webmcp_|^webmcp_/i.test(name)) return false;
  const caps = playwrightCaps(server);
  const isolated = playwrightArgs(server).includes('--isolated');
  if (PLAYWRIGHT_NETWORK_TOOLS.includes(name)) return caps.has('network');
  if (PLAYWRIGHT_STORAGE_TOOLS.includes(name)) return caps.has('storage') && isolated;
  if (PLAYWRIGHT_DEVTOOLS_TOOLS.includes(name)) return caps.has('devtools');
  return PLAYWRIGHT_OBSERVE_TOOLS.includes(name)
    || PLAYWRIGHT_INTERACT_TOOLS.includes(name)
    || PLAYWRIGHT_TESTING_TOOLS.includes(name)
    || name === 'browser_get_config'
    || name === 'browser_pdf_save';
}

function matchesPatterns(patterns, name) {
  return (Array.isArray(patterns) ? patterns : []).some((raw) => {
    const pattern = String(raw || '');
    if (!pattern) return false;
    if (pattern === '*') return true;
    if (pattern.endsWith('*')) return name.startsWith(pattern.slice(0, -1));
    return pattern === name;
  });
}

const FREEFALL_SAFE_TOOLS = ['freefall_observe', 'freefall_task_status', 'freefall_tasks', 'freefall_decide', 'freefall_stop'];
const FREEFALL_ACTION_TOOLS = ['freefall_run_task', 'freefall_act', 'freefall_point', 'freefall_set_mode'];
const FREEFALL_MCP_TOOLS = [...FREEFALL_SAFE_TOOLS, ...FREEFALL_ACTION_TOOLS];

function freefallCommandBase(server) {
  const command = String(server?.command || '').trim().replace(/^["']|["']$/g, '');
  return path.win32.basename(command.replace(/\//g, '\\')).toLowerCase();
}

function isFreefallServer(server) {
  if (!server || typeof server !== 'object') return false;
  const name = String(server.name || '').trim().toLowerCase();
  if (name === 'freefall') return true;
  return /^freefall(?:\.(?:exe|com))?$/.test(freefallCommandBase(server));
}

function isFreefallToolAllowed(server, toolName) {
  const name = String(toolName || '').trim();
  if (FREEFALL_SAFE_TOOLS.includes(name)) return true;
  if (FREEFALL_ACTION_TOOLS.includes(name)) return server?.allowActions === true;
  return false;
}

function prepareFreefallServer(server) {
  const base = freefallCommandBase(server);
  if (!/^freefall(?:\.(?:exe|com))?$/.test(base)) {
    throw new ValidationError('Serveur MCP Freefall refusé : commande freefall(.exe) attendue.');
  }
  const args = Array.isArray(server.args) ? server.args.map((item) => String(item).trim()) : [];
  if (args.length !== 1 || args[0] !== 'mcp') {
    throw new ValidationError('Serveur MCP Freefall refusé : arguments attendus exactement ["mcp"].');
  }
  if (Array.isArray(server.allowedTools)) {
    for (const pattern of server.allowedTools) {
      const text = String(pattern || '').trim();
      if (!FREEFALL_MCP_TOOLS.includes(text) && text !== 'freefall_*' && text !== '*') {
        throw new ValidationError(`Serveur MCP Freefall : outil hors liste blanche (${text.slice(0, 60)}).`);
      }
    }
  }
  return { ...server, command: String(server.command || '').trim(), args: ['mcp'] };
}

function isToolAllowed(server, toolName) {
  const name = String(toolName || '').trim();
  if (!name) return false;
  if (isFreefallServer(server)) return isFreefallToolAllowed(server, name);
  const snow = isSnowShotServer(server);
  if (snow && isSnowShotBlocked(name)) return false;
  if (isHexServer(server)) return isHexToolAllowed(name);
  if (isMarkItDownServer(server)) return isMarkItDownToolAllowed(name);
  // Liste blanche Infisical prioritaire sur allowedTools : lecture seule et masquée uniquement.
  if (isInfisicalServer(server)) return isInfisicalToolAllowed(name);
  if (isYtDlpServer(server)) return isYtDlpToolAllowed(name);
  if (isPlaywrightServer(server)) {
    if (playwrightBlockedReason(server, name)) return false;
    if (!isPlaywrightToolCapabilityAllowed(server, name)) return false;
    if (Array.isArray(server?.allowedTools)) return matchesPatterns(server.allowedTools, name);
    return true;
  }
  if (Array.isArray(server?.allowedTools)) return matchesPatterns(server.allowedTools, name);
  if (snow) return SNOW_SHOT_DEFAULT_SAFE.some((pattern) => pattern.test(name));
  return true;
}

function markItDownFileUri(root, rawUri) {
  if (typeof rawUri !== 'string') {
    throw new ValidationError('L’outil convert_to_markdown attend un argument uri texte.');
  }
  const raw = rawUri.trim();
  if (!raw || /[\r\n\0]/.test(raw)) {
    throw new ValidationError('L’outil convert_to_markdown attend un argument uri valide.');
  }
  let target = raw;
  if (/^file:/i.test(raw)) {
    let parsed;
    try {
      parsed = new URL(raw);
    } catch {
      throw new ValidationError('URI de fichier MarkItDown invalide.');
    }
    const host = parsed.hostname.toLowerCase();
    if ((host && host !== 'localhost') || parsed.username || parsed.password || parsed.search || parsed.hash) {
      throw new ValidationError('MarkItDown accepte seulement un fichier local du dossier autorisé.');
    }
    try {
      target = fileURLToPath(parsed);
    } catch {
      throw new ValidationError('URI de fichier MarkItDown invalide.');
    }
  } else if (/^[A-Za-z][A-Za-z0-9+.-]*:/.test(raw) && !/^[A-Za-z]:[\\/]/.test(raw)) {
    throw new ValidationError('MarkItDown accepte seulement un fichier local du dossier autorisé.');
  }
  const resolved = resolveInside(root, target, { mustExist: true });
  let stat;
  try {
    stat = fs.statSync(resolved);
  } catch {
    throw new ValidationError('Fichier MarkItDown introuvable.');
  }
  if (!stat.isFile()) {
    throw new ValidationError('MarkItDown attend un fichier, pas un dossier.');
  }
  return pathToFileURL(resolved).href;
}

function prepareMarkItDownArgs(args, settings = {}) {
  const root = requiredRoot(settings);
  return { uri: markItDownFileUri(root, args.uri) };
}

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function originMatches(pattern, parsedUrl) {
  const raw = String(pattern || '').trim().toLowerCase();
  if (!raw) return false;
  const regex = new RegExp(`^${escapeRegex(raw).replace(/\\\*/g, '.*')}$`);
  return regex.test(parsedUrl.origin.toLowerCase()) || regex.test(parsedUrl.host.toLowerCase());
}

function validOriginPattern(origin) {
  const raw = String(origin || '').trim();
  if (!raw || raw.length > 200 || /\s/.test(raw) || raw === '*') return false;
  if (!/^https?:\/\/[^\s;/]+$/i.test(raw)) return false;
  return true;
}

function validateOriginList(value, label) {
  const list = String(value || '').split(';').map((item) => item.trim()).filter(Boolean);
  if (!list.length || list.length > 20) {
    throw new ValidationError(`Option Playwright ${label} invalide : 1 à 20 origines attendues.`);
  }
  for (const origin of list) {
    if (!validOriginPattern(origin)) {
      throw new ValidationError(`Origine Playwright refusée dans ${label} : ${origin.slice(0, 120)}.`);
    }
  }
  return list.join(';');
}

function resolvePlaywrightPath(root, rawValue, toolName) {
  const text = String(rawValue || '').trim();
  if (!text || /[\r\n\0]/.test(text)) {
    throw new ValidationError('Chemin Playwright invalide.');
  }
  if (PLAYWRIGHT_CAPTURE_TOOLS.has(toolName)) {
    const absolute = path.isAbsolute(text) || /^[A-Za-z]:[\\/]/.test(text);
    const hasSeparator = text.includes('/') || text.includes('\\');
    if (!absolute && !hasSeparator) {
      return resolveInside(root, `${CAPTURE_FOLDER}/${text}`, { mustExist: false });
    }
    const resolved = resolveInside(root, text, { mustExist: false });
    const captureRoot = resolveInside(root, CAPTURE_FOLDER, { mustExist: false });
    if (resolved !== captureRoot && !resolved.startsWith(captureRoot + path.sep)) {
      throw new ValidationError('Capture Playwright refusée : le fichier doit rester dans Captures/.');
    }
    return resolved;
  }
  if (toolName === 'browser_file_upload') {
    const resolved = resolveInside(root, text, { mustExist: true });
    let stat;
    try {
      stat = fs.statSync(resolved);
    } catch {
      throw new ValidationError('Fichier à envoyer introuvable dans le dossier autorisé.');
    }
    if (!stat.isFile()) {
      throw new ValidationError('browser_file_upload attend un fichier du dossier autorisé.');
    }
    return resolved;
  }
  if (toolName === 'browser_set_storage_state') {
    return resolveInside(root, text, { mustExist: true });
  }
  return resolveInside(root, text, { mustExist: false });
}

function preparePlaywrightArgs(server, args, settings = {}, toolName = '') {
  const value = args && typeof args === 'object' && !Array.isArray(args) ? args : {};
  const tool = String(toolName || '').trim();
  if (tool === 'browser_navigate') {
    const rawUrl = typeof value.url === 'string' ? value.url.trim() : '';
    if (!rawUrl) throw new ValidationError('browser_navigate attend une URL http(s) valide.');
    let parsed;
    try {
      parsed = new URL(rawUrl);
    } catch {
      throw new ValidationError('URL Playwright invalide.');
    }
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      throw new ValidationError('Navigation Playwright refusée : seules les URL http:// et https:// sont autorisées.');
    }
    if (parsed.username || parsed.password) {
      throw new ValidationError('Navigation Playwright refusée : identifiants dans l’URL interdits.');
    }
    const origins = playwrightAllowedOrigins(server);
    if (!origins.some((pattern) => originMatches(pattern, parsed))) {
      throw new ValidationError(`Navigation Playwright refusée : origine non autorisée (${parsed.origin}).`);
    }
    return { ...value, url: parsed.href };
  }
  let root = '';
  const rootOnce = () => {
    if (!root) root = requiredRoot(settings);
    return root;
  };
  const walk = (node) => {
    if (Array.isArray(node)) return node.map((item) => walk(item));
    if (!node || typeof node !== 'object') return node;
    const out = {};
    for (const [key, item] of Object.entries(node)) {
      const lower = key.toLowerCase();
      if (typeof item === 'string' && PATH_KEYS.has(lower)) {
        out[key] = resolvePlaywrightPath(rootOnce(), item, tool);
        continue;
      }
      if (Array.isArray(item) && (lower === 'paths' || lower === 'files')) {
        if (item.every((row) => typeof row === 'string')) {
          out[key] = item.map((row) => resolvePlaywrightPath(rootOnce(), row, tool));
          continue;
        }
      }
      out[key] = walk(item);
    }
    return out;
  };
  return walk(value);
}

function preparePlaywrightServer(server, settings = {}) {
  if (!isPlaywrightServer(server)) return server;
  const root = requiredRoot(settings);
  const captureDir = path.join(root, CAPTURE_FOLDER);
  const inputArgs = playwrightArgs(server);
  const output = [];
  let hasNoWebmcp = false;
  let hasOutputDir = false;
  let hasAllowedOrigins = false;
  let hasStorageCap = false;
  let hasIsolated = false;

  for (let index = 0; index < inputArgs.length; index += 1) {
    const arg = inputArgs[index];
    if (typeof arg !== 'string' || /[\r\n\0]/.test(arg)) {
      throw new ValidationError('Argument du serveur Playwright invalide.');
    }
    if (!arg.startsWith('-')) {
      throw new ValidationError(`Argument positionnel Playwright refusé : ${arg.slice(0, 80)}.`);
    }
    const equals = arg.indexOf('=');
    const flag = equals >= 0 ? arg.slice(0, equals) : arg;
    const inlineValue = equals >= 0 ? arg.slice(equals + 1) : undefined;
    if (PLAYWRIGHT_FORBIDDEN_FLAGS.has(flag)) {
      throw new ValidationError(`Option Playwright refusée (${flag}) : ${PLAYWRIGHT_FORBIDDEN_FLAGS.get(flag)}.`);
    }
    if (PLAYWRIGHT_BOOLEAN_FLAGS.has(flag)) {
      if (inlineValue !== undefined) {
        throw new ValidationError(`Option Playwright invalide : ${flag} n’accepte pas de valeur.`);
      }
      if (flag === '--isolated') hasIsolated = true;
      if (flag === '--no-webmcp') {
        if (hasNoWebmcp) continue;
        hasNoWebmcp = true;
      }
      output.push(flag);
      continue;
    }
    if (!PLAYWRIGHT_VALUE_FLAGS.has(flag)) {
      throw new ValidationError(`Option Playwright refusée ou inconnue : ${flag.slice(0, 80)}.`);
    }
    let value = inlineValue;
    if (value === undefined) {
      const next = inputArgs[index + 1];
      if (next === undefined || String(next).startsWith('-')) {
        throw new ValidationError(`Option Playwright sans valeur : ${flag}.`);
      }
      value = String(next);
      index += 1;
    }
    if (!value || /[\r\n\0]/.test(value)) {
      throw new ValidationError(`Valeur Playwright invalide pour ${flag}.`);
    }
    let normalized = value;
    if (flag === '--caps') {
      const caps = value.split(',').map((item) => item.trim().toLowerCase()).filter(Boolean);
      if (!caps.length) throw new ValidationError('Option Playwright --caps vide.');
      for (const cap of caps) {
        if (cap === 'vision') {
          throw new ValidationError('Capacité Playwright refusée : vision (souris par coordonnées non recommandée).');
        }
        if (!PLAYWRIGHT_ALLOWED_CAPS.has(cap)) {
          throw new ValidationError(`Capacité Playwright inconnue ou refusée : ${cap.slice(0, 40)}.`);
        }
      }
      if (caps.includes('storage')) hasStorageCap = true;
      normalized = [...new Set(caps)].join(',');
    } else if (flag === '--allowed-origins') {
      hasAllowedOrigins = true;
      normalized = validateOriginList(value, '--allowed-origins');
    } else if (flag === '--blocked-origins') {
      normalized = validateOriginList(value, '--blocked-origins');
    } else if (flag === '--output-dir') {
      hasOutputDir = true;
      const resolved = resolveInside(root, value, { mustExist: false });
      if (resolved !== captureDir && !resolved.startsWith(captureDir + path.sep)) {
        throw new ValidationError('Option Playwright --output-dir refusée : le dossier doit rester dans Captures/.');
      }
      normalized = resolved;
    } else if (flag === '--storage-state' || flag === '--user-data-dir') {
      normalized = resolveInside(root, value, { mustExist: false });
    } else if (flag === '--browser') {
      normalized = value.trim().toLowerCase();
      if (!['chromium', 'chrome', 'msedge', 'firefox', 'webkit'].includes(normalized)) {
        throw new ValidationError('Navigateur Playwright refusé (chrome, msedge, firefox, webkit ou chromium).');
      }
    } else if (flag === '--viewport-size') {
      if (!/^\d{2,5}x\d{2,5}$/i.test(value.trim())) {
        throw new ValidationError('Taille de fenêtre Playwright invalide.');
      }
      normalized = value.trim().toLowerCase();
    } else if (flag === '--image-responses') {
      normalized = value.trim().toLowerCase();
      if (!['allow', 'omit', 'only'].includes(normalized)) {
        throw new ValidationError('Mode de réponse image Playwright invalide.');
      }
    } else if (flag === '--console-level') {
      normalized = value.trim().toLowerCase();
      if (!['error', 'warning', 'info', 'debug'].includes(normalized)) {
        throw new ValidationError('Niveau de console Playwright invalide.');
      }
    } else if (flag === '--file-paths') {
      normalized = value.trim().toLowerCase();
      if (!['relative', 'absolute'].includes(normalized)) {
        throw new ValidationError('Mode de chemins Playwright invalide.');
      }
    } else if (['--output-max-size', '--timeout-action', '--timeout-navigation', '--timeout-settle', '--idle-timeout'].includes(flag)) {
      if (!/^\d{1,9}$/.test(value.trim())) {
        throw new ValidationError(`Valeur numérique Playwright invalide pour ${flag}.`);
      }
      normalized = value.trim();
    } else if (flag === '--device') {
      if (value.length > 80) throw new ValidationError('Nom de périphérique Playwright trop long.');
      normalized = value.trim();
    }
    output.push(flag, normalized);
  }
  if (hasStorageCap && !hasIsolated) {
    throw new ValidationError('Stockage Playwright refusé : --caps=storage exige une session isolée (--isolated).');
  }
  if (!hasNoWebmcp) output.push('--no-webmcp');
  if (!hasOutputDir) output.push('--output-dir', captureDir);
  if (!hasAllowedOrigins) output.push('--allowed-origins', PLAYWRIGHT_DEFAULT_ORIGINS);
  return { ...server, args: output };
}

function prepareServer(server, settings = {}) {
  if (isFreefallServer(server)) return prepareFreefallServer(server);
  if (isYtDlpServer(server)) return prepareYtDlpServer(server, settings);
  if (isPlaywrightServer(server)) return preparePlaywrightServer(server, settings);
  return server;
}

function prepareArgs(server, args, settings = {}, toolName = '') {
  const value = args && typeof args === 'object' && !Array.isArray(args) ? args : {};
  if (isYtDlpServer(server)) return prepareYtDlpArgs(toolName, value);
  if (isMarkItDownServer(server)) return prepareMarkItDownArgs(value, settings);
  if (isPlaywrightServer(server)) return preparePlaywrightArgs(server, value, settings, toolName);
  if (!isSnowShotServer(server)) return value;
  let root = '';
  const rootOnce = () => {
    if (!root) root = requiredRoot(settings);
    return root;
  };
  const walk = (node) => {
    if (Array.isArray(node)) return node.map((item) => walk(item));
    if (!node || typeof node !== 'object') return node;
    const out = {};
    for (const [key, item] of Object.entries(node)) {
      if (/^automatic_?path$/i.test(key) && item === true) {
        throw new ValidationError(
          'Enregistrement automatique Snow Shot refusé : indiquez un chemin dans le dossier autorisé.',
        );
      }
      if (typeof item === 'string' && PATH_KEYS.has(key.toLowerCase()) && item.trim()) {
        out[key] = resolveInside(rootOnce(), item.trim(), { mustExist: false });
        continue;
      }
      out[key] = walk(item);
    }
    return out;
  };
  return walk(value);
}

module.exports = {
  SNOW_SHOT_BLOCKED,
  SNOW_SHOT_DEFAULT_SAFE,
  HEX_ALLOWED_TOOLS,
  MARKITDOWN_ALLOWED_TOOLS,
  INFISICAL_ALLOWED_TOOLS,
  INFISICAL_LAUNCHER,
  YTDLP_MCP_ALLOWED_TOOLS,
  YTDLP_MCP_SERVER,
  FREEFALL_SAFE_TOOLS,
  FREEFALL_ACTION_TOOLS,
  FREEFALL_MCP_TOOLS,
  isFreefallServer,
  isFreefallToolAllowed,
  PLAYWRIGHT_LAUNCHER,
  PLAYWRIGHT_DEFAULT_ORIGINS,
  PLAYWRIGHT_OBSERVE_TOOLS,
  PLAYWRIGHT_INTERACT_TOOLS,
  PLAYWRIGHT_TESTING_TOOLS,
  PLAYWRIGHT_NETWORK_TOOLS,
  PLAYWRIGHT_STORAGE_TOOLS,
  PLAYWRIGHT_DEVTOOLS_TOOLS,
  PLAYWRIGHT_VISION_TOOLS,
  isHexServer,
  isHexToolAllowed,
  isMarkItDownServer,
  isMarkItDownToolAllowed,
  isInfisicalServer,
  isInfisicalToolAllowed,
  isYtDlpServer,
  isYtDlpToolAllowed,
  isSnowShotServer,
  isSnowShotBlocked,
  isPlaywrightServer,
  playwrightCaps,
  playwrightAllowedOrigins,
  playwrightBlockedReason,
  isPlaywrightToolCapabilityAllowed,
  isToolAllowed,
  prepareServer,
  prepareArgs,
};
