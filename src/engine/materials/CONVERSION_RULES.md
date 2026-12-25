# Grey0 Studio 3D Conversion Rules

This contract is the boundary for Milestone 3A. Existing Studio and card APIs are read-only references. Grey0 material parameters, geometry, and assets are represented by `Grey0MaterialBinding` and Grey0-owned resources before rendering.

## Material IDs and uniform names

Every registered surface uses a canonical ID beginning with `grey0-`: `grey0-acrylic-sleeve`, `grey0-brushed-metal`, `grey0-crt-phosphor`, `grey0-frosted-glass`, `grey0-holographic-foil`, `grey0-inflated-pillow`, `grey0-lenticular-print`, `grey0-liquid-glass`, `grey0-liquid-mercury`, `grey0-matte-ceramic`, `grey0-metallic-foil`, `grey0-risograph-print`, `grey0-soft-jelly`, and `grey0-paper-pbr`. User snippets use `grey0-custom-glsl`.

The existing card material contract maps `uMap`, `uMapTransform`, `uUseMap`, `uTime`, `uOpacity`, `uDim`, `uIntensity`, `uScale`, `uTint`, `uCornerRadius`, `uAspect`, and `uIsBackface` to the same names prefixed with `uGrey0`. Liquid-glass uniforms follow the same rule (`uGlassWidth` becomes `uGrey0GlassWidth`, and likewise for the remaining `uGlass*` values). Shader varyings carry interpolated local UV, view-space normal, and view-space position; they are not world-space lights or world-space positions.

The original card shaders use GLSL ES 1 syntax (`varying`, `texture2D`, and `gl_FragColor`). Grey0 compiles translated GLSL 3 source on WebGL2 and reports compile/link failures as structured results. It does not pass unvalidated user source to a render-loop compile path.

## UVs, lighting, and texture color spaces

- Card surface UVs are normalized `[0, 1]`, bottom-left origin, with image orientation handled once by the asset upload path. `uMapTransform` is applied before sampling. Crystal texture UVs preserve the source image aspect; paper and other material maps use their glTF-provided UV channel and texture transform.
- The authored card shaders use fixed view-space light vectors and synthetic environment responses. Their shading is preserved in the shader; applying Three.js lights a second time would double-light the result.
- `grey0-paper-pbr` uses `MeshStandardMaterial`/PBR inputs and Grey0 scene lighting. Base-color and emissive maps use sRGB; normal, roughness, metalness, and occlusion maps use linear/no-color-space data. glTF metallic-roughness textures keep the glTF channel convention (roughness G, metalness B).
- GLB materials preserve supported base color, alpha mode, metallic-roughness, normal, occlusion, and emissive settings. External texture URLs resolve relative to the model URL through `Grey0AssetManager`; unresolved textures use neutral PBR defaults and add an asset diagnostic.

## Grey0 node capability and fallbacks

`Grey0MaterialBinding.id` identifies the surface and `parameters` contains finite serializable values. Card-only shaders bind to `card` nodes. Standard PBR surfaces may bind to `mesh` nodes. A material/node mismatch resolves to `grey0-paper-pbr` and records the requested kind in the node diagnostics.

| Input feature | Grey0 representation | Fallback |
| --- | --- | --- |
| Ordinary card surface | `grey0-*` card material and normalized UV plane | `grey0-paper-pbr` if the shader kind is unknown |
| Inflated pillow, liquid mercury, soft jelly displacement | Subdivided card geometry with stable UVs and deterministic `timeSec` | If subdivisions are unavailable, use the flat surface shader and report `geometry-displacement` |
| Liquid glass | Card material parameters plus validated Grey0 refraction/depth pass | Use `grey0-frosted-glass` and report `refraction-pass` when transmission is unavailable |
| Crystal centerpiece | `mesh` node with physical material parameters and extruded/slab/faceted geometry | Use a faceted Grey0 crystal slab when the logo contour or requested GLB is unavailable |
| Ribbon card | `mesh` node with `aRim`, `aThread`, and normalized UV attributes | Use a subdivided flat card and report `ribbon-attributes` if the shader contract cannot bind |
| Instanced particles | `particles` node with deterministic instance transforms and one shared geometry/material | Reduce to a bounded visible instance count; never create one draw mesh per particle |
| Kinetic text | `text` node rendered as per-glyph Grey0 planes using the existing character transform outputs | Missing glyph/font geometry becomes a plain text plane and reports `glyph-fallback` |
| GLB animation or unsupported extension | Static transformed scene graph with supported glTF materials | Keep the default pose; report the ignored animation/extension |

## Geometry and scale

Grey0 geometry dimensions are world units. Procedural generators accept Grey0 world units directly. Legacy Studio configuration that is expressed in pixels must be converted at the adapter boundary using the active camera's world-units-per-pixel; raw pixel dimensions must not be interpreted as world units. Ribbon positions remain centered in `[-0.5, 0.5]` and are scaled by the Grey0 node transform. Particle spreads and sizes are likewise converted once before instance matrices are built.

Geometry/material/texture ownership is explicit: `Grey0AssetManager` caches and disposes GLTF scenes and textures; `Grey0GeometryPool` tracks generated geometries and material instances. GLTF clones share the cached scene resources, which the asset manager disposes once; generated geometry is independently owned by the pool. `Grey0Engine.dispose()` must leave no owned GPU resources.
