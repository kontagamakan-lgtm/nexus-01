/* eslint-disable @typescript-eslint/no-explicit-any */
import { afterEach, describe, expect, it } from 'vitest';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import zlib from 'node:zlib';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import {
  createNodeProcessRunner,
  createRealCrypto,
  startHttpServer,
  startLocalProvider,
} from './helpers/backend-fixtures';

const require = createRequire(import.meta.url);
const store = require('../electron/store.cjs') as any;
const requestsModule = require('../electron/requests.cjs') as any;
const budget = require('../electron/budget.cjs') as any;
const vault = require('../electron/vault.cjs') as any;
const extract = require('../electron/extract.cjs') as any;
const docIndex = require('../electron/doc-index.cjs') as any;
const ocr = require('../electron/ocr.cjs') as any;
const browserTools = require('../electron/browser-tools.cjs') as any;
const createShellTools = require('../electron/shell-tools.cjs').createShellTools as any;
const createToolbox = require('../electron/tools.cjs').createToolbox as any;
const approvalModule = require('../electron/approval.cjs') as any;
const proposals = require('../electron/proposals.cjs') as any;
const scheduler = require('../electron/scheduler.cjs') as any;
const projectMemory = require('../electron/project-memory.cjs') as any;
const evolution = require('../electron/evolution.cjs') as any;
const audit = require('../electron/audit.cjs') as any;
const autonomyModule = require('../electron/autonomy.cjs') as any;
const backup = require('../electron/backup.cjs') as any;
const context = require('../electron/context.cjs') as any;
const memory = require('../electron/memory.cjs') as any;
const artifacts = require('../electron/artifacts.cjs') as any;
const tempDirs: string[] = [];

function tempDir(prefix = 'nexus-ops-'): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
  tempDirs.push(dir);
  return dir;
}

async function initArtifacts(dir: string) {
  const bridge = createRealCrypto();
  const state = await artifacts.init({
    dir,
    encrypt: bridge.encrypt,
    decrypt: bridge.decrypt,
  });
  expect(state).toMatchObject({ ok: true, mode: 'sealed' });
}

afterEach(() => {
  artifacts.reset();
  for (const dir of tempDirs.splice(0)) {
    try {
      fs.rmSync(dir, { recursive: true, force: true });
    } catch {
      // Dossier temporaire déjà supprimé.
    }
  }
});

describe('contexte, routeur, budget et fournisseurs chiffrés', () => {
  it('tronque le contexte ancien en gardant le système et les derniers messages', () => {
    const messages = [{ role: 'system', content: 'SYSTEME' }];
    for (let index = 0; index < 12; index += 1) {
      messages.push({ role: index % 2 === 0 ? 'user' : 'assistant', content: `${'x'.repeat(900)} message ${index}` });
    }
    const trimmed = context.trimMessages(messages, 1500);
    expect(trimmed.length).toBeLessThan(messages.length);
    expect(trimmed[0].role).toBe('system');
    expect(trimmed[0].content).toBe('SYSTEME');
    const joined = trimmed.map((message: any) => message.content).join('\n');
    expect(joined).toContain('message 11');
    expect(trimmed.some((message: any) => /résumé|résum/i.test(message.content))).toBe(true);
  });

  it('bascule sur un fournisseur de secours, chiffre les clés et bloque au plafond', async () => {
    const dataDir = tempDir('nexus-data-');
    await initArtifacts(dataDir);
    const dir = tempDir('nexus-store-');
    const bridge = createRealCrypto();
    await store.init({ dir, encrypt: bridge.encrypt, decrypt: bridge.decrypt });
    const primary = await startLocalProvider({
      replies: [{ status: 401, error: 'clé principale refusée' }],
    });
    const backup = await startLocalProvider({ replies: ['bonjour secours'] });
    try {
      store.saveSettings({
        apiKey: 'sk-primary-1234567890',
        baseUrl: primary.baseUrl,
        agentModel: 'model-a',
        providers: [{ name: 'Secours', baseUrl: backup.baseUrl, model: 'model-b', apiKey: 'sk-secours-1234567890', enabled: true }],
        priceInputPerM: 1000,
        priceOutputPerM: 2000,
        timeoutMs: 5000,
      });
      await store.flush();
      const raw = fs.readFileSync(path.join(dir, 'nexus-01-data.json'), 'utf8');
      expect(raw).not.toContain('sk-primary-1234567890');
      expect(raw).not.toContain('sk-secours-1234567890');
      const settings = store.getSettings();
      expect(settings.providers[0].apiKey).toBe('sk-secours-1234567890');
      const redacted = store.redactedSettings();
      expect(redacted.providers[0].hasKey).toBe(true);
      expect(redacted.providers[0].apiKey).toBeUndefined();
      const exported = JSON.stringify(store.exportPayload());
      expect(exported).not.toContain('sk-primary-1234567890');
      expect(exported).not.toContain('sk-secours-1234567890');

      const requests = requestsModule.createRequests({ dataDir });
      const answer = await requests.chat({
        settings,
        model: 'model-a',
        messages: [{ role: 'user', content: 'salut' }],
        maxTokens: 128,
        timeoutMs: 5000,
      });
      expect(answer.content).toBe('bonjour secours');
      expect(answer.route.label).toBe('Secours');
      expect(answer.attempts.length).toBe(2);
      expect(answer.attempts[0].ok).toBe(false);
      expect(primary.requests).toHaveLength(1);
      expect(primary.requests[0]).toMatchObject({
        method: 'POST',
        url: '/v1/chat/completions',
        authorization: 'Bearer sk-primary-1234567890',
        body: { model: 'model-a' },
      });
      expect(backup.requests).toHaveLength(1);
      expect(backup.requests[0]).toMatchObject({
        method: 'POST',
        url: '/v1/chat/completions',
        authorization: 'Bearer sk-secours-1234567890',
        body: { model: 'model-b' },
      });
      expect(backup.requests[0]?.body?.messages).toContainEqual({ role: 'user', content: 'salut' });
      expect(answer.costUsd).toBeGreaterThan(0);
      const summary = budget.summary(dataDir, settings);
      expect(summary.weekUsd).toBeGreaterThan(0);
      expect(summary.monthUsd).toBeGreaterThan(0);
      const callsBefore = backup.requests.length;
      const blocked = requests.chat({
        settings: { ...settings, weeklyBudgetUsd: 0.000001 },
        model: 'model-a',
        messages: [{ role: 'user', content: 'encore' }],
        maxTokens: 128,
      });
      await expect(blocked).rejects.toMatchObject({ code: 'BUDGET' });
      expect(backup.requests.length).toBe(callsBefore);
    } finally {
      await primary.close();
      await backup.close();
    }
  });

  it('sépare les dépenses par semaine et par mois', async () => {
    const dataDir = tempDir('nexus-data-');
    await initArtifacts(dataDir);
    const settings = { weeklyBudgetUsd: 10, monthlyBudgetUsd: 15, priceInputPerM: 1000, priceOutputPerM: 2000 };
    const dec = new Date('2026-12-15T12:00:00Z');
    const jan = new Date('2026-01-10T12:00:00Z');
    budget.record(dataDir, settings, { promptTokens: 1000, completionTokens: 0, at: dec.toISOString() });
    budget.record(dataDir, settings, { promptTokens: 2000, completionTokens: 0, at: jan.toISOString() });
    const decCheck = budget.check(dataDir, settings, 0, dec);
    expect(decCheck.weekUsd).toBeCloseTo(1, 5);
    expect(decCheck.monthUsd).toBeCloseTo(1, 5);
    const janCheck = budget.check(dataDir, settings, 0, jan);
    expect(janCheck.weekUsd).toBeCloseTo(2, 5);
    expect(janCheck.monthUsd).toBeCloseTo(2, 5);
    expect(budget.weekKey(dec)).toMatch(/^2026-W\d{2}$/);
    expect(budget.monthKey(dec)).toBe('2026-12');
    expect(budget.check(dataDir, { ...settings, weeklyBudgetUsd: 0.5 }, 0, dec).ok).toBe(false);
    expect(budget.check(dataDir, { ...settings, monthlyBudgetUsd: 2.5 }, 0, jan).ok).toBe(true);
  });
});

