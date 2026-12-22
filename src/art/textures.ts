// ============================================================================
// LAST BEACON: ASHES OF TERRA (《最后信标：地球余烬》)
// Procedural PBR CanvasTexture Generators & Cache (Zero External Assets)
// ============================================================================

import * as THREE from 'three';

export interface PBRTextureSet {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
}

const textureCache = new Map<string, THREE.CanvasTexture>();
const pbrCache = new Map<string, PBRTextureSet>();
const armorSharedMaps = new Map<string, { bumpMap: THREE.CanvasTexture; roughnessMap: THREE.CanvasTexture }>();

// ============================================================================
// Deterministic PRNG, Noise & Color Helpers
// ============================================================================

/** Deterministic Mulberry32 PRNG so procedural textures are crisp and reproducible */
function createSeededRng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hash2D(ix: number, iy: number, seed: number): number {
  let n = Math.imul(ix, 374761393) + Math.imul(iy, 668265263) + Math.imul(seed, 1442695041);
  n = (n ^ (n >>> 13)) | 0;
  n = Math.imul(n, 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}

function smoothstep(t: number): number {
  return t * t * (3 - 2 * t);
}

/** Seamless periodic 2D value noise in [0, 1] over [0, period) */
function tileableNoise2D(x: number, y: number, period: number, seed: number): number {
  const fx = Math.floor(x);
  const fy = Math.floor(y);
  const tx = smoothstep(x - fx);
  const ty = smoothstep(y - fy);

  const x0 = ((fx % period) + period) % period;
  const y0 = ((fy % period) + period) % period;
  const x1 = (x0 + 1) % period;
  const y1 = (y0 + 1) % period;

  const v00 = hash2D(x0, y0, seed);
  const v10 = hash2D(x1, y0, seed);
  const v01 = hash2D(x0, y1, seed);
  const v11 = hash2D(x1, y1, seed);

  const a = v00 + (v10 - v00) * tx;
  const b = v01 + (v11 - v01) * tx;
  return a + (b - a) * ty;
}

/** Seamless multi-octave fBm in [0, 1] over normalized UV [0, 1) */
function tileableFbm2D(
  u: number,
  v: number,
  basePeriod: number,
  octaves: number,
  seed: number
): number {
  let sum = 0;
  let amp = 0.5;
  let norm = 0;
  let period = basePeriod;

  for (let o = 0; o < octaves; o++) {
    sum += tileableNoise2D(u * period, v * period, period, seed + o * 97) * amp;
    norm += amp;
    amp *= 0.5;
    period *= 2;
  }
  return sum / norm;
}

/**
 * Seamless tileable 2D Worley/Voronoi cellular query.
 * Returns { f1: nearest dist, f2: second nearest dist, edge: f2 - f1, cellId }
 */
function tileableVoronoi2D(
  u: number,
  v: number,
  cells: number,
  jitter: number,
  seed: number
): { f1: number; f2: number; edge: number; cellId: number } {
  const px = u * cells;
  const py = v * cells;
  const ix = Math.floor(px);
  const iy = Math.floor(py);

  let f1 = 99;
  let f2 = 99;
  let cellId = 0;

  for (let dy = -1; dy <= 1; dy++) {
    for (let dx = -1; dx <= 1; dx++) {
      const cx = (((ix + dx) % cells) + cells) % cells;
      const cy = (((iy + dy) % cells) + cells) % cells;
      const rx = 0.5 + (hash2D(cx, cy, seed) - 0.5) * jitter;
      const ry = 0.5 + (hash2D(cx, cy, seed + 531) - 0.5) * jitter;
      const distX = ix + dx + rx - px;
      const distY = iy + dy + ry - py;
      const d = Math.hypot(distX, distY);
      if (d < f1) {
        f2 = f1;
        f1 = d;
        cellId = hash2D(cx, cy, seed + 1297);
      } else if (d < f2) {
        f2 = d;
      }
    }
  }
  return { f1, f2, edge: f2 - f1, cellId };
}

function clampByte(v: number): number {
  return Math.max(0, Math.min(255, Math.round(v)));
}

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '').trim();
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean.padEnd(6, '0').slice(0, 6);
  const num = parseInt(full, 16);
  return [(num >> 16) & 255, (num >> 8) & 255, num & 255];
}

function shadeRgb(
  rgb: [number, number, number],
  factor: number
): [number, number, number] {
  return [
    clampByte(rgb[0] * factor),
    clampByte(rgb[1] * factor),
    clampByte(rgb[2] * factor),
  ];
}

function rgbCss(rgb: [number, number, number], alpha = 1): string {
  return alpha >= 1
    ? `rgb(${rgb[0]},${rgb[1]},${rgb[2]})`
    : `rgba(${rgb[0]},${rgb[1]},${rgb[2]},${alpha})`;
}

function hashString(str: string, seed = 2166136261): number {
  let h = seed >>> 0;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function createCanvas(
  width: number,
  height: number
): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Failed to acquire 2D canvas context for procedural texture generation');
  }
  return [canvas, ctx];
}

function configureTexture(
  canvas: HTMLCanvasElement,
  options: {
    repeat?: boolean;
    srgb?: boolean;
    anisotropy?: number;
  } = {}
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = options.srgb === false ? THREE.NoColorSpace : THREE.SRGBColorSpace;
  if (options.repeat) {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
  } else {
    tex.wrapS = THREE.ClampToEdgeWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
  }
  tex.anisotropy = options.anisotropy ?? 8;
  tex.needsUpdate = true;
  return tex;
}

/** Draw a wrapped path across all 9 tile offsets for 100% seamless tiling */
function strokeWrapped(size: number, drawPath: (ox: number, oy: number) => void): void {
  for (let ox = -size; ox <= size; ox += size) {
    for (let oy = -size; oy <= size; oy += size) {
      drawPath(ox, oy);
    }
  }
}

// ============================================================================
// 1. Wasteland Terrain PBR Set (512x512 Seamless Albedo + Bump + Roughness)
// ============================================================================

/**
 * Generates a 512x512 seamless layered Mars/burnt-terracotta desert crust PBR texture set
 * with warm ochre/rust/umber strata, wind-rippled sand ridges, soft realistic dried-earth
 * fissures, and fine mineral pebble speckles. High-value warm-neutral luminance preserves
 * crisp vertex-color biome tinting across all 4 wasteland zones.
 */
