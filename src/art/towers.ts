// ============================================================================
// LAST BEACON: ASHES OF TERRA (《最后信标：地球余烬》)
// AAA Military-Industrial 3D Defense Tower Library (8 Towers × 3 Upgrade Tiers)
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
import {
  createEnergyCoreMaterial,
  createHoloShieldMaterial,
  createTacticalAuraMaterial,
} from './shaders';
import {
  getConcreteDeckPBR,
  getGlowSpriteTexture,
  getRingDecalTexture,
  getSciFiArmorPBR,
  getSolarCellTexture,
} from './textures';

// ============================================================================
// Module-Level Shared Geometry & Contact AO Shadow Caches
// (All cached geometries set userData.shared = true so meshBatcher keeps them)
// ============================================================================

const sharedGeoCache = new Map<string, THREE.BufferGeometry>();
let cachedContactShadowTex: THREE.CanvasTexture | null = null;
let cachedContactShadowGeo: THREE.BufferGeometry | null = null;

function markShared<T extends THREE.BufferGeometry>(geo: T): T {
  geo.userData.shared = true;
  return geo;
}

/**
 * Generates a cached 128x128 soft radial ambient-occlusion contact shadow texture
 * so every turret base sits heavily grounded onto concrete deck & wasteland soil.
 */
