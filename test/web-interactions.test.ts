// @vitest-environment jsdom
import { act, createElement, type ReactElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, describe, expect, it, vi } from 'vitest';
import ApprovalHost from '../src/components/ApprovalHost';
import Modal, { ConfirmDialog } from '../src/components/Modal';
import ToastProvider from '../src/components/Toast';
import { useToast } from '../src/components/toast-context';
import type { ApprovalRequest } from '../src/lib/types';
import { installFakeNexus, removeFakeNexus } from './helpers/fake-nexus';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

type ApprovalBridge = NonNullable<Window['nexus']>['approval'];
type PendingResult = Awaited<ReturnType<ApprovalBridge['pending']>>;
type RespondResult = Awaited<ReturnType<ApprovalBridge['respond']>>;

interface Mounted {
  root: Root;
  container: HTMLDivElement;
}

const mounted: Mounted[] = [];

function mount(element: ReactElement): Mounted {
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);
  act(() => {
    root.render(element);
  });
  const entry = { root, container };
  mounted.push(entry);
  return entry;
}

function unmount(entry: Mounted): void {
  const index = mounted.indexOf(entry);
  if (index >= 0) mounted.splice(index, 1);
  act(() => {
    entry.root.unmount();
  });
  entry.container.remove();
}

async function flush(): Promise<void> {
  await act(async () => {
    for (let index = 0; index < 4; index += 1) {
      await Promise.resolve();
    }
  });
}

async function mountAsync(element: ReactElement): Promise<Mounted> {
  const entry = mount(element);
  await flush();
  return entry;
}

async function actAndFlush(callback: () => void): Promise<void> {
  await act(async () => {
    callback();
    for (let index = 0; index < 4; index += 1) {
      await Promise.resolve();
    }
  });
}

function deferred<T>() {
  let resolve: (value: T) => void = () => {};
  const promise = new Promise<T>((done) => {
    resolve = done;
  });
  return { promise, resolve };
}

function required<T extends Element>(selector: string): T {
  const found = document.querySelector<T>(selector);
  if (!found) throw new Error(`Élément introuvable : ${selector}`);
  return found;
}

function buttonByText(label: string): HTMLButtonElement {
  const found = Array.from(document.querySelectorAll('button')).find(
    (item) => item.textContent?.trim() === label,
  );
  if (!found) throw new Error(`Bouton introuvable : ${label}`);
  return found as HTMLButtonElement;
}

function buttonByTextIn(root: ParentNode, label: string): HTMLButtonElement {
  const found = Array.from(root.querySelectorAll('button')).find(
    (item) => item.textContent?.trim() === label,
  );
  if (!found) throw new Error(`Bouton introuvable : ${label}`);
  return found as HTMLButtonElement;
}

function ToastHarness() {
  const { push } = useToast();
  return createElement(
    'div',
    null,
    createElement(
      'button',
      { type: 'button', onClick: () => push('Sauvegarde prête', 'success') },
      'succès',
    ),
    createElement(
      'button',
      { type: 'button', onClick: () => push('Échec du test', 'error') },
      'erreur',
    ),
    createElement(
      'button',
      { type: 'button', onClick: () => push('Information') },
      'info',
    ),
    createElement(
      'button',
      {
        type: 'button',
        onClick: () => {
          for (const message of ['un', 'deux', 'trois', 'quatre', 'cinq']) {
            push(message);
          }
        },
      },
      'rafale',
    ),
  );
}

function approvalRequest(overrides: Partial<ApprovalRequest> = {}): ApprovalRequest {
  return {
    id: 'req-1',
    tool: 'write_file',
    description: 'Écrit un fichier de test',
    scope: 'C:/travail',
    effect: 'write',
    risk: 'danger',
    argsPreview: '{"path":"note.txt"}',
    runId: 'run-42',
    ...overrides,
  };
}

interface SetupApprovalBridgeOptions {
  rows?: ApprovalRequest[];
  pending?: () => Promise<PendingResult>;
  respond?: (id: string, approved: boolean, reason?: string) => Promise<RespondResult>;
}

