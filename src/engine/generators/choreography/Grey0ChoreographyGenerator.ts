import { Euler, Matrix4, Quaternion, Vector3 } from 'three';
import type { Grey0Frame, Grey0Node } from '../../ir/types';
import { animationCardOrder, animationCardPhase, animationEase, animationPhaseAt } from './engine/animation';
import { buildCamera, computeViewExtents } from './engine/camera';
import { composeDistributionPose, distributionCardCount } from './engine/composition';
import { applyAnimIn, applyDisplacement, applyShape, applySpin, applyTilt, applyWave, animOrder, bendFor, groupMatrix } from './engine/layout';
import { mat4, D2R, TAU, clamp01, ease, hexToRgb, wrap } from './engine/math';
import { deterministicRnd } from './engine/random';
import { clipInfo, durationRef, numOr } from './engine/timing';
import { findGrey0ChoreographyTemplate } from './templates/registry';
import { defaults } from './templates/params';
import type { Grey0Template, Grey0TemplateEnvironment, Grey0TemplateParameters } from './templates/types';
import type { Grey0Project } from './state/types';

export interface Grey0ChoreographyStyle {
  card: { radius: number; border: number; aspect: string; back: 'mirror' | 'solid'; backColor: string; brightness: number; opacity: number; tint: string; tintA: number };
  shadow: { on: boolean; alpha: number; soft: number; offset: number; color: string };
  shade: { on: boolean; amount: number; glare: number; sweep: boolean };
  blur: { on: boolean; depth: number; focus: number; edge: number };
  cardGlass: { on: boolean; width: number; refraction: number; dispersion: number };
  glass: { on: boolean; mode: 'all' | 'per'; amount: number; top: number; bottom: number; left: number; right: number; width: number; refraction: number; stretch: number; bulge: number; curve: 'panel' | 'lens' | 'wave'; dispersion: number; soften: number; feather: number; highlight: number };
  lens: { on: boolean; mode: 'glass' | 'hole'; shape: 'pill' | 'circle' | 'square'; x: number; y: number; w: number; h: number; refraction: number; frost: number; dispersion: number; bevel: number; highlight: number; magnify: number; shadow: number; tint: string; tintA: number; motion: 'static' | 'drift' | 'sweep' | 'orbit' };
  bg: { mode: string; c: string[]; cycles: number; scale: number; angle: number; amt: number; transparent: boolean };
  fx: { grain: number; vignette: number; bloom: number; chroma: number; contrast: number; saturation: number; exposure: number };
  camera: { fov: number; zoom: number; orbit: number; tilt: number; drift: number };
}

export interface Grey0ChoreographyProject extends Grey0Project {
  style?: Partial<Grey0ChoreographyStyle> & Record<string, any>;
  frame?: { aspect: string };
}

export interface Grey0ChoreographyRequest {
  project: Grey0ChoreographyProject;
  timeSec: number;
  width: number;
  height: number;
  assetIds?: string[];
}

const GREY0_DEFAULT_STYLE: Grey0ChoreographyStyle = {
  card: { radius: 0.06, border: 0, aspect: 'auto', back: 'mirror', backColor: '#1a1a1d', brightness: 1, opacity: 1, tint: '#ffffff', tintA: 0 },
  shadow: { on: false, alpha: 0.28, soft: 0.16, offset: 0.05, color: '#000000' },
  shade: { on: false, amount: 0.3, glare: 1, sweep: false },
  blur: { on: false, depth: 0.25, focus: 0, edge: 0 },
  cardGlass: { on: false, width: 0.22, refraction: 0.6, dispersion: 0.5 },
  glass: { on: false, mode: 'per', amount: 1, top: 0, bottom: 0, left: 1, right: 1, width: 0.27, refraction: 0.55, stretch: 0, bulge: 0.35, curve: 'panel', dispersion: 0.6, soften: 0.45, feather: 0, highlight: 0.3 },
  lens: { on: false, mode: 'glass', shape: 'pill', x: 0.5, y: 0.5, w: 0.62, h: 0.3, refraction: 0.55, frost: 0, dispersion: 0.55, bevel: 0.05, highlight: 0.85, magnify: 0.03, shadow: 0.55, tint: '#ffffff', tintA: 0.04, motion: 'static' },
  bg: { mode: 'solid', c: ['#f4f4f4', '#e6e8ee', '#dfe4ff', '#ffe3ee'], cycles: 1, scale: 1, angle: 34, amt: 1, transparent: false },
  fx: { grain: 0, vignette: 0, bloom: 0, chroma: 0, contrast: 1, saturation: 1, exposure: 1 },
  camera: { fov: 30, zoom: 1, orbit: 0, tilt: 0, drift: 0 },
};

