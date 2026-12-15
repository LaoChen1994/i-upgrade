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

        // Crisp glowing tactical perimeter boundary ring
        float perimRing = 1.0 - smoothstep(0.0, 0.34, abs(dist - uRadius));
        float perimInner = (1.0 - smoothstep(0.0, 0.14, abs(dist - (uRadius - 0.85)))) * 0.55;

        // Outward-sweeping radar sonar pulse wave
        float pulseRadius = mod(uTime * 7.5, uRadius + 8.0);
        float radarWave = exp(-pow((dist - pulseRadius) * 0.55, 2.0)) * 0.85 * radialFade;

        float intensity =
          (minorGrid * 0.34 + majorGrid * 0.68 + nodeDot * 0.25) * radialFade +
          radarWave * (0.28 + minorGrid * 0.72) +
          (perimRing * 1.15 + perimInner);

        float alpha = clamp(intensity * uOpacity, 0.0, 1.0);
        if (alpha < 0.004) discard;

        // Boost perimeter & radar crest gently into bloom range
        vec3 col = uColor * (1.05 + radarWave * 0.65 + perimRing * 0.65);
        col = mix(col, vec3(1.65, 1.85, 2.0), clamp(perimRing * 0.45 + radarWave * 0.25, 0.0, 1.0));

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
