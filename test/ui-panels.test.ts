// @vitest-environment jsdom
/* eslint-disable @typescript-eslint/no-explicit-any */
import { act, createElement, type ReactElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import ToastProvider from '../src/components/Toast';
import { installUiBridge, sampleMemoryBankStatus, type UiBridge } from './helpers/ui-bridge';
import ApprovalHost from '../src/components/ApprovalHost';
import FullBackups from '../src/components/FullBackups';
import LocalBackups from '../src/components/LocalBackups';
import StorageAlert from '../src/components/StorageAlert';
import McpPanel from '../src/components/McpPanel';
import GeometricMetrics from '../src/components/GeometricMetrics';
import MemoryPanel from '../src/components/agent/MemoryPanel';
import DocsPanel from '../src/components/agent/DocsPanel';
import SchedulePanel from '../src/components/agent/SchedulePanel';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const fail = (message: string) => vi.fn(async () => ({ ok: false, error: { code: 'TEST', message } }));

let bridge: UiBridge;
let root: Root | null = null;
let container: HTMLDivElement | null = null;

beforeEach(() => {
  bridge = installUiBridge();
  bridge.install();
  window.sessionStorage.clear();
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
  vi.restoreAllMocks();
});

function mount(element: ReactElement): HTMLDivElement {
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
  act(() => {
    root?.render(createElement(ToastProvider, null, element));
  });
  return container;
}

async function flush(ms = 5) {
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, ms));
  });
}

function buttonByText(label: string | RegExp, scope: ParentNode = document): HTMLButtonElement {
  const nodes = Array.from(scope.querySelectorAll('button'));
  const found = nodes.find((item) => {
    const text = (item.textContent || '').trim();
    return typeof label === 'string' ? text === label : label.test(text);
  });
  if (!found) throw new Error(`Bouton introuvable : ${String(label)}`);
  return found as HTMLButtonElement;
}

async function click(el: Element) {
  await act(async () => {
    (el as HTMLElement).click();
  });
  await flush(2);
}

async function clickButton(label: string | RegExp, scope: ParentNode = document) {
  await click(buttonByText(label, scope));
}

function inputById<T extends HTMLInputElement | HTMLTextAreaElement>(id: string): T {
  const found = document.getElementById(id) as T | null;
  if (!found) throw new Error(`Champ introuvable : ${id}`);
  return found;
}

async function setField(el: HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement, value: string) {
  const proto = el instanceof HTMLTextAreaElement
    ? HTMLTextAreaElement.prototype
    : el instanceof HTMLSelectElement
      ? HTMLSelectElement.prototype
      : HTMLInputElement.prototype;
  const setter = Object.getOwnPropertyDescriptor(proto, 'value')?.set;
  await act(async () => {
    if (setter) setter.call(el, value);
    else el.value = value;
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
  });
}

describe('ApprovalHost', () => {
  it('empile les demandes, répond par Échap puis par bouton', async () => {
    const pending = [
      { id: 'a1', runId: 'r1', tool: 'fs_write_text', description: 'Écrire un fichier', scope: 'files', effect: 'write', risk: 'danger', argsPreview: '{"path":"a.txt"}' },
    ];
    bridge.handlers['approval.pending'] = vi.fn(async () => ({ ok: true, data: pending }));
    bridge.handlers['approval.respond'] = vi.fn(async (id: string, approved: boolean, reason: string) => ({ ok: true, data: { settled: true, id, approved, reason } }));
    mount(createElement(ApprovalHost));
    await flush(10);
    expect(document.body.textContent).toContain('Confirmation demandée');
    expect(document.body.textContent).toContain('risque élevé');
    expect(document.body.textContent).toContain('Exécution : r1');
    expect(document.body.textContent).toContain('{"path":"a.txt"}');

    await act(async () => {
      bridge.emit('approval', { id: 'a2', tool: 'fs_list', description: 'Lister', scope: 'files', effect: 'read', risk: 'low', argsPreview: '' });
      bridge.emit('approval', { id: 'a2', tool: 'fs_list', description: 'Lister', scope: 'files', effect: 'read', risk: 'low', argsPreview: '' });
    });
    await flush(2);
    expect(document.body.textContent).toContain('2 en attente');

    await act(async () => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    });
    await flush(5);
    expect(bridge.handlers['approval.respond']).toHaveBeenCalledWith('a1', false, 'Refusée par vous.');
    expect(document.body.textContent).toContain('fs_list');
    expect(document.body.textContent).toContain('(aucun argument)');

    await clickButton('Autoriser une fois');
    expect(bridge.handlers['approval.respond']).toHaveBeenCalledWith('a2', true, '');
    expect(document.body.textContent).not.toContain('Confirmation demandée');
  });

  it('garde la demande et affiche l’erreur si la réponse échoue', async () => {
    bridge.handlers['approval.pending'] = vi.fn(async () => ({
      ok: true,
      data: [{ id: 'a1', tool: 'fs_write_text', description: 'Écrire', scope: 'files', effect: 'write', risk: 'high', argsPreview: '{}' }],
    }));
    bridge.handlers['approval.respond'] = fail('IPC indisponible');
    mount(createElement(ApprovalHost));
    await flush(10);
    await act(async () => {
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }));
    });
    await clickButton(/Refuser/);
    expect(document.body.textContent).toContain('Confirmation demandée');
    expect(document.body.textContent).toContain('IPC indisponible');
  });
});