const GREY0_BACKGROUND_MODE: Record<string, number> = {
  solid: 0, linear: 1, radial: 2, mesh: 3, aurora: 4, grid: 5, dots: 6, holo: 7, spotlight: 8, plasma: 9,
};

function mergeGrey0Style(style?: Grey0ChoreographyProject['style']): Grey0ChoreographyStyle {
  const result = structuredClone(GREY0_DEFAULT_STYLE);
  if (!style) return result;
  for (const [key, value] of Object.entries(style)) {
    if (value && typeof value === 'object' && key in result) {
      Object.assign((result as any)[key], value);
    }
  }
  return result;
}

function resolvedGrey0Params(template: Grey0Template, input: Record<string, any>): Grey0TemplateParameters {
  const base = defaults(template) as Grey0TemplateParameters;
  delete base.count;
  return { ...base, ...input, ...(template.mods ?? {}) };
}

function finiteGrey0Time(timeSec: number): number {
  return Number.isFinite(timeSec) ? timeSec : 0;
}

function grey0TransformFromPose(pose: { x?: number; y?: number; z?: number; rx?: number; ry?: number; rz?: number; s?: number; m?: Float32Array }): Grey0Node['transform'] {
  const position = new Vector3();
  const rotation = new Quaternion();
  const scale = new Vector3(1, 1, 1);
  if (pose.m) {
    new Matrix4().fromArray(Array.from(pose.m)).decompose(position, rotation, scale);
  } else {
    position.set(numOr(pose.x, 0), numOr(pose.y, 0), numOr(pose.z, 0));
    rotation.setFromEuler(new Euler(numOr(pose.rx, 0), numOr(pose.ry, 0), numOr(pose.rz, 0), 'XYZ'));
    const uniformScale = Number.isFinite(pose.s) ? (pose.s as number) : 1;
    scale.set(uniformScale, uniformScale, 1);
  }
  return {
    position: [position.x, position.y, position.z],
    rotation: [rotation.x, rotation.y, rotation.z, rotation.w],
    scale: [scale.x, scale.y, scale.z],
  };
}

function makeGrey0Background(style: Grey0ChoreographyStyle['bg'], loopProgress: number): Grey0Frame['background'] {
  return {
    mode: GREY0_BACKGROUND_MODE[style.mode] ?? 0,
    colors: (style.c.length ? style.c : ['#17191d']).slice(0, 4).map(hexToRgb),
    phase: loopProgress,
    cycles: Math.max(1, Math.round(style.cycles || 1)),
    scale: Number.isFinite(style.scale) ? style.scale : 1,
    angleRadians: (style.angle ?? 34) * D2R,
    amount: Number.isFinite(style.amt) ? style.amt : 1,
    transparent: Boolean(style.transparent),
  };
}

