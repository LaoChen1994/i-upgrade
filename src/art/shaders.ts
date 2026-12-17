// ============================================================================
// LAST BEACON: ASHES OF TERRA (《最后信标：地球余烬》)
// Custom GLSL ShaderMaterial Library for AAA Sci-Fi Glow, Energy & Holograms
// ============================================================================

import * as THREE from 'three';

// Shared GLSL hash & value-noise helper block for procedural plasma/lava turbulence
const GLSL_NOISE_HELPERS = /* glsl */ `
float hash21(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

float valueNoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  float a = hash21(i);
  float b = hash21(i + vec2(1.0, 0.0));
  float c = hash21(i + vec2(0.0, 1.0));
  float d = hash21(i + vec2(1.0, 1.0));
  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
}

float fbm2(vec2 p) {
  float v = 0.0;
  float a = 0.5;
  mat2 rot = mat2(0.8, 0.6, -0.6, 0.8);
  for (int i = 0; i < 4; i++) {
    v += a * valueNoise(p);
    p = rot * p * 2.04 + vec2(17.3, 9.2);
    a *= 0.5;
  }
  return v;
}
`;

// ============================================================================
// 1. Volumetric Skybeam / Energy Column Shader
// ============================================================================

/**
 * Custom GLSL ShaderMaterial for soft volumetric light columns
 * (Ark Beacon skybeam, Relic Drop Pod beacon, Orbital Strike column, Level-Up pillar).
 *
 * Features:
 * - View-angle Fresnel edge softening (`pow(abs(dot(N, V)), 1.6)`) so cylinder edges vanish softly
 * - Smooth vertical fade at bottom emitter and top sky dissipation
 * - Upward-scrolling plasma energy filaments and helical shimmer bands (`uTime`)
 * - HDR core intensity calibrated so UnrealBloom catches the inner plasma gracefully
 *
 * Uniforms: `uTime`, `uColor`, `uOpacity`
 */
export function createVolumetricBeamMaterial(
  colorHex: string,
  opacity = 0.72
): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uColor: { value: new THREE.Color(colorHex) },
      uOpacity: { value: opacity },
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
      uniform float uOpacity;

      varying vec2 vUv;
      varying vec3 vWorldNormal;
      varying vec3 vViewDir;

      ${GLSL_NOISE_HELPERS}

      void main() {
        vec3 N = normalize(vWorldNormal);
        vec3 V = normalize(vViewDir);

        // Soft cylindrical volumetric falloff — brightest along axis, 0 at silhouette edge
        float ndotv = abs(dot(N, V));
        float edgeSoft = pow(ndotv, 1.6);
        float hotCore = pow(ndotv, 4.2);

        // Smooth vertical fade at ground base & upper sky
        float bottomFade = smoothstep(0.0, 0.14, vUv.y);
        float topFade = smoothstep(1.0, 0.68, vUv.y);
        float verticalMask = bottomFade * topFade;

        // Upward-scrolling plasma energy bands & vertical ionizing filaments
        float bands = sin(vUv.y * 18.0 - uTime * 3.6) * 0.5 + 0.5;
        float helix = sin(vUv.x * 18.84955 + vUv.y * 14.0 - uTime * 4.4) * 0.5 + 0.5;
        float noiseFlow = fbm2(vec2(vUv.x * 5.0, vUv.y * 7.0 - uTime * 1.45));

        float plasmaEnergy = 0.62 + 0.24 * bands + 0.20 * helix * noiseFlow + 0.18 * noiseFlow;

        // Ground emitter flare intensifies near base
        float emitterBoost = exp(-vUv.y * 5.2) * 0.65;

        // Mix saturated beam color toward incandescent white-hot HDR core
        vec3 baseCol = uColor * (1.28 + emitterBoost);
        vec3 hdrCol = mix(baseCol, vec3(1.95, 2.0, 2.15), hotCore * 0.72 + emitterBoost * 0.28);

        float alpha = edgeSoft * verticalMask * plasmaEnergy * uOpacity;
        alpha = clamp(alpha, 0.0, 1.0);

        // Premultiply-style output for clean AdditiveBlending HDR bloom
        gl_FragColor = vec4(hdrCol * alpha, alpha);
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });
}

