// @vitest-environment jsdom
/* eslint-disable @typescript-eslint/no-explicit-any */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { act, createElement, type ReactElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import ToastProvider from '../src/components/Toast';
import { installUiBridge, type UiBridge } from './helpers/ui-bridge';
import ProposalsPanel from '../src/components/agent/ProposalsPanel';

const require = createRequire(import.meta.url);
const evolution = require('../electron/evolution.cjs') as any;
const artifacts = require('../electron/artifacts.cjs') as any;
const audit = require('../electron/audit.cjs') as any;

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const echoCrypto = {
  encrypt: async (value: string) => value,
  decrypt: async (value: string) => value,
};
const QUIET_EXTRA = {
  denials: 0,
  failures: 0,
  byTool: {},
  runs: { total: 0, failed: 0, maxStepsStops: 0, budgetStops: 0 },
  providers: 2,
  oldestBackupAgeDays: 1,
};
const dirs: string[] = [];
let bridge: UiBridge;
let root: Root | null = null;
let container: HTMLDivElement | null = null;

function writePlain(file: string, content: string) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, content, 'utf8');
}

function jsonl(rows: unknown[]): string {
  return `${rows.map((row) => JSON.stringify(row)).join('\n')}\n`;
}

function today(): string {
  return new Date().toISOString().slice(0, 10);
}

function baseSettings(): any {
  return {
    evolutionEnabled: true,
    evolutionMaxCyclesPerDay: 5,
    agentMaxSteps: 8,
    contextBudgetTokens: 6000,
    weeklyBudgetUsd: 0,
    monthlyBudgetUsd: 0,
    providers: [{ id: 'p1' }, { id: 'p2' }],
    apiKey: '',
    obsidianEnabled: false,
    obsidianVault: '',
    brainLimitMb: 50,
  };
}

async function freshDir(): Promise<string> {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'nexus-evo-ui-'));
  dirs.push(dir);
  await artifacts.init({ dir, encrypt: echoCrypto.encrypt, decrypt: echoCrypto.decrypt });
  return dir;
}

function seedStore(dir: string, store: { proposals?: any[]; applied?: any[] }) {
  artifacts.writeText(
    evolution.evolutionFile(dir),
    JSON.stringify({
      createdAt: '2026-01-01T00:00:00.000Z',
      proposals: [],
      applied: [],
      cycles: { date: today(), count: 0 },
      ...store,
    }, null, 2),
  );
}

async function setupApplied(afterCount: number, title = 'Réglage appliqué UI') {
  const dir = await freshDir();
  const settings = baseSettings();
  const applySetting = vi.fn(async (key: string, value: number) => {
    settings[key] = value;
  });
  const past = new Date(Date.now() - 60000).toISOString();
  writePlain(path.join(dir, 'metrics.jsonl'), jsonl(
    [1, 2, 3, 4].map((index) => ({
      id: `before-${index}`,
      kind: 'agent',
      model: 'alpha',
      command: '',
      ok: true,
      cost_usd: 0.01,
      tokens: 100,
      created_at: new Date(Date.parse(past) + index * 1000).toISOString(),
    })).concat(
      Array.from({ length: afterCount }, (_, index) => ({
        id: `after-${index}`,
        kind: 'agent',
        model: 'alpha',
        command: '',
        ok: false,
        cost_usd: 0.01,
        tokens: 100,
        created_at: new Date(Date.now() + 60000 + index * 1000).toISOString(),
      })),
    ),
  ));
  seedStore(dir, {
    proposals: [{
      id: 'p-ui',
      kind: 'set_setting',
      dedupeKey: 'agentMaxSteps:10',
      title,
      reason: 'Limite d’étapes atteinte.',
      risk: 'low',
      action: { type: 'set_setting', key: 'agentMaxSteps', value: 10 },
      status: 'proposed',
      createdAt: new Date().toISOString(),
    }],
  });
  await evolution.applyProposal(dir, settings, 'p-ui', { applySetting });
  expect(settings.agentMaxSteps).toBe(10);
  return { dir, settings, applySetting, title };
}

function wireEngine(dir: string, settings: any, applySetting: any) {
  bridge.handlers['proposals.list'] = vi.fn(async () => ({ ok: true, data: [] }));
  bridge.handlers['evolution.status'] = vi.fn(async () => ({
    ok: true,
    data: evolution.status(dir, settings),
  }));
  bridge.handlers['evolution.scan'] = vi.fn(async () => ({
    ok: true,
    data: await evolution.scan(dir, settings, QUIET_EXTRA, { applySetting }),
  }));
  bridge.handlers['evolution.rollback'] = vi.fn(async (id: string) => ({
    ok: true,
    data: await evolution.rollbackApplied(dir, settings, id, { applySetting }),
  }));
}