export function getWastelandPBR(): PBRTextureSet {
  const key = 'wasteland_pbr_v3';
  const cached = pbrCache.get(key);
  if (cached) return cached;

  const baseSize = 256;
  const size = 512;
  const [baseMapCanvas, baseMapCtx] = createCanvas(baseSize, baseSize);
  const [baseBumpCanvas, baseBumpCtx] = createCanvas(baseSize, baseSize);
  const [baseRoughCanvas, baseRoughCtx] = createCanvas(baseSize, baseSize);

  const mapImg = baseMapCtx.createImageData(baseSize, baseSize);
  const bumpImg = baseBumpCtx.createImageData(baseSize, baseSize);
  const roughImg = baseRoughCtx.createImageData(baseSize, baseSize);

  const mapData = mapImg.data;
  const bumpData = bumpImg.data;
  const roughData = roughImg.data;

  // Pixel-synchronized heightfield: desert strata + wind ripples + soft desiccated clay fissures + fine grit
  for (let y = 0; y < baseSize; y++) {
    const v = y / baseSize;
    for (let x = 0; x < baseSize; x++) {
      const u = x / baseSize;
      const idx = (y * baseSize + x) * 4;

      // Multi-scale desert strata & iron-oxide mineral mottling
      const broad = tileableFbm2D(u, v, 4, 4, 101);
      const med = tileableFbm2D(u, v, 10, 3, 307);
      const strata = tileableFbm2D((u + broad * 0.14) % 1, (v * 2.0 + med * 0.08) % 1, 6, 3, 523);
      const grit = tileableNoise2D(u * 64, v * 64, 64, 919);

      // Meandering wind-carved aeolian sand ripples (domain-warped periodic wave)
      const warp = (broad - 0.5) * 0.46 + (med - 0.5) * 0.16;
      const ripplePhase = (v * 16.0 + u * 3.0 + warp * 5.5) * Math.PI * 2;
      const ripple = Math.sin(ripplePhase) * 0.5 + 0.5;
      // Asymmetric wind-crest profile (sharp sunlit crest, gentle leeward slope)
      const rippleStrength = Math.max(0, Math.min(1, 0.25 + (broad - 0.22) * 1.15));
      const sculptedRipple = (ripple * 0.58 + Math.pow(ripple, 2.6) * 0.42) * rippleStrength;

      // Soft, natural wind-partially-filled dried-earth fissures (subtle & organic, zero harsh cartoon spiderweb)
      const warpU = (u + (med - 0.5) * 0.06 + 1) % 1;
      const warpV = (v + (broad - 0.5) * 0.06 + 1) % 1;
      const vor = tileableVoronoi2D(warpU, warpV, 5, 0.94, 641);
      const dryPatch = Math.max(0, Math.min(1, (0.62 - broad) * 2.2));
      const fissureBreak = Math.max(0, Math.min(1, (med - 0.28) * 1.9));
      const crackMask =
        Math.max(0, Math.min(1, 1.0 - vor.edge / 0.036)) * dryPatch * (0.25 + 0.75 * fissureBreak);
      const crackDepth = crackMask * crackMask;
      const lipMask =
        Math.max(0, 1.0 - Math.abs(vor.edge - 0.056) / 0.038) * dryPatch * (0.3 + 0.7 * med);

      // Rich burnt-terracotta / warm ochre / iron-oxide strata base (high-value so vertex biome colors stay vibrant)
      let r = 220 + (broad - 0.5) * 34 + (strata - 0.5) * 24 + (med - 0.5) * 18 + (grit - 0.5) * 14;
      let g = 191 + (broad - 0.5) * 28 + (strata - 0.5) * 16 + (med - 0.5) * 15 + (grit - 0.5) * 12;
      let b = 164 + (broad - 0.5) * 22 + (strata - 0.5) * 10 + (med - 0.5) * 12 + (grit - 0.5) * 10;

      // Subtle rust-ochre vs dusty-umber mineral drift patches
      const rustShift = (strata - 0.5) * 18;
      r += rustShift;
      g -= rustShift * 0.15;
      b -= rustShift * 0.45;

      // Subtle per-plate clay variation
      const plateTint = (vor.cellId - 0.5) * 9 * dryPatch;
      r += plateTint * 1.05;
      g += plateTint * 0.88;
      b += plateTint * 0.72;

      // Sunlit ochre sand-ripple crests & warm sienna troughs
      const rippleDelta = (sculptedRipple - 0.44) * 30;
      r += rippleDelta * 1.08;
      g += rippleDelta * 0.90;
      b += rippleDelta * 0.70;

      // Subtle sun-baked rim beside dry clay fissures
      r += lipMask * 9;
      g += lipMask * 7.5;
      b += lipMask * 5.5;

      // Soft warm-umber shadowed fissure interior (never harsh black)
      const crackDarken = 1.0 - crackDepth * 0.17;
      r *= crackDarken;
      g *= crackDarken * (1.0 - crackDepth * 0.05);
      b *= crackDarken * (1.0 - crackDepth * 0.08);

      mapData[idx] = clampByte(r);
      mapData[idx + 1] = clampByte(g);
      mapData[idx + 2] = clampByte(b);
      mapData[idx + 3] = 255;

      // Height / Bump map
      const h =
        134 +
        (broad - 0.5) * 30 +
        (med - 0.5) * 24 +
        (sculptedRipple - 0.5) * 62 +
        (grit - 0.5) * 24 +
        lipMask * 14 -
        crackDepth * 44;
      const hb = clampByte(h);
      bumpData[idx] = hb;
      bumpData[idx + 1] = hb;
      bumpData[idx + 2] = hb;
      bumpData[idx + 3] = 255;

      // Roughness map: dusty hollows matte (~238), wind-polished quartz sand crests slightly smoother (~184)
      const rough =
        218 -
        sculptedRipple * 26 +
        (grit - 0.5) * 20 +
        crackDepth * 24 -
        lipMask * 10;
      const rb = clampByte(rough);
      roughData[idx] = rb;
      roughData[idx + 1] = rb;
      roughData[idx + 2] = rb;
      roughData[idx + 3] = 255;
    }
  }

  baseMapCtx.putImageData(mapImg, 0, 0);
  baseBumpCtx.putImageData(bumpImg, 0, 0);
  baseRoughCtx.putImageData(roughImg, 0, 0);

  // Upscale smooth pixel strata to 512x512 for razor-sharp mineral pebbles & subtle sand-drift layering
  const [mapCanvas, mapCtx] = createCanvas(size, size);
  const [bumpCanvas, bumpCtx] = createCanvas(size, size);
  const [roughCanvas, roughCtx] = createCanvas(size, size);
  mapCtx.imageSmoothingEnabled = true;
  bumpCtx.imageSmoothingEnabled = true;
  roughCtx.imageSmoothingEnabled = true;
  mapCtx.drawImage(baseMapCanvas, 0, 0, size, size);
  bumpCtx.drawImage(baseBumpCanvas, 0, 0, size, size);
  roughCtx.drawImage(baseRoughCanvas, 0, 0, size, size);

  const rng = createSeededRng(214709);

  // Soft wind-blown ochre & rust dust streaks for natural Mars strata depth
  for (let i = 0; i < 24; i++) {
    const sx = rng() * size;
    const sy = rng() * size;
    const w = 60 + rng() * 140;
    const h = 10 + rng() * 24;
    const warm = rng() > 0.45;
    const drawStreak = (ox: number, oy: number) => {
      const grad = mapCtx.createRadialGradient(sx + ox, sy + oy, 2, sx + ox, sy + oy, w * 0.55);
      grad.addColorStop(0, warm ? 'rgba(232, 174, 126, 0.14)' : 'rgba(138, 86, 58, 0.12)');
      grad.addColorStop(1, 'rgba(138, 86, 58, 0.0)');
      mapCtx.save();
      mapCtx.translate(sx + ox, sy + oy);
      mapCtx.rotate(-0.18 + (rng() - 0.5) * 0.14);
      mapCtx.scale(1, h / w);
      mapCtx.fillStyle = grad;
      mapCtx.beginPath();
      mapCtx.arc(0, 0, w * 0.55, 0, Math.PI * 2);
      mapCtx.fill();
      mapCtx.restore();
    };
    strokeWrapped(size, drawStreak);
  }

  // Delicate, partially sand-filled dried-earth micro-fissures (soft warm umber, never harsh black lines)
  mapCtx.lineCap = 'round';
  mapCtx.lineJoin = 'round';
  bumpCtx.lineCap = 'round';
  bumpCtx.lineJoin = 'round';

  for (let i = 0; i < 10; i++) {
    let cx = rng() * size;
    let cy = rng() * size;
    let angle = rng() * Math.PI * 2;
    const segments = 3 + Math.floor(rng() * 4);
    const pts: Array<[number, number]> = [[cx, cy]];
    for (let s = 0; s < segments; s++) {
      angle += (rng() - 0.5) * 0.85;
      const step = 9 + rng() * 15;
      cx += Math.cos(angle) * step;
      cy += Math.sin(angle) * step;
      pts.push([cx, cy]);
    }
    const width = 0.8 + rng() * 0.9;
    strokeWrapped(size, (ox, oy) => {
      // Soft sunlit silt rim
      mapCtx.strokeStyle = 'rgba(248, 224, 194, 0.18)';
      mapCtx.lineWidth = width + 1.4;
      mapCtx.beginPath();
      pts.forEach(([px, py], idx) => {
        if (idx === 0) mapCtx.moveTo(px + ox + 1.0, py + oy + 0.8);
        else mapCtx.lineTo(px + ox + 1.0, py + oy + 0.8);
      });
      mapCtx.stroke();

      // Gentle burnt-umber desiccation seam
      mapCtx.strokeStyle = 'rgba(104, 66, 44, 0.24)';
      mapCtx.lineWidth = width;
      mapCtx.beginPath();
      pts.forEach(([px, py], idx) => {
        if (idx === 0) mapCtx.moveTo(px + ox, py + oy);
        else mapCtx.lineTo(px + ox, py + oy);
      });
      mapCtx.stroke();

      // Subtle recessed groove in bump map
      bumpCtx.strokeStyle = 'rgba(42, 42, 42, 0.44)';
      bumpCtx.lineWidth = width + 0.4;
      bumpCtx.beginPath();
      pts.forEach(([px, py], idx) => {
        if (idx === 0) bumpCtx.moveTo(px + ox, py + oy);
        else bumpCtx.lineTo(px + ox, py + oy);
      });
      bumpCtx.stroke();
    });
  }

  // Scattered fine mineral pebble speckles: basalt chips, iron-oxide gravel & sunlit quartz grit
  for (let i = 0; i < 760; i++) {
    const px = rng() * size;
    const py = rng() * size;
    const rx = 0.9 + rng() * 2.7;
    const ry = rx * (0.55 + rng() * 0.5);
    const rot = rng() * Math.PI;
    const kind = rng();

    const pebbleColor =
      kind < 0.30
        ? 'rgba(84, 62, 50, 0.48)' // weathered basalt chip
        : kind < 0.68
          ? 'rgba(176, 118, 86, 0.44)' // burnt-terracotta ironstone gravel
          : 'rgba(246, 226, 198, 0.42)'; // pale sunlit quartz grain
    const bumpVal = kind < 0.30 ? 204 : kind < 0.68 ? 192 : 226;
    const roughVal = kind < 0.30 ? 152 : 178;

    const drawPebble = (ox: number, oy: number) => {
      // Soft ambient contact darkening beneath stone
      mapCtx.fillStyle = 'rgba(72, 46, 32, 0.22)';
      mapCtx.beginPath();
      mapCtx.ellipse(px + ox + 0.9, py + oy + 1.0, rx * 1.05, ry * 1.05, rot, 0, Math.PI * 2);
      mapCtx.fill();

      // Pebble face
      mapCtx.fillStyle = pebbleColor;
      mapCtx.beginPath();
      mapCtx.ellipse(px + ox, py + oy, rx, ry, rot, 0, Math.PI * 2);
      mapCtx.fill();

      // Raised bump stone
      bumpCtx.fillStyle = `rgba(${bumpVal},${bumpVal},${bumpVal},0.62)`;
      bumpCtx.beginPath();
      bumpCtx.ellipse(px + ox, py + oy, rx, ry, rot, 0, Math.PI * 2);
      bumpCtx.fill();

      // Smoother mineral facet in roughness map
      roughCtx.fillStyle = `rgba(${roughVal},${roughVal},${roughVal},0.52)`;
      roughCtx.beginPath();
      roughCtx.ellipse(px + ox, py + oy, rx, ry, rot, 0, Math.PI * 2);
      roughCtx.fill();
    };
    const margin = rx + 3;
    if (px > margin && px < size - margin && py > margin && py < size - margin) {
      drawPebble(0, 0);
    } else {
      strokeWrapped(size, drawPebble);
    }
  }

  const map = configureTexture(mapCanvas, { repeat: true, srgb: true, anisotropy: 8 });
  const bumpMap = configureTexture(bumpCanvas, { repeat: true, srgb: false, anisotropy: 8 });
  const roughnessMap = configureTexture(roughCanvas, { repeat: true, srgb: false, anisotropy: 8 });

  map.repeat.set(16, 16);
  bumpMap.repeat.set(16, 16);
  roughnessMap.repeat.set(16, 16);

  const set: PBRTextureSet = { map, bumpMap, roughnessMap };
  pbrCache.set(key, set);
  return set;
}

/** Backwards-compatible diffuse getter backed by getWastelandPBR() */
export function getWastelandGroundTexture(): THREE.CanvasTexture {
  return getWastelandPBR().map;
}

/** Backwards-compatible bump getter backed by getWastelandPBR() */
export function getWastelandBumpTexture(): THREE.CanvasTexture {
  return getWastelandPBR().bumpMap;
}

// ============================================================================
// 2. Sci-Fi Military Armor PBR Set (512x512 Brushed Titanium + Seams + Bolts)
// ============================================================================

/** Helper to draw a chamfered rectangular armor plate path */
function traceChamferRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  c: number
): void {
  ctx.beginPath();
  ctx.moveTo(x + c, y);
  ctx.lineTo(x + w - c, y);
  ctx.lineTo(x + w, y + c);
  ctx.lineTo(x + w, y + h - c);
  ctx.lineTo(x + w - c, y + h);
  ctx.lineTo(x + c, y + h);
  ctx.lineTo(x, y + h - c);
  ctx.lineTo(x, y + c);
  ctx.closePath();
}

