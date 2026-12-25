// ============================================================================
// LAST BEACON: ASHES OF TERRA (《最后信标：地球余烬》)
// Resource Nodes, POI Landmarks, Pickups & Holographic Build Preview Library
// 100% Procedural PBR + Custom GLSL Shaders (Zero External Assets)
// ============================================================================

import * as THREE from 'three';
import type { TowerId } from '../data';
import { mergeStaticMeshesInGroup } from './meshBatcher';
import {
  type BuildPreviewRig,
  type FlashableMatEntry,
  type ResourceNodeRig,
  WHITE_COLOR,
  enableShadows,
  registerFlashable,
} from './rigTypes';
import {
  createEnergyCoreMaterial,
  createHoloShieldMaterial,
  createVolumetricBeamMaterial,
} from './shaders';
import {
  getGlowSpriteTexture,
  getSciFiArmorPBR,
  getSolarCellTexture,
  getWastelandPBR,
} from './textures';
import { createRangeRingMesh } from './rangeRing';
import { createTowerMesh } from './towers';

// ============================================================================
// Helper: Chamfered Extruded Silhouette
// ============================================================================

function createBeveledExtrude(
  points: Array<[number, number]>,
  depth: number,
  bevelSize = 0.03,
  bevelThickness = 0.03
): THREE.ExtrudeGeometry {
  const shape = new THREE.Shape();
  points.forEach(([x, y], idx) => {
    if (idx === 0) shape.moveTo(x, y);
    else shape.lineTo(x, y);
  });
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: true,
    bevelSegments: 2,
    steps: 1,
    bevelSize,
    bevelThickness,
  });
  geo.translate(0, 0, -depth * 0.5);
  return geo;
}

// ============================================================================
// 1. Tactical Range Ring Helper
// ============================================================================

export { createRangeRingMesh };

// ============================================================================
// 2. Resource Nodes & POI Landmarks (Scrap, Crystal, Relic, Field Log)
// ============================================================================

interface CachedResourceMeshSpec {
  target: 'group' | 'scale';
  matSlot: string;
  geometry: THREE.BufferGeometry;
  castShadow: boolean;
  receiveShadow: boolean;
  renderOrder: number;
}

const resourceStaticCache = new Map<'scrap' | 'crystal', CachedResourceMeshSpec[]>();
const pickupPrototypeCache = new Map<'scrap' | 'crystal' | 'xp' | 'heal', THREE.Group>();

// ============================================================================
// Cached Grounded Dark Radial Contact Shadow Discs (Zero Per-Entity Allocs)
// ============================================================================

let cachedContactShadowTex: THREE.CanvasTexture | null = null;
let cachedContactShadowGeo: THREE.PlaneGeometry | null = null;
const contactShadowMatCache = new Map<number, THREE.MeshBasicMaterial>();

