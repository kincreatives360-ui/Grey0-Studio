import * as THREE from 'three';
import { clamp } from '@/lib/motion';

const DOF_VERT = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }
`;

const DOF_FRAG = /* glsl */ `
  #include <packing>
  uniform sampler2D tColor;
  uniform sampler2D tDepth;
  uniform vec2 uResolution;
  uniform float uNear;
  uniform float uFar;
  uniform float uFocusDist;
  uniform float uAperture;
  uniform float uBokehShape; // 0 = circle, 1 = hex, 2 = anamorphic
  varying vec2 vUv;

  float readLinearDepth(vec2 uv) {
    float fragCoordZ = texture2D(tDepth, uv).x;
    float viewZ = perspectiveDepthToViewZ(fragCoordZ, uNear, uFar);
    return -viewZ;
  }

  void main() {
    vec4 center = texture2D(tColor, vUv);
    float depth = readLinearDepth(vUv);

    // Physical Circle of Confusion from focal distance & aperture f-stop
    float blurScale = clamp(18.0 / max(1.0, uAperture), 0.5, 16.0);
    float coc = abs(depth - uFocusDist) / max(120.0, uFocusDist);
    float radiusPx = clamp(coc * blurScale * 14.0, 0.0, 22.0);

    if (radiusPx < 0.15) {
      gl_FragColor = center;
      return;
    }

    vec2 texel = 1.0 / max(uResolution, vec2(1.0));
    vec2 shapeScale = uBokehShape > 1.5 ? vec2(0.58, 1.55) : vec2(1.0, 1.0);

    // Interleaved gradient noise per pixel to break spiral/ring banding
    float ign = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
    float angleJitter = ign * 6.2831853;

    vec4 acc = center;
    float totalW = 1.0;

    // 32-tap golden-angle optical bokeh spiral with stochastic phase jitter
    const float GOLDEN_ANGLE = 2.39996323;
    for (int i = 1; i <= 32; i++) {
      float fi = float(i);
      float r = sqrt((fi - 0.5 + ign * 0.5) / 32.0) * radiusPx;
      float theta = fi * GOLDEN_ANGLE + angleJitter;
      if (uBokehShape > 0.5 && uBokehShape < 1.5) {
        // Hexagonal aperture shaping
        float sector = mod(theta, 1.0471975) - 0.5235987;
        r *= 0.92 / max(0.75, cos(sector));
      }
      vec2 offset = vec2(cos(theta), sin(theta)) * r * shapeScale * texel;
      vec2 sampleUv = clamp(vUv + offset, vec2(0.001), vec2(0.999));
      vec4 s = texture2D(tColor, sampleUv);
      float lum = dot(s.rgb, vec3(0.299, 0.587, 0.114));
      float highlightW = 1.0 + smoothstep(0.65, 1.0, lum) * 1.4;
      acc += s * highlightW;
      totalW += highlightW;
    }

    vec4 bokeh = acc / totalW;
    float nearFocusMix = smoothstep(0.15, 1.5, radiusPx);
    gl_FragColor = mix(center, bokeh, nearFocusMix);
  }
`;

/**
 * Hardware Depth-Buffer Optical Bokeh DoF Pass for Grey0 Studio.
 * Lazy-allocated: zero GPU cost when shot.camera.dofEnabled is false.
 */
export class StudioDofPass {
  private target: THREE.WebGLRenderTarget;
  private quadScene = new THREE.Scene();
  private quadCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private material: THREE.ShaderMaterial;
  private quad: THREE.Mesh;

  constructor(width: number, height: number) {
    const depthTex = new THREE.DepthTexture(Math.max(1, width), Math.max(1, height));
    depthTex.type = THREE.UnsignedIntType;
    depthTex.format = THREE.DepthFormat;

    this.target = new THREE.WebGLRenderTarget(Math.max(1, width), Math.max(1, height), {
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      format: THREE.RGBAFormat,
      depthBuffer: true,
      depthTexture: depthTex,
    });

    this.material = new THREE.ShaderMaterial({
      vertexShader: DOF_VERT,
      fragmentShader: DOF_FRAG,
      depthTest: false,
      depthWrite: false,
      uniforms: {
        tColor: { value: this.target.texture },
        tDepth: { value: depthTex },
        uResolution: { value: new THREE.Vector2(width, height) },
        uNear: { value: 1 },
        uFar: { value: 25000 },
        uFocusDist: { value: 900 },
        uAperture: { value: 2.8 },
        uBokehShape: { value: 0 },
      },
    });

    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.material);
    this.quad.frustumCulled = false;
    this.quadScene.add(this.quad);
  }

  resize(width: number, height: number): void {
    const w = Math.max(1, Math.round(width));
    const h = Math.max(1, Math.round(height));
    if (this.target.width === w && this.target.height === h) return;
    this.target.setSize(w, h);
    this.material.uniforms.uResolution.value.set(w, h);
  }

  render(
    renderer: THREE.WebGLRenderer,
    scene: THREE.Scene,
    camera: THREE.PerspectiveCamera,
    focusDistance: number,
    aperture: number,
    bokehShape: 'circle' | 'hex' | 'anamorphic',
  ): void {
    const prevTarget = renderer.getRenderTarget();
    renderer.setRenderTarget(this.target);
    renderer.clear();
    renderer.render(scene, camera);

    const u = this.material.uniforms;
    u.uNear.value = camera.near;
    u.uFar.value = camera.far;
    u.uFocusDist.value = clamp(focusDistance, 40, 12000);
    u.uAperture.value = clamp(aperture, 1.2, 22);
    u.uBokehShape.value = bokehShape === 'hex' ? 1 : bokehShape === 'anamorphic' ? 2 : 0;

    renderer.setRenderTarget(prevTarget);
    renderer.render(this.quadScene, this.quadCam);
  }

  dispose(): void {
    this.target.depthTexture?.dispose();
    this.target.dispose();
    this.quad.geometry.dispose();
    this.material.dispose();
  }
}
