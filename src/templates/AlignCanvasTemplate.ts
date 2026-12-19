import type { Template, ControlDef, ControlType, LayerTransform, LayerTransform3D, CameraPose, TransformCtx } from '@/lib/types';
import { DEFAULT_EASING } from '@/lib/easing';
import { AlignCanvasTemplateDef, createAlignCanvasContext, convertLayoutResult, convertCamera, mapParams } from './alignCanvasAdapter';
import { cardAspectFor } from '@/lib/crop';

export class AlignCanvasTemplate implements Template {
  readonly meta: Template['meta'];
  readonly controls: ControlDef[];
  readonly transform: Template['transform'];
  readonly transform3d: Template['transform3d'];
  readonly camera?: Template['camera'];
  readonly layerCount?: Template['layerCount'];

  private templateDef: AlignCanvasTemplateDef;

  constructor(templateDef: AlignCanvasTemplateDef) {
    this.templateDef = templateDef;
    this.meta = this.buildMeta();
    this.controls = this.buildControls();
    this.transform = this.buildTransform();
    this.transform3d = this.buildTransform3D();
    this.camera = this.buildCamera();
    this.layerCount = this.buildLayerCount();
  }

  private buildMeta(): Template['meta'] {
    const { id, name, cat, aspect, cardH, dur, frame, fov, resBoost, step, perCard, fixedN, desc, style, isNew, pro, kind } = this.templateDef;
    
    const groupMap: Record<string, string> = {
      'transitions': 'Transitions',
      'carousel': 'Carousel & Slider',
      'ring': 'Ring & Orbit',
      'stack': 'Stack & Grid',
      '3d': '3D Showcase',
      'glass': 'Liquid Glass',
      'cinematic': 'Cinematic',
      'unfold': 'Fold & Unfold',
      'twist': 'Twist & Spin',
      'deck': 'Decks & Posters',
      'showreel': 'Cinematic'
    };

    return {
      id,
      name,
      group: groupMap[cat] || cat,
      defaultEasing: DEFAULT_EASING,
      isNew,
      repeatAssets: kind === 'flare' || kind === 'spiral' || false,
      engine: 'webgl',
      catalog3d: true,
      catalogHidden: false,
      cardAspect: aspect,
      animationMode: 'loop',
      motionSignature: this.inferMotionSignature(kind),
      energy: this.inferEnergy(kind),
      assetAffinity: 'many',
      preferredAspect: aspect > 1 ? 'landscape' : aspect < 1 ? 'portrait' : 'square',
      typicalDuration: dur ? (dur < 10 ? 'short' : dur < 20 ? 'medium' : 'long') : 'medium',
      complexity: 'moderate',
      tags: [cat, kind].filter(Boolean) as string[],
      remixOf: undefined
    };
  }

  private inferMotionSignature(kind?: string): Template['meta']['motionSignature'] {
    const map: Record<string, Template['meta']['motionSignature']> = {
      'flare': 'transition',
      'spiral': 'spiral',
      'carousel': 'carousel',
      'ring': 'orbit',
      'stack': 'grid',
      '3d': '3d',
      'glass': 'morph',
      'cinematic': 'transition',
      'unfold': 'flip',
      'twist': 'spiral',
      'deck': 'grid'
    };
    return map[kind || ''] || 'wave';
  }

  private inferEnergy(kind?: string): Template['meta']['energy'] {
    const calm = ['glass', 'stack'];
    const chaotic = ['flare', 'spiral', 'cinematic'];
    if (calm.includes(kind || '')) return 'calm';
    if (chaotic.includes(kind || '')) return 'chaotic';
    return 'dynamic';
  }

