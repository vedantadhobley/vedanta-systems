# Frontend shell and layout stability

Status: active. The neutral shell extraction, shared geometry tokens, and
opt-in viewport diagnostics have landed in source on the exploration branch.
Found Footy's shared dynamic-region transaction is implemented in source/dev.
The contained profile is now a dev preview: fine-pointer/hover sessions use it
by default, and touch sessions can opt in explicitly. Production builds and
ordinary touch sessions still use document scrolling. Physical-phone acceptance
and production promotion remain separate gates.
An explicit `scrollProfile=overlay` dev comparison keeps document scrolling
and uses OverlayScrollbars only for the visible scrollbar.

This plan defines the behavior beneath the current visual language. It does
not select a new navigation hierarchy, font, icon set, color system, or
two-plane optical treatment. The current interface remains the visible
baseline while the shell is replaced in testable vertical slices.

The [frontend re-foundation plan](./frontend-refoundation.md) owns the wider
migration. This document owns viewport geometry, scroll ownership, safe areas,
fixed application chrome, and stability during structural content changes.

## Why this is a shared system

Found Footy exposed the problem first because fixtures expand, collapse, and
change asynchronously. The same geometry changes occur when:

- a date, search, filter, or route replaces a result region;
- a reconnect snapshot differs from retained data;
- a dialog opens or closes;
- a project changes from loading to data, empty, or error state; and
- browser chrome, the keyboard, rotation, or safe areas change the viewport.

Route-local spacers and root CSS exceptions cannot enforce these behaviors
consistently. Applications declare stable and dynamic regions. The shell owns
the viewport and scroll contract. A shared layout transaction owns structural
handoffs.

## Required invariants

1. Exactly one element owns vertical page scrolling in a shell profile.
2. A project route cannot modify `html`, `body`, or the global scroll owner.
3. The shell applies each safe-area inset once. Project content consumes
   shell tokens and does not repeat `env(safe-area-inset-*)` calculations.
4. Bottom navigation occupies known layout space. Content is never hidden
   beneath it accidentally.
5. Page scrolling, wheel, trackpad, touch, keyboard scrolling, browser zoom,
   text selection, and native media gestures remain browser-owned. An explicit
   scrollbar-UI experiment may drive native scroll APIs; it must not replace
   the scrolling engine or intercept page gestures.
6. A structural transition preserves one declared viewport anchor. It does
   not attempt to preserve every element when the underlying content changes.
7. Temporary retained height belongs to the dynamic region that lost it. It
   cannot become a route-lifetime document high-water mark.
8. Application state commits immediately. Layout correction happens before
   paint and never waits for decorative animation.
9. A stale asynchronous response cannot complete a newer layout transaction.
10. Reduced motion changes decoration, not geometry or continuity.

## Shell profiles

The shell selects one profile for the browsing environment. Individual routes
do not choose or change it.

### Touch browser profile

Ordinary iPhone and tablet browser tabs keep document scrolling. Mobile
WebKit connects document scroll to dynamic browser bars, history restoration,
the visual viewport, and keyboard behavior. A fixed application bottom bar
reserves its complete occlusion in document content.

The root scrollbar is browser-owned in this profile. An overlay scrollbar can
pass behind fixed application chrome because it belongs to the viewport. Do
not hide it without a working replacement. The explicit overlay comparison
below evaluates a library-owned indicator without changing the scroll owner.

### Contained application profile

The dev shell uses a viewport-height grid:

```text
application shell
├── main scroll surface: minmax(0, 1fr), overflow: auto
│   ├── universal header (scrolls with the page)
│   └── contribution bar and route content
└── bottom navigation plus bottom safe-area filler
```

The bottom navigation participates in layout instead of covering the main
scroll surface. The main scrollbar therefore ends above the navigation.
`100dvh` is the preferred height after a `100vh` fallback. The standalone
profile must still pass physical iPhone keyboard, rotation, resume, and
history tests before it replaces document scrolling there.

In dev, `(hover: hover) and (pointer: fine)` selects this profile. A narrow mouse
window still uses it; a wide touch screen does not. The choice is stable for
the mounted shell, including ordinary route/date navigation and resizing.
Component interaction still follows the actual pointer type.

For explicit comparison, load `?scrollProfile=contained` or
`?scrollProfile=document` on the existing dev frontend. Add `&layoutDebug=1`
to inspect the active scroll owner and safe areas. These profile overrides are
ignored by production builds. They are read at shell mount, not preserved in
shared video URLs; add the option again when doing a fresh preview load.
Standalone mobile remains on document scrolling unless explicitly previewed.

