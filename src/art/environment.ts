// ============================================================================
// LAST BEACON: ASHES OF TERRA (《最后信标：地球余烬》)
// AAA-Indie 180m × 180m Wasteland Terrain, Outpost Dawn Citadel & 4 Biomes
// ============================================================================

import * as THREE from 'three';
import { BIOMES, FIELD_LOGS, GAME_CONSTANTS } from '../data';
import { mergeStaticMeshesInGroup } from './meshBatcher';
import {
  createGroundFissureMaterial,
  createTacticalGridMaterial,
  createVolumetricBeamMaterial,
} from './shaders';
import {
  getConcreteDeckPBR,
  getCraterDecalTexture,
  getGlowSpriteTexture,
  getSciFiArmorPBR,
  getSoftSmokeTexture,
  getWastelandPBR,
  type PBRTextureSet,
} from './textures';

export interface EnvironmentObstacle {
  x: number;
  z: number;
  radius: number;
}

export interface WastelandEnvironment {
  group: THREE.Group;
  obstacles: EnvironmentObstacle[];
  update(time: number, dt: number, nightFactor: number): void;
  dispose(): void;
}

interface PulsingMaterialEntry {
  mat: THREE.MeshStandardMaterial;
  baseEmissive: number;
  nightBoost: number;
  speed: number;
  phase: number;
  mode?: 'sine' | 'flicker' | 'strobe';
}

interface PulsingSpriteEntry {
  mat: THREE.SpriteMaterial | THREE.MeshBasicMaterial;
  baseOpacity: number;
  nightBoost: number;
  speed: number;
  phase: number;
  mode?: 'sine' | 'flicker' | 'strobe';
}

interface AnimatedBeamEntry {
  mat: THREE.ShaderMaterial;
  baseOpacity: number;
  nightBoost: number;
  flickerPhase?: number;
}

interface AnimatedFissureEntry {
  mat: THREE.ShaderMaterial;
  baseIntensity: number;
  nightBoost: number;
}

interface RotatingDishEntry {
  azimuthPivot: THREE.Object3D;
  elevationPivot: THREE.Object3D;
  speed: number;
  baseYaw: number;
  basePitch: number;
  phase: number;
}

// ============================================================================
// Deterministic PRNG, Noise & Geometry Helpers
// ============================================================================

function createSeededRng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hash2D(x: number, z: number): number {
  const s = Math.sin(x * 127.1 + z * 311.7) * 43758.5453123;
  return s - Math.floor(s);
}

function smoothNoise(x: number, z: number): number {
  const ix = Math.floor(x);
  const iz = Math.floor(z);
  const fx = x - ix;
  const fz = z - iz;
  const ux = fx * fx * (3 - 2 * fx);
  const uz = fz * fz * (3 - 2 * fz);
  const a = hash2D(ix, iz);
  const b = hash2D(ix + 1, iz);
  const c = hash2D(ix, iz + 1);
  const d = hash2D(ix + 1, iz + 1);
  return a + (b - a) * ux + (c - a) * uz + (a - b - c + d) * ux * uz;
}

function fbmNoise(x: number, z: number): number {
  return (
    smoothNoise(x, z) * 0.56 +
    smoothNoise(x * 2.1 + 13.7, z * 2.1 - 9.4) * 0.29 +
    smoothNoise(x * 4.3 - 5.2, z * 4.3 + 17.8) * 0.15
  );
}

/** Lift dark canonical biome hues into rich sunlit stylized terracotta/slate/bronze/obsidian tones */
function buildStylizedBiomeColor(hex: string, liftHex: string, mix: number): THREE.Color {
  const c = new THREE.Color(hex);
  c.multiplyScalar(1.68);
  c.lerp(new THREE.Color(liftHex), mix);
  return c;
}

/**
 * Re-projects world-aligned planar UVs onto horizontal BufferGeometry faces so
 * cached PBR textures tile at crisp uniform world scale without mutating shared Texture.repeat.
 */
function applyPlanarXZUVs(geo: THREE.BufferGeometry, tileMeters: number): void {
  const pos = geo.attributes.position as THREE.BufferAttribute;
  const uv = geo.attributes.uv as THREE.BufferAttribute | undefined;
  if (!uv) return;
  const inv = 1 / Math.max(0.25, tileMeters);
  for (let i = 0; i < pos.count; i++) {
    uv.setXY(i, pos.getX(i) * inv, pos.getZ(i) * inv);
  }
  uv.needsUpdate = true;
}

/** Re-projects clean box-scaled UVs without mutating cached textures */
function scaleGeometryUVs(geo: THREE.BufferGeometry, scaleU: number, scaleV: number): void {
  const uv = geo.attributes.uv as THREE.BufferAttribute | undefined;
  if (!uv) return;
  for (let i = 0; i < uv.count; i++) {
    uv.setXY(i, uv.getX(i) * scaleU, uv.getY(i) * scaleV);
  }
  uv.needsUpdate = true;
}

