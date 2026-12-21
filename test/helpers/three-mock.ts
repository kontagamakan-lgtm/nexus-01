/* eslint-disable @typescript-eslint/no-explicit-any */
/** Faux module three.js pour couvrir les moteurs du visualiseur et de la carte 3D. */

export const threeState: any = {
  source: null as any,
  sourceError: null as any,
  renderers: [] as any[],
  controls: [] as any[],
  viewHelpers: [] as any[],
  css2d: [] as any[],
  composers: [] as any[],
  outlinePasses: [] as any[],
  mixers: [] as any[],
  pmrem: [] as any[],
  webgpuRenderers: [] as any[],
  rooms: [] as any[],
  resizeObservers: [] as any[],
  webglContext: { createVertexArray() {} } as any,
  gpuBackend: 'webgpu' as 'webgpu' | 'webgl',
  webgpuInitError: false,
  postError: false,
  envError: false,
  haloError: false,
  viewHelperClick: false,
  rayHits: [] as any[],
};

export class Vector2 {
  x: number;
  y: number;
  constructor(x = 0, y = 0) {
    this.x = x;
    this.y = y;
  }
  set(x: number, y: number) {
    this.x = x;
    this.y = y;
    return this;
  }
  clone() {
    return new Vector2(this.x, this.y);
  }
}

export class Vector3 {
  x: number;
  y: number;
  z: number;
  constructor(x = 0, y = 0, z = 0) {
    this.x = x;
    this.y = y;
    this.z = z;
  }
  set(x: number, y: number, z: number) {
    this.x = x;
    this.y = y;
    this.z = z;
    return this;
  }
  setScalar(s: number) {
    return this.set(s, s, s);
  }
  copy(v: any) {
    return this.set(v.x, v.y, v.z);
  }
  clone() {
    return new Vector3(this.x, this.y, this.z);
  }
  sub(v: any) {
    return this.set(this.x - v.x, this.y - v.y, this.z - v.z);
  }
  add(v: any) {
    return this.set(this.x + v.x, this.y + v.y, this.z + v.z);
  }
  addScaledVector(v: any, s: number) {
    return this.set(this.x + v.x * s, this.y + v.y * s, this.z + v.z * s);
  }
  lengthSq() {
    return this.x * this.x + this.y * this.y + this.z * this.z;
  }
  dot(v: any) {
    return this.x * v.x + this.y * v.y + this.z * v.z;
  }
  length() {
    return Math.sqrt(this.lengthSq());
  }
  normalize() {
    const len = this.length() || 1;
    return this.set(this.x / len, this.y / len, this.z / len);
  }
  setFromSpherical(s: any) {
    const sin = Math.sin(s.phi) * s.radius;
    return this.set(sin * Math.sin(s.theta), Math.cos(s.phi) * s.radius, sin * Math.cos(s.theta));
  }
}

export class Spherical {
  radius = 1;
  phi = 0;
  theta = 0;
  setFromVector3(v: Vector3) {
    this.radius = v.length() || 1;
    this.phi = Math.acos(Math.max(-1, Math.min(1, v.y / this.radius)));
    this.theta = Math.atan2(v.x, v.z);
    return this;
  }
}

export class Color {
  value: any;
  constructor(value: any = 0xffffff) {
    this.value = value;
  }
  set(value: any) {
    this.value = value;
    return this;
  }
  copy(other: Color) {
    this.value = other.value;
    return this;
  }
  clone() {
    return new Color(this.value);
  }
}

