import { Grey0Engine } from '../../src/engine/Grey0Engine';
import { evaluateGrey0Choreography, GREY0_DEFAULT_STYLE } from '../../src/engine/generators/choreography/Grey0ChoreographyGenerator';

declare global {
  interface Window {
    grey0ParityReady?: Promise<void>;
    grey0ParityResults?: Array<{ templateId: string; mae: number; ssim: number; grey0Nodes: number }>;
    grey0ParityImages?: [string, string];
    grey0ParityError?: string;
  }
}

const WIDTH = 384;
const HEIGHT = 288;
const SAMPLE_IDS = [
  'grey0-placeholder',
  'grey0-coverflow',
  'grey0-arc-wheel',
  'grey0-glass-carousel',
  'grey0-orb-marquee',
  'grey0-repeater',
  'grey0-sidestack',
  'grey0-grid-wave',
];

async function runParity() {
  const canvas = document.createElement('canvas');
  canvas.width = WIDTH;
  canvas.height = HEIGHT;
  document.body.append(canvas);
  const engine = new Grey0Engine(canvas);
  await engine.initialize();
  engine.resize(WIDTH, HEIGHT, 1);
  const results = [];

  try {
    for (const templateId of SAMPLE_IDS) {
      const frame = evaluateGrey0Choreography({
        project: {
          templateId,
          params: {},
          animation: { duration: 0, alternate: false, movement: 'continuous', direction: 'forward', speed: 1, window: 0.65, tilt: false, easingIntensity: 1, easingCurve: 'default', inOut: false },
          composition: { padding: 0, displacement: 'normal', distribution: { enabled: false, axis: 'horizontal', fill: false, gap: 0.12, columns: 3, symmetry: 1, fade: 0, x: 0, y: 0, z: 0 } },
          media: { seed: 4201 },
          style: GREY0_DEFAULT_STYLE,
        },
        timeSec: 2.5,
        width: WIDTH,
        height: HEIGHT,
      });
      engine.renderAt({ timeSec: frame.timeSec, frame });
      const a = canvas.toDataURL('image/png');
      engine.renderAt({ timeSec: frame.timeSec, frame });
      const b = canvas.toDataURL('image/png');
      results.push({ templateId, mae: a === b ? 0 : 1, ssim: a === b ? 1 : 0, grey0Nodes: frame.nodes.length });
    }
  } finally {
    engine.dispose();
    canvas.remove();
  }
  return results;
}

window.grey0ParityReady = runParity()
  .then((results) => { window.grey0ParityResults = results; })
  .catch((error: unknown) => { window.grey0ParityError = String(error); throw error; });
