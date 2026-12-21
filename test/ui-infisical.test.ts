// @vitest-environment jsdom
/* eslint-disable @typescript-eslint/no-explicit-any */
import { act, createElement, type ReactElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import ToastProvider from '../src/components/Toast';
import ReviewPanel from '../src/components/agent/ReviewPanel';
import McpPanel from '../src/components/McpPanel';
import Settings from '../src/pages/Settings';
import Models from '../src/pages/Models';
import {
  installUiBridge,
  sampleInfisicalPack,
  sampleInfisicalStatus,
  sampleInfisicalSync,
  sampleModels,
  type UiBridge,
} from './helpers/ui-bridge';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let bridge: UiBridge;
let root: Root | null = null;
let container: HTMLDivElement | null = null;

beforeEach(() => {
  bridge = installUiBridge();
  bridge.install();
  Element.prototype.scrollIntoView = vi.fn();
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

function mount(element: ReactElement) {
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
  act(() => {
    root?.render(
      createElement(MemoryRouter, null, createElement(ToastProvider, null, element)),
    );
  });
  return container;
}

async function flush(ms = 15) {
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, ms));
  });
}

async function click(el: Element) {
  await act(async () => {
    (el as HTMLElement).click();
  });
  await flush(8);
}

function buttonByText(label: string | RegExp, scope: ParentNode = document): HTMLButtonElement {
  const found = Array.from(scope.querySelectorAll('button')).find((item) => {
    const text = (item.textContent || '').replace(/\s+/g, ' ').trim();
    return typeof label === 'string' ? text === label : label.test(text);
  });
  if (!found) throw new Error(`Bouton introuvable : ${String(label)}`);
  return found as HTMLButtonElement;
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

const emptyCatalog = (attribution: string) => ({
  license: 'MIT',
  attribution,
  manifestStatus: { ok: true, problems: [], checked: 0, total: 0 },
  items: [],
  limits: { maxSkills: 80, maxCommands: 80, maxSkillChars: 12000, maxCommandChars: 14000, maxImportItems: 20 },
});

describe('Infisical dans l’interface', () => {
  it('affiche le pack Infisical dans la Revue et importe sa sélection', async () => {
    bridge.handlers['skillReview.analyze'] = vi.fn(async () => ({
      ok: true,
      data: { generatedAt: '', items: [], counts: { keep: 0, improve: 0, merge: 0, archive: 0 }, summary: 'Aucune compétence ou commande active.' },
    }));
    for (const key of ['ecc.list', 'enquete.list', 'aas.list', 'design.list', 'stickman.list', 'uiux.list', 'playwrightPack.list', 'publicApis.list']) {
      bridge.handlers[key] = vi.fn(async () => ({ ok: true, data: emptyCatalog('Autre pack') }));
    }
    const catalog = sampleInfisicalPack();
    catalog.items = [
      ...catalog.items,
      { id: 'skill:infisical-agent', kind: 'skill', name: 'infisical-agent', title: 'Agent Infisical', description: 'Agent YAML.', chars: 1000, maxChars: 12000, valid: true, error: '', findings: [] },
      { id: 'command:infisical-diagnostic', kind: 'command', name: 'infisical-diagnostic', title: '/infisical-diagnostic', description: 'Diagnostic.', chars: 700, maxChars: 14000, valid: true, error: '', findings: [] },
    ];
    bridge.handlers['infisicalPack.list'] = vi.fn(async () => ({ ok: true, data: catalog }));
    const importMock = vi.fn(async (ids: string[]) => ({
      ok: true,
      data: { imported: ids.map((id) => ({ name: id.split(':')[1] })), skipped: [], errors: [], attribution: 'infisical' },
    }));
    bridge.handlers['infisicalPack.importItems'] = importMock;

    mount(createElement(ReviewPanel));
    await flush(20);

    const text = document.body.textContent || '';
    expect(text).toContain('Pack Infisical (4)');
    expect(text).toContain('Pack Infisical : Distillé depuis Infisical/ai-skills, licence MIT.');
    expect(text).toContain('Pack Infisical · compétence');
    expect(text).toContain('Pack Infisical · commande');
    expect(text).toContain('/infisical-plan');
    expect(text).toContain('/infisical-diagnostic');

    const planBox = Array.from(document.querySelectorAll('input[type="checkbox"]')).find((el) =>
      el.getAttribute('aria-label') === 'Sélectionner /infisical-plan',
    ) as HTMLInputElement;
    expect(planBox).toBeTruthy();
    await click(planBox);
    await click(buttonByText(/Importer la sélection \(1\)/));
    await flush(10);
    expect(importMock).toHaveBeenCalledTimes(1);
    expect(importMock.mock.calls[0]?.[0]).toEqual(['command:infisical-plan']);
    expect(document.body.textContent).toContain('infisical-plan : importé');
  });

  it('configure Infisical dans Paramètres et liste seulement les noms de secrets', async () => {
    const status = sampleInfisicalStatus({ configured: false, projectId: '', selectedSecrets: [] });
    bridge.handlers['infisical.status'] = vi.fn(async () => ({ ok: true, data: status }));
    const namesMock = vi.fn(async (payload: any) => {
      void payload;
      return {
        ok: true,
        data: { names: ['CLE_API_A', 'CLE_API_B'], count: 2, mode: 'cli', projectId: 'projet-demo', environment: 'dev', secretPath: '/' },
      };
    });
    bridge.handlers['infisical.names'] = namesMock;
    const saveMock = vi.fn(async (payload: any) => ({
      ok: true,
      data: sampleInfisicalStatus({ ...payload, configured: true, clientIdHint: '••••1234' }),
    }));
    bridge.handlers['infisical.save'] = saveMock;

    mount(createElement(Settings));
    await flush(30);

    const text = document.body.textContent || '';
    expect(text).toContain('Infisical (synchronisation manuelle)');
    expect(text).toContain('infisical.json');
    expect(text).toContain('Aucune configuration Infisical enregistrée.');
    const project = document.getElementById('infisical-project') as HTMLInputElement;
    expect(project).toBeTruthy();
    await setField(project, 'projet-demo');
    await setField(document.getElementById('infisical-env') as HTMLInputElement, 'prod');
    await setField(document.getElementById('infisical-path') as HTMLInputElement, '/app');
    await setField(document.getElementById('infisical-target') as HTMLInputElement, 'modele-a');
    await click(buttonByText(/Lister les noms/));
    await flush(10);
    expect(namesMock).toHaveBeenCalledTimes(1);
    expect(namesMock.mock.calls[0]?.[0]).toEqual({
      mode: 'cli', projectId: 'projet-demo', environment: 'prod', secretPath: '/app', recursive: false,
    });
    expect(document.body.textContent).toContain('2 nom(s) de secret listé(s)');
    expect(document.body.textContent).toContain('CLE_API_A');
    expect(document.body.textContent).toContain('CLE_API_B');
    const nameButton = Array.from(document.querySelectorAll('button')).find((el) => (el.textContent || '').trim() === 'CLE_API_A');
    expect(nameButton).toBeTruthy();
    await click(nameButton as HTMLButtonElement);
    expect((document.getElementById('infisical-secrets') as HTMLInputElement).value).toContain('CLE_API_A');
    await click(buttonByText(/Enregistrer Infisical/));
    await flush(10);
    expect(saveMock).toHaveBeenCalledTimes(1);
    const payload = saveMock.mock.calls[0]?.[0];
    expect(payload).toMatchObject({
      mode: 'cli', projectId: 'projet-demo', environment: 'prod', secretPath: '/app',
      recursive: false, targetModel: 'modele-a', selectedSecrets: ['CLE_API_A'],
    });
    expect(payload).not.toHaveProperty('clientSecret');
    expect(payload).not.toHaveProperty('clientId');
  });

  it('ajoute un bouton de synchronisation Infisical dans la fenêtre de pool de clés de Modèles', async () => {
    bridge.handlers['models.list'] = vi.fn(async () => ({ ok: true, data: sampleModels() }));
    const syncMock = vi.fn(async (payload: any) => {
      void payload;
      return {
        ok: true,
        data: sampleInfisicalSync({ fetched: 3, selected: 2, added: 1, duplicates: 1, missingCount: 1, hints: ['••••9999'] }),
      };
    });
    bridge.handlers['infisical.sync'] = syncMock;

    mount(createElement(Models));
    await flush(25);

    const keysButton = document.querySelector('button[aria-label="Clés API de Alpha"]') as HTMLButtonElement;
    expect(keysButton).toBeTruthy();
    await click(keysButton);
    await flush(15);
    expect(document.body.textContent).toContain('Rotation de clés API : Alpha');
    const syncButton = buttonByText(/Synchroniser depuis Infisical/);
    expect(syncButton).toBeTruthy();
    await click(syncButton);
    await flush(15);
    expect(syncMock).toHaveBeenCalledTimes(1);
    expect(syncMock.mock.calls[0]?.[0]).toEqual({ model: 'modele-a' });
    const text = document.body.textContent || '';
    expect(text).toContain('3 récupéré(s)');
    expect(text).toContain('2 sélectionné(s)');
    expect(text).toContain('1 ajouté(s)');
    expect(text).toContain('1 doublon(s)');
    expect(text).toContain('1 nom(s) introuvable(s)');
    expect(text).toContain('Indices ajoutés (masqués) : ••••9999');
    expect(text).not.toContain('http');
  });

  it('propose le modèle MCP Infisical en lecture seule dans McpPanel', async () => {
    mount(createElement(McpPanel));
    await flush(20);
    const text = document.body.textContent || '';
    expect(text).toContain('Infisical MCP (optionnel avancé, externe, lecture seule et masqué)');
    expect(text).toContain('@infisical/mcp');
    expect(text).toContain('0.1.0');
    expect(text).toContain('Apache-2.0');
    expect(text).toContain('INFISICAL_ENABLED_TOOLS=list-projects,list-folders,list-secrets');
    expect(text).toContain('INFISICAL_MASK_SECRET_VALUES=true');
    expect(text).toContain('mcp_list_tools');
    expect(text).toContain('mcp_call_tool');
    expect(text).toContain('electron/infisical-mcp-launcher.cjs');
    await click(buttonByText(/Insérer le modèle Infisical MCP/));
    await flush(10);
    const raw = (document.getElementById('mcp-servers') as HTMLTextAreaElement).value;
    const parsed = JSON.parse(raw);
    expect(parsed).toHaveLength(1);
    expect(parsed[0]).toMatchObject({
      name: 'infisical',
      command: 'electron/infisical-mcp-launcher.cjs',
      enabled: true,
      allowedTools: ['list-projects', 'list-folders', 'list-secrets'],
    });
    expect(parsed[0].args[0]).toBe('--data-dir');
    expect(raw).not.toContain('clientSecret');
    expect(raw).not.toContain('INFISICAL_UNIVERSAL_AUTH_CLIENT_SECRET');
  });
});
