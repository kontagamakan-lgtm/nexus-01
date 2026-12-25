/**
 * Test d'interface Electron : sélecteur de modèle dans le Chat.
 * Un faux fournisseur local expose deux modèles actifs (Alpha, Beta) et un
 * modèle inactif (Gamma). Le test vérifie le mode automatique (modèles actifs
 * seuls), le choix du modèle inactif pour un seul message et son badge, sans
 * activation dans la page Modèles. Aucun appel externe.
 */
const fs = require('node:fs');
const http = require('node:http');
const os = require('node:os');
const path = require('node:path');

function removeTempDir(target) {
  try {
    fs.rmSync(target, { recursive: true, force: true, maxRetries: 20, retryDelay: 100 });
  } catch (err) {
    process.stderr.write(`Nettoyage du dossier temporaire impossible : ${err?.message || String(err)}\n`);
    return false;
  }
  if (fs.existsSync(target)) {
    process.stderr.write(`Nettoyage incomplet du dossier temporaire : ${target}\n`);
    return false;
  }
  return true;
}

if (!process.versions.electron) {
  const { spawnSync } = require('node:child_process');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'nexus-chat-model-ui-'));
  let status = 1;
  try {
    const run = spawnSync(require('electron'), [__filename], {
      stdio: 'inherit',
      env: { ...process.env, NEXUS_CHAT_MODEL_UI_DIR: dir },
    });
    if (run.error) {
      process.stderr.write(`Lancement Electron impossible : ${run.error.message || String(run.error)}\n`);
    }
    status = typeof run.status === 'number' ? run.status : 1;
  } catch (err) {
    process.stderr.write(`Lancement Electron impossible : ${err?.message || String(err)}\n`);
    status = 1;
  } finally {
    if (!removeTempDir(dir) && status === 0) status = 1;
  }
  process.exit(status);
}

const { app, BrowserWindow } = require('electron');

const store = require('../electron/store.cjs');
const ipc = require('../electron/ipc.cjs');
const { createApproval } = require('../electron/approval.cjs');
const artifacts = require('../electron/artifacts.cjs');
const { createRealCrypto } = require('./e2e-crypto.cjs');

const AUTO_QUESTION = 'Question en mode automatique';
const MANUAL_QUESTION = 'Question avec le modele inactif Gamma';
const AUTO_HELPER =
  'Par défaut : NEXUS interroge les modèles actifs et retient la meilleure réponse.';
const INACTIVE_HELPER =
  'Modèle inactif : utilisé pour ce message uniquement, sans l’activer dans la page Modèles.';
const INACTIVE_GROUP = 'Modèles inactifs (pour ce message uniquement)';

const dir =
  process.env.NEXUS_CHAT_MODEL_UI_DIR ||
  fs.mkdtempSync(path.join(os.tmpdir(), 'nexus-chat-model-ui-'));
const sockets = new Set();
const calls = [];
let server = null;

app.setPath('userData', dir);

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function waitFor(check, timeoutMs = 15000) {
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
        const model = String(body.model || 'modele');
        const system = String(body.messages?.[0]?.content ?? '');
        calls.push({ model, judge: system.includes('évaluateur impartial') });
        const text = `Reponse de ${model} : ${model === 'gamma' ? 'mode manuel' : 'mode automatique'}.`;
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
}

async function finish(result, code) {
  try {
    await store.flush();
  } catch {
    /* nettoyage best effort */
  }
  cleanup();
  process.stdout.write(`CHAT_MODEL_UI ${JSON.stringify(result)}\n`, () => app.exit(code));
}

