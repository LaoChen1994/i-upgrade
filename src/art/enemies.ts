// ============================================================================
// LAST BEACON: ASHES OF TERRA (《最后信标：地球余烬》)
// AAA Procedural Hard-Surface & Biomechanical Creature Sculpting
// 6 Regular Swarm Archetypes + 3 Colossal Bosses — Zero External Assets
// ============================================================================

import * as THREE from 'three';
import { ENEMIES } from '../data/enemies';
import type { EnemyId } from '../data/types';
import {
  BURN_COLOR,
  CHILL_COLOR,
  WHITE_COLOR,
  createDiegeticHpBar,
  enableShadows,
  registerFlashable,
  type EnemyVisualRig,
  type FlashableMatEntry,
} from './rigTypes';
import { getChitinPBR, getGlowSpriteTexture } from './textures';
import { createEnergyCoreMaterial, createHoloShieldMaterial } from './shaders';
import { mergeStaticMeshesInGroup } from './meshBatcher';

// ============================================================================
// Shared Geometry, Texture & Non-Flashable Material Caches (Zero GC Spikes)
// ============================================================================

const geoCache = new Map<string, THREE.BufferGeometry>();
const mirroredGeoCache = new Map<string, THREE.BufferGeometry>();
const sharedMatCache = new Map<string, THREE.Material>();
let contactShadowTex: THREE.CanvasTexture | null = null;
let magmaGroundAuraTex: THREE.CanvasTexture | null = null;

function cachedGeo(key: string, factory: () => THREE.BufferGeometry): THREE.BufferGeometry {
  const existing = geoCache.get(key);
  if (existing) return existing;
  const created = factory();
  created.userData.shared = true;
  geoCache.set(key, created);
  return created;
}

function cachedMat<T extends THREE.Material>(key: string, factory: () => T): T {
  const existing = sharedMatCache.get(key);
  if (existing) return existing as T;
  const created = factory();
  created.userData.shared = true;
  sharedMatCache.set(key, created);
  return created;
}

/**
 * Returns a cached X-mirrored non-indexed copy with flipped triangle winding
 * so negatively scaled left-side parts batch cleanly without inverted faces.
 */
function getMirroredXGeo(src: THREE.BufferGeometry): THREE.BufferGeometry {
  const existing = mirroredGeoCache.get(src.uuid);
  if (existing) return existing;

  const g = src.index ? src.toNonIndexed() : src.clone();
  const pos = g.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    pos.setX(i, -pos.getX(i));
  }
  const nrm = g.attributes.normal;
  if (nrm) {
    for (let i = 0; i < nrm.count; i++) {
      nrm.setX(i, -nrm.getX(i));
    }
  }

  const attrs = Object.values(g.attributes);
  for (let i = 0; i + 2 < pos.count; i += 3) {
    const i1 = i + 1;
    const i2 = i + 2;
    for (let a = 0; a < attrs.length; a++) {
      const attr = attrs[a];
      if (!(attr instanceof THREE.BufferAttribute)) continue;
      const itemSize = attr.itemSize;
      const arr = attr.array as Float32Array;
      const o1 = i1 * itemSize;
      const o2 = i2 * itemSize;
      for (let k = 0; k < itemSize; k++) {
        const tmp = arr[o1 + k];
        arr[o1 + k] = arr[o2 + k];
        arr[o2 + k] = tmp;
      }
    }
  }
  for (let a = 0; a < attrs.length; a++) {
    const attr = attrs[a];
    if (attr instanceof THREE.BufferAttribute) attr.needsUpdate = true;
  }
  if (!nrm) g.computeVertexNormals();
  g.computeBoundingBox();
  g.computeBoundingSphere();
  g.userData.shared = true;
  mirroredGeoCache.set(src.uuid, g);
  return g;
}

/** Converts leaf meshes with negative X scale to positive scale + winding-corrected geometry */
function normalizeMirroredMeshes(
  root: THREE.Object3D,
  skip?: Iterable<THREE.Object3D | null | undefined>
): void {
  const skipSet = new Set<THREE.Object3D>();
  if (skip) {
    for (const obj of skip) {
      if (obj) skipSet.add(obj);
    }
  }
  const walk = (obj: THREE.Object3D, insideSkipped: boolean): void => {
    if (!obj.visible) return;
    const skipped = insideSkipped || skipSet.has(obj);
    if (
      !skipped &&
      obj instanceof THREE.Mesh &&
      !(obj instanceof THREE.InstancedMesh) &&
      !(obj instanceof THREE.SkinnedMesh) &&
      !Array.isArray(obj.material) &&
      !(obj.material instanceof THREE.ShaderMaterial) &&
      obj.geometry &&
      obj.geometry.attributes.position &&
      obj.scale.x < 0 &&
      obj.scale.y > 0 &&
      obj.scale.z > 0
    ) {
      obj.geometry = getMirroredXGeo(obj.geometry);
      obj.scale.x = -obj.scale.x;
    }
    const children = obj.children;
    for (let i = 0; i < children.length; i++) {
      walk(children[i], skipped);
    }
  };
  walk(root, false);
}

/** Soft radial dark contact shadow disc texture grounded beneath every unit (y = 0.03) */
function getContactShadowTexture(): THREE.CanvasTexture {
  if (contactShadowTex) return contactShadowTex;
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const half = size * 0.5;
    const grad = ctx.createRadialGradient(half, half, 4, half, half, half);
    grad.addColorStop(0.0, 'rgba(4, 3, 8, 0.92)');
    grad.addColorStop(0.38, 'rgba(6, 5, 11, 0.68)');
    grad.addColorStop(0.68, 'rgba(6, 5, 11, 0.28)');
    grad.addColorStop(0.88, 'rgba(6, 5, 11, 0.07)');
    grad.addColorStop(1.0, 'rgba(6, 5, 11, 0.0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  contactShadowTex = tex;
  return tex;
}

/** Subtle radial volcanic magma heat-pool aura for Rift Behemoth's scorched footprint */
function getMagmaAuraTexture(): THREE.CanvasTexture {
  if (magmaGroundAuraTex) return magmaGroundAuraTex;
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const half = size * 0.5;
    const grad = ctx.createRadialGradient(half, half, 6, half, half, half);
    grad.addColorStop(0.0, 'rgba(255, 110, 20, 0.75)');
    grad.addColorStop(0.32, 'rgba(239, 68, 68, 0.45)');
    grad.addColorStop(0.62, 'rgba(185, 28, 28, 0.16)');
    grad.addColorStop(0.85, 'rgba(127, 29, 29, 0.04)');
    grad.addColorStop(1.0, 'rgba(0, 0, 0, 0.0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  magmaGroundAuraTex = tex;
  return tex;
}

function getContactShadowMaterial(isFlying: boolean, isBoss: boolean): THREE.MeshBasicMaterial {
  const key = `contact_shadow_${isFlying ? 'fly' : 'gnd'}_${isBoss ? 'boss' : 'std'}`;
  const opacity = isFlying ? (isBoss ? 0.56 : 0.48) : isBoss ? 0.62 : 0.56;
  return cachedMat(
    key,
    () =>
      new THREE.MeshBasicMaterial({
        map: getContactShadowTexture(),
        transparent: true,
        opacity,
        depthWrite: false,
      })
  );
}

// ============================================================================
// Procedural Hard-Surface & Faceted Chitin Sculpting Toolkit
// ============================================================================

/** Converts a BufferGeometry to crisp flat-faceted hard-surface normals (zero clay smoothing) */
function toFaceted(geo: THREE.BufferGeometry): THREE.BufferGeometry {
  const nonIdx = geo.index ? geo.toNonIndexed() : geo;
  if (nonIdx !== geo) geo.dispose();
  nonIdx.computeVertexNormals();
  return nonIdx;
}

/**
 * Faceted LatheGeometry for armored pods, segmented abdomens, bio-mortar chambers,
 * horned skull vaults, and limb segments. Uses crisp angular sides (6–10) instead of smooth balls.
 */
function createFacetedPodGeo(
  profile: Array<[number, number]>,
  segments = 8,
  scale: [number, number, number] = [1, 1, 1],
  faceted = true
): THREE.BufferGeometry {
  const ordered =
    profile.length >= 2 && profile[0][1] > profile[profile.length - 1][1]
      ? [...profile].reverse()
      : profile;
  const pts = ordered.map(([r, y]) => new THREE.Vector2(Math.max(0.001, r), y));
  let geo: THREE.BufferGeometry = new THREE.LatheGeometry(pts, segments);
  if (scale[0] !== 1 || scale[1] !== 1 || scale[2] !== 1) {
    geo.scale(scale[0], scale[1], scale[2]);
  }
  if (faceted) {
    geo = toFaceted(geo);
  } else {
    geo.computeVertexNormals();
  }
  return geo;
}

/**
 * Extrudes an angular polygonal armor plate with crisp 45-degree bevels,
 * lays it into the XZ plane (+Y shape -> +Z forward), and sculpts an arch + central dorsal keel.
 */
function createBeveledPlateGeo(
  outlineXZ: Array<[number, number]>,
  thickness: number,
  opts: {
    bevelThickness?: number;
    bevelSize?: number;
    archX?: number;
    archZ?: number;
    ridgeHeight?: number;
    faceted?: boolean;
  } = {}
): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  let maxX = 0.001;
  let maxZ = 0.001;
  for (let i = 0; i < outlineXZ.length; i++) {
    const [x, z] = outlineXZ[i];
    maxX = Math.max(maxX, Math.abs(x));
    maxZ = Math.max(maxZ, Math.abs(z));
    if (i === 0) shape.moveTo(x, z);
    else shape.lineTo(x, z);
  }
  shape.closePath();

  const bThick = opts.bevelThickness ?? Math.min(thickness * 0.45, 0.045);
  const bSize = opts.bevelSize ?? Math.min(maxX * 0.08, 0.045);

  let geo: THREE.BufferGeometry = new THREE.ExtrudeGeometry(shape, {
    depth: thickness,
    bevelEnabled: true,
    bevelThickness: bThick,
    bevelSize: bSize,
    bevelSegments: 1,
    curveSegments: 1,
  });

  geo.translate(0, 0, -thickness * 0.5);
  geo.rotateX(Math.PI / 2);

  const archX = opts.archX ?? 0;
  const archZ = opts.archZ ?? 0;
  const ridge = opts.ridgeHeight ?? 0;
  if (archX !== 0 || archZ !== 0 || ridge !== 0) {
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const y = pos.getY(i);
      const z = pos.getZ(i);
      const nx = x / maxX;
      const nz = z / maxZ;
      const keel = Math.max(0, 1 - Math.abs(nx) * 1.9) * ridge;
      const bendY = -nx * nx * archX - nz * nz * archZ + keel;
      pos.setY(i, y + bendY);
    }
    pos.needsUpdate = true;
  }

  return opts.faceted !== false ? toFaceted(geo) : (geo.computeVertexNormals(), geo);
}

/**
 * Convenience builder for hexagonal/chevron beveled dorsal carapace & pauldron armor plates.
 * Front (+Z) tapers into a crisp prow wedge; sides flare into armored facets; rear notches cleanly.
 */
function createChevronArmorPlateGeo(
  width: number,
  length: number,
  thickness: number,
  archX: number,
  archZ: number,
  frontTaper = 0.62,
  rearTaper = 0.78,
  ridgeHeight = 0.08,
  rearNotch = 0.14
): THREE.BufferGeometry {
  const hw = width * 0.5;
  const hl = length * 0.5;
  const pts: Array<[number, number]> = [
    [0, hl],
    [hw * frontTaper, hl * 0.64],
    [hw, hl * 0.08],
    [hw * rearTaper, -hl * 0.84],
    [hw * 0.28, -hl],
    [0, -hl * (1 - rearNotch)],
    [-hw * 0.28, -hl],
    [-hw * rearTaper, -hl * 0.84],
    [-hw, hl * 0.08],
    [-hw * frontTaper, hl * 0.64],
  ];
  return createBeveledPlateGeo(pts, thickness, {
    bevelThickness: Math.min(thickness * 0.42, 0.055),
    bevelSize: Math.min(width * 0.055, 0.055),
    archX,
    archZ,
    ridgeHeight,
    faceted: true,
  });
}

/**
 * Tapered chamfered octagonal hard-surface armor housing (for kaiju siege gauntlets,
 * rhino battering rams, armored shins, war-titan cuirass blocks, and weapon barrels).
 * Vertically oriented from y = 0 down to y = -height (or centered if centered = true).
 */
function createBeveledArmorBlockGeo(
  topW: number,
  botW: number,
  topD: number,
  botD: number,
  height: number,
  chamfer = 0.24,
  centered = false
): THREE.BufferGeometry {
  const c = Math.max(0.05, Math.min(0.45, chamfer));
  const ring = (w: number, d: number, y: number): Array<[number, number, number]> => {
    const hw = w * 0.5;
    const hd = d * 0.5;
    const cw = hw * (1 - c);
    const cd = hd * (1 - c);
    return [
      [-cw, y, hd],
      [cw, y, hd],
      [hw, y, cd],
      [hw, y, -cd],
      [cw, y, -hd],
      [-cw, y, -hd],
      [-hw, y, -cd],
      [-hw, y, cd],
    ];
  };

  const yTop = centered ? height * 0.5 : 0;
  const yBot = centered ? -height * 0.5 : -height;
  const bevH = Math.min(height * 0.14, 0.08);
  const topBevelScale = 0.86;
  const botBevelScale = 0.84;

  const rings = [
    ring(topW * topBevelScale, topD * topBevelScale, yTop),
    ring(topW, topD, yTop - bevH),
    ring(botW, botD, yBot + bevH),
    ring(botW * botBevelScale, botD * botBevelScale, yBot),
  ];

  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  const n = 8;

  for (let r = 0; r < rings.length; r++) {
    const vCoord = r / (rings.length - 1);
    for (let i = 0; i < n; i++) {
      const [x, y, z] = rings[r][i];
      positions.push(x, y, z);
      uvs.push(i / n, vCoord);
    }
  }

  for (let r = 0; r < rings.length - 1; r++) {
    for (let i = 0; i < n; i++) {
      const next = (i + 1) % n;
      const a = r * n + i;
      const b = r * n + next;
      const cIdx = (r + 1) * n + next;
      const d = (r + 1) * n + i;
      indices.push(a, d, b);
      indices.push(b, d, cIdx);
    }
  }

  // Top cap
  const topCenter = positions.length / 3;
  positions.push(0, yTop, 0);
  uvs.push(0.5, 0.5);
  for (let i = 0; i < n; i++) {
    indices.push(topCenter, i, (i + 1) % n);
  }

  // Bottom cap
  const botCenter = positions.length / 3;
  const botStart = (rings.length - 1) * n;
  positions.push(0, yBot, 0);
  uvs.push(0.5, 0.5);
  for (let i = 0; i < n; i++) {
    indices.push(botCenter, botStart + ((i + 1) % n), botStart + i);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  return toFaceted(geo);
}

/**
 * Extrudes an angular, razor-sharp beveled biomechanical scythe blade, dorsal fin,
 * mandible fang, or celestial war-glaive extending along +Z (blade plane in YZ, thin in X).
 */
function createBeveledScytheGeo(
  length: number,
  width: number,
  thickness: number,
  hookDrop = 0.24,
  serrated = false
): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(0, width * 0.34);
  shape.lineTo(length * 0.34, width * 0.52);
  shape.lineTo(length * 0.72, width * 0.32);
  shape.lineTo(length, -hookDrop * length);
  if (serrated) {
    shape.lineTo(length * 0.76, -width * 0.08 - hookDrop * length * 0.35);
    shape.lineTo(length * 0.68, width * 0.04);
    shape.lineTo(length * 0.46, -width * 0.16);
    shape.lineTo(length * 0.38, -width * 0.04);
    shape.lineTo(length * 0.16, -width * 0.34);
  } else {
    shape.lineTo(length * 0.64, -width * 0.04 - hookDrop * length * 0.25);
    shape.lineTo(length * 0.22, -width * 0.34);
  }
  shape.lineTo(0, -width * 0.24);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: thickness,
    bevelEnabled: true,
    bevelThickness: thickness * 0.48,
    bevelSize: Math.min(width * 0.14, 0.028),
    bevelSegments: 1,
    curveSegments: 1,
  });

  geo.translate(0, 0, -thickness * 0.5);
  geo.rotateY(-Math.PI / 2);
  return toFaceted(geo);
}

/**
 * Faceted angular volcanic crystal spike or swept chitin horn extending along +Y
 * with optional forward/backward lean along Z and lateral curve along X.
 */
function createJaggedSpikeGeo(
  height: number,
  baseRadius: number,
  leanZ = 0,
  leanX = 0,
  sides = 5
): THREE.BufferGeometry {
  const profile: Array<[number, number]> = [
    [baseRadius * 0.92, 0.0],
    [baseRadius, height * 0.16],
    [baseRadius * 0.72, height * 0.52],
    [baseRadius * 0.32, height * 0.82],
    [0.004, height],
  ];
  const geo = createFacetedPodGeo(profile, sides, [1.0, 1.0, 1.22], true);
  if (leanZ !== 0 || leanX !== 0) {
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const y = pos.getY(i);
      const t = Math.max(0, y / Math.max(0.001, height));
      const curve = t * t;
      pos.setZ(i, pos.getZ(i) + leanZ * curve);
      pos.setX(i, pos.getX(i) + leanX * curve);
    }
    pos.needsUpdate = true;
    geo.computeVertexNormals();
  }
  return geo;
}

/**
 * Sharp multi-faceted biomechanical wing-blade extending along +X (mirror with scale.x = -1).
 * Features a crisp swept leading edge, notched trailing vane, and beveled dihedral profile.
 */
function createBeveledWingBladeGeo(
  span: number,
  chord: number,
  thickness: number,
  sweepBack = 0.36,
  camber = 0.14
): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(0, chord * 0.4);
  shape.lineTo(span * 0.38, chord * 0.52);
  shape.lineTo(span * 0.76, chord * 0.16 - sweepBack * span * 0.45);
  shape.lineTo(span, -sweepBack * span);
  shape.lineTo(span * 0.72, -chord * 0.36 - sweepBack * span * 0.55);
  shape.lineTo(span * 0.56, -chord * 0.22 - sweepBack * span * 0.32);
  shape.lineTo(span * 0.24, -chord * 0.44);
  shape.lineTo(0, -chord * 0.34);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: thickness,
    bevelEnabled: true,
    bevelThickness: thickness * 0.44,
    bevelSize: Math.min(chord * 0.055, 0.025),
    bevelSegments: 1,
    curveSegments: 1,
  });

  geo.translate(0, 0, -thickness * 0.5);
  geo.rotateX(Math.PI / 2);

  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const u = Math.max(0, Math.min(1, x / Math.max(0.001, span)));
    const arch = Math.sin(u * Math.PI) * camber - u * u * camber * 0.38;
    pos.setY(i, y + arch);
  }
  pos.needsUpdate = true;
  return toFaceted(geo);
}

/**
 * Sweeps a faceted angular cross-section (5–6 sides by default) along a 3D CatmullRomCurve3.
 * Produces sharp chitinous curved horns, articulated insect limbs, bone ribs, and tentacles.
 */
