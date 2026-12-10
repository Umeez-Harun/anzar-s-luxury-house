<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.

## What Lovable manages

Rules outside this block are the project's own. Change the pieces below in
Lovable, not by hand. With the [Lovable MCP](https://mcp.lovable.dev)
connected, `send_message` asks Lovable to do it; otherwise ask the user to
use the editor.

- **Database.** Do not add or edit `supabase/migrations/` or `drizzle/`.
  Ask Lovable to change the schema.
- **Generated files.** Do not edit a file whose header says it is automatically
  generated.
- **AI gateway.** Keep model calls on Lovable's gateway, and keep
  `LOVABLE_API_KEY` out of browser code.
- **Connectors.** Lovable provides native connectors. `list_connectors` shows
  which are enabled; `add_connector` only returns the dashboard link. When a
  connector is enabled, calls go through the connector gateway and need
  `LOVABLE_API_KEY`. When Lovable does not provide one, users can bring their
  own key and store it in Secrets.
- **Secrets.** Lovable manages them. Do not put secret values in the repo.
<!-- LOVABLE:END -->

## Application architecture
- Storefront and atelier data come from the ECom API (see `docs/api/ENDPOINTS.md`). Every call goes through the one client in `src/lib/api/client.ts` (cookies via `credentials: "include"`, `X-Requested-With: fetch` on state-changing calls, one `ApiError` type, 401 → refresh once, then sign-out), because the session lives in the API's HttpOnly cookies.
- The API's address lives only in `VITE_API_BASE_URL` (committed `.env`); `src/lib/config.ts` turns it into `API_BASE_URL`. In development the client always calls the same-origin `/api`, which the Vite dev server proxies to that address (`vite.config.ts`, cookie rewrite in `src/lib/dev-proxy.ts`), because the session cookies of an API on another site are third-party and browsers drop them. In production the API must be on the store's site or behind `/api` on its host (README → Backend API).
- Make cookie-bearing calls in the browser only (React Query hooks in `src/lib/api/queries.ts`), never in SSR loaders or server functions, because the server would send none of the user's cookies.
- Never store session tokens or the guest id in localStorage/sessionStorage; the guest cart rides on the API's guestID cookie.
- Keep request/response types in `src/lib/api/types.ts`, field-for-field from `docs/api/swagger.json`, and pure request builders in `src/lib/contracts.ts`, so forms match the API contract.
- Show API errors with `FormError` / `FieldError` (`src/components/ErrorText.tsx`) or `toastError` (`src/lib/notify.ts`): message, the API's `hint`, field errors on their inputs, and the trace reference for 5xx.
- Frontend failures never reach users raw: route `errorComponent`s and `SectionBoundary` (`src/components/ErrorScreen.tsx`) catch crashes, the global QueryCache/MutationCache handlers (`src/lib/api/query-client.ts`) toast failures (mark a mutation `meta: { inlineError: true }` when its form shows the error), `GlobalErrorListener` catches window errors and unhandled rejections, and `logError` (`src/lib/log.ts`) logs to the console in development only.
- Keep customer-facing shopping routes separate from the owner management route (`/admin`, Admin role only), because owner operations are not part of customer account flows.