function makeGrey0Flare(template: Grey0Template, params: Grey0TemplateParameters, timeSec: number, assetIds: string[], style: Grey0ChoreographyStyle): Record<string, unknown> {
  const count = template.fixedN ? template.n : Math.max(1, Math.round(numOr(params.count, template.n) || template.n));
  const hold = numOr(params.hold, 0);
  const anticipation = numOr(params.antic, 0);
  const sweep = numOr(params.sweep, 0);
  const settle = numOr(params.settle, 0);
  const segment = hold + anticipation + sweep + settle;
  const total = Math.max(0.01, segment * count);
  const phaseTime = wrap(timeSec * (numOr(params.speed, 1) || 1), total);
  const index = segment > 0 ? Math.min(count - 1, Math.floor(phaseTime / segment)) : 0;
  const localTime = phaseTime - index * segment;
  const sweepProgress = localTime <= hold ? 0 : clamp01((localTime - hold - anticipation) / Math.max(0.001, sweep));
  return {
    assetA: assetIds[index % Math.max(1, assetIds.length)] ?? null,
    assetB: assetIds[(index + 1) % Math.max(1, assetIds.length)] ?? null,
    cardIndexA: index,
    cardIndexB: (index + 1) % count,
    sweepProgress,
    holdProgress: hold > 0 ? clamp01(localTime / hold) : 1,
    width: numOr(params.width, 0.9),
    direction: numOr(params.fdir, 1) < 0 ? -1 : 1,
    spread: numOr(params.spread, 0),
    edgeShadow: numOr(params.edgeShadow, 0),
    chromaticDispersion: numOr(params.chroma, 0),
    rim: numOr(params.rim, 0),
    cornerRadius: style.card.radius,
    border: style.card.border,
    peakHeight: numOr(params.peakH, 0.55),
    edgeHeight: numOr(params.edgeH, 0.28),
    flareWidth: numOr(params.flareW, 0.1),
    handoff: numOr(params.handoff, 0.16),
    midPinch: numOr(params.pinch, 0.35),
    blur: numOr(params.blur, 0),
    blurReach: numOr(params.blurReach, 0.13),
  };
}