export class Object3D {
  isObject3D = true;
  name = '';
  children: Object3D[] = [];
  parent: Object3D | null = null;
  userData: Record<string, any> = {};
  visible = true;
  renderOrder = 0;
  frustumCulled = true;
  position = new Vector3();
  scale = new Vector3(1, 1, 1);
  up = new Vector3(0, 1, 0);
  matrix: any = {};
  constructor() {
    this.scale.setScalar(1);
  }
  add(child: any) {
    if (child.parent) child.parent.remove(child);
    child.parent = this;
    this.children.push(child);
    return this;
  }
  remove(child: any) {
    const index = this.children.indexOf(child);
    if (index >= 0) {
      this.children.splice(index, 1);
      child.parent = null;
    }
    return this;
  }
  removeFromParent() {
    this.parent?.remove(this);
    return this;
  }
  clear() {
    for (const child of [...this.children]) this.remove(child);
    return this;
  }
  traverse(fn: (object: any) => void) {
    fn(this);
    for (const child of [...this.children]) child.traverse(fn);
  }
  updateMatrix() {}
  updateMatrixWorld() {}
  lookAt() {}
  worldToLocal(v: any) {
    return v;
  }
}

export class Scene extends Object3D {
  isScene = true;
  background: any = null;
  environment: any = null;
  environmentIntensity = 1;
}

export class BufferGeometry {
  attributes: Record<string, any> = { position: { count: 12 } };
  index: any = null;
  points: any[] = [];
  disposed = false;
  constructor() {
    this.attributes = { position: { count: 12 } };
  }
  setFromPoints(points: any[]) {
    this.points = points;
    this.attributes = { position: { count: points.length } };
    return this;
  }
  dispose() {
    this.disposed = true;
  }
}

export class BoxGeometry extends BufferGeometry {}
export class EdgesGeometry extends BufferGeometry {}

export class Material {
  isMaterial = true;
  color: Color;
  emissive?: Color;
  emissiveIntensity?: number;
  opacity = 1;
  transparent = false;
  depthWrite = true;
  clippingPlanes: any[] = [];
  needsUpdate = false;
  disposed = false;
  [key: string]: any;
  constructor(options: Record<string, any> = {}) {
    const color = options.color;
    this.color = color instanceof Color ? color.clone() : new Color(color ?? 0xffffff);
    this.opacity = options.opacity ?? 1;
    this.transparent = options.transparent ?? false;
    this.depthWrite = options.depthWrite ?? true;
    Object.assign(this, options);
    this.color = color instanceof Color ? color.clone() : new Color(color ?? 0xffffff);
    this.clippingPlanes = [];
  }
  clone() {
    const copy = new (this.constructor as any)();
    Object.assign(copy, this);
    copy.color = this.color.clone();
    if (this.emissive) copy.emissive = this.emissive.clone();
    copy.clippingPlanes = [];
    return copy;
  }
  dispose() {
    this.disposed = true;
  }
}

export class MeshStandardMaterial extends Material {
  override emissive = new Color(0x000000);
  override emissiveIntensity = 1;
}
export class MeshBasicMaterial extends Material {}
export class LineBasicMaterial extends Material {}
export class MeshBasicNodeMaterial extends MeshBasicMaterial {
  colorNode: any = null;
  constructor(options: Record<string, any> = {}) {
    if (threeState.haloError) throw new Error('Halo TSL indisponible');
    super(options);
  }
}

export class Mesh extends Object3D {
  isMesh = true;
  geometry: BufferGeometry;
  material: any;
  constructor(geometry: BufferGeometry = new BufferGeometry(), material: any = new MeshStandardMaterial()) {
    super();
    this.geometry = geometry;
    this.material = material;
  }
  raycast() {}
}

export class InstancedMesh extends Mesh {
  isInstancedMesh = true;
  count: number;
  instanceMatrix = { needsUpdate: false };
  instanceColor: any = { needsUpdate: false };
  matrices: any[] = [];
  colors: any[] = [];
  disposed = false;
  constructor(geometry: BufferGeometry, material: any, count: number) {
    super(geometry, material);
    this.count = count;
  }
  setMatrixAt(index: number, matrix: any) {
    this.matrices[index] = matrix;
  }
  setColorAt(index: number, color: any) {
    this.colors[index] = color;
  }
  dispose() {
    this.disposed = true;
  }
}

