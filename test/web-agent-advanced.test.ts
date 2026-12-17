// @vitest-environment jsdom
import { createElement } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import ProposalsPanel from '../src/components/agent/ProposalsPanel';
import TracesPanel from '../src/components/agent/TracesPanel';
import VaultPanel from '../src/components/agent/VaultPanel';
import ToastProvider from '../src/components/Toast';
import type { VaultEntry, VaultStatus } from '../src/lib/types';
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
  setInputValue,
} from './helpers/dom';
import { installFakeNexus, removeFakeNexus } from './helpers/fake-nexus';
import {
  auditEvent,
  evolutionProposal,
  evolutionStatus,
  metricsPayload,
  notificationItem,
  proposal,
  traceDetail,
  traceSummary,
  vaultEntry,
  vaultStatus,
} from './helpers/fixtures';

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
  Reflect.deleteProperty(navigator, 'clipboard');
});

function rowContaining(text: string): HTMLLIElement {
  const row = Array.from(document.querySelectorAll('li')).find((item) =>
    item.textContent?.includes(text),
  );
  if (!row) throw new Error(`Ligne introuvable : ${text}`);
  return row as HTMLLIElement;
}

function setupProposalsBridge() {
  const proposalsList = vi.fn<Bridge['proposals']['list']>(() =>
    Promise.resolve({ ok: true, data: [proposal()] }),
  );
  const approve = vi.fn<Bridge['proposals']['approve']>((id) =>
    Promise.resolve({ ok: true, data: proposal({ id, status: 'approved' }) }),
  );
  const reject = vi.fn<Bridge['proposals']['reject']>((id) =>
    Promise.resolve({ ok: true, data: proposal({ id, status: 'rejected' }) }),
  );
  const evolutionStatusMock = vi.fn<Bridge['evolution']['status']>(() =>
    Promise.resolve({ ok: true, data: evolutionStatus() }),
  );
  const scan = vi.fn<Bridge['evolution']['scan']>(() =>
    Promise.resolve({ ok: true, data: { enabled: true, created: [{}] } }),
  );
  const apply = vi.fn<Bridge['evolution']['apply']>((id) =>
    Promise.resolve({ ok: true, data: { outcome: { id } } }),
  );
  const evoReject = vi.fn<Bridge['evolution']['reject']>((id) =>
    Promise.resolve({ ok: true, data: { proposal: { id } } }),
  );
  installFakeNexus({
    proposals: { list: proposalsList, approve, reject },
    evolution: { status: evolutionStatusMock, scan, apply, reject: evoReject },
  });
  return {
    proposalsList,
    approve,
    reject,
    evolutionStatusMock,
    scan,
    apply,
    evoReject,
  };
}

