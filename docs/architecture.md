# Architecture

Current request paths, container wiring, and integration ownership.
Detailed behavior belongs in the topic contracts; deployment identities and
dated verification belong in the [release records](../deploy/releases/README.md).

For naming + cross-project conventions across the workspace, see
`~/workspace/proxy/CONVENTIONS.md`.

## Request paths

### Prod — public

```
browser
  → https://vedanta.systems  (TLS terminated at Cloudflare edge)
  → Cloudflare Tunnel  (cloudflared in ~/workspace/proxy/)
  → http://proxy-caddy:80  (Caddy on the proxy docker network)
  → reverse_proxy vedanta-systems-prod:3000  (caddy.d/public.caddy)
  → in-container nginx  (listening on :3000)
        ├─ /            and /assets/*   → /app/dist (Vite build, static)
        ├─ /api/*                       → vedanta-systems-prod-api:3001 (Express, project-internal network)
        ├─ /api/{found-footy,spin-cycle}/refresh[/...] → return 404
        ├─ /api/btop-{luv,joi}, .../    → return 404 (only /stream + /health exposed; standalone viewer not public)
        └─ User-Agent matches crawler   → error_page 418 → Express /api/found-footy/og (dynamic OG meta tags)
```

In prod, Caddy = outside vs-prod, nginx = inside vs-prod. Different
jobs, not a duplicated layer. Caddy owns the edge-scheme redirect and baseline
response headers. nginx owns application paths and marks public `/api/*`
requests as public before Express handles them. Its crawler-only internal
handoff to the card renderer does not carry that marker.

### Dev — tailnet

No nginx in dev. Vite owns same-origin /api proxying.

```
browser
  → http://vedanta-systems-dev.<base-domain>/        (Caddy → Vite dev server in vedanta-systems-dev:3000)
  → http://vedanta-systems-dev-api.<base-domain>/    (Caddy → vedanta-systems-dev-api:3001, direct, for curl testing)
```