describe('FullBackups', () => {
  it('liste, teste, crée et restaure des sauvegardes avec alertes', async () => {
    const backups = [
      { name: 'sauvegarde-1', createdAt: '2026-12-18T10:00:00.000Z', files: 4, bytes: 2048, brainIncluded: true, warnings: [] },
      { name: 'sauvegarde-2', createdAt: 'pas-une-date', files: 2, bytes: 500, brainIncluded: false, warnings: ['Attention'] },
    ];
    bridge.handlers['backups.list'] = vi.fn(async () => ({ ok: true, data: backups }));
    bridge.handlers['backups.create'] = vi.fn(async () => ({ ok: true, data: { ok: true, name: 's3', files: 5, bytes: 4096, brainIncluded: true, warnings: ['Cerveau ignoré'] } }));
    bridge.handlers['backups.drill'] = vi.fn(async (name: string) => name === 'sauvegarde-1'
      ? { ok: true, data: { ok: true, name, checked: 4, problems: [] } }
      : { ok: true, data: { ok: false, name, checked: 0, problems: ['Empreinte absente', 'JSON cassé'] } });
    bridge.handlers['backups.restore'] = vi.fn(async (name: string) => ({ ok: true, data: { ok: true, name, restored: 4, brainRestored: true } }));
    mount(createElement(FullBackups));
    await flush(10);
    expect(document.body.textContent).toContain('sauvegarde-1');
    expect(document.body.textContent).toContain('cerveau inclus');
    const drillButtons = Array.from(document.querySelectorAll('button')).filter((b) => b.textContent?.includes('Tester la restauration'));
    await click(drillButtons[0]);
    await flush(10);
    expect(document.body.textContent).toContain('Test réussi : 4 fichier');
    await click(Array.from(document.querySelectorAll('button')).filter((b) => b.textContent?.includes('Tester la restauration'))[1]);
    await flush(10);
    expect(document.body.textContent).toContain('Problèmes : Empreinte absente JSON cassé');

    await clickButton(/Créer une sauvegarde complète/);
    await flush(10);
    expect(bridge.handlers['backups.create']).toHaveBeenCalled();
    expect(document.body.textContent).toContain('Cerveau ignoré');

    const restoreButtons = Array.from(document.querySelectorAll('button')).filter((b) => (b.textContent || '').trim() === 'Restaurer');
    await click(restoreButtons[0]);
    expect(document.body.textContent).toContain('Restaurer cette sauvegarde complète ?');
    const dialog = document.querySelector('[role="dialog"]');
    if (!dialog) throw new Error('Dialogue absent');
    await click(buttonByText('Restaurer', dialog));
    await flush(10);
    expect(bridge.handlers['backups.restore']).toHaveBeenCalledWith('sauvegarde-1');
    expect(document.body.textContent).toContain('Restauration terminée : 4 fichier');
  });

  it('gère les erreurs et le dialogue annulé', async () => {
    bridge.handlers['backups.list'] = vi.fn(async () => ({ ok: true, data: [{ name: 's1', createdAt: '2026-12-18T10:00:00.000Z', files: 1, bytes: 10, brainIncluded: false, warnings: [] }] }));
    bridge.handlers['backups.create'] = fail('Disque plein');
    bridge.handlers['backups.drill'] = fail('Test impossible');
    mount(createElement(FullBackups));
    await flush(10);
    await clickButton(/Créer une sauvegarde complète/);
    await flush(10);
    expect(document.body.textContent).toContain('Disque plein');
    await click(buttonByText(/Tester la restauration/));
    await flush(10);
    expect(document.body.textContent).toContain('Test impossible');
    const openButtons = Array.from(document.querySelectorAll('button')).filter((b) => (b.textContent || '').trim() === 'Restaurer');
    await click(openButtons[0]);
    const dialog = document.querySelector('[role="dialog"]');
    if (!dialog) throw new Error('Dialogue absent');
    await click(buttonByText('Annuler', dialog));
    expect(document.querySelector('[role="dialog"]')).toBeNull();
    bridge.handlers['backups.list'] = fail('Liste indisponible');
    await clickButton('Actualiser');
    await flush(10);
    expect(document.body.textContent).toContain('Liste indisponible');
    const createOk = vi.fn(async () => ({ ok: true, data: { ok: true, name: 's2', files: 1, bytes: 1, brainIncluded: false, warnings: [] } }));
    bridge.handlers['backups.create'] = createOk;
    await clickButton(/Créer une sauvegarde complète/);
    await flush(5);
    await clickButton(/Créer une sauvegarde complète/);
    expect(createOk).toHaveBeenCalled();
  });
});

describe('LocalBackups', () => {
  it('affiche les copies, annule le dialogue et affiche une erreur de restauration', async () => {
    bridge.handlers['app.listBackups'] = vi.fn(async () => ({
      ok: true,
      data: [
        { file: 'a.json', name: 'nexus-01-data.json', size: 500, createdAt: '2026-12-18T10:00:00.000Z' },
        { file: 'b.json', name: 'nexus-01-data.json', size: 2048, createdAt: 'pas-une-date' },
        { file: 'c.json', name: 'nexus-01-data.json', size: 3 * 1024 * 1024, createdAt: '2026-12-17T10:00:00.000Z' },
      ],
    }));
    bridge.handlers['app.restoreBackup'] = fail('Copie illisible');
    mount(createElement(LocalBackups));
    await flush(10);
    expect(document.body.textContent).toContain('Sauvegardes locales');
    expect(document.body.textContent).toContain('500 o');
    expect(document.body.textContent).toContain('2 Ko');
    expect(document.body.textContent).toContain('3.0 Mo');
    expect(document.body.textContent).toContain('pas-une-date');
    const restoreButtons = Array.from(document.querySelectorAll('button')).filter((b) => b.textContent?.includes('Restaurer la copie'));
    await click(restoreButtons[0]);
    let dialog = document.querySelector('[role="dialog"]');
    if (!dialog) throw new Error('Dialogue absent');
    await click(buttonByText('Annuler', dialog));
    expect(document.querySelector('[role="dialog"]')).toBeNull();
    await click(restoreButtons[0]);
    dialog = document.querySelector('[role="dialog"]');
    if (!dialog) throw new Error('Dialogue absent');
    await click(buttonByText('Restaurer', dialog));
    await flush(10);
    expect(document.body.textContent).toContain('Copie illisible');
  });

  it('reste vide si la liste échoue', async () => {
    bridge.handlers['app.listBackups'] = fail('refus');
    mount(createElement(LocalBackups));
    await flush(10);
    expect(document.body.textContent).toBe('');
  });
});

