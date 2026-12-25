/**
 * Fausse CLI Sculta pour les tests unitaires et Electron.
 * Elle accepte les commandes utilisées par NEXUS-01 et écrit les fichiers demandés.
 */
const fs = require('node:fs');
const path = require('node:path');

const args = process.argv.slice(2);
const logFile = process.env.FAKE_SCULTA_LOG || '';
if (logFile) fs.appendFileSync(logFile, `${JSON.stringify(args)}\n`);

const HUGE_GLB_BYTES = 9 * 1024 * 1024;

function fail(message, code = 1) {
  process.stderr.write(`error: ${message}\n`);
  process.exit(code);
}

function readInput() {
  return new Promise((resolve) => {
    let data = '';
    process.stdin.setEncoding('utf8');
    process.stdin.on('data', (chunk) => { data += chunk; });
    process.stdin.on('end', () => resolve(data));
    process.stdin.on('error', () => resolve(data));
  });
}

function flagValue(flags, name) {
  const index = flags.indexOf(name);
  return index >= 0 ? flags[index + 1] : '';
}

function buildCubeGlb(label = 'result') {
  const name = String(label || 'result').replace(/[^A-Za-z0-9_.-]/g, '_').slice(0, 64) || 'result';
  const positions = [];
  const normals = [];
  const indices = [];
  const uvs = [];
  const tinyPng = Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR4nGNQuvzuPwAF4QLj/AHgLgAAAABJRU5ErkJggg==',
    'base64',
  );
  const faces = [
    { n: [1, 0, 0], v: [[0.5, -0.5, -0.5], [0.5, 0.5, -0.5], [0.5, 0.5, 0.5], [0.5, -0.5, 0.5]] },
    { n: [-1, 0, 0], v: [[-0.5, -0.5, 0.5], [-0.5, 0.5, 0.5], [-0.5, 0.5, -0.5], [-0.5, -0.5, -0.5]] },
    { n: [0, 1, 0], v: [[-0.5, 0.5, -0.5], [-0.5, 0.5, 0.5], [0.5, 0.5, 0.5], [0.5, 0.5, -0.5]] },
    { n: [0, -1, 0], v: [[-0.5, -0.5, 0.5], [-0.5, -0.5, -0.5], [0.5, -0.5, -0.5], [0.5, -0.5, 0.5]] },
    { n: [0, 0, 1], v: [[-0.5, -0.5, 0.5], [0.5, -0.5, 0.5], [0.5, 0.5, 0.5], [-0.5, 0.5, 0.5]] },
    { n: [0, 0, -1], v: [[0.5, -0.5, -0.5], [-0.5, -0.5, -0.5], [-0.5, 0.5, -0.5], [0.5, 0.5, -0.5]] },
  ];
  faces.forEach((face, faceIndex) => {
    const base = faceIndex * 4;
    for (const vertex of face.v) {
      positions.push(...vertex);
      normals.push(...face.n);
    }
    uvs.push(0, 0, 1, 0, 1, 1, 0, 1);
    indices.push(base, base + 1, base + 2, base, base + 2, base + 3);
  });
  const posBuf = Buffer.alloc(positions.length * 4);
  positions.forEach((value, index) => posBuf.writeFloatLE(value, index * 4));
  const normBuf = Buffer.alloc(normals.length * 4);
  normals.forEach((value, index) => normBuf.writeFloatLE(value, index * 4));
  const idxBuf = Buffer.alloc(indices.length * 2);
  indices.forEach((value, index) => idxBuf.writeUInt16LE(value, index * 2));
  const uvBuf = Buffer.alloc(uvs.length * 4);
  uvs.forEach((value, index) => uvBuf.writeFloatLE(value, index * 4));
  const uvOffset = posBuf.length + normBuf.length + idxBuf.length;
  const imageOffset = uvOffset + uvBuf.length;
  const rawBin = Buffer.concat([posBuf, normBuf, idxBuf, uvBuf, tinyPng]);
  const bin = Buffer.alloc(Math.ceil(rawBin.length / 4) * 4);
  rawBin.copy(bin, 0);
  const json = {
    asset: { version: '2.0', generator: 'sculta-fake-cli' },
    scene: 0,
    scenes: [{ nodes: [0] }],
    nodes: [{ mesh: 0, name }],
    meshes: [{ name, primitives: [{ attributes: { POSITION: 0, NORMAL: 1, TEXCOORD_0: 3 }, indices: 2, material: 0, mode: 4 }] }],
    materials: [{
      name: 'sculta-preview',
      pbrMetallicRoughness: {
        baseColorFactor: [0.09, 0.72, 0.83, 1],
        baseColorTexture: { index: 0 },
        metallicFactor: 0.1,
        roughnessFactor: 0.55,
      },
    }],
    textures: [{ source: 0 }],
    samplers: [{}],
    images: [{ bufferView: 4, mimeType: 'image/png', name: 'sculta-preview' }],
    accessors: [
      { bufferView: 0, componentType: 5126, count: 24, type: 'VEC3', min: [-0.5, -0.5, -0.5], max: [0.5, 0.5, 0.5] },
      { bufferView: 1, componentType: 5126, count: 24, type: 'VEC3' },
      { bufferView: 2, componentType: 5123, count: indices.length, type: 'SCALAR' },
      { bufferView: 3, componentType: 5126, count: 24, type: 'VEC2' },
    ],
    bufferViews: [
      { buffer: 0, byteOffset: 0, byteLength: posBuf.length, target: 34962 },
      { buffer: 0, byteOffset: posBuf.length, byteLength: normBuf.length, target: 34962 },
      { buffer: 0, byteOffset: posBuf.length + normBuf.length, byteLength: idxBuf.length, target: 34963 },
      { buffer: 0, byteOffset: uvOffset, byteLength: uvBuf.length, target: 34962 },
      { buffer: 0, byteOffset: imageOffset, byteLength: tinyPng.length },
    ],
    buffers: [{ byteLength: bin.length }],
  };
  const jsonRaw = Buffer.from(JSON.stringify(json), 'utf8');
  const jsonChunk = Buffer.concat([jsonRaw, Buffer.alloc((4 - (jsonRaw.length % 4)) % 4, 0x20)]);
  const binChunk = Buffer.concat([bin, Buffer.alloc((4 - (bin.length % 4)) % 4)]);
  const total = 12 + 8 + jsonChunk.length + 8 + binChunk.length;
  const header = Buffer.alloc(12);
  header.write('glTF', 0, 'ascii');
  header.writeUInt32LE(2, 4);
  header.writeUInt32LE(total, 8);
  const jsonHeader = Buffer.alloc(8);
  jsonHeader.writeUInt32LE(jsonChunk.length, 0);
  jsonHeader.writeUInt32LE(0x4e4f534a, 4);
  const binHeader = Buffer.alloc(8);
  binHeader.writeUInt32LE(binChunk.length, 0);
  binHeader.writeUInt32LE(0x004e4942, 4);
  return Buffer.concat([header, jsonHeader, jsonChunk, binHeader, binChunk]);
}

