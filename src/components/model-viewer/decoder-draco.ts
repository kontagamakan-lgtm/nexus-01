/**
 * Décodeur Draco embarqué dans le build local : aucun téléchargement réseau.
 * Ce module n’est chargé que si un GLB utilise KHR_draco_mesh_compression.
 */
import { dataUrlToArrayBuffer } from '../../lib/model-viewer';
import dracoWrapper from 'three/examples/jsm/libs/draco/gltf/draco_wasm_wrapper.js?raw';
import dracoWasmUrl from 'three/examples/jsm/libs/draco/gltf/draco_decoder.wasm?inline';

const DRACO_MAX_BYTES = 8 * 1024 * 1024;

export interface DracoAssets {
  js: string;
  wasm: ArrayBuffer;
}

export function getDracoAssets(): DracoAssets {
  return { js: dracoWrapper, wasm: dataUrlToArrayBuffer(dracoWasmUrl, DRACO_MAX_BYTES) };
}
