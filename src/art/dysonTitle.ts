// ============================================================================
// LAST BEACON: ASHES OF TERRA (《最后信标：地球余烬》)
// V4.0 Dyson-Grade Megastructures, Cosmic SkyDome, World Relays, Autonomous
// Drones, Catenary Power Grid, Orbital Carrier Rockets & Atmospheric Weather
// 100% Procedural PBR + Custom GLSL Shaders (Zero External Assets)
// ============================================================================

import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type {
  CosmicSkyDomeRig,
  IOrbitalRocketSystem,
  IPowerGridVisuals,
  OrbitalArkRingRig,
  PowerLinkEndpoint,
  WeatherState,
} from './dysonTypes';
import { mergeStaticMeshesInGroup } from './meshBatcher';
import {
  createHoloShieldMaterial,
  createVolumetricBeamMaterial,
} from './shaders';
import {
  getGlowSpriteTexture,
  getSoftSmokeTexture,
  getSolarCellTexture,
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

function disableShadowsAndCulling(root: THREE.Object3D): void {
  root.traverse((obj) => {
    obj.frustumCulled = false;
    if (obj instanceof THREE.Mesh) {
      obj.castShadow = false;
      obj.receiveShadow = false;
    }
  });
}


// ============================================================================
// 1. Planetary Orbital Ark Relay Megastructure (5 Progressive Dyson Stages)
// ============================================================================

function createTaperedSolarBladeGeometry(
  length: number,
  rootWidth: number,
  tipWidth: number,
  thickness: number
): THREE.ExtrudeGeometry {
  const shape = new THREE.Shape();
  const rw = rootWidth * 0.5;
  const tw = tipWidth * 0.5;
  // Swept aerospace hexagonal blade silhouette (tapered toward outer tip)
  shape.moveTo(0, -rw * 0.72);
  shape.lineTo(length * 0.18, -rw);
  shape.lineTo(length * 0.84, -tw * 1.15);
  shape.lineTo(length, -tw * 0.45);
  shape.lineTo(length, tw * 0.45);
  shape.lineTo(length * 0.84, tw * 1.15);
  shape.lineTo(length * 0.18, rw);
  shape.lineTo(0, rw * 0.72);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: thickness,
    bevelEnabled: true,
    bevelSegments: 2,
    steps: 1,
    bevelSize: 0.04,
    bevelThickness: 0.035,
  });
  // Lay flat in XZ plane (extrude thickness along Y)
  geo.rotateX(-Math.PI / 2);
  geo.translate(0, -thickness * 0.5, 0);
  return geo;
}

