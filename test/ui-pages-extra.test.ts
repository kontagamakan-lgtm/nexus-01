// @vitest-environment jsdom
/* eslint-disable @typescript-eslint/no-explicit-any */
import { act, createElement, type ReactElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import ToastProvider from '../src/components/Toast';
import Console from '../src/pages/Console';
import Chat from '../src/pages/Chat';
import Journal from '../src/pages/Journal';
import Setup from '../src/pages/Setup';
import Models from '../src/pages/Models';
import Evolution from '../src/pages/Evolution';
import StudioPanel from '../src/components/agent/StudioPanel';
import {
  installUiBridge,
  sampleMemoryStatus,
  sampleModels,
  sampleModelSyncStatus,
  sampleExternalToolsStatus,
  samplePrintProfiles,
  sampleScultaStatus,
  sampleSettings,
  sampleStats,
  sampleStudioResult,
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

function buttonByAria(label: string, scope: ParentNode = document): HTMLButtonElement {
  const found = scope.querySelector(`[aria-label="${label}"]`) as HTMLButtonElement | null;
  if (!found) throw new Error(`Bouton aria introuvable : ${label}`);
  return found;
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
  const found = document.getElementById(id) as HTMLInputElement | HTMLTextAreaElement | null;
  if (!found) throw new Error(`Champ introuvable : ${id}`);
  return found;
}

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

function sampleTask(patch: Record<string, any> = {}) {
  return {
    id: 't1',
    prompt: 'Tâche exemple historique',
    category: 'analyse',
    status: 'done',
    best_model: 'Alpha',
    best_score: 0.9,
    comparison_mode: '3d',
    target_dimensions: [10, 20, 30],
    generation: 2,
    duration_ms: 1500,
    consensus_response: 'Réponse retenue finale',
    judge_model: 'Juge',
    score_source: 'juge',
    created_at: '2026-12-18T10:00:00.000Z',
    scores: [
      {
        model_id: 'm1', name: 'Alpha', provider: 'Fournisseur A', color: '#22d3ee',
        output: 'Réponse Alpha complète', score: 0.9, latency_ms: 900, tokens: 120,
        chosen: true, failed: false,
      },
      {
        model_id: 'm2', name: 'Beta', provider: 'Fournisseur B', color: '#f472b6',
        output: 'Texte partiel', score: 0, latency_ms: 0, tokens: 0,
        chosen: false, failed: true, error: 'Panne du modèle Beta',
      },
    ],
    ...patch,
  };
}

describe('Console : parcours de tâche, flux et erreurs', () => {
  it('sélectionne une tâche, lance avec flux, arrête, affiche le résultat et gère les erreurs', async () => {
    const task = sampleTask();
    const activeModels = sampleModels().map((model: any) => ({ ...model, status: 'active' }));
    bridge.handlers['stats.get'] = vi.fn(async () =>
      ok(sampleStats({ settings: sampleSettings({ scultaEnabled: true, maxParallel: 2 }), models: activeModels })),
    );
    bridge.handlers['tasks.list'] = vi.fn(async () => ok([task]));
    mount(createElement(Console));
    await flush(25);
    expect(document.body.textContent).toContain('Tâche exemple historique');
    await click(buttonByText(/Tâche exemple historique/));
    expect(document.body.textContent).toContain('Réponse retenue finale');
    expect(document.body.textContent).toContain('Panne du modèle Beta');

    const compare = buttonByAria('Comparaison 3D Sculta');
    await click(compare);
    expect(compare.getAttribute('aria-checked')).toBe('true');

    const pending = deferred<any>();
    const runMock: any = vi.fn(() => pending.promise);
    bridge.handlers['tasks.run'] = runMock;
    await setField(field('prompt') as HTMLTextAreaElement, 'Nouvelle tâche à lancer');
    await click(buttonByText('Exécuter'));
    expect(runMock).toHaveBeenCalledTimes(1);
    const runId = runMock.mock.calls[0][1];
    expect(runMock.mock.calls[0][2]).toEqual({ comparison3d: true });
    await act(async () => {
      bridge.emit('stream', { runId, model_id: 'm1', name: 'Alpha', color: '#22d3ee', delta: 'Bonjour ' });
      bridge.emit('stream', { runId, model_id: 'm1', name: 'Alpha', color: '#22d3ee', delta: 'monde' });
      bridge.emit('stream', { runId, model_id: 'm2', name: 'Beta', color: '#f472b6', delta: 'Autre' });
      bridge.emit('stream', { runId: 'autre-run', model_id: 'm1', name: 'Alpha', color: '#22d3ee', delta: 'Ignoré' });
    });
    await flush(4);
    const stopButton = buttonByText('Arrêter');
    await click(stopButton);
    expect(bridge.handlers['run.cancel']).toBeDefined();
    await act(async () => {
      pending.resolve(ok({ task: { ...task, status: 'done' }, results: task.scores, category: 'analyse', ranking_note: 'note' }));
    });
    await flush(15);
    expect(document.body.textContent).toContain('Réponse retenue finale');
    expect(document.body.textContent).toContain('Comparaison 3D Sculta');

    bridge.handlers['tasks.run'] = vi.fn(async () =>
      ok({ task: { ...task, status: 'stopped' }, results: task.scores, category: 'analyse', ranking_note: '', stopped: true }),
    );
    await setField(field('prompt') as HTMLTextAreaElement, 'Tâche arrêtée');
    await click(buttonByText('Exécuter'));
    await flush(10);
    expect(document.body.textContent).toContain('Tâche arrêtée');

    bridge.handlers['tasks.run'] = vi.fn(async () => ko('Panne fournisseur'));
    await setField(field('prompt') as HTMLTextAreaElement, 'Tâche en erreur');
    await click(buttonByText('Exécuter'));
    await flush(10);
    expect(document.body.textContent).toContain('Panne fournisseur');
  });

  it('affiche l’erreur de chargement et le cas sans modèle actif', async () => {
    bridge.handlers['tasks.list'] = vi.fn(async () => ok([]));
    bridge.handlers['stats.get'] = vi.fn(async () => ko('Noyau indisponible'));
    mount(createElement(Console));
    await flush(20);
    expect(document.body.textContent).toContain('Noyau indisponible');
  });
});

describe('Chat : flux, arrêt, reprise, erreurs et effacement', () => {
  it('envoie, reçoit un flux, arrête, affiche les scores, gère les erreurs et efface', async () => {
    const messages: any[] = [];
    const agentMessage = {
      id: 'a1',
      role: 'agent',
      content: 'Réponse de l’agent',
      author: 'NEXUS-01',
      created_at: '2026-12-18T10:00:00.000Z',
      comparison_mode: '3d',
      target_dimensions: [10, 20, 30],
      judge_model: 'Juge',
      duration_ms: 1400,
      scores: [
        { model_id: 'm1', name: 'Alpha', provider: 'P', color: '#22d3ee', score: 0.9, output: 'Texte Alpha', failed: false },
        { model_id: 'm2', name: 'Beta', provider: 'P', color: '#f472b6', score: 0.2, output: 'Partiel', error: 'Erreur Beta', failed: true },
        { model_id: 'm3', name: 'Gamma', provider: 'P', color: '#a3e635', score: 0.5, output: 'Autre', failed: false },
      ],
    };
    bridge.handlers['chat.list'] = vi.fn(async () => ok(messages));
    bridge.handlers['stats.get'] = vi.fn(async () =>
      ok(sampleStats({ settings: sampleSettings({ scultaEnabled: true, maxParallel: 2 }) })),
    );
    bridge.handlers['sculta.library'] = vi.fn(async () =>
      ok([{ id: 'cad1', title: 'Cube 3D', format: 'sculta', path: 'C:/travail/cube.sculta', previewDataUrl: 'data:image/png;base64,AAAA', brainPath: 'C:/cerveau/cube.md' }]),
    );
    mount(createElement(Chat));
    await flush(25);
    expect(document.body.textContent).toContain('Cube 3D');
    await click(buttonByText('Ouvrir le visualiseur 3D'));
    expect(document.querySelector('#chat-viewer[data-viewer-status="fallback"]')).toBeTruthy();
    expect(document.querySelector('#chat-viewer [data-viewer-fallback="source"]')).toBeTruthy();
    expect(document.getElementById('chat-viewer-fallback-preview')?.getAttribute('src')).toBe('data:image/png;base64,AAAA');
    expect(document.getElementById('chat-viewer-file')?.getAttribute('accept')).toContain('.3mf');
    expect(document.body.textContent).toContain('La bibliothèque conserve l’aperçu PNG/SVG, pas le maillage');
    await click(buttonByText('Fermer le visualiseur 3D'));
    expect(document.getElementById('chat-viewer')).toBeNull();

    await click(buttonByAria('Comparaison 3D Sculta'));
    const pending = deferred<any>();
    const sendMock: any = vi.fn(() => pending.promise);
    bridge.handlers['chat.send'] = sendMock;
    await setField(field('chat-input') as HTMLTextAreaElement, 'Bonjour agent');
    await click(buttonByAria('Envoyer le message'));
    expect(sendMock).toHaveBeenCalledTimes(1);
    const runId = sendMock.mock.calls[0][1];
    expect(sendMock.mock.calls[0][2]).toEqual({ comparison3d: true });
    await act(async () => {
      bridge.emit('stream', { runId, model_id: 'm1', name: 'Alpha', color: '#22d3ee', delta: 'Bonjour ' });
      bridge.emit('stream', { runId, model_id: 'm1', name: 'Alpha', color: '#22d3ee', delta: 'monde' });
      bridge.emit('stream', { runId, model_id: 'm2', name: 'Beta', color: '#f472b6', delta: 'Autre' });
      bridge.emit('stream', { runId: 'autre', model_id: 'm1', name: 'Alpha', color: '#22d3ee', delta: 'Ignoré' });
    });
    await flush(4);
    await click(buttonByAria('Arrêter la réponse'));
    messages.push({ id: 'u1', role: 'user', content: 'Bonjour agent', created_at: '2026-12-18T10:00:00.000Z' }, agentMessage);
    await act(async () => {
      pending.resolve(ok({ stopped: false }));
    });
    await flush(20);
    expect(document.body.textContent).toContain('Réponse de l’agent');
    expect(document.body.textContent).toContain('Alpha');
    expect(document.body.textContent).toContain('Erreur Beta');
    const toggle = buttonByText(/réponse\(s\), 1 retenue/);
    await click(toggle);
    expect(document.body.textContent).not.toContain('Texte Alpha');
    await click(toggle);
    expect(document.body.textContent).toContain('Texte Alpha');

    bridge.handlers['chat.send'] = vi.fn(async () => ok({ stopped: true }));
    await setField(field('chat-input') as HTMLTextAreaElement, 'Message interrompu');
    await click(buttonByAria('Envoyer le message'));
    await flush(15);
    expect(document.body.textContent).toContain('Message arrêté');

    bridge.handlers['chat.send'] = vi.fn(async () => ko('Modèle indisponible'));
    await setField(field('chat-input') as HTMLTextAreaElement, 'Message en erreur');
    await click(buttonByAria('Envoyer le message'));
    await flush(15);
    expect(document.body.textContent).toContain('Modèle indisponible');
    expect((field('chat-input') as HTMLTextAreaElement).value).toBe('Message en erreur');

    bridge.handlers['chat.clear'] = vi.fn(async () => ok({ ok: true }));
    await click(buttonByAria('Effacer la conversation'));
    expect(document.body.textContent).toContain('Effacer la conversation ?');
    await click(buttonByText('Effacer'));
    await flush(15);
    expect(bridge.handlers['chat.clear']).toHaveBeenCalled();
    expect(document.body.textContent).toContain('Conversation effacée');
  });

  it('choisit un modèle actif ou inactif par message et garde le mode automatique par défaut', async () => {
    const sample = sampleModels();
    const models = [
      { ...sample[0] },
      { ...sample[1], id: 'm3', name: 'Gamma', provider: 'Fournisseur C', api_model: 'modele-c', status: 'active' },
      { ...sample[1] },
    ];
    const history: any[] = [];
    const sent: any[] = [];
    const updateModel = vi.fn();
    bridge.handlers['models.update'] = updateModel;
    bridge.handlers['chat.list'] = vi.fn(async () => ok(history));
    bridge.handlers['stats.get'] = vi.fn(async () =>
      ok(sampleStats({ models, settings: sampleSettings({ scultaEnabled: true, maxParallel: 2 }) })),
    );
    bridge.handlers['sculta.library'] = vi.fn(async () => ok([]));
    bridge.handlers['skills.list'] = vi.fn(async () => ok([]));
    bridge.handlers['chat.send'] = vi.fn(async (text: string, _runId: string, options: any) => {
      sent.push(options);
      const stamp = '2026-12-21T10:00:00.000Z';
      history.push(
        {
          id: `u${sent.length}`, role: 'user', author: 'Vous', content: text,
          ...(options.modelId
            ? { model_id: options.modelId, model_name: options.modelId === 'm2' ? 'Beta' : 'Alpha' }
            : {}),
          created_at: stamp,
        },
        { id: `a${sent.length}`, role: 'agent', author: 'NEXUS-01', content: 'Réponse', created_at: stamp },
      );
      return ok({ stopped: false });
    });
    mount(createElement(Chat));
    await flush(25);

    const select = document.getElementById('chat-model') as HTMLSelectElement;
    expect(select).toBeTruthy();
    expect(select.disabled).toBe(false);
    expect(select.value).toBe('');
    const options = Array.from(select.options).map((option) => option.textContent?.trim() || '');
    expect(options[0]).toBe('Automatique (sélection par défaut)');
    expect(options).toContain('Alpha · Fournisseur A');
    expect(options).toContain('Gamma · Fournisseur C');
    expect(options).toContain('Beta · Fournisseur B (inactif)');
    const groups = Array.from(select.querySelectorAll('optgroup')).map((group) => group.label);
    expect(groups).toEqual(['Modèles actifs', 'Modèles inactifs (pour ce message uniquement)']);
    expect(document.body.textContent).toContain('2 actif(s)');

    await setField(field('chat-input') as HTMLTextAreaElement, 'Message auto');
    await click(buttonByAria('Envoyer le message'));
    await flush(20);
    expect(sent[0]).toEqual({ comparison3d: false });

    await setField(select, 'm2');
    expect(select.value).toBe('m2');
    expect(document.body.textContent).toContain(
      'Modèle inactif : utilisé pour ce message uniquement, sans l’activer dans la page Modèles.',
    );
    await setField(field('chat-input') as HTMLTextAreaElement, 'Message Beta');
    await click(buttonByAria('Envoyer le message'));
    await flush(20);
    expect(sent[1]).toEqual({ comparison3d: false, modelId: 'm2' });
    expect(document.body.textContent).toContain('Modèle : Beta');
    expect(updateModel).not.toHaveBeenCalled();

    const compare = buttonByAria('Comparaison 3D Sculta');
    await click(compare);
    expect(compare.getAttribute('aria-checked')).toBe('true');
    await setField(select, 'm1');
    expect(compare.getAttribute('aria-checked')).toBe('false');
    expect(select.value).toBe('m1');
    expect(document.body.textContent).toContain('Les messages partent uniquement vers ce modèle.');
    await setField(field('chat-input') as HTMLTextAreaElement, 'Message Alpha');
    await click(buttonByAria('Envoyer le message'));
    await flush(20);
    expect(sent[2]).toEqual({ comparison3d: false, modelId: 'm1' });
    expect(document.body.textContent).toContain('Modèle : Alpha');

    await click(compare);
    expect(compare.getAttribute('aria-checked')).toBe('true');
    expect(select.value).toBe('');
  });

  it('choisit manuellement une compétence active, l’envoie puis revient au chat normal', async () => {
    const messages: any[] = [];
    const activeSkill = {
      id: 's1',
      name: 'audit-securite',
      title: 'Audit de sécurité',
      description: 'Vérifie les entrées avant de conclure.',
      status: 'active',
      version: 1,
      source: 'user',
      usage: { reads: 0, lastReadAt: '' },
      createdAt: '2026-12-19T10:00:00.000Z',
      updatedAt: '2026-12-19T10:00:00.000Z',
    };
    bridge.handlers['chat.list'] = vi.fn(async () => ok(messages));
    bridge.handlers['stats.get'] = vi.fn(async () => ok(sampleStats({ settings: sampleSettings() })));
    bridge.handlers['sculta.library'] = vi.fn(async () => ok([]));
    bridge.handlers['skills.list'] = vi.fn(async () =>
      ok([
        activeSkill,
        { ...activeSkill, id: 's2', name: 'ancienne', title: 'Ancienne méthode', status: 'archived' },
      ]),
    );
    const sent: any[] = [];
    bridge.handlers['chat.send'] = vi.fn(async (text: string, _runId: string, options: any) => {
      sent.push(options);
      messages.push(
        {
          id: `u${sent.length}`,
          role: 'user',
          author: 'Vous',
          content: text,
          skill_name: 'audit-securite',
          skill_title: 'Audit de sécurité',
          created_at: '2026-12-19T10:00:00.000Z',
        },
        {
          id: `a${sent.length}`,
          role: 'agent',
          author: 'NEXUS-01',
          content: 'Réponse auditée',
          created_at: '2026-12-19T10:00:00.000Z',
        },
      );
      return ok({ stopped: false });
    });
    mount(createElement(Chat));
    await flush(25);

    const select = document.getElementById('chat-skill') as HTMLSelectElement;
    expect(select).toBeTruthy();
    expect(select.disabled).toBe(false);
    const labels = Array.from(select.options).map((option) => option.textContent?.trim());
    expect(labels).toContain('Audit de sécurité');
    expect(labels).not.toContain('Ancienne méthode');

    await setField(select, 's1');
    expect(document.body.textContent).toContain('Vérifie les entrées avant de conclure.');
    await setField(field('chat-input') as HTMLTextAreaElement, 'Audite cette fonction');
    await click(buttonByAria('Envoyer le message'));
    await flush(15);
    expect(sent[0]).toEqual({ comparison3d: false, skillId: 's1' });
    expect(document.body.textContent).toContain('Réponse auditée');
    expect(document.body.textContent).toContain('Compétence : Audit de sécurité');

    await setField(select, '');
    await setField(field('chat-input') as HTMLTextAreaElement, 'Message normal');
    await click(buttonByAria('Envoyer le message'));
    await flush(15);
    expect(sent[1]).toEqual({ comparison3d: false });
  });

  it('joint un logiciel, un fichier ou un dossier et les affiche dans le message', async () => {
    const history: any[] = [];
    const sent: any[] = [];
    const pickedKinds: string[] = [];
    bridge.handlers['chat.list'] = vi.fn(async () => ok(history));
    bridge.handlers['stats.get'] = vi.fn(async () => ok(sampleStats({ settings: sampleSettings({ scultaEnabled: false }) })));
    bridge.handlers['sculta.library'] = vi.fn(async () => ok([]));
    bridge.handlers['skills.list'] = vi.fn(async () => ok([]));
    bridge.handlers['chat.pickAttachment'] = vi.fn(async (kind: string) => {
      pickedKinds.push(kind);
      return ok({
        canceled: false,
        attachments: kind === 'folder'
          ? [{ id: 'att-dossier', kind: 'folder', name: 'projet', path: 'C:/travail/projet', size: 0, label: 'Dossier · 3 élément(s)' }]
          : [{ id: 'att-exe', kind: 'software', name: 'setup.exe', path: 'C:/outils/setup.exe', size: 2048, label: 'Logiciel · 2 Ko' }],
      });
    });
    bridge.handlers['chat.send'] = vi.fn(async (text: string, _runId: string, options: any) => {
      sent.push({ text, options });
      const attachment = options.attachmentIds?.[0] === 'att-dossier'
        ? { id: 'att-dossier', kind: 'folder', name: 'projet', path: 'C:/travail/projet', label: 'Dossier · 3 élément(s)' }
        : { id: 'att-exe', kind: 'software', name: 'setup.exe', path: 'C:/outils/setup.exe', label: 'Logiciel · 2 Ko' };
      history.push(
        { id: `u${sent.length}`, role: 'user', author: 'Vous', content: text, attachments: [attachment], created_at: '2026-12-23T10:00:00.000Z' },
        { id: `a${sent.length}`, role: 'agent', author: 'NEXUS-01', content: 'Réponse jointe', created_at: '2026-12-23T10:00:01.000Z' },
      );
      return ok({ stopped: false });
    });
    mount(createElement(Chat));
    await flush(25);

    await click(buttonByAria('Joindre un fichier ou un logiciel'));
    expect(pickedKinds).toEqual(['file']);
    expect(document.body.textContent).toContain('setup.exe');
    expect(document.querySelector('[aria-label="Pièces jointes prêtes à envoyer"]')?.textContent).toContain('Logiciel · 2 Ko');
    await setField(field('chat-input') as HTMLTextAreaElement, 'Analyse ce logiciel');
    await click(buttonByAria('Envoyer le message'));
    await flush(20);
    expect(sent[0]).toEqual({ text: 'Analyse ce logiciel', options: { comparison3d: false, attachmentIds: ['att-exe'] } });
    expect(document.querySelector('[aria-label="Pièces jointes du message"]')?.textContent).toContain('Logiciel · 2 Ko');
    expect(document.querySelector('[aria-label="Pièces jointes prêtes à envoyer"]')).toBeNull();

    await click(buttonByAria('Joindre un dossier'));
    expect(pickedKinds).toEqual(['file', 'folder']);
    expect(document.querySelector('[aria-label="Pièces jointes prêtes à envoyer"]')?.textContent).toContain('Dossier · 3 élément(s)');
    const sendButton = buttonByAria('Envoyer le message') as HTMLButtonElement;
    expect(sendButton.disabled).toBe(false);
    await click(sendButton);
    await flush(20);
    expect(sent[1]).toEqual({ text: 'Analyse les éléments joints.', options: { comparison3d: false, attachmentIds: ['att-dossier'] } });
    expect(document.body.textContent).toContain('Analyse les éléments joints.');
  });

  it('accepte le glisser-déposer de fichiers et de dossiers avec la même limite', async () => {
    bridge.handlers['chat.list'] = vi.fn(async () => ok([]));
    bridge.handlers['stats.get'] = vi.fn(async () => ok(sampleStats({ settings: sampleSettings({ scultaEnabled: false }) })));
    bridge.handlers['sculta.library'] = vi.fn(async () => ok([]));
    bridge.handlers['skills.list'] = vi.fn(async () => ok([]));
    mount(createElement(Chat));
    await flush(25);
    const root = document.querySelector('[aria-label="Conversation"]')?.parentElement as HTMLElement;
    const dropEvent = (type: string) => {
      const event = new Event(type, { bubbles: true, cancelable: true });
      Object.defineProperty(event, 'dataTransfer', {
        value: { types: ['Files'], files: [], items: [], dropEffect: '' },
      });
      return event;
    };
    expect(document.querySelector('[aria-label="Zone de dépôt des pièces jointes"]')).toBeNull();
    await act(async () => {
      root.dispatchEvent(dropEvent('dragenter'));
    });
    expect(document.querySelector('[aria-label="Zone de dépôt des pièces jointes"]')).toBeTruthy();
    expect(document.body.textContent).toContain('Déposez les fichiers ou dossiers ici');

    const dropped = [
      { id: 'drop-file', kind: 'file', name: 'note.txt', path: 'C:/essai/note.txt', size: 8, label: 'TXT · 8 o' },
      { id: 'drop-folder', kind: 'folder', name: 'dossier', path: 'C:/essai/dossier', size: 0, label: 'Dossier · 2 élément(s)' },
      ...Array.from({ length: 9 }, (_, index) => ({
        id: `drop-${index}`,
        kind: 'file',
        name: `f${index}.txt`,
        path: `C:/essai/f${index}.txt`,
        size: 1,
        label: 'TXT · 1 o',
      })),
    ];
    await act(async () => {
      bridge.emit('chatDrop', { canceled: false, attachments: dropped });
    });
    await flush(8);
    expect(document.querySelectorAll('[aria-label="Pièces jointes prêtes à envoyer"] li')).toHaveLength(10);
    expect(document.querySelector('[aria-label="Pièces jointes prêtes à envoyer"]')?.textContent).toContain('Dossier · 2 élément(s)');
    expect(document.body.textContent).toContain('Maximum 10 pièces jointes par message.');

    await act(async () => {
      root.dispatchEvent(dropEvent('drop'));
    });
    expect(document.querySelector('[aria-label="Zone de dépôt des pièces jointes"]')).toBeNull();

    await act(async () => {
      bridge.emit('chatDrop', { canceled: false, attachments: [], error: 'Dépôt refusé.' });
    });
    await flush(6);
    expect(document.body.textContent).toContain('Dépôt refusé.');
  });

  it('affiche l’erreur de chargement du chat', async () => {
    bridge.handlers['chat.list'] = vi.fn(async () => ok([]));
    bridge.handlers['stats.get'] = vi.fn(async () => ko('Stats indisponibles'));
    mount(createElement(Chat));
    await flush(20);
    expect(document.body.textContent).toContain('Stats indisponibles');
  });
});

describe('Setup : validation, test, modèles, Obsidian et démarrage', () => {
  it('guide le premier démarrage avec erreurs contrôlées', async () => {
    let statusCalls = 0;
    bridge.handlers['memory.status'] = vi.fn(async () => {
      statusCalls += 1;
      return ok(sampleMemoryStatus({ installed: statusCalls > 1 }));
    });
    bridge.handlers['memory.install'] = vi.fn(async () => ok({ ok: true, installed: true }));
    const complete: any = vi.fn(async () => ok({ settings: sampleSettings(), models: sampleModels() }));
    bridge.handlers['settings.completeSetup'] = complete;
    const onComplete = vi.fn();
    mount(createElement(Setup, { onComplete }));
    await flush(25);
    expect(document.body.textContent).toContain('Bienvenue dans NEXUS-01');

    await click(buttonByText('Installer Obsidian'));
    await flush(15);
    expect(document.body.textContent).toContain('Obsidian est installé');

    await click(buttonByText("Démarrer l'agent"));
    expect(document.body.textContent).toContain('Saisissez une clé API');

    await click(buttonByText('Ollama (local)'));
    await setField(field('setup-key') as HTMLInputElement, 'ollama-local');
    await click(buttonByText("Démarrer l'agent"));
    expect(document.body.textContent).toContain('Sélectionnez au moins un modèle');

    bridge.handlers['settings.test'] = vi.fn(async () => ok({ models: [] }));
    await click(buttonByText('Tester'));
    await flush(15);
    expect(document.body.textContent).toContain('ne liste aucun modèle');

    bridge.handlers['settings.test'] = vi.fn(async () => ok({ models: ['m1', 'm2', 'm3'] }));
    await click(buttonByText('Tester'));
    await flush(15);
    const checks = Array.from(document.querySelectorAll('input[type="checkbox"]')) as HTMLInputElement[];
    expect(checks.length).toBeGreaterThanOrEqual(3);
    expect(checks.every((input) => input.checked)).toBe(true);
    await click(checks[0]);
    expect(document.body.textContent).toContain('2 modèle(s) sélectionné(s)');
    await setField(document.querySelector('[aria-label="Identifiant du modèle à ajouter"]') as HTMLInputElement, 'm4');
    await click(buttonByText('Ajouter'));
    expect(document.body.textContent).toContain('3 modèle(s) sélectionné(s)');

    await setField(field('setup-brain-size') as HTMLInputElement, '0');
    await click(buttonByText("Démarrer l'agent"));
    expect(document.body.textContent).toContain('Choisissez une taille de cerveau entre');

    await setField(field('setup-brain-size') as HTMLInputElement, '500');
    complete.mockImplementationOnce(async () => ko('Écriture refusée'));
    await click(buttonByText("Démarrer l'agent"));
    await flush(15);
    expect(document.body.textContent).toContain('Écriture refusée');

    await click(buttonByText("Démarrer l'agent"));
    await flush(15);
    expect(complete).toHaveBeenCalled();
    expect(onComplete).toHaveBeenCalledTimes(1);
  });
});

describe('Assistant outils externes au premier démarrage', () => {
  it('liste les outils, installe les manquants en un clic et rafraîchit le statut', async () => {
    const base = sampleExternalToolsStatus();
    const missing = base.items.map((item: any) => {
      if (item.id === 'hex' || item.id === 'tesseract') return { ...item, installed: false, installable: true, detail: '' };
      if (item.id === 'sculta-print') return { ...item, installed: false, installable: false, detail: '' };
      return item;
    });
    let statusCalls = 0;
    bridge.handlers['tools.status'] = vi.fn(async () => ok(sampleExternalToolsStatus({
      items: statusCalls++ === 0 ? missing : base.items,
    })));
    const install = vi.fn(async (id: string) => ok({
      id, ok: true, installed: true, alreadyInstalled: false, restartRequired: true, message: `${id} installé.`,
    }));
    bridge.handlers['tools.install'] = install;
    mount(createElement(Setup, { onComplete: vi.fn() }));
    await flush(25);
    expect(document.body.textContent).toContain('Outils externes');
    expect(document.body.textContent).toContain('7/10 prêts');
    expect(document.body.textContent).toContain('Sculta Print');
    expect(document.body.textContent).toContain('Commande officielle à exécuter');
    expect(document.body.textContent).toContain('cargo install --git https://github.com/wrong-nebula/sculta sculta-print');
    expect(document.body.textContent).toContain('Manuel');
    const start = buttonByText('Installer les outils manquants');
    expect(start.disabled).toBe(false);
    await click(start);
    await flush(30);
    expect(install.mock.calls.map((call: any[]) => call[0])).toEqual(['hex', 'tesseract']);
    expect(document.body.textContent).toContain('2 outil(s) installé(s).');
    expect(document.body.textContent).toContain('Redémarrez NEXUS-01');
    expect(document.body.textContent).toContain('10/10 prêts');
    expect(buttonByText('Installer les outils manquants').disabled).toBe(true);
  });

  it('affiche une erreur par outil et relance seulement les outils encore manquants', async () => {
    const base = sampleExternalToolsStatus();
    const missing = base.items.map((item: any) => (item.id === 'hex' || item.id === 'magnitude'
      ? { ...item, installed: false, installable: true, detail: '' }
      : item));
    let done = false;
    bridge.handlers['tools.status'] = vi.fn(async () => ok(sampleExternalToolsStatus({ items: done ? base.items : missing })));
    bridge.handlers['tools.install'] = vi.fn(async (id: string) => {
      if (id === 'hex') return { ok: false, error: { code: 'TOOL', message: 'Téléchargement refusé.' } };
      done = true;
      return ok({ id, ok: true, installed: true, alreadyInstalled: false, restartRequired: true, message: `${id} installé.` });
    });
    mount(createElement(Setup, { onComplete: vi.fn() }));
    await flush(25);
    await click(buttonByText('Installer les outils manquants'));
    await flush(30);
    expect(document.body.textContent).toContain('Téléchargement refusé.');
    expect(document.body.textContent).toContain('1 outil(s) installé(s), 1 en échec.');
    expect(document.body.textContent).toContain('10/10 prêts');
    const section = document.querySelector('section[aria-labelledby="external-tools-heading"]');
    expect(section?.textContent).toContain('Obsidian reste géré séparément');
    expect(Array.from(section?.querySelectorAll('li') || []).some((item) => item.textContent?.includes('Installer Obsidian'))).toBe(false);
  });

  it('installe Sculta Print automatiquement quand Rust et cargo sont disponibles', async () => {
    const base = sampleExternalToolsStatus();
    const missingPrint = base.items.map((item: any) => (item.id === 'sculta-print'
      ? { ...item, installed: false, installable: true, detail: '' }
      : item));
    bridge.handlers['tools.status'] = vi.fn()
      .mockResolvedValueOnce(ok(sampleExternalToolsStatus({ items: missingPrint })))
      .mockResolvedValue(ok(base));
    const install = vi.fn(async (id: string) => ok({
      id, ok: true, installed: true, alreadyInstalled: false, restartRequired: true, message: `${id} installé.`,
    }));
    bridge.handlers['tools.install'] = install;
    mount(createElement(Setup, { onComplete: vi.fn() }));
    await flush(25);
    expect(document.body.textContent).toContain('Commande officielle à exécuter');
    expect(document.body.textContent).toContain('cargo install --git https://github.com/wrong-nebula/sculta sculta-print');
    expect(document.body.textContent).toContain('9/10 prêts');
    await click(buttonByText('Installer les outils manquants'));
    await flush(30);
    expect(install).toHaveBeenCalledWith('sculta-print');
    expect(document.body.textContent).toContain('10/10 prêts');
  });
});

describe('Atelier 3D Sculta : actions, impression et erreurs', () => {
  it('exécute, sauvegarde, exporte, mémorise et pilote l’impression', async () => {
    bridge.handlers['settings.get'] = vi.fn(async () =>
      ok(sampleSettings({ obsidianEnabled: true, obsidianVault: 'C:/cerveau', scultaPrinter: 'Bambu A1', scultaMaterial: 'PLA' })),
    );
    bridge.handlers['sculta.printProfiles'] = vi.fn(async () => ok(samplePrintProfiles()));
    const studioRun = vi.fn(async () => ok(sampleStudioResult()));
    bridge.handlers['sculta.studioRun'] = studioRun;
    mount(createElement(StudioPanel));
    await flush(30);
    expect(document.body.textContent).toContain('CLI Sculta prête');

    await click(buttonByText('Exécuter et prévisualiser'));
    await flush(15);
    expect(studioRun).toHaveBeenCalled();
    expect(document.querySelector('#sculta-preview')).toBeTruthy();
    expect(document.querySelector('#sculta-blueprint')).toBeTruthy();
    expect(document.body.textContent).toContain('Rendu prêt');
    expect(document.querySelector('#studio-viewer[data-viewer-status="fallback"]')).toBeTruthy();
    expect(document.querySelector('[data-viewer-fallback="webgl2"]')).toBeTruthy();
    expect(document.getElementById('studio-viewer-fallback-preview')?.getAttribute('src')).toMatch(/^data:image\/png;base64,/);
    expect(document.getElementById('studio-viewer-fallback-blueprint')).toBeTruthy();
    expect(document.body.textContent).toContain('GLB temporaire borné');
    expect(document.body.textContent).toContain('three.js local');
    expect(document.getElementById('studio-viewer-file')?.getAttribute('accept')).toContain('.glb');
    expect(document.body.textContent).toContain('Les mesures, le volume et l’étanchéité viennent de Sculta');

    await click(buttonByText('Point de reprise'));
    await click(buttonByText('Restaurer le point'));
    expect(bridge.handlers['sculta.studioTx']).toHaveBeenCalledTimes(2);

    await setField(field('sculta-studio-title') as HTMLInputElement, 'Cube final');
    await setField(field('sculta-studio-path') as HTMLInputElement, 'exports/cube.stl');
    await setField(field('sculta-studio-format') as unknown as HTMLSelectElement, 'stl');
    await click(buttonByText('Exporter le modèle'));
    await flush(15);
    expect(document.body.textContent).toContain('Export STL');

    await click(buttonByText('Enregistrer dans Obsidian'));
    await flush(15);
    expect(document.body.textContent).toContain('Note enregistrée');

    await setField(field('sculta-print-modifiers') as HTMLInputElement, 'logo, renfort');
    await click(document.getElementById('sculta-print-check') as HTMLElement);
    await flush(15);
    expect(document.body.textContent).toContain('Imprimabilité : oui');
    await click(document.getElementById('sculta-print-orient-button') as HTMLElement);
    await flush(15);
    expect(document.body.textContent).toContain('Orientation automatique');
    await click(document.getElementById('sculta-print-export') as HTMLElement);
    await flush(15);
    expect(document.body.textContent).toContain('Export 3MF');

    bridge.handlers['sculta.studioRun'] = vi.fn(async () => ko('Erreur de script'));
    await click(buttonByText('Exécuter et prévisualiser'));
    await flush(15);
    expect(document.body.textContent).toContain('Erreur de script');
    bridge.handlers['sculta.printCheck'] = vi.fn(async () => ko('Impression impossible'));
    await click(document.getElementById('sculta-print-check') as HTMLElement);
    await flush(15);
    expect(document.body.textContent).toContain('Impression impossible');
  });

  it('affiche l’état absent et les erreurs de chargement', async () => {
    bridge.handlers['sculta.status'] = vi.fn(async () => ok(sampleScultaStatus({ installed: false, enabled: false, printToolsReady: false })));
    mount(createElement(StudioPanel));
    await flush(25);
    expect(document.body.textContent).toContain('CLI Sculta absente');
    expect((buttonByText('Point de reprise') as HTMLButtonElement).disabled).toBe(true);
    await act(async () => {
      root?.unmount();
    });
    root = null;
    container?.remove();
    container = null;
    document.body.innerHTML = '';
    bridge.handlers['settings.get'] = vi.fn(async () => ko('Réglages illisibles'));
    mount(createElement(StudioPanel));
    await flush(25);
    expect(document.body.textContent).toContain('Réglages illisibles');
  });
});

describe('Modèles et Évolution : actions principales', () => {
  it('ouvre le visualiseur 3D local dans le Journal avec le repli PNG', async () => {
    bridge.handlers['stats.get'] = vi.fn(async () =>
      ok(sampleStats({ settings: sampleSettings({ scultaUnit: 'cm' }) })),
    );
    bridge.handlers['sculta.library'] = vi.fn(async () => ok([{
      id: 'cad1', title: 'Cube 3D', format: 'sculta', path: 'cube.sculta',
      previewDataUrl: 'data:image/png;base64,AAAA', brainPath: '', createdAt: '2026-12-18T10:00:00.000Z',
    }]));
    mount(createElement(Journal));
    await flush(25);
    await click(buttonByText('Ouvrir le visualiseur 3D'));
    expect(document.querySelector('#journal-viewer[data-viewer-status="fallback"]')).toBeTruthy();
    expect(document.querySelector('#journal-viewer [data-viewer-fallback="source"]')).toBeTruthy();
    expect(document.getElementById('journal-viewer-fallback-preview')?.getAttribute('src')).toBe('data:image/png;base64,AAAA');
    expect(document.body.textContent).toContain('Unité Sculta : cm');
    expect(document.body.textContent).toContain('three.js local');
  });
  it('ajoute, modifie, bascule et supprime un modèle', async () => {
    mount(createElement(Models));
    await flush(25);
    expect(document.body.textContent).toContain('modèle(s) enregistré(s)');
    expect(document.body.textContent).toContain('Dernière synchronisation automatique');
    expect(document.body.textContent).toContain('1 nouveau(x) modèle(s) ajouté(s) (modele-c) depuis api.exemple.test');
    await click(buttonByText('Trio de comparaison'));
    await flush(15);
    expect(bridge.handlers['models.addTrio']).toHaveBeenCalled();
    await click(buttonByText('Modèles gratuits'));
    await flush(15);
    expect(bridge.handlers['models.addFree']).toHaveBeenCalled();
    await click(buttonByText('Ajouter tous les modèles disponibles'));
    await flush(15);
    expect(bridge.handlers['models.syncAll']).toHaveBeenCalled();
    await click(buttonByAria('Clés API de Alpha'));
    await flush(20);
    expect(bridge.handlers['keyPools.get']).toHaveBeenCalledWith('modele-a');
    expect(document.body.textContent).toContain('Rotation de clés API');
    expect(document.body.textContent).toContain('••••1111');
    await setField(field('key-pool-input') as HTMLTextAreaElement, 'sk-test-1111111111111111\nsk-test-2222222222222222');
    await click(buttonByText('Ajouter les clés'));
    await flush(15);
    expect(bridge.handlers['keyPools.add']).toHaveBeenCalledWith('modele-a', 'sk-test-1111111111111111\nsk-test-2222222222222222');
    await click(buttonByText('Fermer'));
    await click(buttonByText('Ajouter un modèle'));
    await click(buttonByText('Ajouter'));
    expect(document.body.textContent).toContain('obligatoires');
    await setField(field('model-name') as HTMLInputElement, 'Gamma');
    await setField(field('model-provider') as HTMLInputElement, 'Local');
    await setField(field('model-api') as HTMLInputElement, 'gamma');
    await click(buttonByText('Ajouter'));
    await flush(15);
    expect(bridge.handlers['models.create']).toHaveBeenCalled();

    await click(buttonByAria('Modifier Alpha'));
    await setField(field('model-name') as HTMLInputElement, 'Alpha 2');
    await click(buttonByText('Enregistrer'));
    await flush(15);
    expect(bridge.handlers['models.update']).toHaveBeenCalled();

    await click(buttonByText('Désactiver'));
    await click(buttonByAria('Supprimer Alpha'));
    await click(buttonByText('Supprimer'));
    await flush(15);
    expect(bridge.handlers['models.remove']).toHaveBeenCalled();
  });

  it('affiche la dernière synchronisation automatique et ses résultats', async () => {
    bridge.handlers['models.syncStatus'] = vi.fn(async () => ok(sampleModelSyncStatus({
      status: 'error', error: 'Délai dépassé', added: 0, addedNames: [], total: 0,
    })));
    mount(createElement(Models));
    await flush(25);
    expect(document.body.textContent).toContain('Dernière synchronisation automatique');
    expect(document.body.textContent).toContain('Le fournisseur api.exemple.test n’a pas répondu : Délai dépassé');
    expect(document.querySelector('[data-sync-status="error"]')).toBeTruthy();

    bridge.handlers['models.syncStatus'] = vi.fn(async () => ok(null));
    await act(async () => {
      bridge.emit('modelsSync', sampleModelSyncStatus({ status: 'no_key', added: 0, addedNames: [], total: 0 }));
    });
    await flush(20);
    expect(document.body.textContent).toContain('Aucune synchronisation automatique pour le moment.');

    bridge.handlers['models.syncStatus'] = vi.fn(async () => ok(sampleModelSyncStatus({
      status: 'ok', added: 0, addedNames: [], total: 3,
    })));
    await act(async () => {
      bridge.emit('modelsSync', sampleModelSyncStatus({ status: 'ok', added: 0, addedNames: [], total: 3 }));
    });
    await flush(20);
    expect(document.body.textContent).toContain('Aucun nouveau modèle chez api.exemple.test (3 modèle(s) disponible(s), déjà configuré(s)).');

    bridge.handlers['models.syncAll'] = vi.fn(async () => ok({
      provider: 'api.exemple.test', source: 'error', status: 'error', total: 0, created: [], skipped: [], error: 'Délai dépassé',
    }));
    await click(buttonByText('Ajouter tous les modèles disponibles'));
    await flush(15);
    expect(document.body.textContent).toContain('Le fournisseur n’a pas répondu : Délai dépassé.');
    expect(bridge.subscriptions.modelsSync?.length).toBeGreaterThan(0);
  });

  it('déclenche un cycle d’évolution et gère les erreurs', async () => {
    bridge.handlers['evolve.run'] = vi.fn(async () =>
      ok({
        generation: 4,
        fitness: 82,
        events: [{ id: 'ev1', type: 'mutation', description: 'Poids ajusté de Alpha', created_at: '2026-12-18T10:00:00.000Z' }],
        genome: {},
      }),
    );
    mount(createElement(Evolution));
    await flush(25);
    expect(document.body.textContent).toContain('Fitness global');
    expect(document.body.textContent).toContain('Carte 3D de l’évolution');
    expect(document.querySelector('#evolution-map[data-evolution-map="fallback"]')).toBeTruthy();
    expect(document.querySelector('[data-evolution-map-fallback="webgl2"]')).toBeTruthy();
    expect(document.querySelector('svg[role="img"]')).toBeTruthy();
    await click(buttonByText('Déclencher un cycle'));
    await flush(20);
    expect(document.body.textContent).toContain('Poids ajusté de Alpha');
    expect(document.body.textContent).toContain('Cycle 4 terminé');

    bridge.handlers['evolve.run'] = vi.fn(async () => ko('Cycle impossible'));
    await click(buttonByText('Déclencher un cycle'));
    await flush(20);
    expect(document.body.textContent).toContain('Cycle impossible');
  });
});
