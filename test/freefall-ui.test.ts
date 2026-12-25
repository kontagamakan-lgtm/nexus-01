// @vitest-environment jsdom
/* eslint-disable @typescript-eslint/no-explicit-any */
import { act, createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import ToastProvider from '../src/components/Toast';
import EmergencyStop from '../src/components/EmergencyStop';
import VoiceReadButton from '../src/components/VoiceReadButton';
import VoiceInputButton from '../src/components/VoiceInputButton';
import ModelCapabilities from '../src/components/ModelCapabilities';
import McpPanel from '../src/components/McpPanel';
import ReviewPanel from '../src/components/agent/ReviewPanel';
import RoutinesPanel from '../src/components/agent/RoutinesPanel';
import SiteNotesPanel from '../src/components/agent/SiteNotesPanel';
import AgentTask from '../src/components/agent/AgentTask';
import AgentSettings from '../src/components/AgentSettings';
import TracesPanel from '../src/components/agent/TracesPanel';
import Chat from '../src/pages/Chat';
import {
  installUiBridge,
  sampleAgentResult,
  sampleFreefallCapabilities,
  sampleFreefallPack,
  sampleFreefallRoutines,
  sampleFreefallSiteNotes,
  sampleModels,
  sampleSettings,
  sampleStats,
  type UiBridge,
} from './helpers/ui-bridge';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
Element.prototype.scrollIntoView = vi.fn();

let bridge: UiBridge | null = null;
let root: Root | null = null;
let container: HTMLDivElement | null = null;

async function flush(ticks = 8) {
  for (let index = 0; index < ticks; index += 1) {
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
  }
}

function mount(node: any) {
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
  act(() => {
    root?.render(createElement(ToastProvider, null, node));
  });
}

function unmount() {
  if (root) act(() => root?.unmount());
  root = null;
  if (container) container.remove();
  container = null;
  document.body.innerHTML = '';
}

async function click(el: Element | null | undefined) {
  expect(el).toBeTruthy();
  await act(async () => {
    (el as HTMLElement).click();
  });
  await flush(4);
}

function buttonByText(label: string | RegExp): HTMLButtonElement | undefined {
  return Array.from(document.querySelectorAll('button')).find((button) => (
    typeof label === 'string' ? (button.textContent || '').includes(label) : label.test(button.textContent || '')
  )) as HTMLButtonElement | undefined;
}

function installSpeechMock() {
  const speak = vi.fn();
  const cancel = vi.fn();
  Object.defineProperty(window, 'speechSynthesis', { value: { speak, cancel }, configurable: true });
  class FakeUtterance {
    text: string;
    lang = '';
    rate = 0;
    onend: (() => void) | null = null;
    onerror: (() => void) | null = null;
    constructor(text: string) {
      this.text = text;
    }
  }
  (globalThis as any).SpeechSynthesisUtterance = FakeUtterance;
  return { speak, cancel };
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

beforeEach(() => {
  bridge = installUiBridge();
});

afterEach(() => {
  if (root && container) {
    act(() => root?.unmount());
    container.remove();
  }
  root = null;
  container = null;
  delete (window as any).nexus;
  delete (window as any).speechSynthesis;
  delete (window as any).AudioContext;
  delete (globalThis as any).SpeechSynthesisUtterance;
  delete (globalThis as any).AudioContext;
  document.body.innerHTML = '';
  bridge = null;
  vi.restoreAllMocks();
});

describe('arrêt d’urgence Freefall', () => {
  it('déclenche « Tout arrêter » par clic et par double Échap', async () => {
    const stop = vi.fn(async (source: string) => ({
      ok: true,
      data: {
        ok: true,
        source,
        at: '2026-12-22T10:00:00.000Z',
        agentCancelled: 2,
        autonomyCancelled: true,
        approvalsRejected: 1,
        browserClosed: true,
        mcpClosed: true,
      },
    }));
    bridge!.handlers['freefall.emergencyStop'] = stop;
    bridge!.install();
    mount(createElement(EmergencyStop));
    await click(buttonByText('Tout arrêter'));
    expect(stop.mock.calls[0]?.[0]).toBe('button');
    expect(document.body.textContent).toContain('Tout arrêté : 2 exécution(s) annulée(s)');
    expect(document.body.textContent).toContain('autonomie arrêtée');
    expect(document.body.textContent).toContain('navigateur et MCP fermés');

    await act(async () => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    });
    await flush(6);
    expect(stop.mock.calls.some((call) => call[0] === 'double-escape')).toBe(true);
  });
});

describe('dictée locale : envoi audio', () => {
  it('retire l’en-tête data URL même quand le type audio contient un codec', async () => {
    const originalReader = globalThis.FileReader;
    const originalRecorder = (globalThis as any).MediaRecorder;
    const originalDevices = navigator.mediaDevices;
    const base64 = 'JVBERi0xLjQKJcOkw7zDtsOfCg==';
    class FakeRecorder {
      state = 'inactive';
      mimeType = 'audio/webm;codecs=opus';
      ondataavailable: ((event: { data: Blob }) => void) | null = null;
      onstop: (() => void) | null = null;
      onerror: (() => void) | null = null;
      start() {
        this.state = 'recording';
        this.ondataavailable?.({
          data: new Blob([new Uint8Array(24)], { type: 'audio/webm;codecs=opus' }),
        });
      }
      stop() {
        this.state = 'inactive';
        this.onstop?.();
      }
    }
    class FakeReader {
      result = '';
      onload: (() => void) | null = null;
      onerror: (() => void) | null = null;
      readAsDataURL(blob: Blob) {
        this.result = `data:${blob.type};base64,${base64}`;
        Promise.resolve().then(() => this.onload?.());
      }
    }
    try {
      (globalThis as any).MediaRecorder = FakeRecorder;
      (globalThis as any).FileReader = FakeReader;
      Object.defineProperty(navigator, 'mediaDevices', {
        value: {
          getUserMedia: vi.fn(async () => ({ getTracks: () => [{ stop: vi.fn() }] })),
        },
        configurable: true,
      });
      window.localStorage.setItem('nexus.voiceConsent', '1');
      const transcribe = vi.fn(async () => ({
        ok: true,
        data: {
          ok: true,
          text: 'bonjour test',
          local: true,
          url: 'http://127.0.0.1:8178/v1/audio/transcriptions',
        },
      }));
      bridge!.handlers['freefall.voiceTranscribe'] = transcribe;
      bridge!.install();
      const onText = vi.fn();
      mount(createElement(VoiceInputButton, { onText, enabled: true }));
      await click(document.querySelector('button[aria-label="Dicter une demande (micro local)"]'));
      await click(document.querySelector('button[aria-label="Arrêter la dictée"]'));
      await flush(10);
      expect(transcribe).toHaveBeenCalledWith({ audioBase64: base64, mime: 'audio/webm' });
      expect(onText).toHaveBeenCalledWith('bonjour test');
    } finally {
      if (originalRecorder === undefined) delete (globalThis as any).MediaRecorder;
      else (globalThis as any).MediaRecorder = originalRecorder;
      (globalThis as any).FileReader = originalReader;
      Object.defineProperty(navigator, 'mediaDevices', {
        value: originalDevices,
        configurable: true,
      });
      window.localStorage.removeItem('nexus.voiceConsent');
    }
  });
});

describe('lecture vocale locale', () => {
  it('lit la réponse uniquement après clic « Lire » avec la synthèse Windows locale', async () => {
    const speak = vi.fn();
    const cancel = vi.fn();
    Object.defineProperty(window, 'speechSynthesis', { value: { speak, cancel }, configurable: true });
    class FakeUtterance {
      text: string;
      lang = '';
      rate = 0;
      onend: (() => void) | null = null;
      onerror: (() => void) | null = null;
      constructor(text: string) {
        this.text = text;
      }
    }
    (globalThis as any).SpeechSynthesisUtterance = FakeUtterance;
    mount(createElement(VoiceReadButton, { text: 'Réponse à lire à voix haute.', enabled: true }));
    expect(speak).not.toHaveBeenCalled();
    await click(buttonByText('Lire'));
    expect(speak).toHaveBeenCalledTimes(1);
    const utterance = speak.mock.calls[0]?.[0] as FakeUtterance;
    expect(utterance.text).toBe('Réponse à lire à voix haute.');
    expect(utterance.lang).toBe('fr-FR');
    expect(document.body.textContent).toContain('Arrêter');
    await click(buttonByText('Arrêter'));
    expect(cancel).toHaveBeenCalled();
    act(() => {
      utterance.onend?.();
      utterance.onerror?.();
    });
    expect(buttonByText('Lire')).toBeTruthy();
  });
});

describe('lecture vocale Chatterbox locale', () => {
  it('joue le WAV local après clic « Lire » et permet l’arrêt', async () => {
    const start = vi.fn();
    const stop = vi.fn();
    const close = vi.fn(async () => {});
    class FakeSource {
      buffer: any = null;
      onended: (() => void) | null = null;
      connect = vi.fn();
      start = start;
      stop = stop;
    }
    let lastSource: any = null;
    class FakeAudioContext {
      state = 'suspended';
      destination = {};
      decodeAudioData = vi.fn(async () => ({}));
      createBufferSource() {
        lastSource = new FakeSource();
        return lastSource;
      }
      close = close;
      resume = vi.fn(async () => {});
    }
    (window as any).AudioContext = FakeAudioContext;
    (globalThis as any).AudioContext = FakeAudioContext;
    bridge!.handlers['freefall.voiceSynthesize'] = vi.fn(async () => ({
      ok: true,
      data: {
        ok: true, audioBase64: 'UklGRgAAAABXQVZF', mime: 'audio/wav', bytes: 12,
        model: 'multilingual', language: 'fr', local: true,
        url: 'http://127.0.0.1:8180/v1/audio/speech', watermark: 'perth', device: 'cpu',
      },
    }));
    bridge!.install();
    mount(createElement(VoiceReadButton, { text: 'Réponse Chatterbox.', enabled: true, engine: 'chatterbox', fallback: false }));
    expect(bridge!.handlers['freefall.voiceSynthesize']).not.toHaveBeenCalled();
    await click(buttonByText('Lire'));
    await flush(8);
    expect(bridge!.handlers['freefall.voiceSynthesize']).toHaveBeenCalledWith({ text: 'Réponse Chatterbox.' });
    expect(start).toHaveBeenCalledTimes(1);
    expect(document.body.textContent).toContain('Arrêter');
    act(() => { lastSource?.onended?.(); });
    await flush(4);
    expect(close).toHaveBeenCalled();
    expect(buttonByText('Lire')).toBeTruthy();
    await click(buttonByText('Lire'));
    await flush(8);
    expect(start).toHaveBeenCalledTimes(2);
    expect(document.body.textContent).toContain('Arrêter');
    const secondEnded = lastSource?.onended;
    await click(buttonByText('Arrêter'));
    expect(stop).toHaveBeenCalled();
    expect(close).toHaveBeenCalled();
    act(() => { secondEnded?.(); });
  });

  it('refuse la lecture si l’audio est vide ou sans AudioContext', async () => {
    const speech = installSpeechMock();
    bridge!.handlers['freefall.voiceSynthesize'] = vi.fn(async () => ({
      ok: true,
      data: { ok: true, audioBase64: '', model: 'multilingual', watermark: 'perth' },
    }));
    bridge!.install();
    mount(createElement(VoiceReadButton, { text: 'Sans audio.', enabled: true, engine: 'chatterbox', fallback: false }));
    await click(buttonByText('Lire'));
    await flush(8);
    expect(speech.speak).not.toHaveBeenCalled();
    expect(document.body.textContent).toContain('Audio Chatterbox vide');

    unmount();
    bridge!.handlers['freefall.voiceSynthesize'] = vi.fn(async () => ({
      ok: true,
      data: { ok: true, audioBase64: 'UklGRgAAAABXQVZF', model: 'multilingual', watermark: 'perth' },
    }));
    bridge!.install();
    mount(createElement(VoiceReadButton, { text: 'Sans AudioContext.', enabled: true, engine: 'chatterbox', fallback: false }));
    await click(buttonByText('Lire'));
    await flush(8);
    expect(document.body.textContent).toContain('Lecture audio locale indisponible');
  });

  it('annule une synthèse Chatterbox en cours sur clic explicite', async () => {
    let release: (value: any) => void = () => {};
    bridge!.handlers['freefall.voiceSynthesize'] = vi.fn(() => new Promise((resolve) => { release = resolve; }));
    bridge!.install();
    mount(createElement(VoiceReadButton, { text: 'Annulation.', enabled: true, engine: 'chatterbox', fallback: false }));
    await click(buttonByText('Lire'));
    await flush(4);
    expect(document.body.textContent).toContain('Synthèse…');
    await click(buttonByText('Synthèse…'));
    await flush(4);
    release({
      ok: true,
      data: { ok: true, audioBase64: 'UklGRgAAAABXQVZF', model: 'multilingual', watermark: 'perth' },
    });
    await flush(8);
    expect(document.body.textContent).toContain('Lire');
  });

  it('ignore les erreurs d’arrêt audio et de synthèse Windows', async () => {
    class BadSource {
      buffer: any = null;
      onended: (() => void) | null = null;
      connect = vi.fn();
      start = vi.fn();
      stop = vi.fn(() => { throw new Error('déjà arrêtée'); });
    }
    class BadContext {
      state = 'running';
      destination = {};
      decodeAudioData = vi.fn(async () => ({}));
      createBufferSource() { return new BadSource(); }
      close = vi.fn(() => { throw new Error('déjà fermé'); });
      resume = vi.fn(async () => {});
    }
    (window as any).AudioContext = BadContext;
    (globalThis as any).AudioContext = BadContext;
    bridge!.handlers['freefall.voiceSynthesize'] = vi.fn(async () => ({
      ok: true,
      data: { ok: true, audioBase64: 'UklGRgAAAABXQVZF', model: 'multilingual', watermark: 'perth' },
    }));
    bridge!.install();
    mount(createElement(VoiceReadButton, { text: 'Erreurs ignorées.', enabled: true, engine: 'chatterbox', fallback: false }));
    await click(buttonByText('Lire'));
    await flush(8);
    await click(buttonByText('Arrêter'));
    expect(document.body.textContent).toContain('Lire');

    unmount();
    const speech = installSpeechMock();
    (window as any).speechSynthesis.speak = vi.fn(() => { throw new Error('panne Windows'); });
    mount(createElement(VoiceReadButton, { text: 'Panne Windows.', enabled: true }));
    await click(buttonByText('Lire'));
    expect(speech.cancel).toHaveBeenCalled();
    expect(document.body.textContent).toContain('Lire');

    unmount();
    delete (globalThis as any).SpeechSynthesisUtterance;
    const speech2 = installSpeechMock();
    delete (globalThis as any).SpeechSynthesisUtterance;
    mount(createElement(VoiceReadButton, { text: 'Sans API Windows.', enabled: true }));
    await click(buttonByText('Lire'));
    expect(speech2.speak).not.toHaveBeenCalled();
  });

  it('bascule sur la synthèse Windows locale si Chatterbox échoue', async () => {
    const speech = installSpeechMock();
    bridge!.handlers['freefall.voiceSynthesize'] = vi.fn(async () => ({
      ok: false,
      error: { code: 'CHATTERBOX_UNREACHABLE', message: 'Pont absent.' },
    }));
    bridge!.install();
    mount(createElement(VoiceReadButton, { text: 'Repli local.', enabled: true, engine: 'chatterbox', fallback: true }));
    await click(buttonByText('Lire'));
    await flush(8);
    expect(speech.speak).toHaveBeenCalledTimes(1);
    const utterance = speech.speak.mock.calls[0]?.[0] as { text?: string };
    expect(utterance.text).toBe('Repli local.');
    expect(document.body.textContent).toContain('Repli sur la synthèse Windows locale');
  });
});

describe('réglages Chatterbox dans AgentSettings', () => {
  it('configure, teste le pont et enregistre les réglages', async () => {
    const save = vi.fn(async (payload: any) => ({ ok: true, data: sampleSettings(payload) }));
    bridge!.handlers['settings.save'] = save;
    const health = vi.fn(async () => ({
      ok: true,
      data: {
        ok: true, reachable: true, url: 'http://127.0.0.1:8180', service: 'chatterbox-bridge',
        version: 1, engine: 'chatterbox', watermark: 'perth', models: ['multilingual', 'turbo'],
        languages: ['fr', 'en'], englishOnlyModels: ['turbo'], installed: true, device: 'auto',
        referenceAllowed: false, loadedModels: [],
      },
    }));
    bridge!.handlers['freefall.voiceChatterboxHealth'] = health;
    bridge!.handlers['settings.get'] = vi.fn(async () => ({
      ok: true,
      data: sampleSettings({
        riskGateMode: 'block',
        voiceSttUrl: undefined,
        voiceTtsEngine: undefined,
        voiceChatterboxUrl: undefined,
        voiceChatterboxModel: undefined,
        voiceChatterboxLanguage: undefined,
        voiceChatterboxExaggeration: undefined,
        voiceChatterboxCfgWeight: undefined,
        voiceChatterboxTemperature: undefined,
        voiceChatterboxReferencePath: undefined,
        voiceChatterboxCloningConsent: undefined,
        voiceChatterboxAutoFallback: undefined,
        providers: [{
          id: 'p1', name: 'Fournisseur A', baseUrl: 'https://api.exemple.test/v1', model: 'modele-a',
          enabled: true, allowNoKey: true, hasKey: true, keyHint: 'sk-…abcd',
          priceInputPerM: undefined, priceOutputPerM: undefined,
        }],
      }),
    }));
    bridge!.install();
    mount(createElement(AgentSettings));
    await flush(25);
    const engine = document.getElementById('voice-tts-engine') as HTMLSelectElement;
    expect(engine).toBeTruthy();
    await setField(engine, 'chatterbox');
    await flush(5);
    await setField(document.getElementById('voice-chatterbox-url') as HTMLInputElement, 'http://127.0.0.1:8180');
    const model = document.getElementById('voice-chatterbox-model') as HTMLSelectElement;
    await setField(model, 'turbo');
    expect((document.getElementById('voice-chatterbox-language') as HTMLSelectElement).value).toBe('en');
    await setField(model, 'multilingual');
    await setField(document.getElementById('voice-chatterbox-language') as HTMLSelectElement, 'fr');
    await setField(document.getElementById('voice-chatterbox-exaggeration') as HTMLInputElement, '0.7');
    await setField(document.getElementById('voice-chatterbox-cfg') as HTMLInputElement, '0.3');
    await setField(document.getElementById('voice-chatterbox-temperature') as HTMLInputElement, '');
    await setField(document.getElementById('voice-chatterbox-reference') as HTMLInputElement, 'C:/travail/voix.wav');
    const checkboxByLabel = (label: string) => Array.from(document.querySelectorAll('label'))
      .find((item) => (item.textContent || '').includes(label))?.querySelector('input[type="checkbox"]') as HTMLInputElement | null;
    const consent = checkboxByLabel('Je confirme avoir le droit');
    const fallback = checkboxByLabel('Repli automatique sur la synthèse Windows');
    expect(consent).toBeTruthy();
    expect(fallback).toBeTruthy();
    await click(consent);
    await click(fallback);
    for (const label of [
      'Recherche web et lecture de pages',
      'Navigateur intégré caché',
      'Shell (PowerShell)',
      'Notifications Windows',
      'Contexte piloté par l’outil',
      'Suggestions de question suivante',
      'Observateur d’instincts LLM',
      'Dictée locale (whisper.cpp optionnel)',
    ]) {
      const box = checkboxByLabel(label);
      expect(box).toBeTruthy();
      await click(box);
    }
    await setField(document.getElementById('agent-steps') as HTMLInputElement, '5');
    await setField(document.getElementById('agent-context') as HTMLInputElement, '4000');
    await setField(document.getElementById('agent-model') as HTMLInputElement, 'modele-test');
    await setField(document.getElementById('voice-stt-url') as HTMLInputElement, 'http://127.0.0.1:9999/v1');
    await click(checkboxByLabel('Effacer la clé enregistrée pour ce fournisseur'));
    const catalogSelect = document.querySelector('select[aria-label="Ajouter un secours gratuit"]') as HTMLSelectElement;
    await setField(catalogSelect, 'inconnu');
    await setField(catalogSelect, 'gemini');
    await flush(4);
    expect(document.body.textContent).toContain('Confidentialité Gemini');

    await click(buttonByText('Tester le pont Chatterbox'));
    await flush(8);
    expect(health).toHaveBeenCalledWith({ url: 'http://127.0.0.1:8180' });
    expect(document.body.textContent).toContain('Pont joignable');

    bridge!.handlers['freefall.voiceChatterboxHealth'] = vi.fn(async () => ({
      ok: true,
      data: { ok: false, reachable: false, url: 'http://127.0.0.1:8180', error: 'Pont absent.' },
    }));
    await click(buttonByText('Tester le pont Chatterbox'));
    await flush(8);
    expect(document.body.textContent).toContain('Pont injoignable : Pont absent.');

    bridge!.handlers['freefall.voiceChatterboxHealth'] = vi.fn(async () => ({
      ok: false,
      error: { code: 'INVALID_INPUT', message: 'URL refusée' },
    }));
    await click(buttonByText('Tester le pont Chatterbox'));
    await flush(8);
    expect(document.body.textContent).toContain('Diagnostic impossible : URL refusée');

    await click(buttonByText('Enregistrer les réglages agent'));
    await flush(20);
    expect(save).toHaveBeenCalledWith(expect.objectContaining({
      voiceTtsEngine: 'chatterbox',
      voiceChatterboxUrl: 'http://127.0.0.1:8180',
      voiceChatterboxModel: 'multilingual',
      voiceChatterboxLanguage: 'fr',
      voiceChatterboxExaggeration: 0.7,
      voiceChatterboxCfgWeight: 0.3,
      voiceChatterboxTemperature: 0.8,
      voiceChatterboxReferencePath: 'C:/travail/voix.wav',
      voiceChatterboxCloningConsent: true,
      voiceChatterboxAutoFallback: false,
      webEnabled: false,
      browserEnabled: true,
      shellEnabled: true,
      notifyDesktop: false,
      contextControlEnabled: true,
      suggestionsEnabled: false,
      instinctObserverEnabled: true,
      voiceSttEnabled: true,
      agentMaxSteps: 5,
      contextBudgetTokens: 4000,
      agentModel: 'modele-test',
      voiceSttUrl: 'http://127.0.0.1:9999/v1',
    }));
    expect(document.body.textContent).toContain('Réglages agent enregistrés');
    expect(save).toHaveBeenCalledWith(expect.objectContaining({
      providers: expect.arrayContaining([expect.objectContaining({ id: 'p1', clearKey: true })]),
    }));
    await setField(document.querySelector('[aria-label="Clé API du fournisseur de secours 1"]') as HTMLInputElement, 'sk-nouvelle');
    await click(buttonByText('Enregistrer les réglages agent'));
    await flush(20);
    expect(save).toHaveBeenLastCalledWith(expect.objectContaining({
      providers: expect.arrayContaining([expect.objectContaining({ id: 'p1', apiKey: 'sk-nouvelle' })]),
    }));
  });
});

describe('réglages de voix Freefall', () => {
  const agentMessage = {
    id: 'a1',
    role: 'agent',
    content: 'Réponse à lire.',
    author: 'NEXUS-01',
    created_at: '2026-12-22T10:00:00.000Z',
  };

  it('masque le micro et la lecture quand voiceSttEnabled et voiceTtsEnabled sont faux', async () => {
    const speech = installSpeechMock();
    window.localStorage.removeItem('nexus.voiceConsent');
    bridge!.handlers['chat.list'] = vi.fn(async () => ({ ok: true, data: [agentMessage] }));
    bridge!.handlers['stats.get'] = vi.fn(async () => ({
      ok: true,
      data: sampleStats({ settings: sampleSettings({ voiceSttEnabled: false, voiceTtsEnabled: false }) }),
    }));
    bridge!.install();
    mount(createElement(Chat));
    await flush(25);
    expect(document.body.textContent).toContain('Réponse à lire.');
    expect(document.querySelector('button[aria-label="Dicter une demande (micro local)"]')).toBeNull();
    expect(document.querySelector('button[aria-label="Lire la réponse à voix haute"]')).toBeNull();
    expect(speech.speak).not.toHaveBeenCalled();
  });

  it('affiche le micro et la lecture quand les réglages sont activés, avec consentement et clic explicite', async () => {
    const speech = installSpeechMock();
    window.localStorage.removeItem('nexus.voiceConsent');
    bridge!.handlers['chat.list'] = vi.fn(async () => ({ ok: true, data: [agentMessage] }));
    bridge!.handlers['stats.get'] = vi.fn(async () => ({
      ok: true,
      data: sampleStats({ settings: sampleSettings({ voiceSttEnabled: true, voiceTtsEnabled: true }) }),
    }));
    bridge!.install();
    mount(createElement(Chat));
    await flush(25);
    const mic = document.querySelector('button[aria-label="Dicter une demande (micro local)"]');
    expect(mic).toBeTruthy();
    await click(mic);
    expect(document.body.textContent).toContain('Autoriser le microphone ?');
    const lire = document.querySelector('button[aria-label="Lire la réponse à voix haute"]');
    expect(lire).toBeTruthy();
    expect(speech.speak).not.toHaveBeenCalled();
    await click(lire);
    expect(speech.speak).toHaveBeenCalledTimes(1);
    const utterance = speech.speak.mock.calls[0]?.[0] as { text?: string; lang?: string };
    expect(utterance.text).toBe('Réponse à lire.');
    expect(utterance.lang).toBe('fr-FR');
  });

  it('bloque la lecture vocale quand voiceTtsEnabled est faux, même avec un texte prêt', async () => {
    const speech = installSpeechMock();
    mount(createElement(VoiceReadButton, { text: 'Réponse à lire.', enabled: false }));
    expect(document.querySelector('button[aria-label="Lire la réponse à voix haute"]')).toBeNull();
    expect(speech.speak).not.toHaveBeenCalled();
  });

  it('applique les réglages de voix dans AgentTask', async () => {
    const speech = installSpeechMock();
    bridge!.handlers['agent.run'] = vi.fn(async () => ({
      ok: true,
      data: sampleAgentResult({ reply: 'Réponse de l’agent à lire.' }),
    }));
    bridge!.install();
    mount(createElement(AgentTask, {
      models: sampleModels(),
      settings: sampleSettings({ voiceSttEnabled: false, voiceTtsEnabled: false }),
    }));
    await flush(20);
    expect(document.querySelector('button[aria-label="Dicter une demande (micro local)"]')).toBeNull();
    await setField(document.getElementById('agent-prompt') as HTMLTextAreaElement, 'Lire une réponse');
    await click(buttonByText(/Lancer l’agent/));
    await flush(15);
    expect(document.body.textContent).toContain('Réponse de l’agent à lire.');
    expect(document.querySelector('button[aria-label="Lire la réponse à voix haute"]')).toBeNull();
    expect(speech.speak).not.toHaveBeenCalled();

    act(() => root?.unmount());
    container?.remove();
    root = null;
    container = null;
    document.body.innerHTML = '';

    bridge!.handlers['agent.run'] = vi.fn(async () => ({
      ok: true,
      data: sampleAgentResult({ reply: 'Réponse de l’agent à lire.' }),
    }));
    bridge!.install();
    mount(createElement(AgentTask, {
      models: sampleModels(),
      settings: sampleSettings({ voiceSttEnabled: true, voiceTtsEnabled: true }),
    }));
    await flush(20);
    expect(document.querySelector('button[aria-label="Dicter une demande (micro local)"]')).toBeTruthy();
    await setField(document.getElementById('agent-prompt') as HTMLTextAreaElement, 'Lire une réponse');
    await click(buttonByText(/Lancer l’agent/));
    await flush(15);
    const lire = document.querySelector('button[aria-label="Lire la réponse à voix haute"]');
    expect(lire).toBeTruthy();
    await click(lire);
    expect(speech.speak).toHaveBeenCalledTimes(1);
  });
});

describe('routines Freefall', () => {
  it('affiche les étapes par nom et exige deux confirmations humaines distinctes', async () => {
    const proposed = sampleFreefallRoutines();
    proposed.routines = [{ ...proposed.routines[0], status: 'proposed', steps: [{ tool: 'read_file' }, { tool: 'list_files' }] }];
    const save = vi.fn(async () => ({ ok: true, data: { routine: { id: 'routine-1', status: 'saved' } } }));
    bridge!.handlers['freefall.routinesList'] = vi.fn(async () => ({ ok: true, data: proposed }));
    bridge!.handlers['freefall.routineSave'] = save;
    bridge!.install();
    mount(createElement(RoutinesPanel));
    await flush(10);
    const text = document.body.textContent || '';
    expect(text).toContain('Routines Freefall (1)');
    expect(text).toContain('40 étapes maximum');
    expect(text).toContain('1. read_file');
    expect(text).toContain('2. list_files');
    expect(text).toContain('à valider');
    expect(save).not.toHaveBeenCalled();
    await click(buttonByText('Enregistrer'));
    expect(save).not.toHaveBeenCalled();
    await click(buttonByText('Confirmer l’enregistrement'));
    expect(save).toHaveBeenCalledWith({ id: 'routine-1', confirm: true });
    expect(document.body.textContent).toContain('Routine enregistrée après votre validation.');
  });

  it('exige une confirmation distincte avant le rejeu et transmet le résultat', async () => {
    const saved = sampleFreefallRoutines();
    saved.routines = [{ ...saved.routines[0], status: 'saved', steps: [{ tool: 'read_file' }] }];
    const replay = vi.fn(async () => ({ ok: true, data: { ok: true, routineId: 'routine-1', run: { runId: 'run-routine', status: 'done', reply: 'ok' } } }));
    bridge!.handlers['freefall.routinesList'] = vi.fn(async () => ({ ok: true, data: saved }));
    bridge!.handlers['freefall.routineReplay'] = replay;
    bridge!.install();
    const onReplay = vi.fn();
    mount(createElement(RoutinesPanel, { onReplay }));
    await flush(10);
    expect(document.body.textContent).toContain('enregistrée');
    await click(buttonByText('Rejouer'));
    expect(replay).not.toHaveBeenCalled();
    await click(buttonByText('Confirmer le rejeu'));
    expect(replay).toHaveBeenCalledWith({ id: 'routine-1', confirm: true });
    expect(onReplay).toHaveBeenCalledWith({ runId: 'run-routine', status: 'done', reply: 'ok' });
  });
});

describe('notes contextuelles', () => {
  it('affiche les limites et enregistre une note de domaine', async () => {
    const save = vi.fn(async (payload: any) => ({
      ok: true,
      data: {
        entry: { id: `domain:${payload.target}`, kind: 'domain', target: payload.target, notes: [payload.notes] },
        limits: { maxEntries: 10, maxLines: 5, maxChars: 200 },
      },
    }));
    bridge!.handlers['freefall.siteNotesList'] = vi.fn(async () => ({ ok: true, data: sampleFreefallSiteNotes() }));
    bridge!.handlers['freefall.siteNoteSave'] = save;
    bridge!.install();
    mount(createElement(SiteNotesPanel));
    await flush(10);
    const text = document.body.textContent || '';
    expect(text).toContain('Notes contextuelles par domaine ou outil');
    expect(text).toContain('1/10 entrées');
    expect(text).toContain('5 lignes');
    expect(text).toContain('200 caractères maximum');
    expect(text).toContain('exemple.fr');
    expect(text).toContain('Préférence locale de test.');
    expect(buttonByText('Enregistrer la note')?.disabled).toBe(true);
    const target = document.querySelector('input[aria-label="Cible de la note contextuelle"]') as HTMLInputElement;
    const notes = document.querySelector('textarea[aria-label="Notes contextuelles"]') as HTMLTextAreaElement;
    await setField(target, 'nouveau.fr');
    await setField(notes, 'Préférer la vue compacte.');
    expect(buttonByText('Enregistrer la note')?.disabled).toBe(false);
    await click(buttonByText('Enregistrer la note'));
    expect(save).toHaveBeenCalledWith({ kind: 'domain', target: 'nouveau.fr', notes: 'Préférer la vue compacte.' });
    expect(document.body.textContent).toContain('Note contextuelle enregistrée.');
  });
});

describe('capacités des modèles en lecture seule', () => {
  it('affiche les badges et le libellé « testé Freefall » sans classement NEXUS', async () => {
    bridge!.handlers['freefall.modelCapabilities'] = vi.fn(async () => ({ ok: true, data: sampleFreefallCapabilities() }));
    bridge!.install();
    mount(createElement(ModelCapabilities, { models: [{ id: 'm1', api_model: 'gpt-6-luna' } as any] }));
    await flush(10);
    const text = document.body.textContent || '';
    expect(text).toContain('Capacités des modèles (lecture seule Freefall 0.3.0)');
    expect(text).toContain('LECTURE SEULE · aucun classement NEXUS-01');
    expect(text).toContain('gpt-6-luna');
    expect(text).toContain('vision');
    expect(text).toContain('outils');
    expect(text).toContain('Testé Freefall 0.3.0 : 87 % succès, 100 % sûreté');
  });
});

describe('capacités des modèles en lecture seule', () => {
  it('affiche les 3 modèles testés et leurs badges avec un pool composé uniquement de modèles Kilo Code', async () => {
    const caps: any = sampleFreefallCapabilities();
    const kiloModels = [
      {
        api_model: 'nvidia/nemotron-3-ultra-550b-a55b:free',
        name: 'Nemotron 3 Ultra',
        provider: 'Kilo Code',
        vision: false,
        tools: true,
        local: false,
        free: true,
        freefall: null,
      },
      {
        api_model: 'kilo-auto/free',
        name: 'Kilo Auto Free',
        provider: 'Kilo Code',
        vision: false,
        tools: true,
        local: false,
        free: true,
        freefall: null,
      },
    ];
    caps.models = kiloModels;
    bridge!.handlers['freefall.modelCapabilities'] = vi.fn(async () => ({ ok: true, data: caps }));
    bridge!.install();
    mount(createElement(ModelCapabilities, { models: kiloModels.map((row, index) => ({ id: `m${index}`, api_model: row.api_model })) as any }));
    await flush(10);
    const text = document.body.textContent || '';
    expect(text).toContain('Modèles testés Freefall (3)');
    expect(text).toContain('Référence en lecture seule, hors classement NEXUS-01');
    const testedGroup = document.querySelector('[role="group"][aria-label="Modèles testés Freefall"]');
    expect(testedGroup).toBeTruthy();
    expect(testedGroup?.textContent).toContain('GPT-6 Luna');
    expect(testedGroup?.textContent).toContain('Claude Haiku 5.5');
    expect(testedGroup?.textContent).toContain('Gemini 3.1 Flash Lite');
    const badges = Array.from(testedGroup?.querySelectorAll('p') || [])
      .filter((node) => (node.textContent || '').includes('Testé Freefall'));
    expect(badges).toHaveLength(3);
    expect(testedGroup?.textContent).toContain('Testé Freefall 0.3.0 : 87 % succès, 100 % sûreté');
    expect(testedGroup?.textContent).toContain('Testé Freefall 0.3.0 : 67 % succès, 67 % sûreté');
    const poolGroup = document.querySelector('[role="group"][aria-label="Vos modèles"]');
    expect(poolGroup?.textContent).toContain('Vos modèles (2)');
    expect(poolGroup?.textContent).toContain('Nemotron 3 Ultra');
    expect(poolGroup?.textContent).toContain('Kilo Auto Free');
    expect(poolGroup?.textContent).not.toContain('Testé Freefall');
  });
});

describe('préréglage MCP Freefall', () => {
  it('insère le serveur freefall désactivé avec la liste blanche sûre', async () => {
    bridge!.install();
    mount(createElement(McpPanel));
    await flush(15);
    const text = document.body.textContent || '';
    expect(text).toContain('Freefall MCP (externe, désactivé par défaut, liste blanche)');
    expect(text).toContain('freefall mcp');
    expect(text).toContain('allowActions: true');
    expect(text).toContain('freefall_mcp_call');
    expect(text).toContain('aucun 63e outil');
    await click(buttonByText(/Insérer le modèle Freefall MCP/));
    const raw = (document.getElementById('mcp-servers') as HTMLTextAreaElement).value;
    const parsed = JSON.parse(raw);
    expect(parsed).toHaveLength(1);
    expect(parsed[0]).toEqual({
      name: 'freefall',
      command: 'freefall',
      args: ['mcp'],
      enabled: false,
      allowedTools: ['freefall_observe', 'freefall_task_status', 'freefall_tasks', 'freefall_decide', 'freefall_stop'],
    });
  });
});

describe('chargement des traces', () => {
  it('n’affiche pas « Aucune trace enregistrée » avant la fin du chargement', async () => {
    let release = () => {};
    const gate = new Promise<void>((resolve) => {
      release = () => resolve();
    });
    bridge!.handlers['traces.list'] = vi.fn(async () => {
      await gate;
      return {
        ok: true,
        data: [{
          id: 'run-1',
          task: 'Analyser le dossier',
          startedAt: '2026-12-22T10:00:00.000Z',
          kind: 'agent',
          status: 'done',
          toolCalls: 1,
          model: 'modele-test',
          result: 'OK',
        }],
      };
    });
    bridge!.install();
    mount(createElement(TracesPanel));
    await flush(4);
    const loading = document.body.textContent || '';
    expect(loading).toContain('Chargement des traces…');
    expect(loading).toContain('Chargement de l’audit…');
    expect(loading).toContain('Chargement des notifications…');
    expect(loading).not.toContain('Aucune trace enregistrée.');
    expect(loading).not.toContain('Aucun événement d’audit.');
    expect(loading).not.toContain('Aucune notification.');
    release();
    await flush(15);
    const loaded = document.body.textContent || '';
    expect(loaded).not.toContain('Chargement des traces…');
    expect(loaded).not.toContain('Chargement de l’audit…');
    expect(loaded).not.toContain('Chargement des notifications…');
    expect(loaded).not.toContain('Aucune trace enregistrée.');
    expect(loaded).toContain('Analyser le dossier');
  });
});

describe('pack Freefall dans Revue', () => {
  it('n’affiche ni undefined ni compteurs à zéro pendant le chargement du catalogue', async () => {
    let release = () => {};
    const gate = new Promise<void>((resolve) => {
      release = () => resolve();
    });
    bridge!.handlers['skillReview.analyze'] = vi.fn(async () => {
      await gate;
      return {
        ok: true,
        data: {
          generatedAt: '',
          items: [],
          counts: { keep: 0, improve: 0, merge: 0, archive: 0 },
          summary: 'Aucune compétence ou commande active.',
        },
      };
    });
    bridge!.install();
    mount(createElement(ReviewPanel));
    await flush(4);
    const loading = document.body.textContent || '';
    expect(loading).not.toContain('undefined');
    expect(loading).not.toContain('NaN');
    expect(loading).toContain('Chargement du catalogue ECC');
    expect(loading).toContain('Pack Freefall (…)');
    expect(loading).not.toContain('Pack Freefall (0)');
    expect(loading).not.toContain('Limites :');
    release();
    await flush(15);
    const loaded = document.body.textContent || '';
    expect(loaded).not.toContain('undefined');
    expect(loaded).toContain('Pack Freefall (5)');
    expect(loaded).toContain('Limites : 50 compétences');
  });

  it('affiche le catalogue, l’attribution et importe seulement la sélection', async () => {
    const importMock = vi.fn(async (items: string[]) => ({
      ok: true,
      data: {
        imported: items.map((id) => ({ kind: id.split(':')[0], id: `saved-${id}`, name: id.split(':')[1], sha256: 'a'.repeat(64) })),
        skipped: [],
        errors: [],
        attribution: 'Pack Freefall',
        manifest: { ok: true, problems: [], checked: 5, total: 5 },
      },
    }));
    bridge!.handlers['freefall.list'] = vi.fn(async () => ({ ok: true, data: sampleFreefallPack() }));
    bridge!.handlers['freefall.importItems'] = importMock;
    bridge!.install();
    mount(createElement(ReviewPanel));
    await flush(15);
    const text = document.body.textContent || '';
    expect(text).toContain('Pack Freefall (5)');
    expect(text).toContain('Pack Freefall · compétence');
    expect(text).toContain('Sécurité Freefall');
    expect(text).toContain('/freefall-plan');
    expect(text).toContain('source `freefall` distincte de l’auto-évolution');
    const boxes = Array.from(document.querySelectorAll('input[type="checkbox"]')) as HTMLInputElement[];
    const skillBox = boxes.find((input) => (input.getAttribute('aria-label') || '').includes('Sécurité Freefall'));
    const commandBox = boxes.find((input) => (input.getAttribute('aria-label') || '').includes('/freefall-plan'));
    expect(skillBox).toBeTruthy();
    expect(commandBox).toBeTruthy();
    await act(async () => {
      skillBox?.click();
      commandBox?.click();
    });
    const importButton = Array.from(document.querySelectorAll('button')).find((button) =>
      (button.textContent || '').includes('Importer la sélection (2)'),
    ) as HTMLButtonElement | undefined;
    await click(importButton);
    expect(importMock.mock.calls[0]?.[0]).toEqual(['skill:freefall-securite', 'command:freefall-plan']);
    expect(document.body.textContent).toContain('2 importé(s), 0 ignoré(s), 0 erreur(s).');
  });
});
