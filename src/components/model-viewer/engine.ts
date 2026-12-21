import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { ViewHelper } from 'three/examples/jsm/helpers/ViewHelper.js';
import { CSS2DRenderer, CSS2DObject } from 'three/examples/jsm/renderers/CSS2DRenderer.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import type { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import type { OutlinePass } from 'three/examples/jsm/postprocessing/OutlinePass.js';
import { loadModelSource, type RendererLike } from './loaders';
import {
  buildViewerParts,
  describePartDefect,
  describePartMeasure,
  prefersReducedMotion,
} from '../../lib/model-viewer';
import type {
  ClipAxis,
  CreateViewerOptions,
  ViewerActualEngine,
  ViewerController,
  ViewerEngineChoice,
  ViewerPartDisplay as ViewerPartDisplayType,
  ViewerState,
  ViewerView,
} from './types';

type AnyRenderer = RendererLike;
type RendererKind = 'webglrenderer' | 'webgpurenderer';

interface RendererBundle {
  renderer: AnyRenderer;
  canvas: HTMLCanvasElement;
  actual: ViewerActualEngine;
  kind: RendererKind;
  warnings: string[];
}

interface MaterialHighlight {
  material: THREE.Material;
  emissive?: THREE.Color;
  emissiveIntensity?: number;
  color?: THREE.Color;
}

interface GpuHalo {
  parent: THREE.Mesh;
  child: THREE.Mesh;
  material: THREE.Material;
}

interface EnvTarget {
  texture: THREE.Texture;
  dispose(): void;
}

const VIEW_DIRECTIONS: Record<ViewerView, THREE.Vector3> = {
  front: new THREE.Vector3(0, 0, 1),
  back: new THREE.Vector3(0, 0, -1),
  left: new THREE.Vector3(-1, 0, 0),
  right: new THREE.Vector3(1, 0, 0),
  top: new THREE.Vector3(0, 1, 0),
  iso: new THREE.Vector3(1, 1, 0.9).normalize(),
};

function styleCanvas(canvas: HTMLCanvasElement): void {
  canvas.style.display = 'block';
  canvas.style.width = '100%';
  canvas.style.height = '100%';
  canvas.style.outline = 'none';
  canvas.setAttribute('aria-hidden', 'true');
}

function engineLabel(choice: ViewerEngineChoice, actual: ViewerActualEngine): string {
  if (choice === 'webgpu') return actual === 'webgpu' ? 'WebGPU + TSL' : 'WebGPU + TSL (repli WebGL 2)';
  return 'WebGLRenderer WebGL 2';
}

async function createRendererBundle(choice: ViewerEngineChoice, container: HTMLElement, warnings: string[]): Promise<RendererBundle> {
  if (choice === 'webgpu') {
    try {
      const gpu = await import('three/webgpu');
      const canvas = document.createElement('canvas');
      styleCanvas(canvas);
      container.appendChild(canvas);
      const hasGpu = typeof navigator !== 'undefined' && 'gpu' in navigator;
      const renderer = new gpu.WebGPURenderer({ canvas, antialias: true, alpha: false, forceWebGL: !hasGpu });
      await renderer.init();
      const backend = (renderer as unknown as { backend?: { isWebGPUBackend?: boolean } }).backend;
      const actual: ViewerActualEngine = backend?.isWebGPUBackend === true ? 'webgpu' : 'webgl';
      if (actual !== 'webgpu') warnings.push('WebGPU indisponible : repli sur le moteur WebGL 2 de three.js.');
      return { renderer, canvas, actual, kind: 'webgpurenderer', warnings };
    } catch {
      warnings.push('WebGPU indisponible : repli sur WebGLRenderer WebGL 2.');
      container.querySelectorAll('canvas').forEach((node) => node.remove());
    }
  }
  const canvas = document.createElement('canvas');
  styleCanvas(canvas);
  container.appendChild(canvas);
  try {
    const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false, powerPreference: 'high-performance' });
    const context = renderer.getContext() as WebGL2RenderingContext | null;
    if (!context || typeof context.createVertexArray !== 'function') {
      renderer.dispose();
      throw new Error('WebGL 2 est indisponible.');
    }
    return { renderer, canvas, actual: 'webgl', kind: 'webglrenderer', warnings };
  } catch (err) {
    canvas.remove();
    throw err instanceof Error ? err : new Error('WebGL 2 est indisponible.');
  }
}

