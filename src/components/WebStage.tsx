'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import * as React from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { useWebStore } from '@/store/useWebStore';
import { useSceneStore } from '@/store/useSceneStore';
import type { CompileResult } from '@/lib/webCompile';
import { sanitizeHtml } from '@/lib/sanitizeHtml';
import { selectorFor, resolveSelector } from '@/lib/domSelector';
import { getTemplate } from '@/templates';
import { resolveEasing } from '@/lib/easing';
import { poseFor, applyPose, clearPose } from '@/lib/webPose';
import SafeZoneOverlay from './SafeZoneOverlay';

// ============================================================
//  WEB MODE STAGE (SPIKE)
//  Renders the user's pasted source inside an iframe and lets them click
//  elements to mark them as motion layers.
//
//  The iframe exists for CSS isolation: the user's stylesheet must not leak
//  into the studio chrome, and the studio's tokens must not leak into their
//  component.
//
//  SECURITY: The iframe is sandboxed with `allow-scripts allow-same-origin` to
//  restrict plugins, forms, popups, and top-navigation while keeping same-origin
//  for React rendering. A CSP header further restricts script/style sources.
//  For full isolation (opaque origin), the architecture would need to move to
//  `sandbox="allow-scripts"` with postMessage-based component bridging.
// ============================================================

// The frame is a viewport, not a scrollable document: a template posing from
// the centre throws layers well outside the box (Runway sends a card to
// x ≈ ±500), and a document would answer that with scrollbars and a shifting
// origin. Clipping at the edge is what the 2D canvas does too.
const FRAME_CSS = `
  html, body { margin: 0; background: transparent; overflow: hidden; }
  [data-web-hover] { outline: 1px dashed rgba(0,229,255,0.55); outline-offset: 2px; cursor: pointer; }
  [data-web-sel]   { outline: 2px solid #00e5ff; outline-offset: 2px; }
`;

// CSP for the iframe: restrict scripts/styles to self and inline (for React rendering)
// Note: 'unsafe-inline' is required for React's inline styles and the Tailwind JIT
const IFRAME_CSP = `
  default-src 'self';
  script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval';
  style-src 'self' 'unsafe-inline';
  img-src 'self' data: blob:;
  font-src 'self' data:;
  connect-src 'self';
  base-uri 'self';
  form-action 'none';
  object-src 'none';
`.trim().replace(/\s+/g, ' ');

