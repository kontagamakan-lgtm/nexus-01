/* global window, document, customElements */
/**
 * Vérification du POC BlockSuite dans l'onglet Documents et OCR.
 * Mesure le chargement paresseux, le bundle, les violations CSP et
 * l'accessibilité (axe-core) dans la fenêtre Electron réelle, puis vérifie
 * les modes Page, Edgeless (whiteboard) et Data View interactif.
 */
const fs = require('node:fs');
const path = require('node:path');
const zlib = require('node:zlib');
const { _electron: electron } = require('playwright');

const ROOT = path.resolve(__dirname, '..');
const DIST = path.join(ROOT, 'dist');

function assetStats(prefix) {
  const dir = path.join(DIST, 'assets');
  const files = fs.readdirSync(dir).filter((name) => name.startsWith(prefix));
  return files.map((name) => {
    const content = fs.readFileSync(path.join(dir, name));
    return { name, rawBytes: content.length, gzipBytes: zlib.gzipSync(content).length };
  });
}

async function main() {
  const result = {
    ok: false,
    bundle: { initial: assetStats('index-'), poc: assetStats('BlockSuiteEditorPoc-') },
    lazy: {},
    csp: {},
    a11y: {},
    a11yModes: {},
    editor: {},
    edgeless: {},
    dataView: {},
    errors: [],
  };
  const logs = [];
  let app = null;
  try {
    app = await electron.launch({
      executablePath: require('electron'),
      args: [path.join(ROOT, 'scripts', 'blocksuite-poc-main.cjs')],
      timeout: 60000,
    });
    const page = await app.firstWindow({ timeout: 60000 });
    page.on('console', (message) => {
      if (message.type() === 'error' || message.type() === 'warning') {
        logs.push(`${message.type()}: ${message.text()}`);
      }
    });
    page.on('pageerror', (error) => logs.push(`pageerror: ${error.message}`));

    await page.waitForSelector('[role="tab"]', { timeout: 30000 });
    await page.getByRole('tab', { name: /Documents et OCR/ }).click();
    const openButton = page.getByRole('button', { name: 'Ouvrir le POC BlockSuite' });
    await openButton.waitFor({ state: 'visible', timeout: 15000 });
    await page.evaluate(() => {
      window.__pocCspViolations = [];
      document.addEventListener('securitypolicyviolation', (event) => {
        window.__pocCspViolations.push({
          directive: event.violatedDirective,
          blockedURI: event.blockedURI,
          sourceFile: event.sourceFile,
        });
      });
    });
    const requestsBefore = await app.evaluate(() => global.__pocRequests || []);
    result.lazy.chunkBeforeOpen = requestsBefore.length > 0;

    await openButton.click();
    await page.waitForSelector('[data-testid="blocksuite-editor-host"] editor-host', { timeout: 30000 });
    await page.waitForFunction(
      () => {
        const host = document.querySelector('[data-testid="blocksuite-editor-host"]');
        if (!host) return false;
        let found = false;
        const walk = (root) => {
          if (root.querySelector && root.querySelector('[contenteditable="true"]')) found = true;
          if (root.shadowRoot) walk(root.shadowRoot);
          for (const child of root.children || []) walk(child);
        };
        walk(host);
        return found;
      },
      { timeout: 30000 },
    );
    await page.waitForFunction(
      () => document.getElementById('blocksuite-poc-panel')?.innerText?.includes('POC BlockSuite local'),
      { timeout: 20000 },
    );
    await page.waitForFunction(
      () => {
        const panel = document.getElementById('blocksuite-poc-panel');
        const host = document.querySelector('[data-testid="blocksuite-editor-host"] editor-host');
        return Boolean(
          panel &&
            host &&
            panel.innerText.includes('POC BlockSuite local') &&
            panel.querySelectorAll('.inline-editor[contenteditable="true"]').length > 0,
        );
      },
      { timeout: 15000 },
    );

    const beforeEdit = await page.evaluate(() => {
      const panel = document.getElementById('blocksuite-poc-panel');
      const host = document.querySelector('[data-testid="blocksuite-editor-host"]');
      return {
        text: panel.innerText.slice(0, 800),
        hasHost: Boolean(host && host.querySelector('editor-host')),
        editables: panel.querySelectorAll('.inline-editor[contenteditable="true"]').length,
        tags: ['affine-page-root', 'affine-note', 'affine-paragraph', 'rich-text'].map((tag) => ({
          tag,
          defined: Boolean(customElements.get(tag)),
        })),
        resources: performance.getEntriesByType('resource').map((entry) => entry.name).filter((name) => name.includes('BlockSuiteEditorPoc')),
      };
    });
    result.editor = beforeEdit;
    const requestsAfter = await app.evaluate(() => global.__pocRequests || []);
    result.lazy.chunkLoaded = requestsAfter.length > 0;
    result.lazy.requests = requestsAfter;
    result.lazy.resources = beforeEdit.resources;

    const stamp = `POC-EDIT-${Date.now().toString().slice(-5)}`;
    const editable = page.locator('.inline-editor[contenteditable="true"]').first();
    await editable.click({ timeout: 15000 });
    await page.keyboard.press('End');
    await page.keyboard.type(` ${stamp}`, { delay: 15 });
    await page.waitForFunction(
      (needle) => document.getElementById('blocksuite-poc-panel')?.innerText?.includes(needle),
      stamp,
      { timeout: 10000 },
    );
    result.editor.editVisible = await page.evaluate(
      (needle) => document.getElementById('blocksuite-poc-panel')?.innerText?.includes(needle),
      stamp,
    );

    const axeSource = fs.readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8');
    await page.evaluate(axeSource);
    const runAxe = async () =>
      page.evaluate(async () => {
        const target = document.getElementById('blocksuite-poc-panel');
        const report = await window.axe.run(target, {
          runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] },
        });
        return {
          violations: report.violations.map((item) => ({
            id: item.id,
            impact: item.impact,
            help: item.help,
            nodes: item.nodes.length,
            targets: item.nodes.slice(0, 3).map((node) => node.target.join(' ')),
          })),
          passes: report.passes.length,
          incomplete: report.incomplete.map((item) => item.id),
        };
      });
    result.a11y = await runAxe();
    result.a11yModes.page = result.a11y;

    // Mode Edgeless : whiteboard réel, note déplaçable et surface canvas.
    await page.getByTestId('blocksuite-mode-edgeless').click();
    await page.waitForSelector('affine-edgeless-root', { timeout: 20000 });
    await page.waitForFunction(
      () => {
        const panel = document.getElementById('blocksuite-poc-panel');
        const note = panel?.querySelector('affine-edgeless-note');
        const canvas = panel?.querySelector('affine-surface canvas');
        return Boolean(
          panel?.innerText?.includes('Whiteboard Edgeless BlockSuite') &&
            note &&
            canvas &&
            note.getBoundingClientRect().width > 0,
        );
      },
      { timeout: 15000 },
    );
    const note = page.locator('affine-edgeless-note').first();
    await note.scrollIntoViewIfNeeded().catch(() => {});
    const noteBefore = await note.evaluate((el) => ({
      left: Number.parseFloat(el.style.left) || 0,
      top: Number.parseFloat(el.style.top) || 0,
    }));
    const box = await note.boundingBox();
    if (box) {
      await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
      await page.mouse.down();
      await page.mouse.move(box.x + box.width / 2 + 70, box.y + box.height / 2 + 25, { steps: 8 });
      await page.mouse.up();
      await page
        .waitForFunction(
          (before) => {
            const note = document.querySelector('#blocksuite-poc-panel affine-edgeless-note');
            if (!note) return false;
            const left = Number.parseFloat(note.style.left) || 0;
            const top = Number.parseFloat(note.style.top) || 0;
            return Math.abs(left - before.left) > 20 || Math.abs(top - before.top) > 15;
          },
          noteBefore,
          { timeout: 6000 },
        )
        .catch(() => undefined);
    }
    const noteAfter = await note.evaluate((el) => ({
      left: Number.parseFloat(el.style.left) || 0,
      top: Number.parseFloat(el.style.top) || 0,
    }));
    result.edgeless = await page.evaluate(
      ({ before, after }) => {
        const panel = document.getElementById('blocksuite-poc-panel');
        return {
          hasRoot: Boolean(panel.querySelector('affine-edgeless-root')),
          hasSurfaceCanvas: Boolean(panel.querySelector('affine-surface canvas')),
          notes: panel.querySelectorAll('affine-edgeless-note').length,
          text: panel.innerText.slice(0, 700),
          noteMoved: Math.abs(after.left - before.left) > 20 || Math.abs(after.top - before.top) > 15,
          noteBefore: before,
          noteAfter: after,
        };
      },
      { before: noteBefore, after: noteAfter },
    );
    result.a11yModes.edgeless = await runAxe();
    try {
      await page.screenshot({
        path: path.join(require('node:os').tmpdir(), 'nexus-blocksuite-poc-edgeless.png'),
        timeout: 30000,
      });
    } catch {
      /* capture facultative */
    }

    // Mode Data View : table interactive, ajout de ligne réel.
    await page.getByTestId('blocksuite-mode-data').click();
    await page.waitForSelector('affine-database', { timeout: 20000 });
    await page.waitForFunction(
      () => {
        const panel = document.getElementById('blocksuite-poc-panel');
        if (!panel || !panel.innerText.includes('Tâches du POC')) return false;
        let rows = 0;
        const walk = (root) => {
          for (const el of root.querySelectorAll ? root.querySelectorAll('*') : []) {
            if (el.tagName === 'DATA-VIEW-TABLE-ROW') rows += 1;
            if (el.shadowRoot) walk(el.shadowRoot);
          }
        };
        walk(panel);
        return rows > 0;
      },
      { timeout: 15000 },
    );
    const countRows = () =>
      page.evaluate(() => {
        const panel = document.getElementById('blocksuite-poc-panel');
        let rows = 0;
        const walk = (root) => {
          for (const el of root.querySelectorAll ? root.querySelectorAll('*') : []) {
            if (el.tagName === 'DATA-VIEW-TABLE-ROW') rows += 1;
            if (el.shadowRoot) walk(el.shadowRoot);
          }
        };
        walk(panel);
        return rows;
      });
    const rowsBefore = await countRows();
    const addButton = page.getByRole('button', { name: /New Record/ }).first();
    await addButton.click({ timeout: 10000 });
    await page
      .waitForFunction(
        (before) => {
          const panel = document.getElementById('blocksuite-poc-panel');
          if (!panel) return false;
          let rows = 0;
          const walk = (root) => {
            for (const el of root.querySelectorAll ? root.querySelectorAll('*') : []) {
              if (el.tagName === 'DATA-VIEW-TABLE-ROW') rows += 1;
              if (el.shadowRoot) walk(el.shadowRoot);
            }
          };
          walk(panel);
          return rows > before;
        },
        rowsBefore,
        { timeout: 8000 },
      )
      .catch(() => undefined);
    const rowsAfter = await countRows();
    result.dataView = await page.evaluate(
      ({ before, after }) => {
        const panel = document.getElementById('blocksuite-poc-panel');
        return {
          hasDatabase: Boolean(panel.querySelector('affine-database')),
          rowsBefore: before,
          rowsAfter: after,
          addedRow: after === before + 1,
          text: panel.innerText.slice(0, 900),
        };
      },
      { before: rowsBefore, after: rowsAfter },
    );
    result.a11yModes.data = await runAxe();

    result.csp.violations = await page.evaluate(() => window.__pocCspViolations || []);

    try {
      await page.screenshot({ path: path.join(require('node:os').tmpdir(), 'nexus-blocksuite-poc.png'), timeout: 15000 });
    } catch {
      /* capture facultative */
    }

    const serious = Object.values(result.a11yModes)
      .flatMap((report) => report.violations || [])
      .filter((item) => item.impact === 'serious' || item.impact === 'critical');
    result.ok = Boolean(
      result.editor.hasHost &&
        result.editor.editables > 0 &&
        result.editor.editVisible &&
        result.edgeless.hasRoot &&
        result.edgeless.hasSurfaceCanvas &&
        result.edgeless.noteMoved &&
        result.dataView.hasDatabase &&
        result.dataView.addedRow &&
        result.csp.violations.length === 0 &&
        !result.lazy.chunkBeforeOpen &&
        result.lazy.chunkLoaded &&
        serious.length === 0,
    );
    result.errors = [
      !result.editor.hasHost && 'Éditeur BlockSuite non monté.',
      !result.editor.editVisible && 'Édition du paragraphe non visible.',
      !result.edgeless.hasRoot && 'Mode Edgeless non monté.',
      !result.edgeless.hasSurfaceCanvas && 'Surface canvas Edgeless absente.',
      !result.edgeless.noteMoved && 'Note Edgeless non déplaçable.',
      !result.dataView.hasDatabase && 'Data View non montée.',
      !result.dataView.addedRow && 'Ajout de ligne Data View non visible.',
      result.csp.violations.length > 0 && 'Violations CSP détectées.',
      result.lazy.chunkBeforeOpen && 'Chunk BlockSuite chargé avant ouverture.',
      !result.lazy.chunkLoaded && 'Chunk BlockSuite non chargé.',
      serious.length > 0 && 'Violations axe-core sérieuses ou critiques.',
    ].filter(Boolean);
  } catch (error) {
    result.errors.push(error instanceof Error ? error.stack || error.message : String(error));
  } finally {
    if (app) await app.close().catch(() => {});
  }
  result.logs = logs.slice(0, 20);
  process.stdout.write(`BLOCKSUITE_POC ${JSON.stringify(result, null, 2)}\n`);
  process.exit(result.ok ? 0 : 1);
}

main().catch((error) => {
  process.stderr.write(`${error && error.stack ? error.stack : error}\n`);
  process.exit(1);
});
