# Grey0Composer Empirical WebGL2 Notes

## Render Target Formats
- **Color targets (`opaqueTarget`, `refractionTarget`, `compositeTarget`, `postTargetA`, `postTargetB`):**
  - `format`: `THREE.RGBAFormat` (`1023`)
  - `type`: `THREE.HalfFloatType` (`1016`) when `EXT_color_buffer_float` is supported and framebuffer completeness passes; falls back to `THREE.UnsignedByteType` (`1009`) otherwise.
- **Depth attachment (`opaqueTarget.depthTexture`, `compositeTarget.depthTexture`):**
  - `THREE.DepthTexture` with `format = THREE.DepthFormat` (`1026`), `type = THREE.UnsignedIntType` (`1014`), `NearestFilter` min/mag.
  - Confirmed `gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE` across all targets with `gl.getError() === 0`.

## MSAA & DepthTexture Resolve Behavior
- Offscreen `WebGLRenderTarget` instances use `samples: 0` (no FBO multisampling) so `DepthTexture` is directly sampleable in Pass 3 (`liquidGlass`) and Pass 4 (`grey0-depth-of-field` / `grey0-tilt-shift-depth`) without WebGL2 MSAA depth-resolve restrictions.
- `WebGLRenderer` is initialized with `antialias: true` for default framebuffer presentation.

## Premultiplied vs. Straight Alpha (`background.mode === 'transparent'`)
- `WebGLRenderer` is initialized with `alpha: true`.
- When `background.transparent` is `true`, Pass 1 clears `opaqueTarget` with `setClearColor(color, 0)` and skips the fullscreen background shader draw.
- Fullscreen blits use `NoBlending` and `toneMapped: false` so empty pixels preserve `[0, 0, 0, 0]` (`alpha === 0`) while opaque/transmissive geometry retains non-zero alpha (`readPixels` verified `[0, 0, 0, 0]` on empty corners and `alpha === 255` on card geometry).

## Non-Power-of-Two (NPOT) Mipmap Generation
- `refractionTarget` is configured with `generateMipmaps: true` and `minFilter: LinearMipmapLinearFilter`.
- WebGL2 supports NPOT mipmaps natively; verified at `643x361` with `refractionMipmaps: true`, `textureLod(uGrey0RefractionMap, ...)` sampling in `liquidGlass.ts`, `framebufferStatus: 'complete'`, and `glError === 0`.
