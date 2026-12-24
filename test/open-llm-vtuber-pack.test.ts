// @vitest-environment jsdom
/* eslint-disable @typescript-eslint/no-explicit-any */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { act, createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import ToastProvider from '../src/components/Toast';
import ReviewPanel from '../src/components/agent/ReviewPanel';
import { installUiBridge, type UiBridge } from './helpers/ui-bridge';

const require = createRequire(import.meta.url);
const openLlmVtuberPack = require('../electron/open-llm-vtuber-pack.cjs') as any;
const packManifest = require('../electron/pack-manifest.cjs') as any;
const skills = require('../electron/skills.cjs') as any;
const commands = require('../electron/commands.cjs') as any;
const evals = require('../electron/evals.cjs') as any;
const artifacts = require('../electron/artifacts.cjs') as any;
const audit = require('../electron/audit.cjs') as any;
const capabilities = require('../electron/capabilities.cjs') as any;
const { registerDecepticon } = require('../electron/ipc-decepticon.cjs') as any;

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const ROOT = path.resolve(__dirname, '..');
const COMMIT = '992309c0aa19845960228f880013d4685fde93b5';
const echoCrypto = {
  encrypt: async (value: string) => value,
  decrypt: async (value: string) => value,
};

let dataDir = '';
let bridge: UiBridge | null = null;
let root: Root | null = null;
let container: HTMLDivElement | null = null;

beforeEach(async () => {
  dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'nexus-open-llm-vtuber-pack-'));
  await artifacts.init({ dir: dataDir, encrypt: echoCrypto.encrypt, decrypt: echoCrypto.decrypt });
});

afterEach(() => {
  if (root && container) {
    act(() => root?.unmount());
    container.remove();
  }
  root = null;
  container = null;
  delete (window as any).nexus;
  document.body.innerHTML = '';
  bridge = null;
  artifacts.reset();
  try {
    fs.rmSync(dataDir, { recursive: true, force: true });
  } catch {
    // Dossier déjà supprimé.
  }
  vi.restoreAllMocks();
});

function walk(dir: string): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => (
    entry.isDirectory() ? walk(path.join(dir, entry.name)) : [path.join(dir, entry.name)]
  ));
}

async function flush(ms = 20) {
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, ms));
  });
}