function getContactShadowTexture(): THREE.CanvasTexture {
  if (cachedContactShadowTex) return cachedContactShadowTex;
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const cx = size * 0.5;
  const grad = ctx.createRadialGradient(cx, cx, 3, cx, cx, cx);
  grad.addColorStop(0.0, 'rgba(10, 7, 5, 0.82)');
  grad.addColorStop(0.42, 'rgba(12, 9, 7, 0.50)');
  grad.addColorStop(0.75, 'rgba(14, 10, 8, 0.18)');
  grad.addColorStop(1.0, 'rgba(14, 10, 8, 0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.needsUpdate = true;
  cachedContactShadowTex = tex;
  return tex;
}

function createContactShadowDisc(diameter: number, opacity: number, yOffset = 0.025): THREE.Mesh {
  if (!cachedContactShadowGeo) {
    cachedContactShadowGeo = new THREE.PlaneGeometry(1, 1);
    cachedContactShadowGeo.rotateX(-Math.PI / 2);
    cachedContactShadowGeo.userData.shared = true;
  }
  const key = Math.round(opacity * 100);
  let mat = contactShadowMatCache.get(key);
  if (!mat) {
    mat = new THREE.MeshBasicMaterial({
      map: getContactShadowTexture(),
      color: '#120d0a',
      transparent: true,
      opacity,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    });
    mat.userData.shared = true;
    contactShadowMatCache.set(key, mat);
  }
  const disc = new THREE.Mesh(cachedContactShadowGeo, mat);
  disc.name = 'GroundedContactShadow';
  disc.position.y = yOffset;
  disc.scale.set(diameter, 1, diameter);
  disc.castShadow = false;
  disc.receiveShadow = false;
  disc.renderOrder = 1;
  return disc;
}

export function createResourceNodeMesh(
  kind: 'scrap' | 'crystal' | 'relic' | 'field_log'
): ResourceNodeRig {
  const group = new THREE.Group();
  group.name = `ResourceNode_${kind}`;

  const flashables: FlashableMatEntry[] = [];
  const scaleContainer = new THREE.Group();
  group.add(scaleContainer);

  const animators: Array<(time: number, dt: number, hpRatio: number) => void> = [];
  const animatedNodes: THREE.Object3D[] = [];
  let usedStaticCache = false;
  let cacheMatMap: Map<THREE.Material, string> | null = null;

  switch (kind) {
    // ------------------------------------------------------------------------
    // A. SCRAP — Weathered Industrial Military Wreckage / Supply Pod + Salvage Beacon
    // ------------------------------------------------------------------------
    case 'scrap': {
      const rustArmorPBR = getSciFiArmorPBR('#614435', '#8c6542', true);
      const wastelandPBR = getWastelandPBR();
      const hullMat = registerFlashable(
        flashables,
        new THREE.MeshStandardMaterial({
          color: '#d4beb0',
          map: rustArmorPBR.map,
          bumpMap: rustArmorPBR.bumpMap,
          bumpScale: 0.06,
          roughnessMap: rustArmorPBR.roughnessMap,
          roughness: 0.56,
          metalness: 0.68,
        })
      );

      const darkGirderMat = registerFlashable(
        flashables,
        new THREE.MeshStandardMaterial({
          color: '#2c292b',
          roughness: 0.54,
          metalness: 0.8,
        })
      );

      const supplyPodMat = registerFlashable(
        flashables,
        new THREE.MeshStandardMaterial({
          color: '#5a636d',
          map: rustArmorPBR.map,
          bumpMap: rustArmorPBR.bumpMap,
          bumpScale: 0.05,
          roughness: 0.52,
          metalness: 0.72,
        })
      );

      const scorchedDirtMat = registerFlashable(
        flashables,
        new THREE.MeshStandardMaterial({
          color: '#593e30',
          bumpMap: wastelandPBR.bumpMap,
          bumpScale: 0.25,
          roughness: 0.95,
          metalness: 0.05,
          flatShading: true,
        })
      );

      const beaconDiodeMat = registerFlashable(
        flashables,
        new THREE.MeshStandardMaterial({
          color: '#fef08a',
          emissive: '#f59e0b',
          emissiveIntensity: 1.45,
          roughness: 0.14,
          metalness: 0.2,
        })
      );

      // Grounded dark radial contact shadow disc (zero floating / pasted-on look)
      const scrapShadow = createContactShadowDisc(4.2, 0.64, 0.025);
      group.add(scrapShadow);
      animatedNodes.push(scrapShadow);

      const cachedSpecs = resourceStaticCache.get('scrap');
      const matsBySlot: Record<string, THREE.Material> = {
        hull: hullMat,
        pod: supplyPodMat,
        girder: darkGirderMat,
        dirt: scorchedDirtMat,
      };
      if (cachedSpecs) {
        usedStaticCache = true;
        for (const spec of cachedSpecs) {
          const m = new THREE.Mesh(spec.geometry, matsBySlot[spec.matSlot]);
          m.castShadow = spec.castShadow;
          m.receiveShadow = spec.receiveShadow;
          m.renderOrder = spec.renderOrder;
          (spec.target === 'scale' ? scaleContainer : group).add(m);
        }
      } else {
        cacheMatMap = new Map<THREE.Material, string>([
          [hullMat, 'hull'],
          [supplyPodMat, 'pod'],
          [darkGirderMat, 'girder'],
          [scorchedDirtMat, 'dirt'],
        ]);

      // Sculpted impact dirt berm + displaced earth clods embedding wreckage into desert floor
      const mound = new THREE.Mesh(
        new THREE.CylinderGeometry(1.18, 1.78, 0.24, 9),
        scorchedDirtMat
      );
      mound.position.y = 0.11;
      group.add(mound);

      for (let i = 0; i < 7; i++) {
        const a = (i / 7) * Math.PI * 2 + 0.35;
        const r = 1.15 + (i % 3) * 0.24;
        const clod = new THREE.Mesh(
          new THREE.DodecahedronGeometry(0.28 + (i % 2) * 0.11, 0),
          scorchedDirtMat
        );
        clod.scale.set(1.45, 0.48 + (i % 3) * 0.12, 1.15);
        clod.position.set(Math.cos(a) * r, 0.09, Math.sin(a) * r);
        clod.rotation.set(i * 0.4, a, i * 0.25);
        group.add(clod);
      }

      // Tilted oxidized military supply-pod / dropship hull bulkhead slab
      const mainHull = new THREE.Mesh(
        createBeveledExtrude(
          [
            [-0.96, 0],
            [0.88, 0],
            [0.66, 1.06],
            [-0.44, 1.24],
            [-1.08, 0.54],
          ],
          0.98,
          0.05,
          0.05
        ),
        hullMat
      );
      mainHull.position.set(-0.2, 0.2, -0.06);
      mainHull.rotation.set(0.18, 0.42, -0.32);
      scaleContainer.add(mainHull);

      // Heavy bolted steel rib bands clamping across the supply pod hull
      for (const ribX of [-0.52, 0.16]) {
        const hullRib = new THREE.Mesh(
          new THREE.BoxGeometry(0.14, 1.14, 1.08),
          darkGirderMat
        );
        hullRib.position.set(-0.2 + ribX * 0.85, 0.68, -0.06 + ribX * 0.32);
        hullRib.rotation.set(0.18, 0.42, -0.32);
        scaleContainer.add(hullRib);
      }

      // Half-buried military supply cargo crate leaning on the starboard flank
      const supplyCrate = new THREE.Mesh(
        new THREE.BoxGeometry(0.86, 0.56, 0.68),
        supplyPodMat
      );
      supplyCrate.position.set(-0.62, 0.3, 0.62);
      supplyCrate.rotation.set(0.14, -0.52, 0.24);
      scaleContainer.add(supplyCrate);

      const crateStrap = new THREE.Mesh(
        new THREE.BoxGeometry(0.9, 0.14, 0.72),
        darkGirderMat
      );
      crateStrap.position.copy(supplyCrate.position);
      crateStrap.rotation.copy(supplyCrate.rotation);
      scaleContainer.add(crateStrap);

      // Secondary torn armored wing / bulkhead hatch panel resting against wreckage
      const wingPlate = new THREE.Mesh(
        createBeveledExtrude(
          [
            [-0.68, 0],
            [0.68, 0],
            [0.44, 0.96],
            [-0.54, 0.8],
          ],
          0.16,
          0.025,
          0.025
        ),
        supplyPodMat
      );
      wingPlate.position.set(0.64, 0.16, 0.44);
      wingPlate.rotation.set(-0.48, -0.65, 0.22);
      scaleContainer.add(wingPlate);

      // Broken turbine intake ring with bent fan blades
      const turbineGroup = new THREE.Group();
      turbineGroup.position.set(0.46, 0.62, -0.36);
      turbineGroup.rotation.set(0.32, 0.55, 0.28);
      scaleContainer.add(turbineGroup);

      const cowling = new THREE.Mesh(
        new THREE.CylinderGeometry(0.46, 0.5, 0.42, 14, 1, true),
        darkGirderMat
      );
      cowling.rotation.x = Math.PI / 2;
      turbineGroup.add(cowling);

      const cowlingRim = new THREE.Mesh(
        new THREE.TorusGeometry(0.47, 0.06, 8, 18),
        hullMat
      );
      cowlingRim.position.z = 0.2;
      turbineGroup.add(cowlingRim);

      const hub = new THREE.Mesh(
        new THREE.ConeGeometry(0.14, 0.34, 8),
        darkGirderMat
      );
      hub.rotation.x = Math.PI / 2;
      hub.position.z = 0.1;
      turbineGroup.add(hub);

      // 5 bent metallic turbine blades
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2 + 0.15;
        const blade = new THREE.Mesh(
          new THREE.BoxGeometry(0.12, 0.36, 0.03),
          darkGirderMat
        );
        blade.position.set(Math.cos(a) * 0.23, Math.sin(a) * 0.23, 0.04);
        blade.rotation.z = a + (i % 2 === 0 ? 0.32 : -0.18);
        blade.rotation.y = 0.48;
        turbineGroup.add(blade);
      }

      // Protruding twisted steel structural girders
      const girderSpecs: Array<[number, number, number, number, number, number, number]> = [
        [-0.58, 0.86, 0.42, 0.45, 0.22, 0.52, 1.32],
        [0.12, 0.98, 0.18, -0.32, 0.5, -0.44, 1.15],
        [-0.36, 0.48, -0.68, 0.72, -0.3, 0.16, 1.02],
      ];
      for (const [x, y, z, rx, ry, rz, len] of girderSpecs) {
        const girder = new THREE.Mesh(
          new THREE.BoxGeometry(0.11, len, 0.13),
          darkGirderMat
        );
        girder.position.set(x, y, z);
        girder.rotation.set(rx, ry, rz);
        scaleContainer.add(girder);
      }

      // Armored salvage beacon mast with protective lamp guard collar
      const beaconMast = new THREE.Mesh(
        new THREE.CylinderGeometry(0.035, 0.055, 0.78, 6),
        darkGirderMat
      );
      beaconMast.position.set(-0.22, 1.48, -0.04);
      beaconMast.rotation.z = -0.16;
      scaleContainer.add(beaconMast);

      const beaconGuard = new THREE.Mesh(
        new THREE.CylinderGeometry(0.16, 0.14, 0.1, 6),
        darkGirderMat
      );
      beaconGuard.position.set(-0.16, 1.78, -0.04);
      scaleContainer.add(beaconGuard);
      }

      const beaconDiode = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.12, 0),
        beaconDiodeMat
      );
      beaconDiode.position.set(-0.15, 1.9, -0.04);
      scaleContainer.add(beaconDiode);

      const diodeHaloMat = new THREE.SpriteMaterial({
        map: getGlowSpriteTexture(),
        color: '#f59e0b',
        transparent: true,
        opacity: 0.55,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const diodeHalo = new THREE.Sprite(diodeHaloMat);
      diodeHalo.scale.set(1.35, 1.35, 1);
      diodeHalo.position.copy(beaconDiode.position);
      scaleContainer.add(diodeHalo);

      animatedNodes.push(beaconDiode);
      animators.push((time, _dt, hpRatio) => {
        const s = 0.48 + Math.max(0, Math.min(1, hpRatio)) * 0.52;
        scaleContainer.scale.setScalar(s);
        // Crisp industrial salvage beacon double-blink pulse
        const cycle = (time * 0.95) % 1.0;
        const blink = cycle < 0.14 || (cycle > 0.22 && cycle < 0.34) ? 1.0 : 0.18;
        beaconDiodeMat.emissiveIntensity = 0.55 + blink * 1.45;
        diodeHaloMat.opacity = 0.18 + blink * 0.52;
        beaconDiode.rotation.y = time * 1.4;
      });
      break;
    }

    // ------------------------------------------------------------------------
    // B. CRYSTAL — Layered Jagged Basalt Crater + Faceted Quartz Crystal Spires
    // ------------------------------------------------------------------------
    case 'crystal': {
      const wastelandPBR = getWastelandPBR();
      const obsidianMat = registerFlashable(
        flashables,
        new THREE.MeshStandardMaterial({
          color: '#202633',
          bumpMap: wastelandPBR.bumpMap,
          bumpScale: 0.32,
          roughness: 0.84,
          metalness: 0.18,
          flatShading: true,
        })
      );

      const basaltRimMat = registerFlashable(
        flashables,
        new THREE.MeshStandardMaterial({
          color: '#2e3848',
          bumpMap: wastelandPBR.bumpMap,
          bumpScale: 0.28,
          roughness: 0.88,
          metalness: 0.14,
          flatShading: true,
        })
      );

      // Refined faceted crystalline quartz (specular highlights + luminous inner depth without white blowout)
      const crystalMat = registerFlashable(
        flashables,
        new THREE.MeshStandardMaterial({
          color: '#3ec6dc',
          emissive: '#0891b2',
          emissiveIntensity: 0.72,
          roughness: 0.16,
          metalness: 0.18,
          flatShading: true,
        })
      );

      // Luminous core crystal heart (subtle selective bloom on central hero spire & shards)
      const brightTipMat = registerFlashable(
        flashables,
        new THREE.MeshStandardMaterial({
          color: '#9eeef8',
          emissive: '#22d3ee',
          emissiveIntensity: 1.08,
          roughness: 0.16,
          metalness: 0.18,
          flatShading: true,
        })
      );

      // Grounded dark radial contact shadow disc
      const crystalShadow = createContactShadowDisc(3.9, 0.64, 0.025);
      group.add(crystalShadow);
      animatedNodes.push(crystalShadow);

      const cachedCrystalSpecs = resourceStaticCache.get('crystal');
      const crystalMatsBySlot: Record<string, THREE.Material> = {
        obsidian: obsidianMat,
        basalt: basaltRimMat,
        crystal: crystalMat,
        brightTip: brightTipMat,
      };
      if (cachedCrystalSpecs) {
        usedStaticCache = true;
        for (const spec of cachedCrystalSpecs) {
          const m = new THREE.Mesh(spec.geometry, crystalMatsBySlot[spec.matSlot]);
          m.castShadow = spec.castShadow;
          m.receiveShadow = spec.receiveShadow;
          m.renderOrder = spec.renderOrder;
          (spec.target === 'scale' ? scaleContainer : group).add(m);
        }
      } else {
        cacheMatMap = new Map<THREE.Material, string>([
          [obsidianMat, 'obsidian'],
          [basaltRimMat, 'basalt'],
          [crystalMat, 'crystal'],
          [brightTipMat, 'brightTip'],
        ]);

      // Sculpted layered jagged dark-basalt rock crater cradling the quartz cluster
      const innerBed = new THREE.Mesh(
        new THREE.CylinderGeometry(0.92, 1.48, 0.34, 8),
        obsidianMat
      );
      innerBed.position.y = 0.16;
      group.add(innerBed);

      // 8 asymmetric jagged layered dark-basalt rock crags forming an organic crater rim
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2 + (i % 2) * 0.18;
        const rad = 0.96 + (i % 3) * 0.16;
        const crag = new THREE.Mesh(
          new THREE.DodecahedronGeometry(0.42 + (i % 3) * 0.08, 0),
          i % 2 === 0 ? obsidianMat : basaltRimMat
        );
        crag.scale.set(1.32, 0.56 + (i % 3) * 0.18, 0.92);
        crag.position.set(
          Math.cos(a) * rad,
          0.18 + (i % 2) * 0.08,
          Math.sin(a) * rad
        );
        crag.rotation.set(Math.sin(a) * 0.34, a + 0.4, -Math.cos(a) * 0.34);
        group.add(crag);

        // Lower outer fractured basalt scree wedge stepping down smoothly into desert dirt
        const wedge = new THREE.Mesh(
          new THREE.DodecahedronGeometry(0.28, 0),
          basaltRimMat
        );
        wedge.scale.set(1.5, 0.34, 1.1);
        wedge.position.set(
          Math.cos(a + 0.35) * (rad + 0.42),
          0.08,
          Math.sin(a + 0.35) * (rad + 0.42)
        );
        wedge.rotation.set(0.15, a, -0.15);
        group.add(wedge);
      }

      // Recessed luminous mineral vein fissure bed at crater heart
      const seamDisc = new THREE.Mesh(
        new THREE.CylinderGeometry(0.62, 0.72, 0.06, 7),
        crystalMat
      );
      seamDisc.position.y = 0.34;
      group.add(seamDisc);

      // 9 asymmetric faceted crystalline quartz spires (hexagonal/pentagonal shafts + pointed tips)
      const spireSpecs: Array<[number, number, number, number, number, number, number, number]> = [
        // [x, z, radius, height, sides, rx, rz, ry]
        [0.0, 0.0, 0.34, 2.34, 6, 0.06, -0.05, 0.2],
        [0.42, 0.22, 0.24, 1.72, 6, 0.26, -0.32, 0.8],
        [-0.44, 0.24, 0.23, 1.64, 5, 0.3, 0.28, 1.5],
        [0.14, -0.46, 0.22, 1.54, 6, -0.34, -0.14, 2.1],
        [-0.46, -0.34, 0.19, 1.32, 5, -0.32, 0.36, 0.4],
        [0.62, -0.24, 0.17, 1.18, 6, -0.26, -0.48, 2.8],
        [-0.12, 0.56, 0.18, 1.14, 5, 0.46, 0.12, 1.1],
        [0.4, 0.56, 0.14, 0.9, 5, 0.5, -0.42, 0.6],
        [-0.56, 0.02, 0.15, 0.98, 6, 0.12, 0.48, 2.3],
      ];

      spireSpecs.forEach(([x, z, r, h, sides, rx, rz, ry], idx) => {
        const spireGroup = new THREE.Group();
        spireGroup.position.set(x, 0.28, z);
        spireGroup.rotation.set(rx, ry, rz);

        // Tapered hexagonal/pentagonal quartz shaft + sharp crystal pyramid termination
        const shaftH = h * 0.58;
        const tipH = h * 0.42;
        const mat = idx === 0 ? brightTipMat : crystalMat;

        const shaft = new THREE.Mesh(
          new THREE.CylinderGeometry(r * 0.84, r, shaftH, sides),
          mat
        );
        shaft.position.y = shaftH * 0.5;
        spireGroup.add(shaft);

        const tip = new THREE.Mesh(
          new THREE.CylinderGeometry(0, r * 0.84, tipH, sides),
          mat
        );
        tip.position.y = shaftH + tipH * 0.5;
        spireGroup.add(tip);

        // Dark basalt mineral collar anchoring the crystal root into the crater rock
        if (idx < 4) {
          const collar = new THREE.Mesh(
            new THREE.CylinderGeometry(r * 1.12, r * 1.28, 0.22, sides),
            obsidianMat
          );
          collar.position.y = 0.08;
          spireGroup.add(collar);
        }

        scaleContainer.add(spireGroup);
      });
      }

      // 2 slender orbiting levitating crystal shards
      const orbitGroup = new THREE.Group();
      orbitGroup.position.y = 1.66;
      scaleContainer.add(orbitGroup);

      const shards: THREE.Mesh[] = [];
      for (let i = 0; i < 2; i++) {
        const a = i * Math.PI;
        const shard = new THREE.Mesh(
          new THREE.OctahedronGeometry(0.13, 0),
          brightTipMat
        );
        shard.scale.set(0.58, 1.72, 0.58);
        shard.position.set(Math.cos(a) * 0.9, i === 0 ? 0.18 : -0.14, Math.sin(a) * 0.9);
        orbitGroup.add(shard);
        shards.push(shard);
      }

      // Restrained turquoise atmospheric glow halo (preserves crisp crystal facets)
      const crystalHaloMat = new THREE.SpriteMaterial({
        map: getGlowSpriteTexture(),
        color: '#22d3ee',
        transparent: true,
        opacity: 0.4,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const crystalHalo = new THREE.Sprite(crystalHaloMat);
      crystalHalo.scale.set(2.8, 2.8, 1);
      crystalHalo.position.y = 1.42;
      scaleContainer.add(crystalHalo);

      animatedNodes.push(orbitGroup);
      animators.push((time, dt, hpRatio) => {
        const s = 0.45 + Math.max(0, Math.min(1, hpRatio)) * 0.55;
        scaleContainer.scale.setScalar(s);
        orbitGroup.rotation.y += dt * 1.4;
        shards.forEach((sh, i) => {
          sh.rotation.y = time * 2.4 + i;
          sh.position.y = (i === 0 ? 0.18 : -0.14) + Math.sin(time * 3.2 + i * 2.2) * 0.13;
        });
        const shimmer = 0.5 + 0.5 * Math.sin(time * 2.9);
        crystalMat.emissiveIntensity = 0.62 + shimmer * 0.24;
        brightTipMat.emissiveIntensity = 0.94 + shimmer * 0.26;
        crystalHaloMat.opacity = 0.3 + shimmer * 0.16;
      });
      break;
    }

    // ------------------------------------------------------------------------
    // C. RELIC — Tilted Orbital Re-Entry Drop Pod + Volumetric Gold Callout Beam
    // ------------------------------------------------------------------------
    case 'relic': {
      const podArmorPBR = getSciFiArmorPBR('#475569', '#f59e0b', true);
      const titaniumMat = registerFlashable(
        flashables,
        new THREE.MeshStandardMaterial({
          color: '#d8e0eb',
          map: podArmorPBR.map,
          bumpMap: podArmorPBR.bumpMap,
          bumpScale: 0.045,
          roughnessMap: podArmorPBR.roughnessMap,
          roughness: 0.34,
          metalness: 0.78,
        })
      );

      const heatShieldMat = registerFlashable(
        flashables,
        new THREE.MeshStandardMaterial({
          color: '#262428',
          roughness: 0.68,
          metalness: 0.48,
        })
      );

      const goldStrobeMat = registerFlashable(
        flashables,
        new THREE.MeshStandardMaterial({
          color: '#fef9c3',
          emissive: '#fbbf24',
          emissiveIntensity: 2.3,
          roughness: 0.12,
          metalness: 0.2,
        })
      );

      // Grounded dark radial contact shadow disc under the re-entry crater
      const relicShadow = createContactShadowDisc(4.1, 0.62, 0.025);
      group.add(relicShadow);
      animatedNodes.push(relicShadow);

      // Scorched crater ring on ground
      const craterRim = new THREE.Mesh(
        new THREE.TorusGeometry(1.38, 0.24, 7, 16),
        heatShieldMat
      );
      craterRim.rotation.x = Math.PI / 2;
      craterRim.scale.set(1, 1, 0.52);
      craterRim.position.y = 0.1;
      group.add(craterRim);

      // Tilted Hexagonal Orbital Re-Entry Drop Pod (~16 deg embedded tilt)
      const podPivot = new THREE.Group();
      podPivot.position.y = 0.18;
      podPivot.rotation.set(0.24, 0.35, -0.18);
      scaleContainer.add(podPivot);

      // Scorched ablative lower heat-shield nosecone
      const ablativeBase = new THREE.Mesh(
        new THREE.CylinderGeometry(0.88, 0.58, 0.52, 6),
        heatShieldMat
      );
      ablativeBase.position.y = 0.26;
      podPivot.add(ablativeBase);

      // Main beveled hexagonal titanium pod fuselage
      const podBody = new THREE.Mesh(
        new THREE.CylinderGeometry(0.76, 0.92, 1.38, 6),
        titaniumMat
      );
      podBody.position.y = 1.18;
      podPivot.add(podBody);

      // Glowing golden core seam + recessed energy core heart
      const goldCoreMat = createEnergyCoreMaterial('#fef08a', '#f59e0b');
      goldCoreMat.uniforms.uIntensity.value = 1.85;

      const coreSeamRing = new THREE.Mesh(
        new THREE.CylinderGeometry(0.86, 0.89, 0.22, 6),
        goldCoreMat
      );
      coreSeamRing.position.y = 1.12;
      podPivot.add(coreSeamRing);

      // 3 vertical golden seam strips + 3 deployed aerodynamic landing fins
      for (let i = 0; i < 3; i++) {
        const a = (i / 3) * Math.PI * 2;
        const finGroup = new THREE.Group();
        finGroup.rotation.y = a;

        // Vertical golden hatch seam
        const seam = new THREE.Mesh(
          new THREE.BoxGeometry(0.11, 1.18, 0.08),
          goldStrobeMat
        );
        seam.position.set(0, 1.18, 0.82);
        finGroup.add(seam);

        // Deployed landing air-brake fin + hydraulic strut
        const finBlade = new THREE.Mesh(
          createBeveledExtrude(
            [
              [0, 0],
              [0.58, -0.18],
              [0.44, 0.72],
              [0, 0.92],
            ],
            0.12,
            0.02,
            0.02
          ),
          titaniumMat
        );
        finBlade.rotation.y = -Math.PI / 2;
        finBlade.position.set(0, 0.62, 0.84);
        finBlade.rotation.x = 0.26;
        finGroup.add(finBlade);

        const strut = new THREE.Mesh(
          new THREE.CylinderGeometry(0.035, 0.04, 0.64, 6),
          heatShieldMat
        );
        strut.position.set(0, 0.36, 1.02);
        strut.rotation.x = 0.55;
        finGroup.add(strut);

        // Blinking golden recovery strobe on each upper shoulder
        const strobe = new THREE.Mesh(
          new THREE.SphereGeometry(0.085, 8, 8),
          goldStrobeMat
        );
        strobe.position.set(0, 1.9, 0.68);
        finGroup.add(strobe);

        podPivot.add(finGroup);
      }

      // Upper beveled recovery cap + telemetry beacon dish
      const upperCap = new THREE.Mesh(
        new THREE.CylinderGeometry(0.42, 0.74, 0.44, 6),
        titaniumMat
      );
      upperCap.position.y = 2.08;
      podPivot.add(upperCap);

      const apexBeacon = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.24, 0),
        goldStrobeMat
      );
      apexBeacon.position.y = 2.48;
      podPivot.add(apexBeacon);

      // Orbiting golden recovery telemetry ring
      const haloRing = new THREE.Mesh(
        new THREE.TorusGeometry(1.36, 0.045, 8, 32),
        goldStrobeMat
      );
      haloRing.position.y = 1.62;
      scaleContainer.add(haloRing);

      // Refined soft volumetric GLSL shader callout beam
      const beamMat = createVolumetricBeamMaterial('#fbbf24', 0.28);
      const beamMesh = new THREE.Mesh(
        new THREE.CylinderGeometry(0.42, 0.96, 22, 20, 1, true),
        beamMat
      );
      beamMesh.position.y = 11.2;
      beamMesh.renderOrder = 4;
      group.add(beamMesh);

      const groundRing = createRangeRingMesh(2.1, '#facc15');
      group.add(groundRing);

      animatedNodes.push(apexBeacon, haloRing, groundRing, beamMesh);
      animators.push((time) => {
        goldCoreMat.uniforms.uTime.value = time;
        beamMat.uniforms.uTime.value = time;
        beamMat.uniforms.uOpacity.value = 0.24 + Math.sin(time * 2.8) * 0.06;

        const strobeBlink = Math.pow(0.5 + 0.5 * Math.sin(time * 6.4), 2.0);
        goldStrobeMat.emissiveIntensity = 1.35 + strobeBlink * 1.4;
        apexBeacon.rotation.y = time * 2.2;
        haloRing.rotation.x = 0.55 + Math.sin(time * 1.3) * 0.22;
        haloRing.rotation.y = time * 1.45;
        groundRing.rotation.z = time * 0.65;
      });
      break;
    }

    // ------------------------------------------------------------------------
    // D. FIELD_LOG — Tripod Tactical Black-Box Relay + Solar Wing + Holo Data
    // ------------------------------------------------------------------------
    case 'field_log': {
      const vaultPBR = getSciFiArmorPBR('#2a3545', '#38bdf8', true);
      const vaultMat = registerFlashable(
        flashables,
        new THREE.MeshStandardMaterial({
          color: '#cfd9e6',
          map: vaultPBR.map,
          bumpMap: vaultPBR.bumpMap,
          bumpScale: 0.04,
          roughnessMap: vaultPBR.roughnessMap,
          roughness: 0.36,
          metalness: 0.76,
        })
      );

      const legSteelMat = registerFlashable(
        flashables,
        new THREE.MeshStandardMaterial({
          color: '#242e3d',
          roughness: 0.42,
          metalness: 0.82,
        })
      );

      const solarWingMat = registerFlashable(
        flashables,
        new THREE.MeshStandardMaterial({
          color: '#344960',
          map: getSolarCellTexture(),
          emissive: '#0c2542',
          emissiveIntensity: 0.2,
          roughness: 0.2,
          metalness: 0.76,
        })
      );

      // Grounded dark radial contact shadow disc beneath tripod feet
      const logShadow = createContactShadowDisc(2.55, 0.58, 0.025);
      group.add(logShadow);
      animatedNodes.push(logShadow);

      const cyanLedMat = registerFlashable(
        flashables,
        new THREE.MeshStandardMaterial({
          color: '#e0f2fe',
          emissive: '#38bdf8',
          emissiveIntensity: 2.15,
          roughness: 0.12,
          metalness: 0.15,
        })
      );

      // 3 splayed armored tripod legs with bolted terrain footpads
      for (let i = 0; i < 3; i++) {
        const a = (i / 3) * Math.PI * 2 + Math.PI / 6;
        const legGroup = new THREE.Group();
        legGroup.rotation.y = a;

        const leg = new THREE.Mesh(
          new THREE.CylinderGeometry(0.055, 0.075, 1.15, 6),
          legSteelMat
        );
        leg.position.set(0, 0.46, 0.44);
        leg.rotation.x = -0.46;
        legGroup.add(leg);

        const pad = new THREE.Mesh(
          new THREE.CylinderGeometry(0.14, 0.18, 0.09, 6),
          legSteelMat
        );
        pad.position.set(0, 0.045, 0.72);
        legGroup.add(pad);

        scaleContainer.add(legGroup);
      }

      // Central tripod hub + angled armored data-vault black-box casing
      const hubCore = new THREE.Mesh(
        new THREE.CylinderGeometry(0.24, 0.3, 0.36, 6),
        legSteelMat
      );
      hubCore.position.y = 0.88;
      scaleContainer.add(hubCore);

      const dataVault = new THREE.Mesh(
        createBeveledExtrude(
          [
            [-0.38, -0.24],
            [0.38, -0.24],
            [0.32, 0.26],
            [-0.32, 0.26],
          ],
          0.52,
          0.03,
          0.03
        ),
        vaultMat
      );
      dataVault.position.set(0, 1.18, 0.04);
      dataVault.rotation.x = -0.24;
      scaleContainer.add(dataVault);

      // Blinking cyan status LEDs on data-vault front bezel
      const ledMeshes: THREE.Mesh[] = [];
      for (let i = 0; i < 3; i++) {
        const led = new THREE.Mesh(
          new THREE.BoxGeometry(0.09, 0.045, 0.04),
          cyanLedMat
        );
        led.position.set(-0.14 + i * 0.14, 1.24, 0.32);
        led.rotation.x = -0.24;
        scaleContainer.add(led);
        ledMeshes.push(led);
      }

      // Tiny tilted photovoltaic solar panel wing mounted on articulated side arm
      const solarArm = new THREE.Mesh(
        new THREE.CylinderGeometry(0.03, 0.035, 0.46, 6),
        legSteelMat
      );
      solarArm.rotation.z = -Math.PI / 3;
      solarArm.position.set(0.46, 1.24, -0.06);
      scaleContainer.add(solarArm);

      const solarFrame = new THREE.Group();
      solarFrame.position.set(0.76, 1.38, -0.06);
      solarFrame.rotation.set(0.48, 0.24, -0.32);
      scaleContainer.add(solarFrame);

      const panelBack = new THREE.Mesh(
        new THREE.BoxGeometry(0.68, 0.045, 0.46),
        legSteelMat
      );
      solarFrame.add(panelBack);

      const panelFace = new THREE.Mesh(
        new THREE.BoxGeometry(0.62, 0.055, 0.4),
        solarWingMat
      );
      panelFace.position.y = 0.008;
      solarFrame.add(panelFace);

      // Hovering spinning holographic data octahedron inside a glowing Fresnel signal ring
      const holoGroup = new THREE.Group();
      holoGroup.position.y = 2.25;
      scaleContainer.add(holoGroup);

      const dataPrism = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.42, 0),
        cyanLedMat
      );
      dataPrism.scale.set(0.82, 1.38, 0.82);
      holoGroup.add(dataPrism);

      const fresnelShellMat = createHoloShieldMaterial('#38bdf8', 0.62);
      fresnelShellMat.uniforms.uHexScale.value = 7.0;
      const fresnelShell = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.62, 1),
        fresnelShellMat
      );
      holoGroup.add(fresnelShell);

      const signalRing = new THREE.Mesh(
        new THREE.TorusGeometry(0.84, 0.05, 10, 32),
        fresnelShellMat
      );
      holoGroup.add(signalRing);

      // Soft volumetric cyan callout beam
      const logBeamMat = createVolumetricBeamMaterial('#38bdf8', 0.24);
      const logBeam = new THREE.Mesh(
        new THREE.CylinderGeometry(0.24, 0.56, 17, 16, 1, true),
        logBeamMat
      );
      logBeam.position.y = 9.0;
      logBeam.renderOrder = 4;
      group.add(logBeam);

      const scanRing = createRangeRingMesh(1.9, '#38bdf8');
      group.add(scanRing);

      animatedNodes.push(holoGroup, scanRing, logBeam, ...ledMeshes);
      animators.push((time) => {
        fresnelShellMat.uniforms.uTime.value = time;
        logBeamMat.uniforms.uTime.value = time;
        logBeamMat.uniforms.uOpacity.value = 0.2 + Math.sin(time * 3.2) * 0.06;

        holoGroup.position.y = 2.25 + Math.sin(time * 2.9) * 0.16;
        dataPrism.rotation.y = time * 2.1;
        fresnelShell.rotation.y = -time * 1.2;
        fresnelShell.rotation.z = time * 0.7;
        signalRing.rotation.x = 0.65 + Math.sin(time * 1.5) * 0.25;
        signalRing.rotation.y = time * 1.3;
        scanRing.rotation.z = -time * 0.85;

        const blink = 0.5 + 0.5 * Math.sin(time * 8.0);
        cyanLedMat.emissiveIntensity = 1.65 + blink * 0.85;
        ledMeshes.forEach((led, idx) => {
          const active = Math.sin(time * 7.5 - idx * 1.4) > -0.15;
          led.scale.y = active ? 1.0 : 0.45;
        });
      });
      break;
    }
  }

  enableShadows(scaleContainer, true, true);
  // Ensure volumetric callout beams & holographic shells never cast shadows
  group.traverse((obj) => {
    if (obj instanceof THREE.Mesh && obj.material instanceof THREE.ShaderMaterial) {
      obj.castShadow = false;
      obj.receiveShadow = false;
    }
  });

  // Batch static sub-meshes inside both scaleContainer and outer base group
  if (!usedStaticCache) {
    mergeStaticMeshesInGroup(scaleContainer, { skip: animatedNodes });
    mergeStaticMeshesInGroup(group, { skip: [scaleContainer, ...animatedNodes] });

    if ((kind === 'scrap' || kind === 'crystal') && cacheMatMap) {
      const specs: CachedResourceMeshSpec[] = [];
      const animSet = new Set<THREE.Object3D>(animatedNodes);
      const recordMeshes = (container: THREE.Group, target: 'group' | 'scale') => {
        for (const child of container.children) {
          if (child === scaleContainer || animSet.has(child)) continue;
          if (child instanceof THREE.Mesh && !Array.isArray(child.material)) {
            const slot = cacheMatMap!.get(child.material);
            if (slot) {
              child.geometry.userData.shared = true;
              specs.push({
                target,
                matSlot: slot,
                geometry: child.geometry,
                castShadow: child.castShadow,
                receiveShadow: child.receiveShadow,
                renderOrder: child.renderOrder,
              });
            }
          }
        }
      };
      recordMeshes(scaleContainer, 'scale');
      recordMeshes(group, 'group');
      if (specs.length > 0) {
        resourceStaticCache.set(kind, specs);
      }
    }
  }

  const setHitFlash = (v: number): void => {
    const f = Math.max(0, Math.min(1, v));
    for (const entry of flashables) {
      entry.mat.emissive.copy(entry.baseEmissive).lerp(WHITE_COLOR, f);
      entry.mat.emissiveIntensity = entry.baseEmissiveIntensity + f * 1.85;
    }
  };

  const update = (time: number, dt: number, hpRatio: number): void => {
    for (const anim of animators) {
      anim(time, dt, hpRatio);
    }
  };

  return { group, update, setHitFlash };
}

