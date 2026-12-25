import { Grey0Engine } from '../../src/engine/Grey0Engine';
import * as ThreeModule from 'three';

declare global { interface Window { grey0StudioReady: Promise<void>; grey0Studio: Grey0Engine | null; grey0StudioFailure: string | null; THREE: typeof ThreeModule } }
window.THREE = ThreeModule;
window.grey0Studio = null;
window.grey0StudioFailure = null;
window.grey0StudioReady = (async () => {
  try {
    const canvas = document.querySelector<HTMLCanvasElement>('#grey0');
    if (!canvas) throw new Error('Missing Grey0 test canvas.');
    const engine = new Grey0Engine(canvas);
    await engine.initialize();
    window.grey0Studio = engine;
  } catch (error) { window.grey0StudioFailure = error instanceof Error ? error.stack ?? error.message : String(error); }
})();
