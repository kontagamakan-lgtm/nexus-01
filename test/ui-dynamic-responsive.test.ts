// @vitest-environment jsdom
/* eslint-disable @typescript-eslint/no-explicit-any */
import fs from 'node:fs';
import path from 'node:path';
import { act, createElement, type ReactElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import AgentSettings from '../src/components/AgentSettings';
import ApprovalHost from '../src/components/ApprovalHost';
import Layout from '../src/components/Layout';
import { ConfirmDialog } from '../src/components/Modal';
import StorageAlert from '../src/components/StorageAlert';
import ToastProvider from '../src/components/Toast';
import Chat from '../src/pages/Chat';
import Models from '../src/pages/Models';
import {
  installUiBridge,
  sampleModels,
  sampleSettings,
  sampleStats,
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
  document.body.style.overflow = '';
  vi.restoreAllMocks();
});

function mount(element: ReactElement): HTMLDivElement {
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
  act(() => {
    root?.render(element);
  });
  return container;
}

function rerender(element: ReactElement) {
  act(() => {
    root?.render(element);
  });
}

async function settle(ms = 15) {
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, ms));
  });
}

async function click(element: Element) {
  await act(async () => {
    (element as HTMLElement).click();
  });
}

function buttonByText(label: string | RegExp, scope: ParentNode = document): HTMLButtonElement {
  const found = Array.from(scope.querySelectorAll('button')).find((item) => {
    const text = (item.textContent || '').trim();
    return typeof label === 'string' ? text === label : label.test(text);
  });
  if (!found) throw new Error(`Bouton introuvable : ${String(label)}`);
  return found;
}

function pressKey(key: string, options: KeyboardEventInit = {}) {
  const target =
    document.activeElement instanceof HTMLElement && document.activeElement !== document.body
      ? document.activeElement
      : document.body;
  const event = new KeyboardEvent('keydown', {
    key,
    bubbles: true,
    cancelable: true,
    ...options,
  });
  act(() => {
    target.dispatchEvent(event);
  });
  return event;
}

function mountLayout(child: ReactElement = createElement('p', null, 'Page')) {
  return mount(
    createElement(
      MemoryRouter,
      { initialEntries: ['/console'] },
      createElement(Layout, null, child),
    ),
  );
}

function mountWithToast(element: ReactElement) {
  return mount(createElement(ToastProvider, null, element));
}

