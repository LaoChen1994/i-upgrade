// ============================================================================
// LAST BEACON: ASHES OF TERRA (《最后信标：地球余烬》)
// Shared 3D Visual Rig Contracts & Material Flash Helpers
// ============================================================================

import * as THREE from 'three';
import type { GearId, GearSlot, MechId } from '../data';

export interface ArkBeaconRig {
  group: THREE.Group;
  beamMesh: THREE.Mesh;
  update(time: number, dt: number, hpRatio: number, nightFactor: number): void;
  triggerPulse(): void;
}

export interface SurvivorRig {
  group: THREE.Group;
  muzzleAnchor: THREE.Object3D;
  update(
    time: number,
    dt: number,
    moveSpeedRatio: number,
    aimAngle: number,
    isDashing: boolean,
    recoil: number
  ): void;
  setShieldRatio(ratio: number): void;
  setHitFlash(v: number): void;
  setLoadout(
    mechId: MechId,
    equippedGear: Partial<Record<GearSlot, GearId>>,
    equipmentRanks?: Partial<Record<GearId, number>>
  ): void;
  setEvolutionTier(tier: 0 | 1 | 2 | 3): void;
}

export interface TowerVisualRig {
  group: THREE.Group;
  head?: THREE.Object3D;
  muzzleLocalPos: THREE.Vector3;
  level: 1 | 2 | 3;
  update(
    time: number,
    dt: number,
    aimYaw: number,
    recoil: number,
    overclocked: boolean
  ): void;
  setHitFlash(v: number): void;
  setHealthRatio(r: number): void;
}

export interface EnemyVisualRig {
  group: THREE.Group;
  hpBarGroup: THREE.Group;
  hpBarFill: THREE.Mesh;
  update(time: number, dt: number, moveSpeed: number): void;
  setHealthRatio(r: number): void;
  setHitFlash(v: number): void;
  setStatusEffects(chilled: boolean, burning: boolean): void;
}

export interface ResourceNodeRig {
  group: THREE.Group;
  update(time: number, dt: number, hpRatio: number): void;
  setHitFlash(v: number): void;
}

export interface BuildPreviewRig {
  group: THREE.Group;
  setValid(valid: boolean): void;
  setRange(range: number): void;
}

export interface FlashableMatEntry {
  mat: THREE.MeshStandardMaterial;
  baseColor: THREE.Color;
  baseEmissive: THREE.Color;
  baseEmissiveIntensity: number;
}

export const WHITE_COLOR = new THREE.Color('#ffffff');
export const CHILL_COLOR = new THREE.Color('#38bdf8');
export const BURN_COLOR = new THREE.Color('#ff5714');
export const HP_GREEN = new THREE.Color('#22c55e');
export const HP_AMBER = new THREE.Color('#f59e0b');
export const HP_RED = new THREE.Color('#ef4444');

export function registerFlashable(
  list: FlashableMatEntry[],
  mat: THREE.MeshStandardMaterial
): THREE.MeshStandardMaterial {
  const hasBaseEmissive = mat.emissive.getHex() !== 0;
  list.push({
    mat,
    baseColor: mat.color.clone(),
    baseEmissive: mat.emissive.clone(),
    baseEmissiveIntensity: hasBaseEmissive ? mat.emissiveIntensity : 0,
  });
  return mat;
}

export function enableShadows(obj: THREE.Object3D, cast = true, receive = true): void {
  obj.traverse((child) => {
    if (child instanceof THREE.Mesh) {
      child.castShadow = cast;
      child.receiveShadow = receive;
    }
  });
}

export function createDiegeticHpBar(
  width: number,
  height: number,
  yOffset: number,
  fillHex: string
): {
  hpBarGroup: THREE.Group;
  hpBarFill: THREE.Mesh;
  fillMat: THREE.MeshBasicMaterial;
  setRatio: (r: number) => void;
} {
  const hpBarGroup = new THREE.Group();
  hpBarGroup.position.set(0, yOffset, 0);

  const bgMat = new THREE.MeshBasicMaterial({
    color: '#070b14',
    transparent: true,
    opacity: 0.85,
    side: THREE.DoubleSide,
    depthTest: true,
  });
  const bg = new THREE.Mesh(new THREE.PlaneGeometry(width + 0.14, height + 0.1), bgMat);
  bg.rotation.x = -0.58;
  hpBarGroup.add(bg);

  const fillGeo = new THREE.PlaneGeometry(width, height);
  fillGeo.translate(width * 0.5, 0, 0);
  const fillMat = new THREE.MeshBasicMaterial({
    color: fillHex,
    side: THREE.DoubleSide,
    depthTest: true,
  });
  const hpBarFill = new THREE.Mesh(fillGeo, fillMat);
  hpBarFill.position.set(-width * 0.5, 0, 0.02);
  hpBarFill.rotation.x = -0.58;
  hpBarGroup.add(hpBarFill);

  const setRatio = (r: number): void => {
    const clamped = Math.max(0, Math.min(1, r));
    hpBarFill.scale.x = Math.max(0.001, clamped);
    if (clamped > 0.55) {
      fillMat.color.copy(HP_GREEN);
    } else if (clamped > 0.25) {
      fillMat.color.copy(HP_AMBER);
    } else {
      fillMat.color.copy(HP_RED);
    }
  };

  return { hpBarGroup, hpBarFill, fillMat, setRatio };
}
