/** Faux serveur MCP stdio (JSON-RPC 2.0, une ligne par message) pour les tests. */
const fs = require('node:fs');
const path = require('node:path');
const readline = require('node:readline');
const { fileURLToPath } = require('node:url');

const SNOW_MODE = process.argv.includes('--snow-shot') || process.env.FAKE_MCP_MODE === 'snow-shot';
const MARKITDOWN_MODE =
  process.argv.includes('--markitdown') || process.env.FAKE_MCP_MODE === 'markitdown';
const PLAYWRIGHT_MODE =
  process.argv.includes('--playwright') || process.env.FAKE_MCP_MODE === 'playwright';
const PNG_BYTES = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
  'base64',
);

const MARKITDOWN_TOOLS = [
  {
    name: 'convert_to_markdown',
    description: 'Convertit un fichier local en Markdown.',
    inputSchema: {
      type: 'object',
      properties: { uri: { type: 'string' } },
      required: ['uri'],
    },
  },
  {
    name: 'extra_action',
    description: 'Outil factice hors liste blanche MarkItDown.',
    inputSchema: { type: 'object', properties: {} },
  },
];

const PLAYWRIGHT_TOOL_NAMES = [
  'browser_navigate', 'browser_navigate_back', 'browser_snapshot', 'browser_find', 'browser_wait_for',
  'browser_take_screenshot', 'browser_console_messages', 'browser_network_requests', 'browser_network_request',
  'browser_tabs', 'browser_resize', 'browser_close', 'browser_emulate_media',
  'browser_click', 'browser_hover', 'browser_drag', 'browser_drop', 'browser_select_option',
  'browser_type', 'browser_press_key', 'browser_fill_form', 'browser_handle_dialog', 'browser_file_upload',
  'browser_run_code_unsafe', 'browser_evaluate',
  'browser_get_config', 'browser_route', 'browser_route_list', 'browser_unroute', 'browser_network_state_set',
  'browser_cookie_clear', 'browser_cookie_delete', 'browser_cookie_get', 'browser_cookie_list', 'browser_cookie_set',
  'browser_localstorage_clear', 'browser_localstorage_delete', 'browser_localstorage_get', 'browser_localstorage_list', 'browser_localstorage_set',
  'browser_sessionstorage_clear', 'browser_sessionstorage_delete', 'browser_sessionstorage_get', 'browser_sessionstorage_list', 'browser_sessionstorage_set',
  'browser_storage_state', 'browser_set_storage_state',
  'browser_annotate', 'browser_hide_highlight', 'browser_highlight', 'browser_resume',
  'browser_start_recording', 'browser_start_tracing', 'browser_start_video',
  'browser_stop_recording', 'browser_stop_tracing', 'browser_stop_video',
  'browser_video_chapter', 'browser_video_hide_actions', 'browser_video_show_actions',
  'browser_mouse_click_xy', 'browser_mouse_down', 'browser_mouse_drag_xy', 'browser_mouse_move_xy', 'browser_mouse_up', 'browser_mouse_wheel',
  'browser_pdf_save', 'browser_generate_locator', 'browser_verify_element_visible',
  'browser_verify_list_visible', 'browser_verify_text_visible', 'browser_verify_value',
  'browser_webmcp_list', 'browser_webmcp_call', 'webmcp_page_tool',
];

const PLAYWRIGHT_TOOLS = [...new Set(PLAYWRIGHT_TOOL_NAMES)].map((name) => ({
  name,
  description: `Outil Playwright factice : ${name}`,
  inputSchema: { type: 'object', properties: {} },
}));

const GENERIC_TOOLS = [
  { name: 'echo', description: 'Renvoie les arguments reçus en texte.', inputSchema: { type: 'object', properties: { message: { type: 'string' } } } },
  { name: 'fail', description: 'Renvoie une erreur d’outil.', inputSchema: { type: 'object', properties: {} } },
  { name: 'info', description: 'Renvoie le PID et le compteur de la session.', inputSchema: { type: 'object', properties: {} } },
  { name: 'sleep', description: 'Attend avant de répondre.', inputSchema: { type: 'object', properties: { ms: { type: 'number' } } } },
  { name: 'crash', description: 'Arrête brutalement le serveur.', inputSchema: { type: 'object', properties: {} } },
  { name: 'image', description: 'Renvoie une petite image PNG en base64.', inputSchema: { type: 'object', properties: {} } },
];