describe('ProposalsPanel avec le faux pont', () => {
  it('affiche les propositions, approuve et refuse une proposition', async () => {
    const bridge = setupProposalsBridge();
    bridge.proposalsList.mockResolvedValue({
      ok: true,
      data: [
        proposal(),
        proposal({
          id: 'prop-2',
          title: 'Écrire le rapport',
          description: '',
          status: 'rejected',
          action: { type: 'file_write', path: 'rapport.md', content: 'abc' },
          error: 'Refusée par erreur.',
        }),
        proposal({
          id: 'prop-3',
          title: 'Commande shell',
          status: 'failed',
          action: { type: 'shell', command: 'dir' },
          error: 'Échec de la commande.',
        }),
        proposal({
          id: 'prop-4',
          title: 'Action libre',
          status: 'applied',
          action: { type: 'custom' },
          result: 'Terminé.',
        }),
      ],
    });
    const approving = deferred<Awaited<ReturnType<Bridge['proposals']['approve']>>>();
    bridge.approve.mockImplementationOnce(() => approving.promise);
    const onRefresh = vi.fn();
    window.addEventListener('nexus:refresh', onRefresh);
    mount(createElement(ToastProvider, null, createElement(ProposalsPanel)));
    await advanceTimers(1);
    await flush();

    expect(bridge.proposalsList).toHaveBeenCalledTimes(1);
    expect(document.body.textContent).toContain('Note Obsidian : Synthèse');
    expect(document.body.textContent).toContain('Écrire le fichier rapport.md (3 caractères)');
    expect(document.body.textContent).toContain('Commande shell : dir');
    expect(document.body.textContent).toContain('custom');
    expect(document.body.textContent).toContain('en attente');
    expect(document.body.textContent).toContain('refusée');
    expect(document.body.textContent).toContain('échec');
    expect(document.body.textContent).toContain('appliquée');
    expect(document.body.textContent).toContain('Refusée par erreur.');
    expect(document.body.textContent).toContain('Terminé.');

    click(buttonByText('Approuver'));
    const dialog = required<HTMLElement>('[role="dialog"]');
    expect(dialog.textContent).toContain('Approuver cette proposition ?');
    expect(dialog.textContent).toContain('Note Obsidian : Synthèse');
    click(buttonByText('Annuler', dialog));
    expect(document.querySelector('[role="dialog"]')).toBeNull();
    expect(bridge.approve).not.toHaveBeenCalled();

    click(buttonByText('Approuver'));
    const confirmDialog = required<HTMLElement>('[role="dialog"]');
    click(buttonByText('Approuver et exécuter', confirmDialog));
    expect(buttonByText('En cours…', confirmDialog).disabled).toBe(true);
    await actAndFlush(() =>
      approving.resolve({ ok: true, data: proposal({ id: 'prop-1', status: 'approved' }) }),
    );
    expect(bridge.approve).toHaveBeenCalledWith('prop-1');
    expect(document.querySelector('[role="dialog"]')).toBeNull();
    expect(document.body.textContent).toContain('Proposition exécutée.');
    expect(onRefresh).toHaveBeenCalledTimes(1);
    expect(bridge.proposalsList.mock.calls.length).toBeGreaterThan(1);

    click(buttonByText('Refuser'));
    await flush();
    expect(bridge.reject.mock.calls[0]?.[0]).toBe('prop-1');
    expect(document.body.textContent).toContain('Proposition refusée.');
    window.removeEventListener('nexus:refresh', onRefresh);
  });

  it('analyse, applique et refuse les propositions d’auto-évolution', async () => {
    const bridge = setupProposalsBridge();
    bridge.proposalsList.mockResolvedValue({ ok: true, data: [] });
    bridge.evolutionStatusMock.mockResolvedValue({
      ok: true,
      data: evolutionStatus({
        enabled: true,
        proposals: [
          evolutionProposal(),
          evolutionProposal({
            id: 'evo-2',
            kind: 'note',
            title: 'Note automatique',
            reason: 'Ajouter une règle utile.',
            action: { type: 'note', title: 'Règle utile', body: 'Contenu' },
          }),
        ],
        cyclesToday: 1,
        maxPerDay: 3,
      }),
    });
    const onRefresh = vi.fn();
    window.addEventListener('nexus:refresh', onRefresh);
    mount(createElement(ToastProvider, null, createElement(ProposalsPanel)));
    await advanceTimers(1);
    await flush();

    expect(document.body.textContent).toContain('Cycles aujourd’hui : 1/3.');
    expect(document.body.textContent).toContain('Réglage agentMaxSteps → 6');
    expect(document.body.textContent).toContain('Note : Règle utile');

    click(buttonByText('Analyser maintenant'));
    await flush();
    expect(bridge.scan).toHaveBeenCalledTimes(1);
    expect(document.body.textContent).toContain('1 proposition(s) d’auto-évolution créée(s).');

    bridge.scan.mockResolvedValueOnce({ ok: true, data: { enabled: false, created: [] } });
    click(buttonByText('Analyser maintenant'));
    await flush();
    expect(document.body.textContent).toContain('L’auto-évolution est désactivée dans les réglages.');

    bridge.scan.mockResolvedValueOnce({
      ok: true,
      data: { enabled: true, created: [], skipped: 'max_cycles' },
    });
    click(buttonByText('Analyser maintenant'));
    await flush();
    expect(document.body.textContent).toContain(
      'Limite de cycles d’auto-évolution atteinte aujourd’hui.',
    );

    const firstEvolutionRow = rowContaining('Réduire le nombre d’étapes');
    click(buttonByText('Appliquer', firstEvolutionRow));
    const applyDialog = required<HTMLElement>('[role="dialog"]');
    expect(applyDialog.textContent).toContain('Appliquer cette proposition d’auto-évolution ?');
    click(buttonByText('Appliquer', applyDialog));
    await flush();
    expect(bridge.apply).toHaveBeenCalledWith('evo-1');
    expect(document.querySelector('[role="dialog"]')).toBeNull();
    expect(document.body.textContent).toContain('Proposition d’auto-évolution appliquée.');
    expect(onRefresh).toHaveBeenCalledTimes(1);

    const secondEvolutionRow = rowContaining('Note automatique');
    click(buttonByText('Refuser', secondEvolutionRow));
    await flush();
    expect(bridge.evoReject).toHaveBeenCalledWith('evo-2');
    expect(document.body.textContent).toContain('Proposition d’auto-évolution refusée.');
    window.removeEventListener('nexus:refresh', onRefresh);
  });

  it('affiche l’auto-évolution désactivée', async () => {
    const bridge = setupProposalsBridge();
    bridge.proposalsList.mockResolvedValue({ ok: true, data: [] });
    bridge.evolutionStatusMock.mockResolvedValue({
      ok: true,
      data: evolutionStatus({ enabled: false, proposals: [] }),
    });
    await mountAsync(createElement(ToastProvider, null, createElement(ProposalsPanel)));
    await advanceTimers(1);
    await flush();
    expect(document.body.textContent).toContain(
      'L’auto-évolution est désactivée. Activez-la dans Paramètres > Agent.',
    );
    expect(buttonByText('Analyser maintenant').disabled).toBe(true);
  });

  it('gère les erreurs des propositions et de l’auto-évolution', async () => {
    const bridge = setupProposalsBridge();
    bridge.proposalsList.mockResolvedValueOnce({
      ok: false,
      error: { code: 'LIST', message: 'Propositions indisponibles.' },
    });
    mount(createElement(ToastProvider, null, createElement(ProposalsPanel)));
    await advanceTimers(1);
    await flush();
    expect(document.body.textContent).toContain('Propositions indisponibles.');

    click(buttonByText('Actualiser'));
    await flush();
    expect(buttonByText('Approuver')).toBeTruthy();

    bridge.approve.mockResolvedValueOnce({
      ok: false,
      error: { code: 'APPROVE', message: 'Approbation impossible.' },
    });
    click(buttonByText('Approuver'));
    click(buttonByText('Approuver et exécuter', required<HTMLElement>('[role="dialog"]')));
    await flush();
    expect(document.querySelector('[role="dialog"]')).toBeNull();
    expect(document.body.textContent).toContain('Approbation impossible.');

    bridge.scan.mockResolvedValueOnce({
      ok: false,
      error: { code: 'SCAN', message: 'Analyse impossible.' },
    });
    click(buttonByText('Analyser maintenant'));
    await flush();
    expect(document.body.textContent).toContain('Analyse impossible.');

    bridge.apply.mockResolvedValueOnce({
      ok: false,
      error: { code: 'APPLY', message: 'Application impossible.' },
    });
    click(buttonByText('Appliquer', rowContaining('Réduire le nombre d’étapes')));
    click(buttonByText('Appliquer', required<HTMLElement>('[role="dialog"]')));
    await flush();
    expect(document.querySelector('[role="dialog"]')).toBeNull();
    expect(document.body.textContent).toContain('Application impossible.');

    bridge.evoReject.mockResolvedValueOnce({
      ok: false,
      error: { code: 'REJECT', message: 'Refus impossible.' },
    });
    click(buttonByText('Refuser', rowContaining('Réduire le nombre d’étapes')));
    await flush();
    expect(document.body.textContent).toContain('Refus impossible.');
  });
});

