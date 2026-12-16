// WebGPU capability detection and backend preference helper.
// Probes `navigator.gpu` once and caches the result so renderers can choose
// WebGPU compute/render paths when supported and fall back cleanly to WebGL.

export interface WebGPUCapabilities {
  available: boolean;
  adapterName: string | null;
  maxComputeWorkgroupSizeX: number;
  maxStorageBufferBindingSize: number;
  supportsFloat32Filterable: boolean;
}

let cachedCaps: WebGPUCapabilities | null = null;
let inflight: Promise<WebGPUCapabilities> | null = null;

const UNAVAILABLE: WebGPUCapabilities = {
  available: false,
  adapterName: null,
  maxComputeWorkgroupSizeX: 0,
  maxStorageBufferBindingSize: 0,
  supportsFloat32Filterable: false,
};

export function hasNavigatorGPU(): boolean {
  return typeof navigator !== 'undefined' && 'gpu' in navigator && Boolean((navigator as any).gpu);
}

export async function detectWebGPUSupport(): Promise<WebGPUCapabilities> {
  if (cachedCaps) return cachedCaps;
  if (inflight) return inflight;
  if (!hasNavigatorGPU()) {
    cachedCaps = UNAVAILABLE;
    return UNAVAILABLE;
  }

  inflight = (async () => {
    try {
      const gpu = (navigator as any).gpu;
      const adapter = await gpu.requestAdapter({ powerPreference: 'high-performance' })
        ?? await gpu.requestAdapter();
      if (!adapter) {
        cachedCaps = UNAVAILABLE;
        return UNAVAILABLE;
      }
      const limits = adapter.limits ?? {};
      const features = adapter.features as Set<string> | undefined;
      const info = typeof adapter.info === 'object' && adapter.info ? adapter.info : null;
      cachedCaps = {
        available: true,
        adapterName: info?.description || info?.architecture || info?.vendor || 'WebGPU Adapter',
        maxComputeWorkgroupSizeX: Number(limits.maxComputeWorkgroupSizeX ?? 256),
        maxStorageBufferBindingSize: Number(limits.maxStorageBufferBindingSize ?? 134_217_728),
        supportsFloat32Filterable: Boolean(features?.has?.('float32-filterable')),
      };
      return cachedCaps;
    } catch {
      cachedCaps = UNAVAILABLE;
      return UNAVAILABLE;
    } finally {
      inflight = null;
    }
  })();

  return inflight;
}

export function getCachedWebGPUCapabilities(): WebGPUCapabilities | null {
  return cachedCaps;
}

export type PreferredRenderBackend = 'webgpu' | 'webgl2' | 'webgl';

let cachedFallbackBackend: PreferredRenderBackend | null = null;

export function resolvePreferredBackend(): PreferredRenderBackend {
  if (cachedCaps?.available) return 'webgpu';
  if (cachedFallbackBackend) return cachedFallbackBackend;
  if (typeof document !== 'undefined') {
    try {
      const c = document.createElement('canvas');
      const gl2 = c.getContext('webgl2');
      if (gl2) {
        gl2.getExtension('WEBGL_lose_context')?.loseContext();
        cachedFallbackBackend = 'webgl2';
        return 'webgl2';
      }
    } catch {
      /* noop */
    }
  }
  cachedFallbackBackend = 'webgl';
  return 'webgl';
}
