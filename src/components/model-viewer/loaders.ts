import * as THREE from 'three';
import type { AnimationClip, Object3D, WebGLRenderer } from 'three';
import type { WebGPURenderer } from 'three/webgpu';
import {
  dataUrlToArrayBuffer,
  inspectGlb,
  MAX_MODEL_FILE_BYTES,
  MAX_STUDIO_MODEL_BYTES,
  prepareGlbForLocalViewer,
  type ModelFormat,
  type ViewerSourceInput,
} from '../../lib/model-viewer';

export type RendererLike = WebGLRenderer | WebGPURenderer;

export interface LoadedModel {
  root: Object3D;
  animations: AnimationClip[];
  format: ModelFormat;
  warnings: string[];
}

export class ExternalResourceError extends Error {
  constructor(url: string) {
    super(`Ressource externe refusée par le visualiseur local : ${url.slice(0, 80)}`);
    this.name = 'ExternalResourceError';
  }
}

/** LoadingManager local : seules les ressources intégrées (data: et blob:) sont tolérées. */
export function createLocalLoadingManager(): THREE.LoadingManager {
  const manager = new THREE.LoadingManager();
  manager.setURLModifier((url) => {
    if (/^(data:|blob:)/i.test(url)) return url;
    throw new ExternalResourceError(url);
  });
  return manager;
}

function sourceBuffer(source: ViewerSourceInput): ArrayBuffer {
  let buffer: ArrayBuffer;
  if (source.buffer) {
    buffer = source.buffer;
  } else if (source.dataUrl) {
    const max = /^data:model\/gltf-binary;/i.test(source.dataUrl) ? MAX_STUDIO_MODEL_BYTES : MAX_MODEL_FILE_BYTES;
    buffer = dataUrlToArrayBuffer(source.dataUrl, max);
  } else {
    throw new Error('Aucune donnée 3D à afficher.');
  }
  if (buffer.byteLength <= 0) throw new Error('Le fichier 3D est vide.');
  if (buffer.byteLength > MAX_MODEL_FILE_BYTES) {
    throw new Error(`Fichier trop volumineux : ${Math.round(MAX_MODEL_FILE_BYTES / (1024 * 1024))} Mo maximum.`);
  }
  return buffer;
}

function hasRenderableMesh(root: Object3D): boolean {
  let found = false;
  root.traverse((child) => {
    if (found) return;
    const mesh = child as THREE.Mesh;
    if (mesh.isMesh && mesh.geometry?.attributes?.position?.count > 0) found = true;
  });
  return found;
}

function makeNeutralMaterial(): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.62, metalness: 0.08 });
}

function applyNeutralMaterial(root: Object3D, material: THREE.Material): void {
  root.traverse((child) => {
    const mesh = child as THREE.Mesh;
    if (mesh.isMesh) mesh.material = material;
  });
}

function modelError(format: string, err: unknown): Error {
  const message = err instanceof Error ? err.message : String(err || '');
  if (/URI externe|trop volumineux|invalide|illisible|aucun maillage|refusée|vide/i.test(message)) {
    return new Error(message);
  }
  const suffix = message.trim() ? ` : ${message.trim().slice(0, 180)}` : '';
  return new Error(`Lecture ${format} impossible${suffix}.`);
}

interface DracoInternals {
  _loadLibrary(url: string, responseType: string): Promise<unknown>;
}

interface Ktx2Internals {
  transcoderPending: Promise<void> | null;
  transcoderBinary: ArrayBuffer | null;
  workerSourceURL: string;
  workerPool: { setWorkerCreator(fn: () => Worker): void; dispose(): void };
  workerConfig: unknown;
  init(): Promise<void>;
}

interface Ktx2Statics {
  BasisWorker: { toString(): string };
  EngineFormat: unknown;
  EngineType: unknown;
  TranscoderFormat: unknown;
  BasisFormat: unknown;
}

async function createLocalDracoLoader(manager: THREE.LoadingManager): Promise<{ loader: import('three/examples/jsm/loaders/DRACOLoader.js').DRACOLoader; dispose: () => void }> {
  const [{ DRACOLoader }, assetsModule] = await Promise.all([
    import('three/examples/jsm/loaders/DRACOLoader.js'),
    import('./decoder-draco'),
  ]);
  const assets = assetsModule.getDracoAssets();
  const loader = new DRACOLoader(manager);
  loader.setDecoderPath('local://draco/');
  loader.setWorkerLimit(2);
  const internal = loader as unknown as DracoInternals;
  internal._loadLibrary = (url: string, responseType: string) => {
    if (/\.wasm$/i.test(url) || responseType === 'arraybuffer') return Promise.resolve(assets.wasm.slice(0));
    return Promise.resolve(assets.js);
  };
  return { loader, dispose: () => loader.dispose() };
}

