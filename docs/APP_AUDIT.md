# Application audit

## Scope and evidence

Functional review of the editor shell, state and persistence wiring, rendering and export paths, shared controls, and desktop/mobile surfaces. Existing automated suites and a production Vite build were run. Studio and Classic were viewed in the local browser. Security testing was outside scope. This is a source-led review, with selective browser inspection. Individual templates, every GPU effect, all browser codecs and every interaction were not manually validated.

## Priority findings

| Priority | Finding and evidence | Reproduction / recommended action |
|---|---|---|
| P1 | Uploaded background, logo and audio disappear after reload. `CanvasPanel.tsx` creates object URLs, while `scenePersist.ts` strips them without storing the bytes. Uploaded 3D models and sun masks are explicitly stripped in `three3dPersist.ts`. | Upload each type, save, reload and inspect. Store blobs under durable asset IDs and restore URLs on hydration. Include them in project dependency tracking. |
| P1 | Studio autosave is owned by `DesktopEditor.tsx`, while mobile mounts `StudioViewport` directly. `MobileEditor.tsx` does not start Studio autosave. | Edit a Studio layer on a viewport at or below 919 px, wait, reload. Move autosave ownership to the shared shell and test both viewport modes. |
| P1 | 3D autosave is tied to the `ThreeStage3D.tsx` renderer effect. Its cleanup cancels the pending timer. `flushProject` ignores the return from `flushThreeD()`. | Change a 3D setting and leave the mode immediately, or force a storage failure before switching projects. Flush pending changes before teardown and propagate save failures distinctly from unchanged state. |
| P1 | External deletion of the active project can leave stale content associated with the next project. `multiTabSync.ts` clears targets, calls `refresh()` (which updates `activeId`), then calls `open(nextId)`. `open` returns early when IDs match. | Open two tabs, delete the active project in one, inspect the other and edit. Atomically hydrate the replacement and rebind targets before publishing the active ID. Add a two-tab regression test. |
| P1 | Asset persistence failures are swallowed. `useSceneStore.ts` calls `idbPut(...).catch(() => {})`, and replacement can delete the old blob before writing the new one. Metadata can still be saved with an empty URL. | Simulate an IndexedDB write failure during upload or replacement, then reload. Commit new bytes before changing references, retain the prior blob on failure and surface an actionable error. |
| P1 | Studio archive export omits embedded media. `StudioExportModal.tsx` calls `downloadGrey0Archive(composition)` with the default empty asset list. Import loads composition and extras without restoring `embeddedAssets`. | Export a composition using uploaded media and import in a fresh browser profile. Embed referenced bytes and restore/remap IDs during import. Test round trips with images and video. |
| P2 | Studio PNG export always renders the active shot at frame zero. The selected scope and current playhead are not used in the PNG branch of `StudioExportModal.tsx`. | Select a later frame or sequence scope and export a PNG. Define the frame-selection behavior explicitly and display it in the dialog. |
| P2 | Uploads replacing demo assets reuse IDs and async writes can complete out of order. `addAssets` and `replaceAssetAt` update UI before persistence completes. | Replace the same slot rapidly and reload. Serialize writes per asset or allocate immutable IDs, and expose pending/failure status. |
| P2 | XY pad input can exceed its displayed range during pointer capture. `XYPadControl.tsx` computes normalized coordinates without clamping. It has no keyboard input path. | Drag outside the pad and inspect values. Clamp to the declared range and provide labeled numeric X/Y inputs and keyboard adjustment. |
| P2 | Slider and segmented controls expose visual state incompletely. `SliderControl.tsx` has a focusable div without slider role/value semantics, and exact-value text is a pointer-only span. `ToggleControl.tsx` and `PillsControl.tsx` omit pressed state. | Navigate with keyboard and a screen reader. Add accessible labels, value metadata, pressed state and keyboard access to exact entry. |
| P2 | Multi-tab updates immediately hydrate the active document in `multiTabSync.ts`, with no conflict UI. Pending local edits can be overwritten by an external update. | Edit the same project in two tabs within the autosave window. Track revisions and dirty state, then offer explicit conflict resolution or recovery copies. |
| P2 | Scene autosave has a 500 ms timer and the shared shell has no final lifecycle flush. Closing or reloading immediately after editing can lose the latest change. | Edit and immediately reload. Flush synchronously on appropriate page lifecycle events and test interrupted saves. |
| P2 | Slider Escape exits exact editing after `onChange` has already applied each valid keystroke. It does not restore the initial value. | Type a new value and press Escape. Define cancel semantics and retain the initial value if Escape should cancel. |
| P2 | Board and Web stores are absent from project persistence and project switching. Their settings can carry across projects in the same session and disappear on reload. These modes are experimental. | Switch projects after changing each mode, then reload. Decide whether these are temporary workspaces or project documents and make the UI and persistence consistent. |

