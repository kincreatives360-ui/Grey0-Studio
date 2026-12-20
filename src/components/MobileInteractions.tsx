'use client';

import { createContext, useContext, useCallback, useRef, useEffect, useState } from 'react';

interface TouchPoint {
  x: number;
  y: number;
  time: number;
}

interface SwipeGesture {
  direction: 'left' | 'right' | 'up' | 'down';
  distance: number;
  velocity: number;
}

interface PinchGesture {
  scale: number;
  origin: { x: number; y: number };
}

interface PullToRefreshState {
  isPulling: boolean;
  distance: number;
  threshold: number;
  triggered: boolean;
}

interface LongPressGesture {
  triggered: boolean;
  x: number;
  y: number;
}

const MobileInteractionContext = createContext<{
  isMobile: boolean;
  onSwipe: (handler: (gesture: SwipeGesture) => void) => () => void;
  onPinch: (handler: (gesture: PinchGesture) => void) => () => void;
  onPullToRefresh: (handler: () => Promise<void>, threshold?: number) => () => void;
  onLongPress: (handler: (gesture: LongPressGesture) => void, delay?: number) => () => void;
}>({
  isMobile: false,
  onSwipe: () => () => {},
  onPinch: () => () => {},
  onPullToRefresh: () => () => {},
  onLongPress: () => () => {},
});

