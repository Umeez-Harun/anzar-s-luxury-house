// The only place the API's address lives. Override it per environment with VITE_API_BASE_URL
// (see .env.example and README); the fallback is the development tunnel.
const FALLBACK_API_BASE_URL = "https://musky-flashily-clean.ngrok-free.dev/api";

export const API_BASE_URL: string = (
  import.meta.env.VITE_API_BASE_URL?.trim() || FALLBACK_API_BASE_URL
).replace(/\/+$/, "");

/** The API sends amounts without a currency; the store trades in Kenyan shillings. */
export const STORE_CURRENCY = "KES";

/** Makes an image path returned by the API absolute; absolute URLs pass through unchanged. */
export function resolveApiAssetUrl(path: string | null | undefined): string | undefined {
  if (!path) return undefined;
  try {
    return new URL(path, `${API_BASE_URL}/`).toString();
  } catch {
    return undefined;
  }
}
