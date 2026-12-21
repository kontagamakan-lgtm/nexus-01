import { useEffect, useRef, useState } from 'react';
import '@toeverything/theme/style.css';
import './blocksuite-poc.css';
import { nanoid, Text } from '@blocksuite/affine/store';
import { TestWorkspace } from '@blocksuite/affine/store/test';
import { BlockStdScope } from '@blocksuite/affine/std';
import { StoreExtensionManager, ViewExtensionManager } from '@blocksuite/affine/ext-loader';

import { FoundationViewExtension } from '@blocksuite/affine-foundation/view';
import { PointerViewExtension } from '@blocksuite/affine-gfx-pointer/view';
import { NoteViewExtension as GfxNoteViewExtension } from '@blocksuite/affine-gfx-note/view';
import { BrushViewExtension } from '@blocksuite/affine-gfx-brush/view';
import { ShapeViewExtension } from '@blocksuite/affine-gfx-shape/view';
import { ConnectorViewExtension } from '@blocksuite/affine-gfx-connector/view';
import { GroupViewExtension } from '@blocksuite/affine-gfx-group/view';
import { TextViewExtension } from '@blocksuite/affine-gfx-text/view';
import { TemplateViewExtension } from '@blocksuite/affine-gfx-template/view';
import { CalloutViewExtension } from '@blocksuite/affine-block-callout/view';
import { DataViewViewExtension } from '@blocksuite/affine-block-data-view/view';
import { DatabaseViewExtension } from '@blocksuite/affine-block-database/view';
import { DividerViewExtension } from '@blocksuite/affine-block-divider/view';
import { EdgelessTextViewExtension } from '@blocksuite/affine-block-edgeless-text/view';
import { FrameViewExtension } from '@blocksuite/affine-block-frame/view';
import { ListViewExtension } from '@blocksuite/affine-block-list/view';
import { NoteViewExtension } from '@blocksuite/affine-block-note/view';
import { ParagraphViewExtension } from '@blocksuite/affine-block-paragraph/view';
import { TableViewExtension } from '@blocksuite/affine-block-table/view';
import { SurfaceViewExtension } from '@blocksuite/affine-block-surface/view';
import { RootViewExtension } from '@blocksuite/affine-block-root/view';
import { InlinePresetViewExtension } from '@blocksuite/affine-inline-preset/view';
import { LinkViewExtension } from '@blocksuite/affine-inline-link/view';
import { LatexViewExtension as InlineLatexViewExtension } from '@blocksuite/affine-inline-latex/view';
import { ReferenceViewExtension } from '@blocksuite/affine-inline-reference/view';
import { FootnoteViewExtension } from '@blocksuite/affine-inline-footnote/view';
import { MentionViewExtension } from '@blocksuite/affine-inline-mention/view';
import { DragHandleViewExtension } from '@blocksuite/affine-widget-drag-handle/view';
import { FrameTitleViewExtension } from '@blocksuite/affine-widget-frame-title/view';
import { KeyboardToolbarViewExtension } from '@blocksuite/affine-widget-keyboard-toolbar/view';
import { ScrollAnchoringViewExtension } from '@blocksuite/affine-widget-scroll-anchoring/view';
import { SlashMenuViewExtension } from '@blocksuite/affine-widget-slash-menu/view';
import { ToolbarViewExtension } from '@blocksuite/affine-widget-toolbar/view';
import { ViewportOverlayViewExtension } from '@blocksuite/affine-widget-viewport-overlay/view';
import { EdgelessZoomToolbarViewExtension } from '@blocksuite/affine-widget-edgeless-zoom-toolbar/view';
import { PageDraggingAreaViewExtension } from '@blocksuite/affine-widget-page-dragging-area/view';
import { EdgelessSelectedRectViewExtension } from '@blocksuite/affine-widget-edgeless-selected-rect/view';
import { EdgelessDraggingAreaViewExtension } from '@blocksuite/affine-widget-edgeless-dragging-area/view';
import { NoteSlicerViewExtension } from '@blocksuite/affine-widget-note-slicer/view';
import { EdgelessToolbarViewExtension } from '@blocksuite/affine-widget-edgeless-toolbar/view';