// ============================================================================
// 2. Holographic Hexagonal Energy Shield Shader
// ============================================================================

/**
 * Custom GLSL ShaderMaterial with Fresnel rim glow, razor-sharp procedural hexagonal
 * energy lattice, and upward scanline shimmer — built for Echo-7's curved shield,
 * Alloy Wall hardlight barriers, and holographic afterimages.
 *
 * Uniforms: `uTime`, `uColor`, `uOpacity`, `uHexScale`
 */
export function createHoloShieldMaterial(
  colorHex: string,
  opacity = 0.48
): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uColor: { value: new THREE.Color(colorHex) },
      uOpacity: { value: opacity },
      uHexScale: { value: 11.0 },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      varying vec3 vWorldNormal;
      varying vec3 vViewDir;
      varying vec3 vLocalPos;

      void main() {
        vUv = uv;
        vLocalPos = position;
        vec4 worldPos = modelMatrix * vec4(position, 1.0);
        vWorldNormal = normalize(mat3(modelMatrix) * normal);
        vViewDir = normalize(cameraPosition - worldPos.xyz);
        gl_Position = projectionMatrix * viewMatrix * worldPos;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform vec3 uColor;
      uniform float uOpacity;
      uniform float uHexScale;

      varying vec2 vUv;
      varying vec3 vWorldNormal;
      varying vec3 vViewDir;
      varying vec3 vLocalPos;

      // Analytic flat-top hexagon edge distance (0 at cell border, 0.5 at cell center)
      float hexEdgeDist(vec2 p) {
        const vec2 s = vec2(1.0, 1.7320508);
        vec2 h = s * 0.5;
        vec2 a = mod(p, s) - h;
        vec2 b = mod(p - h, s) - h;
        vec2 gv = dot(a, a) < dot(b, b) ? a : b;
        vec2 av = abs(gv);
        float edge = max(dot(av, normalize(s)), av.x);
        return 0.5 - edge;
      }

      void main() {
        vec3 N = normalize(vWorldNormal);
        vec3 V = normalize(vViewDir);

        // Glowing Fresnel silhouette rim
        float ndotv = abs(dot(N, V));
        float fresnel = pow(1.0 - ndotv, 2.35);

        // Procedural hexagonal energy lattice
        vec2 hexUv = vUv * vec2(uHexScale, uHexScale * 0.85);
        float dEdge = hexEdgeDist(hexUv);
        float hexLine = 1.0 - smoothstep(0.025, 0.085, dEdge);
        float hexHalo = 1.0 - smoothstep(0.0, 0.22, dEdge);

        // Fine CRT-style horizontal scanlines + upward shield recharge sweep
        float scanline = 0.82 + 0.18 * sin(vUv.y * 95.0 - uTime * 9.0);
        float sweepWave = pow(max(0.0, sin(vUv.y * 5.2 - uTime * 2.6)), 6.0);

        // Soft vertical edge framing
        float edgeFrame = smoothstep(0.0, 0.08, vUv.y) * smoothstep(1.0, 0.92, vUv.y);
        float borderGlow = (1.0 - edgeFrame) * 0.65;

        float pattern = 0.14 + hexLine * 0.95 + hexHalo * 0.22 + fresnel * 1.25 + sweepWave * 0.65 + borderGlow;
        float alpha = clamp(pattern * scanline * uOpacity, 0.0, 1.0);

        // HDR rim and hex lattice lines catch bloom cleanly
        vec3 col = uColor * (1.15 + hexLine * 0.65 + sweepWave * 0.55);
        col = mix(col, vec3(1.85, 2.0, 2.15), clamp(fresnel * 0.65 + hexLine * 0.35 + sweepWave * 0.4, 0.0, 1.0));

        gl_FragColor = vec4(col * alpha, alpha);
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });
}

