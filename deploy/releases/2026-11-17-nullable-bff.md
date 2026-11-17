# Nullable-event BFF rollout — 2026-11-17

## Release and boundary

**BFF-only stage; the frontend was not deployed by this action.** The subsequent
[matching frontend release](./2026-11-17-nullable-frontend.md) owns completion of
the consumer rollout and its stricter rollback compatibility. Source
`03615950cc1640fe8affdfc6b8312590d9c73f5e` on
`release/2026-11-17-nullable-events` ports `f6bc61e` and the runtime/test
compatibility correction from `d7643c9` onto deployed frontend baseline
`c0a3cc3`. Unrelated viewport, rotation and shell work is excluded.

- Versioned BFF image: `vedanta-systems-api:03615950cc1640fe8affdfc6b8312590d9c73f5e`.
- Image ID: `sha256:669bf5ffb39d8e133a5bdf20094b214659cc8d5964c13a40f070c564afb5aba5`.
- OCI revision label matches the full source commit.
- Container: `668e2c3dd7712226a0799eab3f6f1082a43fcc12aa15094ba01c65681acad29e`.
- Started: `2026-11-17T18:59:56.74123015Z`; zero restarts and no OOM at acceptance.
- Compose alias remains `vedanta-systems-prod-api:latest`.

Frontend remains `c0a3cc3`, image
`sha256:992e0eccea34330ca969d49f20f3214af0bf0ca81f034d64b848fde24b246bff`.
The same container serves `/assets/index-CPcvwRVC.js`, SHA-256
`922707f64dbbc51193e4ae1842b0fc046075c5b52cd87d50a1786e228d01c177`.
Found Footy's four application processes remain on `4a45e2a`; source selection,
database, migrations, schedules and provider ownership were not changed.

## Behavior and deployment

The BFF preserves nullable event minutes and name-only actors, forwards explicit
period, and normalizes only omitted legacy period to unknown empty string.
Snapshots, search, targeted reads and the live bridge use the same projection.
It retains supplied numeric `debounce_count` unchanged for old browser bundles;
the new clean consumer no longer requires it. Shared targets preserve authoritative
sibling order, and unknown clocks never become zero in OG/subtitle formatting.
The [consumer contract](../../docs/found-footy-live-data.md#fixture-contract)
owns these semantics.

Built the BFF only from a clean Git archive of the exact commit. Build steps
were capped at 4 GiB/two CPUs. Package/lockfile bytes match the old BFF;
no dependency, Dockerfile, environment, network or resource-limit change was
included. Canonical hashes of the complete expected and running environment
matched before and after replacement; no credential values were printed.
The BFF retains its 512 MiB container/swap caps and 384 MiB Node heap.

Preserved the old image, updated the existing Compose image alias, and ran
`up -d --no-deps --no-build --pull never --force-recreate api` against the owning
production Compose file. No frontend image was built or container recreated.
Identity/start-time comparisons show only the BFF changed: frontend, Found Footy
API/workers/Twitter, PostgreSQL, Garage, Temporal and Caddy retained their IDs.
The active development checkout remained on its exploration branch untouched.

## Verification and limits

- Built-image consumer/BFF suite: 60 passed, one optional external-NATS case
  skipped. Tests mounted the committed TypeScript config read-only for
  browser-only alias imports; separate image startup/health passed without it.
- The exact candidate's type-check, production asset build and Chromium/mobile
  WebKit nullability suite had passed during preparation. No source changes
  were made while porting it, apart from scoped documentation.
- Public global/Found Footy health passed. A 190-fixture/591-event snapshot
  preserved numeric minutes/counters and added only unknown period for the old
  producer. Targeted fixture/event and Luck Zogbe search passed; direct producer
  comparison preserved minute 13 and counter 3.
- SSE returned `connected`, healthy API and a thirty-second heartbeat. A second
  connection reopened successfully. BFF logs confirm Found Footy and btop NATS
  connections; luv/joi btop feeds were online, synchronized and advancing.
- The unchanged public bundle loaded the real numeric snapshot and expanded
  removed event `f52cf19d-7aba-41b4-a8d1-eb34061756d8` in both Chromium and
  mobile WebKit, without JavaScript errors.
- The removed event's retained endpoint preserved its context. Its public
  crawler card retained metadata and advertised no video. An existing playable
  share returned HTTP 206 and exactly two bytes for `Range: bytes=0-1`.

Browser traffic was read-only; bulk video loading was blocked in the smoke.
These checks do not claim physical-iPhone acceptance, naturally occurring
`event.update` application, or live native nullable production data. Already-open
tabs still contain the old frontend code. Native enablement remains blocked on
the separate frontend rollout and explicit old-client handling; no version
negotiation or forced reload was introduced. Nothing was pushed upstream.

Private generated evidence is retained under workspace data at
`data/vedanta-systems/releases/20261117-nullable-bff.C3EtMI/`.

## Rollback

This recipe describes the BFF-only stage. After the matching frontend rollout,
apply its [rollback compatibility rules](./2026-11-17-nullable-frontend.md#rollback-compatibility):
old BFF `9fec751` cannot safely serve already-loaded `0361595` browsers.

Old BFF: `vedanta-systems-api:pre-nullable-20261117`, image
`sha256:9dac40232b3596736029695cd058024cc00a9a424c58adc801f63d8934353ad3`,
source `9fec75181d142f3e4d50c7ca95948b160f0c66c5`.

If separately authorized, retag that exact image to
`vedanta-systems-prod-api:latest`, recreate only `api` with
`--no-deps --no-build --pull never`, then repeat health, REST, SSE and btop checks.
Do not restart the frontend or Found Footy as part of this BFF-only rollback.
