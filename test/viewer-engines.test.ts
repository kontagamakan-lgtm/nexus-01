// @vitest-environment jsdom
/* eslint-disable @typescript-eslint/no-explicit-any */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('three', async () => (await import('./helpers/three-mock')).threeMock);
vi.mock('three/examples/jsm/controls/OrbitControls.js', async () => ({
  OrbitControls: (await import('./helpers/three-mock')).OrbitControlsMock,
}));
vi.mock('three/examples/jsm/helpers/ViewHelper.js', async () => ({
  ViewHelper: (await import('./helpers/three-mock')).ViewHelperMock,
}));
vi.mock('three/examples/jsm/renderers/CSS2DRenderer.js', async () => {
  const mock = await import('./helpers/three-mock');
  return { CSS2DRenderer: mock.CSS2DRendererMock, CSS2DObject: mock.CSS2DObjectMock };
});
vi.mock('three/examples/jsm/environments/RoomEnvironment.js', async () => ({
  RoomEnvironment: (await import('./helpers/three-mock')).RoomEnvironmentMock,
}));
vi.mock('three/examples/jsm/postprocessing/EffectComposer.js', async () => ({
  EffectComposer: (await import('./helpers/three-mock')).EffectComposerMock,
}));
vi.mock('three/examples/jsm/postprocessing/RenderPass.js', async () => ({
  RenderPass: (await import('./helpers/three-mock')).RenderPassMock,
}));
vi.mock('three/examples/jsm/postprocessing/OutlinePass.js', async () => ({
  OutlinePass: (await import('./helpers/three-mock')).OutlinePassMock,
}));
vi.mock('three/examples/jsm/postprocessing/OutputPass.js', async () => ({
  OutputPass: (await import('./helpers/three-mock')).OutputPassMock,
}));
vi.mock('three/webgpu', async () => (await import('./helpers/three-mock')).webgpuMock);
vi.mock('three/tsl', async () => (await import('./helpers/three-mock')).tslMock);
vi.mock('../src/components/model-viewer/loaders', async () => ({
  loadModelSource: (await import('./helpers/three-mock')).loadModelSourceMock,
}));

import { createViewerController } from '../src/components/model-viewer/engine';
import { createEvolutionMap } from '../src/components/evolution-map/engine';
import {
  makeViewerSource,
  Mesh,
  MeshStandardMaterial,
  BoxGeometry,
  threeState,
  resetThreeState,
} from './helpers/three-mock';

let rafQueue: FrameRequestCallback[] = [];
let container: HTMLDivElement;
let states: any[];

const defaultParts = {
  base: { watertight: true, size: [1, 2, 3], volume: 6, surface_area: 22 },
  top: { watertight: false, non_manifold_edges: 2 },
};

async function flush() {
  await new Promise((resolve) => setTimeout(resolve, 0));
  for (let i = 0; i < 8; i += 1) await Promise.resolve();
}

function runFrame() {
  const callback = rafQueue.pop();
  rafQueue = [];
  if (callback) callback(16);
}

async function createController(overrides: Record<string, any> = {}) {
  return createViewerController({
    container,
    source: { name: 'piece.glb', format: 'glb', buffer: new ArrayBuffer(1) },
    parts: defaultParts,
    unit: 'mm',
    engine: 'webgl',
    onState: (patch) => states.push(patch),
    ...overrides,
  });
}

function pointerEvent(type: string, x: number, y: number, extra: Record<string, any> = {}) {
  const event = new MouseEvent(type, { clientX: x, clientY: y, button: 0, bubbles: true });
  for (const [key, value] of Object.entries(extra)) Object.defineProperty(event, key, { value });
  return event;
}

