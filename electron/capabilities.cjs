/**
 * Contrat central des capacités d'outils.
 * Un outil non classé, ou dont les drapeaux divergent, bloque le démarrage de l'agent.
 */
const SCOPES = new Set(['files', 'vault', 'web', 'browser', 'shell', 'index', 'ocr', 'cad', 'mcp', 'context']);

function read(scope = 'files', options = {}) {
  return {
    effect: 'read',
    scope,
    network: Boolean(options.network),
    replay: Boolean(options.replay),
    dangerous: Boolean(options.dangerous),
    sensitive: Boolean(options.sensitive),
  };
}

function write(scope = 'files', options = {}) {
  return {
    effect: 'write',
    scope,
    network: Boolean(options.network),
    replay: false,
    dangerous: Boolean(options.dangerous),
    sensitive: Boolean(options.sensitive),
  };
}

const CAPABILITIES = Object.freeze({
  fs_list: read('files', { replay: true }),
  fs_info: read('files', { replay: true }),
  fs_read_text: read('files', { replay: true }),
  fs_search: read('files', { replay: true }),
  fs_find_duplicates: read('files', { replay: true }),
  fs_disk_usage: read('files', { replay: true }),
  fs_hash: read('files', { replay: true }),
  fs_convert: read('files', { replay: true }),
  fs_write_text: write('files'),
  fs_mkdir: write('files'),
  fs_copy: write('files'),
  fs_move: write('files'),
  fs_delete: write('files', { dangerous: true }),
  fs_rename_bulk: write('files'),
  fs_organize: write('files'),

  obsidian_remember: write('files'),
  obsidian_search: read('files', { replay: true }),
  obsidian_status: read('files', { replay: true }),

  skill_list: read('files', { replay: true }),
  skill_read: read('files', { replay: true }),
  tool_describe: read('files', { replay: true }),
  context_manage: write('context'),

  web_search: read('web', { network: true, replay: true }),
  web_fetch: read('web', { network: true, replay: true }),
  web_search_and_fetch: read('web', { network: true, replay: true }),
  web_deep_research: read('web', { network: true, replay: true }),

  doc_index_build: write('index'),
  doc_index_search: read('index', { replay: true }),
  doc_index_stats: read('index', { replay: true }),

  ocr_image: read('ocr', { replay: true }),
  ocr_status: read('ocr', { replay: true }),

  vault_status: read('vault', { replay: true }),
  vault_list_entries: read('vault', { replay: true }),
  vault_get_entry: read('vault', { replay: true, sensitive: true }),
  vault_totp: read('vault', { replay: true, sensitive: true }),
  vault_add_entry: write('vault', { sensitive: true }),
  vault_delete_entry: write('vault', { dangerous: true, sensitive: true }),

  browser_open: write('browser', { network: true }),
  browser_text: read('browser'),
  browser_extract_links: read('browser'),
  browser_screenshot: read('browser'),
  browser_fill_form: write('browser'),
  browser_click: write('browser'),
  browser_close: write('browser'),
  browser_status: read('browser', { replay: true }),

  shell_run: write('shell', { dangerous: true }),
  shell_status: read('shell', { replay: true }),

  evolution_status: read('files', { replay: true }),
  evolution_force_cycle: write('files', { dangerous: true }),
  evolution_run_skill: write('files', { dangerous: true }),

  proposal_create: write('files'),
  proposal_list: read('files', { replay: true }),

  sculta_eval: read('cad'),
  sculta_inspect: read('cad'),
  sculta_export: write('cad'),
  sculta_tx: read('cad'),
  sculta_print_profiles: read('cad'),
  sculta_print_check: write('cad'),
  sculta_print_orient: read('cad'),
  sculta_print_export: write('cad'),
  mcp_list_tools: read('mcp', { network: true }),
  mcp_call_tool: write('mcp', { network: true, dangerous: true }),
});

function capabilitiesFor(name) {
  const caps = CAPABILITIES[name];
  if (!caps) throw new Error(`Outil non classé : ${name}`);
  return caps;
}

function replayableTools() {
  return new Set(
    Object.entries(CAPABILITIES)
      .filter(([, caps]) => caps.replay && caps.effect === 'read' && !caps.dangerous && !caps.sensitive)
      .map(([name]) => name),
  );
}

function dangerousTools() {
  return new Set(Object.entries(CAPABILITIES).filter(([, caps]) => caps.dangerous).map(([name]) => name));
}

function validateCapabilities(tools) {
  const problems = [];
  for (const tool of tools) {
    const caps = CAPABILITIES[tool.name];
    if (!caps) {
      problems.push(`Outil non classé : ${tool.name}`);
      continue;
    }
    const gaps = [];
    if (Boolean(tool.readOnly) !== (caps.effect === 'read')) {
      gaps.push(`lecture=${Boolean(tool.readOnly)} (contrat ${caps.effect})`);
    }
    if (Boolean(tool.dangerous) !== caps.dangerous) {
      gaps.push(`danger=${Boolean(tool.dangerous)} (contrat ${caps.dangerous})`);
    }
    if (Boolean(tool.sensitive) !== caps.sensitive) {
      gaps.push(`secret=${Boolean(tool.sensitive)} (contrat ${caps.sensitive})`);
    }
    if (Boolean(tool.network) !== caps.network) {
      gaps.push(`réseau=${Boolean(tool.network)} (contrat ${caps.network})`);
    }
    if (!SCOPES.has(caps.scope)) gaps.push(`portée inconnue ${caps.scope}`);
    if (caps.replay && caps.effect !== 'read') gaps.push('rejeu déclaré sur un outil à effet');
    if (gaps.length > 0) problems.push(`Outil ${tool.name} : ${gaps.join(', ')}`);
  }
  return problems;
}

function assertCapabilities(tools) {
  const problems = validateCapabilities(tools);
  if (problems.length > 0) {
    throw new Error(`Contrat des outils invalide.\n${problems.join('\n')}`);
  }
}

module.exports = {
  CAPABILITIES,
  SCOPES,
  capabilitiesFor,
  replayableTools,
  dangerousTools,
  validateCapabilities,
  assertCapabilities,
};