export class Line extends Object3D {
  isLine = true;
  geometry: BufferGeometry;
  material: any;
  constructor(geometry: BufferGeometry, material: any) {
    super();
    this.geometry = geometry;
    this.material = material;
  }
}

export class LineSegments extends Object3D {
  isLineSegments = true;
  geometry: BufferGeometry;
  material: any;
  constructor(geometry: BufferGeometry, material: any) {
    super();
    this.geometry = geometry;
    this.material = material;
  }
}

export class GridHelper extends Object3D {
  geometry = new BufferGeometry();
  material: any = new LineBasicMaterial();
}

export class HemisphereLight extends Object3D {
  constructor(public color: any = 0xffffff, public groundColor: any = 0x000000, public intensity = 1) {
    super();
  }
}
export class DirectionalLight extends Object3D {
  constructor(public color: any = 0xffffff, public intensity = 1) {
    super();
  }
}

export class OrthographicCamera extends Object3D {
  left = -1;
  right = 1;
  top = 1;
  bottom = -1;
  near = 0.1;
  far = 1000;
  zoom = 1;
  projectionUpdates = 0;
  updateProjectionMatrix() {
    this.projectionUpdates += 1;
  }
}
export class PerspectiveCamera extends Object3D {
  aspect: number;
  near: number;
  far: number;
  zoom = 1;
  projectionUpdates = 0;
  constructor(public fov = 50, aspect = 1, near = 0.1, far = 2000) {
    super();
    this.aspect = aspect;
    this.near = near;
    this.far = far;
  }
  updateProjectionMatrix() {
    this.projectionUpdates += 1;
  }
}

export class Box3 {
  min: Vector3;
  max: Vector3;
  constructor(min = new Vector3(), max = new Vector3()) {
    this.min = min;
    this.max = max;
  }
  setFromObject(object: any) {
    if (object?.userData?.emptyBox) {
      this.min = new Vector3(1, 1, 1);
      this.max = new Vector3(-1, -1, -1);
      return this;
    }
    let found = false;
    const min = new Vector3(Infinity, Infinity, Infinity);
    const max = new Vector3(-Infinity, -Infinity, -Infinity);
    object?.traverse?.((node: any) => {
      const box = node.userData?.box;
      if (!box) return;
      found = true;
      min.x = Math.min(min.x, box.min[0]);
      min.y = Math.min(min.y, box.min[1]);
      min.z = Math.min(min.z, box.min[2]);
      max.x = Math.max(max.x, box.max[0]);
      max.y = Math.max(max.y, box.max[1]);
      max.z = Math.max(max.z, box.max[2]);
    });
    if (found) {
      this.min = min;
      this.max = max;
    } else {
      this.min = new Vector3(-0.5, -0.5, -0.5);
      this.max = new Vector3(0.5, 0.5, 0.5);
    }
    return this;
  }
  isEmpty() {
    return this.max.x < this.min.x || this.max.y < this.min.y || this.max.z < this.min.z;
  }
  getCenter(target: Vector3) {
    return target.set((this.min.x + this.max.x) / 2, (this.min.y + this.max.y) / 2, (this.min.z + this.max.z) / 2);
  }
  getSize(target: Vector3) {
    return target.set(this.max.x - this.min.x, this.max.y - this.min.y, this.max.z - this.min.z);
  }
}

export class Plane {
  constructor(public normal = new Vector3(1, 0, 0), public constant = 0) {}
}

export class Raycaster {
  setFromCamera() {}
  intersectObjects() {
    return threeState.rayHits;
  }
}

export class Clock {
  getDelta() {
    return 0.016;
  }
}

export class AnimationMixer {
  actions: any[] = [];
  updated = 0;
  stopped = false;
  uncached: any = null;
  constructor(public root: any) {
    threeState.mixers.push(this);
  }
  clipAction(clip: any) {
    const action = {
      clip,
      paused: true,
      loop: null as any,
      played: false,
      setLoop(mode: any, repeat: any) {
        this.loop = [mode, repeat];
        return this;
      },
      play() {
        this.played = true;
        return this;
      },
    };
    this.actions.push(action);
    return action;
  }
  update(delta: number) {
    this.updated += delta;
  }
  stopAllAction() {
    this.stopped = true;
  }
  uncacheRoot(root: any) {
    this.uncached = root;
  }
}