app
  .whenReady()
  .then(async () => {
    server = await startFakeProvider();
    const port = server.address().port;
    const { encrypt, decrypt } = createRealCrypto('chat-model-ui');
    await store.init({ dir, encrypt, decrypt });
    const artifactsState = await artifacts.init({ dir, encrypt, decrypt });
    if (!artifactsState.ok) throw new Error('Chiffrement des artefacts indisponible.');
    store.saveSettings({
      baseUrl: `http://127.0.0.1:${port}/v1`,
      apiKey: 'cle-de-test',
      maxParallel: 2,
      autoJudge: false,
      judgeModel: '',
      scultaEnabled: false,
      onboardingDone: true,
    });
    const alpha = store.createModel({
      name: 'Alpha',
      provider: 'Local',
      api_model: 'alpha',
      temperature: 0.4,
    });
    const beta = store.createModel({
      name: 'Beta',
      provider: 'Local',
      api_model: 'beta',
      temperature: 0.4,
    });
    const gamma = store.createModel({
      name: 'Gamma',
      provider: 'Local',
      api_model: 'gamma',
      temperature: 0.4,
    });
    store.updateModel(gamma.id, { status: 'inactive' });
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
      js(`(() => {
        const select = document.querySelector('#chat-model');
        return Boolean(document.querySelector('#chat-input')) &&
          document.body.innerText.includes('Démarrez la conversation') &&
          Boolean(select) &&
          !select.disabled &&
          Array.from(select.options).some((option) => option.value === ${JSON.stringify(gamma.id)});
      })()`),
    );
    if (!ready) throw new Error("Le chat n'est pas prêt.");

    const initial = await js(`(() => {
      const select = document.querySelector('#chat-model');
      if (!select) return { hasSelect: false };
      const options = Array.from(select.options).map((option) => ({
        value: option.value,
        label: (option.textContent || '').trim(),
      }));
      const groups = Array.from(select.querySelectorAll('optgroup')).map((group) => group.label);
      const wrapper = select.closest('div.mb-2');
      const helper = wrapper
        ? Array.from(wrapper.querySelectorAll('span'))
            .map((span) => span.textContent || '')
            .join(' ')
            .trim()
        : '';
      return {
        hasSelect: true,
        value: select.value,
        disabled: select.disabled,
        options,
        groups,
        helper,
      };
    })()`);

    const initialChecks = {
      selectPresent: initial.hasSelect === true,
      selectEnabled: initial.disabled === false,
      autoDefault:
        initial.value === '' &&
        initial.options?.[0]?.value === '' &&
        initial.options?.[0]?.label === 'Automatique (sélection par défaut)',
      activeOptions:
        initial.options?.some((option) => option.value === alpha.id && option.label === 'Alpha · Local') &&
        initial.options?.some((option) => option.value === beta.id && option.label === 'Beta · Local'),
      inactiveOption: initial.options?.some(
        (option) => option.value === gamma.id && option.label === 'Gamma · Local (inactif)',
      ),
      groups:
        Array.isArray(initial.groups) &&
        initial.groups.length === 2 &&
        initial.groups[0] === 'Modèles actifs' &&
        initial.groups[1] === INACTIVE_GROUP,
      helper: String(initial.helper || '').includes(AUTO_HELPER),
    };

    const typeAndSend = async (text) => {
      const filled = await js(`(() => {
        const el = document.querySelector('#chat-input');
        if (!el) return false;
        const setter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set;
        setter.call(el, ${JSON.stringify(text)});
        el.dispatchEvent(new Event('input', { bubbles: true }));
        return el.value === ${JSON.stringify(text)};
      })()`);
      if (!filled) return false;
      return js(`(() => {
        const button = document.querySelector('button[aria-label="Envoyer le message"]');
        if (!button || button.disabled) return false;
        button.click();
        return true;
      })()`);
    };

    const autoStart = calls.length;
    const autoSent = await typeAndSend(AUTO_QUESTION);
    const autoDone = await waitFor(async () =>
      js(`(() => {
        const log = document.querySelector('[role="log"]')?.innerText || '';
        return log.includes(${JSON.stringify(AUTO_QUESTION)}) &&
          log.includes('Reponse de alpha : mode automatique.') &&
          log.includes('Reponse de beta : mode automatique.') &&
          !document.querySelector('button[aria-label="Arrêter la réponse"]') &&
          Boolean(document.querySelector('button[aria-label="Envoyer le message"]'));
      })()`),
    );
    const autoCalls = calls.slice(autoStart);
    const autoUi = await js(`(() => {
      const rows = Array.from(document.querySelectorAll('[role="log"] > div')).map((row) =>
        (row.innerText || '').replace(/\\s+/g, ' ').trim(),
      );
      return rows.find((text) => text.includes(${JSON.stringify(AUTO_QUESTION)})) || '';
    })()`);
    const afterAuto = store.listChat(10);
    const autoUser = afterAuto[0];
    const autoAgent = afterAuto[1];

    const gammaSelected = await js(`(() => {
      const select = document.querySelector('#chat-model');
      if (!select) return false;
      const setter = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value').set;
      setter.call(select, ${JSON.stringify(gamma.id)});
      select.dispatchEvent(new Event('change', { bubbles: true }));
      return true;
    })()`);
    const gammaReady = await waitFor(async () =>
      js(`(() => {
        const select = document.querySelector('#chat-model');
        if (!select || select.value !== ${JSON.stringify(gamma.id)}) return false;
        const wrapper = select.closest('div.mb-2');
        const text = wrapper ? wrapper.innerText : '';
        return text.includes(${JSON.stringify(INACTIVE_HELPER)}) &&
          select.selectedOptions?.[0]?.textContent?.trim() === 'Gamma · Local (inactif)';
      })()`),
    );
    const selectedUi = await js(`(() => {
      const select = document.querySelector('#chat-model');
      const wrapper = select?.closest('div.mb-2');
      return {
        value: select?.value ?? null,
        selectedLabel: select?.selectedOptions?.[0]?.textContent?.trim() ?? null,
        helperText: wrapper?.innerText ?? '',
      };
    })()`);

    const manualStart = calls.length;
    const manualSent = await typeAndSend(MANUAL_QUESTION);
    const manualDone = await waitFor(async () =>
      js(`(() => {
        const log = document.querySelector('[role="log"]')?.innerText || '';
        return log.includes(${JSON.stringify(MANUAL_QUESTION)}) &&
          log.includes('Reponse de gamma : mode manuel.') &&
          !document.querySelector('button[aria-label="Arrêter la réponse"]') &&
          Boolean(document.querySelector('button[aria-label="Envoyer le message"]'));
      })()`),
    );
    const manualCalls = calls.slice(manualStart);
    const manualUi = await js(`(() => {
      const rows = Array.from(document.querySelectorAll('[role="log"] > div')).map((row) =>
        (row.innerText || '').replace(/\\s+/g, ' ').trim(),
      );
      const manualRow = rows.find((text) => text.includes(${JSON.stringify(MANUAL_QUESTION)})) || '';
      const autoRow = rows.find((text) => text.includes(${JSON.stringify(AUTO_QUESTION)})) || '';
      const select = document.querySelector('#chat-model');
      return {
        manualRow,
        autoRow,
        selectedValue: select?.value ?? null,
      };
    })()`);
    const afterManual = store.listChat(10);
    const manualUser = afterManual[2];
    const manualAgent = afterManual[3];

    const modelsAfter = store.listModels();
    const statusOf = (id) => modelsAfter.find((model) => model.id === id)?.status || '';
    const statuses = {
      alpha: statusOf(alpha.id),
      beta: statusOf(beta.id),
      gamma: statusOf(gamma.id),
    };

    const checks = {
      selectPresent: initialChecks.selectPresent,
      selectEnabled: initialChecks.selectEnabled,
      autoDefault: initialChecks.autoDefault,
      activeOptions: initialChecks.activeOptions,
      inactiveOption: initialChecks.inactiveOption,
      optionGroups: initialChecks.groups,
      autoHelper: initialChecks.helper,
      autoSent,
      autoFinished: autoDone,
      autoActiveOnly:
        autoCalls.length === 2 &&
        autoCalls.every((call) => !call.judge) &&
        ['alpha', 'beta'].every((name) => autoCalls.some((call) => call.model === name)) &&
        !autoCalls.some((call) => call.model === 'gamma'),
      autoNoModelBadge: !autoUi.includes('Modèle :'),
      autoSaved:
        afterAuto.length === 2 &&
        autoUser?.role === 'user' &&
        autoUser?.content === AUTO_QUESTION &&
        autoUser?.model_id === undefined &&
        autoUser?.model_name === undefined &&
        autoAgent?.role === 'agent' &&
        autoAgent?.scores?.length === 2 &&
        autoAgent.scores.every((row) => row.model_id === alpha.id || row.model_id === beta.id),
      inactiveSelected:
        gammaSelected &&
        gammaReady &&
        selectedUi.value === gamma.id &&
        selectedUi.selectedLabel === 'Gamma · Local (inactif)' &&
        String(selectedUi.helperText || '').includes(INACTIVE_HELPER),
      manualSent,
      manualFinished: manualDone,
      manualOnlyGamma:
        manualCalls.length === 1 && manualCalls[0].model === 'gamma' && !manualCalls[0].judge,
      manualBadge:
        manualUi.manualRow.includes('Modèle : Gamma') &&
        !manualUi.autoRow.includes('Modèle :') &&
        manualUi.selectedValue === gamma.id,
      manualSaved:
        afterManual.length === 4 &&
        manualUser?.role === 'user' &&
        manualUser?.content === MANUAL_QUESTION &&
        manualUser?.model_id === gamma.id &&
        manualUser?.model_name === 'Gamma' &&
        manualAgent?.role === 'agent' &&
        manualAgent?.scores?.length === 1 &&
        manualAgent.scores[0]?.model_id === gamma.id &&
        manualAgent?.judge_model === '' &&
        manualAgent?.comparison_mode === undefined,
      statusPreserved:
        statuses.alpha === 'active' && statuses.beta === 'active' && statuses.gamma === 'inactive',
    };
    const result = {
      ok: Object.values(checks).every(Boolean),
      checks,
      calls: calls.map((call) => call.model),
      statuses,
      selected: {
        value: selectedUi.value,
        label: selectedUi.selectedLabel,
      },
      manualRow: manualUi.manualRow,
      options: initial.options?.map((option) => option.label) || [],
      groups: initial.groups || [],
    };
    await finish(result, result.ok ? 0 : 1);
  })
  .catch((err) => {
    finish({ ok: false, error: err?.message || String(err) }, 1);
  });