export function evaluateGrey0Choreography(request: Grey0ChoreographyRequest): Grey0Frame {
  const timeSec = finiteGrey0Time(request.timeSec);
  const width = Math.max(1, Math.floor(request.width));
  const height = Math.max(1, Math.floor(request.height));
  const aspect = width / height;
  const template = findGrey0ChoreographyTemplate(request.project.templateId);
  const params = resolvedGrey0Params(template, request.project.params);
  const style = mergeGrey0Style({ ...template.style, ...request.project.style });
  const project = {
    ...request.project,
    params,
    style,
    frame: request.project.frame ?? { aspect: template.frame },
  } as Grey0ChoreographyProject;
  const clip = clipInfo(project);
  const clipTime = wrap(timeSec, clip.clip);
  const templateTime = clipTime * clip.rate;
  const templateSpeedTime = templateTime * (numOr(params.speed, 1) || 1);
  const cardCount = template.fixedN ? template.n : Math.max(1, Math.round(numOr(params.count, template.n) || template.n));
  const direction = (project.animation.direction === 'reverse') !== (String(params.dir) === '-1') ? 'reverse' : 'forward';
  let loopProgress = animationPhaseAt(templateSpeedTime, durationRef(template, params), { ...project.animation, direction }, cardCount);
  if (project.animation.movement === 'random') params.animOrder = 'random';
  if (!template.step && params.motion === 'stepped') {
    const steps = Math.round(numOr(params.steps, cardCount)) || cardCount;
    const hold = numOr(params.hold, 0.5);
    const easing = ease[(params.ease as keyof typeof ease) || 'inOutQuint'] || ease.inOutQuint;
    const cell = loopProgress * steps;
    const fraction = cell - Math.floor(cell);
    loopProgress = wrap((Math.floor(cell) + easing(clamp01((fraction - hold) / Math.max(1e-3, 1 - hold)))) / steps, 1);
  }

  const cameraState = { ...project, templateId: template.id, params, style, frame: project.frame } as any;
  const baseCamera = buildCamera(cameraState, template, aspect, loopProgress);
  const templateAspect = (() => {
    const [frameWidth, frameHeight] = template.frame.split(':').map(Number);
    return frameWidth > 0 && frameHeight > 0 ? frameWidth / frameHeight : aspect;
  })();
  const baseExtents = computeViewExtents(baseCamera, params, templateAspect, template);
  const seed = request.project.media.seed || 1;
  const cardAspect = style.card.aspect && style.card.aspect !== 'auto'
    ? (() => { const [x, y] = style.card.aspect.split(':').map(Number); return x > 0 && y > 0 ? x / y : template.aspect; })()
    : template.aspect;
  const cardHeight = (template.cardH || 0.8) * (numOr(params.size, 1) || 1);
  const cardWidth = cardHeight * cardAspect;
  const environment: Grey0TemplateEnvironment = {
    p: loopProgress,
    n: cardCount,
    asp: templateAspect,
    w: cardWidth,
    h: cardHeight,
    D: 1 / Math.tan(baseCamera.fov / 2),
    vx: baseExtents.vx,
    vy: baseExtents.vy,
    rnd: deterministicRnd(seed),
    ez: (value) => animationEase(value, project.animation, ease[(params.ease as keyof typeof ease) || 'inOutQuint'] || ease.inOutQuint),
    hold: numOr(params.hold, 0.5),
    mb: cardCount,
    m: cardCount,
  };
  const camera = buildCamera(cameraState, template, aspect, loopProgress, environment);
  const viewExtents = computeViewExtents(camera, params, templateAspect, template);
  environment.D = 1 / Math.tan(camera.fov / 2);
  environment.vx = viewExtents.vx;
  environment.vy = viewExtents.vy;

  const inputAssets = request.assetIds ?? [];
  const output: Grey0Frame = {
    timeSec,
    loopProgress,
    viewport: { width, height, aspect },
    camera: { fovRadians: camera.fov, position: camera.eye, target: camera.target },
    background: makeGrey0Background(style.bg, loopProgress),
    nodes: [],
    shadow: { enabled: style.shadow.on, alpha: style.shadow.alpha, softness: style.shadow.soft, offset: style.shadow.offset, color: hexToRgb(style.shadow.color) },
    flare: null,
    postFx: {
      grain: style.fx.grain,
      vignette: style.fx.vignette,
      bloom: style.fx.bloom,
      chroma: style.fx.chroma,
      contrast: style.fx.contrast,
      saturation: style.fx.saturation,
      exposure: style.fx.exposure,
      edgeGlassEnabled: style.glass.on,
      edge: !style.glass.on ? [0, 0, 0, 0] : style.glass.mode === 'all'
        ? [style.glass.amount, style.glass.amount, style.glass.amount, style.glass.amount]
        : [style.glass.top, style.glass.bottom, style.glass.left, style.glass.right],
      edgeWidth: style.glass.width,
      edgeRefraction: style.glass.refraction,
      edgeDispersion: style.glass.dispersion,
      edgeSoften: style.glass.soften,
      edgeFeather: style.glass.feather,
      edgeHighlight: style.glass.highlight,
      edgeBulge: style.glass.bulge,
      edgeStretch: style.glass.stretch,
      edgeCurve: style.glass.curve === 'lens' ? 1 : style.glass.curve === 'wave' ? 2 : 0,
      edgeTint: style.bg.transparent ? [1, 1, 1] : hexToRgb(style.bg.c[0] ?? '#17191d'),
      lensEnabled: style.lens.on,
      lensMode: style.lens.mode === 'hole' ? 1 : 0,
      lensCenter: [style.lens.motion === 'orbit' ? 0.5 + Math.cos(loopProgress * TAU) * 0.22 : style.lens.motion === 'sweep' ? 0.5 + Math.sin(loopProgress * TAU) * 0.3 : style.lens.x, 1 - (style.lens.motion === 'orbit' ? 0.5 + Math.sin(loopProgress * TAU) * 0.18 : style.lens.motion === 'drift' ? style.lens.y + Math.cos(loopProgress * TAU) * 0.06 : style.lens.y)],
      lensSize: style.lens.shape === 'circle' ? [style.lens.w / 2, style.lens.w / 2] : [style.lens.w / 2, style.lens.h / 2],
      lensRoundness: style.lens.shape === 'square' ? 0.35 : 1,
      lensRefraction: style.lens.refraction,
      lensFrost: style.lens.frost,
      lensDispersion: style.lens.dispersion,
      lensBevel: style.lens.bevel,
      lensHighlight: style.lens.highlight,
      lensMagnify: style.lens.magnify,
      lensShadow: style.lens.shadow,
      lensTint: hexToRgb(style.lens.tint),
      lensTintAmount: style.lens.tintA,
      edgeBlur: style.blur.on ? style.blur.edge : 0,
      labelsEnabled: false,
    },
    diagnostics: [],
  };

  if (template.kind === 'flare') {
    output.flare = makeGrey0Flare(template, params, templateTime, inputAssets, style);
    return output;
  }

  let totalCards = cardCount;
  if (template.fill) {
    const filledEnvironment = template.fill(params, environment);
    Object.assign(environment, filledEnvironment);
    totalCards = Number(filledEnvironment.count) || cardCount;
  }
  const distributedCount = distributionCardCount(totalCards, project.composition.distribution);
  environment.m = distributedCount;
  const group = groupMatrix(params, loopProgress);
  const paddingScale = Math.max(0.3, 1 - Math.max(0, Math.min(0.35, project.composition.padding)) * 2);
  const padMatrix = mat4.scaling(paddingScale, paddingScale, 1);
  const groupMatrixValue = group ? mat4.mul(padMatrix, group) : padMatrix;
  const orderedAnimation = numOr(params.animIn, 0) ? animOrder(params, distributedCount, environment) : null;
  const randomOrder = project.animation.movement === 'random'
    ? animationCardOrder(cardCount, 'random', seed)
    : null;

  for (let index = 0; index < distributedCount; index += 1) {
    const layoutIndex = randomOrder ? randomOrder[index % cardCount] : index;
    const cardEnvironment = project.animation.movement === 'cycle' || project.animation.movement === 'random'
      ? { ...environment, p: animationCardPhase(loopProgress, layoutIndex, cardCount, project.animation, seed) }
      : environment;
    const templatePose = template.layout(layoutIndex, params, cardEnvironment) || {};
    const pose = composeDistributionPose(templatePose, index, distributedCount, project.composition.distribution, cardWidth, cardHeight);
    const poseAspect = pose.aspect || cardAspect;
    const nodeHeight = pose.h || cardHeight;
    const nodeWidth = pose.w || nodeHeight * poseAspect;
    const identity = pose.img ?? index % cardCount;
    let matrix = pose.m || mat4.model(pose.x || 0, pose.y || 0, pose.z || 0, pose.rx || 0, pose.ry || 0, pose.rz || 0, 1, 1);
    let localScale = pose.s ?? 1;
    let opacity = (pose.o ?? 1) * numOr(params.fade, 1);
    let blur = pose.blur || 0;
    const originalX = matrix[12];
    const originalY = matrix[13];
    const originalZ = matrix[14];
    const displacement = applyDisplacement(params, loopProgress, identity, project.composition.displacement);
    const wave = applyWave(params, originalX, originalY, loopProgress);
    let localTransform: Float32Array | null = null;
    let animationY = 0;
    let depthOffset = 0;
    if (orderedAnimation) {
      const animationResult = applyAnimIn(params, identity, clipTime, cardCount, environment, opacity, blur, localScale);
      opacity = animationResult.o0;
      blur = animationResult.blur0;
      animationY += animationResult.ay;
      depthOffset += animationResult.dz;
      localTransform = animationResult.local;
      localScale = animationResult.sc0;
    }
    const tilt = applyTilt(params, identity, environment, loopProgress);
    if (project.animation.tilt) {
      tilt.tx += Math.sin(TAU * (loopProgress + identity / Math.max(1, cardCount))) * 3;
      tilt.ty += Math.cos(TAU * (loopProgress + identity / Math.max(1, cardCount))) * 5;
    }
    const shape = applyShape(params, identity, cardCount, cardHeight);
    if (shape.sY || shape.sZ) matrix = mat4.mul(matrix, mat4.translation(0, shape.sY, shape.sZ));
    const spin = applySpin(params, identity, loopProgress);
    if (tilt.tx || tilt.ty || tilt.tz || spin) {
      matrix = mat4.mul(matrix, mat4.model(0, 0, 0, tilt.tx * D2R, (tilt.ty + spin) * D2R, tilt.tz * D2R, 1, 1));
    }
    if (localTransform) matrix = mat4.mul(matrix, localTransform);
    if (localScale !== 1) matrix = mat4.mul(matrix, mat4.scaling(localScale, localScale, 1));
    if (wave.wave) matrix = mat4.mul(mat4.translation(originalX, originalY, originalZ), mat4.mul(wave.wave, mat4.mul(mat4.translation(-originalX, -originalY, -originalZ), matrix)));
    depthOffset += displacement.dz + wave.dz;
    animationY += displacement.ay + wave.ay;
    if (depthOffset || animationY) matrix = mat4.mul(mat4.translation(0, animationY, depthOffset), matrix);
    matrix = mat4.mul(groupMatrixValue, matrix);

    const effectiveBend = bendFor(params, pose, loopProgress, identity);
    const isCloth = template.kind === 'cloth' || numOr(params.cloth, 0) > 0;
    const crumpleAmt = numOr(pose.crumple, 0);
    const isPaper = !isCloth && crumpleAmt > 0;
    const materialId = isPaper
      ? 'grey0-paper-pbr'
      : style.cardGlass.on
        ? 'grey0-liquid-glass'
        : 'grey0-optical-card';
    const assetId = inputAssets.length ? inputAssets[identity % inputAssets.length] : undefined;
    const node: Grey0Node = {
      id: `grey0-card-${index}`,
      kind: isCloth || isPaper ? 'deformable-sheet' : 'card',
      transform: grey0TransformFromPose({ m: matrix }),
      material: {
        id: materialId,
        parameters: {
          ...(isCloth
            ? {
                solver: 'cloth',
                seed: identity + 1,
                wind: numOr(params.wind, 0.75),
                flutter: numOr(params.flutter, 0.5),
              }
            : isPaper
              ? {
                  solver: 'paper-pbd',
                  seed: pose.crSeed ?? identity,
                  crumple: crumpleAmt,
                  creased: true,
                  density: 10,
                  sharpness: 0.55,
                }
              : {}),
          radius: style.card.radius * Math.min(nodeWidth, nodeHeight),
          border: style.card.border,
          brightness: (pose.b ?? 1) * style.card.brightness,
          tint: hexToRgb(style.card.tint),
          tintAmount: style.card.tintA,
          opacity: clamp01(opacity * style.card.opacity),
          glare: (pose.glare || (style.shade.on && style.shade.sweep ? 0.35 : 0)) * (style.shade.on ? style.shade.glare : 0),
          glarePhase: pose.glareP ?? (wrap(loopProgress, 1) * 2.8 - 0.8),
          backMix: style.card.back === 'solid' ? 0 : 1,
          backColor: hexToRgb(style.card.backColor),
          shade: style.shade.on ? style.shade.amount : 0,
          glassWidth: style.cardGlass.on ? style.cardGlass.width : 0,
          glassRefraction: style.cardGlass.refraction,
          glassDispersion: style.cardGlass.dispersion,
          blur: clamp01(blur),
          zBias: pose.zBias || 0,
          thickness: Math.max(0, numOr(params.thick, 0) * Math.min(nodeWidth, nodeHeight)),
        },
      },
      geometry: {
        width: nodeWidth,
        height: nodeHeight,
        depth: Math.max(0, numOr(params.thick, 0) * Math.min(nodeWidth, nodeHeight)),
        radius: style.card.radius * Math.min(nodeWidth, nodeHeight),
        bend: effectiveBend.bend,
        bendY: effectiveBend.bendY,
      },
      assetId,
      opacity: clamp01(opacity * style.card.opacity),
      fallbackFeatures: [],
    };
    output.nodes.push(node);
  }

  return output;
}

export { GREY0_DEFAULT_STYLE };

