# Deploy notes — what changes outside this repo

The application code is contained in this repo. Cross-project ingress belongs
to `~/workspace/proxy/`; workspace topology and recovery ownership belong to
`~/workspace/vedanta-dhobley/`. This file records only the vedanta-systems
slice and points to those authorities.

At the 2026-08-20 audit, nonsecret Cloudflare tunnel configuration still lived
under untracked `~/.cloudflared/`. That is a recovery gap, not the target
convention. Move nonsecret configuration into the proxy stack and keep only
credentials in a declared gitignored data path.

## 1. Caddy routes (luv)

The Caddy config on luv is split per-project. vedanta-systems is special
because it owns both the public Cloudflare entry point and a dev tailnet
route — these live in two different files:

```
~/workspace/proxy/caddy/caddy.d/public.caddy            # Cloudflare entry (vedanta.systems)
~/workspace/proxy/caddy/caddy.d/vedanta-systems.caddy   # dev tailnet routes
```

Reference content (current source of truth is the files above):

```caddy
# in caddy.d/public.caddy
http://vedanta.systems, http://www.vedanta.systems {
    @edge_https header X-Forwarded-Proto https

    handle @edge_https {
        header {
            -Server
            Strict-Transport-Security "max-age=31536000; includeSubDomains"
            X-Content-Type-Options "nosniff"
            Referrer-Policy "strict-origin-when-cross-origin"
            X-Frame-Options "DENY"
            Permissions-Policy "camera=(), microphone=(), geolocation=()"
        }
        reverse_proxy vedanta-systems-prod:3000
    }

    handle {
        redir https://{host}{uri} permanent
    }
}

# in caddy.d/vedanta-systems.caddy
http://vedanta-systems-dev.{$BASE_DOMAIN}     { reverse_proxy vedanta-systems-dev:3000 }
http://vedanta-systems-dev-api.{$BASE_DOMAIN} {
    reverse_proxy vedanta-systems-dev-api:3001 {
        header_up X-Vedanta-Public "1"
    }
}
```

Cloudflare supplies the visitor scheme in `X-Forwarded-Proto`. Caddy redirects
edge-HTTP requests and serves edge-HTTPS requests with the baseline response
headers. The dev API marker distinguishes browser ingress from direct
service-to-service calls to internal webhook routes; Vite applies the same
marker to its `/api` proxy.

After editing either file, reload Caddy without restarting the container:

```bash
docker exec proxy-caddy caddy reload --config /etc/caddy/Caddyfile
```

(The proxy stack uses a directory bind mount, so atomic-write edits to
files inside `caddy/` flow through and `caddy reload` picks them up.
See `~/workspace/proxy/README.md` for the gotcha mechanics.)

There is intentionally **no `vedanta-systems-prod.<BASE_DOMAIN>` tailnet
route**. Tailnet users hit the public `vedanta.systems` like everyone else
(it resolves and works on the tailnet too). Add a tailnet-only route only
if you want to hit prod via http instead of https.

## 2. Cloudflare tunnel ingress (luv)

Cloudflared no longer runs inside the vs-prod container — it was extracted
into `~/workspace/proxy/` as a sibling of caddy. The tunnel name is
`vedanta-systems-prod`. Credentials are currently under `~/.cloudflared/`; the
recovery follow-up above must move them to a declared gitignored workspace-data
location without committing their contents.

The ingress rule in `~/.cloudflared/config.yml` should look like:

```yaml
ingress:
  - hostname: vedanta.systems
    service: http://proxy-caddy:80
  - hostname: www.vedanta.systems
    service: http://proxy-caddy:80
  - service: http_status:404
```

If you're recovering from scratch, you'll also need:

- `~/.cloudflared/<tunnel-uuid>.json` — the tunnel credentials file
- `~/.cloudflared/cert.pem` — the cloudflared origin cert
- A DNS record in Cloudflare for `vedanta.systems` (and `www.vedanta.systems`)
  → CNAME to `<tunnel-uuid>.cfargotunnel.com`, proxied = on

Restart cloudflared:

```bash
docker compose -f ~/workspace/proxy/docker-compose.yml restart cloudflared
```