// ============================================================================
// 3. Collectible Drop Pickup Meshes (Faceted Alloy, Crystal, XP, Nanite Heal)
// ============================================================================

export function createPickupMesh(
  kind: 'scrap' | 'crystal' | 'xp' | 'heal'
): THREE.Group {
  const cachedProto = pickupPrototypeCache.get(kind);
  if (cachedProto) {
    return cachedProto.clone(true);
  }

  const group = new THREE.Group();
  group.name = `Pickup_${kind}`;

  const glowTex = getGlowSpriteTexture();

  if (kind === 'scrap') {
    // Crisp beveled metallic alloy ingot with glowing amber salvage seam
    const alloyMat = new THREE.MeshStandardMaterial({
      color: '#d98a4a',
      emissive: '#b45309',
      emissiveIntensity: 0.65,
      roughness: 0.28,
      metalness: 0.84,
    });
    const trimMat = new THREE.MeshStandardMaterial({
      color: '#fde68a',
      emissive: '#f59e0b',
      emissiveIntensity: 1.75,
      roughness: 0.16,
      metalness: 0.3,
    });

    const ingotGeo = createBeveledExtrude(
      [
        [-0.22, -0.11],
        [0.22, -0.11],
        [0.16, 0.11],
        [-0.16, 0.11],
      ],
      0.32,
      0.025,
      0.025
    );
    const ingot = new THREE.Mesh(ingotGeo, alloyMat);
    ingot.rotation.set(0.28, 0.55, 0.18);
    group.add(ingot);

    const seamBand = new THREE.Mesh(
      new THREE.BoxGeometry(0.11, 0.25, 0.36),
      trimMat
    );
    seamBand.rotation.copy(ingot.rotation);
    group.add(seamBand);

    const halo = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: glowTex,
        color: '#fb923c',
        transparent: true,
        opacity: 0.64,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    halo.scale.set(1.3, 1.3, 1);
    group.add(halo);
  } else if (kind === 'crystal') {
    // Double-terminated faceted cyan aether crystal shard
    const shardMat = new THREE.MeshStandardMaterial({
      color: '#67e8f9',
      emissive: '#0891b2',
      emissiveIntensity: 1.18,
      roughness: 0.16,
      metalness: 0.18,
      flatShading: true,
    });

    const crystalGroup = new THREE.Group();
    const mid = new THREE.Mesh(
      new THREE.CylinderGeometry(0.16, 0.16, 0.28, 6),
      shardMat
    );
    crystalGroup.add(mid);

    const topPy = new THREE.Mesh(
      new THREE.CylinderGeometry(0, 0.16, 0.26, 6),
      shardMat
    );
    topPy.position.y = 0.27;
    crystalGroup.add(topPy);

    const botPy = new THREE.Mesh(
      new THREE.CylinderGeometry(0.16, 0, 0.22, 6),
      shardMat
    );
    botPy.position.y = -0.25;
    crystalGroup.add(botPy);

    crystalGroup.rotation.z = 0.22;
    group.add(crystalGroup);

    const halo = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: glowTex,
        color: '#22d3ee',
        transparent: true,
        opacity: 0.76,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    halo.scale.set(1.5, 1.5, 1);
    group.add(halo);
  } else if (kind === 'xp') {
    // Glowing emerald-lime data-diamond + angled micro data ring
    const xpMat = new THREE.MeshStandardMaterial({
      color: '#bbf7d0',
      emissive: '#4ade80',
      emissiveIntensity: 1.95,
      roughness: 0.12,
      metalness: 0.15,
    });

    const diamond = new THREE.Mesh(new THREE.OctahedronGeometry(0.21, 0), xpMat);
    diamond.scale.set(0.88, 1.32, 0.88);
    group.add(diamond);

    const dataRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.28, 0.022, 6, 16),
      xpMat
    );
    dataRing.rotation.set(Math.PI / 3, 0.4, 0);
    group.add(dataRing);

    const halo = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: glowTex,
        color: '#4ade80',
        transparent: true,
        opacity: 0.76,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    halo.scale.set(1.18, 1.18, 1);
    group.add(halo);
  } else {
    // 'heal' — Sleek emerald nanite cross-capsule with titanium rim housing
    const naniteMat = new THREE.MeshStandardMaterial({
      color: '#bbf7d0',
      emissive: '#22c55e',
      emissiveIntensity: 1.85,
      roughness: 0.14,
      metalness: 0.15,
    });
    const capsuleRimMat = new THREE.MeshStandardMaterial({
      color: '#cbd5e1',
      roughness: 0.28,
      metalness: 0.8,
    });

    const bar1 = new THREE.Mesh(
      createBeveledExtrude(
        [
          [-0.24, -0.07],
          [0.24, -0.07],
          [0.24, 0.07],
          [-0.24, 0.07],
        ],
        0.14,
        0.02,
        0.02
      ),
      naniteMat
    );
    const bar2 = new THREE.Mesh(
      createBeveledExtrude(
        [
          [-0.07, -0.24],
          [0.07, -0.24],
          [0.07, 0.24],
          [-0.07, 0.24],
        ],
        0.14,
        0.02,
        0.02
      ),
      naniteMat
    );
    const outerRim = new THREE.Mesh(
      new THREE.TorusGeometry(0.32, 0.03, 8, 20),
      capsuleRimMat
    );
    group.add(bar1, bar2, outerRim);

    const halo = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: glowTex,
        color: '#4ade80',
        transparent: true,
        opacity: 0.78,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    halo.scale.set(1.55, 1.55, 1);
    group.add(halo);
  }

  // Grounded dark radial contact shadow disc resting at world y ≈ 0.025 when pickup settles at y = 0.45
  const pickupShadow = createContactShadowDisc(0.92, 0.48, -0.425);
  group.add(pickupShadow);

  // Merge static sub-meshes (skipping shared contact shadow) & mark shared so every enemy drop is a 0-alloc clone
  mergeStaticMeshesInGroup(group, { skip: [pickupShadow] });
  group.traverse((obj) => {
    if (obj instanceof THREE.Mesh) {
      obj.geometry.userData.shared = true;
      if (!Array.isArray(obj.material)) obj.material.userData.shared = true;
    } else if (obj instanceof THREE.Sprite) {
      obj.material.userData.shared = true;
    }
  });
  pickupPrototypeCache.set(kind, group);
  return group.clone(true);
}

