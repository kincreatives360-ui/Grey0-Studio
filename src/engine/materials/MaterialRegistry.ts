import {
  Color,
  DoubleSide,
  Matrix3,
  MeshStandardMaterial,
  PerspectiveCamera,
  PlaneGeometry,
  Scene,
  ShaderMaterial,
  Texture,
  WebGLRenderer,
  Mesh,
  type Material,
  type Side,
} from 'three';
import { buildGrey0CustomFragmentShader, GREY0_DEFAULT_CUSTOM_GLSL } from './customShader';
import { CARD_MAT_COMMON_VERT } from '../../lib/materials/shaderUtils';
import { createLiquidGlassUniforms } from '../../lib/materials/liquidGlass';
import { GREY0_SURFACE_CATALOG, GREY0_SURFACE_KINDS, GREY0_VOLUMETRIC_KINDS, type Grey0MaterialKind } from './surfaceCatalog';
import { createGrey0VolumetricHoloMaterial, isGrey0VolumetricKind, type Grey0VolumetricParameters } from './volumetricHolo';

export interface Grey0MaterialParameters {
  map?: Texture | null;
  color?: string;
  tint?: string;
  opacity?: number;
  dim?: number;
  intensity?: number;
  scale?: number;
  timeSec?: number;
  cornerRadius?: number;
  aspect?: number;
  roughness?: number;
  metalness?: number;
  normalMap?: Texture | null;
  roughnessMap?: Texture | null;
  metalnessMap?: Texture | null;
  aoMap?: Texture | null;
  emissiveMap?: Texture | null;
  [key: string]: unknown;
}

export interface Grey0CustomMaterialPreset {
  id: string;
  name: string;
  tint: string;
  roughness: number;
  metalness: number;
  iridescence: number;
  clearcoat: number;
  noiseScale: number;
  customGlsl?: string;
}

export interface Grey0MaterialCompileError {
  code: 'GREY0_SHADER_COMPILE_FAILED' | 'GREY0_SHADER_LINK_FAILED' | 'GREY0_SHADER_VALIDATION_FAILED';
  message: string;
  details: string[];
}

export interface Grey0MaterialCompileResult {
  ok: boolean;
  material: Material;
  fallbackUsed: boolean;
  error: Grey0MaterialCompileError | null;
}

function grey0ShaderNames(source: string): string {
  return source.replace(/\bu([A-Z][A-Za-z0-9_]*)\b/g, (_match, suffix: string) => `uGrey0${suffix}`);
}

function grey0ShaderUniforms(kind: Grey0MaterialKind, parameters: Grey0MaterialParameters): Record<string, { value: unknown }> {
  const tint = new Color(String(parameters.tint ?? parameters.color ?? '#d8dde6'));
  const uniforms: Record<string, { value: unknown }> = {
    uGrey0Map: { value: parameters.map ?? null },
    uGrey0MapTransform: { value: new Matrix3() },
    uGrey0UseMap: { value: parameters.map ? 1 : 0 },
    uGrey0Time: { value: Number(parameters.timeSec ?? 0) },
    uGrey0Opacity: { value: Number(parameters.opacity ?? 1) },
    uGrey0Dim: { value: Number(parameters.dim ?? 0) },
    uGrey0Intensity: { value: Number(parameters.intensity ?? 0.75) },
    uGrey0Scale: { value: Number(parameters.scale ?? 0.5) },
    uGrey0Tint: { value: tint },
    uGrey0CornerRadius: { value: Number(parameters.cornerRadius ?? 0) },
    uGrey0Aspect: { value: Number(parameters.aspect ?? 0.8) },
    uGrey0IsBackface: { value: parameters.isBackface ? 1 : 0 },
  };
  if (kind === 'grey0-liquid-glass') {
    for (const [name, uniform] of Object.entries(createLiquidGlassUniforms())) {
      uniforms[`uGrey0${name.replace(/^u/, '')}`] = uniform;
    }
  }
  return uniforms;
}