describe('coffre, extraction, index, OCR, navigateur et shell', () => {
  it('chiffre le coffre, masque les secrets, gère TOTP et sauvegarde', async () => {
    const dataDir = tempDir('nexus-data-');
    await initArtifacts(dataDir);
    vault.create(dataDir, 'mot-de-passe-solide-42');
    const entry = vault.addEntry(dataDir, {
      service: 'GitHub',
      username: 'moi',
      password: 'secret-tres-prive-987',
      url: 'https://github.com',
      notes: 'compte perso',
      totpSecret: 'GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ',
    });
    expect(entry.password).toMatch(/^•+$/);
    expect(entry.hasPassword).toBe(true);
    expect(JSON.stringify(entry)).not.toContain('secret-tres-prive-987');
    expect(vault.list(dataDir).length).toBe(1);
    expect(vault.getEntry(dataDir, entry.id).password).toMatch(/^•+$/);
    expect(vault.getEntry(dataDir, entry.id, { reveal: true }).password).toBe('secret-tres-prive-987');
    const rawFile = fs.readFileSync(vault.vaultFile(dataDir), 'utf8');
    expect(rawFile).not.toContain('GitHub');
    expect(rawFile).not.toContain('secret-tres-prive-987');
    const vaultHeader = JSON.parse(rawFile);
    expect(vaultHeader.params).toEqual({ N: 131072, r: 8, p: 1 });
    const rfc = vault.totpCode('GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ', { now: 59000, digits: 8 });
    expect(rfc.code).toBe('94287082');
    const current = vault.totp(dataDir, entry.id);
    expect(current.code).toMatch(/^\d{6}$/);
    const generated = vault.generatePassword({ length: 24 });
    expect(generated.length).toBe(24);
    expect(/[A-Z]/.test(generated) && /[a-z]/.test(generated) && /\d/.test(generated)).toBe(true);
    const log = JSON.stringify(vault.auditLog(dataDir));
    expect(log).not.toContain('secret-tres-prive-987');
    const saved = vault.backup(dataDir);
    expect(fs.existsSync(saved.file)).toBe(true);
    vault.lock(dataDir);
    expect(() => vault.list(dataDir)).toThrow(/verrouill/i);
    expect(() => vault.unlock(dataDir, 'mauvais-mot-de-passe')).toThrow(/incorrect/i);
    expect(vault.unlock(dataDir, 'mot-de-passe-solide-42').unlocked).toBe(true);
    vault.lock(dataDir);
  });

  it('ouvre un coffre avec l’ancien scrypt puis le réécrit avec la nouvelle configuration', async () => {
    const dataDir = tempDir('nexus-data-');
    await initArtifacts(dataDir);
    const password = 'mot-de-passe-solide-42';
    const legacy = { N: 16384, r: 8, p: 1 };
    const salt = crypto.randomBytes(16);
    const nonce = crypto.randomBytes(12);
    const key = crypto.scryptSync(password, salt, 32, {
      N: legacy.N,
      r: legacy.r,
      p: legacy.p,
      maxmem: 128 * 1024 * 1024,
    });
    const header = {
      magic: 'NEXUSVLT1',
      version: 1,
      kdf: 'scrypt',
      params: legacy,
      salt: salt.toString('base64'),
      nonce: nonce.toString('base64'),
    };
    const cipher = crypto.createCipheriv('aes-256-gcm', key, nonce);
    cipher.setAAD(Buffer.from(JSON.stringify(header), 'utf8'));
    const ciphertext = Buffer.concat([
      cipher.update(Buffer.from(JSON.stringify({ entries: [] }), 'utf8')),
      cipher.final(),
    ]);
    fs.writeFileSync(
      path.join(dataDir, 'vault.enc'),
      JSON.stringify({
        ...header,
        tag: cipher.getAuthTag().toString('base64'),
        ciphertext: ciphertext.toString('base64'),
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      }),
    );
    expect(vault.unlock(dataDir, password).unlocked).toBe(true);
    expect(vault.list(dataDir)).toEqual([]);
    const upgraded = JSON.parse(fs.readFileSync(vault.vaultFile(dataDir), 'utf8'));
    expect(upgraded.params).toEqual({ N: 131072, r: 8, p: 1 });
    vault.lock(dataDir);
  });

  it('refuse les archives ZIP piégées et les faux documents trop volumineux', () => {
    const many = Object.fromEntries(
      Array.from({ length: 1001 }, (_, index) => [`fichier-${index}.xml`, 'ok']),
    );
    expect(() => extract.readZipEntries(makeZip(many))).toThrow(/entrées/i);
    expect(() =>
      extract.readZipEntries(makeZip({ 'word/document.xml': 'a'.repeat(17 * 1024 * 1024) })),
    ).toThrow(/volumineuse/i);
    expect(() =>
      extract.readZipEntries(
        makeZip({
          'word/document.xml': 'a'.repeat(12 * 1024 * 1024),
          'xl/sharedStrings.xml': 'b'.repeat(12 * 1024 * 1024),
          'xl/worksheets/sheet1.xml': 'c'.repeat(12 * 1024 * 1024),
        }),
      ),
    ).toThrow(/volumineuse/i);
    // Taille déclarée falsifiée : la limite réelle de décompression bloque quand même.
    const lying = makeZip({ 'word/document.xml': 'a'.repeat(17 * 1024 * 1024) });
    const central = lying.indexOf(Buffer.from([0x50, 0x4b, 0x01, 0x02]));
    lying.writeUInt32LE(128, central + 24);
    expect(() => extract.readZipEntries(lying)).toThrow(/volumineuse/i);
  });

  it('refuse un flux PDF compressé démesuré', () => {
    const root = tempDir('nexus-pdf-');
    const bomb = zlib.deflateSync(Buffer.alloc(11 * 1024 * 1024, 0x41));
    const file = path.join(root, 'bombe.pdf');
    fs.writeFileSync(
      file,
      Buffer.concat([
        Buffer.from('%PDF-1.4\n1 0 obj\n<< /Filter /FlateDecode >>\nstream\n'),
        bomb,
        Buffer.from('\nendstream\nendobj\n%%EOF'),
      ]),
    );
    expect(() => extract.extractText(file)).toThrow(/volumineux/i);
  });

  it('extrait PDF, DOCX, XLSX puis indexe et cherche les documents', async () => {
    const dataDir = tempDir('nexus-data-');
    await initArtifacts(dataDir);
    const root = tempDir('nexus-root-');
    fs.writeFileSync(path.join(root, 'note.txt'), 'La planète Mars est rouge.');
    fs.writeFileSync(path.join(root, 'scan.pdf'), "%PDF-1.4\n1 0 obj\n<<>>\nstream\nBT (Rapport PDF lunaire) Tj ET\nendstream\nendobj\n%%EOF");
    fs.writeFileSync(path.join(root, 'doc.docx'), makeZip({ 'word/document.xml': '<w:document><w:body><w:p><w:r><w:t>Bonjour DOCX</w:t></w:r></w:p></w:body></w:document>' }));
    fs.writeFileSync(
      path.join(root, 'table.xlsx'),
      makeZip({
        'xl/sharedStrings.xml': '<sst><si><t>Cellule partagée</t></si></sst>',
        'xl/worksheets/sheet1.xml': '<worksheet><sheetData><row><c r="A1" t="s"><v>0</v></c><c r="B1" t="inlineStr"><is><t>Cellule XLSX</t></is></c></row></sheetData></worksheet>',
      }),
    );
    expect(extract.extractText(path.join(root, 'scan.pdf')).text).toContain('Rapport PDF lunaire');
    expect(extract.extractText(path.join(root, 'doc.docx')).text).toContain('Bonjour DOCX');
    const sheet = extract.extractText(path.join(root, 'table.xlsx')).text;
    expect(sheet).toContain('Cellule partagée');
    expect(sheet).toContain('Cellule XLSX');
    const settings = { allowedRoot: root, maxChars: 40000 };
    const built = await docIndex.build(dataDir, settings, '.');
    expect(built.files).toBe(4);
    expect(built.chunks).toBeGreaterThanOrEqual(4);
    const mars = await docIndex.search(dataDir, 'Mars', { limit: 5 });
    expect(mars.length).toBeGreaterThanOrEqual(1);
    expect(mars[0].path).toContain('note.txt');
    const docx = await docIndex.search(dataDir, 'DOCX', { limit: 5 });
    expect(docx.some((row: any) => row.path.includes('doc.docx'))).toBe(true);
    const stats = await docIndex.stats(dataDir);
    expect(stats.files).toBe(4);
    docIndex.closeAll();
  });

  it('lance OCR via un vrai processus externe', async () => {
    const root = tempDir('nexus-root-');
    const imagePath = path.join(root, 'photo.png');
    fs.writeFileSync(imagePath, Buffer.from([0x89, 0x50, 0x4e, 0x47, 0, 1, 2, 3]));
    const processFixture = createNodeProcessRunner(`
const fs = require('node:fs');
const path = require('node:path');
const input = process.argv[2];
if (!fs.existsSync(input)) {
  process.stderr.write('image absente');
  process.exit(2);
}
const name = path.basename(input);
process.stdout.write('Texte OCR ' + (name === 'photo.png' ? 'ok' : 'inconnu') + '\\n');
`);
    const run = (_command: string, args: string[], timeoutMs?: number) =>
      processFixture.run(args, timeoutMs);
    try {
      const result = await ocr.image(imagePath, { run });
      expect(result.text).toContain('Texte OCR ok');
      await expect(ocr.image(path.join(root, 'absent.png'), {})).rejects.toThrow();
      const dataDir = tempDir('nexus-data-');
      await initArtifacts(dataDir);
      const settings = { allowedRoot: root, browserEnabled: false, shellEnabled: false, webEnabled: false };
      const toolbox = createToolbox({
        dataDir,
        settings: { ...settings, browserEnabled: true },
        approval: approvalModule.createApproval({ autoApprove: () => true }),
        ocrRun: run,
      });
      const viaTool = await toolbox.execute('ocr_image', { path: 'photo.png' });
      expect(viaTool.text).toBe('Texte OCR ok');
    } finally {
      processFixture.cleanup();
    }
  });

  it('limite le navigateur aux domaines autorisés', { timeout: 120000 }, async () => {
    const dataDir = tempDir('nexus-data-');
    const root = tempDir('nexus-root-');
    const settings = {
      allowedRoot: root,
      browserEnabled: true,
      browserAllowedDomains: '127.0.0.1, example.com, *.exemple.fr',
      webEnabled: false,
      shellEnabled: false,
    };
    const server = await startHttpServer((_req, res) => {
      res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
      res.end(
        '<html><head><title>Page autorisee</title></head><body><p>Contenu de la page</p>' +
          '<a href="https://evil.test/x">interdit</a>' +
          '<a href="/suite">ok</a>' +
          '<input id="q" name="q" type="text" placeholder="recherche">' +
          '</body></html>',
      );
    });
    try {
      expect(browserTools.validateBrowserUrl('https://sub.example.com/a', settings).hostname).toBe('sub.example.com');
      expect(() => browserTools.validateBrowserUrl('https://evil.test/', settings)).toThrow(/autorisé/i);
      expect(() => browserTools.validateBrowserUrl('http://machine.local/', { browserAllowedDomains: 'local' })).toThrow(/locale/i);
      const electronPath = require('electron') as unknown as string;
      const fixture = fileURLToPath(new URL('./fixtures/browser-electron.cjs', import.meta.url));
      const payload = JSON.stringify({ dataDir, url: `${server.origin}/page`, settings });
      const result = await new Promise<{ code: number | null; stdout: string; stderr: string }>((resolve, reject) => {
        const child = spawn(electronPath, [fixture], {
          env: { ...process.env, NEXUS_BROWSER_CASE: payload },
          windowsHide: true,
        });
        let stdout = '';
        let stderr = '';
        const timer = setTimeout(() => {
          try {
            child.kill();
          } catch {
            // Processus déjà arrêté.
          }
          reject(new Error(`Electron sans réponse. ${stderr}`));
        }, 90000);
        child.stdout?.on('data', (chunk) => {
          stdout += String(chunk);
        });
        child.stderr?.on('data', (chunk) => {
          stderr += String(chunk);
        });
        child.on('error', (err) => {
          clearTimeout(timer);
          reject(err);
        });
        child.on('close', (code) => {
          clearTimeout(timer);
          resolve({ code, stdout, stderr });
        });
      });
      const match = result.stdout.match(/NEXUS_BROWSER_RESULT:(\{.*\})/);
      expect(match, `Electron code=${result.code} stderr=${result.stderr} stdout=${result.stdout}`).toBeTruthy();
      const out = JSON.parse(match![1]);
      expect(out.opened.title).toBe('Page autorisee');
      expect(out.opened.links[0]).toMatchObject({ allowed: false });
      expect(out.opened.links[1]).toMatchObject({ allowed: true });
      expect(out.text.text).toContain('Contenu de la page');
      expect(out.links.links.length).toBe(2);
      expect(out.filled.filled).toBe(true);
      expect(fs.existsSync(out.shot.file)).toBe(true);
      expect(out.blocked).toMatch(/autorisé/i);
      expect(out.closed.closed).toBe(true);
      expect(out.status.open).toBe(false);
      expect(out.status.allowedDomains).toContain('127.0.0.1');
      expect(out.status.allowedDomains).toContain('exemple.fr');
    } finally {
      await server.close();
    }
  });

  it('exécute une commande shell avec confirmation, délai et sortie masquée', { timeout: 120000 }, async () => {
    const dataDir = tempDir('nexus-data-');
    await initArtifacts(dataDir);
    const root = tempDir('nexus-root-');
    const tool = createShellTools({});
    const shellRun = tool.tools.find((row: any) => row.name === 'shell_run');
    const result = await shellRun.execute(
      { command: `node -e "console.log('shell-ok')"`, timeoutSeconds: 45 },
      { settings: { allowedRoot: root, shellEnabled: true } },
    );
    expect(result.exitCode).toBe(0);
    expect(result.stdout).toContain('shell-ok');
    await expect(shellRun.execute({ command: 'echo bonjour' }, { settings: { allowedRoot: root, shellEnabled: false } })).rejects.toThrow(/désactivé/i);
    const settings = { allowedRoot: root, shellEnabled: true, webEnabled: false, browserEnabled: false };
    let asked: any = null;
    const instrumented = createToolbox({
      dataDir,
      settings,
      approval: approvalModule.createApproval({ autoApprove: (request: any) => { asked = request; return true; } }),
    });
    const viaToolbox = await instrumented.execute('shell_run', { command: `node -e "console.log('via-toolbox')"`, timeoutSeconds: 45 });
    expect(viaToolbox.exitCode).toBe(0);
    expect(viaToolbox.stdout).toContain('via-toolbox');
    expect(asked.tool).toBe('shell_run');
    const safe = await instrumented.execute('shell_run', { command: `node -e "console.log('sk-12345678901234567890')"`, timeoutSeconds: 45 });
    expect(safe.stdout).not.toContain('sk-12345678901234567890');
  });
});