import { FoundationStoreExtension } from '@blocksuite/affine-foundation/store';
import { CalloutStoreExtension } from '@blocksuite/affine-block-callout/store';
import { DataViewStoreExtension } from '@blocksuite/affine-block-data-view/store';
import { DatabaseStoreExtension } from '@blocksuite/affine-block-database/store';
import { DividerStoreExtension } from '@blocksuite/affine-block-divider/store';
import { EdgelessTextStoreExtension } from '@blocksuite/affine-block-edgeless-text/store';
import { FrameStoreExtension } from '@blocksuite/affine-block-frame/store';
import { ListStoreExtension } from '@blocksuite/affine-block-list/store';
import { NoteStoreExtension } from '@blocksuite/affine-block-note/store';
import { ParagraphStoreExtension } from '@blocksuite/affine-block-paragraph/store';
import { TableStoreExtension } from '@blocksuite/affine-block-table/store';
import { SurfaceStoreExtension } from '@blocksuite/affine-block-surface/store';
import { RootStoreExtension } from '@blocksuite/affine-block-root/store';
import { InlinePresetStoreExtension } from '@blocksuite/affine-inline-preset/store';
import { LinkStoreExtension } from '@blocksuite/affine-inline-link/store';
import { LatexStoreExtension as InlineLatexStoreExtension } from '@blocksuite/affine-inline-latex/store';
import { ReferenceStoreExtension } from '@blocksuite/affine-inline-reference/store';
import { FootnoteStoreExtension } from '@blocksuite/affine-inline-footnote/store';
import { BrushStoreExtension } from '@blocksuite/affine-gfx-brush/store';
import { ShapeStoreExtension } from '@blocksuite/affine-gfx-shape/store';
import { ConnectorStoreExtension } from '@blocksuite/affine-gfx-connector/store';
import { GroupStoreExtension } from '@blocksuite/affine-gfx-group/store';
import { TextStoreExtension } from '@blocksuite/affine-gfx-text/store';

type PocMode = 'page' | 'edgeless' | 'data';

const VIEW_EXTENSIONS = [
  FoundationViewExtension,
  PointerViewExtension,
  GfxNoteViewExtension,
  BrushViewExtension,
  ShapeViewExtension,
  ConnectorViewExtension,
  GroupViewExtension,
  TextViewExtension,
  TemplateViewExtension,
  CalloutViewExtension,
  DataViewViewExtension,
  DatabaseViewExtension,
  DividerViewExtension,
  EdgelessTextViewExtension,
  FrameViewExtension,
  ListViewExtension,
  NoteViewExtension,
  ParagraphViewExtension,
  TableViewExtension,
  SurfaceViewExtension,
  RootViewExtension,
  InlinePresetViewExtension,
  LinkViewExtension,
  InlineLatexViewExtension,
  ReferenceViewExtension,
  FootnoteViewExtension,
  MentionViewExtension,
  DragHandleViewExtension,
  FrameTitleViewExtension,
  KeyboardToolbarViewExtension,
  ScrollAnchoringViewExtension,
  SlashMenuViewExtension,
  ToolbarViewExtension,
  ViewportOverlayViewExtension,
  EdgelessZoomToolbarViewExtension,
  PageDraggingAreaViewExtension,
  EdgelessSelectedRectViewExtension,
  EdgelessDraggingAreaViewExtension,
  NoteSlicerViewExtension,
  EdgelessToolbarViewExtension,
];

const STORE_EXTENSIONS = [
  FoundationStoreExtension,
  CalloutStoreExtension,
  DataViewStoreExtension,
  DatabaseStoreExtension,
  DividerStoreExtension,
  EdgelessTextStoreExtension,
  FrameStoreExtension,
  ListStoreExtension,
  NoteStoreExtension,
  ParagraphStoreExtension,
  TableStoreExtension,
  SurfaceStoreExtension,
  RootStoreExtension,
  InlinePresetStoreExtension,
  LinkStoreExtension,
  InlineLatexStoreExtension,
  ReferenceStoreExtension,
  FootnoteStoreExtension,
  BrushStoreExtension,
  ShapeStoreExtension,
  ConnectorStoreExtension,
  GroupStoreExtension,
  TextStoreExtension,
];

const MODES: { id: PocMode; label: string; scope: 'page' | 'edgeless' }[] = [
  { id: 'page', label: 'Page', scope: 'page' },
  { id: 'edgeless', label: 'Edgeless', scope: 'edgeless' },
  { id: 'data', label: 'Data View', scope: 'page' },
];

