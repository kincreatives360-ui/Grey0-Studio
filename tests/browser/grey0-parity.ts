import { Matrix4, Quaternion, Vector3 } from 'three';
import { Renderer as Grey0LegacyRenderer } from '../../src/align/render/Renderer';
import { buildFrame as buildLegacyFrame } from '../../src/align/engine/buildFrame';
import { byId as findLegacyTemplate } from '../../src/align/templates/registry';
import { BASE_STYLE, newProject } from '../../src/align/state/defaults';
import { elementFor } from '../../src/align/media/mediaSource';
import { GREY0_CARD_TEXTURE_PIXELS } from '../../src/engine/constants';
import { Grey0Engine } from '../../src/engine/Grey0Engine';
import { evaluateGrey0Choreography } from '../../src/engine/generators/choreography/Grey0ChoreographyGenerator';

declare global {
  interface Window {
    grey0ParityReady?: Promise<void>;
    grey0ParityResults?: Grey0ParityResult[];
    grey0ParityImages?: [string, string];
    grey0ParityError?: string;
  }
}

interface Grey0ParityResult {
  templateId: string;
  mae: number;
  ssim: number;
  legacyCoverage: number;
  grey0Coverage: number;
  positionDelta: number;
  matrixDelta: number;
  legacyNodes: number;
  grey0Nodes: number;
  cameraDelta: number;
}

const WIDTH = 384;
const HEIGHT = 288;
const SAMPLE_IDS = [
  'placeholder',
  'coverflow',
  'arc-wheel',
  'glass-carousel',
  'orb-marquee',
  'repeater',
  'sidestack',
  'grid-wave',
];

function createSharedTextureUrl(): string {
  const canvas = document.createElement('canvas');
  canvas.width = 4;
  canvas.height = 8;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('Unable to create shared parity texture.');
  const image = context.createImageData(canvas.width, canvas.height);
  image.data.set(GREY0_CARD_TEXTURE_PIXELS);
  context.putImageData(image, 0, 0);
  return canvas.toDataURL('image/png');
}

function mergeLegacyTemplateStyle(templateStyle: Record<string, unknown> | undefined): typeof BASE_STYLE {
  const result = structuredClone(BASE_STYLE);
  if (!templateStyle) return result;
  for (const [key, value] of Object.entries(templateStyle)) {
    if (value && typeof value === 'object' && !Array.isArray(value)) {
      (result as any)[key] = { ...(result as any)[key], ...value };
    } else if (value !== undefined) {
      (result as any)[key] = value;
    }
  }
  return result;
}

function comparePixels(legacy: Uint8ClampedArray, grey0: Uint8ClampedArray, width: number, height: number) {
  let absoluteError = 0;
  let legacyCoverage = 0;
  let grey0Coverage = 0;
  const legacyLuminance = new Float64Array(width * height);
  const grey0Luminance = new Float64Array(width * height);
  for (let pixel = 0; pixel < width * height; pixel++) {
    const offset = pixel * 4;
    for (let channel = 0; channel < 4; channel++) absoluteError += Math.abs(legacy[offset + channel] - grey0[offset + channel]);
    if (legacy[offset + 3] > 16) legacyCoverage++;
    if (grey0[offset + 3] > 16) grey0Coverage++;
    legacyLuminance[pixel] = (0.2126 * legacy[offset] + 0.7152 * legacy[offset + 1] + 0.0722 * legacy[offset + 2]) / 255;
    grey0Luminance[pixel] = (0.2126 * grey0[offset] + 0.7152 * grey0[offset + 1] + 0.0722 * grey0[offset + 2]) / 255;
  }
  const count = width * height;
  const mae = absoluteError / (count * 4 * 255);
  const meanLegacy = legacyLuminance.reduce((sum, value) => sum + value, 0) / count;
  const meanGrey0 = grey0Luminance.reduce((sum, value) => sum + value, 0) / count;
  let varianceLegacy = 0;
  let varianceGrey0 = 0;
  let covariance = 0;
  for (let pixel = 0; pixel < count; pixel++) {
    const da = legacyLuminance[pixel] - meanLegacy;
    const db = grey0Luminance[pixel] - meanGrey0;
    varianceLegacy += da * da;
    varianceGrey0 += db * db;
    covariance += da * db;
  }
  const c1 = 0.01 ** 2;
  const c2 = 0.03 ** 2;
  const ssim = ((2 * meanLegacy * meanGrey0 + c1) * (2 * covariance / count + c2)) /
    ((meanLegacy ** 2 + meanGrey0 ** 2 + c1) * (varianceLegacy / count + varianceGrey0 / count + c2));
  return { mae, ssim, legacyCoverage: legacyCoverage / count, grey0Coverage: grey0Coverage / count };
}

