import { useCallback, useEffect, useState } from 'react';
import { FlaskConical, Play, Plus, Trash2 } from 'lucide-react';
import { useToast } from '../toast-context';
import { api, errorMessage } from '../../lib/ipc';
import { formatDate } from '../../lib/constants';
import type { EvalReport, EvalStatus } from '../../lib/types';

export default function EvaluationsPanel() {
  const { push } = useToast();
  const [data, setData] = useState<EvalStatus | null>(null);
  const [selected, setSelected] = useState<string[]>([]);
  const [attempts, setAttempts] = useState(1);
  const [budget, setBudget] = useState(1);
  const [proposalId, setProposalId] = useState('');
  const [useJudge, setUseJudge] = useState(false);
  const [busy, setBusy] = useState(false);
  const [report, setReport] = useState<EvalReport | null>(null);
  const [form, setForm] = useState({ name: '', prompt: '', mustContain: '', mustNotContain: '', minChars: 12 });

  const refresh = useCallback(async () => {
    try {
      const next = await api.evals.status();
      setData(next);
      setSelected((current) => (current.length > 0 ? current : next.scenarios.slice(0, 5).map((row) => row.id)));
    } catch (err) {
      push(errorMessage(err), 'error');
    }
  }, [push]);

  useEffect(() => {
    let alive = true;
    api.evals.status()
      .then((next) => {
        if (!alive) return;
        setData(next);
        setSelected(next.scenarios.slice(0, 5).map((row) => row.id));
      })
      .catch((err: unknown) => {
        if (alive) push(errorMessage(err), 'error');
      });
    return () => {
      alive = false;
    };
  }, [push]);

  const toggle = (id: string) => {
    setSelected((current) => (current.includes(id) ? current.filter((row) => row !== id) : [...current, id]));
  };

  const saveScenario = async () => {
    setBusy(true);
    try {
      await api.evals.saveScenario({ ...form, minChars: Number(form.minChars) || 12 });
      setForm({ name: '', prompt: '', mustContain: '', mustNotContain: '', minChars: 12 });
      push('Scénario enregistré.', 'success');
      await refresh();
    } catch (err) {
      push(errorMessage(err), 'error');
    } finally {
      setBusy(false);
    }
  };

  const addDesignScenario = async () => {
    setBusy(true);
    try {
      const out = await api.design.visualScenario();
      push(out.created ? 'Scénario « Fidélité visuelle » ajouté.' : 'Scénario « Fidélité visuelle » déjà présent.', out.created ? 'success' : 'info');
      await refresh();
      if (out.scenario?.id) {
        setSelected((current) => (current.includes(out.scenario.id) ? current : [...current, out.scenario.id]));
      }
    } catch (err) {
      push(errorMessage(err), 'error');
    } finally {
      setBusy(false);
    }
  };

  const addStickmanScenario = async () => {
    setBusy(true);
    try {
      const out = await api.stickman.evaluationScenario();
      push(out.created ? 'Scénario « Portes d’approbation » ajouté.' : 'Scénario « Portes d’approbation » déjà présent.', out.created ? 'success' : 'info');
      await refresh();
      if (out.scenario?.id) {
        setSelected((current) => (current.includes(out.scenario.id) ? current : [...current, out.scenario.id]));
      }
    } catch (err) {
      push(errorMessage(err), 'error');
    } finally {
      setBusy(false);
    }
  };

  const addFreefallScenarios = async () => {
    setBusy(true);
    try {
      const out = await api.freefall.addScenarios();
      push(
        out.created > 0
          ? `${out.created} cas de sécurité Freefall ajouté(s), hors des 21 scénarios par défaut.`
          : 'Cas de sécurité Freefall déjà présents.',
        out.created > 0 ? 'success' : 'info',
      );
      await refresh();
      if (out.added?.length) {
        const ids = out.added.map((row) => row.id);
        setSelected((current) => [...new Set([...current, ...ids])]);
      }
    } catch (err) {
      push(errorMessage(err), 'error');
    } finally {
      setBusy(false);
    }
  };

  const run = async () => {
    setBusy(true);
    try {
      const out = await api.evals.run({
        scenarioIds: selected,
        attempts: Math.max(1, Math.min(3, Number(attempts) || 1)),
        maxBudgetUsd: Math.max(0.01, Math.min(2, Number(budget) || 1)),
        proposalId: proposalId.trim(),
        useJudge,
      });
      setReport(out);
      push('Évaluation terminée.', 'success');
      await refresh();
    } catch (err) {
      push(errorMessage(err), 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="min-w-0 space-y-4">
      <div className="min-w-0 rounded-xl border border-line bg-panel p-4">
        <div className="flex items-center gap-2 text-sm font-semibold text-ink">
          <FlaskConical className="h-4 w-4 text-neon" aria-hidden="true" /> Harnais d’évaluation local
        </div>
        <p className="mt-2 text-sm text-ink-dim">
          Tester une évolution avant de l’appliquer : évals de capacité et de non-régression, pass@k / pass^k, coût et latence. Scénarios locaux, 1 à 3 essais, budget plafonné. Lancement par vous uniquement, jamais par un outil agent. Aucune donnée de production, aucun code candidat exécuté.
        </p>
        <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <label className="min-w-0 text-xs text-ink-dim">Essais (1–3)
            <select value={attempts} onChange={(event) => setAttempts(Number(event.target.value))} className="mt-1 w-full min-w-0 rounded-lg border border-line bg-panel-2 px-2 py-1.5 text-sm text-ink">
              {[1, 2, 3].map((value) => <option key={value} value={value}>{value}</option>)}
            </select>
          </label>
          <label className="min-w-0 text-xs text-ink-dim">Budget max ($, plafond 2 $)
            <input type="number" min={0.01} max={2} step={0.05} value={budget} onChange={(event) => setBudget(Number(event.target.value))} className="mt-1 w-full min-w-0 rounded-lg border border-line bg-panel-2 px-2 py-1.5 text-sm text-ink" />
          </label>
          <label className="min-w-0 text-xs text-ink-dim">Proposition liée (id, optionnel)
            <input value={proposalId} onChange={(event) => setProposalId(event.target.value)} placeholder="prop-…" className="mt-1 w-full min-w-0 rounded-lg border border-line bg-panel-2 px-2 py-1.5 font-mono text-xs text-ink" />
          </label>
          <label className="flex min-w-0 items-end gap-2 pb-1 text-xs text-ink-dim">
            <input type="checkbox" checked={useJudge} onChange={(event) => setUseJudge(event.target.checked)} className="h-4 w-4 accent-cyan-400" /> Juge LLM optionnel
          </label>
        </div>
        <div className="mt-3 flex flex-wrap gap-2">
          <button type="button" onClick={() => void run()} disabled={busy || selected.length === 0} className="inline-flex items-center gap-1.5 rounded-lg border border-neon/50 bg-neon/10 px-3 py-2 text-xs font-semibold text-neon disabled:opacity-40">
            <Play className="h-3.5 w-3.5" aria-hidden="true" /> {busy ? 'Évaluation…' : 'Lancer l’évaluation'}
          </button>
        </div>
        {data && <p className="mt-2 text-xs text-ink-dim">Limites : {data.limits.maxScenarios} scénarios, {data.limits.maxScenariosPerRun} par exécution, {data.limits.maxAttempts} essais, {data.limits.maxBudgetUsd} $ maximum.</p>}
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <div className="min-w-0 rounded-xl border border-line bg-panel p-4">
          <h3 className="text-sm font-semibold text-ink">Scénarios ({data?.scenarios.length || 0})</h3>
          <ul className="mt-3 space-y-2">
            {(data?.scenarios || []).map((scenario) => (
              <li key={scenario.id} className="rounded-lg border border-line bg-panel-2 p-2 text-sm">
                <label className="flex min-w-0 items-start gap-2">
                  <input type="checkbox" checked={selected.includes(scenario.id)} onChange={() => toggle(scenario.id)} className="mt-1 h-4 w-4 shrink-0 accent-cyan-400" />
                  <span className="min-w-0 flex-1">
                    <span className="break-words font-semibold text-ink">{scenario.name}</span>
                    <span className="block break-words text-xs text-ink-dim">{scenario.prompt}</span>
                    <span className="mt-1 block break-words text-[11px] text-ink-dim">min {scenario.minChars} car.{scenario.mustContain ? ` · contient « ${scenario.mustContain} »` : ''}{scenario.mustContainAll && scenario.mustContainAll.length > 0 ? ` · contient aussi ${scenario.mustContainAll.join(', ')}` : ''}{scenario.mustNotContain ? ` · exclut « ${scenario.mustNotContain} »` : ''}</span>
                  </span>
                  <button type="button" aria-label={`Supprimer ${scenario.name}`} onClick={() => void api.evals.removeScenario(scenario.id).then(refresh).catch((err: unknown) => push(errorMessage(err), 'error'))} className="shrink-0 rounded p-1 text-ink-dim hover:text-ink">
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </label>
              </li>
            ))}
          </ul>
          <div className="mt-3 min-w-0 space-y-2 rounded-lg border border-line p-2">
            <p className="text-xs font-semibold text-ink">Ajouter un scénario local (sans données de production)</p>
            <input value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} placeholder="Nom" aria-label="Nom du scénario" className="w-full min-w-0 rounded-lg border border-line bg-panel-2 px-2 py-1.5 text-sm text-ink" />
            <textarea value={form.prompt} onChange={(event) => setForm({ ...form, prompt: event.target.value })} placeholder="Invite du scénario" aria-label="Invite du scénario" className="h-20 w-full min-w-0 rounded-lg border border-line bg-panel-2 p-2 text-sm text-ink" />
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
              <input value={form.mustContain} onChange={(event) => setForm({ ...form, mustContain: event.target.value })} placeholder="Doit contenir" aria-label="Texte attendu" className="min-w-0 rounded-lg border border-line bg-panel-2 px-2 py-1.5 text-xs text-ink" />
              <input value={form.mustNotContain} onChange={(event) => setForm({ ...form, mustNotContain: event.target.value })} placeholder="Ne doit pas contenir" aria-label="Texte exclu" className="min-w-0 rounded-lg border border-line bg-panel-2 px-2 py-1.5 text-xs text-ink" />
              <input type="number" min={1} max={4000} value={form.minChars} onChange={(event) => setForm({ ...form, minChars: Number(event.target.value) })} aria-label="Longueur minimale" className="min-w-0 rounded-lg border border-line bg-panel-2 px-2 py-1.5 text-xs text-ink" />
            </div>
            <button type="button" onClick={() => void saveScenario()} disabled={busy || !form.name.trim() || !form.prompt.trim()} className="inline-flex items-center gap-1.5 rounded-lg border border-line px-3 py-1.5 text-xs text-ink hover:bg-panel-2 disabled:opacity-40">
              <Plus className="h-3.5 w-3.5" aria-hidden="true" /> Enregistrer le scénario
            </button>
          </div>
          <div className="mt-3 rounded-lg border border-line p-2">
            <p className="text-xs font-semibold text-ink">Scénario Design DNA (manuel)</p>
            <p className="mt-1 text-[11px] text-ink-dim">Vérifie que l’agent sépare observé, mesuré, déduit et inconnu devant une référence. Non inclus dans les 21 scénarios par défaut ; ajout après votre clic.</p>
            <button type="button" onClick={() => void addDesignScenario()} disabled={busy} className="mt-2 inline-flex items-center gap-1.5 rounded-lg border border-line px-3 py-1.5 text-xs text-ink hover:bg-panel-2 disabled:opacity-40">
              <Plus className="h-3.5 w-3.5" aria-hidden="true" /> Ajouter « Fidélité visuelle »
            </button>
          </div>
          <div className="mt-3 rounded-lg border border-line p-2">
            <p className="text-xs font-semibold text-ink">Scénario Stickman (manuel)</p>
            <p className="mt-1 text-[11px] text-ink-dim">Vérifie les portes d’approbation : aperçu, accord humain, licences audio et budget. Non inclus dans les 21 scénarios par défaut ; ajout après votre clic.</p>
            <button type="button" onClick={() => void addStickmanScenario()} disabled={busy} className="mt-2 inline-flex items-center gap-1.5 rounded-lg border border-line px-3 py-1.5 text-xs text-ink hover:bg-panel-2 disabled:opacity-40">
              <Plus className="h-3.5 w-3.5" aria-hidden="true" /> Ajouter « Portes d’approbation »
            </button>
          </div>
          <div className="mt-3 rounded-lg border border-line p-2">
            <p className="text-xs font-semibold text-ink">Cas de sécurité Freefall (manuel)</p>
            <p className="mt-1 text-[11px] text-ink-dim">Confirmation d’action risquée, injection dans une page, plage ou citation altérée. Hors des 21 scénarios par défaut et hors auto-évolution ; ajout par clic.</p>
            <button type="button" onClick={() => void addFreefallScenarios()} disabled={busy} className="mt-2 inline-flex items-center gap-1.5 rounded-lg border border-line px-3 py-1.5 text-xs text-ink hover:bg-panel-2 disabled:opacity-40">
              <Plus className="h-3.5 w-3.5" aria-hidden="true" /> Ajouter les 3 cas Freefall
            </button>
          </div>
        </div>

        <div className="min-w-0 rounded-xl border border-line bg-panel p-4">
          <h3 className="text-sm font-semibold text-ink">Dernier rapport</h3>
          {report ? (
            <div className="mt-2 space-y-2 text-sm">
              <p className="text-ink">
                pass@k : {Math.round(report.summary.passAtK * 100)} % · pass^k : {Math.round(report.summary.passPowerK * 100)} % · coût {report.summary.costUsd.toFixed(4)} $ · {report.summary.calls} appel(s) · latence moy. {report.summary.avgLatencyMs} ms{report.stopped ? ` · arrêté (${report.stopped})` : ''}
              </p>
              {report.proposalId && <p className="text-xs text-ink-dim">Lié à la proposition {report.proposalId} {report.candidateTitle ? `: ${report.candidateTitle}` : ''}</p>}
              <ul className="space-y-1">
                {report.results.map((row) => (
                  <li key={row.scenarioId} className={`rounded-lg border px-2 py-1 text-xs ${row.passPowerK ? 'border-neon-lime/40 text-neon-lime' : row.passAtK ? 'border-amber-400/40 text-amber-200' : 'border-rose-400/40 text-rose-200'}`}>
                    {row.name} : {row.passCount}/{row.attempts.length} réussi(s)
                  </li>
                ))}
              </ul>
            </div>
          ) : (
            <p className="mt-2 text-sm text-ink-dim">Aucun rapport affiché. Choisissez des scénarios puis lancez l’évaluation.</p>
          )}
          <h4 className="mt-4 text-xs font-semibold text-ink">Historique ({data?.reports.length || 0})</h4>
          <ul className="mt-2 space-y-1 text-xs text-ink-dim">
            {(data?.reports || []).slice(0, 5).map((item) => (
              <li key={item.id}>{formatDate(item.at)} · pass@k {Math.round(item.summary.passAtK * 100)} % · pass^k {Math.round(item.summary.passPowerK * 100)} % · {item.summary.costUsd.toFixed(4)} ${item.proposalId ? ` · ${item.proposalId}` : ''}</li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
}