The content surface is keyboard-focusable and named `Page content`. Native
wheel, keyboard, focus scrolling, and scrollbar drag remain browser operations.
For the contained profile only, `AppShell` attaches a root class that disables
outer `html`/`body` overflow and vertical overscroll; it removes the class on
unmount. The inner surface also disables vertical overscroll so edge gestures
do not chain into the page or produce a second bounce surface. Constraining
the grid's height alone does not establish that boundary. This uses native
[CSS overscroll control](https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/Properties/overscroll-behavior),
not touch-event cancellation, a fixed body, or a fake scrollbar. Real iPhone
edge gestures and keyboard/zoom behavior still require physical acceptance.
Bottom navigation and diagnostics consume the same shell-provided scroll owner;
the retained-space component uses that owner's viewport bottom, excluding nav.
The surface has no transforms or paint containment, so existing fixed video
and README overlays retain viewport positioning. Their shared-dialog migration
remains separate work.

Cross-path navigation starts at the top. Back/Forward restores a session-local
offset for the contained surface (up to 100 history entries). Restoration uses
the currently rendered extent; it does not replay old disclosure or wait for
asynchronous data to recreate a former page. Same-path date and video URL
changes do not trigger shell scrolling. Document-profile restoration remains
browser-owned.

### Document-scrollbar comparison

Load `?scrollProfile=overlay` on the existing dev frontend. This is opt-in on
both desktop and mobile; default profiles and production are unchanged.
The shell still provides `documentScrollSurface`. There is no contained root
lock, vertical overscroll suppression, touch handler, or custom refresh gesture.