function snowToolNames() {
  const screenshot = [
    'state', 'begin', 'set_selection', 'set_tool', 'set_tool_style', 'set_selection_style',
    'apply_annotations', 'edit_elements', 'undo', 'redo', 'render', 'save', 'copy', 'pin',
    'finish', 'cancel', 'direct_capture', 'recapture', 'scrolling', 'scroll_once', 'recognize',
    'operation', 'edit_recognition', 'export_recognition', 'draw_template',
  ];
  const document = [
    'open', 'list', 'state', 'clone', 'apply_annotations', 'set_selection', 'set_selection_style',
    'set_tool', 'set_tool_style', 'undo', 'redo', 'render', 'save', 'copy', 'pin', 'close',
    'recognize', 'present', 'draw_template', 'edit_elements', 'sample_color', 'recapture',
    'recognition_state', 'edit_recognition', 'export_recognition', 'original_content',
  ];
  const safe = [
    'snow_shot_mcp_status', 'snow_shot_app_status', 'snow_shot_app_displays',
    ...screenshot.map((name) => `snow_shot_screenshot_${name}`),
    ...document.map((name) => `snow_shot_document_${name}`),
    'snow_shot_job_get', 'snow_shot_job_list', 'snow_shot_job_cancel',
    'snow_shot_artifact_list', 'snow_shot_artifact_read', 'snow_shot_artifact_release',
    ...['list', 'get', 'create', 'replace', 'update', 'action', 'export', 'edit'].map((name) => `snow_shot_pinned_${name}`),
    'snow_shot_group_list', 'snow_shot_group_update',
  ];
  const blocked = [
    'snow_shot_app_action', 'snow_shot_settings_get', 'snow_shot_models_list',
    'snow_shot_credentials_get', 'snow_shot_updates_check', 'snow_shot_configuration_import',
    'snow_shot_configuration_export', 'snow_shot_history_delete', 'snow_shot_storage_cleanup',
    'snow_shot_translation_start', 'snow_shot_screenshot_translate', 'snow_shot_screenshot_auto_filter',
    'snow_shot_recording_start', 'snow_shot_recording_stop',
  ];
  return [...safe, ...blocked];
}

const tools = MARKITDOWN_MODE
  ? MARKITDOWN_TOOLS
  : PLAYWRIGHT_MODE
    ? PLAYWRIGHT_TOOLS
    : SNOW_MODE
      ? snowToolNames().map((name) => ({
        name,
        description: `Outil Snow Shot factice : ${name}`,
        inputSchema: { type: 'object', properties: {} },
      }))
      : GENERIC_TOOLS;

const rl = readline.createInterface({ input: process.stdin, terminal: false });
let handled = 0;
let documentCounter = 0;
let ocrPolls = 0;

function send(message) {
  process.stdout.write(`${JSON.stringify(message)}\n`);
}

function textResult(payload, isError = false) {
  return {
    content: [{ type: 'text', text: typeof payload === 'string' ? payload : JSON.stringify(payload) }],
    isError,
  };
}

function callGeneric(name, args, message) {
  if (name === 'echo') {
    return send({
      jsonrpc: '2.0',
      id: message.id,
      result: textResult(`echo:${JSON.stringify({ ...args, pid: process.pid, count: handled })}`),
    });
  }
  if (name === 'fail') {
    return send({ jsonrpc: '2.0', id: message.id, result: textResult('échec demandé', true) });
  }
  if (name === 'info') {
    return send({ jsonrpc: '2.0', id: message.id, result: textResult({ pid: process.pid, count: handled }) });
  }
  if (name === 'sleep') {
    const ms = Math.max(0, Math.min(60000, Number(args.ms) || 0));
    setTimeout(() => {
      try {
        send({ jsonrpc: '2.0', id: message.id, result: textResult({ slept: ms }) });
      } catch {
        // Processus arrêté pendant l'attente.
      }
    }, ms);
    return;
  }
  if (name === 'crash') {
    process.exit(1);
  }
  if (name === 'image') {
    return send({
      jsonrpc: '2.0',
      id: message.id,
      result: {
        content: [
          { type: 'image', data: PNG_BYTES.toString('base64'), mimeType: 'image/png' },
          { type: 'text', text: 'capture rendue' },
        ],
        isError: false,
      },
    });
  }
  return send({
    jsonrpc: '2.0',
    id: message.id,
    error: { code: -32601, message: `outil inconnu : ${String(name || '').slice(0, 40)}` },
  });
}

