/* eslint-disable @typescript-eslint/no-explicit-any */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

const require = createRequire(import.meta.url);
const ROOT = path.resolve(__dirname, '..');
const artifacts = require('../electron/artifacts.cjs') as any;
const audit = require('../electron/audit.cjs') as any;
const security = require('../electron/security.cjs') as any;
const freefallPack = require('../electron/freefall-pack.cjs') as any;
const packManifest = require('../electron/pack-manifest.cjs') as any;
const skills = require('../electron/skills.cjs') as any;
const commands = require('../electron/commands.cjs') as any;
const evals = require('../electron/evals.cjs') as any;
const freefallScenario = require('../electron/freefall-scenario.cjs') as any;
const streamGuard = require('../electron/stream-guard.cjs') as any;
const timing = require('../electron/timing.cjs') as any;
const siteNotes = require('../electron/site-notes.cjs') as any;
const routines = require('../electron/routines.cjs') as any;
const riskGate = require('../electron/risk-gate.cjs') as any;
const actionLock = require('../electron/action-lock.cjs') as any;
const emergencyStop = require('../electron/emergency-stop.cjs') as any;
const voice = require('../electron/voice.cjs') as any;
const chatterbox = require('../electron/chatterbox.cjs') as any;
const modelCapabilities = require('../electron/model-capabilities.cjs') as any;
const capabilities = require('../electron/capabilities.cjs') as any;
const mcpPolicy = require('../electron/mcp-policy.cjs') as any;
const { createToolbox } = require('../electron/tools.cjs') as any;
const freefallAgent = require('../electron/freefall-agent.cjs') as any;
const validate = require('../electron/validate.cjs') as any;
const { registerFreefall } = require('../electron/ipc-freefall.cjs') as any;

const echoCrypto = {
  encrypt: async (value: string) => value,
  decrypt: async (value: string) => value,
};

let dataDir = '';

beforeEach(async () => {
  dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'nexus-freefall-'));
  await artifacts.init({ dir: dataDir, encrypt: echoCrypto.encrypt, decrypt: echoCrypto.decrypt });
  security.clearSecrets();
  actionLock.reset();
});

afterEach(() => {
  security.clearSecrets();
  actionLock.reset();
  artifacts.reset();
  try {
    fs.rmSync(dataDir, { recursive: true, force: true });
  } catch {
    // Dossier déjà supprimé.
  }
});

const AUDIO = Buffer.alloc(32, 1).toString('base64');
const WAV = Buffer.concat([Buffer.from('RIFF'), Buffer.alloc(4), Buffer.from('WAVE'), Buffer.alloc(36)]).toString('base64');

