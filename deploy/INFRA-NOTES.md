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

The environment-copy step below is for initial setup only. Keep an existing
gitignored `.env`; do not overwrite its configured credentials on redeployment.
Choose the service scope of an approved release rather than rebuilding the
whole stack by habit. Exact release artifacts and rollback live in the
[release index](./releases/README.md).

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

## Historical release records

Deployment evidence is indexed in [release records](./releases/README.md).
The headings below remain as compatibility links for existing references.

## 5. Frontend-only rollout — 2026-09-13

See [the preserved release record](./releases/2026-09-rollouts.md#5-frontend-only-rollout--2026-09-13).

## 6. Fixture schedule rollout — 2026-09-16

See [the preserved release record](./releases/2026-09-rollouts.md#6-fixture-schedule-rollout--2026-09-16).

## 7. Kickoff-anchor rollout — 2026-09-18

See [the preserved release record](./releases/2026-09-rollouts.md#7-kickoff-anchor-rollout--2026-09-18).

## 8. Found Footy search-provenance rollout — 2026-09-18

See [the preserved release record](./releases/2026-09-rollouts.md#8-found-footy-search-provenance-rollout--2026-09-18).

## 9. Found Footy public-presentation consumer rollout — 2026-09-18

See [the preserved release record](./releases/2026-09-rollouts.md#9-found-footy-public-presentation-consumer-rollout--2026-09-18).

## 10. Found Footy route-owned connectivity rollout — 2026-09-18

See [the preserved release record](./releases/2026-09-rollouts.md#10-found-footy-route-owned-connectivity-rollout--2026-09-18).

## 11. Found Footy social-card repair — 2026-09-19

See [the preserved release record](./releases/2026-09-rollouts.md#11-found-footy-social-card-repair--2026-09-19).

## 12. OG card consolidation rollout — 2026-09-27

See [the preserved release record](./releases/2026-09-rollouts.md#12-og-card-consolidation-rollout--2026-09-27).

## 13. Calendar and snapshot-retry rollout — 2026-10-09

Frontend `c2807d5` deploys calendar correction `7b49672` and FF-105 retry.
See [the release record](./releases/2026-10-09-calendar-retry.md) for exact
images, validation, scope, and rollback. The API and producer are unchanged.

## 14. Foreground recovery and finals rollout — 2026-10-10

Frontend `dd2775b` adds focus/resume snapshot recovery and locks competitions
open when any displayed fixture is a backend-labelled final. See
[the release record](./releases/2026-10-10-foreground-finals.md) for exact
images, validation, scope, and rollback. The API and producer are unchanged.
