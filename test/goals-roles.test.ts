// @vitest-environment jsdom
/* eslint-disable @typescript-eslint/no-explicit-any */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { act, createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import ToastProvider from '../src/components/Toast';
import ReviewPanel from '../src/components/agent/ReviewPanel';
import { installUiBridge, type UiBridge } from './helpers/ui-bridge';

const require = createRequire(import.meta.url);
const goalsRoles = require('../electron/goals-roles.cjs') as any;
const artifacts = require('../electron/artifacts.cjs') as any;
const audit = require('../electron/audit.cjs') as any;
const evolution = require('../electron/evolution.cjs') as any;
const capabilities = require('../electron/capabilities.cjs') as any;
const evals = require('../electron/evals.cjs') as any;
const { registerDecepticon } = require('../electron/ipc-decepticon.cjs') as any;

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const ROOT = path.resolve(__dirname, '..');
const echoCrypto = {
  encrypt: async (value: string) => value,
  decrypt: async (value: string) => value,
};

let dataDir = '';
let rootDir = '';
let bridge: UiBridge | null = null;
let root: Root | null = null;
let container: HTMLDivElement | null = null;

beforeEach(async () => {
  dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'nexus-goals-data-'));
  rootDir = fs.mkdtempSync(path.join(os.tmpdir(), 'nexus-goals-root-'));
  await artifacts.init({ dir: dataDir, encrypt: echoCrypto.encrypt, decrypt: echoCrypto.decrypt });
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
  bridge = null;
  artifacts.reset();
  for (const dir of [dataDir, rootDir]) {
    try {
      fs.rmSync(dir, { recursive: true, force: true });
    } catch {
      // Dossier déjà supprimé.
    }
  }
  vi.restoreAllMocks();
});

async function flush(ms = 20) {
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, ms));
  });
}

function setField(el: HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement, value: string) {
  const proto = el instanceof HTMLTextAreaElement
    ? HTMLTextAreaElement.prototype
    : el instanceof HTMLSelectElement
      ? HTMLSelectElement.prototype
      : HTMLInputElement.prototype;
  const setter = Object.getOwnPropertyDescriptor(proto, 'value')?.set;
  setter?.call(el, value);
  el.dispatchEvent(new Event('input', { bubbles: true }));
  el.dispatchEvent(new Event('change', { bubbles: true }));
}

