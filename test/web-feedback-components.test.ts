// @vitest-environment jsdom
import { act, createElement } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import FullBackups from '../src/components/FullBackups';
import LocalBackups from '../src/components/LocalBackups';
import StorageAlert from '../src/components/StorageAlert';
import ToastProvider from '../src/components/Toast';
import type { FullBackup, MemoryWriteError, StorageStatus } from '../src/lib/types';
import {
  actAndFlush,
  advanceTimers,
  buttonByText,
  cleanupMounted,
  click,
  deferred,
  flush,
  mount,
  mountAsync,
  required,
  unmount,
} from './helpers/dom';
import { installFakeNexus, removeFakeNexus } from './helpers/fake-nexus';
import { backupFile, fullBackup, storageStatus } from './helpers/fixtures';

type Bridge = NonNullable<Window['nexus']>;

const DATE = '2026-12-16T10:00:00.000Z';

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  cleanupMounted();
  vi.clearAllTimers();
  vi.useRealTimers();
  vi.restoreAllMocks();
  removeFakeNexus();
  document.body.innerHTML = '';
  window.sessionStorage.clear();
  window.history.replaceState(null, '', '/');
});

function setupStorageBridge(options: {
  initial?: StorageStatus;
  retry?: Bridge['storage']['retry'];
} = {}) {
  let statusListener: ((status: StorageStatus) => void) | null = null;
  let memoryListener: ((error: MemoryWriteError) => void) | null = null;
  const stopStorage = vi.fn();
  const stopMemory = vi.fn();
  const status = vi.fn<Bridge['storage']['status']>(() =>
    Promise.resolve({ ok: true, data: options.initial ?? storageStatus() }),
  );
  const retry = vi.fn<Bridge['storage']['retry']>(
    options.retry ?? (() => Promise.resolve({ ok: true, data: storageStatus() })),
  );
  const onStatus = vi.fn<Bridge['storage']['onStatus']>((callback) => {
    statusListener = callback;
    return stopStorage;
  });
  const onWriteError = vi.fn<Bridge['memory']['onWriteError']>((callback) => {
    memoryListener = callback;
    return stopMemory;
  });
  installFakeNexus({
    storage: { status, retry, onStatus },
    memory: { onWriteError },
  });
  return {
    status,
    retry,
    onStatus,
    onWriteError,
    stopStorage,
    stopMemory,
    emitStatus(next: StorageStatus) {
      if (!statusListener) throw new Error('Écouteur de statut absent.');
      statusListener(next);
    },
    emitMemoryError(error: MemoryWriteError) {
      if (!memoryListener) throw new Error('Écouteur mémoire absent.');
      memoryListener(error);
    },
  };
}

function setupLocalBackupsBridge(
  rows: ReturnType<typeof backupFile>[] = [],
  restoreImpl?: Bridge['app']['restoreBackup'],
) {
  const listBackups = vi.fn<Bridge['app']['listBackups']>(() =>
    Promise.resolve({ ok: true, data: rows }),
  );
  const restoreBackup = vi.fn<Bridge['app']['restoreBackup']>(
    restoreImpl ??
      ((file) =>
        Promise.resolve({
          ok: true,
          data: { ok: true, file, encrypted: true, models: 2, tasks: 3 },
        })),
  );
  installFakeNexus({ app: { listBackups, restoreBackup } });
  return { listBackups, restoreBackup };
}

function setupFullBackupsBridge(rows: FullBackup[] = []) {
  const list = vi.fn<Bridge['backups']['list']>(() => Promise.resolve({ ok: true, data: rows }));
  const create = vi.fn<Bridge['backups']['create']>(() =>
    Promise.resolve({
      ok: true,
      data: {
        ok: true,
        name: 'complete-new',
        files: 5,
        bytes: 3072,
        brainIncluded: false,
        warnings: [],
      },
    }),
  );
  const drill = vi.fn<Bridge['backups']['drill']>((name) =>
    Promise.resolve({ ok: true, data: { ok: true, name, checked: 14, problems: [] } }),
  );
  const restore = vi.fn<Bridge['backups']['restore']>((name) =>
    Promise.resolve({
      ok: true,
      data: { ok: true, name, restored: 9, brainRestored: true },
    }),
  );
  installFakeNexus({ backups: { list, create, drill, restore } });
  return { list, create, drill, restore };
}

function rowContaining(text: string): HTMLLIElement {
  const row = Array.from(document.querySelectorAll('li')).find((item) =>
    item.textContent?.includes(text),
  );
  if (!row) throw new Error(`Ligne introuvable : ${text}`);
  return row as HTMLLIElement;
}

