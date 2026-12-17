// ============================================================================
// LAST BEACON: ASHES OF TERRA (《最后信标：地球余烬》)
// V4.0 Dyson-Grade Megastructures, Cosmic SkyDome, World Relays, Autonomous
// Drones, Catenary Power Grid, Orbital Carrier Rockets & Atmospheric Weather
// 100% Procedural PBR + Custom GLSL Shaders (Zero External Assets)
// ============================================================================

import * as THREE from 'three';
import type { WorldRelayConfig, WorldVaultConfig } from '../data';
import type {
  AutonomousDroneRig,
  IWastelandWeatherSystem,
  WeatherState,
  WorldRelayRig,
  WorldVaultRig,
  WorldVaultState,
} from './dysonTypes';
import { mergeStaticMeshesInGroup } from './meshBatcher';
import { enableShadows } from './rigTypes';
import {
  createEnergyCoreMaterial,
  createHoloShieldMaterial,
  createVolumetricBeamMaterial,
} from './shaders';
import {
  getConcreteDeckPBR,
  getGlowSpriteTexture,
  getRingDecalTexture,
  getSciFiArmorPBR,
} from './textures';

// ============================================================================
// Shared Disposal Helper (Preserves Shared Cached CanvasTextures)
// ============================================================================

function disposeObjectSubtree(root: THREE.Object3D): void {
  const geometries = new Set<THREE.BufferGeometry>();
  const materials = new Set<THREE.Material>();

  root.traverse((obj) => {
    if (
      obj instanceof THREE.Mesh ||
      obj instanceof THREE.Line ||
      obj instanceof THREE.LineSegments ||
      obj instanceof THREE.Points ||
      obj instanceof THREE.Sprite
    ) {
      if (obj.geometry) {
        geometries.add(obj.geometry);
      }
      if (Array.isArray(obj.material)) {
        for (const m of obj.material) {
          materials.add(m);
        }
      } else if (obj.material) {
        materials.add(obj.material);
      }
    }
  });

  for (const g of geometries) g.dispose();
  for (const m of materials) m.dispose();
}


// ============================================================================
// 3. Capturable 10m Ancient Wasteland Energy Relay Tower
// ============================================================================

