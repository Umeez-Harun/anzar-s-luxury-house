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

### Changing the API address for deployment

The API's base URL is read in one place, `src/lib/config.ts`, from the `VITE_API_BASE_URL`
environment variable (it must end in `/api`). Without it, the development tunnel is used.

1. Copy `.env.example` to `.env.local` (or set the variable in your host's build settings).
2. Set `VITE_API_BASE_URL=https://your-api.example.com/api`.
3. Rebuild (`bun run build`): Vite inlines the value at build time.

The API must allow the site's exact origin with credentials (CORS `AllowCredentials`, the backend's
`Cors:Origins` setting) and send its cookies as `SameSite=None; Secure`. Browsers that block
third-party cookies (Safari) may still drop them unless the API is served from the same site as the
store, for example `api.yourdomain.com` next to `yourdomain.com`.

### Local development

The backend currently allows `http://localhost:8080` only, so run the dev server on that origin:

```sh
bun install
bun run dev        # http://localhost:8080
bun run build      # production build
bun run lint
bunx tsc --noEmit  # type check
bunx vitest run    # tests
```