// ============================================================================
// 3. Pulsing Reactor Energy Core Shader (HDR Emissive for UnrealBloom)
// ============================================================================

/**
 * Custom GLSL ShaderMaterial for pulsing plasma reactor cores
 * (Ark Beacon heart, Plasma Mortar chamber, Boss cores, Relic crystals).
 * Uses domain-warped plasma turbulence + Fresnel rim shift + HDR emissive intensity (>1.2).
 *
 * Uniforms: `uTime`, `uCoreColor`, `uEdgeColor`, `uIntensity`
 */
export function createEnergyCoreMaterial(
  coreHex: string,
  edgeHex: string
): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uCoreColor: { value: new THREE.Color(coreHex) },
      uEdgeColor: { value: new THREE.Color(edgeHex) },
      uIntensity: { value: 1.65 },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      varying vec3 vWorldNormal;
      varying vec3 vViewDir;
      varying vec3 vObjPos;

      void main() {
        vUv = uv;
        vObjPos = position;
        vec4 worldPos = modelMatrix * vec4(position, 1.0);
        vWorldNormal = normalize(mat3(modelMatrix) * normal);
        vViewDir = normalize(cameraPosition - worldPos.xyz);
        gl_Position = projectionMatrix * viewMatrix * worldPos;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform vec3 uCoreColor;
      uniform vec3 uEdgeColor;
      uniform float uIntensity;

      varying vec2 vUv;
      varying vec3 vWorldNormal;
      varying vec3 vViewDir;
      varying vec3 vObjPos;

      ${GLSL_NOISE_HELPERS}

      void main() {
        vec3 N = normalize(vWorldNormal);
        vec3 V = normalize(vViewDir);
        float ndotv = clamp(abs(dot(N, V)), 0.0, 1.0);
        float fresnel = pow(1.0 - ndotv, 1.9);

        // Spherical/triplanar-like UV flow so poles do not pinch harshly
        vec2 flowCoord = vec2(
          atan(vObjPos.z, vObjPos.x) * 0.95 + vUv.x * 2.0,
          vObjPos.y * 2.4 + vUv.y * 2.0
        );

        // 2-stage domain-warped plasma turbulence
        float n1 = fbm2(flowCoord * 1.8 + vec2(uTime * 0.55, -uTime * 0.42));
        float n2 = fbm2(flowCoord * 3.1 + vec2(n1 * 2.2 - uTime * 0.72, n1 * 1.7 + uTime * 0.48));
        float plasma = smoothstep(0.22, 0.85, n2);

        // Rhythmic reactor heartbeat pulse
        float pulse = 0.88 + 0.16 * sin(uTime * 3.4) + 0.06 * sin(uTime * 8.1);

        // Hot incandescent core transitioning to saturated energy rim
        vec3 col = mix(uEdgeColor, uCoreColor, clamp(plasma * 0.75 + ndotv * 0.45, 0.0, 1.0));
        // Incandescent white-hot veins along peak plasma filaments
        float hotFilament = pow(plasma, 3.0) * (0.55 + 0.45 * ndotv);
        col = mix(col, vec3(1.65, 1.72, 1.85), hotFilament * 0.72);
        // Bright Fresnel containment shell rim
        col += uEdgeColor * fresnel * 0.95;

        gl_FragColor = vec4(col * uIntensity * pulse, 1.0);
      }
    `,
    transparent: false,
    side: THREE.FrontSide,
  });
}

// ============================================================================
// 4. Outpost Dawn Anti-Aliased Tactical Build Grid Shader
// ============================================================================

/**
 * Custom GLSL ShaderMaterial for the Outpost Dawn buildable perimeter.
 * Renders crisp anti-aliased 2m build-snap grid lines & 10m sector lines in world space
 * using screen-space derivatives (`fwidth`), with smooth radial falloff and radar sweep pulse.
 *
 * Uniforms: `uTime`, `uColor`, `uRadius`, `uOpacity`
 */
export function createTacticalGridMaterial(
  colorHex: string,
  radius: number
): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uColor: { value: new THREE.Color(colorHex) },
      uRadius: { value: Math.max(2.0, radius) },
      uOpacity: { value: 0.56 },
    },
    vertexShader: /* glsl */ `
      varying vec3 vWorldPos;

      void main() {
        vec4 worldPos = modelMatrix * vec4(position, 1.0);
        vWorldPos = worldPos.xyz;
        gl_Position = projectionMatrix * viewMatrix * worldPos;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform vec3 uColor;
      uniform float uRadius;
      uniform float uOpacity;

      varying vec3 vWorldPos;

      float gridLine(vec2 coord, float thickness) {
        vec2 grid = abs(fract(coord - 0.5) - 0.5) / max(fwidth(coord), vec2(0.0001));
        float line = min(grid.x, grid.y);
        return 1.0 - min(line / thickness, 1.0);
      }

      void main() {
        vec2 xz = vWorldPos.xz;
        float dist = length(xz);

        // Discard cleanly outside build zone perimeter
        if (dist > uRadius + 0.65) discard;

        // 2.0m build-snap minor grid + 10.0m tactical major grid
        float minorGrid = gridLine(xz / 2.0, 1.25);
        float majorGrid = gridLine(xz / 10.0, 1.85);

        // Subtle corner crosshairs at 2m intersections
        vec2 cellFrac = abs(fract(xz / 2.0 + 0.5) - 0.5);
        float nodeDot = 1.0 - smoothstep(0.03, 0.08, length(cellFrac));

        // Inner beacon clearance ring fade (soften right underneath Ark Beacon plinth)
        float innerClear = smoothstep(3.4, 5.8, dist);
        // Smooth radial outer falloff
        float radialFade = (1.0 - smoothstep(uRadius * 0.68, uRadius, dist)) * innerClear;

        // Crisp segmented glowing tactical perimeter boundary ring (sleek, balanced bloom)
        float angle = atan(xz.y, xz.x);
        float perimSeg = smoothstep(0.08, 0.24, abs(fract(angle / 0.26179938) - 0.5));
        float perimCore = 1.0 - smoothstep(0.0, 0.16, abs(dist - uRadius));
        float perimHalo = (1.0 - smoothstep(0.0, 0.48, abs(dist - uRadius))) * 0.28;
        float perimRing = perimCore * (0.45 + 0.55 * perimSeg) + perimHalo;
        float perimInner = (1.0 - smoothstep(0.0, 0.09, abs(dist - (uRadius - 0.75)))) * 0.42;

        // Outward-sweeping radar sonar pulse wave
        float pulseRadius = mod(uTime * 7.5, uRadius + 8.0);
        float radarWave = exp(-pow((dist - pulseRadius) * 0.55, 2.0)) * 0.72 * radialFade;

        float intensity =
          (minorGrid * 0.30 + majorGrid * 0.62 + nodeDot * 0.22) * radialFade +
          radarWave * (0.24 + minorGrid * 0.68) +
          (perimRing * 0.86 + perimInner);

        float alpha = clamp(intensity * uOpacity, 0.0, 1.0);
        if (alpha < 0.004) discard;

        // Keep perimeter sleek cyan-tinted rather than over-exposed white
        vec3 col = uColor * (1.0 + radarWave * 0.48 + perimRing * 0.42);
        col = mix(col, vec3(1.15, 1.48, 1.65), clamp(perimCore * 0.38 + radarWave * 0.22, 0.0, 1.0));

        gl_FragColor = vec4(col * alpha, alpha);
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });
}

