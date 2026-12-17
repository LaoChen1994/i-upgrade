// ============================================================================
// LAST BEACON: ASHES OF TERRA (《最后信标：地球余烬》)
// Heroic 3D Rigs: Monumental Ark Beacon Spire & Dynamic Live-Morphing Mechs
// 100% Procedural PBR + Custom GLSL Shaders (Zero External Assets)
// ============================================================================

import * as THREE from 'three';
import {
  EQUIPMENT,
  MECHS,
  type GearId,
  type GearSlot,
  type GearVisualStyle,
  type MechId,
} from '../data';
import { mergeStaticMeshesInGroup } from './meshBatcher';
import {
  type ArkBeaconRig,
  type FlashableMatEntry,
  type SurvivorRig,
  WHITE_COLOR,
  enableShadows,
  registerFlashable,
} from './rigTypes';
import {
  createEnergyCoreMaterial,
  createHoloShieldMaterial,
  createTacticalAuraMaterial,
  createVolumetricBeamMaterial,
} from './shaders';
import {
  getConcreteDeckPBR,
  getGlowSpriteTexture,
  getSciFiArmorPBR,
} from './textures';

// ============================================================================
// Helper: Build Beveled Extruded Silhouette Geometry
// ============================================================================

function createBeveledExtrude(
  points: Array<[number, number]>,
  depth: number,
  bevelSize = 0.04,
  bevelThickness = 0.04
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
// 1. Monumental Outpost Dawn Ark Beacon Citadel Spire (Height ~13m)
// ============================================================================

export function createArkBeaconMesh(): ArkBeaconRig {
  const group = new THREE.Group();
  group.name = 'ArkBeacon_CitadelSpire';

  const concretePBR = getConcreteDeckPBR();
  const darkArmorPBR = getSciFiArmorPBR('#2a3444', '#38bdf8', true);
  const whiteArmorPBR = getSciFiArmorPBR('#dce6f2', '#38bdf8', false);

  const concreteMat = new THREE.MeshStandardMaterial({
    color: '#9aa5b1',
    map: concretePBR.map,
    bumpMap: concretePBR.bumpMap,
    bumpScale: 0.06,
    roughnessMap: concretePBR.roughnessMap,
    roughness: 0.92,
    metalness: 0.08,
  });

  const darkAlloyMat = new THREE.MeshStandardMaterial({
    color: '#cdd8e6',
    map: darkArmorPBR.map,
    bumpMap: darkArmorPBR.bumpMap,
    bumpScale: 0.045,
    roughnessMap: darkArmorPBR.roughnessMap,
    roughness: 0.36,
    metalness: 0.78,
  });

  const whiteArkMat = new THREE.MeshStandardMaterial({
    color: '#eef4fa',
    map: whiteArmorPBR.map,
    bumpMap: whiteArmorPBR.bumpMap,
    bumpScale: 0.035,
    roughnessMap: whiteArmorPBR.roughnessMap,
    roughness: 0.28,
    metalness: 0.65,
  });

  const brassTurbineMat = new THREE.MeshStandardMaterial({
    color: '#d8a556',
    roughness: 0.24,
    metalness: 0.86,
  });

  const titaniumTrimMat = new THREE.MeshStandardMaterial({
    color: '#64748b',
    roughness: 0.28,
    metalness: 0.84,
  });

  const containmentGlassMat = new THREE.MeshPhysicalMaterial({
    color: '#bae6fd',
    emissive: '#0c4a6e',
    emissiveIntensity: 0.35,
    roughness: 0.08,
    metalness: 0.1,
    transparent: true,
    opacity: 0.24,
    clearcoat: 1.0,
    clearcoatRoughness: 0.08,
    depthWrite: false,
    side: THREE.DoubleSide,
  });

  const conduitGlowMat = new THREE.MeshStandardMaterial({
    color: '#bae6fd',
    emissive: '#38bdf8',
    emissiveIntensity: 1.9,
    roughness: 0.14,
    metalness: 0.15,
  });

  const crownAccentMat = new THREE.MeshStandardMaterial({
    color: '#e0f2fe',
    emissive: '#22d3ee',
    emissiveIntensity: 2.1,
    roughness: 0.12,
    metalness: 0.2,
  });

  // --------------------------------------------------------------------------
  // A. Stepped Reinforced Octagonal Concrete + Gunmetal Foundation (~4.5m base)
  // --------------------------------------------------------------------------
  const foundationTier1 = new THREE.Mesh(
    new THREE.CylinderGeometry(4.05, 4.5, 0.72, 8),
    concreteMat
  );
  foundationTier1.position.y = 0.36;
  group.add(foundationTier1);

  const foundationTrimRing = new THREE.Mesh(
    new THREE.CylinderGeometry(3.85, 4.02, 0.24, 8),
    darkAlloyMat
  );
  foundationTrimRing.position.y = 0.84;
  group.add(foundationTrimRing);

  const foundationTier2 = new THREE.Mesh(
    new THREE.CylinderGeometry(3.05, 3.55, 0.68, 8),
    darkAlloyMat
  );
  foundationTier2.position.y = 1.28;
  group.add(foundationTier2);

  const foundationTier3 = new THREE.Mesh(
    new THREE.CylinderGeometry(2.25, 2.72, 0.75, 8),
    whiteArkMat
  );
  foundationTier3.position.y = 1.95;
  group.add(foundationTier3);

  // 8 bolted anchor lugs around concrete apron
  for (let i = 0; i < 8; i++) {
    const angle = (i / 8) * Math.PI * 2 + Math.PI / 8;
    const lug = new THREE.Mesh(
      new THREE.CylinderGeometry(0.28, 0.36, 0.56, 6),
      titaniumTrimMat
    );
    lug.position.set(Math.cos(angle) * 4.05, 0.42, Math.sin(angle) * 4.05);
    group.add(lug);
  }

  // 4 recessed glowing cyan power conduit channels radiating out along the base
  for (let i = 0; i < 4; i++) {
    const angle = (i / 4) * Math.PI * 2;
    const channelGroup = new THREE.Group();
    channelGroup.rotation.y = angle;

    // Outer gunmetal armored channel rails flanking the recessed glow trough
    for (const side of [-0.36, 0.36]) {
      const rail = new THREE.Mesh(
        createBeveledExtrude(
          [
            [-0.12, 0],
            [0.12, 0],
            [0.1, 0.38],
            [-0.1, 0.38],
          ],
          2.65,
          0.025,
          0.025
        ),
        darkAlloyMat
      );
      rail.position.set(side, 0.54, 2.85);
      rail.rotation.x = 0.22;
      channelGroup.add(rail);
    }

    // Glowing plasma power bar nested inside the recessed channel
    const glowBar = new THREE.Mesh(
      new THREE.BoxGeometry(0.32, 0.14, 2.65),
      conduitGlowMat
    );
    glowBar.position.set(0, 0.62, 2.85);
    glowBar.rotation.x = 0.22;
    channelGroup.add(glowBar);

    // Terminal capacitor junction pod at outer edge of foundation
    const terminalPod = new THREE.Mesh(
      new THREE.CylinderGeometry(0.38, 0.48, 0.62, 6),
      darkAlloyMat
    );
    terminalPod.position.set(0, 0.36, 4.18);
    channelGroup.add(terminalPod);

    const terminalCap = new THREE.Mesh(
      new THREE.CylinderGeometry(0.22, 0.26, 0.16, 6),
      conduitGlowMat
    );
    terminalCap.position.set(0, 0.72, 4.18);
    channelGroup.add(terminalCap);

    group.add(channelGroup);
  }

  // --------------------------------------------------------------------------
  // B. Central Containment Column, Counter-Rotating Turbines & Plasma Core
  // --------------------------------------------------------------------------
  const latheEmitterPts = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(1.85, 0.0),
    new THREE.Vector2(1.68, 0.45),
    new THREE.Vector2(1.26, 0.78),
    new THREE.Vector2(1.38, 1.05),
    new THREE.Vector2(1.05, 1.18),
    new THREE.Vector2(0.75, 0.95),
  ];
  const lowerEmitter = new THREE.Mesh(
    new THREE.LatheGeometry(latheEmitterPts, 16),
    darkAlloyMat
  );
  lowerEmitter.position.y = 2.28;
  group.add(lowerEmitter);

  const upperCollector = new THREE.Mesh(
    new THREE.LatheGeometry(latheEmitterPts, 16),
    darkAlloyMat
  );
  upperCollector.position.y = 10.35;
  upperCollector.rotation.x = Math.PI;
  group.add(upperCollector);

  // Translucent glossy containment cylinder
  const containmentGlass = new THREE.Mesh(
    new THREE.CylinderGeometry(1.16, 1.24, 6.25, 24, 1, true),
    containmentGlassMat
  );
  containmentGlass.position.y = 6.32;
  group.add(containmentGlass);

  // 3 luminous containment compression rings around the glass tube
  for (const ry of [4.1, 6.32, 8.55]) {
    const frameRing = new THREE.Mesh(
      new THREE.TorusGeometry(1.28, 0.085, 10, 28),
      titaniumTrimMat
    );
    frameRing.rotation.x = Math.PI / 2;
    frameRing.position.y = ry;
    group.add(frameRing);

    const energyRing = new THREE.Mesh(
      new THREE.TorusGeometry(1.21, 0.045, 8, 28),
      conduitGlowMat
    );
    energyRing.rotation.x = Math.PI / 2;
    energyRing.position.y = ry;
    group.add(energyRing);
  }

  // Counter-rotating brass/titanium turbine rings inside the containment chamber
  const buildTurbineWheel = (radius: number, bladeCount: number): THREE.Group => {
    const wheel = new THREE.Group();
    const outerRim = new THREE.Mesh(
      new THREE.TorusGeometry(radius, 0.075, 8, 24),
      brassTurbineMat
    );
    outerRim.rotation.x = Math.PI / 2;
    wheel.add(outerRim);

    const innerRim = new THREE.Mesh(
      new THREE.TorusGeometry(radius * 0.56, 0.05, 8, 20),
      titaniumTrimMat
    );
    innerRim.rotation.x = Math.PI / 2;
    wheel.add(innerRim);

    for (let i = 0; i < bladeCount; i++) {
      const a = (i / bladeCount) * Math.PI * 2;
      const blade = new THREE.Mesh(
        new THREE.BoxGeometry(0.11, 0.24, radius * 0.44),
        brassTurbineMat
      );
      blade.position.set(
        Math.sin(a) * radius * 0.78,
        0,
        Math.cos(a) * radius * 0.78
      );
      blade.rotation.y = a;
      blade.rotation.z = 0.42;
      wheel.add(blade);
    }
    return wheel;
  };

  const turbineLower = buildTurbineWheel(1.02, 8);
  turbineLower.position.y = 4.65;
  group.add(turbineLower);

  const turbineUpper = buildTurbineWheel(0.98, 8);
  turbineUpper.position.y = 8.05;
  group.add(turbineUpper);

  // Blazing Plasma Star Core (Custom GLSL Energy Core Shader + Bloom Sprite Halo)
  const coreGroup = new THREE.Group();
  coreGroup.position.y = 6.32;
  group.add(coreGroup);

  const energyCoreMat = createEnergyCoreMaterial('#e0f2fe', '#0284c7');
  energyCoreMat.uniforms.uIntensity.value = 1.9;

  const coreStar = new THREE.Mesh(
    new THREE.IcosahedronGeometry(0.84, 2),
    energyCoreMat
  );
  coreStar.scale.set(0.96, 1.38, 0.96);
  coreGroup.add(coreStar);

  // Sculpted orbital focus shards framing the star core
  const coreCageGroup = new THREE.Group();
  coreGroup.add(coreCageGroup);
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2;
    const shard = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.18, 0),
      crownAccentMat
    );
    shard.scale.set(0.55, 2.2, 0.55);
    shard.position.set(Math.cos(a) * 1.0, 0, Math.sin(a) * 1.0);
    coreCageGroup.add(shard);
  }

  const coreHaloMat = new THREE.SpriteMaterial({
    map: getGlowSpriteTexture(),
    color: '#38bdf8',
    transparent: true,
    opacity: 0.82,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const coreHalo = new THREE.Sprite(coreHaloMat);
  coreHalo.scale.set(7.2, 7.2, 1);
  coreGroup.add(coreHalo);

  // --------------------------------------------------------------------------
  // C. 4 Sweeping Curved Armored Buttress Pylons
  // --------------------------------------------------------------------------
  // Extruded curved buttress rib profile in local (Z=radius, Y=height) plane
  const buttressShape = new THREE.Shape();
  buttressShape.moveTo(1.72, 1.15);
  buttressShape.lineTo(3.55, 1.15);
  buttressShape.quadraticCurveTo(3.15, 4.6, 2.15, 7.8);
  buttressShape.quadraticCurveTo(1.75, 9.5, 2.48, 11.25);
  buttressShape.lineTo(1.88, 11.55);
  buttressShape.quadraticCurveTo(1.32, 9.55, 1.48, 7.45);
  buttressShape.quadraticCurveTo(1.62, 4.45, 1.72, 1.15);

  const buttressGeo = new THREE.ExtrudeGeometry(buttressShape, {
    depth: 0.62,
    bevelEnabled: true,
    bevelSegments: 2,
    steps: 1,
    bevelSize: 0.08,
    bevelThickness: 0.08,
  });
  buttressGeo.translate(0, 0, -0.31);
  // Rotate so profile extends outward along +Z and rises along +Y
  buttressGeo.rotateY(-Math.PI / 2);

  // Inner glowing energy spline following the buttress curvature
  const splineCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 1.75, 2.25),
    new THREE.Vector3(0, 4.6, 1.88),
    new THREE.Vector3(0, 7.6, 1.65),
    new THREE.Vector3(0, 10.65, 2.02),
  ]);
  const conduitTubeGeo = new THREE.TubeGeometry(splineCurve, 18, 0.095, 6, false);

  for (let i = 0; i < 4; i++) {
    const angle = (i / 4) * Math.PI * 2 + Math.PI / 4;
    const pylonGroup = new THREE.Group();
    pylonGroup.rotation.y = angle;

    const mainFin = new THREE.Mesh(buttressGeo, whiteArkMat);
    pylonGroup.add(mainFin);

    // Armored dark-steel lower knee clamp
    const kneeClamp = new THREE.Mesh(
      createBeveledExtrude(
        [
          [-0.5, 0],
          [0.5, 0],
          [0.42, 1.75],
          [-0.42, 1.75],
        ],
        1.15,
        0.05,
        0.05
      ),
      darkAlloyMat
    );
    kneeClamp.position.set(0, 1.35, 2.85);
    kneeClamp.rotation.x = -0.26;
    pylonGroup.add(kneeClamp);

    // Upper shoulder winglet bracket
    const shoulderPlate = new THREE.Mesh(
      new THREE.CylinderGeometry(0.24, 0.42, 1.9, 6),
      darkAlloyMat
    );
    shoulderPlate.position.set(0, 8.95, 2.02);
    shoulderPlate.rotation.x = 0.24;
    pylonGroup.add(shoulderPlate);

    // Glowing inner plasma spine
    const energySpine = new THREE.Mesh(conduitTubeGeo, conduitGlowMat);
    pylonGroup.add(energySpine);

    // Crown antenna mast at pylon apex
    const antenna = new THREE.Mesh(
      new THREE.CylinderGeometry(0.045, 0.11, 1.65, 6),
      titaniumTrimMat
    );
    antenna.position.set(0, 12.15, 2.2);
    antenna.rotation.x = 0.08;
    pylonGroup.add(antenna);

    const antennaTip = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.18, 0),
      crownAccentMat
    );
    antennaTip.position.set(0, 13.02, 2.28);
    pylonGroup.add(antennaTip);

    group.add(pylonGroup);
  }

  // --------------------------------------------------------------------------
  // D. Upper Segmented Telemetry Crown + 2 Counter-Rotating Gimbal Gyro Rings
  // --------------------------------------------------------------------------
  const crownCollar = new THREE.Mesh(
    new THREE.CylinderGeometry(1.52, 1.72, 0.72, 8),
    darkAlloyMat
  );
  crownCollar.position.y = 10.6;
  group.add(crownCollar);

  const crownFocusRing = new THREE.Mesh(
    new THREE.TorusGeometry(1.48, 0.14, 10, 24),
    whiteArkMat
  );
  crownFocusRing.rotation.x = Math.PI / 2;
  crownFocusRing.position.y = 11.15;
  group.add(crownFocusRing);

  const crownGlowRing = new THREE.Mesh(
    new THREE.TorusGeometry(1.32, 0.065, 8, 24),
    crownAccentMat
  );
  crownGlowRing.rotation.x = Math.PI / 2;
  crownGlowRing.position.y = 11.18;
  group.add(crownGlowRing);

  // Gimbal Gyro Ring 1 (tilted counter-rotating inner brass/cyan gyro)
  const gyroRing1 = new THREE.Group();
  gyroRing1.position.y = 10.95;
  group.add(gyroRing1);

  const g1Torus = new THREE.Mesh(
    new THREE.TorusGeometry(2.38, 0.095, 10, 36),
    brassTurbineMat
  );
  gyroRing1.add(g1Torus);

  const g1Glow = new THREE.Mesh(
    new THREE.TorusGeometry(2.26, 0.04, 8, 36),
    conduitGlowMat
  );
  gyroRing1.add(g1Glow);

  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2;
    const node = new THREE.Mesh(
      new THREE.CylinderGeometry(0.12, 0.15, 0.34, 6),
      whiteArkMat
    );
    node.position.set(Math.cos(a) * 2.38, Math.sin(a) * 2.38, 0);
    node.rotation.z = a;
    gyroRing1.add(node);
  }

  // Gimbal Gyro Ring 2 (outer armored telemetry gyro)
  const gyroRing2 = new THREE.Group();
  gyroRing2.position.y = 11.45;
  group.add(gyroRing2);

  const g2Torus = new THREE.Mesh(
    new THREE.TorusGeometry(3.05, 0.08, 10, 40),
    whiteArkMat
  );
  gyroRing2.add(g2Torus);

  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const pod = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.14, 0),
      crownAccentMat
    );
    pod.position.set(Math.cos(a) * 3.05, Math.sin(a) * 3.05, 0);
    gyroRing2.add(pod);
  }

  // --------------------------------------------------------------------------
  // E. Volumetric GLSL Skybeam (Fresnel-Softened, Zero Opaque White Cylinder!)
  // --------------------------------------------------------------------------
  const beamMat = createVolumetricBeamMaterial('#38bdf8', 0.34);
  const beamGeo = new THREE.CylinderGeometry(0.72, 1.38, 62, 24, 1, true);
  const beamMesh = new THREE.Mesh(beamGeo, beamMat);
  beamMesh.position.y = 35.0;
  beamMesh.renderOrder = 4;
  group.add(beamMesh);

  // Subtle internal plasma focus filament using the same soft volumetric shader
  const innerBeamMat = createVolumetricBeamMaterial('#bae6fd', 0.24);
  const innerBeamGeo = new THREE.CylinderGeometry(0.24, 0.48, 54, 16, 1, true);
  const innerBeamMesh = new THREE.Mesh(innerBeamGeo, innerBeamMat);
  innerBeamMesh.position.y = 32.0;
  innerBeamMesh.renderOrder = 5;
  group.add(innerBeamMesh);

  // Expanding pulse shock ring for triggerPulse()
  const pulseRingMat = new THREE.MeshBasicMaterial({
    color: '#7dd3fc',
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const pulseRing = new THREE.Mesh(
    new THREE.TorusGeometry(2.15, 0.16, 10, 36),
    pulseRingMat
  );
  pulseRing.rotation.x = Math.PI / 2;
  pulseRing.position.y = 4.0;
  pulseRing.visible = false;
  group.add(pulseRing);

  enableShadows(group, true, true);
  containmentGlass.castShadow = false;
  beamMesh.castShadow = false;
  beamMesh.receiveShadow = false;
  innerBeamMesh.castShadow = false;
  innerBeamMesh.receiveShadow = false;
  pulseRing.castShadow = false;
  pulseRing.receiveShadow = false;

  // Batch static pedestal/pylons/struts/conduits while preserving spinning turbines, core, gyros & beams
  mergeStaticMeshesInGroup(group, {
    skip: [
      turbineLower,
      turbineUpper,
      coreGroup,
      gyroRing1,
      gyroRing2,
      beamMesh,
      innerBeamMesh,
      pulseRing,
    ],
  });

  // --------------------------------------------------------------------------
  // Animation & Reactive Health / Night / Pulse State
  // --------------------------------------------------------------------------
  let pulseTimer = 0;
  const healthyColor = new THREE.Color('#38bdf8');
  const warnColor = new THREE.Color('#f59e0b');
  const critColor = new THREE.Color('#ef4444');
  const currentTone = new THREE.Color('#38bdf8');
  const coreLightTone = new THREE.Color('#e0f2fe');
  const coreEdgeTone = new THREE.Color('#0284c7');

  const triggerPulse = (): void => {
    pulseTimer = 1.0;
  };

  const update = (
    time: number,
    dt: number,
    hpRatio: number,
    nightFactor: number
  ): void => {
    const clampedHp = Math.max(0, Math.min(1, hpRatio));
    const clampedNight = Math.max(0, Math.min(1, nightFactor));

    if (pulseTimer > 0) {
      pulseTimer = Math.max(0, pulseTimer - dt * 1.25);
    }

    // Shift tone smoothly cyan -> amber -> crimson as Beacon sustains damage
    if (clampedHp > 0.5) {
      currentTone.copy(healthyColor);
    } else if (clampedHp > 0.25) {
      const t = (0.5 - clampedHp) / 0.25;
      currentTone.copy(healthyColor).lerp(warnColor, t);
    } else {
      const t = (0.25 - clampedHp) / 0.25;
      currentTone.copy(warnColor).lerp(critColor, t);
    }

    const lowHpFlicker =
      clampedHp < 0.25 ? 0.7 + 0.3 * Math.sin(time * 26) : 1.0;
    const surge = pulseTimer * 1.5;

    // Counter-rotating interior turbines
    const turbineSpeed = 1.45 + surge * 2.8 + clampedNight * 0.45;
    turbineLower.rotation.y += dt * turbineSpeed;
    turbineUpper.rotation.y -= dt * turbineSpeed * 1.15;

    // Plasma star core hover, spin, and shader turbulence
    coreGroup.position.y = 6.32 + Math.sin(time * 2.1) * 0.26;
    coreStar.rotation.y = time * (0.95 + surge * 1.4);
    coreStar.rotation.x = Math.sin(time * 1.2) * 0.16;
    const coreScale = 1 + Math.sin(time * 3.4) * 0.055 + pulseTimer * 0.22;
    coreStar.scale.set(0.96 * coreScale, 1.38 * coreScale, 0.96 * coreScale);
    coreCageGroup.rotation.y = -time * (1.35 + surge * 1.8);
    coreCageGroup.rotation.z = Math.sin(time * 1.6) * 0.14;

    // Update GLSL Energy Core shader
    energyCoreMat.uniforms.uTime.value = time;
    coreLightTone.copy(currentTone).lerp(WHITE_COLOR, 0.65);
    coreEdgeTone.copy(currentTone).multiplyScalar(0.75);
    energyCoreMat.uniforms.uCoreColor.value.copy(coreLightTone);
    energyCoreMat.uniforms.uEdgeColor.value.copy(coreEdgeTone);
    energyCoreMat.uniforms.uIntensity.value =
      (1.75 + clampedNight * 0.65 + surge * 0.9) * lowHpFlicker;

    // Counter-rotating angled gimbal gyro rings at crown
    gyroRing1.rotation.x = 0.52 + Math.sin(time * 0.9) * 0.22;
    gyroRing1.rotation.y = time * (0.95 + surge * 1.6);
    gyroRing1.rotation.z = time * 0.65;

    gyroRing2.rotation.x = -0.44 + Math.cos(time * 0.75) * 0.2;
    gyroRing2.rotation.y = -time * (0.72 + surge * 1.2);
    gyroRing2.rotation.z = -time * 0.48;

    // Update emissive conduits, crown tips & bloom halo
    conduitGlowMat.emissive.copy(currentTone);
    conduitGlowMat.color.copy(currentTone).lerp(WHITE_COLOR, 0.42);
    conduitGlowMat.emissiveIntensity =
      (1.65 + clampedNight * 0.75 + surge * 1.35) * lowHpFlicker;

    crownAccentMat.emissive.copy(currentTone);
    crownAccentMat.emissiveIntensity =
      (1.85 + clampedNight * 0.8 + surge * 1.45) * lowHpFlicker;

    coreHaloMat.color.copy(currentTone);
    coreHaloMat.opacity =
      (0.65 + clampedNight * 0.25 + pulseTimer * 0.28) * lowHpFlicker;

    // Update volumetric GLSL Skybeam uniforms
    beamMat.uniforms.uTime.value = time;
    beamMat.uniforms.uColor.value.copy(currentTone);
    beamMat.uniforms.uOpacity.value =
      (0.28 + clampedNight * 0.16 + pulseTimer * 0.26) * lowHpFlicker;

    innerBeamMat.uniforms.uTime.value = time * 1.35;
    innerBeamMat.uniforms.uColor.value.copy(coreLightTone);
    innerBeamMat.uniforms.uOpacity.value =
      (0.2 + clampedNight * 0.12 + pulseTimer * 0.22) * lowHpFlicker;

    const beamRadial = 1.0 + Math.sin(time * 3.2) * 0.05 + pulseTimer * 0.38;
    beamMesh.scale.set(beamRadial, 1, beamRadial);
    innerBeamMesh.scale.set(beamRadial * 0.96, 1, beamRadial * 0.96);

    // Rising pulse shockwave ring
    if (pulseTimer > 0.01) {
      const p = 1 - pulseTimer;
      pulseRing.visible = true;
      pulseRing.position.y = 2.6 + p * 15.5;
      const s = 1 + p * 2.8;
      pulseRing.scale.set(s, s, 1);
      pulseRingMat.color.copy(currentTone);
      pulseRingMat.opacity = pulseTimer * 0.85;
    } else {
      pulseRing.visible = false;
    }
  };

  return { group, beamMesh, update, triggerPulse };
}

// ============================================================================
// 2. Dynamic Live-Morphing 3D Mech System (4 Mechs x 20 Gear x 4 Evo Tiers + Forging)
// ============================================================================

interface MechVisualSpec {
  id: MechId;
  bodyScale: number;
  armorBaseHex: string;
  armorAlbedoHex: string;
  armorAccentHex: string;
  armorWorn: boolean;
  armorRoughness: number;
  armorMetalness: number;
  undersuitBaseHex: string;
  undersuitAlbedoHex: string;
  undersuitAccentHex: string;
  jointHex: string;
  accentHex: string;
  accentEmissiveHex: string;
  glowHex: string;
  glowColorHex: string;
  visorHex: string;
  visorColorHex: string;
  flameOuterHex: string;
  flameInnerHex: string;
  shieldHealthyHex: string;
  reticleHex: string;
  chevronHex: string;
  // Silhouette proportions
  legX: number;
  shoulderX: number;
  chestScaleX: number;
  chestScaleZ: number;
  weaponX: number;
  packZ: number;
  strideAmpScale: number;
}

const MECH_VISUAL_SPECS: Record<MechId, MechVisualSpec> = {
  echo7: {
    id: 'echo7',
    bodyScale: 1.34,
    armorBaseHex: '#dce6f2',
    armorAlbedoHex: '#eef3f8',
    armorAccentHex: '#f59e0b',
    armorWorn: false,
    armorRoughness: 0.3,
    armorMetalness: 0.62,
    undersuitBaseHex: '#1f2937',
    undersuitAlbedoHex: '#465468',
    undersuitAccentHex: '#38bdf8',
    jointHex: '#1e293b',
    accentHex: '#f59e0b',
    accentEmissiveHex: '#b45309',
    glowHex: '#38bdf8',
    glowColorHex: '#bae6fd',
    visorHex: '#38bdf8',
    visorColorHex: '#e0f2fe',
    flameOuterHex: '#38bdf8',
    flameInnerHex: '#e0f2fe',
    shieldHealthyHex: '#38bdf8',
    reticleHex: '#38bdf8',
    chevronHex: '#7dd3fc',
    legX: 0.2,
    shoulderX: 0.43,
    chestScaleX: 1.0,
    chestScaleZ: 1.0,
    weaponX: 0.28,
    packZ: -0.28,
    strideAmpScale: 1.0,
  },
  titan_x: {
    id: 'titan_x',
    bodyScale: 1.38,
    armorBaseHex: '#334155',
    armorAlbedoHex: '#52637a',
    armorAccentHex: '#ef4444',
    armorWorn: true,
    armorRoughness: 0.38,
    armorMetalness: 0.78,
    undersuitBaseHex: '#181e29',
    undersuitAlbedoHex: '#2f394a',
    undersuitAccentHex: '#f97316',
    jointHex: '#141923',
    accentHex: '#ef4444',
    accentEmissiveHex: '#991b1b',
    glowHex: '#f97316',
    glowColorHex: '#fed7aa',
    visorHex: '#fb923c',
    visorColorHex: '#ffedd5',
    flameOuterHex: '#f97316',
    flameInnerHex: '#fef08a',
    shieldHealthyHex: '#f97316',
    reticleHex: '#ef4444',
    chevronHex: '#fb923c',
    legX: 0.245,
    shoulderX: 0.54,
    chestScaleX: 1.2,
    chestScaleZ: 1.16,
    weaponX: 0.34,
    packZ: -0.33,
    strideAmpScale: 0.82,
  },
  valkyrie_9: {
    id: 'valkyrie_9',
    bodyScale: 1.34,
    armorBaseHex: '#1e1b3a',
    armorAlbedoHex: '#3a336b',
    armorAccentHex: '#a855f7',
    armorWorn: false,
    armorRoughness: 0.26,
    armorMetalness: 0.74,
    undersuitBaseHex: '#121324',
    undersuitAlbedoHex: '#252645',
    undersuitAccentHex: '#22d3ee',
    jointHex: '#16142b',
    accentHex: '#a855f7',
    accentEmissiveHex: '#6b21a8',
    glowHex: '#22d3ee',
    glowColorHex: '#cffafe',
    visorHex: '#22d3ee',
    visorColorHex: '#ecfeff',
    flameOuterHex: '#a855f7',
    flameInnerHex: '#67e8f9',
    shieldHealthyHex: '#a855f7',
    reticleHex: '#a855f7',
    chevronHex: '#22d3ee',
    legX: 0.175,
    shoulderX: 0.39,
    chestScaleX: 0.9,
    chestScaleZ: 0.92,
    weaponX: 0.25,
    packZ: -0.25,
    strideAmpScale: 1.12,
  },
  solaris_0: {
    id: 'solaris_0',
    bodyScale: 1.36,
    armorBaseHex: '#f1f5f9',
    armorAlbedoHex: '#f8fafc',
    armorAccentHex: '#f59e0b',
    armorWorn: false,
    armorRoughness: 0.24,
    armorMetalness: 0.72,
    undersuitBaseHex: '#1e293b',
    undersuitAlbedoHex: '#334155',
    undersuitAccentHex: '#38bdf8',
    jointHex: '#1e293b',
    accentHex: '#f59e0b',
    accentEmissiveHex: '#92400e',
    glowHex: '#38bdf8',
    glowColorHex: '#e0f2fe',
    visorHex: '#facc15',
    visorColorHex: '#fef08a',
    flameOuterHex: '#f59e0b',
    flameInnerHex: '#7dd3fc',
    shieldHealthyHex: '#facc15',
    reticleHex: '#facc15',
    chevronHex: '#fde047',
    legX: 0.195,
    shoulderX: 0.42,
    chestScaleX: 0.98,
    chestScaleZ: 0.98,
    weaponX: 0.275,
    packZ: -0.27,
    strideAmpScale: 1.04,
  },
};

/**
 * Safely disposes all BufferGeometries and Materials inside a container without
 * ever disposing shared cached CanvasTextures from `textures.ts`.
 */
function disposeObjectSubtree(container: THREE.Object3D): void {
  const geometries = new Set<THREE.BufferGeometry>();
  const materials = new Set<THREE.Material>();

  container.traverse((obj) => {
    if (obj instanceof THREE.Mesh) {
      if (obj.geometry) geometries.add(obj.geometry);
      if (Array.isArray(obj.material)) {
        for (const m of obj.material) {
          if (m) materials.add(m);
        }
      } else if (obj.material) {
        materials.add(obj.material);
      }
    } else if (obj instanceof THREE.Sprite) {
      if (obj.material) materials.add(obj.material);
    } else if (obj instanceof THREE.Line || obj instanceof THREE.Points) {
      if (obj.geometry) geometries.add(obj.geometry);
      if (Array.isArray(obj.material)) {
        for (const m of obj.material) {
          if (m) materials.add(m);
        }
      } else if (obj.material) {
        materials.add(obj.material);
      }
    }
  });

  for (const geo of geometries) {
    geo.dispose();
  }
  for (const mat of materials) {
    mat.dispose();
  }

  container.clear();
}

function disableShadowsOnTree(obj: THREE.Object3D): void {
  obj.traverse((c) => {
    if (c instanceof THREE.Mesh) {
      c.castShadow = false;
      c.receiveShadow = false;
    }
  });
}

function normalizePlanarUVs(geo: THREE.BufferGeometry): void {
  const pos = geo.attributes.position;
  const uv = geo.attributes.uv;
  if (!pos || !uv) return;
  geo.computeBoundingBox();
  const bb = geo.boundingBox;
  if (!bb) return;
  const dx = Math.max(0.0001, bb.max.x - bb.min.x);
  const dy = Math.max(0.0001, bb.max.y - bb.min.y);
  for (let i = 0; i < pos.count; i++) {
    uv.setXY(i, (pos.getX(i) - bb.min.x) / dx, (pos.getY(i) - bb.min.y) / dy);
  }
  uv.needsUpdate = true;
}

interface MechMaterialPalette {
  heroArmorMat: THREE.MeshStandardMaterial;
  undersuitMat: THREE.MeshStandardMaterial;
  darkJointMat: THREE.MeshStandardMaterial;
  accentMat: THREE.MeshStandardMaterial;
  weaponMetalMat: THREE.MeshStandardMaterial;
  glowMat: THREE.MeshStandardMaterial;
  visorMat: THREE.MeshStandardMaterial;
  outerFlameMat: THREE.MeshBasicMaterial;
  innerFlameMat: THREE.MeshBasicMaterial;
}

function createMechMaterials(
  spec: MechVisualSpec,
  flashables: FlashableMatEntry[]
): MechMaterialPalette {
  const heroArmorPBR = getSciFiArmorPBR(
    spec.armorBaseHex,
    spec.armorAccentHex,
    spec.armorWorn
  );
  const underSuitPBR = getSciFiArmorPBR(
    spec.undersuitBaseHex,
    spec.undersuitAccentHex,
    true
  );

  const heroArmorMat = registerFlashable(
    flashables,
    new THREE.MeshStandardMaterial({
      color: spec.armorAlbedoHex,
      map: heroArmorPBR.map,
      bumpMap: heroArmorPBR.bumpMap,
      bumpScale: 0.032,
      roughnessMap: heroArmorPBR.roughnessMap,
      roughness: spec.armorRoughness,
      metalness: spec.armorMetalness,
    })
  );

  const undersuitMat = registerFlashable(
    flashables,
    new THREE.MeshStandardMaterial({
      color: spec.undersuitAlbedoHex,
      map: underSuitPBR.map,
      bumpMap: underSuitPBR.bumpMap,
      bumpScale: 0.03,
      roughnessMap: underSuitPBR.roughnessMap,
      roughness: 0.44,
      metalness: 0.72,
    })
  );

  const darkJointMat = registerFlashable(
    flashables,
    new THREE.MeshStandardMaterial({
      color: spec.jointHex,
      roughness: 0.42,
      metalness: 0.82,
    })
  );

  const accentMat = registerFlashable(
    flashables,
    new THREE.MeshStandardMaterial({
      color: spec.accentHex,
      emissive: spec.accentEmissiveHex,
      emissiveIntensity: 0.32,
      roughness: 0.32,
      metalness: 0.54,
    })
  );

  const weaponMetalMat = registerFlashable(
    flashables,
    new THREE.MeshStandardMaterial({
      color: '#283447',
      roughness: 0.28,
      metalness: 0.86,
    })
  );

  const glowMat = registerFlashable(
    flashables,
    new THREE.MeshStandardMaterial({
      color: spec.glowColorHex,
      emissive: spec.glowHex,
      emissiveIntensity: 2.2,
      roughness: 0.12,
      metalness: 0.15,
    })
  );

  const visorMat = registerFlashable(
    flashables,
    new THREE.MeshStandardMaterial({
      color: spec.visorColorHex,
      emissive: spec.visorHex,
      emissiveIntensity: 2.35,
      roughness: 0.1,
      metalness: 0.18,
    })
  );

  const outerFlameMat = new THREE.MeshBasicMaterial({
    color: spec.flameOuterHex,
    transparent: true,
    opacity: 0.82,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });

  const innerFlameMat = new THREE.MeshBasicMaterial({
    color: spec.flameInnerHex,
    transparent: true,
    opacity: 0.92,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });

  return {
    heroArmorMat,
    undersuitMat,
    darkJointMat,
    accentMat,
    weaponMetalMat,
    glowMat,
    visorMat,
    outerFlameMat,
    innerFlameMat,
  };
}

export function createSurvivorMesh(initialMechId: MechId = 'echo7'): SurvivorRig {
  const group = new THREE.Group();
  group.name = `Survivor_${initialMechId}`;

  // Separate flashable pools so partial rebuilds stay leak-free
  let baseFlashables: FlashableMatEntry[] = [];
  let gearFlashables: FlashableMatEntry[] = [];
  let evoFlashables: FlashableMatEntry[] = [];

  // --------------------------------------------------------------------------
  // A. Sleek Procedural GLSL Ground Tactical Halo, Shield Collar & Aiming Chevron
  // --------------------------------------------------------------------------
  const groundReticleMat = createTacticalAuraMaterial('#38bdf8', '#e0f2fe', 0.62, 0);
  const groundReticleGeo = new THREE.PlaneGeometry(2.35, 2.35);
  groundReticleGeo.rotateX(-Math.PI / 2);
  const groundReticle = new THREE.Mesh(groundReticleGeo, groundReticleMat);
  groundReticle.position.y = 0.08;
  groundReticle.renderOrder = 3;
  group.add(groundReticle);

  const chevronShape = new THREE.Shape();
  chevronShape.moveTo(0, 0.44);
  chevronShape.lineTo(0.28, 0.04);
  chevronShape.lineTo(0.15, 0.04);
  chevronShape.lineTo(0, 0.24);
  chevronShape.lineTo(-0.15, 0.04);
  chevronShape.lineTo(-0.28, 0.04);
  chevronShape.closePath();

  const chevronGeo = new THREE.ShapeGeometry(chevronShape);
  chevronGeo.rotateX(Math.PI / 2);
  const chevronMat = new THREE.MeshBasicMaterial({
    color: '#7dd3fc',
    transparent: true,
    opacity: 0.78,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const aimChevron = new THREE.Mesh(chevronGeo, chevronMat);
  aimChevron.position.set(0, 0.1, 1.05);
  aimChevron.renderOrder = 4;
  group.add(aimChevron);

  const shieldCollarMat = createHoloShieldMaterial('#38bdf8', 0.36);
  shieldCollarMat.uniforms.uHexScale.value = 7.5;
  const shieldCollarGeo = new THREE.CylinderGeometry(1.04, 1.14, 0.38, 28, 1, true);
  const shieldCollar = new THREE.Mesh(shieldCollarGeo, shieldCollarMat);
  shieldCollar.position.y = 0.22;
  shieldCollar.renderOrder = 5;
  group.add(shieldCollar);

  const shieldArcRimMat = new THREE.MeshBasicMaterial({
    color: '#7dd3fc',
    transparent: true,
    opacity: 0.48,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const shieldArcRim = new THREE.Mesh(
    new THREE.TorusGeometry(1.08, 0.018, 6, 36),
    shieldArcRimMat
  );
  shieldArcRim.rotation.x = Math.PI / 2;
  shieldArcRim.position.y = 0.1;
  group.add(shieldArcRim);

  // World-space evolution aura anchor (Tier 2 secondary ground ring + Tier 3 Apex ring & shards)
  const worldEvoAnchor = new THREE.Group();
  worldEvoAnchor.name = 'WorldEvolutionAnchor';
  group.add(worldEvoAnchor);

  // World-space Forging Star visual trim anchor (orbiting forged star pips at waist/torso height)
  const forgingStarsAnchor = new THREE.Group();
  forgingStarsAnchor.name = 'ForgingStarsAnchor';
  group.add(forgingStarsAnchor);

  // --------------------------------------------------------------------------
  // B. Persistent Articulated Skeleton Hierarchy (~1.35x heroic scale)
  // --------------------------------------------------------------------------
  const bodyRoot = new THREE.Group();
  bodyRoot.name = 'MechBodyRoot';
  group.add(bodyRoot);

  const pelvisMeshAnchor = new THREE.Group();
  bodyRoot.add(pelvisMeshAnchor);

  const leftLegPivot = new THREE.Group();
  leftLegPivot.position.set(-0.2, 0.8, 0);
  bodyRoot.add(leftLegPivot);

  const rightLegPivot = new THREE.Group();
  rightLegPivot.position.set(0.2, 0.8, 0);
  bodyRoot.add(rightLegPivot);

  const torsoGroup = new THREE.Group();
  torsoGroup.position.y = 0.94;
  bodyRoot.add(torsoGroup);

  const torsoBaseAnchor = new THREE.Group();
  torsoGroup.add(torsoBaseAnchor);

  const headGroup = new THREE.Group();
  headGroup.position.set(0, 0.96, 0.02);
  torsoGroup.add(headGroup);

  const headBaseAnchor = new THREE.Group();
  headGroup.add(headBaseAnchor);

  const headGearAnchor = new THREE.Group();
  headGroup.add(headGearAnchor);

  const jetpack = new THREE.Group();
  jetpack.position.set(0, 0.44, -0.28);
  torsoGroup.add(jetpack);

  const weaponPivot = new THREE.Group();
  weaponPivot.position.set(0.28, 0.42, 0.14);
  torsoGroup.add(weaponPivot);

  const armsBaseAnchor = new THREE.Group();
  weaponPivot.add(armsBaseAnchor);

  const armsGearAnchor = new THREE.Group();
  weaponPivot.add(armsGearAnchor);

  const armsEvoAnchor = new THREE.Group();
  weaponPivot.add(armsEvoAnchor);

  const gunGroup = new THREE.Group();
  gunGroup.position.set(-0.02, 0.01, 0.44);
  weaponPivot.add(gunGroup);

  const gunBaseAnchor = new THREE.Group();
  gunGroup.add(gunBaseAnchor);

  const weaponCoreAnchor = new THREE.Group();
  gunGroup.add(weaponCoreAnchor);

  // Persistent muzzle anchor at exact barrel tip (never destroyed!)
  const muzzleAnchor = new THREE.Object3D();
  muzzleAnchor.name = 'MuzzleAnchor';
  muzzleAnchor.position.set(0, 0.025, 0.82);
  gunGroup.add(muzzleAnchor);

  // Modular Equipment & Evolution Mount Anchors on Torso
  const chassisArmorAnchor = new THREE.Group();
  chassisArmorAnchor.name = 'ChassisArmorAnchor';
  torsoGroup.add(chassisArmorAnchor);

  const backUnitAnchor = new THREE.Group();
  backUnitAnchor.name = 'BackUnitAnchor';
  torsoGroup.add(backUnitAnchor);

  const tacticalChipAnchor = new THREE.Group();
  tacticalChipAnchor.name = 'TacticalChipAnchor';
  torsoGroup.add(tacticalChipAnchor);

  const torsoEvoAnchor = new THREE.Group();
  torsoEvoAnchor.name = 'TorsoEvolutionAnchor';
  torsoGroup.add(torsoEvoAnchor);

  // --------------------------------------------------------------------------
  // Dynamic State & Live Animation Handles (Rebound on Morph / Equip / Evolve)
  // --------------------------------------------------------------------------
  let currentMechId: MechId = initialMechId;
  let currentGear: Partial<Record<GearSlot, GearId>> = {};
  let currentEquipmentRanks: Partial<Record<GearId, number>> = {};
  let currentEvolutionTier: 0 | 1 | 2 | 3 = 0;
  let currentShieldRatio = 1.0;
  let currentHitFlash = 0;

  let activeSpec: MechVisualSpec = MECH_VISUAL_SPECS[initialMechId];
  let thrusterCones: THREE.Group[] = [];
  let activeOuterFlameMat: THREE.MeshBasicMaterial | null = null;
  let activeInnerFlameMat: THREE.MeshBasicMaterial | null = null;
  let activeGlowMat: THREE.MeshStandardMaterial | null = null;
  let activeVisorMat: THREE.MeshStandardMaterial | null = null;
  let baseGunFrontGroup: THREE.Group | null = null;
  let solarisMirrorLeft: THREE.Group | null = null;
  let solarisMirrorRight: THREE.Group | null = null;

  // Gear live animation handles
  let voidCannonSpinRing: THREE.Group | null = null;
  let solarPrismCore: THREE.Group | null = null;
  let funnelBitLeft: THREE.Group | null = null;
  let funnelBitRight: THREE.Group | null = null;
  let dysonHaloSpinGroup: THREE.Group | null = null;
  let dysonHaloOrbitGroup: THREE.Group | null = null;
  let orbitalPylonLeft: THREE.Group | null = null;
  let orbitalPylonRight: THREE.Group | null = null;
  let orbitalPylonGlowMats: THREE.MeshStandardMaterial[] = [];
  let jetWingGlowMats: THREE.MeshStandardMaterial[] = [];
  let chipHoloRingGroup: THREE.Group | null = null;
  let chipHoloInnerRing: THREE.Object3D | null = null;
  let singularityCubeGroup: THREE.Group | null = null;
  let singularityInnerCube: THREE.Object3D | null = null;

  // Forging star trim live animation handles
  let forgingOrbitGroup: THREE.Group | null = null;
  let forgingStarPips: THREE.Object3D[] = [];

  // Evolution live animation handles
  let evoChevronGroup: THREE.Group | null = null;
  let evoCoreBloomSprite: THREE.Sprite | null = null;
  let evoHoloWingMats: THREE.ShaderMaterial[] = [];
  let evoWingLeftPivot: THREE.Group | null = null;
  let evoWingRightPivot: THREE.Group | null = null;
  let evoTier2GroundRing: THREE.Group | null = null;
  let evoApexOrbitGroup: THREE.Group | null = null;
  let evoApexShards: THREE.Object3D[] = [];
  let evoApexRingGroup: THREE.Group | null = null;
  let evoApexAuraMat: THREE.ShaderMaterial | null = null;

  const shieldHealthyColor = new THREE.Color('#38bdf8');
  const shieldLowColor = new THREE.Color('#f59e0b');
  const shieldTone = new THREE.Color('#38bdf8');

  // --------------------------------------------------------------------------
  // Helper: Apply Hit Flash Across All Active Material Pools
  // --------------------------------------------------------------------------
  const applyHitFlash = (v: number): void => {
    const f = Math.max(0, Math.min(1, v));
    currentHitFlash = f;
    const pools = [baseFlashables, gearFlashables, evoFlashables];
    for (const pool of pools) {
      for (const entry of pool) {
        entry.mat.emissive.copy(entry.baseEmissive).lerp(WHITE_COLOR, f);
        entry.mat.emissiveIntensity = entry.baseEmissiveIntensity + f * 1.85;
      }
    }
  };

  // --------------------------------------------------------------------------
  // Helper: Apply Evolution Boost to Base Core/Visor Emissives
  // --------------------------------------------------------------------------
  const syncCoreGlowBoost = (): void => {
    const boost = currentEvolutionTier * 0.55;
    if (activeGlowMat) {
      const targetIntensity = 2.2 + boost;
      activeGlowMat.emissiveIntensity = targetIntensity + currentHitFlash * 1.85;
      const entry = baseFlashables.find((e) => e.mat === activeGlowMat);
      if (entry) entry.baseEmissiveIntensity = targetIntensity;
    }
    if (activeVisorMat) {
      const targetIntensity = 1.45 + boost * 0.35;
      activeVisorMat.emissiveIntensity = targetIntensity + currentHitFlash * 1.45;
      const entry = baseFlashables.find((e) => e.mat === activeVisorMat);
      if (entry) entry.baseEmissiveIntensity = targetIntensity;
    }
  };

  // --------------------------------------------------------------------------
  // 1. Rebuild Base 3D Mech Chassis (`echo7` | `titan_x` | `valkyrie_9` | `solaris_0`)
  // --------------------------------------------------------------------------
  const rebuildBaseMech = (mechId: MechId): void => {
    disposeObjectSubtree(pelvisMeshAnchor);
    disposeObjectSubtree(leftLegPivot);
    disposeObjectSubtree(rightLegPivot);
    disposeObjectSubtree(torsoBaseAnchor);
    disposeObjectSubtree(headBaseAnchor);
    disposeObjectSubtree(jetpack);
    disposeObjectSubtree(armsBaseAnchor);
    disposeObjectSubtree(gunBaseAnchor);
    baseFlashables = [];
    thrusterCones = [];
    baseGunFrontGroup = null;
    solarisMirrorLeft = null;
    solarisMirrorRight = null;

    const spec = MECH_VISUAL_SPECS[mechId];
    activeSpec = spec;
    group.name = `Survivor_${mechId}`;

    bodyRoot.scale.setScalar(spec.bodyScale);
    leftLegPivot.position.set(-spec.legX, 0.8, 0);
    rightLegPivot.position.set(spec.legX, 0.8, 0);
    jetpack.position.set(0, 0.44, spec.packZ);
    weaponPivot.position.set(spec.weaponX, 0.42, 0.14);

    // Update ground reticle, chevron, and shield healthy color for this Mech
    groundReticleMat.uniforms.uColor.value.set(spec.reticleHex);
    groundReticleMat.uniforms.uAccentColor.value.set(spec.chevronHex);
    chevronMat.color.set(spec.chevronHex);
    shieldHealthyColor.set(spec.shieldHealthyHex);
    setShieldRatio(currentShieldRatio);

    const mats = createMechMaterials(spec, baseFlashables);
    const {
      heroArmorMat,
      undersuitMat,
      darkJointMat,
      accentMat,
      weaponMetalMat,
      glowMat,
      visorMat,
      outerFlameMat,
      innerFlameMat,
    } = mats;

    activeOuterFlameMat = outerFlameMat;
    activeInnerFlameMat = innerFlameMat;
    activeGlowMat = glowMat;
    activeVisorMat = visorMat;

    const isTitan = mechId === 'titan_x';
    const isValkyrie = mechId === 'valkyrie_9';
    const isSolaris = mechId === 'solaris_0';

    const solarisGoldMat = isSolaris
      ? registerFlashable(
          baseFlashables,
          new THREE.MeshStandardMaterial({
            color: '#f5c451',
            emissive: '#78350f',
            emissiveIntensity: 0.16,
            roughness: 0.22,
            metalness: 0.9,
          })
        )
      : accentMat;

    const solarisSunGlowMat = isSolaris
      ? registerFlashable(
          baseFlashables,
          new THREE.MeshStandardMaterial({
            color: '#fef08a',
            emissive: '#fde047',
            emissiveIntensity: 1.3,
            roughness: 0.12,
            metalness: 0.22,
          })
        )
      : glowMat;

    // --- Pelvis & Utility Belt ---
    const pelvisWidth = isTitan ? 1.22 : isValkyrie ? 0.88 : 1.0;
    const pelvis = new THREE.Mesh(
      new THREE.CylinderGeometry(0.28 * pelvisWidth, 0.24 * pelvisWidth, 0.22, 8),
      undersuitMat
    );
    pelvis.position.y = 0.84;
    pelvisMeshAnchor.add(pelvis);

    const belt = new THREE.Mesh(
      new THREE.CylinderGeometry(0.32 * pelvisWidth, 0.31 * pelvisWidth, isTitan ? 0.15 : 0.11, 8),
      darkJointMat
    );
    belt.position.y = 0.92;
    pelvisMeshAnchor.add(belt);

    const beltBuckle = new THREE.Mesh(
      new THREE.BoxGeometry(isTitan ? 0.2 : 0.14, 0.085, 0.07),
      glowMat
    );
    beltBuckle.position.set(0, 0.92, 0.3 * pelvisWidth);
    pelvisMeshAnchor.add(beltBuckle);

    if (isTitan) {
      // Heavy siege armored waist tasset skirt plates
      const codPiece = new THREE.Mesh(
        createBeveledExtrude(
          [
            [-0.14, -0.18],
            [0.14, -0.18],
            [0.19, 0.06],
            [-0.19, 0.06],
          ],
          0.14,
          0.02,
          0.02
        ),
        heroArmorMat
      );
      codPiece.position.set(0, 0.82, 0.29);
      codPiece.rotation.x = -0.18;
      pelvisMeshAnchor.add(codPiece);

      for (const side of [-1, 1]) {
        const sideSkirt = new THREE.Mesh(
          new THREE.BoxGeometry(0.14, 0.24, 0.32),
          heroArmorMat
        );
        sideSkirt.position.set(side * 0.36, 0.81, 0.02);
        sideSkirt.rotation.z = side * 0.16;
        pelvisMeshAnchor.add(sideSkirt);
      }
    } else if (isValkyrie) {
      // Sleek swept side hip aero-fins
      for (const side of [-1, 1]) {
        const hipFin = new THREE.Mesh(
          createBeveledExtrude(
            [
              [0, -0.05],
              [0.18, -0.14],
              [0.12, 0.08],
              [0, 0.1],
            ],
            0.05,
            0.01,
            0.01
          ),
          heroArmorMat
        );
        hipFin.position.set(side * 0.25, 0.88, -0.04);
        hipFin.rotation.y = side > 0 ? -0.45 : Math.PI + 0.45;
        pelvisMeshAnchor.add(hipFin);
      }
    } else if (isSolaris) {
      // SOLARIS-0: Regal pearl-white & brushed solar-gold commander waist tassets
      const frontTabard = new THREE.Mesh(
        createBeveledExtrude(
          [
            [-0.08, -0.2],
            [0.08, -0.2],
            [0.12, 0.04],
            [-0.12, 0.04],
          ],
          0.07,
          0.015,
          0.015
        ),
        heroArmorMat
      );
      frontTabard.position.set(0, 0.83, 0.26);
      frontTabard.rotation.x = -0.14;
      pelvisMeshAnchor.add(frontTabard);

      const frontGoldTrim = new THREE.Mesh(
        new THREE.BoxGeometry(0.11, 0.18, 0.03),
        solarisGoldMat
      );
      frontGoldTrim.position.set(0, 0.81, 0.305);
      frontGoldTrim.rotation.x = -0.14;
      pelvisMeshAnchor.add(frontGoldTrim);

      for (const side of [-1, 1]) {
        const sideTasset = new THREE.Mesh(
          createBeveledExtrude(
            [
              [-0.04, -0.18],
              [0.08, -0.14],
              [0.1, 0.08],
              [-0.04, 0.1],
            ],
            0.22,
            0.015,
            0.015
          ),
          heroArmorMat
        );
        if (side < 0) sideTasset.scale.x = -1;
        sideTasset.position.set(side * 0.29, 0.84, 0.02);
        sideTasset.rotation.z = side * 0.22;
        pelvisMeshAnchor.add(sideTasset);

        const goldEdge = new THREE.Mesh(
          new THREE.BoxGeometry(0.035, 0.2, 0.24),
          solarisGoldMat
        );
        goldEdge.position.set(side * 0.34, 0.83, 0.02);
        goldEdge.rotation.z = side * 0.22;
        pelvisMeshAnchor.add(goldEdge);
      }
    } else {
      for (const side of [-1, 1]) {
        const pouch = new THREE.Mesh(
          createBeveledExtrude(
            [
              [-0.07, -0.07],
              [0.07, -0.07],
              [0.08, 0.07],
              [-0.08, 0.07],
            ],
            0.1,
            0.015,
            0.015
          ),
          undersuitMat
        );
        pouch.position.set(side * 0.28, 0.9, 0.11);
        pouch.rotation.y = side * 0.55;
        pelvisMeshAnchor.add(pouch);
      }
    }

    // --- Articulated Legs (Tailored per Mech) ---
    const legThick = isTitan ? 1.32 : isValkyrie ? 0.86 : 1.0;
    for (const [idx, pivot] of [leftLegPivot, rightLegPivot].entries()) {
      const side = idx === 0 ? -1 : 1;

      const hipJoint = new THREE.Mesh(
        new THREE.SphereGeometry(0.11 * legThick, 8, 8),
        darkJointMat
      );
      pivot.add(hipJoint);

      const thigh = new THREE.Mesh(
        new THREE.CylinderGeometry(0.125 * legThick, 0.105 * legThick, 0.34, 8),
        undersuitMat
      );
      thigh.position.y = -0.18;
      pivot.add(thigh);

      const thighPlate = new THREE.Mesh(
        new THREE.CylinderGeometry(0.135 * legThick, 0.118 * legThick, 0.24, 6),
        heroArmorMat
      );
      thighPlate.position.set(0, -0.17, 0.02);
      pivot.add(thighPlate);

      if (isTitan) {
        // Thick hydraulic piston cylinders flanking outer thighs & heavy siege knee shield
        const piston = new THREE.Mesh(
          new THREE.CylinderGeometry(0.036, 0.036, 0.32, 6),
          weaponMetalMat
        );
        piston.position.set(side * 0.16, -0.22, -0.02);
        pivot.add(piston);

        const kneeShield = new THREE.Mesh(
          createBeveledExtrude(
            [
              [-0.12, -0.12],
              [0.12, -0.12],
              [0.14, 0.1],
              [0, 0.18],
              [-0.14, 0.1],
            ],
            0.1,
            0.02,
            0.02
          ),
          heroArmorMat
        );
        kneeShield.position.set(0, -0.35, 0.13);
        kneeShield.rotation.x = 0.15;
        pivot.add(kneeShield);

        const kneeGlow = new THREE.Mesh(
          new THREE.BoxGeometry(0.16, 0.04, 0.04),
          accentMat
        );
        kneeGlow.position.set(0, -0.34, 0.19);
        pivot.add(kneeGlow);
      } else if (isValkyrie) {
        // Sharp pointed stealth knee blade
        const kneeBlade = new THREE.Mesh(
          new THREE.ConeGeometry(0.085, 0.22, 4),
          heroArmorMat
        );
        kneeBlade.position.set(0, -0.34, 0.09);
        kneeBlade.rotation.x = 0.55;
        pivot.add(kneeBlade);

        const kneeStrip = new THREE.Mesh(
          new THREE.BoxGeometry(0.04, 0.14, 0.035),
          glowMat
        );
        kneeStrip.position.set(0, -0.36, 0.13);
        pivot.add(kneeStrip);
      } else if (isSolaris) {
        // Regal pearl-white & brushed solar-gold faceted sovereign knee crest
        const kneeCrest = new THREE.Mesh(
          createBeveledExtrude(
            [
              [-0.08, -0.1],
              [0.08, -0.1],
              [0.1, 0.04],
              [0, 0.15],
              [-0.1, 0.04],
            ],
            0.07,
            0.014,
            0.014
          ),
          solarisGoldMat
        );
        kneeCrest.position.set(0, -0.34, 0.11);
        kneeCrest.rotation.x = 0.2;
        pivot.add(kneeCrest);

        const kneeGem = new THREE.Mesh(
          new THREE.OctahedronGeometry(0.034, 0),
          glowMat
        );
        kneeGem.scale.set(0.8, 1.3, 0.6);
        kneeGem.position.set(0, -0.34, 0.16);
        pivot.add(kneeGem);
      } else {
        const kneeGuard = new THREE.Mesh(
          new THREE.CylinderGeometry(0.08, 0.1, 0.14, 6),
          heroArmorMat
        );
        kneeGuard.position.set(0, -0.36, 0.09);
        kneeGuard.rotation.x = 0.25;
        pivot.add(kneeGuard);

        const kneeTrim = new THREE.Mesh(
          new THREE.BoxGeometry(0.11, 0.035, 0.04),
          accentMat
        );
        kneeTrim.position.set(0, -0.36, 0.155);
        pivot.add(kneeTrim);
      }

      const shin = new THREE.Mesh(
        new THREE.CylinderGeometry(0.1 * legThick, 0.09 * legThick, 0.3, 8),
        undersuitMat
      );
      shin.position.y = -0.52;
      pivot.add(shin);

      const shinGreave = new THREE.Mesh(
        new THREE.CylinderGeometry(
          0.118 * legThick,
          isTitan ? 0.15 : 0.098 * legThick,
          0.28,
          6
        ),
        heroArmorMat
      );
      shinGreave.position.set(0, -0.52, 0.04);
      pivot.add(shinGreave);

      if (isTitan) {
        // Outer shin hydraulic shock strut
        const shinPiston = new THREE.Mesh(
          new THREE.CylinderGeometry(0.032, 0.04, 0.26, 6),
          accentMat
        );
        shinPiston.position.set(side * 0.145, -0.54, 0.02);
        pivot.add(shinPiston);
      }

      const bootW = isTitan ? 0.145 : isValkyrie ? 0.085 : 0.1;
      const bootBase = new THREE.Mesh(
        createBeveledExtrude(
          [
            [-bootW, -0.12],
            [bootW, -0.12],
            [bootW * 1.1, 0.14],
            [bootW * 0.65, isValkyrie ? 0.26 : 0.22],
            [-bootW * 0.65, isValkyrie ? 0.26 : 0.22],
            [-bootW * 1.1, 0.14],
          ],
          isTitan ? 0.18 : 0.14,
          0.02,
          0.02
        ),
        darkJointMat
      );
      bootBase.rotation.x = Math.PI / 2;
      bootBase.position.set(0, -0.71, 0.05);
      pivot.add(bootBase);

      const bootToePlate = new THREE.Mesh(
        new THREE.BoxGeometry(bootW * 1.65, isTitan ? 0.1 : 0.07, 0.14),
        isTitan ? accentMat : isSolaris ? solarisGoldMat : heroArmorMat
      );
      bootToePlate.position.set(0, -0.67, 0.17);
      bootToePlate.rotation.x = 0.22;
      pivot.add(bootToePlate);
    }

    // --- Sculpted Chest Cuirass & Base Shoulders ---
    const abdomen = new THREE.Mesh(
      new THREE.CylinderGeometry(
        0.28 * spec.chestScaleX,
        0.24 * pelvisWidth,
        0.24,
        8
      ),
      undersuitMat
    );
    abdomen.position.y = 0.12;
    torsoBaseAnchor.add(abdomen);

    if (isTitan) {
      // TITAN-X: Heavy hulking broad sloped siege chestplate + blazing amber core grille
      const chestCuirass = new THREE.Mesh(
        createBeveledExtrude(
          [
            [-0.36, -0.02],
            [0.36, -0.02],
            [0.48, 0.32],
            [0.38, 0.6],
            [-0.38, 0.6],
            [-0.48, 0.32],
          ],
          0.44,
          0.055,
          0.055
        ),
        heroArmorMat
      );
      chestCuirass.position.set(0, 0.16, 0.02);
      torsoBaseAnchor.add(chestCuirass);

      // Sloped upper crimson-armored siege prow plate
      const siegeProw = new THREE.Mesh(
        createBeveledExtrude(
          [
            [-0.32, 0],
            [0.32, 0],
            [0.39, 0.28],
            [-0.39, 0.28],
          ],
          0.16,
          0.03,
          0.03
        ),
        accentMat
      );
      siegeProw.position.set(0, 0.35, 0.27);
      siegeProw.rotation.x = -0.2;
      torsoBaseAnchor.add(siegeProw);

      // Blazing Amber Core Grille (recessed furnace core behind 3 armored horizontal bars)
      const furnaceBack = new THREE.Mesh(
        new THREE.BoxGeometry(0.32, 0.19, 0.08),
        glowMat
      );
      furnaceBack.position.set(0, 0.48, 0.33);
      torsoBaseAnchor.add(furnaceBack);

      for (const barY of [0.43, 0.48, 0.53]) {
        const grilleBar = new THREE.Mesh(
          new THREE.BoxGeometry(0.36, 0.024, 0.045),
          darkJointMat
        );
        grilleBar.position.set(0, barY, 0.37);
        torsoBaseAnchor.add(grilleBar);
      }

      // Heavy armored fortress neck collar cowl
      const heavyCollar = new THREE.Mesh(
        new THREE.CylinderGeometry(0.32, 0.38, 0.22, 8),
        darkJointMat
      );
      heavyCollar.position.set(0, 0.74, -0.02);
      torsoBaseAnchor.add(heavyCollar);

      // Dual Angled Blast-Shields on TITAN-X Base Shoulders!
      for (const side of [-1, 1]) {
        const pauldronGroup = new THREE.Group();
        pauldronGroup.position.set(side * spec.shoulderX, 0.62, 0.0);
        pauldronGroup.rotation.z = -side * 0.22;
        torsoBaseAnchor.add(pauldronGroup);

        const heavyBase = new THREE.Mesh(
          createBeveledExtrude(
            [
              [-0.19, -0.18],
              [0.19, -0.18],
              [0.24, 0.08],
              [0.12, 0.24],
              [-0.12, 0.24],
              [-0.24, 0.08],
            ],
            0.44,
            0.035,
            0.035
          ),
          heroArmorMat
        );
        pauldronGroup.add(heavyBase);

        // Angled outer fortress blast-shield plate
        const blastShield = new THREE.Mesh(
          createBeveledExtrude(
            [
              [-0.08, -0.26],
              [0.08, -0.26],
              [0.11, 0.28],
              [-0.05, 0.34],
            ],
            0.48,
            0.025,
            0.025
          ),
          heroArmorMat
        );
        blastShield.position.set(side * 0.22, 0.04, 0.02);
        blastShield.rotation.z = -side * 0.14;
        pauldronGroup.add(blastShield);

        const shieldCrimsonBar = new THREE.Mesh(
          new THREE.BoxGeometry(0.06, 0.36, 0.44),
          accentMat
        );
        shieldCrimsonBar.position.set(side * 0.27, 0.05, 0.02);
        shieldCrimsonBar.rotation.z = -side * 0.14;
        pauldronGroup.add(shieldCrimsonBar);

        const shoulderVent = new THREE.Mesh(
          new THREE.BoxGeometry(0.14, 0.06, 0.26),
          glowMat
        );
        shoulderVent.position.set(0, 0.24, 0.02);
        pauldronGroup.add(shoulderVent);
      }
    } else if (isValkyrie) {
      // VALKYRIE-9: Sleek aerodynamic V-tapered obsidian-violet striker cuirass
      const chestCuirass = new THREE.Mesh(
        createBeveledExtrude(
          [
            [-0.2, 0.0],
            [0.2, 0.0],
            [0.34, 0.36],
            [0.24, 0.56],
            [0.0, 0.62],
            [-0.24, 0.56],
            [-0.34, 0.36],
          ],
          0.3,
          0.035,
          0.035
        ),
        heroArmorMat
      );
      chestCuirass.position.set(0, 0.18, 0.02);
      torsoBaseAnchor.add(chestCuirass);

      // Sharp V-chevrons framing a diamond neon-cyan reactor core
      const vTrim = new THREE.Mesh(
        createBeveledExtrude(
          [
            [0, 0.02],
            [0.24, 0.28],
            [0.18, 0.32],
            [0, 0.13],
            [-0.18, 0.32],
            [-0.24, 0.28],
          ],
          0.08,
          0.015,
          0.015
        ),
        accentMat
      );
      vTrim.position.set(0, 0.28, 0.18);
      torsoBaseAnchor.add(vTrim);

      const diamondCore = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.095, 0),
        glowMat
      );
      diamondCore.scale.set(0.85, 1.35, 0.55);
      diamondCore.position.set(0, 0.48, 0.22);
      torsoBaseAnchor.add(diamondCore);

      // Sleek high collar gorget
      const gorget = new THREE.Mesh(
        new THREE.CylinderGeometry(0.18, 0.24, 0.16, 6),
        darkJointMat
      );
      gorget.position.set(0, 0.72, -0.02);
      torsoBaseAnchor.add(gorget);

      // Swept razor shoulder fins
      for (const side of [-1, 1]) {
        const pauldronGroup = new THREE.Group();
        pauldronGroup.position.set(side * spec.shoulderX, 0.6, 0.0);
        pauldronGroup.rotation.z = -side * 0.18;
        torsoBaseAnchor.add(pauldronGroup);

        const aeroShell = new THREE.Mesh(
          createBeveledExtrude(
            [
              [-0.12, -0.1],
              [0.14, -0.06],
              [0.24, 0.16],
              [0.04, 0.18],
              [-0.14, 0.06],
            ],
            0.3,
            0.02,
            0.02
          ),
          heroArmorMat
        );
        if (side < 0) aeroShell.scale.x = -1;
        pauldronGroup.add(aeroShell);

        const neonEdge = new THREE.Mesh(
          new THREE.BoxGeometry(0.24, 0.032, 0.28),
          glowMat
        );
        neonEdge.position.set(side * 0.06, 0.13, 0);
        neonEdge.rotation.z = side * 0.28;
        pauldronGroup.add(neonEdge);
      }
    } else if (isSolaris) {
      // SOLARIS-0: Regal pearl-white & brushed solar-gold Dyson Sovereign chassis
      const chestCuirass = new THREE.Mesh(
        createBeveledExtrude(
          [
            [-0.24, 0.0],
            [0.24, 0.0],
            [0.37, 0.34],
            [0.27, 0.56],
            [0.0, 0.62],
            [-0.27, 0.56],
            [-0.37, 0.34],
          ],
          0.33,
          0.04,
          0.04
        ),
        heroArmorMat
      );
      chestCuirass.position.set(0, 0.18, 0.02);
      torsoBaseAnchor.add(chestCuirass);

      // Brushed solar-gold sovereign breastplate filigree framing the sternum
      const goldHarness = new THREE.Mesh(
        createBeveledExtrude(
          [
            [-0.18, 0.04],
            [0.18, 0.04],
            [0.3, 0.24],
            [0.22, 0.34],
            [0.0, 0.22],
            [-0.22, 0.34],
            [-0.3, 0.24],
          ],
          0.08,
          0.016,
          0.016
        ),
        solarisGoldMat
      );
      goldHarness.position.set(0, 0.24, 0.21);
      goldHarness.rotation.x = -0.1;
      torsoBaseAnchor.add(goldHarness);

      // Cyan-gold core reactor emblem (brushed gold Dyson ring + faceted cyan-gold sun core)
      const coreOuterRing = new THREE.Mesh(
        new THREE.TorusGeometry(0.115, 0.022, 8, 20),
        solarisGoldMat
      );
      coreOuterRing.position.set(0, 0.46, 0.26);
      torsoBaseAnchor.add(coreOuterRing);

      const coreCyanInner = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.082, 0),
        glowMat
      );
      coreCyanInner.scale.set(0.95, 1.18, 0.48);
      coreCyanInner.position.set(0, 0.46, 0.27);
      torsoBaseAnchor.add(coreCyanInner);

      const coreGoldSunPip = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.042, 0),
        solarisSunGlowMat
      );
      coreGoldSunPip.scale.set(1.0, 1.0, 0.55);
      coreGoldSunPip.position.set(0, 0.46, 0.295);
      torsoBaseAnchor.add(coreGoldSunPip);

      // High sovereign pearl-gold gorget collar
      const gorget = new THREE.Mesh(
        new THREE.CylinderGeometry(0.2, 0.26, 0.16, 8),
        darkJointMat
      );
      gorget.position.set(0, 0.72, -0.01);
      torsoBaseAnchor.add(gorget);

      const collarCrownRim = new THREE.Mesh(
        new THREE.TorusGeometry(0.22, 0.024, 6, 16),
        solarisGoldMat
      );
      collarCrownRim.rotation.x = Math.PI / 2;
      collarCrownRim.position.set(0, 0.78, -0.01);
      torsoBaseAnchor.add(collarCrownRim);

      // Sleek tapered pearl-white & brushed solar-gold sovereign shoulders
      for (const side of [-1, 1]) {
        const pauldronGroup = new THREE.Group();
        pauldronGroup.position.set(side * spec.shoulderX, 0.61, 0.0);
        pauldronGroup.rotation.z = -side * 0.22;
        torsoBaseAnchor.add(pauldronGroup);

        const taperedShell = new THREE.Mesh(
          createBeveledExtrude(
            [
              [-0.13, -0.11],
              [0.14, -0.08],
              [0.24, 0.12],
              [0.08, 0.21],
              [-0.12, 0.12],
            ],
            0.34,
            0.026,
            0.026
          ),
          heroArmorMat
        );
        if (side < 0) taperedShell.scale.x = -1;
        pauldronGroup.add(taperedShell);

        // Brushed solar-gold tapered outer ridge & winglet tip
        const goldRidge = new THREE.Mesh(
          createBeveledExtrude(
            [
              [-0.04, 0.02],
              [0.26, 0.16],
              [0.16, 0.24],
              [-0.06, 0.14],
            ],
            0.22,
            0.015,
            0.015
          ),
          solarisGoldMat
        );
        if (side < 0) goldRidge.scale.x = -1;
        goldRidge.position.set(side * 0.02, 0.05, 0);
        pauldronGroup.add(goldRidge);

        const shoulderAccent = new THREE.Mesh(
          new THREE.BoxGeometry(0.2, 0.028, 0.3),
          solarisSunGlowMat
        );
        shoulderAccent.position.set(side * 0.04, 0.03, 0);
        shoulderAccent.rotation.z = side * 0.24;
        pauldronGroup.add(shoulderAccent);
      }
    } else {
      // ECHO-7: Balanced white-titanium & amber tactical vanguard cuirass
      const chestCuirass = new THREE.Mesh(
        createBeveledExtrude(
          [
            [-0.27, 0.0],
            [0.27, 0.0],
            [0.37, 0.34],
            [0.25, 0.54],
            [-0.25, 0.54],
            [-0.37, 0.34],
          ],
          0.34,
          0.045,
          0.045
        ),
        heroArmorMat
      );
      chestCuirass.position.set(0, 0.18, 0.02);
      torsoBaseAnchor.add(chestCuirass);

      const chestShroud = new THREE.Mesh(
        createBeveledExtrude(
          [
            [-0.22, 0.0],
            [0.22, 0.0],
            [0.28, 0.24],
            [-0.28, 0.24],
          ],
          0.12,
          0.025,
          0.025
        ),
        undersuitMat
      );
      chestShroud.position.set(0, 0.36, 0.21);
      chestShroud.rotation.x = -0.14;
      torsoBaseAnchor.add(chestShroud);

      const reactorBezel = new THREE.Mesh(
        new THREE.CylinderGeometry(0.105, 0.12, 0.055, 8),
        darkJointMat
      );
      reactorBezel.rotation.x = Math.PI / 2;
      reactorBezel.position.set(0, 0.46, 0.26);
      torsoBaseAnchor.add(reactorBezel);

      const reactorCore = new THREE.Mesh(
        new THREE.CylinderGeometry(0.072, 0.072, 0.065, 8),
        glowMat
      );
      reactorCore.rotation.x = Math.PI / 2;
      reactorCore.position.set(0, 0.46, 0.27);
      torsoBaseAnchor.add(reactorCore);

      const gorget = new THREE.Mesh(
        new THREE.CylinderGeometry(0.21, 0.26, 0.14, 8),
        darkJointMat
      );
      gorget.position.set(0, 0.72, -0.01);
      torsoBaseAnchor.add(gorget);

      for (const side of [-1, 1]) {
        const pauldronGroup = new THREE.Group();
        pauldronGroup.position.set(side * spec.shoulderX, 0.59, 0.0);
        pauldronGroup.rotation.z = -side * 0.28;
        torsoBaseAnchor.add(pauldronGroup);

        const mainShell = new THREE.Mesh(
          createBeveledExtrude(
            [
              [-0.14, -0.12],
              [0.14, -0.12],
              [0.18, 0.06],
              [0.08, 0.17],
              [-0.08, 0.17],
              [-0.18, 0.06],
            ],
            0.34,
            0.03,
            0.03
          ),
          heroArmorMat
        );
        pauldronGroup.add(mainShell);

        const pauldronStripe = new THREE.Mesh(
          new THREE.BoxGeometry(0.32, 0.065, 0.37),
          accentMat
        );
        pauldronStripe.position.y = -0.04;
        pauldronGroup.add(pauldronStripe);

        const ridgeFin = new THREE.Mesh(
          new THREE.BoxGeometry(0.07, 0.09, 0.28),
          darkJointMat
        );
        ridgeFin.position.set(side * 0.04, 0.16, 0);
        pauldronGroup.add(ridgeFin);
      }
    }

    // --- Helmet / Head Assembly (Distinct Silhouettes!) ---
    if (isTitan) {
      // TITAN-X: Horned heavy siege visor helmet
      const helmetBase = new THREE.Mesh(
        new THREE.CylinderGeometry(0.23, 0.26, 0.36, 8),
        heroArmorMat
      );
      headBaseAnchor.add(helmetBase);

      const browCowl = new THREE.Mesh(
        new THREE.BoxGeometry(0.42, 0.13, 0.4),
        heroArmorMat
      );
      browCowl.position.set(0, 0.15, 0.04);
      browCowl.rotation.x = 0.1;
      headBaseAnchor.add(browCowl);

      const siegeCrest = new THREE.Mesh(
        new THREE.BoxGeometry(0.11, 0.1, 0.42),
        accentMat
      );
      siegeCrest.position.set(0, 0.24, -0.01);
      headBaseAnchor.add(siegeCrest);

      // Blazing heavy siege slit visor
      const visor = new THREE.Mesh(
        new THREE.CylinderGeometry(
          0.255,
          0.245,
          0.095,
          12,
          1,
          true,
          -Math.PI * 0.34,
          Math.PI * 0.68
        ),
        visorMat
      );
      visor.position.set(0, 0.02, 0.03);
      headBaseAnchor.add(visor);

      // Armored jaw plate
      const jawGuard = new THREE.Mesh(
        new THREE.BoxGeometry(0.32, 0.15, 0.24),
        darkJointMat
      );
      jawGuard.position.set(0, -0.1, 0.14);
      headBaseAnchor.add(jawGuard);

      // Twin heavy swept-forward siege horns!
      for (const side of [-1, 1]) {
        const horn = new THREE.Mesh(
          new THREE.ConeGeometry(0.052, 0.32, 6),
          accentMat
        );
        horn.position.set(side * 0.25, 0.21, 0.1);
        horn.rotation.x = Math.PI * 0.34;
        horn.rotation.z = -side * 0.42;
        headBaseAnchor.add(horn);
      }
    } else if (isValkyrie) {
      // VALKYRIE-9: Swept-back horned recon-crest helmet with razor neon-cyan visor
      const helmetBase = new THREE.Mesh(
        new THREE.CylinderGeometry(0.18, 0.19, 0.32, 8),
        heroArmorMat
      );
      headBaseAnchor.add(helmetBase);

      const aeroCrown = new THREE.Mesh(
        new THREE.ConeGeometry(0.21, 0.42, 6),
        heroArmorMat
      );
      aeroCrown.rotation.x = -Math.PI * 0.42;
      aeroCrown.position.set(0, 0.13, -0.08);
      headBaseAnchor.add(aeroCrown);

      // Razor neon-cyan V-visor
      const razorVisor = new THREE.Mesh(
        new THREE.CylinderGeometry(
          0.212,
          0.192,
          0.105,
          12,
          1,
          true,
          -Math.PI * 0.42,
          Math.PI * 0.84
        ),
        visorMat
      );
      razorVisor.position.set(0, 0.02, 0.03);
      headBaseAnchor.add(razorVisor);

      // Swept-back twin Valkyrie recon crest horns
      for (const side of [-1, 1]) {
        const crestBlade = new THREE.Mesh(
          createBeveledExtrude(
            [
              [0, 0],
              [0.06, -0.02],
              [0.04, 0.44],
              [-0.02, 0.38],
            ],
            0.035,
            0.008,
            0.008
          ),
          accentMat
        );
        crestBlade.position.set(side * 0.16, 0.12, -0.02);
        crestBlade.rotation.x = -0.82;
        crestBlade.rotation.z = -side * 0.36;
        headBaseAnchor.add(crestBlade);

        const hornGlow = new THREE.Mesh(
          new THREE.BoxGeometry(0.02, 0.3, 0.024),
          visorMat
        );
        hornGlow.position.set(side * 0.22, 0.22, -0.14);
        hornGlow.rotation.x = -0.82;
        hornGlow.rotation.z = -side * 0.36;
        headBaseAnchor.add(hornGlow);
      }
    } else if (isSolaris) {
      // SOLARIS-0: Regal pearl-white helm with crowned golden crest visor
      const helmetBase = new THREE.Mesh(
        new THREE.CylinderGeometry(0.19, 0.21, 0.33, 8),
        heroArmorMat
      );
      headBaseAnchor.add(helmetBase);

      const helmetDome = new THREE.Mesh(
        new THREE.SphereGeometry(0.205, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.56),
        heroArmorMat
      );
      helmetDome.position.y = 0.095;
      helmetDome.scale.set(0.98, 0.9, 1.14);
      headBaseAnchor.add(helmetDome);

      const chinGuard = new THREE.Mesh(
        new THREE.CylinderGeometry(0.135, 0.105, 0.12, 6),
        darkJointMat
      );
      chinGuard.position.set(0, -0.115, 0.115);
      headBaseAnchor.add(chinGuard);

      // Radiant golden panoramic sovereign visor
      const solarVisor = new THREE.Mesh(
        new THREE.CylinderGeometry(
          0.218,
          0.206,
          0.115,
          14,
          1,
          true,
          -Math.PI * 0.4,
          Math.PI * 0.8
        ),
        visorMat
      );
      solarVisor.position.set(0, 0.025, 0.024);
      headBaseAnchor.add(solarVisor);

      // Crowned golden brow diadem + central cyan-gold sun gem
      const browDiadem = new THREE.Mesh(
        new THREE.TorusGeometry(0.215, 0.02, 6, 16, Math.PI * 1.1),
        solarisGoldMat
      );
      browDiadem.rotation.x = Math.PI / 2;
      browDiadem.rotation.z = -Math.PI * 0.05;
      browDiadem.position.set(0, 0.14, 0.02);
      headBaseAnchor.add(browDiadem);

      const crownCenterSpire = new THREE.Mesh(
        new THREE.ConeGeometry(0.042, 0.24, 4),
        solarisGoldMat
      );
      crownCenterSpire.position.set(0, 0.26, 0.19);
      crownCenterSpire.rotation.x = -0.22;
      headBaseAnchor.add(crownCenterSpire);

      const crownGem = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.042, 0),
        glowMat
      );
      crownGem.position.set(0, 0.18, 0.22);
      headBaseAnchor.add(crownGem);

      // Twin swept brushed solar-gold sovereign crown wings
      for (const side of [-1, 1]) {
        const crestWing = new THREE.Mesh(
          createBeveledExtrude(
            [
              [0, 0],
              [0.28, 0.22],
              [0.2, 0.28],
              [-0.02, 0.07],
            ],
            0.026,
            0.006,
            0.006
          ),
          solarisGoldMat
        );
        if (side < 0) crestWing.scale.x = -1;
        crestWing.position.set(side * 0.04, 0.16, 0.18);
        crestWing.rotation.y = -side * 0.34;
        headBaseAnchor.add(crestWing);
      }

      const dorsalGoldCrest = new THREE.Mesh(
        new THREE.BoxGeometry(0.06, 0.085, 0.36),
        solarisGoldMat
      );
      dorsalGoldCrest.position.set(0, 0.26, -0.04);
      headBaseAnchor.add(dorsalGoldCrest);
    } else {
      // ECHO-7: Panoramic cyan visor helmet + amber crest + tactical comms antenna
      const helmetBase = new THREE.Mesh(
        new THREE.CylinderGeometry(0.2, 0.22, 0.34, 8),
        heroArmorMat
      );
      headBaseAnchor.add(helmetBase);

      const helmetCrown = new THREE.Mesh(
        new THREE.SphereGeometry(0.215, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.55),
        heroArmorMat
      );
      helmetCrown.position.y = 0.1;
      helmetCrown.scale.set(1.0, 0.85, 1.12);
      headBaseAnchor.add(helmetCrown);

      const helmetCrest = new THREE.Mesh(
        new THREE.BoxGeometry(0.08, 0.07, 0.38),
        accentMat
      );
      helmetCrest.position.set(0, 0.25, -0.02);
      headBaseAnchor.add(helmetCrest);

      const chinGuard = new THREE.Mesh(
        new THREE.CylinderGeometry(0.14, 0.11, 0.12, 6),
        darkJointMat
      );
      chinGuard.position.set(0, -0.12, 0.12);
      headBaseAnchor.add(chinGuard);

      const visor = new THREE.Mesh(
        new THREE.CylinderGeometry(
          0.228,
          0.218,
          0.135,
          14,
          1,
          true,
          -Math.PI * 0.38,
          Math.PI * 0.76
        ),
        visorMat
      );
      visor.position.set(0, 0.025, 0.02);
      headBaseAnchor.add(visor);

      const earPod = new THREE.Mesh(
        new THREE.CylinderGeometry(0.065, 0.065, 0.08, 8),
        darkJointMat
      );
      earPod.rotation.z = Math.PI / 2;
      earPod.position.set(-0.22, 0.02, -0.02);
      headBaseAnchor.add(earPod);

      const commsAntenna = new THREE.Mesh(
        new THREE.CylinderGeometry(0.012, 0.02, 0.38, 6),
        darkJointMat
      );
      commsAntenna.position.set(-0.24, 0.22, -0.05);
      commsAntenna.rotation.x = -0.22;
      commsAntenna.rotation.z = 0.1;
      headBaseAnchor.add(commsAntenna);

      const antennaLed = new THREE.Mesh(
        new THREE.SphereGeometry(0.026, 6, 6),
        visorMat
      );
      antennaLed.position.set(-0.26, 0.4, -0.09);
      headBaseAnchor.add(antennaLed);
    }

    // --- Dorsal Jump-Pack + Thrusters (+ Valkyrie-9 Base Dorsal Wing-Fins!) ---
    const packScaleX = isTitan ? 1.24 : isValkyrie ? 0.84 : 1.0;
    const packChassis = new THREE.Mesh(
      createBeveledExtrude(
        [
          [-0.24 * packScaleX, -0.22],
          [0.24 * packScaleX, -0.22],
          [0.27 * packScaleX, 0.16],
          [0.16 * packScaleX, 0.28],
          [-0.16 * packScaleX, 0.28],
          [-0.27 * packScaleX, 0.16],
        ],
        isTitan ? 0.28 : 0.22,
        0.03,
        0.03
      ),
      undersuitMat
    );
    jetpack.add(packChassis);

    const packTopTrim = new THREE.Mesh(
      new THREE.BoxGeometry(0.36 * packScaleX, 0.08, isTitan ? 0.3 : 0.25),
      accentMat
    );
    packTopTrim.position.y = 0.15;
    jetpack.add(packTopTrim);

    const packVent = new THREE.Mesh(
      new THREE.BoxGeometry(0.24 * packScaleX, 0.06, 0.05),
      glowMat
    );
    packVent.position.set(0, 0.01, isTitan ? -0.15 : -0.12);
    jetpack.add(packVent);

    if (isTitan) {
      // Twin heavy armored furnace exhaust stacks rising behind shoulders
      for (const side of [-1, 1]) {
        const stack = new THREE.Mesh(
          new THREE.CylinderGeometry(0.065, 0.085, 0.42, 6),
          weaponMetalMat
        );
        stack.position.set(side * 0.22, 0.34, -0.04);
        stack.rotation.x = -0.16;
        jetpack.add(stack);

        const stackGlow = new THREE.Mesh(
          new THREE.CylinderGeometry(0.045, 0.045, 0.05, 6),
          glowMat
        );
        stackGlow.position.set(side * 0.22, 0.55, -0.08);
        jetpack.add(stackGlow);
      }
    } else if (isValkyrie) {
      // VALKYRIE-9: Twin angular dorsal wing-fins even at base!
      for (const side of [-1, 1]) {
        const finGroup = new THREE.Group();
        finGroup.position.set(side * 0.18, 0.14, -0.06);
        finGroup.rotation.y = -side * 0.42;
        finGroup.rotation.z = -side * 0.32;
        jetpack.add(finGroup);

        const wingFin = new THREE.Mesh(
          createBeveledExtrude(
            [
              [0, -0.12],
              [0.64, 0.24],
              [0.54, 0.34],
              [0.14, 0.2],
              [0, 0.12],
            ],
            0.036,
            0.008,
            0.008
          ),
          heroArmorMat
        );
        if (side < 0) wingFin.scale.x = -1;
        finGroup.add(wingFin);

        const finGlowStrip = new THREE.Mesh(
          new THREE.BoxGeometry(0.56, 0.028, 0.048),
          glowMat
        );
        finGlowStrip.position.set(side * 0.32, 0.12, 0);
        finGlowStrip.rotation.z = side * 0.46;
        finGroup.add(finGlowStrip);
      }
    } else if (isSolaris) {
      // SOLARIS-0: Twin hovering brushed solar-gold Dyson collector mirror fins behind shoulders!
      for (const side of [-1, 1]) {
        const mirrorGroup = new THREE.Group();
        mirrorGroup.position.set(side * 0.44, 0.36, -0.14);
        mirrorGroup.rotation.y = -side * 0.36;
        mirrorGroup.rotation.z = -side * 0.14;
        jetpack.add(mirrorGroup);

        // Outer brushed solar-gold collector frame
        const outerFrame = new THREE.Mesh(
          createBeveledExtrude(
            [
              [0.0, -0.26],
              [0.34, -0.06],
              [0.44, 0.42],
              [0.14, 0.56],
              [-0.04, 0.22],
            ],
            0.04,
            0.012,
            0.012
          ),
          solarisGoldMat
        );
        if (side < 0) outerFrame.scale.x = -1;
        mirrorGroup.add(outerFrame);

        // Pearl-white inner reflective solar mirror facet
        const mirrorFace = new THREE.Mesh(
          createBeveledExtrude(
            [
              [0.04, -0.18],
              [0.28, -0.03],
              [0.36, 0.35],
              [0.15, 0.46],
              [0.01, 0.18],
            ],
            0.052,
            0.008,
            0.008
          ),
          heroArmorMat
        );
        if (side < 0) mirrorFace.scale.x = -1;
        mirrorGroup.add(mirrorFace);

        // Glowing golden-cyan solar collector energy spine
        const collectorVein = new THREE.Mesh(
          new THREE.BoxGeometry(0.032, 0.54, 0.066),
          solarisSunGlowMat
        );
        collectorVein.position.set(side * 0.19, 0.16, 0);
        collectorVein.rotation.z = -side * 0.24;
        mirrorGroup.add(collectorVein);

        const tipPrism = new THREE.Mesh(
          new THREE.OctahedronGeometry(0.048, 0),
          glowMat
        );
        tipPrism.scale.set(0.75, 1.45, 0.75);
        tipPrism.position.set(side * 0.28, 0.52, 0);
        mirrorGroup.add(tipPrism);

        if (side < 0) solarisMirrorLeft = mirrorGroup;
        else solarisMirrorRight = mirrorGroup;
      }
    }

    const bellPts = [
      new THREE.Vector2(0.04, 0.0),
      new THREE.Vector2(0.075, 0.04),
      new THREE.Vector2(0.095, 0.15),
      new THREE.Vector2(0.065, 0.18),
    ];
    const nozzleGeo = new THREE.LatheGeometry(bellPts, 10);

    for (const side of [-1, 1]) {
      const nozzleX = side * (isTitan ? 0.19 : 0.155);
      const nozzle = new THREE.Mesh(nozzleGeo, weaponMetalMat);
      nozzle.position.set(nozzleX, -0.32, -0.05);
      nozzle.rotation.x = Math.PI + 0.32;
      if (isTitan) nozzle.scale.setScalar(1.18);
      jetpack.add(nozzle);

      const flamePivot = new THREE.Group();
      flamePivot.position.set(nozzleX, -0.34, -0.08);
      flamePivot.rotation.x = 0.32;

      const outerConeGeo = new THREE.ConeGeometry(
        isValkyrie ? 0.075 : isTitan ? 0.115 : 0.095,
        isValkyrie ? 0.72 : 0.62,
        10
      );
      outerConeGeo.rotateX(Math.PI);
      outerConeGeo.translate(0, isValkyrie ? -0.36 : -0.31, 0);
      const outerCone = new THREE.Mesh(outerConeGeo, outerFlameMat);
      flamePivot.add(outerCone);

      const innerConeGeo = new THREE.ConeGeometry(
        isValkyrie ? 0.04 : 0.052,
        isValkyrie ? 0.5 : 0.42,
        8
      );
      innerConeGeo.rotateX(Math.PI);
      innerConeGeo.translate(0, isValkyrie ? -0.25 : -0.21, 0);
      const innerCone = new THREE.Mesh(innerConeGeo, innerFlameMat);
      flamePivot.add(innerCone);

      jetpack.add(flamePivot);
      thrusterCones.push(flamePivot);
    }

    // --- Articulated Arms (+ Valkyrie-9 Dual-Blade Forearm Emitters!) ---
    const armThick = isTitan ? 1.28 : isValkyrie ? 0.88 : 1.0;

    const rightUpperArm = new THREE.Mesh(
      new THREE.CylinderGeometry(0.08 * armThick, 0.07 * armThick, 0.28, 8),
      undersuitMat
    );
    rightUpperArm.rotation.x = Math.PI / 2 - 0.15;
    rightUpperArm.position.set(0.08, 0.03, 0.08);
    armsBaseAnchor.add(rightUpperArm);

    const rightForearm = new THREE.Mesh(
      new THREE.CylinderGeometry(0.075 * armThick, 0.068 * armThick, 0.28, 8),
      heroArmorMat
    );
    rightForearm.rotation.x = Math.PI / 2;
    rightForearm.position.set(0.03, -0.02, 0.28);
    armsBaseAnchor.add(rightForearm);

    const leftUpperArm = new THREE.Mesh(
      new THREE.CylinderGeometry(0.08 * armThick, 0.07 * armThick, 0.34, 8),
      undersuitMat
    );
    leftUpperArm.rotation.x = Math.PI / 2;
    leftUpperArm.rotation.z = -0.58;
    leftUpperArm.position.set(-0.46 - (spec.weaponX - 0.28) * 1.4, 0.02, 0.14);
    armsBaseAnchor.add(leftUpperArm);

    const leftForearm = new THREE.Mesh(
      new THREE.CylinderGeometry(0.072 * armThick, 0.064 * armThick, 0.34, 8),
      heroArmorMat
    );
    leftForearm.rotation.x = Math.PI / 2;
    leftForearm.rotation.z = -0.72;
    leftForearm.position.set(-0.22 - (spec.weaponX - 0.28) * 0.7, -0.04, 0.4);
    armsBaseAnchor.add(leftForearm);

    if (isValkyrie) {
      // Sleek dual-blade glowing neon-cyan forearm emitters on BOTH gauntlets!
      const rightBlade = new THREE.Mesh(
        createBeveledExtrude(
          [
            [0, -0.03],
            [0.035, 0],
            [0, 0.42],
            [-0.035, 0.06],
          ],
          0.02,
          0.005,
          0.005
        ),
        glowMat
      );
      rightBlade.rotation.x = Math.PI / 2;
      rightBlade.position.set(0.11, -0.01, 0.22);
      armsBaseAnchor.add(rightBlade);

      const leftBlade = new THREE.Mesh(
        createBeveledExtrude(
          [
            [0, -0.03],
            [0.035, 0],
            [0, 0.44],
            [-0.035, 0.06],
          ],
          0.02,
          0.005,
          0.005
        ),
        glowMat
      );
      leftBlade.rotation.x = Math.PI / 2;
      leftBlade.rotation.z = -0.72;
      leftBlade.position.set(-0.28, -0.03, 0.34);
      armsBaseAnchor.add(leftBlade);
    }

    // --- Base Weapon Receiver & Default Barrel Assembly ---
    const receiverScale = isTitan ? 1.2 : 1.0;
    const receiver = new THREE.Mesh(
      createBeveledExtrude(
        [
          [-0.07 * receiverScale, -0.09 * receiverScale],
          [0.07 * receiverScale, -0.09 * receiverScale],
          [0.08 * receiverScale, 0.06 * receiverScale],
          [0.05 * receiverScale, 0.11 * receiverScale],
          [-0.05 * receiverScale, 0.11 * receiverScale],
          [-0.08 * receiverScale, 0.06 * receiverScale],
        ],
        0.72,
        0.015,
        0.015
      ),
      weaponMetalMat
    );
    gunBaseAnchor.add(receiver);

    const upperShroud = new THREE.Mesh(
      new THREE.BoxGeometry(0.115 * receiverScale, 0.075, 0.48),
      heroArmorMat
    );
    upperShroud.position.set(0, 0.075 * receiverScale, 0.08);
    gunBaseAnchor.add(upperShroud);

    const opticHousing = new THREE.Mesh(
      new THREE.BoxGeometry(0.07, 0.07, 0.14),
      darkJointMat
    );
    opticHousing.position.set(0, 0.16 * receiverScale, -0.14);
    gunBaseAnchor.add(opticHousing);

    const energyMag = new THREE.Mesh(
      new THREE.BoxGeometry(0.075 * receiverScale, 0.22, 0.14),
      darkJointMat
    );
    energyMag.position.set(0, -0.15, 0.06);
    energyMag.rotation.x = 0.26;
    gunBaseAnchor.add(energyMag);

    const magStrip = new THREE.Mesh(
      new THREE.BoxGeometry(0.082 * receiverScale, 0.13, 0.038),
      glowMat
    );
    magStrip.position.set(0, -0.15, 0.1);
    magStrip.rotation.x = 0.26;
    gunBaseAnchor.add(magStrip);

    // Default front barrel group (hidden automatically when a weapon_core gear replaces it)
    const defaultFront = new THREE.Group();
    defaultFront.name = 'DefaultWeaponBarrel';
    gunBaseAnchor.add(defaultFront);
    baseGunFrontGroup = defaultFront;

    const plasmaRail = new THREE.Mesh(
      new THREE.BoxGeometry(0.055, 0.042, 0.64),
      glowMat
    );
    plasmaRail.position.set(0, 0.12 * receiverScale, 0.16);
    defaultFront.add(plasmaRail);

    const barrel = new THREE.Mesh(
      new THREE.CylinderGeometry(
        0.036 * receiverScale,
        0.042 * receiverScale,
        0.4,
        8
      ),
      weaponMetalMat
    );
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(0, 0.025, 0.52);
    defaultFront.add(barrel);

    const muzzleBrake = new THREE.Mesh(
      new THREE.CylinderGeometry(
        0.052 * receiverScale,
        0.046 * receiverScale,
        0.14,
        6
      ),
      darkJointMat
    );
    muzzleBrake.rotation.x = Math.PI / 2;
    muzzleBrake.position.set(0, 0.025, 0.72);
    defaultFront.add(muzzleBrake);

    const stabilizer = new THREE.Mesh(
      new THREE.CylinderGeometry(0.03, 0.034, 0.36, 6),
      darkJointMat
    );
    stabilizer.rotation.x = Math.PI / 2;
    stabilizer.position.set(0, -0.055, 0.36);
    defaultFront.add(stabilizer);

    enableShadows(pelvisMeshAnchor, true, true);
    enableShadows(leftLegPivot, true, true);
    enableShadows(rightLegPivot, true, true);
    enableShadows(torsoBaseAnchor, true, true);
    enableShadows(headBaseAnchor, true, true);
    enableShadows(jetpack, true, true);
    enableShadows(armsBaseAnchor, true, true);
    enableShadows(gunBaseAnchor, true, true);
    for (const coneGroup of thrusterCones) {
      disableShadowsOnTree(coneGroup);
    }

    syncCoreGlowBoost();
  };

  // --------------------------------------------------------------------------
  // 2. Rebuild 3D Equipment Attachments (`equippedGear` across 4 slots)
  // --------------------------------------------------------------------------
  const rebuildEquipmentAttachments = (
    equippedGear: Partial<Record<GearSlot, GearId>>
  ): void => {
    disposeObjectSubtree(weaponCoreAnchor);
    disposeObjectSubtree(chassisArmorAnchor);
    disposeObjectSubtree(headGearAnchor);
    disposeObjectSubtree(armsGearAnchor);
    disposeObjectSubtree(backUnitAnchor);
    disposeObjectSubtree(tacticalChipAnchor);
    gearFlashables = [];

    voidCannonSpinRing = null;
    solarPrismCore = null;
    funnelBitLeft = null;
    funnelBitRight = null;
    dysonHaloSpinGroup = null;
    dysonHaloOrbitGroup = null;
    orbitalPylonLeft = null;
    orbitalPylonRight = null;
    orbitalPylonGlowMats = [];
    jetWingGlowMats = [];
    chipHoloRingGroup = null;
    chipHoloInnerRing = null;
    singularityCubeGroup = null;
    singularityInnerCube = null;

    const spec = activeSpec;

    const mkGearMat = (
      params: THREE.MeshStandardMaterialParameters
    ): THREE.MeshStandardMaterial =>
      registerFlashable(gearFlashables, new THREE.MeshStandardMaterial(params));

    // ========================================================================
    // SLOT 1: WEAPON CORE (`weapon_core`)
    // ========================================================================
    const weaponGearId = equippedGear.weapon_core;
    const weaponConfig = weaponGearId ? EQUIPMENT[weaponGearId] : undefined;
    const weaponStyle: GearVisualStyle | undefined = weaponConfig?.visualStyle;

    if (baseGunFrontGroup) {
      baseGunFrontGroup.visible = !weaponStyle;
    }

    if (weaponStyle === 'rail_twin') {
      // Twin parallel extended glowing cyan plasma accelerator rails
      const railSteel = mkGearMat({
        color: '#253143',
        roughness: 0.26,
        metalness: 0.88,
      });
      const cyanPlasma = mkGearMat({
        color: '#e0f2fe',
        emissive: '#38bdf8',
        emissiveIntensity: 2.5,
        roughness: 0.1,
        metalness: 0.15,
      });

      for (const side of [-1, 1]) {
        const outerSpine = new THREE.Mesh(
          new THREE.BoxGeometry(0.044, 0.088, 0.86),
          railSteel
        );
        outerSpine.position.set(side * 0.072, 0.03, 0.52);
        weaponCoreAnchor.add(outerSpine);

        const innerRail = new THREE.Mesh(
          new THREE.BoxGeometry(0.024, 0.048, 0.88),
          cyanPlasma
        );
        innerRail.position.set(side * 0.044, 0.03, 0.54);
        weaponCoreAnchor.add(innerRail);

        const forkTip = new THREE.Mesh(
          new THREE.BoxGeometry(0.038, 0.068, 0.14),
          railSteel
        );
        forkTip.position.set(side * 0.074, 0.03, 0.94);
        weaponCoreAnchor.add(forkTip);
      }

      // 3 glowing accelerator capacitor bridges clamping the twin rails
      for (const bz of [0.28, 0.54, 0.78]) {
        const clamp = new THREE.Mesh(
          new THREE.BoxGeometry(0.185, 0.028, 0.055),
          railSteel
        );
        clamp.position.set(0, 0.082, bz);
        weaponCoreAnchor.add(clamp);

        const arcNode = new THREE.Mesh(
          new THREE.BoxGeometry(0.11, 0.022, 0.035),
          cyanPlasma
        );
        arcNode.position.set(0, 0.03, bz);
        weaponCoreAnchor.add(arcNode);
      }

      muzzleAnchor.position.set(0, 0.03, 0.98);
    } else if (weaponStyle === 'magma_barrel') {
      // Heavy molten-orange ribbed thermal cannon shroud with glowing magma vents
      const heatIron = mkGearMat({
        color: '#292524',
        roughness: 0.34,
        metalness: 0.86,
      });
      const magmaGlow = mkGearMat({
        color: '#ffedd5',
        emissive: '#f97316',
        emissiveIntensity: 2.75,
        roughness: 0.12,
        metalness: 0.1,
      });
      const crimsonArmor = mkGearMat({
        color: '#b91c1c',
        emissive: '#7f1d1d',
        emissiveIntensity: 0.25,
        roughness: 0.36,
        metalness: 0.65,
      });

      // Glowing molten inner thermal barrel
      const innerCore = new THREE.Mesh(
        new THREE.CylinderGeometry(0.062, 0.068, 0.72, 10),
        magmaGlow
      );
      innerCore.rotation.x = Math.PI / 2;
      innerCore.position.set(0, 0.03, 0.54);
      weaponCoreAnchor.add(innerCore);

      // Heavy armored thermal shroud + 5 cooling ribs
      const upperCowl = new THREE.Mesh(
        new THREE.BoxGeometry(0.16, 0.065, 0.64),
        crimsonArmor
      );
      upperCowl.position.set(0, 0.105, 0.44);
      weaponCoreAnchor.add(upperCowl);

      for (let i = 0; i < 5; i++) {
        const rib = new THREE.Mesh(
          new THREE.TorusGeometry(0.082, 0.02, 6, 12),
          heatIron
        );
        rib.position.set(0, 0.03, 0.28 + i * 0.13);
        weaponCoreAnchor.add(rib);
      }

      // Flared slag-vent muzzle crown
      const muzzleBell = new THREE.Mesh(
        new THREE.CylinderGeometry(0.092, 0.072, 0.14, 8),
        heatIron
      );
      muzzleBell.rotation.x = Math.PI / 2;
      muzzleBell.position.set(0, 0.03, 0.88);
      weaponCoreAnchor.add(muzzleBell);

      // Underbarrel pressurized thermal fuel canister
      const fuelTank = new THREE.Mesh(
        new THREE.CylinderGeometry(0.044, 0.044, 0.34, 8),
        heatIron
      );
      fuelTank.rotation.x = Math.PI / 2;
      fuelTank.position.set(0, -0.075, 0.46);
      weaponCoreAnchor.add(fuelTank);

      const fuelBand = new THREE.Mesh(
        new THREE.CylinderGeometry(0.048, 0.048, 0.12, 8),
        magmaGlow
      );
      fuelBand.rotation.x = Math.PI / 2;
      fuelBand.position.set(0, -0.075, 0.46);
      weaponCoreAnchor.add(fuelBand);

      muzzleAnchor.position.set(0, 0.03, 0.94);
    } else if (weaponStyle === 'cryo_conduit') {
      // Frosted cyan crystalline accelerator prongs + pressurized cryo canister
      const frostAlloy = mkGearMat({
        color: '#cbd5e1',
        roughness: 0.25,
        metalness: 0.72,
      });
      const cryoCrystal = mkGearMat({
        color: '#ecfeff',
        emissive: '#22d3ee',
        emissiveIntensity: 2.55,
        roughness: 0.08,
        metalness: 0.2,
      });

      const barrelCore = new THREE.Mesh(
        new THREE.CylinderGeometry(0.042, 0.052, 0.62, 8),
        frostAlloy
      );
      barrelCore.rotation.x = Math.PI / 2;
      barrelCore.position.set(0, 0.03, 0.5);
      weaponCoreAnchor.add(barrelCore);

      // 3 crystalline frost accelerator prongs radiating forward around barrel
      for (let i = 0; i < 3; i++) {
        const a = (i / 3) * Math.PI * 2 + Math.PI / 6;
        const prong = new THREE.Mesh(
          new THREE.ConeGeometry(0.032, 0.52, 5),
          cryoCrystal
        );
        prong.rotation.x = Math.PI / 2;
        prong.position.set(
          Math.cos(a) * 0.076,
          0.03 + Math.sin(a) * 0.076,
          0.66
        );
        weaponCoreAnchor.add(prong);
      }

      // Pressurized liquid-nitrogen cryo canister mounted on right side
      const canister = new THREE.Mesh(
        new THREE.CylinderGeometry(0.052, 0.052, 0.36, 10),
        frostAlloy
      );
      canister.rotation.x = Math.PI / 2;
      canister.position.set(0.115, 0.01, 0.26);
      weaponCoreAnchor.add(canister);

      const cryoCell = new THREE.Mesh(
        new THREE.CylinderGeometry(0.056, 0.056, 0.18, 10),
        cryoCrystal
      );
      cryoCell.rotation.x = Math.PI / 2;
      cryoCell.position.set(0.115, 0.01, 0.26);
      weaponCoreAnchor.add(cryoCell);

      const collarRing = new THREE.Mesh(
        new THREE.TorusGeometry(0.072, 0.016, 6, 16),
        cryoCrystal
      );
      collarRing.position.set(0, 0.03, 0.44);
      weaponCoreAnchor.add(collarRing);

      muzzleAnchor.position.set(0, 0.03, 0.96);
    } else if (weaponStyle === 'void_cannon') {
      // LEGENDARY: Colossal violet-gold void rail-cannon + spinning plasma ring!
      const voidObsidian = mkGearMat({
        color: '#1b1630',
        roughness: 0.26,
        metalness: 0.88,
      });
      const voidGold = mkGearMat({
        color: '#f5c451',
        roughness: 0.22,
        metalness: 0.92,
      });
      const voidPlasma = mkGearMat({
        color: '#f3e8ff',
        emissive: '#c084fc',
        emissiveIntensity: 2.9,
        roughness: 0.08,
        metalness: 0.12,
      });

      // Twin colossal sculpted obsidian-gold outer rails
      for (const side of [-1, 1]) {
        const railBody = new THREE.Mesh(
          new THREE.BoxGeometry(0.055, 0.115, 0.98),
          voidObsidian
        );
        railBody.position.set(side * 0.085, 0.03, 0.56);
        weaponCoreAnchor.add(railBody);

        const goldTrim = new THREE.Mesh(
          new THREE.BoxGeometry(0.062, 0.026, 0.88),
          voidGold
        );
        goldTrim.position.set(side * 0.085, 0.095, 0.54);
        weaponCoreAnchor.add(goldTrim);

        const violetStrip = new THREE.Mesh(
          new THREE.BoxGeometry(0.022, 0.052, 0.92),
          voidPlasma
        );
        violetStrip.position.set(side * 0.052, 0.03, 0.58);
        weaponCoreAnchor.add(violetStrip);
      }

      // Pulsing singularity sphere suspended in open barrel chamber
      const singularityCore = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.068, 1),
        voidPlasma
      );
      singularityCore.position.set(0, 0.03, 0.56);
      weaponCoreAnchor.add(singularityCore);

      // Slowly spinning floating golden-violet plasma ring around the barrel!
      const spinRingGroup = new THREE.Group();
      spinRingGroup.position.set(0, 0.03, 0.72);
      weaponCoreAnchor.add(spinRingGroup);
      voidCannonSpinRing = spinRingGroup;

      const plasmaRing = new THREE.Mesh(
        new THREE.TorusGeometry(0.165, 0.018, 8, 28),
        voidPlasma
      );
      spinRingGroup.add(plasmaRing);

      const goldOuterRing = new THREE.Mesh(
        new THREE.TorusGeometry(0.195, 0.012, 6, 24),
        voidGold
      );
      spinRingGroup.add(goldOuterRing);

      for (let i = 0; i < 3; i++) {
        const a = (i / 3) * Math.PI * 2;
        const prism = new THREE.Mesh(
          new THREE.OctahedronGeometry(0.028, 0),
          voidPlasma
        );
        prism.position.set(Math.cos(a) * 0.195, Math.sin(a) * 0.195, 0);
        spinRingGroup.add(prism);
      }

      muzzleAnchor.position.set(0, 0.03, 1.06);
    } else if (weaponStyle === 'solar_prism') {
      // V6 LEGENDARY: Tri-crystal golden prism barrel with glowing azure-gold central emitter core
      const prismPearlMat = mkGearMat({
        color: '#f1f5f9',
        roughness: 0.24,
        metalness: 0.74,
      });
      const prismGoldMat = mkGearMat({
        color: '#f5c451',
        emissive: '#78350f',
        emissiveIntensity: 0.18,
        roughness: 0.2,
        metalness: 0.92,
      });
      const prismGoldCrystalMat = mkGearMat({
        color: '#fef08a',
        emissive: '#f59e0b',
        emissiveIntensity: 1.25,
        roughness: 0.12,
        metalness: 0.3,
      });
      const prismAzureCoreMat = mkGearMat({
        color: '#e0f2fe',
        emissive: '#38bdf8',
        emissiveIntensity: 1.35,
        roughness: 0.08,
        metalness: 0.2,
      });

      // Pearl-white & gold containment collar rings
      for (const cz of [0.24, 0.56, 0.84]) {
        const collar = new THREE.Mesh(
          new THREE.TorusGeometry(0.088, 0.014, 6, 18),
          cz === 0.56 ? prismGoldMat : prismPearlMat
        );
        collar.position.set(0, 0.03, cz);
        weaponCoreAnchor.add(collar);
      }

      // 3 radially spaced (120 deg) faceted golden prism crystal rails forming tri-crystal barrel
      for (let i = 0; i < 3; i++) {
        const a = (i / 3) * Math.PI * 2 + Math.PI / 6;
        const rx = Math.cos(a) * 0.082;
        const ry = 0.03 + Math.sin(a) * 0.082;

        const goldSpine = new THREE.Mesh(
          new THREE.CylinderGeometry(0.02, 0.028, 0.78, 3),
          prismGoldMat
        );
        goldSpine.rotation.x = Math.PI / 2;
        goldSpine.rotation.z = a;
        goldSpine.position.set(rx, ry, 0.56);
        weaponCoreAnchor.add(goldSpine);

        const crystalTip = new THREE.Mesh(
          new THREE.ConeGeometry(0.026, 0.26, 4),
          prismGoldCrystalMat
        );
        crystalTip.rotation.x = Math.PI / 2;
        crystalTip.position.set(rx * 0.92, 0.03 + Math.sin(a) * 0.075, 0.94);
        weaponCoreAnchor.add(crystalTip);
      }

      // Rotating glowing azure-gold central emitter core inside the tri-crystal cage
      const coreGroup = new THREE.Group();
      coreGroup.position.set(0, 0.03, 0.58);
      weaponCoreAnchor.add(coreGroup);
      solarPrismCore = coreGroup;

      const azureRod = new THREE.Mesh(
        new THREE.CylinderGeometry(0.032, 0.032, 0.66, 6),
        prismAzureCoreMat
      );
      azureRod.rotation.x = Math.PI / 2;
      coreGroup.add(azureRod);

      const coreFocusDiamond = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.056, 0),
        prismGoldCrystalMat
      );
      coreFocusDiamond.scale.set(0.85, 0.85, 1.85);
      coreFocusDiamond.position.z = 0.2;
      coreGroup.add(coreFocusDiamond);

      muzzleAnchor.position.set(0, 0.03, 1.04);
    } else {
      muzzleAnchor.position.set(0, 0.025, 0.82);
    }

    // ========================================================================
    // SLOT 2: CHASSIS ARMOR (`chassis_armor`)
    // ========================================================================
    const chassisGearId = equippedGear.chassis_armor;
    const chassisConfig = chassisGearId ? EQUIPMENT[chassisGearId] : undefined;
    const chassisStyle: GearVisualStyle | undefined = chassisConfig?.visualStyle;

    if (chassisStyle === 'reactive_plates') {
      // Sloped crimson-steel reactive blast-armor plates bolted onto chest & shoulders
      const eraPBR = getSciFiArmorPBR('#7f1d1d', '#f59e0b', true);
      const eraCrimsonMat = mkGearMat({
        color: '#dc2626',
        map: eraPBR.map,
        bumpMap: eraPBR.bumpMap,
        bumpScale: 0.035,
        roughnessMap: eraPBR.roughnessMap,
        roughness: 0.36,
        metalness: 0.72,
      });
      const boltSteelMat = mkGearMat({
        color: '#cbd5e1',
        roughness: 0.25,
        metalness: 0.9,
      });

      // Layered sloped chest reactive ERA bricks
      const zFront = 0.29 * spec.chestScaleZ;
      for (const side of [-1, 1]) {
        const chestBrick = new THREE.Mesh(
          new THREE.BoxGeometry(0.21 * spec.chestScaleX, 0.18, 0.075),
          eraCrimsonMat
        );
        chestBrick.position.set(side * 0.17 * spec.chestScaleX, 0.44, zFront);
        chestBrick.rotation.y = side * 0.24;
        chestBrick.rotation.x = -0.18;
        chassisArmorAnchor.add(chestBrick);

        const bolt = new THREE.Mesh(
          new THREE.CylinderGeometry(0.022, 0.022, 0.09, 6),
          boltSteelMat
        );
        bolt.rotation.x = Math.PI / 2;
        bolt.position.set(side * 0.17 * spec.chestScaleX, 0.44, zFront + 0.02);
        chassisArmorAnchor.add(bolt);

        // Sloped reactive shoulder ERA shield brick
        const shoulderBrick = new THREE.Mesh(
          new THREE.BoxGeometry(0.14, 0.24, 0.38),
          eraCrimsonMat
        );
        shoulderBrick.position.set(side * (spec.shoulderX + 0.14), 0.64, 0.02);
        shoulderBrick.rotation.z = -side * 0.32;
        chassisArmorAnchor.add(shoulderBrick);

        const shoulderCap = new THREE.Mesh(
          new THREE.BoxGeometry(0.26, 0.065, 0.34),
          boltSteelMat
        );
        shoulderCap.position.set(side * (spec.shoulderX + 0.04), 0.77, 0.0);
        shoulderCap.rotation.z = -side * 0.2;
        chassisArmorAnchor.add(shoulderCap);
      }
    } else if (chassisStyle === 'titan_pauldrons') {
      // Massive angled twin fortress-shield shoulder pauldrons with hazard chevrons
      const hazardPBR = getSciFiArmorPBR('#334155', '#f59e0b', true);
      const fortressMat = mkGearMat({
        color: '#64748b',
        map: hazardPBR.map,
        bumpMap: hazardPBR.bumpMap,
        bumpScale: 0.04,
        roughnessMap: hazardPBR.roughnessMap,
        roughness: 0.38,
        metalness: 0.8,
      });
      const hazardYellowMat = mkGearMat({
        color: '#f59e0b',
        emissive: '#92400e',
        emissiveIntensity: 0.22,
        roughness: 0.34,
        metalness: 0.45,
      });
      const heavyTrimMat = mkGearMat({
        color: '#1e293b',
        roughness: 0.4,
        metalness: 0.86,
      });

      for (const side of [-1, 1]) {
        const shieldGroup = new THREE.Group();
        shieldGroup.position.set(side * (spec.shoulderX + 0.16), 0.68, 0.02);
        shieldGroup.rotation.z = -side * 0.18;
        chassisArmorAnchor.add(shieldGroup);

        const bastionTower = new THREE.Mesh(
          createBeveledExtrude(
            [
              [-0.14, -0.32],
              [0.14, -0.32],
              [0.18, 0.24],
              [0.04, 0.38],
              [-0.14, 0.32],
            ],
            0.52,
            0.035,
            0.035
          ),
          fortressMat
        );
        if (side < 0) bastionTower.scale.x = -1;
        shieldGroup.add(bastionTower);

        // High-visibility hazard chevron skirt band
        const hazardBand = new THREE.Mesh(
          new THREE.BoxGeometry(0.24, 0.11, 0.54),
          hazardYellowMat
        );
        hazardBand.position.set(side * 0.04, -0.18, 0);
        shieldGroup.add(hazardBand);

        // Heavy steel bumper stripes
        for (const zOff of [-0.14, 0.0, 0.14]) {
          const stripe = new THREE.Mesh(
            new THREE.BoxGeometry(0.26, 0.12, 0.048),
            heavyTrimMat
          );
          stripe.position.set(side * 0.04, -0.18, zOff);
          stripe.rotation.x = 0.45;
          shieldGroup.add(stripe);
        }

        // Top fortress crest ridge
        const topBar = new THREE.Mesh(
          new THREE.BoxGeometry(0.2, 0.075, 0.48),
          heavyTrimMat
        );
        topBar.position.set(0, 0.34, 0);
        shieldGroup.add(topBar);
      }

      // Heavy armored front sternum collar guard
      const collarShield = new THREE.Mesh(
        new THREE.BoxGeometry(0.46 * spec.chestScaleX, 0.16, 0.12),
        fortressMat
      );
      collarShield.position.set(0, 0.62, 0.26 * spec.chestScaleZ);
      collarShield.rotation.x = -0.25;
      chassisArmorAnchor.add(collarShield);
    } else if (chassisStyle === 'stealth_fins') {
      // Swept dark-carbon aerodynamic stealth blades jutting from shoulders & forearms
      const carbonMat = mkGearMat({
        color: '#181c28',
        roughness: 0.32,
        metalness: 0.76,
      });
      const tealEdgeMat = mkGearMat({
        color: '#ccfbf1',
        emissive: '#2dd4bf',
        emissiveIntensity: 2.0,
        roughness: 0.14,
        metalness: 0.2,
      });

      for (const side of [-1, 1]) {
        // Dual tiered swept carbon shoulder stealth fins
        for (const [tierIdx, yOff] of [0.68, 0.8].entries()) {
          const fin = new THREE.Mesh(
            createBeveledExtrude(
              [
                [0, -0.06],
                [0.44 - tierIdx * 0.08, 0.18],
                [0.32 - tierIdx * 0.06, 0.26],
                [0, 0.1],
              ],
              0.04,
              0.01,
              0.01
            ),
            carbonMat
          );
          if (side < 0) fin.scale.x = -1;
          fin.position.set(side * (spec.shoulderX + 0.02), yOff, -0.02);
          fin.rotation.y = -side * 0.48;
          chassisArmorAnchor.add(fin);

          const edgeGlow = new THREE.Mesh(
            new THREE.BoxGeometry(0.36 - tierIdx * 0.06, 0.022, 0.048),
            tealEdgeMat
          );
          edgeGlow.position.set(
            side * (spec.shoulderX + 0.18),
            yOff + 0.11,
            -0.12
          );
          edgeGlow.rotation.y = -side * 0.48;
          edgeGlow.rotation.z = side * 0.42;
          chassisArmorAnchor.add(edgeGlow);
        }
      }

      // Swept stealth carbon blades mounted on forearms (armsGearAnchor!)
      const rFin = new THREE.Mesh(
        createBeveledExtrude(
          [
            [0, -0.18],
            [0.14, -0.02],
            [0.08, 0.16],
            [0, 0.14],
          ],
          0.026,
          0.006,
          0.006
        ),
        carbonMat
      );
      rFin.rotation.x = Math.PI / 2;
      rFin.position.set(0.11, -0.02, 0.26);
      armsGearAnchor.add(rFin);

      const lFin = new THREE.Mesh(
        createBeveledExtrude(
          [
            [0, -0.18],
            [-0.14, -0.02],
            [-0.08, 0.16],
            [0, 0.14],
          ],
          0.026,
          0.006,
          0.006
        ),
        carbonMat
      );
      lFin.rotation.x = Math.PI / 2;
      lFin.rotation.z = -0.72;
      lFin.position.set(-0.27, -0.04, 0.36);
      armsGearAnchor.add(lFin);
    } else if (chassisStyle === 'solar_gold') {
      // LEGENDARY: Gleaming royal Solar-Gold (#f5c451 metalness 0.9, roughness 0.22)
      // ornate chest & shoulder armor plates + radiant golden helmet crest!
      const solarGoldMat = mkGearMat({
        color: '#f5c451',
        emissive: '#92400e',
        emissiveIntensity: 0.22,
        roughness: 0.22,
        metalness: 0.9,
      });
      const solarGlowMat = mkGearMat({
        color: '#fef9c3',
        emissive: '#facc15',
        emissiveIntensity: 2.35,
        roughness: 0.1,
        metalness: 0.25,
      });

      // Ornate Solar-Gold winged chest breastplate overlay
      const chestAegis = new THREE.Mesh(
        createBeveledExtrude(
          [
            [-0.24 * spec.chestScaleX, 0.0],
            [0.24 * spec.chestScaleX, 0.0],
            [0.36 * spec.chestScaleX, 0.26],
            [0.28 * spec.chestScaleX, 0.42],
            [0.0, 0.34],
            [-0.28 * spec.chestScaleX, 0.42],
            [-0.36 * spec.chestScaleX, 0.26],
          ],
          0.09,
          0.022,
          0.022
        ),
        solarGoldMat
      );
      chestAegis.position.set(0, 0.26, 0.26 * spec.chestScaleZ);
      chestAegis.rotation.x = -0.1;
      chassisArmorAnchor.add(chestAegis);

      const sunCoreRing = new THREE.Mesh(
        new THREE.TorusGeometry(0.11, 0.022, 8, 20),
        solarGoldMat
      );
      sunCoreRing.position.set(0, 0.48, 0.33 * spec.chestScaleZ);
      chassisArmorAnchor.add(sunCoreRing);

      // Regal Solar-Gold layered winged shoulder pauldrons
      for (const side of [-1, 1]) {
        const pauldron = new THREE.Group();
        pauldron.position.set(side * (spec.shoulderX + 0.06), 0.66, 0.0);
        pauldron.rotation.z = -side * 0.22;
        chassisArmorAnchor.add(pauldron);

        const goldMantle = new THREE.Mesh(
          createBeveledExtrude(
            [
              [-0.17, -0.16],
              [0.17, -0.16],
              [0.24, 0.08],
              [0.14, 0.24],
              [-0.14, 0.24],
              [-0.24, 0.08],
            ],
            0.42,
            0.032,
            0.032
          ),
          solarGoldMat
        );
        pauldron.add(goldMantle);

        // Upturned golden wing-filigree crest tip
        const wingCrest = new THREE.Mesh(
          createBeveledExtrude(
            [
              [0, 0],
              [0.26, 0.26],
              [0.14, 0.32],
              [-0.04, 0.1],
            ],
            0.08,
            0.015,
            0.015
          ),
          solarGoldMat
        );
        if (side < 0) wingCrest.scale.x = -1;
        wingCrest.position.set(side * 0.1, 0.14, -0.02);
        pauldron.add(wingCrest);

        const gemBar = new THREE.Mesh(
          new THREE.BoxGeometry(0.18, 0.042, 0.44),
          solarGlowMat
        );
        gemBar.position.set(side * 0.04, 0.06, 0);
        pauldron.add(gemBar);
      }

      // Radiant Golden Helmet V-Crest Crown mounted directly on `headGearAnchor`!
      const crownCenter = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.065, 0),
        solarGlowMat
      );
      crownCenter.position.set(0, 0.2, 0.23);
      headGearAnchor.add(crownCenter);

      for (const side of [-1, 1]) {
        const vFin = new THREE.Mesh(
          createBeveledExtrude(
            [
              [0, 0],
              [0.34, 0.22],
              [0.26, 0.28],
              [-0.02, 0.07],
            ],
            0.032,
            0.008,
            0.008
          ),
          solarGoldMat
        );
        if (side < 0) vFin.scale.x = -1;
        vFin.position.set(0, 0.17, 0.21);
        vFin.rotation.y = -side * 0.25;
        headGearAnchor.add(vFin);
      }

      const dorsalPlume = new THREE.Mesh(
        new THREE.BoxGeometry(0.055, 0.11, 0.38),
        solarGoldMat
      );
      dorsalPlume.position.set(0, 0.29, -0.02);
      headGearAnchor.add(dorsalPlume);
    } else if (chassisStyle === 'dyson_plate') {
      // V6 LEGENDARY: Layered white-gold Dyson sovereign shoulder shields + glowing golden chest ring/prism
      const dysonPearlMat = mkGearMat({
        color: '#f1f5f9',
        roughness: 0.24,
        metalness: 0.72,
      });
      const dysonGoldMat = mkGearMat({
        color: '#f5c451',
        emissive: '#78350f',
        emissiveIntensity: 0.16,
        roughness: 0.2,
        metalness: 0.92,
      });
      const dysonGoldGlowMat = mkGearMat({
        color: '#fef08a',
        emissive: '#fde047',
        emissiveIntensity: 1.3,
        roughness: 0.12,
        metalness: 0.22,
      });
      const dysonAzureGlowMat = mkGearMat({
        color: '#e0f2fe',
        emissive: '#38bdf8',
        emissiveIntensity: 1.3,
        roughness: 0.1,
        metalness: 0.2,
      });

      // Layered white-gold Dyson sovereign chest harness + glowing golden ring/prism
      const chestPlate = new THREE.Mesh(
        createBeveledExtrude(
          [
            [-0.26 * spec.chestScaleX, 0.0],
            [0.26 * spec.chestScaleX, 0.0],
            [0.37 * spec.chestScaleX, 0.24],
            [0.26 * spec.chestScaleX, 0.42],
            [0.0, 0.36],
            [-0.26 * spec.chestScaleX, 0.42],
            [-0.37 * spec.chestScaleX, 0.24],
          ],
          0.085,
          0.02,
          0.02
        ),
        dysonPearlMat
      );
      chestPlate.position.set(0, 0.25, 0.26 * spec.chestScaleZ);
      chestPlate.rotation.x = -0.09;
      chassisArmorAnchor.add(chestPlate);

      const goldenChestRing = new THREE.Mesh(
        new THREE.TorusGeometry(0.135, 0.024, 8, 24),
        dysonGoldGlowMat
      );
      goldenChestRing.position.set(0, 0.46, 0.33 * spec.chestScaleZ);
      chassisArmorAnchor.add(goldenChestRing);

      const goldenChestFrame = new THREE.Mesh(
        new THREE.TorusGeometry(0.168, 0.016, 6, 8),
        dysonGoldMat
      );
      goldenChestFrame.position.set(0, 0.46, 0.32 * spec.chestScaleZ);
      chassisArmorAnchor.add(goldenChestFrame);

      const chestPrism = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.068, 0),
        dysonAzureGlowMat
      );
      chestPrism.scale.set(0.85, 1.35, 0.55);
      chestPrism.position.set(0, 0.46, 0.35 * spec.chestScaleZ);
      chassisArmorAnchor.add(chestPrism);

      // Layered white-gold Dyson sovereign shoulder shields
      for (const side of [-1, 1]) {
        const shieldGroup = new THREE.Group();
        shieldGroup.position.set(side * (spec.shoulderX + 0.1), 0.66, 0.0);
        shieldGroup.rotation.z = -side * 0.2;
        chassisArmorAnchor.add(shieldGroup);

        // Inner brushed-gold tier
        const innerGoldTier = new THREE.Mesh(
          createBeveledExtrude(
            [
              [-0.14, -0.18],
              [0.16, -0.16],
              [0.22, 0.14],
              [0.06, 0.26],
              [-0.14, 0.16],
            ],
            0.44,
            0.025,
            0.025
          ),
          dysonGoldMat
        );
        if (side < 0) innerGoldTier.scale.x = -1;
        shieldGroup.add(innerGoldTier);

        // Outer sculpted pearl-white sovereign shield plate
        const outerWhiteTier = new THREE.Mesh(
          createBeveledExtrude(
            [
              [-0.08, -0.22],
              [0.14, -0.18],
              [0.24, 0.18],
              [0.1, 0.32],
              [-0.06, 0.2],
            ],
            0.4,
            0.022,
            0.022
          ),
          dysonPearlMat
        );
        if (side < 0) outerWhiteTier.scale.x = -1;
        outerWhiteTier.position.set(side * 0.11, 0.04, 0.02);
        outerWhiteTier.rotation.z = -side * 0.1;
        shieldGroup.add(outerWhiteTier);

        // Glowing golden energy channel recessed along shield edge
        const goldChannel = new THREE.Mesh(
          new THREE.BoxGeometry(0.04, 0.34, 0.36),
          dysonGoldGlowMat
        );
        goldChannel.position.set(side * 0.19, 0.04, 0.02);
        goldChannel.rotation.z = -side * 0.16;
        shieldGroup.add(goldChannel);
      }
    }

    // ========================================================================
    // SLOT 3: BACK UNIT (`back_unit`)
    // ========================================================================
    const backGearId = equippedGear.back_unit;
    const backConfig = backGearId ? EQUIPMENT[backGearId] : undefined;
    const backStyle: GearVisualStyle | undefined = backConfig?.visualStyle;
    const backZ = spec.packZ - 0.12;

    if (backStyle === 'jet_wings') {
      // Swept twin glowing cyan vector-thruster wing-blades with bright plasma trailing edges
      const wingAlloyMat = mkGearMat({
        color: '#dbe6f2',
        roughness: 0.28,
        metalness: 0.72,
      });
      const wingDarkMat = mkGearMat({
        color: '#1e293b',
        roughness: 0.36,
        metalness: 0.84,
      });
      const plasmaEdgeMat = mkGearMat({
        color: '#e0f2fe',
        emissive: '#38bdf8',
        emissiveIntensity: 2.4,
        roughness: 0.1,
        metalness: 0.15,
      });
      jetWingGlowMats.push(plasmaEdgeMat);

      for (const side of [-1, 1]) {
        const wingPivot = new THREE.Group();
        wingPivot.position.set(side * 0.2, 0.56, backZ);
        wingPivot.rotation.y = -side * 0.32;
        wingPivot.rotation.z = side * 0.12;
        backUnitAnchor.add(wingPivot);

        // Main swept titanium wing-blade
        const mainBlade = new THREE.Mesh(
          createBeveledExtrude(
            [
              [0, -0.14],
              [0.86, 0.28],
              [0.74, 0.44],
              [0.24, 0.26],
              [0, 0.14],
            ],
            0.055,
            0.012,
            0.012
          ),
          wingAlloyMat
        );
        if (side < 0) mainBlade.scale.x = -1;
        wingPivot.add(mainBlade);

        // Lower secondary aero stabilizer blade
        const subBlade = new THREE.Mesh(
          createBeveledExtrude(
            [
              [0.04, -0.18],
              [0.62, -0.26],
              [0.54, -0.12],
              [0.04, -0.06],
            ],
            0.04,
            0.01,
            0.01
          ),
          wingDarkMat
        );
        if (side < 0) subBlade.scale.x = -1;
        wingPivot.add(subBlade);

        // Vector-thruster engine pod mounted mid-wing
        const thrusterPod = new THREE.Mesh(
          new THREE.CylinderGeometry(0.065, 0.085, 0.3, 8),
          wingDarkMat
        );
        thrusterPod.rotation.x = Math.PI / 2;
        thrusterPod.position.set(side * 0.32, 0.04, -0.04);
        wingPivot.add(thrusterPod);

        const thrusterGlow = new THREE.Mesh(
          new THREE.CylinderGeometry(0.052, 0.025, 0.14, 8),
          plasmaEdgeMat
        );
        thrusterGlow.rotation.x = Math.PI / 2;
        thrusterGlow.position.set(side * 0.32, 0.04, -0.22);
        wingPivot.add(thrusterGlow);

        // Bright glowing plasma trailing-edge blade
        const trailBlade = new THREE.Mesh(
          createBeveledExtrude(
            [
              [0.08, -0.15],
              [0.94, 0.24],
              [0.86, 0.3],
              [0.08, -0.08],
            ],
            0.024,
            0.005,
            0.005
          ),
          plasmaEdgeMat
        );
        if (side < 0) trailBlade.scale.x = -1;
        trailBlade.position.set(0, -0.02, -0.04);
        wingPivot.add(trailBlade);
      }
    } else if (backStyle === 'funnel_bits') {
      // 2 Autonomous Hovering Glowing Funnel Bit Turrets orbiting smoothly left & right of shoulders!
      const funnelHullMat = mkGearMat({
        color: '#25213e',
        roughness: 0.28,
        metalness: 0.84,
      });
      const funnelTrimMat = mkGearMat({
        color: '#cbd5e1',
        roughness: 0.3,
        metalness: 0.78,
      });
      const funnelGlowMat = mkGearMat({
        color: '#f3e8ff',
        emissive: '#a855f7',
        emissiveIntensity: 2.55,
        roughness: 0.1,
        metalness: 0.15,
      });
      const funnelCyanMat = mkGearMat({
        color: '#cffafe',
        emissive: '#22d3ee',
        emissiveIntensity: 2.3,
        roughness: 0.1,
        metalness: 0.15,
      });

      // Dorsal magnetic docking rack on back pack
      const dockRack = new THREE.Mesh(
        new THREE.BoxGeometry(0.46, 0.12, 0.1),
        funnelHullMat
      );
      dockRack.position.set(0, 0.66, backZ);
      backUnitAnchor.add(dockRack);

      const dockGlow = new THREE.Mesh(
        new THREE.BoxGeometry(0.32, 0.04, 0.12),
        funnelGlowMat
      );
      dockGlow.position.set(0, 0.66, backZ);
      backUnitAnchor.add(dockGlow);

      const buildFunnelBit = (): THREE.Group => {
        const bit = new THREE.Group();

        const hull = new THREE.Mesh(
          createBeveledExtrude(
            [
              [-0.08, -0.06],
              [0.08, -0.06],
              [0.12, 0.02],
              [0.0, 0.1],
              [-0.12, 0.02],
            ],
            0.38,
            0.015,
            0.015
          ),
          funnelHullMat
        );
        bit.add(hull);

        // Twin swept mini-wings on each funnel drone
        for (const ws of [-1, 1]) {
          const w = new THREE.Mesh(
            new THREE.BoxGeometry(0.14, 0.024, 0.24),
            funnelTrimMat
          );
          w.position.set(ws * 0.12, 0.01, -0.02);
          w.rotation.z = -ws * 0.36;
          bit.add(w);
        }

        // Glowing dorsal energy core + forward twin laser prongs
        const core = new THREE.Mesh(
          new THREE.BoxGeometry(0.06, 0.04, 0.32),
          funnelGlowMat
        );
        core.position.set(0, 0.06, 0.02);
        bit.add(core);

        for (const ps of [-0.045, 0.045]) {
          const prong = new THREE.Mesh(
            new THREE.CylinderGeometry(0.014, 0.02, 0.16, 6),
            funnelCyanMat
          );
          prong.rotation.x = Math.PI / 2;
          prong.position.set(ps, 0.0, 0.24);
          bit.add(prong);
        }

        // Bottom levitation emitter ring
        const hoverRing = new THREE.Mesh(
          new THREE.TorusGeometry(0.065, 0.014, 6, 16),
          funnelCyanMat
        );
        hoverRing.rotation.x = Math.PI / 2;
        hoverRing.position.set(0, -0.09, 0);
        bit.add(hoverRing);

        return bit;
      };

      const leftBit = buildFunnelBit();
      leftBit.position.set(-(spec.shoulderX + 0.44), 0.92, -0.08);
      backUnitAnchor.add(leftBit);
      funnelBitLeft = leftBit;

      const rightBit = buildFunnelBit();
      rightBit.position.set(spec.shoulderX + 0.44, 0.92, -0.08);
      backUnitAnchor.add(rightBit);
      funnelBitRight = rightBit;
    } else if (backStyle === 'missile_pod') {
      // Dual shoulder-mounted armored 6-tube micro-missile pods with glowing amber warhead tips
      const podPBR = getSciFiArmorPBR('#334155', '#fb923c', true);
      const podArmorMat = mkGearMat({
        color: '#64748b',
        map: podPBR.map,
        bumpMap: podPBR.bumpMap,
        bumpScale: 0.035,
        roughnessMap: podPBR.roughnessMap,
        roughness: 0.38,
        metalness: 0.78,
      });
      const tubeDarkMat = mkGearMat({
        color: '#111827',
        roughness: 0.5,
        metalness: 0.75,
      });
      const warheadGlowMat = mkGearMat({
        color: '#ffedd5',
        emissive: '#fb923c',
        emissiveIntensity: 2.45,
        roughness: 0.14,
        metalness: 0.2,
      });

      for (const side of [-1, 1]) {
        // Articulated dorsal mounting arm rising behind shoulders
        const arm = new THREE.Mesh(
          new THREE.BoxGeometry(0.08, 0.34, 0.1),
          tubeDarkMat
        );
        arm.position.set(side * (spec.shoulderX * 0.65), 0.72, backZ + 0.04);
        arm.rotation.z = -side * 0.38;
        backUnitAnchor.add(arm);

        const podGroup = new THREE.Group();
        podGroup.position.set(side * (spec.shoulderX + 0.04), 0.96, backZ + 0.08);
        podGroup.rotation.x = -0.14;
        podGroup.rotation.y = side * 0.06;
        backUnitAnchor.add(podGroup);

        // Chunky armored launcher casing
        const casing = new THREE.Mesh(
          createBeveledExtrude(
            [
              [-0.17, -0.12],
              [0.17, -0.12],
              [0.17, 0.12],
              [-0.17, 0.12],
            ],
            0.32,
            0.022,
            0.022
          ),
          podArmorMat
        );
        podGroup.add(casing);

        // Recessed front launch face
        const facePlate = new THREE.Mesh(
          new THREE.BoxGeometry(0.31, 0.21, 0.03),
          tubeDarkMat
        );
        facePlate.position.set(0, 0, 0.165);
        podGroup.add(facePlate);

        // 6 micro-missile tubes (3 columns x 2 rows) with glowing amber warheads!
        for (let row = 0; row < 2; row++) {
          for (let col = 0; col < 3; col++) {
            const mx = (col - 1) * 0.095;
            const my = (row - 0.5) * 0.095;

            const tubeRim = new THREE.Mesh(
              new THREE.CylinderGeometry(0.038, 0.038, 0.04, 8),
              tubeDarkMat
            );
            tubeRim.rotation.x = Math.PI / 2;
            tubeRim.position.set(mx, my, 0.18);
            podGroup.add(tubeRim);

            const warhead = new THREE.Mesh(
              new THREE.ConeGeometry(0.028, 0.075, 8),
              warheadGlowMat
            );
            warhead.rotation.x = Math.PI / 2;
            warhead.position.set(mx, my, 0.215);
            podGroup.add(warhead);
          }
        }
      }
    } else if (backStyle === 'dyson_halo') {
      // LEGENDARY: Spinning Miniature Golden-Cyan Dyson Energy Ring behind upper back
      // with 4 orbiting glowing plasma prism nodes!
      const dysonGoldMat = mkGearMat({
        color: '#f5c451',
        emissive: '#a16207',
        emissiveIntensity: 0.28,
        roughness: 0.2,
        metalness: 0.92,
      });
      const dysonCyanMat = mkGearMat({
        color: '#e0f2fe',
        emissive: '#38bdf8',
        emissiveIntensity: 2.6,
        roughness: 0.1,
        metalness: 0.15,
      });
      const dysonSolarMat = mkGearMat({
        color: '#fef08a',
        emissive: '#facc15',
        emissiveIntensity: 2.75,
        roughness: 0.1,
        metalness: 0.2,
      });

      // Dorsal spine pylon mounting the Dyson Halo cleanly behind upper torso
      const spinePylon = new THREE.Mesh(
        new THREE.CylinderGeometry(0.045, 0.07, 0.42, 6),
        dysonGoldMat
      );
      spinePylon.position.set(0, 0.7, backZ - 0.02);
      spinePylon.rotation.x = -0.25;
      backUnitAnchor.add(spinePylon);

      const haloCenter = new THREE.Group();
      haloCenter.position.set(0, 0.88, backZ - 0.16);
      backUnitAnchor.add(haloCenter);

      // Spinning Dyson segmented gold & cyan ring
      const spinGroup = new THREE.Group();
      haloCenter.add(spinGroup);
      dysonHaloSpinGroup = spinGroup;

      const outerGoldRing = new THREE.Mesh(
        new THREE.TorusGeometry(0.62, 0.042, 10, 36),
        dysonGoldMat
      );
      spinGroup.add(outerGoldRing);

      const innerCyanRing = new THREE.Mesh(
        new THREE.TorusGeometry(0.54, 0.022, 8, 36),
        dysonCyanMat
      );
      spinGroup.add(innerCyanRing);

      // 8 sculpted golden Dyson collector fins around the ring rim
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        const fin = new THREE.Mesh(
          new THREE.BoxGeometry(0.11, 0.055, 0.065),
          dysonGoldMat
        );
        fin.position.set(Math.cos(a) * 0.65, Math.sin(a) * 0.65, 0);
        fin.rotation.z = a;
        spinGroup.add(fin);
      }

      // 4 orbiting glowing plasma prism nodes counter-revolving around the halo!
      const orbitGroup = new THREE.Group();
      haloCenter.add(orbitGroup);
      dysonHaloOrbitGroup = orbitGroup;

      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * Math.PI * 2;
        const node = new THREE.Group();
        node.position.set(Math.cos(a) * 0.78, Math.sin(a) * 0.78, 0.04);

        const prism = new THREE.Mesh(
          new THREE.OctahedronGeometry(0.075, 0),
          i % 2 === 0 ? dysonSolarMat : dysonCyanMat
        );
        prism.scale.set(0.75, 1.35, 0.75);
        prism.rotation.z = a + Math.PI / 2;
        node.add(prism);

        orbitGroup.add(node);
      }
    } else if (backStyle === 'orbital_array') {
      // V6 LEGENDARY: Twin tall hovering vertical violet-gold orbital laser pylons flanking behind shoulders
      const arrayObsidianMat = mkGearMat({
        color: '#1b1630',
        roughness: 0.28,
        metalness: 0.86,
      });
      const arrayGoldMat = mkGearMat({
        color: '#f5c451',
        emissive: '#78350f',
        emissiveIntensity: 0.16,
        roughness: 0.22,
        metalness: 0.9,
      });
      const arrayVioletGlowMat = mkGearMat({
        color: '#fae8ff',
        emissive: '#e879f9',
        emissiveIntensity: 1.2,
        roughness: 0.1,
        metalness: 0.18,
      });
      const arrayGoldTipMat = mkGearMat({
        color: '#fef08a',
        emissive: '#f59e0b',
        emissiveIntensity: 1.25,
        roughness: 0.12,
        metalness: 0.25,
      });
      orbitalPylonGlowMats.push(arrayVioletGlowMat, arrayGoldTipMat);

      // Compact dorsal relay bracket mounted on jump-pack
      const relayBridge = new THREE.Mesh(
        new THREE.BoxGeometry(0.52, 0.12, 0.1),
        arrayObsidianMat
      );
      relayBridge.position.set(0, 0.64, backZ);
      backUnitAnchor.add(relayBridge);

      const relayStrip = new THREE.Mesh(
        new THREE.BoxGeometry(0.38, 0.036, 0.12),
        arrayVioletGlowMat
      );
      relayStrip.position.set(0, 0.64, backZ);
      backUnitAnchor.add(relayStrip);

      const buildOrbitalPylon = (): THREE.Group => {
        const pylon = new THREE.Group();

        // Tall faceted obsidian vertical spire
        const shaft = new THREE.Mesh(
          new THREE.CylinderGeometry(0.055, 0.082, 1.08, 6),
          arrayObsidianMat
        );
        pylon.add(shaft);

        // Brushed gold vertical rail flanges
        for (const fs of [-1, 1]) {
          const flange = new THREE.Mesh(
            new THREE.BoxGeometry(0.024, 0.94, 0.14),
            arrayGoldMat
          );
          flange.position.set(fs * 0.068, 0.02, 0);
          pylon.add(flange);
        }

        // Glowing violet orbital laser channel down front & back
        const laserVein = new THREE.Mesh(
          new THREE.BoxGeometry(0.044, 0.86, 0.16),
          arrayVioletGlowMat
        );
        pylon.add(laserVein);

        // 2 Golden stabilizer collar rings
        for (const ry of [-0.26, 0.28]) {
          const ring = new THREE.Mesh(
            new THREE.TorusGeometry(0.105, 0.016, 6, 16),
            arrayGoldMat
          );
          ring.rotation.x = Math.PI / 2;
          ring.position.y = ry;
          pylon.add(ring);
        }

        // Sharp pulsing emitter tip crown at pylon top
        const emitterTip = new THREE.Mesh(
          new THREE.OctahedronGeometry(0.088, 0),
          arrayVioletGlowMat
        );
        emitterTip.scale.set(0.72, 1.75, 0.72);
        emitterTip.position.y = 0.68;
        pylon.add(emitterTip);

        const tipCollar = new THREE.Mesh(
          new THREE.ConeGeometry(0.068, 0.14, 6),
          arrayGoldTipMat
        );
        tipCollar.rotation.x = Math.PI;
        tipCollar.position.y = 0.56;
        pylon.add(tipCollar);

        // Lower stabilization counter-tip
        const lowerTip = new THREE.Mesh(
          new THREE.ConeGeometry(0.056, 0.18, 6),
          arrayGoldMat
        );
        lowerTip.rotation.x = Math.PI;
        lowerTip.position.y = -0.62;
        pylon.add(lowerTip);

        return pylon;
      };

      const leftPylon = buildOrbitalPylon();
      leftPylon.position.set(-(spec.shoulderX + 0.3), 1.06, backZ - 0.12);
      leftPylon.rotation.z = 0.1;
      backUnitAnchor.add(leftPylon);
      orbitalPylonLeft = leftPylon;

      const rightPylon = buildOrbitalPylon();
      rightPylon.position.set(spec.shoulderX + 0.3, 1.06, backZ - 0.12);
      rightPylon.rotation.z = -0.1;
      backUnitAnchor.add(rightPylon);
      orbitalPylonRight = rightPylon;
    }

    // ========================================================================
    // SLOT 4: TACTICAL CHIP (`tactical_chip`) -> Left Shoulder Holo Telemetry!
    // ========================================================================
    const chipGearId = equippedGear.tactical_chip;
    const chipConfig = chipGearId ? EQUIPMENT[chipGearId] : undefined;

    if (chipConfig && chipConfig.visualStyle === 'chip_singularity') {
      // V6 LEGENDARY: Floating rotating cyan-gold holographic quantum cube orbiting
      // slightly above the Mech's right shoulder/helmet!
      const emitterBaseMat = mkGearMat({
        color: '#f1f5f9',
        roughness: 0.26,
        metalness: 0.76,
      });
      const emitterGoldMat = mkGearMat({
        color: '#f5c451',
        emissive: '#78350f',
        emissiveIntensity: 0.15,
        roughness: 0.22,
        metalness: 0.9,
      });

      const mountX = spec.shoulderX + 0.08;
      const mountY = 0.84;
      const mountZ = 0.06;

      // Compact pearl-gold holo-projector relay on right shoulder ridge
      const pod = new THREE.Mesh(
        new THREE.CylinderGeometry(0.05, 0.064, 0.075, 6),
        emitterBaseMat
      );
      pod.position.set(mountX, mountY, mountZ);
      tacticalChipAnchor.add(pod);

      const podTrim = new THREE.Mesh(
        new THREE.TorusGeometry(0.055, 0.012, 6, 12),
        emitterGoldMat
      );
      podTrim.rotation.x = Math.PI / 2;
      podTrim.position.set(mountX, mountY + 0.03, mountZ);
      tacticalChipAnchor.add(podTrim);

      // Floating rotating cyan-gold holographic quantum cube above right shoulder/helmet
      const cubeGroup = new THREE.Group();
      cubeGroup.position.set(mountX + 0.08, mountY + 0.34, mountZ);
      tacticalChipAnchor.add(cubeGroup);
      singularityCubeGroup = cubeGroup;

      const goldHoloMat = new THREE.MeshBasicMaterial({
        color: '#facc15',
        transparent: true,
        opacity: 0.88,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const cyanHoloMat = new THREE.MeshBasicMaterial({
        color: '#38bdf8',
        transparent: true,
        opacity: 0.82,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });

      // Outer golden holographic quantum wireframe cube
      const outerBoxGeo = new THREE.BoxGeometry(0.19, 0.19, 0.19);
      const outerEdgesGeo = new THREE.EdgesGeometry(outerBoxGeo);
      outerBoxGeo.dispose();
      const outerWireMat = new THREE.LineBasicMaterial({
        color: '#fde047',
        transparent: true,
        opacity: 0.92,
      });
      const outerWireCube = new THREE.LineSegments(outerEdgesGeo, outerWireMat);
      cubeGroup.add(outerWireCube);

      // Translucent cyan holographic shell inside wireframe
      const translucentShell = new THREE.Mesh(
        new THREE.BoxGeometry(0.165, 0.165, 0.165),
        new THREE.MeshBasicMaterial({
          color: '#38bdf8',
          transparent: true,
          opacity: 0.24,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
          side: THREE.DoubleSide,
        })
      );
      cubeGroup.add(translucentShell);

      // Counter-rotating inner solid cyan-gold quantum core cube
      const innerCube = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.068, 0),
        cyanHoloMat
      );
      cubeGroup.add(innerCube);
      singularityInnerCube = innerCube;

      // Tilted golden-cyan quantum orbital ring framing the cube
      const orbitRing = new THREE.Mesh(
        new THREE.TorusGeometry(0.165, 0.011, 6, 24),
        goldHoloMat
      );
      orbitRing.rotation.x = Math.PI * 0.36;
      orbitRing.rotation.y = 0.4;
      cubeGroup.add(orbitRing);

      disableShadowsOnTree(cubeGroup);
    } else if (chipConfig) {
      const chipAccent = chipConfig.accentColor;
      const isLegendaryChip = chipConfig.rarity === 'legendary';

      const emitterBaseMat = mkGearMat({
        color: '#1e293b',
        roughness: 0.32,
        metalness: 0.86,
      });
      const emitterLedMat = mkGearMat({
        color: '#ffffff',
        emissive: chipAccent,
        emissiveIntensity: 2.4,
        roughness: 0.12,
        metalness: 0.2,
      });

      const mountX = -(spec.shoulderX + 0.06);
      const mountY = 0.82;
      const mountZ = 0.08;

      // Compact metallic holo-projector pod clamped onto left shoulder ridge
      const pod = new THREE.Mesh(
        new THREE.CylinderGeometry(0.052, 0.068, 0.08, 6),
        emitterBaseMat
      );
      pod.position.set(mountX, mountY, mountZ);
      tacticalChipAnchor.add(pod);

      const lens = new THREE.Mesh(
        new THREE.CylinderGeometry(0.036, 0.036, 0.025, 8),
        emitterLedMat
      );
      lens.position.set(mountX, mountY + 0.045, mountZ);
      tacticalChipAnchor.add(lens);

      // Floating holographic telemetry ring & cone
      const holoGroup = new THREE.Group();
      holoGroup.position.set(mountX, mountY + 0.2, mountZ);
      tacticalChipAnchor.add(holoGroup);
      chipHoloRingGroup = holoGroup;

      const holoMat = new THREE.MeshBasicMaterial({
        color: chipAccent,
        transparent: true,
        opacity: 0.85,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
      });

      const holoOuterRing = new THREE.Mesh(
        new THREE.TorusGeometry(0.145, 0.015, 6, 24),
        holoMat
      );
      holoOuterRing.rotation.x = Math.PI / 2;
      holoGroup.add(holoOuterRing);

      // 4 tick markers around the telemetry ring
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * Math.PI * 2;
        const tick = new THREE.Mesh(
          new THREE.BoxGeometry(0.045, 0.014, 0.018),
          holoMat
        );
        tick.position.set(Math.cos(a) * 0.175, 0, Math.sin(a) * 0.175);
        tick.rotation.y = -a;
        holoGroup.add(tick);
      }

      // Inner spinning diamond / secondary ring
      const innerObj = new THREE.Mesh(
        isLegendaryChip
          ? new THREE.TorusGeometry(0.095, 0.012, 6, 20)
          : new THREE.OctahedronGeometry(0.055, 0),
        holoMat
      );
      if (isLegendaryChip) {
        innerObj.rotation.x = 0.7;
      }
      holoGroup.add(innerObj);
      chipHoloInnerRing = innerObj;

      // Subtle holographic projection beam cone connecting pod -> ring
      const beamConeMat = new THREE.MeshBasicMaterial({
        color: chipAccent,
        transparent: true,
        opacity: 0.24,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
      });
      const beamCone = new THREE.Mesh(
        new THREE.ConeGeometry(0.14, 0.18, 12, 1, true),
        beamConeMat
      );
      beamCone.rotation.x = Math.PI;
      beamCone.position.y = -0.09;
      holoGroup.add(beamCone);

      disableShadowsOnTree(holoGroup);
    }

    enableShadows(weaponCoreAnchor, true, true);
    enableShadows(chassisArmorAnchor, true, true);
    enableShadows(headGearAnchor, true, true);
    enableShadows(armsGearAnchor, true, true);
    enableShadows(backUnitAnchor, true, true);
    enableShadows(tacticalChipAnchor, true, true);
    if (chipHoloRingGroup) disableShadowsOnTree(chipHoloRingGroup);
    if (singularityCubeGroup) disableShadowsOnTree(singularityCubeGroup);

    if (currentHitFlash > 0.001) {
      applyHitFlash(currentHitFlash);
    }
  };

  // --------------------------------------------------------------------------
  // 2B. Rebuild Forging Star Visual Trim (`equipmentRanks` totalRank 0..12)
  // --------------------------------------------------------------------------
  const rebuildForgingStars = (
    equippedGear: Partial<Record<GearSlot, GearId>>,
    equipmentRanks?: Partial<Record<GearId, number>>
  ): void => {
    disposeObjectSubtree(forgingStarsAnchor);
    forgingOrbitGroup = null;
    forgingStarPips = [];

    if (!equipmentRanks) return;

    let totalRank = 0;
    for (const gearId of Object.values(equippedGear)) {
      if (!gearId) continue;
      const r = equipmentRanks[gearId];
      if (typeof r === 'number' && Number.isFinite(r)) {
        totalRank += Math.max(0, Math.min(3, Math.floor(r)));
      }
    }

    if (totalRank < 1) return;

    // 1..4 subtle orbiting golden forged star pips scaled by total forged rank (1..12)
    const pipCount = Math.min(4, Math.ceil(totalRank / 3));
    const intensity = Math.min(1.35, 0.95 + (totalRank / 12) * 0.4);

    const pipGoldMat = new THREE.MeshStandardMaterial({
      color: '#fde68a',
      emissive: '#f59e0b',
      emissiveIntensity: intensity,
      roughness: 0.16,
      metalness: 0.72,
    });
    const pipAccentMat = new THREE.MeshStandardMaterial({
      color: '#fef3c7',
      emissive: '#fbbf24',
      emissiveIntensity: Math.min(1.35, intensity + 0.05),
      roughness: 0.14,
      metalness: 0.65,
    });

    const orbitGroup = new THREE.Group();
    orbitGroup.position.y = 1.38; // Waist/torso height around ~1.35x Mech
    forgingStarsAnchor.add(orbitGroup);
    forgingOrbitGroup = orbitGroup;

    const orbitRadius = activeSpec.id === 'titan_x' ? 1.06 : 0.92;

    for (let i = 0; i < pipCount; i++) {
      const a = (i / pipCount) * Math.PI * 2;
      const holder = new THREE.Group();
      holder.position.set(Math.cos(a) * orbitRadius, 0, Math.sin(a) * orbitRadius);

      const diamond = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.072, 0),
        i % 2 === 0 ? pipGoldMat : pipAccentMat
      );
      diamond.scale.set(0.75, 1.38, 0.75);
      holder.add(diamond);

      // Tiny equatorial gold collar around each forged pip at higher forge totals
      if (totalRank >= 6) {
        const pipRim = new THREE.Mesh(
          new THREE.TorusGeometry(0.088, 0.008, 6, 14),
          pipGoldMat
        );
        pipRim.rotation.x = Math.PI / 2;
        holder.add(pipRim);
      }

      orbitGroup.add(holder);
      forgingStarPips.push(holder);
    }

    disableShadowsOnTree(forgingStarsAnchor);
  };

  // --------------------------------------------------------------------------
  // 3. Rebuild 4-Tier Visual Evolution Layer (`0 | 1 | 2 | 3`)
  // --------------------------------------------------------------------------
  const rebuildEvolutionLayer = (tier: 0 | 1 | 2 | 3): void => {
    disposeObjectSubtree(torsoEvoAnchor);
    disposeObjectSubtree(armsEvoAnchor);
    disposeObjectSubtree(worldEvoAnchor);
    evoFlashables = [];

    evoChevronGroup = null;
    evoCoreBloomSprite = null;
    evoHoloWingMats = [];
    evoWingLeftPivot = null;
    evoWingRightPivot = null;
    evoTier2GroundRing = null;
    evoApexOrbitGroup = null;
    evoApexShards = [];
    evoApexRingGroup = null;
    evoApexAuraMat = null;

    syncCoreGlowBoost();

    if (tier === 0) return;

    const spec = activeSpec;
    const mechAccent = MECHS[currentMechId].accentColor;
    const evoColorHex = tier >= 3 ? '#facc15' : mechAccent;
    const evoSecondaryHex = tier >= 3 ? '#38bdf8' : spec.glowHex;

    // ------------------------------------------------------------------------
    // TIER 1 (Lv.4–6, EVO I): Shoulder Holographic Energy Chevrons +
    // Brighter Chest Core Bloom + Subtle Glowing Forearm Emitters
    // ------------------------------------------------------------------------
    const chevronMat = new THREE.MeshBasicMaterial({
      color: evoColorHex,
      transparent: true,
      opacity: 0.88,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });

    const chevGroup = new THREE.Group();
    chevGroup.name = 'EvoTier1Chevrons';
    torsoEvoAnchor.add(chevGroup);
    evoChevronGroup = chevGroup;

    const chevShape = new THREE.Shape();
    chevShape.moveTo(0, 0.16);
    chevShape.lineTo(0.16, 0.02);
    chevShape.lineTo(0.11, -0.02);
    chevShape.lineTo(0, 0.085);
    chevShape.lineTo(-0.11, -0.02);
    chevShape.lineTo(-0.16, 0.02);
    chevShape.closePath();

    const chevGeo = new THREE.ShapeGeometry(chevShape);

    for (const side of [-1, 1]) {
      const shoulderStack = new THREE.Group();
      shoulderStack.position.set(side * (spec.shoulderX + 0.08), 0.96, 0.02);
      shoulderStack.rotation.z = -side * 0.28;
      chevGroup.add(shoulderStack);

      const lowerChev = new THREE.Mesh(chevGeo, chevronMat);
      shoulderStack.add(lowerChev);

      if (tier >= 2) {
        const upperChev = new THREE.Mesh(chevGeo, chevronMat);
        upperChev.position.y = 0.13;
        upperChev.scale.setScalar(0.78);
        shoulderStack.add(upperChev);
      }
    }

    // Additive chest arc-reactor bloom sprite
    const coreBloomMat = new THREE.SpriteMaterial({
      map: getGlowSpriteTexture(),
      color: evoSecondaryHex,
      transparent: true,
      opacity: 0.52 + tier * 0.12,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const coreBloom = new THREE.Sprite(coreBloomMat);
    coreBloom.position.set(0, 0.47, 0.38 * spec.chestScaleZ);
    const bloomSize = 0.65 + tier * 0.14;
    coreBloom.scale.set(bloomSize, bloomSize, 1);
    torsoEvoAnchor.add(coreBloom);
    evoCoreBloomSprite = coreBloom;

    // Subtle glowing forearm emitter rings on both gauntlets
    const forearmEmitMat = registerFlashable(
      evoFlashables,
      new THREE.MeshStandardMaterial({
        color: '#ffffff',
        emissive: evoSecondaryHex,
        emissiveIntensity: 2.3 + tier * 0.35,
        roughness: 0.12,
        metalness: 0.2,
      })
    );

    const rRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.084, 0.015, 6, 16),
      forearmEmitMat
    );
    rRing.position.set(0.03, -0.02, 0.3);
    armsEvoAnchor.add(rRing);

    const lRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.08, 0.015, 6, 16),
      forearmEmitMat
    );
    lRing.rotation.y = -0.72;
    lRing.position.set(-0.22 - (spec.weaponX - 0.28) * 0.7, -0.04, 0.4);
    armsEvoAnchor.add(lRing);

    // ------------------------------------------------------------------------
    // TIER 2 (Lv.7–9, EVO II): Dramatic Swept Translucent Holographic Dorsal
    // Energy Wings (createHoloShieldMaterial) + Elevated Secondary Ground Ring
    // ------------------------------------------------------------------------
    if (tier >= 2) {
      const wingHoloMat = createHoloShieldMaterial(
        tier >= 3 ? '#38bdf8' : mechAccent,
        tier >= 3 ? 0.68 : 0.56
      );
      wingHoloMat.uniforms.uHexScale.value = 7.5;
      evoHoloWingMats.push(wingHoloMat);

      const accentWingMat = createHoloShieldMaterial(
        tier >= 3 ? '#facc15' : spec.glowHex,
        tier >= 3 ? 0.58 : 0.44
      );
      accentWingMat.uniforms.uHexScale.value = 10.0;
      evoHoloWingMats.push(accentWingMat);

      const primaryWingShape = new THREE.Shape();
      primaryWingShape.moveTo(0.0, 0.0);
      primaryWingShape.lineTo(0.45, 0.42);
      primaryWingShape.lineTo(1.26, 0.68);
      primaryWingShape.lineTo(1.06, 0.32);
      primaryWingShape.lineTo(0.84, 0.12);
      primaryWingShape.lineTo(0.24, -0.08);
      primaryWingShape.closePath();

      const secondaryWingShape = new THREE.Shape();
      secondaryWingShape.moveTo(0.0, -0.04);
      secondaryWingShape.lineTo(0.86, 0.06);
      secondaryWingShape.lineTo(1.02, -0.18);
      secondaryWingShape.lineTo(0.54, -0.26);
      secondaryWingShape.lineTo(0.06, -0.18);
      secondaryWingShape.closePath();

      const primaryWingGeo = new THREE.ShapeGeometry(primaryWingShape);
      normalizePlanarUVs(primaryWingGeo);
      const secondaryWingGeo = new THREE.ShapeGeometry(secondaryWingShape);
      normalizePlanarUVs(secondaryWingGeo);

      for (const side of [-1, 1]) {
        const wingPivot = new THREE.Group();
        wingPivot.position.set(side * 0.22, 0.62, spec.packZ - 0.1);
        wingPivot.rotation.y = -side * 0.5;
        torsoEvoAnchor.add(wingPivot);

        const upperWing = new THREE.Mesh(primaryWingGeo, wingHoloMat);
        if (side < 0) upperWing.scale.x = -1;
        upperWing.renderOrder = 6;
        wingPivot.add(upperWing);

        const lowerWing = new THREE.Mesh(secondaryWingGeo, accentWingMat);
        if (side < 0) lowerWing.scale.x = -1;
        lowerWing.position.set(0, -0.06, -0.04);
        lowerWing.renderOrder = 6;
        wingPivot.add(lowerWing);

        if (side < 0) evoWingLeftPivot = wingPivot;
        else evoWingRightPivot = wingPivot;
      }

      // Elevated secondary ground tactical ring
      const groundRingGroup = new THREE.Group();
      groundRingGroup.position.y = 0.24;
      worldEvoAnchor.add(groundRingGroup);
      evoTier2GroundRing = groundRingGroup;

      const secRingMat = new THREE.MeshBasicMaterial({
        color: evoSecondaryHex,
        transparent: true,
        opacity: 0.65,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });

      const secRing = new THREE.Mesh(
        new THREE.TorusGeometry(1.36, 0.022, 6, 40),
        secRingMat
      );
      secRing.rotation.x = Math.PI / 2;
      groundRingGroup.add(secRing);

      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        const pip = new THREE.Mesh(
          new THREE.BoxGeometry(0.16, 0.02, 0.045),
          secRingMat
        );
        pip.position.set(Math.cos(a) * 1.44, 0, Math.sin(a) * 1.44);
        pip.rotation.y = -a + Math.PI / 2;
        groundRingGroup.add(pip);
      }
    }

    // ------------------------------------------------------------------------
    // TIER 3 (Lv.10+, APEX): Golden-Cyan Apex Ascension Aura —
    // 4 Orbiting Glowing Faceted Ascension Shards + Radiant Spinning Apex Ring
    // ------------------------------------------------------------------------
    if (tier >= 3) {
      const apexGoldMat = new THREE.MeshStandardMaterial({
        color: '#fef08a',
        emissive: '#facc15',
        emissiveIntensity: 2.65,
        roughness: 0.14,
        metalness: 0.65,
      });
      const apexCyanMat = new THREE.MeshStandardMaterial({
        color: '#e0f2fe',
        emissive: '#38bdf8',
        emissiveIntensity: 2.65,
        roughness: 0.1,
        metalness: 0.25,
      });
      const apexRingGoldMat = new THREE.MeshBasicMaterial({
        color: '#facc15',
        transparent: true,
        opacity: 0.78,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const apexRingCyanMat = new THREE.MeshBasicMaterial({
        color: '#38bdf8',
        transparent: true,
        opacity: 0.72,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });

      // 4 Orbiting Glowing Faceted Ascension Shards around the Mech
      const orbitGroup = new THREE.Group();
      orbitGroup.position.y = 1.65;
      worldEvoAnchor.add(orbitGroup);
      evoApexOrbitGroup = orbitGroup;

      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * Math.PI * 2;
        const shardHolder = new THREE.Group();
        shardHolder.position.set(Math.cos(a) * 1.42, 0, Math.sin(a) * 1.42);

        const shard = new THREE.Mesh(
          new THREE.OctahedronGeometry(0.145, 0),
          i % 2 === 0 ? apexGoldMat : apexCyanMat
        );
        shard.scale.set(0.58, 1.85, 0.58);
        shardHolder.add(shard);

        const shardHalo = new THREE.Mesh(
          new THREE.TorusGeometry(0.16, 0.014, 6, 16),
          i % 2 === 0 ? apexRingCyanMat : apexRingGoldMat
        );
        shardHalo.rotation.x = Math.PI / 2;
        shardHolder.add(shardHalo);

        orbitGroup.add(shardHolder);
        evoApexShards.push(shardHolder);
      }

      // Radiant spinning Golden-Cyan Apex Energy Ring encircling the Mech
      const apexRingGroup = new THREE.Group();
      apexRingGroup.position.y = 0.42;
      worldEvoAnchor.add(apexRingGroup);
      evoApexRingGroup = apexRingGroup;

      const outerGoldenRing = new THREE.Mesh(
        new THREE.TorusGeometry(1.56, 0.036, 8, 48),
        apexRingGoldMat
      );
      outerGoldenRing.rotation.x = Math.PI / 2;
      apexRingGroup.add(outerGoldenRing);

      const innerCyanRing = new THREE.Mesh(
        new THREE.TorusGeometry(1.24, 0.024, 8, 40),
        apexRingCyanMat
      );
      innerCyanRing.rotation.x = Math.PI / 2;
      apexRingGroup.add(innerCyanRing);

      // 8 golden radial apex sun-spikes around the outer energy ring
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        const spike = new THREE.Mesh(
          new THREE.ConeGeometry(0.055, 0.24, 4),
          apexRingGoldMat
        );
        spike.position.set(Math.cos(a) * 1.66, 0, Math.sin(a) * 1.66);
        spike.rotation.z = -Math.PI / 2;
        spike.rotation.y = -a;
        apexRingGroup.add(spike);
      }

      // Radiant procedural GLSL harmonic ground aura underneath Apex Mech
      const apexAuraMat = createTacticalAuraMaterial('#facc15', '#38bdf8', 0.66, 1);
      evoApexAuraMat = apexAuraMat;
      const apexAuraGeo = new THREE.PlaneGeometry(3.8, 3.8);
      apexAuraGeo.rotateX(-Math.PI / 2);
      const apexAura = new THREE.Mesh(apexAuraGeo, apexAuraMat);
      apexAura.position.y = -0.31;
      apexAura.renderOrder = 2;
      apexRingGroup.add(apexAura);
    }

    disableShadowsOnTree(torsoEvoAnchor);
    disableShadowsOnTree(armsEvoAnchor);
    disableShadowsOnTree(worldEvoAnchor);

    if (currentHitFlash > 0.001) {
      applyHitFlash(currentHitFlash);
    }
  };

  // --------------------------------------------------------------------------
  // Public Rig Methods
  // --------------------------------------------------------------------------
  const setShieldRatio = (ratio: number): void => {
    currentShieldRatio = Math.max(0, Math.min(1, ratio));
    const active = currentShieldRatio > 0.015;
    shieldCollar.visible = active;
    shieldArcRim.visible = active;

    if (active) {
      if (currentShieldRatio > 0.32) {
        shieldTone.copy(shieldHealthyColor);
      } else {
        const t = Math.max(0, Math.min(1, (0.32 - currentShieldRatio) / 0.32));
        shieldTone.copy(shieldHealthyColor).lerp(shieldLowColor, t);
      }
      shieldCollarMat.uniforms.uColor.value.copy(shieldTone);
      shieldCollarMat.uniforms.uOpacity.value = 0.12 + currentShieldRatio * 0.28;
      shieldCollar.scale.set(1, 0.55 + currentShieldRatio * 0.48, 1);

      shieldArcRimMat.color.copy(shieldTone);
      shieldArcRimMat.opacity = 0.2 + currentShieldRatio * 0.34;
    }
  };

  const setHitFlash = (v: number): void => {
    applyHitFlash(v);
  };

  const setLoadout = (
    mechId: MechId,
    equippedGear: Partial<Record<GearSlot, GearId>>,
    equipmentRanks?: Partial<Record<GearId, number>>
  ): void => {
    const mechChanged = mechId !== currentMechId;
    currentMechId = mechId;
    currentGear = { ...equippedGear };
    currentEquipmentRanks = equipmentRanks ? { ...equipmentRanks } : {};

    if (mechChanged) {
      rebuildBaseMech(mechId);
      // Re-align evolution layer with the new Mech's proportions & accent color
      rebuildEvolutionLayer(currentEvolutionTier);
    }

    rebuildEquipmentAttachments(currentGear);
    rebuildForgingStars(currentGear, currentEquipmentRanks);
  };

  const setEvolutionTier = (tier: 0 | 1 | 2 | 3): void => {
    if (tier === currentEvolutionTier && (tier === 0 || torsoEvoAnchor.children.length > 0)) {
      return;
    }
    currentEvolutionTier = tier;
    rebuildEvolutionLayer(tier);
  };

  const update = (
    time: number,
    _dt: number,
    moveSpeedRatio: number,
    aimAngle: number,
    isDashing: boolean,
    recoil: number
  ): void => {
    const speed = Math.max(0, Math.min(1.5, moveSpeedRatio));
    group.rotation.y = aimAngle;

    // Smooth heroic running stride cycle scaled to Mech mass
    const strideFreq = currentMechId === 'titan_x' ? 9.8 : currentMechId === 'valkyrie_9' ? 13.0 : 11.8;
    const strideAmp = Math.min(1, speed) * activeSpec.strideAmpScale;
    const swing = Math.sin(time * strideFreq) * 0.68 * strideAmp;
    leftLegPivot.rotation.x = isDashing ? -0.48 : swing;
    rightLegPivot.rotation.x = isDashing ? 0.38 : -swing;

    // Dynamic forward lean & energetic gait bob
    const rec = Math.max(0, Math.min(1, recoil));
    const dashLean = currentMechId === 'valkyrie_9' ? 0.42 : 0.34;
    bodyRoot.rotation.x = (isDashing ? dashLean : speed * 0.13) - rec * 0.045;
    bodyRoot.position.y = isDashing
      ? 0.26
      : Math.abs(Math.sin(time * strideFreq)) * 0.12 * strideAmp +
        Math.sin(time * 2.6) * 0.022;

    // Subtle upper-torso counter-twist while sprinting
    torsoGroup.rotation.y = isDashing
      ? 0
      : Math.cos(time * strideFreq) * 0.08 * strideAmp;

    // Punchy weapon kickback recoil
    gunGroup.position.z = 0.44 - rec * 0.19;
    gunGroup.rotation.x = -rec * 0.16;
    weaponPivot.position.z = 0.14 - rec * 0.05;

    // Jump-pack thruster flame flare
    const flameLen = isDashing
      ? 2.75 + Math.sin(time * 58) * 0.35
      : 0.36 + speed * 0.95 + Math.sin(time * 34) * 0.1;
    const flameWidth = isDashing ? 1.5 : 0.85 + speed * 0.3;
    if (activeOuterFlameMat) {
      activeOuterFlameMat.opacity = isDashing ? 0.95 : 0.34 + speed * 0.4;
    }
    if (activeInnerFlameMat) {
      activeInnerFlameMat.opacity = isDashing ? 1.0 : 0.42 + speed * 0.45;
    }
    for (const coneGroup of thrusterCones) {
      coneGroup.scale.set(flameWidth, flameLen, flameWidth);
    }

    // --- Live Base Solaris Hover Mirror Fins ---
    if (solarisMirrorLeft && solarisMirrorRight) {
      const hoverY = 0.36 + Math.sin(time * 2.4) * 0.045;
      const sway = Math.sin(time * 1.9) * 0.05;
      const dashFlare = isDashing ? 0.22 : 0;
      solarisMirrorLeft.position.y = hoverY;
      solarisMirrorRight.position.y = 0.36 + Math.sin(time * 2.4 + 0.9) * 0.045;
      solarisMirrorLeft.rotation.y = 0.36 + sway + dashFlare;
      solarisMirrorRight.rotation.y = -0.36 - sway - dashFlare;
    }

    // --- Live Equipment Animations ---
    if (voidCannonSpinRing) {
      voidCannonSpinRing.rotation.z = time * 2.4;
      voidCannonSpinRing.rotation.x = Math.sin(time * 1.9) * 0.22;
      voidCannonSpinRing.rotation.y = Math.cos(time * 1.5) * 0.18;
    }

    if (solarPrismCore) {
      solarPrismCore.rotation.z = time * 2.6;
    }

    if (funnelBitLeft && funnelBitRight) {
      const baseDistX = activeSpec.shoulderX + 0.44;
      funnelBitLeft.position.set(
        -baseDistX + Math.sin(time * 2.2) * 0.07,
        0.92 + Math.sin(time * 3.1) * 0.09,
        -0.06 + Math.cos(time * 2.0) * 0.08
      );
      funnelBitLeft.rotation.z = Math.sin(time * 2.2) * 0.14;
      funnelBitLeft.rotation.x = -rec * 0.14 + Math.sin(time * 2.6) * 0.06;

      funnelBitRight.position.set(
        baseDistX + Math.sin(time * 2.2 + Math.PI) * 0.07,
        0.92 + Math.sin(time * 3.1 + 1.5) * 0.09,
        -0.06 + Math.cos(time * 2.0 + Math.PI) * 0.08
      );
      funnelBitRight.rotation.z = Math.sin(time * 2.2 + Math.PI) * 0.14;
      funnelBitRight.rotation.x = -rec * 0.14 + Math.cos(time * 2.6) * 0.06;
    }

    if (dysonHaloSpinGroup) {
      dysonHaloSpinGroup.rotation.z = time * 1.15;
    }
    if (dysonHaloOrbitGroup) {
      dysonHaloOrbitGroup.rotation.z = -time * 1.85;
      dysonHaloOrbitGroup.rotation.x = Math.sin(time * 1.4) * 0.14;
    }

    if (orbitalPylonLeft && orbitalPylonRight) {
      const pylonX = activeSpec.shoulderX + 0.3;
      const pylonZ = activeSpec.packZ - 0.24;
      const bobL = Math.sin(time * 2.5) * 0.065;
      const bobR = Math.sin(time * 2.5 + Math.PI) * 0.065;
      orbitalPylonLeft.position.set(-pylonX, 1.06 + bobL, pylonZ);
      orbitalPylonRight.position.set(pylonX, 1.06 + bobR, pylonZ);
      orbitalPylonLeft.rotation.z = 0.1 + Math.sin(time * 1.8) * 0.04;
      orbitalPylonRight.rotation.z = -0.1 - Math.sin(time * 1.8) * 0.04;
      orbitalPylonLeft.rotation.x = -rec * 0.12;
      orbitalPylonRight.rotation.x = -rec * 0.12;

      if (orbitalPylonGlowMats.length > 0 && currentHitFlash < 0.01) {
        const pulse = 1.05 + Math.sin(time * 4.6) * 0.22;
        for (const mat of orbitalPylonGlowMats) {
          mat.emissiveIntensity = Math.min(1.35, pulse);
        }
      }
    }

    if (jetWingGlowMats.length > 0 && currentHitFlash < 0.01) {
      const wingGlow = isDashing
        ? 3.4
        : 2.2 + speed * 0.65 + Math.sin(time * 5.0) * 0.2;
      for (const mat of jetWingGlowMats) {
        mat.emissiveIntensity = wingGlow;
      }
    }

    if (chipHoloRingGroup) {
      chipHoloRingGroup.rotation.y = time * 1.65;
      chipHoloRingGroup.position.y = 1.02 + Math.sin(time * 3.8) * 0.026;
      if (chipHoloInnerRing) {
        chipHoloInnerRing.rotation.y = -time * 3.2;
        chipHoloInnerRing.rotation.z = time * 2.1;
      }
    }

    if (singularityCubeGroup) {
      singularityCubeGroup.position.y = 1.18 + Math.sin(time * 3.1) * 0.04;
      singularityCubeGroup.rotation.y = time * 1.45;
      singularityCubeGroup.rotation.x = Math.sin(time * 1.9) * 0.35;
      if (singularityInnerCube) {
        singularityInnerCube.rotation.y = -time * 2.9;
        singularityInnerCube.rotation.z = time * 2.2;
      }
    }

    // --- Live Forging Star Visual Trim Animation ---
    if (forgingOrbitGroup) {
      forgingOrbitGroup.rotation.y = time * 1.15;
      for (let i = 0; i < forgingStarPips.length; i++) {
        const pip = forgingStarPips[i];
        pip.position.y = Math.sin(time * 2.9 + i * 1.57) * 0.075;
        pip.rotation.y = time * 2.4 + i;
      }
    }

    // --- Live 4-Tier Evolution Animations ---
    if (evoChevronGroup) {
      evoChevronGroup.position.y = Math.sin(time * 3.6) * 0.032;
    }

    if (evoCoreBloomSprite) {
      const baseSize = 0.65 + currentEvolutionTier * 0.14;
      const pulse = 1 + Math.sin(time * 4.2) * 0.12;
      evoCoreBloomSprite.scale.set(baseSize * pulse, baseSize * pulse, 1);
    }

    if (evoHoloWingMats.length > 0) {
      for (const mat of evoHoloWingMats) {
        mat.uniforms.uTime.value = time;
      }
      const flap = (isDashing ? 0.18 : 0.06) * Math.sin(time * (isDashing ? 11.0 : 3.0));
      if (evoWingLeftPivot) {
        evoWingLeftPivot.rotation.y = 0.5 + flap;
      }
      if (evoWingRightPivot) {
        evoWingRightPivot.rotation.y = -0.5 - flap;
      }
    }

    if (evoTier2GroundRing) {
      evoTier2GroundRing.rotation.y = -time * 0.72;
    }

    if (evoApexOrbitGroup) {
      evoApexOrbitGroup.rotation.y = time * 1.35;
      for (let i = 0; i < evoApexShards.length; i++) {
        const shard = evoApexShards[i];
        shard.position.y = Math.sin(time * 3.2 + i * (Math.PI * 0.5)) * 0.22;
        shard.rotation.y = time * 2.4 + i;
      }
    }

    if (evoApexRingGroup) {
      evoApexRingGroup.rotation.y = time * 0.95;
      evoApexRingGroup.position.y = 0.42 + Math.sin(time * 2.6) * 0.04;
      if (evoApexAuraMat) {
        evoApexAuraMat.uniforms.uTime.value = time;
      }
    }

    // Procedural GLSL ground reticle & directional aim chevron pulse (keeps plane flat on ground!)
    groundReticleMat.uniforms.uTime.value = time;
    aimChevron.position.z = 1.06 + Math.sin(time * 5.0) * 0.04;
    chevronMat.opacity = 0.68 + Math.sin(time * 5.0) * 0.14;

    // Holographic hex-shield ground collar shader animation
    if (shieldCollar.visible) {
      shieldCollarMat.uniforms.uTime.value = time;
      shieldCollar.rotation.y = time * 0.55;
    }
  };

  // Initial construction
  rebuildBaseMech(initialMechId);
  setShieldRatio(1);

  return {
    group,
    muzzleAnchor,
    update,
    setShieldRatio,
    setHitFlash,
    setLoadout,
    setEvolutionTier,
  };
}
