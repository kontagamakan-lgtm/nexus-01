// @vitest-environment jsdom
/* eslint-disable @typescript-eslint/no-explicit-any */
import { act, createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import ToastProvider from '../src/components/Toast';
import Chat from '../src/pages/Chat';
import { installUiBridge, sampleSettings, sampleStats, type UiBridge } from './helpers/ui-bridge';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const ok = (data: any) => ({ ok: true, data });

let bridge: UiBridge;
let root: Root | null = null;
let container: HTMLDivElement | null = null;

beforeEach(() => {
  window.localStorage.clear();
  bridge = installUiBridge();
  bridge.install();
  Element.prototype.scrollIntoView = vi.fn();
});

afterEach(() => {
  if (root && container) {
    act(() => root?.unmount());
    container.remove();
  }
  root = null;
  container = null;
  document.body.innerHTML = '';
  window.localStorage.clear();
  vi.restoreAllMocks();
});

function mount() {
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
  act(() => {
    root?.render(
      createElement(MemoryRouter, null, createElement(ToastProvider, null, createElement(Chat))),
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

async function type(el: HTMLTextAreaElement, value: string) {
  const setter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')?.set;
  await act(async () => {
    if (setter) setter.call(el, value);
    else el.value = value;
    el.dispatchEvent(new Event('input', { bubbles: true }));
  });
}

async function choose(el: HTMLSelectElement, value: string) {
  const setter = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value')?.set;
  await act(async () => {
    if (setter) setter.call(el, value);
    else el.value = value;
    el.dispatchEvent(new Event('change', { bubbles: true }));
  });
  await flush(15);
}

const activePanel = () => {
  const panel = document.querySelector('[role="tabpanel"]:not([hidden])') as HTMLElement | null;
  if (!panel) throw new Error('Panneau de conversation actif introuvable.');
  return panel;
};

const tabButtons = () => Array.from(document.querySelectorAll('[role="tab"]')) as HTMLButtonElement[];

describe('Chat : plusieurs conversations ouvertes', () => {
  it('garde deux chats séparés, leurs brouillons et leurs envois en parallèle', async () => {
    const histories: Record<string, any[]> = { main: [] };
    const sent: { content: string; conversationId?: string; options: any }[] = [];
    bridge.handlers['stats.get'] = vi.fn(async () =>
      ok(sampleStats({ settings: sampleSettings({ scultaEnabled: true, maxParallel: 2 }) })),
    );
    bridge.handlers['chat.conversations'] = vi.fn(async () => ok([]));
    bridge.handlers['chat.list'] = vi.fn(async (options: any) =>
      ok([...(histories[options?.conversationId || 'main'] || [])]),
    );
    bridge.handlers['chat.send'] = vi.fn(async (content: string, _runId: string, options: any) => {
      const id = options?.conversationId || 'main';
      sent.push({ content, conversationId: options?.conversationId, options });
      histories[id] = [
        ...(histories[id] || []),
        { id: `u-${id}`, role: 'user', content, created_at: '2026-12-24T10:00:00.000Z' },
        { id: `a-${id}`, role: 'agent', content: `Réponse de ${id}`, created_at: '2026-12-24T10:01:00.000Z' },
      ];
      return ok({ stopped: false });
    });

    mount();
    await flush(25);

    const mainInput = document.getElementById('chat-input') as HTMLTextAreaElement;
    await type(mainInput, 'Brouillon principal');
    expect(tabButtons()).toHaveLength(1);
    expect(tabButtons()[0].getAttribute('aria-selected')).toBe('true');

    await click(Array.from(document.querySelectorAll('button')).find((b) => (b.textContent || '').includes('Nouvelle conversation'))!);
    await flush(15);
    expect(tabButtons()).toHaveLength(2);
    expect(tabButtons()[1].getAttribute('aria-selected')).toBe('true');

    const secondPanel = activePanel();
    const secondInput = secondPanel.querySelector('textarea') as HTMLTextAreaElement;
    expect(secondInput.id).toMatch(/^chat-input-conv-/);
    expect(secondInput.value).toBe('');
    await type(secondInput, 'Bonjour second chat');
    await click(secondPanel.querySelector('[aria-label="Envoyer le message"]')!);
    await flush(20);

    expect(sent).toHaveLength(1);
    expect(sent[0].content).toBe('Bonjour second chat');
    expect(sent[0].conversationId).toMatch(/^conv-/);
    expect(secondPanel.textContent).toContain(`Réponse de ${sent[0].conversationId}`);

    await click(tabButtons()[0]);
    expect(activePanel().textContent).toContain('Brouillon principal');
    expect(document.getElementById('chat-input')).toBe(mainInput);
    await type(mainInput, 'Bonjour principal');
    await click(activePanel().querySelector('[aria-label="Envoyer le message"]')!);
    await flush(20);

    expect(sent).toHaveLength(2);
    expect(sent[1].content).toBe('Bonjour principal');
    expect(sent[1].conversationId).toBeUndefined();
    expect(sent[1].options).toEqual({ comparison3d: false });
    expect(activePanel().textContent).toContain('Réponse de main');
    expect(document.body.textContent).not.toContain('Réponse de mainRéponse de conv');

    await click(tabButtons()[1]);
    const closeButton = tabButtons()[1].parentElement?.querySelector('[aria-label^="Fermer l’onglet"]');
    await click(closeButton!);
    expect(tabButtons()).toHaveLength(1);
    expect(activePanel().textContent).toContain('Réponse de main');
  });

  it('n’ouvre pas tous les anciens chats au démarrage et permet de rouvrir une conversation', async () => {
    const histories: Record<string, any[]> = {
      main: [{ id: 'u-main', role: 'user', content: 'Message principal', created_at: '2026-12-24T10:00:00.000Z' }],
      'conv-ancienne': [{ id: 'u-ancienne', role: 'user', content: 'Message ancien', created_at: '2026-12-23T10:00:00.000Z' }],
      'conv-autre': [{ id: 'u-autre', role: 'user', content: 'Message autre', created_at: '2026-12-22T10:00:00.000Z' }],
    };
    bridge.handlers['chat.conversations'] = vi.fn(async () =>
      ok([
        { id: 'main', title: 'Conversation principale', updatedAt: '2026-12-24T10:00:00.000Z', messageCount: 2 },
        { id: 'conv-ancienne', title: 'Ancienne conversation', updatedAt: '2026-12-23T10:00:00.000Z', messageCount: 4 },
        { id: 'conv-autre', title: 'Autre ancienne', updatedAt: '2026-12-22T10:00:00.000Z', messageCount: 2 },
      ]),
    );
    bridge.handlers['chat.list'] = vi.fn(async (options: any) =>
      ok([...(histories[options?.conversationId || 'main'] || [])]),
    );

    const scope = mount();
    await flush(25);

    expect(tabButtons()).toHaveLength(1);
    expect(tabButtons()[0].getAttribute('aria-selected')).toBe('true');
    expect(bridge.calls.some((call) => call.method === 'list' && call.args[0]?.conversationId === 'conv-ancienne')).toBe(false);
    expect(scope.querySelector('#chat-panel-conv-ancienne')).toBeNull();

    const select = scope.querySelector<HTMLSelectElement>('#chat-open-conversation');
    expect(select).toBeTruthy();
    expect(select?.disabled).toBe(false);
    expect(Array.from(select?.options || []).map((option) => option.textContent).join(' | ')).toContain('Ancienne conversation');

    await choose(select!, 'conv-ancienne');
    expect(tabButtons()).toHaveLength(2);
    expect(tabButtons()[1].getAttribute('aria-selected')).toBe('true');
    expect(activePanel().textContent).toContain('Message ancien');
    expect(document.getElementById('chat-panel-conv-autre')).toBeNull();
    expect(JSON.parse(window.localStorage.getItem('nexus:chat-open-tabs') || '[]').map((row: any) => row.id)).toEqual([
      'conv-ancienne',
    ]);
  });

  it('archive une conversation puis la désarchive depuis le sélecteur', async () => {
    const histories: Record<string, any[]> = {
      main: [{ id: 'u-main', role: 'user', content: 'Message principal', created_at: '2026-12-24T10:00:00.000Z' }],
      'conv-a': [{ id: 'u-a', role: 'user', content: 'Message archivé', created_at: '2026-12-23T10:00:00.000Z' }],
    };
    bridge.handlers['chat.conversations'] = vi.fn(async () =>
      ok([
        { id: 'main', title: 'Conversation principale', updatedAt: '2026-12-24T10:00:00.000Z', messageCount: 1, archived: false },
        { id: 'conv-a', title: 'À archiver', updatedAt: '2026-12-23T10:00:00.000Z', messageCount: 1, archived: false },
      ]),
    );
    bridge.handlers['chat.list'] = vi.fn(async (options: any) =>
      ok([...(histories[options?.conversationId || 'main'] || [])]),
    );
    bridge.handlers['chat.archive'] = vi.fn(async () => ok({ ok: true, archived: true }));
    bridge.handlers['chat.unarchive'] = vi.fn(async () => ok({ ok: true, archived: false }));

    const scope = mount();
    await flush(25);

    const openSelect = scope.querySelector<HTMLSelectElement>('#chat-open-conversation');
    await choose(openSelect!, 'conv-a');
    expect(tabButtons()).toHaveLength(2);
    const archiveButton = tabButtons()[1].parentElement?.querySelector<HTMLButtonElement>(
      '[aria-label^="Archiver la conversation"]',
    );
    expect(archiveButton).toBeTruthy();
    await click(archiveButton!);
    await flush(15);

    expect(bridge.handlers['chat.archive']).toHaveBeenCalledWith({ conversationId: 'conv-a' });
    expect(tabButtons()).toHaveLength(1);
    expect(scope.querySelector('#chat-panel-conv-a')).toBeNull();
    const archivedSelect = scope.querySelector<HTMLSelectElement>('#chat-restore-conversation');
    expect(archivedSelect).toBeTruthy();
    expect(Array.from(archivedSelect?.options || []).map((option) => option.textContent).join(' | ')).toContain('À archiver');

    await choose(archivedSelect!, 'conv-a');
    await flush(15);
    expect(bridge.handlers['chat.unarchive']).toHaveBeenCalledWith({ conversationId: 'conv-a' });
    expect(tabButtons()).toHaveLength(2);
    expect(tabButtons()[1].getAttribute('aria-selected')).toBe('true');
    expect(activePanel().textContent).toContain('Message archivé');
    expect(scope.querySelector('#chat-restore-conversation')).toBeNull();
  });
});
