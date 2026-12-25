// @vitest-environment jsdom
/* eslint-disable @typescript-eslint/no-explicit-any */
import { act, createElement, type ReactElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import ToastProvider from '../src/components/Toast';
import {
  installUiBridge,
  sampleProposal,
  sampleTraceDetail,
  sampleVaultEntry,
  type UiBridge,
} from './helpers/ui-bridge';
import ProposalsPanel from '../src/components/agent/ProposalsPanel';
import TracesPanel from '../src/components/agent/TracesPanel';
import VaultPanel from '../src/components/agent/VaultPanel';
import DocsPanel from '../src/components/agent/DocsPanel';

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

function field(id: string): HTMLInputElement {
  const found = document.getElementById(id) as HTMLInputElement | null;
  if (!found) throw new Error(`Champ introuvable : ${id}`);
  return found;
}

function liWith(text: string): HTMLLIElement {
  const found = Array.from(document.querySelectorAll('li')).find((li) => (li.textContent || '').includes(text));
  if (!found) throw new Error(`Ligne introuvable : ${text}`);
  return found as HTMLLIElement;
}

async function unmount() {
  if (root) act(() => root?.unmount());
  if (container) container.remove();
  root = null;
  container = null;
  document.body.innerHTML = '';
}

function evolutionSample() {
  return {
    enabled: true, cyclesToday: 1, maxPerDay: 3,
    proposals: [
      {
        id: 'e-setting', kind: 'set_setting', title: 'Augmenter étapes', reason: 'Trop de limites', risk: 'low',
        action: { type: 'set_setting', key: 'agentMaxSteps', value: 10 }, status: 'proposed', createdAt: '2026-12-18T10:00:00.000Z',
      },
      {
        id: 'e-skill', kind: 'propose_skill', title: 'Compétence', reason: 'Séquence', risk: 'low',
        action: { type: 'propose_skill', operation: 'create', skill: { name: 'seq-outils' } }, status: 'proposed', createdAt: '2026-12-18T10:00:00.000Z',
      },
      {
        id: 'e-cmd', kind: 'propose_command', title: 'Commande', reason: 'Routine', risk: 'low',
        action: { type: 'propose_command', command: { name: 'routine' } }, status: 'proposed', createdAt: '2026-12-18T10:00:00.000Z',
      },
      {
        id: 'e-note', kind: 'write_note', title: 'Note auto', reason: 'Deniers', risk: 'low',
        action: { type: 'write_note', title: 'Bilan' }, status: 'applied', createdAt: '2026-12-18T10:00:00.000Z',
      },
    ],
    applied: [
      {
        id: 'a1', kind: 'set_setting', title: 'Réglage appliqué', reason: 'r', risk: 'low', action: { type: 'set_setting' }, status: 'applied',
        createdAt: '2026-12-18T10:00:00.000Z', appliedAt: '2026-12-18T11:00:00.000Z',
        before: { rollback: { type: 'set_setting', key: 'agentMaxSteps', value: 8 } },
        measurement: {
          status: 'degraded',
          evaluatedAt: '2026-12-18T12:00:00.000Z',
          before: { okRate: 0.9, avgCostUsd: 0.01, count: 5 },
          after: { okRate: 0.6, avgCostUsd: 0.02, count: 4 },
          byModel: {
            alpha: { before: { count: 4, okRate: 1, avgCostUsd: 0.01 }, after: { count: 4, okRate: 1, avgCostUsd: 0.01 }, status: 'ok' },
            beta: { before: { count: 4, okRate: 1, avgCostUsd: 0.01 }, after: { count: 4, okRate: 0.5, avgCostUsd: 0.02 }, status: 'degraded' },
            gamma: { before: { count: 4, okRate: 1, avgCostUsd: 0.01 }, after: null, status: 'none' },
          },
          byTask: {
            agent: { before: { count: 4, okRate: 1, avgCostUsd: 0.01 }, after: { count: 4, okRate: 0.75, avgCostUsd: 0.01 }, status: 'ok' },
            '/resume': { before: { count: 4, okRate: 1, avgCostUsd: 0.01 }, after: { count: 4, okRate: 0.5, avgCostUsd: 0.02 }, status: 'degraded' },
          },
        },
        measurementHistory: [
          {
            status: 'degraded', evaluatedAt: '2026-12-18T12:00:00.000Z',
            before: { okRate: 0.9, avgCostUsd: 0.01, count: 5 }, after: { okRate: 0.6, avgCostUsd: 0.02, count: 4 },
          },
          {
            status: 'ok', evaluatedAt: '2026-12-19T08:00:00.000Z',
            before: { okRate: 0.9, avgCostUsd: 0.01, count: 5 }, after: { okRate: 0.875, avgCostUsd: 0.015, count: 8 },
          },
        ],
      },
      {
        id: 'a2', kind: 'propose_skill', title: 'Sans mesure', reason: 'r', risk: 'low', action: { type: 'propose_skill' }, status: 'applied',
        createdAt: '2026-12-18T10:00:00.000Z', appliedAt: '2026-12-18T11:00:00.000Z', measurement: null,
      },
      {
        id: 'a3', kind: 'set_setting', title: 'Déjà retirée', reason: 'r', risk: 'low', action: { type: 'set_setting' }, status: 'applied',
        createdAt: '2026-12-18T10:00:00.000Z', appliedAt: '2026-12-18T11:00:00.000Z', rolledBackAt: '2026-12-18T12:00:00.000Z',
        before: { rollback: { type: 'set_setting' } }, measurement: { before: null, after: null },
      },
    ],
  };
}

describe('ProposalsPanel', () => {
  it('affiche, approuve, refuse, analyse automatiquement et retire', async () => {
    const proposals = [
      sampleProposal({ id: 'p-note', title: 'Note', description: 'Écrire une note', action: { type: 'note', title: 'Résumé' }, status: 'pending' }),
      sampleProposal({ id: 'p-file', title: 'Fichier', action: { type: 'file_write', path: 'a.md', content: 'abc' }, status: 'approved', result: 'Écrit', createdAt: '' }),
      sampleProposal({ id: 'p-shell', title: 'Shell', action: { type: 'shell', command: 'echo ok' }, status: 'failed', error: 'Refusé', description: '' }),
      sampleProposal({ id: 'p-custom', title: 'Autre', action: { type: 'custom' }, status: 'inconnu' }),
    ];
    let list = proposals;
    bridge.handlers['proposals.list'] = vi.fn(async () => ({ ok: true, data: list }));
    bridge.handlers['evolution.status'] = vi.fn(async () => ({ ok: true, data: evolutionSample() }));
    bridge.handlers['proposals.approve'] = vi.fn(async () => ({ ok: true, data: sampleProposal({ status: 'approved' }) }));
    bridge.handlers['proposals.reject'] = vi.fn(async () => ({ ok: true, data: sampleProposal({ status: 'rejected' }) }));
    bridge.handlers['evolution.scan'] = vi.fn(async () => ({ ok: true, data: { enabled: true, created: [{ id: 'x', status: 'applied' }], applied: [{ id: 'x' }], alerts: [{ id: 'a1' }], errors: [] } }));
    bridge.handlers['evolution.apply'] = vi.fn(async () => ({ ok: true, data: { outcome: {} } }));
    bridge.handlers['evolution.reject'] = vi.fn(async () => ({ ok: true, data: { proposal: {} } }));
    bridge.handlers['evolution.rollback'] = vi.fn(async () => ({ ok: true, data: { outcome: {} } }));
    mount(createElement(ProposalsPanel));
    await flush(15);
    expect(document.body.textContent).toContain('Note Obsidian : Résumé');
    expect(document.body.textContent).toContain('Écrire le fichier a.md (3 caractères)');
    expect(document.body.textContent).toContain('Commande shell : echo ok');
    expect(document.body.textContent).toContain('Écrit');
    expect(document.body.textContent).toContain('Refusé');
    expect(document.body.textContent).toContain('Réglage agentMaxSteps → 10');
    expect(document.body.textContent).toContain('Compétence : seq-outils (create)');
    expect(document.body.textContent).toContain('Commande : /routine (create)');
    expect(document.body.textContent).toContain('Note : Bilan');
    expect(document.body.textContent).toContain('Cycles aujourd’hui : 1/3.');
    expect(document.body.textContent).toContain('Avant : 90 % de réussite, 0.0100 $ (5 exéc.) → après : 60 %, 0.0200 $ (4 exéc.)');
    expect(document.body.textContent).toContain('Alerte : mesure dégradée après 4 exécution(s). Aucun retrait automatique ; vérifiez le retrait manuel.');
    expect(document.body.textContent).toContain('Comparaison par modèle');
    expect(document.body.textContent).toContain('alpha ok avant : 100 %, 0.0100 $ (4 exéc.) → après : 100 %, 0.0100 $ (4 exéc.)');
    expect(document.body.textContent).toContain('beta dégradé avant : 100 %, 0.0100 $ (4 exéc.) → après : 50 %, 0.0200 $ (4 exéc.)');
    expect(document.body.textContent).toContain('gamma non mesuré avant : 100 %, 0.0100 $ (4 exéc.) → après : non mesuré');
    expect(document.body.textContent).toContain('Comparaison par type de tâche');
    expect(document.body.textContent).toContain('/resume dégradé avant : 100 %, 0.0100 $ (4 exéc.) → après : 50 %, 0.0200 $ (4 exéc.)');
    expect(document.body.textContent).toContain('Historique des mesures (2)');
    expect(document.body.textContent).toContain('ok Avant : 90 % de réussite, 0.0100 $ (5 exéc.) → après : 88 %, 0.0150 $ (8 exéc.)');
    expect(document.body.textContent).toContain('Mesure en attente : 4 exécutions après application.');
    expect(document.body.textContent).toContain('retirée le');

    await clickButton(/Analyser maintenant/);
    await flush(10);
    expect(bridge.handlers['evolution.scan']).toHaveBeenCalled();
    expect(document.body.textContent).toContain('1 évolution(s) appliquée(s) automatiquement, 1 alerte(s) de mesure dégradée.');

    await click(buttonByText(/Approuver/, liWith('Note Obsidian : Résumé')));
    let dialog = document.querySelector('[role="dialog"]');
    if (!dialog) throw new Error('Dialogue absent');
    await click(buttonByText('Annuler', dialog));
    expect(document.querySelector('[role="dialog"]')).toBeNull();
    await click(buttonByText(/Approuver/, liWith('Note Obsidian : Résumé')));
    dialog = document.querySelector('[role="dialog"]');
    if (!dialog) throw new Error('Dialogue absent');
    await click(buttonByText('Approuver et exécuter', dialog));
    await flush(10);
    expect(bridge.handlers['proposals.approve']).toHaveBeenCalledWith('p-note');
    expect(document.body.textContent).toContain('Proposition exécutée.');

    await click(buttonByText(/Refuser/, liWith('Note Obsidian : Résumé')));
    await flush(10);
    expect(bridge.handlers['proposals.reject']).toHaveBeenCalledWith('p-note', undefined);
    expect(document.body.textContent).toContain('Proposition refusée.');

    await click(buttonByText(/Retirer/, liWith('Réglage appliqué')));
    dialog = document.querySelector('[role="dialog"]');
    if (!dialog) throw new Error('Dialogue absent');
    await click(buttonByText('Retirer l’évolution', dialog));
    await flush(10);
    expect(bridge.handlers['evolution.rollback']).toHaveBeenCalledWith('a1');
    expect(document.body.textContent).toContain('Évolution retirée.');
    list = [];
  });

  it('gère l’évolution désactivée, les messages de scan et les erreurs', async () => {
    bridge.handlers['evolution.status'] = vi.fn(async () => ({
      ok: true,
      data: { enabled: false, proposals: [], applied: [], cyclesToday: 0, maxPerDay: 3, stats: null },
    }));
    mount(createElement(ProposalsPanel));
    await flush(15);
    expect(document.body.textContent).toContain('L’auto-évolution est désactivée. Activez-la dans Paramètres > Agent.');
    expect(document.body.textContent).toContain('Aucune évolution appliquée.');
    expect((buttonByText(/Analyser maintenant/) as HTMLButtonElement).disabled).toBe(true);

    bridge.handlers['evolution.status'] = vi.fn(async () => ({
      ok: true,
      data: { enabled: true, proposals: [], applied: [], cyclesToday: 3, maxPerDay: 3, stats: null },
    }));
    bridge.handlers['evolution.scan'] = vi.fn(async () => ({ ok: true, data: { enabled: false, created: [] } }));
    await clickButton('Actualiser');
    await flush(15);
    await clickButton(/Analyser maintenant/);
    await flush(10);
    expect(document.body.textContent).toContain('L’auto-évolution est désactivée dans les réglages.');
    bridge.handlers['evolution.scan'] = vi.fn(async () => ({ ok: true, data: { enabled: true, skipped: 'max_cycles', created: [] } }));
    await clickButton(/Analyser maintenant/);
    await flush(10);
    expect(document.body.textContent).toContain('Limite de cycles d’auto-évolution atteinte aujourd’hui.');
    bridge.handlers['evolution.scan'] = fail('Scan impossible');
    await clickButton(/Analyser maintenant/);
    await flush(10);
    expect(document.body.textContent).toContain('Scan impossible');

    bridge.handlers['proposals.list'] = fail('Liste des propositions HS');
    await clickButton('Actualiser');
    await flush(10);
    expect(document.body.textContent).toContain('Liste des propositions HS');
  });

  it('couvre les erreurs d’approbation, de refus et de retrait', async () => {
    const proposal = sampleProposal({ id: 'p1', status: 'pending' });
    const evolution = {
      enabled: true, cyclesToday: 0, maxPerDay: 3,
      proposals: [{
        id: 'e1', kind: 'set_setting', title: 'Réglage', reason: 'r', risk: 'low',
        action: { type: 'set_setting', key: 'agentMaxSteps', value: 9 }, status: 'proposed', createdAt: '2026-12-18T10:00:00.000Z',
      }],
      applied: [{
        id: 'a1', kind: 'set_setting', title: 'Appliquée', reason: 'r', risk: 'low', action: { type: 'set_setting' }, status: 'applied',
        createdAt: '2026-12-18T10:00:00.000Z', before: { rollback: { type: 'set_setting' } }, measurement: null,
      }],
    };
    bridge.handlers['proposals.list'] = vi.fn(async () => ({ ok: true, data: [proposal] }));
    bridge.handlers['evolution.status'] = vi.fn(async () => ({ ok: true, data: evolution }));
    bridge.handlers['proposals.approve'] = fail('Approbation refusée');
    bridge.handlers['proposals.reject'] = fail('Refus impossible');
    bridge.handlers['evolution.rollback'] = fail('Retrait refusé');
    mount(createElement(ProposalsPanel));
    await flush(15);
    await clickButton(/Approuver/);
    let dialog = document.querySelector('[role="dialog"]');
    if (!dialog) throw new Error('Dialogue absent');
    await click(buttonByText('Approuver et exécuter', dialog));
    await flush(10);
    expect(document.body.textContent).toContain('Approbation refusée');
    await clickButton(/Refuser/);
    await flush(10);
    expect(document.body.textContent).toContain('Refus impossible');
    await clickButton(/Retirer/);
    dialog = document.querySelector('[role="dialog"]');
    if (!dialog) throw new Error('Dialogue absent');
    await click(buttonByText('Retirer l’évolution', dialog));
    await flush(10);
    expect(document.body.textContent).toContain('Retrait refusé');
  });
});

describe('TracesPanel', () => {
  it('liste, ouvre, rejoue, vérifie et affiche audit, métriques et notifications', async () => {
    bridge.handlers['traces.list'] = vi.fn(async () => ({
      ok: true,
      data: [
        { id: 'run-1', task: 'Analyser le dossier', kind: 'agent', model: 'Agent A', status: 'done', interrupted: false, startedAt: '2026-12-18T10:00:00.000Z', finishedAt: '2026-12-18T10:00:05.000Z', toolCalls: 2, result: 'Résultat complet', size: 100 },
        { id: 'run-2', task: '', kind: 'chat', model: '', status: 'error', interrupted: true, startedAt: '2026-12-18T10:00:00.000Z', finishedAt: '', toolCalls: 0, result: '', size: 50 },
      ],
    }));
    bridge.handlers['traces.audit'] = vi.fn(async () => ({
      ok: true,
      data: [
        { ts: '2026-12-18T10:00:00.000Z', type: 'tool_call', tool: 'fs_list', reason: 'lecture', prompt: 'Lister le dossier', arguments: { path: '.' } },
        { ts: '2026-12-18T10:00:00.000Z', type: 'run_started' },
      ],
    }));
    bridge.handlers['traces.metrics'] = vi.fn(async () => ({
      ok: true,
      data: {
        records: [
          { id: 'r1', kind: 'agent', ok: true, status: 'done', model: 'Agent A', duration_ms: 1200, tokens: 300, calls: 2, tool_calls: 1, context_folds: 0, created_at: '2026-12-18T10:00:00.000Z' },
          { id: 'r2', kind: 'chat', ok: false, status: 'error', model: '', duration_ms: 500, tokens: 20, calls: 1, tool_calls: 0, context_folds: 2, created_at: '2026-12-18T10:00:00.000Z' },
        ],
        summary: { total: 2, failed: 1, failureRate: 0.5, tokens: 320, calls: 3, tool_calls: 1, avg_duration_ms: 850, models: ['Agent A'] },
        anomalies: [{ code: 'fail', level: 'warn', message: 'Taux d’échec élevé' }],
      },
    }));
    bridge.handlers['notifications.list'] = vi.fn(async () => ({
      ok: true,
      data: [{ id: 'n1', title: 'Tâche finie', body: 'Une tâche est terminée', level: 'info', source: 'agent', createdAt: '2026-12-18T10:00:00.000Z', desktop: false }],
    }));
    bridge.handlers['traces.get'] = vi.fn(async (runId: string) => ({
      ok: true,
      data: {
        ...sampleTraceDetail(runId),
        events: [
          { seq: 1, ts: '2026-12-18T10:00:00.000Z', type: 'run_started', task: 'Analyser' },
          { seq: 2, ts: '2026-12-18T10:00:01.000Z', type: 'assistant_message', content: 'Je vais lister' },
          { seq: 3, ts: '2026-12-18T10:00:01.000Z', type: 'final', message: 'Terminé' },
          { seq: 4, ts: '2026-12-18T10:00:01.000Z', type: 'error', content: 'Boom' },
          { seq: 5, ts: '2026-12-18T10:00:01.000Z', type: 'tool_call', tool: 'fs_list', arguments: { path: '.' } },
          { seq: 6, ts: '2026-12-18T10:00:01.000Z', type: 'tool_result', tool: 'fs_list', ok: true, summary: 'OK' },
          { seq: 7, ts: '2026-12-18T10:00:01.000Z', type: 'tool_result', tool: 'fs_write_text', ok: false, summary: 'refusé' },
        ],
      },
    }));
    bridge.handlers['traces.replay'] = vi.fn(async (runId: string, execute?: boolean) => ({
      ok: true,
      data: execute
        ? {
            runId, task: 'Analyser', status: 'done', events: [], skipped: [{ tool: 'fs_write_text', reason: 'écriture non rejouée' }],
            replayed: [
              { tool: 'fs_list', ok: true, observation: { files: ['a.txt'] } },
              { tool: 'fs_read_text', ok: false, error: 'Fichier absent' },
            ],
          }
        : { runId, task: 'Analyser', status: 'done', events: [{ type: 'run_started' }, { type: 'tool_call' }], replayed: [], skipped: [] },
    }));
    bridge.handlers['traces.verify'] = vi.fn(async () => ({
      ok: true,
      data: { audit: { ok: true, entries: 3, problem: '' }, chain: { ok: true, entries: 2, problem: '' } },
    }));
    mount(createElement(TracesPanel));
    await flush(15);
    expect(document.body.textContent).toContain('Analyser le dossier');
    expect(document.body.textContent).toContain('(sans texte)');
    expect(document.body.textContent).toContain('Résultat complet');
    expect(document.body.textContent).toContain('Métriques par tâche');
    expect(document.body.textContent).toContain('50 %');
    expect(document.body.textContent).toContain('Taux d’échec élevé');
    expect(document.body.textContent).toContain('repli 2');
    expect(document.body.textContent).toContain('fs_list');
    expect(document.body.textContent).toContain('Lister le dossier');
    expect(document.body.textContent).toContain('Tâche finie');
    expect(document.body.textContent).toContain('Une tâche est terminée');

    await clickButton(/Vérifier audit et chaîne/);
    await flush(10);
    expect(document.body.textContent).toContain('Audit : intègre (3 entrées) · Chaîne des traces : intègre (2 scellés)');
    expect(document.body.textContent).toContain('Audit et chaîne des traces intègres.');
    bridge.handlers['traces.verify'] = vi.fn(async () => ({
      ok: true,
      data: { audit: { ok: true, entries: 3, problem: 'audit mineur' }, chain: { ok: false, entries: 2, problem: 'trace altérée' } },
    }));
    await clickButton(/Vérifier audit et chaîne/);
    await flush(10);
    expect(document.body.textContent).toContain('Anomalie détectée dans les journaux.');
    expect(document.body.textContent).toContain('audit mineur');
    expect(document.body.textContent).toContain('trace altérée');

    await click(buttonByText('Voir', liWith('Analyser le dossier')));
    await flush(10);
    expect(bridge.handlers['traces.get']).toHaveBeenCalledWith('run-1');
    expect(document.body.textContent).toContain('Trace run-1');
    expect(document.body.textContent).toContain('assistant_message');
    expect(document.body.textContent).toContain('Je vais lister');
    expect(document.body.textContent).toContain('fs_list {"path":"."}');
    expect(document.body.textContent).toContain('fs_write_text échec refusé');
    expect(document.body.textContent).toContain('Boom');
    expect(document.body.textContent).toContain('Résultat complet');

    await click(buttonByText('Timeline', liWith('Analyser le dossier')));
    await flush(10);
    expect(bridge.handlers['traces.replay']).toHaveBeenCalledWith('run-1', false);
    expect(document.body.textContent).toContain('Rejeu de run-1');
    expect(document.body.textContent).toContain('2 événement(s)');
    expect(document.body.textContent).toContain('Timeline reconstruite : 2 événement(s).');

    await click(buttonByText('Rejouer lectures', liWith('Analyser le dossier')));
    await flush(10);
    expect(bridge.handlers['traces.replay']).toHaveBeenCalledWith('run-1', true);
    expect(document.body.textContent).toContain('OK fs_list');
    expect(document.body.textContent).toContain('ÉCHEC fs_read_text : Fichier absent');
    expect(document.body.textContent).toContain('Ignoré fs_write_text : écriture non rejouée');
    expect(document.body.textContent).toContain('Rejeu : 2 lecture(s) rejouée(s), 1 action(s) ignorée(s).');

    bridge.handlers['traces.get'] = fail('Trace indisponible');
    bridge.handlers['traces.replay'] = fail('Rejeu impossible');
    bridge.handlers['traces.verify'] = fail('Vérification impossible');
    await click(buttonByText('Voir', liWith('Analyser le dossier')));
    await flush(10);
    expect(document.body.textContent).toContain('Trace indisponible');
    await click(buttonByText('Timeline', liWith('Analyser le dossier')));
    await flush(10);
    expect(document.body.textContent).toContain('Rejeu impossible');
    await clickButton(/Vérifier audit et chaîne/);
    await flush(10);
    expect(document.body.textContent).toContain('Vérification impossible');
    bridge.handlers['traces.list'] = fail('Traces indisponibles');
    await clickButton('Actualiser');
    await flush(10);
    expect(document.body.textContent).toContain('Traces indisponibles');
  });

  it('affiche les états vides sans trace, audit, métrique ni notification', async () => {
    bridge.handlers['traces.metrics'] = vi.fn(async () => ({
      ok: true,
      data: { records: [], summary: { total: 0, failed: 0, failureRate: 0, tokens: 0, calls: 0, tool_calls: 0, avg_duration_ms: 0, models: [] }, anomalies: [] },
    }));
    mount(createElement(TracesPanel));
    await flush(15);
    expect(document.body.textContent).toContain('Aucune trace enregistrée.');
    expect(document.body.textContent).toContain('Aucun événement d’audit.');
    expect(document.body.textContent).toContain('Aucune notification.');
    expect(document.body.textContent).toContain('Aucune métrique enregistrée.');
  });
});

describe('DocsPanel', () => {
  it('affiche la bibliothèque libre et installe fiches et index', async () => {
    mount(createElement(DocsPanel));
    await flush(20);
    expect(container?.textContent).toContain('Bibliothèque libre');
    expect(container?.textContent).toContain('1 fiche(s) compacte(s)');
    await clickButton('Installer fiches et index');
    await flush(15);
    expect(bridge.handlers['library.install']).toHaveBeenCalled();
    expect(document.body.textContent).toContain('Bibliothèque installée');
  });
});

describe('VaultPanel', () => {
  it('déverrouille, ajoute, révèle, copie, TOTP, sauvegarde, journalise et supprime', async () => {
    let statusData = { exists: true, unlocked: true, lockedUntil: '', entries: 2, file: 'C:/data/coffre.json' };
    const entries = [
      sampleVaultEntry({ id: 'v1', service: 'Banque', username: 'moi', url: 'https://banque.test', hasPassword: true, totpEnabled: true, notes: 'Note banque' }),
      sampleVaultEntry({ id: 'v2', service: 'Sans mdp', username: '', url: '', hasPassword: false, password: '', totpEnabled: false, notes: '' }),
    ];
    bridge.handlers['vault.status'] = vi.fn(async () => ({ ok: true, data: statusData }));
    bridge.handlers['vault.list'] = vi.fn(async () => ({ ok: true, data: entries }));
    bridge.handlers['vault.add'] = vi.fn(async (input: any) => ({ ok: true, data: sampleVaultEntry({ id: 'v3', ...input }) }));
    bridge.handlers['vault.reveal'] = vi.fn(async (id: string) => ({ ok: true, data: sampleVaultEntry({ id, password: 'secret-revele' }) }));
    bridge.handlers['vault.totp'] = vi.fn(async () => ({ ok: true, data: { code: '654321', expiresIn: 14, period: 30 } }));
    bridge.handlers['vault.remove'] = vi.fn(async () => ({ ok: true, data: { ok: true } }));
    bridge.handlers['vault.backup'] = vi.fn(async () => ({ ok: true, data: { ok: true, file: 'C:/data/coffre-sauvegarde.json' } }));
    bridge.handlers['vault.audit'] = vi.fn(async () => ({
      ok: true,
      data: [{ ts: '2026-12-18T10:00:00.000Z', action: 'unlock', details: { ok: true } }],
    }));
    bridge.handlers['vault.generate'] = vi.fn(async () => ({ ok: true, data: { password: 'Genere-123456!' } }));
    bridge.handlers['vault.lock'] = vi.fn(async () => {
      statusData = { ...statusData, unlocked: false };
      return { ok: true, data: statusData };
    });
    const writeText = vi.fn(async () => {});
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
    mount(createElement(VaultPanel));
    await flush(15);
    expect(document.body.textContent).toContain('Déverrouillé (2)');
    expect(document.body.textContent).toContain('Banque');
    expect(document.body.textContent).toContain('(sans identifiant)');
    expect(document.body.textContent).toContain('Note banque');

    await clickButton(/Ajouter au coffre/);
    expect(document.body.textContent).toContain('Le service est obligatoire.');
    await setField(field('vault-service'), 'Messagerie');
    await setField(field('vault-user'), 'moi@test');
    await setField(field('vault-url'), 'https://mail.test');
    await setField(field('vault-totp'), 'JBSWY3DPEHPK3PXP');
    await setField(field('vault-notes'), 'Compte perso');
    await clickButton('Générer');
    expect(field('vault-secret').value).toBe('Genere-123456!');
    await clickButton(/Ajouter au coffre/);
    await flush(10);
    expect(bridge.handlers['vault.add']).toHaveBeenCalledWith({
      service: 'Messagerie', username: 'moi@test', password: 'Genere-123456!', url: 'https://mail.test', totpSecret: 'JBSWY3DPEHPK3PXP', notes: 'Compte perso',
    });
    expect(document.body.textContent).toContain('Identifiant ajouté au coffre.');

    await click(buttonByText('Révéler', liWith('Banque')));
    await flush(10);
    expect(bridge.handlers['vault.reveal']).toHaveBeenCalledWith('v1');
    expect(document.body.textContent).toContain('secret-revele');
    await click(buttonByText('Copier', liWith('Banque')));
    await flush(10);
    expect(writeText).toHaveBeenCalledWith('secret-revele');
    expect(document.body.textContent).toContain('Copié dans le presse-papiers.');
    writeText.mockRejectedValueOnce(new Error('refus'));
    await click(buttonByText('Copier', liWith('Banque')));
    await flush(10);
    expect(document.body.textContent).toContain('Copie impossible.');
    await click(buttonByText('Masquer', liWith('Banque')));
    expect(document.body.textContent).not.toContain('secret-revele');
    await click(buttonByText('Code TOTP', liWith('Banque')));
    await flush(10);
    expect(bridge.handlers['vault.totp']).toHaveBeenCalledWith('v1');
    expect(document.body.textContent).toContain('654321 (14 s)');

    await clickButton('Sauvegarder le coffre');
    await flush(10);
    expect(document.body.textContent).toContain('Copie du coffre créée : C:/data/coffre-sauvegarde.json');
    await clickButton('Journal du coffre');
    await flush(10);
    expect(document.body.textContent).toContain('unlock');
    expect(document.body.textContent).toContain('{"ok":true}');
    bridge.handlers['vault.audit'] = vi.fn(async () => ({ ok: true, data: [] }));
    await clickButton('Journal du coffre');
    await flush(10);
    expect(document.body.textContent).toContain('Aucune action enregistrée.');

    await click(buttonByText(/Supprimer/, liWith('Banque')));
    let dialog = document.querySelector('[role="dialog"]');
    if (!dialog) throw new Error('Dialogue absent');
    await click(buttonByText('Annuler', dialog));
    expect(document.querySelector('[role="dialog"]')).toBeNull();
    await click(buttonByText(/Supprimer/, liWith('Banque')));
    dialog = document.querySelector('[role="dialog"]');
    if (!dialog) throw new Error('Dialogue absent');
    await click(buttonByText('Supprimer', dialog));
    await flush(10);
    expect(bridge.handlers['vault.remove']).toHaveBeenCalledWith('v1');
    expect(document.body.textContent).toContain('Identifiant supprimé.');

    await clickButton(/Verrouiller/);
    await flush(10);
    expect(bridge.handlers['vault.lock']).toHaveBeenCalled();
    expect(document.body.textContent).toContain('Coffre verrouillé.');
    expect(document.body.textContent).toContain('Verrouillé');
  });

  it('crée le coffre, gère les mots de passe courts et les verrouillages temporisés', async () => {
    let statusData = { exists: false, unlocked: false, lockedUntil: '2026-12-18T12:00:00.000Z', entries: 0, file: 'C:/data/coffre.json' };
    bridge.handlers['vault.status'] = vi.fn(async () => ({ ok: true, data: statusData }));
    bridge.handlers['vault.create'] = vi.fn(async () => {
      statusData = { exists: true, unlocked: true, lockedUntil: '', entries: 0, file: 'C:/data/coffre.json' };
      return { ok: true, data: statusData };
    });
    bridge.handlers['vault.list'] = vi.fn(async () => ({ ok: true, data: [] }));
    mount(createElement(VaultPanel));
    await flush(15);
    expect(document.body.textContent).toContain('Aucun coffre');
    expect(document.body.textContent).toContain('Trop d’essais : coffre verrouillé jusqu’à');
    await clickButton('Créer le coffre');
    expect(document.body.textContent).toContain('Le mot de passe du coffre doit contenir au moins 8 caractères.');
    await setField(field('vault-pass'), 'mot-de-passe-solide');
    await clickButton('Créer le coffre');
    await flush(10);
    expect(bridge.handlers['vault.create']).toHaveBeenCalledWith('mot-de-passe-solide');
    expect(document.body.textContent).toContain('Coffre créé et déverrouillé.');
    expect(document.body.textContent).toContain('Le coffre est vide.');
    await unmount();

    statusData = { exists: true, unlocked: false, lockedUntil: '', entries: 1, file: 'C:/data/coffre.json' };
    bridge.handlers['vault.unlock'] = vi.fn(async () => {
      statusData = { exists: true, unlocked: true, lockedUntil: '', entries: 1, file: 'C:/data/coffre.json' };
      return { ok: true, data: statusData };
    });
    mount(createElement(VaultPanel));
    await flush(15);
    await setField(field('vault-pass'), 'mot-de-passe-valide');
    await clickButton('Déverrouiller');
    await flush(10);
    expect(bridge.handlers['vault.unlock']).toHaveBeenCalledWith('mot-de-passe-valide');
    expect(document.body.textContent).toContain('Coffre déverrouillé.');
  });

  it('gère toutes les erreurs du coffre et le verrouillage par défaut', async () => {
    let statusData = { exists: true, unlocked: false, lockedUntil: '', entries: 1, file: 'C:/data/coffre.json' };
    bridge.handlers['vault.status'] = vi.fn(async () => ({ ok: true, data: statusData }));
    bridge.handlers['vault.unlock'] = fail('Mauvais mot de passe');
    mount(createElement(VaultPanel));
    await flush(15);
    await setField(field('vault-pass'), 'mauvais-mot-de-passe');
    await clickButton('Déverrouiller');
    await flush(10);
    expect(document.body.textContent).toContain('Mauvais mot de passe');
    await unmount();

    statusData = { exists: true, unlocked: true, lockedUntil: '', entries: 1, file: 'C:/data/coffre.json' };
    const entries = [sampleVaultEntry({ id: 'v1', hasPassword: true, totpEnabled: true })];
    bridge.handlers['vault.list'] = vi.fn(async () => ({ ok: true, data: entries }));
    bridge.handlers['vault.generate'] = fail('Génération HS');
    bridge.handlers['vault.add'] = fail('Ajout HS');
    bridge.handlers['vault.reveal'] = fail('Révélation HS');
    bridge.handlers['vault.totp'] = fail('TOTP HS');
    bridge.handlers['vault.backup'] = fail('Sauvegarde HS');
    bridge.handlers['vault.audit'] = fail('Audit HS');
    bridge.handlers['vault.remove'] = fail('Suppression HS');
    bridge.handlers['vault.lock'] = fail('Verrouillage HS');
    mount(createElement(VaultPanel));
    await flush(15);
    await clickButton('Générer');
    await flush(10);
    expect(document.body.textContent).toContain('Génération HS');
    await setField(field('vault-service'), 'Banque');
    await clickButton(/Ajouter au coffre/);
    await flush(10);
    expect(document.body.textContent).toContain('Ajout HS');
    await clickButton('Révéler');
    await flush(10);
    expect(document.body.textContent).toContain('Révélation HS');
    await clickButton('Code TOTP');
    await flush(10);
    expect(document.body.textContent).toContain('TOTP HS');
    await clickButton('Sauvegarder le coffre');
    await flush(10);
    expect(document.body.textContent).toContain('Sauvegarde HS');
    await clickButton('Journal du coffre');
    await flush(10);
    expect(document.body.textContent).toContain('Audit HS');
    await clickButton('Supprimer');
    const dialog = document.querySelector('[role="dialog"]');
    if (!dialog) throw new Error('Dialogue absent');
    await click(buttonByText('Supprimer', dialog));
    await flush(10);
    expect(document.body.textContent).toContain('Suppression HS');
    await clickButton('Verrouiller');
    await flush(10);
    expect(document.body.textContent).toContain('Verrouillage HS');

    bridge.handlers['vault.status'] = fail('Statut coffre HS');
    await unmount();
    mount(createElement(VaultPanel));
    await flush(15);
    expect(document.body.textContent).toContain('Statut coffre HS');
  });
});
