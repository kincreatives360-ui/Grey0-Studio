# Component and primitive coverage

The executable inventory lives in [checklist.ts](checklist.ts). The [complete component list](COMPONENTS.md) identifies unmapped components. Run `npm run check:coverage` to verify source and test references and detect a stale list. TypeScript requires an entry for every control type, and the check rejects new files in `src/components/controls` without an entry. Regenerate the list with `npm run check:coverage -- --write` after changing the mapping.

| Area | Automated checks |
|---|---|
| Slider and XY pad | Keyboard adjustment, exact value editing, focus restoration |
| Toggle, pills and direction | Selection and emitted values |
| Select and dropdown | Open, Escape, focus restoration and option selection |
| Color and text | Hex/text edits and picker opening |
| Upload | File selection and archive media round trip |
| Custom camera | Toggle and reset control visibility |
| Panels and Studio viewport | Desktop/mobile project workflows and rendering snapshots |
| Projects and save status | Failed autosave, retry, snapshot restore and archive import |
| Export dialog | PNG download, queue cancellation and modal keyboard behavior |
| Keyframes | Interpolation unit checks and keyboard control coverage |

The checklist records representative checks for each shared component. It does not imply exhaustive coverage of every variant. Remaining gaps include color gradient editing, touch gestures on physical devices, full video codec round trips, and platform-specific rendering differences.

The quality workflow runs on pull requests and pushes to `main`. Version tags run the same checks before creating a draft release with the production build. Windows Chrome is used for visual baselines. Configure the `Quality gate` checks as required branch checks in GitHub to enforce them before merging.