beforeEach(() => {
  resetThreeState();
  rafQueue = [];
  states = [];
  vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => {
    rafQueue.push(cb);
    return rafQueue.length;
  });
  vi.stubGlobal('cancelAnimationFrame', () => {});
  class FakeResizeObserver {
    disconnected = false;
    constructor(public callback: any) {
      threeState.resizeObservers.push(this);
    }
    observe() {}
    disconnect() {
      this.disconnected = true;
    }
  }
  vi.stubGlobal('ResizeObserver', FakeResizeObserver);
  vi.stubGlobal('matchMedia', () => ({ matches: false }));
  container = document.createElement('div');
  Object.defineProperty(container, 'clientWidth', { value: 800, configurable: true });
  Object.defineProperty(container, 'clientHeight', { value: 600, configurable: true });
  document.body.appendChild(container);
});

afterEach(() => {
  container.remove();
  vi.unstubAllGlobals();
});

describe('moteur du visualiseur 3D local', () => {
  it('pilote WebGL 2, la caméra, les arêtes, la coupe, la sélection, l’animation et le nettoyage', async () => {
    const loaded = makeViewerSource({ animations: true });
    threeState.source = loaded;
    const controller = await createController();
    const ready = states.at(-1);
    expect(ready.status).toBe('ready');
    expect(ready.engineLabel).toBe('WebGLRenderer WebGL 2');
    expect(ready.animationCount).toBe(1);
    expect(ready.warnings).toContain('Avertissement de test.');
    expect(threeState.composers).toHaveLength(1);
    expect(threeState.pmrem).toHaveLength(1);
    expect(threeState.css2d[0].domElement.getAttribute('data-viewer-labels')).toBe('true');
    expect(threeState.resizeObservers).toHaveLength(1);

    runFrame();
    const renderer = threeState.renderers[0];
    expect(renderer.rendered).toBeGreaterThan(0);
    expect(renderer.size).toEqual([800, 600]);

    for (const view of ['front', 'back', 'left', 'right', 'top', 'iso', 'autre']) {
      controller.setView(view as any);
    }
    controller.rotate(0.3, 0.4);
    controller.rotate(0, 10);
    controller.rotate(0, -10);
    controller.zoom(2);
    controller.zoom(0);
    controller.zoom(10000);
    expect(threeState.controls[0].camera.zoom).toBeGreaterThanOrEqual(threeState.controls[0].minZoom);

    controller.setClipping(true, 'x', 0.5);
    controller.setClipping(true, 'y', -0.5);
    controller.setClipping(true, 'z', 4);
    controller.setClipping(true, 'q' as any, Number.NaN);
    expect(states.at(-1).clippingAxis).toBe('x');
    expect(states.at(-1).clippingOffset).toBe(0);
    controller.setClipping(false, 'x', 0);

    controller.setEdges(true);
    controller.setEdges(false);
    controller.setEdges(true);
    expect(loaded.base.children.some((child: any) => child.name === 'nexus-edges')).toBe(true);

    controller.selectPart('base');
    const outline = threeState.outlinePasses[0];
    expect(outline.selectedObjects).toHaveLength(1);
    expect(states.at(-1).selectedPart).toBe('base');
    const labelBase = loaded.base.children.find((child: any) => child.isCSS2DObject) as any;
    const labelTop = loaded.top.children.find((child: any) => child.isCSS2DObject) as any;
    expect(labelBase.element.dataset.selected).toBe('true');
    expect(labelTop.element.dataset.selected).toBe('false');
    runFrame();
    expect(threeState.composers[0].rendered).toBeGreaterThan(0);

    controller.selectPart('top', false);
    expect(states.at(-1).selectedPart).toBe('top');
    expect(loaded.top.material.color.value).toBe('#f59e0b');
    controller.selectPart('inconnue');
    expect(states.at(-1).selectedPart).toBe('');
    controller.selectPart(null);
    controller.resetView();
    expect(states.at(-1).selectedPart).toBe('');

    const canvas = container.querySelector('canvas') as HTMLCanvasElement;
    canvas.getBoundingClientRect = () => ({ left: 0, top: 0, width: 100, height: 100, right: 100, bottom: 100, x: 0, y: 0, toJSON() {} }) as DOMRect;
    threeState.viewHelperClick = true;
    canvas.dispatchEvent(pointerEvent('pointerdown', 10, 10));
    canvas.dispatchEvent(pointerEvent('pointerup', 10, 10));
    threeState.viewHelperClick = false;
    canvas.dispatchEvent(pointerEvent('pointerdown', 10, 10));
    canvas.dispatchEvent(pointerEvent('pointerup', 40, 10));
    canvas.dispatchEvent(pointerEvent('pointerdown', 10, 10, { pointerType: 'mouse', button: 2 }));
    canvas.dispatchEvent(pointerEvent('pointerup', 10, 10));
    canvas.dispatchEvent(pointerEvent('pointerdown', 10, 10));
    threeState.rayHits = [{ object: loaded.base }];
    canvas.dispatchEvent(pointerEvent('pointerup', 10, 10));
    expect(states.at(-1).selectedPart).toBe('base');
    canvas.dispatchEvent(pointerEvent('pointerdown', 10, 10));
    threeState.rayHits = [];
    canvas.dispatchEvent(pointerEvent('pointerup', 10, 10));
    expect(states.at(-1).selectedPart).toBe('');
    canvas.getBoundingClientRect = () => ({ left: 0, top: 0, width: 0, height: 0, right: 0, bottom: 0, x: 0, y: 0, toJSON() {} }) as DOMRect;
    canvas.dispatchEvent(pointerEvent('pointerdown', 10, 10));
    canvas.dispatchEvent(pointerEvent('pointerup', 10, 10));
    canvas.dispatchEvent(pointerEvent('pointerup', 10, 10));

    controller.setAnimationPlaying(true);
    expect(states.at(-1).animationPlaying).toBe(true);
    expect(threeState.mixers[0].actions[0].paused).toBe(false);
    runFrame();
    expect(threeState.mixers[0].updated).toBeGreaterThan(0);
    controller.setAnimationPlaying(false);
    expect(states.at(-1).animationPlaying).toBe(false);

    loaded.base.material.map = { isTexture: true, dispose() { throw new Error('texture déjà libérée'); } };
    loaded.base.geometry.dispose = () => { throw new Error('géométrie déjà libérée'); };
    controller.dispose();
    expect(threeState.mixers[0].stopped).toBe(true);
    expect(threeState.mixers[0].uncached).toBe(loaded.root);
    expect(threeState.controls[0].disposed).toBe(true);
    expect(threeState.viewHelpers[0].disposed).toBe(true);
    expect(outline.disposed).toBe(true);
    expect(threeState.composers[0].disposed).toBe(true);
    expect(threeState.pmrem[0].disposed).toBe(true);
    expect(threeState.rooms[0].disposed).toBe(true);
    expect(threeState.resizeObservers[0].disconnected).toBe(true);
    expect(renderer.disposed).toBe(true);
    expect(container.querySelector('canvas')).toBeNull();
    controller.setView('iso');
    controller.rotate(0, 0);
    controller.zoom(1);
    controller.resetView();
    controller.selectPart('base');
    controller.setEdges(true);
    controller.setClipping(true, 'x', 0);
    controller.setAnimationPlaying(true);
    controller.dispose();
  });

  it('gère WebGPU + TSL, les halos, le repli WebGL et les erreurs de halo', async () => {
    const loaded = makeViewerSource();
    threeState.source = loaded;
    const controller = await createController({ engine: 'webgpu' });
    const ready = states.at(-1);
    expect(ready.actualEngine).toBe('webgpu');
    expect(ready.engineLabel).toBe('WebGPU + TSL');
    expect(ready.animationCount).toBe(0);
    controller.setAnimationPlaying(true);
    expect(states.at(-1).animationPlaying).toBe(false);
    controller.selectPart('base');
    await flush();
    expect(loaded.base.children.some((child: any) => child.userData.nexusHalo === true)).toBe(true);
    runFrame();
    expect(threeState.webgpuRenderers[0].rendered).toBeGreaterThan(0);
    controller.resetView();
    threeState.haloError = true;
    controller.selectPart('base');
    await flush();
    controller.dispose();

    resetThreeState();
    threeState.gpuBackend = 'webgl';
    threeState.source = makeViewerSource();
    const fallback = await createController({ engine: 'webgpu' });
    expect(states.at(-1).actualEngine).toBe('webgl');
    expect(states.at(-1).engineLabel).toBe('WebGPU + TSL (repli WebGL 2)');
    expect(states.at(-1).warnings).toContain('WebGPU indisponible : repli sur le moteur WebGL 2 de three.js.');
    fallback.dispose();

    resetThreeState();
    threeState.webgpuInitError = true;
    threeState.source = makeViewerSource();
    const catchFallback = await createController({ engine: 'webgpu' });
    expect(states.at(-1).actualEngine).toBe('webgl');
    expect(states.at(-1).warnings).toContain('WebGPU indisponible : repli sur WebGLRenderer WebGL 2.');
    expect(container.querySelectorAll('canvas')).toHaveLength(1);
    catchFallback.dispose();
  });

  it('découvre les pièces sans mesures et tolère PMREM et contour indisponibles', async () => {
    threeState.postError = true;
    threeState.envError = true;
    const loaded = makeViewerSource();
    loaded.top.name = '';
    threeState.source = loaded;
    const controller = await createController({ parts: undefined });
    const ready = states.at(-1);
    expect(ready.warnings).toContain('Éclairage studio PMREM indisponible : éclairage direct utilisé.');
    expect(ready.warnings).toContain('Contour sélectionné indisponible : surbrillance de matériau utilisée.');
    expect(ready.parts).toHaveLength(2);
    expect(ready.parts[0].name).toBe('base');
    expect(ready.parts[1].name).toBe('Pièce 2');
    controller.selectPart('base');
    expect(states.at(-1).selectedPart).toBe('base');
    runFrame();
    expect(threeState.renderers[0].rendered).toBeGreaterThan(0);
    const canvas = container.querySelector('canvas') as HTMLCanvasElement;
    canvas.getBoundingClientRect = () => ({ left: 0, top: 0, width: 100, height: 100, right: 100, bottom: 100, x: 0, y: 0, toJSON() {} }) as DOMRect;
    threeState.rayHits = [{ object: loaded.top }];
    canvas.dispatchEvent(pointerEvent('pointerdown', 10, 10));
    canvas.dispatchEvent(pointerEvent('pointerup', 10, 10));
    expect(states.at(-1).selectedPart).toBe('Pièce 2');
    controller.dispose();

    resetThreeState();
    const rootMesh = new Mesh(new BoxGeometry(), new MeshStandardMaterial());
    rootMesh.userData.box = { min: [0, 0, 0], max: [1, 1, 1] };
    threeState.source = { root: rootMesh, animations: [], format: 'glb', warnings: [] };
    const meshController = await createController({ parts: undefined, source: { name: 'piece.glb', format: 'glb', buffer: new ArrayBuffer(1) } });
    expect(states.at(-1).parts[0].name).toBe('piece');
    meshController.dispose();
  });

  it('limite les arêtes sur une géométrie très dense', async () => {
    const loaded = makeViewerSource();
    loaded.base.geometry.index = { count: 1_200_000 };
    for (let i = 0; i < 6; i += 1) {
      const extra = new Mesh(new BoxGeometry(), new MeshStandardMaterial());
      extra.name = `extra-${i}`;
      loaded.root.add(extra);
    }
    threeState.source = loaded;
    const controller = await createController({ parts: undefined });
    controller.setEdges(true);
    const edgeCount = (loaded.root as any).children.reduce(
      (count: number, child: any) => count + child.children.filter((node: any) => node.name === 'nexus-edges').length,
      0,
    ) + loaded.base.children.filter((node: any) => node.name === 'nexus-edges').length;
    expect(edgeCount).toBeGreaterThan(0);
    controller.dispose();
  });

  it('refuse WebGL absent, un modèle vide ou une erreur de lecture', async () => {
    threeState.webglContext = null;
    await expect(createController()).rejects.toThrow(/WebGL 2 est indisponible/);
    expect(container.querySelector('canvas')).toBeNull();

    resetThreeState();
    threeState.source = makeViewerSource();
    threeState.source.root.userData.emptyBox = true;
    await expect(createController()).rejects.toThrow(/modèle 3D est vide/);

    resetThreeState();
    threeState.sourceError = 'panne de lecture';
    await expect(createController()).rejects.toThrow(/Lecture du modèle 3D impossible/);
    expect(container.querySelector('canvas')).toBeNull();
  });

  it('respecte le mouvement réduit et le redimensionnement sans ResizeObserver', async () => {
    vi.stubGlobal('matchMedia', () => ({ matches: true }));
    vi.stubGlobal('ResizeObserver', undefined);
    const loaded = makeViewerSource();
    threeState.source = loaded;
    const controller = await createController();
    expect(threeState.controls[0].enableDamping).toBe(false);
    threeState.viewHelperClick = true;
    const canvas = container.querySelector('canvas') as HTMLCanvasElement;
    canvas.dispatchEvent(pointerEvent('pointerdown', 10, 10));
    expect(threeState.viewHelpers[0].animating).toBe(true);
    controller.dispose();
    expect(threeState.renderers[0].disposed).toBe(true);
  });
});