function setupTracesBridge() {
  const list = vi.fn<Bridge['traces']['list']>(() =>
    Promise.resolve({ ok: true, data: [traceSummary()] }),
  );
  const audit = vi.fn<Bridge['traces']['audit']>(() =>
    Promise.resolve({
      ok: true,
      data: [
        auditEvent({
          prompt: 'Cherche Saturne',
          arguments: { path: 'note.txt' },
        }),
      ],
    }),
  );
  const metrics = vi.fn<Bridge['traces']['metrics']>(() =>
    Promise.resolve({
      ok: true,
      data: metricsPayload({
        anomalies: [{ code: 'SLOW', level: 'warn', message: 'Réponse lente détectée.' }],
      }),
    }),
  );
  const get = vi.fn<Bridge['traces']['get']>(() =>
    Promise.resolve({ ok: true, data: traceDetail() }),
  );
  const replay = vi.fn<Bridge['traces']['replay']>((runId, execute) =>
    Promise.resolve({
      ok: true,
      data: execute
        ? {
            runId,
            task: 'Analyser les fichiers du dossier',
            status: 'done',
            events: [{ type: 'user' }],
            replayed: [
              { tool: 'read_file', ok: true, observation: { path: 'note.txt' } },
              { tool: 'search', ok: false, error: 'erreur réseau' },
            ],
            skipped: [{ tool: 'write_file', reason: 'écriture interdite' }],
          }
        : {
            runId,
            task: 'Analyser les fichiers du dossier',
            status: 'done',
            events: [{ type: 'user' }, { type: 'tool_call' }],
            replayed: [],
            skipped: [{ tool: 'write_file', reason: 'écriture interdite' }],
          },
    }),
  );
  const verify = vi.fn<Bridge['traces']['verify']>(() =>
    Promise.resolve({
      ok: true,
      data: {
        audit: { ok: true, entries: 5, problem: '' },
        chain: { ok: true, entries: 5, problem: '' },
      },
    }),
  );
  const notifications = vi.fn<Bridge['notifications']['list']>(() =>
    Promise.resolve({ ok: true, data: [notificationItem()] }),
  );
  installFakeNexus({
    traces: { list, audit, metrics, get, replay, verify },
    notifications: { list: notifications },
  });
  return { list, audit, metrics, get, replay, verify, notifications };
}

