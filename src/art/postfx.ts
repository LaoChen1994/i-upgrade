// ============================================================================
// LAST BEACON: ASHES OF TERRA (《最后信标：地球余烬》)
// Procedural IBL Environment Reflections & Selective HDR UnrealBloom Pipeline
// ============================================================================

import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';

export type PostFXQuality = 'high' | 'medium' | 'low';

interface BloomPreset {
  threshold: number;
  strength: number;
  radius: number;
}

const BLOOM_PRESETS: Record<'high' | 'medium', BloomPreset> = {
  high: {
    threshold: 0.90,
    strength: 0.38,
    radius: 0.36,
  },
  medium: {
    threshold: 0.94,
    strength: 0.26,
    radius: 0.28,
  },
};

// ============================================================================
// 1. Procedural Wasteland + Studio IBL Environment Map (PMREM)
// ============================================================================

/**
 * Generates a real prefiltered PBR Image-Based Lighting (IBL) reflection map via
 * `THREE.PMREMGenerator` over a bespoke procedural desert/studio dome:
 * - Warm terracotta/amber sunlit wasteland horizon & ground bounce
 * - Deep twilight indigo-slate zenith sky for high metallic bevel contrast
 * - High-HDR desert sun reflector disc for crisp specular glints on ceramic, titanium & chitin
 * - Cool twilight-cyan studio rim card opposite the sun for clear silhouette separation
 * - Balanced overhead fill & subtle front tungsten kick so isometric armor bevels gleam cleanly
 *
 * Assign the returned texture to `scene.environment` and dispose it when tearing down the scene.
 */
