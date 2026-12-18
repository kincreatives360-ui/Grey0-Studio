# Browser acceptance checks

Run `npm run test:e2e` with desktop Chrome installed. The suite starts its own Vite server on port 3101 and uses isolated browser contexts. It leaves the editor on port 3000 untouched. Set `PW_CHANNEL=chromium` to use Playwright's bundled Chromium after installing it with `npx playwright install chromium`.

The workflow suite covers project creation, layer editing, undo/redo, upload and reload, duplication, switching, and export dialogs on desktop and touch layouts. Desktop checks also cover PNG download and closing a running video render, keyboard controls, modal focus, and reduced motion.

`npm run test:visual` compares two frames each from Pixi, Three, and Studio against screenshots. The Studio fixture includes a shape mask and keyframes, and all fixtures use a vignette. Decoded PNG output is compared with the preview. Baselines were generated with Windows Chrome and software rendering. Review screenshot differences on other operating systems or GPU configurations before updating their platform-specific baselines with `npm run test:visual:update`.

`npm run test:performance` measures editor startup, JavaScript render submission, animation-frame pacing, three PNG captures, and Chrome's JS heap for a 100-layer Studio scene. The default budgets are 60000 ms cold development startup, 200 ms p95 submission, 500 ms p95 animation-frame interval, 10000 ms PNG capture, and 512 MiB JS heap. Override them with `QA_STARTUP_MS`, `QA_FRAME_MS`, `QA_RAF_MS`, `QA_EXPORT_MS`, and `QA_HEAP_MB`. Results are attached to the HTML report. JS heap excludes GPU memory and PNG capture timing does not measure full video encoding.

`npm run verify:all` runs the full local quality gate. The [coverage checklist](../coverage/README.md) maps shared controls to tests. Browser tests also exercise save failure and recovery, project archive round trips, and shared control interactions and appearance.

Set `PW_TRACE=1` to retain traces and screenshots on failure. The HTML report is available through `npx playwright show-report`. Browser binaries and graphics drivers can affect visual and timing results.
