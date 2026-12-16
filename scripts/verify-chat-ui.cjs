/**
 * Test d'interface Electron : arret du chat pendant le classement par le juge.
 * Un faux fournisseur local repond aux modeles puis retient l'appel du juge.
 * Le test clique sur Arreter et verifie que la question, les deux reponses et
 * le champ de saisie vide restent dans l'interface. Aucun appel externe.
 */
const fs = require('node:fs');
const http = require('node:http');
const os = require('node:os');
const path = require('node:path');
const { app, BrowserWindow } = require('electron');

const store = require('../electron/store.cjs');
const ipc = require('../electron/ipc.cjs');
const { createApproval } = require('../electron/approval.cjs');
const artifacts = require('../electron/artifacts.cjs');

const QUESTION = 'Question gardee apres arret du classement';
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'nexus-chat-ui-'));
const sockets = new Set();
const held = new Set();
let judgeSeen = false;
let server = null;

app.setPath('userData', dir);

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function waitFor(check, timeoutMs = 10000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      if (await check()) return true;
    } catch {
      /* page en cours de chargement ou de rechargement */
    }
    await sleep(100);
  }
  return false;
}

function startFakeProvider() {
  return new Promise((resolve) => {
    const srv = http.createServer((req, res) => {
      let raw = '';
      req.on('data', (chunk) => {
        raw += chunk;
      });
      req.on('end', () => {
        let body = {};
        try {
          body = JSON.parse(raw || '{}');
        } catch {
          body = {};
        }
        const system = String(body.messages?.[0]?.content ?? '');
        if (system.includes('évaluateur impartial')) {
          // Le juge reste en attente : le test peut arreter pendant le classement.
          judgeSeen = true;
          held.add(res);
          res.on('close', () => held.delete(res));
          return;
        }
        const model = String(body.model || 'modele');
        const text = `Reponse de ${model} : contenu complet garde.`;
        if (body.stream === true) {
          res.writeHead(200, {
            'Content-Type': 'text/event-stream',
            'Cache-Control': 'no-cache',
            Connection: 'keep-alive',
          });
          for (const chunk of text.split(/(\s+)/)) {
            res.write(`data: ${JSON.stringify({ choices: [{ delta: { content: chunk } }] })}\n\n`);
          }
          res.write('data: [DONE]\n\n');
          res.end();
          return;
        }
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(
          JSON.stringify({
            choices: [{ message: { content: text } }],
            usage: { total_tokens: 12 },
          }),
        );
      });
    });
    srv.on('connection', (socket) => {
      sockets.add(socket);
      socket.on('close', () => sockets.delete(socket));
    });
    srv.listen(0, '127.0.0.1', () => resolve(srv));
  });
}

function cleanup() {
  for (const res of held) {
    try {
      res.destroy();
    } catch {
      /* connexion deja fermee */
    }
  }
  held.clear();
  for (const socket of sockets) {
    try {
      socket.destroy();
    } catch {
      /* socket deja ferme */
    }
  }
  sockets.clear();
  try {
    server?.close();
  } catch {
    /* serveur deja ferme */
  }
  try {
    fs.rmSync(dir, { recursive: true, force: true });
  } catch {
    /* nettoyage best effort */
  }
}

async function finish(result, code) {
  try {
    await store.flush();
  } catch {
    /* nettoyage best effort */
  }
  cleanup();
  process.stdout.write(`CHAT_UI ${JSON.stringify(result)}\n`, () => app.exit(code));
}

