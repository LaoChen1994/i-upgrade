// ============================================================================
// LAST BEACON: ASHES OF TERRA (《最后信标：地球余烬》)
// Heroic 3D Rigs: Monumental Ark Beacon Spire & Mech-Exo Trooper "Echo-7"
// 100% Procedural PBR + Custom GLSL Shaders (Zero External Assets)
// ============================================================================

import * as THREE from 'three';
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
  createVolumetricBeamMaterial,
} from './shaders';
import {
  getConcreteDeckPBR,
  getGlowSpriteTexture,
  getRingDecalTexture,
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
// 2. Heroic Stylized Mech-Exo Trooper "Echo-7" (Facing +Z)
// ============================================================================

export function createSurvivorMesh(): SurvivorRig {
  const group = new THREE.Group();
  group.name = 'Survivor_Echo7';

  const flashables: FlashableMatEntry[] = [];

  const heroArmorPBR = getSciFiArmorPBR('#d8e2ec', '#f59e0b', false);
  const underSuitPBR = getSciFiArmorPBR('#1f2937', '#38bdf8', true);

  const heroArmorMat = registerFlashable(
    flashables,
    new THREE.MeshStandardMaterial({
      color: '#eef3f8',
      map: heroArmorPBR.map,
      bumpMap: heroArmorPBR.bumpMap,
      bumpScale: 0.03,
      roughnessMap: heroArmorPBR.roughnessMap,
      roughness: 0.3,
      metalness: 0.62,
    })
  );

  const undersuitMat = registerFlashable(
    flashables,
    new THREE.MeshStandardMaterial({
      color: '#465468',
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
      color: '#1e293b',
      roughness: 0.42,
      metalness: 0.8,
    })
  );

  const accentAmberMat = registerFlashable(
    flashables,
    new THREE.MeshStandardMaterial({
      color: '#f59e0b',
      emissive: '#b45309',
      emissiveIntensity: 0.25,
      roughness: 0.34,
      metalness: 0.48,
    })
  );

  const weaponMetalMat = registerFlashable(
    flashables,
    new THREE.MeshStandardMaterial({
      color: '#283447',
      roughness: 0.28,
      metalness: 0.84,
    })
  );

  const cyanGlowMat = registerFlashable(
    flashables,
    new THREE.MeshStandardMaterial({
      color: '#bae6fd',
      emissive: '#38bdf8',
      emissiveIntensity: 2.2,
      roughness: 0.12,
      metalness: 0.15,
    })
  );

  // --------------------------------------------------------------------------
  // A. Sleek Ground-Level Tactical Hex-Ring, Shield Collar & Aiming Chevron
  //    (Replaces old wireframe soccer ball — Echo-7's armor stays 100% crisp!)
  // --------------------------------------------------------------------------
  const groundReticleMat = new THREE.MeshBasicMaterial({
    map: getRingDecalTexture(),
    color: '#38bdf8',
    transparent: true,
    opacity: 0.48,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const groundReticleGeo = new THREE.PlaneGeometry(2.25, 2.25);
  groundReticleGeo.rotateX(-Math.PI / 2);
  const groundReticle = new THREE.Mesh(groundReticleGeo, groundReticleMat);
  groundReticle.position.y = 0.08;
  groundReticle.renderOrder = 3;
  group.add(groundReticle);

  // Directional front aiming chevron pointing along +Z
  const chevronShape = new THREE.Shape();
  chevronShape.moveTo(0, 0.46);
  chevronShape.lineTo(0.32, 0.02);
  chevronShape.lineTo(0.18, 0.02);
  chevronShape.lineTo(0, 0.25);
  chevronShape.lineTo(-0.18, 0.02);
  chevronShape.lineTo(-0.32, 0.02);
  chevronShape.closePath();

  const chevronGeo = new THREE.ShapeGeometry(chevronShape);
  chevronGeo.rotateX(Math.PI / 2);
  const chevronMat = new THREE.MeshBasicMaterial({
    color: '#7dd3fc',
    transparent: true,
    opacity: 0.82,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const aimChevron = new THREE.Mesh(chevronGeo, chevronMat);
  aimChevron.position.set(0, 0.1, 1.05);
  aimChevron.renderOrder = 4;
  group.add(aimChevron);

  // Low curved holographic hex-shield collar around Echo-7's stance
  const shieldCollarMat = createHoloShieldMaterial('#38bdf8', 0.56);
  shieldCollarMat.uniforms.uHexScale.value = 9.0;
  const shieldCollarGeo = new THREE.CylinderGeometry(1.06, 1.18, 0.48, 28, 1, true);
  const shieldCollar = new THREE.Mesh(shieldCollarGeo, shieldCollarMat);
  shieldCollar.position.y = 0.28;
  shieldCollar.renderOrder = 5;
  group.add(shieldCollar);

  // Subtle curved front energy arc ribbon on the collar rim
  const shieldArcRimMat = new THREE.MeshBasicMaterial({
    color: '#7dd3fc',
    transparent: true,
    opacity: 0.62,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const shieldArcRim = new THREE.Mesh(
    new THREE.TorusGeometry(1.11, 0.024, 6, 36),
    shieldArcRimMat
  );
  shieldArcRim.rotation.x = Math.PI / 2;
  shieldArcRim.position.y = 0.12;
  group.add(shieldArcRim);

  // --------------------------------------------------------------------------
  // B. Heroic Articulated Trooper Body (~1.35x scale for isometric clarity)
  // --------------------------------------------------------------------------
  const bodyRoot = new THREE.Group();
  bodyRoot.scale.setScalar(1.34);
  group.add(bodyRoot);

  // Pelvis & Tactical Utility Belt
  const pelvis = new THREE.Mesh(
    new THREE.CylinderGeometry(0.28, 0.24, 0.22, 8),
    undersuitMat
  );
  pelvis.position.y = 0.84;
  bodyRoot.add(pelvis);

  const belt = new THREE.Mesh(
    new THREE.CylinderGeometry(0.32, 0.31, 0.11, 8),
    darkJointMat
  );
  belt.position.y = 0.92;
  bodyRoot.add(belt);

  // Belt utility pouches + glowing cyan buckle
  const beltBuckle = new THREE.Mesh(
    new THREE.BoxGeometry(0.14, 0.08, 0.06),
    cyanGlowMat
  );
  beltBuckle.position.set(0, 0.92, 0.3);
  bodyRoot.add(beltBuckle);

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
    bodyRoot.add(pouch);
  }

  // Articulated Legs (Thigh Armor, Knee Guards, Shin Greaves & Exo-Boots)
  const leftLegPivot = new THREE.Group();
  leftLegPivot.position.set(-0.2, 0.8, 0);
  bodyRoot.add(leftLegPivot);

  const rightLegPivot = new THREE.Group();
  rightLegPivot.position.set(0.2, 0.8, 0);
  bodyRoot.add(rightLegPivot);

  for (const pivot of [leftLegPivot, rightLegPivot]) {
    // Hip mechanical ball-joint
    const hipJoint = new THREE.Mesh(
      new THREE.SphereGeometry(0.11, 8, 8),
      darkJointMat
    );
    pivot.add(hipJoint);

    // Armored thigh cuff
    const thigh = new THREE.Mesh(
      new THREE.CylinderGeometry(0.125, 0.105, 0.34, 8),
      undersuitMat
    );
    thigh.position.y = -0.18;
    pivot.add(thigh);

    const thighPlate = new THREE.Mesh(
      new THREE.CylinderGeometry(0.135, 0.118, 0.24, 6),
      heroArmorMat
    );
    thighPlate.position.set(0, -0.17, 0.02);
    pivot.add(thighPlate);

    // Protruding angled knee guard with amber stripe
    const kneeGuard = new THREE.Mesh(
      new THREE.CylinderGeometry(0.08, 0.1, 0.14, 6),
      heroArmorMat
    );
    kneeGuard.position.set(0, -0.36, 0.09);
    kneeGuard.rotation.x = 0.25;
    pivot.add(kneeGuard);

    const kneeTrim = new THREE.Mesh(
      new THREE.BoxGeometry(0.11, 0.035, 0.04),
      accentAmberMat
    );
    kneeTrim.position.set(0, -0.36, 0.155);
    pivot.add(kneeTrim);

    // Lower shin & greave armor
    const shin = new THREE.Mesh(
      new THREE.CylinderGeometry(0.1, 0.09, 0.3, 8),
      undersuitMat
    );
    shin.position.y = -0.52;
    pivot.add(shin);

    const shinGreave = new THREE.Mesh(
      new THREE.CylinderGeometry(0.115, 0.098, 0.26, 6),
      heroArmorMat
    );
    shinGreave.position.set(0, -0.52, 0.04);
    pivot.add(shinGreave);

    // Armored Exo-Boot with notched toe cap
    const bootBase = new THREE.Mesh(
      createBeveledExtrude(
        [
          [-0.1, -0.12],
          [0.1, -0.12],
          [0.11, 0.14],
          [0.06, 0.22],
          [-0.06, 0.22],
          [-0.11, 0.14],
        ],
        0.14,
        0.02,
        0.02
      ),
      darkJointMat
    );
    bootBase.rotation.x = Math.PI / 2;
    bootBase.position.set(0, -0.71, 0.05);
    pivot.add(bootBase);

    const bootToePlate = new THREE.Mesh(
      new THREE.BoxGeometry(0.16, 0.07, 0.12),
      heroArmorMat
    );
    bootToePlate.position.set(0, -0.68, 0.16);
    bootToePlate.rotation.x = 0.22;
    pivot.add(bootToePlate);
  }

  // --------------------------------------------------------------------------
  // C. Sculpted Tactical Chest Cuirass & Heavy Angled Shoulder Pauldrons
  // --------------------------------------------------------------------------
  const torsoGroup = new THREE.Group();
  torsoGroup.position.y = 0.94;
  bodyRoot.add(torsoGroup);

  // Tapered armored torso core
  const abdomen = new THREE.Mesh(
    new THREE.CylinderGeometry(0.28, 0.24, 0.24, 8),
    undersuitMat
  );
  abdomen.position.y = 0.12;
  torsoGroup.add(abdomen);

  // Beveled sculpted upper cuirass breastplate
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
  torsoGroup.add(chestCuirass);

  // Angled chest armor collar & sternum shroud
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
  torsoGroup.add(chestShroud);

  // Glowing Cyan Chest Arc-Reactor Core + metallic bezel
  const reactorBezel = new THREE.Mesh(
    new THREE.CylinderGeometry(0.105, 0.12, 0.055, 8),
    darkJointMat
  );
  reactorBezel.rotation.x = Math.PI / 2;
  reactorBezel.position.set(0, 0.46, 0.26);
  torsoGroup.add(reactorBezel);

  const reactorCore = new THREE.Mesh(
    new THREE.CylinderGeometry(0.072, 0.072, 0.065, 8),
    cyanGlowMat
  );
  reactorCore.rotation.x = Math.PI / 2;
  reactorCore.position.set(0, 0.46, 0.27);
  torsoGroup.add(reactorCore);

  // Protective armored neck gorget collar
  const gorget = new THREE.Mesh(
    new THREE.CylinderGeometry(0.21, 0.26, 0.14, 8),
    darkJointMat
  );
  gorget.position.set(0, 0.72, -0.01);
  torsoGroup.add(gorget);

  // Heavy angled shoulder pauldrons with amber hazard stripes
  for (const side of [-1, 1]) {
    const pauldronGroup = new THREE.Group();
    pauldronGroup.position.set(side * 0.43, 0.59, 0.0);
    pauldronGroup.rotation.z = -side * 0.28;
    torsoGroup.add(pauldronGroup);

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
      accentAmberMat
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

  // --------------------------------------------------------------------------
  // D. Detailed Sci-Fi Exo-Helmet with Curved Panoramic Cyan Visor & Antenna
  // --------------------------------------------------------------------------
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 0.96, 0.02);
  torsoGroup.add(headGroup);

  const helmetBase = new THREE.Mesh(
    new THREE.CylinderGeometry(0.2, 0.22, 0.34, 8),
    heroArmorMat
  );
  headGroup.add(helmetBase);

  const helmetCrown = new THREE.Mesh(
    new THREE.SphereGeometry(0.215, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.55),
    heroArmorMat
  );
  helmetCrown.position.y = 0.1;
  helmetCrown.scale.set(1.0, 0.85, 1.12);
  headGroup.add(helmetCrown);

  // Helmet crest ridge + amber stripe
  const helmetCrest = new THREE.Mesh(
    new THREE.BoxGeometry(0.08, 0.07, 0.38),
    accentAmberMat
  );
  helmetCrest.position.set(0, 0.25, -0.02);
  headGroup.add(helmetCrest);

  // Chin guard respirator
  const chinGuard = new THREE.Mesh(
    new THREE.CylinderGeometry(0.14, 0.11, 0.12, 6),
    darkJointMat
  );
  chinGuard.position.set(0, -0.12, 0.12);
  headGroup.add(chinGuard);

  // Curved Panoramic Glowing Cyan Visor (partial cylinder wrapping around face +Z)
  const visorGeo = new THREE.CylinderGeometry(
    0.228,
    0.218,
    0.135,
    14,
    1,
    true,
    -Math.PI * 0.38,
    Math.PI * 0.76
  );
  const visor = new THREE.Mesh(visorGeo, cyanGlowMat);
  visor.position.set(0, 0.025, 0.02);
  headGroup.add(visor);

  // Ear comms pod + angled tactical comms antenna with glowing cyan tip
  const earPod = new THREE.Mesh(
    new THREE.CylinderGeometry(0.065, 0.065, 0.08, 8),
    darkJointMat
  );
  earPod.rotation.z = Math.PI / 2;
  earPod.position.set(-0.22, 0.02, -0.02);
  headGroup.add(earPod);

  const commsAntenna = new THREE.Mesh(
    new THREE.CylinderGeometry(0.012, 0.02, 0.38, 6),
    darkJointMat
  );
  commsAntenna.position.set(-0.24, 0.22, -0.05);
  commsAntenna.rotation.x = -0.22;
  commsAntenna.rotation.z = 0.1;
  headGroup.add(commsAntenna);

  const antennaLed = new THREE.Mesh(
    new THREE.SphereGeometry(0.026, 6, 6),
    cyanGlowMat
  );
  antennaLed.position.set(-0.26, 0.4, -0.09);
  headGroup.add(antennaLed);

  // --------------------------------------------------------------------------
  // E. Twin-Nozzle Dorsal Jump-Pack Thruster (-Z) with Dynamic Flame Cones
  // --------------------------------------------------------------------------
  const jetpack = new THREE.Group();
  jetpack.position.set(0, 0.44, -0.28);
  torsoGroup.add(jetpack);

  const packChassis = new THREE.Mesh(
    createBeveledExtrude(
      [
        [-0.24, -0.22],
        [0.24, -0.22],
        [0.27, 0.16],
        [0.16, 0.28],
        [-0.16, 0.28],
        [-0.27, 0.16],
      ],
      0.22,
      0.03,
      0.03
    ),
    undersuitMat
  );
  jetpack.add(packChassis);

  const packTopTrim = new THREE.Mesh(
    new THREE.BoxGeometry(0.36, 0.08, 0.25),
    accentAmberMat
  );
  packTopTrim.position.y = 0.15;
  jetpack.add(packTopTrim);

  // Glowing blue dorsal idle vent strips
  const packVent = new THREE.Mesh(
    new THREE.BoxGeometry(0.24, 0.06, 0.05),
    cyanGlowMat
  );
  packVent.position.set(0, 0.01, -0.12);
  jetpack.add(packVent);

  const bellPts = [
    new THREE.Vector2(0.04, 0.0),
    new THREE.Vector2(0.075, 0.04),
    new THREE.Vector2(0.095, 0.15),
    new THREE.Vector2(0.065, 0.18),
  ];
  const nozzleGeo = new THREE.LatheGeometry(bellPts, 10);

  const outerFlameMat = new THREE.MeshBasicMaterial({
    color: '#38bdf8',
    transparent: true,
    opacity: 0.82,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const innerFlameMat = new THREE.MeshBasicMaterial({
    color: '#e0f2fe',
    transparent: true,
    opacity: 0.92,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });

  const thrusterCones: THREE.Group[] = [];
  for (const side of [-1, 1]) {
    const nozzle = new THREE.Mesh(nozzleGeo, weaponMetalMat);
    nozzle.position.set(side * 0.155, -0.32, -0.05);
    nozzle.rotation.x = Math.PI + 0.32;
    jetpack.add(nozzle);

    const flamePivot = new THREE.Group();
    flamePivot.position.set(side * 0.155, -0.34, -0.08);
    flamePivot.rotation.x = 0.32;

    const outerConeGeo = new THREE.ConeGeometry(0.095, 0.62, 10);
    outerConeGeo.rotateX(Math.PI);
    outerConeGeo.translate(0, -0.31, 0);
    const outerCone = new THREE.Mesh(outerConeGeo, outerFlameMat);
    flamePivot.add(outerCone);

    const innerConeGeo = new THREE.ConeGeometry(0.052, 0.42, 8);
    innerConeGeo.rotateX(Math.PI);
    innerConeGeo.translate(0, -0.21, 0);
    const innerCone = new THREE.Mesh(innerConeGeo, innerFlameMat);
    flamePivot.add(innerCone);

    jetpack.add(flamePivot);
    thrusterCones.push(flamePivot);
  }

  // --------------------------------------------------------------------------
  // F. Articulated Arms + Detailed MK-IV Pulse Carbine (+Z)
  // --------------------------------------------------------------------------
  const weaponPivot = new THREE.Group();
  weaponPivot.position.set(0.28, 0.42, 0.14);
  torsoGroup.add(weaponPivot);

  // Right arm (trigger arm)
  const rightUpperArm = new THREE.Mesh(
    new THREE.CylinderGeometry(0.08, 0.07, 0.28, 8),
    undersuitMat
  );
  rightUpperArm.rotation.x = Math.PI / 2 - 0.15;
  rightUpperArm.position.set(0.08, 0.03, 0.08);
  weaponPivot.add(rightUpperArm);

  const rightForearm = new THREE.Mesh(
    new THREE.CylinderGeometry(0.075, 0.068, 0.28, 8),
    heroArmorMat
  );
  rightForearm.rotation.x = Math.PI / 2;
  rightForearm.position.set(0.03, -0.02, 0.28);
  weaponPivot.add(rightForearm);

  // Left arm (supporting underbarrel foregrip)
  const leftUpperArm = new THREE.Mesh(
    new THREE.CylinderGeometry(0.08, 0.07, 0.34, 8),
    undersuitMat
  );
  leftUpperArm.rotation.x = Math.PI / 2;
  leftUpperArm.rotation.z = -0.58;
  leftUpperArm.position.set(-0.46, 0.02, 0.14);
  weaponPivot.add(leftUpperArm);

  const leftForearm = new THREE.Mesh(
    new THREE.CylinderGeometry(0.072, 0.064, 0.34, 8),
    heroArmorMat
  );
  leftForearm.rotation.x = Math.PI / 2;
  leftForearm.rotation.z = -0.72;
  leftForearm.position.set(-0.22, -0.04, 0.4);
  weaponPivot.add(leftForearm);

  // MK-IV Pulse Carbine Assembly
  const gunGroup = new THREE.Group();
  gunGroup.position.set(-0.02, 0.01, 0.44);
  weaponPivot.add(gunGroup);

  // Sculpted chamfered receiver
  const receiver = new THREE.Mesh(
    createBeveledExtrude(
      [
        [-0.07, -0.09],
        [0.07, -0.09],
        [0.08, 0.06],
        [0.05, 0.11],
        [-0.05, 0.11],
        [-0.08, 0.06],
      ],
      0.72,
      0.015,
      0.015
    ),
    weaponMetalMat
  );
  gunGroup.add(receiver);

  // White/titanium upper tactical shroud
  const upperShroud = new THREE.Mesh(
    new THREE.BoxGeometry(0.115, 0.075, 0.48),
    heroArmorMat
  );
  upperShroud.position.set(0, 0.075, 0.08);
  gunGroup.add(upperShroud);

  // Glowing cyan plasma accelerator rail running along top of barrel
  const plasmaRail = new THREE.Mesh(
    new THREE.BoxGeometry(0.055, 0.042, 0.64),
    cyanGlowMat
  );
  plasmaRail.position.set(0, 0.12, 0.16);
  gunGroup.add(plasmaRail);

  // Holographic reflex sight optics
  const opticHousing = new THREE.Mesh(
    new THREE.BoxGeometry(0.07, 0.07, 0.14),
    darkJointMat
  );
  opticHousing.position.set(0, 0.16, -0.14);
  gunGroup.add(opticHousing);

  // Heavy fluted barrel + vented muzzle brake
  const barrel = new THREE.Mesh(
    new THREE.CylinderGeometry(0.036, 0.042, 0.4, 8),
    weaponMetalMat
  );
  barrel.rotation.x = Math.PI / 2;
  barrel.position.set(0, 0.025, 0.52);
  gunGroup.add(barrel);

  const muzzleBrake = new THREE.Mesh(
    new THREE.CylinderGeometry(0.052, 0.046, 0.14, 6),
    darkJointMat
  );
  muzzleBrake.rotation.x = Math.PI / 2;
  muzzleBrake.position.set(0, 0.025, 0.72);
  gunGroup.add(muzzleBrake);

  // Underbarrel stabilizer + angled energy cell magazine
  const stabilizer = new THREE.Mesh(
    new THREE.CylinderGeometry(0.03, 0.034, 0.36, 6),
    darkJointMat
  );
  stabilizer.rotation.x = Math.PI / 2;
  stabilizer.position.set(0, -0.055, 0.36);
  gunGroup.add(stabilizer);

  const energyMag = new THREE.Mesh(
    new THREE.BoxGeometry(0.075, 0.22, 0.14),
    darkJointMat
  );
  energyMag.position.set(0, -0.15, 0.06);
  energyMag.rotation.x = 0.26;
  gunGroup.add(energyMag);

  const magStrip = new THREE.Mesh(
    new THREE.BoxGeometry(0.082, 0.13, 0.038),
    cyanGlowMat
  );
  magStrip.position.set(0, -0.15, 0.1);
  magStrip.rotation.x = 0.26;
  gunGroup.add(magStrip);

  // Accurate muzzle anchor at exact barrel tip
  const muzzleAnchor = new THREE.Object3D();
  muzzleAnchor.name = 'MuzzleAnchor';
  muzzleAnchor.position.set(0, 0.025, 0.82);
  gunGroup.add(muzzleAnchor);

  enableShadows(bodyRoot, true, true);
  for (const coneGroup of thrusterCones) {
    coneGroup.traverse((c) => {
      if (c instanceof THREE.Mesh) {
        c.castShadow = false;
        c.receiveShadow = false;
      }
    });
  }

  // --------------------------------------------------------------------------
  // State & Animation Hooks
  // --------------------------------------------------------------------------
  let currentShieldRatio = 1.0;
  const shieldHealthyColor = new THREE.Color('#38bdf8');
  const shieldLowColor = new THREE.Color('#f59e0b');
  const shieldTone = new THREE.Color('#38bdf8');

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
      shieldCollarMat.uniforms.uOpacity.value = 0.2 + currentShieldRatio * 0.42;
      shieldCollar.scale.set(1, 0.55 + currentShieldRatio * 0.55, 1);

      shieldArcRimMat.color.copy(shieldTone);
      shieldArcRimMat.opacity = 0.28 + currentShieldRatio * 0.45;
    }
  };

  const setHitFlash = (v: number): void => {
    const f = Math.max(0, Math.min(1, v));
    for (const entry of flashables) {
      entry.mat.emissive.copy(entry.baseEmissive).lerp(WHITE_COLOR, f);
      entry.mat.emissiveIntensity = entry.baseEmissiveIntensity + f * 1.85;
    }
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

    // Smooth heroic running stride cycle
    const strideFreq = 11.8;
    const strideAmp = Math.min(1, speed);
    const swing = Math.sin(time * strideFreq) * 0.68 * strideAmp;
    leftLegPivot.rotation.x = isDashing ? -0.48 : swing;
    rightLegPivot.rotation.x = isDashing ? 0.38 : -swing;

    // Dynamic forward lean & energetic gait bob
    const rec = Math.max(0, Math.min(1, recoil));
    bodyRoot.rotation.x = (isDashing ? 0.34 : speed * 0.13) - rec * 0.045;
    bodyRoot.position.y = isDashing
      ? 0.26
      : Math.abs(Math.sin(time * strideFreq)) * 0.12 * strideAmp +
        Math.sin(time * 2.6) * 0.022;

    // Subtle upper-torso counter-twist while sprinting
    torsoGroup.rotation.y = isDashing
      ? 0
      : Math.cos(time * strideFreq) * 0.08 * strideAmp;

    // Punchy MK-IV Pulse Carbine kickback recoil
    gunGroup.position.z = 0.44 - rec * 0.19;
    gunGroup.rotation.x = -rec * 0.16;
    weaponPivot.position.z = 0.14 - rec * 0.05;

    // Jump-pack thruster flame flare
    const flameLen = isDashing
      ? 2.75 + Math.sin(time * 58) * 0.35
      : 0.36 + speed * 0.95 + Math.sin(time * 34) * 0.1;
    const flameWidth = isDashing ? 1.5 : 0.85 + speed * 0.3;
    outerFlameMat.opacity = isDashing ? 0.95 : 0.34 + speed * 0.4;
    innerFlameMat.opacity = isDashing ? 1.0 : 0.42 + speed * 0.45;
    for (const coneGroup of thrusterCones) {
      coneGroup.scale.set(flameWidth, flameLen, flameWidth);
    }

    // Ground reticle & directional aim chevron pulse
    groundReticle.rotation.z = time * 0.35;
    aimChevron.position.z = 1.06 + Math.sin(time * 5.0) * 0.04;
    chevronMat.opacity = 0.72 + Math.sin(time * 5.0) * 0.16;

    // Holographic hex-shield ground collar shader animation
    if (shieldCollar.visible) {
      shieldCollarMat.uniforms.uTime.value = time;
      shieldCollar.rotation.y = time * 0.55;
    }
  };

  setShieldRatio(1);

  return { group, muzzleAnchor, update, setShieldRatio, setHitFlash };
}
