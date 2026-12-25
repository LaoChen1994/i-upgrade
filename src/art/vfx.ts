// ============================================================================
// LAST BEACON: ASHES OF TERRA (《最后信标：地球余烬》)
// AAA Layered Real-Time 3D Combat & Ability VFX Engine (Zero External Assets)
// ============================================================================

import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import {
  createAscensionColumnMaterial,
  createShockwaveRingMaterial,
  createTacticalAuraMaterial,
  createVolumetricBeamMaterial,
} from './shaders';
import {
  getGlowSpriteTexture,
  getRingDecalTexture,
  getSoftSmokeTexture,
  getSparkStreakTexture,
} from './textures';

interface ManagedEffect {
  object: THREE.Object3D;
  age: number;
  duration: number;
  ownGeometries: THREE.BufferGeometry[];
  ownMaterials: THREE.Material[];
  update(t: number, dt: number): void;
}

interface SparkParticle {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  gravity: number;
  drag: number;
  age: number;
  duration: number;
  startScale: number;
  elongate: boolean;
  spinSpeed: number;
  yaw: number;
  r: number;
  g: number;
  b: number;
}

interface SmokeParticle {
  sprite: THREE.Sprite;
  mat: THREE.SpriteMaterial;
  vx: number;
  vy: number;
  vz: number;
  drag: number;
  age: number;
  duration: number;
  startScale: number;
  endScale: number;
  maxOpacity: number;
  rotSpeed: number;
}

const MAX_ACTIVE_SPARKS = 420;
const MAX_ACTIVE_SMOKE = 96;

const UP_VEC = new THREE.Vector3(0, 1, 0);
const RIGHT_VEC = new THREE.Vector3(1, 0, 0);
const TEMP_DIR = new THREE.Vector3();
const TEMP_MID = new THREE.Vector3();
const TEMP_COLOR = new THREE.Color();
const TEMP_COLOR_B = new THREE.Color();
const TEMP_POS = new THREE.Vector3();
const TEMP_QUAT = new THREE.Quaternion();
const TEMP_SCALE = new THREE.Vector3();
const TEMP_MAT4 = new THREE.Matrix4();

function makeHdrColor(colorHex: string, boost = 1.6): THREE.Color {
  return new THREE.Color(colorHex).multiplyScalar(boost);
}

/** Detects icy cyan/blue cryo hues so shockwaves automatically layer frost mist & crystal shards */
function isCryoHue(colorHex: string): boolean {
  const c = new THREE.Color(colorHex);
  const hsl = { h: 0, s: 0, l: 0 };
  c.getHSL(hsl);
  return hsl.h >= 0.48 && hsl.h <= 0.62 && hsl.s >= 0.45 && hsl.l >= 0.48;
}

/**
 * Builds a crossed-quad 3D ribbon along a polyline so lightning bolts have real world-space
 * thickness from every camera angle (avoiding WebGL's 1px lineWidth limitation).
 */
function createCrossRibbonGeometry(points: THREE.Vector3[], halfWidth: number): THREE.BufferGeometry {
  const segCount = points.length - 1;
  if (segCount < 1) return new THREE.BufferGeometry();

  // 2 orthogonal ribbons per polyline -> 4 vertices per sample point
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  const tangent = new THREE.Vector3();
  const sideA = new THREE.Vector3();
  const sideB = new THREE.Vector3();

  for (let i = 0; i < points.length; i++) {
    if (i === 0) {
      tangent.subVectors(points[1], points[0]);
    } else if (i === points.length - 1) {
      tangent.subVectors(points[i], points[i - 1]);
    } else {
      tangent.subVectors(points[i + 1], points[i - 1]);
    }
    if (tangent.lengthSq() < 1e-6) tangent.set(0, 1, 0);
    else tangent.normalize();

    const ref = Math.abs(tangent.y) > 0.9 ? RIGHT_VEC : UP_VEC;
    sideA.crossVectors(tangent, ref).normalize();
    sideB.crossVectors(tangent, sideA).normalize();

    // Subtle taper at very start and end of bolt
    const frac = i / segCount;
    const taper = 0.55 + 0.45 * Math.sin(frac * Math.PI);
    const w = halfWidth * taper;

    const p = points[i];
    // Ribbon A (-sideA, +sideA)
    positions.push(
      p.x - sideA.x * w,
      p.y - sideA.y * w,
      p.z - sideA.z * w,
      p.x + sideA.x * w,
      p.y + sideA.y * w,
      p.z + sideA.z * w
    );
    uvs.push(frac, 0, frac, 1);

    // Ribbon B (-sideB, +sideB)
    positions.push(
      p.x - sideB.x * w,
      p.y - sideB.y * w,
      p.z - sideB.z * w,
      p.x + sideB.x * w,
      p.y + sideB.y * w,
      p.z + sideB.z * w
    );
    uvs.push(frac, 0, frac, 1);
  }

  for (let i = 0; i < segCount; i++) {
    const a = i * 4;
    const b = (i + 1) * 4;
    // Ribbon A quad
    indices.push(a, a + 1, b, a + 1, b + 1, b);
    // Ribbon B quad
    indices.push(a + 2, a + 3, b + 2, a + 3, b + 3, b + 2);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  return geo;
}

/** Builds a crossed orthogonal double-quad oriented along +Y (length 1) for volumetric plasma streaks */
function createCrossedTracerGeometry(): THREE.BufferGeometry {
  // UV.x runs along length (0 = tail at y=-0.5, 1 = nose at y=+0.5) to match getSparkStreakTexture()
  const positions = new Float32Array([
    // Plane XY
    -0.5, -0.5, 0,
     0.5, -0.5, 0,
     0.5,  0.5, 0,
    -0.5,  0.5, 0,
    // Plane ZY
    0, -0.5, -0.5,
    0, -0.5,  0.5,
    0,  0.5,  0.5,
    0,  0.5, -0.5,
  ]);
  const uvs = new Float32Array([
    0, 0,
    0, 1,
    1, 1,
    1, 0,
    0, 0,
    0, 1,
    1, 1,
    1, 0,
  ]);
  const indices = [0, 1, 2, 0, 2, 3, 4, 5, 6, 4, 6, 7];

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  return geo;
}

/** Builds a lean beveled vertical mech torso+shoulder chevron prism silhouette facing +Z */
function createDashGhostSilhouetteGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const pushPart = (raw: THREE.BufferGeometry): void => {
    const g = raw.index ? raw.toNonIndexed() : raw.clone();
    raw.dispose();
    if (!g.attributes.normal) g.computeVertexNormals();
    if (!g.attributes.uv) {
      g.setAttribute(
        'uv',
        new THREE.Float32BufferAttribute(new Float32Array((g.attributes.position.count) * 2), 2)
      );
    }
    for (const k of Object.keys(g.attributes)) {
      if (k !== 'position' && k !== 'normal' && k !== 'uv') {
        g.deleteAttribute(k);
      }
    }
    parts.push(g);
  };

  // Primary vertical torso + flared shoulder chevron prism (facing +Z with forward dash lean)
  const torsoShape = new THREE.Shape();
  torsoShape.moveTo(0, 0.56);
  torsoShape.lineTo(0.24, 0.88);
  torsoShape.lineTo(0.56, 1.24);
  torsoShape.lineTo(0.46, 1.44);
  torsoShape.lineTo(0.18, 1.38);
  torsoShape.lineTo(0, 1.46);
  torsoShape.lineTo(-0.18, 1.38);
  torsoShape.lineTo(-0.46, 1.44);
  torsoShape.lineTo(-0.56, 1.24);
  torsoShape.lineTo(-0.24, 0.88);
  torsoShape.closePath();

  const torso = new THREE.ExtrudeGeometry(torsoShape, {
    depth: 0.24,
    bevelEnabled: true,
    bevelThickness: 0.06,
    bevelSize: 0.035,
    bevelSegments: 1,
    curveSegments: 1,
  });
  torso.translate(0, 0, -0.12);
  torso.rotateX(0.22);
  pushPart(torso);

  // Tapered armored visor crown prism
  const helmShape = new THREE.Shape();
  helmShape.moveTo(0, 1.48);
  helmShape.lineTo(0.19, 1.56);
  helmShape.lineTo(0.14, 1.76);
  helmShape.lineTo(0, 1.82);
  helmShape.lineTo(-0.14, 1.76);
  helmShape.lineTo(-0.19, 1.56);
  helmShape.closePath();

  const helm = new THREE.ExtrudeGeometry(helmShape, {
    depth: 0.22,
    bevelEnabled: true,
    bevelThickness: 0.045,
    bevelSize: 0.025,
    bevelSegments: 1,
    curveSegments: 1,
  });
  helm.translate(0, 0, -0.06);
  helm.rotateX(0.24);
  pushPart(helm);

  // Twin swept-back thruster fin chevrons trailing behind the shoulders
  for (const side of [-1, 1]) {
    const fin = new THREE.BoxGeometry(0.08, 0.34, 0.54);
    fin.rotateX(-0.34);
    fin.rotateY(side * 0.26);
    fin.translate(side * 0.3, 1.24, -0.22);
    pushPart(fin);
  }

  // Lean swept-back leg afterimage wedges
  for (const side of [-1, 1]) {
    const leg = new THREE.CylinderGeometry(0.095, 0.055, 0.68, 5);
    leg.rotateX(-0.36);
    leg.translate(side * 0.16, 0.38, -0.08 - (side > 0 ? 0.08 : -0.04));
    pushPart(leg);
  }

  const merged = mergeGeometries(parts, false);
  for (const g of parts) g.dispose();
  if (!merged) {
    return new THREE.OctahedronGeometry(0.6, 0);
  }
  merged.computeBoundingSphere();
  return merged;
}

/** Builds a sleek flat ground streak chevron arc aligned along +Z (trailing wake toward -Z) */
function createDashGroundStreakGeometry(): THREE.BufferGeometry {
  const outer = new THREE.Shape();
  outer.moveTo(0, 0.58);
  outer.lineTo(0.68, -0.18);
  outer.lineTo(0.46, -1.52);
  outer.lineTo(0.24, -0.58);
  outer.lineTo(0, -1.25);
  outer.lineTo(-0.24, -0.58);
  outer.lineTo(-0.46, -1.52);
  outer.lineTo(-0.68, -0.18);
  outer.closePath();

  const geo = new THREE.ExtrudeGeometry(outer, {
    depth: 0.02,
    bevelEnabled: false,
    curveSegments: 1,
  });
  // Lay flat in XZ plane: shape +Y maps to +Z forward
  geo.rotateX(Math.PI / 2);
  geo.translate(0, 0.01, 0);
  geo.computeVertexNormals();
  geo.computeBoundingSphere();
  return geo;
}

