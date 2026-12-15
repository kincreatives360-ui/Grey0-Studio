export interface PaperShadowConfig {
  enabled: boolean;
  lightAngle: number;  // degrees (-180..180)
  distance: number;    // 0.2..5.2
  blur: number;        // 0..40 px
  opacity: number;     // 0..100 %
  color: string;       // hex '#000000'
}

export interface PaperRenderConfig {
  enabled: boolean;
  /** Crumple amount 0..1 for this card at the current frame. */
  amount: number;
  /** Persistent crease relief 0..1. */
  memory: number;
  /** Number of crease guide planes (3..16). */
  density: number;
  /** Fold sharpness 0..1 (1 = sharp facets, <1 = subdivided + Taubin smoothed). */
  sharpness: number;
  /** Surface lighting/roughness response 0..1. */
  texture: number;
  /** Number of seeded crumple variants (1..6). */
  variants: number;
  /** Which seeded variant index this card uses. */
  variantIndex: number;
  /** Single-sided (solid backface), Double-sided (printed reverse), or Material reverse. */
  faces: 'single' | 'double' | 'material';
  /** Solid backface hex color (or tint when faces === 'material'). */
  backfaceColor: string;
  /** Optional material ID when faces === 'material'. */
  backfaceMaterial?: string;
  /** Optional 0..1 crossfade toward next image (Single mode). */
  swapProgress?: number;
  /** Card corner radius 0..100%. */
  cornerRadius: number;
  /** Normal or Squircle corner shape. */
  squircle: boolean;
  /** Screen-space blurred silhouette shadow settings. */
  shadow?: PaperShadowConfig;
}

export interface PaperEdgeSpring {
  a: number;
  b: number;
  restLen: number;
}

export interface PaperBendSpring {
  a: number;
  b: number;
  restLen: number;
  stiffness: number;
}

export interface PaperSheetData {
  vertexCount: number;
  triCount: number;
  sheetAspect: number;
  shortSide: number;
  avgEdge: number;
  rest: Float32Array;
  uvs: Float32Array;
  indices: Uint32Array;
  edges: PaperEdgeSpring[];
  bends: PaperBendSpring[];
  /** Per-vertex Z-buckling amplitude from crease guide planes. */
  buckleZ: Float32Array;
}

export interface PaperBakeLayout {
  /** 51 keyframes packed sequentially: frameCount * vertexCount * 3 floats. */
  frames: Float32Array;
  frameCount: number;
  /** Relaxed permanent crease relief positions: vertexCount * 3 floats. */
  creased: Float32Array;
}

export interface PaperBakeResult {
  key: string;
  vertexCount: number;
  triCount: number;
  sheetAspect: number;
  rest: Float32Array;
  uvs: Float32Array;
  indices: Uint32Array;
  layouts: PaperBakeLayout[];
}

export interface PaperBakeRequest {
  key: string;
  sheetAspect: number;
  density: number;
  sharpness: number;
  variants: number;
}
