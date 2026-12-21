import type { ModelFormat, ViewerPartDisplay, ViewerSourceInput } from '../../lib/model-viewer';

export type ViewerEngineChoice = 'webgl' | 'webgpu';
export type ViewerActualEngine = 'webgl' | 'webgpu' | '';
export type ViewerStatus = 'idle' | 'loading' | 'ready' | 'error' | 'fallback';
export type ViewerView = 'front' | 'back' | 'left' | 'right' | 'top' | 'iso';
export type ClipAxis = 'x' | 'y' | 'z';

export interface ViewerState {
  status: ViewerStatus;
  engineChoice: ViewerEngineChoice;
  actualEngine: ViewerActualEngine;
  engineLabel: string;
  parts: ViewerPartDisplay[];
  selectedPart: string;
  warnings: string[];
  animationCount: number;
  animationPlaying: boolean;
  edgesVisible: boolean;
  clippingEnabled: boolean;
  clippingAxis: ClipAxis;
  clippingOffset: number;
  error: string;
  format: ModelFormat | null;
}

export interface ViewerController {
  setView(view: ViewerView): void;
  rotate(deltaAzimuth: number, deltaPolar: number): void;
  zoom(factor: number): void;
  resetView(): void;
  selectPart(name: string | null, frame?: boolean): void;
  setEdges(visible: boolean): void;
  setClipping(enabled: boolean, axis: ClipAxis, offset: number): void;
  setAnimationPlaying(playing: boolean): void;
  dispose(): void;
}

export interface CreateViewerOptions {
  container: HTMLElement;
  source: ViewerSourceInput;
  parts?: Record<string, Record<string, unknown>>;
  unit?: string;
  engine: ViewerEngineChoice;
  onState: (patch: Partial<ViewerState>) => void;
}

export type { ViewerPartDisplay, ViewerSourceInput };
