import { useCallback, useEffect, useState } from 'react';
import { Check, Dna, Inbox, LoaderCircle, RefreshCw, RotateCcw, X } from 'lucide-react';
import { ConfirmDialog } from '../Modal';
import { useToast } from '../toast-context';
import { api, errorMessage } from '../../lib/ipc';
import { formatDate } from '../../lib/constants';
import type { EvolutionProposal, EvolutionStatus, Proposal } from '../../lib/types';

const STATUS_LABELS: Record<string, string> = {
  pending: 'en attente',
  approved: 'approuvée',
  rejected: 'refusée',
  failed: 'échec',
  proposed: 'proposée',
  applied: 'appliquée',
};

function statusClass(status: string): string {
  if (status === 'pending' || status === 'proposed') return 'border-amber-400/40 text-amber-200';
  if (status === 'approved' || status === 'applied') return 'border-neon-lime/40 text-neon-lime';
  if (status === 'failed') return 'border-rose-500/40 text-rose-200';
  return 'border-line text-ink-dim';
}

function actionText(proposal: Proposal): string {
  const action = proposal.action || {};
  if (action.type === 'note') return `Note Obsidian : ${action.title || ''}`;
  if (action.type === 'file_write') return `Écrire le fichier ${action.path || ''} (${(action.content || '').length} caractères)`;
  if (action.type === 'shell') return `Commande shell : ${action.command || ''}`;
  return action.type || 'action';
}