/** Helper to draw a machined hex-socket bolt across albedo, bump, and roughness */
function drawHexBolt(
  mapCtx: CanvasRenderingContext2D,
  bumpCtx: CanvasRenderingContext2D | null,
  roughCtx: CanvasRenderingContext2D | null,
  x: number,
  y: number,
  r: number
): void {
  // Recessed washer housing
  mapCtx.fillStyle = 'rgba(0, 0, 0, 0.58)';
  mapCtx.beginPath();
  mapCtx.arc(x, y, r + 2.2, 0, Math.PI * 2);
  mapCtx.fill();

  if (bumpCtx) {
    bumpCtx.fillStyle = '#242424';
    bumpCtx.beginPath();
    bumpCtx.arc(x, y, r + 2.0, 0, Math.PI * 2);
    bumpCtx.fill();
  }

  // Machined hex nut head
  const drawHex = (ctx: CanvasRenderingContext2D, radius: number) => {
    ctx.beginPath();
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + Math.PI / 6;
      const hx = x + Math.cos(a) * radius;
      const hy = y + Math.sin(a) * radius;
      if (i === 0) ctx.moveTo(hx, hy);
      else ctx.lineTo(hx, hy);
    }
    ctx.closePath();
  };

  mapCtx.fillStyle = 'rgba(205, 220, 236, 0.72)';
  drawHex(mapCtx, r);
  mapCtx.fill();

  if (bumpCtx) {
    bumpCtx.fillStyle = '#e8e8e8';
    drawHex(bumpCtx, r);
    bumpCtx.fill();
  }

  // Shiny bare titanium bolt head in roughness map
  if (roughCtx) {
    roughCtx.fillStyle = '#484848';
    drawHex(roughCtx, r);
    roughCtx.fill();
  }

  // Inner Allen socket recess
  mapCtx.fillStyle = 'rgba(15, 20, 28, 0.85)';
  mapCtx.beginPath();
  mapCtx.arc(x, y, r * 0.42, 0, Math.PI * 2);
  mapCtx.fill();

  if (bumpCtx) {
    bumpCtx.fillStyle = '#181818';
    bumpCtx.beginPath();
    bumpCtx.arc(x, y, r * 0.42, 0, Math.PI * 2);
    bumpCtx.fill();
  }
}

/**
 * Generates a 512x512 brushed military titanium / gunmetal sci-fi armor PBR set
 * with chamfered panel seams, machined hex-bolts, diagonal hazard trim,
 * ventilation louvers, brushed micro-scratches, and weathered edge highlights.
 */
export function getSciFiArmorPBR(
  baseHex: string,
  accentHex: string,
  worn = true
): PBRTextureSet {
  const key = `scifi_armor_pbr_${baseHex.toLowerCase()}_${accentHex.toLowerCase()}_${worn ? 'w' : 'c'}`;
  const cached = pbrCache.get(key);
  if (cached) return cached;

  const texSize = 256;
  const size = 512;
  const [mapCanvas, mapCtx] = createCanvas(texSize, texSize);
  mapCtx.scale(0.5, 0.5);

  const sharedKey = worn ? 'armor_shared_w' : 'armor_shared_c';
  const existingShared = armorSharedMaps.get(sharedKey);
  let bumpCanvas: HTMLCanvasElement | null = null;
  let bumpCtx: CanvasRenderingContext2D | null = null;
  let roughCanvas: HTMLCanvasElement | null = null;
  let roughCtx: CanvasRenderingContext2D | null = null;
  if (!existingShared) {
    [bumpCanvas, bumpCtx] = createCanvas(texSize, texSize);
    [roughCanvas, roughCtx] = createCanvas(texSize, texSize);
    bumpCtx.scale(0.5, 0.5);
    roughCtx.scale(0.5, 0.5);
  }

  const seed = hashString(key);
  const rng = createSeededRng(seed);
  const baseRgb = hexToRgb(baseHex);
  const lightEdgeRgb = shadeRgb(baseRgb, 1.42);
  const darkRecessRgb = shadeRgb(baseRgb, 0.45);

  // 1. Base brushed titanium coat
  mapCtx.fillStyle = rgbCss(baseRgb);
  mapCtx.fillRect(0, 0, size, size);

  if (bumpCtx) {
    bumpCtx.fillStyle = '#848484';
    bumpCtx.fillRect(0, 0, size, size);
  }

  // Mid-matte painted military alloy (~0.48 roughness)
  if (roughCtx) {
    roughCtx.fillStyle = worn ? '#888888' : '#707070';
    roughCtx.fillRect(0, 0, size, size);
  }

  // Subtle studio directional sheen across plate
  const sheen = mapCtx.createLinearGradient(0, 0, size, size);
  sheen.addColorStop(0, 'rgba(255, 255, 255, 0.13)');
  sheen.addColorStop(0.45, 'rgba(255, 255, 255, 0.0)');
  sheen.addColorStop(1, 'rgba(0, 0, 0, 0.20)');
  mapCtx.fillStyle = sheen;
  mapCtx.fillRect(0, 0, size, size);

  // Anisotropic brushed metal grain streaks (albedo + bump + roughness)
  for (let i = 0; i < 200; i++) {
    const y = rng() * size;
    const x = rng() * size;
    const len = 30 + rng() * 140;
    const bright = rng() > 0.48;

    mapCtx.strokeStyle = bright ? 'rgba(255, 255, 255, 0.065)' : 'rgba(0, 0, 0, 0.085)';
    mapCtx.lineWidth = 1.0 + rng() * 1.2;
    mapCtx.beginPath();
    mapCtx.moveTo(x, y);
    mapCtx.lineTo(x + len, y);
    mapCtx.stroke();

    if (bumpCtx) {
      bumpCtx.strokeStyle = bright ? 'rgba(175,175,175,0.2)' : 'rgba(95,95,95,0.2)';
      bumpCtx.lineWidth = 1.2;
      bumpCtx.beginPath();
      bumpCtx.moveTo(x, y);
      bumpCtx.lineTo(x + len, y);
      bumpCtx.stroke();
    }

    if (roughCtx) {
      roughCtx.strokeStyle = bright ? 'rgba(90,90,90,0.26)' : 'rgba(165,165,165,0.22)';
      roughCtx.lineWidth = 1.4;
      roughCtx.beginPath();
      roughCtx.moveTo(x, y);
      roughCtx.lineTo(x + len, y);
      roughCtx.stroke();
    }
  }

  // 2. Architectural chamfered armor sub-panels
  const panels: Array<[number, number, number, number, number]> = [
    [16, 16, 228, 326, 14], // Left heavy armor plate
    [268, 16, 228, 198, 14], // Upper-right inspection hatch
    [268, 232, 228, 110, 10], // Mid-right louver vent bay
    [16, 362, 480, 134, 12], // Lower hazard & reinforcement skirt
  ];

  for (const [px, py, pw, ph, ch] of panels) {
    // Deep recessed outer seam groove
    traceChamferRect(mapCtx, px - 3, py - 3, pw + 6, ph + 6, ch + 2);
    mapCtx.strokeStyle = 'rgba(8, 11, 16, 0.78)';
    mapCtx.lineWidth = 5;
    mapCtx.stroke();

    if (bumpCtx) {
      traceChamferRect(bumpCtx, px - 2, py - 2, pw + 4, ph + 4, ch + 1);
      bumpCtx.strokeStyle = '#181818';
      bumpCtx.lineWidth = 6;
      bumpCtx.stroke();
    }

    // Raised plate surface
    traceChamferRect(mapCtx, px, py, pw, ph, ch);
    mapCtx.fillStyle = 'rgba(255, 255, 255, 0.035)';
    mapCtx.fill();

    if (bumpCtx) {
      traceChamferRect(bumpCtx, px + 2, py + 2, pw - 4, ph - 4, Math.max(4, ch - 2));
      bumpCtx.fillStyle = '#a8a8a8';
      bumpCtx.fill();
    }

    // Crisp metallic bevel highlight along chamfered rim
    traceChamferRect(mapCtx, px + 1, py + 1, pw - 2, ph - 2, ch);
    mapCtx.strokeStyle = rgbCss(lightEdgeRgb, worn ? 0.55 : 0.34);
    mapCtx.lineWidth = 2.2;
    mapCtx.stroke();

    // Specular edge wear (bare polished metal on plate rims in roughnessMap!)
    if (roughCtx) {
      traceChamferRect(roughCtx, px + 1, py + 1, pw - 2, ph - 2, ch);
      roughCtx.strokeStyle = worn ? '#3a3a3a' : '#585858';
      roughCtx.lineWidth = worn ? 4.5 : 2.5;
      roughCtx.stroke();

      // Recessed groove shadow in seams -> matte dust trap
      traceChamferRect(roughCtx, px - 3, py - 3, pw + 6, ph + 6, ch + 2);
      roughCtx.strokeStyle = '#dcdcdc';
      roughCtx.lineWidth = 4;
      roughCtx.stroke();
    }

    // Corner machined hex-bolts
    const inset = Math.max(16, ch + 6);
    const bolts: Array<[number, number]> = [
      [px + inset, py + inset],
      [px + pw - inset, py + inset],
      [px + inset, py + ph - inset],
      [px + pw - inset, py + ph - inset],
    ];
    for (const [bx, by] of bolts) {
      drawHexBolt(mapCtx, bumpCtx, roughCtx, bx, by, 5.2);
    }
  }

  // 3. Tactical recessed louver cooling vents in mid-right bay [268, 232, 228, 110]
  for (let i = 0; i < 5; i++) {
    const vy = 250 + i * 16;
    mapCtx.fillStyle = '#0f141c';
    mapCtx.fillRect(298, vy, 168, 9);
    mapCtx.fillStyle = 'rgba(255, 255, 255, 0.16)';
    mapCtx.fillRect(298, vy + 9, 168, 2);

    if (bumpCtx) {
      bumpCtx.fillStyle = '#141414';
      bumpCtx.fillRect(298, vy, 168, 9);
      bumpCtx.fillStyle = '#d4d4d4';
      bumpCtx.fillRect(298, vy + 9, 168, 2.5);
    }

    if (roughCtx) {
      roughCtx.fillStyle = '#c8c8c8';
      roughCtx.fillRect(298, vy, 168, 9);
    }
  }

  // 4. Recessed tech accent bar & stenciled tactical numbering mark on upper plates
  mapCtx.fillStyle = rgbCss(darkRecessRgb, 0.9);
  mapCtx.fillRect(42, 46, 176, 16);
  mapCtx.fillStyle = accentHex;
  mapCtx.globalAlpha = 0.88;
  mapCtx.fillRect(48, 50, 112, 8);
  mapCtx.fillRect(168, 50, 18, 8);
  mapCtx.fillRect(192, 50, 18, 8);
  mapCtx.globalAlpha = 1;

  if (bumpCtx) {
    bumpCtx.fillStyle = '#404040';
    bumpCtx.fillRect(42, 46, 176, 16);
  }

  // Subtle gloss on tech indicator strip
  if (roughCtx) {
    roughCtx.fillStyle = '#2c2c2c';
    roughCtx.fillRect(48, 50, 162, 8);
  }

  // Secondary vertical seam detailing inside left armor plate
  mapCtx.strokeStyle = 'rgba(10, 14, 20, 0.55)';
  mapCtx.lineWidth = 3;
  mapCtx.beginPath();
  mapCtx.moveTo(42, 188);
  mapCtx.lineTo(218, 188);
  mapCtx.stroke();

  if (bumpCtx) {
    bumpCtx.strokeStyle = '#202020';
    bumpCtx.lineWidth = 3;
    bumpCtx.beginPath();
    bumpCtx.moveTo(42, 188);
    bumpCtx.lineTo(218, 188);
    bumpCtx.stroke();
  }

  // 5. Industrial diagonal hazard / accent chevron trim band in lower panel [16, 362, 480, 134]
  mapCtx.save();
  mapCtx.beginPath();
  mapCtx.rect(42, 392, 428, 72);
  mapCtx.clip();

  mapCtx.fillStyle = '#151921';
  mapCtx.fillRect(42, 392, 428, 72);

  mapCtx.fillStyle = accentHex;
  for (let x = -40; x < size + 80; x += 48) {
    mapCtx.beginPath();
    mapCtx.moveTo(x, 464);
    mapCtx.lineTo(x + 22, 464);
    mapCtx.lineTo(x + 58, 392);
    mapCtx.lineTo(x + 36, 392);
    mapCtx.closePath();
    mapCtx.fill();
  }

  // Subtle grime & paint wear over hazard trim
  mapCtx.fillStyle = 'rgba(12, 15, 20, 0.22)';
  mapCtx.fillRect(42, 392, 428, 72);
  mapCtx.restore();

  // Slightly glossier enamel paint on hazard stripe
  if (roughCtx) {
    roughCtx.fillStyle = '#626262';
    roughCtx.fillRect(42, 392, 428, 72);
  }

  // Recessed hazard frame border
  mapCtx.strokeStyle = 'rgba(0, 0, 0, 0.65)';
  mapCtx.lineWidth = 3;
  mapCtx.strokeRect(42, 392, 428, 72);
  if (bumpCtx) {
    bumpCtx.strokeStyle = '#222222';
    bumpCtx.lineWidth = 4;
    bumpCtx.strokeRect(42, 392, 428, 72);
  }

  // 6. Weathered battle scratches, chipped edges & oil/dust grime (when worn === true)
  if (worn) {
    // Grime pooling near seams
    for (let i = 0; i < 32; i++) {
      const gx = rng() * size;
      const gy = rng() * size;
      const gr = 14 + rng() * 36;
      const grad = mapCtx.createRadialGradient(gx, gy, 1, gx, gy, gr);
      grad.addColorStop(0, 'rgba(34, 26, 20, 0.14)');
      grad.addColorStop(1, 'rgba(34, 26, 20, 0.0)');
      mapCtx.fillStyle = grad;
      mapCtx.beginPath();
      mapCtx.arc(gx, gy, gr, 0, Math.PI * 2);
      mapCtx.fill();

      if (roughCtx) {
        const rGrad = roughCtx.createRadialGradient(gx, gy, 1, gx, gy, gr);
        rGrad.addColorStop(0, 'rgba(218, 218, 218, 0.28)');
        rGrad.addColorStop(1, 'rgba(218, 218, 218, 0.0)');
        roughCtx.fillStyle = rGrad;
        roughCtx.beginPath();
        roughCtx.arc(gx, gy, gr, 0, Math.PI * 2);
        roughCtx.fill();
      }
    }

    // Diagonal combat micro-scratches exposing bright bare titanium beneath paint
    for (let i = 0; i < 48; i++) {
      const sx = rng() * size;
      const sy = rng() * size;
      const ang = (rng() - 0.5) * 1.4;
      const len = 8 + rng() * 32;
      const ex = sx + Math.cos(ang) * len;
      const ey = sy + Math.sin(ang) * len;

      mapCtx.strokeStyle = 'rgba(232, 242, 255, 0.34)';
      mapCtx.lineWidth = 0.8 + rng() * 1.2;
      mapCtx.beginPath();
      mapCtx.moveTo(sx, sy);
      mapCtx.lineTo(ex, ey);
      mapCtx.stroke();

      if (bumpCtx) {
        bumpCtx.strokeStyle = 'rgba(40, 40, 40, 0.65)';
        bumpCtx.lineWidth = 1.2;
        bumpCtx.beginPath();
        bumpCtx.moveTo(sx, sy);
        bumpCtx.lineTo(ex, ey);
        bumpCtx.stroke();
      }

      // Bare metal scratch is glossy (low roughness)
      if (roughCtx) {
        roughCtx.strokeStyle = 'rgba(42, 42, 42, 0.8)';
        roughCtx.lineWidth = 1.6;
        roughCtx.beginPath();
        roughCtx.moveTo(sx, sy);
        roughCtx.lineTo(ex, ey);
        roughCtx.stroke();
      }
    }
  }

  // Outer perimeter tile seam
  mapCtx.strokeStyle = 'rgba(0, 0, 0, 0.68)';
  mapCtx.lineWidth = 6;
  mapCtx.strokeRect(3, 3, size - 6, size - 6);
  if (bumpCtx) {
    bumpCtx.strokeStyle = '#121212';
    bumpCtx.lineWidth = 6;
    bumpCtx.strokeRect(3, 3, size - 6, size - 6);
  }

  const map = configureTexture(mapCanvas, { repeat: true, srgb: true, anisotropy: 8 });
  let bumpMap: THREE.CanvasTexture;
  let roughnessMap: THREE.CanvasTexture;
  if (existingShared) {
    bumpMap = existingShared.bumpMap;
    roughnessMap = existingShared.roughnessMap;
  } else {
    bumpMap = configureTexture(bumpCanvas!, { repeat: true, srgb: false, anisotropy: 8 });
    roughnessMap = configureTexture(roughCanvas!, { repeat: true, srgb: false, anisotropy: 8 });
    armorSharedMaps.set(sharedKey, { bumpMap, roughnessMap });
  }

  const set: PBRTextureSet = { map, bumpMap, roughnessMap };
  pbrCache.set(key, set);
  return set;
}