describe('TracesPanel avec le faux pont', () => {
  it('charge les traces, métriques et notifications, ouvre une trace et vérifie les journaux', async () => {
    const bridge = setupTracesBridge();
    mount(createElement(ToastProvider, null, createElement(TracesPanel)));
    await advanceTimers(1);
    await flush();

    expect(bridge.list).toHaveBeenCalledTimes(1);
    expect(bridge.audit).toHaveBeenCalledTimes(1);
    expect(bridge.metrics).toHaveBeenCalledTimes(1);
    expect(bridge.notifications).toHaveBeenCalledTimes(1);
    expect(document.body.textContent).toContain('Analyser les fichiers du dossier');
    expect(document.body.textContent).toContain('Résumé terminé');
    expect(document.body.textContent).toContain('Exécutions');
    expect(document.body.textContent).toContain('Taux d’échec');
    expect(document.body.textContent).toContain('Durée moyenne');
    expect(document.body.textContent).toContain('1.50 s');
    expect(document.body.textContent).toContain('Réponse lente détectée.');
    expect(document.body.textContent).toContain('Cherche Saturne');
    expect(document.body.textContent).toContain('{"path":"note.txt"}');
    expect(document.body.textContent).toContain('Tâche terminée');
    expect(document.body.textContent).toContain('La tâche planifiée est terminée.');

    click(buttonByText('Voir'));
    await flush();
    expect(bridge.get).toHaveBeenCalledWith('run-1');
    expect(document.body.textContent).toContain('Trace run-1');
    expect(document.body.textContent).toContain('[assistant_message] Je vais lire le fichier.');
    expect(document.body.textContent).toContain('read_file {"path":"note.txt"}');
    expect(document.body.textContent).toContain('read_file OK Contenu lu');
    expect(document.body.textContent).toContain('[error] Erreur temporaire');
    expect(document.body.textContent).toContain('Résumé terminé');

    click(buttonByText('Vérifier audit et chaîne'));
    await flush();
    expect(bridge.verify).toHaveBeenCalledTimes(1);
    expect(document.body.textContent).toContain(
      'Audit : intègre (5 entrées) · Chaîne des traces : intègre (5 scellés)',
    );
    expect(document.body.textContent).toContain('Audit et chaîne des traces intègres.');

    bridge.verify.mockResolvedValueOnce({
      ok: true,
      data: {
        audit: { ok: false, entries: 4, problem: 'Empreinte cassée' },
        chain: { ok: true, entries: 5, problem: '' },
      },
    });
    click(buttonByText('Vérifier audit et chaîne'));
    await flush();
    expect(document.body.textContent).toContain(
      'Audit : modifié (4 entrées) · Chaîne des traces : intègre (5 scellés) · Empreinte cassée',
    );
    expect(document.body.textContent).toContain('Anomalie détectée dans les journaux.');

    click(buttonByText('Actualiser'));
    await flush();
    expect(bridge.list.mock.calls.length).toBeGreaterThan(1);
    expect(bridge.audit.mock.calls.length).toBeGreaterThan(1);
    expect(bridge.metrics.mock.calls.length).toBeGreaterThan(1);
    expect(bridge.notifications.mock.calls.length).toBeGreaterThan(1);
  });

  it('rejoue une timeline puis les lectures autorisées', async () => {
    const bridge = setupTracesBridge();
    mount(createElement(ToastProvider, null, createElement(TracesPanel)));
    await advanceTimers(1);
    await flush();

    click(buttonByText('Timeline'));
    await flush();
    expect(bridge.replay).toHaveBeenCalledWith('run-1', false);
    expect(document.body.textContent).toContain('Timeline reconstruite : 2 événement(s).');
    expect(document.body.textContent).toContain('Rejeu de run-1');
    expect(document.body.textContent).toContain('Ignoré write_file : écriture interdite');

    click(buttonByText('Rejouer lectures'));
    await flush();
    expect(bridge.replay).toHaveBeenCalledWith('run-1', true);
    expect(document.body.textContent).toContain(
      'Rejeu : 2 lecture(s) rejouée(s), 1 action(s) ignorée(s).',
    );
    expect(document.body.textContent).toContain('OK read_file : {"path":"note.txt"}');
    expect(document.body.textContent).toContain('ÉCHEC search : erreur réseau');
  });

  it('affiche les erreurs de chargement, de trace, de rejeu et de vérification', async () => {
    const bridge = setupTracesBridge();
    bridge.list.mockResolvedValueOnce({
      ok: false,
      error: { code: 'LIST', message: 'Traces indisponibles.' },
    });
    bridge.get.mockResolvedValueOnce({
      ok: false,
      error: { code: 'GET', message: 'Trace illisible.' },
    });
    bridge.replay.mockResolvedValueOnce({
      ok: false,
      error: { code: 'REPLAY', message: 'Rejeu impossible.' },
    });
    bridge.verify.mockResolvedValueOnce({
      ok: false,
      error: { code: 'VERIFY', message: 'Vérification impossible.' },
    });
    mount(createElement(ToastProvider, null, createElement(TracesPanel)));
    await advanceTimers(1);
    await flush();
    expect(document.body.textContent).toContain('Traces indisponibles.');

    click(buttonByText('Actualiser'));
    await flush();
    click(buttonByText('Voir'));
    await flush();
    expect(document.body.textContent).toContain('Trace illisible.');
    click(buttonByText('Timeline'));
    await flush();
    expect(document.body.textContent).toContain('Rejeu impossible.');
    click(buttonByText('Vérifier audit et chaîne'));
    await flush();
    expect(document.body.textContent).toContain('Vérification impossible.');
  });
});