export default function WebStage() {
  const source = useWebStore((s) => s.source);
  const css = useWebStore((s) => s.css);
  const layoutMode = useWebStore((s) => s.layoutMode);
  const selected = useWebStore((s) => s.selected);
  const canvas = useWebStore((s) => s.canvas);
  const setMeasured = useWebStore((s) => s.setMeasured);
  const toggleSelected = useWebStore((s) => s.toggleSelected);
  const setCompileError = useWebStore((s) => s.setCompileError);

  const frameRef = useRef<HTMLIFrameElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const [frameEl, setFrameEl] = useState<HTMLIFrameElement | null>(null);
  const [stageEl, setStageEl] = useState<HTMLDivElement | null>(null);
  const rootRef = useRef<Root | null>(null);
  const mountRef = useRef<HTMLElement | null>(null);
  const [frameReady, setFrameReady] = useState(false);
  const [stageSize, setStageSize] = useState<{ w: number; h: number } | null>(null);
  // 'fit' scales the component down to the stage; a number is an explicit zoom.
  const [zoom, setZoom] = useState<'fit' | number>('fit');
  // The frame is sized by what the user's source actually renders — their root
  // carries its own width (a pasted component is typically a fixed px box).
  // null until first measured; the frame fills the stage until then, which is
  // also the measuring width for fluid content.
  const [contentSize, setContentSize] = useState<{ w: number; h: number } | null>(null);
  const [measuring, setMeasuring] = useState(true);
  // The pose loop is started once and reads this live; it must not be torn
  // down and rebuilt on every measure.
  const measuringRef = useRef(true);
  measuringRef.current = measuring;

  // ---- compile lazily so Sucrase stays out of the main editor bundle ----
  const [compiled, setCompiled] = useState<CompileResult>({ ok: true, kind: 'html', html: '' });
  useEffect(() => {
    let cancelled = false;
    import('@/lib/webCompile').then(({ compileSource }) => {
      if (!cancelled) setCompiled(compileSource(source, React));
    });
    return () => { cancelled = true; };
  }, [source]);

  // ---- the canvas ----
  // An explicit W×H wins over the measured one. It is the motion frame, the
  // preview viewport and the exported box, all the same number: the template
  // reads it as ctx.width/height, and the frame crops to it.
  const box = canvas ?? contentSize;
  const sized = !!box && (!!canvas || !measuring);

  // ---- zoom factor ----
  // Scale to fit, never up: a 1440-wide page shrinks into the stage, a small
  // component keeps its real size rather than being blown up.
  // stageSize is the border box; .web-stage's 16px inset is what the frame
  // measured against, so the usable area is that inset removed.
  const PAD = 32;
  const fitScale =
    box && stageSize
      ? Math.max(
          0.02, // a pathological component must never scale to nothing
          Math.min(1, (stageSize.w - PAD) / box.w, (stageSize.h - PAD) / box.h),
        )
      : 1;
  const scale = zoom === 'fit' ? fitScale : zoom;

  useEffect(() => {
    setCompileError(compiled.ok ? null : (compiled as any).error);
  }, [compiled, setCompileError]);

  // ---- build the iframe document once ----
  useEffect(() => {
    const frame = frameRef.current;
    if (!frame) return;
    const doc = frame.contentDocument;
    if (!doc) return;

    // Apply sandbox for security: restricts plugins, forms, popups, top-navigation
    // while keeping same-origin for React rendering
    frame.sandbox.add('allow-scripts');
    frame.sandbox.add('allow-same-origin');

    doc.open();
    doc.write(`<!doctype html><html><head><meta http-equiv="Content-Security-Policy" content="${IFRAME_CSP}"></head><body><div id="mount"></div></body></html>`);
    doc.close();

    const style = doc.createElement('style');
    style.id = 'web-frame-css';
    style.textContent = FRAME_CSS;
    doc.head.appendChild(style);

    const userStyle = doc.createElement('style');
    userStyle.id = 'web-user-css';
    doc.head.appendChild(userStyle);

    mountRef.current = doc.getElementById('mount');
    if (mountRef.current) rootRef.current = createRoot(mountRef.current);
    setFrameReady(true);

    return () => {
      // Unmount async — React forbids unmounting a root while rendering.
      const root = rootRef.current;
      rootRef.current = null;
      if (root) setTimeout(() => root.unmount(), 0);
    };
  }, []);

  // ---- user CSS ----
  useEffect(() => {
    const doc = frameRef.current?.contentDocument;
    if (!doc) return;
    const el = doc.getElementById('web-user-css');
    if (el) el.textContent = css;
  }, [css, frameReady]);

  // ---- Tailwind (bundled, no CDN) ----
  // The main app's Tailwind CSS is already bundled. We inject the relevant
  // utility classes and CSS variables into the iframe so user components
  // can use Tailwind classes without external dependencies.
  useEffect(() => {
    const doc = frameRef.current?.contentDocument;
    if (!doc || !frameReady) return;

    // Clone CSS custom properties from main document
    const rootStyle = getComputedStyle(document.documentElement);
    const cssVars: string[] = [];
    for (let i = 0; i < rootStyle.length; i++) {
      const name = rootStyle[i];
      if (name.startsWith('--')) {
        cssVars.push(`${name}: ${rootStyle.getPropertyValue(name)};`);
      }
    }
    if (cssVars.length > 0) {
      const varStyle = doc.createElement('style');
      varStyle.id = 'web-tailwind-vars';
      varStyle.textContent = `:root { ${cssVars.join(' ')} }`;
      doc.head.appendChild(varStyle);
    }

    // Inject a minimal set of Tailwind-like utilities that the main app uses
    // This avoids the CDN dependency while providing common utilities
    const utilityStyle = doc.createElement('style');
    utilityStyle.id = 'web-tailwind-utils';
    utilityStyle.textContent = `
      /* Minimal Tailwind-like utilities for web mode */
      .flex { display: flex; } .inline-flex { display: inline-flex; }
      .grid { display: grid; } .block { display: block; } .inline-block { display: inline-block; }
      .hidden { display: none; } .absolute { position: absolute; } .relative { position: relative; }
      .fixed { position: fixed; } .sticky { position: sticky; }
      .inset-0 { inset: 0; } .inset-x-0 { left: 0; right: 0; } .inset-y-0 { top: 0; bottom: 0; }
      .top-0 { top: 0; } .right-0 { right: 0; } .bottom-0 { bottom: 0; } .left-0 { left: 0; }
      .z-10 { z-index: 10; } .z-20 { z-index: 20; } .z-50 { z-index: 50; }
      .flex-1 { flex: 1 1 0%; } .flex-auto { flex: 1 1 auto; } .flex-initial { flex: 0 1 auto; }
      .flex-col { flex-direction: column; } .flex-row { flex-direction: row; }
      .items-center { align-items: center; } .items-start { align-items: flex-start; } .items-end { align-items: flex-end; }
      .justify-center { justify-content: center; } .justify-between { justify-content: space-between; }
      .justify-start { justify-content: flex-start; } .justify-end { justify-content: flex-end; }
      .gap-1 { gap: 0.25rem; } .gap-2 { gap: 0.5rem; } .gap-4 { gap: 1rem; } .gap-8 { gap: 2rem; }
      .p-1 { padding: 0.25rem; } .p-2 { padding: 0.5rem; } .p-4 { padding: 1rem; } .p-8 { padding: 2rem; }
      .px-2 { padding-left: 0.5rem; padding-right: 0.5rem; } .px-4 { padding-left: 1rem; padding-right: 1rem; }
      .py-1 { padding-top: 0.25rem; padding-bottom: 0.25rem; } .py-2 { padding-top: 0.5rem; padding-bottom: 0.5rem; }
      .m-1 { margin: 0.25rem; } .m-2 { margin: 0.5rem; } .m-4 { margin: 1rem; } .m-auto { margin: auto; }
      .mx-auto { margin-left: auto; margin-right: auto; } .my-auto { margin-top: auto; margin-bottom: auto; }
      .w-full { width: 100%; } .h-full { height: 100%; } .w-auto { width: auto; } .h-auto { height: auto; }
      .min-w-0 { min-width: 0; } .min-h-0 { min-height: 0; }
      .max-w-full { max-width: 100%; } .max-h-full { max-height: 100%; }
      .text-sm { font-size: 0.875rem; line-height: 1.25rem; } .text-base { font-size: 1rem; line-height: 1.5rem; }
      .text-lg { font-size: 1.125rem; line-height: 1.75rem; } .text-xl { font-size: 1.25rem; line-height: 1.75rem; }
      .text-2xl { font-size: 1.5rem; line-height: 2rem; } .text-3xl { font-size: 1.875rem; line-height: 2.25rem; }
      .font-normal { font-weight: 400; } .font-medium { font-weight: 500; } .font-semibold { font-weight: 600; } .font-bold { font-weight: 700; }
      .text-center { text-align: center; } .text-left { text-align: left; } .text-right { text-align: right; }
      .text-white { color: white; } .text-black { color: black; } .text-gray-500 { color: #6b7280; }
      .bg-white { background-color: white; } .bg-black { background-color: black; } .bg-transparent { background-color: transparent; }
      .bg-gray-100 { background-color: #f3f4f6; } .bg-gray-800 { background-color: #1f2937; } .bg-gray-900 { background-color: #111827; }
      .rounded { border-radius: 0.25rem; } .rounded-md { border-radius: 0.375rem; } .rounded-lg { border-radius: 0.5rem; } .rounded-full { border-radius: 9999px; }
      .border { border-width: 1px; } .border-2 { border-width: 2px; } .border-gray-200 { border-color: #e5e7eb; } .border-gray-700 { border-color: #374151; }
      .shadow { box-shadow: 0 1px 3px 0 rgb(0 0 0 / 0.1), 0 1px 2px -1px rgb(0 0 0 / 0.1); }
      .shadow-lg { box-shadow: 0 10px 15px -3px rgb(0 0 0 / 0.1), 0 4px 6px -4px rgb(0 0 0 / 0.1); }
      .overflow-hidden { overflow: hidden; } .overflow-auto { overflow: auto; } .overflow-scroll { overflow: scroll; }
      .cursor-pointer { cursor: pointer; } .select-none { user-select: none; }
      .transition { transition-property: all; transition-timing-function: cubic-bezier(0.4, 0, 0.2, 1); transition-duration: 150ms; }
      .duration-150 { transition-duration: 150ms; } .duration-200 { transition-duration: 200ms; } .duration-300 { transition-duration: 300ms; }
      .ease-in-out { transition-timing-function: cubic-bezier(0.4, 0, 0.2, 1); }
      .hover\\:bg-gray-100:hover { background-color: #f3f4f6; } .hover\\:bg-gray-800:hover { background-color: #1f2937; }
      .hover\\:text-white:hover { color: white; } .focus\\:outline-none:focus { outline: none; }
      .focus\\:ring-2:focus { box-shadow: 0 0 0 2px #3b82f6; } .focus\\:ring-offset-2:focus { box-shadow: 0 0 0 2px #fff, 0 0 0 4px #3b82f6; }
      @media (prefers-color-scheme: dark) {
        .dark\\:bg-gray-900 { background-color: #111827; } .dark\\:text-white { color: white; }
        .dark\\:bg-gray-800 { background-color: #1f2937; } .dark\\:border-gray-700 { border-color: #374151; }
      }
    `;
    doc.head.appendChild(utilityStyle);

    return () => {
      const vars = doc.getElementById('web-tailwind-vars');
      if (vars) vars.remove();
      const utils = doc.getElementById('web-tailwind-utils');
      if (utils) utils.remove();
    };
  }, [frameReady]);

  // ---- render the compiled component ----
  useEffect(() => {
    if (!frameReady || !rootRef.current || !compiled.ok) return;
    if (compiled.kind === 'html') {
      rootRef.current.render(
        <div dangerouslySetInnerHTML={{ __html: sanitizeHtml(compiled.html ?? '') }} />,
      );
      return;
    }
    const C = compiled.Component!;
    // A throw inside the user's component would take the studio down with it,
    // so it renders behind an error boundary that reports back to the panel.
    rootRef.current.render(
      <UserErrorBoundary onError={(m) => setCompileError(m)}>
        <C />
      </UserErrorBoundary>,
    );
  }, [compiled, frameReady, setCompileError]);

  // ---- click-to-select + hover affordance ----
  useEffect(() => {
    const doc = frameRef.current?.contentDocument;
    const mount = mountRef.current;
    if (!doc || !mount || !frameReady) return;

    let hovered: Element | null = null;
    const setHover = (el: Element | null) => {
      if (hovered === el) return;
      hovered?.removeAttribute('data-web-hover');
      hovered = el;
      hovered?.setAttribute('data-web-hover', '');
    };

    const pick = (e: Event): Element | null => {
      const t = e.target as Element | null;
      if (!t || t === mount || !mount.contains(t)) return null;
      return t;
    };

    const onMove = (e: Event) => setHover(pick(e));
    const onLeave = () => setHover(null);

    // Capture phase + preventDefault so the user's own buttons and links
    // don't fire while they're marking elements.
    const onClick = (e: MouseEvent) => {
      const el = pick(e);
      if (!el) return;
      e.preventDefault();
      e.stopPropagation();
      const sel = selectorFor(mount, el);
      if (sel) toggleSelected(sel);
    };

    doc.addEventListener('mouseover', onMove);
    doc.addEventListener('mouseleave', onLeave);
    doc.addEventListener('click', onClick, true);
    return () => {
      doc.removeEventListener('mouseover', onMove);
      doc.removeEventListener('mouseleave', onLeave);
      doc.removeEventListener('click', onClick, true);
      setHover(null);
    };
  }, [frameReady, toggleSelected]);

  // ---- paint the current selection ----
  useEffect(() => {
    const mount = mountRef.current;
    if (!mount || !frameReady) return;
    // Re-derive from scratch each time; the tree may have re-rendered under us.
    mount.querySelectorAll('[data-web-sel]').forEach((el) => el.removeAttribute('data-web-sel'));
    for (const sel of selected) {
      resolveSelector(mount, sel)?.setAttribute('data-web-sel', '');
    }
  }, [selected, compiled, frameReady]);

  // ---- measure what the source renders, and size the frame to it ----
  // Two passes, because measuring and sizing fight each other: the frame has to
  // be at the stage's full width to read a fluid component's natural size, but
  // sizing it to a fixed component's box is the whole point. So `measuring`
  // pins the frame back to 100% while the reading is taken, then the result is
  // committed.
  //
  // It polls instead of reading once: the Tailwind JIT injects its stylesheet
  // after the first paint, and before it lands a `w-[1030px]` root still
  // measures as a full-width block. Two equal readings in a row means the
  // styles have settled. Zero-sized readings are skipped — posing in 'own' mode
  // pulls elements out of flow and can collapse the root, and that collapse is
  // not the component's size.
  // An explicit canvas is the answer — nothing to measure.
  useEffect(() => {
    if (!frameReady || !compiled.ok || canvas) return;
    setMeasuring(true);
  }, [compiled, frameReady, css, canvas]);

  useEffect(() => {
    if (!measuring || !frameReady) return;
    const mount = mountRef.current;
    if (!mount) return;

    let cancelled = false;
    let tries = 0;
    let last: { w: number; h: number } | null = null;
    let timer = 0;
    const read = () => {
      if (cancelled) return;
      const root = mount.firstElementChild as HTMLElement | null;
      const r = root?.getBoundingClientRect();
      if (root && r && r.width >= 1 && r.height >= 1) {
        const next = {
          w: Math.ceil(Math.max(r.width, root.scrollWidth)),
          h: Math.ceil(Math.max(r.height, root.scrollHeight)),
        };
        if (last && last.w === next.w && last.h === next.h) {
          setContentSize(next);
          setMeasured(next);        // the 'Auto' value the canvas fields show
          setMeasuring(false);
          return;
        }
        last = next;
      }
      if (++tries > 12) {           // ~1s, then take whatever we have
        if (last) { setContentSize(last); setMeasured(last); }
        setMeasuring(false);
        return;
      }
      timer = window.setTimeout(read, 80);
    };
    timer = window.setTimeout(read, 80);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [measuring, frameReady, setMeasured]);

  // ---- zoom ----
  // The scale is applied to the mount *inside* the frame, not to the frame
  // element. Scaling the iframe itself renders correctly but breaks selection:
  // Chrome does not map pointer coordinates through an iframe's own CSS
  // transform, and a click aimed at an element's on-screen centre never
  // reaches it. A transform inside the document is an ordinary case the
  // browser hit-tests correctly, so the frame element stays axis-aligned at
  // its scaled pixel size and the mount carries the zoom.
  useEffect(() => {
    const mount = mountRef.current;
    if (!mount || !frameReady) return;
    if (!sized || !box) {
      mount.style.removeProperty('width');
      mount.style.removeProperty('height');
      mount.style.removeProperty('transform');
      mount.style.removeProperty('transform-origin');
      return;
    }
    mount.style.width = `${box.w}px`;
    mount.style.height = `${box.h}px`;
    mount.style.transform = `scale(${scale})`;
    mount.style.transformOrigin = 'top left';
  }, [box?.w, box?.h, sized, scale, frameReady]);

  // ---- track the stage box, so 'fit' can react to a collapsing sidebar ----
  useEffect(() => {
    const el = stageRef.current;
    if (!el) return;
    const read = () => {
      const r = el.getBoundingClientRect();
      setStageSize({ w: r.width, h: r.height });
    };
    read();
    const ro = new ResizeObserver(read);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // ---- drive the clock and pose the marked elements ----
  // Mirrors PreviewStage's loop: it owns the frame counter while playing and
  // writes it back to the scene store, so the shared Timeline scrubs both
  // modes. The difference is what gets posed — elements instead of sprites.
  useEffect(() => {
    if (!frameReady) return;
    const mount = mountRef.current;
    if (!mount) return;

    let raf = 0;
    let posed: HTMLElement[] = [];

    // The clock is an accumulator rather than an anchor+elapsed calculation,
    // because the hover ramp makes the rate vary: time has to be integrated,
    // not derived from a fixed start point.
    let clock = 0;          // seconds into the clip
    let last = 0;           // previous rAF timestamp
    let rate = 1;           // current playback rate
    let rampFrom = 1;
    let rampTo = 1;
    let rampStart = 0;      // 0 = not ramping

    // Mirrors motion.js in the export: the same curve, the same duration, so
    // the preview is what the zip does.
    const rampTo_ = (v: number) => {
      const web = useWebStore.getState();
      if (rampTo === v && !rampStart) return;
      rampTo = v;
      rampFrom = rate;
      rampStart = web.hoverMs > 0 ? performance.now() : 0;
      if (!rampStart) rate = v;
    };
    const onEnter = () => { if (useWebStore.getState().hoverPause) rampTo_(0); };
    const onLeave = () => { if (useWebStore.getState().hoverPause) rampTo_(1); };
    mount.addEventListener('mouseenter', onEnter);
    mount.addEventListener('mouseleave', onLeave);

    const loop = (now: number) => {
      const st = useSceneStore.getState();
      const web = useWebStore.getState();

      // Hold off while the canvas is being measured. In 'own' mode the pose
      // makes the marked elements absolute, which collapses the root — measure
      // through that and the component's own size reads far too small (its
      // height came out 556 instead of 684 on the way back to Auto).
      if (measuringRef.current) {
        for (const el of posed) clearPose(el);
        posed = [];
        raf = requestAnimationFrame(loop);
        return;
      }

      const dt = last ? Math.min(0.1, (now - last) / 1000) : 0;  // ignore tab-away gaps
      last = now;

      if (rampStart) {
        const ease = resolveEasing(st.easing);
        const t = Math.min(1, (now - rampStart) / Math.max(1, web.hoverMs));
        rate = rampFrom + (rampTo - rampFrom) * ease(t);
        if (t >= 1) { rate = rampTo; rampStart = 0; }
      }
      if (!web.hoverPause && rate !== 1) { rate = 1; rampStart = 0; }

      const total = Math.max(1, Math.round(st.duration * st.fps));
      let frame = st.frame;
      if (st.playing) {
        clock = (clock + dt * rate) % st.duration;
        frame = Math.floor(clock * st.fps) % total;
        if (frame !== st.frame) st.setFrame(frame);
      } else {
        // Paused: the Timeline owns the frame, so follow it.
        clock = st.frame / st.fps;
      }

      const els = web.selected
        .map((sel) => resolveSelector(mount, sel) as HTMLElement | null)
        .filter((el): el is HTMLElement => !!el);

      // Anything that left the selection (or the tree) keeps its last pose
      // frozen unless it is explicitly reset.
      for (const el of posed) if (!els.includes(el)) clearPose(el);
      posed = els;

      if (els.length) {
        const template = getTemplate(st.activeTemplateId);
        const ease = resolveEasing(st.easing);
        // The template's frame is the mount box, not the 2D canvas: templates
        // read ctx.width/height to decide when a layer has left the frame.
        // offsetWidth/Height, not getBoundingClientRect: the mount carries the
        // zoom transform, and the template must reason in the component's own
        // coordinates, not in on-screen pixels.
        const ctx = {
          fps: st.fps,
          width: mount.offsetWidth,
          height: mount.offsetHeight,
          duration: st.duration,
          totalFrames: Math.max(1, Math.round(st.duration * st.fps)),
          ease,
          easedPhase: (p: number) => { const b = Math.floor(p); return b + ease(p - b); },
        };
        // Count is derived from the selection, not from the template's own
        // slider — the marked elements are the layers there are.
        const count = els.length;
        const values = { ...st.values, count };

        if (web.layoutMode === 'own') {
          mount.style.position = 'relative';
          mount.style.minHeight = '100%';
        } else {
          mount.style.removeProperty('position');
          mount.style.removeProperty('min-height');
        }

        els.forEach((el, i) => {
          applyPose(el, poseFor(template, web.layoutMode, frame, i, count, values, ctx), web.layoutMode, i);
        });
      }

      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);

    return () => {
      cancelAnimationFrame(raf);
      mount.removeEventListener('mouseenter', onEnter);
      mount.removeEventListener('mouseleave', onLeave);
      for (const el of posed) clearPose(el);
      mount.style.removeProperty('position');
      mount.style.removeProperty('min-height');
    };
  }, [frameReady]);

  // Switching layout mode or dropping a selection leaves stale inline styles
  // on elements the loop no longer touches; wipe the whole subtree once.
  useEffect(() => {
    const mount = mountRef.current;
    if (!mount || !frameReady) return;
    mount.querySelectorAll<HTMLElement>('*').forEach(clearPose);
  }, [layoutMode, compiled, frameReady]);

  return (
    <div
      className="web-stage"
      style={{ position: 'relative' }}
      ref={(el) => {
        stageRef.current = el;
        if (el !== stageEl) setStageEl(el);
      }}
    >
      {/* The frame carries the *scaled* pixel size; the scale itself lives on
          the mount inside it (see the zoom effect). */}
      <span id="web-stage-security-note" className="sr-only">
        Sandboxed web component preview. Only paste or run component code you trust.
      </span>
      <iframe
        ref={(el) => {
          frameRef.current = el;
          if (el !== frameEl) setFrameEl(el);
        }}
        className="web-frame"
        title="Component preview — click elements to select them for motion"
        aria-label="Component preview iframe"
        aria-describedby="web-stage-security-note"
        style={
          sized && box
            ? { width: Math.ceil(box.w * scale), height: Math.ceil(box.h * scale) }
            : undefined
        }
      />

      {sized && box && (
        <div className="web-zoom" role="group" aria-label="Preview zoom controls">
          <span className="web-zoom-dims" aria-live="polite">
            {box.w} × {box.h}{canvas && <em> canvas</em>}
          </span>
          <button
            className={`web-zoom-btn ${zoom === 'fit' ? 'active' : ''}`}
            onClick={() => setZoom('fit')}
            aria-pressed={zoom === 'fit'}
            aria-label="Fit preview to stage"
          >
            Fit
          </button>
          <button
            className={`web-zoom-btn ${zoom === 1 ? 'active' : ''}`}
            onClick={() => setZoom(1)}
            aria-pressed={zoom === 1}
            aria-label="Show preview at 100% scale"
          >
            100%
          </button>
          <span className="web-zoom-pct" aria-label={`Current zoom: ${Math.round(scale * 100)}%`}>{Math.round(scale * 100)}%</span>
        </div>
      )}

      {!compiled.ok && <div className="web-error" role="alert">{(compiled as any).error}</div>}
      <SafeZoneOverlay canvasElement={frameEl} containerElement={stageEl} />
    </div>
  );
}

// ---------- error boundary for user code ----------
class UserErrorBoundary extends React.Component<
  { children: React.ReactNode; onError: (m: string) => void },
  { failed: boolean }
> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch(e: Error) {
    this.props.onError(`Render error: ${e.message}`);
  }
  componentDidUpdate(prev: { children: React.ReactNode }) {
    // A new component arrived — give it a clean shot.
    if (prev.children !== this.props.children && this.state.failed) {
      this.setState({ failed: false });
    }
  }
  render() {
    return this.state.failed ? null : this.props.children;
  }
}
