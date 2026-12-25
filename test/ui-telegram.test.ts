// @vitest-environment jsdom
/* eslint-disable @typescript-eslint/no-explicit-any */
import { act, createElement, type ReactElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import ToastProvider from '../src/components/Toast';
import BrainSettings from '../src/components/BrainSettings';
import {
  installUiBridge,
  sampleMemoryStatus,
  sampleTelegramStatus,
  type UiBridge,
} from './helpers/ui-bridge';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const ok = (data: any) => ({ ok: true, data });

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
    root?.render(createElement(MemoryRouter, null, createElement(ToastProvider, null, element)));
  });
  return container;
}

async function flush(ms = 15) {
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, ms));
  });
}

function buttonByText(label: string | RegExp, scope: ParentNode = document): HTMLButtonElement {
  const found = Array.from(scope.querySelectorAll('button')).find((item) => {
    const text = (item.textContent || '').replace(/\s+/g, ' ').trim();
    return typeof label === 'string' ? text === label : label.test(text);
  });
  if (!found) throw new Error(`Bouton introuvable : ${String(label)}`);
  return found as HTMLButtonElement;
}

async function click(el: Element) {
  await act(async () => {
    (el as HTMLElement).click();
  });
  await flush(8);
}

async function setSelect(el: HTMLSelectElement, value: string) {
  const setter = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value')?.set;
  await act(async () => {
    if (setter) setter.call(el, value);
    else el.value = value;
    el.dispatchEvent(new Event('change', { bubbles: true }));
  });
}

async function setField(el: HTMLInputElement, value: string) {
  const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set;
  await act(async () => {
    if (setter) setter.call(el, value);
    else el.value = value;
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
  });
}

function field(id: string): HTMLInputElement {
  const found = document.getElementById(id) as HTMLInputElement | null;
  if (!found) throw new Error(`Champ introuvable : ${id}`);
  return found;
}

