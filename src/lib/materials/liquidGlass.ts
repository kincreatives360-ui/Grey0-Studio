import * as THREE from 'three';
import type { CardMaterialDef } from './types';
import { CARD_MAT_COMMON_VERT, CARD_MAT_UNIFORMS_GLSL, CARD_MAT_HELPERS_GLSL } from './shaderUtils';

export const liquidGlassMaterial: CardMaterialDef = {
  id: 'liquid-glass',
  label: 'Liquid Glass',
  group: 'Optical',
  needsSubdivision: false,
  vertexShader: CARD_MAT_COMMON_VERT,
  fragmentShader: /* glsl */ `
    ${CARD_MAT_UNIFORMS_GLSL}
    ${CARD_MAT_HELPERS_GLSL}

    // Additional uniforms for liquid glass edge effect
    uniform float uGlassWidth;
    uniform float uGlassRefraction;
    uniform float uGlassDispersion;
    uniform float uGlassBulge;
    uniform float uGlassSoft;
    uniform float uGlassFeather;
    uniform float uGlassHighlight;
    uniform vec4 uGlassEdges; // x=top, y=bottom, z=left, w=right
    uniform float uGlassCurve;

    float cmGlassEdge(vec2 uv, float edge, float width, float soften, float feather) {
      // edge: 1.0 = top, -1.0 = bottom, -2.0 = left, 2.0 = right
      // Returns 0..1 edge mask with softening and feathering
      float d;
      if (abs(edge) == 1.0) {
        // top/bottom
        float y = (edge > 0.0) ? (1.0 - uv.y) : uv.y;
        d = y / width;
      } else {
        // left/right
        float x = (edge > 0.0) ? (1.0 - uv.x) : uv.x;
        d = x / width;
      }
      float mask = 1.0 - smoothstep(0.0, 1.0 + feather, d);
      return mask * mask * (3.0 - 2.0 * mask) * soften; // smoothstep with soften
    }

    vec2 cmGlassRefract(vec2 uv, vec3 N, vec3 V, float refraction, float bulge, float curve) {
      // Compute view-dependent refraction offset
      float facing = dot(N, V);
      float edgeFactor = 1.0 - abs(facing);
      
      // Edge bulge distortion
      float bulgeDist = bulge * edgeFactor * edgeFactor;
      
      // Curve type: 0 = panel (flat), 1 = cylinder, 2 = sphere
      float curveDist = 0.0;
      if (curve > 0.5) {
        // Cylindrical curve
        curveDist = (uv.y - 0.5) * (uv.y - 0.5) * 2.0;
      }
      if (curve > 1.5) {
        // Spherical curve
        curveDist = length(uv - 0.5) * 2.0;
      }
      
      float totalBulge = bulgeDist + curveDist * 0.3;
      
      // Refraction direction (simplified for edge effect)
      vec2 refractDir = (uv - 0.5) * totalBulge;
      
      // Fresnel-based intensity
      float fresnel = pow(1.0 - abs(facing), 2.0);
      
      return uv + refractDir * refraction * fresnel * 0.08;
    }

    vec3 cmGlassDispersion(vec2 uv, vec3 N, vec3 V, float dispersion) {
      // Chromatic aberration: sample R, G, B at slightly different UVs
      float aberration = dispersion * 0.008;
      vec2 rOffset = (uv - 0.5) * aberration;
      vec2 bOffset = -(uv - 0.5) * aberration;
      
      return vec3(
        cmSampleBase(uv + rOffset).r,
        cmSampleBase(uv).g,
        cmSampleBase(uv + bOffset).b
      );
    }

    void main() {
      vec3 N = cmViewNormal();
      vec3 V = normalize(vViewPos);
      
      // Base color from texture
      vec4 baseColor = cmSampleBase(vUv);
      float alpha = baseColor.a;
      
      // Glass edge parameters
      float glassOn = uGlassWidth > 0.001 ? 1.0 : 0.0;
      float intensity = uIntensity * glassOn;
      
      if (intensity > 0.001) {
        // Edge masks for each side
        float topMask = cmGlassEdge(vUv, 1.0, uGlassWidth, uGlassSoft, uGlassFeather) * uGlassEdges.x;
        float bottomMask = cmGlassEdge(vUv, -1.0, uGlassWidth, uGlassSoft, uGlassFeather) * uGlassEdges.y;
        float leftMask = cmGlassEdge(vUv, -2.0, uGlassWidth, uGlassSoft, uGlassFeather) * uGlassEdges.z;
        float rightMask = cmGlassEdge(vUv, 2.0, uGlassWidth, uGlassSoft, uGlassFeather) * uGlassEdges.w;
        
        float totalEdgeMask = max(max(topMask, bottomMask), max(leftMask, rightMask));
        
        if (totalEdgeMask > 0.001) {
          // Refracted UV
          vec2 refractedUv = cmGlassRefract(vUv, N, V, uGlassRefraction, uGlassBulge, uGlassCurve);
          
          // Dispersion (chromatic aberration)
          vec3 dispersed = cmGlassDispersion(refractedUv, N, V, uGlassDispersion);
          
          // Highlight on edge
          float facing = dot(N, V);
          float edgeFacing = 1.0 - abs(facing);
          float highlight = pow(edgeFacing, 4.0) * uGlassHighlight * intensity * totalEdgeMask;
          
          // Fresnel effect
          float fresnel = pow(1.0 - max(dot(N, V), 0.0), 3.0) * 0.5 * intensity * totalEdgeMask;
          
          // Milky/tinted glass base
          vec3 glassTint = mix(vec3(1.0), uTint, 0.15 * intensity);
          vec3 milky = mix(dispersed, glassTint, intensity * 0.3);
          
          // Combine: base + glass edge effect + highlight + fresnel
          vec3 col = milky + vec3(highlight) + vec3(1.0, 1.02, 1.05) * fresnel;
          
          // Alpha blending: glass edges can be slightly transparent
          float glassAlpha = alpha * (1.0 - totalEdgeMask * 0.15 * intensity);
          
          gl_FragColor = cmFinalize(col, glassAlpha, vUv);
          return;
        }
      }
      
      // No glass effect - standard rendering
      gl_FragColor = cmFinalize(baseColor.rgb, alpha, vUv);
    }
  `,
};