describe('StorageAlert', () => {
  it('affiche les erreurs de stockage et mémoire, réessaie et ferme', async () => {
    bridge.handlers['storage.status'] = vi.fn(async () => ({
      ok: true,
      data: { locked: false, reason: '', file: 'f', writeError: { message: 'Échec du chiffrement Windows', at: '2026-12-18T10:00:00.000Z' } },
    }));
    const retry = fail('Toujours bloqué');
    bridge.handlers['storage.retry'] = retry;
    mount(createElement(StorageAlert));
    await flush(10);
    expect(document.body.textContent).toContain('Données non enregistrées');
    expect(document.body.textContent).toContain('Le chiffrement Windows est indisponible');
    await clickButton('Réessayer');
    expect(retry).toHaveBeenCalled();
    expect(document.body.textContent).toContain('Données non enregistrées');

    await act(async () => {
      bridge.emit('memoryError', { scope: 'brain-full', message: 'Le cerveau est plein.', at: '2026-12-18T10:00:00.000Z' });
    });
    await flush(2);
    expect(document.body.textContent).toContain('Cerveau plein');
    expect(document.body.textContent).toContain('Agrandissez l’espace alloué');
    await clickButton('Agrandir l’espace');
    expect(window.sessionStorage.getItem('nexus:focus-brain')).toBe('1');

    await act(async () => bridge.emit('memoryError', { scope: 'note', message: 'Note refusée.', at: '2026-12-18T10:00:00.000Z' }));
    await flush(2);
    expect(document.body.textContent).toContain('Note Obsidian non enregistrée');
    const closeMemory = document.querySelector('button[aria-label="Fermer l’alerte de mémoire"]') as HTMLButtonElement;
    if (!closeMemory) throw new Error('Fermeture mémoire introuvable');
    await click(closeMemory);
    expect(document.body.textContent).not.toContain('Note Obsidian non enregistrée');

    await act(async () => bridge.emit('memoryError', { scope: 'brain-full', message: 'Encore plein.', at: '2026-12-18T10:00:00.000Z' }));
    await act(async () => { window.dispatchEvent(new Event('nexus:brain-updated')); });
    await flush(2);
    expect(document.body.textContent).not.toContain('Cerveau plein');

    await act(async () => bridge.emit('storage', { locked: false, reason: '', file: 'f', writeError: null }));
    await flush(2);
    expect(document.querySelector('[role="alert"]')).toBeNull();
  });

  it('masque l’alerte si le statut échoue et affiche l’erreur d’écriture simple', async () => {
    bridge.handlers['storage.status'] = fail('indisponible');
    mount(createElement(StorageAlert));
    await flush(10);
    expect(document.querySelector('[role="alert"]')).toBeNull();
    await act(async () => bridge.emit('storage', { locked: false, reason: '', file: 'f', writeError: { message: 'Disque plein', at: '2026-12-18T10:00:00.000Z' } }));
    await flush(2);
    expect(document.body.textContent).toContain('L’écriture du fichier de données a échoué');
    bridge.handlers['storage.retry'] = vi.fn(async () => ({ ok: true, data: { locked: false, reason: '', file: 'f', writeError: null } }));
    await clickButton('Réessayer');
  });
});