export function createGrey0Material(kind: Grey0MaterialKind, parameters: Grey0MaterialParameters = {}, side: Side = DoubleSide): Material {
  if (isGrey0VolumetricKind(kind)) {
    return createGrey0VolumetricHoloMaterial(kind, parameters as Grey0VolumetricParameters, side);
  }
  if (kind === 'grey0-paper-pbr') {
    const pbr = GREY0_SURFACE_CATALOG[kind].pbrDefaults!;
    return new MeshStandardMaterial({
      color: new Color(String(parameters.color ?? pbr.color)),
      map: parameters.map ?? null,
      normalMap: parameters.normalMap ?? null,
      roughnessMap: parameters.roughnessMap ?? null,
      metalnessMap: parameters.metalnessMap ?? null,
      aoMap: parameters.aoMap ?? null,
      emissiveMap: parameters.emissiveMap ?? null,
      roughness: Number(parameters.roughness ?? pbr.roughness),
      metalness: Number(parameters.metalness ?? pbr.metalness),
      side,
      transparent: Number(parameters.opacity ?? 1) < 0.999,
      opacity: Number(parameters.opacity ?? 1),
    });
  }
  if (kind === 'grey0-custom-glsl') throw new Error('Use createGrey0CustomMaterial for user shader source.');
  const definition = GREY0_SURFACE_CATALOG[kind].shader!;
  return new ShaderMaterial({
    vertexShader: grey0ShaderNames(definition.vertexShader),
    fragmentShader: grey0ShaderNames(definition.fragmentShader),
    uniforms: grey0ShaderUniforms(kind, parameters),
    transparent: Number(parameters.opacity ?? 1) < 0.999,
    depthWrite: Number(parameters.opacity ?? 1) > 0.995,
    side,
    toneMapped: false,
  });
}

export function createGrey0CustomMaterial(preset: Grey0CustomMaterialPreset): ShaderMaterial {
  const fragmentShader = buildGrey0CustomFragmentShader({ ...preset, customGlsl: preset.customGlsl ?? GREY0_DEFAULT_CUSTOM_GLSL });
  return new ShaderMaterial({
    vertexShader: grey0ShaderNames(CARD_MAT_COMMON_VERT),
    fragmentShader: grey0ShaderNames(fragmentShader),
    uniforms: {
      ...grey0ShaderUniforms('grey0-paper-pbr', preset as unknown as Grey0MaterialParameters),
      uGrey0Roughness: { value: preset.roughness },
      uGrey0Metalness: { value: preset.metalness },
      uGrey0Iridescence: { value: preset.iridescence },
      uGrey0Clearcoat: { value: preset.clearcoat },
      uGrey0NoiseScale: { value: preset.noiseScale },
    },
    transparent: true,
    depthWrite: false,
    side: DoubleSide,
    toneMapped: false,
  });
}

