# SocietyHub — Web app

The web front end of SocietyHub, a multi-tenant platform for running housing societies.
The API, design documents and project status live in
[SocietyHubBackend](https://github.com/BharAnjali/SocietyHubBackend).

## Stack
React 19 · TypeScript · Vite · Tailwind CSS 4 · TanStack Query · React Router 7 ·
React Hook Form + Zod · Lucide icons · Recharts · Vitest + Testing Library

## Run it locally

Start the API first (see the backend README), then:

```bash
npm ci
npm run dev        # http://localhost:5173
```

The dev server proxies `/api` to `http://localhost:3000`, so the browser only ever talks to one
origin and the session cookies stay first-party (`SameSite=Strict`). Set `VITE_API_PROXY` in
`.env` if the API runs elsewhere. In hosting, Vercel rewrites `/api` the same way.

Demo accounts are listed in the backend README.

## Deploying

`vercel.json` builds the app and rewrites `/api/*` and `/socket.io/*` to the API on Render, so
the browser talks to one origin. If your Render service has a different address than
`societyhub-api.onrender.com`, change both destinations. Hosted builds use long-polling for
live updates, because Vercel's rewrites cannot carry WebSockets. The full guide is
[DEPLOYMENT.md](https://github.com/BharAnjali/SocietyHubBackend/blob/main/docs/DEPLOYMENT.md)
in the backend repository.

For a public demo, set `VITE_DEMO_PASSWORD` in Vercel to the demo accounts' password (and
`DEMO_READONLY_EMAILS=@greenvalley.demo,@sunrise.demo` on the API, so they are read-only). The
sign-in page then offers one-click "Try as …" buttons. Without it, no demo buttons are shown.

`Dockerfile` + `nginx.conf` build an image that serves the app and proxies the API to an `api`
container; the backend's `docker-compose.yml` (`--profile full`) runs the whole stack.

## How access works in the UI
- The session lives in HttpOnly cookies; the app never sees or stores a token. A 401 triggers
  one shared refresh, then the original request is retried.
- For the society in the URL, the app loads the user's permission map
  (`/me/societies/:id/access`). Navigation items, buttons and routes declare the permissions they
  need and are hidden when the user lacks them. This is convenience only — the API enforces the
  same rules on every request, and any 403 makes the app refetch the permission map.

## Scripts
```bash
npm test           # Vitest
npm run lint
npm run typecheck
npm run build
```

## Structure
```
src/
  components/ui/     buttons, fields, dialog, table, badges, states
  components/layout/ logo, society plaque (switcher)
  contexts/          session and per-society access
  features/          auth, account, societies, dashboard, memberships, permissions, platform, audit
  layouts/           app shell, society / platform / personal / auth layouts
  routes/            router and guards
  services/          API client, query client, shared types
  styles/            design tokens (Tailwind theme)
```