describe('McpPanel', () => {
  it('charge, enregistre et affiche les erreurs', async () => {
    bridge.handlers['settings.get'] = vi.fn(async () => ({ ok: true, data: { ...sampleSettingsSafe(), mcpServers: '[{"name":"ex"}]' } }));
    bridge.handlers['settings.save'] = vi.fn(async (patch: any) => ({ ok: true, data: { ...sampleSettingsSafe(), ...patch } }));
    mount(createElement(McpPanel));
    await flush(10);
    const textarea = inputById<HTMLTextAreaElement>('mcp-servers');
    expect(textarea.value).toBe('[{"name":"ex"}]');
    await setField(textarea, '[{"name":"nouveau"}]');
    await clickButton('Enregistrer les serveurs MCP');
    await flush(10);
    expect(bridge.handlers['settings.save']).toHaveBeenCalledWith({ mcpServers: '[{"name":"nouveau"}]' });
    expect(document.body.textContent).toContain('Serveurs MCP enregistrés.');
    await clickButton('Insérer le modèle Snow Shot');
    const inserted = JSON.parse(inputById<HTMLTextAreaElement>('mcp-servers').value);
    expect(inserted).toHaveLength(2);
    expect(inserted[0]).toEqual({ name: 'nouveau' });
    expect(inserted[1]).toMatchObject({ name: 'snow-shot', args: ['--launch-app'], enabled: true });
    expect(inserted[1].command).toContain('snow-shot-mcp.exe');
    expect(document.body.textContent).toContain('liste blanche');
    bridge.handlers['settings.save'] = fail('JSON invalide');
    await clickButton('Enregistrer les serveurs MCP');
    await flush(10);
    expect(document.body.textContent).toContain('JSON invalide');
  });

  it('ajoute Hex et Snow Shot sans écraser les serveurs existants ni créer de doublon', async () => {
    const existing = [
      { name: 'existant', command: 'node', args: ['serveur.js'], enabled: true },
      { name: 'snow-shot', command: 'C:/outils/snow-shot-mcp.exe', args: [], enabled: true },
    ];
    bridge.handlers['settings.get'] = vi.fn(async () => ({
      ok: true,
      data: { ...sampleSettingsSafe(), mcpServers: JSON.stringify(existing) },
    }));
    mount(createElement(McpPanel));
    await flush(10);
    const textarea = inputById<HTMLTextAreaElement>('mcp-servers');

    await clickButton('Insérer le modèle Hex');
    const withHex = JSON.parse(textarea.value);
    expect(withHex).toEqual([
      ...existing,
      { name: 'hex', command: 'hex', args: ['mcp'], enabled: true },
    ]);

    await clickButton('Insérer le modèle Snow Shot');
    expect(JSON.parse(textarea.value)).toEqual(withHex);
    expect(document.body.textContent).toContain('déjà présent');
  });

  it('insère MarkItDown en stdio avec la liste blanche et sans doublon', async () => {
    bridge.handlers['settings.get'] = vi.fn(async () => ({
      ok: true,
      data: {
        ...sampleSettingsSafe(),
        mcpServers: JSON.stringify([{ name: 'existant', command: 'node', args: ['serveur.js'], enabled: true }]),
      },
    }));
    mount(createElement(McpPanel));
    await flush(10);
    const textarea = inputById<HTMLTextAreaElement>('mcp-servers');

    await clickButton('Insérer le modèle MarkItDown');
    const rows = JSON.parse(textarea.value);
    expect(rows).toHaveLength(2);
    expect(rows[1]).toEqual({
      name: 'markitdown',
      command: 'markitdown-mcp',
      args: [],
      enabled: true,
      allowedTools: ['convert_to_markdown'],
    });
    expect(document.body.textContent).toContain('convert_to_markdown');
    expect(document.body.textContent).toContain('dossier autorisé');
    expect(document.body.textContent).toContain('stdio');

    await clickButton('Insérer le modèle MarkItDown');
    expect(JSON.parse(textarea.value)).toHaveLength(2);
    expect(document.body.textContent).toContain('déjà présent');
  });

  it('laisse la configuration MCP intacte si elle est invalide ou complète', async () => {
    bridge.handlers['settings.get'] = vi.fn(async () => ({
      ok: true,
      data: { ...sampleSettingsSafe(), mcpServers: '[{"name":"invalide"' },
    }));
    mount(createElement(McpPanel));
    await flush(10);
    const textarea = inputById<HTMLTextAreaElement>('mcp-servers');
    await clickButton('Insérer le modèle Hex');
    expect(textarea.value).toBe('[{"name":"invalide"');
    expect(document.body.textContent).toContain('JSON invalide');

    const full = JSON.stringify([
      { name: 'un', command: 'node' },
      { name: 'deux', command: 'node' },
      { name: 'trois', command: 'node' },
      { name: 'quatre', command: 'node' },
      { name: 'cinq', command: 'node' },
    ]);
    await setField(textarea, full);
    await clickButton('Insérer le modèle Hex');
    expect(textarea.value).toBe(full);
    expect(document.body.textContent).toContain('5 serveurs maximum');

    await setField(textarea, '{"name":"objet"}');
    await clickButton('Insérer le modèle Snow Shot');
    expect(textarea.value).toBe('{"name":"objet"}');
    expect(document.body.textContent).toContain('liste JSON de serveurs');
  });

  it('affiche l’erreur de chargement des réglages', async () => {
    bridge.handlers['settings.get'] = fail('Réglages indisponibles');
    mount(createElement(McpPanel));
    await flush(10);
    expect(document.body.textContent).toContain('Réglages indisponibles');
  });

  it('insère le modèle Playwright MCP avec ses trois profils sans nouvel outil', async () => {
    bridge.handlers['settings.get'] = vi.fn(async () => ({
      ok: true,
      data: { ...sampleSettingsSafe(), mcpServers: '[]' },
    }));
    mount(createElement(McpPanel));
    await flush(15);
    const textarea = inputById<HTMLTextAreaElement>('mcp-servers');
    const select = document.querySelector('select[aria-label="Profil Playwright MCP"]') as HTMLSelectElement | null;
    expect(select).toBeTruthy();
    expect(Array.from(select?.options || []).map((option) => option.textContent)).toEqual([
      'Lecture seule', 'Test local', 'Recette complète contrôlée',
    ]);
    expect(document.body.textContent).toContain('browser_run_code_unsafe');
    expect(document.body.textContent).toContain('browser_evaluate');
    expect(document.body.textContent).toContain('Captures');
    expect(document.body.textContent).toContain('--no-webmcp');

    await clickButton('Insérer le modèle Playwright MCP');
    const readOnly = JSON.parse(textarea.value);
    expect(readOnly).toHaveLength(1);
    expect(readOnly[0]).toMatchObject({
      name: 'playwright',
      command: 'electron/playwright-mcp-launcher.cjs',
      enabled: true,
    });
    expect(readOnly[0].args).toEqual(expect.arrayContaining([
      '--isolated', '--headless', '--no-webmcp', '--caps=testing,config',
      '--allowed-origins', 'http://127.0.0.1:*;http://localhost:*',
    ]));
    expect(readOnly[0].allowedTools).toEqual(expect.arrayContaining(['browser_snapshot', 'browser_verify_text_visible', 'browser_get_config']));
    expect(readOnly[0].allowedTools).not.toContain('browser_click');
    expect(JSON.stringify(readOnly)).not.toContain('browser_run_code_unsafe');
    expect(JSON.stringify(readOnly)).not.toContain('browser_evaluate');
    expect(JSON.stringify(readOnly)).not.toContain('browser_mouse_');
    expect(JSON.stringify(readOnly)).not.toContain('browser_webmcp_');

    const changeSelect = async (value: string) => {
      await act(async () => {
        const setter = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value')?.set;
        setter?.call(select, value);
        select?.dispatchEvent(new Event('change', { bubbles: true }));
      });
      await flush(5);
    };
    await setField(textarea, '[]');
    await changeSelect('test-local');
    await clickButton('Insérer le modèle Playwright MCP');
    const local = JSON.parse(textarea.value);
    expect(local[0].allowedTools).toEqual(expect.arrayContaining(['browser_click', 'browser_fill_form', 'browser_file_upload']));
    expect(local[0].allowedTools).not.toContain('browser_route');
    expect(local[0].allowedTools).not.toContain('browser_pdf_save');

    await setField(textarea, '[]');
    await changeSelect('recette-complete');
    await clickButton('Insérer le modèle Playwright MCP');
    const full = JSON.parse(textarea.value);
    expect(full[0].args).toEqual(expect.arrayContaining(['--caps=testing,network,pdf,config']));
    expect(full[0].allowedTools).toEqual(expect.arrayContaining(['browser_click', 'browser_route', 'browser_pdf_save']));
    expect(full[0].allowedTools).not.toContain('browser_storage_state');
    expect(full[0].allowedTools).not.toContain('browser_cookie_list');
    expect(full[0].allowedTools).not.toContain('browser_run_code_unsafe');
    expect(full[0].allowedTools).not.toContain('browser_evaluate');
    expect(document.body.textContent).toContain('toujours 62 outils');
  });
});