## 3. Bring up

```bash
cd ~/workspace/dev/vedanta-systems
cp .env.example .env
$EDITOR .env                                  # set the secrets
chmod 600 .env
docker compose -f docker-compose.yml up -d --build         # prod
# or
docker compose -f docker-compose.dev.yml up -d --build     # dev
```

## 4. Verify

Replace `<base-domain>` with the configured workspace base domain.

```bash
curl -sI https://vedanta.systems/                                  # prod (public)
curl -sI http://vedanta-systems-dev.<base-domain>/                 # dev frontend (tailnet)
curl -sI http://vedanta-systems-dev-api.<base-domain>/api/health   # dev api (tailnet)
```

The api container has no published host port and is not directly fronted
by Caddy in prod (the prod frontend has its own internal nginx that proxies
`/api/*` to `vedanta-systems-prod-api:3001` over `vedanta-systems-prod`).
That's intentional and keeps the browser path same-origin. Express currently
enables wildcard CORS globally despite not needing it for production; replace
that with route-specific behavior during API hardening.

## 5. Frontend-only rollout — 2026-09-13

Instant control feedback is deployed from
`3767bf924e71023027ea8dba7e0c990ff40462bb` at 19:30 UTC:

- Frontend image: `sha256:0688a88dfcff3f07224475f29e30540264ab7476f8db9428b19dffae2344c781`.
- Image tags: `vedanta-systems-prod-frontend` and
  `vedanta-systems-frontend:3767bf9`; its revision label identifies the source above.
