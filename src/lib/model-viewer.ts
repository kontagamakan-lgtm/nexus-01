/**
 * Aides pures du visualiseur 3D local : formats, lecture GLB bornée, textes
 * d'aide et mise en forme des mesures déjà calculées par Sculta.
 * Aucun volume ni aucune étanchéité ne sont calculés ici.
 */

export type ModelFormat = 'glb' | 'stl' | 'obj' | '3mf';

export const MODEL_FORMATS: ModelFormat[] = ['glb', 'stl', 'obj', '3mf'];
export const MODEL_FILE_ACCEPT = '.glb,.stl,.obj,.3mf';
export const MAX_MODEL_FILE_BYTES = 16 * 1024 * 1024;
export const MAX_STUDIO_MODEL_BYTES = 8 * 1024 * 1024;

export interface ViewerSourceInput {
  name: string;
  format: ModelFormat;
  dataUrl?: string;
  buffer?: ArrayBuffer;
}

export interface ViewerPartDisplay {
  name: string;
  watertight: boolean | null;
  defect: string;
  measure: string;
  volume: string;
  size: string;
}

export interface GlbInspection {
  version: number;
  extensions: string[];
  requiredExtensions: string[];
  animationCount: number;
  meshCount: number;
  nodeNames: string[];
}

const GLB_MAGIC = 0x46546c67;
const GLB_JSON_CHUNK = 0x4e4f534a;
const GLB_BIN_CHUNK = 0x004e4942;
const RASTER_IMAGE_MIMES = new Set(['image/png', 'image/jpeg', 'image/webp', 'image/avif', 'image/gif', 'image/bmp']);

