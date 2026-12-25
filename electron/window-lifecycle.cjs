/** Gestion des bornes de fenêtre et des diagnostics de rendu. */

function restoreBounds(store, screen) {
  const saved = store.windowBounds();
  if (!saved || typeof saved.width !== 'number' || typeof saved.height !== 'number') {
    return { width: 1320, height: 880 };
  }
  // La fenetre revient sur l'ecran ou elle etait, pas forcement l'ecran principal.
  const display = screen.getDisplayMatching({
    x: typeof saved.x === 'number' ? saved.x : 0,
    y: typeof saved.y === 'number' ? saved.y : 0,
    width: saved.width,
    height: saved.height,
  });
  const area = display.workArea;
  return {
    width: Math.min(Math.max(980, saved.width), area.width),
    height: Math.min(Math.max(700, saved.height), area.height),
    x: typeof saved.x === 'number' ? Math.min(Math.max(area.x - 20, saved.x), area.x + area.width - 200) : undefined,
    y: typeof saved.y === 'number' ? Math.min(Math.max(area.y, saved.y), area.y + area.height - 120) : undefined,
  };
}

function createBoundsSaver(store) {
  let boundsTimer = null;
  return function saveBounds(win) {
    clearTimeout(boundsTimer);
    boundsTimer = setTimeout(() => {
      if (!win || win.isDestroyed()) return;
      const maximized = win.isMaximized();
      const bounds = maximized ? store.windowBounds() : win.getBounds();
      store.saveWindowBounds({ ...(bounds || {}), maximized });
    }, 400);
  };
}

function attachRenderDiagnostics(win, { app, dialog, log }) {
  win.webContents.on('render-process-gone', async (_event, details) => {
    log.error('Processus de rendu interrompu', details);
    if (win.isDestroyed()) return;
    try {
      const { response } = await dialog.showMessageBox(win, {
        type: 'error',
        title: 'NEXUS-01',
        message: "L'interface s'est arrêtée.",
        detail: 'Vos données locales sont intactes. Rechargez la fenêtre pour reprendre.',
        buttons: ['Recharger', 'Quitter'],
        defaultId: 0,
        cancelId: 1,
      });
      if (response === 0) win.reload();
      else app.quit();
    } catch {
      /* fenetre deja fermee */
    }
  });
  win.webContents.on('did-fail-load', (_event, code, description) => {
    log.error('Chargement de la page en echec', { code, description });
  });
}

module.exports = { restoreBounds, createBoundsSaver, attachRenderDiagnostics };