const TOOL_LABELS: Record<string, string> = {
  'edgeless-default-button': 'Sélectionner',
  'edgeless-frame-button': 'Cadre',
  'edgeless-connector-button': 'Connecteur',
  'edgeless-brush-button': 'Pinceau',
  'edgeless-pen-button': 'Stylo',
  'edgeless-eraser-button': 'Gomme',
  'edgeless-shape-button': 'Formes',
  'edgeless-text-button': 'Texte',
  'edgeless-note-button': 'Note',
  'edgeless-mindmap-button': 'Carte mentale',
  'quick-tool-more-button': 'Plus d’outils',
  'senior-nav-button': 'Navigation des outils',
};

/** Complète les libellés accessibles manquants des widgets BlockSuite du POC. */
function labelBlockSuiteControls(root: HTMLElement) {
  const visit = (scope: ParentNode, zoomToolbar: boolean, zoomIndex: { value: number }) => {
    for (const element of Array.from(scope.querySelectorAll('*'))) {
      if (!(element instanceof HTMLElement)) continue;
      const inZoomToolbar = zoomToolbar || element.tagName === 'EDGELESS-ZOOM-TOOLBAR';
      if (
        element.getAttribute('role') === 'button' &&
        !element.getAttribute('aria-label') &&
        !element.getAttribute('title') &&
        !element.innerText?.trim()
      ) {
        let label = 'Outil Edgeless';
        if (inZoomToolbar) {
          label = ['Zoom arrière', 'Zoom avant', 'Ajuster au canevas'][zoomIndex.value] ?? 'Zoom du canevas';
          zoomIndex.value += 1;
        } else if (element.closest('zoom-bar-toggle-button')) {
          label = 'Afficher ou masquer le zoom';
        } else if (element.tagName === 'EDGELESS-TEMPLATE-BUTTON') {
          label = 'Modèles';
        } else {
          const className = typeof element.className === 'string' ? element.className : '';
          for (const [token, toolLabel] of Object.entries(TOOL_LABELS)) {
            if (className.includes(token)) {
              label = toolLabel;
              break;
            }
          }
        }
        element.setAttribute('aria-label', label);
      }
      if (
        element.tagName === 'DIV' &&
        element.classList.contains('handle') &&
        element.getAttribute('aria-label') &&
        !element.getAttribute('role')
      ) {
        element.setAttribute('role', 'button');
      }
      if (
        element.tagName === 'BUTTON' &&
        element.classList.contains('affine-database-column-move') &&
        !element.getAttribute('aria-label') &&
        !element.textContent?.trim()
      ) {
        element.setAttribute('aria-label', 'Déplacer la colonne');
      }
      if (element.shadowRoot) visit(element.shadowRoot, inZoomToolbar, zoomIndex);
    }
  };
  visit(root, false, { value: 0 });
}

let managers: { store: StoreExtensionManager; view: ViewExtensionManager } | null = null;

function getManagers() {
  if (!managers) {
    managers = {
      store: new StoreExtensionManager(STORE_EXTENSIONS),
      view: new ViewExtensionManager(VIEW_EXTENSIONS),
    };
  }
  return managers;
}