function getContactShadowTexture(): THREE.CanvasTexture {
  if (cachedContactShadowTex) return cachedContactShadowTex;

  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const half = size * 0.5;
    const grad = ctx.createRadialGradient(half, half, half * 0.08, half, half, half);
    grad.addColorStop(0.0, 'rgba(5, 7, 11, 0.80)');
    grad.addColorStop(0.42, 'rgba(6, 8, 12, 0.66)');
    grad.addColorStop(0.68, 'rgba(8, 10, 15, 0.34)');
    grad.addColorStop(0.86, 'rgba(8, 10, 15, 0.10)');
    grad.addColorStop(1.0, 'rgba(8, 10, 15, 0.0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.needsUpdate = true;
  cachedContactShadowTex = tex;
  return tex;
}

function getContactShadowGeometry(): THREE.BufferGeometry {
  if (cachedContactShadowGeo) return cachedContactShadowGeo;
  const geo = new THREE.CircleGeometry(1.0, 24);
  geo.rotateX(-Math.PI / 2);
  cachedContactShadowGeo = markShared(geo);
  return cachedContactShadowGeo;
}

/**
 * Creates a grounded radial AO contact shadow disc at y = 0.025 beneath a turret.
 * Uses a per-tower lightweight MeshBasicMaterial referencing the shared CanvasTexture
 * so build-preview material disposal never corrupts live towers.
 */
function createContactShadowDisc(radius: number): THREE.Mesh {
  const mat = new THREE.MeshBasicMaterial({
    map: getContactShadowTexture(),
    transparent: true,
    opacity: 0.92,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  const disc = new THREE.Mesh(getContactShadowGeometry(), mat);
  disc.name = 'TowerContactShadow';
  disc.position.y = 0.025;
  disc.scale.set(radius, 1, radius);
  disc.renderOrder = 1;
  disc.castShadow = false;
  disc.receiveShadow = false;
  return disc;
}

// ============================================================================
// Hard-Surface Military-Industrial Geometry Helpers
// ============================================================================

function createBeveledExtrude(
  points: Array<[number, number]>,
  depth: number,
  bevelSize = 0.032,
  bevelThickness = 0.032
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

/**
 * Creates a machined chamfered octagonal (or N-sided) industrial bunker plinth
 * with flared anchor apron, recessed waist groove, and beveled top deck shoulder.
 */
function createOctagonalPlinth(
  topRadius: number,
  bottomRadius: number,
  height: number,
  sides = 8,
  bevel = 0.045
): THREE.BufferGeometry {
  const key = `plinth_${topRadius.toFixed(3)}_${bottomRadius.toFixed(3)}_${height.toFixed(3)}_${sides}_${bevel.toFixed(3)}`;
  const cached = sharedGeoCache.get(key);
  if (cached) return cached;

  const b = Math.min(bevel, height * 0.22);
  const midY = height * 0.48;
  const midR = topRadius + (bottomRadius - topRadius) * 0.52;
  const grooveR = Math.max(0.05, midR - 0.035);

  const pts: THREE.Vector2[] = [
    new THREE.Vector2(bottomRadius, 0),
    new THREE.Vector2(bottomRadius, b * 0.65),
    new THREE.Vector2(bottomRadius - b * 0.35, b * 1.15),
    new THREE.Vector2(midR + 0.01, midY - b * 0.45),
    new THREE.Vector2(grooveR, midY),
    new THREE.Vector2(midR - 0.015, midY + b * 0.45),
    new THREE.Vector2(topRadius + b * 0.45, height - b),
    new THREE.Vector2(topRadius, height),
    new THREE.Vector2(0.001, height),
  ];

  const geo = new THREE.LatheGeometry(pts, sides);
  geo.computeVertexNormals();
  markShared(geo);
  sharedGeoCache.set(key, geo);
  return geo;
}

/**
 * Creates a machined 8-corner chamfered military armor plate centered at origin.
 */
function createBeveledPlate(
  width: number,
  height: number,
  depth: number,
  chamfer = 0.045,
  bevel = 0.018
): THREE.BufferGeometry {
  const key = `plate_${width.toFixed(3)}_${height.toFixed(3)}_${depth.toFixed(3)}_${chamfer.toFixed(3)}_${bevel.toFixed(3)}`;
  const cached = sharedGeoCache.get(key);
  if (cached) return cached;

  const hw = width * 0.5;
  const hh = height * 0.5;
  const c = Math.min(chamfer, hw * 0.45, hh * 0.45);
  const geo = createBeveledExtrude(
    [
      [-hw + c, -hh],
      [hw - c, -hh],
      [hw, -hh + c],
      [hw, hh - c],
      [hw - c, hh],
      [-hw + c, hh],
      [-hw, hh - c],
      [-hw, -hh + c],
    ],
    depth,
    bevel,
    bevel
  );
  markShared(geo);
  sharedGeoCache.set(key, geo);
  return geo;
}

/**
 * Creates a machined lathed heavy ordnance barrel / mortar tube / diffuser spire
 * from [radius, y] profile coordinates aligned along +Y.
 */
function createLathedBarrel(
  profile: Array<[number, number]>,
  segments = 12
): THREE.BufferGeometry {
  const pts = profile.map(([r, y]) => new THREE.Vector2(Math.max(0.001, r), y));
  const geo = new THREE.LatheGeometry(pts, segments);
  geo.computeVertexNormals();
  return geo;
}

function getTierChevronGeometry(): THREE.BufferGeometry {
  const key = 'tier_chevron_geo';
  const cached = sharedGeoCache.get(key);
  if (cached) return cached;

  const chevShape = new THREE.Shape();
  chevShape.moveTo(0, 0.082);
  chevShape.lineTo(0.135, -0.02);
  chevShape.lineTo(0.078, -0.052);
  chevShape.lineTo(0, 0.014);
  chevShape.lineTo(-0.078, -0.052);
  chevShape.lineTo(-0.135, -0.02);
  chevShape.closePath();

  const geo = new THREE.ExtrudeGeometry(chevShape, {
    depth: 0.032,
    bevelEnabled: false,
  });
  geo.translate(0, 0, -0.016);
  markShared(geo);
  sharedGeoCache.set(key, geo);
  return geo;
}

// ============================================================================
// Shared Industrial Foundation + Grounded Contact Shadow + Hydraulic Outriggers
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
  chromeMat: THREE.MeshStandardMaterial,
  noShadowMeshes: THREE.Object3D[],
  animatedNodes: Array<THREE.Object3D | null | undefined>,
  outriggerCount = 4
): void {
  // 1. Grounded radial contact AO shadow disc (anchors turret visually to deck/soil)
  const contactShadow = createContactShadowDisc(radius * 1.48);
  parent.add(contactShadow);
  noShadowMeshes.push(contactShadow);
  animatedNodes.push(contactShadow);

  // 2. Machined chamfered octagonal/hexagonal concrete foundation plinth
  const concretePlinth = new THREE.Mesh(
    createOctagonalPlinth(radius * 0.94, radius * 1.09, 0.30, sides, 0.048),
    concreteMat
  );
  parent.add(concretePlinth);

  // 3. Stepped bolted titanium-steel upper armor collar
  const steelCollar = new THREE.Mesh(
    createOctagonalPlinth(radius * 0.78, radius * 0.91, 0.28, sides, 0.042),
    armorMat
  );
  steelCollar.position.y = 0.29;
  parent.add(steelCollar);

  // 4. Machined dark-steel azimuth bearing ring + radial bolt lugs
  const trimRing = new THREE.Mesh(
    new THREE.TorusGeometry(radius * 0.85, 0.048, 8, sides * 2),
    darkSteelMat
  );
  trimRing.rotation.x = Math.PI / 2;
  trimRing.position.y = 0.30;
  parent.add(trimRing);

  for (let i = 0; i < sides; i++) {
    const a = (i / sides) * Math.PI * 2 + Math.PI / sides;
    const lug = new THREE.Mesh(
      createBeveledPlate(0.16, 0.14, 0.08, 0.025, 0.012),
      darkSteelMat
    );
    lug.position.set(Math.cos(a) * radius * 0.92, 0.22, Math.sin(a) * radius * 0.92);
    lug.rotation.y = -a + Math.PI / 2;
    lug.rotation.x = -0.22;
    parent.add(lug);
  }

  // 5. Heavy angled hydraulic stabilizer outriggers with twin-stage pistons & ground claws
  for (let i = 0; i < outriggerCount; i++) {
    const a = (i / outriggerCount) * Math.PI * 2 + Math.PI / 4;
    const legGroup = new THREE.Group();
    legGroup.rotation.y = a;

    // Armored beveled outrigger strut housing
    const arm = new THREE.Mesh(
      createBeveledExtrude(
        [
          [-0.14, 0],
          [0.14, 0],
          [0.10, 0.40],
          [-0.10, 0.40],
        ],
        0.56,
        0.02,
        0.02
      ),
      darkSteelMat
    );
    arm.position.set(0, 0.24, radius * 0.85);
    arm.rotation.x = 0.44;
    legGroup.add(arm);

    // Upper cylinder jacket
    const cylinderJacket = new THREE.Mesh(
      new THREE.CylinderGeometry(0.068, 0.075, 0.30, 8),
      armorMat
    );
    cylinderJacket.position.set(0, 0.36, radius * 0.86);
    cylinderJacket.rotation.x = 0.68;
    legGroup.add(cylinderJacket);

    // Gleaming brushed-chrome hydraulic piston rod biting into footpad
    const pistonRod = new THREE.Mesh(
      new THREE.CylinderGeometry(0.036, 0.04, 0.48, 8),
      chromeMat
    );
    pistonRod.position.set(0, 0.22, radius * 0.99);
    pistonRod.rotation.x = 0.68;
    legGroup.add(pistonRod);

    // Heavy anchored hexagonal stabilizer footpad
    const footPad = new THREE.Mesh(
      createOctagonalPlinth(0.18, 0.26, 0.13, 6, 0.024),
      darkSteelMat
    );
    footPad.position.set(0, 0.0, radius * 1.13);
    legGroup.add(footPad);

    parent.add(legGroup);
  }

  // 6. Recessed armored chevron bezels with glowing Lv1 / Lv2 / Lv3 tier rank chevrons
  const chevronColor = level === 3 ? '#fde047' : accentHex;
  const chevronMat = new THREE.MeshStandardMaterial({
    color: '#ffffff',
    emissive: chevronColor,
    emissiveIntensity: 2.05,
    roughness: 0.15,
    metalness: 0.1,
  });

  const chevGeo = getTierChevronGeometry();
  const spacing = 0.135;
  for (const dir of [0, Math.PI]) {
    const rack = new THREE.Group();
    rack.rotation.y = dir;

    // Dark recessed armor bezel framing the tier chevrons
    const bezel = new THREE.Mesh(
      createBeveledPlate(0.36, 0.20 + (level - 1) * 0.12, 0.05, 0.04, 0.012),
      darkSteelMat
    );
    bezel.position.set(0, 0.26 + (level - 1) * 0.055, radius * 0.91);
    bezel.rotation.x = -0.24;
    rack.add(bezel);

    for (let i = 0; i < level; i++) {
      const chev = new THREE.Mesh(chevGeo, chevronMat);
      chev.position.set(0, 0.24 + i * spacing, radius * 0.945 - i * 0.032);
      chev.rotation.x = -0.24;
      rack.add(chev);
    }
    parent.add(rack);
  }
}

// ============================================================================
// Main Tower Visual Factory (8 Military-Industrial Archetypes × Lv1-3)
// ============================================================================

export function createTowerMesh(id: TowerId, level: 1 | 2 | 3): TowerVisualRig {
  const cfg = TOWERS[id];
  const group = new THREE.Group();
  group.name = `Tower_${id}_Lv${level}`;

  const flashables: FlashableMatEntry[] = [];
  const animatedNodes: Array<THREE.Object3D | null | undefined> = [];
  const batchableSubgroups: Array<{
    root: THREE.Object3D;
    skip: Array<THREE.Object3D | null | undefined>;
  }> = [];

  const concretePBR = getConcreteDeckPBR();
  const concreteMat = registerFlashable(
    flashables,
    new THREE.MeshStandardMaterial({
      color: '#c6d0da',
      map: concretePBR.map,
      bumpMap: concretePBR.bumpMap,
      bumpScale: 0.085,
      roughnessMap: concretePBR.roughnessMap,
      roughness: 0.92,
      metalness: 0.16,
    })
  );

  const darkSteelMat = registerFlashable(
    flashables,
    new THREE.MeshStandardMaterial({
      color: '#222c3a',
      roughness: 0.34,
      metalness: 0.84,
    })
  );

  const gunmetalMat = registerFlashable(
    flashables,
    new THREE.MeshStandardMaterial({
      color: '#3a4758',
      roughness: 0.30,
      metalness: 0.80,
    })
  );

  const brushedChromeMat = registerFlashable(
    flashables,
    new THREE.MeshStandardMaterial({
      color: '#9aa8ba',
      roughness: 0.22,
      metalness: 0.90,
    })
  );

  const copperMat = registerFlashable(
    flashables,
    new THREE.MeshStandardMaterial({
      color: '#d47838',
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

  const ocDecalMat = createTacticalAuraMaterial('#facc15', '#38bdf8', 0.82, 1);
  const ocDecalGeo = new THREE.PlaneGeometry(
    cfg.footprintRadius * 3.05,
    cfg.footprintRadius * 3.05
  );
  ocDecalGeo.rotateX(-Math.PI / 2);
  const ocDecal = new THREE.Mesh(ocDecalGeo, ocDecalMat);
  ocDecal.position.y = 0.09;
  ocDecal.renderOrder = 3;
  overclockGroup.add(ocDecal);

  const ocRimMat = new THREE.MeshBasicMaterial({
    color: '#38bdf8',
    transparent: true,
    opacity: 0.52,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const ocRim = new THREE.Mesh(
    new THREE.TorusGeometry(cfg.footprintRadius * 1.18, 0.032, 8, 32),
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
    // 1. PULSE TURRET (SENTINEL-I) — Heavy Military Autocannon / Gatling
    // ========================================================================
    case 'pulse_turret': {
      const armorPBR = getSciFiArmorPBR('#cdd8e6', '#38bdf8', true);
      const whiteHullMat = registerFlashable(
        flashables,
        new THREE.MeshStandardMaterial({
          color: '#e4ecf5',
          map: armorPBR.map,
          bumpMap: armorPBR.bumpMap,
          bumpScale: 0.038,
          roughnessMap: armorPBR.roughnessMap,
          roughness: 0.30,
          metalness: 0.68,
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
        darkSteelMat,
        brushedChromeMat,
        noShadowMeshes,
        animatedNodes
      );

      // Machined octagonal armored bunker turntable pedestal
      const neckH = 0.54 + (level - 1) * 0.10;
      const bunkerNeck = new THREE.Mesh(
        createOctagonalPlinth(0.60, 0.78, neckH, 8, 0.04),
        gunmetalMat
      );
      bunkerNeck.position.y = 0.55;
      group.add(bunkerNeck);

      // Heavy geared azimuth turret ring with machined gear lugs
      const ringY = 0.55 + neckH;
      const turretRing = new THREE.Mesh(
        new THREE.TorusGeometry(0.64, 0.062, 8, 20),
        darkSteelMat
      );
      turretRing.rotation.x = Math.PI / 2;
      turretRing.position.y = ringY;
      group.add(turretRing);

      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        const tooth = new THREE.Mesh(
          new THREE.BoxGeometry(0.08, 0.09, 0.14),
          brushedChromeMat
        );
        tooth.position.set(Math.cos(a) * 0.66, ringY, Math.sin(a) * 0.66);
        tooth.rotation.y = -a;
        group.add(tooth);
      }

      // Gimbaled sloped military gunhouse
      const turretHead = new THREE.Group();
      turretHead.position.y = ringY + 0.36;
      group.add(turretHead);
      head = turretHead;

      // Twin hydraulic gimbal yoke arms rising from azimuth ring to gunhouse trunnions
      const gunhouseWidth = 0.90 + (level - 1) * 0.16;
      for (const side of [-1, 1]) {
        const yoke = new THREE.Mesh(
          createBeveledPlate(0.14, 0.44, 0.42, 0.03, 0.015),
          darkSteelMat
        );
        yoke.position.set(side * (gunhouseWidth * 0.5 + 0.05), -0.18, -0.02);
        turretHead.add(yoke);

        const trunnionCap = new THREE.Mesh(
          new THREE.CylinderGeometry(0.10, 0.10, 0.08, 8),
          brushedChromeMat
        );
        trunnionCap.rotation.z = Math.PI / 2;
        trunnionCap.position.set(side * (gunhouseWidth * 0.5 + 0.12), -0.04, 0.02);
        turretHead.add(trunnionCap);
      }

      // Sloped beveled armored gunhouse chassis
      const gunhouseGeo = createBeveledExtrude(
        [
          [-0.68, -0.24],
          [0.48, -0.24],
          [0.64, -0.02],
          [0.36, 0.32],
          [-0.58, 0.32],
          [-0.72, 0.06],
        ],
        gunhouseWidth,
        0.042,
        0.042
      );
      gunhouseGeo.rotateY(-Math.PI / 2);
      const gunhouse = new THREE.Mesh(gunhouseGeo, whiteHullMat);
      turretHead.add(gunhouse);

      // Rear armored heat-radiator bustle with cooling fins
      const rearBustle = new THREE.Mesh(
        createBeveledPlate(gunhouseWidth * 0.78, 0.36, 0.38, 0.05, 0.018),
        darkSteelMat
      );
      rearBustle.position.set(0, 0.06, -0.74);
      turretHead.add(rearBustle);

      for (let f = -2; f <= 2; f++) {
        const fin = new THREE.Mesh(
          new THREE.BoxGeometry(0.035, 0.28, 0.14),
          gunmetalMat
        );
        fin.position.set(f * 0.12, 0.06, -0.92);
        turretHead.add(fin);
      }

      // Recessed dorsal status indicator bar
      const topStrip = new THREE.Mesh(
        new THREE.BoxGeometry(0.42, 0.05, 0.58),
        accentGlowMat
      );
      topStrip.position.set(0, 0.34, -0.10);
      turretHead.add(topStrip);

      // Left-side heavy rotary ammo drum + armored feed chute (grows Lv1 -> Lv3)
      const addAmmoDrum = (xSide: number, radius: number, length: number) => {
        const drum = new THREE.Mesh(
          new THREE.CylinderGeometry(radius, radius, length, 10),
          level === 3 ? whiteHullMat : gunmetalMat
        );
        drum.rotation.x = Math.PI / 2;
        drum.position.set(xSide, -0.04, -0.14);
        turretHead.add(drum);

        for (const zOff of [-length * 0.34, length * 0.34]) {
          const flange = new THREE.Mesh(
            new THREE.TorusGeometry(radius + 0.01, 0.022, 6, 14),
            darkSteelMat
          );
          flange.position.set(xSide, -0.04, -0.14 + zOff);
          turretHead.add(flange);
        }

        const feedChute = new THREE.Mesh(
          new THREE.BoxGeometry(0.24, 0.12, 0.22),
          copperMat
        );
        feedChute.position.set(xSide * 0.74, -0.02, 0.06);
        turretHead.add(feedChute);

        const ammoBand = new THREE.Mesh(
          new THREE.TorusGeometry(radius + 0.014, 0.02, 6, 14),
          accentGlowMat
        );
        ammoBand.position.set(xSide, -0.04, 0.02);
        turretHead.add(ammoBand);
      };

      if (level === 1) {
        addAmmoDrum(-(gunhouseWidth * 0.5 + 0.22), 0.17, 0.44);
      } else if (level === 2) {
        addAmmoDrum(-(gunhouseWidth * 0.5 + 0.24), 0.21, 0.52);
      } else {
        addAmmoDrum(-(gunhouseWidth * 0.5 + 0.26), 0.24, 0.62);
        addAmmoDrum(gunhouseWidth * 0.5 + 0.26, 0.24, 0.62);
      }

      // Armored FLIR / laser targeter optic pod (right side of gunhouse)
      const opticPod = new THREE.Group();
      opticPod.position.set(
        gunhouseWidth * 0.5 + (level === 3 ? 0.16 : 0.15),
        level === 3 ? 0.28 : 0.16,
        0.18
      );
      turretHead.add(opticPod);

      const opticHousing = new THREE.Mesh(
        createBeveledPlate(0.24, 0.22, 0.44, 0.04, 0.015),
        darkSteelMat
      );
      opticPod.add(opticHousing);

      const opticHood = new THREE.Mesh(
        new THREE.BoxGeometry(0.26, 0.04, 0.16),
        gunmetalMat
      );
      opticHood.position.set(0, 0.11, 0.22);
      opticPod.add(opticHood);

      const opticLens = new THREE.Mesh(
        new THREE.CylinderGeometry(0.072, 0.078, 0.07, 12),
        accentGlowMat
      );
      opticLens.rotation.x = Math.PI / 2;
      opticLens.position.z = 0.23;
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
            new THREE.CylinderGeometry(0.034, 0.04, length, 8),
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
        // Perforated ventilated cooling shroud rings + clamping collars
        for (const zFrac of [0.18, 0.38, 0.58, 0.78, 0.94]) {
          const clamp = new THREE.Mesh(
            new THREE.CylinderGeometry(
              clusterRadius + 0.056,
              clusterRadius + 0.056,
              zFrac === 0.94 ? 0.10 : 0.075,
              10
            ),
            zFrac === 0.94 ? darkSteelMat : gunmetalMat
          );
          clamp.rotation.x = Math.PI / 2;
          clamp.position.z = length * zFrac;
          pod.add(clamp);
        }
        // Glowing accelerator cooling core visible between perforated rings
        const coolJacket = new THREE.Mesh(
          new THREE.CylinderGeometry(
            clusterRadius + 0.036,
            clusterRadius + 0.036,
            length * 0.44,
            10
          ),
          accentGlowMat
        );
        coolJacket.rotation.x = Math.PI / 2;
        coolJacket.position.z = length * 0.36;
        pod.add(coolJacket);

        return pod;
      };

      if (level === 1) {
        // Lv1: Twin heavy stepped lathed pulse autocannon barrels + perforated cooling shroud
        const mantlet = new THREE.Mesh(
          createBeveledPlate(0.40, 0.34, 0.34, 0.05, 0.02),
          gunmetalMat
        );
        mantlet.position.set(0, -0.02, 0.52);
        barrelGroup.add(mantlet);

        const lathedProfile: Array<[number, number]> = [
          [0.068, 0.0],
          [0.068, 0.38],
          [0.056, 0.44],
          [0.052, 0.92],
          [0.064, 0.98],
          [0.064, 1.12],
          [0.044, 1.15],
        ];
        const barrelGeo = createLathedBarrel(lathedProfile, 10);
        barrelGeo.rotateX(Math.PI / 2);

        for (const xOff of [-0.085, 0.085]) {
          const barrel = new THREE.Mesh(barrelGeo, darkSteelMat);
          barrel.position.set(xOff, -0.01, 0.56);
          barrelGroup.add(barrel);
        }

        // Perforated cooling shroud ribs wrapping twin barrels
        for (const zPos of [0.80, 0.98, 1.16, 1.34]) {
          const rib = new THREE.Mesh(
            createBeveledPlate(0.30, 0.18, 0.06, 0.03, 0.01),
            gunmetalMat
          );
          rib.position.set(0, -0.01, zPos);
          barrelGroup.add(rib);
        }

        const railGlow = new THREE.Mesh(
          new THREE.BoxGeometry(0.05, 0.05, 0.92),
          accentGlowMat
        );
        railGlow.position.set(0, -0.01, 1.04);
        barrelGroup.add(railGlow);
      } else if (level === 2) {
        // Lv2: Dual 3-barrel rotary gatling cannons + beveled cheek armor plates
        for (const side of [-1, 1]) {
          const pod = buildRotaryPod(3, 1.28, 0.068);
          pod.position.set(side * 0.28, -0.02, 0.44);
          barrelGroup.add(pod);
          rotaryClusters.push(pod);

          const cheek = new THREE.Mesh(
            createBeveledPlate(0.12, 0.38, 0.68, 0.05, 0.018),
            gunmetalMat
          );
          cheek.position.set(side * 0.58, 0.02, -0.04);
          turretHead.add(cheek);
        }
      } else {
        // Lv3: Quad-barrel twin heavy Gatling pods + dorsal IFF sensor fin + laser targeter
        for (const side of [-1, 1]) {
          const pod = buildRotaryPod(4, 1.46, 0.086);
          pod.position.set(side * 0.36, -0.02, 0.46);
          barrelGroup.add(pod);
          rotaryClusters.push(pod);
        }

        // Dorsal armored tactical radar / IFF fin
        const dorsalFin = new THREE.Mesh(
          createBeveledExtrude(
            [
              [-0.24, 0],
              [0.14, 0],
              [-0.04, 0.32],
              [-0.24, 0.28],
            ],
            0.08,
            0.015,
            0.015
          ),
          whiteHullMat
        );
        dorsalFin.rotation.y = Math.PI / 2;
        dorsalFin.position.set(0, 0.32, -0.34);
        turretHead.add(dorsalFin);

        // Subtle holographic targeting laser beam from optical pod
        const laserMat = new THREE.MeshBasicMaterial({
          color: '#38bdf8',
          transparent: true,
          opacity: 0.44,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        });
        const laser = new THREE.Mesh(
          new THREE.CylinderGeometry(0.011, 0.011, 2.2, 6),
          laserMat
        );
        laser.rotation.x = Math.PI / 2;
        laser.position.set(0, 0, 1.34);
        opticPod.add(laser);
        noShadowMeshes.push(laser);
      }

      muzzleLocalPos.set(0, turretHead.position.y, level === 3 ? 1.92 : 1.68);
      hpBarHeight = 2.95;

      animatedNodes.push(turretHead);
      batchableSubgroups.push({ root: turretHead, skip: [barrelGroup, opticPod] });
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
    // 2. PLASMA MORTAR (HELLFIRE-IV) — Heavy Hydraulic Siege Artillery
    // ========================================================================
    case 'plasma_mortar': {
      const mortarPBR = getSciFiArmorPBR('#384250', '#fb923c', true);
      const siegeArmorMat = registerFlashable(
        flashables,
        new THREE.MeshStandardMaterial({
          color: '#d4dce6',
          map: mortarPBR.map,
          bumpMap: mortarPBR.bumpMap,
          bumpScale: 0.048,
          roughnessMap: mortarPBR.roughnessMap,
          roughness: 0.36,
          metalness: 0.76,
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
        brushedChromeMat,
        noShadowMeshes,
        animatedNodes,
        4
      );

      // Extra heavy splayed hydraulic recoil spades anchoring the siege platform
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
        const strutGroup = new THREE.Group();
        strutGroup.rotation.y = a;

        const damperCylinder = new THREE.Mesh(
          new THREE.CylinderGeometry(0.13, 0.17, 0.84, 8),
          siegeArmorMat
        );
        damperCylinder.position.set(0, 0.44, rFoot * 0.88);
        damperCylinder.rotation.x = 0.72;
        strutGroup.add(damperCylinder);

        const chromeShaft = new THREE.Mesh(
          new THREE.CylinderGeometry(0.065, 0.065, 0.52, 8),
          brushedChromeMat
        );
        chromeShaft.position.set(0, 0.28, rFoot * 1.05);
        chromeShaft.rotation.x = 0.72;
        strutGroup.add(chromeShaft);

        const shockPad = new THREE.Mesh(
          createOctagonalPlinth(0.24, 0.34, 0.16, 6, 0.03),
          darkSteelMat
        );
        shockPad.position.set(0, 0.0, rFoot * 1.20);
        strutGroup.add(shockPad);

        group.add(strutGroup);
      }

      // Recessed glowing amber-orange magma plasma chamber using GLSL EnergyCore shader
      const magmaCoreMat = createEnergyCoreMaterial('#fef08a', '#f97316');
      magmaCoreMat.uniforms.uIntensity.value = 1.85;

      const turretHead = new THREE.Group();
      turretHead.position.y = 0.60;
      group.add(turretHead);
      head = turretHead;

      // Wide chamfered rotary breech deck housing
      const breechDeck = new THREE.Mesh(
        createOctagonalPlinth(0.84, 0.96, 0.42, 8, 0.05),
        siegeArmorMat
      );
      turretHead.add(breechDeck);

      // Rotary rear breech drum + armored containment cage framing magma plasma core
      const rotaryBreech = new THREE.Mesh(
        new THREE.CylinderGeometry(0.46, 0.46, 0.62, 10),
        darkSteelMat
      );
      rotaryBreech.rotation.z = Math.PI / 2;
      rotaryBreech.position.set(0, 0.56, -0.34);
      turretHead.add(rotaryBreech);

      const plasmaChamber = new THREE.Mesh(
        new THREE.SphereGeometry(0.40, 16, 12),
        magmaCoreMat
      );
      plasmaChamber.position.set(0, 0.56, -0.06);
      turretHead.add(plasmaChamber);

      // Heavy beveled trunnion cheek walls cradling the mortar pivot + elevation actuators
      for (const side of [-1, 1]) {
        const trunnion = new THREE.Mesh(
          createBeveledExtrude(
            [
              [-0.60, 0],
              [0.54, 0],
              [0.34, 0.74],
              [-0.46, 0.74],
            ],
            0.18,
            0.03,
            0.03
          ),
          siegeArmorMat
        );
        trunnion.rotation.y = Math.PI / 2;
        trunnion.position.set(side * 0.56, 0.30, -0.02);
        turretHead.add(trunnion);

        // Hydraulic elevation actuator cylinder supporting the bore cradle
        const elevActuator = new THREE.Mesh(
          new THREE.CylinderGeometry(0.055, 0.068, 0.62, 8),
          brushedChromeMat
        );
        elevActuator.position.set(side * 0.38, 0.58, 0.38);
        elevActuator.rotation.x = -0.52;
        turretHead.add(elevActuator);
      }

      // Elevated mortar bore pivot pitched upward toward +Z
      const borePivot = new THREE.Group();
      borePivot.position.set(0, 0.80, -0.02);
      borePivot.rotation.x = 0.64;
      turretHead.add(borePivot);

      const barrelGroup = new THREE.Group();
      borePivot.add(barrelGroup);

      const tubeRadius = 0.30 + (level - 1) * 0.042;
      const tubeLen = 1.66 + (level - 1) * 0.25;

      // Wide ribbed lathed siege mortar tube with stepped breech & flared muzzle collar
      const mortarProfile: Array<[number, number]> = [
        [tubeRadius * 1.24, 0.0],
        [tubeRadius * 1.24, tubeLen * 0.22],
        [tubeRadius * 1.12, tubeLen * 0.28],
        [tubeRadius * 1.06, tubeLen * 0.52],
        [tubeRadius * 1.16, tubeLen * 0.56],
        [tubeRadius * 1.16, tubeLen * 0.64],
        [tubeRadius * 0.96, tubeLen * 0.68],
        [tubeRadius * 0.92, tubeLen * 0.84],
        [tubeRadius * 1.20, tubeLen * 0.88],
        [tubeRadius * 1.24, tubeLen * 1.00],
        [tubeRadius * 0.78, tubeLen * 1.00],
        [tubeRadius * 0.74, tubeLen * 0.88],
      ];
      const mortarTube = new THREE.Mesh(
        createLathedBarrel(mortarProfile, 10),
        darkSteelMat
      );
      barrelGroup.add(mortarTube);

      // Glowing amber-orange plasma throat inside wide mortar mouth
      const boreGlow = new THREE.Mesh(
        new THREE.CylinderGeometry(tubeRadius * 0.74, tubeRadius * 0.70, 0.14, 10),
        accentGlowMat
      );
      boreGlow.position.y = tubeLen * 0.92;
      barrelGroup.add(boreGlow);

      // 4 glowing amber-orange longitudinal plasma vent slots recessed along barrel flanks
      for (let v = 0; v < 4; v++) {
        const a = (v / 4) * Math.PI * 2 + Math.PI / 4;
        const vent = new THREE.Mesh(
          new THREE.BoxGeometry(0.06, tubeLen * 0.44, 0.07),
          accentGlowMat
        );
        vent.position.set(
          Math.cos(a) * (tubeRadius * 1.02),
          tubeLen * 0.50,
          Math.sin(a) * (tubeRadius * 1.02)
        );
        vent.rotation.y = -a;
        barrelGroup.add(vent);
      }

      // Ribbed copper/gunmetal heat-sink cooling collars along barrel
      const finCount = 3 + level;
      for (let i = 0; i < finCount; i++) {
        const fy = 0.28 + (i / finCount) * (tubeLen * 0.54);
        const finRing = new THREE.Mesh(
          new THREE.TorusGeometry(tubeRadius * 1.16, 0.044, 6, 10),
          i % 2 === 0 ? copperMat : gunmetalMat
        );
        finRing.rotation.x = Math.PI / 2;
        finRing.position.y = fy;
        barrelGroup.add(finRing);
      }

      // Twin heavy axial hydraulic recoil pistons flanking barrel
      for (const side of [-1, 1]) {
        const pistonSleeve = new THREE.Mesh(
          new THREE.CylinderGeometry(0.075, 0.082, tubeLen * 0.46, 8),
          copperMat
        );
        pistonSleeve.position.set(side * (tubeRadius + 0.14), tubeLen * 0.24, 0.06);
        barrelGroup.add(pistonSleeve);

        const pistonRod = new THREE.Mesh(
          new THREE.CylinderGeometry(0.042, 0.042, tubeLen * 0.72, 8),
          brushedChromeMat
        );
        pistonRod.position.set(side * (tubeRadius + 0.14), tubeLen * 0.42, 0.06);
        barrelGroup.add(pistonRod);
      }

      const muzzleGlowRing = new THREE.Mesh(
        new THREE.TorusGeometry(tubeRadius * 1.22, 0.04, 8, 16),
        accentGlowMat
      );
      muzzleGlowRing.rotation.x = Math.PI / 2;
      muzzleGlowRing.position.y = tubeLen * 0.87;
      barrelGroup.add(muzzleGlowRing);

      // Lv2 & Lv3: Twin beveled stabilizer wings + pressurized plasma fuel drums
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
              0.10,
              0.02,
              0.02
            ),
            siegeArmorMat
          );
          wing.position.set(side * (tubeRadius + 0.06), 0.36, 0);
          if (side < 0) wing.scale.x = -1;
          barrelGroup.add(wing);

          const fuelDrum = new THREE.Mesh(
            new THREE.CylinderGeometry(0.18, 0.18, 0.68, 8),
            darkSteelMat
          );
          fuelDrum.position.set(side * 0.78, 0.58, -0.14);
          turretHead.add(fuelDrum);

          const fuelBand = new THREE.Mesh(
            new THREE.CylinderGeometry(0.195, 0.195, 0.16, 8),
            accentGlowMat
          );
          fuelBand.position.set(side * 0.78, 0.58, -0.14);
          turretHead.add(fuelBand);
        }
      }

      if (level === 3) {
        // Lv3: Twin heavy beveled blast-deflector shields + crown plasma radiator ring
        for (const side of [-1, 1]) {
          const blastShield = new THREE.Mesh(
            createBeveledExtrude(
              [
                [-0.42, 0],
                [0.48, 0],
                [0.36, 1.06],
                [-0.30, 0.94],
              ],
              0.12,
              0.025,
              0.025
            ),
            siegeArmorMat
          );
          blastShield.rotation.y = Math.PI / 2;
          blastShield.position.set(side * 0.96, 0.44, 0.14);
          blastShield.rotation.z = -side * 0.16;
          turretHead.add(blastShield);
        }

        const crownGlow = new THREE.Mesh(
          new THREE.TorusGeometry(tubeRadius * 1.28, 0.046, 8, 16),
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
        magmaCoreMat.uniforms.uIntensity.value = 1.75 + rec * 1.1 + (oc ? 0.55 : 0);
      });
      break;
    }

    // ========================================================================
    // 3. CRYO PYLON (FROSTBITE-II) — Pressurized LN2 Spire + Containment Core
    // ========================================================================
    case 'cryo_pylon': {
      const cryoPBR = getSciFiArmorPBR('#c4d2e0', '#22d3ee', false);
      const cryoArmorMat = registerFlashable(
        flashables,
        new THREE.MeshStandardMaterial({
          color: '#e2f2fa',
          map: cryoPBR.map,
          bumpMap: cryoPBR.bumpMap,
          bumpScale: 0.032,
          roughnessMap: cryoPBR.roughnessMap,
          roughness: 0.28,
          metalness: 0.64,
        })
      );

      const frostedTankMat = registerFlashable(
        flashables,
        new THREE.MeshStandardMaterial({
          color: '#a5f3fc',
          emissive: '#0891b2',
          emissiveIntensity: 0.42,
          roughness: 0.20,
          metalness: 0.38,
        })
      );

      // Frosted translucent containment glass housing cradling the faceted cyan cryo-core
      const containmentGlassMat = new THREE.MeshStandardMaterial({
        color: '#cffafe',
        emissive: '#0891b2',
        emissiveIntensity: 0.28,
        roughness: 0.12,
        metalness: 0.22,
        transparent: true,
        opacity: 0.34,
        depthWrite: false,
      });

      const icePrismMat = registerFlashable(
        flashables,
        new THREE.MeshStandardMaterial({
          color: '#cffafe',
          emissive: '#22d3ee',
          emissiveIntensity: 1.75,
          roughness: 0.10,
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
        brushedChromeMat,
        noShadowMeshes,
        animatedNodes,
        4
      );

      const pylonHeight = 1.70 + (level - 1) * 0.36;

      // Central armored cryo-condenser manifold column
      const centralMast = new THREE.Mesh(
        createOctagonalPlinth(0.32, 0.50, pylonHeight * 0.72, 6, 0.035),
        gunmetalMat
      );
      centralMast.position.y = 0.55;
      group.add(centralMast);

      // 3 pressurized liquid-nitrogen tanks with dome caps & curved feed conduits
      for (let i = 0; i < 3; i++) {
        const a = (i / 3) * Math.PI * 2 + Math.PI / 6;
        const tankGroup = new THREE.Group();
        tankGroup.rotation.y = a;

        const tankBody = new THREE.Mesh(
          new THREE.CylinderGeometry(0.18, 0.18, 0.78, 10),
          frostedTankMat
        );
        tankBody.position.set(0, 0.94, 0.65);
        tankGroup.add(tankBody);

        const capTop = new THREE.Mesh(
          new THREE.SphereGeometry(0.18, 10, 8, 0, Math.PI * 2, 0, Math.PI / 2),
          cryoArmorMat
        );
        capTop.position.set(0, 1.33, 0.65);
        tankGroup.add(capTop);

        const capBot = new THREE.Mesh(
          new THREE.CylinderGeometry(0.20, 0.22, 0.18, 8),
          darkSteelMat
        );
        capBot.position.set(0, 0.52, 0.65);
        tankGroup.add(capBot);

        for (const by of [0.78, 1.10]) {
          const band = new THREE.Mesh(
            new THREE.TorusGeometry(0.19, 0.024, 6, 12),
            darkSteelMat
          );
          band.rotation.x = Math.PI / 2;
          band.position.set(0, by, 0.65);
          tankGroup.add(band);
        }

        const pipeCurve = new THREE.CatmullRomCurve3([
          new THREE.Vector3(0, 1.44, 0.65),
          new THREE.Vector3(0, 1.72, 0.62),
          new THREE.Vector3(0, pylonHeight * 0.95, 0.36),
          new THREE.Vector3(0, pylonHeight + 0.16, 0.22),
        ]);
        const pipeMesh = new THREE.Mesh(
          new THREE.TubeGeometry(pipeCurve, 12, 0.046, 8, false),
          brushedChromeMat
        );
        tankGroup.add(pipeMesh);

        group.add(tankGroup);
      }

      // Machined emitter cradle cup + upper diffuser collar
      const emitterCup = new THREE.Mesh(
        createOctagonalPlinth(0.58, 0.36, 0.44, 6, 0.03),
        cryoArmorMat
      );
      emitterCup.position.y = pylonHeight;
      group.add(emitterCup);

      // Beveled armored vertical cooling fins framing the frosted containment cylinder (3 / 4 / 6)
      const finCount = level === 1 ? 3 : level === 2 ? 4 : 6;
      for (let i = 0; i < finCount; i++) {
        const a = (i / finCount) * Math.PI * 2;
        const fin = new THREE.Mesh(
          createBeveledExtrude(
            [
              [0.44, 0],
              [0.72, 0.08],
              [0.64, 1.18],
              [0.42, 1.28],
            ],
            0.09,
            0.016,
            0.016
          ),
          cryoArmorMat
        );
        fin.position.y = pylonHeight + 0.34;
        fin.rotation.y = a;
        group.add(fin);
      }

      // Frosted glass containment cylinder cradling the faceted cyan cryo-core
      const glassCylinder = new THREE.Mesh(
        new THREE.CylinderGeometry(0.49, 0.49, 1.12, 12, 1, true),
        containmentGlassMat
      );
      glassCylinder.position.y = pylonHeight + 0.96;
      glassCylinder.renderOrder = 4;
      group.add(glassCylinder);
      noShadowMeshes.push(glassCylinder);

      // Glowing faceted glacial core using GLSL EnergyCore shader
      const glacialCoreMat = createEnergyCoreMaterial('#e0f2fe', '#06b6d4');
      glacialCoreMat.uniforms.uIntensity.value = 1.85;

      const glacialCore = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.40 + (level - 1) * 0.055, 0),
        glacialCoreMat
      );
      glacialCore.scale.set(0.82, 1.46, 0.82);
      glacialCore.position.y = pylonHeight + 0.96;
      group.add(glacialCore);

      // Top cryogenic mist diffuser rings (machined lathed nozzle + stepped vent rings)
      const diffuserProfile: Array<[number, number]> = [
        [0.54, 0.0],
        [0.48, 0.14],
        [0.36, 0.24],
        [0.46, 0.34],
        [0.28, 0.48],
        [0.36, 0.56],
        [0.18, 0.70],
      ];
      const diffuserCrown = new THREE.Mesh(
        createLathedBarrel(diffuserProfile, 12),
        darkSteelMat
      );
      diffuserCrown.position.y = pylonHeight + 1.46;
      group.add(diffuserCrown);

      for (const [ry, rad] of [
        [pylonHeight + 1.56, 0.52],
        [pylonHeight + 1.80, 0.44],
      ]) {
        const diffRing = new THREE.Mesh(
          new THREE.TorusGeometry(rad, 0.032, 8, 18),
          accentGlowMat
        );
        diffRing.rotation.x = Math.PI / 2;
        diffRing.position.y = ry;
        group.add(diffRing);
      }

      // Upper crystalline spire tip above diffuser crown
      const crownSpire = new THREE.Mesh(
        new THREE.ConeGeometry(0.24, 0.85 + (level - 1) * 0.18, 6),
        icePrismMat
      );
      crownSpire.position.y = pylonHeight + 2.38;
      group.add(crownSpire);

      // Levitating faceted ice-prism lenses: Lv1 = 3, Lv2 = 5, Lv3 = 7
      const prismCount = level === 1 ? 3 : level === 2 ? 5 : 7;
      const orbitPivot = new THREE.Group();
      orbitPivot.position.y = pylonHeight + 0.96;
      group.add(orbitPivot);

      const prisms: THREE.Mesh[] = [];
      for (let i = 0; i < prismCount; i++) {
        const a = (i / prismCount) * Math.PI * 2;
        const radius = level === 3 && i % 2 === 1 ? 1.06 : 0.88;
        const prism = new THREE.Mesh(
          new THREE.OctahedronGeometry(0.17 + (level === 3 ? 0.03 : 0), 0),
          icePrismMat
        );
        prism.scale.set(0.65, 1.82, 0.65);
        prism.position.set(
          Math.cos(a) * radius,
          level === 3 && i % 2 === 1 ? 0.32 : -0.04,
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
          new THREE.TorusGeometry(0.80 + (level - 2) * 0.16, 0.044, 8, 24),
          accentGlowMat
        );
        frostRing.rotation.x = Math.PI / 2;
        frostRing.position.y = pylonHeight + 0.54;
        group.add(frostRing);
      }

      // Lv3: Soft glowing frost aura sprite
      if (level === 3) {
        const frostSprite = new THREE.Sprite(
          new THREE.SpriteMaterial({
            map: getGlowSpriteTexture(),
            color: '#22d3ee',
            transparent: true,
            opacity: 0.64,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
          })
        );
        frostSprite.scale.set(3.2, 3.2, 1);
        frostSprite.position.y = pylonHeight + 0.96;
        group.add(frostSprite);
      }

      muzzleLocalPos.set(0, pylonHeight + 1.05, 0);
      hpBarHeight = pylonHeight + 3.05;

      animatedNodes.push(glacialCore, crownSpire, orbitPivot, frostRing, glassCylinder);
      customAnimators.push((time, dt, _aimYaw, recoil, oc) => {
        const speedMult = (oc ? 1.85 : 1.0) + Math.min(1, recoil) * 1.6;
        glacialCore.rotation.y += dt * 1.4 * speedMult;
        glacialCore.position.y = pylonHeight + 0.96 + Math.sin(time * 2.8) * 0.09;
        crownSpire.rotation.y -= dt * 0.9 * speedMult;
        crownSpire.position.y = pylonHeight + 2.38 + Math.sin(time * 2.8 + 0.7) * 0.07;

        orbitPivot.rotation.y += dt * 1.75 * speedMult;
        prisms.forEach((p, idx) => {
          p.rotation.y = time * 2.4 + idx;
          p.position.y =
            (level === 3 && idx % 2 === 1 ? 0.32 : -0.04) +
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
    // 4. ARC TESLA (VOLT-IX) — Insulator Pedestal, Armored Capacitors & Prongs
    // ========================================================================
    case 'arc_tesla': {
      const teslaPBR = getSciFiArmorPBR('#2a2e42', '#a855f7', true);
      const teslaHullMat = registerFlashable(
        flashables,
        new THREE.MeshStandardMaterial({
          color: '#c2c8dc',
          map: teslaPBR.map,
          bumpMap: teslaPBR.bumpMap,
          bumpScale: 0.042,
          roughnessMap: teslaPBR.roughnessMap,
          roughness: 0.34,
          metalness: 0.78,
        })
      );

      const ceramicMat = registerFlashable(
        flashables,
        new THREE.MeshStandardMaterial({
          color: '#1b182c',
          roughness: 0.22,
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
        brushedChromeMat,
        noShadowMeshes,
        animatedNodes,
        4
      );

      // Heavy ribbed dark-ceramic high-voltage insulator pedestal collar
      const insulatorProfile: Array<[number, number]> = [
        [0.64, 0.0],
        [0.54, 0.10],
        [0.62, 0.18],
        [0.50, 0.28],
        [0.58, 0.36],
        [0.44, 0.46],
      ];
      const insulatorBase = new THREE.Mesh(
        createLathedBarrel(insulatorProfile, 12),
        ceramicMat
      );
      insulatorBase.position.y = 0.56;
      group.add(insulatorBase);

      // 3 beveled armored capacitor banks with ceramic drums & copper feeder coils
      for (let i = 0; i < 3; i++) {
        const a = (i / 3) * Math.PI * 2;
        const capGroup = new THREE.Group();
        capGroup.rotation.y = a;

        // Beveled armored capacitor bank housing
        const bankArmor = new THREE.Mesh(
          createBeveledPlate(0.46, 0.72, 0.32, 0.05, 0.02),
          teslaHullMat
        );
        bankArmor.position.set(0, 0.88, 0.66);
        capGroup.add(bankArmor);

        const drum = new THREE.Mesh(
          new THREE.CylinderGeometry(0.17, 0.20, 0.86, 10),
          ceramicMat
        );
        drum.position.set(0, 0.90, 0.72);
        capGroup.add(drum);

        for (const ry of [0.70, 0.90, 1.10]) {
          const fin = new THREE.Mesh(
            new THREE.TorusGeometry(0.195, 0.024, 6, 14),
            copperMat
          );
          fin.rotation.x = Math.PI / 2;
          fin.position.set(0, ry, 0.72);
          capGroup.add(fin);
        }

        const capGlow = new THREE.Mesh(
          new THREE.CylinderGeometry(0.11, 0.13, 0.14, 8),
          accentGlowMat
        );
        capGlow.position.set(0, 1.38, 0.72);
        capGroup.add(capGlow);

        const coilCurve = new THREE.CatmullRomCurve3([
          new THREE.Vector3(0, 1.40, 0.72),
          new THREE.Vector3(0.08, 1.66, 0.58),
          new THREE.Vector3(-0.06, 1.92, 0.36),
          new THREE.Vector3(0, 2.12, 0.18),
        ]);
        const conduit = new THREE.Mesh(
          new THREE.TubeGeometry(coilCurve, 12, 0.042, 8, false),
          copperMat
        );
        capGroup.add(conduit);

        group.add(capGroup);
      }

      // Copper-titanium stepped torus coils: Lv1 = 2, Lv2 = 3, Lv3 = 4
      const ringCount = level + 1;
      const mastHeight = 1.68 + ringCount * 0.42;

      const coreColumn = new THREE.Mesh(
        new THREE.CylinderGeometry(0.22, 0.36, mastHeight, 10),
        darkSteelMat
      );
      coreColumn.position.y = 0.68 + mastHeight * 0.5;
      group.add(coreColumn);

      const toroidRings: THREE.Mesh[] = [];
      for (let i = 0; i < ringCount; i++) {
        const yPos = 1.38 + i * 0.44;
        const r = 0.70 - i * 0.075;
        const copperRing = new THREE.Mesh(
          new THREE.TorusGeometry(r, 0.085, 10, 24),
          copperMat
        );
        copperRing.rotation.x = Math.PI / 2;
        copperRing.position.y = yPos;
        group.add(copperRing);
        toroidRings.push(copperRing);

        // Stepped titanium clamping flange beneath each copper coil
        const flange = new THREE.Mesh(
          new THREE.TorusGeometry(r * 0.90, 0.042, 6, 12),
          darkSteelMat
        );
        flange.rotation.x = Math.PI / 2;
        flange.position.y = yPos - 0.075;
        group.add(flange);

        const plasmaTrim = new THREE.Mesh(
          new THREE.TorusGeometry(r * 0.84, 0.032, 6, 20),
          accentGlowMat
        );
        plasmaTrim.rotation.x = Math.PI / 2;
        plasmaTrim.position.y = yPos;
        group.add(plasmaTrim);
      }

      // Crowned crystalline plasma orb inside protective angled armored prongs
      const crownY = 0.86 + mastHeight + 0.35;
      const cageGroup = new THREE.Group();
      cageGroup.position.y = crownY;
      group.add(cageGroup);

      const teslaCoreMat = createEnergyCoreMaterial('#f5d0fe', '#9333ea');
      teslaCoreMat.uniforms.uIntensity.value = 1.95;

      const plasmaOrb = new THREE.Mesh(
        new THREE.IcosahedronGeometry(0.38 + (level - 1) * 0.06, 1),
        teslaCoreMat
      );
      cageGroup.add(plasmaOrb);

      // 4 protective angled armored discharge prongs cradling the plasma orb
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * Math.PI * 2;
        const prongHolder = new THREE.Group();
        prongHolder.rotation.y = a;

        const prong = new THREE.Mesh(
          createBeveledExtrude(
            [
              [0.14, -0.50],
              [0.54, -0.34],
              [0.64, 0.16],
              [0.44, 0.56],
              [0.34, 0.52],
              [0.50, 0.14],
              [0.42, -0.24],
              [0.10, -0.38],
            ],
            0.09,
            0.016,
            0.016
          ),
          teslaHullMat
        );
        prongHolder.add(prong);

        const tipNode = new THREE.Mesh(
          new THREE.OctahedronGeometry(0.065, 0),
          accentGlowMat
        );
        tipNode.position.set(0.39, 0.56, 0);
        prongHolder.add(tipNode);

        cageGroup.add(prongHolder);
      }

      // Lv3: Twin sweeping copper-titanium lightning collector horns
      if (level === 3) {
        for (const side of [-1, 1]) {
          const hornCurve = new THREE.CatmullRomCurve3([
            new THREE.Vector3(side * 0.40, -0.58, 0),
            new THREE.Vector3(side * 0.94, -0.24, 0),
            new THREE.Vector3(side * 1.08, 0.36, 0),
            new THREE.Vector3(side * 0.74, 0.78, 0),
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
          hornTip.position.set(side * 0.74, 0.80, 0);
          cageGroup.add(hornTip);
        }
      }

      const teslaHaloMat = new THREE.SpriteMaterial({
        map: getGlowSpriteTexture(),
        color: '#c084fc',
        transparent: true,
        opacity: 0.70,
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
        teslaHaloMat.opacity = 0.56 + Math.sin(time * 12.0) * 0.14 + surge * 0.32;
        toroidRings.forEach((ring, idx) => {
          const pulseScale = 1 + Math.sin(time * 6.5 - idx * 0.9) * (0.02 + surge * 0.05);
          ring.scale.set(pulseScale, pulseScale, 1);
        });

        teslaCoreMat.uniforms.uTime.value = time * speed;
        teslaCoreMat.uniforms.uIntensity.value = 1.85 + surge * 1.45 + (oc ? 0.5 : 0);
      });
      break;
    }

    // ========================================================================
    // 5. ALLOY WALL (AEGIS-0) — Sloped Jersey-Barrier + ERA Bricks + Shield
    // ========================================================================
    case 'alloy_wall': {
      const wallPBR = getSciFiArmorPBR('#455264', '#f59e0b', true);
      const bastionArmorMat = registerFlashable(
        flashables,
        new THREE.MeshStandardMaterial({
          color: '#dae3ee',
          map: wallPBR.map,
          bumpMap: wallPBR.bumpMap,
          bumpScale: 0.05,
          roughnessMap: wallPBR.roughnessMap,
          roughness: 0.38,
          metalness: 0.74,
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

      const emitterStripMat = level >= 2 ? shieldCyanMat : accentGlowMat;

      buildIndustrialFoundation(
        group,
        rFoot,
        8,
        level,
        level >= 2 ? '#38bdf8' : '#f59e0b',
        concreteMat,
        bastionArmorMat,
        darkSteelMat,
        brushedChromeMat,
        noShadowMeshes,
        animatedNodes,
        4
      );

      const wallHeight = 1.10 + (level - 1) * 0.22;

      // Authentic sloped Jersey-barrier ballistic cross-section extruded along X
      const jerseyGeo = createBeveledExtrude(
        [
          [-0.78, 0.0],
          [0.78, 0.0],
          [0.74, 0.24],
          [0.46, 0.48],
          [0.34, wallHeight],
          [-0.34, wallHeight],
          [-0.46, 0.48],
          [-0.74, 0.24],
        ],
        1.72,
        0.045,
        0.045
      );
      jerseyGeo.rotateY(Math.PI / 2);
      const jerseyBody = new THREE.Mesh(jerseyGeo, bastionArmorMat);
      jerseyBody.position.y = 0.40;
      group.add(jerseyBody);

      // Beveled reactive armor (ERA) bricks arrayed across both +Z and -Z glacis slopes
      const brickCols = level === 1 ? 3 : level === 2 ? 4 : 5;
      const brickW = 1.38 / brickCols - 0.05;
      for (const zDir of [-1, 1]) {
        for (let i = 0; i < brickCols; i++) {
          const frac = brickCols > 1 ? i / (brickCols - 1) - 0.5 : 0;
          const bx = frac * 1.24;
          const eraBrick = new THREE.Mesh(
            createBeveledPlate(brickW, 0.34, 0.11, 0.032, 0.016),
            darkSteelMat
          );
          eraBrick.position.set(bx, 0.40 + wallHeight * 0.56, zDir * 0.47);
          eraBrick.rotation.x = -zDir * 0.20;
          group.add(eraBrick);

          // Upper reactive brick row on Lv3 fortress wall
          if (level === 3) {
            const upperBrick = new THREE.Mesh(
              createBeveledPlate(brickW * 0.92, 0.24, 0.09, 0.028, 0.014),
              gunmetalMat
            );
            upperBrick.position.set(bx, 0.40 + wallHeight * 0.86, zDir * 0.40);
            upperBrick.rotation.x = -zDir * 0.14;
            group.add(upperBrick);
          }
        }

        // Recessed horizontal energy-shield emitter strip running across glacis face
        const stripBack = new THREE.Mesh(
          new THREE.BoxGeometry(1.48, 0.11, 0.06),
          darkSteelMat
        );
        stripBack.position.set(0, 0.74, zDir * 0.58);
        stripBack.rotation.x = -zDir * 0.42;
        group.add(stripBack);

        const stripGlow = new THREE.Mesh(
          new THREE.BoxGeometry(1.36, 0.052, 0.075),
          emitterStripMat
        );
        stripGlow.position.set(0, 0.74, zDir * 0.59);
        stripGlow.rotation.x = -zDir * 0.42;
        group.add(stripGlow);
      }

      // Heavy reinforced corner shield-projection pylons
      const pylonHeight = wallHeight + 0.52 + (level === 3 ? 0.34 : 0);
      for (const sx of [-0.96, 0.96]) {
        const pylon = new THREE.Mesh(
          createOctagonalPlinth(0.22, 0.30, pylonHeight, 6, 0.03),
          darkSteelMat
        );
        pylon.position.set(sx, 0.36, 0);
        group.add(pylon);

        // Emitter collar + glowing projector crystal cap
        const cap = new THREE.Mesh(
          new THREE.CylinderGeometry(0.14, 0.21, 0.22, 6),
          emitterStripMat
        );
        cap.position.set(sx, 0.40 + pylonHeight, 0);
        group.add(cap);
      }

      // Angled forged-steel ballistic ram-spikes biting forward from lower Jersey flare
      const spikesPerSide = level === 1 ? 3 : level === 2 ? 4 : 5;
      for (const zDir of [-1, 1]) {
        for (let i = 0; i < spikesPerSide; i++) {
          const frac = i / (spikesPerSide - 1) - 0.5;
          const sx = frac * 1.28;
          const spike = new THREE.Mesh(
            new THREE.ConeGeometry(0.078, 0.46 + (level - 1) * 0.08, 4),
            brushedChromeMat
          );
          spike.position.set(sx, 0.64, zDir * 0.78);
          spike.rotation.x = zDir * 1.18;
          group.add(spike);
        }
      }

      // Lv2 & Lv3: Crenellated armored top battlements + curved Hex-Grid Hardlight Barrier
      let holoBarrierMat: THREE.ShaderMaterial | undefined;
      if (level >= 2) {
        // Crenellated armored parapet merlons crowning the ballistic bastion
        const merlonCount = level === 2 ? 3 : 4;
        for (let i = 0; i < merlonCount; i++) {
          const frac = i / (merlonCount - 1) - 0.5;
          const merlon = new THREE.Mesh(
            createBeveledPlate(0.28, 0.22 + (level === 3 ? 0.08 : 0), 0.34, 0.04, 0.016),
            bastionArmorMat
          );
          merlon.position.set(frac * 1.22, 0.46 + wallHeight, 0);
          group.add(merlon);
        }

        const barrierHeight = level === 3 ? 1.18 : 0.78;
        holoBarrierMat = createHoloShieldMaterial(
          '#38bdf8',
          level === 3 ? 0.54 : 0.42
        );
        holoBarrierMat.uniforms.uHexScale.value = 10.0;

        const barrierGeo = new THREE.PlaneGeometry(1.76, barrierHeight, 12, 4);
        const pos = barrierGeo.attributes.position;
        for (let i = 0; i < pos.count; i++) {
          const vx = pos.getX(i);
          const curveZ = Math.cos((vx / 0.88) * (Math.PI * 0.5)) * 0.18;
          pos.setZ(i, curveZ);
        }
        barrierGeo.computeVertexNormals();

        const frontShield = new THREE.Mesh(barrierGeo, holoBarrierMat);
        frontShield.position.set(0, 0.48 + wallHeight + barrierHeight * 0.46, 0.08);
        frontShield.renderOrder = 5;
        group.add(frontShield);
        noShadowMeshes.push(frontShield);

        const rearShield = new THREE.Mesh(barrierGeo, holoBarrierMat);
        rearShield.rotation.y = Math.PI;
        rearShield.position.set(0, 0.48 + wallHeight + barrierHeight * 0.46, -0.08);
        rearShield.renderOrder = 5;
        group.add(rearShield);
        noShadowMeshes.push(rearShield);

        const emitterRail = new THREE.Mesh(
          new THREE.BoxGeometry(1.68, 0.075, 0.22),
          shieldCyanMat
        );
        emitterRail.position.set(0, 0.44 + wallHeight, 0);
        group.add(emitterRail);

        if (level === 3) {
          const upperBridge = new THREE.Mesh(
            new THREE.CylinderGeometry(0.042, 0.042, 1.92, 8),
            shieldCyanMat
          );
          upperBridge.rotation.z = Math.PI / 2;
          upperBridge.position.set(0, 0.48 + wallHeight + barrierHeight + 0.04, 0);
          group.add(upperBridge);
        }
      } else {
        // Lv1: Heavy beveled steel parapet cap rail
        const topRail = new THREE.Mesh(
          createBeveledPlate(1.56, 0.12, 0.42, 0.04, 0.016),
          darkSteelMat
        );
        topRail.position.set(0, 0.44 + wallHeight, 0);
        group.add(topRail);
      }

      muzzleLocalPos.set(0, wallHeight + 0.8, 0);
      hpBarHeight = wallHeight + (level >= 2 ? 2.15 : 1.4);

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
    // 6. SOLAR COLLECTOR (HELIOS-V) — Sleek Aerospace Dark-Slate PV Array
    // ========================================================================
    case 'solar_collector': {
      const solarHullPBR = getSciFiArmorPBR('#3a4556', '#f59e0b', false);
      const solarHullMat = registerFlashable(
        flashables,
        new THREE.MeshStandardMaterial({
          color: '#dce4ee',
          map: solarHullPBR.map,
          bumpMap: solarHullPBR.bumpMap,
          bumpScale: 0.036,
          roughnessMap: solarHullPBR.roughnessMap,
          roughness: 0.28,
          metalness: 0.78,
        })
      );

      // Sleek obsidian-navy metallic monocrystalline solar silicon (ZERO neon-blue glow!)
      const solarPanelMat = registerFlashable(
        flashables,
        new THREE.MeshStandardMaterial({
          color: '#d8e2f0',
          map: getSolarCellTexture(),
          emissive: '#0c182a',
          emissiveIntensity: 0.12,
          roughness: 0.15,
          metalness: 0.74,
        })
      );

      const goldConduitMat = registerFlashable(
        flashables,
        new THREE.MeshStandardMaterial({
          color: '#d9a441',
          roughness: 0.22,
          metalness: 0.88,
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
        brushedChromeMat,
        noShadowMeshes,
        animatedNodes,
        4
      );

      // Central glowing warm-amber energy capacitor core framed by 4 beveled titanium struts
      const coreChamberH = 0.78;
      const centralCapacitor = new THREE.Mesh(
        new THREE.CylinderGeometry(0.28, 0.32, coreChamberH, 12),
        amberCellMat
      );
      centralCapacitor.position.y = 0.56 + coreChamberH * 0.5;
      group.add(centralCapacitor);

      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
        const strut = new THREE.Mesh(
          createBeveledPlate(0.14, coreChamberH + 0.14, 0.16, 0.025, 0.012),
          solarHullMat
        );
        strut.position.set(Math.cos(a) * 0.42, 0.56 + coreChamberH * 0.5, Math.sin(a) * 0.42);
        strut.rotation.y = -a;
        group.add(strut);
      }

      // Perimeter warm-amber energy accumulator cells with dark-steel machined caps (4 / 6 / 8)
      const cellCount = level === 1 ? 4 : level === 2 ? 6 : 8;
      for (let i = 0; i < cellCount; i++) {
        const a = (i / cellCount) * Math.PI * 2;
        const dist = rFoot * 0.68;

        const cellCore = new THREE.Mesh(
          new THREE.CylinderGeometry(0.095, 0.105, 0.44, 8),
          amberCellMat
        );
        cellCore.position.set(Math.cos(a) * dist, 0.78, Math.sin(a) * dist);
        group.add(cellCore);

        const cellCap = new THREE.Mesh(
          new THREE.CylinderGeometry(0.13, 0.135, 0.09, 8),
          darkSteelMat
        );
        cellCap.position.set(Math.cos(a) * dist, 1.02, Math.sin(a) * dist);
        group.add(cellCap);
      }

      // Stepped lathed brushed-titanium gyroscopic gimbal mast
      const mastHeight = 1.68 + (level - 1) * 0.34;
      const mastProfile: Array<[number, number]> = [
        [0.44, 0.0],
        [0.36, 0.16],
        [0.30, mastHeight * 0.48],
        [0.35, mastHeight * 0.54],
        [0.24, mastHeight * 0.62],
        [0.22, mastHeight * 0.90],
        [0.32, mastHeight],
      ];
      const mastBase = new THREE.Mesh(
        createLathedBarrel(mastProfile, 8),
        solarHullMat
      );
      mastBase.position.y = 0.56 + coreChamberH - 0.10;
      group.add(mastBase);

      const pivotY = 0.56 + coreChamberH - 0.10 + mastHeight + 0.12;

      const mastNeckRing = new THREE.Mesh(
        new THREE.TorusGeometry(0.34, 0.048, 8, 16),
        goldConduitMat
      );
      mastNeckRing.rotation.x = Math.PI / 2;
      mastNeckRing.position.y = pivotY - 0.14;
      group.add(mastNeckRing);

      // Rotating Aerospace Solar Wing Gimbal Hub
      const arrayPivot = new THREE.Group();
      arrayPivot.position.y = pivotY;
      group.add(arrayPivot);
      head = arrayPivot;

      const hubDrum = new THREE.Mesh(
        createOctagonalPlinth(0.34, 0.30, 0.42, 8, 0.03),
        darkSteelMat
      );
      hubDrum.position.y = -0.20;
      arrayPivot.add(hubDrum);

      // Sleek chamfered hexagonal/trapezoidal dark-slate photovoltaic wing builder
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

        // Articulated dark-steel gimbal actuator arm + gold power conduit
        const arm = new THREE.Mesh(
          new THREE.BoxGeometry(0.09, 0.08, 0.44),
          darkSteelMat
        );
        arm.position.set(0, 0, 0.34);
        wingHolder.add(arm);

        const conduitPipe = new THREE.Mesh(
          new THREE.CylinderGeometry(0.022, 0.022, 0.42, 6),
          goldConduitMat
        );
        conduitPipe.rotation.x = Math.PI / 2;
        conduitPipe.position.set(0, 0.055, 0.34);
        wingHolder.add(conduitPipe);

        // Chamfered hexagonal/trapezoidal photovoltaic wing assembly
        const panelGroup = new THREE.Group();
        panelGroup.position.set(0, 0.08, 0.48 + wingLength * 0.44);
        panelGroup.rotation.x = tiltPitch;

        const hw = wingWidth * 0.5;
        const hl = wingLength * 0.5;
        const rootHw = hw * 0.72;
        const tipHw = hw * 0.62;
        const shoulderZ = hl * 0.56;

        // Outer beveled dark-gunmetal aerospace frame
        const frameShapePts: Array<[number, number]> = [
          [-rootHw - 0.04, -hl - 0.04],
          [rootHw + 0.04, -hl - 0.04],
          [hw + 0.045, -shoulderZ * 0.25],
          [hw + 0.045, shoulderZ],
          [tipHw + 0.04, hl + 0.045],
          [-tipHw - 0.04, hl + 0.045],
          [-hw - 0.045, shoulderZ],
          [-hw - 0.045, -shoulderZ * 0.25],
        ];
        const frameGeo = createBeveledExtrude(frameShapePts, 0.048, 0.016, 0.014);
        frameGeo.rotateX(Math.PI / 2);
        const frameMesh = new THREE.Mesh(frameGeo, darkSteelMat);
        panelGroup.add(frameMesh);

        // Inset chamfered obsidian-navy monocrystalline PV sheet (custom normalized planar UV)
        const pvShape = new THREE.Shape();
        const pvPts: Array<[number, number]> = [
          [-rootHw, -hl],
          [rootHw, -hl],
          [hw, -shoulderZ * 0.25],
          [hw, shoulderZ],
          [tipHw, hl],
          [-tipHw, hl],
          [-hw, shoulderZ],
          [-hw, -shoulderZ * 0.25],
        ];
        pvPts.forEach(([px, pz], idx) => {
          if (idx === 0) pvShape.moveTo(px, pz);
          else pvShape.lineTo(px, pz);
        });
        pvShape.closePath();

        const pvGeo = new THREE.ExtrudeGeometry(pvShape, {
          depth: 0.056,
          bevelEnabled: false,
        });
        pvGeo.translate(0, 0, -0.028);
        // Normalize UVs cleanly to [0, 1] across the wing width & length so solar cell grid maps crisply!
        const uvAttr = pvGeo.attributes.uv as THREE.BufferAttribute;
        const posAttr = pvGeo.attributes.position as THREE.BufferAttribute;
        for (let i = 0; i < posAttr.count; i++) {
          const ux = (posAttr.getX(i) + hw) / (wingWidth || 1);
          const uy = (posAttr.getY(i) + hl) / (wingLength || 1);
          uvAttr.setXY(i, ux * 1.0, uy * 1.4);
        }
        uvAttr.needsUpdate = true;
        pvGeo.rotateX(Math.PI / 2);

        const pvSheet = new THREE.Mesh(pvGeo, solarPanelMat);
        pvSheet.position.y = 0.008;
        panelGroup.add(pvSheet);

        // Sleek subtle brushed-gold center power spine & collector tip node
        const centerSpine = new THREE.Mesh(
          new THREE.BoxGeometry(0.032, 0.068, wingLength * 0.96),
          goldConduitMat
        );
        centerSpine.position.y = 0.008;
        panelGroup.add(centerSpine);

        const tipNode = new THREE.Mesh(
          new THREE.BoxGeometry(tipHw * 1.15, 0.068, 0.065),
          amberCellMat
        );
        tipNode.position.set(0, 0.01, hl + 0.025);
        panelGroup.add(tipNode);

        wingHolder.add(panelGroup);
        arrayPivot.add(wingHolder);
      };

      if (level === 1) {
        for (let i = 0; i < 4; i++) {
          addSolarWing((i / 4) * Math.PI * 2, 0.04, 1.10, 0.62, -0.40);
        }
      } else if (level === 2) {
        for (let i = 0; i < 6; i++) {
          addSolarWing((i / 6) * Math.PI * 2, 0.06, 1.24, 0.60, -0.36);
        }
      } else {
        // Lv3: Dual-tier 8 sweeping aerospace collector wings (4 lower + 4 upper array fins)
        for (let i = 0; i < 4; i++) {
          addSolarWing((i / 4) * Math.PI * 2, -0.14, 1.32, 0.64, -0.32);
          addSolarWing(((i + 0.5) / 4) * Math.PI * 2, 0.24, 1.18, 0.56, -0.50);
        }
      }

      // Glowing golden solar collector orb at apex using GLSL EnergyCore shader
      const apexCoreMat = createEnergyCoreMaterial('#fef9c3', '#f59e0b');
      apexCoreMat.uniforms.uIntensity.value = 1.9;

      const apexOrb = new THREE.Mesh(
        new THREE.SphereGeometry(0.32 + (level - 1) * 0.05, 16, 14),
        apexCoreMat
      );
      apexOrb.position.y = 0.64;
      arrayPivot.add(apexOrb);

      const gyroRings: THREE.Mesh[] = [];
      if (level >= 2) {
        const g1 = new THREE.Mesh(
          new THREE.TorusGeometry(0.56, 0.036, 8, 24),
          amberCellMat
        );
        g1.position.y = 0.64;
        arrayPivot.add(g1);
        gyroRings.push(g1);
      }
      if (level === 3) {
        const g2 = new THREE.Mesh(
          new THREE.TorusGeometry(0.76, 0.032, 8, 28),
          goldConduitMat
        );
        g2.position.y = 0.64;
        arrayPivot.add(g2);
        gyroRings.push(g2);

        const solarHalo = new THREE.Sprite(
          new THREE.SpriteMaterial({
            map: getGlowSpriteTexture(),
            color: '#facc15',
            transparent: true,
            opacity: 0.66,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
          })
        );
        solarHalo.scale.set(2.8, 2.8, 1);
        solarHalo.position.y = 0.64;
        arrayPivot.add(solarHalo);
      }

      muzzleLocalPos.set(0, pivotY + 0.64, 0);
      hpBarHeight = pivotY + 1.32;

      animatedNodes.push(arrayPivot, apexOrb, ...gyroRings);
      batchableSubgroups.push({ root: arrayPivot, skip: [apexOrb, ...gyroRings] });
      customAnimators.push((time, dt, _aimYaw, _recoil, oc) => {
        const spin = (0.48 + (level - 1) * 0.14) * (oc ? 2.1 : 1.0);
        arrayPivot.rotation.y += dt * spin;
        apexOrb.position.y = 0.64 + Math.sin(time * 3.0) * 0.06;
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
    // 7. RAILGUN SPIRE (HYPER-RAIL) — Electromagnetic Railgun + Radar Dish
    // ========================================================================
    case 'railgun_spire': {
      const railPBR = getSciFiArmorPBR('#324054', '#60a5fa', true);
      const railArmorMat = registerFlashable(
        flashables,
        new THREE.MeshStandardMaterial({
          color: '#dae6f5',
          map: railPBR.map,
          bumpMap: railPBR.bumpMap,
          bumpScale: 0.042,
          roughnessMap: railPBR.roughnessMap,
          roughness: 0.30,
          metalness: 0.78,
        })
      );

      const railTrimMat = registerFlashable(
        flashables,
        new THREE.MeshStandardMaterial({
          color: '#1c2636',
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
        brushedChromeMat,
        noShadowMeshes,
        animatedNodes,
        4
      );

      // Towering machined octagonal armored sniper pedestal
      const pedestalHeight = 0.88 + (level - 1) * 0.16;
      const pedestal = new THREE.Mesh(
        createOctagonalPlinth(0.72, 0.96, pedestalHeight, 8, 0.05),
        railArmorMat
      );
      pedestal.position.y = 0.56;
      group.add(pedestal);

      // Vertical beveled stabilizer ribs around pedestal
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * Math.PI * 2;
        const rib = new THREE.Mesh(
          createBeveledPlate(0.14, pedestalHeight * 0.86, 0.26, 0.03, 0.015),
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

      // Rotating angular armored railgun breech gunhouse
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

      const dorsalBus = new THREE.Mesh(
        new THREE.BoxGeometry(0.22, 0.08, 1.28),
        accentGlowMat
      );
      dorsalBus.position.set(0, 0.38, -0.24);
      turretHead.add(dorsalBus);

      const breechCore = new THREE.Mesh(
        new THREE.SphereGeometry(0.28 + (level - 1) * 0.04, 14, 12),
        railCoreMat
      );
      breechCore.position.set(0, 0.05, -0.96);
      turretHead.add(breechCore);

      // Rear supercapacitor drums (Lv1-2: Twin drums; Lv3: Colossal quad-capacitor bank)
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

      // Targeting radar dish + optical laser rangefinder pod on right cheek
      const rangefinderPod = new THREE.Group();
      rangefinderPod.position.set(houseWidth * 0.5 + 0.18, 0.26, 0.26);
      turretHead.add(rangefinderPod);

      const rfBody = new THREE.Mesh(
        createBeveledPlate(0.24, 0.22, 0.54, 0.035, 0.015),
        darkSteelMat
      );
      rangefinderPod.add(rfBody);

      const rfLens = new THREE.Mesh(
        new THREE.CylinderGeometry(0.072, 0.078, 0.10, 12),
        accentGlowMat
      );
      rfLens.rotation.x = Math.PI / 2;
      rfLens.position.z = 0.29;
      rangefinderPod.add(rfLens);

      // Angled fire-control parabolic targeting radar dish atop left turret shoulder
      const radarDishMount = new THREE.Group();
      radarDishMount.position.set(-(houseWidth * 0.5 + 0.12), 0.36, -0.18);
      turretHead.add(radarDishMount);

      const dishStem = new THREE.Mesh(
        new THREE.CylinderGeometry(0.045, 0.06, 0.24, 8),
        darkSteelMat
      );
      radarDishMount.add(dishStem);

      const dishProfile: Array<[number, number]> = [
        [0.01, 0.0],
        [0.14, 0.02],
        [0.26, 0.08],
        [0.32 + (level - 1) * 0.04, 0.16],
        [0.30 + (level - 1) * 0.04, 0.18],
        [0.12, 0.05],
      ];
      const dish = new THREE.Mesh(
        createLathedBarrel(dishProfile, 12),
        railArmorMat
      );
      dish.position.set(0, 0.16, 0.04);
      dish.rotation.x = Math.PI * 0.42;
      radarDishMount.add(dish);

      const dishFeed = new THREE.Mesh(
        new THREE.CylinderGeometry(0.024, 0.034, 0.18, 6),
        accentGlowMat
      );
      dishFeed.rotation.x = Math.PI * 0.42;
      dishFeed.position.set(0, 0.20, 0.14);
      radarDishMount.add(dishFeed);

      // Subtle optical laser rangefinder sight beam
      const sightLen = level === 1 ? 1.8 : level === 2 ? 2.4 : 3.2;
      const sightMat = new THREE.MeshBasicMaterial({
        color: '#60a5fa',
        transparent: true,
        opacity: 0.34 + (level - 1) * 0.1,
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

      // Lv3: Heavy angled armored cheek shields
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

          const cheekStripe = new THREE.Mesh(
            new THREE.BoxGeometry(0.04, 0.08, 1.10),
            accentGlowMat
          );
          cheekStripe.position.set(side * 0.80, 0.14, 0.28);
          cheekStripe.rotation.y = side * 0.14;
          turretHead.add(cheekStripe);
        }
      }

      // Long cantilevered twin-rail electromagnetic barrel assembly (recoils on -Z)
      const barrelGroup = new THREE.Group();
      turretHead.add(barrelGroup);

      const railLength = level === 1 ? 2.28 : level === 2 ? 2.78 : 3.28;
      const railStartZ = 0.36;
      const railGapX = 0.19 + (level - 1) * 0.025;

      // Twin parallel beveled magnetic acceleration rails (chamfered profiles!)
      const railW = 0.13 + (level - 1) * 0.015;
      const railH = 0.24 + (level - 1) * 0.02;
      const beveledRailGeo = createBeveledPlate(railW, railH, railLength, 0.032, 0.014);

      for (const side of [-1, 1]) {
        const mainRail = new THREE.Mesh(beveledRailGeo, railTrimMat);
        mainRail.position.set(side * railGapX, 0.02, railStartZ + railLength * 0.5);
        barrelGroup.add(mainRail);

        // Beveled outer armor shroud flange along rear 62% of rail
        const shroud = new THREE.Mesh(
          createBeveledPlate(0.078, railH + 0.06, railLength * 0.62, 0.024, 0.012),
          railArmorMat
        );
        shroud.position.set(side * (railGapX + 0.088), 0.03, railStartZ + railLength * 0.31);
        barrelGroup.add(shroud);

        // Glowing cyan plasma conductor edge strip lining inner magnetic gap
        const innerStrip = new THREE.Mesh(
          new THREE.BoxGeometry(0.032, 0.08, railLength * 0.94),
          accentGlowMat
        );
        innerStrip.position.set(side * (railGapX - 0.068), 0.02, railStartZ + railLength * 0.5);
        barrelGroup.add(innerStrip);
      }

      // Glowing open central electromagnetic plasma channel core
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

      // Glowing cyan plasma capacitor fins & copper induction collars along barrel (2 / 4 / 6)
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

        const outerClamp = new THREE.Mesh(
          new THREE.TorusGeometry(railGapX + 0.16, 0.042, 6, 8),
          copperMat
        );
        outerClamp.position.set(0, 0.02, rz);
        outerClamp.rotation.z = Math.PI / 8;
        barrelGroup.add(outerClamp);

        const innerRing = new THREE.Mesh(
          new THREE.TorusGeometry(railGapX + 0.10, 0.032, 8, 16),
          ringMat
        );
        innerRing.position.set(0, 0.02, rz);
        barrelGroup.add(innerRing);

        // Angled glowing cyan plasma capacitor fins projecting from each induction node
        for (const side of [-1, 1]) {
          const capFin = new THREE.Mesh(
            new THREE.BoxGeometry(0.14, 0.035, 0.075),
            ringMat
          );
          capFin.position.set(side * (railGapX + 0.24), 0.12, rz);
          capFin.rotation.z = side * 0.42;
          barrelGroup.add(capFin);
        }
      }

      // Heavy axial hydraulic recoil pistons flanking barrel breech (present on all tiers, heavier Lv2-3)
      const dampenerPistons: THREE.Mesh[] = [];
      const dampRadius = level === 1 ? 0.065 : 0.088;
      for (const side of [-1, 1]) {
        const dampHousing = new THREE.Mesh(
          new THREE.CylinderGeometry(dampRadius, dampRadius + 0.01, 0.72, 8),
          darkSteelMat
        );
        dampHousing.rotation.x = Math.PI / 2;
        dampHousing.position.set(side * (railGapX + 0.22), -0.16, railStartZ + 0.30);
        turretHead.add(dampHousing);

        const dampRod = new THREE.Mesh(
          new THREE.CylinderGeometry(dampRadius * 0.56, dampRadius * 0.56, 0.96, 8),
          brushedChromeMat
        );
        dampRod.rotation.x = Math.PI / 2;
        dampRod.position.set(side * (railGapX + 0.22), -0.16, railStartZ + 0.64);
        barrelGroup.add(dampRod);
        dampenerPistons.push(dampRod);
      }

      if (level >= 2) {
        const topBridge = new THREE.Mesh(
          createBeveledPlate(railGapX * 2.15, 0.065, railLength * 0.36, 0.03, 0.01),
          railArmorMat
        );
        topBridge.position.set(0, 0.19, railStartZ + railLength * 0.24);
        barrelGroup.add(topBridge);
      }

      // Lv3: Rotating holographic muzzle focus prism + additive muzzle bloom halo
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
      batchableSubgroups.push({
        root: turretHead,
        skip: [barrelGroup, muzzlePrismPivot, rangefinderPod],
      });
      customAnimators.push((time, dt, aimYaw, recoil, oc) => {
        turretHead.rotation.y = aimYaw;
        const rec = Math.min(1, recoil);
        barrelGroup.position.z = -rec * 0.4;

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
        for (const rod of dampenerPistons) {
          rod.position.z = railStartZ + 0.64 + rec * 0.12;
        }
      });
      break;
    }

    // ========================================================================
    // 8. DRONE HUB (AEGIS HANGAR) — Octagonal Aerospace Landing Pad & Bays
    // ========================================================================
    case 'drone_hub': {
      const deckArmorPBR = getSciFiArmorPBR('#2a3648', '#f59e0b', true);
      const deckArmorMat = registerFlashable(
        flashables,
        new THREE.MeshStandardMaterial({
          color: '#dae4f0',
          map: deckArmorPBR.map,
          bumpMap: deckArmorPBR.bumpMap,
          bumpScale: 0.045,
          roughnessMap: deckArmorPBR.roughnessMap,
          roughness: 0.36,
          metalness: 0.74,
        })
      );

      const hangarWhitePBR = getSciFiArmorPBR('#c8d4e2', '#2dd4bf', false);
      const hangarSpireMat = registerFlashable(
        flashables,
        new THREE.MeshStandardMaterial({
          color: '#ebf4f8',
          map: hangarWhitePBR.map,
          bumpMap: hangarWhitePBR.bumpMap,
          bumpScale: 0.032,
          roughnessMap: hangarWhitePBR.roughnessMap,
          roughness: 0.28,
          metalness: 0.66,
        })
      );

      const bayInteriorMat = registerFlashable(
        flashables,
        new THREE.MeshStandardMaterial({
          color: '#0c121b',
          roughness: 0.85,
          metalness: 0.2,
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
        8,
        level,
        cfg.accentColor,
        concreteMat,
        deckArmorMat,
        darkSteelMat,
        brushedChromeMat,
        noShadowMeshes,
        animatedNodes,
        4
      );

      // Wide machined octagonal armored aerospace landing pad deck
      const deckRadius = rFoot * 0.98;
      const flightDeck = new THREE.Mesh(
        createOctagonalPlinth(deckRadius * 0.96, deckRadius * 1.05, 0.36, 8, 0.042),
        deckArmorMat
      );
      flightDeck.position.y = 0.48;
      group.add(flightDeck);

      // Chamfered outer octagonal blast rim lip
      const deckTrim = new THREE.Mesh(
        new THREE.TorusGeometry(deckRadius * 0.97, 0.052, 6, 8),
        darkSteelMat
      );
      deckTrim.rotation.x = Math.PI / 2;
      deckTrim.rotation.z = Math.PI / 8;
      deckTrim.position.y = 0.84;
      group.add(deckTrim);

      // Glowing turquoise energy docking ring embedded on landing pad
      const dockingRingMat = new THREE.MeshStandardMaterial({
        color: '#ccfbf1',
        emissive: '#2dd4bf',
        emissiveIntensity: 2.0,
        roughness: 0.12,
        metalness: 0.18,
      });
      const dockingRing = new THREE.Mesh(
        new THREE.TorusGeometry(deckRadius * 0.72, 0.046, 8, 24),
        dockingRingMat
      );
      dockingRing.rotation.x = Math.PI / 2;
      dockingRing.position.y = 0.86;
      group.add(dockingRing);

      // 4 beveled recessed hangar bay doors built into cardinal flanks of octagonal deck
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * Math.PI * 2;
        const bayGroup = new THREE.Group();
        bayGroup.rotation.y = a;

        // Armored beveled hangar door portal frame
        const portalFrame = new THREE.Mesh(
          createBeveledPlate(0.68, 0.32, 0.14, 0.05, 0.015),
          darkSteelMat
        );
        portalFrame.position.set(0, 0.66, deckRadius * 0.96);
        bayGroup.add(portalFrame);

        // Dark recessed hangar bay throat
        const bayRecess = new THREE.Mesh(
          new THREE.BoxGeometry(0.48, 0.22, 0.06),
          bayInteriorMat
        );
        bayRecess.position.set(0, 0.65, deckRadius * 1.015);
        bayGroup.add(bayRecess);

        // Glowing hangar threshold guidance strip
        const bayStrip = new THREE.Mesh(
          new THREE.BoxGeometry(0.44, 0.036, 0.04),
          i % 2 === 0 ? dockingRingMat : amberBeaconMat
        );
        bayStrip.position.set(0, 0.56, deckRadius * 1.03);
        bayGroup.add(bayStrip);

        group.add(bayGroup);
      }

      // 8 glowing perimeter guidance LEDs around octagonal landing deck edge
      const perimeterLedMats: THREE.MeshStandardMaterial[] = [];
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
        const ledMat = new THREE.MeshStandardMaterial({
          color: '#ffffff',
          emissive: i % 2 === 0 ? '#2dd4bf' : '#f59e0b',
          emissiveIntensity: 1.7,
          roughness: 0.14,
          metalness: 0.15,
        });
        perimeterLedMats.push(ledMat);

        const housing = new THREE.Mesh(
          new THREE.CylinderGeometry(0.065, 0.08, 0.06, 6),
          darkSteelMat
        );
        housing.position.set(Math.cos(a) * deckRadius * 0.92, 0.87, Math.sin(a) * deckRadius * 0.92);
        group.add(housing);

        const led = new THREE.Mesh(new THREE.OctahedronGeometry(0.045, 0), ledMat);
        led.position.set(Math.cos(a) * deckRadius * 0.92, 0.92, Math.sin(a) * deckRadius * 0.92);
        group.add(led);
      }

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
      padDecal.position.y = 0.87;
      group.add(padDecal);
      noShadowMeshes.push(padDecal);

      // 2 / 3 / 4 autonomous drone launch cradles + visible docked micro-drone chassis
      const cradleCount = level === 1 ? 2 : level === 2 ? 3 : 4;
      const cradleBeacons: THREE.MeshStandardMaterial[] = [];
      for (let i = 0; i < cradleCount; i++) {
        const a = (i / cradleCount) * Math.PI * 2 + Math.PI / 4;
        const cradleGroup = new THREE.Group();
        cradleGroup.rotation.y = a;

        const padBase = new THREE.Mesh(
          createOctagonalPlinth(0.25, 0.31, 0.14, 6, 0.02),
          darkSteelMat
        );
        padBase.position.set(0, 0.84, deckRadius * 0.66);
        cradleGroup.add(padBase);

        const padRing = new THREE.Mesh(
          new THREE.TorusGeometry(0.20, 0.024, 6, 12),
          dockingRingMat
        );
        padRing.rotation.x = Math.PI / 2;
        padRing.position.set(0, 0.99, deckRadius * 0.66);
        cradleGroup.add(padRing);

        // Twin curved beveled docking clamp pylons bracketing launch cradle
        for (const side of [-1, 1]) {
          const clamp = new THREE.Mesh(
            createBeveledExtrude(
              [
                [-0.07, 0],
                [0.07, 0],
                [0.04, 0.44],
                [-0.06, 0.40],
              ],
              0.10,
              0.015,
              0.015
            ),
            hangarSpireMat
          );
          clamp.position.set(side * 0.24, 0.90, deckRadius * 0.66);
          clamp.rotation.z = side * 0.22;
          cradleGroup.add(clamp);
        }

        // Visible docked autonomous interceptor micro-drone resting in launch cradle
        const droneHull = new THREE.Mesh(
          createBeveledPlate(0.18, 0.065, 0.26, 0.04, 0.01),
          hangarSpireMat
        );
        droneHull.position.set(0, 1.06, deckRadius * 0.66);
        cradleGroup.add(droneHull);

        const droneWings = new THREE.Mesh(
          new THREE.BoxGeometry(0.36, 0.025, 0.10),
          darkSteelMat
        );
        droneWings.position.set(0, 1.06, deckRadius * 0.64);
        cradleGroup.add(droneWings);

        const bMat = new THREE.MeshStandardMaterial({
          color: '#ffffff',
          emissive: i % 2 === 0 ? '#2dd4bf' : '#f59e0b',
          emissiveIntensity: 1.9,
          roughness: 0.15,
          metalness: 0.15,
        });
        cradleBeacons.push(bMat);
        const beaconBulb = new THREE.Mesh(new THREE.OctahedronGeometry(0.055, 0), bMat);
        beaconBulb.position.set(0, 1.11, deckRadius * 0.72);
        cradleGroup.add(beaconBulb);

        group.add(cradleGroup);
      }

      // Central armored ATC control spire rising from landing pad center
      const spireHeight = 1.16 + (level - 1) * 0.26;
      const spireBody = new THREE.Mesh(
        createOctagonalPlinth(0.36, 0.56, spireHeight, 8, 0.036),
        hangarSpireMat
      );
      spireBody.position.y = 0.84;
      group.add(spireBody);

      const visorBand = new THREE.Mesh(
        new THREE.CylinderGeometry(0.41, 0.44, 0.18, 8),
        accentGlowMat
      );
      visorBand.position.y = 0.84 + spireHeight * 0.72;
      group.add(visorBand);

      const spireCap = new THREE.Mesh(
        createOctagonalPlinth(0.44, 0.38, 0.18, 8, 0.025),
        darkSteelMat
      );
      spireCap.position.y = 0.84 + spireHeight;
      group.add(spireCap);

      // Lv2 & Lv3: Armored radial buttress fins reinforcing the control spire
      if (level >= 2) {
        const finCount = level === 2 ? 4 : 8;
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
          fin.position.set(0, 0.86, 0);
          fin.rotation.y = a;
          group.add(fin);
        }
      }

      // Vertical comms mast + rotating dual-bar phased-array telemetry radar
      const radarBaseY = 0.84 + spireHeight + 0.18;
      const radarPivot = new THREE.Group();
      radarPivot.position.y = radarBaseY;
      group.add(radarPivot);
      head = radarPivot;

      const radarMast = new THREE.Mesh(
        new THREE.CylinderGeometry(0.075, 0.115, 0.54, 8),
        darkSteelMat
      );
      radarMast.position.y = 0.24;
      radarPivot.add(radarMast);

      // Vertical comms whip antennae flanking the mast
      for (const side of [-1, 1]) {
        const whip = new THREE.Mesh(
          new THREE.CylinderGeometry(0.012, 0.02, 0.62, 6),
          brushedChromeMat
        );
        whip.position.set(side * 0.16, 0.44, -0.06);
        radarPivot.add(whip);
      }

      const barSpan = 1.28 + (level - 1) * 0.22;
      for (const yBar of [0.28, 0.44]) {
        const radarBar = new THREE.Mesh(
          createBeveledPlate(barSpan, 0.065, 0.12, 0.02, 0.008),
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

      for (const side of [-1, 1]) {
        const endPod = new THREE.Mesh(
          new THREE.CylinderGeometry(0.07, 0.07, 0.34, 6),
          darkSteelMat
        );
        endPod.position.set(side * (barSpan * 0.5 + 0.04), 0.36, 0);
        radarPivot.add(endPod);

        const tipLight = new THREE.Mesh(
          new THREE.SphereGeometry(0.052, 8, 6),
          amberBeaconMat
        );
        tipLight.position.set(side * (barSpan * 0.5 + 0.04), 0.56, 0);
        radarPivot.add(tipLight);
      }

      // Floating holo-status orb hovering above comms mast
      const holoOrbY = radarBaseY + 0.96;
      const holoOrbGroup = new THREE.Group();
      holoOrbGroup.position.y = holoOrbY;
      group.add(holoOrbGroup);

      const holoCoreMat = createEnergyCoreMaterial('#ccfbf1', '#0d9488');
      holoCoreMat.uniforms.uIntensity.value = 1.85;
      const holoOrb = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.20 + (level - 1) * 0.04, 1),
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

      muzzleLocalPos.set(0, radarBaseY + 0.36, 0);
      hpBarHeight = holoOrbY + 0.82;

      animatedNodes.push(radarPivot, holoOrbGroup, padDecal);
      customAnimators.push((time, dt, _aimYaw, recoil, oc) => {
        const surge = Math.min(1, recoil);
        const radarSpeed = (0.72 + (level - 1) * 0.12) * (oc ? 1.9 : 1.0) + surge * 1.4;
        radarPivot.rotation.y += dt * radarSpeed;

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

        padDecal.rotation.z = -time * (0.35 + (oc ? 0.45 : 0));
        padDecalMat.opacity = 0.55 + Math.sin(time * 3.2) * 0.14 + (oc ? 0.16 : 0);
        dockingRingMat.emissiveIntensity = 1.7 + Math.sin(time * 4.0) * 0.35 + surge * 0.9;

        for (let i = 0; i < cradleBeacons.length; i++) {
          const blink = Math.sin(time * 5.0 + i * 1.6) * 0.5 + 0.5;
          cradleBeacons[i].emissiveIntensity = 1.2 + blink * 1.5 + surge * 0.8;
        }
        for (let i = 0; i < perimeterLedMats.length; i++) {
          const chase = Math.sin(time * 4.5 - i * 0.8) * 0.5 + 0.5;
          perimeterLedMats[i].emissiveIntensity = 0.95 + chase * 1.45 + (oc ? 0.5 : 0);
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

  // Batch static tower hull & turret housing parts by material (~75% fewer draw calls)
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
      ocDecalMat.uniforms.uTime.value = time * 1.5;
      const pulse = 1 + Math.sin(time * 5.2) * 0.045;
      ocDecal.scale.set(pulse, 1, pulse);
      ocDecalMat.uniforms.uOpacity.value = 0.68 + Math.sin(time * 6.0) * 0.16;
      ocRimMat.opacity = 0.42 + Math.cos(time * 6.0) * 0.18;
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
