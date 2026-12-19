import type { Template, LayerTransform3D, TransformCtx, ControlDef } from './types';

interface EdgeCaseConfig {
  minCards: number;
  maxCards: number;
  minAspect: number;
  maxAspect: number;
  minDuration: number;
  maxDuration: number;
}

const DEFAULT_CONFIG: EdgeCaseConfig = {
  minCards: 1,
  maxCards: 100,
  minAspect: 0.1,
  maxAspect: 10,
  minDuration: 0.1,
  maxDuration: 300,
};

export class EdgeCaseHandler {
  private config: EdgeCaseConfig;

  constructor(config: Partial<EdgeCaseConfig> = {}) {
    this.config = { ...DEFAULT_CONFIG, ...config };
  }

  /**
   * Validates and clamps template parameters to safe ranges
   */
  validateParams(template: Template, values: Record<string, any>): Record<string, any> {
    const validated: Record<string, any> = {};

    for (const control of template.controls) {
      const value = values[control.key] ?? control.default;
      validated[control.key] = this.clampValue(control, value);
    }

    return validated;
  }

  private clampValue(control: ControlDef, value: any): any {
    if (typeof value === 'number') {
      let clamped = value;

      if (control.min !== undefined) clamped = Math.max(control.min, clamped);
      if (control.max !== undefined) clamped = Math.min(control.max, clamped);

      // Special handling for common parameters
      if (control.key === 'count') {
        clamped = Math.round(Math.max(this.config.minCards, Math.min(this.config.maxCards, clamped)));
      } else if (control.key === 'hold') {
        clamped = Math.max(0, Math.min(1, clamped));
      } else if (control.key === 'ease') {
        clamped = Math.max(0, Math.min(2, clamped));
      }

      return clamped;
    }

    // Handle seg/pills controls
    if (control.type === 'pills' && control.options) {
      const options = Array.isArray(control.options) ? control.options : Object.keys(control.options);
      if (!options.includes(value)) {
        return control.default;
      }
      return value;
    }

    // Handle toggle
    if (control.type === 'toggle') {
      return Boolean(value);
    }

    return value;
  }

  /**
   * Ensures transform output is valid (no NaN, Infinity)
   */
  sanitizeTransform(transform: LayerTransform3D | null): LayerTransform3D | null {
    if (!transform) return null;

    const sanitized: LayerTransform3D = { ...transform };

    // Sanitize all numeric fields
    for (const key of Object.keys(sanitized)) {
      const value = (sanitized as any)[key];
      if (typeof value === 'number') {
        if (!isFinite(value) || isNaN(value)) {
          (sanitized as any)[key] = this.getDefaultForKey(key);
        }
      } else if (value && typeof value === 'object') {
        // Handle nested objects (quaternion, velocity)
        for (const subKey of Object.keys(value)) {
          const subValue = (value as any)[subKey];
          if (typeof subValue === 'number' && (!isFinite(subValue) || isNaN(subValue))) {
            (value as any)[subKey] = 0;
          }
        }
      }
    }

    // Ensure alpha is in [0, 1]
    if (sanitized.alpha !== undefined) {
      sanitized.alpha = Math.max(0, Math.min(1, sanitized.alpha));
    }

    // Ensure scale is positive
    if (sanitized.scale !== undefined) {
      sanitized.scale = Math.max(0.001, sanitized.scale);
    }

    return sanitized;
  }

  private getDefaultForKey(key: string): number {
    const defaults: Record<string, number> = {
      x: 0,
      y: 0,
      z: 0,
      rotationX: 0,
      rotationY: 0,
      rotationZ: 0,
      scale: 1,
      alpha: 1,
      dim: 0,
      depth: 0,
      materialExposure: 1,
      bend: 0,
      curl: 0,
    };
    return defaults[key] ?? 0;
  }

  /**
   * Handles edge cases in layerCount calculation
   */
  safeLayerCount(template: Template, values: Record<string, any>, ctx: Pick<TransformCtx, 'width' | 'height' | 'cardAspect'>): number {
    try {
      const count = template.layerCount ? template.layerCount(values, ctx) : 1;
      const rounded = Math.round(count);
      return Math.max(this.config.minCards, Math.min(this.config.maxCards, rounded));
    } catch {
      return this.config.minCards;
    }
  }

  /**
   * Validates camera output
   */
  sanitizeCamera(camera: any): any {
    if (!camera) return undefined;

    const sanitized = { ...camera };

    // Ensure fov is valid
    if (sanitized.fov !== undefined) {
      sanitized.fov = Math.max(1, Math.min(179, sanitized.fov));
    }

    // Ensure distance is positive
    if (sanitized.distance !== undefined) {
      sanitized.distance = Math.max(0.01, sanitized.distance);
    }

    // Ensure position is valid
    if (sanitized.position) {
      sanitized.position = this.sanitizeVector3(sanitized.position);
    }

    // Ensure target is valid
    if (sanitized.target) {
      sanitized.target = this.sanitizeVector3(sanitized.target);
    }

    return sanitized;
  }