  private buildControls(): ControlDef[] {
    const controls: ControlDef[] = [];
    const seen = new Set<string>();
    const sectionMap: Record<string, ControlDef['section']> = {
      Layout: 'Layout',
      Motion: 'Motion',
      Look: 'Finish',
      Glass: 'Finish',
      Effects: 'Finish',
      Camera: 'Depth',
      Depth: 'Depth',
      Finish: 'Finish',
    };

    const expandRange = (key: string, min?: number, max?: number): { min?: number; max?: number } => {
      if (min === undefined || max === undefined) return { min, max };
      // Keep strict 0..1 opacity/fade/normalized controls sane, widen spatial/motion/angle controls generously
      if (key === 'fade' || key === 'opacity' || key === 'vignette' || key === 'grain' || key === 'hold') {
        return { min, max };
      }
      const span = max - min;
      if (span <= 0) return { min, max };
      const newMin = min < 0 ? Number((min * 2.5).toFixed(3)) : min;
      const newMax = max > 0 ? Number((max * 2.5).toFixed(3)) : max;
      return { min: newMin, max: newMax };
    };

    const cameraKeys = new Set(['perspective', 'zoom', 'orbit', 'tilt', 'drift']);
    for (const param of this.templateDef.params ?? []) {
      if (!param.key || seen.has(param.key)) continue;
      // Canonical AlignCanvas camera controls are added below with real units/defaults
      if (param.group === 'Camera' && cameraKeys.has(param.key)) continue;
      seen.add(param.key);

      let type: ControlType = 'slider';
      let options: string[] | undefined;
      let optionLabels: Record<string, string> | undefined;
      let min = param.min;
      let max = param.max;
      let step = param.step;
      let defaultVal = param.def;

      if (param.type === 'seg' || param.options) {
        if (typeof param.def === 'boolean') {
          type = 'toggle';
          options = ['off', 'on'];
          defaultVal = param.def ? 'on' : 'off';
          min = max = step = undefined;
        } else {
          type = 'pills';
          if (Array.isArray(param.options)) {
            options = param.options;
          } else if (param.options && typeof param.options === 'object') {
            options = Object.keys(param.options);
            optionLabels = param.options;
          } else {
            options = [];
          }
          defaultVal = param.def;
          min = max = step = undefined;
        }
      } else if (typeof param.def === 'boolean') {
        type = 'toggle';
        options = ['off', 'on'];
        defaultVal = param.def ? 'on' : 'off';
        min = max = step = undefined;
      } else if (param.percent) {
        type = 'slider';
        min = 0;
        max = 2;
        step = 0.01;
      } else {
        const expanded = expandRange(param.key, min, max);
        min = expanded.min;
        max = expanded.max;
      }

      const section = sectionMap[param.group] || 'Layout';

      controls.push({
        key: param.key,
        label: param.label,
        type,
        min,
        max,
        step,
        options,
        optionLabels,
        default: defaultVal,
        section,
        unit: param.unit || '',
        description: param.hint,
        precision: step ? Math.max(0, -Math.floor(Math.log10(step))) : undefined,
        advanced: Boolean(param.off),
      });
    }

    const addControl = (def: ControlDef, atStart = false) => {
      if (seen.has(def.key)) return;
      seen.add(def.key);
      if (atStart) controls.unshift(def);
      else controls.push(def);
    };

    addControl({
      key: 'count',
      label: 'Cards',
      type: 'slider',
      min: 1,
      max: this.templateDef.fixedN ? Math.max(this.templateDef.n, 1) : 120,
      step: 1,
      default: this.templateDef.n,
      section: 'Layout',
      unit: '',
      description: 'Number of cards in the animation',
    }, true);

    // Core AlignCanvas Motion & Easing controls
    addControl({ key: 'speed', label: 'Speed', type: 'slider', min: 0.05, max: 5, step: 0.05, default: 1, section: 'Motion', unit: '×' });
    addControl({ key: 'dir', label: 'Direction', type: 'pills', options: ['1', '-1'], optionLabels: { '1': 'Forward', '-1': 'Reverse' }, default: '1', section: 'Motion' });
    addControl({ key: 'motion', label: 'Timing', type: 'pills', options: ['continuous', 'stepped'], optionLabels: { continuous: 'Continuous', stepped: 'Stepped' }, default: 'continuous', section: 'Motion' });
    addControl({ key: 'steps', label: 'Steps', type: 'slider', min: 0, max: 60, step: 1, default: 0, section: 'Motion', visibleWhen: { key: 'motion', equals: 'stepped' } });
    addControl({ key: 'hold', label: 'Hold', type: 'slider', min: 0, max: 0.95, step: 0.01, default: this.templateDef.mods?.hold ?? 0.5, section: 'Motion' });
    addControl({ key: 'ease', label: 'Ease', type: 'slider', min: 0, max: 3, step: 0.01, default: 1, section: 'Motion' });
    addControl({
      key: 'easeCurve',
      label: 'Ease Curve',
      type: 'select',
      options: ['inOutQuint', 'inOutCubic', 'inOutExpo', 'inOutSine', 'outBack', 'inOutBack', 'linear'],
      default: 'inOutQuint',
      section: 'Motion',
      advanced: true,
    });

    // AlignCanvas Global Transform, Pose, Tilt, Bend & Displacement modifiers (wide ranges)
    addControl({ key: 'size', label: 'Card Scale', type: 'slider', min: 0.1, max: 4, step: 0.01, default: 1, section: 'Layout', unit: '×' });
    addControl({ key: 'scale', label: 'Group Scale', type: 'slider', min: 0.1, max: 5, step: 0.01, default: 1, section: 'Layout', unit: '×' });
    addControl({ key: 'offX', label: 'Offset X', type: 'slider', min: -5, max: 5, step: 0.02, default: 0, section: 'Layout', advanced: true });
    addControl({ key: 'offY', label: 'Offset Y', type: 'slider', min: -5, max: 5, step: 0.02, default: 0, section: 'Layout', advanced: true });
    addControl({ key: 'offZ', label: 'Offset Z', type: 'slider', min: -8, max: 5, step: 0.02, default: 0, section: 'Layout', advanced: true });

    addControl({ key: 'poseRx', label: 'Pose Tilt X', type: 'slider', min: -180, max: 180, step: 1, default: 0, section: 'Depth', unit: '°', advanced: true });
    addControl({ key: 'poseRy', label: 'Pose Yaw Y', type: 'slider', min: -180, max: 180, step: 1, default: 0, section: 'Depth', unit: '°', advanced: true });
    addControl({ key: 'poseRz', label: 'Pose Roll Z', type: 'slider', min: -180, max: 180, step: 1, default: 0, section: 'Depth', unit: '°', advanced: true });
    addControl({ key: 'spin', label: 'Group Spin', type: 'slider', min: -6, max: 6, step: 1, default: 0, section: 'Motion', advanced: true });

    addControl({ key: 'tiltX', label: 'Card Tilt X', type: 'slider', min: -180, max: 180, step: 1, default: 0, section: 'Depth', unit: '°', advanced: true });
    addControl({ key: 'tiltY', label: 'Card Tilt Y', type: 'slider', min: -180, max: 180, step: 1, default: 0, section: 'Depth', unit: '°', advanced: true });
    addControl({ key: 'tiltZ', label: 'Card Tilt Z', type: 'slider', min: -180, max: 180, step: 1, default: 0, section: 'Depth', unit: '°', advanced: true });
    addControl({ key: 'tiltRand', label: 'Random Tilt', type: 'slider', min: 0, max: 120, step: 1, default: 0, section: 'Depth', unit: '°', advanced: true });
    addControl({ key: 'tiltSway', label: 'Tilt Sway', type: 'slider', min: 0, max: 90, step: 1, default: 0, section: 'Motion', unit: '°', advanced: true });
    addControl({ key: 'cardSpin', label: 'Card Spin', type: 'slider', min: -6, max: 6, step: 1, default: 0, section: 'Motion', advanced: true });

    addControl({ key: 'bend', label: 'Card Bend', type: 'slider', min: -6, max: 6, step: 0.02, default: 0, section: 'Depth', advanced: true });
    addControl({ key: 'flex', label: 'Card Flex', type: 'slider', min: 0, max: 4, step: 0.02, default: 0, section: 'Motion', advanced: true });
    addControl({ key: 'thick', label: '3D Thickness', type: 'slider', min: 0, max: 0.5, step: 0.005, default: 0, section: 'Depth', advanced: true });
    addControl({ key: 'ramp', label: 'Z Ramp', type: 'slider', min: -4, max: 4, step: 0.02, default: 0, section: 'Layout', advanced: true });
    addControl({ key: 'staggerY', label: 'Stagger Y', type: 'slider', min: -4, max: 4, step: 0.02, default: 0, section: 'Layout', advanced: true });
    addControl({ key: 'staggerZ', label: 'Stagger Z', type: 'slider', min: -4, max: 4, step: 0.02, default: 0, section: 'Layout', advanced: true });

    addControl({ key: 'dispZ', label: 'Displace Z', type: 'slider', min: 0, max: 5, step: 0.02, default: 0, section: 'Motion', advanced: true });
    addControl({ key: 'dispY', label: 'Displace Y', type: 'slider', min: 0, max: 3, step: 0.02, default: 0, section: 'Motion', advanced: true });
    addControl({ key: 'waveDepth', label: 'Wave Depth', type: 'slider', min: 0, max: 4, step: 0.02, default: 0, section: 'Motion', advanced: true });
    addControl({ key: 'panX', label: 'Pan X', type: 'slider', min: 0, max: 5, step: 0.02, default: 0, section: 'Motion', advanced: true });
    addControl({ key: 'panZ', label: 'Pan Z', type: 'slider', min: 0, max: 6, step: 0.02, default: 0, section: 'Motion', advanced: true });
    addControl({ key: 'fade', label: 'Fade', type: 'slider', min: 0, max: 1, step: 0.01, default: 1, section: 'Finish', advanced: true });
    addControl({ key: 'cornerRadius', label: 'Corner Radius', type: 'slider', min: 0, max: 50, step: 0.5, default: 6, section: 'Finish', unit: '%' });

    // AlignCanvas Camera controls
    addControl({ key: 'camFov', label: 'Camera FOV', type: 'slider', min: 5, max: 120, step: 0.5, default: 30, section: 'Depth', unit: '°' });
    addControl({ key: 'zoom', label: 'Camera Zoom', type: 'slider', min: 0.1, max: 5, step: 0.01, default: 1, section: 'Depth', unit: '×' });
    addControl({ key: 'orbit', label: 'Camera Orbit', type: 'slider', min: -3.14, max: 3.14, step: 0.01, default: 0, section: 'Depth' });
    addControl({ key: 'tilt', label: 'Camera Tilt', type: 'slider', min: -1.57, max: 1.57, step: 0.01, default: 0, section: 'Depth' });
    addControl({ key: 'drift', label: 'Camera Drift', type: 'slider', min: 0, max: 2, step: 0.01, default: 0, section: 'Depth' });

    return controls;
  }