describe('lien d’évitement et états dynamiques du Layout', () => {
  it('déplace le focus sur le contenu principal et garde les classes petits écrans', async () => {
    const scope = mountLayout();
    await settle();

    const skip = scope.querySelector<HTMLAnchorElement>('a[href="#contenu"]');
    const main = scope.querySelector<HTMLElement>('main#contenu');
    if (!skip || !main) throw new Error('Lien ou contenu principal introuvable.');
    expect(main.tabIndex).toBe(-1);

    const clickEvent = new MouseEvent('click', { bubbles: true, cancelable: true });
    act(() => {
      skip.dispatchEvent(clickEvent);
    });
    expect(clickEvent.defaultPrevented).toBe(true);
    expect(document.activeElement).toBe(main);

    const sidebar = scope.querySelector('aside');
    expect(sidebar?.className).toContain('w-16');
    expect(sidebar?.className).toContain('lg:w-60');
    const navLabel = scope.querySelector('nav a span');
    expect(navLabel?.className).toContain('hidden');
    expect(navLabel?.className).toContain('lg:inline');
    const subtitle = scope.querySelector('header p');
    expect(subtitle?.className).toContain('hidden');
    expect(subtitle?.className).toContain('sm:block');
    expect(subtitle?.className).toContain('truncate');
    expect(scope.querySelector('header h1')?.className).toContain('truncate');
    expect(scope.querySelector('main > div')?.className).toContain('page-enter');
  });

  it('nomme les liens de navigation même sans libellé visible et déplace le focus après navigation', async () => {
    const scope = mountLayout();
    await settle();
    const navLinks = Array.from(scope.querySelectorAll<HTMLAnchorElement>('nav a[href]'));
    expect(navLinks.length).toBeGreaterThan(1);
    for (const link of navLinks) {
      expect(link.getAttribute('aria-label')).toBeTruthy();
      expect(link.getAttribute('title')).toBe(link.getAttribute('aria-label'));
    }
    expect(scope.querySelector('nav a[href="/modeles"]')?.getAttribute('aria-label')).toBe('Modèles');
    const main = scope.querySelector<HTMLElement>('main#contenu');
    const modelsLink = scope.querySelector<HTMLAnchorElement>('nav a[href="/modeles"]');
    if (!main || !modelsLink) throw new Error('Navigation ou contenu principal introuvable.');
    act(() => {
      modelsLink.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, button: 0 }));
    });
    await settle();
    expect(document.activeElement).toBe(main);
  });

  it('masque les indicateurs secondaires sur petits écrans', async () => {
    const scope = mountLayout();
    await settle();

    const gen = Array.from(scope.querySelectorAll('header span')).find((item) =>
      item.textContent?.includes('GÉN'),
    );
    const fitness = Array.from(scope.querySelectorAll('header span')).find((item) =>
      item.textContent?.includes('FITNESS'),
    );
    expect(gen).toBeTruthy();
    expect(gen?.className).toContain('hidden');
    expect(gen?.className).toContain('md:block');
    expect(fitness).toBeTruthy();
    expect(fitness?.className).toContain('hidden');
    expect(fitness?.className).toContain('lg:block');
    const shell = scope.querySelector<HTMLElement>('.pl-16');
    expect(shell?.className).toContain('lg:pl-60');
    const main = scope.querySelector<HTMLElement>('main#contenu');
    expect(main?.className).toContain('px-4');
    expect(main?.className).toContain('sm:px-8');
  });

  it('affiche NOYAU MUET puis revient à un état prêt après Réessayer', async () => {
    const statsGet = vi
      .fn()
      .mockResolvedValueOnce({
        ok: false,
        error: { code: 'TEST', message: 'Noyau injoignable' },
      })
      .mockResolvedValue({ ok: true, data: sampleStats() });
    bridge.handlers['stats.get'] = statsGet;
    const scope = mountLayout();
    await settle();

    expect(scope.textContent).toContain('NOYAU MUET');
    expect(scope.textContent).toContain('Noyau injoignable');
    expect(scope.textContent).not.toContain('PRÊT');

    await click(buttonByText('Réessayer', scope));
    await settle();
    expect(statsGet).toHaveBeenCalledTimes(2);
    expect(scope.textContent).not.toContain('NOYAU MUET');
    expect(scope.textContent).toContain('PRÊT');
    expect(scope.textContent).toContain('FITNESS');
    expect(scope.textContent).toContain('78.5 %');
  });

  it('efface NOYAU MUET et rétablit PRÊT après un rafraîchissement réussi', async () => {
    let broken = true;
    bridge.handlers['stats.get'] = vi.fn(async () =>
      broken
        ? { ok: false, error: { code: 'TEST', message: 'Noyau injoignable' } }
        : { ok: true, data: sampleStats() },
    );
    const scope = mountLayout();
    await settle();
    expect(scope.textContent).toContain('NOYAU MUET');

    broken = false;
    act(() => {
      window.dispatchEvent(new Event('nexus:refresh'));
    });
    await settle();
    expect(scope.textContent).not.toContain('NOYAU MUET');
    expect(scope.textContent).toContain('PRÊT');
  });

  it('met à jour l’avertissement sans clé après un rafraîchissement', async () => {
    let configured = false;
    bridge.handlers['stats.get'] = vi.fn(async () => ({
      ok: true,
      data: sampleStats({ settings: sampleSettings({ hasKey: configured }) }),
    }));
    const scope = mountLayout();
    await settle();

    expect(scope.textContent).toContain('SANS CLÉ');
    expect(scope.textContent).toContain('Aucune clé API');
    const settingsLink = Array.from(scope.querySelectorAll('a')).find((link) =>
      link.textContent?.includes('Ouvrir les paramètres'),
    );
    expect(settingsLink?.getAttribute('href')).toBe('/parametres');

    configured = true;
    act(() => {
      window.dispatchEvent(new Event('nexus:refresh'));
    });
    await settle();
    expect(scope.textContent).toContain('PRÊT');
    expect(scope.textContent).not.toContain('Aucune clé API');
  });
});

