# Grey0 Blueprints Conversion Rules

This document specifies the schema audit and deterministic conversion rules for all 17 declarative JSON blueprint families under `public/presets/templates/` into canonical `Grey0Frame` nodes.

## 1. Complete Inventory of All 17 Blueprint Families

| Family Folder | Layout `type` | Count | Core JSON Fields | Target `Grey0Node` Kinds |
| --- | --- | --- | --- | --- |
| `card-drop` | `stack` | 10 | `layout.{count,gap,falloff}`, `pose.tilt`, `behaviour.direction`, `timing.{hold,transition,loop}`, `content.{aspect,count}` | `card` |
| `carousel-3d` | `ring` | 24 | `layout.{count,radius,tilt}`, `pose`, `behaviour`, `timing`, `params` | `card` |
| `cover-shuffle` | `slots` | 7 | `layout.{count,slots}`, `pose`, `behaviour`, `timing`, `params` | `card` |
| `elevator` | `helix` | 7 | `layout.{count,radius,pitch}`, `pose`, `behaviour`, `timing`, `params` | `card` |
| `feed` | `feed` | 21 | `layout.{count,gap,columns}`, `pose`, `behaviour`, `timing`, `params` | `card` |
| `fold` | `fold` | 10 | `layout.{frames,sides}`, `params.{cardSize,corner,foldOverlap,foldShade}` | `card` |
| `globe` | `globe` | 6 | `layout.{count,radius}`, `pose`, `behaviour`, `timing`, `params` | `card` |
| `image-repeater` | `repeater` | 9 | `layout.{count,gap,rows,cols}`, `pose`, `behaviour`, `timing`, `params` | `card` |
| `orbital-ring` | `ring` | 15 | `layout.{count,radius,orbit}`, `pose`, `behaviour`, `timing`, `params` | `card` |
| `parallax` | `parallax` | 8 | `layout.{count,depth}`, `pose`, `behaviour`, `timing`, `params` | `card` |
| `physics` | `physics` | 10 | `layout.{count,gravity,bounce}`, `behaviour`, `timing`, `params` | `card` |
| `portal` | `portal` | 12 | `layout.{count,depth,radius}`, `pose`, `behaviour`, `timing`, `params` | `card` |
| `ribbon` | `ribbon` | 8 | `layout.{count,twist,span}`, `pose`, `behaviour`, `timing`, `params` | `card` / `mesh` |
| `rotary` | `rotary` | 10 | `layout.{count,radius,angle}`, `pose`, `behaviour`, `timing`, `params` | `card` |
| `slider` | `slider` | 14 | `layout.{count,gap}`, `pose`, `behaviour`, `timing`, `params` | `card` |
| `spool` | `spool` | 4 | `layout.{count,radius}`, `pose`, `behaviour`, `timing`, `params` | `card` |
| `universe` | `quint-composition` | 9 | `defs.universe`, `brand`, `bg`, `grad`, `shadow`, `effects`, `texts`, `textsOn`, `images` | `card`, `text` |

## 2. Coordinate, Camera, Timing & Physics Conversion

- **Coordinates:** Blueprint pixel/layout units are normalized into canonical right-handed Y-up Grey0 world space (`1.0` unit = standard card height, `+Z` toward camera).
- **Camera:** Default perspective FOV is `45 deg` (`Math.PI / 4` rad) at `[0, 0, 5.5]` looking at `[0, 0, 0]`, adjusted by `pose.tilt` (`x`, `y`, `z` degrees) converted via `Euler(..., 'XYZ')` -> `Quaternion`.
- **Timing & Seamless Loops:** `durationSec` derives from `(timing.hold + timing.transition) * count` (default `6.0s` if omitted). `loopProgress = ((timeSec % durationSec) + durationSec) % durationSec / durationSec` in `[0, 1)`.
- **Physics (`physics` family):** Uses deterministic closed-form parabolic/harmonic bounce trajectories seeded by card index and `loopProgress` so `renderAt(t)` is repeatable with zero wall-clock state.

## 3. Unsupported-Field Fallbacks

- **`universe` `pills`, `shapes`, `logos`:** Preserved in blueprint metadata; when no vector/SVG node is active, `texts` emit `text` nodes and `defs.universe` emits orbital `card` nodes while recording any omitted overlays in `frame.diagnostics`.
- **Unrecognized `layout.type`:** Falls back to a centered `stack` layout and records `Unsupported blueprint layout: <type>` in `frame.diagnostics`.
- **Missing external media URLs:** Cards fall back to `Grey0BrandKit.mediaAssetIds` or `Grey0AssetManager`'s procedural placeholder texture.
