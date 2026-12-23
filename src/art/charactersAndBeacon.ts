// ============================================================================
// LAST BEACON: ASHES OF TERRA (《最后信标：地球余烬》)
// Heroic 3D Rigs: Monumental Ark Beacon Spire & AAA Hard-Surface Mechs
// 100% Procedural PBR + Hard-Surface Sculpting + Custom GLSL Shaders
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
import { getConcreteDeckPBR, getGlowSpriteTexture } from './textures';

// ============================================================================
// Procedural Hard-Surface Sculpting Toolkit & Clean Satin PBR Texture Cache
// ============================================================================

interface MicroSurfaceMaps {
  albedoDetailMap: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
}

const microMapsCache = new Map<string, MicroSurfaceMaps>();
let cachedContactShadowTex: THREE.CanvasTexture | null = null;
let cachedTurntableCalibTex: THREE.CanvasTexture | null = null;

function seededPrng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Generates studio-grade 512×512 seamless aerospace mecha PBR maps:
 * - `albedoDetailMap`: Neutral satin-white base with subtle panel tonal shift,
 *   precision recessed seam AO hairlines, machined hex-bolts, and micro-louvers
 *   (ZERO noisy hazard stripes!).
 * - `bumpMap`: Asymmetric 45°-chamfered armor panel grooves with raised bevel
 *   catchlights, corner hex-bolt sockets, recessed cooling micro-louvers, and
 *   directional brushed ceramic-titanium anisotropic micro-grain.
 * - `roughnessMap`: Satin matte panel flats contrasted against gleaming polished
 *   metallic chamfer bevels, matte crevices, and subtle metallic edge-wear.
 */
function getCleanArmorMicroMaps(worn: boolean): MicroSurfaceMaps {
  const key = worn ? 'aerospace_micro_worn_v2' : 'aerospace_micro_clean_v2';
  const existing = microMapsCache.get(key);
  if (existing) return existing;

  const size = 512;

  const albedoCanvas = document.createElement('canvas');
  albedoCanvas.width = size;
  albedoCanvas.height = size;
  const albedoCtx = albedoCanvas.getContext('2d')!;

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bumpCtx = bumpCanvas.getContext('2d')!;

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = size;
  roughCanvas.height = size;
  const roughCtx = roughCanvas.getContext('2d')!;

  const rng = seededPrng(worn ? 948271 : 319421);

  // Neutral high-value satin base (preserves pure ceramic-white, ivory & obsidian hues)
  albedoCtx.fillStyle = '#f8fafc';
  albedoCtx.fillRect(0, 0, size, size);

  bumpCtx.fillStyle = '#808080';
  bumpCtx.fillRect(0, 0, size, size);

  roughCtx.fillStyle = worn ? '#c6c6c6' : '#bcbcbc';
  roughCtx.fillRect(0, 0, size, size);

  // Helper: trace a 45° chamfered aerospace rectangle path
  const traceChamferRect = (
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    w: number,
    h: number,
    c: number
  ): void => {
    const ch = Math.min(c, w * 0.25, h * 0.25);
    ctx.beginPath();
    ctx.moveTo(x + ch, y);
    ctx.lineTo(x + w - ch, y);
    ctx.lineTo(x + w, y + ch);
    ctx.lineTo(x + w, y + h - ch);
    ctx.lineTo(x + w - ch, y + h);
    ctx.lineTo(x + ch, y + h);
    ctx.lineTo(x, y + h - ch);
    ctx.lineTo(x, y + ch);
    ctx.closePath();
  };

  // Helper: draw an interlocking 45° chamfered aerospace panel across all 3 PBR maps
  const drawAerospacePanel = (
    x: number,
    y: number,
    w: number,
    h: number,
    chamfer: number,
    albedoFill: string,
    roughFill: string,
    bumpRaise = 0
  ): void => {
    // 1. Subtle panel tonal differentiation & satin roughness plane
    traceChamferRect(albedoCtx, x, y, w, h, chamfer);
    albedoCtx.fillStyle = albedoFill;
    albedoCtx.fill();

    traceChamferRect(roughCtx, x, y, w, h, chamfer);
    roughCtx.fillStyle = roughFill;
    roughCtx.fill();

    if (bumpRaise !== 0) {
      const bVal = Math.max(0, Math.min(255, 128 + bumpRaise));
      traceChamferRect(bumpCtx, x, y, w, h, chamfer);
      bumpCtx.fillStyle = `rgb(${bVal},${bVal},${bVal})`;
      bumpCtx.fill();
    }

    // 2. Polished metallic bevel edge highlight right inside the panel perimeter
    traceChamferRect(roughCtx, x + 2.5, y + 2.5, w - 5, h - 5, Math.max(2, chamfer - 2));
    roughCtx.strokeStyle = worn ? 'rgba(38, 38, 38, 0.85)' : 'rgba(62, 62, 62, 0.72)';
    roughCtx.lineWidth = worn ? 3.2 : 2.2;
    roughCtx.stroke();

    traceChamferRect(bumpCtx, x + 2.2, y + 2.2, w - 4.4, h - 4.4, Math.max(2, chamfer - 2));
    bumpCtx.strokeStyle = 'rgba(202, 202, 202, 0.76)';
    bumpCtx.lineWidth = 1.6;
    bumpCtx.stroke();

    traceChamferRect(albedoCtx, x + 2.2, y + 2.2, w - 4.4, h - 4.4, Math.max(2, chamfer - 2));
    albedoCtx.strokeStyle = 'rgba(255, 255, 255, 0.62)';
    albedoCtx.lineWidth = 1.1;
    albedoCtx.stroke();

    // 3. Crisp 1.5px recessed aerospace panel seam groove
    traceChamferRect(bumpCtx, x, y, w, h, chamfer);
    bumpCtx.strokeStyle = 'rgba(28, 28, 28, 0.92)';
    bumpCtx.lineWidth = 2.0;
    bumpCtx.stroke();

    traceChamferRect(albedoCtx, x, y, w, h, chamfer);
    albedoCtx.strokeStyle = worn ? 'rgba(28, 36, 50, 0.42)' : 'rgba(34, 44, 60, 0.30)';
    albedoCtx.lineWidth = 1.5;
    albedoCtx.stroke();

    traceChamferRect(roughCtx, x, y, w, h, chamfer);
    roughCtx.strokeStyle = 'rgba(244, 244, 244, 0.92)';
    roughCtx.lineWidth = 2.0;
    roughCtx.stroke();

    // Subtle metallic edge-wear micro-chips on worn hulls along panel chamfer edges
    if (worn) {
      const chipCount = Math.floor((w + h) / 48);
      for (let i = 0; i < chipCount; i++) {
        const edgePick = Math.floor(rng() * 4);
        let cx = x + chamfer + rng() * Math.max(4, w - chamfer * 2);
        let cy = y + 2;
        if (edgePick === 1) {
          cx = x + w - 2;
          cy = y + chamfer + rng() * Math.max(4, h - chamfer * 2);
        } else if (edgePick === 2) {
          cx = x + chamfer + rng() * Math.max(4, w - chamfer * 2);
          cy = y + h - 2;
        } else if (edgePick === 3) {
          cx = x + 2;
          cy = y + chamfer + rng() * Math.max(4, h - chamfer * 2);
        }
        const cw = 3 + rng() * 9;
        const ch = 1.5 + rng() * 2.2;
        roughCtx.fillStyle = 'rgba(34, 34, 34, 0.82)';
        roughCtx.fillRect(cx - cw * 0.5, cy - ch * 0.5, cw, ch);
        albedoCtx.fillStyle = 'rgba(255, 255, 255, 0.24)';
        albedoCtx.fillRect(cx - cw * 0.5, cy - ch * 0.5, cw, ch);
      }
    }
  };

  // Helper: machined hex-bolt fastener tucked cleanly inside panel corners
  const drawHexFastener = (cx: number, cy: number, radius = 4.2): void => {
    // Countersunk outer ring
    bumpCtx.beginPath();
    bumpCtx.arc(cx, cy, radius + 1.2, 0, Math.PI * 2);
    bumpCtx.fillStyle = '#484848';
    bumpCtx.fill();

    // Raised machined collar
    bumpCtx.beginPath();
    bumpCtx.arc(cx, cy, radius * 0.85, 0, Math.PI * 2);
    bumpCtx.fillStyle = '#b4b4b4';
    bumpCtx.fill();

    // Recessed hexagonal drive socket
    const drawHex = (ctx: CanvasRenderingContext2D, r: number): void => {
      ctx.beginPath();
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2 + Math.PI / 6;
        const px = cx + Math.cos(a) * r;
        const py = cy + Math.sin(a) * r;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
    };

    drawHex(bumpCtx, radius * 0.52);
    bumpCtx.fillStyle = '#242424';
    bumpCtx.fill();

    // Albedo subtle recessed fastener AO + specular ring
    albedoCtx.beginPath();
    albedoCtx.arc(cx, cy, radius + 0.8, 0, Math.PI * 2);
    albedoCtx.strokeStyle = worn ? 'rgba(30, 38, 52, 0.42)' : 'rgba(38, 48, 66, 0.30)';
    albedoCtx.lineWidth = 1.1;
    albedoCtx.stroke();

    drawHex(albedoCtx, radius * 0.52);
    albedoCtx.fillStyle = worn ? 'rgba(28, 34, 46, 0.48)' : 'rgba(38, 48, 66, 0.34)';
    albedoCtx.fill();

    // Roughness: gleaming machined titanium rim around matte socket
    roughCtx.beginPath();
    roughCtx.arc(cx, cy, radius * 0.92, 0, Math.PI * 2);
    roughCtx.fillStyle = '#424242';
    roughCtx.fill();

    drawHex(roughCtx, radius * 0.52);
    roughCtx.fillStyle = '#e8e8e8';
    roughCtx.fill();
  };

  // Helper: recessed cooling micro-louvers on secondary aerospace panel strips
  const drawCoolingLouvers = (
    x: number,
    y: number,
    width: number,
    count: number,
    pitch: number,
    slitHeight = 4.2
  ): void => {
    for (let i = 0; i < count; i++) {
      const ly = y + i * pitch;
      // Dark recessed cooling slot
      bumpCtx.fillStyle = '#1c1c1c';
      bumpCtx.fillRect(x, ly, width, slitHeight);
      // Angled lower louver fin catchlight
      bumpCtx.fillStyle = '#c8c8c8';
      bumpCtx.fillRect(x + 1, ly + slitHeight, width - 2, 2.0);

      // Albedo recessed vent AO + thin catchlight lip
      albedoCtx.fillStyle = worn ? 'rgba(20, 28, 40, 0.52)' : 'rgba(28, 38, 54, 0.38)';
      albedoCtx.fillRect(x, ly, width, slitHeight);
      albedoCtx.fillStyle = 'rgba(255, 255, 255, 0.55)';
      albedoCtx.fillRect(x + 1, ly + slitHeight, width - 2, 1.4);

      // Roughness: matte dark vent slot + satin-polished fin lip
      roughCtx.fillStyle = '#f2f2f2';
      roughCtx.fillRect(x, ly, width, slitHeight);
      roughCtx.fillStyle = '#484848';
      roughCtx.fillRect(x + 1, ly + slitHeight, width - 2, 2.0);
    }
  };

  // Helper: draw horizontal brushed micro-grain with seamless wrap across x=0..size
  const drawWrappedHorizontalStroke = (
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    len: number,
    strokeStyle: string,
    lineWidth: number
  ): void => {
    ctx.strokeStyle = strokeStyle;
    ctx.lineWidth = lineWidth;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + len, y);
    if (x + len > size) {
      ctx.moveTo(x - size, y);
      ctx.lineTo(x + len - size, y);
    }
    ctx.stroke();
  };

  // --------------------------------------------------------------------------
  // 1. Asymmetric Aerospace Interlocking Panel Layout (Seamless 512×512 Tile)
  // --------------------------------------------------------------------------
  // Panel A: Primary broad chamfered hull plate
  drawAerospacePanel(8, 8, 304, 294, 18, '#ffffff', worn ? '#c2c2c2' : '#bcbcbc', 6);
  // Subtle recessed inner contour frame on Panel A
  traceChamferRect(bumpCtx, 34, 34, 252, 242, 14);
  bumpCtx.strokeStyle = 'rgba(64, 64, 64, 0.52)';
  bumpCtx.lineWidth = 1.2;
  bumpCtx.stroke();
  traceChamferRect(albedoCtx, 34, 34, 252, 242, 14);
  albedoCtx.strokeStyle = 'rgba(42, 54, 72, 0.14)';
  albedoCtx.lineWidth = 1.0;
  albedoCtx.stroke();
  // Diagonal aerospace rib seam inside Panel A
  bumpCtx.strokeStyle = 'rgba(48, 48, 48, 0.65)';
  bumpCtx.lineWidth = 1.4;
  bumpCtx.beginPath();
  bumpCtx.moveTo(34, 212);
  bumpCtx.lineTo(104, 212);
  bumpCtx.lineTo(132, 240);
  bumpCtx.lineTo(286, 240);
  bumpCtx.stroke();
  albedoCtx.strokeStyle = 'rgba(40, 50, 68, 0.18)';
  albedoCtx.lineWidth = 1.1;
  albedoCtx.beginPath();
  albedoCtx.moveTo(34, 212);
  albedoCtx.lineTo(104, 212);
  albedoCtx.lineTo(132, 240);
  albedoCtx.lineTo(286, 240);
  albedoCtx.stroke();

  // Panel B: Upper-right anodized avionics access panel (slightly sleeker sheen)
  drawAerospacePanel(322, 8, 182, 192, 14, '#f3f6fa', worn ? '#a4a4a4' : '#9c9c9c', 2);

  // Recessed circular telemetry inspection port inside Panel B
  bumpCtx.beginPath();
  bumpCtx.arc(413, 104, 26, 0, Math.PI * 2);
  bumpCtx.strokeStyle = '#323232';
  bumpCtx.lineWidth = 1.8;
  bumpCtx.stroke();
  bumpCtx.beginPath();
  bumpCtx.arc(413, 104, 23.8, 0, Math.PI * 2);
  bumpCtx.strokeStyle = '#bababa';
  bumpCtx.lineWidth = 1.2;
  bumpCtx.stroke();
  albedoCtx.beginPath();
  albedoCtx.arc(413, 104, 26, 0, Math.PI * 2);
  albedoCtx.strokeStyle = 'rgba(34, 44, 62, 0.24)';
  albedoCtx.lineWidth = 1.3;
  albedoCtx.stroke();
  roughCtx.beginPath();
  roughCtx.arc(413, 104, 24, 0, Math.PI * 2);
  roughCtx.strokeStyle = '#484848';
  roughCtx.lineWidth = 2.0;
  roughCtx.stroke();

  // Panel C: Secondary strip with recessed cooling micro-louvers
  drawAerospacePanel(322, 210, 182, 92, 10, '#eef2f7', worn ? '#b4b4b4' : '#adadad', -4);
  drawCoolingLouvers(346, 228, 134, 5, 12, 4.0);

  // Panel D: Lower-left tactical maintenance hatch + compact louver triad
  drawAerospacePanel(8, 312, 188, 192, 14, '#f4f7fb', worn ? '#b0b0b0' : '#a8a8a8', 3);
  drawCoolingLouvers(42, 434, 120, 3, 12, 3.6);

  // Panel E: Lower-right wide composite armor plate + stepped chamfer inlay
  drawAerospacePanel(206, 312, 298, 192, 16, '#fcfdfe', worn ? '#c6c6c6' : '#c0c0c0', 6);
  drawAerospacePanel(236, 338, 238, 140, 12, '#f5f8fc', worn ? '#b2b2b2' : '#aaaaaa', 10);

  // --------------------------------------------------------------------------
  // 2. Precision Machined Hex-Bolt Fasteners Tucked Inside Panel Corners
  // --------------------------------------------------------------------------
  const fasteners: Array<[number, number]> = [
    // Panel A corners
    [28, 28],
    [292, 28],
    [28, 282],
    [292, 282],
    // Panel B corners
    [340, 26],
    [486, 26],
    [340, 182],
    [486, 182],
    // Panel D corners
    [26, 330],
    [178, 330],
    [26, 486],
    [178, 486],
    // Panel E corners
    [224, 330],
    [486, 330],
    [224, 486],
    [486, 486],
  ];
  for (const [fx, fy] of fasteners) {
    drawHexFastener(fx, fy, 4.1);
  }

  // --------------------------------------------------------------------------
  // 3. Directional Brushed Ceramic-Titanium Anisotropic Micro-Grain
  // --------------------------------------------------------------------------
  for (let i = 0; i < 720; i++) {
    const y = rng() * size;
    const x = rng() * size;
    const len = 28 + rng() * 110;
    const bShade = Math.floor(128 + (rng() - 0.5) * 30);
    drawWrappedHorizontalStroke(
      bumpCtx,
      x,
      y,
      len,
      `rgba(${bShade},${bShade},${bShade},0.16)`,
      0.8 + rng() * 0.65
    );

    const rShade = Math.floor((worn ? 182 : 168) + (rng() - 0.5) * 44);
    drawWrappedHorizontalStroke(
      roughCtx,
      x,
      y,
      len,
      `rgba(${rShade},${rShade},${rShade},0.22)`,
      1.0
    );

    const aShade = Math.floor(245 + (rng() - 0.5) * 16);
    drawWrappedHorizontalStroke(
      albedoCtx,
      x,
      y,
      len,
      `rgba(${aShade},${aShade},${aShade},0.08)`,
      0.9
    );
  }

  // --------------------------------------------------------------------------
  // 4. Optional Battle-Worn Patina & Fine Metallic Micro-Scratches (Titan-X / Frame)
  // --------------------------------------------------------------------------
  if (worn) {
    for (let i = 0; i < 20; i++) {
      const gx = rng() * size;
      const gy = rng() * size;
      const gr = 18 + rng() * 44;
      const grad = roughCtx.createRadialGradient(gx, gy, 2, gx, gy, gr);
      grad.addColorStop(0, 'rgba(222,222,222,0.18)');
      grad.addColorStop(1, 'rgba(222,222,222,0.0)');
      roughCtx.fillStyle = grad;
      roughCtx.beginPath();
      roughCtx.arc(gx, gy, gr, 0, Math.PI * 2);
      roughCtx.fill();
    }

    for (let i = 0; i < 32; i++) {
      const sx = rng() * size;
      const sy = rng() * size;
      const ang = (rng() - 0.5) * 0.9;
      const len = 10 + rng() * 34;
      const ex = sx + Math.cos(ang) * len;
      const ey = sy + Math.sin(ang) * len;

      bumpCtx.strokeStyle = 'rgba(54,54,54,0.44)';
      bumpCtx.lineWidth = 1.0;
      bumpCtx.beginPath();
      bumpCtx.moveTo(sx, sy);
      bumpCtx.lineTo(ex, ey);
      bumpCtx.stroke();

      roughCtx.strokeStyle = 'rgba(42,42,42,0.62)';
      roughCtx.lineWidth = 1.3;
      roughCtx.beginPath();
      roughCtx.moveTo(sx, sy);
      roughCtx.lineTo(ex, ey);
      roughCtx.stroke();

      albedoCtx.strokeStyle = 'rgba(255,255,255,0.18)';
      albedoCtx.lineWidth = 0.9;
      albedoCtx.beginPath();
      albedoCtx.moveTo(sx, sy);
      albedoCtx.lineTo(ex, ey);
      albedoCtx.stroke();
    }
  }

  const configure = (
    canvas: HTMLCanvasElement,
    colorSpace: THREE.ColorSpace
  ): THREE.CanvasTexture => {
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = colorSpace;
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(1.85, 1.85);
    tex.anisotropy = 8;
    tex.needsUpdate = true;
    return tex;
  };

  const maps: MicroSurfaceMaps = {
    albedoDetailMap: configure(albedoCanvas, THREE.SRGBColorSpace),
    bumpMap: configure(bumpCanvas, THREE.NoColorSpace),
    roughnessMap: configure(roughCanvas, THREE.NoColorSpace),
  };
  microMapsCache.set(key, maps);
  return maps;
}

/**
 * Generates a crisp 512×512 aerospace holographic mech-bay turntable calibration
 * disc texture with 360° radial degree ticks, chamfered cardinal notches, and a
 * clear center so the mech's contact shadow and split-toe boots stay 100% crisp.
 */
function getTurntableCalibrationTexture(): THREE.CanvasTexture {
  if (cachedTurntableCalibTex) return cachedTurntableCalibTex;

  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const half = size * 0.5;

  ctx.clearRect(0, 0, size, size);

  // Soft translucent ring-only floor-pad glow (center r < 120 stays completely clear)
  const padGrad = ctx.createRadialGradient(half, half, 118, half, half, 250);
  padGrad.addColorStop(0.0, 'rgba(255, 255, 255, 0.0)');
  padGrad.addColorStop(0.32, 'rgba(255, 255, 255, 0.06)');
  padGrad.addColorStop(0.66, 'rgba(255, 255, 255, 0.16)');
  padGrad.addColorStop(0.88, 'rgba(255, 255, 255, 0.09)');
  padGrad.addColorStop(1.0, 'rgba(255, 255, 255, 0.0)');
  ctx.fillStyle = padGrad;
  ctx.fillRect(0, 0, size, size);

  // Outer chamfered octagonal-accented calibration boundary rail
  ctx.save();
  ctx.translate(half, half);

  // Crisp outer & inner degree-scale bounding hairlines
  for (const [r, alpha, lw] of [
    [238, 0.58, 1.5],
    [224, 0.34, 1.0],
    [194, 0.44, 1.2],
    [164, 0.32, 1.0],
  ] as const) {
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.strokeStyle = `rgba(255, 255, 255, ${alpha})`;
    ctx.lineWidth = lw;
    ctx.stroke();
  }

  // Precision 360° radial degree ticks (72 x 5° ticks, 24 x 15° medium, 8 x 45° bold)
  for (let deg = 0; deg < 360; deg += 5) {
    const rad = (deg * Math.PI) / 180;
    const isMajor45 = deg % 45 === 0;
    const isMed15 = deg % 15 === 0;

    const rInner = isMajor45 ? 196 : isMed15 ? 204 : 211;
    const rOuter = isMajor45 ? 236 : isMed15 ? 226 : 222;
    const alpha = isMajor45 ? 0.96 : isMed15 ? 0.68 : 0.38;
    const lw = isMajor45 ? 2.6 : isMed15 ? 1.5 : 1.0;

    ctx.beginPath();
    ctx.moveTo(Math.cos(rad) * rInner, Math.sin(rad) * rInner);
    ctx.lineTo(Math.cos(rad) * rOuter, Math.sin(rad) * rOuter);
    ctx.strokeStyle = `rgba(255, 255, 255, ${alpha})`;
    ctx.lineWidth = lw;
    ctx.stroke();

    // Small crisp calibration diamond pip outside every 45° notch
    if (isMajor45) {
      ctx.save();
      ctx.rotate(rad);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.92)';
      ctx.beginPath();
      ctx.moveTo(246, 0);
      ctx.lineTo(241, 3.6);
      ctx.lineTo(237, 0);
      ctx.lineTo(241, -3.6);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
  }

  // 4 chamfered aerospace cardinal alignment brackets (N/E/S/W)
  for (let i = 0; i < 4; i++) {
    ctx.save();
    ctx.rotate((i * Math.PI) / 2);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.88)';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(182, -16);
    ctx.lineTo(190, -10);
    ctx.lineTo(190, 10);
    ctx.lineTo(182, 16);
    ctx.stroke();
    ctx.restore();
  }

  // 8 segmented inner telemetry arc dashes along r = 176
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.56)';
  ctx.lineWidth = 2.0;
  for (let i = 0; i < 8; i++) {
    const startA = (i / 8) * Math.PI * 2 + 0.14;
    const endA = ((i + 1) / 8) * Math.PI * 2 - 0.14;
    ctx.beginPath();
    ctx.arc(0, 0, 176, startA, endA);
    ctx.stroke();
  }

  ctx.restore();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  tex.needsUpdate = true;
  cachedTurntableCalibTex = tex;
  return tex;
}

/**
 * Subtle upward volumetric floor-light glow cone shader for the Mech-Bay
 * Turntable Platform. Uses smooth Fresnel edge attenuation and silky vertical
 * dissipation so it frames the mech cleanly without ever obscuring the boots.
 */
function createTurntableFloorConeMaterial(
  colorHex: string,
  accentHex: string
): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uColor: { value: new THREE.Color(colorHex) },
      uAccentColor: { value: new THREE.Color(accentHex) },
      uOpacity: { value: 0.16 },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      varying vec3 vWorldNormal;
      varying vec3 vViewDir;

      void main() {
        vUv = uv;
        vec4 worldPos = modelMatrix * vec4(position, 1.0);
        vWorldNormal = normalize(mat3(modelMatrix) * normal);
        vViewDir = normalize(cameraPosition - worldPos.xyz);
        gl_Position = projectionMatrix * viewMatrix * worldPos;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform vec3 uColor;
      uniform vec3 uAccentColor;
      uniform float uOpacity;

      varying vec2 vUv;
      varying vec3 vWorldNormal;
      varying vec3 vViewDir;

      void main() {
        vec3 N = normalize(vWorldNormal);
        vec3 V = normalize(vViewDir);

        // Soft cylindrical Fresnel falloff so silhouette edges dissolve cleanly
        float ndotv = abs(dot(N, V));
        float edgeSoft = pow(ndotv, 1.35);

        // Crisp luminous floor rim + long silky upward volumetric decay
        float bottomIn = smoothstep(0.0, 0.06, vUv.y);
        float verticalDecay = pow(1.0 - vUv.y, 2.35);
        float baseRim = exp(-vUv.y * 15.0) * 0.55;

        // Subtle 8-shaft rotating bay uplight curtain + micro-scanline shimmer
        float shafts = 0.72 + 0.28 * pow(0.5 + 0.5 * sin(vUv.x * 50.26548 + uTime * 0.45), 2.0);
        float scan = 0.90 + 0.10 * sin(vUv.y * 46.0 - uTime * 3.0);

        float energy = (bottomIn * verticalDecay * shafts * scan + baseRim) * edgeSoft;
        float alpha = clamp(energy * uOpacity, 0.0, 0.65);
        if (alpha < 0.004) discard;

        vec3 col = mix(uColor, uAccentColor, clamp(baseRim * 0.9 + (1.0 - vUv.y) * 0.25, 0.0, 0.75));
        gl_FragColor = vec4(col * 1.22 * alpha, alpha);
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });
}

