import { SceneRenderer } from '@/lib/renderer';
import { SceneRenderer3D } from '@/lib/renderer3d';
import { StudioRenderer3D } from '@/lib/studio/studioRenderer';
import { createStudioComposition, createStudioLayer } from '@/lib/studio/defaults';
import { deconstructTemplateToShotFrame } from '@/lib/studio/templateDeconstructor';
import { useSceneStore } from '@/store/useSceneStore';

const width = 640, height = 360;
const background = '#000000';
const canvasFor = (name: string) => {
  const canvas = document.createElement('canvas');
  canvas.width = width; canvas.height = height; canvas.id = name;
  document.body.append(canvas);
  return canvas;
};

function measure(canvas: HTMLCanvasElement) {
  const copy = document.createElement('canvas');
  copy.width = width; copy.height = height;
  const ctx = copy.getContext('2d')!;
  ctx.drawImage(canvas, 0, 0);
  const pixels = ctx.getImageData(0, 0, width, height).data;
  let count = 0, xSum = 0, ySum = 0;
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    const i = (y * width + x) * 4;
    if (pixels[i + 3] > 32) {
      count++; xSum += x; ySum += y;
    }
  }
  return { pixels, count, x: count ? xSum / count : 0, y: count ? ySum / count : 0 };
}

async function run() {
  const store = useSceneStore.getState();
  useSceneStore.setState({ width, height, playing: false });
  store.setBackground({ source: 'transparent', color: background, alpha: 0, gradient: false });
  const art = document.createElement('canvas'); art.width = 240; art.height = 300;
  const paint = art.getContext('2d')!;
  const gradient = paint.createLinearGradient(0, 0, 240, 300);
  gradient.addColorStop(0, '#42bfff'); gradient.addColorStop(1, '#ff5384');
  paint.fillStyle = gradient; paint.fillRect(0, 0, 240, 300);
  const asset = { id: 'parity-art', name: 'Parity art', url: art.toDataURL(), visible: true, kind: 'image' as const };
  useSceneStore.setState({ assets: [asset] });
  store.setActiveTemplate('orbit-01');
  const scene = useSceneStore.getState();
  const pixiCanvas = canvasFor('pixi'), threeCanvas = canvasFor('three'), studioCanvas = canvasFor('studio');
  const pixi = new SceneRenderer(), three = new SceneRenderer3D(), studio = new StudioRenderer3D();
  await pixi.init(pixiCanvas); await three.init(threeCanvas); studio.init(studioCanvas, width, height);
  pixi.syncAssets(true); three.syncAssets(true);
  const comp = { ...createStudioComposition('Parity'), width, height };
  const shot = comp.shots[0];
  shot.durationSec = scene.duration;
  const result = deconstructTemplateToShotFrame('orbit-01', undefined, { width, height });
  shot.frames = [result.frame]; shot.layers = result.layers;
  const renderers = [
    { name: 'pixi', canvas: pixiCanvas, render: (f: number) => pixi.renderFrame(f) },
    { name: 'three', canvas: threeCanvas, render: (f: number) => three.renderFrame(f) },
    { name: 'studio', canvas: studioCanvas, render: (f: number) => studio.render(comp, shot, f, [asset], 'active', background, [], scene.background) },
  ];
  const metrics = [];
  const samples: Uint8ClampedArray[] = [];
  for (let i = 0; i < 5; i++) {
    for (const renderer of renderers) renderer.render(0);
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  for (const renderer of renderers) {
    renderer.render(0); const first = measure(renderer.canvas);
    samples.push(first.pixels);
    renderer.render(30); const next = measure(renderer.canvas);
    let delta = 0;
    for (let i = 0; i < first.pixels.length; i++) delta += Math.abs(first.pixels[i] - next.pixels[i]);
    metrics.push({ engine: renderer.name, count: first.count, x: first.x, y: first.y, motion: delta / first.pixels.length });
  }
  const comparisons = [1, 2].map((index) => {
    let intersection = 0, union = 0, colorDifference = 0;
    const reference = samples[0], other = samples[index];
    for (let i = 0; i < reference.length; i += 4) {
      const a = reference[i + 3] > 32, b = other[i + 3] > 32;
      if (a && b) { intersection++; for (let c = 0; c < 3; c++) colorDifference += Math.abs(reference[i + c] - other[i + c]); }
      if (a || b) union++;
    }
    return { engine: renderers[index].name, iou: intersection / Math.max(1, union), colorDifference: colorDifference / Math.max(1, intersection * 3) };
  });
  Object.assign(window, { parityMetrics: metrics, parityComparisons: comparisons, probeResources: () => {
    const internals = studio as unknown as {
      renderer: { info: { memory: { geometries: number; textures: number } } };
      entries: Map<string, unknown>; fxMaterials: Map<string, unknown>;
    };
    const snapshot = () => ({ ...internals.renderer.info.memory, entries: internals.entries.size, effects: internals.fxMaterials.size });
    store.addEffect('vignette', {});
    const effects = useSceneStore.getState().effects;
    const cycles = [];
    for (let n = 0; n < 4; n++) {
      shot.layers = Array.from({ length: 100 }, (_, i) => createStudioLayer('shape', `Probe ${i}`, {
        shapeConfig: { shape: 'pill', width: 30, height: 20, fill: '#60a5fa', cornerRadius: 4 },
      }));
      studio.render(comp, shot, 0, [], 'active', background, effects, scene.background);
      const populated = snapshot();
      shot.layers = [];
      studio.render(comp, shot, 0, [], 'active', background, [], scene.background);
      cycles.push({ populated, cleared: snapshot() });
    }
    return cycles;
  }});
  document.body.dataset.ready = 'true';
  window.addEventListener('pagehide', () => { pixi.destroy(); three.destroy(); studio.destroy(); }, { once: true });
}
run().catch((error) => { document.body.dataset.error = String(error); console.error(error); });