app
  .whenReady()
  .then(async () => {
    server = await startFakeProvider();
    const port = server.address().port;
    const encrypt = (value) => Buffer.from(String(value), 'utf8').toString('base64');
    const decrypt = (value) => Buffer.from(String(value), 'base64').toString('utf8');
    await store.init({ dir, encrypt, decrypt });
    const artifactsState = await artifacts.init({ dir, encrypt, decrypt });
    if (!artifactsState.ok) throw new Error('Chiffrement des artefacts indisponible.');
    store.saveSettings({
      baseUrl: `http://127.0.0.1:${port}/v1`,
      apiKey: 'cle-de-test',
      maxParallel: 2,
      autoJudge: true,
      onboardingDone: true,
    });
    store.createModel({ name: 'Alpha', provider: 'Local', api_model: 'alpha', temperature: 0.4 });
    store.createModel({ name: 'Beta', provider: 'Local', api_model: 'beta', temperature: 0.4 });
    const judge = store.createModel({
      name: 'Juge',
      provider: 'Local',
      api_model: 'judge',
      temperature: 0.1,
    });
    store.saveSettings({ judgeModel: judge.id });
    ipc.register({
      app,
      openLog: async () => true,
      exportData: async () => ({ file: '' }),
      importData: async () => ({ canceled: true }),
      services: { approval: createApproval() },
    });

    const win = new BrowserWindow({
      show: false,
      width: 1280,
      height: 900,
      webPreferences: {
        preload: path.join(__dirname, '..', 'electron', 'preload.cjs'),
        contextIsolation: true,
        nodeIntegration: false,
        sandbox: true,
      },
    });
    await win.loadFile(path.join(__dirname, '..', 'dist', 'index.html'), { hash: '/chat' });
    const js = (code) => win.webContents.executeJavaScript(code);

    const ready = await waitFor(async () =>
      js(`Boolean(document.querySelector('#chat-input')) && document.body.innerText.includes('Démarrez la conversation')`),
    );
    if (!ready) throw new Error("Le chat n'est pas prêt.");

    const filled = await js(`(() => {
      const el = document.querySelector('#chat-input');
      const setter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set;
      setter.call(el, ${JSON.stringify(QUESTION)});
      el.dispatchEvent(new Event('input', { bubbles: true }));
      return el.value;
    })()`);
    const sent = await js(`(() => {
      const button = document.querySelector('button[aria-label="Envoyer le message"]');
      if (!button || button.disabled) return false;
      button.click();
      return true;
    })()`);
    const inputClearedAfterSend = await waitFor(async () =>
      js(`document.querySelector('#chat-input')?.value === ''`),
    );
    const stopReady = await waitFor(async () =>
      js(`Boolean(document.querySelector('button[aria-label="Arrêter la réponse"]'))`),
    );
    const judgeReached = await waitFor(() => judgeSeen);
    const judgeSeenBeforeStop = judgeSeen;
    const stopped = await js(`(() => {
      const button = document.querySelector('button[aria-label="Arrêter la réponse"]');
      if (!button || button.disabled) return false;
      button.click();
      return true;
    })()`);

    const finished = await waitFor(async () => {
      const state = await js(`(() => {
        const log = document.querySelector('[role="log"]')?.innerText || '';
        return log.includes(${JSON.stringify(QUESTION)}) &&
          log.includes('Reponse de alpha') &&
          log.includes('Reponse de beta') &&
          !document.querySelector('button[aria-label="Arrêter la réponse"]') &&
          Boolean(document.querySelector('button[aria-label="Envoyer le message"]'));
      })()`);
      return state;
    });

    const ui = await js(`(() => {
      const log = document.querySelector('[role="log"]')?.innerText || '';
      const input = document.querySelector('#chat-input');
      const send = document.querySelector('button[aria-label="Envoyer le message"]');
      return {
        logText: log,
        inputValue: input ? input.value : null,
        stopVisible: Boolean(document.querySelector('button[aria-label="Arrêter la réponse"]')),
        sendVisible: Boolean(send),
        sendDisabled: Boolean(send?.disabled),
      };
    })()`);
    const saved = store.listChat(2);
    const lastAgent = saved[1];
    const clearArtifacts = [
      'audit/audit.jsonl',
      'audit/chain.jsonl',
      'metrics.jsonl',
      'vault-audit.jsonl',
      'nexus-01.log',
    ].filter((rel) => {
      const file = path.join(dir, rel);
      if (!fs.existsSync(file)) return false;
      const lines = fs.readFileSync(file, 'utf8').split(/\r?\n/).filter(Boolean);
      return !lines.length || !lines.every((line) => artifacts.isSealedText(line));
    });
    const result = {
      ok: false,
      filled: filled === QUESTION,
      sent,
      inputClearedAfterSend,
      stopReady,
      judgeReached,
      judgeSeenBeforeStop,
      stopped,
      finished,
      questionDisplayed: ui.logText.includes(QUESTION),
      alphaAnswerDisplayed: ui.logText.includes('Reponse de alpha : contenu complet garde.'),
      betaAnswerDisplayed: ui.logText.includes('Reponse de beta : contenu complet garde.'),
      scoresExpanded: /2 réponse\(s\), 1 retenue/i.test(ui.logText),
      estimationShown: ui.logText.includes('estimation'),
      inputValue: ui.inputValue,
      stopVisible: ui.stopVisible,
      sendVisible: ui.sendVisible,
      sendDisabled: ui.sendDisabled,
      storedUser: saved[0]?.role === 'user' && saved[0]?.content === QUESTION,
      storedAgent:
        lastAgent?.role === 'agent' &&
        lastAgent?.score_source === 'heuristique' &&
        lastAgent?.judge_model === '' &&
        lastAgent?.content.trim().length > 0,
      storedScores:
        lastAgent?.scores?.filter((row) => !row.failed && row.output.trim()).length === 2,
      artifactsSealed: artifacts.mode() === 'sealed' && clearArtifacts.length === 0,
    };
    result.ok = Boolean(
      result.filled &&
        result.sent &&
        result.inputClearedAfterSend &&
        result.stopReady &&
        result.judgeReached &&
        result.judgeSeenBeforeStop &&
        result.stopped &&
        result.finished &&
        result.questionDisplayed &&
        result.alphaAnswerDisplayed &&
        result.betaAnswerDisplayed &&
        result.scoresExpanded &&
        result.estimationShown &&
        result.inputValue === '' &&
        !result.stopVisible &&
        result.sendVisible &&
        result.sendDisabled &&
        result.storedUser &&
        result.storedAgent &&
        result.storedScores &&
        result.artifactsSealed,
    );
    finish(result, result.ok ? 0 : 1);
  })
  .catch((err) => {
    finish({ ok: false, error: err?.message || String(err) }, 1);
  });
