'use client';

import { useEffect, useState } from 'react';
import { useSceneStore } from '@/store/useSceneStore';

interface SafeZoneOverlayProps {
  canvasElement: HTMLElement | null;
  containerElement?: HTMLElement | null;
}

export type SafeZoneMode = 'off' | 'broadcast' | 'social' | 'grid';

export default function SafeZoneOverlay({ canvasElement, containerElement }: SafeZoneOverlayProps) {
  const safeArea = useSceneStore((s) => s.safeArea);
  const mode = useSceneStore((s) => s.safeZoneMode);
  const setMode = useSceneStore((s) => s.setSafeZoneMode);
  const width = useSceneStore((s) => s.width);
  const height = useSceneStore((s) => s.height);
  const [box, setBox] = useState<{ left: number; top: number; width: number; height: number } | null>(null);

  useEffect(() => {
    if (!canvasElement || !safeArea) {
      setBox(null);
      return;
    }

    const updateBox = () => {
      const rect = canvasElement.getBoundingClientRect();
      const parentEl = containerElement ?? canvasElement.parentElement;
      const parent = parentEl?.getBoundingClientRect();
      if (!parent) return;

      setBox({
        left: rect.left - parent.left,
        top: rect.top - parent.top,
        width: rect.width,
        height: rect.height,
      });
    };

    updateBox();
    const ro = new ResizeObserver(updateBox);
    ro.observe(canvasElement);
    const parentEl = containerElement ?? canvasElement.parentElement;
    if (parentEl) ro.observe(parentEl);
    window.addEventListener('resize', updateBox);

    return () => {
      ro.disconnect();
      window.removeEventListener('resize', updateBox);
    };
  }, [canvasElement, containerElement, safeArea]);

  if (!safeArea || !box || box.width === 0 || box.height === 0) return null;

  const isVertical = height > width;

  return (
    <div
      className="safe-zone-overlay pointer-events-none"
      style={{
        position: 'absolute',
        left: `${box.left}px`,
        top: `${box.top}px`,
        width: `${box.width}px`,
        height: `${box.height}px`,
        zIndex: 20,
      }}
    >
      {/* Mode Selector HUD Bar at top-right of canvas */}
      <div
        className="safe-zone-hud pointer-events-auto"
        style={{
          position: 'absolute',
          top: '8px',
          right: '8px',
          display: 'flex',
          gap: '3px',
          background: 'rgba(12, 12, 16, 0.78)',
          backdropFilter: 'blur(8px)',
          padding: '3px 6px',
          borderRadius: '8px',
          border: '1px solid rgba(255, 255, 255, 0.12)',
          fontSize: '10px',
          color: '#a1a1aa',
        }}
      >
        <button
          type="button"
          aria-pressed={mode === 'social'}
          onClick={() => setMode('social')}
          className={`px-1.5 py-0.5 rounded transition ${mode === 'social' ? 'bg-indigo-600 text-white font-medium' : 'hover:text-white'}`}
          title="Social 9:16 (TikTok / Reels / Shorts UI overlay)"
        >
          Social
        </button>
        <button
          type="button"
          aria-pressed={mode === 'broadcast'}
          onClick={() => setMode('broadcast')}
          className={`px-1.5 py-0.5 rounded transition ${mode === 'broadcast' ? 'bg-indigo-600 text-white font-medium' : 'hover:text-white'}`}
          title="Broadcast Title & Action Safe (80% / 90%)"
        >
          Title
        </button>
        <button
          type="button"
          aria-pressed={mode === 'grid'}
          onClick={() => setMode('grid')}
          className={`px-1.5 py-0.5 rounded transition ${mode === 'grid' ? 'bg-indigo-600 text-white font-medium' : 'hover:text-white'}`}
          title="Rule of Thirds 3x3 Grid"
        >
          Grid
        </button>
      </div>

      <svg
        aria-hidden="true"
        className="w-full h-full"
        viewBox={`0 0 ${box.width} ${box.height}`}
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
      >
        {mode === 'grid' && (
          <g stroke="rgba(255, 255, 255, 0.28)" strokeWidth="1" strokeDasharray="3 3">
            <line x1={box.width / 3} y1={0} x2={box.width / 3} y2={box.height} />
            <line x1={(box.width * 2) / 3} y1={0} x2={(box.width * 2) / 3} y2={box.height} />
            <line x1={0} y1={box.height / 3} x2={box.width} y2={box.height / 3} />
            <line x1={0} y1={(box.height * 2) / 3} x2={box.width} y2={(box.height * 2) / 3} />
          </g>
        )}

        {mode === 'broadcast' && (
          <g>
            {/* 90% Action Safe */}
            <rect
              x={box.width * 0.05}
              y={box.height * 0.05}
              width={box.width * 0.9}
              height={box.height * 0.9}
              stroke="rgba(0, 229, 255, 0.7)"
              strokeWidth="1.2"
              strokeDasharray="4 3"
            />
            {/* 80% Title Safe */}
            <rect
              x={box.width * 0.1}
              y={box.height * 0.1}
              width={box.width * 0.8}
              height={box.height * 0.8}
              stroke="rgba(255, 180, 0, 0.65)"
              strokeWidth="1.2"
              strokeDasharray="2 2"
            />
            {/* Center Crosshair */}
            <line
              x1={box.width / 2 - 8}
              y1={box.height / 2}
              x2={box.width / 2 + 8}
              y2={box.height / 2}
              stroke="rgba(255, 255, 255, 0.6)"
              strokeWidth="1"
            />
            <line
              x1={box.width / 2}
              y1={box.height / 2 - 8}
              x2={box.width / 2}
              y2={box.height / 2 + 8}
              stroke="rgba(255, 255, 255, 0.6)"
              strokeWidth="1"
            />
          </g>
        )}

        {mode === 'social' && (
          <g>
            {/* TikTok/Reels Top Header Safe Boundary (avoid search, live, following/for you tabs) */}
            <rect
              x={0}
              y={0}
              width={box.width}
              height={box.height * (isVertical ? 0.14 : 0.08)}
              fill="rgba(244, 63, 94, 0.07)"
              stroke="rgba(244, 63, 94, 0.45)"
              strokeWidth="1"
              strokeDasharray="3 3"
            />
            <text
              x={12}
              y={16}
              fill="rgba(244, 63, 94, 0.85)"
              fontSize="9"
              fontFamily="sans-serif"
              fontWeight="500"
            >
              Top Bar Zone (Search / Tabs)
            </text>

            {/* Bottom Caption & Audio Safe Boundary */}
            <rect
              x={0}
              y={box.height * (isVertical ? 0.78 : 0.84)}
              width={box.width * (isVertical ? 0.8 : 0.85)}
              height={box.height * (isVertical ? 0.22 : 0.16)}
              fill="rgba(244, 63, 94, 0.07)"
              stroke="rgba(244, 63, 94, 0.45)"
              strokeWidth="1"
              strokeDasharray="3 3"
            />
            <text
              x={12}
              y={box.height - 12}
              fill="rgba(244, 63, 94, 0.85)"
              fontSize="9"
              fontFamily="sans-serif"
              fontWeight="500"
            >
              Bottom Zone (Captions, Audio & Controls)
            </text>

            {/* Right Action Rail (Avatar, Like, Comment, Bookmark, Share, Sound disc) */}
            {isVertical && (
              <g>
                <rect
                  x={box.width * 0.84}
                  y={box.height * 0.44}
                  width={box.width * 0.16}
                  height={box.height * 0.44}
                  fill="rgba(244, 63, 94, 0.07)"
                  stroke="rgba(244, 63, 94, 0.45)"
                  strokeWidth="1"
                  strokeDasharray="3 3"
                />
                <text
                  x={box.width - 6}
                  y={box.height * 0.52}
                  fill="rgba(244, 63, 94, 0.85)"
                  fontSize="8"
                  fontFamily="sans-serif"
                  fontWeight="500"
                  textAnchor="end"
                >
                  Right Action Rail
                </text>
              </g>
            )}

            {/* Safe Center Focus Area */}
            <rect
              x={box.width * (isVertical ? 0.06 : 0.05)}
              y={box.height * (isVertical ? 0.15 : 0.09)}
              width={box.width * (isVertical ? 0.76 : 0.9)}
              height={box.height * (isVertical ? 0.62 : 0.74)}
              stroke="rgba(99, 102, 241, 0.75)"
              strokeWidth="1.5"
              rx="4"
            />
            <text
              x={box.width * (isVertical ? 0.08 : 0.07)}
              y={box.height * (isVertical ? 0.19 : 0.13)}
              fill="rgba(99, 102, 241, 0.9)"
              fontSize="10"
              fontFamily="sans-serif"
              fontWeight="600"
            >
              Primary Safe Area
            </text>
          </g>
        )}
      </svg>
    </div>
  );
}