function setupApprovalBridge(options: SetupApprovalBridgeOptions = {}) {
  const { rows = [], pending: pendingImpl, respond: respondImpl } = options;
  let listener: ((request: ApprovalRequest) => void) | null = null;
  const stop = vi.fn();
  const onRequest = vi.fn<ApprovalBridge['onRequest']>((callback) => {
    listener = callback;
    return stop;
  });
  const pending = vi.fn<ApprovalBridge['pending']>(
    pendingImpl ?? (() => Promise.resolve({ ok: true, data: rows })),
  );
  const respond = vi.fn<ApprovalBridge['respond']>(
    respondImpl ??
      ((id) => Promise.resolve({ ok: true, data: { settled: true, id } })),
  );
  installFakeNexus({ approval: { onRequest, pending, respond } });
  return {
    onRequest,
    pending,
    respond,
    stop,
    emit(request: ApprovalRequest) {
      if (!listener) throw new Error('Écouteur approval absent.');
      listener(request);
    },
  };
}

afterEach(() => {
  for (const entry of mounted.splice(0)) {
    act(() => {
      entry.root.unmount();
    });
    entry.container.remove();
  }
  if (vi.isFakeTimers()) {
    vi.clearAllTimers();
  }
  vi.useRealTimers();
  vi.restoreAllMocks();
  removeFakeNexus();
  document.body.innerHTML = '';
  document.body.style.overflow = '';
});

describe('Toast avec interactions DOM', () => {
  it('affiche une notification, applique son ton et la ferme au clic', () => {
    vi.useFakeTimers();
    const { container } = mount(
      createElement(ToastProvider, null, createElement(ToastHarness)),
    );

    act(() => buttonByTextIn(container, 'succès').click());
    const status = required<HTMLElement>('[role="status"]');
    expect(status.textContent).toContain('Sauvegarde prête');
    const successItem = required<HTMLElement>('.pointer-events-auto');
    expect(successItem.className).toContain('border-neon-lime/40');

    act(() => buttonByTextIn(container, 'info').click());
    const items = status.querySelectorAll<HTMLElement>('.pointer-events-auto');
    expect(items).toHaveLength(2);
    expect(items[1].textContent).toContain('Information');
    expect(items[1].className).toContain('border-neon/40');

    act(() => buttonByTextIn(container, 'erreur').click());
    const allItems = status.querySelectorAll<HTMLElement>('.pointer-events-auto');
    expect(allItems).toHaveLength(3);
    expect(allItems[2].className).toContain('text-rose-200');

    const closeButton = required<HTMLButtonElement>(
      'button[aria-label="Fermer la notification"]',
    );
    act(() => closeButton.click());
    expect(status.textContent).not.toContain('Sauvegarde prête');
    expect(status.textContent).toContain('Information');
  });

  it('retire automatiquement les notifications selon leur ton', () => {
    vi.useFakeTimers();
    const { container } = mount(
      createElement(ToastProvider, null, createElement(ToastHarness)),
    );
    const status = required<HTMLElement>('[role="status"]');

    act(() => buttonByTextIn(container, 'succès').click());
    act(() => {
      vi.advanceTimersByTime(4499);
    });
    expect(status.textContent).toContain('Sauvegarde prête');
    act(() => {
      vi.advanceTimersByTime(1);
    });
    expect(status.textContent).not.toContain('Sauvegarde prête');

    act(() => buttonByTextIn(container, 'erreur').click());
    act(() => {
      vi.advanceTimersByTime(4500);
    });
    expect(status.textContent).toContain('Échec du test');
    act(() => {
      vi.advanceTimersByTime(2499);
    });
    expect(status.textContent).toContain('Échec du test');
    act(() => {
      vi.advanceTimersByTime(1);
    });
    expect(status.textContent).not.toContain('Échec du test');
  });

  it('garde les quatre dernières notifications lors d’une rafale', () => {
    vi.useFakeTimers();
    const { container } = mount(
      createElement(ToastProvider, null, createElement(ToastHarness)),
    );

    act(() => buttonByTextIn(container, 'rafale').click());
    const status = required<HTMLElement>('[role="status"]');
    const messages = Array.from(status.querySelectorAll('p')).map((item) => item.textContent);
    expect(messages).toEqual(['deux', 'trois', 'quatre', 'cinq']);
  });
});

