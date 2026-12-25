# Grey0 Choreography Conversion Rules

This contract defines how the current Align frame evaluator maps to the Grey0 intermediate representation. It is the boundary for the Milestone 2 port. Template math stays pure and emits data; asset lookup and rendering stay in Grey0Engine.

## World, frame, and camera

- Grey0 uses a right-handed world: `+X` is screen-right, `+Y` is screen-up, and `+Z` points toward the camera. Card faces lie in local `XY`; positive depth moves toward the camera.
- One Grey0 world unit is one source choreography unit. The source template's `cardH` is the card height in those units (default `0.8`); card width is `cardH * template.aspect`, unless a pose overrides `w`, `h`, or `aspect`. No pixel-to-world conversion is performed in the generator.
- Output `width / height` is the viewport aspect. `template.frame` is the design aspect used by layout and view-extents math; it does not replace the viewport aspect.
- The source camera FOV is vertical and stored in radians in a frame. Its degree value is `min(110, (template.fov || 30) * (style.camera.fov || 30) / 30)`, converted to radians. The default source camera distance is `1 / tan(fov / 2)` from the target; a template camera may replace eye and target.
- Zoom multiplies the eye-to-target vector. Orbit and tilt values are degrees. Drift adds a sinusoidal orbit and tilt from the normalized phase. The evaluator returns camera eye, target, FOV, and aspect; the renderer builds the projection and view matrices.
- Source pose matrices are 4×4, column-major. They are decomposed into Grey0 translation, quaternion, and scale. Pose Euler inputs are radians and convert with `Quaternion.setFromEuler(Euler(rx, ry, rz, 'XYZ'))`, matching the source `T * Rx * Ry * Rz * S` composition. Explicit matrix poses take precedence over scalar pose fields.

## Time and deterministic evaluation

- Input is absolute `timeSec`; the evaluator derives a positive, finite clip duration from the template and animation settings.
- Base loop progress is `((timeSec * playbackRate) % loopDuration + loopDuration) % loopDuration / loopDuration`, so it is in `[0, 1)`. Negative times wrap forward. Non-finite time falls back to zero.
- Template speed multiplies playback before `animationPhaseAt`. Alternate, direction, step, cycle, and deterministic random modes are then applied in the source order. Per-card phase may differ for cycle/random motion, while the frame-level `loopProgress` remains the wrapped base phase.
- Every random choice is seeded from the Grey0 project seed and card index. Evaluation has no wall-clock reads and repeated `(project, viewport, timeSec)` inputs must produce identical frames.

## Node conversion and fallbacks

| Source value | Grey0 conversion | Unsupported behavior |
| --- | --- | --- |
| Card pose `x/y/z`, `rx/ry/rz`, `s`, or `m` | `Grey0Node.transform.position`, `.rotation`, `.scale`; a matrix is decomposed once | Invalid/non-finite components use identity transform and add a frame diagnostic |
| `o`, brightness, tint, back color, radius, border, glare | `Grey0Node.opacity` and `optical-card` material parameters, clamped to supported ranges | Missing values use the Grey0 optical-card defaults |
| `img` media index / face reference | Stable Grey0 asset ID from the matching input media slot | Missing or out-of-range media uses the Grey0 placeholder texture |
| `w`, `h`, `aspect`, `thick`, `zBias` | Card geometry dimensions, depth, and depth offset in world units | Invalid sizes use template dimensions; negative thickness becomes zero |
| `bend`, `bendY`, `crumple`, `crSeed`, `cloth`, `flutter`, `weave`, `fabricSheen` | Preserved as node deformation metadata only when the node kind supports it | A `card` remains flat; record an unsupported-feature diagnostic. Conversion does not silently claim deformation was rendered |
| `glassW`, `glassR`, `glassD` | Liquid-glass material parameters when the material binding is supported | Unsupported node/material combinations fall back to `optical-card` and record the ignored parameters |
| Background mode, colors, phase, cycles, scale, angle, amount, transparency | `Grey0Background` data passed to the background shader | Unrecognized modes use the first supplied color; missing colors use the configured Grey0 background |
| Shadow descriptor | Grey0 contact-shadow input with alpha, softness, offset, and color | Disabled or invalid values produce no contact shadow |
| Flare descriptor | `Grey0Frame.flare` input for the optical flare pass | If required texture levels/media are absent, skip flare and emit a diagnostic |
| Post descriptor | Grey0 optical-pass parameters | Unsupported labels and external label textures are omitted; unsupported post controls retain their neutral values |

The current Grey0 capability matrix is authoritative: deformation is not added to `card` nodes in this milestone; mesh and deformable-sheet support is deferred. The generator may preserve metadata for later modifiers, but it must not mark an unsupported feature as rendered.

## Shader boundary

- Shader inputs are renamed to Grey0 uniform names and use Grey0-prefixed shader/material IDs. Shader parameters are derived from `Grey0Frame`; shaders never read project stores or legacy state.
- Background, opaque card/side/shadow, flare, and optical post work run in the existing Grey0Composer. Liquid glass samples the Milestone 1B refraction color target and depth texture only in its validated transmission pass.
- Existing source texture arrays, blur pyramids, label atlases, and media objects are not generator outputs. They resolve through Grey0AssetManager or fall back as described above.
- The port must preserve transparent alpha through the final pass. A shader that cannot preserve alpha uses the opaque fallback only when the project explicitly requests an opaque background.
