# Canvas First, Contextual Editor

Written against: unavailable (the workspace is not a Git checkout)

## Evidence chain

- Surface: Desktop editor `/` and `/library`, the responsive mobile editor, and the 2D editing workflow. The 3D, Web, and Board routes are included as conditional surfaces; their navigation is currently experimental and gated.
- Problem: The desktop editor starts with the library, inspector, and compact timeline open. The library displays roughly 40 template families. The inspector remembers its last global tab, which can show Media with no assets to edit. The empty asset state still represents every template slot. The first-run library tour expands panels. Secondary controls also remain prominent in the timeline, text editor, and specialized workspaces.
- Design evidence: User direction in this chat: make the canvas the main point of attraction and show only controls needed for the current task. The live `/` snapshot showed Library, Media & Text, and transport controls together; Media was selected with 0/18 assets. Source also shows existing contextual patterns: `ScenePanel` switches to heading or adjustment controls for the selected track, advanced template controls can be collapsed, `CanvasPanel` opens Background, Logo, and Audio based on current content, and the mobile panel starts closed.
- Owner: `src/components/EditorShell.tsx`, `src/components/DesktopEditor.tsx`, and their existing panel owners.
- Scope and affected surfaces: Desktop 2D shell, template library, inspector, media/card adjustment, headings and captions, effects, canvas settings, timeline, Projects, Export, mobile editor, and the gated 3D/Web/Board modes.
- Uncertainty: The live app was available for the default desktop route. Gated 3D, Web, and Board modes were inspected through their connected source paths, not enabled in the live app. Confirm them with the experiment flag during implementation review.

## Design decision

Use a canvas-first workspace with three levels of disclosure: essential workspace actions, controls for the current selection or task, and advanced settings available on request. Keep the canvas visible while panels open as drawers or contextual inspectors. Preserve specialist features and existing visual identity; reduce how many controls compete for attention at once.

## Reuse

- `DockedPanel` collapse behavior and edge expand tabs for on-demand desktop panels.
- Existing `Focus` state in `DesktopEditor` as the starting point for the default layout.
- `CollapsibleSection` for advanced and state-dependent groups.
- Existing selection-aware branches in `ScenePanel` and the selected-card condition in `AdjustMediaPanel`.
- Existing template search, favorites, and family accordions in `TemplatesCard`.
- Existing closed-by-default mobile sheet in `MobileEditor` and `useUIStore`.
- Exemplar: `src/components/ScenePanel.tsx` for selection-aware editing; `src/components/MobileEditor.tsx` for a canvas-first starting state.

## Changes

1. `src/components/DesktopEditor.tsx`, `src/components/DockedPanel.tsx`, `src/components/AppTour.tsx`
   - Change: Make the initial desktop state canvas-focused: keep the slim navigation rail, close Library and Inspector, and keep the detailed timeline closed. Preserve the compact play/pause and scrub controls, but reduce them to playback essentials. Open Library from an Add/Library action, open Inspector when an object is selected, and open the detailed timeline from Keyframes. Move Reset, Copy PNG, safe-area guides, fullscreen, and other infrequent actions into a compact overflow menu. Apply this as a one-time layout default so existing pre-upgrade panel preferences do not defeat the requested default; retain user choices after that migration.
   - Change: Replace the automatic first-run tour with an optional Quick Tour entry in Help. Starting the tour may open the panels it teaches; dismissing it returns the user to the prior layout.
   - Preserve: Existing panel resize, collapse, edge expand, Focus/restore, fullscreen, and project navigation behavior. Keep the rail available so users can still reach Projects and Library.
   - Verify: A fresh or migrated desktop session opens with the canvas dominant; each panel can be opened and closed without losing the current scene or selection; dismissing Quick Tour restores the prior workspace.

2. `src/components/DesktopEditor.tsx`, `src/components/ScenePanel.tsx`, `src/components/AdjustMediaPanel.tsx`, `src/components/AssetsPanel.tsx`, `src/components/HeadingInspector.tsx`, `src/components/HeadingPanel.tsx`, `src/components/CanvasPanel.tsx`, `src/components/EffectsPanel.tsx`
   - Change: Make Inspector content follow the selected object instead of restoring a global last-used tab. With no selection, show a small Scene summary and explicit actions such as Add Media, Add Heading, or Canvas Settings. Selecting a motion layer shows its primary motion controls; selecting a card shows card controls; selecting a heading shows text controls. Keep advanced typography, kinetic animation, blend, transform, timing, and effect parameters in collapsed groups until opened.
   - Change: Move selected-card editing into the contextual Inspector so its controls do not cover the canvas. For an empty media state, show one drop/import action and remove the repeated empty slot rows. After import, show the populated asset list; keep per-card editing available on selection. Show Heading and Captions sections when those features are present or when the user requests Add Text/Captions.
   - Change: Keep the existing state-sensitive Canvas behavior: expose Background controls when the user opens Canvas Settings, and expand Logo/Audio controls when those assets are present. Keep effect controls under an explicit Effects action; show controls for active effects, with less-used parameters collapsed.
   - Preserve: The existing scene-level advanced disclosure, per-card values, text and caption capabilities, effects/look presets, and canvas settings. Do not remove or reset stored values when a section is hidden.
   - Verify: No-selection, card-selected, heading-selected, motion-layer-selected, and adjustment-layer-selected states each show the matching controls. Changing selection updates Inspector context. Hiding and reopening a section preserves its values. The canvas remains visible while editing.