export function MobileInteractionProvider({ children }: { children: React.ReactNode }) {
  const [isMobile, setIsMobile] = useState(false);

  useEffect(() => {
    const checkMobile = () => {
      setIsMobile(
        typeof window !== 'undefined' &&
        ('ontouchstart' in window || navigator.maxTouchPoints > 0) &&
        window.innerWidth < 920
      );
    };
    checkMobile();
    window.addEventListener('resize', checkMobile);
    return () => window.removeEventListener('resize', checkMobile);
  }, []);

  const swipeHandlers = useRef<Set<(gesture: SwipeGesture) => void>>(new Set());
  const pinchHandlers = useRef<Set<(gesture: PinchGesture) => void>>(new Set());
  const pullToRefreshHandler = useRef<{ handler: () => Promise<void>; threshold: number } | null>(null);
  const longPressHandlers = useRef<Set<{ handler: (gesture: LongPressGesture) => void; delay: number }>>(new Set());

  const touchStartRef = useRef<TouchPoint | null>(null);
  const touchPointsRef = useRef<Map<number, TouchPoint>>(new Map());
  const longPressTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const initialPinchDistanceRef = useRef<number | null>(null);

  useEffect(() => {
    if (!isMobile) return;

    const handleTouchStart = (e: TouchEvent) => {
      const touch = e.touches[0];
      const now = Date.now();
      touchStartRef.current = { x: touch.clientX, y: touch.clientY, time: now };
      touchPointsRef.current.clear();
      Array.from(e.changedTouches).forEach(t => {
        touchPointsRef.current.set(t.identifier, { x: t.clientX, y: t.clientY, time: now });
      });

      // Start long press detection
      if (longPressHandlers.current.size > 0) {
        const minDelay = Math.min(...Array.from(longPressHandlers.current).map(h => h.delay));
        longPressTimerRef.current = setTimeout(() => {
          if (touchStartRef.current) {
            longPressHandlers.current.forEach(({ handler }) => {
              handler({ triggered: true, x: touchStartRef.current!.x, y: touchStartRef.current!.y });
            });
          }
        }, minDelay);
      }

      // Initialize pinch distance if two touches
      if (e.touches.length === 2) {
        const t1 = e.touches[0];
        const t2 = e.touches[1];
        initialPinchDistanceRef.current = Math.hypot(t2.clientX - t1.clientX, t2.clientY - t1.clientY);
      }
    };

    const handleTouchMove = (e: TouchEvent) => {
      if (!touchStartRef.current) return;

      const touch = e.touches[0];
      const dx = touch.clientX - touchStartRef.current.x;
      const dy = touch.clientY - touchStartRef.current.y;
      const distance = Math.hypot(dx, dy);
      const time = Date.now() - touchStartRef.current.time;
      const velocity = distance / Math.max(time, 1);

      // Cancel long press if moved too much
      if (distance > 10 && longPressTimerRef.current) {
        clearTimeout(longPressTimerRef.current);
        longPressTimerRef.current = null;
      }

      // Handle pinch
      if (e.touches.length === 2 && initialPinchDistanceRef.current !== null) {
        const t1 = e.touches[0];
        const t2 = e.touches[1];
        const currentDistance = Math.hypot(t2.clientX - t1.clientX, t2.clientY - t1.clientY);
        const scale = currentDistance / initialPinchDistanceRef.current;
        const originX = (t1.clientX + t2.clientX) / 2;
        const originY = (t1.clientY + t2.clientY) / 2;
        pinchHandlers.current.forEach(handler => handler({ scale, origin: { x: originX, y: originY } }));
      }

      // Handle pull-to-refresh (only at top of scrollable area)
      if (pullToRefreshHandler.current && window.scrollY === 0 && dy > pullToRefreshHandler.current.threshold) {
        const cb = pullToRefreshHandler.current.handler;
        pullToRefreshHandler.current = null;
        void cb();
      }
    };

    const handleTouchEnd = (e: TouchEvent) => {
      if (!touchStartRef.current) return;

      const touch = e.changedTouches[0];
      const dx = touch.clientX - touchStartRef.current.x;
      const dy = touch.clientY - touchStartRef.current.y;
      const distance = Math.hypot(dx, dy);
      const time = Date.now() - touchStartRef.current.time;
      const velocity = distance / Math.max(time, 1);

      // Clear long press timer
      if (longPressTimerRef.current) {
        clearTimeout(longPressTimerRef.current);
        longPressTimerRef.current = null;
      }

      // Handle swipe
      if (distance > 30 && velocity > 0.3) {
        let direction: SwipeGesture['direction'];
        if (Math.abs(dx) > Math.abs(dy)) {
          direction = dx > 0 ? 'right' : 'left';
        } else {
          direction = dy > 0 ? 'down' : 'up';
        }
        swipeHandlers.current.forEach(handler => handler({ direction, distance, velocity }));
      }

      // Handle pull-to-refresh release
      if (pullToRefreshHandler.current && window.scrollY === 0 && dy > pullToRefreshHandler.current.threshold) {
        pullToRefreshHandler.current.handler();
      }

      touchStartRef.current = null;
      initialPinchDistanceRef.current = null;
    };

    window.addEventListener('touchstart', handleTouchStart, { passive: true });
    window.addEventListener('touchmove', handleTouchMove, { passive: true });
    window.addEventListener('touchend', handleTouchEnd, { passive: true });

    return () => {
      window.removeEventListener('touchstart', handleTouchStart);
      window.removeEventListener('touchmove', handleTouchMove);
      window.removeEventListener('touchend', handleTouchEnd);
      if (longPressTimerRef.current) clearTimeout(longPressTimerRef.current);
    };
  }, [isMobile]);

  const onSwipe = useCallback((handler: (gesture: SwipeGesture) => void) => {
    swipeHandlers.current.add(handler);
    return () => swipeHandlers.current.delete(handler);
  }, []);

  const onPinch = useCallback((handler: (gesture: PinchGesture) => void) => {
    pinchHandlers.current.add(handler);
    return () => pinchHandlers.current.delete(handler);
  }, []);

  const onPullToRefresh = useCallback((handler: () => Promise<void>, threshold = 80) => {
    pullToRefreshHandler.current = { handler, threshold };
    return () => { pullToRefreshHandler.current = null; };
  }, []);

  const onLongPress = useCallback((handler: (gesture: LongPressGesture) => void, delay = 500) => {
    const entry = { handler, delay };
    longPressHandlers.current.add(entry);
    return () => longPressHandlers.current.delete(entry);
  }, []);

  return (
    <MobileInteractionContext.Provider value={{ isMobile, onSwipe, onPinch, onPullToRefresh, onLongPress }}>
      {children}
    </MobileInteractionContext.Provider>
  );
}

export function useMobileInteractions() {
  return useContext(MobileInteractionContext);
}

