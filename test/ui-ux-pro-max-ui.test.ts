// @vitest-environment jsdom
/* eslint-disable @typescript-eslint/no-explicit-any */
import { act, createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import ToastProvider from '../src/components/Toast';
import ReviewPanel from '../src/components/agent/ReviewPanel';
import { installUiBridge, type UiBridge } from './helpers/ui-bridge';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let bridge: UiBridge;
let root: Root | null = null;
let container: HTMLDivElement | null = null;

beforeEach(() => {
  bridge = installUiBridge();
  bridge.install();
});

afterEach(() => {
  if (root && container) {
    act(() => root?.unmount());
    container.remove();
  }
  root = null;
  container = null;
  delete (window as any).nexus;
  document.body.innerHTML = '';
  vi.restoreAllMocks();
});

async function flush(ms = 10) {
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, ms));
  });
}

async function click(el: Element) {
  await act(async () => {
    (el as HTMLElement).click();
  });
  await flush(5);
}

function emptyCatalog(attribution: string, license = 'MIT') {
  return {
    license,
    attribution,
    manifestStatus: { ok: true, problems: [], checked: 0, total: 0 },
    items: [],
    limits: { maxSkills: 50, maxCommands: 50, maxSkillChars: 12000, maxCommandChars: 4000, maxImportItems: 20 },
  };
}

describe('Pack UI UX Pro Max dans l’onglet Revue', () => {
  it('affiche le catalogue et importe la sélection par le même chemin que les autres packs', async () => {
    bridge.handlers['skillReview.analyze'] = vi.fn(async () => ({
      ok: true,
      data: { generatedAt: '', items: [], counts: { keep: 0, improve: 0, merge: 0, archive: 0 }, summary: 'Aucune compétence ou commande active.' },
    }));
    bridge.handlers['ecc.list'] = vi.fn(async () => ({ ok: true, data: emptyCatalog('ECC') }));
    bridge.handlers['enquete.list'] = vi.fn(async () => ({ ok: true, data: emptyCatalog('Decepticon', 'Apache-2.0') }));
    bridge.handlers['aas.list'] = vi.fn(async () => ({ ok: true, data: emptyCatalog('AAS', 'Licences mixtes (voir NOTICE)') }));
    bridge.handlers['design.list'] = vi.fn(async () => ({ ok: true, data: emptyCatalog('Adapté de Design DNA (OzyAcc)') }));
    bridge.handlers['stickman.list'] = vi.fn(async () => ({ ok: true, data: emptyCatalog('Adapté de Stickman Video Director') }));
    bridge.handlers['uiux.list'] = vi.fn(async () => ({
      ok: true,
      data: {
        license: 'MIT',
        attribution: 'Adapté de UI UX Pro Max, Copyright (c) 2024 Next Level Builder',
        manifestStatus: { ok: true, problems: [], checked: 2, total: 2 },
        items: [
          { id: 'skill:ui-ux-pro-max', name: 'ui-ux-pro-max', title: 'Méthode UI/UX Pro Max', kind: 'skill', description: 'Choisir la direction avant de coder.', chars: 1000, maxChars: 200000, valid: true, error: '' },
          { id: 'command:design-plan', name: 'design-plan', title: '/design-plan', kind: 'command', description: 'Plan de design avant le markup.', chars: 900, maxChars: 100000, valid: true, error: '' },
        ],
        limits: { maxSkills: Number.MAX_SAFE_INTEGER, maxCommands: Number.MAX_SAFE_INTEGER, maxSkillChars: 200000, maxCommandChars: 100000, maxImportItems: 20 },
      },
    }));
    const uiuxImport = vi.fn(async (ids: string[]) => ({
      ok: true,
      data: { imported: ids.map((id) => ({ name: id.split(':')[1] })), skipped: [], errors: [], attribution: 'UI UX Pro Max' },
    }));
    const designImport = vi.fn(async () => ({ ok: true, data: { imported: [], skipped: [], errors: [], attribution: 'Design DNA' } }));
    const stickmanImport = vi.fn(async () => ({ ok: true, data: { imported: [], skipped: [], errors: [], attribution: 'Stickman' } }));
    bridge.handlers['uiux.importItems'] = uiuxImport;
    bridge.handlers['design.importItems'] = designImport;
    bridge.handlers['stickman.importItems'] = stickmanImport;

    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
    act(() => root?.render(createElement(ToastProvider, null, createElement(ReviewPanel))));
    await flush(15);

    expect(document.body.textContent).toContain('Pack UI UX Pro Max (2)');
    expect(document.body.textContent).toContain('Pack UI UX Pro Max adapté');
    expect(document.body.textContent).toContain('Pack UI UX Pro Max · compétence');
    expect(document.body.textContent).toContain('Pack UI UX Pro Max · commande');
    expect(document.body.textContent).toContain('/design-plan');

    const checkbox = Array.from(document.querySelectorAll('input[type="checkbox"]')).find((el) =>
      el.getAttribute('aria-label') === 'Sélectionner Méthode UI/UX Pro Max',
    ) as HTMLInputElement;
    expect(checkbox).toBeTruthy();
    await click(checkbox);
    const importButton = Array.from(document.querySelectorAll('button')).find((item) => (item.textContent || '').includes('Importer la sélection (1)'));
    expect(importButton).toBeTruthy();
    await click(importButton as HTMLButtonElement);
    await flush(10);

    expect(uiuxImport.mock.calls[0]?.[0]).toEqual(['skill:ui-ux-pro-max']);
    expect(designImport).not.toHaveBeenCalled();
    expect(stickmanImport).not.toHaveBeenCalled();
    expect(document.body.textContent).toContain('ui-ux-pro-max : importé');
    expect(document.body.textContent).toContain('1 importé(s), 0 ignoré(s), 0 erreur(s).');
  });
});
