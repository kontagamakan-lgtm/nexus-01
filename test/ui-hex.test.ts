// @vitest-environment jsdom
/* eslint-disable @typescript-eslint/no-explicit-any */
import { act, createElement, type ReactElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import ToastProvider from '../src/components/Toast';
import HexDictationButton from '../src/components/HexDictationButton';
import McpPanel from '../src/components/McpPanel';
import HexPanel from '../src/components/agent/HexPanel';
import { installUiBridge, sampleHexStatus, type UiBridge } from './helpers/ui-bridge';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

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
  await flush(3);
}

async function clickButton(label: string | RegExp, scope: ParentNode = document) {
  await click(buttonByText(label, scope));
}

function waitFor(fn: () => void, timeout = 1500): Promise<void> {
  return new Promise((resolve, reject) => {
    const started = Date.now();
    const tick = () => {
      try {
        fn();
        resolve();
      } catch (err) {
        if (Date.now() - started > timeout) reject(err);
        else setTimeout(tick, 10);
      }
    };
    tick();
  });
}

function inputById<T extends HTMLInputElement | HTMLTextAreaElement>(id: string): T {
  const found = document.getElementById(id) as T | null;
  if (!found) throw new Error(`Champ introuvable : ${id}`);
  return found;
}

async function setField(el: HTMLInputElement | HTMLTextAreaElement, value: string) {
  const proto = el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
  const setter = Object.getOwnPropertyDescriptor(proto, 'value')?.set;
  await act(async () => {
    if (setter) setter.call(el, value);
    else el.value = value;
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
  });
}

describe('Panneau Hex', () => {
  it('affiche le statut, importe, exporte, transcrit, gère le vocabulaire, l’historique et Annotate', async () => {
    mount(createElement(HexPanel));
    await flush(20);
    expect(document.body.textContent).toContain('Hex prêt');
    expect(document.body.textContent).toContain('aucun contrôle start/stop dans NEXUS-01');

    await clickButton('Lister les réunions Hex');
    await flush(10);
    expect(document.body.textContent).toContain('Réunion équipe');
    expect(document.body.textContent).toContain('m1');
    await clickButton('Importer la réunion');
    await flush(10);
    expect(bridge.handlers['hex.importMeeting']).toHaveBeenCalledWith('m1');
    expect(document.body.textContent).toContain('Réunion importée');
    await clickButton('Exporter SRT');
    await flush(10);
    expect(bridge.handlers['hex.exportSubtitles']).toHaveBeenCalledWith('m1', 'srt');
    expect(document.body.textContent).toContain('Sous-titres SRT exportés');

    await setField(inputById('hex-audio-path'), 'audio.mp3');
    await setField(inputById('hex-audio-name'), 'Interview');
    await clickButton('Transcrire avec Hex');
    await flush(10);
    expect(bridge.handlers['hex.transcribe']).toHaveBeenCalledWith('audio.mp3');
    expect(document.body.textContent).toContain('Texte transcrit Hex');
    await clickButton('Enregistrer la transcription en note');
    await flush(10);
    expect(bridge.handlers['hex.saveTranscript']).toHaveBeenCalledWith('Interview', 'Texte transcrit Hex', 'transcription');

    await flush(20);
    await click(getButtonByAria('Démarrer la dictée Hex'));
    await flush(10);
    expect(document.body.textContent).toContain('Autoriser la dictée Hex ?');
    await clickButton('Démarrer la dictée');
    await flush(10);
    expect(bridge.handlers['hex.dictationStart']).toHaveBeenCalledTimes(1);
    await clickButton('Arrêter et insérer');
    await flush(10);
    expect(bridge.handlers['hex.dictationStop']).toHaveBeenCalledTimes(1);
    expect(inputById<HTMLTextAreaElement>('hex-note-text').value).toBe('Bonjour dictée');
    await clickButton('Enregistrer la note dictée');
    await flush(10);
    expect(bridge.handlers['hex.saveTranscript']).toHaveBeenCalledWith('Note dictée Hex', 'Bonjour dictée', 'dictee');

    await setField(inputById('hex-glossary'), 'NEXUS-01 | nexus zero un');
    await clickButton('Enregistrer le glossaire Hex');
    await flush(10);
    expect(bridge.handlers['settings.save']).toHaveBeenCalledWith({ hexGlossary: 'NEXUS-01 | nexus zero un' });
    await setField(inputById('hex-glossary'), 'NEXUS-01 | nexus zero un');
    await clickButton('Exporter .hexwords');
    await flush(10);
    expect(bridge.handlers['hex.exportVocabulary']).toHaveBeenCalledWith('NEXUS-01 | nexus zero un');
    expect(document.body.textContent).toContain('Hex/vocabulaire.hexwords');

    await setField(inputById('hex-history-since'), '2026-12-12');
    await clickButton('Aperçu de l’historique Hex');
    await flush(10);
    expect(bridge.handlers['hex.historyPreview']).toHaveBeenCalledWith({ since: '2026-12-12', until: '', app: '', limit: 50 });
    expect(document.body.textContent).toContain('Note vocale passée');
    const checkbox = document.querySelector('input[aria-label="Sélectionner la dictée h1"]') as HTMLInputElement;
    await click(checkbox);
    await clickButton(/Importer les dictées sélectionnées \(1\)/);
    await flush(10);
    expect(bridge.handlers['hex.historyImport']).toHaveBeenCalledWith({ since: '2026-12-12', until: '', app: '', ids: ['h1'] });
    expect(document.body.textContent).toContain('Historique Hex');

    await setField(inputById('hex-annotation-path'), 'bug01.hexannotation');
    await clickButton('Analyser le dossier');
    await flush(10);
    expect(bridge.handlers['hex.annotationInspect']).toHaveBeenCalledWith('bug01.hexannotation');
    expect(document.body.textContent).toContain('Bug affichage');
    expect(document.body.textContent).toContain('Texte OCR');
    await clickButton('Importer le rapport Annotate');
    await flush(10);
    expect(bridge.handlers['hex.annotationImport']).toHaveBeenCalledWith('bug01.hexannotation');
    expect(document.body.textContent).toContain('Rapport importé');
  });

  it('désactive les actions CLI quand Hex est absent avec un message clair', async () => {
    bridge.handlers['hex.status'] = vi.fn(async () => ({
      ok: true,
      data: sampleHexStatus({
        installed: false, ready: false, running: false, state: 'absent', label: 'Hex absent',
        version: '', binary: '', model: null, message: 'Hex est absent.',
      }),
    }));
    mount(createElement(HexPanel));
    await flush(20);
    expect(document.body.textContent).toContain('Hex absent');
    expect(buttonByText('Lister les réunions Hex').disabled).toBe(true);
    expect(buttonByText('Transcrire avec Hex').disabled).toBe(true);
    expect(buttonByText('Aperçu de l’historique Hex').disabled).toBe(true);
    expect(getButtonByAria('Démarrer la dictée Hex').disabled).toBe(true);
  });
});

