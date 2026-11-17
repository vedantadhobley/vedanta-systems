# Found Footy stable goal-score layout — 2026-10-18

## Release

Frontend and BFF source: `9fec75181d142f3e4d50c7ca95948b160f0c66c5`.
Both images carry that exact OCI revision label.

| Service | Started (UTC) | Image | Versioned tag |
|---|---|---|---|
| Frontend | 21:50:43 | `sha256:87c2babe9773788e200a089451554eb54b76edcb764b5e1b47da568e1a4c19a2` | `vedanta-systems-frontend:9fec751` |
| BFF | 21:50:42 | `sha256:9dac40232b3596736029695cd058024cc00a9a424c58adc801f63d8934353ad3` | `vedanta-systems-api:9fec751` |

Compose uses the same images through `vedanta-systems-prod-frontend:latest`
and `vedanta-systems-prod-api:latest`.

Public JavaScript: `/assets/index-Dlwkxfus.js`, SHA-256
`f0498a539c72ca474498e7b5b281009fb766377aaa553db018cb9730813828c5`.
Public bytes match the built image.

**Status:** deployed and public browser-verified.

## Behavior

Goal headings retain both teams and their scoreline structure when event
context becomes unknown. Unknown scores render `?`, never zero, the previous
boundary, or the fixture scoreboard. Event rows, video titles, and sharing-card
goal scorelines use the same formatter. Non-goal layouts stay unchanged.

The browser accepts producer-owned provisional scores without reconstructing
chronology, checking aggregate parity, or inferring team side. The fixture
scoreboard remains independent. See the
[consumer contract](../../docs/found-footy-live-data.md#fixture-contract).

## Build and deployment

Both images were built from a clean Git archive of the exact source commit,
not an uncommitted worktree. Build steps had 4 GiB/two-CPU limits; the frontend
retained its 1536 MiB Node heap cap. The production Docker build and isolated
nginx validation passed. An isolated, network-disabled BFF-image check verified
known and unknown sharing-card scorelines without using the fixture score.

Compose validation passed. The BFF's declared environment matched the previous
running container; credential values were not printed or changed. Source
comparison found no unrelated server changes. Additional shared helper/type
differences were browser-only changes already deployed in the frontend.

Only `api` and `frontend` were recreated with `--no-deps --no-build`, in that
order, with an explicit BFF-readiness check before the frontend replacement.
Live nginx validation passed. Both new containers had zero restarts and no
OOM flag at acceptance.

Found Footy API, both workers, PostgreSQL, Garage, NATS, and Caddy retained
their pre-deployment container identities and start times. No producer release,
schema/endpoint/NATS contract change, migration, manual data repair, remote-node
operation, or upstream push occurred.

## Verification and limits

Before deployment, the focused consumer/BFF suite passed with the optional
external-NATS test skipped because `NATS_TEST_URL` was unset. Coverage includes
aggregate-before-event and event-before-aggregate updates, scorer replacement
and removal, equal-clock ambiguity, null/non-null targeted event replacements,
scoreboard independence, and existing missing-parent/reconnect recovery.
Type-checking, changed-file lint, the production asset build, and documentation
links also passed. Repository-wide lint debt was not addressed.

Public verification passed:

- exact bundle path and byte hash;
- portal and Found Footy health;
- a full authoritative fixture snapshot and retained targeted event lookup;
- a real Málaga–Real Sociedad iMessage card with the event-derived scoreline
  and playable-media metadata;
- a two-byte MP4 range request returning HTTP 206;
- SSE `connected` and healthy API markers, plus the BFF's NATS connection log;
- online, synchronized luv and joi btop feeds after BFF restart; and
- desktop Chromium and mobile-sized WebKit rendering known, unknown, corrected,
  then unknown event scores without changing layout, fixture scoreboard, or
  fixture disclosure, against the exact deployed bundle.

The browser layout checks control browser-local REST/SSE responses. They do not
claim a naturally occurring producer disagreement was observed after rollout,
physical-iPhone acceptance, or a full rerun of the lifecycle/browser matrix.
Public card/media/SSE checks used the real production read paths. Existing
tabs need one reload to obtain the new JavaScript.

## Rollback

Both preceding images are preserved:

- Frontend: `vedanta-systems-frontend:pre-goal-score-20261018`,
  `sha256:35233105d06e300919c23c163d5f2e5da8dabccd5ad076e7e92fbaaed3b92376`.
- BFF: `vedanta-systems-api:pre-goal-score-20261018`,
  `sha256:fa2a2625154f1f2c185f0546f48510668a627e49bd31f5fbe71fb2ed3ad42030`.

If rollback is authorized, retag those exact images to their Compose tags,
recreate only `api` then `frontend` with `--no-deps --no-build`, and repeat
public health, assets, SSE, cards, and media-range checks. No Found Footy,
database, or NATS rollback is required.