// ============================================================================
// 4. Holographic Build Placement Preview Rig (GLSL HoloShield Silhouette)
// ============================================================================

export function createBuildPreview(
  towerId: TowerId,
  range: number
): BuildPreviewRig {
  const group = new THREE.Group();
  group.name = `BuildPreview_${towerId}`;

  const validColor = new THREE.Color('#22d3ee');
  const invalidColor = new THREE.Color('#ef4444');

  const holoMat = createHoloShieldMaterial('#22d3ee', 0.56);
  holoMat.uniforms.uHexScale.value = 8.5;

  // Construct Lv1 tower silhouette and apply holographic GLSL shader cleanly
  const baseRig = createTowerMesh(towerId, 1);
  const replacedMats = new Set<THREE.Material>();
  let animatedDriverAttached = false;

  // Detach non-structural UI overlays (HP bar, overclock ring, glow sprites)
  const toRemove: THREE.Object3D[] = [];
  baseRig.group.traverse((obj) => {
    if (
      obj.name === 'TowerOverlay_HPBar' ||
      obj.name === 'TowerOverlay_Overclock' ||
      obj instanceof THREE.Sprite
    ) {
      toRemove.push(obj);
    }
  });
  for (const overlay of toRemove) {
    overlay.traverse((child) => {
      if (child instanceof THREE.Mesh || child instanceof THREE.Sprite) {
        if (Array.isArray(child.material)) {
          child.material.forEach((m) => replacedMats.add(m));
        } else if (child.material) {
          replacedMats.add(child.material);
        }
      }
    });
    overlay.parent?.remove(overlay);
  }

  baseRig.group.traverse((obj) => {
    if (obj instanceof THREE.Mesh) {
      obj.castShadow = false;
      obj.receiveShadow = false;
      if (Array.isArray(obj.material)) {
        obj.material.forEach((m) => replacedMats.add(m));
      } else if (obj.material) {
        replacedMats.add(obj.material);
      }
      obj.material = holoMat;

      // Drive live scanline/hex shader animation cleanly on render
      if (!animatedDriverAttached) {
        animatedDriverAttached = true;
        obj.onBeforeRender = () => {
          holoMat.uniforms.uTime.value = performance.now() * 0.001;
        };
      }
    }
  });
  replacedMats.forEach((m) => m.dispose());
  group.add(baseRig.group);

  // Crisp 2m × 2m tactical placement footprint tile pad + glowing perimeter border
  const padMat = new THREE.MeshBasicMaterial({
    color: validColor,
    transparent: true,
    opacity: 0.34,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const pad = new THREE.Mesh(new THREE.PlaneGeometry(1.94, 1.94), padMat);
  pad.rotation.x = -Math.PI / 2;
  pad.position.y = 0.085;
  pad.renderOrder = 3;
  group.add(pad);

  // Glowing 2m footprint border frame
  const borderEdges = new THREE.EdgesGeometry(new THREE.BoxGeometry(1.98, 0.06, 1.98));
  const borderMat = new THREE.LineBasicMaterial({
    color: validColor,
    transparent: true,
    opacity: 0.94,
  });
  const borderLines = new THREE.LineSegments(borderEdges, borderMat);
  borderLines.position.y = 0.105;
  group.add(borderLines);

  // Crisp holographic corner L-brackets (merged into 1 draw call for high plateau readability)
  const bracketMat = new THREE.MeshBasicMaterial({
    color: validColor,
    transparent: true,
    opacity: 0.94,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const bracketsGroup = new THREE.Group();
  bracketsGroup.name = 'BuildPreview_CornerBrackets';
  const armLen = 0.46;
  const armThick = 0.072;
  const armHeight = 0.048;
  const cornerOff = 0.99;
  const armXGeo = new THREE.BoxGeometry(armLen, armHeight, armThick);
  const armZGeo = new THREE.BoxGeometry(armThick, armHeight, armLen);
  const postGeo = new THREE.BoxGeometry(0.085, 0.14, 0.085);

  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const armX = new THREE.Mesh(armXGeo, bracketMat);
      armX.position.set(
        sx * (cornerOff - armLen * 0.5 + armThick * 0.5),
        0.115,
        sz * cornerOff
      );
      bracketsGroup.add(armX);

      const armZ = new THREE.Mesh(armZGeo, bracketMat);
      armZ.position.set(
        sx * cornerOff,
        0.115,
        sz * (cornerOff - armLen * 0.5 + armThick * 0.5)
      );
      bracketsGroup.add(armZ);

      const post = new THREE.Mesh(postGeo, bracketMat);
      post.position.set(sx * cornerOff, 0.16, sz * cornerOff);
      bracketsGroup.add(post);
    }
  }
  mergeStaticMeshesInGroup(bracketsGroup);
  bracketsGroup.traverse((obj) => {
    if (obj instanceof THREE.Mesh) {
      obj.castShadow = false;
      obj.receiveShadow = false;
      obj.renderOrder = 4;
    }
  });
  group.add(bracketsGroup);

  // Crisp tactical range ring
  const rangeRing = createRangeRingMesh(Math.max(0.5, range), '#22d3ee');
  rangeRing.visible = range > 0.5;
  group.add(rangeRing);

  const setValid = (valid: boolean): void => {
    const col = valid ? validColor : invalidColor;
    holoMat.uniforms.uColor.value.copy(col);
    padMat.color.copy(col);
    borderMat.color.copy(col);
    bracketMat.color.copy(col);
    (rangeRing.material as THREE.MeshBasicMaterial).color.copy(col);
  };

  const setRange = (newRange: number): void => {
    rangeRing.visible = newRange > 0.5;
    if (newRange > 0.5) {
      rangeRing.scale.set(newRange, 1, newRange);
    }
  };

  return { group, setValid, setRange };
}
