import { Grey0Engine } from './Grey0Engine';
import { Grey0InteractiveController, type Grey0InteractiveOptions } from './interaction/InteractiveController';
import { evaluateGrey0Choreography, GREY0_DEFAULT_STYLE } from './generators/choreography/Grey0ChoreographyGenerator';
import { evaluateGrey0Bento } from './generators/bento';
import { generateGrey0StudioFrame } from './generators/studio';
import type { Grey0PlayerRecipe } from './export/playerBundle';

export { Grey0Engine, Grey0InteractiveController, evaluateGrey0Choreography, evaluateGrey0Bento, generateGrey0StudioFrame };
export type { Grey0InteractiveOptions, Grey0PlayerRecipe };

export async function mountGrey0Player(
  container: HTMLElement,
  recipe: Grey0PlayerRecipe,
  options: Grey0InteractiveOptions = {},
) {
  const canvas = document.createElement('canvas');
  canvas.style.width = '100%';
  canvas.style.height = '100%';
  canvas.style.display = 'block';
  container.appendChild(canvas);

  const width = Math.max(1, container.clientWidth || recipe.width || 800);
  const height = Math.max(1, container.clientHeight || recipe.height || 600);
  const engine = new Grey0Engine(canvas);
  await engine.initialize();
  engine.resize(width, height, Math.min(window.devicePixelRatio || 1, 2));

  const controller = new Grey0InteractiveController(engine, {
    enablePointerTilt: recipe.interactive?.pointerTilt ?? true,
    enableDragOrbit: recipe.interactive?.dragOrbit ?? true,
    enableScrollScrub: recipe.interactive?.scrollScrub ?? true,
    enableClickUrls: recipe.interactive?.clickUrls ?? true,
    ...options,
  });

  const renderAtTime = (timeSec: number) => {
    const state = controller.getState();
    const effectiveTime = recipe.interactive?.scrollScrub
      ? state.scrollProgress * Math.max(0.1, recipe.durationSec || 6)
      : timeSec;

    const frame = recipe.kind === 'bento'
      ? evaluateGrey0Bento({ presetId: recipe.templateId, timeSec: effectiveTime, width, height })
      : evaluateGrey0Choreography({
          project: {
            templateId: recipe.templateId.startsWith('grey0-') ? recipe.templateId : `grey0-${recipe.templateId}`,
            params: {},
            animation: { duration: recipe.durationSec || 0, alternate: false, movement: 'continuous', direction: 'forward', speed: 1, window: 0.65, tilt: false, easingIntensity: 1, easingCurve: 'default', inOut: false },
            composition: { padding: 0, displacement: 'normal', distribution: { enabled: false, axis: 'horizontal', fill: false, gap: 0.12, columns: 3, symmetry: 1, fade: 0, x: 0, y: 0, z: 0 } },
            media: { seed: 4201 },
            style: GREY0_DEFAULT_STYLE,
          },
          timeSec: effectiveTime,
          width,
          height,
        });

    if (recipe.clickUrls) {
      for (const node of frame.nodes) {
        const url = recipe.clickUrls[node.id] ?? recipe.clickUrls['*'];
        if (url) node.clickUrl = url;
      }
    }
    controller.stepAndApply(frame);
    engine.renderAt({ timeSec: effectiveTime, frame, scrollProgress: state.scrollProgress });
    return frame;
  };

  renderAtTime(0);

  let rafId = 0;
  const start = performance.now();
  const loop = (now: number) => {
    renderAtTime((now - start) / 1000);
    rafId = requestAnimationFrame(loop);
  };
  rafId = requestAnimationFrame(loop);

  return {
    engine,
    controller,
    renderAtTime,
    dispose: () => {
      cancelAnimationFrame(rafId);
      controller.dispose();
      engine.dispose();
      canvas.remove();
    },
  };
}