3. `src/components/TemplatesCard.tsx`, `src/components/Timeline.tsx`, `src/components/MobileEditor.tsx`, `src/components/ProjectsPanel.tsx`, `src/components/ExportDialog.tsx`, `src/components/Effects3DPanel.tsx`, `src/components/Effect3DControls.tsx`, `src/components/ModelColors.tsx`, `src/components/WebSelectionPanel.tsx`, `src/components/WebScenePanel.tsx`, `src/components/BoardPanel.tsx`
   - Change: Apply the same disclosure rule to secondary surfaces:
     - **Library:** Open to search and favorites first; reveal template families on request and templates after selecting a family or searching.
     - **Timeline:** Keep compact playback available. Put track lanes, keyframe clipboard, split/add-layer actions, beat snapping, lane density, and time-format controls in the expanded timeline. Keep detailed timeline closed by default.
     - **Mobile:** Preserve the closed-by-default canvas sheet and transport. Make Adjust show controls for the current selection; separate Motion and Effects within that sheet so both full panels are not stacked together. Move theme and desktop-only information into the project/help menu.
     - **Projects:** Keep Projects as a separate launcher. Keep New Project prominent and place rename, duplicate, and delete under a row overflow action on touch layouts (desktop hover behavior may remain).
     - **Export:** Keep Export as an explicit action. Start with a sensible output choice and preview; show only settings supported by the selected format, and put infrequent codec, loop, scale, and alpha choices under More. Preserve progress, compatibility messages, and demo-asset confirmation.
     - **3D (gated):** Keep the effect picker available on request. Show controls for the chosen effect; show Model Colors only after a model is loaded, and keep model-only settings out of the empty state.
     - **Web (gated):** Keep selection controls tied to selected DOM elements. Reveal hover timing only when hover behavior is enabled; keep scene timing/easing in scene settings.
     - **Board (gated):** Keep arrangement controls available for the board task; show trigger/timing controls only when motion is enabled; move JSON import/export into Project Actions/More instead of a default-open settings group.
   - Preserve: Existing routes, feature gates, keyboard shortcuts, export output formats, project operations, and all advanced controls. Gated modes remain gated; this plan does not change their availability.
   - Verify: Each optional section appears only after its triggering selection or action; closing it leaves the canvas and document state unchanged. Check empty and populated Projects, media, model, Web selection, and Board motion states.

## Scope

- Inherit: Shared editor shell, panel behavior, and selection-driven controls receive the canvas-first disclosure model.
- Verify: Desktop 2D, Projects, mobile portrait and landscape, compact/expanded timeline, image/video export, and experimental 3D/Web/Board routes when the experiment flag is enabled.
- Exclude: Removing features, changing animation/rendering behavior, redesigning the visual identity, changing project persistence, re-enabling gated modes, or changing the media/template library content.

## Validation

- Product: Complete a simple task without opening a panel (play preview); add a template; import media and edit one card; add/edit a heading; apply an effect; adjust canvas background; open the timeline and edit a keyframe; export a still and a video.
- Interface: Review at 1440×900 and 1024×768 desktop sizes; 390×844 mobile portrait and a short landscape viewport. Check no selection, each selection type, empty/populated media, no/active effects, no/loaded 3D model, no/active Web selection, and Board motion off/on.
- System: Confirm panel state changes do not unmount/reset renderers, selection, playback, or scene values. Confirm only one contextual Inspector state is active and existing `DockedPanel`, `CollapsibleSection`, and mobile sheet patterns are reused.
- Repository: `npm run lint` → TypeScript passes; `npm run verify` → existing unit, duplicate-preset, and export-source checks pass; `npm run build` → production bundle succeeds.

## Stop conditions

- Stop if selection state cannot distinguish the active object from the active motion track without changing scene semantics; resolve ownership before moving controls.
- Stop if a one-time layout migration would overwrite a user-saved workspace preference without a reversible migration path.
- Stop if a gated mode cannot be validated with the experiment flag; keep its implementation changes isolated until it can be reviewed.

## Design documentation

- After acceptance and validation: None requested. No current governing design document was found.
