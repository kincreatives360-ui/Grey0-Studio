import { spawn } from 'node:child_process';
import { chromium } from '@playwright/test';
import { readdir, stat } from 'node:fs/promises';
import path from 'node:path';

// Profile the built app on a private preview server. The editor on port 3000 is untouched.
const port = 3102;
const server = spawn(process.execPath, ['node_modules/vite/bin/vite.js', 'preview', '--host', '127.0.0.1', '--port', String(port), '--strictPort'], { stdio: 'pipe' });
let serverError = '';
server.stderr.on('data', (chunk) => { serverError += chunk; });
const url = `http://127.0.0.1:${port}`;
async function waitForServer() {
  for (let i = 0; i < 100; i++) {
    if (server.exitCode !== null) throw new Error(`Preview server stopped: ${serverError}`);
    try { if ((await fetch(url)).ok) return; } catch { /* starting */ }
    await new Promise((resolve) => setTimeout(resolve, 200));
  }
  throw new Error('Preview server did not start. Build the app first.');
}
async function bundleSizes() {
  const dir = path.resolve('dist/assets');
  const files = (await readdir(dir)).filter((name) => name.endsWith('.js'));
  const sizes = await Promise.all(files.map(async (name) => ({ name, bytes: (await stat(path.join(dir, name))).size })));
  return { totalJsBytes: sizes.reduce((sum, f) => sum + f.bytes, 0), largest: sizes.sort((a, b) => b.bytes - a.bytes).slice(0, 8) };
}
try {
  await waitForServer();
  const browser = await chromium.launch({ channel: process.env.PW_CHANNEL === 'chromium' ? undefined : (process.env.PW_CHANNEL || 'chrome'), args: ['--use-angle=swiftshader'] });
  try {
    const context = await browser.newContext({ viewport: { width: 1280, height: 800 }, reducedMotion: 'reduce' });
    const page = await context.newPage();
    const runs = [];
    for (const route of ['/studio', '/studio', '/library']) {
      const start = Date.now();
      await page.goto(url + route, { waitUntil: 'domcontentloaded' });
      await page.getByRole('tab', { name: route === '/studio' ? 'Studio' : 'Classic' }).waitFor();
      const shellMs = Date.now() - start;
      await page.locator('canvas').first().waitFor({ state: 'visible' });
      const canvasMs = Date.now() - start;
      const resources = await page.evaluate(() => performance.getEntriesByType('resource')
        .filter((r) => r.name.endsWith('.js'))
        .map((r) => ({ bytes: (r as PerformanceResourceTiming).encodedBodySize, transfer: (r as PerformanceResourceTiming).transferSize })));
      runs.push({ route, shellMs, canvasMs, jsRequests: resources.length, jsEncodedBytes: resources.reduce((n, r) => n + r.bytes, 0), jsTransferredBytes: resources.reduce((n, r) => n + r.transfer, 0) });
    }
    console.log(JSON.stringify({ environment: 'production preview, Chrome, reduced motion, software WebGL', runs, bundles: await bundleSizes() }, null, 2));
    await context.close();
  } finally { await browser.close(); }
} finally { server.kill(); }
