# Grey0 Bento Layout Conversion Rules

This document specifies how Bento grid presets and cells map into canonical `Grey0Frame` nodes rendered natively by `Grey0Engine`.

## Grid Packing & World-Space Framing

- **Auto-Placement:** Cells are placed sequentially into a `cols`-wide occupancy grid respecting `colSpan` (clamped to `[1, cols]`) and `rowSpan` (`>= 1`), producing exact non-overlapping `(col, row, colSpan, rowSpan)` rectangles and total `rows`.
- **Canonical World Framing:** With default perspective camera (`position = [0, 0, 5.5]`, `fov = 45 deg`), the visible world frustum at `z = 0` has:
  - `worldHeight = 2 * 5.5 * tan(Math.PI / 8)`
  - `worldWidth = worldHeight * (width / height)`
- **Safe-Zone & Gap Bounds:** A normalized safe-zone padding (`safeMargin`, default `0.08`) and inter-tile `gap` (default `0.04` world units) bound the grid inside `[-worldWidth/2 + margin, +worldWidth/2 - margin]` × `[-worldHeight/2 + margin, +worldHeight/2 - margin]`, guaranteeing zero tile overlap and zero viewport clipping across `16:9`, `1:1`, `4:5`, and `9:16`.

## Tile Content Mapping

| Bento Cell `kind` | Grey0 Representation | Fallback |
| --- | --- | --- |
| `image` / `video` | `card` node with `grey0-optical-card` (or overridden `materialId` such as `grey0-liquid-glass`) and `assetId` | Falls back to `Grey0BrandKit.mediaAssetIds` or procedural placeholder texture |
| `solid` / `gradient` / `component` | `card` node sized to tile bounds (`depth = 0.03`, `radius = cornerRadius`) | Uses `Grey0MaterialBinding` parameters (`tint`, `opacity`) |
| `text` | Backing `card` node (`z = -0.02`) + foreground `text` node (`z = 0.03`) | Uses `Grey0BrandKit.primaryFont` if `fontFamily` is omitted |
| `logo` | Backing `card` node + `text`/emblem `card` node | Uses `Grey0BrandKit.logoAssetId` when available |