Inside the dev frontend container, Vite's built-in proxy
(`vite.config.ts`) maps `/api/*` → `vedanta-systems-dev-api:3001`,
so the SPA stays same-origin. Vite and the direct dev-API Caddy route overwrite
`X-Vedanta-Public: 1`; Express uses that marker to reject internal-only webhook
routes. Shared-network service callers reach the API container directly and do
not receive the marker. If `/api/*` 502s in dev, that proxy
target is the first place to check — it was wrong recently (host
port that didn't exist; fixed in commit `62ba907`).

## Frontend runtime

The supported source/dev frontend exposes Workspace, Found Footy, and the
vedanta-systems page with both luv and joi btop monitors. About/resume, Spin
Cycle, and Long Exposure are removed from navigation and route rendering.
Their browser components and contexts remain as dormant source. Backend
routes/services, data, and dependencies remain configured unchanged and may
still run; this frontend cut does not retire those integrations. Photos is
planned, with no agreed content, storage, or upload contract. The development-only
[Legal Tender alpha](./legal-tender.md) adds `/workspace/legal-tender` inside
Workspace; its private-service and browser acceptance remain pending.

Legacy `/about/*` URLs replace-navigate to `/`; legacy
`/workspace/spin-cycle/*` and `/workspace/long-exposure/*` URLs replace-navigate
to `/workspace`. These redirects discard the old query and fragment rather
than rendering a removed surface or preserving a dead history entry.

The SPA lazy-loads its supported surfaces through `src/routes/found-footy.tsx`
and `src/routes/vedanta-systems.tsx`. Found Footy's provider and URL adapter load
with its browser. The btop route loads both monitors. Home/Workspace do not
import either route or the project-description Markdown/diagram renderer.
Spin Cycle's global provider is no longer mounted,
so it cannot start requests while a supported route is visible. The neutral
shell wrapper, shared geometry tokens, and opt-in viewport diagnostics are in
source. Found Footy's shared `DynamicRegion` preserves its results boundary
across commits. Dev fine-pointer sessions use a contained scroll surface above
navigation; touch sessions and production builds retain document scrolling.
The universal header scrolls inside either profile. See the
[shell contract](./plans/frontend-shell.md#current-layout-stability-transaction).
Remaining runtime and component migration belongs in the
[frontend re-foundation plan](./plans/frontend-refoundation.md).

The scope cut is source/dev only. It does not change the production frontend
or BFF; deployment remains a separate approved step documented in the release
records.

Found Footy's [live-data contract](./found-footy-live-data.md) owns snapshots,
targeted SSE, foreground recovery, and independent selected/current dates.
Its [media contract](./found-footy-media.md) owns overlay URLs and disclosure.
These boundaries are implemented; a universal connection framework and shared
dialog are not. The [active TODO](./todo.md) tracks remaining work and acceptance.

### Cross-project — the data plane

Express on `vedanta-systems-{env}-api` reaches other projects over the
`luv-{env}` shared docker network. Two shapes coexist:

**Pattern B (HTTP) — found-footy**, both environments:

| Caller | Callee | Purpose |
|---|---|---|
| `vs-{env}-api` | `found-footy-{env}-api:8081` | fixtures / search / event resolution — preserve the public projection |
| `vs-{env}-api` | `nats:4222` | live-feed bridge — subscribes `found-footy.<env>.>`, fans to SSE |
| `vs-{env}-api` | `garage:3900` | video/download — follows the Go API's 302 to a presigned Garage URL and re-streams the bytes (Garage isn't browser-reachable) |

**Pattern B (HTTP) — Legal Tender**, development only:

| Caller | Callee | Purpose |
|---|---|---|
| `vs-dev-api` | `legal-tender-dev-api:3000` | fixed, read-only candidate/evidence/source routes; preserve JSON bytes and source statuses |

The [Legal Tender integration contract](./legal-tender.md) owns the explicit
development mount, server-only configuration, route/query allowlist, body and
deadline bounds. The private reader joins `luv-dev` only; browser access stays
inside the existing frontend and BFF. No NATS or database integration is added.

**Pattern A (direct DB) — retained integrations without a supported frontend**:

| Caller | Callee | Network |
|---|---|---|
| `vs-{env}-api` | `spin-cycle-{env}-postgres` | `luv-{env}` |
| `vs-{env}-api` | `long-exposure-{env}-postgres` | `luv-{env}` |

Pattern B is required for new integrations. Modernizing the retained Pattern-A
routes is outside the supported frontend plan.

Found Footy has no direct MongoDB/MinIO peer. Long Exposure retains direct
Postgres access; Spin Cycle's HTTP-proxy migration is not active work. A future
scope decision must precede either migration. Legal Tender uses Pattern B
for its development-only alpha; production remains outside this integration.

### Portal-owned external data — GitHub contributions

The contribution masthead reads GitHub through the Express BFF:

```
browser
  → GET /api/github/contributions
  → vedanta-systems-{env}-api
  → GitHub GraphQL API (server-only GITHUB_TOKEN)
```

The route is fixed to `vedantadhobley`; it is not a general GitHub proxy.
It returns only contribution date, count, and level, caches the upstream
response for 15 minutes, and serves the last successful response if a
refresh fails. The classic PAT has only `read:user`, which includes
publicized private contribution counts but grants no repository-content or
write access. Never pass this credential through a `VITE_*` variable:
Vite substitutes those values into the public browser bundle.

### btop — native collection through Control and NATS

Both production and dev use `src/server/routes/btop.ts`. This repo has no
collector service, host-port binding, or host-gateway proxy.

```text
node-local exporter -> private HTTP/SSE on the compute network
  -> owning control-plane relay -> Core NATS btop.<node>.frame
  -> Express in-memory reconstruction
  -> /api/btop/<node>/{health,stream}
  -> browser
```

All legacy collectors and proxies are removed. There is one native exporter per physical node, no
development/production duplication, and no browser-to-node or node-to-NATS
connection. Each node's owning Control relay handles publication; the luv
path uses a private Unix socket rather than TCP. See the
[btop integration contract](./btop.md).

The explicit `BTOP_NODES` allowlist bounds inventory at both public routing
and NATS ingest. Publications cannot allocate an unconfigured node. Offline
entries remain visible for configured, powered-down nodes. This is inventory
control, not publisher authentication; credential preparation and its deferred
rollout are documented in the [btop contract](./btop.md).

## Network model

| Network | Purpose | Who's on it |
|---|---|---|
| `proxy` | HTTP ingress through workspace Caddy | `vs-prod`, `vs-dev`, `vs-dev-api` (NOT `vs-prod-api` — see below) |
| `luv-prod` / `luv-dev` | Cross-project data plane (DB, internal API) | `vs-{env}-api` only |
| `vedanta-systems-prod` / `vedanta-systems-dev` | Project-internal | `vs-{env}` ↔ `vs-{env}-api` only |

**Why `vs-prod-api` is NOT on `proxy`.** Intentional. In prod, the API is
reached only via in-container nginx (`/api/*` → `vedanta-systems-prod-api:3001`)
over the project-internal `vedanta-systems-prod` network. The browser path is
same-origin and does not require CORS, although Express currently enables
wildcard CORS globally. There is no public Caddy hostname for the production
API. The dev API *is* on
`proxy` because direct access via `vedanta-systems-dev-api.<base-domain>`
is useful for poking endpoints with curl during development.

## Container shape (per workspace conventions)

```
vedanta-systems-{prod,dev}            frontend — nginx (prod only) + Vite-built SPA
vedanta-systems-{prod,dev}-api        Express BFF
```

Per `~/workspace/proxy/CONVENTIONS.md`, the bare `vedanta-systems-{env}`
name (no `-frontend` suffix) is the documented exception — it's the
only frontend in the workspace.

## Where the layers are configured

| Layer | File | Notes |
|---|---|---|
| Cloudflare tunnel ingress | `~/.cloudflared/config.yml` (host-side) | `vedanta.systems` → `http://proxy-caddy:80` |
| Caddy public host | `~/workspace/proxy/caddy/caddy.d/public.caddy` | Edge-scheme redirect, baseline response headers, then the `vedanta.systems` frontend |
| Caddy dev tailnet hosts | `~/workspace/proxy/caddy/caddy.d/vedanta-systems.caddy` | `vedanta-systems-dev.<base-domain>` + `vedanta-systems-dev-api.<base-domain>` |
| In-container nginx | `nginx.conf` | Crawler routing, internal webhook 404s, SSE/range handling |
| Express + project routers | `src/server/index.ts`, `src/server/routes/<project>.ts` | Per-project routers (found-footy Pattern B; spin-cycle/long-exposure Pattern A) and the NATS-backed btop router in both environments |
| Legal Tender dev BFF | `src/server/routes/legal-tender.ts` | Explicit development mount at `/api/legal-tender`; byte-preserving HTTP reader adapter |
| GitHub contribution BFF | `src/server/routes/github.ts` | Fixed-user GraphQL projection; server-only token; 15-minute cache |
| Vite dev proxy | `vite.config.ts` | `/api/*` → `vedanta-systems-dev-api:3001` |
| OG card renderer | `src/server/og-card.ts` + `src/server/routes/found-footy.ts` | Runs in the existing API container; shares retained-target lookup with GUI links and includes video metadata only for available media. nginx blocks the public `/api/found-footy/og` path and routes crawlers internally. |

For agent-facing context that ties it together, start at `AGENTS.md`
(this repo) and `~/workspace/proxy/CONVENTIONS.md` (the workspace
contract).
