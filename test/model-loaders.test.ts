// @vitest-environment node
import { describe, expect, it } from 'vitest';
type MeshLike = { isMesh?: boolean; material?: unknown };
import { createLocalLoadingManager, loadModelSource } from '../src/components/model-viewer/loaders';
import { buildExternalUriGlb, buildTriangleGlb } from './helpers/glb';

const fakeRenderer = {} as never;

function toArrayBuffer(text: string): ArrayBuffer {
  const buffer = Buffer.from(text, 'utf8');
  return buffer.buffer.slice(buffer.byteOffset, buffer.byteOffset + buffer.byteLength) as ArrayBuffer;
}

function countMeshes(root: { traverse: (fn: (child: unknown) => void) => void }): number {
  let count = 0;
  root.traverse((child) => {
    if ((child as MeshLike).isMesh) count += 1;
  });
  return count;
}

describe('chargeurs locaux du visualiseur 3D', () => {
  it('bloque toute ressource externe via LoadingManager et URLModifier', () => {
    const manager = createLocalLoadingManager();
    expect(manager.resolveURL('data:model/gltf-binary;base64,AAAA')).toMatch(/^data:/);
    expect(manager.resolveURL('blob:nexus-local')).toBe('blob:nexus-local');
    expect(() => manager.resolveURL('https://exemple.test/modele.glb')).toThrow(/Ressource externe refusée/);
    expect(() => manager.resolveURL('http://127.0.0.1/modele.glb')).toThrow(/Ressource externe refusée/);
    expect(() => manager.resolveURL('../secret.glb')).toThrow(/Ressource externe refusée/);
    expect(() => manager.resolveURL('file:///C:/secret.glb')).toThrow(/Ressource externe refusée/);
  });

  it('lit un GLB local avec noms de pièces et matériau', async () => {
    const loaded = await loadModelSource(
      { name: 'piece.glb', format: 'glb', buffer: buildTriangleGlb('atelier') },
      fakeRenderer,
    );
    expect(loaded.format).toBe('glb');
    expect(loaded.animations).toEqual([]);
    expect(countMeshes(loaded.root)).toBe(1);
    const names: string[] = [];
    loaded.root.traverse((child) => {
      names.push(child.name);
    });
    expect(names).toContain('atelier');
  });

  it('refuse un GLB avec URI externe ou données invalides', async () => {
    await expect(
      loadModelSource({ name: 'externe.glb', format: 'glb', buffer: buildExternalUriGlb() }, fakeRenderer),
    ).rejects.toThrow(/URI externe refusée/);
    await expect(
      loadModelSource({ name: 'vide.glb', format: 'glb', buffer: new ArrayBuffer(0) }, fakeRenderer),
    ).rejects.toThrow(/vide/);
    await expect(
      loadModelSource({ name: 'invalide.glb', format: 'glb', buffer: toArrayBuffer('glTF invalide') }, fakeRenderer),
    ).rejects.toThrow(/invalide ou tronqué/);
  });

  it('lit un STL ASCII avec matière neutre et sans unité imposée', async () => {
    const stl = [
      'solid piece',
      'facet normal 0 0 1',
      'outer loop',
      'vertex 0 0 0',
      'vertex 1 0 0',
      'vertex 0 1 0',
      'endloop',
      'endfacet',
      'endsolid piece',
    ].join('\n');
    const loaded = await loadModelSource(
      { name: 'piece.stl', format: 'stl', buffer: toArrayBuffer(stl) },
      fakeRenderer,
    );
    expect(loaded.format).toBe('stl');
    expect(countMeshes(loaded.root)).toBe(1);
    expect(loaded.warnings.join(' ')).toContain('couleur neutre sans unité');
    let color = '';
    loaded.root.traverse((child) => {
      const mesh = child as MeshLike;
      if (mesh.isMesh) {
        const material = mesh.material as { color?: { getHexString(): string } };
        color = material.color?.getHexString() || '';
      }
    });
    expect(color).toBe('94a3b8');
  });

  it('lit un OBJ avec groupes et couleur neutre sans charger de MTL', async () => {
    const obj = [
      'mtllib externe.mtl',
      'o piece_a',
      'v 0 0 0',
      'v 1 0 0',
      'v 0 1 0',
      'usemtl matiere_externe',
      'f 1 2 3',
    ].join('\n');
    const loaded = await loadModelSource(
      { name: 'piece.obj', format: 'obj', buffer: toArrayBuffer(obj) },
      fakeRenderer,
    );
    expect(loaded.format).toBe('obj');
    expect(countMeshes(loaded.root)).toBe(1);
    expect(loaded.warnings.join(' ')).toContain('MTL non chargés');
    let foundGroup = false;
    let neutral = false;
    loaded.root.traverse((child) => {
      if (child.name === 'piece_a') foundGroup = true;
      const mesh = child as MeshLike;
      if (mesh.isMesh) {
        const material = mesh.material as { color?: { getHexString(): string } };
        neutral = material.color?.getHexString() === '94a3b8';
      }
    });
    expect(foundGroup).toBe(true);
    expect(neutral).toBe(true);
  });

  it('embarque les décodeurs Draco et KTX2 locaux', async () => {
    const dracoModule = await import('../src/components/model-viewer/decoder-draco');
    const draco = dracoModule.getDracoAssets();
    expect(draco.js.length).toBeGreaterThan(1000);
    expect(draco.wasm.byteLength).toBeGreaterThan(1000);
    const ktx2Module = await import('../src/components/model-viewer/decoder-ktx2');
    const ktx2 = ktx2Module.getKtx2Assets();
    expect(ktx2.js.length).toBeGreaterThan(1000);
    expect(ktx2.wasm.byteLength).toBeGreaterThan(1000);
    expect(ktx2.js).not.toContain('newFunc(Function');
    expect(ktx2.js).toContain('nexusMakeInvoker');
    expect(ktx2.js).toContain('nexusMakeEmvalCaller');
    expect(() => ktx2Module.patchBasisTranscoder('sans marqueurs')).toThrow(/CSP stricte/);
  });
});
