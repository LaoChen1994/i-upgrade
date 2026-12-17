// ============================================================================
// LAST BEACON: ASHES OF TERRA (《最后信标：地球余烬》)
// Spatial Math, Biome Lookup, Collision & Safe Three.js Disposal Utilities
// ============================================================================

import * as THREE from 'three';
import type { BiomeId, SpawnDirection } from '../data';
import type { EnvironmentObstacle } from '../art';

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

export function distSq2D(ax: number, az: number, bx: number, bz: number): number {
  const dx = bx - ax;
  const dz = bz - az;
  return dx * dx + dz * dz;
}

export function dist2D(ax: number, az: number, bx: number, bz: number): number {
  return Math.hypot(bx - ax, bz - az);
}

export function normalizeAngle(angle: number): number {
  let a = angle;
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

export function lerpAngle(from: number, to: number, t: number): number {
  const diff = normalizeAngle(to - from);
  return from + diff * clamp(t, 0, 1);
}

/**
 * Three.js Y-Up Coordinate Convention:
 * +X = East, -X = West, -Z = North, +Z = South
 */
export function getBiomeAt(x: number, z: number): BiomeId {
  if (x < 0 && z < 0) return 'ashen_flats'; // NW
  if (x >= 0 && z < 0) return 'crystal_crater'; // NE
  if (x < 0 && z >= 0) return 'sunken_relay'; // SW
  return 'obsidian_rift'; // SE
}

export function directionToVector(dir: SpawnDirection): { x: number; z: number } {
  const diag = Math.SQRT1_2;
  switch (dir) {
    case 'north':
      return { x: 0, z: -1 };
    case 'south':
      return { x: 0, z: 1 };
    case 'east':
      return { x: 1, z: 0 };
    case 'west':
      return { x: -1, z: 0 };
    case 'northeast':
      return { x: diag, z: -diag };
    case 'northwest':
      return { x: -diag, z: -diag };
    case 'southeast':
      return { x: diag, z: diag };
    case 'southwest':
      return { x: -diag, z: diag };
  }
}

export function snapToBuildGrid(x: number, z: number, tileSize: number): { x: number; z: number } {
  return {
    x: Math.round(x / tileSize) * tileSize,
    z: Math.round(z / tileSize) * tileSize,
  };
}

export interface CircleCollider {
  x: number;
  z: number;
  radius: number;
}

/**
 * Pushes a moving circle out of static circle obstacles and clamps within arena bounds.
 */
export function resolveCircleCollisions(
  pos: { x: number; z: number },
  entityRadius: number,
  arenaLimit: number,
  obstacles: readonly EnvironmentObstacle[],
  extraColliders?: readonly CircleCollider[]
): void {
  const pushOut = (ox: number, oz: number, orad: number): void => {
    const minDist = entityRadius + orad;
    const dx = pos.x - ox;
    const dz = pos.z - oz;
    const dSq = dx * dx + dz * dz;
    if (dSq < minDist * minDist) {
      const d = Math.sqrt(dSq);
      if (d > 0.0001) {
        const push = minDist - d;
        pos.x += (dx / d) * push;
        pos.z += (dz / d) * push;
      } else {
        pos.x += minDist;
      }
    }
  };

  for (let i = 0; i < obstacles.length; i++) {
    const o = obstacles[i];
    pushOut(o.x, o.z, o.radius);
  }

  if (extraColliders) {
    for (let i = 0; i < extraColliders.length; i++) {
      const c = extraColliders[i];
      pushOut(c.x, c.z, c.radius);
    }
  }

  pos.x = clamp(pos.x, -arenaLimit, arenaLimit);
  pos.z = clamp(pos.z, -arenaLimit, arenaLimit);
}

/**
 * Cleanly disposes transient Three.js geometries and materials without destroying
 * globally cached CanvasTextures from `src/art/textures.ts`.
 */
export function disposeObject3D(root: THREE.Object3D): void {
  const geometries = new Set<THREE.BufferGeometry>();
  const materials = new Set<THREE.Material>();

  root.traverse((obj) => {
    if (obj instanceof THREE.Mesh || obj instanceof THREE.Line || obj instanceof THREE.Points) {
      if (obj.geometry) {
        geometries.add(obj.geometry);
      }
      if (obj.material) {
        if (Array.isArray(obj.material)) {
          for (const m of obj.material) materials.add(m);
        } else {
          materials.add(obj.material);
        }
      }
    } else if (obj instanceof THREE.Sprite) {
      if (obj.material) {
        materials.add(obj.material);
      }
    }
  });

  for (const g of geometries) {
    if (!g.userData?.shared) g.dispose();
  }
  for (const m of materials) {
    if (!m.userData?.shared) m.dispose();
  }
}
