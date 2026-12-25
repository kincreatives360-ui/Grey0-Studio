# Grey0 Volumetric `.sdf` Conversion Rules

This contract defines how Surface's `.sdf` volumetric assets, bump maps, and preset JSON files map into `Grey0AssetManager`, `volumetricHolo.ts`, and `Grey0MaterialBinding`.

## Binary `.sdf` Format & `THREE.Data3DTexture`

- **Transport:** All 7 `.sdf` files under `public/assets/volumes/` (`chip`, `eagle`, `emblem`, `falcon`, `globe`, `skull`, `wolf`) are gzip-compressed (`0x1F 0x8B`). Decompressed via `DecompressionStream('gzip')` in browser contexts.
- **Header (64 bytes, little-endian):**
  - `0..3`: ASCII magic `"HSDF"`
  - `4..7`: `uint32` version (`1`)
  - `8..19`: `uint32[3]` voxel dimensions `(nx, ny, nz)`
  - `20..31`: `float32[3]` local-space origin `(minX, minY, minZ)`
  - `32..35`: `float32` voxel spacing (`voxelSize`)
- **Voxel Payload (`64..end`):** `nx * ny * nz` IEEE-754 `float16` (`Uint16Array`) signed distance values.
- **GPU Texture:** Uploaded directly to WebGL2 as `THREE.Data3DTexture(voxels, nx, ny, nz)` with `format = THREE.RedFormat`, `type = THREE.HalfFloatType`, `minFilter = THREE.LinearFilter`, `magFilter = THREE.LinearFilter`, `wrapS/T/R = THREE.ClampToEdgeWrapping`.

## Object-Space Raymarch & Bump Perturbation

- **Raymarch Bounds:** Fragment shader transforms camera position (`cameraPosition`) and local vertex position (`vLocalPos`) into normalized `[0, 1]^3` texture coordinates within the object's local bounding box, marching up to 48 steps through `sampler3D uGrey0Volume`.
- **Bump Perturbation:** `uGrey0BumpMap` (`sampler2D`) is sampled at `vUv * uGrey0BumpTiling` and finite-difference gradients perturb the surface/view normal by `uGrey0BumpStrength` before computing Fresnel and spectral dispersion.
- **Depth Occlusion:** Volumetric materials are opaque/depth-writing (`depthTest: true`, `depthWrite: true`) inside Pass 2 (`opaqueTarget`) so standard cards, `.glb` meshes, and volumetric cards occlude one another cleanly in the shared `DepthTexture`.

## Material IDs & Preset Mapping

| Mode | Grey0 Material ID | Preset `material` field |
| --- | --- | --- |
| Prism | `grey0-volumetric-prism` | `"prism"` |
| Nebula | `grey0-volumetric-nebula` | `"nebula"` |
| Sparkle | `grey0-volumetric-sparkle` | `"sparkle"` |
| Shatter | `grey0-volumetric-shatter` | `"shatter"` |
| Volume | `grey0-volumetric-volume` | `"volume"` |
| Vortex | `grey0-volumetric-vortex` | `"vortex"` |
| Emboss | `grey0-volumetric-emboss` | `"emboss"` |

Preset JSON fields (`bump.strength`, `bump.tiling`, `prism.pitch`, `prism.nc`, `card.embossPitch`, etc.) map into `Grey0MaterialBinding.parameters`. Missing `.sdf` or bump textures fall back gracefully to procedural analytic SDF / flat normal shading without throwing WebGL errors.