describe('Modal avec interactions DOM', () => {
  it('ouvre le portail, gère le focus et restaure l’état à la fermeture', () => {
    const trigger = document.createElement('button');
    trigger.textContent = 'ouvrir';
    document.body.appendChild(trigger);
    trigger.focus();
    const onClose = vi.fn();
    const { root } = mount(
      createElement(Modal, {
        open: true,
        title: 'Titre du dialogue',
        description: 'Description utile',
        onClose,
        footer: createElement('button', { type: 'button' }, 'Pied'),
        children: createElement('p', null, 'Contenu du dialogue'),
      }),
    );

    const dialog = required<HTMLElement>('[role="dialog"]');
    expect(dialog.getAttribute('aria-modal')).toBe('true');
    const titleId = dialog.getAttribute('aria-labelledby');
    expect(titleId).toBeTruthy();
    expect(document.getElementById(titleId ?? '')?.textContent).toBe('Titre du dialogue');
    const descriptionId = dialog.getAttribute('aria-describedby');
    expect(descriptionId).toBeTruthy();
    expect(document.getElementById(descriptionId ?? '')?.textContent).toBe('Description utile');
    expect(dialog.textContent).toContain('Contenu du dialogue');
    expect(dialog.textContent).toContain('Pied');
    expect(dialog.className).toContain('max-w-xl');
    expect(document.activeElement).toBe(
      required<HTMLButtonElement>('button[aria-label="Fermer la fenêtre"]'),
    );
    expect(document.body.style.overflow).toBe('hidden');

    act(() => {
      root.render(
        createElement(Modal, {
          open: false,
          title: 'Titre du dialogue',
          onClose,
          children: null,
        }),
      );
    });
    expect(document.querySelector('[role="dialog"]')).toBeNull();
    expect(document.body.style.overflow).toBe('');
    expect(document.activeElement).toBe(trigger);
  });

  it('ferme par le bouton, Échap et le fond, sans fermer au clic intérieur', () => {
    const onClose = vi.fn();
    mount(
      createElement(Modal, {
        open: true,
        title: 'Fermeture',
        onClose,
        children: createElement('button', { type: 'button' }, 'Action'),
      }),
    );
    const dialog = required<HTMLElement>('[role="dialog"]');
    const backdrop = dialog.parentElement;
    if (!backdrop) throw new Error('Fond du dialogue introuvable.');

    act(() =>
      required<HTMLButtonElement>('button[aria-label="Fermer la fenêtre"]').click(),
    );
    expect(onClose).toHaveBeenCalledTimes(1);

    const escape = new KeyboardEvent('keydown', {
      key: 'Escape',
      bubbles: true,
      cancelable: true,
    });
    act(() => {
      document.dispatchEvent(escape);
    });
    expect(onClose).toHaveBeenCalledTimes(2);
    expect(escape.defaultPrevented).toBe(true);

    act(() => {
      dialog.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
    });
    expect(onClose).toHaveBeenCalledTimes(2);

    act(() => {
      backdrop.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
    });
    expect(onClose).toHaveBeenCalledTimes(3);
  });

  it('désactive la fermeture par le fond quand closeOnBackdrop vaut false', () => {
    const onClose = vi.fn();
    mount(
      createElement(Modal, {
        open: true,
        title: 'Sans fond',
        onClose,
        closeOnBackdrop: false,
        children: createElement('p', null, 'Contenu'),
      }),
    );
    const dialog = required<HTMLElement>('[role="dialog"]');
    const backdrop = dialog.parentElement;
    if (!backdrop) throw new Error('Fond du dialogue introuvable.');

    act(() => {
      backdrop.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
    });
    expect(onClose).not.toHaveBeenCalled();
    expect(dialog.getAttribute('aria-describedby')).toBeNull();
  });

  it('piège le focus entre le premier et le dernier élément', () => {
    const exterior = document.createElement('button');
    exterior.textContent = 'extérieur';
    document.body.appendChild(exterior);
    exterior.focus();
    const onClose = vi.fn();
    const { root } = mount(
      createElement(Modal, {
        open: true,
        title: 'Piège de focus',
        onClose,
        footer: createElement('button', { type: 'button' }, 'Valider'),
        children: createElement('button', { type: 'button' }, 'Action'),
      }),
    );

    const closeButton = required<HTMLButtonElement>(
      'button[aria-label="Fermer la fenêtre"]',
    );
    const validateButton = buttonByText('Valider');
    expect(document.activeElement).toBe(closeButton);

    validateButton.focus();
    const tab = new KeyboardEvent('keydown', {
      key: 'Tab',
      bubbles: true,
      cancelable: true,
    });
    act(() => {
      validateButton.dispatchEvent(tab);
    });
    expect(tab.defaultPrevented).toBe(true);
    expect(document.activeElement).toBe(closeButton);

    const shiftTab = new KeyboardEvent('keydown', {
      key: 'Tab',
      shiftKey: true,
      bubbles: true,
      cancelable: true,
    });
    act(() => {
      closeButton.dispatchEvent(shiftTab);
    });
    expect(shiftTab.defaultPrevented).toBe(true);
    expect(document.activeElement).toBe(validateButton);

    act(() => {
      root.render(
        createElement(Modal, {
          open: false,
          title: 'Piège de focus',
          onClose,
          children: null,
        }),
      );
    });
    expect(document.activeElement).toBe(exterior);
  });

  it('gère les actions, la case à cocher et l’état occupé de ConfirmDialog', () => {
    const onConfirm = vi.fn();
    const onCancel = vi.fn();
    const onCheck = vi.fn();
    mount(
      createElement(ConfirmDialog, {
        open: true,
        title: 'Supprimer le modèle',
        message: 'Cette action est définitive.',
        checkbox: { label: 'Je comprends', checked: false, onChange: onCheck },
        confirmLabel: 'Supprimer',
        tone: 'primary',
        onConfirm,
        onCancel,
      }),
    );
    const dialog = required<HTMLElement>('[role="dialog"]');
    expect(dialog.textContent).toContain('Supprimer le modèle');
    expect(dialog.textContent).toContain('Cette action est définitive.');
    expect(dialog.textContent).toContain('Je comprends');
    const checkbox = dialog.querySelector<HTMLInputElement>('input[type="checkbox"]');
    if (!checkbox) throw new Error('Case à cocher introuvable.');
    expect(checkbox.checked).toBe(false);

    act(() => checkbox.click());
    expect(onCheck).toHaveBeenCalledWith(true);
    expect(buttonByText('Supprimer').className).toContain('bg-neon');
    act(() => buttonByText('Supprimer').click());
    expect(onConfirm).toHaveBeenCalledTimes(1);
    act(() => buttonByText('Annuler').click());
    expect(onCancel).toHaveBeenCalledTimes(1);
  });

  it('bloque la confirmation pendant l’état occupé', () => {
    const onConfirm = vi.fn();
    const onCancel = vi.fn();
    mount(
      createElement(ConfirmDialog, {
        open: true,
        title: 'Suppression',
        message: 'Action en cours.',
        busy: true,
        onConfirm,
        onCancel,
      }),
    );

    const busyButton = buttonByText('En cours…');
    expect(busyButton.disabled).toBe(true);
    expect(busyButton.className).toContain('bg-rose-400');
    act(() => busyButton.click());
    expect(onConfirm).not.toHaveBeenCalled();
    act(() => buttonByText('Annuler').click());
    expect(onCancel).toHaveBeenCalledTimes(1);
  });
});

