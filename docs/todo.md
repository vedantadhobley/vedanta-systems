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

## Now — Found Footy presentation and media correctness

Correctness work and outstanding validation are independent of the paused
visual redesign. The [live-data contract](./found-footy-live-data.md) and
[media contract](./found-footy-media.md) own current behavior.

- [ ] Finish the scoped nullable-event frontend rollout and old-tab handling
  before native producer enablement. The
  [BFF-only release](../deploy/releases/2026-11-17-nullable-bff.md) is deployed;
  keep unrelated viewport, rotation and shell work outside the frontend release.
- [ ] Give search requests cancellation and generation ownership. Older or
  cleared queries must not overwrite current results; route exit must dispose
  debounce timers and in-flight reads.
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
- [ ] Define phone-rotation/fullscreen behavior for the Found Footy player,
  then verify Safari and Chrome on a physical iPhone before adding it to the
  shared media/dialog primitive. Do not infer input from viewport size.
- [ ] Add a physical-device playback matrix covering ordinary clip clicks and
  shared links, Safari and Chrome on iPhone, desktop Chrome, slow startup,
  mid-play buffering, long/precision scrubs, deliberate pause, background and
  foreground, page restore, autoplay rejection, range seeking, and real media
  errors. Both entry paths must converge on one player contract.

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
- Found Footy and Spin Cycle collapses leave the viewport in place, preserve
  the resulting dead space until the user scrolls away, and never accumulate
  unrelated blank height;
- Found Footy search remains stable while the keyboard opens and closes.

The production correction is an interim baseline, not the final shared shell.
Next:

- [ ] Verify held press, release, and touch cancellation on physical iPhone
  Safari/Chrome after the snap-feedback change. The
  [browser regression](../tests/control-feedback/README.md) checks CSS timing,
  keyboard, taps, and mouse holds; raw Chromium touch injection does not prove
  the iOS long-press highlight.
- [ ] Apply the [component review gate](./interaction-principles.md#component-review-gate)
  as primitives migrate. Record input, hit-area, focus, context, text-scaling,
  state-feedback, and reduced-effect evidence; adopting the guidelines does
  not mark existing components as validated.
- [ ] add desktop scroll-owner and structural-transition browser tests;
- [ ] prototype the contained desktop and standalone scroll surface;
- [ ] replace Found Footy's transient spacer with a shared layout transaction;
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

## Deferred — long-exposure UI roadmap

Remaining work on the existing date/day/week interface:

- **Ticker filtering.** `/api/long-exposure/symbol/:symbol` already
  returns per-ticker history. Add a filter affordance (URL param +
  visible chip) for drilling into one symbol across dates.
  Component not wired yet — flagged in `5b53ea5`'s commit msg.
- **Reusable timeline / group / card primitives extensible to
  quarterly.** DayView and WeekView are structurally similar but
  don't share extracted primitives yet — building QuarterView as
  another sibling will mean rewrites unless we extract first. Hold
  the actual quarterly implementation until upstream long-exposure
  finalizes it, but the extraction can happen any time.
- **Component splitting.** Natural breakpoints in `long-exposure-browser.tsx`:
  `DateNavigator` / `DatePicker` / `ViewToggle`,
  `DayView` + `DayTimelineStrip`, `WeekView`, `EventCard`. Not
  blocking — matches `found-footy-browser.tsx`'s scale. Worth
  considering before quarterly lands so we extract once, not twice.
- **Open architectural question — how the frontend learns about
  new days when the nightly pipeline lands them.** See
  "Decide — long-exposure data refresh pattern" below.

References: API contract in `src/server/routes/long-exposure.ts`;
type shapes in `src/types/long-exposure.ts`. Upstream long-exposure
narration pipeline lives at `~/workspace/dev/long-exposure/`.

---

## Decide — long-exposure data refresh pattern

Long-exposure produces daily output (the nightly narration pipeline
runs overnight). Right now the frontend fetches
`/api/long-exposure/latest` on mount and never refetches — if the
user keeps the page open across the nightly cycle they don't see
the new day until manual refresh.

The route must revalidate on route entry, wake, `pageshow`, and network
recovery under the shared frontend lifecycle. To learn about a new nightly run
while the route remains continuously visible, add one of these mechanisms:

- **(a) Scheduled `/latest` check** after the expected nightly completion
  window. On change, surface a notice or auto-update.
- **(b) Periodic poll of `/latest`** (every 5–15 min). On change,
  surface a "new day available" toast or auto-update. Light touch,
  no upstream change.
- **(c) Producer completion event over NATS**, bridged by the BFF to SSE.
  This follows the existing event/HTTP boundary used by Found Footy. It needs
  a producer contract and BFF consumer; neither is implemented for Long
  Exposure. Do not invent an HTTP refresh webhook or claim one is blocked by
  nginx when that route does not exist.

Default lean: **(a)** plus required resume/re-entry reconciliation. If
quarterly grows an intra-day update pattern, use (b) or (c).

---

## Deferred — spin-cycle maintenance posture

Decide how the portal should behave during Spin Cycle maintenance, which is
owned outside this repo. The vs-api spin-cycle route is gated on
`SPIN_CYCLE_POSTGRES_URI` at startup (so it won't mount if the env is
unset), but it doesn't degrade gracefully if the upstream postgres
goes away mid-flight — calls will surface as 500s from the pg pool.

**Decide before any maintenance window opens:**

- (a) Blank `SPIN_CYCLE_POSTGRES_URI` in the active `.env` so the
      route doesn't mount during downtime. Simplest. Users hitting
      `/api/spin-cycle/*` get 404 from Express; the spin-cycle page
      surfaces "backend offline" via the SSE health check.
- (b) Leave as-is. Accept 5xx from the spin-cycle path until the
      project returns. No code change.
- (c) Add a maintenance-mode handler in `src/server/routes/spin-cycle.ts`
      that catches pg errors and returns 503 with a "maintenance"
      payload. Most user-friendly; small code change.

Default lean is (a) until a decision is made — it's reversible
without code changes.

---

## Pattern A → Pattern B migration (per project)

Current integration boundaries live in [architecture](./architecture.md).
Per-project migration backlog:
- **spin-cycle.** vs-api reads `spin-cycle-{env}-postgres`.
  `spin-cycle-{env}-api:3000` exists. Migration: swap
  `src/server/routes/spin-cycle.ts` from `pg` pool to HTTP proxy.
  Same internal-only `/refresh` consideration as found-footy.
- **long-exposure.** Pattern A by design until LE grows its own
  API. Revisit when that lands; the route file header explicitly
  notes the current choice.

Bundle each migration with the next feature touching that project's
data surface. Don't migrate proactively.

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

## Future projects in the portal

Parking lot — not active work. Verify each project's readiness before surfacing it.

- **legal-tender** — not surfaced. Will
  be Pattern B from day one (no direct ArangoDB peer in vs-api). When
  it lands: add `src/server/routes/legal-tender.ts` (HTTP proxy),
  `src/types/legal-tender.ts`, `src/components/legal-tender-browser.tsx`,
  and wire into `App.tsx` like long-exposure.
- **cross-wired** — not surfaced. Add an API-backed route when ready;
  use Pattern B, not Spin Cycle's current direct-DB implementation.
