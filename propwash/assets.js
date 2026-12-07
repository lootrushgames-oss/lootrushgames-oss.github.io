// Loads the Blender-built GLBs and prepares materials + instancing.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { TIERS } from './economy.js';

const loader = new GLTFLoader();

function fixMaterials(root, { shadows = true } = {}) {
  root.traverse(o => {
    if (!o.isMesh) return;
    o.castShadow = shadows; o.receiveShadow = true;
    const mats = Array.isArray(o.material) ? o.material : [o.material];
    const out = mats.map(m => {
      const n = (m.name || '').toLowerCase();
      if (n.startsWith('glass') || n.endsWith('canopy')) {
        const g = new THREE.MeshPhysicalMaterial({ color: m.color, roughness: 0.04, metalness: 0, transparent: true, opacity: 0.55,
          envMapIntensity: 2.2, clearcoat: 1, clearcoatRoughness: 0.05, vertexColors: m.vertexColors });
        g.name = m.name; return g;
      }
      if (m.emissive && m.emissive.getHex() !== 0) { m.emissiveIntensity = Math.max(m.emissiveIntensity, 2.2); m.toneMapped = true; }
      m.envMapIntensity = m.metalness > 0.5 ? 1.4 : 0.8;
      return m;
    });
    o.material = Array.isArray(o.material) ? out : out[0];
  });
}

export async function loadAll(onProgress) {
  const files = ['env', ...TIERS.map(t => 'plane_' + t.id)];
  let done = 0;
  const res = await Promise.all(files.map(f => loader.loadAsync(`assets/${f}.glb`).then(g => { onProgress?.(++done / files.length); return [f, g]; })));
  const out = { planes: {}, env: {} };
  for (const [f, g] of res) {
    if (f === 'env') {
      fixMaterials(g.scene);
      for (const c of [...g.scene.children]) out.env[c.name.replace(/\.\d+$/, '')] = c;
    } else {
      fixMaterials(g.scene);
      out.planes[f.slice(6)] = g.scene;
    }
  }
  return out;
}

// Make a ready-to-fly plane instance: { group, props[] }
export function makePlane(src) {
  const g = src.clone(true);
  const props = [];
  g.traverse(o => { if (/^prop/.test(o.name)) props.push(o); });
  return { group: g, props };
}

// InstancedMesh set from one source object (may contain several primitives).
export class Instancer {
  constructor(src, count, { shadows = true, receive = true } = {}) {
    this.meshes = [];
    this.group = new THREE.Group();
    src.updateMatrixWorld(true);
    const inv = new THREE.Matrix4().copy(src.matrixWorld).invert();
    src.traverse(o => {
      if (!o.isMesh) return;
      const local = new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld);
      const im = new THREE.InstancedMesh(o.geometry, o.material, Math.max(count, 1));
      im.castShadow = shadows; im.receiveShadow = receive;
      im.count = 0;
      im.userData.local = local;
      im.frustumCulled = false;
      this.meshes.push(im); this.group.add(im);
    });
    this.n = 0; this.cap = count;
    this._m = new THREE.Matrix4();
  }
  set(i, matrix) {
    for (const im of this.meshes) { this._m.multiplyMatrices(matrix, im.userData.local); im.setMatrixAt(i, this._m); }
  }
  add(matrix) { const i = this.n++; this.set(i, matrix); for (const im of this.meshes) im.count = this.n; return i; }
  hide(i) { const z = new THREE.Matrix4().makeScale(0, 0, 0); for (const im of this.meshes) im.setMatrixAt(i, z); }
  commit() { for (const im of this.meshes) { im.instanceMatrix.needsUpdate = true; im.computeBoundingSphere(); } }
  dispose() { for (const im of this.meshes) im.dispose(); }
}

export const mtx = (x, y, z, ry = 0, s = 1, rx = 0, rz = 0) => {
  const m = new THREE.Matrix4();
  m.compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')), new THREE.Vector3(s, s, s));
  return m;
};
