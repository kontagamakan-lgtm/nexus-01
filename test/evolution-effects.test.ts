/* eslint-disable @typescript-eslint/no-explicit-any */
import { describe, expect, it, vi } from 'vitest';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { createEvolutionSettingApplier } = require('../electron/evolution-effects.cjs') as any;

function setup(options: { settings?: Record<string, any>; applySetting?: (key: string, value: any) => Promise<void> } = {}) {
  let state: Record<string, any> = {
    baseUrl: 'https://api.exemple.test/v1',
    providers: [],
    magnitudeAutoStart: true,
    ...(options.settings || {}),
  };
  const store = {
    getSettings: vi.fn(() => state),
  };
  const evolution = {
    applySetting: vi.fn(async (_dir: string, key: string, value: any) => {
      if (options.applySetting) await options.applySetting(key, value);
      state = { ...state, [key]: value };
      return { key, value };
    }),
  };
  const toolbox = { closeMcp: vi.fn() };
  const magnitude = { ensureServe: vi.fn(async () => ({ ready: true })) };
  const syncModels = vi.fn(async () => ({}));
  const evals = { recalculateReports: vi.fn(() => []) };
  const log = { warn: vi.fn() };
  const applier = createEvolutionSettingApplier({
    dataDir: 'C:/data-test',
    store,
    toolbox,
    magnitude,
    syncModels,
    evolution,
    evals,
    log,
    isMagnitudeEndpoint: (value: string) => String(value || '').includes('/inference/v1'),
  });
  return { applier, store, evolution, toolbox, magnitude, syncModels, evals, log };
}

describe('effets en direct de l’auto-évolution', () => {
  it('applique fournisseurs, MCP, Magnitude et évaluations comme le panneau', async () => {
    const h = setup();

    await h.applier('mcpServers', '[]');
    expect(h.evolution.applySetting).toHaveBeenCalledWith('C:/data-test', 'mcpServers', '[]');
    expect(h.toolbox.closeMcp).toHaveBeenCalledTimes(1);
    expect(h.syncModels).not.toHaveBeenCalled();
    expect(h.magnitude.ensureServe).not.toHaveBeenCalled();
    expect(h.evals.recalculateReports).not.toHaveBeenCalled();

    await h.applier('providers', [
      { id: 'p1', enabled: true, baseUrl: 'http://127.0.0.1:10100/inference/v1' },
    ]);
    expect(h.syncModels).toHaveBeenCalledTimes(1);
    expect(h.magnitude.ensureServe).toHaveBeenCalledTimes(1);
    expect(h.magnitude.ensureServe).toHaveBeenCalledWith(
      expect.objectContaining({
        providers: [expect.objectContaining({ baseUrl: 'http://127.0.0.1:10100/inference/v1' })],
      }),
    );
    expect(h.toolbox.closeMcp).toHaveBeenCalledTimes(1);

    await h.applier('magnitudeBaseUrl', 'http://127.0.0.1:10100/inference/v1');
    expect(h.magnitude.ensureServe).toHaveBeenCalledTimes(2);
    expect(h.syncModels).toHaveBeenCalledTimes(1);

    await h.applier('judgePassThreshold', 70);
    expect(h.evals.recalculateReports).toHaveBeenCalledWith('C:/data-test', 70);

    await h.applier('agentMaxSteps', 10);
    expect(h.toolbox.closeMcp).toHaveBeenCalledTimes(1);
    expect(h.syncModels).toHaveBeenCalledTimes(1);
    expect(h.evals.recalculateReports).toHaveBeenCalledTimes(1);
    expect(h.magnitude.ensureServe).toHaveBeenCalledTimes(2);
  });

  it('n’applique aucun effet si le réglage échoue et journalise les erreurs d’effet', async () => {
    const refusal = setup({
      applySetting: async () => {
        throw new Error('refus');
      },
    });
    await expect(refusal.applier('providers', [])).rejects.toThrow('refus');
    expect(refusal.syncModels).not.toHaveBeenCalled();
    expect(refusal.toolbox.closeMcp).not.toHaveBeenCalled();

    const h = setup();
    h.syncModels.mockRejectedValueOnce(new Error('sync cassé'));
    h.evals.recalculateReports.mockImplementationOnce(() => {
      throw new Error('eval cassé');
    });
    h.magnitude.ensureServe.mockRejectedValueOnce(new Error('magnitude cassée'));
    await h.applier('judgePassThreshold', 60);
    await h.applier('providers', [
      { enabled: true, baseUrl: 'http://127.0.0.1:10100/inference/v1' },
    ]);
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(h.log.warn).toHaveBeenCalledWith('Recalcul des rapports d’évaluation impossible', {
      message: 'eval cassé',
    });
    expect(h.log.warn).toHaveBeenCalledWith('Synchronisation des modèles ignorée', {
      message: 'sync cassé',
    });
    expect(h.log.warn).toHaveBeenCalledWith('Démarrage Magnitude ignoré', {
      message: 'magnitude cassée',
    });
  });

  it('ne démarre Magnitude que si l’auto-démarrage est actif', async () => {
    const h = setup({ settings: { magnitudeAutoStart: false } });
    await h.applier('providers', [
      { enabled: true, baseUrl: 'http://127.0.0.1:10100/inference/v1' },
    ]);
    expect(h.syncModels).toHaveBeenCalledTimes(1);
    expect(h.magnitude.ensureServe).not.toHaveBeenCalled();
  });
});
