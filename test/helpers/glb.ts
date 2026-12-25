/** Construit un GLB glTF 2 minimal pour les tests locaux. */
export function wrapGlb(json: Record<string, unknown>, bin: Buffer = Buffer.alloc(0)): ArrayBuffer {
  const jsonRaw = Buffer.from(JSON.stringify(json), 'utf8');
  const jsonChunk = Buffer.concat([jsonRaw, Buffer.alloc((4 - (jsonRaw.length % 4)) % 4, 0x20)]);
  const binChunk = Buffer.concat([bin, Buffer.alloc((4 - (bin.length % 4)) % 4)]);
  const total = 12 + 8 + jsonChunk.length + (bin.length > 0 ? 8 + binChunk.length : 0);
  const header = Buffer.alloc(12);
  header.write('glTF', 0, 'ascii');
  header.writeUInt32LE(2, 4);
  header.writeUInt32LE(total, 8);
  const jsonHeader = Buffer.alloc(8);
  jsonHeader.writeUInt32LE(jsonChunk.length, 0);
  jsonHeader.writeUInt32LE(0x4e4f534a, 4);
  const parts = [header, jsonHeader, jsonChunk];
  if (bin.length > 0) {
    const binHeader = Buffer.alloc(8);
    binHeader.writeUInt32LE(binChunk.length, 0);
    binHeader.writeUInt32LE(0x004e4942, 4);
    parts.push(binHeader, binChunk);
  }
  const out = Buffer.concat(parts);
  return out.buffer.slice(out.byteOffset, out.byteOffset + out.byteLength) as ArrayBuffer;
}

export function buildTriangleGlb(nodeName = 'piece'): ArrayBuffer {
  const positions = new Float32Array([0, 0, 0, 1, 0, 0, 0, 1, 0]);
  const indices = new Uint16Array([0, 1, 2]);
  const posBuf = Buffer.from(positions.buffer.slice(0));
  const idxBuf = Buffer.from(indices.buffer.slice(0));
  const idxOffset = posBuf.length;
  const binLength = idxOffset + idxBuf.length;
  const bin = Buffer.alloc(Math.ceil(binLength / 4) * 4);
  posBuf.copy(bin, 0);
  idxBuf.copy(bin, idxOffset);
  return wrapGlb(
    {
      asset: { version: '2.0', generator: 'nexus-test' },
      scene: 0,
      scenes: [{ nodes: [0] }],
      nodes: [{ mesh: 0, name: nodeName }],
      meshes: [{
        name: nodeName,
        primitives: [{ attributes: { POSITION: 0 }, indices: 1, material: 0, mode: 4 }],
      }],
      materials: [{
        name: 'matiere',
        pbrMetallicRoughness: { baseColorFactor: [0.1, 0.7, 0.9, 1], metallicFactor: 0.1, roughnessFactor: 0.6 },
      }],
      accessors: [
        { bufferView: 0, componentType: 5126, count: 3, type: 'VEC3', min: [0, 0, 0], max: [1, 1, 0] },
        { bufferView: 1, componentType: 5123, count: 3, type: 'SCALAR' },
      ],
      bufferViews: [
        { buffer: 0, byteOffset: 0, byteLength: posBuf.length, target: 34962 },
        { buffer: 0, byteOffset: idxOffset, byteLength: idxBuf.length, target: 34963 },
      ],
      buffers: [{ byteLength: bin.length }],
    },
    bin,
  );
}

const TINY_PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR4nGNQuvzuPwAF4QLj/AHgLgAAAABJRU5ErkJggg==',
  'base64',
);

/** GLB triangulaire avec une petite texture PNG embarquée et des coordonnées UV. */
export function buildTexturedGlb(nodeName = 'texture'): ArrayBuffer {
  const positions = new Float32Array([0, 0, 0, 1, 0, 0, 0, 1, 0]);
  const uvs = new Float32Array([0, 0, 1, 0, 0, 1]);
  const indices = new Uint16Array([0, 1, 2]);
  const posBuf = Buffer.from(positions.buffer.slice(0));
  const uvBuf = Buffer.from(uvs.buffer.slice(0));
  const idxBuf = Buffer.from(indices.buffer.slice(0));
  const uvOffset = posBuf.length;
  const idxOffset = uvOffset + uvBuf.length;
  const imageOffset = Math.ceil((idxOffset + idxBuf.length) / 4) * 4;
  const bin = Buffer.alloc(Math.ceil((imageOffset + TINY_PNG.length) / 4) * 4);
  posBuf.copy(bin, 0);
  uvBuf.copy(bin, uvOffset);
  idxBuf.copy(bin, idxOffset);
  TINY_PNG.copy(bin, imageOffset);
  return wrapGlb(
    {
      asset: { version: '2.0', generator: 'nexus-test' },
      scene: 0,
      scenes: [{ nodes: [0] }],
      nodes: [{ mesh: 0, name: nodeName }],
      meshes: [{
        name: nodeName,
        primitives: [{ attributes: { POSITION: 0, TEXCOORD_0: 1 }, indices: 2, material: 0, mode: 4 }],
      }],
      materials: [{
        name: 'matiere-texturee',
        pbrMetallicRoughness: {
          baseColorFactor: [0.1, 0.7, 0.9, 1],
          baseColorTexture: { index: 0 },
          metallicFactor: 0.1,
          roughnessFactor: 0.6,
        },
      }],
      textures: [{ source: 0 }],
      samplers: [{}],
      images: [{ bufferView: 3, mimeType: 'image/png', name: 'texture-locale' }],
      accessors: [
        { bufferView: 0, componentType: 5126, count: 3, type: 'VEC3', min: [0, 0, 0], max: [1, 1, 0] },
        { bufferView: 1, componentType: 5126, count: 3, type: 'VEC2' },
        { bufferView: 2, componentType: 5123, count: 3, type: 'SCALAR' },
      ],
      bufferViews: [
        { buffer: 0, byteOffset: 0, byteLength: posBuf.length, target: 34962 },
        { buffer: 0, byteOffset: uvOffset, byteLength: uvBuf.length, target: 34962 },
        { buffer: 0, byteOffset: idxOffset, byteLength: idxBuf.length, target: 34963 },
        { buffer: 0, byteOffset: imageOffset, byteLength: TINY_PNG.length },
      ],
      buffers: [{ byteLength: bin.length }],
    },
    bin,
  );
}

export function buildExternalUriGlb(): ArrayBuffer {
  return wrapGlb({
    asset: { version: '2.0' },
    buffers: [{ byteLength: 4, uri: 'https://exemple.test/modele.bin' }],
  });
}