export function createWorldRelayMesh(config: WorldRelayConfig): WorldRelayRig {
  const group = new THREE.Group();
  group.name = `WorldRelay_${config.id}`;

  const dormantColor = new THREE.Color('#f59e0b');
  const capturedColor = new THREE.Color(config.accentColor || '#22d3ee');
  const emeraldTint = new THREE.Color('#2dd4bf');
  const workingColor = new THREE.Color();

  const concretePBR = getConcreteDeckPBR();
  const concreteMat = new THREE.MeshStandardMaterial({
    color: '#919ba8',
    map: concretePBR.map,
    bumpMap: concretePBR.bumpMap,
    bumpScale: 0.055,
    roughnessMap: concretePBR.roughnessMap,
    roughness: 0.92,
    metalness: 0.08,
  });

  const strutPBR = getSciFiArmorPBR('#3f4a59', config.accentColor, true);
  const strutMat = new THREE.MeshStandardMaterial({
    color: '#c9d3e0',
    map: strutPBR.map,
    bumpMap: strutPBR.bumpMap,
    bumpScale: 0.048,
    roughnessMap: strutPBR.roughnessMap,
    roughness: 0.44,
    metalness: 0.74,
  });

  const darkSteelMat = new THREE.MeshStandardMaterial({
    color: '#252f3d',
    roughness: 0.38,
    metalness: 0.84,
  });

  const copperMat = new THREE.MeshStandardMaterial({
    color: '#c97438',
    roughness: 0.28,
    metalness: 0.86,
  });

  const accentGlowMat = new THREE.MeshStandardMaterial({
    color: '#ffffff',
    emissive: dormantColor.clone(),
    emissiveIntensity: 1.6,
    roughness: 0.14,
    metalness: 0.16,
  });

  const isBastion = config.isDefenseBastion === true;

  // Octagonal concrete foundation slab (~5.2m wide)
  const baseSlab = new THREE.Mesh(
    new THREE.CylinderGeometry(2.35, 2.7, 0.56, 8),
    concreteMat
  );
  baseSlab.position.y = 0.28;
  group.add(baseSlab);

  const collarDeck = new THREE.Mesh(
    new THREE.CylinderGeometry(1.85, 2.2, 0.44, 8),
    strutMat
  );
  collarDeck.position.y = 0.74;
  group.add(collarDeck);

  // Glowing Central Power Core (amber dormant -> cyan/emerald/accent captured)
  const coreMat = createEnergyCoreMaterial('#fef3c7', '#f59e0b');
  coreMat.uniforms.uIntensity.value = 1.65;

  const coreBaseY = isBastion ? 2.88 : 4.75;
  const powerCore = new THREE.Mesh(
    new THREE.OctahedronGeometry(isBastion ? 0.78 : 0.92, 1),
    coreMat
  );
  powerCore.scale.set(0.88, isBastion ? 1.18 : 1.35, 0.88);
  powerCore.position.y = coreBaseY;
  group.add(powerCore);

  const coreOrbitRing = new THREE.Mesh(
    new THREE.TorusGeometry(isBastion ? 1.1 : 1.26, 0.065, 8, 24),
    copperMat
  );
  coreOrbitRing.position.y = coreBaseY;
  group.add(coreOrbitRing);

  // Non-bastion crown references (null when isDefenseBastion === true)
  let crownPivot: THREE.Group | null = null;
  let crownGimbalA: THREE.Mesh | null = null;
  let crownGimbalB: THREE.Mesh | null = null;

  // Defense Bastion Turret references & animation state
  let turretYawPivot: THREE.Group | null = null;
  let turretChassisPivot: THREE.Group | null = null;
  let barrelRecoilGroup: THREE.Group | null = null;
  let barrelGlowMat: THREE.MeshStandardMaterial | null = null;
  let opticMat: THREE.MeshStandardMaterial | null = null;
  let turretTargetYaw = 0;
  let turretCurrentYaw = 0;
  let hasAimTarget = false;
  let recoilAmount = 0;
  let muzzleFlashBoost = 0;

  if (isBastion) {
    // ------------------------------------------------------------------------
    // Fortified Citadel Bastion Spire Pedestal (y = 0.96m .. 5.0m)
    // ------------------------------------------------------------------------
    const citadelCorePillar = new THREE.Mesh(
      new THREE.CylinderGeometry(0.62, 0.86, 3.85, 8),
      darkSteelMat
    );
    citadelCorePillar.position.y = 2.85;
    group.add(citadelCorePillar);

    // 3 heavy sloped armored bastion buttress legs bracing the turret platform
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2;
      const buttressHolder = new THREE.Group();
      buttressHolder.rotation.y = a;

      const footing = new THREE.Mesh(
        new THREE.CylinderGeometry(0.52, 0.68, 0.74, 6),
        concreteMat
      );
      footing.position.set(0, 0.37, 2.5);
      buttressHolder.add(footing);

      const pier = new THREE.Mesh(
        new THREE.BoxGeometry(0.58, 4.45, 0.62),
        strutMat
      );
      pier.position.set(0, 2.68, 1.72);
      pier.rotation.x = -0.25;
      buttressHolder.add(pier);

      const conduitTrace = new THREE.Mesh(
        new THREE.BoxGeometry(0.12, 3.6, 0.12),
        accentGlowMat
      );
      conduitTrace.position.set(0, 2.74, 1.38);
      conduitTrace.rotation.x = -0.25;
      buttressHolder.add(conduitTrace);

      group.add(buttressHolder);
    }

    // Mid bracing ring & heavy armored turret pedestal deck at y = 4.78m
    const midBrace = new THREE.Mesh(
      new THREE.TorusGeometry(1.68, 0.16, 6, 6),
      darkSteelMat
    );
    midBrace.rotation.x = Math.PI / 2;
    midBrace.position.y = 2.88;
    group.add(midBrace);

    const turretDeck = new THREE.Mesh(
      new THREE.CylinderGeometry(1.76, 1.98, 0.44, 8),
      strutMat
    );
    turretDeck.position.y = 4.78;
    group.add(turretDeck);

    const deckGlowRing = new THREE.Mesh(
      new THREE.TorusGeometry(1.64, 0.055, 6, 24),
      accentGlowMat
    );
    deckGlowRing.rotation.x = Math.PI / 2;
    deckGlowRing.position.y = 4.98;
    group.add(deckGlowRing);

    // ------------------------------------------------------------------------
    // Ancient Heavy Twin-Barrel Defense Turret Head (mounted atop y ≈ 5.42m)
    // ------------------------------------------------------------------------
    const turretArmorPBR = getSciFiArmorPBR('#2c3747', config.accentColor, true);
    const turretArmorMat = new THREE.MeshStandardMaterial({
      color: '#a3b1c2',
      map: turretArmorPBR.map,
      bumpMap: turretArmorPBR.bumpMap,
      bumpScale: 0.045,
      roughnessMap: turretArmorPBR.roughnessMap,
      roughness: 0.36,
      metalness: 0.82,
    });

    const turretCheekMat = new THREE.MeshStandardMaterial({
      color: '#394659',
      roughness: 0.4,
      metalness: 0.78,
    });

    const gunmetalMat = new THREE.MeshStandardMaterial({
      color: '#1f2836',
      roughness: 0.3,
      metalness: 0.88,
    });

    barrelGlowMat = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      emissive: capturedColor.clone(),
      emissiveIntensity: 0.2,
      roughness: 0.14,
      metalness: 0.18,
    });

    opticMat = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      emissive: capturedColor.clone(),
      emissiveIntensity: 0.18,
      roughness: 0.1,
      metalness: 0.12,
    });

    turretYawPivot = new THREE.Group();
    turretYawPivot.name = 'BastionTurretYawPivot';
    turretYawPivot.position.y = 5.42;
    group.add(turretYawPivot);

    // Heavy armored azimuth bearing collar & mechanical ring gear
    const bearingCollar = new THREE.Mesh(
      new THREE.CylinderGeometry(1.36, 1.54, 0.46, 8),
      gunmetalMat
    );
    bearingCollar.position.y = -0.22;
    turretYawPivot.add(bearingCollar);

    const azimuthRing = new THREE.Mesh(
      new THREE.TorusGeometry(1.42, 0.1, 8, 24),
      copperMat
    );
    azimuthRing.rotation.x = Math.PI / 2;
    azimuthRing.position.y = -0.34;
    turretYawPivot.add(azimuthRing);

    turretChassisPivot = new THREE.Group();
    turretChassisPivot.name = 'BastionTurretChassis';
    turretYawPivot.add(turretChassisPivot);

    // Main gunmetal-slate armored turret housing
    const mainHousing = new THREE.Mesh(
      new THREE.BoxGeometry(1.88, 1.06, 2.38),
      turretArmorMat
    );
    mainHousing.position.set(0, 0.34, -0.05);
    turretChassisPivot.add(mainHousing);

    // Sloped dorsal glacis armor roof
    const topGlacis = new THREE.Mesh(
      new THREE.BoxGeometry(1.52, 0.32, 1.88),
      turretCheekMat
    );
    topGlacis.position.set(0, 0.96, -0.1);
    topGlacis.rotation.x = 0.08;
    turretChassisPivot.add(topGlacis);

    // Rear heavy counterweight capacitor bustle + copper cooling radiator fins
    const rearBustle = new THREE.Mesh(
      new THREE.BoxGeometry(1.58, 0.88, 0.94),
      gunmetalMat
    );
    rearBustle.position.set(0, 0.42, -1.52);
    turretChassisPivot.add(rearBustle);

    for (let f = -1; f <= 1; f++) {
      const fin = new THREE.Mesh(
        new THREE.BoxGeometry(0.14, 0.62, 0.34),
        copperMat
      );
      fin.position.set(f * 0.44, 0.44, -2.02);
      turretChassisPivot.add(fin);
    }

    // Angled reactive armor cheeks (left & right) with ERA blocks & glowing trim strips
    for (const side of [-1, 1] as const) {
      const cheekGroup = new THREE.Group();
      cheekGroup.position.set(side * 1.12, 0.36, 0.15);
      cheekGroup.rotation.y = side * 0.24;
      cheekGroup.rotation.z = -side * 0.18;

      const cheekPlate = new THREE.Mesh(
        new THREE.BoxGeometry(0.36, 0.92, 1.98),
        turretCheekMat
      );
      cheekGroup.add(cheekPlate);

      // Sloped upper reactive ERA block
      const eraBlock = new THREE.Mesh(
        new THREE.BoxGeometry(0.22, 0.42, 1.24),
        turretArmorMat
      );
      eraBlock.position.set(side * 0.18, 0.08, 0.12);
      cheekGroup.add(eraBlock);

      // Glowing energy accent strip along cheek edge
      const cheekStrip = new THREE.Mesh(
        new THREE.BoxGeometry(0.08, 0.1, 1.56),
        barrelGlowMat
      );
      cheekStrip.position.set(side * 0.2, -0.26, 0.08);
      cheekGroup.add(cheekStrip);

      turretChassisPivot.add(cheekGroup);
    }

    // Front armored brow cowling & central glowing sensor optic core
    const opticCowling = new THREE.Mesh(
      new THREE.BoxGeometry(0.76, 0.52, 0.54),
      gunmetalMat
    );
    opticCowling.position.set(0, 0.62, 1.16);
    turretChassisPivot.add(opticCowling);

    const opticShroud = new THREE.Mesh(
      new THREE.CylinderGeometry(0.24, 0.29, 0.26, 12),
      turretCheekMat
    );
    opticShroud.rotation.x = Math.PI / 2;
    opticShroud.position.set(0, 0.62, 1.4);
    turretChassisPivot.add(opticShroud);

    const opticCore = new THREE.Mesh(
      new THREE.SphereGeometry(0.19, 14, 12),
      opticMat
    );
    opticCore.position.set(0, 0.62, 1.48);
    turretChassisPivot.add(opticCore);

    // Dorsal power uplink spire finial atop the turret crown
    const dorsalMast = new THREE.Mesh(
      new THREE.CylinderGeometry(0.12, 0.22, 0.95, 6),
      gunmetalMat
    );
    dorsalMast.position.set(0, 1.48, -0.45);
    turretChassisPivot.add(dorsalMast);

    const dorsalEmitterOrb = new THREE.Mesh(
      new THREE.SphereGeometry(0.2, 12, 10),
      accentGlowMat
    );
    dorsalEmitterOrb.position.set(0, 1.98, -0.45);
    turretChassisPivot.add(dorsalEmitterOrb);

    // Twin Extended Glowing Rail / Plasma Barrels (recoil group along -Z on fire)
    barrelRecoilGroup = new THREE.Group();
    barrelRecoilGroup.name = 'BastionTwinBarrels';
    turretChassisPivot.add(barrelRecoilGroup);

    for (const side of [-1, 1] as const) {
      const barrelHolder = new THREE.Group();
      barrelHolder.position.set(side * 0.56, 0.24, 0);

      // Heavy breech block housing
      const breech = new THREE.Mesh(
        new THREE.BoxGeometry(0.46, 0.48, 1.24),
        gunmetalMat
      );
      breech.position.z = 1.26;
      barrelHolder.add(breech);

      // Twin armored rail shrouds (upper & lower) framing the glowing plasma core
      const upperRail = new THREE.Mesh(
        new THREE.BoxGeometry(0.28, 0.12, 2.92),
        turretArmorMat
      );
      upperRail.position.set(0, 0.16, 2.72);
      barrelHolder.add(upperRail);

      const lowerRail = new THREE.Mesh(
        new THREE.BoxGeometry(0.28, 0.12, 2.92),
        turretArmorMat
      );
      lowerRail.position.set(0, -0.16, 2.72);
      barrelHolder.add(lowerRail);

      // Central extended glowing rail/plasma accelerator core
      const plasmaChannel = new THREE.Mesh(
        new THREE.CylinderGeometry(0.11, 0.13, 3.04, 10),
        barrelGlowMat
      );
      plasmaChannel.rotation.x = Math.PI / 2;
      plasmaChannel.position.z = 2.74;
      barrelHolder.add(plasmaChannel);

      // 3 copper electromagnetic accelerator coils along the barrel
      for (const cz of [1.98, 2.78, 3.56]) {
        const coil = new THREE.Mesh(
          new THREE.TorusGeometry(0.21, 0.045, 6, 12),
          copperMat
        );
        coil.position.z = cz;
        barrelHolder.add(coil);
      }

      // Flared armored muzzle brake + glowing muzzle ring
      const muzzleBrake = new THREE.Mesh(
        new THREE.BoxGeometry(0.38, 0.4, 0.44),
        gunmetalMat
      );
      muzzleBrake.position.z = 4.18;
      barrelHolder.add(muzzleBrake);

      const muzzleRing = new THREE.Mesh(
        new THREE.TorusGeometry(0.15, 0.036, 6, 12),
        barrelGlowMat
      );
      muzzleRing.position.z = 4.41;
      barrelHolder.add(muzzleRing);

      barrelRecoilGroup.add(barrelHolder);
    }
  } else {
    // ------------------------------------------------------------------------
    // Standard 10m Ancient Wasteland Energy Relay Spire
    // ------------------------------------------------------------------------
    // Central energy conduit column rising to y = 8.4m
    const centralColumn = new THREE.Mesh(
      new THREE.CylinderGeometry(0.36, 0.54, 7.6, 8),
      darkSteelMat
    );
    centralColumn.position.y = 4.6;
    group.add(centralColumn);

    // 3 heavy angled weathered steel support struts rising from outer footings to y = 7.6m
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2;
      const strutHolder = new THREE.Group();
      strutHolder.rotation.y = a;

      // Ground concrete footing block
      const footing = new THREE.Mesh(
        new THREE.CylinderGeometry(0.45, 0.62, 0.68, 6),
        concreteMat
      );
      footing.position.set(0, 0.34, 2.45);
      strutHolder.add(footing);

      // Tall angled steel A-frame leg strut
      const leg = new THREE.Mesh(
        new THREE.BoxGeometry(0.42, 7.85, 0.46),
        strutMat
      );
      leg.position.set(0, 4.18, 1.48);
      leg.rotation.x = -0.23;
      strutHolder.add(leg);

      // Glowing vertical conduit trace mounted inside each leg
      const trace = new THREE.Mesh(
        new THREE.BoxGeometry(0.1, 6.6, 0.1),
        accentGlowMat
      );
      trace.position.set(0, 4.25, 1.24);
      trace.rotation.x = -0.23;
      strutHolder.add(trace);

      group.add(strutHolder);
    }

    // Two structural hexagonal bracing collar decks at y = 3.1m and y = 6.3m
    for (const [cy, cr] of [
      [3.1, 1.72],
      [6.3, 1.18],
    ] as const) {
      const braceRing = new THREE.Mesh(
        new THREE.TorusGeometry(cr, 0.14, 6, 6),
        darkSteelMat
      );
      braceRing.rotation.x = Math.PI / 2;
      braceRing.position.y = cy;
      group.add(braceRing);

      const glowTrim = new THREE.Mesh(
        new THREE.TorusGeometry(cr * 0.88, 0.045, 6, 18),
        accentGlowMat
      );
      glowTrim.rotation.x = Math.PI / 2;
      glowTrim.position.y = cy;
      group.add(glowTrim);
    }

    // Rotating Dish / Ring Crown (y = 8.4m .. 10.2m)
    crownPivot = new THREE.Group();
    crownPivot.position.y = 8.45;
    group.add(crownPivot);

    const crownHub = new THREE.Mesh(
      new THREE.CylinderGeometry(0.68, 0.82, 0.72, 8),
      strutMat
    );
    crownPivot.add(crownHub);

    crownGimbalA = new THREE.Mesh(
      new THREE.TorusGeometry(1.48, 0.09, 8, 28),
      copperMat
    );
    crownGimbalA.rotation.x = Math.PI / 2 + 0.25;
    crownGimbalA.position.y = 0.55;
    crownPivot.add(crownGimbalA);

    crownGimbalB = new THREE.Mesh(
      new THREE.TorusGeometry(1.12, 0.06, 8, 24),
      accentGlowMat
    );
    crownGimbalB.rotation.x = Math.PI / 2 - 0.3;
    crownGimbalB.position.y = 0.85;
    crownPivot.add(crownGimbalB);

    // 3 angled parabolic transceiver dish fins fanning upward around the crown
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2 + Math.PI / 6;
      const dishHolder = new THREE.Group();
      dishHolder.rotation.y = a;

      const dishArm = new THREE.Mesh(
        new THREE.BoxGeometry(0.18, 0.2, 1.25),
        darkSteelMat
      );
      dishArm.position.set(0, 0.25, 0.92);
      dishArm.rotation.x = -0.35;
      dishHolder.add(dishArm);

      const dishPanel = new THREE.Mesh(
        new THREE.BoxGeometry(1.18, 0.88, 0.14),
        strutMat
      );
      dishPanel.position.set(0, 0.68, 1.52);
      dishPanel.rotation.x = -0.58;
      dishHolder.add(dishPanel);

      const dishNode = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.18, 0),
        accentGlowMat
      );
      dishNode.position.set(0, 0.92, 1.22);
      dishHolder.add(dishNode);

      crownPivot.add(dishHolder);
    }

    // Top spire antenna & emitter orb
    const spireTip = new THREE.Mesh(
      new THREE.ConeGeometry(0.24, 1.45, 6),
      darkSteelMat
    );
    spireTip.position.y = 1.05;
    crownPivot.add(spireTip);

    const emitterOrb = new THREE.Mesh(
      new THREE.SphereGeometry(0.28, 12, 10),
      accentGlowMat
    );
    emitterOrb.position.y = 1.75;
    crownPivot.add(emitterOrb);
  }

  const beamAnchor = new THREE.Object3D();
  beamAnchor.position.set(0, isBastion ? 7.4 : 10.2, 0);
  group.add(beamAnchor);

  // Enable shadows on opaque structural parts before adding additive beams & ground rings
  enableShadows(group, true, true);

  // Soft upward volumetric signal beam (visible/bright when captured!)
  const beamMat = createVolumetricBeamMaterial(config.accentColor || '#22d3ee', 0.0);
  const beamMesh = new THREE.Mesh(
    new THREE.CylinderGeometry(0.75, 0.42, 38.0, 18, 1, true),
    beamMat
  );
  beamMesh.position.y = (isBastion ? 7.2 : 10.0) + 19.0;
  beamMesh.castShadow = false;
  beamMesh.receiveShadow = false;
  beamMesh.frustumCulled = false;
  beamMesh.visible = false;
  group.add(beamMesh);

  // Crisp Ground Capture Zone Reticle + Radial Capture Progress Arc
  const outerReticleMat = new THREE.MeshBasicMaterial({
    map: getRingDecalTexture(),
    color: '#f59e0b',
    transparent: true,
    opacity: 0.58,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const outerReticleGeo = new THREE.PlaneGeometry(8.8, 8.8);
  outerReticleGeo.rotateX(-Math.PI / 2);
  const outerReticle = new THREE.Mesh(outerReticleGeo, outerReticleMat);
  outerReticle.position.y = 0.08;
  outerReticle.castShadow = false;
  outerReticle.receiveShadow = false;
  group.add(outerReticle);

  // Custom GLSL radial capture progress ring (0..1 clockwise sweep with glowing leading edge)
  const progressRingMat = new THREE.ShaderMaterial({
    uniforms: {
      uProgress: { value: 0 },
      uTime: { value: 0 },
      uColor: { value: dormantColor.clone() },
      uCaptured: { value: 0 },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uProgress;
      uniform float uTime;
      uniform vec3 uColor;
      uniform float uCaptured;
      varying vec2 vUv;

      void main() {
        vec2 p = vUv * 2.0 - 1.0;
        float r = length(p);
        float ringMask = smoothstep(0.72, 0.76, r) * (1.0 - smoothstep(0.92, 0.96, r));
        if (ringMask < 0.01) discard;

        // Angle in [0, 1) starting from top (-Y)
        float ang = fract(atan(p.x, -p.y) / 6.2831853 + 1.0);
        float fill = step(ang, max(uProgress, uCaptured));
        float trackAlpha = 0.22;
        float pulse = 0.85 + 0.15 * sin(uTime * 5.0);

        float alpha = ringMask * mix(trackAlpha, 0.95 * pulse, fill);
        vec3 col = mix(uColor * 0.55, uColor * (1.45 + uCaptured * 0.35), fill);
        gl_FragColor = vec4(col * alpha, alpha);
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });

  const progressPlaneGeo = new THREE.PlaneGeometry(7.9, 7.9);
  progressPlaneGeo.rotateX(-Math.PI / 2);
  const progressRing = new THREE.Mesh(progressPlaneGeo, progressRingMat);
  progressRing.position.y = 0.11;
  progressRing.castShadow = false;
  progressRing.receiveShadow = false;
  group.add(progressRing);

  // Batch static relay / bastion hull, pylons & masonry into minimal draw calls
  mergeStaticMeshesInGroup(group, {
    skip: [
      powerCore,
      coreOrbitRing,
      crownPivot,
      turretYawPivot,
      outerReticle,
      progressRing,
      beamMesh,
    ],
  });

  let beamOpacity = 0;

  const update = (
    time: number,
    dt: number,
    captureProgress: number,
    captured: boolean
  ): void => {
    const prog = Math.max(0, Math.min(1, captureProgress));
    const activeFactor = captured ? 1 : prog;

    // Color shifts smoothly from dormant amber -> vibrant cyan/emerald/accent when captured
    workingColor.copy(dormantColor).lerp(captured ? capturedColor : emeraldTint, activeFactor);
    accentGlowMat.emissive.copy(workingColor);
    accentGlowMat.emissiveIntensity =
      (captured ? 2.25 : 1.35 + prog * 0.85) + Math.sin(time * (captured ? 4.2 : 2.2)) * 0.25;

    // Core energy shader smoothly transitions colors & intensity
    (coreMat.uniforms.uEdgeColor.value as THREE.Color).copy(workingColor);
    (coreMat.uniforms.uCoreColor.value as THREE.Color)
      .set('#fef3c7')
      .lerp(new THREE.Color('#ccfbf1'), activeFactor);
    coreMat.uniforms.uTime.value = time * (captured ? 1.55 : 0.7 + prog * 0.6);
    coreMat.uniforms.uIntensity.value = captured ? 2.15 : 1.4 + prog * 0.65;

    powerCore.rotation.y += dt * (captured ? 1.65 : 0.45 + prog * 0.9);
    powerCore.position.y = coreBaseY + Math.sin(time * 2.4) * 0.1;
    coreOrbitRing.rotation.x = time * (captured ? 1.5 : 0.5);
    coreOrbitRing.rotation.y = time * (captured ? 1.1 : 0.35);

    if (crownPivot && crownGimbalA && crownGimbalB) {
      // Crown rotates briskly once energized
      const crownSpeed = captured ? 1.05 : 0.18 + prog * 0.65;
      crownPivot.rotation.y += dt * crownSpeed;
      crownGimbalA.rotation.z = time * (captured ? 0.9 : 0.25);
      crownGimbalB.rotation.z = -time * (captured ? 1.2 : 0.3);
    }

    // Ancient Defense Bastion turret yaw tracking, barrel recoil recovery & energization
    if (turretYawPivot && turretChassisPivot && barrelRecoilGroup && barrelGlowMat && opticMat) {
      const safeDt = Math.min(0.1, Math.max(0, dt));
      if (captured) {
        const desiredYaw = hasAimTarget ? turretTargetYaw : Math.sin(time * 0.42) * 0.72;
        const deltaYaw =
          ((desiredYaw - turretCurrentYaw + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
        turretCurrentYaw += deltaYaw * (1 - Math.exp(-9.5 * safeDt));
      }
      turretYawPivot.rotation.y = turretCurrentYaw;

      // Smooth exponential recoil recovery & chassis kickback damping
      recoilAmount *= Math.exp(-7.8 * safeDt);
      if (recoilAmount < 0.002) recoilAmount = 0;
      muzzleFlashBoost *= Math.exp(-9.5 * safeDt);
      if (muzzleFlashBoost < 0.002) muzzleFlashBoost = 0;

      barrelRecoilGroup.position.z = -recoilAmount * 0.62;
      turretChassisPivot.rotation.x = -recoilAmount * 0.055;

      // Keep barrel & optic emissive dim while uncaptured, brightly energized when captured
      if (captured) {
        barrelGlowMat.emissive.copy(capturedColor);
        barrelGlowMat.emissiveIntensity =
          1.72 + Math.sin(time * 4.5) * 0.18 + muzzleFlashBoost * 0.68;
        opticMat.emissive.copy(capturedColor);
        opticMat.emissiveIntensity =
          1.62 + Math.sin(time * 3.8) * 0.16 + muzzleFlashBoost * 0.42;
      } else {
        barrelGlowMat.emissive.copy(dormantColor).lerp(capturedColor, prog);
        barrelGlowMat.emissiveIntensity = 0.16 + prog * 0.42;
        opticMat.emissive.copy(dormantColor).lerp(capturedColor, prog);
        opticMat.emissiveIntensity = 0.14 + prog * 0.4;
      }
    }

    // Ground reticle & progress sweep
    outerReticle.rotation.z = time * (captured ? 0.45 : 0.18);
    outerReticleMat.color.copy(workingColor);
    outerReticleMat.opacity = captured ? 0.48 : 0.56 + Math.sin(time * 3.2) * 0.12;

    progressRingMat.uniforms.uProgress.value = prog;
    progressRingMat.uniforms.uTime.value = time;
    progressRingMat.uniforms.uCaptured.value = captured ? 1 : 0;
    (progressRingMat.uniforms.uColor.value as THREE.Color).copy(workingColor);

    // Volumetric sky signal beam smoothly illuminates on capture
    const targetBeam = captured ? 0.68 : 0.0;
    beamOpacity += (targetBeam - beamOpacity) * Math.min(1, dt * 3.5);
    beamMesh.visible = beamOpacity > 0.01;
    if (beamMesh.visible) {
      beamMat.uniforms.uTime.value = time;
      beamMat.uniforms.uOpacity.value = beamOpacity;
    }
  };

  const getBeamAnchor = (): THREE.Vector3 => {
    group.updateMatrixWorld(true);
    return beamAnchor.getWorldPosition(new THREE.Vector3());
  };

  if (isBastion) {
    const aimTurret = (yaw: number): void => {
      turretTargetYaw = yaw;
      hasAimTarget = true;
    };

    const triggerFireRecoil = (): void => {
      recoilAmount = 1.0;
      muzzleFlashBoost = 1.0;
    };

    return { group, update, getBeamAnchor, aimTurret, triggerFireRecoil };
  }

  return { group, update, getBeamAnchor };
}

// ============================================================================
// 4. Miniature Sci-Fi Quad-Thruster Autonomous Ark Drone (~0.95m)
// ============================================================================

export function createAutonomousDroneMesh(
  kind: 'builder' | 'interceptor'
): AutonomousDroneRig {
  const group = new THREE.Group();
  group.name = `AutonomousDrone_${kind}`;

  const bodyRoot = new THREE.Group();
  group.add(bodyRoot);

  const isBuilder = kind === 'builder';
  const primaryGlowHex = isBuilder ? '#22d3ee' : '#34d399';
  const secondaryGlowHex = isBuilder ? '#38bdf8' : '#facc15';

  const chassisMat = new THREE.MeshStandardMaterial({
    color: isBuilder ? '#e2ecf5' : '#334155',
    roughness: 0.26,
    metalness: 0.74,
  });

  const darkTrimMat = new THREE.MeshStandardMaterial({
    color: '#1e293b',
    roughness: 0.34,
    metalness: 0.84,
  });

  const eyeGlowMat = new THREE.MeshStandardMaterial({
    color: '#ffffff',
    emissive: primaryGlowHex,
    emissiveIntensity: 2.3,
    roughness: 0.12,
    metalness: 0.15,
  });

  const accentGlowMat = new THREE.MeshStandardMaterial({
    color: '#ffffff',
    emissive: secondaryGlowHex,
    emissiveIntensity: 1.9,
    roughness: 0.15,
    metalness: 0.2,
  });

  // Beveled central fuselage core (~0.45m body, ~0.95m across quad pods)
  const hull = new THREE.Mesh(
    isBuilder
      ? new THREE.CylinderGeometry(0.24, 0.2, 0.16, 6)
      : new THREE.OctahedronGeometry(0.24, 0),
    chassisMat
  );
  if (!isBuilder) {
    hull.scale.set(1.05, 0.62, 1.38);
  }
  bodyRoot.add(hull);

  // Upper armored dorsal cap
  const dorsalCap = new THREE.Mesh(
    new THREE.CylinderGeometry(0.14, 0.21, 0.08, 6),
    darkTrimMat
  );
  dorsalCap.position.y = 0.09;
  bodyRoot.add(dorsalCap);

  // Glowing front optical sensor eye / tactical visor
  const eye = new THREE.Mesh(
    isBuilder
      ? new THREE.SphereGeometry(0.085, 10, 8)
      : new THREE.BoxGeometry(0.22, 0.065, 0.09),
    eyeGlowMat
  );
  eye.position.set(0, 0.0, 0.23);
  bodyRoot.add(eye);

  // Kind-specific ventral module (builder nanite ring vs interceptor twin micro-cannons)
  const workSpinner = new THREE.Group();
  workSpinner.position.y = -0.1;
  bodyRoot.add(workSpinner);

  if (isBuilder) {
    const naniteRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.16, 0.022, 6, 12),
      accentGlowMat
    );
    naniteRing.rotation.x = Math.PI / 2;
    workSpinner.add(naniteRing);

    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2;
      const prong = new THREE.Mesh(
        new THREE.ConeGeometry(0.025, 0.12, 4),
        darkTrimMat
      );
      prong.position.set(Math.cos(a) * 0.14, -0.05, Math.sin(a) * 0.14);
      prong.rotation.x = Math.PI;
      workSpinner.add(prong);
    }
  } else {
    // Interceptor twin micro-plasma wing pods + golden dorsal crest
    for (const side of [-1, 1]) {
      const cannon = new THREE.Mesh(
        new THREE.CylinderGeometry(0.022, 0.028, 0.26, 6),
        darkTrimMat
      );
      cannon.rotation.x = Math.PI / 2;
      cannon.position.set(side * 0.16, -0.04, 0.16);
      bodyRoot.add(cannon);

      const muzzleTip = new THREE.Mesh(
        new THREE.SphereGeometry(0.026, 6, 6),
        accentGlowMat
      );
      muzzleTip.position.set(side * 0.16, -0.04, 0.29);
      bodyRoot.add(muzzleTip);
    }

    const haloSpin = new THREE.Mesh(
      new THREE.TorusGeometry(0.18, 0.018, 6, 16),
      accentGlowMat
    );
    haloSpin.rotation.x = Math.PI / 2;
    workSpinner.add(haloSpin);
  }

  // 4 angled quad-thruster arms + ducted micro-thruster pods + soft glow exhaust cones
  const exhaustMat = new THREE.MeshBasicMaterial({
    color: primaryGlowHex,
    transparent: true,
    opacity: 0.78,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });

  const exhaustCones: THREE.Mesh[] = [];
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
    const ax = Math.cos(a);
    const az = Math.sin(a);

    const arm = new THREE.Mesh(
      new THREE.BoxGeometry(0.048, 0.04, 0.36),
      darkTrimMat
    );
    arm.position.set(ax * 0.24, 0.02, az * 0.24);
    arm.rotation.y = Math.atan2(ax, az);
    bodyRoot.add(arm);

    const thrusterShroud = new THREE.Mesh(
      new THREE.CylinderGeometry(0.105, 0.088, 0.11, 8, 1, true),
      chassisMat
    );
    thrusterShroud.position.set(ax * 0.39, 0.01, az * 0.39);
    bodyRoot.add(thrusterShroud);

    const rotorDisc = new THREE.Mesh(
      new THREE.CylinderGeometry(0.082, 0.082, 0.018, 8),
      accentGlowMat
    );
    rotorDisc.position.set(ax * 0.39, 0.02, az * 0.39);
    bodyRoot.add(rotorDisc);

    const plume = new THREE.Mesh(
      new THREE.ConeGeometry(0.068, 0.24, 6),
      exhaustMat
    );
    plume.rotation.x = Math.PI;
    plume.position.set(ax * 0.39, -0.14, az * 0.39);
    plume.castShadow = false;
    bodyRoot.add(plume);
    exhaustCones.push(plume);
  }

  // Subtle additive halo sprite for clean figure-ground readability at isometric zoom
  const glowSpriteMat = new THREE.SpriteMaterial({
    map: getGlowSpriteTexture(),
    color: primaryGlowHex,
    transparent: true,
    opacity: 0.45,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const glowSprite = new THREE.Sprite(glowSpriteMat);
  glowSprite.scale.set(0.95, 0.95, 1);
  bodyRoot.add(glowSprite);

  enableShadows(bodyRoot, true, false);
  for (const cone of exhaustCones) {
    cone.castShadow = false;
  }

  const update = (time: number, dt: number, working: boolean): void => {
    // Graceful hover bob + slight agile airframe tilt
    bodyRoot.position.y = Math.sin(time * 4.4) * 0.085;
    bodyRoot.rotation.z = Math.sin(time * 2.6) * (working ? 0.14 : 0.06);
    bodyRoot.rotation.x = working ? 0.18 : Math.cos(time * 2.1) * 0.05;

    // Active work spin & glowing sensor surge
    workSpinner.rotation.y += dt * (working ? 7.5 : 1.4);
    eyeGlowMat.emissiveIntensity = working
      ? 2.8 + Math.sin(time * 14.0) * 0.55
      : 1.9 + Math.sin(time * 3.5) * 0.25;
    glowSpriteMat.opacity = working ? 0.65 : 0.38;

    const flicker = 0.85 + Math.sin(time * 34.0) * 0.18;
    const lenScale = (working ? 1.38 : 0.92) * flicker;
    for (const cone of exhaustCones) {
      cone.scale.set(1, lenScale, 1);
    }
  };

  return { group, update };
}


// ============================================================================
// 7. Dynamic Wasteland Atmospheric Weather System
// ============================================================================

function wrapRange(v: number, center: number, halfSpan: number): number {
  const span = halfSpan * 2;
  let rel = v - center;
  rel = ((((rel + halfSpan) % span) + span) % span) - halfSpan;
  return center + rel;
}

export class WastelandWeatherSystem implements IWastelandWeatherSystem {
  public readonly group = new THREE.Group();

  // Layer A: Wind-streaked sand gusts ('dust_wind')
  private readonly dustCount = 190;
  private readonly dustPos: Float32Array;
  private readonly dustSpeed: Float32Array;
  private readonly dustGeo: THREE.BufferGeometry;
  private readonly dustMat: THREE.LineBasicMaterial;
  private readonly dustLines: THREE.LineSegments;
  private dustAlpha = 0;

  // Layer B: Diagonal glowing cyan-violet ion rain ('ion_storm')
  private readonly ionCount = 240;
  private readonly ionPos: Float32Array;
  private readonly ionSpeed: Float32Array;
  private readonly ionGeo: THREE.BufferGeometry;
  private readonly ionMat: THREE.LineBasicMaterial;
  private readonly ionLines: THREE.LineSegments;
  private ionAlpha = 0;

  // Layer C: Rising crimson volcanic ash embers ('crimson_eclipse')
  private readonly emberCount = 170;
  private readonly emberPos: Float32Array;
  private readonly emberPhase: Float32Array;
  private readonly emberGeo: THREE.BufferGeometry;
  private readonly emberMat: THREE.PointsMaterial;
  private readonly emberPoints: THREE.Points;
  private emberAlpha = 0;

  private readonly spanHalf = 38;

  constructor() {
    this.group.name = 'WastelandWeatherSystem';

    // --- 1. Dust Wind Streaks ---
    this.dustPos = new Float32Array(this.dustCount * 6);
    this.dustSpeed = new Float32Array(this.dustCount);
    for (let i = 0; i < this.dustCount; i++) {
      const x = (Math.random() - 0.5) * this.spanHalf * 2;
      const y = 0.6 + Math.random() * 14.5;
      const z = (Math.random() - 0.5) * this.spanHalf * 2;
      this.dustSpeed[i] = 16 + Math.random() * 14;
      const base = i * 6;
      this.dustPos[base] = x;
      this.dustPos[base + 1] = y;
      this.dustPos[base + 2] = z;
      this.dustPos[base + 3] = x - 2.4;
      this.dustPos[base + 4] = y + 0.14;
      this.dustPos[base + 5] = z - 0.85;
    }
    this.dustGeo = new THREE.BufferGeometry();
    this.dustGeo.setAttribute('position', new THREE.BufferAttribute(this.dustPos, 3));
    this.dustMat = new THREE.LineBasicMaterial({
      color: '#e6b07e',
      transparent: true,
      opacity: 0,
      depthWrite: false,
    });
    this.dustLines = new THREE.LineSegments(this.dustGeo, this.dustMat);
    this.dustLines.frustumCulled = false;
    this.dustLines.visible = false;
    this.group.add(this.dustLines);

    // --- 2. Diagonal Cyan-Violet Ion Rain ---
    this.ionPos = new Float32Array(this.ionCount * 6);
    const ionColors = new Float32Array(this.ionCount * 6);
    this.ionSpeed = new Float32Array(this.ionCount);
    const cCyan = new THREE.Color('#38bdf8');
    const cViolet = new THREE.Color('#c084fc');
    const tmpCol = new THREE.Color();

    for (let i = 0; i < this.ionCount; i++) {
      const x = (Math.random() - 0.5) * this.spanHalf * 2;
      const y = Math.random() * 32.0;
      const z = (Math.random() - 0.5) * this.spanHalf * 2;
      this.ionSpeed[i] = 28 + Math.random() * 16;
      const base = i * 6;
      this.ionPos[base] = x;
      this.ionPos[base + 1] = y;
      this.ionPos[base + 2] = z;
      this.ionPos[base + 3] = x + 0.55;
      this.ionPos[base + 4] = y + 2.25;
      this.ionPos[base + 5] = z + 0.25;

      tmpCol.copy(cCyan).lerp(cViolet, Math.random());
      ionColors[base] = tmpCol.r;
      ionColors[base + 1] = tmpCol.g;
      ionColors[base + 2] = tmpCol.b;
      ionColors[base + 3] = tmpCol.r * 0.45;
      ionColors[base + 4] = tmpCol.g * 0.45;
      ionColors[base + 5] = tmpCol.b * 0.55;
    }
    this.ionGeo = new THREE.BufferGeometry();
    this.ionGeo.setAttribute('position', new THREE.BufferAttribute(this.ionPos, 3));
    this.ionGeo.setAttribute('color', new THREE.BufferAttribute(ionColors, 3));
    this.ionMat = new THREE.LineBasicMaterial({
      vertexColors: true,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.ionLines = new THREE.LineSegments(this.ionGeo, this.ionMat);
    this.ionLines.frustumCulled = false;
    this.ionLines.visible = false;
    this.group.add(this.ionLines);

    // --- 3. Rising Crimson Volcanic Ash Embers ---
    this.emberPos = new Float32Array(this.emberCount * 3);
    const emberColors = new Float32Array(this.emberCount * 3);
    this.emberPhase = new Float32Array(this.emberCount);
    const cCrimson = new THREE.Color('#ef4444');
    const cEmberGold = new THREE.Color('#fb923c');

    for (let i = 0; i < this.emberCount; i++) {
      this.emberPos[i * 3] = (Math.random() - 0.5) * this.spanHalf * 2;
      this.emberPos[i * 3 + 1] = 0.4 + Math.random() * 26.0;
      this.emberPos[i * 3 + 2] = (Math.random() - 0.5) * this.spanHalf * 2;
      this.emberPhase[i] = Math.random() * Math.PI * 2;

      tmpCol.copy(cCrimson).lerp(cEmberGold, Math.random() * 0.65);
      emberColors[i * 3] = tmpCol.r;
      emberColors[i * 3 + 1] = tmpCol.g;
      emberColors[i * 3 + 2] = tmpCol.b;
    }
    this.emberGeo = new THREE.BufferGeometry();
    this.emberGeo.setAttribute('position', new THREE.BufferAttribute(this.emberPos, 3));
    this.emberGeo.setAttribute('color', new THREE.BufferAttribute(emberColors, 3));
    this.emberMat = new THREE.PointsMaterial({
      size: 0.72,
      map: getGlowSpriteTexture(),
      vertexColors: true,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.emberPoints = new THREE.Points(this.emberGeo, this.emberMat);
    this.emberPoints.frustumCulled = false;
    this.emberPoints.visible = false;
    this.group.add(this.emberPoints);
  }

  public update(
    dt: number,
    time: number,
    weatherState: WeatherState,
    centerX: number,
    centerZ: number
  ): void {
    const clampedDt = Math.min(0.1, Math.max(0, dt));
    const fadeStep = Math.min(1, clampedDt * 2.2);

    const targetDust = weatherState === 'dust_wind' ? 0.48 : 0;
    const targetIon = weatherState === 'ion_storm' ? 0.78 : 0;
    const targetEmber = weatherState === 'crimson_eclipse' ? 0.92 : 0;

    this.dustAlpha += (targetDust - this.dustAlpha) * fadeStep;
    this.ionAlpha += (targetIon - this.ionAlpha) * fadeStep;
    this.emberAlpha += (targetEmber - this.emberAlpha) * fadeStep;

    // 1. Update Dust Wind Streaks
    this.dustLines.visible = this.dustAlpha > 0.01;
    if (this.dustLines.visible) {
      this.dustMat.opacity = this.dustAlpha;
      const gust = 1 + Math.sin(time * 1.4) * 0.25;
      for (let i = 0; i < this.dustCount; i++) {
        const base = i * 6;
        const spd = this.dustSpeed[i] * gust;
        let x = this.dustPos[base] + spd * clampedDt;
        let y = this.dustPos[base + 1] + Math.sin(time * 2.2 + i) * 0.45 * clampedDt;
        let z = this.dustPos[base + 2] + spd * 0.34 * clampedDt;

        x = wrapRange(x, centerX, this.spanHalf);
        z = wrapRange(z, centerZ, this.spanHalf);
        if (y < 0.5) y = 14.5;
        if (y > 15.5) y = 0.8;

        const len = 1.9 + (spd / 25) * 1.8;
        this.dustPos[base] = x;
        this.dustPos[base + 1] = y;
        this.dustPos[base + 2] = z;
        this.dustPos[base + 3] = x - len;
        this.dustPos[base + 4] = y + 0.12;
        this.dustPos[base + 5] = z - len * 0.34;
      }
      this.dustGeo.attributes.position.needsUpdate = true;
    }

    // 2. Update Diagonal Glowing Ion Rain
    this.ionLines.visible = this.ionAlpha > 0.01;
    if (this.ionLines.visible) {
      this.ionMat.opacity = this.ionAlpha * (0.85 + Math.sin(time * 9.0) * 0.15);
      for (let i = 0; i < this.ionCount; i++) {
        const base = i * 6;
        const spd = this.ionSpeed[i];
        let x = this.ionPos[base] - spd * 0.26 * clampedDt;
        let y = this.ionPos[base + 1] - spd * clampedDt;
        let z = this.ionPos[base + 2] - spd * 0.12 * clampedDt;

        if (y < 0.1) {
          y = 28.0 + Math.random() * 6.0;
          x = centerX + (Math.random() - 0.5) * this.spanHalf * 2;
          z = centerZ + (Math.random() - 0.5) * this.spanHalf * 2;
        } else {
          x = wrapRange(x, centerX, this.spanHalf);
          z = wrapRange(z, centerZ, this.spanHalf);
        }

        this.ionPos[base] = x;
        this.ionPos[base + 1] = y;
        this.ionPos[base + 2] = z;
        this.ionPos[base + 3] = x + 0.58;
        this.ionPos[base + 4] = y + 2.25;
        this.ionPos[base + 5] = z + 0.26;
      }
      this.ionGeo.attributes.position.needsUpdate = true;
    }

    // 3. Update Rising Crimson Volcanic Ash Embers
    this.emberPoints.visible = this.emberAlpha > 0.01;
    if (this.emberPoints.visible) {
      this.emberMat.opacity = this.emberAlpha * (0.82 + Math.sin(time * 5.2) * 0.18);
      for (let i = 0; i < this.emberCount; i++) {
        const idx = i * 3;
        const ph = this.emberPhase[i];
        let x = this.emberPos[idx] + Math.sin(time * 1.8 + ph) * 2.1 * clampedDt;
        let y = this.emberPos[idx + 1] + (2.6 + (i % 5) * 0.65) * clampedDt;
        let z = this.emberPos[idx + 2] + Math.cos(time * 1.5 + ph) * 1.8 * clampedDt;

        if (y > 27.5) {
          y = 0.4 + Math.random() * 2.0;
          x = centerX + (Math.random() - 0.5) * this.spanHalf * 2;
          z = centerZ + (Math.random() - 0.5) * this.spanHalf * 2;
        } else {
          x = wrapRange(x, centerX, this.spanHalf);
          z = wrapRange(z, centerZ, this.spanHalf);
        }

        this.emberPos[idx] = x;
        this.emberPos[idx + 1] = y;
        this.emberPos[idx + 2] = z;
      }
      this.emberGeo.attributes.position.needsUpdate = true;
    }
  }

  public dispose(): void {
    this.dustGeo.dispose();
    this.dustMat.dispose();
    this.ionGeo.dispose();
    this.ionMat.dispose();
    this.emberGeo.dispose();
    this.emberMat.dispose();
  }
}

// ============================================================================
// 8. V8.0 Ancient Star-Vault Monolith (秘境挑战密室)
// ============================================================================

export function createWorldVaultMesh(config: WorldVaultConfig): WorldVaultRig {
  const group = new THREE.Group();
  group.name = `WorldVault_${config.id}`;

  const accentColor = new THREE.Color(config.accentColor || '#c084fc');
  const crimsonColor = new THREE.Color('#f43f5e');
  const violetColor = new THREE.Color('#a855f7');
  const goldColor = new THREE.Color('#facc15');
  const cyanColor = new THREE.Color('#38bdf8');
  const workingPrimary = new THREE.Color();
  const workingSecondary = new THREE.Color();

  // --------------------------------------------------------------------------
  // PBR Materials (Dark Basalt-Slate, Obsidian, Gilded Alloy & Selective HDR)
  // --------------------------------------------------------------------------
  const concretePBR = getConcreteDeckPBR();
  const basaltMat = new THREE.MeshStandardMaterial({
    color: '#2d3442',
    map: concretePBR.map,
    bumpMap: concretePBR.bumpMap,
    bumpScale: 0.065,
    roughnessMap: concretePBR.roughnessMap,
    roughness: 0.88,
    metalness: 0.14,
  });

  const slatePlinthMat = new THREE.MeshStandardMaterial({
    color: '#202633',
    map: concretePBR.map,
    bumpMap: concretePBR.bumpMap,
    bumpScale: 0.05,
    roughnessMap: concretePBR.roughnessMap,
    roughness: 0.78,
    metalness: 0.26,
  });

  const obsidianPBR = getSciFiArmorPBR('#1a202e', config.accentColor || '#c084fc', true);
  const obsidianMat = new THREE.MeshStandardMaterial({
    color: '#343d4f',
    map: obsidianPBR.map,
    bumpMap: obsidianPBR.bumpMap,
    bumpScale: 0.048,
    roughnessMap: obsidianPBR.roughnessMap,
    roughness: 0.34,
    metalness: 0.82,
  });

  const gildedObsidianMat = new THREE.MeshStandardMaterial({
    color: '#c8a35a',
    roughness: 0.26,
    metalness: 0.88,
  });

  // Selective HDR emissive materials (strictly <= 1.35 to avoid blowing out UnrealBloom)
  const runeGlowMat = new THREE.MeshStandardMaterial({
    color: '#f8fafc',
    emissive: accentColor.clone(),
    emissiveIntensity: 1.05,
    roughness: 0.18,
    metalness: 0.22,
  });

  const ringGlowMat = new THREE.MeshStandardMaterial({
    color: '#f8fafc',
    emissive: accentColor.clone(),
    emissiveIntensity: 1.12,
    roughness: 0.16,
    metalness: 0.28,
  });

  const prismMat = new THREE.MeshStandardMaterial({
    color: accentColor.clone().multiplyScalar(0.52),
    emissive: accentColor.clone(),
    emissiveIntensity: 1.08,
    roughness: 0.16,
    metalness: 0.44,
    flatShading: true,
  });

  const petalMat = new THREE.MeshStandardMaterial({
    color: '#252c3c',
    emissive: accentColor.clone(),
    emissiveIntensity: 0.42,
    roughness: 0.28,
    metalness: 0.84,
    flatShading: true,
  });

  // --------------------------------------------------------------------------
  // Heavy Octagonal Dark Basalt-Slate Pedestal Base (radius ~2.4m)
  // --------------------------------------------------------------------------
  const baseSlab = new THREE.Mesh(
    new THREE.CylinderGeometry(2.34, 2.58, 0.56, 8),
    basaltMat
  );
  baseSlab.position.y = 0.28;
  group.add(baseSlab);

  const upperPlinth = new THREE.Mesh(
    new THREE.CylinderGeometry(1.88, 2.18, 0.42, 8),
    slatePlinthMat
  );
  upperPlinth.position.y = 0.76;
  group.add(upperPlinth);

  const altarCollar = new THREE.Mesh(
    new THREE.CylinderGeometry(1.38, 1.56, 0.22, 8),
    obsidianMat
  );
  altarCollar.position.y = 1.06;
  group.add(altarCollar);

  const pedestalRuneRim = new THREE.Mesh(
    new THREE.TorusGeometry(2.02, 0.055, 6, 8),
    runeGlowMat
  );
  pedestalRuneRim.rotation.x = Math.PI / 2;
  pedestalRuneRim.rotation.z = Math.PI / 8;
  pedestalRuneRim.position.y = 0.98;
  group.add(pedestalRuneRim);

  const basinCore = new THREE.Mesh(
    new THREE.CylinderGeometry(0.86, 0.98, 0.12, 8),
    runeGlowMat
  );
  basinCore.position.y = 1.15;
  group.add(basinCore);

  // --------------------------------------------------------------------------
  // 4 Angled Obsidian Obelisk Pillars Curving Inward
  // --------------------------------------------------------------------------
  const footingGeo = new THREE.CylinderGeometry(0.52, 0.72, 0.74, 6);
  const lowerShaftGeo = new THREE.BoxGeometry(0.62, 2.85, 0.58);
  const elbowCollarGeo = new THREE.BoxGeometry(0.74, 0.26, 0.7);
  const upperSpireGeo = new THREE.CylinderGeometry(0.14, 0.39, 2.85, 4);
  upperSpireGeo.rotateY(Math.PI / 4);
  const lowerRuneGeo = new THREE.BoxGeometry(0.1, 2.2, 0.09);
  const upperRuneGeo = new THREE.BoxGeometry(0.08, 2.0, 0.08);
  const finialTipGeo = new THREE.OctahedronGeometry(0.2, 0);

  for (let i = 0; i < 4; i++) {
    const angle = (i / 4) * Math.PI * 2 + Math.PI / 4;
    const pillarHolder = new THREE.Group();
    pillarHolder.rotation.y = angle;

    const footing = new THREE.Mesh(footingGeo, basaltMat);
    footing.position.set(0, 0.37, 2.34);
    pillarHolder.add(footing);

    const lowerShaft = new THREE.Mesh(lowerShaftGeo, obsidianMat);
    lowerShaft.position.set(0, 1.72, 2.02);
    lowerShaft.rotation.x = -0.18;
    pillarHolder.add(lowerShaft);

    const lowerRune = new THREE.Mesh(lowerRuneGeo, runeGlowMat);
    lowerRune.position.set(0, 1.76, 1.73);
    lowerRune.rotation.x = -0.18;
    pillarHolder.add(lowerRune);

    const elbowCollar = new THREE.Mesh(elbowCollarGeo, gildedObsidianMat);
    elbowCollar.position.set(0, 3.04, 1.76);
    elbowCollar.rotation.x = -0.32;
    pillarHolder.add(elbowCollar);

    const upperSpire = new THREE.Mesh(upperSpireGeo, obsidianMat);
    upperSpire.position.set(0, 4.24, 1.24);
    upperSpire.rotation.x = -0.45;
    pillarHolder.add(upperSpire);

    const upperRune = new THREE.Mesh(upperRuneGeo, runeGlowMat);
    upperRune.position.set(0, 4.18, 1.0);
    upperRune.rotation.x = -0.45;
    pillarHolder.add(upperRune);

    const finialTip = new THREE.Mesh(finialTipGeo, runeGlowMat);
    finialTip.position.set(0, 5.56, 0.62);
    pillarHolder.add(finialTip);

    group.add(pillarHolder);
  }

  // --------------------------------------------------------------------------
  // Levitating Central Faceted Star-Vault Prism (OctahedronGeometry(1.15, 0))
  // --------------------------------------------------------------------------
  const prismPivot = new THREE.Group();
  prismPivot.name = 'StarVaultPrismPivot';
  prismPivot.position.y = 3.55;
  group.add(prismPivot);

  const prismGeo = new THREE.OctahedronGeometry(1.15, 0);
  const prismMesh = new THREE.Mesh(prismGeo, prismMat);
  prismMesh.scale.set(0.92, 1.18, 0.92);
  prismPivot.add(prismMesh);

  // 4 Articulated Outer Seal Petals that hug the prism while sealed and bloom open when opened
  const petalGeo = new THREE.OctahedronGeometry(0.46, 0);
  petalGeo.scale(0.65, 1.55, 0.24);
  const petalPivots: THREE.Group[] = [];
  for (let i = 0; i < 4; i++) {
    const pHolder = new THREE.Group();
    pHolder.rotation.y = (i / 4) * Math.PI * 2;
    const petal = new THREE.Mesh(petalGeo, petalMat);
    petal.position.set(0, 0, 1.05);
    pHolder.add(petal);
    prismPivot.add(pHolder);
    petalPivots.push(pHolder);
  }

  // --------------------------------------------------------------------------
  // 2 Counter-Rotating Tilted Seal Rings (TorusGeometry) Orbiting the Prism
  // --------------------------------------------------------------------------
  const ringOrbitPivot = new THREE.Group();
  ringOrbitPivot.name = 'StarVaultSealRings';
  ringOrbitPivot.position.y = 3.55;
  group.add(ringOrbitPivot);

  const outerRingTilt = new THREE.Group();
  outerRingTilt.rotation.set(0.48, 0, 0.24);
  ringOrbitPivot.add(outerRingTilt);

  const outerSealRing = new THREE.Mesh(
    new THREE.TorusGeometry(1.9, 0.075, 10, 48),
    gildedObsidianMat
  );
  outerRingTilt.add(outerSealRing);

  const ringNodeGeo = new THREE.OctahedronGeometry(0.14, 0);
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2;
    const node = new THREE.Mesh(ringNodeGeo, runeGlowMat);
    node.position.set(Math.cos(a) * 1.9, Math.sin(a) * 1.9, 0);
    outerSealRing.add(node);
  }

  const innerRingTilt = new THREE.Group();
  innerRingTilt.rotation.set(-0.56, 0, -0.34);
  ringOrbitPivot.add(innerRingTilt);

  const innerSealRing = new THREE.Mesh(
    new THREE.TorusGeometry(1.52, 0.052, 8, 40),
    ringGlowMat
  );
  innerRingTilt.add(innerSealRing);

  // Enable shadows on opaque structural parts before adding additive holograms, sprites & sky beams
  enableShadows(group, true, true);

  // Subtle crystalline facet edge wireframe around the prism
  const prismEdgeMat = new THREE.LineBasicMaterial({
    color: accentColor.clone(),
    transparent: true,
    opacity: 0.55,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const prismWireframe = new THREE.LineSegments(
    new THREE.EdgesGeometry(prismGeo),
    prismEdgeMat
  );
  prismWireframe.scale.set(0.95, 1.21, 0.95);
  prismPivot.add(prismWireframe);

  // Translucent Combat-Seal / Golden-Aura Holographic Shell around the prism
  const prismAuraMat = createHoloShieldMaterial(config.accentColor || '#c084fc', 0.0);
  prismAuraMat.uniforms.uHexScale.value = 7.5;
  const prismAuraShell = new THREE.Mesh(
    new THREE.OctahedronGeometry(1.52, 0),
    prismAuraMat
  );
  prismAuraShell.scale.set(0.96, 1.2, 0.96);
  prismAuraShell.castShadow = false;
  prismAuraShell.receiveShadow = false;
  prismAuraShell.visible = false;
  prismPivot.add(prismAuraShell);

  // Soft radiant halo sprite behind the prism
  const haloSpriteMat = new THREE.SpriteMaterial({
    map: getGlowSpriteTexture(),
    color: accentColor.clone(),
    transparent: true,
    opacity: 0.36,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const haloSprite = new THREE.Sprite(haloSpriteMat);
  haloSprite.scale.set(3.4, 3.4, 1);
  prismPivot.add(haloSprite);

  // --------------------------------------------------------------------------
  // Ground 5.8m Holographic Activation Ring + Inner Radial Progress Ring
  // --------------------------------------------------------------------------
  const outerRingDecalMat = new THREE.MeshBasicMaterial({
    map: getRingDecalTexture(),
    color: accentColor.clone(),
    transparent: true,
    opacity: 0.52,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const outerRingDecalGeo = new THREE.PlaneGeometry(11.6, 11.6);
  outerRingDecalGeo.rotateX(-Math.PI / 2);
  const outerRingDecal = new THREE.Mesh(outerRingDecalGeo, outerRingDecalMat);
  outerRingDecal.position.y = 0.07;
  outerRingDecal.castShadow = false;
  outerRingDecal.receiveShadow = false;
  group.add(outerRingDecal);

  const outerPerimeterMat = new THREE.MeshBasicMaterial({
    color: accentColor.clone(),
    transparent: true,
    opacity: 0.72,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const outerPerimeterRing = new THREE.Mesh(
    new THREE.TorusGeometry(5.8, 0.055, 8, 64),
    outerPerimeterMat
  );
  outerPerimeterRing.rotation.x = Math.PI / 2;
  outerPerimeterRing.position.y = 0.09;
  outerPerimeterRing.castShadow = false;
  outerPerimeterRing.receiveShadow = false;
  group.add(outerPerimeterRing);

  // Inner radial progress sweep shader (0..1 clockwise fill)
  const progressSweepMat = new THREE.ShaderMaterial({
    uniforms: {
      uProgress: { value: 0 },
      uTime: { value: 0 },
      uColor: { value: accentColor.clone() },
      uBoost: { value: 0 },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uProgress;
      uniform float uTime;
      uniform vec3 uColor;
      uniform float uBoost;
      varying vec2 vUv;

      void main() {
        vec2 p = vUv * 2.0 - 1.0;
        float r = length(p);
        float ringMask = smoothstep(0.76, 0.80, r) * (1.0 - smoothstep(0.92, 0.96, r));
        if (ringMask < 0.01) discard;

        float ang = fract(atan(p.x, -p.y) / 6.2831853 + 1.0);
        float fill = step(ang, clamp(uProgress, 0.0, 1.0));
        float pulse = 0.86 + 0.14 * sin(uTime * 5.2);
        float alpha = ringMask * mix(0.16, 0.88 * pulse, fill);
        vec3 col = mix(uColor * 0.48, uColor * (1.18 + uBoost * 0.22), fill);
        gl_FragColor = vec4(col * alpha, alpha);
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });

  const progressSweepGeo = new THREE.PlaneGeometry(10.6, 10.6);
  progressSweepGeo.rotateX(-Math.PI / 2);
  const progressSweepMesh = new THREE.Mesh(progressSweepGeo, progressSweepMat);
  progressSweepMesh.position.y = 0.11;
  progressSweepMesh.castShadow = false;
  progressSweepMesh.receiveShadow = false;
  group.add(progressSweepMesh);

  // Inner expanding scale progress ring (scales smoothly from pedestal edge to outer perimeter)
  const scaleProgressMat = new THREE.MeshBasicMaterial({
    color: accentColor.clone(),
    transparent: true,
    opacity: 0.28,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const scaleProgressGeo = new THREE.RingGeometry(4.85, 5.18, 64);
  scaleProgressGeo.rotateX(-Math.PI / 2);
  const scaleProgressMesh = new THREE.Mesh(scaleProgressGeo, scaleProgressMat);
  scaleProgressMesh.position.y = 0.12;
  scaleProgressMesh.scale.setScalar(0.48);
  scaleProgressMesh.castShadow = false;
  scaleProgressMesh.receiveShadow = false;
  group.add(scaleProgressMesh);

  // --------------------------------------------------------------------------
  // Vertical Sky Light Pillar (Dual Volumetric Outer + Core Column)
  // --------------------------------------------------------------------------
  const outerBeamMat = createVolumetricBeamMaterial(config.accentColor || '#c084fc', 0.0);
  const outerBeamMesh = new THREE.Mesh(
    new THREE.CylinderGeometry(1.18, 0.64, 42.0, 20, 1, true),
    outerBeamMat
  );
  outerBeamMesh.position.y = 23.4;
  outerBeamMesh.castShadow = false;
  outerBeamMesh.receiveShadow = false;
  outerBeamMesh.frustumCulled = false;
  outerBeamMesh.visible = false;
  group.add(outerBeamMesh);

  const innerBeamMat = createVolumetricBeamMaterial('#38bdf8', 0.0);
  const innerBeamMesh = new THREE.Mesh(
    new THREE.CylinderGeometry(0.42, 0.24, 42.0, 14, 1, true),
    innerBeamMat
  );
  innerBeamMesh.position.y = 23.4;
  innerBeamMesh.castShadow = false;
  innerBeamMesh.receiveShadow = false;
  innerBeamMesh.frustumCulled = false;
  innerBeamMesh.visible = false;
  group.add(innerBeamMesh);

  // Batch static articulated pillars, pedestal & rune trims of the Star-Vault
  mergeStaticMeshesInGroup(group, {
    skip: [
      prismPivot,
      ringOrbitPivot,
      outerRingDecal,
      scaleProgressMesh,
      outerBeamMesh,
      innerBeamMesh,
    ],
  });

  // --------------------------------------------------------------------------
  // Animation & State Transition Accumulators
  // --------------------------------------------------------------------------
  let smoothProgress = 0;
  let currentPrismY = 3.55;
  let currentRingScale = 1.0;
  let currentPetalOpen = 0.0;
  let outerBeamOpacity = 0.0;
  let innerBeamOpacity = 0.0;
  let auraOpacity = 0.0;
  let openedElapsed = 0.0;

  const update = (
    time: number,
    dt: number,
    state: WorldVaultState,
    activationProgress: number
  ): void => {
    const safeDt = Math.min(0.1, Math.max(0, dt));
    const lerpRate = 1 - Math.exp(-6.5 * safeDt);
    const clampedProg = Math.max(0, Math.min(1, activationProgress));

    if (state === 'opened') {
      openedElapsed += safeDt;
    } else {
      openedElapsed = 0;
    }

    const targetProg = state === 'sealed' ? clampedProg : 1.0;
    smoothProgress += (targetProg - smoothProgress) * (1 - Math.exp(-10.0 * safeDt));

    // Resolve state colors & animation parameters
    let targetPrismY = 3.55;
    let targetRingScale = 1.0;
    let targetPetalOpen = 0.0;
    let outerSpinSpeed = 0.42;
    let innerSpinSpeed = -0.58;
    let prismSpinSpeed = 0.48;
    let targetOuterBeam = 0.0;
    let targetInnerBeam = 0.0;
    let targetAuraOpacity = 0.0;
    let prismEmissive = 0.98;
    let runeEmissive = 0.95;

    if (state === 'sealed') {
      const bob = Math.sin(time * 2.0) * 0.18;
      targetPrismY = 3.55 + bob + smoothProgress * 0.24;
      targetRingScale = 1.0 + smoothProgress * 0.04;
      targetPetalOpen = smoothProgress * 0.14;
      outerSpinSpeed = 0.42 + smoothProgress * 0.95;
      innerSpinSpeed = -(0.58 + smoothProgress * 1.15);
      prismSpinSpeed = 0.48 + smoothProgress * 1.05;

      workingPrimary.copy(accentColor);
      workingSecondary.copy(accentColor);

      const pulse = Math.sin(time * 2.6) * 0.12;
      prismEmissive = Math.min(1.32, 0.95 + smoothProgress * 0.25 + pulse);
      runeEmissive = Math.min(1.28, 0.85 + smoothProgress * 0.3 + pulse);
      targetAuraOpacity = smoothProgress > 0.04 ? smoothProgress * 0.24 : 0.0;
      targetOuterBeam = 0.0;
      targetInnerBeam = 0.0;
    } else if (state === 'awakened') {
      const fastPulse = 0.5 + 0.5 * Math.sin(time * 5.6);
      targetPrismY = 3.92 + Math.sin(time * 5.2) * 0.12;
      targetRingScale = 1.04 + fastPulse * 0.05;
      targetPetalOpen = 0.28 + fastPulse * 0.08;
      outerSpinSpeed = 2.65;
      innerSpinSpeed = -3.35;
      prismSpinSpeed = 2.45;

      // Pulsing crimson-violet combat seal aura
      workingPrimary.copy(crimsonColor).lerp(violetColor, fastPulse);
      workingSecondary.copy(violetColor).lerp(crimsonColor, fastPulse);

      prismEmissive = 1.12 + fastPulse * 0.22; // <= 1.34
      runeEmissive = 1.06 + fastPulse * 0.26; // <= 1.32
      targetAuraOpacity = 0.42 + fastPulse * 0.22;
      targetOuterBeam = 0.46 + fastPulse * 0.16;
      targetInnerBeam = 0.34 + fastPulse * 0.14;
    } else {
      // 'opened': prism rises higher, opens into glowing golden aura, bright victory pillar fades gently to serene glow
      const victoryDecay = Math.exp(-openedElapsed * 0.48);
      const sereneWave = 0.5 + 0.5 * Math.sin(time * 1.9);

      targetPrismY = 5.05 + Math.sin(time * 1.8) * 0.16;
      targetRingScale = 1.16;
      targetPetalOpen = 1.0;
      outerSpinSpeed = 0.92;
      innerSpinSpeed = -1.16;
      prismSpinSpeed = 0.85;

      // Radiant golden-cyan beacon colors
      workingPrimary.copy(goldColor);
      workingSecondary.copy(cyanColor);

      prismEmissive = 1.16 + sereneWave * 0.14 + victoryDecay * 0.05; // <= 1.35
      runeEmissive = 1.08 + sereneWave * 0.14 + victoryDecay * 0.08; // <= 1.30
      targetAuraOpacity = 0.32 + sereneWave * 0.12 + victoryDecay * 0.2;
      targetOuterBeam = 0.26 + victoryDecay * 0.62;
      targetInnerBeam = 0.2 + victoryDecay * 0.56;
    }

    // Smoothly apply prism elevation, rotation & lotus-petal opening
    currentPrismY += (targetPrismY - currentPrismY) * lerpRate;
    currentRingScale += (targetRingScale - currentRingScale) * lerpRate;
    currentPetalOpen += (targetPetalOpen - currentPetalOpen) * lerpRate;

    prismPivot.position.y = currentPrismY;
    prismMesh.rotation.y += safeDt * prismSpinSpeed;
    prismWireframe.rotation.y = prismMesh.rotation.y;
    prismMesh.rotation.z =
      state === 'awakened' ? Math.sin(time * 6.5) * 0.08 : Math.sin(time * 1.4) * 0.03;
    prismWireframe.rotation.z = prismMesh.rotation.z;

    for (let i = 0; i < petalPivots.length; i++) {
      const pHolder = petalPivots[i];
      pHolder.rotation.y = (i / 4) * Math.PI * 2 + time * (state === 'awakened' ? -1.4 : 0.35);
      const petal = pHolder.children[0] as THREE.Mesh;
      petal.position.z = 1.04 + currentPetalOpen * 0.72;
      petal.position.y = currentPetalOpen * 0.16;
      petal.rotation.x = currentPetalOpen * 0.62;
    }

    // Apply counter-rotating tilted seal rings
    ringOrbitPivot.position.y = currentPrismY;
    ringOrbitPivot.scale.setScalar(currentRingScale);
    outerSealRing.rotation.z += safeDt * outerSpinSpeed;
    innerSealRing.rotation.z += safeDt * innerSpinSpeed;
    outerRingTilt.rotation.y += safeDt * (state === 'awakened' ? 0.95 : 0.22);
    innerRingTilt.rotation.y -= safeDt * (state === 'awakened' ? 1.15 : 0.28);

    // Update selective HDR emissive colors (strictly <= 1.35)
    prismMat.emissive.copy(workingPrimary);
    prismMat.emissiveIntensity = Math.min(1.35, prismEmissive);
    prismMat.color.copy(workingPrimary).multiplyScalar(state === 'opened' ? 0.68 : 0.5);

    petalMat.emissive.copy(workingPrimary);
    petalMat.emissiveIntensity = state === 'opened' ? 0.82 : state === 'awakened' ? 0.68 : 0.38;

    runeGlowMat.emissive.copy(workingPrimary);
    runeGlowMat.emissiveIntensity = Math.min(1.35, runeEmissive);

    ringGlowMat.emissive.copy(state === 'sealed' ? accentColor : workingSecondary);
    ringGlowMat.emissiveIntensity = Math.min(1.35, runeEmissive + 0.04);

    prismEdgeMat.color.copy(workingPrimary);
    prismEdgeMat.opacity = state === 'sealed' ? 0.48 : 0.76;

    // Holographic prism aura shell & soft sprite halo
    auraOpacity += (targetAuraOpacity - auraOpacity) * lerpRate;
    prismAuraShell.visible = auraOpacity > 0.01;
    if (prismAuraShell.visible) {
      prismAuraMat.uniforms.uTime.value = time * (state === 'awakened' ? 1.7 : 1.0);
      prismAuraMat.uniforms.uOpacity.value = auraOpacity;
      (prismAuraMat.uniforms.uColor.value as THREE.Color).copy(workingPrimary);
      prismAuraShell.rotation.y = -prismMesh.rotation.y * 0.7;
      const auraScale = state === 'opened' ? 1.24 : 1.02 + Math.sin(time * 5.2) * 0.04;
      prismAuraShell.scale.set(0.96 * auraScale, 1.2 * auraScale, 0.96 * auraScale);
    }

    haloSpriteMat.color.copy(workingPrimary);
    const haloScale =
      state === 'opened'
        ? 4.9 + Math.sin(time * 2.0) * 0.32
        : state === 'awakened'
          ? 4.1 + Math.sin(time * 5.6) * 0.38
          : 3.1 + smoothProgress * 0.75;
    haloSprite.scale.set(haloScale, haloScale, 1);
    haloSpriteMat.opacity =
      state === 'opened'
        ? 0.52
        : state === 'awakened'
          ? 0.46 + Math.sin(time * 5.6) * 0.1
          : 0.28 + smoothProgress * 0.18;

    // Ground 5.8m holographic activation ring & inner radial progress ring
    outerRingDecal.rotation.z = time * (state === 'awakened' ? 0.85 : 0.22);
    outerRingDecalMat.color.copy(workingPrimary);
    outerRingDecalMat.opacity =
      state === 'opened'
        ? 0.34
        : state === 'awakened'
          ? 0.62 + Math.sin(time * 5.6) * 0.14
          : 0.46 + Math.sin(time * 2.4) * 0.08 + smoothProgress * 0.14;

    outerPerimeterMat.color.copy(workingPrimary);
    outerPerimeterMat.opacity =
      state === 'opened' ? 0.42 : state === 'awakened' ? 0.85 : 0.64 + smoothProgress * 0.18;

    progressSweepMat.uniforms.uProgress.value = smoothProgress;
    progressSweepMat.uniforms.uTime.value = time;
    progressSweepMat.uniforms.uBoost.value = state === 'sealed' ? 0 : 1;
    (progressSweepMat.uniforms.uColor.value as THREE.Color).copy(workingPrimary);

    // Smoothly scale inner radial progress ring with activationProgress
    const scaleFactor = 0.46 + smoothProgress * 0.54;
    scaleProgressMesh.scale.setScalar(scaleFactor);
    scaleProgressMat.color.copy(state === 'opened' ? cyanColor : workingPrimary);
    scaleProgressMat.opacity =
      state === 'opened'
        ? 0.24
        : state === 'awakened'
          ? 0.52 + Math.sin(time * 6.0) * 0.14
          : 0.16 + smoothProgress * 0.58;

    // Vertical sky light pillar (hidden while sealed, crimson-violet while awakened, golden-cyan when opened)
    const beamRate = 1 - Math.exp(-5.0 * safeDt);
    outerBeamOpacity += (targetOuterBeam - outerBeamOpacity) * beamRate;
    innerBeamOpacity += (targetInnerBeam - innerBeamOpacity) * beamRate;

    outerBeamMesh.visible = outerBeamOpacity > 0.008;
    if (outerBeamMesh.visible) {
      outerBeamMat.uniforms.uTime.value = time * (state === 'awakened' ? 1.65 : 1.0);
      outerBeamMat.uniforms.uOpacity.value = outerBeamOpacity;
      (outerBeamMat.uniforms.uColor.value as THREE.Color).copy(workingPrimary);
    }

    innerBeamMesh.visible = innerBeamOpacity > 0.008;
    if (innerBeamMesh.visible) {
      innerBeamMat.uniforms.uTime.value = time * (state === 'awakened' ? 2.1 : 1.25);
      innerBeamMat.uniforms.uOpacity.value = innerBeamOpacity;
      (innerBeamMat.uniforms.uColor.value as THREE.Color).copy(workingSecondary);
    }
  };

  const dispose = (): void => {
    disposeObjectSubtree(group);
  };

  return { group, update, dispose };
}