function mount(element: ReactElement): HTMLDivElement {
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
  act(() => {
    root?.render(createElement(ToastProvider, null, element));
  });
  return container;
}

async function flush(ms = 10) {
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

async function click(el: Element) {
  await act(async () => {
    (el as HTMLElement).click();
  });
  await flush(4);
}

async function clickButton(label: string | RegExp, scope: ParentNode = document) {
  await click(buttonByText(label, scope));
}

function sectionByHeading(text: string): HTMLElement {
  const found = Array.from(document.querySelectorAll('section')).find((section) =>
    (section.querySelector('h2')?.textContent || '').includes(text),
  );
  if (!found) throw new Error(`Section introuvable : ${text}`);
  return found as HTMLElement;
}

function rowWithTitle(text: string): HTMLLIElement {
  const found = Array.from(sectionByHeading('Évolutions appliquées et mesures').querySelectorAll('li')).find((row) =>
    (row.textContent || '').includes(text),
  );
  if (!found) throw new Error(`Ligne introuvable : ${text}`);
  return found as HTMLLIElement;
}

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
  artifacts.reset();
  for (const dir of dirs.splice(0)) {
    try {
      fs.rmSync(dir, { recursive: true, force: true });
    } catch {
      /* dossier déjà supprimé */
    }
  }
  vi.restoreAllMocks();
});