export function createOrbitalArkRing(): OrbitalArkRingRig {
  const group = new THREE.Group();
  group.name = 'OrbitalArkRing';

  // High-altitude wide orbital horizon placement:
  // - Back arc (z = -66m) dips to y ≈ 27m -> sweeps majestically across the upper Title Screen sky
  //   behind the Ark Beacon (+13.5°..+18° elevation).
  // - Front arc (z = +66m) rises to y ≈ 57m -> mathematically guaranteed 100% clear of the
  //   isometric gameplay camera frustum (y = 15..36m looking downward at -47.5°).
  const baseHoverY = 42.0;
  const ringRadius = 66.0;
  const tiltRoot = new THREE.Group();
  tiltRoot.position.set(0, baseHoverY, 0);
  tiltRoot.rotation.set(-0.23, 0.0, -0.075);
  group.add(tiltRoot);

  const spinGroup = new THREE.Group();
  const counterSpinGroup = new THREE.Group();
  tiltRoot.add(spinGroup);
  tiltRoot.add(counterSpinGroup);

  // Materials (fog: false so the orbital megastructure gleams crisply against the cosmic sky)
  const darkTitaniumMat = new THREE.MeshStandardMaterial({
    color: '#5c6d80',
    roughness: 0.28,
    metalness: 0.9,
    emissive: '#102238',
    emissiveIntensity: 0.22,
    fog: false,
  });

  const titaniumMat = new THREE.MeshStandardMaterial({
    color: '#c4d1df',
    roughness: 0.24,
    metalness: 0.88,
    emissive: '#18304d',
    emissiveIntensity: 0.24,
    fog: false,
  });

  const goldAlloyMat = new THREE.MeshStandardMaterial({
    color: '#d9ae54',
    roughness: 0.2,
    metalness: 0.92,
    emissive: '#78350f',
    emissiveIntensity: 0.28,
    fog: false,
  });

  const cyanGlowMat = new THREE.MeshStandardMaterial({
    color: '#bae6fd',
    emissive: '#38bdf8',
    emissiveIntensity: 1.55,
    roughness: 0.14,
    metalness: 0.15,
    fog: false,
  });

  const goldGlowMat = new THREE.MeshStandardMaterial({
    color: '#fef08a',
    emissive: '#f59e0b',
    emissiveIntensity: 1.65,
    roughness: 0.14,
    metalness: 0.15,
    fog: false,
  });

  // Sleek dark obsidian-slate metallic photovoltaic finish (zero garish bright-blue Lego glare)
  const solarSailMat = new THREE.MeshStandardMaterial({
    color: '#344960',
    map: getSolarCellTexture(),
    emissive: '#0c2542',
    emissiveIntensity: 0.22,
    roughness: 0.2,
    metalness: 0.78,
    side: THREE.DoubleSide,
    fog: false,
  });

  // Always-visible subtle holographic blueprint guide ring (visible even at 0% progress)
  const blueprintMat = new THREE.MeshBasicMaterial({
    color: '#38bdf8',
    transparent: true,
    opacity: 0.18,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    fog: false,
  });
  const blueprintRing = new THREE.Mesh(
    new THREE.TorusGeometry(ringRadius, 0.16, 6, 96),
    blueprintMat
  );
  blueprintRing.rotation.x = Math.PI / 2;
  spinGroup.add(blueprintRing);

  // --------------------------------------------------------------------------
  // STAGE 1 (>= 10%): Multi-Layered Metallic Dyson Truss Ring + Telemetry Hubs
  // --------------------------------------------------------------------------
  const stage1Group = new THREE.Group();
  stage1Group.name = 'ArkStage1_InnerRing';
  spinGroup.add(stage1Group);

  // Twin parallel dark-titanium orbital keel rings (upper & lower truss chords)
  const keelGeo = new THREE.TorusGeometry(ringRadius, 0.34, 8, 96);
  for (const yOff of [-0.78, 0.78]) {
    const keel = new THREE.Mesh(keelGeo, darkTitaniumMat);
    keel.rotation.x = Math.PI / 2;
    keel.position.y = yOff;
    stage1Group.add(keel);
  }

  // Inner brushed-gold aerospace spine rail
  const innerGoldBand = new THREE.Mesh(
    new THREE.TorusGeometry(ringRadius - 1.25, 0.22, 8, 96),
    goldAlloyMat
  );
  innerGoldBand.rotation.x = Math.PI / 2;
  stage1Group.add(innerGoldBand);

  // Outer gleaming titanium stabilizer chord
  const outerStabilizer = new THREE.Mesh(
    new THREE.TorusGeometry(ringRadius + 1.25, 0.18, 8, 96),
    titaniumMat
  );
  outerStabilizer.rotation.x = Math.PI / 2;
  stage1Group.add(outerStabilizer);

  // Twin razor-crisp golden-cyan orbital energy conduits
  const innerCyanTrack = new THREE.Mesh(
    new THREE.TorusGeometry(ringRadius - 0.55, 0.11, 6, 96),
    cyanGlowMat
  );
  innerCyanTrack.rotation.x = Math.PI / 2;
  innerCyanTrack.position.y = 0.34;
  stage1Group.add(innerCyanTrack);

  const lowerGoldTrack = new THREE.Mesh(
    new THREE.TorusGeometry(ringRadius - 0.55, 0.11, 6, 96),
    goldGlowMat
  );
  lowerGoldTrack.rotation.x = Math.PI / 2;
  lowerGoldTrack.position.y = -0.34;
  stage1Group.add(lowerGoldTrack);

  // 24 rhythmic radial Dyson truss cross-ribs framing the open ring architecture
  const trussRibGeo = new THREE.BoxGeometry(2.6, 0.22, 0.24);
  const trussPostGeo = new THREE.BoxGeometry(0.22, 1.65, 0.22);
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * Math.PI * 2;
    const ribHolder = new THREE.Group();
    ribHolder.rotation.y = a;

    const topRib = new THREE.Mesh(trussRibGeo, darkTitaniumMat);
    topRib.position.set(ringRadius, 0.65, 0);
    ribHolder.add(topRib);

    const botRib = new THREE.Mesh(trussRibGeo, darkTitaniumMat);
    botRib.position.set(ringRadius, -0.65, 0);
    ribHolder.add(botRib);

    const post = new THREE.Mesh(trussPostGeo, titaniumMat);
    post.position.set(ringRadius, 0, 0);
    ribHolder.add(post);

    stage1Group.add(ribHolder);
  }

  // 12 chamfered orbital telemetry bulkheads around the Dyson ring
  const nodeCoreGeo = new THREE.BoxGeometry(2.2, 1.5, 3.1);
  const nodeCollarGeo = new THREE.BoxGeometry(2.55, 0.42, 2.2);
  const nodeSlitGeo = new THREE.BoxGeometry(2.65, 0.18, 1.35);
  const beaconGeo = new THREE.OctahedronGeometry(0.45, 0);
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    const nodeHolder = new THREE.Group();
    nodeHolder.rotation.y = a;

    const bulkhead = new THREE.Mesh(nodeCoreGeo, i % 3 === 0 ? goldAlloyMat : titaniumMat);
    bulkhead.position.set(ringRadius, 0, 0);
    nodeHolder.add(bulkhead);

    const collar = new THREE.Mesh(nodeCollarGeo, darkTitaniumMat);
    collar.position.set(ringRadius, 0, 0);
    nodeHolder.add(collar);

    const slit = new THREE.Mesh(nodeSlitGeo, i % 2 === 0 ? cyanGlowMat : goldGlowMat);
    slit.position.set(ringRadius, 0, 0);
    nodeHolder.add(slit);

    const nodeBeacon = new THREE.Mesh(
      beaconGeo,
      i % 2 === 0 ? cyanGlowMat : goldGlowMat
    );
    nodeBeacon.position.set(ringRadius, -1.18, 0);
    nodeHolder.add(nodeBeacon);

    stage1Group.add(nodeHolder);
  }

  // --------------------------------------------------------------------------
  // STAGE 2 (>= 30%): 8 Sleek Tapered Dark-Titanium & Gold Aerospace Solar Blades
  // --------------------------------------------------------------------------
  const stage2Group = new THREE.Group();
  stage2Group.name = 'ArkStage2_SolarSails';
  spinGroup.add(stage2Group);

  const bladeBackGeo = createTaperedSolarBladeGeometry(6.8, 2.05, 0.92, 0.14);
  const bladeCellGeo = createTaperedSolarBladeGeometry(6.25, 1.68, 0.72, 0.19);
  const boomGeo = new THREE.BoxGeometry(7.6, 0.34, 0.44);
  const boomTrimGeo = new THREE.BoxGeometry(7.2, 0.14, 0.56);
  const tipPipGeo = new THREE.BoxGeometry(0.42, 0.16, 0.58);

  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
    const wingGroup = new THREE.Group();
    wingGroup.rotation.y = a;

    // Sleek cantilevered titanium-and-gold truss boom projecting outward from r = 66m to r = 73.5m
    const boom = new THREE.Mesh(boomGeo, darkTitaniumMat);
    boom.position.set(ringRadius + 3.6, 0, 0);
    wingGroup.add(boom);

    const boomTrim = new THREE.Mesh(boomTrimGeo, goldAlloyMat);
    boomTrim.position.set(ringRadius + 3.4, 0.16, 0);
    wingGroup.add(boomTrim);

    // Twin swept tapered aerospace photovoltaic blades flanking each boom
    for (const side of [-1, 1]) {
      const sailFrame = new THREE.Group();
      sailFrame.position.set(ringRadius + 0.8, 0.12, side * 1.42);
      sailFrame.rotation.x = side * 0.22;
      sailFrame.rotation.y = -side * 0.16;

      const backing = new THREE.Mesh(bladeBackGeo, goldAlloyMat);
      sailFrame.add(backing);

      const pvCell = new THREE.Mesh(bladeCellGeo, solarSailMat);
      pvCell.position.set(0.24, 0.02, 0);
      sailFrame.add(pvCell);

      const tipGlow = new THREE.Mesh(tipPipGeo, cyanGlowMat);
      tipGlow.position.set(6.72, 0.02, 0);
      sailFrame.add(tipGlow);

      wingGroup.add(sailFrame);
    }

    stage2Group.add(wingGroup);
  }

  // --------------------------------------------------------------------------
  // STAGE 3 (>= 55%): Glowing Cyan Energy Lattice Arcs Connecting the Blades
  // --------------------------------------------------------------------------
  const stage3Group = new THREE.Group();
  stage3Group.name = 'ArkStage3_EnergyLattice';
  spinGroup.add(stage3Group);

  const latticeHoloMat = createHoloShieldMaterial('#38bdf8', 0.36);
  latticeHoloMat.uniforms.uHexScale.value = 22.0;
  latticeHoloMat.fog = false;

  const latticeConduit = new THREE.Mesh(
    new THREE.TorusGeometry(ringRadius + 3.5, 0.16, 8, 96),
    cyanGlowMat
  );
  latticeConduit.rotation.x = Math.PI / 2;
  stage3Group.add(latticeConduit);

  // 8 slender curved holographic energy lattice ribbon arcs spanning between blade quadrants
  for (let i = 0; i < 8; i++) {
    const startAngle = (i / 8) * Math.PI * 2 + 0.18;
    const arcLen = Math.PI * 0.25 - 0.36;
    const ribbonGeo = new THREE.CylinderGeometry(
      ringRadius + 3.75,
      ringRadius + 3.25,
      1.65,
      16,
      1,
      true,
      startAngle,
      arcLen
    );
    const ribbon = new THREE.Mesh(ribbonGeo, latticeHoloMat);
    stage3Group.add(ribbon);
  }

  // --------------------------------------------------------------------------
  // STAGE 4 (>= 75%): 6 Orbital Defense Prism Pylons + Pulsing Golden Halo
  // --------------------------------------------------------------------------
  const stage4Group = new THREE.Group();
  stage4Group.name = 'ArkStage4_PrismPylons';
  counterSpinGroup.add(stage4Group);

  const goldenHalo = new THREE.Mesh(
    new THREE.TorusGeometry(ringRadius + 1.8, 0.22, 8, 96),
    goldGlowMat
  );
  goldenHalo.rotation.x = Math.PI / 2;
  goldenHalo.position.y = 1.45;
  stage4Group.add(goldenHalo);

  const prismPylons: THREE.Object3D[] = [];
  const pylonSpineGeo = new THREE.CylinderGeometry(0.32, 0.48, 3.6, 6);
  const pylonUpperGeo = new THREE.OctahedronGeometry(0.82, 0);
  const pylonLowerGeo = new THREE.OctahedronGeometry(0.72, 0);
  const pylonRingGeo = new THREE.TorusGeometry(1.12, 0.11, 6, 16);

  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + Math.PI / 6;
    const pylonGroup = new THREE.Group();
    pylonGroup.position.set(
      Math.cos(a) * (ringRadius + 1.8),
      0.3,
      Math.sin(a) * (ringRadius + 1.8)
    );
    pylonGroup.rotation.y = -a;

    const spine = new THREE.Mesh(pylonSpineGeo, darkTitaniumMat);
    pylonGroup.add(spine);

    const upperPrism = new THREE.Mesh(pylonUpperGeo, cyanGlowMat);
    upperPrism.scale.set(0.68, 1.48, 0.68);
    upperPrism.position.y = 2.25;
    pylonGroup.add(upperPrism);

    const lowerPrism = new THREE.Mesh(pylonLowerGeo, goldGlowMat);
    lowerPrism.scale.set(0.7, 1.38, 0.7);
    lowerPrism.position.y = -2.15;
    pylonGroup.add(lowerPrism);

    const pylonRing = new THREE.Mesh(pylonRingGeo, goldAlloyMat);
    pylonRing.rotation.x = Math.PI / 2;
    pylonGroup.add(pylonRing);

    stage4Group.add(pylonGroup);
    prismPylons.push(pylonGroup);
  }

  // --------------------------------------------------------------------------
  // STAGE 5 (>= 95%): Radiant Terraforming Crown + Upward Golden Dawn Corona
  // --------------------------------------------------------------------------
  const stage5Group = new THREE.Group();
  stage5Group.name = 'ArkStage5_TerraformingCrown';
  counterSpinGroup.add(stage5Group);

  const outerCrownRing = new THREE.Mesh(
    new THREE.TorusGeometry(ringRadius + 6.8, 0.28, 8, 96),
    goldGlowMat
  );
  outerCrownRing.rotation.x = Math.PI / 2;
  stage5Group.add(outerCrownRing);

  // Upward-sweeping celestial dawn corona (radiates heavenward, never clips gameplay camera)
  const dawnBeamMat = createVolumetricBeamMaterial('#fde047', 0.24);
  dawnBeamMat.fog = false;
  const dawnBeam = new THREE.Mesh(
    new THREE.CylinderGeometry(ringRadius + 4.0, ringRadius - 2.0, 14.0, 48, 1, true),
    dawnBeamMat
  );
  dawnBeam.position.y = 7.2;
  stage5Group.add(dawnBeam);

  const crownSprites: THREE.SpriteMaterial[] = [];
  const crownFinGeo = new THREE.ConeGeometry(0.65, 4.4, 4);
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    const fin = new THREE.Mesh(crownFinGeo, goldAlloyMat);
    fin.position.set(
      Math.cos(a) * (ringRadius + 6.9),
      1.35,
      Math.sin(a) * (ringRadius + 6.9)
    );
    fin.rotation.z = -Math.cos(a) * 0.42;
    fin.rotation.x = Math.sin(a) * 0.42;
    stage5Group.add(fin);

    const spriteMat = new THREE.SpriteMaterial({
      map: getGlowSpriteTexture(),
      color: i % 2 === 0 ? '#fde047' : '#38bdf8',
      transparent: true,
      opacity: 0.62,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      fog: false,
    });
    const glowSprite = new THREE.Sprite(spriteMat);
    glowSprite.position.set(
      Math.cos(a) * (ringRadius + 6.8),
      0.55,
      Math.sin(a) * (ringRadius + 6.8)
    );
    glowSprite.scale.set(7.8, 7.8, 1);
    stage5Group.add(glowSprite);
    crownSprites.push(spriteMat);
  }

  disableShadowsAndCulling(group);

  const stages = [
    { group: stage1Group, threshold: 10, blend: 0 },
    { group: stage2Group, threshold: 30, blend: 0 },
    { group: stage3Group, threshold: 55, blend: 0 },
    { group: stage4Group, threshold: 75, blend: 0 },
    { group: stage5Group, threshold: 95, blend: 0 },
  ];

  // Batch static structural segments inside each Dyson stage BEFORE hiding them
  for (const s of stages) {
    mergeStaticMeshesInGroup(s.group, { skip: prismPylons });
  }

  // Start all stages hidden until progressPct triggers them
  for (const s of stages) {
    s.group.visible = false;
    s.group.scale.setScalar(0.01);
  }

  const update = (
    time: number,
    dt: number,
    progressPct: number,
    nightFactor: number
  ): void => {
    const nf = Math.max(0, Math.min(1, nightFactor));
    const step = Math.min(1, dt * 2.4);

    // Majestic slow celestial hover & counter-rotation
    tiltRoot.position.y = baseHoverY + Math.sin(time * 0.38) * 0.55;
    spinGroup.rotation.y += dt * (0.045 + (progressPct / 100) * 0.035);
    counterSpinGroup.rotation.y -= dt * 0.032;

    // Blueprint ring fades subtly once Stage 1 materializes
    blueprintMat.opacity =
      (progressPct >= 10 ? 0.06 : 0.18 + Math.sin(time * 2.4) * 0.06) * (1 + nf * 0.45);

    // Smoothly materialize each Dyson construction stage
    for (const s of stages) {
      const target = progressPct >= s.threshold ? 1 : 0;
      s.blend += (target - s.blend) * step;
      if (s.blend < 0.01) {
        s.group.visible = false;
      } else {
        s.group.visible = true;
        const eased = 1 - Math.pow(1 - s.blend, 3);
        const sc = 0.72 + eased * 0.28;
        s.group.scale.set(sc, sc, sc);
      }
    }

    // Scale emissive brilliance smoothly with nightFactor (calibrated for refined HDR bloom)
    const pulse = Math.sin(time * 2.0) * 0.18;
    cyanGlowMat.emissiveIntensity = 1.35 + nf * 0.95 + pulse;
    goldGlowMat.emissiveIntensity = 1.4 + nf * 1.0 - pulse * 0.75;
    darkTitaniumMat.emissiveIntensity = 0.16 + nf * 0.32;
    titaniumMat.emissiveIntensity = 0.18 + nf * 0.38;
    goldAlloyMat.emissiveIntensity = 0.22 + nf * 0.44;
    solarSailMat.emissiveIntensity = 0.18 + nf * 0.34;

    latticeHoloMat.uniforms.uTime.value = time;
    latticeHoloMat.uniforms.uOpacity.value = (0.24 + nf * 0.28) * stages[2].blend;

    dawnBeamMat.uniforms.uTime.value = time * 0.8;
    dawnBeamMat.uniforms.uOpacity.value = (0.18 + nf * 0.22) * stages[4].blend;

    for (let i = 0; i < prismPylons.length; i++) {
      prismPylons[i].position.y = 0.3 + Math.sin(time * 1.6 + i * 1.05) * 0.55;
    }
    for (let i = 0; i < crownSprites.length; i++) {
      crownSprites[i].opacity =
        (0.45 + Math.sin(time * 2.4 + i) * 0.16 + nf * 0.2) * stages[4].blend;
    }
  };

  const dispose = (): void => {
    disposeObjectSubtree(group);
  };

  return { group, update, dispose };
}