describe('suivi local des objectifs et des rôles', () => {
  it('chiffre le stockage, masque les secrets et audite sans toucher à l’auto-évolution', () => {
    const role = goalsRoles.saveRole(dataDir, {
      name: 'Responsable SEO',
      mission: 'Faire connaître le site',
      responsibilities: 'Audits et contenus',
      status: 'actif',
    });
    expect(role.id).toMatch(/^rol-/);
    expect(role.source).toBe('goals-roles');

    const secret = 'sk-abcdefghijklmnopqrstuvwx1234';
    const goal = goalsRoles.saveGoal(dataDir, {
      title: 'Augmenter les visites utiles',
      description: `Plan de contenu\napi_key=${secret}`,
      ownerRoleId: role.id,
      metric: 'Visites utiles par mois',
      target: '1000',
      current: '250',
      status: 'en_cours',
      dueDate: '2027-01-31',
    });
    expect(goal.id).toMatch(/^obj-/);
    expect(goal.source).toBe('goals-roles');
    expect(JSON.stringify(goal)).not.toContain(secret);

    const raw = fs.readFileSync(goalsRoles.fileOf(dataDir), 'utf8');
    expect(raw.startsWith('NEXUSSEAL1:')).toBe(true);
    expect(raw).not.toContain(secret);
    expect(raw).not.toContain('Responsable SEO');
    const opened = JSON.parse(artifacts.readText(goalsRoles.fileOf(dataDir)));
    expect(opened.source).toBe('goals-roles');
    expect(opened.goals[0].title).toBe('Augmenter les visites utiles');

    const updatedRole = goalsRoles.saveRole(dataDir, { ...role, name: 'Responsable SEO senior', status: 'inactif' });
    expect(updatedRole.id).toBe(role.id);
    expect(updatedRole.createdAt).toBe(role.createdAt);
    const updatedGoal = goalsRoles.saveGoal(dataDir, { ...goal, status: 'atteint', current: '1000' });
    expect(updatedGoal.id).toBe(goal.id);
    expect(updatedGoal.createdAt).toBe(goal.createdAt);
    const listed = goalsRoles.list(dataDir);
    expect(listed.source).toBe('goals-roles');
    expect(listed.storage).toBe('artifact');
    expect(listed.goals).toHaveLength(1);
    expect(listed.roles).toHaveLength(1);
    expect(listed.counts.goals.atteint).toBe(1);
    expect(listed.counts.roles.inactif).toBe(1);
    const types = audit.listEvents(dataDir, 100).map((event: any) => event.type);
    expect(types).toEqual(expect.arrayContaining(['role_created', 'goal_created', 'role_updated', 'goal_updated']));
    expect(audit.verify(dataDir).ok).toBe(true);
  });

  it('valide les champs, protège un rôle lié et supprime proprement', () => {
    expect(() => goalsRoles.saveRole(dataDir, { name: '', mission: '', responsibilities: '' })).toThrow(/nom du rôle est obligatoire/);
    expect(() => goalsRoles.saveGoal(dataDir, { title: '' })).toThrow(/titre de l’objectif est obligatoire/);
    expect(() => goalsRoles.saveGoal(dataDir, { title: 'Date invalide', dueDate: '2027-02-30' })).toThrow(/Échéance invalide/);
    expect(() => goalsRoles.saveGoal(dataDir, { title: 'Date invalide', dueDate: '2027/01/31' })).toThrow(/Échéance invalide/);
    expect(() => goalsRoles.saveGoal(dataDir, { title: 'Rôle inconnu', ownerRoleId: 'rol-inconnu' })).toThrow(/Rôle responsable introuvable/);
    expect(() => goalsRoles.saveGoal(dataDir, { title: 'Statut invalide', status: 'fini' })).toThrow(/Statut d’objectif invalide/);

    const role = goalsRoles.saveRole(dataDir, { name: 'Chef de projet', mission: 'Organiser', responsibilities: 'Planning', status: 'actif' });
    const goal = goalsRoles.saveGoal(dataDir, { title: 'Livrer la version', ownerRoleId: role.id, status: 'en_cours' });
    expect(() => goalsRoles.deleteRole(dataDir, role.id)).toThrow(/lié à 1 objectif/);
    expect(goalsRoles.deleteGoal(dataDir, goal.id).deleted).toBe(true);
    expect(() => goalsRoles.deleteGoal(dataDir, goal.id)).toThrow(/Objectif introuvable/);
    expect(goalsRoles.deleteRole(dataDir, role.id).deleted).toBe(true);
    expect(goalsRoles.list(dataDir).total).toEqual({ goals: 0, roles: 0 });
    const types = audit.listEvents(dataDir, 100).map((event: any) => event.type);
    expect(types).toEqual(expect.arrayContaining(['goal_deleted', 'role_deleted']));
  });

  it('enregistre les canaux IPC et garde 62 outils, 12 onglets et 21 scénarios', async () => {
    const handlers = new Map<string, (payload?: any) => any>();
    registerDecepticon({
      handle: (channel: string, fn: (payload?: any) => any) => handlers.set(channel, fn),
      dataDir,
      store: { getSettings: () => ({ allowedRoot: rootDir }), saveSettings: () => {} },
      requests: null,
    });
    for (const channel of ['goals-roles:list', 'goals-roles:save-goal', 'goals-roles:delete-goal', 'goals-roles:save-role', 'goals-roles:delete-role']) {
      expect(handlers.has(channel), channel).toBe(true);
    }
    const role = await handlers.get('goals-roles:save-role')?.({ name: 'Rôle IPC', mission: 'Mission', status: 'actif' });
    expect(role.source).toBe('goals-roles');
    const goal = await handlers.get('goals-roles:save-goal')?.({ title: 'Objectif IPC', ownerRoleId: role.id, status: 'en_cours' });
    expect(goal.source).toBe('goals-roles');
    expect(handlers.get('goals-roles:list')?.().total).toEqual({ goals: 1, roles: 1 });
    expect(Object.keys(capabilities.CAPABILITIES)).toHaveLength(62);
    const agentSource = fs.readFileSync(path.join(ROOT, 'src', 'pages', 'Agent.tsx'), 'utf8');
    const tabsBlock = agentSource.slice(agentSource.indexOf('const TABS'), agentSource.indexOf('];', agentSource.indexOf('const TABS')));
    expect(tabsBlock.match(/\{ id: '/g) || []).toHaveLength(12);
    expect(evals.status(dataDir).scenarios).toHaveLength(21);
  });

  it('garde les objectifs et rôles distincts de l’auto-évolution', async () => {
    const role = goalsRoles.saveRole(dataDir, { name: 'Rôle durable', mission: 'Rester séparé', responsibilities: '', status: 'actif' });
    const goal = goalsRoles.saveGoal(dataDir, { title: 'Objectif durable', ownerRoleId: role.id, status: 'en_cours' });
    const before = fs.readFileSync(goalsRoles.fileOf(dataDir));
    const settings = {
      allowedRoot: rootDir,
      agentModel: 'modele-test',
      agentMaxSteps: 4,
      contextBudgetTokens: 2000,
      webEnabled: true,
      browserEnabled: true,
      browserAllowedDomains: '',
      shellEnabled: false,
      evolutionEnabled: true,
      evolutionMaxCyclesPerDay: 3,
      vaccineLoopEnabled: false,
      scopeGuardMode: 'observe',
    };
    await evolution.scan(dataDir, settings, {
      providers: 2,
      oldestBackupAgeDays: 1,
      runs: { total: 1, failed: 0, maxStepsStops: 0, budgetStops: 0 },
    }, { applySetting: async () => {} });
    expect(fs.readFileSync(goalsRoles.fileOf(dataDir)).equals(before)).toBe(true);
    expect(JSON.stringify(evolution.load(dataDir))).not.toContain(goal.title);
    expect(JSON.stringify(evolution.load(dataDir))).not.toContain(role.name);
    expect(goalsRoles.list(dataDir).goals[0].source).toBe('goals-roles');
    const evolutionSource = fs.readFileSync(path.join(ROOT, 'electron', 'evolution.cjs'), 'utf8');
    expect(evolutionSource).not.toContain('goals-roles');
  });

  it('affiche le panneau dans Revue et crée un objectif sans nouvel onglet', async () => {
    bridge = installUiBridge();
    const saveGoalMock = vi.fn(async (payload: Record<string, unknown>) => ({
      ok: true,
      data: {
        id: 'obj-new', ...payload, source: 'goals-roles',
        createdAt: '2026-12-23T10:00:00.000Z', updatedAt: '2026-12-23T10:00:00.000Z',
      },
    }));
    bridge.handlers['goalsRoles.saveGoal'] = saveGoalMock;
    bridge.install();
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
    act(() => {
      root?.render(createElement(ToastProvider, null, createElement(ReviewPanel)));
    });
    await flush(30);
    const text = document.body.textContent || '';
    expect(text).toContain('Objectifs et rôles (1 objectif(s), 1 rôle(s))');
    expect(text).toContain('Stockage local dans les artefacts chiffrés existants');
    expect(text).toContain('Source distincte de l’auto-évolution');
    expect(text).toContain('Augmenter les visites utiles');
    expect(text).toContain('Responsable SEO');
    const title = document.querySelector('input[aria-label="Titre de l’objectif"]') as HTMLInputElement;
    const owner = document.querySelector('select[aria-label="Rôle responsable de l’objectif"]') as HTMLSelectElement;
    expect(title).toBeTruthy();
    expect(owner).toBeTruthy();
    await act(async () => {
      setField(title, 'Lancer la refonte');
      setField(owner, 'rol-1');
    });
    const button = Array.from(document.querySelectorAll('button')).find((row) =>
      (row.textContent || '').includes('Créer l’objectif'),
    ) as HTMLButtonElement | undefined;
    expect(button).toBeTruthy();
    expect(button?.disabled).toBe(false);
    await act(async () => { button?.click(); });
    await flush(30);
    expect(saveGoalMock.mock.calls[0]?.[0]).toMatchObject({ title: 'Lancer la refonte', ownerRoleId: 'rol-1', status: 'en_cours' });
    expect(document.body.textContent).toContain('Objectif enregistré : Lancer la refonte.');
  });
});
