// Used by vite.config.ts (Node) for the development /api proxy, and by the tests. Plain string
// work only: no browser or Node APIs.

/**
 * Makes a Set-Cookie from the API work on http://localhost through the dev proxy:
 * - Domain is dropped, so the cookie belongs to localhost (a tunnel's domain would be rejected);
 * - Secure is dropped (the dev server is plain http), and with it SameSite=None, which browsers
 *   reject without Secure, becomes Lax: the proxy makes the API same-origin, so Lax is enough;
 * - Partitioned is dropped, as it requires Secure.
 * `__Secure-`/`__Host-` cookies must stay Secure; browsers accept that on localhost.
 */
export function rewriteSetCookieForLocalhost(cookie: string): string {
  const [pair = "", ...attributes] = cookie.split(";").map((part) => part.trim());
  const mustStaySecure = /^__(Secure|Host)-/.test(pair);
  const kept = attributes
    .filter((attribute) => !/^domain=/i.test(attribute))
    .filter((attribute) => mustStaySecure || !/^(secure|partitioned)$/i.test(attribute))
    .map((attribute) =>
      !mustStaySecure && /^samesite=none$/i.test(attribute) ? "SameSite=Lax" : attribute,
    );
  return [pair, ...kept].filter(Boolean).join("; ");
}

/**
 * Where the dev proxy sends /api/…: the configured API's origin, with /api replaced by the
 * configured path. Null when the address is missing or not absolute (then nothing is proxied).
 */
export function devProxyTarget(configured: string | undefined) {
  if (!configured?.trim()) return null;
  try {
    const url = new URL(configured.trim());
    return { origin: url.origin, basePath: url.pathname.replace(/\/+$/, "") };
  } catch {
    return null;
  }
}
