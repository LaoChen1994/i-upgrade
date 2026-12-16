// ============================================================================
// LAST BEACON: ASHES OF TERRA (《最后信标：地球余烬》)
// Sculpted Biomechanical 3D Alien Enemies & Monumental Bosses (6 Regular + 3 Bosses)
// Zero External Assets — 100% Procedural Sculpted Geometries, PBR Chitin & GLSL Shaders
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

// ============================================================================
// Procedural Geometry & Shadow Cache (Shared Across Instances for 60 FPS)
// ============================================================================

const geoCache = new Map<string, THREE.BufferGeometry>();
let softShadowTex: THREE.CanvasTexture | null = null;

function cachedGeo(key: string, factory: () => THREE.BufferGeometry): THREE.BufferGeometry {
  const existing = geoCache.get(key);
  if (existing) return existing;
  const created = factory();
  geoCache.set(key, created);
  return created;
}

/** Soft radial dark shadow decal for flying enemies (zero hard circular edge) */
function getSoftGroundShadowTexture(): THREE.CanvasTexture {
  if (softShadowTex) return softShadowTex;
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const half = size * 0.5;
    const grad = ctx.createRadialGradient(half, half, 2, half, half, half);
    grad.addColorStop(0.0, 'rgba(6, 5, 10, 0.62)');
    grad.addColorStop(0.55, 'rgba(6, 5, 10, 0.32)');
    grad.addColorStop(0.85, 'rgba(6, 5, 10, 0.08)');
    grad.addColorStop(1.0, 'rgba(6, 5, 10, 0.0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  softShadowTex = tex;
  return tex;
}

// ============================================================================
// Organic-Biomechanical Sculpting Geometry Builders
// ============================================================================

/**
 * Creates a smooth organic LatheGeometry from [radius, y] profile points.
 * Supports optional non-uniform axis scaling before baking normals.
 */
function createLatheProfile(
  profile: Array<[number, number]>,
  segments = 12,
  scale: [number, number, number] = [1, 1, 1]
): THREE.BufferGeometry {
  // LatheGeometry requires ascending Y order for outward-facing triangle winding
  const ordered =
    profile.length >= 2 && profile[0][1] > profile[profile.length - 1][1]
      ? [...profile].reverse()
      : profile;
  const pts = ordered.map(([r, y]) => new THREE.Vector2(Math.max(0.001, r), y));
  const geo = new THREE.LatheGeometry(pts, segments);
  if (scale[0] !== 1 || scale[1] !== 1 || scale[2] !== 1) {
    geo.scale(scale[0], scale[1], scale[2]);
  }
  geo.computeVertexNormals();
  return geo;
}

/**
 * Sweeps a tapered, optionally oval/ridged cross-section along a 3D CatmullRomCurve3.
 * Produces organic curved horns, mandibles, articulated insect legs, sternum ribs,
 * wing bone-spars, and tapering tentacles with clean UVs and smooth vertex normals.
 */
function createTaperedTubeGeo(
  controlPoints: Array<[number, number, number]>,
  radiusFn: (t: number) => number,
  tubularSegs = 10,
  radialSegs = 7,
  aspect: [number, number] = [1, 1]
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
      // Outward-facing winding: (+dTheta) x (+T) = +N
      indices.push(a, d, b);
      indices.push(b, d, c);
    }
  }

  // Cap start and end cleanly if radius is non-trivial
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
  geo.computeVertexNormals();
  return geo;
}

/**
 * Creates a double-curved, beveled overlapping carapace shell plate (for dorsal armor,
 * shoulder pauldrons, brow shields, and overlapping beetle elytra).
 * Lies roughly in XZ plane, arched smoothly along X and curved longitudinally along Z.
 */
function createCurvedCarapacePlateGeo(
  width: number,
  length: number,
  thickness: number,
  archX: number,
  archZ: number,
  taperFront = 0.72,
  taperBack = 0.85
): THREE.BufferGeometry {
  const hw = width * 0.5;
  const hl = length * 0.5;

  const shape = new THREE.Shape();
  shape.moveTo(0, hl);
  shape.quadraticCurveTo(hw * taperFront, hl * 0.85, hw, 0);
  shape.quadraticCurveTo(hw * taperBack, -hl * 0.85, 0, -hl);
  shape.quadraticCurveTo(-hw * taperBack, -hl * 0.85, -hw, 0);
  shape.quadraticCurveTo(-hw * taperFront, hl * 0.85, 0, hl);

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: thickness,
    bevelEnabled: true,
    bevelThickness: Math.min(thickness * 0.45, 0.045),
    bevelSize: Math.min(width * 0.06, 0.045),
    bevelSegments: 2,
    curveSegments: 8,
  });

  // Center extrusion depth and rotate flat into XZ plane (shape +Y becomes +Z)
  geo.translate(0, 0, -thickness * 0.5);
  geo.rotateX(Math.PI / 2);

  // Bend smoothly into an organic convex dome with subtle central dorsal ridge
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const nx = x / Math.max(0.001, hw);
    const nz = z / Math.max(0.001, hl);
    const ridgeBoost = Math.max(0, 1 - Math.abs(nx) * 2.2) * thickness * 0.35;
    const bendY = -nx * nx * archX - nz * nz * archZ + ridgeBoost;
    pos.setY(i, y + bendY);
  }
  pos.needsUpdate = true;
  geo.computeVertexNormals();
  return geo;
}

/**
 * Creates a swept, razor-sharp curved biomechanical scythe blade or dorsal fin
 * extending primarily along +Z (blade plane in YZ, thin along X).
 */
function createScytheBladeGeo(
  length: number,
  width: number,
  thickness: number,
  hookDrop = 0.25
): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(0, width * 0.35);
  shape.quadraticCurveTo(length * 0.52, width * 0.58, length, -hookDrop * length);
  shape.quadraticCurveTo(length * 0.58, -width * 0.05, length * 0.18, -width * 0.38);
  shape.lineTo(0, -width * 0.25);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: thickness,
    bevelEnabled: true,
    bevelThickness: thickness * 0.48,
    bevelSize: Math.min(width * 0.14, 0.03),
    bevelSegments: 2,
    curveSegments: 10,
  });

  geo.translate(0, 0, -thickness * 0.5);
  // Rotate so shape +X runs along +Z, thickness runs along X
  geo.rotateY(-Math.PI / 2);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Creates a swept manta / bio-wasp organic wing fin extending along +X (mirror with scale.x = -1).
 */
function createWingFinGeo(
  span: number,
  chord: number,
  thickness: number,
  sweepBack = 0.38,
  camber = 0.14
): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(0, chord * 0.42);
  shape.quadraticCurveTo(span * 0.45, chord * 0.56, span, -sweepBack * span);
  shape.quadraticCurveTo(span * 0.68, -chord * 0.34 - sweepBack * span * 0.45, span * 0.25, -chord * 0.44);
  shape.lineTo(0, -chord * 0.36);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: thickness,
    bevelEnabled: true,
    bevelThickness: thickness * 0.4,
    bevelSize: Math.min(chord * 0.06, 0.025),
    bevelSegments: 1,
    curveSegments: 8,
  });

  geo.translate(0, 0, -thickness * 0.5);
  // Pure rotation (+90° around X) preserves outward winding: shape +X stays +X, shape +Y becomes +Z
  geo.rotateX(Math.PI / 2);

  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const u = Math.max(0, Math.min(1, x / Math.max(0.001, span)));
    const arch = Math.sin(u * Math.PI) * camber - u * u * camber * 0.35;
    pos.setY(i, y + arch);
  }
  pos.needsUpdate = true;
  geo.computeVertexNormals();
  return geo;
}

// ============================================================================
// Material Factory Helpers (IBL Glossy Chitin + HDR Bioluminescence)
// ============================================================================

interface EnemyPalette {
  /** Primary glossy obsidian carapace (flashable) */
  obsidian: THREE.MeshStandardMaterial;
  /** Secondary sculpted chitin / joint armor (flashable) */
  chitin: THREE.MeshStandardMaterial;
  /** Recessed darker joint sinew / bone (flashable) */
  sinew: THREE.MeshStandardMaterial;
  /** HDR bioluminescent accent veins & blades (NOT flashable so glow never washes out!) */
  glow: THREE.MeshStandardMaterial;
  /** Blazing HDR eye / hot core material (NOT flashable) */
  eye: THREE.MeshStandardMaterial;
}

function createEnemyPalette(
  flashables: FlashableMatEntry[],
  opts: {
    obsidianBase: string;
    obsidianVein: string;
    chitinBase: string;
    chitinVein: string;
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
      bumpScale: 0.085,
      roughnessMap: obsPbr.roughnessMap,
      roughness: opts.obsidianRoughness ?? 0.28,
      metalness: opts.metalness ?? 0.46,
    })
  );

  const chitin = registerFlashable(
    flashables,
    new THREE.MeshStandardMaterial({
      color: '#ffffff',
      map: chiPbr.map,
      bumpMap: chiPbr.bumpMap,
      bumpScale: 0.065,
      roughnessMap: chiPbr.roughnessMap,
      roughness: 0.36,
      metalness: 0.34,
    })
  );

  const sinew = registerFlashable(
    flashables,
    new THREE.MeshStandardMaterial({
      color: '#181421',
      roughness: 0.56,
      metalness: 0.22,
    })
  );

  const glow = new THREE.MeshStandardMaterial({
    color: opts.glowHex,
    emissive: opts.glowHex,
    emissiveIntensity: opts.glowIntensity ?? 1.85,
    roughness: 0.2,
    metalness: 0.1,
  });

  const eyeColor = opts.eyeHex ?? opts.glowHex;
  const eye = new THREE.MeshStandardMaterial({
    color: '#ffffff',
    emissive: eyeColor,
    emissiveIntensity: opts.eyeIntensity ?? 2.25,
    roughness: 0.14,
    metalness: 0.05,
  });

  return { obsidian, chitin, sinew, glow, eye };
}

