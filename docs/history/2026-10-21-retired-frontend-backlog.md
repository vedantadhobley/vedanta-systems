# Retired frontend backlog — 2026-10-21

These discoveries and proposals came from the active TODO before the supported
frontend narrowed to Workspace, Found Footy, and vedanta-systems btop. They are
superseded and not scheduled, not completed or disproven. Preserve them as
re-entry context if a later scope decision restores a removed project. They do
not authorize backend changes, source/data deletion, or renewed modernization.

The [refoundation plan](../plans/frontend-refoundation.md#supported-scope) owns
current scope. The [architecture](../architecture.md#frontend-runtime) owns
retained integration boundaries. The text below preserves the earlier backlog;
verify live state before relying on its implementation or service claims.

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

Current integration boundaries live in [architecture](../architecture.md).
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

## Future projects in the portal

Parking lot — not active work. Verify each project's readiness before surfacing it.

- **legal-tender** — not surfaced. Will
  be Pattern B from day one (no direct ArangoDB peer in vs-api). When
  it lands: add `src/server/routes/legal-tender.ts` (HTTP proxy),
  `src/types/legal-tender.ts`, `src/components/legal-tender-browser.tsx`,
  and wire into `App.tsx` like long-exposure.
- **cross-wired** — not surfaced. Add an API-backed route when ready;
  use Pattern B, not Spin Cycle's current direct-DB implementation.