export class PMREMGenerator {
  disposed = false;
  constructor(public renderer: any) {
    threeState.pmrem.push(this);
  }
  fromScene() {
    if (threeState.envError) throw new Error('PMREM indisponible');
    return {
      texture: { isTexture: true, disposed: false, dispose() { this.disposed = true; } },
      disposed: false,
      dispose() { this.disposed = true; },
    };
  }
  dispose() {
    this.disposed = true;
  }
}

export class WebGLRenderer {
  domElement: any;
  context: any;
  rendered = 0;
  lastScene: any = null;
  lastCamera: any = null;
  disposed = false;
  localClippingEnabled = false;
  size: any = null;
  constructor(options: any = {}) {
    this.domElement = options.canvas;
    this.context = threeState.webglContext;
    threeState.renderers.push(this);
  }
  getContext() {
    return this.context;
  }
  setPixelRatio() {}
  setSize(width: number, height: number) {
    this.size = [width, height];
  }
  setClearColor() {}
  render(scene: any, camera: any) {
    this.rendered += 1;
    this.lastScene = scene;
    this.lastCamera = camera;
  }
  dispose() {
    this.disposed = true;
  }
}

export class WebGPURenderer {
  domElement: any;
  backend: any;
  rendered = 0;
  lastScene: any = null;
  lastCamera: any = null;
  disposed = false;
  localClippingEnabled = false;
  size: any = null;
  constructor(options: any = {}) {
    this.domElement = options.canvas;
    this.backend = { isWebGPUBackend: threeState.gpuBackend === 'webgpu' };
    threeState.webgpuRenderers.push(this);
  }
  async init() {
    if (threeState.webgpuInitError) throw new Error('WebGPU indisponible');
  }
  getContext() {
    return threeState.webglContext;
  }
  setPixelRatio() {}
  setSize(width: number, height: number) {
    this.size = [width, height];
  }
  setClearColor() {}
  render(scene: any, camera: any) {
    this.rendered += 1;
    this.lastScene = scene;
    this.lastCamera = camera;
  }
  dispose() {
    this.disposed = true;
  }
}

export class OrbitControlsMock {
  target = new Vector3();
  enableDamping = true;
  minZoom = 0.2;
  maxZoom = 30;
  updates = 0;
  disposed = false;
  constructor(public camera: any, public domElement: any) {
    threeState.controls.push(this);
  }
  update() {
    this.updates += 1;
  }
  dispose() {
    this.disposed = true;
  }
}

export class ViewHelperMock {
  animating = true;
  disposed = false;
  constructor(public camera: any, public domElement: any) {
    threeState.viewHelpers.push(this);
  }
  setLabels() {}
  setLabelStyle() {}
  handleClick() {
    return threeState.viewHelperClick;
  }
  update() {}
  render() {}
  dispose() {
    this.disposed = true;
  }
}

export class CSS2DRendererMock {
  domElement: any;
  size: any = null;
  rendered = 0;
  constructor() {
    this.domElement = document.createElement('div');
    threeState.css2d.push(this);
  }
  setSize(width: number, height: number) {
    this.size = [width, height];
  }
  render() {
    this.rendered += 1;
  }
}

export class CSS2DObjectMock extends Object3D {
  isCSS2DObject = true;
  center = new Vector2(0.5, 0.5);
  constructor(public element: any) {
    super();
  }
}

export class RoomEnvironmentMock {
  disposed = false;
  constructor() {
    threeState.rooms.push(this);
  }
  dispose() {
    this.disposed = true;
  }
}

