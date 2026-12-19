import * as THREE from 'three';

export interface VelocityBuffer {
  current: THREE.WebGLRenderTarget;
  previous: THREE.WebGLRenderTarget;
  material: THREE.ShaderMaterial;
  scene: THREE.Scene;
  quad: THREE.Mesh;
  camera: THREE.OrthographicCamera;
}

/**
 * Creates a velocity buffer system for motion blur.
 * Renders screen-space velocity vectors (previous position - current position)
 * which can be used in a post-process to apply directional motion blur.
 */
export function createVelocityBuffer(
  renderer: THREE.WebGLRenderer,
  width: number,
  height: number,
  resolution: number
): VelocityBuffer {
  const rw = Math.max(1, Math.round(width * resolution));
  const rh = Math.max(1, Math.round(height * resolution));

  // Two render targets for ping-pong: current frame positions, previous frame positions
  const current = new THREE.WebGLRenderTarget(rw, rh, {
    minFilter: THREE.NearestFilter,
    magFilter: THREE.NearestFilter,
    format: THREE.RGBAFormat,
    type: THREE.HalfFloatType,
    depthBuffer: false,
    stencilBuffer: false,
  });
  current.texture.generateMipmaps = false;

  const previous = new THREE.WebGLRenderTarget(rw, rh, {
    minFilter: THREE.NearestFilter,
    magFilter: THREE.NearestFilter,
    format: THREE.RGBAFormat,
    type: THREE.HalfFloatType,
    depthBuffer: false,
    stencilBuffer: false,
  });
  previous.texture.generateMipmaps = false;

  // Velocity material: computes velocity = currentPos - previousPos
  const velocityMaterial = new THREE.ShaderMaterial({
    depthTest: false,
    depthWrite: false,
    uniforms: {
      uCurrentPos: { value: null },
      uPreviousPos: { value: null },
      uResolution: { value: new THREE.Vector2(rw, rh) },
      uTime: { value: 0 },
      uShutterAngle: { value: 180 }, // degrees
      uSampleCount: { value: 16 },
    },
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = vec4(position.xy, 0.0, 1.0);
      }
    `,
    fragmentShader: `
      uniform sampler2D uCurrentPos;
      uniform sampler2D uPreviousPos;
      uniform vec2 uResolution;
      uniform float uTime;
      uniform float uShutterAngle;
      uniform float uSampleCount;
      varying vec2 vUv;

      void main() {
        vec2 currentPos = texture2D(uCurrentPos, vUv).xy;
        vec2 previousPos = texture2D(uPreviousPos, vUv).xy;
        
        // Velocity in screen space (pixels per frame)
        vec2 velocity = (currentPos - previousPos) * uResolution;
        
        // Clamp extreme velocities (likely from occlusion/disocclusion)
        float maxVel = max(uResolution.x, uResolution.y) * 0.5;
        velocity = clamp(velocity, -maxVel, maxVel);
        
        gl_FragColor = vec4(velocity, 0.0, 1.0);
      }
    `,
  });

  // Scene for velocity computation
  const velocityScene = new THREE.Scene();
  const velocityCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, -1, 1);
  const velocityQuad = new THREE.Mesh(
    new THREE.PlaneGeometry(2, 2),
    velocityMaterial
  );
  velocityScene.add(velocityQuad);

  return {
    current,
    previous,
    material: velocityMaterial,
    scene: velocityScene,
    quad: velocityQuad,
    camera: velocityCamera,
  };
}

/**
 * Creates a position texture render target for storing world positions in screen space.
 * This is rendered by each track's camera to capture where each pixel was.
 */
export function createPositionBuffer(
  renderer: THREE.WebGLRenderer,
  width: number,
  height: number,
  resolution: number
): THREE.WebGLRenderTarget {
  const rw = Math.max(1, Math.round(width * resolution));
  const rh = Math.max(1, Math.round(height * resolution));

  return new THREE.WebGLRenderTarget(rw, rh, {
    minFilter: THREE.NearestFilter,
    magFilter: THREE.NearestFilter,
    format: THREE.RGBAFormat,
    type: THREE.HalfFloatType,
    depthBuffer: true,
    stencilBuffer: false,
  });
}

/**
 * Position material: outputs world position encoded in RGBA
 * Used to render each track's position buffer
 */
export function createPositionMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    depthTest: true,
    depthWrite: true,
    uniforms: {
      uTime: { value: 0 },
    },
    vertexShader: `
      varying vec3 vWorldPos;
      varying vec2 vUv;
      void main() {
        vUv = uv;
        vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
        vec4 worldPos = modelMatrix * vec4(position, 1.0);
        vWorldPos = worldPos.xyz;
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: `
      varying vec3 vWorldPos;
      varying vec2 vUv;
      uniform float uTime;

      void main() {
        gl_FragColor = vec4(vWorldPos, 1.0);
      }
    `,
  });
}