function sampleSettingsSafe() {
  return {
    baseUrl: 'https://api.exemple.test/v1', hasKey: true, keyHint: 'k', judgeModel: '', judgePassThreshold: 50, autoJudge: false,
    maxParallel: 2, timeoutMs: 45000, dailyCallLimit: 0, dailyTokenLimit: 0, expertMode: false,
    obsidianEnabled: false, obsidianVault: '', brainLimitMb: 500, allowedRoot: '', webEnabled: true,
    browserEnabled: false, browserAllowedDomains: '', shellEnabled: false, agentModel: '', agentMaxSteps: 8,
    contextBudgetTokens: 6000, contextControlEnabled: false, suggestionsEnabled: true, weeklyBudgetUsd: 0,
    monthlyBudgetUsd: 0, priceInputPerM: 0, priceOutputPerM: 0, evolutionEnabled: false,
    evolutionMaxCyclesPerDay: 3, notifyDesktop: true, autonomyMode: false, autonomyAllowDangerous: false,
    autonomyMaxCyclesPerDay: 2, providers: [], magnitudeBaseUrl: '', magnitudeAutoStart: true,
    hasMagnitudeKey: false, magnitudeKeyHint: '', magnitudePinnedVersion: '', scultaEnabled: false,
    scultaPrintEnabled: false, scultaUnit: 'mm', scultaPrinter: '', scultaMaterial: '', mcpServers: '[]',
    usage: { date: '2026-12-18', calls: 0, tokens: 0 }, onboardingDone: true,
  };
}

describe('GeometricMetrics', () => {
  it('rend les mesures complètes, partielles et absentes', () => {
    const html1 = renderStatic(createElement(GeometricMetrics, {
      geometric: {
        scriptFound: true, evaluated: true, unit: 'mm', watertight: true, dimensions: [10, 20.5, 30.25],
        dimensionsByPart: [{ name: 'corps', dimensions: [10, 20, 30] }, { name: 'couvercle', dimensions: null }],
        parts: [], defects: ['Défaut A'], warnings: ['Avertissement A', 'Avertissement Sculta : Défaut A'],
        error: '', targetDimensions: [10, 20, 30], dimensionError: 0.05, score: 95,
      },
    }));
    expect(html1).toContain('Étanche : oui');
    expect(html1).toContain('10 × 20.5 × 30.25 mm');
    expect(html1).toContain('Cible : 10 × 20 × 30 mm');
    expect(html1).toContain('écart 5 %');
    expect(html1).toContain('corps 10 × 20 × 30');
    expect(html1).toContain('couvercle non mesurée');
    expect(html1).toContain('Défaut A');
    expect(html1).toContain('Avertissement Sculta : Avertissement A');

    const html2 = renderStatic(createElement(GeometricMetrics, {
      compact: true,
      geometric: {
        scriptFound: true, evaluated: true, unit: 'mm', watertight: false, dimensions: null,
        dimensionsByPart: [], parts: [], defects: [], warnings: [], error: '', targetDimensions: [1, 2, 3],
        dimensionError: null, score: 0,
      },
    }));
    expect(html2).toContain('Étanche : non');
    expect(html2).toContain('Dimensions :');
    expect(html2).toContain('Défauts : 0');
    expect(html2).toContain('Cible : 1 × 2 × 3 mm');
    expect(html2).not.toContain('écart');

    const html3 = renderStatic(createElement(GeometricMetrics, {
      geometric: {
        scriptFound: false, evaluated: false, unit: 'mm', watertight: false, dimensions: [1], dimensionsByPart: null as any,
        parts: [], defects: null as any, warnings: null as any, error: 'x', targetDimensions: null, dimensionError: null, score: 0,
      },
    }));
    expect(html3).toContain('non mesuré');
    expect(html3).toContain('non mesurée');
    expect(renderStatic(createElement(GeometricMetrics, { geometric: null }))).toBe('');
  });
});

function renderStatic(element: ReactElement): string {
  const host = document.createElement('div');
  const r = createRoot(host);
  act(() => r.render(element));
  const html = host.innerHTML;
  act(() => r.unmount());
  return html;
}