/** Backwards-compatible metal panel albedo getter */
export function getMetalPanelTexture(baseHex: string, accentHex: string): THREE.CanvasTexture {
  return getSciFiArmorPBR(baseHex, accentHex, true).map;
}

// ============================================================================
// 3. Biomechanical Alien Chitin PBR Set (256x256 Glossy Plates + Glowing Veins)
// ============================================================================

/**
 * Generates a 256x256 seamless organic hexagonal/ribbed biomechanical alien carapace PBR set
 * with wet glossy chitin ridges and recessed bioluminescent vein channels.
 */
export function getChitinPBR(baseHex: string, veinHex: string): PBRTextureSet {
  const key = `chitin_pbr_${baseHex.toLowerCase()}_${veinHex.toLowerCase()}`;
  const cached = pbrCache.get(key);
  if (cached) return cached;

  const size = 256;
  const [mapCanvas, mapCtx] = createCanvas(size, size);
  const [bumpCanvas, bumpCtx] = createCanvas(size, size);
  const [roughCanvas, roughCtx] = createCanvas(size, size);

  const mapImg = mapCtx.createImageData(size, size);
  const bumpImg = bumpCtx.createImageData(size, size);
  const roughImg = roughCtx.createImageData(size, size);

  const baseRgb = hexToRgb(baseHex);
  const veinRgb = hexToRgb(veinHex);
  const seed = hashString(key);

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const idx = (y * size + x) * 4;

      // Subtle organic warp so chitin scales look grown rather than geometric
      const warpX = (tileableFbm2D(u, v, 4, 3, seed + 13) - 0.5) * 0.08;
      const warpY = (tileableFbm2D(u, v, 4, 3, seed + 79) - 0.5) * 0.08;
      const wu = (u + warpX + 1) % 1;
      const wv = (v + warpY + 1) % 1;

      const vor = tileableVoronoi2D(wu, wv, 6, 0.72, seed + 211);
      // Organic longitudinal ribbing across scales
      const rib = Math.sin((wu * 18 + Math.sin(wv * Math.PI * 4) * 0.6) * Math.PI * 2) * 0.5 + 0.5;
      const micro = tileableNoise2D(u * 32, v * 32, 32, seed + 503);

      // Raised convex scale dome (bright in center, recessed at cell boundary)
      const plateMask = Math.max(0, Math.min(1, vor.edge / 0.16));
      const dome = Math.pow(plateMask, 0.55) * (0.82 + 0.18 * rib);

      // Glowing bioluminescent vein nestled deep in the inter-scale groove
      const veinMask = Math.pow(Math.max(0, 1.0 - vor.edge / 0.085), 2.1);
      const veinPulse = 0.65 + 0.35 * tileableNoise2D(u * 8, v * 8, 8, seed + 997);
      const vein = veinMask * veinPulse;

      // Chitin albedo: rich armored ridge + dark organic seam + luminous vein
      const shade = 0.45 + dome * 0.72 + (vor.cellId - 0.5) * 0.14 + (micro - 0.5) * 0.08;
      const r = baseRgb[0] * shade * (1 - vein) + veinRgb[0] * vein * 1.25;
      const g = baseRgb[1] * shade * (1 - vein) + veinRgb[1] * vein * 1.25;
      const b = baseRgb[2] * shade * (1 - vein) + veinRgb[2] * vein * 1.25;

      mapImg.data[idx] = clampByte(r);
      mapImg.data[idx + 1] = clampByte(g);
      mapImg.data[idx + 2] = clampByte(b);
      mapImg.data[idx + 3] = 255;

      // Bump: smooth convex carapace domes separated by deep recessed vein channels
      const h = clampByte(32 + dome * 195 + (rib - 0.5) * 18 - vein * 28);
      bumpImg.data[idx] = h;
      bumpImg.data[idx + 1] = h;
      bumpImg.data[idx + 2] = h;
      bumpImg.data[idx + 3] = 255;

      // Roughness: wet/glossy chitin crests (~52-75 -> 0.22-0.30) vs matte fibrous seams (~215 -> 0.85)
      const rough = clampByte(218 - dome * 156 + (micro - 0.5) * 16 + vein * 18);
      roughImg.data[idx] = rough;
      roughImg.data[idx + 1] = rough;
      roughImg.data[idx + 2] = rough;
      roughImg.data[idx + 3] = 255;
    }
  }

  mapCtx.putImageData(mapImg, 0, 0);
  bumpCtx.putImageData(bumpImg, 0, 0);
  roughCtx.putImageData(roughImg, 0, 0);

  const map = configureTexture(mapCanvas, { repeat: true, srgb: true, anisotropy: 4 });
  const bumpMap = configureTexture(bumpCanvas, { repeat: true, srgb: false, anisotropy: 4 });
  const roughnessMap = configureTexture(roughCanvas, { repeat: true, srgb: false, anisotropy: 4 });

  const set: PBRTextureSet = { map, bumpMap, roughnessMap };
  pbrCache.set(key, set);
  return set;
}

