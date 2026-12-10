// The API's address comes only from VITE_API_BASE_URL (set in .env; see README → Backend API).
//
// Development: the browser always calls the dev server's own /api, which proxies to that address
// (vite.config.ts). Same origin means the API's session cookies are first-party: no browser blocks
// them, unlike a call from localhost to the tunnel's domain.
// Production: VITE_API_BASE_URL, which must be on the store's own site; empty means /api on the
// store's host (a reverse proxy in front of the API).
export const SAME_ORIGIN_API_PREFIX = "/api";

export function resolveApiBaseUrl(dev: boolean, configured: string | undefined) {
  const base = configured?.trim().replace(/\/+$/, "") ?? "";
  return dev || !base ? SAME_ORIGIN_API_PREFIX : base;
}

export const API_BASE_URL: string = resolveApiBaseUrl(
  import.meta.env.DEV,
  import.meta.env.VITE_API_BASE_URL,
);

/** The API sends amounts without a currency; the store trades in Kenyan shillings. */
export const STORE_CURRENCY = "KES";

/**
 * Makes an image path returned by the API absolute; absolute URLs pass through unchanged. A
 * relative path is resolved against the API base, which itself may be relative to the page.
 */
export function resolveApiAssetUrl(
  path: string | null | undefined,
  pageOrigin: string | undefined = typeof window === "undefined"
    ? undefined
    : window.location.origin,
): string | undefined {
  if (!path) return undefined;
  try {
    const base = new URL(`${API_BASE_URL}/`, pageOrigin);
    return new URL(path, base).toString();
  } catch {
    return undefined;
  }
}
