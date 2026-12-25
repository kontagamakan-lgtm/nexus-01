// @vitest-environment jsdom
/* eslint-disable @typescript-eslint/no-explicit-any */
import { act, createElement, type ReactElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import ToastProvider from '../src/components/Toast';
import Layout from '../src/components/Layout';
import ReviewPanel from '../src/components/agent/ReviewPanel';
import AffineBlockEditorPoc from '../src/components/agent/AffineBlockEditorPoc';
import Agent from '../src/pages/Agent';
import { blocksToHtml, blocksToMarkdown, markdownToBlocks } from '../src/lib/affine-markdown';
import { installUiBridge, sampleAffinePack, sampleModels, type UiBridge } from './helpers/ui-bridge';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let bridge: UiBridge;
let root: Root | null = null;
let container: HTMLDivElement | null = null;

beforeEach(() => {
  bridge = installUiBridge();
  bridge.install();
  Element.prototype.scrollIntoView = vi.fn();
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
  vi.unstubAllGlobals();
});

function mount(element: ReactElement) {
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
  act(() => {
    root?.render(createElement(ToastProvider, null, element));
  });
  return container;
}

async function flush(ms = 15) {
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, ms));
  });
}

async function click(el: Element) {
  await act(async () => {
    (el as HTMLElement).click();
  });
  await flush(8);
}

async function setField(el: HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement, value: string) {
  const proto = el instanceof HTMLTextAreaElement
    ? HTMLTextAreaElement.prototype
    : el instanceof HTMLSelectElement
      ? HTMLSelectElement.prototype
      : HTMLInputElement.prototype;
  const setter = Object.getOwnPropertyDescriptor(proto, 'value')?.set;
  await act(async () => {
    if (setter) setter.call(el, value);
    else el.value = value;
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
  });
}

function buttonByText(label: string | RegExp): HTMLButtonElement {
  const found = Array.from(document.querySelectorAll('button')).find((item) => {
    const text = (item.textContent || '').replace(/\s+/g, ' ').trim();
    return typeof label === 'string' ? text === label : label.test(text);
  });
  if (!found) throw new Error(`Bouton introuvable : ${String(label)}`);
  return found as HTMLButtonElement;
}

const emptyCatalog = (attribution: string) => ({
  license: 'MIT',
  attribution,
  manifestStatus: { ok: true, problems: [], checked: 0, total: 0 },
  items: [],
  limits: { maxSkills: 80, maxCommands: 80, maxSkillChars: 120000, maxCommandChars: 100000, maxImportItems: 20 },
});

function LocationProbe() {
  const location = useLocation();
  return createElement('p', { id: 'location-probe' }, `${location.pathname}${location.search}`);
}

describe('Pack AFFiNE dans la Revue', () => {
  it('affiche les éléments et importe la sélection avec les bons identifiants', async () => {
    bridge.handlers['skillReview.analyze'] = vi.fn(async () => ({
      ok: true,
      data: { generatedAt: '', items: [], counts: { keep: 0, improve: 0, merge: 0, archive: 0 }, summary: 'Aucune compétence ou commande active.' },
    }));
    for (const key of ['ecc.list', 'enquete.list', 'aas.list', 'design.list', 'stickman.list', 'uiux.list', 'playwrightPack.list', 'publicApis.list', 'infisicalPack.list']) {
      bridge.handlers[key] = vi.fn(async () => ({ ok: true, data: emptyCatalog('Autre pack') }));
    }
    const catalog = sampleAffinePack();
    bridge.handlers['affinePack.list'] = vi.fn(async () => ({ ok: true, data: catalog }));
    const importMock = vi.fn(async (ids: string[]) => ({
      ok: true,
      data: {
        imported: ids.map((id) => ({ kind: id.split(':')[0], id, name: id.split(':')[1] })),
        skipped: [],
        errors: [],
        attribution: 'Pack AFFiNE',
      },
    }));
    bridge.handlers['affinePack.importItems'] = importMock;
    mount(createElement(MemoryRouter, null, createElement(ReviewPanel)));
    await flush(20);

    const text = document.body.textContent || '';
    expect(text).toContain('Pack AFFiNE (2)');
    expect(text).toContain('Pack AFFiNE : Adapté en français des concepts publics d’AFFiNE');
    expect(text).toContain('Pack AFFiNE · compétence');
    expect(text).toContain('Pack AFFiNE · commande');
    expect(text).toContain('/affine-plan');
    const rows = Array.from(document.querySelectorAll('li')).filter((row) => (row.textContent || '').includes('Pack AFFiNE · '));
    expect(rows).toHaveLength(2);
    const box = Array.from(document.querySelectorAll('input[type="checkbox"]')).find((el) =>
      el.getAttribute('aria-label') === 'Sélectionner /affine-plan',
    ) as HTMLInputElement;
    expect(box).toBeTruthy();
    await click(box);
    await click(buttonByText(/Importer la sélection \(1\)/));
    expect(importMock).toHaveBeenCalledTimes(1);
    expect(importMock.mock.calls[0]?.[0]).toEqual(['command:affine-plan']);
    expect(document.body.textContent).toContain('affine-plan : importé');
  });
});

