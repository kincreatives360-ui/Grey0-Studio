import { useEffect, useRef, type RefObject } from 'react';

const FOCUSABLE_SELECTOR =
  'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

/**
 * Traps Tab focus inside a modal/popover container, handles Escape to close,
 * and restores focus to the previously focused element on unmount.
 */
export function useFocusTrap(
  containerRef: RefObject<HTMLElement | null>,
  options: { active?: boolean; onEscape?: () => void; autoFocus?: boolean } = {},
): void {
  const { active = true, onEscape, autoFocus = true } = options;
  const onEscapeRef = useRef(onEscape);
  onEscapeRef.current = onEscape;

  useEffect(() => {
    if (!active) return;
    const container = containerRef.current;
    if (!container) return;

    if (!container.hasAttribute('tabindex')) {
      container.tabIndex = -1;
    }
    const prevFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;

    const getFocusables = () =>
      Array.from(container.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)).filter((el) => {
        if (el === document.activeElement) return true;
        const ti = el.getAttribute('tabindex');
        if (ti !== null && (!/^-?\d+$/.test(ti.trim()) || Number(ti) < 0)) return false;
        if (el.closest('[hidden], [inert], fieldset[disabled]')) return false;
        const style = window.getComputedStyle(el);
        return style.display !== 'none' && style.visibility !== 'hidden';
      });

    if (autoFocus && !container.contains(document.activeElement)) {
      const first = getFocusables()[0];
      (first ?? container).focus();
    }

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && onEscapeRef.current) {
        e.preventDefault();
        e.stopPropagation();
        onEscapeRef.current();
        return;
      }
      if (e.key !== 'Tab') return;
      const focusables = getFocusables();
      if (focusables.length === 0) {
        e.preventDefault();
        container.focus();
        return;
      }
      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      if (e.shiftKey) {
        if (document.activeElement === first || !container.contains(document.activeElement)) {
          e.preventDefault();
          last.focus();
        }
      } else {
        if (document.activeElement === last || !container.contains(document.activeElement)) {
          e.preventDefault();
          first.focus();
        }
      }
    };

    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      const activeEl = document.activeElement;
      const shouldRestore = !activeEl || activeEl === document.body || container.contains(activeEl);
      if (shouldRestore && prevFocus && typeof prevFocus.focus === 'function' && document.contains(prevFocus)) {
        prevFocus.focus();
      }
    };
  }, [active, autoFocus, containerRef]);
}