describe('modale : focus dynamique et petits écrans', () => {
  it('garde le focus dans ConfirmDialog quand le bouton passe à En cours…', () => {
    const trigger = document.createElement('button');
    trigger.textContent = 'Supprimer Alpha';
    document.body.appendChild(trigger);
    trigger.focus();
    const onConfirm = vi.fn();
    const onCancel = vi.fn();
    const props = {
      open: true,
      title: 'Supprimer le modèle',
      message: 'Le modèle et ses statistiques seront retirés.',
      confirmLabel: 'Supprimer',
      onConfirm,
      onCancel,
    };
    mountWithToast(createElement(ConfirmDialog, props));

    const dialog = document.querySelector<HTMLElement>('[role="dialog"]');
    if (!dialog) throw new Error('Dialogue introuvable.');
    const backdrop = dialog.parentElement;
    expect(backdrop?.className).toContain('overflow-y-auto');
    expect(backdrop?.className).toContain('p-4');
    expect(backdrop?.className).toContain('py-10');
    expect(dialog.className).toContain('w-full');
    expect(dialog.className).toContain('max-w-md');

    const close = dialog.querySelector<HTMLButtonElement>('button[aria-label="Fermer la fenêtre"]');
    if (!close) throw new Error('Bouton de fermeture introuvable.');
    expect(document.activeElement).toBe(close);
    const confirm = buttonByText('Supprimer', dialog);
    act(() => confirm.focus());
    expect(document.activeElement).toBe(confirm);

    rerender(createElement(ToastProvider, null, createElement(ConfirmDialog, { ...props, busy: true })));
    const busyButton = buttonByText('En cours…', dialog);
    expect(busyButton.disabled).toBe(true);
    expect(dialog.contains(document.activeElement)).toBe(true);
    expect(document.activeElement).not.toBe(document.body);

    const shiftTab = pressKey('Tab', { shiftKey: true });
    expect(shiftTab.defaultPrevented).toBe(true);
    expect(document.activeElement).toBe(buttonByText('Annuler', dialog));

    const tab = pressKey('Tab');
    expect(tab.defaultPrevented).toBe(true);
    expect(document.activeElement).toBe(close);

    act(() => (document.activeElement as HTMLElement).blur());
    expect(document.activeElement).toBe(document.body);
    const recover = pressKey('Tab');
    expect(recover.defaultPrevented).toBe(true);
    expect(document.activeElement).toBe(close);

    rerender(
      createElement(ToastProvider, null, createElement(ConfirmDialog, { ...props, open: false })),
    );
    expect(document.querySelector('[role="dialog"]')).toBeNull();
    expect(document.body.style.overflow).toBe('');
    expect(document.activeElement).toBe(trigger);
  });
});