describe('propositions, planning, mémoire projet, auto-évolution, autonomie et sauvegardes', () => {
  it('crée, approuve et refuse des propositions', async () => {
    const dataDir = tempDir('nexus-data-');
    await initArtifacts(dataDir);
    const proposal = proposals.create(dataDir, {
      title: 'Écrire un compte rendu',
      description: 'Préparé par l’agent',
      action: { type: 'note', title: 'Compte rendu', body: 'Contenu de la note' },
    });
    expect(proposal.status).toBe('pending');
    expect(proposals.list(dataDir).length).toBe(1);
    const approved = await proposals.approve(dataDir, proposal.id, async (row: any) => ({ summary: `Note ${row.title} exécutée` }));
    expect(approved.status).toBe('approved');
    expect(approved.result).toContain('exécutée');
    const second = proposals.create(dataDir, { title: 'Commande', action: { type: 'shell', command: 'echo ok' } });
    expect(proposals.reject(dataDir, second.id).status).toBe('rejected');
    expect(() => proposals.create(dataDir, { title: 'Invalide', action: { type: 'delete_all' } })).toThrow(/non autorisé/i);
    const failing = proposals.create(dataDir, { title: 'Échec', action: { type: 'file_write', path: 'a.txt', content: 'x' } });
    await expect(proposals.approve(dataDir, failing.id, async () => { throw new Error('disque plein'); })).rejects.toThrow('disque plein');
    expect(proposals.get(dataDir, failing.id).status).toBe('failed');
    expect(proposals.get(dataDir, failing.id).error).toContain('disque plein');
  });

  it('calcule les prochaines exécutions et exécute les tâches planifiées', async () => {
    const dataDir = tempDir('nexus-data-');
    await initArtifacts(dataDir);
    const from = new Date(2026, 11, 15, 10, 0, 0, 0);
    const nextDaily = new Date(scheduler.computeNextRun({ type: 'daily', time: '09:00' }, from));
    expect(nextDaily.getDate()).toBe(16);
    expect(nextDaily.getHours()).toBe(9);
    const nextInterval = new Date(scheduler.computeNextRun({ type: 'interval', intervalMinutes: 30 }, from));
    expect(nextInterval.getTime()).toBe(from.getTime() + 30 * 60000);
    scheduler.create(dataDir, { title: 'Résumé quotidien', prompt: 'Résume les fichiers', type: 'interval', intervalMinutes: 60 });
    const saved = scheduler.load(dataDir);
    saved.tasks[0].nextRunAt = new Date(Date.now() - 5000).toISOString();
    scheduler.save(dataDir, saved);
    const due = await scheduler.tick(dataDir, new Date(), async (row: any) => ({ reply: `fait: ${row.title}` }));
    expect(due.length).toBe(1);
    expect(due[0].outcome).toBe('ok');
    const after = scheduler.list(dataDir)[0];
    expect(after.lastStatus).toBe('ok');
    expect(after.lastResult).toContain('fait');
    expect(Date.parse(after.nextRunAt)).toBeGreaterThan(Date.now());
    const once = scheduler.create(dataDir, { title: 'Une fois', prompt: 'Tâche unique', type: 'once', at: new Date(Date.now() + 60000).toISOString() });
    const st = scheduler.load(dataDir);
    st.tasks.find((row: any) => row.id === once.id).nextRunAt = new Date(Date.now() - 1000).toISOString();
    scheduler.save(dataDir, st);
    await scheduler.tick(dataDir, new Date(), async () => ({ reply: 'ok' }));
    const done = scheduler.list(dataDir).find((row: any) => row.id === once.id);
    expect(done.enabled).toBe(false);
    expect(done.nextRunAt).toBe('');
  });

  it('garde la mémoire projet avec provenance et signale les sources modifiées', async () => {
    const dataDir = tempDir('nexus-data-');
    await initArtifacts(dataDir);
    const source = path.join(tempDir('nexus-src-'), 'projet.txt');
    fs.writeFileSync(source, 'Version 1');
    const withSource = projectMemory.add(dataDir, { text: 'Le projet utilise React.', scope: 'stack', confidence: 'élevée', sourcePath: source });
    const plain = projectMemory.add(dataDir, { text: 'Toujours répondre en français.', scope: 'style', confidence: 0.9 });
    expect(withSource.status).toBe('active');
    expect(plain.status).toBe('active');
    const context = projectMemory.promptContext(dataDir, 2000);
    expect(context).toContain('React');
    expect(context).toContain('français');
    fs.writeFileSync(source, 'Version 2 modifiée');
    const after = projectMemory.list(dataDir);
    expect(after.find((row: any) => row.id === withSource.id).status).toBe('stale');
    const contextAfter = projectMemory.promptContext(dataDir, 2000);
    expect(contextAfter).not.toContain('React');
    expect(contextAfter).toContain('français');
    const expired = projectMemory.add(dataDir, { text: 'Note temporaire', expiresAt: '2020-01-01T00:00:00.000Z' });
    expect(projectMemory.list(dataDir).find((row: any) => row.id === expired.id).status).toBe('expired');
    projectMemory.remove(dataDir, plain.id);
    expect(projectMemory.list(dataDir).length).toBe(2);
    expect(() => projectMemory.add(dataDir, { text: 'Chemin relatif', sourcePath: 'relatif.txt' })).toThrow(/complet/i);
  });

  it('applique automatiquement une auto-évolution et n’utilise que des réglages sûrs', async () => {
    const dataDir = tempDir('nexus-data-');
    await initArtifacts(dataDir);
    const vaultDir = path.join(tempDir('nexus-brain-'), 'vault');
    await memory.ensureVault(vaultDir);
    for (let index = 0; index < 3; index += 1) audit.logEvent(dataDir, 'approval_denied', { tool: 'shell_run', reason: 'refus' });
    const settings = { evolutionEnabled: true, evolutionMaxCyclesPerDay: 1, obsidianEnabled: true, obsidianVault: vaultDir, brainLimitMb: 50 };
    const extra = { denials: 3, failures: 0, byTool: {}, runs: { total: 0, failed: 0, maxStepsStops: 0, budgetStops: 0 }, providers: 2, oldestBackupAgeDays: 1 };
    const scan = await evolution.scan(dataDir, settings, extra, { applySetting: async () => {} });
    expect(scan.enabled).toBe(true);
    expect(scan.created.length).toBeGreaterThanOrEqual(1);
    expect(scan.applied.length).toBeGreaterThanOrEqual(1);
    const noteProposal = scan.created.find((row: any) => row.dedupeKey === 'confirmation-note');
    expect(noteProposal).toBeTruthy();
    expect(noteProposal.status).toBe('applied');
    const appliedEntry = evolution.load(dataDir).applied.find((row: any) => row.id === noteProposal.id);
    expect(appliedEntry).toBeTruthy();
    expect(fs.existsSync(appliedEntry.outcome.path)).toBe(true);
    const secondScan = await evolution.scan(dataDir, settings, extra);
    expect(secondScan.skipped).toBe('max_cycles');
    expect(evolution.validateSetting('apiKey', 'sk-test')).toBe('sk-test');
    expect(evolution.validateSetting('agentMaxSteps', 12)).toBe(12);
    expect(() => evolution.validateSetting('agentMaxSteps', 99)).toThrow();
    expect(evolution.validateSetting('shellEnabled', true)).toBe(true);
    expect(evolution.validateSetting('hitlRules', [{ tool: 'shell_*', decision: 'deny' }])).toHaveLength(1);
    expect(evolution.validateSetting('scopePolicy', { allowedDomains: ['exemple.fr'] }).allowedDomains).toEqual(['exemple.fr']);
    expect(evolution.validateSetting('auditHmacEnabled', true)).toBe(true);

    const settingsDir = tempDir('nexus-data-');
    for (let index = 0; index < 3; index += 1) audit.logEvent(settingsDir, 'approval_denied', { tool: 'shell_run' });
    const loop = await evolution.scan(settingsDir, { ...settings, evolutionEnabled: true, evolutionMaxCyclesPerDay: 1 }, extra);
    expect(loop.created.some((row: any) => row.kind === 'write_note')).toBe(true);
    expect(loop.applied.some((row: any) => row.kind === 'write_note')).toBe(true);
  });

  it('enchaîne les cycles autonomes, met en pause, reprend et s’arrête à la limite', async () => {
    const dataDir = tempDir('nexus-data-');
    await initArtifacts(dataDir);
    const settings = { autonomyMode: true, autonomyMaxCyclesPerDay: 5, autonomyAllowDangerous: false };
    const seen: any[] = [];
    const notifications: any[] = [];
    const agent = {
      run: async (input: any) => {
        seen.push(input);
        return { status: 'done', runId: input.runId, reply: seen.filter((row) => row.kind !== 'other').length === 1 ? 'AUTO_CONTINUE' : 'AUTO_TERMINE', tokens: 12, costUsd: 0.002 };
      },
      pause: () => ({ ok: true }),
      resume: async () => ({ ok: true, status: 'resumed', active: true }),
      cancel: () => ({ ok: true }),
    };
    const autonomy = autonomyModule.createAutonomy({ dataDir, agent, settings, notify: (payload: any) => notifications.push(payload) });
    const result = await autonomy.run({ goal: 'Analyser le dossier', maxCycles: 3 });
    expect(result.status).toBe('done');
    expect(result.stopReason).toBe('objective_reached');
    expect(result.cycles).toBe(2);
    expect(seen.length).toBe(2);
    expect(seen[0].autonomy).toBe(true);
    expect(seen[0].runId).toMatch(/^auto-/);
    expect(seen[0].prompt).toContain('OUTILS DISPONIBLES');
    expect(seen[0].prompt).toContain('<tool_call>');
    expect(seen[1].prompt).toContain('<tool_call>');
    expect(notifications.length).toBe(1);

    const dirPause = tempDir('nexus-data-');
    let release: (value: any) => void = () => {};
    const pausedCalls: string[] = [];
    const gate = new Promise<{ reply: string }>((resolve) => { release = resolve; });
    const liveAgent = {
      run: async (input: any) => {
        const result = await gate;
        return { status: 'done', runId: input.runId, reply: result.reply, tokens: 1, costUsd: 0 };
      },
      pause: (runId: string) => { pausedCalls.push(`pause:${runId}`); return { ok: true }; },
      resume: async (runId: string) => { pausedCalls.push(`resume:${runId}`); return { ok: true, status: 'resumed', active: true }; },
      cancel: () => ({ ok: true }),
    };
    const live = autonomyModule.createAutonomy({ dataDir: dirPause, agent: liveAgent, settings });
    const pending = live.run({ goal: 'Mission longue', maxCycles: 2 });
    await new Promise((resolve) => setTimeout(resolve, 20));
    const paused = live.pause();
    expect(paused.ok).toBe(true);
    expect(live.status().current.status).toBe('paused');
    expect(pausedCalls.some((row) => row.startsWith('pause:auto-'))).toBe(true);
    const resumed = await live.resume();
    expect(resumed.status).toBe('resumed');
    expect(resumed.active).toBe(true);
    expect(pausedCalls.some((row) => row.startsWith('resume:auto-'))).toBe(true);
    release({ reply: 'AUTO_TERMINE' });
    const liveResult = await pending;
    expect(liveResult.status).toBe('done');
    expect(liveResult.stopReason).toBe('objective_reached');

    const dirResume = tempDir('nexus-data-');
    const stamp = new Date().toISOString();
    const current = {
      id: 'auto-reprise', goal: 'Reprendre le travail', modelId: '', maxCycles: 2, cycle: 1, cycleDone: false,
      lastRunId: 'auto-auto-reprise-c1', lastReply: '', lastStatus: '', tokens: 0, costUsd: 0,
      status: 'interrupted', stopReason: '', error: '', createdAt: stamp, updatedAt: stamp, runIds: [ 'auto-auto-reprise-c1' ],
    };
    fs.writeFileSync(autonomyModule.fileOf(dirResume), JSON.stringify({ version: 1, cyclesUsed: 1, current, history: [] }));
    const resumedCalls: string[] = [];
    const resumer = autonomyModule.createAutonomy({
      dataDir: dirResume,
      settings,
      agent: {
        run: async () => { throw new Error('ne doit pas relancer'); },
        resume: async (runId: string) => { resumedCalls.push(runId); return { status: 'done', runId, reply: 'AUTO_TERMINE', tokens: 5, costUsd: 0.001 }; },
      },
    });
    const resumedResult = await resumer.resume();
    expect(resumedCalls).toEqual(['auto-auto-reprise-c1']);
    expect(resumedResult.status).toBe('done');
    expect(resumedResult.stopReason).toBe('objective_reached');
    expect(resumedResult.cycles).toBe(1);
  });

  it('sauvegarde complète, teste la restauration et détecte une altération', async () => {
    const dataDir = tempDir('nexus-data-');
    const brainDir = path.join(tempDir('nexus-brain-'), 'vault');
    fs.mkdirSync(brainDir, { recursive: true });
    fs.writeFileSync(path.join(brainDir, 'note.md'), 'note du cerveau');
    fs.mkdirSync(path.join(dataDir, 'agent-runs'), { recursive: true });
    fs.mkdirSync(path.join(dataDir, 'audit'), { recursive: true });
    fs.writeFileSync(path.join(dataDir, 'nexus-01-data.json'), '{"format":"clair","models":[]}');
    fs.writeFileSync(path.join(dataDir, 'project-memory.json'), JSON.stringify({ version: 1, notes: [] }));
    fs.writeFileSync(path.join(dataDir, 'agent-runs', 'r1.json'), JSON.stringify({ runId: 'r1', status: 'done' }));
    fs.writeFileSync(path.join(dataDir, 'audit', 'audit.jsonl'), '{"type":"test"}\n');
    fs.writeFileSync(path.join(dataDir, 'evolution.json'), JSON.stringify({ proposals: [] }));
    fs.writeFileSync(path.join(dataDir, 'vault.enc'), JSON.stringify({ magic: 'NEXUSVLT1', salt: 'x', data: 'y' }));
    const created = backup.create(dataDir, { brainDir });
    expect(created.ok).toBe(true);
    expect(created.brainIncluded).toBe(true);
    expect(created.brainFiles).toBe(1);
    const manifest = JSON.parse(fs.readFileSync(path.join(created.dir, 'manifest.json'), 'utf8'));
    expect(manifest.brainFiles.length).toBe(1);
    expect(backup.list(dataDir).some((row: any) => row.name === created.name && row.brainIncluded)).toBe(true);
    const verified = await backup.drill(dataDir, created.name);
    expect(verified.ok).toBe(true);
    expect(verified.problems).toEqual([]);

    fs.writeFileSync(path.join(dataDir, 'nexus-01-data.json'), '{"modifie":true}');
    fs.writeFileSync(path.join(brainDir, 'note.md'), 'note modifiée');
    fs.writeFileSync(path.join(dataDir, 'evolution.json'), JSON.stringify({ proposals: [{ id: 'nouveau' }] }));
    const restored = await backup.restore(dataDir, created.name, { brainDir });
    expect(restored.ok).toBe(true);
    expect(restored.brainRestored).toBe(true);
    expect(fs.readFileSync(path.join(dataDir, 'nexus-01-data.json'), 'utf8')).toContain('"format":"clair"');
    expect(fs.readFileSync(path.join(dataDir, 'evolution.json'), 'utf8')).not.toContain('nouveau');
    expect(fs.readFileSync(path.join(brainDir, 'note.md'), 'utf8')).toBe('note du cerveau');

    fs.writeFileSync(path.join(created.dir, 'nexus-01-data.json'), '{"corrompu":true}');
    const bad = await backup.drill(dataDir, created.name);
    expect(bad.ok).toBe(false);
    expect(bad.problems.some((row: string) => /empreinte/i.test(row))).toBe(true);
    await expect(backup.restore(dataDir, created.name, { brainDir })).rejects.toThrow(/invalide/i);
  });

  it('attend les écritures en attente avant de restaurer une sauvegarde complète', async () => {
    const dir = tempDir('nexus-backup-flush-');
    const bridge = createRealCrypto();
    await store.init({ dir, encrypt: bridge.encrypt, decrypt: bridge.decrypt });
    store.saveSettings({ agentModel: 'modele-avant' });
    await store.flush();
    const created = backup.create(dir, {});
    expect(created.ok).toBe(true);

    store.saveSettings({ agentModel: 'modele-apres' });
    // Aucun flush préalable : backup.restore doit vider l'écriture en attente.
    const restored = await backup.restore(dir, created.name, {});
    expect(restored.ok).toBe(true);
    await store.flush();
    await store.init({ dir, encrypt: bridge.encrypt, decrypt: bridge.decrypt });
    expect(store.getSettings().agentModel).toBe('modele-avant');
  });

  it('refuse les chemins de manifeste qui sortent du dossier pendant le drill et la restauration', async () => {
    const root = tempDir('nexus-restore-root-');
    const dataDir = path.join(root, 'data');
    const brainDir = path.join(root, 'brain');
    fs.mkdirSync(dataDir, { recursive: true });
    fs.mkdirSync(brainDir, { recursive: true });
    fs.writeFileSync(path.join(dataDir, 'nexus-01-data.json'), '{"models":[]}');
    fs.writeFileSync(path.join(brainDir, 'note.md'), 'note du cerveau');
    const created = backup.create(dataDir, { brainDir });
    const manifestPath = path.join(created.dir, 'manifest.json');
    const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
    const payload = 'fichier hors sauvegarde';
    const digest = crypto.createHash('sha256').update(payload).digest('hex');

    // Ces chemins passaient l'ancien controle startsWith('..') mais remontent hors du dossier.
    fs.writeFileSync(path.resolve(created.dir, 'sub/../../evade.txt'), payload);
    fs.writeFileSync(path.resolve(created.dir, 'cerveau/sub/../../evade.md'), payload);
    manifest.files.push({ path: 'sub/../../evade.txt', size: payload.length, sha256: digest });
    manifest.brainFiles.push({ path: 'sub/../../evade.md', size: payload.length, sha256: digest });
    fs.writeFileSync(manifestPath, JSON.stringify(manifest));

    const drilled = await backup.drill(dataDir, created.name);
    expect(drilled.ok).toBe(false);
    expect(drilled.problems).toContain('Chemin refusé : sub/../../evade.txt');
    expect(drilled.problems).toContain('Chemin du cerveau refusé : sub/../../evade.md');
    await expect(backup.restore(dataDir, created.name, { brainDir })).rejects.toThrow(/invalide/i);
    expect(fs.existsSync(path.join(root, 'evade.txt'))).toBe(false);
    expect(fs.existsSync(path.join(brainDir, 'evade.md'))).toBe(false);
  });
});