[OverlayScrollbars](https://kingsora.github.io/OverlayScrollbars/) is pinned as
a dev dependency and dynamically loaded only for this profile. Its body mode
retains native document scrolling. Its scrollbar slot sits above navigation,
using the existing bottom-occlusion token. The track uses the current gray and
lavender styling without transitions. It is hidden when there is no overflow.
The universal header still scrolls with content; Found Footy's retained-space
transaction stays on its existing document adapter.

Two narrow integration rules accompany the pinned version: keep the root's
documented `--os-viewport-overflow-y` at `auto` even when no content overflows,
so short pages are not scroll-locked; and bypass the library's canceling wheel
listener on the external rail with passive capture/`stopPropagation`. The
browser still performs the default wheel/zoom action. No wheel deltas are
translated or replayed. Keep short-page ownership and wheel-over-thumb tests
when upgrading the library.

Keep the library's `cancel.body: null` safeguard. Never force body mode when
the library cannot preserve native behavior. Verify that the instance uses
`document.scrollingElement`; otherwise destroy it and retain the native bar.
`&layoutDebug=1` exposes the preview state (`loading`, `active`, `fallback`, or
`error`). Imports and instances are cleaned up across shell unmount; no preview
library JavaScript or CSS should enter production assets. Like other overrides,
the profile is selected at mount and survives queryless SPA navigation, but a
fresh load needs the query again.

This is a deliberate exception to the previous native-scrollbar-only direction,
not an adopted final design. Physical Safari/Chrome must verify browser-bar
collapse, native pull-to-refresh, no duplicate indicators, keyboard, zoom, and
installed-app behavior. Automated scroll geometry cannot prove those behaviors.

## Safe-area and bottom-navigation ownership

`AppShell` exposes logical geometry tokens:

```text
--shell-safe-top
--shell-safe-right
--shell-safe-bottom
--shell-safe-left
--shell-nav-row-size
--shell-bottom-occlusion
```

The outer shell reads `env(safe-area-inset-*)`. The navigation row owns its
interactive height. A separate filler owns the bottom unsafe region. Borders,
backgrounds, and hit targets may distinguish those two pieces visually, but
neither route content nor an individual navigation control recalculates them.

Do not subtract an assumed Safari or Chrome toolbar height. In browser mode,
the user agent owns its chrome. In standalone mode, the remaining inset
primarily protects the home indicator. A large first-launch area must be
measured before it is changed.

## Development viewport diagnostics

Add an opt-in diagnostic surface before changing standalone geometry. It must
report without collecting or transmitting data:

- selected shell profile and detected display mode;
- `window.innerHeight` and `documentElement.clientHeight`;
- `visualViewport.height`, offset, and scale when available;
- resolved top and bottom safe-area proxy values;
- active scroll owner, `scrollHeight`, `clientHeight`, and `scrollTop`;
- current bottom-navigation row, filler, and total occlusion sizes; and
- resize, orientation, visibility, `pageshow`, and virtual-keyboard-related
  viewport changes.

Gate it behind a development-only flag or explicit query parameter. Do not
leave a production timer or logging loop behind.

## Stable and dynamic regions

A project composition identifies:

- a **stable region**, whose size and screen position are not changed by the
  current operation; and
- a **dynamic region**, whose children may be replaced or resized.

In Found Footy, the project status, advisory, and date controls form the stable
region. Fixture groups below the date controls form the dynamic region. An
expanded competition header can also become the semantic anchor when it is
visible in both the outgoing and incoming data.

Keeping an element in React does not by itself keep it visually stable. If a
shorter document can no longer support the current scroll offset, the browser
clamps that offset and moves otherwise unchanged elements. The layout
transaction must preserve sufficient local extent before the commit reaches
paint.

## Current layout-stability transaction

[DynamicRegion](../../src/components/dynamic-region.tsx) wraps Found Footy's
results below the date/search controls. The shell supplies the
[scroll surface](../../src/contexts/scroll-surface.ts). The region captures its
boundary and local extent immediately before React mutates the committed DOM,
then restores removed extent and the boundary position before paint. This uses
React's [pre-update snapshot lifecycle](https://react.dev/reference/react/Component#getSnapshotBeforeUpdate),
which has no hook equivalent. One small class owns this behavior.

Disclosure, date, search, shared-target, and live-data commits all use this
boundary. They need no separate click-time captures or pending-request layout
tokens: the snapshot belongs to the actual commit, after the existing data
owners have rejected superseded responses. Scrolling while a request is pending
therefore cannot be undone by its old scroll position.

Growth consumes retained space. Shrinkage retains only the removed local
extent, including any space already retained. That space releases in one step
once its top is below the viewport; it never grows from a scroll event. The
region opts out of native scroll anchoring locally. It does not mutate root
CSS or hide old fixtures beneath a new date label.

The first implementation preserves the results boundary, not an arbitrary
surviving row. Structural state must rerender the region with its children.
Descendant-only state changes and intrinsic image/font resizing are not covered
transactions. The inactive Spin Cycle source still uses the legacy hook; it is
not imported by the supported portal. The
[browser checks](../../tests/layout-stability/README.md) own acceptance evidence.

### Broader target

Future surfaces that need semantic anchors or contained scrolling can extend
the transaction under these invariants:

1. Capture the current scroll owner, scroll position, stable boundary, chosen
   semantic anchor, and dynamic-region block size before state changes.
2. Associate the transaction with the route intent that owns the pending
   result: date, timezone, query, filter, or disclosure key.
3. Commit application state and incoming content.
4. In a layout effect, measure the same anchor and the new dynamic region.
5. Correct the scroll position by the anchor delta before paint.
6. If the new region is shorter, retain the exact missing extent inside that
   region so the browser cannot clamp the intended position.
7. Keep retained extent stable while it intersects the viewport. Release it
   atomically after it is completely outside the viewport, or replace it as
   part of a later announced transaction.
8. Ignore completion from any request or transition identity that no longer
   owns current route intent.

The correction is not a visual animation. The current container plane snaps
to its committed geometry. Future phosphor or step-transition effects may
respond afterward without owning layout.

### Future semantic-anchor selection

Use the most specific surviving anchor:

1. the active or focused control when preserving it is valid;
2. a semantic item present in both layouts of the same committed view;
3. the stable dynamic-region boundary; or
4. the scroll position plus retained local extent when no semantic element
   survives.

No algorithm can keep every coordinate fixed when arbitrary content is
removed. The transaction guarantees its declared anchor and keeps stable
chrome from moving as a side effect.

## Disclosure persistence

Disclosure state belongs to one canonical selected date. A date change clears
the expanded competition, fixture, and event before applying explicit opening
policies to the newly committed view.

For a Found Footy date transition:

- La Liga open on day 1 and present on day 2: day 2 starts closed.
- La Liga open on day 1, absent on day 2, and present on day 3: day 3 also
  starts closed.
- Every actual selected-date change, including skipping an empty date or
  manual navigation, resets the same state. Midnight, wake, and timezone-mode
  changes alone preserve selection and disclosure; see
  [calendar selection](../found-footy-live-data.md#selected-date-and-current-day).
- A competition, fixture, or event on the new date never inherits disclosure
  merely because an ID or list position happens to match.

Automatic opening is explicit, not a general post-navigation heuristic:

- a competition containing any displayed backend-labelled final stays locked
  open, including other same-day fixtures such as third place; and
- a shared-link navigation opens its target competition, fixture, and event
  after the target date resolves.

No other competition or fixture opens merely because it is first, live, or the
only item on the new date unless a later product decision adds that behavior.

This avoids hidden accordion state surviving through dates where the
competition is absent. If persistent competition navigation becomes useful,
model it as an explicit competition focus or filter with visible state and URL
semantics, not as retained disclosure state. Back/forward navigation may
restore explicit history state under its own contract.

For a shared target, `v=<event-id>` is that explicit history state. Only a
user-initiated date action pushes a clean entry, releases the target, and
clears `v` plus `s`. Back navigation restores `v`, its out-of-window
projection, and its explicit opening. The programmatic date switch used to
resolve the target preserves them even across empty dates. Reconnect, snapshot
replacement, midnight, and timezone recomputation also cannot clear them. Any
selected-date change may reset disclosure geometry first; the retained shared
intent then explicitly reopens its target after the new projection commits.

The one-open-at-a-time Found Footy policy remains until a product requirement
changes it.

## Shared source-owned primitives

Names remain provisional until the first slice proves them:

- `AppShell` owns profile selection, safe areas, and application chrome.
- `ScrollSurface` exposes the active scroll element and scrolling operations.
- `StableRegion` marks controls that must not move during a child transition.
- `DynamicRegion` owns local retained extent and the committed-layout snapshot.
- A separate transaction hook is unnecessary for the current boundary contract.
- `DisclosureGroup` reconciles semantic disclosure keys across data commits.

These are behavior primitives. They do not import phosphor renderers, project
types, fixture status logic, or a specific icon library.

## Implementation sequence

### 1. Protect and instrument current behavior

- [x] Keep the deployed desktop wheel restoration.
- Add browser tests for wheel, trackpad-equivalent wheel deltas, scrollbar and
  keyboard scrolling, short routes, disclosure collapse, and date replacement.
- [x] Add the opt-in viewport diagnostic surface.
- Record physical iPhone browser and standalone measurements.

### 2. Introduce the neutral shell

- [x] Extract the current header and bottom navigation into `AppShell` without a
  visual redesign.
- [x] Centralize safe-area and bottom-occlusion tokens.
- [x] Implement the contained profile behind a development gate with explicit
  profile overrides and a fine-pointer default.
- [x] Verify that its scrollbar ends above the navigation and that short routes do
  not acquire false overflow.
- Enable the contained profile per environment only after its acceptance
  matrix passes.

### 3. Replace the Found Footy scroll prototype

- [x] Introduce `DynamicRegion` around the fixture/search result surface with
  commit-bound capture and restoration.
- [x] Cover expand, collapse, date replacement, search replacement, and live
  data commits without per-action root mutations.
- Reset competition, fixture, and event disclosure on canonical date changes,
  then apply only the explicit final and shared-link opening policies.
- [x] Remove Found Footy's `useTransientScrollSpace` use and old-date content
  placeholder. Keep the hook only for the retained inactive Spin Cycle source.

### 4. Migrate other structural changes

- Adopt shared structural behavior in Workspace, btop, and shared overlays.
  Spin Cycle, Long Exposure, and About/resume are outside the
  [supported frontend scope](./frontend-refoundation.md#supported-scope).
- Route-scope code and live providers while each surface moves.
- Remove root-level and route-local scroll, viewport, and safe-area rules.

### 5. Resume visual component development

- Apply the existing visual language to proven shell and behavior primitives.
- Keep layout state immediate and optical response non-blocking.
- Revisit navigation appearance only after runtime geometry is stable.

## Acceptance matrix

### Desktop Chrome

- wheel and trackpad-style scrolling work in both directions;
- scrollbar drag, Page Up/Down, Home/End, Space, and focus scrolling work;
- the contained scrollbar ends above bottom navigation;
- landing and other short routes have no false vertical overflow;
- expand, collapse, and date changes preserve the declared anchor; and
- resize never leaves two scroll owners or a trapped scroll surface.

### Physical iPhone Safari and Chrome tabs

- ordinary document scrolling can minimize browser chrome;
- safe areas update without a doubled bottom reservation;
- keyboard open and close does not trigger restoration fights;
- rotation, sleep/resume, and back-forward restoration remain usable;
- disclosure and date changes do not clamp or reverse scrolling; and
- native media scrubbing remains browser-owned.

### Physical iPhone standalone

- the header clears the status region and Dynamic Island;
- the navigation clears the home indicator without simulating browser chrome;
- first launch, later launch, rotation, keyboard, and resume settle to the same
  geometry;
- the contained scroll surface remains touch-scrollable and restores history;
- its overlay scrollbar does not pass through application navigation; and
- all project routes remain reachable without browser UI.

## Explicit non-goals

- A visual shell or navigation redesign.
- A device-model or user-agent table.
- A custom scrolling engine or hand-written scrollbar; the explicit library
  comparison above changes only scrollbar presentation.
- A body-level height maximum retained across route states.
- Keeping date-scoped disclosure state across a canonical date change.
- Combining this work with a React, Vite, router, Tailwind, or shadcn migration.