export function detectModelFormat(name: string): ModelFormat | null {
  const clean = String(name || '').trim().toLowerCase().split(/[?#]/)[0];
  const match = /\.(glb|stl|obj|3mf)$/.exec(clean);
  return match ? (match[1] as ModelFormat) : null;
}

export function modelFormatLabel(format: ModelFormat): string {
  return format.toUpperCase();
}

export function modelFormatNote(format: ModelFormat | null): string {
  if (format === 'glb') return 'GLB : géométrie, couleurs des matériaux et noms de pièces. Textures embarquées converties en data URL locale. Les URI externes sont refusées.';
  if (format === 'stl') return 'STL : géométrie seule, sans couleur ni unité. L’unité affichée vient de Sculta.';
  if (format === 'obj') return 'OBJ : groupes de pièces, fichiers MTL non chargés, couleurs neutres.';
  if (format === '3mf') return '3MF : géométrie et couleurs de base. L’aperçu PNG Sculta reste la référence.';
  return 'Formats acceptés : .glb, .stl, .obj et .3mf, lus localement sans réseau.';
}

export function validateLocalFile(file: { name: string; size: number }): { format: ModelFormat | null; error: string } {
  const format = detectModelFormat(file.name);
  if (!format) {
    return { format: null, error: 'Format non pris en charge. Choisissez un fichier .glb, .stl, .obj ou .3mf.' };
  }
  if (file.size <= 0) return { format, error: 'Le fichier choisi est vide.' };
  if (file.size > MAX_MODEL_FILE_BYTES) {
    return { format, error: `Fichier trop volumineux : ${Math.round(MAX_MODEL_FILE_BYTES / (1024 * 1024))} Mo maximum.` };
  }
  return { format, error: '' };
}

export async function readLocalModelFile(file: File): Promise<ViewerSourceInput> {
  const check = validateLocalFile(file);
  if (check.error || !check.format) throw new Error(check.error || 'Fichier 3D invalide.');
  const buffer = await file.arrayBuffer();
  if (buffer.byteLength > MAX_MODEL_FILE_BYTES) {
    throw new Error(`Fichier trop volumineux : ${Math.round(MAX_MODEL_FILE_BYTES / (1024 * 1024))} Mo maximum.`);
  }
  return { name: file.name, format: check.format, buffer };
}

export function dataUrlToArrayBuffer(dataUrl: string, maxBytes = MAX_MODEL_FILE_BYTES): ArrayBuffer {
  if (typeof dataUrl !== 'string' || !dataUrl.startsWith('data:')) {
    throw new Error('Données 3D locales invalides.');
  }
  const comma = dataUrl.indexOf(',');
  const header = comma >= 0 ? dataUrl.slice(0, comma) : '';
  if (comma < 0 || !header.includes(';base64')) {
    throw new Error('Données 3D locales invalides (base64 attendu).');
  }
  const base64 = dataUrl.slice(comma + 1).replace(/\s+/g, '');
  const padding = base64.endsWith('==') ? 2 : base64.endsWith('=') ? 1 : 0;
  const estimated = Math.floor((base64.length * 3) / 4) - padding;
  if (estimated > maxBytes) {
    throw new Error(`Modèle 3D trop volumineux : ${Math.round(maxBytes / (1024 * 1024))} Mo maximum.`);
  }
  let binary: string;
  try {
    binary = atob(base64);
  } catch {
    throw new Error('Modèle 3D local illisible (base64 invalide).');
  }
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  if (bytes.byteLength > maxBytes) {
    throw new Error(`Modèle 3D trop volumineux : ${Math.round(maxBytes / (1024 * 1024))} Mo maximum.`);
  }
  return bytes.buffer;
}

function collectExternalUris(value: unknown, found: string[], depth = 0): void {
  if (depth > 40 || !value || typeof value !== 'object') return;
  if (Array.isArray(value)) {
    for (const item of value) collectExternalUris(item, found, depth + 1);
    return;
  }
  for (const [key, entry] of Object.entries(value as Record<string, unknown>)) {
    if (key === 'uri' && typeof entry === 'string') {
      if (!/^(data:|blob:)/i.test(entry)) found.push(entry);
    } else {
      collectExternalUris(entry, found, depth + 1);
    }
  }
}

export function inspectGlb(buffer: ArrayBuffer): GlbInspection {
  if (buffer.byteLength < 20) throw new Error('Fichier GLB invalide ou tronqué.');
  const view = new DataView(buffer);
  if (view.getUint32(0, true) !== GLB_MAGIC) throw new Error('Fichier GLB invalide (signature glTF absente).');
  const version = view.getUint32(4, true);
  if (version !== 2) throw new Error('Version GLB non prise en charge (glTF 2 attendu).');
  const total = view.getUint32(8, true);
  if (total < 20 || total > buffer.byteLength) throw new Error('En-tête GLB incohérent.');
  const jsonLength = view.getUint32(12, true);
  const jsonType = view.getUint32(16, true);
  if (jsonType !== GLB_JSON_CHUNK || jsonLength === 0 || 20 + jsonLength > total) {
    throw new Error('Chunk JSON du GLB invalide.');
  }
  let json: unknown;
  try {
    const text = new TextDecoder('utf-8')
      .decode(new Uint8Array(buffer, 20, jsonLength))
      .replace(/\0+$/g, '')
      .trim();
    json = JSON.parse(text);
  } catch {
    throw new Error('Descripteur JSON du GLB illisible.');
  }
  if (!json || typeof json !== 'object' || Array.isArray(json)) throw new Error('Descripteur JSON du GLB invalide.');
  const root = json as Record<string, unknown>;
  const external: string[] = [];
  collectExternalUris(root, external);
  if (external.length > 0) {
    throw new Error(`URI externe refusée dans le GLB : ${external[0].slice(0, 80)}`);
  }
  const list = (value: unknown): string[] =>
    Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string') : [];
  const nodes = Array.isArray(root.nodes) ? root.nodes : [];
  const nodeNames = nodes
    .map((node) => (node && typeof node === 'object' ? (node as Record<string, unknown>).name : ''))
    .filter((name): name is string => typeof name === 'string' && name.trim() !== '')
    .map((name) => name.slice(0, 120));
  return {
    version,
    extensions: list(root.extensionsUsed),
    requiredExtensions: list(root.extensionsRequired),
    animationCount: Array.isArray(root.animations) ? root.animations.length : 0,
    meshCount: Array.isArray(root.meshes) ? root.meshes.length : 0,
    nodeNames,
  };
}

export interface GlbLocalPreparation {
  buffer: ArrayBuffer;
  imageCount: number;
  convertedTextures: number;
  skippedTextures: number;
}

function imageMime(bytes: Uint8Array, declared: unknown): string {
  if (typeof declared === 'string') {
    const clean = declared.trim().toLowerCase();
    const normalized = clean === 'image/jpg' ? 'image/jpeg' : clean;
    if (RASTER_IMAGE_MIMES.has(normalized)) return normalized;
  }
  if (bytes.length >= 8 && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) return 'image/png';
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return 'image/jpeg';
  if (
    bytes.length >= 12 && bytes[0] === 0x52 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x46
    && bytes[8] === 0x57 && bytes[9] === 0x45 && bytes[10] === 0x42 && bytes[11] === 0x50
  ) return 'image/webp';
  if (bytes.length >= 6 && bytes[0] === 0x47 && bytes[1] === 0x49 && bytes[2] === 0x46) return 'image/gif';
  if (bytes.length >= 2 && bytes[0] === 0x42 && bytes[1] === 0x4d) return 'image/bmp';
  return '';
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  const chunk = 0x8000;
  for (let offset = 0; offset < bytes.length; offset += chunk) {
    binary += String.fromCharCode(...bytes.subarray(offset, offset + chunk));
  }
  return btoa(binary);
}

function textureSourceIndex(texture: Record<string, unknown>): number | null {
  const extensions = texture.extensions && typeof texture.extensions === 'object' && !Array.isArray(texture.extensions)
    ? (texture.extensions as Record<string, unknown>)
    : {};
  for (const key of ['KHR_texture_basisu', 'EXT_texture_webp', 'EXT_texture_avif']) {
    const entry = extensions[key];
    if (entry && typeof entry === 'object' && !Array.isArray(entry)) {
      const source = (entry as Record<string, unknown>).source;
      if (Number.isInteger(source)) return Number(source);
    }
  }
  const direct = texture.source;
  return Number.isInteger(direct) ? Number(direct) : null;
}

function pruneTextureReferences(value: unknown, validTextures: Set<number>, depth = 0): void {
  if (depth > 60 || !value || typeof value !== 'object') return;
  if (Array.isArray(value)) {
    for (const item of value) pruneTextureReferences(item, validTextures, depth + 1);
    return;
  }
  const object = value as Record<string, unknown>;
  for (const [key, entry] of Object.entries(object)) {
    if (key.endsWith('Texture') && entry && typeof entry === 'object' && !Array.isArray(entry)) {
      const index = (entry as Record<string, unknown>).index;
      if (Number.isInteger(index) && !validTextures.has(Number(index))) {
        delete object[key];
        continue;
      }
    }
    pruneTextureReferences(entry, validTextures, depth + 1);
  }
}

/**
 * Convertit les images GLB embarquées en data URL locale (sans blob:) et retire
 * les références aux textures non lisibles. La géométrie et les couleurs restent intactes.
 */
export function prepareGlbForLocalViewer(buffer: ArrayBuffer): GlbLocalPreparation {
  inspectGlb(buffer);
  const view = new DataView(buffer);
  const total = view.getUint32(8, true);
  const chunks: { type: number; data: Uint8Array }[] = [];
  let offset = 12;
  while (offset + 8 <= total) {
    const length = view.getUint32(offset, true);
    const type = view.getUint32(offset + 4, true);
    if (offset + 8 + length > total) throw new Error('Chunk GLB invalide.');
    chunks.push({ type, data: new Uint8Array(buffer, offset + 8, length) });
    offset += 8 + length;
  }
  const jsonChunk = chunks.find((chunk) => chunk.type === GLB_JSON_CHUNK);
  if (!jsonChunk) throw new Error('Chunk JSON du GLB invalide.');
  const root = JSON.parse(
    new TextDecoder('utf-8').decode(jsonChunk.data).replace(/\0+$/g, '').trim(),
  ) as Record<string, unknown>;
  const images = Array.isArray(root.images) ? root.images : [];
  const imageCount = images.length;
  if (imageCount === 0) return { buffer, imageCount: 0, convertedTextures: 0, skippedTextures: 0 };
  const bin = chunks.find((chunk) => chunk.type === GLB_BIN_CHUNK)?.data;
  const bufferViews = Array.isArray(root.bufferViews) ? root.bufferViews : [];
  const validImages = new Set<number>();
  let convertedTextures = 0;
  let skippedTextures = 0;
  images.forEach((entry, index) => {
    if (!entry || typeof entry !== 'object' || Array.isArray(entry)) {
      skippedTextures += 1;
      return;
    }
    const image = entry as Record<string, unknown>;
    if (typeof image.uri === 'string' && /^data:image\/(?:png|jpe?g|webp|avif|gif|bmp);base64,/i.test(image.uri)) {
      validImages.add(index);
      return;
    }
    if (Number.isInteger(image.bufferView) && bin) {
      const viewDef = bufferViews[Number(image.bufferView)];
      if (viewDef && typeof viewDef === 'object' && !Array.isArray(viewDef)) {
        const def = viewDef as Record<string, unknown>;
        const byteOffset = Number.isInteger(def.byteOffset) ? Number(def.byteOffset) : 0;
        const byteLength = Number.isInteger(def.byteLength) ? Number(def.byteLength) : 0;
        if (byteOffset >= 0 && byteLength > 0 && byteOffset + byteLength <= bin.byteLength) {
          const bytes = bin.subarray(byteOffset, byteOffset + byteLength);
          if (typeof image.mimeType === 'string' && /^image\/ktx2$/i.test(image.mimeType.trim())) {
            validImages.add(index);
            return;
          }
          const mime = imageMime(bytes, image.mimeType);
          if (mime) {
            image.uri = `data:${mime};base64,${bytesToBase64(bytes)}`;
            delete image.bufferView;
            delete image.mimeType;
            validImages.add(index);
            convertedTextures += 1;
            return;
          }
        }
      }
    }
    delete image.uri;
    delete image.bufferView;
    skippedTextures += 1;
  });
  if (convertedTextures === 0 && skippedTextures === 0) {
    return { buffer, imageCount, convertedTextures: 0, skippedTextures: 0 };
  }
  const textures = Array.isArray(root.textures) ? root.textures : [];
  const validTextures = new Set<number>();
  textures.forEach((entry, index) => {
    if (!entry || typeof entry !== 'object' || Array.isArray(entry)) return;
    const source = textureSourceIndex(entry as Record<string, unknown>);
    if (source !== null && validImages.has(source)) validTextures.add(index);
  });
  pruneTextureReferences(root, validTextures);
  const jsonRaw = new TextEncoder().encode(JSON.stringify(root));
  const jsonPadded = new Uint8Array((jsonRaw.length + 3) & ~3);
  jsonPadded.fill(0x20);
  jsonPadded.set(jsonRaw);
  const otherChunks = chunks.filter((chunk) => chunk.type !== GLB_JSON_CHUNK);
  const extra = otherChunks.reduce((sum, chunk) => sum + 8 + chunk.data.byteLength, 0);
  const newTotal = 12 + 8 + jsonPadded.byteLength + extra;
  const out = new ArrayBuffer(newTotal);
  const outBytes = new Uint8Array(out);
  const outView = new DataView(out);
  outView.setUint32(0, GLB_MAGIC, true);
  outView.setUint32(4, 2, true);
  outView.setUint32(8, newTotal, true);
  outView.setUint32(12, jsonPadded.byteLength, true);
  outView.setUint32(16, GLB_JSON_CHUNK, true);
  outBytes.set(jsonPadded, 20);
  let cursor = 20 + jsonPadded.byteLength;
  for (const chunk of otherChunks) {
    outView.setUint32(cursor, chunk.data.byteLength, true);
    outView.setUint32(cursor + 4, chunk.type, true);
    outBytes.set(chunk.data, cursor + 8);
    cursor += 8 + chunk.data.byteLength;
  }
  return { buffer: out, imageCount, convertedTextures, skippedTextures };
}

export function formatPartNumber(value: unknown): string {
  if (typeof value === 'number' && Number.isFinite(value)) {
    return Number.isInteger(value) ? String(value) : value.toFixed(3).replace(/0+$/, '').replace(/\.$/, '');
  }
  if (Array.isArray(value)) return value.map((item) => formatPartNumber(item)).join(' × ');
  if (value === null || value === undefined || value === '') return '-';
  return String(value);
}

function partObject(part: Record<string, unknown> | undefined): Record<string, unknown> {
  return part && typeof part === 'object' && !Array.isArray(part) ? part : {};
}

function numeric(value: unknown): number | null {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  return null;
}

export function describePartDefect(part: Record<string, unknown> | undefined): string {
  if (!part || typeof part !== 'object' || Array.isArray(part)) return 'Défaut : non fourni par Sculta';
  const issues: string[] = [];
  if (part.watertight === false) issues.push('non étanche');
  for (const [key, label] of [
    ['non_manifold_edges', 'arête(s) non-manifold'],
    ['boundary_edges', 'arête(s) de bord'],
    ['degenerate_faces', 'face(s) dégénérée(s)'],
    ['nan_verts', 'sommet(s) invalide(s)'],
  ] as const) {
    const count = numeric(part[key]);
    if (count !== null && count > 0) issues.push(`${formatPartNumber(count)} ${label}`);
  }
  if (issues.length > 0) return `Défaut : ${issues.join(', ')}`;
  if (part.watertight === true) return 'Défaut : aucun (étanche)';
  return 'Défaut : non signalé par Sculta';
}

export function describePartMeasure(part: Record<string, unknown> | undefined, unit = 'mm'): string {
  const source = partObject(part);
  const chunks: string[] = [];
  const size = Array.isArray(source.size) ? source.size.filter((item) => numeric(item) !== null) : [];
  if (size.length > 0) chunks.push(`Taille ${size.map((item) => formatPartNumber(item)).join(' × ')} ${unit}`.trim());
  const volume = numeric(source.volume) ?? numeric(source.signed_volume);
  if (volume !== null) chunks.push(`Volume ${formatPartNumber(volume)} ${unit}³`.trim());
  const area = numeric(source.surface_area);
  if (area !== null) chunks.push(`Surface ${formatPartNumber(area)} ${unit}²`.trim());
  return chunks.length > 0 ? `Mesure : ${chunks.join(' · ')}` : 'Mesure : non fournie par Sculta';
}

export function buildViewerParts(
  parts: Record<string, Record<string, unknown>> | undefined,
  unit = 'mm',
): ViewerPartDisplay[] {
  if (!parts || typeof parts !== 'object') return [];
  return Object.entries(parts).map(([name, part]) => {
    const source = partObject(part);
    const sizeList = Array.isArray(source.size) ? source.size.filter((item) => numeric(item) !== null) : [];
    const volume = numeric(source.volume) ?? numeric(source.signed_volume);
    return {
      name,
      watertight: source.watertight === true ? true : source.watertight === false ? false : null,
      defect: describePartDefect(source),
      measure: describePartMeasure(source, unit),
      volume: volume !== null ? `${formatPartNumber(volume)} ${unit}³` : '-',
      size: sizeList.length > 0 ? `${sizeList.map((item) => formatPartNumber(item)).join(' × ')} ${unit}` : '-',
    };
  });
}

export function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return true;
  try {
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches === true;
  } catch {
    return true;
  }
}

/** Teste WebGL 2 sur un canevas jetable, sans toucher au canevas du visualiseur. */
export function supportsWebGL2(): boolean {
  if (typeof window === 'undefined' || typeof document === 'undefined') return false;
  try {
    if (typeof navigator !== 'undefined' && /jsdom/i.test(navigator.userAgent || '')) return false;
    const probe = document.createElement('canvas');
    const gl = probe.getContext('webgl2');
    if (!gl) return false;
    const lose = gl.getExtension('WEBGL_lose_context');
    if (lose) lose.loseContext();
    return true;
  } catch {
    return false;
  }
}
