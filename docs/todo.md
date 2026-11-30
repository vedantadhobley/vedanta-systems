# TODO

Only unfinished work and unresolved choices belong here. Behavior lives in
the topic docs; deployment evidence lives in the
[release records](../deploy/releases/README.md). Completed checklist evidence
is preserved in the [history index](./history/README.md), not mixed into this
backlog. The [refoundation plan](./plans/frontend-refoundation.md) owns sequence.

---

## Now — audit containment

The [2026-08-20 full-project audit](./full-project-audit-2026-08-20.md)
is dated evidence, not an assertion that every original risk remains open.
Completed containment is in the history archive. The remaining follow-up is:

- [ ] Reconcile the public Git recovery branch without blindly pushing local
  `main`. The revoked PAT remains public history until a deliberate coordinated
  rewrite.

---

## Deferred — Legal Tender product frontend

The [frontend handoff](./legal-tender.md) records the withdrawn portal
integration and historical debug-preview evidence. Legal Tender owns its
separate project-local development viewer and backend release work.

- [ ] The dedicated frontend agent should design the product interface with
  Vedanta. Agree the portal scope and transport contract before adding a route,
  navigation entry or BFF adapter. The earlier debug screen is reference evidence,
  not an accepted product interface.

---

## Now — Found Footy presentation and media correctness

Correctness work and outstanding validation are independent of the paused
visual redesign. The [live-data contract](./found-footy-live-data.md) and
[media contract](./found-footy-media.md) own current behavior.

