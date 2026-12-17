// ============================================================================
// LAST BEACON: ASHES OF TERRA (《最后信标：地球余烬》)
// AAA-Indie Stylized 3D Defense Tower Library (8 Towers × 3 Upgrade Tiers)
// 100% Procedural PBR + Custom GLSL Shaders (Zero External Assets)
// ============================================================================

import * as THREE from 'three';
import { TOWERS, type TowerId } from '../data';
import { mergeStaticMeshesInGroup } from './meshBatcher';
import {
  type FlashableMatEntry,
  type TowerVisualRig,
  WHITE_COLOR,
  createDiegeticHpBar,
  enableShadows,
  registerFlashable,
} from './rigTypes';
import { createEnergyCoreMaterial, createHoloShieldMaterial } from './shaders';
import {
  getConcreteDeckPBR,
  getGlowSpriteTexture,
  getRingDecalTexture,
  getSciFiArmorPBR,
  getSolarCellTexture,
} from './textures';

// ============================================================================
// Geometry Helper: Chamfered / Beveled Extrude
// ============================================================================

function createBeveledExtrude(
  points: Array<[number, number]>,
  depth: number,
  bevelSize = 0.035,
  bevelThickness = 0.035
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
// Shared Industrial Foundation + Hydraulic Outriggers + Tier Chevrons
// ============================================================================

function buildIndustrialFoundation(
  parent: THREE.Group,
  radius: number,
  sides: number,
  level: 1 | 2 | 3,
  accentHex: string,
  concreteMat: THREE.MeshStandardMaterial,
  armorMat: THREE.MeshStandardMaterial,
  darkSteelMat: THREE.MeshStandardMaterial,
  outriggerCount = 4
): void {
  // Lower heavy octagonal/hexagonal concrete slab anchored to ground
  const concreteSlab = new THREE.Mesh(
    new THREE.CylinderGeometry(radius * 0.92, radius * 1.06, 0.28, sides),
    concreteMat
  );
  concreteSlab.position.y = 0.14;
  parent.add(concreteSlab);

  // Upper bolted steel armor collar
  const steelCollar = new THREE.Mesh(
    new THREE.CylinderGeometry(radius * 0.78, radius * 0.9, 0.3, sides),
    armorMat
  );
  steelCollar.position.y = 0.42;
  parent.add(steelCollar);

  // Machined metallic rim ring
  const trimRing = new THREE.Mesh(
    new THREE.TorusGeometry(radius * 0.84, 0.045, 8, sides * 2),
    darkSteelMat
  );
  trimRing.rotation.x = Math.PI / 2;
  trimRing.position.y = 0.29;
  parent.add(trimRing);

  // 4 angled hydraulic stabilizer outriggers biting into wasteland soil
  for (let i = 0; i < outriggerCount; i++) {
    const a = (i / outriggerCount) * Math.PI * 2 + Math.PI / 4;
    const legGroup = new THREE.Group();
    legGroup.rotation.y = a;

    // Angled armored outrigger arm
    const arm = new THREE.Mesh(
      createBeveledExtrude(
        [
          [-0.14, 0],
          [0.14, 0],
          [0.11, 0.38],
          [-0.11, 0.38],
        ],
        0.58,
        0.02,
        0.02
      ),
      darkSteelMat
    );
    arm.position.set(0, 0.24, radius * 0.86);
    arm.rotation.x = 0.42;
    legGroup.add(arm);

    // Hydraulic piston rod gleaming beneath outrigger
    const piston = new THREE.Mesh(
      new THREE.CylinderGeometry(0.045, 0.055, 0.56, 8),
      armorMat
    );
    piston.position.set(0, 0.26, radius * 0.96);
    piston.rotation.x = 0.68;
    legGroup.add(piston);

    // Heavy anchored footpad on wasteland ground
    const footPad = new THREE.Mesh(
      new THREE.CylinderGeometry(0.18, 0.24, 0.12, 6),
      darkSteelMat
    );
    footPad.position.set(0, 0.06, radius * 1.12);
    legGroup.add(footPad);

    parent.add(legGroup);
  }

  // Glowing Lv1 / Lv2 / Lv3 holographic tier chevrons on front & rear bezels
  const chevronColor = level === 3 ? '#fde047' : accentHex;
  const chevronMat = new THREE.MeshStandardMaterial({
    color: '#ffffff',
    emissive: chevronColor,
    emissiveIntensity: 2.1,
    roughness: 0.15,
    metalness: 0.1,
  });

  const chevShape = new THREE.Shape();
  chevShape.moveTo(0, 0.085);
  chevShape.lineTo(0.14, -0.02);
  chevShape.lineTo(0.08, -0.055);
  chevShape.lineTo(0, 0.015);
  chevShape.lineTo(-0.08, -0.055);
  chevShape.lineTo(-0.14, -0.02);
  chevShape.closePath();

  const chevGeo = new THREE.ExtrudeGeometry(chevShape, {
    depth: 0.035,
    bevelEnabled: false,
  });
  chevGeo.translate(0, 0, -0.0175);

  const spacing = 0.14;
  for (const dir of [0, Math.PI]) {
    const rack = new THREE.Group();
    rack.rotation.y = dir;
    for (let i = 0; i < level; i++) {
      const chev = new THREE.Mesh(chevGeo, chevronMat);
      chev.position.set(0, 0.28 + i * spacing, radius * 0.93 - i * 0.03);
      chev.rotation.x = -0.25;
      rack.add(chev);
    }
    parent.add(rack);
  }
}

// ============================================================================
// Main Tower Visual Factory (8 Distinct Archetypes × Lv1-3)
// ============================================================================

export function createTowerMesh(id: TowerId, level: 1 | 2 | 3): TowerVisualRig {
  const cfg = TOWERS[id];
  const group = new THREE.Group();
  group.name = `Tower_${id}_Lv${level}`;

  const flashables: FlashableMatEntry[] = [];
  const animatedNodes: Array<THREE.Object3D | null | undefined> = [];
  const batchableSubgroups: Array<{ root: THREE.Object3D; skip: Array<THREE.Object3D | null | undefined> }> = [];

  const concretePBR = getConcreteDeckPBR();
  const concreteMat = registerFlashable(
    flashables,
    new THREE.MeshStandardMaterial({
      color: '#96a0ac',
      map: concretePBR.map,
      bumpMap: concretePBR.bumpMap,
      bumpScale: 0.05,
      roughnessMap: concretePBR.roughnessMap,
      roughness: 0.9,
      metalness: 0.08,
    })
  );

  const darkSteelMat = registerFlashable(
    flashables,
    new THREE.MeshStandardMaterial({
      color: '#253040',
      roughness: 0.34,
      metalness: 0.82,
    })
  );

  const gunmetalMat = registerFlashable(
    flashables,
    new THREE.MeshStandardMaterial({
      color: '#3a4658',
      roughness: 0.32,
      metalness: 0.78,
    })
  );

  const copperMat = registerFlashable(
    flashables,
    new THREE.MeshStandardMaterial({
      color: '#d97736',
      roughness: 0.24,
      metalness: 0.88,
    })
  );

  const accentGlowMat = registerFlashable(
    flashables,
    new THREE.MeshStandardMaterial({
      color: '#ffffff',
      emissive: cfg.accentColor,
      emissiveIntensity: 1.55 + (level - 1) * 0.32,
      roughness: 0.16,
      metalness: 0.18,
    })
  );

  // Overclock ground aura ring (hidden unless overclocked === true)
  const overclockGroup = new THREE.Group();
  overclockGroup.name = 'TowerOverlay_Overclock';
  overclockGroup.visible = false;
  group.add(overclockGroup);

  const ocDecalMat = new THREE.MeshBasicMaterial({
    map: getRingDecalTexture(),
    color: '#fde047',
    transparent: true,
    opacity: 0.75,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const ocDecalGeo = new THREE.PlaneGeometry(
    cfg.footprintRadius * 2.85,
    cfg.footprintRadius * 2.85
  );
  ocDecalGeo.rotateX(-Math.PI / 2);
  const ocDecal = new THREE.Mesh(ocDecalGeo, ocDecalMat);
  ocDecal.position.y = 0.09;
  overclockGroup.add(ocDecal);

  const ocRimMat = new THREE.MeshBasicMaterial({
    color: '#38bdf8',
    transparent: true,
    opacity: 0.65,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const ocRim = new THREE.Mesh(
    new THREE.TorusGeometry(cfg.footprintRadius * 1.18, 0.045, 8, 32),
    ocRimMat
  );
  ocRim.rotation.x = Math.PI / 2;
  ocRim.position.y = 0.14;
  overclockGroup.add(ocRim);

  let head: THREE.Object3D | undefined;
  const muzzleLocalPos = new THREE.Vector3(0, 1.75, 1.35);
  let hpBarHeight = 3.2;

  const customAnimators: Array<
    (time: number, dt: number, aimYaw: number, recoil: number, oc: boolean) => void
  > = [];
  const noShadowMeshes: THREE.Object3D[] = [];

  const rFoot = cfg.footprintRadius;

  switch (id) {
    // ========================================================================
    // 1. PULSE TURRET (SENTINEL-I) — Heavy White/Gunmetal Autocannon / Gatling
    // ========================================================================
    case 'pulse_turret': {
      const armorPBR = getSciFiArmorPBR('#d6e0eb', '#38bdf8', true);
      const whiteHullMat = registerFlashable(
        flashables,
        new THREE.MeshStandardMaterial({
          color: '#eef3f8',
          map: armorPBR.map,
          bumpMap: armorPBR.bumpMap,
          bumpScale: 0.035,
          roughnessMap: armorPBR.roughnessMap,
          roughness: 0.3,
          metalness: 0.66,
        })
      );

      buildIndustrialFoundation(
        group,
        rFoot,
        8,
        level,
        cfg.accentColor,
        concreteMat,
        whiteHullMat,
        darkSteelMat
      );

      // Armored octagonal turntable bunker pedestal
      const bunkerNeck = new THREE.Mesh(
        new THREE.CylinderGeometry(0.62, 0.78, 0.56 + (level - 1) * 0.1, 8),
        gunmetalMat
      );
      bunkerNeck.position.y = 0.8 + (level - 1) * 0.05;
      group.add(bunkerNeck);

      const turretRing = new THREE.Mesh(
        new THREE.TorusGeometry(0.66, 0.06, 8, 20),
        darkSteelMat
      );
      turretRing.rotation.x = Math.PI / 2;
      turretRing.position.y = 1.06 + (level - 1) * 0.1;
      group.add(turretRing);

      // Gimbaled sloped military gunhouse
      const turretHead = new THREE.Group();
      turretHead.position.y = 1.42 + (level - 1) * 0.12;
      group.add(turretHead);
      head = turretHead;

      const gunhouseWidth = 0.92 + (level - 1) * 0.16;
      const gunhouseGeo = createBeveledExtrude(
        [
          [-0.64, -0.24],
          [0.48, -0.24],
          [0.62, -0.02],
          [0.36, 0.3],
          [-0.56, 0.3],
          [-0.68, 0.06],
        ],
        gunhouseWidth,
        0.04,
        0.04
      );
      // Profile spans Z along X; rotate so front (+X of profile) points along +Z
      gunhouseGeo.rotateY(-Math.PI / 2);
      const gunhouse = new THREE.Mesh(gunhouseGeo, whiteHullMat);
      turretHead.add(gunhouse);

      // Sloped upper carapace lid + rear armored ammo bustle
      const rearBustle = new THREE.Mesh(
        new THREE.CylinderGeometry(0.32, 0.38, 0.48, 6),
        darkSteelMat
      );
      rearBustle.rotation.z = Math.PI / 2;
      rearBustle.position.set(0, 0.06, -0.62);
      turretHead.add(rearBustle);

      const topStrip = new THREE.Mesh(
        new THREE.BoxGeometry(0.46, 0.06, 0.62),
        accentGlowMat
      );
      topStrip.position.set(0, 0.32, -0.08);
      turretHead.add(topStrip);

      // Optical targeting sensor pod (right side of gunhouse)
      const opticPod = new THREE.Group();
      opticPod.position.set(gunhouseWidth * 0.5 + 0.14, 0.16, 0.16);
      turretHead.add(opticPod);

      const opticBox = new THREE.Mesh(
        new THREE.CylinderGeometry(0.14, 0.15, 0.42, 6),
        darkSteelMat
      );
      opticBox.rotation.x = Math.PI / 2;
      opticPod.add(opticBox);

      const opticLens = new THREE.Mesh(
        new THREE.CylinderGeometry(0.085, 0.085, 0.08, 12),
        accentGlowMat
      );
      opticLens.rotation.x = Math.PI / 2;
      opticLens.position.z = 0.22;
      opticPod.add(opticLens);

      // Recoiling weapon assembly
      const barrelGroup = new THREE.Group();
      turretHead.add(barrelGroup);

      const rotaryClusters: THREE.Group[] = [];

      const buildRotaryPod = (
        barrelCount: number,
        length: number,
        clusterRadius: number
      ): THREE.Group => {
        const pod = new THREE.Group();
        for (let b = 0; b < barrelCount; b++) {
          const a = (b / barrelCount) * Math.PI * 2;
          const bMesh = new THREE.Mesh(
            new THREE.CylinderGeometry(0.036, 0.04, length, 8),
            darkSteelMat
          );
          bMesh.rotation.x = Math.PI / 2;
          bMesh.position.set(
            Math.cos(a) * clusterRadius,
            Math.sin(a) * clusterRadius,
            length * 0.5
          );
          pod.add(bMesh);
        }
        // Cooling jacket clamping rings with glowing cyan core collar
        for (const zFrac of [0.35, 0.72]) {
          const clamp = new THREE.Mesh(
            new THREE.CylinderGeometry(
              clusterRadius + 0.055,
              clusterRadius + 0.055,
              0.12,
              10
            ),
            gunmetalMat
          );
          clamp.rotation.x = Math.PI / 2;
          clamp.position.z = length * zFrac;
          pod.add(clamp);
        }
        const coolJacket = new THREE.Mesh(
          new THREE.CylinderGeometry(
            clusterRadius + 0.04,
            clusterRadius + 0.04,
            0.34,
            10
          ),
          accentGlowMat
        );
        coolJacket.rotation.x = Math.PI / 2;
        coolJacket.position.z = length * 0.24;
        pod.add(coolJacket);

        return pod;
      };

      if (level === 1) {
        // Lv1: Twin-ribbed pulse autocannon with cyan accelerator rails
        const mantlet = new THREE.Mesh(
          new THREE.CylinderGeometry(0.18, 0.2, 0.34, 8),
          gunmetalMat
        );
        mantlet.rotation.x = Math.PI / 2;
        mantlet.position.set(0, -0.02, 0.56);
        barrelGroup.add(mantlet);

        for (const yOff of [-0.065, 0.065]) {
          const barrel = new THREE.Mesh(
            new THREE.CylinderGeometry(0.048, 0.058, 1.15, 8),
            darkSteelMat
          );
          barrel.rotation.x = Math.PI / 2;
          barrel.position.set(0, yOff, 1.05);
          barrelGroup.add(barrel);
        }

        const railGlow = new THREE.Mesh(
          new THREE.BoxGeometry(0.055, 0.055, 0.88),
          accentGlowMat
        );
        railGlow.position.set(0, 0, 1.0);
        barrelGroup.add(railGlow);

        const muzzleBrake = new THREE.Mesh(
          new THREE.CylinderGeometry(0.11, 0.095, 0.18, 6),
          gunmetalMat
        );
        muzzleBrake.rotation.x = Math.PI / 2;
        muzzleBrake.position.set(0, 0, 1.56);
        barrelGroup.add(muzzleBrake);
      } else if (level === 2) {
        // Lv2: Dual heavy rotary cannons with glowing cyan cooling jackets
        for (const side of [-1, 1]) {
          const pod = buildRotaryPod(3, 1.25, 0.065);
          pod.position.set(side * 0.28, -0.02, 0.44);
          barrelGroup.add(pod);
          rotaryClusters.push(pod);
        }

        // Reinforced armored cheek plates
        for (const side of [-1, 1]) {
          const cheek = new THREE.Mesh(
            createBeveledExtrude(
              [
                [-0.36, -0.18],
                [0.34, -0.18],
                [0.24, 0.22],
                [-0.32, 0.22],
              ],
              0.12,
              0.02,
              0.02
            ),
            gunmetalMat
          );
          cheek.rotation.y = Math.PI / 2;
          cheek.position.set(side * 0.58, 0.02, -0.04);
          turretHead.add(cheek);
        }
      } else {
        // Lv3: Quad-barrel twin Gatling pods + side armored ammo pods + targeting laser!
        for (const side of [-1, 1]) {
          const pod = buildRotaryPod(4, 1.42, 0.085);
          pod.position.set(side * 0.36, -0.02, 0.46);
          barrelGroup.add(pod);
          rotaryClusters.push(pod);

          // Side armored drum ammo pod
          const ammoDrum = new THREE.Mesh(
            new THREE.CylinderGeometry(0.24, 0.24, 0.58, 8),
            whiteHullMat
          );
          ammoDrum.rotation.x = Math.PI / 2;
          ammoDrum.position.set(side * 0.72, -0.02, -0.1);
          turretHead.add(ammoDrum);

          const ammoStrip = new THREE.Mesh(
            new THREE.TorusGeometry(0.245, 0.025, 6, 16),
            accentGlowMat
          );
          ammoStrip.position.set(side * 0.72, -0.02, 0.06);
          turretHead.add(ammoStrip);
        }

        // Subtle holographic targeting laser beam from optical pod
        const laserMat = new THREE.MeshBasicMaterial({
          color: '#38bdf8',
          transparent: true,
          opacity: 0.48,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        });
        const laser = new THREE.Mesh(
          new THREE.CylinderGeometry(0.012, 0.012, 2.2, 6),
          laserMat
        );
        laser.rotation.x = Math.PI / 2;
        laser.position.set(0, 0, 1.32);
        laser.castShadow = false;
        opticPod.add(laser);
      }

      muzzleLocalPos.set(0, turretHead.position.y, level === 3 ? 1.88 : 1.65);
      hpBarHeight = 2.9;

      animatedNodes.push(turretHead);
      batchableSubgroups.push({ root: turretHead, skip: [barrelGroup] });
      customAnimators.push((_time, dt, aimYaw, recoil, oc) => {
        turretHead.rotation.y = aimYaw;
        const rec = Math.min(1, recoil);
        barrelGroup.position.z = -rec * 0.24;
        const spinRate = 3.2 + rec * 18.0 + (oc ? 6.0 : 0);
        for (let i = 0; i < rotaryClusters.length; i++) {
          const dir = i % 2 === 0 ? 1 : -1;
          rotaryClusters[i].rotation.z += dt * spinRate * dir;
        }
      });
      break;
    }

    // ========================================================================
    // 2. PLASMA MORTAR (HELLFIRE-IV) — Wide Siege Artillery + Magma Core
    // ========================================================================
    case 'plasma_mortar': {
      const mortarPBR = getSciFiArmorPBR('#3d4654', '#fb923c', true);
      const siegeArmorMat = registerFlashable(
        flashables,
        new THREE.MeshStandardMaterial({
          color: '#d8dee9',
          map: mortarPBR.map,
          bumpMap: mortarPBR.bumpMap,
          bumpScale: 0.045,
          roughnessMap: mortarPBR.roughnessMap,
          roughness: 0.36,
          metalness: 0.74,
        })
      );

      buildIndustrialFoundation(
        group,
        rFoot,
        8,
        level,
        cfg.accentColor,
        concreteMat,
        siegeArmorMat,
        darkSteelMat,
        4
      );

      // Extra heavy hydraulic shock-absorber siege legs splayed wide
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
        const strutGroup = new THREE.Group();
        strutGroup.rotation.y = a;

        const damperCylinder = new THREE.Mesh(
          new THREE.CylinderGeometry(0.14, 0.18, 0.85, 8),
          siegeArmorMat
        );
        damperCylinder.position.set(0, 0.44, rFoot * 0.88);
        damperCylinder.rotation.x = 0.72;
        strutGroup.add(damperCylinder);

        const shockPad = new THREE.Mesh(
          new THREE.CylinderGeometry(0.28, 0.34, 0.16, 6),
          darkSteelMat
        );
        shockPad.position.set(0, 0.08, rFoot * 1.18);
        strutGroup.add(shockPad);

        group.add(strutGroup);
      }

      // Recessed glowing magma plasma chamber using GLSL EnergyCore shader
      const magmaCoreMat = createEnergyCoreMaterial('#fef08a', '#f97316');
      magmaCoreMat.uniforms.uIntensity.value = 1.85;

      const turretHead = new THREE.Group();
      turretHead.position.y = 0.62;
      group.add(turretHead);
      head = turretHead;

      // Wide armored artillery breech deck
      const breechDeck = new THREE.Mesh(
        new THREE.CylinderGeometry(0.84, 0.94, 0.42, 8),
        siegeArmorMat
      );
      breechDeck.position.y = 0.21;
      turretHead.add(breechDeck);

      // Visible magma core sphere nested inside armored cradle ribs
      const plasmaChamber = new THREE.Mesh(
        new THREE.SphereGeometry(0.42, 16, 12),
        magmaCoreMat
      );
      plasmaChamber.position.set(0, 0.56, -0.08);
      turretHead.add(plasmaChamber);

      // Side trunnion cheek walls holding the mortar pivot
      for (const side of [-1, 1]) {
        const trunnion = new THREE.Mesh(
          createBeveledExtrude(
            [
              [-0.58, 0],
              [0.52, 0],
              [0.34, 0.72],
              [-0.44, 0.72],
            ],
            0.18,
            0.03,
            0.03
          ),
          siegeArmorMat
        );
        trunnion.rotation.y = Math.PI / 2;
        trunnion.position.set(side * 0.56, 0.28, -0.02);
        turretHead.add(trunnion);
      }

      // Elevated mortar bore pivot pitched upward toward +Z
      const borePivot = new THREE.Group();
      borePivot.position.set(0, 0.78, -0.02);
      borePivot.rotation.x = 0.64; // Tilts +Y forward toward +Z at ~53 deg elevation
      turretHead.add(borePivot);

      const barrelGroup = new THREE.Group();
      borePivot.add(barrelGroup);

      const tubeRadius = 0.3 + (level - 1) * 0.045;
      const tubeLen = 1.65 + (level - 1) * 0.26;

      // Thick chamfered 8-sided siege mortar tube
      const mortarTube = new THREE.Mesh(
        new THREE.CylinderGeometry(tubeRadius * 0.9, tubeRadius * 1.15, tubeLen, 8),
        darkSteelMat
      );
      mortarTube.position.y = tubeLen * 0.48;
      barrelGroup.add(mortarTube);

      // Glowing inner plasma bore throat
      const boreGlow = new THREE.Mesh(
        new THREE.CylinderGeometry(tubeRadius * 0.72, tubeRadius * 0.72, 0.14, 10),
        accentGlowMat
      );
      boreGlow.position.y = tubeLen * 0.94;
      barrelGroup.add(boreGlow);

      // Ribbed copper/titanium heat-sink cooling fins along barrel
      const finCount = 3 + level;
      for (let i = 0; i < finCount; i++) {
        const fy = 0.35 + (i / finCount) * (tubeLen * 0.55);
        const finRing = new THREE.Mesh(
          new THREE.TorusGeometry(tubeRadius * 1.12, 0.045, 6, 8),
          i % 2 === 0 ? copperMat : gunmetalMat
        );
        finRing.rotation.x = Math.PI / 2;
        finRing.position.y = fy;
        barrelGroup.add(finRing);
      }

      // Twin axial hydraulic recoil pistons flanking barrel
      for (const side of [-1, 1]) {
        const piston = new THREE.Mesh(
          new THREE.CylinderGeometry(0.065, 0.075, tubeLen * 0.72, 8),
          copperMat
        );
        piston.position.set(side * (tubeRadius + 0.13), tubeLen * 0.32, 0.06);
        barrelGroup.add(piston);
      }

      // Heavy slotted glowing muzzle brake
      const muzzleBrake = new THREE.Mesh(
        new THREE.CylinderGeometry(tubeRadius * 1.18, tubeRadius * 1.02, 0.3, 8),
        siegeArmorMat
      );
      muzzleBrake.position.y = tubeLen * 0.94;
      barrelGroup.add(muzzleBrake);

      const muzzleGlowRing = new THREE.Mesh(
        new THREE.TorusGeometry(tubeRadius * 1.16, 0.042, 8, 16),
        accentGlowMat
      );
      muzzleGlowRing.rotation.x = Math.PI / 2;
      muzzleGlowRing.position.y = tubeLen * 0.85;
      barrelGroup.add(muzzleGlowRing);

      // Lv2 & Lv3: Twin armored stabilizer wings + glowing plasma feeder drums
      if (level >= 2) {
        for (const side of [-1, 1]) {
          const wing = new THREE.Mesh(
            createBeveledExtrude(
              [
                [0, 0],
                [0.44, 0.16],
                [0.36, 0.88],
                [0, 0.96],
              ],
              0.1,
              0.02,
              0.02
            ),
            siegeArmorMat
          );
          wing.position.set(side * (tubeRadius + 0.06), 0.36, 0);
          if (side < 0) wing.scale.x = -1;
          barrelGroup.add(wing);

          // Side plasma fuel drum
          const fuelDrum = new THREE.Mesh(
            new THREE.CylinderGeometry(0.18, 0.18, 0.68, 8),
            darkSteelMat
          );
          fuelDrum.position.set(side * 0.76, 0.58, -0.12);
          turretHead.add(fuelDrum);

          const fuelBand = new THREE.Mesh(
            new THREE.CylinderGeometry(0.195, 0.195, 0.18, 8),
            accentGlowMat
          );
          fuelBand.position.set(side * 0.76, 0.58, -0.12);
          turretHead.add(fuelBand);
        }
      }

      if (level === 3) {
        // Lv3: Twin dorsal blast radiator fins + armored crown visor
        for (const side of [-1, 1]) {
          const blastShield = new THREE.Mesh(
            createBeveledExtrude(
              [
                [-0.42, 0],
                [0.48, 0],
                [0.36, 1.05],
                [-0.3, 0.92],
              ],
              0.12,
              0.025,
              0.025
            ),
            siegeArmorMat
          );
          blastShield.rotation.y = Math.PI / 2;
          blastShield.position.set(side * 0.95, 0.44, 0.14);
          blastShield.rotation.z = -side * 0.16;
          turretHead.add(blastShield);
        }

        const crownGlow = new THREE.Mesh(
          new THREE.TorusGeometry(tubeRadius * 1.24, 0.048, 8, 16),
          accentGlowMat
        );
        crownGlow.rotation.x = Math.PI / 2;
        crownGlow.position.y = tubeLen * 1.02;
        barrelGroup.add(crownGlow);
      }

      muzzleLocalPos.set(0, 2.55, 1.15);
      hpBarHeight = 3.45;

      animatedNodes.push(turretHead);
      batchableSubgroups.push({ root: turretHead, skip: [barrelGroup] });
      customAnimators.push((time, _dt, aimYaw, recoil, oc) => {
        turretHead.rotation.y = aimYaw;
        const rec = Math.min(1, recoil);
        barrelGroup.position.y = -rec * 0.36;
        magmaCoreMat.uniforms.uTime.value = time * (oc ? 1.7 : 1.0);
        magmaCoreMat.uniforms.uIntensity.value =
          1.75 + rec * 1.1 + (oc ? 0.55 : 0);
      });
      break;
    }

    // ========================================================================
    // 3. CRYO PYLON (FROSTBITE-II) — Pressurized LN2 Tanks + Glacial Prism Core
    // ========================================================================
    case 'cryo_pylon': {
      const cryoPBR = getSciFiArmorPBR('#cbd5e1', '#22d3ee', false);
      const cryoArmorMat = registerFlashable(
        flashables,
        new THREE.MeshStandardMaterial({
          color: '#e6f4fa',
          map: cryoPBR.map,
          bumpMap: cryoPBR.bumpMap,
          bumpScale: 0.03,
          roughnessMap: cryoPBR.roughnessMap,
          roughness: 0.28,
          metalness: 0.62,
        })
      );

      const frostedTankMat = registerFlashable(
        flashables,
        new THREE.MeshStandardMaterial({
          color: '#a5f3fc',
          emissive: '#0891b2',
          emissiveIntensity: 0.45,
          roughness: 0.22,
          metalness: 0.38,
        })
      );

      const icePrismMat = registerFlashable(
        flashables,
        new THREE.MeshStandardMaterial({
          color: '#cffafe',
          emissive: '#22d3ee',
          emissiveIntensity: 1.75,
          roughness: 0.1,
          metalness: 0.25,
        })
      );

      buildIndustrialFoundation(
        group,
        rFoot,
        6,
        level,
        cfg.accentColor,
        concreteMat,
        cryoArmorMat,
        darkSteelMat,
        4
      );

      const pylonHeight = 1.68 + (level - 1) * 0.36;

      // Central armored cryo-condenser core shaft
      const centralMast = new THREE.Mesh(
        new THREE.CylinderGeometry(0.32, 0.48, pylonHeight * 0.72, 6),
        gunmetalMat
      );
      centralMast.position.y = 0.55 + pylonHeight * 0.34;
      group.add(centralMast);

      // 3 frosted cyan liquid-nitrogen pressurized tanks + curved cryo pipes
      for (let i = 0; i < 3; i++) {
        const a = (i / 3) * Math.PI * 2 + Math.PI / 6;
        const tankGroup = new THREE.Group();
        tankGroup.rotation.y = a;

        // Pressurized LN2 tank capsule
        const tankBody = new THREE.Mesh(
          new THREE.CylinderGeometry(0.18, 0.18, 0.78, 10),
          frostedTankMat
        );
        tankBody.position.set(0, 0.94, 0.64);
        tankGroup.add(tankBody);

        const capTop = new THREE.Mesh(
          new THREE.SphereGeometry(0.18, 10, 8, 0, Math.PI * 2, 0, Math.PI / 2),
          cryoArmorMat
        );
        capTop.position.set(0, 1.33, 0.64);
        tankGroup.add(capTop);

        const capBot = new THREE.Mesh(
          new THREE.CylinderGeometry(0.2, 0.22, 0.18, 8),
          darkSteelMat
        );
        capBot.position.set(0, 0.52, 0.64);
        tankGroup.add(capBot);

        // Tank clamping band
        const band = new THREE.Mesh(
          new THREE.TorusGeometry(0.19, 0.025, 6, 12),
          darkSteelMat
        );
        band.rotation.x = Math.PI / 2;
        band.position.set(0, 0.94, 0.64);
        tankGroup.add(band);

        // Curved metallic cryo-pipe feeding from tank into upper emitter spire
        const pipeCurve = new THREE.CatmullRomCurve3([
          new THREE.Vector3(0, 1.44, 0.64),
          new THREE.Vector3(0, 1.72, 0.62),
          new THREE.Vector3(0, pylonHeight * 0.95, 0.36),
          new THREE.Vector3(0, pylonHeight + 0.15, 0.2),
        ]);
        const pipeMesh = new THREE.Mesh(
          new THREE.TubeGeometry(pipeCurve, 12, 0.048, 8, false),
          cryoArmorMat
        );
        tankGroup.add(pipeMesh);

        group.add(tankGroup);
      }

      // Tall faceted crystalline spire emitter cradle
      const emitterCup = new THREE.Mesh(
        new THREE.CylinderGeometry(0.56, 0.34, 0.44, 6),
        cryoArmorMat
      );
      emitterCup.position.y = pylonHeight + 0.24;
      group.add(emitterCup);

      // Glowing glacial core using GLSL EnergyCore shader
      const glacialCoreMat = createEnergyCoreMaterial('#e0f2fe', '#06b6d4');
      glacialCoreMat.uniforms.uIntensity.value = 1.85;

      const glacialCore = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.44 + (level - 1) * 0.07, 1),
        glacialCoreMat
      );
      glacialCore.scale.set(0.84, 1.48, 0.84);
      glacialCore.position.y = pylonHeight + 0.95;
      group.add(glacialCore);

      // Upper crystalline spire tip above core
      const crownSpire = new THREE.Mesh(
        new THREE.ConeGeometry(0.26, 0.95 + (level - 1) * 0.2, 6),
        icePrismMat
      );
      crownSpire.position.y = pylonHeight + 1.92;
      group.add(crownSpire);

      // Levitating beveled ice-prism lenses: Lv1 = 3, Lv2 = 5, Lv3 = 7
      const prismCount = level === 1 ? 3 : level === 2 ? 5 : 7;
      const orbitPivot = new THREE.Group();
      orbitPivot.position.y = pylonHeight + 0.95;
      group.add(orbitPivot);

      const prisms: THREE.Mesh[] = [];
      for (let i = 0; i < prismCount; i++) {
        const a = (i / prismCount) * Math.PI * 2;
        const radius = level === 3 && i % 2 === 1 ? 1.02 : 0.84;
        const prism = new THREE.Mesh(
          new THREE.OctahedronGeometry(0.18 + (level === 3 ? 0.03 : 0), 0),
          icePrismMat
        );
        prism.scale.set(0.65, 1.85, 0.65);
        prism.position.set(
          Math.cos(a) * radius,
          level === 3 && i % 2 === 1 ? 0.32 : -0.05,
          Math.sin(a) * radius
        );
        prism.rotation.z = 0.22;
        orbitPivot.add(prism);
        prisms.push(prism);
      }

      // Lv2 & Lv3: Counter-rotating cryo focusing halo ring
      let frostRing: THREE.Mesh | undefined;
      if (level >= 2) {
        frostRing = new THREE.Mesh(
          new THREE.TorusGeometry(0.76 + (level - 2) * 0.16, 0.045, 8, 24),
          accentGlowMat
        );
        frostRing.rotation.x = Math.PI / 2;
        frostRing.position.y = pylonHeight + 0.56;
        group.add(frostRing);
      }

      // Lv3: Soft glowing frost aura sprite
      if (level === 3) {
        const frostSprite = new THREE.Sprite(
          new THREE.SpriteMaterial({
            map: getGlowSpriteTexture(),
            color: '#22d3ee',
            transparent: true,
            opacity: 0.68,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
          })
        );
        frostSprite.scale.set(3.2, 3.2, 1);
        frostSprite.position.y = pylonHeight + 0.95;
        group.add(frostSprite);
      }

      muzzleLocalPos.set(0, pylonHeight + 1.05, 0);
      hpBarHeight = pylonHeight + 2.7;

      animatedNodes.push(glacialCore, crownSpire, orbitPivot, frostRing);
      customAnimators.push((time, dt, _aimYaw, recoil, oc) => {
        const speedMult = (oc ? 1.85 : 1.0) + Math.min(1, recoil) * 1.6;
        glacialCore.rotation.y += dt * 1.4 * speedMult;
        glacialCore.position.y =
          pylonHeight + 0.95 + Math.sin(time * 2.8) * 0.1;
        crownSpire.rotation.y -= dt * 0.9 * speedMult;
        crownSpire.position.y =
          pylonHeight + 1.92 + Math.sin(time * 2.8 + 0.7) * 0.08;

        orbitPivot.rotation.y += dt * 1.75 * speedMult;
        prisms.forEach((p, idx) => {
          p.rotation.y = time * 2.4 + idx;
          p.position.y =
            (level === 3 && idx % 2 === 1 ? 0.32 : -0.05) +
            Math.sin(time * 3.2 + idx * 1.3) * 0.12;
        });

        if (frostRing) {
          frostRing.rotation.z -= dt * 1.9 * speedMult;
        }

        glacialCoreMat.uniforms.uTime.value = time * speedMult;
        glacialCoreMat.uniforms.uIntensity.value =
          1.75 + Math.min(1, recoil) * 1.15 + (oc ? 0.45 : 0);
      });
      break;
    }

    // ========================================================================
    // 4. ARC TESLA (VOLT-IX) — Capacitors, Copper Toroids & Plasma Cage
    // ========================================================================
    case 'arc_tesla': {
      const teslaPBR = getSciFiArmorPBR('#2b2d42', '#a855f7', true);
      const teslaHullMat = registerFlashable(
        flashables,
        new THREE.MeshStandardMaterial({
          color: '#c4c9dc',
          map: teslaPBR.map,
          bumpMap: teslaPBR.bumpMap,
          bumpScale: 0.04,
          roughnessMap: teslaPBR.roughnessMap,
          roughness: 0.34,
          metalness: 0.76,
        })
      );

      const ceramicMat = registerFlashable(
        flashables,
        new THREE.MeshStandardMaterial({
          color: '#1e1b2e',
          roughness: 0.24,
          metalness: 0.32,
        })
      );

      buildIndustrialFoundation(
        group,
        rFoot,
        8,
        level,
        cfg.accentColor,
        concreteMat,
        teslaHullMat,
        darkSteelMat,
        4
      );

      // 3 dark ceramic capacitor drums with braided conduit coils feeding mast
      for (let i = 0; i < 3; i++) {
        const a = (i / 3) * Math.PI * 2;
        const capGroup = new THREE.Group();
        capGroup.rotation.y = a;

        const drum = new THREE.Mesh(
          new THREE.CylinderGeometry(0.19, 0.22, 0.82, 10),
          ceramicMat
        );
        drum.position.set(0, 0.88, 0.66);
        capGroup.add(drum);

        // Ceramic insulator fins on capacitor drum
        for (const ry of [0.68, 0.88, 1.08]) {
          const fin = new THREE.Mesh(
            new THREE.TorusGeometry(0.215, 0.025, 6, 14),
            copperMat
          );
          fin.rotation.x = Math.PI / 2;
          fin.position.set(0, ry, 0.66);
          capGroup.add(fin);
        }

        const capGlow = new THREE.Mesh(
          new THREE.CylinderGeometry(0.12, 0.14, 0.14, 8),
          accentGlowMat
        );
        capGlow.position.set(0, 1.34, 0.66);
        capGroup.add(capGlow);

        // Braided conduit coil rising to central transformer column
        const coilCurve = new THREE.CatmullRomCurve3([
          new THREE.Vector3(0, 1.36, 0.66),
          new THREE.Vector3(0.08, 1.62, 0.56),
          new THREE.Vector3(-0.06, 1.88, 0.34),
          new THREE.Vector3(0, 2.08, 0.18),
        ]);
        const conduit = new THREE.Mesh(
          new THREE.TubeGeometry(coilCurve, 12, 0.042, 8, false),
          copperMat
        );
        capGroup.add(conduit);

        group.add(capGroup);
      }

      // Stacked gleaming copper/titanium toroidal rings: Lv1 = 2, Lv2 = 3, Lv3 = 4
      const ringCount = level + 1;
      const mastHeight = 1.65 + ringCount * 0.42;

      const coreColumn = new THREE.Mesh(
        new THREE.CylinderGeometry(0.22, 0.36, mastHeight, 10),
        darkSteelMat
      );
      coreColumn.position.y = 0.52 + mastHeight * 0.5;
      group.add(coreColumn);

      const toroidRings: THREE.Mesh[] = [];
      for (let i = 0; i < ringCount; i++) {
        const yPos = 1.35 + i * 0.44;
        const r = 0.68 - i * 0.075;
        const copperRing = new THREE.Mesh(
          new THREE.TorusGeometry(r, 0.085, 10, 24),
          copperMat
        );
        copperRing.rotation.x = Math.PI / 2;
        copperRing.position.y = yPos;
        group.add(copperRing);
        toroidRings.push(copperRing);

        const plasmaTrim = new THREE.Mesh(
          new THREE.TorusGeometry(r * 0.84, 0.032, 6, 20),
          accentGlowMat
        );
        plasmaTrim.rotation.x = Math.PI / 2;
        plasmaTrim.position.y = yPos;
        group.add(plasmaTrim);
      }

      // Crowned plasma discharge cage housing crackling violet-cyan GLSL core
      const crownY = 0.72 + mastHeight + 0.35;
      const cageGroup = new THREE.Group();
      cageGroup.position.y = crownY;
      group.add(cageGroup);

      const teslaCoreMat = createEnergyCoreMaterial('#f5d0fe', '#9333ea');
      teslaCoreMat.uniforms.uIntensity.value = 1.95;

      const plasmaOrb = new THREE.Mesh(
        new THREE.SphereGeometry(0.38 + (level - 1) * 0.06, 18, 14),
        teslaCoreMat
      );
      cageGroup.add(plasmaOrb);

      // Curved titanium discharge cage arcs framing the plasma orb
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * Math.PI * 2;
        const arc = new THREE.Mesh(
          new THREE.TorusGeometry(
            0.52 + (level - 1) * 0.06,
            0.036,
            6,
            16,
            Math.PI * 0.85
          ),
          teslaHullMat
        );
        arc.rotation.y = a;
        arc.rotation.z = -Math.PI * 0.42;
        cageGroup.add(arc);
      }

      // Lv3: Twin sweeping lightning collector horns flanking the crown!
      if (level === 3) {
        for (const side of [-1, 1]) {
          const hornCurve = new THREE.CatmullRomCurve3([
            new THREE.Vector3(side * 0.38, -0.58, 0),
            new THREE.Vector3(side * 0.92, -0.25, 0),
            new THREE.Vector3(side * 1.05, 0.36, 0),
            new THREE.Vector3(side * 0.72, 0.76, 0),
          ]);
          const horn = new THREE.Mesh(
            new THREE.TubeGeometry(hornCurve, 14, 0.065, 8, false),
            copperMat
          );
          cageGroup.add(horn);

          const hornTip = new THREE.Mesh(
            new THREE.OctahedronGeometry(0.11, 0),
            accentGlowMat
          );
          hornTip.position.set(side * 0.72, 0.78, 0);
          cageGroup.add(hornTip);
        }
      }

      // Additive violet bloom halo around plasma discharge orb
      const teslaHaloMat = new THREE.SpriteMaterial({
        map: getGlowSpriteTexture(),
        color: '#c084fc',
        transparent: true,
        opacity: 0.72,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const teslaHalo = new THREE.Sprite(teslaHaloMat);
      teslaHalo.scale.set(2.4 + level * 0.45, 2.4 + level * 0.45, 1);
      cageGroup.add(teslaHalo);

      muzzleLocalPos.set(0, crownY, 0);
      hpBarHeight = crownY + 1.25;

      animatedNodes.push(cageGroup, plasmaOrb, ...toroidRings);
      customAnimators.push((time, dt, _aimYaw, recoil, oc) => {
        const surge = Math.min(1, recoil);
        const speed = (oc ? 1.8 : 1.0) + surge * 2.5;
        cageGroup.rotation.y += dt * 1.15 * speed;
        const orbScale = 1 + Math.sin(time * 9.0) * 0.06 + surge * 0.34;
        plasmaOrb.scale.setScalar(orbScale);
        teslaHaloMat.opacity = 0.58 + Math.sin(time * 12.0) * 0.14 + surge * 0.32;
        toroidRings.forEach((ring, idx) => {
          const pulseScale = 1 + Math.sin(time * 6.5 - idx * 0.9) * (0.02 + surge * 0.05);
          ring.scale.set(pulseScale, pulseScale, 1);
        });

        teslaCoreMat.uniforms.uTime.value = time * speed;
        teslaCoreMat.uniforms.uIntensity.value =
          1.85 + surge * 1.45 + (oc ? 0.5 : 0);
      });
      break;
    }

    // ========================================================================
    // 5. ALLOY WALL (AEGIS-0) — Sloped Bastion + Hazard Armor + Hardlight Field
    // ========================================================================
    case 'alloy_wall': {
      const wallPBR = getSciFiArmorPBR('#475569', '#f59e0b', true);
      const bastionArmorMat = registerFlashable(
        flashables,
        new THREE.MeshStandardMaterial({
          color: '#dce4ee',
          map: wallPBR.map,
          bumpMap: wallPBR.bumpMap,
          bumpScale: 0.05,
          roughnessMap: wallPBR.roughnessMap,
          roughness: 0.38,
          metalness: 0.74,
        })
      );

      const ramSteelMat = registerFlashable(
        flashables,
        new THREE.MeshStandardMaterial({
          color: '#94a3b8',
          roughness: 0.25,
          metalness: 0.88,
        })
      );

      const shieldCyanMat = registerFlashable(
        flashables,
        new THREE.MeshStandardMaterial({
          color: '#bae6fd',
          emissive: '#38bdf8',
          emissiveIntensity: 1.9,
          roughness: 0.15,
          metalness: 0.2,
        })
      );

      buildIndustrialFoundation(
        group,
        rFoot,
        8,
        level,
        level >= 2 ? '#38bdf8' : '#f59e0b',
        concreteMat,
        bastionArmorMat,
        darkSteelMat,
        4
      );

      const wallHeight = 1.05 + (level - 1) * 0.2;

      // Heavy sloped armored bastion wall slab (chamfered trapezoidal fortress profile)
      const bastionGeo = createBeveledExtrude(
        [
          [-0.95, 0],
          [0.95, 0],
          [0.72, wallHeight],
          [-0.72, wallHeight],
        ],
        1.15,
        0.06,
        0.06
      );
      const bastionBody = new THREE.Mesh(bastionGeo, bastionArmorMat);
      bastionBody.position.y = 0.42;
      group.add(bastionBody);

      // Sloped blast glacis plates on both +Z and -Z faces
      for (const zDir of [-1, 1]) {
        const glacis = new THREE.Mesh(
          createBeveledExtrude(
            [
              [-0.78, 0],
              [0.78, 0],
              [0.64, wallHeight * 0.82],
              [-0.64, wallHeight * 0.82],
            ],
            0.16,
            0.03,
            0.03
          ),
          bastionArmorMat
        );
        glacis.position.set(0, 0.46, zDir * 0.62);
        glacis.rotation.x = -zDir * 0.22;
        group.add(glacis);
      }

      // Thick reinforced corner anchor pylons with vertical titanium ribs
      const pylonHeight = wallHeight + 0.48 + (level === 3 ? 0.28 : 0);
      for (const sx of [-0.94, 0.94]) {
        const pylon = new THREE.Mesh(
          new THREE.CylinderGeometry(0.24, 0.3, pylonHeight, 6),
          darkSteelMat
        );
        pylon.position.set(sx, 0.36 + pylonHeight * 0.5, 0);
        group.add(pylon);

        // Emitter cap on pylon crown
        const cap = new THREE.Mesh(
          new THREE.CylinderGeometry(0.15, 0.22, 0.22, 6),
          level >= 2 ? shieldCyanMat : accentGlowMat
        );
        cap.position.set(sx, 0.42 + pylonHeight, 0);
        group.add(cap);
      }

      // Kinetic ram-spikes angled outward around perimeter (grows Lv1 -> Lv3)
      const spikesPerSide = level === 1 ? 3 : level === 2 ? 4 : 5;
      for (const zDir of [-1, 1]) {
        for (let i = 0; i < spikesPerSide; i++) {
          const frac = i / (spikesPerSide - 1) - 0.5;
          const sx = frac * 1.28;
          const spike = new THREE.Mesh(
            new THREE.ConeGeometry(0.085, 0.48 + (level - 1) * 0.08, 4),
            ramSteelMat
          );
          spike.position.set(sx, 0.82, zDir * 0.78);
          spike.rotation.x = zDir * 1.15;
          group.add(spike);
        }
      }

      // Sleek translucent Hex-Grid Hardlight Energy Barrier spanning the top crest (Lv2 & Lv3!)
      let holoBarrierMat: THREE.ShaderMaterial | undefined;
      if (level >= 2) {
        const barrierHeight = level === 3 ? 1.18 : 0.78;
        holoBarrierMat = createHoloShieldMaterial(
          '#38bdf8',
          level === 3 ? 0.54 : 0.42
        );
        holoBarrierMat.uniforms.uHexScale.value = 10.0;

        // Curved front & back hardlight energy panels spanning between corner pylons
        const barrierGeo = new THREE.PlaneGeometry(1.76, barrierHeight, 12, 4);
        const pos = barrierGeo.attributes.position;
        for (let i = 0; i < pos.count; i++) {
          const vx = pos.getX(i);
          const curveZ = Math.cos((vx / 0.88) * (Math.PI * 0.5)) * 0.18;
          pos.setZ(i, curveZ);
        }
        barrierGeo.computeVertexNormals();

        const frontShield = new THREE.Mesh(barrierGeo, holoBarrierMat);
        frontShield.position.set(0, 0.42 + wallHeight + barrierHeight * 0.46, 0.08);
        frontShield.castShadow = false;
        frontShield.receiveShadow = false;
        frontShield.renderOrder = 5;
        group.add(frontShield);

        const rearShield = new THREE.Mesh(barrierGeo, holoBarrierMat);
        rearShield.rotation.y = Math.PI;
        rearShield.position.set(0, 0.42 + wallHeight + barrierHeight * 0.46, -0.08);
        rearShield.castShadow = false;
        rearShield.receiveShadow = false;
        rearShield.renderOrder = 5;
        group.add(rearShield);

        // Glowing emitter trough rail along top of armored wall
        const emitterRail = new THREE.Mesh(
          new THREE.BoxGeometry(1.68, 0.08, 0.22),
          shieldCyanMat
        );
        emitterRail.position.set(0, 0.45 + wallHeight, 0);
        group.add(emitterRail);

        if (level === 3) {
          // Lv3 Aegis top energy bridge bar
          const upperBridge = new THREE.Mesh(
            new THREE.CylinderGeometry(0.04, 0.04, 1.88, 8),
            shieldCyanMat
          );
          upperBridge.rotation.z = Math.PI / 2;
          upperBridge.position.set(0, 0.42 + wallHeight + barrierHeight + 0.02, 0);
          group.add(upperBridge);
        }
      } else {
        // Lv1: Recessed amber/slate warning emitter crest
        const topRail = new THREE.Mesh(
          new THREE.BoxGeometry(1.5, 0.1, 0.36),
          darkSteelMat
        );
        topRail.position.set(0, 0.46 + wallHeight, 0);
        group.add(topRail);
      }

      muzzleLocalPos.set(0, wallHeight + 0.8, 0);
      hpBarHeight = wallHeight + (level >= 2 ? 2.1 : 1.35);

      customAnimators.push((time, _dt, _aimYaw, _recoil, oc) => {
        if (holoBarrierMat) {
          holoBarrierMat.uniforms.uTime.value = time * (oc ? 1.8 : 1.0);
          holoBarrierMat.uniforms.uOpacity.value =
            (level === 3 ? 0.52 : 0.42) +
            Math.sin(time * 3.4) * 0.06 +
            (oc ? 0.14 : 0);
        }
      });
      break;
    }

    // ========================================================================
    // 6. SOLAR COLLECTOR (HELIOS-V) — Accumulator Base + Solar Wings + Gold Orb
    // ========================================================================
    case 'solar_collector': {
      const solarHullPBR = getSciFiArmorPBR('#3b4252', '#facc15', false);
      const solarHullMat = registerFlashable(
        flashables,
        new THREE.MeshStandardMaterial({
          color: '#d9e0ea',
          map: solarHullPBR.map,
          bumpMap: solarHullPBR.bumpMap,
          bumpScale: 0.035,
          roughnessMap: solarHullPBR.roughnessMap,
          roughness: 0.32,
          metalness: 0.72,
        })
      );

      const solarPanelMat = registerFlashable(
        flashables,
        new THREE.MeshStandardMaterial({
          color: '#ffffff',
          map: getSolarCellTexture(),
          emissive: '#1e3a8a',
          emissiveIntensity: 0.38,
          roughness: 0.16,
          metalness: 0.58,
        })
      );

      const amberCellMat = registerFlashable(
        flashables,
        new THREE.MeshStandardMaterial({
          color: '#fef08a',
          emissive: '#f59e0b',
          emissiveIntensity: 1.75,
          roughness: 0.16,
          metalness: 0.2,
        })
      );

      buildIndustrialFoundation(
        group,
        rFoot,
        8,
        level,
        cfg.accentColor,
        concreteMat,
        solarHullMat,
        darkSteelMat,
        4
      );

      // Glowing amber accumulator cells around the base (4 / 6 / 8 cells)
      const cellCount = level === 1 ? 4 : level === 2 ? 6 : 8;
      for (let i = 0; i < cellCount; i++) {
        const a = (i / cellCount) * Math.PI * 2;
        const dist = rFoot * 0.66;

        const cellCore = new THREE.Mesh(
          new THREE.CylinderGeometry(0.11, 0.11, 0.44, 8),
          amberCellMat
        );
        cellCore.position.set(Math.cos(a) * dist, 0.76, Math.sin(a) * dist);
        group.add(cellCore);

        const cellCap = new THREE.Mesh(
          new THREE.CylinderGeometry(0.14, 0.14, 0.09, 8),
          darkSteelMat
        );
        cellCap.position.set(Math.cos(a) * dist, 1.0, Math.sin(a) * dist);
        group.add(cellCap);
      }

      // Central rotating telemetry mast
      const mastHeight = 1.65 + (level - 1) * 0.35;
      const mastBase = new THREE.Mesh(
        new THREE.CylinderGeometry(0.28, 0.42, mastHeight, 8),
        solarHullMat
      );
      mastBase.position.y = 0.52 + mastHeight * 0.5;
      group.add(mastBase);

      const mastNeckRing = new THREE.Mesh(
        new THREE.TorusGeometry(0.32, 0.05, 8, 16),
        copperMat
      );
      mastNeckRing.rotation.x = Math.PI / 2;
      mastNeckRing.position.y = 0.52 + mastHeight;
      group.add(mastNeckRing);

      // Rotating Solar Wing Hub (Lv1: 4 wings, Lv2: 6 wings, Lv3: 8 dual-tier wings!)
      const arrayPivot = new THREE.Group();
      arrayPivot.position.y = 0.62 + mastHeight;
      group.add(arrayPivot);
      head = arrayPivot;

      const hubDrum = new THREE.Mesh(
        new THREE.CylinderGeometry(0.34, 0.3, 0.42, 8),
        darkSteelMat
      );
      arrayPivot.add(hubDrum);

      const addSolarWing = (
        angle: number,
        yOff: number,
        wingLength: number,
        wingWidth: number,
        tiltPitch: number
      ): void => {
        const wingHolder = new THREE.Group();
        wingHolder.rotation.y = angle;
        wingHolder.position.y = yOff;

        // Articulated hydraulic arm strut
        const arm = new THREE.Mesh(
          new THREE.BoxGeometry(0.08, 0.08, 0.42),
          darkSteelMat
        );
        arm.position.set(0, 0, 0.32);
        wingHolder.add(arm);

        // Beveled frame housing the deep-blue/gold photovoltaic panel
        const panelGroup = new THREE.Group();
        panelGroup.position.set(0, 0.08, 0.46 + wingLength * 0.45);
        panelGroup.rotation.x = tiltPitch;

        const frame = new THREE.Mesh(
          new THREE.BoxGeometry(wingWidth + 0.09, 0.06, wingLength + 0.09),
          darkSteelMat
        );
        panelGroup.add(frame);

        const pvSheet = new THREE.Mesh(
          new THREE.BoxGeometry(wingWidth, 0.072, wingLength),
          solarPanelMat
        );
        pvSheet.position.y = 0.008;
        panelGroup.add(pvSheet);

        // Gold tip collector node
        const tipNode = new THREE.Mesh(
          new THREE.BoxGeometry(wingWidth * 0.45, 0.08, 0.08),
          amberCellMat
        );
        tipNode.position.set(0, 0.01, wingLength * 0.52);
        panelGroup.add(tipNode);

        wingHolder.add(panelGroup);
        arrayPivot.add(wingHolder);
      };

      if (level === 1) {
        for (let i = 0; i < 4; i++) {
          addSolarWing((i / 4) * Math.PI * 2, 0.04, 1.05, 0.56, -0.42);
        }
      } else if (level === 2) {
        for (let i = 0; i < 6; i++) {
          addSolarWing((i / 6) * Math.PI * 2, 0.06, 1.2, 0.54, -0.38);
        }
      } else {
        // Lv3: 8 dual-tier sweeping solar wings (4 lower + 4 upper interleaved)
        for (let i = 0; i < 4; i++) {
          addSolarWing((i / 4) * Math.PI * 2, -0.14, 1.28, 0.58, -0.34);
          addSolarWing(
            ((i + 0.5) / 4) * Math.PI * 2,
            0.24,
            1.16,
            0.52,
            -0.52
          );
        }
      }

      // Glowing golden collector orb at apex using GLSL EnergyCore shader
      const apexCoreMat = createEnergyCoreMaterial('#fef9c3', '#f59e0b');
      apexCoreMat.uniforms.uIntensity.value = 1.9;

      const apexOrb = new THREE.Mesh(
        new THREE.SphereGeometry(0.32 + (level - 1) * 0.05, 16, 14),
        apexCoreMat
      );
      apexOrb.position.y = 0.62;
      arrayPivot.add(apexOrb);

      const gyroRings: THREE.Mesh[] = [];
      if (level >= 2) {
        const g1 = new THREE.Mesh(
          new THREE.TorusGeometry(0.56, 0.036, 8, 24),
          amberCellMat
        );
        g1.position.y = 0.62;
        arrayPivot.add(g1);
        gyroRings.push(g1);
      }
      if (level === 3) {
        const g2 = new THREE.Mesh(
          new THREE.TorusGeometry(0.74, 0.03, 8, 28),
          copperMat
        );
        g2.position.y = 0.62;
        arrayPivot.add(g2);
        gyroRings.push(g2);

        const solarHalo = new THREE.Sprite(
          new THREE.SpriteMaterial({
            map: getGlowSpriteTexture(),
            color: '#facc15',
            transparent: true,
            opacity: 0.72,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
          })
        );
        solarHalo.scale.set(2.8, 2.8, 1);
        solarHalo.position.y = 0.62;
        arrayPivot.add(solarHalo);
      }

      muzzleLocalPos.set(0, 1.25 + mastHeight, 0);
      hpBarHeight = 1.9 + mastHeight;

      animatedNodes.push(arrayPivot, apexOrb, ...gyroRings);
      batchableSubgroups.push({ root: arrayPivot, skip: [apexOrb, ...gyroRings] });
      customAnimators.push((time, dt, _aimYaw, _recoil, oc) => {
        const spin = (0.48 + (level - 1) * 0.14) * (oc ? 2.1 : 1.0);
        arrayPivot.rotation.y += dt * spin;
        apexOrb.position.y = 0.62 + Math.sin(time * 3.0) * 0.06;
        apexCoreMat.uniforms.uTime.value = time * (oc ? 1.8 : 1.0);
        apexCoreMat.uniforms.uIntensity.value = 1.8 + (oc ? 0.65 : 0);

        if (gyroRings[0]) {
          gyroRings[0].rotation.x = time * 1.6;
          gyroRings[0].rotation.y = time * 1.1;
        }
        if (gyroRings[1]) {
          gyroRings[1].rotation.x = -time * 1.2;
          gyroRings[1].rotation.z = time * 1.4;
        }
      });
      break;
    }

    // ========================================================================
    // 7. RAILGUN SPIRE (HYPER-RAIL) — Electromagnetic Hyper-Rail Sniper Turret
    // ========================================================================
    case 'railgun_spire': {
      const railPBR = getSciFiArmorPBR('#334155', '#60a5fa', true);
      const railArmorMat = registerFlashable(
        flashables,
        new THREE.MeshStandardMaterial({
          color: '#dbe6f5',
          map: railPBR.map,
          bumpMap: railPBR.bumpMap,
          bumpScale: 0.042,
          roughnessMap: railPBR.roughnessMap,
          roughness: 0.3,
          metalness: 0.78,
        })
      );

      const railTrimMat = registerFlashable(
        flashables,
        new THREE.MeshStandardMaterial({
          color: '#1e293b',
          roughness: 0.28,
          metalness: 0.88,
        })
      );

      const railCoreMat = createEnergyCoreMaterial('#e0f2fe', '#2563eb');
      railCoreMat.uniforms.uIntensity.value = 1.9;

      buildIndustrialFoundation(
        group,
        rFoot,
        8,
        level,
        cfg.accentColor,
        concreteMat,
        railArmorMat,
        darkSteelMat,
        4
      );

      // Towering armored octagonal sniper pedestal + geared azimuth collar
      const pedestalHeight = 0.88 + (level - 1) * 0.16;
      const pedestal = new THREE.Mesh(
        new THREE.CylinderGeometry(0.72, 0.96, pedestalHeight, 8),
        railArmorMat
      );
      pedestal.position.y = 0.56 + pedestalHeight * 0.5;
      group.add(pedestal);

      // Vertical stabilizer spine ribs around the pedestal
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * Math.PI * 2;
        const rib = new THREE.Mesh(
          new THREE.BoxGeometry(0.14, pedestalHeight * 0.88, 0.26),
          darkSteelMat
        );
        rib.position.set(
          Math.cos(a) * 0.84,
          0.56 + pedestalHeight * 0.45,
          Math.sin(a) * 0.84
        );
        rib.rotation.y = -a;
        group.add(rib);
      }

      const azimuthRing = new THREE.Mesh(
        new THREE.TorusGeometry(0.76, 0.075, 8, 24),
        copperMat
      );
      azimuthRing.rotation.x = Math.PI / 2;
      azimuthRing.position.y = 0.56 + pedestalHeight;
      group.add(azimuthRing);

      // Rotating armored sniper gunhouse
      const turretHead = new THREE.Group();
      turretHead.position.y = 0.94 + pedestalHeight;
      group.add(turretHead);
      head = turretHead;

      const houseWidth = 0.92 + (level - 1) * 0.14;
      const houseGeo = createBeveledExtrude(
        [
          [-1.08, -0.26],
          [0.56, -0.28],
          [0.74, -0.02],
          [0.44, 0.36],
          [-0.92, 0.34],
          [-1.18, 0.06],
        ],
        houseWidth,
        0.045,
        0.045
      );
      houseGeo.rotateY(-Math.PI / 2);
      const gunhouse = new THREE.Mesh(houseGeo, railArmorMat);
      turretHead.add(gunhouse);

      // Glowing dorsal charge bus bar along spine
      const dorsalBus = new THREE.Mesh(
        new THREE.BoxGeometry(0.22, 0.08, 1.28),
        accentGlowMat
      );
      dorsalBus.position.set(0, 0.38, -0.24);
      turretHead.add(dorsalBus);

      // Glowing electromagnetic capacitor reactor core peeking from rear breech
      const breechCore = new THREE.Mesh(
        new THREE.SphereGeometry(0.28 + (level - 1) * 0.04, 14, 12),
        railCoreMat
      );
      breechCore.position.set(0, 0.05, -0.96);
      turretHead.add(breechCore);

      // Rear supercapacitor drums (Lv1-2: Twin angled drums; Lv3: Colossal quad-capacitor bank!)
      const capRows: Array<{ y: number; xOff: number; zOff: number; r: number; len: number }> =
        level === 3
          ? [
              { y: 0.24, xOff: 0.68, zOff: -0.68, r: 0.21, len: 0.86 },
              { y: -0.14, xOff: 0.74, zOff: -0.62, r: 0.21, len: 0.82 },
            ]
          : [{ y: 0.08, xOff: 0.58 + (level - 1) * 0.06, zOff: -0.64, r: 0.22, len: 0.78 }];

      for (const row of capRows) {
        for (const side of [-1, 1]) {
          const drum = new THREE.Mesh(
            new THREE.CylinderGeometry(row.r, row.r, row.len, 10),
            railTrimMat
          );
          drum.rotation.x = Math.PI / 2;
          drum.position.set(side * row.xOff, row.y, row.zOff);
          turretHead.add(drum);

          const capCoil = new THREE.Mesh(
            new THREE.TorusGeometry(row.r + 0.015, 0.032, 6, 16),
            copperMat
          );
          capCoil.position.set(side * row.xOff, row.y, row.zOff - row.len * 0.18);
          turretHead.add(capCoil);

          const capGlow = new THREE.Mesh(
            new THREE.TorusGeometry(row.r + 0.012, 0.028, 6, 16),
            accentGlowMat
          );
          capGlow.position.set(side * row.xOff, row.y, row.zOff + row.len * 0.22);
          turretHead.add(capGlow);
        }
      }

      // Optical laser rangefinder pod mounted on right turret cheek
      const rangefinderPod = new THREE.Group();
      rangefinderPod.position.set(houseWidth * 0.5 + 0.18, 0.26, 0.26);
      turretHead.add(rangefinderPod);

      const rfBody = new THREE.Mesh(
        new THREE.BoxGeometry(0.24, 0.22, 0.58),
        darkSteelMat
      );
      rangefinderPod.add(rfBody);

      const rfLens = new THREE.Mesh(
        new THREE.CylinderGeometry(0.075, 0.08, 0.1, 12),
        accentGlowMat
      );
      rfLens.rotation.x = Math.PI / 2;
      rfLens.position.z = 0.31;
      rangefinderPod.add(rfLens);

      // Subtle holographic optical rangefinder laser sight
      const sightLen = level === 1 ? 1.8 : level === 2 ? 2.4 : 3.2;
      const sightMat = new THREE.MeshBasicMaterial({
        color: '#60a5fa',
        transparent: true,
        opacity: 0.35 + (level - 1) * 0.1,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const sightBeam = new THREE.Mesh(
        new THREE.CylinderGeometry(0.01, 0.01, sightLen, 6),
        sightMat
      );
      sightBeam.rotation.x = Math.PI / 2;
      sightBeam.position.set(0, 0, 0.34 + sightLen * 0.5);
      rangefinderPod.add(sightBeam);
      noShadowMeshes.push(sightBeam);

      // Lv3: Heavy angled armored shield cheeks flanking the breech
      if (level === 3) {
        for (const side of [-1, 1]) {
          const shieldGeo = createBeveledExtrude(
            [
              [-0.65, -0.34],
              [0.92, -0.26],
              [0.64, 0.42],
              [-0.48, 0.44],
            ],
            0.14,
            0.03,
            0.03
          );
          shieldGeo.rotateY(Math.PI / 2);
          const cheekShield = new THREE.Mesh(shieldGeo, railArmorMat);
          cheekShield.position.set(side * 0.72, 0.04, 0.24);
          cheekShield.rotation.y = side * 0.14;
          cheekShield.rotation.z = -side * 0.12;
          turretHead.add(cheekShield);

          // Glowing edge trim stripe along cheek armor
          const cheekStripe = new THREE.Mesh(
            new THREE.BoxGeometry(0.04, 0.08, 1.1),
            accentGlowMat
          );
          cheekStripe.position.set(side * 0.8, 0.14, 0.28);
          cheekStripe.rotation.y = side * 0.14;
          turretHead.add(cheekStripe);
        }
      }

      // Long cantilevered twin-rail accelerator barrel assembly (recoils on -Z)
      const barrelGroup = new THREE.Group();
      turretHead.add(barrelGroup);

      const railLength = level === 1 ? 2.25 : level === 2 ? 2.75 : 3.25;
      const railStartZ = 0.36;
      const railGapX = 0.19 + (level - 1) * 0.025;

      // Twin parallel heavy electromagnetic accelerator rails (left & right)
      for (const side of [-1, 1]) {
        const mainRail = new THREE.Mesh(
          new THREE.BoxGeometry(0.13 + (level - 1) * 0.015, 0.24 + (level - 1) * 0.02, railLength),
          railTrimMat
        );
        mainRail.position.set(side * railGapX, 0.02, railStartZ + railLength * 0.5);
        barrelGroup.add(mainRail);

        // Sleek armored outer shroud flange along rear 65% of rail
        const shroud = new THREE.Mesh(
          new THREE.BoxGeometry(0.075, 0.3 + (level - 1) * 0.02, railLength * 0.62),
          railArmorMat
        );
        shroud.position.set(side * (railGapX + 0.085), 0.03, railStartZ + railLength * 0.31);
        barrelGroup.add(shroud);

        // Glowing inner plasma conductor edge strip lining the barrel slot
        const innerStrip = new THREE.Mesh(
          new THREE.BoxGeometry(0.03, 0.08, railLength * 0.94),
          accentGlowMat
        );
        innerStrip.position.set(side * (railGapX - 0.068), 0.02, railStartZ + railLength * 0.5);
        barrelGroup.add(innerStrip);
      }

      // Glowing open central electromagnetic plasma slot core
      const slotGlowMat = new THREE.MeshStandardMaterial({
        color: '#e0f2fe',
        emissive: '#38bdf8',
        emissiveIntensity: 2.2,
        roughness: 0.1,
        metalness: 0.1,
        transparent: true,
        opacity: 0.82,
      });
      const slotCore = new THREE.Mesh(
        new THREE.BoxGeometry(0.06, 0.06, railLength * 0.92),
        slotGlowMat
      );
      slotCore.position.set(0, 0.02, railStartZ + railLength * 0.5);
      barrelGroup.add(slotCore);
      noShadowMeshes.push(slotCore);

      // Glowing electromagnetic induction rings along barrel slot (Lv1: 2, Lv2: 4, Lv3: 6)
      const ringCount = level === 1 ? 2 : level === 2 ? 4 : 6;
      const inductionMats: THREE.MeshStandardMaterial[] = [];
      for (let i = 0; i < ringCount; i++) {
        const frac = (i + 0.7) / (ringCount + 0.45);
        const rz = railStartZ + frac * railLength * 0.92;
        const ringMat = new THREE.MeshStandardMaterial({
          color: '#e0f2fe',
          emissive: '#38bdf8',
          emissiveIntensity: 1.9,
          roughness: 0.12,
          metalness: 0.18,
        });
        inductionMats.push(ringMat);

        // Octagonal electromagnetic induction frame collar
        const outerClamp = new THREE.Mesh(
          new THREE.TorusGeometry(railGapX + 0.16, 0.042, 6, 8),
          copperMat
        );
        outerClamp.position.set(0, 0.02, rz);
        outerClamp.rotation.z = Math.PI / 8;
        barrelGroup.add(outerClamp);

        // Inner glowing cyan induction ring
        const innerRing = new THREE.Mesh(
          new THREE.TorusGeometry(railGapX + 0.1, 0.032, 8, 16),
          ringMat
        );
        innerRing.position.set(0, 0.02, rz);
        barrelGroup.add(innerRing);
      }

      // Lv2 & Lv3: Twin hydraulic recoil dampeners flanking the barrel breech
      const dampenerPistons: THREE.Mesh[] = [];
      if (level >= 2) {
        for (const side of [-1, 1]) {
          const dampHousing = new THREE.Mesh(
            new THREE.CylinderGeometry(0.085, 0.095, 0.72, 8),
            darkSteelMat
          );
          dampHousing.rotation.x = Math.PI / 2;
          dampHousing.position.set(side * (railGapX + 0.22), -0.16, railStartZ + 0.32);
          turretHead.add(dampHousing);

          const dampRod = new THREE.Mesh(
            new THREE.CylinderGeometry(0.048, 0.048, 0.96, 8),
            copperMat
          );
          dampRod.rotation.x = Math.PI / 2;
          dampRod.position.set(side * (railGapX + 0.22), -0.16, railStartZ + 0.64);
          barrelGroup.add(dampRod);
          dampenerPistons.push(dampRod);
        }

        // Reinforced upper stabilizer tie-bridge
        const topBridge = new THREE.Mesh(
          new THREE.BoxGeometry(railGapX * 2.15, 0.06, railLength * 0.36),
          railArmorMat
        );
        topBridge.position.set(0, 0.19, railStartZ + railLength * 0.24);
        barrelGroup.add(topBridge);
      }

      // Lv3: Glowing holographic muzzle prism + additive muzzle bloom halo!
      let muzzlePrismPivot: THREE.Group | undefined;
      let muzzleHaloMat: THREE.SpriteMaterial | undefined;
      if (level === 3) {
        muzzlePrismPivot = new THREE.Group();
        muzzlePrismPivot.position.set(0, 0.02, railStartZ + railLength + 0.14);
        barrelGroup.add(muzzlePrismPivot);

        const prismRing = new THREE.Mesh(
          new THREE.TorusGeometry(0.32, 0.028, 8, 8),
          accentGlowMat
        );
        muzzlePrismPivot.add(prismRing);
        noShadowMeshes.push(prismRing);

        for (let i = 0; i < 4; i++) {
          const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
          const blade = new THREE.Mesh(
            new THREE.OctahedronGeometry(0.11, 0),
            accentGlowMat
          );
          blade.scale.set(0.45, 1.55, 0.45);
          blade.position.set(Math.cos(a) * 0.34, Math.sin(a) * 0.34, 0);
          blade.rotation.z = a + Math.PI / 2;
          muzzlePrismPivot.add(blade);
          noShadowMeshes.push(blade);
        }

        muzzleHaloMat = new THREE.SpriteMaterial({
          map: getGlowSpriteTexture(),
          color: '#60a5fa',
          transparent: true,
          opacity: 0.65,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        });
        const muzzleHalo = new THREE.Sprite(muzzleHaloMat);
        muzzleHalo.scale.set(1.35, 1.35, 1);
        muzzlePrismPivot.add(muzzleHalo);
      }

      muzzleLocalPos.set(0, turretHead.position.y + 0.02, railStartZ + railLength + 0.12);
      hpBarHeight = 3.35 + (level - 1) * 0.24;

      animatedNodes.push(turretHead);
      batchableSubgroups.push({ root: turretHead, skip: [barrelGroup, muzzlePrismPivot] });
      customAnimators.push((time, dt, aimYaw, recoil, oc) => {
        turretHead.rotation.y = aimYaw;
        const rec = Math.min(1, recoil);
        barrelGroup.position.z = -rec * 0.4;

        // Traveling electromagnetic induction pulse wave along barrel coils
        const waveSpeed = (oc ? 9.5 : 4.2) + rec * 12.0;
        for (let i = 0; i < inductionMats.length; i++) {
          const wave = Math.sin(time * waveSpeed - i * 1.15) * 0.5 + 0.5;
          inductionMats[i].emissiveIntensity =
            1.25 + wave * 1.65 + rec * 1.8 + (oc ? 0.65 : 0);
        }

        slotGlowMat.emissiveIntensity =
          1.7 + Math.sin(time * (oc ? 11.0 : 5.0)) * 0.45 + rec * 2.2;
        railCoreMat.uniforms.uTime.value = time * (oc ? 1.9 : 1.0);
        railCoreMat.uniforms.uIntensity.value = 1.8 + rec * 1.4 + (oc ? 0.55 : 0);

        if (muzzlePrismPivot) {
          muzzlePrismPivot.rotation.z += dt * (1.8 + rec * 7.5 + (oc ? 2.4 : 0));
          const s = 1 + rec * 0.32 + Math.sin(time * 5.2) * 0.06;
          muzzlePrismPivot.scale.setScalar(s);
        }
        if (muzzleHaloMat) {
          muzzleHaloMat.opacity = 0.52 + rec * 0.45 + Math.sin(time * 6.0) * 0.12;
        }
        // Subtle piston glint scale
        for (const rod of dampenerPistons) {
          rod.position.z = railStartZ + 0.64 + rec * 0.12;
        }
      });
      break;
    }

    // ========================================================================
    // 8. DRONE HUB (AEGIS HANGAR) — Hexagonal Flight Deck + Launch Cradles
    // ========================================================================
    case 'drone_hub': {
      const deckArmorPBR = getSciFiArmorPBR('#2b3748', '#f59e0b', true);
      const deckArmorMat = registerFlashable(
        flashables,
        new THREE.MeshStandardMaterial({
          color: '#dce5f0',
          map: deckArmorPBR.map,
          bumpMap: deckArmorPBR.bumpMap,
          bumpScale: 0.045,
          roughnessMap: deckArmorPBR.roughnessMap,
          roughness: 0.36,
          metalness: 0.72,
        })
      );

      const hangarWhitePBR = getSciFiArmorPBR('#cbd5e1', '#2dd4bf', false);
      const hangarSpireMat = registerFlashable(
        flashables,
        new THREE.MeshStandardMaterial({
          color: '#eef6f8',
          map: hangarWhitePBR.map,
          bumpMap: hangarWhitePBR.bumpMap,
          bumpScale: 0.032,
          roughnessMap: hangarWhitePBR.roughnessMap,
          roughness: 0.28,
          metalness: 0.64,
        })
      );

      const amberBeaconMat = registerFlashable(
        flashables,
        new THREE.MeshStandardMaterial({
          color: '#fef08a',
          emissive: '#f59e0b',
          emissiveIntensity: 1.85,
          roughness: 0.18,
          metalness: 0.2,
        })
      );

      buildIndustrialFoundation(
        group,
        rFoot,
        6,
        level,
        cfg.accentColor,
        concreteMat,
        deckArmorMat,
        darkSteelMat,
        6
      );

      // Wide hexagonal armored flight deck slab with diagonal amber/cyan chevron trim
      const deckRadius = rFoot * 0.98;
      const flightDeck = new THREE.Mesh(
        new THREE.CylinderGeometry(deckRadius * 0.96, deckRadius * 1.04, 0.34, 6),
        deckArmorMat
      );
      flightDeck.position.y = 0.64;
      group.add(flightDeck);

      // Angled outer flight-deck blast rim lip
      const deckTrim = new THREE.Mesh(
        new THREE.TorusGeometry(deckRadius * 0.97, 0.055, 6, 6),
        darkSteelMat
      );
      deckTrim.rotation.x = Math.PI / 2;
      deckTrim.rotation.z = Math.PI / 6;
      deckTrim.position.y = 0.81;
      group.add(deckTrim);

      // Glowing turquoise energy docking ring embedded on top of the flight deck
      const dockingRingMat = new THREE.MeshStandardMaterial({
        color: '#ccfbf1',
        emissive: '#2dd4bf',
        emissiveIntensity: 2.0,
        roughness: 0.12,
        metalness: 0.18,
      });
      const dockingRing = new THREE.Mesh(
        new THREE.TorusGeometry(deckRadius * 0.72, 0.048, 8, 24),
        dockingRingMat
      );
      dockingRing.rotation.x = Math.PI / 2;
      dockingRing.position.y = 0.83;
      group.add(dockingRing);

      // Rotating holographic landing pad reticle decal on deck surface
      const padDecalMat = new THREE.MeshBasicMaterial({
        map: getRingDecalTexture(),
        color: '#2dd4bf',
        transparent: true,
        opacity: 0.68,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
      });
      const padDecalGeo = new THREE.PlaneGeometry(deckRadius * 1.65, deckRadius * 1.65);
      padDecalGeo.rotateX(-Math.PI / 2);
      const padDecal = new THREE.Mesh(padDecalGeo, padDecalMat);
      padDecal.position.y = 0.84;
      group.add(padDecal);
      noShadowMeshes.push(padDecal);

      // 2 / 3 / 4 miniature autonomous drone launch cradle pylons around deck perimeter
      const cradleCount = level === 1 ? 2 : level === 2 ? 3 : 4;
      const cradleBeacons: THREE.MeshStandardMaterial[] = [];
      for (let i = 0; i < cradleCount; i++) {
        const a = (i / cradleCount) * Math.PI * 2 + Math.PI / 4;
        const cradleGroup = new THREE.Group();
        cradleGroup.rotation.y = a;

        // Angled magnetic launch pad bed
        const padBase = new THREE.Mesh(
          new THREE.CylinderGeometry(0.26, 0.31, 0.14, 6),
          darkSteelMat
        );
        padBase.position.set(0, 0.88, deckRadius * 0.68);
        cradleGroup.add(padBase);

        // Glowing launch pad guide ring
        const padRing = new THREE.Mesh(
          new THREE.TorusGeometry(0.2, 0.025, 6, 12),
          dockingRingMat
        );
        padRing.rotation.x = Math.PI / 2;
        padRing.position.set(0, 0.96, deckRadius * 0.68);
        cradleGroup.add(padRing);

        // Twin curved docking clamp pylons bracketing the pad
        for (const side of [-1, 1]) {
          const clamp = new THREE.Mesh(
            createBeveledExtrude(
              [
                [-0.07, 0],
                [0.07, 0],
                [0.04, 0.44],
                [-0.06, 0.4],
              ],
              0.1,
              0.015,
              0.015
            ),
            hangarSpireMat
          );
          clamp.position.set(side * 0.24, 0.88, deckRadius * 0.68);
          clamp.rotation.z = side * 0.22;
          cradleGroup.add(clamp);
        }

        // Amber/teal launch status beacon tip
        const bMat = new THREE.MeshStandardMaterial({
          color: '#ffffff',
          emissive: i % 2 === 0 ? '#2dd4bf' : '#f59e0b',
          emissiveIntensity: 1.9,
          roughness: 0.15,
          metalness: 0.15,
        });
        cradleBeacons.push(bMat);
        const beaconBulb = new THREE.Mesh(
          new THREE.OctahedronGeometry(0.065, 0),
          bMat
        );
        beaconBulb.position.set(0, 1.06, deckRadius * 0.92);
        cradleGroup.add(beaconBulb);

        group.add(cradleGroup);
      }

      // Central armored ATC control spire rising from deck center
      const spireHeight = 1.15 + (level - 1) * 0.26;
      const spireBody = new THREE.Mesh(
        new THREE.CylinderGeometry(0.36, 0.56, spireHeight, 6),
        hangarSpireMat
      );
      spireBody.position.y = 0.8 + spireHeight * 0.5;
      group.add(spireBody);

      // Panoramic glowing turquoise control-room visor band
      const visorBand = new THREE.Mesh(
        new THREE.CylinderGeometry(0.41, 0.44, 0.18, 6),
        accentGlowMat
      );
      visorBand.position.y = 0.8 + spireHeight * 0.72;
      group.add(visorBand);

      // Spire armored cap collar
      const spireCap = new THREE.Mesh(
        new THREE.CylinderGeometry(0.44, 0.38, 0.18, 6),
        darkSteelMat
      );
      spireCap.position.y = 0.8 + spireHeight + 0.06;
      group.add(spireCap);

      // Lv2 & Lv3: Armored radial buttress fins reinforcing the control spire
      if (level >= 2) {
        const finCount = level === 2 ? 3 : 6;
        for (let i = 0; i < finCount; i++) {
          const a = (i / finCount) * Math.PI * 2;
          const fin = new THREE.Mesh(
            createBeveledExtrude(
              [
                [0, 0],
                [0.42, 0],
                [0.14, spireHeight * 0.86],
                [0, spireHeight * 0.92],
              ],
              0.08,
              0.015,
              0.015
            ),
            deckArmorMat
          );
          fin.position.set(0, 0.82, 0);
          fin.rotation.y = a;
          group.add(fin);
        }
      }

      // Slowly rotating dual-bar telemetry radar dish atop the control spire
      const radarBaseY = 0.8 + spireHeight + 0.22;
      const radarPivot = new THREE.Group();
      radarPivot.position.y = radarBaseY;
      group.add(radarPivot);
      head = radarPivot;

      const radarMast = new THREE.Mesh(
        new THREE.CylinderGeometry(0.08, 0.12, 0.42, 8),
        darkSteelMat
      );
      radarMast.position.y = 0.18;
      radarPivot.add(radarMast);

      // Dual-bar horizontal phased-array telemetry radar assembly
      const barSpan = 1.25 + (level - 1) * 0.22;
      for (const yBar of [0.28, 0.44]) {
        const radarBar = new THREE.Mesh(
          new THREE.BoxGeometry(barSpan, 0.065, 0.12),
          hangarSpireMat
        );
        radarBar.position.set(0, yBar, 0);
        radarPivot.add(radarBar);

        const barGlow = new THREE.Mesh(
          new THREE.BoxGeometry(barSpan * 0.84, 0.028, 0.14),
          accentGlowMat
        );
        barGlow.position.set(0, yBar, 0);
        radarPivot.add(barGlow);
      }

      // Curved endcap telemetry reflectors on both tips of dual-bar radar
      for (const side of [-1, 1]) {
        const endPod = new THREE.Mesh(
          new THREE.CylinderGeometry(0.07, 0.07, 0.34, 6),
          darkSteelMat
        );
        endPod.position.set(side * (barSpan * 0.5 + 0.04), 0.36, 0);
        radarPivot.add(endPod);

        const tipLight = new THREE.Mesh(
          new THREE.SphereGeometry(0.055, 8, 6),
          amberBeaconMat
        );
        tipLight.position.set(side * (barSpan * 0.5 + 0.04), 0.56, 0);
        radarPivot.add(tipLight);
      }

      // Subtle floating holo-status orb hovering gracefully above the radar dish
      const holoOrbY = radarBaseY + 0.92;
      const holoOrbGroup = new THREE.Group();
      holoOrbGroup.position.y = holoOrbY;
      group.add(holoOrbGroup);

      const holoCoreMat = createEnergyCoreMaterial('#ccfbf1', '#0d9488');
      holoCoreMat.uniforms.uIntensity.value = 1.85;
      const holoOrb = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.2 + (level - 1) * 0.04, 1),
        holoCoreMat
      );
      holoOrbGroup.add(holoOrb);
      noShadowMeshes.push(holoOrb);

      const holoRingA = new THREE.Mesh(
        new THREE.TorusGeometry(0.36 + (level - 1) * 0.05, 0.022, 6, 20),
        dockingRingMat
      );
      holoRingA.rotation.x = 0.65;
      holoOrbGroup.add(holoRingA);
      noShadowMeshes.push(holoRingA);

      let holoRingB: THREE.Mesh | undefined;
      if (level >= 2) {
        holoRingB = new THREE.Mesh(
          new THREE.TorusGeometry(0.48 + (level - 2) * 0.08, 0.018, 6, 24),
          amberBeaconMat
        );
        holoRingB.rotation.y = 0.8;
        holoOrbGroup.add(holoRingB);
        noShadowMeshes.push(holoRingB);
      }

      const holoSpriteMat = new THREE.SpriteMaterial({
        map: getGlowSpriteTexture(),
        color: '#2dd4bf',
        transparent: true,
        opacity: 0.58 + (level - 1) * 0.1,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const holoSprite = new THREE.Sprite(holoSpriteMat);
      holoSprite.scale.set(1.5 + level * 0.28, 1.5 + level * 0.28, 1);
      holoOrbGroup.add(holoSprite);

      muzzleLocalPos.set(0, radarBaseY + 0.35, 0);
      hpBarHeight = holoOrbY + 0.82;

      animatedNodes.push(radarPivot, holoOrbGroup, padDecal);
      customAnimators.push((time, dt, _aimYaw, recoil, oc) => {
        const surge = Math.min(1, recoil);
        const radarSpeed = (0.72 + (level - 1) * 0.12) * (oc ? 1.9 : 1.0) + surge * 1.4;
        radarPivot.rotation.y += dt * radarSpeed;

        // Floating holo-status orb gentle levitation & orbital rings
        holoOrbGroup.position.y = holoOrbY + Math.sin(time * 2.8) * 0.09;
        holoOrb.rotation.y -= dt * 1.6;
        holoRingA.rotation.z += dt * (1.4 + (oc ? 1.2 : 0));
        holoRingA.rotation.y += dt * 0.9;
        if (holoRingB) {
          holoRingB.rotation.x -= dt * 1.3;
          holoRingB.rotation.z -= dt * 0.8;
        }
        holoCoreMat.uniforms.uTime.value = time * (oc ? 1.8 : 1.0);
        holoCoreMat.uniforms.uIntensity.value = 1.75 + surge * 0.9 + (oc ? 0.55 : 0);
        holoSpriteMat.opacity = 0.52 + Math.sin(time * 3.8) * 0.12 + surge * 0.25;

        // Rotating landing pad holo-decal & sequential cradle status beacons
        padDecal.rotation.z = -time * (0.35 + (oc ? 0.45 : 0));
        padDecalMat.opacity = 0.55 + Math.sin(time * 3.2) * 0.14 + (oc ? 0.16 : 0);
        dockingRingMat.emissiveIntensity = 1.7 + Math.sin(time * 4.0) * 0.35 + surge * 0.9;

        for (let i = 0; i < cradleBeacons.length; i++) {
          const blink = Math.sin(time * 5.0 + i * 1.6) * 0.5 + 0.5;
          cradleBeacons[i].emissiveIntensity = 1.2 + blink * 1.5 + surge * 0.8;
        }
      });
      break;
    }
  }

  enableShadows(group, true, true);
  for (const obj of noShadowMeshes) {
    obj.traverse((c) => {
      if (c instanceof THREE.Mesh) {
        c.castShadow = false;
        c.receiveShadow = false;
      }
    });
  }
  overclockGroup.traverse((c) => {
    if (c instanceof THREE.Mesh) {
      c.castShadow = false;
      c.receiveShadow = false;
    }
  });

  // Batch static tower hull & turret housing parts by material (zero visual change, ~75% fewer draw calls)
  animatedNodes.push(overclockGroup);
  for (const sub of batchableSubgroups) {
    mergeStaticMeshesInGroup(sub.root, { skip: sub.skip });
  }
  mergeStaticMeshesInGroup(group, { skip: animatedNodes });

  // Clean glowing diegetic HP bar (hidden when full)
  const hpBar = createDiegeticHpBar(1.45, 0.16, hpBarHeight, '#22c55e');
  hpBar.hpBarGroup.name = 'TowerOverlay_HPBar';
  hpBar.hpBarGroup.visible = false;
  group.add(hpBar.hpBarGroup);

  const setHealthRatio = (r: number): void => {
    const clamped = Math.max(0, Math.min(1, r));
    hpBar.setRatio(clamped);
    hpBar.hpBarGroup.visible = clamped < 0.999 && clamped > 0;
  };

  const setHitFlash = (v: number): void => {
    const f = Math.max(0, Math.min(1, v));
    for (const entry of flashables) {
      entry.mat.emissive.copy(entry.baseEmissive).lerp(WHITE_COLOR, f);
      entry.mat.emissiveIntensity = entry.baseEmissiveIntensity + f * 1.9;
    }
  };

  const update = (
    time: number,
    dt: number,
    aimYaw: number,
    recoil: number,
    overclocked: boolean
  ): void => {
    for (const anim of customAnimators) {
      anim(time, dt, aimYaw, recoil, overclocked);
    }

    overclockGroup.visible = overclocked;
    if (overclocked) {
      ocDecal.rotation.z = time * 1.15;
      const pulse = 1 + Math.sin(time * 5.2) * 0.06;
      ocDecal.scale.set(pulse, pulse, 1);
      ocDecalMat.opacity = 0.62 + Math.sin(time * 6.0) * 0.18;
      ocRimMat.opacity = 0.5 + Math.cos(time * 6.0) * 0.2;
    }
  };

  return {
    group,
    head,
    muzzleLocalPos,
    level,
    update,
    setHitFlash,
    setHealthRatio,
  };
}
