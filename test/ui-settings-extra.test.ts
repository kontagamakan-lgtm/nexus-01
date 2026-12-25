// @vitest-environment jsdom
/* eslint-disable @typescript-eslint/no-explicit-any */
import { act, createElement, type ReactElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import ToastProvider from '../src/components/Toast';
import Settings from '../src/pages/Settings';
import AgentSettings from '../src/components/AgentSettings';
import {
  installUiBridge,
  sampleExternalToolsStatus,
  sampleMemoryStatus,
  sampleSettings,
  type UiBridge,
} from './helpers/ui-bridge';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const ok = (data: any) => ({ ok: true, data });
const ko = (message: string) => ({ ok: false, error: { code: 'TEST', message } });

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
      createElement(
        MemoryRouter,
        null,
        createElement(ToastProvider, null, element),
      ),
    );
  });
  return container;
}

async function flush(ms = 12) {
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
  await flush(6);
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

function field(id: string) {
  const found = document.getElementById(id) as HTMLInputElement | HTMLSelectElement | null;
  if (!found) throw new Error(`Champ introuvable : ${id}`);
  return found;
}

describe('Page Paramètres : fournisseur, mémoire, sauvegarde et effacement', () => {
  it('teste la clé, enregistre, gère la clé API, le cerveau et les confirmations', async () => {
    let memoryState = sampleMemoryStatus({ enabled: false, installed: false, vault: '' });
    bridge.handlers['memory.status'] = vi.fn(async () => ok(memoryState));
    bridge.handlers['memory.status'] = vi.fn(async () => ok(memoryState));
    bridge.handlers['memory.install'] = vi.fn(async () => ok({ ok: true, installed: true }));
    bridge.handlers['memory.enable'] = vi.fn(async () => {
      memoryState = sampleMemoryStatus({ enabled: true, installed: true, vault: 'C:/cerveau' });
      return ok(memoryState);
    });
    bridge.handlers['memory.disable'] = vi.fn(async () => {
      memoryState = sampleMemoryStatus({ enabled: false, installed: true, vault: 'C:/cerveau' });
      return ok(memoryState);
    });
    bridge.handlers['memory.choose'] = vi.fn(async () => ok({ canceled: false }));
    bridge.handlers['memory.open'] = vi.fn(async () => ok({ ok: true, vault: 'C:/cerveau' }));
    bridge.handlers['memory.setLimit'] = vi.fn(async (limitMb: number) => {
      memoryState = sampleMemoryStatus({ ...memoryState, limitMb });
      return ok(memoryState);
    });
    bridge.handlers['settings.test'] = vi.fn(async () => ok({ models: ['m1', 'm2'] }));
    mount(createElement(Settings));
    await flush(25);
    expect(document.body.textContent).toContain('Fournisseur');
    expect(document.body.textContent).toContain('Obsidian n’est pas installé');

    await click(buttonByText('Installer Obsidian'));
    await flush(15);
    expect(bridge.handlers['memory.install']).toHaveBeenCalled();

    await click(buttonByText('Créer le vault'));
    await flush(15);
    expect(document.body.textContent).toContain('Vault créé');
    expect(document.body.textContent).toContain('Ouvrir le dossier');

    await click(buttonByText('Changer de dossier'));
    await flush(15);
    expect(bridge.handlers['memory.choose']).toHaveBeenCalled();

    bridge.handlers['memory.choose'] = vi.fn(async () => ok({ canceled: true }));
    await click(buttonByText('Changer de dossier'));
    await flush(10);

    await click(buttonByText('Ouvrir le dossier'));
    await flush(10);
    expect(bridge.handlers['memory.open']).toHaveBeenCalled();

    await setField(field('settings-brain-size'), '0');
    expect((buttonByText('Enregistrer la taille') as HTMLButtonElement).disabled).toBe(true);
    expect(document.body.textContent).toContain('Entre 1 Mo et');

    await setField(field('settings-brain-size'), '750');
    await click(buttonByText('Enregistrer la taille'));
    await flush(15);
    expect(bridge.handlers['memory.setLimit']).toHaveBeenCalled();
    expect(document.body.textContent).toContain('Espace du cerveau enregistré');

    await click(buttonByText('Désactiver', field('settings-cerveau')));
    await flush(15);
    expect(bridge.handlers['memory.disable']).toHaveBeenCalled();

    await click(buttonByText('Tester'));
    await flush(15);
    expect(document.body.textContent).toContain('2 modèle(s) disponible(s)');

    bridge.handlers['settings.test'] = vi.fn(async () => ok({ models: [] }));
    await click(buttonByText('Tester'));
    await flush(15);
    expect(document.body.textContent).toContain('ne liste aucun modèle');

    bridge.handlers['settings.test'] = vi.fn(async () => ko('Service injoignable'));
    await click(buttonByText('Tester'));
    await flush(15);
    expect(document.body.textContent).toContain('Service injoignable');

    await click(buttonByText('Enregistrer les paramètres'));
    await flush(15);
    expect(document.body.textContent).toContain('Paramètres enregistrés');

    bridge.handlers['settings.save'] = vi.fn(async () => ko('Sauvegarde refusée'));
    await click(buttonByText('Enregistrer les paramètres'));
    await flush(15);
    expect(document.body.textContent).toContain('Sauvegarde refusée');

    bridge.handlers['settings.clearKey'] = vi.fn(async () => ko('Clé introuvable'));
    await click(buttonByText('Supprimer la clé enregistrée'));
    await click(buttonByText('Oui, supprimer'));
    await flush(15);
    expect(document.body.textContent).toContain('Clé introuvable');
    await click(buttonByText('Annuler'));

    bridge.handlers['settings.clearKey'] = vi.fn(async () => ok(sampleSettings({ hasKey: false, keyHint: '' })));
    await click(buttonByText('Supprimer la clé enregistrée'));
    await click(buttonByText('Annuler'));
    await click(buttonByText('Supprimer la clé enregistrée'));
    await click(buttonByText('Oui, supprimer'));
    await flush(15);
    expect(bridge.handlers['settings.clearKey']).toHaveBeenCalled();
    expect(document.body.textContent).toContain('Clé API supprimée');

    bridge.handlers['app.importData'] = vi.fn(async () => ok({ canceled: true }));
    await click(buttonByText('Restaurer une sauvegarde'));
    await click(buttonByText('Restaurer'));
    await flush(15);
    expect(bridge.handlers['app.importData']).toHaveBeenCalled();

    bridge.handlers['app.importData'] = vi.fn(async () => ko('Fichier illisible'));
    await click(buttonByText('Restaurer une sauvegarde'));
    await click(buttonByText('Restaurer'));
    await flush(15);
    expect(document.body.textContent).toContain('Fichier illisible');

    bridge.handlers['app.wipeData'] = vi.fn(async () => ko('Effacement impossible'));
    await click(buttonByText('Effacer toutes mes données'));
    const wipeCheckbox = document.querySelector('[role="dialog"] input[type="checkbox"]') as HTMLInputElement;
    await click(wipeCheckbox);
    await click(buttonByText('Tout effacer'));
    await flush(15);
    expect(bridge.handlers['app.wipeData']).toHaveBeenCalledWith({ removeBackups: true });
    expect(document.body.textContent).toContain('Effacement impossible');
  });

  it('plafonne le curseur maxParallel à 2 pour Groq et affiche le rôle du 3e modèle', async () => {
    const groqBase = 'https://api.groq.com/openai/v1';
    bridge.handlers['settings.get'] = vi.fn(async () =>
      ok(sampleSettings({ baseUrl: groqBase, hasKey: true, keyHint: '••••groq', maxParallel: 3 })),
    );
    const save = vi.fn(async (payload: any) => ok(sampleSettings({ ...payload, baseUrl: groqBase })));
    bridge.handlers['settings.save'] = save;
    mount(createElement(Settings));
    await flush(30);
    expect(document.body.textContent).toContain('Le 3e modèle sert de juge');
    const slider = field('settings-parallel') as HTMLInputElement;
    expect(slider.max).toBe('2');
    expect(slider.value).toBe('2');
    await click(buttonByText('Enregistrer les paramètres'));
    await flush(15);
    expect(save).toHaveBeenCalledWith(expect.objectContaining({ maxParallel: 2 }));
  });

  it('règle le seuil de réussite du juge à 50 par défaut et l’enregistre', async () => {
    mount(createElement(Settings));
    await flush(25);
    expect(document.body.textContent).toContain('Seuil de réussite du juge');
    const threshold = field('settings-judge-threshold') as HTMLInputElement;
    expect(threshold.value).toBe('50');
    await setField(threshold, '65');
    await click(buttonByText('Enregistrer les paramètres'));
    await flush(15);
    expect(bridge.handlers['settings.save']).toHaveBeenCalledWith(
      expect.objectContaining({ judgePassThreshold: 65 }),
    );
    expect(document.body.textContent).toContain('Paramètres enregistrés');
  });

  it('affiche l’erreur de chargement et les erreurs mémoire', async () => {
    bridge.handlers['memory.status'] = vi.fn(async () => ok(sampleMemoryStatus()));
    bridge.handlers['settings.get'] = vi.fn(async () => ko('Réglages indisponibles'));
    mount(createElement(Settings));
    await flush(25);
    expect(document.body.textContent).toContain('Réglages indisponibles');
  });

  it('gère les échecs des actions mémoire', async () => {
    bridge.handlers['memory.status'] = vi.fn(async () => ok(sampleMemoryStatus({ enabled: false, installed: true })));
    bridge.handlers['memory.install'] = vi.fn(async () => ko('Installation refusée'));
    bridge.handlers['memory.enable'] = vi.fn(async () => ok(sampleMemoryStatus()));
    mount(createElement(Settings));
    await flush(25);
    bridge.handlers['memory.status'] = vi.fn(async () => ok(sampleMemoryStatus({ enabled: true, installed: true })));
    await click(buttonByText('Créer le vault'));
    await flush(15);
    expect(bridge.handlers['memory.enable']).toHaveBeenCalled();
    await click(buttonByText('Changer de dossier'));
    await flush(15);
    expect(bridge.handlers['memory.choose']).toHaveBeenCalled();
    bridge.handlers['memory.choose'] = vi.fn(async () => ko('Choix impossible'));
    await click(buttonByText('Changer de dossier'));
    await flush(15);
    expect(document.body.textContent).toContain('Choix impossible');
  });

  it('relance l’assistant des outils externes depuis Paramètres après le premier démarrage', async () => {
    bridge.handlers['settings.get'] = vi.fn(async () => ok(sampleSettings({ onboardingDone: true })));
    const base = sampleExternalToolsStatus();
    const missing = base.items.map((item: any) => (item.id === 'hex'
      ? { ...item, installed: false, installable: true, detail: '' }
      : item));
    const status = vi.fn()
      .mockResolvedValueOnce(ok(sampleExternalToolsStatus({ items: missing })))
      .mockResolvedValueOnce(ok(base))
      .mockResolvedValue(ok(base));
    bridge.handlers['tools.status'] = status;
    const install = vi.fn(async (id: string) => ok({
      id, ok: true, installed: true, alreadyInstalled: false, restartRequired: true, message: `${id} installé.`,
    }));
    bridge.handlers['tools.install'] = install;

    mount(createElement(Settings));
    await flush(25);

    const launcher = buttonByText('Relancer l’assistant d’installation des outils externes');
    expect(launcher.getAttribute('aria-expanded')).toBe('false');
    expect(document.querySelector('section[aria-labelledby="external-tools-heading"]')).toBeNull();
    expect(status).not.toHaveBeenCalled();

    await click(launcher);
    await flush(25);
    expect(status).toHaveBeenCalledTimes(1);
    expect(launcher.getAttribute('aria-expanded')).toBe('true');
    expect(document.querySelector('section[aria-labelledby="external-tools-heading"]')).toBeTruthy();
    expect(document.body.textContent).toContain('9/10 prêts');

    await click(buttonByText('Installer les outils manquants'));
    await flush(30);
    expect(install).toHaveBeenCalledWith('hex');
    expect(status).toHaveBeenCalledTimes(2);
    expect(document.body.textContent).toContain('10/10 prêts');
    expect(document.body.textContent).toContain('1 outil(s) installé(s).');
    expect(document.body.textContent).toContain('Redémarrez NEXUS-01');

    await click(buttonByText('Fermer l’assistant d’installation des outils externes'));
    expect(document.querySelector('section[aria-labelledby="external-tools-heading"]')).toBeNull();

    await click(buttonByText('Relancer l’assistant d’installation des outils externes'));
    await flush(25);
    expect(status).toHaveBeenCalledTimes(3);
    expect(document.querySelector('section[aria-labelledby="external-tools-heading"]')).toBeTruthy();
  });
});

describe('Réglages agent : dossiers, fournisseurs de secours et sauvegarde', () => {
  it('choisit un dossier, gère les fournisseurs et enregistre', async () => {
    bridge.handlers['settings.get'] = vi.fn(async () =>
      ok(sampleSettings({ providers: [], allowedRoot: 'C:/travail' })),
    );
    const save = vi.fn(async (payload: any) => ok(sampleSettings(payload)));
    bridge.handlers['settings.save'] = save;
    mount(createElement(AgentSettings));
    await flush(25);
    expect(document.body.textContent).toContain('Dossier de travail autorisé');
    expect(document.body.textContent).toContain('Routes actives');

    await click(buttonByText('Choisir'));
    await flush(15);
    expect((field('agent-root') as HTMLInputElement).value).toBe('C:/nouveau-dossier');

    await click(buttonByText('Ajouter un fournisseur'));
    await click(buttonByText('Ajouter Magnitude (secours local)'));
    expect(document.body.textContent).toContain('Fournisseur de secours 1');
    expect(document.body.textContent).toContain('Fournisseur de secours 2');

    await setField(document.querySelector('[aria-label="Nom du fournisseur de secours 1"]') as HTMLInputElement, 'Secours local');
    await setField(document.querySelector('[aria-label="Modèle API du fournisseur de secours 1"]') as HTMLInputElement, 'modele-secours');
    await setField(document.querySelector('[aria-label="Adresse API du fournisseur de secours 1"]') as HTMLInputElement, 'https://secours.test/v1');
    await setField(document.querySelector('[aria-label="Clé API du fournisseur de secours 1"]') as HTMLInputElement, 'sk-test');

    await click(buttonByText('Retirer'));
    await click(buttonByText('Retirer'));

    await click(buttonByText('Ajouter un fournisseur'));
    await click(buttonByText('Enregistrer les réglages agent'));
    await flush(20);
    expect(save).toHaveBeenCalled();
    expect(document.body.textContent).toContain('Réglages agent enregistrés');

    await click(buttonByText('Ajouter Magnitude (secours local)'));
    await setField(document.querySelector('[aria-label="Nom du fournisseur de secours 1"]') as HTMLInputElement, 'Magnitude locale');
    await click(buttonByText('Enregistrer les réglages agent'));
    await flush(15);
    expect(document.body.textContent).toContain('Réglages agent enregistrés');

    bridge.handlers['settings.save'] = vi.fn(async () => ko('Enregistrement refusé'));
    await click(buttonByText('Enregistrer les réglages agent'));
    await flush(15);
    expect(document.body.textContent).toContain('Enregistrement refusé');

    bridge.handlers['settings.save'] = vi.fn(async () => ko('Toujours refusé'));
    bridge.handlers['budget.summary'] = vi.fn(async () => ko('Budget indisponible'));
    bridge.handlers['routes.status'] = vi.fn(async () => ok({ count: 0, routes: [] }));
    await click(buttonByText('Enregistrer les réglages agent'));
    await flush(15);
    expect(document.body.textContent).toContain('Toujours refusé');
  });

  it('affiche un toast si le chargement échoue et gère le dossier annulé', async () => {
    bridge.handlers['settings.get'] = vi.fn(async () => ko('Réglages agent illisibles'));
    mount(createElement(AgentSettings));
    await flush(25);
    expect(document.body.textContent).toContain('Réglages agent illisibles');
    await act(async () => {
      root?.unmount();
    });
    root = null;
    container?.remove();
    container = null;
    document.body.innerHTML = '';

    bridge.handlers['settings.get'] = vi.fn(async () => ok(sampleSettings({ providers: [] })));
    bridge.handlers['agent.pickFolder'] = vi.fn(async () => ok({ canceled: true }));
    mount(createElement(AgentSettings));
    await flush(25);
    await click(buttonByText('Choisir'));
    await flush(10);
    bridge.handlers['agent.pickFolder'] = vi.fn(async () => ko('Dossier refusé'));
    await click(buttonByText('Choisir'));
    await flush(15);
    expect(document.body.textContent).toContain('Dossier refusé');
  });
});
