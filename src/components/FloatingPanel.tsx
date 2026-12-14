'use client';

import React, { useState, useRef, useEffect, useCallback } from 'react';
import { GripHorizontal, Maximize2, Minimize2 } from 'lucide-react';

interface FloatingPanelProps {
  id: string;
  title: string;
  defaultPosition: { x: number; y: number };
  defaultWidth?: number | string;
  defaultHeight?: number | string;
  maxHeight?: string;
  initialCollapsed?: boolean;
  resetKey?: number;
  className?: string;
  children: React.ReactNode;
  headerAction?: React.ReactNode;
  activeZIndex?: number;
  onFocus?: () => void;
}

export default function FloatingPanel({
  id,
  title,
  defaultPosition,
  defaultWidth,
  defaultHeight,
  maxHeight = 'calc(100vh - 40px)',
  initialCollapsed = false,
  resetKey,
  className = '',
  children,
  headerAction,
  activeZIndex = 10,
  onFocus,
}: FloatingPanelProps) {
  const [position, setPosition] = useState<{ x: number; y: number }>(() => {
    if (typeof window !== 'undefined') {
      try {
        const saved = localStorage.getItem(`floating-panel-pos-${id}`);
        if (saved) return JSON.parse(saved);
      } catch {
        /* fallback */
      }
    }
    return defaultPosition;
  });

  const [isCollapsed, setIsCollapsed] = useState<boolean>(() => {
    if (typeof window !== 'undefined') {
      try {
        const saved = localStorage.getItem(`floating-panel-collapsed-${id}`);
        if (saved !== null) return JSON.parse(saved);
      } catch {
        /* fallback */
      }
    }
    return initialCollapsed;
  });

  const prevResetKeyRef = useRef(resetKey);
  useEffect(() => {
    if (resetKey !== undefined && resetKey !== prevResetKeyRef.current) {
      prevResetKeyRef.current = resetKey;
      setPosition(defaultPosition);
      setIsCollapsed(initialCollapsed);
    }
  }, [resetKey, defaultPosition, initialCollapsed]);

  const [isDragging, setIsDragging] = useState(false);
  const dragStartRef = useRef<{ pageX: number; pageY: number; posX: number; posY: number }>({
    pageX: 0,
    pageY: 0,
    posX: 0,
    posY: 0,
  });

  // Save position & collapsed state
  useEffect(() => {
    if (isDragging) return;
    try {
      localStorage.setItem(`floating-panel-pos-${id}`, JSON.stringify(position));
    } catch {
      /* ignore */
    }
  }, [id, position, isDragging]);

  useEffect(() => {
    try {
      localStorage.setItem(`floating-panel-collapsed-${id}`, JSON.stringify(isCollapsed));
    } catch {
      /* ignore */
    }
  }, [id, isCollapsed]);

  const handlePointerDown = useCallback((e: React.PointerEvent) => {
    // Only drag from header/handle
    const target = e.target as HTMLElement;
    if (target.closest('button') || target.closest('input') || target.closest('select')) {
      return;
    }

    if (onFocus) onFocus();

    setIsDragging(true);
    dragStartRef.current = {
      pageX: e.pageX,
      pageY: e.pageY,
      posX: position.x,
      posY: position.y,
    };

    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
  }, [onFocus, position]);

  const handlePointerMove = useCallback((e: React.PointerEvent) => {
    if (!isDragging) return;

    const deltaX = e.pageX - dragStartRef.current.pageX;
    const deltaY = e.pageY - dragStartRef.current.pageY;

    const newX = dragStartRef.current.posX + deltaX;
    const newY = dragStartRef.current.posY + deltaY;

    // Keep roughly within viewport
    const boundedX = Math.max(-10, Math.min(window.innerWidth - 80, newX));
    const boundedY = Math.max(10, Math.min(window.innerHeight - 60, newY));

    setPosition({ x: boundedX, y: boundedY });
  }, [isDragging]);

  const handlePointerUp = useCallback((e: React.PointerEvent) => {
    if (isDragging) {
      setIsDragging(false);
      try {
        (e.currentTarget as HTMLElement).releasePointerCapture(e.pointerId);
      } catch {
        /* ignore */
      }
    }
  }, [isDragging]);

  const toggleCollapse = useCallback((e: React.MouseEvent) => {
    e.stopPropagation();
    setIsCollapsed((prev) => !prev);
  }, []);

  return (
    <div
      className={`floating-panel-root ${isCollapsed ? 'is-collapsed' : ''} ${isDragging ? 'is-dragging' : ''} ${className}`}
      style={{
        position: 'fixed',
        left: `${position.x}px`,
        top: `${position.y}px`,
        zIndex: activeZIndex,
        width: isCollapsed ? 'auto' : defaultWidth ?? '280px',
        height: isCollapsed ? 'auto' : defaultHeight ?? 'auto',
        maxHeight: isCollapsed ? 'auto' : maxHeight,
      }}
      onPointerDown={onFocus}
    >
      <div className="floating-panel-card card">
        {/* Header Bar / Drag Handle */}
        <div
          className="floating-panel-header"
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          title="Drag to move panel"
        >
          <div className="floating-panel-drag-grip">
            <GripHorizontal size={14} className="floating-panel-grip-icon" />
          </div>

          <span className="floating-panel-title">{title}</span>

          <div className="floating-panel-controls">
            {headerAction}

            <button
              type="button"
              className="floating-panel-btn"
              onClick={toggleCollapse}
              title={isCollapsed ? 'Expand panel' : 'Roll in panel'}
              aria-label={isCollapsed ? 'Expand panel' : 'Roll in panel'}
            >
              {isCollapsed ? <Maximize2 size={12} /> : <Minimize2 size={12} />}
            </button>
          </div>
        </div>

        {/* Panel Content Body */}
        {!isCollapsed && (
          <div className="floating-panel-body card-scroll">
            {children}
          </div>
        )}
      </div>
    </div>
  );
}
