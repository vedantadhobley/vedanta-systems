# Architecture

Current request paths, container wiring, and integration ownership.
Detailed behavior belongs in the topic contracts; deployment identities and
dated verification belong in the [release records](../deploy/releases/README.md).

For naming + cross-project conventions across the workspace, see
`~/workspace/proxy/CONVENTIONS.md`.

## Request paths

### Isolated joi candidate

The [paired release](../deploy/joi/README.md) uses three private networks
and the existing nginx-to-Express alias. Control supplies the separate
public Caddy instance. This branch does not activate a tunnel.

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
        ├─ /api/btop and aliases        → return 404 (including stream and health)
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

The candidate exposes Workspace, the project page and Found Footy.
Found Footy's provider is route-owned. Retired applications have no
provider or navigation entry. Remaining lazy-loading/provider work belongs
in the [frontend re-foundation plan](./plans/frontend-refoundation.md).

Found Footy's [live-data contract](./found-footy-live-data.md) owns snapshots,
targeted SSE, foreground recovery, and independent selected/current dates.
Its [media contract](./found-footy-media.md) owns overlay URLs and disclosure.
These boundaries are implemented; a universal connection framework and shared
dialog are not. The [active TODO](./todo.md) tracks remaining work and acceptance.

### Cross-project — the data plane

Express on `vedanta-systems-{env}-api` reaches other projects over the
`luv-{env}` shared docker network on luv.

**Pattern B (HTTP) — found-footy**, both environments:

| Caller | Callee | Purpose |
|---|---|---|
| `vs-{env}-api` | `found-footy-{env}-api:8081` | fixtures / search / event resolution — preserve the public projection |
| `vs-{env}-api` | `nats:4222` | live-feed bridge — subscribes `found-footy.<env>.>`, fans to SSE |
| `vs-{env}-api` | `garage:3900` | video/download — follows the Go API's 302 to a presigned Garage URL and re-streams the bytes (Garage isn't browser-reachable) |

The joi candidate has no direct database clients for Spin Cycle or
Long Exposure. Their historical project source and storage stay intact.
Never use the pre-migration live environment as a list of required peers.

### Portal-owned external data — GitHub contributions

The masthead requests `GET /api/github/contributions` on visible mount,
return to the tab and network recovery. It hides the graph until valid
data arrives and keeps the last graph if a later request fails. Animation
does not trigger network requests.

The [Express route](../src/server/routes/github.ts) queries GitHub GraphQL
for `vedantadhobley` only. It verifies the credential owner and projects
the account, fetch time and daily date, count and level. It sets
`Cache-Control: no-store`. The `X-Contributions-Cache` response header
describes each read.

| Header | Result |
|---|---|
| `hit` | The cached result is less than 15 minutes old. |
| `stale` | Return the last success immediately. If eligible, refresh in the background for the next read. |
| `refresh` | A cold read obtained a new result. Concurrent readers share the request. |
| `empty` | No usable result. HTTP 200 with an empty contributions list and null fetch time. |

The API limits a query to five seconds and pauses retries for a minute
after a failure. The next eligible read triggers another attempt.
`GITHUB_CONTRIBUTIONS_CACHE_FILE` selects the optional durable JSON file.
The API validates its contents on startup, preserves its original fetch
time and replaces it atomically after success. A write error leaves the
in-memory cache usable. Give each instance its own directory.

Use the API-only `GITHUB_TOKEN_FILE` on joi. The API reads that file at
startup. An invalid mount disables refresh. Development accepts
`GITHUB_TOKEN` when no file is selected and keeps a project-local Docker
cache volume. Keep credentials out of Vite, images, logs and browser
responses. Recreate the API after rotating a file mount.

### btop — native collection through Control and NATS

Only private dev uses `src/server/routes/btop.ts`. This repo has no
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

The explicit `BTOP_NODES` allowlist bounds inventory at private routing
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
| Express + project routers | `src/server/index.ts`, `src/server/routes/<project>.ts` | Found Footy HTTP and live feed, private dev monitoring only |
| GitHub contribution BFF | `src/server/routes/github.ts` | Fixed-user GraphQL projection; server-only token; 15-minute cache |
| Vite dev proxy | `vite.config.ts` | `/api/*` → `vedanta-systems-dev-api:3001` |
| OG card renderer | `src/server/og-card.ts` + `src/server/routes/found-footy.ts` | Runs in the existing API container; shares retained-target lookup with GUI links and includes video metadata only for available media. nginx blocks the public `/api/found-footy/og` path and routes crawlers internally. |

For agent-facing context that ties it together, start at `AGENTS.md`
(this repo) and `~/workspace/proxy/CONVENTIONS.md` (the workspace
contract).
