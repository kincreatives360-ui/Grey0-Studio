import { Grey0Engine } from '../../src/engine/Grey0Engine';
import { evaluateGrey0Choreography, GREY0_DEFAULT_STYLE } from '../../src/engine/generators/choreography/Grey0ChoreographyGenerator';
import type { Grey0Frame } from '../../src/engine/ir/types';

declare global {
  interface Window {
    grey0EngineReady: Promise<void>;
    grey0Engine: Grey0Engine | null;
    grey0EngineFailure: string | null;
    createGrey0ChoreographyFrame: (templateId: string, timeSec: number) => Grey0Frame;
  }
}

window.grey0Engine = null;
window.grey0EngineFailure = null;
window.createGrey0ChoreographyFrame = (templateId, timeSec) => evaluateGrey0Choreography({
  project: {
    templateId,
    params: {},
    animation: {
      duration: 0,
      alternate: false,
      movement: 'continuous',
      direction: 'forward',
      speed: 1,
      window: 0.65,
      tilt: false,
      easingIntensity: 1,
      easingCurve: 'default',
      inOut: false,
    },
    composition: {
      padding: 0,
      displacement: 'normal',
      distribution: { enabled: false, axis: 'horizontal', fill: false, gap: 0.12, columns: 3, symmetry: 1, fade: 0, x: 0, y: 0, z: 0 },
    },
    media: { seed: 4201 },
    style: GREY0_DEFAULT_STYLE,
    frame: { aspect: '16:9' },
  },
  timeSec,
  width: 1045,
  height: 700,
  assetIds: ['grey0-placeholder-a', 'grey0-placeholder-b'],
});
window.grey0EngineReady = (async () => {
  try {
    const canvas = document.querySelector<HTMLCanvasElement>('#stage');
    if (!canvas) throw new Error('Test stage canvas was not found.');
    const engine = new Grey0Engine(canvas);
    window.grey0Engine = engine;
    await engine.initialize();
  } catch (error) {
    window.grey0EngineFailure = error instanceof Error ? error.message : String(error);
    throw error;
  }
})();
