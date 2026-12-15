// Centralized viewport / breakpoint utilities.
// Single source of truth for the mobile/desktop breakpoint.

export const MOBILE_BREAKPOINT = 919; // max-width in px for mobile layout
export const MOBILE_QUERY = `(max-width: ${MOBILE_BREAKPOINT}px)`;

export type ViewportMode = 'mobile' | 'desktop';

export function useViewportMode(): ViewportMode {
  if (typeof window === 'undefined') return 'desktop';
  return window.matchMedia(MOBILE_QUERY).matches ? 'mobile' : 'desktop';
}

export function isMobile(): boolean {
  if (typeof window === 'undefined') return false;
  return window.matchMedia(MOBILE_QUERY).matches;
}

export function addViewportListener(callback: (isMobile: boolean) => void): () => void {
  if (typeof window === 'undefined') return () => {};
  const query = window.matchMedia(MOBILE_QUERY);
  const handler = () => callback(query.matches);
  query.addEventListener('change', handler);
  return () => query.removeEventListener('change', handler);
}