export default function ProposalsPanel() {
  const { push } = useToast();
  const [proposals, setProposals] = useState<Proposal[]>([]);
  const [evolution, setEvolution] = useState<EvolutionStatus | null>(null);
  const [busy, setBusy] = useState('');
  const [confirmProposal, setConfirmProposal] = useState<Proposal | null>(null);
  const [confirmEvolution, setConfirmEvolution] = useState<EvolutionProposal | null>(null);
  const [confirmRollback, setConfirmRollback] = useState<EvolutionProposal | null>(null);

  const refresh = useCallback(async () => {
    try {
      const [nextProposals, nextEvolution] = await Promise.all([
        api.proposals.list(),
        api.evolution.status().catch(() => null),
      ]);
      setProposals(nextProposals);
      if (nextEvolution) setEvolution(nextEvolution);
    } catch (err) {
      push(errorMessage(err), 'error');
    }
  }, [push]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void refresh();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [refresh]);

  const approveProposal = async (proposal: Proposal) => {
    setBusy(`approve-${proposal.id}`);
    try {
      await api.proposals.approve(proposal.id);
      setConfirmProposal(null);
      await refresh();
      push('Proposition exécutée.', 'success');
      window.dispatchEvent(new Event('nexus:refresh'));
    } catch (err) {
      setConfirmProposal(null);
      await refresh();
      push(errorMessage(err), 'error');
    } finally {
      setBusy('');
    }
  };

  const rejectProposal = async (proposal: Proposal) => {
    setBusy(`reject-${proposal.id}`);
    try {
      await api.proposals.reject(proposal.id);
      await refresh();
      push('Proposition refusée.', 'info');
    } catch (err) {
      push(errorMessage(err), 'error');
    } finally {
      setBusy('');
    }
  };

  const scanEvolution = async () => {
    setBusy('scan');
    try {
      const result = await api.evolution.scan();
      await refresh();
      if (!result.enabled) push('L’auto-évolution est désactivée dans les réglages.', 'info');
      else if (result.skipped === 'max_cycles') push('Limite de cycles d’auto-évolution atteinte aujourd’hui.', 'info');
      else push(`${result.created.length} proposition(s) d’auto-évolution créée(s).`, 'success');
    } catch (err) {
      push(errorMessage(err), 'error');
    } finally {
      setBusy('');
    }
  };

  const applyEvolution = async (proposal: EvolutionProposal) => {
    setBusy(`apply-${proposal.id}`);
    try {
      await api.evolution.apply(proposal.id);
      setConfirmEvolution(null);
      await refresh();
      push('Proposition d’auto-évolution appliquée.', 'success');
      window.dispatchEvent(new Event('nexus:refresh'));
    } catch (err) {
      setConfirmEvolution(null);
      await refresh();
      push(errorMessage(err), 'error');
    } finally {
      setBusy('');
    }
  };

  const rollbackEvolution = async (proposal: EvolutionProposal) => {
    setBusy(`rollback-${proposal.id}`);
    try {
      await api.evolution.rollback(proposal.id);
      setConfirmRollback(null);
      await refresh();
      push('Évolution retirée.', 'success');
      window.dispatchEvent(new Event('nexus:refresh'));
    } catch (err) {
      setConfirmRollback(null);
      await refresh();
      push(errorMessage(err), 'error');
    } finally {
      setBusy('');
    }
  };

  const rejectEvolution = async (proposal: EvolutionProposal) => {
    setBusy(`reject-${proposal.id}`);
    try {
      await api.evolution.reject(proposal.id);
      await refresh();
      push('Proposition d’auto-évolution refusée.', 'info');
    } catch (err) {
      push(errorMessage(err), 'error');
    } finally {
      setBusy('');
    }
  };

  const evolutionRows = evolution?.proposals || [];
  const appliedRows = evolution?.applied || [];

  const measurementText = (row: EvolutionProposal): string => {
    type Snapshot = { okRate?: number; avgCostUsd?: number; count?: number };
    const m = row.measurement as { before?: Snapshot; after?: Snapshot } | null | undefined;
    if (!m || !m.before || !m.after) return 'Mesure en attente : 4 exécutions après application.';
    const pct = (value: unknown) => Math.round((Number(value) || 0) * 100);
    const base = m.before;
    const after = m.after;
    return `Avant : ${pct(base.okRate)} % de réussite, ${Number(base.avgCostUsd || 0).toFixed(4)} $ (${base.count} exéc.) → après : ${pct(after.okRate)} %, ${Number(after.avgCostUsd || 0).toFixed(4)} $ (${after.count} exéc.)`;
  };

  return (
    <div className="space-y-6">
      <section className="rounded-2xl border border-line bg-panel p-5">
        <div className="mb-1 flex flex-wrap items-center justify-between gap-2">
          <h2 className="flex items-center gap-2 text-sm font-semibold">
            <Inbox className="h-4 w-4 text-neon" aria-hidden="true" /> Propositions à approuver
          </h2>
          <button type="button" onClick={() => void refresh()} className="inline-flex items-center gap-1.5 rounded-lg border border-line px-2.5 py-1.5 text-xs text-ink-dim transition hover:text-ink">
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" /> Actualiser
          </button>
        </div>
        <p className="mb-3 text-sm text-ink-dim">
          L’agent peut préparer une action sans l’exécuter : note, écriture de fichier ou commande
          shell. Rien n’est fait avant votre approbation explicite.
        </p>
        {proposals.length === 0 ? (
          <p className="text-sm text-ink-dim">Aucune proposition.</p>
        ) : (
          <ul className="space-y-2">
            {proposals.map((proposal) => (
              <li key={proposal.id} className="rounded-xl border border-line bg-panel-2 p-3">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <div className="mb-1 flex flex-wrap items-center gap-2">
                      <p className="text-sm font-semibold">{proposal.title}</p>
                      <span className={`rounded-md border px-2 py-0.5 font-mono text-[10px] ${statusClass(proposal.status)}`}>
                        {STATUS_LABELS[proposal.status] || proposal.status}
                      </span>
                    </div>
                    {proposal.description && <p className="text-xs text-ink-dim">{proposal.description}</p>}
                    <p className="mt-1 break-all font-mono text-[11px] text-ink">{actionText(proposal)}</p>
                    <p className="mt-1 font-mono text-[10px] text-ink-dim">{formatDate(proposal.createdAt)}</p>
                    {proposal.result && <p className="mt-1 text-xs text-neon-lime">{proposal.result}</p>}
                    {proposal.error && <p className="mt-1 text-xs text-rose-200">{proposal.error}</p>}
                  </div>
                  {proposal.status === 'pending' && (
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => setConfirmProposal(proposal)}
                        disabled={busy !== ''}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-neon-lime/40 px-2.5 py-1.5 text-xs font-semibold text-neon-lime transition hover:bg-neon-lime/10 disabled:opacity-40"
                      >
                        <Check className="h-3.5 w-3.5" aria-hidden="true" /> Approuver
                      </button>
                      <button
                        type="button"
                        onClick={() => void rejectProposal(proposal)}
                        disabled={busy !== ''}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-line px-2.5 py-1.5 text-xs text-ink-dim transition hover:text-ink disabled:opacity-40"
                      >
                        <X className="h-3.5 w-3.5" aria-hidden="true" /> Refuser
                      </button>
                    </div>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="rounded-2xl border border-line bg-panel p-5">
        <div className="mb-1 flex flex-wrap items-center justify-between gap-2">
          <h2 className="flex items-center gap-2 text-sm font-semibold">
            <Dna className="h-4 w-4 text-neon" aria-hidden="true" /> Auto-évolution limitée
          </h2>
          <button
            type="button"
            onClick={() => void scanEvolution()}
            disabled={busy === 'scan' || !evolution?.enabled}
            className="inline-flex items-center gap-2 rounded-lg border border-line px-3 py-1.5 text-xs font-semibold text-ink transition hover:bg-panel-2 disabled:opacity-40"
          >
            {busy === 'scan' ? <LoaderCircle className="h-3.5 w-3.5 animate-spin" aria-hidden="true" /> : <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />}
            Analyser maintenant
          </button>
        </div>
        <p className="mb-3 text-sm text-ink-dim">
          Analyse les traces et l’audit, puis propose uniquement des notes ou des réglages sûrs
          (étapes, budget de contexte, plafonds). Chaque proposition attend votre accord.{" "}
          {evolution ? `Cycles aujourd’hui : ${evolution.cyclesToday}/${evolution.maxPerDay}.` : ''}
        </p>
        {!evolution?.enabled && !evolutionRows.length && (
          <p className="mb-3 rounded-lg border border-amber-400/30 bg-amber-400/10 px-3 py-2 text-xs text-amber-100">
            L’auto-évolution est désactivée. Activez-la dans Paramètres &gt; Agent.
          </p>
        )}
        {evolutionRows.length === 0 ? (
          <p className="text-sm text-ink-dim">Aucune proposition d’auto-évolution.</p>
        ) : (
          <ul className="space-y-2">
            {evolutionRows.map((proposal) => (
              <li key={proposal.id} className="rounded-xl border border-line bg-panel-2 p-3">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <div className="mb-1 flex flex-wrap items-center gap-2">
                      <p className="text-sm font-semibold">{proposal.title}</p>
                      <span className={`rounded-md border px-2 py-0.5 font-mono text-[10px] ${statusClass(proposal.status)}`}>
                        {STATUS_LABELS[proposal.status] || proposal.status}
                      </span>
                      <span className="font-mono text-[10px] text-ink-dim">{formatDate(proposal.createdAt)}</span>
                    </div>
                    <p className="text-xs text-ink-dim">{proposal.reason}</p>
                    <p className="mt-1 font-mono text-[11px] text-ink">
                      {proposal.action.type === 'set_setting'
                        ? `Réglage ${proposal.action.key} → ${String(proposal.action.value)}`
                        : proposal.action.type === 'propose_skill'
                          ? `Compétence : ${proposal.action.skill?.name || proposal.action.skill?.title || ''} (${proposal.action.operation || 'create'})`
                          : proposal.action.type === 'propose_command'
                            ? `Commande : /${proposal.action.command?.name || ''} (${proposal.action.operation || 'create'})`
                            : `Note : ${proposal.action.title || ''}`}
                    </p>
                  </div>
                  {proposal.status === 'proposed' && (
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => setConfirmEvolution(proposal)}
                        disabled={busy !== '' || !evolution?.enabled}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-neon-lime/40 px-2.5 py-1.5 text-xs font-semibold text-neon-lime transition hover:bg-neon-lime/10 disabled:opacity-40"
                      >
                        <Check className="h-3.5 w-3.5" aria-hidden="true" /> Appliquer
                      </button>
                      <button
                        type="button"
                        onClick={() => void rejectEvolution(proposal)}
                        disabled={busy !== ''}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-line px-2.5 py-1.5 text-xs text-ink-dim transition hover:text-ink disabled:opacity-40"
                      >
                        <X className="h-3.5 w-3.5" aria-hidden="true" /> Refuser
                      </button>
                    </div>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="rounded-2xl border border-line bg-panel p-5">
        <h2 className="mb-1 flex items-center gap-2 text-sm font-semibold">
          <RotateCcw className="h-4 w-4 text-neon" aria-hidden="true" /> Évolutions appliquées et mesures
        </h2>
        <p className="mb-3 text-sm text-ink-dim">
          Chaque évolution appliquée est mesurée sur les exécutions suivantes. Si la réussite baisse ou si le coût monte anormalement, une proposition de retrait est créée. Le retrait reste possible ici.
        </p>
        {appliedRows.length === 0 ? (
          <p className="text-sm text-ink-dim">Aucune évolution appliquée.</p>
        ) : (
          <ul className="space-y-2">
            {appliedRows.map((row) => (
              <li key={row.id} className="rounded-xl border border-line bg-panel-2 p-3">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold">{row.title}</p>
                    <p className="mt-1 text-xs text-ink-dim">{measurementText(row)}</p>
                    <p className="mt-1 font-mono text-[10px] text-ink-dim">
                      Appliquée le {formatDate(row.appliedAt || row.createdAt)}
                      {row.rolledBackAt ? ` · retirée le ${formatDate(row.rolledBackAt)}` : ''}
                    </p>
                  </div>
                  {!row.rolledBackAt && Boolean(row.before?.rollback) && (
                    <button
                      type="button"
                      onClick={() => setConfirmRollback(row)}
                      disabled={busy !== ''}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-amber-400/40 px-2.5 py-1.5 text-xs font-semibold text-amber-200 transition hover:bg-amber-400/10 disabled:opacity-40"
                    >
                      <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" /> Retirer
                    </button>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      <ConfirmDialog
        open={Boolean(confirmRollback)}
        title="Retirer cette évolution ?"
        message={confirmRollback ? `${confirmRollback.title}\n\nL’action inverse sera appliquée : réglage précédent restauré, compétence ou commande remise dans son état antérieur.` : ''}
        confirmLabel="Retirer l’évolution"
        busy={Boolean(confirmRollback && busy === `rollback-${confirmRollback.id}`)}
        onConfirm={() => {
          if (confirmRollback) void rollbackEvolution(confirmRollback);
        }}
        onCancel={() => {
          if (!busy) setConfirmRollback(null);
        }}
      />
      <ConfirmDialog
        open={Boolean(confirmProposal)}
        title="Approuver cette proposition ?"
        message={confirmProposal ? `${confirmProposal.title}\n\n${actionText(confirmProposal)}` : ''}
        confirmLabel="Approuver et exécuter"
        busy={Boolean(confirmProposal && busy === `approve-${confirmProposal.id}`)}
        onConfirm={() => {
          if (confirmProposal) void approveProposal(confirmProposal);
        }}
        onCancel={() => {
          if (!busy) setConfirmProposal(null);
        }}
      />
      <ConfirmDialog
        open={Boolean(confirmEvolution)}
        title="Appliquer cette proposition d’auto-évolution ?"
        message={confirmEvolution ? `${confirmEvolution.title}\n\n${confirmEvolution.reason}` : ''}
        confirmLabel="Appliquer"
        busy={Boolean(confirmEvolution && busy === `apply-${confirmEvolution.id}`)}
        onConfirm={() => {
          if (confirmEvolution) void applyEvolution(confirmEvolution);
        }}
        onCancel={() => {
          if (!busy) setConfirmEvolution(null);
        }}
      />
    </div>
  );
}
