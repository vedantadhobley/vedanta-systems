# Frontend re-foundation

Status: active for scope, runtime, and neutral shell work. Found Footy's
live-data foundation, shell wrapper, geometry tokens, and viewport diagnostics
have landed in source. Supported routes now load lazily, and Found Footy's
dynamic region owns committed layout changes. Contained scrolling is available
in dev for desktop and explicit phone previews; physical-device acceptance and
production promotion remain open. Shared dialog behavior is unfinished. Visual
implementation remains paused until the design is ready.

This is the authoritative implementation plan for the frontend rewrite. The
current production interface remains the behavioral baseline until a migrated
route passes its review gates. The rewrite lands as complete vertical slices,
not as a second application or a one-shot replacement.

## Objective

Build one frontend architecture that enforces four properties together:

1. live data stays correct across sleep, reconnect, midnight, and timezone
   changes;
2. input and accessibility behavior is explicit for touch, mouse, and
   keyboard;
3. reusable source-owned components support the reviewed visual language; and
4. each route loads and runs only the code and data it owns.

Visual clarity, immediate response, and operational usefulness are release
requirements. The projected-light language does not excuse stale data, slow
input, inaccessible controls, or continuous hidden work.

## Authority

This plan owns migration order and frontend architecture. The related docs
have narrower jobs:

- the [frontend audit](../frontend-audit.md) owns the dated evidence;
- the [full-project audit](../full-project-audit-2026-08-20.md) owns the wider
  BFF, infrastructure, security, and documentation evidence;
- the [frontend shell plan](./frontend-shell.md) owns viewport geometry,
  safe areas, scroll ownership, fixed chrome, and structural handoffs;
- the [adopted interaction principles](../interaction-principles.md) own
  cross-component behavior and acceptance derived from selected Apple HIG
  guidance, with explicit web adaptations;
- the [Found Footy live-data contract](../found-footy-live-data.md) owns the
  current stream behavior and target reconciliation semantics;
- the [design brief](../design.md) owns intent and confirmed product
  requirements;
- the [interface design system](../design-system.md) owns visual material and
  component anatomy;
- the [visual exploration log](./frontend-redesign.md) records rejected work
  and prototype findings;
- the [decision log](../decisions.md) records choices that have landed; and
- the [todo list](../todo.md) holds unresolved or deferred work.

When these files conflict, current behavior decides present fact, this plan
decides migration order, and the design brief decides the product constraint.

## Supported scope