describe('ApprovalHost : clavier, focus et scroll', () => {
  const firstRequest = {
    id: 'a1',
    runId: 'r1',
    tool: 'fs_write_text',
    description: 'Écrire un fichier',
    scope: 'files',
    effect: 'write',
    risk: 'danger',
    argsPreview: '{"path":"a.txt"}',
  };

  function request(id: string, tool = 'fs_list') {
    return {
      id,
      tool,
      description: 'Lister un dossier',
      scope: 'files',
      effect: 'read',
      risk: 'low',
      argsPreview: '',
    };
  }

  it('place le focus sur Refuser, piège Tab, verrouille le scroll et restaure le focus', async () => {
    const trigger = document.createElement('button');
    trigger.textContent = 'Ouvrir l’approbation';
    document.body.appendChild(trigger);
    trigger.focus();
    bridge.handlers['approval.pending'] = vi.fn(async () => ({
      ok: true,
      data: [firstRequest],
    }));
    const scope = mountWithToast(createElement(ApprovalHost));
    await settle();

    const dialog = scope.querySelector<HTMLElement>('[role="dialog"]');
    if (!dialog) throw new Error('Dialogue d’approbation introuvable.');
    expect(dialog.className).toContain('overflow-y-auto');
    expect(dialog.className).toContain('items-start');
    expect(dialog.className).toContain('py-10');
    const panel = dialog.firstElementChild as HTMLElement;
    expect(panel.className).toContain('w-full');
    expect(panel.className).toContain('max-w-lg');
    expect(panel.querySelector('pre')?.className).toContain('break-words');
    expect(panel.querySelector('pre')?.className).toContain('max-h-40');
    expect(panel.querySelector('pre')?.className).toContain('overflow-auto');
    expect(document.body.style.overflow).toBe('hidden');

    const refuse = buttonByText('Refuser', dialog);
    const allow = buttonByText('Autoriser une fois', dialog);
    expect(document.activeElement).toBe(refuse);

    act(() => allow.focus());
    const forward = pressKey('Tab');
    expect(forward.defaultPrevented).toBe(true);
    expect(document.activeElement).toBe(refuse);

    const backward = pressKey('Tab', { shiftKey: true });
    expect(backward.defaultPrevented).toBe(true);
    expect(document.activeElement).toBe(allow);

    let settleRespond: ((value: any) => void) | null = null;
    const respondHandler = vi.fn(
      () =>
        new Promise((resolve) => {
          settleRespond = resolve;
        }),
    );
    bridge.handlers['approval.respond'] = respondHandler;
    await click(allow);
    await settle(5);

    expect(respondHandler).toHaveBeenCalledTimes(1);
    expect(respondHandler).toHaveBeenCalledWith('a1', true, '');
    const busyButton = buttonByText('Envoi…', dialog);
    expect(busyButton.disabled).toBe(true);
    expect(refuse.disabled).toBe(true);
    expect(dialog.contains(document.activeElement)).toBe(true);
    expect(document.activeElement).not.toBe(document.body);
    expect(document.body.style.overflow).toBe('hidden');

    const whileBusyTab = pressKey('Tab');
    expect(whileBusyTab.defaultPrevented).toBe(true);
    expect(dialog.contains(document.activeElement)).toBe(true);
    const whileBusyEscape = pressKey('Escape');
    await settle(5);
    expect(whileBusyEscape.defaultPrevented).toBe(true);
    expect(respondHandler).toHaveBeenCalledTimes(1);
    expect(scope.textContent).toContain('Confirmation demandée');

    await act(async () => {
      settleRespond?.({ ok: true, data: { settled: true, id: 'a1' } });
      await Promise.resolve();
    });
    await settle();
    expect(scope.querySelector('[role="dialog"]')).toBeNull();
    expect(document.body.style.overflow).toBe('');
    expect(document.activeElement).toBe(trigger);
  });

  it('remet le focus sur Refuser pour la demande suivante puis restaure à la fermeture', async () => {
    const trigger = document.createElement('button');
    trigger.textContent = 'Ouvrir la file';
    document.body.appendChild(trigger);
    trigger.focus();
    bridge.handlers['approval.pending'] = vi.fn(async () => ({
      ok: true,
      data: [firstRequest, request('a2')],
    }));
    bridge.handlers['approval.respond'] = vi.fn(async (id: string) => ({
      ok: true,
      data: { settled: true, id },
    }));
    const scope = mountWithToast(createElement(ApprovalHost));
    await settle();

    const dialog = scope.querySelector<HTMLElement>('[role="dialog"]');
    if (!dialog) throw new Error('Dialogue d’approbation introuvable.');
    expect(scope.textContent).toContain('2 en attente');
    const initialRefuse = buttonByText('Refuser', dialog);
    expect(document.activeElement).toBe(initialRefuse);

    await click(buttonByText('Autoriser une fois', dialog));
    await settle();
    expect(bridge.handlers['approval.respond']).toHaveBeenCalledWith('a1', true, '');
    expect(scope.textContent).toContain('fs_list');
    expect(document.body.style.overflow).toBe('hidden');
    expect(document.activeElement).toBe(buttonByText('Refuser', dialog));

    const escape = pressKey('Escape');
    await settle();
    expect(escape.defaultPrevented).toBe(true);
    expect(bridge.handlers['approval.respond']).toHaveBeenCalledWith('a2', false, 'Refusée par vous.');
    expect(scope.querySelector('[role="dialog"]')).toBeNull();
    expect(document.body.style.overflow).toBe('');
    expect(document.activeElement).toBe(trigger);
  });

  it('garde le dialogue et le focus après une erreur IPC puis ferme par Échap', async () => {
    const trigger = document.createElement('button');
    trigger.textContent = 'Ouvrir l’approbation en erreur';
    document.body.appendChild(trigger);
    trigger.focus();
    bridge.handlers['approval.pending'] = vi.fn(async () => ({
      ok: true,
      data: [firstRequest],
    }));
    const respond = vi
      .fn()
      .mockResolvedValueOnce({ ok: false, error: { code: 'TEST', message: 'IPC indisponible' } })
      .mockResolvedValue({ ok: true, data: { settled: true, id: 'a1' } });
    bridge.handlers['approval.respond'] = respond;
    const scope = mountWithToast(createElement(ApprovalHost));
    await settle();

    const dialog = scope.querySelector<HTMLElement>('[role="dialog"]');
    if (!dialog) throw new Error('Dialogue d’approbation introuvable.');
    await click(buttonByText('Autoriser une fois', dialog));
    await settle();
    expect(respond).toHaveBeenCalledWith('a1', true, '');
    expect(scope.textContent).toContain('IPC indisponible');
    expect(scope.querySelector('[role="dialog"]')).toBe(dialog);
    expect(buttonByText('Autoriser une fois', dialog).disabled).toBe(false);
    expect(dialog.contains(document.activeElement)).toBe(true);
    expect(document.body.style.overflow).toBe('hidden');

    const escape = pressKey('Escape');
    await settle();
    expect(escape.defaultPrevented).toBe(true);
    expect(respond).toHaveBeenLastCalledWith('a1', false, 'Refusée par vous.');
    expect(scope.querySelector('[role="dialog"]')).toBeNull();
    expect(document.body.style.overflow).toBe('');
    expect(document.activeElement).toBe(trigger);
  });
});

