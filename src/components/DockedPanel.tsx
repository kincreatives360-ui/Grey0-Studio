'use client';

import React, { useState, useRef, useEffect, useCallback } from 'react';
import { Minimize2 } from 'lucide-react';
import { motion, type Transition } from 'motion/react';

const PANEL_SPRING: Transition = {
  type: 'spring',
  visualDuration: 0.36,
  bounce: 0.14,
};

interface DockedPanelProps {
  id: string;
  title: string;
  isCollapsed: boolean;
  onToggleCollapse: () => void;
  resizeDirection: 'right' | 'left' | 'top' | 'none';
  defaultSize: number;
  minSize?: number;
  maxSize?: number;
  resetKey?: number;
  headerAction?: React.ReactNode;
  footer?: React.ReactNode;
  className?: string;
  style?: React.CSSProperties;
  children: React.ReactNode;
  showHeader?: boolean;
}

export default function DockedPanel({
  id,
  title,
  isCollapsed,
  onToggleCollapse,
  resizeDirection,
  defaultSize,
  minSize = 160,
  maxSize = 650,
  resetKey,
  headerAction,
  footer,
  className = '',
  style,
  children,
  showHeader = true,
}: DockedPanelProps) {
  const [size, setSize] = useState<number>(() => {
    if (typeof window !== 'undefined') {
      try {
        const saved = localStorage.getItem(`docked-panel-size-${id}`);
        if (saved !== null) {
          const parsed = Number(JSON.parse(saved));
          if (Number.isFinite(parsed)) return Math.max(minSize, Math.min(maxSize, parsed));
        }
      } catch {
        /* fallback */
      }
    }
    return defaultSize;
  });

  const prevResetKeyRef = useRef(resetKey);
  useEffect(() => {
    if (resetKey !== undefined && resetKey !== prevResetKeyRef.current) {
      prevResetKeyRef.current = resetKey;
      setSize(defaultSize);
    }
  }, [resetKey, defaultSize]);

  const [isResizing, setIsResizing] = useState(false);

  useEffect(() => {
    if (isResizing) return;
    try {
      localStorage.setItem(`docked-panel-size-${id}`, JSON.stringify(size));
    } catch {
      /* ignore */
    }
  }, [id, size, isResizing]);
  const startDragRef = useRef<{ pageX: number; pageY: number; startSize: number }>({
    pageX: 0,
    pageY: 0,
    startSize: defaultSize,
  });

  const handlePointerDown = useCallback(
    (e: React.PointerEvent) => {
      e.preventDefault();
      setIsResizing(true);
      startDragRef.current = {
        pageX: e.pageX,
        pageY: e.pageY,
        startSize: size,
      };
      (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    },
    [size]
  );

  const handlePointerMove = useCallback(
    (e: React.PointerEvent) => {
      if (!isResizing) return;

      let newSize = startDragRef.current.startSize;
      if (resizeDirection === 'right') {
        const deltaX = e.pageX - startDragRef.current.pageX;
        newSize = startDragRef.current.startSize + deltaX;
      } else if (resizeDirection === 'left') {
        const deltaX = startDragRef.current.pageX - e.pageX;
        newSize = startDragRef.current.startSize + deltaX;
      } else if (resizeDirection === 'top') {
        const deltaY = startDragRef.current.pageY - e.pageY;
        newSize = startDragRef.current.startSize + deltaY;
      }

      const clamped = Math.max(minSize, Math.min(maxSize, newSize));
      setSize(clamped);
    },
    [isResizing, resizeDirection, minSize, maxSize]
  );

  const handlePointerUp = useCallback(
    (e: React.PointerEvent) => {
      if (isResizing) {
        setIsResizing(false);
        try {
          (e.currentTarget as HTMLElement).releasePointerCapture(e.pointerId);
        } catch {
          /* ignore */
        }
      }
    },
    [isResizing]
  );

  const isVertical = resizeDirection === 'right' || resizeDirection === 'left';
  const isHorizontal = resizeDirection === 'top';

  const animateProps = isVertical
    ? {
        width: isCollapsed ? 0 : size,
        minWidth: isCollapsed ? 0 : size,
        maxWidth: isCollapsed ? 0 : size,
        opacity: isCollapsed ? 0 : 1,
        scale: isCollapsed ? 0.98 : 1,
        marginRight: isCollapsed && resizeDirection === 'right' ? -8 : 0,
        marginLeft: isCollapsed && resizeDirection === 'left' ? -8 : 0,
      }
    : isHorizontal
    ? {
        height: isCollapsed ? 0 : size,
        minHeight: isCollapsed ? 0 : size,
        maxHeight: isCollapsed ? 0 : size,
        opacity: isCollapsed ? 0 : 1,
        scale: isCollapsed ? 0.98 : 1,
        marginTop: isCollapsed ? -8 : 0,
      }
    : {
        opacity: isCollapsed ? 0 : 1,
        scale: isCollapsed ? 0.98 : 1,
      };

  return (
    <motion.div
      inert={isCollapsed}
      className={`docked-panel ${isResizing ? 'is-resizing' : ''} ${isCollapsed ? 'is-collapsed' : ''} ${className}`}
      initial={false}
      animate={animateProps}
      transition={isResizing ? { duration: 0 } : PANEL_SPRING}
      style={{
        position: 'relative',
        display: 'flex',
        flexDirection: 'column',
        height: '100%',
        minHeight: 0,
        overflow: 'hidden',
        pointerEvents: isCollapsed ? 'none' : 'auto',
        alignItems: resizeDirection === 'left' ? 'flex-end' : 'flex-start',
        flexShrink: 0,
        ...style,
      }}
    >
      {/* Resizer Handle */}
      {!isCollapsed && resizeDirection !== 'none' && (
        <div
          className={`docked-resizer resizer-${resizeDirection}`}
          role="separator"
          tabIndex={0}
          aria-label={`Resize ${id} panel`}
          aria-orientation={isVertical ? 'vertical' : 'horizontal'}
          aria-valuenow={size}
          aria-valuemin={minSize}
          aria-valuemax={maxSize}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          onKeyDown={(e) => {
            const step = e.shiftKey ? 32 : 12;
            const dec = isVertical
              ? (resizeDirection === 'right' ? e.key === 'ArrowLeft' : e.key === 'ArrowRight')
              : e.key === 'ArrowDown';
            const inc = isVertical
              ? (resizeDirection === 'right' ? e.key === 'ArrowRight' : e.key === 'ArrowLeft')
              : e.key === 'ArrowUp';
            if (dec || inc) {
              e.preventDefault();
              setSize((prev) => Math.max(minSize, Math.min(maxSize, prev + (inc ? step : -step))));
            }
          }}
          title="Drag or use arrow keys to resize panel"
        >
          <div className="docked-resizer-line" />
        </div>
      )}

      <div
        className="docked-panel-card card"
        style={{
          width: isVertical ? `${size}px` : '100%',
          minWidth: isVertical ? `${size}px` : undefined,
          height: isHorizontal ? `${size}px` : '100%',
          minHeight: isHorizontal ? `${size}px` : undefined,
          flexShrink: 0,
        }}
      >
        {/* Header bar */}
        {showHeader && (
          <div className="docked-panel-header">
            <span className="docked-panel-title">{title}</span>
            <div className="docked-panel-controls">
              {headerAction}
              <button
                type="button"
                className="docked-panel-btn"
                onClick={onToggleCollapse}
                title="Roll in panel"
                aria-label="Roll in panel"
              >
                <Minimize2 size={12} />
              </button>
            </div>
          </div>
        )}

        {/* Panel Content Body */}
        <div className="docked-panel-body card-scroll">{children}</div>

        {/* Static Footer */}
        {footer && <div className="docked-panel-footer">{footer}</div>}
      </div>
    </motion.div>
  );
}