// ============================================================================
// 2. Procedural Cosmic SkyDome Shader (Day Sun, Night Aurora, Void Eclipse)
// ============================================================================

export function createCosmicSkyDome(): CosmicSkyDomeRig {
  const geo = new THREE.SphereGeometry(245, 32, 20);

  const mat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uNightFactor: { value: 0 },
      uBossFactor: { value: 0 },
      uDustFactor: { value: 0 },
      uIonFactor: { value: 0 },
      uCrimsonFactor: { value: 0 },
    },
    vertexShader: /* glsl */ `
      varying vec3 vLocalDir;

      void main() {
        vLocalDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uNightFactor;
      uniform float uBossFactor;
      uniform float uDustFactor;
      uniform float uIonFactor;
      uniform float uCrimsonFactor;

      varying vec3 vLocalDir;

      float hash21(vec2 p) {
        p = fract(p * vec2(127.1, 311.7));
        p += dot(p, p + 34.53);
        return fract(p.x * p.y);
      }

      float noise2(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        vec2 u = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(hash21(i), hash21(i + vec2(1.0, 0.0)), u.x),
          mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), u.x),
          u.y
        );
      }

      float fbm(vec2 p) {
        float v = 0.0;
        float a = 0.5;
        mat2 m = mat2(0.8, 0.6, -0.6, 0.8);
        for (int i = 0; i < 4; i++) {
          v += a * noise2(p);
          p = m * p * 2.03 + vec2(13.1, 7.7);
          a *= 0.5;
        }
        return v;
      }

      void main() {
        vec3 dir = normalize(vLocalDir);
        float elev = clamp(dir.y, -0.2, 1.0);
        float h = smoothstep(-0.08, 0.88, elev);
        float azim = atan(dir.z, dir.x);
        vec2 skyUv = vec2(azim * 0.6366, elev * 2.2);

        // ------------------------------------------------------------------
        // DAY / GOLDEN-DUSK SKY: Luminous Amber-Rose Horizon -> Deep Sapphire-Indigo Zenith
        // ------------------------------------------------------------------
        vec3 dayHorizon = mix(vec3(0.98, 0.56, 0.34), vec3(0.88, 0.46, 0.25), uDustFactor);
        vec3 dayRoseBelt = mix(vec3(0.74, 0.39, 0.42), vec3(0.76, 0.43, 0.31), uDustFactor);
        vec3 dayMidSapphire = mix(vec3(0.21, 0.26, 0.45), vec3(0.44, 0.34, 0.35), uDustFactor * 0.65);
        vec3 dayZenith = vec3(0.055, 0.125, 0.29);

        // Smooth 4-stop atmospheric Rayleigh scattering transition
        vec3 dayCol = mix(dayHorizon, dayRoseBelt, smoothstep(0.0, 0.17, elev));
        dayCol = mix(dayCol, dayMidSapphire, smoothstep(0.11, 0.34, elev));
        dayCol = mix(dayCol, dayZenith, smoothstep(0.28, 0.78, elev));

        // Stylized Golden-Hour Sun Glow & Low-Horizon Mie Atmospheric Scattering
        vec3 sunDir = normalize(vec3(0.48, 0.31, -0.82));
        float sunDot = max(0.0001, dot(dir, sunDir));
        float sunAzimAlign = max(0.0001, dot(normalize(vec2(dir.x, dir.z) + vec2(1e-5)), normalize(vec2(sunDir.x, sunDir.z))));
        float rimDist = max(0.0, elev - 0.012) * 10.5;
        float horizonRim = exp(-rimDist * rimDist) * smoothstep(-0.08, 0.015, elev);
        vec3 scatterTint = mix(vec3(0.85, 0.38, 0.30), vec3(1.12, 0.68, 0.36), pow(sunAzimAlign, 1.8));
        dayCol += scatterTint * horizonRim * (0.34 + 0.18 * uDustFactor);

        float sunGlow = pow(sunDot, 8.0) * 0.38 + pow(sunDot, 96.0) * 0.85;
        float sunDisc = smoothstep(0.9968, 0.9992, sunDot);
        dayCol += vec3(1.04, 0.78, 0.48) * sunGlow + vec3(1.38, 1.24, 0.96) * sunDisc;

        // Multi-layered sunlit dusk cirrus & desert dust veil clouds (warm rose-gold undersides)
        float cloudN = fbm(vec2(skyUv.x * 2.1 + uTime * 0.016, skyUv.y * 2.9 - uTime * 0.007));
        float cloudDetail = fbm(vec2(skyUv.x * 4.4 - uTime * 0.011, skyUv.y * 5.2 + 3.1));
        float cloudMask = smoothstep(0.44, 0.84, cloudN * 0.72 + cloudDetail * 0.28);
        float cloudBand = cloudMask * smoothstep(0.02, 0.16, elev) * (1.0 - smoothstep(0.36, 0.72, elev));
        vec3 cloudLit = mix(vec3(1.02, 0.68, 0.48), vec3(0.84, 0.54, 0.56), smoothstep(0.08, 0.32, elev));
        dayCol = mix(dayCol, cloudLit, cloudBand * (0.28 + uDustFactor * 0.26));

        // ------------------------------------------------------------------
        // NIGHT SKY: Deep Twilight Indigo + Twinkling Starfield + Alien Aurora
        // ------------------------------------------------------------------
        vec3 nightHorizon = vec3(0.08, 0.105, 0.23);
        vec3 nightMid = vec3(0.036, 0.056, 0.155);
        vec3 nightZenith = vec3(0.012, 0.02, 0.072);

        vec3 nightCol = mix(nightHorizon, nightMid, smoothstep(0.0, 0.34, h));
        nightCol = mix(nightCol, nightZenith, smoothstep(0.26, 0.94, h));

        // Faint twilight airglow rim along the mountain skyline for crisp mesa silhouettes at night
        float nightRimDist = max(0.0, elev - 0.01) * 13.0;
        float nightHorizonAirglow = exp(-nightRimDist * nightRimDist) * smoothstep(-0.06, 0.02, elev);
        nightCol += vec3(0.11, 0.09, 0.19) * nightHorizonAirglow * 0.55;

        // Faint diagonal cosmic nebula dust ribbon
        float nebulaCoord = dir.x * 0.65 + dir.y * 0.55 - dir.z * 0.52;
        float nebulaBand = exp(-nebulaCoord * nebulaCoord * 9.0) * smoothstep(0.08, 0.45, elev);
        float nebulaTex = fbm(vec2(azim * 2.6, elev * 5.2));
        nightCol += mix(vec3(0.08, 0.20, 0.32), vec3(0.24, 0.10, 0.34), nebulaTex) * nebulaBand * 0.48;

        // Procedural 2-layer twinkling starfield (bright stars also peek faintly in high sapphire dusk)
        vec3 starAccum = vec3(0.0);
        if (elev > 0.02) {
          vec2 starGridA = vec2(azim * 26.0, elev * 46.0);
          vec2 cellA = floor(starGridA);
          vec2 fA = fract(starGridA) - 0.5;
          float rndA = hash21(cellA);
          if (rndA > 0.86) {
            vec2 offsetA = (vec2(hash21(cellA + 11.3), hash21(cellA + 27.9)) - 0.5) * 0.65;
            float dA = length(fA - offsetA);
            float twinkle = 0.65 + 0.35 * sin(uTime * (2.5 + rndA * 4.5) + rndA * 40.0);
            float starA = smoothstep(0.16, 0.02, dA) * twinkle * smoothstep(0.02, 0.22, elev);
            vec3 starTint = mix(vec3(0.75, 0.88, 1.0), vec3(1.0, 0.92, 0.78), fract(rndA * 17.0));
            starAccum += starTint * starA * 1.15;
          }

          vec2 starGridB = vec2(azim * 54.0 + 19.0, elev * 88.0);
          vec2 cellB = floor(starGridB);
          vec2 fB = fract(starGridB) - 0.5;
          float rndB = hash21(cellB);
          if (rndB > 0.91) {
            float dB = length(fB);
            float twinkleB = 0.55 + 0.45 * sin(uTime * 3.8 + rndB * 60.0);
            float starB = smoothstep(0.18, 0.03, dB) * twinkleB * smoothstep(0.05, 0.28, elev);
            starAccum += vec3(0.82, 0.92, 1.0) * starB * 0.75;
          }
        }
        nightCol += starAccum;
        // Whisper of upper-zenith stars in the deep sapphire dusk vault
        dayCol += starAccum * smoothstep(0.24, 0.58, elev) * 0.26 * (1.0 - uDustFactor * 0.75);

        // Shimmering Emerald / Violet Alien Aurora Curtains
        float auroraBand = smoothstep(0.12, 0.30, elev) * (1.0 - smoothstep(0.48, 0.84, elev));
        float wave1 = sin(azim * 4.0 + uTime * 0.32 + fbm(vec2(azim * 1.8, uTime * 0.14)) * 4.2);
        float wave2 = sin(azim * 7.0 - uTime * 0.48 + elev * 5.0);
        float curtain = smoothstep(-0.15, 0.88, wave1 * 0.65 + wave2 * 0.35);
        float verticalStreaks = 0.62 + 0.38 * noise2(vec2(azim * 14.0 + uTime * 0.25, elev * 3.5));
        float auroraIntensity = auroraBand * curtain * verticalStreaks * (0.68 + uIonFactor * 0.65);

        vec3 auroraEmerald = vec3(0.12, 0.92, 0.72);
        vec3 auroraViolet = vec3(0.64, 0.24, 0.96);
        vec3 auroraCol = mix(auroraEmerald, auroraViolet, smoothstep(0.24, 0.64, elev));
        nightCol += auroraCol * auroraIntensity * 0.72;

        // Blend Day & Night smoothly + enrich twilight amber-rose scattering peak along mountain skyline
        float nf = clamp(uNightFactor, 0.0, 1.0);
        vec3 col = mix(dayCol, nightCol, nf);
        float duskPeak = sin(nf * 3.14159265);
        float duskDist = max(0.0, elev - 0.045) * 9.0;
        float duskBand = exp(-duskDist * duskDist) * smoothstep(-0.05, 0.02, elev);
        vec3 duskAfterglow = mix(vec3(0.95, 0.36, 0.34), vec3(1.08, 0.58, 0.28), pow(sunAzimAlign, 1.5));
        col += duskAfterglow * duskBand * duskPeak * 0.28;

        // Ion storm subtle electric sky tint & flickering upper arcs
        if (uIonFactor > 0.01) {
          float ionFlash = pow(max(0.0, sin(uTime * 7.3) * sin(uTime * 13.1)), 6.0);
          col += vec3(0.18, 0.45, 0.78) * uIonFactor * (0.14 + ionFlash * 0.35) * smoothstep(0.05, 0.55, elev);
        }

        // ------------------------------------------------------------------
        // BOSS / VOID ECLIPSE: Deep Crimson Sky + Eclipse Corona + Lightning Pulses
        // ------------------------------------------------------------------
        float eclipseStrength = clamp(max(uBossFactor, uCrimsonFactor), 0.0, 1.0);
        if (eclipseStrength > 0.01) {
          vec3 bossHorizon = vec3(0.42, 0.06, 0.13);
          vec3 bossZenith = vec3(0.07, 0.012, 0.04);
          vec3 bossSky = mix(bossHorizon, bossZenith, smoothstep(0.0, 0.78, h));

          // Swirling crimson storm clouds
          float stormN = fbm(vec2(skyUv.x * 3.0 - uTime * 0.06, skyUv.y * 3.4 + uTime * 0.03));
          bossSky += vec3(0.55, 0.07, 0.12) * smoothstep(0.45, 0.85, stormN) * 0.45;

          // Void Eclipse Corona (dark core ringed by molten crimson fire)
          vec3 eclipseDir = normalize(vec3(-0.34, 0.46, -0.82));
          float eDot = max(0.0, dot(dir, eclipseDir));
          float coronaNoise = 0.78 + 0.32 * noise2(vec2(azim * 18.0, uTime * 1.4));
          float coronaRing = exp(-pow((eDot - 0.986) * 95.0, 2.0)) * coronaNoise;
          float outerRedGlow = pow(eDot, 12.0) * 0.55;
          float voidCore = smoothstep(0.987, 0.992, eDot);

          bossSky += vec3(1.15, 0.16, 0.12) * outerRedGlow + vec3(1.55, 0.36, 0.18) * coronaRing;
          bossSky = mix(bossSky, vec3(0.02, 0.005, 0.015), voidCore * 0.96);

          // Subtle crimson lightning storm pulses
          float boltPulse = pow(max(0.0, sin(uTime * 4.7) * sin(uTime * 11.3 + 1.4)), 10.0);
          float boltMask = smoothstep(0.52, 0.86, fbm(vec2(azim * 5.0 + uTime * 0.3, elev * 4.0)));
          bossSky += vec3(1.1, 0.18, 0.24) * boltPulse * boltMask * 0.95;

          col = mix(col, bossSky, eclipseStrength * 0.86);
        }

        // Subtle dark ground hemisphere anchor below horizon
        col = mix(vec3(0.06, 0.05, 0.06), col, smoothstep(-0.18, 0.02, elev));

        gl_FragColor = vec4(col, 1.0);
      }
    `,
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
  });

  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = 'CosmicSkyDome';
  mesh.frustumCulled = false;
  mesh.renderOrder = -100;

  let bossBlend = 0;
  let dustBlend = 0;
  let ionBlend = 0;
  let crimsonBlend = 0;

  const update = (
    time: number,
    nightFactor: number,
    isBoss: boolean,
    weatherState: WeatherState
  ): void => {
    const rate = 0.04;
    bossBlend += ((isBoss ? 1 : 0) - bossBlend) * rate;
    dustBlend += ((weatherState === 'dust_wind' ? 1 : 0) - dustBlend) * rate;
    ionBlend += ((weatherState === 'ion_storm' ? 1 : 0) - ionBlend) * rate;
    crimsonBlend += ((weatherState === 'crimson_eclipse' ? 1 : 0) - crimsonBlend) * rate;

    mat.uniforms.uTime.value = time;
    mat.uniforms.uNightFactor.value = Math.max(0, Math.min(1, nightFactor));
    mat.uniforms.uBossFactor.value = bossBlend;
    mat.uniforms.uDustFactor.value = dustBlend;
    mat.uniforms.uIonFactor.value = ionBlend;
    mat.uniforms.uCrimsonFactor.value = crimsonBlend;
  };

  const dispose = (): void => {
    geo.dispose();
    mat.dispose();
  };

  return { mesh, update, dispose };
}