/**
 * Generates a soft radial-gradient dark contact shadow disc texture so every
 * mech and citadel plinth looks heavy and planted firmly on the deck.
 */
function getContactShadowTexture(): THREE.CanvasTexture {
  if (cachedContactShadowTex) return cachedContactShadowTex;
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const half = size * 0.5;
  const grad = ctx.createRadialGradient(half, half, 4, half, half, half);
  grad.addColorStop(0.0, 'rgba(3, 6, 12, 0.78)');
  grad.addColorStop(0.42, 'rgba(3, 6, 12, 0.52)');
  grad.addColorStop(0.75, 'rgba(3, 6, 12, 0.18)');
  grad.addColorStop(1.0, 'rgba(3, 6, 12, 0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  cachedContactShadowTex = tex;
  return tex;
}

function createContactShadowDisc(radius: number, opacity = 0.82): THREE.Mesh {
  const geo = new THREE.PlaneGeometry(radius * 2, radius * 2);
  geo.rotateX(-Math.PI / 2);
  const mat = new THREE.MeshBasicMaterial({
    map: getContactShadowTexture(),
    transparent: true,
    opacity,
    depthWrite: false,
  });
  const disc = new THREE.Mesh(geo, mat);
  disc.position.y = 0.025;
  disc.renderOrder = 1;
  disc.castShadow = false;
  disc.receiveShadow = false;
  return disc;
}

/**
 * Hard-Surface Sculpting Primitive 1: Crisp 45° chamfered beveled plate centered on Z.
 */
function createBeveledPlate(
  points: Array<[number, number]>,
  depth: number,
  bevelSize = 0.022,
  bevelThickness = 0.022,
  bevelSegments = 2
): THREE.ExtrudeGeometry {
  const shape = new THREE.Shape();
  for (let i = 0; i < points.length; i++) {
    const [x, y] = points[i];
    if (i === 0) shape.moveTo(x, y);
    else shape.lineTo(x, y);
  }
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: true,
    bevelSegments,
    curveSegments: 8,
    steps: 1,
    bevelSize,
    bevelThickness,
  });
  geo.translate(0, 0, -depth * 0.5);
  return geo;
}

/**
 * Hard-Surface Sculpting Primitive 2: Contoured rotational component via LatheGeometry
 * for helmets, thruster bells, recessed reactor housings, hydraulic cylinders & barrels.
 */
function createLathedComponent(
  profile: Array<[number, number]>,
  segments = 14
): THREE.LatheGeometry {
  const pts = profile.map(([r, y]) => new THREE.Vector2(r, y));
  return new THREE.LatheGeometry(pts, segments);
}

/**
 * Hard-Surface Sculpting Primitive 3: Chamfered rectangular armor/receiver block
 * (eliminates sharp 90° Roblox/Minecraft BoxGeometry slabs on hero parts).
 */
function createBeveledBox(
  width: number,
  height: number,
  depth: number,
  bevel = 0.012
): THREE.ExtrudeGeometry {
  const b = Math.min(bevel, width * 0.24, height * 0.24, depth * 0.24);
  const hw = Math.max(0.004, width * 0.5 - b);
  const hh = Math.max(0.004, height * 0.5 - b);
  const d = Math.max(0.006, depth - b * 2);
  return createBeveledPlate(
    [
      [-hw, -hh],
      [hw, -hh],
      [hw, hh],
      [-hw, hh],
    ],
    d,
    b,
    b,
    2
  );
}

/**
 * Hard-Surface Sculpting Primitive 4: Segmented beveled curved halo arc section
 * (for Solaris-0 seraph halo & Dyson Halo back unit — replaces crude thick torus).
 */
function createSegmentedHaloArc(
  innerR: number,
  outerR: number,
  startAngle: number,
  endAngle: number,
  depth: number,
  bevel = 0.008,
  steps = 8
): THREE.ExtrudeGeometry {
  const shape = new THREE.Shape();
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const a = startAngle + (endAngle - startAngle) * t;
    const x = Math.cos(a) * outerR;
    const y = Math.sin(a) * outerR;
    if (i === 0) shape.moveTo(x, y);
    else shape.lineTo(x, y);
  }
  for (let i = steps; i >= 0; i--) {
    const t = i / steps;
    const a = startAngle + (endAngle - startAngle) * t;
    const x = Math.cos(a) * innerR;
    const y = Math.sin(a) * innerR;
    shape.lineTo(x, y);
  }
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: true,
    bevelSegments: 2,
    steps: 1,
    bevelSize: bevel,
    bevelThickness: bevel,
  });
  geo.translate(0, 0, -depth * 0.5);
  return geo;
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

// ============================================================================
// 1. Monumental Outpost Dawn Ark Beacon Citadel Spire (Height ~13m)
// ============================================================================