function buildAnimatedGlb(label = 'result') {
  const name = String(label || 'result').replace(/[^A-Za-z0-9_.-]/g, '_').slice(0, 64) || 'result';
  const positions = new Float32Array([-0.55, -0.4, 0, 0.55, -0.4, 0, 0, 0.55, 0]);
  const indices = new Uint16Array([0, 1, 2]);
  const times = new Float32Array([0, 0.5, 1]);
  const translations = new Float32Array([-0.35, 0, 0, 0.35, 0.18, 0, -0.35, 0, 0]);
  const posBuf = Buffer.from(positions.buffer.slice(0));
  const idxBuf = Buffer.from(indices.buffer.slice(0));
  const timeBuf = Buffer.from(times.buffer.slice(0));
  const outBuf = Buffer.from(translations.buffer.slice(0));
  const idxOffset = posBuf.length;
  const timeOffset = Math.ceil((idxOffset + idxBuf.length) / 4) * 4;
  const outOffset = timeOffset + timeBuf.length;
  const rawBin = Buffer.concat([
    posBuf,
    idxBuf,
    Buffer.alloc(timeOffset - (idxOffset + idxBuf.length)),
    timeBuf,
    outBuf,
  ]);
  const bin = Buffer.alloc(Math.ceil(rawBin.length / 4) * 4);
  rawBin.copy(bin, 0);
  const json = {
    asset: { version: '2.0', generator: 'sculta-fake-cli' },
    scene: 0,
    scenes: [{ nodes: [0] }],
    nodes: [{ mesh: 0, name }],
    meshes: [{
      name,
      primitives: [{ attributes: { POSITION: 0 }, indices: 1, material: 0, mode: 4 }],
    }],
    materials: [{
      name: 'sculta-animation',
      pbrMetallicRoughness: {
        baseColorFactor: [0.09, 0.72, 0.83, 1],
        metallicFactor: 0.1,
        roughnessFactor: 0.55,
      },
    }],
    animations: [{
      name: 'balance',
      samplers: [{ input: 2, output: 3, interpolation: 'LINEAR' }],
      channels: [{ sampler: 0, target: { node: 0, path: 'translation' } }],
    }],
    accessors: [
      { bufferView: 0, componentType: 5126, count: 3, type: 'VEC3', min: [-0.55, -0.4, 0], max: [0.55, 0.55, 0] },
      { bufferView: 1, componentType: 5123, count: indices.length, type: 'SCALAR' },
      { bufferView: 2, componentType: 5126, count: 3, type: 'SCALAR', min: [0], max: [1] },
      { bufferView: 3, componentType: 5126, count: 3, type: 'VEC3' },
    ],
    bufferViews: [
      { buffer: 0, byteOffset: 0, byteLength: posBuf.length, target: 34962 },
      { buffer: 0, byteOffset: idxOffset, byteLength: idxBuf.length, target: 34963 },
      { buffer: 0, byteOffset: timeOffset, byteLength: timeBuf.length },
      { buffer: 0, byteOffset: outOffset, byteLength: outBuf.length },
    ],
    buffers: [{ byteLength: bin.length }],
  };
  const jsonRaw = Buffer.from(JSON.stringify(json), 'utf8');
  const jsonChunk = Buffer.concat([jsonRaw, Buffer.alloc((4 - (jsonRaw.length % 4)) % 4, 0x20)]);
  const binChunk = Buffer.concat([bin, Buffer.alloc((4 - (bin.length % 4)) % 4)]);
  const header = Buffer.alloc(12);
  header.write('glTF', 0, 'ascii');
  header.writeUInt32LE(2, 4);
  header.writeUInt32LE(12 + 8 + jsonChunk.length + 8 + binChunk.length, 8);
  const jsonHeader = Buffer.alloc(8);
  jsonHeader.writeUInt32LE(jsonChunk.length, 0);
  jsonHeader.writeUInt32LE(0x4e4f534a, 4);
  const binHeader = Buffer.alloc(8);
  binHeader.writeUInt32LE(binChunk.length, 0);
  binHeader.writeUInt32LE(0x004e4942, 4);
  return Buffer.concat([header, jsonHeader, jsonChunk, binHeader, binChunk]);
}