// ============================================================================
// 5. Industrial Power Grid Visuals (Batched Catenary Lines + Instanced Orbs)
// ============================================================================

const MAX_POWER_ORBS = 192;

interface PowerLinkRuntime {
  curve: THREE.QuadraticBezierCurve3;
  orbPhases: number[];
  isRelay: boolean;
  tintColor: THREE.Color | null;
}

const COLOR_POWER_OVERDRIVE_LINE = new THREE.Color('#38bdf8');
const COLOR_POWER_OVERDRIVE_ORB = new THREE.Color('#facc15');
const COLOR_POWER_NOMINAL_LINE = new THREE.Color('#38bdf8');
const COLOR_POWER_NOMINAL_ORB = new THREE.Color('#7dd3fc');
const COLOR_POWER_LOW_LINE = new THREE.Color('#f59e0b');
const COLOR_POWER_LOW_ORB = new THREE.Color('#fb923c');

export class PowerGridVisuals implements IPowerGridVisuals {
  public readonly group = new THREE.Group();

  private links: PowerLinkRuntime[] = [];
  private linkMeshes: THREE.Mesh[] = [];
  private readonly tintedLineMats = new Map<string, THREE.MeshBasicMaterial>();
  private readonly orbGeo = new THREE.SphereGeometry(0.16, 8, 6);
  private readonly orbMat: THREE.MeshBasicMaterial;
  private readonly orbMesh: THREE.InstancedMesh;
  private readonly lineMat: THREE.MeshBasicMaterial;
  private readonly relayLineMat: THREE.MeshBasicMaterial;

