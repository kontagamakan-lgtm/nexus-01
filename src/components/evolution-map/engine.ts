import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { prefersReducedMotion } from '../../lib/model-viewer';
import type { EvolutionMapData } from '../../lib/evolution-map';

export function createEvolutionMap(container: HTMLElement, data: EvolutionMapData): () => void {
  const reducedMotion = prefersReducedMotion();
  const canvas = document.createElement('canvas');
  canvas.style.display = 'block';
  canvas.style.width = '100%';
  canvas.style.height = '100%';
  canvas.setAttribute('aria-hidden', 'true');
  container.appendChild(canvas);

  let renderer: THREE.WebGLRenderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false, powerPreference: 'high-performance' });
    const context = renderer.getContext() as WebGL2RenderingContext | null;
    if (!context || typeof context.createVertexArray !== 'function') {
      renderer.dispose();
      throw new Error('WebGL 2 est indisponible.');
    }
  } catch (err) {
    canvas.remove();
    throw err instanceof Error ? err : new Error('WebGL 2 est indisponible.');
  }
  const pixelRatio = Math.min(typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1, 2);
  renderer.setPixelRatio(pixelRatio);
  renderer.setClearColor(0x060913, 1);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x060913);
  const camera = new THREE.PerspectiveCamera(42, 16 / 9, 0.1, 120);
  camera.position.set(7.4, 5.4, 9.2);
  const controls = new OrbitControls(camera, canvas);
  controls.enableDamping = !reducedMotion;
  controls.dampingFactor = 0.08;
  controls.autoRotate = false;
  controls.autoRotateSpeed = 0;
  controls.enablePan = true;
  controls.enableRotate = true;
  controls.enableZoom = true;
  controls.minDistance = 4;
  controls.maxDistance = 34;
  controls.target.set(0, 2.2, 0);
  controls.update();

  scene.add(new THREE.HemisphereLight(0xdbeafe, 0x0b1020, 1.1));
  const key = new THREE.DirectionalLight(0xffffff, 2.1);
  key.position.set(5, 9, 6);
  scene.add(key);
  const fill = new THREE.DirectionalLight(0x38bdf8, 0.8);
  fill.position.set(-6, 4, -5);
  scene.add(fill);

  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];
  const grid = new THREE.GridHelper(18, 18, 0x1e3a5f, 0x111827);
  const gridMaterial = grid.material as THREE.Material;
  gridMaterial.transparent = true;
  gridMaterial.opacity = 0.55;
  scene.add(grid);
  geometries.push(grid.geometry);
  materials.push(gridMaterial);

  const count = data.generations.length;
  const spacing = count > 1 ? Math.min(2.4, 15 / (count - 1)) : 2.4;
  const xAt = (index: number) => (index - (count - 1) / 2) * spacing;
  const fitnessY = (fitness: number) => 0.35 + (Math.max(0, Math.min(100, fitness)) / 100) * 5.6;

  // Courbe de fitness : Line.
  const linePoints = data.generations.map(
    (row, index) => new THREE.Vector3(xAt(index), fitnessY(row.fitness), 0),
  );
  if (linePoints.length > 0) {
    const lineGeometry = new THREE.BufferGeometry().setFromPoints(linePoints);
    const lineMaterial = new THREE.LineBasicMaterial({ color: 0x22d3ee });
    scene.add(new THREE.Line(lineGeometry, lineMaterial));
    geometries.push(lineGeometry);
    materials.push(lineMaterial);

    const markerGeometry = new THREE.BoxGeometry(1, 1, 1);
    const markerMaterial = new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false });
    const markerMesh = new THREE.InstancedMesh(markerGeometry, markerMaterial, linePoints.length);
    markerMesh.name = 'generations';
    const dummy = new THREE.Object3D();
    const color = new THREE.Color();
    linePoints.forEach((point, index) => {
      const last = index === linePoints.length - 1;
      dummy.position.copy(point);
      dummy.scale.setScalar(last ? 0.34 : 0.22);
      dummy.updateMatrix();
      markerMesh.setMatrixAt(index, dummy.matrix);
      color.set(last ? 0xf59e0b : 0x22d3ee);
      markerMesh.setColorAt(index, color);
    });
    markerMesh.instanceMatrix.needsUpdate = true;
    if (markerMesh.instanceColor) markerMesh.instanceColor.needsUpdate = true;
    scene.add(markerMesh);
    geometries.push(markerGeometry);
    materials.push(markerMaterial);
  }

  // Mutations par génération : InstancedMesh de colonnes ambre.
  if (count > 0) {
    const mutationGeometry = new THREE.BoxGeometry(1, 1, 1);
    const mutationMaterial = new THREE.MeshStandardMaterial({ roughness: 0.55, metalness: 0.1 });
    const mutationMesh = new THREE.InstancedMesh(mutationGeometry, mutationMaterial, count);
    mutationMesh.name = 'mutations';
    const dummy = new THREE.Object3D();
    const color = new THREE.Color();
    data.generations.forEach((row, index) => {
      const height = 0.28 + Math.min(4, row.mutations) * 0.42;
      dummy.position.set(xAt(index), height / 2, 1.75);
      dummy.scale.set(0.62, height, 0.62);
      dummy.updateMatrix();
      mutationMesh.setMatrixAt(index, dummy.matrix);
      color.set(row.mutations > 0 ? 0xf59e0b : 0x334155);
      mutationMesh.setColorAt(index, color);
    });
    mutationMesh.instanceMatrix.needsUpdate = true;
    if (mutationMesh.instanceColor) mutationMesh.instanceColor.needsUpdate = true;
    scene.add(mutationMesh);
    geometries.push(mutationGeometry);
    materials.push(mutationMaterial);
  }

  // Modèles en relief : InstancedMesh de barres colorées selon leur score.
  if (data.models.length > 0) {
    const modelGeometry = new THREE.BoxGeometry(1, 1, 1);
    const modelMaterial = new THREE.MeshStandardMaterial({ roughness: 0.5, metalness: 0.12 });
    const modelMesh = new THREE.InstancedMesh(modelGeometry, modelMaterial, data.models.length);
    modelMesh.name = 'models';
    const dummy = new THREE.Object3D();
    const color = new THREE.Color();
    const span = Math.max(spacing * Math.max(0, count - 1), 4);
    data.models.forEach((model, index) => {
      const x = data.models.length > 1 ? (index / (data.models.length - 1) - 0.5) * span : 0;
      const height = 0.3 + model.score * 4.8;
      dummy.position.set(x, height / 2, -2.5);
      dummy.scale.set(1.05, height, 1.05);
      dummy.updateMatrix();
      modelMesh.setMatrixAt(index, dummy.matrix);
      color.set(model.color);
      modelMesh.setColorAt(index, color);
    });
    modelMesh.instanceMatrix.needsUpdate = true;
    if (modelMesh.instanceColor) modelMesh.instanceColor.needsUpdate = true;
    scene.add(modelMesh);
    geometries.push(modelGeometry);
    materials.push(modelMaterial);
  }

  let width = 640;
  let height = 320;
  function resize(): void {
    width = Math.max(1, Math.round(container.clientWidth || 640));
    height = Math.max(1, Math.round(container.clientHeight || 320));
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
  }
  resize();
  const resizeObserver = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(resize) : null;
  resizeObserver?.observe(container);

  let disposed = false;
  let rafId = 0;
  const clock = new THREE.Clock();
  const frame = () => {
    if (disposed) return;
    rafId = requestAnimationFrame(frame);
    const delta = Math.min(clock.getDelta(), 0.1);
    controls.update(delta);
    renderer.render(scene, camera);
  };
  rafId = requestAnimationFrame(frame);

  return () => {
    if (disposed) return;
    disposed = true;
    cancelAnimationFrame(rafId);
    resizeObserver?.disconnect();
    controls.dispose();
    scene.traverse((child) => {
      const instanced = child as THREE.InstancedMesh;
      if (instanced.isInstancedMesh) instanced.dispose();
    });
    for (const geometry of geometries) {
      try {
        geometry.dispose();
      } catch {
        // Déjà libérée.
      }
    }
    for (const material of materials) {
      try {
        material.dispose();
      } catch {
        // Déjà libéré.
      }
    }
    scene.clear();
    renderer.dispose();
    canvas.remove();
  };
}
