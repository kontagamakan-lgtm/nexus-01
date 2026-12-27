/* eslint-disable @typescript-eslint/no-explicit-any */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createRealCrypto } from './helpers/backend-fixtures';

const require = createRequire(import.meta.url);
const artifacts = require('../electron/artifacts.cjs') as any;
const browserJournal = require('../electron/browser-journal.cjs') as any;
const backup = require('../electron/backup.cjs') as any;
const autoBackup = require('../electron/auto-backup.cjs') as any;
const budget = require('../electron/budget.cjs') as any;
const capabilities = require('../electron/capabilities.cjs') as any;
const toolsModule = require('../electron/tools.cjs') as any;
const approvalModule = require('../electron/approval.cjs') as any;
const planModule = require('../electron/task-plan.cjs') as any;
const healthModule = require('../electron/health.cjs') as any;

const tempDirs: string[] = [];

function tempDir(prefix = 'nexus-reliability-'): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
  tempDirs.push(dir);
  return dir;
}

async function readyArtifacts(dataDir: string) {
  const bridge = createRealCrypto();
  await artifacts.init({ dir: dataDir, encrypt: bridge.encrypt, decrypt: bridge.decrypt });
}

function settingsFor(root: string, patch: Record<string, unknown> = {}) {
  return {
    allowedRoot: root,
    baseUrl: 'https://api.exemple.test/v1',
    webEnabled: true,
    browserEnabled: true,
    browserAllowedDomains: '*',
    shellEnabled: true,
    scultaEnabled: true,
    agentMaxSteps: 4,
    priceInputPerM: 1,
    priceOutputPerM: 2,
    autonomyMode: true,
    autonomyAllowDangerous: false,
    autonomyMaxCyclesPerDay: 5,
    autoBackupEnabled: true,
    autoBackupIntervalHours: 24,
    ...patch,
  };
}

afterEach(() => {
  artifacts.reset();
  for (const dir of tempDirs.splice(0)) {
    try {
      fs.rmSync(dir, { recursive: true, force: true });
    } catch {
      // Déjà supprimé.
    }
  }
});

describe('fiabilité : plan, essai à blanc et droits', () => {
  it('montre actions, droits, modèle automatique, coût et alertes avant lancement', async () => {
    const dataDir = tempDir();
    await readyArtifacts(dataDir);
    const root = tempDir('nexus-plan-root-');
    const settings = settingsFor(root, { weeklyBudgetUsd: 1 });
    budget.record(dataDir, settings, { costUsd: 0.85, local: false });
    const store = {
      listModels: () => [
        { id: 'm1', name: 'Luna', provider: 'OpenAI', api_model: 'gpt-6-luna', status: 'active' },
        { id: 'm2', name: 'Autre', provider: 'Autre', api_model: 'autre-modele', status: 'active' },
      ],
    };
    const plan = planModule.buildTaskPlan(
      { prompt: 'Écris un fichier et remplis un formulaire sur le site', dryRun: true },
      { settings, store, dataDir },
    );
    expect(plan.model.automatic).toBe(true);
    expect(plan.model.reason).toContain('fiabilité testé');
    expect(plan.estimatedCost.usd).toBeGreaterThan(0);
    expect(plan.actions.map((row: any) => row.tool)).toEqual(
      expect.arrayContaining(['fs_list', 'fs_read_text', 'fs_write_text', 'browser_open', 'browser_extract_links', 'browser_fill_form']),
    );
    expect(plan.rights.map((row: any) => row.label)).toEqual(expect.arrayContaining(['files · écriture', 'browser · lecture']));
    expect(plan.warnings.join(' ')).toContain('Essai à blanc');
    expect(plan.warnings.join(' ')).toContain('Tous les sites publics');
    expect(plan.budget.alerts[0]).toMatchObject({ kind: 'weekly', level: 'warning' });
    expect(plan.dryRun).toBe(true);
  });

  it('simule les outils sans écrire et exige toujours la confirmation navigateur en autonomie', async () => {
    const dataDir = tempDir();
    await readyArtifacts(dataDir);
    const root = tempDir('nexus-dry-root-');
    const settings = settingsFor(root);
    const approval = approvalModule.createApproval({ autoApprove: () => false });
    const toolbox = toolsModule.createToolbox({ dataDir, settings, approval });
    expect(toolsModule.requiresApproval('browser_click', capabilities.capabilitiesFor('browser_click'), settings, { autonomy: true })).toBe(true);
    expect(toolsModule.requiresApproval('browser_fill_form', capabilities.capabilitiesFor('browser_fill_form'), settings, { autonomy: true })).toBe(true);
    const simulated = await toolbox.execute(
      'fs_write_text',
      { path: 'simulation.txt', content: 'jamais écrit' },
      { runId: 'dry-1', settings, dryRun: true },
    );
    expect(simulated).toMatchObject({ dryRun: true, simulated: true, tool: 'fs_write_text', effect: 'write' });
    expect(fs.existsSync(path.join(root, 'simulation.txt'))).toBe(false);
    await expect(
      toolbox.execute('browser_click', { selector: '#envoyer' }, { runId: 'auto-1', settings, autonomy: true, allowDangerous: true }),
    ).rejects.toThrow(/refusée|confirmation/i);
  });
});

