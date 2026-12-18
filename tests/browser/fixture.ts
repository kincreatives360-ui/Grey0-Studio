import { SceneRenderer } from '@/lib/renderer';
import { SceneRenderer3D } from '@/lib/renderer3d';
import { StudioRenderer3D } from '@/lib/studio/studioRenderer';
import { createStudioComposition, createStudioLayer, createStudioTransform } from '@/lib/studio/defaults';
import { useSceneStore } from '@/store/useSceneStore';

const params = new URLSearchParams(location.search);
const engine = params.get('engine') ?? 'studio';
const frame = Number(params.get('frame') ?? 37);
const canvas = document.querySelector<HTMLCanvasElement>('#frame')!;
const large = params.has('large');

async function run() {
  const store = useSceneStore.getState();
  useSceneStore.setState({ width: 640, height: 360, playing: false });
  store.setBackground({ source: 'color', color: '#172339', alpha: 100, gradient: false });
  store.setActiveTemplate(engine === 'three' ? 'spinner-01' : 'orbit-01');
  store.addEffect('vignette', {});
  const scene = useSceneStore.getState();
  let render: (f: number) => void;
  let capture: (f: number) => string;
  let destroy: () => void;
  if (engine === 'studio') {
    const renderer = new StudioRenderer3D();
    renderer.init(canvas, 640, 360);
    const comp = { ...createStudioComposition('Fixture'), width: 640, height: 360 };
    const shot = comp.shots[0];
    shot.layers = Array.from({ length: large ? 100 : 3 }, (_, i) => createStudioLayer('shape', `Shape ${i}`, {
      transform: createStudioTransform({ x: ((i % 10) - (large ? 4.5 : 1)) * (large ? 55 : 155), y: large ? (Math.floor(i / 10) - 4.5) * 30 : 0, z: i * 3, rz: i * 9 }),
      shapeConfig: { shape: 'pill', width: large ? 40 : 180, height: large ? 20 : 90, fill: ['#60a5fa', '#f472b6', '#fbbf24'][i % 3], cornerRadius: 24 },
      ...(i === 1 ? { keyframes: { x: [{ id: 'start', frame: 0, value: -60 }, { id: 'end', frame: 120, value: 100 }] } } : {}),
      ...(i === 1 ? { mask: { kind: 'shape' as const, enabled: true, invert: false, feather: 0, shape: 'circle' as const, scale: 0.8 } } : {}),
    }));
    render = (f) => renderer.render(comp, shot, f, [], 'active', scene.background.color, scene.effects, scene.background);
    capture = (f) => { render(f); return canvas.toDataURL('image/png'); };
    destroy = () => renderer.destroy();
  } else {
    const renderer = engine === 'three' ? new SceneRenderer3D() : new SceneRenderer();
    await renderer.init(canvas);
    renderer.syncAssets(true);
    render = (f) => renderer.renderFrame(f);
    capture = (f) => renderer.captureFrame(f, 'png');
    destroy = () => renderer.destroy();
  }
  render(frame);
  // Compare decoded PNG output with the actual preview backing store.
  const preview = canvas.toDataURL('image/png');
  const exported = capture(frame);
  const pixels = async (url: string) => {
    const img = new Image();
    img.src = url;
    await img.decode();
    const copy = document.createElement('canvas');
    copy.width = canvas.width; copy.height = canvas.height;
    const ctx = copy.getContext('2d')!;
    ctx.drawImage(img, 0, 0);
    return ctx.getImageData(0, 0, copy.width, copy.height).data;
  };
  const a = await pixels(preview), b = await pixels(exported);
  let difference = 0, varied = 0;
  for (let i = 0; i < a.length; i++) { difference += Math.abs(a[i] - b[i]); if (a[i] !== a[i % 4]) varied++; }
  Object.assign(document.body.dataset, { ready: 'true', difference: String(difference / a.length), varied: String(varied) });
  Object.assign(window, { measureRenderer: async () => {
    for (let i = 0; i < 5; i++) render(i);
    const times: number[] = [];
    for (let i = 0; i < 30; i++) {
      const start = performance.now(); render(i); times.push(performance.now() - start);
    }
    const start = performance.now();
    for (let i = 0; i < 3; i++) capture(i);
    const exportMs = performance.now() - start;
    times.sort((x, y) => x - y);
    // Let the browser present the captures and warm the animation loop before
    // measuring steady-state pacing.
    for (let i = 0; i < 8; i++) {
      await new Promise<void>((resolve) => requestAnimationFrame(() => { render(i); resolve(); }));
    }
    const intervals: number[] = [];
    let previous = 0;
    for (let i = 0; i < 20; i++) {
      const now = await new Promise<number>((resolve) => requestAnimationFrame(resolve));
      if (previous) intervals.push(now - previous);
      previous = now;
      render(i);
    }
    intervals.sort((x, y) => x - y);
    const memory = (performance as Performance & { memory?: { usedJSHeapSize: number } }).memory?.usedJSHeapSize;
    return { p95Ms: times[Math.ceil(times.length * .95) - 1], rafP95Ms: intervals[Math.ceil(intervals.length * .95) - 1], exportMs, memory };
  }});
  window.addEventListener('pagehide', destroy, { once: true });
}
run().catch((error) => { document.body.dataset.error = String(error); console.error(error); });