describe('ApprovalHost avec un faux pont window.nexus', () => {
  it('affiche une demande en attente et autorise une fois', async () => {
    const request = approvalRequest();
    const bridge = setupApprovalBridge({ rows: [request] });
    await mountAsync(
      createElement(ToastProvider, null, createElement(ApprovalHost)),
    );

    expect(bridge.onRequest).toHaveBeenCalledTimes(1);
    expect(bridge.pending).toHaveBeenCalledTimes(1);
    const dialog = required<HTMLElement>('[role="dialog"]');
    expect(dialog.textContent).toContain('Confirmation demandée');
    expect(dialog.textContent).toContain('write_file');
    expect(dialog.textContent).toContain('risque élevé');
    expect(dialog.textContent).toContain('C:/travail');
    expect(dialog.textContent).toContain('Écrit un fichier de test');
    expect(dialog.textContent).toContain('{"path":"note.txt"}');
    expect(dialog.textContent).toContain('Exécution : run-42');
    expect(dialog.textContent).not.toContain('en attente');

    act(() => buttonByText('Autoriser une fois').click());
    expect(bridge.respond).toHaveBeenCalledWith('req-1', true, '');
    expect(buttonByText('Envoi…').disabled).toBe(true);
    expect(buttonByText('Refuser').disabled).toBe(true);
    await flush();
    expect(document.querySelector('[role="dialog"]')).toBeNull();
  });

  it('refuse une demande et passe à la suivante sans doublon', async () => {
    const first = approvalRequest({ id: 'req-1', risk: 'low', tool: 'read_file' });
    const second = approvalRequest({
      id: 'req-2',
      tool: 'delete_file',
      argsPreview: '',
      runId: undefined,
    });
    const bridge = setupApprovalBridge({ rows: [first] });
    await mountAsync(
      createElement(ToastProvider, null, createElement(ApprovalHost)),
    );

    const firstDialog = required<HTMLElement>('[role="dialog"]');
    expect(firstDialog.textContent).toContain('read_file');
    expect(firstDialog.textContent).toContain('action à confirmer');
    expect(firstDialog.textContent).not.toContain('risque élevé');

    act(() => {
      bridge.emit(first);
      bridge.emit(second);
    });
    expect(required<HTMLElement>('[role="dialog"]').textContent).toContain('2 en attente');
    expect(required<HTMLElement>('[role="dialog"]').textContent).toContain('read_file');

    act(() => buttonByText('Refuser').click());
    expect(bridge.respond).toHaveBeenCalledWith('req-1', false, 'Refusée par vous.');
    await flush();
    const secondDialog = required<HTMLElement>('[role="dialog"]');
    expect(secondDialog.textContent).toContain('delete_file');
    expect(secondDialog.textContent).toContain('risque élevé');
    expect(secondDialog.textContent).toContain('(aucun argument)');
    expect(secondDialog.textContent).not.toContain('Exécution :');
    expect(secondDialog.textContent).not.toContain('en attente');
  });

  it('ignore Échap pendant un envoi puis termine l’autorisation', async () => {
    const response = deferred<RespondResult>();
    const bridge = setupApprovalBridge({
      rows: [approvalRequest({ id: 'req-1' })],
      respond: () => response.promise,
    });
    await mountAsync(
      createElement(ToastProvider, null, createElement(ApprovalHost)),
    );

    act(() => buttonByText('Autoriser une fois').click());
    expect(bridge.respond).toHaveBeenCalledTimes(1);
    expect(buttonByText('Envoi…').disabled).toBe(true);
    act(() => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    });
    expect(bridge.respond).toHaveBeenCalledTimes(1);

    await actAndFlush(() =>
      response.resolve({ ok: true, data: { settled: true, id: 'req-1' } }),
    );
    expect(document.querySelector('[role="dialog"]')).toBeNull();
  });

  it('refuse avec Échap', async () => {
    const bridge = setupApprovalBridge({
      rows: [approvalRequest({ id: 'req-2' })],
    });
    await mountAsync(
      createElement(ToastProvider, null, createElement(ApprovalHost)),
    );

    act(() => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    });
    expect(bridge.respond).toHaveBeenCalledWith('req-2', false, 'Refusée par vous.');
    await flush();
    expect(document.querySelector('[role="dialog"]')).toBeNull();
  });

  it('affiche l’erreur du pont dans une notification et garde la demande', async () => {
    vi.useFakeTimers();
    const bridge = setupApprovalBridge({
      rows: [approvalRequest({ id: 'req-err' })],
      respond: async () => ({
        ok: false,
        error: { code: 'LOCKED', message: 'Refus impossible.' },
      }),
    });
    await mountAsync(
      createElement(ToastProvider, null, createElement(ApprovalHost)),
    );

    act(() => buttonByText('Autoriser une fois').click());
    expect(bridge.respond).toHaveBeenCalledWith('req-err', true, '');
    await flush();
    expect(required<HTMLElement>('[role="dialog"]').textContent).toContain('write_file');
    expect(required<HTMLElement>('[role="status"]').textContent).toContain('Refus impossible.');
    const approveButton = buttonByText('Autoriser une fois');
    expect(approveButton.disabled).toBe(false);
  });

  it('ignore une file d’attente en erreur et accepte les demandes suivantes', async () => {
    const bridge = setupApprovalBridge({
      pending: () => Promise.reject(new Error('file indisponible')),
    });
    await mountAsync(
      createElement(ToastProvider, null, createElement(ApprovalHost)),
    );
    expect(document.querySelector('[role="dialog"]')).toBeNull();

    act(() => {
      bridge.emit(approvalRequest({ id: 'req-later', tool: 'run_shell' }));
    });
    expect(required<HTMLElement>('[role="dialog"]').textContent).toContain('run_shell');
  });

  it('retire l’écouteur du pont au démontage', async () => {
    const bridge = setupApprovalBridge();
    const view = await mountAsync(
      createElement(ToastProvider, null, createElement(ApprovalHost)),
    );
    expect(bridge.stop).not.toHaveBeenCalled();

    unmount(view);
    expect(bridge.stop).toHaveBeenCalledTimes(1);
  });
});