function glbPayload({ label = 'result', code = '' } = {}) {
  if (String(code).includes('INVALID_GLB')) return Buffer.from('glTF sortie invalide\n', 'utf8');
  if (String(code).includes('HUGE_GLB')) {
    const huge = Buffer.alloc(HUGE_GLB_BYTES);
    huge.write('glTF', 0, 'ascii');
    huge.writeUInt32LE(2, 4);
    huge.writeUInt32LE(HUGE_GLB_BYTES, 8);
    return huge;
  }
  if (String(code).includes('DRACO_KTX2_GLB')) {
    return fs.readFileSync(path.join(__dirname, '..', 'test', 'fixtures', 'draco-ktx2.glb'));
  }
  if (String(code).includes('ANIMATED_GLB')) return buildAnimatedGlb(label);
  return buildCubeGlb(label);
}

function writeOutput(target, format, options = {}) {
  if (!target) return;
  fs.mkdirSync(path.dirname(target), { recursive: true });
  if (format === 'png') {
    fs.writeFileSync(target, Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00]));
    return;
  }
  if (format === 'svg') {
    fs.writeFileSync(target, '<svg xmlns="http://www.w3.org/2000/svg"><rect width="10" height="10"/></svg>\n');
    return;
  }
  if (format === 'glb') {
    fs.writeFileSync(target, glbPayload(options));
    return;
  }
  const header = `sculta-${format}`;
  fs.writeFileSync(target, Buffer.from(`${header} sortie de test\n`));
}