describe('états dynamiques des panneaux', () => {
  it('affiche les squelettes de chargement des modèles puis la liste', async () => {
    let resolveModels: ((value: any) => void) | null = null;
    const modelsPromise = new Promise((resolve) => {
      resolveModels = resolve;
    });
    bridge.handlers['models.list'] = vi.fn(() => modelsPromise);
    const scope = mountWithToast(
      createElement(MemoryRouter, null, createElement(Models)),
    );
    await act(async () => {
      await Promise.resolve();
    });

    expect(scope.querySelectorAll('.animate-pulse')).toHaveLength(6);
    expect(scope.textContent).not.toContain('Alpha');

    await act(async () => {
      resolveModels?.({ ok: true, data: sampleModels() });
      await modelsPromise;
    });
    await settle();
    expect(scope.querySelectorAll('.animate-pulse')).toHaveLength(0);
    expect(scope.textContent).toContain('Alpha');
    expect(scope.textContent).toContain('Fournisseur A');
  });

  it('affiche le squelette des réglages agent puis le formulaire responsive', async () => {
    let resolveSettings: ((value: any) => void) | null = null;
    const settingsPromise = new Promise((resolve) => {
      resolveSettings = resolve;
    });
    bridge.handlers['settings.get'] = vi.fn(() => settingsPromise);
    const scope = mountWithToast(createElement(AgentSettings));
    await act(async () => {
      await Promise.resolve();
    });

    const skeleton = scope.querySelector<HTMLElement>('.animate-pulse');
    expect(skeleton?.className).toContain('h-40');
    expect(scope.textContent).not.toContain('Agent, sécurité et autonomie');

    await act(async () => {
      resolveSettings?.({ ok: true, data: sampleSettings() });
      await settingsPromise;
    });
    await settle();
    expect(scope.querySelector('.animate-pulse')).toBeNull();
    expect(scope.textContent).toContain('Agent, sécurité et autonomie');
    const rootInput = scope.querySelector<HTMLInputElement>('#agent-root');
    expect(rootInput?.parentElement?.className).toContain('sm:flex-row');
    expect(Array.from(scope.querySelectorAll('div')).some((item) =>
      item.className.includes('sm:grid-cols-2'),
    )).toBe(true);
  });

  it('montre l’état occupé du bouton Réessayer de StorageAlert', async () => {
    bridge.handlers['storage.status'] = vi.fn(async () => ({
      ok: true,
      data: {
        locked: false,
        reason: '',
        file: 'C:/data/nexus-01-data.json',
        writeError: {
          message: 'Échec du chiffrement Windows',
          at: '2026-12-19T08:00:00.000Z',
        },
      },
    }));
    let resolveRetry: ((value: any) => void) | null = null;
    bridge.handlers['storage.retry'] = vi.fn(
      () =>
        new Promise((resolve) => {
          resolveRetry = resolve;
        }),
    );
    const scope = mountWithToast(createElement(StorageAlert));
    await settle();
    const banner = scope.querySelector<HTMLElement>('[aria-live="assertive"]');
    expect(banner?.className).toContain('w-[min(48rem,calc(100vw-2rem))]');
    expect(scope.textContent).toContain('Données non enregistrées');

    await click(buttonByText('Réessayer', scope));
    await settle(5);
    const busyButton = buttonByText('Nouvelle tentative…', scope);
    expect(busyButton.disabled).toBe(true);

    await act(async () => {
      resolveRetry?.({ ok: true, data: { locked: false, reason: '', file: 'f', writeError: null } });
      await Promise.resolve();
    });
    await settle();
    expect(buttonByText('Réessayer', scope).disabled).toBe(false);
  });

  it('affiche une alerte mémoire puis l’efface après mise à jour du cerveau', async () => {
    const scope = mountWithToast(createElement(StorageAlert));
    await settle();
    expect(scope.querySelector('[role="alert"]')).toBeNull();

    act(() => {
      bridge.emit('memoryError', {
        scope: 'brain-full',
        message: 'Le cerveau est plein.',
        at: '2026-12-19T08:00:00.000Z',
      });
    });
    await settle();
    expect(scope.textContent).toContain('Cerveau plein');
    expect(scope.textContent).toContain('Agrandir l’espace');

    act(() => {
      window.dispatchEvent(new Event('nexus:brain-updated'));
    });
    await settle();
    expect(scope.querySelector('[role="alert"]')).toBeNull();
  });

  it('garde les largeurs fluides des toasts et alertes', async () => {
    mount(
      createElement(
        ToastProvider,
        null,
        createElement(
          'button',
          { type: 'button' },
          'toast',
        ),
      ),
    );
    const status = document.querySelector<HTMLElement>('[role="status"]');
    expect(status?.className).toContain('w-[min(24rem,calc(100vw-2rem))]');
  });
});