  private buildTransform(): Template['transform'] {
    return (_frame: number, _index: number, _count: number, _values: Record<string, any>, _ctx: TransformCtx): LayerTransform => {
      return {
        x: 0,
        y: 0,
        scale: 1,
        rotation: 0,
        alpha: 1,
        depth: 0
      };
    };
  }

  private buildTransform3D(): Template['transform3d'] {
    const templateDef = this.templateDef;

    return (frame: number, index: number, count: number, values: Record<string, any>, ctx: TransformCtx): LayerTransform3D | null => {
      const cameraParams = {
        perspective: values.perspective,
        zoom: values.zoom,
        orbit: values.orbit,
        tilt: values.tilt,
        drift: values.drift,
      };

      const kinCtx = {
        width: ctx.width,
        height: ctx.height,
        fps: ctx.fps,
        duration: ctx.duration,
        frame,
        totalFrames: ctx.totalFrames,
        cardAspect: ctx.cardAspect ?? cardAspectFor(this.meta, ctx.width, ctx.height, 'canvas'),
        ease: ctx.ease,
        easedPhase: ctx.easedPhase,
        lifecycle: ctx.lifecycle,
        cameraParams,
      };

      const acCtx = createAlignCanvasContext(kinCtx, templateDef, values);
      const params = mapParams(templateDef, values);
      const result = templateDef.layout(index, params, acCtx);

      return convertLayoutResult(result, kinCtx, templateDef, index, count, values);
    };
  }

