/**
 * Types locaux du POC BlockSuite 0.22.4.
 * Le paquet npm expose ses sources TypeScript internes, incompatibles avec la
 * vérification stricte de NEXUS. Ce fichier est mappé par tsconfig.app.json ;
 * le build Vite résout les vrais modules JavaScript de BlockSuite.
 */
export class Text {
  constructor(text?: string);
}

export function nanoid(): string;

export interface PocModel {
  props?: Record<string, unknown>;
  addElement?(props: Record<string, unknown>): string;
}

export interface PocStore {
  addBlock(flavour: string, props: Record<string, unknown>, parent?: string): string;
  getModelById(id: string): PocModel | null;
  transact(callback: () => void): void;
}

export interface PocDoc {
  getStore(): PocStore;
  load(callback: () => void): void;
}

export class TestWorkspace {
  constructor(options: { id?: string; idGenerator?: () => string });
  storeExtensions: unknown[];
  meta: { initialize(): void };
  start(): void;
  createDoc(id?: string): PocDoc;
  dispose(): void;
}

export class BlockStdScope {
  constructor(options: { store: unknown; extensions: unknown[] });
  render(): HTMLElement;
  unmount(): void;
}

export class ViewExtensionManager {
  constructor(providers: unknown[]);
  get(scope: string): unknown[];
}

export class StoreExtensionManager {
  constructor(providers: unknown[]);
  get(scope: string): unknown[];
}

export const FoundationViewExtension: unknown;
export const PointerViewExtension: unknown;
export const GfxNoteViewExtension: unknown;
export const BrushViewExtension: unknown;
export const ShapeViewExtension: unknown;
export const ConnectorViewExtension: unknown;
export const GroupViewExtension: unknown;
export const TextViewExtension: unknown;
export const TemplateViewExtension: unknown;
export const CalloutViewExtension: unknown;
export const DataViewViewExtension: unknown;
export const DatabaseViewExtension: unknown;
export const DividerViewExtension: unknown;
export const EdgelessTextViewExtension: unknown;
export const FrameViewExtension: unknown;
export const ListViewExtension: unknown;
export const NoteViewExtension: unknown;
export const ParagraphViewExtension: unknown;
export const TableViewExtension: unknown;
export const SurfaceViewExtension: unknown;
export const RootViewExtension: unknown;
export const InlinePresetViewExtension: unknown;
export const LinkViewExtension: unknown;
export const InlineLatexViewExtension: unknown;
export const LatexViewExtension: unknown;
export const ReferenceViewExtension: unknown;
export const FootnoteViewExtension: unknown;
export const MentionViewExtension: unknown;
export const DragHandleViewExtension: unknown;
export const FrameTitleViewExtension: unknown;
export const KeyboardToolbarViewExtension: unknown;
export const ScrollAnchoringViewExtension: unknown;
export const SlashMenuViewExtension: unknown;
export const ToolbarViewExtension: unknown;
export const ViewportOverlayViewExtension: unknown;
export const EdgelessZoomToolbarViewExtension: unknown;
export const PageDraggingAreaViewExtension: unknown;
export const EdgelessSelectedRectViewExtension: unknown;
export const EdgelessDraggingAreaViewExtension: unknown;
export const NoteSlicerViewExtension: unknown;
export const EdgelessToolbarViewExtension: unknown;
export const FoundationStoreExtension: unknown;
export const CalloutStoreExtension: unknown;
export const DataViewStoreExtension: unknown;
export const DatabaseStoreExtension: unknown;
export const DividerStoreExtension: unknown;
export const EdgelessTextStoreExtension: unknown;
export const FrameStoreExtension: unknown;
export const ListStoreExtension: unknown;
export const NoteStoreExtension: unknown;
export const ParagraphStoreExtension: unknown;
export const TableStoreExtension: unknown;
export const SurfaceStoreExtension: unknown;
export const RootStoreExtension: unknown;
export const InlinePresetStoreExtension: unknown;
export const LinkStoreExtension: unknown;
export const InlineLatexStoreExtension: unknown;
export const LatexStoreExtension: unknown;
export const ReferenceStoreExtension: unknown;
export const FootnoteStoreExtension: unknown;
export const BrushStoreExtension: unknown;
export const ShapeStoreExtension: unknown;
export const ConnectorStoreExtension: unknown;
export const GroupStoreExtension: unknown;
export const TextStoreExtension: unknown;