  private sanitizeVector3(v: { x: number; y: number; z: number }): { x: number; y: number; z: number } {
    return {
      x: isFinite(v.x) ? v.x : 0,
      y: isFinite(v.y) ? v.y : 0,
      z: isFinite(v.z) ? v.z : 0,
    };
  }

  /**
   * Handles zero/negative asset counts
   */
  safeAssetCount(trackAssets: number, totalAssets: number): { trackAssets: number; totalAssets: number } {
    return {
      trackAssets: Math.max(0, trackAssets),
      totalAssets: Math.max(1, totalAssets),
    };
  }

  /**
   * Handles empty asset arrays
   */
  getSafeAssetIndices(indices: number[], totalAssets: number): number[] {
    if (!indices || indices.length === 0) return [0];
    if (totalAssets <= 0) return indices.map(() => 0);

    return indices.map(i => {
      if (!isFinite(i) || isNaN(i)) return 0;
      return ((i % totalAssets) + totalAssets) % totalAssets;
    });
  }

  /**
   * Validates aspect ratio
   */
  safeAspectRatio(aspect: number): number {
    if (!isFinite(aspect) || isNaN(aspect) || aspect <= 0) {
      return 1;
    }
    return Math.max(this.config.minAspect, Math.min(this.config.maxAspect, aspect));
  }

  /**
   * Validates duration
   */
  safeDuration(duration: number): number {
    if (!isFinite(duration) || isNaN(duration) || duration <= 0) {
      return 10;
    }
    return Math.max(this.config.minDuration, Math.min(this.config.maxDuration, duration));
  }

  /**
   * Creates a safe transform context
   */
  createSafeContext(ctx: Partial<TransformCtx>): TransformCtx {
    return {
      width: Math.max(1, ctx.width ?? 1920),
      height: Math.max(1, ctx.height ?? 1080),
      fps: Math.max(1, ctx.fps ?? 30),
      duration: this.safeDuration(ctx.duration ?? 10),
      totalFrames: Math.max(1, ctx.totalFrames ?? 300),
      cardAspect: this.safeAspectRatio(ctx.cardAspect ?? 1),
      ease: ctx.ease ?? (t => t),
      easedPhase: ctx.easedPhase ?? (p => p),
      lifecycle: ctx.lifecycle,
    };
  }
}

// Singleton instance
export const edgeCaseHandler = new EdgeCaseHandler();

// Decorator for template methods to add edge case handling
export function withEdgeCaseHandling<T extends Template>(
  template: T,
  handler: EdgeCaseHandler = edgeCaseHandler
): T {
  const originalTransform3d = template.transform3d;
  const originalCamera = template.camera;
  const originalLayerCount = template.layerCount;

  return {
    ...template,
    transform3d: originalTransform3d ? (
      (frame: number, index: number, count: number, values: Record<string, any>, ctx: TransformCtx) => {
        const safeValues = handler.validateParams(template, values);
        const safeCtx = handler.createSafeContext(ctx);
        const result = originalTransform3d(frame, index, count, safeValues, safeCtx);
        return handler.sanitizeTransform(result);
      }
    ) : undefined,
    camera: originalCamera ? (
      (values: Record<string, any>, ctx: TransformCtx) => {
        const safeValues = handler.validateParams(template, values);
        const safeCtx = handler.createSafeContext(ctx);
        const result = originalCamera(safeValues, safeCtx);
        return handler.sanitizeCamera(result);
      }
    ) : undefined,
    layerCount: originalLayerCount ? (
      (values: Record<string, any>, ctx: Pick<TransformCtx, 'width' | 'height' | 'cardAspect'>) => {
        const safeValues = handler.validateParams(template, values);
        const safeCtx = { width: ctx.width, height: ctx.height, cardAspect: ctx.cardAspect };
        return handler.safeLayerCount(template, safeValues, safeCtx);
      }
    ) : undefined,
  };
}

// Helper to wrap all templates in registry
export function wrapAllTemplates(handler: EdgeCaseHandler = edgeCaseHandler): void {
  const { templates } = require('./src/templates');
  for (const template of templates) {
    if (template.transform3d || template.camera || template.layerCount) {
      const wrapped = withEdgeCaseHandling(template, handler);
      // Replace methods
      template.transform3d = wrapped.transform3d;
      template.camera = wrapped.camera;
      template.layerCount = wrapped.layerCount;
    }
  }
}