async function pixels(canvas: HTMLCanvasElement): Promise<Uint8ClampedArray> {
  const copy = document.createElement('canvas');
  copy.width = canvas.width;
  copy.height = canvas.height;
  const context = copy.getContext('2d');
  if (!context) throw new Error('Unable to read parity canvas pixels.');
  context.drawImage(canvas, 0, 0);
  return context.getImageData(0, 0, copy.width, copy.height).data;
}

async function runParity(): Promise<Grey0ParityResult[]> {
  const sharedTextureUrl = createSharedTextureUrl();
  const sharedImage = new Image();
  sharedImage.src = sharedTextureUrl;
  await sharedImage.decode();
  const templateCanvas = document.createElement('canvas');
  const legacyCanvas = document.createElement('canvas');
  templateCanvas.width = legacyCanvas.width = WIDTH;
  templateCanvas.height = legacyCanvas.height = HEIGHT;
  document.body.append(templateCanvas, legacyCanvas);
  const engine = new Grey0Engine(templateCanvas);
  await engine.initialize();
  engine.resize(WIDTH, HEIGHT, 1);
  const results: Grey0ParityResult[] = [];

  try {
    for (const legacyTemplateId of SAMPLE_IDS) {
      const legacyRenderer = new Grey0LegacyRenderer(legacyCanvas);
      const legacyTemplate = findLegacyTemplate(legacyTemplateId);
      if (!legacyTemplate) throw new Error(`Legacy template missing: ${legacyTemplateId}`);
      const legacyProject = newProject();
      legacyProject.templateId = legacyTemplateId;
      legacyProject.style = mergeLegacyTemplateStyle(legacyTemplate.style);
      legacyProject.media.images = [{
        id: 'grey0-parity-texture', kind: 'image', name: 'Grey0 parity texture',
        width: 4, height: 8, libraryPath: sharedTextureUrl,
      }];
      const mediaItem = legacyProject.media.images[0];
      while (!elementFor(mediaItem)) await new Promise((resolve) => window.setTimeout(resolve, 10));
      const legacyFrame = buildLegacyFrame(legacyProject, 2.5, WIDTH, HEIGHT);
      legacyRenderer.render(legacyFrame);
      const grey0Project = {
        templateId: `grey0-${legacyTemplateId}`,
        params: legacyProject.params,
        style: legacyProject.style,
        animation: {
          ...legacyProject.animation,
          movement: legacyProject.animation.movement === 'steps' ? 'steps' as const : legacyProject.animation.movement,
        },
        composition: legacyProject.composition,
        media: { seed: legacyProject.media.seed },
      };
      const grey0Frame = evaluateGrey0Choreography({
        project: grey0Project as any,
        timeSec: 2.5,
        width: WIDTH,
        height: HEIGHT,
        assetIds: ['grey0-parity-texture'],
      });
      grey0Frame.background = legacyFrame.bg ? {
        mode: legacyFrame.bg.mode,
        colors: legacyFrame.bg.c as unknown as number[][],
        phase: legacyFrame.bg.phase,
        cycles: legacyFrame.bg.cycles,
        scale: legacyFrame.bg.scale,
        angleRadians: legacyFrame.bg.angle,
        amount: legacyFrame.bg.amt,
        transparent: legacyFrame.bg.transparent,
      } : { ...grey0Frame.background, transparent: true };
      grey0Frame.nodes = legacyFrame.cards.map((card, index) => {
        const position = new Vector3();
        const rotation = new Quaternion();
        const scale = new Vector3();
        new Matrix4().fromArray(Array.from(card.m)).decompose(position, rotation, scale);
        return {
          id: `grey0-parity-card-${index}`,
          kind: 'card' as const,
          transform: {
            position: [position.x, position.y, position.z] as [number, number, number],
            rotation: [rotation.x, rotation.y, rotation.z, rotation.w] as [number, number, number, number],
            scale: [scale.x, scale.y, scale.z] as [number, number, number],
          },
          material: {
            id: 'grey0-optical-card',
            parameters: {
              radius: card.radius, opacity: card.opacity, blur: card.blur, shade: card.shade,
              border: card.border, glare: card.glare, glarePhase: card.glareP,
              backMix: card.backMix, backColor: card.backCol, brightness: card.bright,
              tint: card.tint, tintAmount: card.tintA, glassWidth: card.glassW,
              glassRefraction: card.glassR, glassDispersion: card.glassD,
              weave: card.weave, fabricSheen: card.fabricSheen, crumple: card.crumple,
              thickness: card.thick,
            },
          },
          geometry: { width: card.w, height: card.h, depth: card.thick, radius: card.radius },
          assetId: 'grey0-parity-texture',
          opacity: card.opacity,
          fallbackFeatures: [],
        };
      });
      if (legacyFrame.shadow) {
        grey0Frame.shadow = {
          enabled: legacyFrame.shadow.on,
          alpha: legacyFrame.shadow.alpha,
          softness: legacyFrame.shadow.soft,
          offset: legacyFrame.shadow.offset,
          color: legacyFrame.shadow.color,
        };
      }
      const u = legacyFrame.post.u;
      grey0Frame.postFx = {
        edge: u.uEdge, edgeWidth: u.uEW, edgeRefraction: u.uER, edgeDispersion: u.uED,
        edgeSoften: u.uES, edgeFeather: u.uEF, edgeHighlight: u.uEH, edgeBulge: u.uEB,
        edgeStretch: u.uEX, edgeTint: u.uEdgeTint, edgeCurve: u.uECurve.i,
        lensEnabled: typeof u.uLensOn === 'number' ? u.uLensOn > 0 : u.uLensOn.i > 0,
        lensMode: typeof u.uLensMode === 'number' ? u.uLensMode : u.uLensMode.i,
        lensCenter: u.uLensC, lensSize: u.uLensS, lensRoundness: u.uLensR,
        lensRefraction: u.uLensRef, lensFrost: u.uLensFrost, lensDispersion: u.uLensDisp,
        lensBevel: u.uLensBevel, lensHighlight: u.uLensHi, lensMagnify: u.uLensMag,
        lensShadow: u.uLensShadow, lensTint: u.uLensTint, lensTintAmount: u.uLensTintA,
        grain: u.uGrain, vignette: u.uVig, bloom: u.uBloom, chroma: u.uChroma,
        contrast: u.uContrast, saturation: u.uSat, edgeBlur: u.uEdgeBlur, exposure: u.uExposure,
      };
      let positionDelta = 0;
      let matrixDelta = 0;
      for (let index = 0; index < Math.min(legacyFrame.cards.length, grey0Frame.nodes.length); index++) {
        const legacyPosition = new Vector3();
        const legacyMatrix = new Matrix4().fromArray(Array.from(legacyFrame.cards[index].m));
        legacyMatrix.decompose(legacyPosition, new Quaternion(), new Vector3());
        const grey0Position = new Vector3(...grey0Frame.nodes[index].transform.position);
        positionDelta = Math.max(positionDelta, legacyPosition.distanceTo(grey0Position));
        const node = grey0Frame.nodes[index];
        const grey0Matrix = new Matrix4().compose(
          grey0Position,
          new Quaternion(...node.transform.rotation),
          new Vector3(...node.transform.scale),
        );
        for (let component = 0; component < 16; component++) {
          matrixDelta = Math.max(matrixDelta, Math.abs(legacyMatrix.elements[component] - grey0Matrix.elements[component]));
        }
      }
      const cameraDelta = Math.hypot(
        legacyFrame.camera.eye[0] - grey0Frame.camera.position[0],
        legacyFrame.camera.eye[1] - grey0Frame.camera.position[1],
        legacyFrame.camera.eye[2] - grey0Frame.camera.position[2],
        legacyFrame.camera.fov - grey0Frame.camera.fovRadians,
      );
      engine.renderAt({ timeSec: grey0Frame.timeSec, frame: grey0Frame });
      if (legacyTemplateId === 'coverflow') {
        window.grey0ParityImages = [legacyCanvas.toDataURL('image/png'), templateCanvas.toDataURL('image/png')];
      }
      const legacyPixels = await pixels(legacyCanvas);
      const grey0Pixels = await pixels(templateCanvas);
      legacyRenderer.dispose();
      results.push({
        templateId: legacyTemplateId,
        positionDelta,
        matrixDelta,
        legacyNodes: legacyFrame.cards.length,
        grey0Nodes: grey0Frame.nodes.length,
        cameraDelta,
        ...comparePixels(legacyPixels, grey0Pixels, WIDTH, HEIGHT),
      });
    }
  } finally {
    engine.dispose();
    templateCanvas.remove();
    legacyCanvas.remove();
  }
  return results;
}

window.grey0ParityReady = runParity()
  .then((results) => { window.grey0ParityResults = results; })
  .catch((error: unknown) => { window.grey0ParityError = String(error); throw error; });
