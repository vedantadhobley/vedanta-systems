# Found Footy video URL cleanup — 2026-10-15

## Release

Frontend `b3a2673899596804efdb016422d9cd34516460d2` started at
08:18:42 UTC. Only `frontend` was recreated with `--no-deps --no-build`.

- Image: `sha256:35233105d06e300919c23c163d5f2e5da8dabccd5ad076e7e92fbaaed3b92376`.
- Tags: `vedanta-systems-frontend:b3a2673` and
  `vedanta-systems-prod-frontend:latest`.
- OCI revision label matches the full source commit above.
- Public assets: `index-DcTrntcF.js` and `index-DCKSJ0LB.css`.
- JavaScript SHA-256: `714f96e6b9e0df0d3310d1ee497173662ce7b0868713b35aabb6eda24958a552`;
  public bytes match the running container.

**Status:** deployed and public browser-verified.

## Behavior

Close button, Escape, and backdrop dismissal remove `v` and `s` using the
existing non-navigation history replacement. A historical selection retains
`d`. Disclosure, document position, Router metadata, history length, retained
source context, and SSE remain unchanged. Recovery cannot reopen the player;
clean reload/history restoration no longer resolves its former share. See
[the media contract](../../docs/found-footy-media.md#delivery-and-entry-paths).

## Verification and scope

The production Docker TypeScript/Vite build and isolated/live nginx validation
passed. The temporary builder used a 4 GiB/two-CPU cap and was removed after
the build-success marker. Existing dependency and bundle-size warnings remain.

Public desktop Chromium and mobile-sized WebKit passed every focused
[video URL scenario](../../tests/found-footy-connectivity/video-url.mjs):
local/current, local/historical, shared, and removed historical context;
dismissal, scroll/disclosure preservation, recovery, repeated opens,
Back/Forward, and clean reload. These tests control browser-local fixture,
media, and stream responses; they do not claim physical-iPhone or real-media
playback acceptance. The complete development browser suite passed before
this deployment; it was not rerun in full against production.

Public portal/API health, fixture presentation shape, SSE connected/health
markers, and synchronized luv/joi btop health passed. The API retained its
container identity, image, and October 3 start time. Found Footy and NATS
container identities are unchanged. No backend/schema change, migration,
database repair, remote-node operation, or upstream push occurred.

Existing tabs need one reload to obtain the new JavaScript.

## Rollback

The preceding frontend is preserved as
`vedanta-systems-frontend:pre-url-cleanup-20261015`, image
`sha256:3e3b0054afd97dbe4751bf8e75f31bd5820840a87a007f594b28c0df7b7ece29`.
If rollback is authorized, retag it as `vedanta-systems-prod-frontend:latest`
and recreate only `frontend` with `--no-deps --no-build`. The API and producer
do not require rollback.