// ============================================================================
// 5. Volcanic / Obsidian Ground Fissure Shader
// ============================================================================

/**
 * Custom GLSL ShaderMaterial for glowing volcanic / obsidian rift cracks
 * with pulsing molten energy veins that taper smoothly into dark ground crust.
 *
 * Uniforms: `uTime`, `uColor`, `uIntensity`
 */
export function createGroundFissureMaterial(colorHex: string): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uColor: { value: new THREE.Color(colorHex) },
      uIntensity: { value: 1.75 },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;

      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform vec3 uColor;
      uniform float uIntensity;

      varying vec2 vUv;

      ${GLSL_NOISE_HELPERS}

      void main() {
        // Taper fissure cleanly at both longitudinal ends (vUv.x) and lateral edges (vUv.y)
        float alongMask = smoothstep(0.0, 0.18, vUv.x) * smoothstep(1.0, 0.82, vUv.x);

        // Domain-warped jagged rift centerline
        float warp = (fbm2(vec2(vUv.x * 5.5, 1.7)) - 0.5) * 0.36;
        float distFromCenter = abs((vUv.y - 0.5) * 2.0 + warp);

        // Dynamic crust crack width modulated by organic rock noise
        float rockMask = fbm2(vec2(vUv.x * 9.0, vUv.y * 4.5));
        float crackWidth = (0.34 + rockMask * 0.34) * alongMask;

        float outerGlow = 1.0 - smoothstep(crackWidth * 0.35, crackWidth + 0.22, distFromCenter);
        float magmaCore = 1.0 - smoothstep(0.0, max(0.06, crackWidth * 0.52), distFromCenter);

        // Flowing molten veins pulsing rhythmically beneath the fissure
        float flow = fbm2(vec2(vUv.x * 7.5 - uTime * 0.45, vUv.y * 5.0 + uTime * 0.18));
        float pulse = 0.78 + 0.28 * sin(uTime * 2.6 + vUv.x * 9.0 + flow * 4.0);

        float vein = smoothstep(0.26, 0.82, flow) * magmaCore;
        float energy = (outerGlow * 0.55 + magmaCore * 0.85 + vein * 0.9) * alongMask * pulse;

        float alpha = clamp(energy, 0.0, 1.0);
        if (alpha < 0.008) discard;

        // Deep glowing rift color transitioning to incandescent white-amber molten core
        vec3 col = mix(uColor * 0.85, uColor * 1.45, magmaCore);
        col = mix(col, vec3(2.1, 1.95, 1.55), clamp(vein * 0.82, 0.0, 1.0));

        gl_FragColor = vec4(col * uIntensity * alpha, alpha);
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });
}