  private buildCamera(): Template['camera'] {
    const templateDef = this.templateDef;

    return (values: Record<string, any>, ctx: TransformCtx): CameraPose | undefined => {
      const cameraParams = {
        perspective: values.perspective,
        zoom: values.zoom,
        orbit: values.orbit,
        tilt: values.tilt,
        drift: values.drift,
      };

      const frame = (ctx.linearProgress ?? 0) * Math.max(1, ctx.totalFrames);
      const kinCtx = {
        width: ctx.width,
        height: ctx.height,
        fps: ctx.fps,
        duration: ctx.duration,
        frame,
        totalFrames: ctx.totalFrames,
        cardAspect: ctx.cardAspect ?? cardAspectFor(this.meta, ctx.width, ctx.height, 'canvas'),
        ease: ctx.ease,
        easedPhase: ctx.easedPhase,
        cameraParams,
      };

      const acCtx = createAlignCanvasContext(kinCtx, templateDef, values);
      const params = mapParams(templateDef, values);
      const cameraResult = templateDef.camera ? templateDef.camera(params, acCtx) : undefined;

      return convertCamera(cameraResult, kinCtx, templateDef, values);
    };
  }

  private buildLayerCount(): Template['layerCount'] {
    const templateDef = this.templateDef;

    if (templateDef.fixedN) {
      return () => templateDef.n;
    }

    return (values: Record<string, any>, ctx: Pick<TransformCtx, 'width' | 'height' | 'cardAspect'>): number => {
      if (templateDef.fill) {
        const kinCtx = {
          width: ctx.width,
          height: ctx.height,
          fps: 30,
          duration: 10,
          frame: 0,
          totalFrames: 300,
          cardAspect: ctx.cardAspect ?? cardAspectFor(this.meta, ctx.width, ctx.height, 'canvas'),
          ease: (t: number) => t,
          easedPhase: (p: number) => p,
        };
        const acCtx = createAlignCanvasContext(kinCtx, templateDef, values);
        const params = mapParams(templateDef, values);
        const fillRes = templateDef.fill(params, acCtx);
        if (Array.isArray(fillRes)) return Math.max(1, fillRes.length);
        if (fillRes && typeof fillRes === 'object' && typeof fillRes.count === 'number') {
          return Math.max(1, fillRes.count);
        }
      }
      const count = Math.max(1, Math.round(values.count ?? templateDef.n));
      return count;
    };
  }
}

export function createAlignCanvasTemplate(templateDef: AlignCanvasTemplateDef): AlignCanvasTemplate {
  return new AlignCanvasTemplate(templateDef);
}