function createTaperedTubeGeo(
  controlPoints: Array<[number, number, number]>,
  radiusFn: (t: number) => number,
  tubularSegs = 9,
  radialSegs = 5,
  aspect: [number, number] = [1, 1],
  faceted = true
): THREE.BufferGeometry {
  const curve = new THREE.CatmullRomCurve3(
    controlPoints.map(([x, y, z]) => new THREE.Vector3(x, y, z))
  );
  const frames = curve.computeFrenetFrames(tubularSegs, false);

  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  const ringStride = radialSegs + 1;
  const p = new THREE.Vector3();
  const v = new THREE.Vector3();

  for (let i = 0; i <= tubularSegs; i++) {
    const t = i / tubularSegs;
    curve.getPointAt(t, p);
    const N = frames.normals[i];
    const B = frames.binormals[i];
    const r = Math.max(0.003, radiusFn(t));

    for (let j = 0; j <= radialSegs; j++) {
      const u = j / radialSegs;
      const theta = u * Math.PI * 2;
      const cos = Math.cos(theta) * r * aspect[0];
      const sin = Math.sin(theta) * r * aspect[1];

      v.copy(p).addScaledVector(N, cos).addScaledVector(B, sin);
      positions.push(v.x, v.y, v.z);
      uvs.push(u, t);
    }
  }

  for (let i = 0; i < tubularSegs; i++) {
    for (let j = 0; j < radialSegs; j++) {
      const a = i * ringStride + j;
      const b = (i + 1) * ringStride + j;
      const c = (i + 1) * ringStride + (j + 1);
      const d = i * ringStride + (j + 1);
      indices.push(a, d, b);
      indices.push(b, d, c);
    }
  }

  const startCenterIdx = positions.length / 3;
  const pStart = curve.getPointAt(0);
  positions.push(pStart.x, pStart.y, pStart.z);
  uvs.push(0.5, 0);
  for (let j = 0; j < radialSegs; j++) {
    indices.push(startCenterIdx, j + 1, j);
  }

  const endCenterIdx = positions.length / 3;
  const pEnd = curve.getPointAt(1);
  const lastRingStart = tubularSegs * ringStride;
  positions.push(pEnd.x, pEnd.y, pEnd.z);
  uvs.push(0.5, 1);
  for (let j = 0; j < radialSegs; j++) {
    indices.push(endCenterIdx, lastRingStart + j, lastRingStart + j + 1);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  return faceted ? toFaceted(geo) : (geo.computeVertexNormals(), geo);
}

// ============================================================================
// Material Palette Factory (PBR Obsidian Chitin + Gunmetal Frame + HDR Glow)
// ============================================================================

interface EnemyPalette {
  /** Primary glossy obsidian carapace (flashable per-instance) */
  obsidian: THREE.MeshStandardMaterial;
  /** Secondary sculpted chitin / bone armor (flashable per-instance) */
  chitin: THREE.MeshStandardMaterial;
  /** Dark gunmetal/basalt inner frame (flashable per-instance) */
  frame: THREE.MeshStandardMaterial;
  /** HDR bioluminescent accent seams & vents (shared & cached, NOT flashable) */
  glow: THREE.MeshStandardMaterial;
  /** Blazing HDR recessed eyes & weakspots (shared & cached, NOT flashable) */
  eye: THREE.MeshStandardMaterial;
}

function createEnemyPalette(
  cacheTag: string,
  flashables: FlashableMatEntry[],
  opts: {
    obsidianBase: string;
    obsidianVein: string;
    chitinBase: string;
    chitinVein: string;
    frameHex?: string;
    glowHex: string;
    eyeHex?: string;
    glowIntensity?: number;
    eyeIntensity?: number;
    obsidianRoughness?: number;
    metalness?: number;
  }
): EnemyPalette {
  const obsPbr = getChitinPBR(opts.obsidianBase, opts.obsidianVein);
  const chiPbr = getChitinPBR(opts.chitinBase, opts.chitinVein);

  const obsidian = registerFlashable(
    flashables,
    new THREE.MeshStandardMaterial({
      color: '#ffffff',
      map: obsPbr.map,
      bumpMap: obsPbr.bumpMap,
      bumpScale: 0.09,
      roughnessMap: obsPbr.roughnessMap,
      emissive: 0x000000,
      roughness: opts.obsidianRoughness ?? 0.34,
      metalness: opts.metalness ?? 0.48,
    })
  );

  const chitin = registerFlashable(
    flashables,
    new THREE.MeshStandardMaterial({
      color: '#ffffff',
      map: chiPbr.map,
      bumpMap: chiPbr.bumpMap,
      bumpScale: 0.07,
      roughnessMap: chiPbr.roughnessMap,
      emissive: 0x000000,
      roughness: 0.4,
      metalness: 0.38,
    })
  );

  const frame = registerFlashable(
    flashables,
    new THREE.MeshStandardMaterial({
      color: opts.frameHex ?? '#1a202c',
      emissive: 0x000000,
      roughness: 0.46,
      metalness: 0.62,
    })
  );

  const glowIntensity = opts.glowIntensity ?? 2.05;
  const glow = cachedMat(
    `glow_${cacheTag}_${opts.glowHex}_${glowIntensity}`,
    () =>
      new THREE.MeshStandardMaterial({
        color: opts.glowHex,
        emissive: opts.glowHex,
        emissiveIntensity: glowIntensity,
        roughness: 0.18,
        metalness: 0.1,
      })
  );

  const eyeColor = opts.eyeHex ?? opts.glowHex;
  const eyeIntensity = opts.eyeIntensity ?? 2.4;
  const eye = cachedMat(
    `eye_${cacheTag}_${eyeColor}_${eyeIntensity}`,
    () =>
      new THREE.MeshStandardMaterial({
        color: '#ffffff',
        emissive: eyeColor,
        emissiveIntensity: eyeIntensity,
        roughness: 0.12,
        metalness: 0.05,
      })
  );

  return { obsidian, chitin, frame, glow, eye };
}

// ============================================================================
// Articulated 2-Segment Faceted Insect / Walker Leg Helper
// ============================================================================

interface ArticulatedLegRef {
  hip: THREE.Group;
  knee: THREE.Group;
  side: -1 | 1;
  baseHipY: number;
  baseHipZ: number;
  baseKneeZ: number;
}

function buildArticulatedLeg(
  parent: THREE.Object3D,
  opts: {
    hipPos: [number, number, number];
    side: -1 | 1;
    femurGeo: THREE.BufferGeometry;
    tibiaGeo: THREE.BufferGeometry;
    kneePos: [number, number, number];
    femurMat: THREE.Material;
    tibiaMat: THREE.Material;
    jointMat?: THREE.Material;
    jointRadius?: number;
    yawOffset?: number;
  }
): ArticulatedLegRef {
  const hip = new THREE.Group();
  hip.position.set(opts.hipPos[0], opts.hipPos[1], opts.hipPos[2]);
  hip.rotation.y = opts.yawOffset ?? 0;

  const femur = new THREE.Mesh(opts.femurGeo, opts.femurMat);
  if (opts.side < 0) femur.scale.x = -1;
  hip.add(femur);

  const knee = new THREE.Group();
  knee.position.set(opts.side * opts.kneePos[0], opts.kneePos[1], opts.kneePos[2]);

  if (opts.jointMat) {
    const jointGem = new THREE.Mesh(
      cachedGeo('leg_joint_oct', () => new THREE.OctahedronGeometry(1, 0)),
      opts.jointMat
    );
    jointGem.scale.setScalar(opts.jointRadius ?? 0.062);
    knee.add(jointGem);
  }

  const tibia = new THREE.Mesh(opts.tibiaGeo, opts.tibiaMat);
  if (opts.side < 0) tibia.scale.x = -1;
  knee.add(tibia);

  hip.add(knee);
  parent.add(hip);

  return {
    hip,
    knee,
    side: opts.side,
    baseHipY: hip.rotation.y,
    baseHipZ: hip.rotation.z,
    baseKneeZ: knee.rotation.z,
  };
}

// ============================================================================
// Main Export: Create Any of the 9 AAA Sculpted Enemy & Boss Rigs
// ============================================================================

export function createEnemyMesh(id: EnemyId): EnemyVisualRig {
  const cfg = ENEMIES[id];
  const group = new THREE.Group();
  group.name = `Enemy_${id}`;

  const bodyRoot = new THREE.Group();
  group.add(bodyRoot);

  const flashables: FlashableMatEntry[] = [];
  const shaderMaterials: THREE.ShaderMaterial[] = [];
  const noShadowMeshes: THREE.Object3D[] = [];
  const batchJobs: Array<{ root: THREE.Object3D; skip?: THREE.Object3D[] }> = [];
  const animators: Array<(time: number, dt: number, moveSpeed: number) => void> = [];

  // Grounded radial contact shadow disc beneath EVERY enemy and boss (y = 0.03)
  const baseShadowRadius =
    cfg.collisionRadius * (cfg.isFlying ? (cfg.isBoss ? 1.38 : 1.48) : cfg.isBoss ? 1.34 : 1.38);
  const shadowDisc = new THREE.Mesh(
    cachedGeo('unit_contact_shadow_plane', () => new THREE.PlaneGeometry(2, 2)),
    getContactShadowMaterial(cfg.isFlying, cfg.isBoss)
  );
  shadowDisc.rotation.x = -Math.PI / 2;
  shadowDisc.position.y = 0.03;
  shadowDisc.scale.set(baseShadowRadius, baseShadowRadius, 1);
  shadowDisc.castShadow = false;
  shadowDisc.receiveShadow = false;
  group.add(shadowDisc);

  let hpBarY = 2.0;
  let hpBarWidth = cfg.isBoss ? 4.6 : 1.55;
  let hpBarHeight = cfg.isBoss ? 0.34 : 0.18;

  switch (id) {
    // ========================================================================
    // 1. SKITTERLING (虚空爬虫) — Razor-Backed 6-Legged Chitinous Stalker
    // ========================================================================
    case 'skitterling': {
      const pal = createEnemyPalette('skit', flashables, {
        obsidianBase: '#161b22',
        obsidianVein: '#22c55e',
        chitinBase: '#1e3026',
        chitinVein: '#4ade80',
        frameHex: '#1a202c',
        glowHex: '#4ade80',
        eyeHex: '#a7f3d0',
        glowIntensity: 2.05,
        eyeIntensity: 2.5,
        obsidianRoughness: 0.34,
        metalness: 0.48,
      });

      const torsoGroup = new THREE.Group();
      bodyRoot.add(torsoGroup);

      // Dark gunmetal inner endoskeleton spine
      const spineFrameGeo = cachedGeo('skit_inner_frame', () => {
        const g = createFacetedPodGeo(
          [
            [0.05, -0.45],
            [0.2, -0.18],
            [0.24, 0.12],
            [0.18, 0.38],
            [0.06, 0.48],
          ],
          6,
          [1.0, 1.0, 0.62],
          true
        );
        g.rotateX(Math.PI / 2);
        return g;
      });
      const spineFrame = new THREE.Mesh(spineFrameGeo, pal.frame);
      spineFrame.position.set(0, 0.42, 0.06);
      torsoGroup.add(spineFrame);

      // 3 Overlapping beveled chevron dorsal carapace plates + serrated dorsal razor spines
      const dorsalPlateGeo = cachedGeo('skit_dorsal_chevron', () =>
        createChevronArmorPlateGeo(0.62, 0.38, 0.055, 0.16, 0.06, 0.54, 0.86, 0.075, 0.2)
      );
      const dorsalRazorGeo = cachedGeo('skit_dorsal_razor', () =>
        createBeveledScytheGeo(0.28, 0.12, 0.028, -0.22, false)
      );
      const seamGlowGeo = cachedGeo('skit_seam_glow', () =>
        createBeveledArmorBlockGeo(0.32, 0.38, 0.055, 0.055, 0.055, 0.2, true)
      );

      for (let i = 0; i < 3; i++) {
        const plate = new THREE.Mesh(dorsalPlateGeo, i % 2 === 0 ? pal.obsidian : pal.chitin);
        plate.position.set(0, 0.62 - i * 0.055, 0.3 - i * 0.25);
        plate.rotation.x = 0.16 - i * 0.15;
        plate.scale.set(1.04 - i * 0.09, 1, 1.0 - i * 0.06);
        torsoGroup.add(plate);

        const spine = new THREE.Mesh(dorsalRazorGeo, pal.obsidian);
        spine.position.set(0, 0.66 - i * 0.05, 0.24 - i * 0.25);
        spine.rotation.x = -1.9 - i * 0.12;
        spine.scale.setScalar(1.0 - i * 0.14);
        torsoGroup.add(spine);

        if (i < 2) {
          const seam = new THREE.Mesh(seamGlowGeo, pal.glow);
          seam.position.set(0, 0.56 - i * 0.05, 0.17 - i * 0.25);
          torsoGroup.add(seam);
        }
      }

      // Faceted glowing toxic-emerald abdomen core caged under 3 angular obsidian ribs
      const abdGroup = new THREE.Group();
      abdGroup.position.set(0, 0.49, -0.22);
      abdGroup.rotation.x = 0.2;
      torsoGroup.add(abdGroup);

      const abdomenGeo = cachedGeo('skit_abdomen_faceted', () => {
        const g = createFacetedPodGeo(
          [
            [0.05, 0.0],
            [0.24, -0.15],
            [0.33, -0.36],
            [0.29, -0.58],
            [0.16, -0.82],
            [0.02, -0.98],
          ],
          6,
          [0.92, 1.0, 0.78],
          true
        );
        g.rotateX(Math.PI / 2);
        return g;
      });
      const abdomen = new THREE.Mesh(abdomenGeo, pal.glow);
      abdGroup.add(abdomen);

      const ribGeo = cachedGeo('skit_abd_rib', () =>
        createTaperedTubeGeo(
          [
            [-0.31, -0.06, 0],
            [-0.26, 0.18, 0.03],
            [0, 0.28, 0.06],
            [0.26, 0.18, 0.03],
            [0.31, -0.06, 0],
          ],
          (t) => 0.044 * (0.55 + Math.sin(t * Math.PI) * 0.65),
          8,
          5,
          [0.9, 1.4],
          true
        )
      );
      const ribZ = [-0.2, -0.44, -0.68];
      const ribS = [0.88, 1.08, 0.76];
      for (let i = 0; i < 3; i++) {
        const rib = new THREE.Mesh(ribGeo, pal.obsidian);
        rib.position.set(0, 0.03, ribZ[i]);
        rib.scale.setScalar(ribS[i]);
        abdGroup.add(rib);
      }

      // Angular V-shaped beveled brow head + recessed predator eyes + razor scythe mandibles
      const headBrowGeo = cachedGeo('skit_head_brow', () =>
        createChevronArmorPlateGeo(0.46, 0.36, 0.06, 0.12, 0.06, 0.42, 0.9, 0.05, 0.1)
      );
      const headBrow = new THREE.Mesh(headBrowGeo, pal.obsidian);
      headBrow.position.set(0, 0.56, 0.5);
      headBrow.rotation.x = 0.28;
      torsoGroup.add(headBrow);

      const eyeSlitGeo = cachedGeo('skit_eye_slit', () => new THREE.OctahedronGeometry(0.052, 0));
      for (const side of [-1, 1]) {
        const mainEye = new THREE.Mesh(eyeSlitGeo, pal.eye);
        mainEye.position.set(side * 0.11, 0.49, 0.55);
        mainEye.scale.set(1.25, 0.6, 1.1);
        mainEye.rotation.y = side * 0.25;
        torsoGroup.add(mainEye);

        const outerEye = new THREE.Mesh(eyeSlitGeo, pal.eye);
        outerEye.position.set(side * 0.2, 0.47, 0.46);
        outerEye.scale.set(0.82, 0.48, 0.85);
        torsoGroup.add(outerEye);
      }

      const mandibleGeo = cachedGeo('skit_mandible_blade', () =>
        createBeveledScytheGeo(0.52, 0.15, 0.035, 0.06, true)
      );
      const mandibles: THREE.Group[] = [];
      for (const side of [-1, 1] as const) {
        const mPivot = new THREE.Group();
        mPivot.position.set(side * 0.14, 0.39, 0.46);
        const fang = new THREE.Mesh(mandibleGeo, pal.chitin);
        fang.rotation.z = side * (Math.PI / 2 - 0.18);
        fang.rotation.y = -side * 0.24;
        mPivot.add(fang);
        torsoGroup.add(mPivot);
        mandibles.push(mPivot);
      }

      // 6 Articulated faceted chitin stalker legs touching y = 0
      const femurGeo = cachedGeo('skit_femur', () =>
        createTaperedTubeGeo(
          [
            [0, 0, 0],
            [0.18, 0.16, 0.02],
            [0.36, 0.16, 0.03],
          ],
          (t) => 0.06 * (1 - t * 0.25),
          6,
          5,
          [0.9, 1.25],
          true
        )
      );
      const tibiaGeo = cachedGeo('skit_tibia', () =>
        createTaperedTubeGeo(
          [
            [0, 0, 0],
            [0.16, -0.22, 0.02],
            [0.28, -0.56, 0.04],
          ],
          (t) => 0.052 * (1 - t * 0.82),
          7,
          5,
          [0.75, 1.35],
          true
        )
      );

      const legs: ArticulatedLegRef[] = [];
      const legZ = [0.28, 0.0, -0.24];
      const legYaw = [0.5, 0.02, -0.52];
      for (let i = 0; i < 3; i++) {
        for (const side of [-1, 1] as const) {
          legs.push(
            buildArticulatedLeg(torsoGroup, {
              hipPos: [side * 0.23, 0.4, legZ[i]],
              side,
              femurGeo,
              tibiaGeo,
              kneePos: [0.36, 0.16, 0.03],
              femurMat: pal.obsidian,
              tibiaMat: pal.chitin,
              jointMat: pal.glow,
              jointRadius: 0.045,
              yawOffset: side * legYaw[i],
            })
          );
        }
      }

      bodyRoot.scale.setScalar(cfg.visualScale);
      hpBarY = 1.48;
      hpBarWidth = 1.4;

      batchJobs.push(
        { root: abdGroup },
        {
          root: torsoGroup,
          skip: [abdGroup, ...mandibles, ...legs.map((l) => l.hip)],
        }
      );

      animators.push((time, _dt, moveSpeed) => {
        const freq = 14.2 + moveSpeed * 1.65;
        for (let i = 0; i < legs.length; i++) {
          const leg = legs[i];
          const pairIdx = Math.floor(i / 2);
          const tripod = (pairIdx + (leg.side > 0 ? 1 : 0)) % 2 === 0 ? 0 : Math.PI;
          const phase = time * freq + tripod;
          const sweep = Math.sin(phase);
          const lift = Math.max(0, Math.cos(phase));
          leg.hip.rotation.y = leg.baseHipY + sweep * 0.36 * leg.side;
          leg.hip.rotation.z = leg.baseHipZ + lift * 0.28 * leg.side;
          leg.knee.rotation.z = leg.baseKneeZ - lift * 0.32 * leg.side;
        }
        torsoGroup.position.y = Math.abs(Math.sin(time * freq * 0.5)) * 0.06;
        torsoGroup.rotation.x = Math.min(0.14, moveSpeed * 0.015) + Math.sin(time * freq) * 0.03;

        const p = 1 + Math.sin(time * 7.5) * 0.07;
        abdGroup.scale.set(p, 1 / Math.sqrt(p), p);
        const snap = Math.sin(time * 9.5) * 0.18;
        mandibles[0].rotation.y = snap;
        mandibles[1].rotation.y = -snap;
      });
      break;
    }

    // ========================================================================
    // 2. CARAPACE BRUTE (重甲掘进兽) — Low-Slung Armored Rhino-Beetle Juggernaut
    // ========================================================================
    case 'carapace_brute': {
      const pal = createEnemyPalette('brute', flashables, {
        obsidianBase: '#181520',
        obsidianVein: '#f97316',
        chitinBase: '#331d17',
        chitinVein: '#fb923c',
        frameHex: '#1f2430',
        glowHex: '#ff6b1a',
        eyeHex: '#fde047',
        glowIntensity: 2.15,
        eyeIntensity: 2.5,
        obsidianRoughness: 0.32,
        metalness: 0.52,
      });

      const chassisPivot = new THREE.Group();
      chassisPivot.position.set(0, 0.72, 0);
      bodyRoot.add(chassisPivot);

      // Dark gunmetal inner siege chassis block
      const innerHullGeo = cachedGeo('brute_inner_hull', () => {
        const g = createBeveledArmorBlockGeo(1.02, 0.92, 1.48, 1.32, 0.62, 0.26, true);
        return g;
      });
      const innerHull = new THREE.Mesh(innerHullGeo, pal.frame);
      innerHull.position.set(0, 0.02, -0.06);
      chassisPivot.add(innerHull);

      // 4 Overlapping stepped beveled obsidian dorsal carapace plates + glowing magma seam vents
      const dorsalShellGeo = cachedGeo('brute_dorsal_chevron', () =>
        createChevronArmorPlateGeo(1.48, 0.58, 0.13, 0.34, 0.08, 0.72, 0.92, 0.12, 0.16)
      );
      const dorsalVentGeo = cachedGeo('brute_dorsal_vent', () =>
        createBeveledArmorBlockGeo(0.76, 0.84, 0.09, 0.09, 0.08, 0.18, true)
      );

      for (let p = 0; p < 4; p++) {
        const scaleX = 1.06 - p * 0.1;
        const plate = new THREE.Mesh(dorsalShellGeo, p % 2 === 0 ? pal.obsidian : pal.chitin);
        plate.position.set(0, 0.56 - p * 0.08, 0.38 - p * 0.38);
        plate.rotation.x = 0.12 - p * 0.18;
        plate.scale.set(scaleX, 1.0, 1.0 - p * 0.05);
        chassisPivot.add(plate);

        if (p < 3) {
          const vent = new THREE.Mesh(dorsalVentGeo, pal.glow);
          vent.position.set(0, 0.44 - p * 0.08, 0.18 - p * 0.38);
          vent.scale.set(1.0 - p * 0.12, 1, 1);
          chassisPivot.add(vent);
        }
      }

      // Twin armored molten shoulder vent cowls with glowing radiator fins
      const ventCowlGeo = cachedGeo('brute_vent_cowl', () =>
        createBeveledArmorBlockGeo(0.36, 0.44, 0.56, 0.64, 0.34, 0.28, true)
      );
      const ventGrateGeo = cachedGeo('brute_vent_grate', () =>
        createBeveledArmorBlockGeo(0.24, 0.24, 0.1, 0.1, 0.2, 0.15, true)
      );
      for (const side of [-1, 1]) {
        const cowl = new THREE.Mesh(ventCowlGeo, pal.obsidian);
        cowl.position.set(side * 0.72, 0.4, 0.18);
        cowl.rotation.set(-0.22, side * 0.18, -side * 0.38);
        chassisPivot.add(cowl);

        for (let g = 0; g < 2; g++) {
          const grate = new THREE.Mesh(ventGrateGeo, pal.glow);
          grate.position.set(side * (0.78 + g * 0.04), 0.38 - g * 0.06, 0.24 - g * 0.22);
          grate.rotation.z = -side * 0.38;
          chassisPivot.add(grate);
        }
      }

      // MASSIVE BEVELED OBSIDIAN BATTERING-RAM PROW + RHINO HORN & TUSKS (+Z)
      const prowGroup = new THREE.Group();
      prowGroup.position.set(0, 0.04, 0.74);
      chassisPivot.add(prowGroup);

      const ramShieldGeo = cachedGeo('brute_ram_shield', () =>
        createChevronArmorPlateGeo(1.36, 0.86, 0.18, 0.24, 0.14, 0.48, 0.94, 0.14, 0.08)
      );
      const ramShield = new THREE.Mesh(ramShieldGeo, pal.obsidian);
      ramShield.position.set(0, 0.24, 0.14);
      ramShield.rotation.x = 0.52;
      prowGroup.add(ramShield);

      // Reinforced lower siege plow wedge
      const lowerPlowGeo = cachedGeo('brute_lower_plow', () =>
        createBeveledArmorBlockGeo(0.84, 1.06, 0.44, 0.54, 0.32, 0.32, true)
      );
      const lowerPlow = new THREE.Mesh(lowerPlowGeo, pal.chitin);
      lowerPlow.position.set(0, -0.08, 0.18);
      lowerPlow.rotation.x = 0.24;
      prowGroup.add(lowerPlow);

      // Glowing molten impact core slit across prow brow
      const prowSlit = new THREE.Mesh(
        cachedGeo('brute_prow_slit', () =>
          createBeveledArmorBlockGeo(0.68, 0.58, 0.08, 0.08, 0.07, 0.2, true)
        ),
        pal.glow
      );
      prowSlit.position.set(0, 0.08, 0.42);
      prowGroup.add(prowSlit);

      // 4 Recessed blazing amber-gold predator eyes beneath prow overhang
      const bEyeGeo = cachedGeo('brute_eye_oct', () => new THREE.OctahedronGeometry(0.065, 0));
      for (const side of [-1, 1]) {
        const e1 = new THREE.Mesh(bEyeGeo, pal.eye);
        e1.position.set(side * 0.22, 0.11, 0.42);
        e1.scale.set(1.4, 0.55, 0.85);
        prowGroup.add(e1);

        const e2 = new THREE.Mesh(bEyeGeo, pal.eye);
        e2.position.set(side * 0.38, 0.14, 0.32);
        e2.scale.set(0.95, 0.48, 0.75);
        prowGroup.add(e2);
      }

      // Colossal central rhino-beetle siege ramming horn + twin forward cheek tusks
      const mainHornGeo = cachedGeo('brute_main_rhino_horn', () =>
        createTaperedTubeGeo(
          [
            [0, -0.04, 0.22],
            [0, 0.08, 0.56],
            [0, 0.34, 0.86],
            [0, 0.68, 0.96],
          ],
          (t) => 0.145 * (1 - t * 0.86),
          9,
          5,
          [0.72, 1.35],
          true
        )
      );
      prowGroup.add(new THREE.Mesh(mainHornGeo, pal.obsidian));

      const sideTuskGeo = cachedGeo('brute_side_tusk', () =>
        createTaperedTubeGeo(
          [
            [0.34, -0.1, 0.14],
            [0.54, -0.06, 0.46],
            [0.44, 0.16, 0.72],
          ],
          (t) => 0.105 * (1 - t * 0.85),
          8,
          5,
          [0.82, 1.2],
          true
        )
      );
      for (const side of [-1, 1]) {
        const tusk = new THREE.Mesh(sideTuskGeo, pal.chitin);
        if (side < 0) tusk.scale.x = -1;
        prowGroup.add(tusk);
      }

      // 4 HEAVY PISTON-LIKE ARMORED JUGGERNAUT LEGS planted solidly at y = 0
      const upperPistonGeo = cachedGeo('brute_leg_upper', () =>
        createBeveledArmorBlockGeo(0.38, 0.32, 0.44, 0.36, 0.36, 0.28, false)
      );
      const lowerPistonGeo = cachedGeo('brute_leg_lower', () =>
        createBeveledArmorBlockGeo(0.32, 0.44, 0.36, 0.52, 0.42, 0.26, false)
      );
      const pistonRodGeo = cachedGeo('brute_piston_rod', () =>
        new THREE.CylinderGeometry(0.055, 0.055, 0.34, 6)
      );
      const clawToeGeo = cachedGeo('brute_foot_claw', () =>
        createJaggedSpikeGeo(0.26, 0.075, 0.12, 0, 5)
      );

      const bruteLegs: Array<{ hip: THREE.Group; knee: THREE.Group; side: -1 | 1; isFront: boolean }> = [];
      const legSpecs: Array<{ x: number; z: number; side: -1 | 1; isFront: boolean }> = [
        { x: -0.78, z: 0.42, side: -1, isFront: true },
        { x: 0.78, z: 0.42, side: 1, isFront: true },
        { x: -0.74, z: -0.48, side: -1, isFront: false },
        { x: 0.74, z: -0.48, side: 1, isFront: false },
      ];

      for (const ls of legSpecs) {
        const hip = new THREE.Group();
        hip.position.set(ls.x, 0.72, ls.z);

        const upperArmor = new THREE.Mesh(upperPistonGeo, pal.chitin);
        upperArmor.position.set(ls.side * 0.06, 0.04, 0);
        upperArmor.rotation.z = ls.side * 0.18;
        hip.add(upperArmor);

        // Glowing hydraulic piston actuator rod visible in the joint recess
        const pistonRod = new THREE.Mesh(pistonRodGeo, pal.glow);
        pistonRod.position.set(ls.side * 0.18, -0.24, 0.1);
        hip.add(pistonRod);

        const knee = new THREE.Group();
        knee.position.set(ls.side * 0.12, -0.3, 0.02);

        const lowerArmor = new THREE.Mesh(lowerPistonGeo, pal.obsidian);
        knee.add(lowerArmor);

        // Twin front siege-foot claws planted at y = 0
        for (const cSide of [-1, 1]) {
          const toe = new THREE.Mesh(clawToeGeo, pal.frame);
          toe.position.set(cSide * 0.12, -0.38, 0.22);
          toe.rotation.x = Math.PI * 0.42;
          knee.add(toe);
        }

        hip.add(knee);
        bodyRoot.add(hip);
        bruteLegs.push({ hip, knee, side: ls.side, isFront: ls.isFront });
      }

      // Armored rear exhaust bumper
      const rearBumper = new THREE.Mesh(
        cachedGeo('brute_rear_bumper', () =>
          createChevronArmorPlateGeo(0.92, 0.44, 0.12, 0.22, 0.12, 0.68, 0.82, 0.08, 0.14)
        ),
        pal.obsidian
      );
      rearBumper.position.set(0, 0.04, -0.84);
      rearBumper.rotation.x = -0.85;
      chassisPivot.add(rearBumper);

      bodyRoot.scale.setScalar(cfg.visualScale);
      hpBarY = 3.45;
      hpBarWidth = 2.15;

      batchJobs.push(
        ...bruteLegs.map((l) => ({ root: l.knee })),
        { root: prowGroup },
        { root: chassisPivot, skip: [prowGroup] }
      );

      animators.push((time, _dt, moveSpeed) => {
        const stomp = time * (4.6 + moveSpeed * 0.65);
        for (let i = 0; i < bruteLegs.length; i++) {
          const leg = bruteLegs[i];
          const phase = stomp + (leg.isFront ? 0 : Math.PI * 0.85) + (leg.side > 0 ? Math.PI : 0);
          const s = Math.sin(phase);
          const lift = Math.max(0, Math.cos(phase));
          leg.hip.rotation.x = s * 0.36;
          leg.knee.rotation.x = -lift * 0.28;
        }
        const heave = Math.sin(stomp * 2);
        chassisPivot.position.y = 0.72 + Math.abs(heave) * 0.06;
        chassisPivot.rotation.z = Math.sin(stomp) * 0.055;
        chassisPivot.rotation.x = Math.min(0.14, 0.04 + moveSpeed * 0.015) + heave * 0.025;
        prowGroup.rotation.x = Math.sin(time * 3.8) * 0.06;
      });
      break;
    }

    // ========================================================================
    // 3. SPORE SPITTER (蚀酸喷射虫) — Hunched Bio-Mortar Artillery Walker
    // ========================================================================
    case 'spore_spitter': {
      const pal = createEnemyPalette('spit', flashables, {
        obsidianBase: '#16201a',
        obsidianVein: '#84cc16',
        chitinBase: '#27381a',
        chitinVein: '#a3e635',
        frameHex: '#1c2420',
        glowHex: '#a3e635',
        eyeHex: '#ecfccb',
        glowIntensity: 2.1,
        eyeIntensity: 2.45,
        obsidianRoughness: 0.34,
        metalness: 0.44,
      });

      const chassis = new THREE.Group();
      chassis.position.set(0, 0.88, 0);
      bodyRoot.add(chassis);

      // Hunched faceted gunmetal-obsidian thorax chassis + armored collar shield
      const thoraxGeo = cachedGeo('spit_thorax_faceted', () => {
        const g = createFacetedPodGeo(
          [
            [0.08, -0.48],
            [0.38, -0.24],
            [0.46, 0.08],
            [0.38, 0.36],
            [0.2, 0.56],
          ],
          8,
          [1.06, 1.0, 0.76],
          true
        );
        g.rotateX(Math.PI / 2 - 0.22);
        return g;
      });
      chassis.add(new THREE.Mesh(thoraxGeo, pal.frame));

      const frontCollarGeo = cachedGeo('spit_front_collar', () =>
        createChevronArmorPlateGeo(0.92, 0.56, 0.09, 0.22, 0.08, 0.58, 0.88, 0.09, 0.14)
      );
      const frontCollar = new THREE.Mesh(frontCollarGeo, pal.obsidian);
      frontCollar.position.set(0, 0.26, 0.32);
      frontCollar.rotation.x = 0.35;
      chassis.add(frontCollar);

      // Translucent Glowing Acid-Green Bulbous Dorsal Sac (EnergyCore inner + translucent outer shell)
      const sacCoreMat = createEnergyCoreMaterial('#d9f99d', '#15803d');
      sacCoreMat.uniforms.uIntensity.value = 1.85;
      shaderMaterials.push(sacCoreMat);

      const sacOuterMat = cachedMat(
        'spit_sac_membrane',
        () =>
          new THREE.MeshStandardMaterial({
            color: '#a3e635',
            emissive: '#65a30d',
            emissiveIntensity: 0.85,
            roughness: 0.14,
            metalness: 0.05,
            transparent: true,
            opacity: 0.42,
          })
      );

      const sacCoreGeo = cachedGeo('spit_plasma_sac_core', () =>
        createFacetedPodGeo(
          [
            [0.08, -0.44],
            [0.42, -0.3],
            [0.58, -0.02],
            [0.54, 0.28],
            [0.36, 0.52],
            [0.14, 0.64],
            [0.03, 0.68],
          ],
          10,
          [0.98, 1.0, 1.16],
          false
        )
      );
      const sacGroup = new THREE.Group();
      sacGroup.position.set(0, 0.48, -0.24);
      sacGroup.rotation.x = -0.36;
      chassis.add(sacGroup);

      const plasmaSac = new THREE.Mesh(sacCoreGeo, sacCoreMat);
      sacGroup.add(plasmaSac);

      const outerMembrane = new THREE.Mesh(sacCoreGeo, sacOuterMat);
      outerMembrane.scale.setScalar(1.09);
      sacGroup.add(outerMembrane);
      noShadowMeshes.push(outerMembrane);

      // 5 Heavy Faceted Bone/Chitin Cradle Ribs + Dorsal Spine Barbs clutching the acid sac
      const cageRibGeo = cachedGeo('spit_cage_rib_faceted', () =>
        createTaperedTubeGeo(
          [
            [-0.44, -0.14, 0],
            [-0.68, 0.26, 0.02],
            [-0.46, 0.74, 0.06],
            [0, 0.94, 0.08],
            [0.46, 0.74, 0.06],
            [0.68, 0.26, 0.02],
            [0.44, -0.14, 0],
          ],
          (t) => 0.058 * (0.65 + Math.sin(t * Math.PI) * 0.55),
          12,
          5,
          [0.85, 1.4],
          true
        )
      );
      const ribBarbGeo = cachedGeo('spit_rib_barb', () =>
        createJaggedSpikeGeo(0.24, 0.052, -0.08, 0, 4)
      );

      for (let r = 0; r < 5; r++) {
        const rib = new THREE.Mesh(cageRibGeo, r % 2 === 0 ? pal.obsidian : pal.chitin);
        const f = (r - 2) / 2;
        rib.position.set(0, 0.14 + f * 0.06, -0.26 - f * 0.24);
        rib.rotation.x = -0.38 - f * 0.24;
        const sc = 1.08 - Math.abs(f) * 0.18;
        rib.scale.setScalar(sc);
        chassis.add(rib);

        const barb = new THREE.Mesh(ribBarbGeo, pal.obsidian);
        barb.position.set(0, 0.96 - Math.abs(f) * 0.18, -0.34 - f * 0.26);
        barb.rotation.x = -0.5 - f * 0.2;
        chassis.add(barb);
      }

      // Twin glowing lateral acid-reservoir vials tucked into flanks
      const vialGeo = cachedGeo('spit_acid_vial', () =>
        createFacetedPodGeo(
          [
            [0.04, -0.22],
            [0.12, -0.12],
            [0.12, 0.12],
            [0.04, 0.22],
          ],
          6,
          [1, 1, 1],
          true
        )
      );
      for (const side of [-1, 1]) {
        const vial = new THREE.Mesh(vialGeo, pal.glow);
        vial.position.set(side * 0.52, 0.18, 0.08);
        vial.rotation.x = Math.PI / 2 - 0.35;
        chassis.add(vial);
      }

      // Armored Sculpted Snout Bio-Mortar Cannon (+Z, angled upward)
      const muzzleGroup = new THREE.Group();
      muzzleGroup.position.set(0, 0.2, 0.42);
      chassis.add(muzzleGroup);

      const snoutBarrelGeo = cachedGeo('spit_snout_barrel', () => {
        const g = createBeveledArmorBlockGeo(0.32, 0.42, 0.32, 0.42, 0.78, 0.26, false);
        g.rotateX(-Math.PI / 2 - 0.58);
        return g;
      });
      const snoutBarrel = new THREE.Mesh(snoutBarrelGeo, pal.chitin);
      snoutBarrel.position.set(0, 0.58, 0.66);
      muzzleGroup.add(snoutBarrel);

      // 3 Beveled Armored Mortar Flange Rings along barrel + 4-prong muzzle crown
      const flangeGeo = cachedGeo('spit_barrel_flange', () =>
        new THREE.TorusGeometry(0.22, 0.044, 5, 6)
      );
      for (let f = 0; f < 3; f++) {
        const t = f / 2;
        const flange = new THREE.Mesh(flangeGeo, pal.obsidian);
        flange.position.set(0, 0.14 + t * 0.42, 0.2 + t * 0.46);
        flange.rotation.x = -0.64;
        flange.scale.setScalar(1.06 - t * 0.1);
        muzzleGroup.add(flange);
      }

      const muzzleProngGeo = cachedGeo('spit_muzzle_prong', () =>
        createJaggedSpikeGeo(0.24, 0.055, 0.06, 0, 4)
      );
      for (let k = 0; k < 4; k++) {
        const a = (k / 4) * Math.PI * 2 + Math.PI / 4;
        const prong = new THREE.Mesh(muzzleProngGeo, pal.obsidian);
        prong.position.set(Math.cos(a) * 0.16, 0.58 + Math.sin(a) * 0.11, 0.66 + Math.sin(a) * 0.08);
        prong.rotation.x = 0.85;
        prong.rotation.z = -Math.cos(a) * 0.35;
        muzzleGroup.add(prong);
      }

      const muzzleCore = new THREE.Mesh(
        cachedGeo('spit_muzzle_core_oct', () => new THREE.OctahedronGeometry(0.14, 1)),
        pal.glow
      );
      muzzleCore.position.set(0, 0.62, 0.72);
      muzzleGroup.add(muzzleCore);

      // 3 Clustered blazing acid-lime sensor eyes tucked beneath snout
      const sEyeGeo = cachedGeo('spit_eye_oct', () => new THREE.OctahedronGeometry(0.058, 0));
      const eyeOffsets: Array<[number, number, number]> = [
        [0, -0.02, 0.28],
        [-0.16, -0.06, 0.2],
        [0.16, -0.06, 0.2],
      ];
      for (const [ex, ey, ez] of eyeOffsets) {
        const eye = new THREE.Mesh(sEyeGeo, pal.eye);
        eye.position.set(ex, ey, ez);
        eye.scale.set(1.15, 0.72, 0.9);
        muzzleGroup.add(eye);
      }

      // 4 Splayed Articulated Armored Stabilizer Legs touching y = 0
      const walkerFemurGeo = cachedGeo('spit_femur_faceted', () =>
        createTaperedTubeGeo(
          [
            [0, 0, 0],
            [0.26, 0.36, 0],
            [0.52, 0.42, 0],
          ],
          (t) => 0.08 * (1 - t * 0.22),
          7,
          5,
          [0.85, 1.3],
          true
        )
      );
      const walkerTibiaGeo = cachedGeo('spit_tibia_faceted', () =>
        createTaperedTubeGeo(
          [
            [0, 0, 0],
            [0.2, -0.44, 0],
            [0.32, -1.26, 0],
          ],
          (t) => 0.072 * (1 - t * 0.78),
          8,
          5,
          [0.8, 1.3],
          true
        )
      );

      const legs: ArticulatedLegRef[] = [];
      const legConfigs: Array<{ side: -1 | 1; z: number; yaw: number }> = [
        { side: -1, z: 0.28, yaw: -0.62 },
        { side: 1, z: 0.28, yaw: 0.62 },
        { side: -1, z: -0.28, yaw: 0.66 },
        { side: 1, z: -0.28, yaw: -0.66 },
      ];
      for (const lc of legConfigs) {
        legs.push(
          buildArticulatedLeg(chassis, {
            hipPos: [lc.side * 0.34, -0.04, lc.z],
            side: lc.side,
            femurGeo: walkerFemurGeo,
            tibiaGeo: walkerTibiaGeo,
            kneePos: [0.52, 0.42, 0],
            femurMat: pal.obsidian,
            tibiaMat: pal.chitin,
            jointMat: pal.glow,
            jointRadius: 0.064,
            yawOffset: lc.yaw,
          })
        );
      }

      bodyRoot.scale.setScalar(cfg.visualScale);
      hpBarY = 2.55;
      hpBarWidth = 1.65;

      batchJobs.push(
        { root: muzzleGroup },
        {
          root: chassis,
          skip: [sacGroup, muzzleGroup, ...legs.map((l) => l.hip)],
        }
      );

      animators.push((time, _dt, moveSpeed) => {
        const pulse = 1 + Math.sin(time * 4.4) * 0.1 + Math.sin(time * 9.2) * 0.03;
        sacGroup.scale.set(pulse, 1 / Math.sqrt(pulse), pulse * 1.04);
        muzzleGroup.rotation.x = Math.sin(time * 4.4 - 0.6) * 0.08;

        const w = time * (6.2 + moveSpeed * 0.9);
        for (let i = 0; i < legs.length; i++) {
          const leg = legs[i];
          const diag = i === 0 || i === 3 ? 0 : Math.PI;
          const phase = w + diag;
          const lift = Math.max(0, Math.cos(phase));
          leg.hip.rotation.y = leg.baseHipY + Math.sin(phase) * 0.26 * leg.side;
          leg.hip.rotation.z = leg.baseHipZ + lift * 0.22 * leg.side;
          leg.knee.rotation.z = leg.baseKneeZ - lift * 0.24 * leg.side;
        }
        chassis.position.y = 0.88 + Math.sin(w * 2) * 0.04;
      });
      break;
    }

    // ========================================================================
    // 4. PHASE STALKER (相位猎杀者) — Lean Predatory Mantis-Wraith Assassin
    // ========================================================================
    case 'phase_stalker': {
      const pal = createEnemyPalette('stalk', flashables, {
        obsidianBase: '#151126',
        obsidianVein: '#c084fc',
        chitinBase: '#271842',
        chitinVein: '#d8b4fe',
        frameHex: '#1b162d',
        glowHex: '#d946ef',
        eyeHex: '#f5d0fe',
        glowIntensity: 2.25,
        eyeIntensity: 2.55,
        obsidianRoughness: 0.28,
        metalness: 0.54,
      });

      const torsoRoot = new THREE.Group();
      torsoRoot.position.set(0, 1.08, 0);
      bodyRoot.add(torsoRoot);

      // Lean faceted cyber-mantis inner frame + overlapping beveled chest/collar armor
      const thoraxGeo = cachedGeo('stalk_thorax_faceted', () =>
        createFacetedPodGeo(
          [
            [0.07, -0.44],
            [0.14, -0.18],
            [0.24, 0.06],
            [0.4, 0.34],
            [0.34, 0.52],
            [0.14, 0.62],
          ],
          6,
          [1.08, 1.0, 0.82],
          true
        )
      );
      torsoRoot.add(new THREE.Mesh(thoraxGeo, pal.frame));

      const chestPlateGeo = cachedGeo('stalk_chest_plate', () =>
        createChevronArmorPlateGeo(0.68, 0.62, 0.07, 0.16, 0.1, 0.52, 0.72, 0.09, 0.18)
      );
      const chestPlate = new THREE.Mesh(chestPlateGeo, pal.obsidian);
      chestPlate.position.set(0, 0.28, 0.24);
      chestPlate.rotation.x = Math.PI * 0.46;
      torsoRoot.add(chestPlate);

      // Glowing violet sternum energy core slit
      const chestSlit = new THREE.Mesh(
        cachedGeo('stalk_chest_slit', () => new THREE.OctahedronGeometry(0.11, 0)),
        pal.glow
      );
      chestSlit.scale.set(0.42, 1.8, 0.42);
      chestSlit.position.set(0, 0.3, 0.34);
      torsoRoot.add(chestSlit);

      // Swept-back twin razor dorsal mantis spine blades
      const finGeo = cachedGeo('stalk_back_fin', () =>
        createBeveledScytheGeo(0.68, 0.24, 0.036, 0.12, true)
      );
      for (const side of [-1, 1]) {
        const fin = new THREE.Mesh(finGeo, pal.chitin);
        fin.position.set(side * 0.2, 0.46, -0.14);
        fin.rotation.set(0.76, Math.PI + side * 0.26, side * 0.2);
        torsoRoot.add(fin);
      }

      // Swept Spiked Crest Head + Recessed Blazing Violet Predator Visor
      const headGroup = new THREE.Group();
      headGroup.position.set(0, 0.68, 0.12);
      torsoRoot.add(headGroup);

      const helmCrestGeo = cachedGeo('stalk_helm_crest', () =>
        createChevronArmorPlateGeo(0.42, 0.78, 0.09, 0.16, 0.08, 0.36, 0.58, 0.09, 0.24)
      );
      const helmCrest = new THREE.Mesh(helmCrestGeo, pal.obsidian);
      helmCrest.position.set(0, 0.14, -0.14);
      helmCrest.rotation.x = 0.46;
      headGroup.add(helmCrest);

      const crestSpikeGeo = cachedGeo('stalk_crest_spike', () =>
        createJaggedSpikeGeo(0.48, 0.055, -0.24, 0.06, 4)
      );
      for (const side of [-1, 1]) {
        const sp = new THREE.Mesh(crestSpikeGeo, pal.chitin);
        sp.position.set(side * 0.12, 0.16, -0.16);
        sp.rotation.x = -0.68;
        if (side < 0) sp.scale.x = -1;
        headGroup.add(sp);
      }

      // Razor V-shaped glowing neon-violet predator visor
      const visorGeo = cachedGeo('stalk_visor_v', () =>
        createTaperedTubeGeo(
          [
            [-0.18, 0.04, 0.14],
            [-0.08, 0.01, 0.28],
            [0, -0.01, 0.33],
            [0.08, 0.01, 0.28],
            [0.18, 0.04, 0.14],
          ],
          (t) => 0.036 * (0.55 + Math.sin(t * Math.PI) * 0.55),
          8,
          4,
          [1, 1],
          true
        )
      );
      headGroup.add(new THREE.Mesh(visorGeo, pal.eye));

      // Twin Elongated Glowing Violet Phase-Scythes on Articulated Forearms
      const shoulderGuardGeo = cachedGeo('stalk_sh_guard', () =>
        createChevronArmorPlateGeo(0.32, 0.38, 0.055, 0.14, 0.08, 0.5, 0.8, 0.05, 0.1)
      );
      const armUpperGeo = cachedGeo('stalk_upper_arm', () =>
        createTaperedTubeGeo(
          [
            [0, 0, 0],
            [0.15, -0.18, -0.04],
            [0.18, -0.4, 0.06],
          ],
          (t) => 0.072 * (1 - t * 0.26),
          6,
          5,
          [0.85, 1.2],
          true
        )
      );
      const bladeSpineGeo = cachedGeo('stalk_blade_spine', () =>
        createBeveledScytheGeo(1.12, 0.2, 0.046, 0.22, false)
      );
      const bladeEdgeGeo = cachedGeo('stalk_blade_edge', () =>
        createBeveledScytheGeo(1.32, 0.28, 0.024, 0.26, true)
      );

      const scytheArms: Array<{ shoulder: THREE.Group; elbow: THREE.Group }> = [];
      for (const side of [-1, 1] as const) {
        const shoulder = new THREE.Group();
        shoulder.position.set(side * 0.42, 0.42, 0.06);

        const sGuard = new THREE.Mesh(shoulderGuardGeo, pal.obsidian);
        sGuard.position.set(side * 0.08, 0.1, -0.02);
        sGuard.rotation.z = -side * 0.52;
        shoulder.add(sGuard);

        const upper = new THREE.Mesh(armUpperGeo, pal.frame);
        if (side < 0) upper.scale.x = -1;
        shoulder.add(upper);

        const elbow = new THREE.Group();
        elbow.position.set(side * 0.18, -0.4, 0.06);
        shoulder.add(elbow);

        const spine = new THREE.Mesh(bladeSpineGeo, pal.obsidian);
        spine.position.set(0, 0.04, 0.02);
        elbow.add(spine);

        const edge = new THREE.Mesh(bladeEdgeGeo, pal.glow);
        edge.position.set(side * 0.01, -0.02, 0.07);
        elbow.add(edge);

        torsoRoot.add(shoulder);
        scytheArms.push({ shoulder, elbow });
      }

      // Hovering fractured phase-ring around waist + HoloShield band
      const phaseRingGroup = new THREE.Group();
      phaseRingGroup.position.set(0, -0.04, 0);
      phaseRingGroup.rotation.x = 0.24;
      torsoRoot.add(phaseRingGroup);

      const arcGeo = cachedGeo('stalk_phase_arc', () =>
        new THREE.TorusGeometry(0.68, 0.036, 5, 10, Math.PI * 0.34)
      );
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * Math.PI * 2;
        const seg = new THREE.Mesh(arcGeo, i % 2 === 0 ? pal.obsidian : pal.glow);
        seg.rotation.x = Math.PI / 2;
        seg.rotation.z = a;
        phaseRingGroup.add(seg);

        const shard = new THREE.Mesh(
          cachedGeo('stalk_shard', () => new THREE.OctahedronGeometry(0.088, 0)),
          pal.eye
        );
        shard.position.set(
          Math.cos(a + 0.52) * 0.76,
          0.05 * (i % 2 === 0 ? 1 : -1),
          Math.sin(a + 0.52) * 0.76
        );
        shard.scale.set(0.62, 1.55, 0.62);
        phaseRingGroup.add(shard);
      }

      const holoBandMat = createHoloShieldMaterial('#c084fc', 0.34);
      holoBandMat.uniforms.uHexScale.value = 8.0;
      shaderMaterials.push(holoBandMat);
      const holoBand = new THREE.Mesh(
        cachedGeo('stalk_holo_band', () =>
          new THREE.CylinderGeometry(0.62, 0.62, 0.16, 16, 1, true)
        ),
        holoBandMat
      );
      phaseRingGroup.add(holoBand);
      noShadowMeshes.push(holoBand);

      // Sleek Digitigrade Bounding Legs touching y = 0
      const digiThighGeo = cachedGeo('stalk_thigh_faceted', () =>
        createTaperedTubeGeo(
          [
            [0, 0, 0],
            [0.06, -0.22, 0.18],
            [0.08, -0.42, 0.22],
          ],
          (t) => 0.108 * (1 - t * 0.3),
          6,
          5,
          [0.85, 1.25],
          true
        )
      );
      const digiShinGeo = cachedGeo('stalk_shin_faceted', () =>
        createTaperedTubeGeo(
          [
            [0, 0, 0],
            [0.02, -0.28, -0.24],
            [0.0, -0.6, -0.02],
          ],
          (t) => 0.074 * (1 - t * 0.76),
          7,
          5,
          [0.8, 1.3],
          true
        )
      );

      const digiLegs: Array<{ hip: THREE.Group; knee: THREE.Group }> = [];
      for (const side of [-1, 1] as const) {
        const hip = new THREE.Group();
        hip.position.set(side * 0.22, 1.02, -0.04);
        const thigh = new THREE.Mesh(digiThighGeo, pal.chitin);
        if (side < 0) thigh.scale.x = -1;
        hip.add(thigh);

        const knee = new THREE.Group();
        knee.position.set(side * 0.08, -0.42, 0.22);
        const shin = new THREE.Mesh(digiShinGeo, pal.obsidian);
        if (side < 0) shin.scale.x = -1;
        knee.add(shin);

        const heelGlow = new THREE.Mesh(
          cachedGeo('stalk_heel_glow_oct', () => new THREE.OctahedronGeometry(0.052, 0)),
          pal.glow
        );
        heelGlow.position.set(side * 0.02, -0.28, -0.24);
        knee.add(heelGlow);

        hip.add(knee);
        bodyRoot.add(hip);
        digiLegs.push({ hip, knee });
      }

      bodyRoot.scale.setScalar(cfg.visualScale);
      hpBarY = 2.65;
      hpBarWidth = 1.6;

      batchJobs.push(
        { root: phaseRingGroup },
        {
          root: torsoRoot,
          skip: [phaseRingGroup, ...scytheArms.map((a) => a.shoulder)],
        }
      );

      animators.push((time, _dt, moveSpeed) => {
        const sprint = time * (10.5 + moveSpeed * 1.15);
        const s = Math.sin(sprint);
        const c = Math.cos(sprint);

        digiLegs[0].hip.rotation.x = s * 0.65;
        digiLegs[0].knee.rotation.x = Math.max(0, -c) * 0.55;
        digiLegs[1].hip.rotation.x = -s * 0.65;
        digiLegs[1].knee.rotation.x = Math.max(0, c) * 0.55;

        torsoRoot.position.y = 1.08 + Math.abs(s) * 0.11;
        torsoRoot.rotation.x = Math.min(0.34, 0.14 + moveSpeed * 0.028);
        torsoRoot.rotation.y = s * 0.12;

        scytheArms[0].shoulder.rotation.x = -s * 0.55 - 0.18;
        scytheArms[0].elbow.rotation.x = 0.25 + s * 0.22;
        scytheArms[1].shoulder.rotation.x = s * 0.55 - 0.18;
        scytheArms[1].elbow.rotation.x = 0.25 - s * 0.22;

        phaseRingGroup.rotation.y = time * 4.8;
        phaseRingGroup.rotation.z = Math.sin(time * 3.2) * 0.24;
      });
      break;
    }

    // ========================================================================
    // 5. VOID CARRIER (虚空母巢体) — Floating Ribbed Bio-Hive Carrier
    // ========================================================================
    case 'void_carrier': {
      const pal = createEnemyPalette('carrier', flashables, {
        obsidianBase: '#181124',
        obsidianVein: '#ec4899',
        chitinBase: '#331538',
        chitinVein: '#f472b6',
        frameHex: '#1b1429',
        glowHex: '#e879f9',
        eyeHex: '#fbcfe8',
        glowIntensity: 2.1,
        eyeIntensity: 2.45,
        obsidianRoughness: 0.3,
        metalness: 0.5,
      });

      // Dark faceted ribbed bio-hive core hull (NOT a smooth saucer!)
      const coreHullGeo = cachedGeo('carrier_hull_faceted', () =>
        createFacetedPodGeo(
          [
            [0.08, -0.34],
            [0.62, -0.22],
            [0.86, 0.0],
            [0.78, 0.22],
            [0.44, 0.42],
            [0.12, 0.48],
          ],
          8,
          [1.04, 1.0, 1.44],
          true
        )
      );
      bodyRoot.add(new THREE.Mesh(coreHullGeo, pal.frame));

      // 4 Overlapping beveled chevron dorsal carapace hull plates + glowing bio-vent seams
      const spinePlateGeo = cachedGeo('carrier_spine_plate', () =>
        createChevronArmorPlateGeo(1.16, 0.66, 0.095, 0.24, 0.08, 0.58, 0.86, 0.11, 0.18)
      );
      const hullSeamGeo = cachedGeo('carrier_hull_seam', () =>
        createBeveledArmorBlockGeo(0.74, 0.84, 0.08, 0.08, 0.075, 0.18, true)
      );
      for (let i = 0; i < 4; i++) {
        const plate = new THREE.Mesh(spinePlateGeo, i % 2 === 0 ? pal.obsidian : pal.chitin);
        plate.position.set(0, 0.48 - i * 0.075, 0.68 - i * 0.48);
        plate.rotation.x = 0.16 - i * 0.15;
        plate.scale.set(1.04 - i * 0.1, 1, 1.0 - i * 0.05);
        bodyRoot.add(plate);

        if (i < 3) {
          const seam = new THREE.Mesh(hullSeamGeo, pal.glow);
          seam.position.set(0, 0.39 - i * 0.07, 0.44 - i * 0.48);
          seam.scale.set(1.0 - i * 0.12, 1, 1);
          bodyRoot.add(seam);
        }
      }

      // Armored forward sensory prow + twin beveled mandible antennae + 4 glowing eyes
      const prowAntennaGeo = cachedGeo('carrier_antenna', () =>
        createTaperedTubeGeo(
          [
            [0.32, -0.02, 0.96],
            [0.52, -0.06, 1.4],
            [0.34, 0.06, 1.78],
          ],
          (t) => 0.08 * (1 - t * 0.84),
          8,
          5,
          [0.8, 1.25],
          true
        )
      );
      const cEyeGeo = cachedGeo('carrier_eye_oct', () => new THREE.OctahedronGeometry(0.08, 0));
      for (const side of [-1, 1]) {
        const ant = new THREE.Mesh(prowAntennaGeo, pal.obsidian);
        if (side < 0) ant.scale.x = -1;
        bodyRoot.add(ant);

        for (let k = 0; k < 2; k++) {
          const eye = new THREE.Mesh(cEyeGeo, pal.eye);
          eye.position.set(side * (0.28 + k * 0.22), 0.1 - k * 0.04, 1.18 - k * 0.18);
          eye.scale.set(1.2, 0.65, 1.0);
          bodyRoot.add(eye);
        }
      }

      // 4 Articulated Swept Beveled Wing-Fins (2 primary + 2 rear) with luminous plasma edge conduits
      const mainWingGeo = cachedGeo('carrier_main_wing_bev', () =>
        createBeveledWingBladeGeo(1.58, 1.12, 0.085, 0.36, 0.16)
      );
      const mainVeinGeo = cachedGeo('carrier_main_vein', () =>
        createTaperedTubeGeo(
          [
            [0.06, 0.04, 0.24],
            [0.62, 0.15, 0.08],
            [1.24, 0.08, -0.28],
            [1.52, 0.0, -0.5],
          ],
          (t) => 0.046 * (1 - t * 0.72),
          9,
          5,
          [0.7, 1.25],
          true
        )
      );
      const rearFinGeo = cachedGeo('carrier_rear_fin_bev', () =>
        createBeveledWingBladeGeo(0.98, 0.64, 0.065, 0.52, 0.1)
      );
      const rearVeinGeo = cachedGeo('carrier_rear_vein', () =>
        createTaperedTubeGeo(
          [
            [0.05, 0.03, 0.1],
            [0.48, 0.08, -0.14],
            [0.9, 0.02, -0.46],
          ],
          (t) => 0.036 * (1 - t * 0.74),
          7,
          5,
          [0.75, 1.2],
          true
        )
      );

      const wingPivots: Array<{ pivot: THREE.Group; side: -1 | 1; tier: number }> = [];
      for (const side of [-1, 1] as const) {
        const w1 = new THREE.Group();
        w1.position.set(side * 0.82, 0.08, 0.22);
        const m1 = new THREE.Mesh(mainWingGeo, pal.obsidian);
        const v1 = new THREE.Mesh(mainVeinGeo, pal.glow);
        if (side < 0) {
          m1.scale.x = -1;
          v1.scale.x = -1;
        }
        w1.add(m1, v1);
        bodyRoot.add(w1);
        wingPivots.push({ pivot: w1, side, tier: 0 });

        const w2 = new THREE.Group();
        w2.position.set(side * 0.64, -0.02, -0.78);
        const m2 = new THREE.Mesh(rearFinGeo, pal.chitin);
        const v2 = new THREE.Mesh(rearVeinGeo, pal.glow);
        if (side < 0) {
          m2.scale.x = -1;
          v2.scale.x = -1;
        }
        w2.add(m2, v2);
        bodyRoot.add(w2);
        wingPivots.push({ pivot: w2, side, tier: 1 });
      }

      // 3 Glowing Underbelly Brood-Pods caged in dark faceted obsidian rib-struts
      const podShellMat = cachedMat(
        'carrier_pod_shell',
        () =>
          new THREE.MeshStandardMaterial({
            color: '#f472b6',
            emissive: '#db2777',
            emissiveIntensity: 1.75,
            roughness: 0.16,
            metalness: 0.05,
            transparent: true,
            opacity: 0.74,
          })
      );
      const podGeo = cachedGeo('carrier_brood_pod_faceted', () =>
        createFacetedPodGeo(
          [
            [0.04, -0.44],
            [0.24, -0.32],
            [0.34, -0.08],
            [0.3, 0.18],
            [0.16, 0.34],
          ],
          8,
          [1, 1, 1],
          false
        )
      );
      const podRibGeo = cachedGeo('carrier_pod_rib', () =>
        new THREE.TorusGeometry(0.35, 0.032, 5, 8)
      );
      const embryoGeo = cachedGeo('carrier_embryo', () => new THREE.OctahedronGeometry(0.14, 0));

      const broodPods: THREE.Group[] = [];
      const podCoords: Array<[number, number, number, number]> = [
        [0, -0.46, 0.24, 1.12],
        [-0.48, -0.42, -0.32, 0.92],
        [0.48, -0.42, -0.32, 0.92],
      ];
      for (const [px, py, pz, ps] of podCoords) {
        const podGroup = new THREE.Group();
        podGroup.position.set(px, py, pz);
        podGroup.scale.setScalar(ps);

        const outerSac = new THREE.Mesh(podGeo, podShellMat);
        podGroup.add(outerSac);
        noShadowMeshes.push(outerSac);

        const cageRing = new THREE.Mesh(podRibGeo, pal.obsidian);
        cageRing.rotation.x = Math.PI / 2;
        cageRing.position.y = -0.06;
        podGroup.add(cageRing);

        const embryo = new THREE.Mesh(embryoGeo, pal.obsidian);
        embryo.scale.set(0.85, 1.28, 1.0);
        embryo.position.y = -0.08;
        podGroup.add(embryo);

        bodyRoot.add(podGroup);
        broodPods.push(podGroup);
      }

      // 6 Swaying energy-tipped trailing brood-tendrils
      const tendrilGeo = cachedGeo('carrier_tendril_faceted', () =>
        createTaperedTubeGeo(
          [
            [0, 0, 0],
            [0.05, -0.34, -0.14],
            [-0.04, -0.7, -0.34],
            [0.02, -1.02, -0.54],
          ],
          (t) => 0.062 * (1 - t * 0.84),
          8,
          5,
          [1, 1],
          true
        )
      );
      const tendrilTipGeo = cachedGeo('carrier_tendril_tip', () =>
        new THREE.OctahedronGeometry(0.06, 0)
      );
      const tendrils: THREE.Object3D[] = [];
      for (let i = 0; i < 6; i++) {
        const side = i < 3 ? -1 : 1;
        const row = i % 3;
        const tPivot = new THREE.Group();
        tPivot.position.set(side * (0.24 + row * 0.2), -0.36, -0.58 - row * 0.24);
        tPivot.add(new THREE.Mesh(tendrilGeo, pal.chitin));
        const tip = new THREE.Mesh(tendrilTipGeo, pal.glow);
        tip.position.set(0.02, -1.02, -0.54);
        tip.scale.set(0.7, 1.5, 0.7);
        tPivot.add(tip);
        bodyRoot.add(tPivot);
        tendrils.push(tPivot);
      }

      bodyRoot.scale.setScalar(cfg.visualScale);
      hpBarY = 4.45;
      hpBarWidth = 2.35;

      batchJobs.push(
        ...broodPods.map((pod) => ({ root: pod })),
        {
          root: bodyRoot,
          skip: [
            ...wingPivots.map((w) => w.pivot),
            ...broodPods,
            ...tendrils,
          ],
        }
      );

      animators.push((time) => {
        const hoverOffset = Math.sin(time * 2.15) * 0.26;
        bodyRoot.position.y = 2.45 + hoverOffset;
        bodyRoot.rotation.z = Math.sin(time * 1.4) * 0.05;

        const shScale = baseShadowRadius * (1 - hoverOffset * 0.14);
        shadowDisc.scale.set(shScale, shScale, 1);

        for (const w of wingPivots) {
          const wave = Math.sin(time * 3.6 - w.tier * 1.15);
          w.pivot.rotation.z = w.side * (0.06 + wave * (w.tier === 0 ? 0.26 : 0.34));
        }
        broodPods.forEach((pod, idx) => {
          const baseS = idx === 0 ? 1.12 : 0.92;
          const throb = 1 + Math.sin(time * 4.2 + idx * 1.8) * 0.11;
          pod.scale.set(baseS * throb, baseS / Math.sqrt(throb), baseS * throb);
        });
        tendrils.forEach((t, idx) => {
          t.rotation.x = Math.sin(time * 3.1 + idx * 1.1) * 0.22;
          t.rotation.z = Math.cos(time * 2.6 + idx) * 0.18;
        });
      });
      break;
    }

    // ========================================================================
    // 6. MINI DRONE (蜂群幼体) — Razor-Dart Faceted Winged Bio-Wasp
    // ========================================================================
    case 'mini_drone': {
      const pal = createEnemyPalette('drone', flashables, {
        obsidianBase: '#1b1228',
        obsidianVein: '#f472b6',
        chitinBase: '#38153d',
        chitinVein: '#f472b6',
        frameHex: '#1f152e',
        glowHex: '#f472b6',
        eyeHex: '#f0abfc',
        glowIntensity: 2.15,
        eyeIntensity: 2.5,
        obsidianRoughness: 0.28,
        metalness: 0.48,
      });

      // Faceted angular wasp-dart body (6-sided, razor stinger + pinched waist)
      const waspBodyGeo = cachedGeo('drone_wasp_faceted', () => {
        const g = createFacetedPodGeo(
          [
            [0.015, -0.96],
            [0.08, -0.66],
            [0.22, -0.34],
            [0.12, -0.12],
            [0.34, 0.18],
            [0.3, 0.44],
            [0.16, 0.64],
            [0.03, 0.74],
          ],
          6,
          [0.95, 1.0, 0.82],
          true
        );
        g.rotateX(Math.PI / 2);
        return g;
      });
      bodyRoot.add(new THREE.Mesh(waspBodyGeo, pal.obsidian));

      // Dorsal beveled thorax shield
      const droneShield = new THREE.Mesh(
        cachedGeo('drone_dorsal_shield', () =>
          createChevronArmorPlateGeo(0.56, 0.54, 0.055, 0.14, 0.06, 0.5, 0.78, 0.06, 0.16)
        ),
        pal.chitin
      );
      droneShield.position.set(0, 0.26, 0.22);
      droneShield.rotation.x = 0.14;
      bodyRoot.add(droneShield);

      // Glowing dorsal venom rings on stinger abdomen
      const bandGeo = cachedGeo('drone_band_hex', () => new THREE.TorusGeometry(0.18, 0.034, 5, 6));
      for (let i = 0; i < 2; i++) {
        const band = new THREE.Mesh(bandGeo, pal.glow);
        band.position.set(0, 0.02, -0.32 - i * 0.2);
        band.scale.setScalar(1 - i * 0.28);
        bodyRoot.add(band);
      }

      // Faceted blazing predator visor & mini beveled mandibles
      const droneEye = new THREE.Mesh(
        cachedGeo('drone_eye_oct', () => new THREE.OctahedronGeometry(0.19, 0)),
        pal.eye
      );
      droneEye.scale.set(1.25, 0.65, 0.85);
      droneEye.position.set(0, 0.08, 0.58);
      bodyRoot.add(droneEye);

      const miniFangGeo = cachedGeo('drone_fang_faceted', () =>
        createTaperedTubeGeo(
          [
            [0.12, -0.06, 0.54],
            [0.16, -0.1, 0.76],
            [0.04, -0.08, 0.88],
          ],
          (t) => 0.042 * (1 - t * 0.82),
          5,
          4,
          [1, 1],
          true
        )
      );
      for (const side of [-1, 1]) {
        const fang = new THREE.Mesh(miniFangGeo, pal.chitin);
        if (side < 0) fang.scale.x = -1;
        bodyRoot.add(fang);
      }

      // 4 Translucent buzzing swept beveled energy wing-blades (cached material)
      const energyWingMat = cachedMat(
        'drone_energy_wing',
        () =>
          new THREE.MeshBasicMaterial({
            color: '#f0abfc',
            transparent: true,
            opacity: 0.64,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
            side: THREE.DoubleSide,
          })
      );
      const foreWingGeo = cachedGeo('drone_fore_wing_bev', () =>
        createBeveledWingBladeGeo(1.02, 0.42, 0.015, 0.3, 0.06)
      );
      const hindWingGeo = cachedGeo('drone_hind_wing_bev', () =>
        createBeveledWingBladeGeo(0.66, 0.28, 0.012, 0.44, 0.04)
      );

      const wings: Array<{ pivot: THREE.Group; side: -1 | 1; phase: number }> = [];
      for (const side of [-1, 1] as const) {
        const p1 = new THREE.Group();
        p1.position.set(side * 0.26, 0.18, 0.18);
        const w1 = new THREE.Mesh(foreWingGeo, energyWingMat);
        if (side < 0) w1.scale.x = -1;
        p1.add(w1);
        noShadowMeshes.push(w1);
        bodyRoot.add(p1);
        wings.push({ pivot: p1, side, phase: 0 });

        const p2 = new THREE.Group();
        p2.position.set(side * 0.2, 0.14, -0.06);
        const w2 = new THREE.Mesh(hindWingGeo, energyWingMat);
        if (side < 0) w2.scale.x = -1;
        p2.add(w2);
        noShadowMeshes.push(w2);
        bodyRoot.add(p2);
        wings.push({ pivot: p2, side, phase: 0.6 });
      }

      bodyRoot.scale.setScalar(cfg.visualScale);
      hpBarY = 2.55;
      hpBarWidth = 1.1;

      batchJobs.push({
        root: bodyRoot,
        skip: wings.map((w) => w.pivot),
      });

      animators.push((time) => {
        const hover = Math.sin(time * 8.4) * 0.18;
        bodyRoot.position.y = 1.65 + hover;
        bodyRoot.rotation.x = 0.18 + Math.sin(time * 6.0) * 0.08;
        const shScale = baseShadowRadius * (1 - hover * 0.22);
        shadowDisc.scale.set(shScale, shScale, 1);
        for (const w of wings) {
          w.pivot.rotation.z = w.side * (0.12 + Math.sin(time * 38.0 + w.phase) * 0.62);
        }
      });
      break;
    }

    // ========================================================================
    // 7. RIFT BEHEMOTH (WAVE 5 BOSS — 裂隙巨兽·泰坦级)
    //    HERO SHOWSTOPPER: Volcanic Biomechanical Obsidian-Basalt Kaiju Titan!
    //    ZERO smooth clay spheres/capsules — 100% faceted beveled armor & magma vents!
    // ========================================================================
    case 'rift_behemoth': {
      const pal = createEnemyPalette('behe', flashables, {
        obsidianBase: '#141219',
        obsidianVein: '#dc2626',
        chitinBase: '#2b1819',
        chitinVein: '#f97316',
        frameHex: '#1c1923',
        glowHex: '#ff4800',
        eyeHex: '#fef08a',
        glowIntensity: 2.35,
        eyeIntensity: 2.6,
        obsidianRoughness: 0.34,
        metalness: 0.54,
      });

      // Subtle pulsing volcanic magma ground-aura beneath planted clawed feet
      const magmaAuraDisc = new THREE.Mesh(
        cachedGeo('behe_magma_ground_plane', () => new THREE.PlaneGeometry(2, 2)),
        cachedMat(
          'behe_magma_ground_mat',
          () =>
            new THREE.MeshBasicMaterial({
              map: getMagmaAuraTexture(),
              transparent: true,
              opacity: 0.32,
              blending: THREE.AdditiveBlending,
              depthWrite: false,
            })
        )
      );
      magmaAuraDisc.rotation.x = -Math.PI / 2;
      magmaAuraDisc.position.y = 0.044;
      const auraBaseScale = cfg.collisionRadius * 1.18;
      magmaAuraDisc.scale.set(auraBaseScale, auraBaseScale, 1);
      magmaAuraDisc.castShadow = false;
      magmaAuraDisc.receiveShadow = false;
      group.add(magmaAuraDisc);

      const titanUpper = new THREE.Group();
      titanUpper.position.set(0, 1.44, 0);
      bodyRoot.add(titanUpper);

      // 1. Dark Gunmetal-Basalt Faceted Inner Kaiju Torso Armature (hunched forward!)
      const innerPelvisGeo = cachedGeo('behe_inner_pelvis', () =>
        createBeveledArmorBlockGeo(0.92, 0.72, 0.76, 0.64, 0.52, 0.28, true)
      );
      const pelvis = new THREE.Mesh(innerPelvisGeo, pal.frame);
      pelvis.position.set(0, -0.34, -0.06);
      titanUpper.add(pelvis);

      const innerChestGeo = cachedGeo('behe_inner_chest', () =>
        createBeveledArmorBlockGeo(1.78, 1.04, 1.24, 0.86, 1.18, 0.3, true)
      );
      const innerChest = new THREE.Mesh(innerChestGeo, pal.frame);
      innerChest.position.set(0, 0.44, 0.08);
      innerChest.rotation.x = 0.28; // hunched aggressive volcanic kaiju posture
      titanUpper.add(innerChest);

      // Armored groin/waist tasset plate
      const waistGuard = new THREE.Mesh(
        cachedGeo('behe_waist_guard', () =>
          createChevronArmorPlateGeo(0.84, 0.62, 0.12, 0.16, 0.08, 0.56, 0.84, 0.08, 0.14)
        ),
        pal.obsidian
      );
      waistGuard.position.set(0, -0.32, 0.36);
      waistGuard.rotation.x = Math.PI * 0.44;
      titanUpper.add(waistGuard);

      // 2. LAYERED OVERLAPPING BEVELED OBSIDIAN-BASALT DORSAL ARMOR PLATES (6 tiers!)
      //    with blazing molten-magma vents glowing between EVERY plate seam + crystal spine spikes!
      const dorsalPlateGeo = cachedGeo('behe_dorsal_armor_plate', () =>
        createChevronArmorPlateGeo(1.88, 0.78, 0.16, 0.42, 0.14, 0.68, 0.9, 0.16, 0.2)
      );
      const magmaSeamGeo = cachedGeo('behe_magma_seam_bar', () =>
        createBeveledArmorBlockGeo(1.18, 1.28, 0.12, 0.12, 0.1, 0.2, true)
      );
      const spineCrystalGeo = cachedGeo('behe_spine_crystal', () =>
        createJaggedSpikeGeo(0.92, 0.18, -0.36, 0, 5)
      );
      const spineCoreGeo = cachedGeo('behe_spine_crystal_core', () =>
        createJaggedSpikeGeo(0.72, 0.1, -0.28, 0, 5)
      );

      for (let i = 0; i < 6; i++) {
        const t = i / 5;
        const archY = 1.16 - t * 1.38 + Math.sin(t * Math.PI) * 0.16;
        const archZ = 0.28 - t * 1.18 - Math.sin(t * Math.PI) * 0.18;
        const plateScale = 1.08 - t * 0.42;

        const plate = new THREE.Mesh(dorsalPlateGeo, i % 2 === 0 ? pal.obsidian : pal.chitin);
        plate.position.set(0, archY, archZ);
        plate.rotation.x = 0.26 - t * 1.25;
        plate.scale.set(plateScale, 1.0, 1.0 - t * 0.18);
        titanUpper.add(plate);

        // Blazing molten magma seam glowing cleanly between overlapping dorsal plates!
        if (i < 5) {
          const seam = new THREE.Mesh(magmaSeamGeo, pal.glow);
          seam.position.set(0, archY - 0.14, archZ - 0.14);
          seam.rotation.x = 0.12 - t * 1.1;
          seam.scale.set(plateScale * 0.92, 1, 1);
          titanUpper.add(seam);
        }

        // Twin flanking volcanic crystal spine spikes erupting from each dorsal tier
        for (const side of [-1, 1]) {
          const sp = new THREE.Mesh(spineCrystalGeo, i % 2 === 0 ? pal.obsidian : pal.chitin);
          sp.position.set(side * (0.34 - t * 0.14), archY + 0.08, archZ - 0.08);
          sp.rotation.set(-0.32 - t * 0.52, side * 0.22, -side * 0.32);
          sp.scale.setScalar(0.92 - Math.abs(t - 0.28) * 0.38);
          titanUpper.add(sp);
        }

        // Central magma-lit spine ridge spike
        if (i < 5) {
          const coreSpike = new THREE.Mesh(spineCoreGeo, pal.glow);
          coreSpike.position.set(0, archY + 0.1, archZ - 0.16);
          coreSpike.rotation.x = -0.36 - t * 0.56;
          coreSpike.scale.setScalar(0.88 - Math.abs(t - 0.25) * 0.32);
          titanUpper.add(coreSpike);
        }
      }

      // 3. EXPOSED CAGED MOLTEN MAGMA HEART REACTOR (faceted icosahedron + 6 angular sternum ribs)
      const heartMat = createEnergyCoreMaterial('#fef08a', '#dc2626');
      heartMat.uniforms.uIntensity.value = 1.95;
      shaderMaterials.push(heartMat);

      const magmaHeart = new THREE.Mesh(
        cachedGeo('behe_heart_faceted', () => toFaceted(new THREE.IcosahedronGeometry(0.45, 1))),
        heartMat
      );
      magmaHeart.scale.set(1.08, 1.14, 0.85);
      magmaHeart.position.set(0, 0.34, 0.72);
      titanUpper.add(magmaHeart);

      const sternumRibGeo = cachedGeo('behe_sternum_rib_faceted', () =>
        createTaperedTubeGeo(
          [
            [0.72, 0.1, -0.1],
            [0.54, 0.04, 0.32],
            [0.18, -0.06, 0.46],
          ],
          (t) => 0.105 * (1 - t * 0.42),
          7,
          5,
          [0.8, 1.4],
          true
        )
      );
      for (const side of [-1, 1]) {
        for (let r = 0; r < 3; r++) {
          const rib = new THREE.Mesh(sternumRibGeo, pal.obsidian);
          rib.position.set(0, 0.58 - r * 0.26, 0.58 - r * 0.04);
          rib.scale.set(side * (1.02 - r * 0.1), 1, 1);
          titanUpper.add(rib);
        }
      }

      // 4. SCULPTED ANGULAR HORNED SKULL-JAW HEAD (Zero sphere dots or clay lumps!)
      const skullGroup = new THREE.Group();
      skullGroup.position.set(0, 0.88, 0.86);
      titanUpper.add(skullGroup);

      // Angular beveled armored skull vault & predatory snout bridge
      const skullVaultGeo = cachedGeo('behe_skull_vault', () =>
        createChevronArmorPlateGeo(0.94, 0.98, 0.22, 0.24, 0.12, 0.42, 0.88, 0.14, 0.12)
      );
      const skullVault = new THREE.Mesh(skullVaultGeo, pal.obsidian);
      skullVault.position.set(0, 0.28, 0.06);
      skullVault.rotation.x = 0.24;
      skullGroup.add(skullVault);

      // Tapered armored snout ridge + twin jagged cheek-zygomatic armor guards
      const snoutBridgeGeo = cachedGeo('behe_snout_bridge', () =>
        createBeveledArmorBlockGeo(0.44, 0.32, 0.52, 0.42, 0.26, 0.3, true)
      );
      const snoutBridge = new THREE.Mesh(snoutBridgeGeo, pal.chitin);
      snoutBridge.position.set(0, 0.12, 0.32);
      snoutBridge.rotation.x = 0.16;
      skullGroup.add(snoutBridge);

      const cheekFlangeGeo = cachedGeo('behe_cheek_flange', () =>
        createBeveledScytheGeo(0.46, 0.22, 0.075, 0.14, false)
      );
      for (const side of [-1, 1]) {
        const cheek = new THREE.Mesh(cheekFlangeGeo, pal.obsidian);
        cheek.position.set(side * 0.38, 0.06, 0.04);
        cheek.rotation.set(0.18, side * 0.32, -side * 0.24);
        skullGroup.add(cheek);
      }

      // Deep recessed angular burning ember eye slits (slanted menacing predator gaze!)
      const eyeSlitGeo = cachedGeo('behe_eye_slit_facet', () =>
        createBeveledArmorBlockGeo(0.18, 0.12, 0.06, 0.06, 0.065, 0.25, true)
      );
      for (const side of [-1, 1]) {
        const primaryEye = new THREE.Mesh(eyeSlitGeo, pal.eye);
        primaryEye.position.set(side * 0.22, 0.15, 0.44);
        primaryEye.rotation.set(0.08, side * 0.34, -side * 0.24);
        skullGroup.add(primaryEye);

        const browEye = new THREE.Mesh(eyeSlitGeo, pal.glow);
        browEye.position.set(side * 0.34, 0.2, 0.3);
        browEye.rotation.set(0.1, side * 0.56, -side * 0.2);
        browEye.scale.set(0.75, 0.72, 0.8);
        skullGroup.add(browEye);
      }

      // Open glowing furnace maw cavity + articulated armored lower jaw with jagged obsidian fangs
      const furnaceMaw = new THREE.Mesh(
        cachedGeo('behe_furnace_maw', () =>
          createBeveledArmorBlockGeo(0.44, 0.34, 0.36, 0.28, 0.2, 0.3, true)
        ),
        pal.glow
      );
      furnaceMaw.position.set(0, -0.04, 0.22);
      skullGroup.add(furnaceMaw);

      const jawPivot = new THREE.Group();
      jawPivot.position.set(0, -0.08, 0.04);
      skullGroup.add(jawPivot);

      const lowerJawGeo = cachedGeo('behe_lower_jaw_plate', () =>
        createChevronArmorPlateGeo(0.68, 0.64, 0.14, -0.14, 0.06, 0.44, 0.86, -0.06, 0.12)
      );
      const lowerJaw = new THREE.Mesh(lowerJawGeo, pal.chitin);
      lowerJaw.position.set(0, -0.14, 0.26);
      jawPivot.add(lowerJaw);

      const fangGeo = cachedGeo('behe_jaw_fang', () => createJaggedSpikeGeo(0.24, 0.058, 0.04, 0, 4));
      for (const side of [-1, 1]) {
        const outerFang = new THREE.Mesh(fangGeo, pal.obsidian);
        outerFang.position.set(side * 0.22, -0.08, 0.42);
        outerFang.rotation.x = 0.22;
        jawPivot.add(outerFang);

        const innerFang = new THREE.Mesh(fangGeo, pal.obsidian);
        innerFang.position.set(side * 0.11, -0.1, 0.48);
        innerFang.scale.setScalar(0.78);
        innerFang.rotation.x = 0.16;
        jawPivot.add(innerFang);
      }

      // Twin colossal swept-back obsidian crown horns + fierce forward temple horns
      const crownHornGeo = cachedGeo('behe_swept_crown_horn', () =>
        createTaperedTubeGeo(
          [
            [0.26, 0.28, -0.02],
            [0.64, 0.52, -0.24],
            [0.92, 0.88, -0.44],
            [0.78, 1.24, -0.26],
          ],
          (t) => 0.16 * (1 - t * 0.88),
          10,
          5,
          [0.82, 1.28],
          true
        )
      );
      const templeHornGeo = cachedGeo('behe_temple_horn_facet', () =>
        createTaperedTubeGeo(
          [
            [0.36, 0.12, 0.04],
            [0.58, 0.08, 0.3],
            [0.48, 0.2, 0.58],
          ],
          (t) => 0.096 * (1 - t * 0.86),
          7,
          5,
          [0.85, 1.2],
          true
        )
      );
      for (const side of [-1, 1]) {
        const cHorn = new THREE.Mesh(crownHornGeo, pal.obsidian);
        const tHorn = new THREE.Mesh(templeHornGeo, pal.chitin);
        if (side < 0) {
          cHorn.scale.x = -1;
          tHorn.scale.x = -1;
        }
        skullGroup.add(cHorn, tHorn);
      }

      // 5. COLOSSAL HUNCHED SHOULDER PAULDRONS (volcanic crystal-crowned) + SIEGE-CRUSHER GAUNTLETS
      const pauldronHiGeo = cachedGeo('behe_pauldron_hi_bev', () =>
        createChevronArmorPlateGeo(1.16, 1.18, 0.18, 0.34, 0.18, 0.62, 0.88, 0.15, 0.16)
      );
      const pauldronLoGeo = cachedGeo('behe_pauldron_lo_bev', () =>
        createChevronArmorPlateGeo(0.92, 0.96, 0.14, 0.26, 0.12, 0.68, 0.86, 0.1, 0.14)
      );
      const shoulderCrystalGeo = cachedGeo('behe_sh_crystal', () =>
        createJaggedSpikeGeo(0.76, 0.15, -0.14, 0.18, 5)
      );
      const upperArmGeo = cachedGeo('behe_upper_arm_block', () =>
        createBeveledArmorBlockGeo(0.56, 0.44, 0.58, 0.46, 0.84, 0.28, false)
      );
      const gauntletBlockGeo = cachedGeo('behe_siege_gauntlet_block', () =>
        createBeveledArmorBlockGeo(0.54, 0.88, 0.62, 1.04, 1.06, 0.26, false)
      );
      const gauntletShieldGeo = cachedGeo('behe_gauntlet_shield', () =>
        createChevronArmorPlateGeo(0.84, 0.96, 0.14, 0.2, 0.08, 0.62, 0.82, 0.12, 0.14)
      );
      const knuckleSpikeGeo = cachedGeo('behe_knuckle_spike', () =>
        createJaggedSpikeGeo(0.28, 0.095, 0.06, 0, 4)
      );
      const elbowSpurGeo = cachedGeo('behe_elbow_spur', () =>
        createBeveledScytheGeo(0.78, 0.32, 0.1, 0.16, true)
      );
      const titanClawGeo = cachedGeo('behe_siege_claw', () =>
        createTaperedTubeGeo(
          [
            [0, 0, 0],
            [0, -0.2, 0.16],
            [0, -0.4, 0.02],
          ],
          (t) => 0.105 * (1 - t * 0.85),
          6,
          5,
          [0.8, 1.3],
          true
        )
      );

      const titanArms: Array<{ shoulder: THREE.Group; elbow: THREE.Group }> = [];
      for (const side of [-1, 1] as const) {
        const shoulder = new THREE.Group();
        shoulder.position.set(side * 1.34, 0.62, 0.16);
        shoulder.rotation.z = side * 0.12;

        // 2-tier overlapping beveled basalt pauldrons
        const pHi = new THREE.Mesh(pauldronHiGeo, pal.obsidian);
        pHi.position.set(side * 0.16, 0.36, -0.02);
        pHi.rotation.z = -side * 0.34;
        shoulder.add(pHi);

        const pLo = new THREE.Mesh(pauldronLoGeo, pal.chitin);
        pLo.position.set(side * 0.34, 0.04, 0.02);
        pLo.rotation.z = -side * 0.6;
        shoulder.add(pLo);

        // Glowing molten shoulder furnace vent recessed between pauldron tiers
        const pVent = new THREE.Mesh(
          cachedGeo('behe_sh_vent_bar', () =>
            createBeveledArmorBlockGeo(0.26, 0.26, 0.56, 0.48, 0.14, 0.2, true)
          ),
          pal.glow
        );
        pVent.position.set(side * 0.24, 0.2, 0.04);
        pVent.rotation.z = -side * 0.46;
        shoulder.add(pVent);

        // Cluster of 3 jagged volcanic crystal spikes crowning each shoulder pauldron!
        for (let k = 0; k < 3; k++) {
          const crys = new THREE.Mesh(
            shoulderCrystalGeo,
            k === 1 ? pal.glow : pal.obsidian
          );
          crys.position.set(side * (0.14 + k * 0.18), 0.5 - k * 0.08, 0.14 - k * 0.22);
          crys.rotation.set(-0.22 - k * 0.12, 0, -side * (0.28 + k * 0.18));
          crys.scale.setScalar(k === 0 ? 1.15 : k === 1 ? 0.78 : 0.92);
          if (side < 0) crys.scale.x *= -1;
          shoulder.add(crys);
        }

        // Faceted armored upper arm
        shoulder.add(new THREE.Mesh(upperArmGeo, pal.frame));

        // Articulated elbow -> OVERSIZED FACETED SIEGE-CRUSHER GAUNTLET
        const elbow = new THREE.Group();
        elbow.position.set(side * 0.06, -0.82, 0.08);
        elbow.rotation.x = -0.34;
        shoulder.add(elbow);

        elbow.add(new THREE.Mesh(gauntletBlockGeo, pal.obsidian));

        // Outer beveled forearm armor shield plate
        const forearmShield = new THREE.Mesh(gauntletShieldGeo, pal.chitin);
        forearmShield.position.set(side * 0.42, -0.52, 0.06);
        forearmShield.rotation.set(0.08, 0, -side * Math.PI * 0.48);
        elbow.add(forearmShield);

        // Jagged obsidian elbow-ram spur
        const spur = new THREE.Mesh(elbowSpurGeo, pal.obsidian);
        spur.position.set(side * 0.26, -0.14, -0.28);
        spur.rotation.set(-0.65, Math.PI + side * 0.22, -side * 0.2);
        elbow.add(spur);

        // 4 Blazing Molten Magma Knuckle-Spikes across the siege gauntlet front + wrist vent grate!
        for (let k = 0; k < 4; k++) {
          const kx = (k - 1.5) * 0.2;
          const knuckle = new THREE.Mesh(knuckleSpikeGeo, pal.glow);
          knuckle.position.set(kx, -0.84, 0.48);
          knuckle.rotation.x = Math.PI * 0.48;
          elbow.add(knuckle);
        }

        const wristVent = new THREE.Mesh(
          cachedGeo('behe_wrist_vent', () =>
            createBeveledArmorBlockGeo(0.56, 0.62, 0.12, 0.12, 0.16, 0.18, true)
          ),
          pal.glow
        );
        wristVent.position.set(0, -0.44, 0.44);
        elbow.add(wristVent);

        // 3 Massive beveled siege claws
        for (let c = -1; c <= 1; c++) {
          const claw = new THREE.Mesh(titanClawGeo, pal.chitin);
          claw.position.set(c * 0.22, -0.98, 0.28 - Math.abs(c) * 0.08);
          claw.rotation.y = c * 0.22;
          elbow.add(claw);
        }

        titanUpper.add(shoulder);
        titanArms.push({ shoulder, elbow });
      }

      // 6. ARMORED SEGMENTED VOLCANIC KAIJU TAIL (4 overlapping beveled plates + jagged tail-club)
      const tailPivot = new THREE.Group();
      tailPivot.position.set(0, -0.34, -0.54);
      titanUpper.add(tailPivot);

      const tailSegGeo = cachedGeo('behe_tail_seg', () =>
        createBeveledArmorBlockGeo(0.58, 0.44, 0.56, 0.48, 0.46, 0.28, true)
      );
      const tailClubGeo = cachedGeo('behe_tail_club', () =>
        createJaggedSpikeGeo(0.68, 0.2, 0, 0, 5)
      );
      for (let s = 0; s < 4; s++) {
        const sc = 1.0 - s * 0.18;
        const seg = new THREE.Mesh(tailSegGeo, s % 2 === 0 ? pal.obsidian : pal.chitin);
        seg.position.set(0, -0.08 - s * 0.05, -0.22 - s * 0.36);
        seg.rotation.x = Math.PI / 2 - 0.16 + s * 0.08;
        seg.scale.setScalar(sc);
        tailPivot.add(seg);

        if (s < 3) {
          const tGlow = new THREE.Mesh(
            cachedGeo('behe_tail_glow_node', () => new THREE.OctahedronGeometry(0.11, 0)),
            pal.glow
          );
          tGlow.position.set(0, 0.12 - s * 0.06, -0.38 - s * 0.36);
          tGlow.scale.setScalar(sc);
          tailPivot.add(tGlow);
        }
      }
      const tailClub = new THREE.Mesh(tailClubGeo, pal.obsidian);
      tailClub.position.set(0, -0.22, -1.52);
      tailClub.rotation.x = -Math.PI * 0.44;
      tailPivot.add(tailClub);

      // 7. DIGITIGRADE ARMORED KAIJU LEGS + MASSIVE CLAWED FEET planted cleanly on y = 0
      const titanThighGeo = cachedGeo('behe_digi_thigh', () =>
        createBeveledArmorBlockGeo(0.64, 0.52, 0.72, 0.58, 0.68, 0.28, false)
      );
      const titanShinGeo = cachedGeo('behe_digi_shin', () =>
        createBeveledArmorBlockGeo(0.46, 0.62, 0.52, 0.72, 0.88, 0.26, false)
      );
      const shinGreaveGeo = cachedGeo('behe_shin_greave', () =>
        createChevronArmorPlateGeo(0.56, 0.72, 0.12, 0.18, 0.08, 0.52, 0.84, 0.1, 0.12)
      );
      const footTalonGeo = cachedGeo('behe_foot_talon_facet', () =>
        createTaperedTubeGeo(
          [
            [0, 0.14, 0.18],
            [0, 0.08, 0.52],
            [0, 0.02, 0.76],
          ],
          (t) => 0.145 * (1 - t * 0.84),
          6,
          5,
          [0.82, 1.25],
          true
        )
      );

      const titanLegs: Array<{ hip: THREE.Group; knee: THREE.Group }> = [];
      for (const side of [-1, 1]) {
        const hip = new THREE.Group();
        hip.position.set(side * 0.72, 1.42, -0.04);

        // Forward-angled digitigrade armored thigh
        const thigh = new THREE.Mesh(titanThighGeo, pal.chitin);
        thigh.rotation.x = -0.34;
        hip.add(thigh);

        // Digitigrade knee joint & reverse-swept armored shin greave
        const knee = new THREE.Group();
        knee.position.set(0, -0.58, 0.22);

        const shin = new THREE.Mesh(titanShinGeo, pal.obsidian);
        shin.rotation.x = 0.14;
        knee.add(shin);

        const greave = new THREE.Mesh(shinGreaveGeo, pal.chitin);
        greave.position.set(0, -0.26, 0.34);
        greave.rotation.x = Math.PI * 0.46;
        knee.add(greave);

        // Razor knee-ram crystal spike + molten knee tendon vent
        const kneeSpur = new THREE.Mesh(knuckleSpikeGeo, pal.obsidian);
        kneeSpur.position.set(0, 0.04, 0.36);
        kneeSpur.rotation.x = Math.PI * 0.38;
        kneeSpur.scale.setScalar(1.35);
        knee.add(kneeSpur);

        const kneeGlow = new THREE.Mesh(
          cachedGeo('behe_knee_glow_oct', () => new THREE.OctahedronGeometry(0.1, 0)),
          pal.glow
        );
        kneeGlow.position.set(0, -0.14, 0.32);
        knee.add(kneeGlow);

        // 3 Massive splayed volcanic clawed talons + rear heel spur planted at y = 0
        for (const tAng of [-0.46, 0, 0.46]) {
          const talon = new THREE.Mesh(footTalonGeo, pal.obsidian);
          talon.position.set(0, -0.84, -0.06);
          talon.rotation.y = tAng;
          knee.add(talon);
        }
        const heelSpur = new THREE.Mesh(knuckleSpikeGeo, pal.frame);
        heelSpur.position.set(0, -0.74, -0.34);
        heelSpur.rotation.x = -Math.PI * 0.42;
        heelSpur.scale.setScalar(1.1);
        knee.add(heelSpur);

        hip.add(knee);
        bodyRoot.add(hip);
        titanLegs.push({ hip, knee });
      }

      bodyRoot.scale.setScalar(cfg.visualScale);
      hpBarY = 9.85;
      hpBarWidth = 4.8;
      hpBarHeight = 0.34;

      batchJobs.push(
        ...titanLegs.map((l) => ({ root: l.knee })),
        { root: tailPivot },
        ...titanArms.map((a) => ({ root: a.elbow })),
        ...titanArms.map((a) => ({ root: a.shoulder, skip: [a.elbow] })),
        { root: jawPivot },
        {
          root: titanUpper,
          skip: [
            magmaHeart,
            jawPivot,
            tailPivot,
            ...titanArms.map((a) => a.shoulder),
          ],
        }
      );

      animators.push((time, _dt, moveSpeed) => {
        const stride = time * (3.2 + moveSpeed * 0.45);
        const s = Math.sin(stride);
        const c = Math.cos(stride);

        // Weighty digitigrade Kaiju march
        titanLegs[0].hip.rotation.x = s * 0.42;
        titanLegs[0].knee.rotation.x = Math.max(0, -c) * 0.38;
        titanLegs[1].hip.rotation.x = -s * 0.42;
        titanLegs[1].knee.rotation.x = Math.max(0, c) * 0.38;

        // Heavy torso weight shift & hunched momentum
        titanUpper.position.y = 1.44 + Math.abs(s) * 0.1;
        titanUpper.rotation.z = s * 0.068;
        titanUpper.rotation.y = -s * 0.08;

        // Colossal siege-crusher gauntlets pounding/swinging stride
        titanArms[0].shoulder.rotation.x = -s * 0.5;
        titanArms[0].elbow.rotation.x = -0.34 - Math.max(0, s) * 0.34;
        titanArms[1].shoulder.rotation.x = s * 0.5;
        titanArms[1].elbow.rotation.x = -0.34 - Math.max(0, -s) * 0.34;

        // Tail counterbalance & articulated tyrant jaw furnace breathing
        tailPivot.rotation.y = Math.sin(stride + 0.6) * 0.24;
        jawPivot.rotation.x = 0.08 + Math.max(0, Math.sin(time * 2.6)) * 0.22;

        // Pulsing magma heart & ground ember aura
        const beat = 1 + Math.sin(time * 5.2) * 0.1 + Math.sin(time * 10.4) * 0.04;
        magmaHeart.scale.set(1.08 * beat, 1.14 * beat, 0.85 * beat);
        const auraPulse = auraBaseScale * (0.95 + Math.sin(time * 3.2) * 0.07);
        magmaAuraDisc.scale.set(auraPulse, auraPulse, 1);
      });
      break;
    }

    // ========================================================================
    // 8. OVERLORD LEVIATHAN (WAVE 10 BOSS — 虚空主宰·利维坦)
    //    HERO SHOWSTOPPER: Sculpted Airborne Eldritch Dreadnought!
    //    Segmented hull + flared ribcage singularity heart + 8 wing-blades (4/side)!
    // ========================================================================
    case 'overlord_leviathan': {
      const pal = createEnemyPalette('levi', flashables, {
        obsidianBase: '#120d1d',
        obsidianVein: '#be123c',
        chitinBase: '#2a1228',
        chitinVein: '#f43f5e',
        frameHex: '#191226',
        glowHex: '#f43f5e',
        eyeHex: '#fda4af',
        glowIntensity: 2.25,
        eyeIntensity: 2.55,
        obsidianRoughness: 0.28,
        metalness: 0.54,
      });

      const violetAccentMat = cachedMat(
        'levi_violet_conduit',
        () =>
          new THREE.MeshStandardMaterial({
            color: '#e879f9',
            emissive: '#a855f7',
            emissiveIntensity: 2.15,
            roughness: 0.18,
            metalness: 0.12,
          })
      );

      // 1. ELONGATED SEGMENTED OBSIDIAN-VIOLET ARMORED CARAPACE HULL (Dreadnought silhouette!)
      const spineCoreGeo = cachedGeo('levi_dread_spine', () => {
        const g = createFacetedPodGeo(
          [
            [0.08, -1.62],
            [0.34, -1.16],
            [0.58, -0.58],
            [0.74, 0.08],
            [0.64, 0.68],
            [0.36, 1.18],
            [0.08, 1.44],
          ],
          8,
          [1.04, 1.0, 0.88],
          true
        );
        g.rotateX(Math.PI / 2 - 0.36);
        return g;
      });
      const spineCore = new THREE.Mesh(spineCoreGeo, pal.frame);
      spineCore.position.set(0, 0.18, -0.08);
      bodyRoot.add(spineCore);

      // 5 Overlapping beveled dorsal carapace hull plates sweeping from crowned prow to serrated tail-crest
      const hullPlateGeo = cachedGeo('levi_hull_plate', () =>
        createChevronArmorPlateGeo(1.74, 0.78, 0.14, 0.42, 0.14, 0.56, 0.88, 0.16, 0.22)
      );
      const hullConduitGeo = cachedGeo('levi_hull_conduit', () =>
        createBeveledArmorBlockGeo(0.92, 1.04, 0.09, 0.09, 0.08, 0.18, true)
      );
      const dorsalSpireGeo = cachedGeo('levi_dorsal_spire', () =>
        createJaggedSpikeGeo(0.76, 0.12, -0.34, 0, 5)
      );

      for (let i = 0; i < 5; i++) {
        const t = i / 4;
        const py = 1.02 - t * 0.78 + Math.sin(t * Math.PI) * 0.18;
        const pz = 0.76 - t * 2.15;
        const sc = 1.05 - Math.abs(t - 0.28) * 0.48;

        const plate = new THREE.Mesh(hullPlateGeo, i % 2 === 0 ? pal.obsidian : pal.chitin);
        plate.position.set(0, py, pz);
        plate.rotation.x = 0.24 - t * 0.42;
        plate.scale.set(sc, 1.0, 1.0 - t * 0.08);
        bodyRoot.add(plate);

        if (i < 4) {
          const conduit = new THREE.Mesh(
            hullConduitGeo,
            i % 2 === 0 ? pal.glow : violetAccentMat
          );
          conduit.position.set(0, py - 0.12, pz - 0.26);
          conduit.scale.set(sc * 0.88, 1, 1);
          bodyRoot.add(conduit);
        }

        const spire = new THREE.Mesh(dorsalSpireGeo, pal.obsidian);
        spire.position.set(0, py + 0.12, pz - 0.1);
        spire.rotation.x = -0.32 - t * 0.28;
        spire.scale.setScalar(sc * 0.96);
        bodyRoot.add(spire);
      }

      // 2. FLARED BONE-CHITIN RIBCAGE CRADLING ROTATING MULTI-RING SINGULARITY HEART
      const heartAssembly = new THREE.Group();
      heartAssembly.position.set(0, -0.06, 0.34);
      bodyRoot.add(heartAssembly);

      const boneRibGeo = cachedGeo('levi_flared_rib', () =>
        createTaperedTubeGeo(
          [
            [0.34, 0.56, -0.26],
            [0.98, 0.24, 0.04],
            [0.88, -0.34, 0.38],
            [0.34, -0.68, 0.24],
          ],
          (t) => 0.095 * (0.65 + Math.sin(t * Math.PI) * 0.52),
          10,
          5,
          [0.78, 1.4],
          true
        )
      );
      for (let r = 0; r < 4; r++) {
        const rz = 0.28 - r * 0.34;
        const rScale = 1.08 - r * 0.14;
        for (const side of [-1, 1]) {
          const rib = new THREE.Mesh(boneRibGeo, r % 2 === 0 ? pal.chitin : pal.obsidian);
          rib.position.set(0, -r * 0.06, rz);
          rib.scale.set(side * rScale, rScale, rScale);
          heartAssembly.add(rib);
        }
      }

      // Exposed Crimson-Violet Singularity Core (GLSL EnergyCore) + 2 Counter-Rotating Containment Rings
      const singularityMat = createEnergyCoreMaterial('#fda4af', '#7e22ce');
      singularityMat.uniforms.uIntensity.value = 1.95;
      shaderMaterials.push(singularityMat);

      const singularityHeart = new THREE.Mesh(
        cachedGeo('levi_singularity_core', () => new THREE.IcosahedronGeometry(0.46, 2)),
        singularityMat
      );
      heartAssembly.add(singularityHeart);

      const gyroRing1 = new THREE.Group();
      const g1Mesh = new THREE.Mesh(
        cachedGeo('levi_gyro_r1', () => new THREE.TorusGeometry(0.66, 0.068, 6, 20)),
        pal.obsidian
      );
      const g1Glow = new THREE.Mesh(
        cachedGeo('levi_gyro_r1_glow', () => new THREE.TorusGeometry(0.6, 0.026, 5, 20)),
        pal.glow
      );
      gyroRing1.add(g1Mesh, g1Glow);
      heartAssembly.add(gyroRing1);

      const gyroRing2 = new THREE.Group();
      gyroRing2.rotation.x = Math.PI / 2;
      const g2Mesh = new THREE.Mesh(
        cachedGeo('levi_gyro_r2', () => new THREE.TorusGeometry(0.82, 0.056, 6, 24)),
        pal.chitin
      );
      const g2Glow = new THREE.Mesh(
        cachedGeo('levi_gyro_r2_glow', () => new THREE.TorusGeometry(0.76, 0.024, 5, 24)),
        violetAccentMat
      );
      gyroRing2.add(g2Mesh, g2Glow);
      heartAssembly.add(gyroRing2);

      // 6 Rotating Obsidian Aperture Blades framing the singularity face
      const aperturePivot = new THREE.Group();
      aperturePivot.position.z = 0.24;
      heartAssembly.add(aperturePivot);
      const apBladeGeo = cachedGeo('levi_ap_blade', () =>
        createBeveledScytheGeo(0.32, 0.14, 0.032, 0.14, false)
      );
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        const bWrap = new THREE.Group();
        bWrap.rotation.z = a;
        const blade = new THREE.Mesh(apBladeGeo, pal.obsidian);
        blade.position.set(0.52, 0, 0);
        blade.rotation.set(0, Math.PI / 2, 0.44);
        bWrap.add(blade);
        aperturePivot.add(bWrap);
      }

      // Tight focused crimson-violet aura sprite (clean, zero screen washout)
      const heartHalo = new THREE.Sprite(
        cachedMat(
          'levi_heart_halo_sprite',
          () =>
            new THREE.SpriteMaterial({
              map: getGlowSpriteTexture(),
              color: '#e11d48',
              transparent: true,
              opacity: 0.3,
              blending: THREE.AdditiveBlending,
              depthWrite: false,
            })
        )
      );
      heartHalo.scale.set(1.25, 1.25, 1);
      heartHalo.position.z = 0.36;
      heartAssembly.add(heartHalo);
      noShadowMeshes.push(heartHalo);

      // 3. CROWNED PREDATORY PROW HEAD (+Z) — Horned Crown + Triple Void Eyes + Twin Curved Energy Mandibles
      const prowHead = new THREE.Group();
      prowHead.position.set(0, 0.68, 1.06);
      bodyRoot.add(prowHead);

      const prowArmorGeo = cachedGeo('levi_prow_armor', () =>
        createChevronArmorPlateGeo(1.24, 1.18, 0.18, 0.32, 0.14, 0.38, 0.88, 0.18, 0.16)
      );
      const prowArmor = new THREE.Mesh(prowArmorGeo, pal.obsidian);
      prowArmor.position.set(0, 0.24, 0.08);
      prowArmor.rotation.x = 0.34;
      prowHead.add(prowArmor);

      // 5 Sweeping jagged gothic-alien obsidian crown spires
      const crownSpireGeo = cachedGeo('levi_crown_spire_jagged', () =>
        createJaggedSpikeGeo(1.08, 0.13, -0.34, 0, 5)
      );
      const crownAngs = [-0.88, -0.44, 0, 0.44, 0.88];
      const crownScales = [0.76, 0.94, 1.2, 0.94, 0.76];
      for (let i = 0; i < 5; i++) {
        const ang = crownAngs[i];
        const sp = new THREE.Mesh(crownSpireGeo, i % 2 === 0 ? pal.obsidian : pal.chitin);
        sp.position.set(Math.sin(ang) * 0.58, 0.42 - Math.abs(ang) * 0.12, -0.14 - Math.abs(ang) * 0.12);
        sp.rotation.set(-0.28, 0, -ang * 0.62);
        sp.scale.setScalar(crownScales[i]);
        prowHead.add(sp);
      }

      const crownSigil = new THREE.Mesh(
        cachedGeo('levi_crown_sigil_oct', () => new THREE.OctahedronGeometry(0.18, 0)),
        pal.eye
      );
      crownSigil.scale.set(0.68, 1.65, 0.68);
      crownSigil.position.set(0, 1.16, 0.14);
      prowHead.add(crownSigil);

      // TRIPLE GLOWING VOID EYES (1 central vertical slit + 2 angular slanted predatory side eyes!)
      const centerVoidEye = new THREE.Mesh(
        cachedGeo('levi_center_eye', () => new THREE.OctahedronGeometry(0.14, 0)),
        pal.eye
      );
      centerVoidEye.scale.set(0.62, 1.55, 0.65);
      centerVoidEye.position.set(0, 0.14, 0.56);
      prowHead.add(centerVoidEye);

      const sideEyeGeo = cachedGeo('levi_side_eye', () =>
        createBeveledArmorBlockGeo(0.24, 0.14, 0.08, 0.08, 0.08, 0.25, true)
      );
      for (const side of [-1, 1]) {
        const sEye = new THREE.Mesh(sideEyeGeo, pal.glow);
        sEye.position.set(side * 0.3, 0.06, 0.44);
        sEye.rotation.set(0.12, side * 0.48, -side * 0.26);
        prowHead.add(sEye);
      }

      // TWIN COLOSSAL CURVED ENERGY MANDIBLES (armored outer fang + blazing inner plasma blade)
      const mandiOuterGeo = cachedGeo('levi_mandible_outer', () =>
        createTaperedTubeGeo(
          [
            [0.34, -0.12, 0.14],
            [0.74, -0.22, 0.58],
            [0.64, -0.26, 1.08],
            [0.24, -0.18, 1.38],
          ],
          (t) => 0.135 * (1 - t * 0.84),
          10,
          5,
          [0.75, 1.35],
          true
        )
      );
      const mandiPlasmaGeo = cachedGeo('levi_mandible_plasma', () =>
        createBeveledScytheGeo(1.06, 0.2, 0.036, 0.18, true)
      );

      const leviMandibles: THREE.Group[] = [];
      for (const side of [-1, 1] as const) {
        const mPivot = new THREE.Group();
        mPivot.position.set(0, 0, 0);
        const outer = new THREE.Mesh(mandiOuterGeo, pal.obsidian);
        if (side < 0) outer.scale.x = -1;
        mPivot.add(outer);

        const plasma = new THREE.Mesh(mandiPlasmaGeo, pal.glow);
        plasma.position.set(side * 0.42, -0.18, 0.34);
        plasma.rotation.set(0.16, -side * 0.18, side * (Math.PI / 2 - 0.12));
        mPivot.add(plasma);

        prowHead.add(mPivot);
        leviMandibles.push(mPivot);
      }

      // 4. SWEEPING MULTI-BLADE ARTICULATED BIOMECHANICAL WINGS (4 BEVELED WING-BLADES PER SIDE!)
      const wingBoneGeo = cachedGeo('levi_wing_bone_facet', () =>
        createTaperedTubeGeo(
          [
            [0, 0, 0],
            [0.78, 0.24, -0.14],
            [1.64, 0.34, -0.38],
            [2.42, 0.02, -0.7],
          ],
          (t) => 0.115 * (1 - t * 0.74),
          10,
          5,
          [0.8, 1.3],
          true
        )
      );
      const wingBladeGeo = cachedGeo('levi_wing_blade_bev', () =>
        createBeveledWingBladeGeo(2.32, 0.54, 0.06, 0.28, 0.18)
      );
      const wingConduitGeo = cachedGeo('levi_wing_conduit_facet', () =>
        createTaperedTubeGeo(
          [
            [0.24, -0.04, 0.12],
            [1.04, 0.08, -0.04],
            [1.86, 0.14, -0.3],
            [2.54, -0.06, -0.72],
          ],
          (t) => 0.046 * (0.55 + Math.sin(t * Math.PI) * 0.65),
          10,
          4,
          [0.6, 1.4],
          true
        )
      );

      interface LeviWingRef {
        pivot: THREE.Group;
        side: -1 | 1;
        tier: number;
        baseRotZ: number;
        baseRotY: number;
      }
      const leviWings: LeviWingRef[] = [];
      const tierConfig = [
        { y: 1.04, z: 0.28, scale: 1.12, rotZ: 0.5, rotY: -0.22 },   // Blade 1: Upper soaring crown-blade
        { y: 0.56, z: -0.06, scale: 1.18, rotZ: 0.16, rotY: -0.16 }, // Blade 2: Primary dreadnought-span blade
        { y: 0.06, z: -0.44, scale: 0.98, rotZ: -0.16, rotY: -0.1 }, // Blade 3: Mid scythe-blade
        { y: -0.4, z: -0.78, scale: 0.78, rotZ: -0.44, rotY: -0.04 },// Blade 4: Lower swept dagger-blade
      ];

      for (const side of [-1, 1] as const) {
        tierConfig.forEach((tc, tier) => {
          const wPivot = new THREE.Group();
          wPivot.position.set(side * 0.86, tc.y, tc.z);
          wPivot.rotation.z = side * tc.rotZ;
          wPivot.rotation.y = side * tc.rotY;
          wPivot.scale.setScalar(tc.scale);

          const bone = new THREE.Mesh(wingBoneGeo, pal.obsidian);
          const plate = new THREE.Mesh(wingBladeGeo, tier % 2 === 0 ? pal.chitin : pal.obsidian);
          plate.position.set(0.08, 0.02, -0.04);
          const conduit = new THREE.Mesh(
            wingConduitGeo,
            tier % 2 === 0 ? pal.glow : violetAccentMat
          );

          if (side < 0) {
            bone.scale.x = -1;
            plate.scale.x = -1;
            conduit.scale.x = -1;
          }

          wPivot.add(bone, plate, conduit);
          bodyRoot.add(wPivot);

          leviWings.push({
            pivot: wPivot,
            side,
            tier,
            baseRotZ: side * tc.rotZ,
            baseRotY: side * tc.rotY,
          });
        });
      }

      // 5. Orbiting Rune-Etched Void Halo behind dorsal hull + 6 Crimson-Violet Shards
      const haloPivot = new THREE.Group();
      haloPivot.position.set(0, 0.56, -0.58);
      haloPivot.rotation.x = 0.34;
      bodyRoot.add(haloPivot);

      const haloRing = new THREE.Mesh(
        cachedGeo('levi_halo_ring_hex', () => new THREE.TorusGeometry(2.15, 0.075, 6, 32)),
        pal.obsidian
      );
      haloRing.rotation.x = Math.PI / 2;
      haloPivot.add(haloRing);

      const runeDashGeo = cachedGeo('levi_rune_dash_bev', () =>
        new THREE.TorusGeometry(2.15, 0.042, 5, 8, Math.PI / 16)
      );
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2;
        const rune = new THREE.Mesh(runeDashGeo, i % 2 === 0 ? pal.glow : violetAccentMat);
        rune.rotation.x = Math.PI / 2;
        rune.rotation.z = a;
        rune.position.y = 0.05;
        haloPivot.add(rune);
      }

      const haloShards: THREE.Mesh[] = [];
      const shardGeo = cachedGeo('levi_halo_shard_oct', () => new THREE.OctahedronGeometry(0.24, 0));
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        const shard = new THREE.Mesh(shardGeo, i % 2 === 0 ? pal.eye : pal.glow);
        shard.scale.set(0.58, 1.85, 0.58);
        shard.position.set(Math.cos(a) * 2.42, 0, Math.sin(a) * 2.42);
        haloPivot.add(shard);
        haloShards.push(shard);
      }

      // 6. SIX Sinuous 3-Segment Trailing Energy-Tipped Tentacles underneath
      const tentSeg1Geo = cachedGeo('levi_tent_s1_f', () =>
        createTaperedTubeGeo(
          [
            [0, 0, 0],
            [0, -0.36, -0.06],
            [0, -0.72, -0.04],
          ],
          (t) => 0.13 * (1 - t * 0.28),
          6,
          5,
          [1, 1],
          true
        )
      );
      const tentSeg2Geo = cachedGeo('levi_tent_s2_f', () =>
        createTaperedTubeGeo(
          [
            [0, 0, 0],
            [0, -0.34, 0.04],
            [0, -0.68, 0.02],
          ],
          (t) => 0.095 * (1 - t * 0.34),
          6,
          5,
          [1, 1],
          true
        )
      );
      const tentSeg3Geo = cachedGeo('levi_tent_s3_f', () =>
        createTaperedTubeGeo(
          [
            [0, 0, 0],
            [0, -0.36, -0.05],
            [0, -0.74, 0],
          ],
          (t) => 0.064 * (1 - t * 0.86),
          6,
          5,
          [1, 1],
          true
        )
      );
      const nodeGemGeo = cachedGeo('levi_tent_gem', () => new THREE.OctahedronGeometry(0.072, 0));

      const tentacleChains: Array<[THREE.Group, THREE.Group, THREE.Group]> = [];
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2 + Math.PI / 6;
        const rx = Math.cos(a) * 0.62;
        const rz = Math.sin(a) * 0.68 - 0.36;

        const seg1 = new THREE.Group();
        seg1.position.set(rx, -0.68, rz);
        seg1.add(new THREE.Mesh(tentSeg1Geo, pal.obsidian));
        const bead1 = new THREE.Mesh(nodeGemGeo, pal.glow);
        bead1.position.set(0, -0.68, 0.05);
        seg1.add(bead1);

        const seg2 = new THREE.Group();
        seg2.position.set(0, -0.7, -0.04);
        seg2.add(new THREE.Mesh(tentSeg2Geo, pal.chitin));
        const bead2 = new THREE.Mesh(nodeGemGeo, violetAccentMat);
        bead2.scale.setScalar(0.84);
        bead2.position.set(0, -0.64, 0.04);
        seg2.add(bead2);
        seg1.add(seg2);

        const seg3 = new THREE.Group();
        seg3.position.set(0, -0.66, 0.02);
        seg3.add(new THREE.Mesh(tentSeg3Geo, pal.obsidian));
        const tipGlow = new THREE.Mesh(nodeGemGeo, pal.glow);
        tipGlow.scale.set(0.65, 1.5, 0.65);
        tipGlow.position.set(0, -0.72, 0);
        seg3.add(tipGlow);
        seg2.add(seg3);

        bodyRoot.add(seg1);
        tentacleChains.push([seg1, seg2, seg3]);
      }

      bodyRoot.scale.setScalar(cfg.visualScale);
      hpBarY = 11.4;
      hpBarWidth = 5.6;
      hpBarHeight = 0.36;

      batchJobs.push(
        { root: aperturePivot },
        ...leviWings.map((w) => ({ root: w.pivot })),
        { root: haloPivot, skip: haloShards },
        {
          root: bodyRoot,
          skip: [
            singularityHeart,
            gyroRing1,
            gyroRing2,
            aperturePivot,
            crownSigil,
            ...leviMandibles,
            ...leviWings.map((w) => w.pivot),
            haloPivot,
            ...tentacleChains.map((c) => c[0]),
          ],
        }
      );

      animators.push((time) => {
        const hover = Math.sin(time * 1.75) * 0.4;
        bodyRoot.position.y = 4.4 + hover;
        bodyRoot.rotation.z = Math.sin(time * 0.95) * 0.038;
        const shScale = baseShadowRadius * (1 - hover * 0.08);
        shadowDisc.scale.set(shScale, shScale, 1);

        // Rotating singularity containment rings & aperture shutters
        gyroRing1.rotation.z = time * 1.15;
        gyroRing1.rotation.y = Math.sin(time * 0.8) * 0.35;
        gyroRing2.rotation.y = -time * 0.92;
        gyroRing2.rotation.z = Math.cos(time * 0.7) * 0.3;
        aperturePivot.rotation.z = -time * 0.8;
        const irisPulse = 1 + Math.sin(time * 3.4) * 0.07;
        aperturePivot.scale.setScalar(irisPulse);
        singularityHeart.scale.setScalar(1 + Math.sin(time * 4.2) * 0.08);

        // Crown sigil & snapping predatory mandibles
        crownSigil.rotation.y = time * 2.4;
        crownSigil.position.y = 1.16 + Math.sin(time * 3.0) * 0.08;
        const jawTwitch = Math.sin(time * 3.2) * 0.1;
        leviMandibles[0].rotation.y = jawTwitch;
        leviMandibles[1].rotation.y = -jawTwitch;

        // Dramatic 4-tier 8-blade biomechanical wing wave undulation
        for (const w of leviWings) {
          const wave = Math.sin(time * 2.55 - w.tier * 0.62);
          w.pivot.rotation.y = w.baseRotY + w.side * wave * 0.28;
          w.pivot.rotation.z = w.baseRotZ + w.side * Math.cos(time * 2.55 - w.tier * 0.62) * 0.18;
        }

        // Orbiting halo & crimson shards
        haloPivot.rotation.y = time * 1.1;
        haloPivot.rotation.z = Math.sin(time * 0.85) * 0.18;
        haloShards.forEach((sh, idx) => {
          sh.position.y = Math.sin(time * 3.2 + idx * 1.05) * 0.24;
          sh.rotation.y = time * 2.8 + idx;
        });

        // 6 Sinuous 3-segment trailing tentacles
        tentacleChains.forEach(([s1, s2, s3], idx) => {
          const phase = time * 2.65 + idx * 1.047;
          s1.rotation.x = Math.sin(phase) * 0.18;
          s1.rotation.z = Math.cos(phase * 0.85) * 0.14;
          s2.rotation.x = Math.sin(phase - 0.85) * 0.28;
          s2.rotation.z = Math.cos(phase * 0.85 - 0.85) * 0.22;
          s3.rotation.x = Math.sin(phase - 1.7) * 0.36;
          s3.rotation.z = Math.cos(phase * 0.85 - 1.7) * 0.28;
        });
      });
      break;
    }

    // ========================================================================
    // 9. VOID SOVEREIGN (V6 3RD BOSS — 虚空君主·星蚀级)
    //    HERO SHOWSTOPPER: Towering Celestial-Void War-Titan!
    //    Beveled obsidian & crimson-gold war-armor + solar-eclipse core +
    //    horned void-mask helm + fractured eclipse halos + twin eclipse war-scythes
    //    + floating segmented armored waist tassets!
    // ========================================================================
    case 'void_sovereign': {
      const obsPbr = getChitinPBR('#110d1c', '#581c87');

      // Flashable war-armor materials (emissive: 0x000000 for crisp hit/status tinting)
      const obsidianMat = registerFlashable(
        flashables,
        new THREE.MeshStandardMaterial({
          color: '#ffffff',
          map: obsPbr.map,
          bumpMap: obsPbr.bumpMap,
          bumpScale: 0.085,
          roughnessMap: obsPbr.roughnessMap,
          emissive: 0x000000,
          roughness: 0.28,
          metalness: 0.58,
        })
      );

      const darkFrameMat = registerFlashable(
        flashables,
        new THREE.MeshStandardMaterial({
          color: '#171226',
          emissive: 0x000000,
          roughness: 0.36,
          metalness: 0.72,
        })
      );

      const crimsonGoldMat = registerFlashable(
        flashables,
        new THREE.MeshStandardMaterial({
          color: '#e5a918',
          emissive: 0x000000,
          roughness: 0.24,
          metalness: 0.88,
        })
      );

      const burnishedCrimsonMat = registerFlashable(
        flashables,
        new THREE.MeshStandardMaterial({
          color: '#7f1d2f',
          emissive: 0x000000,
          roughness: 0.3,
          metalness: 0.68,
        })
      );

      // Cached non-flashable HDR emissive accents (high-contrast celestial eclipse palette)
      const goldEmissiveMat = cachedMat(
        'vsov_gold_em',
        () =>
          new THREE.MeshStandardMaterial({
            color: '#fef08a',
            emissive: '#f59e0b',
            emissiveIntensity: 2.0,
            roughness: 0.14,
            metalness: 0.35,
          })
      );
      const violetEmissiveMat = cachedMat(
        'vsov_violet_em',
        () =>
          new THREE.MeshStandardMaterial({
            color: '#e9d5ff',
            emissive: '#a855f7',
            emissiveIntensity: 2.05,
            roughness: 0.14,
            metalness: 0.2,
          })
      );
      const crimsonEmissiveMat = cachedMat(
        'vsov_crimson_em',
        () =>
          new THREE.MeshStandardMaterial({
            color: '#fecdd3',
            emissive: '#e11d48',
            emissiveIntensity: 2.25,
            roughness: 0.12,
            metalness: 0.15,
          })
      );

      // 1. REGAL DARK-OBSIDIAN & BURNISHED CRIMSON-GOLD BEVELED WAR-ARMOR TORSO
      const innerTorsoGeo = cachedGeo('vsov_inner_torso', () =>
        createBeveledArmorBlockGeo(0.96, 0.44, 0.66, 0.42, 1.04, 0.3, true)
      );
      const innerTorso = new THREE.Mesh(innerTorsoGeo, darkFrameMat);
      innerTorso.position.set(0, 0.38, -0.04);
      bodyRoot.add(innerTorso);

      // Layered beveled chest cuirass plates & gothic high collar gorget
      const cuirassUpperGeo = cachedGeo('vsov_cuirass_upper', () =>
        createChevronArmorPlateGeo(1.18, 0.64, 0.12, 0.22, 0.08, 0.66, 0.82, 0.1, 0.24)
      );
      const cuirassUpper = new THREE.Mesh(cuirassUpperGeo, obsidianMat);
      cuirassUpper.position.set(0, 0.64, 0.22);
      cuirassUpper.rotation.x = Math.PI * 0.46;
      bodyRoot.add(cuirassUpper);

      const collarGorgetGeo = cachedGeo('vsov_gorget', () =>
        createChevronArmorPlateGeo(1.12, 0.68, 0.1, 0.36, 0.14, 0.62, 0.88, 0.1, 0.14)
      );
      const collarGorget = new THREE.Mesh(collarGorgetGeo, burnishedCrimsonMat);
      collarGorget.position.set(0, 0.94, -0.24);
      collarGorget.rotation.x = -0.82;
      bodyRoot.add(collarGorget);

      // 3 Tiered pairs of burnished crimson-gold filigree ribs cradling the eclipse core
      const filigreeRibGeo = cachedGeo('vsov_gold_rib_f', () =>
        createTaperedTubeGeo(
          [
            [0.62, 0.22, -0.08],
            [0.56, 0.08, 0.28],
            [0.36, -0.06, 0.4],
            [0.14, -0.14, 0.34],
          ],
          (t) => 0.044 * (1 - t * 0.5),
          8,
          5,
          [0.85, 1.3],
          true
        )
      );
      const ribY = [0.64, 0.38, 0.12];
      const ribSc = [1.08, 0.96, 0.78];
      for (let r = 0; r < 3; r++) {
        for (const side of [-1, 1]) {
          const rib = new THREE.Mesh(filigreeRibGeo, crimsonGoldMat);
          rib.position.set(0, ribY[r], 0);
          rib.scale.set(side * ribSc[r], ribSc[r], ribSc[r]);
          bodyRoot.add(rib);
        }
      }

      // 2. EXPOSED RADIANT SOLAR-ECLIPSE CHEST CORE
      const coreGroup = new THREE.Group();
      coreGroup.position.set(0, 0.42, 0.32);
      bodyRoot.add(coreGroup);

      const eclipseCoreMat = createEnergyCoreMaterial('#fef08a', '#be123c');
      eclipseCoreMat.uniforms.uIntensity.value = 1.65;
      shaderMaterials.push(eclipseCoreMat);

      const solarSphere = new THREE.Mesh(
        cachedGeo('vsov_solar_sphere', () => new THREE.IcosahedronGeometry(0.29, 2)),
        eclipseCoreMat
      );
      coreGroup.add(solarSphere);

      // Dark obsidian event-horizon eclipse disc suspended directly over solar heart!
      const eclipseDisc = new THREE.Mesh(
        cachedGeo('vsov_eclipse_disc', () => new THREE.CylinderGeometry(0.18, 0.18, 0.04, 12)),
        darkFrameMat
      );
      eclipseDisc.rotation.x = Math.PI / 2;
      eclipseDisc.position.z = 0.25;
      coreGroup.add(eclipseDisc);

      const coreGoldBezel = new THREE.Mesh(
        cachedGeo('vsov_core_bezel', () => new THREE.TorusGeometry(0.35, 0.036, 6, 18)),
        crimsonGoldMat
      );
      coreGroup.add(coreGoldBezel);

      const coreCoronaRing = new THREE.Mesh(
        cachedGeo('vsov_corona_ring', () => new THREE.TorusGeometry(0.24, 0.018, 5, 18)),
        goldEmissiveMat
      );
      coreCoronaRing.position.z = 0.25;
      coreGroup.add(coreCoronaRing);

      const coreSprite = new THREE.Sprite(
        cachedMat(
          'vsov_core_sprite',
          () =>
            new THREE.SpriteMaterial({
              map: getGlowSpriteTexture(),
              color: '#f59e0b',
              transparent: true,
              opacity: 0.26,
              blending: THREE.AdditiveBlending,
              depthWrite: false,
            })
        )
      );
      coreSprite.scale.set(0.95, 0.95, 1);
      coreSprite.position.z = 0.28;
      coreGroup.add(coreSprite);
      noShadowMeshes.push(coreSprite);

      // 3. SCULPTED CROWNED HORNED VOID-MASK HELM + RAZOR GOLD-CRIMSON EYE VISOR
      const helmGroup = new THREE.Group();
      helmGroup.position.set(0, 1.14, 0.06);
      bodyRoot.add(helmGroup);

      const helmSkullGeo = cachedGeo('vsov_helm_skull', () =>
        createBeveledArmorBlockGeo(0.42, 0.32, 0.48, 0.4, 0.44, 0.3, true)
      );
      helmGroup.add(new THREE.Mesh(helmSkullGeo, darkFrameMat));

      // Angular beveled sovereign void-mask faceplate + sculpted jawline
      const faceMaskGeo = cachedGeo('vsov_face_mask_bev', () =>
        createChevronArmorPlateGeo(0.42, 0.48, 0.08, 0.16, 0.08, 0.44, 0.72, 0.07, 0.06)
      );
      const faceMask = new THREE.Mesh(faceMaskGeo, crimsonGoldMat);
      faceMask.position.set(0, -0.02, 0.2);
      faceMask.rotation.x = Math.PI * 0.48;
      helmGroup.add(faceMask);

      // Razor-sharp blazing gold-crimson angular eye visor slit across void-mask
      const visorSlitGeo = cachedGeo('vsov_visor_slit', () =>
        createTaperedTubeGeo(
          [
            [-0.17, 0.08, 0.16],
            [-0.08, 0.03, 0.27],
            [0, 0.01, 0.3],
            [0.08, 0.03, 0.27],
            [0.17, 0.08, 0.16],
          ],
          (t) => 0.03 * (0.5 + Math.sin(t * Math.PI) * 0.65),
          8,
          4,
          [0.9, 1.25],
          true
        )
      );
      helmGroup.add(new THREE.Mesh(visorSlitGeo, crimsonEmissiveMat));

      const thirdEyeGem = new THREE.Mesh(
        cachedGeo('vsov_third_eye', () => new THREE.OctahedronGeometry(0.052, 0)),
        goldEmissiveMat
      );
      thirdEyeGem.scale.set(0.55, 1.65, 0.55);
      thirdEyeGem.position.set(0, 0.14, 0.27);
      helmGroup.add(thirdEyeGem);

      // Twin sweeping obsidian-gold sovereign helm horns
      const sovHornGeo = cachedGeo('vsov_helm_horn', () =>
        createTaperedTubeGeo(
          [
            [0.18, 0.14, 0.02],
            [0.42, 0.34, -0.08],
            [0.52, 0.68, -0.18],
            [0.36, 0.94, 0.04],
          ],
          (t) => 0.082 * (1 - t * 0.86),
          9,
          5,
          [0.78, 1.25],
          true
        )
      );
      for (const side of [-1, 1]) {
        const horn = new THREE.Mesh(sovHornGeo, obsidianMat);
        const hornTrim = new THREE.Mesh(sovHornGeo, crimsonGoldMat);
        hornTrim.scale.set(side * 0.86, 0.88, 0.86);
        hornTrim.position.set(0, -0.04, 0.03);
        if (side < 0) horn.scale.x = -1;
        helmGroup.add(horn, hornTrim);
      }

      // Levitating 5-spire spiked eclipse crown hovering above helm
      const crownPivot = new THREE.Group();
      crownPivot.position.set(0, 1.48, 0.02);
      bodyRoot.add(crownPivot);

      const crownSpireGeo = cachedGeo('vsov_crown_spire_j', () =>
        createJaggedSpikeGeo(0.52, 0.062, 0.06, 0, 4)
      );
      const spireAngles = [-0.88, -0.44, 0, 0.44, 0.88];
      const spireScales = [0.76, 0.96, 1.26, 0.96, 0.76];
      for (let i = 0; i < 5; i++) {
        const ang = spireAngles[i];
        const spireWrap = new THREE.Group();
        spireWrap.position.set(Math.sin(ang) * 0.36, 0, -Math.cos(ang) * 0.16 + 0.06);
        spireWrap.rotation.z = -ang * 0.36;
        spireWrap.scale.setScalar(spireScales[i]);

        spireWrap.add(new THREE.Mesh(crownSpireGeo, i % 2 === 0 ? obsidianMat : crimsonGoldMat));
        crownPivot.add(spireWrap);
      }

      const crownApexCrystal = new THREE.Mesh(
        cachedGeo('vsov_crown_apex', () => new THREE.OctahedronGeometry(0.12, 0)),
        violetEmissiveMat
      );
      crownApexCrystal.scale.set(0.68, 1.75, 0.68);
      crownApexCrystal.position.set(0, 0.34, 0.12);
      crownPivot.add(crownApexCrystal);

      // 4. COUNTER-ROTATING FRACTURED ECLIPSE HALO RINGS + ORBITING VOID SHARDS (behind shoulders!)
      const ringsCenter = new THREE.Group();
      ringsCenter.position.set(0, 0.68, -0.34);
      bodyRoot.add(ringsCenter);

      const rShardGeo = cachedGeo('vsov_orbit_shard', () =>
        createJaggedSpikeGeo(0.32, 0.085, 0, 0, 4)
      );
      const rNodeGeo = cachedGeo('vsov_ring_node', () => new THREE.OctahedronGeometry(0.085, 0));

      // Ring 1 (Inner Fractured Arcs — 4 beveled obsidian & gold segments)
      const eclipseRing1 = new THREE.Group();
      eclipseRing1.rotation.set(0.18, 0, 0.16);
      ringsCenter.add(eclipseRing1);

      const r1ArcGeo = cachedGeo('vsov_r1_arc', () =>
        new THREE.TorusGeometry(0.86, 0.044, 5, 10, Math.PI * 0.36)
      );
      const r1GlowArcGeo = cachedGeo('vsov_r1_glow_arc', () =>
        new THREE.TorusGeometry(0.8, 0.02, 5, 10, Math.PI * 0.32)
      );
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * Math.PI * 2;
        const arc = new THREE.Mesh(r1ArcGeo, i % 2 === 0 ? obsidianMat : crimsonGoldMat);
        arc.rotation.z = a;
        eclipseRing1.add(arc);

        const gArc = new THREE.Mesh(r1GlowArcGeo, i % 2 === 0 ? goldEmissiveMat : crimsonEmissiveMat);
        gArc.rotation.z = a + 0.04;
        eclipseRing1.add(gArc);
      }

      // Ring 2 (Middle Counter-Rotating Gold-Violet Ring + 6 Orbiting Void Shards)
      const eclipseRing2 = new THREE.Group();
      eclipseRing2.rotation.set(-0.24, 0, -0.22);
      ringsCenter.add(eclipseRing2);

      const r2ArcGeo = cachedGeo('vsov_r2_arc', () =>
        new THREE.TorusGeometry(1.18, 0.046, 5, 12, Math.PI * 0.24)
      );
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        const arc = new THREE.Mesh(r2ArcGeo, i % 2 === 0 ? crimsonGoldMat : darkFrameMat);
        arc.rotation.z = a;
        eclipseRing2.add(arc);

        const sh = new THREE.Mesh(rShardGeo, i % 2 === 0 ? violetEmissiveMat : obsidianMat);
        sh.position.set(Math.cos(a + 0.45) * 1.24, Math.sin(a + 0.45) * 1.24, 0);
        sh.rotation.z = a + 0.45 - Math.PI / 2;
        eclipseRing2.add(sh);
      }

      // Ring 3 (Outer Grand Fractured Celestial Eclipse Throne Ring + 8 Orbiting Shards)
      const eclipseRing3 = new THREE.Group();
      eclipseRing3.rotation.set(0.14, 0, 0.08);
      ringsCenter.add(eclipseRing3);

      const r3ArcGeo = cachedGeo('vsov_r3_arc', () =>
        new THREE.TorusGeometry(1.52, 0.054, 6, 12, Math.PI * 0.17)
      );
      const r3GlowGeo = cachedGeo('vsov_r3_glow', () =>
        new THREE.TorusGeometry(1.45, 0.022, 5, 10, Math.PI * 0.14)
      );
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        const arc = new THREE.Mesh(r3ArcGeo, i % 2 === 0 ? obsidianMat : burnishedCrimsonMat);
        arc.rotation.z = a;
        eclipseRing3.add(arc);

        const gArc = new THREE.Mesh(r3GlowGeo, i % 2 === 0 ? goldEmissiveMat : violetEmissiveMat);
        gArc.rotation.z = a + 0.03;
        eclipseRing3.add(gArc);

        const gem = new THREE.Mesh(rNodeGeo, i % 2 === 0 ? goldEmissiveMat : crimsonEmissiveMat);
        gem.scale.set(0.65, 1.55, 0.65);
        gem.position.set(Math.cos(a + 0.38) * 1.62, Math.sin(a + 0.38) * 1.62, 0);
        gem.rotation.z = a + 0.38 - Math.PI / 2;
        eclipseRing3.add(gem);
      }

      // 5. ARTICULATED ARMORED WAR-TITAN ARMS + TWIN COLOSSAL FLOATING ECLIPSE WAR-SCYTHES / GLAIVES!
      const sovPauldronGeo = cachedGeo('vsov_pauldron_bev', () =>
        createChevronArmorPlateGeo(0.76, 0.94, 0.12, 0.28, 0.16, 0.52, 0.82, 0.12, 0.18)
      );
      const sovUpperArmGeo = cachedGeo('vsov_upper_arm', () =>
        createBeveledArmorBlockGeo(0.28, 0.22, 0.3, 0.24, 0.52, 0.28, false)
      );
      const sovGauntletGeo = cachedGeo('vsov_gauntlet', () =>
        createBeveledArmorBlockGeo(0.24, 0.32, 0.28, 0.36, 0.54, 0.26, false)
      );
      const glaiveShaftGeo = cachedGeo('vsov_glaive_shaft', () =>
        new THREE.CylinderGeometry(0.042, 0.048, 2.25, 6)
      );
      const scytheOuterGeo = cachedGeo('vsov_eclipse_scythe_outer', () =>
        createBeveledScytheGeo(1.18, 0.36, 0.055, 0.38, false)
      );
      const scytheEdgeGeo = cachedGeo('vsov_eclipse_scythe_edge', () =>
        createBeveledScytheGeo(1.32, 0.44, 0.028, 0.42, true)
      );
      const pommelBladeGeo = cachedGeo('vsov_pommel_blade', () =>
        createBeveledScytheGeo(0.54, 0.18, 0.036, 0.08, false)
      );

      const warArms: Array<{ shoulder: THREE.Group; elbow: THREE.Group; weapon: THREE.Group; side: -1 | 1 }> = [];
      for (const side of [-1, 1] as const) {
        const shoulder = new THREE.Group();
        shoulder.position.set(side * 0.78, 0.76, 0.02);
        shoulder.rotation.z = side * 0.18;

        // Ornate 2-layer obsidian & burnished gold sovereign pauldron
        const pauld = new THREE.Mesh(sovPauldronGeo, obsidianMat);
        pauld.position.set(side * 0.12, 0.16, -0.02);
        pauld.rotation.set(-0.18, side * 0.2, -side * 0.52);
        shoulder.add(pauld);

        const pauldTrim = new THREE.Mesh(sovPauldronGeo, crimsonGoldMat);
        pauldTrim.position.set(side * 0.16, 0.22, 0.01);
        pauldTrim.rotation.copy(pauld.rotation);
        pauldTrim.scale.set(0.72, 0.72, 0.72);
        shoulder.add(pauldTrim);

        shoulder.add(new THREE.Mesh(sovUpperArmGeo, darkFrameMat));

        const elbow = new THREE.Group();
        elbow.position.set(side * 0.06, -0.48, 0.08);
        elbow.rotation.x = -0.58;
        shoulder.add(elbow);

        elbow.add(new THREE.Mesh(sovGauntletGeo, obsidianMat));

        const gauntletConduit = new THREE.Mesh(
          cachedGeo('vsov_gauntlet_conduit', () => new THREE.OctahedronGeometry(0.075, 0)),
          side < 0 ? violetEmissiveMat : goldEmissiveMat
        );
        gauntletConduit.scale.set(0.65, 2.2, 0.65);
        gauntletConduit.position.set(side * 0.14, -0.26, 0.08);
        elbow.add(gauntletConduit);

        // Colossal Floating Eclipse War-Scythe / Energy Glaive anchored by gauntlet
        const weapon = new THREE.Group();
        weapon.position.set(side * 0.18, -0.5, 0.28);
        weapon.rotation.set(0.55, side * 0.22, -side * 0.18);

        weapon.add(new THREE.Mesh(glaiveShaftGeo, darkFrameMat));

        // Golden rune collars along glaive shaft
        for (const ry of [-0.62, 0.12, 0.78]) {
          const collar = new THREE.Mesh(
            cachedGeo('vsov_glaive_collar', () => new THREE.TorusGeometry(0.075, 0.026, 5, 6)),
            crimsonGoldMat
          );
          collar.rotation.x = Math.PI / 2;
          collar.position.y = ry;
          weapon.add(collar);
        }

        // Top sweeping curved Obsidian + Blazing Crimson-Gold-Violet Eclipse Scythe Blade!
        const bladeAnchor = new THREE.Group();
        bladeAnchor.position.set(0, 0.98, 0);
        bladeAnchor.rotation.set(-0.22, 0, 0);
        weapon.add(bladeAnchor);

        const bOuter = new THREE.Mesh(scytheOuterGeo, obsidianMat);
        bOuter.rotation.z = side * 0.08;
        bladeAnchor.add(bOuter);

        const bEdge = new THREE.Mesh(
          scytheEdgeGeo,
          side < 0 ? crimsonEmissiveMat : goldEmissiveMat
        );
        bEdge.position.set(0, -0.04, 0.05);
        bladeAnchor.add(bEdge);

        const bCoreGem = new THREE.Mesh(rNodeGeo, violetEmissiveMat);
        bCoreGem.scale.set(0.8, 1.3, 0.8);
        bCoreGem.position.set(0, 0.04, 0.14);
        bladeAnchor.add(bCoreGem);

        // Bottom counter-glaive pommel blade
        const pommel = new THREE.Mesh(pommelBladeGeo, crimsonGoldMat);
        pommel.position.set(0, -1.08, 0);
        pommel.rotation.x = Math.PI * 0.5;
        weapon.add(pommel);

        elbow.add(weapon);
        bodyRoot.add(shoulder);
        warArms.push({ shoulder, elbow, weapon, side });
      }

      // 6. FLOATING SEGMENTED ARMORED WAIST TASSETS (6 hovering beveled skirt plates!)
      const tassetsGroup = new THREE.Group();
      tassetsGroup.position.set(0, -0.18, 0);
      bodyRoot.add(tassetsGroup);

      // Glowing violet-gold void conduit core descending beneath waist
      const waistConduit = new THREE.Mesh(
        cachedGeo('vsov_waist_conduit', () =>
          createFacetedPodGeo(
            [
              [0.02, -0.78],
              [0.14, -0.44],
              [0.24, -0.06],
              [0.18, 0.14],
            ],
            6,
            [1, 1, 1],
            true
          )
        ),
        violetEmissiveMat
      );
      tassetsGroup.add(waistConduit);

      const tassetPlateGeo = cachedGeo('vsov_tasset_plate', () =>
        createChevronArmorPlateGeo(0.42, 0.78, 0.075, 0.14, 0.08, 0.42, 0.86, 0.06, 0.14)
      );
      const tassetPlates: Array<{ wrap: THREE.Group; baseAngle: number }> = [];
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        const wrap = new THREE.Group();
        wrap.rotation.y = a;

        const plate = new THREE.Mesh(
          tassetPlateGeo,
          i % 2 === 0 ? obsidianMat : burnishedCrimsonMat
        );
        plate.position.set(0, -0.34, 0.38);
        plate.rotation.x = -Math.PI * 0.44;
        wrap.add(plate);

        const goldTrim = new THREE.Mesh(
          cachedGeo('vsov_tasset_trim', () =>
            createBeveledArmorBlockGeo(0.28, 0.2, 0.04, 0.04, 0.06, 0.2, true)
          ),
          crimsonGoldMat
        );
        goldTrim.position.set(0, -0.1, 0.44);
        wrap.add(goldTrim);

        tassetsGroup.add(wrap);
        tassetPlates.push({ wrap, baseAngle: a });
      }

      // Twin flanking orbiting Void Obelisk monoliths
      const obeliskOrbitGroup = new THREE.Group();
      obeliskOrbitGroup.position.set(0, 0.34, 0);
      bodyRoot.add(obeliskOrbitGroup);

      const obeliskBodyGeo = cachedGeo('vsov_obelisk_body_f', () =>
        createFacetedPodGeo(
          [
            [0.015, -0.58],
            [0.15, -0.34],
            [0.22, 0.0],
            [0.18, 0.36],
            [0.015, 0.64],
          ],
          4,
          [0.85, 1.0, 0.46],
          true
        )
      );
      const obeliskSlitGeo = cachedGeo('vsov_obelisk_slit_f', () =>
        createBeveledArmorBlockGeo(0.06, 0.06, 0.22, 0.22, 0.68, 0.2, true)
      );
      const obeliskShields: THREE.Group[] = [];
      for (const side of [-1, 1] as const) {
        const shield = new THREE.Group();
        shield.position.set(side * 1.66, 0, 0.14);
        shield.rotation.y = -side * 0.26;
        shield.add(new THREE.Mesh(obeliskBodyGeo, obsidianMat));
        shield.add(
          new THREE.Mesh(obeliskSlitGeo, side < 0 ? violetEmissiveMat : goldEmissiveMat)
        );
        const topCap = new THREE.Mesh(rNodeGeo, goldEmissiveMat);
        topCap.scale.set(0.68, 1.4, 0.68);
        topCap.position.y = 0.7;
        shield.add(topCap);
        obeliskOrbitGroup.add(shield);
        obeliskShields.push(shield);
      }

      bodyRoot.scale.setScalar(cfg.visualScale);
      hpBarY = 10.6;
      hpBarWidth = 5.8;
      hpBarHeight = 0.38;

      batchJobs.push(
        { root: crownPivot, skip: [crownApexCrystal] },
        { root: eclipseRing1 },
        { root: eclipseRing2 },
        { root: eclipseRing3 },
        ...warArms.map((a) => ({ root: a.weapon })),
        ...obeliskShields.map((s) => ({ root: s })),
        {
          root: bodyRoot,
          skip: [
            solarSphere,
            coreGoldBezel,
            coreCoronaRing,
            crownPivot,
            eclipseRing1,
            eclipseRing2,
            eclipseRing3,
            ...warArms.map((a) => a.shoulder),
            tassetsGroup,
            obeliskOrbitGroup,
          ],
        }
      );

      animators.push((time, _dt, moveSpeed) => {
        const hover = Math.sin(time * 1.65) * 0.28;
        bodyRoot.position.y = 3.0 + hover;
        bodyRoot.rotation.z = Math.sin(time * 0.85) * 0.03;
        bodyRoot.rotation.x = Math.min(0.09, moveSpeed * 0.015);
        const shScale = baseShadowRadius * (1 - hover * 0.09);
        shadowDisc.scale.set(shScale, shScale, 1);

        // Solar-eclipse chest core pulse & counter-rotating corona
        const corePulse = 1 + Math.sin(time * 3.8) * 0.08;
        solarSphere.scale.setScalar(corePulse);
        coreGoldBezel.rotation.z = time * 0.85;
        coreCoronaRing.rotation.z = -time * 1.3;

        // 3 Counter-rotating fractured eclipse halo rings behind shoulders
        eclipseRing1.rotation.z = time * 1.35;
        eclipseRing2.rotation.z = -time * 0.95;
        eclipseRing2.rotation.y = Math.sin(time * 0.75) * 0.2;
        eclipseRing3.rotation.z = time * 0.56;
        eclipseRing3.rotation.x = 0.14 + Math.cos(time * 0.65) * 0.12;

        // Articulated war-titan arms & colossal eclipse war-scythes menacing sweep
        for (const a of warArms) {
          const ph = time * 1.85 + (a.side > 0 ? 0 : Math.PI * 0.6);
          a.shoulder.rotation.x = Math.sin(ph) * 0.18;
          a.shoulder.rotation.z = a.side * (0.18 + Math.cos(ph) * 0.07);
          a.elbow.rotation.x = -0.58 + Math.sin(ph - 0.5) * 0.16;
          a.weapon.rotation.x = 0.55 + Math.cos(ph) * 0.14;
        }

        // Floating segmented waist tassets breathing radially
        tassetsGroup.rotation.y = Math.sin(time * 0.7) * 0.12;
        const flare = 1 + Math.sin(time * 2.4) * 0.06;
        for (const tp of tassetPlates) {
          tp.wrap.scale.set(flare, 1, flare);
        }

        // Levitating spiked crown & apex diamond
        crownPivot.position.y = 1.48 + Math.sin(time * 2.4) * 0.06;
        crownApexCrystal.rotation.y = time * 2.5;
        crownApexCrystal.position.y = 0.34 + Math.sin(time * 3.2) * 0.05;

        // Flanking Void Obelisk shields gently orbiting
        obeliskOrbitGroup.rotation.y = Math.sin(time * 0.65) * 0.5;
        obeliskShields[0].position.y = Math.sin(time * 2.2) * 0.15;
        obeliskShields[1].position.y = Math.sin(time * 2.2 + Math.PI) * 0.15;
      });
      break;
    }
  }

  // Enable real shadows on sculpted anatomy, excluding additive FX / translucent shells
  enableShadows(bodyRoot, true, true);
  for (const fx of noShadowMeshes) {
    fx.castShadow = false;
    fx.receiveShadow = false;
  }

  // Batch static sub-meshes bottom-up after shadow flags are finalized (preserves shared materials for hit-flash!)
  for (const job of batchJobs) {
    normalizeMirroredMeshes(job.root, job.skip);
    mergeStaticMeshesInGroup(job.root, { skip: job.skip });
  }

  // Floating diegetic HP Bar
  const hpBar = createDiegeticHpBar(
    hpBarWidth,
    hpBarHeight,
    hpBarY,
    cfg.isBoss ? '#ef4444' : '#f43f5e'
  );
  hpBar.hpBarGroup.visible = cfg.isBoss;
  group.add(hpBar.hpBarGroup);

  // ============================================================================
  // Material Hit-Flash & Elemental Status FX (Carapace Only — Zero Washout!)
  // ============================================================================

  let hitFlash = 0;
  let isChilled = false;
  let isBurning = false;
  let lastTime = 0;

  const applyMaterialVisualState = (time: number): void => {
    const burnFlicker = isBurning ? 0.65 + 0.35 * Math.sin(time * 22.0) : 0;
    for (const entry of flashables) {
      entry.mat.color.copy(entry.baseColor);
      entry.mat.emissive.copy(entry.baseEmissive);
      let emInt = entry.baseEmissiveIntensity;

      if (isChilled) {
        entry.mat.color.lerp(CHILL_COLOR, cfg.isBoss ? 0.22 : 0.34);
        entry.mat.emissive.lerp(CHILL_COLOR, cfg.isBoss ? 0.3 : 0.42);
        emInt = Math.max(emInt, cfg.isBoss ? 0.24 : 0.38);
      }
      if (isBurning) {
        entry.mat.emissive.lerp(BURN_COLOR, cfg.isBoss ? 0.46 : 0.6);
        emInt = Math.max(emInt, (cfg.isBoss ? 0.42 : 0.66) * burnFlicker);
      }
      if (hitFlash > 0.01) {
        if (cfg.isBoss) {
          entry.mat.emissive.lerp(BURN_COLOR, hitFlash * 0.44);
          emInt += hitFlash * 0.34;
        } else {
          entry.mat.emissive.lerp(WHITE_COLOR, hitFlash * 0.48);
          emInt += hitFlash * 0.46;
        }
      }
      entry.mat.emissiveIntensity = emInt;
    }
  };

  const setHealthRatio = (r: number): void => {
    const clamped = Math.max(0, Math.min(1, r));
    hpBar.hpBarFill.scale.x = Math.max(0.001, clamped);
    hpBar.hpBarGroup.visible = cfg.isBoss ? clamped > 0 : clamped < 0.999 && clamped > 0;
  };

  const setHitFlash = (v: number): void => {
    hitFlash = Math.max(0, Math.min(1, v));
    applyMaterialVisualState(lastTime);
  };

  const setStatusEffects = (chilled: boolean, burning: boolean): void => {
    isChilled = chilled;
    isBurning = burning;
    applyMaterialVisualState(lastTime);
  };

  const update = (time: number, dt: number, moveSpeed: number): void => {
    lastTime = time;
    for (const mat of shaderMaterials) {
      if (mat.uniforms.uTime) {
        mat.uniforms.uTime.value = time;
      }
    }
    for (const anim of animators) {
      anim(time, dt, moveSpeed);
    }
    hpBar.hpBarGroup.rotation.y = -group.rotation.y;
    if (isBurning || hitFlash > 0.01) {
      applyMaterialVisualState(time);
    }
  };

  return {
    group,
    hpBarGroup: hpBar.hpBarGroup,
    hpBarFill: hpBar.hpBarFill,
    update,
    setHealthRatio,
    setHitFlash,
    setStatusEffects,
  };
}