// ============================================================================
// 6. Hollow Fresnel Ascension Column Shader (Level-Up / Evolution Pillar)
// ============================================================================

/**
 * Custom GLSL ShaderMaterial for AAA Level-Up & Ascension energy columns.
 * Unlike solid additive cylinders that blow out into a white blob, this uses a hollow
 * Fresnel energy sheath + upward-scrolling holographic light ribbons & twin helical
 * streams so the hero mech inside remains crisp and brightly framed.
 *
 * Uniforms: `uTime`, `uColor`, `uAccentColor`, `uOpacity`
 */
export function createAscensionColumnMaterial(
  primaryHex = '#facc15',
  accentHex = '#38bdf8',
  opacity = 0.78
): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uColor: { value: new THREE.Color(primaryHex) },
      uAccentColor: { value: new THREE.Color(accentHex) },
      uOpacity: { value: opacity },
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

      ${GLSL_NOISE_HELPERS}

      void main() {
        vec3 N = normalize(vWorldNormal);
        vec3 V = normalize(vViewDir);
        float ndotv = abs(dot(N, V));

        // Hollow Fresnel cylinder sheath: translucent in center (reveals mech), crisp glow along silhouette rims
        float rimSheath = pow(1.0 - ndotv, 1.65) * 0.88 + 0.08 * ndotv;
        // Soft silhouette anti-alias edge fade at extreme grazing angle
        float grazingFade = smoothstep(0.02, 0.22, ndotv);

        // Smooth base launch flare & graceful upper sky dissipation
        float bottomFade = smoothstep(0.0, 0.07, vUv.y);
        float topFade = pow(1.0 - smoothstep(0.28, 1.0, vUv.y), 1.35);
        float verticalMask = bottomFade * topFade;

        // 8 crisp vertical rising holographic light ribbons
        float angle = vUv.x * 6.2831853;
        float ribbonA = pow(0.5 + 0.5 * sin(angle * 6.0 + vUv.y * 8.0 - uTime * 5.2), 6.0);
        float ribbonB = pow(0.5 + 0.5 * sin(angle * 10.0 - vUv.y * 12.0 - uTime * 3.8), 8.0);

        // Fine upward-streaming plasma wisps & energy data bars
        float flow = fbm2(vec2(vUv.x * 8.0, vUv.y * 5.5 - uTime * 2.4));
        float streak = smoothstep(0.45, 0.86, flow) * (0.45 + 0.55 * ribbonA);

        // Ground ignition collar concentrated near y=0..0.18
        float baseFlare = exp(-vUv.y * 9.0) * 0.85;

        // Color blend: golden base/ribbons interwoven with cyan secondary helix
        float accentMix = clamp(ribbonB * 0.85 + vUv.y * 0.45, 0.0, 1.0);
        vec3 col = mix(uColor, uAccentColor, accentMix);
        // Subtle warm-white edge highlight calibrated to stay rich golden-cyan under Bloom
        col = mix(col * 1.15, vec3(1.42, 1.38, 1.25), clamp(ribbonA * 0.35 + baseFlare * 0.35, 0.0, 0.65));

        float energy = (rimSheath * 0.68 + ribbonA * 0.58 + ribbonB * 0.44 + streak * 0.42 + baseFlare * 0.52);
        float alpha = clamp(energy * grazingFade * verticalMask * uOpacity, 0.0, 0.92);
        if (alpha < 0.005) discard;

        gl_FragColor = vec4(col * alpha, alpha);
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });
}