export class VFXSystem {
  private readonly scene: THREE.Scene;
  private readonly root: THREE.Group;
  private readonly effects: ManagedEffect[] = [];
  private readonly sparks: SparkParticle[] = [];
  private readonly smokes: SmokeParticle[] = [];

  // Shared geometries reused across thousands of transient effects (zero GC churn)
  private readonly sparkShardGeo: THREE.OctahedronGeometry;
  private readonly sparkInstMat: THREE.MeshBasicMaterial;
  private readonly sparkInstMesh: THREE.InstancedMesh;
  private readonly fireballGeo: THREE.IcosahedronGeometry;
  private readonly planeRingGeo: THREE.PlaneGeometry;
  private readonly circleGeo: THREE.CircleGeometry;
  private readonly tracerStreakGeo: THREE.BufferGeometry;
  private readonly tracerCoreGeo: THREE.CylinderGeometry;
  private readonly beamCylinderGeo: THREE.CylinderGeometry;
  private readonly ascensionRingGeo: THREE.TorusGeometry;

  // Shared sculpted holographic dash silhouette + ground streak arc (zero per-call geometry alloc)
  private readonly ghostSilhouetteGeo: THREE.BufferGeometry;
  private readonly ghostStreakArcGeo: THREE.BufferGeometry;

  constructor(scene: THREE.Scene) {
    this.scene = scene;
    this.root = new THREE.Group();
    this.root.name = 'VFXSystemRoot';
    this.scene.add(this.root);

    // Tapered elongated diamond shard for glowing sparks, embers & cryo shards
    this.sparkShardGeo = new THREE.OctahedronGeometry(0.55, 0);
    this.sparkShardGeo.scale(0.42, 1.55, 0.42);

    // Single InstancedMesh for ALL 420 active sparks (1 Draw Call, Zero per-spark Material GC)
    this.sparkInstMat = new THREE.MeshBasicMaterial({
      color: '#ffffff',
      transparent: true,
      opacity: 1,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
    });
    this.sparkInstMesh = new THREE.InstancedMesh(
      this.sparkShardGeo,
      this.sparkInstMat,
      MAX_ACTIVE_SPARKS
    );
    this.sparkInstMesh.count = 0;
    this.sparkInstMesh.frustumCulled = false;
    this.sparkInstMesh.castShadow = false;
    this.sparkInstMesh.receiveShadow = false;
    this.root.add(this.sparkInstMesh);

    // Faceted low-poly plasma fireball sphere
    this.fireballGeo = new THREE.IcosahedronGeometry(1, 1);

    this.planeRingGeo = new THREE.PlaneGeometry(2, 2);
    this.planeRingGeo.rotateX(-Math.PI / 2);

    this.circleGeo = new THREE.CircleGeometry(1, 32);
    this.circleGeo.rotateX(-Math.PI / 2);

    this.tracerStreakGeo = createCrossedTracerGeometry();
    this.tracerCoreGeo = new THREE.CylinderGeometry(0.18, 0.08, 0.88, 6, 1, true);

    // High-segment open cylinder with clean radial UVs for volumetric GLSL beam shaders
    this.beamCylinderGeo = new THREE.CylinderGeometry(1, 1, 1, 24, 1, true);

    // Sculpted 3D rising energy halo ring shared across all Level-Up / Ascension pillars
    this.ascensionRingGeo = new THREE.TorusGeometry(1.0, 0.032, 8, 48);
    this.ascensionRingGeo.rotateX(Math.PI / 2);

    // Shared beveled holographic mech dash chevron prism + ground streak arc
    this.ghostSilhouetteGeo = createDashGhostSilhouetteGeometry();
    this.ghostStreakArcGeo = createDashGroundStreakGeometry();
  }

  // --------------------------------------------------------------------------
  // Internal Helper: Billowing Volumetric Smoke / Cryo Mist Puff
  // --------------------------------------------------------------------------
  private spawnSmokePuff(
    pos: THREE.Vector3,
    options: {
      colorHex: string;
      vx: number;
      vy: number;
      vz: number;
      startScale: number;
      endScale: number;
      duration: number;
      opacity: number;
      additive?: boolean;
      drag?: number;
    }
  ): void {
    if (this.smokes.length >= MAX_ACTIVE_SMOKE) {
      // Recycle oldest puff smoothly under heavy combat load
      const oldest = this.smokes.shift();
      if (oldest) {
        this.root.remove(oldest.sprite);
        oldest.mat.dispose();
      }
    }

    const mat = new THREE.SpriteMaterial({
      map: getSoftSmokeTexture(),
      color: options.additive
        ? makeHdrColor(options.colorHex, 1.15)
        : new THREE.Color(options.colorHex),
      transparent: true,
      opacity: 0,
      blending: options.additive ? THREE.AdditiveBlending : THREE.NormalBlending,
      depthWrite: false,
      rotation: Math.random() * Math.PI * 2,
    });

    const sprite = new THREE.Sprite(mat);
    sprite.position.copy(pos);
    sprite.scale.setScalar(options.startScale);
    sprite.renderOrder = options.additive ? 6 : 3;
    this.root.add(sprite);

    this.smokes.push({
      sprite,
      mat,
      vx: options.vx,
      vy: options.vy,
      vz: options.vz,
      drag: options.drag ?? 1.85,
      age: 0,
      duration: options.duration,
      startScale: options.startScale,
      endScale: options.endScale,
      maxOpacity: options.opacity,
      rotSpeed: (Math.random() - 0.5) * 1.6,
    });
  }

  // --------------------------------------------------------------------------
  // 1. Directional / Radial HDR Glowing Spark & Shard Burst
  // --------------------------------------------------------------------------
  public spawnBurst(
    pos: THREE.Vector3,
    colorHex: string,
    count = 12,
    speed = 8,
    scale = 0.24
  ): void {
    const budget = Math.max(0, MAX_ACTIVE_SPARKS - this.sparks.length);
    const spawnCount = Math.min(count, budget);
    if (spawnCount <= 0) return;

    TEMP_COLOR.set(colorHex).multiplyScalar(1.85);
    const hotR = TEMP_COLOR.r;
    const hotG = TEMP_COLOR.g;
    const hotB = TEMP_COLOR.b;
    TEMP_COLOR_B.set('#ffffff').lerp(TEMP_COLOR.set(colorHex), 0.35).multiplyScalar(2.0);
    const coreR = TEMP_COLOR_B.r;
    const coreG = TEMP_COLOR_B.g;
    const coreB = TEMP_COLOR_B.b;

    for (let i = 0; i < spawnCount; i++) {
      const isHotCore = i % 3 === 0;
      const startScale = scale * (0.65 + Math.random() * 0.8);

      const theta = Math.random() * Math.PI * 2;
      const elev = 0.22 + Math.random() * 0.92;
      const spd = speed * (0.45 + Math.random() * 0.85);

      const vx = Math.cos(theta) * Math.cos(elev) * spd;
      const vy = Math.sin(elev) * spd + 1.6;
      const vz = Math.sin(theta) * Math.cos(elev) * spd;

      this.sparks.push({
        x: pos.x,
        y: pos.y,
        z: pos.z,
        vx,
        vy,
        vz,
        gravity: 16.5,
        drag: 2.0,
        age: 0,
        duration: 0.3 + Math.random() * 0.38,
        startScale,
        elongate: true,
        spinSpeed: (Math.random() - 0.5) * 10,
        yaw: Math.random() * Math.PI * 2,
        r: isHotCore ? coreR : hotR,
        g: isHotCore ? coreG : hotG,
        b: isHotCore ? coreB : hotB,
      });
    }
  }

  // --------------------------------------------------------------------------
  // 2. Infinite-Resolution Procedural GLSL Shockwave (+ Cryo Frost Mist & Ice Shards)
  // --------------------------------------------------------------------------
  public spawnShockwave(
    pos: THREE.Vector3,
    maxRadius: number,
    colorHex: string,
    duration = 0.45
  ): void {
    const group = new THREE.Group();
    group.position.set(pos.x, Math.max(0.11, pos.y + 0.08), pos.z);

    // Infinite-resolution procedural GLSL shockwave ring (razor-sharp at 2m..44m, animated plasma wake)
    const ringMat = createShockwaveRingMaterial(colorHex);
    const ring = new THREE.Mesh(this.planeRingGeo, ringMat);
    ring.scale.set(0.2, 1, 0.2);
    ring.renderOrder = 5;
    group.add(ring);

    this.root.add(group);
    let elapsed = 0;

    this.effects.push({
      object: group,
      age: 0,
      duration,
      ownGeometries: [],
      ownMaterials: [ringMat],
      update: (t, dt) => {
        elapsed += dt;
        const ease = 1 - Math.pow(1 - t, 3);
        const r = Math.max(0.22, maxRadius * ease);
        ring.scale.set(r, 1, r);
        ringMat.uniforms.uTime.value = elapsed * 2.2;
        ringMat.uniforms.uProgress.value = t;
        ringMat.uniforms.uOpacity.value = Math.pow(1 - t, 1.25) * 0.96;
      },
    });

    // Cryo Shockwave enhancement: swirling icy frost mist puffs + sparkling crystal shards!
    if (isCryoHue(colorHex) && maxRadius >= 1.8) {
      const mistCount = Math.min(8, Math.max(4, Math.round(maxRadius * 1.1)));
      for (let i = 0; i < mistCount; i++) {
        const a = (i / mistCount) * Math.PI * 2 + Math.random() * 0.5;
        const rad = maxRadius * (0.18 + Math.random() * 0.42);
        const speed = 1.6 + Math.random() * 2.2;
        this.spawnSmokePuff(
          new THREE.Vector3(pos.x + Math.cos(a) * rad, Math.max(0.35, pos.y + 0.25), pos.z + Math.sin(a) * rad),
          {
            colorHex: i % 2 === 0 ? '#bae6fd' : '#67e8f9',
            vx: Math.cos(a + 0.55) * speed,
            vy: 0.9 + Math.random() * 1.1,
            vz: Math.sin(a + 0.55) * speed,
            startScale: 0.75 + Math.random() * 0.45,
            endScale: 2.1 + maxRadius * 0.28,
            duration: 0.55 + Math.random() * 0.35,
            opacity: 0.42,
            additive: true,
            drag: 2.4,
          }
        );
      }

      // Sparkling frost crystal shards
      this.spawnBurst(
        new THREE.Vector3(pos.x, Math.max(0.35, pos.y + 0.2), pos.z),
        '#e0f2fe',
        Math.min(10, Math.round(4 + maxRadius)),
        5.5 + maxRadius * 0.5,
        0.18
      );
    }
  }