async function createLocalKtx2Loader(
  manager: THREE.LoadingManager,
  renderer: RendererLike,
): Promise<{ loader: import('three/examples/jsm/loaders/KTX2Loader.js').KTX2Loader; dispose: () => void }> {
  const [{ KTX2Loader }, assetsModule] = await Promise.all([
    import('three/examples/jsm/loaders/KTX2Loader.js'),
    import('./decoder-ktx2'),
  ]);
  const assets = assetsModule.getKtx2Assets();
  const loader = new KTX2Loader(manager);
  loader.setWorkerLimit(2);
  loader.detectSupport(renderer);
  const internal = loader as unknown as Ktx2Internals;
  const statics = KTX2Loader as unknown as Ktx2Statics;
  internal.init = () => {
    if (!internal.transcoderPending) {
      const workerBody = statics.BasisWorker.toString();
      const body = [
        '/* constants */',
        `let _EngineFormat = ${JSON.stringify(statics.EngineFormat)}`,
        `let _EngineType = ${JSON.stringify(statics.EngineType)}`,
        `let _TranscoderFormat = ${JSON.stringify(statics.TranscoderFormat)}`,
        `let _BasisFormat = ${JSON.stringify(statics.BasisFormat)}`,
        '/* basis_transcoder.js */',
        assets.js,
        '/* worker */',
        workerBody.substring(workerBody.indexOf('{') + 1, workerBody.lastIndexOf('}')),
      ].join('\n');
      internal.workerSourceURL = URL.createObjectURL(new Blob([body], { type: 'text/javascript' }));
      internal.transcoderBinary = assets.wasm.slice(0);
      internal.workerPool.setWorkerCreator(() => {
        const worker = new Worker(internal.workerSourceURL);
        const binary = internal.transcoderBinary ? internal.transcoderBinary.slice(0) : new ArrayBuffer(0);
        worker.postMessage({ type: 'init', config: internal.workerConfig, transcoderBinary: binary }, [binary]);
        return worker;
      });
      internal.transcoderPending = Promise.resolve();
    }
    return internal.transcoderPending;
  };
  const dispose = () => {
    try {
      internal.workerPool.dispose();
    } catch {
      // Pool déjà libéré.
    }
    if (internal.workerSourceURL) {
      try {
        URL.revokeObjectURL(internal.workerSourceURL);
      } catch {
        // URL déjà révoquée.
      }
    }
  };
  return { loader, dispose };
}

async function loadGlb(source: ViewerSourceInput, renderer: RendererLike, manager: THREE.LoadingManager): Promise<LoadedModel> {
  const buffer = sourceBuffer(source);
  const inspection = inspectGlb(buffer);
  const prepared = prepareGlbForLocalViewer(buffer);
  const warnings: string[] = [];
  const disposers: (() => void)[] = [];
  if (prepared.convertedTextures > 0) {
    warnings.push(`Textures GLB converties en data URL locale (${prepared.convertedTextures}).`);
  }
  if (prepared.skippedTextures > 0) {
    warnings.push(`Textures GLB ignorées (${prepared.skippedTextures}) : géométrie et couleurs seules.`);
  }
  try {
    const { GLTFLoader } = await import('three/examples/jsm/loaders/GLTFLoader.js');
    const loader = new GLTFLoader(manager);
    // TextureLoader HTMLImageElement : les textures data: passent par img-src 'self' data:,
    // sans requête fetch ni URL blob: d’image.
    loader.register((parser) => {
      (parser as unknown as { textureLoader: THREE.TextureLoader }).textureLoader = new THREE.TextureLoader(manager);
      return { name: 'nexus_local_textures' };
    });
    const extensions = new Set([...inspection.extensions, ...inspection.requiredExtensions]);
    if (extensions.has('KHR_draco_mesh_compression')) {
      const draco = await createLocalDracoLoader(manager);
      disposers.push(draco.dispose);
      loader.setDRACOLoader(draco.loader);
      warnings.push('Décodeur Draco local utilisé.');
    }
    if (extensions.has('KHR_texture_basisu')) {
      const ktx2 = await createLocalKtx2Loader(manager, renderer);
      disposers.push(ktx2.dispose);
      loader.setKTX2Loader(ktx2.loader);
      warnings.push('Décodeur KTX2 Basis local utilisé.');
    }
    if (extensions.has('EXT_meshopt_compression')) {
      const { MeshoptDecoder } = await import('three/examples/jsm/libs/meshopt_decoder.module.js');
      const ready = (MeshoptDecoder as unknown as { ready?: Promise<unknown> }).ready;
      if (ready) await ready;
      loader.setMeshoptDecoder(MeshoptDecoder);
      warnings.push('Décodeur Meshopt local utilisé.');
    }
    const gltf = await loader.parseAsync(prepared.buffer, '');
    const root = gltf.scene || (gltf.scenes && gltf.scenes[0]);
    if (!root || !hasRenderableMesh(root)) throw new Error('Le fichier GLB ne contient aucun maillage affichable.');
    return { root, animations: gltf.animations || [], format: 'glb', warnings };
  } catch (err) {
    throw modelError('GLB', err);
  } finally {
    for (const dispose of disposers.reverse()) {
      try {
        dispose();
      } catch {
        // Nettoyage au mieux.
      }
    }
  }
}