describe('Palette Ctrl+K', () => {
  it('s’ouvre avec Ctrl+K, cherche commandes, compétences et documents, navigue puis se ferme', async () => {
    bridge.handlers['commands.list'] = vi.fn(async () => ({
      ok: true,
      data: [{
        id: 'c1', name: 'affine-plan', description: 'Plan AFFiNE', status: 'active', version: 1, source: 'affine',
        usage: { runs: 0, lastRunAt: '' }, createdAt: '', updatedAt: '',
      }],
    }));
    bridge.handlers['skills.list'] = vi.fn(async () => ({
      ok: true,
      data: [{
        id: 's1', name: 'affine-structuration-wiki', title: 'Structurer un wiki', description: 'Wiki et base documentaire',
        status: 'active', version: 1, source: 'affine', usage: { reads: 0, lastReadAt: '' }, createdAt: '', updatedAt: '',
      }],
    }));
    bridge.handlers['models.list'] = vi.fn(async () => ({ ok: true, data: sampleModels() }));
    bridge.handlers['documents.search'] = vi.fn(async () => ({
      ok: true,
      data: [{
        path: 'C:/travail/rapport.md', title: 'Rapport lunaire', chunk: 0, score: 0.9,
        snippet: 'Extrait du rapport', links: [], backlinks: [], related: [],
      }],
    }));
    mount(createElement(MemoryRouter, { initialEntries: ['/console'] }, createElement(Layout, null, createElement(LocationProbe))));
    await flush(15);

    await act(async () => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'k', ctrlKey: true, bubbles: true }));
    });
    await flush(25);
    expect(document.querySelector('[role="dialog"][aria-label="Palette de commandes"]')).toBeTruthy();
    const text = document.querySelector('[role="dialog"]')?.textContent || '';
    expect(text).toContain('/affine-plan');
    expect(text).toContain('Structurer un wiki');
    const input = document.querySelector('input[aria-label="Rechercher dans la palette"]') as HTMLInputElement;
    expect(input).toBeTruthy();
    await setField(input, 'affine');
    await flush(10);
    const dialog = document.querySelector('[role="dialog"]') as HTMLElement;
    await act(async () => {
      input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    });
    await flush(25);
    expect(document.querySelector('[role="dialog"]')).toBeNull();
    expect(dialog).toBeTruthy();
    expect(document.getElementById('location-probe')?.textContent).toBe('/agent?tab=capabilities');

    await act(async () => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'k', ctrlKey: true, bubbles: true }));
    });
    await flush(25);
    const input2 = document.querySelector('input[aria-label="Rechercher dans la palette"]') as HTMLInputElement;
    await setField(input2, 'rapport');
    await flush(260);
    expect(document.body.textContent).toContain('Rapport lunaire');
    expect(document.body.textContent).toContain('Document · C:/travail/rapport.md');
    await act(async () => {
      input2.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    });
    await flush(10);
    expect(document.querySelector('[role="dialog"]')).toBeNull();
  });
});