describe('Chat : petits écrans', () => {
  it('adapte les libellés, les bulles et la bande 3D aux petits écrans', async () => {
    bridge.handlers['chat.list'] = vi.fn(async () => ({
      ok: true,
      data: [
        {
          id: 'u1',
          role: 'user',
          content: 'Message utilisateur',
          created_at: '2026-12-18T10:00:00.000Z',
        },
      ],
    }));
    bridge.handlers['sculta.library'] = vi.fn(async () => ({
      ok: true,
      data: [
        {
          id: 'cad1',
          title: 'Cube 3D',
          format: 'stl',
          path: 'C:/travail/cube.stl',
          previewDataUrl: '',
          brainPath: '',
        },
      ],
    }));
    const scope = mountWithToast(createElement(MemoryRouter, null, createElement(Chat)));
    await settle(30);

    const rootElement = scope.firstElementChild as HTMLElement | null;
    expect(rootElement?.className).toContain('min-h-[480px]');
    expect(rootElement?.className).toContain('overflow-hidden');
    const compare = scope.querySelector<HTMLButtonElement>('button[role="switch"]');
    if (!compare) throw new Error('Bouton de comparaison 3D introuvable.');
    const fullLabel = Array.from(compare.querySelectorAll('span')).find(
      (item) => item.textContent === 'Comparaison 3D',
    );
    const shortLabel = Array.from(compare.querySelectorAll('span')).find(
      (item) => item.textContent === '3D',
    );
    expect(fullLabel?.className).toContain('hidden');
    expect(fullLabel?.className).toContain('sm:inline');
    expect(shortLabel?.className).toContain('sm:hidden');
    const counter = Array.from(scope.querySelectorAll('span')).find((item) =>
      item.className.includes('sm:inline-flex'),
    );
    expect(counter).toBeTruthy();
    expect(counter?.className).toContain('hidden');

    const bubble = Array.from(scope.querySelectorAll('[role="log"] div')).find(
      (item) =>
        item.textContent === 'Message utilisateur' && item.className.includes('rounded-2xl'),
    );
    expect(bubble).toBeTruthy();
    expect(bubble?.parentElement?.className).toContain('max-w-[85%]');
    expect(bubble?.parentElement?.className).toContain('sm:max-w-[75%]');

    const cadTitle = Array.from(scope.querySelectorAll('p')).find(
      (item) => item.textContent === 'Créations 3D récentes',
    );
    const strip = cadTitle?.nextElementSibling;
    expect(strip?.className).toContain('overflow-x-auto');
    expect(strip?.querySelector('div')?.className).toContain('min-w-[13rem]');
    expect(scope.querySelector('textarea#chat-input')?.className).toContain('flex-1');
    expect(scope.querySelector('button[aria-label="Envoyer le message"]')?.className).toContain(
      'shrink-0',
    );
  });
});