export function createArkBeaconMesh(): ArkBeaconRig {
  const group = new THREE.Group();
  group.name = 'ArkBeacon_CitadelSpire';

  const concretePBR = getConcreteDeckPBR();
  const cleanMicro = getCleanArmorMicroMaps(false);
  const wornMicro = getCleanArmorMicroMaps(true);

  const concreteMat = new THREE.MeshStandardMaterial({
    color: '#8f9aa8',
    map: concretePBR.map,
    bumpMap: concretePBR.bumpMap,
    bumpScale: 0.055,
    roughnessMap: concretePBR.roughnessMap,
    roughness: 0.9,
    metalness: 0.1,
  });

  // Clean architectural slate-titanium alloy (aerospace paneled PBR, zero stripes)
  const darkAlloyMat = new THREE.MeshStandardMaterial({
    color: '#2c3748',
    map: wornMicro.albedoDetailMap,
    bumpMap: wornMicro.bumpMap,
    bumpScale: 0.034,
    roughnessMap: wornMicro.roughnessMap,
    roughness: 0.44,
    metalness: 0.82,
    envMapIntensity: 1.25,
  });

  // Clean architectural satin pearl-titanium cladding
  const whiteArkMat = new THREE.MeshStandardMaterial({
    color: '#dce4ee',
    map: cleanMicro.albedoDetailMap,
    bumpMap: cleanMicro.bumpMap,
    bumpScale: 0.028,
    roughnessMap: cleanMicro.roughnessMap,
    roughness: 0.38,
    metalness: 0.56,
    envMapIntensity: 1.22,
  });

  const brassTurbineMat = new THREE.MeshStandardMaterial({
    color: '#dca858',
    bumpMap: cleanMicro.bumpMap,
    bumpScale: 0.024,
    roughnessMap: cleanMicro.roughnessMap,
    roughness: 0.3,
    metalness: 0.88,
    envMapIntensity: 1.35,
  });

  const titaniumTrimMat = new THREE.MeshStandardMaterial({
    color: '#5a6b80',
    map: cleanMicro.albedoDetailMap,
    bumpMap: cleanMicro.bumpMap,
    bumpScale: 0.026,
    roughnessMap: cleanMicro.roughnessMap,
    roughness: 0.36,
    metalness: 0.86,
    envMapIntensity: 1.28,
  });

  const containmentGlassMat = new THREE.MeshPhysicalMaterial({
    color: '#bae6fd',
    emissive: '#0c4a6e',
    emissiveIntensity: 0.35,
    roughness: 0.08,
    metalness: 0.12,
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
    emissiveIntensity: 1.95,
    roughness: 0.14,
    metalness: 0.15,
  });

  const crownAccentMat = new THREE.MeshStandardMaterial({
    color: '#e0f2fe',
    emissive: '#22d3ee',
    emissiveIntensity: 2.15,
    roughness: 0.12,
    metalness: 0.2,
  });

  // Grounded dark contact shadow under citadel plinth
  const beaconContactShadow = createContactShadowDisc(5.35, 0.58);
  group.add(beaconContactShadow);

  // --------------------------------------------------------------------------
  // A. Stepped Reinforced Octagonal Concrete + Slate-Titanium Foundation
  // --------------------------------------------------------------------------
  const foundationTier1 = new THREE.Mesh(
    new THREE.CylinderGeometry(4.05, 4.5, 0.72, 8),
    concreteMat
  );
  foundationTier1.position.y = 0.36;
  group.add(foundationTier1);

  const foundationTrimRing = new THREE.Mesh(
    new THREE.CylinderGeometry(3.86, 4.04, 0.24, 8),
    darkAlloyMat
  );
  foundationTrimRing.position.y = 0.84;
  group.add(foundationTrimRing);

  const foundationTier2 = new THREE.Mesh(
    new THREE.CylinderGeometry(3.06, 3.56, 0.68, 8),
    darkAlloyMat
  );
  foundationTier2.position.y = 1.28;
  group.add(foundationTier2);

  const foundationBrassRing = new THREE.Mesh(
    new THREE.CylinderGeometry(2.82, 2.94, 0.14, 8),
    brassTurbineMat
  );
  foundationBrassRing.position.y = 1.66;
  group.add(foundationBrassRing);

  const foundationTier3 = new THREE.Mesh(
    new THREE.CylinderGeometry(2.26, 2.74, 0.74, 8),
    whiteArkMat
  );
  foundationTier3.position.y = 2.02;
  group.add(foundationTier3);

  // 8 lathed bolted anchor lugs around concrete apron
  const anchorLugGeo = createLathedComponent(
    [
      [0.0, 0.0],
      [0.36, 0.0],
      [0.33, 0.24],
      [0.24, 0.42],
      [0.27, 0.5],
      [0.18, 0.56],
      [0.0, 0.56],
    ],
    8
  );
  for (let i = 0; i < 8; i++) {
    const angle = (i / 8) * Math.PI * 2 + Math.PI / 8;
    const lug = new THREE.Mesh(anchorLugGeo, titaniumTrimMat);
    lug.position.set(Math.cos(angle) * 4.06, 0.14, Math.sin(angle) * 4.06);
    group.add(lug);
  }

  // 4 recessed glowing cyan power conduit channels radiating out along the base
  const conduitRailGeo = createBeveledPlate(
    [
      [-0.12, 0],
      [0.12, 0],
      [0.09, 0.36],
      [-0.09, 0.36],
    ],
    2.62,
    0.024,
    0.024
  );
  const conduitBarGeo = createBeveledBox(0.3, 0.13, 2.6, 0.02);
  const terminalPodGeo = createLathedComponent(
    [
      [0.0, 0.0],
      [0.48, 0.0],
      [0.45, 0.22],
      [0.36, 0.54],
      [0.28, 0.64],
      [0.0, 0.64],
    ],
    8
  );
  const terminalCapGeo = createLathedComponent(
    [
      [0.0, 0.0],
      [0.26, 0.0],
      [0.22, 0.14],
      [0.12, 0.2],
      [0.0, 0.2],
    ],
    8
  );

  for (let i = 0; i < 4; i++) {
    const angle = (i / 4) * Math.PI * 2;
    const channelGroup = new THREE.Group();
    channelGroup.rotation.y = angle;

    for (const side of [-0.36, 0.36]) {
      const rail = new THREE.Mesh(conduitRailGeo, darkAlloyMat);
      rail.position.set(side, 0.54, 2.85);
      rail.rotation.x = 0.22;
      channelGroup.add(rail);
    }

    const glowBar = new THREE.Mesh(conduitBarGeo, conduitGlowMat);
    glowBar.position.set(0, 0.62, 2.85);
    glowBar.rotation.x = 0.22;
    channelGroup.add(glowBar);

    const terminalPod = new THREE.Mesh(terminalPodGeo, darkAlloyMat);
    terminalPod.position.set(0, 0.06, 4.18);
    channelGroup.add(terminalPod);

    const terminalCap = new THREE.Mesh(terminalCapGeo, conduitGlowMat);
    terminalCap.position.set(0, 0.66, 4.18);
    channelGroup.add(terminalCap);

    group.add(channelGroup);
  }

  // --------------------------------------------------------------------------
  // B. Central Containment Column, Counter-Rotating Turbines & Plasma Core
  // --------------------------------------------------------------------------
  const emitterGeo = createLathedComponent(
    [
      [0.0, 0.0],
      [1.86, 0.0],
      [1.7, 0.42],
      [1.28, 0.78],
      [1.4, 1.04],
      [1.06, 1.18],
      [0.76, 0.96],
    ],
    16
  );
  const lowerEmitter = new THREE.Mesh(emitterGeo, darkAlloyMat);
  lowerEmitter.position.y = 2.28;
  group.add(lowerEmitter);

  const upperCollector = new THREE.Mesh(emitterGeo, darkAlloyMat);
  upperCollector.position.y = 10.35;
  upperCollector.rotation.x = Math.PI;
  group.add(upperCollector);

  const containmentGlass = new THREE.Mesh(
    new THREE.CylinderGeometry(1.16, 1.24, 6.25, 24, 1, true),
    containmentGlassMat
  );
  containmentGlass.position.y = 6.32;
  group.add(containmentGlass);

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

  // Counter-rotating brass/titanium turbine rings with beveled turbine blades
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

    const bladeGeo = createBeveledPlate(
      [
        [-0.055, -0.11],
        [0.055, -0.09],
        [0.04, 0.12],
        [-0.04, 0.1],
      ],
      radius * 0.42,
      0.012,
      0.012
    );
    for (let i = 0; i < bladeCount; i++) {
      const a = (i / bladeCount) * Math.PI * 2;
      const blade = new THREE.Mesh(bladeGeo, brassTurbineMat);
      blade.position.set(
        Math.sin(a) * radius * 0.78,
        0,
        Math.cos(a) * radius * 0.78
      );
      blade.rotation.y = a;
      blade.rotation.z = 0.44;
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

  // Blazing Plasma Star Core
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
  // C. 4 Sweeping Curved Armored Buttress Pylons (Beveled Titanium & Brass Ribs)
  // --------------------------------------------------------------------------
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
    curveSegments: 10,
    steps: 1,
    bevelSize: 0.08,
    bevelThickness: 0.08,
  });
  buttressGeo.translate(0, 0, -0.31);
  buttressGeo.rotateY(-Math.PI / 2);

  const splineCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 1.75, 2.25),
    new THREE.Vector3(0, 4.6, 1.88),
    new THREE.Vector3(0, 7.6, 1.65),
    new THREE.Vector3(0, 10.65, 2.02),
  ]);
  const conduitTubeGeo = new THREE.TubeGeometry(splineCurve, 18, 0.095, 6, false);

  const kneeClampGeo = createBeveledPlate(
    [
      [-0.5, 0],
      [0.5, 0],
      [0.42, 1.75],
      [-0.42, 1.75],
    ],
    1.15,
    0.05,
    0.05
  );
  const shoulderRibGeo = createBeveledPlate(
    [
      [-0.26, -0.85],
      [0.26, -0.85],
      [0.18, 0.88],
      [-0.18, 0.88],
    ],
    0.52,
    0.04,
    0.04
  );
  const antennaMastGeo = createLathedComponent(
    [
      [0.0, 0.0],
      [0.12, 0.0],
      [0.08, 0.35],
      [0.09, 0.5],
      [0.05, 1.35],
      [0.035, 1.65],
      [0.0, 1.65],
    ],
    8
  );

  for (let i = 0; i < 4; i++) {
    const angle = (i / 4) * Math.PI * 2 + Math.PI / 4;
    const pylonGroup = new THREE.Group();
    pylonGroup.rotation.y = angle;

    const mainFin = new THREE.Mesh(buttressGeo, whiteArkMat);
    pylonGroup.add(mainFin);

    const kneeClamp = new THREE.Mesh(kneeClampGeo, darkAlloyMat);
    kneeClamp.position.set(0, 1.35, 2.85);
    kneeClamp.rotation.x = -0.26;
    pylonGroup.add(kneeClamp);

    // Architectural brass collar rib on knee clamp
    const brassCollar = new THREE.Mesh(
      createBeveledBox(1.06, 0.22, 1.2, 0.03),
      brassTurbineMat
    );
    brassCollar.position.set(0, 2.15, 2.66);
    brassCollar.rotation.x = -0.26;
    pylonGroup.add(brassCollar);

    const shoulderPlate = new THREE.Mesh(shoulderRibGeo, darkAlloyMat);
    shoulderPlate.position.set(0, 8.95, 2.02);
    shoulderPlate.rotation.x = 0.24;
    pylonGroup.add(shoulderPlate);

    const energySpine = new THREE.Mesh(conduitTubeGeo, conduitGlowMat);
    pylonGroup.add(energySpine);

    const antenna = new THREE.Mesh(antennaMastGeo, titaniumTrimMat);
    antenna.position.set(0, 11.35, 2.14);
    antenna.rotation.x = 0.08;
    pylonGroup.add(antenna);

    const antennaTip = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.18, 0),
      crownAccentMat
    );
    antennaTip.position.set(0, 13.06, 2.28);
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

  // Gimbal Gyro Ring 1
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

  const gyroNodeGeo = createBeveledBox(0.24, 0.34, 0.22, 0.03);
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2;
    const node = new THREE.Mesh(gyroNodeGeo, whiteArkMat);
    node.position.set(Math.cos(a) * 2.38, Math.sin(a) * 2.38, 0);
    node.rotation.z = a;
    gyroRing1.add(node);
  }

  // Gimbal Gyro Ring 2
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
  // E. Volumetric GLSL Skybeam
  // --------------------------------------------------------------------------
  const beamMat = createVolumetricBeamMaterial('#38bdf8', 0.34);
  const beamGeo = new THREE.CylinderGeometry(0.72, 1.38, 62, 24, 1, true);
  const beamMesh = new THREE.Mesh(beamGeo, beamMat);
  beamMesh.position.y = 35.0;
  beamMesh.renderOrder = 4;
  group.add(beamMesh);

  const innerBeamMat = createVolumetricBeamMaterial('#bae6fd', 0.24);
  const innerBeamGeo = new THREE.CylinderGeometry(0.24, 0.48, 54, 16, 1, true);
  const innerBeamMesh = new THREE.Mesh(innerBeamGeo, innerBeamMat);
  innerBeamMesh.position.y = 32.0;
  innerBeamMesh.renderOrder = 5;
  group.add(innerBeamMesh);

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
  beaconContactShadow.castShadow = false;
  beaconContactShadow.receiveShadow = false;
  containmentGlass.castShadow = false;
  beamMesh.castShadow = false;
  beamMesh.receiveShadow = false;
  innerBeamMesh.castShadow = false;
  innerBeamMesh.receiveShadow = false;
  pulseRing.castShadow = false;
  pulseRing.receiveShadow = false;

  mergeStaticMeshesInGroup(group, {
    skip: [
      beaconContactShadow,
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

    const turbineSpeed = 1.45 + surge * 2.8 + clampedNight * 0.45;
    turbineLower.rotation.y += dt * turbineSpeed;
    turbineUpper.rotation.y -= dt * turbineSpeed * 1.15;

    coreGroup.position.y = 6.32 + Math.sin(time * 2.1) * 0.26;
    coreStar.rotation.y = time * (0.95 + surge * 1.4);
    coreStar.rotation.x = Math.sin(time * 1.2) * 0.16;
    const coreScale = 1 + Math.sin(time * 3.4) * 0.055 + pulseTimer * 0.22;
    coreStar.scale.set(0.96 * coreScale, 1.38 * coreScale, 0.96 * coreScale);
    coreCageGroup.rotation.y = -time * (1.35 + surge * 1.8);
    coreCageGroup.rotation.z = Math.sin(time * 1.6) * 0.14;

    energyCoreMat.uniforms.uTime.value = time;
    coreLightTone.copy(currentTone).lerp(WHITE_COLOR, 0.65);
    coreEdgeTone.copy(currentTone).multiplyScalar(0.75);
    energyCoreMat.uniforms.uCoreColor.value.copy(coreLightTone);
    energyCoreMat.uniforms.uEdgeColor.value.copy(coreEdgeTone);
    energyCoreMat.uniforms.uIntensity.value =
      (1.75 + clampedNight * 0.65 + surge * 0.9) * lowHpFlicker;

    gyroRing1.rotation.x = 0.52 + Math.sin(time * 0.9) * 0.22;
    gyroRing1.rotation.y = time * (0.95 + surge * 1.6);
    gyroRing1.rotation.z = time * 0.65;

    gyroRing2.rotation.x = -0.44 + Math.cos(time * 0.75) * 0.2;
    gyroRing2.rotation.y = -time * (0.72 + surge * 1.2);
    gyroRing2.rotation.z = -time * 0.48;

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
// 2. Dynamic Live-Morphing AAA Hard-Surface 3D Mech System
//    (4 Iconic Mechs x 20 Gear Pieces x 4 Evolution Tiers + Star Forging)
// ============================================================================

interface MechVisualSpec {
  id: MechId;
  bodyScale: number;
  armorAlbedoHex: string;
  secondaryPlateHex: string;
  armorWorn: boolean;
  armorRoughness: number;
  armorMetalness: number;
  innerFrameHex: string;
  hydraulicSteelHex: string;
  accentHex: string;
  accentEmissiveHex: string;
  accentMetalness: number;
  accentRoughness: number;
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
  shadowRadius: number;
}

const MECH_VISUAL_SPECS: Record<MechId, MechVisualSpec> = {
  echo7: {
    id: 'echo7',
    bodyScale: 1.34,
    armorAlbedoHex: '#e2e9f2', // Crisp tactical ceramic-white
    secondaryPlateHex: '#4b5c73', // Slate-titanium tactical harness
    armorWorn: false,
    armorRoughness: 0.3,
    armorMetalness: 0.6,
    innerFrameHex: '#1c2331',
    hydraulicSteelHex: '#526075',
    accentHex: '#f59e0b',
    accentEmissiveHex: '#92400e',
    accentMetalness: 0.64,
    accentRoughness: 0.28,
    glowHex: '#38bdf8',
    glowColorHex: '#cffafe',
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
    shadowRadius: 1.08,
  },
  titan_x: {
    id: 'titan_x',
    bodyScale: 1.38,
    armorAlbedoHex: '#303b4d', // Heavy obsidian-gunmetal juggernaut
    secondaryPlateHex: '#1f2735', // Deep battleship steel
    armorWorn: true,
    armorRoughness: 0.36,
    armorMetalness: 0.74,
    innerFrameHex: '#161b26',
    hydraulicSteelHex: '#64748b',
    accentHex: '#dc2626', // Crimson reactive armor
    accentEmissiveHex: '#7f1d1d',
    accentMetalness: 0.66,
    accentRoughness: 0.32,
    glowHex: '#f97316',
    glowColorHex: '#ffedd5',
    visorHex: '#ff4d2e', // Crimson-amber fortress T-slit optic
    visorColorHex: '#ffd7c2',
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
    shadowRadius: 1.28,
  },
  valkyrie_9: {
    id: 'valkyrie_9',
    bodyScale: 1.34,
    armorAlbedoHex: '#25214a', // Satin carbon-indigo stealth interceptor
    secondaryPlateHex: '#181633', // Deep carbon weave
    armorWorn: false,
    armorRoughness: 0.28,
    armorMetalness: 0.72,
    innerFrameHex: '#141726',
    hydraulicSteelHex: '#4f5578',
    accentHex: '#a855f7', // Amethyst metallic trim
    accentEmissiveHex: '#581c87',
    accentMetalness: 0.72,
    accentRoughness: 0.24,
    glowHex: '#c084fc', // Neon violet-plasma edge
    glowColorHex: '#f3e8ff',
    visorHex: '#d946ef', // Predatory neon violet optics
    visorColorHex: '#fae8ff',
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
    shadowRadius: 1.0,
  },
  solaris_0: {
    id: 'solaris_0',
    bodyScale: 1.36,
    armorAlbedoHex: '#f2f4f8', // Regal clean ivory-ceramic (ZERO stripes!)
    secondaryPlateHex: '#cfd7e3', // Satin pearl-titanium trim
    armorWorn: false,
    armorRoughness: 0.28,
    armorMetalness: 0.58,
    innerFrameHex: '#1c2331',
    hydraulicSteelHex: '#626f84',
    accentHex: '#e6b64c', // Burnished brushed solar-gold
    accentEmissiveHex: '#78350f',
    accentMetalness: 0.9,
    accentRoughness: 0.22,
    glowHex: '#38bdf8',
    glowColorHex: '#e0f2fe',
    visorHex: '#facc15', // Radiant golden commander optics
    visorColorHex: '#fef9c3',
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
    shadowRadius: 1.1,
  },
};

/**
 * Safely disposes all BufferGeometries and Materials inside a container without
 * ever disposing shared cached CanvasTextures.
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

interface MechMaterialPalette {
  heroArmorMat: THREE.MeshStandardMaterial;
  secondaryArmorMat: THREE.MeshStandardMaterial;
  innerFrameMat: THREE.MeshStandardMaterial;
  hydraulicSteelMat: THREE.MeshStandardMaterial;
  accentMat: THREE.MeshStandardMaterial;
  weaponMetalMat: THREE.MeshStandardMaterial;
  visorGlassMat: THREE.MeshStandardMaterial;
  opticLensCoatMat: THREE.MeshPhysicalMaterial;
  glowMat: THREE.MeshStandardMaterial;
  visorMat: THREE.MeshStandardMaterial;
  outerFlameMat: THREE.MeshBasicMaterial;
  innerFlameMat: THREE.MeshBasicMaterial;
}

function createMechMaterials(
  spec: MechVisualSpec,
  flashables: FlashableMatEntry[]
): MechMaterialPalette {
  const armorMicro = getCleanArmorMicroMaps(spec.armorWorn);
  const frameMicro = getCleanArmorMicroMaps(true);

  const heroArmorMat = registerFlashable(
    flashables,
    new THREE.MeshStandardMaterial({
      color: spec.armorAlbedoHex,
      map: armorMicro.albedoDetailMap,
      bumpMap: armorMicro.bumpMap,
      bumpScale: 0.032,
      roughnessMap: armorMicro.roughnessMap,
      roughness: Math.min(0.52, spec.armorRoughness * 1.24),
      metalness: spec.armorMetalness,
      envMapIntensity: 1.32,
    })
  );

  const secondaryArmorMat = registerFlashable(
    flashables,
    new THREE.MeshStandardMaterial({
      color: spec.secondaryPlateHex,
      map: armorMicro.albedoDetailMap,
      bumpMap: armorMicro.bumpMap,
      bumpScale: 0.036,
      roughnessMap: armorMicro.roughnessMap,
      roughness: Math.min(0.56, (spec.armorRoughness + 0.06) * 1.22),
      metalness: Math.min(0.86, spec.armorMetalness + 0.1),
      envMapIntensity: 1.28,
    })
  );

  const innerFrameMat = registerFlashable(
    flashables,
    new THREE.MeshStandardMaterial({
      color: spec.innerFrameHex,
      map: frameMicro.albedoDetailMap,
      bumpMap: frameMicro.bumpMap,
      bumpScale: 0.038,
      roughnessMap: frameMicro.roughnessMap,
      roughness: 0.42,
      metalness: 0.88,
      envMapIntensity: 1.3,
    })
  );

  const hydraulicSteelMat = registerFlashable(
    flashables,
    new THREE.MeshStandardMaterial({
      color: spec.hydraulicSteelHex,
      roughness: 0.2,
      metalness: 0.94,
      envMapIntensity: 1.4,
    })
  );

  const accentMat = registerFlashable(
    flashables,
    new THREE.MeshStandardMaterial({
      color: spec.accentHex,
      emissive: spec.accentEmissiveHex,
      emissiveIntensity: 0.2,
      bumpMap: armorMicro.bumpMap,
      bumpScale: 0.026,
      roughnessMap: armorMicro.roughnessMap,
      roughness: Math.min(0.46, spec.accentRoughness * 1.2),
      metalness: spec.accentMetalness,
      envMapIntensity: 1.38,
    })
  );

  const weaponMetalMat = registerFlashable(
    flashables,
    new THREE.MeshStandardMaterial({
      color: '#252f40',
      map: frameMicro.albedoDetailMap,
      bumpMap: frameMicro.bumpMap,
      bumpScale: 0.032,
      roughnessMap: frameMicro.roughnessMap,
      roughness: 0.36,
      metalness: 0.88,
      envMapIntensity: 1.32,
    })
  );

  const visorGlassMat = registerFlashable(
    flashables,
    new THREE.MeshStandardMaterial({
      color: '#050a14',
      emissive: '#040914',
      emissiveIntensity: 0.22,
      roughness: 0.05,
      metalness: 0.52,
      envMapIntensity: 1.85,
    })
  );

  // Studio-grade clearcoat specular crystal lens overlay for recessed visors & chest reactors
  const opticLensCoatMat = new THREE.MeshPhysicalMaterial({
    color: spec.visorColorHex,
    emissive: spec.visorHex,
    emissiveIntensity: 0.1,
    roughness: 0.035,
    metalness: 0.08,
    transparent: true,
    opacity: 0.3,
    clearcoat: 1.0,
    clearcoatRoughness: 0.025,
    reflectivity: 1.0,
    envMapIntensity: 2.35,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
  });

  const glowMat = registerFlashable(
    flashables,
    new THREE.MeshStandardMaterial({
      color: spec.glowColorHex,
      emissive: spec.glowHex,
      emissiveIntensity: 2.25,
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
    secondaryArmorMat,
    innerFrameMat,
    hydraulicSteelMat,
    accentMat,
    weaponMetalMat,
    visorGlassMat,
    opticLensCoatMat,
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
  // A. Grounded Contact Shadow Disc + Illuminated 3D Mech-Bay Turntable Ring
  //    & Tactical Halo, Shield Collar & Aim Chevron
  // --------------------------------------------------------------------------
  const contactShadowDisc = createContactShadowDisc(1.1, 0.82);
  group.add(contactShadowDisc);

  // Illuminated 3D Holographic Mech-Bay Turntable Platform (cleanly frames the
  // mech outside its split-toe boots; prominent in Armory Showcase, sleek in combat)
  const turntableGroup = new THREE.Group();
  turntableGroup.name = 'MechBayTurntable';
  group.add(turntableGroup);

  // 1. Chamfered aerospace calibration disc with 360° radial degree ticks
  const turntableCalibGeo = new THREE.PlaneGeometry(2.96, 2.96);
  turntableCalibGeo.rotateX(-Math.PI / 2);
  const turntableCalibMat = new THREE.MeshBasicMaterial({
    map: getTurntableCalibrationTexture(),
    color: '#38bdf8',
    transparent: true,
    opacity: 0.72,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const turntableCalibDisc = new THREE.Mesh(turntableCalibGeo, turntableCalibMat);
  turntableCalibDisc.position.y = 0.048;
  turntableCalibDisc.renderOrder = 2;
  turntableGroup.add(turntableCalibDisc);

  // 2. Outer counter-spinning chamfered 3D holographic energy arc ring (merged to 1 draw call)
  const turntableOuterArcGroup = new THREE.Group();
  turntableOuterArcGroup.position.y = 0.068;
  const turntableOuterMat = new THREE.MeshBasicMaterial({
    color: '#38bdf8',
    transparent: true,
    opacity: 0.52,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const outerArcSegGeo = createSegmentedHaloArc(1.26, 1.345, -0.42, 0.42, 0.022, 0.005, 8);
  const outerTabGeo = createBeveledPlate(
    [
      [-0.032, -0.055],
      [0.032, -0.055],
      [0.052, 0.055],
      [-0.052, 0.055],
    ],
    0.024,
    0.004,
    0.004
  );
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
    const arcMesh = new THREE.Mesh(outerArcSegGeo, turntableOuterMat);
    arcMesh.rotation.x = -Math.PI / 2;
    arcMesh.rotation.z = a;
    turntableOuterArcGroup.add(arcMesh);

    const tabAngle = (i / 4) * Math.PI * 2;
    const tabMesh = new THREE.Mesh(outerTabGeo, turntableOuterMat);
    tabMesh.rotation.x = -Math.PI / 2;
    tabMesh.rotation.z = -tabAngle - Math.PI / 2;
    tabMesh.position.set(Math.cos(tabAngle) * 1.375, 0, Math.sin(tabAngle) * 1.375);
    turntableOuterArcGroup.add(tabMesh);
  }
  mergeStaticMeshesInGroup(turntableOuterArcGroup);
  turntableOuterArcGroup.traverse((c) => {
    if (c instanceof THREE.Mesh) c.renderOrder = 3;
  });
  turntableGroup.add(turntableOuterArcGroup);

  // 3. Inner counter-spinning segmented 3D telemetry energy arcs (merged to 1 draw call)
  const turntableInnerArcGroup = new THREE.Group();
  turntableInnerArcGroup.position.y = 0.058;
  const turntableInnerMat = new THREE.MeshBasicMaterial({
    color: '#7dd3fc',
    transparent: true,
    opacity: 0.46,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const innerArcSegGeo = createSegmentedHaloArc(0.955, 1.005, -0.26, 0.26, 0.015, 0.003, 6);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const arcMesh = new THREE.Mesh(innerArcSegGeo, turntableInnerMat);
    arcMesh.rotation.x = -Math.PI / 2;
    arcMesh.rotation.z = a;
    turntableInnerArcGroup.add(arcMesh);
  }
  mergeStaticMeshesInGroup(turntableInnerArcGroup);
  turntableInnerArcGroup.traverse((c) => {
    if (c instanceof THREE.Mesh) c.renderOrder = 3;
  });
  turntableGroup.add(turntableInnerArcGroup);

  // 4. Subtle upward volumetric floor-light glow cone framing the mech bay
  const turntableConeGeo = new THREE.CylinderGeometry(1.44, 1.24, 1.55, 36, 1, true);
  turntableConeGeo.translate(0, 0.775, 0);
  const turntableConeMat = createTurntableFloorConeMaterial('#38bdf8', '#7dd3fc');
  const turntableLightCone = new THREE.Mesh(turntableConeGeo, turntableConeMat);
  turntableLightCone.position.y = 0.055;
  turntableLightCone.renderOrder = 3;
  turntableGroup.add(turntableLightCone);

  disableShadowsOnTree(turntableGroup);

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

  const worldEvoAnchor = new THREE.Group();
  worldEvoAnchor.name = 'WorldEvolutionAnchor';
  group.add(worldEvoAnchor);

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
  // Dynamic State & Live Animation Handles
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
  let solarisBaseHaloArc: THREE.Group | null = null;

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
  // Helper: Sync Core & Recessed Visor Optics Intensity With Evolution Tier
  // --------------------------------------------------------------------------
  const syncCoreGlowBoost = (): void => {
    const boost = currentEvolutionTier * 0.45;
    if (activeGlowMat) {
      const targetIntensity = 2.25 + boost;
      activeGlowMat.emissiveIntensity = targetIntensity + currentHitFlash * 1.85;
      const entry = baseFlashables.find((e) => e.mat === activeGlowMat);
      if (entry) entry.baseEmissiveIntensity = targetIntensity;
    }
    if (activeVisorMat) {
      const targetIntensity = 2.25 + boost * 0.35;
      activeVisorMat.emissiveIntensity = targetIntensity + currentHitFlash * 1.45;
      const entry = baseFlashables.find((e) => e.mat === activeVisorMat);
      if (entry) entry.baseEmissiveIntensity = targetIntensity;
    }
  };

  // --------------------------------------------------------------------------
  // 1. Rebuild Base AAA Hard-Surface Mech Chassis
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
    solarisBaseHaloArc = null;

    const spec = MECH_VISUAL_SPECS[mechId];
    activeSpec = spec;
    group.name = `Survivor_${mechId}`;

    bodyRoot.scale.setScalar(spec.bodyScale);
    leftLegPivot.position.set(-spec.legX, 0.8, 0);
    rightLegPivot.position.set(spec.legX, 0.8, 0);
    jetpack.position.set(0, 0.44, spec.packZ);
    weaponPivot.position.set(spec.weaponX, 0.42, 0.14);

    // Scale grounded contact shadow disc & holographic turntable platform to mech stance
    const shadowScale = spec.shadowRadius / 1.1;
    contactShadowDisc.scale.set(shadowScale, shadowScale, 1);
    const turntableScale = 0.94 + (spec.shadowRadius - 1.0) * 0.42;
    turntableGroup.scale.set(turntableScale, 1, turntableScale);

    // Update turntable bay illumination, ground reticle, chevron, and shield healthy color
    turntableCalibMat.color.set(spec.reticleHex);
    turntableOuterMat.color.set(spec.reticleHex);
    turntableInnerMat.color.set(spec.chevronHex);
    turntableConeMat.uniforms.uColor.value.set(spec.reticleHex);
    turntableConeMat.uniforms.uAccentColor.value.set(spec.chevronHex);

    groundReticleMat.uniforms.uColor.value.set(spec.reticleHex);
    groundReticleMat.uniforms.uAccentColor.value.set(spec.chevronHex);
    chevronMat.color.set(spec.chevronHex);
    shieldHealthyColor.set(spec.shieldHealthyHex);
    setShieldRatio(currentShieldRatio);

    const mats = createMechMaterials(spec, baseFlashables);
    const {
      heroArmorMat,
      secondaryArmorMat,
      innerFrameMat,
      hydraulicSteelMat,
      accentMat,
      weaponMetalMat,
      visorGlassMat,
      opticLensCoatMat,
      glowMat,
      visorMat,
      outerFlameMat,
      innerFlameMat,
    } = mats;

    const glassLensMeshes: THREE.Mesh[] = [];
    const registerGlassLens = (mesh: THREE.Mesh): THREE.Mesh => {
      mesh.renderOrder = 2;
      glassLensMeshes.push(mesh);
      return mesh;
    };

    activeOuterFlameMat = outerFlameMat;
    activeInnerFlameMat = innerFlameMat;
    activeGlowMat = glowMat;
    activeVisorMat = visorMat;

    const isTitan = mechId === 'titan_x';
    const isValkyrie = mechId === 'valkyrie_9';
    const isSolaris = mechId === 'solaris_0';

    const solarisSunGlowMat = isSolaris
      ? registerFlashable(
          baseFlashables,
          new THREE.MeshStandardMaterial({
            color: '#fef9c3',
            emissive: '#facc15',
            emissiveIntensity: 2.15,
            roughness: 0.12,
            metalness: 0.2,
          })
        )
      : glowMat;

    // ========================================================================
    // A. PELVIS INNER FRAME & ARTICULATED BEVELED WAIST TASSETS
    // ========================================================================
    const pelvisWidth = isTitan ? 1.2 : isValkyrie ? 0.88 : 1.0;

    // Dark gunmetal contoured pelvis swivel & core block
    const pelvisCore = new THREE.Mesh(
      createLathedComponent(
        [
          [0.0, 0.0],
          [0.21 * pelvisWidth, 0.0],
          [0.26 * pelvisWidth, 0.09],
          [0.29 * pelvisWidth, 0.19],
          [0.25 * pelvisWidth, 0.25],
          [0.0, 0.25],
        ],
        12
      ),
      innerFrameMat
    );
    pelvisCore.position.y = 0.72;
    pelvisMeshAnchor.add(pelvisCore);

    // Beveled armored waist belt collar
    const waistCollar = new THREE.Mesh(
      createLathedComponent(
        [
          [0.24 * pelvisWidth, 0.0],
          [0.31 * pelvisWidth, 0.02],
          [0.32 * pelvisWidth, 0.09],
          [0.28 * pelvisWidth, 0.12],
          [0.22 * pelvisWidth, 0.12],
        ],
        12
      ),
      secondaryArmorMat
    );
    waistCollar.position.y = 0.87;
    pelvisMeshAnchor.add(waistCollar);

    // Front chamfered armored codpiece
    const codPiece = new THREE.Mesh(
      createBeveledPlate(
        [
          [-0.09 * pelvisWidth, -0.17],
          [0.09 * pelvisWidth, -0.17],
          [0.14 * pelvisWidth, 0.02],
          [0.11 * pelvisWidth, 0.09],
          [-0.11 * pelvisWidth, 0.09],
          [-0.14 * pelvisWidth, 0.02],
        ],
        isTitan ? 0.14 : 0.09,
        0.018,
        0.018
      ),
      heroArmorMat
    );
    codPiece.position.set(0, 0.84, 0.24 * pelvisWidth);
    codPiece.rotation.x = -0.14;
    pelvisMeshAnchor.add(codPiece);

    // Recessed glowing waist core buckle
    const beltBezel = new THREE.Mesh(
      createBeveledBox(isTitan ? 0.17 : 0.12, 0.075, 0.05, 0.01),
      innerFrameMat
    );
    beltBezel.position.set(0, 0.91, 0.29 * pelvisWidth);
    pelvisMeshAnchor.add(beltBezel);

    const beltBuckleGlow = new THREE.Mesh(
      createBeveledBox(isTitan ? 0.11 : 0.075, 0.036, 0.045, 0.006),
      isSolaris ? solarisSunGlowMat : glowMat
    );
    beltBuckleGlow.position.set(0, 0.91, 0.305 * pelvisWidth);
    pelvisMeshAnchor.add(beltBuckleGlow);

    // Rear pelvis stabilizer block
    const rearStabilizer = new THREE.Mesh(
      createBeveledPlate(
        [
          [-0.14 * pelvisWidth, -0.1],
          [0.14 * pelvisWidth, -0.1],
          [0.17 * pelvisWidth, 0.08],
          [-0.17 * pelvisWidth, 0.08],
        ],
        0.1,
        0.016,
        0.016
      ),
      secondaryArmorMat
    );
    rearStabilizer.position.set(0, 0.85, -0.23 * pelvisWidth);
    rearStabilizer.rotation.x = 0.15;
    pelvisMeshAnchor.add(rearStabilizer);

    // Mech-specific sculpted side hip tassets
    if (isTitan) {
      const titanSkirtGeo = createBeveledPlate(
        [
          [-0.12, -0.16],
          [0.14, -0.14],
          [0.18, 0.1],
          [-0.1, 0.12],
        ],
        0.1,
        0.02,
        0.02
      );
      const skirtTrimGeo = createBeveledBox(0.18, 0.045, 0.12, 0.008);
      for (const side of [-1, 1]) {
        const skirt = new THREE.Mesh(titanSkirtGeo, heroArmorMat);
        skirt.position.set(side * 0.36, 0.82, 0.02);
        skirt.rotation.y = side * (Math.PI * 0.5);
        skirt.rotation.z = side * 0.16;
        pelvisMeshAnchor.add(skirt);

        const trim = new THREE.Mesh(skirtTrimGeo, accentMat);
        trim.position.set(side * 0.41, 0.84, 0.02);
        trim.rotation.y = side * (Math.PI * 0.5);
        trim.rotation.z = side * 0.16;
        pelvisMeshAnchor.add(trim);
      }
    } else if (isValkyrie) {
      const hipFinGeo = createBeveledPlate(
        [
          [0, -0.06],
          [0.22, -0.16],
          [0.16, 0.08],
          [0, 0.11],
        ],
        0.04,
        0.009,
        0.009
      );
      for (const side of [-1, 1]) {
        const hipFin = new THREE.Mesh(hipFinGeo, heroArmorMat);
        hipFin.position.set(side * 0.25, 0.87, -0.02);
        hipFin.rotation.y = side > 0 ? -0.45 : Math.PI + 0.45;
        pelvisMeshAnchor.add(hipFin);
      }
    } else if (isSolaris) {
      const goldTrimGeo = createBeveledPlate(
        [
          [-0.055, -0.16],
          [0.055, -0.16],
          [0.08, 0.02],
          [-0.08, 0.02],
        ],
        0.032,
        0.008,
        0.008
      );
      const frontGoldTrim = new THREE.Mesh(goldTrimGeo, accentMat);
      frontGoldTrim.position.set(0, 0.82, 0.285);
      frontGoldTrim.rotation.x = -0.14;
      pelvisMeshAnchor.add(frontGoldTrim);

      const tassetGeo = createBeveledPlate(
        [
          [-0.08, -0.18],
          [0.09, -0.14],
          [0.11, 0.08],
          [-0.07, 0.1],
        ],
        0.06,
        0.014,
        0.014
      );
      const tassetGoldBorderGeo = createBeveledPlate(
        [
          [-0.06, -0.16],
          [0.07, -0.13],
          [0.085, 0.06],
          [-0.05, 0.08],
        ],
        0.072,
        0.008,
        0.008
      );
      for (const side of [-1, 1]) {
        const tassetGroup = new THREE.Group();
        tassetGroup.position.set(side * 0.29, 0.83, 0.02);
        tassetGroup.rotation.z = side * 0.22;
        tassetGroup.rotation.y = side * (Math.PI * 0.5);
        pelvisMeshAnchor.add(tassetGroup);

        tassetGroup.add(new THREE.Mesh(tassetGeo, heroArmorMat));
        const border = new THREE.Mesh(tassetGoldBorderGeo, accentMat);
        border.position.z = 0.005;
        tassetGroup.add(border);
      }
    } else {
      // ECHO-7 tactical sculpted thigh-holster pouches
      const pouchGeo = createBeveledPlate(
        [
          [-0.07, -0.08],
          [0.07, -0.08],
          [0.085, 0.06],
          [0.04, 0.09],
          [-0.04, 0.09],
          [-0.085, 0.06],
        ],
        0.09,
        0.014,
        0.014
      );
      for (const side of [-1, 1]) {
        const pouch = new THREE.Mesh(pouchGeo, secondaryArmorMat);
        pouch.position.set(side * 0.28, 0.87, 0.08);
        pouch.rotation.y = side * 0.65;
        pelvisMeshAnchor.add(pouch);
      }
    }

    // ========================================================================
    // B. MULTI-PART ARTICULATED LEGS & SPLIT-TOE MECHANICAL FEET
    // ========================================================================
    const legThick = isTitan ? 1.28 : isValkyrie ? 0.88 : 1.0;

    // Shared per-rebuild leg geometries (disposed cleanly once via Set)
    const hipBallGeo = new THREE.SphereGeometry(0.105 * legThick, 12, 10);
    const femurFrameGeo = createLathedComponent(
      [
        [0.065 * legThick, 0.0],
        [0.085 * legThick, 0.06],
        [0.075 * legThick, 0.26],
        [0.095 * legThick, 0.34],
      ],
      10
    );
    const thighArmorGeo = createBeveledPlate(
      [
        [-0.095 * legThick, -0.14],
        [0.095 * legThick, -0.14],
        [0.125 * legThick, 0.08],
        [0.085 * legThick, 0.16],
        [-0.085 * legThick, 0.16],
        [-0.125 * legThick, 0.08],
      ],
      0.19 * legThick,
      0.02,
      0.02
    );
    const thighSidePlateGeo = createBeveledPlate(
      [
        [-0.07 * legThick, -0.11],
        [0.08 * legThick, -0.09],
        [0.1 * legThick, 0.09],
        [-0.06 * legThick, 0.12],
      ],
      0.055 * legThick,
      0.012,
      0.012
    );
    const kneeHingeGeo = new THREE.CylinderGeometry(
      0.082 * legThick,
      0.082 * legThick,
      0.2 * legThick,
      12
    );
    const kneeCapGeo = createLathedComponent(
      [
        [0.0, 0.0],
        [0.062 * legThick, 0.0],
        [0.056 * legThick, 0.024],
        [0.036 * legThick, 0.032],
        [0.0, 0.032],
      ],
      10
    );
    const shinFrameGeo = createLathedComponent(
      [
        [0.062 * legThick, 0.0],
        [0.076 * legThick, 0.08],
        [0.072 * legThick, 0.24],
        [0.088 * legThick, 0.3],
      ],
      10
    );
    // Flared tapered armored shin greave (sculpted beveled shell!)
    const shinGreaveGeo = createBeveledPlate(
      [
        [-0.095 * legThick, -0.15],
        [0.095 * legThick, -0.15],
        [0.12 * legThick, -0.02],
        [0.105 * legThick, 0.14],
        [0.0, 0.18],
        [-0.105 * legThick, 0.14],
        [-0.12 * legThick, -0.02],
      ],
      isTitan ? 0.22 : 0.17 * legThick,
      0.022,
      0.022
    );
    const calfVentGeo = createBeveledPlate(
      [
        [-0.065 * legThick, -0.1],
        [0.065 * legThick, -0.1],
        [0.085 * legThick, 0.08],
        [-0.085 * legThick, 0.08],
      ],
      0.08 * legThick,
      0.014,
      0.014
    );
    const pistonRodGeo = new THREE.CylinderGeometry(0.022 * legThick, 0.022 * legThick, 0.26, 8);
    const pistonSleeveGeo = new THREE.CylinderGeometry(0.034 * legThick, 0.034 * legThick, 0.14, 8);
    const ankleJointGeo = new THREE.SphereGeometry(0.072 * legThick, 10, 8);

    // Split-toe mechanical foot components (bottom sits cleanly at local y = -0.80)
    const bootW = isTitan ? 0.13 : isValkyrie ? 0.082 : 0.098;
    const footSoleCoreGeo = createBeveledPlate(
      [
        [-bootW * 0.72, -0.13],
        [bootW * 0.72, -0.13],
        [bootW * 0.85, 0.09],
        [-bootW * 0.85, 0.09],
      ],
      0.08,
      0.014,
      0.014
    );
    const splitToeGeo = createBeveledPlate(
      [
        [-bootW * 0.36, -0.02],
        [bootW * 0.36, -0.02],
        [bootW * 0.28, isValkyrie ? 0.19 : 0.15],
        [-bootW * 0.22, isValkyrie ? 0.19 : 0.15],
      ],
      0.078,
      0.013,
      0.013
    );
    const instepArmorGeo = createBeveledPlate(
      [
        [-bootW * 0.78, -0.06],
        [bootW * 0.78, -0.06],
        [bootW * 0.54, 0.11],
        [-bootW * 0.54, 0.11],
      ],
      0.065,
      0.014,
      0.014
    );
    const heelSpurGeo = createBeveledPlate(
      [
        [-bootW * 0.48, -0.07],
        [bootW * 0.48, -0.07],
        [bootW * 0.38, 0.04],
        [-bootW * 0.38, 0.04],
      ],
      0.072,
      0.012,
      0.012
    );

    // Knee guard geometry customized per Mech
    const titanKneeGeo = createBeveledPlate(
      [
        [-0.11, -0.12],
        [0.11, -0.12],
        [0.14, 0.06],
        [0.0, 0.17],
        [-0.14, 0.06],
      ],
      0.085,
      0.02,
      0.02
    );
    const valkKneeGeo = createBeveledPlate(
      [
        [-0.065, -0.08],
        [0.065, -0.08],
        [0.085, 0.04],
        [0.0, 0.2],
        [-0.085, 0.04],
      ],
      0.055,
      0.012,
      0.012
    );
    const solarisKneeGeo = createBeveledPlate(
      [
        [-0.078, -0.1],
        [0.078, -0.1],
        [0.098, 0.03],
        [0.0, 0.15],
        [-0.098, 0.03],
      ],
      0.065,
      0.014,
      0.014
    );
    const echoKneeGeo = createBeveledPlate(
      [
        [-0.08, -0.085],
        [0.08, -0.085],
        [0.095, 0.045],
        [0.05, 0.11],
        [-0.05, 0.11],
        [-0.095, 0.045],
      ],
      0.065,
      0.015,
      0.015
    );

    for (const [idx, pivot] of [leftLegPivot, rightLegPivot].entries()) {
      const side = idx === 0 ? -1 : 1;

      // Hip ball-joint + dark inner femur actuator
      pivot.add(new THREE.Mesh(hipBallGeo, innerFrameMat));

      const femur = new THREE.Mesh(femurFrameGeo, innerFrameMat);
      femur.position.y = -0.34;
      pivot.add(femur);

      // Sculpted layered beveled thigh cuirass
      const thighArmor = new THREE.Mesh(thighArmorGeo, heroArmorMat);
      thighArmor.position.set(0, -0.17, 0.025);
      thighArmor.rotation.x = 0.05;
      pivot.add(thighArmor);

      const thighSide = new THREE.Mesh(thighSidePlateGeo, secondaryArmorMat);
      thighSide.position.set(side * 0.115 * legThick, -0.17, 0.0);
      thighSide.rotation.y = side * (Math.PI * 0.5);
      pivot.add(thighSide);

      // Outer thigh hydraulic piston
      const pistonRod = new THREE.Mesh(pistonRodGeo, hydraulicSteelMat);
      pistonRod.position.set(side * 0.125 * legThick, -0.22, -0.04);
      pivot.add(pistonRod);

      const pistonSleeve = new THREE.Mesh(pistonSleeveGeo, isTitan ? accentMat : innerFrameMat);
      pistonSleeve.position.set(side * 0.125 * legThick, -0.14, -0.04);
      pivot.add(pistonSleeve);

      // Cylindrical mechanical knee hinge with machined outer caps
      const kneeHinge = new THREE.Mesh(kneeHingeGeo, innerFrameMat);
      kneeHinge.rotation.z = Math.PI / 2;
      kneeHinge.position.set(0, -0.35, 0.0);
      pivot.add(kneeHinge);

      for (const capSide of [-1, 1]) {
        const cap = new THREE.Mesh(kneeCapGeo, hydraulicSteelMat);
        cap.rotation.z = -capSide * (Math.PI / 2);
        cap.position.set(capSide * 0.098 * legThick, -0.35, 0.0);
        pivot.add(cap);
      }

      // Sculpted Mech-specific beveled knee guard
      if (isTitan) {
        const kneeShield = new THREE.Mesh(titanKneeGeo, heroArmorMat);
        kneeShield.position.set(0, -0.34, 0.135);
        kneeShield.rotation.x = 0.14;
        pivot.add(kneeShield);

        const kneeSlit = new THREE.Mesh(createBeveledBox(0.14, 0.036, 0.036, 0.006), accentMat);
        kneeSlit.position.set(0, -0.33, 0.185);
        pivot.add(kneeSlit);
      } else if (isValkyrie) {
        const kneeBlade = new THREE.Mesh(valkKneeGeo, heroArmorMat);
        kneeBlade.position.set(0, -0.33, 0.105);
        kneeBlade.rotation.x = 0.22;
        pivot.add(kneeBlade);

        const kneeGlow = new THREE.Mesh(createBeveledBox(0.03, 0.13, 0.03, 0.005), glowMat);
        kneeGlow.position.set(0, -0.34, 0.142);
        kneeGlow.rotation.x = 0.22;
        pivot.add(kneeGlow);
      } else if (isSolaris) {
        const kneeCrest = new THREE.Mesh(solarisKneeGeo, accentMat);
        kneeCrest.position.set(0, -0.34, 0.115);
        kneeCrest.rotation.x = 0.16;
        pivot.add(kneeCrest);

        const kneeGem = new THREE.Mesh(new THREE.OctahedronGeometry(0.032, 0), glowMat);
        kneeGem.scale.set(0.8, 1.3, 0.55);
        kneeGem.position.set(0, -0.34, 0.16);
        pivot.add(kneeGem);
      } else {
        const kneeGuard = new THREE.Mesh(echoKneeGeo, heroArmorMat);
        kneeGuard.position.set(0, -0.35, 0.11);
        kneeGuard.rotation.x = 0.16;
        pivot.add(kneeGuard);

        const kneeAccent = new THREE.Mesh(createBeveledBox(0.095, 0.032, 0.03, 0.005), accentMat);
        kneeAccent.position.set(0, -0.35, 0.15);
        pivot.add(kneeAccent);
      }

      // Inner shin frame + flared tapered beveled armored shin greave + calf vent
      const shinFrame = new THREE.Mesh(shinFrameGeo, innerFrameMat);
      shinFrame.position.y = -0.68;
      pivot.add(shinFrame);

      const shinGreave = new THREE.Mesh(shinGreaveGeo, heroArmorMat);
      shinGreave.position.set(0, -0.53, 0.045);
      shinGreave.rotation.x = -0.06;
      pivot.add(shinGreave);

      const calfVent = new THREE.Mesh(calfVentGeo, secondaryArmorMat);
      calfVent.position.set(0, -0.51, -0.085 * legThick);
      calfVent.rotation.x = 0.22;
      pivot.add(calfVent);

      if (isTitan) {
        const shinShock = new THREE.Mesh(pistonSleeveGeo, accentMat);
        shinShock.position.set(side * 0.145, -0.54, 0.02);
        pivot.add(shinShock);
      }

      // Articulated Ankle + Split-Toe Mechanical Foot + Heel Stabilizer (sole bottom y = -0.80)
      const ankle = new THREE.Mesh(ankleJointGeo, innerFrameMat);
      ankle.position.set(0, -0.68, 0.01);
      pivot.add(ankle);

      const footCore = new THREE.Mesh(footSoleCoreGeo, innerFrameMat);
      footCore.rotation.x = Math.PI / 2;
      footCore.position.set(0, -0.746, 0.01);
      pivot.add(footCore);

      // Dual articulated split-toe armor claws
      for (const toeSide of [-1, 1]) {
        const toe = new THREE.Mesh(
          splitToeGeo,
          isTitan ? heroArmorMat : isSolaris ? heroArmorMat : heroArmorMat
        );
        toe.rotation.x = Math.PI / 2;
        toe.rotation.z = -toeSide * 0.08;
        toe.position.set(toeSide * bootW * 0.44, -0.748, 0.1);
        pivot.add(toe);
      }

      // Armored instep bridge plate
      const instep = new THREE.Mesh(
        instepArmorGeo,
        isTitan ? accentMat : isSolaris ? accentMat : secondaryArmorMat
      );
      instep.rotation.x = Math.PI / 2 + 0.28;
      instep.position.set(0, -0.695, 0.11);
      pivot.add(instep);

      // Rear heel stabilizer spur
      const heelSpur = new THREE.Mesh(heelSpurGeo, secondaryArmorMat);
      heelSpur.rotation.x = Math.PI / 2;
      heelSpur.position.set(0, -0.752, -0.11);
      pivot.add(heelSpur);
    }

    // ========================================================================
    // C. WAIST SPINE HYDRAULICS + LAYERED ICONIC TORSO & SHOULDERS (4 MECHS)
    // ========================================================================
    // Dark gunmetal segmented spine & twin angled abdomen hydraulics
    const waistSpine = new THREE.Mesh(
      createLathedComponent(
        [
          [0.18 * pelvisWidth, 0.0],
          [0.21 * pelvisWidth, 0.06],
          [0.19 * pelvisWidth, 0.14],
          [0.23 * spec.chestScaleX, 0.24],
        ],
        12
      ),
      innerFrameMat
    );
    waistSpine.position.y = 0.0;
    torsoBaseAnchor.add(waistSpine);

    // Segmented abdominal armor ribs + twin hydraulic pistons
    const abPistonGeo = new THREE.CylinderGeometry(0.024, 0.024, 0.24, 8);
    for (const side of [-1, 1]) {
      const abPiston = new THREE.Mesh(abPistonGeo, hydraulicSteelMat);
      abPiston.position.set(side * 0.17 * spec.chestScaleX, 0.13, 0.11);
      abPiston.rotation.z = -side * 0.22;
      abPiston.rotation.x = -0.12;
      torsoBaseAnchor.add(abPiston);
    }

    const abPlate = new THREE.Mesh(
      createBeveledPlate(
        [
          [-0.14 * spec.chestScaleX, -0.07],
          [0.14 * spec.chestScaleX, -0.07],
          [0.18 * spec.chestScaleX, 0.08],
          [-0.18 * spec.chestScaleX, 0.08],
        ],
        0.1,
        0.015,
        0.015
      ),
      secondaryArmorMat
    );
    abPlate.position.set(0, 0.13, 0.16 * spec.chestScaleZ);
    torsoBaseAnchor.add(abPlate);

    // Dark gunmetal neck hydraulic column
    const neckColumn = new THREE.Mesh(
      createLathedComponent(
        [
          [0.14, 0.0],
          [0.12, 0.06],
          [0.13, 0.12],
          [0.1, 0.22],
        ],
        10
      ),
      innerFrameMat
    );
    neckColumn.position.set(0, 0.68, 0.0);
    torsoBaseAnchor.add(neckColumn);

    if (isTitan) {
      // ----------------------------------------------------------------------
      // TITAN-X (泰坦十号 · 重装堡垒): Hulking Obsidian-Gunmetal & Crimson Juggernaut
      // ----------------------------------------------------------------------
      const chestCuirass = new THREE.Mesh(
        createBeveledPlate(
          [
            [-0.34, -0.02],
            [0.34, -0.02],
            [0.48, 0.3],
            [0.4, 0.58],
            [0.2, 0.64],
            [-0.2, 0.64],
            [-0.4, 0.58],
            [-0.48, 0.3],
          ],
          0.42,
          0.05,
          0.05
        ),
        heroArmorMat
      );
      chestCuirass.position.set(0, 0.16, 0.02);
      torsoBaseAnchor.add(chestCuirass);

      // Sloped layered reactive siege breastplates flanking chest furnace
      for (const side of [-1, 1]) {
        const reactiveProw = new THREE.Mesh(
          createBeveledPlate(
            [
              [0.06, 0.0],
              [0.34, 0.04],
              [0.38, 0.28],
              [0.14, 0.34],
            ],
            0.12,
            0.022,
            0.022
          ),
          accentMat
        );
        if (side < 0) reactiveProw.scale.x = -1;
        reactiveProw.position.set(0, 0.27, 0.25);
        reactiveProw.rotation.x = -0.18;
        reactiveProw.rotation.y = side * 0.18;
        torsoBaseAnchor.add(reactiveProw);
      }

      // Recessed Armored Chest Furnace Core with protective beveled grille ribs & valves
      const furnaceHousing = new THREE.Mesh(
        createBeveledPlate(
          [
            [-0.2, -0.11],
            [0.2, -0.11],
            [0.23, 0.09],
            [0.14, 0.14],
            [-0.14, 0.14],
            [-0.23, 0.09],
          ],
          0.11,
          0.02,
          0.02
        ),
        innerFrameMat
      );
      furnaceHousing.position.set(0, 0.46, 0.28);
      torsoBaseAnchor.add(furnaceHousing);

      const furnaceCore = new THREE.Mesh(
        createBeveledBox(0.3, 0.17, 0.06, 0.01),
        glowMat
      );
      furnaceCore.position.set(0, 0.46, 0.335);
      torsoBaseAnchor.add(furnaceCore);

      // Curved armored specular blast-glass lens over recessed chest furnace
      const furnaceSightGlass = registerGlassLens(
        new THREE.Mesh(
          new THREE.CylinderGeometry(0.42, 0.42, 0.175, 16, 1, true, -0.37, 0.74),
          opticLensCoatMat
        )
      );
      furnaceSightGlass.position.set(0, 0.46, -0.052);
      torsoBaseAnchor.add(furnaceSightGlass);

      for (const barY of [0.415, 0.46, 0.505]) {
        const grilleRib = new THREE.Mesh(
          createBeveledBox(0.35, 0.024, 0.04, 0.005),
          hydraulicSteelMat
        );
        grilleRib.position.set(0, barY, 0.382);
        torsoBaseAnchor.add(grilleRib);
      }

      // Heavy armored fortress gorget collar rising around neck/jaw
      const gorgetBack = new THREE.Mesh(
        createBeveledPlate(
          [
            [-0.32, 0.0],
            [0.32, 0.0],
            [0.28, 0.24],
            [-0.28, 0.24],
          ],
          0.12,
          0.024,
          0.024
        ),
        secondaryArmorMat
      );
      gorgetBack.position.set(0, 0.72, -0.16);
      gorgetBack.rotation.x = 0.22;
      torsoBaseAnchor.add(gorgetBack);

      for (const side of [-1, 1]) {
        const gorgetFlank = new THREE.Mesh(
          createBeveledPlate(
            [
              [-0.14, 0.0],
              [0.14, 0.0],
              [0.1, 0.21],
              [-0.12, 0.23],
            ],
            0.09,
            0.018,
            0.018
          ),
          heroArmorMat
        );
        gorgetFlank.position.set(side * 0.25, 0.72, 0.02);
        gorgetFlank.rotation.y = side * (Math.PI * 0.46);
        gorgetFlank.rotation.z = -side * 0.14;
        torsoBaseAnchor.add(gorgetFlank);
      }

      // Broad Sloped Layered Reactive-Armor Shoulder Shields (NOT flat thin boards!)
      const pauldronCoreGeo = createBeveledPlate(
        [
          [-0.2, -0.18],
          [0.2, -0.18],
          [0.25, 0.08],
          [0.14, 0.24],
          [-0.14, 0.24],
          [-0.25, 0.08],
        ],
        0.42,
        0.036,
        0.036
      );
      const outerShieldGeo = createBeveledPlate(
        [
          [-0.1, -0.25],
          [0.1, -0.22],
          [0.14, 0.22],
          [-0.02, 0.34],
          [-0.12, 0.22],
        ],
        0.46,
        0.032,
        0.032
      );
      const eraBlockGeo = createBeveledPlate(
        [
          [-0.055, -0.14],
          [0.055, -0.14],
          [0.07, 0.14],
          [-0.04, 0.18],
        ],
        0.38,
        0.018,
        0.018
      );

      for (const side of [-1, 1]) {
        const pauldronGroup = new THREE.Group();
        pauldronGroup.position.set(side * spec.shoulderX, 0.62, 0.0);
        pauldronGroup.rotation.z = -side * 0.2;
        torsoBaseAnchor.add(pauldronGroup);

        // Dark mechanical shoulder ball-joint underneath
        const shoulderJoint = new THREE.Mesh(
          new THREE.SphereGeometry(0.14, 10, 8),
          innerFrameMat
        );
        shoulderJoint.position.set(-side * 0.08, -0.06, 0);
        pauldronGroup.add(shoulderJoint);

        pauldronGroup.add(new THREE.Mesh(pauldronCoreGeo, heroArmorMat));

        const outerShield = new THREE.Mesh(outerShieldGeo, secondaryArmorMat);
        if (side < 0) outerShield.scale.x = -1;
        outerShield.position.set(side * 0.22, 0.04, 0.01);
        outerShield.rotation.z = -side * 0.14;
        pauldronGroup.add(outerShield);

        const eraPlate = new THREE.Mesh(eraBlockGeo, accentMat);
        if (side < 0) eraPlate.scale.x = -1;
        eraPlate.position.set(side * 0.31, 0.03, 0.01);
        eraPlate.rotation.z = -side * 0.16;
        pauldronGroup.add(eraPlate);

        const topVent = new THREE.Mesh(createBeveledBox(0.15, 0.05, 0.26, 0.01), innerFrameMat);
        topVent.position.set(0, 0.25, 0.01);
        pauldronGroup.add(topVent);

        const ventGlow = new THREE.Mesh(createBeveledBox(0.09, 0.025, 0.2, 0.005), glowMat);
        ventGlow.position.set(0, 0.265, 0.01);
        pauldronGroup.add(ventGlow);
      }
    } else if (isValkyrie) {
      // ----------------------------------------------------------------------
      // VALKYRIE-9 (女武神九号 · 幽灵猎手): Sleek Carbon-Indigo Stealth Interceptor
      // ----------------------------------------------------------------------
      const chestCuirass = new THREE.Mesh(
        createBeveledPlate(
          [
            [-0.19, 0.0],
            [0.19, 0.0],
            [0.34, 0.34],
            [0.24, 0.56],
            [0.0, 0.62],
            [-0.24, 0.56],
            [-0.34, 0.34],
          ],
          0.28,
          0.035,
          0.035
        ),
        heroArmorMat
      );
      chestCuirass.position.set(0, 0.18, 0.02);
      torsoBaseAnchor.add(chestCuirass);

      // Swept sculpted stealth pectoral plates
      const pecGeo = createBeveledPlate(
        [
          [0.03, 0.0],
          [0.27, 0.16],
          [0.22, 0.32],
          [0.05, 0.24],
        ],
        0.07,
        0.014,
        0.014
      );
      for (const side of [-1, 1]) {
        const pec = new THREE.Mesh(pecGeo, secondaryArmorMat);
        if (side < 0) pec.scale.x = -1;
        pec.position.set(0, 0.27, 0.16);
        pec.rotation.y = side * 0.22;
        pec.rotation.x = -0.1;
        torsoBaseAnchor.add(pec);
      }

      // Sharp violet V-chevron framing recessed diamond reactor lens
      const vTrim = new THREE.Mesh(
        createBeveledPlate(
          [
            [0, 0.02],
            [0.25, 0.27],
            [0.19, 0.31],
            [0, 0.13],
            [-0.19, 0.31],
            [-0.25, 0.27],
          ],
          0.065,
          0.012,
          0.012
        ),
        accentMat
      );
      vTrim.position.set(0, 0.28, 0.18);
      torsoBaseAnchor.add(vTrim);

      const coreBezel = new THREE.Mesh(
        createLathedComponent(
          [
            [0.055, 0.0],
            [0.095, 0.015],
            [0.085, 0.05],
            [0.05, 0.05],
          ],
          6
        ),
        innerFrameMat
      );
      coreBezel.rotation.x = Math.PI / 2;
      coreBezel.position.set(0, 0.47, 0.21);
      torsoBaseAnchor.add(coreBezel);

      const diamondCore = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.068, 0),
        glowMat
      );
      diamondCore.scale.set(0.82, 1.32, 0.48);
      diamondCore.position.set(0, 0.47, 0.25);
      torsoBaseAnchor.add(diamondCore);

      // Faceted crystal specular glass lens dome over diamond chest core
      const diamondLensCoat = registerGlassLens(
        new THREE.Mesh(new THREE.OctahedronGeometry(0.076, 1), opticLensCoatMat)
      );
      diamondLensCoat.scale.set(0.85, 1.34, 0.56);
      diamondLensCoat.position.set(0, 0.47, 0.254);
      torsoBaseAnchor.add(diamondLensCoat);

      // High stealth collar shroud
      const stealthCollar = new THREE.Mesh(
        createBeveledPlate(
          [
            [-0.19, 0.0],
            [0.19, 0.0],
            [0.15, 0.16],
            [-0.15, 0.16],
          ],
          0.06,
          0.012,
          0.012
        ),
        secondaryArmorMat
      );
      stealthCollar.position.set(0, 0.72, -0.12);
      stealthCollar.rotation.x = 0.24;
      torsoBaseAnchor.add(stealthCollar);

      // Swept razor multi-tiered aero shoulder pauldrons
      const valkShoulderGeo = createBeveledPlate(
        [
          [-0.12, -0.11],
          [0.15, -0.06],
          [0.28, 0.16],
          [0.08, 0.2],
          [-0.14, 0.07],
        ],
        0.28,
        0.02,
        0.02
      );
      const valkEdgeGeo = createBeveledPlate(
        [
          [0.02, 0.04],
          [0.28, 0.16],
          [0.24, 0.21],
          [0.0, 0.11],
        ],
        0.24,
        0.008,
        0.008
      );
      for (const side of [-1, 1]) {
        const pauldronGroup = new THREE.Group();
        pauldronGroup.position.set(side * spec.shoulderX, 0.6, 0.0);
        pauldronGroup.rotation.z = -side * 0.16;
        torsoBaseAnchor.add(pauldronGroup);

        const shoulderBall = new THREE.Mesh(
          new THREE.SphereGeometry(0.105, 10, 8),
          innerFrameMat
        );
        shoulderBall.position.set(-side * 0.05, -0.04, 0);
        pauldronGroup.add(shoulderBall);

        const shell = new THREE.Mesh(valkShoulderGeo, heroArmorMat);
        if (side < 0) shell.scale.x = -1;
        pauldronGroup.add(shell);

        const edge = new THREE.Mesh(valkEdgeGeo, glowMat);
        if (side < 0) edge.scale.x = -1;
        edge.position.set(0, 0.01, 0);
        pauldronGroup.add(edge);
      }
    } else if (isSolaris) {
      // ----------------------------------------------------------------------
      // SOLARIS-0 (曜阳零号 · 星穹指挥): Regal Ivory-Ceramic & Brushed-Gold Dyson Seraph
      // ----------------------------------------------------------------------
      const chestCuirass = new THREE.Mesh(
        createBeveledPlate(
          [
            [-0.23, 0.0],
            [0.23, 0.0],
            [0.37, 0.34],
            [0.27, 0.56],
            [0.0, 0.62],
            [-0.27, 0.56],
            [-0.37, 0.34],
          ],
          0.32,
          0.038,
          0.038
        ),
        heroArmorMat
      );
      chestCuirass.position.set(0, 0.18, 0.02);
      torsoBaseAnchor.add(chestCuirass);

      // Sculpted layered ivory sternum plates with clean brushed-gold filigree harness
      const goldHarness = new THREE.Mesh(
        createBeveledPlate(
          [
            [-0.17, 0.03],
            [0.17, 0.03],
            [0.31, 0.24],
            [0.22, 0.35],
            [0.0, 0.23],
            [-0.22, 0.35],
            [-0.31, 0.24],
          ],
          0.075,
          0.016,
          0.016
        ),
        accentMat
      );
      goldHarness.position.set(0, 0.24, 0.2);
      goldHarness.rotation.x = -0.1;
      torsoBaseAnchor.add(goldHarness);

      // Lathed Central Star-Core Lens Housing (concentric gold aperture + celestial lens)
      const starHousing = new THREE.Mesh(
        createLathedComponent(
          [
            [0.06, 0.0],
            [0.13, 0.015],
            [0.125, 0.065],
            [0.095, 0.085],
            [0.075, 0.06],
          ],
          16
        ),
        accentMat
      );
      starHousing.rotation.x = Math.PI / 2;
      starHousing.position.set(0, 0.46, 0.245);
      torsoBaseAnchor.add(starHousing);

      const starLens = new THREE.Mesh(
        createLathedComponent(
          [
            [0.0, 0.04],
            [0.058, 0.032],
            [0.078, 0.0],
            [0.0, 0.0],
          ],
          14
        ),
        glowMat
      );
      starLens.rotation.x = Math.PI / 2;
      starLens.position.set(0, 0.46, 0.295);
      torsoBaseAnchor.add(starLens);

      const starCorePip = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.038, 0),
        solarisSunGlowMat
      );
      starCorePip.scale.set(1.0, 1.0, 0.5);
      starCorePip.position.set(0, 0.46, 0.33);
      torsoBaseAnchor.add(starCorePip);

      // Precision convex sapphire specular dome lens over celestial star-core
      const starDomeGeo = new THREE.SphereGeometry(
        0.094,
        18,
        12,
        0,
        Math.PI * 2,
        0,
        Math.PI * 0.46
      );
      const starDomeLens = registerGlassLens(new THREE.Mesh(starDomeGeo, opticLensCoatMat));
      starDomeLens.rotation.x = Math.PI / 2;
      starDomeLens.position.set(0, 0.46, 0.268);
      torsoBaseAnchor.add(starDomeLens);

      // Regal ivory & brushed-gold high commander gorget
      const collarRim = new THREE.Mesh(
        createLathedComponent(
          [
            [0.17, 0.0],
            [0.24, 0.02],
            [0.21, 0.13],
            [0.16, 0.14],
          ],
          12
        ),
        accentMat
      );
      collarRim.position.set(0, 0.7, -0.01);
      torsoBaseAnchor.add(collarRim);

      // Articulated Ceremonial Shoulder Mantles (Clean ivory ceramic + brushed-gold trim)
      const mantleLowerGeo = createBeveledPlate(
        [
          [-0.14, -0.12],
          [0.16, -0.09],
          [0.24, 0.1],
          [0.08, 0.19],
          [-0.13, 0.11],
        ],
        0.34,
        0.026,
        0.026
      );
      const mantleGoldWingGeo = createBeveledPlate(
        [
          [-0.04, 0.02],
          [0.29, 0.18],
          [0.18, 0.27],
          [-0.06, 0.14],
        ],
        0.22,
        0.015,
        0.015
      );
      const mantleTrimGeo = createBeveledPlate(
        [
          [-0.12, -0.03],
          [0.18, 0.04],
          [0.16, 0.08],
          [-0.12, 0.01],
        ],
        0.36,
        0.008,
        0.008
      );

      for (const side of [-1, 1]) {
        const pauldronGroup = new THREE.Group();
        pauldronGroup.position.set(side * spec.shoulderX, 0.61, 0.0);
        pauldronGroup.rotation.z = -side * 0.2;
        torsoBaseAnchor.add(pauldronGroup);

        const shoulderBall = new THREE.Mesh(
          new THREE.SphereGeometry(0.11, 10, 8),
          innerFrameMat
        );
        shoulderBall.position.set(-side * 0.05, -0.04, 0);
        pauldronGroup.add(shoulderBall);

        const lowerMantle = new THREE.Mesh(mantleLowerGeo, heroArmorMat);
        if (side < 0) lowerMantle.scale.x = -1;
        pauldronGroup.add(lowerMantle);

        const goldWing = new THREE.Mesh(mantleGoldWingGeo, accentMat);
        if (side < 0) goldWing.scale.x = -1;
        goldWing.position.set(side * 0.02, 0.05, 0);
        pauldronGroup.add(goldWing);

        const sunTrim = new THREE.Mesh(mantleTrimGeo, solarisSunGlowMat);
        if (side < 0) sunTrim.scale.x = -1;
        sunTrim.position.set(side * 0.02, 0.0, 0);
        pauldronGroup.add(sunTrim);
      }
    } else {
      // ----------------------------------------------------------------------
      // ECHO-7 (回声七号 · 工程先锋): Tactical Ceramic-White & Slate-Titanium Exosuit
      // ----------------------------------------------------------------------
      const chestCuirass = new THREE.Mesh(
        createBeveledPlate(
          [
            [-0.26, 0.0],
            [0.26, 0.0],
            [0.37, 0.33],
            [0.26, 0.55],
            [-0.26, 0.55],
            [-0.37, 0.33],
          ],
          0.32,
          0.04,
          0.04
        ),
        heroArmorMat
      );
      chestCuirass.position.set(0, 0.18, 0.02);
      torsoBaseAnchor.add(chestCuirass);

      // Angled slate-titanium chest harness shroud + chamfered pectoral vents
      const chestHarness = new THREE.Mesh(
        createBeveledPlate(
          [
            [-0.22, 0.0],
            [0.22, 0.0],
            [0.29, 0.23],
            [0.2, 0.29],
            [-0.2, 0.29],
            [-0.29, 0.23],
          ],
          0.11,
          0.022,
          0.022
        ),
        secondaryArmorMat
      );
      chestHarness.position.set(0, 0.34, 0.195);
      chestHarness.rotation.x = -0.14;
      torsoBaseAnchor.add(chestHarness);

      // Asymmetric tactical chest amber tie-down latches
      for (const side of [-1, 1]) {
        const latch = new THREE.Mesh(
          createBeveledBox(0.055, 0.12, 0.06, 0.01),
          accentMat
        );
        latch.position.set(side * 0.21, 0.58, 0.16);
        latch.rotation.x = -0.3;
        torsoBaseAnchor.add(latch);
      }

      // Lathed Recessed Circular Arc Reactor Bezel & Glowing Cyan Lens
      const reactorBezel = new THREE.Mesh(
        createLathedComponent(
          [
            [0.068, 0.0],
            [0.125, 0.012],
            [0.118, 0.062],
            [0.088, 0.078],
            [0.068, 0.052],
          ],
          16
        ),
        innerFrameMat
      );
      reactorBezel.rotation.x = Math.PI / 2;
      reactorBezel.position.set(0, 0.46, 0.252);
      torsoBaseAnchor.add(reactorBezel);

      const reactorLens = new THREE.Mesh(
        createLathedComponent(
          [
            [0.0, 0.036],
            [0.055, 0.028],
            [0.072, 0.0],
            [0.0, 0.0],
          ],
          14
        ),
        glowMat
      );
      reactorLens.rotation.x = Math.PI / 2;
      reactorLens.position.set(0, 0.46, 0.296);
      torsoBaseAnchor.add(reactorLens);

      // Precision convex specular glass dome over recessed circular arc reactor
      const reactorGlassGeo = new THREE.SphereGeometry(
        0.086,
        18,
        12,
        0,
        Math.PI * 2,
        0,
        Math.PI * 0.46
      );
      const reactorGlassLens = registerGlassLens(
        new THREE.Mesh(reactorGlassGeo, opticLensCoatMat)
      );
      reactorGlassLens.rotation.x = Math.PI / 2;
      reactorGlassLens.position.set(0, 0.46, 0.266);
      torsoBaseAnchor.add(reactorGlassLens);

      // Sculpted armored tactical collar
      const collarRing = new THREE.Mesh(
        createLathedComponent(
          [
            [0.18, 0.0],
            [0.25, 0.02],
            [0.22, 0.12],
            [0.16, 0.13],
          ],
          12
        ),
        secondaryArmorMat
      );
      collarRing.position.set(0, 0.69, -0.01);
      torsoBaseAnchor.add(collarRing);

      // Asymmetric Combat-Engineer Shoulders:
      // Left: heavy beveled combat pauldron with amber trim
      // Right: sloped pauldron topped with articulated radar/comms sensor fin!
      const echoPauldronGeo = createBeveledPlate(
        [
          [-0.15, -0.12],
          [0.15, -0.12],
          [0.19, 0.05],
          [0.09, 0.18],
          [-0.09, 0.18],
          [-0.19, 0.05],
        ],
        0.34,
        0.028,
        0.028
      );
      const echoTrimGeo = createBeveledPlate(
        [
          [-0.16, -0.035],
          [0.16, -0.035],
          [0.17, 0.035],
          [-0.17, 0.035],
        ],
        0.36,
        0.01,
        0.01
      );

      for (const side of [-1, 1]) {
        const pauldronGroup = new THREE.Group();
        pauldronGroup.position.set(side * spec.shoulderX, 0.6, 0.0);
        pauldronGroup.rotation.z = -side * 0.24;
        torsoBaseAnchor.add(pauldronGroup);

        const shoulderBall = new THREE.Mesh(
          new THREE.SphereGeometry(0.11, 10, 8),
          innerFrameMat
        );
        shoulderBall.position.set(-side * 0.05, -0.04, 0);
        pauldronGroup.add(shoulderBall);

        pauldronGroup.add(new THREE.Mesh(echoPauldronGeo, heroArmorMat));

        const amberBand = new THREE.Mesh(echoTrimGeo, accentMat);
        amberBand.position.y = -0.04;
        pauldronGroup.add(amberBand);

        if (side > 0) {
          // Right shoulder asymmetric radar/comms sensor fin & rangefinder pod
          const sensorBase = new THREE.Mesh(
            createBeveledBox(0.12, 0.08, 0.24, 0.012),
            secondaryArmorMat
          );
          sensorBase.position.set(0.02, 0.19, -0.02);
          pauldronGroup.add(sensorBase);

          const radarFin = new THREE.Mesh(
            createBeveledPlate(
              [
                [0.0, 0.0],
                [0.09, 0.0],
                [0.03, 0.28],
                [-0.05, 0.22],
              ],
              0.032,
              0.008,
              0.008
            ),
            heroArmorMat
          );
          radarFin.rotation.y = Math.PI / 2;
          radarFin.position.set(0.03, 0.22, -0.04);
          pauldronGroup.add(radarFin);

          const rangefinderLens = new THREE.Mesh(
            createLathedComponent(
              [
                [0.0, 0.0],
                [0.035, 0.0],
                [0.035, 0.05],
                [0.0, 0.05],
              ],
              10
            ),
            glowMat
          );
          rangefinderLens.rotation.x = Math.PI / 2;
          rangefinderLens.position.set(0.02, 0.19, 0.11);
          pauldronGroup.add(rangefinderLens);
        } else {
          // Left shoulder chamfered vent ridge
          const leftRidge = new THREE.Mesh(
            createBeveledBox(0.09, 0.075, 0.28, 0.012),
            innerFrameMat
          );
          leftRidge.position.set(-0.02, 0.18, 0);
          pauldronGroup.add(leftRidge);
        }
      }
    }

    // ========================================================================
    // D. RECESSED MULTI-FACETED HELMET & VISOR (ZERO SQUARE BOX HEADS!)
    // ========================================================================
    if (isTitan) {
      // TITAN-X: Low-slung Fortress Dreadnought Helm + Recessed Crimson T-Slit Visor
      const cranium = new THREE.Mesh(
        createLathedComponent(
          [
            [0.0, -0.15],
            [0.185, -0.15],
            [0.215, -0.04],
            [0.21, 0.11],
            [0.155, 0.2],
            [0.0, 0.22],
          ],
          12
        ),
        heroArmorMat
      );
      cranium.position.set(0, 0, -0.028);
      cranium.scale.set(1.02, 1.0, 1.06);
      headBaseAnchor.add(cranium);

      // Sloped overhanging fortress brow cowl
      const browCowl = new THREE.Mesh(
        createBeveledPlate(
          [
            [-0.22, -0.03],
            [0.22, -0.03],
            [0.18, 0.08],
            [-0.18, 0.08],
          ],
          0.38,
          0.022,
          0.022
        ),
        heroArmorMat
      );
      browCowl.position.set(0, 0.138, 0.045);
      browCowl.rotation.x = 0.14;
      headBaseAnchor.add(browCowl);

      // Beveled armored dorsal siege crest
      const siegeCrest = new THREE.Mesh(
        createBeveledPlate(
          [
            [-0.04, 0.0],
            [0.04, 0.0],
            [0.028, 0.11],
            [-0.028, 0.11],
          ],
          0.38,
          0.01,
          0.01
        ),
        accentMat
      );
      siegeCrest.position.set(0, 0.19, -0.01);
      headBaseAnchor.add(siegeCrest);

      // Recessed smoked armored visor cavity (clean clearance ahead of cranium)
      const visorGlass = new THREE.Mesh(
        new THREE.CylinderGeometry(
          0.224,
          0.212,
          0.115,
          14,
          1,
          true,
          -Math.PI * 0.36,
          Math.PI * 0.72
        ),
        visorGlassMat
      );
      visorGlass.position.set(0, 0.02, 0.016);
      headBaseAnchor.add(visorGlass);

      // Crisp recessed glowing crimson-amber T-slit optics!
      const horizSlit = new THREE.Mesh(
        new THREE.CylinderGeometry(
          0.232,
          0.228,
          0.036,
          14,
          1,
          true,
          -Math.PI * 0.29,
          Math.PI * 0.58
        ),
        visorMat
      );
      horizSlit.position.set(0, 0.036, 0.02);
      headBaseAnchor.add(horizSlit);

      const vertSlit = new THREE.Mesh(
        createBeveledBox(0.034, 0.095, 0.028, 0.005),
        visorMat
      );
      vertSlit.position.set(0, -0.004, 0.244);
      headBaseAnchor.add(vertSlit);

      // Crisp curved specular armored glass lens shield over recessed T-slit visor
      const titanVisorCoat = registerGlassLens(
        new THREE.Mesh(
          new THREE.CylinderGeometry(
            0.241,
            0.23,
            0.118,
            18,
            1,
            true,
            -Math.PI * 0.35,
            Math.PI * 0.7
          ),
          opticLensCoatMat
        )
      );
      titanVisorCoat.position.set(0, 0.02, 0.021);
      headBaseAnchor.add(titanVisorCoat);

      // Sculpted armored jaw chin-guard & cheek breathers
      const jawGuard = new THREE.Mesh(
        createBeveledPlate(
          [
            [-0.13, -0.075],
            [0.13, -0.075],
            [0.17, 0.04],
            [0.08, 0.07],
            [-0.08, 0.07],
            [-0.17, 0.04],
          ],
          0.16,
          0.018,
          0.018
        ),
        secondaryArmorMat
      );
      jawGuard.position.set(0, -0.095, 0.155);
      jawGuard.rotation.x = -0.12;
      headBaseAnchor.add(jawGuard);

      // Twin heavy swept-forward beveled siege horns + armored ear pods
      const hornGeo = createBeveledPlate(
        [
          [0, 0],
          [0.055, 0.02],
          [0.02, 0.28],
          [-0.025, 0.22],
        ],
        0.042,
        0.01,
        0.01
      );
      for (const side of [-1, 1]) {
        const horn = new THREE.Mesh(hornGeo, accentMat);
        if (side < 0) horn.scale.x = -1;
        horn.position.set(side * 0.22, 0.14, 0.08);
        horn.rotation.x = 0.62;
        horn.rotation.z = -side * 0.45;
        headBaseAnchor.add(horn);

        const earPod = new THREE.Mesh(
          createLathedComponent(
            [
              [0.0, 0.0],
              [0.075, 0.0],
              [0.068, 0.055],
              [0.042, 0.072],
              [0.0, 0.072],
            ],
            8
          ),
          innerFrameMat
        );
        earPod.rotation.z = -side * (Math.PI / 2);
        earPod.position.set(side * 0.22, 0.01, -0.02);
        headBaseAnchor.add(earPod);
      }
    } else if (isValkyrie) {
      // VALKYRIE-9: Predatory Swept-Back Stealth Helm + Twin V-Crest Blades & Violet Optics
      const cranium = new THREE.Mesh(
        createLathedComponent(
          [
            [0.0, -0.14],
            [0.14, -0.14],
            [0.168, -0.02],
            [0.165, 0.1],
            [0.115, 0.18],
            [0.0, 0.2],
          ],
          12
        ),
        heroArmorMat
      );
      cranium.position.set(0, 0, -0.032);
      cranium.scale.set(0.96, 1.0, 1.12);
      headBaseAnchor.add(cranium);

      // Swept-back aerodynamic crest cowl
      const aeroCowl = new THREE.Mesh(
        createBeveledPlate(
          [
            [-0.125, -0.04],
            [0.125, -0.04],
            [0.075, 0.1],
            [-0.075, 0.1],
          ],
          0.42,
          0.016,
          0.016
        ),
        heroArmorMat
      );
      aeroCowl.position.set(0, 0.135, -0.03);
      aeroCowl.rotation.x = 0.24;
      headBaseAnchor.add(aeroCowl);

      // Recessed smoked V-visor shell
      const visorGlass = new THREE.Mesh(
        new THREE.CylinderGeometry(
          0.184,
          0.166,
          0.11,
          14,
          1,
          true,
          -Math.PI * 0.42,
          Math.PI * 0.84
        ),
        visorGlassMat
      );
      visorGlass.position.set(0, 0.02, 0.016);
      headBaseAnchor.add(visorGlass);

      // Sharp glowing neon-violet predatory twin angled optics clearly proud of visor glass
      const eyeBarGeo = createBeveledPlate(
        [
          [0.0, -0.018],
          [0.115, 0.022],
          [0.105, 0.046],
          [0.0, 0.012],
        ],
        0.022,
        0.004,
        0.004
      );
      for (const side of [-1, 1]) {
        const eye = new THREE.Mesh(eyeBarGeo, visorMat);
        if (side < 0) eye.scale.x = -1;
        eye.position.set(side * 0.016, 0.018, 0.195);
        eye.rotation.y = -side * 0.44;
        headBaseAnchor.add(eye);
      }

      // Razor-clean specular panoramic stealth visor glass canopy over twin violet eyes
      const valkVisorCoat = registerGlassLens(
        new THREE.Mesh(
          new THREE.CylinderGeometry(
            0.198,
            0.181,
            0.114,
            18,
            1,
            true,
            -Math.PI * 0.4,
            Math.PI * 0.8
          ),
          opticLensCoatMat
        )
      );
      valkVisorCoat.position.set(0, 0.02, 0.02);
      headBaseAnchor.add(valkVisorCoat);

      // Sculpted razor jaw guard
      const jawGuard = new THREE.Mesh(
        createBeveledPlate(
          [
            [-0.08, -0.06],
            [0.08, -0.06],
            [0.12, 0.04],
            [0.0, 0.08],
            [-0.12, 0.04],
          ],
          0.14,
          0.014,
          0.014
        ),
        secondaryArmorMat
      );
      jawGuard.position.set(0, -0.085, 0.125);
      jawGuard.rotation.x = -0.18;
      headBaseAnchor.add(jawGuard);

      // Swept-back twin Valkyrie V-crest blades with glowing plasma vein
      const vBladeGeo = createBeveledPlate(
        [
          [0, 0],
          [0.055, -0.02],
          [0.032, 0.44],
          [-0.022, 0.36],
        ],
        0.03,
        0.007,
        0.007
      );
      for (const side of [-1, 1]) {
        const crestBlade = new THREE.Mesh(vBladeGeo, accentMat);
        crestBlade.position.set(side * 0.15, 0.12, -0.02);
        crestBlade.rotation.x = -0.82;
        crestBlade.rotation.z = -side * 0.36;
        headBaseAnchor.add(crestBlade);

        const glowVein = new THREE.Mesh(
          createBeveledBox(0.018, 0.28, 0.02, 0.004),
          visorMat
        );
        glowVein.position.set(side * 0.21, 0.21, -0.14);
        glowVein.rotation.x = -0.82;
        glowVein.rotation.z = -side * 0.36;
        headBaseAnchor.add(glowVein);
      }
    } else if (isSolaris) {
      // SOLARIS-0: Regal Angular Knight-Commander Helm + Recessed Gold Optics & Swept Crown Fins
      const cranium = new THREE.Mesh(
        createLathedComponent(
          [
            [0.0, -0.14],
            [0.15, -0.14],
            [0.182, -0.02],
            [0.18, 0.11],
            [0.135, 0.19],
            [0.0, 0.215],
          ],
          14
        ),
        heroArmorMat
      );
      cranium.position.set(0, 0, -0.028);
      cranium.scale.set(0.98, 1.0, 1.08);
      headBaseAnchor.add(cranium);

      // Faceted knight brow visor overhang
      const knightBrow = new THREE.Mesh(
        createBeveledPlate(
          [
            [-0.185, -0.02],
            [0.185, -0.02],
            [0.145, 0.07],
            [0.0, 0.1],
            [-0.145, 0.07],
          ],
          0.34,
          0.018,
          0.018
        ),
        heroArmorMat
      );
      knightBrow.position.set(0, 0.122, 0.032);
      knightBrow.rotation.x = 0.12;
      headBaseAnchor.add(knightBrow);

      // Recessed dark-glass visor cavity
      const visorGlass = new THREE.Mesh(
        new THREE.CylinderGeometry(
          0.194,
          0.18,
          0.108,
          14,
          1,
          true,
          -Math.PI * 0.4,
          Math.PI * 0.8
        ),
        visorGlassMat
      );
      visorGlass.position.set(0, 0.025, 0.014);
      headBaseAnchor.add(visorGlass);

      // Radiant golden recessed commander optics bar
      const goldOptics = new THREE.Mesh(
        new THREE.CylinderGeometry(
          0.202,
          0.195,
          0.042,
          14,
          1,
          true,
          -Math.PI * 0.33,
          Math.PI * 0.66
        ),
        visorMat
      );
      goldOptics.position.set(0, 0.028, 0.018);
      headBaseAnchor.add(goldOptics);

      // Curved crystal specular visor lens overlay over recessed golden optics
      const solarisVisorCoat = registerGlassLens(
        new THREE.Mesh(
          new THREE.CylinderGeometry(
            0.21,
            0.198,
            0.11,
            18,
            1,
            true,
            -Math.PI * 0.39,
            Math.PI * 0.78
          ),
          opticLensCoatMat
        )
      );
      solarisVisorCoat.position.set(0, 0.025, 0.02);
      headBaseAnchor.add(solarisVisorCoat);

      // Sculpted ivory & gold knight chin-guard
      const chinGuard = new THREE.Mesh(
        createBeveledPlate(
          [
            [-0.095, -0.065],
            [0.095, -0.065],
            [0.135, 0.035],
            [0.0, 0.065],
            [-0.135, 0.035],
          ],
          0.14,
          0.015,
          0.015
        ),
        heroArmorMat
      );
      chinGuard.position.set(0, -0.09, 0.135);
      chinGuard.rotation.x = -0.14;
      headBaseAnchor.add(chinGuard);

      const chinGoldTip = new THREE.Mesh(
        createBeveledBox(0.065, 0.055, 0.04, 0.008),
        accentMat
      );
      chinGoldTip.position.set(0, -0.105, 0.205);
      headBaseAnchor.add(chinGoldTip);

      // Crowned brushed-gold brow diadem + central star-gem + swept radiant crown fins
      const crownCenterSpire = new THREE.Mesh(
        createBeveledPlate(
          [
            [-0.032, 0.0],
            [0.032, 0.0],
            [0.0, 0.23],
          ],
          0.032,
          0.006,
          0.006
        ),
        accentMat
      );
      crownCenterSpire.position.set(0, 0.16, 0.195);
      crownCenterSpire.rotation.x = -0.2;
      headBaseAnchor.add(crownCenterSpire);

      const crownGem = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.038, 0),
        glowMat
      );
      crownGem.scale.set(0.85, 1.2, 0.65);
      crownGem.position.set(0, 0.165, 0.22);
      headBaseAnchor.add(crownGem);

      const crownFinGeo = createBeveledPlate(
        [
          [0, 0],
          [0.3, 0.22],
          [0.21, 0.28],
          [-0.02, 0.07],
        ],
        0.026,
        0.006,
        0.006
      );
      for (const side of [-1, 1]) {
        const fin = new THREE.Mesh(crownFinGeo, accentMat);
        if (side < 0) fin.scale.x = -1;
        fin.position.set(side * 0.035, 0.155, 0.18);
        fin.rotation.y = -side * 0.34;
        headBaseAnchor.add(fin);
      }

      const dorsalGoldCrest = new THREE.Mesh(
        createBeveledPlate(
          [
            [-0.028, 0.0],
            [0.028, 0.0],
            [0.02, 0.095],
            [-0.02, 0.095],
          ],
          0.34,
          0.008,
          0.008
        ),
        accentMat
      );
      dorsalGoldCrest.position.set(0, 0.21, -0.04);
      headBaseAnchor.add(dorsalGoldCrest);
    } else {
      // ECHO-7: Aerodynamic Tactical Scout Helmet + Recessed Dark-Glass Visor & Cyan Optics
      const cranium = new THREE.Mesh(
        createLathedComponent(
          [
            [0.0, -0.14],
            [0.158, -0.14],
            [0.192, -0.02],
            [0.188, 0.11],
            [0.14, 0.195],
            [0.0, 0.215],
          ],
          14
        ),
        heroArmorMat
      );
      cranium.position.set(0, 0, -0.028);
      cranium.scale.set(1.0, 1.0, 1.08);
      headBaseAnchor.add(cranium);

      // Sloped overhanging scout brow shield
      const browShield = new THREE.Mesh(
        createBeveledPlate(
          [
            [-0.19, -0.02],
            [0.19, -0.02],
            [0.15, 0.065],
            [-0.15, 0.065],
          ],
          0.34,
          0.018,
          0.018
        ),
        heroArmorMat
      );
      browShield.position.set(0, 0.125, 0.032);
      browShield.rotation.x = 0.14;
      headBaseAnchor.add(browShield);

      // Chamfered amber dorsal scout crest
      const scoutCrest = new THREE.Mesh(
        createBeveledPlate(
          [
            [-0.032, 0.0],
            [0.032, 0.0],
            [0.022, 0.08],
            [-0.022, 0.08],
          ],
          0.35,
          0.009,
          0.009
        ),
        accentMat
      );
      scoutCrest.position.set(0, 0.205, -0.02);
      headBaseAnchor.add(scoutCrest);

      // Recessed dark-tinted panoramic armored glass visor
      const visorGlass = new THREE.Mesh(
        new THREE.CylinderGeometry(
          0.204,
          0.19,
          0.12,
          14,
          1,
          true,
          -Math.PI * 0.4,
          Math.PI * 0.8
        ),
        visorGlassMat
      );
      visorGlass.position.set(0, 0.022, 0.014);
      headBaseAnchor.add(visorGlass);

      // Crisp recessed electric-cyan inner optical strip
      const cyanOptics = new THREE.Mesh(
        new THREE.CylinderGeometry(
          0.212,
          0.205,
          0.044,
          14,
          1,
          true,
          -Math.PI * 0.32,
          Math.PI * 0.64
        ),
        visorMat
      );
      cyanOptics.position.set(0, 0.028, 0.018);
      headBaseAnchor.add(cyanOptics);

      // Curved specular panoramic glass visor lens over recessed cyan optical strip
      const echoVisorCoat = registerGlassLens(
        new THREE.Mesh(
          new THREE.CylinderGeometry(
            0.22,
            0.207,
            0.122,
            18,
            1,
            true,
            -Math.PI * 0.39,
            Math.PI * 0.78
          ),
          opticLensCoatMat
        )
      );
      echoVisorCoat.position.set(0, 0.022, 0.02);
      headBaseAnchor.add(echoVisorCoat);

      // Sculpted angular chin-guard & cheek breathers
      const chinGuard = new THREE.Mesh(
        createBeveledPlate(
          [
            [-0.1, -0.065],
            [0.1, -0.065],
            [0.145, 0.035],
            [0.06, 0.06],
            [-0.06, 0.06],
            [-0.145, 0.035],
          ],
          0.14,
          0.015,
          0.015
        ),
        secondaryArmorMat
      );
      chinGuard.position.set(0, -0.095, 0.135);
      chinGuard.rotation.x = -0.14;
      headBaseAnchor.add(chinGuard);

      // Machined side ear comms pods + swept tactical whip antenna on left
      const earGeo = createLathedComponent(
        [
          [0.0, 0.0],
          [0.066, 0.0],
          [0.06, 0.052],
          [0.038, 0.065],
          [0.0, 0.065],
        ],
        10
      );
      for (const side of [-1, 1]) {
        const ear = new THREE.Mesh(earGeo, innerFrameMat);
        ear.rotation.z = -side * (Math.PI / 2);
        ear.position.set(side * 0.195, 0.015, -0.02);
        headBaseAnchor.add(ear);
      }

      const commsAntenna = new THREE.Mesh(
        new THREE.CylinderGeometry(0.01, 0.018, 0.38, 6),
        hydraulicSteelMat
      );
      commsAntenna.position.set(-0.235, 0.21, -0.045);
      commsAntenna.rotation.x = -0.22;
      commsAntenna.rotation.z = 0.1;
      headBaseAnchor.add(commsAntenna);

      const antennaLed = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.026, 0),
        visorMat
      );
      antennaLed.position.set(-0.255, 0.39, -0.085);
      headBaseAnchor.add(antennaLed);
    }

    // ========================================================================
    // E. DORSAL JUMP-PACK, LATHED THRUSTER BELLS & SIGNATURE BACK SILHOUETTES
    // ========================================================================
    const packScaleX = isTitan ? 1.24 : isValkyrie ? 0.86 : 1.0;

    // Layered beveled jump-pack casing + armored outer shroud
    const packChassis = new THREE.Mesh(
      createBeveledPlate(
        [
          [-0.23 * packScaleX, -0.22],
          [0.23 * packScaleX, -0.22],
          [0.27 * packScaleX, 0.14],
          [0.16 * packScaleX, 0.28],
          [-0.16 * packScaleX, 0.28],
          [-0.27 * packScaleX, 0.14],
        ],
        isTitan ? 0.26 : 0.2,
        0.028,
        0.028
      ),
      secondaryArmorMat
    );
    jetpack.add(packChassis);

    const packCap = new THREE.Mesh(
      createBeveledPlate(
        [
          [-0.19 * packScaleX, -0.05],
          [0.19 * packScaleX, -0.05],
          [0.15 * packScaleX, 0.06],
          [-0.15 * packScaleX, 0.06],
        ],
        isTitan ? 0.28 : 0.22,
        0.016,
        0.016
      ),
      isSolaris ? accentMat : heroArmorMat
    );
    packCap.position.set(0, 0.18, -0.01);
    jetpack.add(packCap);

    // Recessed glowing dorsal exhaust vent
    const packVentFrame = new THREE.Mesh(
      createBeveledBox(0.24 * packScaleX, 0.085, 0.05, 0.01),
      innerFrameMat
    );
    packVentFrame.position.set(0, 0.01, isTitan ? -0.14 : -0.11);
    jetpack.add(packVentFrame);

    const packVent = new THREE.Mesh(
      createBeveledBox(0.18 * packScaleX, 0.042, 0.04, 0.006),
      isSolaris ? solarisSunGlowMat : glowMat
    );
    packVent.position.set(0, 0.01, isTitan ? -0.16 : -0.13);
    jetpack.add(packVent);

    if (isTitan) {
      // TITAN-X: Twin towering dorsal siege pylons with lathed heat-radiator rings
      const siegeStackGeo = createLathedComponent(
        [
          [0.0, 0.0],
          [0.088, 0.0],
          [0.082, 0.12],
          [0.095, 0.16],
          [0.072, 0.2],
          [0.085, 0.3],
          [0.065, 0.44],
          [0.048, 0.44],
          [0.048, 0.38],
        ],
        10
      );
      for (const side of [-1, 1]) {
        const stack = new THREE.Mesh(siegeStackGeo, weaponMetalMat);
        stack.position.set(side * 0.24, 0.2, -0.03);
        stack.rotation.x = -0.14;
        stack.rotation.z = -side * 0.08;
        jetpack.add(stack);

        const stackGlow = new THREE.Mesh(
          new THREE.CylinderGeometry(0.044, 0.044, 0.04, 10),
          glowMat
        );
        stackGlow.position.set(side * 0.27, 0.63, -0.09);
        jetpack.add(stackGlow);
      }
    } else if (isValkyrie) {
      // VALKYRIE-9: Multi-feathered swept delta aero-wings (3 beveled airfoil blades per side!)
      const primaryAeroGeo = createBeveledPlate(
        [
          [0.0, -0.09],
          [0.74, 0.3],
          [0.62, 0.4],
          [0.16, 0.22],
          [0.0, 0.11],
        ],
        0.032,
        0.008,
        0.008
      );
      const midAeroGeo = createBeveledPlate(
        [
          [0.04, -0.1],
          [0.58, 0.04],
          [0.48, 0.13],
          [0.04, 0.02],
        ],
        0.026,
        0.007,
        0.007
      );
      const lowerAeroGeo = createBeveledPlate(
        [
          [0.04, -0.14],
          [0.42, -0.22],
          [0.34, -0.12],
          [0.04, -0.05],
        ],
        0.024,
        0.006,
        0.006
      );
      const plasmaTrimGeo = createBeveledPlate(
        [
          [0.08, -0.06],
          [0.72, 0.28],
          [0.67, 0.32],
          [0.08, -0.02],
        ],
        0.016,
        0.004,
        0.004
      );

      for (const side of [-1, 1]) {
        const wingGroup = new THREE.Group();
        wingGroup.position.set(side * 0.17, 0.15, -0.06);
        wingGroup.rotation.y = -side * 0.44;
        wingGroup.rotation.z = -side * 0.24;
        jetpack.add(wingGroup);

        const blade1 = new THREE.Mesh(primaryAeroGeo, heroArmorMat);
        if (side < 0) blade1.scale.x = -1;
        wingGroup.add(blade1);

        const blade2 = new THREE.Mesh(midAeroGeo, secondaryArmorMat);
        if (side < 0) blade2.scale.x = -1;
        blade2.position.set(0, -0.06, -0.025);
        wingGroup.add(blade2);

        const blade3 = new THREE.Mesh(lowerAeroGeo, accentMat);
        if (side < 0) blade3.scale.x = -1;
        blade3.position.set(0, -0.08, -0.04);
        wingGroup.add(blade3);

        const trim = new THREE.Mesh(plasmaTrimGeo, glowMat);
        if (side < 0) trim.scale.x = -1;
        trim.position.set(0, 0.01, -0.024);
        wingGroup.add(trim);
      }
    } else if (isSolaris) {
      // SOLARIS-0: Floating segmented beveled golden-halo ring arc with glowing sun-nodes
      // + twin hovering articulated ivory-gold Dyson solar collector mirror fins!
      const haloGroup = new THREE.Group();
      haloGroup.position.set(0, 0.44, -0.14);
      jetpack.add(haloGroup);
      solarisBaseHaloArc = haloGroup;

      const arcSegments = 4;
      const arcSpan = (Math.PI * 1.38) / arcSegments;
      const startBase = -Math.PI * 0.19;
      for (let i = 0; i < arcSegments; i++) {
        const a0 = startBase + i * arcSpan + 0.06;
        const a1 = startBase + (i + 1) * arcSpan - 0.06;
        const segGeo = createSegmentedHaloArc(0.42, 0.49, a0, a1, 0.026, 0.007, 6);
        haloGroup.add(new THREE.Mesh(segGeo, accentMat));

        const midA = (a0 + a1) * 0.5;
        const sunNode = new THREE.Mesh(
          new THREE.OctahedronGeometry(0.036, 0),
          i % 2 === 0 ? solarisSunGlowMat : glowMat
        );
        sunNode.position.set(Math.cos(midA) * 0.455, Math.sin(midA) * 0.455, 0.022);
        haloGroup.add(sunNode);
      }

      // Twin hovering Dyson collector mirror fins
      const outerFrameGeo = createBeveledPlate(
        [
          [0.0, -0.24],
          [0.32, -0.05],
          [0.42, 0.4],
          [0.14, 0.54],
          [-0.04, 0.2],
        ],
        0.034,
        0.01,
        0.01
      );
      const mirrorFaceGeo = createBeveledPlate(
        [
          [0.04, -0.16],
          [0.26, -0.02],
          [0.34, 0.33],
          [0.14, 0.44],
          [0.01, 0.16],
        ],
        0.044,
        0.007,
        0.007
      );

      for (const side of [-1, 1]) {
        const mirrorGroup = new THREE.Group();
        mirrorGroup.position.set(side * 0.44, 0.34, -0.14);
        mirrorGroup.rotation.y = -side * 0.36;
        mirrorGroup.rotation.z = -side * 0.14;
        jetpack.add(mirrorGroup);

        const outerFrame = new THREE.Mesh(outerFrameGeo, accentMat);
        if (side < 0) outerFrame.scale.x = -1;
        mirrorGroup.add(outerFrame);

        const mirrorFace = new THREE.Mesh(mirrorFaceGeo, heroArmorMat);
        if (side < 0) mirrorFace.scale.x = -1;
        mirrorGroup.add(mirrorFace);

        const collectorVein = new THREE.Mesh(
          createBeveledBox(0.028, 0.5, 0.055, 0.006),
          solarisSunGlowMat
        );
        collectorVein.position.set(side * 0.18, 0.15, 0);
        collectorVein.rotation.z = -side * 0.24;
        mirrorGroup.add(collectorVein);

        const tipPrism = new THREE.Mesh(new THREE.OctahedronGeometry(0.046, 0), glowMat);
        tipPrism.scale.set(0.75, 1.45, 0.75);
        tipPrism.position.set(side * 0.27, 0.5, 0);
        mirrorGroup.add(tipPrism);

        if (side < 0) solarisMirrorLeft = mirrorGroup;
        else solarisMirrorRight = mirrorGroup;
      }
    }

    // Twin canted lathed thruster bells with glowing inner plasma core rings
    const nozzleGeo = createLathedComponent(
      [
        [0.04, 0.0],
        [0.068, 0.03],
        [0.098, 0.15],
        [0.088, 0.18],
        [0.062, 0.17],
        [0.045, 0.08],
      ],
      14
    );
    const nozzleCoreGeo = new THREE.CylinderGeometry(0.054, 0.038, 0.05, 10);

    for (const side of [-1, 1]) {
      const nozzleX = side * (isTitan ? 0.19 : 0.155);
      const nozzle = new THREE.Mesh(nozzleGeo, weaponMetalMat);
      nozzle.position.set(nozzleX, -0.32, -0.05);
      nozzle.rotation.x = Math.PI + 0.34;
      nozzle.rotation.z = -side * 0.12;
      if (isTitan) nozzle.scale.setScalar(1.18);
      jetpack.add(nozzle);

      const nozzleGlow = new THREE.Mesh(nozzleCoreGeo, glowMat);
      nozzleGlow.position.set(nozzleX * 1.04, -0.31, -0.065);
      nozzleGlow.rotation.x = 0.34;
      nozzleGlow.rotation.z = -side * 0.12;
      jetpack.add(nozzleGlow);

      const flamePivot = new THREE.Group();
      flamePivot.position.set(nozzleX * 1.05, -0.34, -0.085);
      flamePivot.rotation.x = 0.34;
      flamePivot.rotation.z = -side * 0.12;

      const outerConeGeo = new THREE.ConeGeometry(
        isValkyrie ? 0.072 : isTitan ? 0.11 : 0.092,
        isValkyrie ? 0.72 : 0.62,
        10
      );
      outerConeGeo.rotateX(Math.PI);
      outerConeGeo.translate(0, isValkyrie ? -0.36 : -0.31, 0);
      flamePivot.add(new THREE.Mesh(outerConeGeo, outerFlameMat));

      const innerConeGeo = new THREE.ConeGeometry(
        isValkyrie ? 0.038 : 0.05,
        isValkyrie ? 0.5 : 0.42,
        8
      );
      innerConeGeo.rotateX(Math.PI);
      innerConeGeo.translate(0, isValkyrie ? -0.25 : -0.21, 0);
      flamePivot.add(new THREE.Mesh(innerConeGeo, innerFlameMat));

      jetpack.add(flamePivot);
      thrusterCones.push(flamePivot);
    }

    // ========================================================================
    // F. LAYERED ARTICULATED ARMS (INNER FRAME + BEVELED GAUNTLETS & ELBOWS)
    // ========================================================================
    const armThick = isTitan ? 1.24 : isValkyrie ? 0.88 : 1.0;

    const bicepFrameGeo = new THREE.CylinderGeometry(
      0.066 * armThick,
      0.06 * armThick,
      0.28,
      10
    );
    const bicepArmorGeo = createBeveledPlate(
      [
        [-0.072 * armThick, -0.09],
        [0.072 * armThick, -0.09],
        [0.085 * armThick, 0.07],
        [-0.085 * armThick, 0.07],
      ],
      0.14 * armThick,
      0.015,
      0.015
    );
    const elbowJointGeo = new THREE.SphereGeometry(0.068 * armThick, 10, 8);
    const forearmGauntletGeo = createBeveledPlate(
      [
        [-0.075 * armThick, -0.14],
        [0.075 * armThick, -0.14],
        [0.09 * armThick, 0.06],
        [0.068 * armThick, 0.14],
        [-0.068 * armThick, 0.14],
        [-0.09 * armThick, 0.06],
      ],
      0.145 * armThick,
      0.018,
      0.018
    );
    const handFistGeo = createBeveledBox(0.095 * armThick, 0.095 * armThick, 0.11, 0.015);

    // Right arm assembly
    const rightBicep = new THREE.Mesh(bicepFrameGeo, innerFrameMat);
    rightBicep.rotation.x = Math.PI / 2 - 0.15;
    rightBicep.position.set(0.08, 0.03, 0.08);
    armsBaseAnchor.add(rightBicep);

    const rightBicepArmor = new THREE.Mesh(bicepArmorGeo, secondaryArmorMat);
    rightBicepArmor.rotation.x = Math.PI / 2 - 0.15;
    rightBicepArmor.position.set(0.09, 0.03, 0.08);
    armsBaseAnchor.add(rightBicepArmor);

    const rightElbow = new THREE.Mesh(elbowJointGeo, hydraulicSteelMat);
    rightElbow.position.set(0.06, -0.01, 0.18);
    armsBaseAnchor.add(rightElbow);

    const rightForearm = new THREE.Mesh(forearmGauntletGeo, heroArmorMat);
    rightForearm.rotation.x = Math.PI / 2;
    rightForearm.position.set(0.035, -0.02, 0.29);
    armsBaseAnchor.add(rightForearm);

    const rightHand = new THREE.Mesh(handFistGeo, innerFrameMat);
    rightHand.position.set(0.01, -0.025, 0.42);
    armsBaseAnchor.add(rightHand);

    // Left support arm assembly
    const leftArmX = -0.46 - (spec.weaponX - 0.28) * 1.4;
    const leftForeX = -0.22 - (spec.weaponX - 0.28) * 0.7;

    const leftBicep = new THREE.Mesh(bicepFrameGeo, innerFrameMat);
    leftBicep.scale.y = 1.18;
    leftBicep.rotation.x = Math.PI / 2;
    leftBicep.rotation.z = -0.58;
    leftBicep.position.set(leftArmX, 0.02, 0.14);
    armsBaseAnchor.add(leftBicep);

    const leftBicepArmor = new THREE.Mesh(bicepArmorGeo, secondaryArmorMat);
    leftBicepArmor.rotation.x = Math.PI / 2;
    leftBicepArmor.rotation.z = -0.58;
    leftBicepArmor.position.set(leftArmX, 0.02, 0.14);
    armsBaseAnchor.add(leftBicepArmor);

    const leftElbow = new THREE.Mesh(elbowJointGeo, hydraulicSteelMat);
    leftElbow.position.set((leftArmX + leftForeX) * 0.5, -0.02, 0.27);
    armsBaseAnchor.add(leftElbow);

    const leftForearm = new THREE.Mesh(forearmGauntletGeo, heroArmorMat);
    leftForearm.scale.y = 1.12;
    leftForearm.rotation.x = Math.PI / 2;
    leftForearm.rotation.z = -0.72;
    leftForearm.position.set(leftForeX, -0.04, 0.4);
    armsBaseAnchor.add(leftForearm);

    const leftHand = new THREE.Mesh(handFistGeo, innerFrameMat);
    leftHand.position.set(-0.07, -0.045, 0.53);
    armsBaseAnchor.add(leftHand);

    if (isValkyrie) {
      // Blade-mounted forearm vambrace emitter blades on BOTH arms!
      const wristBladeGeo = createBeveledPlate(
        [
          [0, -0.04],
          [0.038, 0.02],
          [0, 0.44],
          [-0.036, 0.07],
        ],
        0.018,
        0.005,
        0.005
      );
      const bladeMountGeo = createBeveledBox(0.055, 0.16, 0.045, 0.008);

      const rMount = new THREE.Mesh(bladeMountGeo, secondaryArmorMat);
      rMount.rotation.x = Math.PI / 2;
      rMount.position.set(0.115, -0.01, 0.26);
      armsBaseAnchor.add(rMount);

      const rightBlade = new THREE.Mesh(wristBladeGeo, glowMat);
      rightBlade.rotation.x = Math.PI / 2;
      rightBlade.position.set(0.125, -0.01, 0.24);
      armsBaseAnchor.add(rightBlade);

      const lMount = new THREE.Mesh(bladeMountGeo, secondaryArmorMat);
      lMount.rotation.x = Math.PI / 2;
      lMount.rotation.z = -0.72;
      lMount.position.set(-0.27, -0.035, 0.36);
      armsBaseAnchor.add(lMount);

      const leftBlade = new THREE.Mesh(wristBladeGeo, glowMat);
      leftBlade.rotation.x = Math.PI / 2;
      leftBlade.rotation.z = -0.72;
      leftBlade.position.set(-0.29, -0.035, 0.35);
      armsBaseAnchor.add(leftBlade);
    }

    // ========================================================================
    // G. PRECISION MILITARY SCI-FI WEAPON (BEVELED RECEIVER + LATHED BARREL)
    // ========================================================================
    const rScale = isTitan ? 1.18 : 1.0;

    // Multi-faceted beveled main alloy receiver
    const receiver = new THREE.Mesh(
      createBeveledPlate(
        [
          [-0.068 * rScale, -0.088 * rScale],
          [0.068 * rScale, -0.088 * rScale],
          [0.082 * rScale, 0.04 * rScale],
          [0.052 * rScale, 0.105 * rScale],
          [-0.052 * rScale, 0.105 * rScale],
          [-0.082 * rScale, 0.04 * rScale],
        ],
        0.7,
        0.016,
        0.016
      ),
      weaponMetalMat
    );
    gunBaseAnchor.add(receiver);

    // Sculpted ceramic-titanium beveled upper shroud + side cooling ribs
    const upperShroud = new THREE.Mesh(
      createBeveledPlate(
        [
          [-0.062 * rScale, 0.0],
          [0.062 * rScale, 0.0],
          [0.048 * rScale, 0.068 * rScale],
          [-0.048 * rScale, 0.068 * rScale],
        ],
        0.48,
        0.012,
        0.012
      ),
      heroArmorMat
    );
    upperShroud.position.set(0, 0.065 * rScale, 0.06);
    gunBaseAnchor.add(upperShroud);

    // Side beveled picatinny/cooling cheeks
    const sideCheekGeo = createBeveledPlate(
      [
        [-0.018, -0.032],
        [0.018, -0.032],
        [0.012, 0.032],
        [-0.012, 0.032],
      ],
      0.34,
      0.006,
      0.006
    );
    for (const side of [-1, 1]) {
      const cheek = new THREE.Mesh(sideCheekGeo, secondaryArmorMat);
      cheek.position.set(side * 0.078 * rScale, 0.025 * rScale, 0.1);
      gunBaseAnchor.add(cheek);
    }

    // Angled precision holographic reflex optic sight + glowing lens
    const opticHood = new THREE.Mesh(
      createBeveledPlate(
        [
          [-0.042, 0.0],
          [0.042, 0.0],
          [0.036, 0.068],
          [-0.036, 0.068],
        ],
        0.15,
        0.009,
        0.009
      ),
      innerFrameMat
    );
    opticHood.position.set(0, 0.125 * rScale, -0.14);
    gunBaseAnchor.add(opticHood);

    const opticLens = new THREE.Mesh(
      createBeveledBox(0.052, 0.036, 0.02, 0.004),
      visorMat
    );
    opticLens.position.set(0, 0.158 * rScale, -0.065);
    gunBaseAnchor.add(opticLens);

    // Angled beveled energy magazine with recessed glowing power cells
    const energyMag = new THREE.Mesh(
      createBeveledPlate(
        [
          [-0.038 * rScale, -0.11],
          [0.038 * rScale, -0.11],
          [0.046 * rScale, 0.09],
          [-0.046 * rScale, 0.09],
        ],
        0.13,
        0.012,
        0.012
      ),
      innerFrameMat
    );
    energyMag.position.set(0, -0.15, 0.06);
    energyMag.rotation.x = 0.26;
    gunBaseAnchor.add(energyMag);

    const magCell = new THREE.Mesh(
      createBeveledBox(0.088 * rScale, 0.12, 0.036, 0.006),
      glowMat
    );
    magCell.position.set(0, -0.15, 0.1);
    magCell.rotation.x = 0.26;
    gunBaseAnchor.add(magCell);

    // Default front barrel assembly (auto-hidden when weapon_core gear equips)
    const defaultFront = new THREE.Group();
    defaultFront.name = 'DefaultWeaponBarrel';
    gunBaseAnchor.add(defaultFront);
    baseGunFrontGroup = defaultFront;

    // Glowing plasma accelerator top rail nested between chamfered rails
    const plasmaRail = new THREE.Mesh(
      createBeveledBox(0.04, 0.034, 0.58, 0.006),
      glowMat
    );
    plasmaRail.position.set(0, 0.118 * rScale, 0.18);
    defaultFront.add(plasmaRail);

    // Lathed precision fluted barrel + multi-port muzzle brake
    const barrelGeo = createLathedComponent(
      [
        [0.044 * rScale, 0.0],
        [0.044 * rScale, 0.14],
        [0.036 * rScale, 0.18],
        [0.034 * rScale, 0.36],
        [0.046 * rScale, 0.38],
        [0.048 * rScale, 0.44],
        [0.038 * rScale, 0.45],
        [0.054 * rScale, 0.48],
        [0.052 * rScale, 0.58],
        [0.034 * rScale, 0.58],
        [0.026 * rScale, 0.52],
      ],
      12
    );
    const barrel = new THREE.Mesh(barrelGeo, weaponMetalMat);
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(0, 0.025, 0.24);
    defaultFront.add(barrel);

    // Lathed cooling jacket coils around barrel
    for (const cz of [0.42, 0.5, 0.58]) {
      const coil = new THREE.Mesh(
        new THREE.TorusGeometry(0.045 * rScale, 0.008, 6, 12),
        hydraulicSteelMat
      );
      coil.position.set(0, 0.025, cz);
      defaultFront.add(coil);
    }

    // Underbarrel hydraulic recoil damper + beveled foregrip shroud
    const stabilizer = new THREE.Mesh(
      createLathedComponent(
        [
          [0.032, 0.0],
          [0.032, 0.22],
          [0.022, 0.24],
          [0.022, 0.38],
          [0.0, 0.38],
        ],
        10
      ),
      innerFrameMat
    );
    stabilizer.rotation.x = Math.PI / 2;
    stabilizer.position.set(0, -0.055, 0.22);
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
    for (const lensMesh of glassLensMeshes) {
      lensMesh.castShadow = false;
      lensMesh.receiveShadow = false;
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
    const cleanMicro = getCleanArmorMicroMaps(false);
    const wornMicro = getCleanArmorMicroMaps(true);

    const mkGearMat = (
      params: THREE.MeshStandardMaterialParameters
    ): THREE.MeshStandardMaterial =>
      registerFlashable(
        gearFlashables,
        new THREE.MeshStandardMaterial({
          envMapIntensity: 1.25,
          ...params,
        })
      );

    // ========================================================================
    // SLOT 1: WEAPON CORE (`weapon_core` — 5 Precision Hard-Surface Styles)
    // ========================================================================
    const weaponGearId = equippedGear.weapon_core;
    const weaponConfig = weaponGearId ? EQUIPMENT[weaponGearId] : undefined;
    const weaponStyle: GearVisualStyle | undefined = weaponConfig?.visualStyle;

    if (baseGunFrontGroup) {
      baseGunFrontGroup.visible = !weaponStyle;
    }

    if (weaponStyle === 'rail_twin') {
      // Twin parallel beveled electromagnetic accelerator rails + glowing plasma channel
      const railSteel = mkGearMat({
        color: '#253143',
        map: cleanMicro.albedoDetailMap,
        bumpMap: cleanMicro.bumpMap,
        bumpScale: 0.03,
        roughnessMap: cleanMicro.roughnessMap,
        roughness: 0.34,
        metalness: 0.88,
      });
      const cyanPlasma = mkGearMat({
        color: '#e0f2fe',
        emissive: '#38bdf8',
        emissiveIntensity: 2.5,
        roughness: 0.1,
        metalness: 0.15,
      });

      const railSpineGeo = createBeveledPlate(
        [
          [-0.022, -0.042],
          [0.022, -0.042],
          [0.026, 0.036],
          [0.01, 0.05],
          [-0.018, 0.042],
        ],
        0.84,
        0.008,
        0.008
      );
      const innerCoilGeo = createBeveledBox(0.022, 0.042, 0.84, 0.005);
      const forkTipGeo = createBeveledPlate(
        [
          [-0.018, -0.03],
          [0.018, -0.03],
          [0.024, 0.038],
          [-0.014, 0.045],
        ],
        0.15,
        0.007,
        0.007
      );

      for (const side of [-1, 1]) {
        const outerSpine = new THREE.Mesh(railSpineGeo, railSteel);
        if (side < 0) outerSpine.scale.x = -1;
        outerSpine.position.set(side * 0.072, 0.03, 0.52);
        weaponCoreAnchor.add(outerSpine);

        const innerRail = new THREE.Mesh(innerCoilGeo, cyanPlasma);
        innerRail.position.set(side * 0.042, 0.03, 0.54);
        weaponCoreAnchor.add(innerRail);

        const forkTip = new THREE.Mesh(forkTipGeo, railSteel);
        if (side < 0) forkTip.scale.x = -1;
        forkTip.position.set(side * 0.074, 0.03, 0.94);
        weaponCoreAnchor.add(forkTip);
      }

      const clampGeo = createBeveledBox(0.185, 0.028, 0.052, 0.006);
      const arcGeo = createBeveledBox(0.1, 0.022, 0.032, 0.005);
      for (const bz of [0.28, 0.54, 0.78]) {
        const clamp = new THREE.Mesh(clampGeo, railSteel);
        clamp.position.set(0, 0.084, bz);
        weaponCoreAnchor.add(clamp);

        const arcNode = new THREE.Mesh(arcGeo, cyanPlasma);
        arcNode.position.set(0, 0.03, bz);
        weaponCoreAnchor.add(arcNode);
      }

      muzzleAnchor.position.set(0, 0.03, 0.98);
    } else if (weaponStyle === 'magma_barrel') {
      // Heavy ribbed molten-orange thermal cannon shroud with lathed slag-vent crown
      const heatIron = mkGearMat({
        color: '#252222',
        map: wornMicro.albedoDetailMap,
        bumpMap: wornMicro.bumpMap,
        bumpScale: 0.034,
        roughnessMap: wornMicro.roughnessMap,
        roughness: 0.4,
        metalness: 0.88,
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
        emissiveIntensity: 0.22,
        map: wornMicro.albedoDetailMap,
        bumpMap: wornMicro.bumpMap,
        bumpScale: 0.03,
        roughnessMap: wornMicro.roughnessMap,
        roughness: 0.42,
        metalness: 0.68,
      });

      const innerCore = new THREE.Mesh(
        new THREE.CylinderGeometry(0.058, 0.064, 0.72, 12),
        magmaGlow
      );
      innerCore.rotation.x = Math.PI / 2;
      innerCore.position.set(0, 0.03, 0.54);
      weaponCoreAnchor.add(innerCore);

      // Sculpted beveled thermal upper cowl
      const upperCowl = new THREE.Mesh(
        createBeveledPlate(
          [
            [-0.08, 0.0],
            [0.08, 0.0],
            [0.06, 0.065],
            [-0.06, 0.065],
          ],
          0.62,
          0.014,
          0.014
        ),
        crimsonArmor
      );
      upperCowl.position.set(0, 0.075, 0.44);
      weaponCoreAnchor.add(upperCowl);

      const ribGeo = new THREE.TorusGeometry(0.08, 0.019, 8, 14);
      for (let i = 0; i < 5; i++) {
        const rib = new THREE.Mesh(ribGeo, heatIron);
        rib.position.set(0, 0.03, 0.28 + i * 0.13);
        weaponCoreAnchor.add(rib);
      }

      // Contoured lathed slag-vent muzzle crown
      const muzzleBell = new THREE.Mesh(
        createLathedComponent(
          [
            [0.058, 0.0],
            [0.078, 0.03],
            [0.095, 0.14],
            [0.075, 0.16],
            [0.054, 0.11],
          ],
          12
        ),
        heatIron
      );
      muzzleBell.rotation.x = Math.PI / 2;
      muzzleBell.position.set(0, 0.03, 0.8);
      weaponCoreAnchor.add(muzzleBell);

      // Lathed pressurized thermal fuel canister
      const fuelTank = new THREE.Mesh(
        createLathedComponent(
          [
            [0.0, 0.0],
            [0.038, 0.02],
            [0.044, 0.06],
            [0.044, 0.3],
            [0.038, 0.34],
            [0.0, 0.36],
          ],
          10
        ),
        heatIron
      );
      fuelTank.rotation.x = Math.PI / 2;
      fuelTank.position.set(0, -0.075, 0.28);
      weaponCoreAnchor.add(fuelTank);

      const fuelBand = new THREE.Mesh(
        new THREE.CylinderGeometry(0.047, 0.047, 0.11, 10),
        magmaGlow
      );
      fuelBand.rotation.x = Math.PI / 2;
      fuelBand.position.set(0, -0.075, 0.46);
      weaponCoreAnchor.add(fuelBand);

      muzzleAnchor.position.set(0, 0.03, 0.94);
    } else if (weaponStyle === 'cryo_conduit') {
      // Frosted crystalline accelerator prongs + lathed pressurized cryo canister
      const frostAlloy = mkGearMat({
        color: '#d4dfec',
        map: cleanMicro.albedoDetailMap,
        bumpMap: cleanMicro.bumpMap,
        bumpScale: 0.028,
        roughnessMap: cleanMicro.roughnessMap,
        roughness: 0.32,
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
        createLathedComponent(
          [
            [0.054, 0.0],
            [0.052, 0.22],
            [0.042, 0.56],
            [0.05, 0.62],
            [0.036, 0.62],
          ],
          12
        ),
        frostAlloy
      );
      barrelCore.rotation.x = Math.PI / 2;
      barrelCore.position.set(0, 0.03, 0.2);
      weaponCoreAnchor.add(barrelCore);

      const prongGeo = new THREE.ConeGeometry(0.03, 0.52, 5);
      for (let i = 0; i < 3; i++) {
        const a = (i / 3) * Math.PI * 2 + Math.PI / 6;
        const prong = new THREE.Mesh(prongGeo, cryoCrystal);
        prong.rotation.x = Math.PI / 2;
        prong.position.set(
          Math.cos(a) * 0.076,
          0.03 + Math.sin(a) * 0.076,
          0.66
        );
        weaponCoreAnchor.add(prong);
      }

      const canister = new THREE.Mesh(
        createLathedComponent(
          [
            [0.0, 0.0],
            [0.046, 0.025],
            [0.052, 0.06],
            [0.052, 0.32],
            [0.046, 0.355],
            [0.0, 0.38],
          ],
          12
        ),
        frostAlloy
      );
      canister.rotation.x = Math.PI / 2;
      canister.position.set(0.115, 0.01, 0.08);
      weaponCoreAnchor.add(canister);

      const cryoCell = new THREE.Mesh(
        new THREE.CylinderGeometry(0.055, 0.055, 0.17, 12),
        cryoCrystal
      );
      cryoCell.rotation.x = Math.PI / 2;
      cryoCell.position.set(0.115, 0.01, 0.27);
      weaponCoreAnchor.add(cryoCell);

      const collarRing = new THREE.Mesh(
        new THREE.TorusGeometry(0.072, 0.015, 6, 16),
        cryoCrystal
      );
      collarRing.position.set(0, 0.03, 0.44);
      weaponCoreAnchor.add(collarRing);

      muzzleAnchor.position.set(0, 0.03, 0.96);
    } else if (weaponStyle === 'void_cannon') {
      // LEGENDARY: Colossal beveled obsidian-gold void rail-cannon + spinning plasma ring
      const voidObsidian = mkGearMat({
        color: '#1b1630',
        map: cleanMicro.albedoDetailMap,
        bumpMap: cleanMicro.bumpMap,
        bumpScale: 0.032,
        roughnessMap: cleanMicro.roughnessMap,
        roughness: 0.34,
        metalness: 0.88,
      });
      const voidGold = mkGearMat({
        color: '#e6b64c',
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

      const railGeo = createBeveledPlate(
        [
          [-0.026, -0.055],
          [0.026, -0.055],
          [0.032, 0.042],
          [0.014, 0.062],
          [-0.022, 0.052],
        ],
        0.96,
        0.01,
        0.01
      );
      const trimGeo = createBeveledBox(0.056, 0.022, 0.86, 0.005);
      const stripGeo = createBeveledBox(0.02, 0.048, 0.9, 0.005);

      for (const side of [-1, 1]) {
        const railBody = new THREE.Mesh(railGeo, voidObsidian);
        if (side < 0) railBody.scale.x = -1;
        railBody.position.set(side * 0.085, 0.03, 0.56);
        weaponCoreAnchor.add(railBody);

        const goldTrim = new THREE.Mesh(trimGeo, voidGold);
        goldTrim.position.set(side * 0.085, 0.095, 0.54);
        weaponCoreAnchor.add(goldTrim);

        const violetStrip = new THREE.Mesh(stripGeo, voidPlasma);
        violetStrip.position.set(side * 0.052, 0.03, 0.58);
        weaponCoreAnchor.add(violetStrip);
      }

      const singularityCore = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.068, 1),
        voidPlasma
      );
      singularityCore.position.set(0, 0.03, 0.56);
      weaponCoreAnchor.add(singularityCore);

      const spinRingGroup = new THREE.Group();
      spinRingGroup.position.set(0, 0.03, 0.72);
      weaponCoreAnchor.add(spinRingGroup);
      voidCannonSpinRing = spinRingGroup;

      spinRingGroup.add(
        new THREE.Mesh(new THREE.TorusGeometry(0.165, 0.016, 8, 28), voidPlasma)
      );
      spinRingGroup.add(
        new THREE.Mesh(new THREE.TorusGeometry(0.195, 0.012, 6, 24), voidGold)
      );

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
      // LEGENDARY: Tri-crystal golden prism barrel with glowing azure-gold emitter core
      const prismPearlMat = mkGearMat({
        color: '#f1f5f9',
        map: cleanMicro.albedoDetailMap,
        bumpMap: cleanMicro.bumpMap,
        bumpScale: 0.028,
        roughnessMap: cleanMicro.roughnessMap,
        roughness: 0.32,
        metalness: 0.68,
      });
      const prismGoldMat = mkGearMat({
        color: '#e6b64c',
        emissive: '#78350f',
        emissiveIntensity: 0.18,
        roughness: 0.2,
        metalness: 0.92,
      });
      const prismGoldCrystalMat = mkGearMat({
        color: '#fef08a',
        emissive: '#f59e0b',
        emissiveIntensity: 1.45,
        roughness: 0.12,
        metalness: 0.3,
      });
      const prismAzureCoreMat = mkGearMat({
        color: '#e0f2fe',
        emissive: '#38bdf8',
        emissiveIntensity: 1.55,
        roughness: 0.08,
        metalness: 0.2,
      });

      for (const cz of [0.24, 0.56, 0.84]) {
        const collar = new THREE.Mesh(
          new THREE.TorusGeometry(0.088, 0.014, 6, 18),
          cz === 0.56 ? prismGoldMat : prismPearlMat
        );
        collar.position.set(0, 0.03, cz);
        weaponCoreAnchor.add(collar);
      }

      const goldSpineGeo = new THREE.CylinderGeometry(0.018, 0.028, 0.78, 3);
      const crystalTipGeo = new THREE.ConeGeometry(0.026, 0.26, 4);
      for (let i = 0; i < 3; i++) {
        const a = (i / 3) * Math.PI * 2 + Math.PI / 6;
        const rx = Math.cos(a) * 0.082;
        const ry = 0.03 + Math.sin(a) * 0.082;

        const goldSpine = new THREE.Mesh(goldSpineGeo, prismGoldMat);
        goldSpine.rotation.x = Math.PI / 2;
        goldSpine.rotation.z = a;
        goldSpine.position.set(rx, ry, 0.56);
        weaponCoreAnchor.add(goldSpine);

        const crystalTip = new THREE.Mesh(crystalTipGeo, prismGoldCrystalMat);
        crystalTip.rotation.x = Math.PI / 2;
        crystalTip.position.set(rx * 0.92, 0.03 + Math.sin(a) * 0.075, 0.94);
        weaponCoreAnchor.add(crystalTip);
      }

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
    // SLOT 2: CHASSIS ARMOR (`chassis_armor` — 5 Hard-Surface Overlays)
    // ========================================================================
    const chassisGearId = equippedGear.chassis_armor;
    const chassisConfig = chassisGearId ? EQUIPMENT[chassisGearId] : undefined;
    const chassisStyle: GearVisualStyle | undefined = chassisConfig?.visualStyle;

    if (chassisStyle === 'reactive_plates') {
      // Clean beveled sloped crimson-steel ERA reactive blast-armor plates
      const eraCrimsonMat = mkGearMat({
        color: '#c92626',
        map: wornMicro.albedoDetailMap,
        bumpMap: wornMicro.bumpMap,
        bumpScale: 0.036,
        roughnessMap: wornMicro.roughnessMap,
        roughness: 0.44,
        metalness: 0.68,
      });
      const boltSteelMat = mkGearMat({
        color: '#cbd5e1',
        roughness: 0.24,
        metalness: 0.9,
      });

      const zFront = 0.29 * spec.chestScaleZ;
      const chestBrickGeo = createBeveledPlate(
        [
          [-0.095 * spec.chestScaleX, -0.08],
          [0.095 * spec.chestScaleX, -0.08],
          [0.105 * spec.chestScaleX, 0.07],
          [-0.085 * spec.chestScaleX, 0.085],
        ],
        0.06,
        0.015,
        0.015
      );
      const shoulderBrickGeo = createBeveledPlate(
        [
          [-0.06, -0.11],
          [0.06, -0.11],
          [0.075, 0.11],
          [-0.05, 0.13],
        ],
        0.36,
        0.018,
        0.018
      );
      const shoulderCapGeo = createBeveledPlate(
        [
          [-0.12, -0.025],
          [0.12, -0.025],
          [0.1, 0.035],
          [-0.1, 0.035],
        ],
        0.32,
        0.012,
        0.012
      );

      for (const side of [-1, 1]) {
        const chestBrick = new THREE.Mesh(chestBrickGeo, eraCrimsonMat);
        if (side < 0) chestBrick.scale.x = -1;
        chestBrick.position.set(side * 0.17 * spec.chestScaleX, 0.44, zFront);
        chestBrick.rotation.y = side * 0.24;
        chestBrick.rotation.x = -0.18;
        chassisArmorAnchor.add(chestBrick);

        const bolt = new THREE.Mesh(
          new THREE.CylinderGeometry(0.02, 0.02, 0.08, 6),
          boltSteelMat
        );
        bolt.rotation.x = Math.PI / 2;
        bolt.position.set(side * 0.17 * spec.chestScaleX, 0.44, zFront + 0.018);
        chassisArmorAnchor.add(bolt);

        const shoulderBrick = new THREE.Mesh(shoulderBrickGeo, eraCrimsonMat);
        if (side < 0) shoulderBrick.scale.x = -1;
        shoulderBrick.position.set(side * (spec.shoulderX + 0.14), 0.64, 0.02);
        shoulderBrick.rotation.z = -side * 0.32;
        chassisArmorAnchor.add(shoulderBrick);

        const shoulderCap = new THREE.Mesh(shoulderCapGeo, boltSteelMat);
        shoulderCap.position.set(side * (spec.shoulderX + 0.04), 0.78, 0.0);
        shoulderCap.rotation.z = -side * 0.2;
        chassisArmorAnchor.add(shoulderCap);
      }
    } else if (chassisStyle === 'titan_pauldrons') {
      // Massive angled twin fortress-shield shoulder pauldrons (beveled clean alloy + hazard amber)
      const fortressMat = mkGearMat({
        color: '#4b5c73',
        map: wornMicro.albedoDetailMap,
        bumpMap: wornMicro.bumpMap,
        bumpScale: 0.038,
        roughnessMap: wornMicro.roughnessMap,
        roughness: 0.45,
        metalness: 0.78,
      });
      const hazardYellowMat = mkGearMat({
        color: '#f59e0b',
        emissive: '#92400e',
        emissiveIntensity: 0.2,
        roughness: 0.32,
        metalness: 0.48,
      });
      const heavyTrimMat = mkGearMat({
        color: '#1b2230',
        roughness: 0.34,
        metalness: 0.88,
      });

      const bastionGeo = createBeveledPlate(
        [
          [-0.14, -0.32],
          [0.14, -0.32],
          [0.18, 0.24],
          [0.04, 0.38],
          [-0.14, 0.32],
        ],
        0.5,
        0.034,
        0.034
      );
      const hazardBandGeo = createBeveledBox(0.24, 0.1, 0.52, 0.014);
      const bumperGeo = createBeveledBox(0.26, 0.11, 0.044, 0.008);
      const topBarGeo = createBeveledBox(0.2, 0.072, 0.46, 0.014);

      for (const side of [-1, 1]) {
        const shieldGroup = new THREE.Group();
        shieldGroup.position.set(side * (spec.shoulderX + 0.16), 0.68, 0.02);
        shieldGroup.rotation.z = -side * 0.18;
        chassisArmorAnchor.add(shieldGroup);

        const bastionTower = new THREE.Mesh(bastionGeo, fortressMat);
        if (side < 0) bastionTower.scale.x = -1;
        shieldGroup.add(bastionTower);

        const hazardBand = new THREE.Mesh(hazardBandGeo, hazardYellowMat);
        hazardBand.position.set(side * 0.04, -0.18, 0);
        shieldGroup.add(hazardBand);

        for (const zOff of [-0.14, 0.0, 0.14]) {
          const stripe = new THREE.Mesh(bumperGeo, heavyTrimMat);
          stripe.position.set(side * 0.04, -0.18, zOff);
          stripe.rotation.x = 0.45;
          shieldGroup.add(stripe);
        }

        const topBar = new THREE.Mesh(topBarGeo, heavyTrimMat);
        topBar.position.set(0, 0.35, 0);
        shieldGroup.add(topBar);
      }

      const collarShield = new THREE.Mesh(
        createBeveledPlate(
          [
            [-0.22 * spec.chestScaleX, -0.075],
            [0.22 * spec.chestScaleX, -0.075],
            [0.19 * spec.chestScaleX, 0.085],
            [-0.19 * spec.chestScaleX, 0.085],
          ],
          0.1,
          0.02,
          0.02
        ),
        fortressMat
      );
      collarShield.position.set(0, 0.62, 0.26 * spec.chestScaleZ);
      collarShield.rotation.x = -0.25;
      chassisArmorAnchor.add(collarShield);
    } else if (chassisStyle === 'stealth_fins') {
      // Swept dark-carbon aerodynamic stealth blades on shoulders & forearms
      const carbonMat = mkGearMat({
        color: '#181c2a',
        map: cleanMicro.albedoDetailMap,
        bumpMap: cleanMicro.bumpMap,
        bumpScale: 0.032,
        roughnessMap: cleanMicro.roughnessMap,
        roughness: 0.38,
        metalness: 0.78,
      });
      const tealEdgeMat = mkGearMat({
        color: '#ccfbf1',
        emissive: '#2dd4bf',
        emissiveIntensity: 2.1,
        roughness: 0.14,
        metalness: 0.2,
      });

      for (const side of [-1, 1]) {
        for (const [tierIdx, yOff] of [0.68, 0.8].entries()) {
          const fin = new THREE.Mesh(
            createBeveledPlate(
              [
                [0, -0.06],
                [0.44 - tierIdx * 0.08, 0.18],
                [0.32 - tierIdx * 0.06, 0.26],
                [0, 0.1],
              ],
              0.038,
              0.009,
              0.009
            ),
            carbonMat
          );
          if (side < 0) fin.scale.x = -1;
          fin.position.set(side * (spec.shoulderX + 0.02), yOff, -0.02);
          fin.rotation.y = -side * 0.48;
          chassisArmorAnchor.add(fin);

          const edgeGlow = new THREE.Mesh(
            createBeveledBox(0.35 - tierIdx * 0.06, 0.02, 0.044, 0.005),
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

      const armFinGeo = createBeveledPlate(
        [
          [0, -0.18],
          [0.14, -0.02],
          [0.08, 0.16],
          [0, 0.14],
        ],
        0.024,
        0.006,
        0.006
      );
      const rFin = new THREE.Mesh(armFinGeo, carbonMat);
      rFin.rotation.x = Math.PI / 2;
      rFin.position.set(0.11, -0.02, 0.26);
      armsGearAnchor.add(rFin);

      const lFin = new THREE.Mesh(armFinGeo, carbonMat);
      lFin.scale.x = -1;
      lFin.rotation.x = Math.PI / 2;
      lFin.rotation.z = -0.72;
      lFin.position.set(-0.27, -0.04, 0.36);
      armsGearAnchor.add(lFin);
    } else if (chassisStyle === 'solar_gold') {
      // LEGENDARY: Gleaming royal brushed Solar-Gold ornate breastplate, mantles & V-crown
      const solarGoldMat = mkGearMat({
        color: '#e6b64c',
        emissive: '#92400e',
        emissiveIntensity: 0.2,
        bumpMap: cleanMicro.bumpMap,
        bumpScale: 0.026,
        roughnessMap: cleanMicro.roughnessMap,
        roughness: 0.28,
        metalness: 0.9,
      });
      const solarGlowMat = mkGearMat({
        color: '#fef9c3',
        emissive: '#facc15',
        emissiveIntensity: 2.35,
        roughness: 0.1,
        metalness: 0.25,
      });

      const chestAegis = new THREE.Mesh(
        createBeveledPlate(
          [
            [-0.24 * spec.chestScaleX, 0.0],
            [0.24 * spec.chestScaleX, 0.0],
            [0.36 * spec.chestScaleX, 0.26],
            [0.28 * spec.chestScaleX, 0.42],
            [0.0, 0.34],
            [-0.28 * spec.chestScaleX, 0.42],
            [-0.36 * spec.chestScaleX, 0.26],
          ],
          0.085,
          0.02,
          0.02
        ),
        solarGoldMat
      );
      chestAegis.position.set(0, 0.26, 0.26 * spec.chestScaleZ);
      chestAegis.rotation.x = -0.1;
      chassisArmorAnchor.add(chestAegis);

      const sunCoreRing = new THREE.Mesh(
        new THREE.TorusGeometry(0.11, 0.02, 8, 20),
        solarGoldMat
      );
      sunCoreRing.position.set(0, 0.48, 0.33 * spec.chestScaleZ);
      chassisArmorAnchor.add(sunCoreRing);

      const goldMantleGeo = createBeveledPlate(
        [
          [-0.17, -0.16],
          [0.17, -0.16],
          [0.24, 0.08],
          [0.14, 0.24],
          [-0.14, 0.24],
          [-0.24, 0.08],
        ],
        0.4,
        0.03,
        0.03
      );
      const wingCrestGeo = createBeveledPlate(
        [
          [0, 0],
          [0.26, 0.26],
          [0.14, 0.32],
          [-0.04, 0.1],
        ],
        0.075,
        0.014,
        0.014
      );
      const gemBarGeo = createBeveledBox(0.18, 0.04, 0.42, 0.008);

      for (const side of [-1, 1]) {
        const pauldron = new THREE.Group();
        pauldron.position.set(side * (spec.shoulderX + 0.06), 0.66, 0.0);
        pauldron.rotation.z = -side * 0.22;
        chassisArmorAnchor.add(pauldron);

        pauldron.add(new THREE.Mesh(goldMantleGeo, solarGoldMat));

        const wingCrest = new THREE.Mesh(wingCrestGeo, solarGoldMat);
        if (side < 0) wingCrest.scale.x = -1;
        wingCrest.position.set(side * 0.1, 0.14, -0.02);
        pauldron.add(wingCrest);

        const gemBar = new THREE.Mesh(gemBarGeo, solarGlowMat);
        gemBar.position.set(side * 0.04, 0.06, 0);
        pauldron.add(gemBar);
      }

      // Radiant Golden Helmet V-Crest Crown mounted directly on headGearAnchor
      const crownCenter = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.06, 0),
        solarGlowMat
      );
      crownCenter.position.set(0, 0.2, 0.23);
      headGearAnchor.add(crownCenter);

      const vFinGeo = createBeveledPlate(
        [
          [0, 0],
          [0.34, 0.22],
          [0.26, 0.28],
          [-0.02, 0.07],
        ],
        0.03,
        0.007,
        0.007
      );
      for (const side of [-1, 1]) {
        const vFin = new THREE.Mesh(vFinGeo, solarGoldMat);
        if (side < 0) vFin.scale.x = -1;
        vFin.position.set(0, 0.17, 0.21);
        vFin.rotation.y = -side * 0.25;
        headGearAnchor.add(vFin);
      }

      const dorsalPlume = new THREE.Mesh(
        createBeveledPlate(
          [
            [-0.026, 0.0],
            [0.026, 0.0],
            [0.018, 0.11],
            [-0.018, 0.11],
          ],
          0.36,
          0.008,
          0.008
        ),
        solarGoldMat
      );
      dorsalPlume.position.set(0, 0.23, -0.02);
      headGearAnchor.add(dorsalPlume);
    } else if (chassisStyle === 'dyson_plate') {
      // LEGENDARY: Layered satin pearl-white & burnished-gold Dyson sovereign armor
      const dysonPearlMat = mkGearMat({
        color: '#f2f5f9',
        map: cleanMicro.albedoDetailMap,
        bumpMap: cleanMicro.bumpMap,
        bumpScale: 0.028,
        roughnessMap: cleanMicro.roughnessMap,
        roughness: 0.34,
        metalness: 0.6,
      });
      const dysonGoldMat = mkGearMat({
        color: '#e6b64c',
        emissive: '#78350f',
        emissiveIntensity: 0.16,
        roughness: 0.2,
        metalness: 0.92,
      });
      const dysonGoldGlowMat = mkGearMat({
        color: '#fef08a',
        emissive: '#fde047',
        emissiveIntensity: 1.55,
        roughness: 0.12,
        metalness: 0.22,
      });
      const dysonAzureGlowMat = mkGearMat({
        color: '#e0f2fe',
        emissive: '#38bdf8',
        emissiveIntensity: 1.65,
        roughness: 0.1,
        metalness: 0.2,
      });

      const chestPlate = new THREE.Mesh(
        createBeveledPlate(
          [
            [-0.26 * spec.chestScaleX, 0.0],
            [0.26 * spec.chestScaleX, 0.0],
            [0.37 * spec.chestScaleX, 0.24],
            [0.26 * spec.chestScaleX, 0.42],
            [0.0, 0.36],
            [-0.26 * spec.chestScaleX, 0.42],
            [-0.37 * spec.chestScaleX, 0.24],
          ],
          0.08,
          0.018,
          0.018
        ),
        dysonPearlMat
      );
      chestPlate.position.set(0, 0.25, 0.26 * spec.chestScaleZ);
      chestPlate.rotation.x = -0.09;
      chassisArmorAnchor.add(chestPlate);

      const goldenChestRing = new THREE.Mesh(
        new THREE.TorusGeometry(0.135, 0.022, 8, 24),
        dysonGoldGlowMat
      );
      goldenChestRing.position.set(0, 0.46, 0.33 * spec.chestScaleZ);
      chassisArmorAnchor.add(goldenChestRing);

      const goldenChestFrame = new THREE.Mesh(
        new THREE.TorusGeometry(0.168, 0.015, 6, 8),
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

      const innerTierGeo = createBeveledPlate(
        [
          [-0.14, -0.18],
          [0.16, -0.16],
          [0.22, 0.14],
          [0.06, 0.26],
          [-0.14, 0.16],
        ],
        0.42,
        0.024,
        0.024
      );
      const outerTierGeo = createBeveledPlate(
        [
          [-0.08, -0.22],
          [0.14, -0.18],
          [0.24, 0.18],
          [0.1, 0.32],
          [-0.06, 0.2],
        ],
        0.38,
        0.02,
        0.02
      );
      const goldChannelGeo = createBeveledBox(0.036, 0.34, 0.34, 0.008);

      for (const side of [-1, 1]) {
        const shieldGroup = new THREE.Group();
        shieldGroup.position.set(side * (spec.shoulderX + 0.1), 0.66, 0.0);
        shieldGroup.rotation.z = -side * 0.2;
        chassisArmorAnchor.add(shieldGroup);

        const innerGoldTier = new THREE.Mesh(innerTierGeo, dysonGoldMat);
        if (side < 0) innerGoldTier.scale.x = -1;
        shieldGroup.add(innerGoldTier);

        const outerWhiteTier = new THREE.Mesh(outerTierGeo, dysonPearlMat);
        if (side < 0) outerWhiteTier.scale.x = -1;
        outerWhiteTier.position.set(side * 0.11, 0.04, 0.02);
        outerWhiteTier.rotation.z = -side * 0.1;
        shieldGroup.add(outerWhiteTier);

        const goldChannel = new THREE.Mesh(goldChannelGeo, dysonGoldGlowMat);
        goldChannel.position.set(side * 0.19, 0.04, 0.02);
        goldChannel.rotation.z = -side * 0.16;
        shieldGroup.add(goldChannel);
      }
    }

    // ========================================================================
    // SLOT 3: BACK UNIT (`back_unit` — 5 Sculpted Hard-Surface Back Packs)
    // ========================================================================
    const backGearId = equippedGear.back_unit;
    const backConfig = backGearId ? EQUIPMENT[backGearId] : undefined;
    const backStyle: GearVisualStyle | undefined = backConfig?.visualStyle;
    const backZ = spec.packZ - 0.12;

    if (backStyle === 'jet_wings') {
      // Swept multi-tiered vector-thruster airfoil wing-blades + lathed engine pods
      const wingAlloyMat = mkGearMat({
        color: '#dde6f0',
        map: cleanMicro.albedoDetailMap,
        bumpMap: cleanMicro.bumpMap,
        bumpScale: 0.03,
        roughnessMap: cleanMicro.roughnessMap,
        roughness: 0.36,
        metalness: 0.68,
      });
      const wingDarkMat = mkGearMat({
        color: '#1c2434',
        roughness: 0.32,
        metalness: 0.86,
      });
      const plasmaEdgeMat = mkGearMat({
        color: '#e0f2fe',
        emissive: '#38bdf8',
        emissiveIntensity: 2.4,
        roughness: 0.1,
        metalness: 0.15,
      });
      jetWingGlowMats.push(plasmaEdgeMat);

      const mainBladeGeo = createBeveledPlate(
        [
          [0, -0.14],
          [0.88, 0.28],
          [0.74, 0.44],
          [0.24, 0.26],
          [0, 0.14],
        ],
        0.048,
        0.012,
        0.012
      );
      const subBladeGeo = createBeveledPlate(
        [
          [0.04, -0.18],
          [0.64, -0.26],
          [0.54, -0.12],
          [0.04, -0.06],
        ],
        0.036,
        0.009,
        0.009
      );
      const trailBladeGeo = createBeveledPlate(
        [
          [0.08, -0.15],
          [0.95, 0.24],
          [0.86, 0.3],
          [0.08, -0.08],
        ],
        0.02,
        0.005,
        0.005
      );
      const thrusterPodGeo = createLathedComponent(
        [
          [0.0, 0.0],
          [0.055, 0.02],
          [0.082, 0.12],
          [0.072, 0.28],
          [0.088, 0.32],
          [0.058, 0.32],
        ],
        12
      );

      for (const side of [-1, 1]) {
        const wingPivot = new THREE.Group();
        wingPivot.position.set(side * 0.2, 0.56, backZ);
        wingPivot.rotation.y = -side * 0.32;
        wingPivot.rotation.z = side * 0.12;
        backUnitAnchor.add(wingPivot);

        const mainBlade = new THREE.Mesh(mainBladeGeo, wingAlloyMat);
        if (side < 0) mainBlade.scale.x = -1;
        wingPivot.add(mainBlade);

        const subBlade = new THREE.Mesh(subBladeGeo, wingDarkMat);
        if (side < 0) subBlade.scale.x = -1;
        wingPivot.add(subBlade);

        const thrusterPod = new THREE.Mesh(thrusterPodGeo, wingDarkMat);
        thrusterPod.rotation.x = -Math.PI / 2;
        thrusterPod.position.set(side * 0.32, 0.04, 0.12);
        wingPivot.add(thrusterPod);

        const thrusterGlow = new THREE.Mesh(
          new THREE.CylinderGeometry(0.05, 0.024, 0.14, 10),
          plasmaEdgeMat
        );
        thrusterGlow.rotation.x = Math.PI / 2;
        thrusterGlow.position.set(side * 0.32, 0.04, -0.23);
        wingPivot.add(thrusterGlow);

        const trailBlade = new THREE.Mesh(trailBladeGeo, plasmaEdgeMat);
        if (side < 0) trailBlade.scale.x = -1;
        trailBlade.position.set(0, -0.02, -0.04);
        wingPivot.add(trailBlade);
      }
    } else if (backStyle === 'funnel_bits') {
      // 2 Autonomous Hovering Funnel Bit Turrets orbiting smoothly left & right of shoulders
      const funnelHullMat = mkGearMat({
        color: '#25213e',
        map: cleanMicro.albedoDetailMap,
        bumpMap: cleanMicro.bumpMap,
        bumpScale: 0.03,
        roughnessMap: cleanMicro.roughnessMap,
        roughness: 0.36,
        metalness: 0.84,
      });
      const funnelTrimMat = mkGearMat({
        color: '#d4dfec',
        roughness: 0.28,
        metalness: 0.74,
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

      const dockRack = new THREE.Mesh(
        createBeveledBox(0.46, 0.11, 0.095, 0.015),
        funnelHullMat
      );
      dockRack.position.set(0, 0.66, backZ);
      backUnitAnchor.add(dockRack);

      const dockGlow = new THREE.Mesh(
        createBeveledBox(0.32, 0.036, 0.11, 0.006),
        funnelGlowMat
      );
      dockGlow.position.set(0, 0.66, backZ);
      backUnitAnchor.add(dockGlow);

      const bitHullGeo = createBeveledPlate(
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
      );
      const bitWingGeo = createBeveledPlate(
        [
          [0, -0.014],
          [0.15, -0.01],
          [0.12, 0.016],
          [0, 0.02],
        ],
        0.24,
        0.005,
        0.005
      );
      const bitCoreGeo = createBeveledBox(0.056, 0.036, 0.3, 0.006);

      const buildFunnelBit = (): THREE.Group => {
        const bit = new THREE.Group();
        bit.add(new THREE.Mesh(bitHullGeo, funnelHullMat));

        for (const ws of [-1, 1]) {
          const w = new THREE.Mesh(bitWingGeo, funnelTrimMat);
          if (ws < 0) w.scale.x = -1;
          w.position.set(ws * 0.08, 0.01, -0.02);
          w.rotation.z = -ws * 0.36;
          bit.add(w);
        }

        const core = new THREE.Mesh(bitCoreGeo, funnelGlowMat);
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
      // Dual shoulder-mounted armored 6-tube micro-missile pods (clean satin alloy + beveled casing)
      const podArmorMat = mkGearMat({
        color: '#4b5c73',
        map: wornMicro.albedoDetailMap,
        bumpMap: wornMicro.bumpMap,
        bumpScale: 0.036,
        roughnessMap: wornMicro.roughnessMap,
        roughness: 0.45,
        metalness: 0.78,
      });
      const tubeDarkMat = mkGearMat({
        color: '#151c28',
        roughness: 0.42,
        metalness: 0.84,
      });
      const warheadGlowMat = mkGearMat({
        color: '#ffedd5',
        emissive: '#fb923c',
        emissiveIntensity: 2.45,
        roughness: 0.14,
        metalness: 0.2,
      });

      const mountArmGeo = createBeveledBox(0.075, 0.34, 0.09, 0.012);
      const podCasingGeo = createBeveledPlate(
        [
          [-0.17, -0.11],
          [0.17, -0.11],
          [0.18, 0.09],
          [0.13, 0.13],
          [-0.13, 0.13],
          [-0.18, 0.09],
        ],
        0.32,
        0.022,
        0.022
      );
      const facePlateGeo = createBeveledBox(0.3, 0.2, 0.03, 0.006);
      const tubeRimGeo = new THREE.CylinderGeometry(0.038, 0.038, 0.04, 10);
      const warheadGeo = new THREE.ConeGeometry(0.028, 0.075, 8);

      for (const side of [-1, 1]) {
        const arm = new THREE.Mesh(mountArmGeo, tubeDarkMat);
        arm.position.set(side * (spec.shoulderX * 0.65), 0.72, backZ + 0.04);
        arm.rotation.z = -side * 0.38;
        backUnitAnchor.add(arm);

        const podGroup = new THREE.Group();
        podGroup.position.set(side * (spec.shoulderX + 0.04), 0.96, backZ + 0.08);
        podGroup.rotation.x = -0.14;
        podGroup.rotation.y = side * 0.06;
        backUnitAnchor.add(podGroup);

        podGroup.add(new THREE.Mesh(podCasingGeo, podArmorMat));

        const facePlate = new THREE.Mesh(facePlateGeo, tubeDarkMat);
        facePlate.position.set(0, 0, 0.165);
        podGroup.add(facePlate);

        for (let row = 0; row < 2; row++) {
          for (let col = 0; col < 3; col++) {
            const mx = (col - 1) * 0.095;
            const my = (row - 0.5) * 0.095;

            const tubeRim = new THREE.Mesh(tubeRimGeo, tubeDarkMat);
            tubeRim.rotation.x = Math.PI / 2;
            tubeRim.position.set(mx, my, 0.18);
            podGroup.add(tubeRim);

            const warhead = new THREE.Mesh(warheadGeo, warheadGlowMat);
            warhead.rotation.x = Math.PI / 2;
            warhead.position.set(mx, my, 0.215);
            podGroup.add(warhead);
          }
        }
      }
    } else if (backStyle === 'dyson_halo') {
      // LEGENDARY: Segmented beveled Golden-Cyan Dyson Halo Ring + 4 orbiting plasma prisms
      const dysonGoldMat = mkGearMat({
        color: '#e6b64c',
        emissive: '#a16207',
        emissiveIntensity: 0.24,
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

      const spinePylon = new THREE.Mesh(
        createLathedComponent(
          [
            [0.0, 0.0],
            [0.068, 0.0],
            [0.052, 0.2],
            [0.06, 0.26],
            [0.042, 0.42],
            [0.0, 0.42],
          ],
          10
        ),
        dysonGoldMat
      );
      spinePylon.position.set(0, 0.5, backZ - 0.02);
      spinePylon.rotation.x = -0.25;
      backUnitAnchor.add(spinePylon);

      const haloCenter = new THREE.Group();
      haloCenter.position.set(0, 0.88, backZ - 0.16);
      backUnitAnchor.add(haloCenter);

      // Segmented beveled golden Dyson collector arc ring (6 precision chamfered segments!)
      const spinGroup = new THREE.Group();
      haloCenter.add(spinGroup);
      dysonHaloSpinGroup = spinGroup;

      const segCount = 6;
      const segStep = (Math.PI * 2) / segCount;
      const finGeo = createBeveledPlate(
        [
          [-0.045, -0.025],
          [0.065, -0.015],
          [0.065, 0.015],
          [-0.045, 0.025],
        ],
        0.045,
        0.007,
        0.007
      );
      for (let i = 0; i < segCount; i++) {
        const a0 = i * segStep + 0.06;
        const a1 = (i + 1) * segStep - 0.06;
        const arcGeo = createSegmentedHaloArc(0.57, 0.66, a0, a1, 0.036, 0.008, 6);
        spinGroup.add(new THREE.Mesh(arcGeo, dysonGoldMat));

        const midA = (a0 + a1) * 0.5;
        const fin = new THREE.Mesh(finGeo, dysonGoldMat);
        fin.position.set(Math.cos(midA) * 0.69, Math.sin(midA) * 0.69, 0);
        fin.rotation.z = midA;
        spinGroup.add(fin);
      }

      const innerCyanRing = new THREE.Mesh(
        new THREE.TorusGeometry(0.52, 0.018, 8, 36),
        dysonCyanMat
      );
      spinGroup.add(innerCyanRing);

      const orbitGroup = new THREE.Group();
      haloCenter.add(orbitGroup);
      dysonHaloOrbitGroup = orbitGroup;

      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * Math.PI * 2;
        const node = new THREE.Group();
        node.position.set(Math.cos(a) * 0.79, Math.sin(a) * 0.79, 0.04);

        const prism = new THREE.Mesh(
          new THREE.OctahedronGeometry(0.072, 0),
          i % 2 === 0 ? dysonSolarMat : dysonCyanMat
        );
        prism.scale.set(0.75, 1.35, 0.75);
        prism.rotation.z = a + Math.PI / 2;
        node.add(prism);

        orbitGroup.add(node);
      }
    } else if (backStyle === 'orbital_array') {
      // LEGENDARY: Twin tall hovering vertical obsidian-gold orbital laser pylons
      const arrayObsidianMat = mkGearMat({
        color: '#1b1630',
        map: cleanMicro.albedoDetailMap,
        bumpMap: cleanMicro.bumpMap,
        bumpScale: 0.032,
        roughnessMap: cleanMicro.roughnessMap,
        roughness: 0.36,
        metalness: 0.86,
      });
      const arrayGoldMat = mkGearMat({
        color: '#e6b64c',
        emissive: '#78350f',
        emissiveIntensity: 0.16,
        roughness: 0.22,
        metalness: 0.9,
      });
      const arrayVioletGlowMat = mkGearMat({
        color: '#fae8ff',
        emissive: '#e879f9',
        emissiveIntensity: 1.45,
        roughness: 0.1,
        metalness: 0.18,
      });
      const arrayGoldTipMat = mkGearMat({
        color: '#fef08a',
        emissive: '#f59e0b',
        emissiveIntensity: 1.5,
        roughness: 0.12,
        metalness: 0.25,
      });
      orbitalPylonGlowMats.push(arrayVioletGlowMat, arrayGoldTipMat);

      const relayBridge = new THREE.Mesh(
        createBeveledBox(0.52, 0.11, 0.095, 0.014),
        arrayObsidianMat
      );
      relayBridge.position.set(0, 0.64, backZ);
      backUnitAnchor.add(relayBridge);

      const relayStrip = new THREE.Mesh(
        createBeveledBox(0.38, 0.034, 0.11, 0.006),
        arrayVioletGlowMat
      );
      relayStrip.position.set(0, 0.64, backZ);
      backUnitAnchor.add(relayStrip);

      const flangeGeo = createBeveledPlate(
        [
          [-0.014, -0.46],
          [0.014, -0.46],
          [0.02, 0.44],
          [-0.012, 0.48],
        ],
        0.13,
        0.006,
        0.006
      );
      const laserVeinGeo = createBeveledBox(0.04, 0.84, 0.15, 0.006);

      const buildOrbitalPylon = (): THREE.Group => {
        const pylon = new THREE.Group();

        const shaft = new THREE.Mesh(
          new THREE.CylinderGeometry(0.055, 0.082, 1.08, 6),
          arrayObsidianMat
        );
        pylon.add(shaft);

        for (const fs of [-1, 1]) {
          const flange = new THREE.Mesh(flangeGeo, arrayGoldMat);
          if (fs < 0) flange.scale.x = -1;
          flange.position.set(fs * 0.068, 0.02, 0);
          pylon.add(flange);
        }

        pylon.add(new THREE.Mesh(laserVeinGeo, arrayVioletGlowMat));

        for (const ry of [-0.26, 0.28]) {
          const ring = new THREE.Mesh(
            new THREE.TorusGeometry(0.105, 0.016, 6, 16),
            arrayGoldMat
          );
          ring.rotation.x = Math.PI / 2;
          ring.position.y = ry;
          pylon.add(ring);
        }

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
    // SLOT 4: TACTICAL CHIP (`tactical_chip` — Shoulder Holo Telemetry)
    // ========================================================================
    const chipGearId = equippedGear.tactical_chip;
    const chipConfig = chipGearId ? EQUIPMENT[chipGearId] : undefined;

    if (chipConfig && chipConfig.visualStyle === 'chip_singularity') {
      const emitterBaseMat = mkGearMat({
        color: '#f1f5f9',
        roughness: 0.26,
        metalness: 0.72,
      });
      const emitterGoldMat = mkGearMat({
        color: '#e6b64c',
        emissive: '#78350f',
        emissiveIntensity: 0.15,
        roughness: 0.22,
        metalness: 0.9,
      });

      const mountX = spec.shoulderX + 0.08;
      const mountY = 0.84;
      const mountZ = 0.06;

      const pod = new THREE.Mesh(
        createLathedComponent(
          [
            [0.0, 0.0],
            [0.066, 0.0],
            [0.056, 0.055],
            [0.044, 0.08],
            [0.0, 0.08],
          ],
          10
        ),
        emitterBaseMat
      );
      pod.position.set(mountX, mountY - 0.035, mountZ);
      tacticalChipAnchor.add(pod);

      const podTrim = new THREE.Mesh(
        new THREE.TorusGeometry(0.055, 0.012, 6, 12),
        emitterGoldMat
      );
      podTrim.rotation.x = Math.PI / 2;
      podTrim.position.set(mountX, mountY + 0.03, mountZ);
      tacticalChipAnchor.add(podTrim);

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

      const outerBoxGeo = new THREE.BoxGeometry(0.19, 0.19, 0.19);
      const outerEdgesGeo = new THREE.EdgesGeometry(outerBoxGeo);
      outerBoxGeo.dispose();
      const outerWireMat = new THREE.LineBasicMaterial({
        color: '#fde047',
        transparent: true,
        opacity: 0.92,
      });
      cubeGroup.add(new THREE.LineSegments(outerEdgesGeo, outerWireMat));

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

      const innerCube = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.068, 0),
        cyanHoloMat
      );
      cubeGroup.add(innerCube);
      singularityInnerCube = innerCube;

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
        color: '#1c2434',
        roughness: 0.3,
        metalness: 0.88,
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

      const pod = new THREE.Mesh(
        createLathedComponent(
          [
            [0.0, 0.0],
            [0.068, 0.0],
            [0.056, 0.06],
            [0.046, 0.085],
            [0.0, 0.085],
          ],
          10
        ),
        emitterBaseMat
      );
      pod.position.set(mountX, mountY - 0.04, mountZ);
      tacticalChipAnchor.add(pod);

      const lens = new THREE.Mesh(
        new THREE.CylinderGeometry(0.036, 0.036, 0.025, 10),
        emitterLedMat
      );
      lens.position.set(mountX, mountY + 0.045, mountZ);
      tacticalChipAnchor.add(lens);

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

      const tickGeo = createBeveledBox(0.042, 0.012, 0.016, 0.003);
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * Math.PI * 2;
        const tick = new THREE.Mesh(tickGeo, holoMat);
        tick.position.set(Math.cos(a) * 0.175, 0, Math.sin(a) * 0.175);
        tick.rotation.y = -a;
        holoGroup.add(tick);
      }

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
    orbitGroup.position.y = 1.38;
    forgingStarsAnchor.add(orbitGroup);
    forgingOrbitGroup = orbitGroup;

    const orbitRadius = activeSpec.id === 'titan_x' ? 1.06 : 0.92;
    const pipGeo = new THREE.OctahedronGeometry(0.072, 0);
    const pipRimGeo = totalRank >= 6 ? new THREE.TorusGeometry(0.088, 0.008, 6, 14) : null;

    for (let i = 0; i < pipCount; i++) {
      const a = (i / pipCount) * Math.PI * 2;
      const holder = new THREE.Group();
      holder.position.set(Math.cos(a) * orbitRadius, 0, Math.sin(a) * orbitRadius);

      const diamond = new THREE.Mesh(pipGeo, i % 2 === 0 ? pipGoldMat : pipAccentMat);
      diamond.scale.set(0.75, 1.38, 0.75);
      holder.add(diamond);

      if (pipRimGeo) {
        const pipRim = new THREE.Mesh(pipRimGeo, pipGoldMat);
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

    // TIER 1 (Lv.4–6, EVO I): Shoulder Holo Chevrons + Core Bloom + Forearm Emitters
    const evoChevMat = new THREE.MeshBasicMaterial({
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

      shoulderStack.add(new THREE.Mesh(chevGeo, evoChevMat));

      if (tier >= 2) {
        const upperChev = new THREE.Mesh(chevGeo, evoChevMat);
        upperChev.position.y = 0.13;
        upperChev.scale.setScalar(0.78);
        shoulderStack.add(upperChev);
      }
    }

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
      new THREE.TorusGeometry(0.088, 0.014, 6, 16),
      forearmEmitMat
    );
    rRing.position.set(0.035, -0.02, 0.3);
    armsEvoAnchor.add(rRing);

    const lRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.084, 0.014, 6, 16),
      forearmEmitMat
    );
    lRing.rotation.y = -0.72;
    lRing.position.set(-0.22 - (spec.weaponX - 0.28) * 0.7, -0.04, 0.4);
    armsEvoAnchor.add(lRing);

    // TIER 2 (Lv.7–9, EVO II): Swept Translucent Holographic Dorsal Energy Wings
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

      const pipGeo = createBeveledBox(0.15, 0.018, 0.04, 0.004);
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        const pip = new THREE.Mesh(pipGeo, secRingMat);
        pip.position.set(Math.cos(a) * 1.44, 0, Math.sin(a) * 1.44);
        pip.rotation.y = -a + Math.PI / 2;
        groundRingGroup.add(pip);
      }
    }

    // TIER 3 (Lv.10+, APEX): Golden-Cyan Apex Ascension Aura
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

      const orbitGroup = new THREE.Group();
      orbitGroup.position.y = 1.65;
      worldEvoAnchor.add(orbitGroup);
      evoApexOrbitGroup = orbitGroup;

      const shardGeo = new THREE.OctahedronGeometry(0.145, 0);
      const shardHaloGeo = new THREE.TorusGeometry(0.16, 0.014, 6, 16);
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * Math.PI * 2;
        const shardHolder = new THREE.Group();
        shardHolder.position.set(Math.cos(a) * 1.42, 0, Math.sin(a) * 1.42);

        const shard = new THREE.Mesh(shardGeo, i % 2 === 0 ? apexGoldMat : apexCyanMat);
        shard.scale.set(0.58, 1.85, 0.58);
        shardHolder.add(shard);

        const shardHalo = new THREE.Mesh(
          shardHaloGeo,
          i % 2 === 0 ? apexRingCyanMat : apexRingGoldMat
        );
        shardHalo.rotation.x = Math.PI / 2;
        shardHolder.add(shardHalo);

        orbitGroup.add(shardHolder);
        evoApexShards.push(shardHolder);
      }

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

      const spikeGeo = new THREE.ConeGeometry(0.055, 0.24, 4);
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        const spike = new THREE.Mesh(spikeGeo, apexRingGoldMat);
        spike.position.set(Math.cos(a) * 1.66, 0, Math.sin(a) * 1.66);
        spike.rotation.z = -Math.PI / 2;
        spike.rotation.y = -a;
        apexRingGroup.add(spike);
      }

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
    const strideFreq =
      currentMechId === 'titan_x' ? 9.8 : currentMechId === 'valkyrie_9' ? 13.0 : 11.8;
    const strideAmp = Math.min(1, speed) * activeSpec.strideAmpScale;
    const swing = Math.sin(time * strideFreq) * 0.68 * strideAmp;
    leftLegPivot.rotation.x = isDashing ? -0.48 : swing;
    rightLegPivot.rotation.x = isDashing ? 0.38 : -swing;

    // Dynamic forward lean & gait bob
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

    // --- Live Base Solaris Hover Mirror Fins & Segmented Halo Arc ---
    if (solarisMirrorLeft && solarisMirrorRight) {
      const hoverY = 0.34 + Math.sin(time * 2.4) * 0.042;
      const sway = Math.sin(time * 1.9) * 0.05;
      const dashFlare = isDashing ? 0.22 : 0;
      solarisMirrorLeft.position.y = hoverY;
      solarisMirrorRight.position.y = 0.34 + Math.sin(time * 2.4 + 0.9) * 0.042;
      solarisMirrorLeft.rotation.y = 0.36 + sway + dashFlare;
      solarisMirrorRight.rotation.y = -0.36 - sway - dashFlare;
    }
    if (solarisBaseHaloArc) {
      solarisBaseHaloArc.position.y = 0.44 + Math.sin(time * 2.0) * 0.028;
      solarisBaseHaloArc.rotation.z = Math.sin(time * 1.1) * 0.07;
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
        const pulse = 1.25 + Math.sin(time * 4.6) * 0.22;
        for (const mat of orbitalPylonGlowMats) {
          mat.emissiveIntensity = Math.min(1.6, pulse);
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

    // Illuminated 3D Holographic Mech-Bay Turntable Ring (prominent when grounded/Armory,
    // gracefully attenuated while sprinting/dashing in active combat)
    const speedClamp = Math.max(0, Math.min(1, (speed - 0.06) / 0.48));
    const idleShowcaseFactor = isDashing ? 0.06 : 1.0 - speedClamp * 0.72;
    turntableOuterArcGroup.rotation.y = time * 0.34;
    turntableInnerArcGroup.rotation.y = -time * 0.56;
    turntableCalibDisc.rotation.y = time * 0.08;
    turntableCalibMat.opacity =
      (0.32 + 0.44 * idleShowcaseFactor) * (0.94 + Math.sin(time * 2.4) * 0.06);
    turntableOuterMat.opacity = 0.24 + 0.32 * idleShowcaseFactor;
    turntableInnerMat.opacity = 0.22 + 0.28 * idleShowcaseFactor;
    turntableConeMat.uniforms.uTime.value = time;
    const coneOpacity = isDashing ? 0.0 : 0.035 + 0.145 * idleShowcaseFactor;
    turntableConeMat.uniforms.uOpacity.value = coneOpacity;
    turntableLightCone.visible = coneOpacity > 0.01;

    // Ground reticle, directional chevron & shield collar
    groundReticleMat.uniforms.uTime.value = time;
    aimChevron.position.z = 1.06 + Math.sin(time * 5.0) * 0.04;
    chevronMat.opacity = 0.68 + Math.sin(time * 5.0) * 0.14;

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