function seedDocument(mode: PocMode, createDoc: TestWorkspace['createDoc']) {
  const doc = createDoc(`poc-${mode}`);
  const store = doc.getStore();
  doc.load(() => {
    if (mode === 'edgeless') {
      const rootId = store.addBlock('affine:page', { title: new Text('POC Edgeless') });
      const surfaceId = store.addBlock('affine:surface', {}, rootId);
      const noteId = store.addBlock(
        'affine:note',
        { xywh: '[48,32,440,210]', background: '#1f2937' },
        rootId,
      );
      store.addBlock(
        'affine:paragraph',
        { text: new Text('Whiteboard Edgeless BlockSuite.') },
        noteId,
      );
      store.addBlock(
        'affine:paragraph',
        { text: new Text('Glissez cette note ou le bloc surface sur le canevas.') },
        noteId,
      );
      const surface = store.getModelById(surfaceId);
      surface?.addElement?.({
        type: 'shape',
        shapeType: 'rect',
        xywh: '[556,64,300,140]',
        radius: 14,
        filled: true,
        fillColor: '#1e96eb',
        strokeColor: '#7dd3fc',
        strokeWidth: 2,
        text: 'Bloc surface BlockSuite',
      });
      return;
    }

    if (mode === 'data') {
      const rootId = store.addBlock('affine:page', { title: new Text('POC Data View') });
      store.addBlock('affine:surface', {}, rootId);
      const noteId = store.addBlock('affine:note', { xywh: '[0,0,900,360]' }, rootId);
      store.addBlock(
        'affine:paragraph',
        {
          text: new Text(
            'Data View interactive : modifiez une cellule, ajoutez une ligne ou changez de vue.',
          ),
        },
        noteId,
      );
      const dbId = store.addBlock(
        'affine:database',
        {
          title: new Text('Tâches du POC'),
          views: [
            {
              id: 'poc-view-table',
              name: 'Tableau',
              mode: 'table',
              columns: [
                { id: 'col-status', width: 150 },
                { id: 'col-priority', width: 110 },
              ],
              filter: { type: 'group', op: 'and', conditions: [] },
              header: { titleColumn: 'title', iconColumn: 'type' },
            },
          ],
          columns: [
            {
              id: 'col-status',
              type: 'select',
              name: 'Statut',
              data: {
                options: [
                  { id: 'opt-todo', value: 'À faire', color: 'var(--affine-tag-orange)' },
                  { id: 'opt-progress', value: 'En cours', color: 'var(--affine-tag-blue)' },
                  { id: 'opt-done', value: 'Terminé', color: 'var(--affine-tag-green)' },
                ],
              },
            },
            {
              id: 'col-priority',
              type: 'number',
              name: 'Priorité',
              data: { decimal: 0, format: 'number' },
            },
          ],
          cells: {},
        },
        noteId,
      );
      const row1 = store.addBlock(
        'affine:paragraph',
        { text: new Text('Préparer le POC BlockSuite') },
        dbId,
      );
      const row2 = store.addBlock(
        'affine:paragraph',
        { text: new Text('Vérifier la CSP et l’accessibilité') },
        dbId,
      );
      const row3 = store.addBlock(
        'affine:paragraph',
        { text: new Text('Documenter les mesures du POC') },
        dbId,
      );
      const databaseProps = store.getModelById(dbId)?.props;
      if (databaseProps) {
        store.transact(() => {
          databaseProps.cells = {
            [row1]: {
              'col-status': { columnId: 'col-status', value: 'opt-done' },
              'col-priority': { columnId: 'col-priority', value: 1 },
            },
            [row2]: {
              'col-status': { columnId: 'col-status', value: 'opt-progress' },
              'col-priority': { columnId: 'col-priority', value: 2 },
            },
            [row3]: {
              'col-status': { columnId: 'col-status', value: 'opt-todo' },
              'col-priority': { columnId: 'col-priority', value: 3 },
            },
          };
        });
      }
      return;
    }

    const rootId = store.addBlock('affine:page', { title: new Text('POC BlockSuite') });
    store.addBlock('affine:surface', {}, rootId);
    const noteId = store.addBlock('affine:note', {}, rootId);
    store.addBlock(
      'affine:paragraph',
      { text: new Text('POC BlockSuite local. Cliquez dans ce paragraphe pour modifier le texte.') },
      noteId,
    );
    store.addBlock(
      'affine:paragraph',
      { text: new Text('Les blocs restent en mémoire et ne partent vers aucun service.') },
      noteId,
    );
  });
  return { doc, store };
}

