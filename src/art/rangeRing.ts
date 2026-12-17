// ============================================================================
// LAST BEACON: ASHES OF TERRA (《最后信标：地球余烬》)
// Tactical Range Ring Helper (Lightweight, Separated from Combat Props Chunk)
// ============================================================================

import * as THREE from 'three';
import { getRingDecalTexture } from './textures';

export function createRangeRingMesh(radius: number, colorHex: string): THREE.Mesh {
  const geo = new THREE.PlaneGeometry(2, 2);
  geo.rotateX(-Math.PI / 2);
  const mat = new THREE.MeshBasicMaterial({
    map: getRingDecalTexture(),
    color: colorHex,
    transparent: true,
    opacity: 0.76,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.scale.set(radius, 1, radius);
  mesh.position.y = 0.11;
  mesh.renderOrder = 3;
  return mesh;
}