function disposeMaterial(material: THREE.Material | null | undefined, seen: Set<THREE.Material>): void {
  if (!material || seen.has(material)) return;
  seen.add(material);
  const record = material as unknown as Record<string, unknown>;
  for (const key of ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'emissiveMap', 'aoMap', 'alphaMap']) {
    const value = record[key];
    if (value && typeof value === 'object' && (value as THREE.Texture).isTexture) {
      try {
        (value as THREE.Texture).dispose();
      } catch {
        // Texture déjà libérée.
      }
    }
  }
  try {
    material.dispose();
  } catch {
    // Matériau déjà libéré.
  }
}

export async function createViewerController(options: CreateViewerOptions): Promise<ViewerController> {
  const { container, source, parts, unit = 'mm', onState } = options;
  const reducedMotion = prefersReducedMotion();
  const warnings: string[] = [];
  let disposed = false;
  let rendererBundle: RendererBundle;
  try {
    rendererBundle = await createRendererBundle(options.engine, container, warnings);
  } catch (err) {
    throw err instanceof Error ? err : new Error('Moteur 3D local indisponible.');
  }
  const { renderer, canvas, actual, kind } = rendererBundle;
  const rendererKind: RendererKind = kind;
  const pixelRatio = Math.min(typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1, 2);
  renderer.setPixelRatio(pixelRatio);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.setClearColor(0x060913, 1);
  if (rendererKind === 'webglrenderer') (renderer as THREE.WebGLRenderer).localClippingEnabled = true;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x060913);
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.01, 1000);
  camera.position.set(3, 2.4, 3);
  const controls = new OrbitControls(camera, canvas);
  controls.enableDamping = !reducedMotion;
  controls.dampingFactor = 0.08;
  controls.enablePan = true;
  controls.autoRotate = false;
  controls.autoRotateSpeed = 0;
  controls.rotateSpeed = 0.85;
  controls.zoomSpeed = 0.9;
  controls.panSpeed = 0.85;
  controls.minZoom = 0.2;
  controls.maxZoom = 30;
  controls.screenSpacePanning = true;

  scene.add(new THREE.HemisphereLight(0xdbeafe, 0x0b1020, 1.0));
  const keyLight = new THREE.DirectionalLight(0xffffff, 2.2);
  keyLight.position.set(4, 6, 5);
  scene.add(keyLight);
  const fillLight = new THREE.DirectionalLight(0x38bdf8, 0.9);
  fillLight.position.set(-5, 2, -4);
  scene.add(fillLight);

  let envTarget: EnvTarget | null = null;
  let envDispose = () => {};
  async function setupEnvironment(): Promise<void> {
    try {
      const room = new RoomEnvironment();
      let target: EnvTarget;
      let pmremDispose = () => {};
      if (rendererKind === 'webgpurenderer') {
        const gpu = await import('three/webgpu');
        const pmrem = new gpu.PMREMGenerator(renderer as unknown as ConstructorParameters<typeof gpu.PMREMGenerator>[0]);
        target = pmrem.fromScene(room, 0.04);
        pmremDispose = () => pmrem.dispose();
      } else {
        const pmrem = new THREE.PMREMGenerator(renderer as THREE.WebGLRenderer);
        const rt = pmrem.fromScene(room, 0.04);
        target = rt;
        pmremDispose = () => pmrem.dispose();
      }
      scene.environment = target.texture;
      scene.environmentIntensity = 0.9;
      envTarget = target;
      envDispose = () => {
        scene.environment = null;
        try {
          envTarget?.dispose();
        } catch {
          // Cible déjà libérée.
        }
        pmremDispose();
        try {
          room.dispose();
        } catch {
          // Déjà libéré.
        }
      };
    } catch {
      warnings.push('Éclairage studio PMREM indisponible : éclairage direct utilisé.');
    }
  }
  await setupEnvironment();

  const css2d = new CSS2DRenderer();
  css2d.domElement.style.position = 'absolute';
  css2d.domElement.style.inset = '0';
  css2d.domElement.style.pointerEvents = 'none';
  css2d.domElement.style.overflow = 'hidden';
  css2d.domElement.setAttribute('data-viewer-labels', 'true');
  container.appendChild(css2d.domElement);

  const viewHelper = new ViewHelper(camera, canvas);
  viewHelper.setLabels('X', 'Y', 'Z');
  viewHelper.setLabelStyle('bold 15px sans-serif', '#e2e8f0', 15);
  viewHelper.location = { top: null, right: 10, bottom: 10, left: null };

  let width = 640;
  let height = 420;
  let viewHalf = 1.2;
  let modelBox = new THREE.Box3(new THREE.Vector3(-1, -1, -1), new THREE.Vector3(1, 1, 1));
  let modelMaxDim = 2;
  const tempVec = new THREE.Vector3();
  const tempVec2 = new THREE.Vector3();
  let rafId = 0;
  let clock = new THREE.Clock();
  let mixer: THREE.AnimationMixer | null = null;
  let actions: THREE.AnimationAction[] = [];
  let animationPlaying = false;
  let root: THREE.Object3D | null = null;
  let edgesVisible = false;
  const edgeObjects: THREE.LineSegments[] = [];
  const edgeGeometries: THREE.BufferGeometry[] = [];
  const edgeMaterials: THREE.Material[] = [];
  const originalMaterials = new Set<THREE.Material>();
  const ownedMaterials = new Set<THREE.Material>();
  const labels: CSS2DObject[] = [];
  const labelElements = new Map<string, HTMLElement>();
  const partObjects = new Map<string, THREE.Object3D>();
  const scultaParts = buildViewerParts(parts, unit);
  const scultaPartNames = scultaParts.map((part) => part.name);
  let displayParts: ViewerPartDisplayType[] = scultaParts;
  let selectedName = '';
  let highlighted: MaterialHighlight[] = [];
  let gpuHalos: GpuHalo[] = [];
  let haloToken = 0;
  let helperHandled = false;
  let pointerDown: { x: number; y: number } | null = null;

  const clipPlane = new THREE.Plane(new THREE.Vector3(1, 0, 0), 0);
  let clippingEnabled = false;
  let clippingAxis: ClipAxis = 'x';
  let clippingOffset = 0;

  let composer: EffectComposer | null = null;
  let outlinePass: OutlinePass | null = null;
  let postDispose: (() => void) | null = null;

  const raycaster = new THREE.Raycaster();
  const pointer = new THREE.Vector2();
  let modelRoot: THREE.Object3D | null = null;

  function emit(patch: Partial<ViewerState>): void {
    if (disposed) return;
    onState(patch);
  }

  function updateFrustum(): void {
    const aspect = Math.max(0.1, width / Math.max(1, height));
    camera.left = -viewHalf * aspect;
    camera.right = viewHalf * aspect;
    camera.top = viewHalf;
    camera.bottom = -viewHalf;
    camera.updateProjectionMatrix();
  }

  function resize(): void {
    width = Math.max(1, Math.round(container.clientWidth || 640));
    height = Math.max(1, Math.round(container.clientHeight || 420));
    renderer.setSize(width, height, false);
    if (composer) composer.setSize(width, height);
    css2d.setSize(width, height);
    updateFrustum();
  }

  function frameBox(box: THREE.Box3, direction?: THREE.Vector3, resetZoom = true): void {
    if (box.isEmpty()) return;
    box.getCenter(tempVec);
    box.getSize(tempVec2);
    const maxDim = Math.max(tempVec2.x, tempVec2.y, tempVec2.z, 0.0001);
    viewHalf = maxDim * 0.72;
    const dir = direction ? direction.clone() : camera.position.clone().sub(controls.target);
    if (dir.lengthSq() < 1e-8) dir.set(1, 1, 0.9);
    dir.normalize();
    const dist = Math.max(modelMaxDim * 2.4, maxDim * 2.4);
    camera.up.set(0, 1, 0);
    if (Math.abs(dir.y) > 0.985) camera.up.set(0, 0, -1);
    controls.target.copy(tempVec);
    camera.position.copy(tempVec).addScaledVector(dir, dist);
    camera.near = Math.max(0.001, modelMaxDim * 0.0005);
    camera.far = Math.max(1000, dist + modelMaxDim * 30);
    if (resetZoom) camera.zoom = 1;
    camera.lookAt(tempVec);
    updateFrustum();
    controls.update();
  }

  function frameObject(object: THREE.Object3D): void {
    const box = new THREE.Box3().setFromObject(object);
    if (!box.isEmpty()) frameBox(box);
  }

  function findObjectForPart(name: string): THREE.Object3D | null {
    if (!modelRoot) return null;
    if (modelRoot.name === name) return modelRoot;
    let found: THREE.Object3D | null = null;
    modelRoot.traverse((child) => {
      if (!found && child.name === name) found = child;
    });
    if (found) return found;
    if (scultaPartNames.length === 1) return modelRoot;
    if (scultaPartNames.length === 0) return partObjects.get(name) || null;
    return null;
  }

  function partNameForObject(object: THREE.Object3D): string {
    if (scultaPartNames.length === 0) {
      for (const [name, partRoot] of partObjects) {
        let current: THREE.Object3D | null = object;
        while (current) {
          if (current === partRoot) return name;
          current = current.parent;
        }
      }
    }
    let current: THREE.Object3D | null = object;
    let fallback = '';
    while (current && current !== modelRoot) {
      if (current.name && scultaPartNames.includes(current.name)) return current.name;
      if (!fallback && current.name) fallback = current.name;
      current = current.parent;
    }
    if (modelRoot?.name && scultaPartNames.includes(modelRoot.name)) return modelRoot.name;
    if (scultaPartNames.length === 1) return scultaPartNames[0];
    if (modelRoot) {
      let top: THREE.Object3D = object;
      while (top.parent && top.parent !== modelRoot) top = top.parent;
      if (top.name) return top.name;
    }
    if (fallback) return fallback;
    if (object.name) return object.name;
    return 'Pièce 1';
  }

  function collectMeshes(object: THREE.Object3D): THREE.Mesh[] {
    const meshes: THREE.Mesh[] = [];
    object.traverse((child) => {
      const mesh = child as THREE.Mesh;
      if (mesh.isMesh && !haloTokenMarked(mesh)) meshes.push(mesh);
    });
    return meshes;
  }

  function haloTokenMarked(object: THREE.Object3D): boolean {
    return (object.userData as { nexusHalo?: boolean }).nexusHalo === true;
  }

  function onPointerDown(event: PointerEvent): void {
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    helperHandled = false;
    if (!reducedMotion && viewHelper.handleClick(event)) {
      helperHandled = true;
      event.stopPropagation();
      event.preventDefault();
      return;
    }
    pointerDown = { x: event.clientX, y: event.clientY };
  }

  function onPointerUp(event: PointerEvent): void {
    if (!pointerDown) return;
    const moved = Math.hypot(event.clientX - pointerDown.x, event.clientY - pointerDown.y);
    pointerDown = null;
    if (helperHandled || moved > 5 || !modelRoot) return;
    const rect = canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    pointer.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
    pointer.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
    raycaster.setFromCamera(pointer, camera);
    const hits = raycaster.intersectObjects(collectMeshes(modelRoot), false);
    if (hits.length === 0) {
      selectPartByName('', true);
      return;
    }
    selectPartByName(partNameForObject(hits[0].object), true);
  }

  canvas.addEventListener('pointerdown', onPointerDown, true);
  canvas.addEventListener('pointerup', onPointerUp);

  function clearHighlight(): void {
    for (const entry of highlighted) {
      const material = entry.material as THREE.MeshStandardMaterial;
      if (entry.emissive && material.emissive) material.emissive.copy(entry.emissive);
      if (entry.emissiveIntensity !== undefined) material.emissiveIntensity = entry.emissiveIntensity;
      if (entry.color && material.color) material.color.copy(entry.color);
      material.needsUpdate = true;
    }
    highlighted = [];
  }

  function highlightObject(object: THREE.Object3D): void {
    for (const mesh of collectMeshes(object)) {
      const sourceMaterials = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      for (const material of sourceMaterials) {
        if (!material) continue;
        const standard = material as THREE.MeshStandardMaterial;
        if (standard.emissive) {
          highlighted.push({
            material,
            emissive: standard.emissive.clone(),
            emissiveIntensity: standard.emissiveIntensity,
          });
          standard.emissive.set('#f59e0b');
          standard.emissiveIntensity = Math.max(standard.emissiveIntensity ?? 1, 0.38);
          standard.needsUpdate = true;
        } else if ((material as unknown as { color?: THREE.Color }).color) {
          const colored = material as unknown as { color: THREE.Color };
          highlighted.push({ material, color: colored.color.clone() });
          colored.color.set('#f59e0b');
        }
      }
    }
  }

  function clearGpuHalos(): void {
    haloToken += 1;
    for (const halo of gpuHalos) {
      try {
        halo.parent.remove(halo.child);
      } catch {
        // Parent déjà retiré.
      }
      disposeMaterial(halo.material, new Set());
    }
    gpuHalos = [];
  }

  async function addGpuHalos(meshes: THREE.Mesh[]): Promise<void> {
    const token = haloToken;
    try {
      const [gpu, tsl] = await Promise.all([import('three/webgpu'), import('three/tsl')]);
      if (disposed || token !== haloToken || meshes.length === 0) return;
      const material = new gpu.MeshBasicNodeMaterial({
        side: THREE.BackSide,
        transparent: true,
        opacity: 0.85,
        depthWrite: false,
      });
      material.colorNode = tsl.color('#f59e0b');
      const safeMaterial = material as unknown as THREE.Material;
      for (const mesh of meshes) {
        if (token !== haloToken) break;
        const halo = new THREE.Mesh(mesh.geometry, safeMaterial);
        halo.name = 'nexus-halo';
        (halo.userData as { nexusHalo?: boolean }).nexusHalo = true;
        halo.scale.setScalar(1.018);
        halo.renderOrder = 999;
        halo.frustumCulled = false;
        halo.raycast = () => {};
        mesh.add(halo);
        gpuHalos.push({ parent: mesh, child: halo, material: safeMaterial });
      }
      if (gpuHalos.length === 0) disposeMaterial(safeMaterial, new Set());
    } catch {
      // Surbrillance TSL indisponible : la surbrillance de matériau reste active.
    }
  }

  function updateLabelStyles(): void {
    for (const [name, element] of labelElements) {
      const active = name === selectedName;
      element.dataset.selected = active ? 'true' : 'false';
      element.style.borderColor = active ? '#f59e0b' : 'rgba(148, 163, 184, 0.45)';
      element.style.opacity = selectedName && !active ? '0.72' : '1';
    }
  }

  function selectPartByName(name: string, frame: boolean): void {
    const next = name && (scultaPartNames.length === 0 || scultaPartNames.includes(name)) ? name : '';
    const object = next ? findObjectForPart(next) : null;
    const changed = next !== selectedName;
    clearHighlight();
    clearGpuHalos();
    if (outlinePass) outlinePass.selectedObjects = [];
    selectedName = next;
    if (object) {
      highlightObject(object);
      const meshes = collectMeshes(object);
      if (outlinePass) outlinePass.selectedObjects = meshes;
      if (rendererKind === 'webgpurenderer') void addGpuHalos(meshes);
      if (frame) frameObject(object);
    }
    updateLabelStyles();
    emit({ selectedPart: selectedName });
    if (changed && !object && next) {
      // La pièce Sculta existe sans objet 3D associé : la sélection reste visible dans les cartes.
    }
  }

  function applyClipping(): void {
    if (clippingAxis === 'x') clipPlane.normal.set(1, 0, 0);
    else if (clippingAxis === 'y') clipPlane.normal.set(0, 1, 0);
    else clipPlane.normal.set(0, 0, 1);
    const center = modelBox.getCenter(new THREE.Vector3());
    const size = modelBox.getSize(new THREE.Vector3());
    const half = clippingAxis === 'x' ? size.x / 2 : clippingAxis === 'y' ? size.y / 2 : size.z / 2;
    const point = center.clone();
    if (clippingAxis === 'x') point.x += clippingOffset * half;
    else if (clippingAxis === 'y') point.y += clippingOffset * half;
    else point.z += clippingOffset * half;
    clipPlane.constant = -clipPlane.normal.dot(point);
    for (const material of ownedMaterials) {
      material.clippingPlanes = clippingEnabled ? [clipPlane] : [];
      material.needsUpdate = true;
    }
  }

  function ensureEdges(): void {
    if (!modelRoot || edgeObjects.length > 0) return;
    let triangles = 0;
    modelRoot.traverse((child) => {
      const mesh = child as THREE.Mesh;
      if (!mesh.isMesh || !mesh.geometry) return;
      const index = mesh.geometry.index;
      triangles += (index ? index.count : mesh.geometry.attributes.position?.count || 0) / 3;
    });
    const budget = triangles > 350000 ? 350000 / Math.max(1, triangles) : 1;
    let created = 0;
    modelRoot.traverse((child) => {
      const mesh = child as THREE.Mesh;
      if (!mesh.isMesh || !mesh.geometry || haloTokenMarked(mesh)) return;
      if (budget < 1 && created > 4) return;
      created += 1;
      try {
        const geometry = new THREE.EdgesGeometry(mesh.geometry, 25);
        const material = new THREE.LineBasicMaterial({
          color: 0x0b1220,
          transparent: true,
          opacity: 0.55,
          depthWrite: false,
        });
        const lines = new THREE.LineSegments(geometry, material);
        lines.name = 'nexus-edges';
        lines.visible = edgesVisible;
        lines.renderOrder = 2;
        mesh.add(lines);
        edgeObjects.push(lines);
        edgeGeometries.push(geometry);
        edgeMaterials.push(material);
      } catch {
        // Arêtes ignorées pour cette géométrie.
      }
    });
  }

  function addLabels(objectParts: Array<{ name: string; object: THREE.Object3D }>): void {
    for (const { name, object } of objectParts) {
      const box = new THREE.Box3().setFromObject(object);
      if (box.isEmpty()) continue;
      const center = box.getCenter(new THREE.Vector3());
      const size = box.getSize(new THREE.Vector3());
      const worldPos = center.clone();
      worldPos.y = box.max.y + Math.max(size.length() * 0.025, 0.01);
      const localPos = object.worldToLocal(worldPos.clone());
      const element = document.createElement('div');
      element.className = 'nexus-viewer-label';
      element.dataset.part = name;
      element.style.cssText = [
        'display:flex', 'flex-direction:column', 'gap:1px', 'max-width:230px',
        'padding:5px 8px', 'border-radius:8px', 'border:1px solid rgba(148,163,184,0.45)',
        'background:rgba(6,9,19,0.88)', 'color:#e2e8f0', 'font:11px/1.35 system-ui,sans-serif',
        'box-sizing:border-box', 'white-space:normal', 'transition:opacity 120ms linear',
      ].join(';');
      const title = document.createElement('strong');
      title.textContent = name;
      title.style.color = '#67e8f9';
      title.style.fontSize = '11.5px';
      const defect = document.createElement('span');
      defect.textContent = describePartDefect(parts?.[name]);
      defect.style.color = '#cbd5e1';
      const measure = document.createElement('span');
      measure.textContent = describePartMeasure(parts?.[name], unit);
      measure.style.color = '#94a3b8';
      element.append(title, defect, measure);
      const label = new CSS2DObject(element);
      label.position.copy(localPos);
      label.center.set(0.5, 1);
      object.add(label);
      labels.push(label);
      labelElements.set(name, element);
      partObjects.set(name, object);
    }
    updateLabelStyles();
  }

  function discoverTopObjects(): Array<{ name: string; object: THREE.Object3D }> {
    if (!modelRoot) return [];
    const seen = new Set<string>();
    const rows: Array<{ name: string; object: THREE.Object3D }> = [];
    const add = (object: THREE.Object3D, fallbackName: string) => {
      if (collectMeshes(object).length === 0) return;
      let name = object.name || fallbackName;
      if (seen.has(name)) name = `${name} (${rows.length + 1})`;
      seen.add(name);
      rows.push({ name, object });
    };
    const mesh = modelRoot as THREE.Mesh;
    if (mesh.isMesh) {
      add(modelRoot, source.name.replace(/\.[^.]+$/, '') || 'Pièce 1');
      return rows;
    }
    modelRoot.children.forEach((child, index) => add(child, `Pièce ${index + 1}`));
    if (rows.length === 0) add(modelRoot, source.name.replace(/\.[^.]+$/, '') || 'Pièce 1');
    return rows;
  }

  function applyModelMaterials(): void {
    if (!modelRoot) return;
    modelRoot.traverse((child) => {
      const mesh = child as THREE.Mesh;
      if (!mesh.isMesh || !mesh.material) return;
      const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      const clones = materials.map((material) => {
        if (!material) return material;
        originalMaterials.add(material);
        const clone = material.clone();
        clone.clippingPlanes = [];
        ownedMaterials.add(clone);
        return clone;
      });
      mesh.material = Array.isArray(mesh.material) ? clones : clones[0];
    });
    for (const material of originalMaterials) {
      try {
        material.dispose();
      } catch {
        // Matériau d'origine déjà libéré.
      }
    }
    originalMaterials.clear();
  }

  function onWindowResize(): void {
    resize();
    updateFrustum();
  }

  const resizeObserver = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(onWindowResize) : null;

  function cleanup(): void {
    if (disposed) return;
    disposed = true;
    cancelAnimationFrame(rafId);
    resizeObserver?.disconnect();
    canvas.removeEventListener('pointerdown', onPointerDown, true);
    canvas.removeEventListener('pointerup', onPointerUp);
    clearHighlight();
    clearGpuHalos();
    if (outlinePass) outlinePass.selectedObjects = [];
    controls.dispose();
    viewHelper.dispose();
    try {
      outlinePass?.dispose();
    } catch {
      // Passe déjà libérée.
    }
    try {
      postDispose?.();
    } catch {
      // Post-traitement déjà libéré.
    }
    try {
      composer?.dispose();
    } catch {
      // Compositeur déjà libéré.
    }
    css2d.domElement.remove();
    for (const label of labels) {
      if (label.parent) label.parent.remove(label);
    }
    labels.length = 0;
    labelElements.clear();
    if (root) {
      const seenMaterials = new Set<THREE.Material>();
      root.traverse((child) => {
        const mesh = child as THREE.Mesh;
        if (mesh.geometry) {
          try {
            mesh.geometry.dispose();
          } catch {
            // Géométrie déjà libérée.
          }
        }
        const mats = Array.isArray(mesh.material) ? mesh.material : mesh.material ? [mesh.material] : [];
        for (const material of mats) disposeMaterial(material, seenMaterials);
      });
      root.traverse((child) => {
        const mats = (child as unknown as { material?: THREE.Material | THREE.Material[] }).material;
        const list = Array.isArray(mats) ? mats : mats ? [mats] : [];
        for (const material of list) disposeMaterial(material, seenMaterials);
      });
      scene.remove(root);
      root = null;
    }
    for (const material of ownedMaterials) disposeMaterial(material, new Set());
    ownedMaterials.clear();
    for (const geometry of edgeGeometries) {
      try {
        geometry.dispose();
      } catch {
        // Déjà libérée.
      }
    }
    for (const material of edgeMaterials) disposeMaterial(material, new Set());
    edgeGeometries.length = 0;
    edgeMaterials.length = 0;
    edgeObjects.length = 0;
    if (mixer) {
      mixer.stopAllAction();
      if (modelRoot) mixer.uncacheRoot(modelRoot);
      mixer = null;
      actions = [];
    }
    envDispose();
    envTarget = null;
    scene.environment = null;
    try {
      renderer.dispose();
    } catch {
      // Moteur déjà libéré.
    }
    canvas.remove();
  }

  try {
    const loaded = await loadModelSource(source, renderer);
    if (disposed) {
      cleanup();
      throw new Error('Visualiseur fermé.');
    }
    root = loaded.root;
    modelRoot = loaded.root;
    modelRoot.name = modelRoot.name || source.name.replace(/\.[^.]+$/, '') || 'Modèle';
    warnings.push(...loaded.warnings);
    scene.add(modelRoot);
    applyModelMaterials();
    modelBox = new THREE.Box3().setFromObject(modelRoot);
    if (modelBox.isEmpty()) throw new Error('Le modèle 3D est vide.');
    const size = modelBox.getSize(new THREE.Vector3());
    modelMaxDim = Math.max(size.x, size.y, size.z, 0.0001);

    if (loaded.animations.length > 0) {
      mixer = new THREE.AnimationMixer(modelRoot);
      actions = loaded.animations.map((clip) => {
        const action = mixer?.clipAction(clip);
        if (!action) return null;
        action.setLoop(THREE.LoopRepeat, Infinity);
        action.play();
        action.paused = true;
        return action;
      }).filter((action): action is THREE.AnimationAction => Boolean(action));
    }

    let objectParts: Array<{ name: string; object: THREE.Object3D }> = [];
    if (scultaParts.length > 0) {
      for (const part of scultaParts) {
        const object = findObjectForPart(part.name);
        if (object) objectParts.push({ name: part.name, object });
      }
      if (objectParts.length === 0) objectParts.push({ name: scultaParts[0].name, object: modelRoot });
    } else {
      objectParts = discoverTopObjects();
      const placeholders: Record<string, Record<string, unknown>> = {};
      for (const row of objectParts) placeholders[row.name] = {};
      displayParts = buildViewerParts(placeholders, unit).map((row: ViewerPartDisplayType, index) => ({
        ...row,
        name: objectParts[index]?.name || row.name,
      }));
    }
    modelRoot.updateMatrixWorld(true);
    addLabels(objectParts);

    if (rendererKind === 'webglrenderer') {
      try {
        const [{ EffectComposer }, { RenderPass }, { OutlinePass }, { OutputPass }] = await Promise.all([
          import('three/examples/jsm/postprocessing/EffectComposer.js'),
          import('three/examples/jsm/postprocessing/RenderPass.js'),
          import('three/examples/jsm/postprocessing/OutlinePass.js'),
          import('three/examples/jsm/postprocessing/OutputPass.js'),
        ]);
        const webgl = renderer as THREE.WebGLRenderer;
        composer = new EffectComposer(webgl);
        composer.setPixelRatio(pixelRatio);
        composer.addPass(new RenderPass(scene, camera));
        outlinePass = new OutlinePass(new THREE.Vector2(width, height), scene, camera);
        outlinePass.edgeStrength = 4;
        outlinePass.edgeGlow = 0.25;
        outlinePass.edgeThickness = 1.2;
        outlinePass.pulsePeriod = 0;
        outlinePass.visibleEdgeColor.set('#f59e0b');
        outlinePass.hiddenEdgeColor.set('#7c2d12');
        composer.addPass(outlinePass);
        const outputPass = new OutputPass();
        composer.addPass(outputPass);
        postDispose = () => outputPass.dispose();
      } catch {
        warnings.push('Contour sélectionné indisponible : surbrillance de matériau utilisée.');
        composer = null;
        outlinePass = null;
      }
    }

    resize();
    frameBox(modelBox, VIEW_DIRECTIONS.iso, true);
    clippingEnabled = false;
    applyClipping();
    if (resizeObserver) resizeObserver.observe(container);

    const renderFrame = () => {
      if (disposed) return;
      rafId = requestAnimationFrame(renderFrame);
      const delta = Math.min(clock.getDelta(), 0.1);
      if (controls.enableDamping) controls.update();
      else controls.update();
      if (mixer && animationPlaying) mixer.update(delta);
      if (!reducedMotion && viewHelper.animating) viewHelper.update(delta);
      if (composer && outlinePass && outlinePass.selectedObjects.length > 0) composer.render(delta);
      else renderer.render(scene, camera);
      viewHelper.render(renderer as unknown as THREE.WebGLRenderer);
      css2d.render(scene, camera);
    };
    clock = new THREE.Clock();
    rafId = requestAnimationFrame(renderFrame);

    emit({
      status: 'ready',
      engineChoice: options.engine,
      actualEngine: actual,
      engineLabel: engineLabel(options.engine, actual),
      parts: displayParts,
      selectedPart: '',
      warnings: [...warnings],
      animationCount: actions.length,
      animationPlaying: false,
      edgesVisible: false,
      clippingEnabled: false,
      clippingAxis: 'x',
      clippingOffset: 0,
      error: '',
      format: loaded.format,
    });
  } catch (err) {
    cleanup();
    throw err instanceof Error ? err : new Error('Lecture du modèle 3D impossible.');
  }

  const controller: ViewerController = {
    setView(view) {
      if (disposed) return;
      const dir = VIEW_DIRECTIONS[view] || VIEW_DIRECTIONS.iso;
      const target = controls.target.clone();
      const dist = Math.max(modelMaxDim * 2.4, viewHalf * 4);
      camera.up.set(0, 1, 0);
      if (Math.abs(dir.y) > 0.985) camera.up.set(0, 0, -1);
      camera.position.copy(target).addScaledVector(dir.clone().normalize(), dist);
      camera.lookAt(target);
      controls.update();
    },
    rotate(deltaAzimuth, deltaPolar) {
      if (disposed) return;
      const offset = camera.position.clone().sub(controls.target);
      const spherical = new THREE.Spherical().setFromVector3(offset);
      spherical.theta += deltaAzimuth;
      spherical.phi = THREE.MathUtils.clamp(spherical.phi + deltaPolar, 0.08, Math.PI - 0.08);
      offset.setFromSpherical(spherical);
      if (spherical.phi > 0.2 && spherical.phi < Math.PI - 0.2) camera.up.set(0, 1, 0);
      camera.position.copy(controls.target).add(offset);
      camera.lookAt(controls.target);
      controls.update();
    },
    zoom(factor) {
      if (disposed) return;
      camera.zoom = THREE.MathUtils.clamp(camera.zoom * factor, controls.minZoom, controls.maxZoom);
      camera.updateProjectionMatrix();
      controls.update();
    },
    resetView() {
      if (disposed) return;
      clearHighlight();
      clearGpuHalos();
      if (outlinePass) outlinePass.selectedObjects = [];
      selectedName = '';
      updateLabelStyles();
      frameBox(modelBox, VIEW_DIRECTIONS.iso, true);
      emit({ selectedPart: '' });
    },
    selectPart(name, frame = true) {
      if (disposed) return;
      selectPartByName(name || '', frame);
    },
    setEdges(visible) {
      if (disposed) return;
      edgesVisible = visible;
      if (visible) ensureEdges();
      for (const line of edgeObjects) line.visible = visible;
      emit({ edgesVisible: visible });
    },
    setClipping(enabled, axis, offset) {
      if (disposed) return;
      clippingEnabled = enabled;
      clippingAxis = axis === 'x' || axis === 'y' || axis === 'z' ? axis : 'x';
      clippingOffset = THREE.MathUtils.clamp(Number.isFinite(offset) ? offset : 0, -1, 1);
      applyClipping();
      emit({ clippingEnabled, clippingAxis, clippingOffset });
    },
    setAnimationPlaying(playing) {
      if (disposed) return;
      if (!mixer || actions.length === 0) {
        animationPlaying = false;
        emit({ animationPlaying: false, animationCount: 0 });
        return;
      }
      animationPlaying = playing;
      for (const action of actions) action.paused = !playing;
      emit({ animationPlaying: playing, animationCount: actions.length });
    },
    dispose: cleanup,
  };
  return controller;
}