The supported frontend is Workspace, Found Footy, and luv/joi btop under
vedanta-systems. About/resume, Spin Cycle, and Long Exposure leave navigation
and route rendering. Their browser source remains dormant; backend
routes/services, data, and dependencies remain configured unchanged. This is a
frontend scope cut, not a retirement or backend migration. The
[architecture](../architecture.md#frontend-runtime) owns the
runtime boundary. This slice is dev-only; production deployment requires
separate approval.

Photos is planned, not an implemented route. Agree its content, storage, and
upload contract before selecting an integration or adding a surface.

Keep the current visual design. The next exploration should focus on stepped
expansion and structural handoff, with subtle fuzzy or emissive text as an
optional study. Expensive rays, light tracing, or a complete projected-light
renderer are not prerequisites. Exploration does not authorize visual
implementation.

## Technology posture

### Retain React, Vite, and React Router

React remains the right application model for this portal. Found Footy, btop,
and media playback have stateful, asynchronous, route-specific interfaces. The
audit found lifecycle, ownership, and component-boundary faults; it did not
find a framework mismatch.

Keep React 18, Vite, and React Router during the first Found Footy slice. Do
not combine the rewrite with a framework or major-version migration without a
measured requirement.

### Source-own the component system

The target is a personal component system inside this repository. It is
inspired by shadcn's source-ownership model, but shadcn is not the target API or
the design authority. Existing shadcn and Radix-derived code may stay until a
new primitive replaces its real use. Do not perform a dependency purge first.

Keep the system in this application until a second real consumer proves the
need for a package. Shared source is cheaper than premature versioning and
release infrastructure.

### Keep Tailwind provisional

Tailwind may continue to handle layout, responsive composition, and small
utilities while components migrate. It must not own the material model,
animation state machine, semantic tokens, or interaction contract. Put those
in named component styles, CSS variables, and TypeScript behavior with a clear
owner.

Reassess Tailwind after the complete Found Footy slice. At that point the
decision can use real evidence about class volume, token leakage, dynamic
styling, and maintenance cost. Removing it now would add a mechanical rewrite
without fixing a user-visible invariant.

### Treat fonts and icons as adapters

Components consume semantic typography and icon roles. They do not import a
specific font or icon pair as part of their public contract. Font and icon
choices remain replaceable without rewriting component anatomy.

## Target architecture

```text
application shell
├── global preferences only
│   └── timezone mode
└── route boundary
    ├── lazy project surface
    ├── route-owned data provider
    │   ├── REST snapshot
    │   ├── SSE hints and ephemeral ticks
    │   └── lifecycle reconciliation
    └── project composition
        └── shared behavior + visual primitives
            ├── semantic DOM and input contract
            ├── crisp container plane
            └── projected data plane
```

The layers have distinct responsibilities:

- **Runtime primitives** own snapshots, streams, request ordering, clocks,
  visibility, and freshness.
- **Behavior primitives** own buttons, links, disclosure, focus, dialogs,
  media playback, and input-modality differences.
- **Visual primitives** own tokens, container geometry, data emission,
  typography, icons, and reduced effects.
- **Patterns** combine those primitives into date navigation, fixture cells,
  event rows, status signals, timelines, and dense data surfaces.
- **Project compositions** arrange patterns without reimplementing their
  contracts.

Do not create a universal component merely because two elements look similar.
Share a component when they have the same semantic and behavioral contract.

## Live-data contract

### Snapshot is truth; stream is notification

REST returns the authoritative durable state. SSE carries targeted resource
replacements resolved by the BFF. The inline `fixture.status` projection may
patch status/time without a fetch, but the next snapshot must replace it
completely.

Every transition from possibly disconnected to live performs a snapshot
reconciliation. This includes:

- initial route entry;
- `visibilitychange` back to visible;
- `pageshow`, including back-forward cache restoration;
- browser `online` after an offline period;
- SSE reopening after a disconnect; and
- returning through document resume or window focus, even without a visibility
  change.

Found Footy's exact signal, suspension, and retry behavior belongs in its
[recovery contract](../found-footy-live-data.md#snapshot-and-recovery), not a
second implementation description here. Deployment evidence lives in the
[release records](../../deploy/releases/README.md).

The stream may then carry later hints. Reopening an `EventSource` without a
snapshot is insufficient because neither the browser nor the BFF guarantees
replay of hints missed during the gap.

### Separate the current day from the selected date

Found Footy needs two independent values:

- `selectedDate`: the literal date rendered; and
- `today`: the reactive current day in the active timezone.

Midnight, wake, and timezone-mode changes recompute today without advancing
the selected calendar date or resetting disclosures. A fresh ordinary-route
entry selects today; explicit historical and shared routes retain their
context. Only the actual current-day view includes playing carryover. This
supersedes the original live/pinned auto-follow policy; see
[the calendar contract](../found-footy-live-data.md#selected-date-and-current-day).

Schedule the next boundary while the route is active. Recompute the timer
after visibility, timezone-mode, and system-clock changes. Never rely on a
mount-time `getToday()` value.

### Give asynchronous work an owner

Each request has an abort signal or generation identifier. A response may
commit only if it still belongs to the current route, query, date, and
timezone. Route exit aborts requests and closes streams.

Connection status and data freshness are separate. “SSE connected” does not
mean “snapshot current,” and a disconnected stream does not erase the last
valid data. The UI must be able to show both facts.

Found Footy's media and live-data lifecycles are independent. Opening a video
does not pause or replace the route-owned stream. Date selection also leaves
the stream intact. Hidden/page-cache suspension closes it, and the replacement
connection reconciles before its state is treated as current.

## Interaction and accessibility contract

Apply the adopted interaction principles to every new or migrated component.
They are acceptance requirements, not evidence that the existing interface
already conforms. Apple HIG is a reference, not a replacement design authority:
we do not adopt Liquid Glass, native widget geometry, fonts, or dependencies
as part of this decision.

- Use semantic buttons, links with real `href` values, lists, dialogs, and
  headings before styling them.
- Use capability queries for visual hover and `:active` for press feedback.
- Branch on `PointerEvent.pointerType` only when behavior differs. Do not infer
  input from viewport width or user agent.
- Make touch, mouse, and keyboard paths explicit. Hybrid devices follow the
  active input.
- Every modal owns top-layer or portal placement, background inertness, focus
  entry and containment, Escape, close action, scroll locking against the
  shell-selected scroll owner, and exact focus and scroll restoration.
- Keep overlay state separate from route state. A local overlay may reflect a
  shareable URL without notifying the router when Back is not its close
  control. Direct entry, reload, and history restoration remain routed entry
  paths. The route adapter owns that distinction; the reusable dialog must not
  interpret project query parameters.
- Preserve browser zoom. Meet focus, accessible-name, and list-structure
  requirements before a component enters the shared system.
- Keep one shell-selected scroll owner. Touch browser tabs retain document
  scrolling; desktop and validated standalone profiles may use a contained
  main scroll surface so its scrollbar ends above application navigation.
  Apply safe-area insets at the shell boundary. Structural changes use the
  shared layout transaction in the [shell plan](./frontend-shell.md), not
  route-local root CSS or a route-lifetime height maximum.
- `prefers-reduced-motion` removes spatial sequencing and persistence while
  preserving state, hierarchy, and settled readability.

The [media contract](../found-footy-media.md) owns Found Footy's exact control,
autoplay, buffering, and recovery behavior. Migrate it as one behavior unit;
do not recreate a simplified player inside the shared component plan.

## Rendering and performance contract

- Application state changes immediately. Decorative emission follows it.
- React owns semantic state, not per-frame pixels.
- Settled UI performs no continuous animation work unless a real live signal
  requires it.
- Hidden and offscreen surfaces stop decorative work.
- Ordinary controls use semantic DOM with optical copies. Dense surfaces may
  use one grouped canvas renderer after the workbench gate is met.
- Container and data planes are local visual layers, not duplicate application
  trees.
- Route code, data providers, and live connections share the same lazy route
  boundary.

Measure the complete route on a real phone. A visually convincing effect that
causes scroll lag or keeps the mobile radio awake fails the gate.

## Migration sequence

### 0. Protect the baseline

- Record applicable checks from the
  [component review gate](../interaction-principles.md#component-review-gate)
  for each migrated primitive, including deliberate exceptions and evidence.
- Add the smallest browser interaction test harness needed for lifecycle,
  input, modal, and media contracts.
- Record current Found Footy behavior and the shared-link video case.
- Fix the structural accessibility failures that would otherwise be copied
  into new primitives.

### 1. Rebuild Found Footy's runtime boundary

- **Landed:** mount its provider at the Found Footy route, not above the router.
- **Landed:** backend-owned presentation, targeted fixture/status/event
  updates, route-owned SSE, retained targets, separate selected/current dates,
  carryover, snapshot replay, and foreground/retry recovery. The
  [live-data contract](../found-footy-live-data.md) owns behavior and the
  [release index](../../deploy/releases/README.md) owns deployment evidence.
  btop retains its separate full-frame recovery contract.
- Resolve the upcoming-preview policy question in the
  [timezone todo](../todo.md#found-footy--remaining-timezone-navigation).
- **Landed:** abort and generation-protect superseded retained-event and
  search requests. Search ownership correction `a5cc915` is source/dev only;
  its production release remains in the
  [active TODO](../todo.md#now--found-footy-presentation-and-media-correctness).
  Active-query revalidation and error/freshness feedback remain separate work.
- **Validation remains open:** natural end-to-end fixture/event delivery and
  physical-device acceptance. Keep these tasks in the
  [active TODO](../todo.md), not in a duplicate release checklist here.
- Expose transport and freshness as separate state.
- Keep the current production markup while these invariants settle.

### 2. Establish the neutral shell and layout transaction

- **Landed:** extract the neutral shell wrapper, current header/navigation,
  shared safe-area/occlusion tokens, and opt-in viewport diagnostics without a
  visual redesign. The contained scroll profile is now available in dev under
  the [shell preview contract](./frontend-shell.md#contained-application-profile).
  An opt-in [document-scrollbar comparison](./frontend-shell.md#document-scrollbar-comparison)
  evaluates OverlayScrollbars without changing document scroll ownership.
- Add the remaining browser-mode acceptance harness and physical-device
  measurements from the [shell plan](./frontend-shell.md).
- **Landed in source/dev:** replace Found Footy's route-local transient spacer
  with the shared dynamic region. The
  [shell contract](./frontend-shell.md#current-layout-stability-transaction)
  defines the boundary guarantee and its limits.
- Reset competition, fixture, and event disclosure on every canonical date
  change; then apply only locked-final and explicit shared-link opening.

### 3. Establish behavior primitives

- Land accessible link/button, disclosure, dialog, date-navigation, and status
  primitives.
- Give the dialog primitive top-layer or portal ownership, an inert background,
  focus containment and restoration, Escape and dismiss semantics, and scroll
  locking that preserves the shell's exact position across touch, desktop, and
  standalone scroll profiles.
- Define a route-adapter contract for local overlays versus routed entry.
  Preserve Found Footy's current invariant: a local clip changes modal state
  and reflects a share URL without a router transition; direct, reloaded, and
  history-restored shares reconstruct route context. If Back-to-close becomes
  a requirement, migrate deliberately to a background-location modal route.
- Move the video modal onto the shared dialog and media contracts without
  regressing autoplay recovery or input-specific controls.
- Verify touch, mouse, keyboard, focus restoration, and browser zoom.

### 4. Complete the Found Footy visual slice

Paused until the design is ready. Prove stepped expansion and handoff first;
do not make a projected-light renderer a gate for starting this slice.

- Migrate one fixture through the container/data-plane anatomy first.
- Cover compact, expanded, live, completed, staging, voided, searching,
  validating, extracting, empty, and search-highlight states.
- Apply the proven primitives to event rows, clip controls, navigation, and
  project status.
- Keep the information architecture and one-open-at-a-time disclosure unless
  testing identifies a concrete problem.
- Replace the route only after the whole surface passes behavior, visual,
  accessibility, and performance gates.

### 5. Make route ownership complete

- **Landed in source/dev:** lazy-load Found Footy with its provider and route
  adapter, and btop with both monitors. Home/Workspace do not import their
  surfaces or project-description renderer. Heavy modal extraction remains open.
- Keep providers and live connections inside the two supported project routes.
  Do not restore Spin Cycle's global provider or modernize dormant surfaces.
- Move the contribution animation off React's render clock, pause it offscreen,
  and add its reduced-motion state.
- Remove global side effects and the `index.html` media mutation once component
  ownership replaces them.
- Enable Strict Mode after provider effects are replay-safe.

### 6. Apply proven primitives to the remaining supported surfaces

- Preserve both btop monitors as live instruments; use them to validate dense
  data and useful color only when a real rendering need justifies the work.
- Migrate Workspace and shared chrome after Found Footy proves the primitives.
- Keep About/resume, Spin Cycle, and Long Exposure outside the migration plan.
- Add Photos only after its contract and scope are agreed.

## Found Footy acceptance scenarios

The first route cannot ship until these scenarios pass:

1. A phone sleeps on today and wakes after local or UTC midnight: refresh the
   data and marker without advancing selection or resetting disclosures.
2. A phone sleeps on a deliberately selected past date: the route preserves
   that date and refreshes its data.
3. The tab stays open through midnight: every selected date stays fixed.
   Yesterday gains the arrow toward today; a future selection that becomes
   today gains the check and carryover without waiting for a match message.
4. A match starts before midnight and remains active after midnight: the new
   current-day view keeps it visible until Found Footy presents it as finished;
   its kickoff-day view also keeps receiving updates.
5. The next staging match day remains complete when its kickoffs span two
   local calendar dates.
6. The date index and rendered fixture buckets agree across a daylight-saving
   boundary.
7. The network or SSE stream drops during an update: reconnection snapshots
   the authoritative state before declaring the view current.
8. Rapid date and search changes cannot display an older response.
9. Opening and closing a video cannot leave fixture data stale or move the
   source layout. Dismissal removes `v` and `s`, preserves the selected date,
   and cannot reopen the player on clean reload or history restoration.
10. The exact shared video route and ordinary clip opening preserve muted
    autoplay recovery on iPhone Safari/Chrome and desktop Chrome.
11. A known reclaimed or removed share opens its retained fixture/event
    context and reports that the video is unavailable; the raw media endpoint
    remains `410` and never becomes an HTML redirect.
12. A shared target survives reload, wake, reconnect, midnight, timezone
    recomputation, and its own programmatic date switch while `v` remains in
    the entry URL. Player dismissal cleans the URL without releasing the
    mounted source context; clean reload does not resolve the old target.
    A user date action, including its skip to the next non-empty date, pushes
    a clean history entry and releases it. Back/Forward restore each entry's
    actual URL intent.
13. Mouse movement reveals desktop video controls; touch movement does not;
    deliberate tap and keyboard focus do.
14. Every disclosure and modal works by touch, mouse, and keyboard with visible
    focus and correct focus restoration.
15. Reduced motion and no-effect modes remain complete, readable interfaces.
16. Hidden routes own no live connection or decorative render loop.
17. The migrated route is at least as responsive and clear as production at
    phone and desktop widths.
18. The first local open of every clip preserves the exact disclosure and
    document position while reflecting a shareable URL. Direct, reloaded, and
    restored shares still reconstruct and open their retained fixture/event.

## Non-goals for the first slice

- A big-bang replacement of every route.
- A new visual shell. The neutral behavioral shell and supported-scope
  navigation cut are independent of visual redesign.
- Modernizing or deleting dormant About/resume, Spin Cycle, or Long Exposure
  code, backend integrations, data, or dependencies.
- Implementing Photos before its contract is agreed.
- A React upgrade or framework migration.
- Removing Tailwind or shadcn-related dependencies before their uses migrate.
- Packaging the component system for hypothetical consumers.
- Selecting permanent fonts or icons before testing them in real components.
- Shipping the instrument workbench as a public route.