  // Scratch math objects (zero runtime GC)
  private readonly tempStart = new THREE.Vector3();
  private readonly tempMid = new THREE.Vector3();
  private readonly tempEnd = new THREE.Vector3();
  private readonly tempPos = new THREE.Vector3();
  private readonly tempScale = new THREE.Vector3();
  private readonly tempQuat = new THREE.Quaternion();
  private readonly tempMat4 = new THREE.Matrix4();
  private readonly tempOrbBase = new THREE.Color();
  private readonly tempOrbColor = new THREE.Color();

  constructor() {
    this.group.name = 'PowerGridVisuals';

    this.lineMat = new THREE.MeshBasicMaterial({
      color: COLOR_POWER_NOMINAL_LINE.clone(),
      transparent: true,
      opacity: 0.62,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });

    this.relayLineMat = new THREE.MeshBasicMaterial({
      color: COLOR_POWER_NOMINAL_LINE.clone(),
      transparent: true,
      opacity: 0.78,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });

    // Base color stays #ffffff so instanceColor drives overdrive/nominal/brownout + optional tintHex cleanly
    this.orbMat = new THREE.MeshBasicMaterial({
      color: '#ffffff',
      vertexColors: false,
      transparent: true,
      opacity: 0.95,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });

    this.orbMesh = new THREE.InstancedMesh(
      this.orbGeo,
      this.orbMat,
      MAX_POWER_ORBS
    );
    this.orbMesh.name = 'PowerGridEnergyOrbs';
    this.orbMesh.count = 0;
    this.orbMesh.frustumCulled = false;
    this.orbMesh.castShadow = false;
    this.orbMesh.receiveShadow = false;

    // Pre-initialize instanceColor buffer for WebGL/SwiftShader safety
    for (let i = 0; i < MAX_POWER_ORBS; i++) {
      this.orbMesh.setColorAt(i, COLOR_POWER_NOMINAL_ORB);
    }
    if (this.orbMesh.instanceColor) {
      this.orbMesh.instanceColor.needsUpdate = true;
    }
    this.group.add(this.orbMesh);
  }

