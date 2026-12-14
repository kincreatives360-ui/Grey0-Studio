/**
 * Utility for swapping and cleaning up object URLs created via URL.createObjectURL.
 */

/** Swap a stored blob: URL for a new one, revoking the old one if it was ours. */
export function swapBlobUrl<T extends string | null | undefined = string>(
  prevUrl: string | null | undefined,
  nextUrl: T,
): T {
  if (prevUrl && prevUrl.startsWith('blob:') && prevUrl !== nextUrl) {
    try {
      URL.revokeObjectURL(prevUrl);
    } catch {
      // ignore
    }
  }
  return nextUrl;
}

/** Revoke a blob URL if it is a valid blob: URL. */
export function revokeBlobUrl(url: string | null | undefined): void {
  if (url && url.startsWith('blob:')) {
    try {
      URL.revokeObjectURL(url);
    } catch {
      // ignore
    }
  }
}
