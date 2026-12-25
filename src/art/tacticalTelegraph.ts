// ============================================================================
// LAST BEACON: ASHES OF TERRA (《最后信标：地球余烬》)
// 3D Tactical Telegraph, Placed Synergy Arcs & Build-Preview Beam System
// Zero Runtime Per-Frame Allocations | Minimal Draw Calls via Instancing/Batching
// ============================================================================

import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { SpawnDirection } from '../data';
import type { SynergyLinkEndpoint } from './dysonTypes';

type SynergyKind = SynergyLinkEndpoint['kind'];

const MAX_CHEVRON_INSTANCES = 64;
const CHEVRONS_PER_DIR = 4;
const SLOTS_PER_DIR = CHEVRONS_PER_DIR + 1; // 4 marching chevrons + 1 edge beacon pulse marker
const MARCH_OUTER_RADIUS = 42.0;
const MARCH_INNER_RADIUS = 20.0;
const EDGE_BEACON_RADIUS = 42.4;
const GROUND_Y = 0.14;

const MAX_PREVIEW_LINKS = 12;
const PREVIEW_SEGMENTS = 10;

// Colors: placed synergy arcs
const SYNERGY_PLACED_HEX: Record<'solar' | 'brittle' | 'thermal', string> = {
  solar: '#facc15',
  brittle: '#38bdf8',
  thermal: '#fb923c',
};

// Colors: hover build-preview links
const PREVIEW_HEX: Record<SynergyKind, string> = {
  power_preview: '#22d3ee',
  unpowered_preview: '#f97316',
  solar: '#facc15',
  brittle: '#c084fc',
  thermal: '#fb923c',
};

const COLOR_DAY_AMBER = new THREE.Color('#fbbf24');
const COLOR_DAY_CORAL = new THREE.Color('#fb7185');
const COLOR_BOSS_CRIMSON = new THREE.Color('#f43f5e');
const COLOR_BOSS_GOLD = new THREE.Color('#fde047');
const COLOR_NIGHT_SOFT = new THREE.Color('#f59e0b');
const COLOR_NIGHT_BOSS = new THREE.Color('#fb7185');

const UP_VEC = new THREE.Vector3(0, 1, 0);
const RIGHT_VEC = new THREE.Vector3(1, 0, 0);

/**
 * Matches src/game/spatial.ts directionToVector exactly:
 * Three.js Y-Up: +X = East, -X = West, -Z = North, +Z = South
 */
function directionToXZ(dir: SpawnDirection): { x: number; z: number } {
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

/**
 * Builds a crisp beveled V-chevron lying flat on XZ ground, pointing straight along +Z
 * so orienting with yaw = atan2(inwardX, inwardZ) aims directly at (0, 0).
 */
function createChevronGeometry(): THREE.ExtrudeGeometry {
  const shape = new THREE.Shape();
  // Drawn in 2D with apex pointing to -Y -> rotateX(-PI/2) maps (x, y, z) to (x, z, -y),
  // so apex points cleanly along +Z and extrusion lifts upward along +Y.
  shape.moveTo(0, -1.05); // sharp leading tip (+Z)
  shape.lineTo(1.75, 0.45); // right outer wing tip
  shape.lineTo(1.18, 0.92); // right trailing heel
  shape.lineTo(0, -0.1); // inner V-notch
  shape.lineTo(-1.18, 0.92); // left trailing heel
  shape.lineTo(-1.75, 0.45); // left outer wing tip
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.032,
    bevelEnabled: true,
    bevelSegments: 1,
    steps: 1,
    bevelSize: 0.045,
    bevelThickness: 0.022,
  });
  geo.rotateX(-Math.PI / 2);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Creates a pre-allocated crossed-quad curved ribbon geometry with fixed vertex/index count
 * so preview links can update curve control points in-place with zero GPU/GC allocations.
 */
