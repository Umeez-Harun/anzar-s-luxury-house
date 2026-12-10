# Anzar’s Luxury House

Build the single-vendor luxury storefront and admin management portal for Anzar's according to the attached architecture document.

Brand name: Anzar's.

I like the typography of prada , the organization of louis vuitton, but our site will not have pics that cover the whole width of the site, u know what i mean.

the landing page should be of categories page, where one selects the category they want then redirected to listings of that category

This project was built with [Lovable](https://lovable.dev).

## Build with Lovable

Continue developing this project in the [Lovable editor](https://lovable.dev/projects/9ade058c-8f14-41ed-9ed1-a737e0c714c3).

- **Ship faster**: describe what you want to build and Lovable handles the code.
- **Stay in sync**: every change made in Lovable is committed straight to this repository.
- **Full ownership**: this code is yours. Push to `main` on GitHub and your changes sync back into Lovable, ready for your next prompt.

## Development

Prefer working locally? You need Node.js and npm — [install with nvm](https://github.com/nvm-sh/nvm#installing-and-updating).

```sh
git clone <this-repository-url>
cd <repository-name>
npm i
npm run dev
```

## Backend API

The store reads and writes all of its data through the ECom API. The endpoints the app uses, and
how it calls them, are listed in [`docs/api/ENDPOINTS.md`](docs/api/ENDPOINTS.md).

### Where the API's address lives

Only in `VITE_API_BASE_URL`, set in the committed `.env` (the development tunnel). To use another
address on your machine, copy `.env.example` to `.env.local` and set it there; Vite inlines the
value at build time. It is not a secret.

### Local development: the `/api` proxy

The session lives in the API's HttpOnly cookies. Called from `http://localhost:8080`, an API on
another site (the ngrok tunnel) is third-party, and browsers block or drop its cookies: sign-in
then "succeeds" but `/Auth/me` answers 401. So in development the browser never calls the tunnel:

- the app calls `/api/...` on the dev server itself (`src/lib/config.ts`);
- the dev server forwards `/api` to `VITE_API_BASE_URL` (`vite.config.ts`, with `changeOrigin`,
  TLS checks on, and the `ngrok-skip-browser-warning` header);
- it rewrites each `Set-Cookie` for `http://localhost` (`src/lib/dev-proxy.ts`): no `Domain`, no
  `Secure`, and `SameSite=None` becomes `Lax`, so the cookies are ordinary first-party cookies.

Run the dev server on `http://localhost:8080` (the port the backend's CORS setting allows):

```sh
bun install
bun run dev        # http://localhost:8080
bun run build      # production build
bun run lint
bunx tsc --noEmit  # type check
bunx vitest run    # tests
```

### Production: keep the API on the store's site

The proxy above exists only in development. In production the browser must also see the API as
first-party, or sign-in fails the same way (Safari and Firefox block third-party cookies, and so
does Chrome in many setups). Either:

1. **Serve the API from the same site**, e.g. the store at `anzars.com` and the API at
   `api.anzars.com`, and set `VITE_API_BASE_URL=https://api.anzars.com/api`. The API must allow the
   store's exact origin with credentials (`Cors:Origins`) and send its cookies `Secure` with
   `SameSite=Lax` (or `None`); or
2. **Put a reverse proxy in front of the API at `/api` on the store's own host** (the hosting
   platform's routing rules or a small edge function) and leave `VITE_API_BASE_URL` empty: the app
   then calls `/api` on its own origin, and no CORS is needed. The proxy must pass `Set-Cookie`
   through and not set a different cookie `Domain`.

Pointing a production build at a tunnel or any API on another site brings the sign-in bug back.