// ============================================================================
// 7. Infinite-Resolution Procedural GLSL Shockwave Ring Shader
// ============================================================================

/**
 * Custom GLSL ShaderMaterial for expanding ground shockwaves (2m to 44m).
 * Renders a razor-sharp incandescent leading plasma crest, animated sci-fi arc
 * segments, chromatic inner echo ring, and turbulent plasma wake with zero texture blur.
 *
 * Uniforms: `uTime`, `uProgress`, `uColor`, `uAccentColor`, `uOpacity`
 */
export function createShockwaveRingMaterial(
  primaryHex: string,
  accentHex?: string
): THREE.ShaderMaterial {
  const primary = new THREE.Color(primaryHex);
  const accent = accentHex
    ? new THREE.Color(accentHex)
    : primary.clone().lerp(new THREE.Color('#ffffff'), 0.45);
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uProgress: { value: 0 },
      uColor: { value: primary },
      uAccentColor: { value: accent },
      uOpacity: { value: 0.95 },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;

      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uProgress;
      uniform vec3 uColor;
      uniform vec3 uAccentColor;
      uniform float uOpacity;

      varying vec2 vUv;

      ${GLSL_NOISE_HELPERS}

      void main() {
        vec2 p = vUv * 2.0 - 1.0;
        float r = length(p);
        if (r > 1.0 || r < 0.08) discard;

        float angle = atan(p.y, p.x);

        // Razor-sharp leading shockwave crest near outer perimeter (r=0.90)
        float crestWidth = mix(0.042, 0.022, uProgress);
        float leadingCrest = exp(-pow((r - 0.90) / crestWidth, 2.0));

        // Delicate secondary harmonic echo ring trailing behind the crest
        float echoRing = exp(-pow((r - 0.76) / 0.016, 2.0)) * 0.58;

        // Animated precision sci-fi segmented arc accents along r=0.84
        float segAngle = angle + uTime * 1.45;
        float arcDash = smoothstep(0.14, 0.24, abs(fract(segAngle / 0.78539816) - 0.5));
        float arcTrack = exp(-pow((r - 0.84) / 0.012, 2.0)) * arcDash * 0.72;

        // 4 subtle cardinal energy flare nodes on the shockwave ring
        float cardAngle = abs(fract((angle + uTime * 0.9) / 1.5707963 + 0.5) - 0.5);
        float cardNode = (1.0 - smoothstep(0.0, 0.045, cardAngle)) * exp(-pow((r - 0.90) / 0.045, 2.0)) * 0.75;

        // Turbulent plasma wake trailing inside the leading wave (0.48 -> 0.90)
        float wakeMask = smoothstep(0.46, 0.88, r) * (1.0 - smoothstep(0.90, 0.99, r));
        float turb = valueNoise(vec2(angle * 4.5 + uTime * 1.2, r * 12.0 - uTime * 3.5));
        float wake = wakeMask * (0.14 + 0.26 * turb) * (1.0 - uProgress * 0.45);

        // Clean outer silhouette fade
        float outerEdge = 1.0 - smoothstep(0.94, 1.0, r);

        float energy = (leadingCrest * 1.15 + echoRing + arcTrack + cardNode + wake) * outerEdge;
        float alpha = clamp(energy * uOpacity, 0.0, 1.0);
        if (alpha < 0.006) discard;

        // Rich saturated body with crisp incandescent leading edge
        vec3 col = mix(uColor * 1.08, uAccentColor * 1.32, clamp(leadingCrest * 0.65 + cardNode * 0.5, 0.0, 1.0));
        col = mix(col, vec3(1.55, 1.58, 1.68), clamp(pow(leadingCrest, 2.2) * 0.48, 0.0, 0.55));

        gl_FragColor = vec4(col * alpha, alpha);
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });
}