function createPooledRibbonGeometry(segments: number): THREE.BufferGeometry {
  const ringCount = segments + 1;
  const positions = new Float32Array(ringCount * 4 * 3);
  const indices: number[] = [];
  for (let i = 0; i < segments; i++) {
    const a = i * 4;
    const b = (i + 1) * 4;
    // Horizontal flat ribbon quad
    indices.push(a, a + 1, b, a + 1, b + 1, b);
    // Vertical fin ribbon quad (ensures crisp readability from steep & shallow angles)
    indices.push(a + 2, a + 3, b + 2, a + 3, b + 3, b + 2);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setIndex(indices);
  return geo;
}

interface PreviewSlot {
  mesh: THREE.Mesh;
  geo: THREE.BufferGeometry;
  mat: THREE.MeshBasicMaterial;
  posAttr: THREE.BufferAttribute;
  kind: SynergyKind;
  sig: string;
  active: boolean;
}

interface DirectionEntry {
  outX: number;
  outZ: number;
  yawInward: number;
}

export class TacticalTelegraphSystem {
  public readonly group = new THREE.Group();

  // Wave direction chevron instanced renderer (1 single draw call for all directions)
  private readonly chevronGeo: THREE.BufferGeometry;
  private readonly chevronMat: THREE.MeshBasicMaterial;
  private readonly chevronMesh: THREE.InstancedMesh;
  private activeDirs: DirectionEntry[] = [];
  private hasBoss = false;
  private phaseAlpha = 0.72;
  private hasUpdatedOnce = false;
  private marchPhase = 0;

  // Persistent placed synergy arcs (grouped by kind -> max 3 draw calls total)
  private readonly synergyGroup = new THREE.Group();
  private readonly synergyMats: Record<'solar' | 'brittle' | 'thermal', THREE.MeshBasicMaterial>;
  private readonly synergyMeshes: Partial<Record<'solar' | 'brittle' | 'thermal', THREE.Mesh>> = {};
  private lastSynergySig = '';

  // Pre-allocated pool of up to 12 hover build-preview curved ribbons (zero runtime allocs)
  private readonly previewGroup = new THREE.Group();
  private readonly previewSlots: PreviewSlot[] = [];
  private activePreviewCount = 0;

  // Scratch math objects (zero per-frame allocations)
  private readonly tempPos = new THREE.Vector3();
  private readonly tempScale = new THREE.Vector3();
  private readonly tempQuat = new THREE.Quaternion();
  private readonly tempMat4 = new THREE.Matrix4();
  private readonly tempColor = new THREE.Color();
  private readonly tempBaseColor = new THREE.Color();
  private readonly tempStart = new THREE.Vector3();
  private readonly tempMid = new THREE.Vector3();
  private readonly tempEnd = new THREE.Vector3();
  private readonly tempCurve = new THREE.QuadraticBezierCurve3(
    new THREE.Vector3(),
    new THREE.Vector3(),
    new THREE.Vector3()
  );
  private readonly tempPt = new THREE.Vector3();
  private readonly tempTan = new THREE.Vector3();
  private readonly tempSideA = new THREE.Vector3();
  private readonly tempSideB = new THREE.Vector3();

  constructor() {
    this.group.name = 'TacticalTelegraphSystem';

    // 1. Wave Approach Chevrons (Single InstancedMesh, base color #ffffff for clean instanceColor)
    this.chevronGeo = createChevronGeometry();
    this.chevronMat = new THREE.MeshBasicMaterial({
      color: '#ffffff',
      vertexColors: false,
      transparent: true,
      opacity: 1.0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
      toneMapped: false,
    });
    this.chevronMesh = new THREE.InstancedMesh(
      this.chevronGeo,
      this.chevronMat,
      MAX_CHEVRON_INSTANCES
    );
    this.chevronMesh.name = 'WaveApproachChevrons';
    this.chevronMesh.count = 0;
    this.chevronMesh.frustumCulled = false;
    this.chevronMesh.castShadow = false;
    this.chevronMesh.receiveShadow = false;
    this.chevronMesh.renderOrder = 4;

    // Pre-initialize instanceColor buffer for WebGL/SwiftShader safety
    this.tempColor.set('#ffffff');
    for (let i = 0; i < MAX_CHEVRON_INSTANCES; i++) {
      this.chevronMesh.setColorAt(i, this.tempColor);
    }
    if (this.chevronMesh.instanceColor) {
      this.chevronMesh.instanceColor.needsUpdate = true;
    }
    this.group.add(this.chevronMesh);

    // 2. Persistent Placed Synergy Arcs (1 material & 1 merged mesh per kind, max 3)
    this.synergyGroup.name = 'PlacedSynergyArcs';
    this.synergyMats = {
      solar: new THREE.MeshBasicMaterial({
        color: SYNERGY_PLACED_HEX.solar,
        transparent: true,
        opacity: 0.72,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        toneMapped: false,
      }),
      brittle: new THREE.MeshBasicMaterial({
        color: SYNERGY_PLACED_HEX.brittle,
        transparent: true,
        opacity: 0.74,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        toneMapped: false,
      }),
      thermal: new THREE.MeshBasicMaterial({
        color: SYNERGY_PLACED_HEX.thermal,
        transparent: true,
        opacity: 0.74,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        toneMapped: false,
      }),
    };
    this.group.add(this.synergyGroup);

    // 3. Pre-allocated Pool of 12 Curved Preview Ribbon Beams
    this.previewGroup.name = 'PreviewSynergyBeams';
    for (let i = 0; i < MAX_PREVIEW_LINKS; i++) {
      const geo = createPooledRibbonGeometry(PREVIEW_SEGMENTS);
      const mat = new THREE.MeshBasicMaterial({
        color: PREVIEW_HEX.power_preview,
        transparent: true,
        opacity: 0.85,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
        toneMapped: false,
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.visible = false;
      mesh.frustumCulled = false;
      mesh.castShadow = false;
      mesh.receiveShadow = false;
      mesh.renderOrder = 6;
      this.previewGroup.add(mesh);

      this.previewSlots.push({
        mesh,
        geo,
        mat,
        posAttr: geo.getAttribute('position') as THREE.BufferAttribute,
        kind: 'power_preview',
        sig: '',
        active: false,
      });
    }
    this.group.add(this.previewGroup);
  }

  public setWaveDirections(
    directions: readonly SpawnDirection[],
    hasBoss: boolean
  ): void {
    this.hasBoss = hasBoss;
    const seen = new Set<SpawnDirection>();
    const nextDirs: DirectionEntry[] = [];
    const maxDirs = Math.floor(MAX_CHEVRON_INSTANCES / SLOTS_PER_DIR);

    for (const dir of directions) {
      if (seen.has(dir) || nextDirs.length >= maxDirs) continue;
      seen.add(dir);
      const vec = directionToXZ(dir);
      // Inward vector toward (0, 0) is (-vec.x, -vec.z)
      const yawInward = Math.atan2(-vec.x, -vec.z);
      nextDirs.push({ outX: vec.x, outZ: vec.z, yawInward });
    }
    this.activeDirs = nextDirs;

    if (nextDirs.length === 0) {
      this.chevronMesh.count = 0;
    }
  }

  private clearSynergyMeshes(): void {
    const keys: Array<'solar' | 'brittle' | 'thermal'> = ['solar', 'brittle', 'thermal'];
    for (const k of keys) {
      const m = this.synergyMeshes[k];
      if (m) {
        this.synergyGroup.remove(m);
        m.geometry.dispose();
        delete this.synergyMeshes[k];
      }
    }
  }

  public setSynergyLinks(links: readonly SynergyLinkEndpoint[]): void {
    // Build fast structural signature to skip redundant TubeGeometry rebuilds
    let sig = `${links.length}|`;
    for (let i = 0; i < links.length; i++) {
      const l = links[i];
      sig += `${l.kind}:${l.fromX.toFixed(1)},${l.fromY.toFixed(1)},${l.fromZ.toFixed(1)}-${l.toX.toFixed(1)},${l.toY.toFixed(1)},${l.toZ.toFixed(1)};`;
    }
    if (sig === this.lastSynergySig) return;
    this.lastSynergySig = sig;

    this.clearSynergyMeshes();
    if (links.length === 0) return;

    const buckets: Record<'solar' | 'brittle' | 'thermal', THREE.BufferGeometry[]> = {
      solar: [],
      brittle: [],
      thermal: [],
    };

    for (const ep of links) {
      const start = new THREE.Vector3(ep.fromX, ep.fromY, ep.fromZ);
      const end = new THREE.Vector3(ep.toX, ep.toY, ep.toZ);
      const dist = start.distanceTo(end);
      if (dist < 0.25) continue;

      const archLift = Math.min(3.4, 0.85 + dist * 0.14);
      const mid = new THREE.Vector3(
        (ep.fromX + ep.toX) * 0.5,
        Math.max(ep.fromY, ep.toY) + archLift,
        (ep.fromZ + ep.toZ) * 0.5
      );
      const curve = new THREE.QuadraticBezierCurve3(start, mid, end);
      const tubeGeo = new THREE.TubeGeometry(curve, 16, 0.068, 5, false);

      // Map strictly into the 3 persistent synergy kind buckets
      const bucketKey: 'solar' | 'brittle' | 'thermal' =
        ep.kind === 'brittle'
          ? 'brittle'
          : ep.kind === 'thermal' || ep.kind === 'unpowered_preview'
            ? 'thermal'
            : 'solar';
      buckets[bucketKey].push(tubeGeo);
    }

    const keys: Array<'solar' | 'brittle' | 'thermal'> = ['solar', 'brittle', 'thermal'];
    for (const k of keys) {
      const geos = buckets[k];
      if (geos.length === 0) continue;

      const merged =
        geos.length === 1 ? geos[0] : mergeGeometries(geos, false);
      if (geos.length > 1) {
        for (const g of geos) g.dispose();
      }
      if (!merged) continue;

      const mesh = new THREE.Mesh(merged, this.synergyMats[k]);
      mesh.castShadow = false;
      mesh.receiveShadow = false;
      mesh.frustumCulled = false;
      mesh.renderOrder = 4;
      this.synergyGroup.add(mesh);
      this.synergyMeshes[k] = mesh;
    }
  }

  private writeRibbonVertices(slot: PreviewSlot, ep: SynergyLinkEndpoint): boolean {
    this.tempStart.set(ep.fromX, ep.fromY, ep.fromZ);
    this.tempEnd.set(ep.toX, ep.toY, ep.toZ);
    const dist = this.tempStart.distanceTo(this.tempEnd);
    if (dist < 0.25) return false;

    const archLift = Math.min(3.6, 0.9 + dist * 0.14);
    this.tempMid.set(
      (ep.fromX + ep.toX) * 0.5,
      Math.max(ep.fromY, ep.toY) + archLift,
      (ep.fromZ + ep.toZ) * 0.5
    );
    this.tempCurve.v0.copy(this.tempStart);
    this.tempCurve.v1.copy(this.tempMid);
    this.tempCurve.v2.copy(this.tempEnd);

    const arr = slot.posAttr.array as Float32Array;
    const baseHalfWidth =
      ep.kind === 'unpowered_preview' ? 0.12 : ep.kind === 'power_preview' ? 0.1 : 0.135;

    for (let i = 0; i <= PREVIEW_SEGMENTS; i++) {
      const t = i / PREVIEW_SEGMENTS;
      this.tempCurve.getPoint(t, this.tempPt);
      this.tempCurve.getTangent(t, this.tempTan);
      if (this.tempTan.lengthSq() < 1e-6) {
        this.tempTan.set(0, 0, 1);
      } else {
        this.tempTan.normalize();
      }

      const ref = Math.abs(this.tempTan.y) > 0.9 ? RIGHT_VEC : UP_VEC;
      this.tempSideA.crossVectors(this.tempTan, ref).normalize();
      this.tempSideB.crossVectors(this.tempTan, this.tempSideA).normalize();

      // Gentle taper at both anchor ends for crisp aerospace beam feel
      const taper = 0.55 + 0.45 * Math.sin(t * Math.PI);
      const w = baseHalfWidth * taper;
      const base = i * 12;

      // Side A (-sideA, +sideA)
      arr[base] = this.tempPt.x - this.tempSideA.x * w;
      arr[base + 1] = this.tempPt.y - this.tempSideA.y * w;
      arr[base + 2] = this.tempPt.z - this.tempSideA.z * w;
      arr[base + 3] = this.tempPt.x + this.tempSideA.x * w;
      arr[base + 4] = this.tempPt.y + this.tempSideA.y * w;
      arr[base + 5] = this.tempPt.z + this.tempSideA.z * w;

      // Side B (-sideB, +sideB)
      arr[base + 6] = this.tempPt.x - this.tempSideB.x * w;
      arr[base + 7] = this.tempPt.y - this.tempSideB.y * w;
      arr[base + 8] = this.tempPt.z - this.tempSideB.z * w;
      arr[base + 9] = this.tempPt.x + this.tempSideB.x * w;
      arr[base + 10] = this.tempPt.y + this.tempSideB.y * w;
      arr[base + 11] = this.tempPt.z + this.tempSideB.z * w;
    }

    slot.posAttr.needsUpdate = true;
    return true;
  }

  public setPreviewLinks(links: readonly SynergyLinkEndpoint[]): void {
    const count = Math.min(MAX_PREVIEW_LINKS, links.length);
    let used = 0;

    for (let i = 0; i < count; i++) {
      const ep = links[i];
      const slot = this.previewSlots[used];
      const sig = `${ep.kind}:${ep.fromX.toFixed(2)},${ep.fromY.toFixed(2)},${ep.fromZ.toFixed(2)}-${ep.toX.toFixed(2)},${ep.toY.toFixed(2)},${ep.toZ.toFixed(2)}`;

      if (slot.sig !== sig) {
        const ok = this.writeRibbonVertices(slot, ep);
        if (!ok) continue;
        slot.sig = sig;
        slot.kind = ep.kind;
        slot.mat.color.set(PREVIEW_HEX[ep.kind]);
      }

      slot.active = true;
      slot.mesh.visible = true;
      used++;
    }

    for (let i = used; i < MAX_PREVIEW_LINKS; i++) {
      const slot = this.previewSlots[i];
      if (slot.active) {
        slot.active = false;
        slot.mesh.visible = false;
      }
    }
    this.activePreviewCount = used;
  }

  public update(
    time: number,
    dt: number,
    isDayPhase: boolean,
    prepRatio: number
  ): void {
    const clampedDt = Math.max(0, Math.min(0.1, dt));
    const clampedPrep = Math.max(0, Math.min(1, prepRatio));
    const urgency = 1 - clampedPrep; // 0 at start of day -> 1 right before night strike

    // Smoothly transition wave chevron intensity between Day prep & Night combat
    const targetAlpha = isDayPhase
      ? 0.64 + urgency * 0.32
      : 0.22;
    if (!this.hasUpdatedOnce || clampedDt <= 0) {
      this.phaseAlpha = targetAlpha;
      this.hasUpdatedOnce = true;
    } else {
      const damp = Math.min(1, clampedDt * 4.5);
      this.phaseAlpha += (targetAlpha - this.phaseAlpha) * damp;
    }

    // 1. Update wave approach chevron arrows (1 single InstancedMesh draw call)
    if (this.activeDirs.length > 0) {
      const marchSpeed = isDayPhase
        ? (this.hasBoss ? 0.52 : 0.34) + urgency * 0.28
        : 0.22;
      this.marchPhase = (this.marchPhase + clampedDt * marchSpeed) % 1;

      const pulseFreq = this.hasBoss ? 7.4 : isDayPhase ? 3.8 + urgency * 2.4 : 2.1;
      const globalPulse = Math.sin(time * pulseFreq) * 0.5 + 0.5;

      // Pick base hue palette for day vs night vs boss waves
      if (isDayPhase) {
        if (this.hasBoss) {
          this.tempBaseColor.copy(COLOR_BOSS_CRIMSON).lerp(COLOR_BOSS_GOLD, globalPulse * 0.55);
        } else {
          this.tempBaseColor.copy(COLOR_DAY_AMBER).lerp(COLOR_DAY_CORAL, 0.2 + urgency * 0.45);
        }
      } else {
        this.tempBaseColor.copy(this.hasBoss ? COLOR_NIGHT_BOSS : COLOR_NIGHT_SOFT);
      }

      let idx = 0;
      const span = MARCH_OUTER_RADIUS - MARCH_INNER_RADIUS;

      for (let d = 0; d < this.activeDirs.length; d++) {
        const entry = this.activeDirs[d];
        this.tempQuat.setFromAxisAngle(UP_VEC, entry.yawInward);

        // 4 marching chevron arrows moving inward from 42m -> 20m
        for (let c = 0; c < CHEVRONS_PER_DIR; c++) {
          if (idx >= MAX_CHEVRON_INSTANCES) break;
          const p = (c / CHEVRONS_PER_DIR + this.marchPhase) % 1;
          const radius = MARCH_OUTER_RADIUS - p * span;

          // Smooth fade in at spawn rim (42m) & fade out before inner bastion (20m)
          const edgeFadeIn = p < 0.14 ? p / 0.14 : 1;
          const edgeFadeOut = p > 0.74 ? (1 - p) / 0.26 : 1;
          const wavePulse = 0.8 + 0.28 * Math.sin(time * pulseFreq - c * 1.15);
          const alpha =
            this.phaseAlpha * edgeFadeIn * edgeFadeOut * wavePulse;

          const chevronScale = 0.88 + (1 - p) * 0.14 + (this.hasBoss ? 0.14 : 0);
          this.tempPos.set(entry.outX * radius, GROUND_Y, entry.outZ * radius);
          this.tempScale.set(chevronScale * 1.18, 1.0, chevronScale);
          this.tempMat4.compose(this.tempPos, this.tempQuat, this.tempScale);
          this.chevronMesh.setMatrixAt(idx, this.tempMat4);

          // AdditiveBlending: scale RGB cleanly by alpha so individual chevrons fade crisply
          const boost = isDayPhase ? (this.hasBoss ? 1.25 : 1.12) : 0.92;
          this.tempColor.copy(this.tempBaseColor).multiplyScalar(alpha * boost);
          this.chevronMesh.setColorAt(idx, this.tempColor);
          idx++;
        }

        // 1 edge beacon pulse marker anchored at the spawn horizon rim (42.4m)
        if (idx < MAX_CHEVRON_INSTANCES) {
          const beaconBeat = 0.5 + 0.5 * Math.sin(time * (this.hasBoss ? 8.0 : 4.2) + d * 0.9);
          const beaconScale = (this.hasBoss ? 1.52 : 1.32) + beaconBeat * 0.24;
          const beaconAlpha = isDayPhase
            ? Math.min(1.18, this.phaseAlpha * (0.95 + beaconBeat * 0.42))
            : 0.26 + beaconBeat * 0.08;

          this.tempPos.set(
            entry.outX * EDGE_BEACON_RADIUS,
            GROUND_Y + 0.02,
            entry.outZ * EDGE_BEACON_RADIUS
          );
          this.tempScale.set(beaconScale * 1.15, 1.35, beaconScale * 1.08);
          this.tempMat4.compose(this.tempPos, this.tempQuat, this.tempScale);
          this.chevronMesh.setMatrixAt(idx, this.tempMat4);

          this.tempColor
            .copy(this.hasBoss ? COLOR_BOSS_GOLD : COLOR_DAY_CORAL)
            .lerp(this.tempBaseColor, 0.35)
            .multiplyScalar(beaconAlpha);
          this.chevronMesh.setColorAt(idx, this.tempColor);
          idx++;
        }
      }

      this.chevronMesh.count = idx;
      this.chevronMesh.instanceMatrix.needsUpdate = true;
      if (this.chevronMesh.instanceColor) {
        this.chevronMesh.instanceColor.needsUpdate = true;
      }
    } else if (this.chevronMesh.count !== 0) {
      this.chevronMesh.count = 0;
    }

    // 2. Gentle living energy pulse on persistent placed synergy arcs
    const synPulse = Math.sin(time * 3.1) * 0.1;
    this.synergyMats.solar.opacity = (isDayPhase ? 0.68 : 0.56) + synPulse;
    this.synergyMats.brittle.opacity = (isDayPhase ? 0.72 : 0.6) - synPulse * 0.8;
    this.synergyMats.thermal.opacity = (isDayPhase ? 0.72 : 0.6) + Math.sin(time * 3.8 + 1.1) * 0.1;

    // 3. Responsive pulse on active hover build-preview ribbon beams
    if (this.activePreviewCount > 0) {
      const fastPulse = Math.sin(time * 8.5) * 0.5 + 0.5;
      const slowPulse = Math.sin(time * 4.5) * 0.5 + 0.5;
      for (let i = 0; i < this.activePreviewCount; i++) {
        const slot = this.previewSlots[i];
        if (!slot.active) continue;
        if (slot.kind === 'unpowered_preview') {
          slot.mat.opacity = 0.42 + fastPulse * 0.48;
        } else {
          slot.mat.opacity = 0.62 + slowPulse * 0.28;
        }
      }
    }
  }

  public dispose(): void {
    this.clearSynergyMeshes();
    this.synergyMats.solar.dispose();
    this.synergyMats.brittle.dispose();
    this.synergyMats.thermal.dispose();

    for (const slot of this.previewSlots) {
      this.previewGroup.remove(slot.mesh);
      slot.geo.dispose();
      slot.mat.dispose();
    }
    this.previewSlots.length = 0;

    this.chevronMesh.count = 0;
    this.group.remove(this.chevronMesh);
    this.chevronGeo.dispose();
    this.chevronMat.dispose();
    this.chevronMesh.dispose();
  }
}