export async function validateGrey0Material(renderer: WebGLRenderer, material: Material): Promise<Grey0MaterialCompileResult> {
  if (!(material instanceof ShaderMaterial || material instanceof MeshStandardMaterial)) {
    return { ok: true, material, fallbackUsed: false, error: null };
  }
  const diagnostics: string[] = [];
  const previousHandler = renderer.debug.onShaderError;
  const previousCheckShaderErrors = renderer.debug.checkShaderErrors;
  renderer.debug.checkShaderErrors = true;
  renderer.debug.onShaderError = (gl, program, vertexShader, fragmentShader) => {
    const vertexLog = gl.getShaderInfoLog(vertexShader)?.trim();
    const fragmentLog = gl.getShaderInfoLog(fragmentShader)?.trim();
    const programLog = gl.getProgramInfoLog(program)?.trim();
    diagnostics.push(...[vertexLog, fragmentLog, programLog].filter((message): message is string => Boolean(message)));
    previousHandler?.(gl, program, vertexShader, fragmentShader);
  };
  const geometry = new PlaneGeometry(1, 1, 8, 8);
  const scene = new Scene();
  const camera = new PerspectiveCamera(40, 1, 0.1, 10);
  camera.position.z = 3;
  scene.add(new Mesh(geometry, material));
  const gl = renderer.getContext();
  for (let attempts = 0; attempts < 8 && gl.getError() !== gl.NO_ERROR; attempts++) { /* drain a bounded number of earlier errors */ }
  try {
    // compileAsync depends on KHR_parallel_shader_compile, which is absent in
    // SwiftShader and some embedded browsers. The synchronous path consistently
    // invokes onShaderError in both supported and fallback contexts.
    renderer.compile(scene, camera);
    const glError = gl.getError();
    if (diagnostics.length || glError !== gl.NO_ERROR) {
      return {
        ok: false,
        material,
        fallbackUsed: false,
        error: {
          code: glError === gl.INVALID_OPERATION ? 'GREY0_SHADER_LINK_FAILED' : 'GREY0_SHADER_COMPILE_FAILED',
          message: diagnostics[0] ?? `WebGL shader validation failed with error ${glError}.`,
          details: diagnostics,
        },
      };
    }
    return { ok: true, material, fallbackUsed: false, error: null };
  } catch (error) {
    return {
      ok: false,
      material,
      fallbackUsed: false,
      error: {
        code: 'GREY0_SHADER_VALIDATION_FAILED',
        message: error instanceof Error ? error.message : String(error),
        details: diagnostics,
      },
    };
  } finally {
    geometry.dispose();
    renderer.debug.onShaderError = previousHandler;
    renderer.debug.checkShaderErrors = previousCheckShaderErrors;
  }
}

export class Grey0MaterialRegistry {
  readonly kinds = [...GREY0_SURFACE_KINDS, ...GREY0_VOLUMETRIC_KINDS, 'grey0-custom-glsl'] as Grey0MaterialKind[];

  create(kind: Grey0MaterialKind, parameters: Grey0MaterialParameters = {}): Material {
    return createGrey0Material(kind, parameters);
  }

  createCustom(preset: Grey0CustomMaterialPreset): ShaderMaterial {
    return createGrey0CustomMaterial(preset);
  }

  async createValidatedCustom(renderer: WebGLRenderer, preset: Grey0CustomMaterialPreset): Promise<Grey0MaterialCompileResult> {
    const snippetError = validateGrey0CustomSnippet(renderer, preset.customGlsl ?? GREY0_DEFAULT_CUSTOM_GLSL);
    if (snippetError) {
      const fallback = createGrey0Material('grey0-paper-pbr');
      return { ok: false, material: fallback, fallbackUsed: true, error: snippetError };
    }
    const candidate = this.createCustom(preset);
    const result = await validateGrey0Material(renderer, candidate);
    if (result.ok) return result;
    candidate.dispose();
    const fallback = createGrey0Material('grey0-paper-pbr');
    return { ...result, material: fallback, fallbackUsed: true };
  }
}

function validateGrey0CustomSnippet(renderer: WebGLRenderer, snippet: string): Grey0MaterialCompileError | null {
  const gl = renderer.getContext();
  const shader = gl.createShader(gl.FRAGMENT_SHADER);
  if (!shader) return { code: 'GREY0_SHADER_VALIDATION_FAILED', message: 'WebGL could not allocate a validation shader.', details: [] };
  const source = `precision highp float;\nvoid main(){ vec2 uv=vec2(0.5); vec4 base=vec4(1.0); vec3 col=base.rgb; ${snippet}\n gl_FragColor=vec4(col,base.a); }`;
  try {
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (gl.getShaderParameter(shader, gl.COMPILE_STATUS)) return null;
    const detail = gl.getShaderInfoLog(shader)?.trim() || 'Custom GLSL did not compile.';
    return { code: 'GREY0_SHADER_COMPILE_FAILED', message: detail, details: [detail] };
  } finally {
    gl.deleteShader(shader);
  }
}