function callMarkItDown(name, args, message) {
  if (name !== 'convert_to_markdown') {
    return send({
      jsonrpc: '2.0',
      id: message.id,
      result: textResult({ ok: true, tool: name, arguments: args }),
    });
  }
  if (typeof args.uri !== 'string' || !args.uri) {
    return send({ jsonrpc: '2.0', id: message.id, result: textResult('uri requis', true) });
  }
  try {
    const file = fileURLToPath(args.uri);
    const content = fs.readFileSync(file, 'utf8');
    const markdown = `# ${path.basename(file)}\n\n${content}`;
    return send({
      jsonrpc: '2.0',
      id: message.id,
      result: {
        content: [{ type: 'text', text: markdown }],
        structuredContent: { result: markdown },
        isError: false,
      },
    });
  } catch (err) {
    return send({
      jsonrpc: '2.0',
      id: message.id,
      result: textResult(String(err?.message || err), true),
    });
  }
}

function callPlaywright(name, args, message) {
  if (name === 'browser_take_screenshot') {
    return send({
      jsonrpc: '2.0',
      id: message.id,
      result: {
        content: [
          { type: 'image', data: PNG_BYTES.toString('base64'), mimeType: 'image/png' },
          { type: 'text', text: JSON.stringify({ ok: true, tool: name, filename: args.filename || '' }) },
        ],
        isError: false,
      },
    });
  }
  if (name === 'browser_get_config') {
    return send({
      jsonrpc: '2.0',
      id: message.id,
      result: textResult({ args: process.argv.slice(2), pid: process.pid }),
    });
  }
  return send({
    jsonrpc: '2.0',
    id: message.id,
    result: textResult({ ok: true, tool: name, arguments: args, playwright: true }),
  });
}

