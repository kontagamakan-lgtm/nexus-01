// @vitest-environment jsdom
/* eslint-disable @typescript-eslint/no-explicit-any */
import { act, createElement, type ReactElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import ToastProvider from '../src/components/Toast';
import {
  installUiBridge,
  sampleAgentResult,
  sampleBudget,
  sampleConnection,
  sampleModels,
  sampleSettings,
  type UiBridge,
} from './helpers/ui-bridge';
import AgentTask from '../src/components/agent/AgentTask';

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

function mount(element: ReactElement) {
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
  act(() => root?.render(createElement(ToastProvider, null, element)));
}

async function flush(ms = 10) {
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, ms));
  });
}

async function click(el: Element) {
  await act(async () => {
    (el as HTMLElement).click();
  });
  await flush(4);
}

function buttonByText(label: string | RegExp, scope: ParentNode = document): HTMLButtonElement {
  const found = Array.from(scope.querySelectorAll('button')).find((item) => {
    const text = (item.textContent || '').trim();
    return typeof label === 'string' ? text === label : label.test(text);
  });
  if (!found) throw new Error(`Bouton introuvable : ${String(label)}`);
  return found as HTMLButtonElement;
}

async function set(el: HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement, value: string) {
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

function emitEvent(event: Record<string, any>) {
  act(() => bridge.emit('agent', event));
}

function liWith(text: string): HTMLLIElement {
  const found = Array.from(document.querySelectorAll('li')).find((li) => (li.textContent || '').includes(text));
  if (!found) throw new Error(`Ligne introuvable : ${text}`);
  return found as HTMLLIElement;
}

function autoSection(): HTMLElement {
  return document.getElementById('auto-goal')!.closest('section') as HTMLElement;
}

function runsSample() {
  return [
    {
      runId: 'run-a', prompt: 'Analyser le dossier', statusLabel: 'interrompu', steps: 3, tokens: 200, model: 'modele-a',
      kind: 'agent', updatedAt: '2026-12-18T10:00:00.000Z', reply: 'Réponse partielle', error: '', resumable: true,
    },
    {
      runId: 'run-b', prompt: '', statusLabel: 'en cours', steps: 1, tokens: 0, model: '',
      kind: 'autonomy', updatedAt: '2026-12-18T10:05:00.000Z', reply: '', error: 'Erreur précédente', resumable: false,
    },
  ];
}

describe('AgentTask', () => {
  it('lance, contrôle, reprend, émet des événements et pilote le mode autonome', async () => {
    const models = [
      ...sampleModels(),
      { ...sampleModels()[0], id: 'm3', name: 'Gamma', api_model: 'modele-c', status: 'active' },
    ];
    bridge.handlers['connections.list'] = vi.fn(async () => ({
      ok: true,
      data: [
        sampleConnection({ id: 'conn-1', name: 'Connexion A', model: 'modele-a', enabled: true }),
        sampleConnection({ id: 'conn-2', name: 'Connexion B', model: '', enabled: true }),
        sampleConnection({ id: 'conn-3', name: 'Connexion coupée', model: 'modele-x', enabled: false }),
      ],
    }));
    bridge.handlers['agent.listRuns'] = vi.fn(async () => ({ ok: true, data: runsSample() }));
    bridge.handlers['budget.summary'] = vi.fn(async () => ({ ok: true, data: sampleBudget() }));
    let autoStatus: any = {
      enabled: true, allowDangerous: false, maxPerDay: 3, cyclesToday: 1,
      current: { goal: 'Analyser tous les documents du dossier', cycle: 2, maxCycles: 5, status: 'paused', lastReply: 'Dernière réponse autonome' },
      history: [{ id: 'h1', goal: 'Objectif terminé', status: 'done', cycles: 2, finishedAt: '2026-12-17T10:00:00.000Z' }],
    };
    bridge.handlers['autonomy.status'] = vi.fn(async () => ({ ok: true, data: autoStatus }));
    mount(createElement(AgentTask, { models, settings: sampleSettings() }));
    await flush(20);
    expect(document.body.textContent).toContain('Automatique (premier modèle actif)');
    expect(document.body.textContent).toContain('Les commandes actives');
    expect(document.body.textContent).toContain('appliquées automatiquement quand la demande correspond');
    expect(document.body.textContent).toContain('Alpha · modele-a');
    expect(document.body.textContent).toContain('Gamma · modele-c');
    expect(document.body.textContent).not.toContain('Beta · modele-b');
    expect(document.body.textContent).toContain('Connexion A · modele-a');
    expect(document.body.textContent).toContain('Connexion B');
    expect(document.body.textContent).not.toContain('Connexion coupée');
    expect(document.body.textContent).toContain('Analyser le dossier');
    expect(document.body.textContent).toContain('Réponse partielle');
    expect(document.body.textContent).toContain('(sans texte)');
    expect(document.body.textContent).toContain('Erreur précédente');
    expect(document.body.textContent).toContain('· autonome');
    expect(document.body.textContent).toContain('modèle ?');
    expect(document.body.textContent).toContain('Semaine 2026-W51');
    expect(document.body.textContent).toContain('sur 5.00 $ (30 %)');
    expect(document.body.textContent).toContain('Mois 2026-12');
    expect(document.body.textContent).toContain('sur 20.00 $ (21 %)');
    expect(document.body.textContent).toContain('Aujourd’hui : 1/3 cycle(s).');
    expect(document.body.textContent).toContain('Mission : Analyser tous les documents du dossier · cycle 2/5 · statut paused');
    expect(document.body.textContent).toContain('Dernière réponse autonome');
    expect(document.body.textContent).toContain('Objectif terminé');

    // Erreurs de saisie
    await click(buttonByText(/Lancer l’agent/));
    expect(document.body.textContent).toContain('Écrivez une demande pour l’agent.');
    await click(buttonByText('Lancer en autonome'));
    expect(document.body.textContent).toContain('Écrivez un objectif autonome.');

    // Lancement simple avec modèle et connexion
    const prompt = document.getElementById('agent-prompt') as HTMLTextAreaElement;
    await set(prompt, '  Liste les fichiers  ');
    await set(document.getElementById('agent-model') as HTMLSelectElement, 'm1');
    await set(document.getElementById('agent-connection') as HTMLSelectElement, 'conn-1');
    await click(buttonByText(/Lancer l’agent/));
    await flush(10);
    expect(bridge.handlers['agent.run']).toHaveBeenCalledWith({ prompt: 'Liste les fichiers', modelId: 'm1', profileId: 'conn-1' });
    expect(document.body.textContent).toContain('Résultat de l’agent');
    expect(document.body.textContent).toContain('Réponse finale de l’agent.');
    expect(document.body.textContent).toContain('Statut : done · 2 étape(s) · 120 jeton(s) · 0.0012 $ · principal · 0 s');
    expect(document.body.textContent).toContain('Question suivante ? (coût séparé : 0.0001 $)');
    expect(document.body.textContent).toContain('Exécution active ou dernière exécution : run-1');
    await click(buttonByText('Question suivante ?'));
    expect(prompt.value).toBe('Question suivante ?');

    // Contrôles de l’exécution
    bridge.handlers['agent.pause'] = vi.fn(async () => ({ ok: true, data: { ok: true } }));
    await click(buttonByText('Pause'));
    expect(bridge.handlers['agent.pause']).toHaveBeenCalledWith('run-1');
    expect(document.body.textContent).toContain('Exécution mise en pause.');
    bridge.handlers['agent.pause'] = vi.fn(async () => ({ ok: true, data: { ok: false } }));
    await click(buttonByText('Pause'));
    expect(document.body.textContent).toContain('Cette exécution n’est pas active.');
    bridge.handlers['agent.resume'] = vi.fn(async () => ({ ok: true, data: sampleAgentResult({ reply: 'Reprise terminée', stopReason: 'max_steps', connectionName: 'Connexion A', route: '', model: 'modele-a', steps: undefined, costUsd: 0, ledger: {} }) }));
    await click(buttonByText('Reprendre'));
    expect(bridge.handlers['agent.resume']).toHaveBeenCalledWith('run-1');
    expect(document.body.textContent).toContain('Reprise terminée');
    expect(document.body.textContent).toContain('· max_steps');
    expect(document.body.textContent).toContain('· connexion Connexion A');
    expect(document.body.textContent).toContain('0 étape(s)');
    expect(document.body.textContent).toContain('modele-a');
    bridge.handlers['agent.resume'] = vi.fn(async () => ({ ok: true, data: { message: 'sans réponse' } }));
    await click(buttonByText('Reprendre'));
    expect(document.body.textContent).toContain('Reprise demandée.');
    await click(buttonByText('Arrêter'));
    expect(bridge.handlers['agent.cancel']).toHaveBeenCalledWith('run-1');
    expect(document.body.textContent).toContain('Arrêt demandé.');

    // Reprise depuis l’historique
    await click(buttonByText('Reprendre', liWith('Analyser le dossier')));
    await flush(10);
    expect(bridge.handlers['agent.resume']).toHaveBeenCalledWith('run-a');
    expect(document.body.textContent).toContain('Reprise demandée.');

    // Événements en direct
    emitEvent({ type: 'status', status: 'running', at: '2026-12-18T10:10:00.000Z', runId: 'run-2' });
    emitEvent({ type: 'status' });
    emitEvent({ type: 'assistant', step: 2, text: 'Je réfléchis' });
    emitEvent({ type: 'assistant' });
    emitEvent({ type: 'tool_start', tool: 'fs_list', argumentsPreview: '{"path":"."}' });
    emitEvent({ type: 'tool_start' });
    emitEvent({ type: 'tool_result', ok: true, tool: 'fs_list', summary: '3 fichiers' });
    emitEvent({ type: 'tool_result', ok: false, tool: 'fs_read', summary: 'refusé' });
    emitEvent({ type: 'context', folds: 2 });
    emitEvent({ type: 'context' });
    emitEvent({ type: 'context_edit', action: 'trim', detail: 'x'.repeat(100) });
    emitEvent({ type: 'context_edit', action: 'none' });
    emitEvent({ type: 'suggestions' });
    emitEvent({ type: 'anti_loop', tool: 'fs_list' });
    emitEvent({ type: 'anti_loop' });
    emitEvent({ type: 'autonomy', status: 'running', cycle: 1, maxCycles: 3 });
    emitEvent({ type: 'autonomy', status: 'done' });
    emitEvent({ type: 'final', status: 'done', stopReason: 'max_steps' });
    emitEvent({ type: 'final', status: 'stopped' });
    emitEvent({ type: 'custom', text: 'y'.repeat(200) });
    emitEvent({ type: 'custom' });
    await flush(20);
    expect(document.body.textContent).toContain('Statut : running');
    expect(document.body.textContent).toContain('Statut : mis à jour');
    expect(document.body.textContent).toContain('Étape 2 : Je réfléchis');
    expect(document.body.textContent).toContain('Étape ? : réponse en cours');
    expect(document.body.textContent).toContain('Outil fs_list : {"path":"."}');
    expect(document.body.textContent).toContain('Outil  : appel en cours');
    expect(document.body.textContent).toContain('OK fs_list : 3 fichiers');
    expect(document.body.textContent).toContain('Échec fs_read : refusé');
    expect(document.body.textContent).toContain('Contexte replié (2 fois)');
    expect(document.body.textContent).toContain('Contexte replié (1 fois)');
    expect(document.body.textContent).toContain('Contexte modifié : trim');
    expect(document.body.textContent).toContain('Suggestions prêtes.');
    expect(document.body.textContent).toContain('Anti-boucle : fs_list répété, avertissement envoyé');
    expect(document.body.textContent).toContain('Anti-boucle : outil répété, avertissement envoyé');
    expect(document.body.textContent).toContain('Autonomie : running (cycle 1/3)');
    expect(document.body.textContent).toContain('Autonomie : done');
    expect(document.body.textContent).toContain('Fin : done (max_steps)');
    expect(document.body.textContent).toContain('Fin : stopped');
    expect(document.body.textContent).toContain('custom : yyyy');

    // Mode autonome
    await set(document.getElementById('auto-goal') as HTMLTextAreaElement, '  Nouvel objectif  ');
    await set(document.getElementById('auto-cycles') as HTMLInputElement, '0');
    await click(buttonByText('Lancer en autonome'));
    await flush(10);
    expect(bridge.handlers['autonomy.run']).toHaveBeenCalledWith({ goal: 'Nouvel objectif', maxCycles: 5, modelId: 'm1' });
    await set(document.getElementById('auto-cycles') as HTMLInputElement, '7');
    await click(buttonByText('Lancer en autonome'));
    await flush(10);
    expect(bridge.handlers['autonomy.run']).toHaveBeenLastCalledWith({ goal: 'Nouvel objectif', maxCycles: 7, modelId: 'm1' });

    autoStatus = {
      ...autoStatus,
      current: { ...autoStatus.current, status: 'running' },
    };
    emitEvent({ type: 'autonomy', status: 'running' });
    await flush(20);
    await click(buttonByText('Pause', autoSection()));
    expect(bridge.handlers['autonomy.pause']).toHaveBeenCalled();
    expect(document.body.textContent).toContain('Mission autonome mise en pause.');
    bridge.handlers['autonomy.cancel'] = vi.fn(async () => ({ ok: true, data: { ok: true } }));
    await click(buttonByText('Annuler', autoSection()));
    expect(bridge.handlers['autonomy.cancel']).toHaveBeenCalled();
    expect(document.body.textContent).toContain('Mission autonome annulée.');
    bridge.handlers['autonomy.resume'] = vi.fn(async () => ({ ok: true, data: sampleAgentResult({ reply: 'Autonomie reprise' }) }));
    autoStatus = { ...autoStatus, current: { ...autoStatus.current, status: 'paused' } };
    emitEvent({ type: 'autonomy', status: 'paused' });
    await flush(20);
    await click(buttonByText('Reprendre', autoSection()));
    await flush(10);
    expect(bridge.handlers['autonomy.resume']).toHaveBeenCalled();
    expect(document.body.textContent).toContain('Autonomie reprise');

    // Budget sans plafond
    bridge.handlers['budget.summary'] = vi.fn(async () => ({
      ok: true, data: { ...sampleBudget(), weeklyLimitUsd: 0, monthlyLimitUsd: 0, percentWeek: 0, percentMonth: 0 },
    }));
    emitEvent({ type: 'final', status: 'done' });
    await flush(20);
    expect(document.body.textContent).toContain('aucun plafond hebdomadaire');
    expect(document.body.textContent).toContain('aucun plafond mensuel');
  });

  it('affiche la commande automatique utilisée dans l’activité, le résultat et l’historique', async () => {
    const auto = [{ name: 'design-dna', description: 'Cadrage graphique' }];
    bridge.handlers['agent.listRuns'] = vi.fn(async () => ({
      ok: true,
      data: [{ ...runsSample()[0], autoCommands: auto }],
    }));
    bridge.handlers['autonomy.status'] = vi.fn(async () => ({
      ok: true,
      data: { enabled: false, allowDangerous: false, maxPerDay: 2, cyclesToday: 0, current: null, history: [] },
    }));
    bridge.handlers['budget.summary'] = vi.fn(async () => ({ ok: true, data: sampleBudget() }));
    bridge.handlers['agent.run'] = vi.fn(async () => ({
      ok: true,
      data: sampleAgentResult({ runId: 'run-auto', autoCommands: auto }),
    }));
    mount(createElement(AgentTask, { models: sampleModels(), settings: sampleSettings() }));
    await flush(20);
    expect(document.body.textContent).toContain('Commande automatique :');
    expect(document.body.textContent).toContain('/design-dna');

    emitEvent({ type: 'status', status: 'running', autoCommands: auto });
    await flush(5);
    expect(document.body.textContent).toContain('Statut : running · commande automatique : /design-dna');

    await set(document.getElementById('agent-prompt') as HTMLTextAreaElement, 'Analyse cette affiche');
    await click(buttonByText(/Lancer l’agent/));
    await flush(15);
    expect(document.body.textContent).toContain('Résultat de l’agent');
    expect(document.body.textContent).toContain('Commande automatique :');
    expect(document.body.textContent).toContain('/design-dna');
  });

  it('gère l’autonomie désactivée, les contrôles désactivés et les erreurs', async () => {
    bridge.handlers['agent.listRuns'] = fail('Historique HS');
    bridge.handlers['budget.summary'] = fail('Budget HS');
    bridge.handlers['autonomy.status'] = vi.fn(async () => ({
      ok: true,
      data: { enabled: false, allowDangerous: false, maxPerDay: 2, cyclesToday: 0, current: null, history: [] },
    }));
    bridge.handlers['connections.list'] = fail('Connexions HS');
    mount(createElement(AgentTask, { models: [], settings: sampleSettings({ allowedRoot: '' }) }));
    await flush(20);
    expect(document.body.textContent).toContain('Aucun dossier autorisé.');
    expect(document.body.textContent).toContain('Le mode autonome est désactivé.');
    expect(document.body.textContent).toContain('Aucune exécution enregistrée.');
    expect(document.body.textContent).not.toContain('Budget en argent');
    expect((buttonByText('Pause') as HTMLButtonElement).disabled).toBe(true);
    expect((buttonByText('Reprendre') as HTMLButtonElement).disabled).toBe(true);
    expect((buttonByText('Arrêter') as HTMLButtonElement).disabled).toBe(true);
    expect((buttonByText('Lancer en autonome') as HTMLButtonElement).disabled).toBe(true);

    // Erreurs des actions agent
    await set(document.getElementById('agent-prompt') as HTMLTextAreaElement, 'Tester les erreurs');
    bridge.handlers['agent.run'] = fail('Exécution refusée');
    await click(buttonByText(/Lancer l’agent/));
    await flush(10);
    expect(document.body.textContent).toContain('Exécution refusée');

    bridge.handlers['agent.listRuns'] = vi.fn(async () => ({ ok: true, data: runsSample() }));
    bridge.handlers['autonomy.status'] = vi.fn(async () => ({
      ok: true, data: { enabled: true, allowDangerous: false, maxPerDay: 2, cyclesToday: 0, current: null, history: [] },
    }));
    bridge.handlers['budget.summary'] = vi.fn(async () => ({ ok: true, data: sampleBudget() }));
    await click(buttonByText('Actualiser'));
    await flush(15);
    await click(buttonByText('Reprendre', liWith('Analyser le dossier')));
    await flush(10);
    expect(bridge.handlers['agent.resume']).toHaveBeenCalledWith('run-a');
    bridge.handlers['agent.pause'] = fail('Pause impossible');
    bridge.handlers['agent.resume'] = fail('Reprise impossible');
    bridge.handlers['agent.cancel'] = fail('Arrêt impossible');
    await click(buttonByText('Pause'));
    expect(document.body.textContent).toContain('Pause impossible');
    await click(buttonByText('Reprendre'));
    expect(document.body.textContent).toContain('Reprise impossible');
    await click(buttonByText('Arrêter'));
    expect(document.body.textContent).toContain('Arrêt impossible');

    bridge.handlers['autonomy.run'] = fail('Autonomie refusée');
    await set(document.getElementById('auto-goal') as HTMLTextAreaElement, 'Objectif en erreur');
    await click(buttonByText('Lancer en autonome'));
    await flush(10);
    expect(document.body.textContent).toContain('Autonomie refusée');
    bridge.handlers['autonomy.pause'] = fail('Pause autonome impossible');
    bridge.handlers['autonomy.resume'] = fail('Reprise autonome impossible');
    bridge.handlers['autonomy.cancel'] = fail('Annulation autonome impossible');
    bridge.handlers['autonomy.status'] = vi.fn(async () => ({
      ok: true,
      data: {
        enabled: true, allowDangerous: true, maxPerDay: 2, cyclesToday: 1,
        current: { goal: 'Mission en cours', cycle: 1, maxCycles: 2, status: 'running', lastReply: '' },
        history: [],
      },
    }));
    emitEvent({ type: 'autonomy', status: 'running' });
    await flush(20);
    await click(buttonByText('Pause', autoSection()));
    expect(document.body.textContent).toContain('Pause autonome impossible');
    await click(buttonByText('Annuler', autoSection()));
    expect(document.body.textContent).toContain('Annulation autonome impossible');
    bridge.handlers['autonomy.status'] = vi.fn(async () => ({
      ok: true,
      data: {
        enabled: true, allowDangerous: true, maxPerDay: 2, cyclesToday: 1,
        current: { goal: 'Mission interrompue', cycle: 1, maxCycles: 2, status: 'interrupted', lastReply: '' },
        history: [],
      },
    }));
    emitEvent({ type: 'autonomy', status: 'interrupted' });
    await flush(20);
    await click(buttonByText('Reprendre', autoSection()));
    expect(document.body.textContent).toContain('Reprise autonome impossible');
  });
});