describe('fiabilité : journal navigateur, santé et sauvegardes', () => {
  it('enregistre, liste et efface le journal des sites visités', async () => {
    const dataDir = tempDir();
    await readyArtifacts(dataDir);
    browserJournal.record(dataDir, { url: 'https://exemple.test/a', title: 'Exemple', action: 'open' });
    browserJournal.record(dataDir, { url: 'https://autre.test/b', title: 'Autre', action: 'click' });
    const listed = browserJournal.list(dataDir);
    expect(listed.total).toBe(2);
    expect(listed.entries[0]).toMatchObject({ host: 'autre.test', action: 'click' });
    const raw = fs.readFileSync(browserJournal.fileOf(dataDir), 'utf8');
    expect(raw.startsWith('NEXUSSEAL1:')).toBe(true);
    browserJournal.clear(dataDir);
    expect(browserJournal.list(dataDir).total).toBe(0);
  });

  it('crée des sauvegardes vérifiées, garde les trois dernières et prévient en cas d’échec', async () => {
    const dataDir = tempDir();
    await readyArtifacts(dataDir);
    artifacts.writeText(path.join(dataDir, 'nexus-01-data.json'), JSON.stringify({ version: 1 }));
    const notify = vi.fn();
    const settings = settingsFor(dataDir);
    const service = autoBackup.createAutoBackup({
      dataDir,
      getSettings: () => settings,
      notify,
      flush: async () => {},
    });
    for (let index = 0; index < 4; index += 1) {
      const result = await service.runNow('test');
      expect(result.ok).toBe(true);
      await new Promise((resolve) => setTimeout(resolve, 5));
    }
    expect(backup.list(dataDir).length).toBe(3);
    const state = service.status();
    expect(state.lastSuccessAt).toBeTruthy();
    expect(state.lastDrill).toMatchObject({ ok: true });
    expect(state.history[0].ok).toBe(true);

    const failedDir = tempDir();
    await readyArtifacts(failedDir);
    const failing = autoBackup.createAutoBackup({
      dataDir: failedDir,
      getSettings: () => settings,
      notify,
      backup: { create: () => { throw new Error('disque plein'); }, drill: vi.fn(), list: () => [] },
    });
    const failure = await failing.runNow('test');
    expect(failure.ok).toBe(false);
    expect(failure.error).toContain('disque plein');
    expect(notify).toHaveBeenCalledWith(expect.objectContaining({ title: expect.stringContaining('sauvegarde automatique en échec') }));
    expect(failing.status().lastError).toContain('disque plein');
  });

  it('vérifie écriture, web et navigateur, puis exporte un diagnostic sans secret', async () => {
    const dataDir = tempDir();
    await readyArtifacts(dataDir);
    const root = tempDir('nexus-health-root-');
    const settings = settingsFor(root, { apiKey: 'sk-secret-12345678901234567890' });
    class FakeWindow {
      destroyed = false;
      webContents = { executeJavaScript: vi.fn(async () => 2) };
      constructor(public options: any) {}
      async loadURL() {}
      isDestroyed() { return this.destroyed; }
      destroy() { this.destroyed = true; }
    }
    const health = healthModule.createHealth({
      dataDir,
      getSettings: () => settings,
      listModels: () => [{ id: 'm1', name: 'Luna', api_model: 'gpt-6-luna', provider: 'OpenAI', status: 'active' }],
      appVersion: () => '9.9.9',
      BrowserWindow: FakeWindow,
      fetchImpl: async () => ({ status: 200 }),
    });
    const result = await health.test('all');
    expect(result.ok).toBe(true);
    expect(result.results.write.ok).toBe(true);
    expect(result.results.web.ok).toBe(true);
    expect(result.results.browser.ok).toBe(true);
    expect(fs.readdirSync(root).some((name) => name.startsWith('nexus-test-'))).toBe(false);
    const status = health.status();
    expect(status).toMatchObject({ version: '9.9.9', allowedRoot: root, allowedDomains: ['*'], browserEnabled: true });
    expect(status.activeModels[0]).toMatchObject({ api_model: 'gpt-6-luna' });
    const diagnostic = await health.exportDiagnosticText();
    expect(diagnostic).toContain('9.9.9');
    expect(diagnostic).not.toContain('sk-secret');
    expect(diagnostic).not.toMatch(/apiKey/i);
  });
});
