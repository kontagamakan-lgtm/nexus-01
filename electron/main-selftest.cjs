'use strict';

const fs = require('node:fs');
const { startLocalTestProvider } = require('./test-provider.cjs');

function createSelfTests({ app, store, cleanupSmoke }) {
  async function runWipeTest(win) {
    const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
    const js = (code) => win.webContents.executeJavaScript(code);
    const result = { ok: false };
    let provider = null;
    const stopProvider = () => {
      try {
        provider?.close();
      } catch {
        /* serveur déjà fermé */
      }
    };
    try {
      await new Promise((resolve, reject) => {
        const timer = setTimeout(() => reject(new Error('Délai de chargement dépassé.')), 20000);
        win.webContents.once('did-finish-load', () => {
          clearTimeout(timer);
          resolve();
        });
      });
      // Le test part d'une base vide : il crée ses données par les opérations réelles.
      provider = await startLocalTestProvider();
      const baseUrl = provider.baseUrl;
      let setupReady = false;
      for (let index = 0; index < 120 && !setupReady; index += 1) {
        try {
          setupReady = await js(`document.body.innerText.includes('Bienvenue dans NEXUS-01')`);
        } catch {
          /* interface en cours de chargement */
        }
        if (!setupReady) await wait(100);
      }
      if (!setupReady) throw new Error('Écran de configuration initial introuvable.');
      const setupPayload = {
        settings: {
          baseUrl,
          apiKey: 'cle-wipe-reelle',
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
        throw new Error(`Configuration réelle en échec : ${JSON.stringify(setupResult?.error || null)}`);
      }
      win.reload();
      // Attendre la console : en CI lente, l'interface peut finir de se monter apres le chargement.
      let booted = false;
      for (let index = 0; index < 120 && !booted; index += 1) {
        try {
          booted = await js(
            `document.body.innerText.includes("Console d'orchestration") && Boolean(document.querySelector('#prompt'))`,
          );
        } catch {
          /* interface en cours de chargement */
        }
        if (!booted) await wait(100);
      }
      if (!booted) throw new Error('Console indisponible après la configuration réelle.');
      const taskResult = await js(
        `window.nexus.tasks.run(${JSON.stringify('Tâche réelle pour le test d’effacement')}, 'wipe-task-1')`,
      );
      if (!taskResult?.ok || !taskResult?.data?.task) {
        throw new Error(`Tâche réelle en échec : ${JSON.stringify(taskResult?.error || null)}`);
      }
      const chatResult = await js(
        `window.nexus.chat.send(${JSON.stringify('Bonjour réel pour le test d’effacement')}, 'wipe-chat-1')`,
      );
      if (!chatResult?.ok) {
        throw new Error(`Chat réel en échec : ${JSON.stringify(chatResult?.error || null)}`);
      }
      await store.flush();
      const createdStats = store.stats();
      result.createdModels = createdStats.models.length;
      result.createdTasks = createdStats.taskCount;
      result.createdChat = createdStats.chatCount;
      if (result.createdModels !== 3 || result.createdTasks !== 1 || result.createdChat < 2) {
        throw new Error('Les données réelles n’ont pas été créées.');
      }
      // Une copie locale existe avant l'effacement : elle doit revenir depuis l'assistant.
      await store.flush();
      const backupFile = `${store.dbFile()}.sauvegarde-e2e`;
      fs.copyFileSync(store.dbFile(), backupFile);
      await js(`location.hash = '#/parametres'`);

      const hasButton = `[...document.querySelectorAll('button')].some((button) => button.textContent.includes('Effacer toutes mes données'))`;
      let found = false;
      for (let index = 0; index < 120 && !found; index += 1) {
        found = await js(hasButton);
        if (!found) await wait(100);
      }

      const opened = await js(`(() => {
        const target = [...document.querySelectorAll('button')].find((button) => button.textContent.includes('Effacer toutes mes données'));
        if (!target) return false;
        target.click();
        return true;
      })()`);

      const hasConfirm = `[...document.querySelectorAll('button')].some((button) => button.textContent.trim() === 'Tout effacer')`;
      let dialog = false;
      for (let index = 0; index < 40 && !dialog; index += 1) {
        dialog = await js(hasConfirm);
        if (!dialog) await wait(100);
      }

      let confirmed = false;
      try {
        confirmed = await js(`(() => {
          const target = [...document.querySelectorAll('button')].find((button) => button.textContent.trim() === 'Tout effacer');
          if (!target) return false;
          target.click();
          return true;
        })()`);
      } catch {
        // Le rechargement peut detruire le contexte pendant l'appel.
        confirmed = true;
      }

      let setup = false;
      for (let index = 0; index < 120 && !setup; index += 1) {
        try {
          setup = await js(`document.body.innerText.includes('Bienvenue dans NEXUS-01')`);
        } catch {
          /* contexte detruit pendant le rechargement */
        }
        if (!setup) await wait(150);
      }

      const stats = store.stats();
      result.opened = opened;
      result.confirmed = confirmed;
      result.setup = setup;
      result.models = stats.models.length;
      result.tasks = stats.taskCount;
      result.chat = stats.chatCount;
      result.hasKey = Boolean(store.getSettings().apiKey);
      result.onboarding = Boolean(stats.settings.onboardingDone);

      // La copie locale creee avant l'effacement doit revenir depuis l'ecran d'accueil.
      const hasRestoreButton = `[...document.querySelectorAll('button')].some((button) => button.textContent.includes('Restaurer la copie'))`;
      let restoreFound = false;
      for (let index = 0; index < 80 && !restoreFound; index += 1) {
        try {
          restoreFound = await js(hasRestoreButton);
        } catch {
          /* rechargement en cours */
        }
        if (!restoreFound) await wait(100);
      }
      let restoreOpened = false;
      try {
        restoreOpened = await js(`(() => {
          const target = [...document.querySelectorAll('button')].find((button) => button.textContent.includes('Restaurer la copie'));
          if (!target) return false;
          target.click();
          return true;
        })()`);
      } catch {
        restoreOpened = false;
      }
      const hasRestoreConfirm = `[...document.querySelectorAll('[role="dialog"] button')].some((button) => button.textContent.trim() === 'Restaurer')`;
      let restoreDialog = false;
      for (let index = 0; index < 40 && !restoreDialog; index += 1) {
        try {
          restoreDialog = await js(hasRestoreConfirm);
        } catch {
          /* fenetre en cours de fermeture */
        }
        if (!restoreDialog) await wait(100);
      }
      let restoreConfirmed = false;
      try {
        restoreConfirmed = await js(`(() => {
          const target = [...document.querySelectorAll('[role="dialog"] button')].find((button) => button.textContent.trim() === 'Restaurer');
          if (!target) return false;
          target.click();
          return true;
        })()`);
      } catch {
        // Le rechargement peut detruire le contexte pendant l'appel.
        restoreConfirmed = true;
      }

      let restoredUi = false;
      for (let index = 0; index < 120 && !restoredUi; index += 1) {
        try {
          restoredUi = await js(`document.body.innerText.includes("Console d'orchestration")`);
        } catch {
          /* contexte detruit pendant le rechargement */
        }
        if (!restoredUi) await wait(150);
      }
      const restoredStats = store.stats();
      result.restoredModels = restoredStats.models.length;
      result.restoredTasks = restoredStats.taskCount;
      result.restoredChat = restoredStats.chatCount;
      result.restoredOnboarding = Boolean(restoredStats.settings.onboardingDone);
      result.restored = Boolean(
        restoreFound &&
          restoreOpened &&
          restoreDialog &&
          restoreConfirmed &&
          restoredUi &&
          result.restoredModels === 3 &&
          result.restoredTasks === 1 &&
          result.restoredChat >= 2 &&
          result.restoredOnboarding,
      );

      result.ok = Boolean(
        opened &&
          confirmed &&
          setup &&
          result.models === 0 &&
          result.tasks === 0 &&
          result.chat === 0 &&
          !result.hasKey &&
          !result.onboarding &&
          result.restored,
      );
      if (!found) result.error = 'Bouton d’effacement introuvable.';
      else if (!dialog) result.error = 'Dialogue de confirmation introuvable.';
      else if (!setup) result.error = 'Retour à l’assistant manquant.';
      else if (!restoreFound) result.error = 'Copie locale introuvable dans l’assistant.';
      else if (!restoreDialog) result.error = 'Confirmation de restauration introuvable.';
      else if (!restoredUi) result.error = 'Retour à la console après restauration manquant.';
      else if (!result.restored) result.error = 'Données non restaurées.';
    } catch (err) {
      result.error = err.message;
    }
    stopProvider();
    process.stdout.write(`WIPE ${JSON.stringify(result)}\n`);
    cleanupSmoke();
    app.exit(result.ok ? 0 : 1);
  }

  async function runSmoke(win) {
    const checks = { preload: null, rootChildren: 0, models: 0, generation: 0 };
    try {
      await new Promise((resolve, reject) => {
        const timer = setTimeout(() => reject(new Error('Délai de chargement dépassé.')), 20000);
        win.webContents.once('did-finish-load', () => {
          clearTimeout(timer);
          resolve();
        });
      });
      checks.preload = await win.webContents.executeJavaScript('typeof window.nexus');
      checks.rootChildren = await win.webContents.executeJavaScript(
        'document.getElementById("root")?.childElementCount ?? 0',
      );
      checks.streamApi = await win.webContents.executeJavaScript(
        'typeof window.nexus?.stream?.onDelta === "function" && typeof window.nexus?.tasks?.run === "function"',
      );
      await store.flush();
      const stats = store.stats();
      checks.models = stats.models.length;
      checks.generation = stats.state.generation;
      const ok = checks.preload === 'object' && checks.rootChildren > 0 && checks.streamApi === true;
      process.stdout.write(`SMOKE ${JSON.stringify({ ok, ...checks })}\n`);
      cleanupSmoke();
      app.exit(ok ? 0 : 1);
    } catch (err) {
      process.stdout.write(`SMOKE ${JSON.stringify({ ok: false, error: err.message })}\n`);
      cleanupSmoke();
      app.exit(1);
    }
  }

  return { runWipeTest, runSmoke };
}

module.exports = { createSelfTests };