function setupVaultBridge(options: { status?: VaultStatus; entries?: VaultEntry[] } = {}) {
  let currentStatus =
    options.status ?? vaultStatus({ exists: true, unlocked: false, entries: 0 });
  let entries = options.entries ?? [];
  const status = vi.fn<Bridge['vault']['status']>(() =>
    Promise.resolve({ ok: true, data: currentStatus }),
  );
  const list = vi.fn<Bridge['vault']['list']>(() => Promise.resolve({ ok: true, data: entries }));
  const unlock = vi.fn<Bridge['vault']['unlock']>(() => {
    currentStatus = vaultStatus({
      exists: true,
      unlocked: true,
      entries: entries.length,
      file: currentStatus.file,
    });
    return Promise.resolve({ ok: true, data: currentStatus });
  });
  const create = vi.fn<Bridge['vault']['create']>(() => {
    currentStatus = vaultStatus({
      exists: true,
      unlocked: true,
      entries: entries.length,
      file: currentStatus.file,
    });
    return Promise.resolve({ ok: true, data: currentStatus });
  });
  const lock = vi.fn<Bridge['vault']['lock']>(() => {
    currentStatus = vaultStatus({
      exists: true,
      unlocked: false,
      entries: entries.length,
      file: currentStatus.file,
    });
    return Promise.resolve({ ok: true, data: currentStatus });
  });
  const reveal = vi.fn<Bridge['vault']['reveal']>((id) =>
    Promise.resolve({ ok: true, data: vaultEntry({ id, password: 'secret-123' }) }),
  );
  const totp = vi.fn<Bridge['vault']['totp']>(() =>
    Promise.resolve({ ok: true, data: { code: '123456', expiresIn: 30, period: 30 } }),
  );
  const remove = vi.fn<Bridge['vault']['remove']>((id) => {
    entries = entries.filter((entry) => entry.id !== id);
    currentStatus = vaultStatus({ ...currentStatus, entries: entries.length });
    return Promise.resolve({ ok: true, data: { ok: true } });
  });
  const generate = vi.fn<Bridge['vault']['generate']>(() =>
    Promise.resolve({ ok: true, data: { password: 'Genere-20-caracteres' } }),
  );
  const add = vi.fn<Bridge['vault']['add']>((input) => {
    const entry = vaultEntry({
      id: 'entry-new',
      service: String(input.service ?? ''),
      username: String(input.username ?? ''),
      url: String(input.url ?? ''),
      password: String(input.password ?? ''),
      notes: String(input.notes ?? ''),
      totpEnabled: Boolean(input.totpSecret),
      hasPassword: Boolean(input.password),
    });
    entries = [...entries, entry];
    currentStatus = vaultStatus({ ...currentStatus, entries: entries.length });
    return Promise.resolve({ ok: true, data: entry });
  });
  const backup = vi.fn<Bridge['vault']['backup']>(() =>
    Promise.resolve({ ok: true, data: { ok: true, file: 'vault-copy.enc' } }),
  );
  const audit = vi.fn<Bridge['vault']['audit']>(() =>
    Promise.resolve({
      ok: true,
      data: [{ ts: DATE, action: 'unlock', details: { ok: true } }],
    }),
  );
  installFakeNexus({
    vault: { status, list, unlock, create, lock, reveal, totp, remove, generate, add, backup, audit },
  });
  return { status, list, unlock, create, lock, reveal, totp, remove, generate, add, backup, audit };
}