## Additional review areas

### Shell and navigation

`EditorShell.tsx` owns viewport selection, history, scene autosave and URL synchronization. Desktop and mobile have separate editor trees. Test switching across the 919 px breakpoint while editing and exporting. `sectionFromPathname` reads the first path segment, so deployments under a base path need an explicit routing test. The experimental 3D, Web and Boards sections are gated by deployment configuration.

### Classic and timeline

`PreviewStage.tsx` chooses Pixi or Three based on visible tracks and remounts the canvas when the engine changes. It drives the shared clock and redraws paused frames on state changes. Test mixed 2D/3D tracks, rapid engine switching, scrub while paused, loop boundaries and undo after template changes. The reference suite validates template math and catalog resolution, with 5,428 assertions. It does not establish visual parity for every renderer and effect combination.

### Studio

`StudioViewport.tsx` shares canvas dimensions, playback and effects with the scene store. `StudioExportModal.tsx` has separate WebCodecs and MediaRecorder paths. The fallback records in real time, so verify duration and frame pacing under load. Test shot morphs, masks, material changes, cancellation and audio in both paths. Check reduced-motion behavior in Studio independently of Classic.

### Projects and persistence

Project metadata, scene, 3D and Studio data use separate storage keys. Uploaded media uses IndexedDB. Treat the save as a transaction from the user's perspective. `writeProjectScene` ignores a failed index update after writing the scene, and `deleteProject` ignores a failed index write before removing scene data. Propagate failures and retain recoverable snapshots. Test quota exhaustion, interrupted writes, missing blobs, duplication and deletion across tabs.

### Export and media

`ExportDialog.tsx` temporarily changes scene background and capture scale. Verify restoration after cancellation, errors and unmount, and verify output against the preview at the same frame. Test transparent PNG/WebP, video codecs, audio, GIF, looping, unsupported browsers and backgrounded tabs. Studio archive tests should cover portability and missing dependencies.

### Shared primitives and panels

Review all instances of sliders, pills, toggles, XY pads, dropdowns, color pickers, upload controls, dialogs and keyframe buttons using a common accessibility checklist. Verify visible focus, labels, selected values, Escape behavior, focus restoration and touch targets. `useFocusTrap.ts` provides shared modal handling. `ExportDialog.tsx` has a separate implementation that should be checked for hidden focusable elements. Test long labels, narrow panels, zoom and high contrast.

### Rendering, performance and feature coverage

The Vite production build succeeded with a chunk-size warning. The main chunk was approximately 1.25 MB minified and 345 KB gzip in this build. Profile startup, shader compilation, memory and frame times with large assets before choosing split points. The duplicate scanner reported a close Runway pair, `carousel-r05` and `carousel-r17`, with differing easing and tilt. Review visually before changing either preset.

## Important additions

1. **Recoverable project bundles** with versioned manifests, embedded media, missing-file reporting and import validation.
2. **Reliable save lifecycle** with shared autosave ownership, explicit pending/error states, flush on lifecycle transitions, recovery snapshots and cross-tab conflict handling.
3. **Browser flow tests** covering create, edit, upload, reload, switch project, duplicate, undo, export and cancel on desktop and mobile.
4. **Visual regression suite** with representative Pixi, Three and Studio frames, effects and masks, plus preview/export comparisons.
5. **Accessibility acceptance tests** for shared controls, keyboard-only editing, focus handling and reduced motion.
6. **Performance budgets** for startup, memory, frame time and export duration, with representative large projects.

## Verification performed

| Check | Result |
|---|---|
| TypeScript lint | Passed |
| Reference verification | 5,428 / 5,428 passed |
| Keyframe tests | 54 / 54 passed |
| Studio runtime tests | Passed |
| App verification | 28 / 28 passed |
| Preset duplicate scan | Completed, one near-identical spatial pair reported |
| Vite production build | Passed with chunk-size warning |
| Local browser | Studio and Classic visible; navigation between them checked |

