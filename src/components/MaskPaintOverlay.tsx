'use client';

import { useEffect, useRef, useState } from 'react';
import { useSceneStore } from '@/store/useSceneStore';
import { useUIStore } from '@/store/useUIStore';

/**
 * Interactive Draw & Paint Mask overlay mounted over the preview stage
 * whenever `useUIStore.maskTool.active` is true.
 * White pixels in the mask canvas = visible (1.0); Black pixels = hidden (0.0).
 */
export default function MaskPaintOverlay() {
  const maskTool = useUIStore((s) => s.maskTool);
  const setMaskTool = useUIStore((s) => s.setMaskTool);
  const width = useSceneStore((s) => s.width);
  const height = useSceneStore((s) => s.height);
  const activeTrackId = useSceneStore((s) => s.activeTrackId);
  const track = useSceneStore((s) => s.tracks.find((t) => t.id === s.activeTrackId));
  const patchTrack = useSceneStore((s) => s.patchTrack);

  const overlayCanvasRef = useRef<HTMLCanvasElement>(null);
  const maskCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const cursorElRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef<{
    active: boolean;
    lastX: number;
    lastY: number;
    startX: number;
    startY: number;
    snapshot?: ImageData;
  } | null>(null);

  const maskSpec = track?.mask ?? { enabled: true, mode: 'reveal' as const, invert: false, feather: 0 };

  const lastCommittedDataUrlRef = useRef<string | null>(null);

  // Initialize / sync offscreen mask canvas from track.mask.dataUrl
  useEffect(() => {
    if (!maskTool.active || !track) return;
    // Skip re-initializing when this dataUrl was just committed by our own stroke
    if (track.mask?.dataUrl && track.mask.dataUrl === lastCommittedDataUrlRef.current) {
      return;
    }
    let cancelled = false;
    let c = maskCanvasRef.current;
    if (!c) {
      c = document.createElement('canvas');
      maskCanvasRef.current = c;
    }
    c.width = width;
    c.height = height;
    const ctx = c.getContext('2d');
    if (!ctx) return;

    const drawPreview = () => {
      const ov = overlayCanvasRef.current;
      if (!ov || !c) return;
      const octx = ov.getContext('2d');
      if (!octx) return;
      octx.clearRect(0, 0, ov.width, ov.height);
      // Show masked-out (black) areas as a subtle translucent ruby tint
      octx.save();
      octx.fillStyle = 'rgba(239, 68, 68, 0.32)';
      octx.fillRect(0, 0, ov.width, ov.height);
      octx.globalCompositeOperation = 'destination-out';
      octx.drawImage(c, 0, 0, ov.width, ov.height);
      octx.restore();
    };

    if (track.mask?.dataUrl) {
      const img = new Image();
      img.onload = () => {
        if (cancelled) return;
        ctx.clearRect(0, 0, width, height);
        ctx.drawImage(img, 0, 0, width, height);
        drawPreview();
      };
      img.src = track.mask.dataUrl;
    } else {
      ctx.fillStyle = maskSpec.mode === 'hide' ? '#ffffff' : '#000000';
      ctx.fillRect(0, 0, width, height);
      drawPreview();
    }
    return () => {
      cancelled = true;
    };
  }, [maskTool.active, track?.id, track?.mask?.dataUrl, width, height, maskSpec.mode]);

  if (!maskTool.active || !track) return null;

  const paintColor = (() => {
    const isErase = maskTool.tool === 'eraser';
    if (maskSpec.mode === 'hide') {
      return isErase ? '#ffffff' : '#000000';
    }
    return isErase ? '#000000' : '#ffffff';
  })();

  const syncPreview = () => {
    const ov = overlayCanvasRef.current;
    const c = maskCanvasRef.current;
    if (!ov || !c) return;
    const octx = ov.getContext('2d');
    if (!octx) return;
    octx.clearRect(0, 0, ov.width, ov.height);
    octx.save();
    octx.fillStyle = 'rgba(239, 68, 68, 0.32)';
    octx.fillRect(0, 0, ov.width, ov.height);
    octx.globalCompositeOperation = 'destination-out';
    octx.drawImage(c, 0, 0, ov.width, ov.height);
    octx.restore();
  };

  const toCanvasCoords = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const scaleX = rect.width / Math.max(1, width);
    const x = ((e.clientX - rect.left) / Math.max(1, rect.width)) * width;
    const y = ((e.clientY - rect.top) / Math.max(1, rect.height)) * height;
    return { x, y, clientX: e.clientX - rect.left, clientY: e.clientY - rect.top, scaleX };
  };

  const commitMask = () => {
    const c = maskCanvasRef.current;
    if (!c || !activeTrackId) return;
    const dataUrl = c.toDataURL('image/png');
    lastCommittedDataUrlRef.current = dataUrl;
    patchTrack(activeTrackId, {
      mask: {
        ...maskSpec,
        enabled: true,
        dataUrl,
      },
    });
  };

  const strokeSegment = (ctx: CanvasRenderingContext2D, x0: number, y0: number, x1: number, y1: number) => {
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = paintColor;
    ctx.lineWidth = maskTool.size;
    if (maskTool.hardness < 0.98) {
      ctx.shadowColor = paintColor;
      ctx.shadowBlur = (1 - maskTool.hardness) * (maskTool.size * 0.45);
    }
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    ctx.lineTo(x1, y1);
    ctx.stroke();
    ctx.restore();
  };

  const onPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    const pt = toCanvasCoords(e);
    const c = maskCanvasRef.current;
    const ctx = c?.getContext('2d');
    if (!c || !ctx) return;

    if (maskTool.tool === 'rect' || maskTool.tool === 'ellipse') {
      dragRef.current = {
        active: true,
        lastX: pt.x,
        lastY: pt.y,
        startX: pt.x,
        startY: pt.y,
        snapshot: ctx.getImageData(0, 0, c.width, c.height),
      };
    } else {
      dragRef.current = { active: true, lastX: pt.x, lastY: pt.y, startX: pt.x, startY: pt.y };
      strokeSegment(ctx, pt.x, pt.y, pt.x + 0.01, pt.y + 0.01);
      syncPreview();
    }
  };

  const onPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const pt = toCanvasCoords(e);
    const cur = cursorElRef.current;
    if (cur) {
      const sizePx = Math.max(6, maskTool.size * pt.scaleX);
      cur.style.display = 'block';
      cur.style.left = `${pt.clientX}px`;
      cur.style.top = `${pt.clientY}px`;
      cur.style.width = `${sizePx}px`;
      cur.style.height = `${sizePx}px`;
    }
    const d = dragRef.current;
    if (!d?.active) return;
    const c = maskCanvasRef.current;
    const ctx = c?.getContext('2d');
    if (!c || !ctx) return;

    if (maskTool.tool === 'rect' || maskTool.tool === 'ellipse') {
      if (d.snapshot) ctx.putImageData(d.snapshot, 0, 0);
      const rx = Math.min(d.startX, pt.x);
      const ry = Math.min(d.startY, pt.y);
      const rw = Math.abs(pt.x - d.startX);
      const rh = Math.abs(pt.y - d.startY);
      ctx.save();
      ctx.fillStyle = paintColor;
      ctx.beginPath();
      if (maskTool.tool === 'rect') {
        ctx.rect(rx, ry, rw, rh);
      } else {
        ctx.ellipse(rx + rw / 2, ry + rh / 2, rw / 2, rh / 2, 0, 0, Math.PI * 2);
      }
      ctx.fill();
      ctx.restore();
      syncPreview();
    } else {
      strokeSegment(ctx, d.lastX, d.lastY, pt.x, pt.y);
      d.lastX = pt.x;
      d.lastY = pt.y;
      syncPreview();
    }
  };

  const onPointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!dragRef.current?.active) return;
    dragRef.current = null;
    try { e.currentTarget.releasePointerCapture(e.pointerId); } catch {}
    commitMask();
  };

  return (
    <div
      className="mask-paint-overlay"
      style={{
        position: 'absolute',
        inset: 0,
        zIndex: 35,
        display: 'grid',
        placeItems: 'center',
        pointerEvents: 'none',
      }}
    >
      {/* Top Mask Mode Banner */}
      <div
        style={{
          position: 'absolute',
          top: 10,
          left: '50%',
          transform: 'translateX(-50%)',
          display: 'flex',
          alignItems: 'center',
          gap: 8,
          padding: '4px 10px',
          borderRadius: 999,
          background: 'rgba(15, 23, 42, 0.88)',
          color: '#fff',
          fontSize: 11,
          fontWeight: 500,
          pointerEvents: 'auto',
          border: '1px solid rgba(255,255,255,0.14)',
        }}
      >
        <span>Masking: <b>{track.name}</b> ({maskTool.tool})</span>
        <button
          type="button"
          onClick={() => setMaskTool({ active: false })}
          style={{
            padding: '2px 8px',
            borderRadius: 999,
            background: '#3b82f6',
            color: '#fff',
            border: 'none',
            cursor: 'pointer',
            fontSize: 11,
            fontWeight: 600,
          }}
        >
          Done
        </button>
      </div>

      {/* Aspect-locked Paint Canvas */}
      <div
        style={{
          position: 'relative',
          aspectRatio: `${width} / ${height}`,
          maxWidth: '100%',
          maxHeight: '100%',
          width: width >= height ? '100%' : 'auto',
          height: height > width ? '100%' : 'auto',
          pointerEvents: 'auto',
          overflow: 'hidden',
        }}
      >
        <canvas
          ref={overlayCanvasRef}
          width={width}
          height={height}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerUp}
          onPointerLeave={() => {
            if (cursorElRef.current) cursorElRef.current.style.display = 'none';
          }}
          style={{
            width: '100%',
            height: '100%',
            display: 'block',
            cursor: maskTool.tool === 'rect' || maskTool.tool === 'ellipse' ? 'crosshair' : 'none',
          }}
        />
        {(maskTool.tool === 'brush' || maskTool.tool === 'eraser') && (
          <div
            ref={cursorElRef}
            style={{
              position: 'absolute',
              display: 'none',
              left: 0,
              top: 0,
              width: Math.max(6, maskTool.size),
              height: Math.max(6, maskTool.size),
              transform: 'translate(-50%, -50%)',
              borderRadius: '50%',
              border: '1.5px solid #ffffff',
              boxShadow: '0 0 0 1px rgba(0,0,0,0.65)',
              pointerEvents: 'none',
            }}
          />
        )}
      </div>
    </div>
  );
}
