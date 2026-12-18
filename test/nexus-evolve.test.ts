/* eslint-disable @typescript-eslint/no-explicit-any */
import { afterEach, describe, expect, it } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { createRealCrypto } from './helpers/backend-fixtures';

const require = createRequire(import.meta.url);
const artifacts = require('../electron/artifacts.cjs') as any;
const context = require('../electron/context.cjs') as any;
const metrics = require('../electron/metrics.cjs') as any;
const { createAgent } = require('../electron/agent.cjs') as any;
const tempDirs: string[] = [];

function tempDir(prefix = 'nexus-evolve-'): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
  tempDirs.push(dir);
  return dir;
}

async function initArtifacts(dir: string) {
  const bridge = createRealCrypto();
  const state = await artifacts.init({ dir, encrypt: bridge.encrypt, decrypt: bridge.decrypt });
  expect(state).toMatchObject({ ok: true, mode: 'sealed' });
}

afterEach(() => {
  artifacts.reset();
  for (const dir of tempDirs.splice(0)) {
    try {
      fs.rmSync(dir, { recursive: true, force: true });
    } catch {
      // Dossier déjà supprimé.
    }
  }
});

function fakeToolbox() {
  return {
    tools: [
      {
        name: 'fs_list',
        description: 'Liste les fichiers.',
        parameters: { type: 'object', properties: {} },
        readOnly: true,
      },
    ],
    async execute() {
      return { ok: true };
    },
  };
}

describe('relevé par tour et compaction archivée', () => {
  it('replie le contexte avec un rapport et archive les messages retirés en clair interdit', async () => {
    const dataDir = tempDir('nexus-data-');
    await initArtifacts(dataDir);
    const messages: any[] = [{ role: 'system', content: 'systeme' }, { role: 'user', content: 'tache initiale' }];
    for (let index = 0; index < 24; index += 1) {
      messages.push({ role: 'assistant', content: `reponse ${index} `.repeat(80) });
      messages.push({ role: 'user', content: `observation ${index} `.repeat(80) });
    }
    const detail = context.trimMessagesDetailed(messages, 1500);
    expect(detail.report.folded).toBe(true);
    expect(detail.report.dropped.length).toBeGreaterThan(0);
    expect(detail.report.tokensAfter).toBeLessThan(detail.report.tokensBefore);
    const archived = context.archiveFold(dataDir, 'run-archive', {
      step: 3,
      tokensBefore: detail.report.tokensBefore,
      tokensAfter: detail.report.tokensAfter,
    }, detail.report.dropped, detail.report.summary);
    expect(archived.ok).toBe(true);
    expect(archived.dropped).toBe(detail.report.dropped.length);
    const raw = fs.readFileSync(context.archiveFile(dataDir, 'run-archive'), 'utf8');
    expect(raw.startsWith('NEXUSSEAL1:')).toBe(true);
    expect(raw).not.toContain('observation 0');
    const read = context.readArchive(dataDir, 'run-archive');
    expect(read).toHaveLength(1);
    expect(read[0].dropped.length).toBe(detail.report.dropped.length);
    expect(read[0].summary).toContain('Résumé structuré');
  });

  it('émet un relevé par tour avec jetons, coût, durée et contexte', async () => {
    const dataDir = tempDir('nexus-data-');
    await initArtifacts(dataDir);
    const events: any[] = [];
    let calls = 0;
    const settings = {
      allowedRoot: dataDir,
      agentModel: 'modele-test',
      agentMaxSteps: 4,
      contextBudgetTokens: 4000,
      timeoutMs: 5000,
    };
    const agent = createAgent({
      dataDir,
      getSettings: () => settings,
      toolbox: fakeToolbox(),
      requests: {
        async chat() {
          calls += 1;
          return {
            content: 'Réponse finale.',
            tokens: 30,
            promptTokens: 20,
            completionTokens: 10,
            costUsd: 0.0012,
            route: { label: 'route-test' },
          };
        },
      },
    });
    const result = await agent.run({ prompt: 'Bonjour', runId: 'run-meter' }, {
      onEvent: (event: any) => events.push(event),
    });
    expect(calls).toBe(1);
    expect(result.ledger).toHaveLength(1);
    expect(result.ledger[0]).toMatchObject({
      step: 1,
      inputTokens: 20,
      outputTokens: 10,
      tokens: 30,
      costUsd: 0.0012,
      route: 'route-test',
    });
    expect(result.ledger[0].durationMs).toBeGreaterThanOrEqual(0);
    expect(result.ledger[0].contextTokens).toBeGreaterThan(0);
    const meterEvent = events.find((event: any) => event.type === 'meter');
    expect(meterEvent).toMatchObject({ runId: 'run-meter', tokens: 30, costUsd: 0.0012 });
    const rows = metrics.list(dataDir, 5);
    expect(rows[0]).toMatchObject({ id: 'run-meter', cost_usd: 0.0012, tokens: 30 });
    expect(metrics.summary(dataDir)).toMatchObject({ cost_usd: 0.0012 });
  });
});