Findings marked P1/P2 are source-derived unless noted otherwise. The reproduction steps are proposed checks and have not all been executed. No application code was changed during this audit.

## Phase 4 verification

The browser acceptance suite covers desktop and touch project workflows, Studio PNG download and render cancellation, keyboard controls and modal focus, reduced motion, six renderer snapshots, and a 100-layer performance fixture. Setup and budgets are documented in [tests/browser/README.md](tests/browser/README.md).

Browser acceptance passed 11/11 on Windows Chrome. TypeScript, reference, keyframe, Studio runtime, persistence, editor-control and app checks passed. The production build passed with the existing large-chunk warning. Visual baselines and performance measurements are specific to the tested browser and graphics environment. Full video codec and GPU-memory coverage remain outside this suite.

## Phase 5 — Rendering and performance

The production preview was profiled with `npm run profile:browser` after `npm run build`. The local Chrome runs used software WebGL and reduced motion. Shell timing measures the editor tab becoming visible. Canvas timing measures the first visible canvas, which can precede completed GPU work. Timings varied substantially between runs and do not establish a reliable speedup.

| Measurement | Before | After |
|---|---:|---:|
| Main JavaScript chunk, minified | 1,259,960 B | 771,968 B |
| Total JavaScript, minified | 4,902,306 B | 4,904,714 B |
| Studio initial JavaScript, encoded | 866,628 B | 865,263 B |
| Library initial JavaScript, encoded | 834,429 B | 831,469 B |
| Studio cold shell / canvas | 11,920 / 13,948 ms | 3,069 / 3,223 ms |
| Studio warm shell / canvas | 8,212 / 10,101 ms | 2,602 / 2,644 ms |

Desktop and mobile editors now load separately. The smaller entry chunk has a modest effect on initial bytes because desktop and shared graphics dependencies still load on entry. The export and Three chunks remain large. Total output increased slightly from chunk splitting.

Three post-processing materials now belong to each renderer. Disabled effects and renderer teardown release their materials without affecting another preview or export. `npm run test:render-resources` checks ownership and disposal. The browser resource test repeatedly adds and removes 100 Studio layers and checks that texture and geometry counters stabilize. WebGL counters do not measure all driver allocations.

The shared orbit fixture compares Pixi, Three and Studio at the same dimensions, duration, image and frames. It checks foreground overlap, color difference and motion. The existing visual suite also checks each renderer’s preview against its PNG capture. This is representative coverage and does not establish parity for every effect or 3D material.

One 100-layer Studio run measured 13.7 ms p95 render submission time, 83.3 ms p95 animation-frame interval, 726 ms for three PNG captures and approximately 49 MiB of JavaScript heap. The development-server shell took 25.4 seconds on a cold run. Its startup budget is 60 seconds to accommodate on-demand compilation. Use the production preview profiler for deployment measurements.

The spatial scanner reports `carousel-r05` and `carousel-r17` at distance 0.0079. `npm run test:preset-motion` samples the actual transforms over a loop and measures maximum roll of 0° and 15° respectively. The presets use different easing and spacing, so both remain available. The nearest Ring pair scores 0.026.

## Phase 6 — Automated quality coverage

The browser gate covers desktop and touch project workflows, shared controls, renderer and control screenshots, save failure and recovery, project archive round trips, and PNG export. Persistence unit tests also exercise failed writes, retry, recovery retention and cleanup after failed snapshot indexing.

The [component checklist](tests/coverage/COMPONENTS.md) inventories every component. Its [test mapping](tests/coverage/checklist.ts) currently covers 20 of 106 components and primitives with representative checks. Unmapped components remain visible as open items. Run `npm run check:coverage` to verify the mapping and inventory.

The [quality workflow](.github/workflows/quality.yml) runs checks and a production build on pull requests and pushes to `main`. The [release workflow](.github/workflows/release.yml) runs the same gate for `v*` tags and creates a draft release only after it passes. GitHub branch protection must be configured separately to require the quality checks.

Local browser verification passed 18 tests with one desktop-only skip for the mobile-specific test. Visual baselines use Windows Chrome. Full codec round trips, physical-device touch testing and all component variants remain outside the current coverage.