// ============================================================================
// 8. Sleek Procedural GLSL Ground Tactical Aura Shader (Foot Reticle / Overclock / Matrix)
// ============================================================================

/**
 * Custom GLSL ShaderMaterial for persistent ground-level sci-fi tactical halos.
 * - `style = 0`: Whisper-clean Mech foot reticle (4 curved holographic arcs + crisp inner hairline + subtle ground glow)
 * - `style = 1`: Radiant Harmonic Field (Apex Evolution / Tower Overclock / Solaris 14m Dyson Matrix)
 *
 * Uniforms: `uTime`, `uColor`, `uAccentColor`, `uOpacity`, `uStyle`
 */
export function createTacticalAuraMaterial(
  primaryHex: string,
  accentHex = '#e0f2fe',
  opacity = 0.68,
  style: 0 | 1 = 0
): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uColor: { value: new THREE.Color(primaryHex) },
      uAccentColor: { value: new THREE.Color(accentHex) },
      uOpacity: { value: opacity },
      uStyle: { value: style },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;

      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform vec3 uColor;
      uniform vec3 uAccentColor;
      uniform float uOpacity;
      uniform float uStyle;

      varying vec2 vUv;

      void main() {
        vec2 p = vUv * 2.0 - 1.0;
        float r = length(p);
        if (r > 1.0) discard;

        float angle = atan(p.y, p.x);
        float outerMask = 1.0 - smoothstep(0.95, 1.0, r);

        if (uStyle < 0.5) {
          // STYLE 0: Sleek Mech Foot Tactical Halo (ultra-clean, zero clutter)
          float a1 = angle + uTime * 0.45;
          float a2 = angle - uTime * 0.32;

          // 4 clean sweeping outer quadrant arcs (r = 0.87)
          float quadGap = smoothstep(0.06, 0.13, abs(fract(a1 / 1.5707963) - 0.5));
          float outerArc = exp(-pow((r - 0.87) / 0.022, 2.0)) * quadGap;

          // 4 subtle corner tick brackets framing the arc gaps (r = 0.92)
          float cornerTick = (1.0 - smoothstep(0.02, 0.055, abs(fract(a1 / 1.5707963) - 0.5)))
            * exp(-pow((r - 0.90) / 0.032, 2.0)) * 0.85;

          // Delicate counter-rotating inner hairline ring (r = 0.72)
          float innerDash = smoothstep(0.08, 0.18, abs(fract(a2 / 0.78539816) - 0.5));
          float innerLine = exp(-pow((r - 0.72) / 0.011, 2.0)) * (0.35 + 0.65 * innerDash) * 0.52;

          // Whisper-soft ambient ground shadow-lift glow under the chassis
          float softPool = exp(-pow((r - 0.76) / 0.22, 2.0)) * 0.16;

          float intensity = (outerArc * 0.92 + cornerTick + innerLine + softPool) * outerMask;
          float alpha = clamp(intensity * uOpacity, 0.0, 0.92);
          if (alpha < 0.006) discard;

          vec3 col = mix(uColor, uAccentColor, clamp(outerArc * 0.42 + cornerTick * 0.55, 0.0, 0.75));
          gl_FragColor = vec4(col * 1.18 * alpha, alpha);
        } else {
          // STYLE 1: Radiant Harmonic Field (Overclock / Apex Aura / Solaris Dyson Matrix)
          float a1 = angle + uTime * 0.55;
          float a2 = angle - uTime * 0.85;

          // Crisp primary outer containment ring with 8 segmented harmonic gates (r = 0.91)
          float gate = smoothstep(0.04, 0.11, abs(fract(a1 / 0.78539816) - 0.5));
          float outerRing = exp(-pow((r - 0.91) / 0.018, 2.0)) * (0.42 + 0.58 * gate);

          // 8 crisp diamond resonance pips around perimeter
          float pipAng = abs(fract(a1 / 0.78539816) - 0.5);
          float pip = (1.0 - smoothstep(0.0, 0.032, pipAng)) * exp(-pow((r - 0.91) / 0.038, 2.0)) * 1.05;

          // Counter-rotating dual inner sacred-geometry arc rings (r = 0.78 & r = 0.58)
          float innerSegA = smoothstep(0.12, 0.22, abs(fract(a2 / 1.0471975) - 0.5));
          float innerRingA = exp(-pow((r - 0.79) / 0.013, 2.0)) * innerSegA * 0.68;

          float innerSegB = smoothstep(0.18, 0.28, abs(fract(a1 / 1.5707963 + 0.25) - 0.5));
          float innerRingB = exp(-pow((r - 0.56) / 0.011, 2.0)) * innerSegB * 0.36;

          // Outward-pulsing harmonic energy ripple sweeping across the domain
          float wavePos = fract(uTime * 0.55);
          float sweep = exp(-pow((r - wavePos * 0.92) / 0.055, 2.0)) * (1.0 - wavePos) * 0.38;

          // Soft interior domain sheen (stronger near rim, subtle in center)
          float rimGlow = exp(-pow((r - 0.86) / 0.14, 2.0)) * 0.24;
          float interiorWash = smoothstep(0.15, 0.88, r) * (1.0 - smoothstep(0.88, 0.98, r)) * 0.09;

          float intensity = (outerRing * 1.05 + pip + innerRingA + innerRingB + sweep + rimGlow + interiorWash) * outerMask;
          float alpha = clamp(intensity * uOpacity, 0.0, 0.95);
          if (alpha < 0.005) discard;

          vec3 col = mix(uColor, uAccentColor, clamp(innerRingA * 0.75 + sweep * 0.65, 0.0, 0.85));
          col = mix(col * 1.15, vec3(1.48, 1.44, 1.32), clamp(pip * 0.45 + outerRing * 0.28, 0.0, 0.55));
          gl_FragColor = vec4(col * alpha, alpha);
        }
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });
}