describe('MemoryPanel', () => {
  it('liste, ajoute, retire et gère les erreurs', async () => {
    const notes = [
      { id: 'n1', text: 'Règle active', scope: 'projet', confidence: 0.9, sourcePath: 'C:/doc.pdf', expiresAt: '2027-01-01T00:00:00.000Z', status: 'active', createdAt: '2026-12-18T10:00:00.000Z', updatedAt: '2026-12-18T10:00:00.000Z' },
      { id: 'n2', text: 'Règle ancienne', scope: 'général', confidence: 0.4, sourcePath: '', expiresAt: '', status: 'stale', createdAt: '2026-12-18T10:00:00.000Z', updatedAt: '2026-12-18T10:00:00.000Z' },
      { id: 'n3', text: 'Règle expirée', scope: 'général', confidence: 0.7, sourcePath: '', expiresAt: '', status: 'expired', createdAt: '2026-12-18T10:00:00.000Z', updatedAt: '2026-12-18T10:00:00.000Z' },
      { id: 'n4', text: 'Statut inconnu', scope: 'général', confidence: 0.7, sourcePath: '', expiresAt: '', status: 'autre', createdAt: '2026-12-18T10:00:00.000Z', updatedAt: '2026-12-18T10:00:00.000Z' },
    ];
    const list = notes;
    bridge.handlers['projectMemory.list'] = vi.fn(async () => ({ ok: true, data: list }));
    bridge.handlers['projectMemory.add'] = vi.fn(async (input: any) => ({ ok: true, data: { id: 'n-new', ...input } }));
    bridge.handlers['projectMemory.remove'] = vi.fn(async () => ({ ok: true, data: { ok: true } }));
    mount(createElement(MemoryPanel));
    await flush(10);
    expect(document.body.textContent).toContain('Règle active');
    expect(document.body.textContent).toContain('source modifiée');
    expect(document.body.textContent).toContain('expirée');
    expect(document.body.textContent).toContain('Source : C:/doc.pdf');

    await clickButton(/Ajouter à la mémoire projet/);
    expect(document.body.textContent).toContain('Écrivez le fait ou la règle à retenir.');
    await setField(inputById('mem-text'), 'Nouveau fait');
    await setField(inputById('mem-scope'), 'projet');
    await setField(inputById('mem-confidence'), '0.9');
    await setField(inputById('mem-source'), 'C:/source.txt');
    await setField(inputById('mem-expire'), '2027-01-02T10:00');
    await clickButton(/Ajouter à la mémoire projet/);
    await flush(10);
    expect(bridge.handlers['projectMemory.add']).toHaveBeenCalledWith(expect.objectContaining({ text: 'Nouveau fait', scope: 'projet', confidence: 0.9, sourcePath: 'C:/source.txt' }));
    expect(document.body.textContent).toContain('Mémoire projet mise à jour.');

    const removeButtons = Array.from(document.querySelectorAll('button')).filter((b) => b.textContent?.includes('Retirer'));
    await click(removeButtons[0]);
    await flush(10);
    expect(bridge.handlers['projectMemory.remove']).toHaveBeenCalledWith('n1');
    expect(document.body.textContent).toContain('Note retirée de la mémoire projet.');

    bridge.handlers['projectMemory.add'] = fail('Ajout refusé');
    await setField(inputById('mem-text'), 'Autre fait');
    await clickButton(/Ajouter à la mémoire projet/);
    await flush(10);
    expect(document.body.textContent).toContain('Ajout refusé');

    bridge.handlers['projectMemory.remove'] = fail('Retrait refusé');
    await click(Array.from(document.querySelectorAll('button')).filter((b) => b.textContent?.includes('Retirer'))[0]);
    await flush(10);
    expect(document.body.textContent).toContain('Retrait refusé');

    bridge.handlers['projectMemory.list'] = vi.fn(async () => { throw new Error('Liste refusée'); });
    void list;
  });

  it('affiche l’erreur de liste au chargement', async () => {
    bridge.handlers['projectMemory.list'] = fail('Mémoire indisponible');
    mount(createElement(MemoryPanel));
    await flush(10);
    expect(document.body.textContent).toContain('Mémoire indisponible');
  });

  it('affiche et pilote la mémoire apprenante locale', async () => {
    bridge.handlers['projectMemory.list'] = vi.fn(async () => ({ ok: true, data: [] }));
    bridge.handlers['memoryBank.status'] = vi.fn(async () => ({ ok: true, data: sampleMemoryBankStatus() }));
    bridge.handlers['memoryBank.refresh'] = vi.fn(async () => ({ ok: true, data: sampleMemoryBankStatus({ memoryCount: 3 }) }));
    bridge.handlers['memoryBank.defineModel'] = vi.fn(async (payload: any) => ({
      ok: true,
      data: {
        ok: true,
        model: { id: 'model-x', name: payload.name || 'Modèle', question: payload.question, answer: '- Preuve test', sources: 1, default: false, updatedAt: '2026-12-24T10:00:00.000Z' },
        status: sampleMemoryBankStatus(),
      },
    }));
    bridge.handlers['memoryBank.reflect'] = vi.fn(async (payload: any) => ({
      ok: true,
      data: {
        bankId: 'principal', query: payload.query, answer: '## Réflexion locale\n- Observation test.',
        confidence: 0.62, evidence: [{ memoryId: 'm1', quote: 'Tâche code réussie', at: '2026-12-24T10:00:00.000Z' }],
        traits: { skepticism: 0.5, literalism: 0.5, empathy: 0.5 },
      },
    }));
    mount(createElement(MemoryPanel));
    await flush(15);
    expect(document.body.textContent).toContain('Mémoire apprenante locale');
    expect(document.body.textContent).toContain('tâches:code : 1 réussite');
    expect(document.body.textContent).toContain('« Tâche code réussie »');

    await clickButton(/Actualiser les modèles/);
    await flush(10);
    expect(bridge.handlers['memoryBank.refresh']).toHaveBeenCalled();
    expect(document.body.textContent).toContain('Modèles mentaux actualisés.');

    await setField(inputById('bank-model-name'), 'Préférences');
    await setField(inputById('bank-model-question'), 'Quelles préférences ?');
    await clickButton(/Ajouter le modèle mental/);
    await flush(10);
    expect(bridge.handlers['memoryBank.defineModel']).toHaveBeenCalledWith(expect.objectContaining({ name: 'Préférences', question: 'Quelles préférences ?' }));
    expect(document.body.textContent).toContain('Modèle mental ajouté.');

    await clickButton(/Réfléchir/);
    await flush(10);
    expect(document.body.textContent).toContain('Écrivez une question pour la réflexion locale.');
    await setField(inputById('bank-reflect'), 'Que sais-je ?');
    await clickButton(/Réfléchir/);
    await flush(10);
    expect(bridge.handlers['memoryBank.reflect']).toHaveBeenCalledWith({ query: 'Que sais-je ?' });
    expect(document.body.textContent).toContain('Réflexion locale');
    expect(document.body.textContent).toContain('Observation test.');
  });
});