describe('Paramètres du cerveau : synchronisation Telegram', () => {
  it('connecte avec code et 2FA, enregistre le canal, synchronise puis se déconnecte', async () => {
    let telegramState = sampleTelegramStatus();
    const calls: Record<string, any> = {};
    bridge.handlers['memory.status'] = vi.fn(async () => ok(sampleMemoryStatus({ enabled: true })));
    bridge.handlers['telegram.status'] = vi.fn(async () => ok(telegramState));
    bridge.handlers['telegram.loginStart'] = vi.fn(async (payload: any) => {
      calls.loginStart = payload;
      return ok({ codeSent: true, isCodeViaApp: true, codeLength: 5 });
    });
    bridge.handlers['telegram.loginCode'] = vi.fn(async (payload: any) => {
      calls.loginCode = payload;
      if (!payload.password) return ok({ ok: false, needPassword: true, hint: 'Mon chien' });
      telegramState = sampleTelegramStatus({
        loggedIn: true,
        hasCredentials: true,
        accountName: '@moi',
        pending: false,
      });
      return ok({ ok: true, status: telegramState });
    });
    bridge.handlers['telegram.save'] = vi.fn(async (payload: any) => {
      calls.save = payload;
      telegramState = {
        ...telegramState,
        configured: true,
        channel: payload.channel,
        folder: payload.folder,
      };
      return ok(telegramState);
    });
    bridge.handlers['telegram.sync'] = vi.fn(async (payload: any) => {
      calls.sync = payload;
      return ok({
        ok: true,
        downloaded: 2,
        skipped: 1,
        bytes: 2048,
        lastMessageId: 12,
        folder: '03_Telegram',
        warnings: ['Format ignoré : photo.png.'],
        failed: [],
      });
    });
    bridge.handlers['telegram.logout'] = vi.fn(async () => {
      telegramState = sampleTelegramStatus();
      return ok(telegramState);
    });

    mount(createElement(BrainSettings));
    await flush();
    expect(container?.textContent).toContain('Telegram vers le cerveau');
    expect(container?.textContent).toContain('Non connecté');

    await setField(field('telegram-api-id'), '12345');
    await setField(field('telegram-api-hash'), 'abcdef0123456789abcdef0123456789');
    await setField(field('telegram-phone'), '+213555123456');
    await click(buttonByText('Envoyer le code Telegram'));
    expect(calls.loginStart).toEqual({
      apiId: 12345,
      apiHash: 'abcdef0123456789abcdef0123456789',
      phone: '+213555123456',
    });
    await setField(field('telegram-code'), '12345');
    await click(buttonByText('Valider le code Telegram'));
    expect(calls.loginCode).toEqual({ code: '12345' });
    expect(container?.textContent).toContain('Ce compte demande le mot de passe 2FA.');
    expect(container?.textContent).toContain('Indice 2FA : Mon chien');

    await setField(field('telegram-password'), 'bon');
    await click(buttonByText('Valider le code Telegram'));
    expect(calls.loginCode).toEqual({ code: '12345', password: 'bon' });
    expect(container?.textContent).toContain('Connecté : @moi');

    await setField(field('telegram-channel'), '@mon_canal');
    await setField(field('telegram-folder'), '03_Telegram/notes');
    expect(field('telegram-auto-sync')).toBeTruthy();
    expect(document.getElementById('telegram-auto-interval')).toBeNull();
    await setSelect(field('telegram-auto-sync') as unknown as HTMLSelectElement, 'interval');
    expect(field('telegram-auto-interval')).toBeTruthy();
    await setField(field('telegram-auto-interval'), '30');
    await click(buttonByText('Enregistrer les réglages Telegram'));
    expect(calls.save).toEqual({
      channel: '@mon_canal',
      folder: '03_Telegram/notes',
      autoSync: 'interval',
      autoSyncInterval: 30,
    });
    expect(buttonByText('Synchroniser Telegram').disabled).toBe(false);

    await click(buttonByText('Synchroniser Telegram'));
    expect(calls.sync).toEqual({});
    expect(container?.textContent).toContain('2 fichier(s) téléchargé(s), 1 ignoré(s)');
    expect(container?.textContent).toContain('Format ignoré : photo.png.');

    await click(buttonByText('Se déconnecter de Telegram'));
    expect(bridge.handlers['telegram.logout']).toHaveBeenCalled();
    expect(container?.textContent).toContain('Non connecté');
  });

  it('affiche le mode automatique enregistré et masque l’intervalle hors mode régulier', async () => {
    bridge.handlers['telegram.status'] = vi.fn(async () =>
      ok(
        sampleTelegramStatus({
          loggedIn: true,
          hasCredentials: true,
          configured: true,
          accountName: '@moi',
          channel: '@mon_canal',
          autoSync: 'startup',
          autoSyncInterval: 45,
        }),
      ),
    );
    mount(createElement(BrainSettings));
    await flush();
    const select = field('telegram-auto-sync') as unknown as HTMLSelectElement;
    expect(select.value).toBe('startup');
    expect(document.getElementById('telegram-auto-interval')).toBeNull();
    await setSelect(select, 'interval');
    expect(field('telegram-auto-interval').value).toBe('45');
  });

  it('ignore définitivement les fichiers en échec puis relance la synchronisation', async () => {
    let syncCount = 0;
    const calls: Record<string, any> = {};
    bridge.handlers['memory.status'] = vi.fn(async () => ok(sampleMemoryStatus({ enabled: true })));
    bridge.handlers['telegram.status'] = vi.fn(async () =>
      ok(
        sampleTelegramStatus({
          loggedIn: true,
          hasCredentials: true,
          configured: true,
          accountName: '@moi',
          channel: '@mon_canal',
          lastMessageId: 1,
        }),
      ),
    );
    bridge.handlers['telegram.sync'] = vi.fn(async (payload: any) => {
      calls.sync = payload;
      syncCount += 1;
      if (syncCount === 1) {
        return ok({
          ok: true,
          downloaded: 1,
          skipped: 0,
          bytes: 1024,
          lastMessageId: 1,
          folder: '03_Telegram',
          warnings: ['Téléchargement impossible : bloque.md. Sera réessayé à la prochaine synchronisation.'],
          failed: [{ id: 2, name: 'bloque.md' }],
        });
      }
      return ok({
        ok: true,
        downloaded: 1,
        skipped: 0,
        bytes: 1024,
        lastMessageId: 3,
        folder: '03_Telegram',
        warnings: ['Fichier ignoré définitivement : bloque.md.'],
        failed: [],
      });
    });
    bridge.handlers['telegram.ignore'] = vi.fn(async (payload: any) => {
      calls.ignore = payload;
      return ok({ ok: true, ignored: 1, status: sampleTelegramStatus({ loggedIn: true, channel: '@mon_canal' }) });
    });
    mount(createElement(BrainSettings));
    await flush();
    await click(buttonByText('Synchroniser Telegram'));
    expect(container?.textContent).toContain('En échec : bloque.md');
    await click(buttonByText('Ignorer définitivement'));
    expect(calls.ignore).toEqual({ ids: [2] });
    expect(syncCount).toBe(2);
    expect(container?.textContent).toContain('1 fichier(s) ignoré(s) définitivement.');
    expect(container?.textContent).not.toContain('En échec :');
  });

  it('désactive la synchronisation si le cerveau Obsidian est désactivé', async () => {
    bridge.handlers['memory.status'] = vi.fn(async () => ok(sampleMemoryStatus({ enabled: false })));
    bridge.handlers['telegram.status'] = vi.fn(async () =>
      ok(
        sampleTelegramStatus({
          loggedIn: true,
          hasCredentials: true,
          configured: true,
          accountName: '@moi',
          channel: '@mon_canal',
        }),
      ),
    );
    mount(createElement(BrainSettings));
    await flush();
    expect(container?.textContent).toContain('Activez d’abord le cerveau Obsidian pour synchroniser.');
    expect(buttonByText('Synchroniser Telegram').disabled).toBe(true);
    expect(buttonByText('Se déconnecter de Telegram').disabled).toBe(false);
  });
});
