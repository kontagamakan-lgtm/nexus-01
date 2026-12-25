const fs = require('node:fs');
const path = require('node:path');

function createCapture({ captureDir, store, startLocalTestProvider, cleanupSmoke, exit }) {
  async function prepareCaptureData(win) {
    const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
    const js = (code) => win.webContents.executeJavaScript(code);
    let screen = '';
    for (let index = 0; index < 150 && !screen; index += 1) {
      try {
        screen = await js(`document.body.innerText.includes('Bienvenue dans NEXUS-01')
          ? 'setup'
          : (document.body.innerText.includes("Console d'orchestration") ? 'console' : '')`);
      } catch {
        /* interface en cours de chargement */
      }
      if (!screen) await wait(100);
    }
    if (screen === 'setup') {
      const provider = await startLocalTestProvider();
      try {
        const setupPayload = {
          settings: {
            baseUrl: provider.baseUrl,
            apiKey: 'cle-capture-locale',
            onboardingDone: true,
            maxParallel: 3,
            autoJudge: false,
            obsidianEnabled: false,
            obsidianPrompted: true,
            brainLimitMb: 500,
          },
          models: [
            { name: 'Alpha', provider: 'Local', api_model: 'alpha', specialty: 'general', temperature: 0.4 },
            { name: 'Beta', provider: 'Local', api_model: 'beta', specialty: 'code', temperature: 0.4 },
            { name: 'Gamma', provider: 'Local', api_model: 'gamma', specialty: 'analyse', temperature: 0.4 },
          ],
        };
        const setupResult = await js(
          `window.nexus.settings.completeSetup(${JSON.stringify(setupPayload)})`,
        );
        if (!setupResult?.ok) {
          throw new Error(`Configuration de capture en échec : ${JSON.stringify(setupResult?.error || null)}`);
        }
        win.reload();
        let ready = false;
        for (let index = 0; index < 150 && !ready; index += 1) {
          try {
            ready = await js(
              `document.body.innerText.includes("Console d'orchestration") && Boolean(document.querySelector('#prompt'))`,
            );
          } catch {
            /* rechargement en cours */
          }
          if (!ready) await wait(100);
        }
        if (!ready) throw new Error('Console indisponible après la configuration de capture.');
        const taskResult = await js(
          `window.nexus.tasks.run(${JSON.stringify('Préparer une synthèse sur les énergies renouvelables')}, 'capture-task-1')`,
        );
        if (!taskResult?.ok || !taskResult?.data?.task) {
          throw new Error(`Tâche de capture en échec : ${JSON.stringify(taskResult?.error || null)}`);
        }
        const chatResult = await js(
          `window.nexus.chat.send(${JSON.stringify('Comment choisis-tu la meilleure réponse ?')}, 'capture-chat-1')`,
        );
        if (!chatResult?.ok) {
          throw new Error(`Chat de capture en échec : ${JSON.stringify(chatResult?.error || null)}`);
        }
        const evolutionResult = await js('window.nexus.evolve.run()');
        if (!evolutionResult?.ok) {
          throw new Error(`Cycle de capture en échec : ${JSON.stringify(evolutionResult?.error || null)}`);
        }
        await store.flush();
      } finally {
        provider.close();
      }
    } else if (screen !== 'console') {
      throw new Error('Écran initial de capture introuvable.');
    }
    let ready = false;
    for (let index = 0; index < 150 && !ready; index += 1) {
      try {
        ready = await js(
          `Boolean(document.querySelector('#prompt')) && document.body.innerText.includes('Nouvelle tâche') && document.body.innerText.includes('Noyau prêt')`,
        );
      } catch {
        /* interface en cours de chargement */
      }
      if (!ready) await wait(100);
    }
    if (!ready) throw new Error('Console de capture indisponible.');
  }

  async function capturePages(win) {
    fs.mkdirSync(captureDir, { recursive: true });
    const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
    const until = (selector, title) =>
      win.webContents.executeJavaScript(`(async () => {
        for (let index = 0; index < 80; index += 1) {
          const heading = document.querySelector('h1')?.textContent?.trim() ?? '';
          if (document.querySelector(${JSON.stringify(selector)}) && heading.includes(${JSON.stringify(title)})) {
            return true;
          }
          await new Promise((resolve) => setTimeout(resolve, 100));
        }
        return false;
      })()`);
    await new Promise((resolve) => {
      if (!win.webContents.isLoading()) return resolve();
      win.webContents.once('did-finish-load', resolve);
    });
    await prepareCaptureData(win);
    await wait(1200);
    const pages = [
      ['console', '/console', '#prompt', "Console d'orchestration"],
      ['agent', '/agent', 'button[role="tab"]', 'Agent'],
      ['chat', '/chat', '#chat-input', 'Chat'],
      ['modeles', '/modeles', 'input[type="range"]', 'Hub des modèles'],
      ['evolution', '/evolution', 'main section', 'Optimisation des paramètres'],
      ['journal', '/journal', 'main section', 'Journal de bord'],
      ['parametres', '/parametres', '#settings-base', 'Paramètres'],
      ['confidentialite', '/confidentialite', 'main section', 'Confidentialité'],
      ['conditions', '/conditions', 'main section', "Conditions d'utilisation"],
    ];
    for (const [name, route, selector, title] of pages) {
      await win.webContents.executeJavaScript(`window.location.hash = ${JSON.stringify(route)};`);
      await until(selector, title);
      await wait(400);
      const image = await win.webContents.capturePage();
      fs.writeFileSync(path.join(captureDir, `${name}.png`), image.toPNG());
    }
    process.stdout.write(`CAPTURE ${captureDir}\n`);
    cleanupSmoke();
    exit(0);
  }

  return { prepareCaptureData, capturePages };
}

module.exports = { createCapture };
