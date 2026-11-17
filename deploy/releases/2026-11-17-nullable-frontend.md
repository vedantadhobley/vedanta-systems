# Nullable-event frontend rollout — 2026-11-17

## Release

**Frontend and BFF are deployed on the same scoped source `0361595`.** Full
source: `03615950cc1640fe8affdfc6b8312590d9c73f5e`, preserved on
`release/2026-11-17-nullable-events`. The earlier
[BFF-only release](./2026-11-17-nullable-bff.md) remains its stage evidence.
Unrelated viewport, rotation and shell exploration is excluded.

- Frontend tag: `vedanta-systems-frontend:03615950cc1640fe8affdfc6b8312590d9c73f5e`.
- Image: `sha256:92b6cc058224eca7696439f4a43cf14e79089392962b3cd372a77404c5551ff7`.
- OCI revision label matches the full source commit.
- Container: `566533e7365151b1e34ea0a7e26bf4a45e4e1d151c29d3b659a1f7215a37ac9c`.
- Started: `2026-11-17T19:23:17.951527637Z`; zero restarts and no OOM at acceptance.
- Public module: `/assets/index-UE6lx7e5.js`.
- Image/public module SHA-256:
  `c8e14c0629fc6deb18d80927e7447d3aef2311ea1b5081d1e50aa981b68f1bf3`.

The module also matches the exact candidate used in the earlier isolated
Chromium/WebKit acceptance. Compose retains its existing
`vedanta-systems-prod-frontend:latest` image alias. Nothing was pushed upstream.

## Scope and deployment

The browser accepts null event minutes and name-only players/assists, preserves
explicit period and presentation state, and ignores the deprecated diagnostic
counter in its clean model. It never invents unknown clock values, actor IDs,
chronology or scores. The [live-data contract](../../docs/found-footy-live-data.md#fixture-contract)
owns behavior and the existing client recovery rules.

Built from a clean archive of the immutable source, with 4 GiB/two-CPU build
limits and the existing 1536 MiB builder Node heap. Build/type-check and isolated
nginx validation passed. Dockerfile, dependency manifests, nginx configuration
and Compose declarations match the preceding deployed source. The image's
environment and the frontend's Compose configuration hashes match the old
container; nginx configuration bytes are unchanged.

Preserved the old image, updated only the frontend Compose alias, and recreated
only `frontend` using `--no-deps --no-build --pull never --force-recreate`.
The 256 MiB memory/swap and PID 128 caps, restart policy, networks, no-host-port
policy and read-only photos mount remain unchanged. Live nginx validation passed.

Container identity/start-time comparison shows only the frontend changed. The
BFF remains container `668e2c3d...`, image `669bf5ff...`, source `0361595`.
Found Footy API/workers/Twitter remain on `4a45e2a`; PostgreSQL, Garage, Temporal
and Caddy retain their identities. No producer deployment, source selection,
database, migration, schedule, credential or provider-ownership change occurred.
The active frontend development checkout was not edited or switched.

## Acceptance and limits

- Public HTML names the new module, and its bytes match the image hash above.
- The existing nullability regression passed against that exact public bundle
  in Chromium and mobile WebKit. It covers nullable snapshots, modals, genuine
  zero clocks, state independent of videos, inline enrichment, reconnects,
  producer search provenance and removed retained targets. These cases use
  browser-local football REST/SSE data, not live native producer rows.
- A separate read-only browser smoke in both engines loaded the real numeric
  snapshot and expanded a real removed-event link without JavaScript errors.
  Bulk video loading was blocked during that smoke.
- Public global/Found Footy health, targeted event and search passed. Existing
  minute 13/counter 3 values remain unchanged, with unknown period normalized
  to empty string by the already-deployed BFF.
- Public SSE returned `connected`, healthy API and a thirty-second heartbeat,
  then reopened successfully. One natural `fixture_status` was received for
  fixture `1545896`; this is transport receipt, not proof of browser application
  or natural event/video delivery. luv/joi btop stayed online and synchronized.
- An existing media request returned HTTP 206 and exactly two bytes for
  `Range: bytes=0-1`. A removed-event crawler card retained metadata without
  advertising a video.

Physical-iPhone behavior was not revalidated. Existing tabs or installed-app
sessions need one reload to obtain this bundle. New assets do not replace code
already loaded in memory; no version negotiation or forced reload was added.
Native nullable enablement remains separately gated on explicit old-client
handling and the Found Footy source-cutover process.

Private generated evidence is retained under workspace data at
`data/vedanta-systems/releases/20261117-nullable-frontend.l7Omum/`.

## Rollback compatibility

Preserved frontend: `vedanta-systems-frontend:pre-nullable-20261117`, image
`sha256:992e0eccea34330ca969d49f20f3214af0bf0ca81f034d64b848fde24b246bff`,
source `c0a3cc3`. While the producer remains numeric, a separately approved
frontend-only rollback can keep BFF `0361595`, which still supplies the legacy
counter. Repeat public bundle, health, browser and SSE checks after any rollback.

Do not roll the BFF alone back to `9fec751`: it omits `period`, which the new
browser requires. Merely replacing frontend assets first does not downgrade
already-open `0361595` tabs. Keep a compatible BFF or review a coordinated
client/producer recovery plan. Once native nullable data is enabled, the old
numeric-only frontend is not a safe standalone rollback either. No rollback
here authorizes changing Found Footy or its schema.