function makeZip(files: Record<string, string>): Buffer {
  const locals: Buffer[] = [];
  const centrals: Buffer[] = [];
  let offset = 0;
  for (const [name, content] of Object.entries(files)) {
    const nameBuf = Buffer.from(name, 'utf8');
    const data = Buffer.from(content, 'utf8');
    const compressed = zlib.deflateRawSync(data);
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(0, 6);
    local.writeUInt16LE(8, 8);
    local.writeUInt32LE(0, 14);
    local.writeUInt32LE(compressed.length, 18);
    local.writeUInt32LE(data.length, 22);
    local.writeUInt16LE(nameBuf.length, 26);
    local.writeUInt16LE(0, 28);
    locals.push(local, nameBuf, compressed);
    const central = Buffer.alloc(46);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE(20, 4);
    central.writeUInt16LE(20, 6);
    central.writeUInt16LE(0, 8);
    central.writeUInt16LE(8, 10);
    central.writeUInt32LE(0, 16);
    central.writeUInt32LE(compressed.length, 20);
    central.writeUInt32LE(data.length, 24);
    central.writeUInt16LE(nameBuf.length, 28);
    central.writeUInt32LE(offset, 42);
    centrals.push(central, nameBuf);
    offset += 30 + nameBuf.length + compressed.length;
  }
  const centralBuf = Buffer.concat(centrals);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(0, 4);
  end.writeUInt16LE(0, 6);
  end.writeUInt16LE(Object.keys(files).length, 8);
  end.writeUInt16LE(Object.keys(files).length, 10);
  end.writeUInt32LE(centralBuf.length, 12);
  end.writeUInt32LE(offset, 16);
  end.writeUInt16LE(0, 20);
  return Buffer.concat([...locals, centralBuf, end]);
}
