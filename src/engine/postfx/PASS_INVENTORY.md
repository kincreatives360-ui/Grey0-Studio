# Grey0 post-processing pass inventory

## Conversion contract

All full-screen effects consume linear scene color, viewport resolution, and frame time. `Grey0PostPass.id` is canonical `grey0-*`; `parameters` are the source effect control values and are normalized by its existing control mapper. Passes sort by ascending `order`; disabled passes allocate no blit or draw. A `maskAssetId` requires a registered Grey0 alpha texture and composites the effected result against the incoming color using white as effect-visible and black as untouched. Missing masks skip that masked pass and add a diagnostic.

| Category | Passes / source families | Inputs | Conversion and fallback |
|---|---|---|---|
| Background | solid, multi-stop gradient, image, atmospheric, energy, geometric procedural | color; image for image mode | Existing Grey0 background modes map solid/gradient. Image without a registered image texture falls back to the selected solid color. Procedural source shaders become `grey0-bg-*` presets; parameters use Grey0 world-independent pixel UVs. |
| Optical | Bloom, Halation, Optical/Anamorphic Flare, Lens Distortion, RGB Split, Liquid Lens Sweep/ASCII/Logo | color; some use depth or mask | Lens effects use color only. Bloom/halation use color threshold sampling. Existing choreography flare remains its own preceding pass. |
| Depth | Depth of Field, Tilt-Shift | color + `sceneRT.depthTexture` for DoF; color for legacy tilt-shift | DoF linearizes the sampled depth using camera near/far and focal distance. Tilt-shift preserves legacy screen-band behavior unless `depthAware` is set; unavailable depth uses the screen-band fallback. |
| Stylize | Film Grain, Gate Weave, Scanlines, Halftone, ASCII, Cartoon, Posterize, Pixelate, Wave, Vignette, Liquid Lens variants | color; optional painted mask | Ported effect controls pass through their shader control mapper. Font-backed ASCII falls back to the built-in glyph ramp; Pixi filter-area offsets become full-frame Grey0 UV coordinates. |
| Painted mask | shape/text alpha mask upload and compositing | color + mask texture | Canvas masks use white-visible/black-hidden alpha. `portal3d` clipping planes are not post masks and remain a scene-geometry concern. |
| Color | exposure, contrast, temperature, gradient map, tone mapping, output encoding | color | Temperature and gradient map operate before tone mapping. Final output is encoded once by Three's screen output path; nested Pixi color conversion is omitted. |

The source tree contains color-only effects in `src/effects/*.ts` and procedural background families in `src/effects/reactbits/{atmospheric,atmospheric2,energy,energy2,energy3,geometric,geometric2}.ts`. `liquidGlass` is a surface shader, not a post pass. `StudioDofPass` is a separate legacy consumer; its depth contract informed the Grey0 pass but it is not called by Grey0Composer. `maskRenderer` shape/text canvas semantics are retained; portal clipping is explicitly not converted to a fullscreen mask.

## Source effect inventory

Color-only source IDs: `grain`, `vignette`, `gradient-map`, `blur`, `bloom`, `tilt-shift`, `liquid-lens-sweep`, `liquid-lens-logo`, `liquid-lens-ascii`, `dof`, `lens-distortion`, `halftone`, `posterize`, `scanlines`, `pixelate`, `rgb-split`, `wave`, `ascii`, `cartoon`, `halation`, `anamorphic-flare`, `film-gate-weave`.

Procedural background source family: every registered `rb-*` entry exported by `src/effects/reactbits/index.ts` (atmospheric, energy, and geometric presets). Canonical Grey0 IDs are generated as `grey0-bg-<preset>`. Legacy Pixi and WebGL adapter names are not used as Grey0 IDs.
