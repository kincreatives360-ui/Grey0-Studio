export interface Grey0PlayerRecipe {
  version: 1;
  kind: 'choreography' | 'blueprint' | 'bento' | 'studio';
  templateId: string;
  durationSec: number;
  width: number;
  height: number;
  clickUrls?: Record<string, string>;
  interactive?: {
    pointerTilt?: boolean;
    dragOrbit?: boolean;
    scrollScrub?: boolean;
    clickUrls?: boolean;
  };
}

export function serializeGrey0Recipe(recipe: Grey0PlayerRecipe): string {
  return JSON.stringify(recipe, null, 2);
}

export function generateGrey0EmbedSnippet(
  recipe: Grey0PlayerRecipe,
  playerBundleUrl = './grey0-player.es.js',
): string {
  const json = JSON.stringify(recipe);
  return `<div id="grey0-stage" style="width:100%;aspect-ratio:${recipe.width}/${recipe.height};position:relative;"></div>
<script type="module">
  import { mountGrey0Player } from '${playerBundleUrl}';
  const container = document.getElementById('grey0-stage');
  const recipe = ${json};
  mountGrey0Player(container, recipe);
</script>`;
}