function getButtonByAria(label: string): HTMLButtonElement {
  const found = document.querySelector(`button[aria-label="${label}"]`) as HTMLButtonElement | null;
  if (!found) throw new Error(`Bouton aria introuvable : ${label}`);
  return found;
}

describe('Panneau MCP et dictée', () => {
  it('insère le modèle Hex et affiche son statut', async () => {
    mount(createElement(McpPanel));
    await flush(20);
    expect(document.body.textContent).toContain('Hex prêt');
    expect(document.body.textContent).toContain('Liste blanche stricte');
    await clickButton('Insérer le modèle Hex');
    const inserted = JSON.parse(inputById<HTMLTextAreaElement>('mcp-servers').value);
    expect(inserted).toEqual([{ name: 'hex', command: 'hex', args: ['mcp'], enabled: true }]);
    expect(document.body.textContent).toContain('list_meetings');
    expect(document.body.textContent).toContain('Aucun démarrage ni arrêt d’enregistrement');
  });

  it('demande le consentement, démarre puis insère le texte dicté', async () => {
    const onText = vi.fn();
    mount(createElement(HexDictationButton, { onText }));
    await flush(20);
    await click(getButtonByAria('Démarrer la dictée Hex'));
    await flush(10);
    expect(document.body.textContent).toContain('Autoriser la dictée Hex ?');
    expect(
      bridge.calls.filter((call) => call.method === 'dictationStart' || call.method === 'dictationStop'),
    ).toHaveLength(0);
    await clickButton('Démarrer la dictée');
    await flush(10);
    await waitFor(() => expect(bridge.handlers['hex.dictationStart']).toBeDefined());
    expect(bridge.handlers['hex.dictationStart']).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(buttonByText('Arrêter et insérer')).toBeTruthy());
    await clickButton('Arrêter et insérer');
    await flush(10);
    await waitFor(() => expect(bridge.handlers['hex.dictationStop']).toBeDefined());
    expect(bridge.handlers['hex.dictationStop']).toHaveBeenCalledTimes(1);
    expect(onText).toHaveBeenCalledWith('Bonjour dictée');
  });

  it('grise la dictée quand Hex est absent, explique la correction et se réactive au retour du focus', async () => {
    const onText = vi.fn();
    bridge.handlers['hex.status'] = vi.fn(async () => ({
      ok: true,
      data: sampleHexStatus({
        installed: false, ready: false, running: false, state: 'absent', label: 'Hex absent',
        version: '', binary: '', model: null,
        message: 'Hex est absent ou introuvable dans PATH.',
      }),
    }));
    mount(createElement(HexDictationButton, { onText }));
    await flush(20);
    const button = getButtonByAria('Démarrer la dictée Hex');
    expect(button.disabled).toBe(true);
    expect(button.getAttribute('title')).toContain('NEXUS_HEX');
    expect(document.body.textContent).toContain('assistant de premier démarrage');
    await click(button);
    await flush(10);
    expect(document.body.textContent).not.toContain('Autoriser la dictée Hex ?');
    expect(
      bridge.calls.filter((call) => call.method === 'dictationStart' || call.method === 'dictationStop'),
    ).toHaveLength(0);

    bridge.handlers['hex.status'] = vi.fn(async () => ({ ok: true, data: sampleHexStatus() }));
    await act(async () => {
      window.dispatchEvent(new Event('focus'));
      await new Promise((resolve) => setTimeout(resolve, 15));
    });
    expect(getButtonByAria('Démarrer la dictée Hex').disabled).toBe(false);
    await click(getButtonByAria('Démarrer la dictée Hex'));
    await flush(10);
    expect(document.body.textContent).toContain('Autoriser la dictée Hex ?');
  });
});