describe('Éditeur de blocs local et adaptateurs', () => {
  it('convertit les blocs en Markdown et HTML échappé', () => {
    const blocks = markdownToBlocks([
      '# Titre',
      '',
      'Texte avec <balise>',
      '',
      '- un',
      '- deux',
      '',
      '```js',
      'const x = 1;',
      '```',
      '',
      '| A | B |',
      '| --- | --- |',
      '| 1 | 2 |',
      '',
      '> [!NOTE]',
      '> Point clé',
      '',
      '![Image](data:image/png;base64,AAAA)',
    ].join('\n'));
    expect(blocks.map((block) => block.type)).toEqual(['heading', 'paragraph', 'list', 'code', 'table', 'callout', 'image']);
    expect(blocks[3].language).toBe('js');
    const markdown = blocksToMarkdown(blocks);
    expect(markdown).toContain('## Titre');
    expect(markdown).toContain('- un\n- deux');
    expect(markdown).toContain('```js\nconst x = 1;\n```');
    expect(markdown).toContain('> [!NOTE]');
    const html = blocksToHtml(blocks, 'Titre <test>');
    expect(html).toContain('<h2>Titre</h2>');
    expect(html).toContain('&lt;balise&gt;');
    expect(html).toContain('<table>');
    expect(html).toContain('&lt;test&gt;');
    expect(html).not.toContain('<balise>');
  });

  it('charge un document, l’enregistre, imprime et affiche les erreurs', async () => {
    bridge.handlers['affineDocs.list'] = vi.fn(async () => ({
      ok: true,
      data: { documents: [], limits: { maxDocs: 50, maxBlocks: 500, maxTitle: 200, maxBlockText: 60000, maxTotalText: 320000 } },
    }));
    const saveMock = vi.fn(async (input: any) => ({
      ok: true,
      data: {
        id: input.id || 'doc-test', title: input.title, blocks: input.blocks.map((block: any, index: number) => ({ ...block, id: `b-${index + 1}` })),
        createdAt: '2026-12-21T10:00:00.000Z', updatedAt: '2026-12-21T10:00:00.000Z',
      },
    }));
    bridge.handlers['affineDocs.save'] = saveMock;
    const printSpy = vi.fn();
    vi.stubGlobal('print', printSpy);
    mount(createElement(AffineBlockEditorPoc));
    await flush(15);
    expect((document.getElementById('affine-doc-title') as HTMLInputElement).value).toBe('Nouveau document');
    await setField(document.getElementById('affine-doc-title') as HTMLInputElement, 'Carnet AFFiNE');
    await setField(document.querySelector('textarea[aria-label="Texte du bloc 1"]') as HTMLTextAreaElement, 'Bonjour le monde');
    await click(buttonByText(/Enregistrer/));
    expect(saveMock).toHaveBeenCalledWith(expect.objectContaining({
      title: 'Carnet AFFiNE',
      blocks: [expect.objectContaining({ type: 'paragraph', text: 'Bonjour le monde' })],
    }));
    expect(document.body.textContent).toContain('enregistré dans l’artefact scellé');

    await setField(document.getElementById('affine-add-block') as HTMLSelectElement, 'callout');
    await flush(10);
    expect(document.querySelectorAll('textarea[aria-label^="Texte du bloc"]')).toHaveLength(2);
    await click(buttonByText(/Imprimer \/ PDF/));
    expect(printSpy).toHaveBeenCalled();

    bridge.handlers['affineDocs.list'] = vi.fn(async () => ({ ok: false, error: { code: 'TEST', message: 'Stockage indisponible' } }));
    if (root) act(() => root?.unmount());
    if (container) container.remove();
    root = null;
    container = null;
    mount(createElement(AffineBlockEditorPoc));
    await flush(15);
    expect(document.body.textContent).toContain('Stockage indisponible');
  });

  it('ouvre l’onglet Documents de l’Agent par lien ?tab=docs sans nouvel onglet', async () => {
    mount(
      createElement(
        MemoryRouter,
        { initialEntries: ['/agent?tab=docs'] },
        createElement(ToastProvider, null, createElement(Agent)),
      ),
    );
    await flush(25);
    const selected = document.querySelector('[role="tab"][aria-selected="true"]');
    expect(selected?.textContent).toContain('Documents et OCR');
    expect(document.body.textContent).toContain('Éditeur de blocs local');
  });
});