- [ ] Deploy the backward-compatible native-event nullability consumer (BFF
  and frontend) before nullable producer responses reach users. Implementation
  and automated source/dev checks are complete; the
  [event contract](./found-footy-live-data.md#fixture-contract) owns null clocks,
  name-only actors, periods and confirmation. Keep source enablement under the
  Found Footy owner's separate rollout gate. Do not deploy the exploration
  branch's unfinished shell work with this compatibility release.
- [ ] Remove wire-only diagnostic forwarding only after an explicit old-client
  compatibility gate. Older bundles still require `debounce_count`; current
  clean types and validators neither require nor interpret it. BFF-first then
  frontend deployment preserves the old numeric producer during rollout.
- [ ] Deploy the validated search request-ownership correction.
  The [search contract](./found-footy-live-data.md#search-request-ownership)
  owns cancellation and stale-response handling; this is separate from the
  remaining search revalidation and error/freshness work below.
- [ ] Revalidate an active search after wake/reconnect and relevant live
  changes. Keep search matching/provenance in Found Footy, not React.
- [ ] Distinguish search failure from a successful empty result.
- [ ] Expose data freshness separately from backend/stream health. Preserve
  last-good content while recovery is pending; distinguish initial-load failure
  from a genuinely empty day.

- [ ] Confirm wake, recovery, and selected-date preservation on physical
  iPhone Safari/Chrome. Engine checks do not replace physical-device acceptance.
- [ ] Validate focus-only return and installed-app wake on a physical iPhone.
  Do not infer device lifecycle signals from synthetic engine checks.
- [ ] Hand the production evidence to the Found Footy owner for its canonical
  FF-105 validation record; do not change producer state or polling here.
- [ ] Trace natural clip changes and zero-candidate completion through client
  application before closing FF-085/FF-086. Existing browser tabs must load
  the new bundle; reconnect alone does not update JavaScript. The
  [live-data release gate](./found-footy-live-data.md#coordinated-release-gate)
  owns the checklist and test commands. The Mbappé incident's exact failed
  delivery hop remains unproven; do not close that question by inference.
- [ ] Trace natural inline period/status changes and targeted fixture updates
  through browser application before closing the original FF-077 validation.
- [ ] Reproduce native-control scrubbing on physical iPhone Safari and Chrome.
  The app-wide `touch-action: pan-y` restriction is removed and the watchdog
  stops as soon as native controls appear. Confirm on-device that the complete
  drag, precision adjustment, and release gesture now remains browser-owned.
- [ ] Review the dev-only updated-clip tab on a physical phone. It previews
  an explicit, dismissible switch without interrupting the current clip.
  Before production, identify a real media-version change rather than treating
  every `event.update` as replacement; preserve the opened playback and
  share-link contract. The visual preview is documented in
  [the media playback guide](./found-footy-media.md#updated-clip-visual-preview-dev-only).
- [ ] Review the [viewport-bounded player](./found-footy-media.md#viewport-bounded-player-sourcedev)
  on physical iPhone Safari/Chrome before promotion: real browser bars, notch,
  portrait/landscape, deliberate pause, scrubbing and native fullscreen exit.
  The source/dev player attempts native fullscreen on playing phone rotation
  and playback start/resume when already landscape,
  with full-viewport inline fallback and explicit gesture retry. Verify automatic
  permission, denied-entry retry and portrait return on-device; simulated browser
  API tests do not establish iPhone permission behavior. The media node and shared
  scroll owner remain unchanged.
- [ ] Verify consecutive real-clip switches while landscape on a physical phone.
  The source-rearm regression uses controlled media state: the decoded two-source
  headless WebKit fixture also crashes with replacement auto-entry blocked, so
  its real-media acceptance remains unresolved, not covered by the policy stub.
- [ ] Resolve the [orientation-lock follow-up](./found-footy-media.md#fullscreen-follow-up-orientation-lock-under-discussion):
  research and test locked-screen physical posture separately from the source/dev
  landscape-start fix. Do not promise that screen events or native fullscreen
  override the phone's rotation lock. Sensor/forced-orientation changes remain
  under discussion.
- [ ] Add a physical-device playback matrix covering ordinary clip clicks and
  shared links, Safari and Chrome on iPhone, desktop Chrome, slow startup,
  mid-play buffering, long/precision scrubs, deliberate pause, background and
  foreground, page restore, autoplay rejection, range seeking, and real media
  errors. Both entry paths must converge on one player contract.

---

## Deferred — Found Footy casting

- [ ] Revisit [AirPlay/Cast session ownership](./found-footy-media.md#casting-deferred).
  Casting is tabled, not an active implementation slice. The proposed connection
  survives overlay dismissal and sends the next selected clip to the same device;
  agree route-exit policy and validate actual receiver/browser support first.

---

## Follow-up — btop acceptance and future nodes

This repo owns only the browser-facing BFF and tile. Exporter packaging,
control-plane relays, NATS authorization, firewall policy, and node deployment
are routed through the cross-project
[multi-node btop plan](../../../vedanta-dhobley/docs/plans/btop-multinode.md).

- [ ] Verify physical node reboot recovery; enabled Docker and container
  restart policies plus process tests do not prove a whole-host reboot.
- [ ] Complete actual iPhone sleep/resume and network-change acceptance.
  The user accepted this as a follow-up, not a cutover blocker. Public ingress
  and simulated browser interruption pass; neither proves physical-device
  acceptance. Never deploy test keys or source overlays.
  The [private phone preview](./btop-browser-acceptance.md#private-phone-preview)
  uses the normal dev page and standing broker path. Do not create another
  human-preview frontend or hostname; its old page and overlays are removed.
- [ ] At joi's production transition, coordinate NATS credentials and
  worker/BFF mounts with all clients. This is deferred, not a tile-switch gate.
- [ ] Make the browser monitor list data-driven before adding Nexus nodes.

The native migration is deployed; these are remaining acceptance and future
inventory tasks, not a new migration gate. Authentication timing remains owned
by the [workspace decision](../../../vedanta-dhobley/docs/decisions/2026-09-10-defer-nats-authentication.md).

---

## Now — frontend shell and interaction re-foundation

The [frontend re-foundation plan](./plans/frontend-refoundation.md) remains the
authoritative architecture and sequence. The
[frontend shell plan](./plans/frontend-shell.md) now owns the first runtime
slice. Visual component implementation remains paused until the design is ready
and viewport, scroll, safe-area, and layout ownership are proven. Found Footy's
runtime baseline is documented in its topic contracts, not repeated here. The
[2026-08-19 frontend audit](./frontend-audit.md) and
[2026-08-20 full-project audit](./full-project-audit-2026-08-20.md) own the
evidence; the plan owns implementation order. Do not duplicate their full
finding lists here.

Production contains the mobile shell correction: document-owned scroll,
safe-area-aware header and bottom navigation, standalone manifest, browser
zoom, and replacement of the persistent phantom-height stabilizer with exact,
transition-scoped retained space that is consumed by later scrolling. Before
marking the behavior validated, verify on a physical iPhone that:

- Safari and Chrome minimize their browser bars during ordinary document
  scroll;
- a newly added home-screen app opens standalone and keeps the header below the
  status bar or Dynamic Island;
- the bottom navigation clears both browser chrome and the home indicator as
  their safe areas change;
- Found Footy collapses leave the viewport in place, preserve
  the resulting dead space until the user scrolls away, and never accumulate
  unrelated blank height;
- Found Footy search remains stable while the keyboard opens and closes.

The production correction is an interim baseline, not the final shared shell.
The neutral shell wrapper, shared geometry tokens, opt-in diagnostics, lazy
supported routes, and Found Footy's dynamic-region layout transaction have
landed in source. Contained scrolling is available in dev; physical-device
acceptance and production promotion remain open. Next:

- [ ] Verify held press, release, and touch cancellation on physical iPhone
  Safari/Chrome after the snap-feedback change. The
  [browser regression](../tests/control-feedback/README.md) checks CSS timing,
  keyboard, taps, and mouse holds; raw Chromium touch injection does not prove
  the iOS long-press highlight.
- [ ] Apply the [component review gate](./interaction-principles.md#component-review-gate)
  as primitives migrate. Record input, hit-area, focus, context, text-scaling,
  state-feedback, and reduced-effect evidence; adopting the guidelines does
  not mark existing components as validated.
- [ ] Review the contained dev shell on desktop and use its explicit phone/
  standalone preview for keyboard, safe-area, rotation, and browser-chrome
  acceptance before promoting it. See the
  [profile contract](./plans/frontend-shell.md#contained-application-profile).
- [ ] Compare the [document-scrollbar preview](./plans/frontend-shell.md#document-scrollbar-comparison)
  on physical iPhone Safari/Chrome: native toolbar collapse, pull-to-refresh,
  short-page/edge indicators, keyboard, zoom, rotation, and standalone behavior.
  Do not promote the library or force initialization past its body-mode safeguard.
- [ ] Review the source/dev layout transaction on a physical phone before
  production; the [shell contract](./plans/frontend-shell.md#current-layout-stability-transaction)
  owns the boundary guarantee and browser acceptance.
- [ ] extract a shared dialog/overlay primitive with portal or top-layer
  ownership, background inertness, focus containment/restoration, and
  shell-aware scroll locking. Keep URL reflection in route adapters. Preserve
  Found Footy's production distinction between local overlay opening and
  routed shared-link reconstruction;
- [ ] validate Safari, Chrome, and standalone behavior on a physical iPhone.
- [ ] Add explicit Apple touch icons and a conventional favicon. A real iOS
  share-card fetch on 2026-09-19 requested `/apple-touch-icon.png`,
  `/apple-touch-icon-precomposed.png`, and `/favicon.ico`; all three returned
  404 at that check. Recheck before implementation. The manifest's SVG icon
  does not satisfy those legacy requests.

---

## Found Footy — remaining timezone navigation

Surfaced 2026-08-11 while auditing the found-footy ingest/retention timezone
contract. FF-077 fixed carryover and removed the fixed-offset date index by
deriving navigation dates from the complete client snapshot. One upcoming
preview policy question remains alongside the
[timezone visibility rule](./found-footy-timezone.md):

1. **"One future day" splits a tz-straddling match day for eastern
   users.** `navigableDates` (`FootyStreamContext.tsx`) keeps every
   past date + today + exactly ONE `firstFuture` local date. But a
   single match day (one UTC calendar day of kickoffs) tz-spills into
   *two* local calendar days for users east of UTC — e.g. a 20:00-UTC
   Saturday kickoff is Sunday 05:00 for Tokyo (+9). So the match day's
   later kickoffs land on `firstFuture + 1`, which is **not
   navigable** while those fixtures still present as `upcoming`. The eastern
   user can preview only part of that UTC match day. Playing and finished
   fixtures are exempt from this upcoming cutoff. Decide whether previewing
   one local calendar date remains the intended policy or whether the backend
   should supply a complete match-day window. No change to the current
   local-date rule is approved by this cleanup.

- [ ] Correct historical kickoff timezone abbreviations: `formatTime(date)`
  uses the fixture timestamp, but `getTimezoneAbbr()` caches the abbreviation
  for the current date. A retained fixture across a daylight-saving boundary
  can therefore have the correct local hour with the wrong EST/EDT label.
  Derive the label from the fixture timestamp and cover both DST directions;
  the kickoff-retention change preserves the existing formatter.

---

## Deferred runtime cleanup

- Replace the global production CORS policy with route-specific behavior.
- Add upstream request deadlines, SQL statement timeouts, consistent health
  semantics, and generic public error bodies.
- Remove unused `minio` and `mongodb` dependencies, upgrade Node from its
  end-of-life release, and remediate the audited dependency advisories.
- Move the API to a compiled production image with production-only
  dependencies and a non-root runtime.

## Planned — Photos contract

- [ ] Agree what content Photos exposes, where it is stored, and how uploads
  enter the system before planning an API, storage service, or frontend route.
  The supported scope and dormant-route boundary live in the
  [refoundation plan](./plans/frontend-refoundation.md#supported-scope).
