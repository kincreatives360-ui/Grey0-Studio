import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import type { MotionTrack } from '@/lib/tracks';
import type { RawKineticUnit } from '@/lib/textLayout';
import type { PaperShadowConfig } from '@/lib/paper/types';
import type { CardMaterialId } from '@/lib/materials/types';

// Shared with the Pixi renderer so control values read identically in px.
export const SPRITE_BASE = 340;
export const PLACEHOLDER_FILL = '#242424';
export const PLACEHOLDER_LABEL = '#555555';

export interface Slot3D {
  // Legacy alias retained while old single-track fallback code remains
  // unreachable below getFrameState's multicamera dispatch.
  mesh: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;
  root: THREE.Group;
  front: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;
  back: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;
  body: THREE.Mesh<RoundedBoxGeometry, THREE.MeshStandardMaterial>;
  texW: number;
  texH: number;
  cornerR: number; // cached rounded-corner fraction (-1 = unset)
  bindKey: string;
  assetId?: string;
  assetName?: string;
  assetUrl?: string;
  captionMesh?: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>;
  captionCanvas?: HTMLCanvasElement;
  captionTex?: THREE.CanvasTexture;
  captionSig?: string;
  unwovenMesh?: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  clothMesh?: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;
  paperMesh?: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  frontMatMesh?: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  frontMatId?: Exclude<CardMaterialId, 'none'>;
  backMatMesh?: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  backMatId?: Exclude<CardMaterialId, 'none'>;
}

export interface TrackRT3D {
  scene: THREE.Scene;
  group: THREE.Group;
  camera: THREE.PerspectiveCamera | THREE.OrthographicCamera;
  target: THREE.WebGLRenderTarget;
  slots: Slot3D[];
  countSig: number;
  assetSig: string;
  active: boolean;
  opacity: number;
  blend: MotionTrack['blend'];
  keyLight: THREE.DirectionalLight;
  fillLight: THREE.DirectionalLight;
  hemi: THREE.HemisphereLight;
  currentLighting?: string;
  r3fManaged: boolean;
  r3fVersion: number;
  textMesh?: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>;
  textCanvas?: HTMLCanvasElement;
  textTexture?: THREE.CanvasTexture;
  textSig?: string;
  kineticUnits?: RawKineticUnit[];
  kineticTextBounds?: { width: number; height: number };
  textContentBounds?: { width: number; height: number };
  centerpieceGroup?: THREE.Group;
  centerpieceGlassMesh?: THREE.Mesh;
  centerpieceInnerMesh?: THREE.Mesh;
  centerpieceGlassMat?: THREE.MeshPhysicalMaterial;
  centerpieceSig?: string;
  centerpieceDisposer?: () => void;
  gridMesh?: THREE.LineSegments;
  gridSig?: string;
  paperShadow?: PaperShadowConfig;
}

export function getLivePreviewScale(): number {
  if (typeof window === 'undefined') return 1;
  const dpr = Math.max(1, window.devicePixelRatio || 1);
  const isSafari =
    typeof navigator !== 'undefined' &&
    /apple/i.test(navigator.vendor || '') &&
    !/CriOS|FxiOS|Chrome/i.test(navigator.userAgent || '');
  return Math.min(Math.max(dpr, dpr * 1.25), isSafari ? Math.min(dpr, 3) : 3);
}
