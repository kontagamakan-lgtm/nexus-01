// @vitest-environment jsdom
/* eslint-disable @typescript-eslint/no-explicit-any */
import { act, createElement, type ReactElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import ToastProvider from '../src/components/Toast';
import {
  installUiBridge,
  sampleMagnitudeStatus,
  samplePrintProfiles,
  sampleScultaStatus,
  sampleSettings,
  type UiBridge,
} from './helpers/ui-bridge';
import MagnitudePanel from '../src/components/MagnitudePanel';
import ScultaPanel from '../src/components/ScultaPanel';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const fail = (message: string) => vi.fn(async () => ({ ok: false, error: { code: 'TEST', message } }));

let bridge: UiBridge;
let root: Root | null = null;
let container: HTMLDivElement | null = null;

beforeEach(() => {
  bridge = installUiBridge();
  bridge.install();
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

async function flush(ms = 6) {
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, ms));
  });
}

function buttonByText(label: string | RegExp, scope: ParentNode = document): HTMLButtonElement {
  const found = Array.from(scope.querySelectorAll('button')).find((item) => {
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

async function setField(el: HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement, value: string) {
  const proto = el instanceof HTMLSelectElement
    ? HTMLSelectElement.prototype
    : el instanceof HTMLTextAreaElement
      ? HTMLTextAreaElement.prototype
      : HTMLInputElement.prototype;
  const setter = Object.getOwnPropertyDescriptor(proto, 'value')?.set;
  await act(async () => {
    if (setter) setter.call(el, value);
    else el.value = value;
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
  });
}

async function unmount() {
  if (root) act(() => root?.unmount());
  if (container) container.remove();
  root = null;
  container = null;
  document.body.innerHTML = '';
}

describe('MagnitudePanel', () => {
  it('pilote le moteur, les modèles, la recherche et les réglages', async () => {
    bridge.handlers['settings.get'] = vi.fn(async () => ({
      ok: true,
      data: sampleSettings({ hasMagnitudeKey: true, magnitudeKeyHint: 'mg-…1234', magnitudePinnedVersion: '' }),
    }));
    bridge.handlers['magnitude.modelSearch'] = vi.fn(async () => ({
      ok: true,
      data: {
        ok: true,
        data: {
          results: [
            {
              id: 'hf/qwen3-8b', description: 'Modèle Qwen 3', size_gb: 5.1, quantization: 'Q4', downloads: 1500,
              detail: { licence: 'Apache-2.0', notes: 'Recommandé pour le code' },
            },
            'modele-simple',
          ],
        },
      },
    }));
    bridge.handlers['magnitude.folders'] = vi.fn(async () => ({
      ok: true,
      data: {
        ok: true,
        data: {
          folders: [
            { path: 'C:/modeles/gguf', enabled: true, models: ['a', 'b'] },
            { name: 'D:/autres', enabled: false, models: 3 },
            { id: '' },
          ],
        },
      },
    }));
    bridge.handlers['magnitude.parallel'] = vi.fn(async () => ({
      ok: true,
      data: { recommended: 4, vramGB: null, ramGB: null, reason: 'RAM disponible', warning: 'VRAM non détectée' },
    }));
    bridge.handlers['magnitude.recommend'] = vi.fn(async () => ({
      ok: true,
      data: {
        ok: true, raw: { brut: true }, parallel: { recommended: 2, vramGB: 8, ramGB: 16, reason: 'OK', warning: '' }, warning: 'Modèle lourd conseillé',
        models: [
          { modelId: 'qwen3:4b', size: '2.5 Go', quantization: 'Q4', detail: { note: 'léger' } },
          { id: 'phi3', name: 'Phi 3', size_gb: 3.8 },
        ],
      },
    }));
    const onSettingsUpdated = vi.fn();
    const onParallelUpdated = vi.fn();
    mount(createElement(MagnitudePanel, { onSettingsUpdated, onParallelUpdated }));
    await flush(20);
    expect(document.body.textContent).toContain('Moteur Magnitude prêt');
    expect(document.body.textContent).toContain('qwen3:8b');
    expect(document.body.textContent).toContain('llama3:8b');
    expect(document.body.textContent).toContain('Chargé(s) : qwen3:8b');
    expect(document.body.textContent).toContain('Téléchargements en cours');
    expect(document.body.textContent).toContain('loading (chargement 70 %)');
    expect(document.body.textContent).toContain('unloaded');
    expect(document.body.textContent).toContain('queued');
    expect(document.body.textContent).toContain('Taille : 5.2 Go');

    await clickButton('Actualiser');
    await flush(10);
    await clickButton(/Démarrer le moteur/);
    await flush(10);
    expect(bridge.handlers['magnitude.start']).toHaveBeenCalled();
    await clickButton(/Arrêter \(NEXUS-01\)/);
    await flush(10);
    expect(bridge.handlers['magnitude.stop']).toHaveBeenCalled();
    await clickButton(/Ouvrir l’app Magnitude/);
    await flush(10);
    expect(bridge.handlers['magnitude.openApp']).toHaveBeenCalled();

    await clickButton('Enregistrer et utiliser comme fournisseur principal');
    await flush(10);
    expect(bridge.handlers['magnitude.saveRemote']).toHaveBeenCalledWith(expect.objectContaining({ applyToPrimary: true, autoStart: true }));
    expect(onSettingsUpdated).toHaveBeenCalled();

    await setField(document.getElementById('magnitude-url') as HTMLInputElement, 'http://192.168.1.20:10100/inference/v1');
    expect(document.body.textContent).toContain('HTTP simple distant');
    await setField(document.getElementById('magnitude-network-key') as HTMLInputElement, 'cle-reseau');
    await clickButton('Enregistrer et utiliser comme fournisseur principal');
    await flush(10);
    expect(bridge.handlers['magnitude.saveRemote']).toHaveBeenLastCalledWith(expect.objectContaining({ apiKey: 'cle-reseau' }));
    bridge.handlers['settings.get'] = vi.fn(async () => ({ ok: true, data: sampleSettings({ hasMagnitudeKey: true, magnitudeKeyHint: 'mg-…1234' }) }));
    await unmount();

    bridge.handlers['magnitude.saveRemote'] = vi.fn(async () => ({
      ok: true,
      data: sampleSettings({ hasMagnitudeKey: false }),
    }));
    mount(createElement(MagnitudePanel, { onSettingsUpdated, onParallelUpdated }));
    await flush(20);
    await clickButton('Effacer la clé réseau');
    await flush(10);
    expect(bridge.handlers['magnitude.saveRemote']).toHaveBeenLastCalledWith(expect.objectContaining({ clearKey: true }));

    const loadButtons = Array.from(document.querySelectorAll('button')).filter((b) => b.textContent?.trim() === 'Charger le modèle');
    await click(loadButtons[0]);
    await flush(10);
    expect(bridge.handlers['magnitude.modelLoad']).toHaveBeenCalledWith('qwen3:8b');
    await click(Array.from(document.querySelectorAll('button')).filter((b) => b.textContent?.trim() === 'Décharger')[1]);
    await flush(10);
    expect(bridge.handlers['magnitude.modelStop']).toHaveBeenCalledWith('llama3:8b');
    await click(Array.from(document.querySelectorAll('button')).filter((b) => b.textContent?.trim() === 'Détails')[0]);
    await flush(10);
    expect(bridge.handlers['magnitude.modelShow']).toHaveBeenCalledWith('qwen3:8b');
    expect(document.body.textContent).toContain('Détails : qwen3:8b');
    expect(document.body.textContent).toContain('"drafter": "qwen"');
    await click(Array.from(document.querySelectorAll('button')).filter((b) => b.textContent?.trim() === 'Désactiver')[0]);
    await flush(10);
    expect(bridge.handlers['magnitude.modelToggle']).toHaveBeenCalledWith('qwen3:8b', 'disable');
    bridge.handlers['magnitude.models'] = vi.fn(async () => ({
      ok: true,
      data: { ok: true, data: { models: [{ modelId: 'qwen3:8b', loaded: false, enabled: false, size_gb: 4.7, detail: { size: '4.7 Go' } }] } },
    }));
    await clickButton('Actualiser');
    await flush(10);
    await click(Array.from(document.querySelectorAll('button')).filter((b) => b.textContent?.trim() === 'Activer')[0]);
    await flush(10);
    expect(bridge.handlers['magnitude.modelToggle']).toHaveBeenCalledWith('qwen3:8b', 'enable');

    await setField(document.getElementById('magnitude-context') as HTMLInputElement, '48k');
    await clickButton('Régler');
    await flush(10);
    expect(bridge.handlers['magnitude.modelContext']).toHaveBeenCalledWith('qwen3:8b', '48k');
    await setField(document.getElementById('magnitude-context') as HTMLInputElement, '');
    await clickButton('Régler');
    await flush(10);
    expect(document.body.textContent).toContain('Indiquez auto, une taille comme 48k');
    await setField(document.getElementById('magnitude-drafter') as HTMLInputElement, 'qwen3:0.5b');
    await clickButton('Appliquer');
    await flush(10);
    expect(bridge.handlers['magnitude.modelDrafter']).toHaveBeenCalledWith('qwen3:8b', 'qwen3:0.5b');
    await setField(document.getElementById('magnitude-drafter') as HTMLInputElement, '');
    await clickButton('Appliquer');
    await flush(10);
    expect(document.body.textContent).toContain('Indiquez le drafter à utiliser.');

    const searchInput = document.querySelector('input[aria-label="Rechercher un modèle Hugging Face"]') as HTMLInputElement;
    await setField(searchInput, 'qwen');
    await act(async () => {
      searchInput.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    });
    await flush(10);
    expect(bridge.handlers['magnitude.modelSearch']).toHaveBeenCalledWith('qwen');
    expect(document.body.textContent).toContain('hf/qwen3-8b');
    expect(document.body.textContent).toContain('Modèle Qwen 3');
    expect(document.body.textContent).toContain('modele-simple');
    await clickButton(/Télécharger/);
    await flush(10);
    expect(bridge.handlers['magnitude.modelPull']).toHaveBeenCalledWith('hf/qwen3-8b');
    const cancels = Array.from(document.querySelectorAll('button')).filter((b) => b.textContent?.trim() === 'Annuler');
    await click(cancels[0]);
    await flush(10);
    expect(bridge.handlers['magnitude.modelCancel']).toHaveBeenCalledWith('hf/qwen3-8b');

    await clickButton(/Conseiller maxParallel/);
    await flush(10);
    expect(document.body.textContent).toContain('VRAM non détectée');
    await click(Array.from(document.querySelectorAll('button')).filter((b) => b.textContent?.trim() === 'Appliquer').at(-1) as HTMLButtonElement);
    await flush(20);
    expect(bridge.handlers['settings.save']).toHaveBeenCalledWith({ maxParallel: 4 });
    expect(onParallelUpdated).toHaveBeenCalledWith(4);

    await clickButton(/Recommander des modèles/);
    await flush(10);
    expect(document.body.textContent).toContain('qwen3:4b');
    expect(document.body.textContent).toContain('Modèle lourd conseillé');
    expect(document.body.textContent).toContain('Phi 3');

    await clickButton(/Diagnostic matériel/);
    await flush(10);
    expect(document.body.textContent).toContain('RTX 4090');
    expect(document.body.textContent).toContain('GPU 0');
    expect(document.body.textContent).toContain('44G');
    await setField(document.getElementById('magnitude-device-selection') as HTMLInputElement, '1 2');
    await clickButton('Appliquer la sélection GPU');
    await flush(10);
    expect(bridge.handlers['magnitude.deviceSet']).toHaveBeenCalledWith('1 2');
    await setField(document.getElementById('magnitude-device-selection') as HTMLInputElement, '');
    await clickButton('Appliquer la sélection GPU');
    await flush(10);
    expect(document.body.textContent).toContain('Indiquez auto ou un ou plusieurs numéros');

    await clickButton('Appliquer mémoire');
    await flush(10);
    expect(document.body.textContent).toContain('Renseignez au moins une limite mémoire');
    await setField(document.getElementById('magnitude-ram-max') as HTMLInputElement, '44G');
    await setField(document.getElementById('magnitude-ram-reserve') as HTMLInputElement, '8G');
    await setField(document.getElementById('magnitude-vram-max') as HTMLInputElement, '20G');
    await setField(document.getElementById('magnitude-vram-reserve') as HTMLInputElement, '2G');
    await setField(document.getElementById('magnitude-memory-device') as HTMLInputElement, '1');
    await clickButton('Appliquer mémoire');
    await flush(10);
    expect(bridge.handlers['magnitude.memorySet']).toHaveBeenCalledWith({ ramMax: '44G', ramReserve: '8G', vramMax: '20G', vramReserve: '2G', device: '1' });
    await clickButton('Réinitialiser mémoire');
    await flush(10);
    expect(bridge.handlers['magnitude.memoryReset']).toHaveBeenCalled();

    await clickButton('Lister');
    await flush(10);
    expect(document.body.textContent).toContain('C:/modeles/gguf · 2 modèle(s)');
    expect(document.body.textContent).toContain('D:/autres · 3 modèle(s)');
    const folderLi = (text: string) => Array.from(document.querySelectorAll('li')).find((li) => (li.textContent || '').includes(text)) as HTMLLIElement;
    await click(buttonByText('Désactiver', folderLi('C:/modeles/gguf')));
    await flush(10);
    expect(bridge.handlers['magnitude.folderToggle']).toHaveBeenCalledWith('C:/modeles/gguf', 'disable');
    await click(buttonByText('Activer', folderLi('D:/autres')));
    await flush(10);
    expect(bridge.handlers['magnitude.folderToggle']).toHaveBeenCalledWith('D:/autres', 'enable');
    const folderInput = document.querySelector('input[aria-label="Dossier GGUF à ajouter"]') as HTMLInputElement;
    await setField(folderInput, 'C:/nouveaux');
    await clickButton('Ajouter');
    await flush(10);
    expect(bridge.handlers['magnitude.folderAdd']).toHaveBeenCalledWith('C:/nouveaux');

    await clickButton('Vérifier le compte HF');
    await flush(10);
    expect(document.body.textContent).toContain('authenticated');
    await clickButton('Vérifier');
    await flush(10);
    expect(bridge.handlers['magnitude.updateCheck']).toHaveBeenCalled();
    await clickButton('Statut');
    await flush(10);
    expect(bridge.handlers['magnitude.updateStatus']).toHaveBeenCalled();
    await clickButton('Installer la mise à jour');
    await flush(10);
    expect(bridge.handlers['magnitude.updateInstall']).toHaveBeenCalled();
    await clickButton('Épingler la version');
    await flush(10);
    expect(bridge.handlers['magnitude.updatePin']).toHaveBeenCalled();
    expect(document.body.textContent).toContain('Version Magnitude épinglée.');

    await clickButton(/Copier le diagnostic/);
    await flush(10);
    expect(bridge.handlers['magnitude.copyDiagnostic']).toHaveBeenCalled();
    await clickButton('Afficher le diagnostic');
    await flush(10);
    expect(document.body.textContent).toContain('Diagnostic Magnitude complet');

    await click(Array.from(document.querySelectorAll('button')).filter((b) => b.textContent?.trim() === 'Supprimer')[0]);
    const dialog = document.querySelector('[role="dialog"]');
    if (!dialog) throw new Error('Dialogue absent');
    await click(buttonByText('Annuler', dialog));
    expect(document.querySelector('[role="dialog"]')).toBeNull();
    await click(Array.from(document.querySelectorAll('button')).filter((b) => b.textContent?.trim() === 'Supprimer')[0]);
    const confirmDialog = document.querySelector('[role="dialog"]');
    if (!confirmDialog) throw new Error('Dialogue absent');
    await click(buttonByText('Supprimer', confirmDialog));
    await flush(10);
    expect(bridge.handlers['magnitude.modelRemove']).toHaveBeenCalledWith('qwen3:8b');
  });

  it('couvre le moteur absent, l’échec de chargement et les erreurs d’action', async () => {
    bridge.handlers['settings.get'] = vi.fn(async () => ({ ok: true, data: sampleSettings({ magnitudePinnedVersion: '1.0.0' }) }));
    bridge.handlers['magnitude.status'] = vi.fn(async () => ({
      ok: true,
      data: sampleMagnitudeStatus({ installed: false, engineReady: false, owned: false, pid: null, plainHttpRemote: true, pinnedVersion: '1.0.0', logs: [], healthError: 'Connexion refusée', lastError: 'absent' }),
    }));
    bridge.handlers['magnitude.start'] = vi.fn(async () => ({
      ok: true,
      data: { ...sampleMagnitudeStatus({ engineReady: false }), action: { error: 'Démarrage refusé' } },
    }));
    bridge.handlers['magnitude.stop'] = vi.fn(async () => ({
      ok: true,
      data: { action: { stopped: false, reason: 'Serveur externe conservé' }, status: sampleMagnitudeStatus({ owned: false }) },
    }));
    mount(createElement(MagnitudePanel));
    await flush(20);
    expect(document.body.textContent).toContain('Moteur Magnitude absent');
    expect(document.body.textContent).toContain('CLI Magnitude introuvable');
    expect(document.body.textContent).toContain('CLI');
    expect(document.body.textContent).toContain('Connexion refusée');
    expect(document.body.textContent).toContain('non (externe ou absent)');
    expect(document.body.textContent).toContain('Connexion HTTP simple vers un serveur distant');
    expect(document.body.textContent).toContain('Aucune sortie du moteur capturée');
    expect(document.body.textContent).toContain('Aucun modèle détecté.');
    expect(document.body.textContent).toContain('Désépingler 1.0.0');
    expect((buttonByText('Démarrer le moteur') as HTMLButtonElement).disabled).toBe(false);
    expect((buttonByText(/Arrêter \(NEXUS-01\)/) as HTMLButtonElement).disabled).toBe(true);
    expect((buttonByText(/Ouvrir l’app Magnitude/) as HTMLButtonElement).disabled).toBe(true);
    await clickButton(/Démarrer le moteur/);
    await flush(10);
    expect(document.body.textContent).toContain('Démarrage refusé');
    await clickButton('Désépingler 1.0.0');
    await flush(10);
    expect(bridge.handlers['magnitude.updateUnpin']).toHaveBeenCalled();
    expect(document.body.textContent).toContain('Version Magnitude désépinglée.');
    bridge.handlers['magnitude.status'] = vi.fn(async () => ({
      ok: true,
      data: sampleMagnitudeStatus({ installed: true, engineReady: true, owned: true, models: ['x'] }),
    }));
    bridge.handlers['magnitude.models'] = fail('liste HS');
    await clickButton('Actualiser');
    await flush(10);
    bridge.handlers['magnitude.models'] = vi.fn(async () => ({ ok: true, data: { ok: true, data: { models: [] } } }));
    await clickButton('Actualiser');
    await flush(10);
    expect(document.body.textContent).toContain('Aucun modèle installé');
    bridge.handlers['magnitude.models'] = vi.fn(async () => ({ ok: true, data: { ok: true, data: { models: [{ modelId: 'seul', loaded: false, enabled: false, size_bytes: 1000, detail: { quant: 'Q8' } }] } } }));
    await clickButton('Actualiser');
    await flush(10);
    expect(document.body.textContent).toContain('Premier appel long');
    expect(document.body.textContent).toContain('Activer');

    await setField(document.getElementById('magnitude-context') as HTMLInputElement, 'auto');
    bridge.handlers['magnitude.modelContext'] = fail('Contexte refusé');
    await clickButton('Régler');
    await flush(10);
    expect(document.body.textContent).toContain('Contexte refusé');
    await clickButton('Détails');
    await flush(2);

    bridge.handlers['magnitude.status'] = fail('Moteur injoignable');
    await unmount();
    mount(createElement(MagnitudePanel));
    await flush(20);
    expect(document.body.textContent).toContain('Moteur injoignable');

    bridge.handlers['magnitude.status'] = vi.fn(async () => ({
      ok: true,
      data: sampleMagnitudeStatus({ engineReady: true }),
    }));
    bridge.handlers['magnitude.models'] = vi.fn(async () => ({ ok: true, data: { ok: true, data: ['modele-simple', { id: 'm9', running: true }] } }));
    bridge.handlers['magnitude.recommend'] = vi.fn(async () => ({
      ok: true,
      data: { ok: true, raw: { brut: true }, models: [], parallel: null, warning: '' },
    }));
    bridge.handlers['magnitude.parallel'] = fail('Parallel indisponible');
    bridge.handlers['magnitude.start'] = vi.fn(async () => ({
      ok: true,
      data: { ...sampleMagnitudeStatus({ engineReady: true }), action: { started: true, ready: true } },
    }));
    await unmount();
    mount(createElement(MagnitudePanel));
    await flush(20);
    expect(document.body.textContent).toContain('modele-simple');
    expect(document.body.textContent).toContain('m9');
    expect(document.body.textContent).toContain('Chargé(s) : m9');
  });

  it('gère les erreurs des actions, le parallélisme et les options mémoire', async () => {
    mount(createElement(MagnitudePanel));
    await flush(20);
    bridge.handlers['magnitude.start'] = fail('Start HS');
    await clickButton(/Démarrer le moteur/);
    await flush(10);
    expect(document.body.textContent).toContain('Start HS');
    bridge.handlers['magnitude.stop'] = fail('Stop HS');
    await clickButton(/Arrêter \(NEXUS-01\)/);
    await flush(10);
    expect(document.body.textContent).toContain('Stop HS');
    bridge.handlers['magnitude.saveRemote'] = fail('URL refusée');
    await clickButton('Enregistrer et utiliser comme fournisseur principal');
    await flush(10);
    expect(document.body.textContent).toContain('URL refusée');
    await clickButton(/Conseiller maxParallel/);
    await flush(10);
    expect(document.body.textContent).toContain('maxParallel conseillé');
    bridge.handlers['magnitude.parallel'] = vi.fn(async () => ({
      ok: true,
      data: { recommended: 2, vramGB: 12, ramGB: 32, reason: 'Suffisant', warning: '' },
    }));
    await clickButton(/Conseiller maxParallel/);
    await flush(10);
    await click(Array.from(document.querySelectorAll('button')).filter((b) => b.textContent?.trim() === 'Appliquer').at(-1) as HTMLButtonElement);
    await flush(10);
    expect(bridge.calls.some((c) => c.group === 'settings' && c.method === 'save' && c.args[0]?.maxParallel === 2)).toBe(true);
    bridge.handlers['magnitude.recommend'] = vi.fn(async () => ({ ok: true, data: { ok: true, raw: { brut: true }, models: [], parallel: null, warning: '' } }));
    await clickButton(/Recommander des modèles/);
    await flush(10);
    expect(document.body.textContent).toContain('brut');
    bridge.handlers['magnitude.copyDiagnostic'] = fail('Copie refusée');
    await clickButton(/Copier le diagnostic/);
    await flush(10);
    expect(document.body.textContent).toContain('Copie refusée');
    bridge.handlers['magnitude.updateCheck'] = fail('Mise à jour HS');
    await clickButton('Vérifier');
    await flush(10);
    expect(document.body.textContent).toContain('Mise à jour HS');
    bridge.handlers['magnitude.modelLoad'] = fail('Chargement HS');
    await click(Array.from(document.querySelectorAll('button')).filter((b) => b.textContent?.trim() === 'Charger le modèle')[0]);
    await flush(10);
    expect(document.body.textContent).toContain('Chargement HS');
    bridge.handlers['magnitude.modelPull'] = fail('Téléchargement HS');
    const searchInput = document.querySelector('input[aria-label="Rechercher un modèle Hugging Face"]') as HTMLInputElement;
    await setField(searchInput, 'abc');
    await clickButton('Rechercher');
    await flush(10);
    expect(document.body.textContent).toContain('hf/qwen3');
    await clickButton(/Télécharger/);
    await flush(10);
    expect(document.body.textContent).toContain('Téléchargement HS');

    bridge.handlers['magnitude.devices'] = fail('GPU indisponible');
    bridge.handlers['magnitude.memory'] = fail('Mémoire indisponible');
    await clickButton(/Diagnostic matériel/);
    await flush(10);
    expect(document.body.textContent).toContain('GPU indisponible');
    expect(document.body.textContent).toContain('Mémoire indisponible');
    bridge.handlers['magnitude.hardware'] = fail('Matériel indisponible');
    await clickButton(/Diagnostic matériel/);
    await flush(10);
    expect(document.body.textContent).toContain('Matériel indisponible');
    bridge.handlers['magnitude.devices'] = vi.fn(async () => ({ ok: true, data: { devices: [] } }));
    bridge.handlers['magnitude.memory'] = vi.fn(async () => ({ ok: true, data: { ramMax: 'auto' } }));
    await setField(document.getElementById('magnitude-device-selection') as HTMLInputElement, '0');
    await clickButton('Appliquer la sélection GPU');
    await flush(10);
    await clickButton('Réinitialiser mémoire');
    await flush(10);
    expect(bridge.handlers['magnitude.memoryReset']).toHaveBeenCalled();
    bridge.handlers['magnitude.folders'] = fail('Dossiers indisponibles');
    await clickButton('Lister');
    await flush(10);
    expect(document.body.textContent).toContain('Dossiers indisponibles');
  });

  it('gère les erreurs de réglages, le modèle sans données et la recherche vide', async () => {
    bridge.handlers['settings.get'] = fail('Réglages HS');
    mount(createElement(MagnitudePanel));
    await flush(20);
    expect(document.body.textContent).toContain('qwen3:8b');
    const searchInput = document.querySelector('input[aria-label="Rechercher un modèle Hugging Face"]') as HTMLInputElement;
    await setField(searchInput, 'introuvable');
    bridge.handlers['magnitude.modelSearch'] = vi.fn(async () => ({ ok: true, data: { ok: true, data: { results: [] } } }));
    await clickButton('Rechercher');
    await flush(10);
    expect(document.body.textContent).toContain('Aucun modèle trouvé pour cette recherche.');
    bridge.handlers['magnitude.modelSearch'] = fail('Recherche HS');
    await clickButton('Rechercher');
    await flush(10);
    expect(document.body.textContent).toContain('Recherche HS');
    await click(Array.from(document.querySelectorAll('button')).filter((b) => b.textContent?.trim() === 'Détails')[0]);
    await flush(10);
    expect(document.body.textContent).toContain('Détails : qwen3:8b');
    bridge.handlers['magnitude.modelContext'] = vi.fn(async () => ({ ok: true }));
    await clickButton('Régler');
    await flush(10);
    expect(document.body.textContent).toContain('Contexte du modèle réglé.');
    expect(document.querySelector('details summary')?.textContent).toContain('Contrôle avancé');
  });
});

describe('ScultaPanel', () => {
  it('affiche l’état, teste, copie le diagnostic, charge les profils et enregistre', async () => {
    const onSettingsUpdated = vi.fn();
    bridge.handlers['settings.get'] = vi.fn(async () => ({
      ok: true,
      data: sampleSettings({ scultaEnabled: true, scultaPrintEnabled: true, scultaUnit: 'cm', scultaPrinter: 'Bambu A1', scultaMaterial: 'PLA' }),
    }));
    bridge.handlers['sculta.printProfiles'] = vi.fn(async () => ({
      ok: true,
      data: samplePrintProfiles({
        printers: [
          { id: 'bambu-a1', name: 'Bambu A1', multi_material_slots: 4, build_volume_mm: [256, 256, 256] },
          { id: 'sans-infos', name: '', build_volume_mm: 'non' },
          { id: '', name: 'Sans identifiant' },
        ],
        materials: [
          { id: 'pla', name: 'PLA', tech: 'FDM', max_overhang_deg: 45 },
          { id: 'petg', name: '' },
          { id: '', name: 'Sans identifiant' },
        ],
      }),
    }));
    mount(createElement(ScultaPanel, { onSettingsUpdated }));
    await flush(20);
    expect(document.body.textContent).toContain('CLI Sculta prête (0.9.0)');
    expect(document.body.textContent).toContain('sculta-print prête (0.4.0)');
    expect(document.body.textContent).toContain('prêt (outils agent actifs)');
    expect(document.body.textContent).toContain('C:/outils/sculta.exe');
    expect((document.getElementById('sculta-enabled') as HTMLInputElement).checked).toBe(true);
    expect((document.getElementById('sculta-print-enabled') as HTMLInputElement).checked).toBe(true);
    expect((document.getElementById('sculta-unit') as HTMLSelectElement).value).toBe('cm');
    expect((document.getElementById('sculta-printer') as HTMLInputElement).value).toBe('Bambu A1');
    expect((document.getElementById('sculta-material') as HTMLInputElement).value).toBe('PLA');

    await clickButton('Tester le moteur');
    await flush(10);
    expect(document.body.textContent).toContain('Moteur Sculta opérationnel (version 0.9.0, 120 ms).');
    await clickButton(/Copier le diagnostic/);
    await flush(10);
    expect(bridge.handlers['sculta.copyDiagnostic']).toHaveBeenCalled();
    await clickButton('Actualiser');
    await flush(10);

    await clickButton(/Charger les profils d’impression/);
    await flush(10);
    expect(document.body.textContent).toContain('3 imprimante(s) et 3 matière(s) chargées');
    expect(document.body.textContent).toContain('Bambu A1');
    expect(document.body.textContent).toContain('4 bobine(s)');
    expect(document.body.textContent).toContain('256 × 256 × 256 mm');
    expect(document.body.textContent).toContain('PLA');
    expect(document.body.textContent).toContain('FDM · 45');
    const choosePrinter = document.querySelector('button[aria-label="Choisir l’imprimante Bambu A1"]') as HTMLButtonElement;
    await click(choosePrinter);
    expect(document.body.textContent).toContain('Imprimante sélectionnée : Bambu A1.');
    const chooseMaterial = document.querySelector('button[aria-label="Choisir la matière PLA"]') as HTMLButtonElement;
    await click(chooseMaterial);
    expect(document.body.textContent).toContain('Matière sélectionnée : PLA.');

    const disabledChoose = Array.from(document.querySelectorAll('button')).filter((b) => b.textContent?.trim() === 'Choisir' && b.disabled);
    expect(disabledChoose.length).toBeGreaterThan(0);
    const enabledBox = document.getElementById('sculta-enabled') as HTMLInputElement;
    const printBox = document.getElementById('sculta-print-enabled') as HTMLInputElement;
    await act(async () => printBox.click());
    await act(async () => enabledBox.click());
    await setField(document.getElementById('sculta-unit') as HTMLSelectElement, 'in');
    await setField(document.getElementById('sculta-printer') as HTMLInputElement, 'nouvelle-imprimante');
    await setField(document.getElementById('sculta-material') as HTMLInputElement, 'PETG');
    await clickButton('Enregistrer les réglages Sculta');
    await flush(10);
    expect(bridge.handlers['settings.save']).toHaveBeenCalledWith(expect.objectContaining({ scultaEnabled: false, scultaPrintEnabled: false, scultaUnit: 'in', scultaPrinter: 'nouvelle-imprimante', scultaMaterial: 'PETG' }));
    expect(onSettingsUpdated).toHaveBeenCalled();
    expect(document.body.textContent).toContain('Réglages Sculta enregistrés.');
  });

  it('gère les erreurs et les profils vides ou incomplets', async () => {
    bridge.handlers['sculta.test'] = fail('Test Sculta en échec');
    bridge.handlers['sculta.copyDiagnostic'] = fail('Copie impossible');
    bridge.handlers['sculta.printProfiles'] = vi.fn(async () => ({
      ok: true,
      data: samplePrintProfiles({ printers: [], materials: [], heatInserts: [] }),
    }));
    mount(createElement(ScultaPanel));
    await flush(20);
    await clickButton('Tester le moteur');
    await flush(10);
    expect(document.body.textContent).toContain('Test Sculta en échec');
    await clickButton(/Copier le diagnostic/);
    await flush(10);
    expect(document.body.textContent).toContain('Copie impossible');
    await clickButton(/Charger les profils d’impression/);
    await flush(10);
    expect(document.body.textContent).toContain('Aucune imprimante pour cette technologie.');
    expect(document.body.textContent).toContain('Aucune matière pour cette technologie.');

    bridge.handlers['sculta.printProfiles'] = fail('Profils indisponibles');
    await clickButton(/Charger les profils d’impression/);
    await flush(10);
    expect(document.body.textContent).toContain('Profils indisponibles');
    bridge.handlers['sculta.test'] = vi.fn(async () => ({ ok: true, data: { ok: true, version: '', elapsedMs: null, parts: {}, text: '' } }));
    await clickButton('Tester le moteur');
    await flush(10);
    expect(document.body.textContent).toContain('version inconnue');
    bridge.handlers['settings.save'] = fail('Réglages refusés');
    await clickButton('Enregistrer les réglages Sculta');
    await flush(10);
    expect(document.body.textContent).toContain('Réglages refusés');
  });

  it('affiche les états absent, désactivé et les erreurs de chargement', async () => {
    bridge.handlers['sculta.status'] = vi.fn(async () => ({
      ok: true,
      data: sampleScultaStatus({ installed: false, version: '', enabled: false, printInstalled: false, printVersion: '', printEnabled: true, printToolsReady: false, toolsReady: false, bin: '', printBin: '', allowedRoot: '', lastError: 'absent' }),
    }));
    bridge.handlers['settings.get'] = vi.fn(async () => ({
      ok: true,
      data: sampleSettings({ scultaEnabled: false, scultaPrintEnabled: false, scultaUnit: '', scultaPrinter: '', scultaMaterial: '' }),
    }));
    mount(createElement(ScultaPanel));
    await flush(20);
    expect(document.body.textContent).toContain('CLI Sculta absente');
    expect(document.body.textContent).toContain('CLI Sculta introuvable');
    expect(document.body.textContent).toContain('désactivés');
    expect(document.body.textContent).toContain('sculta-print absente');
    expect(document.body.textContent).toContain('non défini');
    expect((document.getElementById('sculta-load-profiles') as HTMLButtonElement).disabled).toBe(true);
    await unmount();

    bridge.handlers['sculta.status'] = vi.fn(async () => ({
      ok: true,
      data: sampleScultaStatus({ installed: true, version: '', printInstalled: true, printVersion: '', printEnabled: false, printToolsReady: false }),
    }));
    bridge.handlers['settings.get'] = vi.fn(async () => ({ ok: true, data: sampleSettings({ scultaUnit: '', scultaPrinter: '', scultaMaterial: '' }) }));
    mount(createElement(ScultaPanel));
    await flush(20);
    expect(document.body.textContent).toContain('CLI Sculta prête');
    expect(document.body.textContent).toContain('sculta-print prête');
    expect(document.body.textContent).toContain('désactivé (option)');
    await unmount();

    bridge.handlers['sculta.status'] = fail('Statut Sculta indisponible');
    mount(createElement(ScultaPanel));
    await flush(20);
    expect(document.body.textContent).toContain('Statut Sculta indisponible');

    bridge.handlers['sculta.status'] = vi.fn(async () => ({ ok: true, data: sampleScultaStatus() }));
    bridge.handlers['settings.get'] = fail('Réglages indisponibles');
    await unmount();
    mount(createElement(ScultaPanel));
    await flush(20);
    expect(document.body.textContent).toContain('Réglages indisponibles');
  });

  it('couvre les états d’impression et un statut rafraîchi sans version', async () => {
    bridge.handlers['sculta.status'] = vi.fn(async () => ({
      ok: true,
      data: sampleScultaStatus({ printInstalled: false, printEnabled: true, printToolsReady: false, version: '1.0.0' }),
    }));
    mount(createElement(ScultaPanel));
    await flush(20);
    expect(document.body.textContent).toContain('CLI Sculta prête (1.0.0)');
    expect(document.body.textContent).toContain('sculta-print absente');
    await unmount();
    bridge.handlers['sculta.status'] = vi.fn(async () => ({
      ok: true,
      data: sampleScultaStatus({ installed: true, enabled: false, printEnabled: false, printToolsReady: true, toolsReady: true }),
    }));
    mount(createElement(ScultaPanel));
    await flush(20);
    expect(document.body.textContent).toContain('prêts');
  });
});
