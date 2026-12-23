export type GoalStatus = 'en_cours' | 'atteint' | 'en_retard' | 'abandonne';
export type RoleStatus = 'actif' | 'inactif';

export interface GoalRole {
  id: string;
  name: string;
  mission: string;
  responsibilities: string;
  status: RoleStatus;
  source: 'goals-roles';
  createdAt: string;
  updatedAt: string;
}

export interface GoalItem {
  id: string;
  title: string;
  description: string;
  ownerRoleId: string;
  metric: string;
  target: string;
  current: string;
  status: GoalStatus;
  dueDate: string;
  source: 'goals-roles';
  createdAt: string;
  updatedAt: string;
}

export interface GoalsRolesList {
  source: 'goals-roles';
  storage: 'artifact';
  goals: GoalItem[];
  roles: GoalRole[];
  total: { goals: number; roles: number };
  counts: { goals: Record<GoalStatus, number>; roles: Record<RoleStatus, number> };
  limits: { maxGoals: number; maxRoles: number };
}
