// @lovable.dev/vite-tanstack-config already includes the following — do NOT add them manually
// or the app will break with duplicate plugins:
//   - TanStack devtools (dev-only, first), tanstackStart, viteReact, tailwindcss, tsConfigPaths,
//     nitro (build-only using cloudflare as a default target), VITE_* env injection, @ path alias,
//     React/TanStack dedupe, error logger plugins, and sandbox detection (port/host/strictPort).
// Never set ssr.external or resolve.external: the Worker has no runtime module resolution, so
// the build fails. Never add compression (compressPublicAssets, vite-plugin-compression):
// hosting already compresses at the edge.
// You can pass additional config via defineConfig({ vite: { ... }, etc... }) if needed.
import { loadEnv } from "vite";
import { defineConfig } from "@lovable.dev/vite-tanstack-config";
import { devProxyTarget, rewriteSetCookieForLocalhost } from "./src/lib/dev-proxy";

// Development only: the browser calls /api on the dev server, which forwards to VITE_API_BASE_URL.
// Same origin keeps the API's session cookies first-party (see src/lib/config.ts).
const target = devProxyTarget(loadEnv("development", process.cwd(), "VITE_")["VITE_API_BASE_URL"]);

export default defineConfig({
  tanstackStart: {
    // Redirect TanStack Start's bundled server entry to src/server.ts (our SSR error wrapper).
    // nitro/vite builds from this
    server: { entry: "server" },
  },
  vite: {
    server: {
      proxy: target
        ? {
            "/api": {
              target: target.origin,
              changeOrigin: true,
              secure: true,
              // Free ngrok tunnels answer with an HTML warning page without this header.
              headers: { "ngrok-skip-browser-warning": "true" },
              rewrite: (path) => `${target.basePath}${path.slice("/api".length)}`,
              configure: (proxy) => {
                proxy.on("proxyRes", (response) => {
                  const cookies = response.headers["set-cookie"];
                  if (cookies) {
                    response.headers["set-cookie"] = cookies.map(rewriteSetCookieForLocalhost);
                  }
                });
              },
            },
          }
        : {},
    },
  },
});