  // --------------------------------------------------------------------------
  // 3. Multi-Layered AAA Explosion
  //    (HDR Flash Sprite + Faceted Fireball + Billowing Smoke + Shockwave + Embers + Scorch)
  // --------------------------------------------------------------------------
  public spawnExplosion(pos: THREE.Vector3, radius: number, colorHex = '#fb923c'): void {
    const clampedR = Math.max(1.2, radius);
    const expGroup = new THREE.Group();
    expGroup.position.set(pos.x, Math.max(0.35, pos.y), pos.z);

    // Layer 1: Blinding HDR flash flare sprite (blasts bloom for ~140ms)
    const flashMat = new THREE.SpriteMaterial({
      map: getGlowSpriteTexture(),
      color: new THREE.Color(2.6, 2.35, 1.9),
      transparent: true,
      opacity: 1.0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const flashSprite = new THREE.Sprite(flashMat);
    flashSprite.scale.setScalar(clampedR * 1.8);
    flashSprite.renderOrder = 8;
    expGroup.add(flashSprite);

    // Layer 2: Faceted plasma fireball shifting from white-gold -> orange -> deep crimson
    const hotGold = new THREE.Color('#fff7d6').multiplyScalar(2.1);
    const midFlame = makeHdrColor(colorHex, 1.65);
    const deepCrimson = new THREE.Color('#7f1d1d').multiplyScalar(1.05);

    const coreMat = new THREE.MeshBasicMaterial({
      color: hotGold.clone(),
      transparent: true,
      opacity: 0.96,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const outerMat = new THREE.MeshBasicMaterial({
      color: midFlame.clone(),
      transparent: true,
      opacity: 0.85,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });

    const coreSphere = new THREE.Mesh(this.fireballGeo, coreMat);
    const outerSphere = new THREE.Mesh(this.fireballGeo, outerMat);
    outerSphere.rotation.set(Math.random() * 3, Math.random() * 3, Math.random() * 3);
    expGroup.add(coreSphere, outerSphere);

    this.root.add(expGroup);

    const duration = 0.44 + Math.min(0.36, clampedR * 0.045);
    this.effects.push({
      object: expGroup,
      age: 0,
      duration,
      ownGeometries: [],
      ownMaterials: [flashMat, coreMat, outerMat],
      update: (t, dt) => {
        const ease = 1 - Math.pow(1 - t, 3);
        const rOuter = clampedR * 0.62 * (0.24 + ease * 0.88);
        const rCore = clampedR * 0.40 * (0.22 + ease * 0.72);

        outerSphere.scale.setScalar(rOuter);
        outerSphere.rotation.y += dt * 2.4;
        outerSphere.rotation.x += dt * 1.5;

        coreSphere.scale.setScalar(rCore);
        coreSphere.rotation.y -= dt * 3.6;

        // Blinding flash peaks immediately and dies swiftly
        const flashFade = Math.max(0, 1 - t * 2.8);
        flashMat.opacity = flashFade * flashFade;
        flashSprite.scale.setScalar(clampedR * (1.45 + t * 1.8));

        // Fireball cools from incandescent gold -> flame orange -> crimson ember
        if (t < 0.42) {
          const p = t / 0.42;
          outerMat.color.copy(hotGold).lerp(midFlame, p);
        } else {
          const p = (t - 0.42) / 0.58;
          outerMat.color.copy(midFlame).lerp(deepCrimson, p);
        }
        coreMat.opacity = Math.max(0, (1 - t * 1.55) * 0.96);
        outerMat.opacity = Math.pow(1 - t, 1.35) * 0.85;
      },
    });

    // Layer 3: Soft billowing dark charcoal/ash smoke puffs (gives real explosion weight!)
    const smokeCount = Math.min(9, Math.max(4, Math.round(3 + clampedR * 1.1)));
    for (let i = 0; i < smokeCount; i++) {
      const a = (i / smokeCount) * Math.PI * 2 + (Math.random() - 0.5) * 0.7;
      const dist = clampedR * (0.1 + Math.random() * 0.36);
      const speed = 1.4 + clampedR * 0.45 * (0.5 + Math.random() * 0.8);
      this.spawnSmokePuff(
        new THREE.Vector3(
          pos.x + Math.cos(a) * dist,
          Math.max(0.45, pos.y + 0.25 + Math.random() * 0.4),
          pos.z + Math.sin(a) * dist
        ),
        {
          colorHex: i % 3 === 0 ? '#3f3530' : '#262120',
          vx: Math.cos(a) * speed,
          vy: 1.8 + Math.random() * 2.2,
          vz: Math.sin(a) * speed,
          startScale: clampedR * (0.42 + Math.random() * 0.24),
          endScale: clampedR * (1.15 + Math.random() * 0.55),
          duration: 0.85 + Math.random() * 0.55,
          opacity: 0.62,
          additive: false,
          drag: 2.2,
        }
      );
    }

    // Layer 4: Temporary scorched ground crater + glowing ember rim cooling over 1.4s
    const scorchGroup = new THREE.Group();
    scorchGroup.position.set(pos.x, 0.09, pos.z);

    const sootMat = new THREE.MeshBasicMaterial({
      map: getGlowSpriteTexture(),
      color: '#171210',
      transparent: true,
      opacity: 0.62,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const sootMesh = new THREE.Mesh(this.planeRingGeo, sootMat);
    sootMesh.scale.set(clampedR * 0.92, 1, clampedR * 0.92);
    sootMesh.renderOrder = 1;
    scorchGroup.add(sootMesh);

    const emberMat = new THREE.MeshBasicMaterial({
      map: getGlowSpriteTexture(),
      color: makeHdrColor(colorHex, 1.45),
      transparent: true,
      opacity: 0.78,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const emberMesh = new THREE.Mesh(this.planeRingGeo, emberMat);
    emberMesh.position.y = 0.01;
    emberMesh.scale.set(clampedR * 0.72, 1, clampedR * 0.72);
    emberMesh.renderOrder = 2;
    scorchGroup.add(emberMesh);

    this.root.add(scorchGroup);
    this.effects.push({
      object: scorchGroup,
      age: 0,
      duration: 1.45,
      ownGeometries: [],
      ownMaterials: [sootMat, emberMat],
      update: (t) => {
        emberMat.opacity = Math.pow(Math.max(0, 1 - t * 1.45), 1.6) * 0.78;
        sootMat.opacity = (t < 0.55 ? 1 : (1 - t) / 0.45) * 0.58;
      },
    });

    // Layer 5: Ground shockwave ring
    this.spawnShockwave(pos, clampedR * 1.2, colorHex, duration * 1.15);

    // Layer 6: 18-28 flying glowing HDR ember sparks
    const sparkCount = Math.min(28, Math.max(18, Math.round(14 + clampedR * 2.8)));
    this.spawnBurst(
      new THREE.Vector3(pos.x, Math.max(0.45, pos.y + 0.15), pos.z),
      colorHex,
      sparkCount,
      8.5 + clampedR * 1.6,
      0.24 + Math.min(0.22, clampedR * 0.03)
    );
  }

  // --------------------------------------------------------------------------
  // 4. Dual-Layer 3D Jagged Chain Lightning Ribbons + Branches + Impact Burst
  // --------------------------------------------------------------------------
  public spawnLightning(
    from: THREE.Vector3,
    to: THREE.Vector3,
    colorHex = '#c084fc'
  ): void {
    const boltGroup = new THREE.Group();
    const ownGeometries: THREE.BufferGeometry[] = [];
    const ownMaterials: THREE.Material[] = [];

    const buildJaggedPoints = (
      start: THREE.Vector3,
      end: THREE.Vector3,
      segments: number,
      jitter: number
    ): THREE.Vector3[] => {
      const pts: THREE.Vector3[] = [start.clone()];
      const dir = new THREE.Vector3().subVectors(end, start);
      const len = dir.length();
      if (len < 0.02) {
        pts.push(end.clone());
        return pts;
      }
      const perpA = new THREE.Vector3(-dir.z, 0, dir.x);
      if (perpA.lengthSq() < 0.001) perpA.set(1, 0, 0);
      else perpA.normalize();
      const perpB = new THREE.Vector3().crossVectors(dir, perpA).normalize();

      for (let i = 1; i < segments; i++) {
        const frac = i / segments;
        const p = new THREE.Vector3().lerpVectors(start, end, frac);
        const envelope = Math.sin(frac * Math.PI);
        const jA = (Math.random() - 0.5) * 2 * jitter * envelope;
        const jB = (Math.random() - 0.5) * 2 * jitter * envelope;
        p.addScaledVector(perpA, jA).addScaledVector(perpB, jB);
        pts.push(p);
      }
      pts.push(end.clone());
      return pts;
    };

    const dist = from.distanceTo(to);
    const segments = Math.max(6, Math.min(13, Math.round(dist * 0.95)));
    const mainPts = buildJaggedPoints(from, to, segments, Math.min(1.15, 0.28 + dist * 0.065));

    // Inner razor-sharp HDR white plasma ribbon
    const coreGeo = createCrossRibbonGeometry(mainPts, 0.055);
    const coreMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(2.4, 2.45, 2.65),
      transparent: true,
      opacity: 1.0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    boltGroup.add(new THREE.Mesh(coreGeo, coreMat));
    ownGeometries.push(coreGeo);
    ownMaterials.push(coreMat);

    // Wider glowing colored outer energy sheath ribbon
    const sheathGeo = createCrossRibbonGeometry(mainPts, 0.19);
    const sheathMat = new THREE.MeshBasicMaterial({
      color: makeHdrColor(colorHex, 1.75),
      transparent: true,
      opacity: 0.72,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    boltGroup.add(new THREE.Mesh(sheathGeo, sheathMat));
    ownGeometries.push(sheathGeo);
    ownMaterials.push(sheathMat);

    // 2 jagged micro-branches forking off mid-arc
    const branchMat = new THREE.MeshBasicMaterial({
      color: makeHdrColor(colorHex, 1.5),
      transparent: true,
      opacity: 0.85,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    ownMaterials.push(branchMat);

    for (let b = 0; b < 2; b++) {
      const idx = Math.max(
        1,
        Math.min(mainPts.length - 2, Math.floor(mainPts.length * (0.3 + b * 0.35)))
      );
      const forkStart = mainPts[idx];
      const forkLen = Math.min(2.4, Math.max(0.75, dist * 0.25));
      const forkEnd = forkStart
        .clone()
        .add(
          new THREE.Vector3(
            (Math.random() - 0.5) * forkLen * 1.6,
            (Math.random() - 0.35) * forkLen * 1.1,
            (Math.random() - 0.5) * forkLen * 1.6
          )
        );
      const branchPts = buildJaggedPoints(forkStart, forkEnd, 4, 0.28);
      const branchGeo = createCrossRibbonGeometry(branchPts, 0.042);
      boltGroup.add(new THREE.Mesh(branchGeo, branchMat));
      ownGeometries.push(branchGeo);
    }

    // Bright impact arc flare sprite at target point
    const hitFlareMat = new THREE.SpriteMaterial({
      map: getGlowSpriteTexture(),
      color: makeHdrColor(colorHex, 2.0),
      transparent: true,
      opacity: 0.95,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const hitFlare = new THREE.Sprite(hitFlareMat);
    hitFlare.position.copy(to);
    hitFlare.scale.setScalar(1.45);
    boltGroup.add(hitFlare);
    ownMaterials.push(hitFlareMat);

    this.root.add(boltGroup);
    this.effects.push({
      object: boltGroup,
      age: 0,
      duration: 0.2,
      ownGeometries,
      ownMaterials,
      update: (t) => {
        // High-frequency electrical crackle flicker
        const flicker = 0.72 + 0.28 * Math.sin(t * Math.PI * 10);
        const fade = Math.pow(1 - t, 1.3) * flicker;
        coreMat.opacity = fade;
        sheathMat.opacity = fade * 0.75;
        branchMat.opacity = Math.max(0, (1 - t * 1.35)) * 0.85;
        hitFlareMat.opacity = (1 - t) * 0.95;
        hitFlare.scale.setScalar(1.45 * (1 - t * 0.45));
      },
    });

    // Crisp electric impact spark burst at destination
    this.spawnBurst(to, colorHex, 6, 7.5, 0.16);
  }

  // --------------------------------------------------------------------------
  // 5. Elongated Luminous HDR Plasma Streak Tracer
  // --------------------------------------------------------------------------
  public spawnTracer(
    from: THREE.Vector3,
    to: THREE.Vector3,
    colorHex: string,
    width = 0.09
  ): void {
    TEMP_DIR.subVectors(to, from);
    const len = TEMP_DIR.length();
    if (len < 0.05) return;

    const group = new THREE.Group();
    TEMP_MID.addVectors(from, to).multiplyScalar(0.5);
    group.position.copy(TEMP_MID);

    const dirNorm = TEMP_DIR.clone().normalize();
    group.quaternion.setFromUnitVectors(UP_VEC, dirNorm);

    // Outer glowing plasma streak (crossed textured quads with spark streak sprite)
    const streakMat = new THREE.MeshBasicMaterial({
      map: getSparkStreakTexture(),
      color: makeHdrColor(colorHex, 1.9),
      transparent: true,
      opacity: 0.96,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const streakMesh = new THREE.Mesh(this.tracerStreakGeo, streakMat);
    const streakW = Math.max(0.24, width * 3.8);
    streakMesh.scale.set(streakW, len, streakW);
    group.add(streakMesh);

    // Razor-sharp incandescent white inner core filament
    const coreMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(2.2, 2.25, 2.35),
      transparent: true,
      opacity: 0.92,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const coreMesh = new THREE.Mesh(this.tracerCoreGeo, coreMat);
    const coreW = Math.max(0.055, width * 0.95);
    coreMesh.scale.set(coreW, len, coreW);
    group.add(coreMesh);

    this.root.add(group);

    this.effects.push({
      object: group,
      age: 0,
      duration: 0.095,
      ownGeometries: [],
      ownMaterials: [streakMat, coreMat],
      update: (t) => {
        const fade = 1 - t;
        streakMat.opacity = fade * 0.96;
        coreMat.opacity = Math.pow(fade, 1.4) * 0.92;
        const wFactor = 0.45 + fade * 0.55;
        streakMesh.scale.set(streakW * wFactor, len, streakW * wFactor);
        coreMesh.scale.set(coreW * wFactor, len, coreW * wFactor);
      },
    });
  }

  // --------------------------------------------------------------------------
  // 6. Orbital Strike Telegraph (Triple Rotating Reticle + Volumetric Laser Sight)
  // --------------------------------------------------------------------------
  public spawnOrbitalTelegraph(
    pos: THREE.Vector3,
    radius: number,
    duration: number
  ): void {
    const group = new THREE.Group();
    group.position.set(pos.x, 0.12, pos.z);

    // Ring 1: Outer crimson danger perimeter
    const outerMat = new THREE.MeshBasicMaterial({
      map: getRingDecalTexture(),
      color: makeHdrColor('#ef4444', 1.55),
      transparent: true,
      opacity: 0.9,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const outerRing = new THREE.Mesh(this.planeRingGeo, outerMat);
    outerRing.scale.set(radius, 1, radius);
    outerRing.renderOrder = 5;
    group.add(outerRing);

    // Ring 2: Counter-rotating cyan orbital lock-on reticle
    const midMat = new THREE.MeshBasicMaterial({
      map: getRingDecalTexture(),
      color: makeHdrColor('#38bdf8', 1.6),
      transparent: true,
      opacity: 0.92,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const midRing = new THREE.Mesh(this.planeRingGeo, midMat);
    midRing.position.y = 0.02;
    midRing.renderOrder = 5;
    group.add(midRing);

    // Ring 3: Fast-converging inner amber calibration ring
    const innerMat = new THREE.MeshBasicMaterial({
      map: getRingDecalTexture(),
      color: makeHdrColor('#fbbf24', 1.65),
      transparent: true,
      opacity: 0.85,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const innerRing = new THREE.Mesh(this.planeRingGeo, innerMat);
    innerRing.position.y = 0.03;
    innerRing.renderOrder = 5;
    group.add(innerRing);

    // Central laser convergence ground glow
    const coreGlowMat = new THREE.MeshBasicMaterial({
      map: getGlowSpriteTexture(),
      color: makeHdrColor('#f87171', 1.7),
      transparent: true,
      opacity: 0.55,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const coreGlow = new THREE.Mesh(this.planeRingGeo, coreGlowMat);
    coreGlow.position.y = 0.04;
    coreGlow.scale.set(radius * 0.45, 1, radius * 0.45);
    group.add(coreGlow);

    // Volumetric Shader descending orbital targeting laser column
    const sightMat = createVolumetricBeamMaterial('#ef4444', 0.55);
    const sightBeam = new THREE.Mesh(this.beamCylinderGeo, sightMat);
    sightBeam.scale.set(0.32, 74, 0.32);
    sightBeam.position.y = 37;
    group.add(sightBeam);

    this.root.add(group);
    let elapsed = 0;

    this.effects.push({
      object: group,
      age: 0,
      duration: Math.max(0.15, duration),
      ownGeometries: [],
      ownMaterials: [outerMat, midMat, innerMat, coreGlowMat, sightMat],
      update: (t, dt) => {
        elapsed += dt;
        sightMat.uniforms.uTime.value = elapsed * 2.2;

        outerRing.rotation.y = t * 1.8;
        midRing.rotation.y = -t * 3.6;
        innerRing.rotation.y = t * 6.0;

        const midR = Math.max(0.35, radius * (1.0 - t * 0.82));
        midRing.scale.set(midR, 1, midR);

        const innerR = Math.max(0.18, radius * 0.65 * (1.0 - t * 0.94));
        innerRing.scale.set(innerR, 1, innerR);

        const pulse = 0.72 + 0.28 * Math.sin(t * Math.PI * 10);
        outerMat.opacity = (0.65 + t * 0.35) * pulse;
        coreGlowMat.opacity = 0.35 + t * 0.65;
        coreGlow.scale.set(radius * (0.28 + t * 0.35), 1, radius * (0.28 + t * 0.35));

        sightMat.uniforms.uOpacity.value = 0.3 + t * 0.65;
        const beamR = 0.16 + Math.pow(t, 1.5) * 0.48;
        sightBeam.scale.set(beamR, 74, beamR);
      },
    });
  }

  // --------------------------------------------------------------------------
  // 7. Epic Orbital Strike Volumetric Skybeam + Twin Shockwaves + Crater Glow
  // --------------------------------------------------------------------------
  public spawnOrbitalBeam(pos: THREE.Vector3, radius: number): void {
    const group = new THREE.Group();
    group.position.set(pos.x, 0.05, pos.z);

    const beamHeight = 82;
    const beamRadius = Math.max(1.6, radius * 0.46);

    // Outer Volumetric GLSL Plasma Sheath
    const sheathMat = createVolumetricBeamMaterial('#38bdf8', 0.9);
    const sheathBeam = new THREE.Mesh(this.beamCylinderGeo, sheathMat);
    sheathBeam.position.y = beamHeight * 0.5;
    group.add(sheathBeam);

    // Inner White-Hot Incandescent Volumetric Core
    const coreMat = createVolumetricBeamMaterial('#ffffff', 1.0);
    const coreBeam = new THREE.Mesh(this.beamCylinderGeo, coreMat);
    coreBeam.position.y = beamHeight * 0.5;
    group.add(coreBeam);

    // Blinding HDR Ground Impact Flare Sprite
    const impactFlareMat = new THREE.SpriteMaterial({
      map: getGlowSpriteTexture(),
      color: new THREE.Color(2.4, 2.7, 3.0),
      transparent: true,
      opacity: 1.0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const impactFlare = new THREE.Sprite(impactFlareMat);
    impactFlare.position.y = 1.6;
    impactFlare.scale.setScalar(radius * 2.6);
    impactFlare.renderOrder = 9;
    group.add(impactFlare);

    // Lingering molten scorched plasma crater glow on the ground
    const craterMat = new THREE.MeshBasicMaterial({
      map: getGlowSpriteTexture(),
      color: makeHdrColor('#fb923c', 1.75),
      transparent: true,
      opacity: 0.92,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const craterGlow = new THREE.Mesh(this.planeRingGeo, craterMat);
    craterGlow.position.y = 0.08;
    craterGlow.scale.set(radius * 1.25, 1, radius * 1.25);
    group.add(craterGlow);

    const sootMat = new THREE.MeshBasicMaterial({
      map: getGlowSpriteTexture(),
      color: '#120e0d',
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const sootDisc = new THREE.Mesh(this.planeRingGeo, sootMat);
    sootDisc.position.y = 0.05;
    sootDisc.scale.set(radius * 1.15, 1, radius * 1.15);
    group.add(sootDisc);

    this.root.add(group);
    let elapsed = 0;

    this.effects.push({
      object: group,
      age: 0,
      duration: 1.35,
      ownGeometries: [],
      ownMaterials: [sheathMat, coreMat, impactFlareMat, craterMat, sootMat],
      update: (t, dt) => {
        elapsed += dt;
        sheathMat.uniforms.uTime.value = elapsed * 2.6;
        coreMat.uniforms.uTime.value = elapsed * 3.8;

        // Beam punches in violently over first 10%, holds briefly, then dissipates cleanly by t=0.72
        const beamLife = Math.min(1, t / 0.72);
        const punch =
          beamLife < 0.14
            ? beamLife / 0.14
            : Math.max(0, 1 - (beamLife - 0.14) / 0.86);

        const wCore = Math.max(0.05, beamRadius * 0.54 * punch);
        const wSheath = Math.max(0.08, beamRadius * (0.95 + beamLife * 0.75) * punch);
        coreBeam.scale.set(wCore, beamHeight, wCore);
        sheathBeam.scale.set(wSheath, beamHeight, wSheath);

        coreMat.uniforms.uOpacity.value = Math.max(0, punch * 1.0);
        sheathMat.uniforms.uOpacity.value = Math.max(0, punch * 0.88);

        // Impact flare bursts fiercely on contact
        const flareFade = Math.max(0, 1 - t * 2.2);
        impactFlareMat.opacity = flareFade * flareFade;
        impactFlare.scale.setScalar(radius * (2.2 + t * 2.4));

        // Molten plasma crater lingers and cools gracefully
        craterMat.opacity = Math.pow(1 - t, 1.35) * 0.92;
        sootMat.opacity = (t < 0.65 ? 1 : (1 - t) / 0.35) * 0.68;
      },
    });

    // Twin expanding ground shockwaves (cyan plasma + fiery orange blast)
    this.spawnShockwave(pos, radius * 1.35, '#38bdf8', 0.72);
    this.spawnShockwave(pos, radius * 1.02, '#fb923c', 0.52);

    // Billowing radial blast smoke ring
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 + Math.random() * 0.35;
      const spd = 3.2 + Math.random() * 2.4;
      this.spawnSmokePuff(
        new THREE.Vector3(pos.x + Math.cos(a) * radius * 0.35, 0.5, pos.z + Math.sin(a) * radius * 0.35),
        {
          colorHex: i % 2 === 0 ? '#2b2422' : '#433834',
          vx: Math.cos(a) * spd,
          vy: 2.2 + Math.random() * 1.8,
          vz: Math.sin(a) * spd,
          startScale: radius * 0.35,
          endScale: radius * 1.1,
          duration: 1.15 + Math.random() * 0.4,
          opacity: 0.58,
          additive: false,
          drag: 1.9,
        }
      );
    }

    // Rising plasma embers & blazing thermal sparks
    this.spawnBurst(new THREE.Vector3(pos.x, 0.9, pos.z), '#38bdf8', 24, 15, 0.34);
    this.spawnBurst(new THREE.Vector3(pos.x, 0.6, pos.z), '#fb923c', 22, 12, 0.32);
  }

  // --------------------------------------------------------------------------
  // 7A. Orbital Ark Superlaser Lock-On Telegraph (0.5s Pre-Strike Sequence)
  // --------------------------------------------------------------------------
  public spawnSuperlaserLockon(
    pos: THREE.Vector3,
    radius: number,
    duration = 0.5
  ): void {
    const safeDuration = Math.max(0.15, duration);
    const clampedR = Math.max(2.0, radius);
    const beamHeight = 44;

    const group = new THREE.Group();
    group.name = 'OrbitalArkSuperlaserLockon';
    group.position.set(pos.x, 0.08, pos.z);

    const azureColor = new THREE.Color('#38bdf8');
    const goldColor = new THREE.Color('#fde047');
    const whiteGoldColor = new THREE.Color('#fef9c3');

    // 1. Converging outer ring shrinking from radius * 1.45 -> radius * 0.85 (#38bdf8 -> #fde047)
    const outerMat = new THREE.MeshBasicMaterial({
      map: getRingDecalTexture(),
      color: azureColor.clone().multiplyScalar(1.25),
      transparent: true,
      opacity: 0.72,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const outerRing = new THREE.Mesh(this.planeRingGeo, outerMat);
    outerRing.position.y = 0.02;
    outerRing.scale.set(clampedR * 1.45, 1, clampedR * 1.45);
    outerRing.renderOrder = 6;
    group.add(outerRing);

    // 2. Inner crosshair reticle ring rotating rapidly + snapping bright right before impact (t > 0.78)
    const reticleGroup = new THREE.Group();
    reticleGroup.position.y = 0.04;
    group.add(reticleGroup);

    const innerMat = new THREE.MeshBasicMaterial({
      map: getRingDecalTexture(),
      color: azureColor.clone().multiplyScalar(1.3),
      transparent: true,
      opacity: 0.85,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const innerRing = new THREE.Mesh(this.planeRingGeo, innerMat);
    innerRing.scale.set(clampedR * 0.72, 1, clampedR * 0.72);
    innerRing.renderOrder = 6;
    reticleGroup.add(innerRing);

    const tickGeo = new THREE.BoxGeometry(0.14, 0.045, clampedR * 0.42);
    const tickMat = new THREE.MeshBasicMaterial({
      color: goldColor.clone().multiplyScalar(1.25),
      transparent: true,
      opacity: 0.82,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2;
      const tick = new THREE.Mesh(tickGeo, tickMat);
      tick.position.set(
        Math.sin(a) * clampedR * 0.62,
        0.02,
        Math.cos(a) * clampedR * 0.62
      );
      tick.rotation.y = a;
      tick.renderOrder = 6;
      reticleGroup.add(tick);
    }

    // 3. Thin sky-piercing vertical orbital targeting beam from y = 44m down to ground
    const beamMat = createVolumetricBeamMaterial('#38bdf8', 0.52);
    beamMat.fog = false;
    const beamMesh = new THREE.Mesh(this.beamCylinderGeo, beamMat);
    beamMesh.position.y = beamHeight * 0.5;
    beamMesh.scale.set(0.28, beamHeight, 0.28);
    beamMesh.renderOrder = 7;
    group.add(beamMesh);

    const beamCoreMat = new THREE.MeshBasicMaterial({
      color: whiteGoldColor.clone().multiplyScalar(1.28),
      transparent: true,
      opacity: 0.65,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
      fog: false,
    });
    const beamCore = new THREE.Mesh(this.beamCylinderGeo, beamCoreMat);
    beamCore.position.y = beamHeight * 0.5;
    beamCore.scale.set(0.11, beamHeight, 0.11);
    beamCore.renderOrder = 7;
    group.add(beamCore);

    // Subtle ground focal glint blooming right before impact
    const glintMat = new THREE.SpriteMaterial({
      map: getGlowSpriteTexture(),
      color: goldColor.clone().multiplyScalar(1.28),
      transparent: true,
      opacity: 0.4,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const glintSprite = new THREE.Sprite(glintMat);
    glintSprite.position.y = 0.55;
    glintSprite.scale.setScalar(clampedR * 0.55);
    glintSprite.renderOrder = 7;
    group.add(glintSprite);

    this.root.add(group);
    let elapsed = 0;

    this.effects.push({
      object: group,
      age: 0,
      duration: safeDuration,
      ownGeometries: [tickGeo],
      ownMaterials: [outerMat, innerMat, tickMat, beamMat, beamCoreMat, glintMat],
      update: (t, dt) => {
        elapsed += dt;
        const ease = 1 - Math.pow(1 - t, 2.2);
        const snap = t > 0.78 ? (t - 0.78) / 0.22 : 0;

        // Outer ring converges from 1.45r -> 0.85r and warms #38bdf8 -> #fde047
        const outerR = clampedR * (1.45 - 0.6 * ease);
        outerRing.scale.set(outerR, 1, outerR);
        outerRing.rotation.y = -elapsed * 2.4;
        outerMat.color
          .copy(azureColor)
          .lerp(goldColor, ease)
          .multiplyScalar(1.2 + snap * 0.22);
        outerMat.opacity = Math.min(1, 0.55 + t * 0.4 + snap * 0.15);

        // Inner crosshair spins rapidly & snaps tight/bright when t > 0.78
        reticleGroup.rotation.y += dt * (5.8 + t * t * 11.5);
        const innerScale = 1.0 - ease * 0.24 - snap * 0.12;
        reticleGroup.scale.set(innerScale, 1, innerScale);
        innerMat.color
          .copy(azureColor)
          .lerp(whiteGoldColor, Math.min(1, t * 0.65 + snap * 0.65))
          .multiplyScalar(1.2 + snap * 0.26);
        innerMat.opacity = Math.min(1, 0.72 + t * 0.22 + snap * 0.16);
        tickMat.color
          .copy(goldColor)
          .lerp(whiteGoldColor, snap)
          .multiplyScalar(1.2 + snap * 0.28);
        tickMat.opacity = Math.min(1, 0.68 + t * 0.26 + snap * 0.14);

        // Thin vertical targeting beam flares from 0.28m -> 0.55m HDR white-gold
        const beamR = 0.28 + Math.pow(t, 1.4) * 0.27;
        beamMesh.scale.set(beamR, beamHeight, beamR);
        beamMat.uniforms.uTime.value = elapsed * 4.2;
        beamMat.uniforms.uOpacity.value = 0.42 + t * 0.36 + snap * 0.2;
        (beamMat.uniforms.uColor.value as THREE.Color)
          .copy(azureColor)
          .lerp(goldColor, Math.min(1, t * 0.75 + snap * 0.35));

        const coreR = beamR * 0.42 + snap * 0.08;
        beamCore.scale.set(coreR, beamHeight, coreR);
        beamCoreMat.opacity = 0.45 + t * 0.32 + snap * 0.23;

        glintSprite.scale.setScalar(
          clampedR * (0.45 + ease * 0.35 + snap * 0.45)
        );
        glintMat.opacity = 0.28 + t * 0.35 + snap * 0.34;
      },
    });
  }

  // --------------------------------------------------------------------------
  // 7B. V7.0 Sky-to-Ground Orbital Ark Superlaser Strike (44m Column + Halo Rings)
  // --------------------------------------------------------------------------
  public spawnSuperlaserStrike(
    pos: THREE.Vector3,
    radius: number,
    duration = 2.6
  ): void {
    const safeDuration = Math.max(0.4, duration);
    const clampedR = Math.max(2.0, radius);
    const beamHeight = 44;

    const group = new THREE.Group();
    group.name = 'OrbitalArkSuperlaserStrike';
    group.position.set(pos.x, 0.04, pos.z);

    // 1. Inner white-gold plasma core cylinder (radius * 0.24, height 44m, HDR #fef08a ~1.45)
    const coreMat = new THREE.MeshBasicMaterial({
      color: makeHdrColor('#fef08a', 1.45),
      transparent: true,
      opacity: 0.94,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
      fog: false,
    });
    const coreBeam = new THREE.Mesh(this.beamCylinderGeo, coreMat);
    coreBeam.position.y = beamHeight * 0.5;
    coreBeam.renderOrder = 7;
    group.add(coreBeam);

    // 2. Outer azure-gold translucent volumetric energy sheath (radius * 0.56, height 44m, rapid spin)
    const azureTint = new THREE.Color('#38bdf8');
    const goldTint = new THREE.Color('#fde047');
    const sheathMat = createVolumetricBeamMaterial('#38bdf8', 0.62);
    sheathMat.fog = false;
    const sheathBeam = new THREE.Mesh(this.beamCylinderGeo, sheathMat);
    sheathBeam.position.y = beamHeight * 0.5;
    sheathBeam.renderOrder = 6;
    group.add(sheathBeam);

    // 3. 3 golden halo compression rings spiraling rapidly down the 44m beam column
    const haloGeo = new THREE.TorusGeometry(1, 0.085, 10, 40);
    const haloMat = new THREE.MeshBasicMaterial({
      color: makeHdrColor('#facc15', 1.38),
      transparent: true,
      opacity: 0.9,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      fog: false,
    });

    interface CompressionHalo {
      mesh: THREE.Mesh;
      phase: number;
      speed: number;
      direction: 1 | -1;
      tiltX: number;
      tiltZ: number;
    }

    const halos: CompressionHalo[] = [];
    for (let i = 0; i < 3; i++) {
      const ringMesh = new THREE.Mesh(haloGeo, haloMat);
      ringMesh.rotation.x = Math.PI / 2;
      ringMesh.renderOrder = 7;
      group.add(ringMesh);
      halos.push({
        mesh: ringMesh,
        phase: i / 3,
        speed: 0.82 + i * 0.14,
        direction: i === 2 ? 1 : -1, // 2 descending compression rings + 1 ascending resonance ring
        tiltX: (i - 1) * 0.14,
        tiltZ: (i % 2 === 0 ? 1 : -1) * 0.11,
      });
    }

    // 3B. Expanding ground ember heatwave shock ring (horizontal torus 0.5r -> 2.15r over 0.7s)
    const heatwaveGeo = new THREE.TorusGeometry(1, 0.095, 10, 48);
    heatwaveGeo.rotateX(Math.PI / 2);
    const emberTint = new THREE.Color('#fb923c');
    const heatwaveMat = new THREE.MeshBasicMaterial({
      color: makeHdrColor('#fde047', 1.34),
      transparent: true,
      opacity: 0.92,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const heatwaveRing = new THREE.Mesh(heatwaveGeo, heatwaveMat);
    heatwaveRing.position.y = 0.24;
    heatwaveRing.scale.set(clampedR * 0.5, 0.72, clampedR * 0.5);
    heatwaveRing.renderOrder = 6;
    group.add(heatwaveRing);

    // 3C. Crisp ignition impact flash ring (0.45r -> 1.68r over first 0.38s, bounded HDR)
    const flashRingMat = new THREE.MeshBasicMaterial({
      map: getRingDecalTexture(),
      color: makeHdrColor('#fef08a', 1.38),
      transparent: true,
      opacity: 0.96,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const flashRing = new THREE.Mesh(this.planeRingGeo, flashRingMat);
    flashRing.position.y = 0.14;
    flashRing.scale.set(clampedR * 0.45, 1, clampedR * 0.45);
    flashRing.renderOrder = 6;
    group.add(flashRing);

    // 4. Blazing golden-cyan ground impact ring (radius) + counter-rotating cyan inner ring
    const impactGoldMat = new THREE.MeshBasicMaterial({
      map: getRingDecalTexture(),
      color: makeHdrColor('#fde047', 1.38),
      transparent: true,
      opacity: 0.95,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const impactGoldRing = new THREE.Mesh(this.planeRingGeo, impactGoldMat);
    impactGoldRing.position.y = 0.08;
    impactGoldRing.scale.set(clampedR, 1, clampedR);
    impactGoldRing.renderOrder = 5;
    group.add(impactGoldRing);

    const impactCyanMat = new THREE.MeshBasicMaterial({
      map: getRingDecalTexture(),
      color: makeHdrColor('#38bdf8', 1.34),
      transparent: true,
      opacity: 0.88,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const impactCyanRing = new THREE.Mesh(this.planeRingGeo, impactCyanMat);
    impactCyanRing.position.y = 0.1;
    impactCyanRing.scale.set(clampedR * 0.82, 1, clampedR * 0.82);
    impactCyanRing.renderOrder = 5;
    group.add(impactCyanRing);

    // 5. Scorching ground glow disc (radius * 1.1) over dark charred blast mark
    const sootMat = new THREE.MeshBasicMaterial({
      map: getGlowSpriteTexture(),
      color: '#14100d',
      transparent: true,
      opacity: 0.62,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const sootDisc = new THREE.Mesh(this.planeRingGeo, sootMat);
    sootDisc.position.y = 0.04;
    sootDisc.scale.set(clampedR * 1.06, 1, clampedR * 1.06);
    sootDisc.renderOrder = 2;
    group.add(sootDisc);

    const scorchGlowMat = new THREE.MeshBasicMaterial({
      map: getGlowSpriteTexture(),
      color: makeHdrColor('#f59e0b', 1.28),
      transparent: true,
      opacity: 0.72,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const scorchGlowDisc = new THREE.Mesh(this.planeRingGeo, scorchGlowMat);
    scorchGlowDisc.position.y = 0.06;
    scorchGlowDisc.scale.set(clampedR * 1.1, 1, clampedR * 1.1);
    scorchGlowDisc.renderOrder = 4;
    group.add(scorchGlowDisc);

    // Controlled golden-white impact core flare sprite (bounded HDR to avoid bloom washout)
    const impactFlareMat = new THREE.SpriteMaterial({
      map: getGlowSpriteTexture(),
      color: makeHdrColor('#fef08a', 1.32),
      transparent: true,
      opacity: 0.9,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const impactFlare = new THREE.Sprite(impactFlareMat);
    impactFlare.position.y = 1.15;
    impactFlare.scale.setScalar(clampedR * 1.35);
    impactFlare.renderOrder = 8;
    group.add(impactFlare);

    this.root.add(group);

    let elapsed = 0;
    let pulseTimer = 0;

    this.effects.push({
      object: group,
      age: 0,
      duration: safeDuration,
      ownGeometries: [haloGeo, heatwaveGeo],
      ownMaterials: [
        coreMat,
        sheathMat,
        haloMat,
        heatwaveMat,
        flashRingMat,
        impactGoldMat,
        impactCyanMat,
        sootMat,
        scorchGlowMat,
        impactFlareMat,
      ],
      update: (t, dt) => {
        elapsed += dt;
        pulseTimer += dt;

        // Sharp ignition ramp-in (0..0.09) -> sustained roaring beam (0.09..0.80) -> crisp taper (0.80..1.0)
        const igniteEnv = t < 0.09 ? 1 - Math.pow(1 - t / 0.09, 3) : 1;
        const taperEnv = t > 0.8 ? Math.max(0, 1 - (t - 0.8) / 0.2) : 1;
        const beamEnv = igniteEnv * Math.pow(taperEnv, 1.35);

        // Sky-to-ground descending slam over first 5.5% of duration
        const descentFrac = Math.min(1, t / 0.055);
        const activeHeight = Math.max(0.5, beamHeight * descentFrac);
        const topAnchorY = beamHeight - activeHeight * 0.5;

        // Subtle roaring radial pulse during sustained beam
        const roarPulse =
          1 + 0.065 * Math.sin(elapsed * 24.0) + 0.03 * Math.sin(elapsed * 41.0);
        const coreR = Math.max(0.06, clampedR * 0.24 * beamEnv * roarPulse);
        const sheathR = Math.max(
          0.12,
          clampedR * 0.56 * beamEnv * (1 + 0.08 * Math.cos(elapsed * 18.0))
        );

        coreBeam.position.y = topAnchorY;
        coreBeam.scale.set(coreR, activeHeight, coreR);
        coreMat.opacity = beamEnv * 0.94;

        sheathBeam.position.y = topAnchorY;
        sheathBeam.scale.set(sheathR, activeHeight, sheathR);
        sheathBeam.rotation.y += dt * 5.2;
        sheathMat.uniforms.uTime.value = elapsed * 3.4;
        sheathMat.uniforms.uOpacity.value = beamEnv * 0.62;
        // Shimmer outer energy sheath smoothly between azure and solar gold
        const colorWave = 0.5 + 0.5 * Math.sin(elapsed * 4.5);
        (sheathMat.uniforms.uColor.value as THREE.Color)
          .copy(azureTint)
          .lerp(goldTint, colorWave * 0.45);

        // Expanding ground ember heatwave shock ring (first 0.7s)
        const hwT = Math.min(1, elapsed / 0.7);
        if (hwT < 1) {
          heatwaveRing.visible = true;
          const hwEase = 1 - Math.pow(1 - hwT, 2.6);
          const hwR = clampedR * (0.5 + 1.65 * hwEase);
          heatwaveRing.scale.set(hwR, Math.max(0.32, 0.72 * (1 - hwT * 0.45)), hwR);
          heatwaveRing.position.y = 0.22 + hwEase * 0.35;
          heatwaveMat.color
            .copy(goldTint)
            .lerp(emberTint, Math.min(1, hwT * 1.15))
            .multiplyScalar(1.32);
          heatwaveMat.opacity = Math.pow(1 - hwT, 1.35) * 0.9;
        } else {
          heatwaveRing.visible = false;
        }

        // Crisp initial impact flash ring (first 0.38s)
        const frT = Math.min(1, elapsed / 0.38);
        if (frT < 1) {
          flashRing.visible = true;
          const frEase = 1 - Math.pow(1 - frT, 3);
          const frR = clampedR * (0.45 + 1.25 * frEase);
          flashRing.scale.set(frR, 1, frR);
          flashRing.rotation.y = elapsed * 3.8;
          flashRingMat.opacity = Math.pow(1 - frT, 1.5) * 0.94;
        } else {
          flashRing.visible = false;
        }

        // 3 golden compression halo rings spiraling along the 44m beam column
        haloMat.opacity = beamEnv * 0.88;
        for (const h of halos) {
          const cycle = (elapsed * h.speed + h.phase) % 1;
          const heightFrac = h.direction === -1 ? 1 - cycle : cycle;
          const yPos = 0.9 + heightFrac * (beamHeight - 2.2);
          // Tighten ring radius dynamically as it compresses toward ground impact
          const ringR = Math.max(
            0.25,
            clampedR * (0.48 + 0.34 * heightFrac) * Math.max(0.2, beamEnv)
          );
          h.mesh.visible = yPos >= beamHeight - activeHeight;
          h.mesh.position.y = yPos;
          h.mesh.scale.set(ringR, ringR, ringR);
          h.mesh.rotation.set(
            Math.PI / 2 + Math.sin(elapsed * 5.5 + h.phase * 6.28) * h.tiltX,
            elapsed * (h.direction === -1 ? 6.5 : -5.5),
            Math.cos(elapsed * 4.8 + h.phase * 6.28) * h.tiltZ
          );
        }

        // Ground impact rings & scorching disc animation
        const groundEnv = descentFrac * Math.pow(taperEnv, 0.85);
        const ringPulse = 0.96 + 0.06 * Math.sin(elapsed * 16.0);
        impactGoldRing.rotation.y = elapsed * 1.9;
        impactGoldRing.scale.set(clampedR * ringPulse, 1, clampedR * ringPulse);
        impactGoldMat.opacity = groundEnv * 0.94;

        impactCyanRing.rotation.y = -elapsed * 3.1;
        const innerR = clampedR * 0.82 * (0.94 + 0.08 * Math.cos(elapsed * 20.0));
        impactCyanRing.scale.set(innerR, 1, innerR);
        impactCyanMat.opacity = groundEnv * 0.84;

        const scorchScale = clampedR * 1.1 * (0.88 + 0.12 * Math.min(1, t * 4));
        scorchGlowDisc.scale.set(scorchScale, 1, scorchScale);
        scorchGlowMat.opacity = descentFrac * (t < 0.82 ? 0.72 : taperEnv * 0.72);
        sootMat.opacity = descentFrac * (t < 0.75 ? 0.58 : (1 - (t - 0.75) / 0.25) * 0.58);

        impactFlareMat.opacity = beamEnv * (0.78 + 0.16 * Math.sin(elapsed * 28.0));
        impactFlare.scale.setScalar(
          clampedR * (1.2 + 0.22 * Math.sin(elapsed * 22.0)) * Math.max(0.25, beamEnv)
        );

        // Periodic sustained shockwaves & upward golden/cyan spark bursts while roaring
        if (t > 0.14 && t < 0.78 && pulseTimer >= 0.46) {
          pulseTimer = 0;
          this.spawnShockwave(pos, clampedR * 1.12, '#fde047', 0.54);
          this.spawnBurst(
            new THREE.Vector3(pos.x, Math.max(0.4, pos.y + 0.35), pos.z),
            '#fef08a',
            12,
            13.5,
            0.24
          );
          this.spawnBurst(
            new THREE.Vector3(pos.x, Math.max(0.45, pos.y + 0.45), pos.z),
            '#38bdf8',
            8,
            11.5,
            0.2
          );
        }
      },
    });

    // Immediate ignition ground shockwaves & blazing upward spark bursts
    this.spawnShockwave(pos, clampedR * 1.25, '#fde047', 0.76);
    this.spawnShockwave(pos, clampedR * 0.94, '#38bdf8', 0.54);
    this.spawnBurst(
      new THREE.Vector3(pos.x, Math.max(0.45, pos.y + 0.35), pos.z),
      '#fef08a',
      24,
      15.5,
      0.3
    );
    this.spawnBurst(
      new THREE.Vector3(pos.x, Math.max(0.55, pos.y + 0.45), pos.z),
      '#38bdf8',
      16,
      13.0,
      0.24
    );
  }

  // --------------------------------------------------------------------------
  // --------------------------------------------------------------------------
  // 8. AAA Hollow Fresnel Ascension Pillar + 3D Rising Halo Rings + Harmonic Base
  // --------------------------------------------------------------------------
  public spawnLevelUpPillar(pos: THREE.Vector3): void {
    const group = new THREE.Group();
    group.position.set(pos.x, 0.06, pos.z);

    // Hollow Fresnel golden-cyan ascension sheath (reveals hero mech cleanly inside!)
    const sheathMat = createAscensionColumnMaterial('#facc15', '#38bdf8', 0.78);
    const sheathPillar = new THREE.Mesh(this.beamCylinderGeo, sheathMat);
    sheathPillar.position.y = 7.25;
    sheathPillar.scale.set(1.55, 14.5, 1.55);
    sheathPillar.renderOrder = 5;
    group.add(sheathPillar);

    // Ground harmonic ascension sigil pulsing cleanly around mech's feet
    const baseAuraMat = createTacticalAuraMaterial('#facc15', '#38bdf8', 0.88, 1);
    const baseAura = new THREE.Mesh(this.planeRingGeo, baseAuraMat);
    baseAura.position.y = 0.05;
    baseAura.scale.set(2.85, 1, 2.85);
    baseAura.renderOrder = 4;
    group.add(baseAura);

    // 3 Sculpted 3D rising energy halo rings surging upward in staggered waves
    const ringColors = ['#fde047', '#38bdf8', '#fef08a'];
    const haloRingMats: THREE.MeshBasicMaterial[] = [];
    const haloRings: Array<{ mesh: THREE.Mesh; delay: number; tiltX: number; tiltZ: number; baseR: number }> = [];
    for (let i = 0; i < 3; i++) {
      const rMat = new THREE.MeshBasicMaterial({
        color: makeHdrColor(ringColors[i], 1.32),
        transparent: true,
        opacity: 0.9,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const rMesh = new THREE.Mesh(this.ascensionRingGeo, rMat);
      rMesh.position.y = 0.15;
      rMesh.renderOrder = 6;
      group.add(rMesh);
      haloRingMats.push(rMat);
      haloRings.push({
        mesh: rMesh,
        delay: i * 0.14,
        tiltX: (i === 1 ? -1 : 1) * (0.08 + i * 0.04),
        tiltZ: (i === 2 ? -1 : 1) * 0.07,
        baseR: 1.28 + i * 0.24,
      });
    }

    // 12 crisp refined ascending golden & cyan star motes (small jewel-like sparks, zero blob haze)
    const moteCount = 12;
    const moteMatGold = new THREE.SpriteMaterial({
      map: getGlowSpriteTexture(),
      color: makeHdrColor('#fde047', 1.45),
      transparent: true,
      opacity: 0.95,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const moteMatCyan = new THREE.SpriteMaterial({
      map: getGlowSpriteTexture(),
      color: makeHdrColor('#38bdf8', 1.45),
      transparent: true,
      opacity: 0.95,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });

    interface SpiralMote {
      sprite: THREE.Sprite;
      baseAngle: number;
      radius: number;
      speed: number;
      heightGain: number;
      phase: number;
    }

    const motes: SpiralMote[] = [];
    for (let i = 0; i < moteCount; i++) {
      const sprite = new THREE.Sprite(i % 2 === 0 ? moteMatGold : moteMatCyan);
      sprite.scale.setScalar(0.24 + (i % 3) * 0.07);
      sprite.renderOrder = 6;
      group.add(sprite);
      motes.push({
        sprite,
        baseAngle: (i / moteCount) * Math.PI * 2,
        radius: 1.25 + (i % 3) * 0.36,
        speed: 4.8 + (i % 4) * 0.75,
        heightGain: 7.2 + (i % 4) * 1.45,
        phase: (i / moteCount) * 0.25,
      });
    }

    this.root.add(group);
    let elapsed = 0;

    this.effects.push({
      object: group,
      age: 0,
      duration: 1.25,
      ownGeometries: [],
      ownMaterials: [sheathMat, baseAuraMat, moteMatGold, moteMatCyan, ...haloRingMats],
      update: (t, dt) => {
        elapsed += dt;
        sheathMat.uniforms.uTime.value = elapsed * 1.9;
        baseAuraMat.uniforms.uTime.value = elapsed * 2.4;

        const env = t < 0.14 ? t / 0.14 : Math.pow(1 - (t - 0.14) / 0.86, 1.35);
        const sSheath = 1.48 * (1 + t * 0.38);
        sheathPillar.scale.set(sSheath, 14.5, sSheath);
        sheathMat.uniforms.uOpacity.value = env * 0.78;

        const sAura = 2.65 + Math.sin(t * Math.PI) * 0.65;
        baseAura.scale.set(sAura, 1, sAura);
        baseAuraMat.uniforms.uOpacity.value = env * 0.88;

        // Animate 3D sculpted ascending halo rings
        for (let i = 0; i < haloRings.length; i++) {
          const hr = haloRings[i];
          const rt = Math.max(0, Math.min(1, (t - hr.delay) / Math.max(0.2, 1 - hr.delay)));
          const rEase = 1 - Math.pow(1 - rt, 2.2);
          hr.mesh.visible = t >= hr.delay;
          hr.mesh.position.y = 0.2 + rEase * (7.2 - i * 0.7);
          const rad = hr.baseR * (0.92 + rEase * 0.55);
          hr.mesh.scale.set(rad, 1, rad);
          hr.mesh.rotation.set(hr.tiltX * Math.cos(elapsed * 2.5 + i), elapsed * (1.8 + i * 0.5), hr.tiltZ * Math.sin(elapsed * 2.5 + i));
          const rFade = rt < 0.15 ? rt / 0.15 : Math.pow(1 - (rt - 0.15) / 0.85, 1.4);
          haloRingMats[i].opacity = rFade * 0.88;
        }

        moteMatGold.opacity = env * 0.92;
        moteMatCyan.opacity = env * 0.92;

        for (const m of motes) {
          const mt = Math.min(1, t + m.phase * 0.35);
          const ang = m.baseAngle + mt * m.speed;
          const r = m.radius * (1.0 + t * 0.28);
          m.sprite.position.set(
            Math.cos(ang) * r,
            0.35 + Math.pow(t, 0.85) * m.heightGain,
            Math.sin(ang) * r
          );
        }
      },
    });

    // Double infinite-resolution procedural GLSL ground shockwaves (gold outer + cyan inner)
    this.spawnShockwave(pos, 6.2, '#facc15', 0.75);
    this.spawnShockwave(pos, 3.8, '#38bdf8', 0.54);
    this.spawnBurst(new THREE.Vector3(pos.x, 1.15, pos.z), '#fde047', 12, 7.5, 0.18);
  }

  // --------------------------------------------------------------------------
  // 9. Sleek Holographic Phase-Dash Chevron Afterimage + Ground Streak Arc
  //    (2 Draw Calls, Shared Cached Geometries, Lightweight Owned Materials)
  // --------------------------------------------------------------------------
  public spawnDashGhost(
    pos: THREE.Vector3,
    yaw: number,
    accentHex = '#38bdf8'
  ): void {
    const group = new THREE.Group();
    group.position.set(pos.x, pos.y, pos.z);
    group.rotation.y = yaw;

    const bodyMat = new THREE.MeshBasicMaterial({
      color: makeHdrColor(accentHex, 1.35),
      transparent: true,
      opacity: 0.54,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const silhouette = new THREE.Mesh(this.ghostSilhouetteGeo, bodyMat);
    silhouette.renderOrder = 5;
    group.add(silhouette);

    const streakMat = new THREE.MeshBasicMaterial({
      color: makeHdrColor(accentHex, 1.15),
      transparent: true,
      opacity: 0.42,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const groundStreak = new THREE.Mesh(this.ghostStreakArcGeo, streakMat);
    groundStreak.position.y = 0.09;
    groundStreak.renderOrder = 4;
    group.add(groundStreak);

    this.root.add(group);

    const startX = pos.x;
    const startY = pos.y;
    const startZ = pos.z;
    const backX = -Math.sin(yaw);
    const backZ = -Math.cos(yaw);

    this.effects.push({
      object: group,
      age: 0,
      duration: 0.26,
      ownGeometries: [],
      ownMaterials: [bodyMat, streakMat],
      update: (t) => {
        const ease = 1 - Math.pow(1 - t, 2.2);
        const fade = Math.pow(1 - t, 1.55);

        // Slight upward & backward drift along yaw
        const driftBack = ease * 0.52;
        const driftUp = ease * 0.24;
        group.position.set(
          startX + backX * driftBack,
          startY + driftUp,
          startZ + backZ * driftBack
        );

        silhouette.scale.set(1 - t * 0.18, 1 + t * 0.08, 1 - t * 0.12);
        bodyMat.opacity = fade * 0.54;

        // Keep ground wake streak gliding along y = 0.09 while stretching backward
        groundStreak.position.y = 0.09 - driftUp;
        groundStreak.scale.set(1 + ease * 0.22, 1, 1 + ease * 0.38);
        streakMat.opacity = Math.pow(1 - t, 1.8) * 0.42;
      },
    });

    // Subtle thruster sparks matching mech accent (uses existing 1-draw-call InstancedMesh)
    this.spawnBurst(
      new THREE.Vector3(pos.x, pos.y + 0.95, pos.z),
      accentHex,
      4,
      4.2,
      0.13
    );
  }

  // --------------------------------------------------------------------------
  // 10. Boss Slam / Artillery Danger Telegraph Ring (Outer Reticle + Fill Pulse)
  // --------------------------------------------------------------------------
  public spawnTelegraphRing(
    pos: THREE.Vector3,
    radius: number,
    duration: number,
    colorHex = '#ef4444'
  ): void {
    const group = new THREE.Group();
    group.position.set(pos.x, 0.11, pos.z);

    const borderMat = new THREE.MeshBasicMaterial({
      map: getRingDecalTexture(),
      color: makeHdrColor(colorHex, 1.5),
      transparent: true,
      opacity: 0.94,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const borderRing = new THREE.Mesh(this.planeRingGeo, borderMat);
    borderRing.scale.set(radius, 1, radius);
    borderRing.renderOrder = 5;
    group.add(borderRing);

    const fillMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(colorHex),
      transparent: true,
      opacity: 0.16,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const fillCircle = new THREE.Mesh(this.circleGeo, fillMat);
    fillCircle.position.y = 0.01;
    fillCircle.scale.set(0.05, 1, 0.05);
    fillCircle.renderOrder = 4;
    group.add(fillCircle);

    // Crisp leading edge ring on the expanding danger fill
    const edgeMat = new THREE.MeshBasicMaterial({
      map: getRingDecalTexture(),
      color: makeHdrColor('#ffffff', 1.3),
      transparent: true,
      opacity: 0.65,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const edgeRing = new THREE.Mesh(this.planeRingGeo, edgeMat);
    edgeRing.position.y = 0.02;
    edgeRing.scale.set(0.05, 1, 0.05);
    edgeRing.renderOrder = 5;
    group.add(edgeRing);

    this.root.add(group);
    this.effects.push({
      object: group,
      age: 0,
      duration: Math.max(0.15, duration),
      ownGeometries: [],
      ownMaterials: [borderMat, fillMat, edgeMat],
      update: (t) => {
        const r = Math.max(0.12, radius * t);
        fillCircle.scale.set(r, 1, r);
        edgeRing.scale.set(r, 1, r);
        edgeRing.rotation.y = -t * 2.4;

        fillMat.opacity = 0.12 + t * 0.34;
        edgeMat.opacity = 0.45 + t * 0.5;
        borderRing.rotation.y = t * 1.4;
        borderMat.opacity = 0.72 + Math.sin(t * Math.PI * 8) * 0.24;
      },
    });
  }

  // --------------------------------------------------------------------------
  // Per-Frame Update & Clean Disposal
  // --------------------------------------------------------------------------
  public update(dt: number): void {
    const safeDt = Math.min(0.1, Math.max(0, dt));

    // 1. Update managed composite effects
    for (let i = this.effects.length - 1; i >= 0; i--) {
      const fx = this.effects[i];
      fx.age += safeDt;
      if (fx.age >= fx.duration) {
        this.root.remove(fx.object);
        for (const g of fx.ownGeometries) g.dispose();
        for (const m of fx.ownMaterials) m.dispose();
        this.effects.splice(i, 1);
      } else {
        fx.update(fx.age / fx.duration, safeDt);
      }
    }

    // 2. Update velocity-aligned glowing spark & shard particles (Single InstancedMesh Draw Call)
    for (let i = this.sparks.length - 1; i >= 0; i--) {
      const p = this.sparks[i];
      p.age += safeDt;
      if (p.age >= p.duration) {
        // Swap-pop removal (O(1), zero array shift)
        const lastIdx = this.sparks.length - 1;
        if (i !== lastIdx) {
          this.sparks[i] = this.sparks[lastIdx];
        }
        this.sparks.pop();
        continue;
      }

      const damping = Math.exp(-p.drag * safeDt);
      p.vx *= damping;
      p.vz *= damping;
      p.vy -= p.gravity * safeDt;

      p.x += p.vx * safeDt;
      p.y += p.vy * safeDt;
      p.z += p.vz * safeDt;

      // Ground bounce with realistic friction
      if (p.y < 0.08) {
        p.y = 0.08;
        p.vy = Math.abs(p.vy) * 0.38;
        p.vx *= 0.64;
        p.vz *= 0.64;
      }

      const t = p.age / p.duration;
      const fade = Math.pow(1 - t, 1.2);

      // Gently cool down spark color brightness as it dies
      if (t > 0.65) {
        p.r *= 0.96;
        p.g *= 0.96;
        p.b *= 0.96;
      }

      TEMP_POS.set(p.x, p.y, p.z);
      const speedSq = p.vx * p.vx + p.vy * p.vy + p.vz * p.vz;
      if (p.elongate && speedSq > 0.25) {
        TEMP_DIR.set(p.vx, p.vy, p.vz).normalize();
        TEMP_QUAT.setFromUnitVectors(UP_VEC, TEMP_DIR);
        const stretch = 1.0 + Math.min(2.4, Math.sqrt(speedSq) * 0.14);
        const s = Math.max(0.015, p.startScale * fade);
        TEMP_SCALE.set(s, s * stretch, s);
      } else {
        p.yaw += p.spinSpeed * safeDt;
        TEMP_QUAT.setFromAxisAngle(UP_VEC, p.yaw);
        const s = Math.max(0.015, p.startScale * fade);
        TEMP_SCALE.set(s, s, s);
      }

      TEMP_MAT4.compose(TEMP_POS, TEMP_QUAT, TEMP_SCALE);
      this.sparkInstMesh.setMatrixAt(i, TEMP_MAT4);
      // With AdditiveBlending, scaling instance color by fade equals opacity fade with zero alpha artifacts
      TEMP_COLOR.setRGB(p.r * fade, p.g * fade, p.b * fade);
      this.sparkInstMesh.setColorAt(i, TEMP_COLOR);
    }

    this.sparkInstMesh.count = this.sparks.length;
    if (this.sparks.length > 0) {
      this.sparkInstMesh.instanceMatrix.needsUpdate = true;
      if (this.sparkInstMesh.instanceColor) {
        this.sparkInstMesh.instanceColor.needsUpdate = true;
      }
    }

    // 3. Update billowing smoke & cryo mist sprites
    for (let i = this.smokes.length - 1; i >= 0; i--) {
      const s = this.smokes[i];
      s.age += safeDt;
      if (s.age >= s.duration) {
        this.root.remove(s.sprite);
        s.mat.dispose();
        this.smokes.splice(i, 1);
        continue;
      }

      const damping = Math.exp(-s.drag * safeDt);
      s.vx *= damping;
      s.vz *= damping;
      s.vy *= Math.exp(-s.drag * 0.45 * safeDt);

      s.sprite.position.x += s.vx * safeDt;
      s.sprite.position.y += s.vy * safeDt;
      s.sprite.position.z += s.vz * safeDt;

      const t = s.age / s.duration;
      const easeOut = 1 - Math.pow(1 - t, 2.2);
      const scale = s.startScale + (s.endScale - s.startScale) * easeOut;
      s.sprite.scale.setScalar(scale);

      // Soft fade-in over first 15%, smooth billowing dissipation after
      const fadeIn = Math.min(1, t / 0.15);
      const fadeOut = Math.pow(1 - t, 1.5);
      s.mat.opacity = fadeIn * fadeOut * s.maxOpacity;
      s.mat.rotation += s.rotSpeed * safeDt;
    }
  }

  public dispose(): void {
    for (const fx of this.effects) {
      this.root.remove(fx.object);
      for (const g of fx.ownGeometries) g.dispose();
      for (const m of fx.ownMaterials) m.dispose();
    }
    this.effects.length = 0;

    this.sparks.length = 0;
    this.sparkInstMesh.count = 0;
    this.root.remove(this.sparkInstMesh);
    this.sparkInstMat.dispose();
    this.sparkInstMesh.dispose();

    for (const s of this.smokes) {
      this.root.remove(s.sprite);
      s.mat.dispose();
    }
    this.smokes.length = 0;

    this.sparkShardGeo.dispose();
    this.fireballGeo.dispose();
    this.planeRingGeo.dispose();
    this.circleGeo.dispose();
    this.tracerStreakGeo.dispose();
    this.tracerCoreGeo.dispose();
    this.beamCylinderGeo.dispose();
    this.ascensionRingGeo.dispose();
    this.ghostSilhouetteGeo.dispose();
    this.ghostStreakArcGeo.dispose();

    this.scene.remove(this.root);
  }
}