function callSnowShot(name, args, message) {
  if (name === 'snow_shot_mcp_status') {
    if (args.crash === true) process.exit(1);
    const delay = Number(args.sleep_ms) || 0;
    const payload = { result: { status: 'ready', pid: process.pid, count: handled } };
    if (delay > 0) {
      setTimeout(() => {
        try {
          send({ jsonrpc: '2.0', id: message.id, result: textResult(payload) });
        } catch {
          // Processus arrêté pendant l'attente.
        }
      }, Math.min(60000, delay));
      return;
    }
    return send({ jsonrpc: '2.0', id: message.id, result: textResult(payload) });
  }
  if (name === 'snow_shot_screenshot_direct_capture') {
    const output = String(args.output || 'render');
    if (output === 'save') {
      if (typeof args.path !== 'string' || !args.path) {
        return send({ jsonrpc: '2.0', id: message.id, result: textResult({ error: 'path requis' }, true) });
      }
      try {
        fs.mkdirSync(path.dirname(args.path), { recursive: true });
        fs.writeFileSync(args.path, PNG_BYTES);
      } catch (err) {
        return send({ jsonrpc: '2.0', id: message.id, result: textResult({ error: String(err?.message || err) }, true) });
      }
      return send({
        jsonrpc: '2.0',
        id: message.id,
        result: textResult({ result: { ok: true, path: args.path, format: args.format || 'png' } }),
      });
    }
    if (output === 'render') {
      return send({
        jsonrpc: '2.0',
        id: message.id,
        result: {
          content: [
            { type: 'image', data: PNG_BYTES.toString('base64'), mimeType: 'image/png' },
            { type: 'text', text: JSON.stringify({ result: { ok: true, format: args.format || 'png' } }) },
          ],
          isError: false,
        },
      });
    }
    return send({ jsonrpc: '2.0', id: message.id, result: textResult({ result: { ok: true, target: args.target } }) });
  }
  if (name === 'snow_shot_artifact_read') {
    const full = Buffer.from('bonjour artefact snow shot', 'utf8');
    const offset = Math.max(0, Number(args.offset) || 0);
    const chunk = full.subarray(offset, offset + 10);
    const next = offset + chunk.length;
    return send({
      jsonrpc: '2.0',
      id: message.id,
      result: textResult({
        result: {
          artifact_id: String(args.artifact_id || 'artifact-test'),
          offset,
          next_offset: next,
          eof: next >= full.length,
          mime_type: 'text/plain',
          data: chunk.toString('base64'),
        },
      }),
    });
  }
  if (name === 'snow_shot_document_open') {
    documentCounter += 1;
    return send({
      jsonrpc: '2.0',
      id: message.id,
      result: textResult({ result: { document_id: `doc-${documentCounter}`, path: args.path }, revision: 1 }),
    });
  }
  if (name === 'snow_shot_document_recognize') {
    ocrPolls = 0;
    return send({
      jsonrpc: '2.0',
      id: message.id,
      result: textResult({
        result: { job_id: `job-${documentCounter}`, status: 'running', poll_interval_ms: 100 },
      }),
    });
  }
  if (name === 'snow_shot_job_get') {
    ocrPolls += 1;
    const done = ocrPolls >= 2;
    return send({
      jsonrpc: '2.0',
      id: message.id,
      result: textResult({
        result: {
          job_id: args.job_id,
          status: done ? 'completed' : 'running',
          poll_interval_ms: 100,
          ...(done ? { result: { kind: 'text', text: 'Texte OCR Snow Shot', recognition_revision: 1 } } : {}),
        },
      }),
    });
  }
  if (name === 'snow_shot_document_export_recognition') {
    return send({
      jsonrpc: '2.0',
      id: message.id,
      result: textResult({ result: { text: 'Texte OCR Snow Shot', kind: args.format || 'text' } }),
    });
  }
  if (name === 'snow_shot_document_close') {
    return send({ jsonrpc: '2.0', id: message.id, result: textResult({ result: { ok: true } }) });
  }
  return send({
    jsonrpc: '2.0',
    id: message.id,
    result: textResult({ result: { ok: true, tool: name, arguments: args } }),
  });
}

rl.on('line', (line) => {
  const trimmed = line.trim();
  if (!trimmed) return;
  handled += 1;
  let message;
  try {
    message = JSON.parse(trimmed);
  } catch {
    return;
  }
  if (message.method === 'initialize') {
    send({
      jsonrpc: '2.0',
      id: message.id,
      result: {
        protocolVersion: '2024-11-05',
        capabilities: { tools: {} },
        serverInfo: {
          name: MARKITDOWN_MODE
            ? 'fake-markitdown'
            : PLAYWRIGHT_MODE
              ? 'fake-playwright'
              : SNOW_MODE
                ? 'fake-snow-shot'
                : 'fake-mcp',
          version: '1.0.0',
        },
      },
    });
    return;
  }
  if (message.method === 'notifications/initialized') return;
  if (message.method === 'tools/list') {
    send({ jsonrpc: '2.0', id: message.id, result: { tools } });
    return;
  }
  if (message.method === 'tools/call') {
    const name = message.params?.name;
    const args = message.params?.arguments || {};
    if (MARKITDOWN_MODE) callMarkItDown(name, args, message);
    else if (PLAYWRIGHT_MODE) callPlaywright(name, args, message);
    else if (SNOW_MODE) callSnowShot(name, args, message);
    else callGeneric(name, args, message);
    return;
  }
  if (message.id !== undefined) {
    send({
      jsonrpc: '2.0',
      id: message.id,
      error: { code: -32601, message: `méthode inconnue : ${String(message.method || '').slice(0, 40)} (${handled})` },
    });
  }
});