/**
 * Motion blur post-process material: applies directional blur based on velocity buffer
 */
export function createMotionBlurMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    depthTest: false,
    depthWrite: false,
    uniforms: {
      uColorMap: { value: null },
      uVelocityMap: { value: null },
      uResolution: { value: new THREE.Vector2(1, 1) },
      uStrength: { value: 1.0 },
      uMaxSamples: { value: 16 },
      uMinVelocity: { value: 0.5 }, // threshold to avoid blurring static objects
    },
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = vec4(position.xy, 0.0, 1.0);
      }
    `,
    fragmentShader: `
      uniform sampler2D uColorMap;
      uniform sampler2D uVelocityMap;
      uniform vec2 uResolution;
      uniform float uStrength;
      uniform int uMaxSamples;
      uniform float uMinVelocity;
      varying vec2 vUv;

      void main() {
        vec4 color = texture2D(uColorMap, vUv);
        
        // Skip if transparent
        if (color.a < 0.01) {
          gl_FragColor = color;
          return;
        }

        vec2 velocity = texture2D(uVelocityMap, vUv).xy;
        
        float velLen = length(velocity);
        
        // Don't blur if velocity is below threshold
        if (velLen < uMinVelocity) {
          gl_FragColor = color;
          return;
        }

        // Normalize velocity direction
        vec2 dir = normalize(velocity);
        float maxBlur = clamp(velLen * uStrength, 0.0, max(uResolution.x, uResolution.y) * 0.1);
        
        // Number of samples based on velocity magnitude
        int samples = min(uMaxSamples, max(2, int(velLen * 0.5 + 1.0)));
        
        vec3 accum = color.rgb;
        float totalWeight = 1.0;
        
        // Bidirectional blur (forward and backward)
        for (int i = 1; i <= 16; i++) {
          if (i > samples) break;
          
          float t = float(i) / float(samples);
          
          // Forward sample
          vec2 offsetF = dir * maxBlur * t;
          vec4 sampleF = texture2D(uColorMap, vUv + offsetF / uResolution);
          float wF = 1.0 - t;
          accum += sampleF.rgb * wF;
          totalWeight += wF;
          
          // Backward sample
          vec2 offsetB = -dir * maxBlur * t;
          vec4 sampleB = texture2D(uColorMap, vUv + offsetB / uResolution);
          float wB = 1.0 - t;
          accum += sampleB.rgb * wB;
          totalWeight += wB;
        }
        
        vec3 blurred = accum / totalWeight;
        
        // Blend based on velocity strength
        float blendFactor = smoothstep(uMinVelocity, uMinVelocity + 10.0, velLen);
        gl_FragColor = vec4(mix(color.rgb, blurred, blendFactor * uStrength), color.a);
      }
    `,
  });
}

export function resizeVelocityBuffer(
  buffer: VelocityBuffer,
  renderer: THREE.WebGLRenderer,
  width: number,
  height: number,
  resolution: number
): void {
  const rw = Math.max(1, Math.round(width * resolution));
  const rh = Math.max(1, Math.round(height * resolution));

  buffer.current.setSize(rw, rh);
  buffer.previous.setSize(rw, rh);
  buffer.material.uniforms.uResolution.value.set(rw, rh);
}

export function disposeVelocityBuffer(buffer: VelocityBuffer): void {
  buffer.current.dispose();
  buffer.previous.dispose();
  buffer.material.dispose();
  buffer.quad.geometry.dispose();
}