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

describe('Pack API publiques dans l’onglet Revue', () => {
  it('affiche les 7 éléments et importe la sélection par le même chemin que les autres packs', async () => {
    bridge.handlers['skillReview.analyze'] = vi.fn(async () => ({
      ok: true,
      data: { generatedAt: '', items: [], counts: { keep: 0, improve: 0, merge: 0, archive: 0 }, summary: 'Aucune compétence ou commande active.' },
    }));
    bridge.handlers['ecc.list'] = vi.fn(async () => ({ ok: true, data: emptyCatalog('ECC') }));
    bridge.handlers['enquete.list'] = vi.fn(async () => ({ ok: true, data: emptyCatalog('Decepticon', 'Apache-2.0') }));
    bridge.handlers['aas.list'] = vi.fn(async () => ({ ok: true, data: emptyCatalog('AAS', 'Licences mixtes (voir NOTICE)') }));
    bridge.handlers['design.list'] = vi.fn(async () => ({ ok: true, data: emptyCatalog('Adapté de Design DNA (OzyAcc)') }));
    bridge.handlers['stickman.list'] = vi.fn(async () => ({ ok: true, data: emptyCatalog('Adapté de Stickman Video Director') }));
    bridge.handlers['uiux.list'] = vi.fn(async () => ({ ok: true, data: emptyCatalog('Adapté de UI UX Pro Max') }));
    bridge.handlers['playwrightPack.list'] = vi.fn(async () => ({ ok: true, data: emptyCatalog('Textes originaux écrits pour NEXUS-01.', 'Interne NEXUS-01') }));
    bridge.handlers['publicApis.list'] = vi.fn(async () => ({
      ok: true,
      data: {
        license: 'MIT',
        attribution: 'Adapté du catalogue public-apis (github.com/public-apis/public-apis), Copyright (c) 2022 public-apis, licence MIT.',
        manifestStatus: { ok: true, problems: [], checked: 7, total: 7 },
        items: [
          { id: 'skill:api-publiques-dev-data', name: 'api-publiques-dev-data', title: 'API publiques : développement et données', kind: 'skill', description: 'Annuaire développement et données.', chars: 1200, maxChars: 200000, valid: true, error: '' },
          { id: 'skill:api-publiques-science-societe', name: 'api-publiques-science-societe', title: 'API publiques : science et société', kind: 'skill', description: 'Annuaire science et société.', chars: 1200, maxChars: 200000, valid: true, error: '' },
          { id: 'skill:api-publiques-quotidien', name: 'api-publiques-quotidien', title: 'API publiques : vie quotidienne', kind: 'skill', description: 'Annuaire vie quotidienne.', chars: 1200, maxChars: 200000, valid: true, error: '' },
          { id: 'skill:methode-api-publique', name: 'methode-api-publique', title: 'Méthode API publique', kind: 'skill', description: 'Vérifier avant d’utiliser une API.', chars: 800, maxChars: 200000, valid: true, error: '' },
          { id: 'skill:consommer-api-publique', name: 'consommer-api-publique', title: 'Consommer une API publique', kind: 'skill', description: 'Limites de web_fetch et extraction.', chars: 900, maxChars: 200000, valid: true, error: '' },
          { id: 'command:api-publique', name: 'api-publique', title: '/api-publique', kind: 'command', description: 'Chercher deux ou trois API.', chars: 700, maxChars: 100000, valid: true, error: '' },
          { id: 'command:verifier-api', name: 'verifier-api', title: '/verifier-api', kind: 'command', description: 'Contrôler une API avant intégration.', chars: 700, maxChars: 100000, valid: true, error: '' },
        ],
        limits: { maxSkills: Number.MAX_SAFE_INTEGER, maxCommands: Number.MAX_SAFE_INTEGER, maxSkillChars: 200000, maxCommandChars: 100000, maxImportItems: 20 },
      },
    }));
    const publicApisImport = vi.fn(async (ids: string[]) => ({
      ok: true,
      data: { imported: ids.map((id) => ({ name: id.split(':')[1] })), skipped: [], errors: [], attribution: 'public-apis' },
    }));
    const otherImport = vi.fn(async () => ({ ok: true, data: { imported: [], skipped: [], errors: [], attribution: '' } }));
    bridge.handlers['publicApis.importItems'] = publicApisImport;
    for (const key of ['ecc.importItems', 'enquete.importItems', 'aas.importItems', 'design.importItems', 'stickman.importItems', 'uiux.importItems', 'playwrightPack.importItems']) {
      bridge.handlers[key] = otherImport;
    }

    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
    act(() => root?.render(createElement(ToastProvider, null, createElement(ReviewPanel))));
    await flush(15);

    const text = document.body.textContent || '';
    expect(text).toContain('Pack API publiques (7)');
    expect(text).toContain('Pack API publiques : Adapté du catalogue public-apis');
    expect(text).toContain('Pack API publiques · compétence');
    expect(text).toContain('Pack API publiques · commande');
    expect(text).toContain('Méthode API publique');
    expect(text).toContain('Consommer une API publique');
    expect(text).toContain('API publiques : vie quotidienne');
    expect(text).toContain('/api-publique');
    expect(text).toContain('/verifier-api');
    expect(text).toContain('Markdown seul, sans script ni asset, source distincte de l’auto-évolution.');

    const rows = Array.from(document.querySelectorAll('li')).filter((row) => (row.textContent || '').includes('Pack API publiques · '));
    expect(rows).toHaveLength(7);
    expect(rows.filter((row) => (row.textContent || '').includes('Pack API publiques · compétence'))).toHaveLength(5);
    expect(rows.filter((row) => (row.textContent || '').includes('Pack API publiques · commande'))).toHaveLength(2);

    const skillBox = Array.from(document.querySelectorAll('input[type="checkbox"]')).find((el) =>
      el.getAttribute('aria-label') === 'Sélectionner Méthode API publique',
    ) as HTMLInputElement;
    const commandBox = Array.from(document.querySelectorAll('input[type="checkbox"]')).find((el) =>
      el.getAttribute('aria-label') === 'Sélectionner /verifier-api',
    ) as HTMLInputElement;
    expect(skillBox).toBeTruthy();
    expect(commandBox).toBeTruthy();
    await click(skillBox);
    await click(commandBox);
    const importButton = Array.from(document.querySelectorAll('button')).find((item) => (item.textContent || '').includes('Importer la sélection (2)'));
    expect(importButton).toBeTruthy();
    await click(importButton as HTMLButtonElement);
    await flush(10);

    expect(publicApisImport).toHaveBeenCalledTimes(1);
    expect(publicApisImport.mock.calls[0]?.[0]).toEqual(['skill:methode-api-publique', 'command:verifier-api']);
    expect(otherImport).not.toHaveBeenCalled();
    expect(document.body.textContent).toContain('methode-api-publique : importé');
    expect(document.body.textContent).toContain('verifier-api : importé');
    expect(document.body.textContent).toContain('2 importé(s), 0 ignoré(s), 0 erreur(s).');
  });
});
