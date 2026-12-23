import { useCallback, useEffect, useState } from 'react';
import { Target, Trash2, Users } from 'lucide-react';
import { useToast } from '../toast-context';
import { api, errorMessage } from '../../lib/ipc';
import { formatDate } from '../../lib/constants';
import type { GoalItem, GoalRole, GoalsRolesList, GoalStatus, RoleStatus } from '../../lib/types-goals-roles';

const GOAL_STATUS_LABELS: Record<GoalStatus, string> = {
  en_cours: 'En cours',
  atteint: 'Atteint',
  en_retard: 'En retard',
  abandonne: 'Abandonné',
};

const ROLE_STATUS_LABELS: Record<RoleStatus, string> = {
  actif: 'Actif',
  inactif: 'Inactif',
};

const GOAL_STATUSES: GoalStatus[] = ['en_cours', 'atteint', 'en_retard', 'abandonne'];
const ROLE_STATUSES: RoleStatus[] = ['actif', 'inactif'];

const EMPTY_ROLE = { name: '', mission: '', responsibilities: '', status: 'actif' as RoleStatus };
const EMPTY_GOAL = {
  title: '',
  description: '',
  ownerRoleId: '',
  metric: '',
  target: '',
  current: '',
  status: 'en_cours' as GoalStatus,
  dueDate: '',
};