function partsFrom(code) {
  const names = [];
  for (const line of String(code).split(/\r?\n/)) {
    const match = /^\s*([A-Za-z][A-Za-z0-9_]*)\s*=/.exec(line);
    if (match && !match[1].startsWith('_') && !names.includes(match[1])) names.push(match[1]);
  }
  if (names.length === 0) names.push('result');
  const parts = {};
  for (const name of names) {
    parts[name] = {
      verts: 8,
      edges: 12,
      faces: 6,
      tris: 12,
      watertight: true,
      non_manifold_edges: 0,
      boundary_edges: 0,
      consistent_winding: true,
      degenerate_faces: 0,
      nan_verts: 0,
      components: 1,
      genus: 0,
      volume: 1,
      surface_area: 6,
      bbox_min: [0, 0, 0],
      bbox_max: [1, 1, 1],
      size: [1, 1, 1],
      tags: { top: 1, bottom: 1 },
    };
  }
  return parts;
}

async function main() {
  if (args[0] === '--version' || args[0] === 'version' || args[0] === '-V') {
    process.stdout.write('sculta 0.4.6\n');
    process.exit(0);
  }
  if (args[0] === 'spec') {
    const topic = flagValue(args, '--topic');
    process.stdout.write(topic ? `Spécification Sculta pour ${topic}.\n` : 'Spécification Sculta-Pipe de test.\n');
    process.exit(0);
  }
  if (args[0] === 'lint') {
    const code = await readInput();
    if (code.includes('FAIL_STRICT')) {
      process.stdout.write(`${JSON.stringify({ ok: false, error: 'invariant violation (WT=OPEN)', warnings: ['WT=OPEN'] })}\n`);
      process.exit(3);
    }
    if (code.includes('FAIL')) {
      process.stdout.write(`${JSON.stringify({ ok: false, error: 'script invalide' })}\n`);
      process.exit(1);
    }
    process.stdout.write(`${JSON.stringify({
      boolean_approximate: false,
      clean: true,
      contacts: [],
      findings: [],
      warnings: [],
    })}\n`);
    process.exit(0);
  }
  if (args[0] === 'eval') {
    const code = await readInput();
    const unit = flagValue(args, '--unit') || 'm';
    if (code.includes('FAIL_STRICT')) {
      process.stdout.write(`${JSON.stringify({ ok: false, warnings: ['WT=OPEN'], text: 'Maillage ouvert (WT=OPEN).' })}\n`);
      process.exit(3);
    }
    if (code.includes('FAIL')) {
      process.stdout.write(`${JSON.stringify({ ok: false, error: 'script invalide' })}\n`);
      process.exit(1);
    }
    const parts = partsFrom(code);
    const label = Object.keys(parts)[0] || 'result';
    const out = flagValue(args, '--out');
    const render = flagValue(args, '--render');
    const draw = flagValue(args, '--draw');
    if (out) {
      const extension = path.extname(out).toLowerCase().slice(1);
      writeOutput(out, extension === 'stp' ? 'step' : extension || 'bin', { label, code });
    }
    if (render) writeOutput(render, 'png');
    if (draw) writeOutput(draw, 'svg');
    const observation = {
      ok: true,
      elapsed_ms: 4.2,
      parts,
      diff: `+${Object.keys(parts).join(' ')}`,
      warnings: [],
      text: `OK [4.2ms] parts=${Object.keys(parts).length} unit=${unit}`,
    };
    process.stdout.write(`${JSON.stringify(observation)}\n`);
    process.exit(0);
  }
  fail(`commande inconnue : ${args.join(' ')}`, 2);
}

main().catch((err) => fail(err && err.message ? err.message : String(err)));