describe('StorageAlert avec le faux pont', () => {
  it('affiche une alerte, lance une nouvelle tentative et garde l’alerte en cas d’échec', async () => {
    const retryDeferred = deferred<Awaited<ReturnType<Bridge['storage']['retry']>>>();
    const bridge = setupStorageBridge({
      initial: storageStatus({
        writeError: { message: 'Chiffrement DPAPI indisponible', at: DATE },
      }),
      retry: () => retryDeferred.promise,
    });
    await mountAsync(createElement(StorageAlert));

    expect(document.body.textContent).toContain('Données non enregistrées');
    expect(document.body.textContent).toContain('Le chiffrement Windows est indisponible');
    click(buttonByText('Réessayer'));
    expect(buttonByText('Nouvelle tentative…').disabled).toBe(true);
    expect(bridge.retry).toHaveBeenCalledTimes(1);

    await actAndFlush(() =>
      retryDeferred.resolve({ ok: false, error: { code: 'IPC', message: 'Échec' } }),
    );
    expect(buttonByText('Réessayer').disabled).toBe(false);
    expect(document.body.textContent).toContain('Données non enregistrées');
  });

  it('suit les événements de statut et de mémoire', async () => {
    const bridge = setupStorageBridge();
    const view = await mountAsync(createElement(StorageAlert));
    expect(document.querySelector('[role="alert"]')).toBeNull();

    act(() => {
      bridge.emitStatus(
        storageStatus({ writeError: { message: 'Disque plein', at: DATE } }),
      );
    });
    expect(document.body.textContent).toContain('L’écriture du fichier de données a échoué.');
    expect(document.body.textContent).not.toContain('Le chiffrement Windows');

    act(() => {
      bridge.emitStatus(storageStatus());
    });
    expect(document.querySelector('[role="alert"]')).toBeNull();

    act(() => {
      bridge.emitMemoryError({
        scope: 'brain-full',
        message: 'Le cerveau est plein.',
        at: DATE,
      });
    });
    expect(document.body.textContent).toContain('Cerveau plein');
    expect(document.body.textContent).toContain('Agrandissez l’espace alloué');

    act(() => {
      window.dispatchEvent(new Event('nexus:brain-updated'));
    });
    expect(document.querySelector('[role="alert"]')).toBeNull();

    act(() => {
      bridge.emitMemoryError({
        scope: 'note',
        message: 'Écriture refusée.',
        at: DATE,
      });
    });
    expect(document.body.textContent).toContain('Note Obsidian non enregistrée');
    expect(document.body.textContent).toContain('Vérifiez le dossier du vault dans Paramètres.');
    click(required<HTMLButtonElement>('button[aria-label="Fermer l’alerte de mémoire"]'));
    expect(document.querySelector('[role="alert"]')).toBeNull();

    act(() => {
      bridge.emitMemoryError({
        scope: 'brain-full',
        message: 'Le cerveau est plein.',
        at: DATE,
      });
    });
    click(buttonByText('Agrandir l’espace'));
    expect(window.sessionStorage.getItem('nexus:focus-brain')).toBe('1');
    expect(window.location.hash).toBe('#/parametres');
    expect(document.querySelector('[role="alert"]')).toBeNull();

    unmount(view);
    expect(bridge.stopStorage).toHaveBeenCalledTimes(1);
    expect(bridge.stopMemory).toHaveBeenCalledTimes(1);
  });

  it('ignore une lecture de statut en erreur', async () => {
    const stopStorage = vi.fn();
    const stopMemory = vi.fn();
    installFakeNexus({
      storage: {
        status: vi.fn<Bridge['storage']['status']>(() =>
          Promise.resolve({ ok: false, error: { code: 'STORE', message: 'Indisponible' } }),
        ),
        retry: vi.fn<Bridge['storage']['retry']>(() =>
          Promise.resolve({ ok: true, data: storageStatus() }),
        ),
        onStatus: vi.fn<Bridge['storage']['onStatus']>(() => stopStorage),
      },
      memory: {
        onWriteError: vi.fn<Bridge['memory']['onWriteError']>(() => stopMemory),
      },
    });

    await mountAsync(createElement(StorageAlert));
    expect(document.querySelector('[role="alert"]')).toBeNull();
  });
});

