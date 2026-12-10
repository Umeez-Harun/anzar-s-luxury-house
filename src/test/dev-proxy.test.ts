import { describe, expect, it } from "vitest";
import { devProxyTarget, rewriteSetCookieForLocalhost } from "@/lib/dev-proxy";
import { resolveApiAssetUrl, resolveApiBaseUrl } from "@/lib/config";

describe("dev proxy cookies", () => {
  it("makes a cross-site session cookie work first-party on http://localhost", () => {
    expect(
      rewriteSetCookieForLocalhost(
        "AccessToken=abc; Domain=api.example.com; Path=/; Secure; HttpOnly; SameSite=None; Partitioned",
      ),
    ).toBe("AccessToken=abc; Path=/; HttpOnly; SameSite=Lax");
  });

  it("leaves Lax and Strict cookies' SameSite alone", () => {
    expect(rewriteSetCookieForLocalhost("guestID=1; path=/; secure; samesite=strict")).toBe(
      "guestID=1; path=/; samesite=strict",
    );
  });

  it("keeps Secure on __Host- and __Secure- cookies, which require it", () => {
    expect(rewriteSetCookieForLocalhost("__Host-t=1; Path=/; Secure; SameSite=None")).toBe(
      "__Host-t=1; Path=/; Secure; SameSite=None",
    );
  });

  it("keeps the cookie value and expiry intact", () => {
    expect(
      rewriteSetCookieForLocalhost("R=a=b; Expires=Thu, 10 Dec 2026 20:19:12 GMT; Secure"),
    ).toBe("R=a=b; Expires=Thu, 10 Dec 2026 20:19:12 GMT");
  });
});

describe("dev proxy target", () => {
  it("splits the configured address into origin and path", () => {
    expect(devProxyTarget("https://api.example.com/api/")).toEqual({
      origin: "https://api.example.com",
      basePath: "/api",
    });
  });

  it("proxies nothing when the address is missing or relative", () => {
    expect(devProxyTarget(undefined)).toBeNull();
    expect(devProxyTarget("/api")).toBeNull();
  });
});

describe("API base URL", () => {
  it("is always the same-origin /api in development", () => {
    expect(resolveApiBaseUrl(true, "https://api.example.com/api")).toBe("/api");
  });

  it("uses the configured address in production, or /api when it is empty", () => {
    expect(resolveApiBaseUrl(false, "https://api.example.com/api/")).toBe(
      "https://api.example.com/api",
    );
    expect(resolveApiBaseUrl(false, " ")).toBe("/api");
  });

  it("resolves relative image paths against the page when the base is relative", () => {
    expect(resolveApiAssetUrl("images/a.jpg", "http://localhost:8080")).toBe(
      "http://localhost:8080/api/images/a.jpg",
    );
    expect(resolveApiAssetUrl("https://cdn.example.com/a.jpg", "http://localhost:8080")).toBe(
      "https://cdn.example.com/a.jpg",
    );
    expect(resolveApiAssetUrl(null)).toBeUndefined();
  });
});
