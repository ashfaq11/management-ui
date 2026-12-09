# Management Manager - web UI (Angular).  

Angular 22 standalone-components app for the `management-backend` API: sign in, appointments, new-customer onboarding,
customer history and editing, appointment rescheduling, therapists & services with edit (admin), user accounts and password reset (admin), change-own-password, monthly reports (admin), payroll with payslip PDF download (admin).

```bash
npm install
ng serve          # http://localhost:4200 - proxies /api to http://localhost:8080 (proxy.conf.json)
ng build          # dist/management-ui
```

Checks (also run by CI): `npm run lint`, `npm run test:ci` (Vitest + jsdom), `npm run build` (enforces the bundle budgets).
Lint warnings about labels and click handlers in templates are an accessibility worklist, not a gate yet.

Shared pieces worth knowing: `shared/done-dialog.ts` (the "payment / sale complete" popup with print, preview, download and share),
`shared/pdf-actions.ts`, `shared/confirm.ts`, `shared/toast.ts`. `core/http.ts` retries failed GETs (never writes) and explains
a 401 sign-out; unexpected errors show a toast through the global error handler in `app.config.ts`.

Run the backend first (set `MANAGEMENT_CORS_ORIGINS` there if the UI is served from anything but `localhost:4200`).

## Configuration: `public/config.json`
Read at start-up, so the same build runs anywhere. `apiBase` is `/api` by default (same host, reverse-proxied) or the full
`https://...` URL of the API. When the API is on another origin, add this site's address to the API's `MANAGEMENT_CORS_ORIGINS`.
Plain `http://` is only honoured for `localhost`, so a mistyped config can never send logins over the open internet.

## Deploy free on Vercel (current)
`vercel.json` holds everything: build `npm run build`, output `dist/management-ui/browser`, every unknown path answered with
`index.html`, the security headers, and **`/api/*` forwarded to the backend** (`https://spa.13.205.155.148.sslip.io/api`) -- so
the browser only ever talks to this site, `config.json` stays at `/api`, and the API needs no CORS entry.
Vercel -> Add New -> Project -> import `management-ui` -> Deploy (no settings to change). Every push to `main` redeploys.
To move the API, change the `/api/:path*` destination in `vercel.json`.

## Deploy free on Cloudflare Pages
1. Cloudflare dashboard -> Workers & Pages -> Create -> Pages -> **Connect to Git** -> `management-ui`.
2. Build command `npm ci && npm run build`, output directory `dist/management-ui/browser`, environment variable `NODE_VERSION` = `22`.
3. Put your API address in `public/config.json` (`{ "apiBase": "https://<your-api>/api" }`), commit and push; every push to `main` redeploys.
4. Add the resulting `https://<project>.pages.dev` address to the API's `MANAGEMENT_CORS_ORIGINS`.

Pages serves `index.html` for unknown paths (so reloading `/payroll` works) and applies `public/_headers`: security headers, a
Content-Security-Policy (scripts and styles from this site only; API calls to `https:` hosts), no-cache for `index.html` and
`config.json`, immutable caching for hashed assets. Without Git: `npm run build && npx wrangler pages deploy dist/management-ui/browser --project-name management-ui`
(needs a Cloudflare API token). Other static hosts work too (Netlify honours `_headers`; for GitHub Pages or S3 add an
`index.html` -> 404 fallback and set the headers at the host).

The bearer token is kept in `sessionStorage` (cleared when the tab closes); an expired token sends you back to the login page.

## Self-hosting behind your own proxy (e.g. Caddy)
Serve `dist/management-ui/browser` and reverse-proxy `/api` to the backend; leave `apiBase` at `/api` (no CORS needed):

```
management.example.com {
  handle /api/* { reverse_proxy localhost:8080 }
  handle { root * /srv/management-ui ; try_files {path} /index.html ; file_server }
}
```