describe('LocalBackups avec le faux pont', () => {
  it('liste les copies, confirme la restauration et recharge la page', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const restoreDeferred = deferred<Awaited<ReturnType<Bridge['app']['restoreBackup']>>>();
    const bridge = setupLocalBackupsBridge(
      [
        backupFile(),
        backupFile({
          file: 'petite.sauvegarde',
          name: 'petite-copie',
          size: 512,
          createdAt: 'date-inconnue',
        }),
        backupFile({
          file: 'grande.sauvegarde',
          name: 'grande-copie',
          size: 1572864,
          createdAt: DATE,
        }),
      ],
      () => restoreDeferred.promise,
    );
    await mountAsync(createElement(ToastProvider, null, createElement(LocalBackups)));

    expect(bridge.listBackups).toHaveBeenCalledTimes(1);
    expect(document.body.textContent).toContain('Sauvegardes locales');
    expect(document.body.textContent).toContain('2 Ko');
    expect(document.body.textContent).toContain('512 o');
    expect(document.body.textContent).toContain('date-inconnue');
    expect(document.body.textContent).toContain('1.5 Mo');

    const targetRow = rowContaining('sauvegarde-20261216');
    click(buttonByText('Restaurer la copie', targetRow));
    expect(document.body.textContent).toContain('Restaurer cette copie ?');
    click(buttonByText('Annuler'));
    expect(document.body.textContent).not.toContain('Restaurer cette copie ?');
    expect(bridge.restoreBackup).not.toHaveBeenCalled();

    click(buttonByText('Restaurer la copie', targetRow));
    const dialog = required<HTMLElement>('[role="dialog"]');
    click(buttonByText('Restaurer', dialog));
    expect(bridge.restoreBackup).toHaveBeenCalledWith('nexus-01-data.json.sauvegarde-20261216');
    expect(buttonByText('En cours…', dialog).disabled).toBe(true);
    expect(document.body.textContent).toContain('Restauration en cours…');

    await actAndFlush(() =>
      restoreDeferred.resolve({
        ok: true,
        data: { ok: true, file: 'nexus-01-data.json.sauvegarde-20261216', encrypted: true, models: 2, tasks: 3 },
      }),
    );
    expect(document.body.textContent).toContain('Sauvegarde restaurée : 2 modèle(s), 3 tâche(s).');
    expect(window.location.hash).toBe('#/console');
  });

  it('affiche l’erreur de restauration et ferme la confirmation', async () => {
    setupLocalBackupsBridge([backupFile()], () =>
      Promise.resolve({ ok: false, error: { code: 'RESTORE', message: 'Copie illisible.' } }),
    );
    await mountAsync(createElement(ToastProvider, null, createElement(LocalBackups)));

    click(buttonByText('Restaurer la copie'));
    const dialog = required<HTMLElement>('[role="dialog"]');
    click(buttonByText('Restaurer', dialog));
    await flush();

    expect(document.querySelector('[role="dialog"]')).toBeNull();
    expect(required<HTMLElement>('[role="alert"]').textContent).toContain('Copie illisible.');
  });

  it('masque la section quand la liste des copies échoue', async () => {
    const listBackups = vi.fn<Bridge['app']['listBackups']>(() =>
      Promise.resolve({ ok: false, error: { code: 'LIST', message: 'Liste indisponible.' } }),
    );
    installFakeNexus({
      app: {
        listBackups,
        restoreBackup: vi.fn<Bridge['app']['restoreBackup']>() as Bridge['app']['restoreBackup'],
      },
    });
    await mountAsync(createElement(ToastProvider, null, createElement(LocalBackups)));
    expect(document.body.textContent).not.toContain('Sauvegardes locales');
  });
});