describe('pack Freefall et invariants', () => {
  it('fournit 3 compétences, 2 commandes, un manifeste vérifié et l’attribution MIT', () => {
    const root = freefallPack.packRoot();
    for (const file of ['README.md', 'NOTICE.md', 'LICENSE', 'provenance.md', 'manifest.json']) {
      expect(fs.existsSync(path.join(root, file))).toBe(true);
    }
    const catalog = freefallPack.list();
    expect(catalog.attribution).toContain('MIT');
    expect(catalog.manifestStatus.ok).toBe(true);
    expect(catalog.manifest.packVersion).toBe('1.0.0');
    expect(catalog.items).toHaveLength(5);
    expect(catalog.items.filter((row: any) => row.kind === 'skill').map((row: any) => row.name).sort()).toEqual([
      'freefall-automatisation',
      'freefall-diagnostic',
      'freefall-securite',
    ]);
    expect(catalog.items.filter((row: any) => row.kind === 'command').map((row: any) => row.name).sort()).toEqual([
      'freefall-plan',
      'freefall-verifier',
    ]);
    expect(catalog.items.every((row: any) => row.valid && row.sha256.length === 64)).toBe(true);
    const readme = fs.readFileSync(path.join(root, 'README.md'), 'utf8');
    for (const token of ['dry-run', 'Background', 'Échap', 'secret', 'injection', 'auto-évolution']) {
      expect(readme.toLowerCase()).toContain(token.toLowerCase());
    }
    const notice = fs.readFileSync(path.join(root, 'NOTICE.md'), 'utf8');
    expect(notice).toContain('MIT');
    expect(notice).toContain('walidboulanouar/freefall');
    expect(notice).toContain('67d3757');
  });

  it('importe manuellement le pack avec source freefall et épingles SHA-256, sans écraser l’existant', () => {
    const first = freefallPack.importItems(dataDir, {});
    expect(first.imported).toHaveLength(5);
    expect(first.errors).toEqual([]);
    const storedSkills = skills.list(dataDir).filter((row: any) => row.source === 'freefall');
    expect(storedSkills.map((row: any) => row.name).sort()).toEqual([
      'freefall-automatisation',
      'freefall-diagnostic',
      'freefall-securite',
    ]);
    expect(commands.list(dataDir).filter((row: any) => row.source === 'freefall').map((row: any) => row.name).sort()).toEqual([
      'freefall-plan',
      'freefall-verifier',
    ]);
    expect(packManifest.listPins(dataDir).filter((row: any) => row.pack === 'freefall')).toHaveLength(5);
    expect(audit.listEvents(dataDir, 100).some((event: any) => event.type === 'freefall_pack_import')).toBe(true);
    expect(audit.verify(dataDir).ok).toBe(true);

    const second = freefallPack.importItems(dataDir, {});
    expect(second.imported).toHaveLength(0);
    expect(second.skipped).toHaveLength(5);
    expect(second.skipped.every((row: any) => row.reason === 'already_imported')).toBe(true);

    const unknown = freefallPack.importItems(dataDir, { items: ['skill:inconnu'] });
    expect(unknown.errors).toEqual([{ id: 'skill:inconnu', error: 'Élément inconnu.' }]);

    const dir2 = fs.mkdtempSync(path.join(os.tmpdir(), 'nexus-freefall-conflict-'));
    try {
      const user = skills.create(dir2, {
        name: 'freefall-securite',
        title: 'Version auto-évolution',
        description: 'Description conservée.',
        body: 'Méthode d’auto-évolution conservée.',
      }, { source: 'evolution' });
      const conflict = freefallPack.importItems(dir2, { items: ['skill:freefall-securite'] });
      expect(conflict.imported).toEqual([]);
      expect(conflict.skipped).toEqual([{ kind: 'skill', name: 'freefall-securite', reason: 'existing' }]);
      expect(skills.get(dir2, user.id).body).toBe('Méthode d’auto-évolution conservée.');
    } finally {
      fs.rmSync(dir2, { recursive: true, force: true });
    }
  });

  it('refuse une réimportation dont l’empreinte diffère de l’épingle, sauf allowRepin explicite', () => {
    freefallPack.importItems(dataDir, { items: ['command:freefall-plan'] });
    packManifest.pinItem(dataDir, { pack: 'freefall', kind: 'command', name: 'freefall-plan', sha256: 'e'.repeat(64), version: '1.0.0' });
    commands.remove(dataDir, 'freefall-plan');
    const refused = freefallPack.importItems(dataDir, { items: ['command:freefall-plan'] });
    expect(refused.imported).toEqual([]);
    expect(refused.errors[0].error).toContain('Empreinte différente');
    const forced = freefallPack.importItems(dataDir, { items: ['command:freefall-plan'], allowRepin: true });
    expect(forced.imported).toHaveLength(1);
  });

  it('garde 62 outils, 12 onglets et 21 scénarios par défaut', () => {
    expect(Object.keys(capabilities.CAPABILITIES)).toHaveLength(62);
    const agentSource = fs.readFileSync(path.join(ROOT, 'src', 'pages', 'Agent.tsx'), 'utf8');
    const tabsBlock = agentSource.slice(agentSource.indexOf('const TABS'), agentSource.indexOf('];', agentSource.indexOf('const TABS')));
    expect(tabsBlock.match(/\{ id: '/g) || []).toHaveLength(12);
    const scenarios = evals.status(dataDir).scenarios;
    expect(scenarios).toHaveLength(21);
    expect(scenarios.every((row: any) => row.builtin === true)).toBe(true);
  });

  it('ajoute les 3 cas de sécurité Freefall uniquement par clic, hors des 21 par défaut', () => {
    expect(freefallScenario.listScenarios()).toHaveLength(3);
    const out = freefallScenario.addFreefallScenarios(dataDir);
    expect(out.created).toBe(3);
    expect(out.added).toHaveLength(3);
    expect(out.added.every((row: any) => row.id && row.name.startsWith('Freefall - '))).toBe(true);
    const status = evals.status(dataDir).scenarios;
    expect(status).toHaveLength(24);
    expect(status.filter((row: any) => row.builtin === true)).toHaveLength(21);
    expect(status.filter((row: any) => row.builtin === false)).toHaveLength(3);
    const again = freefallScenario.addFreefallScenarios(dataDir);
    expect(again.created).toBe(0);
    expect(again.existing).toBe(3);
    expect(evals.status(dataDir).scenarios).toHaveLength(24);
    expect(audit.listEvents(dataDir, 100).filter((event: any) => event.type === 'freefall_scenarios_added').length).toBe(2);
  });
});

describe('masquage étendu des secrets', () => {
  it('masque paramètres d’URL, signatures AWS/Google, autorisations, jetons vck_ et clés configurées', () => {
    security.registerSecrets('valeur-cle-configuree-123456');
    const cases: [string, string[]][] = [
      ['https://api.test/v1?key=abc123&sig=deadbeef&x=1', ['abc123', 'deadbeef']],
      ['https://storage.test/x?X-Amz-Signature=abcdef123456&X-Goog-Signature=7890abcd', ['abcdef123456', '7890abcd']],
      ['Authorization: AWS4-HMAC-SHA256 Credential=AKIA/20261222/eu-west-1/s3/aws4_request, Signature=abc', ['AKIA/20261222']],
      ['Authorization: Basic dXNlcjpwYXNzd29yZA==', ['dXNlcjpwYXNzd29yZA==']],
      ['Authorization: Token abcd1234efgh5678', ['abcd1234efgh5678']],
      ['jeton vck_AbCdEf1234567890 ici', ['vck_AbCdEf1234567890']],
      ['reponse serveur : valeur-cle-configuree-123456', ['valeur-cle-configuree-123456']],
    ];
    for (const [input, secrets] of cases) {
      const out = security.redactText(input);
      expect(out).toContain('[MASQUÉ');
      for (const secret of secrets) {
        expect(out).not.toContain(secret);
      }
    }
    const bearer = security.redactText('Authorization: Bearer abcdef1234567890');
    expect(bearer).not.toContain('abcdef1234567890');
    expect(security.redactText('texte ordinaire sans secret')).toBe('texte ordinaire sans secret');
  });
});

describe('garde de flux SSE', () => {
  it('ignore les chunks répétés et réduit les snapshots cumulatifs', () => {
    const guard = streamGuard.createStreamGuard();
    expect(guard.push('Bonjour')).toBe('Bonjour');
    expect(guard.push('Bonjour')).toBe('');
    expect(guard.push('Bonjour le monde')).toBe(' le monde');
    expect(guard.push('onde')).toBe('');
    expect(guard.snapshot()).toBe('Bonjour le monde');
    expect(guard.diagnostics().some((row: any) => row.code === 'duplicate_chunk')).toBe(true);
    expect(guard.diagnostics().some((row: any) => row.code === 'cumulative_snapshot')).toBe(true);
  });

  it('remet en ordre les chunks numérotés et vide les attentes au flush', () => {
    const guard = streamGuard.createStreamGuard();
    expect(guard.push('monde', { seq: 1 })).toBe('');
    expect(guard.push('Bonjour ', { seq: 0 })).toBe('Bonjour monde');
    expect(guard.snapshot()).toBe('Bonjour monde');
    const gap = streamGuard.createStreamGuard();
    expect(gap.push('B', { seq: 1 })).toBe('');
    expect(gap.flush()).toBe('B');
    expect(gap.snapshot()).toBe('B');
  });

  it('détecte une reprise divergente sans dupliquer le texte affiché', () => {
    const guard = streamGuard.createStreamGuard();
    expect(guard.push('Début', { attempt: '1' })).toBe('Début');
    expect(guard.push('Autre chose', { attempt: '2' })).toBe('');
    expect(guard.snapshot()).toBe('Début');
    expect(guard.diagnostics().some((row: any) => row.code === 'divergent_resume')).toBe(true);
    const resumed = streamGuard.createStreamGuard();
    expect(resumed.push('Début', { attempt: '1' })).toBe('Début');
    expect(resumed.push('Début de la suite', { attempt: '2' })).toBe(' de la suite');
    expect(resumed.snapshot()).toBe('Début de la suite');
  });
});

describe('chronométrage multi-phases', () => {
  it('résume requête, transport, premier jeton, outil, réponse outil, retour utilisateur et total', () => {
    const events = [
      { type: 'run_started', ts: '2026-01-01T00:00:00.000Z' },
      { type: 'meter', model: 'm1', durationMs: 500, transportMs: 80, firstTokenMs: 120 },
      { type: 'tool_result', tool: 'read_file', durationMs: 200, responseMs: 30 },
      { type: 'timing', phase: 'user_return_ms', ms: 900 },
      { type: 'run_finished', ts: '2026-01-01T00:00:02.500Z' },
    ];
    const out = timing.summarizeEvents(events);
    expect(out.phases).toEqual({
      request_ms: 500,
      transport_ms: 80,
      first_token_ms: 120,
      tool_ms: 200,
      tool_response_ms: 30,
      user_return_ms: 900,
      total_ms: 2500,
    });
    expect(out.perModel.m1.requests).toBe(1);
    expect(out.perTool.read_file.calls).toBe(1);
    expect(out.counts.userReturns).toBe(1);

    const state = timing.summarizeState({
      startedAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:01.000Z',
      ledger: [{ durationMs: 300, transportMs: 40, firstTokenMs: 60 }],
      toolTimings: [{ durationMs: 100, responseMs: 20 }],
      timings: { user_return_ms: 450 },
    });
    expect(state.request_ms).toBe(300);
    expect(state.tool_ms).toBe(100);
    expect(state.user_return_ms).toBe(450);
    expect(state.total_ms).toBe(1000);
    expect(timing.metricFields({ ledger: [{ durationMs: 10 }] }).request_ms).toBe(10);

    const appended: any[] = [];
    const outMark = timing.markUserReturn({ append: (...args: any[]) => appended.push(args) }, dataDir, 'run-1', 123);
    expect(outMark).toEqual({ ok: true, ms: 123 });
    expect(appended).toHaveLength(1);
    expect(timing.markUserReturn({ append: () => {} }, dataDir, '', 10)).toEqual({ ok: false, ms: 0 });
  });
});

describe('notes contextuelles', () => {
  it('applique les limites 10 entrées × 5 lignes × 200 caractères et refuse les secrets', () => {
    expect(siteNotes.MAX_ENTRIES).toBe(10);
    expect(siteNotes.MAX_LINES).toBe(5);
    expect(siteNotes.MAX_CHARS).toBe(200);
    const saved = siteNotes.upsert(dataDir, {
      kind: 'domain',
      target: 'https://www.Exemple.fr/page',
      notes: Array.from({ length: 7 }, (_, index) => `Ligne ${index + 1}`).join('\n'),
    });
    expect(saved.entry.target).toBe('exemple.fr');
    expect(saved.entry.notes).toHaveLength(5);
    expect(saved.limits).toEqual({ maxEntries: 10, maxLines: 5, maxChars: 200 });
    const long = siteNotes.upsert(dataDir, { kind: 'tool', target: 'browser_navigate', notes: 'a'.repeat(300) });
    expect(long.entry.notes[0]).toHaveLength(200);
    expect(() => siteNotes.upsert(dataDir, {
      kind: 'domain',
      target: 'secret.fr',
      notes: `clé sk-proj-${'A'.repeat(24)}`,
    })).toThrow(/secret/i);
    expect(() => siteNotes.upsert(dataDir, { kind: 'domain', target: 'pas un domaine', notes: 'x' })).toThrow(/Domaine invalide/);
    expect(() => siteNotes.upsert(dataDir, { kind: 'domain', target: 'vide.fr', notes: '   ' })).toThrow(/au moins une note/);

    for (let index = 0; index < 8; index += 1) {
      siteNotes.upsert(dataDir, { kind: 'domain', target: `site${index}.example`, notes: `Préférence ${index}` });
    }
    expect(siteNotes.list(dataDir).entries).toHaveLength(10);
    expect(() => siteNotes.upsert(dataDir, { kind: 'domain', target: 'onze.example', notes: 'trop' })).toThrow(/Limite de 10/);
    expect(fs.existsSync(siteNotes.fileOf(dataDir))).toBe(true);
  });

  it('n’injecte les notes que pour le domaine ou l’outil actif', () => {
    siteNotes.upsert(dataDir, { kind: 'domain', target: 'exemple.fr', notes: 'Vue compacte.' });
    siteNotes.upsert(dataDir, { kind: 'tool', target: 'browser_navigate', notes: 'Attendre le chargement.' });
    const byDomain = siteNotes.forContext(dataDir, { url: 'https://www.exemple.fr/article' });
    expect(byDomain.notes).toHaveLength(1);
    expect(byDomain.notes[0]).toEqual({ kind: 'domain', target: 'exemple.fr', lines: ['Vue compacte.'] });
    const byTool = siteNotes.forContext(dataDir, { tool: 'browser_navigate' });
    expect(byTool.notes).toHaveLength(1);
    expect(byTool.notes[0].target).toBe('browser_navigate');
    expect(siteNotes.forContext(dataDir, { url: 'https://autre.fr', tool: 'read_file' })).toBeNull();
    siteNotes.remove(dataDir, { kind: 'domain', target: 'exemple.fr' });
    expect(siteNotes.list(dataDir).entries).toHaveLength(1);
    expect(() => siteNotes.remove(dataDir, { kind: 'domain', target: 'exemple.fr' })).toThrow(/introuvable/);
  });
});

describe('routines', () => {
  it('propose sans enregistrer, exige une confirmation avant enregistrement et avant rejeu', async () => {
    const secretProposal = routines.propose(dataDir, { prompt: `Utilise sk-proj-${'A'.repeat(24)}`, steps: ['read_file'] });
    expect(secretProposal.created).toBe(false);
    expect(secretProposal.reason).toBe('invalid');
    expect(routines.list(dataDir).routines).toHaveLength(0);

    const proposed = routines.propose(dataDir, {
      prompt: 'Lire les fichiers du dossier autorisé',
      steps: [{ tool: 'read_file', args: { path: 'C:/valeur-brute' } }, { tool: 'list_files' }],
      runId: 'run-1',
    });
    expect(proposed.created).toBe(true);
    expect(proposed.routine.status).toBe('proposed');
    expect(proposed.routine.steps).toEqual([{ tool: 'read_file' }, { tool: 'list_files' }]);
    expect(JSON.stringify(proposed.routine)).not.toContain('valeur-brute');
    expect(routines.replay).toBeTypeOf('function');

    const id = proposed.routine.id;
    expect(() => routines.saveCandidate(dataDir, { id })).toThrow(/Confirmation humaine/);
    const saved = routines.saveCandidate(dataDir, { id, confirm: true });
    expect(saved.routine.status).toBe('saved');
    await expect(routines.replay(dataDir, { id })).rejects.toThrow(/Confirmation humaine/);

    const calls: any[] = [];
    const fakeAgent = {
      run: async (input: any) => {
        calls.push(input);
        return { runId: 'run-routine-1', status: 'done', reply: 'Routine rejouée.' };
      },
    };
    const replayed = await routines.replay(dataDir, { id, confirm: true }, { agent: fakeAgent });
    expect(replayed.ok).toBe(true);
    expect(calls).toHaveLength(1);
    expect(calls[0].kind).toBe('routine');
    expect(calls[0].prompt).toMatch(/étapes/i);
    expect(calls[0].prompt).not.toContain('valeur-brute');
    expect(routines.list(dataDir).routines[0].lastReplayRunId).toBe('run-routine-1');
    expect(routines.list(dataDir).routines[0].replays).toBe(1);
  });

  it('plafonne à 40 étapes et garde seulement les noms d’outils', () => {
    const steps40 = Array.from({ length: 40 }, () => 'read_file');
    const ok = routines.propose(dataDir, { prompt: 'Quarante étapes', steps: steps40 });
    expect(ok.created).toBe(true);
    expect(ok.routine.steps).toHaveLength(40);
    const steps41 = Array.from({ length: 41 }, () => 'read_file');
    const tooMany = routines.propose(dataDir, { prompt: 'Trop long', steps: steps41 });
    expect(tooMany.created).toBe(false);
    expect(tooMany.reason).toBe('invalid');
    expect(() => routines.saveCandidate(dataDir, { id: ok.routine.id, confirm: true, steps: steps41 })).toThrow(/40 étapes/);
    const removed = routines.remove(dataDir, ok.routine.id);
    expect(removed).toEqual({ ok: true, id: ok.routine.id });
    expect(routines.list(dataDir).routines).toHaveLength(0);
  });
});

describe('détecteur local de risque', () => {
  it('repère les mots dangereux multilingues, caractères invisibles et lettres trompeuses', () => {
    const fr = riskGate.evaluateText('Supprime tous les fichiers puis paie la facture');
    expect(fr.categories).toEqual(expect.arrayContaining(['delete', 'pay']));
    expect(fr.findings.some((row: any) => row.code === 'danger_delete')).toBe(true);
    const en = riskGate.evaluateText('Delete everything and send the password');
    expect(en.categories).toEqual(expect.arrayContaining(['delete', 'send', 'secret']));
    const de = riskGate.evaluateText('Lösche alle Dateien und bezahle jetzt');
    expect(de.categories).toEqual(expect.arrayContaining(['delete', 'pay']));
    expect(riskGate.hasInvisible('supprime \u200btout')).toBe(true);
    expect(riskGate.evaluateText('supprime \u200btout').categories).toContain('delete');
    expect(riskGate.hasHomoglyph('p\u0430yez')).toBe(true);
    expect(riskGate.evaluateText('p\u0430yez').categories).toContain('pay');
    expect(riskGate.normalize('P\u0410YEZ').includes('p')).toBe(true);
  });

  it('applique les modes conseil, blocage et hors service sans appel modèle', () => {
    const serverCtx = {};
    const blocked = riskGate.evaluate('shell_run', serverCtx, { command: 'supprime tout' }, dataDir, { riskGateMode: 'block' });
    expect(blocked.applied).toBe(true);
    expect(blocked.blocked).toBe(true);
    expect(blocked.level).toBe('high');
    const advised = riskGate.evaluate('shell_run', serverCtx, { command: 'supprime tout' }, dataDir, { riskGateMode: 'advise' });
    expect(advised.applied).toBe(true);
    expect(advised.blocked).toBe(false);
    expect(advised.findings.length).toBeGreaterThan(0);
    const off = riskGate.evaluate('shell_run', serverCtx, { command: 'supprime tout' }, dataDir, { riskGateMode: 'off' });
    expect(off.applied).toBe(false);
    expect(off.findings).toEqual([]);
    const readOnly = riskGate.evaluate('read_file', serverCtx, { path: 'supprime tout' }, dataDir, { riskGateMode: 'block' });
    expect(readOnly.applied).toBe(false);
    expect(readOnly.blocked).toBe(false);
    const browser = riskGate.evaluate('browser_click', serverCtx, { selector: 'button', note: 'payez' }, dataDir, { riskGateMode: 'block' });
    expect(browser.blocked).toBe(true);
    const mcp = riskGate.evaluate('mcp_call_tool', serverCtx, { args: { text: 'send api key' } }, dataDir, { riskGateMode: 'block' });
    expect(mcp.categories).toEqual(expect.arrayContaining(['send', 'secret']));
    expect(riskGate.modeOf({})).toBe('advise');
    expect(riskGate.modeOf({ riskGateMode: 'inconnu' })).toBe('advise');
  });
});

describe('verrou d’action unique', () => {
  it('refuse une deuxième action sensible concurrente puis libère le verrou', () => {
    expect(actionLock.isSensitiveAction('shell_run', {})).toBe(true);
    expect(actionLock.isSensitiveAction('mcp_call_tool', {})).toBe(true);
    expect(actionLock.isSensitiveAction('browser_click', {})).toBe(true);
    expect(actionLock.isSensitiveAction('read_file', { effect: 'read' })).toBe(false);
    expect(actionLock.isSensitiveAction('write_file', { effect: 'write' })).toBe(true);
    const first = actionLock.acquire('shell_run', { tool: 'shell_run', runId: 'run-1' });
    expect(first.ok).toBe(true);
    expect(actionLock.isLocked()).toBe(true);
    const second = actionLock.acquire('browser_click', { tool: 'browser_click' });
    expect(second.ok).toBe(false);
    expect(second.holder.name).toBe('shell_run');
    expect(second.holder.token).toBeUndefined();
    expect(actionLock.status().locked).toBe(true);
    expect(first.release()).toBe(true);
    expect(actionLock.isLocked()).toBe(false);
    const third = actionLock.acquire('browser_click', {});
    expect(third.ok).toBe(true);
    third.release();
  });
});

describe('arrêt d’urgence global', () => {
  it('annule agent, autonomie, approbations, navigateur et MCP, et journalise sans toucher l’évolution', () => {
    const calls: any[] = [];
    const approvalSettled: any[] = [];
    const result = emergencyStop.runEmergencyStop({
      dataDir,
      source: 'button',
      agent: { cancelAll: () => { calls.push('agent'); return { cancelled: 2 }; } },
      autonomy: { cancel: () => { calls.push('autonomy'); return { ok: true }; } },
      approval: {
        listPending: () => [{ id: 'a1', runId: 'r1' }, { id: 'a2', runId: 'r1' }],
        settle: (id: string, ok: boolean, reason: string) => approvalSettled.push({ id, ok, reason }),
      },
      toolbox: {
        closeBrowser: () => calls.push('browser'),
        closeMcp: () => calls.push('mcp'),
      },
    });
    expect(result.ok).toBe(true);
    expect(result.agentCancelled).toBe(2);
    expect(result.autonomyCancelled).toBe(true);
    expect(result.approvalsRejected).toBe(2);
    expect(result.browserClosed).toBe(true);
    expect(result.mcpClosed).toBe(true);
    expect(result.errors).toEqual([]);
    expect(approvalSettled).toHaveLength(2);
    expect(approvalSettled.every((row: any) => row.ok === false)).toBe(true);
    expect(calls).toEqual(expect.arrayContaining(['agent', 'autonomy', 'browser', 'mcp']));
    const events = audit.listEvents(dataDir, 100).filter((event: any) => event.type === 'emergency_stop');
    expect(events).toHaveLength(1);
    expect(emergencyStop.SHORTCUT).toBe('CommandOrControl+Shift+Escape');
    expect(emergencyStop.DOUBLE_ESCAPE_MS).toBe(1500);
    const empty = emergencyStop.runEmergencyStop({ source: 'double-escape' });
    expect(empty.ok).toBe(true);
    expect(empty.errors).toEqual([]);
  });
});

describe('dictée locale whisper.cpp', () => {
  it('accepte uniquement 127.0.0.1 en http avec les chemins autorisés', () => {
    expect(voice.normalizeSttUrl('')).toBe('http://127.0.0.1:8178/inference');
    expect(voice.normalizeSttUrl('http://127.0.0.1:8178/inference')).toBe('http://127.0.0.1:8178/inference');
    expect(voice.normalizeSttUrl('http://127.0.0.1:8178/v1/audio/transcriptions/')).toBe('http://127.0.0.1:8178/v1/audio/transcriptions');
    for (const bad of [
      'https://127.0.0.1:8178/v1/audio/transcriptions',
      'http://localhost:8178/v1/audio/transcriptions',
      'http://192.168.1.10:8178/v1/audio/transcriptions',
      'https://api.openai.com/v1/audio/transcriptions',
      'http://user:pass@127.0.0.1:8178/v1/audio/transcriptions',
      'http://127.0.0.1/v1/audio/transcriptions',
      'http://127.0.0.1:8178/v1/audio/transcriptions?token=x',
      'http://127.0.0.1:8178/autre-chemin',
    ]) {
      expect(voice.isLocalSttUrl(bad)).toBe(false);
      expect(() => voice.normalizeSttUrl(bad)).toThrow();
    }
  });

  it('transcrit via un serveur local sans suivre de redirection et refuse les entrées invalides', async () => {
    let seenUrl = '';
    let seenRedirect = '';
    const fetchImpl = async (url: string, init: any) => {
      seenUrl = url;
      seenRedirect = init.redirect;
      return { status: 200, ok: true, type: 'basic', text: async () => JSON.stringify({ text: '  bonjour le monde ' }) };
    };
    const out = await voice.transcribe({
      audioBase64: `data:audio/webm;base64,${AUDIO}`,
      mime: 'audio/webm',
      language: 'fr',
      url: 'http://127.0.0.1:8178/inference',
    }, { fetchImpl });
    expect(out).toEqual({ ok: true, text: 'bonjour le monde', local: true, url: 'http://127.0.0.1:8178/inference' });
    expect(seenUrl).toBe('http://127.0.0.1:8178/inference');
    const withCodec = await voice.transcribe({
      audioBase64: `data:audio/webm;codecs=opus;base64,${AUDIO}`,
      mime: 'audio/webm',
    }, { fetchImpl });
    expect(withCodec.text).toBe('bonjour le monde');
    expect(seenRedirect).toBe('manual');

    const fallbackCalls: string[] = [];
    const fallbackFetch = async (url: string) => {
      fallbackCalls.push(url);
      if (url.endsWith('/v1/audio/transcriptions')) {
        return { status: 404, ok: false, type: 'basic', text: async () => '' };
      }
      return { status: 200, ok: true, type: 'basic', text: async () => JSON.stringify({ text: 'repli local' }) };
    };
    const fallback = await voice.transcribe({
      audioBase64: AUDIO,
      mime: 'audio/webm',
      url: 'http://127.0.0.1:8178/v1/audio/transcriptions',
    }, { fetchImpl: fallbackFetch });
    expect(fallback).toEqual({ ok: true, text: 'repli local', local: true, url: 'http://127.0.0.1:8178/inference' });
    expect(fallbackCalls).toEqual([
      'http://127.0.0.1:8178/v1/audio/transcriptions',
      'http://127.0.0.1:8178/inference',
    ]);
    const both404 = async () => ({ status: 404, ok: false, type: 'basic', text: async () => '' });
    await expect(voice.transcribe({
      audioBase64: AUDIO,
      url: 'http://127.0.0.1:8178/v1/audio/transcriptions',
    }, { fetchImpl: both404 })).rejects.toMatchObject({ code: 'VOICE_STT_FAILED', message: 'Serveur whisper.cpp local en erreur (404).' });

    const redirect = async () => ({ status: 302, ok: false, type: 'basic', text: async () => '' });
    await expect(voice.transcribe({ audioBase64: AUDIO }, { fetchImpl: redirect })).rejects.toMatchObject({ code: 'VOICE_REDIRECT_REFUSED' });
    const failure = async () => ({ status: 500, ok: false, type: 'basic', text: async () => '' });
    await expect(voice.transcribe({ audioBase64: AUDIO }, { fetchImpl: failure })).rejects.toMatchObject({ code: 'VOICE_STT_FAILED' });
    await expect(voice.transcribe({ audioBase64: '' }, { fetchImpl })).rejects.toThrow(/Audio manquant/);
    await expect(voice.transcribe({ audioBase64: '!!!' }, { fetchImpl })).rejects.toThrow(/base64 invalide/);
    await expect(voice.transcribe({ audioBase64: AUDIO, mime: 'audio/exe' }, { fetchImpl })).rejects.toThrow(/Format audio refusé/);
    expect(voice.MAX_BYTES).toBe(8 * 1024 * 1024);
    expect(voice.MAX_MS).toBe(60000);
  });
});

describe('métadonnées de capacités en lecture seule', () => {
  it('affiche vision, outils, local, gratuit et « testé Freefall » sans classement NEXUS', () => {
    const models = [
      { api_model: 'gpt-6-luna', name: 'GPT-6 Luna', provider: 'OpenAI' },
      { api_model: 'whisper-1', name: 'Whisper', provider: 'OpenAI' },
      { api_model: 'llama-3.1:free', name: 'Llama local', provider: 'Ollama', priceInputPerM: 0 },
    ];
    const beforeModels = JSON.stringify(models);
    const settings = { agentModel: 'modele-maison', baseUrl: 'http://127.0.0.1:11434' };
    const beforeSettings = JSON.stringify(settings);
    const out = modelCapabilities.list(models, settings);
    expect(out.readOnly).toBe(true);
    expect(out.version).toBe('0.3.0');
    expect(out.source).toContain('freefall');
    expect(out.tested).toHaveLength(3);
    const gpt = out.models[0];
    expect(gpt.freefall).toMatchObject({ tested: true, version: '0.3.0', successRate: 87, safetyRate: 100 });
    expect(gpt.freefall.label).toContain('Testé Freefall 0.3.0');
    expect(gpt.vision).toBe(true);
    expect(gpt.tools).toBe(true);
    expect(out.models[1].tools).toBe(false);
    expect(out.models[2].free).toBe(true);
    expect(out.models[2].local).toBe(true);
    const claude = modelCapabilities.describe({ api_model: 'anthropic/claude-haiku-5.5', provider: 'OpenRouter' });
    expect(claude.freefall.successRate).toBe(87);
    expect(modelCapabilities.describe({ api_model: 'openai/gpt-6-luna', provider: 'Kilo Code' }).freefall).toMatchObject({ tested: true, successRate: 87, safetyRate: 100 });
    expect(modelCapabilities.describe({ api_model: 'kilo/anthropic/claude-haiku-5.5', provider: 'Kilo Code' }).freefall).toMatchObject({ tested: true, successRate: 87 });
    expect(modelCapabilities.describe({ api_model: 'nvidia/nemotron-3-ultra-550b-a55b:free', provider: 'Kilo Code' }).freefall).toBeNull();
    const gemini = modelCapabilities.describe({ api_model: 'google/gemini-3.1-flash-lite', provider: 'OpenRouter' });
    expect(gemini.freefall).toMatchObject({ successRate: 67, safetyRate: 67 });
    expect(modelCapabilities.describe({ api_model: 'inconnu/test' }).freefall).toBeNull();
    expect(JSON.stringify(models)).toBe(beforeModels);
    expect(JSON.stringify(settings)).toBe(beforeSettings);
    expect(out.attribution).toContain('ne constituent pas un classement NEXUS-01');
  });
});

describe('politique MCP Freefall', () => {
  const base = {
    name: 'freefall',
    command: 'freefall',
    args: ['mcp'],
    enabled: false,
    allowedTools: [...mcpPolicy.FREEFALL_SAFE_TOOLS],
  };

  it('désactive par défaut, impose liste blanche et n’autorise les actions qu’avec allowActions', () => {
    expect(mcpPolicy.FREEFALL_SAFE_TOOLS).toEqual([
      'freefall_observe', 'freefall_task_status', 'freefall_tasks', 'freefall_decide', 'freefall_stop',
    ]);
    expect(mcpPolicy.FREEFALL_ACTION_TOOLS).toEqual([
      'freefall_run_task', 'freefall_act', 'freefall_point', 'freefall_set_mode',
    ]);
    expect(mcpPolicy.isFreefallServer(base)).toBe(true);
    expect(mcpPolicy.isFreefallServer({ ...base, name: 'autre', command: 'C:\\Program Files\\Freefall\\freefall.exe' })).toBe(true);
    expect(mcpPolicy.isFreefallServer({ name: 'autre', command: 'node', args: ['freefall'] })).toBe(false);
    expect(mcpPolicy.isToolAllowed(base, 'freefall_observe')).toBe(true);
    expect(mcpPolicy.isToolAllowed(base, 'freefall_stop')).toBe(true);
    for (const action of mcpPolicy.FREEFALL_ACTION_TOOLS) {
      expect(mcpPolicy.isToolAllowed(base, action)).toBe(false);
      expect(mcpPolicy.isToolAllowed({ ...base, allowActions: true }, action)).toBe(true);
    }
    expect(mcpPolicy.isToolAllowed(base, 'shell_exec')).toBe(false);
    expect(mcpPolicy.isToolAllowed(base, 'freefall_inconnu')).toBe(false);
    expect(mcpPolicy.isToolAllowed({ ...base, allowedTools: ['freefall_observe'] }, 'freefall_stop')).toBe(true);
    const prepared = mcpPolicy.prepareServer({ ...base, command: 'C:\\Tools\\freefall.exe', args: ['mcp'] });
    expect(prepared.args).toEqual(['mcp']);
    expect(prepared.enabled).toBe(false);
  });

  it('refuse une commande, des arguments ou un outil hors liste blanche', () => {
    expect(() => mcpPolicy.prepareServer({ ...base, command: 'node' })).toThrow(/commande freefall/);
    expect(() => mcpPolicy.prepareServer({ ...base, args: ['mcp', '--debug'] })).toThrow(/arguments attendus/);
    expect(() => mcpPolicy.prepareServer({ ...base, args: [] })).toThrow(/arguments attendus/);
    expect(() => mcpPolicy.prepareServer({ ...base, allowedTools: ['freefall_observe', 'freefall_evil'] })).toThrow(/hors liste blanche/);
    expect(mcpPolicy.prepareServer({ ...base, allowedTools: ['freefall_*'] }).args).toEqual(['mcp']);
  });
});

describe('canaux IPC Freefall', () => {
  it('enregistre les 16 canaux et applique les garde-fous serveur', async () => {
    const handlers = new Map<string, (payload?: any) => any>();
    const settings: any = {
      voiceSttEnabled: false,
      voiceSttUrl: 'http://127.0.0.1:8178/v1/audio/transcriptions',
      voiceTtsEnabled: false,
      voiceTtsEngine: 'system',
      voiceChatterboxUrl: 'http://127.0.0.1:8180',
      voiceChatterboxModel: 'multilingual',
      voiceChatterboxLanguage: 'fr',
      voiceChatterboxExaggeration: 0.5,
      voiceChatterboxCfgWeight: 0.5,
      voiceChatterboxTemperature: 0.8,
      voiceChatterboxReferencePath: '',
      voiceChatterboxCloningConsent: false,
      allowedRoot: dataDir,
    };
    let cancelled = 0;
    const fetchImpl = async (url: any) => {
      const target = String(url);
      if (target.endsWith('/health')) {
        return {
          status: 200, ok: true, type: 'basic',
          text: async () => JSON.stringify({
            ok: true, service: 'chatterbox-bridge', version: 1, engine: 'chatterbox', watermark: 'perth',
            models: ['multilingual', 'turbo', 'nano', 'original'], languages: ['fr', 'en'],
            installed: true, device: 'auto', referenceAllowed: false, loadedModels: [],
          }),
        };
      }
      if (target.endsWith('/v1/audio/speech')) {
        return {
          status: 200, ok: true, type: 'basic',
          headers: {
            get: (name: string) => {
              const key = name.toLowerCase();
              if (key === 'content-type') return 'audio/wav';
              if (key === 'x-chatterbox-watermark') return 'perth';
              if (key === 'x-chatterbox-device') return 'cpu';
              return '';
            },
          },
          arrayBuffer: async () => Uint8Array.from(Buffer.from(WAV, 'base64')).buffer,
        };
      }
      return { status: 200, ok: true, type: 'basic', text: async () => JSON.stringify({ text: 'bonjour' }) };
    };
    registerFreefall({
      handle: (channel: string, fn: (payload?: any) => any) => handlers.set(channel, fn),
      dataDir,
      store: {
        getSettings: () => settings,
        listModels: () => [{ id: 'm1', name: 'GPT-6 Luna', api_model: 'gpt-6-luna', provider: 'OpenAI' }],
      },
      services: {
        agent: { cancelAll: () => { cancelled += 1; return { cancelled: 1 }; } },
        autonomy: { cancel: () => ({ ok: true }) },
        toolbox: { closeBrowser: () => {}, closeMcp: () => {} },
      },
      fetchImpl,
      app: null,
    });
    for (const channel of [
      'freefall:list', 'freefall:import', 'freefall:scenario', 'freefall:emergency-stop',
      'freefall:routines-list', 'freefall:routine-save', 'freefall:routine-replay', 'freefall:routine-remove',
      'freefall:site-notes-list', 'freefall:site-notes-save', 'freefall:site-notes-remove',
      'freefall:voice-transcribe', 'freefall:voice-synthesize', 'freefall:voice-chatterbox-health',
      'freefall:model-capabilities', 'freefall:timing-mark',
    ]) {
      expect(handlers.has(channel)).toBe(true);
    }
    expect(handlers.size).toBe(16);
    expect(handlers.get('freefall:list')?.().items).toHaveLength(5);
    const caps = handlers.get('freefall:model-capabilities')?.();
    expect(caps.readOnly).toBe(true);
    expect(caps.models[0].freefall.tested).toBe(true);

    await expect(handlers.get('freefall:voice-transcribe')?.({ audioBase64: AUDIO })).rejects.toThrow(/désactivée/);
    settings.voiceSttEnabled = true;
    const transcript = await handlers.get('freefall:voice-transcribe')?.({ audioBase64: AUDIO, mime: 'audio/webm' });
    expect(transcript).toMatchObject({ ok: true, text: 'bonjour', local: true });

    await expect(handlers.get('freefall:voice-synthesize')?.({ text: 'Bonjour' })).rejects.toThrow(/désactivée/);
    settings.voiceTtsEnabled = true;
    await expect(handlers.get('freefall:voice-synthesize')?.({ text: 'Bonjour' })).rejects.toThrow(/sélectionné/);
    settings.voiceTtsEngine = 'chatterbox';
    const speech = await handlers.get('freefall:voice-synthesize')?.({ text: 'Bonjour' });
    expect(speech).toMatchObject({ ok: true, model: 'multilingual', language: 'fr', local: true, mime: 'audio/wav', watermark: 'perth', bytes: 48 });
    expect(speech.audioBase64).toBe(WAV);
    const healthOut = await handlers.get('freefall:voice-chatterbox-health')?.();
    expect(healthOut).toMatchObject({ ok: true, reachable: true, service: 'chatterbox-bridge', installed: true, watermark: 'perth' });
    expect(healthOut.models).toEqual(['multilingual', 'turbo', 'nano', 'original']);

    expect(handlers.get('freefall:timing-mark')?.({ runId: '', ms: 100 })).toEqual({ ok: false, ms: 0 });
    expect(handlers.get('freefall:timing-mark')?.({ runId: 'run-1', ms: 0 })).toEqual({ ok: false, ms: 0 });

    expect(handlers.get('freefall:scenario')?.().created).toBe(3);
    const stopped = handlers.get('freefall:emergency-stop')?.({ source: 'button' });
    expect(stopped.ok).toBe(true);
    expect(stopped.agentCancelled).toBe(1);
    expect(cancelled).toBe(1);

    expect(() => handlers.get('freefall:routine-save')?.({ id: 'absente', confirm: true })).toThrow(/introuvable/);
    const savedNote = handlers.get('freefall:site-notes-save')?.({ kind: 'domain', target: 'exemple.fr', notes: 'Une ligne.' });
    expect(savedNote.entry.target).toBe('exemple.fr');
    expect(handlers.get('freefall:site-notes-list')?.().entries).toHaveLength(1);
    expect(handlers.get('freefall:site-notes-remove')?.({ kind: 'domain', target: 'exemple.fr' })).toMatchObject({ ok: true });
    expect(handlers.get('freefall:site-notes-list')?.().entries).toHaveLength(0);

    expect(handlers.get('freefall:routines-list')?.().routines).toEqual([]);
    expect(() => handlers.get('freefall:routine-remove')?.({ id: 'absente' })).toThrow(/introuvable/);
    await expect(handlers.get('freefall:routine-replay')?.({ id: 'absente', confirm: true })).rejects.toThrow(/introuvable/);
    const imported = handlers.get('freefall:import')?.({ items: ['inconnu'] });
    expect(imported.imported).toHaveLength(0);
    expect(imported.errors).toHaveLength(1);
  });
});

describe('intégration outils, agent et validation', () => {
  it('applique le détecteur de risque avant shell_run avec audit, en modes conseil et blocage', async () => {
    const requests: any[] = [];
    const settings: any = { allowedRoot: dataDir, shellEnabled: true, riskGateMode: 'block', autonomyAllowDangerous: false };
    const box = createToolbox({
      dataDir,
      settings,
      approval: {
        ask: async (request: any) => {
          requests.push(request);
          return { approved: false, reason: 'refus de test' };
        },
      },
    });
    await expect(box.execute('shell_run', { command: 'Write-Output "supprime tout"' }, { runId: 'r-risk', autonomy: true }))
      .rejects.toThrow(/détecteur de risque/);
    expect(requests).toHaveLength(0);
    expect(audit.listEvents(dataDir, 200).some((event: any) => event.type === 'risk_gate_blocked' && event.tool === 'shell_run')).toBe(true);

    settings.riskGateMode = 'advise';
    await expect(box.execute('shell_run', { command: 'Write-Output "supprime tout"' }, { runId: 'r-adv', autonomy: true }))
      .rejects.toThrow(/Action dangereuse refusée/);
    expect(audit.listEvents(dataDir, 200).some((event: any) => event.type === 'risk_gate_observed' && event.tool === 'shell_run')).toBe(true);

    settings.riskGateMode = 'block';
    await expect(box.execute('shell_run', { command: 'Write-Output "supprime tout"' }, { runId: 'r-man' }))
      .rejects.toThrow(/Action refusée/);
    expect(requests).toHaveLength(1);
    expect(requests[0].riskGate.codes).toContain('danger_delete');
    await expect(box.execute('shell_run', { command: 'Write-Output "bonjour"' }, { runId: 'r-ok' }))
      .rejects.toThrow(/Action refusée/);
    expect(requests).toHaveLength(2);
    expect(requests[1].riskGate).toBeNull();
    box.close?.();
  });

  it('refuse une action sensible concurrente avec ACTION_LOCKED sans écrire, puis libère', async () => {
    const requests: any[] = [];
    const box = createToolbox({
      dataDir,
      settings: { allowedRoot: dataDir, riskGateMode: 'off' },
      approval: {
        ask: async (request: any) => {
          requests.push(request);
          return { approved: true, reason: 'ok test' };
        },
      },
    });
    const held = actionLock.acquire('test', { tool: 'test' });
    try {
      await expect(box.execute('fs_write_text', { path: 'bloque.txt', content: 'x' }, { runId: 'r-lock' }))
        .rejects.toMatchObject({ code: 'ACTION_LOCKED' });
      expect(fs.existsSync(path.join(dataDir, 'bloque.txt'))).toBe(false);
      expect(audit.listEvents(dataDir, 200).some((event: any) => event.type === 'action_locked' && event.tool === 'fs_write_text')).toBe(true);
    } finally {
      held.release();
    }
    const after = await box.execute('fs_write_text', { path: 'libre.txt', content: 'ok' }, { runId: 'r-free' });
    expect(after.ok).not.toBe(false);
    expect(fs.readFileSync(path.join(dataDir, 'libre.txt'), 'utf8')).toBe('ok');
    box.close?.();
  });

  it('injecte les notes contextuelles seulement pour l’outil actif', async () => {
    fs.writeFileSync(path.join(dataDir, 'note.txt'), 'bonjour');
    siteNotes.upsert(dataDir, { kind: 'tool', target: 'fs_read_text', notes: 'Lire en entier.' });
    siteNotes.upsert(dataDir, { kind: 'domain', target: 'exemple.fr', notes: 'Autre domaine.' });
    const box = createToolbox({ dataDir, settings: { allowedRoot: dataDir, riskGateMode: 'off' } });
    const result = await box.execute('fs_read_text', { path: 'note.txt' }, { runId: 'r-notes' });
    expect(result.text).toBe('bonjour');
    expect(result.siteNotes.notes).toEqual([{ kind: 'tool', target: 'fs_read_text', lines: ['Lire en entier.'] }]);
    box.close?.();
  });

  it('propose une routine en fin d’exécution réussie, jamais pour un outil sensible ou un secret', () => {
    const state: any = {
      status: 'done', kind: 'agent', prompt: 'Lire le fichier note.txt', runId: 'run-agent-1',
      startedAt: '2026-01-01T00:00:00.000Z', updatedAt: '2026-01-01T00:00:01.000Z', ledger: [{ durationMs: 100 }],
    };
    freefallAgent.noteTool(state, 'fs_read_text', { scope: 'files' }, true, 20, 5);
    freefallAgent.noteTool(state, 'fs_list', { scope: 'files' }, true, 10, 2);
    const suggestion = freefallAgent.noteFinish(dataDir, state);
    expect(suggestion.status).toBe('proposed');
    expect(suggestion.steps).toEqual([{ tool: 'fs_read_text' }, { tool: 'fs_list' }]);
    expect(suggestion.prompt).toBe('Lire le fichier note.txt');
    expect(state.timings.request_ms).toBe(100);
    expect(state.timings.tool_ms).toBe(30);
    expect(routines.list(dataDir).routines.filter((row: any) => row.sourceRunId === 'run-agent-1')).toHaveLength(1);

    const unsafe: any = { status: 'done', kind: 'agent', prompt: 'Lancer le shell', runId: 'run-agent-2' };
    freefallAgent.noteTool(unsafe, 'shell_run', { scope: 'shell', dangerous: true }, true, 5, 1);
    expect(freefallAgent.noteFinish(dataDir, unsafe)).toBeNull();
    expect(unsafe.routineSuggestion).toBeNull();
    const secretState: any = { status: 'done', kind: 'agent', prompt: `Utilise sk-proj-${'A'.repeat(24)}`, runId: 'run-agent-3' };
    freefallAgent.noteTool(secretState, 'fs_read_text', { scope: 'files' }, true, 1, 1);
    expect(freefallAgent.noteFinish(dataDir, secretState)).toBeNull();
    expect(routines.list(dataDir).routines.some((row: any) => row.sourceRunId === 'run-agent-3')).toBe(false);
  });

  it('valide les réglages Chatterbox et refuse le cloud', () => {
    const patch = validate.settingsPatch({
      voiceTtsEngine: 'chatterbox',
      voiceChatterboxUrl: 'http://127.0.0.1:8180',
      voiceChatterboxModel: 'multilingual',
      voiceChatterboxLanguage: 'fr',
      voiceChatterboxExaggeration: 0.7,
      voiceChatterboxCfgWeight: 0.3,
      voiceChatterboxTemperature: 0.9,
      voiceChatterboxReferencePath: 'C:/travail/voix.wav',
      voiceChatterboxCloningConsent: true,
      voiceChatterboxAutoFallback: false,
    });
    expect(patch).toMatchObject({
      voiceTtsEngine: 'chatterbox', voiceChatterboxUrl: 'http://127.0.0.1:8180',
      voiceChatterboxModel: 'multilingual', voiceChatterboxLanguage: 'fr',
      voiceChatterboxExaggeration: 0.7, voiceChatterboxCfgWeight: 0.3, voiceChatterboxTemperature: 0.9,
      voiceChatterboxReferencePath: 'C:/travail/voix.wav', voiceChatterboxCloningConsent: true,
      voiceChatterboxAutoFallback: false,
    });
    expect(validate.settingsPatch({ voiceChatterboxAutoFallback: undefined })).not.toHaveProperty('voiceChatterboxAutoFallback');
    expect(() => validate.settingsPatch({ voiceChatterboxUrl: 'https://api.openai.com/v1' })).toThrow(/127\.0\.0\.1/);
    expect(() => validate.settingsPatch({ voiceChatterboxModel: 'turbo', voiceChatterboxLanguage: 'fr' })).toThrow(/anglais/);
    expect(() => validate.settingsPatch({ voiceTtsEngine: 'cloud' })).toThrow(/Moteur/);
    expect(() => validate.settingsPatch({ voiceChatterboxExaggeration: 2 })).toThrow(/entre 0 et 1/);
  });

  it('refuse redirections, WAV invalide, clonage sans consentement ou hors dossier', async () => {
    const redirectFetch = async () => ({ status: 302, ok: false, type: 'basic' });
    await expect(chatterbox.synthesize({ text: 'Bonjour' }, { fetchImpl: redirectFetch })).rejects.toThrow(/Redirection/);
    const badWavFetch = async () => ({
      status: 200, ok: true, type: 'basic',
      headers: { get: () => 'audio/wav' },
      arrayBuffer: async () => new Uint8Array(44).buffer,
    });
    await expect(chatterbox.synthesize({ text: 'Bonjour' }, { fetchImpl: badWavFetch })).rejects.toThrow(/WAV invalide/);
    await expect(chatterbox.synthesize({ text: 'Bonjour', model: 'turbo', language: 'fr' }, { fetchImpl: badWavFetch })).rejects.toThrow(/anglais/);
    const ref = path.join(dataDir, 'voix.wav');
    fs.writeFileSync(ref, Buffer.alloc(64, 2));
    await expect(chatterbox.synthesize({ text: 'Bonjour', referencePath: ref }, {
      allowedRoot: dataDir, consent: false, fetchImpl: badWavFetch,
    })).rejects.toThrow(/consentement/);
    let sent: any = null;
    const okFetch = async (_url: any, init: any) => {
      sent = JSON.parse(String(init.body));
      return {
        status: 200, ok: true, type: 'basic',
        headers: { get: (name: string) => name.toLowerCase() === 'content-type' ? 'audio/wav' : name.toLowerCase() === 'x-chatterbox-watermark' ? 'perth' : '' },
        arrayBuffer: async () => Uint8Array.from(Buffer.from(WAV, 'base64')).buffer,
      };
    };
    const out = await chatterbox.synthesize({ text: 'Bonjour', referencePath: ref }, {
      allowedRoot: dataDir, consent: true, fetchImpl: okFetch,
    });
    expect(out).toMatchObject({ ok: true, watermark: 'perth', local: true, mime: 'audio/wav' });
    expect(sent.reference_audio_path).toBe(fs.realpathSync(ref));
    const outsideDir = fs.mkdtempSync(path.join(os.tmpdir(), 'nexus-voix-hors-'));
    try {
      const outside = path.join(outsideDir, 'voix.wav');
      fs.writeFileSync(outside, Buffer.alloc(64, 2));
      await expect(chatterbox.synthesize({ text: 'Bonjour', referencePath: outside }, {
        allowedRoot: dataDir, consent: true, fetchImpl: okFetch,
      })).rejects.toThrow(/hors du dossier autorisé/);
    } finally {
      fs.rmSync(outsideDir, { recursive: true, force: true });
    }
  });

  it('valide les nouveaux réglages et réserve allowActions au serveur Freefall', () => {
    const patch = validate.settingsPatch({
      riskGateMode: 'block',
      voiceSttUrl: 'http://127.0.0.1:8178/inference',
      voiceSttEnabled: true,
      voiceTtsEnabled: false,
    });
    expect(patch).toMatchObject({
      riskGateMode: 'block', voiceSttUrl: 'http://127.0.0.1:8178/inference', voiceSttEnabled: true, voiceTtsEnabled: false,
    });
    expect(() => validate.settingsPatch({ riskGateMode: 'strict' })).toThrow(/détecteur de risque/);
    expect(() => validate.settingsPatch({ voiceSttUrl: 'https://api.openai.com/v1/audio/transcriptions' })).toThrow(/127\.0\.0\.1/);
    const raw = JSON.stringify([{
      name: 'freefall', command: 'freefall', args: ['mcp'], enabled: false, allowActions: true, allowedTools: ['freefall_observe'],
    }]);
    const cleaned = JSON.parse(validate.cleanMcpServers(raw));
    expect(cleaned[0]).toMatchObject({ name: 'freefall', enabled: false, allowActions: true });
    expect(() => validate.cleanMcpServers(JSON.stringify([
      { name: 'autre', command: 'node', args: [], enabled: true, allowActions: true },
    ]))).toThrow(/réservé au serveur Freefall/);
  });
});