describe('DocsPanel', () => {
  it('construit, cherche, lit une image et gère les validations', async () => {
    bridge.handlers['documents.stats'] = vi.fn(async () => ({ ok: true, data: { available: true, engine: 'SQLite FTS5', root: 'C:/travail', files: 2, chunks: 4, updatedAt: '2026-12-18T10:00:00.000Z' } }));
    bridge.handlers['documents.ocrStatus'] = vi.fn(async () => ({ ok: true, data: { available: true, command: 'tesseract', languages: ['fra'], hint: '' } }));
    bridge.handlers['documents.build'] = vi.fn(async () => ({ ok: true, data: { root: 'C:/travail', files: 3, chunks: 6, skipped: 1, updatedAt: '' } }));
    bridge.handlers['documents.search'] = vi.fn(async (query: string) => ({ ok: true, data: query === 'vide' ? [] : [{ path: 'doc.pdf', title: 'Rapport', chunk: 1, score: 0.9, snippet: 'Extrait utile' }] }));
    bridge.handlers['documents.ocr'] = vi.fn(async () => ({ ok: true, data: { text: 'Texte reconnu', chars: 13, truncated: false } }));
    bridge.handlers['documents.snowShotCapture'] = vi.fn(async (target: string) => ({ ok: true, data: { ok: true, target, path: 'C:/travail/Captures/snow-shot-ecran.png', relativePath: 'Captures/snow-shot-ecran.png', bytes: 67, sha256: 'a'.repeat(64), ocrAvailable: true, text: 'Texte capture', chars: 12, truncated: false, hint: '' } }));
    bridge.handlers['documents.snowShotOcr'] = vi.fn(async () => ({ ok: true, data: { path: 'C:/travail/Captures/snow-shot-ecran.png', relativePath: 'Captures/snow-shot-ecran.png', kind: 'text', engine: 'snow-shot', text: 'Texte OCR Snow Shot', chars: 19, truncated: false } }));
    mount(createElement(DocsPanel));
    await flush(10);
    expect(document.body.textContent).toContain('SQLite FTS5');
    expect(document.body.textContent).toContain('Tesseract disponible');
    await clickButton(/Construire l’index/);
    await flush(10);
    expect(document.body.textContent).toContain('Index construit : 3 document(s), 6 fragment(s), 1 ignoré(s).');

    await clickButton(/Chercher/);
    expect(document.body.textContent).toContain('Écrivez une recherche.');
    const searchInput = document.querySelector('input[aria-label="Recherche documentaire"]') as HTMLInputElement;
    await setField(searchInput, 'rapport');
    await clickButton(/Chercher/);
    await flush(10);
    expect(document.body.textContent).toContain('Rapport');
    expect(document.body.textContent).toContain('Extrait utile');
    await setField(searchInput, 'vide');
    await act(async () => {
      searchInput.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    });
    await flush(10);
    expect(document.body.textContent).toContain('Aucun résultat');

    await clickButton(/Lire l’image/);
    expect(document.body.textContent).toContain('Indiquez le chemin d’une image');
    await setField(inputById('ocr-path'), 'scan.png');
    await clickButton(/Lire l’image/);
    await flush(10);
    expect(document.body.textContent).toContain('Texte reconnu');
    expect(bridge.handlers['documents.ocr']).toHaveBeenCalledWith('scan.png');

    await setField(inputById('snow-target'), 'focused_window');
    await clickButton(/Capturer avec Snow Shot/);
    await flush(10);
    expect(bridge.handlers['documents.snowShotCapture']).toHaveBeenCalledWith('focused_window');
    expect(inputById<HTMLInputElement>('ocr-path').value).toBe('Captures/snow-shot-ecran.png');
    expect(document.body.textContent).toContain('Texte capture');
    expect(document.body.textContent).toContain('Capture Snow Shot enregistrée');

    await clickButton(/OCR avec Snow Shot/);
    await flush(10);
    expect(bridge.handlers['documents.snowShotOcr']).toHaveBeenCalledWith('Captures/snow-shot-ecran.png', 'text');
    expect(document.body.textContent).toContain('Texte OCR Snow Shot');
    expect(document.body.textContent).toContain('OCR local Snow Shot terminé.');

    bridge.handlers['documents.snowShotCapture'] = fail('Snow Shot indisponible');
    await clickButton(/Capturer avec Snow Shot/);
    await flush(10);
    expect(document.body.textContent).toContain('Snow Shot indisponible');
    bridge.handlers['documents.snowShotOcr'] = fail('OCR Snow Shot refusé');
    await clickButton(/OCR avec Snow Shot/);
    await flush(10);
    expect(document.body.textContent).toContain('OCR Snow Shot refusé');
  });

  it('gère les erreurs et l’absence d’OCR ou de date', async () => {
    bridge.handlers['documents.stats'] = vi.fn(async () => ({ ok: true, data: { available: false, engine: 'JSON', root: '', files: 0, chunks: 0, updatedAt: '' } }));
    bridge.handlers['documents.ocrStatus'] = vi.fn(async () => ({ ok: true, data: { available: false, command: '', languages: [], hint: 'Installez Tesseract' } }));
    bridge.handlers['documents.build'] = fail('Index impossible');
    bridge.handlers['documents.search'] = fail('Recherche impossible');
    bridge.handlers['documents.ocr'] = vi.fn(async () => ({ ok: true, data: { text: '', chars: 0, truncated: false } }));
    mount(createElement(DocsPanel));
    await flush(10);
    expect(document.body.textContent).toContain('jamais construit');
    expect(document.body.textContent).toContain('Installez Tesseract');
    expect((buttonByText(/Lire l’image/) as HTMLButtonElement).disabled).toBe(true);
    await clickButton(/Construire l’index/);
    await flush(10);
    expect(document.body.textContent).toContain('Index impossible');
    const searchInput = document.querySelector('input[aria-label="Recherche documentaire"]') as HTMLInputElement;
    await setField(searchInput, 'test');
    await clickButton(/Chercher/);
    await flush(10);
    expect(document.body.textContent).toContain('Recherche impossible');

    bridge.handlers['documents.ocrStatus'] = vi.fn(async () => ({ ok: true, data: { available: true, command: 'tesseract', languages: [], hint: '' } }));
    bridge.handlers['documents.ocr'] = vi.fn(async () => ({ ok: true, data: { text: '', chars: 0, truncated: false } }));
    if (root) act(() => root?.unmount());
    if (container) container.remove();
    root = null; container = null;
    mount(createElement(DocsPanel));
    await flush(10);
    await setField(inputById('ocr-path'), 'vide.png');
    await clickButton(/Lire l’image/);
    await flush(10);
    expect(document.body.textContent).toContain('(aucun texte détecté)');

    bridge.handlers['documents.stats'] = fail('Stats indisponibles');
    if (root) act(() => root?.unmount());
    if (container) (container as unknown as HTMLElement).remove();
    root = null; container = null;
    mount(createElement(DocsPanel));
    await flush(10);
    expect(document.body.textContent).toContain('Stats indisponibles');
  });
});