export function createWastelandEnvironmentMap(
  renderer: THREE.WebGLRenderer
): THREE.Texture {
  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();

  const envScene = new THREE.Scene();
  const tempGeos: THREE.BufferGeometry[] = [];
  const tempMats: THREE.Material[] = [];

  // 1. Seamless procedural desert-sky + terracotta-ground reflection dome
  const domeGeo = new THREE.SphereGeometry(60, 32, 20);
  const domeMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      uZenithColor: { value: new THREE.Color('#14243e') },
      uMidSkyColor: { value: new THREE.Color('#5e7a9c') },
      uHorizonColor: { value: new THREE.Color('#eaa66c') },
      uGroundColor: { value: new THREE.Color('#5b3b28') },
      uNadirColor: { value: new THREE.Color('#1e1410') },
    },
    vertexShader: /* glsl */ `
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uZenithColor;
      uniform vec3 uMidSkyColor;
      uniform vec3 uHorizonColor;
      uniform vec3 uGroundColor;
      uniform vec3 uNadirColor;

      varying vec3 vDir;

      void main() {
        float y = vDir.y;
        vec3 col;
        if (y >= 0.0) {
          float midT = smoothstep(0.0, 0.32, y);
          float topT = smoothstep(0.24, 0.90, y);
          col = mix(uHorizonColor, uMidSkyColor, midT);
          col = mix(col, uZenithColor, topT);
        } else {
          float gT = smoothstep(0.0, -0.34, y);
          float nT = smoothstep(-0.24, -0.94, y);
          col = mix(uHorizonColor * 0.72, uGroundColor, gT);
          col = mix(col, uNadirColor, nT);
        }

        // Crisp desert horizon reflection band (gives metallic bevels an authentic horizon line)
        float horizonGlow = exp(-pow(y * 7.5, 2.0));
        col += vec3(0.42, 0.25, 0.12) * horizonGlow;

        // Warm desert sun scattering lobe + sharp specular sun glint around key azimuth
        vec3 sunDir = normalize(vec3(0.58, 0.64, 0.42));
        float sunDot = max(0.0, dot(vDir, sunDir));
        col += vec3(1.65, 1.12, 0.64) * pow(sunDot, 12.0) * 1.18;
        col += vec3(4.2, 2.95, 1.75) * pow(sunDot, 96.0);

        // Cool twilight-cyan rim scattering opposite the sun for crisp silhouette separation
        vec3 rimDir = normalize(vec3(-0.62, 0.38, -0.52));
        float rimDot = max(0.0, dot(vDir, rimDir));
        col += vec3(0.38, 0.86, 1.42) * pow(rimDot, 7.5) * 0.95;

        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  envScene.add(new THREE.Mesh(domeGeo, domeMat));
  tempGeos.push(domeGeo);
  tempMats.push(domeMat);

  // Helper to place oriented HDR studio softbox cards inside the reflection dome
  const addSoftbox = (
    w: number,
    h: number,
    pos: [number, number, number],
    hdrRgb: [number, number, number]
  ): void => {
    const geo = new THREE.PlaneGeometry(w, h);
    const mat = new THREE.MeshBasicMaterial({
      color: new THREE.Color().setRGB(hdrRgb[0], hdrRgb[1], hdrRgb[2]),
      side: THREE.DoubleSide,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(pos[0], pos[1], pos[2]);
    mesh.lookAt(0, 0, 0);
    envScene.add(mesh);
    tempGeos.push(geo);
    tempMats.push(mat);
  };

  // High-energy warm golden desert-sun key card (razor-crisp titanium & ceramic specular highlight)
  addSoftbox(13, 13, [26, 31, 20], [6.4, 4.55, 2.75]);

  // Warm amber horizon desert bounce strip (gives lower metallic bevels rich ochre warmth)
  addSoftbox(44, 6, [24, 4.5, -18], [2.15, 1.35, 0.78]);

  // Cool twilight-cyan rim softbox (contrasts warm sun on brushed ceramic, gunmetal & chitin)
  addSoftbox(26, 14, [-28, 17, -24], [1.35, 2.48, 3.85]);

  // Sculpted overhead cool-neutral fill strip so top armor plates read clearly from isometric camera
  addSoftbox(24, 18, [-6, 42, 8], [1.24, 1.44, 1.78]);

  // Subtle low-angle front-left warm tungsten kick (glints cleanly across chest armor & gun barrels)
  addSoftbox(16, 6, [-18, 5, 24], [1.42, 0.96, 0.60]);

  // Secondary warm terracotta desert ground bounce card beneath
  addSoftbox(38, 38, [0, -34, 0], [0.84, 0.52, 0.34]);

  const envRT = pmrem.fromScene(envScene, 0.025);
  const envTexture = envRT.texture;

  // Clean up temporary geometry, materials, and generator (keep envRT.texture alive!)
  for (const geo of tempGeos) geo.dispose();
  for (const mat of tempMats) mat.dispose();
  pmrem.dispose();

  return envTexture;
}

// ============================================================================
// 2. Selective HDR UnrealBloom + ACES Output Post-Processing Pipeline
// ============================================================================

/**
 * Wraps Three.js `EffectComposer` + `RenderPass` + `UnrealBloomPass` + `OutputPass`.
 *
 * Tone-Mapping Discipline (Zero Double Tone-Mapping):
 * - Renderer is configured once with `ACESFilmicToneMapping`, `exposure = 1.08`, `SRGBColorSpace`.
 * - When `quality` is `'high'` or `'medium'`, `RenderPass` renders linearly into a HalfFloat HDR
 *   buffer (Three.js skips tone mapping on offscreen targets), `UnrealBloomPass` blooms only
 *   pixels exceeding the HDR threshold, and `OutputPass` applies ACES Filmic tone mapping + sRGB
 *   conversion exactly ONCE to screen.
 * - When `quality` is `'low'`, `EffectComposer` is bypassed and `renderer.render(scene, camera)`
 *   writes directly to screen with the exact same ACES tone mapping and exposure.
 */
export class PostFXPipeline {
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene: THREE.Scene;
  private readonly camera: THREE.Camera;

  private quality: PostFXQuality;
  private width: number;
  private height: number;
  private readonly isSoftwareGpu: boolean;

  private renderTarget: THREE.WebGLRenderTarget;
  private composer: EffectComposer;
  private renderPass: RenderPass;
  private bloomPass: UnrealBloomPass;
  private outputPass: OutputPass;

  constructor(
    renderer: THREE.WebGLRenderer,
    scene: THREE.Scene,
    camera: THREE.Camera,
    width: number,
    height: number,
    quality: PostFXQuality = 'high'
  ) {
    this.renderer = renderer;
    this.scene = scene;
    this.camera = camera;
    this.quality = quality;
    this.width = Math.max(1, Math.floor(width));
    this.height = Math.max(1, Math.floor(height));
    this.isSoftwareGpu = this.detectSoftwareGpu();

    // Coordinate renderer tone mapping & output color space cleanly with OutputPass
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;

    const pixelRatio = this.renderer.getPixelRatio();
    const rtWidth = Math.max(1, Math.floor(this.width * pixelRatio));
    const rtHeight = Math.max(1, Math.floor(this.height * pixelRatio));

    this.renderTarget = this.createHDRRenderTarget(rtWidth, rtHeight, this.quality);
    this.composer = new EffectComposer(this.renderer, this.renderTarget);
    this.composer.setPixelRatio(pixelRatio);
    this.composer.setSize(this.width, this.height);

    this.renderPass = new RenderPass(this.scene, this.camera);
    this.composer.addPass(this.renderPass);

    const preset = this.quality === 'medium' ? BLOOM_PRESETS.medium : BLOOM_PRESETS.high;
    const bloomScale = this.getBloomResolutionScale(this.quality);
    this.bloomPass = new UnrealBloomPass(
      new THREE.Vector2(
        Math.max(1, Math.floor(rtWidth * bloomScale)),
        Math.max(1, Math.floor(rtHeight * bloomScale))
      ),
      preset.strength,
      preset.radius,
      preset.threshold
    );
    this.composer.addPass(this.bloomPass);

    this.outputPass = new OutputPass();
    this.composer.addPass(this.outputPass);
  }

  public getIsSoftwareGpu(): boolean {
    return this.isSoftwareGpu;
  }

  private getBloomResolutionScale(quality: PostFXQuality): number {
    return quality === 'medium' ? 0.35 : 0.5;
  }

  private applyBloomHalfResolution(): void {
    const pixelRatio = this.renderer.getPixelRatio();
    const scale = this.getBloomResolutionScale(this.quality);
    const bw = Math.max(1, Math.floor(this.width * pixelRatio * scale));
    const bh = Math.max(1, Math.floor(this.height * pixelRatio * scale));
    this.bloomPass.setSize(bw, bh);
  }

  private detectSoftwareGpu(): boolean {
    try {
      const gl = this.renderer.getContext();
      const dbg = gl.getExtension('WEBGL_debug_renderer_info');
      const rendererStr = dbg ? String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) || '') : '';
      return /swiftshader|llvmpipe|software/i.test(rendererStr);
    } catch {
      return false;
    }
  }

  private createHDRRenderTarget(
    rtWidth: number,
    rtHeight: number,
    quality: PostFXQuality
  ): THREE.WebGLRenderTarget {
    const isWebGL2 = this.renderer.capabilities.isWebGL2;
    const maxSamples = isWebGL2 && !this.isSoftwareGpu ? Math.min(2, this.renderer.capabilities.maxSamples) : 0;
    const samples = quality === 'high' ? maxSamples : 0;

    return new THREE.WebGLRenderTarget(rtWidth, rtHeight, {
      type: THREE.HalfFloatType,
      samples,
      depthBuffer: true,
    });
  }

  public setQuality(quality: PostFXQuality): void {
    if (this.quality === quality) return;
    const prevWasHigh = this.quality === 'high';
    const nextIsHigh = quality === 'high';
    this.quality = quality;

    if (quality === 'high' || quality === 'medium') {
      const preset = BLOOM_PRESETS[quality];
      this.bloomPass.threshold = preset.threshold;
      this.bloomPass.strength = preset.strength;
      this.bloomPass.radius = preset.radius;
      this.bloomPass.enabled = true;

      // Update MSAA sample count when toggling between high (4x MSAA) and medium (0x MSAA)
      if (prevWasHigh !== nextIsHigh) {
        const pixelRatio = this.renderer.getPixelRatio();
        const rtWidth = Math.max(1, Math.floor(this.width * pixelRatio));
        const rtHeight = Math.max(1, Math.floor(this.height * pixelRatio));
        const nextRT = this.createHDRRenderTarget(rtWidth, rtHeight, quality);
        this.composer.reset(nextRT);
        this.renderTarget = nextRT;
        this.composer.setPixelRatio(pixelRatio);
        this.composer.setSize(this.width, this.height);
      }
      this.applyBloomHalfResolution();
    }
  }

  public setSize(width: number, height: number): void {
    this.width = Math.max(1, Math.floor(width));
    this.height = Math.max(1, Math.floor(height));

    const pixelRatio = this.renderer.getPixelRatio();
    this.composer.setPixelRatio(pixelRatio);
    this.composer.setSize(this.width, this.height);
    this.applyBloomHalfResolution();
  }

  public render(): void {
    // Low quality or CPU software rasterizers bypass multi-pass HalfFloat Bloom for smooth FPS
    if (this.quality === 'low' || this.isSoftwareGpu) {
      this.renderer.render(this.scene, this.camera);
      return;
    }
    this.composer.render();
  }

  public dispose(): void {
    this.bloomPass.dispose();
    this.outputPass.dispose();
    this.renderPass.dispose();
    this.composer.dispose();
  }
}
