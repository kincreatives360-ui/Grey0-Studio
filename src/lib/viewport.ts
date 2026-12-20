// Centralized viewport / breakpoint utilities.
// Single source of truth for the mobile/desktop breakpoint.

export const MOBILE_BREAKPOINT = 919; // max-width in px for mobile layout
export const MOBILE_QUERY = `(max-width: ${MOBILE_BREAKPOINT}px)`;

export type ViewportMode = 'mobile' | 'desktop';