describe('moteur de la carte 3D de l’évolution', () => {
  it('construit la scène, anime le rendu et libère les ressources', () => {
    const dispose = createEvolutionMap(container, {
      generations: [
        { generation: 1, label: 'G1', fitness: 20, mutations: 2 },
        { generation: 2, label: 'G2', fitness: 80, mutations: 0 },
      ],
      models: [
        { name: 'alpha', score: 0.4, color: '#22d3ee', status: 'ok' },
        { name: 'beta', score: 1, color: '#f59e0b', status: '' },
      ],
      current: { generation: 2, fitness: 80 },
    });
    runFrame();
    const renderer = threeState.renderers[0];
    expect(renderer.rendered).toBe(1);
    const names = renderer.lastScene.children.map((child: any) => child.name).filter(Boolean);
    expect(names).toEqual(['generations', 'mutations', 'models']);
    const instanced = renderer.lastScene.children.filter((child: any) => child.isInstancedMesh);
    expect(instanced.every((mesh: any) => mesh.matrices.length === mesh.count || mesh.matrices.length > 0)).toBe(true);
    dispose();
    expect(renderer.disposed).toBe(true);
    expect(threeState.controls[0].disposed).toBe(true);
    expect(threeState.resizeObservers[0].disconnected).toBe(true);
    expect(instanced.every((mesh: any) => mesh.disposed)).toBe(true);
    expect(container.querySelector('canvas')).toBeNull();
    dispose();
  });

  it('gère une carte vide, une seule génération et un seul modèle', () => {
    const emptyDispose = createEvolutionMap(container, { generations: [], models: [], current: null });
    runFrame();
    expect(threeState.renderers[0].rendered).toBe(1);
    emptyDispose();

    resetThreeState();
    const singleDispose = createEvolutionMap(container, {
      generations: [{ generation: 1, label: 'G1', fitness: 120, mutations: 10 }],
      models: [{ name: 'seul', score: 2, color: '#34d399', status: 'ready' }],
      current: null,
    });
    runFrame();
    const scene = threeState.renderers[0].lastScene;
    const models = scene.children.find((child: any) => child.name === 'models');
    expect(models.matrices).toHaveLength(1);
    singleDispose();
  });

  it('refuse WebGL 2 absent sans laisser de canevas', () => {
    threeState.webglContext = null;
    expect(() =>
      createEvolutionMap(container, { generations: [], models: [], current: null }),
    ).toThrow(/WebGL 2 est indisponible/);
    expect(container.querySelector('canvas')).toBeNull();
  });
});