// ============================================================================
// 4. Photovoltaic Solar Cell Texture (512x512 Obsidian-Navy Aerospace Array)
// ============================================================================

/**
 * Generates a sleek 512x512 NASA / Dyson-Sphere-Program obsidian-navy monocrystalline
 * photovoltaic array texture with deep slate-indigo silicon wafers, crisp dark-titanium
 * structural framing, brushed silver-copper hairline busbars, and subtle iridescent shimmer.
 */
export function getSolarCellTexture(): THREE.CanvasTexture {
  const key = 'solar_cell_grid_v3';
  const cached = textureCache.get(key);
  if (cached) return cached;

  const size = 512;
  const [canvas, ctx] = createCanvas(size, size);
  const rng = createSeededRng(40933);

  // Dark brushed-titanium structural backing grid
  ctx.fillStyle = '#1b2432';
  ctx.fillRect(0, 0, size, size);

  const cols = 4;
  const rows = 4;
  const cellW = size / cols;
  const cellH = size / rows;
  const pad = 4.5;
  const chamfer = 9;

  for (let ry = 0; ry < rows; ry++) {
    for (let cx = 0; cx < cols; cx++) {
      const x = cx * cellW + pad;
      const y = ry * cellH + pad;
      const w = cellW - pad * 2;
      const h = cellH - pad * 2;

      // Recessed dark-titanium cell mounting channel
      traceChamferRect(ctx, x - 1.8, y - 1.8, w + 3.6, h + 3.6, chamfer + 1.5);
      ctx.fillStyle = '#070d18';
      ctx.fill();

      // Subtle crystallographic orientation variance across adjacent silicon wafers
      const toneShift = (rng() - 0.5) * 8;
      const topRgb: [number, number, number] = [
        clampByte(11 + toneShift * 0.5),
        clampByte(21 + toneShift * 0.7),
        clampByte(38 + toneShift * 1.1),
      ];
      const midRgb: [number, number, number] = [
        clampByte(19 + toneShift * 0.6),
        clampByte(35 + toneShift * 0.9),
        clampByte(61 + toneShift * 1.2),
      ];
      const botRgb: [number, number, number] = [
        clampByte(9 + toneShift * 0.4),
        clampByte(17 + toneShift * 0.6),
        clampByte(31 + toneShift * 0.9),
      ];

      // Deep obsidian-slate-indigo monocrystalline silicon wafer (#0b1526 -> #13233d)
      const grad = ctx.createLinearGradient(x, y, x + w, y + h);
      grad.addColorStop(0.0, rgbCss(topRgb));
      grad.addColorStop(0.48, rgbCss(midRgb));
      grad.addColorStop(1.0, rgbCss(botRgb));

      traceChamferRect(ctx, x, y, w, h, chamfer);
      ctx.fillStyle = grad;
      ctx.fill();

      ctx.save();
      traceChamferRect(ctx, x, y, w, h, chamfer);
      ctx.clip();

      // Ultra-fine horizontal brushed silver-slate collector fingers (#4a6a8a at low alpha)
      ctx.strokeStyle = 'rgba(74, 106, 138, 0.22)';
      ctx.lineWidth = 0.85;
      for (let fy = y + 7; fy < y + h; fy += 7) {
        ctx.beginPath();
        ctx.moveTo(x, fy);
        ctx.lineTo(x + w, fy);
        ctx.stroke();
      }

      // Twin ultra-crisp brushed silver-copper vertical busbar hairlines
      for (const frac of [0.27, 0.73]) {
        const bx = x + w * frac;
        // Subtle dark etched trench flanking busbar
        ctx.fillStyle = 'rgba(6, 10, 18, 0.45)';
        ctx.fillRect(bx - 1.8, y, 3.6, h);
        // Brushed silver-steel core hairline
        ctx.fillStyle = 'rgba(130, 158, 188, 0.44)';
        ctx.fillRect(bx - 0.85, y, 1.7, h);
        // Whisper-thin warm copper-gold conductor thread
        ctx.fillStyle = 'rgba(186, 150, 104, 0.36)';
        ctx.fillRect(bx - 0.25, y, 0.65, h);
      }

      // Micro wafer bevel specular catch on top-left chamfer edge
      ctx.strokeStyle = 'rgba(136, 174, 212, 0.22)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(x + chamfer, y + 1);
      ctx.lineTo(x + w - chamfer, y + 1);
      ctx.moveTo(x + 1, y + chamfer);
      ctx.lineTo(x + 1, y + h - chamfer);
      ctx.stroke();

      ctx.restore();

      // Fine dark-titanium wafer retaining bezel
      traceChamferRect(ctx, x, y, w, h, chamfer);
      ctx.strokeStyle = 'rgba(34, 44, 60, 0.9)';
      ctx.lineWidth = 1.4;
      ctx.stroke();
    }
  }

  // Crisp aerospace dark-titanium structural framing grid (#222c3c) & central mullion
  ctx.strokeStyle = '#222c3c';
  ctx.lineWidth = 4;
  for (let i = 1; i < cols; i++) {
    const pos = i * cellW;
    ctx.beginPath();
    ctx.moveTo(pos, 0);
    ctx.lineTo(pos, size);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, pos);
    ctx.lineTo(size, pos);
    ctx.stroke();
  }

  // Slightly heavier reinforced central cross-strut with machined highlight
  ctx.fillStyle = '#243042';
  ctx.fillRect(size * 0.5 - 4, 0, 8, size);
  ctx.fillRect(0, size * 0.5 - 4, size, 8);
  ctx.fillStyle = 'rgba(148, 174, 202, 0.16)';
  ctx.fillRect(size * 0.5 - 3, 0, 1.5, size);
  ctx.fillRect(0, size * 0.5 - 3, size, 1.5);

  // Subtle corner silver-titanium fastener pins at structural intersections
  for (let ry = 1; ry < rows; ry++) {
    for (let cx = 1; cx < cols; cx++) {
      const ix = cx * cellW;
      const iy = ry * cellH;
      ctx.fillStyle = '#0e1522';
      ctx.beginPath();
      ctx.arc(ix, iy, 3.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(148, 174, 202, 0.45)';
      ctx.beginPath();
      ctx.arc(ix - 0.5, iy - 0.5, 1.4, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Faint diagonal anti-reflective iridescent coating shimmer (restrained & realistic)
  const shimmer = ctx.createLinearGradient(0, 0, size, size);
  shimmer.addColorStop(0.0, 'rgba(74, 106, 138, 0.0)');
  shimmer.addColorStop(0.36, 'rgba(92, 130, 174, 0.07)');
  shimmer.addColorStop(0.47, 'rgba(186, 212, 240, 0.12)');
  shimmer.addColorStop(0.56, 'rgba(128, 120, 182, 0.06)');
  shimmer.addColorStop(1.0, 'rgba(30, 48, 76, 0.0)');
  ctx.fillStyle = shimmer;
  ctx.fillRect(0, 0, size, size);

  // Crisp outer machined dark-titanium frame rim
  ctx.strokeStyle = '#263244';
  ctx.lineWidth = 7;
  ctx.strokeRect(3.5, 3.5, size - 7, size - 7);
  ctx.strokeStyle = 'rgba(148, 174, 202, 0.22)';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(7.5, 7.5, size - 15, size - 15);

  const tex = configureTexture(canvas, { repeat: true, srgb: true, anisotropy: 8 });
  textureCache.set(key, tex);
  return tex;
}

// ============================================================================
// 5. Glowing Hexagonal Energy Shield Texture (256x256 Seamless)
// ============================================================================

/**
 * Generates a crisp 256x256 glowing hexagonal energy mesh pattern with soft edge falloff
 * for holographic shields, hardlight barriers, and tech UI projections.
 */
export function getHexShieldTexture(): THREE.CanvasTexture {
  const key = 'hex_shield_mesh_v2';
  const cached = textureCache.get(key);
  if (cached) return cached;

  const size = 256;
  const [canvas, ctx] = createCanvas(size, size);
  ctx.clearRect(0, 0, size, size);

  // Seamless flat-top hex tiling dimensions chosen to divide 256 cleanly
  const cols = 8;
  const dx = size / cols; // 32
  const r = dx / 1.5; // 21.333
  const dy = r * Math.sqrt(3); // ~36.95
  const rows = Math.round(size / dy); // 7
  const stepY = size / rows;

  const drawHexCell = (cx: number, cy: number, radius: number) => {
    ctx.beginPath();
    for (let i = 0; i < 6; i++) {
      const a = (i * Math.PI) / 3;
      const px = cx + Math.cos(a) * radius;
      const py = cy + Math.sin(a) * radius;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
  };

  for (let col = -1; col <= cols + 1; col++) {
    for (let row = -1; row <= rows + 1; row++) {
      const cx = col * dx;
      const cy = row * stepY + (col % 2 !== 0 ? stepY * 0.5 : 0);

      // Soft translucent interior gradient
      const fillGrad = ctx.createRadialGradient(cx, cy, 1, cx, cy, r);
      fillGrad.addColorStop(0, 'rgba(255, 255, 255, 0.04)');
      fillGrad.addColorStop(0.75, 'rgba(255, 255, 255, 0.14)');
      fillGrad.addColorStop(1, 'rgba(255, 255, 255, 0.32)');
      drawHexCell(cx, cy, r - 1.2);
      ctx.fillStyle = fillGrad;
      ctx.fill();

      // Soft outer glow halo around hex edge
      drawHexCell(cx, cy, r - 0.5);
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.35)';
      ctx.lineWidth = 4.0;
      ctx.stroke();

      // Razor-sharp bright energy lattice core
      drawHexCell(cx, cy, r - 0.5);
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.95)';
      ctx.lineWidth = 1.4;
      ctx.stroke();

      // Tiny bright vertex energy nodes
      for (let i = 0; i < 6; i++) {
        const a = (i * Math.PI) / 3;
        const vx = cx + Math.cos(a) * (r - 0.5);
        const vy = cy + Math.sin(a) * (r - 0.5);
        ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
        ctx.beginPath();
        ctx.arc(vx, vy, 1.5, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  const tex = configureTexture(canvas, { repeat: true, srgb: true, anisotropy: 4 });
  textureCache.set(key, tex);
  return tex;
}

// ============================================================================
// 6. Reinforced Concrete Decking PBR Set (512x512 Weathered Aerospace Deck)
// ============================================================================

/**
 * Generates a 512x512 seamless weathered military aerospace landing deck PBR set
 * featuring dark-charcoal/gunmetal-concrete slabs, recessed expansion seams,
 * bolted maintenance hatches, fine mineral grain, subtle scuff/grime weathering,
 * and strong roughness contrast between matte concrete and brushed metal trim.
 */
export function getConcreteDeckPBR(): PBRTextureSet {
  const key = 'concrete_deck_pbr_v3';
  const cached = pbrCache.get(key);
  if (cached) return cached;

  const baseSize = 256;
  const size = 512;
  const [baseMapCanvas, baseMapCtx] = createCanvas(baseSize, baseSize);
  const [baseBumpCanvas, baseBumpCtx] = createCanvas(baseSize, baseSize);
  const [baseRoughCanvas, baseRoughCtx] = createCanvas(baseSize, baseSize);

  const mapImg = baseMapCtx.createImageData(baseSize, baseSize);
  const bumpImg = baseBumpCtx.createImageData(baseSize, baseSize);
  const roughImg = baseRoughCtx.createImageData(baseSize, baseSize);

  // Calibrated dark charcoal-gunmetal concrete slabs (reads as #2d3542-#3a4352 with environment tint)
  for (let y = 0; y < baseSize; y++) {
    const v = y / baseSize;
    const slabRow = y < baseSize / 2 ? 0 : 1;
    for (let x = 0; x < baseSize; x++) {
      const u = x / baseSize;
      const slabCol = x < baseSize / 2 ? 0 : 1;
      const idx = (y * baseSize + x) * 4;

      const stain = tileableFbm2D(u, v, 4, 4, 811);
      const agg = tileableFbm2D(u, v, 24, 3, 947);
      const pore = tileableNoise2D(u * 96, v * 96, 96, 1213);

      // Subtle per-slab cast concrete batch variance across the 2x2 tiles
      const slabBias = (slabRow * 2 + slabCol === 1 ? 6 : slabRow * 2 + slabCol === 2 ? -5 : slabRow * 2 + slabCol === 3 ? 2 : -2);

      // Cool gunmetal-charcoal ferro-concrete mineral base
      const lum = 84 + slabBias + (stain - 0.5) * 24 + (agg - 0.5) * 16 + (pore - 0.5) * 14;
      const dustWarmth = Math.max(0, stain - 0.56) * 18;
      mapImg.data[idx] = clampByte(lum - 6 + dustWarmth * 0.7);
      mapImg.data[idx + 1] = clampByte(lum + 1 + dustWarmth * 0.35);
      mapImg.data[idx + 2] = clampByte(lum + 13 - dustWarmth * 0.2);
      mapImg.data[idx + 3] = 255;

      // Crisp mineral aggregate & micro-pitting bump depth
      const h = clampByte(136 + (agg - 0.5) * 52 + (pore - 0.5) * 40 + (stain - 0.5) * 12);
      bumpImg.data[idx] = h;
      bumpImg.data[idx + 1] = h;
      bumpImg.data[idx + 2] = h;
      bumpImg.data[idx + 3] = 255;

      // Matte mineral concrete (~0.84-0.96) so metallic trim & hatches gleam sharply in contrast
      const r = clampByte(226 + (stain - 0.5) * 22 + (agg - 0.5) * 16);
      roughImg.data[idx] = r;
      roughImg.data[idx + 1] = r;
      roughImg.data[idx + 2] = r;
      roughImg.data[idx + 3] = 255;
    }
  }

  baseMapCtx.putImageData(mapImg, 0, 0);
  baseBumpCtx.putImageData(bumpImg, 0, 0);
  baseRoughCtx.putImageData(roughImg, 0, 0);

  const [mapCanvas, mapCtx] = createCanvas(size, size);
  const [bumpCanvas, bumpCtx] = createCanvas(size, size);
  const [roughCanvas, roughCtx] = createCanvas(size, size);
  mapCtx.imageSmoothingEnabled = true;
  bumpCtx.imageSmoothingEnabled = true;
  roughCtx.imageSmoothingEnabled = true;
  mapCtx.drawImage(baseMapCanvas, 0, 0, size, size);
  bumpCtx.drawImage(baseBumpCanvas, 0, 0, size, size);
  roughCtx.drawImage(baseRoughCanvas, 0, 0, size, size);

  const rng = createSeededRng(77319);

  // 1. Subtle weathered oil grime & dusty tire/boot scuff marks across slabs
  for (let i = 0; i < 18; i++) {
    const gx = rng() * size;
    const gy = rng() * size;
    const gr = 18 + rng() * 44;
    const isOil = rng() > 0.55;
    strokeWrapped(size, (ox, oy) => {
      const grad = mapCtx.createRadialGradient(gx + ox, gy + oy, 2, gx + ox, gy + oy, gr);
      grad.addColorStop(0, isOil ? 'rgba(14, 18, 24, 0.26)' : 'rgba(116, 94, 76, 0.16)');
      grad.addColorStop(1, 'rgba(14, 18, 24, 0.0)');
      mapCtx.fillStyle = grad;
      mapCtx.beginPath();
      mapCtx.arc(gx + ox, gy + oy, gr, 0, Math.PI * 2);
      mapCtx.fill();

      // Subtle glossy sheen on oil spots, extra matte on dust patches
      const rGrad = roughCtx.createRadialGradient(gx + ox, gy + oy, 2, gx + ox, gy + oy, gr);
      rGrad.addColorStop(0, isOil ? 'rgba(130, 130, 130, 0.42)' : 'rgba(245, 245, 245, 0.35)');
      rGrad.addColorStop(1, 'rgba(200, 200, 200, 0.0)');
      roughCtx.fillStyle = rGrad;
      roughCtx.beginPath();
      roughCtx.arc(gx + ox, gy + oy, gr, 0, Math.PI * 2);
      roughCtx.fill();
    });
  }

  // Subtle heavy vehicle tire/skid scuff streaks
  mapCtx.lineCap = 'round';
  for (let i = 0; i < 14; i++) {
    const sx = rng() * size;
    const sy = rng() * size;
    const len = 34 + rng() * 72;
    const ang = (rng() - 0.5) * 0.45 + (i % 2 === 0 ? 0 : Math.PI * 0.5);
    const ex = sx + Math.cos(ang) * len;
    const ey = sy + Math.sin(ang) * len;
    strokeWrapped(size, (ox, oy) => {
      mapCtx.strokeStyle = 'rgba(16, 20, 26, 0.16)';
      mapCtx.lineWidth = 4 + rng() * 5;
      mapCtx.beginPath();
      mapCtx.moveTo(sx + ox, sy + oy);
      mapCtx.lineTo(ex + ox, ey + oy);
      mapCtx.stroke();

      roughCtx.strokeStyle = 'rgba(176, 176, 176, 0.25)';
      roughCtx.lineWidth = 5;
      roughCtx.beginPath();
      roughCtx.moveTo(sx + ox, sy + oy);
      roughCtx.lineTo(ex + ox, ey + oy);
      roughCtx.stroke();
    });
  }

  // 2. Deep recessed slab expansion seams (2x2 reinforced titanium-concrete deck plates)
  const drawJoint = (x1: number, y1: number, x2: number, y2: number) => {
    // Soft ambient darkening along seam shoulder
    mapCtx.strokeStyle = 'rgba(10, 13, 18, 0.34)';
    mapCtx.lineWidth = 11;
    mapCtx.beginPath();
    mapCtx.moveTo(x1, y1);
    mapCtx.lineTo(x2, y2);
    mapCtx.stroke();

    // Deep recessed joint groove
    mapCtx.strokeStyle = 'rgba(12, 16, 22, 0.90)';
    mapCtx.lineWidth = 4.5;
    mapCtx.beginPath();
    mapCtx.moveTo(x1, y1);
    mapCtx.lineTo(x2, y2);
    mapCtx.stroke();

    // Chipped beveled lip highlight
    mapCtx.strokeStyle = 'rgba(176, 190, 208, 0.22)';
    mapCtx.lineWidth = 1.6;
    mapCtx.beginPath();
    mapCtx.moveTo(x1 + 3, y1 + 3);
    mapCtx.lineTo(x2 + 3, y2 + 3);
    mapCtx.stroke();

    bumpCtx.strokeStyle = '#121212';
    bumpCtx.lineWidth = 6;
    bumpCtx.beginPath();
    bumpCtx.moveTo(x1, y1);
    bumpCtx.lineTo(x2, y2);
    bumpCtx.stroke();

    bumpCtx.strokeStyle = '#c4c4c4';
    bumpCtx.lineWidth = 1.6;
    bumpCtx.beginPath();
    bumpCtx.moveTo(x1 + 3.5, y1 + 3.5);
    bumpCtx.lineTo(x2 + 3.5, y2 + 3.5);
    bumpCtx.stroke();

    roughCtx.strokeStyle = '#f2f2f2';
    roughCtx.lineWidth = 7;
    roughCtx.beginPath();
    roughCtx.moveTo(x1, y1);
    roughCtx.lineTo(x2, y2);
    roughCtx.stroke();
  };

  drawJoint(0, 256, 512, 256);
  drawJoint(256, 0, 256, 512);
  drawJoint(0, 2, 512, 2);
  drawJoint(2, 0, 2, 512);

  // 3. Recessed bolted metallic maintenance hatch in lower-right slab [294, 294, 178, 178]
  const hx = 296;
  const hy = 296;
  const hw = 176;
  const hh = 176;
  const hChamfer = 14;

  // Outer recessed steel hatch frame
  traceChamferRect(mapCtx, hx - 5, hy - 5, hw + 10, hh + 10, hChamfer + 3);
  mapCtx.fillStyle = '#141922';
  mapCtx.fill();
  traceChamferRect(bumpCtx, hx - 4, hy - 4, hw + 8, hh + 8, hChamfer + 2);
  bumpCtx.fillStyle = '#1c1c1c';
  bumpCtx.fill();

  // Brushed gunmetal hatch lid
  traceChamferRect(mapCtx, hx, hy, hw, hh, hChamfer);
  const hatchGrad = mapCtx.createLinearGradient(hx, hy, hx + hw, hy + hh);
  hatchGrad.addColorStop(0, '#465264');
  hatchGrad.addColorStop(0.5, '#3b4555');
  hatchGrad.addColorStop(1, '#2f3846');
  mapCtx.fillStyle = hatchGrad;
  mapCtx.fill();
  mapCtx.strokeStyle = 'rgba(176, 194, 216, 0.28)';
  mapCtx.lineWidth = 2;
  mapCtx.stroke();

  // Raised metallic plate in bump & smooth specular metal in roughnessMap!
  traceChamferRect(bumpCtx, hx + 1, hy + 1, hw - 2, hh - 2, hChamfer - 1);
  bumpCtx.fillStyle = '#b6b6b6';
  bumpCtx.fill();
  traceChamferRect(roughCtx, hx, hy, hw, hh, hChamfer);
  roughCtx.fillStyle = '#5c5c5c'; // Crisp brushed metallic contrast against matte concrete
  roughCtx.fill();

  // Hatch anti-slip tread ribs & recessed pry handle
  for (let ry = hy + 28; ry <= hy + hh - 32; ry += 18) {
    mapCtx.fillStyle = 'rgba(15, 20, 28, 0.42)';
    mapCtx.fillRect(hx + 28, ry, hw - 56, 4);
    mapCtx.fillStyle = 'rgba(182, 198, 218, 0.16)';
    mapCtx.fillRect(hx + 28, ry + 4, hw - 56, 1.5);
    bumpCtx.fillStyle = '#e0e0e0';
    bumpCtx.fillRect(hx + 28, ry + 2, hw - 56, 3);
  }
  // Recessed lift bar pocket
  mapCtx.fillStyle = '#121720';
  mapCtx.fillRect(hx + hw * 0.5 - 24, hy + hh - 28, 48, 12);
  mapCtx.fillStyle = '#738296';
  mapCtx.fillRect(hx + hw * 0.5 - 18, hy + hh - 24, 36, 4);
  bumpCtx.fillStyle = '#202020';
  bumpCtx.fillRect(hx + hw * 0.5 - 24, hy + hh - 28, 48, 12);

  // Hatch corner bolts
  for (const [bx, by] of [
    [hx + 18, hy + 18],
    [hx + hw - 18, hy + 18],
    [hx + 18, hy + hh - 18],
    [hx + hw - 18, hy + hh - 18],
  ]) {
    drawHexBolt(mapCtx, bumpCtx, roughCtx, bx, by, 3.8);
  }

  // 4. Industrial titanium drainage grating trench along top band
  const grateY = 18;
  const grateH = 44;
  mapCtx.fillStyle = '#262e3a';
  mapCtx.fillRect(0, grateY, size, grateH);
  bumpCtx.fillStyle = '#4e4e4e';
  bumpCtx.fillRect(0, grateY, size, grateH);
  roughCtx.fillStyle = '#525252'; // Brushed steel trench rails
  roughCtx.fillRect(0, grateY, size, grateH);

  for (let gx = 6; gx < size; gx += 16) {
    mapCtx.fillStyle = '#0c1017';
    mapCtx.fillRect(gx, grateY + 7, 7, grateH - 14);
    bumpCtx.fillStyle = '#0e0e0e';
    bumpCtx.fillRect(gx, grateY + 7, 7, grateH - 14);
    roughCtx.fillStyle = '#dcdcdc';
    roughCtx.fillRect(gx, grateY + 7, 7, grateH - 14);

    // Brushed titanium slat catchlight
    mapCtx.fillStyle = 'rgba(176, 194, 214, 0.24)';
    mapCtx.fillRect(gx + 8, grateY + 6, 3, grateH - 12);
    bumpCtx.fillStyle = '#d4d4d4';
    bumpCtx.fillRect(gx + 7, grateY + 5, 9, grateH - 10);
    roughCtx.fillStyle = '#464646';
    roughCtx.fillRect(gx + 7, grateY + 5, 9, grateH - 10);
  }

  // Machined metallic frame rails bordering the drainage trench
  mapCtx.fillStyle = '#4b5668';
  mapCtx.fillRect(0, grateY, size, 4.5);
  mapCtx.fillRect(0, grateY + grateH - 4.5, size, 4.5);
  roughCtx.fillStyle = '#424242';
  roughCtx.fillRect(0, grateY, size, 4.5);
  roughCtx.fillRect(0, grateY + grateH - 4.5, size, 4.5);

  // 5. Subtle weathered military stenciled registration marks (restrained, zero loud stripes)
  mapCtx.strokeStyle = 'rgba(202, 212, 224, 0.24)';
  mapCtx.lineWidth = 2.5;
  // Tactical corner registration brackets on upper-left & lower-left slabs
  for (const [sx, sy] of [
    [28, 92],
    [284, 92],
    [28, 286],
  ]) {
    mapCtx.beginPath();
    mapCtx.moveTo(sx, sy + 18);
    mapCtx.lineTo(sx, sy);
    mapCtx.lineTo(sx + 18, sy);
    mapCtx.stroke();
  }
  // Muted worn warm-amber alignment ticks beside expansion seam
  mapCtx.fillStyle = 'rgba(208, 158, 64, 0.34)';
  mapCtx.fillRect(36, 234, 42, 6);
  mapCtx.fillRect(86, 234, 12, 6);
  mapCtx.fillRect(36, 488, 42, 6);
  mapCtx.fillRect(86, 488, 12, 6);

  // 6. Recessed heavy steel anchor bolts on slab corners
  const anchors: Array<[number, number]> = [
    [20, 82],
    [236, 82],
    [20, 236],
    [236, 236],
    [276, 82],
    [492, 82],
    [276, 236],
    [492, 236],
    [20, 276],
    [236, 276],
    [20, 492],
    [236, 492],
    [276, 276],
    [492, 276],
    [276, 492],
    [492, 492],
  ];
  for (const [ax, ay] of anchors) {
    drawHexBolt(mapCtx, bumpCtx, roughCtx, ax, ay, 3.8);
  }

  const map = configureTexture(mapCanvas, { repeat: true, srgb: true, anisotropy: 8 });
  const bumpMap = configureTexture(bumpCanvas, { repeat: true, srgb: false, anisotropy: 8 });
  const roughnessMap = configureTexture(roughCanvas, { repeat: true, srgb: false, anisotropy: 8 });

  const set: PBRTextureSet = { map, bumpMap, roughnessMap };
  pbrCache.set(key, set);
  return set;
}

// ============================================================================
// 7. Wispy Multi-Lobe Smoke / Mist Sprite Texture (128x128)
// ============================================================================

/**
 * Generates a 128x128 wispy multi-lobe volumetric cloud/smoke puff sprite
 * for explosions, dust plumes, and cryo frost mist (zero square edge clipping).
 */
export function getSoftSmokeTexture(): THREE.CanvasTexture {
  const key = 'soft_smoke_puff_v2';
  const cached = textureCache.get(key);
  if (cached) return cached;

  const size = 128;
  const [canvas, ctx] = createCanvas(size, size);
  const img = ctx.createImageData(size, size);
  const half = size * 0.5;

  // 7 overlapping billowing cloud lobes
  const lobes: Array<[number, number, number, number]> = [
    [0.0, 0.0, 0.54, 0.88],
    [-0.22, -0.14, 0.38, 0.65],
    [0.24, -0.1, 0.36, 0.62],
    [-0.18, 0.2, 0.36, 0.58],
    [0.2, 0.18, 0.34, 0.56],
    [0.02, -0.26, 0.3, 0.5],
    [-0.04, 0.25, 0.32, 0.48],
  ];

  for (let y = 0; y < size; y++) {
    const ny = (y - half) / half;
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const nx = (x - half) / half;
      const u = x / size;
      const idx = (y * size + x) * 4;

      const radial = Math.hypot(nx, ny);
      if (radial >= 0.98) {
        img.data[idx] = 255;
        img.data[idx + 1] = 255;
        img.data[idx + 2] = 255;
        img.data[idx + 3] = 0;
        continue;
      }

      const wisp = tileableFbm2D(u, v, 5, 4, 419);
      let density = 0;
      for (const [lx, ly, lr, lw] of lobes) {
        const d = Math.hypot(nx - lx, ny - ly) / lr;
        if (d < 1) {
          const s = 1 - d * d;
          density += s * s * lw;
        }
      }

      // Smooth outer envelope ensures exact 0 alpha well before quad border
      const edgeFade = Math.pow(Math.max(0, 1 - radial / 0.96), 1.65);
      const alpha = Math.max(0, Math.min(1, density * (0.52 + wisp * 0.72) * edgeFade));

      // Subtle internal self-shadowing (top-lit wispy volume)
      const shade = clampByte(212 + (-ny * 26) + (wisp - 0.5) * 32);
      img.data[idx] = shade;
      img.data[idx + 1] = shade;
      img.data[idx + 2] = shade;
      img.data[idx + 3] = clampByte(alpha * 255);
    }
  }

  ctx.putImageData(img, 0, 0);
  const tex = configureTexture(canvas, { repeat: false, srgb: true, anisotropy: 1 });
  textureCache.set(key, tex);
  return tex;
}

// ============================================================================
// 8. Elongated Plasma Bolt / Spark Streak Sprite (128x32)
// ============================================================================

/**
 * Generates a 128x32 bright-core elongated plasma bolt / spark streak sprite
 * with smooth tapered tail and zero hard quad borders.
 */
export function getSparkStreakTexture(): THREE.CanvasTexture {
  const key = 'spark_streak_bolt_v2';
  const cached = textureCache.get(key);
  if (cached) return cached;

  const width = 128;
  const height = 32;
  const [canvas, ctx] = createCanvas(width, height);
  const img = ctx.createImageData(width, height);

  for (let y = 0; y < height; y++) {
    const ny = (y / (height - 1)) * 2 - 1; // [-1, 1]
    for (let x = 0; x < width; x++) {
      const u = x / (width - 1); // 0 = tail, 1 = nose
      const idx = (y * width + x) * 4;

      // Tapered longitudinal intensity (hot nose near u = 0.78, graceful tail to 0)
      const noseFade = Math.max(0, 1 - Math.max(0, (u - 0.72) / 0.28));
      const tailFade = Math.pow(Math.min(1, u / 0.72), 1.55);
      const along = Math.pow(noseFade, 1.35) * tailFade;

      // Core thickness widens slightly toward nose and narrows into crisp tail
      const halfWidth = 0.16 + along * 0.55;
      const perpDist = Math.abs(ny) / Math.max(0.05, halfWidth);
      const perpHalo = 1.0 / (1.0 + perpDist * perpDist * 3.8);
      const edgeWindow = Math.max(0, 1 - ny * ny);

      // Blazing white inner needle
      const coreNeedle = Math.exp(-ny * ny * 38.0) * Math.pow(along, 0.75);

      const intensity = Math.max(0, Math.min(1, (perpHalo * along * 0.92 + coreNeedle * 0.65) * edgeWindow));
      img.data[idx] = 255;
      img.data[idx + 1] = 255;
      img.data[idx + 2] = 255;
      img.data[idx + 3] = clampByte(intensity * 255);
    }
  }

  ctx.putImageData(img, 0, 0);
  const tex = configureTexture(canvas, { repeat: false, srgb: true, anisotropy: 2 });
  textureCache.set(key, tex);
  return tex;
}

// ============================================================================
// 9. Inverse-Square Radial Glow Sprite (128x128 — Zero Hard Rim)
// ============================================================================

/**
 * Generates a physically-inspired inverse-square radial bloom sprite
 * (hot white core fading smoothly into a silky halo with zero circular rim artifact).
 */
export function getGlowSpriteTexture(): THREE.CanvasTexture {
  const key = 'glow_sprite_radial_v2';
  const cached = textureCache.get(key);
  if (cached) return cached;

  const size = 128;
  const [canvas, ctx] = createCanvas(size, size);
  const img = ctx.createImageData(size, size);
  const half = (size - 1) * 0.5;

  for (let y = 0; y < size; y++) {
    const dy = (y - half) / half;
    for (let x = 0; x < size; x++) {
      const dx = (x - half) / half;
      const idx = (y * size + x) * 4;
      const r = Math.hypot(dx, dy);

      if (r >= 1.0) {
        img.data[idx] = 255;
        img.data[idx + 1] = 255;
        img.data[idx + 2] = 255;
        img.data[idx + 3] = 0;
        continue;
      }

      // Smooth cubic window kills any rim cutoff at r = 1.0
      const window = Math.pow(1 - r * r, 2.2);
      // Inverse-square optical falloff + tight incandescent core
      const optical = (1.0 / (1.0 + 14.0 * r * r)) * 0.78 + Math.exp(-r * r * 18.0) * 0.45;
      const alpha = Math.max(0, Math.min(1, optical * window));

      img.data[idx] = 255;
      img.data[idx + 1] = 255;
      img.data[idx + 2] = 255;
      img.data[idx + 3] = clampByte(alpha * 255);
    }
  }

  ctx.putImageData(img, 0, 0);
  const tex = configureTexture(canvas, { repeat: false, srgb: true, anisotropy: 1 });
  textureCache.set(key, tex);
  return tex;
}

// ============================================================================
// 10. Ultra-Crisp Sci-Fi Tactical Reticle Ring Decal (512x512)
// ============================================================================

/**
 * Generates an ultra-crisp 512x512 modern sci-fi precision tactical reticle with sleek
 * thin outer hairline, 4 chamfered quadrant accent arcs, minimal precision ticks, and silky rim glow.
 */
export function getRingDecalTexture(): THREE.CanvasTexture {
  const key = 'ring_decal_tactical_v3';
  const cached = textureCache.get(key);
  if (cached) return cached;

  const size = 512;
  const [canvas, ctx] = createCanvas(size, size);
  const half = size * 0.5;
  const outerR = half - 20;
  const midR = outerR - 14;
  const innerR = outerR - 30;

  ctx.clearRect(0, 0, size, size);

  // Silky feathered interior rim aura
  const rimGrad = ctx.createRadialGradient(half, half, innerR * 0.62, half, half, outerR + 10);
  rimGrad.addColorStop(0.0, 'rgba(255, 255, 255, 0.0)');
  rimGrad.addColorStop(0.68, 'rgba(255, 255, 255, 0.03)');
  rimGrad.addColorStop(0.88, 'rgba(255, 255, 255, 0.16)');
  rimGrad.addColorStop(0.95, 'rgba(255, 255, 255, 0.28)');
  rimGrad.addColorStop(1.0, 'rgba(255, 255, 255, 0.0)');
  ctx.fillStyle = rimGrad;
  ctx.beginPath();
  ctx.arc(half, half, outerR + 10, 0, Math.PI * 2);
  ctx.fill();

  // Sleek crisp primary outer hairline ring
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.88)';
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.arc(half, half, outerR, 0, Math.PI * 2);
  ctx.stroke();

  // 4 bold sweeping quadrant accent arcs slightly inside outer rim
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.96)';
  ctx.lineWidth = 4.2;
  ctx.lineCap = 'butt';
  for (let q = 0; q < 4; q++) {
    const startA = q * (Math.PI / 2) + 0.22;
    const endA = (q + 1) * (Math.PI / 2) - 0.22;
    ctx.beginPath();
    ctx.arc(half, half, midR, startA, endA);
    ctx.stroke();
  }

  // Delicate inner hairline orbit track
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.34)';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.arc(half, half, innerR, 0, Math.PI * 2);
  ctx.stroke();

  // 4 sleek cardinal alignment pins + 8 subtle ordinal micro-ticks (zero cluttered compass ticks!)
  for (let i = 0; i < 12; i++) {
    const angle = (i / 12) * Math.PI * 2;
    const isCardinal = i % 3 === 0;
    const tickIn = isCardinal ? innerR - 6 : midR - 5;
    const tickOut = isCardinal ? outerR + 7 : outerR - 1;

    ctx.strokeStyle = isCardinal ? 'rgba(255, 255, 255, 0.96)' : 'rgba(255, 255, 255, 0.44)';
    ctx.lineWidth = isCardinal ? 3.0 : 1.5;
    ctx.beginPath();
    ctx.moveTo(half + Math.cos(angle) * tickIn, half + Math.sin(angle) * tickIn);
    ctx.lineTo(half + Math.cos(angle) * tickOut, half + Math.sin(angle) * tickOut);
    ctx.stroke();
  }

  const tex = configureTexture(canvas, { repeat: false, srgb: true, anisotropy: 8 });
  textureCache.set(key, tex);
  return tex;
}

// ============================================================================
// 11. Realistic Scorched Blast Crater & Radial Ejecta Ground Decal (256x256)
// ============================================================================

export function getCraterDecalTexture(): THREE.CanvasTexture {
  const key = 'crater_decal_v1';
  const cached = textureCache.get(key);
  if (cached) return cached;

  const size = 256;
  const [canvas, ctx] = createCanvas(size, size);
  const img = ctx.createImageData(size, size);
  const half = (size - 1) * 0.5;

  for (let y = 0; y < size; y++) {
    const dy = (y - half) / half;
    for (let x = 0; x < size; x++) {
      const dx = (x - half) / half;
      const idx = (y * size + x) * 4;
      const r = Math.hypot(dx, dy);
      if (r >= 0.98) {
        img.data[idx + 3] = 0;
        continue;
      }

      const ang = Math.atan2(dy, dx);
      // Organic radial ejecta streaks + fractured rim modulation
      const rayA = Math.sin(ang * 7.0 + 0.8) * 0.5 + 0.5;
      const rayB = Math.sin(ang * 13.0 - 1.9 + r * 3.0) * 0.5 + 0.5;
      const grit = hash2D(x >> 1, y >> 1, 7717);
      const distort = (rayA * 0.12 + rayB * 0.08 - 0.1);
      const nr = r + distort;

      // Deep dark carbonized blast bowl (nr < 0.42), bright dusty displaced earthen rim (0.42..0.58),
      // tapering soot ejecta rays (0.58..0.95)
      const bowl = Math.max(0, 1.0 - nr / 0.46);
      const rim = Math.exp(-Math.pow((nr - 0.52) / 0.11, 2.0));
      const ejecta = Math.max(0, 1.0 - nr / 0.94) * (0.35 + 0.65 * (rayA * 0.6 + rayB * 0.4));
      const edgeFade = Math.pow(Math.max(0, 1.0 - r / 0.96), 1.6);

      // Color: deep charcoal center, warm scorched umber rim, dusty soot halo
      const shade = 24 + rim * 54 + grit * 16 - bowl * 14;
      img.data[idx] = clampByte(shade * 1.12);
      img.data[idx + 1] = clampByte(shade * 0.94);
      img.data[idx + 2] = clampByte(shade * 0.82);

      const alpha = Math.max(0, Math.min(1, (bowl * 0.78 + rim * 0.46 + ejecta * 0.44) * edgeFade));
      img.data[idx + 3] = clampByte(alpha * 255);
    }
  }

  ctx.putImageData(img, 0, 0);

  // Subtle radial blast fractures emanating from the crater bowl
  const rng = createSeededRng(90421);
  ctx.lineCap = 'round';
  for (let i = 0; i < 12; i++) {
    let a = (i / 12) * Math.PI * 2 + (rng() - 0.5) * 0.35;
    let rad = 18 + rng() * 14;
    ctx.strokeStyle = 'rgba(12, 9, 8, 0.55)';
    ctx.lineWidth = 1.2 + rng() * 1.3;
    ctx.beginPath();
    ctx.moveTo(half + Math.cos(a) * rad, half + Math.sin(a) * rad);
    for (let s = 0; s < 4; s++) {
      rad += 14 + rng() * 14;
      a += (rng() - 0.5) * 0.24;
      ctx.lineTo(half + Math.cos(a) * rad, half + Math.sin(a) * rad);
    }
    ctx.stroke();
  }

  const tex = configureTexture(canvas, { repeat: false, srgb: true, anisotropy: 4 });
  textureCache.set(key, tex);
  return tex;
}

// ============================================================================
// Clean Disposal of All Cached Procedural Textures
// ============================================================================

export function disposeTextureCache(): void {
  const disposed = new Set<THREE.Texture>();
  for (const tex of textureCache.values()) {
    if (!disposed.has(tex)) {
      tex.dispose();
      disposed.add(tex);
    }
  }
  textureCache.clear();

  for (const set of pbrCache.values()) {
    for (const tex of [set.map, set.bumpMap, set.roughnessMap]) {
      if (!disposed.has(tex)) {
        tex.dispose();
        disposed.add(tex);
      }
    }
  }
  for (const shared of armorSharedMaps.values()) {
    for (const tex of [shared.bumpMap, shared.roughnessMap]) {
      if (!disposed.has(tex)) {
        tex.dispose();
        disposed.add(tex);
      }
    }
  }
  armorSharedMaps.clear();
  pbrCache.clear();
}