  private getOrCreateTintedLineMat(tintHex: string, isRelay: boolean): THREE.MeshBasicMaterial {
    const key = `${isRelay ? 'R' : 'N'}:${tintHex}`;
    let mat = this.tintedLineMats.get(key);
    if (!mat) {
      mat = new THREE.MeshBasicMaterial({
        color: new THREE.Color(tintHex),
        transparent: true,
        opacity: isRelay ? 0.78 : 0.62,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      this.tintedLineMats.set(key, mat);
    }
    return mat;
  }

  private clearLinks(): void {
    for (const mesh of this.linkMeshes) {
      this.group.remove(mesh);
      mesh.geometry.dispose();
    }
    this.linkMeshes.length = 0;
    this.links.length = 0;
    this.orbMesh.count = 0;
  }

  private addMergedLinkBatch(
    geos: THREE.BufferGeometry[],
    mat: THREE.MeshBasicMaterial
  ): void {
    if (geos.length === 0) return;
    const merged = geos.length === 1 ? geos[0] : mergeGeometries(geos, false);
    if (geos.length > 1) {
      for (const g of geos) g.dispose();
    }
    if (!merged) return;

    const mesh = new THREE.Mesh(merged, mat);
    mesh.castShadow = false;
    mesh.receiveShadow = false;
    mesh.frustumCulled = false;
    this.group.add(mesh);
    this.linkMeshes.push(mesh);
  }

  public rebuildLinks(endpoints: readonly PowerLinkEndpoint[]): void {
    this.clearLinks();
    if (endpoints.length === 0) return;

    const regularGeos: THREE.BufferGeometry[] = [];
    const relayGeos: THREE.BufferGeometry[] = [];
    const tintedBuckets = new Map<
      THREE.MeshBasicMaterial,
      THREE.BufferGeometry[]
    >();

    let remainingOrbBudget = MAX_POWER_ORBS;

    for (const ep of endpoints) {
      this.tempStart.set(ep.fromX, ep.fromY, ep.fromZ);
      this.tempEnd.set(ep.toX, ep.toY, ep.toZ);
      const dist = this.tempStart.distanceTo(this.tempEnd);
      if (dist < 0.25) continue;

      const isRelay = Boolean(ep.isRelay);
      const archLift = isRelay
        ? Math.min(8.5, 2.2 + dist * 0.14)
        : Math.min(2.6, 0.55 + dist * 0.085);

      this.tempMid.set(
        (ep.fromX + ep.toX) * 0.5,
        Math.max(ep.fromY, ep.toY) + archLift,
        (ep.fromZ + ep.toZ) * 0.5
      );

      const curve = new THREE.QuadraticBezierCurve3(
        this.tempStart.clone(),
        this.tempMid.clone(),
        this.tempEnd.clone()
      );
      const segments = isRelay ? 26 : 14;
      const radius = isRelay ? 0.095 : 0.052;
      const tubeGeo = new THREE.TubeGeometry(curve, segments, radius, 5, false);

      let tintColor: THREE.Color | null = null;
      if (ep.tintHex) {
        tintColor = new THREE.Color(ep.tintHex);
        const tintedMat = this.getOrCreateTintedLineMat(ep.tintHex, isRelay);
        let bucket = tintedBuckets.get(tintedMat);
        if (!bucket) {
          bucket = [];
          tintedBuckets.set(tintedMat, bucket);
        }
        bucket.push(tubeGeo);
      } else if (isRelay) {
        relayGeos.push(tubeGeo);
      } else {
        regularGeos.push(tubeGeo);
      }

      const desiredOrbs = isRelay ? 4 : dist > 10 ? 2 : 1;
      const orbCount = Math.min(desiredOrbs, remainingOrbBudget);
      remainingOrbBudget -= orbCount;
      const orbPhases: number[] = [];
      for (let i = 0; i < orbCount; i++) {
        orbPhases.push(i / Math.max(1, desiredOrbs));
      }

      this.links.push({ curve, orbPhases, isRelay, tintColor });
    }

    this.addMergedLinkBatch(regularGeos, this.lineMat);
    this.addMergedLinkBatch(relayGeos, this.relayLineMat);
    for (const [mat, geos] of tintedBuckets) {
      this.addMergedLinkBatch(geos, mat);
    }
  }

  public update(
    time: number,
    dt: number,
    efficiency: number,
    overdrive: boolean
  ): void {
    if (this.links.length === 0) {
      if (this.orbMesh.count !== 0) this.orbMesh.count = 0;
      return;
    }

    const isLowPower = !overdrive && efficiency < 0.99;

    let pulseSpeed: number;
    let lineOpacity: number;
    let relayOpacity: number;
    if (overdrive) {
      this.lineMat.color.copy(COLOR_POWER_OVERDRIVE_LINE);
      this.relayLineMat.color.copy(COLOR_POWER_OVERDRIVE_LINE);
      this.tempOrbBase.copy(COLOR_POWER_OVERDRIVE_ORB);
      const shimmer = 0.72 + Math.sin(time * 6.5) * 0.16;
      lineOpacity = shimmer;
      relayOpacity = Math.min(1, shimmer + 0.15);
      this.orbMat.opacity = 1.0;
      pulseSpeed = 0.74;
    } else if (!isLowPower) {
      this.lineMat.color.copy(COLOR_POWER_NOMINAL_LINE);
      this.relayLineMat.color.copy(COLOR_POWER_NOMINAL_LINE);
      this.tempOrbBase.copy(COLOR_POWER_NOMINAL_ORB);
      lineOpacity = 0.56 + Math.sin(time * 3.2) * 0.08;
      relayOpacity = 0.74 + Math.sin(time * 3.2) * 0.1;
      this.orbMat.opacity = 0.92;
      pulseSpeed = 0.46;
    } else {
      // Smooth amber-orange brownout warning state
      const severe = Math.max(0, Math.min(1, (0.99 - efficiency) / 0.55));
      this.lineMat.color
        .copy(COLOR_POWER_OVERDRIVE_ORB)
        .lerp(COLOR_POWER_LOW_LINE, 0.45 + severe * 0.55);
      this.relayLineMat.color.copy(this.lineMat.color);
      this.tempOrbBase
        .copy(COLOR_POWER_OVERDRIVE_ORB)
        .lerp(COLOR_POWER_LOW_ORB, 0.35 + severe * 0.65);
      const warnPulse = 0.34 + (Math.sin(time * 7.5) * 0.5 + 0.5) * 0.38;
      lineOpacity = warnPulse;
      relayOpacity = warnPulse + 0.12;
      this.orbMat.opacity = 0.6 + warnPulse * 0.4;
      pulseSpeed = 0.22;
    }

    this.lineMat.opacity = lineOpacity;
    this.relayLineMat.opacity = relayOpacity;

    // Keep any optional tinted link materials breathing cleanly in sync
    for (const [key, mat] of this.tintedLineMats) {
      mat.opacity = key.startsWith('R:') ? relayOpacity : lineOpacity;
    }

    let orbIndex = 0;
    for (let l = 0; l < this.links.length; l++) {
      const link = this.links[l];
      const speed = link.isRelay ? pulseSpeed * 0.65 : pulseSpeed;
      const sc = link.isRelay ? 1.45 : 0.92;
      this.tempScale.setScalar(sc);

      if (link.tintColor) {
        this.tempOrbColor.copy(link.tintColor);
        if (isLowPower) {
          this.tempOrbColor.lerp(COLOR_POWER_LOW_ORB, 0.45);
        }
      } else {
        this.tempOrbColor.copy(this.tempOrbBase);
      }

      const phases = link.orbPhases;
      for (let i = 0; i < phases.length; i++) {
        if (orbIndex >= MAX_POWER_ORBS) break;
        const nextPhase = (phases[i] + dt * speed) % 1;
        phases[i] = nextPhase;
        link.curve.getPointAt(nextPhase, this.tempPos);
        this.tempMat4.compose(this.tempPos, this.tempQuat, this.tempScale);
        this.orbMesh.setMatrixAt(orbIndex, this.tempMat4);
        this.orbMesh.setColorAt(orbIndex, this.tempOrbColor);
        orbIndex++;
      }
      if (orbIndex >= MAX_POWER_ORBS) break;
    }

    this.orbMesh.count = orbIndex;
    if (orbIndex > 0) {
      this.orbMesh.instanceMatrix.needsUpdate = true;
      if (this.orbMesh.instanceColor) {
        this.orbMesh.instanceColor.needsUpdate = true;
      }
    }
  }

  public dispose(): void {
    this.clearLinks();
    this.group.remove(this.orbMesh);
    this.orbGeo.dispose();
    this.orbMat.dispose();
    this.orbMesh.dispose();
    this.lineMat.dispose();
    this.relayLineMat.dispose();
    for (const mat of this.tintedLineMats.values()) {
      mat.dispose();
    }
    this.tintedLineMats.clear();
  }
}

// ============================================================================
// 6. Orbital Carrier Rocket Launch & Docking Flash System
// ============================================================================

interface ActiveRocket {
  root: THREE.Group;
  flameCone: THREE.Mesh;
  flareSprite: THREE.Sprite;
  velocityY: number;
  age: number;
  puffTimer: number;
  color: THREE.Color;
}

interface ExhaustPuff {
  sprite: THREE.Sprite;
  mat: THREE.SpriteMaterial;
  age: number;
  maxAge: number;
  driftX: number;
  driftZ: number;
  startScale: number;
}

interface DockingFlash {
  ring: THREE.Mesh;
  ringMat: THREE.MeshBasicMaterial;
  sprite: THREE.Sprite;
  spriteMat: THREE.SpriteMaterial;
  age: number;
  maxAge: number;
}

export class OrbitalRocketSystem implements IOrbitalRocketSystem {
  public readonly group = new THREE.Group();

  private readonly rockets: ActiveRocket[] = [];
  private readonly puffs: ExhaustPuff[] = [];
  private readonly flashes: DockingFlash[] = [];

  // Shared rocket geometry & opaque materials
  private readonly fuselageGeo = new THREE.CylinderGeometry(0.18, 0.24, 1.55, 8);
  private readonly noseGeo = new THREE.ConeGeometry(0.18, 0.56, 8);
  private readonly finGeo = new THREE.BoxGeometry(0.05, 0.42, 0.28);
  private readonly flameGeo = new THREE.ConeGeometry(0.24, 1.45, 8);
  private readonly flashRingGeo = new THREE.RingGeometry(0.65, 1.15, 24);

  private readonly whiteHullMat = new THREE.MeshStandardMaterial({
    color: '#f1f5f9',
    roughness: 0.24,
    metalness: 0.65,
    emissive: '#334155',
    emissiveIntensity: 0.25,
    fog: false,
  });

  private readonly goldBandMat = new THREE.MeshStandardMaterial({
    color: '#facc15',
    emissive: '#f59e0b',
    emissiveIntensity: 0.85,
    roughness: 0.22,
    metalness: 0.85,
    fog: false,
  });

  private readonly finMat = new THREE.MeshStandardMaterial({
    color: '#1e293b',
    roughness: 0.34,
    metalness: 0.82,
    fog: false,
  });

  private readonly flameMat = new THREE.MeshBasicMaterial({
    color: '#fb923c',
    transparent: true,
    opacity: 0.92,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    fog: false,
  });

  constructor() {
    this.group.name = 'OrbitalRocketSystem';
    this.flashRingGeo.rotateX(-Math.PI / 2);
  }

  public launchFrom(x: number, y: number, z: number, colorHex = '#fde047'): void {
    const color = new THREE.Color(colorHex);
    const root = new THREE.Group();
    root.position.set(x, y, z);

    const fuselage = new THREE.Mesh(this.fuselageGeo, this.whiteHullMat);
    fuselage.position.y = 0.78;
    root.add(fuselage);

    const nose = new THREE.Mesh(this.noseGeo, this.goldBandMat);
    nose.position.y = 1.82;
    root.add(nose);

    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2;
      const fin = new THREE.Mesh(this.finGeo, this.finMat);
      fin.position.set(Math.cos(a) * 0.24, 0.24, Math.sin(a) * 0.24);
      fin.rotation.y = -a + Math.PI / 2;
      root.add(fin);
    }

    const flameCone = new THREE.Mesh(this.flameGeo, this.flameMat);
    flameCone.rotation.x = Math.PI;
    flameCone.position.y = -0.68;
    root.add(flameCone);

    const flareMat = new THREE.SpriteMaterial({
      map: getGlowSpriteTexture(),
      color,
      transparent: true,
      opacity: 0.92,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      fog: false,
    });
    const flareSprite = new THREE.Sprite(flareMat);
    flareSprite.position.y = -0.22;
    flareSprite.scale.set(2.4, 2.4, 1);
    root.add(flareSprite);

    disableShadowsAndCulling(root);
    this.group.add(root);

    this.rockets.push({
      root,
      flameCone,
      flareSprite,
      velocityY: 4.5,
      age: 0,
      puffTimer: 0,
      color,
    });
  }

  private spawnExhaustPuff(pos: THREE.Vector3, color: THREE.Color): void {
    const mat = new THREE.SpriteMaterial({
      map: getSoftSmokeTexture(),
      color: new THREE.Color('#fde68a').lerp(color, 0.35),
      transparent: true,
      opacity: 0.56,
      depthWrite: false,
      fog: false,
    });
    const sprite = new THREE.Sprite(mat);
    sprite.position.set(
      pos.x + (Math.random() - 0.5) * 0.35,
      pos.y - 0.45,
      pos.z + (Math.random() - 0.5) * 0.35
    );
    const startScale = 0.85 + Math.random() * 0.55;
    sprite.scale.set(startScale, startScale, 1);
    sprite.frustumCulled = false;
    this.group.add(sprite);

    this.puffs.push({
      sprite,
      mat,
      age: 0,
      maxAge: 0.72 + Math.random() * 0.32,
      driftX: (Math.random() - 0.5) * 1.1,
      driftZ: (Math.random() - 0.5) * 1.1,
      startScale,
    });
  }

  private spawnDockingFlash(pos: THREE.Vector3, color: THREE.Color): void {
    const ringMat = new THREE.MeshBasicMaterial({
      color: color.clone(),
      transparent: true,
      opacity: 0.95,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
      fog: false,
    });
    const ring = new THREE.Mesh(this.flashRingGeo, ringMat);
    ring.position.copy(pos);
    ring.frustumCulled = false;
    this.group.add(ring);

    const spriteMat = new THREE.SpriteMaterial({
      map: getGlowSpriteTexture(),
      color: '#fef08a',
      transparent: true,
      opacity: 1.0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      fog: false,
    });
    const sprite = new THREE.Sprite(spriteMat);
    sprite.position.copy(pos);
    sprite.scale.set(4.5, 4.5, 1);
    sprite.frustumCulled = false;
    this.group.add(sprite);

    this.flashes.push({
      ring,
      ringMat,
      sprite,
      spriteMat,
      age: 0,
      maxAge: 0.62,
    });
  }

  public update(dt: number): void {
    const clampedDt = Math.min(0.1, Math.max(0, dt));

    // Update climbing carrier rockets
    for (let i = this.rockets.length - 1; i >= 0; i--) {
      const r = this.rockets[i];
      r.age += clampedDt;
      // Accelerates smoothly into upper atmosphere (reaches y = 65m briskly)
      const accel = 18.0 + r.age * 16.0;
      r.velocityY += accel * clampedDt;
      r.root.position.y += r.velocityY * clampedDt;
      r.root.rotation.y += clampedDt * 2.8;

      // Blazing pulsing thruster plume
      const flameStretch = 1.05 + Math.sin(r.age * 46.0) * 0.28 + r.age * 0.35;
      r.flameCone.scale.set(1.0, flameStretch, 1.0);
      const flareSc = 2.1 + Math.sin(r.age * 38.0) * 0.45;
      r.flareSprite.scale.set(flareSc, flareSc, 1);

      r.puffTimer += clampedDt;
      if (r.puffTimer >= 0.045) {
        r.puffTimer = 0;
        this.spawnExhaustPuff(r.root.position, r.color);
      }

      if (r.root.position.y >= 65.0) {
        this.spawnDockingFlash(r.root.position, r.color);
        this.group.remove(r.root);
        (r.flareSprite.material as THREE.SpriteMaterial).dispose();
        this.rockets.splice(i, 1);
      }
    }

    // Update trailing exhaust puffs
    for (let i = this.puffs.length - 1; i >= 0; i--) {
      const p = this.puffs[i];
      p.age += clampedDt;
      const t = p.age / p.maxAge;
      if (t >= 1) {
        this.group.remove(p.sprite);
        p.mat.dispose();
        this.puffs.splice(i, 1);
        continue;
      }
      p.sprite.position.x += p.driftX * clampedDt;
      p.sprite.position.z += p.driftZ * clampedDt;
      p.sprite.position.y -= 0.7 * clampedDt;
      const sc = p.startScale * (1 + t * 2.6);
      p.sprite.scale.set(sc, sc, 1);
      p.mat.opacity = 0.55 * (1 - t) * (1 - t);
    }

    // Update golden orbital docking flashes
    for (let i = this.flashes.length - 1; i >= 0; i--) {
      const f = this.flashes[i];
      f.age += clampedDt;
      const t = f.age / f.maxAge;
      if (t >= 1) {
        this.group.remove(f.ring);
        this.group.remove(f.sprite);
        f.ringMat.dispose();
        f.spriteMat.dispose();
        this.flashes.splice(i, 1);
        continue;
      }
      const easeOut = 1 - Math.pow(1 - t, 3);
      f.ring.scale.setScalar(1 + easeOut * 6.5);
      f.ringMat.opacity = 0.92 * (1 - t);
      const spScale = 4.5 + easeOut * 9.5;
      f.sprite.scale.set(spScale, spScale, 1);
      f.spriteMat.opacity = Math.max(0, 1 - t * 1.15);
    }
  }

  public dispose(): void {
    for (const r of this.rockets) {
      this.group.remove(r.root);
      (r.flareSprite.material as THREE.SpriteMaterial).dispose();
    }
    this.rockets.length = 0;

    for (const p of this.puffs) {
      this.group.remove(p.sprite);
      p.mat.dispose();
    }
    this.puffs.length = 0;

    for (const f of this.flashes) {
      this.group.remove(f.ring);
      this.group.remove(f.sprite);
      f.ringMat.dispose();
      f.spriteMat.dispose();
    }
    this.flashes.length = 0;

    this.fuselageGeo.dispose();
    this.noseGeo.dispose();
    this.finGeo.dispose();
    this.flameGeo.dispose();
    this.flashRingGeo.dispose();
    this.whiteHullMat.dispose();
    this.goldBandMat.dispose();
    this.finMat.dispose();
    this.flameMat.dispose();
  }
}

