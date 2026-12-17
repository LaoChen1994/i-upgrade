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
    // A. SCRAP — Downed Sci-Fi Rover / Dropship Wreckage + Amber Salvage Diode
    // ------------------------------------------------------------------------
    case 'scrap': {
      const rustArmorPBR = getSciFiArmorPBR('#7c4a2d', '#f59e0b', true);
      const hullMat = registerFlashable(
        flashables,
        new THREE.MeshStandardMaterial({
          color: '#e6cfc2',
          map: rustArmorPBR.map,
          bumpMap: rustArmorPBR.bumpMap,
          bumpScale: 0.055,
          roughnessMap: rustArmorPBR.roughnessMap,
          roughness: 0.44,
          metalness: 0.72,
        })
      );

      const darkGirderMat = registerFlashable(
        flashables,
        new THREE.MeshStandardMaterial({
          color: '#383230',
          roughness: 0.56,
          metalness: 0.78,
        })
      );

      const scorchedDirtMat = registerFlashable(
        flashables,
        new THREE.MeshStandardMaterial({
          color: '#5c4033',
          roughness: 0.94,
          metalness: 0.06,
        })
      );

      const beaconDiodeMat = registerFlashable(
        flashables,
        new THREE.MeshStandardMaterial({
          color: '#fef08a',
          emissive: '#f59e0b',
          emissiveIntensity: 1.9,
          roughness: 0.14,
          metalness: 0.2,
        })
      );

      const cachedSpecs = resourceStaticCache.get('scrap');
      const matsBySlot: Record<string, THREE.Material> = {
        hull: hullMat,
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
          [darkGirderMat, 'girder'],
          [scorchedDirtMat, 'dirt'],
        ]);

      // Impact dirt berm mound
      const mound = new THREE.Mesh(
        new THREE.CylinderGeometry(1.35, 1.72, 0.26, 9),
        scorchedDirtMat
      );
      mound.position.y = 0.12;
      group.add(mound);

      // Tilted oxidized dropship hull bulkhead slab
      const mainHull = new THREE.Mesh(
        createBeveledExtrude(
          [
            [-0.95, 0],
            [0.88, 0],
            [0.64, 1.05],
            [-0.42, 1.25],
            [-1.08, 0.52],
          ],
          0.95,
          0.05,
          0.05
        ),
        hullMat
      );
      mainHull.position.set(-0.18, 0.22, -0.05);
      mainHull.rotation.set(0.18, 0.42, -0.34);
      scaleContainer.add(mainHull);

      // Secondary torn armored wing panel resting against wreckage
      const wingPlate = new THREE.Mesh(
        createBeveledExtrude(
          [
            [-0.65, 0],
            [0.65, 0],
            [0.42, 0.92],
            [-0.52, 0.78],
          ],
          0.16,
          0.025,
          0.025
        ),
        hullMat
      );
      wingPlate.position.set(0.62, 0.16, 0.42);
      wingPlate.rotation.set(-0.48, -0.65, 0.22);
      scaleContainer.add(wingPlate);

      // Broken turbine intake ring with bent fan blades
      const turbineGroup = new THREE.Group();
      turbineGroup.position.set(0.46, 0.62, -0.34);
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
        [-0.58, 0.86, 0.42, 0.45, 0.22, 0.52, 1.35],
        [0.12, 0.98, 0.18, -0.32, 0.5, -0.44, 1.18],
        [-0.36, 0.48, -0.68, 0.72, -0.3, 0.16, 1.05],
      ];
      for (const [x, y, z, rx, ry, rz, len] of girderSpecs) {
        const girder = new THREE.Mesh(
          new THREE.BoxGeometry(0.12, len, 0.14),
          darkGirderMat
        );
        girder.position.set(x, y, z);
        girder.rotation.set(rx, ry, rz);
        scaleContainer.add(girder);
      }

      // Glowing amber salvage beacon diode pulsing on top mast
      const beaconMast = new THREE.Mesh(
        new THREE.CylinderGeometry(0.03, 0.045, 0.72, 6),
        darkGirderMat
      );
      beaconMast.position.set(-0.22, 1.48, -0.04);
      beaconMast.rotation.z = -0.18;
      scaleContainer.add(beaconMast);
      }

      const beaconDiode = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.13, 0),
        beaconDiodeMat
      );
      beaconDiode.position.set(-0.15, 1.86, -0.04);
      scaleContainer.add(beaconDiode);

      const diodeHaloMat = new THREE.SpriteMaterial({
        map: getGlowSpriteTexture(),
        color: '#fbbf24',
        transparent: true,
        opacity: 0.72,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const diodeHalo = new THREE.Sprite(diodeHaloMat);
      diodeHalo.scale.set(1.55, 1.55, 1);
      diodeHalo.position.copy(beaconDiode.position);
      scaleContainer.add(diodeHalo);

      animatedNodes.push(beaconDiode);
      animators.push((time, _dt, hpRatio) => {
        const s = 0.48 + Math.max(0, Math.min(1, hpRatio)) * 0.52;
        scaleContainer.scale.setScalar(s);
        const pulse = 0.5 + 0.5 * Math.sin(time * 4.8);
        beaconDiodeMat.emissiveIntensity = 1.2 + pulse * 1.3;
        diodeHaloMat.opacity = 0.42 + pulse * 0.46;
        beaconDiode.rotation.y = time * 1.6;
      });
      break;
    }

    // ------------------------------------------------------------------------
    // B. CRYSTAL — Volcanic Obsidian Crater + 8 Faceted Spires + Orbiting Shards
    // ------------------------------------------------------------------------
    case 'crystal': {
      const obsidianMat = registerFlashable(
        flashables,
        new THREE.MeshStandardMaterial({
          color: '#1b1e28',
          roughness: 0.56,
          metalness: 0.28,
        })
      );

      const crystalMat = registerFlashable(
        flashables,
        new THREE.MeshStandardMaterial({
          color: '#67e8f9',
          emissive: '#06b6d4',
          emissiveIntensity: 1.75,
          roughness: 0.12,
          metalness: 0.22,
        })
      );

      const brightTipMat = registerFlashable(
        flashables,
        new THREE.MeshStandardMaterial({
          color: '#cffafe',
          emissive: '#22d3ee',
          emissiveIntensity: 2.05,
          roughness: 0.1,
          metalness: 0.18,
        })
      );

      const cachedCrystalSpecs = resourceStaticCache.get('crystal');
      const crystalMatsBySlot: Record<string, THREE.Material> = {
        obsidian: obsidianMat,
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
          [crystalMat, 'crystal'],
          [brightTipMat, 'brightTip'],
        ]);

      // Volcanic obsidian crater rock base sculpted from jagged rock ring
      const craterBase = new THREE.Mesh(
        new THREE.CylinderGeometry(1.05, 1.56, 0.42, 7),
        obsidianMat
      );
      craterBase.position.y = 0.2;
      group.add(craterBase);

      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2 + 0.3;
        const boulder = new THREE.Mesh(
          new THREE.DodecahedronGeometry(0.36 + (i % 2) * 0.1, 0),
          obsidianMat
        );
        boulder.scale.set(1.25, 0.65, 1.0);
        boulder.position.set(
          Math.cos(a) * 1.02,
          0.22,
          Math.sin(a) * 1.02
        );
        boulder.rotation.set(i * 0.7, a, 0.2);
        group.add(boulder);
      }

      // Luminous inner crater pool seam
      const seamDisc = new THREE.Mesh(
        new THREE.CylinderGeometry(0.68, 0.76, 0.08, 7),
        crystalMat
      );
      seamDisc.position.y = 0.42;
      group.add(seamDisc);

      // 8 asymmetric multi-faceted angled crystal spires (5/6-sided tapered cones)
      const spireSpecs: Array<[number, number, number, number, number, number, number, number]> = [
        // [x, z, radius, height, sides, rx, rz, ry]
        [0.0, 0.0, 0.36, 2.38, 6, 0.06, -0.05, 0.2],
        [0.44, 0.22, 0.25, 1.72, 5, 0.28, -0.34, 0.8],
        [-0.46, 0.26, 0.24, 1.62, 6, 0.32, 0.3, 1.5],
        [0.14, -0.48, 0.23, 1.55, 5, -0.36, -0.14, 2.1],
        [-0.48, -0.36, 0.2, 1.32, 5, -0.34, 0.38, 0.4],
        [0.64, -0.26, 0.18, 1.18, 6, -0.26, -0.5, 2.8],
        [-0.12, 0.58, 0.19, 1.15, 5, 0.48, 0.12, 1.1],
        [0.42, 0.58, 0.14, 0.88, 5, 0.52, -0.42, 0.6],
      ];

      spireSpecs.forEach(([x, z, r, h, sides, rx, rz, ry], idx) => {
        const spireGroup = new THREE.Group();
        spireGroup.position.set(x, 0.34, z);
        spireGroup.rotation.set(rx, ry, rz);

        // Lower hexagonal prism shaft + pointed crystal termination
        const shaftH = h * 0.55;
        const tipH = h * 0.45;
        const mat = idx === 0 ? brightTipMat : crystalMat;

        const shaft = new THREE.Mesh(
          new THREE.CylinderGeometry(r * 0.88, r, shaftH, sides),
          mat
        );
        shaft.position.y = shaftH * 0.5;
        spireGroup.add(shaft);

        const tip = new THREE.Mesh(
          new THREE.CylinderGeometry(0, r * 0.88, tipH, sides),
          mat
        );
        tip.position.y = shaftH + tipH * 0.5;
        spireGroup.add(tip);

        scaleContainer.add(spireGroup);
      });
      }

      // 2 tiny orbiting levitating crystal shards
      const orbitGroup = new THREE.Group();
      orbitGroup.position.y = 1.68;
      scaleContainer.add(orbitGroup);

      const shards: THREE.Mesh[] = [];
      for (let i = 0; i < 2; i++) {
        const a = i * Math.PI;
        const shard = new THREE.Mesh(
          new THREE.OctahedronGeometry(0.14, 0),
          brightTipMat
        );
        shard.scale.set(0.62, 1.75, 0.62);
        shard.position.set(Math.cos(a) * 0.92, i === 0 ? 0.18 : -0.14, Math.sin(a) * 0.92);
        orbitGroup.add(shard);
        shards.push(shard);
      }

      // Soft turquoise HDR glow halo
      const crystalHaloMat = new THREE.SpriteMaterial({
        map: getGlowSpriteTexture(),
        color: '#22d3ee',
        transparent: true,
        opacity: 0.68,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const crystalHalo = new THREE.Sprite(crystalHaloMat);
      crystalHalo.scale.set(3.2, 3.2, 1);
      crystalHalo.position.y = 1.45;
      scaleContainer.add(crystalHalo);

      animatedNodes.push(orbitGroup);
      animators.push((time, dt, hpRatio) => {
        const s = 0.45 + Math.max(0, Math.min(1, hpRatio)) * 0.55;
        scaleContainer.scale.setScalar(s);
        orbitGroup.rotation.y += dt * 1.45;
        shards.forEach((sh, i) => {
          sh.rotation.y = time * 2.6 + i;
          sh.position.y = (i === 0 ? 0.18 : -0.14) + Math.sin(time * 3.4 + i * 2.2) * 0.14;
        });
        const shimmer = 0.5 + 0.5 * Math.sin(time * 3.1);
        crystalMat.emissiveIntensity = 1.55 + shimmer * 0.35;
        crystalHaloMat.opacity = 0.52 + shimmer * 0.24;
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
          color: '#ffffff',
          map: getSolarCellTexture(),
          emissive: '#1e3a8a',
          emissiveIntensity: 0.35,
          roughness: 0.18,
          metalness: 0.55,
        })
      );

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
      color: '#a5f3fc',
      emissive: '#06b6d4',
      emissiveIntensity: 1.85,
      roughness: 0.1,
      metalness: 0.22,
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

  // Merge static sub-meshes & mark shared so every enemy drop is a 0-alloc clone
  mergeStaticMeshesInGroup(group);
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
    opacity: 0.28,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const pad = new THREE.Mesh(new THREE.PlaneGeometry(1.94, 1.94), padMat);
  pad.rotation.x = -Math.PI / 2;
  pad.position.y = 0.08;
  pad.renderOrder = 3;
  group.add(pad);

  // Glowing 2m footprint border frame
  const borderEdges = new THREE.EdgesGeometry(new THREE.BoxGeometry(1.98, 0.06, 1.98));
  const borderMat = new THREE.LineBasicMaterial({
    color: validColor,
    transparent: true,
    opacity: 0.88,
  });
  const borderLines = new THREE.LineSegments(borderEdges, borderMat);
  borderLines.position.y = 0.1;
  group.add(borderLines);

  // Crisp tactical range ring
  const rangeRing = createRangeRingMesh(Math.max(0.5, range), '#22d3ee');
  rangeRing.visible = range > 0.5;
  group.add(rangeRing);

  const setValid = (valid: boolean): void => {
    const col = valid ? validColor : invalidColor;
    holoMat.uniforms.uColor.value.copy(col);
    padMat.color.copy(col);
    borderMat.color.copy(col);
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