describe('VaultPanel avec le faux pont', () => {
  it('crée, sauvegarde, journalise, verrouille puis déverrouille le coffre', async () => {
    const bridge = setupVaultBridge({
      status: vaultStatus({ exists: false, unlocked: false, entries: 0 }),
      entries: [],
    });
    mount(createElement(ToastProvider, null, createElement(VaultPanel)));
    await advanceTimers(1);
    await flush();

    expect(document.body.textContent).toContain('Aucun coffre');
    expect(document.body.textContent).toContain('Créer le coffre');
    expect(document.body.textContent).toContain('Créer un mot de passe (8 caractères minimum)');
    expect(document.body.textContent).toContain('C:/donnees/vault.enc');

    click(buttonByText('Créer le coffre'));
    await flush();
    expect(bridge.create).not.toHaveBeenCalled();
    expect(document.body.textContent).toContain(
      'Le mot de passe du coffre doit contenir au moins 8 caractères.',
    );

    setInputValue(required<HTMLInputElement>('#vault-pass'), 'motdepasse');
    click(buttonByText('Créer le coffre'));
    await flush();
    expect(bridge.create).toHaveBeenCalledWith('motdepasse');
    expect(document.body.textContent).toContain('Coffre créé et déverrouillé.');
    expect(document.body.textContent).toContain('Déverrouillé (0)');
    expect(document.body.textContent).toContain('Le coffre est vide.');

    click(buttonByText('Sauvegarder le coffre'));
    await flush();
    expect(bridge.backup).toHaveBeenCalledTimes(1);
    expect(document.body.textContent).toContain('Copie du coffre créée : vault-copy.enc');

    click(buttonByText('Journal du coffre'));
    await flush();
    expect(bridge.audit).toHaveBeenCalledTimes(1);
    expect(document.body.textContent).toContain('Journal du coffre');
    expect(document.body.textContent).toContain('unlock');
    expect(document.body.textContent).toContain('{"ok":true}');

    bridge.audit.mockResolvedValueOnce({ ok: true, data: [] });
    click(buttonByText('Journal du coffre'));
    await flush();
    expect(document.body.textContent).toContain('Aucune action enregistrée.');

    click(buttonByText('Verrouiller'));
    await flush();
    expect(bridge.lock).toHaveBeenCalledTimes(1);
    expect(document.body.textContent).toContain('Coffre verrouillé.');
    expect(document.body.textContent).toContain('Verrouillé');
    expect(required<HTMLInputElement>('#vault-pass').value).toBe('');

    setInputValue(required<HTMLInputElement>('#vault-pass'), 'motdepasse2');
    click(buttonByText('Déverrouiller'));
    await flush();
    expect(bridge.unlock).toHaveBeenCalledWith('motdepasse2');
    expect(document.body.textContent).toContain('Coffre déverrouillé.');
    expect(document.body.textContent).toContain('Déverrouillé (0)');
  });

  it('révèle, copie, calcule le TOTP, génère, ajoute et supprime un identifiant', async () => {
    const writeText = vi.fn<(value: string) => Promise<void>>(() => Promise.resolve());
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText } });
    const bridge = setupVaultBridge({
      status: vaultStatus({ exists: true, unlocked: true, entries: 1 }),
      entries: [vaultEntry()],
    });
    mount(createElement(ToastProvider, null, createElement(VaultPanel)));
    await advanceTimers(1);
    await flush();

    expect(document.body.textContent).toContain('Déverrouillé (1)');
    expect(document.body.textContent).toContain('Banque');
    expect(document.body.textContent).toContain('client · https://banque.example');
    expect(document.body.textContent).toContain('Compte perso');

    click(buttonByText('Révéler', rowContaining('Banque')));
    await flush();
    expect(bridge.reveal).toHaveBeenCalledWith('entry-1');
    expect(document.body.textContent).toContain('secret-123');
    expect(buttonByText('Masquer', rowContaining('Banque'))).toBeTruthy();

    click(buttonByText('Copier', rowContaining('Banque')));
    await flush();
    expect(writeText).toHaveBeenCalledWith('secret-123');
    expect(document.body.textContent).toContain('Copié dans le presse-papiers.');

    writeText.mockRejectedValueOnce(new Error('refus'));
    click(buttonByText('Copier', rowContaining('Banque')));
    await flush();
    expect(document.body.textContent).toContain('Copie impossible.');

    click(buttonByText('Masquer', rowContaining('Banque')));
    await flush();
    expect(bridge.reveal).toHaveBeenCalledTimes(1);
    expect(document.body.textContent).not.toContain('secret-123');

    click(buttonByText('Code TOTP', rowContaining('Banque')));
    await flush();
    expect(bridge.totp).toHaveBeenCalledWith('entry-1');
    expect(document.body.textContent).toContain('123456 (30 s)');

    click(buttonByText('Générer'));
    await flush();
    expect(bridge.generate).toHaveBeenCalledWith(20);
    expect(required<HTMLInputElement>('#vault-secret').value).toBe('Genere-20-caracteres');
    expect(document.body.textContent).toContain('Mot de passe généré dans le champ.');

    click(buttonByText('Ajouter au coffre'));
    await flush();
    expect(bridge.add).not.toHaveBeenCalled();
    expect(document.body.textContent).toContain('Le service est obligatoire.');

    setInputValue(required<HTMLInputElement>('#vault-service'), ' Courriel ');
    setInputValue(required<HTMLInputElement>('#vault-user'), 'moi');
    setInputValue(required<HTMLInputElement>('#vault-secret'), 'motdepasse');
    setInputValue(required<HTMLInputElement>('#vault-url'), 'https://mail.example');
    setInputValue(required<HTMLInputElement>('#vault-totp'), 'JBSWY3DPEHPK3PXP');
    setInputValue(required<HTMLInputElement>('#vault-notes'), 'Perso');
    click(buttonByText('Ajouter au coffre'));
    await flush();
    expect(bridge.add).toHaveBeenCalledWith({
      service: 'Courriel',
      username: 'moi',
      password: 'motdepasse',
      url: 'https://mail.example',
      totpSecret: 'JBSWY3DPEHPK3PXP',
      notes: 'Perso',
    });
    expect(document.body.textContent).toContain('Identifiant ajouté au coffre.');
    expect(document.body.textContent).toContain('Identifiants (2)');
    expect(document.body.textContent).toContain('Courriel');
    expect(required<HTMLInputElement>('#vault-service').value).toBe('');

    click(buttonByText('Supprimer', rowContaining('Banque')));
    const dialog = required<HTMLElement>('[role="dialog"]');
    expect(dialog.textContent).toContain('Supprimer cet identifiant ?');
    expect(dialog.textContent).toContain('Banque');
    click(buttonByText('Supprimer', dialog));
    await flush();
    expect(bridge.remove).toHaveBeenCalledWith('entry-1');
    expect(document.querySelector('[role="dialog"]')).toBeNull();
    expect(document.body.textContent).toContain('Identifiant supprimé.');
    expect(document.body.textContent).toContain('Identifiants (1)');
  });

  it('affiche les erreurs des actions du coffre', async () => {
    const bridge = setupVaultBridge({
      status: vaultStatus({ exists: true, unlocked: true, entries: 1 }),
      entries: [vaultEntry()],
    });
    bridge.generate.mockResolvedValueOnce({
      ok: false,
      error: { code: 'GEN', message: 'Génération impossible.' },
    });
    bridge.reveal.mockResolvedValueOnce({
      ok: false,
      error: { code: 'REVEAL', message: 'Révélation impossible.' },
    });
    bridge.totp.mockResolvedValueOnce({
      ok: false,
      error: { code: 'TOTP', message: 'TOTP impossible.' },
    });
    bridge.backup.mockResolvedValueOnce({
      ok: false,
      error: { code: 'BACKUP', message: 'Sauvegarde impossible.' },
    });
    bridge.audit.mockResolvedValueOnce({
      ok: false,
      error: { code: 'AUDIT', message: 'Journal impossible.' },
    });
    mount(createElement(ToastProvider, null, createElement(VaultPanel)));
    await advanceTimers(1);
    await flush();

    click(buttonByText('Révéler', rowContaining('Banque')));
    await flush();
    expect(document.body.textContent).toContain('Révélation impossible.');
    click(buttonByText('Code TOTP', rowContaining('Banque')));
    await flush();
    expect(document.body.textContent).toContain('TOTP impossible.');
    click(buttonByText('Générer'));
    await flush();
    expect(document.body.textContent).toContain('Génération impossible.');
    click(buttonByText('Sauvegarder le coffre'));
    await flush();
    expect(document.body.textContent).toContain('Sauvegarde impossible.');
    click(buttonByText('Journal du coffre'));
    await flush();
    expect(document.body.textContent).toContain('Journal impossible.');

    bridge.add.mockResolvedValueOnce({
      ok: false,
      error: { code: 'ADD', message: 'Ajout impossible.' },
    });
    setInputValue(required<HTMLInputElement>('#vault-service'), 'Test');
    click(buttonByText('Ajouter au coffre'));
    await flush();
    expect(document.body.textContent).toContain('Ajout impossible.');

    bridge.remove.mockResolvedValueOnce({
      ok: false,
      error: { code: 'REMOVE', message: 'Suppression impossible.' },
    });
    click(buttonByText('Supprimer', rowContaining('Banque')));
    const dialog = required<HTMLElement>('[role="dialog"]');
    click(buttonByText('Supprimer', dialog));
    await flush();
    expect(document.body.textContent).toContain('Suppression impossible.');
    expect(document.querySelector('[role="dialog"]')).not.toBeNull();
    click(buttonByText('Annuler', required<HTMLElement>('[role="dialog"]')));
    expect(document.querySelector('[role="dialog"]')).toBeNull();

    cleanupMounted();
    installFakeNexus({
      vault: {
        status: vi.fn<Bridge['vault']['status']>(() =>
          Promise.resolve({
            ok: true,
            data: vaultStatus({ exists: true, unlocked: false, entries: 0 }),
          }),
        ),
        unlock: vi.fn<Bridge['vault']['unlock']>(() =>
          Promise.resolve({
            ok: false,
            error: { code: 'AUTH', message: 'Mot de passe incorrect.' },
          }),
        ),
      },
    });
    mount(createElement(ToastProvider, null, createElement(VaultPanel)));
    await advanceTimers(1);
    await flush();
    setInputValue(required<HTMLInputElement>('#vault-pass'), 'motdepasse');
    click(buttonByText('Déverrouiller'));
    await flush();
    expect(document.body.textContent).toContain('Mot de passe incorrect.');
  });
});
