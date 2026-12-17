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
    threshold: 0.94,
    strength: 0.36,
    radius: 0.34,
  },
  medium: {
    threshold: 0.98,
    strength: 0.24,
    radius: 0.26,
  },
};

// ============================================================================
// 1. Procedural Wasteland + Studio IBL Environment Map (PMREM)
// ============================================================================

/**
 * Generates a real prefiltered PBR Image-Based Lighting (IBL) reflection map via
 * `THREE.PMREMGenerator` over a bespoke procedural desert/studio dome:
 * - Warm terracotta/amber sunlit wasteland horizon & ground bounce
 * - Cool slate-azure twilight zenith sky
 * - High-HDR desert sun reflector disc for crisp specular glints on titanium & chitin
 * - Cool cyan studio rim card opposite the sun for clear silhouette separation
 * - Subtle overhead fill card so isometric top bevels gleam cleanly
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
      uZenithColor: { value: new THREE.Color('#1c2d4a') },
      uMidSkyColor: { value: new THREE.Color('#6b83a3') },
      uHorizonColor: { value: new THREE.Color('#e6a972') },
      uGroundColor: { value: new THREE.Color('#5c3d2b') },
      uNadirColor: { value: new THREE.Color('#241812') },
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
          float midT = smoothstep(0.0, 0.34, y);
          float topT = smoothstep(0.28, 0.92, y);
          col = mix(uHorizonColor, uMidSkyColor, midT);
          col = mix(col, uZenithColor, topT);
        } else {
          float gT = smoothstep(0.0, -0.35, y);
          float nT = smoothstep(-0.25, -0.95, y);
          col = mix(uHorizonColor * 0.72, uGroundColor, gT);
          col = mix(col, uNadirColor, nT);
        }

        // Subtle warm desert sun scattering glow around key azimuth
        vec3 sunDir = normalize(vec3(0.58, 0.64, 0.42));
        float sunDot = max(0.0, dot(vDir, sunDir));
        col += vec3(1.5, 1.05, 0.62) * pow(sunDot, 10.0) * 1.1;
        col += vec3(3.2, 2.35, 1.45) * pow(sunDot, 64.0);

        // Cool cyan-blue rim scattering opposite the sun
        vec3 rimDir = normalize(vec3(-0.62, 0.38, -0.52));
        float rimDot = max(0.0, dot(vDir, rimDir));
        col += vec3(0.42, 0.76, 1.18) * pow(rimDot, 6.0) * 0.75;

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

  // High-energy warm golden sun key card (crisp metallic specular highlight)
  addSoftbox(14, 14, [26, 32, 20], [5.8, 4.3, 2.7]);

  // Warm amber horizon desert bounce strip (gives lower metallic bevels rich ochre warmth)
  addSoftbox(42, 7, [22, 4, -22], [1.9, 1.25, 0.78]);

  // Cool twilight cyan rim softbox (contrasts warm sun on gunmetal & alien carapace)
  addSoftbox(24, 15, [-28, 18, -24], [1.25, 2.15, 3.4]);

  // Subtle overhead studio fill strip so top armor plates read clearly from isometric camera
  addSoftbox(26, 26, [-4, 42, 6], [1.35, 1.48, 1.72]);

  // Secondary warm terracotta ground bounce card beneath
  addSoftbox(38, 38, [0, -34, 0], [0.85, 0.54, 0.36]);

  const envRT = pmrem.fromScene(envScene, 0.035);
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