export class EffectComposerMock {
  passes: any[] = [];
  size: any = null;
  disposed = false;
  rendered = 0;
  constructor(public renderer: any) {
    if (threeState.postError) throw new Error('Post-traitement indisponible');
    threeState.composers.push(this);
  }
  setPixelRatio() {}
  setSize(width: number, height: number) {
    this.size = [width, height];
  }
  addPass(pass: any) {
    this.passes.push(pass);
  }
  render() {
    this.rendered += 1;
  }
  dispose() {
    this.disposed = true;
  }
}

export class RenderPassMock {
  constructor(public scene: any, public camera: any) {}
}

export class OutlinePassMock {
  selectedObjects: any[] = [];
  edgeStrength = 0;
  edgeGlow = 0;
  edgeThickness = 0;
  pulsePeriod = 0;
  visibleEdgeColor = new Color();
  hiddenEdgeColor = new Color();
  disposed = false;
  constructor(public size: any, public scene: any, public camera: any) {
    threeState.outlinePasses.push(this);
  }
  dispose() {
    this.disposed = true;
  }
}

export class OutputPassMock {
  disposed = false;
  dispose() {
    this.disposed = true;
  }
}

export function makeViewerSource(options: { animations?: boolean } = {}) {
  const root = new Object3D();
  root.name = 'assemblage';
  root.userData.box = { min: [-0.5, -1, -0.5], max: [0.5, 1, 0.5] };
  const base = new Mesh(new BoxGeometry(), new MeshStandardMaterial({ color: 0x22d3ee }));
  base.name = 'base';
  base.userData.box = { min: [-0.5, -1, -0.5], max: [0.5, 0, 0.5] };
  const top = new Mesh(new BoxGeometry(), new MeshBasicMaterial({ color: 0x94a3b8 }));
  top.name = 'top';
  top.userData.box = { min: [-0.5, 0, -0.5], max: [0.5, 1, 0.5] };
  root.add(base);
  root.add(top);
  return {
    root,
    base,
    top,
    animations: options.animations ? [{ name: 'balance' }] : [],
    format: 'glb' as const,
    warnings: ['Avertissement de test.'],
  };
}

export function resetThreeState(): void {
  threeState.source = makeViewerSource();
  threeState.sourceError = null;
  for (const key of [
    'renderers', 'controls', 'viewHelpers', 'css2d', 'composers', 'outlinePasses',
    'mixers', 'pmrem', 'webgpuRenderers', 'rooms', 'resizeObservers', 'rayHits',
  ]) {
    threeState[key].length = 0;
  }
  threeState.webglContext = { createVertexArray() {} };
  threeState.gpuBackend = 'webgpu';
  threeState.webgpuInitError = false;
  threeState.postError = false;
  threeState.envError = false;
  threeState.haloError = false;
  threeState.viewHelperClick = false;
}

export const threeMock = {
  Vector2,
  Vector3,
  Color,
  Spherical,
  Object3D,
  Scene,
  BufferGeometry,
  BoxGeometry,
  EdgesGeometry,
  MeshStandardMaterial,
  MeshBasicMaterial,
  LineBasicMaterial,
  Mesh,
  InstancedMesh,
  Line,
  LineSegments,
  GridHelper,
  HemisphereLight,
  DirectionalLight,
  OrthographicCamera,
  PerspectiveCamera,
  Box3,
  Plane,
  Raycaster,
  Clock,
  AnimationMixer,
  PMREMGenerator,
  WebGLRenderer,
  MathUtils: {
    clamp(value: number, min: number, max: number) {
      return Math.max(min, Math.min(max, value));
    },
  },
  ACESFilmicToneMapping: 4,
  LoopRepeat: 2201,
  BackSide: 1,
};

export const webgpuMock = {
  WebGPURenderer,
  PMREMGenerator,
  MeshBasicNodeMaterial,
};

export const tslMock = {
  color(value: any) {
    return { value };
  },
};

export async function loadModelSourceMock() {
  if (threeState.sourceError) throw threeState.sourceError;
  return threeState.source;
}