export default function GoalsRolesPanel() {
  const { push } = useToast();
  const [data, setData] = useState<GoalsRolesList | null>(null);
  const [roleForm, setRoleForm] = useState(EMPTY_ROLE);
  const [goalForm, setGoalForm] = useState(EMPTY_GOAL);
  const [busy, setBusy] = useState('');
  const [message, setMessage] = useState('');

  const load = useCallback(async () => {
    try {
      setData(await api.goalsRoles.list());
    } catch (err) {
      push(errorMessage(err), 'error');
    }
  }, [push]);

  useEffect(() => {
    let alive = true;
    api.goalsRoles.list()
      .then((next) => {
        if (alive) setData(next);
      })
      .catch((err: unknown) => {
        if (alive) push(errorMessage(err), 'error');
      });
    return () => {
      alive = false;
    };
  }, [push]);

  const createRole = async () => {
    setBusy('role');
    try {
      const saved = await api.goalsRoles.saveRole({ ...roleForm });
      setMessage(`Rôle enregistré : ${saved.name}.`);
      setRoleForm(EMPTY_ROLE);
      await load();
    } catch (err) {
      push(errorMessage(err), 'error');
    } finally {
      setBusy('');
    }
  };

  const createGoal = async () => {
    setBusy('goal');
    try {
      const saved = await api.goalsRoles.saveGoal({ ...goalForm });
      setMessage(`Objectif enregistré : ${saved.title}.`);
      setGoalForm(EMPTY_GOAL);
      await load();
    } catch (err) {
      push(errorMessage(err), 'error');
    } finally {
      setBusy('');
    }
  };

  const updateGoalStatus = async (goal: GoalItem, status: GoalStatus) => {
    setBusy(`goal-${goal.id}`);
    try {
      await api.goalsRoles.saveGoal({ ...goal, status });
      setMessage(`Statut de l’objectif mis à jour : ${GOAL_STATUS_LABELS[status]}.`);
      await load();
    } catch (err) {
      push(errorMessage(err), 'error');
    } finally {
      setBusy('');
    }
  };

  const removeGoal = async (goal: GoalItem) => {
    setBusy(`goal-${goal.id}`);
    try {
      await api.goalsRoles.deleteGoal(goal.id);
      setMessage(`Objectif supprimé : ${goal.title}.`);
      await load();
    } catch (err) {
      push(errorMessage(err), 'error');
    } finally {
      setBusy('');
    }
  };

  const updateRoleStatus = async (role: GoalRole, status: RoleStatus) => {
    setBusy(`role-${role.id}`);
    try {
      await api.goalsRoles.saveRole({ ...role, status });
      setMessage(`Statut du rôle mis à jour : ${ROLE_STATUS_LABELS[status]}.`);
      await load();
    } catch (err) {
      push(errorMessage(err), 'error');
    } finally {
      setBusy('');
    }
  };

  const removeRole = async (role: GoalRole) => {
    setBusy(`role-${role.id}`);
    try {
      await api.goalsRoles.deleteRole(role.id);
      setMessage(`Rôle supprimé : ${role.name}.`);
      await load();
    } catch (err) {
      push(errorMessage(err), 'error');
    } finally {
      setBusy('');
    }
  };

  const roleName = (id: string) => data?.roles.find((role) => role.id === id)?.name || '';

  return (
    <div className="rounded-xl border border-line bg-panel p-4">
      <div className="flex items-center gap-2 text-sm font-semibold text-ink">
        <Target className="h-4 w-4 text-neon" aria-hidden="true" /> Objectifs et rôles ({data?.total.goals ?? 0} objectif(s), {data?.total.roles ?? 0} rôle(s))
      </div>
      <p className="mt-2 text-xs text-ink-dim">
        Suivez vos objectifs et les rôles qui en sont responsables. Stockage local dans les artefacts chiffrés existants. Source distincte de l’auto-évolution : aucun nouvel outil agent, aucun onglet et aucune action automatique.
      </p>
      {message && <p role="status" className="mt-2 text-xs text-neon">{message}</p>}

      <div className="mt-4 grid grid-cols-1 gap-3 lg:grid-cols-2">
        <div className="min-w-0 space-y-2 rounded-lg border border-line p-3">
          <p className="flex items-center gap-1.5 text-xs font-semibold text-ink"><Users className="h-3.5 w-3.5" aria-hidden="true" /> Nouveau rôle</p>
          <label className="block text-xs text-ink-dim">Nom du rôle
            <input value={roleForm.name} onChange={(event) => setRoleForm({ ...roleForm, name: event.target.value })} aria-label="Nom du rôle" className="mt-1 w-full min-w-0 rounded-lg border border-line bg-panel-2 px-2 py-1.5 text-sm text-ink" />
          </label>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            <label className="min-w-0 text-xs text-ink-dim">Statut du rôle
              <select value={roleForm.status} onChange={(event) => setRoleForm({ ...roleForm, status: event.target.value as RoleStatus })} aria-label="Statut du nouveau rôle" className="mt-1 w-full min-w-0 rounded-lg border border-line bg-panel-2 px-2 py-1.5 text-sm text-ink">
                {ROLE_STATUSES.map((value) => <option key={value} value={value}>{ROLE_STATUS_LABELS[value]}</option>)}
              </select>
            </label>
            <label className="min-w-0 text-xs text-ink-dim">Mission
              <input value={roleForm.mission} onChange={(event) => setRoleForm({ ...roleForm, mission: event.target.value })} aria-label="Mission du rôle" className="mt-1 w-full min-w-0 rounded-lg border border-line bg-panel-2 px-2 py-1.5 text-sm text-ink" />
            </label>
          </div>
          <label className="block text-xs text-ink-dim">Responsabilités
            <textarea value={roleForm.responsibilities} onChange={(event) => setRoleForm({ ...roleForm, responsibilities: event.target.value })} rows={2} aria-label="Responsabilités du rôle" className="mt-1 w-full min-w-0 rounded-lg border border-line bg-panel-2 p-2 text-xs text-ink" />
          </label>
          <button type="button" onClick={() => void createRole()} disabled={Boolean(busy) || !roleForm.name.trim()} className="inline-flex items-center gap-1.5 rounded-lg border border-neon/50 bg-neon/10 px-3 py-1.5 text-xs font-semibold text-neon disabled:opacity-40">
            Créer le rôle
          </button>
        </div>

        <div className="min-w-0 space-y-2 rounded-lg border border-line p-3">
          <p className="flex items-center gap-1.5 text-xs font-semibold text-ink"><Target className="h-3.5 w-3.5" aria-hidden="true" /> Nouvel objectif</p>
          <label className="block text-xs text-ink-dim">Titre
            <input value={goalForm.title} onChange={(event) => setGoalForm({ ...goalForm, title: event.target.value })} aria-label="Titre de l’objectif" className="mt-1 w-full min-w-0 rounded-lg border border-line bg-panel-2 px-2 py-1.5 text-sm text-ink" />
          </label>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            <label className="min-w-0 text-xs text-ink-dim">Rôle responsable
              <select value={goalForm.ownerRoleId} onChange={(event) => setGoalForm({ ...goalForm, ownerRoleId: event.target.value })} aria-label="Rôle responsable de l’objectif" className="mt-1 w-full min-w-0 rounded-lg border border-line bg-panel-2 px-2 py-1.5 text-sm text-ink">
                <option value="">Aucun rôle</option>
                {(data?.roles || []).map((role) => <option key={role.id} value={role.id}>{role.name}</option>)}
              </select>
            </label>
            <label className="min-w-0 text-xs text-ink-dim">Statut
              <select value={goalForm.status} onChange={(event) => setGoalForm({ ...goalForm, status: event.target.value as GoalStatus })} aria-label="Statut du nouvel objectif" className="mt-1 w-full min-w-0 rounded-lg border border-line bg-panel-2 px-2 py-1.5 text-sm text-ink">
                {GOAL_STATUSES.map((value) => <option key={value} value={value}>{GOAL_STATUS_LABELS[value]}</option>)}
              </select>
            </label>
            <label className="min-w-0 text-xs text-ink-dim">Indicateur
              <input value={goalForm.metric} onChange={(event) => setGoalForm({ ...goalForm, metric: event.target.value })} aria-label="Indicateur de l’objectif" className="mt-1 w-full min-w-0 rounded-lg border border-line bg-panel-2 px-2 py-1.5 text-sm text-ink" />
            </label>
            <label className="min-w-0 text-xs text-ink-dim">Échéance
              <input type="date" value={goalForm.dueDate} onChange={(event) => setGoalForm({ ...goalForm, dueDate: event.target.value })} aria-label="Échéance de l’objectif" className="mt-1 w-full min-w-0 rounded-lg border border-line bg-panel-2 px-2 py-1.5 text-sm text-ink" />
            </label>
            <label className="min-w-0 text-xs text-ink-dim">Cible
              <input value={goalForm.target} onChange={(event) => setGoalForm({ ...goalForm, target: event.target.value })} aria-label="Cible de l’objectif" className="mt-1 w-full min-w-0 rounded-lg border border-line bg-panel-2 px-2 py-1.5 text-sm text-ink" />
            </label>
            <label className="min-w-0 text-xs text-ink-dim">Valeur actuelle
              <input value={goalForm.current} onChange={(event) => setGoalForm({ ...goalForm, current: event.target.value })} aria-label="Valeur actuelle de l’objectif" className="mt-1 w-full min-w-0 rounded-lg border border-line bg-panel-2 px-2 py-1.5 text-sm text-ink" />
            </label>
          </div>
          <label className="block text-xs text-ink-dim">Description
            <textarea value={goalForm.description} onChange={(event) => setGoalForm({ ...goalForm, description: event.target.value })} rows={2} aria-label="Description de l’objectif" className="mt-1 w-full min-w-0 rounded-lg border border-line bg-panel-2 p-2 text-xs text-ink" />
          </label>
          <button type="button" onClick={() => void createGoal()} disabled={Boolean(busy) || !goalForm.title.trim()} className="inline-flex items-center gap-1.5 rounded-lg border border-neon/50 bg-neon/10 px-3 py-1.5 text-xs font-semibold text-neon disabled:opacity-40">
            Créer l’objectif
          </button>
        </div>
      </div>

      <div className="mt-4 grid grid-cols-1 gap-3 lg:grid-cols-2">
        <div className="min-w-0 space-y-2">
          <p className="text-xs font-semibold text-ink">Objectifs ({data?.total.goals ?? 0})</p>
          {data?.goals?.length ? data.goals.map((goal) => (
            <article key={goal.id} className="rounded-lg border border-line bg-panel-2 p-3 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="font-semibold text-ink">{goal.title}</p>
                <button type="button" onClick={() => void removeGoal(goal)} disabled={Boolean(busy)} aria-label={`Supprimer l’objectif ${goal.title}`} className="inline-flex items-center gap-1 rounded border border-line px-2 py-0.5 text-[11px] text-ink-dim hover:bg-panel disabled:opacity-40">
                  <Trash2 className="h-3 w-3" aria-hidden="true" /> Supprimer
                </button>
              </div>
              {goal.description && <p className="mt-1 whitespace-pre-wrap text-ink-dim">{goal.description}</p>}
              <p className="mt-1 text-ink-dim">
                {roleName(goal.ownerRoleId) ? `Rôle : ${roleName(goal.ownerRoleId)}. ` : 'Sans rôle. '}
                {goal.metric ? `Indicateur : ${goal.metric}. ` : ''}{goal.current || goal.target ? `Actuel : ${goal.current || '-'} / cible : ${goal.target || '-'}. ` : ''}
                {goal.dueDate ? `Échéance : ${goal.dueDate}.` : ''}
              </p>
              <div className="mt-2 flex flex-wrap items-center gap-2">
                <label className="text-[11px] text-ink-dim">Statut
                  <select value={goal.status} onChange={(event) => void updateGoalStatus(goal, event.target.value as GoalStatus)} disabled={Boolean(busy)} aria-label={`Statut de l’objectif ${goal.title}`} className="ml-1 rounded border border-line bg-panel px-1.5 py-0.5 text-[11px] text-ink">
                    {GOAL_STATUSES.map((value) => <option key={value} value={value}>{GOAL_STATUS_LABELS[value]}</option>)}
                  </select>
                </label>
                <span className="rounded border border-line px-1.5 py-0.5 text-[10px] text-ink-dim">Artefact chiffré · {goal.source}</span>
              </div>
              <p className="mt-2 font-mono text-[10px] text-ink-dim">{formatDate(goal.updatedAt)} · {goal.id}</p>
            </article>
          )) : (
            <p className="text-sm text-ink-dim">Aucun objectif enregistré.</p>
          )}
        </div>

        <div className="min-w-0 space-y-2">
          <p className="text-xs font-semibold text-ink">Rôles ({data?.total.roles ?? 0})</p>
          {data?.roles?.length ? data.roles.map((role) => (
            <article key={role.id} className="rounded-lg border border-line bg-panel-2 p-3 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="font-semibold text-ink">{role.name}</p>
                <button type="button" onClick={() => void removeRole(role)} disabled={Boolean(busy)} aria-label={`Supprimer le rôle ${role.name}`} className="inline-flex items-center gap-1 rounded border border-line px-2 py-0.5 text-[11px] text-ink-dim hover:bg-panel disabled:opacity-40">
                  <Trash2 className="h-3 w-3" aria-hidden="true" /> Supprimer
                </button>
              </div>
              {role.mission && <p className="mt-1 text-ink-dim">Mission : {role.mission}</p>}
              {role.responsibilities && <p className="mt-1 whitespace-pre-wrap text-ink-dim">Responsabilités : {role.responsibilities}</p>}
              <div className="mt-2 flex flex-wrap items-center gap-2">
                <label className="text-[11px] text-ink-dim">Statut
                  <select value={role.status} onChange={(event) => void updateRoleStatus(role, event.target.value as RoleStatus)} disabled={Boolean(busy)} aria-label={`Statut du rôle ${role.name}`} className="ml-1 rounded border border-line bg-panel px-1.5 py-0.5 text-[11px] text-ink">
                    {ROLE_STATUSES.map((value) => <option key={value} value={value}>{ROLE_STATUS_LABELS[value]}</option>)}
                  </select>
                </label>
                <span className="rounded border border-line px-1.5 py-0.5 text-[10px] text-ink-dim">Artefact chiffré · {role.source}</span>
              </div>
              <p className="mt-2 font-mono text-[10px] text-ink-dim">{formatDate(role.updatedAt)} · {role.id}</p>
            </article>
          )) : (
            <p className="text-sm text-ink-dim">Aucun rôle enregistré.</p>
          )}
        </div>
      </div>
    </div>
  );
}