// Hook for swipe gestures on a specific element
export function useSwipeGesture(onSwipe: (direction: SwipeGesture['direction'], distance: number) => void) {
  const { isMobile } = useMobileInteractions();
  const elementRef = useRef<HTMLElement>(null);

  useEffect(() => {
    const el = elementRef.current;
    if (!isMobile || !el) return;

    const handleTouchStart = (e: TouchEvent) => {
      const touch = e.touches[0];
      if (!touch) return;
      el.dataset.touchStartX = String(touch.clientX);
      el.dataset.touchStartY = String(touch.clientY);
    };

    const handleTouchEnd = (e: TouchEvent) => {
      const rawX = el.dataset.touchStartX;
      const rawY = el.dataset.touchStartY;
      delete el.dataset.touchStartX;
      delete el.dataset.touchStartY;
      if (rawX === undefined || rawY === undefined) return;
      const touch = e.changedTouches[0];
      if (!touch) return;
      const dx = touch.clientX - Number(rawX);
      const dy = touch.clientY - Number(rawY);
      const distance = Math.hypot(dx, dy);

      if (distance > 30) {
        let direction: SwipeGesture['direction'];
        if (Math.abs(dx) > Math.abs(dy)) {
          direction = dx > 0 ? 'right' : 'left';
        } else {
          direction = dy > 0 ? 'down' : 'up';
        }
        onSwipe(direction, distance);
      }
    };

    const handleTouchCancel = () => {
      delete el.dataset.touchStartX;
      delete el.dataset.touchStartY;
    };

    el.addEventListener('touchstart', handleTouchStart, { passive: true });
    el.addEventListener('touchend', handleTouchEnd, { passive: true });
    el.addEventListener('touchcancel', handleTouchCancel, { passive: true });

    return () => {
      el.removeEventListener('touchstart', handleTouchStart);
      el.removeEventListener('touchend', handleTouchEnd);
      el.removeEventListener('touchcancel', handleTouchCancel);
    };
  }, [isMobile, onSwipe]);

  return elementRef;
}

// Hook for pinch-to-zoom on a specific element
export function usePinchGesture(onPinch: (scale: number, origin: { x: number; y: number }) => void) {
  const { isMobile } = useMobileInteractions();
  const elementRef = useRef<HTMLElement>(null);
  const initialDistanceRef = useRef<number | null>(null);
  const initialScaleRef = useRef(1);

  useEffect(() => {
    const el = elementRef.current;
    if (!isMobile || !el) return;

    const handleTouchStart = (e: TouchEvent) => {
      if (e.touches.length === 2) {
        const t1 = e.touches[0];
        const t2 = e.touches[1];
        initialDistanceRef.current = Math.hypot(t2.clientX - t1.clientX, t2.clientY - t1.clientY);
      }
    };

    const handleTouchMove = (e: TouchEvent) => {
      if (e.touches.length === 2 && initialDistanceRef.current !== null && initialDistanceRef.current > 0) {
        const t1 = e.touches[0];
        const t2 = e.touches[1];
        const currentDistance = Math.hypot(t2.clientX - t1.clientX, t2.clientY - t1.clientY);
        const scale = (initialScaleRef.current * currentDistance) / initialDistanceRef.current;
        const originX = (t1.clientX + t2.clientX) / 2;
        const originY = (t1.clientY + t2.clientY) / 2;
        onPinch(scale, { x: originX, y: originY });
      }
    };

    const handleTouchEnd = () => {
      initialDistanceRef.current = null;
    };

    el.addEventListener('touchstart', handleTouchStart, { passive: true });
    el.addEventListener('touchmove', handleTouchMove, { passive: true });
    el.addEventListener('touchend', handleTouchEnd, { passive: true });
    el.addEventListener('touchcancel', handleTouchEnd, { passive: true });

    return () => {
      el.removeEventListener('touchstart', handleTouchStart);
      el.removeEventListener('touchmove', handleTouchMove);
      el.removeEventListener('touchend', handleTouchEnd);
      el.removeEventListener('touchcancel', handleTouchEnd);
    };
  }, [isMobile, onPinch]);

  return elementRef;
}

