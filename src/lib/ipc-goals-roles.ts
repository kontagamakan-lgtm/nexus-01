import type { GoalItem, GoalRole, GoalsRolesList } from './types-goals-roles';

type Envelope<T> = { ok: true; data: T } | { ok: false; error: { code: string; message: string } };

export interface GoalsRolesBridge {
  goalsRoles: {
    list: () => Promise<Envelope<GoalsRolesList>>;
    saveGoal: (payload: Record<string, unknown>) => Promise<Envelope<GoalItem>>;
    deleteGoal: (id: string) => Promise<Envelope<{ deleted: boolean; id: string }>>;
    saveRole: (payload: Record<string, unknown>) => Promise<Envelope<GoalRole>>;
    deleteRole: (id: string) => Promise<Envelope<{ deleted: boolean; id: string }>>;
  };
}

export function createGoalsRolesApi(
  bridge: () => GoalsRolesBridge,
  unwrap: <T>(pending: Promise<Envelope<T>>) => Promise<T>,
) {
  return {
    goalsRoles: {
      list: () => unwrap(bridge().goalsRoles.list()),
      saveGoal: (payload: Record<string, unknown>) => unwrap(bridge().goalsRoles.saveGoal(payload)),
      deleteGoal: (id: string) => unwrap(bridge().goalsRoles.deleteGoal(id)),
      saveRole: (payload: Record<string, unknown>) => unwrap(bridge().goalsRoles.saveRole(payload)),
      deleteRole: (id: string) => unwrap(bridge().goalsRoles.deleteRole(id)),
    },
  };
}