- Public assets: `index-CXQjM2FB.js` and `index-BAlnLF7q.css`.
- API remains on the [btop cutover release](../docs/btop-production.md#cutover-release),
  image `sha256:179fca1acada014c7db0b1390c8e40f98c72881d28b8465a4db52c0667721b3a`.

The production image build passed TypeScript and Vite with the declared
production API URLs. A temporary 4 GiB/two-CPU builder enforced the resource
budget; the Node build heap stayed capped at 1536 MiB. It was removed after
the build. Only `frontend` was recreated with
`docker compose -f docker-compose.yml up -d --no-deps --no-build frontend`.

Verification passed:

- nginx configuration, public home/workspace/Found Footy routes, new assets,
  portal/Found Footy health, and both online/synchronized btop feeds.
- Public Chromium and WebKit desktop checks: breadcrumb and up-arrow colors
  settle at the next paint, with no CSS transition during repeated holds and
  releases; line/fill icons still swap. Mobile-sized Chromium/WebKit checks
  confirm the same motion defaults and working taps.
- The GitHub graph retains its independent `opacity 0.3s` fade. No page errors
  occurred in the completed checks. Mobile WebKit's first navigation was
  cancelled before loading; two isolated repeat runs passed.
- API, NATS, telemetry relays, Found Footy, and ingress container identities
  stayed unchanged. The frontend has zero restarts and no OOM flag.

Physical iPhone held-touch acceptance remains separate from browser emulation;
see [control feedback acceptance](../tests/control-feedback/README.md).
Existing tabs need one reload to obtain the new bundle. No upstream push,
database migration, remote-node action, or application data repair was performed.
Existing dependency/engine, bundle-size, and lint debt was not addressed here.

Rollback is frontend-only: the prior image is retained as
`vedanta-systems-frontend:pre-control-feedback-20260913`
(`sha256:125226df9a0f2ea7006b79cc606b649db90a3c3d18108a32805004b12574fa70`).
If rollback is authorized, retag that exact image as
`vedanta-systems-prod-frontend`, recreate only `frontend` with `--no-deps
--no-build`, and repeat public verification. No legacy btop collector is needed
for this rollback; both images use the current NATS path.

## 6. Fixture schedule rollout — 2026-09-16

Deployed frontend `47c2a1f92374320033b1cf704f0e92c55821c978` at
2026-09-17 01:12 UTC (September 16 EDT). This includes retained kickoff times
from `1a13005` and the signed upcoming countdown from `47c2a1f`.

- Image: `sha256:8cd8d28a4f43d6a42fb54fad8ceb83913e24cb45c82bff09a442c32564c2e147`.
- Tags: `vedanta-systems-prod-frontend` and `vedanta-systems-frontend:47c2a1f`;
  the revision label matches the source commit above.
- Public assets: `index-D4BfK4Pf.js` and unchanged `index-BAlnLF7q.css`.
- API image/revision remains unchanged from the preceding rollout.

The 4 GiB/two-CPU temporary builder passed TypeScript and Vite with the
production API URLs and 1536 MiB Node heap. Only `frontend` was recreated,
using `--no-deps --no-build`. The temporary builder was removed afterward.

nginx validation, public home/Found Footy routes, assets, portal/Found Footy
health, and both btop health endpoints passed. Public desktop Chromium and
mobile-sized WebKit checked actual upcoming, playing, finished, and deferred
fixtures: scheduled kickoff persists, countdown is upcoming-only, clock/status
and metadata rows align, and no page errors occur. The smoke check waits for
the countdown mount effect and selects fixtures from the displayed local date;
early test attempts did not respect those conditions. No source correction
was needed during rollout. Negative-countdown boundaries and the transition
to playing passed the [deterministic dev regression](../tests/fixture-schedule/README.md)
before deployment; no production fixture or clock was altered to stage a delay.

API, NATS, both telemetry relays, and Found Footy API container identities and
start times matched the baseline. The frontend has zero restarts and no OOM
flag. No backend deployment, database migration, upstream push, or remote-node
action occurred. Physical-device acceptance and existing audit debt remain
separate. Existing tabs need a reload to load the new JavaScript.

Rollback image: `vedanta-systems-frontend:pre-fixture-schedule-20260916`,
`sha256:0688a88dfcff3f07224475f29e30540264ab7476f8db9428b19dffae2344c781`.
If rollback is authorized, retag it as `vedanta-systems-prod-frontend`, recreate
only `frontend` with `--no-deps --no-build`, and repeat public checks.

## 7. Kickoff-anchor rollout — 2026-09-18

Deployed frontend `cc4a67e52fa120f8a6e46ba851539b6e1ad3c0f8` at
2026-09-18 08:46 UTC. Upcoming fixtures now render countdown before kickoff,
for example `9h 43m · 14:30 EDT`, so the kickoff element owns the stable
right edge before and after the countdown disappears.

- Image: `sha256:998bb4a6f9b5d96743b95696bac85c12d1245f2b8984ce5c816bef9cce8f2120`.
- Tags: `vedanta-systems-prod-frontend` and `vedanta-systems-frontend:cc4a67e`;
  the revision label matches the source commit above.
- Public assets: `index-BDY4_aho.js` and unchanged `index-BAlnLF7q.css`.
- The API image/revision remains unchanged.

The 4 GiB/two-CPU temporary builder passed TypeScript and Vite with the
production API URLs and 1536 MiB Node heap. Only `frontend` was recreated with
`--no-deps --no-build`; the temporary builder was removed afterward.

nginx validation, public home/Found Footy routes, new assets, portal/Found
Footy health, and both btop health endpoints passed. On the same real upcoming
fixture, public desktop Chromium and mobile-sized WebKit both rendered the
countdown before kickoff and proved that kickoff, its metadata wrapper, and
the status above share the same right edge. No page errors occurred.

API, NATS, both telemetry relays, and the Found Footy API container matched
the immediate pre-deployment identities and start times. Found Footy had been
recreated independently before this rollout; this deployment did not touch it.
The frontend has zero restarts and no OOM flag. No backend deployment, database
migration, upstream push, or remote-node action occurred. Existing tabs need
one reload to obtain the new bundle.

Rollback image: `vedanta-systems-frontend:pre-kickoff-anchor-20260918`,
`sha256:8cd8d28a4f43d6a42fb54fad8ceb83913e24cb45c82bff09a442c32564c2e147`.
If rollback is authorized, retag it as `vedanta-systems-prod-frontend`, recreate
only `frontend` with `--no-deps --no-build`, and repeat public checks.

## 8. Found Footy search-provenance rollout — 2026-09-18

Deployed API/BFF `10c73a19a4bd8c4fccbb108df58b8c3c0f484e33` at
2026-09-18 18:01 UTC. The BFF now trusts Found Footy's additive
`search_match` provenance instead of repeating case-sensitive display-string
matching. The existing React client continues to render its `_search`
projection, so the frontend image and public assets did not change.

- API image: `sha256:e381eb5abb0521cff2d25f5f6ad01dbb2d10f6c0901054f037f9ae0f229e6543`.
- Image tags: `vedanta-systems-prod-api` and
  `vedanta-systems-api:10c73a1`; the revision label matches the source commit.
- Frontend remains on `cc4a67e`, image
  `sha256:998bb4a6f9b5d96743b95696bac85c12d1245f2b8984ce5c816bef9cce8f2120`.

The focused Found Footy suite passed all 38 active tests; its external NATS
integration remained intentionally skipped. TypeScript and `git diff --check`
passed. Only `api` was recreated with `--no-deps --no-build`.

Production verification passed the portal health endpoint and both NATS bridge
connections. For the real `mbappe` query, Found Footy returned six complete
fixtures with ten declared event matches; the public BFF returned the same ten
matched event IDs. The preceding BFF exposed only three because it repeated
accent-sensitive matching locally.

The frontend, Found Footy, NATS, telemetry relays, databases, and application
data were untouched. Found Footy had been recreated independently about
14 minutes before this rollout; its earlier start time confirms that this
scoped deployment did not recreate it. No upstream push occurred.

Rollback image: `vedanta-systems-api:pre-search-provenance-20260918`,
`sha256:179fca1acada014c7db0b1390c8e40f98c72881d28b8465a4db52c0667721b3a`.
If rollback is authorized, retag it as `vedanta-systems-prod-api`, recreate
only `api` with `--no-deps --no-build`, and repeat the public search and health
checks.

## 9. Found Footy public-presentation consumer rollout — 2026-09-18

Deployed frontend/BFF
`64dd22e72067ca589833ae97a4eb664dbb68f6f2` at 2026-09-18 22:44 UTC. It
consumes Found Footy's additive public-presentation contract directly and
removes the consumer's legacy football interpreter. Found Footy remained on
`d256c7e736f3d92ec1e83517c1de4d11c8180964`.

- Frontend image:
  `sha256:ac4c5471190062b625c37cc61760e4dd344002b68ebf4f1bce292cadeacda1a4`.
- API image:
  `sha256:b4597f937d06775305d8b76084cef11ff012ef54f3a9e6795107578d38c84d28`.
- Both image revision labels match the full source commit.
- Public assets: `index-CalVWCXd.js` and `index-BAlnLF7q.css`.

TypeScript, all 34 active focused Found Footy tests, changed-source lint, both
production Docker builds, and `git diff --check` passed before deployment. The
optional external-NATS test was skipped because `NATS_TEST_URL` was not set.
The host build still cannot replace root-owned generated files; the
authoritative Docker builds passed. Existing Node/dependency, bundle-size,
repository-wide lint, and physical-device acceptance debt remain separate.

Only `api` and `frontend` were recreated with `--no-deps --no-build`. Both
started at 22:44 UTC with zero restarts. Found Footy, NATS, Control relays,
databases, and application data were untouched. There was no database
migration, shared-schema change, remote-node action, or upstream push.

Public verification passed portal and Found Footy health, the browser route,
immutable asset delivery, and both btop node health checks. The BFF connected
to the Found Footy and btop NATS subjects. SSE delivered `connected` and a
healthy state. The live fixture collection exposed only the direct fixture,
league, event, and video projection: no legacy underscore adapter fields, raw
event `type`/`detail`/`phase`, or raw league round remained. Search preserved
producer `search_match`, and live videos retained explicit `share_id`.
Existing tabs need one reload to load the new JavaScript.

Rollback images:

- `vedanta-systems-frontend:pre-public-presentation-20260918`,
  `sha256:998bb4a6f9b5d96743b95696bac85c12d1245f2b8984ce5c816bef9cce8f2120`.
- `vedanta-systems-api:pre-public-presentation-20260918`,
  `sha256:e381eb5abb0521cff2d25f5f6ad01dbb2d10f6c0901054f037f9ae0f229e6543`.

If rollback is authorized, retag both exact images as their production tags,
recreate only `api` and `frontend` with `--no-deps --no-build`, reload existing
tabs, and repeat public health, fixture-shape, search, SSE, and asset checks.

## 10. Found Footy route-owned connectivity rollout — 2026-09-18

Deployed frontend `46b8e4c69428dbb48e6d6aa3f8e3a59c6adfc154` at
2026-09-19 01:22 UTC (September 18 EDT). Found Footy's SSE connection is now
owned by the mounted route rather than selected date or video state. Date
navigation filters the retained fixture window without refetching; hidden or
page-cache-suspended documents close the stream, and wake, network recovery,
or a silent-stream watchdog replaces it and reconciles through one snapshot.

- Frontend image:
  `sha256:ed51f396a0c9da1417da30646d59de3753e38eaa9b2692404f887397e7fa16c3`.
- Tags: `vedanta-systems-prod-frontend` and
  `vedanta-systems-frontend:46b8e4c`; the revision label matches the source
  commit above.
- Public assets: `index-B-33WIdp.js` and unchanged `index-BAlnLF7q.css`.
- The API remained on image
  `sha256:b4597f937d06775305d8b76084cef11ff012ef54f3a9e6795107578d38c84d28`.

Before deployment, TypeScript, 36 active Found Footy tests, scroll regressions,
22 btop tests, focused lint, the production image build, and deterministic
desktop-Chromium/mobile-WebKit lifecycle acceptance passed. The optional
external-NATS Found Footy test remained skipped because `NATS_TEST_URL` was not
set.

Only `frontend` was recreated with `--no-deps --no-build`. nginx validation,
public home and Found Footy routes, portal and Found Footy health, and public
SSE `connected` plus healthy upstream state passed. Both unchanged btop feeds
remained online and synchronized. The same browser lifecycle suite then passed
against the deployed public bundle and real production SSE endpoint. The
frontend has zero restarts and no OOM flag. The API identity and start time did
not change; Found Footy, NATS, btop relays, databases, ingress, and application
data were untouched. No backend migration, remote-node action, or upstream push
occurred. Existing tabs need one reload to obtain the new JavaScript.

Rollback image: `vedanta-systems-frontend:pre-route-owned-stream-20260918`,
`sha256:ac4c5471190062b625c37cc61760e4dd344002b68ebf4f1bce292cadeacda1a4`.
If rollback is authorized, retag that exact image as
`vedanta-systems-prod-frontend`, recreate only `frontend` with `--no-deps
--no-build`, and repeat public health, SSE, asset, and browser lifecycle checks.

## 11. Found Footy social-card repair — 2026-09-19

Deployed frontend `6ff32fdaf7ce95b0008ccda370061b6b059ac847` at
2026-09-19 16:26 UTC. The earlier public-presentation cutover removed legacy
underscore-shaped event fields, but the production-only OG process still used
those fields. Every `v` plus `s` crawler request therefore rejected its event
and returned the generic Found Footy card. Normal browser navigation and media
delivery were unaffected.

The OG process now consumes the same direct producer-owned fixture, event,
presentation, and video fields as the browser. It uses event `id`, backend
`kind` and `presentation`, direct clock fields, and explicit video `share_id`.
It never reconstructs football meaning or substitutes the final fixture score
when event score context is null.

- Frontend image:
  `sha256:45d9b2e2a7705c7c9baba7ad27c766ecc03ebcc1bfc65280b926af6e01ec89f0`.
- Tags: `vedanta-systems-prod-frontend` and
  `vedanta-systems-frontend:6ff32fd`; the revision label matches the source
  commit above.
- Public JavaScript and CSS remain `index-B-33WIdp.js` and
  `index-BAlnLF7q.css`; the browser application did not change.
- The API remained on image
  `sha256:b4597f937d06775305d8b76084cef11ff012ef54f3a9e6795107578d38c84d28`.

TypeScript, 40 active Found Footy and OG tests, syntax checks, the exact capped
production build, and `git diff --check` passed. The optional external-NATS
test remained skipped because `NATS_TEST_URL` was not set. End-to-end source
verification used the real retained-share endpoint for both an available clip
and a removed historical clip.

Only `frontend` was recreated with `--no-deps --no-build`. nginx validation,
portal and Found Footy health, and both online/synchronized btop feeds passed.
The public iMessage crawler route returned event-specific title and description
metadata for the removed share without advertising unavailable video. An
available share returned the event card, `og:video`, and Twitter player tags;
its public media route returned `206 Partial Content` for a two-byte range.
Production logs then recorded an external social crawler requesting another
real share and AppleCoreMedia fetching its advertised MP4 through successful
range responses. The OG process logged no failures.

The frontend has zero restarts and no OOM flag. The API identity and start time
did not change; Found Footy, NATS, btop relays, databases, ingress, and
application data were untouched. No migration, remote-node action, or upstream
push occurred. Existing social clients may retain a previously cached generic
preview for the same URL; a newly generated share is the clean acceptance case.

Rollback image: `vedanta-systems-frontend:pre-og-card-fix-20260919`,
`sha256:ed51f396a0c9da1417da30646d59de3753e38eaa9b2692404f887397e7fa16c3`.
If rollback is authorized, retag that exact image as
`vedanta-systems-prod-frontend`, recreate only `frontend` with `--no-deps
--no-build`, and repeat public card, media-range, and health checks.

## 12. OG card consolidation rollout — 2026-09-27

Deployed frontend and API source
`56aaa8177af96d9c844dceec1a9daec3a8ffd42c` at 17:39–17:40 UTC. The
standalone `og-server.cjs` process is gone. nginx still detects crawlers, but
its internal route now sends the original URI to the typed BFF card renderer.
The renderer shares the retained-event and media-state lookup with GUI shares.
The direct public `/api/found-footy/og` path, including a trailing slash, is
blocked by nginx. No Found Footy producer or shared schema changed.

- API image: `sha256:fa2a2625154f1f2c185f0546f48510668a627e49bd31f5fbe71fb2ed3ad42030`;
  started 17:39:50 UTC, zero restarts.
- Frontend image: `sha256:0df37f2c72e9e537278707e94de1a3be99828c19a6a8f343a3499a3be70ef776`;
  started 17:40:35 UTC, zero restarts.
- Rollback tags preserve the exact preceding images:
  `vedanta-systems-api:pre-og-consolidation-20260927` and
  `vedanta-systems-frontend:pre-og-consolidation-20260927`.

Before deployment, TypeScript, 40 focused tests (one optional external-NATS
test skipped), changed-source lint, both production image builds,
`git diff --check`, and nginx syntax passed. Only `api` then `frontend` were
recreated with `--no-deps --no-build`. Found Footy, NATS, btop relays,
databases, ingress, and persistent data were untouched. Nothing was pushed.

After deployment, normal browser navigation returned the SPA; the current
share returned an event-specific card with `og:video` and Twitter player tags;
a historical removed share retained its event title without video tags. A
two-byte media request returned `206 video/mp4`. Portal and Found Footy health
passed, SSE emitted `connected` plus healthy upstream state, and both btop
feeds were online and synchronized. The API and frontend containers remained
running with zero restarts. Social clients may cache earlier previews for
previously shared URLs.

If rollback is authorized, retag both preserved images as
`vedanta-systems-prod-api:latest` and
`vedanta-systems-prod-frontend:latest`, recreate only `api` then `frontend`
with `--no-deps --no-build`, and repeat the public card, media-range, SSE, and
health checks.

## 13. Calendar and snapshot-retry rollout — 2026-10-09

Frontend `c2807d5` deploys calendar correction `7b49672` and FF-105 retry.
See [the release record](./releases/2026-10-09-calendar-retry.md) for exact
images, validation, scope, and rollback. The API and producer are unchanged.

## 14. Foreground recovery and finals rollout — 2026-10-10

Frontend `dd2775b` adds focus/resume snapshot recovery and locks competitions
open when any displayed fixture is a backend-labelled final. See
[the release record](./releases/2026-10-10-foreground-finals.md) for exact
images, validation, scope, and rollback. The API and producer are unchanged.
