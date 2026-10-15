# Completed work — archived 2026-10-15

Frozen checklist evidence moved out of the active TODO. These entries preserve
what was recorded as complete, including intermediate deployment states that
later releases superseded. They are not the current behavior contract or a new
claim of live verification. Use the [active work list](../todo.md),
[topic documentation](../README.md), and [release records](../../deploy/releases/README.md).

## Now — audit containment

- [x] Make the existing private Long Exposure database credential explicit in
  both gitignored environments, require it in Compose, and keep both `.env`
  files at mode `0600`. Pattern B removes the credential from this portal.

- [x] Remove the Docker socket and host SSH mounts from the development
  frontend. Restrict Vite's allowed hosts.

- [x] Change the public HTTP route to redirect to HTTPS and establish baseline
  security headers at the owning ingress layer.

- [x] Block trailing-slash variants of internal refresh endpoints and enforce
  the boundary in Express rather than relying only on nginx exact locations.

- [x] Disable the dead development and production joi SSH collectors so they
  stop restart-looping.

- [x] Add container memory/PID limits and a Node heap ceiling from the workspace
  memory budget.

## Now — Found Footy presentation and media correctness

- [x] Clear video URL parameters on player dismissal (October 15, deployed).
  Reflect the selected-date URL without navigation; preserve Router metadata,
  history length, scroll, disclosure, retained source context, and SSE. Reload
  or Back/Forward restoration must not reopen the dismissed player. See
  [media entry and dismissal](../found-footy-media.md#delivery-and-entry-paths).

- [x] Deploy the October 15 URL cleanup with a frontend-only release.
  Public Chromium/mobile-WebKit local/shared dismissal, recovery, history,
  scroll/disclosure preservation, and clean reload pass. API and producer
  are unchanged. See
  [the release record](../../deploy/releases/2026-10-15-video-url-cleanup.md).

- [x] Consume Found Footy's backend-owned fixture presentation. Processing
  `state` remains separate data; `presentation_state` alone owns playing,
  finished, upcoming, and deferred grouping. Provider status codes remain
  display strings and are not interpreted by the BFF or React.

- [x] Implement FF-077 targeted live delivery. `fixture.status` patches the
  complete inline indicator without reordering; coalesced `fixture.update`
  IDs fetch only those fixtures; `event.video` fetches only that event. Full
  REST snapshots recover initial connection, stream/NATS reconnect, browser
  wake, page restore, online, video resume, midnight, and timezone changes.

- [x] Implement FF-085/FF-086 consumer recovery in source: `event.update` to
  SSE `event_update`, complete event upserts, targeted missing-parent recovery,
  non-destructive failed-read recovery, stale-response protection, and bounded
  BFF/browser diagnostics. No old-subject listener. This supersedes FF-077's
  `event.video` path in the coordinated 2026-09-08 production rollout.

- [x] Coordinate the FF-085/FF-086 hard cutover: production runs consumer
  `ca1f8e5`, Found Footy `3723ce2` (includes `dbc2a76`), and schemas `fcfb28f`.
  Independent release, REST, NATS subscription, and SSE checks passed.

- [x] Consume Found Footy's additive public-presentation contract directly in
  source. Remove the legacy underscore adapter, raw football interpretation,
  score reconstruction, URL identity parsing, round parsing, and provider-ID
  competition ordering. Preserve replacement-only `event.update`; recover a
  missing event or parent through one complete targeted fixture replacement.
  Producer `d256c7e` and consumer `64dd22e` are live. Public REST shape, search
  provenance, SSE connection, NATS subscription, and adjacent btop health
  passed the [deployment checks](../../deploy/INFRA-NOTES.md#9-found-footy-public-presentation-consumer-rollout--2026-09-18).

- [x] Make the Found Footy browser stream route-owned. Pinned dates
  and videos retain the same stream; date changes filter the existing backend
  window without fetching. Hidden/page-cache suspension closes it, while
  coalesced wake/network recovery and a silent-stream watchdog replace it and
  take one snapshot. The [Chromium and mobile-WebKit lifecycle checks](../../tests/found-footy-connectivity/README.md)
  pass against source/dev and the deployed production bundle. Frontend
  `46b8e4c` is live; the API and btop paths were not changed.

- [x] Separate the selected calendar date from the active timezone's current
  day. Midnight and wake must refresh the day, marker, and navigation index
  without advancing selection or resetting disclosures. A fresh ordinary-route
  load selects today; historical and shared routes preserve their context.
  Deployed in frontend `c2807d5` on October 9. Remove the follow-today mode and
  resolve route defaults once per navigation. Public Chromium and mobile-WebKit
  acceptance passes for midnight/wake on today, historical, future-selected,
  and shared-target views, including the check/arrow and carryover. Immediate
  snapshot recovery and date-independent streaming are preserved. See
  [the rollover behavior](../found-footy-timezone.md#carryover-behavior).

- [x] Deploy FF-105 snapshot retry in frontend `c2807d5` on October 9. Retain one
  recovery obligation across failed reads even when SSE heartbeats stay
  healthy. Only a valid latest-generation snapshot completes recovery; retries
  use 1/2/4/8/16/30-second delays with a 30-second cap. Preserve last-good data,
  one in-flight read, abort/generation protection, and live-message replay.
  Hidden/page-cache/offline suspension cancels work; resume recovers promptly.
  Desktop Chromium and mobile-WebKit checks cover initial/recovery failures,
  healthy heartbeats, capped backoff, suspension, timeout, stale responses,
  replay, and route exit. See
  [the retry contract](../found-footy-live-data.md#ff-105--retry-failed-recovery-snapshots).

- [x] Deploy the selected-date and FF-105 corrections with a frontend-only
  release. Public snapshot recovery, stream lifecycle, midnight markers, and
  preserved selection/disclosures pass Chromium/mobile-WebKit acceptance.
  No API, producer, or schema changed. See
  [the release record](../../deploy/releases/2026-10-09-calendar-retry.md).

- [x] Correct foreground recovery in source (October 10): handle window focus
  without visibilitychange and document freeze/resume through the existing
  coordinator. Request an authoritative snapshot without waiting for a new
  SSE marker or match update; retain healthy SSE for focus-only recovery.
  Input/button focus does not trigger recovery. Deployed in `dd2775b`.

- [x] Correct finals disclosure in source (October 10): any backend-labelled
  final in the selected-date competition group locks the group open, including
  a same-day third-place match. Individual fixture/event expansion is unchanged;
  no backend accordion policy or extra contract field. Deployed in `dd2775b`.

- [x] Deploy the October 10 foreground/finals corrections with a frontend-only
  release. Public Chromium/mobile-WebKit acceptance and real-SSE/REST recovery
  pass. The API, producer, and schemas are unchanged. See
  [the release record](../../deploy/releases/2026-10-10-foreground-finals.md).

- [x] Replace the video watchdog's `readyState >= 2` heuristic. Ordinary
  loading/buffering must never trigger pause/play recovery or the custom play
  overlay. A rejected `play()` may show **Play video**; a confirmed media error
  may show **Retry video**; a false-playing recovery requires buffered media
  ahead of `currentTime`, a non-loading network state, and no active user seek.

- [x] Remove the page-level iOS `pagehide` mutation that pauses every video and
  clears its `src` behind React. Mounted media now follows the browser's page
  lifecycle; React cleanup releases it only when the modal unmounts.

- [x] Synchronize React mute state with native `volumechange`; the custom
  unmute affordance must not disagree with native controls.

- [x] Add a BFF historical-share projection for the current `v` plus `s` URL.
  Preserve the targeted fixture/event instead of reducing it to a date, and
  derive `media.state` with a server-side `GET` to the existing Found Footy
  media route with redirects disabled: `302` available, `410` removed, `404`
  unknown. Do not follow the Garage redirect or download media. No new Found
  Footy endpoint is needed unless a later canonical URL removes `v` and keeps
  only the share ID.

- [x] Make retained GUI share links open their historical fixture/event and
  show **video no longer available** for authoritative removed media. Do not
  classify that terminal state as autoplay failure or a retryable media error.
  The BFF `/event/<event-id>` route returns the targeted fixture/event, and
  React keeps it separate from the bounded public window. It survives reload,
  reconnect, midnight, timezone changes, and its programmatic date switch.
  Reload requires `v`; player dismissal cleans the URL but keeps the mounted
  source context until real navigation or route exit. A user date action,
  including a skip to the next non-empty date, pushes a clean history entry
  and releases it. Back/Forward restore each entry's actual URL intent.

- [x] Update crawler metadata to omit `og:video` when a known share is removed
  or unknown while keeping the historical fixture/event page card. The
  typed BFF formatter consumes the same direct producer presentation
  contract as the browser; focused tests reject a return to legacy underscore
  fields and prevent unknown score context from falling back to the final score.
  Repair `6ff32fd` and consolidation `56aaa81` are deployed and verified
  through the public crawler and media routes.

## Now — native multi-node btop consumer migration

- [x] Add the sequence-aware NATS frame store and
  `/api/btop/<node>/{health,stream}` routes without replacing the live path.

- [x] Resume source/transport work in the owning repos: durable btop profile
  `4aca040` builds both variants; Control's `feat/btop-telemetry` branch owns
  common `shared/telemetry/` implementation and isolated acceptance harness.
  See [source and packaging state](../btop-source.md). This does not close the
  host/device or private-access deployment gates.

- [x] Exercise luv's exposed counters and freeze/resume/exit handling in
  Control's read-only hardware probe. Vulkan utilization is still unproven;
  this is not a portal cutover or a standing host deployment.

- [x] Enforce `BTOP_NODES` as an allowlist before deploying the dormant route;
  a valid frame must not allocate an arbitrary node.

- [x] Register SSE cleanup before initial writes, honor write backpressure, and
  bound connection/memory use. This does not replace ingress rate limiting.

- [x] Invalidate cached synchronization when the NATS session ends, and send
  only fresh full snapshots to new streams. BFF unit and real HTTP tests pass;
  coordinated broker interruption and physical-browser wake tests remain.

- [x] Inventory luv and joi before native deployment. The
  [pre-deployment inventory](../btop.md#2026-09-10-pre-deployment-inventory)
  found no joi btop remnants. Subsequent approved cleanup removed the duplicate
  dev luv collector and both obsolete SSH joi collectors on luv. Other projects'
  containers and retained images are not part of this cleanup.

- [x] Add server-only credentials to both BFF bridges, an opt-in credential
  mount, and authenticated integration acceptance with the NATS/Control
  candidates. Real terminal/SSE/full-frame recovery and Found Footy targeted
  event/REST recovery pass in isolation. The live broker is unchanged.

- [x] Remove mandatory credentials from Control's undeployed template/preflight.
  Real luv capture through its private socket, isolated open-mode NATS, and
  BFF/SSE full-frame reconnect passes without credentials. Optional auth stays
  in a separate overlay. This does not deploy a tile or test physical browsers.

- [x] Publish immutable Control candidate `2026-09-10.2`, pull by digest, and
  test real packaged frames in Chromium and mobile-sized WebKit. Fix theme
  discovery and frame-based stale indication; verify reconnect and repeated
  mount cleanup in the [browser harness](../btop-browser-acceptance.md).

- [x] Integrate the NATS-backed luv tile into the normal dev
  `/workspace/vedanta-systems` page without layout or palette changes.
  Chromium/WebKit cover route navigation/Back, recovery, and no legacy luv
  requests. The native joi follow-up below replaces its offline legacy route;
  production is unchanged.

- [x] Accept the [recovery hardening](../btop-recovery.md): explicit physical-port
  profiles, exporter supervision, independent restart recovery, callback-based
  NATS consumption, and five-second snapshots without whole-screen browser
  repainting. Packaged crash/freeze/broker/BFF tests pass; candidate `.3`
  replaces `.2` in the existing dev preview, not production.

- [x] Activate the standing Control luv deployment with automatic startup,
  connect dev to workspace NATS, and retire the temporary socket-test stack.
  Remove the standalone showcase page and run browser tests on the real page.

- [x] Accept the [completed-redraw exporter rollout](../btop-recovery.md#capture-delay-rollout--deployed-2026-09-10)
  on luv and joi. Release `.4` removes the second capture timer; the portal and
  relays are unchanged. Packaged recovery and dev/public browser checks pass.

- [x] Deploy both integrated tiles to production as `2dcb75a`. Public health,
  full/delta SSE, reconnect, and both Chromium/mobile-WebKit node checks pass.
  The [release record](../btop-production.md) owns exact images and limitations.

- [x] Activate Joi's independent native Docker exporter through NixOS and its
  luv-side Control relay after explicit approval. Accept physical hardware,
  private reachability, offline detection, and exporter/relay restart recovery.
  Switch only its existing dev tile to NATS. Chromium/WebKit pass for both
  nodes; inference is unchanged. The
  [multi-node plan](../../../../vedanta-dhobley/docs/plans/btop-multinode.md)
  routes to the owning deployment and rollback evidence.

- [x] Remove the unused dev luv collector and both obsolete SSH joi collectors,
  their Compose declarations, and host-port exceptions. Preserve images and
  historical source for recovery. The later public cutover retires prod luv too.

- [x] Remove `mountBtopProxy`, the remaining prod luv collector/declaration,
  host-gateway wiring, old nginx locations, and port 3102 after public cutover.

- [x] Archive the retired embedded collector/broadcaster, its nested Git
  history, and four modified C++ files; verify restoration before removing the
  source tree. The [archive record](../btop-production.md#retired-source-archive--2026-09-11)
  retains recovery instructions. No runtime deployment is needed for this cleanup.

The two-plane visual system is not part of this migration.

## Now — frontend shell and interaction re-foundation

- [x] add opt-in viewport and safe-area diagnostics;

- [x] extract a visually unchanged `AppShell` and centralize bottom occlusion;

- [x] reset competition, fixture, and event disclosure on every canonical date
  change, including skipped empty dates. The current frontend already does
  this; locked finals and explicit shared links remain the only auto-open
  policies. Any future cross-date competition focus must be explicit and
  visible rather than hidden accordion memory; and

## Deferred runtime cleanup

- [x] Consolidate OG cards into the typed BFF and cover retained-event
  metadata, available-versus-terminal video tags, null score context, and
  temporary upstream failure. Deployed in the coordinated API-first rollout
  on 2026-09-27.

## Other historical notes removed from the active backlog

These are dated observations or completed baseline descriptions, not current
blockers. No new upstream verification was performed during this cleanup.

### Dated development observation

**Development validation blocked (2026-08-30):** the Found Footy development
API container is present, but its binary exits on migration-chain drift for
`20260825_01_add_terminal_observed_at`. The Vedanta Systems BFF therefore
receives connection failures from that upstream. Focused mock-upstream tests
cover the consumer contract; live browser verification resumes after the
owning repo repairs its development migration state.

### Long Exposure baseline

Major v2 landed end of May (`5b53ea5` rich browser + `f798b8d` date
navigator + week view + `3136387` day-arc timeline strip, plus
`b0210b8` + `d5f2ca8` bug fixes). What's still queued:

### Found Footy Pattern-B completion

- **found-footy. ✅ Done (both envs).** `src/server/routes/found-footy.ts` is now
  a Pattern-B shim over the Go read API (`found-footy-{env}-api:8081`) + the NATS
  live-feed bridge (`found-footy.<env>.>` → SSE) + share_id video re-proxy. Dev
  landed 2026-08-13, prod cut over 2026-08-15 — see `docs/decisions.md`. No more
  mongo/minio peers.