describe('SchedulePanel', () => {
  it('crée, bascule et supprime des tâches de tous types', async () => {
    const tasks = [
      { id: 't1', title: 'Quotidien', prompt: 'Résume le dossier', type: 'daily', time: '09:00', days: [1], intervalMinutes: 60, at: '', autonomous: true, model: '', enabled: true, nextRunAt: '2026-12-19T09:00:00.000Z', lastRunAt: '2026-12-18T09:00:00.000Z', lastStatus: 'ok', lastResult: 'Résumé fait' },
      { id: 't2', title: 'Intervalle', prompt: 'Surveille', type: 'interval', time: '09:00', days: [1], intervalMinutes: 30, at: '', autonomous: false, model: '', enabled: false, nextRunAt: '', lastRunAt: '', lastStatus: '', lastResult: '' },
      { id: 't3', title: 'Unique', prompt: 'Rappel', type: 'once', time: '09:00', days: [1], intervalMinutes: 60, at: '2026-12-20T10:00:00.000Z', autonomous: true, model: '', enabled: true, nextRunAt: '2026-12-20T10:00:00.000Z', lastRunAt: '', lastStatus: '', lastResult: '' },
    ];
    let list = tasks;
    bridge.handlers['schedules.list'] = vi.fn(async () => ({ ok: true, data: list }));
    bridge.handlers['schedules.create'] = vi.fn(async () => ({ ok: true, data: tasks[0] }));
    bridge.handlers['schedules.toggle'] = vi.fn(async () => ({ ok: true, data: { ...tasks[0], enabled: false } }));
    bridge.handlers['schedules.remove'] = vi.fn(async () => ({ ok: true, data: { ok: true } }));
    mount(createElement(SchedulePanel));
    await flush(10);
    expect(document.body.textContent).toContain('Quotidien');
    expect(document.body.textContent).toContain('Intervalle');
    expect(document.body.textContent).toContain('30 min');
    expect(document.body.textContent).toContain('Résumé fait');
    expect(document.body.textContent).toContain('désactivée');

    await clickButton(/Ajouter la tâche/);
    expect(document.body.textContent).toContain('Écrivez la demande de la tâche planifiée.');
    await setField(inputById('sched-title'), 'Ma tâche');
    await setField(inputById('sched-prompt'), 'Fais quelque chose');
    await setField(inputById('sched-model'), 'modele-a');
    await setField(inputById('sched-type'), 'weekly');
    expect(document.getElementById('sched-days')).not.toBeNull();
    await setField(inputById('sched-days'), '1,3,5');
    await setField(inputById('sched-time'), '10:30');
    await setField(inputById('sched-type'), 'interval');
    await setField(inputById('sched-interval'), '15');
    await setField(inputById('sched-type'), 'once');
    await setField(inputById('sched-at'), '2026-12-21T08:00');
    await clickButton(/Ajouter la tâche/);
    await flush(10);
    expect(bridge.handlers['schedules.create']).toHaveBeenCalledWith(expect.objectContaining({ title: 'Ma tâche', prompt: 'Fais quelque chose', type: 'once', model: 'modele-a' }));
    expect(document.body.textContent).toContain('Tâche planifiée ajoutée.');

    await clickButton(/Désactiver/);
    await flush(10);
    expect(bridge.handlers['schedules.toggle']).toHaveBeenCalledWith('t1', false);
    await click(Array.from(document.querySelectorAll('button')).filter((b) => b.textContent?.includes('Supprimer'))[0]);
    await flush(10);
    expect(bridge.handlers['schedules.remove']).toHaveBeenCalledWith('t1');
    expect(document.body.textContent).toContain('Tâche planifiée supprimée.');
    await clickButton(/Activer/);
    await flush(10);
    expect(bridge.handlers['schedules.toggle']).toHaveBeenCalledWith('t2', true);
    list = [];
  });

  it('gère les erreurs et les jours invalides', async () => {
    bridge.handlers['schedules.list'] = fail('Planning indisponible');
    mount(createElement(SchedulePanel));
    await flush(10);
    expect(document.body.textContent).toContain('Planning indisponible');
    bridge.handlers['schedules.create'] = fail('Création refusée');
    await setField(inputById('sched-title'), 'Test');
    await setField(inputById('sched-prompt'), 'Demande');
    await setField(inputById('sched-type'), 'weekly');
    await setField(inputById('sched-days'), 'abc');
    await clickButton(/Ajouter la tâche/);
    await flush(10);
    expect(document.body.textContent).toContain('Création refusée');
  });
});