describe('garde-fous responsive dans les sources', () => {
  function source(relative: string) {
    return fs.readFileSync(path.resolve(relative), 'utf8');
  }

  it('conserve les classes de troncature, débordement et largeur fluide', () => {
    const layout = source('src/components/Layout.tsx');
    for (const token of [
      'w-16',
      'lg:w-60',
      'hidden lg:inline',
      'sm:block',
      'md:block',
      'lg:block',
      'pl-16 lg:pl-60',
      'truncate',
      'min-w-0',
    ]) {
      expect(layout).toContain(token);
    }
    const modal = source('src/components/Modal.tsx');
    for (const token of ['overflow-y-auto', 'p-4 py-10', 'w-full', 'max-w-md', 'max-w-xl', 'max-w-3xl']) {
      expect(modal).toContain(token);
    }
    const approval = source('src/components/ApprovalHost.tsx');
    for (const token of ['overflow-y-auto', 'items-start', 'w-full max-w-lg', 'break-words', 'max-h-40 overflow-auto']) {
      expect(approval).toContain(token);
    }
    expect(source('src/pages/Chat.tsx')).toContain('overflow-x-auto');
    expect(source('src/components/chat/ChatConversation.tsx')).toContain('sm:max-w-[75%]');
    expect(source('src/pages/Evolution.tsx')).toContain('overflow-x-auto');
    expect(source('src/pages/Settings.tsx')).toContain('break-all');
    expect(source('src/components/agent/AgentTask.tsx')).toContain('break-words');
    expect(source('src/components/Toast.tsx')).toContain('w-[min(24rem,calc(100vw-2rem))]');
    expect(source('src/components/StorageAlert.tsx')).toContain('w-[min(48rem,calc(100vw-2rem))]');
  });

  it('garde les adaptations des pages et panneaux sur petits écrans', () => {
    const expected: Array<[string, string[]]> = [
      ['src/pages/Console.tsx', ['lg:grid-cols-3', 'sm:p-6', 'flex-wrap', 'role="status"']],
      ['src/pages/Models.tsx', ['md:grid-cols-2 xl:grid-cols-3', 'grid-cols-1', 'min-w-0', 'break-words', 'break-all', 'basis-28']],
      ['src/pages/Evolution.tsx', ['grid-cols-1', 'min-w-0', 'tabIndex={0}', 'aria-label="Génome actuel au format JSON"']],
      ['src/components/agent/HexPanel.tsx', ['break-all font-mono']],
      ['src/components/agent/DocsPanel.tsx', ['break-words rounded-lg', 'break-words font-mono']],
      ['src/components/agent/CapabilitiesPanel.tsx', ['break-all font-mono']],
      ['src/components/agent/EvaluationsPanel.tsx', ['grid-cols-1 gap-4 lg:grid-cols-2', 'min-w-0 rounded-xl', 'min-w-0 rounded-lg', 'block break-words text-xs']],
      ['src/components/chat/ChatConversation.tsx', ['sm:hidden', 'sm:inline-flex', 'sm:max-w-[75%]']],
      ['src/components/chat/ChatRecentCad.tsx', ['min-w-[13rem]', 'overflow-x-auto']],
      ['src/pages/Chat.tsx', ['overflow-x-auto', 'overflow-hidden']],
      ['src/pages/Settings.tsx', ['sm:flex-row', 'sm:grid-cols-2', 'break-all', 'flex-wrap']],
      ['src/pages/Setup.tsx', ['sm:flex-row', 'break-all', 'min-w-0', 'overflow-y-auto']],
      ['src/components/AgentSettings.tsx', ['sm:flex-row', 'sm:grid-cols-2', 'min-w-0', 'flex-wrap']],
      ['src/components/MagnitudePanel.tsx', ['sm:grid-cols-2', 'sm:flex-row', 'break-all', 'min-w-0', 'flex-wrap']],
      ['src/components/agent/AgentTask.tsx', ['sm:flex-row', 'sm:grid-cols-2', 'break-words', 'min-w-0']],
      ['src/components/FullBackups.tsx', ['flex-wrap', 'min-w-0', 'break-all']],
      ['src/components/LocalBackups.tsx', ['flex-wrap', 'min-w-0', 'break-all']],
    ];
    for (const [file, tokens] of expected) {
      const text = source(file);
      for (const token of tokens) {
        expect(text, `${file} doit contenir ${token}`).toContain(token);
      }
    }
  });
});