// Hook for pull-to-refresh on a scrollable element
export function usePullToRefresh(onRefresh: () => Promise<void>, threshold = 80) {
  const { isMobile } = useMobileInteractions();
  const elementRef = useRef<HTMLElement>(null);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [pullDistance, setPullDistance] = useState(0);
  const pullDistanceRef = useRef(0);

  useEffect(() => {
    const el = elementRef.current;
    if (!isMobile || !el) return;

    let startY = 0;
    let isPulling = false;

    const handleTouchStart = (e: TouchEvent) => {
      const touch = e.touches[0];
      if (touch && el.scrollTop === 0) {
        startY = touch.clientY;
        isPulling = true;
      }
    };

    const handleTouchMove = (e: TouchEvent) => {
      if (!isPulling) return;
      const touch = e.touches[0];
      if (!touch) return;
      const distance = touch.clientY - startY;
      if (distance > 0) {
        e.preventDefault();
        const next = Math.min(distance, threshold * 1.5);
        pullDistanceRef.current = next;
        setPullDistance(next);
      }
    };

    const handleTouchEnd = async () => {
      if (isPulling && pullDistanceRef.current > threshold) {
        setIsRefreshing(true);
        try {
          await onRefresh();
        } finally {
          setIsRefreshing(false);
        }
      }
      isPulling = false;
      pullDistanceRef.current = 0;
      setPullDistance(0);
    };

    const handleTouchCancel = () => {
      isPulling = false;
      pullDistanceRef.current = 0;
      setPullDistance(0);
    };

    el.addEventListener('touchstart', handleTouchStart, { passive: true });
    el.addEventListener('touchmove', handleTouchMove, { passive: false });
    el.addEventListener('touchend', handleTouchEnd, { passive: true });
    el.addEventListener('touchcancel', handleTouchCancel, { passive: true });

    return () => {
      el.removeEventListener('touchstart', handleTouchStart);
      el.removeEventListener('touchmove', handleTouchMove);
      el.removeEventListener('touchend', handleTouchEnd);
      el.removeEventListener('touchcancel', handleTouchCancel);
    };
  }, [isMobile, onRefresh, threshold]);

  return { ref: elementRef, isRefreshing, pullDistance };
}

// Hook for long press on a specific element
export function useLongPress(onLongPress: (x: number, y: number) => void, delay = 500) {
  const { isMobile } = useMobileInteractions();
  const elementRef = useRef<HTMLElement>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    const el = elementRef.current;
    if (!isMobile || !el) return;

    const handleTouchStart = (e: TouchEvent) => {
      const touch = e.touches[0];
      if (!touch) return;
      if (elementRef.current) {
        elementRef.current.dataset.longPressStartX = String(touch.clientX);
        elementRef.current.dataset.longPressStartY = String(touch.clientY);
      }
      timerRef.current = setTimeout(() => {
        onLongPress(touch.clientX, touch.clientY);
      }, delay);
    };

    const handleTouchEnd = () => {
      if (timerRef.current) {
        clearTimeout(timerRef.current);
        timerRef.current = null;
      }
    };

    const handleTouchMove = (e: TouchEvent) => {
      // Cancel if moved too much
      const touch = e.touches[0];
      const startX = Number(elementRef.current?.dataset.longPressStartX ?? '0');
      const startY = Number(elementRef.current?.dataset.longPressStartY ?? '0');
      const distance = Math.hypot(touch.clientX - startX, touch.clientY - startY);
      if (distance > 10 && timerRef.current) {
        clearTimeout(timerRef.current);
        timerRef.current = null;
      }
    };

    el.addEventListener('touchstart', handleTouchStart, { passive: true });
    el.addEventListener('touchend', handleTouchEnd, { passive: true });
    el.addEventListener('touchcancel', handleTouchEnd, { passive: true });
    el.addEventListener('touchmove', handleTouchMove, { passive: true });

    return () => {
      el.removeEventListener('touchstart', handleTouchStart);
      el.removeEventListener('touchend', handleTouchEnd);
      el.removeEventListener('touchcancel', handleTouchEnd);
      el.removeEventListener('touchmove', handleTouchMove);
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, [isMobile, onLongPress, delay]);

  return elementRef;
}