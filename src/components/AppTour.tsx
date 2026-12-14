'use client';

import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useUIStore } from '@/store/useUIStore';

type Step = { title: string; body: string; selector: string };
type TourId = 'library';

interface Tour {
  seenKey: string;
  nav: 'library';
  path: string;
  steps: Step[];
}

// Mirrors the reference editor's first-run spotlight tour, retargeted at this
// editor's own panels.
const TOURS: Record<TourId, Tour> = {
  // Rail -> templates -> controls -> canvas/assets -> projects -> export.
  // WelcomeDialog already covers the "welcome" beat, so this starts straight
  // at the tools.
  library: {
    seenKey: 'grey0-tour-seen',
    nav: 'library',
    path: '/library',
    steps: [
      {
        title: 'Your tools',
        body: 'Switch between sections here: Projects, Library, and the experimental modes.',
        selector: '.rail',
      },
      {
        title: 'Pick a template',
        body: 'Search or scroll the library to choose a template as your starting point.',
        selector: '.card.templates',
      },
      {
        title: 'Customise',
        body: 'Adjust any value, pick an easing and preview everything live.',
        selector: '.controls',
      },
      {
        title: 'Canvas & content',
        body: 'Set the canvas size, the background and the logo, and drop in your own images and videos.',
        selector: '.right',
      },
      {
        title: 'Save your work',
        body: 'Made changes? Save them to a project — come back here whenever you want to resume.',
        selector: 'a[href="/projects"]',
      },
      {
        title: 'Export',
        body: "When you're ready, render your animation as a video or GIF.",
        selector: '.docked-export-btn',
      },
    ],
  },
};

type Rect = { top: number; left: number; width: number; height: number };

function measure(selector: string): Rect | null {
  const el = document.querySelector(selector);
  if (!el) return null;
  const r = el.getBoundingClientRect();
  if (r.width === 0 || r.height === 0) return null;
  return { top: r.top, left: r.left, width: r.width, height: r.height };
}

function markSeen(tourId: TourId) {
  try { localStorage.setItem(TOURS[tourId].seenKey, '1'); } catch { /* storage blocked */ }
}

// Gap between the spotlight ring and the card, and how far the ring itself
// stands off the target's edge.
const RING_PAD = 4;
const CARD_GAP = 28;
const CARD_W = 300;
// A full-height panel (rail, controls, right column) leaves no room above or
// below it — only to a side — so this is an upper-bound estimate of the
// card's own height used purely to pick a side with enough room, not to
// render it.
const CARD_H_EST = 210;
const EDGE_MARGIN = 16;

function clamp(v: number, min: number, max: number) {
  return Math.min(Math.max(v, min), Math.max(min, max));
}

// Tries below -> above -> right -> left of the target, in that order, and
// only picks a side once it actually has room — otherwise a tall element
// like the rail or a side panel (no space above/below it at all) would leave
// the card with nowhere to go but on top of the very thing it's describing.
function placeCard(rect: Rect | null, viewportW: number, viewportH: number) {
  if (!rect) {
    return { left: viewportW / 2 - CARD_W / 2, top: viewportH / 2 - CARD_H_EST / 2 };
  }
  const spaceBelow = viewportH - (rect.top + rect.height);
  const spaceAbove = rect.top;
  const spaceRight = viewportW - (rect.left + rect.width);
  const spaceLeft = rect.left;

  if (spaceBelow >= CARD_H_EST + CARD_GAP) {
    return {
      top: rect.top + rect.height + CARD_GAP,
      left: clamp(rect.left, EDGE_MARGIN, viewportW - CARD_W - EDGE_MARGIN),
    };
  }
  if (spaceAbove >= CARD_H_EST + CARD_GAP) {
    return {
      top: rect.top - CARD_GAP - CARD_H_EST,
      left: clamp(rect.left, EDGE_MARGIN, viewportW - CARD_W - EDGE_MARGIN),
    };
  }
  if (spaceRight >= CARD_W + CARD_GAP) {
    return {
      left: rect.left + rect.width + CARD_GAP,
      top: clamp(rect.top, EDGE_MARGIN, viewportH - CARD_H_EST - EDGE_MARGIN),
    };
  }
  if (spaceLeft >= CARD_W + CARD_GAP) {
    return {
      left: rect.left - CARD_GAP - CARD_W,
      top: clamp(rect.top, EDGE_MARGIN, viewportH - CARD_H_EST - EDGE_MARGIN),
    };
  }
  // No side has room (very small viewport) — settle below and let the clamp
  // keep it on-screen, overlap is the least-bad option left.
  return {
    top: clamp(rect.top + rect.height + CARD_GAP, EDGE_MARGIN, viewportH - CARD_H_EST - EDGE_MARGIN),
    left: clamp(rect.left, EDGE_MARGIN, viewportW - CARD_W - EDGE_MARGIN),
  };
}

