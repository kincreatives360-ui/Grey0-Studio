/**
 * Utility for swapping and cleaning up object URLs created via URL.createObjectURL.
 */

import { deleteStoredMediaByUrl } from './persistedMedia';

/** Swap a stored blob: URL for a new one, revoking the old one if it was ours. */
export function swapBlobUrl<T extends string | null | undefined = string>(
  prevUrl: string | null | undefined,
  nextUrl: T,
): T {
  if (prevUrl && prevUrl.startsWith('blob:') && prevUrl !== nextUrl) {
    deleteStoredMediaByUrl(prevUrl);
    try {
      URL.revokeObjectURL(prevUrl);
    } catch {
      // ignore
    }
  }
  return nextUrl;
}