describe('auto-évolution : parcours interface et accessibilité', () => {
  it('suit scan, alerte role=alert, retrait confirmé, état final et audit sans retrait automatique', async () => {
    const { dir, settings, applySetting, title } = await setupApplied(4);
    wireEngine(dir, settings, applySetting);
    mount(createElement(ProposalsPanel));
    await flush(20);

    expect(document.body.textContent).toContain(title);
    expect(document.body.textContent).toContain('Mesure en attente : 4 exécutions après application.');
    expect(document.querySelector('[role="alert"]')).toBeNull();
    expect(buttonByText('Retirer', rowWithTitle(title))).toBeTruthy();
    expect(sectionByHeading('Auto-évolution autonome').querySelectorAll('button')).toHaveLength(1);
    expect(buttonByText('Analyser maintenant').textContent).toContain('Analyser maintenant');

    await clickButton('Analyser maintenant');
    await flush(25);

    const alerts = Array.from(document.querySelectorAll('[role="alert"]')).map((node) => node.textContent || '');
    expect(alerts.length).toBeGreaterThanOrEqual(1);
    expect(alerts.join(' ')).toContain(
      'Alerte : mesure dégradée après 4 exécution(s). Aucun retrait automatique ; vérifiez le retrait manuel.',
    );
    expect(document.body.textContent).toContain(
      '0 évolution(s) appliquée(s) automatiquement, 1 alerte(s) de mesure dégradée.',
    );
    const buttonLabels = Array.from(document.querySelectorAll('button')).map((button) =>
      (button.textContent || '').replace(/\s+/g, ' ').trim(),
    );
    expect(buttonLabels.some((label) => /retrait automatique|retirer automatiquement|appliqu|refuser/i.test(label))).toBe(false);
    expect(buttonLabels.filter((label) => label === 'Retirer')).toHaveLength(1);
    const appliedSection = sectionByHeading('Évolutions appliquées et mesures');
    expect(appliedSection.textContent).toContain('Comparaison par modèle');
    expect(appliedSection.textContent).toContain('alpha');
    expect(appliedSection.textContent).toContain('Comparaison par type de tâche');
    expect(appliedSection.textContent).toContain('agent');
    expect(appliedSection.textContent).toContain('Historique des mesures (1)');

    // L'alerte n'a déclenché aucun retrait : le réglage et l'audit restent intacts.
    expect(settings.agentMaxSteps).toBe(10);
    let stored = evolution.load(dir);
    expect(stored.applied[0].rolledBackAt).toBeUndefined();
    expect(stored.proposals).toHaveLength(1);
    expect(stored.applied[0].measurementHistory).toHaveLength(1);
    expect(audit.listEvents(dir, 100).some((row: any) => row.type === 'evolution_rolled_back')).toBe(false);
    expect(audit.verify(dir).ok).toBe(true);

    await click(buttonByText('Retirer', rowWithTitle(title)));
    const dialog = document.querySelector('[role="dialog"]') as HTMLElement | null;
    expect(dialog).toBeTruthy();
    expect(dialog?.getAttribute('aria-modal')).toBe('true');
    expect(dialog?.textContent).toContain('Retirer cette évolution ?');
    expect(dialog?.textContent).toContain(title);
    const confirm = buttonByText('Retirer l’évolution', dialog as HTMLElement);
    expect(confirm.disabled).toBe(false);
    await click(confirm);
    await flush(25);

    expect(bridge.handlers['evolution.rollback']).toHaveBeenCalledWith('p-ui');
    expect(settings.agentMaxSteps).toBe(8);
    expect(document.body.textContent).toContain('Évolution retirée.');
    expect(document.querySelector('[role="dialog"]')).toBeNull();
    stored = evolution.load(dir);
    expect(stored.applied[0].rolledBackAt).toBeTruthy();
    expect(stored.applied[0].measurementHistory).toHaveLength(1);
    const finalRow = rowWithTitle(title);
    expect(finalRow.textContent).toContain('retirée le');
    expect(finalRow.textContent).toContain('Historique des mesures (1)');
    expect(finalRow.querySelector('button')).toBeNull();
    expect(document.querySelector('[role="alert"]')).toBeNull();

    const verification = audit.verify(dir);
    expect(verification.ok).toBe(true);
    expect(verification.entries).toBeGreaterThanOrEqual(2);
    const events = audit.listEvents(dir, 100);
    expect(events.filter((row: any) => row.type === 'evolution_applied')).toHaveLength(1);
    const rolled = events.filter((row: any) => row.type === 'evolution_rolled_back');
    expect(rolled).toHaveLength(1);
    expect(rolled[0]).toMatchObject({ id: 'p-ui', actionType: 'set_setting' });
  });

  it('affiche « moins de 4 exécutions » sans alerte et laisse le retrait manuel disponible', async () => {
    const { dir, settings, applySetting, title } = await setupApplied(3);
    wireEngine(dir, settings, applySetting);
    mount(createElement(ProposalsPanel));
    await flush(20);

    await clickButton('Analyser maintenant');
    await flush(25);

    expect(document.body.textContent).toContain('Mesure en attente : 4 exécutions après application.');
    expect(document.body.textContent).toContain('0 évolution(s) appliquée(s) automatiquement.');
    expect(document.querySelector('[role="alert"]')).toBeNull();
    expect(buttonByText('Retirer', rowWithTitle(title))).toBeTruthy();
    expect(settings.agentMaxSteps).toBe(10);
    const stored = evolution.load(dir);
    expect(stored.applied[0].measurement).toBeNull();
    expect(stored.applied[0].measurementHistory).toBeUndefined();
    expect(stored.applied[0].rolledBackAt).toBeUndefined();
    expect(audit.listEvents(dir, 100).some((row: any) => row.type === 'evolution_rolled_back')).toBe(false);
    expect(audit.verify(dir).ok).toBe(true);
  });

  it('affiche une évolution déjà retirée sans bouton Retirer ni alerte', async () => {
    const { dir, settings, applySetting, title } = await setupApplied(4);
    const measured = evolution.load(dir);
    expect(evolution.evaluateApplied(dir, measured)).toHaveLength(1);
    artifacts.writeText(evolution.evolutionFile(dir), JSON.stringify(measured, null, 2));
    await evolution.rollbackApplied(dir, settings, 'p-ui', { applySetting });
    expect(settings.agentMaxSteps).toBe(8);
    wireEngine(dir, settings, applySetting);
    mount(createElement(ProposalsPanel));
    await flush(20);

    const row = rowWithTitle(title);
    expect(row.textContent).toContain('retirée le');
    expect(row.querySelector('button')).toBeNull();
    expect(document.querySelector('[role="alert"]')).toBeNull();
    const sectionButtons = Array.from(sectionByHeading('Évolutions appliquées et mesures').querySelectorAll('button'));
    expect(sectionButtons.some((button) => /retirer/i.test(button.textContent || ''))).toBe(false);

    await clickButton('Analyser maintenant');
    await flush(25);
    expect(document.body.textContent).toContain('0 évolution(s) appliquée(s) automatiquement.');
    expect(document.querySelector('[role="alert"]')).toBeNull();
    expect(rowWithTitle(title).querySelector('button')).toBeNull();
    expect(settings.agentMaxSteps).toBe(8);
    const stored = evolution.load(dir);
    expect(stored.applied[0].rolledBackAt).toBeTruthy();
    expect(stored.applied[0].measurementHistory).toHaveLength(1);
    expect(audit.verify(dir).ok).toBe(true);
  });
});