export default function AppTour({
  startRequest = 0,
  onStart,
  onEnd,
}: {
  startRequest?: number;
  onStart?: () => void;
  onEnd?: () => void;
}) {
  const [activeTour, setActiveTour] = useState<TourId | null>(null);
  const [step, setStep] = useState(0);
  const [rect, setRect] = useState<Rect | null>(null);

  const start = (tourId: TourId) => {
    const tour = TOURS[tourId];
    // Marked the moment it opens, not when it's dismissed — so an interrupted
    // tour (closed tab, mid-way navigation) never re-triggers on the next visit.
    markSeen(tourId);
    onStart?.();
    // Every step targets a panel that only exists expanded, in that section —
    // force both so the spotlight always finds its target.
    useUIStore.setState({ tplCollapsed: false, leftCollapsed: false, rightCollapsed: false, nav: tour.nav });
    try {
      window.history.pushState(null, '', tour.path);
    } catch {
      /* fallback */
    }
    setRect(null);
    setStep(0);
    setActiveTour(tourId);
  };

  // The tour starts only from the explicit Quick Tour action.
  useEffect(() => {
    if (startRequest > 0) start('library');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [startRequest]);

  useLayoutEffect(() => {
    if (!activeTour) return;
    const selector = TOURS[activeTour].steps[step].selector;
    setRect(measure(selector));
    // The route push / panel expand from start() (or a step change) can land
    // its DOM a frame or two late — re-measure a few times rather than
    // trusting the first synchronous read.
    const raf1 = requestAnimationFrame(() => setRect(measure(selector)));
    const t1 = setTimeout(() => setRect(measure(selector)), 50);
    const t2 = setTimeout(() => setRect(measure(selector)), 200);
    const onResize = () => setRect(measure(selector));
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setActiveTour(null);
    };
    window.addEventListener('resize', onResize);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      cancelAnimationFrame(raf1);
      clearTimeout(t1);
      clearTimeout(t2);
      window.removeEventListener('resize', onResize);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [activeTour, step]);

  const close = () => {
    setActiveTour(null);
    onEnd?.();
  };

  if (!activeTour) return null;

  const tour = TOURS[activeTour];
  const current = tour.steps[step];
  const isLast = step === tour.steps.length - 1;
  const viewportW = typeof window !== 'undefined' ? window.innerWidth : 1280;
  const viewportH = typeof window !== 'undefined' ? window.innerHeight : 800;
  const { top: cardTop, left: cardLeft } = placeCard(rect, viewportW, viewportH);

  return (
    <>
      <svg className="tour-scrim" aria-hidden="true">
        <defs>
          <mask id="tour-mask">
            <rect x="0" y="0" width="100%" height="100%" fill="#fff" />
            {rect && <rect x={rect.left} y={rect.top} width={rect.width} height={rect.height} fill="#000" />}
          </mask>
        </defs>
        <rect className="tour-scrim-fill" x="0" y="0" width="100%" height="100%" mask="url(#tour-mask)" />
      </svg>

      {rect && (
        <div
          className="tour-ring"
          style={{
            width: rect.width + RING_PAD * 2,
            height: rect.height + RING_PAD * 2,
            transform: `translate(${rect.left - RING_PAD}px, ${rect.top - RING_PAD}px)`,
          }}
        />
      )}

      <div
        className="tour-card"
        role="dialog"
        aria-modal="true"
        aria-label={current.title}
        style={{ width: CARD_W, transform: `translate(${cardLeft}px, ${cardTop}px)` }}
      >
        <span className="tour-step">Step {step + 1} of {tour.steps.length}</span>
        <span className="tour-title">{current.title}</span>
        <p className="tour-body">{current.body}</p>
        <div className="tour-actions">
          <button className="link-btn" onClick={close}>Skip tour</button>
          <div className="tour-nav">
            {step > 0 && (
              <button className="btn" onClick={() => setStep((s) => s - 1)}>Back</button>
            )}
            <button className="btn primary" onClick={() => (isLast ? close() : setStep((s) => s + 1))}>
              {isLast ? 'Done' : 'Next'}
            </button>
          </div>
        </div>
      </div>
    </>
  );
}