// ============================================================================
// Articulated 2-Segment Insect/Walker Leg Helper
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
    const jointOrb = new THREE.Mesh(
      cachedGeo('leg_joint_orb', () => new THREE.SphereGeometry(1, 7, 6)),
      opts.jointMat
    );
    jointOrb.scale.setScalar(opts.jointRadius ?? 0.065);
    knee.add(jointOrb);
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
// Main Export: Create Any of the 9 Sculpted Biomechanical Enemy Visual Rigs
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
  const animators: Array<(time: number, dt: number, moveSpeed: number) => void> = [];

  // Soft radial ground shadow disc for flying enemies (crisp spatial readability)
  if (cfg.isFlying) {
    const shadowDisc = new THREE.Mesh(
      cachedGeo('fly_shadow_plane', () => new THREE.PlaneGeometry(2, 2)),
      new THREE.MeshBasicMaterial({
        map: getSoftGroundShadowTexture(),
        transparent: true,
        opacity: cfg.isBoss ? 0.85 : 0.72,
        depthWrite: false,
      })
    );
    shadowDisc.rotation.x = -Math.PI / 2;
    shadowDisc.position.y = 0.06;
    const rad = cfg.collisionRadius * (cfg.isBoss ? 1.25 : 1.15);
    shadowDisc.scale.set(rad, rad, 1);
    shadowDisc.castShadow = false;
    shadowDisc.receiveShadow = false;
    group.add(shadowDisc);
  }

  let hpBarY = 2.0;
  let hpBarWidth = cfg.isBoss ? 4.6 : 1.55;
  let hpBarHeight = cfg.isBoss ? 0.34 : 0.18;

  switch (id) {
    // ========================================================================
    // 1. SKITTERLING (虚空跳虫) — Sleek 6-legged void-raptor / arachnid
    // ========================================================================
    case 'skitterling': {
      const pal = createEnemyPalette(flashables, {
        obsidianBase: '#181c22',
        obsidianVein: '#22c55e',
        chitinBase: '#1e2e24',
        chitinVein: '#4ade80',
        glowHex: '#4ade80',
        eyeHex: '#86efac',
        glowIntensity: 1.9,
        eyeIntensity: 2.35,
        obsidianRoughness: 0.27,
        metalness: 0.45,
      });

      const torsoGroup = new THREE.Group();
      bodyRoot.add(torsoGroup);

      // Sculpted curved cephalothorax oriented horizontally along Z
      const cephaloGeo = cachedGeo('skit_cephalo', () => {
        const g = createLatheProfile(
          [
            [0.04, -0.34],
            [0.24, -0.22],
            [0.31, 0.0],
            [0.27, 0.24],
            [0.16, 0.42],
            [0.04, 0.5],
          ],
          12,
          [1.05, 1.0, 0.72]
        );
        g.rotateX(Math.PI / 2);
        return g;
      });
      const cephalo = new THREE.Mesh(cephaloGeo, pal.obsidian);
      cephalo.position.set(0, 0.46, 0.12);
      torsoGroup.add(cephalo);

      // Overlapping dorsal chitin carapace plates on cephalothorax
      const plateGeo = cachedGeo('skit_dorsal_plate', () =>
        createCurvedCarapacePlateGeo(0.54, 0.42, 0.055, 0.15, 0.07, 0.65, 0.88)
      );
      for (let i = 0; i < 2; i++) {
        const plate = new THREE.Mesh(plateGeo, pal.chitin);
        plate.position.set(0, 0.64 - i * 0.04, 0.26 - i * 0.26);
        plate.rotation.x = 0.14 - i * 0.2;
        plate.scale.setScalar(1 - i * 0.08);
        torsoGroup.add(plate);
      }

      // Sculpted segmented glowing emerald venom abdomen (LatheGeometry)
      const abdGroup = new THREE.Group();
      abdGroup.position.set(0, 0.52, -0.18);
      abdGroup.rotation.x = 0.22;
      torsoGroup.add(abdGroup);

      const abdomenGeo = cachedGeo('skit_abdomen_lathe', () => {
        const g = createLatheProfile(
          [
            [0.06, 0.0],
            [0.24, -0.14],
            [0.21, -0.24],
            [0.34, -0.38],
            [0.3, -0.5],
            [0.32, -0.62],
            [0.22, -0.78],
            [0.09, -0.92],
            [0.02, -1.0],
          ],
          14,
          [0.92, 1.0, 0.86]
        );
        g.rotateX(Math.PI / 2);
        return g;
      });
      const abdomen = new THREE.Mesh(abdomenGeo, pal.glow);
      abdGroup.add(abdomen);

      // 3 Curved obsidian dorsal rib-bands caging the glowing venom sac
      const ribGeo = cachedGeo('skit_abd_rib', () =>
        createTaperedTubeGeo(
          [
            [-0.31, -0.05, 0],
            [-0.24, 0.2, 0.03],
            [0, 0.29, 0.05],
            [0.24, 0.2, 0.03],
            [0.31, -0.05, 0],
          ],
          (t) => 0.042 * (0.55 + Math.sin(t * Math.PI) * 0.65),
          10,
          6,
          [1.0, 1.35]
        )
      );
      const ribZ = [-0.22, -0.46, -0.7];
      const ribS = [0.85, 1.06, 0.78];
      for (let i = 0; i < 3; i++) {
        const rib = new THREE.Mesh(ribGeo, pal.obsidian);
        rib.position.set(0, 0.04, ribZ[i]);
        rib.scale.setScalar(ribS[i]);
        abdGroup.add(rib);
      }

      // 4 Blazing acid-green predator eyes facing +Z
      const eyeGeo = cachedGeo('skit_eye', () => new THREE.SphereGeometry(0.055, 7, 6));
      for (const side of [-1, 1]) {
        const mainEye = new THREE.Mesh(eyeGeo, pal.eye);
        mainEye.position.set(side * 0.11, 0.54, 0.52);
        mainEye.scale.set(1.15, 0.85, 1.1);
        torsoGroup.add(mainEye);

        const outerEye = new THREE.Mesh(eyeGeo, pal.eye);
        outerEye.position.set(side * 0.21, 0.5, 0.44);
        outerEye.scale.set(0.72, 0.68, 0.85);
        torsoGroup.add(outerEye);
      }

      // Twin curved scythe mandibles sweeping forward (+Z)
      const mandibleGeo = cachedGeo('skit_mandible', () =>
        createTaperedTubeGeo(
          [
            [0, 0, 0],
            [0.14, -0.03, 0.18],
            [0.16, -0.05, 0.36],
            [0.04, -0.04, 0.52],
          ],
          (t) => 0.062 * (1 - t * 0.82),
          9,
          6,
          [0.7, 1.25]
        )
      );
      const mandibles: THREE.Group[] = [];
      for (const side of [-1, 1] as const) {
        const mPivot = new THREE.Group();
        mPivot.position.set(side * 0.13, 0.39, 0.44);
        const fang = new THREE.Mesh(mandibleGeo, pal.chitin);
        if (side < 0) fang.scale.x = -1;
        mPivot.add(fang);
        torsoGroup.add(mPivot);
        mandibles.push(mPivot);
      }

      // 6 Articulated 2-segment raptor-arachnid legs touching y = 0
      const femurGeo = cachedGeo('skit_femur', () =>
        createTaperedTubeGeo(
          [
            [0, 0, 0],
            [0.16, 0.14, 0.02],
            [0.34, 0.16, 0.03],
          ],
          (t) => 0.058 * (1 - t * 0.28),
          7,
          6
        )
      );
      const tibiaGeo = cachedGeo('skit_tibia', () =>
        createTaperedTubeGeo(
          [
            [0, 0, 0],
            [0.14, -0.22, 0.02],
            [0.24, -0.58, 0.04],
          ],
          (t) => 0.048 * (1 - t * 0.78),
          8,
          6,
          [0.85, 1.2]
        )
      );

      const legs: ArticulatedLegRef[] = [];
      const legZ = [0.28, 0.02, -0.22];
      const legYaw = [0.46, 0.04, -0.48];
      for (let i = 0; i < 3; i++) {
        for (const side of [-1, 1] as const) {
          legs.push(
            buildArticulatedLeg(torsoGroup, {
              hipPos: [side * 0.24, 0.42, legZ[i]],
              side,
              femurGeo,
              tibiaGeo,
              kneePos: [0.34, 0.16, 0.03],
              femurMat: pal.obsidian,
              tibiaMat: pal.chitin,
              jointMat: pal.glow,
              jointRadius: 0.042,
              yawOffset: side * legYaw[i],
            })
          );
        }
      }

      bodyRoot.scale.setScalar(cfg.visualScale);
      hpBarY = 1.48;
      hpBarWidth = 1.4;

      animators.push((time, _dt, moveSpeed) => {
        const freq = 14.0 + moveSpeed * 1.65;
        // Tripod arachnid gait (alternating 3 legs per half-cycle)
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

        // Snappy venom abdomen pulse & mandible twitch
        const p = 1 + Math.sin(time * 7.5) * 0.07;
        abdGroup.scale.set(p, 1 / Math.sqrt(p), p);
        const snap = Math.sin(time * 9.0) * 0.16;
        mandibles[0].rotation.y = snap;
        mandibles[1].rotation.y = -snap;
      });
      break;
    }

    // ========================================================================
    // 2. CARAPACE BRUTE (甲壳重装虫) — Hunched armored siege rhino-beetle
    // ========================================================================
    case 'carapace_brute': {
      const pal = createEnemyPalette(flashables, {
        obsidianBase: '#1b1723',
        obsidianVein: '#f97316',
        chitinBase: '#331e19',
        chitinVein: '#fb923c',
        glowHex: '#fb923c',
        eyeHex: '#fde047',
        glowIntensity: 2.0,
        eyeIntensity: 2.35,
        obsidianRoughness: 0.26,
        metalness: 0.48,
      });

      const torsoPivot = new THREE.Group();
      torsoPivot.position.set(0, 1.05, 0);
      bodyRoot.add(torsoPivot);

      // Hunched muscular siege hull
      const hullGeo = cachedGeo('brute_hull', () => {
        const g = createLatheProfile(
          [
            [0.12, -0.68],
            [0.52, -0.52],
            [0.74, -0.15],
            [0.82, 0.22],
            [0.66, 0.56],
            [0.34, 0.78],
            [0.06, 0.86],
          ],
          14,
          [1.14, 1.0, 0.94]
        );
        g.rotateX(Math.PI / 2 - 0.26);
        return g;
      });
      const hull = new THREE.Mesh(hullGeo, pal.obsidian);
      hull.position.set(0, 0.08, -0.02);
      torsoPivot.add(hull);

      // 4 Overlapping curved ribbed obsidian dorsal shell plates + glowing amber thermal vents
      const shellPlateGeo = cachedGeo('brute_shell_plate', () =>
        createCurvedCarapacePlateGeo(1.42, 0.56, 0.12, 0.34, 0.09, 0.82, 0.92)
      );
      const ventBarGeo = cachedGeo('brute_vent_bar', () =>
        createTaperedTubeGeo(
          [
            [-0.46, -0.06, 0],
            [-0.22, 0.08, 0.02],
            [0, 0.12, 0.03],
            [0.22, 0.08, 0.02],
            [0.46, -0.06, 0],
          ],
          (t) => 0.052 * (0.4 + Math.sin(t * Math.PI) * 0.7),
          9,
          6
        )
      );

      for (let p = 0; p < 4; p++) {
        const s = 1.04 - p * 0.11;
        const plate = new THREE.Mesh(shellPlateGeo, p % 2 === 0 ? pal.obsidian : pal.chitin);
        plate.position.set(0, 0.76 - p * 0.14, 0.34 - p * 0.38);
        plate.rotation.x = 0.06 - p * 0.24;
        plate.scale.set(s, 1, 1 - p * 0.04);
        torsoPivot.add(plate);

        if (p < 3) {
          const vent = new THREE.Mesh(ventBarGeo, pal.glow);
          vent.position.set(0, 0.62 - p * 0.14, 0.18 - p * 0.37);
          vent.rotation.x = -0.18 - p * 0.2;
          vent.scale.setScalar(0.96 - p * 0.12);
          torsoPivot.add(vent);
        }
      }

      // Molten furnace sternum core slats facing +Z
      for (let i = 0; i < 3; i++) {
        const chestVent = new THREE.Mesh(
          cachedGeo('brute_chest_vent', () => new THREE.CapsuleGeometry(0.055, 0.28, 4, 8)),
          pal.glow
        );
        chestVent.rotation.z = Math.PI / 2;
        chestVent.position.set(0, 0.12 - i * 0.16, 0.74 - i * 0.05);
        chestVent.scale.set(1, 1.0 - i * 0.2, 0.7);
        torsoPivot.add(chestVent);
      }

      // Recessed armored rhino-beetle head + sweeping twin rhino-horns
      const headGroup = new THREE.Group();
      headGroup.position.set(0, 0.18, 0.78);
      torsoPivot.add(headGroup);

      const browGeo = cachedGeo('brute_brow', () =>
        createCurvedCarapacePlateGeo(0.78, 0.62, 0.14, 0.18, 0.1, 0.56, 0.92)
      );
      const brow = new THREE.Mesh(browGeo, pal.obsidian);
      brow.position.set(0, 0.14, 0.08);
      brow.rotation.x = 0.34;
      headGroup.add(brow);

      // 4 Recessed molten eyes beneath armored brow
      const bEyeGeo = cachedGeo('brute_eye', () => new THREE.SphereGeometry(0.058, 7, 6));
      for (const side of [-1, 1]) {
        const e1 = new THREE.Mesh(bEyeGeo, pal.eye);
        e1.position.set(side * 0.17, 0.04, 0.28);
        e1.scale.set(1.3, 0.62, 0.8);
        headGroup.add(e1);
        const e2 = new THREE.Mesh(bEyeGeo, pal.eye);
        e2.position.set(side * 0.29, 0.08, 0.2);
        e2.scale.set(0.85, 0.52, 0.7);
        headGroup.add(e2);
      }

      // Sweeping twin curved rhino-horns + central nasal siege spike
      const twinHornGeo = cachedGeo('brute_twin_horn', () =>
        createTaperedTubeGeo(
          [
            [0.14, 0.06, 0.04],
            [0.34, 0.16, 0.34],
            [0.36, 0.42, 0.62],
            [0.22, 0.72, 0.74],
          ],
          (t) => 0.115 * (1 - t * 0.86),
          11,
          7,
          [0.85, 1.15]
        )
      );
      for (const side of [-1, 1]) {
        const horn = new THREE.Mesh(twinHornGeo, pal.chitin);
        if (side < 0) horn.scale.x = -1;
        headGroup.add(horn);
      }
      const centerHorn = new THREE.Mesh(
        cachedGeo('brute_center_horn', () =>
          createTaperedTubeGeo(
            [
              [0, -0.04, 0.18],
              [0, 0.04, 0.42],
              [0, 0.24, 0.58],
            ],
            (t) => 0.095 * (1 - t * 0.88),
            8,
            6
          )
        ),
        pal.obsidian
      );
      headGroup.add(centerHorn);

      // Articulated heavy shoulder pauldrons & curved crushing pincer-gauntlets
      const pauldronGeo = cachedGeo('brute_pauldron', () =>
        createCurvedCarapacePlateGeo(0.76, 0.86, 0.13, 0.28, 0.16, 0.78, 0.82)
      );
      const upperArmGeo = cachedGeo('brute_upper_arm', () =>
        createLatheProfile(
          [
            [0.18, 0.0],
            [0.26, -0.22],
            [0.22, -0.48],
            [0.16, -0.58],
          ],
          10
        )
      );
      const forearmGeo = cachedGeo('brute_forearm', () =>
        createLatheProfile(
          [
            [0.16, 0.0],
            [0.29, -0.18],
            [0.33, -0.45],
            [0.24, -0.66],
            [0.12, -0.74],
          ],
          10,
          [1.05, 1.0, 1.24]
        )
      );
      const pincerClawGeo = cachedGeo('brute_pincer_claw', () =>
        createTaperedTubeGeo(
          [
            [0, 0, 0],
            [0.12, -0.06, 0.2],
            [0.1, -0.12, 0.42],
            [-0.06, -0.1, 0.58],
          ],
          (t) => 0.095 * (1 - t * 0.84),
          9,
          6,
          [0.75, 1.3]
        )
      );

      const arms: Array<{ shoulder: THREE.Group; elbow: THREE.Group; pincers: THREE.Group[] }> = [];
      for (const side of [-1, 1] as const) {
        const shoulder = new THREE.Group();
        shoulder.position.set(side * 0.94, 0.22, 0.14);
        shoulder.rotation.z = side * 0.16;

        // Curved armored pauldron + molten rim vent
        const pauldron = new THREE.Mesh(pauldronGeo, pal.obsidian);
        pauldron.position.set(side * 0.12, 0.22, -0.02);
        pauldron.rotation.z = -side * 0.42;
        shoulder.add(pauldron);

        const pauldronTrim = new THREE.Mesh(
          cachedGeo('brute_pauldron_trim', () => new THREE.TorusGeometry(0.24, 0.036, 6, 12, Math.PI)),
          pal.glow
        );
        pauldronTrim.position.set(side * 0.18, 0.05, 0.22);
        pauldronTrim.rotation.y = side * 0.45;
        shoulder.add(pauldronTrim);

        const upperArm = new THREE.Mesh(upperArmGeo, pal.chitin);
        shoulder.add(upperArm);

        // Articulated elbow -> massive crushing pincer gauntlet
        const elbow = new THREE.Group();
        elbow.position.set(side * 0.06, -0.52, 0.06);
        elbow.rotation.x = -0.32;
        shoulder.add(elbow);

        const forearm = new THREE.Mesh(forearmGeo, pal.obsidian);
        elbow.add(forearm);

        // Glowing thermal piston strip on gauntlet
        const gauntletGlow = new THREE.Mesh(
          cachedGeo('brute_gauntlet_glow', () => new THREE.CapsuleGeometry(0.055, 0.34, 4, 8)),
          pal.glow
        );
        gauntletGlow.position.set(side * 0.14, -0.38, 0.26);
        gauntletGlow.rotation.x = 0.25;
        elbow.add(gauntletGlow);

        // Opposing curved crushing pincers
        const pincerGroup: THREE.Group[] = [];
        for (const pSide of [-1, 1] as const) {
          const pPivot = new THREE.Group();
          pPivot.position.set(pSide * 0.14, -0.54, 0.16);
          const claw = new THREE.Mesh(pincerClawGeo, pal.chitin);
          if (pSide < 0) claw.scale.x = -1;
          pPivot.add(claw);
          elbow.add(pPivot);
          pincerGroup.push(pPivot);
        }

        torsoPivot.add(shoulder);
        arms.push({ shoulder, elbow, pincers: pincerGroup });
      }

      // Heavy articulated bipedal armored beetle legs planted at y = 0
      const legThighGeo = cachedGeo('brute_thigh', () =>
        createLatheProfile(
          [
            [0.22, 0.0],
            [0.28, -0.22],
            [0.22, -0.48],
          ],
          10
        )
      );
      const legShinGeo = cachedGeo('brute_shin', () =>
        createLatheProfile(
          [
            [0.2, 0.0],
            [0.24, -0.26],
            [0.3, -0.52],
            [0.26, -0.58],
          ],
          10,
          [1.0, 1.0, 1.2]
        )
      );
      const bruteLegs: Array<{ hip: THREE.Group; knee: THREE.Group }> = [];
      for (const side of [-1, 1]) {
        const hip = new THREE.Group();
        hip.position.set(side * 0.54, 0.96, -0.14);
        const thigh = new THREE.Mesh(legThighGeo, pal.chitin);
        thigh.rotation.x = -0.22;
        hip.add(thigh);

        const knee = new THREE.Group();
        knee.position.set(0, -0.42, 0.08);
        const shin = new THREE.Mesh(legShinGeo, pal.obsidian);
        knee.add(shin);

        // Armored knee cap + toe claws
        const kneeCap = new THREE.Mesh(
          cachedGeo('brute_kneecap', () => new THREE.SphereGeometry(0.16, 8, 6)),
          pal.chitin
        );
        kneeCap.position.set(0, 0.02, 0.16);
        knee.add(kneeCap);

        hip.add(knee);
        bodyRoot.add(hip);
        bruteLegs.push({ hip, knee });
      }

      bodyRoot.scale.setScalar(cfg.visualScale);
      hpBarY = 3.55;
      hpBarWidth = 2.15;

      animators.push((time, _dt, moveSpeed) => {
        const stomp = time * (4.4 + moveSpeed * 0.55);
        const s = Math.sin(stomp);
        const c = Math.cos(stomp);

        bruteLegs[0].hip.rotation.x = s * 0.42;
        bruteLegs[0].knee.rotation.x = Math.max(0, -c) * 0.35;
        bruteLegs[1].hip.rotation.x = -s * 0.42;
        bruteLegs[1].knee.rotation.x = Math.max(0, c) * 0.35;

        torsoPivot.position.y = 1.05 + Math.abs(s) * 0.07;
        torsoPivot.rotation.z = s * 0.075;
        torsoPivot.rotation.y = -s * 0.06;

        arms[0].shoulder.rotation.x = -s * 0.45;
        arms[0].elbow.rotation.x = -0.32 - Math.max(0, s) * 0.25;
        arms[1].shoulder.rotation.x = s * 0.45;
        arms[1].elbow.rotation.x = -0.32 - Math.max(0, -s) * 0.25;

        const clamp = 0.08 + Math.sin(time * 5.2) * 0.1;
        for (const a of arms) {
          a.pincers[0].rotation.y = clamp;
          a.pincers[1].rotation.y = -clamp;
        }
      });
      break;
    }

    // ========================================================================
    // 3. SPORE SPITTER (酸液喷射者) — Elevated 4-legged bio-artillery walker
    // ========================================================================
    case 'spore_spitter': {
      const pal = createEnemyPalette(flashables, {
        obsidianBase: '#171f1a',
        obsidianVein: '#84cc16',
        chitinBase: '#27361a',
        chitinVein: '#a3e635',
        glowHex: '#a3e635',
        eyeHex: '#d9f99d',
        glowIntensity: 1.9,
        eyeIntensity: 2.3,
        obsidianRoughness: 0.28,
        metalness: 0.42,
      });

      const chassis = new THREE.Group();
      chassis.position.set(0, 0.86, 0);
      bodyRoot.add(chassis);

      // Tall arched biomechanical thorax chassis
      const thoraxGeo = cachedGeo('spit_thorax', () => {
        const g = createLatheProfile(
          [
            [0.08, -0.45],
            [0.36, -0.25],
            [0.44, 0.05],
            [0.36, 0.35],
            [0.18, 0.56],
          ],
          12,
          [1.05, 1.0, 0.78]
        );
        g.rotateX(Math.PI / 2 - 0.22);
        return g;
      });
      const thorax = new THREE.Mesh(thoraxGeo, pal.obsidian);
      chassis.add(thorax);

      // Pulsing swollen bioluminescent toxic-lime plasma sac (GLSL EnergyCore Shader!)
      const sacCoreMat = createEnergyCoreMaterial('#bef264', '#16a34a');
      sacCoreMat.uniforms.uIntensity.value = 1.65;
      shaderMaterials.push(sacCoreMat);

      const sacGeo = cachedGeo('spit_plasma_sac', () =>
        createLatheProfile(
          [
            [0.06, -0.48],
            [0.42, -0.34],
            [0.62, -0.05],
            [0.6, 0.28],
            [0.44, 0.54],
            [0.18, 0.68],
            [0.03, 0.72],
          ],
          16,
          [1.0, 1.0, 1.18]
        )
      );
      const plasmaSac = new THREE.Mesh(sacGeo, sacCoreMat);
      plasmaSac.position.set(0, 0.46, -0.24);
      plasmaSac.rotation.x = -0.36;
      chassis.add(plasmaSac);

      // 5 Dark obsidian exoskeleton ribs caging the pulsing toxic plasma sac
      const cageRibGeo = cachedGeo('spit_cage_rib', () =>
        createTaperedTubeGeo(
          [
            [-0.42, -0.15, 0],
            [-0.64, 0.25, 0.02],
            [-0.44, 0.72, 0.06],
            [0, 0.92, 0.08],
            [0.44, 0.72, 0.06],
            [0.64, 0.25, 0.02],
            [0.42, -0.15, 0],
          ],
          (t) => 0.052 * (0.65 + Math.sin(t * Math.PI) * 0.55),
          14,
          6,
          [0.9, 1.35]
        )
      );
      for (let r = 0; r < 5; r++) {
        const rib = new THREE.Mesh(cageRibGeo, pal.obsidian);
        const f = (r - 2) / 2;
        rib.position.set(0, 0.14 + f * 0.06, -0.26 - f * 0.24);
        rib.rotation.x = -0.38 - f * 0.24;
        rib.scale.setScalar(1.06 - Math.abs(f) * 0.18);
        chassis.add(rib);
      }

      // Curved bio-mortar proboscis muzzle facing +Z & tilted upward
      const muzzleGroup = new THREE.Group();
      muzzleGroup.position.set(0, 0.18, 0.42);
      chassis.add(muzzleGroup);

      const proboscisGeo = cachedGeo('spit_proboscis', () =>
        createTaperedTubeGeo(
          [
            [0, 0, 0],
            [0, 0.1, 0.28],
            [0, 0.34, 0.54],
            [0, 0.58, 0.7],
          ],
          (t) => 0.18 - t * 0.055 + Math.sin(t * Math.PI * 3) * 0.02,
          12,
          9
        )
      );
      const proboscis = new THREE.Mesh(proboscisGeo, pal.chitin);
      muzzleGroup.add(proboscis);

      // Flared organic bio-mortar lip + glowing inner plasma throat
      const lipGeo = cachedGeo('spit_muzzle_lip', () =>
        createLatheProfile(
          [
            [0.12, 0.0],
            [0.2, 0.08],
            [0.24, 0.17],
            [0.16, 0.21],
          ],
          10
        )
      );
      const muzzleLip = new THREE.Mesh(lipGeo, pal.obsidian);
      muzzleLip.position.set(0, 0.54, 0.68);
      muzzleLip.rotation.x = 0.68;
      muzzleGroup.add(muzzleLip);

      const muzzleCore = new THREE.Mesh(
        cachedGeo('spit_muzzle_core', () => new THREE.SphereGeometry(0.13, 8, 8)),
        pal.glow
      );
      muzzleCore.position.set(0, 0.62, 0.74);
      muzzleGroup.add(muzzleCore);

      // 3 Clustered bio-sensor eyes below the proboscis
      const sEyeGeo = cachedGeo('spit_eye', () => new THREE.SphereGeometry(0.052, 7, 6));
      const eyeOffsets: Array<[number, number, number]> = [
        [0, -0.02, 0.22],
        [-0.14, -0.06, 0.16],
        [0.14, -0.06, 0.16],
      ];
      for (const [ex, ey, ez] of eyeOffsets) {
        const eye = new THREE.Mesh(sEyeGeo, pal.eye);
        eye.position.set(ex, ey, ez);
        muzzleGroup.add(eye);
      }

      // 4 Tall unsettling arched spider-artillery walker legs touching y = 0
      const walkerFemurGeo = cachedGeo('spit_femur', () =>
        createTaperedTubeGeo(
          [
            [0, 0, 0],
            [0.24, 0.36, 0],
            [0.48, 0.44, 0],
          ],
          (t) => 0.072 * (1 - t * 0.25),
          8,
          6
        )
      );
      const walkerTibiaGeo = cachedGeo('spit_tibia', () =>
        createTaperedTubeGeo(
          [
            [0, 0, 0],
            [0.18, -0.46, 0],
            [0.28, -1.26, 0],
          ],
          (t) => 0.065 * (1 - t * 0.76),
          9,
          6
        )
      );

      const legs: ArticulatedLegRef[] = [];
      const legConfigs: Array<{ side: -1 | 1; z: number; yaw: number }> = [
        { side: -1, z: 0.28, yaw: -0.58 },
        { side: 1, z: 0.28, yaw: 0.58 },
        { side: -1, z: -0.28, yaw: 0.62 },
        { side: 1, z: -0.28, yaw: -0.62 },
      ];
      for (const lc of legConfigs) {
        legs.push(
          buildArticulatedLeg(chassis, {
            hipPos: [lc.side * 0.34, -0.04, lc.z],
            side: lc.side,
            femurGeo: walkerFemurGeo,
            tibiaGeo: walkerTibiaGeo,
            kneePos: [0.48, 0.44, 0],
            femurMat: pal.obsidian,
            tibiaMat: pal.chitin,
            jointMat: pal.glow,
            jointRadius: 0.06,
            yawOffset: lc.yaw,
          })
        );
      }

      bodyRoot.scale.setScalar(cfg.visualScale);
      hpBarY = 2.55;
      hpBarWidth = 1.65;

      animators.push((time, _dt, moveSpeed) => {
        // Swollen plasma sac organic heartbeat inflation
        const pulse = 1 + Math.sin(time * 4.4) * 0.1 + Math.sin(time * 9.2) * 0.03;
        plasmaSac.scale.set(pulse, 1 / Math.sqrt(pulse), pulse * 1.04);

        // Proboscis breathing tilt
        muzzleGroup.rotation.x = Math.sin(time * 4.4 - 0.6) * 0.08;

        // Unsettling 4-leg spider-walker diagonal stride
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
        chassis.position.y = 0.86 + Math.sin(w * 2) * 0.04;
      });
      break;
    }

    // ========================================================================
    // 4. PHASE STALKER (相位潜行者) — Razor-sleek cyber-organic mantis assassin
    // ========================================================================
    case 'phase_stalker': {
      const pal = createEnemyPalette(flashables, {
        obsidianBase: '#161228',
        obsidianVein: '#c084fc',
        chitinBase: '#271942',
        chitinVein: '#d8b4fe',
        glowHex: '#d946ef',
        eyeHex: '#f0abfc',
        glowIntensity: 2.15,
        eyeIntensity: 2.4,
        obsidianRoughness: 0.24,
        metalness: 0.5,
      });

      const torsoRoot = new THREE.Group();
      torsoRoot.position.set(0, 1.08, 0);
      bodyRoot.add(torsoRoot);

      // Sleek cyber-mantis inverted-taper torso
      const thoraxGeo = cachedGeo('stalk_thorax', () =>
        createLatheProfile(
          [
            [0.08, -0.42],
            [0.14, -0.18],
            [0.24, 0.06],
            [0.39, 0.34],
            [0.34, 0.52],
            [0.14, 0.62],
          ],
          10,
          [1.08, 1.0, 0.82]
        )
      );
      const thorax = new THREE.Mesh(thoraxGeo, pal.obsidian);
      torsoRoot.add(thorax);

      // Swept-back twin dorsal spine blades
      const finGeo = cachedGeo('stalk_back_fin', () =>
        createScytheBladeGeo(0.56, 0.22, 0.035, 0.14)
      );
      for (const side of [-1, 1]) {
        const fin = new THREE.Mesh(finGeo, pal.chitin);
        fin.position.set(side * 0.18, 0.44, -0.16);
        fin.rotation.set(0.75, Math.PI + side * 0.22, side * 0.18);
        torsoRoot.add(fin);
      }

      // Angular swept-back obsidian crest head + glowing horizontal predator visor
      const headGroup = new THREE.Group();
      headGroup.position.set(0, 0.68, 0.1);
      torsoRoot.add(headGroup);

      const crestGeo = cachedGeo('stalk_head_crest', () => {
        const g = createTaperedTubeGeo(
          [
            [0, -0.02, 0.28],
            [0, 0.08, 0.04],
            [0, 0.22, -0.26],
            [0, 0.34, -0.54],
          ],
          (t) => 0.19 * Math.sin(Math.min(1, t * 1.1 + 0.15) * Math.PI * 0.85) + 0.025,
          10,
          7,
          [0.72, 1.15]
        );
        return g;
      });
      const crest = new THREE.Mesh(crestGeo, pal.obsidian);
      headGroup.add(crest);

      // Curved glowing neon-violet horizontal predator visor
      const visorGeo = cachedGeo('stalk_visor', () =>
        createTaperedTubeGeo(
          [
            [-0.17, 0.01, 0.16],
            [-0.08, 0.02, 0.28],
            [0, 0.025, 0.32],
            [0.08, 0.02, 0.28],
            [0.17, 0.01, 0.16],
          ],
          (t) => 0.036 * (0.55 + Math.sin(t * Math.PI) * 0.55),
          9,
          6
        )
      );
      const visor = new THREE.Mesh(visorGeo, pal.eye);
      headGroup.add(visor);

      // Twin curved neon-violet energy scythe-blades on articulated forearms
      const armUpperGeo = cachedGeo('stalk_upper_arm', () =>
        createTaperedTubeGeo(
          [
            [0, 0, 0],
            [0.14, -0.18, -0.04],
            [0.16, -0.4, 0.06],
          ],
          (t) => 0.075 * (1 - t * 0.28),
          7,
          6
        )
      );
      const bladeSpineGeo = cachedGeo('stalk_blade_spine', () =>
        createScytheBladeGeo(1.02, 0.18, 0.042, 0.22)
      );
      const bladeEdgeGeo = cachedGeo('stalk_blade_edge', () =>
        createScytheBladeGeo(1.16, 0.24, 0.022, 0.25)
      );

      const scytheArms: Array<{ shoulder: THREE.Group; elbow: THREE.Group }> = [];
      for (const side of [-1, 1] as const) {
        const shoulder = new THREE.Group();
        shoulder.position.set(side * 0.42, 0.42, 0.06);

        const upper = new THREE.Mesh(armUpperGeo, pal.obsidian);
        if (side < 0) upper.scale.x = -1;
        shoulder.add(upper);

        const elbow = new THREE.Group();
        elbow.position.set(side * 0.16, -0.4, 0.06);
        shoulder.add(elbow);

        // Dark obsidian gauntlet spine + blazing violet energy scythe edge
        const spine = new THREE.Mesh(bladeSpineGeo, pal.obsidian);
        spine.position.set(0, 0.04, 0.02);
        elbow.add(spine);

        const edge = new THREE.Mesh(bladeEdgeGeo, pal.glow);
        edge.position.set(side * 0.01, -0.02, 0.06);
        elbow.add(edge);

        torsoRoot.add(shoulder);
        scytheArms.push({ shoulder, elbow });
      }

      // Hovering fractured phase-ring around waist (with HoloShield shader core band!)
      const phaseRingGroup = new THREE.Group();
      phaseRingGroup.position.set(0, -0.04, 0);
      phaseRingGroup.rotation.x = 0.24;
      torsoRoot.add(phaseRingGroup);

      const arcGeo = cachedGeo('stalk_phase_arc', () =>
        new THREE.TorusGeometry(0.66, 0.036, 6, 12, Math.PI * 0.34)
      );
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * Math.PI * 2;
        const seg = new THREE.Mesh(arcGeo, i % 2 === 0 ? pal.obsidian : pal.glow);
        seg.rotation.x = Math.PI / 2;
        seg.rotation.z = a;
        phaseRingGroup.add(seg);

        const shard = new THREE.Mesh(
          cachedGeo('stalk_shard', () => new THREE.OctahedronGeometry(0.085, 0)),
          pal.eye
        );
        shard.position.set(Math.cos(a + 0.52) * 0.74, 0.05 * (i % 2 === 0 ? 1 : -1), Math.sin(a + 0.52) * 0.74);
        shard.scale.set(0.65, 1.5, 0.65);
        phaseRingGroup.add(shard);
      }

      const holoBandMat = createHoloShieldMaterial('#c084fc', 0.36);
      holoBandMat.uniforms.uHexScale.value = 8.0;
      shaderMaterials.push(holoBandMat);
      const holoBand = new THREE.Mesh(
        cachedGeo('stalk_holo_band', () => new THREE.CylinderGeometry(0.62, 0.62, 0.18, 20, 1, true)),
        holoBandMat
      );
      phaseRingGroup.add(holoBand);
      noShadowMeshes.push(holoBand);

      // Fast digitigrade (reverse-joint) assassin sprint legs touching y = 0
      const digiThighGeo = cachedGeo('stalk_thigh', () =>
        createTaperedTubeGeo(
          [
            [0, 0, 0],
            [0.06, -0.22, 0.16],
            [0.08, -0.44, 0.22],
          ],
          (t) => 0.105 * (1 - t * 0.32),
          7,
          6
        )
      );
      const digiShinGeo = cachedGeo('stalk_shin', () =>
        createTaperedTubeGeo(
          [
            [0, 0, 0],
            [0.02, -0.28, -0.24],
            [0.0, -0.62, -0.02],
          ],
          (t) => 0.072 * (1 - t * 0.72),
          8,
          6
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
        knee.position.set(side * 0.08, -0.44, 0.22);
        const shin = new THREE.Mesh(digiShinGeo, pal.obsidian);
        if (side < 0) shin.scale.x = -1;
        knee.add(shin);

        const heelGlow = new THREE.Mesh(
          cachedGeo('stalk_heel_glow', () => new THREE.SphereGeometry(0.045, 6, 6)),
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

      animators.push((time, _dt, moveSpeed) => {
        const sprint = time * (10.5 + moveSpeed * 1.15);
        const s = Math.sin(sprint);
        const c = Math.cos(sprint);

        // Digitigrade fast sprint stride
        digiLegs[0].hip.rotation.x = s * 0.65;
        digiLegs[0].knee.rotation.x = Math.max(0, -c) * 0.55;
        digiLegs[1].hip.rotation.x = -s * 0.65;
        digiLegs[1].knee.rotation.x = Math.max(0, c) * 0.55;

        torsoRoot.position.y = 1.08 + Math.abs(s) * 0.11;
        torsoRoot.rotation.x = Math.min(0.34, 0.12 + moveSpeed * 0.028);
        torsoRoot.rotation.y = s * 0.12;

        // Scythe-arm predatory pump
        scytheArms[0].shoulder.rotation.x = -s * 0.55 - 0.18;
        scytheArms[0].elbow.rotation.x = 0.25 + s * 0.22;
        scytheArms[1].shoulder.rotation.x = s * 0.55 - 0.18;
        scytheArms[1].elbow.rotation.x = 0.25 - s * 0.22;

        // Rapid fractured phase-ring orbit
        phaseRingGroup.rotation.y = time * 4.6;
        phaseRingGroup.rotation.z = Math.sin(time * 3.2) * 0.24;
      });
      break;
    }

    // ========================================================================
    // 5. VOID CARRIER (虚空母巢体) — Hovering biomechanical hive-manta/carrier
    // ========================================================================
    case 'void_carrier': {
      const pal = createEnemyPalette(flashables, {
        obsidianBase: '#191224',
        obsidianVein: '#ec4899',
        chitinBase: '#331538',
        chitinVein: '#f472b6',
        glowHex: '#e879f9',
        eyeHex: '#fbcfe8',
        glowIntensity: 1.95,
        eyeIntensity: 2.25,
        obsidianRoughness: 0.26,
        metalness: 0.48,
      });

      // Sculpted curved ribbed carapace dome (LatheGeometry elongated manta hull)
      const domeGeo = cachedGeo('carrier_dome', () => {
        const g = createLatheProfile(
          [
            [0.06, -0.34],
            [0.64, -0.24],
            [0.92, -0.02],
            [0.86, 0.22],
            [0.54, 0.44],
            [0.16, 0.54],
            [0.02, 0.56],
          ],
          16,
          [1.06, 1.0, 1.42]
        );
        return g;
      });
      const dome = new THREE.Mesh(domeGeo, pal.obsidian);
      bodyRoot.add(dome);

      // 3 Sculpted curved dorsal spine-plates + glowing bioluminescent ribs
      const spinePlateGeo = cachedGeo('carrier_spine_plate', () =>
        createCurvedCarapacePlateGeo(0.92, 0.62, 0.08, 0.22, 0.08, 0.65, 0.85)
      );
      for (let i = 0; i < 3; i++) {
        const plate = new THREE.Mesh(spinePlateGeo, pal.chitin);
        plate.position.set(0, 0.48 - i * 0.08, 0.48 - i * 0.56);
        plate.rotation.x = 0.14 - i * 0.18;
        plate.scale.set(1.0 - i * 0.12, 1, 1.0 - i * 0.06);
        bodyRoot.add(plate);
      }

      // Prow forward sensor eyes & sweeping mandible antennae (+Z)
      const prowAntennaGeo = cachedGeo('carrier_antenna', () =>
        createTaperedTubeGeo(
          [
            [0.32, -0.02, 0.96],
            [0.48, -0.06, 1.38],
            [0.34, 0.04, 1.72],
          ],
          (t) => 0.075 * (1 - t * 0.82),
          9,
          6
        )
      );
      for (const side of [-1, 1]) {
        const ant = new THREE.Mesh(prowAntennaGeo, pal.obsidian);
        if (side < 0) ant.scale.x = -1;
        bodyRoot.add(ant);

        for (let k = 0; k < 2; k++) {
          const eye = new THREE.Mesh(
            cachedGeo('carrier_eye', () => new THREE.SphereGeometry(0.075, 7, 6)),
            pal.eye
          );
          eye.position.set(side * (0.28 + k * 0.22), 0.08 - k * 0.04, 1.18 - k * 0.16);
          bodyRoot.add(eye);
        }
      }

      // 4 Undulating bladed wing-fins (2 primary manta wings + 2 swept rear fins)
      const mainWingGeo = cachedGeo('carrier_main_wing', () =>
        createWingFinGeo(1.48, 1.18, 0.085, 0.36, 0.16)
      );
      const mainVeinGeo = cachedGeo('carrier_main_vein', () =>
        createTaperedTubeGeo(
          [
            [0.06, 0.04, 0.26],
            [0.58, 0.15, 0.12],
            [1.18, 0.08, -0.26],
            [1.42, 0.02, -0.46],
          ],
          (t) => 0.048 * (1 - t * 0.72),
          10,
          6
        )
      );
      const rearFinGeo = cachedGeo('carrier_rear_fin', () =>
        createWingFinGeo(0.92, 0.68, 0.065, 0.52, 0.1)
      );
      const rearVeinGeo = cachedGeo('carrier_rear_vein', () =>
        createTaperedTubeGeo(
          [
            [0.05, 0.03, 0.12],
            [0.44, 0.08, -0.1],
            [0.84, 0.02, -0.42],
          ],
          (t) => 0.036 * (1 - t * 0.72),
          8,
          5
        )
      );

      const wingPivots: Array<{ pivot: THREE.Group; side: -1 | 1; tier: number }> = [];
      for (const side of [-1, 1] as const) {
        // Primary forward manta wing
        const w1 = new THREE.Group();
        w1.position.set(side * 0.84, 0.06, 0.18);
        const m1 = new THREE.Mesh(mainWingGeo, pal.obsidian);
        const v1 = new THREE.Mesh(mainVeinGeo, pal.glow);
        if (side < 0) {
          m1.scale.x = -1;
          v1.scale.x = -1;
        }
        w1.add(m1, v1);
        bodyRoot.add(w1);
        wingPivots.push({ pivot: w1, side, tier: 0 });

        // Secondary rear stabilizer fin
        const w2 = new THREE.Group();
        w2.position.set(side * 0.66, -0.02, -0.78);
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

      // 3 Translucent pulsing ventral brood-incubator pods beneath its belly
      const podShellMat = new THREE.MeshStandardMaterial({
        color: '#f472b6',
        emissive: '#db2777',
        emissiveIntensity: 1.55,
        roughness: 0.18,
        metalness: 0.05,
        transparent: true,
        opacity: 0.74,
      });
      const podGeo = cachedGeo('carrier_brood_pod', () =>
        createLatheProfile(
          [
            [0.04, -0.44],
            [0.24, -0.32],
            [0.34, -0.08],
            [0.31, 0.18],
            [0.18, 0.34],
          ],
          12
        )
      );
      const embryoGeo = cachedGeo('carrier_embryo', () => new THREE.OctahedronGeometry(0.14, 0));

      const broodPods: THREE.Group[] = [];
      const podCoords: Array<[number, number, number, number]> = [
        [0, -0.46, 0.22, 1.12],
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

        // Dark drone silhouette pulsing inside translucent incubator
        const embryo = new THREE.Mesh(embryoGeo, pal.obsidian);
        embryo.scale.set(0.85, 1.25, 1.0);
        embryo.position.y = -0.08;
        podGroup.add(embryo);

        bodyRoot.add(podGroup);
        broodPods.push(podGroup);
      }

      // 4 Trailing sinuous brood-tether tendrils
      const tendrilGeo = cachedGeo('carrier_tendril', () =>
        createTaperedTubeGeo(
          [
            [0, 0, 0],
            [0.06, -0.34, -0.14],
            [-0.04, -0.68, -0.32],
            [0.02, -0.96, -0.5],
          ],
          (t) => 0.065 * (1 - t * 0.84),
          9,
          6
        )
      );
      const tendrils: THREE.Object3D[] = [];
      for (let i = 0; i < 4; i++) {
        const side = i < 2 ? -1 : 1;
        const row = i % 2;
        const tPivot = new THREE.Group();
        tPivot.position.set(side * (0.28 + row * 0.24), -0.36, -0.64 - row * 0.28);
        const tMesh = new THREE.Mesh(tendrilGeo, pal.chitin);
        tPivot.add(tMesh);
        bodyRoot.add(tPivot);
        tendrils.push(tPivot);
      }

      bodyRoot.scale.setScalar(cfg.visualScale);
      hpBarY = 4.45;
      hpBarWidth = 2.35;

      animators.push((time) => {
        bodyRoot.position.y = 2.45 + Math.sin(time * 2.15) * 0.26;
        bodyRoot.rotation.z = Math.sin(time * 1.4) * 0.05;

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
          t.rotation.x = Math.sin(time * 3.1 + idx * 1.3) * 0.2;
          t.rotation.z = Math.cos(time * 2.6 + idx) * 0.16;
        });
      });
      break;
    }

    // ========================================================================
    // 6. MINI DRONE (蜂群幼体) — Nimble winged bio-wasp dart
    // ========================================================================
    case 'mini_drone': {
      const pal = createEnemyPalette(flashables, {
        obsidianBase: '#1b1228',
        obsidianVein: '#f472b6',
        chitinBase: '#38153d',
        chitinVein: '#f472b6',
        glowHex: '#f472b6',
        eyeHex: '#e879f9',
        glowIntensity: 2.05,
        eyeIntensity: 2.4,
        obsidianRoughness: 0.25,
        metalness: 0.45,
      });

      // Sleek tapered wasp stinger body (LatheGeometry along Z)
      const waspBodyGeo = cachedGeo('drone_wasp_body', () => {
        const g = createLatheProfile(
          [
            [0.02, -0.92], // razor stinger tip
            [0.07, -0.66],
            [0.2, -0.35],
            [0.14, -0.14], // wasp waist pinch
            [0.34, 0.16],  // thorax
            [0.31, 0.42],
            [0.18, 0.62],
            [0.04, 0.72],
          ],
          12,
          [0.92, 1.0, 0.85]
        );
        g.rotateX(Math.PI / 2);
        return g;
      });
      const waspBody = new THREE.Mesh(waspBodyGeo, pal.obsidian);
      bodyRoot.add(waspBody);

      // Glowing dorsal venom bands on stinger abdomen
      for (let i = 0; i < 2; i++) {
        const band = new THREE.Mesh(
          cachedGeo('drone_band', () => new THREE.TorusGeometry(0.18, 0.032, 6, 12)),
          pal.glow
        );
        band.position.set(0, 0.02, -0.32 - i * 0.18);
        band.scale.setScalar(1 - i * 0.26);
        bodyRoot.add(band);
      }

      // Blazing acid-violet compound eye facing +Z + tiny curved pincers
      const droneEye = new THREE.Mesh(
        cachedGeo('drone_eye', () => new THREE.SphereGeometry(0.2, 10, 8)),
        pal.eye
      );
      droneEye.scale.set(1.12, 0.78, 0.92);
      droneEye.position.set(0, 0.08, 0.56);
      bodyRoot.add(droneEye);

      const miniFangGeo = cachedGeo('drone_fang', () =>
        createTaperedTubeGeo(
          [
            [0.11, -0.06, 0.54],
            [0.14, -0.1, 0.74],
            [0.04, -0.08, 0.84],
          ],
          (t) => 0.04 * (1 - t * 0.8),
          6,
          5
        )
      );
      for (const side of [-1, 1]) {
        const fang = new THREE.Mesh(miniFangGeo, pal.chitin);
        if (side < 0) fang.scale.x = -1;
        bodyRoot.add(fang);
      }

      // 4 Translucent buzzing energy bio-wasp wings
      const energyWingMat = new THREE.MeshBasicMaterial({
        color: '#f0abfc',
        transparent: true,
        opacity: 0.62,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
      });
      const foreWingGeo = cachedGeo('drone_fore_wing', () =>
        createWingFinGeo(0.95, 0.42, 0.015, 0.28, 0.06)
      );
      const hindWingGeo = cachedGeo('drone_hind_wing', () =>
        createWingFinGeo(0.62, 0.28, 0.012, 0.42, 0.04)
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

      animators.push((time) => {
        bodyRoot.position.y = 1.65 + Math.sin(time * 8.4) * 0.18;
        bodyRoot.rotation.x = 0.16 + Math.sin(time * 6.0) * 0.08;
        for (const w of wings) {
          w.pivot.rotation.z = w.side * (0.12 + Math.sin(time * 38.0 + w.phase) * 0.62);
        }
      });
      break;
    }

    // ========================================================================
    // 7. RIFT BEHEMOTH (WAVE 5 BOSS — 裂隙巨兽·泰坦级)
    //    Monumental dark-obsidian & molten-magma Kaiju Siege Titan!
    // ========================================================================
    case 'rift_behemoth': {
      const pal = createEnemyPalette(flashables, {
        obsidianBase: '#15121b',
        obsidianVein: '#ef4444',
        chitinBase: '#29171a',
        chitinVein: '#f97316',
        glowHex: '#ff4500',
        eyeHex: '#fde047',
        glowIntensity: 2.25,
        eyeIntensity: 2.45,
        obsidianRoughness: 0.25,
        metalness: 0.48,
      });

      const titanUpper = new THREE.Group();
      titanUpper.position.set(0, 1.38, 0);
      bodyRoot.add(titanUpper);

      // Broad, hunched muscular armored Kaiju torso
      const torsoGeo = cachedGeo('behe_torso', () =>
        createLatheProfile(
          [
            [0.36, -0.58], // armored waist
            [0.54, -0.22],
            [0.86, 0.18],
            [1.08, 0.56],  // massive hunched shoulders
            [0.92, 0.88],
            [0.48, 1.04],
            [0.12, 1.08],
          ],
          16,
          [1.22, 1.0, 0.96]
        )
      );
      const torso = new THREE.Mesh(torsoGeo, pal.obsidian);
      torso.rotation.x = 0.24; // hunched aggressive forward siege posture
      titanUpper.add(torso);

      // Layered volcanic collar carapace over hunched shoulders
      const napePlateGeo = cachedGeo('behe_nape_plate', () =>
        createCurvedCarapacePlateGeo(1.78, 0.86, 0.16, 0.38, 0.16, 0.78, 0.88)
      );
      const napePlate = new THREE.Mesh(napePlateGeo, pal.chitin);
      napePlate.position.set(0, 0.98, 0.08);
      napePlate.rotation.x = 0.22;
      titanUpper.add(napePlate);

      // 5 Layered jagged volcanic dorsal ridges + glowing magma fissure spine
      const dorsalRidgeGeo = cachedGeo('behe_dorsal_ridge', () =>
        createScytheBladeGeo(0.95, 0.42, 0.12, -0.26)
      );
      const magmaFissureGeo = cachedGeo('behe_spine_fissure', () =>
        createTaperedTubeGeo(
          [
            [0, 0.92, -0.28],
            [0, 0.58, -0.68],
            [0, 0.12, -0.84],
            [0, -0.34, -0.78],
          ],
          (t) => 0.13 * (0.45 + Math.sin(t * Math.PI) * 0.7),
          12,
          7
        )
      );
      const spineFissure = new THREE.Mesh(magmaFissureGeo, pal.glow);
      titanUpper.add(spineFissure);

      for (let i = 0; i < 5; i++) {
        const t = i / 4;
        const ridge = new THREE.Mesh(dorsalRidgeGeo, i % 2 === 0 ? pal.obsidian : pal.chitin);
        const archY = 1.05 - t * 1.18 + Math.sin(t * Math.PI) * 0.22;
        const archZ = -0.18 - Math.sin(t * Math.PI * 0.82) * 0.76;
        ridge.position.set(0, archY, archZ);
        ridge.rotation.x = -1.65 - t * 0.55;
        const s = 1.15 - Math.abs(t - 0.35) * 0.45;
        ridge.scale.set(1.0, s, s);
        titanUpper.add(ridge);

        // Glowing magma shard core wedged inside each dorsal ridge
        const emberFin = new THREE.Mesh(dorsalRidgeGeo, pal.glow);
        emberFin.position.set(0, archY - 0.06, archZ - 0.04);
        emberFin.rotation.x = ridge.rotation.x;
        emberFin.scale.set(0.45, s * 0.76, s * 0.84);
        titanUpper.add(emberFin);
      }

      // Flanking secondary volcanic shoulder ridges
      for (const side of [-1, 1]) {
        for (let k = 0; k < 2; k++) {
          const flankSpike = new THREE.Mesh(dorsalRidgeGeo, pal.obsidian);
          flankSpike.position.set(side * (0.58 + k * 0.14), 0.88 - k * 0.26, -0.32 - k * 0.28);
          flankSpike.rotation.set(-1.1 - k * 0.25, side * 0.32, -side * 0.35);
          flankSpike.scale.setScalar(0.68 - k * 0.12);
          titanUpper.add(flankSpike);
        }
      }

      // Counter-balance armored volcanic Kaiju tail
      const tailPivot = new THREE.Group();
      tailPivot.position.set(0, -0.34, -0.58);
      titanUpper.add(tailPivot);

      const tailGeo = cachedGeo('behe_tail', () =>
        createTaperedTubeGeo(
          [
            [0, 0, 0],
            [0, -0.22, -0.52],
            [0, -0.28, -1.08],
            [0, -0.12, -1.56],
          ],
          (t) => 0.34 * (1 - t * 0.82),
          12,
          8
        )
      );
      tailPivot.add(new THREE.Mesh(tailGeo, pal.obsidian));

      // Exposed Pulsing Magma Heart Reactor (createEnergyCoreMaterial) caged behind sternum ribs!
      const heartMat = createEnergyCoreMaterial('#fef08a', '#dc2626');
      heartMat.uniforms.uIntensity.value = 1.9;
      shaderMaterials.push(heartMat);

      const magmaHeart = new THREE.Mesh(
        cachedGeo('behe_heart', () => new THREE.IcosahedronGeometry(0.46, 2)),
        heartMat
      );
      magmaHeart.scale.set(1.05, 1.15, 0.88);
      magmaHeart.position.set(0, 0.28, 0.78);
      titanUpper.add(magmaHeart);

      // 6 Dark armored sternum ribs interlocking over the magma heart reactor
      const sternumRibGeo = cachedGeo('behe_sternum_rib', () =>
        createTaperedTubeGeo(
          [
            [0.64, 0.08, -0.08],
            [0.48, 0.04, 0.3],
            [0.18, -0.06, 0.44],
          ],
          (t) => 0.092 * (1 - t * 0.42),
          9,
          6,
          [0.85, 1.3]
        )
      );
      for (const side of [-1, 1]) {
        for (let r = 0; r < 3; r++) {
          const rib = new THREE.Mesh(sternumRibGeo, pal.obsidian);
          rib.position.set(0, 0.52 - r * 0.26, 0.66 - r * 0.04);
          rib.scale.set(side * (1.0 - r * 0.1), 1, 1);
          titanUpper.add(rib);
        }
      }

      // Sculpted Horned Tyrant Skull (curved crown horns, furnace jaws, 4 blazing crimson eyes)
      const skullGroup = new THREE.Group();
      skullGroup.position.set(0, 0.86, 0.88);
      titanUpper.add(skullGroup);

      const craniumGeo = cachedGeo('behe_cranium', () =>
        createCurvedCarapacePlateGeo(0.92, 0.94, 0.22, 0.24, 0.14, 0.52, 0.92)
      );
      const cranium = new THREE.Mesh(craniumGeo, pal.obsidian);
      cranium.position.set(0, 0.24, 0.04);
      cranium.rotation.x = 0.26;
      skullGroup.add(cranium);

      // Recessed glowing furnace maw & articulated lower tyrant jaw
      const furnaceMaw = new THREE.Mesh(
        cachedGeo('behe_maw', () => new THREE.SphereGeometry(0.24, 9, 8)),
        pal.glow
      );
      furnaceMaw.scale.set(1.2, 0.62, 1.0);
      furnaceMaw.position.set(0, -0.02, 0.18);
      skullGroup.add(furnaceMaw);

      const jawPivot = new THREE.Group();
      jawPivot.position.set(0, -0.06, 0.04);
      skullGroup.add(jawPivot);

      const jawGeo = cachedGeo('behe_jaw', () =>
        createCurvedCarapacePlateGeo(0.64, 0.56, 0.12, -0.14, 0.06, 0.48, 0.85)
      );
      const lowerJaw = new THREE.Mesh(jawGeo, pal.chitin);
      lowerJaw.position.set(0, -0.12, 0.2);
      jawPivot.add(lowerJaw);

      // Jagged lower jaw fangs
      const fangGeo = cachedGeo('behe_fang', () => new THREE.ConeGeometry(0.055, 0.22, 5));
      for (const side of [-1, 1]) {
        const f1 = new THREE.Mesh(fangGeo, pal.obsidian);
        f1.position.set(side * 0.18, -0.02, 0.36);
        f1.rotation.x = 0.18;
        jawPivot.add(f1);
      }

      // 4 Blazing crimson-gold tyrant eyes
      const titanEyeGeo = cachedGeo('behe_eye', () => new THREE.SphereGeometry(0.072, 8, 6));
      for (const side of [-1, 1]) {
        const primaryEye = new THREE.Mesh(titanEyeGeo, pal.eye);
        primaryEye.position.set(side * 0.21, 0.11, 0.36);
        primaryEye.scale.set(1.35, 0.65, 0.8);
        skullGroup.add(primaryEye);

        const secondaryEye = new THREE.Mesh(titanEyeGeo, pal.glow);
        secondaryEye.position.set(side * 0.34, 0.17, 0.24);
        secondaryEye.scale.set(0.95, 0.55, 0.75);
        skullGroup.add(secondaryEye);
      }

      // Curved obsidian crown horns sweeping wide & forward
      const crownHornGeo = cachedGeo('behe_crown_horn', () =>
        createTaperedTubeGeo(
          [
            [0.24, 0.22, -0.02],
            [0.58, 0.38, -0.04],
            [0.82, 0.72, 0.18],
            [0.72, 1.08, 0.48],
          ],
          (t) => 0.145 * (1 - t * 0.86),
          12,
          7,
          [0.85, 1.2]
        )
      );
      const templeHornGeo = cachedGeo('behe_temple_horn', () =>
        createTaperedTubeGeo(
          [
            [0.34, 0.08, 0.02],
            [0.56, 0.04, 0.26],
            [0.5, 0.14, 0.52],
          ],
          (t) => 0.088 * (1 - t * 0.85),
          8,
          6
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

      // Massive Articulated Multi-Joint Arms (layered pauldrons -> upper arm -> colossal magma-veined siege gauntlets)
      const pauldronUpperGeo = cachedGeo('behe_pauldron_hi', () =>
        createCurvedCarapacePlateGeo(0.98, 1.08, 0.16, 0.34, 0.2, 0.75, 0.88)
      );
      const pauldronLowerGeo = cachedGeo('behe_pauldron_lo', () =>
        createCurvedCarapacePlateGeo(0.84, 0.92, 0.13, 0.28, 0.14, 0.75, 0.88)
      );
      const upperArmGeo = cachedGeo('behe_upper_arm', () =>
        createLatheProfile(
          [
            [0.26, 0.0],
            [0.36, -0.32],
            [0.3, -0.74],
            [0.22, -0.88],
          ],
          12
        )
      );
      const siegeGauntletGeo = cachedGeo('behe_gauntlet', () =>
        createLatheProfile(
          [
            [0.24, 0.0],
            [0.44, -0.24],
            [0.54, -0.62],
            [0.46, -0.94],
            [0.28, -1.06],
          ],
          12,
          [1.06, 1.0, 1.28]
        )
      );
      const siegeSpurGeo = cachedGeo('behe_gauntlet_spur', () =>
        createScytheBladeGeo(0.68, 0.28, 0.09, 0.18)
      );
      const titanClawGeo = cachedGeo('behe_claw', () =>
        createTaperedTubeGeo(
          [
            [0, 0, 0],
            [0, -0.18, 0.14],
            [0, -0.36, 0.02],
          ],
          (t) => 0.095 * (1 - t * 0.84),
          7,
          6
        )
      );

      const titanArms: Array<{ shoulder: THREE.Group; elbow: THREE.Group }> = [];
      for (const side of [-1, 1] as const) {
        const shoulder = new THREE.Group();
        shoulder.position.set(side * 1.32, 0.56, 0.18);
        shoulder.rotation.z = side * 0.14;

        // 2-tier layered volcanic pauldrons + magma seam
        const pHi = new THREE.Mesh(pauldronUpperGeo, pal.obsidian);
        pHi.position.set(side * 0.14, 0.32, -0.02);
        pHi.rotation.z = -side * 0.36;
        shoulder.add(pHi);

        const pLo = new THREE.Mesh(pauldronLowerGeo, pal.chitin);
        pLo.position.set(side * 0.28, 0.04, 0.02);
        pLo.rotation.z = -side * 0.58;
        shoulder.add(pLo);

        const pMagma = new THREE.Mesh(
          cachedGeo('behe_pauldron_magma', () => new THREE.TorusGeometry(0.32, 0.048, 6, 14, Math.PI)),
          pal.glow
        );
        pMagma.position.set(side * 0.22, 0.16, 0.18);
        pMagma.rotation.y = side * 0.5;
        shoulder.add(pMagma);

        shoulder.add(new THREE.Mesh(upperArmGeo, pal.chitin));

        // Articulated elbow -> colossal jagged magma-veined siege gauntlet
        const elbow = new THREE.Group();
        elbow.position.set(side * 0.06, -0.82, 0.06);
        elbow.rotation.x = -0.34;
        shoulder.add(elbow);

        elbow.add(new THREE.Mesh(siegeGauntletGeo, pal.obsidian));

        // Jagged elbow/forearm obsidian siege spur
        const spur = new THREE.Mesh(siegeSpurGeo, pal.chitin);
        spur.position.set(side * 0.26, -0.18, -0.22);
        spur.rotation.set(-0.6, Math.PI + side * 0.25, -side * 0.22);
        elbow.add(spur);

        // Blazing molten magma veins & knuckle ridge on gauntlet
        for (let v = -1; v <= 1; v++) {
          const vein = new THREE.Mesh(
            cachedGeo('behe_gauntlet_vein', () => new THREE.CapsuleGeometry(0.055, 0.42, 4, 8)),
            pal.glow
          );
          vein.position.set(v * 0.18, -0.58, 0.48 - Math.abs(v) * 0.08);
          vein.rotation.x = 0.22;
          elbow.add(vein);
        }

        // 3 Crushing siege claws
        for (let c = -1; c <= 1; c++) {
          const claw = new THREE.Mesh(titanClawGeo, pal.chitin);
          claw.position.set(c * 0.19, -0.92, 0.26 - Math.abs(c) * 0.08);
          claw.rotation.y = c * 0.22;
          elbow.add(claw);
        }

        titanUpper.add(shoulder);
        titanArms.push({ shoulder, elbow });
      }

      // Thick articulated bipedal titan legs planted at y = 0
      const titanThighGeo = cachedGeo('behe_thigh', () =>
        createLatheProfile(
          [
            [0.32, 0.0],
            [0.42, -0.28],
            [0.34, -0.66],
            [0.26, -0.76],
          ],
          12
        )
      );
      const titanShinGeo = cachedGeo('behe_shin', () =>
        createLatheProfile(
          [
            [0.28, 0.0],
            [0.34, -0.34],
            [0.44, -0.68],
            [0.4, -0.76],
          ],
          12,
          [1.06, 1.0, 1.24]
        )
      );
      const footTalonGeo = cachedGeo('behe_foot_talon', () =>
        createTaperedTubeGeo(
          [
            [0, 0.1, 0.16],
            [0, 0.06, 0.44],
            [0, 0.02, 0.64],
          ],
          (t) => 0.125 * (1 - t * 0.8),
          7,
          6
        )
      );

      const titanLegs: Array<{ hip: THREE.Group; knee: THREE.Group }> = [];
      for (const side of [-1, 1]) {
        const hip = new THREE.Group();
        hip.position.set(side * 0.68, 1.38, -0.06);

        const thigh = new THREE.Mesh(titanThighGeo, pal.chitin);
        thigh.rotation.x = -0.22;
        hip.add(thigh);

        const knee = new THREE.Group();
        knee.position.set(0, -0.64, 0.14);
        knee.add(new THREE.Mesh(titanShinGeo, pal.obsidian));

        // Armored knee plate + magma slit
        const kneePlate = new THREE.Mesh(
          cachedGeo('behe_knee_plate', () =>
            createCurvedCarapacePlateGeo(0.46, 0.42, 0.09, 0.14, 0.08, 0.65, 0.8)
          ),
          pal.chitin
        );
        kneePlate.position.set(0, 0.04, 0.28);
        kneePlate.rotation.x = Math.PI * 0.44;
        knee.add(kneePlate);

        const kneeGlow = new THREE.Mesh(
          cachedGeo('behe_knee_glow', () => new THREE.SphereGeometry(0.085, 7, 6)),
          pal.glow
        );
        kneeGlow.position.set(0, -0.14, 0.3);
        knee.add(kneeGlow);

        // 3 Splayed volcanic foot talons touching y = 0
        for (const tAng of [-0.42, 0, 0.42]) {
          const talon = new THREE.Mesh(footTalonGeo, pal.obsidian);
          talon.position.set(0, -0.74, 0);
          talon.rotation.y = tAng;
          knee.add(talon);
        }

        hip.add(knee);
        bodyRoot.add(hip);
        titanLegs.push({ hip, knee });
      }

      bodyRoot.scale.setScalar(cfg.visualScale);
      hpBarY = 9.85;
      hpBarWidth = 4.8;
      hpBarHeight = 0.34;

      animators.push((time, _dt, moveSpeed) => {
        const stride = time * (3.2 + moveSpeed * 0.45);
        const s = Math.sin(stride);
        const c = Math.cos(stride);

        // Weighty bipedal Kaiju march
        titanLegs[0].hip.rotation.x = s * 0.44;
        titanLegs[0].knee.rotation.x = Math.max(0, -c) * 0.42;
        titanLegs[1].hip.rotation.x = -s * 0.44;
        titanLegs[1].knee.rotation.x = Math.max(0, c) * 0.42;

        // Heavy torso weight shift & slam momentum
        titanUpper.position.y = 1.38 + Math.abs(s) * 0.09;
        titanUpper.rotation.z = s * 0.07;
        titanUpper.rotation.y = -s * 0.08;

        // Colossal siege gauntlets swing with heavy inertia
        titanArms[0].shoulder.rotation.x = -s * 0.48;
        titanArms[0].elbow.rotation.x = -0.34 - Math.max(0, s) * 0.32;
        titanArms[1].shoulder.rotation.x = s * 0.48;
        titanArms[1].elbow.rotation.x = -0.34 - Math.max(0, -s) * 0.32;

        // Tail counterbalance & tyrant jaw furnace breathing
        tailPivot.rotation.y = Math.sin(stride + 0.6) * 0.24;
        jawPivot.rotation.x = 0.08 + Math.max(0, Math.sin(time * 2.6)) * 0.2;

        // Pulsing magma heart reactor beat
        const beat = 1 + Math.sin(time * 5.2) * 0.1 + Math.sin(time * 10.4) * 0.04;
        magmaHeart.scale.set(1.05 * beat, 1.15 * beat, 0.88 * beat);
      });
      break;
    }

    // ========================================================================
    // 8. OVERLORD LEVIATHAN (WAVE 10 FINAL BOSS — 虚空主宰·利维坦)
    //    Awe-inspiring Cosmic Biomechanical Hive Sovereign!
    // ========================================================================
    case 'overlord_leviathan': {
      const pal = createEnemyPalette(flashables, {
        obsidianBase: '#120f1c',
        obsidianVein: '#be123c',
        chitinBase: '#271124',
        chitinVein: '#f43f5e',
        glowHex: '#f43f5e',
        eyeHex: '#fda4af',
        glowIntensity: 2.15,
        eyeIntensity: 2.45,
        obsidianRoughness: 0.24,
        metalness: 0.52,
      });

      // 1. Sculpted Curved Dark-Obsidian Sovereign Mantle (LatheGeometry + Layered Collar + Gothic Crown)
      const mantleGeo = cachedGeo('levi_mantle', () =>
        createLatheProfile(
          [
            [0.14, -1.28], // tapered lower cowl
            [0.36, -0.92],
            [0.58, -0.45],
            [0.86, 0.08],
            [1.04, 0.56],  // broad sovereign shoulders
            [0.92, 0.96],
            [0.56, 1.24],
            [0.18, 1.38],
          ],
          18,
          [1.16, 1.0, 0.86]
        )
      );
      const mantle = new THREE.Mesh(mantleGeo, pal.obsidian);
      bodyRoot.add(mantle);

      // Layered curved armor collar framing the Sovereign's upper mantle
      const collarBackGeo = cachedGeo('levi_collar_back', () =>
        createCurvedCarapacePlateGeo(2.05, 1.08, 0.14, 0.44, 0.22, 0.72, 0.88)
      );
      const collarOuter = new THREE.Mesh(collarBackGeo, pal.obsidian);
      collarOuter.position.set(0, 1.04, -0.34);
      collarOuter.rotation.x = -0.82;
      bodyRoot.add(collarOuter);

      const collarInner = new THREE.Mesh(collarBackGeo, pal.chitin);
      collarInner.position.set(0, 0.82, -0.18);
      collarInner.rotation.x = -0.68;
      collarInner.scale.set(0.82, 1, 0.78);
      bodyRoot.add(collarInner);

      // Crimson-violet glowing mantle sternum ribs flanking the Void Eye
      const mantleRibGeo = cachedGeo('levi_mantle_rib', () =>
        createTaperedTubeGeo(
          [
            [0.96, 0.58, 0.12],
            [0.72, 0.08, 0.62],
            [0.38, -0.56, 0.56],
            [0.14, -1.04, 0.28],
          ],
          (t) => 0.075 * (1 - t * 0.58),
          12,
          6,
          [0.85, 1.35]
        )
      );
      for (const side of [-1, 1]) {
        const rib = new THREE.Mesh(mantleRibGeo, pal.chitin);
        if (side < 0) rib.scale.x = -1;
        bodyRoot.add(rib);

        const glowTrim = new THREE.Mesh(mantleRibGeo, pal.glow);
        glowTrim.scale.set(side * 0.94, 0.96, 1.04);
        glowTrim.position.set(-side * 0.04, -0.02, 0.03);
        bodyRoot.add(glowTrim);
      }

      // Jagged Gothic-Alien Crown Crest (5 sweeping curved obsidian spires)
      const crownCenterSpireGeo = cachedGeo('levi_crown_center', () =>
        createTaperedTubeGeo(
          [
            [0, 1.18, 0.08],
            [0, 1.62, -0.04],
            [0, 2.15, 0.14],
          ],
          (t) => 0.13 * (1 - t * 0.88),
          10,
          7,
          [0.75, 1.25]
        )
      );
      const crownMidSpireGeo = cachedGeo('levi_crown_mid', () =>
        createTaperedTubeGeo(
          [
            [0.36, 1.1, 0.04],
            [0.64, 1.54, -0.02],
            [0.54, 1.98, 0.18],
          ],
          (t) => 0.115 * (1 - t * 0.88),
          10,
          6
        )
      );
      const crownOuterSpireGeo = cachedGeo('levi_crown_outer', () =>
        createTaperedTubeGeo(
          [
            [0.72, 0.94, -0.06],
            [1.14, 1.3, -0.08],
            [1.06, 1.72, 0.14],
          ],
          (t) => 0.105 * (1 - t * 0.88),
          10,
          6
        )
      );
      bodyRoot.add(new THREE.Mesh(crownCenterSpireGeo, pal.obsidian));
      for (const side of [-1, 1]) {
        const mSpire = new THREE.Mesh(crownMidSpireGeo, pal.obsidian);
        const oSpire = new THREE.Mesh(crownOuterSpireGeo, pal.chitin);
        if (side < 0) {
          mSpire.scale.x = -1;
          oSpire.scale.x = -1;
        }
        bodyRoot.add(mSpire, oSpire);
      }

      // Levitating Sovereign Crown Sigil above apex
      const crownSigil = new THREE.Mesh(
        cachedGeo('levi_crown_sigil', () => new THREE.OctahedronGeometry(0.18, 0)),
        pal.eye
      );
      crownSigil.scale.set(0.75, 1.55, 0.75);
      crownSigil.position.set(0, 1.78, 0.24);
      bodyRoot.add(crownSigil);

      // 2. Iconic MULTI-RING COSMIC VOID EYE (facing +Z, zero oversized pink washout!)
      const eyeAssembly = new THREE.Group();
      eyeAssembly.position.set(0, 0.34, 0.86);
      bodyRoot.add(eyeAssembly);

      // Deep recessed armored obsidian ocular housing ring
      const outerHousing = new THREE.Mesh(
        cachedGeo('levi_eye_housing', () => new THREE.TorusGeometry(0.58, 0.11, 10, 24)),
        pal.obsidian
      );
      eyeAssembly.add(outerHousing);

      // Armored brow & lower ocular guard arcs
      const eyeLidGeo = cachedGeo('levi_eye_lid', () =>
        new THREE.TorusGeometry(0.64, 0.065, 8, 16, Math.PI * 0.72)
      );
      const upperLid = new THREE.Mesh(eyeLidGeo, pal.chitin);
      upperLid.rotation.z = Math.PI * 0.14;
      upperLid.position.z = 0.06;
      eyeAssembly.add(upperLid);

      const lowerLid = new THREE.Mesh(eyeLidGeo, pal.chitin);
      lowerLid.rotation.z = Math.PI + Math.PI * 0.14;
      lowerLid.position.z = 0.06;
      eyeAssembly.add(lowerLid);

      // Glowing inner crimson-violet containment iris ring
      const innerIrisRing = new THREE.Mesh(
        cachedGeo('levi_iris_ring', () => new THREE.TorusGeometry(0.45, 0.04, 8, 24)),
        pal.glow
      );
      innerIrisRing.position.z = 0.05;
      eyeAssembly.add(innerIrisRing);

      // Rotating dark obsidian aperture blades (6 radial iris shutters!)
      const aperturePivot = new THREE.Group();
      aperturePivot.position.z = 0.09;
      eyeAssembly.add(aperturePivot);

      const apertureBladeGeo = cachedGeo('levi_aperture_blade', () =>
        createScytheBladeGeo(0.28, 0.13, 0.03, 0.14)
      );
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        const bWrap = new THREE.Group();
        bWrap.rotation.z = a;
        const blade = new THREE.Mesh(apertureBladeGeo, pal.obsidian);
        blade.position.set(0.46, 0, 0);
        blade.rotation.set(0, Math.PI / 2, 0.42);
        bWrap.add(blade);
        aperturePivot.add(bWrap);
      }

      // Blazing HDR crimson-violet plasma core (createEnergyCoreMaterial)
      const voidEyeCoreMat = createEnergyCoreMaterial('#fda4af', '#991b1b');
      voidEyeCoreMat.uniforms.uIntensity.value = 1.95;
      shaderMaterials.push(voidEyeCoreMat);

      const voidEyeCore = new THREE.Mesh(
        cachedGeo('levi_eye_core', () => new THREE.SphereGeometry(0.42, 18, 14)),
        voidEyeCoreMat
      );
      voidEyeCore.scale.set(1.0, 1.0, 0.62);
      voidEyeCore.position.z = -0.02;
      eyeAssembly.add(voidEyeCore);

      // Razor vertical dark void-pupil slit for unmistakable menacing gaze
      const pupilSlit = new THREE.Mesh(
        cachedGeo('levi_pupil', () => new THREE.CapsuleGeometry(0.032, 0.28, 4, 8)),
        pal.obsidian
      );
      pupilSlit.scale.set(1.0, 1.0, 0.35);
      pupilSlit.position.z = 0.24;
      eyeAssembly.add(pupilSlit);

      // Subtle, focused crimson ocular halo (tight & clean — NO washout!)
      const eyeHalo = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: getGlowSpriteTexture(),
          color: '#e11d48',
          transparent: true,
          opacity: 0.34,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        })
      );
      eyeHalo.scale.set(1.05, 1.05, 1);
      eyeHalo.position.z = 0.32;
      eyeAssembly.add(eyeHalo);
      noShadowMeshes.push(eyeHalo);

      // 3. SIX Articulated Biomechanical Scythe-Wings (3 graceful pairs!)
      const wingBoneGeo = cachedGeo('levi_wing_bone', () =>
        createTaperedTubeGeo(
          [
            [0, 0, 0],
            [0.72, 0.22, -0.14],
            [1.56, 0.34, -0.34],
            [2.28, 0.04, -0.62],
          ],
          (t) => 0.115 * (1 - t * 0.72),
          12,
          7,
          [0.85, 1.25]
        )
      );
      const wingPlateGeo = cachedGeo('levi_wing_plate', () =>
        createWingFinGeo(2.15, 0.52, 0.055, 0.26, 0.18)
      );
      const wingPlasmaEdgeGeo = cachedGeo('levi_wing_plasma', () =>
        createTaperedTubeGeo(
          [
            [0.24, -0.04, 0.12],
            [0.98, 0.08, -0.02],
            [1.76, 0.14, -0.26],
            [2.42, -0.06, -0.64],
          ],
          (t) => 0.045 * (0.55 + Math.sin(t * Math.PI) * 0.65),
          12,
          6,
          [0.5, 1.4]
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
        { y: 0.92, z: -0.24, scale: 1.08, rotZ: 0.42, rotY: -0.24 },  // Upper majestic crown-wings
        { y: 0.32, z: -0.3, scale: 1.0, rotZ: 0.04, rotY: -0.16 },    // Mid wide arch-wings
        { y: -0.28, z: -0.24, scale: 0.84, rotZ: -0.36, rotY: -0.1 }, // Lower swept dagger-wings
      ];

      for (const side of [-1, 1] as const) {
        tierConfig.forEach((tc, tier) => {
          const wPivot = new THREE.Group();
          wPivot.position.set(side * 0.92, tc.y, tc.z);
          wPivot.rotation.z = side * tc.rotZ;
          wPivot.rotation.y = side * tc.rotY;
          wPivot.scale.setScalar(tc.scale);

          const bone = new THREE.Mesh(wingBoneGeo, pal.obsidian);
          const plate = new THREE.Mesh(wingPlateGeo, pal.chitin);
          plate.position.set(0.08, 0.02, -0.04);
          const plasmaEdge = new THREE.Mesh(wingPlasmaEdgeGeo, pal.glow);

          if (side < 0) {
            bone.scale.x = -1;
            plate.scale.x = -1;
            plasmaEdge.scale.x = -1;
          }

          wPivot.add(bone, plate, plasmaEdge);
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

      // 4. Orbiting Sovereign Void Halo (rune-etched obsidian ring + 6 hovering crimson energy shards)
      const haloPivot = new THREE.Group();
      haloPivot.position.set(0, 0.42, -0.28);
      haloPivot.rotation.x = 0.28;
      bodyRoot.add(haloPivot);

      // Dark obsidian sovereign ring
      const haloRing = new THREE.Mesh(
        cachedGeo('levi_halo_ring', () => new THREE.TorusGeometry(2.05, 0.075, 8, 40)),
        pal.obsidian
      );
      haloRing.rotation.x = Math.PI / 2;
      haloPivot.add(haloRing);

      // Glowing crimson inlaid rune dashes etched around the halo ring
      const runeDashGeo = cachedGeo('levi_rune_dash', () =>
        new THREE.TorusGeometry(2.05, 0.042, 6, 8, Math.PI / 16)
      );
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2;
        const rune = new THREE.Mesh(runeDashGeo, pal.glow);
        rune.rotation.x = Math.PI / 2;
        rune.rotation.z = a;
        rune.position.y = 0.045;
        haloPivot.add(rune);
      }

      // 6 Hovering glowing crimson energy shards orbiting the halo
      const haloShards: THREE.Mesh[] = [];
      const shardGeo = cachedGeo('levi_halo_shard', () => new THREE.OctahedronGeometry(0.22, 0));
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        const shard = new THREE.Mesh(shardGeo, i % 2 === 0 ? pal.eye : pal.glow);
        shard.scale.set(0.62, 1.75, 0.62);
        shard.position.set(Math.cos(a) * 2.28, 0, Math.sin(a) * 2.28);
        haloPivot.add(shard);
        haloShards.push(shard);
      }

      // 5. SIX Sinuous Multi-Segment Trailing Tentacles (3-segment articulated chains!)
      const tentSeg1Geo = cachedGeo('levi_tent_s1', () =>
        createTaperedTubeGeo(
          [
            [0, 0, 0],
            [0, -0.34, -0.04],
            [0, -0.68, -0.02],
          ],
          (t) => 0.135 * (1 - t * 0.28),
          7,
          6
        )
      );
      const tentSeg2Geo = cachedGeo('levi_tent_s2', () =>
        createTaperedTubeGeo(
          [
            [0, 0, 0],
            [0, -0.32, 0.04],
            [0, -0.64, 0.02],
          ],
          (t) => 0.098 * (1 - t * 0.34),
          7,
          6
        )
      );
      const tentSeg3Geo = cachedGeo('levi_tent_s3', () =>
        createTaperedTubeGeo(
          [
            [0, 0, 0],
            [0, -0.34, -0.04],
            [0, -0.68, 0],
          ],
          (t) => 0.065 * (1 - t * 0.85),
          7,
          6
        )
      );
      const nodeBeadGeo = cachedGeo('levi_tent_bead', () => new THREE.SphereGeometry(0.055, 6, 6));

      const tentacleChains: Array<[THREE.Group, THREE.Group, THREE.Group]> = [];
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2 + Math.PI / 6;
        const rx = Math.cos(a) * 0.56;
        const rz = Math.sin(a) * 0.44 - 0.06;

        const seg1 = new THREE.Group();
        seg1.position.set(rx, -1.04, rz);
        seg1.add(new THREE.Mesh(tentSeg1Geo, pal.obsidian));
        const bead1 = new THREE.Mesh(nodeBeadGeo, pal.glow);
        bead1.position.set(0, -0.64, 0.05);
        seg1.add(bead1);

        const seg2 = new THREE.Group();
        seg2.position.set(0, -0.66, -0.02);
        seg2.add(new THREE.Mesh(tentSeg2Geo, pal.chitin));
        const bead2 = new THREE.Mesh(nodeBeadGeo, pal.glow);
        bead2.scale.setScalar(0.8);
        bead2.position.set(0, -0.6, 0.04);
        seg2.add(bead2);
        seg1.add(seg2);

        const seg3 = new THREE.Group();
        seg3.position.set(0, -0.62, 0.02);
        seg3.add(new THREE.Mesh(tentSeg3Geo, pal.obsidian));
        seg2.add(seg3);

        bodyRoot.add(seg1);
        tentacleChains.push([seg1, seg2, seg3]);
      }

      bodyRoot.scale.setScalar(cfg.visualScale);
      hpBarY = 11.4;
      hpBarWidth = 5.6;
      hpBarHeight = 0.36;

      animators.push((time) => {
        // Regal hovering levitation
        bodyRoot.position.y = 4.35 + Math.sin(time * 1.75) * 0.4;
        bodyRoot.rotation.z = Math.sin(time * 0.95) * 0.035;

        // Rotating dark aperture blades + pulsing focused ocular gaze
        aperturePivot.rotation.z = time * 0.72;
        const irisPulse = 1 + Math.sin(time * 3.4) * 0.07;
        aperturePivot.scale.setScalar(irisPulse);
        pupilSlit.scale.x = 0.85 + Math.sin(time * 2.8) * 0.28;
        crownSigil.rotation.y = time * 2.2;
        crownSigil.position.y = 1.78 + Math.sin(time * 3.0) * 0.08;

        // Majestic 3-tier 6-wing biomechanical undulation
        for (const w of leviWings) {
          const wave = Math.sin(time * 2.4 - w.tier * 0.75);
          w.pivot.rotation.y = w.baseRotY + w.side * wave * 0.24;
          w.pivot.rotation.z = w.baseRotZ + w.side * Math.cos(time * 2.4 - w.tier * 0.75) * 0.14;
        }

        // Orbiting Sovereign Void Halo & bobbing crimson shards
        haloPivot.rotation.y = time * 1.15;
        haloPivot.rotation.z = Math.sin(time * 0.9) * 0.2;
        haloShards.forEach((sh, idx) => {
          sh.position.y = Math.sin(time * 3.2 + idx * 1.05) * 0.24;
          sh.rotation.y = time * 2.8 + idx;
        });

        // 6 Sinuous 3-segment trailing tentacle chains (traveling wave down each chain!)
        tentacleChains.forEach(([s1, s2, s3], idx) => {
          const phase = time * 2.6 + idx * 1.047;
          s1.rotation.x = Math.sin(phase) * 0.16;
          s1.rotation.z = Math.cos(phase * 0.85) * 0.14;
          s2.rotation.x = Math.sin(phase - 0.85) * 0.26;
          s2.rotation.z = Math.cos(phase * 0.85 - 0.85) * 0.22;
          s3.rotation.x = Math.sin(phase - 1.7) * 0.34;
          s3.rotation.z = Math.cos(phase * 0.85 - 1.7) * 0.28;
        });
      });
      break;
    }

    // ========================================================================
    // 9. VOID SOVEREIGN (V6 3RD BOSS — 虚空君主·星蚀级)
    //    Towering Floating Obsidian-and-Gold Celestial Void Deity!
    // ========================================================================
    case 'void_sovereign': {
      const obsPbr = getChitinPBR('#110d1c', '#581c87');

      // Flashable structural materials: strictly emissive: 0x000000 so hitFlash/chill never washes out!
      const obsidianMat = registerFlashable(
        flashables,
        new THREE.MeshStandardMaterial({
          color: '#ffffff',
          map: obsPbr.map,
          bumpMap: obsPbr.bumpMap,
          bumpScale: 0.08,
          roughnessMap: obsPbr.roughnessMap,
          emissive: 0x000000,
          roughness: 0.24,
          metalness: 0.58,
        })
      );

      const darkMonolithMat = registerFlashable(
        flashables,
        new THREE.MeshStandardMaterial({
          color: '#151024',
          emissive: 0x000000,
          roughness: 0.28,
          metalness: 0.74,
        })
      );

      const sovereignGoldMat = registerFlashable(
        flashables,
        new THREE.MeshStandardMaterial({
          color: '#eab308',
          emissive: 0x000000,
          roughness: 0.22,
          metalness: 0.9,
        })
      );

      // Non-flashable selective HDR emissive accents (bounded <= 1.25 for crisp UnrealBloom!)
      const goldEmissiveMat = new THREE.MeshStandardMaterial({
        color: '#fef08a',
        emissive: '#f59e0b',
        emissiveIntensity: 1.2,
        roughness: 0.16,
        metalness: 0.35,
      });

      const violetEmissiveMat = new THREE.MeshStandardMaterial({
        color: '#e9d5ff',
        emissive: '#a855f7',
        emissiveIntensity: 1.22,
        roughness: 0.14,
        metalness: 0.2,
      });

      const crimsonEmissiveMat = new THREE.MeshStandardMaterial({
        color: '#fecdd3',
        emissive: '#e11d48',
        emissiveIntensity: 1.25,
        roughness: 0.12,
        metalness: 0.15,
      });

      // 1. Central Dark Obsidian Geometric Monolith Torso + Golden Filigree Ribs
      const lowerMonolithGeo = cachedGeo('vsovereign_lower_monolith', () =>
        createLatheProfile(
          [
            [0.02, -0.62],
            [0.16, -0.44],
            [0.32, -0.14],
            [0.44, 0.16],
            [0.36, 0.28],
          ],
          6,
          [1.06, 1.0, 0.86]
        )
      );
      const lowerMonolith = new THREE.Mesh(lowerMonolithGeo, obsidianMat);
      bodyRoot.add(lowerMonolith);

      const upperMonolithGeo = cachedGeo('vsovereign_upper_monolith', () =>
        createLatheProfile(
          [
            [0.34, 0.14],
            [0.54, 0.44],
            [0.64, 0.72],
            [0.46, 0.92],
            [0.2, 1.0],
          ],
          6,
          [1.14, 1.0, 0.82]
        )
      );
      const upperMonolith = new THREE.Mesh(upperMonolithGeo, darkMonolithMat);
      upperMonolith.position.set(0, 0.0, -0.06);
      bodyRoot.add(upperMonolith);

      // Sculpted obsidian geometric shoulder monolith fins flanking upper torso
      const shoulderMonolithGeo = cachedGeo('vsovereign_shoulder_fin', () =>
        createCurvedCarapacePlateGeo(0.56, 0.84, 0.1, 0.18, 0.14, 0.52, 0.78)
      );
      for (const side of [-1, 1]) {
        const shoulderPlate = new THREE.Mesh(shoulderMonolithGeo, obsidianMat);
        shoulderPlate.position.set(side * 0.56, 0.68, -0.06);
        shoulderPlate.rotation.set(-0.34, side * 0.28, -side * 0.62);
        bodyRoot.add(shoulderPlate);

        const goldEdgeBar = new THREE.Mesh(
          cachedGeo('vsovereign_shoulder_gold_bar', () => new THREE.BoxGeometry(0.055, 0.56, 0.075)),
          sovereignGoldMat
        );
        goldEdgeBar.position.set(side * 0.68, 0.72, 0.02);
        goldEdgeBar.rotation.z = -side * 0.34;
        bodyRoot.add(goldEdgeBar);
      }

      // 3 Tiered Pairs of Golden Filigree Ribs arching around monolith & cradling core
      const filigreeRibGeo = cachedGeo('vsovereign_gold_rib', () =>
        createTaperedTubeGeo(
          [
            [0.54, 0.22, -0.08],
            [0.5, 0.08, 0.24],
            [0.32, -0.06, 0.38],
            [0.12, -0.14, 0.32],
          ],
          (t) => 0.038 * (1 - t * 0.52),
          10,
          6,
          [0.85, 1.25]
        )
      );
      const ribOffsetsY = [0.56, 0.32, 0.08];
      const ribScales = [1.06, 0.96, 0.8];
      for (let r = 0; r < 3; r++) {
        for (const side of [-1, 1]) {
          const rib = new THREE.Mesh(filigreeRibGeo, sovereignGoldMat);
          rib.position.set(0, ribOffsetsY[r], 0);
          rib.scale.set(side * ribScales[r], ribScales[r], ribScales[r]);
          bodyRoot.add(rib);
        }
      }

      // Golden vertical spine & lower obsidian obelisk filigree trim bands
      for (const gy of [-0.36, -0.12, 0.86]) {
        const trimBand = new THREE.Mesh(
          cachedGeo(`vsovereign_band_${gy}`, () =>
            new THREE.TorusGeometry(gy > 0 ? 0.36 : gy > -0.2 ? 0.33 : 0.2, 0.026, 6, 6)
          ),
          sovereignGoldMat
        );
        trimBand.rotation.x = Math.PI / 2;
        trimBand.position.y = gy;
        bodyRoot.add(trimBand);
      }

      // 2. Glowing Crimson-Violet Singularity Core Sphere (GLSL Energy Core)
      const coreGroup = new THREE.Group();
      coreGroup.position.set(0, 0.34, 0.28);
      bodyRoot.add(coreGroup);

      const singularityCoreMat = createEnergyCoreMaterial('#c084fc', '#9f1239');
      singularityCoreMat.uniforms.uIntensity.value = 1.2;
      shaderMaterials.push(singularityCoreMat);

      const singularitySphere = new THREE.Mesh(
        cachedGeo('vsovereign_singularity_sphere', () => new THREE.SphereGeometry(0.28, 18, 14)),
        singularityCoreMat
      );
      coreGroup.add(singularitySphere);

      // Brushed-gold + crimson-violet eclipse containment bezel framing the singularity
      const coreGoldBezel = new THREE.Mesh(
        cachedGeo('vsovereign_core_bezel', () => new THREE.TorusGeometry(0.34, 0.032, 8, 24)),
        sovereignGoldMat
      );
      coreGroup.add(coreGoldBezel);

      const coreGlowBand = new THREE.Mesh(
        cachedGeo('vsovereign_core_glow_band', () => new THREE.TorusGeometry(0.305, 0.016, 6, 24)),
        crimsonEmissiveMat
      );
      coreGlowBand.position.z = 0.025;
      coreGroup.add(coreGlowBand);

      // Tight focused crimson-violet aura sprite (subtle & clean — no bloom washout!)
      const coreSprite = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: getGlowSpriteTexture(),
          color: '#c084fc',
          transparent: true,
          opacity: 0.26,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        })
      );
      coreSprite.scale.set(0.92, 0.92, 1);
      coreSprite.position.z = 0.14;
      coreGroup.add(coreSprite);
      noShadowMeshes.push(coreSprite);

      // 3. THREE Counter-Rotating Tilted Void Eclipse Rings (TorusGeometry)
      const ringsCenter = new THREE.Group();
      ringsCenter.position.set(0, 0.34, 0);
      bodyRoot.add(ringsCenter);

      // Ring 1 (Inner): Obsidian & golden-amber emissive eclipse ring
      const eclipseRing1 = new THREE.Group();
      eclipseRing1.rotation.set(0.46, 0, 0.22);
      ringsCenter.add(eclipseRing1);

      const r1Main = new THREE.Mesh(
        cachedGeo('vsovereign_ring1_main', () => new THREE.TorusGeometry(0.76, 0.036, 8, 36)),
        darkMonolithMat
      );
      r1Main.rotation.x = Math.PI / 2;
      eclipseRing1.add(r1Main);

      const r1Accent = new THREE.Mesh(
        cachedGeo('vsovereign_ring1_glow', () => new THREE.TorusGeometry(0.72, 0.015, 6, 36)),
        goldEmissiveMat
      );
      r1Accent.rotation.x = Math.PI / 2;
      eclipseRing1.add(r1Accent);

      const rNodeGeo = cachedGeo('vsovereign_ring_node', () => new THREE.OctahedronGeometry(0.075, 0));
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * Math.PI * 2;
        const node = new THREE.Mesh(rNodeGeo, i % 2 === 0 ? goldEmissiveMat : violetEmissiveMat);
        node.position.set(Math.cos(a) * 0.76, 0, Math.sin(a) * 0.76);
        eclipseRing1.add(node);
      }

      // Ring 2 (Middle): Brushed gold & violet-accented counter-rotating eclipse ring
      const eclipseRing2 = new THREE.Group();
      eclipseRing2.rotation.set(-0.52, 0, 0.34);
      ringsCenter.add(eclipseRing2);

      const r2Main = new THREE.Mesh(
        cachedGeo('vsovereign_ring2_main', () => new THREE.TorusGeometry(1.04, 0.04, 8, 40)),
        sovereignGoldMat
      );
      r2Main.rotation.x = Math.PI / 2;
      eclipseRing2.add(r2Main);

      const r2Accent = new THREE.Mesh(
        cachedGeo('vsovereign_ring2_glow', () => new THREE.TorusGeometry(0.99, 0.017, 6, 40)),
        violetEmissiveMat
      );
      r2Accent.rotation.x = Math.PI / 2;
      eclipseRing2.add(r2Accent);

      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        const shard = new THREE.Mesh(rNodeGeo, i % 2 === 0 ? violetEmissiveMat : sovereignGoldMat);
        shard.scale.set(0.7, 1.45, 0.7);
        shard.position.set(Math.cos(a) * 1.07, 0, Math.sin(a) * 1.07);
        eclipseRing2.add(shard);
      }

      // Ring 3 (Outer): Grand obsidian & brushed-gold celestial Void Eclipse Ring
      const eclipseRing3 = new THREE.Group();
      eclipseRing3.rotation.set(0.32, 0, -0.44);
      ringsCenter.add(eclipseRing3);

      const r3Main = new THREE.Mesh(
        cachedGeo('vsovereign_ring3_main', () => new THREE.TorusGeometry(1.32, 0.042, 8, 48)),
        obsidianMat
      );
      r3Main.rotation.x = Math.PI / 2;
      eclipseRing3.add(r3Main);

      const r3GoldTrim = new THREE.Mesh(
        cachedGeo('vsovereign_ring3_gold', () => new THREE.TorusGeometry(1.36, 0.018, 6, 48)),
        sovereignGoldMat
      );
      r3GoldTrim.rotation.x = Math.PI / 2;
      eclipseRing3.add(r3GoldTrim);

      const r3DashGeo = cachedGeo('vsovereign_ring3_dash', () =>
        new THREE.TorusGeometry(1.28, 0.016, 6, 8, Math.PI / 14)
      );
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        const dash = new THREE.Mesh(
          r3DashGeo,
          i % 2 === 0 ? goldEmissiveMat : violetEmissiveMat
        );
        dash.rotation.x = Math.PI / 2;
        dash.rotation.z = a;
        eclipseRing3.add(dash);
      }

      // 4. Celestial Monolith Helm + Levitating Spiked Crown Spires Above Head
      const helmGroup = new THREE.Group();
      helmGroup.position.set(0, 1.08, 0.06);
      bodyRoot.add(helmGroup);

      const helmCore = new THREE.Mesh(
        cachedGeo('vsovereign_helm', () => new THREE.CylinderGeometry(0.18, 0.24, 0.36, 6)),
        darkMonolithMat
      );
      helmGroup.add(helmCore);

      const helmFaceMask = new THREE.Mesh(
        cachedGeo('vsovereign_face_mask', () => new THREE.ConeGeometry(0.18, 0.34, 4)),
        sovereignGoldMat
      );
      helmFaceMask.rotation.x = Math.PI;
      helmFaceMask.position.set(0, -0.02, 0.12);
      helmFaceMask.scale.set(0.85, 1.0, 0.55);
      helmGroup.add(helmFaceMask);

      const helmEyeSlit = new THREE.Mesh(
        cachedGeo('vsovereign_helm_eye', () => new THREE.OctahedronGeometry(0.062, 0)),
        crimsonEmissiveMat
      );
      helmEyeSlit.scale.set(0.45, 1.65, 0.5);
      helmEyeSlit.position.set(0, 0.03, 0.21);
      helmGroup.add(helmEyeSlit);

      // Levitating Spiked Crown Spires hovering cleanly above the head
      const crownPivot = new THREE.Group();
      crownPivot.position.set(0, 1.38, 0.04);
      bodyRoot.add(crownPivot);

      const crownSpireGeo = cachedGeo('vsovereign_crown_spire', () =>
        createTaperedTubeGeo(
          [
            [0, 0, 0],
            [0.04, 0.24, -0.02],
            [0.01, 0.52, 0.06],
          ],
          (t) => 0.058 * (1 - t * 0.88),
          8,
          5
        )
      );
      const spireAngles = [-0.85, -0.42, 0, 0.42, 0.85];
      const spireScales = [0.76, 0.94, 1.22, 0.94, 0.76];
      for (let i = 0; i < spireAngles.length; i++) {
        const ang = spireAngles[i];
        const spireWrap = new THREE.Group();
        spireWrap.position.set(Math.sin(ang) * 0.32, 0, -Math.cos(ang) * 0.14 + 0.06);
        spireWrap.rotation.z = -ang * 0.35;
        spireWrap.scale.setScalar(spireScales[i]);

        const spireObs = new THREE.Mesh(crownSpireGeo, obsidianMat);
        spireWrap.add(spireObs);

        const spireGoldBase = new THREE.Mesh(
          cachedGeo('vsovereign_crown_collar', () => new THREE.OctahedronGeometry(0.055, 0)),
          i === 2 ? goldEmissiveMat : sovereignGoldMat
        );
        spireGoldBase.scale.set(1.0, 1.5, 0.75);
        spireGoldBase.position.y = 0.04;
        spireWrap.add(spireGoldBase);

        crownPivot.add(spireWrap);
      }

      // Floating Eclipse Apex Diamond hovering inside the crown spires
      const crownApexCrystal = new THREE.Mesh(
        cachedGeo('vsovereign_crown_apex', () => new THREE.OctahedronGeometry(0.11, 0)),
        violetEmissiveMat
      );
      crownApexCrystal.scale.set(0.72, 1.65, 0.72);
      crownApexCrystal.position.set(0, 0.34, 0.12);
      crownPivot.add(crownApexCrystal);

      // 5. Twin Flanking Hovering Void Obelisk Shields orbiting gently
      const obeliskOrbitGroup = new THREE.Group();
      obeliskOrbitGroup.position.set(0, 0.28, 0);
      bodyRoot.add(obeliskOrbitGroup);

      const obeliskBodyGeo = cachedGeo('vsovereign_obelisk_body', () =>
        createLatheProfile(
          [
            [0.015, -0.56],
            [0.14, -0.34],
            [0.2, 0.0],
            [0.18, 0.36],
            [0.015, 0.62],
          ],
          4,
          [0.85, 1.0, 0.45]
        )
      );
      const obeliskSlitGeo = cachedGeo('vsovereign_obelisk_slit', () =>
        new THREE.BoxGeometry(0.055, 0.66, 0.2)
      );
      const obeliskCollarGeo = cachedGeo('vsovereign_obelisk_collar', () =>
        new THREE.BoxGeometry(0.32, 0.055, 0.16)
      );

      const obeliskShields: THREE.Group[] = [];
      for (const side of [-1, 1] as const) {
        const shield = new THREE.Group();
        shield.position.set(side * 1.46, 0, 0.12);
        shield.rotation.y = -side * 0.24;

        shield.add(new THREE.Mesh(obeliskBodyGeo, obsidianMat));

        const coreSlit = new THREE.Mesh(
          obeliskSlitGeo,
          side < 0 ? violetEmissiveMat : goldEmissiveMat
        );
        shield.add(coreSlit);

        for (const cy of [-0.22, 0.22]) {
          const band = new THREE.Mesh(obeliskCollarGeo, sovereignGoldMat);
          band.position.y = cy;
          shield.add(band);
        }

        const topCap = new THREE.Mesh(rNodeGeo, goldEmissiveMat);
        topCap.scale.set(0.65, 1.35, 0.65);
        topCap.position.y = 0.68;
        shield.add(topCap);

        obeliskOrbitGroup.add(shield);
        obeliskShields.push(shield);
      }

      bodyRoot.scale.setScalar(cfg.visualScale);
      hpBarY = 10.6;
      hpBarWidth = 5.8;
      hpBarHeight = 0.38;

      animators.push((time, _dt, moveSpeed) => {
        // Towering majestic celestial levitation (~2.8m hover height)
        bodyRoot.position.y = 2.8 + Math.sin(time * 1.65) * 0.26;
        bodyRoot.rotation.z = Math.sin(time * 0.85) * 0.03;
        bodyRoot.rotation.x = Math.min(0.08, moveSpeed * 0.015);

        // Pulsing crimson-violet singularity core
        const corePulse = 1 + Math.sin(time * 3.8) * 0.075;
        singularitySphere.scale.setScalar(corePulse);
        coreGoldBezel.rotation.z = time * 0.8;

        // 3 counter-rotating tilted Void Eclipse Rings
        eclipseRing1.rotation.y = time * 1.55;
        eclipseRing1.rotation.z = 0.22 + Math.sin(time * 1.1) * 0.12;

        eclipseRing2.rotation.y = -time * 1.1;
        eclipseRing2.rotation.x = -0.52 + Math.cos(time * 0.9) * 0.14;

        eclipseRing3.rotation.y = time * 0.68;
        eclipseRing3.rotation.z = -0.44 + Math.sin(time * 0.72) * 0.1;

        // Levitating spiked crown & apex diamond
        crownPivot.position.y = 1.38 + Math.sin(time * 2.4) * 0.06;
        crownApexCrystal.rotation.y = time * 2.5;
        crownApexCrystal.position.y = 0.34 + Math.sin(time * 3.2) * 0.05;

        // Twin flanking Void Obelisk shields gently orbiting & hovering
        obeliskOrbitGroup.rotation.y = Math.sin(time * 0.65) * 0.55;
        obeliskShields[0].position.y = Math.sin(time * 2.2) * 0.14;
        obeliskShields[0].rotation.z = 0.06 + Math.sin(time * 1.6) * 0.05;
        obeliskShields[1].position.y = Math.sin(time * 2.2 + Math.PI) * 0.14;
        obeliskShields[1].rotation.z = -0.06 - Math.sin(time * 1.6) * 0.05;
      });
      break;
    }
  }

  // Enable real shadows on sculpted anatomy, then exclude additive FX / holo bands
  enableShadows(bodyRoot, true, true);
  for (const fx of noShadowMeshes) {
    fx.castShadow = false;
    fx.receiveShadow = false;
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
          // Punchy ember rim flash preserving glossy obsidian armor & magma vents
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
    // Keep floating HP bar cleanly facing camera regardless of enemy yaw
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