/** Build a custom faceted hexagonal crystal prism topped by a sharp 6-sided pyramid */
function createCrystalSpireGeometry(baseRadius: number, bodyHeight: number, tipHeight: number): THREE.BufferGeometry {
  const sides = 6;
  const positions: number[] = [];
  const uvs: number[] = [];

  const topR = baseRadius * 0.62;
  const totalH = bodyHeight + tipHeight;

  const pushTri = (
    ax: number, ay: number, az: number, au: number, av: number,
    bx: number, by: number, bz: number, bu: number, bv: number,
    cx: number, cy: number, cz: number, cu: number, cv: number
  ) => {
    positions.push(ax, ay, az, bx, by, bz, cx, cy, cz);
    uvs.push(au, av, bu, bv, cu, cv);
  };

  for (let i = 0; i < sides; i++) {
    const a0 = (i / sides) * Math.PI * 2;
    const a1 = ((i + 1) / sides) * Math.PI * 2;
    const u0 = i / sides;
    const u1 = (i + 1) / sides;

    const bx0 = Math.cos(a0) * baseRadius;
    const bz0 = Math.sin(a0) * baseRadius;
    const bx1 = Math.cos(a1) * baseRadius;
    const bz1 = Math.sin(a1) * baseRadius;

    const tx0 = Math.cos(a0) * topR;
    const tz0 = Math.sin(a0) * topR;
    const tx1 = Math.cos(a1) * topR;
    const tz1 = Math.sin(a1) * topR;

    const vMid = bodyHeight / totalH;

    // Prism side quad (CCW outward winding)
    pushTri(bx0, 0, bz0, u0, 0, tx0, bodyHeight, tz0, u0, vMid, bx1, 0, bz1, u1, 0);
    pushTri(bx1, 0, bz1, u1, 0, tx0, bodyHeight, tz0, u0, vMid, tx1, bodyHeight, tz1, u1, vMid);

    // Sharp faceted pyramid tip
    pushTri(tx0, bodyHeight, tz0, u0, vMid, 0, totalH, 0, (u0 + u1) * 0.5, 1, tx1, bodyHeight, tz1, u1, vMid);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds a natural multi-tiered beveled sedimentary rock outcrop with flat wind-eroded
 * strata shelves and vertical basalt-to-sandstone vertex-color shading.
 */
function createSculptedRockOutcropGeometry(): THREE.BufferGeometry {
  const radialSegs = 12;
  const rng = createSeededRng(51923);
  const radii: number[] = [];
  const heights: number[] = [];
  for (let i = 0; i < radialSegs; i++) {
    const a = (i / radialSegs) * Math.PI * 2;
    const lobe = 0.84 + Math.sin(a * 2.0 + 0.5) * 0.16 + Math.cos(a * 3.0 - 0.9) * 0.11;
    radii.push(lobe * (0.9 + rng() * 0.2));
    heights.push(0.24 + Math.sin(a * 2.0 - 0.4) * 0.05 + rng() * 0.08);
  }

  const positions: number[] = [];
  const uvs: number[] = [];
  const colors: number[] = [];
  const pushTri = (
    ax: number, ay: number, az: number, au: number, av: number, acr: number, acg: number, acb: number,
    bx: number, by: number, bz: number, bu: number, bv: number, bcr: number, bcg: number, bcb: number,
    cx: number, cy: number, cz: number, cu: number, cv: number, ccr: number, ccg: number, ccb: number
  ) => {
    positions.push(ax, ay, az, bx, by, bz, cx, cy, cz);
    uvs.push(au, av, bu, bv, cu, cv);
    colors.push(acr, acg, acb, bcr, bcg, bcb, ccr, ccg, ccb);
  };

  // Flat wind-eroded caprock center (subtle tilt, never a pointy cone)
  const capX = 0.06;
  const capY = 0.32;
  const capZ = -0.04;

  for (let i = 0; i < radialSegs; i++) {
    const next = (i + 1) % radialSegs;
    const a0 = (i / radialSegs) * Math.PI * 2;
    const a1 = (next / radialSegs) * Math.PI * 2;
    const c0 = Math.cos(a0);
    const s0 = Math.sin(a0);
    const c1 = Math.cos(a1);
    const s1 = Math.sin(a1);

    const r0 = radii[i];
    const r1 = radii[next];
    const h0 = heights[i];
    const h1 = heights[next];

    // Flared grounded talus foot (sunk below y=0 for zero floating gap)
    const fx0 = c0 * r0 * 1.24;
    const fz0 = s0 * r0 * 1.24;
    const fx1 = c1 * r1 * 1.24;
    const fz1 = s1 * r1 * 1.24;

    // Lower strata terrace rim
    const mx0 = c0 * r0 * 0.9;
    const mz0 = s0 * r0 * 0.9;
    const mx1 = c1 * r1 * 0.9;
    const mz1 = s1 * r1 * 0.9;
    const my0 = h0 * 0.62;
    const my1 = h1 * 0.62;

    // Upper stepped caprock rim
    const tx0 = c0 * r0 * 0.62;
    const tz0 = s0 * r0 * 0.62;
    const tx1 = c1 * r1 * 0.62;
    const tz1 = s1 * r1 * 0.62;

    // Lower cliff skirt (darker grounded basalt shadow)
    pushTri(
      fx0, -0.06, fz0, fx0 * 0.5, fz0 * 0.5, 0.52, 0.48, 0.50,
      mx0, my0, mz0, mx0 * 0.5, mz0 * 0.5, 0.78, 0.72, 0.70,
      fx1, -0.06, fz1, fx1 * 0.5, fz1 * 0.5, 0.52, 0.48, 0.50
    );
    pushTri(
      fx1, -0.06, fz1, fx1 * 0.5, fz1 * 0.5, 0.52, 0.48, 0.50,
      mx0, my0, mz0, mx0 * 0.5, mz0 * 0.5, 0.78, 0.72, 0.70,
      mx1, my1, mz1, mx1 * 0.5, mz1 * 0.5, 0.78, 0.72, 0.70
    );

    // Upper beveled strata step (warmer sunlit face)
    pushTri(
      mx0, my0, mz0, mx0 * 0.5, mz0 * 0.5, 0.84, 0.74, 0.68,
      tx0, h0, tz0, tx0 * 0.5, tz0 * 0.5, 1.12, 0.96, 0.84,
      mx1, my1, mz1, mx1 * 0.5, mz1 * 0.5, 0.84, 0.74, 0.68
    );
    pushTri(
      mx1, my1, mz1, mx1 * 0.5, mz1 * 0.5, 0.84, 0.74, 0.68,
      tx0, h0, tz0, tx0 * 0.5, tz0 * 0.5, 1.12, 0.96, 0.84,
      tx1, h1, tz1, tx1 * 0.5, tz1 * 0.5, 1.12, 0.96, 0.84
    );

    // Flat wind-eroded caprock plateau
    pushTri(
      tx0, h0, tz0, tx0 * 0.5, tz0 * 0.5, 1.16, 1.0, 0.88,
      capX, capY, capZ, 0.5, 0.5, 1.22, 1.05, 0.92,
      tx1, h1, tz1, tx1 * 0.5, tz1 * 0.5, 1.16, 1.0, 0.88
    );
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds a multi-tiered wind-carved stratified desert mesa ('mesa') or slanted basalt crag ('crag')
 * with stepped horizontal sedimentary ledges, broad grounded flared talus base, flat eroded caprock,
 * and baked vertical vertex colors (dark charcoal-basalt lower shadow cliffs -> warm sunlit terracotta top).
 */
function createStratifiedMesaGeometry(seed: number, variant: 'mesa' | 'crag'): THREE.BufferGeometry {
  const rng = createSeededRng(seed);
  const isMesa = variant === 'mesa';
  const radialSegs = isMesa ? 14 : 12;

  const aspectX = isMesa ? 1.22 : 1.38;
  const aspectZ = isMesa ? 0.86 : 0.68;

  // Angular geological planform with canyon fault-line buttresses
  const baseRadii: number[] = [];
  const flutePhase: number[] = [];
  for (let i = 0; i < radialSegs; i++) {
    const a = (i / radialSegs) * Math.PI * 2;
    const lobe =
      0.86 +
      Math.sin(a * 2.0 + 0.45) * 0.14 +
      Math.cos(a * 3.0 - 0.85) * 0.11 +
      Math.sin(a * 5.0 + 1.1) * 0.06;
    baseRadii.push(lobe * (0.9 + rng() * 0.2));
    flutePhase.push((rng() - 0.5) * 0.1);
  }

  // Normalized height tiers from buried talus skirt (-0.18) to flat wind-eroded caprock (1.0)
  interface StrataTier {
    y: number;
    rScale: number;
    shearX: number;
    shearZ: number;
    tiltX: number;
    col: [number, number, number];
    creviceCol?: [number, number, number];
  }

  const tiers: StrataTier[] = isMesa
    ? [
        // Broad grounded flared talus apron (deep charcoal-basalt shadow rock)
        { y: -0.18, rScale: 1.48, shearX: 0.0, shearZ: 0.0, tiltX: 0.0, col: [0.30, 0.26, 0.29] },
        { y: 0.14, rScale: 1.16, shearX: 0.02, shearZ: -0.01, tiltX: 0.0, col: [0.40, 0.34, 0.36] },
        // Lower vertical basalt cliff wall
        { y: 0.38, rScale: 1.03, shearX: 0.03, shearZ: -0.01, tiltX: 0.01, col: [0.54, 0.42, 0.40] },
        // Mid horizontal sedimentary ledge shelf (sunlit sandstone top lip)
        { y: 0.45, rScale: 0.85, shearX: 0.04, shearZ: -0.02, tiltX: 0.01, col: [0.96, 0.68, 0.50], creviceCol: [0.38, 0.28, 0.28] },
        // Upper warm rust-terracotta cliff face
        { y: 0.72, rScale: 0.77, shearX: 0.05, shearZ: -0.02, tiltX: 0.02, col: [1.08, 0.74, 0.52] },
        // Upper wind-carved terrace step
        { y: 0.80, rScale: 0.63, shearX: 0.06, shearZ: -0.02, tiltX: 0.02, col: [1.24, 0.88, 0.62], creviceCol: [0.52, 0.36, 0.30] },
        // Flat eroded tableland caprock rim
        { y: 0.96, rScale: 0.56, shearX: 0.06, shearZ: -0.02, tiltX: 0.025, col: [1.32, 0.95, 0.68] },
      ]
    : [
        // Wind-sheared stratified basalt ridge / leaning mesa crag
        { y: -0.18, rScale: 1.42, shearX: -0.04, shearZ: 0.0, tiltX: 0.0, col: [0.28, 0.25, 0.29] },
        { y: 0.16, rScale: 1.10, shearX: 0.02, shearZ: 0.01, tiltX: 0.02, col: [0.38, 0.33, 0.37] },
        { y: 0.42, rScale: 0.94, shearX: 0.08, shearZ: 0.01, tiltX: 0.05, col: [0.52, 0.40, 0.40] },
        { y: 0.50, rScale: 0.76, shearX: 0.11, shearZ: 0.02, tiltX: 0.07, col: [0.94, 0.66, 0.48], creviceCol: [0.34, 0.26, 0.28] },
        { y: 0.78, rScale: 0.64, shearX: 0.17, shearZ: 0.02, tiltX: 0.11, col: [1.10, 0.76, 0.54] },
        { y: 0.95, rScale: 0.46, shearX: 0.22, shearZ: 0.03, tiltX: 0.14, col: [1.28, 0.92, 0.66] },
      ];

  const ringPts: Array<Array<{ x: number; y: number; z: number; u: number; v: number }>> = [];
  for (let t = 0; t < tiers.length; t++) {
    const tier = tiers[t];
    const pts: Array<{ x: number; y: number; z: number; u: number; v: number }> = [];
    for (let i = 0; i < radialSegs; i++) {
      const a = (i / radialSegs) * Math.PI * 2;
      const ca = Math.cos(a);
      const sa = Math.sin(a);
      // Slight radial weathering jitter per strata band
      const bandErode = 1.0 + flutePhase[i] * Math.sin(t * 1.9 + i * 0.7);
      const r = baseRadii[i] * tier.rScale * bandErode;
      const px = ca * r * aspectX + tier.shearX;
      const pz = sa * r * aspectZ + tier.shearZ;
      // Subtle strata dip along X for natural geological bedding planes
      const py = tier.y + ca * tier.tiltX + (t > 0 ? Math.sin(a * 3.0 + t) * 0.014 : 0);
      pts.push({ x: px, y: py, z: pz, u: (i / radialSegs) * 2.5, v: tier.y * 1.8 });
    }
    ringPts.push(pts);
  }

  const positions: number[] = [];
  const uvs: number[] = [];
  const colors: number[] = [];

  const pushTri = (
    a: { x: number; y: number; z: number; u: number; v: number }, ca: [number, number, number],
    b: { x: number; y: number; z: number; u: number; v: number }, cb: [number, number, number],
    c: { x: number; y: number; z: number; u: number; v: number }, cc: [number, number, number]
  ) => {
    positions.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z);
    uvs.push(a.u, a.v, b.u, b.v, c.u, c.v);
    colors.push(ca[0], ca[1], ca[2], cb[0], cb[1], cb[2], cc[0], cc[1], cc[2]);
  };

  for (let t = 0; t < tiers.length - 1; t++) {
    const lowRing = ringPts[t];
    const hiRing = ringPts[t + 1];
    const isLedgeShelf = tiers[t + 1].creviceCol !== undefined;
    const colLow = isLedgeShelf ? tiers[t + 1].creviceCol! : tiers[t].col;
    const colHi = tiers[t + 1].col;

    for (let i = 0; i < radialSegs; i++) {
      const next = (i + 1) % radialSegs;
      const p00 = lowRing[i];
      const p01 = lowRing[next];
      const p10 = hiRing[i];
      const p11 = hiRing[next];

      // Outward CCW winding (verified: (p10-p00) x (p01-p00) points radially outward)
      pushTri(p00, colLow, p10, colHi, p01, colLow);
      pushTri(p01, colLow, p10, colHi, p11, colHi);
    }
  }

  // Flat wind-eroded caprock plateau top (slightly recessed inner mesa table, never a pointy cone)
  const topRing = ringPts[tiers.length - 1];
  const topTier = tiers[tiers.length - 1];
  const capCenter = {
    x: topTier.shearX + (isMesa ? 0.02 : 0.06),
    y: topTier.y + (isMesa ? 0.035 : 0.065),
    z: topTier.shearZ - 0.01,
    u: 0.5,
    v: 0.5,
  };
  const capCol: [number, number, number] = [1.34, 0.96, 0.70];
  for (let i = 0; i < radialSegs; i++) {
    const next = (i + 1) % radialSegs;
    pushTri(topRing[i], topTier.col, capCenter, capCol, topRing[next], topTier.col);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds a grounded, terraced angular bedrock cradle plinth (replaces raw DodecahedronGeometry
 * underneath Crystal Crater spires and Obsidian Rift monoliths).
 */
function createRockCradleGeometry(seed: number): THREE.BufferGeometry {
  const rng = createSeededRng(seed);
  const segs = 10;
  const radii: number[] = [];
  for (let i = 0; i < segs; i++) {
    const a = (i / segs) * Math.PI * 2;
    radii.push((0.85 + Math.sin(a * 2 + 0.6) * 0.16 + Math.cos(a * 3 - 0.5) * 0.1) * (0.9 + rng() * 0.2));
  }

  const tiers = [
    { y: -0.1, r: 1.32 },
    { y: 0.22, r: 1.02 },
    { y: 0.34, r: 0.76 },
    { y: 0.48, r: 0.58 },
  ];

  const ringPts = tiers.map((tier, t) =>
    radii.map((rad, i) => {
      const a = (i / segs) * Math.PI * 2;
      const r = rad * tier.r;
      return {
        x: Math.cos(a) * r * 1.15,
        y: tier.y + (t > 0 ? Math.sin(a * 2 + t) * 0.035 : 0),
        z: Math.sin(a) * r * 0.92,
        u: Math.cos(a) * r * 0.5 + 0.5,
        v: Math.sin(a) * r * 0.5 + 0.5,
      };
    })
  );

  const positions: number[] = [];
  const uvs: number[] = [];
  const pushTri = (
    a: { x: number; y: number; z: number; u: number; v: number },
    b: { x: number; y: number; z: number; u: number; v: number },
    c: { x: number; y: number; z: number; u: number; v: number }
  ) => {
    positions.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z);
    uvs.push(a.u, a.v, b.u, b.v, c.u, c.v);
  };

  for (let t = 0; t < ringPts.length - 1; t++) {
    for (let i = 0; i < segs; i++) {
      const next = (i + 1) % segs;
      pushTri(ringPts[t][i], ringPts[t + 1][i], ringPts[t][next]);
      pushTri(ringPts[t][next], ringPts[t + 1][i], ringPts[t + 1][next]);
    }
  }
  const topRing = ringPts[ringPts.length - 1];
  const center = { x: 0.04, y: 0.54, z: -0.02, u: 0.5, v: 0.5 };
  for (let i = 0; i < segs; i++) {
    const next = (i + 1) % segs;
    pushTri(topRing[i], center, topRing[next]);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds a half-buried fractured angular meteoric basalt monolith (replaces raw IcosahedronGeometry).
 */
function createFracturedMeteorGeometry(seed: number): THREE.BufferGeometry {
  const rng = createSeededRng(seed);
  const segs = 9;
  const radii: number[] = [];
  for (let i = 0; i < segs; i++) {
    const a = (i / segs) * Math.PI * 2;
    radii.push((0.88 + Math.sin(a * 2 - 0.3) * 0.18 + Math.cos(a * 3 + 0.7) * 0.14) * (0.86 + rng() * 0.26));
  }

  const tiers = [
    { y: -0.15, r: 1.28, sx: 0.0, sz: 0.0 },
    { y: 0.45, r: 1.08, sx: 0.08, sz: -0.04 },
    { y: 1.12, r: 0.84, sx: 0.22, sz: -0.08 },
    { y: 1.62, r: 0.48, sx: 0.34, sz: -0.12 },
  ];

  const ringPts = tiers.map((tier, t) =>
    radii.map((rad, i) => {
      const a = (i / segs) * Math.PI * 2;
      const r = rad * tier.r;
      return {
        x: Math.cos(a) * r * 1.14 + tier.sx,
        y: tier.y + (t > 0 ? Math.cos(a * 2 + t * 1.1) * 0.14 : 0),
        z: Math.sin(a) * r * 0.94 + tier.sz,
        u: (i / segs) * 2.0,
        v: tier.y * 0.6,
      };
    })
  );

  const positions: number[] = [];
  const uvs: number[] = [];
  const pushTri = (
    a: { x: number; y: number; z: number; u: number; v: number },
    b: { x: number; y: number; z: number; u: number; v: number },
    c: { x: number; y: number; z: number; u: number; v: number }
  ) => {
    positions.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z);
    uvs.push(a.u, a.v, b.u, b.v, c.u, c.v);
  };

  for (let t = 0; t < ringPts.length - 1; t++) {
    for (let i = 0; i < segs; i++) {
      const next = (i + 1) % segs;
      pushTri(ringPts[t][i], ringPts[t + 1][i], ringPts[t][next]);
      pushTri(ringPts[t][next], ringPts[t + 1][i], ringPts[t + 1][next]);
    }
  }
  const topRing = ringPts[ringPts.length - 1];
  const crown = { x: 0.42, y: 1.92, z: -0.15, u: 0.5, v: 1.0 };
  for (let i = 0; i < segs; i++) {
    const next = (i + 1) % segs;
    pushTri(topRing[i], crown, topRing[next]);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds a flat-bottomed angular broken shale/basalt scree shard (replaces platonic DodecahedronGeometry stones).
 */
function createScreeShardGeometry(seed: number, withVertexColors: boolean): THREE.BufferGeometry {
  const rng = createSeededRng(seed);
  const segs = 7;
  const radii: number[] = [];
  for (let i = 0; i < segs; i++) {
    const a = (i / segs) * Math.PI * 2;
    radii.push(0.24 + Math.sin(a * 2 + 0.5) * 0.06 + rng() * 0.08);
  }

  const positions: number[] = [];
  const uvs: number[] = [];
  const colors: number[] = [];
  const pushTri = (
    ax: number, ay: number, az: number, au: number, av: number, acr: number, acg: number, acb: number,
    bx: number, by: number, bz: number, bu: number, bv: number, bcr: number, bcg: number, bcb: number,
    cx: number, cy: number, cz: number, cu: number, cv: number, ccr: number, ccg: number, ccb: number
  ) => {
    positions.push(ax, ay, az, bx, by, bz, cx, cy, cz);
    uvs.push(au, av, bu, bv, cu, cv);
    if (withVertexColors) {
      colors.push(acr, acg, acb, bcr, bcg, bcb, ccr, ccg, ccb);
    }
  };

  const apexX = 0.04;
  const apexY = 0.24;
  const apexZ = -0.02;

  for (let i = 0; i < segs; i++) {
    const next = (i + 1) % segs;
    const a0 = (i / segs) * Math.PI * 2;
    const a1 = (next / segs) * Math.PI * 2;
    const r0 = radii[i];
    const r1 = radii[next];
    const bx0 = Math.cos(a0) * r0 * 1.22;
    const bz0 = Math.sin(a0) * r0 * 0.92;
    const bx1 = Math.cos(a1) * r1 * 1.22;
    const bz1 = Math.sin(a1) * r1 * 0.92;

    const tx0 = Math.cos(a0) * r0 * 0.68 + 0.02;
    const tz0 = Math.sin(a0) * r0 * 0.54;
    const tx1 = Math.cos(a1) * r1 * 0.68 + 0.02;
    const tz1 = Math.sin(a1) * r1 * 0.54;
    const ty0 = 0.14 + Math.cos(a0) * 0.03;
    const ty1 = 0.14 + Math.cos(a1) * 0.03;

    pushTri(
      bx0, -0.04, bz0, bx0, bz0, 0.56, 0.52, 0.54,
      tx0, ty0, tz0, tx0, tz0, 0.95, 0.86, 0.78,
      bx1, -0.04, bz1, bx1, bz1, 0.56, 0.52, 0.54
    );
    pushTri(
      bx1, -0.04, bz1, bx1, bz1, 0.56, 0.52, 0.54,
      tx0, ty0, tz0, tx0, tz0, 0.95, 0.86, 0.78,
      tx1, ty1, tz1, tx1, tz1, 0.95, 0.86, 0.78
    );
    pushTri(
      tx0, ty0, tz0, tx0, tz0, 1.08, 0.95, 0.85,
      apexX, apexY, apexZ, 0.5, 0.5, 1.15, 1.0, 0.9,
      tx1, ty1, tz1, tx1, tz1, 1.08, 0.95, 0.85
    );
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  if (withVertexColors) {
    geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  }
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds an irregular, fractured earthen blast crater rim (replaces low-poly Torus donut rings).
 * Features jagged broken-earth crest heights, sloped inner blast pit wall, and tapered outer scree skirt.
 */
function createJaggedCraterRimGeometry(): THREE.BufferGeometry {
  const segs = 18;
  const rng = createSeededRng(314159);
  const innerR: number[] = [];
  const crestR: number[] = [];
  const outerR: number[] = [];
  const crestH: number[] = [];

  for (let i = 0; i < segs; i++) {
    const a = (i / segs) * Math.PI * 2;
    // Organic broken-ring asymmetry (some sections lower/breached like real blast craters)
    const breach = 0.55 + 0.45 * Math.sin(a * 2.0 + 0.7) * Math.cos(a * 3.0 - 0.5);
    const jitter = 0.86 + rng() * 0.28;
    innerR.push(0.42 * jitter);
    crestR.push(0.56 * jitter);
    outerR.push(0.84 * (0.9 + rng() * 0.24));
    crestH.push(Math.max(0.03, (0.09 + rng() * 0.1) * breach));
  }

  const positions: number[] = [];
  const uvs: number[] = [];
  const pushTri = (
    ax: number, ay: number, az: number, au: number, av: number,
    bx: number, by: number, bz: number, bu: number, bv: number,
    cx: number, cy: number, cz: number, cu: number, cv: number
  ) => {
    positions.push(ax, ay, az, bx, by, bz, cx, cy, cz);
    uvs.push(au, av, bu, bv, cu, cv);
  };

  for (let i = 0; i < segs; i++) {
    const next = (i + 1) % segs;
    const a0 = (i / segs) * Math.PI * 2;
    const a1 = (next / segs) * Math.PI * 2;
    const c0 = Math.cos(a0);
    const s0 = Math.sin(a0);
    const c1 = Math.cos(a1);
    const s1 = Math.sin(a1);

    const ix0 = c0 * innerR[i], iz0 = s0 * innerR[i];
    const ix1 = c1 * innerR[next], iz1 = s1 * innerR[next];
    const cx0 = c0 * crestR[i], cz0 = s0 * crestR[i], cy0 = crestH[i];
    const cx1 = c1 * crestR[next], cz1 = s1 * crestR[next], cy1 = crestH[next];
    const ox0 = c0 * outerR[i], oz0 = s0 * outerR[i];
    const ox1 = c1 * outerR[next], oz1 = s1 * outerR[next];

    // Inner steep blast pit slope (sinking flush into ground)
    pushTri(ix0, -0.02, iz0, ix0, iz0, ix1, -0.02, iz1, ix1, iz1, cx0, cy0, cz0, cx0, cz0);
    pushTri(ix1, -0.02, iz1, ix1, iz1, cx1, cy1, cz1, cx1, cz1, cx0, cy0, cz0, cx0, cz0);

    // Outer tapered rubble scree apron
    pushTri(cx0, cy0, cz0, cx0, cz0, cx1, cy1, cz1, cx1, cz1, ox0, -0.02, oz0, ox0, oz0);
    pushTri(cx1, cy1, cz1, cx1, cz1, ox1, -0.02, oz1, ox1, oz1, ox0, -0.02, oz0, ox0, oz0);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.computeVertexNormals();
  return geo;
}

/** Register all 3 textures of a PBRTextureSet into the preserved cache set */
function trackPBR(set: PBRTextureSet, cacheSet: Set<THREE.Texture>): PBRTextureSet {
  cacheSet.add(set.map);
  cacheSet.add(set.bumpMap);
  cacheSet.add(set.roughnessMap);
  return set;
}

// ============================================================================
// Cached Outpost Military Deck PBR (No Harsh Stripes) & Grounded AO Decal Tex
// ============================================================================

let cachedOutpostDeckPBR: PBRTextureSet | null = null;
let cachedGroundAOTexture: THREE.CanvasTexture | null = null;

/**
 * Generates a realistic weathered military titanium-concrete aerospace deck PBR set
 * with chamfered dark-gunmetal panel seams, subtle grime/dust pooling, micro-scratches,
 * and understated stenciled tactical alignment ticks (zero harsh cartoon stripes).
 */
function getOutpostMilitaryDeckPBR(): PBRTextureSet {
  if (cachedOutpostDeckPBR) return cachedOutpostDeckPBR;

  const size = 256;
  const makeCanvas = () => {
    const c = document.createElement('canvas');
    c.width = size;
    c.height = size;
    return [c, c.getContext('2d')!] as const;
  };

  const [mapC, mapCtx] = makeCanvas();
  const [bumpC, bumpCtx] = makeCanvas();
  const [roughC, roughCtx] = makeCanvas();
  const rng = createSeededRng(90417);

  // Base dark weathered military titanium-slate deck
  mapCtx.fillStyle = '#3d4550';
  mapCtx.fillRect(0, 0, size, size);
  bumpCtx.fillStyle = '#848484';
  bumpCtx.fillRect(0, 0, size, size);
  roughCtx.fillStyle = '#b4b4b4';
  roughCtx.fillRect(0, 0, size, size);

  // Brushed metallic horizontal micro-grain & subtle tonal variation
  for (let i = 0; i < 190; i++) {
    const x = rng() * size;
    const y = rng() * size;
    const len = 18 + rng() * 72;
    const bright = rng() > 0.5;
    mapCtx.strokeStyle = bright ? 'rgba(220, 232, 245, 0.045)' : 'rgba(12, 16, 22, 0.065)';
    mapCtx.lineWidth = 0.8 + rng() * 1.1;
    mapCtx.beginPath();
    mapCtx.moveTo(x, y);
    mapCtx.lineTo(x + len, y);
    mapCtx.stroke();

    roughCtx.strokeStyle = bright ? 'rgba(130, 130, 130, 0.22)' : 'rgba(200, 200, 200, 0.20)';
    roughCtx.lineWidth = 1.2;
    roughCtx.beginPath();
    roughCtx.moveTo(x, y);
    roughCtx.lineTo(x + len, y);
    roughCtx.stroke();
  }

  // 2x2 interlocking heavy aerospace deck plates with beveled expansion seams
  const plates: Array<[number, number, number, number]> = [
    [6, 6, 118, 118],
    [132, 6, 118, 118],
    [6, 132, 118, 118],
    [132, 132, 118, 118],
  ];

  for (let pIdx = 0; pIdx < plates.length; pIdx++) {
    const [px, py, pw, ph] = plates[pIdx];
    const shade = pIdx % 2 === 0 ? 'rgba(255, 255, 255, 0.025)' : 'rgba(0, 0, 0, 0.035)';

    // Dark recessed expansion seam groove
    mapCtx.strokeStyle = 'rgba(12, 16, 22, 0.72)';
    mapCtx.lineWidth = 3;
    mapCtx.strokeRect(px - 2, py - 2, pw + 4, ph + 4);
    bumpCtx.strokeStyle = '#202020';
    bumpCtx.lineWidth = 4;
    bumpCtx.strokeRect(px - 2, py - 2, pw + 4, ph + 4);
    roughCtx.strokeStyle = '#e6e6e6';
    roughCtx.lineWidth = 4;
    roughCtx.strokeRect(px - 2, py - 2, pw + 4, ph + 4);

    // Subtle plate tonal offset
    mapCtx.fillStyle = shade;
    mapCtx.fillRect(px, py, pw, ph);
    bumpCtx.fillStyle = '#9c9c9c';
    bumpCtx.fillRect(px + 2, py + 2, pw - 4, ph - 4);

    // Subtle worn chamfer highlight along top/left bevel edge
    mapCtx.strokeStyle = 'rgba(176, 192, 208, 0.16)';
    mapCtx.lineWidth = 1.2;
    mapCtx.strokeRect(px + 1, py + 1, pw - 2, ph - 2);
    roughCtx.strokeStyle = '#767676';
    roughCtx.lineWidth = 2;
    roughCtx.strokeRect(px + 1, py + 1, pw - 2, ph - 2);

    // 4 recessed tie-down anchor bolts per deck plate
    for (const bx of [px + 10, px + pw - 10]) {
      for (const by of [py + 10, py + ph - 10]) {
        mapCtx.fillStyle = 'rgba(14, 18, 24, 0.65)';
        mapCtx.beginPath();
        mapCtx.arc(bx, by, 3.0, 0, Math.PI * 2);
        mapCtx.fill();
        mapCtx.fillStyle = 'rgba(148, 162, 178, 0.45)';
        mapCtx.beginPath();
        mapCtx.arc(bx, by, 1.5, 0, Math.PI * 2);
        mapCtx.fill();

        bumpCtx.fillStyle = '#303030';
        bumpCtx.beginPath();
        bumpCtx.arc(bx, by, 3.0, 0, Math.PI * 2);
        bumpCtx.fill();
      }
    }
  }

  // Subtle low-contrast stenciled tactical crosshairs & drainage louver slots
  mapCtx.strokeStyle = 'rgba(162, 180, 196, 0.22)';
  mapCtx.lineWidth = 1.4;
  mapCtx.beginPath();
  mapCtx.moveTo(120, 128);
  mapCtx.lineTo(136, 128);
  mapCtx.moveTo(128, 120);
  mapCtx.lineTo(128, 136);
  mapCtx.stroke();

  // Subtle stenciled deck bay corner bracket ticks (weathered warm-grey, zero loud neon)
  mapCtx.strokeStyle = 'rgba(186, 174, 152, 0.2)';
  mapCtx.lineWidth = 1.6;
  mapCtx.strokeRect(22, 22, 14, 4);
  mapCtx.strokeRect(220, 230, 14, 4);

  // Wind-blown wasteland ochre dust & subtle oil grime pooling near panel seams
  for (let i = 0; i < 36; i++) {
    const gx = rng() * size;
    const gy = rng() * size;
    const gr = 10 + rng() * 28;
    const isDust = rng() > 0.42;
    const grad = mapCtx.createRadialGradient(gx, gy, 1, gx, gy, gr);
    grad.addColorStop(0, isDust ? 'rgba(138, 106, 80, 0.14)' : 'rgba(16, 18, 22, 0.16)');
    grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
    mapCtx.fillStyle = grad;
    mapCtx.beginPath();
    mapCtx.arc(gx, gy, gr, 0, Math.PI * 2);
    mapCtx.fill();

    const rGrad = roughCtx.createRadialGradient(gx, gy, 1, gx, gy, gr);
    rGrad.addColorStop(0, 'rgba(232, 232, 232, 0.24)');
    rGrad.addColorStop(1, 'rgba(232, 232, 232, 0)');
    roughCtx.fillStyle = rGrad;
    roughCtx.beginPath();
    roughCtx.arc(gx, gy, gr, 0, Math.PI * 2);
    roughCtx.fill();
  }

  const setup = (canvas: HTMLCanvasElement, srgb: boolean) => {
    const t = new THREE.CanvasTexture(canvas);
    t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    t.wrapS = THREE.RepeatWrapping;
    t.wrapT = THREE.RepeatWrapping;
    t.anisotropy = 8;
    t.needsUpdate = true;
    return t;
  };

  cachedOutpostDeckPBR = {
    map: setup(mapC, true),
    bumpMap: setup(bumpC, false),
    roughnessMap: setup(roughC, false),
  };
  return cachedOutpostDeckPBR;
}

/** Cached soft dark radial contact AO decal texture for grounding wasteland rocks, ruins & props */
function getGroundAODecalTexture(): THREE.CanvasTexture {
  if (cachedGroundAOTexture) return cachedGroundAOTexture;
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  const cx = size * 0.5;
  const grad = ctx.createRadialGradient(cx, cx, 4, cx, cx, cx);
  grad.addColorStop(0.0, 'rgba(12, 8, 6, 0.82)');
  grad.addColorStop(0.42, 'rgba(14, 10, 8, 0.54)');
  grad.addColorStop(0.74, 'rgba(18, 12, 9, 0.20)');
  grad.addColorStop(1.0, 'rgba(18, 12, 9, 0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.needsUpdate = true;
  cachedGroundAOTexture = tex;
  return tex;
}

// ============================================================================
// Main Wasteland Environment Builder
// ============================================================================

export function createWastelandEnvironment(): WastelandEnvironment {
  const group = new THREE.Group();
  group.name = 'WastelandEnvironment';

  const obstacles: EnvironmentObstacle[] = [];
  const pulsingMaterials: PulsingMaterialEntry[] = [];
  const pulsingSprites: PulsingSpriteEntry[] = [];
  const animatedBeams: AnimatedBeamEntry[] = [];
  const animatedFissures: AnimatedFissureEntry[] = [];
  const rotatingDishes: RotatingDishEntry[] = [];
  const cachedTextures = new Set<THREE.Texture>();

  // Acquire & register all shared procedural PBR texture sets
  const wastelandPBR = trackPBR(getWastelandPBR(), cachedTextures);
  const concretePBR = trackPBR(getConcreteDeckPBR(), cachedTextures);
  const outpostDeckPBR = trackPBR(getOutpostMilitaryDeckPBR(), cachedTextures);
  const bastionArmorPBR = trackPBR(getSciFiArmorPBR('#323c47', '#4a5766', true), cachedTextures);
  const cargoRustPBR = trackPBR(getSciFiArmorPBR('#6b3a24', '#8f623a', true), cachedTextures);
  const cargoSlatePBR = trackPBR(getSciFiArmorPBR('#3d5669', '#5a7487', true), cachedTextures);
  const relaySteelPBR = trackPBR(getSciFiArmorPBR('#556577', '#6c8094', true), cachedTextures);
  const bunkerDoorPBR = trackPBR(getSciFiArmorPBR('#43505e', '#756854', true), cachedTextures);

  const glowTex = getGlowSpriteTexture();
  const smokeTex = getSoftSmokeTexture();
  const craterTex = getCraterDecalTexture();
  const groundAOTex = getGroundAODecalTexture();
  cachedTextures.add(glowTex);
  cachedTextures.add(smokeTex);
  cachedTextures.add(craterTex);
  cachedTextures.add(groundAOTex);

  // Grounded dark radial AO skirt decals collected across rock outcrops, ruins & landmarks (+1 Draw Call)
  const groundAODecals: Array<{ x: number; z: number; sx: number; sz: number; rotY: number }> = [];
  const addGroundAO = (x: number, z: number, sx: number, sz = sx, rotY = 0): void => {
    groundAODecals.push({ x, z, sx, sz, rotY });
  };

  const halfArena = GAME_CONSTANTS.arenaHalfSize; // 90
  const plateauRadius = GAME_CONSTANTS.beaconPlateauRadius; // 22
  const buildBounds = GAME_CONSTANTS.buildGridBounds; // 28

  /**
   * Strict clearance guard:
   * - Central build/citadel ring r < 32m completely unobstructed
   * - 4 cardinal approach road lanes |x| < 6 || |z| < 6 completely unobstructed
   * - All 8 FIELD_LOGS coordinates keep >= 5.5m open clearance
   * - No overlapping obstacle footprints
   */
  const isSafeLandmarkSpot = (x: number, z: number, radius: number): boolean => {
    const distFromCenter = Math.hypot(x, z);
    if (distFromCenter - radius < 32.0) return false;
    if (Math.abs(x) + radius > halfArena - 4.0) return false;
    if (Math.abs(z) + radius > halfArena - 4.0) return false;
    if (Math.abs(x) - radius < 6.0 || Math.abs(z) - radius < 6.0) return false;

    for (const log of FIELD_LOGS) {
      const [lx, lz] = log.worldPos;
      if (Math.hypot(x - lx, z - lz) - radius < 5.5) return false;
    }

    for (const obs of obstacles) {
      if (Math.hypot(x - obs.x, z - obs.z) < radius + obs.radius + 1.2) return false;
    }
    return true;
  };

  const registerObstacle = (x: number, z: number, radius: number): void => {
    obstacles.push({ x, z, radius });
  };

  // ==========================================================================
  // 1. RICHLY DETAILED 4-BIOME WASTELAND TERRAIN + TERRACED CANYON RIDGES
  // ==========================================================================
  const totalTerrainSize = 264; // Extends 42m beyond playable ±90m into stratified canyon walls
  const terrainGeo = new THREE.PlaneGeometry(totalTerrainSize, totalTerrainSize, 148, 148);
  terrainGeo.rotateX(-Math.PI / 2);

  const posAttr = terrainGeo.attributes.position as THREE.BufferAttribute;
  const colorArray = new Float32Array(posAttr.count * 3);

  const colAshen = buildStylizedBiomeColor(BIOMES.ashen_flats.groundColor, '#cc8450', 0.52);
  const colCrystal = buildStylizedBiomeColor(BIOMES.crystal_crater.groundColor, '#4e8ea3', 0.40);
  const colRelay = buildStylizedBiomeColor(BIOMES.sunken_relay.groundColor, '#a48b70', 0.44);
  const colObsidian = buildStylizedBiomeColor(BIOMES.obsidian_rift.groundColor, '#6e3a5c', 0.36);
  const colPlateauSand = new THREE.Color('#c29c7c');
  const colCanyonBase = new THREE.Color('#4d3531');
  const colCanyonCap = new THREE.Color('#c47c50');
  const colCanyonCrevice = new THREE.Color('#281c1d');
  const tempColor = new THREE.Color();

  for (let i = 0; i < posAttr.count; i++) {
    const x = posAttr.getX(i);
    const z = posAttr.getZ(i);
    const r = Math.hypot(x, z);
    const maxCoord = Math.max(Math.abs(x), Math.abs(z));

    // Strictly flat y = 0 inside playable 180m × 180m bounds (<= 88.5m),
    // rising into sculpted terraced canyon cliffs outside ±88.5m
    let y = 0;
    let terraceStep = 0;
    if (maxCoord > halfArena - 1.5) {
      const edgeDist = maxCoord - (halfArena - 1.5);
      const edgeT = Math.min(1, edgeDist / 28);
      const ridgeNoise = fbmNoise(x * 0.055, z * 0.055);
      const cragNoise = smoothNoise(x * 0.16 + 19.3, z * 0.16 - 7.1);
      const rawHeight = edgeT * edgeT * 15.5 + edgeT * 5.2 * ridgeNoise;
      // Sculpt crisp geological mesa strata terraces
      const stepSize = 3.2;
      const stepIdx = Math.floor(rawHeight / stepSize);
      const frac = (rawHeight % stepSize) / stepSize;
      const smoothShelf = frac * frac * (3 - 2 * frac);
      terraceStep = stepIdx + Math.pow(smoothShelf, 2.4);
      y = terraceStep * stepSize * (0.72 + 0.36 * ridgeNoise + 0.18 * cragNoise);
    }
    posAttr.setY(i, y);

    // Smooth quadrant biome blending across all 4 BIOMES
    const wx = 1 / (1 + Math.exp(-x * 0.075)); // 0 West -> 1 East
    const wz = 1 / (1 + Math.exp(-z * 0.075)); // 0 North -> 1 South

    const nwW = (1 - wx) * (1 - wz);
    const neW = wx * (1 - wz);
    const swW = (1 - wx) * wz;
    const seW = wx * wz;

    tempColor.setRGB(
      colAshen.r * nwW + colCrystal.r * neW + colRelay.r * swW + colObsidian.r * seW,
      colAshen.g * nwW + colCrystal.g * neW + colRelay.g * swW + colObsidian.g * seW,
      colAshen.b * nwW + colCrystal.b * neW + colRelay.b * swW + colObsidian.b * seW
    );

    // Macro desert strata & wind-blown dust mottling
    const macroDust = fbmNoise(x * 0.038 + 4.1, z * 0.038 - 6.3);
    const fineMottle = smoothNoise(x * 0.11 - 2.7, z * 0.11 + 8.4);
    tempColor.multiplyScalar(0.84 + macroDust * 0.24 + fineMottle * 0.10);

    // Subtle sunlit dusty trail along the 4 cardinal approach lanes
    const laneDist = Math.min(Math.abs(x), Math.abs(z));
    if (laneDist < 7.5 && r > 26 && maxCoord < halfArena) {
      const laneT = (1 - laneDist / 7.5) * 0.28;
      tempColor.lerp(colPlateauSand, laneT);
    }

    // Warm sun-baked terracotta halo surrounding Outpost Dawn Citadel
    if (r < 36) {
      const centerT = 1 - Math.min(1, Math.max(0, (r - 18) / 18));
      tempColor.lerp(colPlateauSand, centerT * 0.62);
    }

    // Stratified cliff coloring on canyon perimeter walls (deep basalt base -> warm sunlit terracotta cap)
    if (maxCoord > halfArena - 2) {
      const cliffT = Math.min(1, (maxCoord - (halfArena - 2)) / 18);
      const strataBand = Math.sin(y * 1.55) * 0.5 + 0.5;
      tempColor.lerp(colCanyonBase, cliffT * 0.62);
      if (y > 4.2) {
        tempColor.lerp(colCanyonCap, Math.min(1, (y - 4.2) / 9.5) * 0.58);
      }
      if (strataBand < 0.24 && y > 1.0) {
        tempColor.lerp(colCanyonCrevice, 0.42);
      }
    }

    colorArray[i * 3] = tempColor.r;
    colorArray[i * 3 + 1] = tempColor.g;
    colorArray[i * 3 + 2] = tempColor.b;
  }

  terrainGeo.setAttribute('color', new THREE.BufferAttribute(colorArray, 3));
  terrainGeo.computeVertexNormals();

  const terrainMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    map: wastelandPBR.map,
    bumpMap: wastelandPBR.bumpMap,
    bumpScale: 0.42,
    roughnessMap: wastelandPBR.roughnessMap,
    roughness: 1.0,
    metalness: 0.05,
  });

  // World-space multi-scale anti-tiling & biome storytelling terrain detail injection
  terrainMat.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        varying vec3 vTerrainWorldPos;`
      )
      .replace(
        '#include <worldpos_vertex>',
        `#include <worldpos_vertex>
        vTerrainWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;`
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        varying vec3 vTerrainWorldPos;
        float terrHash(vec2 p) {
          return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
        }
        float terrNoise(vec2 p) {
          vec2 i = floor(p);
          vec2 f = fract(p);
          vec2 u = f * f * (3.0 - 2.0 * f);
          return mix(
            mix(terrHash(i), terrHash(i + vec2(1.0, 0.0)), u.x),
            mix(terrHash(i + vec2(0.0, 1.0)), terrHash(i + vec2(1.0, 1.0)), u.x),
            u.y
          );
        }`
      )
      .replace(
        '#include <map_fragment>',
        `#include <map_fragment>
        {
          vec2 wPos = vTerrainWorldPos.xz;
          float nMacro = terrNoise(wPos * 0.045 + vec2(3.1, -5.7));
          float nMid = terrNoise(wPos * 0.16 - vec2(7.4, 2.3));
          float nFine = terrNoise(wPos * 0.58 + vec2(1.7, 9.2));

          // Wind-swept desert sand ripples & macro dune tonal modulation (breaks texture tiling)
          float dune = sin(wPos.x * 0.22 + wPos.y * 0.14 + nMacro * 4.5) * 0.5 + 0.5;
          float detailMod = 0.88 + nMacro * 0.18 + (nMid - 0.5) * 0.12 + (nFine - 0.5) * 0.08 + (dune - 0.5) * 0.07;
          diffuseColor.rgb *= detailMod;

          // Subtle worn convoy wheel tracks along the 4 cardinal wasteland approach trails
          float rCenter = length(wPos);
          if (rCenter > 30.0 && rCenter < 88.0) {
            float absX = abs(wPos.x);
            float absZ = abs(wPos.y);
            float laneCoord = min(absX, absZ);
            float trackA = exp(-pow((laneCoord - 1.45) / 0.42, 2.0));
            float trackB = exp(-pow((laneCoord - 2.55) / 0.36, 2.0));
            float fadeEnds = smoothstep(30.0, 36.0, rCenter) * (1.0 - smoothstep(78.0, 88.0, rCenter));
            float wear = (trackA + trackB * 0.65) * fadeEnds * (0.65 + 0.35 * nMid);
            diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.76, 0.72, 0.68), wear * 0.48);
          }

          // Biome-specific fine mineral accents
          float neMask = smoothstep(8.0, 28.0, wPos.x) * smoothstep(8.0, 28.0, -wPos.y);
          float frostVein = smoothstep(0.64, 0.86, nMid * 0.65 + nFine * 0.35) * neMask;
          diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb + vec3(0.08, 0.17, 0.22), frostVein * 0.42);

          float seMask = smoothstep(8.0, 28.0, wPos.x) * smoothstep(8.0, 28.0, wPos.y);
          float basaltGloss = smoothstep(0.58, 0.84, nMacro * 0.5 + nFine * 0.5) * seMask;
          diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.72, 0.64, 0.78), basaltGloss * 0.35);
        }`
      );
  };
  terrainMat.customProgramCacheKey = () => 'wasteland_terrain_v88';

  const terrainMesh = new THREE.Mesh(terrainGeo, terrainMat);
  terrainMesh.receiveShadow = true;
  terrainMesh.name = 'WastelandTerrain';
  group.add(terrainMesh);

  // --------------------------------------------------------------------------
  // 1B. Ground Detail Layer: Weathered Blast Craters, Scorch Decals & Flat Slabs
  // --------------------------------------------------------------------------
  const groundDetailsGroup = new THREE.Group();
  groundDetailsGroup.name = 'WastelandGroundDetails';
  group.add(groundDetailsGroup);

  const rngGround = createSeededRng(73109);

  // Weathered blast craters & realistic scorched ejecta decals (replaces low-poly donut rings)
  const scorchDecalMat = new THREE.MeshBasicMaterial({
    map: smokeTex,
    color: '#1b1412',
    transparent: true,
    opacity: 0.46,
    depthWrite: false,
  });
  const craterDecalMat = new THREE.MeshBasicMaterial({
    map: craterTex,
    color: '#ffffff',
    transparent: true,
    opacity: 0.78,
    depthWrite: false,
  });
  const makeCraterRimMat = (colorHex: string) =>
    new THREE.MeshStandardMaterial({
      color: colorHex,
      map: wastelandPBR.map,
      bumpMap: wastelandPBR.bumpMap,
      bumpScale: 0.42,
      roughnessMap: wastelandPBR.roughnessMap,
      roughness: 0.96,
      metalness: 0.05,
      flatShading: true,
    });
  const craterRimAshenMat = makeCraterRimMat('#8c5f47');
  const craterRimCrystalMat = makeCraterRimMat('#4c6b7a');
  const craterRimRelayMat = makeCraterRimMat('#786a58');
  const craterRimObsidianMat = makeCraterRimMat('#3e2d44');
  const pickBiomeCraterRimMat = (x: number, z: number) => {
    if (x < 0 && z < 0) return craterRimAshenMat;
    if (x >= 0 && z < 0) return craterRimCrystalMat;
    if (x < 0 && z >= 0) return craterRimRelayMat;
    return craterRimObsidianMat;
  };

  const blastDecalGeo = new THREE.PlaneGeometry(1, 1);
  blastDecalGeo.rotateX(-Math.PI / 2);
  const blastRimGeo = createJaggedCraterRimGeometry();
  const ejectaRockGeo = createScreeShardGeometry(64219, false);

  for (let i = 0; i < 24; i++) {
    const angle = rngGround() * Math.PI * 2;
    const dist = 30 + rngGround() * 54;
    const bx = Math.cos(angle) * dist;
    const bz = Math.sin(angle) * dist;
    if (Math.abs(bx) > halfArena - 7 || Math.abs(bz) > halfArena - 7) continue;

    const craterRadius = 2.2 + rngGround() * 3.4;
    const decal = new THREE.Mesh(blastDecalGeo, craterDecalMat);
    decal.position.set(bx, 0.015, bz);
    decal.scale.set(craterRadius * 2.35, 1, craterRadius * 2.25);
    decal.rotation.y = rngGround() * Math.PI * 2;
    groundDetailsGroup.add(decal);

    // Sculpted jagged fractured-earth rim + scattered ejecta stones (biome-matched!)
    if (i % 2 === 0 && Math.abs(bx) > 6.5 && Math.abs(bz) > 6.5) {
      const biomeRimMat = pickBiomeCraterRimMat(bx, bz);
      const lip = new THREE.Mesh(blastRimGeo, biomeRimMat);
      lip.position.set(bx, 0.0, bz);
      lip.scale.set(craterRadius * 1.02, 0.62 + rngGround() * 0.42, craterRadius * 0.96);
      lip.rotation.y = rngGround() * Math.PI * 2;
      lip.receiveShadow = true;
      groundDetailsGroup.add(lip);

      for (let e = 0; e < 3; e++) {
        const ea = rngGround() * Math.PI * 2;
        const ed = craterRadius * (0.58 + rngGround() * 0.42);
        const stone = new THREE.Mesh(ejectaRockGeo, biomeRimMat);
        stone.position.set(bx + Math.cos(ea) * ed, 0.06, bz + Math.sin(ea) * ed);
        stone.rotation.set(rngGround() * 2, rngGround() * 6, rngGround() * 2);
        stone.scale.set(0.8 + rngGround() * 1.1, 0.42 + rngGround() * 0.4, 0.7 + rngGround() * 0.9);
        stone.receiveShadow = true;
        groundDetailsGroup.add(stone);
      }
    }
  }

  // Instanced sculpted layered rock outcrops (replaces flat 7-sided cardboard pancakes!)
  const slabCount = 92;
  const slabGeo = createSculptedRockOutcropGeometry();
  const slabMat = new THREE.MeshStandardMaterial({
    color: '#ffffff',
    vertexColors: true,
    map: wastelandPBR.map,
    bumpMap: wastelandPBR.bumpMap,
    bumpScale: 0.44,
    roughnessMap: wastelandPBR.roughnessMap,
    roughness: 0.95,
    metalness: 0.06,
    flatShading: true,
  });
  const slabInstanced = new THREE.InstancedMesh(slabGeo, slabMat, slabCount);
  slabInstanced.receiveShadow = true;
  slabInstanced.name = 'DesertRockSlabs';

  const dummy = new THREE.Object3D();
  const slabColor = new THREE.Color();
  let placedSlabs = 0;
  let slabAttempts = 0;

  while (placedSlabs < slabCount && slabAttempts < 420) {
    slabAttempts++;
    const sx = (rngGround() * 2 - 1) * (halfArena - 6);
    const sz = (rngGround() * 2 - 1) * (halfArena - 6);
    const sr = Math.hypot(sx, sz);
    if (sr < 27) continue;
    if (Math.abs(sx) < 5.5 || Math.abs(sz) < 5.5) continue;

    const scaleX = 1.0 + rngGround() * 2.1;
    const scaleZ = 0.85 + rngGround() * 1.85;
    const scaleY = 0.55 + rngGround() * 0.95;
    dummy.position.set(sx, 0.0, sz);
    dummy.rotation.set(
      (rngGround() - 0.5) * 0.08,
      rngGround() * Math.PI * 2,
      (rngGround() - 0.5) * 0.08
    );
    dummy.scale.set(scaleX, scaleY, scaleZ);
    dummy.updateMatrix();
    slabInstanced.setMatrixAt(placedSlabs, dummy.matrix);

    // Rich biome-matched sedimentary rock hues
    if (sx < 0 && sz < 0) slabColor.set('#9e6847'); // Ashen ironstone
    else if (sx >= 0 && sz < 0) slabColor.set('#55788a'); // Crystal slate
    else if (sx < 0 && sz >= 0) slabColor.set('#806f5d'); // Relay limestone
    else slabColor.set('#3e2d40'); // Obsidian basalt
    slabColor.multiplyScalar(0.84 + rngGround() * 0.3);
    slabInstanced.setColorAt(placedSlabs, slabColor);
    addGroundAO(sx, sz, scaleX * 2.55, scaleZ * 2.55, dummy.rotation.y);
    placedSlabs++;
  }
  slabInstanced.count = placedSlabs;
  slabInstanced.instanceMatrix.needsUpdate = true;
  if (slabInstanced.instanceColor) slabInstanced.instanceColor.needsUpdate = true;
  groundDetailsGroup.add(slabInstanced);

  // Micro-detail Layer 1: 210 Instanced angular desert scree rocks & roadside stones (+1 Draw Call)
  const screeCount = 210;
  const screeGeo = createScreeShardGeometry(77123, true);
  const screeInstanced = new THREE.InstancedMesh(screeGeo, slabMat, screeCount);
  screeInstanced.receiveShadow = true;
  screeInstanced.name = 'WastelandScreeStones';
  let placedScree = 0;
  for (let i = 0; i < screeCount * 2 && placedScree < screeCount; i++) {
    const sx = (rngGround() * 2 - 1) * (halfArena - 5);
    const sz = (rngGround() * 2 - 1) * (halfArena - 5);
    if (Math.hypot(sx, sz) < 25) continue;
    if (Math.abs(sx) < 4.2 || Math.abs(sz) < 4.2) continue;
    const sc = 0.45 + rngGround() * 1.15;
    dummy.position.set(sx, 0.04 * sc, sz);
    dummy.rotation.set(rngGround() * 3, rngGround() * 6, rngGround() * 3);
    dummy.scale.set(sc * (0.85 + rngGround() * 0.55), sc * (0.35 + rngGround() * 0.35), sc * (0.8 + rngGround() * 0.5));
    dummy.updateMatrix();
    screeInstanced.setMatrixAt(placedScree, dummy.matrix);
    if (sx < 0 && sz < 0) slabColor.set('#8a583d');
    else if (sx >= 0 && sz < 0) slabColor.set('#4c6e80');
    else if (sx < 0 && sz >= 0) slabColor.set('#756657');
    else slabColor.set('#35263a');
    slabColor.multiplyScalar(0.76 + rngGround() * 0.38);
    screeInstanced.setColorAt(placedScree, slabColor);
    placedScree++;
  }
  screeInstanced.count = placedScree;
  screeInstanced.instanceMatrix.needsUpdate = true;
  if (screeInstanced.instanceColor) screeInstanced.instanceColor.needsUpdate = true;
  groundDetailsGroup.add(screeInstanced);

  // Micro-detail Layer 2: 68 Instanced half-buried weathered steel ribs & debris (+1 Draw Call)
  const debrisCount = 68;
  const debrisGeo = new THREE.BoxGeometry(1.1, 0.14, 0.24);
  const debrisMat = new THREE.MeshStandardMaterial({
    color: '#ffffff',
    map: cargoRustPBR.map,
    bumpMap: cargoRustPBR.bumpMap,
    bumpScale: 0.28,
    roughness: 0.85,
    metalness: 0.62,
  });
  const debrisInstanced = new THREE.InstancedMesh(debrisGeo, debrisMat, debrisCount);
  debrisInstanced.receiveShadow = true;
  debrisInstanced.name = 'WastelandMetalDebris';
  let placedDebris = 0;
  for (let i = 0; i < debrisCount * 3 && placedDebris < debrisCount; i++) {
    const dx = (rngGround() * 2 - 1) * (halfArena - 8);
    const dz = (rngGround() * 2 - 1) * (halfArena - 8);
    if (Math.hypot(dx, dz) < 28) continue;
    if (Math.abs(dx) < 5.0 || Math.abs(dz) < 5.0) continue;
    dummy.position.set(dx, 0.05, dz);
    dummy.rotation.set((rngGround() - 0.5) * 0.35, rngGround() * Math.PI * 2, (rngGround() - 0.5) * 0.28);
    dummy.scale.set(0.6 + rngGround() * 1.4, 0.8 + rngGround() * 0.6, 0.7 + rngGround() * 1.1);
    dummy.updateMatrix();
    debrisInstanced.setMatrixAt(placedDebris, dummy.matrix);
    slabColor.set(i % 2 === 0 ? '#784830' : '#4a5565').multiplyScalar(0.8 + rngGround() * 0.3);
    debrisInstanced.setColorAt(placedDebris, slabColor);
    placedDebris++;
  }
  debrisInstanced.count = placedDebris;
  debrisInstanced.instanceMatrix.needsUpdate = true;
  if (debrisInstanced.instanceColor) debrisInstanced.instanceColor.needsUpdate = true;
  groundDetailsGroup.add(debrisInstanced);

  // ==========================================================================
  // 2. MONUMENTAL OUTPOST DAWN CITADEL PLATFORM (r = 22m) & GLSL TACTICAL GRID
  // ==========================================================================
  const outpostGroup = new THREE.Group();
  outpostGroup.name = 'OutpostDawnPlateau';
  group.add(outpostGroup);

  const concreteDeckMat = new THREE.MeshStandardMaterial({
    color: '#9ba2aa',
    map: concretePBR.map,
    bumpMap: concretePBR.bumpMap,
    bumpScale: 0.24,
    roughnessMap: concretePBR.roughnessMap,
    roughness: 0.94,
    metalness: 0.16,
  });

  // Weathered dark military gunmetal-titanium aerospace deck (zero cartoon cyan stripes!)
  const citadelArmorMat = new THREE.MeshStandardMaterial({
    color: '#959fa9',
    map: outpostDeckPBR.map,
    bumpMap: outpostDeckPBR.bumpMap,
    bumpScale: 0.24,
    roughnessMap: outpostDeckPBR.roughnessMap,
    roughness: 0.84,
    metalness: 0.48,
  });

  const bastionArmorMat = new THREE.MeshStandardMaterial({
    color: '#9aa4ae',
    map: bastionArmorPBR.map,
    bumpMap: bastionArmorPBR.bumpMap,
    bumpScale: 0.26,
    roughnessMap: bastionArmorPBR.roughnessMap,
    roughness: 0.86,
    metalness: 0.58,
  });

  const darkTrimMat = new THREE.MeshStandardMaterial({
    color: '#1c232d',
    roughness: 0.5,
    metalness: 0.74,
  });

  // Low-glare tactical cyan recessed conduit guide lights (0.52-0.84 range, zero blinding neon)
  const cyanConduitMat = new THREE.MeshStandardMaterial({
    color: '#6bb4cf',
    emissive: '#0e7490',
    emissiveIntensity: 0.58,
    roughness: 0.26,
    metalness: 0.22,
  });

  // Warm tungsten military perimeter floodlight sconce & beacon lens material
  const amberBeaconMat = new THREE.MeshStandardMaterial({
    color: '#ffedd5',
    emissive: '#d97706',
    emissiveIntensity: 0.76,
    roughness: 0.22,
    metalness: 0.16,
  });

  const runwayLightEvenMat = new THREE.MeshStandardMaterial({
    color: '#fde68a',
    emissive: '#d97706',
    emissiveIntensity: 0.62,
    roughness: 0.24,
    metalness: 0.18,
  });

  const runwayLightOddMat = new THREE.MeshStandardMaterial({
    color: '#7dd3fc',
    emissive: '#0e7490',
    emissiveIntensity: 0.58,
    roughness: 0.24,
    metalness: 0.18,
  });

  pulsingMaterials.push(
    { mat: cyanConduitMat, baseEmissive: 0.46, nightBoost: 0.26, speed: 1.8, phase: 0.0 },
    { mat: amberBeaconMat, baseEmissive: 0.62, nightBoost: 0.42, speed: 2.6, phase: 1.2 },
    { mat: runwayLightEvenMat, baseEmissive: 0.52, nightBoost: 0.28, speed: 3.0, phase: 0.0 },
    { mat: runwayLightOddMat, baseEmissive: 0.48, nightBoost: 0.28, speed: 3.0, phase: Math.PI }
  );

  // Tier 1: Outer chamfered octagonal heavy concrete deck (r = 22m, flat top at y = 0.015)
  const outerOctSkirtGeo = new THREE.CylinderGeometry(plateauRadius, plateauRadius + 1.35, 0.16, 8);
  outerOctSkirtGeo.rotateY(Math.PI / 8);
  const outerOctSkirt = new THREE.Mesh(outerOctSkirtGeo, darkTrimMat);
  outerOctSkirt.position.y = -0.068;
  outerOctSkirt.receiveShadow = true;
  outpostGroup.add(outerOctSkirt);

  const outerOctTopGeo = new THREE.CircleGeometry(plateauRadius, 8);
  outerOctTopGeo.rotateX(-Math.PI / 2);
  outerOctTopGeo.rotateY(Math.PI / 8);
  applyPlanarXZUVs(outerOctTopGeo, 8.2);
  const outerOctTop = new THREE.Mesh(outerOctTopGeo, concreteDeckMat);
  outerOctTop.position.y = 0.015;
  outerOctTop.receiveShadow = true;
  outpostGroup.add(outerOctTop);

  // Subtle recessed octagonal expansion ring at r = 16.5m
  const midRingGeo = new THREE.RingGeometry(16.18, 16.58, 8);
  midRingGeo.rotateX(-Math.PI / 2);
  midRingGeo.rotateY(Math.PI / 8);
  const midRing = new THREE.Mesh(midRingGeo, darkTrimMat);
  midRing.position.y = 0.019;
  outpostGroup.add(midRing);

  // Tier 2: Inner octagonal weathered gunmetal-titanium aerospace core deck (r = 12.6m, y = 0.024)
  const innerDeckBezelGeo = new THREE.RingGeometry(12.22, 12.92, 8);
  innerDeckBezelGeo.rotateX(-Math.PI / 2);
  innerDeckBezelGeo.rotateY(Math.PI / 8);
  const innerDeckBezel = new THREE.Mesh(innerDeckBezelGeo, darkTrimMat);
  innerDeckBezel.position.y = 0.021;
  outpostGroup.add(innerDeckBezel);

  const innerDeckGeo = new THREE.CircleGeometry(12.35, 8);
  innerDeckGeo.rotateX(-Math.PI / 2);
  innerDeckGeo.rotateY(Math.PI / 8);
  applyPlanarXZUVs(innerDeckGeo, 6.2);
  const innerDeck = new THREE.Mesh(innerDeckGeo, citadelArmorMat);
  innerDeck.position.y = 0.024;
  innerDeck.receiveShadow = true;
  outpostGroup.add(innerDeck);

  // Tier 3: Ark Beacon central energy collar & restrained tactical conduit ring (r = 5.5m)
  const arkCollarGeo = new THREE.RingGeometry(4.88, 6.22, 16);
  arkCollarGeo.rotateX(-Math.PI / 2);
  const arkCollar = new THREE.Mesh(arkCollarGeo, darkTrimMat);
  arkCollar.position.y = 0.027;
  outpostGroup.add(arkCollar);

  const conduitRingGeo = new THREE.RingGeometry(5.44, 5.66, 32);
  conduitRingGeo.rotateX(-Math.PI / 2);
  const conduitRing = new THREE.Mesh(conduitRingGeo, cyanConduitMat);
  conduitRing.position.y = 0.031;
  outpostGroup.add(conduitRing);

  // 8 heavy clamp plates anchoring the Ark Beacon conduit ring
  const clampGeo = new THREE.BoxGeometry(0.95, 0.08, 1.35);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
    const clamp = new THREE.Mesh(clampGeo, bastionArmorMat);
    clamp.position.set(Math.cos(a) * 5.58, 0.04, Math.sin(a) * 5.58);
    clamp.rotation.y = -a + Math.PI / 2;
    outpostGroup.add(clamp);
  }

  // Dark gunmetal recessed deck cable channels with slender low-glare tactical guide strips
  // and periodic armored floor grate cross-ties (zero thick distracting neon lines)
  const cardinalTrenchGeo = new THREE.BoxGeometry(0.54, 0.02, 24.4);
  const cardinalStripGeo = new THREE.BoxGeometry(0.11, 0.023, 24.0);
  const channelCrossTieGeo = new THREE.BoxGeometry(0.62, 0.028, 0.34);
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2;
    const conduitGrp = new THREE.Group();
    conduitGrp.rotation.y = a;

    const trench = new THREE.Mesh(cardinalTrenchGeo, darkTrimMat);
    trench.position.set(0, 0.021, -18.2);
    conduitGrp.add(trench);

    const strip = new THREE.Mesh(cardinalStripGeo, cyanConduitMat);
    strip.position.set(0, 0.025, -18.2);
    conduitGrp.add(strip);

    for (let zTie = -8.2; zTie >= -28.0; zTie -= 3.6) {
      const tie = new THREE.Mesh(channelCrossTieGeo, bastionArmorMat);
      tie.position.set(0, 0.026, zTie);
      conduitGrp.add(tie);
    }

    outpostGroup.add(conduitGrp);
  }

  const diagTrenchGeo = new THREE.BoxGeometry(0.36, 0.018, 14.8);
  const diagStripGeo = new THREE.BoxGeometry(0.075, 0.022, 14.4);
  const diagTieGeo = new THREE.BoxGeometry(0.42, 0.025, 0.28);
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
    const diagGrp = new THREE.Group();
    diagGrp.rotation.y = a;

    const trench = new THREE.Mesh(diagTrenchGeo, darkTrimMat);
    trench.position.set(0, 0.02, -13.6);
    diagGrp.add(trench);

    const strip = new THREE.Mesh(diagStripGeo, cyanConduitMat);
    strip.position.set(0, 0.024, -13.6);
    diagGrp.add(strip);

    for (let zTie = -7.8; zTie >= -19.2; zTie -= 3.8) {
      const tie = new THREE.Mesh(diagTieGeo, bastionArmorMat);
      tie.position.set(0, 0.025, zTie);
      diagGrp.add(tie);
    }

    outpostGroup.add(diagGrp);
  }

  // Beveled concrete-steel perimeter retaining curbs along the 8 octagonal sides (wide cutouts on N/S/E/W)
  const octApothem = plateauRadius * Math.cos(Math.PI / 8); // ~20.32m
  const octSideLen = 2 * plateauRadius * Math.sin(Math.PI / 8); // ~16.84m
  const diagCurbGeo = new THREE.BoxGeometry(octSideLen - 2.4, 0.26, 0.78);
  const diagCurbBevelGeo = new THREE.BoxGeometry(octSideLen - 2.5, 0.08, 0.5);
  const cardCurbHalfGeo = new THREE.BoxGeometry((octSideLen - 7.6) * 0.5 - 1.1, 0.26, 0.78);
  const cardCurbBevelGeo = new THREE.BoxGeometry((octSideLen - 7.6) * 0.5 - 1.2, 0.08, 0.5);
  const curbGussetGeo = new THREE.BoxGeometry(0.32, 0.3, 0.96);

  for (let i = 0; i < 8; i++) {
    const edgeAngle = (i / 8) * Math.PI * 2;
    const edgeGroup = new THREE.Group();
    edgeGroup.rotation.y = edgeAngle;

    const isCardinalEdge = i % 2 === 0;
    if (isCardinalEdge) {
      // Leave a clean 7.6m opening centered on the cardinal causeway
      const halfSpan = (octSideLen - 7.6) * 0.5 - 1.1;
      const offsetX = 3.8 + halfSpan * 0.5;
      for (const side of [-1, 1]) {
        const curb = new THREE.Mesh(cardCurbHalfGeo, concreteDeckMat);
        curb.position.set(side * offsetX, 0.13, -octApothem - 0.12);
        curb.castShadow = true;
        curb.receiveShadow = true;
        edgeGroup.add(curb);

        const cap = new THREE.Mesh(cardCurbBevelGeo, darkTrimMat);
        cap.position.set(side * offsetX, 0.28, -octApothem - 0.12);
        edgeGroup.add(cap);
      }
    } else {
      // Full diagonal fortified beveled concrete-steel retaining curb
      const curb = new THREE.Mesh(diagCurbGeo, concreteDeckMat);
      curb.position.set(0, 0.13, -octApothem - 0.12);
      curb.castShadow = true;
      curb.receiveShadow = true;
      edgeGroup.add(curb);

      const cap = new THREE.Mesh(diagCurbBevelGeo, darkTrimMat);
      cap.position.set(0, 0.28, -octApothem - 0.12);
      edgeGroup.add(cap);

      // Steel reinforcement gussets + warm tungsten low curb marker sconce at midpoint
      for (const gx of [-4.2, 0, 4.2]) {
        const gusset = new THREE.Mesh(curbGussetGeo, bastionArmorMat);
        gusset.position.set(gx, 0.15, -octApothem - 0.12);
        edgeGroup.add(gusset);
      }
      const sconceLens = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.08, 0.12), amberBeaconMat);
      sconceLens.position.set(0, 0.2, -octApothem + 0.3);
      edgeGroup.add(sconceLens);
    }

    outpostGroup.add(edgeGroup);
  }

  // 8 Heavy Corner Bastion Buttresses with warm tungsten floodlight sconces & perimeter beacons
  const buttressPlinthGeo = new THREE.CylinderGeometry(0.98, 1.38, 0.42, 6);
  const buttressBodyGeo = new THREE.BoxGeometry(1.18, 0.96, 1.48);
  const buttressFinGeo = new THREE.BoxGeometry(0.32, 0.88, 1.75);
  const sconceHoodGeo = new THREE.BoxGeometry(0.76, 0.16, 0.36);
  const sconceBulbGeo = new THREE.BoxGeometry(0.58, 0.09, 0.14);
  const beaconCageGeo = new THREE.CylinderGeometry(0.3, 0.35, 0.42, 6);
  const beaconLensGeo = new THREE.CylinderGeometry(0.22, 0.22, 0.28, 8);
  const beaconCapGeo = new THREE.CylinderGeometry(0.34, 0.38, 0.12, 6);
  const tungstenPoolGeo = new THREE.PlaneGeometry(5.2, 5.2);
  tungstenPoolGeo.rotateX(-Math.PI / 2);

  for (let i = 0; i < 8; i++) {
    const cornerAngle = (i / 8) * Math.PI * 2 + Math.PI / 8;
    const bx = Math.cos(cornerAngle) * (plateauRadius + 0.15);
    const bz = Math.sin(cornerAngle) * (plateauRadius + 0.15);
    addGroundAO(bx, bz, 3.6, 3.6, cornerAngle);

    const bastion = new THREE.Group();
    bastion.position.set(bx, 0, bz);
    bastion.rotation.y = -cornerAngle + Math.PI / 2;

    const plinth = new THREE.Mesh(buttressPlinthGeo, concreteDeckMat);
    plinth.position.y = 0.21;
    plinth.castShadow = true;
    plinth.receiveShadow = true;
    bastion.add(plinth);

    const body = new THREE.Mesh(buttressBodyGeo, bastionArmorMat);
    body.position.set(0, 0.72, 0.08);
    body.castShadow = true;
    body.receiveShadow = true;
    bastion.add(body);

    // Flared outer armor fin
    const fin = new THREE.Mesh(buttressFinGeo, darkTrimMat);
    fin.position.set(0, 0.62, 0.32);
    fin.rotation.x = 0.28;
    fin.castShadow = true;
    bastion.add(fin);

    // Inward-facing warm tungsten floodlight sconce illuminating the perimeter deck
    const sconceHood = new THREE.Mesh(sconceHoodGeo, darkTrimMat);
    sconceHood.position.set(0, 1.02, -0.74);
    sconceHood.rotation.x = 0.25;
    bastion.add(sconceHood);

    const sconceBulb = new THREE.Mesh(sconceBulbGeo, amberBeaconMat);
    sconceBulb.position.set(0, 0.94, -0.72);
    bastion.add(sconceBulb);

    // Subtle warm tungsten ground wash cast inward onto the perimeter deck
    const washMat = new THREE.MeshBasicMaterial({
      map: glowTex,
      color: '#f59e0b',
      transparent: true,
      opacity: 0.14,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const wash = new THREE.Mesh(tungstenPoolGeo, washMat);
    wash.position.set(0, 0.029, -1.9);
    bastion.add(wash);
    pulsingSprites.push({
      mat: washMat,
      baseOpacity: 0.1,
      nightBoost: 0.24,
      speed: 2.0,
      phase: i * 0.75,
    });

    // Perimeter warning beacon housing + low-glare tungsten/cyan lens
    const isAmber = i % 2 === 0;
    const cage = new THREE.Mesh(beaconCageGeo, darkTrimMat);
    cage.position.set(0, 1.28, -0.05);
    bastion.add(cage);

    const lens = new THREE.Mesh(beaconLensGeo, isAmber ? amberBeaconMat : cyanConduitMat);
    lens.position.set(0, 1.34, -0.05);
    bastion.add(lens);

    const cap = new THREE.Mesh(beaconCapGeo, darkTrimMat);
    cap.position.set(0, 1.54, -0.05);
    bastion.add(cap);

    // Restrained additive beacon glow halo
    const haloMat = new THREE.SpriteMaterial({
      map: glowTex,
      color: isAmber ? '#f59e0b' : '#38bdf8',
      transparent: true,
      opacity: 0.28,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const halo = new THREE.Sprite(haloMat);
    halo.position.set(0, 1.38, -0.05);
    halo.scale.set(2.1, 2.1, 1);
    bastion.add(halo);
    pulsingSprites.push({
      mat: haloMat,
      baseOpacity: 0.2,
      nightBoost: 0.34,
      speed: isAmber ? 2.6 : 1.8,
      phase: i * 0.85,
    });

    outpostGroup.add(bastion);
  }

  // 4 Detailed Cardinal Approach Causeways (r = 16m to r = 32m, wide open 6.2m pathing lane)
  const causewayWidth = 6.2;
  const flatCausewayGeo = new THREE.PlaneGeometry(causewayWidth, 12.2);
  flatCausewayGeo.rotateX(-Math.PI / 2);
  applyPlanarXZUVs(flatCausewayGeo, 5.2);

  const rampSlopeGeo = new THREE.PlaneGeometry(causewayWidth, 4.4);
  rampSlopeGeo.rotateX(-Math.PI / 2);
  applyPlanarXZUVs(rampSlopeGeo, 5.2);

  const steelGrateStripGeo = new THREE.PlaneGeometry(1.55, 14.8);
  steelGrateStripGeo.rotateX(-Math.PI / 2);
  applyPlanarXZUVs(steelGrateStripGeo, 4.0);

  const curbRailGeo = new THREE.BoxGeometry(0.46, 0.24, 14.8);
  const curbRailCapGeo = new THREE.BoxGeometry(0.32, 0.06, 14.6);
  const curbEndCapGeo = new THREE.BoxGeometry(0.58, 0.28, 0.95);
  const runwayLedGeo = new THREE.BoxGeometry(0.14, 0.05, 0.72);

  for (let i = 0; i < 4; i++) {
    const rotY = (i / 4) * Math.PI * 2;
    const roadGroup = new THREE.Group();
    roadGroup.rotation.y = rotY;

    // Flat reinforced steel-concrete deck from r = 16m to r = 28.2m
    const flatDeck = new THREE.Mesh(flatCausewayGeo, concreteDeckMat);
    flatDeck.position.set(0, 0.018, -22.1);
    flatDeck.receiveShadow = true;
    roadGroup.add(flatDeck);

    // Dual flanking weathered dark-gunmetal traction grate strips (zero bright cyan stripes)
    for (const side of [-1, 1]) {
      const grate = new THREE.Mesh(steelGrateStripGeo, citadelArmorMat);
      grate.position.set(side * 1.95, 0.022, -23.4);
      grate.receiveShadow = true;
      roadGroup.add(grate);
    }

    // Sloped approach ramp tapering from r = 28.2m down to y = 0 desert floor at r = 32.5m
    const ramp = new THREE.Mesh(rampSlopeGeo, bastionArmorMat);
    ramp.position.set(0, 0.011, -30.35);
    ramp.rotation.x = 0.005;
    ramp.receiveShadow = true;
    roadGroup.add(ramp);

    // Low beveled concrete-steel curb rails & low-glare runway guide-lights on both sides
    for (const side of [-1, 1]) {
      const curbX = side * (causewayWidth * 0.5 + 0.24);
      const curb = new THREE.Mesh(curbRailGeo, concreteDeckMat);
      curb.position.set(curbX, 0.12, -24.2);
      curb.castShadow = true;
      curb.receiveShadow = true;
      roadGroup.add(curb);

      const curbTop = new THREE.Mesh(curbRailCapGeo, darkTrimMat);
      curbTop.position.set(curbX, 0.25, -24.2);
      roadGroup.add(curbTop);

      // Sloped outer end bollard cap + sculpted armored gateway pylon at r = 31.8m
      const endCap = new THREE.Mesh(curbEndCapGeo, darkTrimMat);
      endCap.position.set(curbX, 0.14, -31.8);
      endCap.castShadow = true;
      roadGroup.add(endCap);

      // Grounded AO decal beneath each causeway gateway pylon
      const gxLocal = curbX + side * 0.42;
      const gzLocal = -31.6;
      const cosR = Math.cos(rotY);
      const sinR = Math.sin(rotY);
      addGroundAO(
        gxLocal * cosR + gzLocal * sinR,
        -gxLocal * sinR + gzLocal * cosR,
        2.7,
        3.0,
        rotY
      );

      // Heavy chamfered causeway gateway pylon flanking the 6.2m lane (outside road clearance)
      const gatePlinth = new THREE.Mesh(new THREE.BoxGeometry(0.98, 0.36, 1.38), concreteDeckMat);
      gatePlinth.position.set(curbX + side * 0.42, 0.18, -31.6);
      gatePlinth.receiveShadow = true;
      roadGroup.add(gatePlinth);

      const gatePylon = new THREE.Mesh(new THREE.BoxGeometry(0.56, 1.38, 0.78), bastionArmorMat);
      gatePylon.position.set(curbX + side * 0.46, 0.92, -31.6);
      gatePylon.rotation.z = -side * 0.12;
      gatePylon.castShadow = true;
      gatePylon.receiveShadow = true;
      roadGroup.add(gatePylon);

      // Recessed dark bezel & restrained tactical guide strip
      const gateStrip = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.64, 0.8), cyanConduitMat);
      gateStrip.position.set(curbX + side * 0.2, 0.96, -31.6);
      roadGroup.add(gateStrip);

      // Warm tungsten sconce hood + amber entry beacon atop gateway pylon
      const entryHood = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.1, 0.46), darkTrimMat);
      entryHood.position.set(curbX + side * 0.46, 1.66, -31.6);
      roadGroup.add(entryHood);

      const entryLens = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.1, 0.32), amberBeaconMat);
      entryLens.position.set(curbX + side * 0.46, 1.58, -31.6);
      roadGroup.add(entryLens);

      // Sand-drifted concrete transition apron feathers the causeway cleanly into desert earth
      const apronSlab = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.04, 2.2), concreteDeckMat);
      apronSlab.position.set(side * 1.4, 0.008, -33.1);
      apronSlab.rotation.x = 0.012;
      apronSlab.receiveShadow = true;
      roadGroup.add(apronSlab);

      // 5 sequential recessed low-glare runway guide-lights along each rail (r = 17.5m to r = 30.5m)
      for (let step = 0; step < 5; step++) {
        const zPos = -17.6 - step * 3.15;
        const led = new THREE.Mesh(
          runwayLedGeo,
          step % 2 === 0 ? runwayLightEvenMat : runwayLightOddMat
        );
        led.position.set(side * (causewayWidth * 0.5 - 0.14), 0.04, zPos);
        roadGroup.add(led);
      }
    }

    outpostGroup.add(roadGroup);
  }

  // GLSL Anti-Aliased Tactical Build Grid (y = 0.04, razor-sharp 2m minor & 10m major + radar scan)
  const tacticalGridGeo = new THREE.PlaneGeometry((buildBounds + 2) * 2, (buildBounds + 2) * 2);
  tacticalGridGeo.rotateX(-Math.PI / 2);
  const tacticalGridMat = createTacticalGridMaterial('#38bdf8', buildBounds);
  const tacticalGridMesh = new THREE.Mesh(tacticalGridGeo, tacticalGridMat);
  tacticalGridMesh.position.y = 0.04;
  tacticalGridMesh.renderOrder = 2;
  tacticalGridMesh.name = 'TacticalBuildGrid';
  outpostGroup.add(tacticalGridMesh);

  // ==========================================================================
  // 3. SHARED BIOME LANDMARK MATERIALS
  // ==========================================================================
  const ruinedConcreteMat = new THREE.MeshStandardMaterial({
    color: '#9c8f80',
    map: concretePBR.map,
    bumpMap: concretePBR.bumpMap,
    bumpScale: 0.34,
    roughnessMap: concretePBR.roughnessMap,
    roughness: 0.96,
    metalness: 0.08,
  });

  const roadAsphaltMat = new THREE.MeshStandardMaterial({
    color: '#433d39',
    map: wastelandPBR.map,
    bumpMap: wastelandPBR.bumpMap,
    bumpScale: 0.25,
    roughness: 0.94,
    metalness: 0.05,
  });

  const rustedSteelTrussMat = new THREE.MeshStandardMaterial({
    color: '#8f5236',
    map: cargoRustPBR.map,
    bumpMap: cargoRustPBR.bumpMap,
    bumpScale: 0.28,
    roughnessMap: cargoRustPBR.roughnessMap,
    roughness: 0.9,
    metalness: 0.58,
  });

  const cargoRustMat = new THREE.MeshStandardMaterial({
    color: '#c9a690',
    map: cargoRustPBR.map,
    bumpMap: cargoRustPBR.bumpMap,
    bumpScale: 0.3,
    roughnessMap: cargoRustPBR.roughnessMap,
    roughness: 0.9,
    metalness: 0.45,
  });

  const cargoSlateMat = new THREE.MeshStandardMaterial({
    color: '#aec4d4',
    map: cargoSlatePBR.map,
    bumpMap: cargoSlatePBR.bumpMap,
    bumpScale: 0.3,
    roughnessMap: cargoSlatePBR.roughnessMap,
    roughness: 0.88,
    metalness: 0.48,
  });

  const relaySteelMat = new THREE.MeshStandardMaterial({
    color: '#b7c7d6',
    map: relaySteelPBR.map,
    bumpMap: relaySteelPBR.bumpMap,
    bumpScale: 0.26,
    roughnessMap: relaySteelPBR.roughnessMap,
    roughness: 0.85,
    metalness: 0.58,
  });

  const relayDishBowlMat = relaySteelMat.clone();
  relayDishBowlMat.side = THREE.DoubleSide;

  const bunkerDoorMat = new THREE.MeshStandardMaterial({
    color: '#a9b3bd',
    map: bunkerDoorPBR.map,
    bumpMap: bunkerDoorPBR.bumpMap,
    bumpScale: 0.3,
    roughnessMap: bunkerDoorPBR.roughnessMap,
    roughness: 0.88,
    metalness: 0.62,
  });

  const darkIronMat = new THREE.MeshStandardMaterial({
    color: '#2c323b',
    roughness: 0.56,
    metalness: 0.78,
  });

  const rebarRustMat = new THREE.MeshStandardMaterial({
    color: '#6e3d28',
    roughness: 0.78,
    metalness: 0.65,
  });

  const craterRockMat = new THREE.MeshStandardMaterial({
    color: '#5c788a',
    map: wastelandPBR.map,
    bumpMap: wastelandPBR.bumpMap,
    bumpScale: 0.45,
    roughnessMap: wastelandPBR.roughnessMap,
    roughness: 0.95,
    metalness: 0.14,
  });

  const scorchedBasaltMat = new THREE.MeshStandardMaterial({
    color: '#2b262d',
    map: wastelandPBR.map,
    bumpMap: wastelandPBR.bumpMap,
    bumpScale: 0.4,
    roughness: 0.88,
    metalness: 0.25,
  });

  const obsidianGlassMat = new THREE.MeshStandardMaterial({
    color: '#1b1324',
    bumpMap: wastelandPBR.bumpMap,
    bumpScale: 0.22,
    roughness: 0.26,
    metalness: 0.58,
  });

  // HDR Emissive Biome Accent Materials (calibrated for refined crystalline speculars & selective Bloom)
  const aetherCrystalMat = new THREE.MeshStandardMaterial({
    color: '#48cce2',
    emissive: '#0891b2',
    emissiveIntensity: 1.05,
    roughness: 0.16,
    metalness: 0.18,
    flatShading: true,
  });

  const aetherCrystalDeepMat = new THREE.MeshStandardMaterial({
    color: '#22a8c2',
    emissive: '#0e7490',
    emissiveIntensity: 0.82,
    roughness: 0.18,
    metalness: 0.2,
    flatShading: true,
  });

  const riftVioletVeinMat = new THREE.MeshStandardMaterial({
    color: '#e9d5ff',
    emissive: '#a855f7',
    emissiveIntensity: 1.65,
    roughness: 0.18,
    metalness: 0.1,
  });

  const riftMagentaVeinMat = new THREE.MeshStandardMaterial({
    color: '#fbcfe8',
    emissive: '#d946ef',
    emissiveIntensity: 1.5,
    roughness: 0.2,
    metalness: 0.1,
  });

  const aviationRedMat = new THREE.MeshStandardMaterial({
    color: '#fecaca',
    emissive: '#ef4444',
    emissiveIntensity: 2.0,
    roughness: 0.15,
    metalness: 0.1,
  });

  const flickerLampMat = new THREE.MeshStandardMaterial({
    color: '#fef3c7',
    emissive: '#f59e0b',
    emissiveIntensity: 1.45,
    roughness: 0.2,
    metalness: 0.1,
  });

  const lanePaintMat = new THREE.MeshStandardMaterial({
    color: '#d4b46a',
    roughness: 0.9,
    metalness: 0.02,
  });

  pulsingMaterials.push(
    { mat: aetherCrystalMat, baseEmissive: 0.96, nightBoost: 0.88, speed: 1.55, phase: 0.4 },
    { mat: aetherCrystalDeepMat, baseEmissive: 0.74, nightBoost: 0.72, speed: 1.9, phase: 1.7 },
    { mat: riftVioletVeinMat, baseEmissive: 1.45, nightBoost: 1.75, speed: 2.15, phase: 0.9 },
    { mat: riftMagentaVeinMat, baseEmissive: 1.3, nightBoost: 1.6, speed: 2.55, phase: 2.4 },
    { mat: aviationRedMat, baseEmissive: 1.55, nightBoost: 2.2, speed: 2.8, phase: 0.2, mode: 'strobe' },
    { mat: flickerLampMat, baseEmissive: 1.15, nightBoost: 1.65, speed: 6.5, phase: 1.4, mode: 'flicker' }
  );

  const landmarksGroup = new THREE.Group();
  landmarksGroup.name = 'BiomeLandmarks';
  group.add(landmarksGroup);

  // ==========================================================================
  // 4A. ASHEN FLATS (NW: -X, -Z) — Overpasses, Truss Bridges, Cargo, Streetlamps
  // ==========================================================================
  const overpassSpans: Array<[number, number, number, boolean]> = [
    [-48, -22, 0.36, true],
    [-58, -38, 0.42, false],
    [-72, -64, 0.30, true],
    [-32, -58, 0.58, true],
  ];

  const rebarGeo = new THREE.CylinderGeometry(0.055, 0.06, 2.3, 5);
  const trussChordGeo = new THREE.BoxGeometry(0.24, 0.24, 9.2);
  const trussPostGeo = new THREE.BoxGeometry(0.18, 1.85, 0.18);
  const trussDiagGeo = new THREE.BoxGeometry(0.14, 2.35, 0.14);

  for (const [px, pz, rotY, hasCollapsedSpan] of overpassSpans) {
    if (!isSafeLandmarkSpot(px, pz, 3.2)) continue;
    const pGroup = new THREE.Group();
    pGroup.position.set(px, 0, pz);
    pGroup.rotation.y = rotY;

    // Stepped heavy concrete foundation pedestal
    const footing = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.9, 3.2), ruinedConcreteMat);
    footing.position.y = 0.45;
    footing.castShadow = true;
    footing.receiveShadow = true;
    pGroup.add(footing);

    const plinth = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.75, 2.5), ruinedConcreteMat);
    plinth.position.y = 1.25;
    plinth.castShadow = true;
    pGroup.add(plinth);

    // Scattered shattered concrete chunks grounding the overpass footing naturally into sand
    for (let r = 0; r < 5; r++) {
      const ra = (r / 5) * Math.PI * 2 + 0.4;
      const chunk = new THREE.Mesh(ejectaRockGeo, ruinedConcreteMat);
      chunk.position.set(Math.cos(ra) * (2.1 + (r % 2) * 0.6), 0.14, Math.sin(ra) * (1.7 + (r % 3) * 0.45));
      chunk.scale.set(1.6 + (r % 2) * 0.8, 0.75 + (r % 3) * 0.25, 1.3 + (r % 2) * 0.6);
      chunk.rotation.set(r * 0.4, ra, r * 0.3);
      chunk.receiveShadow = true;
      pGroup.add(chunk);
    }

    // Fluted twin-column pier shaft + rusted steel seismic collar
    for (const sx of [-0.62, 0.62]) {
      const col = new THREE.Mesh(new THREE.BoxGeometry(0.95, 6.4, 1.75), ruinedConcreteMat);
      col.position.set(sx, 4.6, 0);
      col.castShadow = true;
      col.receiveShadow = true;
      pGroup.add(col);
    }
    const collar = new THREE.Mesh(new THREE.BoxGeometry(2.55, 0.55, 1.95), rustedSteelTrussMat);
    collar.position.y = 5.4;
    pGroup.add(collar);

    // Heavy fractured hammerhead crossbeam cap
    const cap = new THREE.Mesh(new THREE.BoxGeometry(7.6, 1.35, 2.65), ruinedConcreteMat);
    cap.position.y = 8.0;
    cap.rotation.z = hasCollapsedSpan ? -0.09 : 0.06;
    cap.castShadow = true;
    cap.receiveShadow = true;
    pGroup.add(cap);

    // Clusters of bent exposed steel rebar jutting from sheared concrete ends
    for (let rIdx = -3; rIdx <= 3; rIdx++) {
      const bar = new THREE.Mesh(rebarGeo, rebarRustMat);
      bar.position.set(rIdx * 0.92, 8.95, (rIdx % 2) * 0.45);
      bar.rotation.set(0.32 * Math.sin(rIdx * 1.7), 0, -0.35 + (rIdx % 3) * 0.14);
      pGroup.add(bar);
    }

    if (hasCollapsedSpan) {
      // Tilted collapsed highway roadway slab crashing down to the desert floor
      const slabGroup = new THREE.Group();
      slabGroup.position.set(0.35, 4.1, 5.1);
      slabGroup.rotation.set(0.56, 0.04, -0.07);

      const deckGeo = new THREE.BoxGeometry(6.8, 0.78, 11.4);
      scaleGeometryUVs(deckGeo, 1.5, 2.2);
      const deck = new THREE.Mesh(deckGeo, roadAsphaltMat);
      deck.castShadow = true;
      deck.receiveShadow = true;
      slabGroup.add(deck);

      // Concrete Jersey barriers along both highway edges
      for (const side of [-1, 1]) {
        const barrier = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.85, 11.2), ruinedConcreteMat);
        barrier.position.set(side * 3.18, 0.65, 0);
        barrier.castShadow = true;
        slabGroup.add(barrier);
      }

      // Faded yellow highway dashed centerline markings
      for (let d = -3.8; d <= 3.8; d += 2.5) {
        const dash = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.04, 1.35), lanePaintMat);
        dash.position.set(0, 0.41, d);
        slabGroup.add(dash);
      }

      // Exposed rebar jutting from the sheared upper slab lip
      for (let b = -2; b <= 2; b++) {
        const endBar = new THREE.Mesh(rebarGeo, rebarRustMat);
        endBar.position.set(b * 1.15, 0.15, -6.1);
        endBar.rotation.x = Math.PI / 2 + (b % 2) * 0.22;
        slabGroup.add(endBar);
      }
      pGroup.add(slabGroup);
    } else {
      // Collapsed rusted steel truss bridge section resting obliquely from the pier
      const trussGroup = new THREE.Group();
      trussGroup.position.set(0.1, 3.8, -4.8);
      trussGroup.rotation.set(-0.54, 0.12, 0.08);

      for (const sx of [-1.85, 1.85]) {
        const topChord = new THREE.Mesh(trussChordGeo, rustedSteelTrussMat);
        topChord.position.set(sx, 0.9, 0);
        topChord.castShadow = true;
        trussGroup.add(topChord);

        const botChord = new THREE.Mesh(trussChordGeo, rustedSteelTrussMat);
        botChord.position.set(sx, -0.9, 0);
        botChord.castShadow = true;
        trussGroup.add(botChord);

        for (let zOff = -3.6; zOff <= 3.6; zOff += 1.8) {
          const post = new THREE.Mesh(trussPostGeo, darkIronMat);
          post.position.set(sx, 0, zOff);
          trussGroup.add(post);

          if (zOff < 3.5) {
            const diag = new THREE.Mesh(trussDiagGeo, rustedSteelTrussMat);
            diag.position.set(sx, 0, zOff + 0.9);
            diag.rotation.x = zOff % 3.6 === 0 ? 0.72 : -0.72;
            trussGroup.add(diag);
          }
        }
      }

      // Cross-girders tying the steel truss together
      for (let zOff = -3.6; zOff <= 3.6; zOff += 2.4) {
        const beam = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.22, 0.22), darkIronMat);
        beam.position.set(0, -0.88, zOff);
        trussGroup.add(beam);
      }
      pGroup.add(trussGroup);
    }

    landmarksGroup.add(pGroup);
    addGroundAO(px, pz, 7.6, 6.4, rotY);
    registerObstacle(px, pz, 2.8);
  }

  // Weathered tilted cargo containers (with PBR sci-fi rust armor, structural ribs & ajar doors)
  const containers: Array<[number, number, number, boolean, boolean]> = [
    [-26, -28, 0.62, true, true],
    [-24, -44, -0.45, false, false],
    [-50, -56, 0.28, true, false],
    [-74, -34, 1.12, true, true],
    [-44, -72, -0.85, false, true],
  ];

  const barrelGeo = new THREE.CylinderGeometry(0.36, 0.36, 1.05, 8);
  for (const [cx, cz, rotY, isRust, hasStack] of containers) {
    if (!isSafeLandmarkSpot(cx, cz, 3.0)) continue;
    const cGroup = new THREE.Group();
    cGroup.position.set(cx, 0, cz);
    cGroup.rotation.y = rotY;

    const tiltZ = isRust ? 0.09 : -0.07;
    const bodyMat = isRust ? cargoRustMat : cargoSlateMat;

    const containerBody = new THREE.Group();
    containerBody.position.y = 1.28;
    containerBody.rotation.z = tiltZ;

    const hull = new THREE.Mesh(new THREE.BoxGeometry(6.4, 2.65, 2.6), bodyMat);
    hull.castShadow = true;
    hull.receiveShadow = true;
    containerBody.add(hull);

    // Heavy structural steel frame ribs & corner castings
    for (let k = -2.8; k <= 2.81; k += 1.4) {
      const rib = new THREE.Mesh(new THREE.BoxGeometry(0.18, 2.74, 2.72), darkIronMat);
      rib.position.x = k;
      containerBody.add(rib);
    }

    // Half-open bent steel cargo door on one end
    const openDoor = new THREE.Mesh(new THREE.BoxGeometry(0.12, 2.4, 1.25), bodyMat);
    openDoor.position.set(3.48, -0.05, 0.92);
    openDoor.rotation.y = 0.65;
    openDoor.castShadow = true;
    containerBody.add(openDoor);

    cGroup.add(containerBody);

    // Optional weathered upper supply crate + tipped rusted barrels nearby
    if (hasStack) {
      const topCrate = new THREE.Mesh(
        new THREE.BoxGeometry(2.6, 1.45, 2.1),
        isRust ? cargoSlateMat : cargoRustMat
      );
      topCrate.position.set(-1.1, 3.3, 0.05);
      topCrate.rotation.set(0, 0.22, tiltZ);
      topCrate.castShadow = true;
      topCrate.receiveShadow = true;
      cGroup.add(topCrate);
    }

    const barrelA = new THREE.Mesh(barrelGeo, rustedSteelTrussMat);
    barrelA.position.set(3.65, 0.52, -0.85);
    barrelA.castShadow = true;
    cGroup.add(barrelA);

    const barrelB = new THREE.Mesh(barrelGeo, darkIronMat);
    barrelB.position.set(4.2, 0.36, -0.2);
    barrelB.rotation.z = Math.PI / 2;
    barrelB.rotation.y = 0.5;
    cGroup.add(barrelB);

    landmarksGroup.add(cGroup);
    addGroundAO(cx, cz, 9.2, 5.2, rotY);
    registerObstacle(cx, cz, 2.85);
  }

  // Flickering industrial streetlamps casting warm pools of amber light
  const streetlamps: Array<[number, number, number, boolean]> = [
    [-34, -22, 0.78, true],
    [-46, -44, -0.45, true],
    [-64, -22, 1.38, false],
    [-22, -64, -1.12, true],
    [-76, -50, 0.35, true],
    [-56, -74, -0.75, false],
  ];

  const lampConeGeo = new THREE.ConeGeometry(3.2, 7.6, 16, 1, true);
  // Flip V so volumetric emitter glow originates at the luminaire apex and fades gracefully toward the ground
  const lampConeUv = lampConeGeo.attributes.uv as THREE.BufferAttribute;
  for (let u = 0; u < lampConeUv.count; u++) {
    lampConeUv.setY(u, 1 - lampConeUv.getY(u));
  }
  lampConeUv.needsUpdate = true;
  const lampPoolGeo = new THREE.PlaneGeometry(7.2, 7.2);
  lampPoolGeo.rotateX(-Math.PI / 2);

  for (let idx = 0; idx < streetlamps.length; idx++) {
    const [lx, lz, rotY, lit] = streetlamps[idx];
    if (!isSafeLandmarkSpot(lx, lz, 1.0)) continue;

    const poleGroup = new THREE.Group();
    poleGroup.position.set(lx, 0, lz);
    poleGroup.rotation.y = rotY;

    // Octagonal concrete anchor pedestal
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.48, 0.7, 8), ruinedConcreteMat);
    base.position.y = 0.35;
    base.castShadow = true;
    poleGroup.add(base);

    // Leaning weathered steel pole
    const mastPivot = new THREE.Group();
    mastPivot.rotation.z = 0.12;
    poleGroup.add(mastPivot);

    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.19, 8.4, 7), darkIronMat);
    pole.position.y = 4.4;
    pole.castShadow = true;
    mastPivot.add(pole);

    const brace = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.12, 0.12), rustedSteelTrussMat);
    brace.position.set(0.55, 7.55, 0);
    brace.rotation.z = 0.55;
    mastPivot.add(brace);

    const arm = new THREE.Mesh(new THREE.BoxGeometry(2.65, 0.15, 0.16), darkIronMat);
    arm.position.set(1.22, 8.35, 0);
    arm.rotation.z = -0.14;
    mastPivot.add(arm);

    const housing = new THREE.Mesh(new THREE.BoxGeometry(1.08, 0.28, 0.52), rustedSteelTrussMat);
    housing.position.set(2.38, 8.12, 0);
    mastPivot.add(housing);

    if (lit) {
      const bulb = new THREE.Mesh(new THREE.BoxGeometry(0.82, 0.12, 0.36), flickerLampMat);
      bulb.position.set(2.38, 7.96, 0);
      mastPivot.add(bulb);

      // Soft warm volumetric light cone underneath the luminaire
      const coneMat = createVolumetricBeamMaterial('#f59e0b', 0.16);
      const cone = new THREE.Mesh(lampConeGeo, coneMat);
      cone.position.set(2.38, 4.15, 0);
      cone.rotation.z = -0.12;
      mastPivot.add(cone);
      animatedBeams.push({
        mat: coneMat,
        baseOpacity: 0.11,
        nightBoost: 0.24,
        flickerPhase: 1.4 + idx * 0.1,
      });

      // Warm amber ground light pool cast onto the dusty Ashen Flats
      const poolMat = new THREE.SpriteMaterial({
        map: glowTex,
        color: '#f59e0b',
        transparent: true,
        opacity: 0.32,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      // Use a flat plane mesh with glowTex so it hugs the ground cleanly at isometric angles
      const groundPoolMat = new THREE.MeshBasicMaterial({
        map: glowTex,
        color: '#fb923c',
        transparent: true,
        opacity: 0.26,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const poolMesh = new THREE.Mesh(lampPoolGeo, groundPoolMat);
      poolMesh.position.set(1.42, 0.032, 0);
      poleGroup.add(poolMesh);
      pulsingSprites.push({
        mat: groundPoolMat,
        baseOpacity: 0.18,
        nightBoost: 0.36,
        speed: 6.5,
        phase: 1.4,
        mode: 'flicker',
      });

      // Small bloom halo right around the flickering bulb
      const bulbHalo = new THREE.Sprite(poolMat);
      bulbHalo.position.set(2.38, 7.88, 0);
      bulbHalo.scale.set(2.8, 2.8, 1);
      mastPivot.add(bulbHalo);
      pulsingSprites.push({
        mat: poolMat,
        baseOpacity: 0.28,
        nightBoost: 0.52,
        speed: 6.5,
        phase: 1.4,
        mode: 'flicker',
      });
    }

    landmarksGroup.add(poleGroup);
    addGroundAO(lx, lz, 2.2, 2.2, rotY);
    registerObstacle(lx, lz, 0.85);
  }

  // ==========================================================================
  // 4B. CRYSTAL CRATER (NE: +X, -Z) — Crater Rims, Aether Monoliths, Meteors
  // ==========================================================================
  const crystalClusters: Array<[number, number, number]> = [
    [34, -24, 1.15],
    [54, -44, 1.45],
    [72, -30, 1.25],
    [32, -62, 1.35],
    [74, -74, 1.5],
    [22, -46, 1.1],
  ];

  const rngCrystal = createSeededRng(88421);
  const crystalUnitGeo = createCrystalSpireGeometry(1.0, 4.4, 1.85);
  const crystalBeamGeo = new THREE.CylinderGeometry(1.3, 2.2, 8.5, 12, 1, true);
  const rockCradleGeo = createRockCradleGeometry(88491);
  const fracturedMeteorGeo = createFracturedMeteorGeometry(41907);
  const craterCragGeo = createStratifiedMesaGeometry(71203, 'crag');
  const craterRidgeMat = new THREE.MeshStandardMaterial({
    color: '#9aa4ac',
    vertexColors: true,
    map: wastelandPBR.map,
    bumpMap: wastelandPBR.bumpMap,
    bumpScale: 0.48,
    roughnessMap: wastelandPBR.roughnessMap,
    roughness: 0.95,
    metalness: 0.1,
    flatShading: true,
  });

  for (const [cx, cz, scale] of crystalClusters) {
    if (!isSafeLandmarkSpot(cx, cz, 2.8 * scale)) continue;
    const clusterGroup = new THREE.Group();
    clusterGroup.position.set(cx, 0, cz);

    // Grounded terraced slate-basalt bedrock cradle (replaces raw dodecahedron spheres)
    for (let r = 0; r < 3; r++) {
      const ang = (r / 3) * Math.PI * 2 + rngCrystal() * 0.5;
      const rock = new THREE.Mesh(rockCradleGeo, craterRockMat);
      const rs = (1.65 - r * 0.22) * scale;
      rock.scale.set(rs * 1.15, (0.95 + r * 0.18) * scale, rs);
      rock.position.set(Math.cos(ang) * 0.6 * scale, 0.0, Math.sin(ang) * 0.6 * scale);
      rock.rotation.set(0.03, ang, -0.03);
      rock.castShadow = true;
      rock.receiveShadow = true;
      clusterGroup.add(rock);
    }

    // Glowing turquoise ground bleed beneath the crystal monoliths
    const groundGlowMat = new THREE.MeshBasicMaterial({
      map: glowTex,
      color: '#06b6d4',
      transparent: true,
      opacity: 0.38,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const groundGlow = new THREE.Mesh(lampPoolGeo, groundGlowMat);
    groundGlow.position.y = 0.03;
    groundGlow.scale.setScalar(1.35 * scale);
    clusterGroup.add(groundGlow);

    // 7–9 towering faceted turquoise-cyan Aether Crystal spires
    const shardCount = 7 + Math.floor(rngCrystal() * 3);
    for (let s = 0; s < shardCount; s++) {
      const isHero = s === 0;
      const rad = (isHero ? 0.88 : 0.32 + rngCrystal() * 0.42) * scale;
      const heightScale = (isHero ? 1.38 : 0.48 + rngCrystal() * 0.72) * scale;
      const shard = new THREE.Mesh(
        crystalUnitGeo,
        s % 3 === 0 ? aetherCrystalMat : aetherCrystalDeepMat
      );
      const angle = (s / shardCount) * Math.PI * 2 + rngCrystal() * 0.45;
      const offset = isHero ? 0 : (0.75 + rngCrystal() * 1.15) * scale;

      shard.position.set(Math.cos(angle) * offset, 0.15 * scale, Math.sin(angle) * offset);
      shard.scale.set(rad, heightScale, rad);
      if (!isHero) {
        // Splay outer shards radially outward like an impact geode burst
        shard.rotation.set(
          Math.sin(angle) * (0.28 + rngCrystal() * 0.25),
          angle,
          -Math.cos(angle) * (0.28 + rngCrystal() * 0.25)
        );
      } else {
        shard.rotation.set(0.08, angle, -0.07);
      }
      shard.castShadow = true;
      clusterGroup.add(shard);
    }

    // Soft additive HDR bloom halo + subtle rising cyan aura column
    const haloMat = new THREE.SpriteMaterial({
      map: glowTex,
      color: '#22d3ee',
      transparent: true,
      opacity: 0.46,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const halo = new THREE.Sprite(haloMat);
    halo.scale.set(9.2 * scale, 9.2 * scale, 1);
    halo.position.y = 3.2 * scale;
    clusterGroup.add(halo);
    pulsingSprites.push({
      mat: haloMat,
      baseOpacity: 0.34,
      nightBoost: 0.42,
      speed: 1.55,
      phase: cx * 0.05,
    });

    if (scale >= 1.3) {
      const auraMat = createVolumetricBeamMaterial('#22d3ee', 0.14);
      const auraBeam = new THREE.Mesh(crystalBeamGeo, auraMat);
      auraBeam.position.y = 4.25 * scale;
      auraBeam.scale.set(scale, scale, scale);
      clusterGroup.add(auraBeam);
      animatedBeams.push({ mat: auraMat, baseOpacity: 0.10, nightBoost: 0.18 });
    }

    landmarksGroup.add(clusterGroup);
    addGroundAO(cx, cz, 6.8 * scale, 6.2 * scale, cx * 0.2);
    registerObstacle(cx, cz, 2.5 * scale);
  }

  // Dramatic jagged rocky impact crater rim crescent ridges
  const craterRidges: Array<[number, number, number, number]> = [
    [54, -20, -0.38, 1.3],
    [68, -46, 1.05, 1.15],
    [48, -74, 0.22, 1.35],
    [26, -74, 0.65, 1.2],
  ];

  for (const [rx, rz, rotY, scale] of craterRidges) {
    if (!isSafeLandmarkSpot(rx, rz, 3.2 * scale)) continue;
    const ridgeGroup = new THREE.Group();
    ridgeGroup.position.set(rx, 0, rz);
    ridgeGroup.rotation.y = rotY;

    // Layered wind-carved stratified basalt crag crescent (grounded flush, zero floating polyhedrons)
    for (let k = -2; k <= 2; k++) {
      const norm = Math.abs(k) / 2;
      const crag = new THREE.Mesh(craterCragGeo, craterRidgeMat);
      const widthSc = (1.65 - norm * 0.48) * scale;
      const heightSc = (3.4 - norm * 1.45) * scale;
      crag.position.set(
        k * 1.65 * scale,
        -0.12 * scale,
        norm * norm * 1.25 * scale
      );
      crag.scale.set(widthSc, heightSc, widthSc * 0.72);
      crag.rotation.set(0.03, k * 0.42 + (k % 2 === 0 ? 0.2 : -0.35), -0.04 * k);
      crag.castShadow = true;
      crag.receiveShadow = true;
      ridgeGroup.add(crag);
    }

    // Small embedded cyan crystal tooth peeking out of the crater ridge
    const tooth = new THREE.Mesh(crystalUnitGeo, aetherCrystalMat);
    tooth.position.set(0.4 * scale, 1.1 * scale, -0.3 * scale);
    tooth.scale.set(0.32 * scale, 0.45 * scale, 0.32 * scale);
    tooth.rotation.set(-0.45, 0.4, 0.22);
    ridgeGroup.add(tooth);

    landmarksGroup.add(ridgeGroup);
    addGroundAO(rx, rz, 8.8 * scale, 5.4 * scale, rotY);
    registerObstacle(rx, rz, 3.0 * scale);
  }

  // Scorched alien meteor impact debris fields
  const meteors: Array<[number, number]> = [
    [38, -50],
    [60, -28],
    [78, -56],
    [48, -26],
  ];

  for (const [mx, mz] of meteors) {
    if (!isSafeLandmarkSpot(mx, mz, 2.2)) continue;
    const mGroup = new THREE.Group();
    mGroup.position.set(mx, 0, mz);

    // Scorched radial blast impact pit + ejecta rays
    const soot = new THREE.Mesh(blastDecalGeo, craterDecalMat);
    soot.position.y = 0.018;
    soot.scale.set(7.6, 1, 7.2);
    soot.rotation.y = (mx * 0.13 + mz * 0.07) % (Math.PI * 2);
    mGroup.add(soot);

    // Grounded biome-matched fractured slate impact lip (replaces oversized black ring)
    const rim = new THREE.Mesh(blastRimGeo, craterRimCrystalMat);
    rim.position.y = 0.0;
    rim.scale.set(3.45, 1.25, 3.2);
    rim.rotation.y = mx * 0.21;
    rim.receiveShadow = true;
    mGroup.add(rim);

    // Sculpted ejected basalt chunks around the meteor impact ridge
    for (let rk = 0; rk < 5; rk++) {
      const ra = (rk / 5) * Math.PI * 2 + mx * 0.11;
      const rd = 2.0 + (rk % 2) * 0.75;
      const chunk = new THREE.Mesh(ejectaRockGeo, rk % 2 === 0 ? craterRockMat : scorchedBasaltMat);
      chunk.position.set(Math.cos(ra) * rd, 0.16, Math.sin(ra) * rd);
      chunk.scale.set(1.6 + (rk % 3) * 0.55, 0.85 + (rk % 2) * 0.45, 1.35 + (rk % 2) * 0.4);
      chunk.rotation.set(0.3 * rk, ra, -0.25 * rk);
      chunk.castShadow = true;
      chunk.receiveShadow = true;
      mGroup.add(chunk);
    }

    // Half-buried fractured angular meteoric monolith with glowing turquoise crystal fissures
    const meteor = new THREE.Mesh(fracturedMeteorGeo, scorchedBasaltMat);
    meteor.position.y = -0.05;
    meteor.scale.set(1.55, 1.38, 1.42);
    meteor.rotation.set(0.06, (mx * 0.37 + mz * 0.19) % (Math.PI * 2), -0.08);
    meteor.castShadow = true;
    meteor.receiveShadow = true;
    mGroup.add(meteor);

    for (let v = 0; v < 3; v++) {
      const va = (v / 3) * Math.PI * 2 + 0.4;
      const vein = new THREE.Mesh(crystalUnitGeo, aetherCrystalMat);
      vein.position.set(Math.cos(va) * 0.85, 1.15, Math.sin(va) * 0.85);
      vein.scale.set(0.28, 0.35, 0.28);
      vein.rotation.set(Math.sin(va) * 0.8, va, -Math.cos(va) * 0.8);
      mGroup.add(vein);
    }

    landmarksGroup.add(mGroup);
    registerObstacle(mx, mz, 2.1);
  }

  // ==========================================================================
  // 4C. SUNKEN RELAY (SW: -X, +Z) — Parabolic Radar, Lattice Towers, Blast Doors
  // ==========================================================================

  // True curved parabolic reflector profile via LatheGeometry
  const dishCurvePoints: THREE.Vector2[] = [];
  for (let i = 0; i <= 10; i++) {
    const t = i / 10;
    const rad = 0.4 + t * 4.3;
    const y = t * t * 1.85;
    dishCurvePoints.push(new THREE.Vector2(rad, y));
  }
  const parabolicDishGeo = new THREE.LatheGeometry(dishCurvePoints, 20);

  const buildParabolicDish = (x: number, z: number, scale: number, sweepSpeed: number): void => {
    if (!isSafeLandmarkSpot(x, z, 3.6 * scale)) return;
    const dishRoot = new THREE.Group();
    dishRoot.position.set(x, 0, z);

    // Octagonal reinforced concrete bunker turret base
    const basePlinth = new THREE.Mesh(
      new THREE.CylinderGeometry(3.4 * scale, 4.15 * scale, 1.65 * scale, 8),
      ruinedConcreteMat
    );
    basePlinth.position.y = 0.82 * scale;
    basePlinth.castShadow = true;
    basePlinth.receiveShadow = true;
    dishRoot.add(basePlinth);

    // Bunker armored access collar & warning stripe ring
    const collar = new THREE.Mesh(
      new THREE.CylinderGeometry(2.65 * scale, 2.95 * scale, 0.55 * scale, 12),
      bunkerDoorMat
    );
    collar.position.y = 1.82 * scale;
    collar.castShadow = true;
    dishRoot.add(collar);

    // Side armored generator vent box
    const genBox = new THREE.Mesh(
      new THREE.BoxGeometry(1.6 * scale, 1.15 * scale, 1.3 * scale),
      relaySteelMat
    );
    genBox.position.set(2.95 * scale, 0.65 * scale, 0);
    genBox.castShadow = true;
    dishRoot.add(genBox);

    // Rotating azimuth turret
    const azimuthPivot = new THREE.Group();
    azimuthPivot.position.y = 2.1 * scale;
    dishRoot.add(azimuthPivot);

    const turntable = new THREE.Mesh(
      new THREE.CylinderGeometry(2.1 * scale, 2.35 * scale, 0.55 * scale, 12),
      darkIronMat
    );
    turntable.position.y = 0.25 * scale;
    azimuthPivot.add(turntable);

    // Twin heavy elevation yoke arms
    for (const side of [-1, 1]) {
      const arm = new THREE.Mesh(
        new THREE.BoxGeometry(0.62 * scale, 2.55 * scale, 1.35 * scale),
        relaySteelMat
      );
      arm.position.set(side * 1.45 * scale, 1.45 * scale, 0);
      arm.castShadow = true;
      azimuthPivot.add(arm);
    }

    const crossAxle = new THREE.Mesh(
      new THREE.CylinderGeometry(0.38 * scale, 0.38 * scale, 3.6 * scale, 10),
      darkIronMat
    );
    crossAxle.rotation.z = Math.PI / 2;
    crossAxle.position.y = 2.45 * scale;
    azimuthPivot.add(crossAxle);

    // Tilted multi-ribbed parabolic dish assembly
    const elevationPivot = new THREE.Group();
    elevationPivot.position.set(0, 2.45 * scale, 0);
    elevationPivot.rotation.x = -0.66;
    azimuthPivot.add(elevationPivot);

    // Parabolic curved reflector bowl
    const bowl = new THREE.Mesh(parabolicDishGeo, relayDishBowlMat);
    bowl.scale.setScalar(scale);
    bowl.castShadow = true;
    bowl.receiveShadow = true;
    elevationPivot.add(bowl);

    // Outer segmented steel collector rim ring
    const rimRing = new THREE.Mesh(
      new THREE.TorusGeometry(4.7 * scale, 0.16 * scale, 8, 24),
      darkIronMat
    );
    rimRing.rotation.x = Math.PI / 2;
    rimRing.position.y = 1.85 * scale;
    elevationPivot.add(rimRing);

    // 8 structural radial steel ribs across the dish interior & exterior
    for (let r = 0; r < 8; r++) {
      const ra = (r / 8) * Math.PI * 2;
      const rib = new THREE.Mesh(
        new THREE.BoxGeometry(0.14 * scale, 0.24 * scale, 4.45 * scale),
        darkIronMat
      );
      rib.position.set(Math.sin(ra) * 2.45 * scale, 0.92 * scale, Math.cos(ra) * 2.45 * scale);
      rib.rotation.y = ra;
      rib.rotation.x = -0.38;
      elevationPivot.add(rib);
    }

    // Rear structural counterweight truss ring
    const backRing = new THREE.Mesh(
      new THREE.CylinderGeometry(1.75 * scale, 1.35 * scale, 0.72 * scale, 12),
      bastionArmorMat
    );
    backRing.position.y = -0.25 * scale;
    elevationPivot.add(backRing);

    // 4 feed-horn quadripod struts converging on glowing cyan focal receiver
    for (let s = 0; s < 4; s++) {
      const sa = (s / 4) * Math.PI * 2 + Math.PI / 4;
      const strut = new THREE.Mesh(
        new THREE.CylinderGeometry(0.08 * scale, 0.11 * scale, 4.55 * scale, 6),
        darkIronMat
      );
      strut.position.set(Math.cos(sa) * 1.48 * scale, 2.42 * scale, Math.sin(sa) * 1.48 * scale);
      strut.rotation.set(Math.sin(sa) * 0.44, 0, -Math.cos(sa) * 0.44);
      elevationPivot.add(strut);
    }

    const receiverHousing = new THREE.Mesh(
      new THREE.CylinderGeometry(0.42 * scale, 0.55 * scale, 0.9 * scale, 8),
      darkIronMat
    );
    receiverHousing.position.y = 4.15 * scale;
    elevationPivot.add(receiverHousing);

    const receiverCore = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.45 * scale, 0),
      cyanConduitMat
    );
    receiverCore.position.y = 4.65 * scale;
    elevationPivot.add(receiverCore);

    // Faint volumetric cyan telemetry scan beam shooting skyward from the dish focal point
    const scanBeamGeo = new THREE.CylinderGeometry(0.95 * scale, 0.28 * scale, 11.5 * scale, 12, 1, true);
    const scanBeamMat = createVolumetricBeamMaterial('#38bdf8', 0.18);
    const scanBeam = new THREE.Mesh(scanBeamGeo, scanBeamMat);
    scanBeam.position.y = 10.2 * scale;
    elevationPivot.add(scanBeam);
    animatedBeams.push({ mat: scanBeamMat, baseOpacity: 0.12, nightBoost: 0.22 });

    rotatingDishes.push({
      azimuthPivot,
      elevationPivot,
      speed: sweepSpeed,
      baseYaw: x * 0.04,
      basePitch: -0.66,
      phase: z * 0.05,
    });

    landmarksGroup.add(dishRoot);
    addGroundAO(x, z, 9.6 * scale, 9.6 * scale, 0);
    registerObstacle(x, z, 3.6 * scale);
  };

  buildParabolicDish(-54, 34, 1.25, 0.20);
  buildParabolicDish(-28, 64, 0.95, -0.28);

  // Heavy Lattice Steel Antenna Towers with diagonal X-bracing & blinking red aviation beacons
  const commsTowers: Array<[number, number, number]> = [
    [-34, 24, 0.42],
    [-72, 34, -0.58],
    [-48, 74, 0.95],
    [-22, 46, -0.22],
  ];

  const latticeLegGeo = new THREE.CylinderGeometry(0.09, 0.16, 12.8, 6);
  const latticeDiagGeo = new THREE.BoxGeometry(0.09, 3.55, 0.09);

  for (let tIdx = 0; tIdx < commsTowers.length; tIdx++) {
    const [tx, tz, rotY] = commsTowers[tIdx];
    if (!isSafeLandmarkSpot(tx, tz, 2.2)) continue;

    const tGroup = new THREE.Group();
    tGroup.position.set(tx, 0, tz);
    tGroup.rotation.y = rotY;

    // Reinforced bunker pad + electrical control cabinet
    const pad = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.72, 3.8), ruinedConcreteMat);
    pad.position.y = 0.36;
    pad.castShadow = true;
    pad.receiveShadow = true;
    tGroup.add(pad);

    const cabinet = new THREE.Mesh(new THREE.BoxGeometry(1.1, 1.35, 0.8), relaySteelMat);
    cabinet.position.set(1.25, 1.35, 0);
    cabinet.castShadow = true;
    tGroup.add(cabinet);

    // 4 tapered steel lattice corner legs
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const leg = new THREE.Mesh(latticeLegGeo, darkIronMat);
        leg.position.set(sx * 0.88, 6.7, sz * 0.88);
        leg.rotation.set(sz * 0.078, 0, -sx * 0.078);
        leg.castShadow = true;
        tGroup.add(leg);
      }
    }

    // 3 tiers of horizontal catwalk frames + diagonal X-brace steel lattice struts
    const tierHeights = [2.6, 5.8, 9.0, 12.0];
    for (let tier = 0; tier < tierHeights.length; tier++) {
      const h = tierHeights[tier];
      const w = 2.65 - tier * 0.42;
      const platform = new THREE.Mesh(new THREE.BoxGeometry(w, 0.16, w), relaySteelMat);
      platform.position.y = h;
      tGroup.add(platform);

      if (tier < tierHeights.length - 1) {
        const midY = (h + tierHeights[tier + 1]) * 0.5;
        const halfW = w * 0.42;
        for (const face of [-1, 1]) {
          // Front/back X braces
          for (const dir of [-1, 1]) {
            const strutZ = new THREE.Mesh(latticeDiagGeo, darkIronMat);
            strutZ.position.set(0, midY, face * halfW);
            strutZ.rotation.z = dir * 0.54;
            tGroup.add(strutZ);

            const strutX = new THREE.Mesh(latticeDiagGeo, darkIronMat);
            strutX.position.set(face * halfW, midY, 0);
            strutX.rotation.x = dir * 0.54;
            tGroup.add(strutX);
          }
        }
      }
    }

    // Side microwave relay drums mounted near top tier
    for (const side of [-1, 1]) {
      const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.55, 0.45, 10), relaySteelMat);
      drum.rotation.z = Math.PI / 2;
      drum.position.set(side * 1.05, 10.6, 0);
      tGroup.add(drum);
    }

    // Upper dipole mast + blinking red aviation warning beacon & bloom sprite
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.11, 3.8, 6), darkIronMat);
    mast.position.y = 14.0;
    tGroup.add(mast);

    const crossbar = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.08, 0.08), darkIronMat);
    crossbar.position.y = 14.4;
    tGroup.add(crossbar);

    const warnOrb = new THREE.Mesh(new THREE.SphereGeometry(0.32, 10, 10), aviationRedMat);
    warnOrb.position.y = 16.0;
    tGroup.add(warnOrb);

    const redHaloMat = new THREE.SpriteMaterial({
      map: glowTex,
      color: '#ef4444',
      transparent: true,
      opacity: 0.65,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const redHalo = new THREE.Sprite(redHaloMat);
    redHalo.position.y = 16.0;
    redHalo.scale.set(3.6, 3.6, 1);
    tGroup.add(redHalo);
    pulsingSprites.push({
      mat: redHaloMat,
      baseOpacity: 0.42,
      nightBoost: 0.55,
      speed: 2.8,
      phase: 0.2,
      mode: 'strobe',
    });

    landmarksGroup.add(tGroup);
    addGroundAO(tx, tz, 6.2, 6.2, rotY);
    registerObstacle(tx, tz, 2.0);
  }

  // Half-buried reinforced blast door bunkers emerging from the desert sand
  const bunkers: Array<[number, number, number]> = [
    [-58, 70, -0.82],
    [-76, 48, 0.25],
    [-36, 54, 0.58],
    [-50, 20, -0.35],
  ];

  for (const [bx, bz, rotY] of bunkers) {
    if (!isSafeLandmarkSpot(bx, bz, 2.8)) continue;
    const bGroup = new THREE.Group();
    bGroup.position.set(bx, 0, bz);
    bGroup.rotation.y = rotY;

    // Angled heavy ferro-concrete bunker bulkhead buried into the wasteland
    const bulkhead = new THREE.Mesh(new THREE.BoxGeometry(5.6, 2.3, 4.4), ruinedConcreteMat);
    bulkhead.position.set(0, 0.85, 0);
    bulkhead.rotation.x = 0.22;
    bulkhead.castShadow = true;
    bulkhead.receiveShadow = true;
    bGroup.add(bulkhead);

    // Armored overhanging concrete blast brow
    const brow = new THREE.Mesh(new THREE.BoxGeometry(6.0, 0.55, 1.3), ruinedConcreteMat);
    brow.position.set(0, 2.05, 1.85);
    brow.rotation.x = 0.22;
    brow.castShadow = true;
    bGroup.add(brow);

    // Recessed dual-leaf heavy steel blast doors with hydraulic rams
    for (const side of [-1, 1]) {
      const leaf = new THREE.Mesh(new THREE.BoxGeometry(1.85, 1.7, 0.32), bunkerDoorMat);
      leaf.position.set(side * 1.02, 0.82, 2.15);
      leaf.rotation.x = 0.22;
      leaf.castShadow = true;
      bGroup.add(leaf);

      const piston = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 1.35, 6), darkIronMat);
      piston.position.set(side * 2.15, 1.15, 2.05);
      piston.rotation.z = side * 0.25;
      bGroup.add(piston);
    }

    // Glowing status beacon strip above blast door
    const statusStrip = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.14, 0.14), amberBeaconMat);
    statusStrip.position.set(0, 1.78, 2.28);
    bGroup.add(statusStrip);

    // Twin armored exhaust vent cowls atop the buried roof
    for (const vx of [-1.45, 1.45]) {
      const vent = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.52, 1.45, 8), darkIronMat);
      vent.position.set(vx, 2.15, -0.75);
      vent.castShadow = true;
      bGroup.add(vent);
    }

    landmarksGroup.add(bGroup);
    addGroundAO(bx, bz, 8.2, 7.0, rotY);
    registerObstacle(bx, bz, 2.75);
  }

  // ==========================================================================
  // 4D. OBSIDIAN RIFT (SE: +X, +Z) — Basalt Spires, GLSL Lava-Violet Fissures
  // ==========================================================================
  const monoliths: Array<[number, number, number, number]> = [
    [34, 24, 0.42, 1.15],
    [58, 28, -0.48, 1.4],
    [30, 56, 1.12, 1.3],
    [62, 48, -0.22, 1.55],
    [46, 72, 0.72, 1.35],
    [76, 36, -0.78, 1.35],
    [24, 42, -0.55, 1.1],
  ];

  const obsidianSpireGeo = createCrystalSpireGeometry(1.45, 5.8, 2.5);

  for (const [mx, mz, rotY, scale] of monoliths) {
    if (!isSafeLandmarkSpot(mx, mz, 2.5 * scale)) continue;
    const monoGroup = new THREE.Group();
    monoGroup.position.set(mx, 0, mz);
    monoGroup.rotation.y = rotY;

    // Grounded terraced volcanic basalt bedrock shelf (replaces raw dodecahedron)
    const shelf = new THREE.Mesh(rockCradleGeo, scorchedBasaltMat);
    shelf.scale.set(2.05 * scale, 1.25 * scale, 1.85 * scale);
    shelf.position.y = 0.0;
    shelf.castShadow = true;
    shelf.receiveShadow = true;
    monoGroup.add(shelf);

    // Primary towering leaning obsidian monolith spire
    const mainSpire = new THREE.Mesh(obsidianSpireGeo, obsidianGlassMat);
    mainSpire.scale.set(1.0 * scale, 1.15 * scale, 0.88 * scale);
    mainSpire.position.y = 0.1 * scale;
    mainSpire.rotation.set(0.08, 0.3, 0.22);
    mainSpire.castShadow = true;
    mainSpire.receiveShadow = true;
    monoGroup.add(mainSpire);

    // Jagged secondary flanking basalt blade leaning opposite
    const sideSpire = new THREE.Mesh(obsidianSpireGeo, obsidianGlassMat);
    sideSpire.scale.set(0.62 * scale, 0.68 * scale, 0.58 * scale);
    sideSpire.position.set(1.25 * scale, 0.05 * scale, 0.62 * scale);
    sideSpire.rotation.set(0.14, 1.1, -0.32);
    sideSpire.castShadow = true;
    monoGroup.add(sideSpire);

    // Third low obsidian fin
    const finSpire = new THREE.Mesh(obsidianSpireGeo, scorchedBasaltMat);
    finSpire.scale.set(0.45 * scale, 0.44 * scale, 0.42 * scale);
    finSpire.position.set(-1.1 * scale, 0, -0.55 * scale);
    finSpire.rotation.set(-0.26, -0.5, 0.38);
    monoGroup.add(finSpire);

    // Glowing violet & magenta crystalline veins sliced into the obsidian face
    const veinMain = new THREE.Mesh(
      new THREE.BoxGeometry(0.24 * scale, 5.4 * scale, 0.26 * scale),
      riftVioletVeinMat
    );
    veinMain.position.set(-0.72 * scale, 3.6 * scale, 0.68 * scale);
    veinMain.rotation.set(0.08, 0.3, 0.22);
    monoGroup.add(veinMain);

    const veinBranch = new THREE.Mesh(
      new THREE.BoxGeometry(0.16 * scale, 3.2 * scale, 0.18 * scale),
      riftMagentaVeinMat
    );
    veinBranch.position.set(0.88 * scale, 2.2 * scale, 0.52 * scale);
    veinBranch.rotation.set(0.12, 0.8, -0.32);
    monoGroup.add(veinBranch);

    landmarksGroup.add(monoGroup);
    addGroundAO(mx, mz, 6.4 * scale, 5.8 * scale, rotY);
    registerObstacle(mx, mz, 2.35 * scale);
  }

  // Animated GLSL Lava-Violet Ground Fissures (flush non-blocking ground rifts!)
  const fissures: Array<[number, number, number, number, number, string]> = [
    [40, 32, 0.55, 14.5, 3.4, '#a855f7'],
    [60, 38, -0.45, 16.5, 3.8, '#a855f7'],
    [38, 60, 1.15, 15.0, 3.5, '#c026d3'],
    [72, 74, 0.78, 15.5, 3.6, '#a855f7'],
    [28, 36, -0.82, 11.5, 2.9, '#c026d3'],
    [54, 58, 0.28, 13.5, 3.2, '#a855f7'],
  ];

  const fissureCenters: Array<{ x: number; z: number; rotY: number; len: number }> = [];

  for (let i = 0; i < fissures.length; i++) {
    const [fx, fz, rotY, length, width, hex] = fissures[i];
    fissureCenters.push({ x: fx, z: fz, rotY, len: length });

    const fisGroup = new THREE.Group();
    fisGroup.position.set(fx, 0.025, fz);
    fisGroup.rotation.y = rotY;

    // Charred scorched volcanic apron framing the fissure
    const apron = new THREE.Mesh(blastDecalGeo, scorchDecalMat);
    apron.scale.set(length * 1.18, 1, width * 2.0);
    fisGroup.add(apron);

    // Primary animated GLSL fissure plane
    const fissureMat = createGroundFissureMaterial(hex);
    const fissureGeo = new THREE.PlaneGeometry(length, width);
    fissureGeo.rotateX(-Math.PI / 2);
    const fissureMesh = new THREE.Mesh(fissureGeo, fissureMat);
    fissureMesh.position.y = 0.022;
    fissureMesh.renderOrder = 1;
    fisGroup.add(fissureMesh);
    animatedFissures.push({ mat: fissureMat, baseIntensity: 1.65, nightBoost: 1.15 });

    // Branching secondary offshoot crack for organic tectonic depth
    if (i % 2 === 0) {
      const branchMat = createGroundFissureMaterial('#d946ef');
      const branchGeo = new THREE.PlaneGeometry(length * 0.56, width * 0.72);
      branchGeo.rotateX(-Math.PI / 2);
      const branchMesh = new THREE.Mesh(branchGeo, branchMat);
      branchMesh.position.set(length * 0.14, 0.024, width * 0.42);
      branchMesh.rotation.y = 0.58;
      branchMesh.renderOrder = 1;
      fisGroup.add(branchMesh);
      animatedFissures.push({ mat: branchMat, baseIntensity: 1.45, nightBoost: 1.05 });
    }

    // Soft additive violet glow aura hovering over the fissure
    const auraMat = new THREE.SpriteMaterial({
      map: glowTex,
      color: hex,
      transparent: true,
      opacity: 0.34,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const aura = new THREE.Sprite(auraMat);
    aura.scale.set(length * 0.95, 5.8, 1);
    aura.position.y = 0.85;
    fisGroup.add(aura);
    pulsingSprites.push({
      mat: auraMat,
      baseOpacity: 0.24,
      nightBoost: 0.38,
      speed: 2.2,
      phase: i * 1.1,
    });

    landmarksGroup.add(fisGroup);
  }

  // ==========================================================================
  // 5. SURROUNDING STRATIFIED DESERT MESAS & BASALT CRAG SKYLINE (Outside ±90m)
  // ==========================================================================
  const canyonGroup = new THREE.Group();
  canyonGroup.name = 'CanyonPerimeter';
  group.add(canyonGroup);

  const rngCanyon = createSeededRng(99317);
  const mesaMat = new THREE.MeshStandardMaterial({
    color: '#ffffff',
    vertexColors: true,
    map: wastelandPBR.map,
    bumpMap: wastelandPBR.bumpMap,
    bumpScale: 0.54,
    roughnessMap: wastelandPBR.roughnessMap,
    roughness: 0.95,
    metalness: 0.04,
    flatShading: true,
  });

  // Layer 5A: 56 Wide Flat-Topped Stratified Sedimentary Mesas framing the canyon horizon (+1 Draw Call)
  const mesaCount = 56;
  const mesaGeo = createStratifiedMesaGeometry(99317, 'mesa');
  const mesaInstanced = new THREE.InstancedMesh(mesaGeo, mesaMat, mesaCount);
  mesaInstanced.name = 'CanyonMesaButtresses';

  // Layer 5B: 28 Elevated Distant Wind-Sheared Stratified Basalt Crag Buttes (+1 Draw Call)
  const cragCount = 28;
  const cragGeo = createStratifiedMesaGeometry(124819, 'crag');
  const cragInstanced = new THREE.InstancedMesh(cragGeo, mesaMat, cragCount);
  cragInstanced.name = 'CanyonSkylineCrags';

  const mesaCol = new THREE.Color();
  const setBiomeMesaTint = (rx: number, rz: number, rngVal: number): void => {
    // Rich sunlit terracotta/ochre harmonized with vertex-colored dark basalt lower cliffs
    if (rx < 0 && rz < 0) mesaCol.set('#b87450'); // NW Ashen Flats burnt sienna
    else if (rx >= 0 && rz < 0) mesaCol.set('#9e7c6c'); // NE Crystal Crater sunlit canyon terracotta-slate
    else if (rx < 0 && rz >= 0) mesaCol.set('#a88464'); // SW Sunken Relay ochre sandstone
    else mesaCol.set('#7a586a'); // SE Obsidian Rift volcanic basalt-umber
    mesaCol.multiplyScalar(0.86 + rngVal * 0.28);
  };

  let mIdx = 0;
  for (let side = 0; side < 4; side++) {
    for (let k = 0; k < 14 && mIdx < mesaCount; k++) {
      const offset = -98 + (k / 13) * 196 + (rngCanyon() - 0.5) * 6.5;
      const dist = halfArena + 6.5 + rngCanyon() * 12.5;
      let rx = 0;
      let rz = 0;
      if (side === 0) {
        rx = offset;
        rz = -dist;
      } else if (side === 1) {
        rx = offset;
        rz = dist;
      } else if (side === 2) {
        rx = dist;
        rz = offset;
      } else {
        rx = -dist;
        rz = offset;
      }

      // Broad flat-topped desert mesa proportions, firmly grounded below y=0 with level horizontal strata
      const wX = 7.2 + rngCanyon() * 6.8;
      const wZ = 5.8 + rngCanyon() * 5.2;
      const h = 11.0 + rngCanyon() * 11.5;
      const baseYaw = side < 2 ? (rngCanyon() - 0.5) * 0.7 : Math.PI * 0.5 + (rngCanyon() - 0.5) * 0.7;
      dummy.position.set(rx, -1.2 + rngCanyon() * 1.4, rz);
      dummy.rotation.set(
        (rngCanyon() - 0.5) * 0.05,
        baseYaw,
        (rngCanyon() - 0.5) * 0.05
      );
      dummy.scale.set(wX, h, wZ);
      dummy.updateMatrix();
      mesaInstanced.setMatrixAt(mIdx, dummy.matrix);

      setBiomeMesaTint(rx, rz, rngCanyon());
      mesaInstanced.setColorAt(mIdx, mesaCol);
      mIdx++;
    }
  }
  mesaInstanced.count = mIdx;
  mesaInstanced.instanceMatrix.needsUpdate = true;
  if (mesaInstanced.instanceColor) mesaInstanced.instanceColor.needsUpdate = true;
  canyonGroup.add(mesaInstanced);

  let cIdx = 0;
  for (let side = 0; side < 4; side++) {
    for (let k = 0; k < 7 && cIdx < cragCount; k++) {
      const offset = -90 + ((k + 0.5) / 7) * 180 + (rngCanyon() - 0.5) * 9.0;
      const dist = halfArena + 15.0 + rngCanyon() * 11.5;
      let rx = 0;
      let rz = 0;
      if (side === 0) {
        rx = offset;
        rz = -dist;
      } else if (side === 1) {
        rx = offset;
        rz = dist;
      } else if (side === 2) {
        rx = dist;
        rz = offset;
      } else {
        rx = -dist;
        rz = offset;
      }

      // Dramatic taller second-tier wind-sheared basalt buttes framing the dusk horizon
      const wX = 6.2 + rngCanyon() * 5.4;
      const wZ = 5.0 + rngCanyon() * 4.4;
      const h = 16.5 + rngCanyon() * 12.0;
      const baseYaw = side < 2 ? (rngCanyon() - 0.5) * 0.9 : Math.PI * 0.5 + (rngCanyon() - 0.5) * 0.9;
      dummy.position.set(rx, -0.8 + rngCanyon() * 1.8, rz);
      dummy.rotation.set(
        (rngCanyon() - 0.5) * 0.04,
        baseYaw,
        (rngCanyon() - 0.5) * 0.04
      );
      dummy.scale.set(wX, h, wZ);
      dummy.updateMatrix();
      cragInstanced.setMatrixAt(cIdx, dummy.matrix);

      setBiomeMesaTint(rx, rz, rngCanyon());
      // Slightly deeper atmospheric silhouette contrast on the distant second mountain tier
      mesaCol.multiplyScalar(0.92);
      cragInstanced.setColorAt(cIdx, mesaCol);
      cIdx++;
    }
  }
  cragInstanced.count = cIdx;
  cragInstanced.instanceMatrix.needsUpdate = true;
  if (cragInstanced.instanceColor) cragInstanced.instanceColor.needsUpdate = true;
  canyonGroup.add(cragInstanced);

  // ==========================================================================
  // 6. ATMOSPHERIC DEPTH: DRIFTING DUST/EMBER MOTES + RISING RIFT MOTES
  // ==========================================================================
  const dustCount = 380;
  const dustPositions = new Float32Array(dustCount * 3);
  const dustColors = new Float32Array(dustCount * 3);
  const dustBaseY = new Float32Array(dustCount);
  const dustSpeeds = new Float32Array(dustCount);
  const dustPhases = new Float32Array(dustCount);
  const rngDust = createSeededRng(424242);
  const moteCol = new THREE.Color();

  for (let i = 0; i < dustCount; i++) {
    const px = (rngDust() - 0.5) * (halfArena * 2 - 6);
    const py = 0.6 + rngDust() * 13.5;
    const pz = (rngDust() - 0.5) * (halfArena * 2 - 6);
    dustPositions[i * 3] = px;
    dustPositions[i * 3 + 1] = py;
    dustPositions[i * 3 + 2] = pz;
    dustBaseY[i] = py;
    dustSpeeds[i] = 0.85 + rngDust() * 1.95;
    dustPhases[i] = rngDust() * Math.PI * 2;

    // Subtle biome-aware ember & dust tinting
    if (px >= 0 && pz < 0) moteCol.set('#a5f3fc'); // Crystal Crater cyan flecks
    else if (px >= 0 && pz >= 0) moteCol.set('#e879f9'); // Obsidian Rift violet embers
    else if (px < 0 && pz < 0) moteCol.set('#fdba74'); // Ashen Flats warm ash embers
    else moteCol.set('#fde68a'); // Sunlit dusty ochre motes

    dustColors[i * 3] = moteCol.r;
    dustColors[i * 3 + 1] = moteCol.g;
    dustColors[i * 3 + 2] = moteCol.b;
  }

  const dustGeo = new THREE.BufferGeometry();
  dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPositions, 3));
  dustGeo.setAttribute('color', new THREE.BufferAttribute(dustColors, 3));
  const dustMat = new THREE.PointsMaterial({
    map: glowTex,
    vertexColors: true,
    color: '#ffe4c4',
    size: 0.78,
    transparent: true,
    opacity: 0.46,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    sizeAttenuation: true,
  });

  const dustPoints = new THREE.Points(dustGeo, dustMat);
  dustPoints.name = 'AtmosphericDustMotes';
  group.add(dustPoints);

  const dayDustTint = new THREE.Color('#ffe4c4');
  const nightDustTint = new THREE.Color('#93c5fd');

  // Dedicated Outpost Perimeter Sunlit Dust & Warm Ember Motes (atmospheric depth around Title & Outpost Citadel)
  const outpostMoteCount = 160;
  const outpostPositions = new Float32Array(outpostMoteCount * 3);
  const outpostColors = new Float32Array(outpostMoteCount * 3);
  const outpostAngle = new Float32Array(outpostMoteCount);
  const outpostRadius = new Float32Array(outpostMoteCount);
  const outpostDrift = new Float32Array(outpostMoteCount);
  const outpostPhase = new Float32Array(outpostMoteCount);
  const rngOutpostMotes = createSeededRng(77031);

  for (let i = 0; i < outpostMoteCount; i++) {
    const a = rngOutpostMotes() * Math.PI * 2;
    const rad = 5.5 + Math.sqrt(rngOutpostMotes()) * 31.5; // r = 5.5m..37m around Outpost & Ark Beacon
    const py = 0.65 + rngOutpostMotes() * 9.8;
    outpostAngle[i] = a;
    outpostRadius[i] = rad;
    outpostDrift[i] = 0.045 + rngOutpostMotes() * 0.075;
    outpostPhase[i] = rngOutpostMotes() * Math.PI * 2;

    outpostPositions[i * 3] = Math.cos(a) * rad;
    outpostPositions[i * 3 + 1] = py;
    outpostPositions[i * 3 + 2] = Math.sin(a) * rad;

    // Warm sunlit apricot-gold dust & subtle glowing ash embers (with occasional soft beacon-cyan glint)
    const tintRoll = rngOutpostMotes();
    if (tintRoll < 0.56) moteCol.set('#ffd9a8');
    else if (tintRoll < 0.88) moteCol.set('#fb923c');
    else moteCol.set('#bae6fd');

    outpostColors[i * 3] = moteCol.r;
    outpostColors[i * 3 + 1] = moteCol.g;
    outpostColors[i * 3 + 2] = moteCol.b;
  }

  const outpostMoteGeo = new THREE.BufferGeometry();
  outpostMoteGeo.setAttribute('position', new THREE.BufferAttribute(outpostPositions, 3));
  outpostMoteGeo.setAttribute('color', new THREE.BufferAttribute(outpostColors, 3));
  const outpostMoteMat = new THREE.PointsMaterial({
    map: glowTex,
    vertexColors: true,
    color: '#ffe6c7',
    size: 0.44,
    transparent: true,
    opacity: 0.42,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    sizeAttenuation: true,
  });
  const outpostMotes = new THREE.Points(outpostMoteGeo, outpostMoteMat);
  outpostMotes.name = 'OutpostPerimeterDustEmbers';
  group.add(outpostMotes);

  const dayOutpostMoteTint = new THREE.Color('#ffe8ca');
  const nightOutpostMoteTint = new THREE.Color('#cbd5e1');

  // Dedicated Rising Violet Rift Motes hovering & drifting upward above Obsidian Rift fissures
  const riftMoteCount = 150;
  const riftPositions = new Float32Array(riftMoteCount * 3);
  const riftColors = new Float32Array(riftMoteCount * 3);
  const riftOrigins = new Float32Array(riftMoteCount * 2);
  const riftRiseSpeed = new Float32Array(riftMoteCount);
  const riftPhase = new Float32Array(riftMoteCount);
  const riftMaxH = new Float32Array(riftMoteCount);
  const rngRift = createSeededRng(51903);

  for (let i = 0; i < riftMoteCount; i++) {
    const f = fissureCenters[i % fissureCenters.length];
    const along = (rngRift() - 0.5) * f.len * 0.9;
    const across = (rngRift() - 0.5) * 2.2;
    const cosR = Math.cos(-f.rotY);
    const sinR = Math.sin(-f.rotY);
    const ox = f.x + along * cosR - across * sinR;
    const oz = f.z + along * sinR + across * cosR;
    const maxH = 5.5 + rngRift() * 6.5;
    const startY = rngRift() * maxH;

    riftOrigins[i * 2] = ox;
    riftOrigins[i * 2 + 1] = oz;
    riftPositions[i * 3] = ox;
    riftPositions[i * 3 + 1] = startY;
    riftPositions[i * 3 + 2] = oz;
    riftRiseSpeed[i] = 1.1 + rngRift() * 1.85;
    riftPhase[i] = rngRift() * Math.PI * 2;
    riftMaxH[i] = maxH;

    moteCol.set(i % 3 === 0 ? '#f0abfc' : i % 3 === 1 ? '#a855f7' : '#f43f5e');
    riftColors[i * 3] = moteCol.r;
    riftColors[i * 3 + 1] = moteCol.g;
    riftColors[i * 3 + 2] = moteCol.b;
  }

  const riftGeo = new THREE.BufferGeometry();
  riftGeo.setAttribute('position', new THREE.BufferAttribute(riftPositions, 3));
  riftGeo.setAttribute('color', new THREE.BufferAttribute(riftColors, 3));
  const riftMotesMat = new THREE.PointsMaterial({
    map: glowTex,
    vertexColors: true,
    size: 0.95,
    transparent: true,
    opacity: 0.68,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    sizeAttenuation: true,
  });
  const riftMotes = new THREE.Points(riftGeo, riftMotesMat);
  riftMotes.name = 'ObsidianRiftMotes';
  group.add(riftMotes);

  // Grounded dark radial contact AO skirt decals beneath all rock outcrops, ruins & landmarks (+1 Draw Call)
  if (groundAODecals.length > 0) {
    const aoGeo = new THREE.PlaneGeometry(1, 1);
    aoGeo.rotateX(-Math.PI / 2);
    const aoMat = new THREE.MeshBasicMaterial({
      map: groundAOTex,
      color: '#140e0b',
      transparent: true,
      opacity: 0.56,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    });
    const aoInstanced = new THREE.InstancedMesh(aoGeo, aoMat, groundAODecals.length);
    aoInstanced.name = 'WastelandPropAOSkirts';
    aoInstanced.renderOrder = 1;
    aoInstanced.receiveShadow = false;
    aoInstanced.castShadow = false;

    for (let i = 0; i < groundAODecals.length; i++) {
      const d = groundAODecals[i];
      dummy.position.set(d.x, 0.021, d.z);
      dummy.rotation.set(0, d.rotY, 0);
      dummy.scale.set(d.sx, 1, d.sz);
      dummy.updateMatrix();
      aoInstanced.setMatrixAt(i, dummy.matrix);
    }
    aoInstanced.instanceMatrix.needsUpdate = true;
    groundDetailsGroup.add(aoInstanced);
  }

  // Batch all static terrain/citadel/prop meshes by material & shadow state (preserves rotatingDishes & pulsingMaterials)
  const envSkip: THREE.Object3D[] = [];
  for (const d of rotatingDishes) {
    envSkip.push(d.azimuthPivot, d.elevationPivot);
  }
  mergeStaticMeshesInGroup(group, {
    skip: envSkip,
    maxShadowCastRadius: 62,
  });

  // ==========================================================================
  // 7. ANIMATION UPDATE & CLEAN DISPOSAL
  // ==========================================================================
  const evalPulse = (time: number, speed: number, phase: number, mode?: 'sine' | 'flicker' | 'strobe'): number => {
    if (mode === 'strobe') {
      // Crisp aviation warning beacon double-blink duty cycle
      const cycle = (time * speed * 0.35 + phase) % 1.0;
      return cycle < 0.14 || (cycle > 0.22 && cycle < 0.32) ? 1.0 : 0.08;
    }
    if (mode === 'flicker') {
      const spark = Math.sin(time * 21.0 + phase) * Math.sin(time * 37.0 + phase * 1.7);
      const base = 0.5 + 0.5 * Math.sin(time * speed + phase);
      return spark > 0.62 ? 0.1 : 0.72 + 0.28 * base;
    }
    return 0.5 + 0.5 * Math.sin(time * speed + phase);
  };

  const update = (time: number, dt: number, nightFactor: number): void => {
    const night = Math.max(0, Math.min(1, nightFactor));

    // 1. Tactical GLSL Build Grid radar scan pulse & day/night legibility balance (subtle non-cluttering overlay)
    tacticalGridMat.uniforms.uTime.value = time;
    tacticalGridMat.uniforms.uOpacity.value = 0.36 - night * 0.08;

    // 2. Animated GLSL Obsidian Rift lava-violet ground fissures
    for (const f of animatedFissures) {
      f.mat.uniforms.uTime.value = time;
      f.mat.uniforms.uIntensity.value = f.baseIntensity + night * f.nightBoost;
    }

    // 3. Volumetric light cones & telemetry beams
    for (const b of animatedBeams) {
      b.mat.uniforms.uTime.value = time;
      let mod = 1.0;
      if (b.flickerPhase !== undefined) {
        mod = evalPulse(time, 6.5, b.flickerPhase, 'flicker');
      }
      b.mat.uniforms.uOpacity.value = (b.baseOpacity + night * b.nightBoost) * mod;
    }

    // 4. Slowly rotating Sunken Relay parabolic radar dishes
    for (const dish of rotatingDishes) {
      dish.azimuthPivot.rotation.y =
        dish.baseYaw + time * dish.speed + Math.sin(time * 0.35 + dish.phase) * 0.18;
      dish.elevationPivot.rotation.x =
        dish.basePitch + Math.sin(time * 0.45 + dish.phase) * 0.09;
    }

    // 5. Pulsing HDR emissive materials (beacons, crystals, veins, streetlamps, aviation lights)
    for (const entry of pulsingMaterials) {
      const pulse = evalPulse(time, entry.speed, entry.phase, entry.mode);
      const envelope = entry.mode === 'strobe' ? 0.18 + 1.15 * pulse : 0.62 + 0.58 * pulse;
      entry.mat.emissiveIntensity = (entry.baseEmissive + night * entry.nightBoost) * envelope;
    }

    // 6. Synced additive bloom halos
    for (const spr of pulsingSprites) {
      const pulse = evalPulse(time, spr.speed, spr.phase, spr.mode);
      const envelope = spr.mode === 'strobe' ? 0.12 + 1.1 * pulse : 0.68 + 0.48 * pulse;
      spr.mat.opacity = Math.min(1, (spr.baseOpacity + night * spr.nightBoost) * envelope);
    }

    // 7. Drifting atmospheric dust & ember motes
    const dustAttr = dustGeo.attributes.position as THREE.BufferAttribute;
    const dustArr = dustAttr.array as Float32Array;
    const bound = halfArena - 3;
    for (let i = 0; i < dustCount; i++) {
      let x = dustArr[i * 3] + dustSpeeds[i] * dt;
      let z = dustArr[i * 3 + 2] + dustSpeeds[i] * 0.42 * dt;
      if (x > bound) x = -bound;
      if (z > bound) z = -bound;
      dustArr[i * 3] = x;
      dustArr[i * 3 + 1] = dustBaseY[i] + Math.sin(time * 0.95 + dustPhases[i]) * 0.72;
      dustArr[i * 3 + 2] = z;
    }
    dustAttr.needsUpdate = true;

    dustMat.color.copy(dayDustTint).lerp(nightDustTint, night * 0.62);
    dustMat.opacity = 0.38 + night * 0.28;

    // 7B. Outpost Perimeter Sunlit Atmospheric Dust & Ember Motes (slow wind swirl + thermal lift)
    const outAttr = outpostMoteGeo.attributes.position as THREE.BufferAttribute;
    const outArr = outAttr.array as Float32Array;
    for (let i = 0; i < outpostMoteCount; i++) {
      outpostAngle[i] += outpostDrift[i] * dt * 0.35;
      const a = outpostAngle[i];
      const rad = outpostRadius[i] + Math.sin(time * 0.45 + outpostPhase[i]) * 1.15;
      let py = outArr[i * 3 + 1] + (0.14 + outpostDrift[i] * 1.6) * dt;
      if (py > 11.2) py = 0.55;
      outArr[i * 3] = Math.cos(a) * rad + Math.sin(time * 0.6 + outpostPhase[i]) * 0.45;
      outArr[i * 3 + 1] = py;
      outArr[i * 3 + 2] = Math.sin(a) * rad + Math.cos(time * 0.52 + outpostPhase[i]) * 0.45;
    }
    outAttr.needsUpdate = true;
    outpostMoteMat.color.copy(dayOutpostMoteTint).lerp(nightOutpostMoteTint, night * 0.5);
    outpostMoteMat.opacity = 0.36 + night * 0.24;

    // 8. Rising Obsidian Rift violet motes
    const riftAttr = riftGeo.attributes.position as THREE.BufferAttribute;
    const riftArr = riftAttr.array as Float32Array;
    for (let i = 0; i < riftMoteCount; i++) {
      let y = riftArr[i * 3 + 1] + riftRiseSpeed[i] * dt;
      if (y > riftMaxH[i]) y = 0.15;
      const sway = Math.sin(time * 1.8 + riftPhase[i] + y * 0.5) * 0.55;
      const swayZ = Math.cos(time * 1.45 + riftPhase[i] + y * 0.45) * 0.55;
      riftArr[i * 3] = riftOrigins[i * 2] + sway;
      riftArr[i * 3 + 1] = y;
      riftArr[i * 3 + 2] = riftOrigins[i * 2 + 1] + swayZ;
    }
    riftAttr.needsUpdate = true;
    riftMotesMat.opacity = 0.52 + night * 0.38;
  };

  const dispose = (): void => {
    const disposedGeos = new Set<THREE.BufferGeometry>();
    const disposedMats = new Set<THREE.Material>();

    group.traverse((obj) => {
      if (
        obj instanceof THREE.Mesh ||
        obj instanceof THREE.InstancedMesh ||
        obj instanceof THREE.LineSegments ||
        obj instanceof THREE.Points ||
        obj instanceof THREE.Sprite
      ) {
        if (obj.geometry && !disposedGeos.has(obj.geometry)) {
          obj.geometry.dispose();
          disposedGeos.add(obj.geometry);
        }
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        for (const m of mats) {
          if (m && !disposedMats.has(m)) {
            // Preserve globally cached procedural textures from textures.ts
            const texProps = ['map', 'bumpMap', 'roughnessMap', 'emissiveMap'] as const;
            for (const prop of texProps) {
              if (prop in m) {
                const tex = (m as unknown as Record<string, THREE.Texture | null>)[prop];
                if (tex && !cachedTextures.has(tex)) {
                  tex.dispose();
                }
              }
            }
            m.dispose();
            disposedMats.add(m);
          }
        }
      }
    });
  };

  return {
    group,
    obstacles,
    update,
    dispose,
  };
}
