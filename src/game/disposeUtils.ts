import * as THREE from 'three';

export function markSharedAsset<T extends THREE.BufferGeometry | THREE.Material | THREE.Texture>(asset: T): T {
  asset.userData.__shared = true;
  return asset;
}

const TEXTURE_SLOTS = [
  'map',
  'bumpMap',
  'roughnessMap',
  'metalnessMap',
  'emissiveMap',
  'normalMap',
  'alphaMap',
  'aoMap',
  'lightMap',
] as const;

export function disposeMaterial(mat: THREE.Material | null | undefined, disposedTextures?: Set<THREE.Texture>): void {
  if (!mat || mat.userData?.__shared) return;
  const record = mat as unknown as Record<string, unknown>;
  for (const slot of TEXTURE_SLOTS) {
    const tex = record[slot];
    if (tex && tex instanceof THREE.Texture && !tex.userData?.__shared) {
      if (!disposedTextures || !disposedTextures.has(tex)) {
        tex.dispose();
        disposedTextures?.add(tex);
      }
    }
  }
  mat.dispose();
}

export function disposeObject3D(root: THREE.Object3D | null | undefined): void {
  if (!root) return;
  const disposedGeos = new Set<THREE.BufferGeometry>();
  const disposedMats = new Set<THREE.Material>();
  const disposedTextures = new Set<THREE.Texture>();

  root.traverse((obj) => {
    const meshLike = obj as THREE.Mesh | THREE.Points | THREE.Line;
    const geo = meshLike.geometry;
    if (geo && !geo.userData?.__shared && !disposedGeos.has(geo)) {
      geo.dispose();
      disposedGeos.add(geo);
    }
    const matOrList = meshLike.material;
    if (Array.isArray(matOrList)) {
      for (const m of matOrList) {
        if (m && !disposedMats.has(m)) {
          disposeMaterial(m, disposedTextures);
          disposedMats.add(m);
        }
      }
    } else if (matOrList && !disposedMats.has(matOrList)) {
      disposeMaterial(matOrList, disposedTextures);
      disposedMats.add(matOrList);
    }
  });
}