describe('FullBackups avec le faux pont', () => {
  it('charge, affiche et actualise les sauvegardes complètes', async () => {
    const bridge = setupFullBackupsBridge([fullBackup()]);
    mount(createElement(ToastProvider, null, createElement(FullBackups)));

    expect(document.body.textContent).toContain('Sauvegarde complète et test de restauration');
    await advanceTimers(1);
    expect(bridge.list).toHaveBeenCalledTimes(1);
    expect(document.body.textContent).toContain('complete-20261216');
    expect(document.body.textContent).toContain('12 fichier(s)');
    expect(document.body.textContent).toContain('1,5 Mo');
    expect(document.body.textContent).toContain('cerveau inclus');

    click(buttonByText('Actualiser'));
    await flush();
    expect(bridge.list).toHaveBeenCalledTimes(2);
  });

  it('crée une sauvegarde complète avec état occupé puis notification', async () => {
    const creation = deferred<Awaited<ReturnType<Bridge['backups']['create']>>>();
    const bridge = setupFullBackupsBridge([fullBackup()]);
    bridge.create.mockImplementationOnce(() => creation.promise);
    mount(createElement(ToastProvider, null, createElement(FullBackups)));
    await advanceTimers(1);

    click(buttonByText('Créer une sauvegarde complète'));
    expect(buttonByText('Créer une sauvegarde complète').disabled).toBe(true);
    expect(bridge.create).toHaveBeenCalledTimes(1);
    expect(bridge.list).toHaveBeenCalledTimes(1);

    await actAndFlush(() =>
      creation.resolve({
        ok: true,
        data: {
          ok: true,
          name: 'complete-new',
          files: 5,
          bytes: 3072,
          brainIncluded: false,
          warnings: ['Cerveau absent.'],
        },
      }),
    );
    expect(bridge.list).toHaveBeenCalledTimes(2);
    expect(buttonByText('Créer une sauvegarde complète').disabled).toBe(false);
    expect(document.body.textContent).toContain(
      'Sauvegarde complète créée : 5 fichier(s), 3 Ko. Cerveau absent.',
    );
  });

  it('teste la restauration en succès puis en échec', async () => {
    const bridge = setupFullBackupsBridge([fullBackup()]);
    bridge.drill
      .mockResolvedValueOnce({
        ok: true,
        data: { ok: true, name: 'complete-20261216', checked: 14, problems: [] },
      })
      .mockResolvedValueOnce({
        ok: true,
        data: {
          ok: false,
          name: 'complete-20261216',
          checked: 2,
          problems: ['Empreinte invalide.', 'JSON invalide.'],
        },
      });
    mount(createElement(ToastProvider, null, createElement(FullBackups)));
    await advanceTimers(1);

    click(buttonByText('Tester la restauration'));
    await flush();
    expect(bridge.drill).toHaveBeenCalledWith('complete-20261216');
    expect(document.body.textContent).toContain('Test réussi : 14 fichier(s) copié(s)');
    expect(document.body.textContent).toContain('Test de restauration réussi : 14 fichier(s) vérifié(s).');

    click(buttonByText('Tester la restauration'));
    await flush();
    expect(document.body.textContent).toContain('Problèmes : Empreinte invalide. JSON invalide.');
    expect(document.body.textContent).toContain('Test en échec : Empreinte invalide. JSON invalide.');
  });

  it('restaure après confirmation et émet l’événement de rafraîchissement', async () => {
    const bridge = setupFullBackupsBridge([fullBackup()]);
    const onRefresh = vi.fn();
    window.addEventListener('nexus:refresh', onRefresh);
    mount(createElement(ToastProvider, null, createElement(FullBackups)));
    await advanceTimers(1);

    click(buttonByText('Restaurer'));
    const dialog = required<HTMLElement>('[role="dialog"]');
    expect(dialog.textContent).toContain('Restaurer cette sauvegarde complète ?');
    click(buttonByText('Restaurer', dialog));
    await flush();

    expect(bridge.restore).toHaveBeenCalledWith('complete-20261216');
    expect(document.querySelector('[role="dialog"]')).toBeNull();
    expect(onRefresh).toHaveBeenCalledTimes(1);
    expect(bridge.list).toHaveBeenCalledTimes(2);
    expect(document.body.textContent).toContain(
      'Restauration terminée : 9 fichier(s), cerveau restauré.',
    );
    window.removeEventListener('nexus:refresh', onRefresh);
  });

  it('affiche les erreurs des actions de sauvegarde', async () => {
    const bridge = setupFullBackupsBridge([fullBackup()]);
    bridge.create.mockResolvedValueOnce({
      ok: false,
      error: { code: 'CREATE', message: 'Disque plein.' },
    });
    bridge.drill.mockResolvedValueOnce({
      ok: false,
      error: { code: 'DRILL', message: 'Test impossible.' },
    });
    bridge.restore.mockResolvedValueOnce({
      ok: false,
      error: { code: 'RESTORE', message: 'Restauration impossible.' },
    });
    mount(createElement(ToastProvider, null, createElement(FullBackups)));
    await advanceTimers(1);

    click(buttonByText('Créer une sauvegarde complète'));
    await flush();
    expect(required<HTMLElement>('[role="alert"]').textContent).toContain('Disque plein.');
    expect(buttonByText('Créer une sauvegarde complète').disabled).toBe(false);

    click(buttonByText('Tester la restauration'));
    await flush();
    expect(required<HTMLElement>('[role="alert"]').textContent).toContain('Test impossible.');
    expect(document.body.textContent).toContain('Test impossible.');

    click(buttonByText('Restaurer'));
    const dialog = required<HTMLElement>('[role="dialog"]');
    click(buttonByText('Restaurer', dialog));
    await flush();
    expect(required<HTMLElement>('[role="alert"]').textContent).toContain(
      'Restauration impossible.',
    );
    expect(required<HTMLElement>('[role="dialog"]').textContent).toContain(
      'Restaurer cette sauvegarde complète ?',
    );
    click(buttonByText('Annuler', required<HTMLElement>('[role="dialog"]')));
    expect(document.querySelector('[role="dialog"]')).toBeNull();
  });
});
