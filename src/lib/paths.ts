// Client-side Vite environment: video and animation exports run in-browser
// via WebCodecs, Mediabunny, and gifenc without requiring a Node backend.
export const BASE_PATH = (typeof process !== 'undefined' && process.env?.NEXT_PUBLIC_BASE_PATH) || '';
export const IS_STATIC_EXPORT = true;

// Resolve a bundled-asset URL against the deploy basePath. Only rewrites
// app-absolute paths ("/3d/..."); blob:/data:/http: URLs — user uploads and
// remote assets — are returned untouched.
export function asset(url: string): string {
  return url.startsWith('/') ? `${BASE_PATH}${url}` : url;
}