async function loadStl(source: ViewerSourceInput, manager: THREE.LoadingManager): Promise<LoadedModel> {
  const buffer = sourceBuffer(source);
  try {
    const { STLLoader } = await import('three/examples/jsm/loaders/STLLoader.js');
    const geometry = new STLLoader(manager).parse(buffer);
    if (!geometry.attributes.position || geometry.attributes.position.count === 0) {
      throw new Error('Le fichier STL ne contient aucun maillage affichable.');
    }
    if (!geometry.attributes.normal) geometry.computeVertexNormals();
    const mesh = new THREE.Mesh(geometry, makeNeutralMaterial());
    mesh.name = source.name.replace(/\.[^.]+$/, '') || 'Pièce STL';
    return {
      root: mesh,
      animations: [],
      format: 'stl',
      warnings: ['STL : géométrie seule, couleur neutre sans unité. L’unité vient de Sculta.'],
    };
  } catch (err) {
    throw modelError('STL', err);
  }
}

async function loadObj(source: ViewerSourceInput, manager: THREE.LoadingManager): Promise<LoadedModel> {
  const buffer = sourceBuffer(source);
  try {
    const text = new TextDecoder('utf-8').decode(new Uint8Array(buffer));
    const { OBJLoader } = await import('three/examples/jsm/loaders/OBJLoader.js');
    const root = new OBJLoader(manager).parse(text);
    if (!hasRenderableMesh(root)) throw new Error('Le fichier OBJ ne contient aucun maillage affichable.');
    applyNeutralMaterial(root, makeNeutralMaterial());
    root.name = source.name.replace(/\.[^.]+$/, '') || 'Pièce OBJ';
    return {
      root,
      animations: [],
      format: 'obj',
      warnings: ['OBJ : groupes de pièces conservés, fichiers MTL non chargés, couleurs neutres.'],
    };
  } catch (err) {
    throw modelError('OBJ', err);
  }
}

async function loadThreeMf(source: ViewerSourceInput, manager: THREE.LoadingManager): Promise<LoadedModel> {
  const buffer = sourceBuffer(source);
  try {
    const { ThreeMFLoader } = await import('three/examples/jsm/loaders/3MFLoader.js');
    const root = new ThreeMFLoader(manager).parse(buffer);
    if (!hasRenderableMesh(root)) throw new Error('Le fichier 3MF ne contient aucun maillage affichable.');
    return {
      root,
      animations: [],
      format: '3mf',
      warnings: ['3MF : géométrie et couleurs de base. L’aperçu PNG Sculta reste la référence.'],
    };
  } catch (err) {
    throw modelError('3MF', err);
  }
}

export async function loadModelSource(source: ViewerSourceInput, renderer: RendererLike): Promise<LoadedModel> {
  const manager = createLocalLoadingManager();
  if (source.format === 'glb') return loadGlb(source, renderer, manager);
  if (source.format === 'stl') return loadStl(source, manager);
  if (source.format === 'obj') return loadObj(source, manager);
  if (source.format === '3mf') return loadThreeMf(source, manager);
  throw new Error('Format 3D non pris en charge.');
}