export function createLiquidGlassUniforms(): Record<string, any> {
  return {
    uMap: { value: null },
    uMapTransform: { value: new THREE.Matrix3() },
    uUseMap: { value: 1 },
    uTime: { value: 0 },
    uOpacity: { value: 1 },
    uDim: { value: 0 },
    uIntensity: { value: 0.75 },
    uScale: { value: 0.5 },
    uTint: { value: new THREE.Color('#d8dde6') },
    uCornerRadius: { value: 0 },
    uAspect: { value: 0.8 },
    uIsBackface: { value: 0 },
    // Liquid glass specific
    uGlassWidth: { value: 0.28 },
    uGlassRefraction: { value: 0.62 },
    uGlassDispersion: { value: 0.7 },
    uGlassBulge: { value: 0.4 },
    uGlassSoft: { value: 0.45 },
    uGlassFeather: { value: 0.0 },
    uGlassHighlight: { value: 0.32 },
    uGlassEdges: { value: new THREE.Vector4(1, 1, 1, 1) },
    uGlassCurve: { value: 0.0 },
  };
}

export function updateLiquidGlassUniforms(
  mat: THREE.ShaderMaterial,
  ctx: {
    map: THREE.Texture | null;
    useMap: boolean;
    time: number;
    opacity: number;
    dim: number;
    intensity: number;
    scale: number;
    tint: THREE.Color;
    cornerRadius: number;
    aspect: number;
    isBackface: boolean;
    // Liquid glass specific
    glassWidth: number;
    glassRefraction: number;
    glassDispersion: number;
    glassBulge: number;
    glassSoft: number;
    glassFeather: number;
    glassHighlight: number;
    glassEdges: { top: number; bottom: number; left: number; right: number };
    glassCurve: number;
  }
): void {
  const u = mat.uniforms;
  
  // Standard uniforms
  u.uMap.value = ctx.map;
  if (ctx.map) {
    ctx.map.updateMatrix();
    u.uMapTransform.value.copy(ctx.map.matrix);
  }
  u.uUseMap.value = ctx.useMap ? 1 : 0;
  u.uTime.value = ctx.time;
  u.uOpacity.value = ctx.opacity;
  u.uDim.value = ctx.dim;
  u.uIntensity.value = ctx.intensity;
  u.uScale.value = ctx.scale;
  u.uTint.value.copy(ctx.tint);
  u.uCornerRadius.value = ctx.cornerRadius;
  u.uAspect.value = ctx.aspect;
  u.uIsBackface.value = ctx.isBackface ? 1 : 0;
  
  // Liquid glass uniforms
  u.uGlassWidth.value = ctx.glassWidth;
  u.uGlassRefraction.value = ctx.glassRefraction;
  u.uGlassDispersion.value = ctx.glassDispersion;
  u.uGlassBulge.value = ctx.glassBulge;
  u.uGlassSoft.value = ctx.glassSoft;
  u.uGlassFeather.value = ctx.glassFeather;
  u.uGlassHighlight.value = ctx.glassHighlight;
  u.uGlassEdges.value.set(
    ctx.glassEdges.top,
    ctx.glassEdges.bottom,
    ctx.glassEdges.left,
    ctx.glassEdges.right
  );
  u.uGlassCurve.value = ctx.glassCurve;
  
  mat.depthWrite = ctx.opacity > 0.995;
}