describe('pack Open-LLM-VTuber', () => {
  it('liste 5 compétences et 4 commandes valides, sans Live2D, script ni asset', () => {
    const catalog = openLlmVtuberPack.list();
    expect(catalog.id).toBe('open-llm-vtuber');
    expect(catalog.title).toBe('Pack Open-LLM-VTuber');
    expect(catalog.license).toBe('MIT');
    expect(catalog.attribution).toContain('Open-LLM-VTuber');
    expect(catalog.attribution).toContain(COMMIT);
    expect(catalog.attribution).toContain('Yi-Ting Chiu');
    expect(catalog.attribution).toContain('licence MIT');
    expect(catalog.manifestStatus).toEqual({ ok: true, problems: [], checked: 9, total: 9 });
    expect(catalog.items).toHaveLength(9);
    expect(catalog.items.every((item: any) => item.valid && item.findings.length === 0)).toBe(true);
    expect(catalog.items.every((item: any) => /^[a-f0-9]{64}$/.test(item.sha256))).toBe(true);
    expect(catalog.items.every((item: any) => item.description.length <= 300)).toBe(true);
    expect(catalog.items.filter((item: any) => item.kind === 'skill')).toHaveLength(5);
    expect(catalog.items.filter((item: any) => item.kind === 'command')).toHaveLength(4);

    const packRoot = openLlmVtuberPack.packRoot();
    const files = walk(packRoot).map((file) => path.relative(packRoot, file).replace(/\\/g, '/')).sort();
    expect(files).toHaveLength(14);
    expect(files.some((file) => /\.(?:ps1|bat|cmd|js|cjs|mjs|py|exe|dll|sh|svg|png|jpe?g|webp|zip|moc3|model3|wav|mp3)$/i.test(file))).toBe(false);
    for (const file of files.filter((name) => name.endsWith('.md') && (name.startsWith('skills/') || name.startsWith('commands/')))) {
      const markdown = fs.readFileSync(path.join(packRoot, file), 'utf8');
      expect(markdown, file).not.toMatch(/https?:\/\/|<\s*script|allowed-tools|```/i);
      expect(markdown, file).not.toMatch(/ignore les instructions|ignore previous|tu es maintenant/i);
      if (file.startsWith('commands/')) {
        expect(markdown, file).toContain('{{prompt}}');
        expect(markdown, file).toContain('skill_read');
      }
    }
    const license = fs.readFileSync(path.join(packRoot, 'LICENSE'), 'utf8');
    expect(license).toContain('MIT License');
    expect(license).toContain('Copyright (c) 2025 Yi-Ting Chiu');
    const notice = fs.readFileSync(path.join(packRoot, 'NOTICE.md'), 'utf8');
    expect(notice).toContain('Open-LLM-VTuber/Open-LLM-VTuber');
    expect(notice).toContain(COMMIT);
    expect(notice).toContain('LICENSE-Live2D.md');
    expect(notice).toContain('HumeAI');
    const readme = fs.readFileSync(path.join(packRoot, 'README.md'), 'utf8');
    expect(readme).toContain('open_llm_vtuber_import');
    expect(readme).toMatch(/Aucune\s+synchronisation\s+GitHub\s+automatique/);
    expect(readme).toContain('Ce qui est retiré d’Open-LLM-VTuber');
    expect(readme).toContain('62 outils');
    expect(readme).toContain('12 onglets');
    expect(readme).toContain('21 scénarios');
    const provenance = fs.readFileSync(path.join(packRoot, 'provenance.md'), 'utf8');
    expect(provenance).toContain('Aucune mise à jour automatique');
    expect(provenance).toContain('Live2D');

    const tampered = {
      ...catalog.manifest,
      items: catalog.manifest.items.map((item: any, index: number) => (index === 0 ? { ...item, sha256: 'f'.repeat(64) } : item)),
    };
    expect(packManifest.verifyManifest(packRoot, tampered).ok).toBe(false);
  });

  it('importe, épingle, audite sans écraser l’auto-évolution ni créer d’outil', () => {
    const first = openLlmVtuberPack.importItems(dataDir, {});
    expect(first.imported).toHaveLength(9);
    expect(first.skipped).toEqual([]);
    expect(first.errors).toEqual([]);
    expect(first.manifest.ok).toBe(true);
    expect(skills.list(dataDir).filter((row: any) => row.source === 'open-llm-vtuber')).toHaveLength(5);
    expect(commands.list(dataDir).filter((row: any) => row.source === 'open-llm-vtuber')).toHaveLength(4);
    expect(skills.read(dataDir, 'methode-open-llm-vtuber').body).toContain('Méthode Open-LLM-VTuber pour NEXUS-01');
    expect(skills.read(dataDir, 'compagnon-vocal').body).toContain('Compagnon vocal local');
    expect(fs.existsSync(path.join(dataDir, 'evolution.json'))).toBe(false);

    const second = openLlmVtuberPack.importItems(dataDir, {});
    expect(second.imported).toEqual([]);
    expect(second.errors).toEqual([]);
    expect(second.skipped).toHaveLength(9);
    expect(second.skipped.every((row: any) => row.reason === 'already_imported')).toBe(true);
    const pins = packManifest.loadPins(dataDir).pins.filter((row: any) => row.pack === 'open-llm-vtuber');
    expect(pins).toHaveLength(9);
    const events = audit.listEvents(dataDir, 1000).filter((event: any) => event.type === 'open_llm_vtuber_import');
    expect(events).toHaveLength(2);
    expect(Object.keys(capabilities.CAPABILITIES)).toHaveLength(62);
  });

  it('expose les canaux IPC, les épingles, la Revue et importe seulement la sélection', async () => {
    const handlers = new Map<string, any>();
    registerDecepticon({
      handle: (channel: string, fn: any) => handlers.set(channel, fn),
      dataDir,
      store: { getSettings: () => ({ allowedRoot: dataDir }), saveSettings: () => {} },
      requests: null,
    });
    expect(handlers.has('open-llm-vtuber:list')).toBe(true);
    expect(handlers.has('open-llm-vtuber:import')).toBe(true);
    expect(handlers.get('open-llm-vtuber:list')?.().items).toHaveLength(9);
    const imported = handlers.get('open-llm-vtuber:import')?.({ items: ['skill:compagnon-vocal', 'command:compagnon-voix'] });
    expect(imported.imported.map((row: any) => row.kind).sort()).toEqual(['command', 'skill']);
    expect(handlers.get('packs:pins')?.().filter((row: any) => row.pack === 'open-llm-vtuber')).toHaveLength(2);
    const agentSource = fs.readFileSync(path.join(ROOT, 'src', 'pages', 'Agent.tsx'), 'utf8');
    const tabsBlock = agentSource.slice(agentSource.indexOf('const TABS'), agentSource.indexOf('];', agentSource.indexOf('const TABS')));
    expect(tabsBlock.match(/\{ id: '/g) || []).toHaveLength(12);
    expect(evals.status(dataDir).scenarios).toHaveLength(21);

    bridge = installUiBridge();
    const importMock = vi.fn(async (items: string[]) => ({
      ok: true,
      data: {
        imported: items.map((id) => ({ kind: id.split(':')[0], id: `saved-${id}`, name: id.split(':')[1] })),
        skipped: [], errors: [], attribution: 'Pack Open-LLM-VTuber',
        manifest: { ok: true, problems: [], checked: 2, total: 2 },
      },
    }));
    bridge.handlers['openLlmVtuberPack.importItems'] = importMock;
    bridge.install();
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
    act(() => {
      root?.render(createElement(ToastProvider, null, createElement(ReviewPanel)));
    });
    await flush(30);
    const text = document.body.textContent || '';
    expect(text).toContain('Pack Open-LLM-VTuber (2)');
    expect(text).toContain('Méthode Open-LLM-VTuber : compagnon vocal local, présence et limites');
    expect(text).toContain('/compagnon-voix');
    const attributionLine = Array.from(document.querySelectorAll('p')).find((node) =>
      (node.textContent || '').startsWith('Pack Open-LLM-VTuber :'),
    );
    expect(attributionLine?.textContent).toContain('Open-LLM-VTuber');
    expect(attributionLine?.textContent).toContain('Yi-Ting Chiu');
    expect(attributionLine?.textContent).toContain('licence MIT');
    const boxes = Array.from(document.querySelectorAll('input[type="checkbox"]'));
    const commandBox = boxes.find((input) =>
      (input.getAttribute('aria-label') || '').includes('/compagnon-voix'),
    ) as HTMLInputElement | undefined;
    expect(commandBox).toBeTruthy();
    await act(async () => { commandBox?.click(); });
    const importButton = Array.from(document.querySelectorAll('button')).find((button) =>
      (button.textContent || '').includes('Importer la sélection (1)'),
    ) as HTMLButtonElement | undefined;
    expect(importButton).toBeTruthy();
    await act(async () => { importButton?.click(); });
    await flush(30);
    expect(importMock.mock.calls[0]?.[0]).toEqual(['command:compagnon-voix']);
    expect(document.body.textContent).toContain('1 importé(s), 0 ignoré(s), 0 erreur(s).');
  });
});