export default function BlockSuiteEditorPoc() {
  const hostRef = useRef<HTMLDivElement>(null);
  const [mode, setMode] = useState<PocMode>('page');
  const [error, setError] = useState('');

  useEffect(() => {
    const mount = hostRef.current;
    if (!mount) return;
    let cancelled = false;
    let cleanup = () => {};
    setError('');
    try {
      const { store: storeManager, view: viewManager } = getManagers();
      const collection = new TestWorkspace({ id: 'nexus-blocksuite-poc', idGenerator: nanoid });
      collection.storeExtensions = storeManager.get('store');
      collection.start();
      collection.meta.initialize();
      const { store } = seedDocument(mode, (id) => collection.createDoc(id));
      const scope = MODES.find((item) => item.id === mode)?.scope ?? 'page';
      const std = new BlockStdScope({ store, extensions: viewManager.get(scope) });
      const host = std.render();
      host.style.height = '100%';
      host.style.display = 'block';
      host.setAttribute(
        'aria-label',
        mode === 'edgeless'
          ? 'Whiteboard Edgeless BlockSuite'
          : mode === 'data'
            ? 'Data View interactive BlockSuite'
            : 'Éditeur de document BlockSuite',
      );
      mount.replaceChildren(host);
      const observedShadows = new WeakSet<Node>();
      const observer = new MutationObserver(() => applyA11y());
      const observeDeep = (scope: ParentNode) => {
        for (const element of Array.from(scope.querySelectorAll('*'))) {
          if (element.shadowRoot) {
            if (!observedShadows.has(element.shadowRoot)) {
              observedShadows.add(element.shadowRoot);
              observer.observe(element.shadowRoot, { childList: true, subtree: true });
            }
            observeDeep(element.shadowRoot);
          }
        }
      };
      const applyA11y = () => {
        labelBlockSuiteControls(mount);
        observeDeep(mount);
      };
      observer.observe(mount, { childList: true, subtree: true });
      applyA11y();
      mount.addEventListener('pointerup', applyA11y);
      const timers = [0, 150, 500].map((delay) => window.setTimeout(applyA11y, delay));
      cleanup = () => {
        observer.disconnect();
        mount.removeEventListener('pointerup', applyA11y);
        timers.forEach((timer) => window.clearTimeout(timer));
        try {
          std.unmount();
        } catch {
          /* hôte déjà démonté */
        }
        host.remove();
        collection.dispose();
      };
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : String(cause);
      window.setTimeout(() => {
        if (!cancelled) setError(message);
      }, 0);
    }
    return () => {
      cancelled = true;
      cleanup();
      mount.replaceChildren();
    };
  }, [mode]);

  const isEdgeless = mode === 'edgeless';
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2 text-xs text-ink-dim">
        <span className="rounded border border-neon/40 bg-neon/10 px-2 py-0.5 font-mono text-[10px] text-neon">BlockSuite 0.22.4 · POC isolé</span>
        <span>Chargé uniquement à la demande. Données en mémoire, aucun accès réseau.</span>
      </div>
      <div role="group" aria-label="Mode du POC BlockSuite" className="flex flex-wrap gap-2">
        {MODES.map((item) => {
          const active = item.id === mode;
          return (
            <button
              key={item.id}
              type="button"
              data-testid={`blocksuite-mode-${item.id}`}
              aria-pressed={active}
              onClick={() => setMode(item.id)}
              className={`rounded-lg border px-3 py-1.5 text-xs transition ${
                active
                  ? 'border-neon bg-neon/15 text-neon'
                  : 'border-line text-ink-dim hover:border-neon/50 hover:text-ink'
              }`}
            >
              {item.label}
            </button>
          );
        })}
        <span className="self-center text-[11px] text-ink-dim">
          {isEdgeless
            ? 'Canevas whiteboard : note et bloc surface déplaçables, zoom et outils BlockSuite.'
            : mode === 'data'
              ? 'Tableau BlockSuite : cellules, lignes et vues interactives.'
              : 'Éditeur de texte BlockSuite.'}
        </span>
      </div>
      {error && (
        <p role="alert" className="rounded-lg border border-red-500/40 bg-red-500/10 px-3 py-2 text-xs text-red-200">
          Le POC BlockSuite n’a pas pu démarrer : {error}
        </p>
      )}
      <div
        data-theme="dark"
        className={
          isEdgeless
            ? 'affine-edgeless-viewport relative h-[420px] overflow-hidden rounded-xl border border-line bg-[#0b0f19] [container-type:inline-size]'
            : 'affine-page-viewport relative flex h-[420px] flex-col overflow-y-auto overflow-x-hidden rounded-xl border border-line bg-[#0b0f19] p-2 [container-type:inline-size]'
        }
      >
        <div ref={hostRef} data-testid="blocksuite-editor-host" className="h-full min-h-0 flex-1" />
      </div>
      <p className="text-xs text-ink-dim">
        Le contenu est temporaire et disparaît à la fermeture du POC. L’éditeur local scellé ci-dessus reste disponible pour enregistrer des documents.
      </p>
    </div>
  );
}
